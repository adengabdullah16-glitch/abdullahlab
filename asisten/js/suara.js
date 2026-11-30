// =========================================================================
// suara.js — orkestrasi TTS: Fish vs bawaan, unlock audio iOS, WAV senyap,
//            analyser untuk gerak mulut, bip timer, dan helper bersama.
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { setEkspresi } from './wajah.js';
import { bersihkanUcap, ucapBawaan } from './suara-bawaan.js';
import { fishAktif, ucapFish } from './suara-fish.js';

// WAV sunyi 0,05 detik untuk "membuka kunci" pemutar audio di iOS.
function wavSenyap(){
  const n = 1200, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
  const t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  t(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); t(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 24000, true); v.setUint32(28, 48000, true);
  v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  t(36, 'data'); v.setUint32(40, n * 2, true);
  let b = '';
  new Uint8Array(buf).forEach(x => b += String.fromCharCode(x));
  return 'data:audio/wav;base64,' + btoa(b);
}

export function bukaKunciSuara(){
  if (!S.audioEl) {
    S.audioEl = new Audio();
    S.audioEl.preload = 'auto';
    S.audioEl.setAttribute('playsinline', '');
  }
  if (!S.kunciTerbuka) {
    if ('speechSynthesis' in window) {
      const u = new SpeechSynthesisUtterance(' ');
      u.volume = 0;
      speechSynthesis.speak(u);
    }
    try { S.audioEl.src = wavSenyap(); S.audioEl.play().catch(() => {}); } catch(e) {}
    S.kunciTerbuka = true;
  }
  // Analyser untuk gerak mulut (hanya dipasang bila AudioContext benar-benar berjalan).
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!S.actx && AC) { try { S.actx = new AC(); } catch(e) { S.actx = null; } }
  if (S.actx && S.actx.state !== 'running') S.actx.resume().catch(() => {});
  if (S.actx && !S.analis) {
    const pasang = () => {
      if (S.analis || S.actx.state !== 'running') return;
      try {
        const src = S.actx.createMediaElementSource(S.audioEl);
        S.analis = S.actx.createAnalyser();
        S.analis.fftSize = 512;
        S.dataAmp = new Uint8Array(S.analis.fftSize);
        src.connect(S.analis);
        S.analis.connect(S.actx.destination);
      } catch(e) { S.analis = null; }
    };
    if (S.actx.state === 'running') pasang();
    else S.actx.resume().then(pasang).catch(() => {});
  }
}

export function hentikanSuara(){
  S.fishToken++;
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  if (S.audioEl) { S.audioEl.onended = S.audioEl.onerror = null; try { S.audioEl.pause(); } catch(e) {} }
  S.fishMain = false;
  S.bicara = false;
}

export function ucapkan(teks, ekspresi){
  setEkspresi(ekspresi);
  const sedang = S.bicara || S.fishMain ||
    ('speechSynthesis' in window && (speechSynthesis.speaking || speechSynthesis.pending));
  if (sedang) hentikanSuara();
  setTimeout(() => mulaiUcap(teks), sedang ? 250 : 0);
}

function mulaiUcap(teks){
  const bersih = bersihkanUcap(teks);
  if (!bersih) { setelahBicara(); return; }
  if (fishAktif()) ucapFish(bersih);
  else ucapBawaan(bersih);
}

export function selesaiBicara(){
  S.bicara = false;
  S.fishMain = false;
  status('Siap');
  setTimeout(() => { if (!S.bicara && !S.mendengar) setEkspresi('netral'); }, 1500);
  setelahBicara();
}

// Hook yang bisa ditimpa modul lain (mis. form.js) untuk lanjut setelah TTS selesai.
export function setelahBicara(){ if (typeof window.__setelahBicara === 'function') window.__setelahBicara(); }

// Bunyi bip untuk timer (3 kali 880 Hz).
export function bip(){
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!S.actx && AC) { try { S.actx = new AC(); } catch(e) {} }
  if (!S.actx) return;
  if (S.actx.state !== 'running') S.actx.resume().catch(() => {});
  const t0 = S.actx.currentTime;
  for (let k = 0; k < 3; k++) {
    const o = S.actx.createOscillator(), g = S.actx.createGain();
    o.type = 'sine';
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, t0 + k * 0.22);
    g.gain.exponentialRampToValueAtTime(0.35, t0 + k * 0.22 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + k * 0.22 + 0.16);
    o.connect(g); g.connect(S.actx.destination);
    o.start(t0 + k * 0.22); o.stop(t0 + k * 0.22 + 0.18);
  }
  try { navigator.vibrate?.([250, 120, 250]); } catch(e) {}
}
