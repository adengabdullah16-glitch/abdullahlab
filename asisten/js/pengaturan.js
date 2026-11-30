// =========================================================================
// pengaturan.js — handler tombol pengaturan: simpan, cek API key, tes suara,
//                 tema HUD, isi form dari localStorage.
// =========================================================================
import { $, simpanLS, status } from './dom.js';
import { S } from './state.js';
import { tampilJudul } from './mode.js';
import { kunciOR } from './openrouter.js';
import { ucapkan, bukaKunciSuara } from './suara.js';
import { isiSuara } from './suara-bawaan.js';
import { muatSemua } from './db.js';
import { mulaiHud } from './hud-panel.js';

const KEYS = [
  'key', 'model', 'modelFoto', 'kode', 'panggilan', 'nama', 'laju',
  'fishOn', 'fishId', 'fishEn', 'dengarSel', 'tema'
];

// Isi form dari localStorage saat boot.
export function isiDariLS(){
  for (const k of KEYS) {
    const v = localStorage.getItem('asw_' + k);
    if (v != null && $(k)) $(k).value = v;
  }
  $('lajuV').textContent = (+$('laju').value).toFixed(1);
  if (!$('key').value) $('set').open = true;
  if (localStorage.getItem('asw_tema') === 'hud') {
    document.body.classList.add('hud');
    $('temaSel').value = 'hud';
  } else {
    $('temaSel').value = 'biasa';
  }
}

// Pasang semua handler.
export function pasangPengaturan(){
  // Simpan semua field
  $('simpan').addEventListener('click', () => {
    try {
      // Normalisasi API key sebelum disimpan
      const k = kunciOR();
      $('key').value = k;
    } catch(e) {
      // Boleh disimpan kosong; pesan akan muncul saat dipakai
    }
    for (const k of KEYS) {
      if ($(k)) simpanLS(k, $(k).value.trim());
    }
    if ($('suara')) simpanLS('suara', $('suara').value);
    if ($('suaraEn')) simpanLS('suaraEn', $('suaraEn').value);
    tampilJudul();
    status('Pengaturan disimpan');
    $('set').open = false;
    muatSemua();
    mulaiHud();
  });

  // Cek API key OpenRouter
  $('cekKey').addEventListener('click', async () => {
    try {
      const key = kunciOR();
      status('Memeriksa API key…');
      const res = await fetch('https://openrouter.ai/api/v1/key', {
        headers: { 'Authorization': 'Bearer ' + key }
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        $('key').value = key;
        simpanLS('key', key);
        status('✅ API key OpenRouter berlaku dan sudah disimpan' +
          (d.data?.label ? ' (' + d.data.label + ')' : '') + '.');
      } else {
        status('❌ OpenRouter menolak key ini: ' +
          (d.error?.message || res.status) +
          '. Buat key baru di openrouter.ai/settings/keys.');
      }
    } catch(e) { status('❌ ' + e.message); }
  });

  // Tes suara
  $('tes').addEventListener('click', () => {
    bukaKunciSuara();
    ucapkan('Halo, saya ' + ($('nama').value || 'asisten Anda') +
      '. Senang bertemu dengan Anda.', 'senang');
  });

  // Laju bicara
  $('laju').addEventListener('input', () => {
    $('lajuV').textContent = (+$('laju').value).toFixed(1);
  });

  // Tema HUD
  $('temaSel').addEventListener('change', () => {
    const hud = $('temaSel').value === 'hud';
    document.body.classList.toggle('hud', hud);
    simpanLS('tema', hud ? 'hud' : 'biasa');
    if (hud) mulaiHud();
    status(hud ? 'Tampilan HUD aktif' : 'Tampilan biasa');
  });

  // Voice list (bila voices berubah setelah user memilih)
  if ('speechSynthesis' in window) {
    speechSynthesis.onvoiceschanged = isiSuara;
  }
}
