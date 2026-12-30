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
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicLong;
import java.util.LinkedHashSet;
import java.util.Set;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Iterator;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Explicit photo selection and batch, system-confirmed trash requests. */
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
    private volatile String moving;
    private final AtomicLong change = new AtomicLong();
    private volatile Batch offered;
    private boolean checking, checkAgain;
    private boolean preparing;
    private static final int LIMIT = 50;
    private static final long DAY = 86400000L;

    private static final class Batch {
        final String id = UUID.randomUUID().toString();
        final String receipt;
        final long version;
        final List<String> hashes = new ArrayList<>();
        long oldest = Long.MAX_VALUE;
        Batch(String receipt, long version) { this.receipt = receipt; this.version = version; }
    }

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
        if (picking || selectingReceipts || moving != null || count < 1 || count > 8 ||
                !(capture || "gallery".equals(source)) || !("original".equals(quality) || "compact".equals(quality))) {
            reportPick("error", new JSONArray(), false);
            return;
        }
        picking = true;
        this.quality = quality;
        limit = capture ? 1 : count;
        moveRequested = move && archiveEnabled() && !capture && "original".equals(quality);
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
            if (clip != null && clip.getItemCount() > limit) {
                picking = false;
                reportPick("limit", new JSONArray(), false);
                return;
            }
            if (clip == null) selected.add(data.getData());
            else {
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

    private boolean registerMove(Uri uri, HealthMedia.Imported imported, String record) {
        if (Build.VERSION.SDK_INT < 30 || !imported.lossless) return false;
        try {
            if (mediaUri(uri) == null) return false;
            String hash = imported.photo.getString("sha256");
            File candidate = candidate(hash);
            if (candidate.isFile()) return false;
            resolver.takePersistableUriPermission(uri, READ);
            try {
                writePrivate(candidate, new JSONObject().put("source", uri.toString()).put("sha256", imported.sourceHash).put("record",record).put("epoch",epoch()).put("added",System.currentTimeMillis()).toString());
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

    void confirmMoves(String json, String record) {
        if (json == null || json.length() > 2048 || record == null ||
                !record.matches("(meal|progress)/[a-zA-Z0-9_-]{1,80}")) return;
        IO.execute(() -> {
            try {
                if (!archiveEnabled() || !sync.photoEnabled(record.split("/")[0])) return;
                Set<String> links = state.originalLinks();
                JSONObject selected = new JSONObject(json);
                if (selected.length() > 6) return;
                Iterator<String> hashes = selected.keys();
                while (hashes.hasNext()) {
                    String sha = hashes.next();
                    DeferredMove candidate = draftMoves.remove(selected.optString(sha));
                    if (candidate == null || !sha.equals(candidate.photo.photo.optString("sha256")) ||
                            candidate.createdAt < System.currentTimeMillis() - 60L * 60 * 1000 || !links.contains(record+"/"+sha)) continue;
                    if (!registerMove(candidate.uri, candidate.photo, record)) reportMove(sha, "unavailable");
                }
            } catch (Exception ignored) { }
            checkArchive();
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

    private String epoch() {
        try { return readSmall(new File(directory,"enabled")); }
        catch (Exception e) { return ""; }
    }

    boolean archiveEnabled() { return Build.VERSION.SDK_INT >= 30 && !epoch().isEmpty(); }
    void invalidate() { change.incrementAndGet(); offered = null; }

    boolean setArchive(boolean enable) {
        if (enable && Build.VERSION.SDK_INT < 30) return false;
        try {
            if (enable && !archiveEnabled()) writePrivate(new File(directory,"enabled"), UUID.randomUUID().toString());
            if (!enable) Files.deleteIfExists(new File(directory,"enabled").toPath());
            cleanMoves();
            return true;
        } catch (Exception e) { return false; }
    }

    void snooze() {
        try { writePrivate(new File(directory,"later"), Long.toString(System.currentTimeMillis()+3*DAY)); }
        catch (Exception ignored) { }
        invalidate();
    }

    private long later() {
        try { return Long.parseLong(readSmall(new File(directory,"later"))); }
        catch (Exception e) { return 0; }
    }

    private JSONObject choice(String sha) throws Exception {
        return new JSONObject(readSmall(candidate(sha)));
    }

    private List<String> candidates() {
        List<String> list = new ArrayList<>();
        String[] names = directory.list();
        if (names != null) for (String name : names)
            if (name.matches("[0-9a-f]{64}[.]json")) list.add(name.substring(0,64));
        return list;
    }

    void cleanMoves() { cleanMoves(""); }

    void cleanMoves(String revokedKind) {
        invalidate();
        IO.execute(() -> {
            try {
                List<String> files = candidates();
                if (files.isEmpty()) return;
                String active = epoch();
                Set<String> links = state.originalLinks();
                for (String sha : files) {
                    JSONObject row;
                    try { row = choice(sha); } catch (Exception broken) { continue; }
                    String record = row.optString("record");
                    if (active.isEmpty() || record.startsWith(revokedKind+"/") || !active.equals(row.optString("epoch")) ||
                            !links.contains(record+"/"+sha) || !sync.photoEnabled(record.split("/")[0]))
                        clearCandidate(sha);
                }
            } catch (Exception ignored) { /* Never infer consent from an unreadable queue. */ }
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

    private String receipt() {
        try { return receiptHash(); } catch (Exception e) { return ""; }
    }

    private boolean eligible(String sha, JSONObject row, String active, Set<String> local, Set<String> confirmed) {
        String record = row.optString("record");
        String link = record + "/" + sha;
        return !active.isEmpty() && active.equals(row.optString("epoch")) &&
               local.contains(link) && confirmed.contains(link) &&
               sync.photoEnabled(record.split("/")[0]) && HealthMedia.file(activity,sha).isFile();
    }

    synchronized void checkArchive() {
        if (moving != null) return;
        if (checking) { checkAgain = true; return; }
        checking = true;
        final long version = change.get();
        IO.execute(() -> {
            int total = 0;
            try {
                String active = epoch();
                List<String> files = active.isEmpty() ? new ArrayList<>() : candidates();
                total = files.size();
                String ack = total == 0 ? "" : receipt();
                Batch batch = new Batch(ack, version);
                if (HealthMedia.validHash(ack)) {
                    Set<String> confirmed = sync.confirmedLinks(ack);
                    Set<String> local = state.originalLinks();
                    for (String sha : files) {
                        JSONObject row;
                        try { row = choice(sha); } catch (Exception broken) { continue; }
                        if (eligible(sha,row,active,local,confirmed)) {
                            batch.hashes.add(sha);
                            batch.oldest = Math.min(batch.oldest,row.getLong("added"));
                        }
                    }
                }
                if (version != change.get() || moving != null) return;
                offered = batch;
                long now = System.currentTimeMillis();
                int count = batch.hashes.size();
                boolean hint = count > 0 && now >= later() && (count >= 10 || now-batch.oldest >= 7*DAY);
                activity.emitHealthMedia("__atlasArchive",new JSONObject().put("ticket",batch.id)
                        .put("ready",Math.min(count,LIMIT)).put("total",total).put("hint",hint)
                        .put("supported",Build.VERSION.SDK_INT>=30).toString());
            } catch (Exception e) {
                offered = null;
                activity.emitHealthMedia("__atlasArchive","{\"error\":true}");
            } finally {
                synchronized (this) {
                    checking = false;
                    if (checkAgain) {
                        checkAgain = false;
                        checkArchive();
                    }
                }
            }
        });
    }

    void startArchive(String ticket) {
        if (moving != null || preparing || picking || selectingReceipts) return;
        Batch batch = offered;
        if (Build.VERSION.SDK_INT < 30 || batch == null || !batch.id.equals(ticket) ||
                batch.version != change.get() || batch.hashes.isEmpty()) {
            reportMove("", "waiting");
            return;
        }
        preparing = true;
        IO.execute(() -> prepareBatch(batch));
    }

    private Uri verifiedTarget(String sha, JSONObject row) throws Exception {
        File local = HealthMedia.file(activity,sha);
        Uri origin = Uri.parse(row.getString("source"));
        String originalHash = row.getString("sha256");
        Uri target = mediaUri(origin);
        if (target == null || !sha.equals(HealthMedia.hash(local))) return null;
        HealthMedia.describe(local,sha,"original");
        for (Uri item : new Uri[]{origin,target}) {
            try (InputStream input = resolver.openInputStream(item)) {
                if (!originalHash.equals(HealthMedia.digest(input))) return null;
            }
        }
        return target;
    }

    private void prepareBatch(Batch batch) {
        Map<Uri,String> selected = new LinkedHashMap<>();
        try {
            String active = epoch();
            Set<String> local = state.originalLinks();
            Set<String> confirmed = sync.confirmedLinks(batch.receipt);
            for (String sha : batch.hashes.subList(0,Math.min(LIMIT,batch.hashes.size()))) {
                if (change.get() != batch.version || confirmed.isEmpty()) break;
                try {
                    JSONObject row = choice(sha);
                    if (!eligible(sha,row,active,local,confirmed)) continue;
                    Uri target = verifiedTarget(sha,row);
                    if (target != null) selected.put(target,sha);
                    else clearCandidate(sha);
                } catch (Exception invalid) {
                    // Lost source or permission. Leave the original alone and retire only the queue item.
                    clearCandidate(sha);
                }
            }
            if (selected.isEmpty() || !batch.receipt.equals(receipt()) || !active.equals(epoch()) ||
                    !sync.confirmedLinks(batch.receipt).containsAll(confirmed)) selected.clear();
        } catch (Exception | OutOfMemoryError failure) { selected.clear(); }
        activity.runOnUiThread(() -> {
            preparing = false;
            if (activity.isDestroyed() || activity.isFinishing()) return;
            if (selected.isEmpty() || batch.version != change.get() || !activity.hasWindowFocus() ||
                    picking || selectingReceipts || !archiveEnabled()) {
                reportMove("","unchanged");
                return;
            }
            try {
                moving = String.join(",",selected.values());
                invalidate();
                PendingIntent request = MediaStore.createTrashRequest(resolver,new ArrayList<>(selected.keySet()),true);
                activity.startIntentSenderForResult(request.getIntentSender(),MOVE,null,0,0,0);
            } catch (IntentSender.SendIntentException | RuntimeException error) {
                moving = null;
                reportMove("","unavailable");
            }
        });
    }

    void moveResult(int result) {
        String batch = moving;
        if (batch == null) return;
        moving = null;
        if (result != Activity.RESULT_OK) {
            snooze();
            reportMove("", "cancelled");
            return;
        }
        IO.execute(() -> {
            for (String sha : batch.split(",")) if (HealthMedia.validHash(sha)) clearCandidate(sha);
            reportMove("","moved");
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
