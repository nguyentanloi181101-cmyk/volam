'use strict';
// Only for an ADMIN-reviewed, normalized snapshot. Never parse/approve untrusted legacy client saves automatically.
const core=require('./economy-core'),enh=require('./enhancement-core');
const own=Object.hasOwn,cap=1e12;
const need=(v,m)=>{if(!v)throw Error(m);};
const obj=(v,keys,label)=>{need(v&&typeof v==='object'&&!Array.isArray(v),label+' không hợp lệ');need(Object.keys(v).every(k=>keys.includes(k)),label+' có trường lạ');return v;};
const int=(v,a,b,label)=>{need(Number.isSafeInteger(v)&&v>=a&&v<=b,label+' ngoài giới hạn');return v;};
const arr=(v,n,label)=>{need(Array.isArray(v)&&v.length<=n,label+' không hợp lệ');return v;};
const hero=id=>{int(id,0,99999,'ID tướng');need(own(core.heroes,id),'Tướng không tồn tại');return id;};
function normalize(x){
 need(Buffer.byteLength(JSON.stringify(x??null))<=180000,'Snapshot quá lớn');
 obj(x,['accountLevel','accountExp','wallet','shards','owned','slots','progress','items','equipment','gemStock','pity','cleared'],'Snapshot');
 const p=core.progress.init(core.newProfile());p.rev=1;p.accountLevel=int(x.accountLevel??1,1,1000,'Cấp tài khoản');p.accountExp=int(x.accountExp??0,0,cap,'EXP tài khoản');
 for(const [k,v] of Object.entries(obj(x.wallet??{},core.resources,'Ví')))p.wallet[k]=int(v,0,cap,k);
 p.owned=arr(x.owned??[],47,'Tướng').map(hero);need(new Set(p.owned).size===p.owned.length,'Trùng tướng');
 p.slots=arr(x.slots??[null,null,null,null,null],5,'Đội hình').map(id=>id===null?null:hero(id));need(p.slots.length===5,'Đội hình cần 5 khung');const occupied=p.slots.filter(v=>v!==null);need(new Set(occupied).size===occupied.length&&occupied.every(id=>p.owned.includes(id)),'Đội hình trùng/chưa sở hữu');
 for(const [kind,values] of Object.entries(obj(x.shards??{},['hero','pet','treasure'],'Mảnh'))){const ids=kind==='hero'?Object.keys(core.heroes):Object.keys(core.defs[kind]);for(const [id,n] of Object.entries(obj(values,ids,'Mảnh '+kind)))p.shards[kind][id]=int(n,0,cap,'Số mảnh');}
 for(const [id,h] of Object.entries(obj(x.progress??{},p.owned.map(String),'Tiến độ tướng'))){obj(h,['lv','star','skillLv','quality','tier','exp','training','bp','nurture'],'Tiến độ tướng');const v={lv:int(h.lv??1,1,p.accountLevel,'Cấp tướng'),star:int(h.star??1,1,15,'Sao'),skillLv:int(h.skillLv??1,1,10,'Kỹ năng'),quality:int(h.quality??(Number(id)===67926?1:0),0,6,'Phẩm chất'),tier:int(h.tier??0,0,4,'Công Pháp'),exp:int(h.exp??0,0,cap,'EXP tướng'),training:arr(h.training??[0,0,0,0],4,'Luyện thể').map(n=>int(n,0,10000,'Luyện thể')),bp:int(h.bp??0,0,39,'Đột phá'),nurture:0};need(v.training.length===4&&(v.star===1||v.lv>=v.star*10)&&(!v.tier||v.star>=6),'Tiến độ không đúng điều kiện');v.nurture=int(h.nurture??0,0,10000+10000*v.bp,'Bồi dưỡng');p.progress[id]=v;}
 for(const [type,values] of Object.entries(obj(x.gemStock??{},Object.keys(enh.gems),'Kho Ngọc'))){for(const [lv,n] of Object.entries(obj(values,['2','3','4','5','6','7','8','9','10'],'Cấp Ngọc')))p.gemStock[type][lv]=int(n,0,cap,'Số Ngọc');}
 const ids=new Set(),frames=new Set(),counts={};function slot(t){const uid=int(t.uid,1,999999,'UID đồ'),frame=int(t.frame??-1,-1,4,'Khung');need(!ids.has(uid),'Trùng UID đồ');ids.add(uid);return {uid,frame};}
 for(const t of arr(x.items??[],150,'Bảo vật/linh thú')){obj(t,['uid','kind','id','lv','star','exp','frame'],'Vật phẩm');need(['treasure','pet'].includes(t.kind)&&Number.isSafeInteger(t.id)&&own(core.defs[t.kind],t.id),'Vật phẩm không tồn tại');const v={...slot(t),kind:t.kind,id:t.id,lv:int(t.lv??0,0,t.kind==='treasure'?100:25,'Cấp đồ'),star:int(t.star??0,0,10,'Sao đồ'),exp:int(t.exp??0,0,cap,'EXP đồ')};if(v.kind==='pet')need(v.exp===0,'Linh thú không có EXP dư');if(v.frame>=0){const key=v.frame+':'+v.kind,count=(counts[key]??0)+1,unique=key+':'+v.id;need(count<=(v.kind==='treasure'?3:1)&&!frames.has(unique),'Khung đồ trùng hoặc vượt giới hạn');frames.add(unique);counts[key]=count;}p.items.push(v);}
 for(const t of arr(x.equipment??[],150,'Trang bị')){obj(t,['uid','kind','lv','star','frame','gems','phu'],'Trang bị');need(own(core.progress.equip,t.kind),'Loại trang bị sai');const v={...slot(t),kind:t.kind,lv:int(t.lv??1,1,Math.min(100,p.accountLevel),'Cấp trang bị'),star:int(t.star??0,0,10,'Sao đồ'),gems:arr(t.gems??[null,null,null],3,'Ô Ngọc').map(g=>{if(g===null)return null;obj(g,['type','lv'],'Ngọc');need(own(enh.gems,g.type),'Loại Ngọc sai');return {type:g.type,lv:int(g.lv,1,10,'Cấp Ngọc')};}),phu:t.phu??null};need(v.gems.length===3&&(v.phu===null||own(enh.phus,v.phu)),'Ngọc/Phù không hợp lệ');if(v.frame>=0){const k=v.frame+':'+v.kind;need(!frames.has(k),'Trùng loại trang bị ở khung');frames.add(k);}p.equipment.push(v);}
 need(p.items.length+p.equipment.length<=150,'Kho vượt 150 món');p.nextItem=Math.max(0,...ids)+1;p.pity=int(x.pity??0,0,49,'Bảo hiểm chiêu mộ');p.campaign={cleared:int(x.cleared??0,0,1000,'Bàn đã qua'),gearClaimed:(x.cleared??0)>=5,day:'',attempts:0,stamina:200,at:0};
 // Validate rebuilt battle stats; no imported computed totals. Empty roster is allowed.
 if(occupied.length)core.buildTeam(p);return p;
}
module.exports={normalize};
