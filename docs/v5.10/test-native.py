from pathlib import Path
import os, subprocess, tempfile, sys, hashlib
jar = Path(sys.argv[1] if len(sys.argv)>1 else os.environ['JSON_JAR']).resolve()
assert hashlib.sha256(jar.read_bytes()).hexdigest() == '3ea61b2a06e31edf1c91134fe9106b0ebb16628be169f3db75bc7a2b06b45796'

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
  public static Uri setIncludePending(Uri uri){return new Uri(-2);}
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
  public synchronized InputStream openInputStream(Uri uri) throws IOException {return new FileInputStream(rows.get(uri.id()).file);}
  public synchronized long mediaCount(){return rows.values().stream().filter(r->r.name.endsWith(".bin")).count();}
  public synchronized void corrupt() throws Exception {
    for (Row row:rows.values()) if (row.name.endsWith(".bin")) Files.writeString(row.file.toPath(),"altered");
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
    List<Row> selected=rows.values().stream().filter(r->r.id==uri.id()||uri.id()==-1&&!pending.contains(r.id)||uri.id()==-2&&pending.contains(r.id))
      .sorted(Comparator.comparing(Row::name).reversed()).toList();
    return new Cursor(){
      int index=-1;
      public boolean moveToNext(){return ++index<selected.size();}
      public boolean moveToFirst(){index=0;return !selected.isEmpty();}
      public String getString(int column){return "name".equals(cols[column])?selected.get(index).name:selected.get(index).owner;}
      public long getLong(int column){return column==3?(pending.contains(selected.get(index).id)?1:0):selected.get(index).id;}
    };
  }
  public synchronized int update(Uri uri,ContentValues values,String where,String[] args) throws IOException {
    pending.remove(uri.id()); Row row = rows.get(uri.id());
    published.add(row.name.endsWith(".bin") ? "media" : Files.readString(row.file.toPath()));return 1;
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
'com.cjy.gymplanner.HealthMedia': '''import android.content.*;import java.io.*; import java.util.*;import org.json.*;
final class HealthMedia {
  static final Object LOCK = new Object();
  static File file(Context context,String hash){return new File(context.getNoBackupFilesDir(),hash);}
  static Map<String,JSONObject> references(String s)throws JSONException,IOException{return new HashMap<>();}
  static void prune(Context c,Set<String> a,Set<String>b,Set<String>d){}
  static String migrate(Context c,String s){return s;}
  static final long MAX_STORAGE=2147483648L;
  static void copy(InputStream in,OutputStream out,long limit)throws IOException {in.transferTo(out);}
  static String withoutDeleted(String s,String before,String after,Set<String>a){return s;}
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
      if(new org.json.JSONObject(sync.statusJson()).getString("phase").equals(phase))return;
      Thread.sleep(10);
    }
    throw new AssertionError("expected phase "+phase+", got "+sync.statusJson());
  }
  static String index(TrainingSync sync, String rows) {
    return new org.json.JSONObject().put("format","form-atlas-training/2")
      .put("grants",new org.json.JSONObject(sync.healthFlagsJson())).put("health",new org.json.JSONArray(rows)).toString();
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
    ContentValues interrupted=new ContentValues();
    interrupted.put("name",".pending-123-atlas-media-"+"f".repeat(64)+".bin");
    media.insert(null,interrupted);
    String plain=index(sync,"[]");
    String rows="[{\"id\":\"w1\",\"kind\":\"weight\"}]";
    require(!sync.request(plain,false)&&!new org.json.JSONObject(sync.healthFlagsJson()).getBoolean("weight"),"default off");
    require(sync.setEnabled(true)&&sync.request(plain,false),"training-only request");
    waitFor(sync,"saved");
    require(media.mediaCount()==0,"interrupted pending write recovered before retry");
    require(sync.request(index(sync,rows),false),"unauthorized queued for validation");
    waitFor(sync,"error");
    require(media.count(true)==1&&media.published.size()==1,"unauthorized publication denied");
    require(!sync.setHealthFlag("../bad",true)&&sync.setHealthFlag("weight",true),"only known keys");
    String weight=index(sync,rows);
    for(int i=0;i<7;i++){sync.request(weight,true);waitFor(sync,"saved");}
    require(media.count(true)==7,"seven rolling lightweight snapshots");
    media.failDeletes=1;
    sync.request(weight,true);waitFor(sync,"cleanup");
    int writes=media.published.size();
    require(media.count(true)==8&&sync.request(weight,false),"duplicate retries failed cleanup");
    waitFor(sync,"saved");
    require(media.count(true)==7&&media.published.size()==writes,"duplicate does not republish");
    String paused=weight.replace("w1","stale");
    media.opened=new CountDownLatch(1);media.proceed=new CountDownLatch(1);
    require(sync.request(paused,true)&&media.opened.await(5,TimeUnit.SECONDS),"in-flight revoke");
    require(sync.setHealthFlag("weight",false)&&sync.request(plain,false),"revoke invalidates generation");
    media.proceed.countDown();
    waitFor(sync,"saved");
    require(media.count(true)==1&&media.count(false)==1&&new org.json.JSONObject(media.published.get(media.published.size()-1)).getJSONArray("health").length()==0&&
      media.published.stream().noneMatch(v->v.contains("stale")),"no stale publication");
    sync.setHealthFlag("mealPhotos",true);
    byte[] data="synthetic media".getBytes();
    String hash=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(data));
    String photo="{\"sha256\":\""+hash+"\",\"bytes\":"+data.length+"}";
    String meal="[{\"kind\":\"meal\",\"id\":\"m\",\"photos\":["+photo+","+photo+"]}]";
    String withPhoto=index(sync,meal);
    sync.request(withPhoto,true);waitFor(sync,"error");
    require(media.count(true)==1,"missing private attachment preserves prior index");
    Files.write(HealthMedia.file(context,hash).toPath(),data);
    sync.request(withPhoto,false);waitFor(sync,"saved");
    String receipt=java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(media.published.get(media.published.size()-1).getBytes()));
    require(sync.confirmedLinks(receipt).contains("meal/m/"+hash)&&!sync.confirmedLinks("bad").contains("meal/m/"+hash)&&!sync.confirmedLinks(receipt).contains("progress/m/"+hash),"receipt must bind index and media");
    require(media.mediaCount()==1&&media.published.get(media.published.size()-2).equals("media"),"shared file published first");
    sync.request(withPhoto,true);waitFor(sync,"saved");
    require(!sync.confirmedLinks(receipt).contains("meal/m/"+hash),"an old receipt cannot acknowledge identical republished data");
    require(java.util.Collections.frequency(media.published,"media")==1,"incremental export");
    media.corrupt();sync.request(withPhoto,false);waitFor(sync,"saved");
    require(media.mediaCount()==1&&java.util.Collections.frequency(media.published,"media")==2,"corrupted replica repaired");
    sync.request(index(sync,"[]"),false);waitFor(sync,"saved");
    require(media.mediaCount()==0&&!sync.confirmedLinks(receipt).contains("meal/m/"+hash)&&media.count(true)==2,"deletion forgets links and stale receipts");
    sync.request(withPhoto,false);waitFor(sync,"saved");
    media.failDeletes=1;
    require(sync.setEnabled(false),"master off schedules purge");
    waitFor(sync,"cleanup");
    require(new File(root,"health-sync-purge").isFile()&&media.count(true)==1&&media.mediaCount()==0,"failure persists retry");
    require(sync.retryHealthCleanup(),"retry works with master off");
    waitFor(sync,"");
    require(media.count(true)==0&&media.count(false)==1&&!new File(root,"health-sync-purge").exists(),
      "master-off retry preserves unrelated files");
    sync.setEnabled(true);
    String session=new org.json.JSONObject(index(sync,"[]")).put("logs", new org.json.JSONArray("[{durationMin:33}]")).toString();
    sync.request(session,true);waitFor(sync,"saved");
    sync.request(index(sync,"[]"),false);waitFor(sync,"saved");
    require(media.count(true)==1,"training deletion removes obsolete snapshots");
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
    local=source/'LocalState.java'
    data=work/'data'
    data.mkdir()
    subprocess.run([str(jdk/'javac.exe'),'-encoding','UTF-8','-cp',str(jar),'-d',str(work),*files,
                    str(local),str(source/'TrainingSync.java')],check=True)
    subprocess.run([str(jdk/'java.exe'),'-cp',os.pathsep.join((str(work),str(jar))),'com.cjy.gymplanner.Host',str(data)],timeout=20,check=True)
