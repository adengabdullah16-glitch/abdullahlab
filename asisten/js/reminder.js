import { awan, rpc } from './config.js';
import { status, tambah, kartuTeks, HARI_ID, NAMA_HARI, tglLokalDari } from './ui.js';

const BULAN_ID = {
  januari: 0, februari: 1, maret: 2, april: 3, mei: 4, juni: 5,
  juli: 6, agustus: 7, september: 8, oktober: 9, november: 10, desember: 11
};

function parseJamMenit(teks, defaultJam = 8) {
  let jam = null, menit = 0, adaWaktu = false;
  let m = teks.match(/\b(?:pukul|jam)\s*(\d{1,2})(?:[:.](\d{1,2}))?(?:\s*(pagi|siang|sore|malam|wib))?\b/i);
  if (m) {
    jam = parseInt(m[1], 10);
    menit = m[2] ? parseInt(m[2], 10) : 0;
    adaWaktu = true;
    const ket = (m[3] || '').toLowerCase();
    if (ket === 'siang' && jam < 11) jam += 12;
    else if (ket === 'sore' && jam < 12) jam += 12;
    else if (ket === 'malam' && jam >= 1 && jam < 12) jam += 12;
    else if (ket === 'malam' && jam === 12) jam = 0;
  } else {
    m = teks.match(/\b(pagi|siang|sore|malam)\b/i);
    if (m) {
      adaWaktu = true;
      const w = m[1].toLowerCase();
      jam = w === 'pagi' ? 7 : w === 'siang' ? 12 : w === 'sore' ? 16 : 20;
    }
  }
  if (!adaWaktu) jam = defaultJam;
  if (jam < 0 || jam > 23 || menit < 0 || menit > 59) return null;
  return { jam, menit, adaWaktu };
}

function parseHari(namaHari) {
  const s = namaHari.toLowerCase().replace(/[^a-z]/g, '');
  if (s === 'jumat' || s === 'jumaat') return 5;
  const idx = HARI_ID.indexOf(s);
  return idx >= 0 ? idx : null;
}

function bersihkanPesanPengingat(s) {
  return s
    .replace(/^(?:bahwa\s+|untuk\s+|supaya\s+|agar\s+|tolong\s+)/i, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

export function parsePerintahPengingat(teks) {
  const s = teks.trim().replace(/[.!?]+$/g, '').trim();
  const low = s.toLowerCase();

  if (/^(?:daftar|lihat|cek|apa\s+saja)\s+(?:semua\s+)?pengingat(?:\s+(?:saya|aku|aktif))?$/i.test(low)) {
    return { aksi: 'daftar' };
  }
  let m = s.match(/^(?:hapus|batalkan|batal|matikan|nonaktifkan)\s+pengingat(?:\s+(?:tentang|soal|untuk)?\s*(.+))?$/i);
  if (m) {
    return { aksi: 'hapus', kataKunci: bersihkanPesanPengingat(m[1] || '') };
  }

  m = s.match(/^(?:ingatkan(?:\s+(?:saya|aku|dong|ya|yah))?|tolong\s+ingatkan(?:\s+(?:saya|aku))?|setel\s+pengingat|buat\s+pengingat)\s+(.+)$/i);
  if (!m) return null;
  let body = m[1].trim();

  let ulang = null, jadwalStr = '', pesanStr = '';

  const mRel = body.match(/^(?:dalam\s+(?:waktu\s+)?)?(\d+)\s*(jam|menit|detik)\s+lagi(?:\s+(?:untuk|agar|supaya|bahwa))?\s+(.+)$/i);
  if (mRel) {
    const n = parseInt(mRel[1], 10);
    const sat = mRel[2].toLowerCase();
    const ms = sat.startsWith('jam') ? n * 3600000 : sat.startsWith('menit') ? n * 60000 : n * 1000;
    const target = new Date(Date.now() + ms);
    pesanStr = bersihkanPesanPengingat(mRel[3]);
    if (!pesanStr) return null;
    return {
      aksi: 'tambah',
      pesan: pesanStr,
      jatuhPada: target.toISOString(),
      ulang: null,
      ringkasanJadwal: target.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    };
  }

  const mUlang = body.match(/^setiap\s+(.+?)\s+(?:untuk|agar|supaya|bahwa|:|-)\s+(.+)$/i)
    || body.match(/^(setiap\s+(?:hari(?:\s+kerja)?|bulan(?:\s+tanggal\s+\d{1,2})?|(?:senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu)(?:\s*(?:,|dan)\s*(?:senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu))*)(?:\s+(?:pukul|jam)\s*\d{1,2}(?:[:.]\d{1,2})?(?:\s*(?:pagi|siang|sore|malam|wib))?|\s+(?:pagi|siang|sore|malam))?)\s+(.+)$/i);

  if (mUlang) {
    jadwalStr = mUlang[1].trim();
    pesanStr = bersihkanPesanPengingat(mUlang[2]);
    if (!pesanStr) return null;

    const jm = parseJamMenit(jadwalStr, 7);
    if (!jm) return null;
    const jamFmt = `${String(jm.jam).padStart(2, '0')}:${String(jm.menit).padStart(2, '0')}`;

    const mBulan = jadwalStr.match(/\bbulan(?:\s+tanggal\s+(\d{1,2}))?\b/i);
    if (mBulan) {
      const tgl = mBulan[1] ? Math.min(28, Math.max(1, parseInt(mBulan[1], 10))) : 1;
      ulang = { jenis: 'bulanan', tanggal: tgl, jam: jamFmt };
      const now = new Date();
      let cand = new Date(now.getFullYear(), now.getMonth(), tgl, jm.jam, jm.menit, 0, 0);
      if (cand <= now) cand = new Date(now.getFullYear(), now.getMonth() + 1, tgl, jm.jam, jm.menit, 0, 0);
      return {
        aksi: 'tambah',
        pesan: pesanStr,
        jatuhPada: cand.toISOString(),
        ulang,
        ringkasanJadwal: `setiap bulan tanggal ${tgl} jam ${jamFmt}`
      };
    }

    if (/\bhari\s+kerja\b/i.test(jadwalStr)) {
      ulang = { jenis: 'mingguan', hari: [1, 2, 3, 4, 5], jam: jamFmt };
    } else if (/\bhari\b/i.test(jadwalStr) && !/\b(?:senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu)\b/i.test(jadwalStr)) {
      ulang = { jenis: 'harian', jam: jamFmt };
    } else {
      const hariMatches = jadwalStr.match(/\b(?:senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu)\b/gi) || [];
      const hariList = [...new Set(hariMatches.map(parseHari).filter(x => x != null))];
      if (!hariList.length) return null;
      ulang = { jenis: 'mingguan', hari: hariList, jam: jamFmt };
    }

    const now = new Date();
    let best = null;
    for (let add = 0; add <= 7; add++) {
      const cand = new Date(now.getFullYear(), now.getMonth(), now.getDate() + add, jm.jam, jm.menit, 0, 0);
      if (cand <= now) continue;
      if (ulang.jenis === 'harian' || ulang.hari.includes(cand.getDay())) {
        best = cand;
        break;
      }
    }
    if (!best) best = new Date(now.getTime() + 86400000);

    const ketUlang = ulang.jenis === 'harian'
      ? `setiap hari jam ${jamFmt}`
      : `setiap ${ulang.hari.map(h => NAMA_HARI[h]).join(', ')} jam ${jamFmt}`;
    return {
      aksi: 'tambah',
      pesan: pesanStr,
      jatuhPada: best.toISOString(),
      ulang,
      ringkasanJadwal: ketUlang
    };
  }

  const mTanggal = body.match(/^(?:tanggal\s+)?(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember)(?:\s+(\d{4}))?(?:\s+(?:pukul|jam)\s*\d{1,2}(?:[:.]\d{1,2})?(?:\s*(?:pagi|siang|sore|malam|wib))?|\s+(?:pagi|siang|sore|malam))?\s+(?:untuk|agar|supaya|bahwa|:|-)?\s*(.+)$/i);
  if (mTanggal) {
    const tgl = parseInt(mTanggal[1], 10);
    const bln = BULAN_ID[mTanggal[2].toLowerCase()];
    const jm = parseJamMenit(body, 8);
    pesanStr = bersihkanPesanPengingat(mTanggal[4]);
    if (!jm || !pesanStr) return null;
    const now = new Date();
    let thn = mTanggal[3] ? parseInt(mTanggal[3], 10) : now.getFullYear();
    let cand = new Date(thn, bln, tgl, jm.jam, jm.menit, 0, 0);
    if (!mTanggal[3] && cand <= now) cand = new Date(thn + 1, bln, tgl, jm.jam, jm.menit, 0, 0);
    return {
      aksi: 'tambah',
      pesan: pesanStr,
      jatuhPada: cand.toISOString(),
      ulang: null,
      ringkasanJadwal: cand.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    };
  }

  const mHari = body.match(/^(?:hari\s+)?(senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu)(?:\s+(?:pukul|jam)\s*\d{1,2}(?:[:.]\d{1,2})?(?:\s*(?:pagi|siang|sore|malam|wib))?|\s+(?:pagi|siang|sore|malam))?\s+(?:untuk|agar|supaya|bahwa|:|-)?\s*(.+)$/i);
  if (mHari) {
    const targetHari = parseHari(mHari[1]);
    const jm = parseJamMenit(body, 8);
    pesanStr = bersihkanPesanPengingat(mHari[2]);
    if (targetHari == null || !jm || !pesanStr) return null;
    const now = new Date();
    let selisih = (targetHari - now.getDay() + 7) % 7;
    let cand = new Date(now.getFullYear(), now.getMonth(), now.getDate() + selisih, jm.jam, jm.menit, 0, 0);
    if (cand <= now) cand = new Date(now.getFullYear(), now.getMonth(), now.getDate() + selisih + 7, jm.jam, jm.menit, 0, 0);
    return {
      aksi: 'tambah',
      pesan: pesanStr,
      jatuhPada: cand.toISOString(),
      ulang: null,
      ringkasanJadwal: `${NAMA_HARI[targetHari]}, ${cand.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })}`
    };
  }

  const mRelatifHari = body.match(/^(hari\s+ini|besok|lusa)(?:\s+(?:pukul|jam)\s*\d{1,2}(?:[:.]\d{1,2})?(?:\s*(?:pagi|siang|sore|malam|wib))?|\s+(?:pagi|siang|sore|malam))?\s+(?:untuk|agar|supaya|bahwa|:|-)?\s*(.+)$/i);
  if (mRelatifHari) {
    const geser = mRelatifHari[1].toLowerCase() === 'besok' ? 1 : mRelatifHari[1].toLowerCase() === 'lusa' ? 2 : 0;
    const jm = parseJamMenit(body, 8);
    pesanStr = bersihkanPesanPengingat(mRelatifHari[2]);
    if (!jm || !pesanStr) return null;
    const now = new Date();
    let cand = new Date(now.getFullYear(), now.getMonth(), now.getDate() + geser, jm.jam, jm.menit, 0, 0);
    if (geser === 0 && cand <= now) cand = new Date(cand.getTime() + 86400000);
    return {
      aksi: 'tambah',
      pesan: pesanStr,
      jatuhPada: cand.toISOString(),
      ulang: null,
      ringkasanJadwal: cand.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    };
  }

  const mJam = body.match(/^(?:pukul|jam)\s*(\d{1,2})(?:[:.](\d{1,2}))?(?:\s*(pagi|siang|sore|malam|wib))?\s+(?:untuk|agar|supaya|bahwa|:|-)?\s*(.+)$/i);
  if (mJam) {
    const jm = parseJamMenit(body, 8);
    pesanStr = bersihkanPesanPengingat(mJam[4]);
    if (!jm || !pesanStr) return null;
    const now = new Date();
    let cand = new Date(now.getFullYear(), now.getMonth(), now.getDate(), jm.jam, jm.menit, 0, 0);
    if (cand <= now) cand = new Date(cand.getTime() + 86400000);
    return {
      aksi: 'tambah',
      pesan: pesanStr,
      jatuhPada: cand.toISOString(),
      ulang: null,
      ringkasanJadwal: cand.toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' })
    };
  }

  return null;
}

export async function jalankanPerintahPengingat(cmd, { setSibuk, ucapkan }) {
  if (!awan()) {
    const msg = 'Isi kode rahasia Supabase di Pengaturan dulu agar pengingat Telegram bisa disimpan.';
    tambah(msg, 'e');
    await ucapkan(msg, 'bingung');
    return;
  }

  setSibuk(true, 'berpikir', 'Memproses pengingat…');
  try {
    if (cmd.aksi === 'tambah') {
      const r = await rpc('asisten_tambah_pengingat', {
        p_pesan: cmd.pesan,
        p_jatuh_pada: cmd.jatuhPada,
        p_ulang: cmd.ulang
      });
      setSibuk(false);
      const konfirm = r?.catatan
        ? `Pengingat "${cmd.pesan}" disimpan (${cmd.ringkasanJadwal}), namun ${r.catatan}.`
        : `Pengingat "${cmd.pesan}" dipasang untuk ${cmd.ringkasanJadwal}.`;
      tambah('⏰ ' + konfirm, 'a');
      status('Pengingat tersimpan');
      await ucapkan(konfirm, 'senang');
      return;
    }

    if (cmd.aksi === 'daftar') {
      const d = await rpc('asisten_daftar_pengingat');
      const list = Array.isArray(d) ? d : (d?.item || []);
      setSibuk(false);
      if (!list.length) {
        const kosong = 'Tidak ada pengingat aktif saat ini.';
        tambah(kosong, 'a');
        status('Tidak ada pengingat');
        await ucapkan(kosong, 'netral');
        return;
      }
      const baris = list.map((it, idx) => {
        const wkt = it.jatuh_pada ? new Date(it.jatuh_pada).toLocaleString('id-ID', { dateStyle: 'medium', timeStyle: 'short' }) : '';
        const ulg = it.ulang?.jenis ? ` · ${it.ulang.jenis} ${it.ulang.jam || ''}` : '';
        return `${idx + 1}. ${it.pesan} — ${wkt}${ulg}`;
      });
      kartuTeks('Pengingat aktif', baris);
      status(`${list.length} pengingat aktif`);
      await ucapkan(`Anda punya ${list.length} pengingat aktif. Yang terdekat: ${list[0].pesan}.`, 'netral');
      return;
    }

    if (cmd.aksi === 'hapus') {
      const d = await rpc('asisten_hapus_pengingat', { p_kata_kunci: cmd.kataKunci || null });
      setSibuk(false);
      const jumlah = Number(d?.dihapus ?? d?.count ?? 0);
      const msg = jumlah > 0
        ? `Menghapus ${jumlah} pengingat${cmd.kataKunci ? ` terkait "${cmd.kataKunci}"` : ''}.`
        : `Tidak ada pengingat${cmd.kataKunci ? ` dengan kata "${cmd.kataKunci}"` : ''} yang dihapus.`;
      tambah(msg, 'a');
      status(msg);
      await ucapkan(msg, jumlah > 0 ? 'senang' : 'bingung');
    }
  } catch (e) {
    setSibuk(false);
    tambah(e.message, 'e');
    status('Gagal memproses pengingat');
    await ucapkan('Maaf, pengingat belum bisa diproses.', 'bingung');
  }
}
