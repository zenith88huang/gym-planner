package com.cjy.gymplanner;

import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.MediaStore;
import android.provider.Settings;
import android.view.View;
import android.view.Window;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {

    private WebView webView;
    private SharedPreferences prefs;
    private static final int REQ_PICK = 1001;
    private static final String RELEASE_API = "https://api.github.com/repos/zenith88huang/gym-planner/releases/latest";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        prefs = getSharedPreferences("gymplanner", Context.MODE_PRIVATE);

        Window w = getWindow();
        w.setStatusBarColor(0xFF0A0E15);
        w.setNavigationBarColor(0xFF0A0E15);

        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        webView.setBackgroundColor(0xFF0A0E15);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setWebViewClient(new WebViewClient());
        webView.setWebChromeClient(new WebChromeClient());
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.loadUrl("file:///android_asset/index.html");

        setContentView(webView);
    }

    @Override
    public void onBackPressed() {
        webView.evaluateJavascript(
            "(function(){try{return window.__androidBack?window.__androidBack():false}catch(e){return false}})()",
            new ValueCallback<String>() {
                @Override
                public void onReceiveValue(String value) {
                    if (!"true".equals(value)) {
                        finish();
                    }
                }
            });
    }

    public class Bridge {
        private boolean downloadingUpdate;

        // ---- 数据存储（WebView 的 file:// localStorage 不可靠，改用原生 SharedPreferences）----
        @JavascriptInterface
        public String loadData() {
            return prefs.getString("state", "");
        }

        @JavascriptInterface
        public boolean saveData(String json) {
            String previous = loadData();
            if (prefs.edit().putString("state", json).commit()) return true;
            prefs.edit().putString("state", previous).commit();
            return false;
        }

        @JavascriptInterface
        public boolean replaceData(String json, String original) {
            if (!original.isEmpty() &&
                !prefs.edit().putString("stateBeforeRestore", original).commit()) return false;
            return saveData(json);
        }

        @JavascriptInterface
        public String loadRestorePoint() {
            return prefs.getString("stateBeforeRestore", "");
        }

        @JavascriptInterface
        public void saveBackup(final String json, final String name) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        if (Build.VERSION.SDK_INT >= 29) {
                            ContentValues cv = new ContentValues();
                            cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
                            cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
                            cv.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/");
                            Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
                            OutputStream os = getContentResolver().openOutputStream(uri);
                            os.write(json.getBytes(StandardCharsets.UTF_8));
                            os.flush();
                            os.close();
                            Toast.makeText(MainActivity.this, "备份已保存到 手机存储/Download", Toast.LENGTH_LONG).show();
                        } else {
                            File dir = getExternalFilesDir(null);
                            File f = new File(dir, name);
                            FileOutputStream fos = new FileOutputStream(f);
                            fos.write(json.getBytes(StandardCharsets.UTF_8));
                            fos.close();
                            Toast.makeText(MainActivity.this, "备份已保存到 " + f.getAbsolutePath(), Toast.LENGTH_LONG).show();
                        }
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "保存失败：" + e.getMessage(), Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        // ---- 自动备份：结束训练后静默写入 Download/GymPlanner备份/，只保留最近 N 份 ----
        @JavascriptInterface
        public void autoBackup(final String json, final String name, final int keep) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        int keepN = keep > 0 ? keep : 7;
                        if (Build.VERSION.SDK_INT >= 29) {
                            autoBackupApi29(json, name, keepN);
                        } else {
                            autoBackupLegacy(json, name, keepN);
                        }
                        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.CHINA);
                        prefs.edit().putString("lastAutoBackup", fmt.format(new Date())).apply();
                    } catch (Exception e) {
                        // 自动备份失败不打扰用户：下次结束训练会再试
                    }
                }
            });
        }

        @JavascriptInterface
        public String lastAutoBackup() {
            return prefs.getString("lastAutoBackup", "");
        }

        // ---- 复制记录到剪贴板 ----
        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(new Runnable() {
                public void run() {
                    try {
                        ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        cm.setPrimaryClip(ClipData.newPlainText("训练记录", text));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "复制失败：" + e.getMessage(), Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void pickBackup() {
            runOnUiThread(new Runnable() {
                public void run() {
                    Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                    i.addCategory(Intent.CATEGORY_OPENABLE);
                    i.setType("*/*");
                    try {
                        startActivityForResult(i, REQ_PICK);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "无法打开文件选择器", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        // ---- 应用内更新：版本 / 查最新 Release / 下载并拉起安装器 ----
        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        @JavascriptInterface
        public void setThemeColor(String color, boolean lightBackground) {
            if (color == null || !color.matches("#[0-9a-fA-F]{6}")) return;
            int background = android.graphics.Color.parseColor(color);
            runOnUiThread(() -> {
                Window window = getWindow();
                window.setStatusBarColor(background);
                window.setNavigationBarColor(background);
                View decor = window.getDecorView();
                int lightBars = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                int flags = decor.getSystemUiVisibility();
                decor.setSystemUiVisibility(lightBackground ? flags | lightBars : flags & ~lightBars);
                webView.setBackgroundColor(background);
            });
        }

        // 同步 GET（跑在 WebView 的 JavaBridge 线程，不在 UI 线程）：返回响应体，失败返回空串
        @JavascriptInterface
        public String latestReleaseJson(String url) {
            if (!RELEASE_API.equals(url)) return "";
            HttpURLConnection conn = null;
            try {
                conn = (HttpURLConnection) new URL(url).openConnection();
                conn.setConnectTimeout(8000);
                conn.setReadTimeout(8000);
                conn.setRequestProperty("Accept", "application/vnd.github+json");
                conn.setRequestProperty("User-Agent", "GymPlanner-Android");
                if (conn.getResponseCode() != 200) return "";
                InputStream in = conn.getInputStream();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0 && bos.size() < 512 * 1024) bos.write(buf, 0, n);
                in.close();
                return bos.toString("UTF-8");
            } catch (Exception e) {
                return "";
            } finally {
                if (conn != null) conn.disconnect();
            }
        }

        @JavascriptInterface
        public void requestLatestReleaseJson() {
            new Thread(() -> {
                String result = latestReleaseJson(RELEASE_API);
                runOnUiThread(() -> {
                    if (isFinishing() || isDestroyed()) return;
                    String js = "window.__atlasLatestReleaseJson && window.__atlasLatestReleaseJson(" + JSONObject.quote(result) + ")";
                    webView.evaluateJavascript(js, null);
                });
            }, "FormAtlasUpdateCheck").start();
        }

        // 下载新版 APK 并拉起系统安装器（首次需允许「安装未知应用」；安装弹窗由系统确认）
        @JavascriptInterface
        public void downloadAndInstall(final String url, final String fileName, final String versionName) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (url == null || !url.startsWith("https://")) {
                        Toast.makeText(MainActivity.this, "更新地址无效", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                        Toast.makeText(MainActivity.this, "请先允许「安装未知应用」，允许后再点一次更新", Toast.LENGTH_LONG).show();
                        try {
                            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (Exception e) { }
                        return;
                    }
                    if (downloadingUpdate) return;
                    downloadingUpdate = true;
                    Toast.makeText(MainActivity.this, "开始下载新版本…", Toast.LENGTH_SHORT).show();
                    new Thread(new Runnable() {
                        public void run() {
                            try {
                                doDownloadApk(url, fileName);
                            } finally {
                                runOnUiThread(() -> downloadingUpdate = false);
                            }
                        }
                    }).start();
                }
            });
        }
    }

    // ---- 应用内更新实现：下载到 cache/update/ → ApkProvider → 系统安装器 ----
    private void doDownloadApk(String url, String fileName) {
        HttpURLConnection conn = null;
        try {
            File dir = ApkProvider.dir(this);
            File tmp = new File(dir, "update.tmp");
            if (tmp.exists()) tmp.delete();
            conn = (HttpURLConnection) new URL(url).openConnection();
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "GymPlanner-Android");
            int code = conn.getResponseCode();
            if (code != 200) throw new Exception("HTTP " + code);
            InputStream in = conn.getInputStream();
            FileOutputStream fos = new FileOutputStream(tmp);
            byte[] buf = new byte[16384];
            int n;
            long total = 0;
            while ((n = in.read(buf)) > 0) {
                fos.write(buf, 0, n);
                total += n;
            }
            fos.flush();
            fos.close();
            in.close();
            if (total < 20000) throw new Exception("安装包不完整");
            String safe = safeApkName(fileName);
            File apk = new File(dir, safe);
            // 只保留最新的一个安装包，旧包清掉
            File[] olds = dir.listFiles();
            if (olds != null) {
                for (int i = 0; i < olds.length; i++) {
                    File f = olds[i];
                    if (!f.equals(tmp) && !f.equals(apk)) f.delete();
                }
            }
            if (apk.exists()) apk.delete();
            if (!tmp.renameTo(apk)) throw new Exception("保存安装包失败");
            launchInstaller(apk);
        } catch (final Exception e) {
            runOnUiThread(new Runnable() {
                public void run() {
                    Toast.makeText(MainActivity.this, "更新下载失败：" + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            });
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String safeApkName(String name) {
        String s = (name == null || name.length() == 0) ? "GymPlanner-update.apk" : name;
        s = s.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!s.toLowerCase().endsWith(".apk")) s = s + ".apk";
        return s;
    }

    private void launchInstaller(File apk) {
        final Uri uri = new Uri.Builder().scheme("content")
                .authority(getPackageName() + ".apk")
                .appendPath(apk.getName()).build();
        runOnUiThread(new Runnable() {
            public void run() {
                // 常见安装器包名都单独授权一遍；Intent 上的 FLAG_GRANT_READ_URI_PERMISSION 也会生效
                try { grantUriPermission("com.android.packageinstaller", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception e) { }
                try { grantUriPermission("com.google.android.packageinstaller", uri, Intent.FLAG_GRANT_READ_URI_PERMISSION); } catch (Exception e) { }
                try {
                    Intent it = new Intent(Intent.ACTION_VIEW);
                    it.setDataAndType(uri, "application/vnd.android.package-archive");
                    it.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(it);
                    Toast.makeText(MainActivity.this, "请在系统弹窗中点「安装」", Toast.LENGTH_LONG).show();
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "无法启动安装器：" + e.getMessage(), Toast.LENGTH_LONG).show();
                }
            }
        });
    }

    // ---- 自动备份实现 ----
    private static final String AUTO_DIR = "Download/GymPlanner备份/";
    private static final String AUTO_PREFIX = "健身计划自动备份_";

    // Android 10+：写进公共 Download 子目录（卸载 App 也还在），按文件名倒序只留最近 keep 份
    private void autoBackupApi29(String json, String name, int keep) throws Exception {
        ContentValues cv = new ContentValues();
        cv.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        cv.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        cv.put(MediaStore.MediaColumns.RELATIVE_PATH, AUTO_DIR);
        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, cv);
        if (uri == null) throw new Exception("insert failed");
        OutputStream os = getContentResolver().openOutputStream(uri);
        os.write(json.getBytes(StandardCharsets.UTF_8));
        os.flush();
        os.close();

        String[] proj = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME };
        String sel = MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ? AND " + MediaStore.MediaColumns.RELATIVE_PATH + " = ?";
        String[] args = { AUTO_PREFIX + "%", AUTO_DIR };
        Cursor c = getContentResolver().query(MediaStore.Downloads.EXTERNAL_CONTENT_URI,
                proj, sel, args, MediaStore.MediaColumns.DISPLAY_NAME + " DESC");
        if (c != null) {
            int seen = 0;
            while (c.moveToNext()) {
                String dn = c.getString(1);
                if (dn == null || !dn.startsWith(AUTO_PREFIX)) continue;
                seen++;
                if (seen > keep) {
                    long id = c.getLong(0);
                    getContentResolver().delete(
                            ContentUris.withAppendedId(MediaStore.Downloads.EXTERNAL_CONTENT_URI, id), null, null);
                }
            }
            c.close();
        }
    }

    // Android 9 及以下：写到应用私有外部目录，同样按名称倒序清理
    private void autoBackupLegacy(String json, String name, int keep) throws Exception {
        File dir = new File(getExternalFilesDir(null), "auto-backup");
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, name);
        FileOutputStream fos = new FileOutputStream(f);
        fos.write(json.getBytes(StandardCharsets.UTF_8));
        fos.close();
        File[] list = dir.listFiles();
        if (list != null) {
            Arrays.sort(list, new Comparator<File>() {
                public int compare(File a, File b) { return b.getName().compareTo(a.getName()); }
            });
            int seen = 0;
            for (File x : list) {
                if (!x.getName().startsWith(AUTO_PREFIX)) continue;
                seen++;
                if (seen > keep) x.delete();
            }
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req == REQ_PICK && res == RESULT_OK && data != null && data.getData() != null) {
            try {
                InputStream is = getContentResolver().openInputStream(data.getData());
                BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8));
                StringBuilder sb = new StringBuilder();
                String line;
                while ((line = br.readLine()) != null) sb.append(line);
                br.close();
                is.close();
                String js = "window.__importBackupJson && window.__importBackupJson(" + JSONObject.quote(sb.toString()) + ")";
                webView.evaluateJavascript(js, null);
            } catch (Exception e) {
                Toast.makeText(this, "读取文件失败：" + e.getMessage(), Toast.LENGTH_LONG).show();
            }
        }
    }
}
