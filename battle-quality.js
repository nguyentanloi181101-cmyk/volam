/* Battle quality: visual settings only. No game timing or combat state changes. */
(function(root){
  'use strict';
  const LEVELS=Object.freeze({high:3,medium:2,low:1});
  const valid=v=>Object.prototype.hasOwnProperty.call(LEVELS,v);
  function read(k,f){try{return root.localStorage.getItem(k) ?? f;}catch(_){return f;}}
  function write(k,v){try{root.localStorage.setItem(k,v);}catch(_){}}
  let quality=read('hbnBattleQuality','high');if(!valid(quality))quality='high';
  let enabled=read('hbnBattleFPS','0')==='1';
  const doc=root.document, overlay=doc.getElementById('battle-overlay'), arena=doc.getElementById('battle-arena');
  const select=doc.getElementById('bq-quality'), toggle=doc.getElementById('bq-fps');
  let hud=null, raf=null, previous=null, start=null, samples=[];
  function stats(values){
    if(!values.length)return null;
    const total=values.reduce((a,b)=>a+b,0), ordered=values.slice().sort((a,b)=>a-b);
    return {fps:1000*values.length/total,mean:total/values.length,p95:ordered[Math.ceil(ordered.length*.95)-1],slow:values.filter(n=>n>25).length,count:values.length};
  }
  function stop(){if(raf!==null)root.cancelAnimationFrame(raf);raf=null;previous=start=null;samples=[];if(hud){hud.remove();hud=null;}}
  function visible(){return enabled && !doc.hidden && !!arena && !!overlay && root.getComputedStyle(overlay).display!=='none';}
  function frame(t){
    raf=null;if(!visible()){stop();return;}
    if(start===null)start=t;
    if(previous!==null && t>previous)samples.push(t-previous);
    previous=t;
    if(t-start>=1000){const m=stats(samples);if(m&&hud)hud.textContent=`${Math.round(m.fps)} FPS · ${m.mean.toFixed(1)} ms · P95 ${m.p95.toFixed(1)} ms · >25 ms: ${m.slow}/${m.count}`;start=t;samples=[];}
    raf=root.requestAnimationFrame(frame);
  }
  function sync(){
    if(!visible()){stop();return;}
    if(!hud){hud=doc.createElement('output');hud.className='bq-fps-hud';hud.setAttribute('aria-label','Chỉ số hiệu năng chiến đấu');hud.textContent='Đang đo FPS…';arena.appendChild(hud);}
    if(raf===null)raf=root.requestAnimationFrame(frame);
  }
  function setQuality(v){if(!valid(v))return false;quality=v;doc.documentElement.dataset.battleQuality=v;if(select)select.value=v;write('hbnBattleQuality',v);root.dispatchEvent(new Event('battle-quality-change'));return true;}
  function setFPS(v){enabled=!!v;if(toggle)toggle.checked=enabled;write('hbnBattleFPS',enabled?'1':'0');sync();}
  root.BattleQuality=Object.freeze({concurrency:()=>LEVELS[quality],getQuality:()=>quality,setQuality,setFPS,stats});
  if(select)select.addEventListener('change',()=>setQuality(select.value));
  if(toggle)toggle.addEventListener('change',()=>setFPS(toggle.checked));
  if(overlay && root.MutationObserver)new root.MutationObserver(sync).observe(overlay,{attributes:true,attributeFilter:['style','class','hidden']});
  doc.addEventListener('visibilitychange',sync);root.addEventListener('pagehide',stop);root.addEventListener('pageshow',sync);
  setQuality(quality);setFPS(enabled);
})(window);
