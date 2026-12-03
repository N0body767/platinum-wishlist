package com.platinum.wishlist;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * 从 PSNINE 游戏页取「英文原名 + NPWR 编号」。
 *
 * 场景：清单里存的是 psnine 的中文译名（如「沙罗周期」），
 * 而 PSN gamelist 只给英文名（"Saros"），两边靠名称永远对不上。
 * psnine 游戏页里的封面图标签同时带着这两个信息：
 *
 *   <img src=".../trophy/np/NPWR13822_00_.../xxx.PNG" class="imgbgnb" alt="Assassin's Creed® Odyssey">
 *
 * 所以按 pid 抓一次页面，就能拿到 en（英文名）和 npwr，用来连到 PSN 记录。
 * 逐条串行、带间隔，最多 12 个，失败只记录不抛错。
 */
public class PsnineAlias {

    private static final String UA =
            "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 "
          + "(KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";

    /** 本轮是否已被 psnine 拦截（403/429）：一旦拦截，剩余 pid 不再请求 */
    private static boolean BLOCKED = false;

    private static final java.util.Random RND = new java.util.Random();

    private static final Pattern P_IMG =
            Pattern.compile("<img[^>]*?imgbgnb[^>]*?>");
    private static final Pattern P_ALT =
            Pattern.compile("alt=\"([^\"]*)\"");
    private static final Pattern P_SRC =
            Pattern.compile("src=\"([^\"]*)\"");
    private static final Pattern P_NPWR =
            Pattern.compile("NPWR(\\d+)");

    /**
     * @param pidsCsv 逗号分隔的 psnine 游戏 id
     * @return {"ok":true,"map":{"13822":{"en":"...","npwr":"NPWR13822"}},"dbg":"..."}
     */
    public static String fetch(String pidsCsv) {
        BLOCKED = false;
        StringBuilder log = new StringBuilder();
        StringBuilder sb = new StringBuilder(1024);
        sb.append("{\"ok\":true,\"map\":{");
        int ok = 0;
        try {
            String[] parts = pidsCsv == null ? new String[0] : pidsCsv.split(",");
            int n = 0;
            for (int i = 0; i < parts.length && n < 12; i++) {
                String pid = parts[i].trim();
                if (pid.length() == 0 || !pid.matches("\\d+")) continue;
                n++;
                String[] one = one(pid, log);
                if (BLOCKED) {
                    log.append("stopped ");
                    break;
                }
                if (one == null) continue;
                if (ok > 0) sb.append(",");
                sb.append(JSONObject.quote(pid)).append(":{");
                sb.append("\"en\":").append(JSONObject.quote(one[0])).append(",");
                sb.append("\"npwr\":").append(JSONObject.quote(one[1]));
                sb.append("}");
                ok++;
                try {
                    // 500~900ms 随机间隔：压到 220ms 时容易被判定为爬虫
                    Thread.sleep(500 + RND.nextInt(400));
                } catch (InterruptedException ignored) { }
            }
        } catch (Exception e) {
            log.append("err:").append(snip(e.getMessage()));
        }
        sb.append("},\"dbg\":").append(JSONObject.quote(log.toString()))
          .append(",\"count\":").append(ok).append("}");
        return sb.toString();
    }

    /** @return [英文名, NPWR] 或 null */
    private static String[] one(String pid, StringBuilder log) {
        HttpURLConnection c = null;
        try {
            c = (HttpURLConnection) new URL("https://www.psnine.com/psngame/" + pid)
                    .openConnection();
            c.setInstanceFollowRedirects(true);
            c.setConnectTimeout(8000);
            c.setReadTimeout(12000);
            c.setRequestProperty("User-Agent", UA);
            c.setRequestProperty("Referer", "https://www.psnine.com/");
            c.setRequestProperty("Accept-Language", "zh-CN,zh;q=0.9");
            int code = c.getResponseCode();
            String html = read(code < 400 ? c.getInputStream() : c.getErrorStream());
            log.append(pid).append(":").append(code).append(" ");
            if (code == 403 || code == 429) {
                BLOCKED = true;
                return null;
            }

            Matcher mi = P_IMG.matcher(html);
            while (mi.find()) {
                String tag = mi.group(0);
                Matcher ma = P_ALT.matcher(tag);
                Matcher ms = P_SRC.matcher(tag);
                if (!ma.find()) continue;
                String en = unescape(ma.group(1)).trim();
                String npwr = "";
                if (ms.find()) {
                    Matcher mn = P_NPWR.matcher(ms.group(1));
                    if (mn.find()) npwr = "NPWR" + mn.group(1);
                }
                // alt 太短说明是占位图，跳过
                if (en.length() >= 2) {
                    log.append("hit ");
                    return new String[]{en, npwr};
                }
            }
            log.append("miss ");
            return null;
        } catch (Exception e) {
            log.append(pid).append(":!").append(snip(e.getMessage())).append(" ");
            return null;
        } finally {
            if (c != null) c.disconnect();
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

    private static String unescape(String s) {
        if (s == null) return "";
        return s.replace("&amp;", "&")
                .replace("&quot;", "\"")
                .replace("&#39;", "'")
                .replace("&apos;", "'")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&nbsp;", " ");
    }

    private static String snip(String s) {
        if (s == null) return "";
        s = s.replace('\n', ' ').replace('\r', ' ');
        return s.length() > 80 ? s.substring(0, 80) : s;
    }
}
