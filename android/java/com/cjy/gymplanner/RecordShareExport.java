package com.cjy.gymplanner;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.util.Base64;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.RandomAccessFile;
import java.util.ArrayList;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;

/** 分块接收预览中已生成的 PNG，启动系统分享或保存。 */
final class RecordShareExport {
    static final int REQUEST_SAVE = 1002;
    private static final int MAX_PAGES = 24;
    // PNG dimensions produced by share.js at 2× scale.
    private static final int PNG_WIDTH = 800;
    private static final int MAX_PNG_HEIGHT = 8192;
    private static final int MAX_CHUNK_BASE64 = 32 * 1024;
    private static final long MAX_PAGE_BYTES = 4 * 1024 * 1024;
    private static final long MAX_BATCH_BYTES = 32 * 1024 * 1024;
    private static final long MAX_CACHE_BYTES = 128 * 1024 * 1024;
    private static final long CACHE_LIFETIME = 12L * 60 * 60 * 1000;
    private static final Pattern DATE = Pattern.compile("[0-9]{4}-[0-9]{2}-[0-9]{2}");
    private static final String SAVING_TOKEN = "recordShareSavingToken";
    private static final String SAVING_DATE = "recordShareSavingDate";
    private static final String SAVING_COUNT = "recordShareSavingCount";

    private final MainActivity activity;
    private final File root;
    private Batch staged;
    private Batch saving;

    private static final class Batch {
        final String token;
        final String date;
        final int count;
        final File directory;
        int currentPage;
        long bytes;

        Batch(File root, String token, String date, int count) {
            this.token = token;
            this.date = date;
            this.count = count;
            directory = new File(root, token);
        }

        File pageFile(int page) {
            String suffix = count == 1 ? "" : String.format(Locale.ROOT, "-%03d", page + 1);
            return new File(directory, "FormAtlas-" + date + suffix + ".png");
        }
    }

    RecordShareExport(MainActivity activity, Bundle state) {
        this.activity = activity;
        root = RecordShareProvider.root(activity);
        if (state != null) {
            String token = state.getString(SAVING_TOKEN);
            String date = state.getString(SAVING_DATE);
            int count = state.getInt(SAVING_COUNT);
            if (RecordShareProvider.validToken(token) && validRequest(date, count)) saving = new Batch(root, token, date, count);
        }
        prune();
    }

    synchronized void saveState(Bundle state) {
        if (saving == null) return;
        state.putString(SAVING_TOKEN, saving.token);
        state.putString(SAVING_DATE, saving.date);
        state.putInt(SAVING_COUNT, saving.count);
    }

    private static boolean validRequest(String date, int count) {
        return date != null && DATE.matcher(date).matches() && count > 0 && count <= MAX_PAGES;
    }

    private static void remove(File directory) {
        File[] files = directory.listFiles();
        if (files != null) for (File file : files) file.delete();
        directory.delete();
    }

    private long prune() {
        File[] dirs = root.listFiles();
        if (dirs == null) return 0;
        long cacheBytes = 0;
        long cutoff = System.currentTimeMillis() - CACHE_LIFETIME;
        for (File dir : dirs) {
            if (!RecordShareProvider.validToken(dir.getName())) continue;
            if ((saving == null || !saving.directory.equals(dir)) && dir.lastModified() < cutoff) remove(dir);
            File[] pages = dir.listFiles();
            if (pages != null) for (File file : pages) cacheBytes += file.length();
        }
        return cacheBytes;
    }

    synchronized String begin(String date, int count) {
        if (!validRequest(date, count) || staged != null || saving != null ||
                prune() + MAX_BATCH_BYTES > MAX_CACHE_BYTES) return "";
        if (!root.isDirectory() && !root.mkdirs()) return "";
        Batch batch = new Batch(root, UUID.randomUUID().toString(), date, count);
        if (!batch.directory.mkdir()) return "";
        staged = batch;
        return batch.token;
    }

    synchronized boolean append(String token, int index, String base64, boolean last) {
        Batch batch = staged;
        if (batch == null || !batch.token.equals(token) || index != batch.currentPage || index >= batch.count ||
                base64 == null || base64.isEmpty() || base64.length() > MAX_CHUNK_BASE64) return false;
        File part = new File(batch.directory, "page.part");
        try {
            byte[] bytes = Base64.decode(base64, Base64.NO_WRAP);
            if (bytes.length == 0 || bytes.length + part.length() > MAX_PAGE_BYTES || bytes.length + batch.bytes > MAX_BATCH_BYTES) {
                return false;
            }
            try (FileOutputStream output = new FileOutputStream(part, true)) { output.write(bytes); }
            batch.bytes += bytes.length;
            if (last) {
                if (!validPng(part) || !part.renameTo(batch.pageFile(index))) return false;
                batch.currentPage++;
            }
            return true;
        } catch (IOException | IllegalArgumentException error) {
            return false;
        }
    }

    private static boolean validPng(File file) throws IOException {
        try (RandomAccessFile input = new RandomAccessFile(file, "r")) {
            if (input.length() < 57 || input.readLong() != 0x89504e470d0a1a0aL ||
                    input.readInt() != 13 || input.readInt() != 0x49484452) return false;
            int width = input.readInt();
            int height = input.readInt();
            if (width != PNG_WIDTH || height <= 0 || height > MAX_PNG_HEIGHT) return false;
            input.seek(input.length() - 12);
            return input.readInt() == 0 && input.readInt() == 0x49454e44 && input.readInt() == 0xae426082;
        }
    }

    synchronized void discard(String token) {
        if (staged == null || !staged.token.equals(token)) return;
        remove(staged.directory);
        staged = null;
    }

    synchronized void dispose() {
        if (staged != null) discard(staged.token);
    }

    synchronized boolean open(String token, boolean save) {
        Batch batch = staged;
        if (batch == null || !batch.token.equals(token) || batch.currentPage != batch.count || saving != null) return false;
        staged = null;
        if (save) saving = batch;
        activity.runOnUiThread(() -> {
            try {
                if (save) openSave(batch);
                else openShare(batch);
            } catch (RuntimeException error) {
                complete(batch, "error");
            }
        });
        return true;
    }

    private void openSave(Batch batch) {
        Intent intent;
        if (batch.count == 1) {
            intent = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            intent.addCategory(Intent.CATEGORY_OPENABLE);
            intent.setType(RecordShareProvider.PNG);
            intent.putExtra(Intent.EXTRA_TITLE, batch.pageFile(0).getName());
        } else {
            intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        }
        activity.startActivityForResult(intent, REQUEST_SAVE);
    }

    private void openShare(Batch batch) {
        ArrayList<Uri> images = new ArrayList<>(batch.count);
        for (int page = 0; page < batch.count; page++) {
            images.add(RecordShareProvider.contentUri(batch.token, batch.pageFile(page).getName()));
        }
        Intent intent = new Intent(images.size() == 1 ? Intent.ACTION_SEND : Intent.ACTION_SEND_MULTIPLE);
        intent.setType(RecordShareProvider.PNG);
        if (images.size() == 1) intent.putExtra(Intent.EXTRA_STREAM, images.get(0));
        else intent.putParcelableArrayListExtra(Intent.EXTRA_STREAM, images);
        ClipData clip = ClipData.newUri(activity.getContentResolver(), "训练记录", images.get(0));
        for (int i = 1; i < images.size(); i++) clip.addItem(new ClipData.Item(images.get(i)));
        intent.setClipData(clip);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        Intent chooser = Intent.createChooser(intent, "分享训练记录");
        chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        activity.startActivity(chooser);
        activity.reportRecordShare(batch.token, "opened");
    }

    void saveResult(int result, Intent data) {
        Batch batch;
        synchronized (this) { batch = saving; }
        if (batch == null) return;
        if (result != Activity.RESULT_OK) {
            complete(batch, "cancelled");
            return;
        }
        Uri target = data == null ? null : data.getData();
        if (target == null || !"content".equals(target.getScheme())) {
            complete(batch, "error");
            return;
        }
        new Thread(() -> saveFiles(batch, target), "record-share-save").start();
    }

    private void saveFiles(Batch batch, Uri target) {
        ArrayList<Uri> created = new ArrayList<>();
        try {
            if (batch.count == 1) {
                created.add(target);
                copyPage(batch.pageFile(0), target);
            } else {
                Uri parent = DocumentsContract.buildDocumentUriUsingTree(target, DocumentsContract.getTreeDocumentId(target));
                for (int i = 0; i < batch.count; i++) {
                    File page = batch.pageFile(i);
                    Uri document = DocumentsContract.createDocument(activity.getContentResolver(), parent,
                            RecordShareProvider.PNG, page.getName());
                    if (document == null) throw new IOException();
                    created.add(document);
                    copyPage(page, document);
                }
            }
            complete(batch, "saved");
        } catch (Exception error) {
            for (Uri uri : created) {
                try { DocumentsContract.deleteDocument(activity.getContentResolver(), uri); }
                catch (Exception ignored) { /* Some storage providers do not support deletion. */ }
            }
            complete(batch, "error");
        }
    }

    private void copyPage(File source, Uri target) throws IOException {
        try (FileInputStream input = new FileInputStream(source);
             OutputStream output = activity.getContentResolver().openOutputStream(target, "w")) {
            if (output == null) throw new IOException();
            byte[] buffer = new byte[8192];
            int size;
            while ((size = input.read(buffer)) != -1) output.write(buffer, 0, size);
        }
    }

    private void complete(Batch batch, String result) {
        synchronized (this) {
            remove(batch.directory);
            if (saving == batch) saving = null;
        }
        activity.reportRecordShare(batch.token, result);
    }
}
