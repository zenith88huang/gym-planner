package com.cjy.gymplanner;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import java.util.regex.Pattern;

/** Supplies only a temporary, pre-existing destination to the system camera. */
public final class HealthCaptureProvider extends ContentProvider {
    static final String AUTHORITY = "com.cjy.gymplanner.healthcapture";
    private static final Pattern NAME = Pattern.compile("atlas-capture-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\\.jpg");
    private static final String JPEG = "image/jpeg";

    static File directory(Context context) {
        return new File(context.getCacheDir(), "health-captures");
    }

    static File create(Context context) throws IOException {
        File dir = directory(context);
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("camera directory unavailable");
        File file = new File(dir, "atlas-capture-" + UUID.randomUUID() + ".jpg");
        if (!file.createNewFile()) throw new IOException("camera destination unavailable");
        return file;
    }

    static File find(Context context, String name) {
        if (name == null || !NAME.matcher(name).matches()) return null;
        try {
            File file = new File(directory(context).getCanonicalFile(), name);
            return file.getCanonicalFile().equals(file) && file.isFile() ? file : null;
        } catch (IOException error) {
            return null;
        }
    }

    static Uri uri(File file) {
        return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(file.getName()).build();
    }

    private File find(Uri uri) {
        List<String> path = uri.getPathSegments();
        return AUTHORITY.equals(uri.getAuthority()) && path.size() == 1 ? find(getContext(), path.get(0)) : null;
    }

    @Override public boolean onCreate() { return true; }
    @Override public String getType(Uri uri) { return find(uri) == null ? null : JPEG; }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        File file = find(uri);
        if (file == null) return null;
        String[] columns = projection != null ? projection
                : new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor result = new MatrixCursor(columns, 1);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = file.getName();
            if (OpenableColumns.SIZE.equals(columns[i])) row[i] = file.length();
        }
        result.addRow(row);
        return result;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = find(uri);
        if (file == null) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.parseMode(mode));
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String selection, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { throw new UnsupportedOperationException(); }
}
