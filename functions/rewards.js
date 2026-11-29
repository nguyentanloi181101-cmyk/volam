(function () {
'use strict';
// Pure server-side reward application, using the serialized save format of game.js.
const types=new Set(['gold','silver','rice','pill','hammer','than','tien','item','shard','tsshard','ltshard','treasure','linhthu','exp','beast','tshard']);
const beasts=new Set('Kỳ Lân|Xích Vũ|Tiên Lộc|Long Quy|Báo Tuyết|Hắc Điêu|Cuồng Ngưu|Lân Sư|Thiên Lân|Xích Tinh|Kim Quy|Thiên Lộc|Mai Hoa Báo|Tử Sắc Điêu|Nham Ngưu|Thiên Niên Thú|Địa Niên Thú|Kim Sư|Tản Viên Thần|Giáp Thìn|Cửu Vỹ Hồ|Hỏa Kỳ Lân|Khổng Tước'.split('|'));
const tsIds=new Set([1,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21]);
function fail(s){throw Error(s)}
function key(s){return typeof s==='string'&&s.length>0&&s.length<=100&&!/[<>\x00-\x1f]/.test(s)&&!['__proto__','constructor','prototype'].includes(s)}
function validateRewards(rs){
 if(!Array.isArray(rs)||!rs.length||rs.length>500)fail('Invalid reward list');
 for(const r of rs){if(!r||!types.has(r.t)||!Number.isSafeInteger(r.n)||r.n<1||r.n>1e9)fail('Invalid quantity/type');
 const id=Number(r.id);if(r.t==='shard'&&(!Number.isSafeInteger(id)||id<=0||id>100000))fail('Invalid hero ID');
 if(['tsshard','treasure'].includes(r.t)&&!tsIds.has(id))fail('Invalid treasure ID');
 if(['ltshard','linhthu'].includes(r.t)&&(!Number.isInteger(id)||id<1||id>6))fail('Invalid pet ID');
 if(['treasure','linhthu'].includes(r.t)&&r.n>50)fail('Too many equipment copies');
 if(r.t==='item'&&!key(r.name))fail('Invalid item name');
 if(['beast','tshard'].includes(r.t)&&!beasts.has(r.name))fail('Invalid beast');
 if(r.t==='beast'&&r.n!==1)fail('Beast quantity must be 1');
 }
}
function applyRewards(source,rs,cfg={},now=Date.now()){
 validateRewards(rs);if(!source||typeof source!=='object'||Array.isArray(source))fail('Invalid save');
 const d={...source}, blank=d.blank_start==='1';
 const num=(v,def=0)=>{if(v===undefined||v===null)return def;let x=Number(v);if(!Number.isSafeInteger(x))fail('Invalid saved number');return x};
 const add=(a,b)=>{let n=a+b;if(!Number.isSafeInteger(n))fail('Reward exceeds integer range');return n};
 const obj=(k,def,arr=false)=>{let x=d[k]===undefined?def:JSON.parse(d[k]);if(!x||typeof x!=='object'||Array.isArray(x)!==arr)fail('Invalid saved '+k);return x};
 const set=(k,v)=>d[k]=JSON.stringify(v);
 function bagItem(s,name,n,ico='🎁'){s.kho=s.kho||{};let v=Object.hasOwn(s.kho,name)?s.kho[name]:{ico,qty:0};v.qty=add(num(v.qty),n);s.kho[name]=v;}
 function guild(){return obj('guild_state',{});}
 for(const r of rs){const n=r.n,id=Number(r.id);switch(r.t){
 case 'gold':case 'silver':case 'rice':{const k=r.t+'_val',defs={gold:2291,silver:21873054,rice:2549836};d[k]=String(add(num(d[k],blank?0:defs[r.t]),n));break;}
 case 'hammer':d.ham_spent=String(add(num(d.ham_spent),-n));break;
 case 'pill':{const s=obj('sta_state',{v:Math.max(1,Math.floor(Number(cfg.stamina?.max)||200)),t:now,pills:0});s.pills=add(num(s.pills),n);set('sta_state',s);break;}
 case 'than':case 'tien':case 'item':{const s=guild();bagItem(s,r.t==='than'?'Thần Đan':r.t==='tien'?'Tiên Đan':r.name,n,'🎁');set('guild_state',s);break;}
 case 'shard':case 'tsshard':case 'ltshard':{const k={shard:'hero_shards',tsshard:'ts_shards',ltshard:'lt_shards'}[r.t],s=obj(k,{});s[id]=add(num(s[id]),n);set(k,s);break;}
 case 'treasure':case 'linhthu':{const k=r.t==='treasure'?'ts_bag':'lt_bag';if(k==='ts_bag'&&!blank&&d[k]===undefined)fail('Legacy treasure bag must be initialized first');const a=obj(k,[],true);let u=a.reduce((m,x)=>Math.max(m,num(x.u)),0);for(let i=0;i<n;i++){u=add(u,1);a.push({u,id,lv:0,star:0,f:-1,...(k==='ts_bag'?{exp:0}:{})});}set(k,a);break;}
 case 'exp':{let lv=Math.min(1000,Math.max(blank?1:74,num(d.acc_level,blank?1:74))),xp=num(d.acc_exp);if(lv<1000){xp=add(xp,n);const base=Math.max(1,Number(cfg.exp?.base)||3000),g=Number(cfg.exp?.growth??10),gr=1+Math.max(0,Number.isFinite(g)?g:10)/100;while(lv<1000){const v=Math.round(base*Math.pow(gr,lv-1)),need=Number.isFinite(v)?Math.max(1,v):Number.MAX_SAFE_INTEGER;if(xp<need)break;xp-=need;lv++;}if(lv===1000)xp=0;d.acc_level=String(lv);d.acc_exp=String(xp);}break;}
 case 'beast':case 'tshard':{const s=guild();if(!s.tt){s.tt={cur:'Kỳ Lân',own:{'Kỳ Lân':{lv:1,star:1,exp:0}},sh:{},slots:{},sel:0,prev:null,freeAt:0,cc:{day:'',left:3}};s.kho=s.kho||{};for(const [name,qty,ico] of [['Thú Hồn',100,'🟠'],['Thú Linh',10,'🔥'],['Dị Linh',10,'🎭'],['Đá Nữ Oa',400,'🔻']])s.kho[name]={ico,qty};}const t=s.tt;t.own=t.own||{};t.sh=t.sh||{};if(r.t==='beast'){if(!Object.hasOwn(t.own,r.name))t.own[r.name]={lv:1,star:1,exp:0};}else t.sh[r.name]=add(num(t.sh[r.name]),n);set('guild_state',s);break;}
 default:fail('Unsupported reward');}}
 if(new TextEncoder().encode(JSON.stringify(d)).length>800000)fail('Save too large');return d;
}
if(typeof module==='object' && module.exports) module.exports={validateRewards,applyRewards};
else window.GiftRewards={validateRewards,applyRewards};
})();
