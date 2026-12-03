// Generate launcher icons (PNG) without external deps.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function crc32(buf) {
  let c, table = crc32.table;
  if (!table) {
    table = crc32.table = new Int32Array(256);
    for (let n = 0; n < 256; n++) {
      c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      table[n] = c;
    }
  }
  let crc = -1;
  for (let i = 0; i < buf.length; i++) crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xff];
  return (crc ^ -1) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const t = Buffer.from(type, 'ascii');
  const body = Buffer.concat([t, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(w, h, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  const raw = Buffer.alloc((w * 4 + 1) * h);
  let p = 0;
  for (let y = 0; y < h; y++) {
    raw[p++] = 0;
    rgba.copy(raw, p, y * w * 4, (y + 1) * w * 4);
    p += w * 4;
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// signed distance helpers (normalized 0..1 space, y down)
function sdCircle(px, py, cx, cy, r) {
  return Math.hypot(px - cx, py - cy) - r;
}
function sdRoundRect(px, py, x0, y0, x1, y1, r) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const hw = (x1 - x0) / 2 - r, hh = (y1 - y0) / 2 - r;
  const qx = Math.abs(px - cx) - hw;
  const qy = Math.abs(py - cy) - hh;
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - r;
}
function sdTrapezoid(px, py, y0, y1, topW, botW, cxx) {
  // approximate: interpolate half width by y, then thin vertical
  const t = clamp01((py - y0) / (y1 - y0));
  const hw = lerp(topW, botW, t) / 2;
  if (py < y0 || py > y1) return 1;
  return Math.abs(px - cxx) - hw;
}

function draw(size) {
  const SS = 4;
  const out = Buffer.alloc(size * size * 4);
  const c1 = [10, 92, 190];   // deep ps blue
  const c2 = [58, 152, 255];  // bright blue

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = (x + (sx + 0.5) / SS) / size;
          const py = (y + (sy + 0.5) / SS) / size;

          // rounded-square mask
          const m = sdRoundRect(px, py, 0.055, 0.055, 0.945, 0.945, 0.235);
          const alphaBg = clamp01(0.5 - m * size * 1.4);

          // background gradient
          const t = clamp01((px * 0.55 + py * 0.75));
          let cr = lerp(c1[0], c2[0], t);
          let cg = lerp(c1[1], c2[1], t);
          let cb = lerp(c1[2], c2[2], t);

          // soft top-left highlight
          const hl = Math.max(0, 1 - Math.hypot(px + 0.05, py + 0.05) * 1.35) * 0.22;
          cr = lerp(cr, 255, hl); cg = lerp(cg, 255, hl); cb = lerp(cb, 255, hl);

          // trophy cup (white)
          const rim   = sdRoundRect(px, py, 0.275, 0.285, 0.725, 0.355, 0.025);
          const bowl  = Math.min(sdTrapezoid(px, py, 0.335, 0.505, 0.40, 0.235, 0.5),
                                 sdCircle(px, py, 0.5, 0.505, 0.118));
          const stem  = sdRoundRect(px, py, 0.470, 0.505, 0.530, 0.645, 0.014);
          const base  = sdRoundRect(px, py, 0.350, 0.645, 0.650, 0.715, 0.030);
          const dShape = Math.min(Math.min(rim, bowl), Math.min(stem, base));
          const shapeA = clamp01(0.5 - dShape * size * 1.6);

          if (shapeA > 0) {
            cr = lerp(cr, 255, shapeA);
            cg = lerp(cg, 255, shapeA);
            cb = lerp(cb, 255, shapeA);
          }

          r += cr * alphaBg; g += cg * alphaBg; b += cb * alphaBg;
          a += alphaBg;
        }
      }
      const n = SS * SS;
      const idx = (y * size + x) * 4;
      const av = a / n;
      out[idx] = av > 0 ? Math.round(r / Math.max(a, 1e-6)) : 0;
      out[idx + 1] = av > 0 ? Math.round(g / Math.max(a, 1e-6)) : 0;
      out[idx + 2] = av > 0 ? Math.round(b / Math.max(a, 1e-6)) : 0;
      out[idx + 3] = Math.round(av * 255);
    }
  }
  return encodePNG(size, size, out);
}

const buckets = [
  ['mipmap-mdpi', 48],
  ['mipmap-hdpi', 72],
  ['mipmap-xhdpi', 96],
  ['mipmap-xxhdpi', 144],
  ['mipmap-xxxhdpi', 192]
];

const base = process.argv[2] || 'app/res';
for (const [dir, size] of buckets) {
  const d = path.join(base, dir);
  fs.mkdirSync(d, { recursive: true });
  fs.writeFileSync(path.join(d, 'ic_launcher.png'), draw(size));
  console.log('wrote', dir, size);
}
