package com.cjy.gymplanner;

import android.content.Context;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.ImageDecoder;
import android.media.ExifInterface;
import android.os.Build;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.BufferedOutputStream;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.Collections;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

final class HealthMedia {
    static final long MAX_BYTES = 32L * 1024 * 1024;
    static final long MAX_PIXELS = 64_000_000;
    static final long MAX_STORAGE = 2L * 1024 * 1024 * 1024;
    static final Object LOCK = new Object();
    static final Pattern SHA = Pattern.compile("[0-9a-f]{64}");
    private static final String ORIGIN = "https://appassets.androidplatform.net/health-media/";
    private static final String LEGACY_PREFIX = "data:image/jpeg;base64,";
    private static final long DRAFT_GRACE_MS = 60L * 60 * 1000;

    static final class Imported {
        final JSONObject photo;
        final String sourceHash;
        final boolean lossless;

        Imported(JSONObject photo, String sourceHash, boolean lossless) {
            this.photo = photo;
            this.sourceHash = sourceHash;
            this.lossless = lossless;
        }
    }

    static boolean validHash(String sha256) {
        return sha256 != null && SHA.matcher(sha256).matches();
    }

    private static File directory(Context context) {
        return new File(context.getNoBackupFilesDir(), "health-media");
    }

    static File file(Context context, String sha256) {
        if (!validHash(sha256)) throw new IllegalArgumentException("invalid media identity");
        return new File(directory(context), sha256 + ".jpg");
    }

    static File stage(Context context) throws IOException {
        File dir = directory(context);
        if (!dir.isDirectory() && !dir.mkdirs() && !dir.isDirectory()) throw new IOException("media store unavailable");
        return File.createTempFile("pending-", ".tmp", dir);
    }

    static long copy(InputStream in, OutputStream out, long max) throws IOException {
        if (in == null) throw new IOException("file unavailable");
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        for (int n; (n = in.read(buffer)) != -1;) {
            total += n;
            if (total > max) throw new IOException("file too large");
            out.write(buffer, 0, n);
        }
        return total;
    }

    static String digest(InputStream input) throws IOException {
        if (input == null) throw new IOException("file unavailable");
        MessageDigest sha;
        try { sha = MessageDigest.getInstance("SHA-256"); }
        catch (NoSuchAlgorithmException error) { throw new IllegalStateException(error); }
        byte[] buffer = new byte[64 * 1024];
        long total = 0;
        for (int n; (n = input.read(buffer)) != -1;) {
            total += n;
            if (total > MAX_BYTES) throw new IOException("file too large");
            sha.update(buffer, 0, n);
        }
        final char[] hex = "0123456789abcdef".toCharArray();
        StringBuilder result = new StringBuilder(64);
        for (byte value : sha.digest()) result.append(hex[(value & 255) >>> 4]).append(hex[value & 15]);
        return result.toString();
    }

    static String hash(File file) throws IOException {
        try (InputStream in = new FileInputStream(file)) { return digest(in); }
    }

    static Imported ingest(Context context, InputStream source, String quality) throws IOException, JSONException {
        File raw = stage(context);
        File clean = null;
        try {
            try (FileOutputStream out = new FileOutputStream(raw)) { copy(source, out, MAX_BYTES); }
            BitmapFactory.Options options = bounds(raw);
            boolean lossless = !"compact".equals(quality) && "image/jpeg".equals(options.outMimeType);
            clean = stage(context);
            if (lossless) {
                sanitize(raw, clean);
            } else {
                int target = "compact".equals(quality) ? 1600 : Math.max(options.outWidth, options.outHeight);
                if (!"compact".equals(quality) && (long) options.outWidth * options.outHeight * 4 >
                        Math.max(24 * 1024 * 1024L, Runtime.getRuntime().maxMemory() / 2)) {
                    throw new IOException("not enough memory to retain image dimensions");
                }
                File encoded = stage(context);
                try {
                    encode(raw, encoded, target, "compact".equals(quality) ? 84 : 100);
                    sanitize(encoded, clean);
                } finally { encoded.delete(); }
            }
            return new Imported(installNew(context, clean, quality), hash(raw), lossless);
        } finally {
            raw.delete();
            if (clean != null) clean.delete();
        }
    }

    private static int orientation(File photo) throws IOException {
        return new ExifInterface(photo.getPath()).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1);
    }

    static void sanitize(File source, File target) throws IOException {
        int rotation = orientation(source);
        try (InputStream in = new BufferedInputStream(new FileInputStream(source));
             FileOutputStream disk = new FileOutputStream(target);
             OutputStream out = new BufferedOutputStream(disk)) {
            PrivateJpeg.sanitize(in, out, rotation);
            out.flush();
            disk.getFD().sync();
        }
    }

    private static BitmapFactory.Options bounds(File photo) throws IOException {
        if (photo.length() < 4 || photo.length() > MAX_BYTES) throw new IOException("invalid photo size");
        BitmapFactory.Options options = new BitmapFactory.Options();
        options.inJustDecodeBounds = true;
        BitmapFactory.decodeFile(photo.getPath(), options);
        if (options.outWidth < 1 || options.outHeight < 1 ||
                (long) options.outWidth * options.outHeight > MAX_PIXELS) throw new IOException("invalid photo dimensions");
        return options;
    }

    private static Bitmap bitmap(File photo, int target) throws IOException {
        if (Build.VERSION.SDK_INT >= 28) {
            return ImageDecoder.decodeBitmap(ImageDecoder.createSource(photo), (decoder, info, source) -> {
                int width = info.getSize().getWidth(), height = info.getSize().getHeight();
                if (width < 1 || height < 1 || (long) width * height > MAX_PIXELS) {
                    throw new IllegalArgumentException("invalid image dimensions");
                }
                double scale = (double) target / Math.max(width, height);
                if (scale < 1) decoder.setTargetSize(Math.max(1, (int) (width * scale)), Math.max(1, (int) (height * scale)));
                decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
            });
        }
        BitmapFactory.Options original = bounds(photo);
        BitmapFactory.Options options = new BitmapFactory.Options();
        int longest = Math.max(original.outWidth, original.outHeight);
        options.inSampleSize = 1;
        while (longest / options.inSampleSize > target * 2) options.inSampleSize *= 2;
        Bitmap image = BitmapFactory.decodeFile(photo.getPath(), options);
        if (image == null) throw new IOException("photo cannot be decoded");
        int rotate = orientation(photo);
        if (rotate == 1 || rotate == 0) return image;
        android.graphics.Matrix matrix = new android.graphics.Matrix();
        if (rotate == 2 || rotate == 5 || rotate == 7) matrix.postScale(-1, 1);
        if (rotate == 5 || rotate == 6) matrix.postRotate(90);
        if (rotate == 3) matrix.postRotate(180);
        if (rotate == 7 || rotate == 8) matrix.postRotate(270);
        if (rotate == 4) matrix.postScale(1, -1);
        Bitmap upright = Bitmap.createBitmap(image, 0, 0, image.getWidth(), image.getHeight(), matrix, true);
        if (upright != image) image.recycle();
        return upright;
    }

    private static void encode(File photo, File target, int longest, int quality) throws IOException {
        Bitmap image = bitmap(photo, longest);
        int width = image.getWidth(), height = image.getHeight();
        try {
            double scale = (double) longest / Math.max(width, height);
            if (scale < 1) {
                Bitmap smaller = Bitmap.createScaledBitmap(image, Math.max(1, (int) (width * scale)),
                        Math.max(1, (int) (height * scale)), true);
                if (smaller != image) image.recycle();
                image = smaller;
            }
            try (FileOutputStream output = new FileOutputStream(target)) {
                if (!image.compress(Bitmap.CompressFormat.JPEG, quality, output)) throw new IOException("photo encode failed");
                output.getFD().sync();
            }
        } finally { image.recycle(); }
    }

    static JSONObject describe(File photo, String sha, String quality) throws IOException, JSONException {
        BitmapFactory.Options size = bounds(photo);
        if (!"image/jpeg".equals(size.outMimeType)) throw new IOException("invalid JPEG");
        bitmap(photo, 768).recycle();
        return new JSONObject().put("sha256", sha).put("bytes", photo.length())
                .put("width", size.outWidth).put("height", size.outHeight)
                .put("quality", quality);
    }

    private static JSONObject installNew(Context context, File clean, String quality) throws IOException, JSONException {
        String sha = hash(clean);
        JSONObject info = describe(clean, sha, quality);
        install(context, clean, sha);
        return info;
    }

    static void install(Context context, File staged, String sha) throws IOException {
        synchronized (LOCK) {
            File target = file(context, sha);
            if (target.isFile() && target.length() == staged.length() && sha.equals(hash(target))) {
                target.setLastModified(System.currentTimeMillis());
                return;
            }
            File[] files = directory(context).listFiles();
            long used = 0;
            if (files != null) for (File file : files) {
                if (file.getName().matches("[0-9a-f]{64}\\.jpg")) used += file.length();
            }
            if (used - target.length() + staged.length() > MAX_STORAGE) throw new IOException("media store full");
            Files.move(staged.toPath(), target.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        }
    }

    static String migrate(Context context, String json) throws IOException, JSONException {
        if (json == null || json.isEmpty() || !json.contains("base64,")) return json;
        JSONObject state = new JSONObject(json);
        JSONArray records = state.optJSONArray("health");
        boolean changed = false;
        if (records != null) for (int i = 0; i < records.length(); i++) {
            JSONObject record = records.optJSONObject(i);
            JSONArray photos = record == null ? null : record.optJSONArray("photos");
            if (photos == null) continue;
            for (int j = 0; j < photos.length(); j++) {
                Object value = photos.opt(j);
                if (value instanceof String && ((String) value).startsWith(LEGACY_PREFIX)) {
                    byte[] jpeg = Base64.getDecoder().decode(((String) value).substring(LEGACY_PREFIX.length()));
                    try (InputStream input = new ByteArrayInputStream(jpeg)) {
                        photos.put(j, ingest(context, input, "legacy").photo);
                    }
                    changed = true;
                }
            }
        }
        return changed ? state.toString() : json;
    }

    static Map<String, JSONObject> references(String json) throws JSONException, IOException {
        if (json == null || json.isEmpty()) return Collections.emptyMap();
        JSONArray health = new JSONObject(json).optJSONArray("health");
        Map<String, JSONObject> result = new LinkedHashMap<>();
        if (health != null) for (int i = 0; i < health.length(); i++) {
            JSONArray photos = health.getJSONObject(i).optJSONArray("photos");
            if (photos == null) continue;
            for (int j = 0; j < photos.length(); j++) {
                JSONObject photo = photos.getJSONObject(j);
                String sha = photo.optString("sha256");
                int width = photo.optInt("width"), height = photo.optInt("height");
                long bytes = photo.optLong("bytes");
                String quality = photo.optString("quality");
                if (!validHash(sha) || width < 1 || height < 1 || (long) width * height > MAX_PIXELS ||
                        bytes < 4 || bytes > MAX_BYTES || !("original".equals(quality) || "compact".equals(quality) || "legacy".equals(quality))) {
                    throw new IOException("invalid media reference");
                }
                JSONObject prior = result.put(sha, photo);
                if (prior != null && (prior.getLong("bytes") != bytes || prior.getInt("width") != width || prior.getInt("height") != height)) {
                    throw new IOException("conflicting media reference");
                }
            }
        }
        return result;
    }

    private static Map<String, Set<String>> links(String json) throws JSONException {
        Map<String, Set<String>> result = new LinkedHashMap<>();
        if (json == null || json.isEmpty()) return result;
        JSONArray records = new JSONObject(json).optJSONArray("health");
        if (records != null) for (int i = 0; i < records.length(); i++) {
            JSONObject record = records.getJSONObject(i);
            Set<String> photos = new HashSet<>();
            JSONArray list = record.optJSONArray("photos");
            if (list != null) for (int j = 0; j < list.length(); j++) photos.add(list.getJSONObject(j).getString("sha256"));
            result.put(recordKey(record), photos);
        }
        return result;
    }

    private static String recordKey(JSONObject record) {
        return record.optString("kind") + ":" + record.optString("id");
    }

    static String withoutDeleted(String json, String before, String after, Set<String> deleted) throws JSONException {
        if (json == null || json.isEmpty()) return json;
        JSONObject state = new JSONObject(json);
        JSONArray health = state.optJSONArray("health");
        if (health == null || health.length() == 0) return json;
        Map<String, Set<String>> previous = links(before), current = links(after);
        boolean changed = false;
        for (int i = health.length() - 1; i >= 0; i--) {
            JSONObject record = health.getJSONObject(i);
            String key = recordKey(record);
            Set<String> priorLinks = previous.get(key), newLinks = current.get(key);
            if (priorLinks != null && newLinks == null) {
                health.remove(i);
                changed = true;
                continue;
            }
            JSONArray photos = record.optJSONArray("photos");
            if (photos == null) continue;
            int oldCount = photos.length();
            for (int j = photos.length() - 1; j >= 0; j--) {
                JSONObject photo = photos.optJSONObject(j);
                if (photo == null) continue;
                String sha = photo.optString("sha256");
                if (deleted.contains(sha) || (priorLinks != null && priorLinks.contains(sha) && !newLinks.contains(sha))) photos.remove(j);
            }
            if (photos.length() != oldCount) {
                changed = true;
                String kind = record.optString("kind");
                if (photos.length() == 0 && ("progress".equals(kind) ||
                        ("meal".equals(kind) && record.optString("note").trim().isEmpty()))) health.remove(i);
            }
        }
        return changed ? state.toString() : json;
    }

    static void prune(Context context, Set<String> current, Set<String> rollback, Set<String> deleted) {
        File[] files = directory(context).listFiles();
        if (files == null) return;
        Set<String> keep = new HashSet<>(current);
        keep.addAll(rollback);
        long cutoff = System.currentTimeMillis() - DRAFT_GRACE_MS;
        for (File file : files) {
            String name = file.getName();
            if (name.matches("[0-9a-f]{64}\\.jpg")) {
                String sha = name.substring(0, 64);
                if (!keep.contains(sha) && (deleted.contains(sha) || file.lastModified() < cutoff)) file.delete();
            } else if (name.startsWith("pending-") && name.endsWith(".tmp") && file.lastModified() < cutoff) file.delete();
        }
    }

    static WebResourceResponse respond(Context context, WebResourceRequest request) {
        String url = request.getUrl().toString();
        if (!url.startsWith(ORIGIN)) return null;
        String name = url.substring(ORIGIN.length());
        boolean thumb = name.endsWith("?thumb=1");
        if (thumb) name = name.substring(0, name.length() - 8);
        InputStream stream = new ByteArrayInputStream(new byte[0]);
        int code = 404;
        try {
            if (!request.isForMainFrame() && "GET".equals(request.getMethod()) && name.matches("[0-9a-f]{64}\\.jpg")) {
                File image = file(context, name.substring(0, 64));
                if (thumb) {
                    ByteArrayOutputStream preview = new ByteArrayOutputStream();
                    Bitmap bitmap = bitmap(image, 360);
                    try {
                        if (bitmap.compress(Bitmap.CompressFormat.JPEG, 83, preview)) {
                            stream = new ByteArrayInputStream(preview.toByteArray());
                            code = 200;
                        }
                    } finally { bitmap.recycle(); }
                } else {
                    stream = new FileInputStream(image);
                    code = 200;
                }
            }
        } catch (IOException | RuntimeException ignored) { }
        return new WebResourceResponse("image/jpeg", null, code, code == 200 ? "OK" : "Not Found",
                Collections.singletonMap("Cache-Control", "no-store"), stream);
    }
}
