// =========================================================================
// berita.js — berita via Edge Function "berita", deteksi kata kunci berita
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { SUPABASE_URL } from './config.js';
import { hdrSupabase, awan } from './supabase.js';

const KATA_BERITA = /(berita|news|headline|kabar terbaru|lagi trending|trending|lagi rame|lagi ramai|viral hari ini)/i;
const KAT_BERITA = [
  ['teknologi', /(teknologi|tekno|gadget|\bai\b|kecerdasan buatan|internet|aplikasi)/i],
  ['pendidikan', /(pendidikan|sekolah|guru|kurikulum|siswa|kampus|ujian)/i],
  ['olahraga', /(olahraga|bola|sepak|timnas|badminton|motogp|liga)/i],
  ['bisnis', /(bisnis|ekonomi|saham|keuangan|harga|rupiah)/i],
  ['hiburan', /(hiburan|artis|film|musik|selebriti|seleb)/i],
  ['kesehatan', /(kesehatan|penyakit|dokter|rumah sakit)/i],
  ['sains', /(sains|ilmiah|antariksa|penelitian)/i],
  ['dunia', /(dunia|internasional|luar negeri|global)/i],
  ['nasional', /(nasional|politik|pemerintah|dpr|presiden)/i]
];

function permintaanBerita(t){
  const m = t.match(/berita\s+(?:tentang|soal|mengenai|terkait|seputar)\s+(.{2,60})$/i);
  if (m) return { q: m[1].replace(/[?.!]+$/, '').trim() };
  for (const [k, r] of KAT_BERITA) if (r.test(t)) return { kategori: k };
  return { kategori: 'umum' };
}

export async function ambilBerita(arg){
  if (!awan()) throw new Error('kode rahasia Supabase belum diisi');
  const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/berita', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...hdrSupabase(),
      'x-asisten-kode': $('kode').value.trim()
    },
    body: JSON.stringify(arg)
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error('Berita: ' + (d.error || d.message || res.status));
  return d;
}

function lalu(iso){
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? m + ' menit lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : Math.round(m / 1440) + ' hari lalu';
}

export function kartuBerita(d, judul){
  const box = document.createElement('div');
  box.className = 'msg a berita';
  const h = document.createElement('b');
  h.textContent = judul;
  box.appendChild(h);
  const ol = document.createElement('ol');
  for (const it of d.item || []) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.href = /^https?:\/\//.test(it.link) ? it.link : '#';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = it.judul;
    const s = document.createElement('span');
    s.className = 'small';
    s.textContent = [it.sumber, lalu(it.terbit)].filter(Boolean).join(' · ');
    li.append(a, s);
    ol.appendChild(li);
  }
  box.appendChild(ol);
  const k = document.createElement('span');
  k.className = 'small';
  k.textContent = 'Sumber: ' + (d.sumber || 'RSS') + '. Ketuk judul untuk membaca lengkap.';
  box.appendChild(k);
  $('log').appendChild(box);
  $('log').scrollTop = $('log').scrollHeight;
}

// Konteks berita untuk disisipkan ke prompt AI.
export async function konteksBerita(pesan){
  if (!MODE[S.mode].pribadi || !KATA_BERITA.test(pesan)) return '';
  if (!awan()) {
    return 'CATATAN: berita tidak bisa diambil karena kode rahasia Supabase belum diisi. Jangan mengarang berita; sampaikan hal itu.';
  }
  const arg = permintaanBerita(pesan);
  status('Mengambil berita terbaru…');
  try {
    const d = await ambilBerita({ ...arg, jumlah: 8 });
    if (!d.item?.length) {
      return 'CATATAN: tidak ada berita yang ditemukan' + (arg.q ? ' untuk "' + arg.q + '"' : '') + '. Jangan mengarang berita; sampaikan itu.';
    }
    kartuBerita(d, '📰 ' + (arg.q ? 'Berita tentang ' + arg.q : 'Berita ' + arg.kategori));
    status('Sedang berpikir…');
    return `BERITA TERBARU (${d.sumber}, diambil ${new Date(d.diambil).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} WIB), sudah tampil sebagai daftar di layar pengguna:\n` +
      d.item.map((it, i) => `${i + 1}. ${it.judul} — ${it.sumber}${it.terbit ? ' (' + lalu(it.terbit) + ')' : ''}`).join('\n') +
      `\n\nATURAN BERITA: rekomendasikan 2-3 berita paling penting atau menarik HANYA dari daftar di atas, dalam 2-4 kalimat, sebut nama sumbernya. ` +
      `Jangan menambah fakta di luar judul; untuk detail, sarankan pengguna mengetuk judul di layar. Jangan mengarang berita lain.`;
  } catch(e) {
    status('Berita tidak terambil: ' + e.message);
    return 'CATATAN: berita gagal diambil (' + e.message + '). Jangan mengarang berita; bilang beritanya belum bisa diambil.';
  }
}

// Daftarkan ke hook openrouter.js agar tidak circular import.
window.__konteksBerita = konteksBerita;

// Ekspor helper untuk HUD (panel berita).
export { lalu, KATA_BERITA };
