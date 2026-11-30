// =========================================================================
// suara-bawaan.js — TTS bawaan browser (SpeechSynthesis)
// =========================================================================
import { $ } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { setelahBicara } from './suara.js';

// Bersihkan teks agar enak diucapkan.
export function bersihkanUcap(teks){
  let b = teks.replace(/[*_#`>☀️]/g, '');
  if (MODE[S.mode].lang !== 'en') b = b
    .replace(/(\d)\s*[–-]\s*(\d)/g, '$1 sampai $2')
    .replace(/±\s*/g, 'sekitar ')
    .replace(/\bkkal\b/gi, 'kalori')
    .replace(/(\d)\s*g\b/g, '$1 gram');
  return b.trim();
}

// Isi <select> suara dari daftar voice browser.
export function isiSuara(){
  if (!('speechSynthesis' in window)) return;
  S.daftarSuara = speechSynthesis.getVoices();
  const id = S.daftarSuara.filter(v => /^id/i.test(v.lang));
  const pilihan = id.length ? id : S.daftarSuara;
  isiPilihan('suara', pilihan, localStorage.getItem('asw_suara'));
  const en = S.daftarSuara.filter(v => /^en/i.test(v.lang));
  isiPilihan('suaraEn', en.length ? en : S.daftarSuara, localStorage.getItem('asw_suaraEn'));
}

function isiPilihan(id, daftar, tersimpan){
  const sel = $(id);
  if (!sel) return;
  sel.innerHTML = '';
  daftar.forEach(v => {
    const o = document.createElement('option');
    o.value = v.name;
    o.textContent = `${v.name} (${v.lang})`;
    if (v.name === tersimpan) o.selected = true;
    sel.appendChild(o);
  });
}

// Ucapkan dengan suara bawaan. `bersih` sudah dibersihkan.
export function ucapBawaan(bersih){
  if (!('speechSynthesis' in window)) {
    status('Browser ini tidak punya fitur suara');
    setelahBicara();
    return;
  }
  const u = new SpeechSynthesisUtterance(bersih);
  const inggris = MODE[S.mode].lang === 'en';
  const v = S.daftarSuara.find(x => x.name === $(inggris ? 'suaraEn' : 'suara').value);
  if (v) { u.voice = v; u.lang = v.lang; }
  else u.lang = inggris ? 'en-US' : 'id-ID';
  u.rate = +$('laju').value || 1;
  u.onstart = () => { S.bicara = true; status('Berbicara…'); };
  u.onboundary = () => { S.target = 1; };
  u.onend = setelahBicara;
  u.onerror = e => {
    S.bicara = false;
    status('Suara gagal: ' + (e.error || 'tidak diketahui') + '. Coba pilih suara lain di Pengaturan.');
    setelahBicara();
  };
  speechSynthesis.resume();
  speechSynthesis.speak(u);
  // [rekonstruksi] Peringatan bila TTS tertahan (iOS kadang butuh gesture awal).
  setTimeout(() => {
    if (!S.bicara && speechSynthesis.pending) {
      status('Suara tertahan. Ketuk "Tes suara" sekali, lalu coba lagi.');
    }
  }, 3000);
}

// Dipakai suara-bawaan.js untuk lapor status; impor kecil untuk hindari siklus.
import { status as statusFn } from './dom.js';
const status = statusFn;
