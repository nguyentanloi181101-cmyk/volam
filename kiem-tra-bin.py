import argparse, hashlib, json, struct
from pathlib import Path

def verify(root):
    index=json.loads((root/'asset-bin/native-index.json').read_text(encoding='utf-8-sig'))
    packs={}
    for name,e in index.items(): packs.setdefault(e['pack'],[]).append((name,e))
    for pack,entries in sorted(packs.items()):
        path=(root/pack).resolve()
        if not path.is_relative_to(root.resolve()): raise ValueError(pack)
        with path.open('rb') as f:
            if f.read(4)!=b'HBN1': raise ValueError('Invalid magic: '+pack)
            length=struct.unpack('<I',f.read(4))[0]
            if length>path.stat().st_size-8: raise ValueError('Invalid header: '+pack)
            header=json.loads(f.read(length)); start=8+length
            for name,e in entries:
                a,n=e['offset'],e['size']
                if a<start or n<0 or a+n>path.stat().st_size: raise ValueError('Invalid bounds: '+name)
                f.seek(a); data=f.read(n)
                if hashlib.sha256(data).hexdigest()!=e['sha256']: raise ValueError('SHA mismatch: '+name)
        print('OK',pack)
    print(f'READY: {len(packs)} BIN / {len(index)} indexed assets verified')
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('root',nargs='?',default='.');verify(Path(p.parse_args().root))
