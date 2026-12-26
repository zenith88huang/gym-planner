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
import java.util.regex.Pattern;

/** 只把已生成的分享 PNG 交给得到临时读取授权的应用。 */
public final class RecordShareProvider extends ContentProvider {
    private static final Pattern TOKEN = Pattern.compile("[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}");
    private static final Pattern NAME = Pattern.compile("FormAtlas-[0-9]{4}-[0-9]{2}-[0-9]{2}(?:-[0-9]{3})?\\.png");
    static final String PNG = "image/png";
    private static final String AUTHORITY = "com.cjy.gymplanner.recordshare";

    static File root(Context context) {
        return new File(context.getCacheDir(), "record-share");
    }

    static boolean validToken(String token) {
        return token != null && TOKEN.matcher(token).matches();
    }

    static Uri contentUri(String token, String file) {
        return new Uri.Builder().scheme("content").authority(AUTHORITY).appendPath(token).appendPath(file).build();
    }

    private File findFile(Uri uri) {
        List<String> path = uri.getPathSegments();
        if (!AUTHORITY.equals(uri.getAuthority()) || path.size() != 2 || !validToken(path.get(0)) ||
                !NAME.matcher(path.get(1)).matches()) return null;
        try {
            File dir = new File(root(getContext()).getCanonicalFile(), path.get(0));
            File requested = new File(dir, path.get(1));
            return requested.getCanonicalFile().equals(requested) && requested.isFile() ? requested : null;
        } catch (IOException error) {
            return null;
        }
    }

    @Override public boolean onCreate() { return true; }

    @Override public String getType(Uri uri) { return findFile(uri) == null ? null : PNG; }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        File file = findFile(uri);
        if (file == null) return null;
        String[] columns = projection != null ? projection : new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE };
        MatrixCursor cursor = new MatrixCursor(columns, 1);
        Object[] row = new Object[columns.length];
        for (int i = 0; i < columns.length; i++) {
            if (OpenableColumns.DISPLAY_NAME.equals(columns[i])) row[i] = file.getName();
            if (OpenableColumns.SIZE.equals(columns[i])) row[i] = file.length();
        }
        cursor.addRow(row);
        return cursor;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = findFile(uri);
        if (file == null || !"r".equals(mode)) throw new FileNotFoundException();
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override public Uri insert(Uri uri, ContentValues values) { throw new UnsupportedOperationException(); }
    @Override public int delete(Uri uri, String selection, String[] args) { throw new UnsupportedOperationException(); }
    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) { throw new UnsupportedOperationException(); }
}
