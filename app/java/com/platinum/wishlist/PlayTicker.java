package com.platinum.wishlist;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import org.json.JSONObject;

/**
 * 后台定时记录 PSN 游玩时长增量（AlarmManager 触发）。
 * 只拉游玩列表，少打两个接口；失败 30 分钟后重试。
 */
public class PlayTicker extends BroadcastReceiver {

    @Override
    public void onReceive(final Context context, Intent intent) {
        final PendingResult pr = goAsync();
        final Context app = context.getApplicationContext();
        new Thread(new Runnable() {
            @Override
            public void run() {
                boolean ok = false;
                try {
                    String payload = PsnPlaytime.fetchTitlesOnly(app);
                    try { ok = new JSONObject(payload).optBoolean("ok", false); } catch (Exception ignored) { }
                    if (ok) PlayLedger.tickJson(app, payload);
                } catch (Exception ignored) {
                } finally {
                    try {
                        PlayLedger.schedule(app, ok ? PlayLedger.interval() : PlayLedger.retryDelay());
                    } catch (Exception ignored) { }
                    try { pr.finish(); } catch (Exception ignored) { }
                }
            }
        }).start();
    }
}
