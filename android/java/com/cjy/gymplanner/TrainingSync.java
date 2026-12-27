package com.cjy.gymplanner;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.provider.MediaStore;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/** Writes the app's read-only transfer format while local, device-specific consent is active. */
final class TrainingSync {
    private static final String DIRECTORY = "Download/AtlasTraining/";
    private static final String PREFIX = "健身计划自动备份_";
    private static final Pattern SNAPSHOT = Pattern.compile(PREFIX + "[0-9]{8}_[0-9]{6}\\.json");
    private static final int KEEP = 7;
    private static final int MAX_BYTES = 16 * 1024 * 1024;
    private static final List<String> HEALTH_FLAGS = Arrays.asList("weight", "measure", "meal", "mealPhotos", "progressPhotos");
    private static TrainingSync instance;

    static synchronized TrainingSync get(Context context) {
        if (instance == null) instance = new TrainingSync(context.getApplicationContext());
        return instance;
    }

    private final Context context;
    private final File consent;
    private final File healthManaged;
    private final File healthPurge;
    private final SharedPreferences status;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private int generation;
    private int activeGeneration = -1;
    private boolean running;
    private String queued;
    private boolean queuedForce;
    private boolean queuedPurge;

    private TrainingSync(Context context) {
        this.context = context;
        consent = new File(context.getNoBackupFilesDir(), "training-sync-enabled");
        healthManaged = new File(context.getNoBackupFilesDir(), "health-sync-managed");
        healthPurge = new File(context.getNoBackupFilesDir(), "health-sync-purge");
        status = context.getSharedPreferences("training-sync-status", Context.MODE_PRIVATE);
        if (supported() && healthPurge.isFile()) {
            queuedPurge = true;
            scheduleDrain();
        }
    }

    private boolean supported() {
        return Build.VERSION.SDK_INT >= 29;
    }

    private boolean enabled() {
        return supported() && consent.isFile();
    }

    synchronized boolean setEnabled(boolean enable) {
        if (!supported()) return false;
        if (enabled() == enable) return true;
        try {
            if (!enable) markHealthPurge();
            boolean changed = enable ? consent.createNewFile() : consent.delete();
            if (!changed) return false;
        } catch (IOException | SecurityException ignored) {
            return false;
        }
        consentChanged();
        return true;
    }

    synchronized String healthFlagsJson() {
        return healthFlags().toString();
    }

    private JSONObject healthFlags() {
        JSONObject flags = new JSONObject();
        try {
            for (String kind : HEALTH_FLAGS) flags.put(kind, supported() && flagFile(kind).isFile());
        } catch (JSONException ignored) { }
        return flags;
    }

    synchronized boolean setHealthFlag(String kind, boolean enable) {
        if (!supported() || kind == null || !HEALTH_FLAGS.contains(kind)) return false;
        File flag = flagFile(kind);
        if (flag.isFile() == enable) return true;
        try {
            if (enable) {
                if (!healthManaged.isFile() && !healthManaged.createNewFile()) return false;
            } else {
                markHealthPurge();
            }
            if (!(enable ? flag.createNewFile() : flag.delete())) return false;
        } catch (IOException | SecurityException error) {
            return false;
        }
        consentChanged();
        return true;
    }

    private File flagFile(String kind) {
        return new File(context.getNoBackupFilesDir(), "health-sync-" + kind);
    }

    private void markHealthPurge() throws IOException {
        if (healthManaged.isFile() && !healthPurge.isFile() && !healthPurge.createNewFile()) {
            throw new IOException("health cleanup scheduling failed");
        }
    }

    private void consentChanged() {
        generation++;
        queued = null;
        status.edit().remove("phase").remove("attemptAt").apply();
        if (healthPurge.isFile()) {
            queuedPurge = true;
            scheduleDrain();
        }
    }

    synchronized String statusJson() {
        try {
            JSONObject result = new JSONObject();
            result.put("supported", supported());
            result.put("enabled", enabled());
            result.put("phase", queued != null || queuedPurge || activeGeneration == generation
                    ? "pending" : healthPurge.isFile() ? "cleanup" : status.getString("phase", ""));
            result.put("attemptAt", status.getString("attemptAt", ""));
            result.put("successAt", status.getString("successAt", ""));
            return result.toString();
        } catch (JSONException ignored) {
            return "{}";
        }
    }

    synchronized boolean request(String projected, boolean force) {
        if (!enabled() || projected == null || projected.isEmpty()) return false;
        queued = projected;
        queuedForce = force;
        scheduleDrain();
        return true;
    }

    synchronized boolean retryHealthCleanup() {
        if (!supported() || !healthPurge.isFile()) return false;
        queuedPurge = true;
        scheduleDrain();
        return true;
    }

    private void scheduleDrain() {
        if (!running) {
            running = true;
            executor.execute(this::drain);
        }
    }

    private void drain() {
        while (true) {
            String snapshot;
            boolean force;
            JSONObject flags;
            int requestGeneration;
            synchronized (this) {
                if (queued == null && !queuedPurge) {
                    queued = null;
                    running = false;
                    activeGeneration = -1;
                    return;
                }
                snapshot = queued;
                force = queuedForce;
                queued = null;
                queuedPurge = false;
                flags = healthFlags();
                requestGeneration = generation;
                activeGeneration = requestGeneration;
            }
            String attemptAt = format("yyyy-MM-dd HH:mm:ss", System.currentTimeMillis());
            String phase;
            try {
                if (!purgeRevokedSnapshots(requestGeneration)) {
                    phase = "cleanup";
                } else if (snapshot != null) {
                    phase = publish(snapshot, requestGeneration, force, flags) ? "saved" : "cleanup";
                } else {
                    phase = "";
                }
            } catch (Exception ignored) {
                phase = "error";
            }
            synchronized (this) {
                if (requestGeneration == generation) {
                    status.edit().putString("phase", phase).putString("attemptAt", attemptAt).apply();
                }
                activeGeneration = -1;
            }
        }
    }

    private synchronized boolean purgeRevokedSnapshots(int requestGeneration) {
        if (requestGeneration != generation) return false;
        if (!healthPurge.isFile()) return true;
        try {
            ContentResolver resolver = context.getContentResolver();
            return cleanup(resolver, ownedSnapshots(resolver), 0) && healthPurge.delete();
        } catch (IOException | RuntimeException error) {
            return false;
        }
    }

    private static final class SnapshotFile {
        final String name;
        final Uri uri;

        SnapshotFile(String name, Uri uri) {
            this.name = name;
            this.uri = uri;
        }
    }

    private List<SnapshotFile> ownedSnapshots(ContentResolver resolver) throws IOException {
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        List<SnapshotFile> files = new ArrayList<>();
        String[] columns = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.OWNER_PACKAGE_NAME};
        try (Cursor cursor = resolver.query(collection, columns, MediaStore.MediaColumns.RELATIVE_PATH + " = ?",
                new String[]{DIRECTORY}, MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
            if (cursor == null) throw new IOException("snapshot directory unavailable");
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (name != null && SNAPSHOT.matcher(name).matches() &&
                        context.getPackageName().equals(cursor.getString(2))) {
                    files.add(new SnapshotFile(name, ContentUris.withAppendedId(collection, cursor.getLong(0))));
                }
            }
        }
        return files;
    }

    private static boolean cleanup(ContentResolver resolver, List<SnapshotFile> files, int keep) {
        boolean cleaned = true;
        for (int i = keep; i < files.size(); i++) {
            try {
                Uri uri = files.get(i).uri;
                if (resolver.delete(uri, null, null) == 0) {
                    try (Cursor cursor = resolver.query(uri, new String[]{MediaStore.MediaColumns._ID},
                            null, null, null)) {
                        if (cursor == null || cursor.moveToFirst()) cleaned = false;
                    }
                }
            } catch (RuntimeException ignored) {
                cleaned = false;
            }
        }
        return cleaned;
    }

    private static boolean validHealthProjection(String snapshot, JSONObject flags) throws JSONException {
        JSONObject root = new JSONObject(snapshot);
        if (!root.has("health")) return true;
        JSONArray records = root.getJSONArray("health");
        for (int i = 0; i < records.length(); i++) {
            JSONObject record = records.getJSONObject(i);
            switch (record.getString("kind")) {
                case "weight":
                case "measure":
                    if (!flags.optBoolean(record.getString("kind"))) return false;
                    break;
                case "meal":
                    boolean meals = flags.optBoolean("meal");
                    boolean photos = flags.optBoolean("mealPhotos");
                    if ((!meals && !photos) || (!meals && record.has("note")) ||
                            (!photos && record.getJSONArray("photos").length() > 0)) return false;
                    break;
                case "progress":
                    if (!flags.optBoolean("progressPhotos")) return false;
                    break;
                default:
                    return false;
            }
        }
        return true;
    }

    private boolean publish(String snapshot, int requestGeneration, boolean force, JSONObject flags) throws Exception {
        if (snapshot.length() > MAX_BYTES) throw new IOException("snapshot too large");
        byte[] bytes = snapshot.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BYTES || !validHealthProjection(snapshot, flags)) {
            throw new IOException("invalid or unauthorized snapshot");
        }
        ContentResolver resolver = context.getContentResolver();
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        List<SnapshotFile> older = ownedSnapshots(resolver);
        int keep = healthManaged.isFile() ? 1 : KEEP;
        String previous = status.getString("latestName", "");
        String latest = older.isEmpty() ? "" : older.get(0).name;
        String digest = android.util.Base64.encodeToString(
                java.security.MessageDigest.getInstance("SHA-256").digest(bytes), android.util.Base64.NO_WRAP);
        if (!force && !latest.isEmpty() && latest.equals(previous) &&
                digest.equals(status.getString("contentDigest", ""))) return cleanup(resolver, older, keep);
        String name = nextName(latest.compareTo(previous) > 0 ? latest : previous, System.currentTimeMillis());
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, DIRECTORY);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri row = resolver.insert(collection, values);
        if (row == null) throw new IOException("snapshot creation failed");
        boolean published = false;
        try {
            try (Cursor cursor = resolver.query(row, new String[]{MediaStore.MediaColumns.DISPLAY_NAME},
                    null, null, null)) {
                if (cursor == null || !cursor.moveToFirst() || !name.equals(cursor.getString(0))) {
                    throw new IOException("snapshot name collision");
                }
            }
            ParcelFileDescriptor descriptor = resolver.openFileDescriptor(row, "w");
            if (descriptor == null) throw new IOException("snapshot stream unavailable");
            try (ParcelFileDescriptor.AutoCloseOutputStream output =
                         new ParcelFileDescriptor.AutoCloseOutputStream(descriptor)) {
                output.write(bytes);
                output.getFD().sync();
            }
            synchronized (this) {
                if (requestGeneration != generation || !enabled()) return false;
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                if (resolver.update(row, values, null, null) != 1) throw new IOException("snapshot publish failed");
                published = true;
                status.edit().putString("latestName", name).putString("contentDigest", digest)
                        .putString("successAt", format("yyyy-MM-dd HH:mm:ss", System.currentTimeMillis())).apply();
            }
        } finally {
            if (!published) resolver.delete(row, null, null);
        }
        return cleanup(resolver, older, keep - 1);
    }

    static String nextName(String latest, long time) throws IOException {
        // Same-second revisions conflict at the receiver. Keep names increasing and bound clock skew.
        for (int offset = 0; offset <= 30; offset++) {
            String candidate = PREFIX + format("yyyyMMdd_HHmmss", time + offset * 1000L) + ".json";
            if (candidate.compareTo(latest) > 0) return candidate;
        }
        throw new IOException("snapshot clock behind latest");
    }

    private static String format(String pattern, long time) {
        return new SimpleDateFormat(pattern, Locale.ROOT).format(new Date(time));
    }
}
