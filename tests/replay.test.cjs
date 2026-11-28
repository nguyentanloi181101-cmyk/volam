'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const source=fs.readFileSync(path.join(__dirname,'..','game.js'),'utf8');
const chunk=source.slice(source.indexOf('let mh13Capture=null;'),source.indexOf('function mh4SaveReport('));
const c=vm.createContext({heroById:id=>({name:'Hero '+id}),TextEncoder});
vm.runInContext(chunk+'\nthis.api={mh13StartData,mh13Append,mh13Trim,mh13Valid};',c);
const {mh13StartData,mh13Append,mh13Trim,mh13Valid}=c.api;
const mk=()=>Array.from({length:10},(_,id)=>({id,side:id<5?'hero':'enemy',max:1000,hp:1000,rage:0,alive:true}));
function record(){const u=mk(),r=mh13StartData(u);mh13Append(r,0,'start',-1,u);u[5].hp=100;u[0].rage=50;mh13Append(r,1,'normal',0,u);mh13Append(r,1,'end',-1,u);return r;}
test('snapshot copies values and records actor by index',()=>{const r=record();assert.equal(r.frames[0][3][5][0],1000);assert.equal(r.frames[1][3][5][0],100);assert.equal(r.frames[1][3][0][1],50);assert.equal(r.frames[1][2],0);assert.equal(mh13Valid(r),true);});
test('long battle retains final snapshot and limits frame count',()=>{const u=mk(),r=mh13StartData(u);for(let i=0;i<250;i++)mh13Append(r,i,'normal',0,u);u[5].alive=false;u[5].hp=0;mh13Append(r,250,'end',-1,u);assert.equal(r.frames.length,128);assert.equal(r.truncated,true);assert.equal(r.frames.at(-1)[1],'end');assert.equal(r.frames.at(-1)[3][5][2],0);assert.equal(mh13Valid(r),true);});
test('preserve 20 reports, max five replays, do not mutate original reports',()=>{const list=Array.from({length:25},(_,i)=>({t:i,replay:record()}));const out=mh13Trim(list);assert.equal(out.length,20);assert.equal(out.filter(x=>x.replay).length,5);assert.ok(list[5].replay);});
test('total replay bytes capped, including long battles',()=>{const u=mk(),r=mh13StartData(u);for(let i=0;i<127;i++){u.forEach(x=>x.hp=9999999999999);mh13Append(r,i,'normal',0,u);}mh13Append(r,127,'end',-1,u);const out=mh13Trim(Array.from({length:10},()=>({replay:r})));assert.ok(out.reduce((n,x)=>n+(x.replay?Buffer.byteLength(JSON.stringify(x.replay)):0),0)<=100000);});
test('old report and invalid snapshots are rejected',()=>{assert.equal(mh13Valid(undefined),false);const r=record();r.frames[1][3][0][1]=101;assert.equal(mh13Valid(r),false);});
