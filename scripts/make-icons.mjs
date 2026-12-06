import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "public", "icons");
fs.mkdirSync(dir, { recursive: true });

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const name = Buffer.from(type);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(zlib.crc32(Buffer.concat([name, data])) >>> 0);
  return Buffer.concat([length, name, data, crc]);
}

function png(size, pixels) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    pixels.copy(raw, row + 1, y * size * 4, (y + 1) * size * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

function mix(a, b, t) {
  return a * (1 - t) + b * t;
}

function paint(size, scale = 1) {
  const pixels = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const outer = size * 0.36 * scale;
  const inner = size * 0.23 * scale;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      const dist = Math.hypot(dx, dy);
      let red = 7;
      let green = 12;
      let blue = 24;
      const coverage = smooth(outer - dist) * smooth(dist - inner);
      if (coverage > 0) {
        let angle = Math.atan2(dy, dx) + Math.PI / 2;
        if (angle < 0) angle += Math.PI * 2;
        const turn = angle / (Math.PI * 2);
        let color = [34, 211, 238];
        if (turn > 0.28) color = [255, 122, 26];
        if (turn > 0.76) color = [255, 210, 63];
        red = mix(red, color[0], coverage);
        green = mix(green, color[1], coverage);
        blue = mix(blue, color[2], coverage);
      }
      if (dist < size * 0.06) {
        const dot = smooth(size * 0.06 - dist);
        red = mix(red, 198, dot);
        green = mix(green, 245, dot);
        blue = mix(blue, 49, dot);
      }
      const index = (y * size + x) * 4;
      pixels[index] = red;
      pixels[index + 1] = green;
      pixels[index + 2] = blue;
      pixels[index + 3] = 255;
    }
  }
  return pixels;
}

function smooth(value) {
  return Math.max(0, Math.min(1, value + 0.5));
}

fs.writeFileSync(path.join(dir, "icon-192.png"), png(192, paint(192)));
fs.writeFileSync(path.join(dir, "icon-512.png"), png(512, paint(512)));
fs.writeFileSync(path.join(dir, "icon-maskable.png"), png(512, paint(512, 0.82)));
fs.writeFileSync(path.join(dir, "apple-touch-icon.png"), png(180, paint(180)));
console.log("icons written");
