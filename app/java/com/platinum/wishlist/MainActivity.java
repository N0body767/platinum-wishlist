package com.platinum.wishlist;

import android.app.Activity;
import android.content.ContentValues;
import android.content.ClipData;
import android.content.Intent;
import android.content.ClipboardManager;
import android.content.Context;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.net.Uri;
import java.io.File;
import java.io.FileOutputStream;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

public class MainActivity extends Activity {

    private static final String HOST = "appassets.local";
    private static final String HOME_URL = "https://" + HOST + "/index.html";
    private static final String UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";

    private static final int REQ_SYNC = 1001;
    private static final int REQ_BACKUP_SAVE = 1002;
    private static final int REQ_BACKUP_OPEN = 1003;

    private String backupPendingText = null;
    private String backupPendingCid = null;

    /* 游戏生涯：内嵌拾光游记（gamewite.com）。对方有 X-Frame-Options: SAMEORIGIN，
       不能在本地页里用 iframe，所以叠一层独立 WebView，底部让出 tabbar 的高度。 */
    private static final String CAREER_URL = "https://www.gamewite.com/";

    private WebView web;
    private WebView career;
    private FrameLayout root;
    private int careerBottomPx = 0;
    private boolean careerWanted = false;
    private boolean careerFailed = false;
    private boolean careerLoaded = false;
    // career.onPause() 之后必须成对 onResume()，否则隐藏预热中的 WebView 会一直停在暂停态，点开就是白屏
    private boolean careerPaused = false;
    private final Handler ui = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        Window w = getWindow();
        w.setStatusBarColor(Color.parseColor("#F4F6F9"));
        w.setNavigationBarColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 23) {
            android.view.View dv = w.getDecorView();
            int flags = dv.getSystemUiVisibility() | android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= 26) {
                flags |= android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            }
            dv.setSystemUiVisibility(flags);
        }
        if (Build.VERSION.SDK_INT >= 28) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode =
                    WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }

        CookieManager.getInstance().setAcceptCookie(true);

        web = new WebView(this);
        web.setBackgroundColor(Color.WHITE);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                return serveAsset(request.getUrl());
            }
        });
        web.setWebChromeClient(new WebChromeClient());
        web.addJavascriptInterface(new Bridge(), "Android");

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        root.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        career = buildCareer();
        // 用 INVISIBLE 而不是 GONE：GONE 时 WebView 尺寸为 0，站点会按 0 宽渲染，
        // 再显示出来时响应式布局就错位了。INVISIBLE 仍参与测量但不绘制、不吃触摸。
        career.setVisibility(View.INVISIBLE);
        root.addView(career, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT));

        setContentView(root);
        web.loadUrl(HOME_URL);
        preloadCareer();
        // 后台每 2 小时记一次 PSN 游玩时长增量：报告页的 当日/当月/当年 时长不用手动同步
        try { PlayLedger.schedule(getApplicationContext(), PlayLedger.interval()); } catch (Exception ignored) { }
    }

    /**
     * 静默预热：站点首屏要跨境外链十几个 chunk，冷启动实测 TLS 2.3s + TTFB 2.6s，
     * 等用户点 tab 才开始请求就是 6~8 秒的白屏。这里在启动 2.2s 后（Wi-Fi 下）
     * 先把页面拉下来，用户真点开时基本已经就绪。
     */
    private void preloadCareer() {
        ui.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (career == null || careerWanted || careerFailed) return;
                String cur = career.getUrl();
                if (cur != null && cur.length() > 0) return;
                if (!onWifiOrEthernet()) return;
                career.setAlpha(0f);
                career.loadUrl(CAREER_URL);
            }
        }, 2200);
    }

    /**
     * 是否在 Wi-Fi / 有线网络下（用于决定要不要静默预热）。
     * 不能看 getActiveNetworkInfo().getType()：挂 VPN 时活跃网络是 TYPE_VPN，
     * 会误判为「非 Wi-Fi」而跳过预热。改为遍历所有网络，只要底层有
     * TRANSPORT_WIFI / TRANSPORT_ETHERNET 就算（VPN 叠加层不影响判断）。
     */
    private boolean onWifiOrEthernet() {
        try {
            android.net.ConnectivityManager cm =
                    (android.net.ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            android.net.Network[] nets = cm.getAllNetworks();
            if (nets != null) {
                for (android.net.Network n : nets) {
                    android.net.NetworkCapabilities nc = cm.getNetworkCapabilities(n);
                    if (nc == null) continue;
                    if (nc.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)
                            || nc.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET)) {
                        return true;
                    }
                }
            }
            // 兜底：极少数 ROM getAllNetworks 为空，退回活跃网络能力判断
            android.net.Network act = cm.getActiveNetwork();
            android.net.NetworkCapabilities ac = act == null ? null : cm.getNetworkCapabilities(act);
            if (ac == null) return false;
            return ac.hasTransport(android.net.NetworkCapabilities.TRANSPORT_WIFI)
                    || ac.hasTransport(android.net.NetworkCapabilities.TRANSPORT_ETHERNET);
        } catch (Exception e) {
            return false;
        }
    }

    /* ---------------- 游戏生涯（内嵌 gamewite） ---------------- */

    private WebView buildCareer() {
        WebView v = new WebView(this);
        v.setBackgroundColor(Color.WHITE);

        WebSettings cs = v.getSettings();
        cs.setJavaScriptEnabled(true);
        cs.setDomStorageEnabled(true);
        cs.setDatabaseEnabled(true);
        cs.setUseWideViewPort(true);
        cs.setLoadWithOverviewMode(true);
        cs.setSupportZoom(false);
        cs.setBuiltInZoomControls(false);
        cs.setCacheMode(WebSettings.LOAD_DEFAULT);
        // 站点是 Nuxt SPA，首屏要拉十几个 chunk（跨境 TLS 握手 + TTFB 各 2~4s），
        // 切走时保持离屏渲染，回来不用整页重绘。
        try { cs.setOffscreenPreRaster(true); } catch (Exception ignored) { }
        if (Build.VERSION.SDK_INT >= 21) {
            cs.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
            try { CookieManager.getInstance().setAcceptThirdPartyCookies(v, true); } catch (Exception ignored) { }
        }

        v.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handoffNonHttp(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handoffNonHttp(request.getUrl() == null ? null : request.getUrl().toString());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                // 主文档报错后 WebView 仍会回调 onPageFinished（错误页），不能当成加载成功
                if (careerFailed) return;
                careerLoaded = true;
                if (view.getAlpha() < 1f) {
                    view.animate().alpha(1f).setDuration(160).start();
                }
                notifyPage("window.__careerLoaded&&window.__careerLoaded()");
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                careerFailed = true;
                careerLoaded = false;
                if (!careerWanted) return;
                view.setAlpha(0f);
                notifyPage("window.__careerFail&&window.__careerFail('" + esc(description) + "')");
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                if (request == null || !request.isForMainFrame()) return;
                if (errorResponse == null || errorResponse.getStatusCode() < 400) return;
                careerFailed = true;
                careerLoaded = false;
                if (!careerWanted) return;
                view.setAlpha(0f);
                notifyPage("window.__careerFail&&window.__careerFail('HTTP " + errorResponse.getStatusCode() + "')");
            }

            /**
             * 切后台被系统回收内存 / 厂商省电策略杀进程时，WebView 渲染进程会直接死掉。
             * 不接管的话旧 WebView 会永久白屏，只能杀 App 重开；这里重建一个并重新加载。
             */
            @Override
            @android.annotation.TargetApi(26)
            public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail detail) {
                if (view != career) return false;
                recreateCareer();
                return true;
            }
        });
        v.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (newProgress < 100) {
                    notifyPage("window.__careerProgress&&window.__careerProgress(" + newProgress + ")");
                }
            }
        });
        return v;
    }

    /** 站内的 http/https 全部留在 App 内，其余协议（intent/tel/mailto）交给系统。 */
    private boolean handoffNonHttp(String url) {
        if (url == null) return false;
        String low = url.toLowerCase();
        if (low.startsWith("http://") || low.startsWith("https://")) return false;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(url)));
        } catch (Exception ignored) { }
        return true;
    }

    private void notifyPage(final String js) {
        ui.post(new Runnable() {
            @Override
            public void run() {
                if (web != null) web.evaluateJavascript(js, null);
            }
        });
    }

    private static String esc(String s) {
        if (s == null) return "";
        return s.replace("\\", "").replace("'", " ").replace("\"", " ").replace("\n", " ");
    }

    private void showCareer(int bottomPx) {
        if (career == null) return;
        careerBottomPx = Math.max(0, bottomPx);
        FrameLayout.LayoutParams lp = (FrameLayout.LayoutParams) career.getLayoutParams();
        if (lp == null) {
            lp = new FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT);
        }
        if (lp.bottomMargin != careerBottomPx) {
            lp.bottomMargin = careerBottomPx;
            career.setLayoutParams(lp);
        }
        if (careerPaused) {
            career.onResume();
            careerPaused = false;
        }
        careerWanted = true;
        career.setVisibility(View.VISIBLE);
        String cur = career.getUrl();
        if (cur == null || cur.length() == 0 || careerFailed) {
            careerFailed = false;
            careerLoaded = false;
            career.setAlpha(0f);
            career.loadUrl(CAREER_URL);
            notifyPage("window.__careerBegin&&window.__careerBegin()");
        } else {
            // 已加载完成：确保完全不透明，并主动触发一次重绘，避免离屏预热回来只有白底
            if (careerLoaded) {
                career.setAlpha(1f);
                notifyPage("window.__careerLoaded&&window.__careerLoaded()");
            }
            career.requestLayout();
            career.invalidate();
        }
    }

    private void hideCareer() {
        careerWanted = false;
        if (career != null) career.setVisibility(View.INVISIBLE);
    }

    private void reloadCareer() {
        if (career == null) return;
        careerWanted = true;
        careerFailed = false;
        careerLoaded = false;
        career.setAlpha(0f);
        career.loadUrl(CAREER_URL);
        notifyPage("window.__careerBegin&&window.__careerBegin()");
    }

    /** 渲染进程被系统回收后，旧 WebView 已不可用，只能整个换新并按原状态恢复。 */
    private void recreateCareer() {
        if (career == null || root == null) return;
        final boolean wasWanted = careerWanted;
        final int bottom = careerBottomPx;
        try {
            root.removeView(career);
            career.destroy();
        } catch (Exception ignored) { }
        careerFailed = false;
        careerLoaded = false;
        careerPaused = false;
        careerWanted = false;
        career = buildCareer();
        career.setAlpha(0f);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT);
        lp.bottomMargin = bottom;
        career.setVisibility(View.INVISIBLE);
        root.addView(career, lp);
        if (wasWanted) {
            careerWanted = true;
            career.setVisibility(View.VISIBLE);
            career.setAlpha(0f);
            career.loadUrl(CAREER_URL);
            notifyPage("window.__careerBegin&&window.__careerBegin()");
        } else {
            // 用户不在游戏生涯页：补一次静默预热，下次点开就有内容
            ui.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (career == null || careerWanted || careerFailed) return;
                    String cur = career.getUrl();
                    if (cur != null && cur.length() > 0) return;
                    career.setAlpha(0f);
                    career.loadUrl(CAREER_URL);
                }
            }, 600);
        }
    }

    /**
     * 用 https://appassets.local/ 这个虚拟域名提供本地资源。
     * 相比 file:// ，https 源能正常使用 localStorage（清单持久化）。
     */
    private WebResourceResponse serveAsset(android.net.Uri uri) {
        if (uri == null || !HOST.equals(uri.getHost())) return null;
        String path = uri.getPath();
        if (path == null || path.equals("/")) path = "/index.html";
        String assetPath = "www" + path;
        try {
            java.io.InputStream in = getAssets().open(assetPath);
            String mime = "text/plain";
            if (assetPath.endsWith(".html")) mime = "text/html";
            else if (assetPath.endsWith(".css")) mime = "text/css";
            else if (assetPath.endsWith(".js")) mime = "application/javascript";
            else if (assetPath.endsWith(".png")) mime = "image/png";
            else if (assetPath.endsWith(".jpg") || assetPath.endsWith(".jpeg")) mime = "image/jpeg";
            else if (assetPath.endsWith(".svg")) mime = "image/svg+xml";

            java.util.Map<String, String> headers = new java.util.HashMap<String, String>();
            headers.put("Cache-Control", "no-store");
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    new java.util.HashMap<String, String>(),
                    new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    @Override
    public void onBackPressed() {
        if (careerWanted) {
            if (career != null && career.canGoBack()) {
                career.goBack();
                return;
            }
            hideCareer();
            web.evaluateJavascript("goPage('home')", null);
            return;
        }
        web.evaluateJavascript(
                "(function(){try{return !!(window.__onBack && window.__onBack())}catch(e){return false}})()",
                new android.webkit.ValueCallback<String>() {
                    @Override
                    public void onReceiveValue(String value) {
                        if (!"true".equals(value)) {
                            finish();
                        }
                    }
                });
    }

    /* ------------------------- JS bridge ------------------------- */

    /* ---------------- psnine 访问节流 ---------------- */
    private static final java.util.Random RND = new java.util.Random();
    private long psnineLastAt = 0;
    private long psnineBlockedUntil = 0;

    /**
     * psnine 专用请求：每次间隔 320~700ms 随机，403/429 时退避重试一次，
     * 仍失败则整轮冷却 10 分钟（避免把临时限流升级成封 IP）。
     */
    private HttpResult psnineGet(String urlStr) throws Exception {
        long now = System.currentTimeMillis();
        if (now < psnineBlockedUntil) {
            long min = Math.max(1, (psnineBlockedUntil - now) / 60000L);
            throw new Exception("PSNINE 暂时限制了访问，请 " + min + " 分钟后再试");
        }
        long gap = 320 + RND.nextInt(380);
        long wait = psnineLastAt + gap - now;
        if (wait > 0) Thread.sleep(wait);
        psnineLastAt = System.currentTimeMillis();

        HttpResult r = httpGet(urlStr);
        if (r.code == 403 || r.code == 429) {
            Thread.sleep(3000 + RND.nextInt(2000));
            psnineLastAt = System.currentTimeMillis();
            r = httpGet(urlStr);
            if (r.code == 403 || r.code == 429) {
                psnineBlockedUntil = System.currentTimeMillis() + 10 * 60 * 1000L;
            }
        }
        return r;
    }

    private class Bridge {

        /** 当前 App 版本号（versionName），供前端「检查更新」对比用 */
        @JavascriptInterface
        public String appVersion() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
            } catch (Exception e) {
                return "";
            }
        }

        /**
         * 检查更新：优先读 GitHub 网页的 releases.atom（不限流），
         * 失败再退回 api.github.com 的 /releases/latest（匿名 60 次/小时，容易 403 限流）。
         * 两条路都归一成同一份 JSON 交给前端解析。
         */
        @JavascriptInterface
        public void checkUpdate(final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload = null;
                    String err = null;
                    // 1) atom 源：github.com 网页端点，无 API 限流
                    try {
                        HttpResult r = githubGet(
                                "https://github.com/N0body767/platinum-wishlist/releases.atom",
                                "application/atom+xml,application/xml;q=0.9,*/*;q=0.8");
                        if (r.code == 200) {
                            String p = GitHubAtomParser.parseLatest(r.body);
                            if (p != null && p.startsWith("{\"ok\":true")) payload = p;
                            else err = p;
                        } else {
                            err = "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                    "GitHub 返回 " + r.code + "，请稍后重试") + "}";
                        }
                    } catch (Exception e) {
                        err = "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                "无法连接 GitHub：" + msgOf(e)) + "}";
                    }
                    // 2) 兜底 API
                    if (payload == null) {
                        try {
                            HttpResult r2 = githubGet(
                                    "https://api.github.com/repos/N0body767/platinum-wishlist/releases/latest",
                                    "application/vnd.github+json");
                            if (r2.code == 404) {
                                payload = "{\"ok\":false,\"msg\":\"还没有已发布的版本\"}";
                            } else if (r2.code == 403 || r2.code == 429) {
                                payload = err != null ? err
                                        : "{\"ok\":false,\"msg\":\"GitHub 接口限流，请稍后再试\"}";
                            } else if (r2.code != 200) {
                                payload = err != null ? err
                                        : "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                                "GitHub 返回 " + r2.code + "，请稍后重试") + "}";
                            } else {
                                payload = r2.body;
                            }
                        } catch (Exception e) {
                            payload = err != null ? err
                                    : "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                            "无法连接 GitHub：" + msgOf(e)) + "}";
                        }
                    }
                    final String js = "window.__onUpdate&&window.__onUpdate("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void search(final String keyword, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload;
                    try {
                        HttpResult r = psnineGet(PsnineParser.searchUrl(keyword));
                        if (r.code != 200) {
                            throw new Exception("PSNINE 返回 " + r.code + "，请稍后重试");
                        }
                        payload = PsnineParser.parse(r.body);
                    } catch (Exception e) {
                        payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(msgOf(e)) + "}";
                    }
                    final String js = "window.__onResults&&window.__onResults("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void user(final String psnId, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload;
                    try {
                        HttpResult r = psnineGet(PsnineUserParser.userUrl(psnId));
                        if (r.code == 404) {
                            payload = "{\"ok\":false,\"msg\":\"未找到该 PSN ID，请检查拼写\"}";
                        } else if (r.code != 200) {
                            payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                    "PSNINE 返回 " + r.code + "，请稍后重试") + "}";
                        } else {
                            payload = PsnineUserParser.parse(r.body);
                        }
                    } catch (Exception e) {
                        payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(msgOf(e)) + "}";
                    }
                    final String js = "window.__onUser&&window.__onUser("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void games(final String psnId, final String pageStr, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload;
                    int page = 1;
                    try {
                        page = Integer.parseInt(pageStr.trim());
                    } catch (Exception ignored) { }
                    try {
                        HttpResult r = psnineGet(PsnineGamesParser.listUrl(psnId, page));
                        if (r.code == 404) {
                            payload = "{\"ok\":false,\"msg\":\"未找到该 PSN ID 的游戏记录\"}";
                        } else if (r.code != 200) {
                            payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                    "PSNINE 返回 " + r.code + "，请稍后重试") + "}";
                        } else {
                            payload = PsnineGamesParser.parse(r.body, page);
                        }
                    } catch (Exception e) {
                        payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(msgOf(e)) + "}";
                    }
                    final String js = "window.__onGames&&window.__onGames("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        /**
         * 扫 psnine 全部游戏记录，只留下已白金（白 ≥ 1）的条目。
         * 主页「已白金」区用它，最多翻 12 页；遇到非 200 就带着已拿到的数据返回。
         */
        @JavascriptInterface
        public void platGames(final String psnId, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload;
                    try {
                        org.json.JSONArray items = new org.json.JSONArray();
                        int pages = 0, total = 0;
                        boolean limited = false;
                        for (int page = 1; page <= 12; page++) {
                            HttpResult r = psnineGet(PsnineGamesParser.listUrl(psnId, page));
                            if (r.code == 403 || r.code == 429) limited = true;
                            if (r.code != 200) break;
                            org.json.JSONObject res = new org.json.JSONObject(
                                    PsnineGamesParser.parse(r.body, page));
                            org.json.JSONArray arr = res.optJSONArray("items");
                            if (arr == null || arr.length() == 0) break;
                            pages = page;
                            total += arr.length();
                            for (int i = 0; i < arr.length(); i++) {
                                org.json.JSONObject it = arr.optJSONObject(i);
                                if (it == null) continue;
                                if (it.optInt("white", 0) > 0) items.put(it);
                            }
                            if (!res.optBoolean("hasMore", false)) break;
                        }
                        payload = "{\"ok\":true,\"items\":" + items.toString()
                                + ",\"pages\":" + pages + ",\"total\":" + total
                                + ",\"limited\":" + limited + "}";
                    } catch (Exception e) {
                        payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(msgOf(e)) + "}";
                    }
                    final String js = "window.__onPlat&&window.__onPlat("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void trophies(final String pid, final String psnId, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload = null;
                    try {
                        // 统计走 PSN 官方：PS App 上一拿杯就能看到，不必等 PSNINE 同步
                        String psn = PsnTrophies.fetch(MainActivity.this, pid);
                        String psnFail = "", psnDbg = "";
                        boolean psnOk = false;
                        if (psn != null) {
                            try {
                                org.json.JSONObject o = new org.json.JSONObject(psn);
                                psnOk = o.optBoolean("ok", false);
                                if (!psnOk) {
                                    psnFail = o.optString("msg", "PSN 官方读取失败");
                                    psnDbg = o.optString("dbg", "");
                                }
                            } catch (Exception ignored) { }
                        } else {
                            psnFail = "PSN 官方无返回";
                        }

                        if (psnOk) {
                            payload = psn;
                            // 攻略仍来自 PSNINE，只补「攻略页 id + 条数」，拿不到不影响统计
                            try {
                                HttpResult r = psnineGet(PsnineTrophies.url(pid, psnId));
                                if (r.code == 200) payload = PsnTrophies.mergeTips(payload, r.body);
                            } catch (Exception ignored) { }
                        } else {
                            // 官方不可用 → 回退 PSNINE，但把官方失败原因一起带给前端
                            HttpResult r = psnineGet(PsnineTrophies.url(pid, psnId));
                            if (r.code == 200) {
                                payload = PsnineTrophies.parse(r.body);
                                try {
                                    org.json.JSONObject o = new org.json.JSONObject(payload);
                                    o.put("psnFail", psnFail);
                                    o.put("psnDbg", psnDbg);
                                    payload = o.toString();
                                } catch (Exception ignored) { }
                            } else {
                                payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(
                                        "PSN 官方：" + psnFail + "；PSNINE " + r.code
                                        + "。可在「我的」检查 NPSSO 后重试") + "}";
                            }
                        }
                    } catch (Exception e) {
                        payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(msgOf(e)) + "}";
                    }
                    final String js = "window.__onTrophies&&window.__onTrophies("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        /** 按 pid 反查“我的完成度 + 已获得的四色奖杯数”，逐页扫到全部命中为止 */
        @JavascriptInterface
        public void progress(final String psnId, final String idCsv, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload;
                    try {
                        java.util.HashSet<String> want = new java.util.HashSet<String>();
                        for (String s : idCsv.split(",")) {
                            String v = s.trim();
                            if (v.length() > 0) want.add(v);
                        }
                        org.json.JSONObject map = new org.json.JSONObject();
                        int found = 0;
                        for (int page = 1; page <= 9 && found < want.size(); page++) {
                            HttpResult r = psnineGet(PsnineGamesParser.listUrl(psnId, page));
                            if (r.code != 200) break;
                            org.json.JSONObject res = new org.json.JSONObject(
                                    PsnineGamesParser.parse(r.body, page));
                            org.json.JSONArray arr = res.optJSONArray("items");
                            if (arr == null || arr.length() == 0) break;
                            for (int i = 0; i < arr.length(); i++) {
                                org.json.JSONObject it = arr.optJSONObject(i);
                                if (it == null) continue;
                                String id = it.optString("id", "");
                                if (!want.contains(id) || map.has(id)) continue;
                                map.put(id, it);
                                found++;
                            }
                            if (!res.optBoolean("hasMore", false)) break;
                        }
                        payload = "{\"ok\":true,\"map\":" + map.toString() + "}";
                    } catch (Exception e) {
                        payload = "{\"ok\":false,\"msg\":" + JSONObject.quote(msgOf(e)) + "}";
                    }
                    final String js = "window.__onProgress&&window.__onProgress("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        /** 读取 PSN 官方游玩时长（NPSSO 换取令牌后拉 gamelist） */
        @JavascriptInterface
        public void psn(final String npsso, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload = PsnPlaytime.fetch(MainActivity.this, npsso);
                    final String js = "window.__onPsn&&window.__onPsn("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void psnForget() {
            try {
                PsnPlaytime.forget(MainActivity.this);
            } catch (Exception ignored) { }
        }

        /** 按 psnine 游戏 id 批量取英文原名 + NPWR，用于把中文清单对齐到 PSN 记录 */
        @JavascriptInterface
        public void psnineAlias(final String pidsCsv, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload = PsnineAlias.fetch(pidsCsv);
                    final String js = "window.__onAlias&&window.__onAlias("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        @JavascriptInterface
        public void syncProfile(final String psnId) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        Intent it = new Intent(MainActivity.this, SyncActivity.class);
                        it.putExtra("url", PsnineUserParser.userUrl(psnId));
                        startActivityForResult(it, REQ_SYNC);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "打不开同步页",
                                Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void openUrl(final String url) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        android.content.Intent it = new android.content.Intent(
                                android.content.Intent.ACTION_VIEW, Uri.parse(url));
                        it.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(it);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "打不开链接，请检查是否安装了浏览器",
                                Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        /** 跳 B 站 App 搜索攻略视频：优先唤起 B 站客户端，没装则退回浏览器搜索页 */
        @JavascriptInterface
        public void openBilibili(final String keyword) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    String kw = keyword == null ? "" : keyword.trim();
                    String enc = Uri.encode(kw);
                    String[] pkgs = {"tv.danmaku.bili", "tv.danmaku.bilibilihd"};
                    for (String pkg : pkgs) {
                        try {
                            Intent it = new Intent(Intent.ACTION_VIEW,
                                    Uri.parse("bilibili://search?keyword=" + enc));
                            it.setPackage(pkg);
                            it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                            startActivity(it);
                            return;
                        } catch (Exception ignored) { }
                    }
                    try {
                        Intent it = new Intent(Intent.ACTION_VIEW,
                                Uri.parse("https://search.bilibili.com/all?keyword=" + enc));
                        it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                        startActivity(it);
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "打不开链接，请检查是否安装了 B 站或浏览器",
                                Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void copy(final String text) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        ClipboardManager cm =
                                (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                        if (cm != null) cm.setPrimaryClip(ClipData.newPlainText("platinum", text));
                    } catch (Exception ignored) { }
                }
            });
        }

        /** 把前端工作日志写成 txt，交给系统分享（微信/邮件/文件管理器都行） */
        @JavascriptInterface
        public void saveLog(final String text) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        java.io.File f = LogProvider.file(MainActivity.this);
                        java.io.FileOutputStream fos = new java.io.FileOutputStream(f);
                        fos.write((text == null ? "" : text).getBytes("UTF-8"));
                        fos.close();

                        Intent send = new Intent(Intent.ACTION_SEND);
                        send.setType("text/plain");
                        send.putExtra(Intent.EXTRA_STREAM, LogProvider.uri());
                        send.putExtra(Intent.EXTRA_SUBJECT, "白金鹅 工作日志");
                        send.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                        startActivity(Intent.createChooser(send, "导出工作日志"));
                    } catch (Exception e) {
                        try {
                            ClipboardManager cm =
                                    (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                            if (cm != null) {
                                cm.setPrimaryClip(ClipData.newPlainText("platinum-log",
                                        text == null ? "" : text));
                            }
                        } catch (Exception ignored) { }
                        Toast.makeText(MainActivity.this, "已复制到剪贴板（分享失败: "
                                + e.getClass().getSimpleName() + "）", Toast.LENGTH_LONG).show();
                    }
                }
            });
        }

        /** 导出备份：弹系统“保存文件”选择器，选好位置后把 JSON 写过去（免存储权限） */
        @JavascriptInterface
        public void exportBackup(final String json, final String name) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        backupPendingText = json == null ? "" : json;
                        Intent it = new Intent(Intent.ACTION_CREATE_DOCUMENT);
                        it.addCategory(Intent.CATEGORY_OPENABLE);
                        it.setType("application/json");
                        it.putExtra(Intent.EXTRA_TITLE,
                                (name == null || name.isEmpty()) ? "platinum-backup.json" : name);
                        startActivityForResult(it, REQ_BACKUP_SAVE);
                    } catch (Exception e) {
                        backupPendingText = null;
                        Toast.makeText(MainActivity.this, "打不开文件选择器",
                                Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        /** 恢复备份：弹系统“选择文件”，把文本读回交给前端校验 */
        @JavascriptInterface
        public void pickBackup(final String callbackId) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        backupPendingCid = callbackId;
                        Intent it = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                        it.addCategory(Intent.CATEGORY_OPENABLE);
                        it.setType("*/*");
                        it.putExtra(Intent.EXTRA_MIME_TYPES,
                                new String[]{"application/json", "text/plain", "application/octet-stream"});
                        startActivityForResult(it, REQ_BACKUP_OPEN);
                    } catch (Exception e) {
                        backupPendingCid = null;
                        Toast.makeText(MainActivity.this, "打不开文件选择器",
                                Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        @JavascriptInterface
        public void toast(final String msg) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show();
                }
            });
        }

        /* --- 游戏生涯 tab --- */

        @JavascriptInterface
        public void careerOpen(final int bottomPx) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    showCareer(bottomPx);
                }
            });
        }

        @JavascriptInterface
        public void careerClose() {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    hideCareer();
                }
            });
        }

        @JavascriptInterface
        public void careerRetry(final int bottomPx) {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    showCareer(bottomPx);
                    reloadCareer();
                }
            });
        }

        /** 有网站在 App 内打不开时的兜底：用系统浏览器打开。 */
        @JavascriptInterface
        public void careerExternal() {
            ui.post(new Runnable() {
                @Override
                public void run() {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(CAREER_URL)));
                    } catch (Exception e) {
                        Toast.makeText(MainActivity.this, "没有可用的浏览器", Toast.LENGTH_SHORT).show();
                    }
                }
            });
        }

        /* --- 拾光游记（gamewite）游玩日记：用内嵌 WebView 的登录会话读 PS 端当日记录 --- */

        /**
         * 同步某一天的游玩日记（仅 PlayStation 端）。
         * 直接带 WebView 里的 gamewite 登录 Cookie 调站内只读接口 /api/me/archive/playtime-calendar，
         * 返回 {"ok":true,"day":"YYYY-MM-DD","totalSeconds":秒,"games":[{"titleId","name","imageUrl",
         * "platform","psnCategory","seconds","sessions":[{"startedAt","endedAt","active"}]}]}；
         * 未登录返回 {"ok":false,"code":"NO_LOGIN",...}，前端提示去「游戏生涯」登录拾光游记。
         */
        @JavascriptInterface
        public void gwDiary(final String day, final String weekStart, final String throughDay, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String payload;
                    try {
                        if (!isYmd(day) || !isYmd(weekStart) || !isYmd(throughDay)) {
                            payload = gwErr("BAD_DAY", "日期参数不正确");
                        } else {
                            String ck = "";
                            try { ck = CookieManager.getInstance().getCookie("https://www.gamewite.com"); } catch (Exception ignored) { }
                            if (ck == null || ck.length() == 0) {
                                payload = gwErr("NO_LOGIN", "请先在「游戏生涯」里登录拾光游记");
                            } else {
                                String base = "https://www.gamewite.com/api/me/archive";
                                String q = "/playtime-calendar?weekStart=" + weekStart + "&includeGames=true&throughDay="
                                        + throughDay + "&preferredDay=" + day + "&platform=psn";
                                HttpResult r = gwGet(base + q, ck);
                                JSONObject root = null;
                                if (r.body != null && r.body.length() > 0) {
                                    try { root = new JSONObject(r.body); } catch (Exception ignored) { }
                                }
                                String code = root == null ? "" : root.optString("code");
                                if (r.code == 401 || "UNAUTHENTICATED".equals(code)) {
                                    payload = gwErr("NO_LOGIN", "请先在「游戏生涯」里登录拾光游记");
                                } else if (r.code != 200 || root == null || root.optJSONObject("data") == null) {
                                    String m = root == null ? "" : root.optString("message");
                                    payload = gwErr("GW_HTTP", m.length() > 0 ? m : ("拾光游记返回 " + r.code + "，请稍后重试"));
                                } else {
                                    JSONObject data = root.optJSONObject("data");
                                    long total = 0;
                                    JSONArray days = data.optJSONArray("days");
                                    if (days != null) {
                                        for (int i = 0; i < days.length(); i++) {
                                            JSONObject dd = days.optJSONObject(i);
                                            if (dd == null) continue;
                                            if (day.equals(dd.optString("playDay")) && "psn".equals(dd.optString("platform"))) {
                                                total = dd.optLong("seconds", 0);
                                                break;
                                            }
                                        }
                                    }
                                    JSONArray games = null;
                                    JSONObject fp = data.optJSONObject("firstPage");
                                    if (fp != null && day.equals(fp.optString("day"))) {
                                        String fplat = fp.optString("platform");
                                        if (fplat.length() == 0 || "psn".equals(fplat)) games = fp.optJSONArray("games");
                                    }
                                    // firstPage 可能给的是本周另一天（当天没记录时）；有总时长却没拿到明细，再单查当天
                                    if (games == null && total > 0) {
                                        HttpResult r2 = gwGet(base + "/playtime-calendar/games?day=" + day + "&platform=psn&page=1", ck);
                                        if (r2.code == 200 && r2.body != null && r2.body.length() > 0) {
                                            JSONObject r2root = new JSONObject(r2.body);
                                            JSONObject d2 = r2root.optJSONObject("data");
                                            if (d2 != null) games = d2.optJSONArray("items");
                                        }
                                    }
                                    JSONArray out = new JSONArray();
                                    if (games != null) {
                                        for (int i = 0; i < games.length(); i++) {
                                            JSONObject g = games.optJSONObject(i);
                                            if (g == null) continue;
                                            String plat = g.optString("platform");
                                            // 只保留 PlayStation 端记录
                                            if (plat.length() > 0 && !"psn".equals(plat)) continue;
                                            JSONObject o = new JSONObject();
                                            o.put("titleId", g.optString("titleId"));
                                            o.put("name", g.optString("name"));
                                            String imgU = g.optString("imageUrl");
                                            if (imgU.startsWith("/")) imgU = "https://www.gamewite.com" + imgU;
                                            o.put("imageUrl", imgU);
                                            o.put("platform", "psn");
                                            o.put("psnCategory", g.optString("psnCategory"));
                                            o.put("seconds", g.optLong("seconds", 0));
                                            JSONArray ss = g.optJSONArray("sessions");
                                            JSONArray so = new JSONArray();
                                            if (ss != null) {
                                                for (int j = 0; j < ss.length() && j < 24; j++) {
                                                    JSONObject s = ss.optJSONObject(j);
                                                    if (s == null) continue;
                                                    JSONObject x = new JSONObject();
                                                    x.put("startedAt", s.optLong("startedAt", 0));
                                                    x.put("endedAt", s.optLong("endedAt", 0));
                                                    x.put("active", s.optBoolean("active", false));
                                                    so.put(x);
                                                }
                                            }
                                            o.put("sessions", so);
                                            out.put(o);
                                        }
                                    }
                                    JSONObject res = new JSONObject();
                                    res.put("ok", true);
                                    res.put("day", day);
                                    res.put("totalSeconds", total);
                                    res.put("games", out);
                                    payload = res.toString();
                                }
                            }
                        }
                    } catch (Exception e) {
                        String m = e.getMessage();
                        payload = gwErr("GW_NET", "同步失败：" + (m == null || m.length() == 0 ? "请检查网络后重试" : m));
                    }
                    final String js = "window.__onGwDiary&&window.__onGwDiary("
                            + JSONObject.quote(callbackId) + "," + JSONObject.quote(payload) + ")";
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null) web.evaluateJavascript(js, null);
                        }
                    });
                }
            }).start();
        }

        /** 海报导出用：取远程封面图转成 dataURL，避免 Canvas 跨域污染（失败返回空串，前端用渐变首字兜底） */
        @JavascriptInterface
        public String gwImage(final String urlStr) {
            HttpURLConnection c = null;
            try {
                if (urlStr == null) return "";
                String u = urlStr.trim();
                if (!(u.startsWith("https://") || u.startsWith("http://"))) return "";
                c = (HttpURLConnection) new URL(u).openConnection();
                c.setRequestMethod("GET");
                c.setConnectTimeout(6000);
                c.setReadTimeout(9000);
                c.setInstanceFollowRedirects(true);
                c.setRequestProperty("User-Agent", UA);
                c.setRequestProperty("Accept", "image/avif,image/webp,image/*,*/*;q=0.8");
                c.setRequestProperty("Referer", "https://www.gamewite.com/");
                try {
                    String ck = CookieManager.getInstance().getCookie("https://www.gamewite.com");
                    if (ck != null && ck.length() > 0) c.setRequestProperty("Cookie", ck);
                } catch (Exception ignored) { }
                if (c.getResponseCode() != 200) return "";
                InputStream in = c.getInputStream();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) {
                    bos.write(buf, 0, n);
                    if (bos.size() > 3 * 1024 * 1024) { in.close(); return ""; }
                }
                in.close();
                byte[] data = bos.toByteArray();
                if (data.length == 0) return "";
                String ct = c.getContentType();
                String mime = "image/jpeg";
                if (ct != null) {
                    String low = ct.toLowerCase();
                    if (low.contains("png")) mime = "image/png";
                    else if (low.contains("webp")) mime = "image/webp";
                    else if (low.contains("gif")) mime = "image/gif";
                }
                return "data:" + mime + ";base64," + Base64.encodeToString(data, Base64.NO_WRAP);
            } catch (Exception e) {
                return "";
            } finally {
                if (c != null) c.disconnect();
            }
        }

        /* --- 游玩时长账本（后台定时记录 PSN 时长增量） --- */

        /** 读原生账本 JSON：{"days":{"yyyy-MM-dd":{tid:分钟}},"snap":{...}} */
        @JavascriptInterface
        public String playLedger() {
            try { return PlayLedger.read(getApplicationContext()); } catch (Exception e) { return ""; }
        }

        /** 前端拿到 PSN 游玩列表后回写账本（JS 桥线程直接写，不走主线程） */
        @JavascriptInterface
        public void playTick(final String json) {
            try {
                if (PlayLedger.tickJson(getApplicationContext(), json) > 0) {
                    // 有新增量时把下一次后台记录往后顺延，避免刚记完又立刻拉一遍
                    PlayLedger.schedule(getApplicationContext(), PlayLedger.interval());
                }
            } catch (Exception ignored) { }
        }

        /* --- 报告导出图片：保存到相册 Pictures/PlatinumWishlist --- */

        @JavascriptInterface
        public void saveImage(final String base64, final String name, final String callbackId) {
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String msg = "";
                    boolean ok = false;
                    try {
                        String b = base64 == null ? "" : base64;
                        int comma = b.indexOf(',');
                        if (b.startsWith("data:") && comma > 0) b = b.substring(comma + 1);
                        byte[] data = Base64.decode(b, Base64.DEFAULT);
                        if (data == null || data.length == 0) throw new Exception("图片数据为空");
                        String fn = (name == null || name.isEmpty())
                                ? ("PlatinumWishlist-" + System.currentTimeMillis() + ".png") : name;
                        if (!fn.toLowerCase().endsWith(".png")) fn = fn + ".png";
                        Context app = getApplicationContext();
                        if (Build.VERSION.SDK_INT >= 29) {
                            ContentValues cv = new ContentValues();
                            cv.put(MediaStore.Images.Media.DISPLAY_NAME, fn);
                            cv.put(MediaStore.Images.Media.MIME_TYPE, "image/png");
                            cv.put(MediaStore.Images.Media.RELATIVE_PATH,
                                    Environment.DIRECTORY_PICTURES + "/PlatinumWishlist");
                            cv.put(MediaStore.Images.Media.IS_PENDING, 1);
                            Uri uri = app.getContentResolver()
                                    .insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                            if (uri == null) throw new Exception("无法创建图片文件");
                            java.io.OutputStream os = app.getContentResolver().openOutputStream(uri);
                            if (os == null) throw new Exception("无法写入图片");
                            os.write(data);
                            os.flush();
                            os.close();
                            cv.clear();
                            cv.put(MediaStore.Images.Media.IS_PENDING, 0);
                            app.getContentResolver().update(uri, cv, null, null);
                        } else {
                            File dir = new File(Environment.getExternalStoragePublicDirectory(
                                    Environment.DIRECTORY_PICTURES), "PlatinumWishlist");
                            if (!dir.exists() && !dir.mkdirs()) throw new Exception("无法创建目录");
                            File f = new File(dir, fn);
                            FileOutputStream fos = new FileOutputStream(f);
                            fos.write(data);
                            fos.flush();
                            fos.close();
                            try {
                                MediaScannerConnection.scanFile(app,
                                        new String[]{f.getAbsolutePath()},
                                        new String[]{"image/png"}, null);
                            } catch (Exception ignored) { }
                        }
                        ok = true;
                        msg = "已保存到相册 · Pictures/PlatinumWishlist";
                    } catch (Exception e) {
                        msg = "保存失败：" + e.getClass().getSimpleName()
                                + (e.getMessage() == null ? "" : (" " + e.getMessage()));
                    }
                    final boolean fok = ok;
                    final String fmsg = msg;
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this, fmsg, Toast.LENGTH_LONG).show();
                            if (web != null) {
                                web.evaluateJavascript("window.__onImageSaved&&window.__onImageSaved("
                                        + JSONObject.quote(callbackId) + "," + fok + ","
                                        + JSONObject.quote(fmsg) + ")", null);
                            }
                        }
                    });
                }
            }).start();
        }
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (web != null) web.onPause();
        if (career != null) {
            career.onPause();
            careerPaused = true;
            try { CookieManager.getInstance().flush(); } catch (Exception ignored) { }
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
        // 必须和 onPause 成对：不管当前是否停在游戏生涯页都要恢复，
        // 否则后台待过的隐藏 WebView 会一直暂停，之后点开只有白屏。
        if (career != null && careerPaused) {
            career.onResume();
            careerPaused = false;
            if (careerWanted) career.invalidate();
        }
        // 回到前台：让前端静默刷新 PSN 时长并重画报告（超过 5 分钟没同步才拉）
        ui.postDelayed(new Runnable() {
            @Override
            public void run() {
                if (web != null) {
                    web.evaluateJavascript("window.__onAppResume&&window.__onAppResume()", null);
                }
            }
        }, 600);
    }

    @Override
    protected void onDestroy() {
        if (career != null) {
            try {
                if (root != null) root.removeView(career);
                career.destroy();
            } catch (Exception ignored) { }
            career = null;
        }
        super.onDestroy();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == REQ_BACKUP_SAVE) {
            final boolean picked = resultCode == RESULT_OK && data != null && data.getData() != null;
            final Uri uri = picked ? data.getData() : null;
            final String text = backupPendingText;
            backupPendingText = null;
            new Thread(new Runnable() {
                @Override
                public void run() {
                    boolean done = false;
                    java.io.OutputStream os = null;
                    try {
                        if (picked && uri != null) {
                            os = getContentResolver().openOutputStream(uri, "wt");
                            if (os == null) os = getContentResolver().openOutputStream(uri);
                            if (os != null) {
                                os.write((text == null ? "" : text).getBytes("UTF-8"));
                                os.flush();
                                done = true;
                            }
                        }
                    } catch (Exception ignored) { }
                    finally {
                        try { if (os != null) os.close(); } catch (Exception ignored) { }
                    }
                    final boolean okDone = done;
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            Toast.makeText(MainActivity.this,
                                    okDone ? "备份已导出"
                                            : (picked ? "导出失败，请换个位置重试" : "已取消导出"),
                                    Toast.LENGTH_SHORT).show();
                            if (web != null) {
                                web.evaluateJavascript("window.__onBackupSaved&&window.__onBackupSaved("
                                        + (okDone ? "true" : "false") + ")", null);
                            }
                        }
                    });
                }
            }).start();
            return;
        }
        if (requestCode == REQ_BACKUP_OPEN) {
            final Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
            final String cid = backupPendingCid;
            backupPendingCid = null;
            if (uri == null) {
                if (web != null && cid != null) {
                    web.evaluateJavascript("window.__onBackupPicked&&window.__onBackupPicked("
                            + JSONObject.quote(cid) + ",\"\",\"cancel\")", null);
                }
                return;
            }
            new Thread(new Runnable() {
                @Override
                public void run() {
                    String text = "";
                    String err = "";
                    InputStream in = null;
                    try {
                        in = getContentResolver().openInputStream(uri);
                        if (in == null) {
                            err = "读取失败：无法打开文件";
                        } else {
                            ByteArrayOutputStream bos = new ByteArrayOutputStream();
                            byte[] buf = new byte[8192];
                            int n;
                            while ((n = in.read(buf)) > 0) {
                                bos.write(buf, 0, n);
                                if (bos.size() > 8 * 1024 * 1024) { err = "文件过大，不是白金鹅备份"; break; }
                            }
                            if (err.isEmpty()) text = new String(bos.toByteArray(), "UTF-8");
                        }
                    } catch (Exception e) {
                        err = "读取失败：" + e.getClass().getSimpleName();
                    } finally {
                        try { if (in != null) in.close(); } catch (Exception ignored) { }
                    }
                    final String fText = text, fErr = err;
                    ui.post(new Runnable() {
                        @Override
                        public void run() {
                            if (web != null && cid != null) {
                                web.evaluateJavascript("window.__onBackupPicked&&window.__onBackupPicked("
                                        + JSONObject.quote(cid) + "," + JSONObject.quote(fText)
                                        + "," + JSONObject.quote(fErr) + ")", null);
                            }
                        }
                    });
                }
            }).start();
            return;
        }
        if (requestCode != REQ_SYNC) return;
        try { CookieManager.getInstance().flush(); } catch (Exception ignored) { }
        final boolean ok = resultCode == RESULT_OK;
        ui.post(new Runnable() {
            @Override
            public void run() {
                if (web != null) {
                    web.evaluateJavascript("window.__onSyncDone&&window.__onSyncDone(" + ok + ")", null);
                }
            }
        });
    }

    private static String msgOf(Exception e) {
        String m = e.getMessage();
        if (m == null || m.isEmpty()) return "网络请求失败，请稍后重试";
        if (m.contains("Unable to resolve host") || m.contains("UnknownHost")) {
            return "无法连接网络，请检查网络设置";
        }
        if (m.contains("timeout") || m.contains("timed out")) {
            return "请求超时，PSNINE 响应较慢";
        }
        return m;
    }

    private static class HttpResult {
        int code;
        String body;
    }

    /** gamewite 请求：带 WebView 会话 Cookie 的只读 GET，非 200 也带回响应体便于取错误信息 */
    private HttpResult gwGet(String urlStr, String cookie) throws Exception {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(urlStr).openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", "application/json, text/plain, */*");
            c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9");
            c.setRequestProperty("Referer", "https://www.gamewite.com/me/archive");
            if (cookie != null && cookie.length() > 0) c.setRequestProperty("Cookie", cookie);
            HttpResult r = new HttpResult();
            r.code = c.getResponseCode();
            InputStream in = (r.code >= 200 && r.code < 400) ? c.getInputStream() : c.getErrorStream();
            if (in != null) {
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                in.close();
                r.body = new String(bos.toByteArray(), "UTF-8");
            } else {
                r.body = "";
            }
            return r;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static boolean isYmd(String s) {
        return s != null && s.matches("\\d{4}-\\d{2}-\\d{2}");
    }

    private static String gwErr(String code, String msg) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("code", code);
            o.put("msg", msg);
            return o.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"code\":\"" + code + "\",\"msg\":\"" + msg + "\"}";
        }
    }

    /** GitHub 专用请求：不带 PSNINE 的 Referer，超时放宽，Accept 由调用方指定 */
    private HttpResult githubGet(String urlStr, String accept) throws Exception {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(urlStr).openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(10000);
            c.setReadTimeout(15000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", accept);
            HttpResult r = new HttpResult();
            r.code = c.getResponseCode();
            if (r.code == 200) {
                InputStream in = c.getInputStream();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                in.close();
                r.body = new String(bos.toByteArray(), "UTF-8");
            } else {
                r.body = "";
            }
            return r;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private HttpResult httpGet(String urlStr) throws Exception {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(urlStr).openConnection();
            c.setRequestMethod("GET");
            c.setConnectTimeout(12000);
            c.setReadTimeout(18000);
            c.setInstanceFollowRedirects(true);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Accept", "text/html,application/xhtml+xml");
            c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
            c.setRequestProperty("Referer", "https://www.psnine.com/");
            try {
                String ck = CookieManager.getInstance().getCookie(urlStr);
                if (ck != null && ck.length() > 0) c.setRequestProperty("Cookie", ck);
            } catch (Exception ignored) { }

            HttpResult r = new HttpResult();
            r.code = c.getResponseCode();
            if (r.code == 200) {
                InputStream in = c.getInputStream();
                ByteArrayOutputStream bos = new ByteArrayOutputStream();
                byte[] buf = new byte[8192];
                int n;
                while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
                in.close();
                r.body = new String(bos.toByteArray(), "UTF-8");
            } else {
                r.body = "";
            }
            return r;
        } finally {
            if (c != null) c.disconnect();
        }
    }
}
