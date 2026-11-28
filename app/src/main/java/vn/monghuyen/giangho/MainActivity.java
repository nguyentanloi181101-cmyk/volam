package vn.monghuyen.giangho;
import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.webkit.*;
import android.net.Uri;
import android.content.res.AssetFileDescriptor;
import android.view.WindowManager;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.regex.*;

public final class MainActivity extends Activity {
 private static final String HOST="appassets.androidplatform.net";
 private static final String HOME="https://"+HOST+"/index.html";
 private JSONObject index; private WebView web; private HotUpdate updates; private boolean healthScheduled=false;
 @Override public void onCreate(Bundle b){super.onCreate(b);
  updates=new HotUpdate(this);
  try{loadIndex();}catch(Exception e){updates.rollback();try{loadIndex();}catch(Exception bad){throw new IllegalStateException("Missing BIN index",bad);}}
  web=new WebView(this);setContentView(web);web.setOnApplyWindowInsetsListener((v,insets)->{v.setPadding(insets.getSystemWindowInsetLeft(),insets.getSystemWindowInsetTop(),insets.getSystemWindowInsetRight(),insets.getSystemWindowInsetBottom());return insets.consumeSystemWindowInsets();});getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
  WebSettings s=web.getSettings();s.setCacheMode(WebSettings.LOAD_NO_CACHE);s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setMediaPlaybackRequiresUserGesture(true);
  web.setWebViewClient(new WebViewClient(){
   @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){return intercept(req);}
   @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){Uri u=req.getUrl();return !"https".equals(u.getScheme())||!HOST.equals(u.getHost());}
   @Override public void onPageFinished(WebView v,String url){if(HOME.equals(url)&&!healthScheduled){healthScheduled=true;v.postDelayed(()->checkHealth(0),1500);}}
  });web.loadUrl(HOME);web.postDelayed(()->{if(!healthScheduled&&!isDestroyed()&&!isFinishing()){healthScheduled=true;checkHealth(0);}},15000);
 }
 private void loadIndex()throws Exception{try(InputStream in=updates.open("asset-bin/native-index.json")){ByteArrayOutputStream o=new ByteArrayOutputStream();byte[] buf=new byte[8192];int n;while((n=in.read(buf))!=-1){if(o.size()+n>16*1024*1024)throw new IOException("Index too large");o.write(buf,0,n);}index=new JSONObject(o.toString("UTF-8"));}}
 private void checkHealth(int attempt){if(isDestroyed()||isFinishing())return;if(!updates.trial()){updates.check();return;}web.evaluateJavascript("Boolean(document.getElementById('screen-home') && window.HERO_DATA && window.GP && window.HBNPerf && typeof window.mhChallengeUI === 'function')",result->{if(isDestroyed()||isFinishing())return;if("true".equals(result)){updates.markGood();updates.check();}else if(attempt<7)web.postDelayed(()->checkHealth(attempt+1),1500);else{updates.rollback();recreate();}});}
 private static String mime(String p){String q=p.toLowerCase(Locale.ROOT);if(q.endsWith(".html"))return "text/html";if(q.endsWith(".js"))return "application/javascript";if(q.endsWith(".css"))return "text/css";if(q.endsWith(".json"))return "application/json";if(q.endsWith(".webp"))return "image/webp";if(q.endsWith(".png"))return "image/png";if(q.endsWith(".jpg")||q.endsWith(".jpeg"))return "image/jpeg";if(q.endsWith(".mp3"))return "audio/mpeg";if(q.endsWith(".ogg"))return "audio/ogg";if(q.endsWith(".wav"))return "audio/wav";if(q.endsWith(".gif"))return "image/gif";if(q.endsWith(".svg"))return "image/svg+xml";if(q.endsWith(".woff2"))return "font/woff2";if(q.endsWith(".woff"))return "font/woff";if(q.endsWith(".ttf"))return "font/ttf";return "application/octet-stream";}
 private WebResourceResponse error(int code,String reason,Map<String,String> h){return new WebResourceResponse("text/plain","UTF-8",code,reason,h,new ByteArrayInputStream(new byte[0]));}
 private WebResourceResponse intercept(WebResourceRequest req){Uri u=req.getUrl();if(!"https".equals(u.getScheme())||!HOST.equals(u.getHost()))return null;
  String method=req.getMethod();if(!method.equals("GET")&&!method.equals("HEAD"))return error(405,"Method Not Allowed",Collections.emptyMap());
  String p=u.getPath();if(p==null||p.equals("/"))p="/index.html";p=p.substring(1);if(p.startsWith("/")||p.contains("\\")||Arrays.asList(p.split("/")).contains("..")||Arrays.asList(p.split("/")).contains("."))return error(403,"Forbidden",Collections.emptyMap());
  JSONObject e=index.optJSONObject(p);try{
   if(e==null){if(p.endsWith(".bin")||p.equals("asset-bin/native-index.json")||p.equals("admin.html")||p.equals("hot-update-config.json"))return error(404,"Not Found",Collections.emptyMap());InputStream in=updates.open(p);if(method.equals("HEAD")){in.close();in=new ByteArrayInputStream(new byte[0]);}String m=mime(p);return new WebResourceResponse(m,(m.startsWith("text/")||m.contains("json")||m.contains("javascript"))?"UTF-8":null,200,"OK",Collections.singletonMap("Cache-Control","no-store"),in);}
   long offset=e.getLong("offset"), size=e.getLong("size"), start=0,end=size-1;String m=e.getString("mime"), range=null;int status=200;
   for(Map.Entry<String,String> h:req.getRequestHeaders().entrySet())if(h.getKey().equalsIgnoreCase("Range"))range=h.getValue();
   Map<String,String> h=new HashMap<>();h.put("Accept-Ranges","bytes");h.put("Cache-Control","no-store");h.put("X-Hero-Binary","HBN1-native");
   if(range!=null){Matcher a=Pattern.compile("^bytes=(\\d*)-(\\d*)$").matcher(range);try{if(!a.matches()||(a.group(1).isEmpty()&&a.group(2).isEmpty()))throw new IllegalArgumentException();if(a.group(1).isEmpty())start=Math.max(0,size-Long.parseLong(a.group(2)));else{start=Long.parseLong(a.group(1));if(!a.group(2).isEmpty())end=Math.min(end,Long.parseLong(a.group(2)));}if(start<0||start>end||start>=size)throw new IllegalArgumentException();}catch(RuntimeException bad){h.put("Content-Range","bytes */"+size);return error(416,"Range Not Satisfiable",h);}status=206;h.put("Content-Range","bytes "+start+"-"+end+"/"+size);}
   long len=size==0?0:end-start+1;h.put("Content-Length",Long.toString(len));InputStream in=new ByteArrayInputStream(new byte[0]);
   if(!method.equals("HEAD")&&len>0){String pack=e.getString("pack");if(!pack.matches("(heros|asset-bin)/[A-Za-z0-9_./-]+\\.bin")||Arrays.asList(pack.split("/")).contains(".."))throw new IOException("Bad pack path");File file=updates.file(pack);AssetFileDescriptor fd=file==null?getAssets().openFd(pack):null;long packLength=file==null?fd.getLength():file.length();if(offset<0||size<0||offset>packLength-size){if(fd!=null)fd.close();throw new IOException("Bad pack bounds");}FileInputStream stream=file==null?fd.createInputStream():new FileInputStream(file);try{long skip=offset+start;while(skip>0){long n=stream.skip(skip);if(n<=0){if(stream.read()==-1)throw new EOFException();n=1;}skip-=n;}in=new Bounded(stream,fd,len);}catch(Exception err){stream.close();if(fd!=null)fd.close();throw err;}}
   return new WebResourceResponse(m,(m.contains("json")||m.contains("javascript"))?"UTF-8":null,status,status==206?"Partial Content":"OK",h,in);
  }catch(Exception bad){return error(404,"Not Found",Collections.emptyMap());}
 }
 private static final class Bounded extends FilterInputStream {private long left;private final AssetFileDescriptor fd;Bounded(InputStream i,AssetFileDescriptor f,long n){super(i);fd=f;left=n;}@Override public int read()throws IOException{if(left<=0)return -1;int x=super.read();if(x!=-1)left--;return x;}@Override public int read(byte[] b,int off,int len)throws IOException{if(len==0)return 0;if(left<=0)return -1;int n=super.read(b,off,(int)Math.min(left,len));if(n>0)left-=n;return n;}@Override public long skip(long n)throws IOException{long k=super.skip(Math.min(n,left));left-=k;return k;}@Override public int available()throws IOException{return (int)Math.min(left,super.available());}@Override public void close()throws IOException{try{super.close();}finally{if(fd!=null)fd.close();}}}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else if(updates.hasOverlay())new AlertDialog.Builder(this).setTitle("Thoát game?").setNegativeButton("Ở lại",null).setNeutralButton("Khôi phục APK gốc",(d,w)->{updates.rollback();recreate();}).setPositiveButton("Thoát",(d,w)->finish()).show();else super.onBackPressed();}
 @Override protected void onPause(){super.onPause();web.onPause();}
 @Override protected void onResume(){super.onResume();web.onResume();}
 @Override protected void onDestroy(){web.destroy();super.onDestroy();}
}
