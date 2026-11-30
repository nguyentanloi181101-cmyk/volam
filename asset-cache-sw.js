/* Shared verified binary asset cache. No persistent player data; memory only. */
const HBNAssetCache = (()=>{
  'use strict';
  const root = new URL(self.registration.scope);
  const ASSET_LIMIT=16*1024*1024, PACK_LIMIT=24*1024*1024, MAX_PACK=128*1024*1024;
  const assets=new Map(), packs=new Map(), pending=new Map(), fullPending=new Map(), probes=new Map(), noRange=new Set();
  let assetBytes=0,packBytes=0,epoch=0;
  const counts={hit:0,miss:0,joined:0,range:0,full:0,integrityError:0};
  const touch=(map,k)=>{const v=map.get(k);if(v){map.delete(k);map.set(k,v);}return v;};
  function remember(map,k,b,limit,kind,gen){
    if(gen!==epoch||b.byteLength>limit)return;
    const old=map.get(k);if(old){map.delete(k);if(kind==='asset')assetBytes-=old.byteLength;else packBytes-=old.byteLength;}
    map.set(k,b);if(kind==='asset')assetBytes+=b.byteLength;else packBytes+=b.byteLength;
    for(const [key,v] of map){if((kind==='asset'?assetBytes:packBytes)<=limit)break;map.delete(key);if(kind==='asset')assetBytes-=v.byteLength;else packBytes-=v.byteLength;}
  }
  async function checked(b,e){
    if(b.byteLength!==e.size){counts.integrityError++;throw Error('asset length');}
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),v=>v.toString(16).padStart(2,'0')).join('');
    if(hash!==e.sha256){counts.integrityError++;throw Error('asset SHA-256');}return b;
  }
  function packURL(e){const u=new URL(e.pack,root);u.searchParams.set('hbn',e.version);return u;}
  function slice(b,e){if(e.offset+e.size>b.byteLength)throw Error('pack bounds');return b.slice(e.offset,e.offset+e.size);}
  async function readFull(r){const n=Number(r.headers.get('Content-Length')||0);if(n>MAX_PACK){await r.body?.cancel();throw Error('pack too large');}const b=await r.arrayBuffer();if(b.byteLength>MAX_PACK)throw Error('pack too large');return b;}
  async function full(e,gen){
    const url=packURL(e), key=url.href;const cached=touch(packs,key);if(cached)return cached;
    if(fullPending.has(key))return fullPending.get(key);
    const task=(async()=>{counts.full++;const r=await fetch(url);if(r.status!==200)throw Error('pack HTTP '+r.status);const b=await readFull(r);remember(packs,key,b,PACK_LIMIT,'pack',gen);return b;})();
    fullPending.set(key,task);try{return await task;}finally{if(fullPending.get(key)===task)fullPending.delete(key);}
  }
  async function network(e,gen){
    const url=packURL(e), key=url.href;const cached=touch(packs,key);if(cached)return slice(cached,e);
    if(noRange.has(key))return slice(await full(e,gen),e);
    // Let the first request determine whether this host honors Range, before fetching other slices.
    if(probes.has(key)){const b=await probes.get(key);return b?slice(b,e):network(e,gen);}
    let fullBytes=null,resolveProbe;const probe=new Promise(r=>resolveProbe=r);
    if(!rangeKnown.has(key))probes.set(key,probe);
    try{
      counts.range++;const r=await fetch(url,{headers:{Range:`bytes=${e.offset}-${e.offset+e.size-1}`}});
      if(r.status===206){const cr=r.headers.get('Content-Range')||'';if(!cr.startsWith(`bytes ${e.offset}-${e.offset+e.size-1}/`))throw Error('range mismatch');rangeKnown.add(key);return await r.arrayBuffer();}
      if(r.status===200){noRange.add(key);rangeKnown.delete(key);const task=readFull(r);fullPending.set(key,task);try{const b=await task;fullBytes=b;remember(packs,key,b,PACK_LIMIT,'pack',gen);return slice(b,e);}finally{if(fullPending.get(key)===task)fullPending.delete(key);}}
      throw Error('pack HTTP '+r.status);
    }finally{if(probes.get(key)===probe)probes.delete(key);resolveProbe(fullBytes);}
  }
  const rangeKnown=new Set();
  async function reloadAsset(e){
    const r=await fetch(packURL(e),{cache:'reload',headers:{Range:`bytes=${e.offset}-${e.offset+e.size-1}`}});
    if(r.status===206){
      const range=r.headers.get('Content-Range')||'';
      if(!range.startsWith(`bytes ${e.offset}-${e.offset+e.size-1}/`))throw Error('range mismatch');
      return checked(await r.arrayBuffer(),e);
    }
    if(r.status===200)return checked(slice(await readFull(r),e),e);
    throw Error('pack HTTP '+r.status);
  }
  async function get(req,e){
    const key=e.sha256+':'+e.size, gen=epoch;const cached=touch(assets,key);if(cached){counts.hit++;return cached;}
    if(pending.has(key)){counts.joined++;return pending.get(key);}counts.miss++;
    const task=(async()=>{
      let b;
      try{b=await checked(await network(e,gen),e);}
      catch(error){
        try{b=await reloadAsset(e);}
        catch{
          // Legacy loose assets are accepted only if identical to the manifest.
          const r=await fetch(new Request(req.url,{method:'GET',cache:'reload'}));
          if(!r.ok||r.status!==200)throw error;
          b=await checked(await r.arrayBuffer(),e);
        }
      }
      remember(assets,key,b,ASSET_LIMIT,'asset',gen);return b;
    })();pending.set(key,task);try{return await task;}finally{if(pending.get(key)===task)pending.delete(key);}
  }
  function release(){epoch++;assets.clear();packs.clear();assetBytes=packBytes=0;}
  function stats(){return {...counts,assetBytes,packBytes,assetEntries:assets.size,packEntries:packs.size,pending:pending.size};}
  async function serve(req,e){
    const headers=new Headers({'Content-Type':e.mime,'Accept-Ranges':'bytes','Cache-Control':'private, max-age=3600','X-Hero-Binary':'HBN1'});
    let a=0,z=e.size-1,status=200;const range=req.headers.get('Range');
    if(range){const m=/^bytes=(\d*)-(\d*)$/.exec(range);if(!m||(!m[1]&&!m[2])){headers.set('Content-Range','bytes */'+e.size);headers.set('Content-Length','0');return new Response(null,{status:416,headers});}
      if(!m[1])a=Math.max(0,e.size-Number(m[2]));else{a=Number(m[1]);if(m[2])z=Math.min(z,Number(m[2]));}
      if(!Number.isSafeInteger(a)||!Number.isSafeInteger(z)||a<0||a>z||a>=e.size){headers.set('Content-Range','bytes */'+e.size);headers.set('Content-Length','0');return new Response(null,{status:416,headers});}
      status=206;headers.set('Content-Range',`bytes ${a}-${z}/${e.size}`);
    }
    headers.set('Content-Length',String(Math.max(0,z-a+1)));
    try{const b=await get(req,e);return new Response(req.method==='HEAD'?null:b.slice(a,z+1),{status,headers});}
    catch(error){return new Response(req.method==='HEAD'?null:'BIN asset unavailable or failed integrity check',{status:502,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}});}
  }
  self.addEventListener('message',e=>{if(e.data?.type==='HBN_RELEASE')release();else if(e.data?.type==='HBN_CACHE_STATS')e.ports?.[0]?.postMessage(stats());});
  return {serve,release,stats};
})();
