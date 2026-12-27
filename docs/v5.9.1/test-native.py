from pathlib import Path
import os, re, subprocess, sys, tempfile
from PIL import Image
dev=Path(os.environ.get('ANDROID_DEV',Path.home()/'AndroidDev'))
jdk=dev/'jdk-17/bin'
sdk=dev/'sdk/platforms/android-34/android.jar'
source=Path(__file__).resolve().parents[2]/'android/java/com/cjy/gymplanner'
workspace=tempfile.TemporaryDirectory(prefix='atlas-share-java-')
tmp=Path(workspace.name)
classes=tmp/'classes'
classes.mkdir()
def javac(files,classpath):
    subprocess.run([str(jdk/'javac.exe'),'-encoding','UTF-8','-classpath',str(classpath),'-d',str(classes),*map(str,files)],check=True)
javac(source.glob('*.java'),sdk)
print('Production Android sources compiled against API 34')
# Directly exercise unmodified share exporter using Java host fakes, never touch Android storage.
mock={
'android.app.Activity':'public class Activity{public static final int RESULT_OK=-1;}',
'android.os.Bundle':'public class Bundle extends java.util.HashMap<String,Object>{public String getString(String s){return (String)get(s);}public int getInt(String s){return (Integer)get(s);}public void putInt(String s,int n){put(s,n);}public void putString(String s,String v){put(s,v);}}',
'android.net.Uri':'public class Uri {public String getScheme(){return "content";}}',
'android.util.Base64':'public class Base64{public static int NO_WRAP=2;public static byte[] decode(String s,int flags){return java.util.Base64.getDecoder().decode(s);}}',
'android.content.ClipData':'public class ClipData{public int n=1;public static ClipData newUri(Object a,String b,Object c){return new ClipData();}public static class Item{public Item(Object o){}}public void addItem(Item it){n++;}}',
'android.provider.DocumentsContract':'''import android.net.Uri;
public class DocumentsContract{
public static Uri buildDocumentUriUsingTree(Uri u,Object o){return u;}
public static Object getTreeDocumentId(Uri u){return u;}
public static Uri createDocument(Object o,Uri u,String t,String n){return new Uri();}
public static boolean deleteDocument(Object o, Uri u){return true;}}''',
'android.content.Intent':'''import android.net.Uri;public class Intent{
public static String ACTION_SEND="send",ACTION_SEND_MULTIPLE="many",ACTION_CREATE_DOCUMENT="save",ACTION_OPEN_DOCUMENT_TREE="tree",EXTRA_STREAM="stream",CATEGORY_OPENABLE="open",EXTRA_TITLE="title";
public static int FLAG_GRANT_READ_URI_PERMISSION=1;
public String action,type; public int flags;public ClipData clip;public Intent(String a){action=a;}
public void setType(String s){type=s;}public void putExtra(String k,Object v){}public void putParcelableArrayListExtra(String k,Object v){}public void addCategory(String s){}public void setClipData(ClipData c){clip=c;}
public void addFlags(int f){flags|=f;}public static Intent createChooser(Intent i,String text){return i;}public Uri getData(){return new Uri();}}''',
'com.cjy.gymplanner.Host':'''import java.io.*;import java.nio.file.*;import java.util.*;import android.content.*;import android.net.Uri;
class MainActivity{
  Intent last;volatile String result;File cache;ArrayList<ByteArrayOutputStream> streams=new ArrayList<>();
  void reportRecordShare(String t,String v){result=v;}
  void runOnUiThread(Runnable r){r.run();}
  void startActivityForResult(Intent i,int code){last=i;}
  void startActivity(Intent i){last=i;}
  MainActivity getContentResolver(){return this;}
  OutputStream openOutputStream(Uri uri,String mode){ByteArrayOutputStream s=new ByteArrayOutputStream();streams.add(s);return s;}
}
class RecordShareProvider{
 static final String PNG="image/png";static File root(MainActivity a){return a.cache;}static boolean validToken(String s){return s!=null&&s.length()==36;}
 static Uri contentUri(String token,String f){return new Uri();}
}
public class Host{
 static boolean upload(RecordShareExport exp,String token,int index,byte[] png){
  for(int start=0;start<png.length;start+=24576){
   int end=Math.min(start+24576,png.length);
   String chunk=Base64.getEncoder().encodeToString(Arrays.copyOfRange(png,start,end));
   if(!exp.append(token,index,chunk,end==png.length)) return false;
  }
  return true;
 }
 public static void main(String[] args)throws Exception{
  MainActivity host=new MainActivity();host.cache=new File(args[0]);byte[] png=Files.readAllBytes(Paths.get(args[1]));
  RecordShareExport exp=new RecordShareExport(host,null);
  String day="2026-12-25";
  assert exp.begin(day,0).isEmpty()&&exp.begin(day,25).isEmpty()&&exp.begin("bad",1).isEmpty();
  String x=exp.begin(day,1);assert !exp.append(x,0,"YWJj",true);assert !exp.open(x,true);exp.discard(x);
  for(String type:new String[]{"cancel","save","tree","send","many"}){
   int count=(type.equals("many")||type.equals("tree"))?4:1;
   host.last=null;host.result=null;host.streams.clear();
   String token=exp.begin(day,count);assert token.length()==36;assert exp.begin(day,1).isEmpty();
   assert !exp.append(token,1,"YWJj",false);assert !exp.append("other",0,"YWJj",false);assert !exp.open(token,false);
   for(int i=0;i<count;i++) assert upload(exp,token,i,png) : "production append rejected the 8-action / 27-set long PNG";
   boolean saving=!type.equals("send")&&!type.equals("many");
   assert exp.open(token,saving)&&!exp.open(token,saving);
   if(saving){
    if(type.equals("cancel")){exp.saveResult(0,null);assert host.result.equals("cancelled")&&host.streams.isEmpty();}
    else{
     assert host.last.action.equals(type);
     exp.saveResult(-1,new Intent("target"));
     for(int j=0;j<200&&host.result==null;j++)Thread.sleep(10);
     assert "saved".equals(host.result)&&host.streams.size()==count;
     for(ByteArrayOutputStream data:host.streams)assert Arrays.equals(png,data.toByteArray());
    }
   }else assert host.last.action.equals(type)&&host.last.type.equals("image/png")&&host.last.flags==1&&host.last.clip.n==count&&"opened".equals(host.result);
   System.out.println("host fake OK "+type+" "+count);
  }
  String max=exp.begin(day,1);
  assert upload(exp,max,0,Files.readAllBytes(Paths.get(args[2]))) : "8192px rejected";
  assert exp.open(max,false);
  for(int i=3;i<args.length;i++){
   String invalid=exp.begin(day,1);
   assert !upload(exp,invalid,0,Files.readAllBytes(Paths.get(args[i]))) : "invalid file accepted "+i;
   assert !exp.open(invalid,true)&&!exp.open(invalid,false);
   exp.discard(invalid);
  }
  System.out.println("PNG guards OK: 8192 accepted; overheight, wrong width, bad signature and over 4 MiB rejected");
 }
} }'''.rstrip()[:-1]}
files=[]
for k,v in mock.items():
    package,cls=k.rsplit('.',1)
    file=tmp/(cls+'.java')
    file.write_text('package '+package+';\n'+v,encoding='utf8')
    files.append(file)
exporter = Path(sys.argv[2]) if len(sys.argv) == 3 else source/'RecordShareExport.java'
javac(files+[exporter],tmp)
paths = []
for name, size, compress in [
    ('max.png', (800, 8192), 6), ('tall.png', (800, 8193), 6),
    ('wide.png', (801, 8192), 6), ('oversize.png', (800, 1900), 0),
]:
    path = tmp/name
    Image.new('RGB', size).save(path, compress_level=compress)
    paths.append(path)
bad = tmp/'bad.png'
bad.write_bytes(b'not a PNG')
subprocess.run([str(jdk/'java.exe'),'-ea','-cp',str(classes),'com.cjy.gymplanner.Host',
                str(tmp/'cache'),sys.argv[1],*map(str, paths[:3]+[bad,paths[3]])],check=True)

def constant(file, name):
    expression = re.search(r'\b'+name+r'\s*=\s*([0-9 *]+);', file).group(1)
    value = 1
    for factor in expression.split('*'):
        value *= int(factor)
    return value

web = (source.parents[4]/'share.js').read_text(encoding='utf8')
native = exporter.read_text(encoding='utf8')
assert constant(web,'RECORD_SHARE_WIDTH')*constant(web,'RECORD_SHARE_SCALE') == constant(native,'PNG_WIDTH')
for browser_name, java_name in [
    ('RECORD_SHARE_MAX_PNG_HEIGHT','MAX_PNG_HEIGHT'), ('RECORD_SHARE_MAX_PAGES','MAX_PAGES'),
    ('RECORD_SHARE_PAGE_BYTES','MAX_PAGE_BYTES'), ('RECORD_SHARE_BATCH_BYTES','MAX_BATCH_BYTES'),
]:
    assert constant(web,browser_name) == constant(native,java_name), (browser_name,java_name)
print('JS and Android dimension, page-count and byte limits match')
