// =========================================================================
// main.js — entry point. Urutan boot penting:
//   1) impor semua modul yang dibutuhkan batch ini
//   2) baca pengaturan dari localStorage
//   3) pasang wajah, mode, event dasar
//   4) daftar service worker
// =========================================================================
import { $, ambilLS, simpanLS, status } from './dom.js';
import { S } from './state.js';
import { MODE, cariMode, tampilMode, tampilJudul } from './mode.js';
import { setEkspresi, mulaiWajah } from './wajah.js';

// ---------- Baca pengaturan dari localStorage ----------
for (const k of ['key','model','nama','laju','kode','panggilan','fishOn','fishId','fishEn','modelFoto','dengarSel']) {
  const v = ambilLS(k);
  if (v && $(k)) $(k).value = v;
}
$('lajuV').textContent = (+$('laju').value).toFixed(1);
if (!$('key').value) $('set').open = true;

// Mode aktif dari LS
if (MODE[ambilLS('mode')]) S.mode = ambilLS('mode');

// ---------- Tampilkan mode & judul ----------
tampilMode();
tampilJudul();

// ---------- Pasang wajah ----------
mulaiWajah();
setEkspresi('senang');
setTimeout(() => setEkspresi('netral'), 1500);

// ---------- Perintah ganti mode via form teks ----------
// (Di Batch 4 ini dipindah ke form.js; untuk sekarang ditangani di sini
//  agar pengujian Batch 2 bisa langsung mencoba "mode tutor".)
$('f').addEventListener('submit', e => {
  e.preventDefault();
  const t = $('teks').value.trim();
  if (!t) return;
  $('teks').value = '';
  const m = cariMode(t);
  if (m) {
    if (S.mode === 'tutor' && !m.slash && m.mode !== 'tutor') {
      status('Sedang di mode Tutor. Ketik /' + m.mode + ' untuk keluar.');
      return;
    }
    S.mode = m.mode;
    simpanLS('mode', S.mode);
    tampilMode();
    status('Mode ' + MODE[S.mode].label);
    return;
  }
  status('Batch 2: obrolan belum aktif. Coba "mode pribadi" / "mode tutor".');
});

// ---------- Daftar service worker ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW gagal:', e));
}

// ---------- Sapa user di console ----------
console.log('[Asisten] Batch 2 aktif — core + wajah.');
