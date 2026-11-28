'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {nextSave,validateSave}=require('./save-core');
const d={gold_val:'100',hero_prog:'{}'};
test('valid save, reject unknown fields and wrong value types',()=>{a.equal(validateSave(d),d);for(const x of [{gold_val:100},{unknown:'1'},[],null,JSON.parse('{"__proto__":"x"}'),{hero_prog:'x'.repeat(750001)}])a.throws(()=>validateSave(x));});
test('new save must expect null',()=>{a.deepEqual(nextSave(undefined,null,0,0,100,d),{t:100,ep:0,data:d});a.throws(()=>nextSave(undefined,10,0,0,100,d));});
test('only exact base version can write; stale clients after mail rejected',()=>{const old={t:100,ep:0,data:d},mail={t:101,ep:0,data:{gold_val:'200'}};a.throws(()=>nextSave(mail,100,0,0,102,d));a.equal(nextSave(old,100,0,0,90,d).t,101);});
test('reset epoch and malformed version rejected',()=>{a.throws(()=>nextSave({t:100,ep:2},100,1,2,102,d));a.throws(()=>nextSave({t:100,ep:2},null,2,2,102,d));a.throws(()=>nextSave({t:100,ep:2},100,2,2,NaN,d));});
