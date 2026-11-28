// OPTIONAL: real concurrency check on the TEST Firebase project only; no credentials in files.
// Use two fresh TEST UIDs and a disposable unbound single-use Gift Code containing a small reward.
// Requires Node >= 22. Do not use real customer accounts, live gift codes or production project.
import assert from 'node:assert/strict';
const env=process.env;
if(env.MH_CONFIRM!=='TEST_ONLY')throw Error('Set MH_CONFIRM=TEST_ONLY after selecting a test project');
const base=env.MH_FUNCTIONS_BASE?.replace(/\/$/,'');
if(!base||!/^https:\/\/[a-zA-Z0-9.-]+\.cloudfunctions\.net$/.test(base))throw Error('Set MH_FUNCTIONS_BASE to the TEST Functions URL');
const accounts=['A','B'].map(k=>({token:env['MH_TOKEN_'+k],sid:env['MH_SID_'+k]}));
assert(accounts.every(a=>a.token&&a.sid)&&accounts[0].token!==accounts[1].token,'Provide separate current test ID tokens and sessions');
const code=env.MH_DISPOSABLE_CODE;assert(/^[a-fA-F0-9]{24,32}$/.test(code||''),'Provide disposable single-use TEST code');
async function call(a,fn,data){const r=await fetch(base+'/'+fn,{method:'POST',headers:{Authorization:'Bearer '+a.token,'Content-Type':'application/json'},body:JSON.stringify({data:{...data,sid:a.sid}})});const x=await r.json();if(!r.ok||x.error)throw Error(x.error?.status||'HTTP '+r.status);return x.result??x.data;}
const before=await Promise.all(accounts.map(a=>call(a,'serverEconomy',{action:'view'})));
const outcomes=await Promise.allSettled(accounts.map(a=>call(a,'serverMail',{action:'redeem',code})));
const good=outcomes.map((x,i)=>({x,i})).filter(v=>v.x.status==='fulfilled');assert.equal(good.length,1,'Exactly one fresh account must redeem the code');assert.equal(good[0].x.value.already,false,'Code must be fresh');const {i}=good[0],id=good[0].x.value.id;
const claims=await Promise.all([call(accounts[i],'serverMail',{action:'claim',id}),call(accounts[i],'serverMail',{action:'claim',id})]);assert.equal(claims.filter(x=>x.already===false).length,1,'Exactly one claim must mutate inventory');assert.equal(claims.filter(x=>x.already===true).length,1,'Other concurrent claim must replay');
const after=await Promise.all(accounts.map(a=>call(a,'serverEconomy',{action:'view'})));assert.equal(after[i].profile.rev,(before[i].profile?.rev??0)+1);assert.equal(after[1-i].profile?.rev,before[1-i].profile?.rev);console.log('PASS: two simultaneous redemptions; exactly one recipient; simultaneous claim credited once.');
