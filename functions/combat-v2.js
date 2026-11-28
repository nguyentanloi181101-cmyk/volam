'use strict';
// Isolated test engine. Explicitly reject unported heroes rather than invent an ultimate.
const {createHash}=require('node:crypto');
const {roster}=require('./server-combat');
const {basicStrike}=require('./combat-core');
const {heroes,cp}=require('./combat-v2-catalog.json');
const NPC=Object.freeze({99001:'Lính Cầm Cờ',99002:'Lính Cầm Kiếm',99003:'Lính Cầm Cung',99004:'Lính Cầm Đao',99005:'Lính Cầm Chuỳ',99006:'Lính Cầm Thương',99007:'Boss Bang'});
const supported=Object.freeze(Object.keys(heroes).map(Number).filter(id=>id!==1));
const stats=['atk','def','spd','dodge','acc','crit','critDmg','tough','pierce','block'];
const baseHL={atk:150,skill:75,sup:100,heal:180,tank:250};
function integer(x,a,b){if(!Number.isInteger(x)||x<a||x>b)throw Error('Giá trị ngoài giới hạn '+a+'–'+b);return x;}
function params(id,tier){integer(tier,0,4);if(!Object.hasOwn(heroes,id))throw Error('ID tướng không hợp lệ');if(tier&&!cp[id])throw Error('Tướng chưa có Công Pháp');return {...heroes[id].params,...(tier?cp[id].tiers[tier-1]:{})};}
function team(input,allowNpc=false){const basic=roster(input,true);if(basic.length>5)throw Error('Đội hình Ulti TEST tối đa 5 tướng');const seen=new Set();return basic.map((b,i)=>{const x=input[i],id=integer(x.id,0,99999);if(allowNpc&&Object.hasOwn(NPC,id)){if(seen.has(id))throw Error('Trùng đơn vị');seen.add(id);return {...b,id,name:NPC[id],role:'atk',tier:0,skillLv:1,quality:0,regen:0,npc:true};}if(id!==1&&!supported.includes(id))throw Error('Ulti chưa chuyển: '+id);if(seen.has(id))throw Error('Trùng tướng');seen.add(id);const h=heroes[id];params(id,x.tier??0);return {...b,id,name:h.name,role:h.role,tier:integer(x.tier??0,0,4),skillLv:integer(x.skillLv??1,1,10),quality:integer(x.quality??0,0,6),regen:integer(x.regen??0,0,1e9)};});}
function hl(u){return ((params(u.id,u.tier).CP_HL!==undefined?params(u.id,u.tier).CP_HL*100:baseHL[u.role])+7*(u.skillLv-1)+15*u.quality)/100;}
function random(seed){let i=0;return ()=>createHash('sha256').update(seed+':'+i++).digest().readUInt32BE(0)/4294967296;}
function simulate(a,b,seed,rounds=10,orderMode='speed',options={}){
 integer(rounds,1,options.guildBoss?30:20);if(!['speed','team-first'].includes(orderMode))throw Error('Thứ tự không hợp lệ');if(typeof seed!=='string'||seed.length>128)throw Error('Seed không hợp lệ');
 const rng=random(seed),log=[],damage=[0,0],hits=[0,0];let round=0;
 const teams=[team(a),team(b,options.npc===true||!!options.guildBoss)].map((t,side)=>t.map(u=>({...u,max:u.hp,side,rage:u.npc?0:heroes[u.id].startRage??(u.role==='skill'||u.role==='sup'||u.role==='tank'?100:50),mods:[],stun:0,silence:0,noBuff:0,noHeal:0,ccImmune:0,immortal:u.id===1?3:0,moon:null,dots:{},hpReturn:null,healMul:0,exploded:false,charm:false})));
 if(options.initialHp!==undefined){if(!Array.isArray(options.initialHp)||options.initialHp.length!==teams[0].length)throw Error('HP đầu trận không hợp lệ');teams[0].forEach((u,i)=>{u.hp=integer(options.initialHp[i],0,u.max);});}
 const boss=options.guildBoss?teams[1][0]:null;
 if(boss&&(teams[1].length!==1||boss.id!==99007||!Number.isSafeInteger(options.guildBoss.maxHp)||options.guildBoss.maxHp<boss.hp||!Number.isSafeInteger(options.guildBoss.bonus)||options.guildBoss.bonus<0))throw Error('Boss không hợp lệ');
 if(boss)boss.max=options.guildBoss.maxHp;
 const all=()=>teams.flat(),alive=s=>teams[s].filter(u=>u.hp>0),key=u=>u.ghost?'1:cast':u.side+':'+u.slot;
 const emit=(kind,u,more={})=>{if(log.length>=12000)throw Error('Nhật ký quá lớn');log.push({round,kind,unit:key(u),...more});};
 const foes=u=>alive(u.charm?u.side:1-u.side).filter(x=>x!==u), allies=u=>alive(u.charm?1-u.side:u.side);
 const select=(arr,n)=>{const copy=arr.slice();for(let i=copy.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[copy[i],copy[j]]=[copy[j],copy[i]];}return copy.slice(0,n);};
 const value=(u,k)=>(u[k]??0)+u.mods.filter(m=>m.k===k).reduce((s,m)=>s+m.d,0);
 const view=u=>({...u,...Object.fromEntries(stats.map(k=>[k,Math.max(0,value(u,k))]))});
 function mod(u,k,d,t,tag){if(!d||u.hp<=0||(u===boss&&d<0)||(d>0&&u.noBuff))return;const i=u.mods.findIndex(m=>m.k===k&&m.tag===tag);if(i>=0)u.mods.splice(i,1);u.mods.push({k,d,until:round+t+1,tag});emit('mod',u,{stat:k,delta:d,turns:t,tag});}
 function pct(u,k,p,t,tag){let d=Math.round(value(u,k)*p);if(k==='block'&&d>0)d=Math.min(d,100-value(u,k));if(k==='atk'&&d<0)d=Math.max(d,1-value(u,k));mod(u,k,d,t,tag);}
 function block(u,p,t,tag){const base=baseWithout(u,'block',tag);mod(u,'block',Math.max(-base,Math.min(Math.round(p*100),100-base)),t,tag);}
 function baseWithout(u,k,tag){return value(u,k)-(u.mods.find(m=>m.k===k&&m.tag===tag)?.d||0);}
 function status(u,k,t){if(u.hp<=0||u===boss)return;u[k]=Math.max(u[k]||0,t);emit(k,u,{turns:t});}
 function heal(u,raw,restore=false){if(u.hp<=0||(!restore&&u.noHeal))return;const n=Math.max(0,Math.min(u.max-u.hp,Math.round(raw*(restore?1:1+Math.max(0,value(u,'healMul'))))));u.hp+=n;if(n)emit(restore?'hpReturn':'heal',u,{amount:n,hp:u.hp});}
 function dot(u,t,k,p,turns){if(t.hp<=0||t===boss)return;const old=t.dots[k];t.dots[k]={source:u,turns:Math.max(old?.turns||0,turns),pct:Math.max(old?.pct||0,p)};emit(k,t,{turns,pct:p});}
 function cleanse(u){u.mods=u.mods.filter(m=>m.d>=0);u.stun=u.silence=u.noBuff=u.noHeal=0;u.dots={};u.hpReturn=null;emit('cleanse',u);}
 function damageTo(u,t,amount,{kind='direct',ignoreImmortal=false,reflect=false}={}){if(t.hp<=0)return 0;let n=Math.max(0,Math.round(amount)),refl=0;const before=t.hp;
  if(t===boss&&n>0){if(u.side===0)n=n*3+options.guildBoss.bonus;n=Math.min(n,Math.max(1,Math.round(options.guildBoss.maxHp*(kind==='hit'?0.03:0.01))));}
  if(reflect&&n>0&&t.moon){refl=Math.round(n*t.moon.reflect);n=Math.max(1,Math.round(n*t.moon.take));}
  if(t.immortal&&!ignoreImmortal&&n>=t.hp){n=Math.max(0,t.hp-1);emit('immortal',t);}
  const dealt=Math.min(t.hp,n);t.hp-=dealt;if(!t.ghost)damage[1-t.side]+=dealt;
  if(kind!=='hit')emit(kind,u,{target:key(t),amount:dealt,hp:t.hp});
  if(t.hp<=0){t.stun=0;t.moon=null;t.dots={};t.hpReturn=null;}
  if(t.hp>0&&before>=t.max*.1&&t.hp<t.max*.1&&!t.noBuff){const guardian=alive(t.side).filter(x=>x!==t&&x.id===84621).sort((a,b)=>params(b.id,b.tier).STINH_BLOCK-params(a.id,a.tier).STINH_BLOCK)[0];if(guardian){const p=params(guardian.id,guardian.tier);block(t,p.STINH_BLOCK,p.STINH_TURNS,'stinh:block');}}
  if(t.id===61813&&t.hp>0&&t.hp<t.max*params(t.id,t.tier).HCC_HP&&!t.exploded){t.exploded=true;t.hp=0;t.rage=0;emit('explode',t);for(const e of alive(1-t.side))damageTo(t,e,params(t.id,t.tier).HCC_BLAST,{kind:'blast',ignoreImmortal:true});}
  if(refl>0){const to=u.hp>0&&u.side!==t.side?u:select(alive(1-t.side),1)[0];if(to)damageTo(t,to,refl,{kind:'reflect'});}
  return dealt;
 }
 function strike(u,t,raw,ignoreDef=false,ignoreImmortal=false){if(t.hp<=0||u.hp<=0)return;const target=view(t);const r=basicStrike(view(u),target,Math.max(0,raw)+(ignoreDef?target.def:0));const dealt=damageTo(u,t,r.total,{kind:'hit',reflect:r.hit,ignoreImmortal});if(r.hit)hits[u.side]++;emit('hit',u,{target:key(t),amount:dealt,hit:r.hit,hp:t.hp,main:r.main,crit:r.crit,pierce:r.pierce});}
 const multi=(u,targets,n,raw,ignore=false,bypass=false)=>{for(let i=0;i<n;i++)for(const t of targets)if(t.hp>0&&u.hp>0)strike(u,t,raw,ignore,bypass);};
 const stun=(u,t)=>{if(u.hp>0&&!u.ccImmune&&u!==boss){u.stun=Math.max(u.stun,t);emit('stun',u,{turns:t});}else if(u.hp>0)emit('immune',u,{effect:'stun'});};
 const topAtk=es=>es.slice().sort((a,b)=>value(b,'atk')-value(a,'atk')||a.slot-b.slot)[0];
 function hpCut(u,t,p,turns){damageTo(u,t,Math.max(1,Math.round(t.hp*p)),{kind:'hpCut'});if(t.hp>0&&t!==boss&&turns)t.hpReturn={turns,pct:p};}
 function ult(u){const p=params(u.id,u.tier),as=allies(u),es=foes(u),raw=()=>Math.max(1,value(u,'atk'))*hl(u);let targets;emit('ult',u,{hero:u.id,tier:u.tier,hl:hl(u)});switch(u.id){
 case 73649:{targets=select(es,p.DQ_TARGETS);const per=raw()/p.DQ_HITS;for(const a of as){mod(a,'acc',p.DQ_ACC,p.DQ_TURNS,'DQ:acc');mod(a,'dodge',p.DQ_DODGE,p.DQ_TURNS,'DQ:dodge');}for(const e of targets){mod(e,'acc',-p.DQ_ACC,p.DQ_TURNS,'DQ:acc');mod(e,'dodge',-p.DQ_DODGE,p.DQ_TURNS,'DQ:dodge');}multi(u,targets,p.DQ_HITS,per);break;}
 case 58372:{targets=select(es,p.DPBB_TARGETS);const per=raw()/p.DPBB_HITS;mod(u,'pierce',p.DPBB_PIERCE,p.DPBB_TURNS,'DPBB:up');for(const e of targets)mod(e,'pierce',-Math.round(Math.max(0,baseWithout(e,'pierce','DPBB:down'))*p.DPBB_DOWN),p.DPBB_TURNS,'DPBB:down');multi(u,targets,p.DPBB_HITS,per);break;}
 case 91763:{targets=es.slice().sort((a,b)=>value(b,'atk')-value(a,'atk')||a.slot-b.slot).slice(0,1);mod(u,'atk',Math.round(baseWithout(u,'atk','TLN:atk')*p.TLN_ATK_UP),p.TLN_ATK_TURNS,'TLN:atk');mod(u,'dodge',p.TLN_DODGE,p.TLN_DODGE_TURNS,'TLN:dodge');multi(u,targets,p.TLN_HITS,raw()/p.TLN_HITS,true);break;}
 case 90770:for(const a of as){pct(a,'dodge',p.LTP_DODGE,p.LTP_TURNS,'LTP:dodge');pct(a,'atk',p.LTP_ATK,p.LTP_TURNS,'LTP:atk');}multi(u,es,p.LTP_HITS,raw()/p.LTP_HITS);break;
 case 97950:targets=select(es,p.TMXT_TARGETS);for(const a of as)pct(a,'dodge',p.TMXT_DODGE,p.TMXT_TURNS,'TMXT:dodge');multi(u,targets,p.TMXT_HITS,raw()/p.TMXT_HITS);for(const e of targets)stun(e,p.TMXT_STUN);break;
 case 86427:targets=select(es,p.PTD_TARGETS);mod(u,'crit',p.PTD_CRIT,p.PTD_TURNS,'PTD:crit');mod(u,'critDmg',p.PTD_CDMG,p.PTD_TURNS,'PTD:cdmg');multi(u,targets,p.PTD_HITS,raw()/p.PTD_HITS);break;
 case 16:for(const e of es)for(const k of stats)if(k==='block'&&u.tier)block(e,-p.ND_ALL_DOWN,p.ND_TURNS,'nd:block');else pct(e,k,-p.ND_ALL_DOWN,p.ND_TURNS,'nd:'+k);break;
 case 17:for(const a of as)for(const k of stats)if(k==='block'&&u.tier)block(a,p.VTD_ALL_UP,p.VTD_TURNS,'vtd:block');else pct(a,k,p.VTD_ALL_UP,p.VTD_TURNS,'buff:vtd:'+k);break;
 case 8:multi(u,es,p.TL_HITS,raw()/p.TL_HITS);for(const a of as)if(a.hp>0&&!a.noBuff){a.rage=Math.min(100,a.rage+p.TL_RAGE);emit('rage',a,{rage:a.rage});}break;
 case 18:{const per=raw()/p.MT_HITS;for(const a of as)pct(a,'acc',p.MT_ACC_UP,p.MT_TURNS,'mt:acc');for(const e of es)pct(e,'acc',-p.MT_ACC_DOWN,p.MT_TURNS,'mt:accd');multi(u,es,p.MT_HITS,per);break;}
 case 23:{const per=raw()/p.TP_HITS;for(const e of es)pct(e,'spd',-p.TP_SLOW,p.TP_SLOW_TURNS,'tp:slow');multi(u,es,p.TP_HITS,per);for(const e of select(foes(u),p.TP_SILENCE_TARGETS)){status(e,'silence',p.TP_SILENCE_TURNS);}break;}
 case 59787:multi(u,es,p.TTINH_HITS,raw()/p.TTINH_HITS);for(const e of es)if(e.hp>0){e.rage=0;emit('rage',e,{rage:0});stun(e,p.TTINH_STUN);}for(const a of as)if(a!==u&&a.hp>0){a.rage=100;emit('rage',a,{rage:100});}break;
 case 67926:multi(u,es,p.TDE_HITS,raw()/p.TDE_HITS);for(const e of es)if(e.hp>0){stun(e,p.TDE_FREEZE);if(!e.ccImmune&&e!==boss)emit('freeze',e,{turns:p.TDE_FREEZE});}break;
 case 19:{const per=raw()/p.TM_HITS;for(const a of as)block(a,p.TM_BLOCK_UP,p.TM_TURNS,'tm:blk');for(const e of es)block(e,-p.TM_BLOCK_DOWN,p.TM_TURNS,'tm:blkd');multi(u,es,p.TM_HITS,per);break;}
 case 0:{const per=raw()/p.TADE_HITS;for(const a of as)mod(a,'pierce',p.TADE_PIERCE,p.TADE_PIERCE_TURNS,'tade');for(let i=0;i<p.TADE_HITS;i++)for(const e of es)if(e.hp>0&&u.hp>0){strike(u,e,per,false,true);mod(e,'spd',-Math.round(baseWithout(e,'spd','tade')*p.TADE_SLOW),p.TADE_SLOW_TURNS,'tade');}break;}
 case 1:for(const a of select(teams[u.charm?1-u.side:u.side].filter(x=>x.hp===0&&!x.exploded),p.REVIVE_COUNT)){a.hp=Math.max(1,Math.round(a.max*p.REVIVE_HP_PCT));a.rage=0;emit('revive',a,{hp:a.hp,by:key(u)});}break;
 case 2:for(const a of as){cleanse(a);if(!a.noBuff){a.moon={turns:p.MOON_TURNS,reflect:p.MOON_REFLECT,take:p.MOON_TAKE};emit('moon',a,{...a.moon});}}break;
 case 3:{const per=raw()/p.DUCO_HIT_COUNT;for(let i=0;i<p.DUCO_HIT_COUNT;i++)for(const e of es)if(e.hp>0&&u.hp>0){strike(u,e,per);if(i===0)pct(e,'spd',-p.DUCO_SLOW,p.DUCO_BUFF_TURNS,'duco');}for(const a of as)pct(a,'spd',p.DUCO_HASTE,p.DUCO_BUFF_TURNS,'duco');break;}
 case 4:if(u.tier)for(const e of es)dot(u,e,'bleed',p.TAICHI_BLEED_PCT,p.TAICHI_BLEED_TURNS);multi(u,es,p.TAICHI_HITS,raw()/p.TAICHI_HITS);for(const e of select(foes(u),p.CP_TAICHI_COUNT??1))stun(e,p.TAICHI_BLEED_TURNS);break;
 case 5:for(const a of as)heal(a,hl(u)*(value(u,'atk')+(u.tier?0:value(u,'def'))));break;
 case 6:for(const a of as)mod(a,'crit',Math.max(1,Math.round(value(a,'crit')*p.HML_FAN_CRIT)),p.HML_FAN_TURNS,'hml');for(const e of es)mod(e,'spd',-Math.round(baseWithout(e,'spd','hml')*p.HML_FAN_SLOW),p.HML_FAN_TURNS,'hml');multi(u,es,p.HML_FAN_HITS,raw()/p.HML_FAN_HITS);break;
 case 7:for(const e of es)hpCut(u,e,p.PD_HP_PCT,p.PD_HP_TURNS);multi(u,es,p.DRAGON_TIERS,raw()/p.DRAGON_TIERS);mod(u,'atk',Math.round(baseWithout(u,'atk','pham-dao')*p.PD_ATK_BUFF),p.PD_BUFF_TURNS,'pham-dao');break;
 case 9:for(const e of es)pct(e,'def',-p.HTT_DEF_DOWN,p.HTT_DEF_TURNS,'htt');multi(u,es,p.HTT_HITS,raw()/p.HTT_HITS);for(const e of es)if(e.hp>0)hpCut(u,e,p.HTT_HP_PCT,0);break;
 case 10:for(const e of es){if(value(u,'acc')-value(e,'dodge')<200){emit('miss',u,{target:key(e)});continue;}hpCut(u,e,p.SKEL_PCT,p.PD_HP_TURNS);multi(u,[e],p.SKEL_HITS,raw()/p.SKEL_HITS);if(e.hp>0&&e.hp<=e.max*p.EXEC_PCT){e.immortal=0;damageTo(u,e,e.hp,{kind:'execute',ignoreImmortal:true});}}break;
 case 11:{const flags=Array.from({length:p.GO_STONES},()=>select(es,1)[0]);for(const e of flags)if(e?.hp>0)damageTo(u,e,Math.max(1,Math.round(e.hp*p.GO_STONE_PCT)),{kind:'flag',reflect:true});const live=foes(u),top=topAtk(live);if(top){stun(top,p.VNT_STUN_TOP);for(const e of select(live.filter(x=>x!==top),p.VNT_STUN_OTHERS))stun(e,p.VNT_STUN_OTHER);}break;}
 case 12:{const dg=baseWithout(u,'dodge','lb:dodge')*p.LB_DODGE_MULT,sp=baseWithout(u,'spd','lb:spd')*p.LB_SPD_MULT,amt=Math.round(u.max*p.LB_HEAL_MULT);for(const a of as)if(!a.noBuff){mod(a,'dodge',dg,p.LB_TURNS,'lb:dodge');mod(a,'spd',sp,p.LB_TURNS,'lb:spd');mod(a,'regen',amt,p.LB_TURNS-1,'lb:regen');heal(a,amt);}break;}
 case 13:for(const a of as)pct(a,'atk',p.BC_ATK_UP,p.BC_TURNS,'bc');for(const e of es)pct(e,'def',-p.BC_DEF_DOWN,p.BC_TURNS,'bc');multi(u,es,p.BC_DMG_HITS,raw()/p.BC_DMG_HITS);break;
 case 14:for(const a of as)pct(a,'crit',p.DT_CRIT,p.DT_TURNS,'dt');for(const e of es)pct(e,'crit',-p.DT_CRIT,p.DT_TURNS,'dt');multi(u,es,p.DT_HITS,raw()/p.DT_HITS);break;
 case 15:for(const e of es){pct(e,'def',-p.TD_DEF_DOWN,p.TD_TURNS,'td');pct(e,'spd',-p.TD_SPD_DOWN,p.TD_TURNS,'td');hpCut(u,e,p.TD_HP_DOWN,0);}break;
 case 20:for(const a of as)pct(a,'dodge',p.QA_DODGE_UP,p.QA_TURNS,'qa:dg');for(const e of es)pct(e,'dodge',-p.QA_DODGE_DOWN,p.QA_TURNS,'qa:dgd');multi(u,es,p.QA_HITS_UP+p.QA_HITS_DOWN,raw()/(p.QA_HITS_UP+p.QA_HITS_DOWN));break;
 case 21:targets=select(es,p.HR_TARGETS);for(const [k,x] of [['crit',p.HR_CRIT_UP],['critDmg',p.HR_CDMG_UP],['acc',p.HR_ACC_UP]])pct(u,k,x,p.HR_TURNS,'hr:'+k);multi(u,targets,p.HR_HITS,raw()/p.HR_HITS);break;
 case 22:targets=select(es,p.BQ_CLONES);pct(u,'crit',p.BQ_CRIT_UP,p.BQ_TURNS,'bq:crit');multi(u,targets,p.BQ_HITS,raw()/p.BQ_HITS);for(const e of targets){stun(e,p.BQ_STUN);status(e,'noHeal',p.CP_BQ_NOHEAL??p.BQ_TURNS);}break;
 case 24:{const per=raw()/p.DY_HITS;mod(u,'pierce',p.DY_PIERCE,p.DY_PIERCE_TURNS,'dy:pierce');for(const e of es)block(e,-p.DY_BLOCK_DOWN,p.DY_TURNS,'dy:blk');let t=topAtk(es);for(let i=0;i<p.DY_HITS&&u.hp>0;i++){if(!t?.hp)t=topAtk(foes(u));if(!t)break;strike(u,t,per);}break;}
 case 25:{const per=Math.round(value(u,'atk')*(u.tier?p.QA_HEAL:hl(u)));for(const a of as)if(!a.noBuff){block(a,p.QA_BLOCK_UP,p.QY_TURNS,'qa:blk');mod(a,'regen',per,p.QY_TURNS,'qa:regen');}for(const e of es)pct(e,'pierce',-p.QA_PIERCE_DOWN,p.QY_TURNS,'qa:pi');break;}
 case 26:for(const e of es){pct(e,'acc',-p.DTA_ACC_DOWN,p.DTA_TURNS,'dta:acc');pct(e,'dodge',-p.DTA_DODGE_DOWN,p.DTA_TURNS,'dta:dodge');}multi(u,es,p.DTA_HITS,raw()/p.DTA_HITS);break;
 case 27:for(const e of es)mod(e,'spd',-baseWithout(e,'spd','llg:root'),p.LLG_TURNS,'llg:root');multi(u,es,p.LLG_HITS,raw()/p.LLG_HITS);break;
 case 28:{const priority=e=>['skill','atk','heal'].includes(e.role);targets=select(es.filter(priority),es.length).concat(select(es.filter(e=>!priority(e)),es.length)).slice(0,p.NK_CLONES);pct(u,'atk',p.NK_ATK_UP,p.NK_ATK_TURNS,'nk:atk');multi(u,targets,p.NK_HITS+1,raw()/(p.NK_HITS+1),true);break;}
 case 29:for(const a of as)pct(a,'atk',p.NT_ATK_UP,p.NT_ATK_TURNS,'nt:atk');for(const e of es)pct(e,'dodge',-p.NT_DODGE_DOWN,p.NT_DODGE_TURNS,'nt:dodge');multi(u,es,p.NT_HITS,raw()/p.NT_HITS);for(const e of es)dot(u,e,'burn',p.NT_BURN_PCT,p.NT_BURN_TURNS);break;
 case 30:for(const a of as)mod(a,'tough',p.SB_TOUGH_UP,p.SB_TURNS,'sb:tough');for(const e of es)mod(e,'tough',-p.SB_TOUGH_DOWN,p.SB_TURNS,'sb:tough');multi(u,es,p.SB_HITS,raw()/p.SB_HITS);break;
 case 31:pct(u,'def',p.BG_DEF_UP,p.BG_DEF_TURNS,'bg:def');heal(u,u.max*p.BG_HEAL);break;
 case 32:{multi(u,es,p.BCT_HITS,raw()/p.BCT_HITS);const cand=foes(u).filter(e=>e!==boss&&!e.charm&&!e.ccImmune),priority=e=>e.role==='atk'||e.role==='skill';const chosen=select(cand.filter(priority),cand.length).concat(select(cand.filter(e=>!priority(e)),cand.length)).slice(0,p.CP_BCT_CHARM??1);for(const v of chosen){if(!u.hp)break;if(!v.hp)continue;v.charm=true;emit('charm',v,{by:key(u)});try{if(foes(v).length){if(v.npc){v.rage=0;emit('ult',v,{hero:v.id,tier:0,hl:1});for(let i=0;i<3&&v.hp>0;i++){const t=select(foes(v),1)[0];if(t)strike(v,t,value(v,'atk')/3);}}else{v.rage=heroes[v.id].alwaysUlt||v.role==='skill'?100:0;ult(v);}}}finally{v.charm=false;}}break;}
 case 33:for(const a of as)mod(a,'healMul',p.LQ_HEAL_UP,p.LQ_HEAL_TURNS,'lq:heal');for(const e of es)status(e,'noHeal',p.LQ_NOHEAL_TURNS);multi(u,es,p.LQ_HITS,raw()/p.LQ_HITS);break;
 case 34:for(const a of as){pct(a,'crit',p.DL_CRIT_UP,p.DL_TURNS,'dl:crit');pct(a,'critDmg',p.DL_CDMG_UP,p.DL_TURNS,'dl:cdmg');}multi(u,es,p.DL_HITS,raw()/p.DL_HITS);break;
 case 58271:{const xBySize={1:[24],2:[34,14],3:[35,15,15],4:[35,35,13,13],5:[22,36,36,9,9]},x=e=>xBySize[teams[e.side].length][e.slot];const front=Math.max(...es.map(x));targets=es.filter(e=>front-x(e)<=2);multi(u,targets,p.HDE_HITS,raw()/p.HDE_HITS);for(const e of targets)dot(u,e,'burn',p.HDE_BURN_PCT,p.HDE_BURN_TURNS);break;}
 case 58316:pct(u,'crit',p.LD_CRIT_UP,p.LD_TURNS,'ld:crit');pct(u,'critDmg',p.LD_CDMG_UP,p.LD_TURNS,'ld:cdmg');for(const e of es)if(u.tier)pct(e,'tough',-p.LD_TOUGH_DOWN/100,p.LD_TURNS,'ld:tough');else mod(e,'tough',-p.LD_TOUGH_DOWN,p.LD_TURNS,'ld:tough');multi(u,es,p.LD_HITS,raw()/p.LD_HITS);break;
 case 61813:targets=es.slice().sort((a,b)=>a.hp-b.hp||a.slot-b.slot).slice(0,1);for(const e of es){e.mods=e.mods.filter(m=>m.d<=0);e.moon=null;e.immortal=e.ccImmune=0;status(e,'silence',p.HCC_SILENCE);status(e,'noBuff',p.HCC_NOBUFF);}multi(u,targets,p.HCC_HITS,raw()/p.HCC_HITS);break;
 case 63917:mod(u,'pierce',p.LDT_PIERCE_UP,p.LDT_TURNS,'ldt:pierce');for(const e of es){pct(e,'def',-p.LDT_DEF_DOWN,p.LDT_TURNS,'ldt:def');block(e,-p.LDT_BLOCK_DOWN,p.LDT_TURNS,'ldt:block');}multi(u,es,p.LDT_HITS,raw()/p.LDT_HITS);break;
 case 84621:targets=[topAtk(es)];for(const a of as)if(!a.noBuff){mod(a,'def',Math.round(baseWithout(a,'def','stinh:def')*p.STINH_DEF),p.STINH_TURNS,'stinh:def');status(a,'ccImmune',p.STINH_TURNS);}for(const e of es)mod(e,'atk',-Math.round(baseWithout(e,'atk','stinh:atk')*p.STINH_ATK),p.STINH_TURNS,'stinh:atk');multi(u,targets,p.STINH_HITS,raw()/p.STINH_HITS);break;
 default:throw Error('Ulti chưa chuyển');}}
 const bossHistory=[];
 function bossAct(u){let doUlt=rng()<.5;if(bossHistory.length>=2&&bossHistory.at(-1)===bossHistory.at(-2))doUlt=bossHistory.at(-1)==='normal';const kind=doUlt?'ult':'normal';bossHistory.push(kind);if(doUlt){const id=select(supported,1)[0];emit('bossCast',u,{hero:id});const ghost={...u,id,role:heroes[id].role,tier:0,quality:0,skillLv:1,hp:u.max,max:u.max,mods:u.mods.map(m=>({...m})),stun:0,silence:0,noBuff:0,noHeal:0,ccImmune:0,immortal:0,moon:null,dots:{},hpReturn:null,charm:false,npc:false,ghost:true};ult(ghost);}else{const t=select(alive(0),1)[0];emit('normal',u);if(t)strike(u,t,value(u,'atk'));}}
 const rank=u=>({tank:0,heal:1,sup:2,atk:3,skill:4})[u.role];
 for(round=1;round<=rounds&&alive(0).length&&alive(1).length;round++){
 for(const u of all()){u.mods=u.mods.filter(m=>m.until>round);}
 const pending=new Set(all().filter(u=>u.hp>0));while(pending.size&&alive(0).length&&alive(1).length){const order=[...pending].filter(u=>u.hp>0).sort((a,b)=>orderMode==='team-first'?a.side-b.side||a.slot-b.slot:value(b,'spd')-value(a,'spd')||a.side-b.side||a.slot-b.slot);if(!order.length)break;const u=order[0];pending.delete(u);if(u.stun){u.stun--;emit('skip',u,{reason:'stun'});continue;}
 if(u===boss&&options.guildBoss.borrowed===true){bossAct(u);continue;}
 if(u.npc){const es=alive(1-u.side),t=select(es,1)[0];if(u!==boss&&u.rage>=100&&!u.silence){u.rage=0;emit('ult',u,{hero:u.id,tier:0,hl:1});for(let i=0;i<3&&u.hp>0;i++){const t=select(alive(1-u.side),1)[0];if(t)strike(u,t,value(u,'atk')/3);}}else{u.rage=Math.min(100,u.rage+50);emit('normal',u);if(t)strike(u,t,value(u,'atk'));}continue;}
 if((u.role==='skill'||heroes[u.id].alwaysUlt||u.rage>=100)&&!u.silence&&(u.id!==1||teams[u.side].some(x=>!x.hp&&!x.exploded))){u.rage=u.role==='skill'||heroes[u.id].alwaysUlt?100:0;ult(u);if(boss){boss.stun=boss.silence=boss.noBuff=boss.noHeal=0;boss.charm=false;boss.dots={};boss.hpReturn=null;boss.mods=boss.mods.filter(m=>m.d>=0);}}else{u.rage=Math.min(100,u.rage+50);const foes=alive(1-u.side),best=Math.min(...foes.map(rank));const t=select(foes.filter(x=>rank(x)===best),1)[0];emit('normal',u);strike(u,t,Math.max(1,value(u,'atk')));}}
 if(alive(0).length&&alive(1).length)for(const u of all())if(u.hp>0){for(const k of ['bleed','poison','burn']){const d=u.dots[k];if(d&&u.hp>0){damageTo(d.source,u,Math.round(u.hp*d.pct),{kind:k+'Tick'});if(--d.turns<=0&&u.dots[k]===d)delete u.dots[k];}}if(u.hpReturn){if(u.hpReturn.turns===0){heal(u,u.hp*u.hpReturn.pct,true);u.hpReturn=null;}else u.hpReturn.turns--;}if(u.hp>0)heal(u,Math.max(0,value(u,'regen')));}
 for(const u of all()){for(const k of ['silence','noBuff','noHeal','ccImmune','immortal'])if(u[k]>0)u[k]--;if(u.moon&&--u.moon.turns<=0)u.moon=null;}}

 const remaining=teams.map(t=>t.reduce((n,u)=>n+u.hp,0)),max=teams.map(t=>t.reduce((n,u)=>n+u.max,0));const winner=!remaining[0]&&remaining[1]?1:!remaining[1]&&remaining[0]?0:damage[0]!==damage[1]?(damage[0]>damage[1]?0:1):(remaining[0]/max[0]>remaining[1]/max[1]?0:1);const result={engine:'ulti-v2-dot19-test',rounds:round-1,winner,damage,hits,remaining,orderMode,teams:teams.map(t=>t.map(u=>({id:u.id,name:u.name,slot:u.slot,hp:u.hp,max:u.max,rage:u.rage}))),log};return {...result,hash:createHash('sha256').update(JSON.stringify(result)).digest('hex')};}
module.exports={supported,params,team,hl,simulate,NPC};
