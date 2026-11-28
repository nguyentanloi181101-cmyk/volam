"""Build a non-destructive HBN1 patch ZIP for exactly one hero (Python 3.10+)."""
import argparse, hashlib, json, mimetypes, re, struct, tempfile, zipfile
from pathlib import Path, PurePosixPath
from datetime import datetime

TYPES={'.webp':'image/webp','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.mp3':'audio/mpeg','.ogg':'audio/ogg','.wav':'audio/wav','.m4a':'audio/mp4'}
def dump(x): return json.dumps(x,ensure_ascii=True,separators=(',',':'))
def readj(p): return json.loads(p.read_text(encoding='utf-8-sig'))
def nameok(n):
    return n and '\\' not in n and ':' not in n and not n.startswith('/') and all(x not in ('','.','..') for x in n.split('/'))
def digest(b): return hashlib.sha256(b).hexdigest()
def oldfiles(p,slug):
    if not p.exists(): return {}
    b=p.read_bytes()
    if b[:4]!=b'HBN1' or len(b)<8: raise ValueError('Invalid existing BIN')
    n=struct.unpack('<I',b[4:8])[0]
    if n>len(b)-8: raise ValueError('Invalid header')
    h=json.loads(b[8:8+n]); start=8+n
    if h.get('version')!=1 or h.get('hero')!=slug: raise ValueError('Wrong BIN hero/version')
    out={}
    for k,e in h['files'].items():
        a,s=e['offset'],e['size']
        if not nameok(k) or a<0 or s<0 or start+a+s>len(b): raise ValueError('Invalid asset: '+k)
        data=b[start+a:start+a+s]
        if digest(data)!=e['sha256']: raise ValueError('SHA mismatch: '+k)
        out[k]=(data,e['mime'])
    return out

def build(root,slug,src,out):
    root=root.resolve();src=src.resolve();out=out.resolve()
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*',slug): raise ValueError('Use lowercase slug: e.g. au-co')
    if not src.is_dir(): raise ValueError('Source directory not found')
    pack=f'heros/{slug}/{slug}.bin'; prefix=f'heros/{slug}/'
    worker=root/'hero-binary-sw.js'; native=root/'asset-bin/native-index.json'; mf=root/'binary-manifest.json'
    idx=readj(native); manifest=readj(mf); sw=worker.read_text(encoding='utf-8-sig')
    # Verify known static worker format and preserve other heroes exactly.
    pi=r'(const INDEX = new Map\(Object\.entries\()(\{[^\n]*\})(\)\.map\(\(\[k,v\]\)=>\[k,new Set\(v\)\]\)\);)'
    pr=r'(const RANGES = )(\{[^\n]*\})(;)'
    mi,mr=re.search(pi,sw),re.search(pr,sw)
    if not mi or not mr: raise ValueError('Unsupported worker format; no files modified')
    wi,wr=json.loads(mi[2]),json.loads(mr[2]); files=oldfiles(root/pack,slug)
    indexed={k[len(prefix):] for k in idx if k.startswith(prefix)}
    if indexed!=set(files) or set(wi.get(slug,[]))!=set(files) or set(wr.get(slug,{}))!=set(files):
        raise ValueError('Existing BIN/index/worker disagree; repair before packing')
    changes=[]
    for p in sorted(src.rglob('*')):
        if p.is_symlink(): raise ValueError('Source contains symbolic link: '+str(p))
        if not p.is_file() or p.suffix.lower() not in TYPES: continue
        k=p.relative_to(src).as_posix()
        if not nameok(k): raise ValueError('Unsafe filename: '+k)
        v=(p.read_bytes(),TYPES[p.suffix.lower()])
        if not v[0]: raise ValueError('Empty asset: '+k)
        if files.get(k)!=v: changes.append(k)
        files[k]=v
    if not changes: raise ValueError('No new or changed assets found; no ZIP created')
    entries={}; pos=0
    for k,(b,mime) in sorted(files.items()):
        entries[k]={'offset':pos,'size':len(b),'mime':mime,'sha256':digest(b)};pos+=len(b)
    h=dump({'version':1,'hero':slug,'files':entries}).encode(); start=8+len(h)
    for k in list(idx):
        if k.startswith(prefix): del idx[k]
    wi[slug]=list(entries);wr[slug]={}
    for k,e in entries.items():
        a=start+e['offset'];idx[prefix+k]={'pack':pack,**e,'offset':a};wr[slug][k]=[a,e['size'],e['mime'],e['sha256']]
    sw=re.sub(pi,lambda m:m[1]+dump(wi)+m[3],sw,count=1)
    sw=re.sub(pr,lambda m:m[1]+dump(wr)+m[3],sw,count=1)
    names=list(entries);manifest[slug]={**manifest.get(slug,{}),'files':len(names),'bytes':start+pos,'attack_image_named':any('attack' in n.lower() and n.lower().endswith(('.webp','.png')) for n in names),'ultimate_image_named':any('ult' in n.lower() and n.lower().endswith(('.webp','.png')) for n in names),'names':names}
    if out.exists(): raise ValueError('Output already exists; choose another file')
    if not out.parent.is_dir(): raise ValueError('Output directory missing')
    with tempfile.TemporaryDirectory(dir=out.parent) as t:
        temp=Path(t); bp=temp/(slug+'.bin')
        with bp.open('wb') as f:
            f.write(b'HBN1'+struct.pack('<I',len(h))+h)
            for k in entries: f.write(files[k][0])
        assert oldfiles(bp,slug)==files
        zpath=temp/'patch.zip'
        with zipfile.ZipFile(zpath,'w',zipfile.ZIP_DEFLATED,compresslevel=3) as z:
            z.write(bp,pack);z.writestr('asset-bin/native-index.json',dump(idx));z.writestr('binary-manifest.json',json.dumps(manifest,ensure_ascii=False,indent=2));z.writestr('hero-binary-sw.js',sw)
        with zipfile.ZipFile(zpath) as z:
            if z.testzip(): raise ValueError('ZIP verification failed')
        # Exclusive creation: never replace any existing output file.
        import shutil
        with out.open('xb') as f, zpath.open('rb') as srcf: shutil.copyfileobj(srcf,f)
    print(f'OK: {slug}: {len(changes)} changed/new, {len(entries)} total assets; {len(idx)} indexed globally')
    print('PATCH:',out)
    print('No original files modified or deleted. Back up game and extract patch at game root.')
    return out

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('slug');p.add_argument('--root',default='.');p.add_argument('--source',required=True);p.add_argument('--out');a=p.parse_args()
    build(Path(a.root),a.slug,Path(a.source),Path(a.out or f'cap-nhat-bin-{a.slug}-{datetime.now():%Y%m%d-%H%M%S}.zip'))
