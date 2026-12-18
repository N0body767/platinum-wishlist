package com.platinum.wishlist;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** 开机 / 应用升级后重新排上后台游玩时长记录 */
public class PlayBoot extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        try {
            PlayLedger.schedule(context.getApplicationContext(), PlayLedger.interval());
        } catch (Exception ignored) { }
    }
}
