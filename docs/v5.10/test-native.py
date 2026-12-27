from pathlib import Path
import os, subprocess, tempfile

source = Path(__file__).resolve().parents[2] / 'android/java/com/cjy/gymplanner'
jdk = Path(os.environ.get('ANDROID_DEV',Path.home()/'AndroidDev')) / 'jdk-17/bin'
stubs = {
'android.os.Build': 'public class Build {public static class VERSION {public static final int SDK_INT=34;}}',
'android.net.Uri': 'public record Uri(long id){}',
'android.os.ParcelFileDescriptor': '''import java.io.*;
public record ParcelFileDescriptor(File file) {
  public static class AutoCloseOutputStream extends FileOutputStream {
    public AutoCloseOutputStream(ParcelFileDescriptor descriptor) throws IOException {super(descriptor.file());}
  }
}''',
'android.provider.MediaStore': '''import android.net.Uri;
public class MediaStore {
  public static class Downloads {public static final Uri EXTERNAL_CONTENT_URI=new Uri(-1);}
  public static class MediaColumns {
    public static final String _ID="id",DISPLAY_NAME="name",OWNER_PACKAGE_NAME="owner",RELATIVE_PATH="dir",MIME_TYPE="mime",IS_PENDING="pending";
  }
}''',
'android.content.ContentUris': 'import android.net.Uri; public class ContentUris {public static Uri withAppendedId(Uri uri,long id){return new Uri(id);}}',
'android.content.ContentValues': 'public class ContentValues extends java.util.HashMap<String,Object>{}',
'android.database.Cursor': '''public interface Cursor extends AutoCloseable {
  boolean moveToNext(); boolean moveToFirst(); String getString(int column); long getLong(int column); default void close(){}
}''',
'android.content.SharedPreferences': '''import java.util.*;
public class SharedPreferences {
  final Map<String,String> map=new java.util.concurrent.ConcurrentHashMap<>();
  public String getString(String k,String v){return map.getOrDefault(k,v);}
  public boolean contains(String k){return map.containsKey(k);}
  public Editor edit(){return new Editor();}
  public class Editor {
    public Editor putString(String k,String v){map.put(k,v);return this;}
    public Editor remove(String k){map.remove(k);return this;}
    public void apply(){}
  }
}''',
'android.content.Context': '''import java.io.File;
public class Context {
  public static final int MODE_PRIVATE=0;
  final SharedPreferences prefs=new SharedPreferences();
  final File root;
  public final ContentResolver resolver;
  public Context(File root){this.root=root;this.resolver=new ContentResolver(root);}
  public Context getApplicationContext(){return this;}
  public File getNoBackupFilesDir(){return root;}
  public String getPackageName(){return "atlas.synthetic";}
  public SharedPreferences getSharedPreferences(String k,int mode){return prefs;}
  public ContentResolver getContentResolver(){return resolver;}
}''',
'android.content.ContentResolver': '''import java.io.*; import java.util.*; import java.nio.file.*; import java.util.concurrent.*;
import android.net.Uri; import android.database.Cursor; import android.os.ParcelFileDescriptor;
public class ContentResolver {
  record Row(long id,String name,String owner,File file) {}
  final Map<Long,Row> rows=new HashMap<>();
  final Set<Long> pending=new HashSet<>();
  public final List<String> published=Collections.synchronizedList(new ArrayList<>());
  final File dir;
  long next=1;
  public volatile int failDeletes;
  public CountDownLatch opened=new CountDownLatch(0), proceed=new CountDownLatch(0);
  public ContentResolver(File dir){this.dir=dir;}
  public synchronized void foreign() throws IOException {
    Row row=new Row(next++,"健身计划自动备份_20000101_000000.json","independent.app",File.createTempFile("foreign",".json",dir));
    rows.put(row.id,row);
  }
  public synchronized long count(boolean owned){
    return rows.values().stream().filter(r->!pending.contains(r.id)&&(r.owner.equals("atlas.synthetic")==owned)).count();
  }
  public synchronized Uri insert(Uri coll,ContentValues values) throws IOException {
    Row row=new Row(next++,String.valueOf(values.get("name")),"atlas.synthetic",File.createTempFile("fixture",".json",dir));
    rows.put(row.id,row);pending.add(row.id);return new Uri(row.id);
  }
  public ParcelFileDescriptor openFileDescriptor(Uri uri,String mode) throws Exception {
    opened.countDown();
    if(!proceed.await(5,TimeUnit.SECONDS)) throw new IOException("fixture timeout");
    synchronized(this){return new ParcelFileDescriptor(rows.get(uri.id()).file);}
  }
  public synchronized Cursor query(Uri uri,String[] cols,String clause,String[] args,String order){
    List<Row> selected=rows.values().stream().filter(r->r.id==uri.id()||uri.id()<0&&!pending.contains(r.id))
      .sorted(Comparator.comparing(Row::name).reversed()).toList();
    return new Cursor(){
      int index=-1;
      public boolean moveToNext(){return ++index<selected.size();}
      public boolean moveToFirst(){index=0;return !selected.isEmpty();}
      public String getString(int column){return "name".equals(cols[column])?selected.get(index).name:selected.get(index).owner;}
      public long getLong(int column){return selected.get(index).id;}
    };
  }
  public synchronized int update(Uri uri,ContentValues values,String where,String[] args) throws IOException {
    pending.remove(uri.id());published.add(Files.readString(rows.get(uri.id()).file.toPath()));return 1;
  }
  public synchronized int delete(Uri uri,String where,String[] args){
    if(failDeletes>0){failDeletes--;throw new SecurityException("synthetic cleanup failure");}
    Row row=rows.remove(uri.id());pending.remove(uri.id());
    return row!=null&&row.file.delete()?1:0;
  }
}''',
'android.util.Base64': '''public class Base64 {
  public static final int NO_WRAP=2;
  public static String encodeToString(byte[] bytes,int flags){return java.util.Base64.getEncoder().encodeToString(bytes);}
}''',
'org.json.JSONException': 'public class JSONException extends Exception{}',
'org.json.JSONArray': '''public class JSONArray extends java.util.ArrayList<JSONObject> {
  public int length(){return size();}
  public JSONObject getJSONObject(int i){return get(i);}
}''',
'org.json.JSONObject': r'''import java.util.*;
public class JSONObject {
  final Map<String,Object> map=new HashMap<>();
  public JSONObject(){}
  public JSONObject(String fixture) throws JSONException {
    // This stand-in only decodes the controlled health fixtures used by this test.
    if(fixture.contains("\"health\":[")){
      JSONArray rows=new JSONArray();
      if(fixture.contains("\"kind\":\"weight\"")) rows.add(new JSONObject().put("kind","weight"));
      put("health",rows);
    }
  }
  public JSONObject put(String k,Object v) throws JSONException{map.put(k,v);return this;}
  public boolean optBoolean(String k){return Boolean.TRUE.equals(map.get(k));}
  public boolean has(String k){return map.containsKey(k);}
  public JSONObject getJSONObject(String k){return (JSONObject)map.get(k);}
  public JSONArray getJSONArray(String k){return (JSONArray)map.get(k);}
  public String getString(String k){return (String)map.get(k);}
  public String toString(){return map.toString();}
}''',
'com.cjy.gymplanner.Host': r'''import android.content.*;
import java.io.*;import java.nio.file.*;import java.util.concurrent.*;
public class Host {
  static void require(boolean ok,String message){
    if(!ok)throw new AssertionError(message);
    System.out.println("PASS "+message);
  }
  static void waitFor(TrainingSync sync,String phase) throws Exception{
    for(int i=0;i<300;i++){
      if(sync.statusJson().matches(".*phase="+phase+"[,}].*"))return;
      Thread.sleep(10);
    }
    throw new AssertionError("expected phase "+phase+", got "+sync.statusJson());
  }
  public static void main(String[] argv) throws Exception {
    Thread.setDefaultUncaughtExceptionHandler((thread,error)->{error.printStackTrace();System.exit(1);});
    File root=new File(argv[0]);
    Context context=new Context(root);
    SharedPreferences prefs=context.getSharedPreferences("fixture",0);
    prefs.edit().putString("state","legacy state with draft").putString("stateBeforeRestore","legacy restore");
    LocalState local=new LocalState(context,prefs);
    require(local.load().equals("legacy state with draft")&&local.restorePoint().equals("legacy restore"),"legacy state and restore point");
    String large="{\"fixture\":\""+"x".repeat(2*1024*1024)+"\"}";
    require(local.replace(large,local.load())&&local.load().equals(large)&&!prefs.contains("state")&&
      local.restorePoint().equals("legacy state with draft"),"multi-MiB write, reload, migration and undo point");
    require(!local.save("x".repeat(LocalState.MAX_BYTES+1))&&local.load().equals(large),"oversized write preserves prior state");
    Path pending=root.toPath().resolve("state.json.pending");
    Files.createDirectory(pending);
    Files.writeString(pending.resolve("blocked"),"synthetic");
    require(!local.save("failed write")&&local.load().equals(large),"failed write preserves prior state");

    TrainingSync sync=TrainingSync.get(context);
    ContentResolver media=context.resolver;
    media.foreign();
    String plain="{\"logs\":[]}", weight="{\"health\":[{\"kind\":\"weight\"}]}";
    require(!sync.request(plain,false)&&sync.healthFlagsJson().contains("weight=false"),"master and health category default off");
    require(sync.setEnabled(true)&&sync.request(plain,false),"training-only request");
    waitFor(sync,"saved");
    require(sync.request(weight,false),"unauthorized input queued for worker validation");
    waitFor(sync,"error");
    require(media.count(true)==1&&media.published.size()==1,"worker rejects unauthorized photo/health publication");
    require(!sync.setHealthFlag("../bad",true)&&sync.setHealthFlag("weight",true),"opt-in accepts known keys only");
    media.failDeletes=1;
    require(sync.request(weight,false),"authorized health write");
    waitFor(sync,"cleanup");
    int writes=media.published.size();
    require(media.count(true)==2&&sync.request(weight,false),"duplicate digest reattempts failed older snapshot deletion");
    waitFor(sync,"saved");
    require(media.count(true)==1&&media.published.size()==writes,"duplicate cleanup keeps only latest snapshot");

    String paused="{\"marker\":\"stale\",\"health\":[{\"kind\":\"weight\"}]}";
    media.opened=new CountDownLatch(1);media.proceed=new CountDownLatch(1);
    require(sync.request(paused,true)&&media.opened.await(5,TimeUnit.SECONDS),"paused publication exercises in-flight revoke");
    require(sync.setHealthFlag("weight",false)&&sync.request(plain,false),"revoke invalidates old generation and queues current snapshot");
    media.proceed.countDown();
    waitFor(sync,"saved");
    require(media.count(true)==1&&media.count(false)==1&&media.published.get(media.published.size()-1).equals(plain)&&
      media.published.stream().noneMatch(v->v.contains("stale")),"revocation purges historical copies and never publishes stale write");

    require(sync.setHealthFlag("weight",true)&&sync.request(weight,true),"explicit re-enable");
    waitFor(sync,"saved");
    media.failDeletes=1;
    require(sync.setEnabled(false),"master off queues health cleanup");
    waitFor(sync,"cleanup");
    require(new File(root,"health-sync-purge").isFile()&&media.count(true)==1,"master-off failure persists a retry marker");
    require(sync.retryHealthCleanup(),"retry works with master off");
    waitFor(sync,"");
    require(media.count(true)==0&&media.count(false)==1&&!new File(root,"health-sync-purge").exists(),
      "master-off retry removes owned snapshot and retains unrelated files");
    System.exit(0);
  }
}'''
}
with tempfile.TemporaryDirectory(prefix='atlas-native-fixture-') as folder:
    work=Path(folder)
    files=[]
    for symbol, body in stubs.items():
        package, name = symbol.rsplit('.', 1)
        path = work / (name + '.java')
        path.write_text(f'package {package};\n{body}', encoding='utf-8')
        files.append(str(path))
    data=work/'data'
    data.mkdir()
    subprocess.run([str(jdk/'javac.exe'),'-encoding','UTF-8','-d',str(work),*files,
                    str(source/'LocalState.java'),str(source/'TrainingSync.java')],check=True)
    subprocess.run([str(jdk/'java.exe'),'-cp',str(work),'com.cjy.gymplanner.Host',str(data)],timeout=20,check=True)
