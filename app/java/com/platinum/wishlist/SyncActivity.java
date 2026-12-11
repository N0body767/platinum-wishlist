package com.platinum.wishlist;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 站内同步页：用 App 自己的 WebView 登录 PSNINE 并触发站内「同步」，
 * 返回时把 RESULT_OK 交给 MainActivity，由它带着 Cookie 重新抓取个人主页。
 *
 * 为什么必须这么做：PSNINE 的奖杯同步是登录态下的站内操作，且 60 分钟只能触发一次，
 * 没有任何公开接口可以让第三方直接调用。想拿到最新数据，只能带着登录会话去点那一下。
 */
public class SyncActivity extends Activity {

    private static final String UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

    private WebView web;
    private TextView hint;
    private int clicks = 0;
    private String targetUrl;
    private int redirects = 0;
    private boolean errShown = false;

    /** PSNINE 返回 4xx 时给的说明页；Chromium 自己只会显示 ERR_HTTP_RESPONSE_CODE_FAILURE */
    private String errorPage(int code, String url) {
        boolean notFound = code == 404;
        String title = notFound ? "PSNINE 上没有这个账号的页面" : "PSNINE 拒绝了这次访问";
        String why;
        if (notFound) {
            why = "PSNINE 只给「在站内绑定并同步过」的账号建个人页，没收录就返回 404。<br><br>"
                + "常见原因：<br>1. 还没在 PSNINE 绑定过这个 PSN ID<br>"
                + "2. <b>PSN 改过名</b>，站点仍按旧 ID 建档 —— 回 App 在第二个输入框填曾用名<br>"
                + "3. ID 打错（PSN 在线 ID 区分大小写）";
        } else if (code == 403) {
            why = "可能触发了站点的访问频率限制，或该主页被设为不公开。<br><br>"
                + "等几分钟再试；仍不行就去 PSNINE 检查隐私设置。";
        } else {
            why = "PSNINE 返回了 " + code + "。稍后重试，或先用浏览器打开确认页面是否正常。";
        }
        return "<!DOCTYPE html><html><head><meta charset=\"utf-8\">"
            + "<meta name=\"viewport\" content=\"width=device-width,initial-scale=1\">"
            + "<style>body{margin:0;padding:28px 22px;background:#fff;color:#111827;"
            + "font:15px/1.7 -apple-system,'PingFang SC','Microsoft YaHei',sans-serif}"
            + "h1{font-size:17px;margin:0 0 12px}p{font-size:13.5px;color:#4B5563;margin:0 0 20px}"
            + "a.btn{display:block;text-align:center;background:#0070D1;color:#fff;"
            + "text-decoration:none;padding:12px;border-radius:10px;font-weight:600;font-size:14px}"
            + ".url{margin-top:16px;font-size:11.5px;color:#9CA3AF;word-break:break-all}</style></head><body>"
            + "<h1>" + title + "</h1><p>" + why + "</p>"
            + "<a class=\"btn\" href=\"https://www.psnine.com/auth/user/login\">去 PSNINE 登录 / 绑定</a>"
            + "<div class=\"url\">" + (url == null ? "" : url) + "</div></body></html>";
    }

    private void showHttpError(int code, String url) {
        errShown = true;
        say(code == 404
                ? "PSNINE 未收录该账号，需先在站内绑定并同步"
                : "PSNINE 拒绝访问（" + code + "），可稍后重试");
        if (web != null) {
            web.loadDataWithBaseURL("https://www.psnine.com/",
                    errorPage(code, url), "text/html", "utf-8", null);
        }
    }

    /** 注入到页面的自动同步脚本：找到「同步」控件点一下，并把状态回报原生。 */
    private static final String AUTO_JS =
        "(function(){"
      + "var st=function(m){try{AndroidSync.state(m)}catch(e){}};"
      + "var leaf=function(el){var t=(el.innerText||el.textContent||'').replace(/\\s+/g,' ').trim();return t;};"
      + "var hit=function(){"
      + "  var all=document.querySelectorAll('a,button,span,div,li,td'),best=null,bt=99;"
      + "  for(var i=0;i<all.length;i++){var e=all[i],t=leaf(e);"
      + "    if(!t||t.length>6)continue;"
      + "    if(!/^(同步|同步数据|同步奖杯|立即同步|更新资料|更新数据|刷新资料|更新)$/.test(t))continue;"
      + "    if(t.length<bt){bt=t.length;best=e;}"
      + "  }"
      + "  if(!best)return null;"
      + "  var a=best.closest?best.closest('a,button'):null;"
      + "  return a||best;"
      + "};"
      + "var pwd=function(){return document.querySelector('input[type=password]')};"
      + "var n=0;"
      + "function tick(){"
      + "  n++;"
      + "  if(pwd()){st('login');return;}"
      + "  var el=hit();"
      + "  if(el){"
      + "    var allow=true;try{allow=AndroidSync.clickAllowed()}catch(e){}"
      + "    if(!allow){st('ready');return;}"
      + "    try{el.click()}catch(e){}"
      + "    st('clicked');"
      + "    setTimeout(function(){st('ready')},3600);"
      + "    return;"
      + "  }"
      + "  if(n<14){setTimeout(tick,700);}else{st('manual');}"
      + "}"
      + "setTimeout(tick,500);"
      + "})();";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String url = getIntent() != null ? getIntent().getStringExtra("url") : null;
        if (url == null) { finish(); return; }
        targetUrl = url;

        if (Build.VERSION.SDK_INT >= 21) {
            getWindow().setStatusBarColor(Color.parseColor("#F4F6F9"));
            getWindow().setNavigationBarColor(Color.WHITE);
        }
        if (Build.VERSION.SDK_INT >= 23) {
            View dv = getWindow().getDecorView();
            int flags = dv.getSystemUiVisibility() | View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) flags |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            dv.setSystemUiVisibility(flags);
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);

        /* ---------- 顶部栏 ---------- */
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.VERTICAL);
        bar.setBackgroundColor(Color.parseColor("#F4F6F9"));

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        row.setPadding(dp(8), dp(6), dp(8), dp(6));

        TextView close = new TextView(this);
        close.setText("关闭");
        close.setTextSize(14);
        close.setTextColor(Color.parseColor("#5A6472"));
        close.setPadding(dp(10), dp(10), dp(10), dp(10));
        close.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) { setResult(RESULT_CANCELED); finish(); }
        });

        TextView title = new TextView(this);
        title.setText("PSNINE 同步");
        title.setTextSize(16);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setTextColor(Color.parseColor("#111827"));
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams tlp = new LinearLayout.LayoutParams(0,
                ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
        title.setLayoutParams(tlp);

        TextView done = new TextView(this);
        done.setText("回传");
        done.setTextSize(14);
        done.setTypeface(Typeface.DEFAULT_BOLD);
        done.setTextColor(Color.parseColor("#0070D1"));
        done.setPadding(dp(10), dp(10), dp(10), dp(10));
        done.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) { setResult(RESULT_OK); finish(); }
        });

        row.addView(close);
        row.addView(title);
        row.addView(done);

        hint = new TextView(this);
        hint.setText("在页面里完成同步后，点右上角「回传」");
        hint.setTextSize(11);
        hint.setTextColor(Color.parseColor("#6B7280"));
        hint.setPadding(dp(18), 0, dp(18), dp(8));

        bar.addView(row);
        bar.addView(hint);
        root.addView(bar, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        /* ---------- 网页 ---------- */
        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setUserAgentString(UA);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= 21) cm.setAcceptThirdPartyCookies(web, true);

        web.addJavascriptInterface(new SyncBridge(), "AndroidSync");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String u) {
                if (errShown) return;
                if (u == null || !u.contains("psnine.com")) return;
                // 登录后被弹回首页时，自动回到目标主页继续同步
                if (redirects < 2 && targetUrl != null
                        && u.indexOf("/psnid/") < 0 && u.indexOf("/auth/") < 0) {
                    redirects++;
                    view.loadUrl(targetUrl);
                    return;
                }
                view.evaluateJavascript(AUTO_JS, null);
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest req,
                                            WebResourceResponse res) {
                if (req == null || !req.isForMainFrame()) return;
                String u = req.getUrl() == null ? "" : req.getUrl().toString();
                if (u.indexOf("psnine.com") < 0) return;
                int code = res == null ? 0 : res.getStatusCode();
                if (code >= 400) showHttpError(code, u);
            }
        });

        root.addView(web, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
        web.loadUrl(url);
    }

    private int dp(int v) {
        return Math.round(getResources().getDisplayMetrics().density * v);
    }

    private void say(final String msg) {
        runOnUiThread(new Runnable() {
            @Override
            public void run() { if (hint != null) hint.setText(msg); }
        });
    }

    private class SyncBridge {
        @JavascriptInterface
        public boolean clickAllowed() {
            if (clicks >= 1) return false;
            clicks++;
            return true;
        }

        @JavascriptInterface
        public void state(String m) {
            if ("login".equals(m)) {
                say("请先登录 PSNINE，登录后会自动触发同步");
            } else if ("clicked".equals(m)) {
                say("已触发站内同步，等待 PSNINE 刷新数据…");
            } else if ("ready".equals(m)) {
                say("同步完成，点右上角「回传」把数据取回 App");
            } else if ("manual".equals(m)) {
                say("没找到自动同步按钮，请手动点页面里的「同步」，再点「回传」");
            }
        }
    }

    @Override
    public void onBackPressed() {
        setResult(RESULT_CANCELED);
        finish();
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.loadUrl("about:blank");
        }
        super.onDestroy();
    }
}
