// render.mjs — melukis halaman depan "The World Today" untuk Minggu,
// 29 November 2026, sebagai PNG 1024x1024.
//
// Semua digambar dari nol di sini: piksel ditulis ke buffer RGB mentah,
// huruf berasal dari tabel bitmap 5x7 rancangan sendiri (tiap huruf disimpan
// sebagai tujuh angka bitmask), dan berkas PNG dirakit chunk demi chunk
// dengan CRC buatan sendiri plus kompresi dari node:zlib. Tanpa dependensi.
//
// Jalankan:  node render.mjs   ->  menulis entry.png di folder yang sama.

import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SIZE = 1024;
const frame = new Uint8Array(SIZE * SIZE * 3);

// ---------- palet edisi ini: tinta biru malam, emas, merah bata ----------
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const PAPER = hex('#f7f2e7');
const INK = hex('#1d2733');
const NAVY = hex('#16324f');
const GOLD = hex('#c99700');
const BRICK = hex('#b3392e');
const GREY = hex('#5d6672');
const HAIRLINE = hex('#c9c0ab');
const CREAM = hex('#fffdf4');

// ---------- primitif gambar ----------
function dot(x, y, c) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const at = (y * SIZE + x) * 3;
  frame[at] = c[0]; frame[at + 1] = c[1]; frame[at + 2] = c[2];
}
function box(x, y, w, h, c) {
  for (let yy = y; yy < y + h; yy++) for (let xx = x; xx < x + w; xx++) dot(xx, yy, c);
}
function frameBox(x, y, w, h, t, c) {
  box(x, y, w, t, c); box(x, y + h - t, w, t, c);
  box(x, y, t, h, c); box(x + w - t, y, t, h, c);
}
function disc(cx, cy, r, c) {
  for (let yy = cy - r; yy <= cy + r; yy++) for (let xx = cx - r; xx <= cx + r; xx++) {
    const dx = xx - cx, dy = yy - cy;
    if (dx * dx + dy * dy <= r * r) dot(xx, yy, c);
  }
}
function seg(x0, y0, x1, y1, t, c) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let s = 0; s <= steps; s++) {
    const x = Math.round(x0 + (x1 - x0) * (s / steps));
    const y = Math.round(y0 + (y1 - y0) * (s / steps));
    box(x - (t >> 1), y - (t >> 1), t, t, c);
  }
}
function tri(ax, ay, bx, by, cx, cy, c) {
  const xLo = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
  const xHi = Math.min(SIZE - 1, Math.ceil(Math.max(ax, bx, cx)));
  const yLo = Math.max(0, Math.floor(Math.min(ay, by, cy)));
  const yHi = Math.min(SIZE - 1, Math.ceil(Math.max(ay, by, cy)));
  const den = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  if (den === 0) return;
  for (let y = yLo; y <= yHi; y++) for (let x = xLo; x <= xHi; x++) {
    const w0 = ((bx - x) * (cy - y) - (by - y) * (cx - x)) / den;
    const w1 = ((cx - x) * (ay - y) - (cy - y) * (ax - x)) / den;
    const w2 = 1 - w0 - w1;
    if (w0 >= -0.001 && w1 >= -0.001 && w2 >= -0.001) dot(x, y, c);
  }
}
function diamond(cx, cy, r, c) {
  tri(cx, cy - r, cx + r, cy, cx, cy + r, c);
  tri(cx, cy - r, cx - r, cy, cx, cy + r, c);
}

// ---------- font bitmap 5x7: tujuh baris bitmask per huruf ----------
// Bit 16 adalah kolom paling kiri, bit 1 kolom paling kanan.
const FONT = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30],
  C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12],
  K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17],
  O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17],
  S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4],
  W: [17, 17, 17, 21, 21, 21, 10], X: [17, 10, 4, 4, 4, 10, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14],
  '2': [14, 17, 1, 2, 4, 8, 31], '3': [14, 17, 1, 6, 1, 17, 14],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14],
  '6': [14, 16, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 1, 14],
  ' ': [0, 0, 0, 0, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12],
  ',': [0, 0, 0, 0, 12, 4, 8], "'": [4, 4, 8, 0, 0, 0, 0],
  '-': [0, 0, 0, 31, 0, 0, 0], ':': [0, 12, 12, 0, 12, 12, 0],
  ';': [0, 12, 12, 0, 12, 4, 8], '/': [1, 1, 2, 4, 8, 16, 16],
  '(': [2, 4, 8, 8, 8, 4, 2], ')': [8, 4, 2, 2, 2, 4, 8],
  '!': [4, 4, 4, 4, 4, 0, 4], '?': [14, 17, 1, 2, 4, 0, 4],
  '+': [0, 4, 4, 31, 4, 4, 0], '%': [25, 26, 2, 4, 8, 11, 19],
  '&': [12, 18, 20, 8, 21, 18, 13],
};

function inkWidth(str, scale, bold) {
  if (str.length === 0) return 0;
  return str.length * 6 * scale - scale + (bold ? Math.max(1, scale >> 1) : 0);
}
function ink(str, x, y, scale, color, bold = false) {
  const clean = str.toUpperCase().replaceAll('—', '-');
  const passes = bold ? [0, Math.max(1, scale >> 1)] : [0];
  for (const shift of passes) {
    let cx = x + shift;
    for (const ch of clean) {
      const glyph = FONT[ch] || FONT['?'];
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 5; col++) {
          if (glyph[row] & (16 >> col)) box(cx + col * scale, y + row * scale, scale, scale, color);
        }
      }
      cx += 6 * scale;
    }
  }
  return inkWidth(clean, scale, bold);
}
function inkCentered(str, cx, y, scale, color, bold = false) {
  ink(str, Math.round(cx - inkWidth(str, scale, bold) / 2), y, scale, color, bold);
}
function inkRight(str, rightEdge, y, scale, color, bold = false) {
  ink(str, rightEdge - inkWidth(str, scale, bold), y, scale, color, bold);
}
function wrapWords(str, scale, maxPx) {
  const lines = [];
  let current = '';
  for (const word of str.split(' ')) {
    const trial = current === '' ? word : current + ' ' + word;
    if (inkWidth(trial, scale, false) <= maxPx || current === '') current = trial;
    else { lines.push(current); current = word; }
  }
  if (current !== '') lines.push(current);
  return lines;
}

// ---------- adegan hero: pagi hari di tempat pemungutan suara ----------
function paintPollingMorning(x0, y0, x1, y1) {
  // langit berlapis dari biru pucat ke krem
  const bands = ['#d9e8f2', '#e2edf4', '#eaf1ec', '#f2efdf'];
  const bandH = Math.ceil((y1 - y0) / bands.length);
  bands.forEach((b, i) => box(x0, y0 + i * bandH, x1 - x0, bandH, hex(b)));
  // matahari pagi di kanan atas berikut sinarnya
  const sunX = x1 - 92, sunY = y0 + 52;
  disc(sunX, sunY, 24, hex('#f2b63c'));
  disc(sunX, sunY, 17, hex('#f7cd6b'));
  for (const [dx, dy] of [[36, 0], [-36, 0], [0, -36], [25, -25], [-25, -25], [25, 25]]) {
    seg(sunX, sunY, sunX + dx, sunY + dy, 3, hex('#f2b63c'));
  }
  // dua awan tipis
  for (const [ax, ay] of [[x0 + 120, y0 + 40], [x0 + 330, y0 + 26]]) {
    disc(ax, ay, 13, CREAM); disc(ax + 20, ay + 3, 10, CREAM); disc(ax - 20, ay + 3, 9, CREAM);
    box(ax - 26, ay + 2, 56, 8, CREAM);
  }
  // umbul-umbul merah-emas membentang di bagian atas adegan
  seg(x0 + 8, y0 + 14, x1 - 8, y0 + 14, 2, INK);
  for (let fx = x0 + 26, i = 0; fx < x1 - 30; fx += 46, i++) {
    const c = i % 2 === 0 ? BRICK : GOLD;
    tri(fx, y0 + 14, fx + 30, y0 + 14, fx + 15, y0 + 38, c);
  }
  // tanah tempat orang berdiri
  const groundY = y1 - 48;
  box(x0, groundY, x1 - x0, y1 - groundY, hex('#cfc39f'));
  seg(x0, groundY, x1, groundY, 2, hex('#a89a72'));
  // gedung TPS: dinding krem, atap bata, papan nama, bendera di puncak
  const bx = x0 + 54, bw = 330, by = groundY - 96;
  seg(bx + bw / 2, by - 52, bx + bw / 2, by - 18, 3, INK);
  box(bx + bw / 2, by - 52, 44, 10, BRICK);
  box(bx + bw / 2, by - 42, 44, 8, GOLD);
  box(bx + bw / 2, by - 34, 44, 8, BRICK);
  tri(bx - 14, by, bx + bw / 2, by - 30, bx + bw + 14, by, hex('#8c4a32'));
  box(bx, by, bw, groundY - by, hex('#f3e3ba'));
  frameBox(bx, by, bw, groundY - by, 2, INK);
  const signW = 168;
  box(bx + (bw - signW) / 2, by + 10, signW, 26, CREAM);
  frameBox(bx + (bw - signW) / 2, by + 10, signW, 26, 2, NAVY);
  inkCentered('VOTING HERE', bx + bw / 2, by + 16, 2, NAVY, true);
  for (const wx of [bx + 22, bx + bw - 62]) {
    box(wx, by + 48, 40, 30, hex('#7ea6c4'));
    frameBox(wx, by + 48, 40, 30, 2, INK);
    seg(wx + 20, by + 48, wx + 20, by + 78, 2, CREAM);
  }
  box(bx + bw / 2 - 17, by + 44, 34, groundY - by - 44, hex('#6e4a2f'));
  disc(bx + bw / 2 + 9, by + 68, 2, GOLD);
  // antrean tiga pemilih menuju kotak suara
  const voters = [
    { x: bx + bw + 66, coat: BRICK, skin: hex('#c98d64') },
    { x: bx + bw + 128, coat: NAVY, skin: hex('#8a5a3b') },
    { x: bx + bw + 190, coat: hex('#3f7a52'), skin: hex('#e8b48c') },
  ];
  for (const v of voters) {
    disc(v.x, groundY - 74, 11, v.skin);
    box(v.x - 12, groundY - 62, 24, 40, v.coat);
    box(v.x - 12, groundY - 22, 9, 22, INK);
    box(v.x + 3, groundY - 22, 9, 22, INK);
    box(v.x + 12, groundY - 58, 16, 11, CREAM); // kertas suara di tangan
    frameBox(v.x + 12, groundY - 58, 16, 11, 1, GREY);
  }
  // kotak suara biru malam dengan celah emas dan surat suara meluncur masuk
  const cx0 = x1 - 218, cw = 150, cy0 = groundY - 66;
  box(cx0 + 46, cy0 - 50, 44, 40, CREAM);
  frameBox(cx0 + 46, cy0 - 50, 44, 40, 2, GREY);
  seg(cx0 + 56, cy0 - 34, cx0 + 66, cy0 - 24, 3, BRICK);
  seg(cx0 + 66, cy0 - 24, cx0 + 80, cy0 - 40, 3, BRICK);
  box(cx0, cy0, cw, groundY - cy0, NAVY);
  frameBox(cx0, cy0, cw, groundY - cy0, 3, INK);
  box(cx0 + 18, cy0 + 8, cw - 36, 7, GOLD);
  inkCentered('VOTES', cx0 + cw / 2, cy0 + 26, 2, CREAM, true);
  disc(cx0 + cw / 2, cy0 + 48, 5, GOLD);
}

// ---------- susunan halaman ----------
box(0, 0, SIZE, SIZE, PAPER);

// masthead: pita biru malam dengan nama koran emas-putih
box(36, 28, 952, 88, NAVY);
box(36, 28, 952, 3, GOLD); box(36, 113, 952, 3, GOLD);
diamond(76, 72, 11, GOLD); diamond(948, 72, 11, GOLD);
inkCentered('THE WORLD TODAY', 512, 44, 8, CREAM, true);

// baris tanggal
ink('SUNDAY, 29 NOVEMBER 2026', 36, 128, 2, INK, true);
inkRight('WORLD NEWS IN ONE IMAGE', 988, 128, 2, GREY, true);
box(36, 150, 952, 3, NAVY); box(36, 156, 952, 1, GOLD);

// hero: pemilu Spanyol
inkCentered('ELECTION DAY - SPAIN DECIDES', 512, 168, 2, BRICK, true);
inkCentered('SPAIN VOTES AS FAR RIGHT', 512, 190, 6, INK, true);
inkCentered('EYES A GOVERNMENT ROLE', 512, 240, 6, INK, true);
inkCentered('VOTERS DECIDE IF EIGHT YEARS OF SOCIALIST RULE ENDS, WITH POLLS', 512, 294, 2, GREY);
inkCentered('POINTING TO A RIGHT BLOC THAT NEEDS THE FAR RIGHT TO GOVERN', 512, 312, 2, GREY);

paintPollingMorning(40, 342, 984, 534);
frameBox(36, 338, 952, 200, 3, NAVY);
inkCentered('POLLING DAY: HOUSING, PRICES AND MIGRATION DOMINATED THE CAMPAIGN', 512, 550, 2, GREY);
box(36, 574, 952, 2, HAIRLINE);

// enam berita panel, satu baris penuh per berita
const stories = [
  {
    region: 'MYANMAR ', head: 'AIRSTRIKES HIT WEDDING AND SCHOOL, 60+ DEAD',
    body: 'Junta jets struck over three days, hitting a wedding in Shan State and a school in Magway. Rescuers say many of the dead are children.',
  },
  {
    region: 'HORMUZ ', head: 'TANKER BURNS AFTER MINE HIT IN THE STRAIT',
    body: 'Iran says a tanker struck a mine and caught fire, and a spy drone was downed. UK monitors report more attacks on shipping.',
  },
  {
    region: 'UKRAINE ', head: '10 DEAD AS MOSCOW CLAIMS 1,200 DRONES DOWNED',
    body: 'Kyiv says Russian strikes killed at least nine civilians. Moscow says it downed more than 1,200 drones overnight, near a record.',
  },
  {
    region: 'PHILIPPINES ', head: 'CHALLENGES CHINA SURVEY SHIP IN ITS EEZ',
    body: 'A coast guard plane challenged research ship Tan Suo Er Hao off Ilocos Norte over an unlicensed survey. Manila calls China bolder at sea.',
  },
  {
    region: 'ISRAEL ', head: 'EISENKOT SETS NETANYAHU A 24-HOUR UNITY TEST',
    body: 'Netanyahu offered his rival first turn as premier in a unity deal. Eisenkot wants proof within 24 hours, before Sunday talks.',
  },
  {
    region: 'NEW ZEALAND ', head: 'LUXON COURTS OPPORTUNITY IN TALKS',
    body: "National's 40 seats left Luxon short of a majority. He met Opportunity leader Wong on Sunday; analysts say talks may run into 2027.",
  },
];
let rowY = 588;
for (const s of stories) {
  const regionW = ink(s.region, 36, rowY, 3, BRICK, true);
  ink(s.head, 36 + regionW, rowY, 3, INK, true);
  const lines = wrapWords(s.body, 2, 940);
  lines.slice(0, 2).forEach((line, i) => ink(line, 36, rowY + 26 + i * 16, 2, GREY));
  if (rowY < 880) box(36, rowY + 58, 952, 1, HAIRLINE);
  rowY += 61;
}

// footer: kilasan singkat hari ini
box(36, 960, 952, 3, NAVY);
inkCentered('ALSO TODAY - BRITAIN: DWP CYBER ATTACK TAKES BENEFIT SYSTEMS OFFLINE', 512, 972, 2, INK, true);
inkCentered('SWISS ARMS VOTE - OPEC+ LEANS TO HOLD OIL OUTPUT - TAIWAN: DPP GAINS', 512, 990, 2, GREY);

// ---------- encoder PNG tulisan sendiri ----------
const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, 'ascii');
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
function encodePng() {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(SIZE, 0); ihdr.writeUInt32BE(SIZE, 4);
  ihdr[8] = 8; // kedalaman bit
  ihdr[9] = 2; // warna RGB sejati
  const stride = SIZE * 3;
  const raw = Buffer.alloc((stride + 1) * SIZE);
  for (let y = 0; y < SIZE; y++) {
    raw[y * (stride + 1)] = 0; // filter: none
    Buffer.from(frame.buffer, y * stride, stride).copy(raw, y * (stride + 1) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

const target = join(dirname(fileURLToPath(import.meta.url)), 'entry.png');
const png = encodePng();
writeFileSync(target, png);
console.log(`render.mjs: wrote ${target} (${png.length} bytes)`);
