// =========================================================================
// timer.js — timer serbaguna: pasang, jeda, lanjut, tambah, hapus, bip,
//            wake lock. Perintah didaftarkan ke window.__perintahTimer
//            agar form.js bisa memanggil tanpa circular import.
// =========================================================================
import { $, simpanLS, ambilJSON, status } from './dom.js';
import { S } from './state.js';
import { bip, ucapkan } from './suara.js';
import { setEkspresi, aktif } from './wajah.js';
import { MODE } from './mode.js';

const ANGKA = {
  nol: 0, satu: 1, se: 1, dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7,
  delapan: 8, sembilan: 9,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60
};
const SATUAN = '(satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan)';

function kataKeAngka(t){
  return t.toLowerCase()
    .replace(/\bsatu\s+setengah\s+jam\b/g, '90 menit')
    .replace(/\bsetengah\s+jam\b/g, '30 menit')
    .replace(/\bseperempat\s+jam\b/g, '15 menit')
    .replace(/\b(an?|one)\s+hour\s+and\s+a\s+half\b/g, '90 minutes')
    .replace(/\bhalf\s+an?\s+hour\b/g, '30 minutes')
    .replace(new RegExp(`\\b(se|${SATUAN.slice(1, -1)})\\s*puluh(?:\\s+${SATUAN})?\\b`, 'g'),
      (_, a, b) => String((ANGKA[a] ?? 1) * 10 + (b ? ANGKA[b] : 0)))
    .replace(new RegExp(`\\b(se|${SATUAN.slice(1, -1)})\\s*belas\\b`, 'g'),
      (_, a) => String(10 + (ANGKA[a] ?? 1)))
    .replace(/\bsepuluh\b/g, '10').replace(/\bsebelas\b/g, '11')
    .replace(/\b(nol|satu|dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|one|two|three|four|five|six|seven|eight|nine|ten|fifteen|twenty|thirty|forty|fifty|sixty)\b/g,
      w => String(ANGKA[w]))
    .replace(/\b(a|an)\s+(minute|hour)\b/g, '1 $2')
    .replace(/(\d),(\d)/g, '$1.$2');
}

const POLA_DURASI = /(\d+(?:\.\d+)?)\s*(jam|j|hours?|hrs?|menit|mnt|minutes?|mins?|detik|dtk|seconds?|secs?)\b/g;

function uraiDurasi(t){
  let det = 0;
  for (const m of kataKeAngka(t).matchAll(POLA_DURASI)) {
    const n = parseFloat(m[1]), u = m[2];
    det += /^(jam|j|hour|hours|hr|hrs)$/.test(u) ? n * 3600
         : /^(menit|mnt|minute|minutes|min|mins)$/.test(u) ? n * 60
         : n;
  }
  return Math.round(det);
}

function labelTimer(t){
  const l = kataKeAngka(t).replace(POLA_DURASI, ' ')
    .replace(/\b(tolong|dong|ya|yah|deh|pasang|pasangkan|setel|set|buat|buatkan|bikin|bikinin|nyalakan|aktifkan|mulai|start|timer|hitung mundur|countdown|ingatkan|saya|aku|lagi|selama|untuk|buat|a|for|please|me|the)\b/g, ' ')
    .replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  return (l.charAt(0).toUpperCase() + l.slice(1)).slice(0, 40) || 'Timer';
}

const fmtSisa = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), d = s % 60;
  return h ? `${h}:${String(m).padStart(2,'0')}:${String(d).padStart(2,'0')}`
           : `${String(m).padStart(2,'0')}:${String(d).padStart(2,'0')}`;
};

function ucapDurasi(det, en){
  const h = Math.floor(det / 3600), m = Math.floor(det % 3600 / 60), d = det % 60, b = [];
  if (en) {
    if (h) b.push(h + (h > 1 ? ' hours' : ' hour'));
    if (m) b.push(m + (m > 1 ? ' minutes' : ' minute'));
    if (d) b.push(d + (d > 1 ? ' seconds' : ' second'));
    return b.join(' ') || '0 seconds';
  }
  if (h) b.push(h + ' jam');
  if (m) b.push(m + ' menit');
  if (d) b.push(d + ' detik');
  return b.join(' ') || '0 detik';
}

const sisaMs = t => t.sisa != null ? t.sisa : t.akhir - Date.now();

function simpanTimer(){ simpanLS('timers', JSON.stringify(S.timers)); }

// ===== Gambar ulang daftar timer di DOM =====
function gambarTimer(){
  const box = $('timers');
  if (!box) return;
  box.replaceChildren();
  for (const t of S.timers) {
    const el = document.createElement('div');
    el.className = 'tmr' + (t.sisa != null ? ' jeda' : '') + (t.bunyi ? ' bunyi' : '');
    const lbl = document.createElement('div');
    lbl.className = 'lbl';
    lbl.textContent = '⏱ ' + t.label +
      (t.selesaiPada && !t.bunyi
        ? ' · selesai ' + new Date(t.selesaiPada).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })
        : t.sisa != null ? ' · dijeda' : '');
    const w = document.createElement('div');
    w.className = 'wkt';
    w.dataset.id = t.id;
    w.textContent = t.selesaiPada ? 'Selesai!' : fmtSisa(sisaMs(t));
    const tbl = document.createElement('div');
    tbl.className = 'tbl';
    const tombol = (isi, judul, fn, alt = true) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = isi;
      b.title = judul;
      b.setAttribute('aria-label', judul);
      if (alt) b.className = 'alt';
      b.onclick = fn;
      return b;
    };
    if (t.selesaiPada) {
      tbl.append(tombol('Matikan', 'Matikan timer', () => hapusTimer(t.id), false));
    } else {
      tbl.append(tombol(t.sisa != null ? '▶' : '❚❚',
        t.sisa != null ? 'Lanjutkan' : 'Jeda', () => jedaTimer(t.id)));
      tbl.append(tombol('+1', 'Tambah 1 menit', () => tambahTimer(t.id, 60)));
      tbl.append(tombol('✕', 'Batalkan timer', () => hapusTimer(t.id)));
    }
    const prg = document.createElement('div');
    prg.className = 'prg';
    const i = document.createElement('i');
    i.dataset.id = t.id;
    i.style.width = t.selesaiPada ? '100%' : (100 - Math.max(0, sisaMs(t)) / (t.total * 1000) * 100).toFixed(1) + '%';
    prg.appendChild(i);
    el.append(lbl, w, tbl, prg);
    box.appendChild(el);
  }
  aturDetak();
}

function aturDetak(){
  const jalan = S.timers.some(t => !t.selesaiPada && t.sisa == null);
  if (jalan && !S.detakTimer) S.detakTimer = setInterval(detikTimer, 250);
  if (!jalan && S.detakTimer) { clearInterval(S.detakTimer); S.detakTimer = null; }
  jagaLayar(S.timers.some(t => !t.selesaiPada || t.bunyi));
}

function detikTimer(){
  let berubah = false;
  for (const t of S.timers) {
    if (t.selesaiPada || t.sisa != null) continue;
    const ms = sisaMs(t);
    const w = document.querySelector(`.tmr .wkt[data-id="${t.id}"]`);
    const i = document.querySelector(`.tmr .prg i[data-id="${t.id}"]`);
    if (w) w.textContent = fmtSisa(ms);
    if (i) i.style.width = (100 - Math.max(0, ms) / (t.total * 1000) * 100).toFixed(1) + '%';
    if (ms <= 0) {
      t.selesaiPada = Date.now();
      t.bunyi = true;
      berubah = true;
      timerSelesai(t);
    }
  }
  if (berubah) { simpanTimer(); gambarTimer(); }
}

async function jagaLayar(perlu){
  try {
    if (perlu && !S.kunciLayar && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      S.kunciLayar = await navigator.wakeLock.request('screen');
      S.kunciLayar.addEventListener('release', () => { S.kunciLayar = null; });
    } else if (!perlu && S.kunciLayar) {
      await S.kunciLayar.release();
      S.kunciLayar = null;
    }
  } catch(e) { S.kunciLayar = null; }
}

// ===== Aksi timer =====
export function pasangTimer(label, totalDetik){
  const total = Math.max(1, Math.round(totalDetik));
  const t = {
    id: Date.now() + Math.random(),
    label: label || 'Timer',
    total,
    akhir: Date.now() + total * 1000,
    sisa: null,
    bunyi: false,
    selesaiPada: null
  };
  S.timers.push(t);
  simpanTimer();
  gambarTimer();
  return t;
}

export function jedaTimer(id){
  const t = S.timers.find(x => x.id === id);
  if (!t || t.selesaiPada) return;
  if (t.sisa != null) {
    // lanjutkan
    t.akhir = Date.now() + t.sisa;
    t.sisa = null;
  } else {
    // jeda
    t.sisa = Math.max(0, t.akhir - Date.now());
  }
  simpanTimer();
  gambarTimer();
}

export function lanjutTimer(id){
  const t = S.timers.find(x => x.id === id);
  if (!t || t.sisa == null) return;
  t.akhir = Date.now() + t.sisa;
  t.sisa = null;
  simpanTimer();
  gambarTimer();
}

export function tambahTimer(id, detik){
  const t = S.timers.find(x => x.id === id);
  if (!t) return;
  if (t.selesaiPada) {
    // timer sudah selesai → hidupkan lagi dengan durasi tambahan
    t.selesaiPada = null;
    t.bunyi = false;
    t.total = detik;
    t.akhir = Date.now() + detik * 1000;
    t.sisa = null;
  } else if (t.sisa != null) {
    t.sisa += detik * 1000;
  } else {
    t.akhir += detik * 1000;
  }
  simpanTimer();
  gambarTimer();
}

export function hapusTimer(id){
  S.timers = S.timers.filter(t => t.id !== id);
  simpanTimer();
  if (!S.timers.some(t => t.bunyi)) hentikanBunyi();
  gambarTimer();
}

function hentikanBunyi(){
  clearInterval(S.bunyiTimer);
  S.bunyiTimer = null;
}

function timerSelesai(t){
  aktif();
  setEkspresi('kaget');
  const en = MODE[S.mode].lang === 'en';
  let n = 0;
  clearInterval(S.bunyiTimer);
  bip();
  S.bunyiTimer = setInterval(() => {
    if (!S.timers.some(x => x.bunyi) || ++n > 30) { hentikanBunyi(); return; }
    if (!S.bicara && !S.mendengar) bip();
  }, 2000);
  // Ucapkan pengumuman satu kali
  const pesan = en ? `Timer ${t.label} is done.` : `Timer ${t.label} sudah selesai.`;
  setTimeout(() => { if (!S.bicara && !S.mendengar) ucapkan(pesan, 'kaget'); }, 800);
}

// ===== Perintah timer =====
function daftarTimer(){
  if (!S.timers.length) return 'Tidak ada timer aktif.';
  return S.timers.map(t => {
    if (t.selesaiPada) return `• ${t.label}: selesai`;
    if (t.sisa != null) return `• ${t.label}: dijeda, sisa ${fmtSisa(t.sisa)}`;
    return `• ${t.label}: sisa ${fmtSisa(sisaMs(t))}`;
  }).join('\n');
}

// Deteksi perintah timer dari teks. Kembalikan true bila tertangani.
function perintahTimer(t){
  const en = MODE[S.mode].lang === 'en';
  const s = t.toLowerCase().trim();

  // "sisa timer" / "daftar timer"
  if (/^(sisa|daftar|list)\s+timer/i.test(s) || /^timer(s)?\s+(status|list|sisa)$/i.test(s)) {
    const d = daftarTimer();
    import('./dom.js').then(m => m.tambah('⏱ ' + d.replace(/\n/g, '\n⏱ '), 'n'));
    ucapkan(en ? 'Here are your timers.' : 'Ini daftar timer Anda.', 'netral');
    return true;
  }

  // "batalkan semua timer"
  if (/^(batalkan|hapus|stop|cancel)\s+semua\s+timer/i.test(s)) {
    S.timers = [];
    simpanTimer(); hentikanBunyi(); gambarTimer();
    import('./dom.js').then(m => m.tambah('⏱ Semua timer dibatalkan', 'n'));
    ucapkan(en ? 'All timers cancelled.' : 'Semua timer dibatalkan.', 'netral');
    return true;
  }

  // "jeda timer" / "lanjutkan timer"
  if (/^(jeda|pause)\s+timer/i.test(s)) {
    const aktifT = S.timers.find(x => !x.selesaiPada && x.sisa == null);
    if (aktifT) jedaTimer(aktifT.id);
    ucapkan(en ? 'Timer paused.' : 'Timer dijeda.', 'netral');
    return true;
  }
  if (/^(lanjut|lanjutkan|resume|continue)\s+timer/i.test(s)) {
    const jedaT = S.timers.find(x => x.sisa != null);
    if (jedaT) lanjutTimer(jedaT.id);
    ucapkan(en ? 'Timer resumed.' : 'Timer dilanjutkan.', 'netral');
    return true;
  }

  // "tambah N menit"
  const mt = s.match(/^(tambah|add)\s+(\d+(?:[.,]\d+)?)\s*(menit|mnt|minute|minutes|min|mins|detik|dtk|seconds?|secs?|jam|j|hours?)\b/i);
  if (mt) {
    const n = parseFloat(mt[2].replace(',', '.'));
    const u = mt[3].toLowerCase();
    const det = /^(jam|j|hour|hours)$/.test(u) ? n * 3600
              : /^(menit|mnt|minute|minutes|min|mins)$/.test(u) ? n * 60
              : n;
    const aktifT = S.timers.find(x => !x.selesaiPada);
    if (aktifT) tambahTimer(aktifT.id, det);
    ucapkan(en ? 'Added ' + ucapDurasi(det, true) + '.' : 'Ditambah ' + ucapDurasi(det, false) + '.', 'netral');
    return true;
  }

  // "batalkan timer" (satu)
  if (/^(batalkan|hapus|stop|cancel)\s+timer/i.test(s)) {
    const aktifT = S.timers.find(x => !x.selesaiPada) || S.timers[0];
    if (aktifT) hapusTimer(aktifT.id);
    ucapkan(en ? 'Timer cancelled.' : 'Timer dibatalkan.', 'netral');
    return true;
  }

  // "timer 10 menit masak mie" / "pasang timer setengah jam"
  const m = s.match(/^(?:tolong\s+)?(?:pasang|pasangkan|setel|set|buat|buatkan|bikin|bikinin|nyalakan|aktifkan|mulai|start|timer|hitung mundur|countdown)?\s*(.*?timer.*)$/i)
          || s.match(/^(?:tolong\s+)?(?:pasang|pasangkan|setel|set|buat|buatkan|bikin|bikinin|nyalakan|aktifkan|mulai|start)\s+(?:timer|hitung mundur|countdown)\s+(.*)$/i)
          || s.match(/^(?:timer|hitung mundur|countdown)\s+(.*)$/i);
  if (m) {
    const det = uraiDurasi(s);
    if (det > 0) {
      const label = labelTimer(s);
      const t = pasangTimer(label, det);
      import('./dom.js').then(x => x.tambah('⏱ Timer dipasang: ' + label + ' (' + fmtSisa(det * 1000) + ')', 'n'));
      ucapkan(en ? `Timer set for ${ucapDurasi(det, true)}.` : `Timer ${ucapDurasi(det, false)} dipasang.`, 'senang');
      return true;
    }
  }
  return false;
}

// ===== Restore dari localStorage saat boot =====
export function mulaiTimer(){
  S.timers = ambilJSON('timers', []);
  // Timer yang sudah lewat saat halaman ditutup → tandai selesai
  for (const t of S.timers) {
    if (t.sisa == null && !t.selesaiPada && t.akhir <= Date.now()) {
      t.selesaiPada = Date.now();
      t.bunyi = false;
    }
  }
  gambarTimer();
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { detikTimer(); aturDetak(); }
  });
  // Daftarkan ke hook form.js
  window.__perintahTimer = perintahTimer;
}

// Auto-start saat modul di-import
mulaiTimer();
