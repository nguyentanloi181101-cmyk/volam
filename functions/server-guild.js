'use strict';
const {onCall,HttpsError}=require('firebase-functions/v2/https');
const {getFirestore}=require('firebase-admin/firestore');
const {createHash}=require('node:crypto');
const {identity,profile,safe,need,opts}=require('./server-events')._internal;
const econ=require('./server-guild-economy');
const extra=require('./server-guild-extra');
const war=require('./server-guild-war');
const CAP=45,CD=6*3600000;
function news(g,text,now){g.news=[{t:now,x:text},...(g.news||[])].slice(0,30);}
function remove(g,uid,now){const member=g.mem[uid];need(member,'Không phải thành viên');delete g.mem[uid];news(g,member.n+' rời bang',now);const rest=Object.keys(g.mem);if(!rest.length)return true;if(g.leader===uid){rest.sort((a,b)=>(g.mem[a].r==='pho'?0:1)-(g.mem[b].r==='pho'?0:1)||g.mem[a].t-g.mem[b].t||a.localeCompare(b));g.leader=rest[0];g.mem[rest[0]].r='chu';news(g,g.mem[rest[0]].n+' trở thành Bang Chủ',now);}return false;}
const norm=s=>String(s||'').normalize('NFKC').trim().replace(/\s+/g,' ');
exports.serverGuild=onCall(opts,async req=>{const db=getFirestore(),d=req.data||{};return db.runTransaction(async tx=>{if(d.action==='importGuild')return war.importGuild(req,tx,db,Date.now());if(d.action==='grantWallet')return econ.grant(req,tx,db,Date.now());const uid=await identity(req,tx,db),now=Date.now(),mr=db.doc('mh15_guild_members/'+uid),ms=await tx.get(mr),m=ms.data()||{},ref=m.gid?db.doc('mh15_guilds/'+m.gid):null,g=ref?(await tx.get(ref)).data():null;
 if(d.action==='view'){const q=await tx.get(db.collection('mh15_guilds').limit(100)),ws=await tx.get(db.doc('mh16_wallets/'+uid));const incoming=g&&g.leader===uid?(await tx.get(db.collection('mh17_wars').where('b','==',g.id).where('day','==',econ.day(now)).limit(100))).docs.map(x=>x.data()).filter(x=>x.status==='pending'):[];return {incoming,economy:{...econ.publicState(g,ws.data(),now),funded:ws.exists},membership:m,guild:g?{...g,apps:['chu','pho'].includes(g.mem[uid]?.r)?g.apps:{}}:null,list:q.docs.map(x=>{const v=x.data();return {id:x.id,name:v.name,lv:v.lv,count:Object.keys(v.mem).length,minLv:v.minLv};}).sort((a,b)=>b.lv-a.lv||a.name.localeCompare(b.name))};}
 const pr=await profile(tx,db,uid);const action=d.action,canJoin=()=>need(!m.gid&&!m.apply&&(m.cooldown||0)<=now,'Đã có bang/đơn hoặc đang chờ 6 giờ');
 if(action==='create'){canJoin();const name=norm(d.name);need(name.length>=2&&name.length<=16&&!/[<>&"'`\x00-\x1f]/.test(name),'Tên bang 2–16 ký tự');const id=createHash('sha256').update(name.toLocaleLowerCase('vi')).digest('hex').slice(0,32),r=db.doc('mh15_guilds/'+id),s=await tx.get(r);need(!s.exists,'Tên bang đã tồn tại');const member={n:pr.name,lv:pr.level,r:'chu',t:now};tx.create(r,{id,name,lv:1,exp:0,leader:uid,minLv:1,notice:'Chào mừng!',mem:{[uid]:member},apps:{},news:[{t:now,x:pr.name+' lập bang'}]});tx.set(mr,{gid:id,apply:null,cooldown:0});return {ok:true};}
 if(action==='apply'||action==='cancel'){if(action==='apply')canJoin();const id=action==='cancel'?m.apply:d.gid;need(safe(id),'Không có bang/đơn');const r=db.doc('mh15_guilds/'+id),s=await tx.get(r),v=s.data();if(action==='apply'){need(v&&Object.keys(v.mem).length<CAP&&Object.keys(v.apps).length<100&&pr.level>=v.minLv,'Bang đầy hoặc thiếu cấp');v.apps[uid]={n:pr.name,lv:pr.level,t:now};tx.set(r,v);tx.set(mr,{...m,gid:null,apply:id});}else{if(v){delete v.apps[uid];tx.set(r,v);}tx.set(mr,{...m,apply:null});}return {ok:true};}
 need(g&&Object.hasOwn(g.mem,uid),'Chưa có bang');const role=g.mem[uid].r,manager=role==='chu'||role==='pho';
 if(['warInvite','warAccept','warDecline'].includes(action))return war.war({db,tx,g,ref,uid,d,now,news});
 if(['donate','basin','boss','bossCt','bossV2','bossCtV2','unlockCt','train','bidLot','buyLot','settleLot'].includes(action))return econ.play({db,tx,uid,g,ref,d,pr,now,news});
 if(action==='leave'){extra.canDepart(g,uid);// Clear pending applicants before deleting the last-member guild.
 const last=Object.keys(g.mem).length===1;const apps=last?Object.keys(g.apps):[];const ars=apps.map(a=>db.doc('mh15_guild_members/'+a));const aps=ars.length?await tx.getAll(...ars):[];const empty=remove(g,uid,now);if(empty){for(let i=0;i<ars.length;i++){const v=aps[i].data();if(v?.apply===g.id)tx.set(ars[i],{...v,apply:null});}tx.delete(ref);}else tx.set(ref,g);tx.set(mr,{gid:null,apply:null,cooldown:now+CD});return {ok:true};}
 need(manager,'Chỉ Bang Chủ/Phó Bang');
 if(action==='notice'){const value=norm(d.notice);need(value.length<=80,'Công cáo quá dài');g.notice=value;}
 else if(action==='minLevel'){need(Number.isSafeInteger(d.level)&&d.level>=1&&d.level<=1000,'Cấp không hợp lệ');g.minLv=d.level;}
 else {const target=d.uid;need(safe(target)&&target!==uid,'Thành viên không hợp lệ');const tr=db.doc('mh15_guild_members/'+target),ts=await tx.get(tr),tm=ts.data();if(action==='approve'||action==='reject'){need(g.apps[target]&&tm?.apply===g.id&&!tm.gid,'Đơn không còn hợp lệ');const app=g.apps[target];if(action==='approve'){const p=await profile(tx,db,target);need(Object.keys(g.mem).length<CAP&&p.level>=g.minLv&&(tm.cooldown||0)<=now,'Bang đầy hoặc không đủ điều kiện');g.mem[target]={n:p.name,lv:p.level,r:'tv',t:now};tx.set(tr,{gid:g.id,apply:null,cooldown:0});news(g,app.n+' gia nhập bang',now);}else tx.set(tr,{...tm,apply:null});delete g.apps[target];}
 else if(action==='kick'){need(tm?.gid===g.id&&g.mem[target]&&g.mem[target].r!=='chu'&&(role==='chu'||g.mem[target].r==='tv'),'Không được mời rời');extra.canDepart(g,target);remove(g,target,now);tx.set(tr,{gid:null,apply:null,cooldown:now+CD});}
 else if(action==='transfer'){need(role==='chu'&&tm?.gid===g.id&&g.mem[target],'Chỉ Bang Chủ');g.mem[uid].r='pho';g.mem[target].r='chu';g.leader=target;news(g,g.mem[target].n+' trở thành Bang Chủ',now);}
 else if(action==='promote'){need(role==='chu'&&tm?.gid===g.id&&g.mem[target]&&g.mem[target].r!=='chu','Chỉ Bang Chủ');g.mem[target].r=g.mem[target].r==='pho'?'tv':'pho';}
 else throw new HttpsError('invalid-argument','Thao tác không hợp lệ');}
 tx.set(ref,g);return {ok:true};});});
exports._pure={remove,norm};
