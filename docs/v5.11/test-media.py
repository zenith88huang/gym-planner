"""Run production JPEG, media storage, backup and state classes on a synthetic JVM fixture."""
from pathlib import Path
import hashlib
import os
import subprocess
import sys
import tempfile

jar = Path(sys.argv[1] if len(sys.argv) > 1 else os.environ['JSON_JAR']).resolve()
assert hashlib.sha256(jar.read_bytes()).hexdigest() == '3ea61b2a06e31edf1c91134fe9106b0ebb16628be169f3db75bc7a2b06b45796'
jdk = Path(os.environ.get('ANDROID_DEV', Path.home() / 'AndroidDev')) / 'jdk-17/bin'
source = Path(__file__).resolve().parents[2] / 'android/java/com/cjy/gymplanner'
stubs = {
    'android.os.Build': 'public class Build {public static class VERSION {public static final int SDK_INT=27;}}',
    'android.content.Context': '''import java.io.File;
public record Context(File root) {
  public Context getApplicationContext() {return this;}
  public File getNoBackupFilesDir() {return root;}
}''',
    'android.content.SharedPreferences': '''import java.util.*;
public class SharedPreferences {
  public final Map<String,String> stored = new HashMap<>();
  public String getString(String key,String fallback) {return stored.getOrDefault(key,fallback);}
  public boolean contains(String key) {return stored.containsKey(key);}
  public Editor edit() {return new Editor();}
  public class Editor {
    public Editor remove(String key) {stored.remove(key);return this;}
    public void apply() {}
  }
}''',
    'android.media.ExifInterface': '''import java.io.*;
public class ExifInterface {
  public static final String TAG_ORIENTATION="orientation";
  private int orientation=1;
  public ExifInterface(String path) throws IOException {
    try (DataInputStream f=new DataInputStream(new FileInputStream(path))) {
      if (f.readUnsignedShort()==0xffd8 && f.readUnsignedShort()==0xffe1 && f.readUnsignedShort()==34) {
        byte[] exif=new byte[32]; f.readFully(exif); orientation=exif[25]&255;
      }
    }
  }
  public int getAttributeInt(String name,int fallback) {return orientation;}
}''',
    'android.graphics.Matrix': '''public class Matrix {
  public void postScale(float x,float y) {} public void postRotate(float angle) {}
}''',
    'android.graphics.BitmapFactory': '''import java.io.*;import javax.imageio.ImageIO;import java.awt.image.BufferedImage;
public class BitmapFactory {
  public static class Options {public boolean inJustDecodeBounds; public int inSampleSize=1,outWidth,outHeight;public String outMimeType;}
  public static Bitmap decodeFile(String path, Options options) {
    try {
      File file=new File(path);
      BufferedImage image=ImageIO.read(file);
      if(image==null) return null;
      options.outWidth=image.getWidth();options.outHeight=image.getHeight();
      try (DataInputStream input=new DataInputStream(new FileInputStream(file))) {
        options.outMimeType=input.readUnsignedShort()==0xffd8?"image/jpeg":"image/png";
      }
      return options.inJustDecodeBounds?null:new Bitmap(image);
    } catch(IOException error) {return null;}
  }
}''',
    'android.graphics.Bitmap': '''import java.io.*;import javax.imageio.ImageIO;import java.awt.image.BufferedImage;
public record Bitmap(BufferedImage image) {
  public enum CompressFormat { JPEG }
  public void recycle() {}
  public int getWidth() {return image.getWidth();} public int getHeight() {return image.getHeight();}
  public boolean compress(CompressFormat format,int quality,OutputStream out) {
    try {return ImageIO.write(image,"JPEG",out);}catch(IOException error){return false;}
  }
  public static Bitmap createBitmap(Bitmap image,int x,int y,int w,int h,Matrix matrix,boolean filter){return image;}
  public static Bitmap createScaledBitmap(Bitmap image,int w,int h,boolean filter){return new Bitmap(new BufferedImage(w,h,BufferedImage.TYPE_INT_RGB));}
}''',
    'android.graphics.ImageDecoder': '''import java.io.*;
public class ImageDecoder {
  public static final int ALLOCATOR_SOFTWARE=1;
  public interface Listener {void onHeaderDecoded(ImageDecoder decoder,Info image,File source);}
  public static File createSource(File file){return file;}
  public static Bitmap decodeBitmap(File file,Listener listener) throws IOException {throw new AssertionError("SDK 27 fixture");}
  public static class Info {public Size getSize(){throw new AssertionError();}}
  public static class Size {public int getWidth(){return 0;}public int getHeight(){return 0;}}
  public void setTargetSize(int w,int h){} public void setAllocator(int allocator){}
}''',
    'android.webkit.WebResourceRequest': '''import java.net.URI;
public interface WebResourceRequest {URI getUrl();boolean isForMainFrame();String getMethod();}''',
    'android.webkit.WebResourceResponse': '''import java.util.Map;import java.io.InputStream;
public record WebResourceResponse(String type,String encoding,int code,String reason,Map<String,String> headers,InputStream body) {}''',
}

harness = '''package com.cjy.gymplanner;
import android.content.*;
import java.io.*;
import java.nio.file.*;
import java.awt.image.BufferedImage;
import java.util.*;
import java.util.zip.*;
import javax.imageio.ImageIO;
import org.json.*;

public class MediaFixture {
  private static byte[] syntheticJpeg(boolean metadata) throws Exception {
    ByteArrayOutputStream buffer=new ByteArrayOutputStream();
    assert ImageIO.write(new BufferedImage(180,90,BufferedImage.TYPE_INT_RGB),"JPEG",buffer);
    byte[] plain=buffer.toByteArray();
    if (!metadata) return plain;
    buffer.reset();
    buffer.write(plain,0,2);
    DataOutputStream out=new DataOutputStream(buffer);
    out.writeShort(0xffed);out.writeShort(15);out.writeBytes("private-field");
    out.write(plain,2,plain.length-2);
    out.writeBytes("trailing-thumbnail");
    return buffer.toByteArray();
  }
  static String state(Object... photos) {
    return new JSONObject().put("version",4).put("exercises",new JSONArray()).put("logs",new JSONArray())
      .put("draft",JSONObject.NULL).put("health",new JSONArray().put(new JSONObject()
        .put("kind","meal").put("id","fixture-meal").put("note","synthetic meal")
        .put("photos",new JSONArray(Arrays.asList(photos))))).toString();
  }
  static JSONObject record(String id,String kind,String note,JSONObject photo) {
    return new JSONObject().put("id",id).put("kind",kind).put("note",note).put("photos",new JSONArray().put(photo));
  }
  static String records(JSONObject... entries) {
    return new JSONObject(state()).put("health",new JSONArray(Arrays.asList(entries))).toString();
  }
  private static byte[] archive(String state,String name,byte[] photo,boolean complete) throws IOException {
    ByteArrayOutputStream bytes=new ByteArrayOutputStream();
    try(ZipOutputStream zip=new ZipOutputStream(bytes)) {
      zip.putNextEntry(new ZipEntry("state.json"));zip.write(state.getBytes(java.nio.charset.StandardCharsets.UTF_8));zip.closeEntry();
      if(name!=null){zip.putNextEntry(new ZipEntry(name));zip.write(photo);zip.closeEntry();}
      if(complete){zip.putNextEntry(new ZipEntry("form-atlas-complete-1"));zip.closeEntry();}
    }
    return bytes.toByteArray();
  }
  static void rejects(Context context,byte[] bytes) throws Exception {
    try {HealthBackup.read(context,new ByteArrayInputStream(bytes));throw new AssertionError("accepted invalid backup");}
    catch(IOException|JSONException expected) {}
  }
  public static void main(String[] args) throws Exception {
    Path root=Path.of(args[0]);
    Context first=new Context(Files.createDirectory(root.resolve("first")).toFile());
    Context second=new Context(Files.createDirectory(root.resolve("second")).toFile());
    SharedPreferences prefs=new SharedPreferences();
    byte[] original=syntheticJpeg(true), plain=syntheticJpeg(false);
    String inline="data:image/jpeg;base64,"+Base64.getEncoder().encodeToString(original);
    prefs.stored.put("state",state(inline));
    LocalState store=new LocalState(first,prefs);
    String migrated=store.load();
    assert !migrated.contains("base64,") && !prefs.contains("state") && migrated.equals(store.load());
    JSONObject migratedPhoto=HealthMedia.references(migrated).values().iterator().next();
    String sha=migratedPhoto.getString("sha256");
    File saved=HealthMedia.file(first,sha);
    byte[] sanitized=Files.readAllBytes(saved.toPath());
    assert !new String(sanitized,java.nio.charset.StandardCharsets.ISO_8859_1).contains("private-field");
    assert !new String(sanitized,java.nio.charset.StandardCharsets.ISO_8859_1).contains("trailing-thumbnail");
    assert migratedPhoto.getInt("width")==180 && migratedPhoto.getInt("height")==90;
    assert migratedPhoto.getString("quality").equals("legacy");
    HealthMedia.Imported imported=HealthMedia.ingest(first,new ByteArrayInputStream(plain),"original");
    assert imported.lossless && sha.equals(imported.photo.getString("sha256")) && saved.isFile();
    ByteArrayOutputStream orientedBytes=new ByteArrayOutputStream();
    PrivateJpeg.sanitize(new ByteArrayInputStream(original),orientedBytes,6);
    HealthMedia.Imported rotated=HealthMedia.ingest(first,new ByteArrayInputStream(orientedBytes.toByteArray()),"original");
    assert rotated.photo.getInt("width")==180 && rotated.photo.getInt("height")==90;
    File rotatedFile=HealthMedia.file(first,rotated.photo.getString("sha256"));
    assert new android.media.ExifInterface(rotatedFile.getPath()).getAttributeInt("orientation",1)==6;
    assert !rotated.photo.getString("sha256").equals(sha);
    for (int angle : new int[]{6,8}) {
      ByteArrayOutputStream bytes=new ByteArrayOutputStream();
      PrivateJpeg.sanitize(new ByteArrayInputStream(original),bytes,angle);
      HealthMedia.Imported portrait=HealthMedia.ingest(first,new ByteArrayInputStream(bytes.toByteArray()),"original");
      String name=portrait.photo.getString("sha256");
      Files.copy(HealthMedia.file(first,name).toPath(),root.resolve("atlas-media-"+name+".bin"));
      Files.writeString(root.resolve("sample"+angle+".json"),portrait.photo.toString());
    }
    try { HealthMedia.ingest(first,new ByteArrayInputStream(Arrays.copyOf(plain,plain.length-2)),"original");throw new AssertionError("accepted truncated JPEG"); }
    catch(IOException expected) {}
    ByteArrayOutputStream output=new ByteArrayOutputStream();
    String duplicate=state(migratedPhoto, imported.photo);
    var export=new HealthBackup.Export(first,duplicate);
    assert export.media.size()==1 && export.archive();
    export.write(first,output);
    assert HealthBackup.read(second,new ByteArrayInputStream(output.toByteArray())).equals(duplicate);
    assert sha.equals(HealthMedia.hash(HealthMedia.file(second,sha)));
    assert HealthBackup.read(second,new ByteArrayInputStream(state(inline).getBytes())).equals(migrated);
    String name="media/"+sha+".jpg";
    byte[] corrupted=sanitized.clone();corrupted[corrupted.length-4]^=3;
    rejects(second,archive(duplicate,"../bad.jpg",sanitized,true));
    rejects(second,archive(duplicate,name,corrupted,true));
    rejects(second,archive(duplicate,name,sanitized,false));
    rejects(second,archive(duplicate,null,sanitized,true));
    rejects(second,duplicate.getBytes());
    assert store.save(duplicate) && store.save(state(imported.photo)) && saved.isFile();
    assert store.replace(duplicate,store.load()) && store.save(state()) && !saved.exists();
    assert HealthMedia.references(store.restorePoint()).isEmpty();
    assert !store.save(duplicate) && store.load().equals(state());
    HealthMedia.ingest(first,new ByteArrayInputStream(plain),"original");
    JSONObject remove=record("progress-old","progress","",imported.photo);
    JSONObject reuse=record("meal-kept","meal","keep this note",imported.photo);
    JSONObject noNote=record("meal-photo-only","meal","",imported.photo);
    String allRows=records(remove,reuse,noNote);
    assert store.save(allRows);
    assert store.replace(allRows,allRows);
    assert store.save(records(reuse,noNote));
    assert saved.isFile() && new JSONObject(store.restorePoint()).getJSONArray("health").length()==2;
    JSONObject textOnly=record("meal-kept","meal","keep this note",imported.photo).put("photos",new JSONArray());
    assert store.save(records(textOnly));
    JSONArray recovered=new JSONObject(store.restorePoint()).getJSONArray("health");
    assert recovered.length()==1 && recovered.getJSONObject(0).getString("note").equals("keep this note");
    assert recovered.getJSONObject(0).getJSONArray("photos").isEmpty() && !saved.exists();
    String damaged=state("data:image/jpeg;base64,invalid*");
    Files.writeString(first.root().toPath().resolve("state.json"),damaged);
    try { store.load(); throw new AssertionError("damaged migration appeared empty"); }
    catch(IllegalStateException expected) {}
    assert store.replace(state(),"") && Files.readString(first.root().toPath().resolve("stateBeforeRestore.json")).equals(damaged);
    assert store.load().equals(state());
    assert !Files.exists(second.root().toPath().resolve("bad.jpg"));
    System.out.println("PASS synthetic JPEG privacy, orientation and deduplication; ZIP restore, tampering and completeness; reference retention, deletion and legacy recovery");
  }
}
'''

with tempfile.TemporaryDirectory(prefix='atlas-media-test-') as tmp:
    workspace = Path(tmp)
    paths = []
    for name, content in stubs.items():
        package, simple = name.rsplit('.', 1)
        path = workspace / package.replace('.', '/') / (simple + '.java')
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(f'package {package};\n{content}', encoding='utf-8')
        paths.append(str(path))
    path = workspace / 'MediaFixture.java'
    path.write_text(harness, encoding='utf-8')
    paths.append(str(path))
    paths.extend(str(source / (stem + '.java')) for stem in ('PrivateJpeg', 'HealthMedia', 'HealthBackup', 'LocalState'))
    classes = workspace / 'classes'
    subprocess.run([str(jdk / 'javac'), '-encoding', 'UTF-8', '-classpath', str(jar), '-d', str(classes), *paths], check=True)
    subprocess.run([str(jdk / 'java'), '-ea', '-classpath', os.pathsep.join((str(classes), str(jar))),
                    'com.cjy.gymplanner.MediaFixture', str(workspace)], check=True)

    subprocess.run(['node','-e',"""
const fs=require('fs'), path=require('path'), assert=require('assert/strict');
const {readMedia}=require(process.argv[1]);
const root=process.argv[2];
for (const angle of [6,8]) {
  const photo=JSON.parse(fs.readFileSync(path.join(root,'sample'+angle+'.json')));
  const bytes=readMedia(root,photo);
  assert.equal(photo.width,180);
  assert.equal(photo.height,90);
  assert.equal(bytes[31],angle);
}
console.log('PASS Android JPEG to receiver, orientation 6 and 8');
""", str(source.parents[4]/'tools/training/receive.cjs'),str(workspace)],check=True)
