// =========================================================================
// main.js — entry point. Boot saja; logika ada di modul masing-masing.
// =========================================================================
import { $, ambilLS, simpanLS, status } from './dom.js';
import { S } from './state.js';
import { MODE, tampilMode, tampilJudul } from './mode.js';
import { setEkspresi, mulaiWajah } from './wajah.js';
import { isiSuara, ucapBawaan } from './suara-bawaan.js';
import { ucapkan, bukaKunciSuara, hentikanSuara } from './suara.js';
import { muatSemua, ingatan, tampilFakta, DB } from './db.js';
import { mulaiHud, perbaruiAsupan } from './hud-panel.js';
import { pasangForm } from './form.js';
import { sapa, pasangSapaanKetukan, pasangSapaVisible } from './sapaan.js';
import { tanyaAI } from './openrouter.js';   // dipakai cekKey & tes (dynamic)
import './berita.js';                        // efek samping: window.__konteksBerita
import './timer.js';                         // [Batch 5] efek samping: window.__perintahTimer
import './draf-kalori.js';                   // [Batch 5] efek samping: window.__buatDraf / __perintahDraf
import './foto.js';                          // [Batch 5] efek samping: window.__pilihFoto
import './tutor.js';                         // [Batch 5] efek samping: window.__sesiBaru / __topikEn
import './pengaturan.js';                    // [Batch 5] efek samping: handler #simpan/#cekKey/#temaSel

// ---------- Baca pengaturan dari localStorage ----------
for (const k of ['key','model','nama','laju','kode','panggilan','fishOn','fishId','fishEn','modelFoto','dengarSel','tema']) {
  const v = ambilLS(k);
  if (v && $(k)) $(k).value = v;
}
$('lajuV').textContent = (+$('laju').value).toFixed(1);
if (!$('key').value) $('set').open = true;

if (MODE[ambilLS('mode')]) S.mode = ambilLS('mode');
if (ambilLS('tema') === 'hud') document.body.classList.add('hud');

tampilMode();
tampilJudul();

// ---------- Suara bawaan browser ----------
if ('speechSynthesis' in window) {
  isiSuara();
  speechSynthesis.onvoiceschanged = isiSuara;
}

// ---------- Pasang wajah ----------
mulaiWajah();
setEkspresi('senang');
setTimeout(() => setEkspresi('netral'), 1500);

// ---------- Muat ingatan & HUD ----------
muatSemua();
mulaiHud();

// ---------- Form & interaksi ----------
pasangForm();
pasangSapaanKetukan();
pasangSapaVisible();

// ---------- Handler ingatan (panel Ingatan) ----------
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
  for (const f of ingatan.fakta) { try { await DB.hapusFakta(f.id); } catch(e) {} }
  ingatan.fakta = [];
  tampilFakta();
  status('Semua ingatan dihapus');
  b.dataset.yakin = '';
  b.textContent = 'Hapus semua ingatan';
});

// ---------- Sapaan awal ----------
setTimeout(() => sapa(), 1200);

// ---------- Service worker ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW gagal:', e));
}

console.log('[Asisten] Batch 4 aktif — berita, sapaan, HUD, form.');
