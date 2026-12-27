package com.cjy.gymplanner;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.IntentSender;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.MediaStore;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Explicit photo selection and one-item, system-confirmed trash requests. */
final class HealthMediaActions {
    static final int PICK = 1004;
    static final int RECEIPTS = 1005;
    static final int MOVE = 1006;
    private static final int READ = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private static final int CAMERA_GRANT = READ | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final String FILES = "com.android.externalstorage.documents";
    private static final String RECEIPT_FOLDER = "primary:Download/AtlasReceipts";
    private static final String RECEIPT_NAME = "atlas-receipt.json";
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();
    private final MainActivity activity;
    private final ContentResolver resolver;
    private final LocalState state;
    private final TrainingSync sync;
    private final File directory;
    private final Map<String, DeferredMove> draftMoves = new LinkedHashMap<>();
    private File camera;
    private String quality;
    private int limit;
    private boolean moveRequested;
    private boolean picking;
    private boolean selectingReceipts;
    private String moving;

    private static final class DeferredMove {
        final Uri uri;
        final HealthMedia.Imported photo;
        final long createdAt = System.currentTimeMillis();

        DeferredMove(Uri uri, HealthMedia.Imported photo) { this.uri = uri; this.photo = photo; }
    }

    HealthMediaActions(MainActivity activity, LocalState state, TrainingSync sync, Bundle saved) {
        this.activity = activity;
        this.resolver = activity.getContentResolver();
        this.state = state;
        this.sync = sync;
        directory = new File(activity.getNoBackupFilesDir(), "health-move");
        if (saved != null) {
            camera = HealthCaptureProvider.find(activity, saved.getString("nativeMediaCamera"));
            picking = saved.getBoolean("nativeMediaPicking");
            quality = saved.getString("nativeMediaQuality");
            limit = saved.getInt("nativeMediaLimit");
            moveRequested = saved.getBoolean("nativeMediaMoveRequested");
            selectingReceipts = saved.getBoolean("nativeMediaReceipts");
            moving = saved.getString("nativeMediaMoving");
        }
    }

    void saveState(Bundle bundle) {
        bundle.putString("nativeMediaCamera", camera == null ? null : camera.getName());
        bundle.putBoolean("nativeMediaPicking", picking);
        bundle.putString("nativeMediaQuality", quality);
        bundle.putInt("nativeMediaLimit", limit);
        bundle.putBoolean("nativeMediaMoveRequested", moveRequested);
        bundle.putBoolean("nativeMediaReceipts", selectingReceipts);
        bundle.putString("nativeMediaMoving", moving);
    }

    void pick(String source, String quality, int count, boolean move) {
        boolean capture = "camera".equals(source);
        if (picking || selectingReceipts || moving != null || count < 1 || count > 6 ||
                !(capture || "gallery".equals(source)) || !("original".equals(quality) || "compact".equals(quality))) {
            reportPick("error", new JSONArray(), false);
            return;
        }
        picking = true;
        this.quality = quality;
        limit = capture ? 1 : count;
        moveRequested = move && !capture && "original".equals(quality);
        try {
            Intent intent;
            if (capture) {
                camera = HealthCaptureProvider.create(activity);
                Uri uri = HealthCaptureProvider.uri(camera);
                intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri);
                intent.setClipData(ClipData.newRawUri("Form Atlas", uri));
                intent.addFlags(CAMERA_GRANT);
            } else {
                intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*");
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, limit > 1);
                intent.addFlags(READ | (moveRequested ? Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION : 0));
            }
            activity.startActivityForResult(intent, PICK);
        } catch (IOException | RuntimeException error) {
            releaseCamera(camera);
            camera = null;
            picking = false;
            reportPick("error", new JSONArray(), false);
        }
    }

    void pickResult(int result, Intent data) {
        if (!picking) return;
        File captured = camera;
        camera = null;
        if (captured != null) activity.revokeUriPermission(HealthCaptureProvider.uri(captured), CAMERA_GRANT);
        if (result != Activity.RESULT_OK) {
            releaseCamera(captured);
            picking = false;
            reportPick("cancelled", new JSONArray(), false);
            return;
        }
        Set<Uri> selected = new LinkedHashSet<>();
        if (captured == null && data != null) {
            ClipData clip = data.getClipData();
            if (clip == null) selected.add(data.getData());
            else if (clip.getItemCount() <= limit) {
                for (int i = 0; i < clip.getItemCount(); i++) selected.add(clip.getItemAt(i).getUri());
            }
        }
        final boolean requested = moveRequested;
        final String mode = quality;
        IO.execute(() -> {
            JSONArray photos = new JSONArray();
            JSONObject moves = new JSONObject();
            boolean moveUnavailable = false;
            String status = "ok";
            try {
                if (captured != null) {
                    try (InputStream input = new FileInputStream(captured)) { photos.put(HealthMedia.ingest(activity, input, mode).photo); }
                } else {
                    if (selected.isEmpty()) throw new IOException("no image selected");
                    java.util.List<HealthMedia.Imported> items = new java.util.ArrayList<>();
                    for (Uri uri : selected) {
                        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null ||
                                uri.getAuthority().startsWith(activity.getPackageName() + ".")) throw new IOException("invalid photo source");
                        try (InputStream input = resolver.openInputStream(uri)) { items.add(HealthMedia.ingest(activity, input, mode)); }
                    }
                    int index = 0;
                    for (Uri uri : selected) {
                        HealthMedia.Imported photo = items.get(index++);
                        photos.put(photo.photo);
                        if (requested) {
                            String token = deferMove(uri, photo);
                            if (token.isEmpty()) moveUnavailable = true;
                            else moves.put(photo.photo.getString("sha256"), token);
                        }
                    }
                }
            } catch (IOException | JSONException | RuntimeException | OutOfMemoryError error) {
                status = "error";
                photos = new JSONArray();
            } finally { releaseCamera(captured); }
            JSONArray selectedPhotos = photos;
            String outcome = status;
            boolean unavailable = moveUnavailable;
            activity.runOnUiThread(() -> {
                picking = false;
                reportPick(outcome, selectedPhotos, unavailable, moves);
            });
        });
    }

    private void releaseCamera(File file) {
        if (file != null) {
            activity.revokeUriPermission(HealthCaptureProvider.uri(file), CAMERA_GRANT);
            file.delete();
        }
    }

    private boolean registerMove(Uri uri, HealthMedia.Imported imported) {
        if (Build.VERSION.SDK_INT < 30 || !imported.lossless) return false;
        try {
            if (mediaUri(uri) == null) return false;
            String hash = imported.photo.getString("sha256");
            File candidate = candidate(hash);
            if (candidate.isFile()) return false;
            resolver.takePersistableUriPermission(uri, READ);
            try {
                writePrivate(candidate, new JSONObject().put("source", uri.toString()).put("sha256", imported.sourceHash).toString());
                return true;
            } catch (IOException | RuntimeException error) {
                releasePermission(uri);
                return false;
            }
        } catch (JSONException | RuntimeException error) { return false; }
    }

    private String deferMove(Uri uri, HealthMedia.Imported imported) {
        if (Build.VERSION.SDK_INT < 30 || !imported.lossless) return "";
        try {
            if (mediaUri(uri) == null) return "";
            while (draftMoves.size() >= 24) {
                Iterator<String> oldest = draftMoves.keySet().iterator();
                oldest.next();
                oldest.remove();
            }
            String token = UUID.randomUUID().toString();
            draftMoves.put(token, new DeferredMove(uri, imported));
            return token;
        } catch (RuntimeException error) { return ""; }
    }

    void confirmMoves(String json) {
        if (json == null || json.length() > 2048) return;
        IO.execute(() -> {
            try {
                JSONObject selected = new JSONObject(json);
                if (selected.length() > 6) return;
                Iterator<String> hashes = selected.keys();
                while (hashes.hasNext()) {
                    String sha = hashes.next();
                    DeferredMove candidate = draftMoves.remove(selected.optString(sha));
                    if (candidate == null || !sha.equals(candidate.photo.photo.optString("sha256")) ||
                            candidate.createdAt < System.currentTimeMillis() - 60L * 60 * 1000 || !state.hasMedia(sha)) continue;
                    if (!registerMove(candidate.uri, candidate.photo)) reportMove(sha, "unavailable");
                }
            } catch (JSONException ignored) { }
        });
    }

    private Uri mediaUri(Uri uri) {
        Uri media = MediaStore.AUTHORITY.equals(uri.getAuthority()) ? uri : MediaStore.getMediaUri(activity, uri);
        return media != null && "content".equals(media.getScheme()) && MediaStore.AUTHORITY.equals(media.getAuthority()) &&
                media.getPath() != null && media.getPath().matches("/[A-Za-z0-9_-]+/images/media/[0-9]+") ? media : null;
    }

    private File candidate(String sha) {
        return new File(directory, sha + ".json");
    }

    boolean pending(String sha) {
        return HealthMedia.validHash(sha) && candidate(sha).isFile() && state.hasMedia(sha);
    }

    void forget(String sha) {
        if (!HealthMedia.validHash(sha)) return;
        IO.execute(() -> clearCandidate(sha));
    }

    void cleanMoves() {
        IO.execute(() -> {
            File[] files = directory.listFiles();
            if (files == null) return;
            long cutoff = System.currentTimeMillis() - 60L * 60 * 1000;
            for (File file : files) {
                String name = file.getName();
                if (name.matches("[0-9a-f]{64}\\.json")) {
                    String sha = name.substring(0, 64);
                    // A not-yet-saved editor may still be holding this candidate.
                    if (!pending(sha) && (file.lastModified() < cutoff || !HealthMedia.file(activity, sha).isFile())) clearCandidate(sha);
                }
            }
        });
    }

    private boolean clearCandidate(String sha) {
        File candidate = candidate(sha);
        if (!candidate.isFile()) return false;
        try {
            JSONObject data = new JSONObject(readSmall(candidate));
            Uri uri = Uri.parse(data.getString("source"));
            if (!candidate.delete()) return false;
            releasePermission(uri);
            return true;
        } catch (IOException | JSONException | RuntimeException error) { return false; }
    }

    private void releasePermission(Uri uri) {
        try { resolver.releasePersistableUriPermission(uri, READ); } catch (RuntimeException ignored) { }
    }

    void move(String sha) {
        if (Build.VERSION.SDK_INT < 30 || !pending(sha) || picking || moving != null || selectingReceipts) {
            reportMove(sha, "unavailable");
            return;
        }
        moving = sha;
        IO.execute(() -> prepareMove(sha));
    }

    private void prepareMove(String sha) {
        try {
            File local = HealthMedia.file(activity, sha);
            JSONObject choice = new JSONObject(readSmall(candidate(sha)));
            Uri origin = Uri.parse(choice.getString("source"));
            String originalHash = choice.getString("sha256");
            Uri target = mediaUri(origin);
            if (target == null || !sha.equals(HealthMedia.hash(local))) throw new IOException("move source unavailable");
            HealthMedia.describe(local, sha, "original");
            try (InputStream input = resolver.openInputStream(origin)) {
                if (!originalHash.equals(HealthMedia.digest(input))) throw new IOException("source image changed");
            }
            try (InputStream input = resolver.openInputStream(target)) {
                if (!originalHash.equals(HealthMedia.digest(input))) throw new IOException("move destination changed");
            }
            String receipt = "";
            try { receipt = receiptHash(); }
            catch (IOException | JSONException | RuntimeException ignored) { }
            if (!HealthMedia.validHash(receipt) || !sync.confirmedMedia(receipt, sha)) {
                finishMove(sha, "waiting");
                return;
            }
            activity.runOnUiThread(() -> {
                if (activity.isDestroyed() || activity.isFinishing()) return;
                if (!pending(sha)) {
                    finishMove(sha, "unchanged");
                    return;
                }
                try {
                    PendingIntent confirmation = MediaStore.createTrashRequest(resolver, Collections.singletonList(target), true);
                    activity.startIntentSenderForResult(confirmation.getIntentSender(), MOVE, null, 0, 0, 0);
                } catch (IntentSender.SendIntentException | RuntimeException error) { finishMove(sha, "unchanged"); }
            });
        } catch (IOException | JSONException | RuntimeException | OutOfMemoryError error) { finishMove(sha, "unchanged"); }
    }

    void moveResult(int result) {
        String sha = moving;
        if (sha == null) return;
        if (result == Activity.RESULT_OK) IO.execute(() -> {
            clearCandidate(sha);
            finishMove(sha, "moved");
        });
        else finishMove(sha, "cancelled");
    }

    private void finishMove(String sha, String status) {
        activity.runOnUiThread(() -> {
            moving = null;
            reportMove(sha, status);
        });
    }

    void pickReceipts() {
        if (picking || moving != null || selectingReceipts) {
            reportReceipts("error");
            return;
        }
        selectingReceipts = true;
        try {
            Intent selector = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(READ | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION | Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            if (Build.VERSION.SDK_INT >= 26) selector.putExtra(DocumentsContract.EXTRA_INITIAL_URI,
                    DocumentsContract.buildDocumentUri(FILES, RECEIPT_FOLDER));
            activity.startActivityForResult(selector, RECEIPTS);
        } catch (RuntimeException error) {
            selectingReceipts = false;
            reportReceipts("error");
        }
    }

    void receiptsResult(int result, Intent data) {
        if (!selectingReceipts) return;
        selectingReceipts = false;
        if (result != Activity.RESULT_OK) {
            reportReceipts("cancelled");
            return;
        }
        Uri tree = data == null ? null : data.getData();
        try {
            if (tree == null || !FILES.equals(tree.getAuthority()) || !"content".equals(tree.getScheme()) ||
                    !RECEIPT_FOLDER.equals(DocumentsContract.getTreeDocumentId(tree))) throw new IOException("unexpected receipt directory");
            resolver.takePersistableUriPermission(tree, READ);
            writePrivate(new File(directory, "receipts"), tree.toString());
            reportReceipts("ok");
        } catch (IOException | RuntimeException error) { reportReceipts("error"); }
    }

    boolean receiptsConfigured() {
        try {
            Uri chosen = Uri.parse(readSmall(new File(directory, "receipts")));
            return resolver.getPersistedUriPermissions().stream().anyMatch(grant -> grant.isReadPermission() && grant.getUri().equals(chosen));
        } catch (IOException | RuntimeException error) { return false; }
    }

    private String receiptHash() throws IOException, JSONException {
        Uri tree = Uri.parse(readSmall(new File(directory, "receipts")));
        String root = DocumentsContract.getTreeDocumentId(tree);
        if (!RECEIPT_FOLDER.equals(root) || !FILES.equals(tree.getAuthority())) throw new IOException("invalid receipt directory");
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, root);
        String id = DocumentsContract.Document.COLUMN_DOCUMENT_ID;
        String name = DocumentsContract.Document.COLUMN_DISPLAY_NAME;
        try (Cursor entries = resolver.query(children, new String[]{id, name}, null, null, null)) {
            if (entries != null) while (entries.moveToNext()) {
                if (RECEIPT_NAME.equals(entries.getString(1)) && (root + "/" + RECEIPT_NAME).equals(entries.getString(0))) {
                    try (InputStream input = resolver.openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, entries.getString(0)))) {
                        JSONObject receipt = new JSONObject(readSmall(input));
                        return "form-atlas-receipt/1".equals(receipt.optString("format")) ? receipt.optString("snapshotSha256") : "";
                    }
                }
            }
        }
        return "";
    }

    private void writePrivate(File path, String text) throws IOException {
        if (!directory.isDirectory() && !directory.mkdirs() && !directory.isDirectory()) throw new IOException("media request store unavailable");
        File staging = File.createTempFile("pending-", ".tmp", directory);
        try {
            try (FileOutputStream output = new FileOutputStream(staging)) {
                output.write(text.getBytes(StandardCharsets.UTF_8));
                output.getFD().sync();
            }
            Files.move(staging.toPath(), path.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING);
        } finally { staging.delete(); }
    }

    private static String readSmall(File file) throws IOException {
        try (InputStream input = new FileInputStream(file)) { return readSmall(input); }
    }

    private static String readSmall(InputStream input) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        HealthMedia.copy(input, bytes, 4096);
        return bytes.toString(StandardCharsets.UTF_8.name());
    }

    private void reportPick(String status, JSONArray photos, boolean moveUnavailable) {
        reportPick(status, photos, moveUnavailable, new JSONObject());
    }

    private void reportPick(String status, JSONArray photos, boolean moveUnavailable, JSONObject moves) {
        String json = "{\"status\":" + JSONObject.quote(status) + ",\"photos\":" + photos + ",\"moveUnavailable\":" + moveUnavailable + ",\"moves\":" + moves + "}";
        activity.emitHealthMedia("__atlasHealthMedia", json);
    }

    private void reportMove(String sha, String status) {
        activity.emitHealthMedia("__atlasHealthMediaMove", "{\"status\":" + JSONObject.quote(status) + ",\"sha256\":" + JSONObject.quote(sha) + "}");
    }

    private void reportReceipts(String status) {
        activity.emitHealthMedia("__atlasHealthReceiptDirectory", "{\"status\":" + JSONObject.quote(status) + "}");
    }
}
