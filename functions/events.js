'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {validateRewards}=require('./rewards');
const opts={region:'us-central1',maxInstances:10};
const fail=(code,msg)=>{throw new HttpsError(code,msg)};
const ensure=(v,msg)=>{if(!v)fail('failed-precondition',msg)};
const uidOk=v=>typeof v==='string'&&v.length>0&&v.length<=128&&!v.includes('/');
const int=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max;
const dayVN=now=>new Date(now+7*3600000).toISOString().slice(0,10);
const bossRewards=rank=>[{t:'item',name:rank<=10?'Đế Đan':rank<=50?'Kim Đan':'Huyền Đan',n:rank===1?30:rank<=3?20:rank<=10?10:rank<=50?20:5}];
const pkRewards=rank=>[{t:'item',name:'Đế Đan',n:rank===1?30:rank===2?20:rank===3?10:5}];
function rankBoss(rows){return rows.filter(r=>r.damage>0).sort((a,b)=>b.damage-a.damage||(a.uid<b.uid?-1:a.uid>b.uid?1:0));}
function nextMatches(winners,round){const out=[];for(let i=0;i<winners.length;i+=2)out.push({id:round+'_'+(i/2),a:winners[i],b:winners[i+1]||null,winner:winners[i+1]?null:winners[i]});return out;}
const eventKey=(kind,id)=>{if(!['boss','pk'].includes(kind)||typeof id!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(id))fail('invalid-argument','Invalid event');return kind+'_'+id;};
async function identity(req,tx,db,adminOnly=false){if(!req.auth)fail('unauthenticated','Login required');const u=req.auth.uid;const [a,t,c,s]=await tx.getAll(db.doc('admins/'+u),db.doc('testers/'+u),db.doc('account_ctl/'+u),db.doc('sessions/'+u));if(c.data()?.locked===true||(!a.exists&&!t.exists)|| (adminOnly&&!a.exists))fail('permission-denied','Access denied');if(!adminOnly&&(!req.data?.sid||s.data()?.sid!==req.data.sid))fail('permission-denied','Invalid session');return u;}
const callable=(fn,audit=false)=>onCall(opts,async req=>{const db=getFirestore();return db.runTransaction(async tx=>{const result=await fn(req,tx,db);if(audit){const d=req.data;const target=eventKey(d.kind,d.id)+(uidOk(d.uid)?'/'+d.uid:'');tx.create(db.collection('admin_audit').doc(),{uid:req.auth.uid,action:'event.'+d.action,target,t:FieldValue.serverTimestamp()});}return result;});});
exports.eventAdmin=callable(async(req,tx,db)=>{
 await identity(req,tx,db,true);const d=req.data||{}, key=eventKey(d.kind,d.id),ref=db.doc('mh_events/'+key),snap=await tx.get(ref),e=snap.data(),now=Date.now();
 if(d.action==='create'){
  ensure(!snap.exists,'Event already exists');ensure(int(d.open,0,8640000000000000)&&int(d.close,d.open+1,8640000000000000),'Invalid schedule');
  ensure(d.kind!=='boss'||(dayVN(d.open)===d.id&&dayVN(d.close-1)===d.id),'Boss schedule must stay in event day');
  const hp=d.kind==='boss'?(d.hp??1000000000):0;ensure(int(hp,d.kind==='boss'?1:0,1e14),'Invalid boss HP');
  tx.create(ref,{hpMax:hp,hpLeft:hp,kind:d.kind,id:d.id,open:d.open,close:d.close,status:'open',count:0,round:0,matches:[],winners:[],manual:true,created:now});return {key};
 }
 ensure(snap.exists,'Event missing');
 const entries=ref.collection('entries');
 if(d.action==='reportBoss'){
  ensure(e.kind==='boss'&&e.status==='open','Boss unavailable');ensure(uidOk(d.uid)&&int(d.damage,0,1e12)&&int(d.attempt,1,5),'Invalid report');
  const p=entries.doc(d.uid),s=await tx.get(p);ensure(s.exists,'Not registered');const v=s.data();ensure(d.attempt<=v.attempts,'No reserved attempt');const log=Array.isArray(v.reports)?v.reports:[];ensure(!log.some(x=>x.attempt===d.attempt),'Already adjudicated');const hp=e.hpLeft??null;const applied=hp===null?d.damage:Math.min(hp,d.damage);tx.update(p,{damage:v.damage+applied,reports:[...log,{attempt:d.attempt,damage:applied,reported:d.damage}]});if(hp!==null)tx.update(ref,{hpLeft:hp-applied});return {ok:true,damage:applied,hpLeft:hp===null?null:hp-applied};
 }
 if(d.action==='startPK'){
  ensure(e.kind==='pk'&&e.status==='open'&&now>=e.close,'Registration still open');const q=await tx.get(entries);const users=q.docs.map(x=>x.id).sort();ensure(users.length>=2&&users.length<=32,'Need 2–32 players');
  // Deterministic seeding, persisted atomically.
  const {createHash}=require('node:crypto');users.sort((a,b)=>createHash('sha256').update(key+':'+a).digest('hex').localeCompare(createHash('sha256').update(key+':'+b).digest('hex')));
  tx.update(ref,{status:'running',round:1,matches:nextMatches(users,1),history:[],eliminated:[]});return {ok:true};
 }
 if(d.action==='reportPK'){
  ensure(e.kind==='pk'&&e.status==='running','PK not running');const m=e.matches.find(x=>x.id===d.match);ensure(m&&!m.winner&&[m.a,m.b].includes(d.uid),'Invalid match result');
  const matches=e.matches.map(x=>x.id===m.id?{...x,winner:d.uid}:x),eliminated=[...(e.eliminated||[]),{uid:m.a===d.uid?m.b:m.a,round:e.round}];
  if(matches.every(x=>x.winner)){const winners=matches.map(x=>x.winner),history=[...(e.history||[]),...matches];if(winners.length===1)tx.update(ref,{matches,history,eliminated,status:'finished',champion:winners[0]});else tx.update(ref,{matches:nextMatches(winners,e.round+1),history,eliminated,round:e.round+1});}else tx.update(ref,{matches,eliminated});return {ok:true};
 }
 if(d.action==='finalize'){
  ensure(e.kind==='boss'?e.status==='open'&&now>=e.close:e.status==='finished','Event not finished');const q=await tx.get(entries);const rows=q.docs.map(x=>({uid:x.id,...x.data()}));
  if(e.kind==='boss')ensure(rows.every(x=>x.attempts===(x.reports||[]).length),'Unadjudicated attempts remain');
  const ranked=e.kind==='boss'?rankBoss(rows).map((r,i)=>({uid:r.uid,rank:i+1,damage:r.damage})):[{uid:e.champion,rank:1},...(e.eliminated||[]).sort((a,b)=>b.round-a.round||(a.uid<b.uid?-1:1)).map(r=>({uid:r.uid,rank:2+(Math.max(...e.eliminated.map(x=>x.round))-r.round===0?0:Math.max(...e.eliminated.map(x=>x.round))-r.round)}))];
  // Manual test only. No mail is issued unless admin separately authorizes it.
  tx.update(ref,{status:'finalized',ranking:ranked,finalized:now});return {count:ranked.length};
 }
 if(d.action==='award'){
  ensure(e.status==='finalized'&&d.confirm==='TEST_AWARD','Confirm test payout');ensure(uidOk(d.uid),'Invalid recipient');const r=e.ranking.find(x=>x.uid===d.uid);ensure(r,'No rank');const p=entries.doc(d.uid),mail=db.doc('mail_inbox/'+d.uid+'/msgs/event_'+key),[s,m,c]=await tx.getAll(p,mail,db.doc('account_ctl/'+d.uid));ensure(s.exists&&c.data()?.locked!==true,'Recipient unavailable');if(m.exists||s.data().awarded)return {already:true};const gifts=(e.kind==='boss'?bossRewards:pkRewards)(r.rank);validateRewards(gifts);tx.create(mail,{title:'Thưởng thử nghiệm '+(e.kind==='boss'?'Boss thế giới':'Hoa Sơn Luận Kiếm'),body:'Hạng '+r.rank,gifts,t:now,exp:0,claimed:false});tx.update(p,{awarded:true});return {ok:true};
 }
 fail('invalid-argument','Unknown action');
},true);
exports.eventJoin=callable(async(req,tx,db)=>{
 if((await tx.get(db.doc('game_config/operations'))).data()?.maintenance===true)fail('unavailable','Maintenance');
 const uid=await identity(req,tx,db),d=req.data,key=eventKey(d.kind,d.id),ref=db.doc('mh_events/'+key),p=ref.collection('entries').doc(uid),[s,x]=await tx.getAll(ref,p),e=s.data(),now=Date.now();ensure(e&&e.status==='open'&&now>=e.open&&now<e.close,'Event closed');
 if(e.kind==='pk'&&x.exists)return {already:true};if(e.kind==='boss')ensure(e.hpLeft===undefined||e.hpLeft>0,'Boss defeated');if(e.kind==='boss'&&x.exists){ensure(x.data().attempts<5,'No attempts left');const n=x.data().attempts+1;tx.update(p,{attempts:n});return {attempt:n};}
 ensure(e.count<(e.kind==='pk'?32:200),'Event full');if(e.kind==='pk'){const roster=await tx.get(db.doc('pvp_players/'+uid));const v=roster.data();ensure(v&&Array.isArray(v.team)&&v.team.length>0&&v.team.length<=10&&!v.stale&&!v.locked,'Publish team first');ensure(Buffer.byteLength(JSON.stringify(v),'utf8')<=60000,'Team too large');tx.create(ref.collection('rosters').doc(uid),{team:v.team,cap:v.cap??null,beast:v.beast??'',pt:v.pt??[],captured:now,verified:false});}tx.create(p,{uid,attempts:e.kind==='boss'?1:0,damage:0,reports:[],joined:now});tx.update(ref,{count:e.count+1});return {attempt:e.kind==='boss'?1:0};
});
exports._pure={rankBoss,nextMatches,bossRewards,pkRewards,dayVN};
