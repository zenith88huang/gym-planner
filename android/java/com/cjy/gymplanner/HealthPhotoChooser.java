package com.cjy.gymplanner;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.MediaStore;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.Toast;

import java.io.File;
import java.io.IOException;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.Set;

final class HealthPhotoChooser extends WebChromeClient {
    // MainActivity already uses 1001 for backup import and 1002 for share-image saving.
    static final int REQUEST = 1003;
    private static final String STATE_KEY = "pendingHealthCapture";
    private static final int CAMERA_GRANT = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    private static final long MAX_CAPTURE_BYTES = 24 * 1024 * 1024;
    private static final long MAX_CACHE_AGE_MS = 60 * 60 * 1000;
    private final Activity activity;
    private final Set<String> delivered = new HashSet<>();
    private ValueCallback<Uri[]> callback;
    private String pendingCapture;
    private boolean pending;
    private boolean multiple;

    HealthPhotoChooser(Activity activity, Bundle state) {
        this.activity = activity;
        pendingCapture = state == null ? null : state.getString(STATE_KEY);
        pending = state != null && state.getBoolean(STATE_KEY + ".active");
        File[] files = HealthCaptureProvider.directory(activity).listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - MAX_CACHE_AGE_MS;
        for (File file : files) {
            String name = file.getName();
            if (!name.equals(pendingCapture) && file.lastModified() < cutoff) removeCapture(name);
        }
    }

    void saveState(Bundle state) {
        state.putString(STATE_KEY, pendingCapture);
        state.putBoolean(STATE_KEY + ".active", pending);
    }

    @Override
    public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> value, FileChooserParams params) {
        String[] accept = params.getAcceptTypes();
        if (pending || accept.length != 1 || !"image/*".equals(accept[0])) {
            value.onReceiveValue(null);
            return true;
        }
        callback = value;
        pending = true;
        multiple = params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE;
        try {
            Intent intent;
            if (params.isCaptureEnabled()) {
                File file = HealthCaptureProvider.create(activity);
                pendingCapture = file.getName();
                Uri uri = HealthCaptureProvider.uri(file);
                intent = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
                intent.putExtra(MediaStore.EXTRA_OUTPUT, uri);
                intent.setClipData(ClipData.newRawUri("Form Atlas", uri));
                intent.addFlags(CAMERA_GRANT);
            } else {
                intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("image/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
            }
            activity.startActivityForResult(intent, REQUEST);
        } catch (IOException | RuntimeException error) {
            finish(null);
            notifyUnavailable();
        }
        return true;
    }

    void result(int result, Intent data) {
        if (!pending) return;
        if (result != Activity.RESULT_OK || callback == null) {
            finish(null);
            return;
        }
        try {
            if (pendingCapture != null) {
                File file = HealthCaptureProvider.find(activity, pendingCapture);
                if (file != null && file.length() > 0 && file.length() <= MAX_CAPTURE_BYTES) {
                    Uri uri = HealthCaptureProvider.uri(file);
                    activity.revokeUriPermission(uri, CAMERA_GRANT);
                    delivered.add(pendingCapture);
                    pendingCapture = null;
                    finish(new Uri[]{uri});
                    return;
                }
            } else if (data != null) {
                Set<Uri> images = new LinkedHashSet<>();
                ClipData clip = data.getClipData();
                if (clip != null) {
                    if (clip.getItemCount() > (multiple ? 6 : 1)) {
                        finish(null);
                        Toast.makeText(activity, "一次最多选择 6 张图片", Toast.LENGTH_SHORT).show();
                        return;
                    }
                    for (int i = 0; i < clip.getItemCount(); i++) images.add(clip.getItemAt(i).getUri());
                } else {
                    images.add(data.getData());
                }
                if (!images.isEmpty() && images.stream().allMatch(this::isGalleryImage)) {
                    finish(images.toArray(new Uri[0]));
                    return;
                }
            }
        } catch (RuntimeException ignored) {
            // Providers can return malformed data or revoke access before Android delivers a result.
        }
        finish(null);
        notifyUnavailable();
    }

    private boolean isGalleryImage(Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null) return false;
        if (uri.getAuthority().contains(activity.getPackageName() + ".")) return false;
        String type = activity.getContentResolver().getType(uri);
        return type != null && type.startsWith("image/");
    }

    void release(String name) {
        if (delivered.remove(name)) removeCapture(name);
    }

    void dispose() {
        finish(null);
        for (String name : delivered) removeCapture(name);
        delivered.clear();
    }

    private void notifyUnavailable() {
        Toast.makeText(activity, "无法读取图片，请重试", Toast.LENGTH_SHORT).show();
    }

    private void finish(Uri[] uris) {
        ValueCallback<Uri[]> value = callback;
        callback = null;
        pending = false;
        if (pendingCapture != null) removeCapture(pendingCapture);
        pendingCapture = null;
        if (value != null) value.onReceiveValue(uris);
    }

    private void removeCapture(String name) {
        File file = HealthCaptureProvider.find(activity, name);
        if (file == null) return;
        activity.revokeUriPermission(HealthCaptureProvider.uri(file), CAMERA_GRANT);
        file.delete();
    }
}
