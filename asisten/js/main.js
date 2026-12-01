// =========================================================================
// main.js — entry point. Boot saja; logika ada di modul masing-masing.
// =========================================================================
import { $, status, tambah } from './dom.js';
import { S } from './state.js';
import { MODE, tampilMode, tampilJudul } from './mode.js';
import { setEkspresi, mulaiWajah } from './wajah.js';
import { isiSuara } from './suara-bawaan.js';
import { muatSemua, ingatan, tampilFakta, DB } from './db.js';
import { mulaiHud } from './hud-panel.js';
import { pasangForm } from './form.js';
import { sapa, pasangSapaanKetukan, pasangSapaVisible } from './sapaan.js';
import { isiDariLS, pasangPengaturan } from './pengaturan.js';
import './berita.js';
import './timer.js';
import './draf-kalori.js';
import './foto.js';
import './tutor.js';
import './ar.js';   // AR Jendela (Fase 1) — auto-register hook window.__toggleAR
import './ar-webxr.js';   // WebXR (Fase 2) — auto-register hook window.__mulaiWebXR

// ---------- 1. Isi form dari localStorage ----------
isiDariLS();

// ---------- 2. Mode & judul ----------
if (MODE[localStorage.getItem('asw_mode')]) S.mode = localStorage.getItem('asw_mode');
tampilMode();
tampilJudul();

// ---------- 3. Suara bawaan browser ----------
if ('speechSynthesis' in window) {
  isiSuara();
  speechSynthesis.onvoiceschanged = isiSuara;
}

// ---------- 4. Pasang wajah ----------
mulaiWajah();
setEkspresi('senang');
setTimeout(() => setEkspresi('netral'), 1500);

// ---------- 5. Muat ingatan & HUD ----------
muatSemua();
mulaiHud();

// ---------- 6. Form & interaksi ----------
pasangForm();
pasangPengaturan();
pasangSapaanKetukan();
pasangSapaVisible();

// ---------- 7. Panel ingatan ----------
$('fTambah').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('faktaBaru').value;
  $('faktaBaru').value = '';
  if (v) import('./db.js').then(m => m.ingat(v));
});

$('hapus').addEventListener('click', async () => {
  try {
    await DB.hapusPesan();
    ingatan.riwayat = [];
    $('log').innerHTML = '';
    setEkspresi('netral');
    status('Riwayat obrolan dihapus (ingatan tetap ada)');
  } catch(e) { status('Gagal menghapus: ' + e.message); }
});

$('hapusFakta').addEventListener('click', async () => {
  const b = $('hapusFakta');
  if (b.dataset.yakin !== '1') {
    b.dataset.yakin = '1';
    b.textContent = 'Ketuk lagi untuk yakin';
    setTimeout(() => { b.dataset.yakin = ''; b.textContent = 'Hapus semua ingatan'; }, 3000);
    return;
  }
  for (const f of ingatan.fakta) {
    try { await DB.hapusFakta(f.id); } catch(e) {}
  }
  ingatan.fakta = [];
  tampilFakta();
  status('Semua ingatan dihapus');
  b.dataset.yakin = '';
  b.textContent = 'Hapus semua ingatan';
});

// ---------- 8. Sapaan awal ----------
setTimeout(() => sapa(), 1200);

// ---------- 9. Service worker ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW gagal:', e));
}

console.log('[Asisten] Semua batch aktif — siap dipakai.');
