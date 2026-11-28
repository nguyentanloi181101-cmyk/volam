'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const logger=require('firebase-functions/logger');
const {getFirestore}=require('firebase-admin/firestore');
const {validateSave,nextSave}=require('./save-core');
// Closed-test transport only. Inventory and combat values are NOT authoritative yet.
// BAN CHAN DOAN TAM THOI: loi bat ngo duoc ghi vao Cloud Logs va tra ve chi tiet cho client (xem tab Network > Response).
// Sau khi tim ra nguyen nhan, dung lai ban save-progress.js goc.
exports.saveProgressTest=onCall({region:'us-central1',maxInstances:10},async req=>{
 try{
  if(!req.auth)throw new HttpsError('unauthenticated','Login required');
  const uid=req.auth.uid,{sid,ep,expectedT,data}=req.data||{};
  if(typeof sid!=='string'||!sid||sid.length>100)throw new HttpsError('invalid-argument','Invalid session');
  try{validateSave(data);}catch(e){throw new HttpsError('invalid-argument',e.message);}
  const db=getFirestore(),save=db.doc('saves/'+uid);
  return await db.runTransaction(async tx=>{
   const [s,c,se,t,a]=await tx.getAll(save,db.doc('account_ctl/'+uid),db.doc('sessions/'+uid),db.doc('testers/'+uid),db.doc('admins/'+uid));
   if((!t.exists&&!a.exists)||c.data()?.locked===true||se.data()?.sid!==sid)throw new HttpsError('permission-denied','Session unavailable');
   let next;try{next=nextSave(s.data(),expectedT,ep,c.data()?.epoch??0,Date.now(),data);}catch(e){throw new HttpsError('aborted','Save version changed');}
   tx.set(save,next);return {t:next.t};
  });
 }catch(e){
  if(e instanceof HttpsError)throw e;
  logger.error('saveProgressTest crash',{message:e&&e.message,code:e&&e.code,stack:e&&e.stack});
  throw new HttpsError('failed-precondition','DIAG '+(e&&e.code!==undefined?'['+e.code+'] ':'')+String(e&&e.message||e).slice(0,300));
 }
});
