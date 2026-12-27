"""Exercise the real pre-trash gate with a fake system confirmation and no device access."""
from pathlib import Path
import tempfile,subprocess,os
src=Path(__file__).resolve().parents[2]/'android/java/com/cjy/gymplanner/HealthMediaActions.java'
code=src.read_text(encoding='utf8')
assert 'resolver.delete(' not in code
methods=code[code.index('    void move(String sha)'):code.index('    void pickReceipts()')]
jdk=Path(os.environ.get('ANDROID_DEV',Path.home()/'AndroidDev'))/'jdk-17/bin'
fixture=r"""
import java.io.*;
import java.util.*;
class Gate {
 static class Build {static class VERSION {static int SDK_INT=34;}}
 static class Activity {static int RESULT_OK=-1;}
 static class IntentSender {static class SendIntentException extends Exception {}}
 static class PendingIntent {Object getIntentSender(){return this;}}
 static class JSONObject {
   JSONObject(String s) throws JSONException {}
   String getString(String k){return k.equals("sha256")?"source":"selected";}
 }
 static class JSONException extends Exception {}
 record Uri(String name){static Uri parse(String s){return new Uri(s);}}
 static class MediaStore {
   static PendingIntent createTrashRequest(Gate g,List<Uri> items,boolean trash){
     assert trash && items.equals(List.of(new Uri("target")));
     assert g.authorized && g.saved;
     return new PendingIntent();
   }
 }
 static class HealthMedia {
   static File file(Gate g,String sha){return new File(g.local);}
   static String hash(File f){return f.getName();}
   static void describe(File f,String sha,String q)throws IOException{if(!decodable)throw new IOException();}
   static String digest(InputStream in)throws IOException{return new String(in.readAllBytes());}
   static boolean validHash(String h){return h.length()==64;}
 }
 static boolean decodable=true;
 Gate activity=this,resolver=this,sync=this;
 int MOVE=1006,asks=0;
 boolean saved=true,authorized=false,picking,selectingReceipts;
 String local="photo",source="source",target="source",moving,status,receipt="";
 java.util.concurrent.Executor IO=Runnable::run;
 boolean pending(String sha){return saved;}
 String candidate(String sha){return "choice";}
 String readSmall(String name){return name;}
 void clearCandidate(String sha){saved=false;}
 void reportMove(String sha,String result){status=result;}
 Uri mediaUri(Uri u){return new Uri("target");}
 InputStream openInputStream(Uri u){return new ByteArrayInputStream((u.name.equals("target")?target:source).getBytes());}
 String receiptHash() throws IOException,JSONException {return receipt;}
 boolean confirmedMedia(String key,String sha){return authorized&&key.equals("a".repeat(64))&&sha.equals("photo");}
 void runOnUiThread(Runnable r){r.run();}
 boolean isDestroyed(){return false;}
 boolean isFinishing(){return false;}
 void startIntentSenderForResult(Object o,int code,Object n,int a,int b,int c)throws IntentSender.SendIntentException{
   assert code==MOVE; asks++;
 }
""" + methods + r"""
 public static void main(String[] args){
   Gate g=new Gate();
   g.move("photo");assert g.status.equals("waiting");
   g.receipt="a".repeat(64);g.move("photo");assert g.status.equals("waiting");
   g.authorized=true;g.local="corrupt";g.move("photo");g.local="photo";
   g.source="changed";g.move("photo");g.source="source";
   g.target="changed";g.move("photo");g.target="source";
   decodable=false;g.move("photo");decodable=true;
   Build.VERSION.SDK_INT=29;g.move("photo");Build.VERSION.SDK_INT=34;
   g.saved=false;g.move("photo");g.saved=true;
   assert g.asks==0;
   g.move("photo");g.move("photo");assert g.asks==1;
   g.moveResult(0);assert g.status.equals("cancelled")&&g.saved;
   g.move("photo");g.moveResult(-1);
   assert g.asks==2&&g.status.equals("moved")&&!g.saved;
   System.out.println("PASS selected-item gate, absent/stale receipt, replaced source/target, decode, cancellation, repeat, fake confirmation");
 }
}
"""
with tempfile.TemporaryDirectory() as tmp:
 p=Path(tmp)/'Gate.java'
 p.write_text(fixture,encoding='utf8')
 subprocess.run([jdk/'javac','-encoding','UTF-8',p],check=True)
 subprocess.run([jdk/'java','-ea','-cp',tmp,'Gate'],check=True)
