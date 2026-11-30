// =========================================================================
// main.js — entry point. Urutan boot penting.
// =========================================================================
import { $, ambilLS, simpanLS, status, tambah } from './dom.js';
import { S } from './state.js';
import { MODE, cariMode, tampilMode, tampilJudul } from './mode.js';
import { setEkspresi, mulaiWajah, aktif } from './wajah.js';
import { isiSuara, ucapBawaan } from './suara-bawaan.js';
import { ucapkan, bukaKunciSuara, hentikanSuara } from './suara.js';
import { mulaiDengar, hentikanDengar } from './stt.js';
import { ingatan, muatSemua, tampilFakta, ingat, lupakan, DB } from './db.js';
import { tanyaAI } from './openrouter.js';

// ---------- Baca pengaturan dari localStorage ----------
for (const k of ['key','model','nama','laju','kode','panggilan','fishOn','fishId','fishEn','modelFoto','dengarSel']) {
  const v = ambilLS(k);
  if (v && $(k)) $(k).value = v;
}
$('lajuV').textContent = (+$('laju').value).toFixed(1);
if (!$('key').value) $('set').open = true;

if (MODE[ambilLS('mode')]) S.mode = ambilLS('mode');

// ---------- Tampilkan mode & judul ----------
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

// ---------- Muat ingatan & riwayat ----------
muatSemua();

// ---------- Handler tombol utama ----------
$('f').addEventListener('submit', e => {
  e.preventDefault();
  kirimTeks($('teks').value.trim());
});

function kirimTeks(t){
  if (!t) return;
  $('teks').value = '';
  bukaKunciSuara();
  aktif();
  // Cek perintah mode dulu
  const m = cariMode(t);
  if (m) {
    if (S.mode === 'tutor' && !m.slash && m.mode !== 'tutor') {
      status('Sedang di mode Tutor. Ketik /' + m.mode + ' untuk keluar.');
      return;
    }
    S.mode = m.mode;
    simpanLS('mode', S.mode);
    tampilMode();
    tambah('🔄 Mode ' + MODE[S.mode].label, 'n');
    return;
  }
  // Kirim ke AI
  obrolan(t);
}

async function obrolan(t){
  tambah(t, 'u');
  S.sibuk = true;
  setEkspresi('berpikir');
  document.body.classList.add('berpikir');
  status('Sedang berpikir…');
  try {
    const h = await tanyaAI(t);
    tambah(h.jawaban, 'a');
    setEkspresi(h.ekspresi);
    ucapkan(h.jawaban, h.ekspresi);
  } catch(e) {
    tambah('❌ ' + e.message, 'e');
    setEkspresi('bingung');
    status('Ada masalah');
  } finally {
    S.sibuk = false;
    document.body.classList.remove('berpikir');
  }
}

$('mic').addEventListener('click', () => {
  bukaKunciSuara();
  mulaiDengar(kirimTeks);
});

$('bebas').addEventListener('click', () => {
  const aktif = $('bebas').getAttribute('aria-pressed') === 'true';
  $('bebas').setAttribute('aria-pressed', aktif ? 'false' : 'true');
  status(aktif ? 'Mode tangan bebas mati' : 'Mode tangan bebas nyala (belum diimplementasikan penuh)');
});

// Ingatan: tambah via form
$('fTambah').addEventListener('submit', e => {
  e.preventDefault();
  const v = $('faktaBaru').value;
  $('faktaBaru').value = '';
  if (v) ingat(v);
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

// Pengaturan: simpan & tes (dipindah ke pengaturan.js di Batch 5; untuk sekarang minimal)
$('simpan').addEventListener('click', () => {
  for (const k of ['key','model','nama','laju','kode','panggilan','fishOn','fishId','fishEn','modelFoto','dengarSel']) {
    if ($(k)) simpanLS(k, $(k).value.trim());
  }
  if ($('suara')) simpanLS('suara', $('suara').value);
  if ($('suaraEn')) simpanLS('suaraEn', $('suaraEn').value);
  tampilJudul();
  status('Pengaturan disimpan');
  $('set').open = false;
  muatSemua();
});

$('tes').addEventListener('click', () => {
  bukaKunciSuara();
  ucapkan('Halo, saya ' + ($('nama').value || 'asisten Anda') + '. Senang bertemu dengan Anda.', 'senang');
});

$('cekKey').addEventListener('click', async () => {
  try {
    const key = (await import('./openrouter.js')).kunciOR();
    status('Memeriksa API key…');
    const res = await fetch('https://openrouter.ai/api/v1/key', { headers: { 'Authorization': 'Bearer ' + key } });
    const d = await res.json().catch(() => ({}));
    if (res.ok) {
      $('key').value = key;
      simpanLS('key', key);
      status('✅ API key OpenRouter berlaku dan sudah disimpan' + (d.data?.label ? ' (' + d.data.label + ')' : '') + '.');
    } else {
      status('❌ OpenRouter menolak key ini: ' + (d.error?.message || res.status) + '. Buat key baru di openrouter.ai/settings/keys.');
    }
  } catch(e) { status('❌ ' + e.message); }
});

$('laju').addEventListener('input', () => { $('lajuV').textContent = (+$('laju').value).toFixed(1); });

// ---------- Service worker ----------
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW gagal:', e));
}

console.log('[Asisten] Batch 3 aktif — suara, ingatan, otak.');
