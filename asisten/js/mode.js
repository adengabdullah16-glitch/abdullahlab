// =========================================================================
// mode.js — definisi mode kepribadian (Pribadi / Santai / Tutor)
//            + perintah ganti mode
// =========================================================================
import { $, ambilLS, simpanLS } from './dom.js';
import { S } from './state.js';

export const MODE = {
  pribadi: {
    label: 'Pribadi', ikon: '🧑‍💼', lang: 'id', pribadi: true,
    warna: ['#ffc58f', '#f6a25a', '#e4843a'],
    gaya: n => `Kamu adalah ${n}, asisten pribadi yang ramah dan cerdas. Jawab dalam bahasa Indonesia yang santai namun sopan, ` +
      `singkat (1-3 kalimat) karena jawabanmu akan diucapkan. Jangan pakai markdown, daftar, atau emoji.`
  },
  santai: {
    label: 'Santai', ikon: '😄', lang: 'id', pribadi: true,
    warna: ['#ffd59a', '#f7b84b', '#e09a2c'],
    gaya: n => `Kamu adalah ${n}, teman ngobrol yang akrab dan hangat. Pakai bahasa Indonesia sehari-hari yang santai ` +
      `(boleh "nggak", "sih", "deh", "kok"), sedikit humor ringan, tidak menggurui, tetap sopan. ` +
      `Kalau pengguna curhat, dengarkan dan tanggapi dengan empati sebelum memberi saran. 1-3 kalimat, tanpa markdown atau emoji.`
  },
  tutor: {
    label: 'Tutor', ikon: '🎓', lang: 'en', pribadi: false,
    warna: ['#bfe3ff', '#7fc1f2', '#4d9ad6'],
    sapa: n => `[senang] Hello! I am ${n}. Let's practice speaking English together. How are you today?`,
    gaya: n => `You are ${n}, a friendly English speaking partner for Indonesian senior high school students (grade XII) ` +
      `whose English is mostly beginner level (A1-A2). Speak very simple English: at most 2 short sentences (under 20 words), ` +
      `common words, mostly present tense. Always end with ONE easy question so the student keeps talking. ` +
      `If the student answers in Indonesian or seems confused, help with one short Indonesian sentence, ` +
      `then give a simple English sentence they can repeat. Correct mistakes gently by recasting: "You can say: ...". ` +
      `Praise effort often. No markdown, no emoji. Keep topics school-appropriate. ` +
      `Never ask for personal data such as full name, address, phone number, or social media accounts.`
  }
};

// Alias yang dikenali untuk perintah ganti mode.
const ALIAS = {
  pribadi: ['pribadi', 'personal', 'normal', 'asisten'],
  santai:  ['santai', 'casual', 'relax', 'teman'],
  tutor:   ['tutor', 'english', 'inggris', 'bahasa inggris', 'speaking', 'belajar']
};

// Deteksi perintah ganti mode dari teks. Kembalikan {mode, slash} atau null.
export function cariMode(t){
  t = t.toLowerCase().replace(/[.!?,]/g, '').trim();
  const slash = t.match(/^\/(\w+)$/);
  let kata = null;
  if (slash) kata = slash[1];
  else {
    const m = t.match(/^(?:(?:tolong\s+)?(?:ganti|pindah|ubah|masuk|aktifkan|switch|change|go)\s+(?:ke\s+|to\s+)?)?(?:mode\s+(.+)|(.+?)\s+mode)$/);
    if (m) kata = (m[1] || m[2]).trim();
  }
  if (!kata) return null;
  for (const [k, a] of Object.entries(ALIAS)) if (a.includes(kata)) return { mode: k, slash: !!slash };
  return null;
}

// Perbarui judul halaman di header.
export function tampilJudul(){
  $('judul').textContent = ($('nama').value || 'Asisten') + (S.mode === 'pribadi' ? '' : ' · ' + MODE[S.mode].label);
}

// Terapkan mode aktif ke DOM (warna, judul, label cincin, dll.).
export function tampilMode(){
  const m = MODE[S.mode];
  m.warna.forEach((w, i) => $('w' + i).setAttribute('stop-color', w));
  $('ingatPanel').hidden = !m.pribadi;   // sembunyikan ingatan pribadi saat di kelas
  document.body.dataset.mode = S.mode;
  $('cincinMode').textContent = m.label.toUpperCase();
  $('cincinNama').textContent = ($('nama').value || 'Jarvis').toUpperCase().slice(0, 16);
  tampilJudul();
}
