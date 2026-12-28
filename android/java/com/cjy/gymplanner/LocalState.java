package com.cjy.gymplanner;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Collections;
import java.util.HashSet;
import java.util.Map;
import java.util.Set;

/** Stores large JSON records privately and preserves the existing JavaScript bridge contract. */
final class LocalState {
    static final int MAX_BYTES = 32 * 1024 * 1024;
    private static final Object LOCK = HealthMedia.LOCK;
    private static final String STATE = "state";
    private static final String RESTORE = "stateBeforeRestore";
    private final File directory;
    private final Context context;
    private final SharedPreferences legacy;

    LocalState(Context context, SharedPreferences legacy) {
        this.context = context.getApplicationContext();
        directory = context.getNoBackupFilesDir();
        this.legacy = legacy;
        synchronized (LOCK) {
            pending(STATE).delete();
            pending(RESTORE).delete();
        }
    }

    String load() {
        synchronized (LOCK) {
            String current = migratedRead(STATE);
            try {
                HealthMedia.prune(context, HealthMedia.references(current).keySet(),
                        HealthMedia.references(migratedRead(RESTORE)).keySet(), Collections.emptySet());
            } catch (JSONException | IOException | IllegalStateException ignored) {
                // Keep the media when either index is unavailable.
            }
            return current;
        }
    }

    String restorePoint() { return migratedRead(RESTORE); }

    Set<String> originalLinks() throws Exception {
        Set<String> links = new HashSet<>();
        String raw = read(STATE);
        if (raw.isEmpty()) return links;
        org.json.JSONArray records = new JSONObject(raw).optJSONArray("health");
        if (records != null) for (int i=0;i<records.length();i++) {
            JSONObject row = records.getJSONObject(i);
            org.json.JSONArray photos = row.optJSONArray("photos");
            if (photos == null) continue;
            for (int j=0;j<photos.length();j++) {
                JSONObject ref = photos.getJSONObject(j);
                if ("original".equals(ref.optString("quality")))
                    links.add(row.getString("kind")+"/"+row.getString("id")+"/"+ref.getString("sha256"));
            }
        }
        return links;
    }

    private String migratedRead(String key) {
        synchronized (LOCK) {
            String before = read(key);
            try {
                String after = HealthMedia.migrate(context, before);
                if (!after.equals(before)) write(key, encode(after));
                return after;
            } catch (Exception error) {
                throw new IllegalStateException("photo migration unavailable", error);
            }
        }
    }

    boolean save(String json) {
        return writeState(json, "", false);
    }

    boolean replace(String json, String original) {
        return writeState(json, original, true);
    }

    private boolean writeState(String json, String original, boolean restoring) {
        synchronized (LOCK) {
            try {
                String migrated = HealthMedia.migrate(context, json);
                byte[] body = encode(migrated);
                Map<String, JSONObject> next = HealthMedia.references(migrated);
                for (Map.Entry<String, JSONObject> entry : next.entrySet()) {
                    File media = HealthMedia.file(context, entry.getKey());
                    if (!media.isFile() || media.length() != entry.getValue().getLong("bytes")) {
                        throw new IOException("photo unavailable");
                    }
                }
                Set<String> deleted = new HashSet<>();
                Set<String> keepRollback = null;
                if (restoring) {
                    keepRollback = preserveRestorePoint(original);
                } else {
                    String before = migratedRead(STATE);
                    deleted.addAll(HealthMedia.references(before).keySet());
                    deleted.removeAll(next.keySet());
                    String rollback = readableRestorePoint();
                    if (rollback != null) {
                        String cleaned = HealthMedia.withoutDeleted(rollback, before, migrated, deleted);
                        if (!cleaned.equals(rollback)) write(RESTORE, encode(cleaned));
                        keepRollback = HealthMedia.references(cleaned).keySet();
                    }
                }
                write(STATE, body);
                if (keepRollback != null) HealthMedia.prune(context, next.keySet(), keepRollback, deleted);
                return true;
            } catch (Exception error) {
                return false;
            }
        }
    }

    private String readableRestorePoint() {
        try {
            String json = migratedRead(RESTORE);
            HealthMedia.references(json);
            return json;
        } catch (Exception error) { return null; }
    }

    private Set<String> preserveRestorePoint(String original) throws IOException {
        String backup = original;
        if (backup == null || backup.isEmpty()) {
            try { backup = read(STATE); }
            catch (IllegalStateException failure) {
                File damaged = file(STATE);
                if (!damaged.isFile()) throw new IOException("cannot preserve prior state", failure);
                try (java.io.InputStream input = new java.io.FileInputStream(damaged)) {
                    writeRawRestorePoint(input);
                }
                return null;
            }
        }
        if (backup.isEmpty()) {
            String existing = readableRestorePoint();
            return existing == null ? null : rollbackReferences(existing);
        }
        String index;
        try { index = HealthMedia.migrate(context, backup); }
        catch (Exception badMedia) { index = backup; }
        write(RESTORE, encode(index));
        return rollbackReferences(index);
    }

    private Set<String> rollbackReferences(String json) {
        try { return HealthMedia.references(json).keySet(); }
        catch (Exception error) { return null; }
    }

    private void writeRawRestorePoint(java.io.InputStream input) throws IOException {
        File pending = pending(RESTORE);
        try {
            try (FileOutputStream output = new FileOutputStream(pending)) {
                HealthMedia.copy(input, output, HealthMedia.MAX_STORAGE);
                output.getFD().sync();
            }
            Files.move(pending.toPath(), file(RESTORE).toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally { pending.delete(); }
    }

    private String read(String key) {
        synchronized (LOCK) {
            File file = file(key);
            if (!file.exists()) return legacy.getString(key, "");
            try {
                if (!file.isFile() || file.length() > MAX_BYTES) throw new IOException("invalid state file");
                return new String(Files.readAllBytes(file.toPath()), StandardCharsets.UTF_8);
            } catch (IOException | SecurityException error) {
                throw new IllegalStateException("local records unavailable", error);
            }
        }
    }

    private void write(String key, byte[] body) throws IOException {
        File pending = pending(key);
        try {
            try (FileOutputStream stream = new FileOutputStream(pending)) {
                stream.write(body);
                stream.getFD().sync();
            }
            Files.move(pending.toPath(), file(key).toPath(), StandardCopyOption.ATOMIC_MOVE,
                    StandardCopyOption.REPLACE_EXISTING);
        } finally {
            pending.delete();
        }
        if (legacy.contains(key)) legacy.edit().remove(key).apply();
    }

    private File file(String key) {
        return new File(directory, key + ".json");
    }

    private File pending(String key) {
        return new File(directory, key + ".json.pending");
    }

    private static byte[] encode(String text) throws IOException {
        if (text == null || text.isEmpty() || text.length() > MAX_BYTES) throw new IOException("invalid state size");
        byte[] body = text.getBytes(StandardCharsets.UTF_8);
        if (body.length > MAX_BYTES) throw new IOException("state too large");
        return body;
    }
}
