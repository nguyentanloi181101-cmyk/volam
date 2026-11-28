'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {basicStrike,splitRaw}=require('./combat-core');
const u={acc:500,crit:20,critDmg:5,pierce:30}, t={dodge:300,def:80,tough:10,block:50};
test('hit threshold and three independent components',()=>{a.deepEqual(basicStrike(u,t,100),{hit:true,main:10,crit:25,pierce:30,total:65});a.equal(basicStrike({...u,acc:499},t,100).total,0);});
test('100% block never reduces pierce, minimum attack and config',()=>{a.deepEqual(basicStrike(u,{...t,block:100},100),{hit:true,main:0,crit:0,pierce:30,total:30});a.equal(basicStrike(u,{...t,def:10000,block:0},100).main,10);a.equal(basicStrike(u,t,100,{hitGap:201,minDmgPct:.1}).hit,false);});
test('split skill raw only, crit and pierce fixed per hit',()=>{const raw=splitRaw(400,4),r=basicStrike(u,t,raw);a.equal(raw,100);a.equal(r.crit*4,100);a.equal(r.pierce*4,120);});
test('invalid inputs fail',()=>{a.throws(()=>basicStrike({...u,acc:NaN},t,100));a.throws(()=>basicStrike(u,t,Infinity));a.throws(()=>splitRaw(100,0));});
