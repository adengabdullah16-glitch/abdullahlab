// =========================================================================
// kesehatan.js — baca catatan makan/olahraga dari bot kesehatan via Supabase
// =========================================================================
import { S } from './state.js';
import { MODE } from './mode.js';
import { awan, rpc } from './supabase.js';
import { status } from './dom.js';

const KATA_SEHAT = /(makan|minum|kalori|kkal|protein|karbo|lemak|gizi|olahraga|lari|jalan kaki|senam|renang|defisit|surplus|target|sarapan|camilan|ngemil|asupan|berat badan|diet|kenyang|lapar)/i;
const FAKTOR = { duduk: 1.2, ringan: 1.3, sedang: 1.4 };

export function kebutuhanDasar(p){
  if (!p || !p.jk || !p.usia || !p.berat_kg || !p.tinggi_cm) return null;
  const dasar = 10 * p.berat_kg + 6.25 * p.tinggi_cm - 5 * p.usia + (p.jk === 'L' ? 5 : -161);
  return Math.round(dasar * (FAKTOR[p.aktivitas] || 1.3) / 10) * 10;
}

const rg = (a, b) => {
  a = Math.round(a / 10) * 10;
  b = Math.round(b / 10) * 10;
  return a === b ? `${a}` : `${a}–${b}`;
};

export function ringkasKesehatan(d){
  const L = ['DATA CATATAN MAKAN & OLAHRAGA PENGGUNA (dari bot Telegram; semua angka kalori adalah perkiraan berupa rentang):'];
  L.push('Waktu sekarang: ' + d.sekarang + ' WIB');
  const kb = kebutuhanDasar(d.profil);
  if (kb) L.push(`Kebutuhan dasar harian: ±${kb} kkal (di luar olahraga).`);
  if (d.profil?.target_aktif) {
    L.push(`Target aktif: ${d.profil.target_kkal ? d.profil.target_kkal + ' kkal' : '-'}, protein ${d.profil.target_protein ? d.profil.target_protein + ' g' : '-'}.`);
  }
  const cat = d.catatan || [];
  if (!cat.length) { L.push('Belum ada catatan dalam 7 hari terakhir.'); return L.join('\n'); }
  const hariIni = d.sekarang.slice(0, 10);
  const perHari = {};
  for (const c of cat) {
    const h = perHari[c.tgl] ||= { mMin: 0, mMaks: 0, p: 0, oMin: 0, oMaks: 0, n: 0 };
    if (c.jenis === 'makan') { h.mMin += +c.kkal_min; h.mMaks += +c.kkal_maks; h.p += +c.protein_g; h.n++; }
    else { h.oMin += +c.kkal_min; h.oMaks += +c.kkal_maks; }
  }
  const hi = cat.filter(c => c.tgl === hariIni);
  L.push('', `Hari ini (${hariIni}):`);
  if (!hi.length) L.push('- belum ada catatan');
  for (const c of hi) {
    L.push(`- ${c.jam} ${c.jenis}: ${c.deskripsi} — ${rg(c.kkal_min, c.kkal_maks)} kkal${c.jenis === 'makan' ? `, protein ±${c.protein_g} g` : ' terbakar'}`);
  }
  L.push('', '7 hari terakhir (total per hari):');
  for (const [tgl, h] of Object.entries(perHari)) {
    L.push(`- ${tgl}${tgl === hariIni ? ' (hari ini, belum selesai)' : ''}: masuk ${h.n ? rg(h.mMin, h.mMaks) + ' kkal, protein ±' + Math.round(h.p) + ' g' : 'tidak ada catatan makan'}${h.oMaks ? `, olahraga ${rg(h.oMin, h.oMaks)} kkal` : ''}`);
  }
  return L.join('\n');
}

export async function konteksKesehatan(pesan){
  if (!MODE[S.mode].pribadi || !KATA_SEHAT.test(pesan)) return '';
  if (!awan()) {
    return 'CATATAN: data makan & olahraga tidak bisa dibaca karena kode rahasia Supabase belum diisi di Pengaturan. Sampaikan itu bila ia bertanya soal catatan makannya.';
  }
  status('Membaca catatan kesehatan…');
  try {
    return ringkasKesehatan(await rpc('asisten_kesehatan', { p_hari: 7 }));
  } catch(e) {
    status('Catatan kesehatan tidak terbaca: ' + e.message);
    return 'CATATAN: data makan & olahraga gagal dibaca (' + e.message + '). Jangan mengarang angka; bilang datanya belum bisa diambil.';
  }
}
