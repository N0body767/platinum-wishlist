package com.platinum.wishlist;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * PSN 官方游玩时长读取。
 *
 * 链路：NPSSO → auth code → access/refresh token → gamelist v2 /users/me/titles
 * gamelist 里的 playDuration 形如 "PT228H56M33S"，是索尼服务端按秒记录的累计游玩时长，
 * 比 PSNINE 游戏记录里的「总耗时」准确（后者是首次游玩到最近一次游玩的跨度，单位是天/月）。
 *
 * 每一步都写进 dbg 日志，出错时前端会把它显示出来，便于在真机上定位问题。
 */
public class PsnPlaytime {

    private static final String AUTH = "https://ca.account.sony.com/api/authz/v3/oauth";
    private static final String CLIENT_ID = "09515159-7237-4370-9b40-3806e67c0891";
    private static final String BASIC =
            "Basic MDk1MTUxNTktNzIzNy00MzcwLTliNDAtMzgwNmU2N2MwODkxOnVjUGprYTV0bnRCMktxc1A=";
    private static final String REDIRECT = "com.scee.psxandroid.scecompcall://redirect";
    private static final String GAMELIST = "https://m.np.playstation.com/api/gamelist/v2/users/me/titles";
    private static final String UA =
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";

    private static final Pattern P_CODE = Pattern.compile("[?&]code=([^&]+)");
    private static final Pattern P_DUR = Pattern.compile(
            "P(?:(\\d+)D)?T?(?:(\\d+)H)?(?:(\\d+)M)?(?:(\\d+)S)?");

    private static final String PREF = "psn_auth";

    /** 带提示标记的异常：needNpsso=true 表示需要用户重新填 NPSSO */
    static class PsnError extends Exception {
        final boolean needNpsso;
        PsnError(String msg, boolean need) {
            super(msg);
            this.needNpsso = need;
        }
    }

    /**
     * 主入口。npsso 为空时使用已保存的凭据（并尝试静默续期）。
     *
     * @return JSON: {"ok":true,"count":N,"titles":[{tid,n,ln,img,cat,min,cnt,lp}],"at":ms,"dbg":"..."}
     *         失败: {"ok":false,"msg":"...","needNpsso":true/false,"dbg":"..."}
     */
    public static String fetch(Context ctx, String npssoIn) {
        StringBuilder log = new StringBuilder();
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
            String npsso = npssoIn == null ? "" : npssoIn.replaceAll("\\s+", "");
            if (npsso.length() == 0) npsso = sp.getString("npsso", "");
            if (npsso.length() == 0) {
                throw new PsnError("还没有填写 NPSSO，无法读取 PSN 游玩时长", true);
            }
            log.append("npsso:").append(npsso.length()).append(" ");

            String token = token(sp, npsso, log);
            JSONArray arr = titles(token, log);
            if (arr.length() == 0) {
                throw new PsnError("PSN 返回了 0 个带游玩时长的游戏，可能是隐私设置隐藏了游玩时间", false);
            }
            // 奖杯组列表：npCommunicationId(NPWR) ↔ 官方名称。
            // gamelist 只给封面图，拿不到 NPWR；psnine 的游戏 id 恰好就是 NPWR 数字，
            // 有了这张表就能把「中文译名不符」的清单项精确连上时长。失败不影响主流程。
            JSONArray npc = trophyTitles(token, log);
            // 等级与四色奖杯总数：PS App 个人页那一栏，失败只是不显示，不影响时长
            String sum = trophySummary(token, log);
            return "{\"ok\":true,\"count\":" + arr.length()
                    + ",\"titles\":" + arr.toString()
                    + ",\"npc\":" + npc.toString()
                    + ",\"sum\":" + sum
                    + ",\"at\":" + System.currentTimeMillis()
                    + ",\"dbg\":" + JSONObject.quote(log.toString()) + "}";
        } catch (PsnError e) {
            return err(e.getMessage(), e.needNpsso, log);
        } catch (Exception e) {
            return err(msgOf(e), false, log);
        }
    }

    /**
     * 只拉游玩列表（后台定时记账用）：不查奖杯组与奖杯汇总，少打两个接口。
     *
     * @return {"ok":true,"titles":[{tid,n,ln,img,min,...}]} 或 {"ok":false}
     */
    public static String fetchTitlesOnly(Context ctx) {
        StringBuilder log = new StringBuilder();
        try {
            SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
            String npsso = sp.getString("npsso", "");
            if (npsso == null || npsso.length() == 0) return "{\"ok\":false}";
            String token = token(sp, npsso, log);
            JSONArray arr = titles(token, log);
            return "{\"ok\":true,\"titles\":" + arr.toString() + "}";
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    public static void forget(Context ctx) {
        ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().clear().apply();
    }

    /**
     * 供其它 PSN 请求复用同一份访问令牌（奖杯明细等）。
     * 未配置 NPSSO 时抛 PsnError(needNpsso=true)，调用方据此回退到别的数据源。
     */
    static String tokenOf(Context ctx) throws Exception {
        return tokenOf(ctx, null);
    }

    /** 同上，但把授权过程写进调用方的日志（工作日志里能看到 token 是缓存/刷新/新取） */
    static String tokenOf(Context ctx, StringBuilder log) throws Exception {
        SharedPreferences sp = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE);
        String npsso = sp.getString("npsso", "");
        if (npsso == null || npsso.length() == 0) {
            throw new PsnError("还没有填写 NPSSO", true);
        }
        if (log == null) log = new StringBuilder();
        return token(sp, npsso, log);
    }

    /** 当前账号的 accountId（奖杯明细接口路径里要用），拿不到返回空串 */
    static String accountIdOf(String token, StringBuilder log) {
        String[] urls = {
                "https://m.np.playstation.com/api/account/v1/users/me/accountId",
                "https://web.np.playstation.com/api/account/v1/users/me/accountId"
        };
        for (int i = 0; i < urls.length; i++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(urls[i]).openConnection();
                c.setConnectTimeout(10000);
                c.setReadTimeout(15000);
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("Accept", "application/json");
                c.setRequestProperty("User-Agent", UA);
                int code = c.getResponseCode();
                String body = read(code < 400 ? c.getInputStream() : c.getErrorStream());
                log.append("| acc").append(i + 1).append(":").append(code);
                if (code != 200) continue;
                String id = new JSONObject(body).optString("accountId", "");
                if (id.length() > 0) return id;
            } catch (Exception ex) {
                log.append("| acc-err:").append(snip(msgOf(ex)));
            } finally {
                if (c != null) c.disconnect();
            }
        }
        return "";
    }

    /* ---------------- 授权 ---------------- */

    private static String token(SharedPreferences sp, String npsso, StringBuilder log) throws Exception {
        long now = System.currentTimeMillis();
        String at = sp.getString("at", "");
        long exp = sp.getLong("exp", 0L);
        if (at.length() > 0 && now < exp - 60000L) {
            log.append("| token:cached ");
            return at;
        }

        String rt = sp.getString("rt", "");
        if (rt.length() > 0) {
            try {
                JSONObject o = postToken("grant_type=refresh_token&refresh_token="
                        + URLEncoder.encode(rt, "UTF-8")
                        + "&token_format=jwt&scope="
                        + URLEncoder.encode("psn:mobile.v2.core psn:clientapp", "UTF-8"), log, "refresh");
                log.append("| token:refreshed ");
                return save(sp, o, npsso);
            } catch (Exception e) {
                log.append("| refresh-fail ");
                // 刷新失败就走完整授权流程
            }
        }

        String code = codeOf(npsso, log);
        JSONObject o = postToken("code=" + URLEncoder.encode(code, "UTF-8")
                + "&redirect_uri=" + URLEncoder.encode(REDIRECT, "UTF-8")
                + "&grant_type=authorization_code&token_format=jwt", log, "code");
        log.append("| token:new ");
        return save(sp, o, npsso);
    }

    private static String save(SharedPreferences sp, JSONObject o, String npsso) throws Exception {
        String at = o.optString("access_token", "");
        if (at.length() == 0) throw new PsnError("PSN 未返回访问令牌", false);
        long exp = System.currentTimeMillis()
                + (o.optInt("expires_in", 3600) * 1000L);
        String rt = o.optString("refresh_token", "");
        SharedPreferences.Editor ed = sp.edit()
                .putString("at", at)
                .putLong("exp", exp)
                .putString("npsso", npsso);
        if (rt.length() > 0) ed.putString("rt", rt);
        ed.apply();
        return at;
    }

    /** 用 npsso 换 auth code：请求返回 302，code 在 Location 头里 */
    private static String codeOf(String npsso, StringBuilder log) throws Exception {
        String q = "access_type=offline"
                + "&client_id=" + CLIENT_ID
                + "&redirect_uri=" + URLEncoder.encode(REDIRECT, "UTF-8")
                + "&response_type=code"
                + "&scope=" + URLEncoder.encode("psn:mobile.v2.core psn:clientapp", "UTF-8");

        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(AUTH + "/authorize?" + q).openConnection();
            c.setInstanceFollowRedirects(false);
            c.setRequestProperty("Cookie", "npsso=" + npsso);
            c.setRequestProperty("User-Agent", UA);
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            int code = c.getResponseCode();
            String loc = c.getHeaderField("Location");
            log.append("| authz:").append(code);
            if (loc == null || loc.indexOf("code=") < 0) {
                log.append(" loc:").append(snip(loc));
                if (code == 200 || code == 302 || code == 303) {
                    throw new PsnError("NPSSO 已失效，请重新获取后再填", true);
                }
                throw new PsnError("PSN 授权失败（HTTP " + code + "）", true);
            }
            Matcher m = P_CODE.matcher(loc);
            if (!m.find()) throw new PsnError("PSN 未返回授权码", true);
            log.append(" ok");
            return m.group(1);
        } finally {
            if (c != null) c.disconnect();
        }
    }

    private static JSONObject postToken(String body, StringBuilder log, String tag) throws Exception {
        byte[] b = body.getBytes("UTF-8");
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(AUTH + "/token").openConnection();
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            c.setRequestProperty("Authorization", BASIC);
            c.setRequestProperty("User-Agent", UA);
            c.setConnectTimeout(15000);
            c.setReadTimeout(20000);
            c.setFixedLengthStreamingMode(b.length);
            OutputStream os = c.getOutputStream();
            os.write(b);
            os.flush();
            os.close();

            int code = c.getResponseCode();
            String text = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            log.append("| ").append(tag).append("-token:").append(code);
            if (code != 200) {
                log.append(" body:").append(snip(text));
                if (code == 400 || code == 401) {
                    throw new PsnError("NPSSO 无效或已过期，请重新获取", true);
                }
                throw new PsnError("PSN 登录失败（HTTP " + code + "）", code == 403);
            }
            return new JSONObject(text);
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /* ---------------- 游玩列表 ---------------- */

    private static JSONArray titles(String token, StringBuilder log) throws Exception {
        JSONArray out = new JSONArray();
        int offset = 0;
        int total = -1;

        for (int page = 0; page < 8; page++) {
            String url = GAMELIST + "?limit=200&offset=" + offset
                    + "&categories=" + URLEncoder.encode("ps4_game,ps5_native_game,pspc_game", "UTF-8");
            HttpURLConnection c = null;
            String body;
            int code;
            try {
                c = (HttpURLConnection) new URL(url).openConnection();
                c.setConnectTimeout(15000);
                c.setReadTimeout(25000);
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("Accept", "application/json");
                c.setRequestProperty("Content-Type", "application/json");
                c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
                c.setRequestProperty("User-Agent", UA);
                code = c.getResponseCode();
                body = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            } finally {
                if (c != null) c.disconnect();
            }

            log.append("| list").append(page + 1).append(":").append(code);
            if (code == 401) throw new PsnError("PSN 授权已失效，请重新填写 NPSSO", true);
            if (code == 403) throw new PsnError("PSN 拒绝访问，请检查账号隐私设置", false);
            if (code != 200) {
                log.append(" body:").append(snip(body));
                throw new PsnError("PSN 返回 HTTP " + code, false);
            }

            JSONObject o = new JSONObject(body);
            JSONArray ts = o.optJSONArray("titles");
            if (ts == null || ts.length() == 0) {
                log.append("(empty)");
                break;
            }

            for (int i = 0; i < ts.length(); i++) {
                JSONObject t = ts.optJSONObject(i);
                if (t == null) continue;
                int min = minutes(t.optString("playDuration", ""));
                if (min <= 0) continue;
                JSONObject one = new JSONObject();
                one.put("tid", t.optString("titleId", ""));
                one.put("n", t.optString("name", ""));
                one.put("ln", t.optString("localizedName", ""));
                one.put("img", t.optString("imageUrl", ""));
                one.put("cat", t.optString("category", ""));
                one.put("min", min);
                one.put("cnt", t.optInt("playCount", 0));
                one.put("lp", t.optString("lastPlayedDateTime", ""));
                // 封面 URL 若恰好是奖杯图，里面带 NPWRxxxxx，可直接与 psnine 的 pid 对上
                String npwr = npwrOf(one.optString("img", ""));
                if (npwr.length() == 0) npwr = npwrOf(t.optString("localizedImageUrl", ""));
                one.put("npwr", npwr);
                JSONArray ids = new JSONArray();
                JSONObject concept = t.optJSONObject("concept");
                if (concept != null) {
                    JSONArray tids = concept.optJSONArray("titleIds");
                    if (tids != null) ids = tids;
                    if (one.optString("n", "").length() == 0) {
                        one.put("n", concept.optString("name", ""));
                    }
                }
                one.put("ids", ids);
                out.put(one);
            }

            log.append(" items:").append(ts.length()).append(" kept:").append(out.length());
            total = o.optInt("totalItemCount", total);
            offset += ts.length();
            if (total > 0 && offset >= total) break;
            if (!o.has("nextOffset") && ts.length() < 200) break;
        }
        log.append(" total:").append(total);
        return out;
    }

    /**
     * 个人奖杯汇总：PS 等级 + 白金/金/银/铜 总获得数。
     * 取自 PSN 官方 trophySummary（与 PS App 个人页同一数据），失败返回 null。
     */
    private static String trophySummary(String token, StringBuilder log) {
        String[] urls = {
                "https://m.np.playstation.com/api/trophy/v1/users/me/trophySummary",
                "https://web.np.playstation.com/api/trophy/v1/users/me/trophySummary"
        };
        for (int i = 0; i < urls.length; i++) {
            HttpURLConnection c = null;
            try {
                c = (HttpURLConnection) new URL(urls[i]).openConnection();
                c.setConnectTimeout(12000);
                c.setReadTimeout(18000);
                c.setRequestProperty("Authorization", "Bearer " + token);
                c.setRequestProperty("Accept", "application/json");
                c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9,en;q=0.8");
                c.setRequestProperty("User-Agent", UA);
                int code = c.getResponseCode();
                String body = read(code < 400 ? c.getInputStream() : c.getErrorStream());
                log.append("| sum").append(i + 1).append(":").append(code);
                if (code != 200) {
                    log.append(" body:").append(snip(body));
                    continue;
                }
                JSONObject o = new JSONObject(body);
                JSONObject e = o.optJSONObject("earnedTrophies");
                if (e == null) e = new JSONObject();
                JSONObject out = new JSONObject();
                out.put("lv", o.optInt("trophyLevel", 0));
                out.put("tier", o.optInt("tier", 0));
                out.put("prog", o.optInt("progress", 0));
                out.put("p", e.optInt("platinum", 0));
                out.put("g", e.optInt("gold", 0));
                out.put("s", e.optInt("silver", 0));
                out.put("b", e.optInt("bronze", 0));
                log.append(" lv:").append(out.optInt("lv", 0));
                return out.toString();
            } catch (Exception ex) {
                log.append("| sum-err:").append(snip(msgOf(ex)));
            } finally {
                if (c != null) c.disconnect();
            }
        }
        return "null";
    }

    /**
     * 奖杯组列表 → [{k:"NPWR13822", n:"艾尔登法环", img, p:进度}]
     * 既是「pid → 官方名称」的桥，也是「总游戏 / 完美数 / 完成率」的数据源，
     * 空列表会让前端三个指标全是 0，所以端点与分页大小都做回退：
     * 旧写法 limit=800 会被接口按 400 拒掉（gamelist 用的也是 200），这是列表为空的头号嫌疑。
     */
    private static JSONArray trophyTitles(String token, StringBuilder log) {
        String accountId = accountIdOf(token, log);
        String[][] tries = {
                {"https://m.np.playstation.com/api/trophy/v1/users/me/titles", "100"},
                {"https://m.np.playstation.com/api/trophy/v1/users/me/titles", "200"},
                {"https://m.np.playstation.com/api/trophy/v1/users/me/trophyTitles", "100"},
                {"https://web.np.playstation.com/api/trophy/v1/users/me/trophyTitles", "100"},
                {"https://m.np.playstation.com/api/trophy/v1/users/" + accountId + "/trophyTitles", "100"},
                {"https://m.np.playstation.com/api/trophy/v1/users/" + accountId + "/titles", "100"},
        };
        for (int t = 0; t < tries.length; t++) {
            if (tries[t][0].indexOf("/users//") >= 0) continue; // 没拿到 accountId 就跳过
            JSONArray out = trophyTitlesOnce(token, tries[t][0], tries[t][1], log, t + 1);
            if (out.length() > 0) return out;
        }
        return new JSONArray();
    }

    /** 单个端点拉一遍；拿到任意一条就返回，全空/报错返回空数组让上一家继续试 */
    private static JSONArray trophyTitlesOnce(String token, String base, String limit,
                                              StringBuilder log, int attempt) {
        JSONArray out = new JSONArray();
        int offset = 0;
        String tag = "npc" + attempt;
        try {
            for (int page = 0; page < 12; page++) {
                String url = base + "?limit=" + limit + "&offset=" + offset;
                HttpURLConnection c = null;
                String body;
                int code;
                try {
                    c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(12000);
                    c.setReadTimeout(20000);
                    c.setRequestProperty("Authorization", "Bearer " + token);
                    c.setRequestProperty("Accept", "application/json");
                    // 英文名更接近 gamelist 的 name，中英两路都能对上
                    c.setRequestProperty("Accept-Language", "en-US,en;q=0.9");
                    c.setRequestProperty("User-Agent", UA);
                    code = c.getResponseCode();
                    body = read(code < 400 ? c.getInputStream() : c.getErrorStream());
                } finally {
                    if (c != null) c.disconnect();
                }
                log.append("| ").append(tag).append("p").append(page + 1).append(":").append(code);
                if (code != 200) {
                    if (page == 0) log.append(" body:").append(snip(body));
                    break;
                }
                JSONObject o = new JSONObject(body);
                JSONArray ts = o.optJSONArray("trophyTitles");
                if (ts == null) ts = o.optJSONArray("titles");
                if (ts == null || ts.length() == 0) break;
                for (int i = 0; i < ts.length(); i++) {
                    JSONObject tt = ts.optJSONObject(i);
                    if (tt == null) continue;
                    String npc = tt.optString("npCommunicationId", "");
                    String k = npwrOf(npc);
                    if (k.length() == 0) continue;
                    JSONObject one = new JSONObject();
                    one.put("k", k);
                    one.put("n", tt.optString("trophyTitleName", tt.optString("name", "")));
                    one.put("img", tt.optString("trophyTitleIconUrl", ""));
                    one.put("p", tt.optInt("progress", 0));
                    // 已拿到的白金数：>0 就是这游戏白了（比 progress=100 更可靠，无白金杯的游戏不会误判）
                    JSONObject earned = tt.optJSONObject("earnedTrophies");
                    one.put("w", earned == null ? 0 : earned.optInt("platinum", 0));
                    // 金/银/铜也带上：清单的进度条与四色计数不再依赖 psnine 的游戏记录页
                    one.put("g", earned == null ? 0 : earned.optInt("gold", 0));
                    one.put("s", earned == null ? 0 : earned.optInt("silver", 0));
                    one.put("b", earned == null ? 0 : earned.optInt("bronze", 0));
                    JSONObject defined = tt.optJSONObject("definedTrophies");
                    one.put("dp", defined == null ? 0 : defined.optInt("platinum", 0));
                    one.put("dg", defined == null ? 0 : defined.optInt("gold", 0));
                    one.put("ds", defined == null ? 0 : defined.optInt("silver", 0));
                    one.put("db", defined == null ? 0 : defined.optInt("bronze", 0));
                    one.put("pf", tt.optString("trophyTitlePlatform", ""));
                    one.put("lu", tt.optString("lastUpdatedDateTime", ""));
                    out.put(one);
                }
                log.append(" kept:").append(out.length());
                int total = o.optInt("totalItemCount", 0);
                offset += ts.length();
                if (ts.length() < Integer.parseInt(limit)) break;
                if (total > 0 && offset >= total) break;
            }
        } catch (Exception e) {
            log.append("| ").append(tag).append("-err:").append(snip(msgOf(e)));
        }
        return out;
    }

    /** 从任意含 NPWRxxxxx 的字符串里取出 NPWR 编号（不含 _00 后缀） */
    private static String npwrOf(String s) {
        if (s == null || s.length() == 0) return "";
        Matcher m = Pattern.compile("NPWR(\\d+)").matcher(s);
        if (!m.find()) return "";
        return "NPWR" + m.group(1);
    }

    /** "PT228H56M33S" → 分钟 */    private static int minutes(String iso) {
        if (iso == null || iso.length() == 0) return 0;
        Matcher m = P_DUR.matcher(iso);
        if (!m.find()) return 0;
        int d = num(m.group(1)), h = num(m.group(2));
        int mi = num(m.group(3)), s = num(m.group(4));
        return d * 1440 + h * 60 + mi + (s >= 30 ? 1 : 0);
    }

    private static int num(String s) {
        if (s == null || s.length() == 0) return 0;
        try {
            return Integer.parseInt(s);
        } catch (Exception e) {
            return 0;
        }
    }

    private static String read(InputStream in) throws Exception {
        if (in == null) return "";
        ByteArrayOutputStream bos = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bos.write(buf, 0, n);
        in.close();
        return new String(bos.toByteArray(), "UTF-8");
    }

    private static String snip(String s) {
        if (s == null) return "null";
        s = s.replace('\n', ' ').replace('\r', ' ').replace('"', '\'');
        return s.length() > 160 ? s.substring(0, 160) + "…" : s;
    }

    private static String err(String msg, boolean need, StringBuilder log) {
        return "{\"ok\":false,\"msg\":" + JSONObject.quote(msg)
                + ",\"needNpsso\":" + need
                + ",\"dbg\":" + JSONObject.quote(log.toString()) + "}";
    }

    private static String msgOf(Exception e) {
        String m = e.getMessage();
        if (m == null || m.length() == 0) return "读取 PSN 数据失败，请稍后重试";
        if (m.contains("Unable to resolve host") || m.contains("UnknownHost")) {
            return "无法连接网络，请检查网络设置";
        }
        if (m.contains("timeout") || m.contains("timed out")) {
            return "PSN 响应超时，请稍后重试";
        }
        return m;
    }
}
