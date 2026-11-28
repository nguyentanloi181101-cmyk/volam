const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {initializeApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {createHash}=require('node:crypto');
initializeApp(); const db=getFirestore();
const {validateRewards,applyRewards}=require('./rewards');
exports.redeemGiftCode=onCall({region:'us-central1',maxInstances:10},async req=>{
 if(!req.auth) throw new HttpsError('unauthenticated','Login required');
 const uid=req.auth.uid,sid=req.data?.sid; if(typeof sid!=='string'||!sid)throw new HttpsError('permission-denied','Invalid session'); const code=String(req.data?.code||'').trim().toUpperCase();
 if(!/^[A-Z0-9_-]{4,32}$/.test(code)) throw new HttpsError('invalid-argument','Invalid code');
 const now=Date.now(), rate=db.doc('gift_rate/'+uid);
 const permitted=await db.runTransaction(async tx=>{const s=await tx.get(rate),d=s.data()||{}, minute=Math.floor(now/60000), n=d.minute===minute?d.n:0;if(n>=10)return false;tx.set(rate,{minute,n:n+1});return true;});
 if(!permitted)throw new HttpsError('resource-exhausted','Too many attempts');
 const ref=db.doc('gift_codes/'+code), receipt=ref.collection('redeemed').doc(uid), ctl=db.doc('account_ctl/'+uid), starter=db.doc('gift_starter/'+uid), tester=db.doc('testers/'+uid), admin=db.doc('admins/'+uid);
 const mailId='gift_'+createHash('sha256').update(code).digest('hex'); const mail=db.doc('mail_inbox/'+uid+'/msgs/'+mailId);
 return db.runTransaction(async tx=>{
  if((await tx.get(db.doc('game_config/operations'))).data()?.maintenance===true)throw new HttpsError('unavailable','Maintenance');
  const [s,r,c,st,m,t,a,se]=await tx.getAll(ref,receipt,ctl,starter,mail,tester,admin,db.doc('sessions/'+uid));
  if(se.data()?.sid!==sid||c.data()?.locked===true||(!t.exists&&!a.exists))throw new HttpsError('permission-denied','Closed test');
  if(r.exists) return {already:true};
  if(!s.exists)throw new HttpsError('not-found','Code not found');
  const d=s.data();
  if(d.targetUid&&d.targetUid!==uid)throw new HttpsError('permission-denied','Wrong account');
  if(d.enabled!==true||(d.exp&&d.exp<=now)||!Number.isSafeInteger(d.used)||d.used<0||!Number.isSafeInteger(d.max)||d.max<0||(d.max>0&&d.used>=d.max)||(d.kind==='starter'&&st.exists)||m.exists)throw new HttpsError('failed-precondition','Unavailable');
  try { validateRewards(d.rewards); } catch(e) { throw new HttpsError('failed-precondition',e.message); }
  tx.update(ref,{used:d.used+1}); tx.create(receipt,{t:FieldValue.serverTimestamp(),mailId});
  if(d.kind==='starter')tx.create(starter,{t:FieldValue.serverTimestamp()});
  tx.create(mail,{title:'Quà Gift Code',body:'Quà đổi mã thành công.',gifts:d.rewards,t:now,exp:0,claimed:false});
  return {already:false};
 });
});

// Claim and update the saved inventory together. No client-supplied reward values.
exports.claimInbox=onCall({region:'us-central1',maxInstances:10},async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Login required');
 const uid=req.auth.uid,id=req.data?.id,sid=req.data?.sid,expectedT=req.data?.expectedT;
 if(typeof id!=='string'||!id||id.length>200||id.includes('/')||typeof sid!=='string'||!sid||!Number.isSafeInteger(expectedT))throw new HttpsError('invalid-argument','Invalid claim');
 const save=db.doc('saves/'+uid),mail=db.doc('mail_inbox/'+uid+'/msgs/'+id),ctl=db.doc('account_ctl/'+uid),session=db.doc('sessions/'+uid),tester=db.doc('testers/'+uid),admin=db.doc('admins/'+uid),cfg=db.doc('game_config/main');
 return db.runTransaction(async tx=>{
  if((await tx.get(db.doc('game_config/operations'))).data()?.maintenance===true)throw new HttpsError('unavailable','Maintenance');
  const [s,m,c,se,t,a,g]=await tx.getAll(save,mail,ctl,session,tester,admin,cfg);
  if((!t.exists&&!a.exists)||c.data()?.locked===true||se.data()?.sid!==sid)throw new HttpsError('permission-denied','Session unavailable');
  if(!m.exists)throw new HttpsError('not-found','Mail not found');
  if(m.data().claimed===true)return {already:true};
  const now=Date.now(),d=m.data(),state=s.data();
  if(d.exp&&d.exp<=now)throw new HttpsError('failed-precondition','Mail expired');
  if(!s.exists||state.ep!==(c.data()?.epoch??0)||state.t!==expectedT)throw new HttpsError('aborted','Save changed, synchronize and retry');
  let data;try{const config=g.data()?.json;data=applyRewards(state.data,d.gifts,typeof config==='string'?JSON.parse(config):{},now);}catch(e){throw new HttpsError('failed-precondition',e.message);}
  const nextT=Math.max(now,state.t+1);
  tx.update(save,{t:nextT,data});tx.update(mail,{claimed:true,claimedAt:now,claimVersion:2,saveT:nextT});
  return {already:false,t:nextT};
 });
});

const eventApi=require('./events');
exports.eventAdmin=eventApi.eventAdmin;
exports.eventJoin=eventApi.eventJoin;

exports.saveProgressTest=require('./save-progress').saveProgressTest;

// Closed-test server-only mode; legacy event endpoints remain isolated.
const mh15Events=require('./server-events');
exports.serverEventAdmin=mh15Events.serverEventAdmin;
exports.serverEventPlay=mh15Events.serverEventPlay;
exports.serverEventTick=mh15Events.serverEventTick;
exports.serverGuild=require('./server-guild').serverGuild;

exports.serverGuildTick=require('./server-guild-tick').serverGuildTick;

exports.serverCombatV2=require("./server-combat-v2").serverCombatV2;
exports.serverEconomy=require('./server-economy').serverEconomy;

exports.serverMail=require("./server-mail").serverMail;

exports.serverPve=require("./server-pve").serverPve;

exports.serverTransfer=require("./server-transfer").serverTransfer;
