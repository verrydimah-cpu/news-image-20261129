// Entry point untuk news-image-20261129 (Node 22, pustaka standar saja).
//
// Posternya sendiri sudah jadi berkas: entry.png yang duduk di sebelah
// main.ts ini. Tugas program ini sempit saja — menyalin berkas itu apa
// adanya ke folder keluaran, lalu bersuara di stderr bila ukurannya
// melanggar batas gerbang (maksimum 1 MiB dan 1024x1024 piksel), supaya
// pelanggarannya kelihatan saat uji lokal, bukan sesudah kirim.
//
// Cara jalan lokal:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ownFolder = dirname(fileURLToPath(import.meta.url));
const sourcePng = join(ownFolder, 'entry.png');
const destination = join(process.env.MAKEFUN_OUTPUT_DIR ?? '/output', 'entry.png');

copyFileSync(sourcePng, destination);

const LIMIT_BYTES = 1024 * 1024;
const LIMIT_SIDE = 1024;

const byteTotal = statSync(sourcePng).size;
const header = readFileSync(sourcePng).subarray(0, 32);
const isPng = header.length >= 24
  && header[0] === 0x89 && header[1] === 0x50 && header[2] === 0x4e && header[3] === 0x47
  && header.toString('ascii', 12, 16) === 'IHDR';

if (byteTotal > LIMIT_BYTES) {
  console.error(`main.ts: perhatian, entry.png berukuran ${byteTotal} byte, melewati batas ${LIMIT_BYTES} byte`);
}
if (!isPng) {
  console.error('main.ts: perhatian, entry.png tidak terbaca sebagai PNG (kepala IHDR tidak ditemukan)');
} else {
  const widthPx = header.readUInt32BE(16);
  const heightPx = header.readUInt32BE(20);
  if (widthPx > LIMIT_SIDE || heightPx > LIMIT_SIDE) {
    console.error(`main.ts: perhatian, entry.png berukuran ${widthPx}x${heightPx} piksel, melewati batas ${LIMIT_SIDE}x${LIMIT_SIDE}`);
  }
}
