// =========================================================================
// foto.js — kirim foto ke model vision OpenRouter
// =========================================================================
import { $, status, tambah } from './dom.js';
import { S } from './state.js';
import { panggilOR, urai, instruksi } from './openrouter.js';
import { setEkspresi } from './wajah.js';
import { ucapkan } from './suara.js';
import { ingatan } from './db.js';

// Kompres gambar agar tidak melebihi kuota: maks 1280px, JPEG 0.8.
async function kompres(file){
  const dataUrl = await new Promise((res, rej) => {
    const fr = new FileReader();
    fr.onload = () => res(fr.result);
    fr.onerror = () => rej(new Error('Gagal membaca foto'));
    fr.readAsDataURL(file);
  });
  const img = await new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = () => rej(new Error('Format foto tidak dikenali'));
    im.src = dataUrl;
  });
  const maks = 1280;
  const rasio = Math.min(1, maks / Math.max(img.width, img.height));
  const w = Math.round(img.width * rasio), h = Math.round(img.height * rasio);
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  c.getContext('2d').drawImage(img, 0, 0, w, h);
  return c.toDataURL('image/jpeg', 0.8);
}

export async function kirimFoto(file, teks = ''){
  if (!file) return;
  tambah('📷 Mengirim foto…', 'n');
  let b64;
  try { b64 = await kompres(file); }
  catch(e) { tambah('❌ ' + e.message, 'e'); return; }

  // Tampilkan thumbnail di log (sebelum balon pesan)
  const balon = document.createElement('div');
  balon.className = 'msg u';
  const im = document.createElement('img');
  im.className = 'fotoKirim';
  im.src = b64;
  balon.appendChild(im);
  if (teks) balon.appendChild(document.createTextNode(teks));
  $('log').appendChild(balon);
  $('log').scrollTop = $('log').scrollHeight;

  S.sibuk = true;
  setEkspresi('berpikir');
  status('Membaca foto…');
  try {
    const modelFoto = $('modelFoto').value.trim() || 'openrouter/free';
    const pesan = teks || 'Tolong jelaskan isi foto ini secara singkat.';
    const messages = [
      { role: 'system', content: instruksi('', '') },
      { role: 'user', content: [
        { type: 'text', text: pesan },
        { type: 'image_url', image_url: { url: b64 } }
      ] }
    ];
    let isi = '';
    for (let coba = 0; coba < 2 && !isi; coba++) {
      isi = await panggilOR(messages, 1500, modelFoto);
    }
    const h = urai(isi);
    if (!h.jawaban) throw new Error('Model tidak memberi jawaban.');
    tambah(h.jawaban, 'a');
    setEkspresi(h.ekspresi);
    ucapkan(h.jawaban, h.ekspresi);
    // Simpan ke riwayat (teks saja, bukan gambar, agar tidak membengkakkan).
    ingatan.riwayat.push({ role: 'user', content: '[foto] ' + pesan });
    ingatan.riwayat.push({ role: 'assistant', content: `[${h.ekspresi}] ${h.jawaban}` });
    const { DB } = await import('./db.js');
    DB.simpanPesan('user', '[foto] ' + pesan);
    DB.simpanPesan('assistant', `[${h.ekspresi}] ${h.jawaban}`);
  } catch(e) {
    tambah('❌ ' + e.message, 'e');
    setEkspresi('bingung');
  } finally {
    S.sibuk = false;
    status('Siap');
  }
}

// Hook dari form.js
window.__pilihFoto = () => {
  $('fotoIn').value = '';
  $('fotoIn').click();
};

// Pasang handler input file
$('fotoIn').addEventListener('change', () => {
  const f = $('fotoIn').files?.[0];
  if (f) kirimFoto(f, $('teks').value.trim());
  $('teks').value = '';
});
