// =========================================================================
// sapaan.js — sapaan harian: salam, catatan kemarin, jadwal LMS, berita
// =========================================================================
import { $, simpanLS, ambilLS, tambah, status } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { awan, rpc } from './supabase.js';
import { awanLMS } from './supabase.js';
import { ambilBerita, kartuBerita } from './berita.js';
import { jadwal, tglLokal } from './lms.js';
import { kebutuhanDasar } from './kesehatan.js';
import { ucapkan, bukaKunciSuara } from './suara.js';
import { setEkspresi } from './wajah.js';
import { ingatan } from './db.js';

const KATA_SAPA = /^(sapaan|sapa saya|ringkasan|ringkasan hari ini|ringkasan pagi|briefing)[.!\s]*$/i;

const ribuan = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
const rgT = (a, b) => {
  a = Math.round(a / 10) * 10;
  b = Math.round(b / 10) * 10;
  return a === b ? ribuan(a) : ribuan(a) + '–' + ribuan(b);
};

function labelSelisih(lo, hi){
  if (lo >= 100) return 'di atas kebutuhan';
  if (hi <= -100) return 'di bawah kebutuhan';
  if (lo > -100 && hi < 100) return 'pas dengan kebutuhan';
  return (lo + hi) / 2 < 0 ? 'sedikit di bawah kebutuhan' : 'sedikit di atas kebutuhan';
}

function salam(){
  const j = new Date().getHours();
  return j >= 4 && j < 11 ? 'Selamat pagi'
       : j < 15 ? 'Selamat siang'
       : j < 18 ? 'Selamat sore'
       : 'Selamat malam';
}

// Bangun teks sapaan berdasarkan data yang tersedia.
async function susunSapaan(){
  const nama = $('panggilan').value.trim();
  const L = [salam() + (nama ? ', ' + nama : '') + '!'];
  let ada = false;

  if (awan()) {
    try {
      const d = await rpc('asisten_kesehatan', { p_hari: 2 });
      const kemarin = tglLokal(1), hariIni = tglLokal(0);
      const hitung = tgl => {
        const t = { mMin: 0, mMaks: 0, p: 0, n: 0, oMin: 0, oMaks: 0, olah: [] };
        for (const c of d.catatan || []) {
          if (c.tgl !== tgl) continue;
          if (c.jenis === 'makan') {
            t.mMin += +c.kkal_min; t.mMaks += +c.kkal_maks; t.p += +c.protein_g; t.n++;
          } else {
            t.oMin += +c.kkal_min; t.oMaks += +c.kkal_maks; t.olah.push(c.deskripsi);
          }
        }
        return t;
      };
      const k = hitung(kemarin), h = hitung(hariIni), kb = kebutuhanDasar(d.profil);
      if (k.n) {
        let kal = `Kemarin tercatat sekitar ${rgT(k.mMin, k.mMaks)} kkal dengan protein ±${Math.round(k.p)} g`;
        if (kb) kal += `, ${labelSelisih(k.mMin - (kb + k.oMaks), k.mMaks - (kb + k.oMin))}`;
        L.push(kal + '.');
      } else {
        L.push('Kemarin belum ada catatan makan.');
      }
      if (k.olah.length) L.push(`Olahraga kemarin: ${k.olah.join(', ')}.`);
      if (h.n) L.push(`Hari ini sudah tercatat sekitar ${rgT(h.mMin, h.mMaks)} kkal.`);
      const pr = d.profil;
      if (pr?.target_aktif && (pr.target_kkal || pr.target_protein)) {
        const bag = [];
        if (pr.target_kkal) bag.push(`${ribuan(pr.target_kkal)} kkal`);
        if (pr.target_protein) bag.push(`protein ${pr.target_protein} g`);
        L.push(`Target hari ini: ${bag.join(' dan ')}.`);
      } else if (kb) {
        L.push(`Kebutuhan dasar Anda sekitar ${ribuan(kb)} kkal.`);
      }
      ada = true;
    } catch(e) { console.warn('sapaan:', e.message); }
  }

  if (awanLMS()) {
    const j = await jadwal(tglLokal(0));
    if (j) {
      const sisa = (j.kelas || []).filter(x => !x.izin && new Date(`${tglLokal(0)}T${x.mulai}:00`) > new Date());
      if (j.libur) L.push(`Hari ini libur: ${j.libur}.`);
      else if (j.kelas?.length) L.push(`Hari ini ada ${j.kelas.length} kelas${sisa.length ? `, berikutnya ${sisa[0].kelas} jam ${sisa[0].mulai.replace(':', '.')}` : ''}.`);
    }
  }
  // --- Detak jantung semalam ---
  if (awan()) {
    try {
      const hr = await rpc('asisten_smartwatch');
      if (hr?.hr_stats?.n > 0) {
        L.push(`Detak jantung hari ini rata-rata ${hr.hr_stats.rata} bpm (min ${hr.hr_stats.min}, max ${hr.hr_stats.max}).`);
      } else if (hr?.hr_terakhir) {
        L.push(`Detak jantung terakhir ${hr.hr_terakhir.bpm} bpm.`);
      }
    } catch(e) { /* abaikan */ }
  }

  const hari = new Date().getDay(), jam = new Date().getHours();
  if (hari >= 1 && hari <= 5 && jam >= 4 && jam < 13) L.push('Semangat mengajar hari ini!');
  else L.push(ada ? 'Ada yang bisa saya bantu?' : 'Ada yang bisa saya bantu hari ini?');
  return L.join(' ');
}

// Panggil sapaan kalau belum disapa hari ini (atau paksa).
export async function sapa(paksa = false){
  if (!MODE[S.mode].pribadi) return;
  const hariIni = tglLokal(0);
  if (!paksa && (ambilLS('sapa_tgl') === hariIni || new Date().getHours() < 4)) return;
  simpanLS('sapa_tgl', hariIni);

  let teks = await susunSapaan();
  let top = null;
  if (awan()) {
    try { top = await ambilBerita({ kategori: 'umum', jumlah: 3 }); }
    catch(e) { console.warn('berita sapaan:', e.message); }
  }
  // --- Ringkasan Tidur & Kesiapan Tubuh ---
  if (awan()) {
    try {
      const hr = await rpc('asisten_smartwatch');
      if (hr?.tidur) {
        const t = hr.tidur;
        const jam = Math.floor(t.durasi / 60);
        const menit = t.durasi % 60;
        let infoTidur = `Semalam Anda tidur ${jam} jam ${menit} menit dengan skor ${t.skor}`;
        if (t.hrv) infoTidur += `, HRV ${t.hrv} (bagus untuk pemulihan)`;
        L.push(infoTidur + '.');
      }
    } catch(e) { /* abaikan jika error */ }
  }
  if (top?.item?.length) {
    teks = teks.replace(/ (Semangat mengajar hari ini!|Ada yang bisa saya bantu( hari ini)?\?)$/,
      ` ${top.item.length} berita teratas hari ini ada di layar. $1`);
  }
  tambah('☀️ ' + teks, 'a');
  if (top?.item?.length) kartuBerita(top, '📰 Berita teratas');
  ingatan.riwayat.push({ role: 'assistant', content: '[senang] ' + teks });
  setEkspresi('senang');

  if (S.kunciTerbuka) ucapkan(teks, 'senang');
  else {
    S.sapaanTertunda = { teks, kapan: Date.now() };
    status('Ketuk layar untuk mendengar sapaan');
  }
}

// Ucapkan sapaan pada ketukan pertama (iOS butuh gesture).
export function pasangSapaanKetukan(){
  window.addEventListener('pointerdown', e => {
    if (!S.sapaanTertunda) return;
    const s = S.sapaanTertunda;
    S.sapaanTertunda = null;
    if (e.target.closest && e.target.closest('button,input,select,textarea,summary')) return;
    if (Date.now() - s.kapan > 180000 || S.bicara || S.sibuk || S.mendengar) return;
    bukaKunciSuara();
    setTimeout(() => ucapkan(s.teks, 'senang'), 150);
  }, { passive: true });
}

// Dengarkan perubahan visibilitas tab untuk sapa ulang.
export function pasangSapaVisible(){
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') sapa();
  });
}

export { KATA_SAPA };
