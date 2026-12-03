package com.platinum.wishlist;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * PSNINE 个人主页解析器。
 * 页面: https://www.psnine.com/psnid/<PSN_ID>
 *
 * 可提取: 昵称 / 等级 / 经验 / 服务器排名 / 头像 /
 *        白金银铜奖杯数 / 总游戏 / 完美数 / 坑数 / 完成率 / 总奖杯 / 最近游玩
 */
public class PsnineUserParser {

    private static final Pattern P_NAME =
            Pattern.compile("class=\"psninfo\"[\\s\\S]*?<td align=\"center\">([^<]{1,40})</td>");
    private static final Pattern P_LEVEL =
            Pattern.compile("class=\"text-level\"[^>]*>(Lv\\s*[\\d,]+)</span>");
    private static final Pattern P_EXP =
            Pattern.compile("经验([\\d.]+)%");
    private static final Pattern P_RANK =
            Pattern.compile("class=\"text-rank\"[^>]*>([\\d,]+)</a>");
    private static final Pattern P_AVATAR =
            Pattern.compile("src=\"(https:[^\"]+)\"[^>]*class=\"avabig\"");
    private static final Pattern P_AVATAR2 =
            Pattern.compile("class=\"avabig\"[^>]*src=\"(https:[^\"]+)\"");

    private static final Pattern P_PLATINUM =
            Pattern.compile("text-platinum\">白(\\d+)</span>");
    private static final Pattern P_GOLD =
            Pattern.compile("text-gold\">金(\\d+)</span>");
    private static final Pattern P_SILVER =
            Pattern.compile("text-silver\">银(\\d+)</span>");
    private static final Pattern P_BRONZE =
            Pattern.compile("text-bronze\">铜(\\d+)</span>");

    private static final Pattern P_GAMES =
            Pattern.compile("(\\d+)<em>总游戏</em>");
    private static final Pattern P_PERFECT =
            Pattern.compile("(\\d+)<em>完美数</em>");
    private static final Pattern P_PIT =
            Pattern.compile("(\\d+)</span><em>坑数</em>");
    private static final Pattern P_RATE =
            Pattern.compile("([\\d.]+)<em>完成率</em>");
    private static final Pattern P_TROPHIES =
            Pattern.compile("(\\d+)<em>总奖杯</em>");

    private static final Pattern P_ROW =
            Pattern.compile("<tr[^>]*>([\\s\\S]*?)</tr>");

    public static String userUrl(String psnId) throws Exception {
        return "https://www.psnine.com/psnid/"
                + java.net.URLEncoder.encode(psnId.trim(), "UTF-8");
    }

    /** @return JSON: {"ok":true,"user":{...},"recent":[...]} */
    public static String parse(String html) {
        Matcher m = P_NAME.matcher(html);
        if (!m.find()) {
            return "{\"ok\":false,\"msg\":\"未找到该 PSN ID 的主页\"}";
        }

        String name = PsnineParser.unescape(m.group(1)).trim();

        StringBuilder sb = new StringBuilder(1024);
        sb.append("{\"ok\":true,\"user\":{");
        sb.append("\"name\":\"").append(PsnineParser.json(name)).append("\",");
        sb.append("\"level\":\"").append(PsnineParser.json(group(P_LEVEL, html, ""))).append("\",");
        sb.append("\"exp\":\"").append(PsnineParser.json(group(P_EXP, html, ""))).append("\",");
        sb.append("\"rank\":\"").append(PsnineParser.json(group(P_RANK, html, ""))).append("\",");
        sb.append("\"avatar\":\"").append(PsnineParser.json(avatar(html))).append("\",");
        sb.append("\"platinum\":").append(num(group(P_PLATINUM, html, "0"))).append(',');
        sb.append("\"gold\":").append(num(group(P_GOLD, html, "0"))).append(',');
        sb.append("\"silver\":").append(num(group(P_SILVER, html, "0"))).append(',');
        sb.append("\"bronze\":").append(num(group(P_BRONZE, html, "0"))).append(',');
        sb.append("\"games\":").append(num(group(P_GAMES, html, "0"))).append(',');
        sb.append("\"perfect\":").append(num(group(P_PERFECT, html, "0"))).append(',');
        sb.append("\"pit\":").append(num(group(P_PIT, html, "0"))).append(',');
        sb.append("\"rate\":\"").append(PsnineParser.json(group(P_RATE, html, ""))).append("\",");
        sb.append("\"trophies\":").append(num(group(P_TROPHIES, html, "0")));
        sb.append("},\"recent\":[");

        String recent = recent(html);
        sb.append(recent);
        sb.append("]}");
        return sb.toString();
    }

    private static final Pattern P_COVER =
            Pattern.compile("<img src=\"(https:[^\"]+)\"[^>]*class=\"imgbgnb\"");
    private static final Pattern P_GNAME =
            Pattern.compile("psngame/\\d+[^\"]*\">([^<]{1,80})</a>");
    private static final Pattern P_GPCT =
            Pattern.compile("([\\d.]+)%完美");
    private static final Pattern P_GPROG =
            Pattern.compile("progress[^\"]*\"><div style=\"width:(\\d+)%");
    private static final Pattern P_GDAY =
            Pattern.compile("<small>([^<]{1,20})</small>");
    private static final Pattern P_GTIME =
            Pattern.compile("([\\d.]+)天<em>总耗时</em>");
    private static final Pattern P_GPLAT =
            Pattern.compile("class=\"pf_ps(\\d)\"");

    private static String recent(String html) {
        StringBuilder sb = new StringBuilder(512);
        Matcher rows = P_ROW.matcher(html);
        int n = 0;
        while (rows.find() && n < 4) {
            String row = rows.group(1);
            if (row.indexOf("psngame/") < 0) continue;

            Matcher mName = P_GNAME.matcher(row);
            if (!mName.find()) continue;
            String gname = PsnineParser.unescape(mName.group(1)).trim();
            if (gname.length() == 0) continue;

            if (n > 0) sb.append(',');
            sb.append('{');
            sb.append("\"name\":\"").append(PsnineParser.json(gname)).append("\",");
            sb.append("\"cover\":\"").append(PsnineParser.json(group(P_COVER, row, ""))).append("\",");
            sb.append("\"plat\":\"").append(PsnineParser.json(plat(row))).append("\",");
            sb.append("\"pct\":\"").append(PsnineParser.json(group(P_GPCT, row, ""))).append("\",");
            sb.append("\"prog\":").append(num(group(P_GPROG, row, "0"))).append(',');
            sb.append("\"day\":\"").append(PsnineParser.json(group(P_GDAY, row, ""))).append("\",");
            sb.append("\"time\":\"").append(PsnineParser.json(group(P_GTIME, row, ""))).append("\"");
            sb.append('}');
            n++;
        }
        return sb.toString();
    }

    private static String plat(String row) {
        Matcher m = P_GPLAT.matcher(row);
        return m.find() ? "PS" + m.group(1) : "";
    }

    private static String avatar(String html) {
        Matcher a = P_AVATAR.matcher(html);
        if (a.find()) return a.group(1);
        Matcher b = P_AVATAR2.matcher(html);
        if (b.find()) return b.group(1);
        return "";
    }

    private static String group(Pattern p, String s, String def) {
        Matcher m = p.matcher(s);
        return m.find() ? m.group(1) : def;
    }

    private static int num(String s) {
        try {
            return Integer.parseInt(s.replace(",", "").trim());
        } catch (Exception e) {
            return 0;
        }
    }
}
