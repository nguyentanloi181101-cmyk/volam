package vn.monghuyen.giangho;

import android.app.*;
import android.content.*;
import android.util.Base64;
import android.webkit.WebView;
import org.json.*;
import java.io.*;
import java.net.*;
import java.security.*;
import java.security.spec.X509EncodedKeySpec;
import java.util.*;
import java.util.zip.*;
import javax.net.ssl.HttpsURLConnection;

/** Signed cumulative asset overlay. No executable APK/dex installation. */
final class HotUpdate {
 private static final long LIMIT=750L*1024*1024;
 private final MainActivity activity; private final SharedPreferences prefs;
 private final File root; private JSONObject config; private File overlay;
 private int active=0; private boolean trial=false, busy=false;
 HotUpdate(MainActivity a){activity=a;root=new File(a.getFilesDir(),"signed-web-updates");
  try(InputStream in=a.getAssets().open("hot-update-config.json")){config=new JSONObject(new String(read(in,65536),"UTF-8"));}
  catch(Exception ignored){config=null;}
  if(config!=null&&!config.optString("base").matches("[0-9a-f]{64}"))config=null;
  String base=config==null?"disabled":config.optString("base","disabled");
  prefs=a.getSharedPreferences("web-update-"+base,Context.MODE_PRIVATE);
  if(config==null)return;
  // Unconfirmed trial from a previous process is rolled back automatically.
  if(prefs.getBoolean("trial",false)) {prefs.edit().putInt("active",prefs.getInt("previous",0)).putBoolean("trial",false).remove("pending").commit();}
  int pending=prefs.getInt("pending",0);
  if(pending>0&&new File(root,base+"-"+pending).isDirectory()){
   int previous=prefs.getInt("active",0);
   if(prefs.edit().putInt("previous",previous).putInt("active",pending).putBoolean("trial",true).remove("pending").commit())trial=true;
  }
  active=prefs.getInt("active",0); select();
 }
 private void select(){overlay=active>0&&config!=null?new File(root,config.optString("base")+"-"+active):null;if(overlay!=null&&!overlay.isDirectory()){active=0;overlay=null;}}
 File file(String p){if(overlay==null)return null;File f=new File(overlay,p);return f.isFile()?f:null;}
 InputStream open(String p)throws IOException{File f=file(p);return f==null?activity.getAssets().open(p):new FileInputStream(f);}
 boolean trial(){return trial;}
 void markGood(){if(trial&&prefs.edit().putBoolean("trial",false).commit())trial=false;}
 void rollback(){if(config==null)return;active=trial?prefs.getInt("previous",0):0;trial=false;prefs.edit().putInt("active",active).putBoolean("trial",false).remove("pending").commit();select();}
 boolean hasOverlay(){return active>0&&!busy;}
 private static byte[] read(InputStream in,int max)throws IOException{ByteArrayOutputStream o=new ByteArrayOutputStream();byte[] b=new byte[8192];int n;while((n=in.read(b))!=-1){if(o.size()+n>max)throw new IOException("Response too large");o.write(b,0,n);}return o.toByteArray();}
 private static String hex(byte[] b){StringBuilder s=new StringBuilder();for(byte x:b)s.append(String.format(Locale.ROOT,"%02x",x&255));return s.toString();}
 private static MessageDigest sha()throws Exception{return MessageDigest.getInstance("SHA-256");}
 private static HttpsURLConnection connect(URL url)throws IOException{if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null)throw new IOException("HTTPS required");HttpsURLConnection c=(HttpsURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(20000);c.setUseCaches(false);c.setRequestProperty("Cache-Control","no-cache");if(c.getResponseCode()!=200){c.disconnect();throw new IOException("HTTP update unavailable");}return c;}
 private JSONObject manifest()throws Exception{
  URL url=new URL(config.getString("url"));HttpsURLConnection c=connect(url);JSONObject envelope;
  try(InputStream in=c.getInputStream()){envelope=new JSONObject(new String(read(in,2*1024*1024),"UTF-8"));}finally{c.disconnect();}
  byte[] payload=Base64.decode(envelope.getString("payload"),Base64.DEFAULT);
  PublicKey key=KeyFactory.getInstance("RSA").generatePublic(new X509EncodedKeySpec(Base64.decode(config.getString("publicKey"),Base64.DEFAULT)));
  Signature sig=Signature.getInstance("SHA256withRSA");sig.initVerify(key);sig.update(payload);
  if(!sig.verify(Base64.decode(envelope.getString("signature"),Base64.DEFAULT)))throw new SecurityException("Invalid update signature");
  JSONObject m=new JSONObject(new String(payload,"UTF-8"));int v=m.getInt("version");
  if(!config.getString("base").equals(m.getString("base"))||v<=0||!m.getString("name").equals("update-"+v+".zip")||m.getLong("size")<=0||m.getLong("size")>LIMIT)throw new SecurityException("Invalid update target");
  return m;
 }
 private static final Set<String> TOP=new HashSet<>(Arrays.asList("index.html","game.js","game.css","demo.js","hero-perf.js","cong-phap-data.js","hero-binary.js","hero-binary-sw.js","extra-assets-sw.js","binary-manifest.json"));
 private static boolean allowed(String p){if(TOP.contains(p))return true;if(!p.matches("(heros|asset-bin|giao-dien|giang-ho)/[A-Za-z0-9_. /-]+"))return false;for(String x:p.split("/",-1))if(x.isEmpty()||x.equals(".")||x.equals(".."))return false;return p.toLowerCase(Locale.ROOT).matches(".*\\.(bin|json|js|webp|png|jpg|jpeg|mp3|ogg|wav|gif|svg|css|woff|woff2|ttf)$");}
 private static void delete(File f){if(f.isDirectory()){File[] children=f.listFiles();if(children!=null)for(File x:children)delete(x);}f.delete();}
 private void install(JSONObject m)throws Exception{
  int v=m.getInt("version");String base=config.getString("base");File stage=new File(root,base+"-"+v+".tmp"), target=new File(root,base+"-"+v), zip=new File(root,base+"-"+v+".zip.tmp");
  if(!root.isDirectory()&&!root.mkdirs())throw new IOException("Storage unavailable");
  JSONObject files=m.getJSONObject("files");long expanded=0;Iterator<String> keys=files.keys();while(keys.hasNext()){String p=keys.next();JSONObject e=files.getJSONObject(p);long n=e.getLong("size");if(!allowed(p)||n<0||n>LIMIT||expanded>LIMIT-n||!e.getString("sha256").matches("[0-9a-f]{64}"))throw new SecurityException("Invalid file manifest");expanded+=n;}
  long size=m.getLong("size");if(root.getUsableSpace()<size+expanded+32*1024*1024)throw new IOException("Not enough storage");
  delete(stage);delete(zip);if(!stage.mkdirs())throw new IOException("Cannot stage update");
  try{
   URL url=new URL(new URL(config.getString("url")),m.getString("name"));HttpsURLConnection c=connect(url);MessageDigest h=sha();long total=0;byte[] b=new byte[65536];int n;
   try(InputStream in=c.getInputStream();FileOutputStream out=new FileOutputStream(zip)){while((n=in.read(b))!=-1){total+=n;if(total>size)throw new IOException("Update larger than manifest");out.write(b,0,n);h.update(b,0,n);}out.getFD().sync();}finally{c.disconnect();}
   if(total!=size||!hex(h.digest()).equals(m.getString("sha256")))throw new SecurityException("Update hash mismatch");
   Set<String> seen=new HashSet<>();try(ZipInputStream in=new ZipInputStream(new FileInputStream(zip))){ZipEntry e;while((e=in.getNextEntry())!=null){String p=e.getName();if(e.isDirectory()||!allowed(p)||!files.has(p)||!seen.add(p))throw new SecurityException("Unexpected ZIP entry");File dest=new File(stage,p);if(!dest.getCanonicalPath().startsWith(stage.getCanonicalPath()+File.separator))throw new SecurityException("Invalid path");File parent=dest.getParentFile();if(!parent.isDirectory()&&!parent.mkdirs())throw new IOException("Cannot create directory");JSONObject expected=files.getJSONObject(p);long len=expected.getLong("size"), got=0;MessageDigest hash=sha();try(FileOutputStream out=new FileOutputStream(dest)){while((n=in.read(b))!=-1){got+=n;if(got>len)throw new IOException("Entry too large");out.write(b,0,n);hash.update(b,0,n);}out.getFD().sync();}if(got!=len||!hex(hash.digest()).equals(expected.getString("sha256")))throw new SecurityException("Entry hash mismatch");in.closeEntry();}}
   if(seen.size()!=files.length())throw new SecurityException("Missing ZIP files");
   if(target.exists())delete(target);if(!stage.renameTo(target))throw new IOException("Cannot activate staged files");
   if(!prefs.edit().putInt("pending",v).putInt("highest",v).commit())throw new IOException("Cannot save update state");
   // Keep currently active and previous versions; older unused overlays are removed.
   File[] dirs=root.listFiles();if(dirs!=null)for(File d:dirs)if(d.isDirectory()&&d.getName().startsWith(base+"-")&&!d.equals(target)&&!d.equals(overlay)&&!d.getName().equals(base+"-"+prefs.getInt("previous",0)))delete(d);
  }finally{delete(stage);delete(zip);}
 }
 void check(){if(config==null||busy||trial||prefs.getInt("pending",0)>0)return;busy=true;
  new Thread(()->{try{JSONObject m=manifest();int v=m.getInt("version");if(v<=Math.max(active,prefs.getInt("highest",0))){activity.runOnUiThread(()->busy=false);return;}activity.runOnUiThread(()->{if(activity.isFinishing()||activity.isDestroyed()){busy=false;return;}new AlertDialog.Builder(activity).setTitle("Có bản cập nhật mới").setMessage("Phiên bản tài nguyên "+v+" — "+String.format(Locale.ROOT,"%.1f MB",m.optLong("size")/1048576.0)+". Cập nhật khi bạn đã lưu và thoát trận đấu.").setNegativeButton("Để sau",(d,w)->busy=false).setOnCancelListener(d->busy=false).setPositiveButton("Tải cập nhật",(d,w)->download(m)).show();});}catch(Exception e){activity.runOnUiThread(()->busy=false);}},"update-check").start();
 }
 private void download(JSONObject m){ProgressDialog p=new ProgressDialog(activity);p.setMessage("Đang tải và xác minh bản cập nhật…");p.setCancelable(false);p.show();new Thread(()->{try{install(m);activity.runOnUiThread(()->{if(activity.isFinishing()||activity.isDestroyed())return;p.dismiss();busy=false;new AlertDialog.Builder(activity).setTitle("Cập nhật đã sẵn sàng").setMessage("Thoát và mở lại game để áp dụng. Hãy lưu tiến trình trước khi thoát.").setPositiveButton("OK",null).show();});}catch(Exception e){activity.runOnUiThread(()->{if(activity.isFinishing()||activity.isDestroyed())return;p.dismiss();busy=false;new AlertDialog.Builder(activity).setTitle("Cập nhật thất bại").setMessage("Bản hiện tại vẫn được giữ nguyên. Hãy kiểm tra kết nối, dung lượng và gói cập nhật.").setPositiveButton("OK",null).show();});}},"update-download").start();}
}
