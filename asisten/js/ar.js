// =========================================================================
// ar.js — AR Jendela (Fase 1): kamera belakang + wajah overlay + orientasi.
// Tanpa library eksternal. Jalan di HP modern (Chrome/Safari/Firefox).
// =========================================================================
import { $, status, tambah } from './dom.js';
import { S } from './state.js';
import { aktif, setEkspresi } from './wajah.js';
import { bukaKunciSuara } from './suara.js';

// =========================================================================
// Util
// =========================================================================
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

function el(tag, style, text){
  const e = document.createElement(tag);
  if (style) Object.assign(e.style, style);
  if (text != null) e.textContent = text;
  return e;
}

function pasangListener(target, tipe, fn, opts){
  target.addEventListener(tipe, fn, opts);
  S.ar.listeners.push({ target, tipe, fn, opts });
}

function bersihkanListener(){
  for (const { target, tipe, fn, opts } of S.ar.listeners){
    try { target.removeEventListener(tipe, fn, opts); } catch(e) {}
  }
  S.ar.listeners = [];
}

// =========================================================================
// Cek dukungan
// =========================================================================
function dukungKamera(){
  return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
}

function dukungOrientasi(){
  return typeof DeviceOrientationEvent !== 'undefined';
}

// iOS 13+ butuh izin eksplisit untuk DeviceOrientation.
async function mintaIzinOrientasi(){
  if (typeof DeviceOrientationEvent !== 'undefined' &&
      typeof DeviceOrientationEvent.requestPermission === 'function'){
    try {
      const hasil = await DeviceOrientationEvent.requestPermission();
      return hasil === 'granted';
    } catch(e) { return false; }
  }
  return true;
}

// =========================================================================
// Clone SVG wajah ke overlay
// =========================================================================
function cloneWajah(){
  const asli = document.querySelector('#inti > svg.wajah');
  if (!asli) return null;
  const c = asli.cloneNode(true);
  c.removeAttribute('aria-label');
  c.setAttribute('aria-hidden', 'true');
  // Beri id unik pada elemen penting agar mudah diakses
  // (cloneNode mempertahankan id, jadi kita rename agar tidak bentrok)
  c.querySelectorAll('[id]').forEach(n => {
    n.setAttribute('data-ar-id', n.id);
    n.removeAttribute('id');
  });
  return c;
}

// Ambil node dalam clone berdasarkan id asli.
function q(node, id){
  return node ? node.querySelector(`[data-ar-id="${id}"]`) : null;
}

// Sinkronkan ekspresi wajah clone dengan state S (dipanggil tiap frame).
function sinkronWajahClone(){
  const c = S.ar.clone;
  if (!c) return;

  // Mulut
  const mulut = q(c, 'mulut');
  if (mulut) mulut.setAttribute('d', $('mulut')?.getAttribute('d') || '');

  // Alis
  const alisL = q(c, 'alisL'), alisR = q(c, 'alisR');
  if (alisL) alisL.setAttribute('d', $('alisL')?.getAttribute('d') || '');
  if (alisR) alisR.setAttribute('d', $('alisR')?.getAttribute('d') || '');

  // Mata (pupil & kilau)
  const pupL = q(c, 'pupL'), pupR = q(c, 'pupR');
  const kilauL = q(c, 'kilauL'), kilauR = q(c, 'kilauR');
  if (pupL && $('pupL')){ pupL.setAttribute('cx', $('pupL').getAttribute('cx')); pupL.setAttribute('cy', $('pupL').getAttribute('cy')); }
  if (pupR && $('pupR')){ pupR.setAttribute('cx', $('pupR').getAttribute('cx')); pupR.setAttribute('cy', $('pupR').getAttribute('cy')); }
  if (kilauL && $('kilauL')){ kilauL.setAttribute('cx', $('kilauL').getAttribute('cx')); kilauL.setAttribute('cy', $('kilauL').getAttribute('cy')); }
  if (kilauR && $('kilauR')){ kilauR.setAttribute('cx', $('kilauR').getAttribute('cx')); kilauR.setAttribute('cy', $('kilauR').getAttribute('cy')); }

  // Transform mata (kedip)
  const mataL = q(c, 'mataL'), mataR = q(c, 'mataR');
  if (mataL && $('mataL')) mataL.setAttribute('transform', $('mataL').getAttribute('transform') || '');
  if (mataR && $('mataR')) mataR.setAttribute('transform', $('mataR').getAttribute('transform') || '');

  // Warna gradien (mode)
  ['w0','w1','w2'].forEach(id => {
    const a = q(c, id);
    const b = $(id);
    if (a && b) a.setAttribute('stop-color', b.getAttribute('stop-color'));
  });

  // Pipi (opacity)
  const pipiL = q(c, 'pipiL'), pipiR = q(c, 'pipiR');
  if (pipiL && $('pipiL')) pipiL.setAttribute('opacity', $('pipiL').getAttribute('opacity'));
  if (pipiR && $('pipiR')) pipiR.setAttribute('opacity', $('pipiR').getAttribute('opacity'));
}

// =========================================================================
// Posisi & transform
// =========================================================================
function terapkanTransform(){
  const c = S.ar.clone;
  if (!c) return;
  const { anchor, zoom, filter } = S.ar;

  // Anchor default: tengah overlay
  const w = window.innerWidth;
  const h = window.innerHeight;
  const baseX = anchor ? anchor.x : w / 2;
  const baseY = anchor ? anchor.y : h / 2;

  // Offset dari orientasi (low-pass)
  const ox = filter.x;
  const oy = filter.y;

  const x = baseX + ox;
  const y = baseY + oy;

  c.style.transform =
    `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${zoom})`;
}

// =========================================================================
// Deteksi cahaya (mode malam otomatis)
// =========================================================================
function mulaiCekCahaya(){
  if (S.ar.timerCahaya) return;

  const canvas = document.createElement('canvas');
  canvas.width = 32;
  canvas.height = 32;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  S.ar.timerCahaya = setInterval(() => {
    if (!S.ar.aktif || !S.ar.video || S.ar.video.readyState < 2) return;
    try {
      ctx.drawImage(S.ar.video, 0, 0, 32, 32);
      const d = ctx.getImageData(0, 0, 32, 32).data;
      let total = 0;
      for (let i = 0; i < d.length; i += 4){
        total += 0.299 * d[i] + 0.587 * d[i+1] + 0.114 * d[i+2];
      }
      const rata = total / (d.length / 4) / 255;
      S.ar.cahaya = rata;
      const malam = rata < 0.18;
      if (malam !== S.ar.malam){
        S.ar.malam = malam;
        document.body.classList.toggle('malam', malam);
        const c = S.ar.clone;
        if (c) c.classList.toggle('malam', malam);
      }
    } catch(e) {
      // Kamera belum siap — abaikan
    }
  }, 2000);
}

function hentikanCekCahaya(){
  if (S.ar.timerCahaya){
    clearInterval(S.ar.timerCahaya);
    S.ar.timerCahaya = null;
  }
}

// =========================================================================
// Orientasi
// =========================================================================
function onOrientasi(e){
  if (!S.ar.aktif) return;
  S.ar.rotasi.alpha = e.alpha || 0;
  S.ar.rotasi.beta  = e.beta  || 0;
  S.ar.rotasi.gamma = e.gamma || 0;
}

// =========================================================================
// Gesture: drag, pinch, double-tap reset
// =========================================================================
function mulaiGesture(){
  const c = S.ar.clone;
  const overlay = S.ar.overlay;
  if (!c || !overlay) return;

  // Tap di overlay (bukan wajah) → tempatkan wajah di titik itu
  const onOverlayPointerDown = e => {
    if (e.target === c) return; // klik pada wajah ditangani drag
    if (e.touches && e.touches.length > 1) return;
    const rect = overlay.getBoundingClientRect();
    S.ar.anchor = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
    S.ar.filter = { x: 0, y: 0 }; // reset filter agar tidak "melompat"
    sembunyikanHint();
    aktif();
  };

  // Drag wajah
  const onWajahPointerDown = e => {
    e.preventDefault();
    S.ar.gesture.mode = 'drag';
    S.ar.gesture.startX = e.clientX;
    S.ar.gesture.startY = e.clientY;
    const rect = overlay.getBoundingClientRect();
    S.ar.gesture.startAnchorX = S.ar.anchor ? S.ar.anchor.x : rect.width / 2;
    S.ar.gesture.startAnchorY = S.ar.anchor ? S.ar.anchor.y : rect.height / 2;
    sembunyikanHint();
    aktif();
  };

  const onPointerMove = e => {
    if (S.ar.gesture.mode === 'drag'){
      const rect = overlay.getBoundingClientRect();
      const dx = e.clientX - S.ar.gesture.startX;
      const dy = e.clientY - S.ar.gesture.startY;
      S.ar.anchor = {
        x: clamp(S.ar.gesture.startAnchorX + dx, 0, rect.width),
        y: clamp(S.ar.gesture.startAnchorY + dy, 0, rect.height)
      };
    }
  };

  const onPointerUp = () => {
    S.ar.gesture.mode = null;
  };

  // Pinch (2 jari)
  let jarakAwal = 0;
  const onTouchStart = e => {
    if (e.touches.length === 2){
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      jarakAwal = Math.hypot(dx, dy);
      S.ar.gesture.startZoom = S.ar.zoom;
    }
  };
  const onTouchMove = e => {
    if (e.touches.length === 2 && jarakAwal > 0){
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const jarak = Math.hypot(dx, dy);
      S.ar.zoom = clamp(S.ar.gesture.startZoom * (jarak / jarakAwal), 0.4, 3);
    }
  };
  const onTouchEnd = () => { jarakAwal = 0; };

  // Double-tap reset
  const onDblClick = () => {
    S.ar.anchor = null;
    S.ar.zoom = 1;
    S.ar.filter = { x: 0, y: 0 };
    tampilkanHint();
  };

  pasangListener(c, 'pointerdown', onWajahPointerDown);
  pasangListener(overlay, 'pointerdown', onOverlayPointerDown);
  pasangListener(window, 'pointermove', onPointerMove);
  pasangListener(window, 'pointerup', onPointerUp);
  pasangListener(overlay, 'touchstart', onTouchStart, { passive: true });
  pasangListener(overlay, 'touchmove', onTouchMove, { passive: false });
  pasangListener(overlay, 'touchend', onTouchEnd, { passive: true });
  pasangListener(c, 'dblclick', onDblClick);
}

// =========================================================================
// Hint
// =========================================================================
function tampilkanHint(){
  const h = S.ar.hint;
  if (!h) return;
  h.hidden = false;
  h.style.animation = 'none';
  // Restart animasi
  void h.offsetWidth;
  h.style.animation = '';
  clearTimeout(S.ar._hintTimer);
  S.ar._hintTimer = setTimeout(() => { h.hidden = true; }, 8000);
}

function sembunyikanHint(){
  const h = S.ar.hint;
  if (h) h.hidden = true;
  clearTimeout(S.ar._hintTimer);
}

// =========================================================================
// Loop render
// =========================================================================
function loop(){
  if (!S.ar.aktif) return;

  // Hitung offset dari orientasi terhadap titik nol
  const { rotasi, nol } = S.ar;
  let dAlpha = ((rotasi.alpha - nol.alpha + 540) % 360) - 180; // -180..180
  let dBeta  = rotasi.beta  - nol.beta;
  let dGamma = rotasi.gamma - nol.gamma;

  // Petakan ke offset piksel (sensitivitas)
  const sensX = 6;   // px per derajat
  const sensY = 6;
  let targetX = -dGamma * sensX;   // miring kiri/kanan
  let targetY =  dBeta  * sensY;   // miring depan/belakang
  // Alpha (kompas) → geser horizontal halus
  targetX += -dAlpha * 0.6;

  // Clamp agar wajah tidak hilang dari layar
  targetX = clamp(targetX, -window.innerWidth * 0.4, window.innerWidth * 0.4);
  targetY = clamp(targetY, -window.innerHeight * 0.4, window.innerHeight * 0.4);

  // Low-pass filter
  S.ar.filter.x += (targetX - S.ar.filter.x) * 0.15;
  S.ar.filter.y += (targetY - S.ar.filter.y) * 0.15;

  // Sinkronkan wajah clone + terapkan posisi
  sinkronWajahClone();
  terapkanTransform();

  S.ar.raf = requestAnimationFrame(loop);
}

// =========================================================================
// API publik: aktifkan / matikan
// =========================================================================
export async function aktifkanAR(){
  if (S.ar.aktif) return;

  if (!dukungKamera()){
    tambah('❌ Perangkat ini tidak mendukung kamera.', 'e');
    status('AR tidak tersedia');
    return;
  }

  // Minta izin orientasi (iOS)
  const izin = await mintaIzinOrientasi();
  if (!izin){
    tambah('ℹ️ Izin orientasi ditolak — wajah akan statis di tengah.', 'n');
  }

  // Elemen
  const video = $('arKamera');
  const overlay = $('arOverlay');
  const hint = $('arHint');
  const indikator = $('arIndikator');
  if (!video || !overlay){
    tambah('❌ Elemen AR tidak ditemukan di halaman.', 'e');
    return;
  }

  status('Menyiapkan kamera…');

  // Minta kamera belakang
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width:  { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    });
  } catch(e){
    console.warn('AR kamera gagal:', e);
    tambah('❌ Kamera tidak bisa dibuka: ' + (e.message || e.name) + '. Periksa izin kamera.', 'e');
    status('Kamera ditolak');
    return;
  }

  // Pasang ke video
  video.srcObject = stream;
  try { await video.play(); } catch(e){}

  // Clone wajah
  const clone = cloneWajah();
  if (!clone){
    tambah('❌ Wajah asli tidak ditemukan.', 'e');
    stream.getTracks().forEach(t => t.stop());
    return;
  }
  overlay.replaceChildren(clone);

  // Simpan state
  S.ar.aktif = true;
  S.ar.stream = stream;
  S.ar.video = video;
  S.ar.overlay = overlay;
  S.ar.clone = clone;
  S.ar.hint = hint;
  S.ar.indikator = indikator;
  S.ar.anchor = null;
  S.ar.zoom = 1;
  S.ar.filter = { x: 0, y: 0 };
  S.ar.cahaya = 1;
  S.ar.malam = false;
  S.ar.nol = { ...S.ar.rotasi };

  // Body class
  document.body.classList.add('ar');
  document.body.classList.remove('malam');

  // Indikator & hint
  if (indikator) indikator.hidden = false;
  tampilkanHint();

  // Ekspresi sambutan
  setEkspresi('senang');
  setTimeout(() => { if (S.ar.aktif) setEkspresi('netral'); }, 1500);

  // Listener orientasi
  if (dukungOrientasi()){
    pasangListener(window, 'deviceorientation', onOrientasi, { passive: true });
  } else {
    tambah('ℹ️ Gyroscope tidak tersedia — wajah statis di tengah.', 'n');
  }

  // Cek cahaya
  mulaiCekCahaya();

  // Gesture
  mulaiGesture();

  // Audio unlock (gesture user)
  bukaKunciSuara();

  // Loop
  loop();

  // Update tombol
  const btn = $('ar');
  if (btn) btn.setAttribute('aria-pressed', 'true');

  status('AR aktif · ketuk ruang untuk menempatkan wajah');
  tambah('🥽 Mode AR aktif. Putar HP atau ketuk untuk menempatkan wajah.', 'n');
}

export function matikanAR(){
  if (!S.ar.aktif) return;

  // Stop loop
  if (S.ar.raf){ cancelAnimationFrame(S.ar.raf); S.ar.raf = null; }

  // Stop kamera
  if (S.ar.stream){
    S.ar.stream.getTracks().forEach(t => { try { t.stop(); } catch(e) {} });
    S.ar.stream = null;
  }
  if (S.ar.video){ S.ar.video.srcObject = null; }

  // Bersihkan overlay
  if (S.ar.overlay) S.ar.overlay.replaceChildren();

  // Bersihkan listener
  bersihkanListener();

  // Stop cek cahaya
  hentikanCekCahaya();

  // Body class
  document.body.classList.remove('ar', 'malam');

  // Sembunyikan elemen
  if (S.ar.hint) S.ar.hint.hidden = true;
  if (S.ar.indikator) S.ar.indikator.hidden = true;
  clearTimeout(S.ar._hintTimer);

  // Update tombol
  const btn = $('ar');
  if (btn) btn.setAttribute('aria-pressed', 'false');

  // Reset state
  S.ar.aktif = false;
  S.ar.video = null;
  S.ar.overlay = null;
  S.ar.clone = null;
  S.ar.hint = null;
  S.ar.indikator = null;
  S.ar.anchor = null;
  S.ar.zoom = 1;
  S.ar.filter = { x: 0, y: 0 };
  S.ar.malam = false;
  S.ar.gesture.mode = null;

  status('AR dimatikan');
  tambah('🥽 Mode AR dimatikan.', 'n');
}

export function toggleAR(){
  if (S.ar.aktif) matikanAR();
  else aktifkanAR();
}

// =========================================================================
// Hook global agar form.js bisa memanggil tanpa circular import
// =========================================================================
window.__toggleAR = toggleAR;
window.__aktifkanAR = aktifkanAR;
window.__matikanAR = matikanAR;

// =========================================================================
// Handle pause saat tab hidden (hemat baterai)
// =========================================================================
document.addEventListener('visibilitychange', () => {
  if (!S.ar.aktif) return;
  if (document.visibilityState === 'hidden'){
    if (S.ar.video) { try { S.ar.video.pause(); } catch(e) {} }
  } else {
    if (S.ar.video) { try { S.ar.video.play(); } catch(e) {} }
  }
});

console.log('[AR] modul siap (Fase 1: AR Jendela).');
