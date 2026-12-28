"""Compile the production batch queue and trash gate with a synthetic media provider."""
from pathlib import Path
import tempfile,subprocess,os,sys,hashlib
jar=Path(sys.argv[1] if len(sys.argv)>1 else os.environ['JSON_JAR']).resolve()
assert hashlib.sha256(jar.read_bytes()).hexdigest()=='3ea61b2a06e31edf1c91134fe9106b0ebb16628be169f3db75bc7a2b06b45796'
src=Path(__file__).resolve().parents[2]/'android/java/com/cjy/gymplanner/HealthMediaActions.java'
code=src.read_text(encoding='utf8')
assert 'resolver.delete(' not in code and 'createDeleteRequest' not in code
def part(start,end):
 a=code.index(start)
 return code[a:code.index(end,a)]
jdk=Path(os.environ.get('ANDROID_DEV',Path.home()/'AndroidDev'))/'jdk-17/bin'
fixture=r"""
import java.io.*;
import java.util.*;
import java.util.concurrent.atomic.AtomicLong;
import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
class Gate {
 static class Build {static class VERSION {static int SDK_INT=34;}}
 static class Activity {static int RESULT_OK=-1;}
 static class IntentSender {static class SendIntentException extends Exception {}}
 static class PendingIntent {Object getIntentSender(){return this;}}
 record Uri(String name){static Uri parse(String s){return new Uri(s);}}
 static class MediaStore {
   static PendingIntent createTrashRequest(Gate g,List<Uri> items,boolean trash){
     assert trash && !items.isEmpty() && items.size()<=50;
     for (Uri uri:items) assert uri.name.startsWith("target") && !uri.name.equals(g.bad);
     g.items=items;
     return new PendingIntent();
   }
 }
 static class HealthMedia {
   static File file(Gate g,String sha){return new File(g.directory,sha);}
   static String hash(File f){return f.getName();}
   static void describe(File f,String sha,String q)throws IOException{if(!f.exists())throw new IOException();}
   static String digest(InputStream in)throws IOException{return new String(in.readAllBytes());}
   static boolean validHash(String h){return h.matches("[a-f0-9]{64}");}
   static void copy(InputStream i,OutputStream o,long size)throws IOException{i.transferTo(o);}
 }
 Gate activity=this,resolver=this,sync=this,state=this;
 int MOVE=1006,asks=0,READ=1;
 boolean picking,selectingReceipts,enabled=true,focus=true;
 String status,ack="a".repeat(64),bad="";
 Set<String> links=new HashSet<>(), remote=new HashSet<>();
 List<Uri> items;
 JSONObject report;
 File directory;
 java.util.concurrent.Executor IO=Runnable::run;
 void reportMove(String sha,String result){status=result;}
 Uri mediaUri(Uri u){return new Uri("target"+u.name);}
 InputStream openInputStream(Uri u){return new ByteArrayInputStream((u.name.equals(bad)?"changed":"source").getBytes());}
 String receiptHash(){return ack;}
 boolean photoEnabled(String k){return enabled&&k.equals("meal");}
 Set<String> originalLinks(){return links;}
 Set<String> confirmedLinks(String h){return h.equals("a".repeat(64))?remote:Set.of();}
 void runOnUiThread(Runnable r){r.run();}
 boolean isDestroyed(){return false;}
 boolean isFinishing(){return false;}
 boolean hasWindowFocus(){return focus;}
 void releasePersistableUriPermission(Uri uri,int read){}
 void emitHealthMedia(String name,String msg){report=new JSONObject(msg);}
 void startIntentSenderForResult(Object o,int code,Object n,int a,int b,int c)throws IntentSender.SendIntentException{
   assert code==MOVE; asks++;
 }
""" + part('    private volatile String moving','    private static final class DeferredMove') + part('    private File candidate(', '    void pickReceipts()') + part('    private void writePrivate(', '    private void reportPick(') + r"""
 void add(int i,int days)throws Exception{
   String sha=String.format("%064x",i);
   HealthMedia.file(this,sha).createNewFile();
   links.add("meal/m/"+sha);remote.add("meal/m/"+sha);
   writePrivate(candidate(sha),new JSONObject().put("record","meal/m").put("source",""+i)
    .put("sha256","source").put("added",System.currentTimeMillis()-days*DAY).put("epoch",epoch()).toString());
 }
 int ready(){checkArchive();return report.getInt("ready");}
 String ticket(){return report.getString("ticket");}
 boolean hint(){return report.getBoolean("hint");}
 public static void main(String[] args)throws Exception{
   Gate g=new Gate();g.directory=new File(args[0]);
   assert !g.archiveEnabled();assert g.setArchive(true);
   for(int i=0;i<9;i++)g.add(i,0);
   assert g.ready()==9&&!g.hint();
   g.add(0,7);assert g.ready()==9&&g.hint();
   g.add(0,0);g.add(9,0);assert g.ready()==10&&g.hint();
   String ticket=g.ticket();g.ack="";g.startArchive(ticket);assert g.asks==0;
   assert g.ready()==0;
   g.ack="a".repeat(64);g.remote.remove("meal/m/"+"0".repeat(64));g.remote.add("progress/m/"+"0".repeat(64));
   assert g.ready()==9;
   g.focus=false;g.startArchive(g.ticket());assert g.asks==0;
   g.focus=true;g.invalidate();g.startArchive(g.ticket());assert g.asks==0;
   g.bad="target4";assert g.ready()==9;g.startArchive(g.ticket());g.startArchive(g.ticket());
   assert g.asks==1&&g.items.size()==8;
   g.moveResult(0);assert g.status.equals("cancelled")&&g.later()>System.currentTimeMillis()+2*DAY;
   for(int i=10;i<63;i++)g.add(i,0);
   assert g.ready()==50&&!g.hint();
   g.startArchive(g.ticket());assert g.asks==2&&g.items.size()==50;g.moveResult(-1);
   assert g.status.equals("moved")&&g.ready()==11;
   g.cleanMoves("meal");assert g.candidates().isEmpty();
   g.add(7,0);g.enabled=false;g.cleanMoves();assert g.candidates().isEmpty();
   g.enabled=true;g.add(1,8);g.links.clear();g.cleanMoves();assert g.ready()==0;
   g.add(2,9);g.setArchive(false);g.setArchive(true);assert g.ready()==0;
   System.out.println("PASS batch limits, 10/7, 3-day snooze, missing receipt, record binding, navigation, changed source, duplicate tap, cancellation, completion, revoke and disable");
 }
}
"""
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'Gate.java'
 p.write_text(fixture.replace('IOException | JSONException | RuntimeException','IOException | RuntimeException'),encoding='utf8')
 subprocess.run([jdk/'javac','-encoding','UTF-8','-cp',jar,p],check=True)
 subprocess.run([jdk/'java','-ea','-cp',os.pathsep.join([tmp,str(jar)]),'Gate',tmp],check=True)
