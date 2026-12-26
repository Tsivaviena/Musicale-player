package com.tucana.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.util.Base64;

/**
 * Foreground media playback service with a full Android MediaSession so custom ROMs
 * (LineageOS, Evolution X, Pixel Experience, HyperOS, AOSP 11–15+) display Musical
 * natively in the Quick Settings media player and lockscreen with artwork, seekbar,
 * and transport controls while keeping screen-off playback alive.
 */
public class TucanaPlaybackService extends Service {
    public static final String CHANNEL_ID = "tucana_playback_channel";
    public static final int NOTIFICATION_ID = 4201;

    public static final String ACTION_UPDATE = "com.tucana.music.ACTION_UPDATE";
    public static final String ACTION_STOP = "com.tucana.music.ACTION_STOP";
    public static final String ACTION_TOGGLE_PLAY = "com.tucana.music.ACTION_TOGGLE_PLAY";
    public static final String ACTION_PLAY = "com.tucana.music.ACTION_PLAY";
    public static final String ACTION_PAUSE = "com.tucana.music.ACTION_PAUSE";
    public static final String ACTION_NEXT = "com.tucana.music.ACTION_NEXT";
    public static final String ACTION_PREV = "com.tucana.music.ACTION_PREV";
    public static final String ACTION_SEEK = "com.tucana.music.ACTION_SEEK";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_ALBUM = "album";
    public static final String EXTRA_PLAYING = "isPlaying";
    public static final String EXTRA_DURATION_MS = "durationMs";
    public static final String EXTRA_POSITION_MS = "positionMs";
    public static final String EXTRA_PLAYBACK_RATE = "playbackRate";
    public static final String EXTRA_ARTWORK_DATA = "artworkDataUrl";
    public static final String EXTRA_SEEK_MS = "seekPositionMs";

    public interface ActionListener {
        void onAction(String action, long seekPositionMs);
    }

    private static volatile ActionListener actionListener;
    private PowerManager.WakeLock wakeLock;
    private MediaSession mediaSession;
    private String lastTitle = "Musical";
    private String lastArtist = "Lecture locale";
    private String lastAlbum = "Musical";
    private long lastDurationMs = 0L;
    private long lastPositionMs = 0L;
    private float lastRate = 1f;
    private boolean lastPlaying = false;
    private String lastArtworkKey = "";
    private Bitmap lastArtworkBitmap = null;

    public static void setActionListener(ActionListener listener) {
        actionListener = listener;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Musical::PlaybackWakeLock");
            wakeLock.setReferenceCounted(false);
        }
        initMediaSession();
    }

    private void initMediaSession() {
        if (mediaSession != null) return;
        mediaSession = new MediaSession(this, "MusicalSession");
        mediaSession.setFlags(
            MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS
        );

        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        mediaSession.setSessionActivity(PendingIntent.getActivity(this, 10, openIntent, openFlags));

        mediaSession.setCallback(new MediaSession.Callback() {
            @Override
            public void onPlay() {
                dispatchAction(ACTION_PLAY, -1L);
            }

            @Override
            public void onPause() {
                dispatchAction(ACTION_PAUSE, -1L);
            }

            @Override
            public void onSkipToNext() {
                dispatchAction(ACTION_NEXT, -1L);
            }

            @Override
            public void onSkipToPrevious() {
                dispatchAction(ACTION_PREV, -1L);
            }

            @Override
            public void onSeekTo(long pos) {
                lastPositionMs = Math.max(0L, pos);
                updatePlaybackState(lastPlaying, lastPositionMs, lastRate);
                dispatchAction(ACTION_SEEK, lastPositionMs);
            }

            @Override
            public void onStop() {
                dispatchAction(ACTION_STOP, -1L);
                releaseWakeLock();
                if (mediaSession != null) mediaSession.setActive(false);
                stopForeground(STOP_FOREGROUND_REMOVE);
                stopSelf();
            }
        });
        mediaSession.setActive(true);
    }

    private void dispatchAction(String action, long seekMs) {
        ActionListener listener = actionListener;
        if (listener != null) {
            listener.onAction(action, seekMs);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_STICKY;
        initMediaSession();

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            releaseWakeLock();
            if (mediaSession != null) {
                mediaSession.setActive(false);
            }
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_TOGGLE_PLAY.equals(action)
            || ACTION_PLAY.equals(action)
            || ACTION_PAUSE.equals(action)
            || ACTION_NEXT.equals(action)
            || ACTION_PREV.equals(action)) {
            dispatchAction(action, -1L);
            return START_STICKY;
        }

        String title = intent.getStringExtra(EXTRA_TITLE);
        String artist = intent.getStringExtra(EXTRA_ARTIST);
        String album = intent.getStringExtra(EXTRA_ALBUM);
        String artworkData = intent.getStringExtra(EXTRA_ARTWORK_DATA);
        boolean isPlaying = intent.getBooleanExtra(EXTRA_PLAYING, false);
        long durationMs = intent.getLongExtra(EXTRA_DURATION_MS, lastDurationMs);
        long positionMs = intent.getLongExtra(EXTRA_POSITION_MS, lastPositionMs);
        float playbackRate = intent.getFloatExtra(EXTRA_PLAYBACK_RATE, 1f);

        if (title != null && !title.isEmpty()) lastTitle = title;
        if (artist != null && !artist.isEmpty()) lastArtist = artist;
        if (album != null && !album.isEmpty()) lastAlbum = album;
        lastDurationMs = Math.max(0L, durationMs);
        lastPositionMs = Math.max(0L, positionMs);
        lastRate = playbackRate > 0.1f ? playbackRate : 1f;
        lastPlaying = isPlaying;

        if (artworkData != null) {
            String key = artworkData.length() > 64
                ? artworkData.length() + ":" + artworkData.substring(0, 64)
                : artworkData;
            if (!key.equals(lastArtworkKey)) {
                lastArtworkKey = key;
                lastArtworkBitmap = decodeArtworkDataUrl(artworkData);
            }
        }

        if (isPlaying) {
            acquireWakeLock();
        } else {
            releaseWakeLock();
        }

        updateMetadata();
        updatePlaybackState(isPlaying, lastPositionMs, lastRate);

        if (mediaSession != null && !mediaSession.isActive()) {
            mediaSession.setActive(true);
        }

        Notification notification = buildNotification(lastTitle, lastArtist, isPlaying);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIFICATION_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
        } catch (Exception ignored) {
            // Avoid crash if system restricts foreground launch during transition
        }

        return START_STICKY;
    }

    private void updateMetadata() {
        if (mediaSession == null) return;
        MediaMetadata.Builder meta = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, lastTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, lastArtist)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, lastAlbum)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, lastTitle)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, lastArtist);
        if (lastDurationMs > 0L) {
            meta.putLong(MediaMetadata.METADATA_KEY_DURATION, lastDurationMs);
        }
        if (lastArtworkBitmap != null && !lastArtworkBitmap.isRecycled()) {
            meta.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, lastArtworkBitmap);
            meta.putBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON, lastArtworkBitmap);
        }
        mediaSession.setMetadata(meta.build());
    }

    private void updatePlaybackState(boolean isPlaying, long positionMs, float rate) {
        if (mediaSession == null) return;
        long actions = PlaybackState.ACTION_PLAY
            | PlaybackState.ACTION_PAUSE
            | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT
            | PlaybackState.ACTION_SKIP_TO_PREVIOUS
            | PlaybackState.ACTION_SEEK_TO
            | PlaybackState.ACTION_STOP;
        int state = isPlaying ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED;
        float speed = isPlaying ? rate : 0f;
        PlaybackState playbackState = new PlaybackState.Builder()
            .setActions(actions)
            .setState(state, Math.max(0L, positionMs), speed)
            .build();
        mediaSession.setPlaybackState(playbackState);
    }

    private Bitmap decodeArtworkDataUrl(String dataUrl) {
        try {
            if (dataUrl == null || !dataUrl.startsWith("data:image/")) return null;
            int comma = dataUrl.indexOf(',');
            if (comma < 0) return null;
            byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length);
        } catch (Exception ignored) {
            return null;
        }
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L);
            }
        } catch (Exception ignored) {
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Exception ignored) {
        }
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(
                    CHANNEL_ID,
                    "Lecteur Musical",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Affiche les contrôles de lecture dans les réglages rapides et maintient l’audio actif");
                channel.setShowBadge(false);
                channel.setSound(null, null);
                nm.createNotificationChannel(channel);
            }
        }
    }

    private PendingIntent makeActionIntent(String action, int reqCode) {
        Intent i = new Intent(this, TucanaPlaybackService.class);
        i.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getService(this, reqCode, i, flags);
    }

    private Notification buildNotification(String title, String artist, boolean isPlaying) {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int openFlags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            openFlags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, openFlags);

        Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
            ? new Notification.Builder(this, CHANNEL_ID)
            : new Notification.Builder(this);

        builder
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(title)
            .setContentText(artist)
            .setSubText(lastAlbum)
            .setContentIntent(contentIntent)
            .setOngoing(isPlaying)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setCategory(Notification.CATEGORY_TRANSPORT)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(
                android.R.drawable.ic_media_previous,
                "Précédent",
                makeActionIntent(ACTION_PREV, 1)
            )
            .addAction(
                isPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                isPlaying ? "Pause" : "Lire",
                makeActionIntent(ACTION_TOGGLE_PLAY, 2)
            )
            .addAction(
                android.R.drawable.ic_media_next,
                "Suivant",
                makeActionIntent(ACTION_NEXT, 3)
            );

        if (lastArtworkBitmap != null && !lastArtworkBitmap.isRecycled()) {
            builder.setLargeIcon(lastArtworkBitmap);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            Notification.MediaStyle style = new Notification.MediaStyle()
                .setShowActionsInCompactView(0, 1, 2);
            if (mediaSession != null) {
                style.setMediaSession(mediaSession.getSessionToken());
            }
            builder.setStyle(style);
        }

        return builder.build();
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
            mediaSession = null;
        }
        if (lastArtworkBitmap != null && !lastArtworkBitmap.isRecycled()) {
            lastArtworkBitmap.recycle();
            lastArtworkBitmap = null;
        }
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
