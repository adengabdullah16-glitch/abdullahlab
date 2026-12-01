// =========================================================================
// ar.js — AR Jendela (Fase 1): kamera belakang + wajah overlay + orientasi.
// Diperbaiki: Tap to place, Drag & Drop, Kalibrasi Giroskop, Z-index aman.
// =========================================================================
import { $, status, tambah } from './dom.js';
import { S } from './state.js';
import { aktif, setEkspresi } from './wajah.js';
import { bukaKunciSuara } from './suara.js';

// =========================================================================
// Util
// =========================================================================
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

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
  // Rename ID agar tidak bentrok dengan yang asli
  c.querySelectorAll('[id]').forEach(n => {
    n.setAttribute('data-ar-id', n.id);
    n.removeAttribute('id');
  });
  return c;
}

function q(node, id){
  return node ? node.querySelector(`[data-ar-id="${id}"]`) : null;
}

// Sinkronkan ekspresi wajah clone dengan state S
function sinkronWajahClone(){
  const c = S.ar.clone;
  if (!c) return;

  const mulut = q(c, 'mulut');
  const mulutAsli = $('mulut');
  if (mulut && mulutAsli) mulut.setAttribute('d', mulutAsli.getAttribute('d'));

  const alisL = q(c, 'alisL'), alisR = q(c, 'alisR');
  if (alisL && $('alisL')) alisL.setAttribute('d', $('alisL').getAttribute('d'));
  if (alisR && $('alisR')) alisR.setAttribute('d', $('alisR').getAttribute('d'));

  const pupL = q(c, 'pupL'), pupR = q(c, 'pupR');
  const kilauL = q(c, 'kilauL'), kilauR = q(c, 'kilauR');
  if (pupL && $('pupL')){ pupL.setAttribute('cx', $('pupL').getAttribute('cx')); pupL.setAttribute('cy', $('pupL').getAttribute('cy')); }
  if (pupR && $('pupR')){ pupR.setAttribute('cx', $('pupR').getAttribute('cx')); pupR.setAttribute('cy', $('pupR').getAttribute('cy')); }
  if (kilauL && $('kilauL')){ kilauL.setAttribute('cx', $('kilauL').getAttribute('cx')); kilauL.setAttribute('cy', $('kilauL').getAttribute('cy')); }
  if (kilauR && $('kilauR')){ kilauR.setAttribute('cx', $('kilauR').getAttribute('cx')); kilauR.setAttribute('cy', $('kilauR').getAttribute('cy')); }

  const mataL = q(c, 'mataL'), mataR = q(c, 'mataR');
  if (mataL && $('mataL')) mataL.setAttribute('transform', $('mataL').getAttribute('transform') || '');
  if (mataR && $('mataR')) mataR.setAttribute('transform', $('mataR').getAttribute('transform') || '');

  ['w0','w1','w2'].forEach(id => {
    const a = q(c, id);
    const b = $(id);
    if (a && b) a.setAttribute('stop-color', b.getAttribute('stop-color'));
  });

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

  const w = window.innerWidth;
  const h = window.innerHeight;
  const baseX = anchor ? anchor.x : w / 2;
  const baseY = anchor ? anchor.y : h / 2;

  const x = baseX + filter.x;
  const y = baseY + filter.y;

  c.style.transform = `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${zoom})`;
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
    } catch(e) {}
  }, 2000);
}

function hentikanCekCahaya(){
  if (S.ar.timerCahaya){
    clearInterval(S.ar.timerCahaya);
    S.ar.timerCahaya = null;
  }
}

// =========================================================================
// Orientasi (Giroskop)
// =========================================================================
function onOrientasi(e){
  if (!S.ar.aktif) return;
  S.ar.rotasi.alpha = e.alpha || 0;
  S.ar.rotasi.beta  = e.beta  || 0;
  S.ar.rotasi.gamma = e.gamma || 0;

  // Kalibrasi otomatis saat event pertama masuk (hanya sekali)
  if (!S.ar.nolSiap && (e.alpha !== null || e.beta !== null || e.gamma !== null)) {
    S.ar.nol = { ...S.ar.rotasi };
    S.ar.nolSiap = true;
  }
}

// =========================================================================
// Gesture: Tap to Place & Drag to Move
// =========================================================================
function mulaiGesture(){
  const c = S.ar.clone;
  const overlay = S.ar.overlay;
  if (!c || !overlay) return;

  let isDragging = false;
  let startX = 0, startY = 0;
  let startAnchorX = 0, startAnchorY = 0;
  let lastTap = 0;

  // 1. TAP TO PLACE (Klik di area kosong overlay)
  const onOverlayPointerDown = e => {
    // Jika yang diklik adalah wajah, biarkan handler wajah yang bekerja
    if (e.target === c) return;
    
    // Cegah jika multi-touch (pinch)
    if (e.touches && e.touches.length > 1) return;

    // Double tap untuk reset ke tengah
    const now = Date.now();
    if (now - lastTap < 300) {
      S.ar.anchor = null;
      S.ar.zoom = 1;
      S.ar.filter = { x: 0, y: 0 };
      S.ar.nol = { ...S.ar.rotasi }; // Kalibrasi ulang
      S.ar.nolSiap = true;
      tampilkanHint();
      return;
    }
    lastTap = now;

    // Teleport wajah ke titik tap
    const rect = overlay.getBoundingClientRect();
    S.ar.anchor = {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top
    };
    S.ar.filter = { x: 0, y: 0 }; 
    sembunyikanHint();
    aktif();
  };

  // 2. DRAG TO MOVE (Geser wajah)
  const onWajahPointerDown = e => {
    e.preventDefault();
    e.stopPropagation(); // Jangan trigger tap overlay
    isDragging = true;
    startX = e.clientX;
    startY = e.clientY;
    const rect = overlay.getBoundingClientRect();
    
    // Simpan posisi awal (jika null, artinya dari tengah)
    startAnchorX = S.ar.anchor ? S.ar.anchor.x : rect.width / 2;
    startAnchorY = S.ar.anchor ? S.ar.anchor.y : rect.height / 2;
    
    sembunyikanHint();
    aktif();
  };

  const onPointerMove = e => {
    if (!isDragging) return;
    const rect = overlay.getBoundingClientRect();
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    
    // Update anchor berdasarkan pergeseran
    S.ar.anchor = {
      x: clamp(startAnchorX + dx, 0, rect.width),
      y: clamp(startAnchorY + dy, 0, rect.height)
    };
  };

  const onPointerUp = () => {
    isDragging = false;
  };

  // 3. PINCH TO ZOOM
  let jarakAwal = 0;
  let startZoom = 1;
  const onTouchStart = e => {
    if (e.touches.length === 2){
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      jarakAwal = Math.hypot(dx, dy);
      startZoom = S.ar.zoom;
    }
  };
  const onTouchMove = e => {
    if (e.touches.length === 2 && jarakAwal > 0){
      e.preventDefault();
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const jarak = Math.hypot(dx, dy);
      S.ar.zoom = clamp(startZoom * (jarak / jarakAwal), 0.4, 3);
    }
  };
  const onTouchEnd = () => { jarakAwal = 0; };

  pasangListener(c, 'pointerdown', onWajahPointerDown);
  pasangListener(overlay, 'pointerdown', onOverlayPointerDown);
  pasangListener(window, 'pointermove', onPointerMove);
  pasangListener(window, 'pointerup', onPointerUp);
  pasangListener(window, 'pointercancel', onPointerUp);
  pasangListener(overlay, 'touchstart', onTouchStart, { passive: true });
  pasangListener(overlay, 'touchmove', onTouchMove, { passive: false });
  pasangListener(overlay, 'touchend', onTouchEnd, { passive: true });
}

// =========================================================================
// Hint
// =========================================================================
function tampilkanHint(){
  const h = S.ar.hint;
  if (!h) return;
  h.hidden = false;
  h.style.animation = 'none';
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

  // Hitung offset orientasi
  const { rotasi, nol } = S.ar;
  let targetX = 0;
  let targetY = 0;

  // Hanya hitung orientasi jika kalibrasi sudah siap
  if (S.ar.nolSiap) {
    let dAlpha = ((rotasi.alpha - nol.alpha + 540) % 360) - 180;
    let dBeta  = rotasi.beta  - nol.beta;
    let dGamma = rotasi.gamma - nol.gamma;

    const sensX = 6;
    const sensY = 6;
    targetX = -dGamma * sensX + (-dAlpha * 0.6);
    targetY =  dBeta  * sensY;

    targetX = clamp(targetX, -window.innerWidth * 0.4, window.innerWidth * 0.4);
    targetY = clamp(targetY, -window.innerHeight * 0.4, window.innerHeight * 0.4);
  }

  // Low-pass filter
  S.ar.filter.x += (targetX - S.ar.filter.x) * 0.15;
  S.ar.filter.y += (targetY - S.ar.filter.y) * 0.15;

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

  const izin = await mintaIzinOrientasi();
  if (!izin){
    tambah('ℹ️ Izin orientasi ditolak — wajah akan statis di tengah.', 'n');
  }

  const video = $('arKamera');
  const overlay = $('arOverlay');
  const hint = $('arHint');
  const indikator = $('arIndikator');
  if (!video || !overlay){
    tambah('❌ Elemen AR tidak ditemukan di halaman.', 'e');
    return;
  }

  status('Menyiapkan kamera…');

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

  video.srcObject = stream;
  try { await video.play(); } catch(e){}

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
  S.ar.nolSiap = false; // Akan true saat event orientasi pertama masuk

  document.body.classList.add('ar');
  document.body.classList.remove('malam');

  if (indikator) indikator.hidden = false;
  tampilkanHint();

  setEkspresi('senang');
  setTimeout(() => { if (S.ar.aktif) setEkspresi('netral'); }, 1500);

  if (dukungOrientasi()){
    pasangListener(window, 'deviceorientation', onOrientasi, { passive: true });
  } else {
    tambah('ℹ️ Gyroscope tidak tersedia — wajah statis di tengah.', 'n');
  }

  mulaiCekCahaya();
  mulaiGesture();
  bukaKunciSuara();
  loop();

  const btn = $('ar');
  if (btn) btn.setAttribute('aria-pressed', 'true');

  status('AR aktif · tap atau geser wajah');
  tambah('🥽 Mode AR aktif. Tap layar untuk menaruh wajah, atau geser wajahnya.', 'n');
}

export function matikanAR(){
  if (!S.ar.aktif) return;

  if (S.ar.raf){ cancelAnimationFrame(S.ar.raf); S.ar.raf = null; }

  if (S.ar.stream){
    S.ar.stream.getTracks().forEach(t => { try { t.stop(); } catch(e) {} });
    S.ar.stream = null;
  }
  if (S.ar.video){ S.ar.video.srcObject = null; }

  if (S.ar.overlay) S.ar.overlay.replaceChildren();

  bersihkanListener();
  hentikanCekCahaya();

  document.body.classList.remove('ar', 'malam');

  if (S.ar.hint) S.ar.hint.hidden = true;
  if (S.ar.indikator) S.ar.indikator.hidden = true;
  clearTimeout(S.ar._hintTimer);

  const btn = $('ar');
  if (btn) btn.setAttribute('aria-pressed', 'false');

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
  S.ar.nolSiap = false;

  status('AR dimatikan');
  tambah('🥽 Mode AR dimatikan.', 'n');
}

export function toggleAR(){
  if (S.ar.aktif) matikanAR();
  else aktifkanAR();
}

// =========================================================================
// Hook global & Event Listener
// =========================================================================
window.__toggleAR = toggleAR;
window.__aktifkanAR = aktifkanAR;
window.__matikanAR = matikanAR;

document.addEventListener('visibilitychange', () => {
  if (!S.ar.aktif) return;
  if (document.visibilityState === 'hidden'){
    if (S.ar.video) { try { S.ar.video.pause(); } catch(e) {} }
  } else {
    if (S.ar.video) { try { S.ar.video.play(); } catch(e) {} }
  }
});

// Tombol darurat: Tekan tombol 'Escape' untuk keluar dari AR
window.addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.ar.aktif) {
    matikanAR();
  }
});

console.log('[AR] modul siap (Tap to Place & Drag).');
