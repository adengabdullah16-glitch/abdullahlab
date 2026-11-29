import { $, awanLMS, rpcLMS } from './config.js';
import { status, tambah, kartuTeks, HARI_ID, NAMA_HARI } from './ui.js';

export function parsePerintahLMS(teks) {
  const s = teks.trim().replace(/[.!?]+$/g, '').trim();
  const low = s.toLowerCase();

  let m = s.match(/^(?:(?:jadwal|info|kegiatan)\s+(?:kelas|mengajar|ngajar|pelajaran|lms)\s+(?:hari\s+)?(hari\s+ini|besok|lusa|senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu)|(?:kelas|mengajar|ngajar)\s+(?:apa\s+(?:saja\s+)?)?(?:hari\s+)?(hari\s+ini|besok|lusa|senin|selasa|rabu|kamis|jumat|jumaat|sabtu|minggu))$/i);
  if (m) {
    const t = (m[1] || m[2] || '').toLowerCase();
    return { aksi: 'jadwal', targetHari: t === 'jumaat' ? 'jumat' : t };
  }

  if (/^(?:jadwal\s+(?:kelas|mengajar|ngajar|pelajaran|lms)|jadwal\s+saya|jadwal\s+aku|kelas\s+hari\s+ini|mengajar\s+hari\s+ini)$/i.test(low)) {
    return { aksi: 'jadwal', targetHari: 'hari ini' };
  }

  m = s.match(/^(?:ringkas(?:an)?\s+(?:kelas|pertemuan|materi|pelajaran|lms)|rekap\s+(?:kelas|pertemuan|absen|tugas)|status\s+(?:kelas|pertemuan|lms))(?:\s+(?:kelas\s+)?(.+))?$/i);
  if (m) {
    return { aksi: 'kelas', namaKelas: (m[1] || '').trim() };
  }

  return null;
}

function tentukanTanggalTarget(targetHari) {
  const now = new Date();
  const t = (targetHari || 'hari ini').toLowerCase();
  let geser = 0;
  if (t === 'besok') geser = 1;
  else if (t === 'lusa') geser = 2;
  else if (t !== 'hari ini') {
    const idxTarget = HARI_ID.indexOf(t === 'jumaat' ? 'jumat' : t);
    if (idxTarget >= 0) {
      geser = (idxTarget - now.getDay() + 7) % 7;
    }
  }
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + geser);
  const tglIso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const labelHari = t === 'hari ini' ? 'hari ini' : t === 'besok' ? 'besok' : t === 'lusa' ? 'lusa' : `hari ${NAMA_HARI[d.getDay()]}`;
  return { tglIso, labelHari, namaHari: NAMA_HARI[d.getDay()] };
}

export async function jalankanPerintahLMS(cmd, { setSibuk, ucapkan }) {
  if (!awanLMS()) {
    const msg = 'Isi kode rahasia Supabase di Pengaturan dulu untuk melihat data kelas dari LMS.';
    tambah(msg, 'e');
    await ucapkan(msg, 'bingung');
    return;
  }

  setSibuk(true, 'berpikir', 'Memeriksa data LMS…');
  try {
    if (cmd.aksi === 'jadwal') {
      const infoHari = tentukanTanggalTarget(cmd.targetHari);
      const data = await rpcLMS('asisten_lms_jadwal', { p_tanggal: infoHari.tglIso });
      const item = Array.isArray(data) ? data : (data?.jadwal || data?.item || []);
      setSibuk(false);
      if (!item.length) {
        const kosong = `Tidak ada jadwal kelas tercatat untuk ${infoHari.labelHari} (${infoHari.namaHari}).`;
        tambah(kosong, 'a');
        status('Tidak ada jadwal LMS');
        await ucapkan(kosong, 'netral');
        return;
      }
      const baris = item.map((j, i) => {
        const kelas = j.nama_kelas || j.kelas || j.mapel || 'Kelas';
        const jam = j.jam || j.waktu || j.jam_mulai || '';
        const ruang = j.ruang || j.lokasi || '';
        const topik = j.topik || j.materi || '';
        return `${i + 1}. ${kelas}${jam ? ' · ' + jam : ''}${ruang ? ' (' + ruang + ')' : ''}${topik ? ' — ' + topik : ''}`;
      });
      kartuTeks(`Jadwal LMS (${infoHari.labelHari})`, baris);
      status(`${item.length} jadwal LMS`);
      const pertama = item[0];
      const namaPertama = pertama.nama_kelas || pertama.kelas || pertama.mapel || 'kelas';
      const jamPertama = pertama.jam || pertama.waktu || '';
      await ucapkan(`Ada ${item.length} jadwal kelas untuk ${infoHari.labelHari}, dimulai dari ${namaPertama}${jamPertama ? ' jam ' + jamPertama : ''}.`, 'senang');
      return;
    }

    if (cmd.aksi === 'kelas') {
      const data = await rpcLMS('asisten_lms_kelas', { p_kelas: cmd.namaKelas || null });
      const list = Array.isArray(data) ? data : (data?.kelas || data?.item || (data && typeof data === 'object' ? [data] : []));
      setSibuk(false);
      if (!list.length) {
        const kosong = cmd.namaKelas ? `Data kelas "${cmd.namaKelas}" tidak ditemukan di LMS.` : 'Belum ada ringkasan kelas di LMS.';
        tambah(kosong, 'a');
        status('Data LMS kosong');
        await ucapkan(kosong, 'bingung');
        return;
      }
      const baris = [];
      for (const k of list.slice(0, 5)) {
        const nama = k.nama_kelas || k.kelas || k.mapel || 'Kelas';
        const pertemuan = k.pertemuan_terakhir || k.pertemuan || k.topik_terakhir || '';
        const hadir = k.hadir != null && k.total_siswa != null ? `Hadir ${k.hadir}/${k.total_siswa}` : (k.ringkasan_hadir || '');
        const tugas = k.tugas_menunggu != null ? `Tugas masuk: ${k.tugas_menunggu}` : (k.catatan || '');
        baris.push(`${nama}${pertemuan ? ' — ' + pertemuan : ''}`);
        const detail = [hadir, tugas].filter(Boolean).join(' · ');
        if (detail) baris.push('· ' + detail);
      }
      kartuTeks('Ringkasan kelas LMS', baris);
      status('Ringkasan LMS dimuat');
      const utama = list[0];
      const namaUtama = utama.nama_kelas || utama.kelas || utama.mapel || 'kelas';
      await ucapkan(`Ringkasan ${namaUtama} sudah ditampilkan di layar.`, 'netral');
    }
  } catch (e) {
    setSibuk(false);
    tambah(e.message, 'e');
    status('Gagal memuat LMS');
    await ucapkan('Maaf, data kelas dari LMS belum bisa diambil.', 'bingung');
  }
}
