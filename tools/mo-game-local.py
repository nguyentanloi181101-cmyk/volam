"""Local-only game server with HBN1 virtual URL support and HTTP ranges."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit, unquote
import re, os, webbrowser, argparse, json, threading

class Handler(SimpleHTTPRequestHandler):
    index_lock=threading.Lock(); cached_index={}; cached_stamp=None
    @staticmethod
    def read_worker_table(path, name):
        prefix=f'const {name} = '
        with path.open(encoding='utf-8-sig') as worker:
            for line in worker:
                if line.startswith(prefix):
                    return json.loads(line.removeprefix(prefix).strip().removesuffix(';'))
        raise ValueError(f'Missing {name} in {path}')

    @classmethod
    def get_index(cls):
        hero_worker=Path('hero-binary-sw.js')
        extra_worker=Path('extra-assets-sw.js')
        sources=[hero_worker,extra_worker]
        stamp=tuple((str(path.resolve()),path.stat().st_mtime_ns) for path in sources)
        with cls.index_lock:
            if stamp!=cls.cached_stamp:
                data=cls.read_worker_table(extra_worker,'EXTRA_ASSETS')
                for slug,files in cls.read_worker_table(hero_worker,'RANGES').items():
                    pack=f'heros/{slug}/{slug}.bin'
                    for name,(offset,size,mime,_) in files.items():
                        data[f'heros/{slug}/{name}']=dict(pack=pack,offset=offset,size=size,mime=mime)
                cls.cached_index=data;cls.cached_stamp=stamp
            return cls.cached_index
    def end_headers(self):
        self.send_header('Cache-Control','no-store');super().end_headers()
    def send_head(self):
        self.remaining=None
        key=unquote(urlsplit(self.path).path).lstrip('/')
        if '\\' in key or any(s in ('.','..') for s in key.split('/')):
            self.send_error(403);return None
        try: entry=self.get_index().get(key)
        except (OSError,ValueError): self.send_error(503,'Invalid BIN index');return None
        r=self.headers.get('Range'); base=0
        if entry is not None:
            try:
                path=Path(entry['pack']).resolve();root=Path.cwd().resolve()
                if not path.is_relative_to(root) or path.suffix!='.bin':raise ValueError()
                base,size=entry['offset'],entry['size']; mime=entry['mime']
                if type(base) is not int or type(size) is not int or base<8 or size<=0 or base+size>path.stat().st_size:raise ValueError()
                f=path.open('rb')
                if f.read(4)!=b'HBN1': f.close();raise ValueError()
            except (OSError,KeyError,TypeError,ValueError): self.send_error(503,'Invalid or missing BIN');return None
        else:
            path=Path(self.translate_path(self.path))
            if not r or not path.is_file(): return super().send_head()
            try:f=path.open('rb');size=os.fstat(f.fileno()).st_size;mime=self.guess_type(str(path))
            except OSError:self.send_error(404);return None
        start,end=0,size-1
        if r:
            m=re.fullmatch(r'bytes=(\d*)-(\d*)',r)
            try:
                if not m or not any(m.groups()) or size==0: raise ValueError()
                a,b=m.groups();start=int(a) if a else max(0,size-int(b));end=min(size-1,int(b)) if a and b else size-1
                if start>end or start>=size:raise ValueError()
            except ValueError:
                f.close();self.send_response(416);self.send_header('Content-Range',f'bytes */{size}');self.send_header('Content-Length','0');self.end_headers();return None
        self.remaining=end-start+1;f.seek(base+start);self.send_response(206 if r else 200);self.send_header('Content-Type',mime)
        if r:self.send_header('Content-Range',f'bytes {start}-{end}/{size}')
        if entry is not None:self.send_header('X-Hero-Binary','HBN1-local')
        self.send_header('Content-Length',str(self.remaining));self.send_header('Accept-Ranges','bytes');self.end_headers();return f
    def copyfile(self,source,outputfile):
        if self.remaining is None:return super().copyfile(source,outputfile)
        while self.remaining:
            data=source.read(min(65536,self.remaining))
            if not data:break
            outputfile.write(data);self.remaining-=len(data)
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--root',default=str(Path(__file__).resolve().parent.parent));p.add_argument('--port',type=int,default=8765);p.add_argument('--no-browser',action='store_true');args=p.parse_args();os.chdir(args.root)
    if not Path('index.html').is_file():raise SystemExit('Missing index.html; choose game folder')
    Handler.get_index()
    server=ThreadingHTTPServer(('127.0.0.1',args.port),Handler);url=f'http://127.0.0.1:{args.port}/index.html';print(url,flush=True)
    if not args.no_browser:webbrowser.open(url)
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:server.server_close()
