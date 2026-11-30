// =========================================================================
// suara-fish.js — TTS Fish Audio lewat Edge Function "suara"
// =========================================================================
import { $ } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { hdrSupabase, awan } from './supabase.js';
import { ucapBawaan } from './suara-bawaan.js';
import { selesaiBicara, bukaKunciSuara } from './suara.js';
import { tambah, status } from './dom.js';

export function fishAktif(){
  return $('fishOn').value === 'on' && awan() && !!SUPABASE_URL;
}

// Pecah teks per kalimat (maks ±200 huruf per potongan) agar kalimat pertama cepat terdengar.
export function pecahKalimat(t){
  const kal = t.split(/(?<=[.!?…])\s+/).flatMap(k => k.length <= 380 ? [k] : k.match(/.{1,380}(\s|$)/g) || [k]);
  const hasil = [];
  for (const k of kal) {
    const akhir = hasil[hasil.length - 1];
    if (akhir && hasil.length > 1 && (akhir + ' ' + k).length <= 200) hasil[hasil.length - 1] = akhir + ' ' + k;
    else hasil.push(k);
  }
  return hasil.filter(x => x.trim());
}

async function ambilSuaraFish(teks){
  const inggris = MODE[S.mode].lang === 'en';
  const id = (inggris ? $('fishEn').value.trim() : '') || $('fishId').value.trim();
  const ctrl = new AbortController();
  const tm = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/suara', {
      method: 'POST',
      signal: ctrl.signal,
      headers: {
        'Content-Type': 'application/json',
        ...hdrSupabase(),
        'x-asisten-kode': $('kode').value.trim()
      },
      body: JSON.stringify({ teks, suara: id || null })
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || d.message || ('status ' + res.status));
    }
    return URL.createObjectURL(await res.blob());
  } catch(e) {
    throw new Error(e.name === 'AbortError' ? 'terlalu lama' : e.message);
  } finally {
    clearTimeout(tm);
  }
}

function putarAudio(url){
  return new Promise(res => {
    S.audioEl.onended = () => res('selesai');
    S.audioEl.onerror = () => res('gagal');
    S.audioEl.src = url;
    if (S.actx && S.actx.state !== 'running') S.actx.resume().catch(() => {});
    S.audioEl.play()
      .then(() => { S.bicara = true; S.fishMain = true; status('Berbicara… (Fish)'); })
      .catch(() => res('gagal'));
  });
}

export async function ucapFish(bersih){
  if (!S.audioEl) bukaKunciSuara();
  const token = ++S.fishToken;
  const potong = pecahKalimat(bersih);
  const ambil = i => {
    const p = ambilSuaraFish(potong[i]);
    p.catch(() => {});
    return p;
  };
  let berikut = ambil(0);
  status('Menyiapkan suara…');
  for (let i = 0; i < potong.length; i++) {
    let url;
    try { url = await berikut; }
    catch(e) {
      if (token !== S.fishToken) return;
      status('Suara Fish gagal (' + e.message + '), memakai suara bawaan');
      if (!window._fishGagalDicatat) {
        window._fishGagalDicatat = true;
        tambah('🔈 Suara Fish gagal: ' + e.message + '. Sementara memakai suara bawaan.', 'n');
      }
      S.fishMain = false;
      ucapBawaan(potong.slice(i).join(' '));
      return;
    }
    if (token !== S.fishToken) { URL.revokeObjectURL(url); return; }
    if (i + 1 < potong.length) berikut = ambil(i + 1);
    const hasil = await putarAudio(url);
    URL.revokeObjectURL(url);
    if (token !== S.fishToken) return;
    if (hasil === 'gagal') {
      status('Audio Fish tidak bisa diputar, memakai suara bawaan. Ketuk layar sekali bila perlu.');
      S.fishMain = false;
      ucapBawaan(potong.slice(i).join(' '));
      return;
    }
  }
  if (token === S.fishToken) selesaiBicara();
}
