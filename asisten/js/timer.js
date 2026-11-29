import { $ } from './config.js';
import { status, tambah } from './ui.js';

const ANGKA_ID = {
  nol: 0, satu: 1, se: 1, setengah: .5, dua: 2, tiga: 3, empat: 4,
  lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10,
  sebelas: 11, 'dua belas': 12, 'tiga belas': 13, 'empat belas': 14,
  'lima belas': 15, 'enam belas': 16, 'tujuh belas': 17, 'delapan belas': 18,
  'sembilan belas': 19, 'dua puluh': 20, 'tiga puluh': 30, 'empat puluh': 40,
  'lima puluh': 50, 'enam puluh': 60, 'seratus': 100
};

let timers = [];
let tmrSeq = 0;
let wakeLock = null;
let alarmCtx = null, alarmTimer = null;
let ucapkanFn = async () => {};

function kataKeAngka(s) {
  s = s.toLowerCase().trim().replace(/\s+/g, ' ');
  if (/^\d+(?:[.,]\d+)?$/.test(s)) return parseFloat(s.replace(',', '.'));
  if (ANGKA_ID[s] != null) return ANGKA_ID[s];
  let m = s.match(/^(dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)\s+puluh(?:\s+([a-z]+))?$/);
  if (m) return ANGKA_ID[m[1] + ' puluh'] + (m[2] ? (ANGKA_ID[m[2]] || 0) : 0);
  m = s.match(/^(se)?belas$/);
  if (m) return 10 + (ANGKA_ID[s.replace(' belas', '')] || 0);
  return null;
}

function parseDurasi(teks) {
  let s = teks.toLowerCase().trim();
  s = s.replace(/\b(setengah)\s+(jam|menit|detik)\b/g, (_, a, b) => `0.5 ${b}`);
  s = s.replace(/\b(seperempat)\s+(jam)\b/g, '0.25 jam');
  s = s.replace(/\b(se|satu)\s+(jam|menit|detik)\b/g, (_, __, b) => `1 ${b}`);

  let detik = 0, cocok = false;
  const re = /(\d+(?:[.,]\d+)?|dua\s+puluh\s+[a-z]+|tiga\s+puluh\s+[a-z]+|empat\s+puluh\s+[a-z]+|lima\s+puluh\s+[a-z]+|[a-z]+\s+puluh|[a-z]+\s+belas|[a-z]+)\s*(jam|j|menit|mnt|m|detik|dtk|d)\b/g;
  let m;
  while ((m = re.exec(s)) !== null) {
    const n = kataKeAngka(m[1]);
    if (n == null || !(n > 0)) continue;
    cocok = true;
    const sat = m[2];
    if (sat === 'jam' || sat === 'j') detik += n * 3600;
    else if (sat === 'menit' || sat === 'mnt' || sat === 'm') detik += n * 60;
    else detik += n;
  }
  if (!cocok) {
    m = s.match(/^(\d+(?:[.,]\d+)?)$/);
    if (m) { detik = parseFloat(m[1].replace(',', '.')) * 60; cocok = true; }
  }
  detik = Math.round(detik);
  return detik > 0 ? detik : null;
}

function bersihkanLabelTimer(s) {
  return s
    .replace(/^(?:untuk|buat|soal|tentang|mengenai|keperluan|urutan)\s+/i, '')
    .replace(/\b(?:selama|lagi|deh|dong|ya|yah|please|timer)\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
}

export function parsePerintahTimer(teks) {
  const s = teks.trim().replace(/[.!?]+$/g, '').trim();
  const low = s.toLowerCase();

  if (/^(?:matikan|hentikan|stop|diamkan|bisukan)\s+(?:alarm|bunyi\s*timer|timer)(?:\s+(.+))?$/i.test(low)) {
    const m = low.match(/^(?:matikan|hentikan|stop|diamkan|bisukan)\s+(?:alarm|bunyi\s*timer|timer)(?:\s+(.+))?$/i);
    return { aksi: 'matikan_alarm', label: bersihkanLabelTimer(m?.[1] || '') };
  }
  if (/^(?:batalkan|batal|hapus|cancel)\s+(?:semua\s+)?timer(?:\s+(.+))?$/i.test(low)) {
    const m = low.match(/^(?:batalkan|batal|hapus|cancel)\s+(?:semua\s+)?timer(?:\s+(.+))?$/i);
    const semua = /\bsemua\b/i.test(low) || !(m?.[1] || '').trim();
    return { aksi: semua ? 'batal_semua' : 'batal', label: bersihkanLabelTimer(m?.[1] || '') };
  }
  if (/^(?:jeda|pause|tahan)\s+timer(?:\s+(.+))?$/i.test(low)) {
    const m = low.match(/^(?:jeda|pause|tahan)\s+timer(?:\s+(.+))?$/i);
    return { aksi: 'jeda', label: bersihkanLabelTimer(m?.[1] || '') };
  }
  if (/^(?:lanjutkan|lanjut|resume|mulai\s+lagi)\s+timer(?:\s+(.+))?$/i.test(low)) {
    const m = low.match(/^(?:lanjutkan|lanjut|resume|mulai\s+lagi)\s+timer(?:\s+(.+))?$/i);
    return { aksi: 'lanjut', label: bersihkanLabelTimer(m?.[1] || '') };
  }
  if (/^(?:tambah|tambahin|perpanjang)\s+(?:waktu\s+)?timer(?:\s+(.+))?$/i.test(low)) {
    const m = low.match(/^(?:tambah|tambahin|perpanjang)\s+(?:waktu\s+)?timer(?:\s+(.+))?$/i);
    const sisaTeks = m?.[1] || '';
    const dur = parseDurasi(sisaTeks);
    const lbl = bersihkanLabelTimer(sisaTeks.replace(/(\d+(?:[.,]\d+)?|[a-z]+)\s*(jam|j|menit|mnt|m|detik|dtk|d)\b/gi, ' '));
    return { aksi: 'tambah', detik: dur || 60, label: lbl };
  }
  if (/^(?:sisa\s+(?:waktu\s+)?timer|cek\s+timer|status\s+timer|daftar\s+timer|timer\s+(?:tinggal\s+)?berapa(?:\s+lama)?)$/i.test(low)) {
    return { aksi: 'sisa' };
  }

  let m = s.match(/^(?:pasang(?:kan)?|buat(?:kan)?|setel|atur|mulai(?:kan)?|nyalakan|hitung\s+mundur)\s+timer(?:\s+(.*))?$/i);
  let rest = '', labelAwal = '';
  if (m) {
    rest = (m[1] || '').trim();
  } else {
    m = s.match(/^timer(?:\s+(.*))?$/i);
    if (m) {
      rest = (m[1] || '').trim();
    } else {
      m = s.match(/^(?:ingatkan(?:\s+saya)?|beri\s+tahu|kasih\s+tahu|bunyikan|alarm)\s+(?:dalam\s+(?:waktu\s+)?)?(.+?\b(?:jam|menit|detik)\b(?:\s+lagi)?)\s+(?:untuk\s+|soal\s+|tentang\s+)?(.+)$/i);
      if (m) {
        rest = m[1];
        labelAwal = m[2];
      }
    }
  }
  if (!rest && !labelAwal) return null;

  const detik = parseDurasi(rest);
  if (!detik) return null;

  let lbl = labelAwal || rest;
  if (!labelAwal) {
    lbl = lbl
      .replace(/^(?:selama|waktu|sekitar)\s+/i, '')
      .replace(/(\d+(?:[.,]\d+)?|dua\s+puluh\s+[a-z]+|tiga\s+puluh\s+[a-z]+|empat\s+puluh\s+[a-z]+|lima\s+puluh\s+[a-z]+|[a-z]+\s+puluh|[a-z]+\s+belas|[a-z]+)\s*(jam|j|menit|mnt|m|detik|dtk|d)\b/gi, ' ')
      .replace(/\b(?:lagi|deh|dong|ya|yah)\b/gi, ' ');
  }
  return { aksi: 'buat', detik, label: bersihkanLabelTimer(lbl) || 'Timer' };
}

function formatDurasi(totalDetik) {
  const d = Math.max(0, Math.ceil(totalDetik));
  const j = Math.floor(d / 3600);
  const m = Math.floor((d % 3600) / 60);
  const s = d % 60;
  if (j > 0) return `${j}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDurasiLisan(totalDetik) {
  const d = Math.max(1, Math.round(totalDetik));
  const j = Math.floor(d / 3600);
  const m = Math.floor((d % 3600) / 60);
  const s = d % 60;
  const bagian = [];
  if (j) bagian.push(`${j} jam`);
  if (m) bagian.push(`${m} menit`);
  if (s && !j) bagian.push(`${s} detik`);
  return bagian.join(' ') || '0 detik';
}

function sisaDetikTimer(t) {
  if (t.selesai) return 0;
  if (t.jeda) return Math.max(0, t.sisaSaatJeda);
  return Math.max(0, (t.akhir - performance.now()) / 1000);
}

async function perbaruiWakeLock() {
  const perlu = timers.some(t => !t.selesai && !t.jeda);
  try {
    if (perlu && 'wakeLock' in navigator && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!perlu && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (e) {}
}

function bunyiBipSekali() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!alarmCtx) alarmCtx = new AC();
    if (alarmCtx.state === 'suspended') alarmCtx.resume();
    const now = alarmCtx.currentTime;
    [0, .22, .44].forEach(off => {
      const osc = alarmCtx.createOscillator();
      const gain = alarmCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now + off);
      gain.gain.setValueAtTime(.001, now + off);
      gain.gain.exponentialRampToValueAtTime(.22, now + off + .02);
      gain.gain.exponentialRampToValueAtTime(.0001, now + off + .16);
      osc.connect(gain);
      gain.connect(alarmCtx.destination);
      osc.start(now + off);
      osc.stop(now + off + .17);
    });
  } catch (e) {}
}

function mulaiAlarmTimer(t) {
  t.selesai = true;
  bunyiBipSekali();
  if (!alarmTimer) {
    alarmTimer = setInterval(() => {
      if (!timers.some(x => x.selesai)) {
        clearInterval(alarmTimer);
        alarmTimer = null;
        return;
      }
      bunyiBipSekali();
    }, 1800);
  }
  perbaruiWakeLock();
  renderTimers();
  tambah(`⏰ Timer "${t.label}" selesai!`, 'a');
  status(`Timer "${t.label}" selesai`);
  ucapkanFn(`Waktu habis untuk timer ${t.label}.`, 'senang');
}

function hentikanAlarmSemua(labelCocok = '') {
  const target = timers.filter(t => t.selesai && (!labelCocok || t.label.toLowerCase().includes(labelCocok.toLowerCase())));
  const daftar = target.length ? target : timers.filter(t => t.selesai);
  if (!daftar.length) return false;
  for (const t of daftar) timers = timers.filter(x => x.id !== t.id);
  if (!timers.some(x => x.selesai) && alarmTimer) {
    clearInterval(alarmTimer);
    alarmTimer = null;
  }
  perbaruiWakeLock();
  renderTimers();
  return true;
}

export function renderTimers() {
  const box = $('timers');
  if (!timers.length) {
    box.replaceChildren();
    return;
  }
  box.replaceChildren();
  for (const t of timers) {
    const sisa = sisaDetikTimer(t);
    const persen = t.total > 0 ? (sisa / t.total) * 100 : 0;
    const card = document.createElement('div');
    card.className = 'tmr' + (t.jeda ? ' jeda' : '') + (t.selesai ? ' bunyi' : '');

    const lbl = document.createElement('div');
    lbl.className = 'lbl';
    lbl.textContent = t.label;

    const wkt = document.createElement('div');
    wkt.className = 'wkt';
    wkt.textContent = formatDurasi(sisa);

    const tbl = document.createElement('div');
    tbl.className = 'tbl';

    if (t.selesai) {
      const bStop = document.createElement('button');
      bStop.type = 'button';
      bStop.textContent = 'Matikan';
      bStop.onclick = () => hentikanAlarmSemua();
      tbl.appendChild(bStop);
    } else {
      const bJeda = document.createElement('button');
      bJeda.type = 'button';
      bJeda.className = 'alt';
      bJeda.textContent = t.jeda ? 'Lanjut' : 'Jeda';
      bJeda.onclick = () => {
        if (t.jeda) {
          t.jeda = false;
          t.akhir = performance.now() + t.sisaSaatJeda * 1000;
        } else {
          t.sisaSaatJeda = sisaDetikTimer(t);
          t.jeda = true;
        }
        perbaruiWakeLock();
        renderTimers();
      };

      const bPlus = document.createElement('button');
      bPlus.type = 'button';
      bPlus.className = 'alt';
      bPlus.textContent = '+1m';
      bPlus.onclick = () => {
        t.total += 60;
        if (t.jeda) t.sisaSaatJeda += 60;
        else t.akhir += 60000;
        renderTimers();
      };

      const bBatal = document.createElement('button');
      bBatal.type = 'button';
      bBatal.className = 'alt';
      bBatal.textContent = '✕';
      bBatal.setAttribute('aria-label', 'Batalkan timer');
      bBatal.onclick = () => {
        timers = timers.filter(x => x.id !== t.id);
        perbaruiWakeLock();
        renderTimers();
      };

      tbl.append(bJeda, bPlus, bBatal);
    }

    const prg = document.createElement('div');
    prg.className = 'prg';
    const bar = document.createElement('i');
    bar.style.width = persen.toFixed(1) + '%';
    prg.appendChild(bar);

    card.append(lbl, wkt, tbl, prg);
    box.appendChild(card);
  }
}

function cariTimerTarget(label = '') {
  const aktif = timers.filter(t => !t.selesai);
  if (!aktif.length) return null;
  if (label) {
    const cocok = aktif.find(t => t.label.toLowerCase().includes(label.toLowerCase()));
    if (cocok) return cocok;
  }
  return aktif[aktif.length - 1];
}

export async function jalankanPerintahTimer(cmd) {
  if (cmd.aksi === 'buat') {
    hentikanAlarmSemua();
    const id = ++tmrSeq;
    const t = {
      id,
      label: cmd.label || 'Timer',
      total: cmd.detik,
      akhir: performance.now() + cmd.detik * 1000,
      sisaSaatJeda: cmd.detik,
      jeda: false,
      selesai: false
    };
    timers.push(t);
    perbaruiWakeLock();
    renderTimers();
    const lisan = formatDurasiLisan(cmd.detik);
    const pesan = `Timer "${t.label}" dipasang untuk ${lisan}.`;
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, 'senang');
    return;
  }

  if (cmd.aksi === 'matikan_alarm') {
    const ok = hentikanAlarmSemua(cmd.label);
    const pesan = ok ? 'Alarm timer dimatikan.' : 'Tidak ada alarm timer yang sedang berbunyi.';
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, ok ? 'netral' : 'bingung');
    return;
  }

  if (cmd.aksi === 'batal_semua') {
    const ada = timers.length > 0;
    timers = [];
    if (alarmTimer) { clearInterval(alarmTimer); alarmTimer = null; }
    perbaruiWakeLock();
    renderTimers();
    const pesan = ada ? 'Semua timer dibatalkan.' : 'Tidak ada timer aktif.';
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, ada ? 'netral' : 'bingung');
    return;
  }

  if (cmd.aksi === 'batal') {
    const t = cariTimerTarget(cmd.label);
    if (!t) {
      const pesan = 'Tidak ada timer aktif yang cocok untuk dibatalkan.';
      tambah(pesan, 'a');
      await ucapkanFn(pesan, 'bingung');
      return;
    }
    timers = timers.filter(x => x.id !== t.id);
    perbaruiWakeLock();
    renderTimers();
    const pesan = `Timer "${t.label}" dibatalkan.`;
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, 'netral');
    return;
  }

  if (cmd.aksi === 'jeda') {
    const t = cariTimerTarget(cmd.label);
    if (!t || t.jeda) {
      const pesan = 'Tidak ada timer yang sedang berjalan untuk dijeda.';
      tambah(pesan, 'a');
      await ucapkanFn(pesan, 'bingung');
      return;
    }
    t.sisaSaatJeda = sisaDetikTimer(t);
    t.jeda = true;
    perbaruiWakeLock();
    renderTimers();
    const pesan = `Timer "${t.label}" dijeda.`;
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, 'netral');
    return;
  }

  if (cmd.aksi === 'lanjut') {
    const t = cariTimerTarget(cmd.label);
    if (!t || !t.jeda) {
      const pesan = 'Tidak ada timer yang sedang dijeda.';
      tambah(pesan, 'a');
      await ucapkanFn(pesan, 'bingung');
      return;
    }
    t.jeda = false;
    t.akhir = performance.now() + t.sisaSaatJeda * 1000;
    perbaruiWakeLock();
    renderTimers();
    const pesan = `Timer "${t.label}" dilanjutkan.`;
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, 'senang');
    return;
  }

  if (cmd.aksi === 'tambah') {
    const t = cariTimerTarget(cmd.label);
    if (!t) {
      const pesan = 'Tidak ada timer aktif untuk ditambah waktunya.';
      tambah(pesan, 'a');
      await ucapkanFn(pesan, 'bingung');
      return;
    }
    t.total += cmd.detik;
    if (t.jeda) t.sisaSaatJeda += cmd.detik;
    else t.akhir += cmd.detik * 1000;
    renderTimers();
    const pesan = `Timer "${t.label}" ditambah ${formatDurasiLisan(cmd.detik)}.`;
    tambah(pesan, 'a');
    status(pesan);
    await ucapkanFn(pesan, 'senang');
    return;
  }

  if (cmd.aksi === 'sisa') {
    const aktif = timers.filter(t => !t.selesai);
    if (!aktif.length) {
      const pesan = 'Tidak ada timer yang sedang berjalan.';
      tambah(pesan, 'a');
      await ucapkanFn(pesan, 'netral');
      return;
    }
    const ringkas = aktif.map(t => `${t.label} tinggal ${formatDurasiLisan(sisaDetikTimer(t))}${t.jeda ? ' (dijeda)' : ''}`).join(', ');
    const pesan = 'Timer aktif: ' + ringkas + '.';
    tambah(pesan, 'a');
    await ucapkanFn(pesan, 'netral');
  }
}

export function initTimer({ ucapkan }) {
  ucapkanFn = ucapkan;
  setInterval(() => {
    if (!timers.length) return;
    let adaPerubahan = false;
    for (const t of timers) {
      if (!t.selesai && !t.jeda && sisaDetikTimer(t) <= 0) {
        mulaiAlarmTimer(t);
        return;
      }
      if (!t.selesai && !t.jeda) adaPerubahan = true;
    }
    if (adaPerubahan) renderTimers();
  }, 250);

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') perbaruiWakeLock();
  });
}
