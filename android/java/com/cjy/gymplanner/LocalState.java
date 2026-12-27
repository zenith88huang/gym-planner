package com.cjy.gymplanner;

import android.content.Context;
import android.content.SharedPreferences;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;

/** Stores large JSON records privately and preserves the existing JavaScript bridge contract. */
final class LocalState {
    static final int MAX_BYTES = 32 * 1024 * 1024;
    private static final Object LOCK = new Object();
    private static final String STATE = "state";
    private static final String RESTORE = "stateBeforeRestore";
    private final File directory;
    private final SharedPreferences legacy;

    LocalState(Context context, SharedPreferences legacy) {
        directory = context.getNoBackupFilesDir();
        this.legacy = legacy;
        synchronized (LOCK) {
            pending(STATE).delete();
            pending(RESTORE).delete();
        }
    }

    String load() { return read(STATE); }

    String restorePoint() { return read(RESTORE); }

    boolean save(String json) {
        return replace(json, "");
    }

    boolean replace(String json, String original) {
        synchronized (LOCK) {
            try {
                byte[] body = encode(json);
                if (original != null && !original.isEmpty()) write(RESTORE, encode(original));
                write(STATE, body);
                return true;
            } catch (IOException | SecurityException error) {
                return false;
            }
        }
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
