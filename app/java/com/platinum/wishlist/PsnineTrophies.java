package com.platinum.wishlist;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * PSNINE 单个游戏的奖杯列表解析器。
 * 页面: https://www.psnine.com/psngame/<PSNGAME_ID>
 *
 * 每个奖杯都带独立的攻略页 /trophy/<TROPHY_ID>，Tips 数就是攻略条数。
 */
public class PsnineTrophies {

    private static final Pattern P_ROW =
            Pattern.compile("<tr id=\"\\d+\"\\s+class=\"[^\"]*trophy[^\"]*\">([\\s\\S]*?)</tr>");
    /** 已获得的奖杯图标会多一个 earned 类：<img class="imgbg earned"> */
    private static final Pattern P_EARNED =
            Pattern.compile("class=\"imgbg earned\"");
    /** 获得时间：<em ... tips="2026年"> 11-02<br />08:49 </em> */
    private static final Pattern P_EARNED_AT =
            Pattern.compile("tips=\"(\\d{4})年\"[^>]*>\\s*(\\d{2})-(\\d{2})\\s*"
                    + "<br\\s*/?>\\s*(\\d{2}):(\\d{2})");
    /** 只有日期没有时分的情况 */
    private static final Pattern P_EARNED_DAY =
            Pattern.compile("tips=\"(\\d{4})年\"[^>]*>\\s*(\\d{2})-(\\d{2})");
    private static final Pattern P_TID =
            Pattern.compile("/trophy/(\\d+)");
    private static final Pattern P_TYPE =
            Pattern.compile("/trophy/\\d+\"\\s+class=\"text-(platinum|gold|silver|bronze)\"");
    private static final Pattern P_NAME =
            Pattern.compile("/trophy/\\d+\"\\s+class=\"text-(?:platinum|gold|silver|bronze)\">([^<]{1,90})</a>");
    private static final Pattern P_TIPS =
            Pattern.compile("<b>(\\d{1,4})</b>\\s*Tips", Pattern.CASE_INSENSITIVE);
    private static final Pattern P_DESC =
            Pattern.compile("<em class=\"text-gray\">([\\s\\S]{0,220}?)</em>");
    private static final Pattern P_PCT =
            Pattern.compile("([\\d.]+)%\\s*<em>");
    private static final Pattern P_RARITY =
            Pattern.compile("%\\s*<em>\\s*([^<]{1,10}?)\\s*</em>");
    private static final Pattern P_TITLE =
            Pattern.compile("<title>《([^》]{1,90})》");

    /** 与 PsnineGamesParser 相同的四色汇总，用于“该游戏共多少奖杯” */
    private static final Pattern P_SUM_PLAT =
            Pattern.compile("text-platinum\">白(\\d+)</span>");
    private static final Pattern P_SUM_GOLD =
            Pattern.compile("text-gold\">金(\\d+)</span>");
    private static final Pattern P_SUM_SILVER =
            Pattern.compile("text-silver\">银(\\d+)</span>");
    private static final Pattern P_SUM_BRONZE =
            Pattern.compile("text-bronze\">铜(\\d+)</span>");

    public static String url(String pid) {
        return "https://www.psnine.com/psngame/" + pid;
    }

    /**
     * 带 psnid 的奖杯页：psnine 会按这个玩家标出每个奖杯「是否获得 + 获得时间」。
     * 不带 psnid 的页面只有奖杯列表，没有获得状态。
     */
    public static String url(String pid, String psnId) {
        String u = url(pid);
        if (psnId != null && psnId.trim().length() > 0) {
            try {
                u += "?psnid=" + java.net.URLEncoder.encode(psnId.trim(), "UTF-8");
            } catch (Exception ignored) { }
        }
        return u;
    }

    public static String parse(String html) {
        StringBuilder sb = new StringBuilder(8192);
        sb.append("{\"ok\":true");

        Matcher mt = P_TITLE.matcher(html);
        sb.append(",\"name\":\"").append(mt.find() ? PsnineParser.json(PsnineParser.unescape(mt.group(1))) : "")
          .append('"');

        int sp = count(html, P_SUM_PLAT), sg = count(html, P_SUM_GOLD);
        int ss = count(html, P_SUM_SILVER), sbz = count(html, P_SUM_BRONZE);
        sb.append(",\"counts\":{\"p\":").append(sp)
          .append(",\"g\":").append(sg)
          .append(",\"s\":").append(ss)
          .append(",\"b\":").append(sbz)
          .append(",\"t\":").append(sp + sg + ss + sbz).append('}');

        int got = 0;
        sb.append(",\"items\":[");
        Matcher rows = P_ROW.matcher(html);
        int n = 0;
        while (rows.find()) {
            String row = rows.group(1);

            Matcher mtid = P_TID.matcher(row);
            if (!mtid.find()) continue;
            String tid = mtid.group(1);

            String type = "bronze";
            Matcher mtype = P_TYPE.matcher(row);
            if (mtype.find()) type = mtype.group(1);

            String name = "";
            Matcher mname = P_NAME.matcher(row);
            if (mname.find()) name = PsnineParser.unescape(mname.group(1)).trim();
            if (name.length() == 0) continue;

            String desc = "";
            Matcher mdesc = P_DESC.matcher(row);
            if (mdesc.find()) {
                desc = PsnineParser.unescape(mdesc.group(1).replaceAll("<[^>]+>", "")).trim();
            }

            int tips = 0;
            Matcher mtips = P_TIPS.matcher(row);
            if (mtips.find()) tips = parseInt(mtips.group(1));

            String pct = "";
            Matcher mpct = P_PCT.matcher(row);
            if (mpct.find()) pct = mpct.group(1);

            String rarity = "";
            Matcher mr = P_RARITY.matcher(row);
            if (mr.find()) rarity = PsnineParser.unescape(mr.group(1)).trim();

            boolean earned = P_EARNED.matcher(row).find();
            String earnedAt = "";
            if (earned) {
                got++;
                Matcher me = P_EARNED_AT.matcher(row);
                if (me.find()) {
                    earnedAt = me.group(1) + "-" + me.group(2) + "-" + me.group(3)
                            + " " + me.group(4) + ":" + me.group(5);
                } else {
                    Matcher md = P_EARNED_DAY.matcher(row);
                    if (md.find()) {
                        earnedAt = md.group(1) + "-" + md.group(2) + "-" + md.group(3);
                    }
                }
            }

            if (n > 0) sb.append(',');
            sb.append('{')
              .append("\"id\":\"").append(tid).append("\",")
              .append("\"n\":\"").append(PsnineParser.json(name)).append("\",")
              .append("\"d\":\"").append(PsnineParser.json(desc)).append("\",")
              .append("\"ty\":\"").append(type).append("\",")
              .append("\"tips\":").append(tips).append(',')
              .append("\"pct\":\"").append(pct).append("\",")
              .append("\"r\":\"").append(PsnineParser.json(rarity)).append("\",")
              .append("\"e\":").append(earned ? "1" : "0").append(',')
              .append("\"et\":\"").append(earnedAt).append('"')
              .append('}');
            n++;
        }
        sb.append("],\"got\":").append(got).append('}');
        return sb.toString();
    }

    private static int count(String html, Pattern p) {
        Matcher m = p.matcher(html);
        return m.find() ? parseInt(m.group(1)) : 0;
    }

    private static int parseInt(String s) {
        try {
            return Integer.parseInt(s);
        } catch (Exception e) {
            return 0;
        }
    }
}
