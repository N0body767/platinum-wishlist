package com.platinum.wishlist;

import java.util.HashSet;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * PSNINE 个人游戏记录列表解析器。
 * 页面: https://www.psnine.com/psnid/<PSN_ID>/psngame?page=N
 *
 * 可提取: 游戏ID / 名称 / 封面 / 平台 / 最近游玩 / 总耗时 /
 *        难度标签 / 完美率 / 我的完成度 / 白金银铜奖杯数
 * 派生:   白金难度评分(1-10)、白金时长估算
 */
public class PsnineGamesParser {

    private static final Pattern P_ROW =
            Pattern.compile("<tr[^>]*>([\\s\\S]*?)</tr>");
    private static final Pattern P_ID =
            Pattern.compile("psngame/(\\d+)");
    private static final Pattern P_NAME =
            Pattern.compile("psngame/\\d+[^\"]*\">([^<]{1,90})</a>");
    private static final Pattern P_IMG =
            Pattern.compile("<img src=\"(https:[^\"]+)\"[^>]*class=\"imgbgnb\"");
    private static final Pattern P_PLAT =
            Pattern.compile("class=\"pf_ps(\\d)\"");
    private static final Pattern P_DAY =
            Pattern.compile("<small>([^<]{1,20})</small>");
    private static final Pattern P_TIME =
            Pattern.compile(">([^<]{1,14})<em>总耗时</em>");
    private static final Pattern P_LABEL =
            Pattern.compile("class=\"text-(info|success|warning|danger)\">([^<]{1,8})</span>");
    private static final Pattern P_PCT =
            Pattern.compile("([\\d.]+)%完美");
    private static final Pattern P_PROG =
            Pattern.compile("progress[^\"]*\"><div style=\"width:(\\d+)%");

    private static final Pattern P_WHITE =
            Pattern.compile("text-platinum\">白(\\d+)</span>");
    private static final Pattern P_GOLD =
            Pattern.compile("text-gold\">金(\\d+)</span>");
    private static final Pattern P_SILVER =
            Pattern.compile("text-silver\">银(\\d+)</span>");
    private static final Pattern P_BRONZE =
            Pattern.compile("text-bronze\">铜(\\d+)</span>");

    private static final Pattern P_MAXPAGE =
            Pattern.compile("psnid/[^/\"]+/psngame\\?page=(\\d+)");

    public static String listUrl(String psnId, int page) throws Exception {
        String base = "https://www.psnine.com/psnid/"
                + java.net.URLEncoder.encode(psnId.trim(), "UTF-8") + "/psngame";
        if (page > 1) base += "?page=" + page;
        return base;
    }

    /**
     * @param page 当前页码（1 起）
     * @return JSON: {"ok":true,"page":N,"hasMore":true,"items":[{...}]}
     */
    public static String parse(String html, int page) {
        StringBuilder sb = new StringBuilder(4096);
        sb.append("{\"ok\":true,\"page\":").append(page)
          .append(",\"hasMore\":").append(hasMore(html, page))
          .append(",\"items\":[");

        Matcher rows = P_ROW.matcher(html);
        Set<String> seen = new HashSet<String>();
        int count = 0;

        while (rows.find()) {
            String row = rows.group(1);
            if (row.indexOf("psngame/") < 0) continue;

            Matcher mId = P_ID.matcher(row);
            if (!mId.find()) continue;
            String id = mId.group(1);
            if (seen.contains(id)) continue;

            String name = pickName(row);
            if (name.length() == 0) continue;
            seen.add(id);

            int w = intOf(row, P_WHITE), g = intOf(row, P_GOLD);
            int s = intOf(row, P_SILVER), b = intOf(row, P_BRONZE);
            int total = w + g + s + b;

            String pct = "";
            double pctVal = -1;
            Matcher mPct = P_PCT.matcher(row);
            if (mPct.find()) {
                pct = mPct.group(1);
                pctVal = toDouble(pct);
            }

            String label = "";
            Matcher mLabel = P_LABEL.matcher(row);
            if (mLabel.find()) label = PsnineParser.unescape(mLabel.group(2)).trim();

            int prog = intOf(row, P_PROG);
            int diff = difficultyOf(label, pctVal, total);
            int hours = PsnineParser.estimateHours(total, diff);

            if (count > 0) sb.append(',');
            sb.append('{');
            sb.append("\"id\":\"").append(id).append("\",");
            sb.append("\"name\":\"").append(PsnineParser.json(name)).append("\",");
            sb.append("\"cover\":\"").append(PsnineParser.json(group(row, P_IMG, ""))).append("\",");
            sb.append("\"plat\":\"").append(PsnineParser.json(platOf(row))).append("\",");
            sb.append("\"day\":\"").append(PsnineParser.json(group(row, P_DAY, ""))).append("\",");
            sb.append("\"time\":\"").append(PsnineParser.json(group(row, P_TIME, ""))).append("\",");
            sb.append("\"pct\":\"").append(PsnineParser.json(pct)).append("\",");
            sb.append("\"label\":\"").append(PsnineParser.json(label)).append("\",");
            sb.append("\"prog\":").append(prog).append(',');
            sb.append("\"total\":").append(total).append(',');
            sb.append("\"white\":").append(w).append(',');
            sb.append("\"gold\":").append(g).append(',');
            sb.append("\"silver\":").append(s).append(',');
            sb.append("\"bronze\":").append(b).append(',');
            sb.append("\"diff\":").append(diff).append(',');
            sb.append("\"hours\":").append(hours);
            sb.append('}');
            count++;
        }

        sb.append("]}");
        return sb.toString();
    }

    /** psnine 给的难度标签优先，缺失时按完美率推算 */
    private static int difficultyOf(String label, double pct, int total) {
        if (label != null && label.length() > 0) {
            if (label.indexOf("极易") >= 0) return 2;
            if (label.indexOf("容易") >= 0) return 3;
            if (label.indexOf("普通") >= 0) return 5;
            if (label.indexOf("适中") >= 0) return 5;
            if (label.indexOf("麻烦") >= 0) return 6;
            if (label.indexOf("困难") >= 0) return 7;
            if (label.indexOf("极难") >= 0) return 9;
            if (label.indexOf("地狱") >= 0) return 10;
        }
        return PsnineParser.difficulty(pct, total);
    }

    private static boolean hasMore(String html, int page) {
        Matcher m = P_MAXPAGE.matcher(html);
        int max = 0;
        while (m.find()) {
            int p = (int) toDouble(m.group(1));
            if (p > max) max = p;
        }
        return max > page;
    }

    /** 行内第一个带文字的 psngame 链接才是游戏名 */
    private static String pickName(String row) {
        Matcher m = P_NAME.matcher(row);
        while (m.find()) {
            String v = PsnineParser.unescape(m.group(1)).trim();
            if (v.length() > 0) return v;
        }
        return "";
    }

    private static String platOf(String row) {
        Matcher m = P_PLAT.matcher(row);
        return m.find() ? "PS" + m.group(1) : "";
    }

    private static String group(String s, Pattern p, String def) {
        Matcher m = p.matcher(s);
        return m.find() ? PsnineParser.unescape(m.group(1)).trim() : def;
    }

    private static int intOf(String s, Pattern p) {
        Matcher m = p.matcher(s);
        if (!m.find()) return 0;
        try {
            return Integer.parseInt(m.group(1));
        } catch (Exception e) {
            return 0;
        }
    }

    private static double toDouble(String s) {
        try {
            return Double.parseDouble(s);
        } catch (Exception e) {
            return -1;
        }
    }
}
