// =========================================================================
// form.js — semua handler form & tombol: kirim teks, mic, bebas, foto
//            + deteksi perintah (mode/timer/ingat/sapa/draf/AR)
// =========================================================================
import { $, status, tambah, simpanLS } from './dom.js';
import { S } from './state.js';
import { MODE, cariMode, tampilMode } from './mode.js';
import { aktif, setEkspresi } from './wajah.js';
import { ucapkan, bukaKunciSuara, hentikanSuara } from './suara.js';
import { mulaiDengar, hentikanDengar } from './stt.js';
import { tanyaAI } from './openrouter.js';
import { ingatan, ingat, lupakan } from './db.js';
import { sapa, KATA_SAPA } from './sapaan.js';
import { perintahPapan } from './papan.js';

// [rekonstruksi] Timer & draf dipasang di Batch 5. Untuk sekarang hanya
// deteksi perintah yang tidak tergantung modul tersebut.
const perintahTimer = t => typeof window.__perintahTimer === 'function' ? window.__perintahTimer(t) : null;
const perintahDraf = t => typeof window.__perintahDraf === 'function' ? window.__perintahDraf(t) : null;

// Regex perintah ingat/lupakan langsung (bukan tag AI).
const KATA_INGAT = /^(?:tolong\s+)?ingat(?:lah)?\s+(?:bahwa\s+)?(.+)$/i;
const KATA_LUPA = /^(?:tolong\s+)?lupakan\s+(.+)$/i;

// Perintah AR via teks/suara.
const KATA_AR = /^(?:tolong\s+)?(?:aktifkan|nyalakan|masuk|buka|mulai|start)\s+(?:mode\s+)?ar[.!\s]*$/i;
const KATA_AR_MATI = /^(?:tolong\s+)?(?:matikan|tutup|keluar|stop|selesai|akhiri)\s+(?:mode\s+)?ar[.!\s]*$/i;

// Kirim teks (dari form, mic, atau program).
export async function kirimTeks(t){
  t = String(t || '').trim();
  if (!t) return;
  $('teks').value = '';
  bukaKunciSuara();
  aktif();

  // 0. Bila draf kalori aktif, prioritaskan simpan/batal/koreksi.
  if (S.draf) {
    if (window.__drafUcap && window.__drafUcap(t)) return;
  }

  // 0b. Perintah AR
  if (KATA_AR.test(t)) {
    if (typeof window.__aktifkanAR === 'function') window.__aktifkanAR();
    return;
  }
  if (KATA_AR_MATI.test(t)) {
    if (typeof window.__matikanAR === 'function') window.__matikanAR();
    return;
  }

  // 1. Perintah timer
  const tmr = perintahTimer(t);
  if (tmr) return;

  // 2. Perintah draf (simpan/batal)
  const drf = perintahDraf(t);
  if (drf) return;
// 2b. Perintah papan tulis
  if (perintahPapan(t)) return;
  // 3. Ganti mode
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

  // 4. Perintah sapaan manual
  if (KATA_SAPA.test(t)) { sapa(true); return; }

  // 5. Perintah ingat/lupakan manual
  const mi = t.match(KATA_INGAT);
  if (mi) { await ingat(mi[1]); return; }
  const ml = t.match(KATA_LUPA);
  if (ml) { await lupakan(ml[1]); return; }

  // 6. Kirim ke AI
  await obrolan(t);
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
    if (h.catat) { window.__buatDraf?.(t, 'chat'); }
  } catch(e) {
    tambah('❌ ' + e.message, 'e');
    setEkspresi('bingung');
    status('Ada masalah');
  } finally {
    S.sibuk = false;
    document.body.classList.remove('berpikir');
  }
}

// Pasang semua handler form & tombol.
export function pasangForm(){
  $('f').addEventListener('submit', e => {
    e.preventDefault();
    kirimTeks($('teks').value);
  });

  $('mic').addEventListener('click', () => {
    bukaKunciSuara();
    mulaiDengar(kirimTeks);
  });

  $('bebas').addEventListener('click', () => {
    const nyala = $('bebas').getAttribute('aria-pressed') === 'true';
    $('bebas').setAttribute('aria-pressed', nyala ? 'false' : 'true');
    status(nyala ? 'Mode tangan bebas mati' : 'Mode tangan bebas nyala (belum diimplementasikan penuh)');
  });

  // Foto: dibuka di Batch 5
  $('foto').addEventListener('click', () => {
    if (window.__pilihFoto) window.__pilihFoto();
    else status('Fitur foto aktif setelah Batch 5.');
  });

  // AR: toggle mode AR Jendela
  const arBtn = $('ar');
  if (arBtn) {
    arBtn.addEventListener('click', () => {
      if (typeof window.__toggleAR === 'function') window.__toggleAR();
      else status('Modul AR belum siap.');
    });
  }
  // WebXR (Fase 2: AR 3D)
  const btn3d = $('ar3d');
  if (btn3d) {
    btn3d.addEventListener('click', () => {
      if (typeof window.__mulaiWebXR === 'function') window.__mulaiWebXR();
      else status('Modul WebXR belum siap.');
    });
  }
}
