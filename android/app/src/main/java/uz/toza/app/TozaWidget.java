package uz.toza.app;

import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.service.notification.StatusBarNotification;
import android.view.View;
import android.widget.RemoteViews;

import com.google.androidbrowserhelper.trusted.LauncherActivity;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Toza bosh ekran vidjeti. Ilova TWA (sayt Chrome'da ochiladi), shuning uchun vidjet saytning ichki ma'lumotini o'qiy olmaydi.
 * Yangi xabarlar Toza bildirishnomalaridan olinadi: Chrome bildirishnomani shu ilova nomidan ko'rsatadi (DelegationService),
 * biz faol bildirishnomalarni sanaymiz va chat nomlarini chiqaramiz (matn ko'rsatilmaydi). Chat o'qilsa yoki bildirishnoma
 * yopilsa vidjet yangilanadi. Tugmalar saytni ?tz_open=... bilan ochadi (overlay/src/lib/toza/qulay.ts → startLaunch).
 */
public class TozaWidget extends AppWidgetProvider {
    private static final int[] NAME_IDS = {R.id.tz_w_chat1, R.id.tz_w_chat2, R.id.tz_w_chat3};
    private static final Pattern PEER = Pattern.compile("peer(-?\\d{1,20})");

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        render(context, manager, ids);
    }

    /** Bildirishnoma kelganda yoki yopilganda (DelegationService) chaqiriladi. */
    public static void refresh(Context context) {
        try {
            AppWidgetManager manager = AppWidgetManager.getInstance(context);
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, TozaWidget.class));
            if (ids != null && ids.length > 0) render(context, manager, ids);
        } catch (RuntimeException e) {
            // vidjet muhim emas: bildirishnoma baribir ko'rinadi
        }
    }

    private static final class Chat {
        final String title;
        final String peer;
        Chat(String title, String peer) { this.title = title; this.peer = peer; }
    }

    /** Faol Toza bildirishnomalari: chat nomi bo'yicha bittadan (eng yangisi birinchi). */
    private static List<Chat> activeChats(Context context) {
        List<Chat> out = new ArrayList<>();
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return out;
        StatusBarNotification[] list;
        try { list = nm.getActiveNotifications(); } catch (RuntimeException e) { return out; }
        if (list == null) return out;
        java.util.Arrays.sort(list, (a, b) -> Long.compare(b.getPostTime(), a.getPostTime()));
        Map<String, Chat> seen = new LinkedHashMap<>();
        for (StatusBarNotification sbn : list) {
            Notification n = sbn.getNotification();
            if (n == null || (n.flags & Notification.FLAG_GROUP_SUMMARY) != 0) continue;
            Bundle ex = n.extras;
            CharSequence t = ex == null ? null : ex.getCharSequence(Notification.EXTRA_TITLE);
            if (t == null) continue;
            String title = t.toString().trim();
            if (title.isEmpty()) continue;
            String peer = null;
            String tag = sbn.getTag();
            if (tag != null) {
                Matcher m = PEER.matcher(tag);
                if (m.find()) peer = m.group(1);
            }
            if (!seen.containsKey(title)) seen.put(title, new Chat(title, peer));
        }
        out.addAll(seen.values());
        return out;
    }

    private static PendingIntent open(Context context, int code, String query) {
        String host = context.getString(R.string.hostName);
        Uri uri = Uri.parse("https://" + host + "/?tz_app=play" + (query == null ? "" : "&" + query));
        Intent i = new Intent(Intent.ACTION_VIEW, uri);
        i.setClass(context, LauncherActivity.class);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, code, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void render(Context context, AppWidgetManager manager, int[] ids) {
        List<Chat> chats = activeChats(context);
        RemoteViews v = new RemoteViews(context.getPackageName(), R.layout.toza_widget);
        int n = chats.size();
        v.setTextViewText(R.id.tz_w_count, n > 99 ? "99+" : String.valueOf(n));
        v.setViewVisibility(R.id.tz_w_count, n > 0 ? View.VISIBLE : View.GONE);
        v.setTextViewText(R.id.tz_w_status, n == 0
            ? context.getString(R.string.widgetNone)
            : context.getString(R.string.widgetSome, n));
        for (int k = 0; k < NAME_IDS.length; k++) {
            if (k < n) {
                Chat c = chats.get(k);
                v.setTextViewText(NAME_IDS[k], "• " + c.title);
                v.setViewVisibility(NAME_IDS[k], View.VISIBLE);
                v.setOnClickPendingIntent(NAME_IDS[k], open(context, 20 + k, c.peer != null ? "tz_open=peer&p=" + c.peer : "tz_open=unread"));
            } else {
                v.setViewVisibility(NAME_IDS[k], View.GONE);
            }
        }
        v.setOnClickPendingIntent(R.id.tz_w_head, open(context, 10, null));
        v.setOnClickPendingIntent(R.id.tz_w_search, open(context, 11, "tz_open=search"));
        v.setOnClickPendingIntent(R.id.tz_w_saved, open(context, 12, "tz_open=saved"));
        v.setOnClickPendingIntent(R.id.tz_w_new, open(context, 13, "tz_open=compose"));
        v.setOnClickPendingIntent(R.id.tz_w_unread, open(context, 14, "tz_open=unread"));
        manager.updateAppWidget(ids, v);
    }
}
