package com.tucana.music;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/**
 * Foreground media playback service keeping Tucana Music alive reliably
 * when the Android/HyperOS screen turns off or the app is moved to background.
 * Holds a PARTIAL_WAKE_LOCK only while audio is actively playing.
 */
public class TucanaPlaybackService extends Service {
    public static final String CHANNEL_ID = "tucana_playback_channel";
    public static final int NOTIFICATION_ID = 4201;

    public static final String ACTION_UPDATE = "com.tucana.music.ACTION_UPDATE";
    public static final String ACTION_STOP = "com.tucana.music.ACTION_STOP";
    public static final String ACTION_TOGGLE_PLAY = "com.tucana.music.ACTION_TOGGLE_PLAY";
    public static final String ACTION_NEXT = "com.tucana.music.ACTION_NEXT";
    public static final String ACTION_PREV = "com.tucana.music.ACTION_PREV";

    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_ARTIST = "artist";
    public static final String EXTRA_PLAYING = "isPlaying";

    public interface ActionListener {
        void onAction(String action);
    }

    private static volatile ActionListener actionListener;
    private PowerManager.WakeLock wakeLock;

    public static void setActionListener(ActionListener listener) {
        actionListener = listener;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null) {
            wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "TucanaMusic::PlaybackWakeLock");
            wakeLock.setReferenceCounted(false);
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) return START_STICKY;

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            releaseWakeLock();
            stopForeground(STOP_FOREGROUND_REMOVE);
            stopSelf();
            return START_NOT_STICKY;
        }

        if (ACTION_TOGGLE_PLAY.equals(action) || ACTION_NEXT.equals(action) || ACTION_PREV.equals(action)) {
            ActionListener listener = actionListener;
            if (listener != null) {
                listener.onAction(action);
            }
            return START_STICKY;
        }

        String title = intent.getStringExtra(EXTRA_TITLE);
        String artist = intent.getStringExtra(EXTRA_ARTIST);
        boolean isPlaying = intent.getBooleanExtra(EXTRA_PLAYING, false);
        if (title == null || title.isEmpty()) title = "Tucana Music";
        if (artist == null || artist.isEmpty()) artist = "Lecture locale";

        if (isPlaying) {
            acquireWakeLock();
        } else {
            releaseWakeLock();
        }

        Notification notification = buildNotification(title, artist, isPlaying);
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

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire(4 * 60 * 60 * 1000L); // Max 4h safety timeout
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
                    "Lecture Tucana Music",
                    NotificationManager.IMPORTANCE_LOW
                );
                channel.setDescription("Maintient la lecture audio active en arrière-plan");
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
            .setContentIntent(contentIntent)
            .setOngoing(isPlaying)
            .setOnlyAlertOnce(true)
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

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            builder.setStyle(new Notification.MediaStyle().setShowActionsInCompactView(0, 1, 2));
        }

        return builder.build();
    }

    @Override
    public void onDestroy() {
        releaseWakeLock();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
