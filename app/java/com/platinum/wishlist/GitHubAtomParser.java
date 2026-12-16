package com.platinum.wishlist;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 解析 GitHub Releases 的 Atom 源（releases.atom）。
 *
 * 为什么不用 api.github.com：匿名访问 API 按 IP 限流 60 次/小时，
 * 共享出口很容易撞 403 "rate limit exceeded"。网页的 atom 源没有这个限制，
 * 返回最新 10 条 Release（第一条即最新），字段足够做应用内检查更新。
 * 输出 JSON 结构与原本 GitHub API 的 /releases/latest 保持兼容：
 * {"ok":true,"tag_name","name","body","html_url","published_at","assets":[...]}
 */
public class GitHubAtomParser {

    private static final String REPO = "N0body767/platinum-wishlist";
    private static final String BASE = "https://github.com/" + REPO;

    private static final Pattern P_ENTRY = Pattern.compile("<entry>([\\s\\S]*?)</entry>");
    private static final Pattern P_ID = Pattern.compile("<id>([^<]+)</id>");
    private static final Pattern P_UPDATED = Pattern.compile("<updated>([^<]+)</updated>");
    private static final Pattern P_TITLE = Pattern.compile("<title[^>]*>([\\s\\S]*?)</title>");
    private static final Pattern P_CONTENT = Pattern.compile("<content[^>]*>([\\s\\S]*?)</content>");
    private static final Pattern P_LINK_REL_FIRST =
            Pattern.compile("<link[^>]*rel=\"alternate\"[^>]*href=\"([^\"]+)\"");
    private static final Pattern P_LINK_HREF_FIRST =
            Pattern.compile("<link[^>]*href=\"([^\"]+)\"[^>]*rel=\"alternate\"");

    public static String parseLatest(String xml) {
        if (xml == null || xml.isEmpty()) {
            return "{\"ok\":false,\"msg\":\"GitHub 返回为空\"}";
        }
        try {
            // 去掉可能存在的命名空间前缀影响不大，GitHub 的 atom 就是标准结构
            Matcher em = P_ENTRY.matcher(xml);
            if (!em.find()) {
                if (xml.contains("rate limit")) {
                    return "{\"ok\":false,\"msg\":\"GitHub 接口限流，请稍后再试\"}";
                }
                return "{\"ok\":false,\"msg\":\"还没有已发布的版本\"}";
            }
            String e = em.group(1);

            String tag = "";
            Matcher im = P_ID.matcher(e);
            if (im.find()) {
                String id = im.group(1).trim();
                int slash = id.lastIndexOf('/');
                tag = slash >= 0 ? id.substring(slash + 1) : id;
            }
            if (tag.isEmpty()) {
                return "{\"ok\":false,\"msg\":\"解析版本号失败\"}";
            }

            String updated = "";
            Matcher um = P_UPDATED.matcher(e);
            if (um.find()) updated = um.group(1).trim();

            String title = "";
            Matcher tm = P_TITLE.matcher(e);
            if (tm.find()) title = unescape(htmlToText(unescape(tm.group(1)), true)).trim();

            String body = "";
            Matcher cm = P_CONTENT.matcher(e);
            if (cm.find()) body = unescape(htmlToText(unescape(cm.group(1)), false)).trim();

            String link = "";
            Matcher lm = P_LINK_REL_FIRST.matcher(e);
            if (lm.find()) {
                link = lm.group(1);
            } else {
                Matcher lm2 = P_LINK_HREF_FIRST.matcher(e);
                if (lm2.find()) link = lm2.group(1);
            }
            if (link.isEmpty()) link = BASE + "/releases/tag/" + tag;

            String ver = tag.startsWith("v") || tag.startsWith("V") ? tag.substring(1) : tag;
            String apkName = "PlatinumWishlist-" + ver + "-full.apk";
            String apkUrl = BASE + "/releases/download/" + tag + "/" + apkName;

            StringBuilder sb = new StringBuilder(1024);
            sb.append("{\"ok\":true,\"tag_name\":").append(q(tag));
            sb.append(",\"name\":").append(q(title.isEmpty() ? ver : title));
            sb.append(",\"body\":").append(q(body));
            sb.append(",\"html_url\":").append(q(link));
            sb.append(",\"published_at\":").append(q(updated));
            sb.append(",\"assets\":[{\"name\":").append(q(apkName));
            sb.append(",\"browser_download_url\":").append(q(apkUrl));
            sb.append("}]}");
            return sb.toString();
        } catch (Exception ex) {
            return "{\"ok\":false,\"msg\":" + q("解析更新信息失败：" + ex.getMessage()) + "}";
        }
    }

    /** 带双引号的 JSON 字符串（沿用 PsnineParser.json 的转义规则） */
    private static String q(String s) {
        return "\"" + PsnineParser.json(s) + "\"";
    }

    private static String unescape(String s) {
        String r = s;
        r = r.replace("&lt;", "<").replace("&gt;", ">")
                .replace("&quot;", "\"").replace("&#39;", "'").replace("&#x27;", "'")
                .replace("&nbsp;", " ").replace("&amp;", "&");
        return r;
    }

    /** HTML → 纯文本：块级标签换行，行内标签去掉 */
    private static String htmlToText(String html, boolean singleLine) {
        if (html == null) return "";
        String s = html;
        s = s.replace("\r\n", "\n").replace("\r", "\n");
        s = s.replaceAll("(?i)<br\\s*/?>", "\n");
        s = s.replaceAll("(?i)</p>", "\n");
        s = s.replaceAll("(?i)</div>", "\n");
        s = s.replaceAll("(?i)</h[1-6]>", "\n");
        s = s.replaceAll("(?i)</li>", "\n");
        s = s.replaceAll("(?i)<li[^>]*>", "· ");
        s = s.replaceAll("(?i)</tr>", "\n");
        s = s.replaceAll("(?i)</t[dh]>", "  ");
        s = s.replaceAll("<[^>]+>", "");
        // 压缩 3 个以上连续换行
        s = s.replaceAll("[ \\t]+\\n", "\n");
        s = s.replaceAll("\\n{3,}", "\n\n");
        if (singleLine) {
            s = s.replaceAll("\\s+", " ").trim();
        } else {
            s = s.trim();
        }
        return s;
    }
}
