'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {createHash}=require('node:crypto');
const {identity,safe,need,opts}=require('./server-events')._internal;
const core=require('./economy-core');
const valid=fn=>{try{return fn();}catch(e){throw new HttpsError('failed-precondition',e.message);}};
// No generic player credit endpoint. Admin grants are additive, audited and idempotent.
const fields={grant:['wallet','shards','heroes'],merge:['kind','id'],level:['item','n'],star:['item','fodder'],equip:['item','frame'],setTeam:['slots'],mergeHero:['id'],recruit:['mode'],...core.progress.actions};
const requestHash=d=>createHash('sha256').update(JSON.stringify([d.action,d.expectedRev,...fields[d.action].map(k=>d[k]??null),...(d.action==='grant'&&(d.accountLevel!==undefined||d.equipment!==undefined)?[d.accountLevel??null,d.equipment??null]:[])])).digest('hex');
exports.serverEconomy=onCall(opts,async req=>{const d=req.data||{},db=getFirestore();return db.runTransaction(async tx=>{
 const admin=['grant','adminView'].includes(d.action),actor=await identity(req,tx,db,admin),uid=admin?d.uid:actor;need(safe(uid),'UID không hợp lệ');
 if(admin){const [t,c]=await tx.getAll(db.doc('testers/'+uid),db.doc('account_ctl/'+uid));need(t.exists&&!c.data()?.locked,'UID chưa được phép TEST');}
 const ref=db.doc('mh20_economy/'+uid),s=await tx.get(ref),p=s.data();
 if(d.action==='view'||d.action==='adminView')return {profile:p?core.progress.init(p):null};
 if(d.action==='preview'){need(p,'Admin chưa cấp ví');return valid(()=>core.preview(p,d.orderMode??'speed'));}
 need(Object.hasOwn(fields,d.action),'Thao tác không hợp lệ');need(typeof d.requestId==='string'&&/^[a-f0-9]{32}$/.test(d.requestId)&&Number.isSafeInteger(d.expectedRev)&&d.expectedRev>=0,'Yêu cầu hoặc phiên bản không hợp lệ');
 const receipt=ref.collection('receipts').doc(d.requestId),r=await tx.get(receipt),hash=requestHash(d);if(r.exists){need(r.data().hash===hash&&r.data().actor===actor,'Mã yêu cầu đã dùng');return {...r.data().result,already:true};}
 need(p||admin,'Admin chưa cấp ví TEST');const old=p??core.newProfile();need(old.rev===d.expectedRev,'Phiên bản đã thay đổi, hãy làm mới kho');const {profile,result}=valid(()=>core.mutate(old,d));
 tx.set(ref,profile);tx.create(receipt,{hash,actor,result,t:FieldValue.serverTimestamp()});if(admin)tx.create(db.collection('admin_audit').doc(),{uid:actor,action:'mh20.grant',target:uid,t:FieldValue.serverTimestamp()});return result;
 });});
