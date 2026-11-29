import { $, simpanLS, ambilJSON, awan, rpc, panggilOR } from './config.js';
import { MODE, state, hooks } from './state.js';
import { status, tambah, tambahFoto, tglLokal, ribuan, rg, rgT, urai } from './ui.js';

const MAX_R = 20;
let ucapkanFn = async () => {};
let setSibukFn = () => {};

const simpanLokal = () => {
  simpanLS('riwayat', JSON.stringify(state.riwayat.slice(-MAX_R)));
  simpanLS('fakta', JSON.stringify(state.fakta));
};

export const DB = {
  async muat() {
    if (!awan()) {
      state.fakta = ambilJSON('fakta', []);
      state.riwayat = ambilJSON('riwayat', []);
      return;
    }
    const d = await rpc('asisten_muat');
    state.fakta = (d.fakta || []).map(x => ({ id: x.id, teks: x.teks }));
    state.riwayat = (d.riwayat || []).map(x => ({ role: x.role, content: x.content }));
  },
  async tambahFakta(t) {
    if (!awan()) {
      state.fakta.push({ id: 'lokal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), teks: t });
      simpanLokal();
      return;
    }
    const r = await rpc('asisten_catat', { p_fakta: t });
    if (r?.id) state.fakta.push({ id: r.id, teks: t });
  },
  async hapusFaktaId(id) {
    state.fakta = state.fakta.filter(x => x.id !== id);
    if (!awan()) { simpanLokal(); return; }
    await rpc('asisten_catat', { p_hapus_id: id });
  },
  async hapusSemuaFakta() {
    state.fakta = [];
    if (!awan()) { simpanLokal(); return; }
    await rpc('asisten_catat', { p_hapus_semua: true });
  },
  async simpanPesan(role, content) {
    state.riwayat.push({ role, content });
    state.riwayat = state.riwayat.slice(-MAX_R);
    if (!awan()) { simpanLokal(); return; }
    await rpc('asisten_catat', { p_pesan_role: role, p_pesan_isi: content, p_maks: MAX_R });
  },
  async hapusRiwayat() {
    state.riwayat = [];
    if (!awan()) { simpanLokal(); return; }
    await rpc('asisten_catat', { p_hapus_riwayat: true });
  }
};

export function renderFakta() {
  const ul = $('fakta');
  ul.replaceChildren();
  $('jmlFakta').textContent = state.fakta.length ? `(${state.fakta.length})` : '';
  $('lokasiData').textContent = awan()
    ? 'Tersimpan bersama di Supabase (sinkron antar perangkat).'
    : 'Tersimpan di perangkat ini saja.';
  for (const f of state.fakta) {
    const li = document.createElement('li');
    const sp = document.createElement('span');
    sp.textContent = f.teks;
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'alt';
    b.textContent = '✕';
    b.title = 'Lupakan';
    b.onclick = async () => {
      try {
        await DB.hapusFaktaId(f.id);
        renderFakta();
      } catch (e) {
        tambah(e.message, 'e');
      }
    };
    li.append(sp, b);
    ul.appendChild(li);
  }
}

export async function muatSemua() {
  try {
    await DB.muat();
    renderFakta();
    $('log').innerHTML = '';
    for (const m of state.riwayat) {
      if (m.role === 'user' || m.role === 'assistant') {
        const t = m.role === 'assistant' ? urai(m.content).jawaban : m.content;
        if (t) tambah(t, m.role === 'user' ? 'u' : 'a');
      }
    }
    status(awan() ? 'Terhubung ke memori bersama' : 'Siap (memori lokal)');
  } catch (e) {
    tambah(e.message, 'e');
    status('Gagal memuat memori');
  }
  hooks.onRefreshHud();
}

export async function bangunKonteksKesehatan() {
  if (!awan()) return '';
  try {
    const d = await rpc('asisten_kesehatan', { p_hari: 7 });
    const hariIni = tglLokal(0), kemarin = tglLokal(1);
    const rekap = {};
    for (const c of d.catatan || []) {
      const r = rekap[c.tgl] || (rekap[c.tgl] = { mMin: 0, mMaks: 0, p: 0, oMin: 0, oMaks: 0, item: [] });
      if (c.jenis === 'makan') { r.mMin += +c.kkal_min; r.mMaks += +c.kkal_maks; r.p += +c.protein_g; }
      else { r.oMin += +c.kkal_min; r.oMaks += +c.kkal_maks; }
      if (r.item.length < 6) r.item.push(c.ringkasan);
    }
    const ringkasHari = tgl => {
      const r = rekap[tgl];
      if (!r) return 'belum ada catatan';
      const o = r.oMaks ? `, olahraga ${rg(r.oMin, r.oMaks)} kkal` : '';
      return `makan ${rg(r.mMin, r.mMaks)} kkal, protein ~${Math.round(r.p)}g${o} (${r.item.join('; ')})`;
    };
    const pr = d.profil || {};
    const infoProfil = [pr.jk && `JK ${pr.jk}`, pr.usia && `${pr.usia}th`, pr.berat_kg && `${pr.berat_kg}kg`, pr.tinggi_cm && `${pr.tinggi_cm}cm`, pr.aktivitas].filter(Boolean).join(', ');
    return '\nData kesehatan dari bot (perkiraan kasar, jangan jadikan diagnosis medis):' +
      (infoProfil ? `\n- Profil: ${infoProfil}` : '') +
      (pr.target_aktif && pr.target_kkal ? `\n- Target harian: ${pr.target_kkal} kkal, protein ${pr.target_protein || '-'}g` : '') +
      `\n- Hari ini (${hariIni}): ${ringkasHari(hariIni)}` +
      `\n- Kemarin (${kemarin}): ${ringkasHari(kemarin)}`;
  } catch (e) {
    return '';
  }
}

export const KATA_SIMPAN = /^(ya|iya|sip|oke|ok|setuju|simpan|catat|betul|benar|gas|hayu)[.!\s]*$/i;
export const KATA_BATAL = /^(batal|batalkan|jangan|nggak jadi|ga jadi|gak jadi|tidak|cancel)[.!\s]*$/i;

export function batalkanDraf(diam = false) {
  if (!state.draf) return false;
  state.draf = null;
  document.querySelectorAll('#log .draf .aksi button').forEach(b => { b.disabled = true; });
  if (!diam) {
    tambah('Catatan dibatalkan.', 'a');
    status('Siap');
  }
  return true;
}

export async function simpanDraf() {
  const dr = state.draf;
  if (!dr) return;
  state.draf = null;
  document.querySelectorAll('#log .draf .aksi button').forEach(b => { b.disabled = true; });
  setSibukFn(true, 'berpikir', 'Menyimpan catatan…');
  try {
    await rpc('asisten_catat_kesehatan', {
      p_tgl: dr.tgl,
      p_jenis: dr.jenis,
      p_ringkasan: dr.ringkasan,
      p_kkal_min: dr.kkal_min,
      p_kkal_maks: dr.kkal_maks,
      p_protein_g: dr.protein_g,
      p_sumber: dr.sumber || 'asisten_web'
    });
    setSibukFn(false);
    const kata = `Tercatat ${dr.jenis}: ${dr.ringkasan}, ${rg(dr.kkal_min, dr.kkal_maks)} kkal.`;
    tambah(kata, 'a');
    status('Tersimpan ke catatan kesehatan');
    hooks.onRefreshIntake();
    await ucapkanFn('Sip, sudah tercatat.', 'senang');
  } catch (e) {
    setSibukFn(false);
    tambah(e.message, 'e');
    status('Gagal menyimpan');
  }
}

export function tampilkanDraf(dr) {
  batalkanDraf(true);
  state.draf = dr;
  const box = document.createElement('div');
  box.className = 'msg a draf';
  const b = document.createElement('b');
  b.textContent = `Draf ${dr.jenis} (${dr.tgl}):`;
  const p = document.createElement('div');
  p.textContent = `${dr.ringkasan} · ${rg(dr.kkal_min, dr.kkal_maks)} kkal · protein ~${Math.round(dr.protein_g)}g`;
  const k = document.createElement('div');
  k.className = 'small';
  k.textContent = 'Perkiraan kasar. Simpan ke catatan kesehatan?';
  const aksi = document.createElement('div');
  aksi.className = 'aksi';
  const ya = document.createElement('button');
  ya.type = 'button';
  ya.textContent = 'Simpan';
  ya.onclick = simpanDraf;
  const td = document.createElement('button');
  td.type = 'button';
  td.className = 'alt';
  td.textContent = 'Batal';
  td.onclick = () => batalkanDraf(false);
  aksi.append(ya, td);
  box.append(b, p, k, aksi);
  $('log').appendChild(box);
  $('log').scrollTop = $('log').scrollHeight;
}

export async function buatDraf(teks) {
  setSibukFn(true, 'berpikir', 'Memperkirakan…');
  try {
    const tgl = /\bkemarin\b/i.test(teks) ? tglLokal(1) : tglLokal(0);
    const raw = await panggilOR([
      {
        role: 'system',
        content: 'Keluarkan HANYA satu objek JSON valid (tanpa markdown, tanpa penjelasan) untuk mencatat makan atau olahraga di Indonesia. ' +
          'Format: {"jenis":"makan"|"olahraga","ringkasan":"...","kkal_min":angka,"kkal_maks":angka,"protein_g":angka}. ' +
          'Gunakan porsi dan makanan/olahraga umum Indonesia sebagai perkiraan kasar; untuk olahraga protein_g=0.'
      },
      { role: 'user', content: teks }
    ], 300);
    const m = raw.match(/\{[\s\S]*\}/);
    const obj = JSON.parse(m ? m[0] : raw);
    const jenis = obj.jenis === 'olahraga' ? 'olahraga' : 'makan';
    const kkalMin = Math.max(0, Math.min(5000, Math.round(+obj.kkal_min || 0)));
    const kkalMaks = Math.max(kkalMin, Math.min(5000, Math.round(+obj.kkal_maks || kkalMin)));
    const proteinG = jenis === 'olahraga' ? 0 : Math.max(0, Math.min(300, +obj.protein_g || 0));
    const ringkasan = String(obj.ringkasan || teks).slice(0, 120);
    setSibukFn(false);
    tampilkanDraf({ tgl, jenis, ringkasan, kkal_min: kkalMin, kkal_maks: kkalMaks, protein_g: proteinG, sumber: 'asisten_web' });
    status('Menunggu konfirmasi simpan');
    await ucapkanFn(`Perkiraan ${ringkasan}, sekitar ${rg(kkalMin, kkalMaks)} kalori. Simpan ke catatan?`, 'berpikir');
  } catch (e) {
    setSibukFn(false);
    tambah(e.message, 'e');
    status('Gagal membuat perkiraan');
  }
}

function bacaFoto(file) {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxS = 900;
        let w = img.width, h = img.height;
        if (w > maxS || h > maxS) {
          if (w > h) { h = Math.round(h * maxS / w); w = maxS; }
          else { w = Math.round(w * maxS / h); h = maxS; }
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        res(c.toDataURL('image/jpeg', .75));
      };
      img.onerror = () => rej(new Error('File bukan gambar yang bisa dibaca'));
      img.src = r.result;
    };
    r.onerror = () => rej(new Error('Gagal membaca file'));
    r.readAsDataURL(file);
  });
}

export async function kirimFoto(file, catatan = '') {
  if (!file) return;
  let dataUrl;
  try {
    dataUrl = await bacaFoto(file);
  } catch (e) {
    tambah(e.message, 'e');
    return;
  }
  const ket = catatan.trim();
  tambahFoto(dataUrl, ket);
  const catatMakan = awan() && MODE[state.mode].pribadi &&
    (/\b(makan|sarapan|makan siang|makan malam|nyemil|ngemil|minum|kalori|protein|catat)\b/i.test(ket) || !ket);

  setSibukFn(true, 'berpikir', 'Melihat foto…');
  try {
    const sys = MODE[state.mode].gaya($('nama').value || 'Jarvis') +
      (catatMakan ? ' Jika foto menunjukkan makanan/minuman untuk dicatat, sertakan tag [catat] di akhir.' : '');
    const promptUser = ket || (catatMakan ? 'Perkirakan makanan/porsi di foto ini secara singkat.' : 'Jelaskan isi foto ini secara singkat.');
    const raw = await panggilOR([
      { role: 'system', content: sys },
      {
        role: 'user',
        content: [
          { type: 'text', text: promptUser },
          { type: 'image_url', image_url: { url: dataUrl } }
        ]
      }
    ], 400, $('modelFoto').value.trim() || 'openrouter/free');

    const h = urai(raw);
    setSibukFn(false);
    tambah(h.jawaban, 'a');
    status('Siap');
    if (MODE[state.mode].pribadi) await DB.simpanPesan('user', '[Foto] ' + promptUser);
    if (MODE[state.mode].pribadi) await DB.simpanPesan('assistant', `[${h.ekspresi}] ${h.jawaban}`);
    await ucapkanFn(h.jawaban, h.ekspresi);

    if (catatMakan && h.catat) {
      await buatDraf((ket ? ket + ': ' : '') + h.jawaban);
    }
  } catch (e) {
    setSibukFn(false);
    tambah(e.message, 'e');
    status('Gagal memproses foto');
    await ucapkanFn('Maaf, foto belum bisa diproses.', 'bingung');
  }
}

export async function sapaJikaPerlu() {
  if (!MODE[state.mode].pribadi) return;
  const hari = tglLokal(0);
  if (ambilJSON('sapaan', {})[hari]) return;
  try {
    kunciOR();
  } catch (e) {
    return;
  }
  const panggilan = $('panggilan').value.trim();
  const jam = new Date().getHours();
  const waktu = jam < 11 ? 'pagi' : jam < 15 ? 'siang' : jam < 18 ? 'sore' : 'malam';
  const faktaTeks = state.fakta.map(x => x.teks).join('; ');
  const kes = await bangunKonteksKesehatan();
  setSibukFn(true, 'berpikir', 'Menyiapkan sapaan…');
  try {
    const raw = await panggilOR([
      {
        role: 'system',
        content: `Kamu adalah ${$('nama').value || 'Jarvis'}. Buat sapaan singkat (1-2 kalimat) untuk waktu ${waktu}` +
          `${panggilan ? ' kepada ' + panggilan : ''}, tanpa markdown atau emoji. ` +
          `Awali dengan [senang] atau [netral].` +
          (faktaTeks ? `\nFakta singkat: ${faktaTeks}` : '') + kes
      },
      { role: 'user', content: 'Sapa saya untuk memulai hari.' }
    ], 180);
    const h = urai(raw);
    setSibukFn(false);
    if (!h.jawaban) return;
    simpanLS('sapaan', JSON.stringify({ [hari]: 1 }));
    tambah(h.jawaban, 'a');
    await DB.simpanPesan('assistant', `[${h.ekspresi}] ${h.jawaban}`);
    await ucapkanFn(h.jawaban, h.ekspresi);
  } catch (e) {
    setSibukFn(false);
  }
}

export function initHealth({ setSibuk, ucapkan }) {
  setSibukFn = setSibuk;
  ucapkanFn = ucapkan;
  hooks.onCancelDraft = batalkanDraf;
  hooks.onLoadAll = muatSemua;

  $('fTambah').onsubmit = async e => {
    e.preventDefault();
    const t = $('faktaBaru').value.trim();
    if (!t) return;
    try {
      await DB.tambahFakta(t);
      $('faktaBaru').value = '';
      renderFakta();
    } catch (err) {
      tambah(err.message, 'e');
    }
  };

  $('hapusFakta').onclick = async () => {
    if (!state.fakta.length || !confirm('Hapus semua ingatan?')) return;
    try {
      await DB.hapusSemuaFakta();
      renderFakta();
    } catch (e) {
      tambah(e.message, 'e');
    }
  };

  $('hapus').onclick = async () => {
    if (!confirm('Hapus riwayat obrolan?')) return;
    try {
      await DB.hapusRiwayat();
      $('log').innerHTML = '';
    } catch (e) {
      tambah(e.message, 'e');
    }
  };

  $('foto').onclick = () => $('fotoIn').click();
  $('fotoIn').onchange = () => {
    const f = $('fotoIn').files[0];
    $('fotoIn').value = '';
    if (f) kirimFoto(f, $('teks').value);
    $('teks').value = '';
  };
}
