import { $, SUPABASE_URL, awan } from './config.js';
import { status, tambah, lalu } from './ui.js';

const KATEGORI_BERITA = {
  umum: ['berita', 'berita terbaru', 'berita hari ini', 'kabar terbaru', 'kabar hari ini', 'headline'],
  nasional: ['berita nasional', 'berita dalam negeri', 'kabar nasional'],
  dunia: ['berita dunia', 'berita internasional', 'luar negeri', 'berita luar negeri'],
  bisnis: ['berita bisnis', 'berita ekonomi', 'ekonomi', 'bisnis', 'keuangan'],
  teknologi: ['berita teknologi', 'teknologi', 'tekno', 'gadget', 'ai'],
  hiburan: ['berita hiburan', 'hiburan', 'seleb', 'film', 'musik'],
  olahraga: ['berita olahraga', 'olahraga', 'bola', 'sepak bola', 'bulu tangkis'],
  sains: ['berita sains', 'sains', 'ilmu pengetahuan', 'luar angkasa'],
  kesehatan: ['berita kesehatan', 'kesehatan', 'medis'],
  pendidikan: ['berita pendidikan', 'pendidikan', 'sekolah', 'kampus', 'guru', 'kurikulum']
};

export function parsePerintahBerita(teks) {
  let s = teks.trim().replace(/[.!?]+$/g, '').trim();
  if (!s || s.length > 100) return null;
  let m = s.match(/^(?:(?:tolong\s+|coba\s+|dong\s+)?(?:carikan|cariin|cari|bacakan|bacain|baca|tampilkan|lihat|cek)\s+)?berita\s+(?:tentang|soal|mengenai)\s+(.+)$/i);
  if (m) {
    const q = m[1].trim().slice(0, 80);
    if (!q) return null;
    for (const [k, list] of Object.entries(KATEGORI_BERITA)) {
      if (list.includes(q.toLowerCase())) return { kategori: k, q: null };
    }
    return { kategori: 'cari', q };
  }
  const low = s.replace(/^(?:tolong\s+|coba\s+|dong\s+)?(?:bacakan|bacain|baca|tampilkan|lihat|cek|info)\s+/i, '').trim().toLowerCase();
  for (const [k, list] of Object.entries(KATEGORI_BERITA)) {
    if (list.includes(low)) return { kategori: k, q: null };
  }
  return null;
}

export async function ambilBerita({ kategori = 'umum', q = null, jumlah = 8 } = {}) {
  if (!awan()) throw new Error('Isi kode rahasia Supabase di Pengaturan untuk memuat berita.');
  const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/functions/v1/berita', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-asisten-kode': $('kode').value.trim()
    },
    body: JSON.stringify({ kategori, q, jumlah })
  });
  const d = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(d.error || ('Berita gagal (' + res.status + ')'));
  return d;
}

export function kartuBerita(d) {
  const box = document.createElement('div');
  box.className = 'msg a berita';
  const h = document.createElement('b');
  const label = d.q ? `Berita "${d.q}"` : `Berita ${d.kategori || 'terkini'}`;
  h.textContent = `${label} · ${d.sumber || 'RSS'}`;
  box.appendChild(h);
  if (!d.item?.length) {
    const p = document.createElement('div');
    p.className = 'small';
    p.textContent = d.catatan || 'Tidak ada berita ditemukan.';
    box.appendChild(p);
  } else {
    const ol = document.createElement('ol');
    for (const it of d.item) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = /^https?:\/\//.test(it.link) ? it.link : '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = it.judul;
      const meta = document.createElement('span');
      meta.className = 'small';
      meta.textContent = [it.sumber, lalu(it.terbit)].filter(Boolean).join(' · ');
      li.append(a, meta);
      ol.appendChild(li);
    }
    box.appendChild(ol);
  }
  $('log').appendChild(box);
  $('log').scrollTop =$('log').scrollHeight;
}

export async function jalankanPerintahBerita(cmd, { setSibuk, ucapkan }) {
  setSibuk(true, 'berpikir', 'Mengambil berita…');
  try {
    const d = await ambilBerita({ ...cmd, jumlah: 6 });
    kartuBerita(d);
    const n = d.item?.length || 0;
    const ringkas = n
      ? `Ini ${n} berita ${d.q ? 'tentang ' + d.q : d.kategori} terbaru dari ${d.sumber}. Judul pertamanya: ${d.item[0].judul}.`
      : `Tidak ada berita ${d.q ? 'tentang ' + d.q : d.kategori} yang ditemukan sekarang.`;
    status('Siap');
    setSibuk(false);
    await ucapkan(ringkas, n ? 'senang' : 'bingung');
  } catch (e) {
    setSibuk(false);
    tambah(e.message, 'e');
    status('Gagal memuat berita');
    await ucapkan('Maaf, berita belum bisa diambil.', 'bingung');
  }
}
