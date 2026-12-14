package com.platinum.wishlist;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;

/**
 * 单个游戏的奖杯明细：数据源改为 PSN 官方，攻略仍然来自 PSNINE。
 *
 * 两个官方接口按 trophyId 合并：
 *  1) 定义（名称/描述/图标/稀有度）：/trophy/v1/npCommunicationIds/{npCommunicationId}/trophyGroups/all/trophies
 *  2) 获得状态（是否获得 + 获得时间）：/trophy/v1/users/{accountId}/npCommunicationIds/{...}/trophyGroups/all/trophies
 *
 * 这样 PS App 上一拿杯，App 里就能看到，不必等 PSNINE 同步。
 * PSNINE 只用来补「攻略条数 + 攻略页 id」，拿不到也不影响统计。
 */
public class PsnTrophies {

    private static final String UA =
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";

    private static final String[] HOSTS = {
            "https://m.np.playstation.com",
            "https://web.np.playstation.com"
    };
    /** PS5 用 trophy，PS3/PSV 用 trophy2 */
    private static final String[] SERVICES = {"trophy", "trophy2"};

    /**
     * 奖杯名称/说明的语种由 Accept-Language 决定。
     * 索尼各端接受的写法不同，按顺序试，取第一个含中文的响应；全都没中文就退回英文。
     */
    private static final String[] LANGS = {"zh-Hans", "zh-Hant", "zh-CN", "zh"};

    private static final String[] TY = {"platinum", "gold", "silver", "bronze"};

    /**
     * 读取整组奖杯。
     *
     * @return 成功返回 JSON 字符串；没有 NPSSO / 官方接口不可用时返回 null（调用方回退 PSNINE）
     */
    public static String fetch(Context ctx, String pid) {
        StringBuilder log = new StringBuilder();
        String digits = pid == null ? "" : pid.replaceAll("\\D+", "");
        if (digits.length() == 0) return fail("这条作品没有 PSN 奖杯组编号", log);
        String npc = "NPWR" + digits + "_00";

        try {
            log.append("npc:").append(npc).append(' ');
            String token;
            try {
                token = PsnPlaytime.tokenOf(ctx, log);
            } catch (PsnPlaytime.PsnError e) {
                return fail("PSN 授权失败：" + e.getMessage(), log);
            }
            String accountId = PsnPlaytime.accountIdOf(token, log);

            // 定义接口同样要 Bearer，否则一律 401 Authentication required
            JSONObject defs = defs(token, npc, log);
            if (defs == null) {
                return fail("PSN 官方奖杯列表读取失败（见日志 defs 状态码）", log);
            }
            JSONObject earned = earned(token, accountId, npc, log);

            LinkedHashMap<Integer, JSONObject> order = new LinkedHashMap<Integer, JSONObject>();
            ArrayList<JSONObject> raw = new ArrayList<JSONObject>();
            collect(defs, raw);
            for (int i = 0; i < raw.size(); i++) {
                JSONObject t = raw.get(i);
                int id = t.optInt("trophyId", -1);
                if (id < 0 || order.containsKey(id)) continue;
                order.put(id, t);
            }
            if (order.isEmpty()) {
                return fail("PSN 官方返回的奖杯列表是空的", log);
            }

            HashMap<Integer, JSONObject> state = new HashMap<Integer, JSONObject>();
            if (earned != null) {
                ArrayList<JSONObject> er = new ArrayList<JSONObject>();
                collect(earned, er);
                for (int i = 0; i < er.size(); i++) {
                    JSONObject t = er.get(i);
                    state.put(t.optInt("trophyId", -2), t);
                }
            }
            log.append("| 定义:").append(order.size()).append(" 进度:").append(state.size());

            JSONObject counts = new JSONObject();
            int[] n = new int[4];
            int got = 0;
            JSONArray items = new JSONArray();
            for (Iterator<java.util.Map.Entry<Integer, JSONObject>> it =
                 order.entrySet().iterator(); it.hasNext(); ) {
                java.util.Map.Entry<Integer, JSONObject> e = it.next();
                JSONObject d = e.getValue();
                JSONObject s = state.get(e.getKey());

                String ty = d.optString("trophyType", "bronze");
                int ti = typeIndex(ty);
                if (ti >= 0) n[ti]++;

                boolean has = s != null && s.optBoolean("earned", false);
                String at = "";
                if (has) {
                    got++;
                    at = when(s.optString("earnedDateTime", ""));
                }

                JSONObject one = new JSONObject();
                one.put("id", "");                       // 由 mergeTips 填 psnine 攻略页 id
                one.put("tid", e.getKey());
                one.put("n", d.optString("trophyName", ""));
                one.put("d", d.optString("trophyDetail", ""));
                one.put("ty", ty);
                one.put("pct", d.optString("trophyEarnedRate", ""));
                one.put("r", "");
                one.put("e", has ? 1 : 0);
                one.put("et", at);
                one.put("tips", 0);
                items.put(one);
            }

            counts.put("p", n[0]).put("g", n[1]).put("s", n[2]).put("b", n[3])
                  .put("t", n[0] + n[1] + n[2] + n[3]);

            JSONObject out = new JSONObject();
            out.put("ok", true);
            out.put("src", "psn");
            out.put("npc", npc);
            out.put("name", "");
            out.put("counts", counts);
            out.put("got", got);
            out.put("items", items);
            out.put("dbg", log.toString());
            return out.toString();
        } catch (Exception e) {
            log.append("| err:").append(e.getClass().getSimpleName());
            return fail("读取 PSN 官方奖杯出错：" + e.getClass().getSimpleName(), log);
        }
    }

    /** 失败也返回 JSON，调用方把原因带给前端，不再静默回退 */
    private static String fail(String msg, StringBuilder log) {
        try {
            JSONObject o = new JSONObject();
            o.put("ok", false);
            o.put("src", "psn");
            o.put("msg", msg);
            o.put("dbg", log == null ? "" : log.toString());
            return o.toString();
        } catch (Exception e) {
            return "{\"ok\":false,\"src\":\"psn\",\"msg\":\"读取失败\"}";
        }
    }

    /**
     * 把 PSNINE 奖杯页里的「攻略页 id + 攻略条数」按奖杯名并进官方数据。
     * 名称对不上时，若两边数量一致且类型序列吻合，按位置对齐（PSNINE 的奖杯顺序与官方一致）。
     *
     * @return 合并后的 JSON；失败时原样返回
     */
    public static String mergeTips(String psnJson, String html) {
        try {
            JSONObject out = new JSONObject(psnJson);
            JSONArray items = out.optJSONArray("items");
            if (items == null || items.length() == 0) return psnJson;

            JSONObject p9 = new JSONObject(PsnineTrophies.parse(html));
            JSONArray pi = p9.optJSONArray("items");
            if (pi == null || pi.length() == 0) return psnJson;

            HashMap<String, JSONObject> byName = new HashMap<String, JSONObject>();
            for (int i = 0; i < pi.length(); i++) {
                JSONObject t = pi.optJSONObject(i);
                if (t == null) continue;
                String k = key(t.optString("n", ""));
                if (k.length() > 0 && !byName.containsKey(k)) byName.put(k, t);
            }

            int hit = 0;
            for (int i = 0; i < items.length(); i++) {
                JSONObject t = items.optJSONObject(i);
                if (t == null) continue;
                JSONObject m = byName.get(key(t.optString("n", "")));
                if (m == null) continue;
                t.put("id", m.optString("id", ""));
                t.put("tips", m.optInt("tips", 0));
                if (t.optString("pct", "").length() == 0) t.put("pct", m.optString("pct", ""));
                hit++;
            }

            // 名称整体对不上（中英/繁简差异）：数量与类型序列一致就按位置对齐
            if (hit == 0 && pi.length() == items.length()) {
                boolean same = true;
                for (int i = 0; i < items.length(); i++) {
                    JSONObject a = items.optJSONObject(i), b = pi.optJSONObject(i);
                    if (a == null || b == null
                            || !a.optString("ty").equals(b.optString("ty"))) { same = false; break; }
                }
                if (same) {
                    for (int i = 0; i < items.length(); i++) {
                        JSONObject a = items.optJSONObject(i), b = pi.optJSONObject(i);
                        a.put("id", b.optString("id", ""));
                        a.put("tips", b.optInt("tips", 0));
                        hit++;
                    }
                }
            }

            out.put("tipsHit", hit);
            out.put("tipsSrc", hit > 0 ? "psnine" : "");
            String nm = p9.optString("name", "");
            if (nm.length() > 0 && out.optString("name", "").length() == 0) out.put("name", nm);
            return out.toString();
        } catch (Exception e) {
            return psnJson;
        }
    }

    /* ---------------- 官方接口 ---------------- */

    private static JSONObject defs(String token, String npc, StringBuilder log) {
        JSONObject fallback = null;
        for (int s = 0; s < SERVICES.length; s++) {
            boolean any = false;
            for (int l = 0; l < LANGS.length; l++) {
                for (int h = 0; h < HOSTS.length; h++) {
                    String url = HOSTS[h] + "/api/trophy/v1/npCommunicationIds/" + npc
                            + "/trophyGroups/all/trophies?npServiceName=" + SERVICES[s];
                    String tag = "defs" + (h + 1) + SERVICES[s] + "-" + LANGS[l];
                    JSONObject o = getJson(url, token, LANGS[l], log, tag);
                    if (o == null) continue;
                    // 某些组合会 200 但奖杯列表为空（例如服务名与作品平台不符），继续试下一种
                    ArrayList<JSONObject> probe = new ArrayList<JSONObject>();
                    collect(o, probe);
                    if (probe.isEmpty()) continue;
                    any = true;
                    if (hasCjk(o)) {
                        log.append("| 中文:").append(LANGS[l]);
                        return o;
                    }
                    if (fallback == null) fallback = o;
                    break;   // 该语种已经有数据了，不用再换主机
                }
            }
            // 这个服务名能拿到列表：要么已是中文，要么该作品没有中文，直接用它
            if (any) {
                if (fallback != null) log.append("| 无中文版奖杯");
                return fallback;
            }
        }
        return fallback;
    }

    /** 奖杯名或说明里出现汉字就算本地化成功 */
    private static boolean hasCjk(JSONObject o) {
        ArrayList<JSONObject> raw = new ArrayList<JSONObject>();
        collect(o, raw);
        for (int i = 0; i < raw.size(); i++) {
            JSONObject t = raw.get(i);
            if (cjk(t.optString("trophyName", "")) || cjk(t.optString("trophyDetail", ""))) return true;
        }
        return false;
    }

    private static boolean cjk(String s) {
        if (s == null) return false;
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            if (c >= 0x4E00 && c <= 0x9FFF) return true;
        }
        return false;
    }

    private static JSONObject earned(String token, String accountId, String npc, StringBuilder log) {
        String[] users = accountId != null && accountId.length() > 0
                ? new String[]{accountId, "me"} : new String[]{"me"};
        for (int h = 0; h < HOSTS.length; h++) {
            for (int s = 0; s < SERVICES.length; s++) {
                for (int u = 0; u < users.length; u++) {
                    String url = HOSTS[h] + "/api/trophy/v1/users/" + users[u]
                            + "/npCommunicationIds/" + npc
                            + "/trophyGroups/all/trophies?npServiceName=" + SERVICES[s];
                    JSONObject o = getJson(url, token, log, "got" + (h + 1) + SERVICES[s]);
                    if (o != null) return o;
                }
            }
        }
        return null;
    }

    /** 兼容两种返回：顶层 trophies，以及 trophyGroups[].trophies */
    private static void collect(JSONObject o, ArrayList<JSONObject> out) {
        JSONArray flat = o.optJSONArray("trophies");
        if (flat != null) {
            for (int i = 0; i < flat.length(); i++) {
                JSONObject t = flat.optJSONObject(i);
                if (t != null) out.add(t);
            }
        }
        JSONArray groups = o.optJSONArray("trophyGroups");
        if (groups != null) {
            for (int i = 0; i < groups.length(); i++) {
                JSONObject g = groups.optJSONObject(i);
                if (g == null) continue;
                JSONArray ts = g.optJSONArray("trophies");
                if (ts == null) continue;
                for (int j = 0; j < ts.length(); j++) {
                    JSONObject t = ts.optJSONObject(j);
                    if (t != null) out.add(t);
                }
            }
        }
    }

    private static JSONObject getJson(String urlStr, String token, StringBuilder log, String tag) {
        return getJson(urlStr, token, null, log, tag);
    }

    private static JSONObject getJson(String urlStr, String token, String lang,
                                      StringBuilder log, String tag) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL(urlStr).openConnection();
            c.setConnectTimeout(12000);
            c.setReadTimeout(20000);
            if (token != null && token.length() > 0) {
                c.setRequestProperty("Authorization", "Bearer " + token);
            }
            c.setRequestProperty("Accept", "application/json");
            // 指定语种时只发单个值：带 q 权重的组合式写法索尼解析不了，会退回英文
            c.setRequestProperty("Accept-Language",
                    lang != null && lang.length() > 0 ? lang : "zh-Hans");
            c.setRequestProperty("User-Agent", UA);
            int code = c.getResponseCode();
            String body = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            log.append("| ").append(tag).append(':').append(code);
            if (code != 200) {
                log.append(" b:").append(snip(body));
                return null;
            }
            return new JSONObject(body);
        } catch (Exception e) {
            log.append("| ").append(tag).append("-err");
            return null;
        } finally {
            if (c != null) c.disconnect();
        }
    }

    /* ---------------- 工具 ---------------- */

    private static int typeIndex(String ty) {
        for (int i = 0; i < TY.length; i++) {
            if (TY[i].equals(ty)) return i;
        }
        return -1;
    }

    /** "2026-11-02T08:49:07Z" → "2026-11-02 08:49"（UTC） */
    private static String when(String iso) {
        if (iso == null || iso.length() < 16) return "";
        String v = iso.replace('T', ' ');
        int cut = v.indexOf('Z');
        if (cut > 0) v = v.substring(0, cut);
        return v.length() > 16 ? v.substring(0, 16) : v;
    }

    /** 名称归一：忽略空格、标点、大小写，只留字母数字与汉字 */
    static String key(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder(s.length());
        for (int i = 0; i < s.length(); i++) {
            char c = Character.toLowerCase(s.charAt(i));
            if (Character.isLetterOrDigit(c)) sb.append(c);
        }
        return sb.toString();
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
        return s.length() > 120 ? s.substring(0, 120) + "…" : s;
    }
}
