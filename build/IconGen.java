import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.File;

/**
 * 把一张 PNG/JPG 转成 Android mipmap 尺寸；
 * 同时把四角的白底 flood fill 成透明，避免深色桌面上出现白角。
 */
public class IconGen {

    public static void main(String[] args) throws Exception {
        if (args.length < 2) {
            System.out.println("usage: IconGen <src> <resDir>");
            return;
        }
        BufferedImage src = ImageIO.read(new File(args[0]));
        int w = src.getWidth(), h = src.getHeight();
        int[] px = new int[w * h];
        src.getRGB(0, 0, w, h, px, 0, w);

        // ---------- 1. 四角白底 flood fill ----------
        boolean[] out = new boolean[w * h];
        int[] stack = new int[w * h];
        int sp = 0;
        for (int x = 0; x < w; x++) {
            if (!out[x] && isWhite(px[x])) { out[x] = true; stack[sp++] = x; }
            int bottom = (h - 1) * w + x;
            if (!out[bottom] && isWhite(px[bottom])) { out[bottom] = true; stack[sp++] = bottom; }
        }
        for (int y = 0; y < h; y++) {
            int l = y * w, r = y * w + w - 1;
            if (!out[l] && isWhite(px[l])) { out[l] = true; stack[sp++] = l; }
            if (!out[r] && isWhite(px[r])) { out[r] = true; stack[sp++] = r; }
        }
        while (sp > 0) {
            int idx = stack[--sp];
            int x = idx % w, y = idx / w;
            if (x > 0) sp = visit(out, stack, px, idx - 1, sp);
            if (x < w - 1) sp = visit(out, stack, px, idx + 1, sp);
            if (y > 0) sp = visit(out, stack, px, idx - w, sp);
            if (y < h - 1) sp = visit(out, stack, px, idx + w, sp);
        }

        int cleared = 0;
        for (int i = 0; i < px.length; i++) if (out[i]) cleared++;

        // ---------- 2. 生成带 alpha 的源图 ----------
        BufferedImage rgba = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        int[] argb = new int[w * h];
        for (int i = 0; i < argb.length; i++) {
            int c = px[i];
            if (out[i]) {
                // 边缘羽化：越白越透明
                int mn = Math.min(Math.min((c >> 16) & 0xFF, (c >> 8) & 0xFF), c & 0xFF);
                int a = 255 - clamp((mn - 180) * 255 / 60, 0, 255);
                argb[i] = (a << 24) | (c & 0xFFFFFF);
            } else {
                argb[i] = 0xFF000000 | (c & 0xFFFFFF);
            }
        }
        rgba.setRGB(0, 0, w, h, argb, 0, w);

        // ---------- 3. 输出各密度 ----------
        File res = new File(args[1]);
        gen(rgba, new File(res, "mipmap-mdpi"), 48, "ic_launcher.png");
        gen(rgba, new File(res, "mipmap-hdpi"), 72, "ic_launcher.png");
        gen(rgba, new File(res, "mipmap-xhdpi"), 96, "ic_launcher.png");
        gen(rgba, new File(res, "mipmap-xxhdpi"), 144, "ic_launcher.png");
        gen(rgba, new File(res, "mipmap-xxxhdpi"), 192, "ic_launcher.png");

        // 自适应图标前景：108dp 画布，画面占 80%，居中
        // 背景层：同一张图放大到底 + 强模糊，保证遮罩边缘不出现色差接缝
        int[] fg = {108, 162, 216, 324, 432};
        String[] fgDir = {"mipmap-mdpi", "mipmap-hdpi", "mipmap-xhdpi", "mipmap-xxhdpi", "mipmap-xxxhdpi"};
        for (int i = 0; i < fg.length; i++) {
            BufferedImage canvas = new BufferedImage(fg[i], fg[i], BufferedImage.TYPE_INT_ARGB);
            int inner = fg[i];
            int off = (fg[i] - inner) / 2;
            BufferedImage art = scale(rgba, inner);
            java.awt.Graphics2D g = canvas.createGraphics();
            g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION,
                    java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
            g.setRenderingHint(java.awt.RenderingHints.KEY_ANTIALIASING,
                    java.awt.RenderingHints.VALUE_ANTIALIAS_ON);
            g.drawImage(art, off, off, inner, inner, null);
            g.dispose();
            File d = new File(res, fgDir[i]);
            d.mkdirs();
            ImageIO.write(canvas, "png", new File(d, "ic_launcher_foreground.png"));

            ImageIO.write(blur(blowUp(rgba, fg[i]), Math.max(2, fg[i] / 14)),
                    "png", new File(d, "ic_launcher_background.png"));
        }

        // 采样左右边缘颜色，用于自适应图标背景渐变
        StringBuilder sb = new StringBuilder("EDGE");
        for (int k = 0; k <= 10; k++) {
            int y = Math.min(h - 1, k * (h - 1) / 10);
            int r = 0, gg = 0, b = 0, n = 0;
            for (int x = 2; x < 10; x++) {
                int c = px[y * w + x];
                r += (c >> 16) & 0xFF; gg += (c >> 8) & 0xFF; b += c & 0xFF; n++;
            }
            for (int x = w - 10; x < w - 2; x++) {
                int c = px[y * w + x];
                r += (c >> 16) & 0xFF; gg += (c >> 8) & 0xFF; b += c & 0xFF; n++;
            }
            sb.append(" ").append(k * 10).append("%:").append(String.format("#%02X%02X%02X", r / n, gg / n, b / n));
        }
        System.out.println(sb);

        // 512 预览
        File preview = new File("shots/appicon_512.png");
        preview.getParentFile().mkdirs();
        ImageIO.write(scale(rgba, 512), "png", preview);

        System.out.println("src " + w + "x" + h + " cleared=" + cleared + " -> mipmaps ok");
    }

    private static int visit(boolean[] out, int[] stack, int[] px, int idx, int sp) {
        if (out[idx]) return sp;
        if (!isWhite(px[idx])) return sp;
        out[idx] = true;
        stack[sp++] = idx;
        return sp;
    }

    private static boolean isWhite(int c) {
        int r = (c >> 16) & 0xFF, g = (c >> 8) & 0xFF, b = c & 0xFF;
        return Math.min(Math.min(r, g), b) >= 228;
    }

    private static int clamp(int v, int lo, int hi) { return v < lo ? lo : (v > hi ? hi : v); }

    private static void gen(BufferedImage src, File dir, int size, String name) throws Exception {
        dir.mkdirs();
        ImageIO.write(scale(src, size), "png", new File(dir, name));
    }

    /** 逐步减半 + 末段盒式平均，保证缩小后不发虚、不出摩尔纹 */
    private static BufferedImage scale(BufferedImage src, int target) {
        BufferedImage cur = src;
        while (cur.getWidth() / 2 >= target) {
            cur = half(cur);
        }
        return resize(cur, target, target);
    }

    private static BufferedImage half(BufferedImage s) {
        int w = s.getWidth() / 2, h = s.getHeight() / 2;
        BufferedImage d = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        int[] sp = new int[s.getWidth() * s.getHeight()];
        s.getRGB(0, 0, s.getWidth(), s.getHeight(), sp, 0, s.getWidth());
        int sw = s.getWidth();
        int[] dp = new int[w * h];
        for (int y = 0; y < h; y++) {
            for (int x = 0; x < w; x++) {
                int a = 0, r = 0, g = 0, b = 0;
                for (int dy = 0; dy < 2; dy++) {
                    for (int dx = 0; dx < 2; dx++) {
                        int c = sp[(y * 2 + dy) * sw + x * 2 + dx];
                        int al = (c >>> 24);
                        a += al;
                        r += ((c >> 16) & 0xFF) * al;
                        g += ((c >> 8) & 0xFF) * al;
                        b += (c & 0xFF) * al;
                    }
                }
                int A = a / 4;
                if (A == 0) { dp[y * w + x] = 0; continue; }
                dp[y * w + x] = (A << 24) | ((r / a) << 16) | ((g / a) << 8) | (b / a);
            }
        }
        d.setRGB(0, 0, w, h, dp, 0, w);
        return d;
    }

    private static BufferedImage resize(BufferedImage s, int w, int h) {
        if (s.getWidth() == w && s.getHeight() == h) return s;
        BufferedImage d = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        java.awt.Graphics2D g = d.createGraphics();
        g.setRenderingHint(java.awt.RenderingHints.KEY_INTERPOLATION,
                java.awt.RenderingHints.VALUE_INTERPOLATION_BILINEAR);
        g.setRenderingHint(java.awt.RenderingHints.KEY_RENDERING,
                java.awt.RenderingHints.VALUE_RENDER_QUALITY);
        g.drawImage(s, 0, 0, w, h, null);
        g.dispose();
        return d;
    }

    /** 放大成正方形底图，并把透明角填成边色，避免模糊时泛白 */
    private static BufferedImage blowUp(BufferedImage s, int size) {
        BufferedImage up = resize(s, size, size);
        int[] p = new int[size * size];
        up.getRGB(0, 0, size, size, p, 0, size);
        for (int i = 0; i < p.length; i++) {
            if ((p[i] >>> 24) < 24) p[i] = 0xFF0440BF;
            else p[i] = 0xFF000000 | (p[i] & 0xFFFFFF);
        }
        up.setRGB(0, 0, size, size, p, 0, size);
        return up;
    }

    /** 三次盒式模糊近似高斯 */
    private static BufferedImage blur(BufferedImage s, int r) {
        int w = s.getWidth(), h = s.getHeight();
        int[] p = new int[w * h];
        s.getRGB(0, 0, w, h, p, 0, w);
        float[] c = new float[w * h * 3];
        for (int i = 0; i < p.length; i++) {
            c[i * 3] = (p[i] >> 16) & 0xFF;
            c[i * 3 + 1] = (p[i] >> 8) & 0xFF;
            c[i * 3 + 2] = p[i] & 0xFF;
        }
        float[] tmp = new float[w * h * 3];
        for (int pass = 0; pass < 3; pass++) {
            // 横向
            for (int y = 0; y < h; y++) {
                for (int x = 0; x < w; x++) {
                    float sr = 0, sg = 0, sb = 0; int n = 0;
                    for (int k = -r; k <= r; k++) {
                        int xx = x + k; if (xx < 0) xx = 0; if (xx >= w) xx = w - 1;
                        int i3 = (y * w + xx) * 3;
                        sr += c[i3]; sg += c[i3 + 1]; sb += c[i3 + 2]; n++;
                    }
                    int o = (y * w + x) * 3;
                    tmp[o] = sr / n; tmp[o + 1] = sg / n; tmp[o + 2] = sb / n;
                }
            }
            // 纵向
            for (int x = 0; x < w; x++) {
                for (int y = 0; y < h; y++) {
                    float sr = 0, sg = 0, sb = 0; int n = 0;
                    for (int k = -r; k <= r; k++) {
                        int yy = y + k; if (yy < 0) yy = 0; if (yy >= h) yy = h - 1;
                        int i3 = (yy * w + x) * 3;
                        sr += tmp[i3]; sg += tmp[i3 + 1]; sb += tmp[i3 + 2]; n++;
                    }
                    int o = (y * w + x) * 3;
                    c[o] = sr / n; c[o + 1] = sg / n; c[o + 2] = sb / n;
                }
            }
        }
        BufferedImage d = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        int[] out = new int[w * h];
        for (int i = 0; i < out.length; i++) {
            out[i] = 0xFF000000
                    | (Math.min(255, Math.round(c[i * 3])) << 16)
                    | (Math.min(255, Math.round(c[i * 3 + 1])) << 8)
                    | Math.min(255, Math.round(c[i * 3 + 2]));
        }
        d.setRGB(0, 0, w, h, out, 0, w);
        return d;
    }
}
