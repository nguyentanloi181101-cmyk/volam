'use strict';
// Separate server-owned TEST economy. Frozen game defaults, no legacy save import.
const {randomInt}=require('node:crypto');
const heroes=require('./economy-catalog.json');
const {treasure,pets}=require('./gear-v2-catalog.json');
const {applyGear}=require('./gear-v2');
const {team,simulate}=require('./combat-v2');
const defs={treasure,pet:pets};
const progress=require('./progression-core');
const resources=['gold','silver','rice','hammer','fireStone','cardBasic','cardAdvanced',...progress.resources,'Thú Hồn','Thú Linh','Đá Nữ Oa','Dị Linh','Tử Linh Thạch','Đào Tiên Vương','Lá Linh','Hộp Linh','Hộp Tinh','Ngọc Tím',...['Kỳ Lân','Xích Vũ','Tiên Lộc','Long Quy','Báo Tuyết','Hắc Điêu','Cuồng Ngưu'].map(x=>'Châu '+x)];
const CAP=1e12, BAG=150, MAX_REV=1000000;
const modes={lam:{n:1,cd:300000,gold:30,card:'cardBasic'},tim:{n:2,cd:18000000,gold:60,card:'cardAdvanced'},ten:{n:10,cd:86400000,gold:300}};
const ids=Object.keys(heroes).map(Number), rare=ids.filter(id=>heroes[id].rare);
const has=(o,k)=>Object.hasOwn(o,k), int=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
function check(v,m){if(!v)throw Error(m);}
function kind(k,id){check(typeof k==='string'&&has(defs,k)&&int(id,1,100)&&has(defs[k],id),'Loại vật phẩm không hợp lệ');}
function hero(id){check(int(id,0,99999)&&has(heroes,id),'ID tướng không hợp lệ');}
function add(obj,key,n){const x=(obj[key]??0)+n;check(int(x,0,CAP),'Thiếu tài nguyên hoặc vượt giới hạn');obj[key]=x;}
function newProfile(){return {rev:0,wallet:Object.fromEntries(resources.map(k=>[k,0])),shards:{treasure:{},pet:{},hero:{}},items:[],owned:[],slots:[null,null,null,null,null],pity:0,cooldown:{lam:0,tim:0,ten:0},nextItem:1};}
function list(x,max){check(Array.isArray(x)&&x.length<=max,'Danh sách vượt giới hạn');return x;}
function grant(p,d){const w=d.wallet??{};check(w&&typeof w==='object'&&!Array.isArray(w),'Ví không hợp lệ');for(const [k,n] of Object.entries(w)){check(resources.includes(k)&&int(n,1,CAP),'Tài nguyên cấp không hợp lệ');add(p.wallet,k,n);}for(const x of list(d.shards??[],100)){check(x&&int(x.n,1,CAP),'Mảnh không hợp lệ');if(x.kind==='hero')hero(x.id);else kind(x.kind,x.id);add(p.shards[x.kind],x.id,x.n);}for(const id of list(d.heroes??[],47)){hero(id);if(!p.owned.includes(id))p.owned.push(id);}check(p.owned.length<=47,'Kho tướng vượt giới hạn');}
function getItem(p,uid){check(int(uid,1,MAX_REV),'Mã đồ không hợp lệ');const t=p.items.find(x=>x.uid===uid);check(t,'Không sở hữu vật phẩm');return t;}
function expNeed(lv){return Math.max(1,Math.round(300*1.3**lv));}
function stoneCost(lv){return Math.ceil(10*1.5**lv-1e-9);}
function mutate(old,d,now=Date.now(),draw=randomInt){const p=progress.init(structuredClone(old));let result={action:d.action};check(int(p.rev,0,MAX_REV-1),'Đã đạt giới hạn phiên bản TEST');
 switch(d.action){
 case 'grant':grant(p,d);progress.grant(p,d);break;
 case 'merge':{kind(d.kind,d.id);check(p.items.length+p.equipment.length<BAG,'Kho đã đầy');add(p.shards[d.kind],d.id,-25);const t={uid:p.nextItem++,kind:d.kind,id:d.id,lv:0,star:0,exp:0,frame:-1};p.items.push(t);result.item=t;break;}
 case 'level':{const t=getItem(p,d.item);check([1,10].includes(d.n),'Chỉ tăng 1 hoặc 10');let used=0;const key=t.kind==='treasure'?'hammer':'fireStone';while(used<d.n&&t.lv<(t.kind==='treasure'?100:25)){const cost=t.kind==='treasure'?1:stoneCost(t.lv);if(p.wallet[key]<cost)break;add(p.wallet,key,-cost);used++;if(t.kind==='pet')t.lv++;else{t.exp+=300;while(t.lv<100&&t.exp>=expNeed(t.lv)){t.exp-=expNeed(t.lv);t.lv++;}if(t.lv===100)t.exp=0;}}check(used,'Thiếu nguyên liệu hoặc đã đạt cấp tối đa');result.item=t;result.spent=p.wallet[key]===old.wallet[key]?0:old.wallet[key]-p.wallet[key];result.currency=key;break;}
 case 'star':{const t=getItem(p,d.item),f=getItem(p,d.fodder);check(t.uid!==f.uid&&t.kind===f.kind&&t.id===f.id&&f.frame===-1,'Nguyên liệu phải cùng loại, chưa gắn và khác món');check(t.star<10,'Đã đạt sao tối đa');t.star++;p.items=p.items.filter(x=>x.uid!==f.uid);result.item=t;result.consumed=f.uid;break;}
 case 'equip':{const t=getItem(p,d.item);check(int(d.frame,-1,4),'Khung không hợp lệ');if(d.frame>=0){const list=p.items.filter(x=>x.uid!==t.uid&&x.kind===t.kind&&x.frame===d.frame);check(list.length<(t.kind==='treasure'?3:1),'Khung đã đầy');check(!list.some(x=>x.id===t.id),'Trùng loại trên khung');}t.frame=d.frame;result.item=t;break;}
 case 'setTeam':{check(Array.isArray(d.slots)&&d.slots.length===5,'Đội hình cần 5 khung');const valid=d.slots.filter(x=>x!==null);check(new Set(valid).size===valid.length&&valid.every(x=>p.owned.includes(x)),'Tướng trùng hoặc chưa sở hữu');p.slots=d.slots.slice();break;}
 case 'mergeHero':{hero(d.id);check(!p.owned.includes(d.id),'Đã sở hữu tướng');add(p.shards.hero,d.id,-10);p.owned.push(d.id);break;}
 case 'recruit':{check(typeof d.mode==='string'&&has(modes,d.mode),'Loại chiêu mộ không hợp lệ');const m=modes[d.mode];if(p.cooldown[d.mode]<=now){p.cooldown[d.mode]=now+m.cd;result.paid='free';}else if(m.card&&p.wallet[m.card]>0){add(p.wallet,m.card,-1);result.paid=m.card;}else{add(p.wallet,'gold',-m.gold);result.paid='gold';}result.draws=[];for(let i=0;i<m.n;i++){let id=ids[draw(ids.length)];if(p.pity+1>=50)id=rare[draw(rare.length)];hero(id);p.pity=heroes[id].rare?0:p.pity+1;const isNew=!p.owned.includes(id);if(isNew){p.owned.push(id);const f=p.slots.indexOf(null);if(f>=0)p.slots[f]=id;}else add(p.shards.hero,id,8);result.draws.push({id,name:heroes[id].name,isNew,shards:isNew?0:8});}break;}
 default:if(Object.hasOwn(progress.actions,d.action))progress.action(p,d,result);else throw Error('Thao tác không hợp lệ');}
 p.rev++;return {profile:p,result:{...result,rev:p.rev}};}
function buildTeam(p){const rows=[];for(let f=0;f<5;f++){const id=p.slots[f];if(id===null)continue;hero(id);check(p.owned.includes(id),'Tướng chưa sở hữu');const base=progress.base(p,id,heroes[id].base),ts=p.items.filter(x=>x.kind==='treasure'&&x.frame===f),pet=p.items.find(x=>x.kind==='pet'&&x.frame===f);rows.push(progress.bonuses(p,id,f,applyGear({...base,id,gear:{base,treasures:ts,pet:pet??null}})));}return team(rows);}
function preview(p,orderMode='speed'){const a=buildTeam(p);return simulate(a,a,'economy-mirror:'+p.rev,6,orderMode);}
module.exports={newProfile,mutate,buildTeam,preview,resources,modes,heroes,defs,expNeed,stoneCost,MAX_REV,progress};
