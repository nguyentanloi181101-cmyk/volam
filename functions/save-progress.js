'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {getFirestore}=require('firebase-admin/firestore');
const {validateSave,nextSave}=require('./save-core');
// Closed-test transport only. Inventory and combat values are NOT authoritative yet.
exports.saveProgressTest=onCall({region:'us-central1',maxInstances:10},async req=>{
 if(!req.auth)throw new HttpsError('unauthenticated','Login required');
 const uid=req.auth.uid,{sid,ep,expectedT,data}=req.data||{};
 if(typeof sid!=='string'||!sid||sid.length>100)throw new HttpsError('invalid-argument','Invalid session');
 try{validateSave(data);}catch(e){throw new HttpsError('invalid-argument',e.message);}
 const db=getFirestore(),save=db.doc('saves/'+uid);
 return db.runTransaction(async tx=>{
  const [s,c,se,t,a]=await tx.getAll(save,db.doc('account_ctl/'+uid),db.doc('sessions/'+uid),db.doc('testers/'+uid),db.doc('admins/'+uid));
  if((!t.exists&&!a.exists)||c.data()?.locked===true||se.data()?.sid!==sid)throw new HttpsError('permission-denied','Session unavailable');
  let next;try{next=nextSave(s.data(),expectedT,ep,c.data()?.epoch??0,Date.now(),data);}catch(e){throw new HttpsError('aborted','Save version changed');}
  tx.set(save,next);return {t:next.t};
 });
});
