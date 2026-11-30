// =========================================================================
// stt.js — pengenalan suara (bawaan browser atau Gemini lewat Edge Function "dengar")
// =========================================================================
import { $ } from './dom.js';
import { S } from './state.js';
import { SUPABASE_URL } from './config.js';
import { hdrSupabase, awan } from './supabase.js';
import { status, tambah } from './dom.js';
import { aktif, setEkspresi } from './wajah.js';
import { ucapkan, hentikanSuara, bukaKunciSuara } from './suara.js';

const SR = window.SpeechRecognition || window.webkitSpeechRecognition;

// Bebaskan mikrofon & mulai mendengar. `onHasil` dipanggil dengan transkrip akhir.
export function mulaiDengar(onHasil){
  bukaKunciSuara();
  aktif();
  hentikanSuara();
  if (S.mendengar) { hentikanDengar(); return; }
  if ($('dengarSel').value === 'gemini' && awan()) mulaiDengarGemini(onHasil);
  else mulaiDengarBawaan(onHasil);
}

export function hentikanDengar(){
  S.mendengar = false;
  try { S.rek?.stop(); } catch(e) {}
  try { S.mediaRek?.getTracks().forEach(t => t.stop()); } catch(e) {}
  $('mic').classList.remove('rec');
  $('mic').setAttribute('aria-pressed', 'false');
}

// ---------- Bawaan browser ----------
function mulaiDengarBawaan(onHasil){
  if (!SR) { status('Browser ini tidak mendukung pengenalan suara.'); return; }
  if (S.rek) { try { S.rek.stop(); } catch(e) {} }
  const rek = new SR();
  S.rek = rek;
  rek.lang = 'id-ID';
  rek.interimResults = false;
  rek.continuous = false;
  rek.maxAlternatives = 1;

  S.mendengar = true;
  setEkspresi('dengar');
  $('mic').classList.add('rec');
  $('mic').setAttribute('aria-pressed', 'true');
  status('Mendengar…');

  let sudahKirim = false;
  rek.onresult = e => {
    const t = e.results[0]?.[0]?.transcript?.trim();
    if (t) { sudahKirim = true; onHasil(t); }
  };
  rek.onerror = e => {
    status('Suara gagal: ' + (e.error || 'error'));
    hentikanDengar();
  };
  rek.onend = () => {
    if (S.mendengar) hentikanDengar();
    if (!sudahKirim) setEkspresi('netral');
  };
  try { rek.start(); } catch(e) { status('Tidak bisa memulai mikrofon: ' + e.message); hentikanDengar(); }
}

// ---------- Gemini lewat Edge Function "dengar" [rekonstruksi] ----------
async function mulaiDengarGemini(onHasil){
  if (!navigator.mediaDevices?.getUserMedia) { status('Mikrofon tidak tersedia.'); return; }
  S.mendengar = true;
  setEkspresi('dengar');
  $('mic').classList.add('rec');
  $('mic').setAttribute('aria-pressed', 'true');
  status('Merekam… (berhenti otomatis setelah jeda)');

  let stream, perekam;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
  catch(e) { status('Mikrofon tidak diizinkan: ' + e.message); hentikanDengar(); return; }

  S.mediaRek = stream;
  const mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
             : MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4'
             : '';
  try { perekam = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); }
  catch(e) { status('Perekam tidak bisa dibuat: ' + e.message); hentikanDengar(); return; }

  const potong = [];
  perekam.ondataavailable = e => { if (e.data.size) potong.push(e.data); };
  perekam.onstop = async () => {
    hentikanDengar();
    const blob = new Blob(potong, { type: perekam.mimeType || 'audio/webm' });
    if (blob.size < 1000) { status('Rekaman terlalu pendek.'); return; }
    status('Mentranskrip…');
    try {
      const buf = await blob.arrayBuffer();
      const b64 = btoa(String.fromCharCode(...new Uint8Array(buf)));
      const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/dengar', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...hdrSupabase(),
          'x-asisten-kode': $('kode').value.trim()
        },
        body: JSON.stringify({ audio: b64, mime: blob.type })
      });
      const d = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(d.error || d.message || ('status ' + res.status));
      const t = (d.teks || d.text || '').trim();
      if (t) onHasil(t);
      else status('Tidak ada kata yang terdeteksi.');
    } catch(e) {
      status('Gemini gagal (' + e.message + '), kembali ke bawaan.');
      tambah('🔈 Transkripsi Gemini gagal: ' + e.message, 'n');
      mulaiDengarBawaan(onHasil);
    }
  };

  // Hentikan otomatis setelah 1,5 detik sunyi, maks 30 detik total.
  let analisAktif = null;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    analisAktif = new AC();
    const src = analisAktif.createMediaStreamSource(stream);
    const a = analisAktif.createAnalyser();
    a.fftSize = 512;
    const data = new Uint8Array(a.fftSize);
    src.connect(a);
    let sunyi = 0, mulai = Date.now();
    const cek = () => {
      if (!S.mendengar) return;
      a.getByteTimeDomainData(data);
      let max = 0;
      for (let i = 0; i < data.length; i++) max = Math.max(max, Math.abs(data[i] - 128));
      if (max < 4) sunyi += 100; else sunyi = 0;
      if ((sunyi > 1500 && Date.now() - mulai > 800) || Date.now() - mulai > 30000) {
        try { perekam.stop(); } catch(e) {}
        return;
      }
      setTimeout(cek, 100);
    };
    cek();
  } catch(e) { /* analyser opsional */ }

  perekam.start();
}
