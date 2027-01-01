package com.cjy.gymplanner;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.UriPermission;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.DocumentsContract;
import android.provider.DocumentsContract.Document;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

final class PlanFolder {
    static final int REQUEST = 5160;
    private static final String PICK_PENDING = "plan-folder-pick-pending";
    private static final String PROVIDER = "com.android.externalstorage.documents";
    private static final String DIRECTORY_ID = "primary:Download/AtlasPlans";
    private static final String FILE_NAME = "atlas-plans-v1.json";
    private static final String FILE_ID = DIRECTORY_ID + "/" + FILE_NAME;
    private static final Uri TREE = DocumentsContract.buildTreeDocumentUri(PROVIDER, DIRECTORY_ID);
    private static final Uri CHILDREN = DocumentsContract.buildChildDocumentsUriUsingTree(TREE, DIRECTORY_ID);
    private static final Uri FILE = DocumentsContract.buildDocumentUriUsingTree(TREE, FILE_ID);
    private static final int READ = Intent.FLAG_GRANT_READ_URI_PERMISSION;
    private static final int LIMIT = 1_048_576;
    private static final String[] COLUMNS = {
        Document.COLUMN_DOCUMENT_ID, Document.COLUMN_DISPLAY_NAME, Document.COLUMN_MIME_TYPE,
        Document.COLUMN_FLAGS, Document.COLUMN_SIZE
    };
    private static final ExecutorService IO = Executors.newSingleThreadExecutor();

    private final MainActivity activity;
    private final ContentResolver resolver;
    private final File binding;
    private boolean picking;

    PlanFolder(MainActivity activity, Bundle state) {
        this.activity = activity;
        resolver = activity.getContentResolver();
        binding = new File(activity.getNoBackupFilesDir(), "plan-folder-bound");
        picking = state != null && state.getBoolean(PICK_PENDING);
    }

    void saveState(Bundle state) {
        state.putBoolean(PICK_PENDING, picking);
    }

    void pick() {
        if (picking || activity.isFinishing() || activity.isDestroyed()) return;
        picking = true;
        try {
            Intent selector = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
                    .addFlags(READ | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION |
                            Intent.FLAG_GRANT_PREFIX_URI_PERMISSION);
            selector.putExtra(DocumentsContract.EXTRA_INITIAL_URI,
                    DocumentsContract.buildDocumentUri(PROVIDER, DIRECTORY_ID));
            activity.startActivityForResult(selector, REQUEST);
        } catch (RuntimeException failure) {
            picking = false;
            report("", "error");
        }
    }

    void result(int result, Intent data) {
        if (!picking) return;
        picking = false;
        if (result != Activity.RESULT_OK) {
            report("", "cancelled");
            return;
        }
        if (data == null || !TREE.equals(data.getData())) {
            report("", "invalid");
            return;
        }
        if ((data.getFlags() & READ) == 0) {
            report("", "denied");
            return;
        }
        IO.execute(this::bind);
    }

    private boolean hasReadGrant() {
        for (UriPermission permission : resolver.getPersistedUriPermissions()) {
            if (permission.isReadPermission() && TREE.equals(permission.getUri())) return true;
        }
        return false;
    }

    private void bind() {
        boolean taken = false;
        try {
            if (!hasReadGrant()) {
                resolver.takePersistableUriPermission(TREE, READ);
                taken = true;
            }
            if (!binding.isFile() && !binding.createNewFile()) throw new IOException();
            report("", "bound");
        } catch (IOException | RuntimeException failure) {
            if (taken) {
                try { resolver.releasePersistableUriPermission(TREE, READ); }
                catch (RuntimeException ignored) { }
            }
            report("", failure instanceof SecurityException ? "denied" : "error");
        }
    }

    void forget() {
        IO.execute(() -> {
            try {
                if (hasReadGrant()) resolver.releasePersistableUriPermission(TREE, READ);
                if (binding.exists() && !binding.delete()) throw new IOException();
                report("", "forgotten");
            } catch (IOException | RuntimeException failure) {
                report("", "error");
            }
        });
    }

    void scan(String token) {
        if (token == null || !token.matches("[0-9]{1,20}")) return;
        IO.execute(() -> scanBoundFolder(token));
    }

    private void scanBoundFolder(String token) {
        try {
            if (!binding.isFile()) {
                report(token, "unbound");
                return;
            }
            if (!hasReadGrant()) {
                report(token, "denied");
                return;
            }
            if (!findBatch()) {
                report(token, "empty");
                return;
            }
            String text;
            try (InputStream input = resolver.openInputStream(FILE)) {
                if (input == null) throw new IOException();
                text = readUtf8(input);
            }
            activity.reportPlanFolder(token, "ok", text);
        } catch (InvalidBatch | CharacterCodingException failure) {
            report(token, "invalid");
        } catch (SecurityException failure) {
            report(token, "denied");
        } catch (FileNotFoundException missing) {
            // An atomic replacement or deletion can occur between listing and opening.
            report(token, "empty");
        } catch (IOException | RuntimeException failure) {
            report(token, "error");
        }
    }

    private boolean findBatch() throws IOException {
        boolean found = false;
        try (Cursor entries = resolver.query(CHILDREN, COLUMNS, null, null, null)) {
            if (entries == null || entries.getExtras().getBoolean(DocumentsContract.EXTRA_LOADING) ||
                    entries.getExtras().containsKey(DocumentsContract.EXTRA_ERROR)) throw new IOException();
            while (entries.moveToNext()) {
                boolean expectedId = FILE_ID.equals(entries.getString(0));
                boolean expectedName = FILE_NAME.equals(entries.getString(1));
                if (!expectedId && !expectedName) continue;
                String mime = entries.getString(2);
                long size = entries.isNull(4) ? -1 : entries.getLong(4);
                if (found || !expectedId || !expectedName || mime == null || Document.MIME_TYPE_DIR.equals(mime) ||
                        (entries.getInt(3) & (Document.FLAG_VIRTUAL_DOCUMENT | Document.FLAG_PARTIAL)) != 0 ||
                        size == 0 || size > LIMIT) {
                    throw new InvalidBatch();
                }
                found = true;
            }
        }
        return found;
    }

    static String readUtf8(InputStream input) throws IOException {
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int count;
        while ((count = input.read(buffer)) != -1) {
            if (count > LIMIT - bytes.size()) throw new InvalidBatch();
            bytes.write(buffer, 0, count);
        }
        if (bytes.size() == 0) throw new InvalidBatch();
        return StandardCharsets.UTF_8.newDecoder()
                .onMalformedInput(CodingErrorAction.REPORT)
                .onUnmappableCharacter(CodingErrorAction.REPORT)
                .decode(ByteBuffer.wrap(bytes.toByteArray())).toString();
    }

    private void report(String token, String status) {
        activity.reportPlanFolder(token, status, "");
    }

    private static final class InvalidBatch extends IOException { }
}
