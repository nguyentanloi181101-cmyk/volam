const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'battle-quality.js'),'utf8');
const perf=fs.readFileSync(path.join(__dirname,'hero-perf.js'),'utf8');
let count=0;function test(name,fn){fn();console.log('PASS',name);count++;}
function env(saved={},blocked=false){
 const store=new Map(Object.entries(saved)),callbacks=new Map(),events={},devents={},nodes={},observers=[];let next=0;
 function node(){return {style:{display:'none'},dataset:{},children:[],events:{},textContent:'',setAttribute(){},addEventListener(k,f){this.events[k]=f;},appendChild(n){this.children.push(n);n.parent=this;},remove(){if(this.parent)this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}};}
 for(const k of ['battle-overlay','battle-arena','bq-quality','bq-fps'])nodes[k]=node();
 const doc={hidden:false,documentElement:node(),getElementById:k=>nodes[k],createElement:node,addEventListener:(k,f)=>devents[k]=f};
 const root={document:doc,localStorage:{getItem(k){if(blocked)throw Error();return store.get(k);},setItem(k,v){if(blocked)throw Error();store.set(k,v);}},getComputedStyle:n=>n.style,requestAnimationFrame:f=>{callbacks.set(++next,f);return next;},cancelAnimationFrame:i=>callbacks.delete(i),addEventListener:(k,f)=>events[k]=f,dispatchEvent:e=>events[e.type]?.(),MutationObserver:class{constructor(f){observers.push(f)}observe(){}}};
 const context=vm.createContext({window:root,Event:class{constructor(t){this.type=t}}});vm.runInContext(src,context);
 return {root,nodes,doc,store,callbacks,events,devents,observers,q:root.BattleQuality,frame(t){const a=[...callbacks.values()];callbacks.clear();a.forEach(f=>f(t));},open(){nodes['battle-overlay'].style.display='flex';observers.forEach(f=>f());},close(){nodes['battle-overlay'].style.display='none';observers.forEach(f=>f());}};
}
test('default high, FPS off',()=>{const e=env();assert.equal(e.q.getQuality(),'high');assert.equal(e.q.concurrency(),3);e.open();assert.equal(e.callbacks.size,0)});
test('quality saved and applied',()=>{const e=env();assert.equal(e.q.setQuality('medium'),true);assert.equal(e.q.concurrency(),2);assert.equal(e.store.get('hbnBattleQuality'),'medium');assert.equal(e.doc.documentElement.dataset.battleQuality,'medium');assert.equal(e.q.setQuality('low'),true);assert.equal(e.q.concurrency(),1)});
test('invalid setting rejected',()=>{const e=env({hbnBattleQuality:'__proto__'});assert.equal(e.q.getQuality(),'high');assert.equal(e.q.setQuality('constructor'),false)});
test('storage denied fallback',()=>{const e=env({},true);assert.equal(e.q.getQuality(),'high');e.q.setQuality('low');assert.equal(e.q.concurrency(),1)});
test('restored preferences',()=>{const e=env({hbnBattleQuality:'low',hbnBattleFPS:'1'});assert.equal(e.q.concurrency(),1);assert.equal(e.nodes['bq-fps'].checked,true)});
test('FPS only when battle active',()=>{const e=env();e.q.setFPS(true);assert.equal(e.callbacks.size,0);e.open();assert.equal(e.callbacks.size,1);assert.equal(e.nodes['battle-arena'].children.length,1)});
test('FPS calculates 60-ish display',()=>{const e=env();e.q.setFPS(true);e.open();for(let i=0;i<=61;i++)e.frame(i*1000/60);assert.match(e.nodes['battle-arena'].children[0].textContent,/60 FPS/);assert.equal(e.callbacks.size,1)});
test('frame statistics and p95',()=>{const e=env();const s=e.q.stats([10,20,30,40]);assert.equal(s.fps,40);assert.equal(s.mean,25);assert.equal(s.p95,40);assert.equal(s.slow,2);assert.equal(e.q.stats([]),null)});
test('no duplicate monitoring',()=>{const e=env();e.q.setFPS(true);e.open();e.open();e.q.setFPS(true);assert.equal(e.callbacks.size,1);assert.equal(e.nodes['battle-arena'].children.length,1)});
test('close battle stops monitor',()=>{const e=env();e.q.setFPS(true);e.open();e.close();assert.equal(e.callbacks.size,0);assert.equal(e.nodes['battle-arena'].children.length,0)});
test('hidden tab resets sampling',()=>{const e=env();e.q.setFPS(true);e.open();e.frame(0);e.doc.hidden=true;e.devents.visibilitychange();assert.equal(e.callbacks.size,0);e.doc.hidden=false;e.devents.visibilitychange();e.frame(10000);assert.equal(e.nodes['battle-arena'].children[0].textContent,'Đang đo FPS…');assert.equal(e.callbacks.size,1)});
test('toggle off removes HUD',()=>{const e=env();e.q.setFPS(true);e.open();e.q.setFPS(false);assert.equal(e.callbacks.size,0);assert.equal(e.nodes['battle-arena'].children.length,0)});
test('page hide stops and show resumes',()=>{const e=env();e.q.setFPS(true);e.open();e.events.pagehide();assert.equal(e.callbacks.size,0);e.events.pageshow();assert.equal(e.callbacks.size,1)});
test('UI controls wired',()=>{const e=env();e.nodes['bq-quality'].value='low';e.nodes['bq-quality'].events.change();assert.equal(e.q.concurrency(),1);e.nodes['bq-fps'].checked=true;e.nodes['bq-fps'].events.change();assert.equal(e.store.get('hbnBattleFPS'),'1')});
test('preload integration',()=>{assert.match(perf,/active<\(window\.BattleQuality\?\.concurrency\(\) \|\| 3\)/);assert.match(perf,/battle-quality-change',pump/);assert.match(perf,/if\(!ok && j\.epoch===epoch\)jobs\.delete\(j\.url\)/)});
console.log(`${count}/${count} tests passed (mock UI + static integration)`);
