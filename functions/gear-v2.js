'use strict';
// Frozen default stat formulas from game.js, no player-supplied totals/ownership.
const {treasure,pets,grade,tier,rates}=require('./gear-v2-catalog.json');
const keys=['hp','atk','def','spd','regen','dodge','acc','crit','critDmg','tough','pierce','block'];
const petRules={1:{pct:{atk:8},flat:{pierce:500}},2:{pct:{hp:8,atk:4}},3:{pct:{atk:5},flat:{critDmg:10}},4:{pct:{hp:8,def:10},flat:{block:3}},5:{pct:{dodge:10},flat:{tough:5}},6:{pct:{hp:6,regen:10}}};
const sets=[{ids:[6,8,9],pct:{atk:8},flat:{pierce:1000}},{ids:[1,7,8],pct:{hp:10,def:8}},{ids:[1,7,9],pct:{dodge:8},flat:{acc:50}}];
function check(ok,msg){if(!ok)throw Error(msg);}
function bounded(v,min,max){check(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max,'Chỉ số trang bị ngoài giới hạn');return v;}
function item(t,defs,max){check(t&&typeof t==='object'&&!Array.isArray(t)&&Number.isInteger(t.id)&&Object.hasOwn(defs,t.id),'Loại vật phẩm không hợp lệ');for(const [k,n] of [['lv',max],['star',10]])check(Number.isInteger(t[k])&&t[k]>=0&&t[k]<=n,'Cấp/sao vật phẩm không hợp lệ');return defs[t.id];}
function empty(){return Object.fromEntries(keys.map(k=>[k,0]));}
function addRule(out,r,base){for(const [k,v] of Object.entries(r?.pct||{}))out[k]+=Math.round((base[k]||0)*v/100);for(const [k,v] of Object.entries(r?.flat||{}))out[k]+=v;}
function normalizeBase(v){check(v&&typeof v==='object'&&!Array.isArray(v),'Thiếu gear.base (chỉ số cơ bản)');bounded(v.hp,1,1e12);bounded(v.atk,1,1e9);return Object.fromEntries(keys.map(k=>[k,bounded(v[k]??0,0,1e12)]));}
function calculate(gear){check(gear&&typeof gear==='object'&&!Array.isArray(gear),'Gear không hợp lệ');const base=normalizeBase(gear.base),ts=gear.treasures??[],pet=gear.pet??null;check(Array.isArray(ts)&&ts.length<=3,'Tối đa 3 bảo vật mỗi khung');const bv=empty(),linh=empty(),bvset=empty(),ltpass=empty();const ids=new Set();for(const t of ts){const d=item(t,treasure,100);check(!ids.has(t.id),'Trùng loại bảo vật trên cùng khung');ids.add(t.id);const [a,b]=rates[tier[grade[t.id]]];const factor=1+a/100*t.star+b/100*t.lv;for(const [k,v] of d.stats){let n=v*factor;if(k==='hp'||k==='atk')n=Math.round(base[k]*n/100);const key=k==='hpFlat'?'hp':k==='atkFlat'?'atk':k==='heal'?'regen':k;check(keys.includes(key),'Loại chỉ số không hợp lệ');bv[key]+=n;}}
 if(pet){const d=item(pet,pets,25);for(const [k,v,g] of d.stats)linh[k==='heal'?'regen':k]+=Math.round(v*(1+.5*pet.star)*(1+g*pet.lv)*10)/10;addRule(ltpass,petRules[pet.id],base);}
 for(const r of sets)if(r.ids.every(id=>ids.has(id)))addRule(bvset,r,base);
 const total=Object.fromEntries(keys.map(k=>[k,bv[k]+linh[k]+bvset[k]+ltpass[k]]));return {bv,linh,bvset,ltpass,total};}
// Only admin may use these inputs to create a TEST profile. u is verified pre-gear total, gear.base is verified core base for % passives.
function applyGear(u){if(!u||typeof u!=='object'||Array.isArray(u))throw Error('Tướng không hợp lệ');if(!u.gear)return {...u};bounded(u.hp,1,1e12);bounded(u.atk,1,1e9);const {total}=calculate(u.gear),out={...u};delete out.gear;for(const k of keys){const v=bounded(u[k]??(k==='acc'?300:k==='spd'?100:0),0,1e12)+total[k];out[k]=['hp','atk','def','regen','spd'].includes(k)?Math.round(v):k==='dodge'?Math.round(v*10)/10:k==='block'?Math.min(100,v):v;}return out;}
module.exports={calculate,applyGear};
