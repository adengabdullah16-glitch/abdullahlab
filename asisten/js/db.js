// =========================================================================
// db.js — ingatan (fakta) & riwayat obrolan: Supabase atau localStorage
// =========================================================================
import { $, simpanLS, ambilJSON, tambah } from './dom.js';
import { S } from './state.js';
import { awan, rpc } from './supabase.js';
import { urai } from './openrouter.js';

export const DB = {
  async muat(){
    if (awan()) {
      const d = await rpc('asisten_muat');
      return { pesan: d?.pesan || [], fakta: d?.fakta || [] };
    }
    return { pesan: ambilJSON('pesan', []), fakta: ambilJSON('fakta', []) };
  },
  async simpanPesan(role, content){
    if (awan()) {
      try { await rpc('asisten_simpan_pesan', { p_role: role, p_content: content }); }
      catch(e) { console.warn(e); }
      return;
    }
    const p = ambilJSON('pesan', []);
    p.push({ role, content });
    simpanLS('pesan', JSON.stringify(p.slice(-60)));
  },
  async hapusPesan(){
    if (awan()) { await rpc('asisten_hapus_pesan'); return; }
    simpanLS('pesan', '[]');
  },
  async tambahFakta(teks){
    if (awan()) return await rpc('asisten_tambah_fakta', { p_fakta: teks });
    const f = { id: Date.now() + Math.random(), fakta: teks };
    simpanLS('fakta', JSON.stringify([...ambilJSON('fakta', []), f]));
    return f;
  },
  async hapusFakta(id){
    if (awan()) { await rpc('asisten_hapus_fakta', { p_id: id }); return; }
    simpanLS('fakta', JSON.stringify(ambilJSON('fakta', []).filter(f => f.id !== id)));
  }
};

// State ingatan yang dipakai lintas modul.
export const ingatan = { riwayat: [], fakta: [] };

export function tampilFakta(){
  const ul = $('fakta');
  if (!ul) return;
  ul.innerHTML = '';
  if (!ingatan.fakta.length) {
    const li = document.createElement('li');
    li.className = 'small';
    li.textContent = 'Belum ada yang diingat. Ceritakan tentang diri Anda, atau tambahkan di bawah.';
    ul.appendChild(li);
  }
  ingatan.fakta.forEach(f => {
    const li = document.createElement('li');
    const s = document.createElement('span');
    s.textContent = f.fakta;
    const b = document.createElement('button');
    b.className = 'alt';
    b.textContent = '×';
    b.setAttribute('aria-label', 'Hapus ingatan ini');
    b.onclick = async () => {
      try {
        await DB.hapusFakta(f.id);
        ingatan.fakta = ingatan.fakta.filter(x => x.id !== f.id);
        tampilFakta();
      } catch(e) { status('Gagal menghapus: ' + e.message); }
    };
    li.append(s, b);
    ul.appendChild(li);
  });
  $('jmlFakta').textContent = ingatan.fakta.length ? `(${ingatan.fakta.length})` : '';
  $('lokasiData').textContent = awan()
    ? 'Tersinkron lewat Supabase (sama di semua perangkat yang memakai kode ini).'
    : 'Tersimpan di perangkat ini saja.';
}

export async function ingat(teks){
  teks = teks.trim().replace(/\.$/, '');
  if (!teks || teks.length > 200) return;
  if (ingatan.fakta.some(f => f.fakta.toLowerCase() === teks.toLowerCase())) return;
  try {
    ingatan.fakta.push(await DB.tambahFakta(teks));
    tampilFakta();
    tambah('💡 Diingat: ' + teks, 'n');
  } catch(e) { status('Gagal menyimpan ingatan: ' + e.message); }
}

export async function lupakan(kata){
  kata = kata.trim().toLowerCase();
  if (kata.length < 3) return;
  const kena = ingatan.fakta.filter(f => f.fakta.toLowerCase().includes(kata));
  for (const f of kena) { try { await DB.hapusFakta(f.id); } catch(e) {} }
  if (kena.length) {
    ingatan.fakta = ingatan.fakta.filter(f => !kena.includes(f));
    tampilFakta();
    tambah('🗑️ Dilupakan: ' + kena.map(f => f.fakta).join('; '), 'n');
  }
}

export async function muatSemua(){
  try {
    const d = await DB.muat();
    ingatan.riwayat = d.pesan;
    ingatan.fakta = d.fakta;
  } catch(e) {
    status('Gagal memuat ingatan: ' + e.message);
    ingatan.riwayat = [];
    ingatan.fakta = [];
  }
  $('log').innerHTML = '';
  ingatan.riwayat.slice(-20).forEach(p =>
    tambah(p.role === 'user' ? p.content : urai(p.content).jawaban,
           p.role === 'user' ? 'u' : 'a'));
  tampilFakta();
}
