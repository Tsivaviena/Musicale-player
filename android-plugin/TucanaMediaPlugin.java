package com.tucana.music;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;

/**
 * Native Capacitor plugin for Tucana Music:
 * Automatically detects all audio files stored on the Android device via MediaStore
 * (internal storage, Music, Download, SD card) without requiring manual file import.
 */
@CapacitorPlugin(
    name = "TucanaMedia",
    permissions = {
        @Permission(
            alias = "audio",
            strings = { Manifest.permission.READ_MEDIA_AUDIO }
        ),
        @Permission(
            alias = "storage",
            strings = { Manifest.permission.READ_EXTERNAL_STORAGE }
        )
    }
)
public class TucanaMediaPlugin extends Plugin {

    private String getMediaPermissionAlias() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? "audio" : "storage";
    }

    private boolean hasMediaPermission() {
        return getPermissionState(getMediaPermissionAlias()) == PermissionState.GRANTED;
    }

    @PluginMethod
    public void requestMediaPermission(PluginCall call) {
        if (hasMediaPermission()) {
            JSObject result = new JSObject();
            result.put("granted", true);
            call.resolve(result);
            return;
        }
        requestPermissionForAlias(getMediaPermissionAlias(), call, "mediaPermissionCallback");
    }

    @PermissionCallback
    private void mediaPermissionCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put("granted", hasMediaPermission());
        call.resolve(result);
    }

    @PluginMethod
    public void scanAudioFiles(PluginCall call) {
        if (!hasMediaPermission()) {
            JSObject result = new JSObject();
            result.put("granted", false);
            result.put("tracks", new JSArray());
            call.resolve(result);
            return;
        }

        new Thread(() -> {
            JSArray tracks = new JSArray();
            Map<Long, String> albumArtCache = new HashMap<>();

            ContentResolver resolver = getContext().getContentResolver();
            Uri collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;

            String[] projection = new String[] {
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM,
                MediaStore.Audio.Media.ALBUM_ID,
                MediaStore.Audio.Media.YEAR,
                MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.DATE_ADDED,
                MediaStore.Audio.Media.DATA
            };

            String selection = MediaStore.Audio.Media.IS_MUSIC + " != 0 AND "
                + MediaStore.Audio.Media.DURATION + " >= 10000";
            String sortOrder = MediaStore.Audio.Media.DATE_ADDED + " DESC";

            try (Cursor cursor = resolver.query(collection, projection, selection, null, sortOrder)) {
                if (cursor != null) {
                    int idCol = cursor.getColumnIndex(MediaStore.Audio.Media._ID);
                    int titleCol = cursor.getColumnIndex(MediaStore.Audio.Media.TITLE);
                    int artistCol = cursor.getColumnIndex(MediaStore.Audio.Media.ARTIST);
                    int albumCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM);
                    int albumIdCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID);
                    int yearCol = cursor.getColumnIndex(MediaStore.Audio.Media.YEAR);
                    int durationCol = cursor.getColumnIndex(MediaStore.Audio.Media.DURATION);
                    int dateAddedCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATE_ADDED);
                    int dataCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATA);

                    while (cursor.moveToNext()) {
                        long id = idCol >= 0 ? cursor.getLong(idCol) : 0L;
                        if (id == 0L) continue;

                        Uri trackUri = ContentUris.withAppendedId(collection, id);
                        long albumId = albumIdCol >= 0 ? cursor.getLong(albumIdCol) : -1L;

                        String artworkDataUrl = null;
                        if (albumId > 0) {
                            if (albumArtCache.containsKey(albumId)) {
                                artworkDataUrl = albumArtCache.get(albumId);
                            } else {
                                artworkDataUrl = loadArtworkDataUrl(resolver, trackUri);
                                albumArtCache.put(albumId, artworkDataUrl);
                            }
                        }

                        JSObject obj = new JSObject();
                        obj.put("id", String.valueOf(id));
                        obj.put("title", titleCol >= 0 ? cursor.getString(titleCol) : "");
                        obj.put("artist", artistCol >= 0 ? cursor.getString(artistCol) : "");
                        obj.put("album", albumCol >= 0 ? cursor.getString(albumCol) : "");
                        obj.put("year", yearCol >= 0 ? cursor.getInt(yearCol) : 0);
                        obj.put("duration", durationCol >= 0 ? cursor.getLong(durationCol) / 1000.0 : 0.0);
                        obj.put("dateAdded", dateAddedCol >= 0 ? cursor.getLong(dateAddedCol) * 1000L : System.currentTimeMillis());
                        obj.put("filePath", dataCol >= 0 ? cursor.getString(dataCol) : "");
                        obj.put("contentUri", trackUri.toString());
                        if (artworkDataUrl != null) {
                            obj.put("artworkDataUrl", artworkDataUrl);
                        }
                        tracks.put(obj);
                    }
                }
            } catch (Exception e) {
                call.reject("MediaStore scan failed: " + e.getMessage());
                return;
            }

            JSObject result = new JSObject();
            result.put("granted", true);
            result.put("tracks", tracks);
            call.resolve(result);
        }).start();
    }

    private String loadArtworkDataUrl(ContentResolver resolver, Uri trackUri) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            return null;
        }
        try {
            Bitmap bitmap = resolver.loadThumbnail(trackUri, new Size(256, 256), null);
            if (bitmap == null) return null;
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            bitmap.compress(Bitmap.CompressFormat.JPEG, 76, out);
            bitmap.recycle();
            String b64 = Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP);
            return "data:image/jpeg;base64," + b64;
        } catch (Exception ignored) {
            return null;
        }
    }
}
