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
import java.io.InputStream;
import java.io.OutputStream;
import java.io.FileInputStream;
import java.io.ByteArrayOutputStream;
import java.security.MessageDigest;
import java.util.Map;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Set;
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
    private static final Pattern MEDIA = Pattern.compile("atlas-media-[0-9a-f]{64}[.]bin");
    private static final int KEEP = 7;
    private static final int MAX_BYTES = 16 * 1024 * 1024;
    private static final List<String> HEALTH_FLAGS = Arrays.asList("weight", "measure", "meal", "mealPhotos", "progressPhotos");
    private static final String PLANS_FLAG = "plans";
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
    private boolean pendingChecked;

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
            flags.put(PLANS_FLAG, supported() && flagFile(PLANS_FLAG).isFile());
        } catch (JSONException ignored) { }
        return flags;
    }

    synchronized boolean setHealthFlag(String kind, boolean enable) {
        if (!supported() || !(HEALTH_FLAGS.contains(kind) || PLANS_FLAG.equals(kind))) return false;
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
                if (!pendingChecked) {
                    cleanInterruptedRows();
                    pendingChecked = true;
                }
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
            List<SnapshotFile> history = ownedSnapshots(resolver);
            List<SnapshotFile> remove = ownedFiles(resolver, MEDIA);
            // Preserve content still shared through another category, even if the next export is delayed.
            if (enabled() && !history.isEmpty()) {
                try {
                    JSONObject previous = new JSONObject(new String(readIndex(resolver,history.get(0).uri),StandardCharsets.UTF_8));
                    JSONArray records = previous.optJSONArray("health");
                    Set<String> keep = new HashSet<>();
                    JSONObject flags = healthFlags();
                    if (records != null) for (int i=0;i<records.length();i++) {
                        JSONObject row = records.getJSONObject(i);
                        String kind = row.getString("kind");
                        if (!(("meal".equals(kind) && flags.optBoolean("mealPhotos")) ||
                                ("progress".equals(kind) && flags.optBoolean("progressPhotos")))) continue;
                        JSONArray photos = row.optJSONArray("photos");
                        if (photos != null) for (int j=0;j<photos.length();j++) {
                            keep.add("atlas-media-" + photos.getJSONObject(j).getString("sha256") + ".bin");
                        }
                    }
                    remove.removeIf(file -> keep.contains(file.name));
                } catch (Exception unknown) { /* A failed read cannot authorize a file. */ }
            }
            boolean ok = cleanup(resolver, history, 0);
            ok &= cleanup(resolver, remove, 0);
            return ok && healthPurge.delete();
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

    // Only this single writer creates pending rows under the dedicated directory.
    @SuppressWarnings("deprecation")
    private void cleanInterruptedRows() throws IOException {
        ContentResolver resolver = context.getContentResolver();
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        List<SnapshotFile> unfinished = new ArrayList<>();
        String[] columns = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.OWNER_PACKAGE_NAME, MediaStore.MediaColumns.IS_PENDING};
        try (Cursor cursor = resolver.query(MediaStore.setIncludePending(collection), columns,
                MediaStore.MediaColumns.RELATIVE_PATH + " = ? AND " + MediaStore.MediaColumns.IS_PENDING + " = 1",
                new String[]{DIRECTORY}, null)) {
            if (cursor == null) throw new IOException("cannot inspect interrupted writes");
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (name == null || cursor.getLong(3) != 1 || !context.getPackageName().equals(cursor.getString(2))) continue;
                name = name.replaceFirst("^\\.pending-[0-9]+-", "");
                if (MEDIA.matcher(name).matches() || SNAPSHOT.matcher(name).matches())
                    unfinished.add(new SnapshotFile(name, ContentUris.withAppendedId(collection,cursor.getLong(0))));
            }
        }
        if (!cleanup(resolver, unfinished, 0)) throw new IOException("pending cleanup failed");
    }

    private List<SnapshotFile> ownedSnapshots(ContentResolver resolver) throws IOException {
        return ownedFiles(resolver, SNAPSHOT);
    }

    private List<SnapshotFile> ownedFiles(ContentResolver resolver, Pattern pattern) throws IOException {
        Uri collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
        List<SnapshotFile> files = new ArrayList<>();
        String[] columns = {MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME,
                MediaStore.MediaColumns.OWNER_PACKAGE_NAME};
        try (Cursor cursor = resolver.query(collection, columns, MediaStore.MediaColumns.RELATIVE_PATH + " = ?",
                new String[]{DIRECTORY}, MediaStore.MediaColumns.DISPLAY_NAME + " DESC")) {
            if (cursor == null) throw new IOException("snapshot directory unavailable");
            while (cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (name != null && pattern.matcher(name).matches() &&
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
        if (!"form-atlas-training/2".equals(root.getString("format"))) return false;
        JSONObject grants = root.getJSONObject("grants");
        for (String key : HEALTH_FLAGS) if (grants.getBoolean(key) != flags.optBoolean(key)) return false;
        Object planGrant = grants.opt(PLANS_FLAG);
        boolean sharePlans = Boolean.TRUE.equals(planGrant);
        if ((planGrant != null && !(planGrant instanceof Boolean)) ||
                sharePlans != flags.optBoolean(PLANS_FLAG) || sharePlans != root.has(PLANS_FLAG) ||
                (sharePlans && root.optJSONArray(PLANS_FLAG) == null)) return false;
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

    private static final class Index {
        final Map<String,Integer> media = new HashMap<>();
        final Set<String> records = new HashSet<>();
        final Set<String> links = new HashSet<>();

        Index(JSONObject root) throws Exception {
            JSONArray logs = root.optJSONArray("logs");
            if (logs != null) for (int i=0; i<logs.length(); i++) {
                JSONObject log = logs.getJSONObject(i);
                // Treat edits as private replacements too. Preserve duplicate-session multiplicity.
                String key = "training/" + digest(log.toString().getBytes(StandardCharsets.UTF_8));
                int occurrence = 0;
                while (!records.add(key + "/" + occurrence)) occurrence++;
            }
            JSONArray plans = root.optJSONArray(PLANS_FLAG);
            if (plans != null) for (int i=0; i<plans.length(); i++) {
                JSONObject plan = plans.getJSONObject(i);
                records.add("plan/" + digest(plan.toString().getBytes(StandardCharsets.UTF_8)));
            }
            if (!root.has("health")) return;
            JSONArray recordsJson = root.getJSONArray("health");
            for (int i=0; i<recordsJson.length(); i++) {
                JSONObject entry = recordsJson.getJSONObject(i);
                String id = entry.getString("kind") + "/" + entry.getString("id");
                records.add(id);
                if (!entry.has("photos")) continue;
                JSONArray photos = entry.getJSONArray("photos");
                for (int j=0; j<photos.length(); j++) {
                    JSONObject photo = photos.getJSONObject(j);
                    String hash = photo.getString("sha256");
                    int size = photo.getInt("bytes");
                    if (!hash.matches("[a-f0-9]{64}") || size < 1 || size > 32*1024*1024 ||
                            (media.containsKey(hash) && media.get(hash) != size)) {
                        throw new IOException("invalid media reference");
                    }
                    media.put(hash,size);
                    links.add(id + "/" + hash);
                }
            }
        }
    }

    private static String hex(byte[] bytes) {
        StringBuilder result = new StringBuilder();
        for (byte b : bytes) result.append(Integer.toHexString(256 + (b & 255)).substring(1));
        return result.toString();
    }

    private static String digest(byte[] bytes) throws Exception {
        return hex(MessageDigest.getInstance("SHA-256").digest(bytes));
    }

    private static byte[] readIndex(ContentResolver resolver, Uri uri) throws Exception {
        try (InputStream in = resolver.openInputStream(uri)) {
            if (in == null) throw new IOException("index unavailable");
            ByteArrayOutputStream buffer = new ByteArrayOutputStream();
            byte[] block = new byte[16384];
            int n;
            while ((n = in.read(block)) != -1) {
                if (buffer.size() + n > MAX_BYTES) throw new IOException("oversized index");
                buffer.write(block,0,n);
            }
            return buffer.toByteArray();
        }
    }

    // Verify the actual published bytes, not a cached count or a timestamp.
    synchronized boolean photoEnabled(String kind) {
        return enabled() && ("meal".equals(kind) || "progress".equals(kind)) &&
                healthFlags().optBoolean(kind + "Photos");
    }

    synchronized Set<String> confirmedLinks(String snapshotSha256) {
        Set<String> none = java.util.Collections.emptySet();
        if (!enabled() || running || healthPurge.isFile() || !"saved".equals(status.getString("phase","")) ||
                !status.getString("contentDigest","").equals(snapshotSha256)) return none;
        try {
            ContentResolver resolver = context.getContentResolver();
            SnapshotFile latest = ownedSnapshots(resolver).get(0);
            if (!latest.name.equals(status.getString("latestName",""))) return none;
            byte[] bytes = readIndex(resolver, latest.uri);
            String json = new String(bytes, StandardCharsets.UTF_8);
            return digest(bytes).equals(snapshotSha256) && validHealthProjection(json, healthFlags())
                    ? new Index(new JSONObject(json)).links : none;
        } catch (Exception e) { return none; }
    }

    private static void copyChecked(InputStream in, OutputStream out, int size, String expected) throws Exception {
        if (in == null) throw new IOException("media unavailable");
        MessageDigest digest = MessageDigest.getInstance("SHA-256");
        int total = 0, n;
        byte[] block = new byte[65536];
        while ((n = in.read(block)) != -1) {
            if ((total += n) > size) throw new IOException("media grew");
            digest.update(block,0,n);
            if (out != null) out.write(block,0,n);
        }
        if (total != size || !hex(digest.digest()).equals(expected)) throw new IOException("media mismatch");
    }

    private void writeRow(ContentResolver resolver, int token, String name, byte[] index,
                          String hash, int size) throws Exception {
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, index == null ? "application/octet-stream" : "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, DIRECTORY);
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri row = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (row == null) throw new IOException("creation failed");
        boolean published = false;
        try {
            try (Cursor cursor = resolver.query(row, new String[]{MediaStore.MediaColumns.DISPLAY_NAME},
                    null, null, null)) {
                if (cursor == null || !cursor.moveToFirst() || !name.equals(cursor.getString(0))) {
                    throw new IOException("name collision");
                }
            }
            ParcelFileDescriptor descriptor = resolver.openFileDescriptor(row, "w");
            if (descriptor == null) throw new IOException("stream unavailable");
            try (ParcelFileDescriptor.AutoCloseOutputStream output =
                         new ParcelFileDescriptor.AutoCloseOutputStream(descriptor)) {
                if (index != null) output.write(index);
                else try (InputStream in = new FileInputStream(HealthMedia.file(context,hash))) {
                    copyChecked(in,output,size,hash);
                }
                output.getFD().sync();
            }
            synchronized (this) {
                if (token != generation || !enabled() || queued != null) throw new IOException("superseded");
                values.clear();
                values.put(MediaStore.MediaColumns.IS_PENDING, 0);
                if (resolver.update(row, values, null, null) != 1) throw new IOException("publish failed");
                published = true;
            }
        } finally {
            if (!published) resolver.delete(row, null, null);
        }
    }

    private boolean publish(String snapshot, int token, boolean force, JSONObject flags) throws Exception {
        if (snapshot.length() > MAX_BYTES) throw new IOException("snapshot too large");
        byte[] bytes = snapshot.getBytes(StandardCharsets.UTF_8);
        if (bytes.length > MAX_BYTES || !validHealthProjection(snapshot, flags))
            throw new IOException("invalid or unauthorized snapshot");
        Index next = new Index(new JSONObject(snapshot));
        ContentResolver resolver = context.getContentResolver();
        List<SnapshotFile> older = ownedSnapshots(resolver);
        String previous = status.getString("latestName", "");
        String latest = older.isEmpty() ? "" : older.get(0).name;
        String hash = digest(bytes);
        boolean same = false;
        // Keep history for additions. A removal invalidates older snapshots that could restore a deleted row or link.
        List<SnapshotFile> invalid = new ArrayList<>();
        for (SnapshotFile old : older) {
            try {
                byte[] priorBytes = readIndex(resolver, old.uri);
                if (!force && old.name.equals(previous) && old.name.equals(latest) &&
                        hash.equals(status.getString("projectionDigest", "")) &&
                        digest(priorBytes).equals(status.getString("contentDigest", ""))) same = true;
                JSONObject prior = new JSONObject(new String(priorBytes,StandardCharsets.UTF_8));
                if (prior.has("health") && !"form-atlas-training/2".equals(prior.getString("format"))) {
                    invalid.add(old);
                    continue;
                }
                Index priorIndex = new Index(prior);
                if (!next.records.containsAll(priorIndex.records) || !next.links.containsAll(priorIndex.links))
                    invalid.add(old);
            } catch (Exception unreadable) {
                // A corrupt file owned by this app cannot be used for rollback or block a corrected index.
                invalid.add(old);
            }
        }
        Map<String,SnapshotFile> found = new HashMap<>();
        List<SnapshotFile> obsolete = new ArrayList<>();
        for (SnapshotFile file : ownedFiles(resolver,MEDIA)) {
            String key = file.name.substring(12,76);
            if (!next.media.containsKey(key)) obsolete.add(file);
            else found.put(key,file);
        }
        boolean clean = true;
        try {
            for (Map.Entry<String,Integer> entry : next.media.entrySet()) {
                String key = entry.getKey();
                SnapshotFile file = found.get(key);
                if (file != null) {
                    try (InputStream in = resolver.openInputStream(file.uri)) {
                        copyChecked(in,null,entry.getValue(),key);
                        continue;
                    } catch (IOException corrupt) {
                        try (InputStream in = new FileInputStream(HealthMedia.file(context,key))) {
                            copyChecked(in,null,entry.getValue(),key);
                        }
                        if (resolver.delete(file.uri,null,null) != 1) throw corrupt;
                    }
                }
                writeRow(resolver,token,"atlas-media-"+key+".bin",null,key,entry.getValue());
            }
            if (!same) {
                String name = nextName(latest.compareTo(previous) > 0 ? latest : previous, System.currentTimeMillis());
                // Unique per publication: an old receipt cannot confirm a re-grant of identical data.
                if (!snapshot.startsWith("{")) throw new IOException("invalid projection");
                byte[] published = ("{\"publication\":\"" + java.util.UUID.randomUUID() + "\"," +
                        snapshot.substring(1)).getBytes(StandardCharsets.UTF_8);
                if (published.length > MAX_BYTES) throw new IOException("index too large");
                writeRow(resolver,token,name,published,null,0);
                status.edit().putString("latestName",name).putString("contentDigest",digest(published))
                        .putString("projectionDigest",hash)
                        .putString("successAt", format("yyyy-MM-dd HH:mm:ss", System.currentTimeMillis())).apply();
            }
        } finally {
            // Even a failed replacement must not leave revoked records or removed media available.
            clean = cleanup(resolver,invalid,0);
            clean &= cleanup(resolver,obsolete,0);
        }
        older.removeAll(invalid);
        return cleanup(resolver, older, same ? KEEP : KEEP-1) && clean;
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
