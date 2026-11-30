// =========================================================================
// tutor.js — mode Tutor: topik, sesi, ringkasan
// =========================================================================
import { $, tambah } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { hentikanSuara, ucapkan } from './suara.js';

export const TOPIK = {
  perkenalan: { en: 'Introducing yourself', kata: ['perkenalan','kenalan','introduce','introducing','introduction','yourself','me'], tanya: "Let's practice introducing yourself. What is your nickname?" },
  hobi:       { en: 'Hobbies', kata: ['hobi','hobby','hobbies','free time'], tanya: "Let's talk about hobbies. What do you like to do in your free time?" },
  sekolah:    { en: 'School', kata: ['sekolah','school','class','kelas'], tanya: "Let's talk about school. What is your favorite subject?" },
  keluarga:   { en: 'Family', kata: ['keluarga','family'], tanya: "Let's talk about family. How many people are in your family?" },
  makanan:    { en: 'Food', kata: ['makanan','makan','food','eat','eating'], tanya: "Let's talk about food. What is your favorite food?" },
  cita:       { en: 'Dreams and jobs', kata: ['cita-cita','cita','dream','dreams','job','jobs','future'], tanya: "Let's talk about the future. What job do you want in the future?" },
  liburan:    { en: 'Holidays', kata: ['liburan','libur','holiday','holidays','vacation'], tanya: "Let's talk about holidays. Where do you like to go on holiday?" },
  rutinitas:  { en: 'Daily routine', kata: ['rutinitas','kegiatan','routine','daily','activities','daily routine'], tanya: "Let's talk about your day. What time do you usually wake up?" }
};

export function sesiBaru(topik = null){
  S.sesi = { topik, mulai: Date.now(), giliran: 0, kosakata: [], koreksi: [] };
}

export function gambarTutorBar(){
  const bar = $('tutorBar');
  if (!bar) return;
  bar.replaceChildren();
  for (const [k, t] of Object.entries(TOPIK)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'alt';
    b.textContent = t.en;
    b.setAttribute('aria-pressed', S.sesi?.topik === k ? 'true' : 'false');
    b.onclick = () => { import('./suara.js').then(m => m.bukaKunciSuara()); mulaiTopik(k); };
    bar.appendChild(b);
  }
  const e = document.createElement('button');
  e.type = 'button';
  e.className = 'akhir';
  e.textContent = 'End session';
  e.onclick = () => { import('./suara.js').then(m => m.bukaKunciSuara()); akhiriSesi(); };
  bar.appendChild(e);
}

export function cariTopik(t){
  t = t.toLowerCase();
  for (const [k, v] of Object.entries(TOPIK)) if (k === t || v.kata.some(w => t.includes(w))) return k;
  return null;
}

export function mulaiTopik(k){
  if (S.mode !== 'tutor') return;
  hentikanSuara();
  sesiBaru(k);
  S.riwayatTutor = [];
  gambarTutorBar();
  tambah('🎓 Topic: ' + TOPIK[k].en, 'n');
  const q = TOPIK[k].tanya;
  S.riwayatTutor.push({ role: 'assistant', content: '[senang] ' + q });
  tambah(q, 'a');
  ucapkan(q, 'senang');
}

export function akhiriSesi(){
  if (S.mode !== 'tutor' || !S.sesi) return;
  hentikanSuara();
  const s = S.sesi;
  const menit = Math.max(1, Math.round((Date.now() - s.mulai) / 60000));
  const box = document.createElement('div');
  box.className = 'msg a ringkas';
  const h = document.createElement('h4');
  h.textContent = '📋 Session summary' + (s.topik ? ' · ' + TOPIK[s.topik].en : '');
  const info = document.createElement('div');
  info.textContent = `${s.giliran} answer${s.giliran === 1 ? '' : 's'} from the student · about ${menit} minute${menit === 1 ? '' : 's'}`;
  box.append(h, info);
  const daftar = (judul, isi) => {
    if (!isi.length) return;
    const b = document.createElement('b');
    b.textContent = judul;
    const ul = document.createElement('ul');
    isi.forEach(x => {
      const li = document.createElement('li');
      li.textContent = x;
      ul.appendChild(li);
    });
    box.append(b, ul);
  };
  daftar('New words', s.kosakata);
  daftar('You can say it better', s.koreksi);
  if (!s.kosakata.length && !s.koreksi.length) {
    const k = document.createElement('div');
    k.className = 'small';
    k.textContent = 'No new words or corrections were noted in this session.';
    box.appendChild(k);
  }
  const teksSalin = [
    h.textContent, info.textContent,
    s.kosakata.length ? 'New words: ' + s.kosakata.join('; ') : '',
    s.koreksi.length ? 'Corrections: ' + s.koreksi.join('; ') : ''
  ].filter(Boolean).join('\n');
  const aksi = document.createElement('div');
  aksi.className = 'row';
  const bc = document.createElement('button');
  bc.type = 'button'; bc.className = 'alt'; bc.textContent = 'Salin ringkasan';
  bc.onclick = () => navigator.clipboard?.writeText(teksSalin)
    .then(() => { bc.textContent = 'Tersalin ✓'; })
    .catch(() => { bc.textContent = 'Gagal menyalin'; });
  aksi.appendChild(bc);
  box.appendChild(aksi);
  const k = document.createElement('div');
  k.className = 'small';
  k.textContent = 'Ringkasan ini tidak disimpan ke mana pun.';
  box.appendChild(k);
  $('log').appendChild(box);
  $('log').scrollTop = $('log').scrollHeight;
  const ucap = s.giliran
    ? `Great job! You answered ${s.giliran} time${s.giliran === 1 ? '' : 's'} today.${s.kosakata.length ? ` You learned ${s.kosakata.length} new word${s.kosakata.length === 1 ? '' : 's'}.` : ''} See you next time!`
    : 'Okay, the session is finished. See you next time!';
  ucapkan(ucap, 'senang');
  sesiBaru(null);
  S.riwayatTutor = [];
  gambarTutorBar();
}

// Hook untuk openrouter.js (nama topik bahasa Inggris)
window.__topikEn = k => TOPIK[k]?.en || '';
window.__sesiBaru = () => sesiBaru(null);
window.__mulaiTopik = mulaiTopik;
window.__akhiriSesi = akhiriSesi;

// Daftarkan ke form.js
export function pasangPerintahTutor(){
  // Perintah teks: "topik hobi", "/topik hobi", "selesai sesi", "end session"
  window.__perintahTutor = t => {
    const s = t.toLowerCase().trim();
    const akh = /^(\/selesai|\/end|end (the )?session|finish (the )?session|stop (the )?session|akhiri sesi|selesai sesi|sesi selesai)[.!\s]*$/i;
    if (akh.test(s) && S.mode === 'tutor') { akhiriSesi(); return true; }
    const m = s.match(/^(?:\/?topi[ck]|let'?s talk about|talk about|ganti topik|topik)\s*:?\s+(.{2,40})$/i);
    if (m && S.mode === 'tutor') {
      const k = cariTopik(m[1]);
      if (k) { mulaiTopik(k); return true; }
    }
    return false;
  };
}

pasangPerintahTutor();
