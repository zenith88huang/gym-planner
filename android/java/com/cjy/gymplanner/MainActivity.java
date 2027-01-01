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
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONObject;
import org.json.JSONException;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Comparator;
import java.util.Date;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {

    private WebView webView;
    private SharedPreferences prefs;
    private RecordShareExport recordShare;
    private HealthPhotoChooser healthPhotos;
    private HealthMediaActions healthMedia;
    private LocalState localState;
    private TrainingSync trainingSync;
    private PlanFolder planFolder;
    private static final ExecutorService BACKUP_IO = Executors.newSingleThreadExecutor();
    private static final int REQ_PICK = 1001;
    private static final String RELEASE_API = "https://api.github.com/repos/zenith88huang/gym-planner/releases/latest";
    // v5.4：应用内更新会话/进度（下载线程与 JS 进度弹窗共享）。
    private volatile int updateSession = 0;
    private volatile boolean updateCancelled = false;
    private volatile boolean downloadingUpdate = false;
    private volatile HttpURLConnection updateConn = null;
    private volatile Thread updateThread = null;
    private volatile long updateBytes = 0;
    private volatile long updateTotal = 0;
    private volatile String updateFileName = "";
    private volatile String updateVersionName = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        prefs = getSharedPreferences("gymplanner", Context.MODE_PRIVATE);
        localState = new LocalState(this, prefs);
        recordShare = new RecordShareExport(this, savedInstanceState);
        healthPhotos = new HealthPhotoChooser(this, savedInstanceState);
        trainingSync = TrainingSync.get(this);
        planFolder = new PlanFolder(this, savedInstanceState);
        healthMedia = new HealthMediaActions(this, localState, trainingSync, savedInstanceState);
        healthMedia.cleanMoves();

        Window w = getWindow();
        w.setStatusBarColor(0xFF0A0E15);
        w.setNavigationBarColor(0xFF0A0E15);

        webView = new WebView(this);
        WebSettings s = webView.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setTextZoom(100);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        webView.setBackgroundColor(0xFF0A0E15);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return HealthMedia.respond(MainActivity.this, request);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if ("file:///android_asset/index.html".equals(uri.toString())) return false;
                if ("appassets.androidplatform.net".equals(uri.getHost())) return true;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())) {
                    try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); } catch (RuntimeException ignored) { }
                }
                return true;
            }
        });
        webView.setWebChromeClient(healthPhotos);
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.loadUrl("file:///android_asset/index.html");

        setContentView(webView);
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        recordShare.saveState(state);
        healthPhotos.saveState(state);
        healthMedia.saveState(state);
        planFolder.saveState(state);
    }

    @Override
    protected void onDestroy() {
        recordShare.dispose();
        healthPhotos.dispose();
        super.onDestroy();
    }

    void reportRecordShare(String token, String result) {
        runOnUiThread(() -> {
            if (isDestroyed() || webView == null) return;
            webView.evaluateJavascript("window.__recordShareResult && window.__recordShareResult(" +
                    JSONObject.quote(token) + "," + JSONObject.quote(result) + ")", displayed -> {
                if ("true".equals(displayed)) return;
                if ("saved".equals(result)) Toast.makeText(this, "图片已保存", Toast.LENGTH_SHORT).show();
                if ("error".equals(result)) Toast.makeText(this, "图片操作失败", Toast.LENGTH_SHORT).show();
            });
        });
    }

    void emitHealthMedia(String callback, String data) {
        runOnUiThread(() -> {
            if (!isFinishing() && !isDestroyed() && webView != null) {
                webView.evaluateJavascript("window." + callback + " && window." + callback + "(" + data + ")", null);
            }
        });
    }

    void reportPlanFolder(String token, String status, String text) {
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed() || webView == null) return;
            webView.evaluateJavascript("window.__planFolderResult && window.__planFolderResult(" +
                    JSONObject.quote(token) + "," + JSONObject.quote(status) + "," + JSONObject.quote(text) + ")", null);
        });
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

        @JavascriptInterface
        public String trainingSyncStatus() {
            return trainingSync.statusJson();
        }

        @JavascriptInterface
        public boolean setTrainingSyncEnabled(boolean enabled) {
            boolean ok = trainingSync.setEnabled(enabled);
            if (ok && !enabled) healthMedia.setArchive(false);
            return ok;
        }

        @JavascriptInterface
        public boolean writeTrainingSync(String projected, boolean force) {
            return trainingSync.request(projected, force);
        }

        @JavascriptInterface
        public String healthSyncFlags() {
            return trainingSync.healthFlagsJson();
        }

        @JavascriptInterface
        public boolean setHealthSyncFlag(String kind, boolean enabled) {
            boolean ok = trainingSync.setHealthFlag(kind, enabled);
            if (ok && !enabled && ("mealPhotos".equals(kind) || "progressPhotos".equals(kind)))
                healthMedia.cleanMoves(kind.equals("mealPhotos") ? "meal" : "progress");
            return ok;
        }

        @JavascriptInterface
        public boolean retryHealthCleanup() {
            return trainingSync.retryHealthCleanup();
        }

        @JavascriptInterface
        public void releaseHealthCapture(String name) {
            runOnUiThread(() -> healthPhotos.release(name));
        }

        @JavascriptInterface
        public void pickHealthMedia(String source, String quality, int count, boolean requestMove) {
            runOnUiThread(() -> healthMedia.pick(source, quality, count, requestMove));
        }

        @JavascriptInterface
        public boolean archiveEnabled() { return healthMedia.archiveEnabled(); }

        @JavascriptInterface
        public boolean setArchiveEnabled(boolean enabled) { return healthMedia.setArchive(enabled); }

        @JavascriptInterface
        public void confirmHealthMediaMoves(String moves, String record) { healthMedia.confirmMoves(moves, record); }

        @JavascriptInterface
        public void checkArchive() { healthMedia.checkArchive(); }

        @JavascriptInterface
        public void startArchive(String ticket) { runOnUiThread(() -> healthMedia.startArchive(ticket)); }

        @JavascriptInterface
        public void cancelArchivePreparation() { healthMedia.invalidate(); }

        @JavascriptInterface
        public void snoozeArchive() { healthMedia.snooze(); }

        @JavascriptInterface
        public void pickHealthReceipts() {
            runOnUiThread(() -> healthMedia.pickReceipts());
        }

        @JavascriptInterface
        public boolean healthReceiptsConfigured() {
            return healthMedia.receiptsConfigured();
        }

        @JavascriptInterface
        public String beginRecordShare(String date, int count) {
            return recordShare.begin(date, count);
        }

        @JavascriptInterface
        public boolean appendRecordShare(String token, int page, String chunk, boolean last) {
            return recordShare.append(token, page, chunk, last);
        }

        @JavascriptInterface
        public boolean openRecordShareTarget(String token, boolean save) {
            return recordShare.open(token, save);
        }

        @JavascriptInterface
        public void discardRecordShare(String token) {
            recordShare.discard(token);
        }

        // ---- 数据存储（原生私有 JSON，兼容旧 SharedPreferences）----
        @JavascriptInterface
        public String loadData() {
            return localState.load();
        }

        @JavascriptInterface
        public boolean saveData(String json) {
            boolean saved = localState.save(json);
            if (saved) healthMedia.cleanMoves();
            return saved;
        }

        @JavascriptInterface
        public boolean replaceData(String json, String original) {
            boolean saved = localState.replace(json, original);
            if (saved) healthMedia.setArchive(false);
            return saved;
        }

        @JavascriptInterface
        public String loadRestorePoint() {
            return localState.restorePoint();
        }

        @JavascriptInterface
        public void saveBackup(final String json, final String name) {
            BACKUP_IO.execute(() -> {
                try {
                    String location = writeBackup(json, name);
                    showBackupMessage("备份已保存到 " + location);
                } catch (IOException | JSONException | RuntimeException error) {
                    showBackupMessage("保存备份失败，请检查可用空间后重试");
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
        public void pickTemplate() {
            runOnUiThread(() -> {
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(pick, REQUEST_TEMPLATE); }
                catch (RuntimeException e) { showBackupMessage("无法打开文件选择器"); }
            });
        }

        @JavascriptInterface
        public void pickPlanFolder() {
            runOnUiThread(planFolder::pick);
        }

        @JavascriptInterface
        public void forgetPlanFolder() {
            planFolder.forget();
        }

        @JavascriptInterface
        public void scanPlanFolder(String token) {
            planFolder.scan(token);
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

        // 下载新版 APK 并拉起系统安装器（首次需允许「安装未知应用」；安装弹窗由系统确认）。
        // v5.4：通过 emitUpdateState 回传 preparing/permission/downloading/verifying/installer/
        // cancelled/error，JS 的「正在更新」弹窗据此显示进度、速度、剩余时间与失败重试。
        @JavascriptInterface
        public void downloadAndInstall(final String url, final String fileName, final String versionName) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (url == null || !url.startsWith("https://")) {
                        emitUpdateState(updateSession, "error", 0, 0, 0, "更新地址无效");
                        return;
                    }
                    if (downloadingUpdate) {
                        emitUpdateState(updateSession, "downloading", updateBytes, updateTotal, 0, "");
                        return;
                    }
                    final int session = ++updateSession;
                    updateCancelled = false;
                    updateBytes = 0;
                    updateTotal = 0;
                    updateFileName = safeApkName(fileName);
                    updateVersionName = versionName == null ? "" : versionName;
                    if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
                        emitUpdateState(session, "permission", 0, 0, 0, "请允许「修身策」安装未知应用");
                        try {
                            startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                                    Uri.parse("package:" + getPackageName())));
                        } catch (Exception e) {
                            emitUpdateState(session, "error", 0, 0, 0, "无法打开安装权限设置");
                        }
                        return;
                    }
                    downloadingUpdate = true;
                    emitUpdateState(session, "preparing", 0, 0, 0, "");
                    Thread t = new Thread(new Runnable() {
                        public void run() {
                            try {
                                doDownloadApk(url, fileName, session);
                            } finally {
                                runOnUiThread(() -> {
                                    if (session == updateSession) {
                                        downloadingUpdate = false;
                                        updateConn = null;
                                        updateThread = null;
                                    }
                                });
                            }
                        }
                    }, "FormAtlasApkDownload");
                    updateThread = t;
                    t.start();
                }
            });
        }

        @JavascriptInterface
        public void cancelUpdateDownload() {
            updateCancelled = true;
            final int oldSession = updateSession;
            HttpURLConnection c = updateConn;
            if (c != null) { try { c.disconnect(); } catch (Exception ignored) { } }
            Thread t = updateThread;
            if (t != null) t.interrupt();
            // 旧线程用 updateSession 作用域 + update-<session>.tmp；立即作废旧会话可让「重新下载」无竞态。
            emitUpdateState(oldSession, "cancelled", updateBytes, updateTotal, 0, "");
            updateSession = oldSession + 1;
            downloadingUpdate = false;
            updateConn = null;
            updateThread = null;
        }

        // 系统安装器被用户关掉后，可重新打开已下载的安装包（不重新下载）。
        @JavascriptInterface
        public void installDownloadedApk(final String fileName) {
            runOnUiThread(new Runnable() {
                public void run() {
                    if (downloadingUpdate) return;
                    File apk = new File(ApkProvider.dir(MainActivity.this), safeApkName(fileName));
                    if (!apk.exists() || apk.length() < 20000) {
                        emitUpdateState(updateSession, "error", 0, 0, 0, "安装包已不存在，请重新更新");
                        return;
                    }
                    updateFileName = apk.getName();
                    updateBytes = apk.length();
                    updateTotal = apk.length();
                    emitUpdateState(updateSession, "installer", updateBytes, updateTotal, 0, "");
                    launchInstaller(apk, updateSession);
                }
            });
        }
    }

    private String writeBackup(String json, String name) throws IOException, JSONException {
        if (name == null || !name.endsWith(".json") || !new File(name).getName().equals(name) ||
                json == null || json.length() > LocalState.MAX_BYTES) throw new IOException("invalid backup");
        HealthBackup.Export backup = new HealthBackup.Export(this, json);
        if (backup.archive()) name = name.substring(0, name.length() - 5) + ".zip";
        if (Build.VERSION.SDK_INT < 29) {
            File directory = getExternalFilesDir(null);
            if (directory == null) throw new IOException("backup directory unavailable");
            File file = new File(directory, name);
            File temporary = File.createTempFile("atlas-backup-", ".pending", directory);
            try {
                try (FileOutputStream output = new FileOutputStream(temporary)) {
                    backup.write(this, output);
                    output.getFD().sync();
                }
                java.nio.file.Files.move(temporary.toPath(), file.toPath(), java.nio.file.StandardCopyOption.ATOMIC_MOVE,
                        java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            } finally {
                temporary.delete();
            }
            return file.getAbsolutePath();
        }
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, backup.archive() ? "application/zip" : "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, "Download/");
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) throw new IOException("backup destination unavailable");
        boolean published = false;
        try {
            try (OutputStream output = getContentResolver().openOutputStream(uri)) {
                if (output == null) throw new IOException("backup stream unavailable");
                backup.write(this, output);
            }
            values.clear();
            values.put(MediaStore.MediaColumns.IS_PENDING, 0);
            if (getContentResolver().update(uri, values, null, null) != 1) throw new IOException("backup publish failed");
            published = true;
        } finally {
            if (!published) getContentResolver().delete(uri, null, null);
        }
        return "手机存储/Download";
    }

    private void showBackupMessage(String message) {
        runOnUiThread(() -> {
            if (!isDestroyed()) Toast.makeText(this, message, Toast.LENGTH_LONG).show();
        });
    }

    private static final int REQUEST_TEMPLATE = 5150;
    private void readTemplate(Uri uri) {
        BACKUP_IO.execute(() -> {
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    if (out.size() + n > 262144) throw new IOException();
                    out.write(buffer, 0, n);
                }
                String text = java.nio.charset.StandardCharsets.UTF_8.newDecoder()
                    .decode(java.nio.ByteBuffer.wrap(out.toByteArray())).toString();
                String js = "window.__importTemplateJson(" + JSONObject.quote(text) + ")";
                runOnUiThread(() -> {
                    if (!isFinishing() && !isDestroyed()) webView.evaluateJavascript(js, null);
                });
            } catch (IOException | RuntimeException e) { showBackupMessage("无法读取模板，请选择 256 KB 以内的 UTF-8 JSON"); }
        });
    }

    private void readBackup(Uri uri) {
        BACKUP_IO.execute(() -> {
            try (InputStream stream = getContentResolver().openInputStream(uri)) {
                String json = HealthBackup.read(this, stream);
                String js = "window.__importBackupJson && window.__importBackupJson(" + JSONObject.quote(json) + ")";
                runOnUiThread(() -> {
                    if (!isFinishing() && !isDestroyed()) webView.evaluateJavascript(js, null);
                });
            } catch (IOException | JSONException | RuntimeException error) {
                showBackupMessage("无法读取完整备份，请检查文件和附件后重试");
            }
        });
    }

    // ---- 应用内更新实现：下载到 cache/update/ → ApkProvider → 系统安装器 ----
    private static class UpdateCancelledException extends Exception {}

    // v5.4：把下载状态回传给 WebView 的「正在更新」弹窗；payload 走 JSON 字符串避免转义问题。
    private void emitUpdateState(int session, String phase, long bytes, long total, long speed, String message) {
        if (session != 0 && session != updateSession) return;
        JSONObject o = new JSONObject();
        try {
            o.put("phase", phase);
            o.put("bytes", bytes);
            o.put("total", total);
            o.put("speed", speed);
            o.put("message", message == null ? "" : message);
            o.put("fileName", updateFileName);
            o.put("versionName", updateVersionName);
        } catch (Exception ignored) { }
        final String payload = o.toString();
        runOnUiThread(() -> {
            if (isFinishing() || isDestroyed()) return;
            String js = "window.__atlasUpdateProgress && window.__atlasUpdateProgress(" + JSONObject.quote(payload) + ")";
            try { webView.evaluateJavascript(js, null); } catch (Exception ignored) { }
        });
    }

    private void doDownloadApk(String url, String fileName, int session) {
        HttpURLConnection conn = null;
        File tmp = null;
        try {
            File dir = ApkProvider.dir(this);
            tmp = new File(dir, "update-" + session + ".tmp");
            if (tmp.exists()) tmp.delete();
            if (updateCancelled || session != updateSession) throw new UpdateCancelledException();
            conn = (HttpURLConnection) new URL(url).openConnection();
            updateConn = conn;
            conn.setInstanceFollowRedirects(true);
            conn.setConnectTimeout(15000);
            conn.setReadTimeout(30000);
            conn.setRequestProperty("User-Agent", "GymPlanner-Android");
            int code = conn.getResponseCode();
            if (code != 200) throw new Exception("HTTP " + code);
            long expected = conn.getContentLengthLong();
            if (expected < 0) expected = 0;
            updateTotal = expected;
            updateBytes = 0;
            emitUpdateState(session, "downloading", 0, expected, 0, "");
            InputStream in = conn.getInputStream();
            FileOutputStream fos = new FileOutputStream(tmp);
            byte[] buf = new byte[16384];
            int n;
            long total = 0;
            long lastEmit = 0;
            long lastBytes = 0;
            while ((n = in.read(buf)) > 0) {
                if (updateCancelled || session != updateSession) throw new UpdateCancelledException();
                fos.write(buf, 0, n);
                total += n;
                updateBytes = total;
                long now = System.currentTimeMillis();
                if (now - lastEmit >= 160 || (expected > 0 && total >= expected)) {
                    long speed = (lastEmit > 0 && now > lastEmit && total > lastBytes)
                            ? (total - lastBytes) * 1000 / (now - lastEmit) : 0;
                    emitUpdateState(session, "downloading", total, expected, speed, "");
                    lastEmit = now;
                    lastBytes = total;
                }
            }
            fos.flush();
            fos.close();
            in.close();
            if (updateCancelled || session != updateSession) throw new UpdateCancelledException();
            if (total < 20000) throw new Exception("安装包不完整");
            if (expected > 0 && total != expected) throw new Exception("安装包大小不一致");
            updateBytes = total;
            if (expected <= 0) updateTotal = total;
            emitUpdateState(session, "verifying", total, updateTotal, 0, "");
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
            if (updateCancelled || session != updateSession) throw new UpdateCancelledException();
            emitUpdateState(session, "installer", total, updateTotal, 0, "");
            launchInstaller(apk, session);
        } catch (final UpdateCancelledException e) {
            try { if (tmp != null && tmp.exists()) tmp.delete(); } catch (Exception ignored) { }
            emitUpdateState(session, "cancelled", updateBytes, updateTotal, 0, "");
        } catch (final Exception e) {
            try { if (tmp != null && tmp.exists()) tmp.delete(); } catch (Exception ignored) { }
            boolean cancelled = updateCancelled || session != updateSession;
            if (cancelled) {
                emitUpdateState(session, "cancelled", updateBytes, updateTotal, 0, "");
            } else {
                String msg = e.getMessage();
                if (msg == null || msg.isEmpty()) msg = "下载失败，请检查网络后重试";
                emitUpdateState(session, "error", updateBytes, updateTotal, 0, msg);
            }
        } finally {
            if (conn != null) conn.disconnect();
            if (updateConn == conn) updateConn = null;
        }
    }

    private static String safeApkName(String name) {
        String s = (name == null || name.length() == 0) ? "GymPlanner-update.apk" : name;
        s = s.replaceAll("[^A-Za-z0-9._-]", "_");
        if (!s.toLowerCase().endsWith(".apk")) s = s + ".apk";
        return s;
    }

    private void launchInstaller(File apk, int session) {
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
                    emitUpdateState(session, "error", updateBytes, updateTotal, 0, "无法启动安装器：" + e.getMessage());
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
        if (req == PlanFolder.REQUEST) {
            planFolder.result(res, data);
            return;
        }
        if (req == REQUEST_TEMPLATE) {
            if (res == RESULT_OK && data != null && data.getData() != null) readTemplate(data.getData());
            return;
        }
        if (req == RecordShareExport.REQUEST_SAVE) {
            recordShare.saveResult(res, data);
            return;
        }
        if (req == HealthPhotoChooser.REQUEST) {
            healthPhotos.result(res, data);
            return;
        }
        if (req == HealthMediaActions.PICK) {
            healthMedia.pickResult(res, data);
            return;
        }
        if (req == HealthMediaActions.RECEIPTS) {
            healthMedia.receiptsResult(res, data);
            return;
        }
        if (req == HealthMediaActions.MOVE) {
            healthMedia.moveResult(res);
            return;
        }
        if (req == REQ_PICK && res == RESULT_OK && data != null && data.getData() != null) {
            readBackup(data.getData());
        }
    }
}
