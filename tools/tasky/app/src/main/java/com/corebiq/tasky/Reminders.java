package com.corebiq.tasky;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;

public final class Reminders extends BroadcastReceiver {
    static final String CHANNEL = "task_reminders";
    static final String OPEN_ITEM = "open_item";
    private static final String FIRE = "com.corebiq.tasky.REMIND";

    static void createChannel(Context context) {
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Task reminders",
                NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Reminders you set in TASKY");
        context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
    }

    static boolean enabled(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return manager.areNotificationsEnabled()
                && (channel == null || channel.getImportance() != NotificationManager.IMPORTANCE_NONE)
                && (Build.VERSION.SDK_INT < 33 || context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED);
    }

    static void update(Context context, TaskStore.Item item) {
        cancel(context, item.id);
        if (!item.done && item.reminder > System.currentTimeMillis()) {
            context.getSystemService(AlarmManager.class).setAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP, item.reminder,
                    alarmIntent(context, item.id, item.reminder, PendingIntent.FLAG_UPDATE_CURRENT));
        }
    }

    static void cancel(Context context, long id) {
        PendingIntent existing = alarmIntent(context, id, 0L, PendingIntent.FLAG_NO_CREATE);
        if (existing != null) {
            context.getSystemService(AlarmManager.class).cancel(existing);
            existing.cancel();
        }
        context.getSystemService(NotificationManager.class).cancel(Long.toString(id), 1);
    }

    private static PendingIntent alarmIntent(Context context, long id, long reminder, int flags) {
        Intent intent = new Intent(context, Reminders.class).setAction(FIRE)
                .setData(Uri.parse("tasky://reminder/" + id)).putExtra(OPEN_ITEM, id)
                .putExtra("reminder", reminder);
        return PendingIntent.getBroadcast(context, 0, intent, flags | PendingIntent.FLAG_IMMUTABLE);
    }

    @Override public void onReceive(Context context, Intent intent) {
        String action = intent.getAction();
        try (TaskStore store = new TaskStore(context)) {
            if (Intent.ACTION_BOOT_COMPLETED.equals(action) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
                for (TaskStore.Item item : store.list()) {
                    if (!item.done && item.reminder > System.currentTimeMillis()) update(context, item);
                }
                return;
            }
            if (!FIRE.equals(action) || !enabled(context)) return;
            TaskStore.Item item = store.find(intent.getLongExtra(OPEN_ITEM, 0));
            long requested = intent.getLongExtra("reminder", 0);
            if (item == null || item.done || requested == 0 || item.reminder != requested) return;
            createChannel(context);
            Intent open = new Intent(context, MainActivity.class)
                    .setData(Uri.parse("tasky://item/" + item.id))
                    .putExtra(OPEN_ITEM, item.id)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
            PendingIntent tap = PendingIntent.getActivity(context, 0, open,
                    PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            Notification notification = new Notification.Builder(context, CHANNEL)
                    .setSmallIcon(R.drawable.ic_notification)
                    .setContentTitle(item.title)
                    .setContentText("TASKY reminder")
                    .setContentIntent(tap)
                    .setVisibility(Notification.VISIBILITY_PRIVATE)
                    .setAutoCancel(true)
                    .build();
            context.getSystemService(NotificationManager.class).notify(Long.toString(item.id), 1, notification);
        }
    }
}
