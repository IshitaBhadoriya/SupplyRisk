import { deflateSync } from 'node:zlib';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function crc32(buffer) {
  let crc = ~0;
  for (let i = 0; i < buffer.length; i += 1) {
    crc ^= buffer[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return ~crc >>> 0;
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const name = Buffer.from(type, 'ascii');
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])), 0);
  return Buffer.concat([length, name, data, checksum]);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const denom = abx * abx + aby * aby || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / denom));
  const dx = px - (ax + abx * t);
  const dy = py - (ay + aby * t);
  return Math.hypot(dx, dy);
}

function inRoundedRect(x, y, size, radius) {
  const cx = Math.min(Math.max(x, radius), size - radius);
  const cy = Math.min(Math.max(y, radius), size - radius);
  const dx = x - cx;
  const dy = y - cy;
  return dx * dx + dy * dy <= radius * radius;
}

function inShield(nx, ny) {
  if (ny < 0.18 || ny > 0.84) return false;
  const t = (ny - 0.18) / (0.84 - 0.18);
  let half = 0.3 * (1 - t) ** 0.7;
  if (ny < 0.3) {
    const u = (0.3 - ny) / (0.3 - 0.18);
    half *= 1 - 0.18 * u * u;
  }
  return Math.abs(nx - 0.5) <= half;
}

function encodePng(size) {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const radius = Math.max(2, Math.round(size * 0.22));
  const stroke = size <= 16 ? 0.075 : size <= 48 ? 0.05 : 0.034;

  for (let y = 0; y < size; y += 1) {
    const row = y * (size * 4 + 1);
    raw[row] = 0;
    for (let x = 0; x < size; x += 1) {
      const nx = (x + 0.5) / size;
      const ny = (y + 0.5) / size;
      const offset = row + 1 + x * 4;
      if (!inRoundedRect(x + 0.5, y + 0.5, size, radius)) {
        raw[offset + 3] = 0;
        continue;
      }
      let r = 9;
      let g = 9;
      let b = 11;
      let a = 255;
      if (inShield(nx, ny)) {
        r = 59;
        g = 130;
        b = 246;
        const onCheck = distToSegment(nx, ny, 0.38, 0.52, 0.47, 0.62) <= stroke
          || distToSegment(nx, ny, 0.47, 0.62, 0.64, 0.4) <= stroke;
        if (onCheck) {
          r = 248;
          g = 250;
          b = 252;
        }
      }
      raw[offset] = r;
      raw[offset + 1] = g;
      raw[offset + 2] = b;
      raw[offset + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    signature,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

export async function writeIcons(dir) {
  await mkdir(dir, { recursive: true });
  for (const size of [16, 48, 128]) {
    const png = encodePng(size);
    if (png.length < 32 || png[0] !== 137) {
      throw new Error(`Failed to encode ${size}px icon`);
    }
    await writeFile(path.join(dir, `icon${size}.png`), png);
  }
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  const root = path.dirname(fileURLToPath(import.meta.url));
  await writeIcons(path.join(root, 'public', 'icons'));
}
