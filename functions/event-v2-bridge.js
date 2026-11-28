'use strict';
// Explicit opt-in V2 TEST events use the server-owned inventory, never the legacy client save.
const {buildTeam}=require('./economy-core');const {team,simulate}=require('./combat-v2');
async function snapshot(tx,db,uid){const p=(await tx.get(db.doc('mh20_economy/'+uid))).data();if(!p)throw Error('Chưa có kho server TEST');return buildTeam(p);}
function fight(a,b,seed,rounds=20){const r=simulate(a,b,require('node:crypto').createHash('sha256').update(seed).digest('hex'),rounds,'speed');return {winner:r.winner,damage:r.damage,rounds:r.rounds,remaining:r.remaining,hash:r.hash};}
function boss(a,b,seed){const r=fight(a,[b],seed);return {...r,netDamage:Math.max(0,b.hp-r.remaining[1])};}
function validateBoss(x){return team([x])[0];}
function guildAugment(a,w){const v=require('./server-guild-extra').bonus(w||{});return a.map(x=>({...x,hp:Math.min(1e12,x.hp+v.hp),def:Math.min(1e9,x.def+v.def),atk:Math.min(1e9,x.atk+v.atk),pierce:Math.min(1e9,x.pierce+v.pierce),spd:Math.min(1e6,x.spd+v.spd),critDmg:Math.min(1e6,x.critDmg+v.critDmg),regen:Math.min(1e9,x.regen+v.heal)}));}
function eventGifts(list){const wallet={};const resources=require('./economy-core').resources;for(const v of list){if(v.t!=='item'||!resources.includes(v.name)||!Number.isSafeInteger(v.n)||v.n<1)throw Error('Quà sự kiện chưa có ánh xạ vào kho server');wallet[v.name]=(wallet[v.name]||0)+v.n;}return {wallet,shards:[],heroes:[],equipment:[],items:[]};}
module.exports={snapshot,fight,boss,validateBoss,guildAugment,eventGifts};
