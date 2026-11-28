"""Build signed cumulative game asset updates for the Android hybrid app."""
import argparse, base64, hashlib, json, re, zipfile
from pathlib import Path
from urllib.parse import urlparse
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import rsa, padding
from cryptography.hazmat.primitives.serialization import load_pem_private_key

ROOT_FILES={'index.html','game.js','game.css','demo.js','hero-perf.js','cong-phap-data.js','hero-binary.js','hero-binary-sw.js','extra-assets-sw.js','binary-manifest.json'}
LIMIT=750*1024*1024

def allowed(p):
    return p in ROOT_FILES or (re.fullmatch(r'(heros|asset-bin|giao-dien|giang-ho)/[A-Za-z0-9_. /-]+',p) is not None and all(s not in ('','.','..') for s in p.split('/')) and Path(p).suffix.lower() in {'.bin','.json','.js','.webp','.png','.jpg','.jpeg','.mp3','.ogg','.wav','.gif','.svg','.css','.woff','.woff2','.ttf'})
def digest(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for b in iter(lambda:f.read(1024*1024),b''): h.update(b)
    return h.hexdigest()
def scan(root):
    if not root.is_dir(): raise ValueError('Missing web directory')
    result={}
    for p in sorted(root.rglob('*')):
        rel=p.relative_to(root).as_posix()
        if p.is_file() and allowed(rel):
            if p.is_symlink() or not p.resolve().is_relative_to(root.resolve()): raise ValueError('Symlink not supported: '+rel)
            result[rel]={'sha256':digest(p),'size':p.stat().st_size}
    for name in ('index.html','game.js','game.css','heros/hero-data.js','asset-bin/native-index.json','hero-perf.js','demo.js'):
        if name not in result: raise ValueError('Missing '+name)
    return result
def canonical(v): return json.dumps(v,sort_keys=True,separators=(',',':'),ensure_ascii=True).encode()
def write_json(p,v): p.write_bytes(canonical(v)+b'\n')
def verify_bin(root):
    import importlib.util
    spec=importlib.util.spec_from_file_location('verify_bin',Path(__file__).with_name('kiem-tra-bin.py'))
    mod=importlib.util.module_from_spec(spec); spec.loader.exec_module(mod); mod.verify(root)
def secure_url(u):
    x=urlparse(u)
    if x.scheme!='https' or not x.hostname or x.username or x.password or x.query or x.fragment: raise ValueError('HTTPS URL without credentials/query/fragment required')
    return u

def init(a):
    root=a.web.resolve(); private=a.key.resolve(); baseline=a.baseline.resolve()
    if any(p.is_relative_to(root) for p in (private,baseline)): raise ValueError('Keep private key and baseline OUTSIDE web')
    config=root/'hot-update-config.json'
    if any(p.exists() for p in (private,baseline,config)): raise ValueError('Refusing overwrite; use new paths or preserve the existing release configuration')
    url=secure_url(a.url); verify_bin(root); files=scan(root)
    base=hashlib.sha256(canonical(files)).hexdigest()
    key=rsa.generate_private_key(public_exponent=65537,key_size=3072)
    private.parent.mkdir(parents=True,exist_ok=True); baseline.parent.mkdir(parents=True,exist_ok=True)
    import os
    fd=os.open(private,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600)
    with os.fdopen(fd,'wb') as f: f.write(key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
    pub=base64.b64encode(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).decode()
    write_json(baseline,{'base':base,'files':files,'publicKey':pub,'url':url})
    write_json(config,{'base':base,'publicKey':pub,'url':url})
    print('BASE READY',base,'files',len(files),'\nBuild APK from this exact web directory before updating it.')

def build(a):
    root=a.web.resolve(); out=a.out.resolve()
    if out.is_relative_to(root) or a.key.resolve().is_relative_to(root): raise ValueError('Keep output/key OUTSIDE web')
    base=json.loads(a.baseline.read_text()); files=scan(root); verify_bin(root)
    key=load_pem_private_key(a.key.read_bytes(),password=None)
    pub=base64.b64encode(key.public_key().public_bytes(serialization.Encoding.DER,serialization.PublicFormat.SubjectPublicKeyInfo)).decode()
    if pub!=base['publicKey'] or hashlib.sha256(canonical(base['files'])).hexdigest()!=base['base']: raise ValueError('Key or baseline mismatch')
    if set(base['files'])-set(files): raise ValueError('Deletion of bundled files not supported; restore old files or build new APK: '+str(sorted(set(base['files'])-set(files))[:8]))
    if not 1<=a.version<=2147483647: raise ValueError('Version must be positive integer')
    changes={p:e for p,e in files.items() if base['files'].get(p)!=e}
    if sum(e['size'] for e in changes.values())>LIMIT: raise ValueError('Update too large')
    out.mkdir(parents=True,exist_ok=True)
    name=f'update-{a.version}.zip'; z=out/name
    if z.exists(): raise ValueError('Version already exists; increment version')
    # Cumulative overlay against original APK, not against the last update.
    with zipfile.ZipFile(z,'x',compression=zipfile.ZIP_DEFLATED,compresslevel=3) as f:
        for p in changes: f.write(root/p,p)
    if z.stat().st_size>LIMIT: z.unlink(); raise ValueError('Compressed update too large')
    with zipfile.ZipFile(z) as f:
        for p,e in changes.items():
            h=hashlib.sha256()
            with f.open(p) as stream:
                for b in iter(lambda:stream.read(1024*1024),b''): h.update(b)
            if h.hexdigest()!=e['sha256']: z.unlink(); raise ValueError('File changed during build: '+p)
    payload=canonical({'base':base['base'],'version':a.version,'name':name,'size':z.stat().st_size,'sha256':digest(z),'files':changes})
    signature=key.sign(payload,padding.PKCS1v15(),hashes.SHA256())
    write_json(out/'manifest.json',{'payload':base64.b64encode(payload).decode(),'signature':base64.b64encode(signature).decode()})
    print('UPDATE READY',a.version,len(changes),'changed files',z.stat().st_size,'bytes. Upload ZIP first, manifest last.')

if __name__=='__main__':
    p=argparse.ArgumentParser(); sub=p.add_subparsers(dest='action',required=True)
    for name in ('init','build'):
        s=sub.add_parser(name); s.add_argument('--web',type=Path,required=True);s.add_argument('--key',type=Path,required=True);s.add_argument('--baseline',type=Path,required=True)
        if name=='init':s.add_argument('--url',required=True,help='HTTPS URL to manifest.json')
        else:s.add_argument('--version',type=int,required=True);s.add_argument('--out',type=Path,required=True)
    a=p.parse_args(); (init if a.action=='init' else build)(a)
