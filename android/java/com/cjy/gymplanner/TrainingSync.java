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

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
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
    private static TrainingSync instance;

    static synchronized TrainingSync get(Context context) {
        if (instance == null) instance = new TrainingSync(context.getApplicationContext());
        return instance;
    }

    private final Context context;
    private final File consent;
    private final SharedPreferences status;
    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private int generation;
    private int activeGeneration = -1;
    private boolean running;
    private String queued;
    private boolean queuedForce;

    private TrainingSync(Context context) {
        this.context = context;
        consent = new File(context.getNoBackupFilesDir(), "training-sync-enabled");
        status = context.getSharedPreferences("training-sync-status", Context.MODE_PRIVATE);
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
            boolean changed = enable ? consent.createNewFile() : consent.delete();
            if (!changed) return false;
        } catch (IOException | SecurityException ignored) {
            return false;
        }
        generation++;
        queued = null;
        status.edit().remove("phase").remove("attemptAt").apply();
        return true;
    }

    synchronized String statusJson() {
        try {
            JSONObject result = new JSONObject();
            result.put("supported", supported());
            result.put("enabled", enabled());
            result.put("phase", queued != null || activeGeneration == generation
                    ? "pending" : status.getString("phase", ""));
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
        if (!running) {
            running = true;
            executor.execute(this::drain);
        }
        return true;
    }

    private void drain() {
        while (true) {
            String snapshot;
            boolean force;
            int requestGeneration;
            synchronized (this) {
                if (queued == null || !enabled()) {
                    queued = null;
                    running = false;
                    activeGeneration = -1;
                    return;
                }
                snapshot = queued;
                force = queuedForce;
                queued = null;
                requestGeneration = generation;
                activeGeneration = requestGeneration;
            }
            String attemptAt = format("yyyy-MM-dd HH:mm:ss", System.currentTimeMillis());
            String phase;
            try {
                phase = publish(snapshot, requestGeneration, force) ? "saved" : "cleanup";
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

    private boolean publish(String snapshot, int requestGeneration, boolean force) throws Exception {
        byte[] bytes = snapshot.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BYTES) throw new IOException("snapshot too large");
        ContentResolver resolver = context.getContentResolver();
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        List<Uri> older = new ArrayList<>();
        String previous = status.getString("latestName", "");
        String latest = "";
        String[] columns = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.OWNER_PACKAGE_NAME};
        try (Cursor cursor = resolver.query(collection, columns, MediaStore.MediaColumns.RELATIVE_PATH + " = ?",
                new String[]{DIRECTORY}, MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
            if (cursor == null) throw new IOException("snapshot directory unavailable");
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (name == null || !SNAPSHOT.matcher(name).matches()) continue;
                if (context.getPackageName().equals(cursor.getString(2))) {
                    if (name.compareTo(latest) > 0) latest = name;
                    older.add(ContentUris.withAppendedId(collection, cursor.getLong(0)));
                }
            }
        }
        String digest = android.util.Base64.encodeToString(
                java.security.MessageDigest.getInstance("SHA-256").digest(bytes), android.util.Base64.NO_WRAP);
        if (!force && !latest.isEmpty() && latest.equals(previous) &&
                digest.equals(status.getString("contentDigest", ""))) return true;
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
        boolean cleaned = true;
        for (int i = KEEP - 1; i < older.size(); i++) {
            try {
                resolver.delete(older.get(i), null, null);
            } catch (RuntimeException ignored) {
                cleaned = false;
            }
        }
        return cleaned;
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
