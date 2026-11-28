/* Run from the game root: node kiem-tra-tai-nguyen.cjs [game-directory] */
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||path.join(__dirname,'..'));
function data(file,prefix){const s=fs.readFileSync(path.join(root,file),'utf8');const line=s.split(/\r?\n/).find(v=>v.startsWith(prefix));if(!line)throw Error('Không tìm thấy '+prefix+' trong '+file);return JSON.parse(line.slice(prefix.length).replace(/;\s*$/,''));}
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
function sortObject(v){if(v&&typeof v==='object'&&!Array.isArray(v))return Object.fromEntries(Object.keys(v).sort().map(k=>[k,sortObject(v[k])]));return v;}
const errors=[];let checked=0,packCount=0;
try{
 const native=JSON.parse(fs.readFileSync(path.join(root,'asset-bin/native-index.json'),'utf8'));
 const extra=data('extra-assets-sw.js','const EXTRA_ASSETS = '),ranges=data('hero-binary-sw.js','const RANGES = ');
 const versions={...data('hero-binary-sw.js','const HERO_PACK_VERSIONS = '),...data('extra-assets-sw.js','const EXTRA_PACK_VERSIONS = ')};
 const web={...extra};for(const [slug,files] of Object.entries(ranges))for(const [name,[offset,size,mime,sha256]] of Object.entries(files))web['heros/'+slug+'/'+name]={pack:'heros/'+slug+'/'+slug+'.bin',offset,size,mime,sha256};
 for(const k of new Set([...Object.keys(web),...Object.keys(native)])){try{assert.deepEqual(web[k],native[k]);}catch{errors.push('Sai danh mục Web/APK: '+k);}}
 const groups=new Map();for(const [k,e] of Object.entries(web)){if(!groups.has(e.pack))groups.set(e.pack,{});groups.get(e.pack)[k]=e;}
 for(const [pack,entries] of groups){packCount++;const fp=path.resolve(root,pack);if(!fp.startsWith(root+path.sep)){errors.push('Đường dẫn không hợp lệ '+pack);continue;}
   const version=sha(JSON.stringify(sortObject(entries))).slice(0,20);if(version!==versions[pack])errors.push('Sai phiên bản gói: '+pack);
   let fd;try{fd=fs.openSync(fp,'r');const length=fs.fstatSync(fd).size;for(const [k,e] of Object.entries(entries)){if(!Number.isSafeInteger(e.offset)||!Number.isSafeInteger(e.size)||e.offset<0||e.size<=0||e.offset+e.size>length||e.size>128*1024*1024){errors.push('Sai phạm vi: '+k);continue;}
     const b=Buffer.alloc(e.size);let pos=0;while(pos<b.length){const n=fs.readSync(fd,b,pos,b.length-pos,e.offset+pos);if(!n)break;pos+=n;}checked++;if(pos!==b.length||sha(b)!==e.sha256)errors.push('Sai SHA-256: '+k);
   }}catch(e){errors.push('Không đọc được '+pack+': '+e.message);}finally{if(fd!==undefined)fs.closeSync(fd);}
 }
 console.log(`Kiểm tra ${checked}/${Object.keys(web).length} tài nguyên, ${packCount} BIN.`);
}catch(e){errors.push(e.message);}
for(const e of errors)console.error(e);console.log(errors.length?`THẤT BẠI: ${errors.length} lỗi. Không xóa hoặc sửa dữ liệu.`:'ĐẠT: Danh mục, phiên bản và SHA-256 hợp lệ.');process.exitCode=errors.length?1:0;
