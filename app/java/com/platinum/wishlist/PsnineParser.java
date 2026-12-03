package com.platinum.wishlist;

import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * PSNINE 游戏库搜索结果解析器。
 * 纯 Java 实现（无 Android 依赖），便于单独测试。
 *
 * 搜索地址: https://www.psnine.com/psngame?title=<关键词>
 * 可提取: 游戏 ID / 名称 / 封面 / 平台 / 奖杯总数 / 完美率
 * 派生:   难度评分(1-10)、白金时长估算
 */
public class PsnineParser {

    private static final Pattern P_ROW =
            Pattern.compile("<tr>([\\s\\S]*?)</tr>");
    private static final Pattern P_ID =
            Pattern.compile("psngame/(\\d+)");
    private static final Pattern P_NAME =
            Pattern.compile("psngame/\\d+\">([^<]{1,90})</a>");
    private static final Pattern P_IMG =
            Pattern.compile("<img src=\"(https://[^\"]+)\"[^>]*class=\"imgbgnb\"");
    private static final Pattern P_CNT =
            Pattern.compile("白(\\d+)</span>[\\s\\S]*?金(\\d+)</span>[\\s\\S]*?银(\\d+)</span>[\\s\\S]*?铜(\\d+)</span>[\\s\\S]*?总(\\d+)</span>");
    private static final Pattern P_PCT =
            Pattern.compile("([\\d.]+)%完美");
    private static final Pattern P_PLAT =
            Pattern.compile("class=\"pf_ps(\\d)\"");

    public static String searchUrl(String keyword) throws Exception {
        return "https://www.psnine.com/psngame?title="
                + java.net.URLEncoder.encode(keyword, "UTF-8");
    }

    /** @return JSON: {"ok":true,"items":[{...}]} */
    public static String parse(String html) {
        StringBuilder sb = new StringBuilder(2048);
        sb.append("{\"ok\":true,\"items\":[");
        Set<String> seen = new HashSet<String>();
        Matcher rows = P_ROW.matcher(html);
        int count = 0;

        while (rows.find() && count < 30) {
            String row = rows.group(1);

            Matcher mId = P_ID.matcher(row);
            if (!mId.find()) continue;
            String id = mId.group(1);
            if (seen.contains(id)) continue;

            Matcher mName = P_NAME.matcher(row);
            if (!mName.find()) continue;
            String name = unescape(mName.group(1)).trim();
            if (name.length() == 0) continue;
            seen.add(id);

            Matcher mImg = P_IMG.matcher(row);
            String cover = mImg.find() ? mImg.group(1) : "";

            int total = 0;
            Matcher mCnt = P_CNT.matcher(row);
            if (mCnt.find()) total = parseInt(mCnt.group(5));

            String pct = "";
            double pctVal = -1;
            Matcher mPct = P_PCT.matcher(row);
            if (mPct.find()) {
                pctVal = parseDouble(mPct.group(1));
                pct = mPct.group(1);
            }

            String plat = "";
            Matcher mPlat = P_PLAT.matcher(row);
            if (mPlat.find()) plat = "PS" + mPlat.group(1);

            int diff = difficulty(pctVal, total);
            int hours = estimateHours(total, diff);

            if (count > 0) sb.append(',');
            sb.append('{');
            sb.append("\"id\":\"").append(id).append("\",");
            sb.append("\"name\":\"").append(json(name)).append("\",");
            sb.append("\"cover\":\"").append(json(cover)).append("\",");
            sb.append("\"pct\":\"").append(json(pct)).append("\",");
            sb.append("\"plat\":\"").append(json(plat)).append("\",");
            sb.append("\"total\":").append(total).append(',');
            sb.append("\"diff\":").append(diff).append(',');
            sb.append("\"hours\":").append(hours);
            sb.append('}');
            count++;
        }

        sb.append("]}");
        return sb.toString();
    }

    /** 依据 PSNINE 完美率 + 奖杯总数推算难度（1-10） */
    public static int difficulty(double pct, int total) {
        int base;
        if (pct < 0) base = 6;
        else if (pct >= 50) base = 3;
        else if (pct >= 30) base = 5;
        else if (pct >= 15) base = 6;
        else if (pct >= 8) base = 8;
        else base = 9;

        if (total >= 55) base += 1;
        else if (total > 0 && total <= 20) base -= 1;

        if (base < 1) base = 1;
        if (base > 10) base = 10;
        return base;
    }

    /** 白金时长估算（小时），按奖杯数与难度推算，用户可手动修改 */
    public static int estimateHours(int total, int diff) {
        if (total <= 0) return 30;
        double h = 4 + total * 0.8 + diff * 3.0;
        return (int) (Math.round(h / 5.0) * 5);
    }

    static String unescape(String s) {
        return s.replace("&amp;", "&")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&nbsp;", " ");
    }

    static String json(String s) {
        if (s == null) return "";
        StringBuilder b = new StringBuilder(s.length() + 8);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '"': b.append("\\\""); break;
                case '\\': b.append("\\\\"); break;
                case '\n': b.append("\\n"); break;
                case '\r': b.append("\\r"); break;
                case '\t': b.append("\\t"); break;
                default:
                    if (c < 0x20) b.append(String.format("\\u%04x", (int) c));
                    else b.append(c);
            }
        }
        return b.toString();
    }

    private static int parseInt(String s) {
        try { return Integer.parseInt(s); } catch (Exception e) { return 0; }
    }

    private static double parseDouble(String s) {
        try { return Double.parseDouble(s); } catch (Exception e) { return -1; }
    }
}
