import { $, panggilOR } from './config.js';
import { state } from './state.js';
import { status, tambah } from './ui.js';

const TOPIK_TUTOR = [
  { label: 'Daily life', prompt: 'Let\'s talk about daily routines at school and at home.' },
  { label: 'Hobbies', prompt: 'Let\'s talk about hobbies, music, games, or sports.' },
  { label: 'School & exams', prompt: 'Let\'s talk about school subjects, homework, or exam preparation.' },
  { label: 'Future plans', prompt: 'Let\'s talk about future plans, dream jobs, or college.' },
  { label: 'Roleplay: cafe/shop', prompt: 'Let\'s do a short roleplay ordering food or buying something in a shop.' }
];

export function mulaiSesiTutor(topik = null) {
  state.sesi = { mulai: Date.now(), topik, kosakata: [], koreksi: [], giliran: 0 };
}

export function catatSesiTutor(uraiObj) {
  if (!state.sesi) mulaiSesiTutor(null);
  state.sesi.giliran++;
  for (const w of uraiObj.kosakata || []) {
    if (!state.sesi.kosakata.some(x => x.toLowerCase() === w.toLowerCase())) state.sesi.kosakata.push(w);
  }
  for (const c of uraiObj.koreksi || []) {
    if (!state.sesi.koreksi.includes(c)) state.sesi.koreksi.push(c);
  }
}

export function renderTutorBar(onPilihTopik, onAkhiriSesi) {
  const bar = $('tutorBar');
  bar.replaceChildren();
  for (const t of TOPIK_TUTOR) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'alt';
    b.textContent = t.label;
    const aktif = state.sesi?.topik === t.label;
    b.setAttribute('aria-pressed', String(aktif));
    b.onclick = () => onPilihTopik(t);
    bar.appendChild(b);
  }
  const akhir = document.createElement('button');
  akhir.type = 'button';
  akhir.className = 'akhir';
  akhir.textContent = 'Selesai & ringkas';
  akhir.onclick = onAkhiriSesi;
  bar.appendChild(akhir);
}

export async function akhiriSesiTutor({ setSibuk, ucapkan }) {
  const s = state.sesi || { mulai: Date.now(), topik: null, kosakata: [], koreksi: [], giliran: 0 };
  const menit = Math.max(1, Math.round((Date.now() - s.mulai) / 60000));
  let ringkasAI = '';

  if (state.riwayatTutor.length > 1) {
    setSibuk(true, 'berpikir', 'Menyusun ringkasan sesi…');
    try {
      const transkrip = state.riwayatTutor.slice(-12).map(m => `${m.role === 'user' ? 'Siswa' : 'Tutor'}: ${m.content}`).join('\n');
      ringkasAI = await panggilOR([
        {
          role: 'system',
          content: 'Buat ringkasan singkat belajar bahasa Inggris siswa SMA dalam bahasa Indonesia (maksimal 3 kalimat pendek, tanpa markdown/emoji): kekuatan siswa, 1 area latihan berikutnya, dan penyemangat.'
        },
        { role: 'user', content: transkrip }
      ], 300);
    } catch (e) {
      ringkasAI = '';
    }
    setSibuk(false);
  }

  const teksSalin = [
    `Ringkasan Sesi Tutor (${s.topik || 'Bebas'}, ~${menit} menit, ${s.giliran} giliran)`,
    s.kosakata.length ? 'Kosakata baru: ' + s.kosakata.join(', ') : 'Kosakata baru: belum dicatat',
    s.koreksi.length ? 'Perbaikan kalimat: ' + s.koreksi.join(' | ') : 'Perbaikan kalimat: belum ada catatan',
    ringkasAI ? 'Catatan tutor: ' + ringkasAI : ''
  ].filter(Boolean).join('\n');

  const box = document.createElement('div');
  box.className = 'msg a ringkas';
  const h4 = document.createElement('h4');
  h4.textContent = `Ringkasan Sesi · ${s.topik || 'Topik bebas'}`;
  const meta = document.createElement('div');
  meta.className = 'small';
  meta.textContent = `Durasi ~${menit} menit · ${s.giliran} giliran jawab`;

  const ul = document.createElement('ul');
  const li1 = document.createElement('li');
  li1.textContent = s.kosakata.length ? 'Kosakata: ' + s.kosakata.join(', ') : 'Kosakata: belum ada yang ditandai';
  const li2 = document.createElement('li');
  li2.textContent = s.koreksi.length ? 'Latihan kalimat: ' + s.koreksi.join(' | ') : 'Latihan kalimat: sudah cukup lancar';
  ul.append(li1, li2);

  if (ringkasAI) {
    const p = document.createElement('div');
    p.textContent = ringkasAI;
    box.append(h4, meta, ul, p);
  } else {
    box.append(h4, meta, ul);
  }

  const aksi = document.createElement('div');
  aksi.className = 'aksi';
  const bSalin = document.createElement('button');
  bSalin.type = 'button';
  bSalin.className = 'alt';
  bSalin.textContent = 'Salin ringkasan';
  bSalin.onclick = async () => {
    try {
      await navigator.clipboard?.writeText(teksSalin);
      status('Ringkasan sesi disalin');
    } catch (e) {
      status('Gagal menyalin otomatis');
    }
  };
  aksi.appendChild(bSalin);
  box.appendChild(aksi);

  $('log').appendChild(box);
  $('log').scrollTop = $('log').scrollHeight;

  state.riwayatTutor = [];
  mulaiSesiTutor(s.topik);
  renderTutorBar(
    t => {
      mulaiSesiTutor(t.label);
      renderTutorBar(
        x => mulaiSesiTutor(x.label),
        () => akhiriSesiTutor({ setSibuk, ucapkan })
      );
      tambah(`Topik dipilih: ${t.label}`, 'n');
    },
    () => akhiriSesiTutor({ setSibuk, ucapkan })
  );
  status('Sesi tutor diringkas');
  await ucapkan('Great job today! Your session summary is ready on screen.', 'senang');
}
