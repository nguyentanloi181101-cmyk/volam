'use strict';
// Pure arithmetic extracted from game.js missed()/calcDmg(). NOT a complete battle simulator.
// Inputs must come from verified server stats before these functions can be used for ranked results.
const DEFAULTS=Object.freeze({hitGap:200,minDmgPct:0.1});
function finite(n){if(typeof n!=='number'||!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)throw Error('Invalid combat value');return n;}
function get(u,k){return finite(u[k]??0);}
function basicStrike(u,t,raw,cfg=DEFAULTS){
 const gap=finite(cfg.hitGap),min=finite(cfg.minDmgPct);finite(raw);
 if(gap<0||min<0||min>1||raw<0)throw Error('Invalid damage config');
 if(get(u,'acc')-get(t,'dodge')<gap)return {hit:false,main:0,crit:0,pierce:0,total:0};
 const keep=1-Math.min(100,Math.max(0,get(t,'block')))/100;
 const main=keep<=0?0:Math.max(1,Math.round(Math.max(raw*min,raw-get(t,'def'))*keep));
 const crit=Math.round(Math.max(0,get(u,'crit')-get(t,'tough'))*get(u,'critDmg')*keep);
 const pierce=Math.round(get(u,'pierce')),total=main+crit+pierce;
 if([main,crit,pierce,total].some(v=>!Number.isSafeInteger(v)||v<0))throw Error('Invalid damage result');
 return {hit:true,main,crit,pierce,total};
}
function splitRaw(total,hits){finite(total);if(total<0||!Number.isSafeInteger(hits)||hits<1||hits>1000)throw Error('Invalid hit count');return total/hits;}
module.exports={basicStrike,splitRaw,DEFAULTS};
