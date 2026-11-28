'use strict';
const {randomInt,createHash}=require('node:crypto');
const {need,safe}=require('./server-events')._internal;
const UNLOCK=[1,1,1,1,1,7,8,9,10,10];
const SKILLS=['Cường Tráng','Hộ Thuẫn','Lợi Kiếm','Cường Thân','Kiên Cố','Phá Giáp','Hồi Phục','Thần Tốc','Bạo Kích','Chí Tôn'];
const LOW=['Thú Hồn','Thú Linh','Đá Nữ Oa','Dị Linh','Châu {boss}','Đào Tiên','Tử Linh Thạch'];
const HIGH=['Đào Tiên Vương','Đá Nữ Oa','Châu {boss}','Dị Linh','Lá Linh','Hộp Linh','Hộp Tinh','Ngọc Tím'];
const noon=now=>{const d=new Date(now+25200000);d.setUTCHours(12,0,0,0);let t=d.getTime()-25200000;if(t<=now)t+=86400000;return t;};
const cost=lv=>({uy:Math.ceil(300*1.02**lv),silver:Math.ceil(50000*1.05**lv)});
function add(o,k,n){const v=(o[k]||0)+n;need(Number.isSafeInteger(v)&&v>=0&&v<=1e12,'Tài nguyên TEST ngoài giới hạn');o[k]=v;}
function spend(o,k,n){need(Number.isSafeInteger(n)&&n>=0&&(o[k]||0)>=n,'Không đủ tài nguyên TEST');add(o,k,-n);}
function item(w,k,n){w.items=w.items||{};add(w.items,k,n);}
function skills(w,g){w.dv=w.dv||Array(10).fill(0);w.dvLv=Math.max(w.dvLv||1,g?.lv||1);return w.dv;}
function train(w,g,i){need(Number.isSafeInteger(i)&&i>=0&&i<10,'Kỹ năng không hợp lệ');const v=skills(w,g);need(w.dvLv>=UNLOCK[i],'Chưa mở kỹ năng');need(v[i]<200,'Giới hạn kỹ năng TEST 200');const c=cost(v[i]);spend(w,'uy',c.uy);spend(w,'silver',c.silver);v[i]++;return {ok:true,level:v[i],skill:SKILLS[i],cost:c};}
function bonus(w){const a=w.dv||[];const l=i=>a[i]||0;return {hp:3000*l(0)+6000*l(3),def:500*l(1)+1000*l(4),atk:1000*l(2),pierce:1000*l(5),heal:1000*l(6),spd:2*l(7),critDmg:20*l(8),boss:10000*l(9)};}
// Keep the old approved roster as base: do not import client-derived stats.
function augment(team,w,isBoss=false){const b=bonus(w);return team.map(x=>({...x,hp:Math.min(1e12,x.hp+b.hp),def:Math.min(1e9,(x.def||0)+b.def),atk:Math.min(1e9,(x.atk+b.atk)*(isBoss?3:1)+(isBoss?b.boss:0)),pierce:Math.min(1e9,(x.pierce||0)+b.pierce),spd:Math.min(1e6,(x.spd||0)+b.spd),critDmg:Math.min(100,(x.critDmg||0)+b.critDmg),heal:b.heal}));}
function drops(g,b,ct,now,seed){g.lots=g.lots||{};const pool=(b.i<4?LOW:HIGH).map(x=>x.replace('{boss}',b.name.replace(/^Chí Tôn /,'')));const n=4+randomInt(3);need(Object.keys(g.lots).length+n<=120,'Kho đấu giá đầy, cần xử lý vật phẩm trước');for(let i=0;i<n;i++){const id=createHash('sha256').update(seed+':'+i).digest('hex').slice(0,32),qty=randomInt(2)?10:5;g.lots[id]={id,name:pool[i],qty,buy:qty*99999*(ct?2:1),bid0:Math.max(10,qty*(1+randomInt(6))*(ct?2:1)),bid:0,winner:null,exp:noon(now)};}return n;}
function refreshLots(g,now){for(const l of Object.values(g.lots||{}))if(l.exp<=now&&!l.winner)l.exp=noon(now);}
// Caller has already read their own wallet; read other wallet before ANY transaction writes.
async function auction({db,tx,uid,g,w,d,now}){need(safe(d.lotId),'Mã vật phẩm không hợp lệ');const l=g.lots?.[d.lotId];need(l,'Vật phẩm không còn');refreshLots(g,now);const getOther=async id=>{const ref=db.doc('mh16_wallets/'+id),s=await tx.get(ref);need(s.exists,'Ví người đấu giá không tồn tại');return {ref,w:s.data()};};
 if(d.action==='settleLot'){need(l.exp<=now&&l.winner,'Chưa đến giờ nhận');const other=l.winner===uid?null:await getOther(l.winner);item(other?other.w:w,l.name,l.qty);if(other)tx.set(other.ref,other.w);delete g.lots[l.id];return {ok:true,settled:true,name:l.name,n:l.qty,winner:l.winner};}
 need(l.exp>now,'Đã kết thúc đấu giá');const old=l.winner===uid?null:l.winner?await getOther(l.winner):null;const refund=l.winner===uid?l.bid:0;
 if(d.action==='bidLot'){const v=d.bid;need(Number.isSafeInteger(v)&&v>=Math.max(l.bid0,l.bid+1)&&v<=1e9,'Giá đấu không hợp lệ');add(w,'bossPoints',refund);spend(w,'bossPoints',v);if(old){add(old.w,'bossPoints',l.bid);tx.set(old.ref,old.w);}l.bid=v;l.winner=uid;return {ok:true,bid:v};}
 need(d.action==='buyLot','Thao tác không hợp lệ');spend(w,'gold',l.buy);add(w,'bossPoints',refund);if(old){add(old.w,'bossPoints',l.bid);tx.set(old.ref,old.w);}item(w,l.name,l.qty);delete g.lots[l.id];return {ok:true,name:l.name,n:l.qty};}
function canDepart(g,uid){need(!Object.values(g.lots||{}).some(l=>l.winner===uid),'Còn vật phẩm đang giữ giá, hãy chờ chốt đấu giá hoặc người khác trả giá');}
module.exports={UNLOCK,SKILLS,noon,cost,skills,train,bonus,augment,drops,refreshLots,auction,canDepart};
