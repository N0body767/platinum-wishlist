package com.platinum.wishlist;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Date;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;

/**
 * 游玩时长账本（原生侧）。
 *
 * PSN 官方 gamelist 只给每款游戏的「累计」时长，没有「今天玩了多少」。
 * 这里在后台定时（约 2 小时）拉一次 PSN 累计时长，把两次之间的增量记到当天；
 * 前端报告页读这份账本，就能自动得到 当日 / 当月 / 当年 游戏时长，不需要手动同步。
 *
 * 存储：SharedPreferences("play_ledger") 的 data 字段，JSON 形如
 * {"ts":ms,"snap":{tid:累计分钟},"days":{"yyyy-MM-dd":{tid:当日分钟}}}
 */
public final class PlayLedger {

    private static final String PREF = "play_ledger";
    private static final String KEY = "data";
    private static final String AUTH_PREF = "psn_auth";
    private static final long INTERVAL = 2 * 60 * 60 * 1000L;
    private static final long RETRY = 30 * 60 * 1000L;
    private static final int REQ = 2001;

    private PlayLedger() { }

    public static long interval() { return INTERVAL; }
    public static long retryDelay() { return RETRY; }

    /** 当前账本 JSON；没有记录时返回空账本 */
    public static synchronized String read(Context ctx) {
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
            String s = sp.getString(KEY, "");
            if (s != null && s.length() > 2) return s;
        } catch (Exception ignored) { }
        return "{\"days\":{},\"snap\":{}}";
    }

    /**
     * 把一份 PSN 游玩列表记进账本。
     * 第一次见到的 tid 只记基线，不把历史总时长算到今天。
     *
     * @return 本次新记入的分钟数
     */
    public static synchronized int tick(Context ctx, JSONArray titles) {
        if (titles == null || titles.length() == 0) return 0;
        JSONObject db;
        try { db = new JSONObject(read(ctx)); } catch (Exception e) { db = new JSONObject(); }
        JSONObject snap = db.optJSONObject("snap");
        if (snap == null) { snap = new JSONObject(); try { db.put("snap", snap); } catch (Exception ignored) { } }
        JSONObject days = db.optJSONObject("days");
        if (days == null) { days = new JSONObject(); try { db.put("days", days); } catch (Exception ignored) { } }

        String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
        JSONObject day = days.optJSONObject(today);
        int added = 0;
        boolean dirty = false;

        for (int i = 0; i < titles.length(); i++) {
            JSONObject t = titles.optJSONObject(i);
            if (t == null) continue;
            String tid = t.optString("tid", "");
            if (tid.isEmpty()) tid = t.optString("n", "");
            if (tid.isEmpty()) continue;
            int min = t.optInt("min", 0);
            if (!snap.has(tid)) {
                try { snap.put(tid, min); } catch (Exception ignored) { }
                dirty = true;
                continue;
            }
            int prev = snap.optInt(tid, 0);
            if (min > prev) {
                if (day == null) {
                    day = new JSONObject();
                    try { days.put(today, day); } catch (Exception ignored) { }
                }
                try {
                    day.put(tid, day.optInt(tid, 0) + (min - prev));
                    snap.put(tid, min);
                } catch (Exception ignored) { }
                added += min - prev;
                dirty = true;
            } else if (min < prev) {
                // 记录被修正（换机 / 官方回调），不计负时长
                try { snap.put(tid, min); } catch (Exception ignored) { }
                dirty = true;
            }
        }

        if (dirty) {
            try { db.put("ts", System.currentTimeMillis()); } catch (Exception ignored) { }
            // 只保留最近 800 天
            try {
                if (days.length() > 800) {
                    List<String> ks = new ArrayList<String>();
                    Iterator<String> it = days.keys();
                    while (it.hasNext()) ks.add(it.next());
                    Collections.sort(ks);
                    for (int i = 0; i < ks.size() - 800; i++) days.remove(ks.get(i));
                }
            } catch (Exception ignored) { }
            try {
                ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit()
                        .putString(KEY, db.toString()).commit();
            } catch (Exception ignored) { }
        }
        return added;
    }

    /** 前端传进来的 PsnPlaytime 返回体（{ok,titles:[...]} 或直接数组），解析后记账 */
    public static int tickJson(Context ctx, String json) {
        if (json == null || json.isEmpty()) return 0;
        try {
            if (json.trim().charAt(0) == '[') return tick(ctx, new JSONArray(json));
            JSONObject o = new JSONObject(json);
            JSONArray ts = o.optJSONArray("titles");
            if (ts == null) return 0;
            return tick(ctx, ts);
        } catch (Exception e) {
            return 0;
        }
    }

    /** 是否已经存过 NPSSO（没有就不排后台任务，避免无意义唤醒） */
    public static boolean hasCredential(Context ctx) {
        try {
            String s = ctx.getSharedPreferences(AUTH_PREF, Context.MODE_PRIVATE).getString("npsso", "");
            return s != null && !s.isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    /** 安排下一次后台记录（覆盖同一个 PendingIntent） */
    public static void schedule(Context ctx, long delayMs) {
        if (!hasCredential(ctx)) return;
        try {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            if (am == null) return;
            Intent it = new Intent(ctx, PlayTicker.class);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT;
            if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
            PendingIntent pi = PendingIntent.getBroadcast(ctx, REQ, it, flags);
            long at = System.currentTimeMillis() + Math.max(60000L, delayMs);
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        } catch (Exception ignored) { }
    }
}
