"""Run the production activity-result dispatcher with synthetic Android results."""
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile

source = (Path(sys.argv[1]) if len(sys.argv) > 1 else
          Path(__file__).resolve().parents[2] / "android/java/com/cjy/gymplanner")
jdk = Path(os.environ.get("ANDROID_DEV", Path.home() / "AndroidDev")) / "jdk-17/bin"

def read(name):
    return (source / (name + ".java")).read_text(encoding="utf-8")

def request(code, name):
    return int(re.search(rf"\b{name}\s*=\s*(\d+);", code)[1])

activity = read("MainActivity")
dispatch = activity.split("    @Override\n    protected void onActivityResult(", 1)[1].rsplit("\n}", 1)[0]
java = """
class Intent {
    private final String data;
    Intent(String data) { this.data = data; }
    String getData() { return data; }
}
class Base {
    protected static final int RESULT_OK = -1;
    protected void onActivityResult(int req, int res, Intent data) {}
}
class RecordShareExport {
    static final int REQUEST_SAVE = %d;
    int results;
    void saveResult(int result, Intent data) { results++; }
}
class HealthPhotoChooser {
    static final int REQUEST = %d;
    int results, lastResult;
    Intent lastData;
    void result(int result, Intent data) { results++; lastResult=result; lastData=data; }
}
class HealthMediaActions {
    static final int PICK = 1004, RECEIPTS = 1005, MOVE = 1006;
    int picks, receipts, moves;
    void pickResult(int result, Intent data) { picks++; }
    void receiptsResult(int result, Intent data) { receipts++; }
    void moveResult(int result) { moves++; }
}
public class MainActivity extends Base {
    static final int REQ_PICK = %d;
    final RecordShareExport recordShare = new RecordShareExport();
    final HealthPhotoChooser healthPhotos = new HealthPhotoChooser();
    final HealthMediaActions healthMedia = new HealthMediaActions();
    String imported;
    void readBackup(String source) { imported=source; }
    @Override protected void onActivityResult(%s
    public static void main(String[] args) {
        MainActivity app = new MainActivity();
        Intent gallery = new Intent("synthetic-gallery-image");
        app.onActivityResult(HealthPhotoChooser.REQUEST, RESULT_OK, gallery);
        assert app.healthPhotos.results == 1 && app.healthPhotos.lastData == gallery
            && app.recordShare.results == 0 : "gallery result intercepted";
        app.onActivityResult(HealthPhotoChooser.REQUEST, RESULT_OK, null);
        assert app.healthPhotos.results == 2 && app.healthPhotos.lastData == null : "camera result intercepted";
        app.onActivityResult(HealthPhotoChooser.REQUEST, 0, null);
        assert app.healthPhotos.results == 3 && app.healthPhotos.lastResult == 0;
        app.onActivityResult(RecordShareExport.REQUEST_SAVE, RESULT_OK, gallery);
        assert app.recordShare.results == 1 && app.healthPhotos.results == 3;
        app.onActivityResult(HealthMediaActions.PICK, RESULT_OK, gallery);
        app.onActivityResult(HealthMediaActions.RECEIPTS, RESULT_OK, gallery);
        app.onActivityResult(HealthMediaActions.MOVE, 0, null);
        assert app.healthMedia.picks == 1 && app.healthMedia.receipts == 1 && app.healthMedia.moves == 1;
        app.onActivityResult(REQ_PICK, RESULT_OK, new Intent("synthetic-backup"));
        assert "synthetic-backup".equals(app.imported);
        System.out.println("PASS: gallery, camera, cancellation, image export and backup dispatch");
    }
}
""" % (request(read("RecordShareExport"), "REQUEST_SAVE"), request(read("HealthPhotoChooser"), "REQUEST"),
       request(activity, "REQ_PICK"), dispatch)

with tempfile.TemporaryDirectory(prefix="atlas-photo-dispatch-") as temp:
    file = Path(temp) / "MainActivity.java"
    file.write_text(java, encoding="utf-8")
    subprocess.run([str(jdk / "javac.exe"), str(file)], check=True)
    subprocess.run([str(jdk / "java.exe"), "-ea", "-cp", temp, "MainActivity"], check=True)
