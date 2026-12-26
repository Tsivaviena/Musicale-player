package com.tucana.music;

import android.Manifest;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Intent;
import android.database.Cursor;
import android.graphics.Bitmap;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.Size;
import android.view.View;
import android.view.Window;
import android.view.WindowInsetsController;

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
import java.io.File;
import java.io.FileInputStream;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/**
 * Native Capacitor plugin for Tucana Music:
 * Automatically detects all audio files stored on the Android device via MediaStore
 * (internal storage, Music, Download, SD card), plus local .lrc sidecar files and
 * embedded ID3v2 USLT lyrics tags in any language completely offline.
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

    @Override
    public void load() {
        super.load();
        TucanaPlaybackService.setActionListener((action, seekPositionMs) -> {
            String normalized = action;
            if (TucanaPlaybackService.ACTION_NEXT.equals(action)) normalized = "next";
            else if (TucanaPlaybackService.ACTION_PREV.equals(action)) normalized = "previous";
            else if (TucanaPlaybackService.ACTION_PLAY.equals(action)) normalized = "play";
            else if (TucanaPlaybackService.ACTION_PAUSE.equals(action)) normalized = "pause";
            else if (TucanaPlaybackService.ACTION_TOGGLE_PLAY.equals(action)) normalized = "toggle";
            else if (TucanaPlaybackService.ACTION_STOP.equals(action)) normalized = "stop";
            else if (TucanaPlaybackService.ACTION_SEEK.equals(action)) normalized = "seek";

            JSObject payload = new JSObject();
            payload.put("action", normalized);
            if (seekPositionMs >= 0L) {
                payload.put("positionSec", seekPositionMs / 1000.0);
            }
            notifyListeners("playbackAction", payload);
        });
    }

    private String getMediaPermissionAlias() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ? "audio" : "storage";
    }

    private boolean hasMediaPermission() {
        return getPermissionState(getMediaPermissionAlias()) == PermissionState.GRANTED;
    }

    @PluginMethod
    public void updatePlaybackState(PluginCall call) {
        String title = call.getString("title", "Musical");
        String artist = call.getString("artist", "");
        String album = call.getString("album", "Musical");
        String artworkDataUrl = call.getString("artworkDataUrl", "");
        boolean isPlaying = Boolean.TRUE.equals(call.getBoolean("isPlaying", false));
        double durationSec = call.getDouble("durationSec", 0.0);
        double positionSec = call.getDouble("positionSec", 0.0);
        double playbackRate = call.getDouble("playbackRate", 1.0);
        long durationMs = Math.round(Math.max(0.0, durationSec) * 1000.0);
        long positionMs = Math.round(Math.max(0.0, positionSec) * 1000.0);
        float rate = (float) Math.max(0.5, Math.min(2.0, playbackRate));

        try {
            // Fast, guaranteed in-process sync when the service is already alive
            boolean updatedDirectly = TucanaPlaybackService.updateFromPlugin(
                title,
                artist,
                album,
                isPlaying,
                durationMs,
                positionMs,
                rate,
                artworkDataUrl
            );
            if (!updatedDirectly) {
                Intent intent = new Intent(getContext(), TucanaPlaybackService.class);
                intent.setAction(TucanaPlaybackService.ACTION_UPDATE);
                intent.putExtra(TucanaPlaybackService.EXTRA_TITLE, title);
                intent.putExtra(TucanaPlaybackService.EXTRA_ARTIST, artist);
                intent.putExtra(TucanaPlaybackService.EXTRA_ALBUM, album);
                intent.putExtra(TucanaPlaybackService.EXTRA_PLAYING, isPlaying);
                intent.putExtra(TucanaPlaybackService.EXTRA_DURATION_MS, durationMs);
                intent.putExtra(TucanaPlaybackService.EXTRA_POSITION_MS, positionMs);
                intent.putExtra(TucanaPlaybackService.EXTRA_PLAYBACK_RATE, rate);
                if (artworkDataUrl != null && artworkDataUrl.startsWith("data:image/")) {
                    intent.putExtra(TucanaPlaybackService.EXTRA_ARTWORK_DATA, artworkDataUrl);
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && isPlaying) {
                    getContext().startForegroundService(intent);
                } else if (isPlaying) {
                    getContext().startService(intent);
                }
            }
        } catch (Exception ignored) {
        }
        call.resolve();
    }

    @PluginMethod
    public void setStatusBarStyle(PluginCall call) {
        boolean isDark = Boolean.TRUE.equals(call.getBoolean("isDark", false));
        getActivity().runOnUiThread(() -> {
            try {
                Window window = getActivity().getWindow();
                View decor = window.getDecorView();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    WindowInsetsController controller = decor.getWindowInsetsController();
                    if (controller != null) {
                        int mask = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                            | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                        controller.setSystemBarsAppearance(isDark ? 0 : mask, mask);
                    }
                } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    int flags = decor.getSystemUiVisibility();
                    if (isDark) {
                        flags &= ~View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    } else {
                        flags |= View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
                    }
                    decor.setSystemUiVisibility(flags);
                }
            } catch (Exception ignored) {
            }
        });
        call.resolve();
    }

    @PluginMethod
    public void moveToBackground(PluginCall call) {
        getActivity().runOnUiThread(() -> getActivity().moveTaskToBack(true));
        call.resolve();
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
                MediaStore.Audio.Media.DISPLAY_NAME,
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
                    int displayNameCol = cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME);
                    int dataCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATA);

                    while (cursor.moveToNext()) {
                        long id = idCol >= 0 ? cursor.getLong(idCol) : 0L;
                        if (id == 0L) continue;

                        Uri trackUri = ContentUris.withAppendedId(collection, id);
                        long albumId = albumIdCol >= 0 ? cursor.getLong(albumIdCol) : -1L;
                        String displayName = displayNameCol >= 0 ? cursor.getString(displayNameCol) : "";
                        String filePath = dataCol >= 0 ? cursor.getString(dataCol) : "";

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
                        obj.put("filePath", filePath);
                        obj.put("fileName", displayName != null ? displayName : "");
                        obj.put("contentUri", trackUri.toString());
                        if (artworkDataUrl != null) {
                            obj.put("artworkDataUrl", artworkDataUrl);
                        }

                        if (filePath != null && !filePath.isEmpty()) {
                            String sidecar = readSidecarLrc(filePath);
                            if (sidecar != null && !sidecar.trim().isEmpty()) {
                                obj.put("embeddedLyrics", sidecar);
                                obj.put("embeddedLyricsSource", "Fichier LRC local");
                            } else if (filePath.toLowerCase().endsWith(".mp3")) {
                                String uslt = readId3v2Uslt(filePath);
                                if (uslt != null && !uslt.trim().isEmpty()) {
                                    obj.put("embeddedLyrics", uslt);
                                    obj.put("embeddedLyricsSource", "Tag audio intégré");
                                }
                            }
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

    private String readSidecarLrc(String audioPath) {
        try {
            File audioFile = new File(audioPath);
            File parent = audioFile.getParentFile();
            if (parent == null) return null;
            String name = audioFile.getName();
            int dot = name.lastIndexOf('.');
            String base = dot > 0 ? name.substring(0, dot) : name;

            File[] candidates = new File[] {
                new File(parent, base + ".lrc"),
                new File(new File(parent, "Lyrics"), base + ".lrc"),
                new File(new File(parent, "lyrics"), base + ".lrc")
            };
            for (File f : candidates) {
                if (f.exists() && f.isFile() && f.length() > 0 && f.length() < 262144) {
                    try (FileInputStream fis = new FileInputStream(f)) {
                        byte[] buf = new byte[(int) f.length()];
                        int read = fis.read(buf);
                        if (read > 0) {
                            return new String(buf, 0, read, StandardCharsets.UTF_8);
                        }
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private String readId3v2Uslt(String mp3Path) {
        try (FileInputStream fis = new FileInputStream(mp3Path)) {
            byte[] header = new byte[10];
            if (fis.read(header) < 10) return null;
            if (header[0] != 'I' || header[1] != 'D' || header[2] != '3') return null;

            int version = header[3] & 0xFF;
            if (version < 3 || version > 4) return null;

            int tagSize = ((header[6] & 0x7F) << 21)
                | ((header[7] & 0x7F) << 14)
                | ((header[8] & 0x7F) << 7)
                | (header[9] & 0x7F);
            int maxRead = Math.min(tagSize, 524288);
            byte[] data = new byte[maxRead];
            int total = 0;
            while (total < maxRead) {
                int r = fis.read(data, total, maxRead - total);
                if (r <= 0) break;
                total += r;
            }

            int pos = 0;
            while (pos + 10 <= total) {
                if (data[pos] == 0) break;
                String frameId = new String(data, pos, 4, StandardCharsets.ISO_8859_1);
                int frameSize = (version == 4)
                    ? (((data[pos + 4] & 0x7F) << 21)
                        | ((data[pos + 5] & 0x7F) << 14)
                        | ((data[pos + 6] & 0x7F) << 7)
                        | (data[pos + 7] & 0x7F))
                    : (((data[pos + 4] & 0xFF) << 24)
                        | ((data[pos + 5] & 0xFF) << 16)
                        | ((data[pos + 6] & 0xFF) << 8)
                        | (data[pos + 7] & 0xFF));

                pos += 10;
                if (frameSize <= 0 || pos + frameSize > total) break;

                if ("USLT".equals(frameId) && frameSize > 5) {
                    int encoding = data[pos] & 0xFF;
                    Charset charset = encoding == 1
                        ? StandardCharsets.UTF_16
                        : encoding == 2
                        ? StandardCharsets.UTF_16BE
                        : encoding == 3
                        ? StandardCharsets.UTF_8
                        : StandardCharsets.ISO_8859_1;

                    int textStart = pos + 4; // skip encoding + 3-byte language code
                    if (encoding == 1 || encoding == 2) {
                        while (textStart + 1 < pos + frameSize) {
                            if (data[textStart] == 0 && data[textStart + 1] == 0) {
                                textStart += 2;
                                break;
                            }
                            textStart += 2;
                        }
                    } else {
                        while (textStart < pos + frameSize && data[textStart] != 0) {
                            textStart++;
                        }
                        if (textStart < pos + frameSize) textStart++;
                    }

                    int textLen = (pos + frameSize) - textStart;
                    if (textLen > 0) {
                        return new String(data, textStart, textLen, charset).trim();
                    }
                }
                pos += frameSize;
            }
        } catch (Exception ignored) {
        }
        return null;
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
