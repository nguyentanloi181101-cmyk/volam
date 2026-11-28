const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const read=n=>fs.readFileSync(path.join(__dirname,'..',n),'utf8');
const hash=b=>crypto.createHash('sha256').update(b).digest('hex');
const ab=b=>b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
function setup({range=true,bad=false,loose=null,pack=Buffer.from('abcdefghij'),gate=null}={}){
 const calls=[],listeners={};const fetch=async(input,opts={})=>{const u=new URL(input.url||input);calls.push({url:u.href,range:opts.headers?.Range});if(gate)await gate;
 if(!u.pathname.endsWith('.bin'))return loose?new Response(loose):new Response(null,{status:404});
 let b=bad?Buffer.alloc(pack.length,90):pack;const m=/bytes=(\d+)-(\d+)/.exec(opts.headers?.Range||'');
 if(range&&m)return new Response(b.subarray(+m[1],+m[2]+1),{status:206,headers:{'Content-Range':`bytes ${m[1]}-${m[2]}/${b.length}`}});
 return new Response(b,{headers:{'Content-Length':String(b.length)}});
 };
 const c=vm.createContext({self:{registration:{scope:'https://test/game/'},addEventListener:(k,f)=>listeners[k]=f},fetch,URL,Request,Response,Headers,crypto:crypto.webcrypto});vm.runInContext(read('asset-cache-sw.js'),c);
 const cache=vm.runInContext('HBNAssetCache',c);
 const entry=(offset=1,size=4)=>({pack:'a.bin',version:'v1',offset,size,mime:'image/webp',sha256:hash(pack.subarray(offset,offset+size))});
 const req=(headers={},method='GET')=>new Request('https://test/game/hero.webp',{headers,method});return{cache,calls,entry,req,listeners};
}
test('Range returns actual verified asset, cache reuses bytes',async()=>{const e=setup();for(let i=0;i<100;i++)assert.equal(await (await e.cache.serve(e.req(),e.entry())).text(),'bcde');assert.equal(e.calls.length,1);assert.equal(e.cache.stats().hit,99);assert.match(e.calls[0].url,/hbn=v1/)});
test('10 concurrent requests coalesce',async()=>{const e=setup();const all=await Promise.all(Array.from({length:10},()=>e.cache.serve(e.req(),e.entry())));for(const r of all)assert.equal(await r.text(),'bcde');assert.equal(e.calls.length,1);assert.equal(e.cache.stats().joined,9)});
test('no Range support uses full pack once for multiple assets',async()=>{const e=setup({range:false});const all=await Promise.all([e.cache.serve(e.req(),e.entry(0,3)),e.cache.serve(e.req(),e.entry(3,3)),e.cache.serve(e.req(),e.entry(6,3))]);assert.deepEqual(await Promise.all(all.map(r=>r.text())),['abc','def','ghi']);assert.equal(e.calls.length,1);assert.equal(e.cache.stats().packBytes,10)});
test('separate cache version on changed bytes',async()=>{const e=setup();const a=e.entry();await e.cache.serve(e.req(),a);await e.cache.serve(e.req(),{...e.entry(0,2),version:'v2'});assert.match(e.calls[1].url,/hbn=v2/)});
test('audio closed and suffix ranges',async()=>{const e=setup();let r=await e.cache.serve(e.req({Range:'bytes=1-2'}),e.entry());assert.equal(r.status,206);assert.equal(r.headers.get('Content-Range'),'bytes 1-2/4');assert.equal(await r.text(),'cd');r=await e.cache.serve(e.req({Range:'bytes=-2'}),e.entry());assert.equal(await r.text(),'de');assert.equal(e.calls.length,1)});
test('invalid ranges rejected before downloading',async()=>{const e=setup();for(const range of ['bytes=8-9','bytes=-0','bytes=2-1','bytes=0-1,2-3','invalid'])assert.equal((await e.cache.serve(e.req({Range:range}),e.entry())).status,416);assert.equal(e.calls.length,0)});
test('HEAD preserves asset metadata, no body',async()=>{const e=setup();const r=await e.cache.serve(e.req({},'HEAD'),e.entry());assert.equal(r.headers.get('Content-Length'),'4');assert.equal(await r.text(),'')});
test('bad SHA rejects corrupted partial and loose asset',async()=>{const e=setup({bad:true,loose:Buffer.from('xxxx')});const r=await e.cache.serve(e.req(),e.entry());assert.equal(r.status,502);assert.equal(e.cache.stats().assetBytes,0);assert.equal(e.cache.stats().integrityError,2)});
test('bad SHA rejects corrupted full fallback',async()=>{const e=setup({range:false,bad:true});assert.equal((await e.cache.serve(e.req(),e.entry())).status,502);assert.equal(e.cache.stats().assetBytes,0)});
test('identical loose fallback is accepted',async()=>{const e=setup({bad:true,loose:Buffer.from('bcde')});assert.equal(await (await e.cache.serve(e.req(),e.entry())).text(),'bcde')});
test('release drops both caches',async()=>{const e=setup({range:false});await e.cache.serve(e.req(),e.entry());e.cache.release();assert.equal(e.cache.stats().assetBytes,0);assert.equal(e.cache.stats().packBytes,0);await e.cache.serve(e.req(),e.entry());assert.equal(e.calls.length,2)});
test('late download cannot refill cache after release',async()=>{let done;const e=setup({gate:new Promise(r=>done=r)});const p=e.cache.serve(e.req(),e.entry());e.cache.release();done();assert.equal(await (await p).text(),'bcde');assert.equal(e.cache.stats().assetBytes,0)});
test('LRU assets never exceed 16 MiB',async()=>{const pack=Buffer.alloc(20*1024*1024);for(let i=0;i<5;i++)pack.fill(i,i*4*1024*1024,(i+1)*4*1024*1024);const e=setup({pack});for(let i=0;i<5;i++)await e.cache.serve(e.req(),e.entry(i*4*1024*1024,4*1024*1024));assert.equal(e.cache.stats().assetBytes,16*1024*1024);assert.equal(e.cache.stats().assetEntries,4);await e.cache.serve(e.req(),e.entry(0,4*1024*1024));assert.equal(e.calls.length,6)});
test('large full pack is not retained; first concurrent probe shares bytes',async()=>{const pack=Buffer.alloc(25*1024*1024,97);const e=setup({range:false,pack});const all=await Promise.all([e.cache.serve(e.req(),e.entry(0,3)),e.cache.serve(e.req(),e.entry(10,4))]);assert.equal(await all[0].text(),'aaa');assert.equal(await all[1].text(),'aaaa');assert.equal(e.calls.length,1);assert.equal(e.cache.stats().packBytes,0)});
test('SW cache statistics message',()=>{const e=setup();let stats;e.listeners.message({data:{type:'HBN_CACHE_STATS'},ports:[{postMessage:s=>stats=s}]});assert.equal(stats.hit,0)});
// Exercise the actual preload scheduler in an isolated browser-like context.
function perfEnv(quality='high'){
 const calls=[],timers=new Map(),events={},devents={};let timerId=0;
 function node(){return {style:{display:'flex',getPropertyValue:()=>''},appendChild(n){n.parent=this},remove(){this.parent=null}};}
 const overlay=node(),arena=node(),window={HERO_META:[{id:1,slug:'fake1',sprites:{A:{}}},{id:2,slug:'fake2',sprites:{B:{}}}],BattleQuality:{getQuality:()=>quality,concurrency:()=>quality==='low'?1:3},addEventListener:(k,f)=>events[k]=f};
 const doc={hidden:false,getElementById:k=>k==='battle-overlay'?overlay:arena,createElement:node,addEventListener:(k,f)=>devents[k]=f};
 const ctx=vm.createContext({window,document:doc,SEQ:{A:{src:'a.webp'},B:{src:'b.webp'}},battleToken:1,waveUnits:{heroes:[{id:1}],enemies:[]},navigator:{serviceWorker:{controller:{postMessage(){}}}},performance:{now:()=>0},AbortController,Image:class{set src(u){calls.push({type:'decode',url:u,finish:()=>this.onload?.()})}removeAttribute(){}},fetch:(u)=>new Promise(r=>calls.push({type:'fetch',url:u,finish:()=>r({ok:true,arrayBuffer:async()=>new ArrayBuffer(1)})})),setTimeout:(f,ms)=>{timers.set(++timerId,{f,ms});return timerId},clearTimeout:i=>timers.delete(i)});
 vm.runInContext(read('hero-perf.js'),ctx);return {p:window.HBNPerf,calls,timers,doc,devents,ctx,setQuality:v=>{quality=v;events['battle-quality-change']?.()}};
}
const flush=async()=>{for(let i=0;i<10;i++)await Promise.resolve()};
test('current roster first; future asset fetch only, single background job',async()=>{const e=perfEnv();void e.p.prepareBattle(1,[1,2],['bg.webp']);assert.equal(e.calls[0].url,'a.webp');assert.ok(!e.calls.some(x=>x.url==='b.webp'));for(const c of [...e.calls])c.finish();await flush();assert.ok(e.calls.some(x=>x.url==='b.webp'&&x.type==='fetch'));assert.equal(e.p.stats().backgroundActive,1);e.p.release()});
test('low quality does not prefetch future roster',async()=>{const e=perfEnv('low');void e.p.prepareBattle(1,[2],['bg.webp']);for(let i=0;i<e.calls.length;i++){e.calls[i].finish();await flush();}assert.ok(!e.calls.some(c=>c.url==='b.webp'||c.url==='bg.webp'));e.p.release()});
test('background paused when hidden, resumes when visible',async()=>{const e=perfEnv();e.doc.hidden=true;void e.p.prepareBattle(1,[2],[]);for(const c of [...e.calls])c.finish();await flush();assert.ok(!e.calls.some(c=>c.url==='b.webp'));e.doc.hidden=false;e.devents.visibilitychange();assert.ok(e.calls.some(c=>c.url==='b.webp'));e.p.release()});
test('release cancels queued and active warmup',()=>{const e=perfEnv();void e.p.prepareBattle(1,[2],['bg.webp']);e.p.release();assert.equal(e.p.stats().active,0);assert.equal(e.p.stats().queued,0);assert.equal(e.p.stats().known,0)});
test('index loads new SW and scheduler but retains game.js version',()=>{const i=read('index.html');assert.match(i,/hero-binary-sw.js\?v=20261128d33/);assert.match(i,/hero-perf.js\?v=20261128d33/);assert.match(i,/game.js\?v=20261128d32/);assert.match(read('hero-binary-sw.js'),/importScripts\("\.\/asset-cache-sw.js/)});
