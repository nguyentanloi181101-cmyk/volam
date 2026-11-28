'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const {identity,safe,need,opts}=require('./server-events')._internal;
const {supported,team,simulate}=require('./combat-v2');
const {applyGear}=require('./gear-v2');
const adminTeam=input=>team(Array.isArray(input)?input.map(applyGear):input);
const {books,cp}=require('./combat-v2-catalog.json');
const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi;
const valid=(fn)=>{try{return fn();}catch(e){throw new HttpsError('invalid-argument',e.message);}};
// Isolated from saves, gift codes, ranking, and Bang wallet; no real rewards.
exports.serverCombatV2=onCall(opts,async req=>{const d=req.data||{},db=getFirestore();return db.runTransaction(async tx=>{
 const admin=['approve','previewAdmin'].includes(d.action),uid=await identity(req,tx,db,admin);
 if(d.action==='previewAdmin'){const a=valid(()=>adminTeam(d.a)),b=valid(()=>adminTeam(d.b));return valid(()=>simulate(a,b,'admin-test-v2',d.rounds??6,d.orderMode??'speed'));}
 if(d.action==='approve'){
  need(safe(d.uid),'UID không hợp lệ');const ref=db.doc('mh18_profiles/'+d.uid),[old,tester,locked]=await tx.getAll(ref,db.doc('testers/'+d.uid),db.doc('account_ctl/'+d.uid));need(tester.exists&&!locked.data()?.locked,'UID chưa được phép TEST');need(!old.exists,'Hồ sơ V2 đã cấp; không được đặt lại');const a=valid(()=>adminTeam(d.team));need(a.every(u=>supported.includes(u.id)),'Tướng đã ngừng sử dụng');const stock=d.books??[0,0,0,0];need(Array.isArray(stock)&&stock.length===4&&stock.every(v=>int(v,0,1000000)),'Kho sách 4 số nguyên');
  tx.create(ref,{team:a,books:stock,created:Date.now(),approvedBy:uid});tx.create(db.collection('admin_audit').doc(),{uid,action:'mh18.approve',target:d.uid,t:FieldValue.serverTimestamp()});return {ok:true};}
 const ref=db.doc('mh18_profiles/'+uid),s=await tx.get(ref),p=s.data();need(p,'Admin chưa cấp hồ sơ Ulti V2 TEST');
 if(d.action==='view')return {team:p.team,books:p.books,supported,prices:books.slice(1).map(x=>x.n),tiers:p.team.map(u=>cp[u.id]?.tiers||[])};
 if(d.action==='preview'){// Server-only deterministic replay, no client stats, no payout.
  const a=valid(()=>team(p.team));return valid(()=>simulate(a,a,'mirror-v2:'+uid,6,d.orderMode??'speed'));}
 need(d.action==='upgrade','Thao tác không hợp lệ');need(int(d.id,0,99999)&&int(d.expectedTier,0,3)&&typeof d.requestId==='string'&&/^[a-f0-9]{32}$/.test(d.requestId),'Yêu cầu nâng cấp không hợp lệ');
 const receipt=ref.collection('receipts').doc(d.requestId),r=await tx.get(receipt);if(r.exists){const x=r.data();need(x.id===d.id&&x.from===d.expectedTier,'Mã yêu cầu đã dùng');return {...x,already:true};}
 const u=p.team.find(x=>x.id===d.id);need(u&&supported.includes(u.id)&&cp[u.id]&&u.tier===d.expectedTier,'Giai đã đổi hoặc tướng không hợp lệ');const tier=u.tier+1,cost=books[tier].n;need(int(p.books[tier-1],cost,1000000),'Không đủ sách đúng giai');p.books[tier-1]-=cost;u.tier=tier;const result={id:u.id,from:d.expectedTier,tier,cost,books:p.books.slice()};tx.update(ref,{team:p.team,books:p.books});tx.create(receipt,result);return result;
 });});
