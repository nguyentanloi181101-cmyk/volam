"""Non-destructive HBN1 patch builder for UI and Giang Ho. Python 3.10+."""
import argparse, hashlib, json, re, struct, tempfile, zipfile, shutil
from pathlib import Path
from datetime import datetime
from importlib import import_module
hero = import_module('dong-goi-tuong')
TYPES, dump, readj, nameok, digest = hero.TYPES, hero.dump, hero.readj, hero.nameok, hero.digest

def group(key):
    a=key.split('/')
    if not nameok(key) or len(a)<2 or a[0] not in ('giao-dien','giang-ho'): raise ValueError('Invalid asset path: '+key)
    sub=a[1] if len(a)>2 else 'root'
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',sub): raise ValueError('Invalid group: '+sub)
    if len(a)>2 and sub=='root': raise ValueError('Reserved group root')
    return a[0]+'--'+sub

def worker_index(sw):
    m=re.search(r'const EXTRA_ASSETS\s*=\s*',sw)
    if not m: raise ValueError('Unknown extra-assets-sw format')
    obj,end=json.JSONDecoder().raw_decode(sw[m.end():]); return obj,m.end(),m.end()+end

def build(root,kind,src,out):
    root,src,out=root.resolve(),src.resolve(),out.resolve()
    if kind not in ('giao-dien','giang-ho') or not src.is_dir(): raise ValueError('Invalid source/type')
    if out.exists() or not out.parent.is_dir(): raise ValueError('Output exists or parent missing')
    extras=readj(root/'asset-bin/index.json'); native=readj(root/'asset-bin/native-index.json')
    if {k:v for k,v in native.items() if k.startswith(('giao-dien/','giang-ho/'))}!=extras: raise ValueError('Extra/native index mismatch')
    sw=(root/'extra-assets-sw.js').read_text(encoding='utf-8-sig'); current,a,b=worker_index(sw)
    if current!=extras: raise ValueError('Extra worker/index mismatch')
    main=(root/'hero-binary-sw.js').read_text(encoding='utf-8-sig')
    if len(re.findall(r'importScripts\(["\']\./extra-assets-sw\.js(?:\?[^"\']*)?["\']\)',main))!=1: raise ValueError('Unknown main worker import')
    changes={}
    for p in sorted(src.rglob('*')):
        if p.is_symlink(): raise ValueError('Symlink: '+str(p))
        if not p.is_file() or p.suffix.lower() not in TYPES: continue
        k=kind+'/'+p.relative_to(src).as_posix(); g=group(k); data=p.read_bytes()
        if not data: raise ValueError('Empty file: '+k)
        if k in extras and extras[k]['sha256']==digest(data) and extras[k]['mime']==TYPES[p.suffix.lower()]: continue
        changes.setdefault(g,{})[k]=(data,TYPES[p.suffix.lower()])
    if not changes: raise ValueError('No new or changed assets; no ZIP created')
    oldgroups={}
    for k,v in extras.items(): oldgroups.setdefault(group(k),{})[k]=v
    with tempfile.TemporaryDirectory(dir=out.parent) as t:
        tmp=Path(t); zp=tmp/'patch.zip'; count=0
        with zipfile.ZipFile(zp,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
            for g,delta in sorted(changes.items()):
                prior=oldgroups.get(g,{})
                paths={e['pack'] for e in prior.values()}
                if len(paths)>1: raise ValueError('Mixed packs in group '+g)
                if paths:
                    pp=next(iter(paths)); p=(root/pp).resolve()
                    if not p.is_relative_to(root) or not p.is_file(): raise ValueError('Missing prior pack '+pp)
                    files=hero.oldfiles(p,g)
                    if set(files)!=set(prior): raise ValueError('Pack/index mismatch '+g)
                    with p.open('rb') as f:
                        f.read(4); n=struct.unpack('<I',f.read(4))[0]; h=json.loads(f.read(n)); start=8+n
                    for k,e in h['files'].items():
                        if prior[k]!={'pack':pp,**e,'offset':start+e['offset']}: raise ValueError('Index metadata mismatch '+k)
                else: files={}
                files.update(delta); entries={}; pos=0
                for k,(data,mime) in sorted(files.items()):
                    entries[k]={'offset':pos,'size':len(data),'mime':mime,'sha256':digest(data)};pos+=len(data)
                h=dump({'version':1,'hero':g,'files':entries}).encode(); start=8+len(h)
                # Immutable pack name prevents a stale worker reading offsets from a newer pack.
                version=digest(h)[:20]; pp=f'asset-bin/{g}--{version}.bin'; p=tmp/(g+'.bin')
                with p.open('wb') as f:
                    f.write(b'HBN1'+struct.pack('<I',len(h))+h)
                    for k in entries: f.write(files[k][0])
                if hero.oldfiles(p,g)!=files: raise ValueError('Pack verification failed')
                z.write(p,pp); count+=len(delta)
                for k,e in entries.items(): extras[k]=native[k]={'pack':pp,**e,'offset':start+e['offset']}
            sw=sw[:a]+dump(extras)+sw[b:]
            tag=digest(sw.encode())[:20]
            main=re.sub(r'importScripts\(["\']\./extra-assets-sw\.js(?:\?[^"\']*)?["\']\)',f'importScripts("./extra-assets-sw.js?v={tag}")',main,count=1)
            z.writestr('asset-bin/index.json',dump(extras));z.writestr('asset-bin/native-index.json',dump(native));z.writestr('extra-assets-sw.js',sw);z.writestr('hero-binary-sw.js',main)
        with zipfile.ZipFile(zp) as z:
            if z.testzip(): raise ValueError('ZIP verification failed')
        with out.open('xb') as f,zp.open('rb') as inp: shutil.copyfileobj(inp,f)
    print(f'OK: {count} new/changed assets, {len(changes)} groups, {len(native)} global assets')
    print('PATCH:',out);print('Old packs and source files kept; deploy patch together. No game code changed.')
    return out
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('kind',choices=['giao-dien','giang-ho']);p.add_argument('--root',default='.');p.add_argument('--source',required=True);p.add_argument('--out');a=p.parse_args()
    build(Path(a.root),a.kind,Path(a.source),Path(a.out or f'cap-nhat-bin-{a.kind}-{datetime.now():%Y%m%d-%H%M%S-%f}.zip'))
