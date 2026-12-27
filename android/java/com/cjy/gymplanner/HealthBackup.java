package com.cjy.gymplanner;

import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FilterOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import java.util.zip.ZipOutputStream;

/** Complete backups keep a normal state JSON and one verified payload per content hash. */
final class HealthBackup {
    private static final String STATE = "state.json";
    private static final String COMPLETE = "form-atlas-complete-1";
    private static final String PREFIX = "media/";

    static final class Export {
        final byte[] state;
        final Map<String, JSONObject> media;

        Export(Context context, String json) throws IOException, JSONException {
            String migrated = HealthMedia.migrate(context, json);
            state = migrated.getBytes(StandardCharsets.UTF_8);
            if (state.length < 1 || state.length > LocalState.MAX_BYTES) throw new IOException("invalid backup size");
            media = HealthMedia.references(migrated);
        }

        boolean archive() { return !media.isEmpty(); }

        void write(Context context, OutputStream output) throws IOException {
            if (!archive()) {
                output.write(state);
                return;
            }
            try (ZipOutputStream zip = new ZipOutputStream(new FilterOutputStream(output) {
                @Override public void write(byte[] bytes, int offset, int size) throws IOException { out.write(bytes, offset, size); }
                @Override public void close() throws IOException { flush(); }
            })) {
                zip.putNextEntry(entry(STATE));
                zip.write(state);
                zip.closeEntry();
                zip.setLevel(0);
                for (Map.Entry<String, JSONObject> photo : media.entrySet()) {
                    String sha = photo.getKey();
                    File path = HealthMedia.file(context, sha);
                    if (path.length() != photo.getValue().optLong("bytes") || !sha.equals(HealthMedia.hash(path))) {
                        throw new IOException("backup photo unavailable");
                    }
                    zip.putNextEntry(entry(PREFIX + sha + ".jpg"));
                    try (InputStream input = new FileInputStream(path)) { HealthMedia.copy(input, zip, HealthMedia.MAX_BYTES); }
                    zip.closeEntry();
                }
                zip.putNextEntry(entry(COMPLETE));
                zip.closeEntry();
            }
        }
    }

    private static ZipEntry entry(String name) {
        ZipEntry entry = new ZipEntry(name);
        entry.setTime(315532800000L);
        return entry;
    }

    static String read(Context context, InputStream input) throws IOException, JSONException {
        if (input == null) throw new IOException("backup stream unavailable");
        BufferedInputStream in = new BufferedInputStream(input);
        in.mark(4);
        boolean archive = in.read() == 'P' && in.read() == 'K' && in.read() == 3 && in.read() == 4;
        in.reset();
        if (archive) return readArchive(context, in);
        String raw = readState(in);
        String migrated = HealthMedia.migrate(context, raw);
        if (migrated.equals(raw) && !HealthMedia.references(migrated).isEmpty()) {
            throw new IOException("backup missing photo attachments");
        }
        return migrated;
    }

    static String readState(InputStream input) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        HealthMedia.copy(input, out, LocalState.MAX_BYTES);
        return out.toString(StandardCharsets.UTF_8.name());
    }

    private static String readArchive(Context context, BufferedInputStream in) throws IOException, JSONException {
        Map<String, File> staged = new LinkedHashMap<>();
        try (ZipInputStream zip = new ZipInputStream(in)) {
            ZipEntry entry = zip.getNextEntry();
            if (entry == null || !STATE.equals(entry.getName())) throw new IOException("backup missing state");
            String state = readState(zip);
            zip.closeEntry();
            Map<String, JSONObject> expected = HealthMedia.references(state);
            if (expected.isEmpty()) throw new IOException("empty media archive");
            long total = 0;
            while ((entry = zip.getNextEntry()) != null && !COMPLETE.equals(entry.getName())) {
                String name = entry.getName();
                if (!name.matches("media/[0-9a-f]{64}\\.jpg")) throw new IOException("invalid backup entry");
                String sha = name.substring(PREFIX.length(), PREFIX.length() + 64);
                JSONObject photo = expected.get(sha);
                if (photo == null || staged.containsKey(sha)) throw new IOException("unexpected backup attachment");
                long size = photo.getLong("bytes");
                if (total + size > HealthMedia.MAX_STORAGE) throw new IOException("backup exceeds media capacity");
                File target = HealthMedia.stage(context);
                staged.put(sha, target);
                try (FileOutputStream output = new FileOutputStream(target)) {
                    if (HealthMedia.copy(zip, output, size) != size) throw new IOException("truncated backup photo");
                    output.getFD().sync();
                }
                zip.closeEntry();
                verify(context, target, sha, photo);
                total += size;
            }
            if (entry == null || staged.size() != expected.size() || zip.read() != -1 || zip.getNextEntry() != null) {
                throw new IOException("incomplete backup archive");
            }
            installAttachments(context, staged);
            return state;
        } finally {
            for (File file : staged.values()) file.delete();
        }
    }

    private static void installAttachments(Context context, Map<String, File> staged) throws IOException {
        synchronized (HealthMedia.LOCK) {
            java.util.List<File> added = new java.util.ArrayList<>();
            try {
                for (Map.Entry<String, File> media : staged.entrySet()) {
                    File current = HealthMedia.file(context, media.getKey());
                    if (!current.exists()) added.add(current);
                    HealthMedia.install(context, media.getValue(), media.getKey());
                }
            } catch (IOException | RuntimeException failure) {
                for (File file : added) file.delete();
                throw failure;
            }
        }
    }

    private static void verify(Context context, File file, String sha, JSONObject photo) throws IOException, JSONException {
        if (!sha.equals(HealthMedia.hash(file))) throw new IOException("backup photo checksum mismatch");
        JSONObject actual = HealthMedia.describe(file, sha, photo.getString("quality"));
        if (actual.getInt("width") != photo.getInt("width") || actual.getInt("height") != photo.getInt("height")) {
            throw new IOException("backup photo dimensions mismatch");
        }
        File safe = HealthMedia.stage(context);
        try {
            HealthMedia.sanitize(file, safe);
            if (!sha.equals(HealthMedia.hash(safe))) throw new IOException("backup photo has unsupported metadata");
        } finally { safe.delete(); }
    }
}
