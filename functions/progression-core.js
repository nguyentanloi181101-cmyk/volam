'use strict';
// Server-owned TEST progression; defaults copied from game.js. No client totals.
const enhancement=require('./enhancement-core');
const {books,cp}=require('./combat-v2-catalog.json');
const qualityNames=['A','A+','S','S+','SS','SS+','SSS'];
const pills=['Bảo Đan','Huyền Đan','Kim Đan','Đế Đan'];
const stones=['Đá Xanh Lá','Đá Tím','Đá Đen','Đá Vàng','Đá Cam','Đá Đỏ','Đá Trắng'];
const phach=['Linh Phách','Tiên Phách','Thần Phách'];
const skillCosts=[null,['Bí Kíp',10],['Bí Kíp',20],['Yếu Quyết',40],['Yếu Quyết',80],['Vô Tự Thiên Thư',100],['Vô Tự Thiên Thư',200],['Vô Tự Thiên Thư',400],['Vô Tự Thiên Thư',1000]];
const resources=['Đào Tiên',...phach,'Thần Đan','Tiên Đan','Bí Kíp','Yếu Quyết','Vô Tự Thiên Thư',...pills,...stones,...books.slice(1).map(x=>x.name),...enhancement.resources];
const recipes=[['Tiên Đan',10],['Bảo Đan',5],['Huyền Đan',5],['Kim Đan',5]];
const training=[{hp:1000,def:100},{dodge:100,acc:100},{atk:500,pierce:500},{crit:1,critDmg:1,tough:1}];
const qualityCost=[['Linh Phách',1000],['Thần Phách',100],['Tiên Phách',10],['@shard',250],['Thần Đan',500],['Tiên Đan',1000],['Yếu Quyết',200],['Bí Kíp',100],['Vô Tự Thiên Thư',50],['silver',2000000],['rice',2000000],['gold',5000]];
const equip={hat:['Mũ','hp',1000],armor:['Áo','def',50],sword:['Kiếm','atk',300],boots:['Giày','spd',1]};
const CAP=1e12,TRAIN_CAP=10000,BAG=150;
const int=(n,a,b)=>Number.isSafeInteger(n)&&n>=a&&n<=b;
const need=(v,m)=>{if(!v)throw Error(m);};
const have=(p,k)=>p.wallet[k]??0;
function add(o,k,n){const v=(o[k]??0)+n;need(int(v,0,CAP),'Thiếu tài nguyên hoặc vượt giới hạn: '+k);o[k]=v;}
function init(p){p.accountLevel??=1;p.progress??={};p.equipment??=[];for(const k of resources)p.wallet[k]??=0;return enhancement.init(p);}
function read(p,id){return p.progress?.[id]??{lv:1,star:1,skillLv:1,quality:id===67926?1:0,tier:0,exp:0,training:[0,0,0,0]};}
function grant(p,d){if(d.accountLevel!==undefined){need(int(d.accountLevel,p.accountLevel,1000),'Cấp tài khoản TEST chỉ được tăng');p.accountLevel=d.accountLevel;}if(d.equipment!==undefined){need(Array.isArray(d.equipment)&&d.equipment.length<=100,'Gói trang bị không hợp lệ');for(const x of d.equipment){need(x&&typeof x.kind==='string'&&Object.hasOwn(equip,x.kind)&&int(x.n,1,100),'Trang bị cấp không hợp lệ');need(p.equipment.length+p.items.length+x.n<=BAG,'Kho đã đầy');for(let i=0;i<x.n;i++)p.equipment.push({uid:p.nextItem++,kind:x.kind,lv:1,star:0,frame:-1});}}}
function spend(p,id,rows){for(const [k,n] of rows){need(int(n,0,CAP),'Chi phí vượt giới hạn TEST');add(k==='@shard'?p.shards.hero:p.wallet,k==='@shard'?id:k,-n);}}
function lvCost(lv){return [Math.round(100*1.1**(lv-1)),Math.round(200*1.1**(lv-1)),Math.max(1,Math.round(20*1.3**(lv-1)))];}
function stoneCost(lv){if(lv<=70){const i=Math.floor((lv-1)/10);return [[stones[i],(i+2)**((lv-1)%10)]];}return stones.map(k=>[k,5*2**(lv-71)]);}
function action(p,d,result){
 if(Object.hasOwn(enhancement.actions,d.action))return enhancement.action(p,d,result,read);
 if(d.action==='forge'){need(int(d.index,0,3)&&[1,10,100].includes(d.n),'Công thức không hợp lệ');const [k,c]=recipes[d.index];spend(p,null,[[k,c*d.n]]);add(p.wallet,pills[d.index],d.n);result.output=pills[d.index];result.n=d.n;return;}
 if(d.action.startsWith('equipment')){const t=p.equipment.find(x=>x.uid===d.item);need(int(d.item,1,1000000)&&t,'Không sở hữu trang bị');if(d.action==='equipmentEquip'){need(int(d.frame,-1,4),'Khung không hợp lệ');if(d.frame>=0){need(p.slots[d.frame]!==null,'Khung chưa có tướng');for(const x of p.equipment)if(x.kind===t.kind&&x.frame===d.frame)x.frame=-1;}t.frame=d.frame;}
 else if(d.action==='equipmentStar'){need(t.star<10,'Đã đạt sao tối đa');spend(p,null,[['fireStone',Math.ceil(10*1.4**t.star-1e-9)]]);t.star++;}
 else if(d.action==='equipmentLevel'){need([1,10].includes(d.n),'Chỉ nâng 1 hoặc 10');let steps=0;while(steps<d.n&&t.lv<Math.min(p.accountLevel,100)){const cost=stoneCost(t.lv);if(cost.some(([k,n])=>have(p,k)<n))break;spend(p,null,cost);t.lv++;steps++;}need(steps,'Thiếu đá hoặc đạt giới hạn cấp');result.steps=steps;}else throw Error('Thao tác không hợp lệ');result.equipment=t;return;}
 const id=d.id;need(int(id,0,99999)&&p.owned.includes(id),'Tướng chưa sở hữu');const h=read(p,id);p.progress[id]=h;
 switch(d.action){
 case 'heroLevel':{need([1,10].includes(d.n),'Chỉ nâng 1 hoặc 10');let steps=0;while(steps<d.n&&h.lv<p.accountLevel){const [s,r,e]=lvCost(h.lv),peaches=Math.max(0,Math.ceil((e-h.exp)/300));if(![s,r,e,peaches].every(n=>int(n,0,CAP))||have(p,'silver')<s||have(p,'rice')<r||have(p,'Đào Tiên')<peaches)break;spend(p,id,[['silver',s],['rice',r],['Đào Tiên',peaches]]);h.exp+=peaches*300-e;h.lv++;steps++;}need(steps,'Thiếu bạc/gạo/EXP hoặc đạt cấp tài khoản');result.steps=steps;break;}
 case 'heroStar':{const n=h.star+1;need(n<=15&&h.lv>=n*10,'Chưa đủ cấp tướng hoặc đạt sao tối đa');const cost=[['@shard',n*10]];if(n>=6)for(let i=0;i<3;i++)cost.push([phach[i],Math.ceil([10,5,2][i]*(1+.5*(n-6)))]);spend(p,id,cost);h.star=n;break;}
 case 'heroSkill':{need(h.skillLv<10,'Đã đạt cấp kỹ năng tối đa');const c=skillCosts[h.skillLv-1];if(c)spend(p,id,[c]);h.skillLv++;break;}
 case 'heroQuality':{need(h.star>=6&&h.quality<6,'Cần 6 sao và chưa đạt SSS');spend(p,id,qualityCost.map(([k,n])=>[k,Math.ceil(n*1.3**h.quality-1e-9)]));h.quality++;break;}
 case 'heroCP':{need(h.star>=6&&h.tier<4&&Object.hasOwn(cp,id),'Cần 6 sao và chưa đạt Thiên Giai');const b=books[h.tier+1];spend(p,id,[[b.name,b.n]]);h.tier++;break;}
 case 'heroTrain':{need(int(d.index,0,3)&&[1,10,100].includes(d.n)&&h.training[d.index]+d.n<=TRAIN_CAP,'Luyện thể vượt giới hạn TEST');spend(p,id,[[pills[d.index],d.n]]);h.training[d.index]+=d.n;break;}
 default:throw Error('Thao tác không hợp lệ');}
 result.hero={id,...h};}
function base(p,id,b){const h=read(p,id),m=1+.03*(h.lv-1)+.1*(h.star-1)+.05*(h.bp??0),out={...b,skillLv:h.skillLv,quality:h.quality,tier:h.tier};for(const k of ['hp','atk','def','regen'])out[k]=Math.round((b[k]??0)*m);return out;}
function bonuses(p,id,frame,u){const out={...u},h=read(p,id);for(let i=0;i<4;i++)for(const [k,v] of Object.entries(training[i]))out[k]=(out[k]??0)+v*h.training[i];const totals={};for(const t of p.equipment??[])if(t.frame===frame){const [,k,v]=equip[t.kind];totals[k]=(totals[k]??0)+v*(1+t.star*.25+t.lv*.05);}for(const [k,v] of Object.entries(totals))out[k]+=Math.round(v);return enhancement.bonuses(p,h,frame,out);}
const actions={...enhancement.actions,forge:['index','n'],heroLevel:['id','n'],heroStar:['id'],heroSkill:['id'],heroQuality:['id'],heroCP:['id'],heroTrain:['id','index','n'],equipmentEquip:['item','frame'],equipmentStar:['item'],equipmentLevel:['item','n']};
module.exports={init,read,grant,action,base,bonuses,resources,actions,lvCost,stoneCost,qualityNames,pills,recipes,equip};
