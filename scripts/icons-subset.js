// Membuat src/bootstrap-icons.subset.css: CSS Bootstrap Icons yang hanya berisi ikon yang dipakai.
//
// CSS lengkap bootstrap-icons berisi ±2.000 ikon (±100 KB) padahal aplikasi memakai ±100.
// Skrip ini memindai src/ untuk nama kelas "bi-xxx" dan menyalin aturan ikon itu saja.
// Dijalankan otomatis sebelum npm start / start:lan / build / watch (lihat package.json).
//
// Catatan: nama ikon harus ditulis utuh di kode (mis. class="bi bi-cart" atau [class.bi-eye]),
// bukan dirakit dari potongan string ('bi-' + nama), karena tidak akan terdeteksi.
// Ikon baru yang ditambahkan saat `ng serve` berjalan baru muncul setelah server di-restart.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const OUT = path.join(SRC, 'bootstrap-icons.subset.css');
const FULL = path.join(ROOT, 'node_modules', 'bootstrap-icons', 'font', 'bootstrap-icons.css');

const full = fs.readFileSync(FULL, 'utf8');
const firstIcon = full.search(/^\.bi-[\w-]+::before \{/m);
// Kepala: komentar lisensi, @font-face, dan aturan dasar .bi::before.
const head = full
  .slice(0, firstIcon)
  .replace(/url\("\.\/fonts\//g, 'url("../node_modules/bootstrap-icons/font/fonts/');
const rules = new Map();
for (const m of full.matchAll(/^\.bi-([\w-]+)::before \{ content: "([^"]+)"; \}$/gm)) rules.set(m[1], m[0]);

const used = new Set();
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p);
    else if (/\.(html|ts|css)$/.test(e.name) && p !== OUT) {
      for (const m of fs.readFileSync(p, 'utf8').matchAll(/(?<![\w-])bi-([a-z0-9]+(?:-[a-z0-9]+)*)/g)) used.add(m[1]);
    }
  }
};
walk(SRC);

const names = [...used].sort();
const missing = names.filter((n) => !rules.has(n));
const out =
  head.trimEnd() +
  '\n\n/* Dibuat otomatis oleh scripts/icons-subset.js — jangan diubah manual. */\n' +
  names.filter((n) => rules.has(n)).map((n) => rules.get(n)).join('\n') +
  '\n';

const prev = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
if (prev.replace(/\r\n/g, '\n') !== out) fs.writeFileSync(OUT, out);
console.log(`[icons] ${names.length - missing.length} dari ${rules.size} ikon dipakai${prev && prev.replace(/\r\n/g, '\n') !== out ? ' (diperbarui)' : ''}`);
if (missing.length) {
  console.warn(`[icons] PERINGATAN: kelas ini bukan ikon Bootstrap Icons (salah ketik?): ${missing.map((n) => 'bi-' + n).join(', ')}`);
}
