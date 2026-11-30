// =========================================================================
// wajah.js — SVG wajah: ekspresi, kedip, menguap, tidur, interaksi pointer.
// Semua animasi berbasis requestAnimationFrame lewat loop().
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';

const EKSPRESI = {
  netral:  { smile:  .35, alis: 0,  alisMiring: 0,  lihat: [0, 0]  },
  senang:  { smile: 1,    alis: -5, alisMiring: 0,  lihat: [0, 0]  },
  berpikir:{ smile: 0,    alis: -3, alisMiring: 6,  lihat: [4, -5] },
  bingung: { smile: -.3,  alis: 0,  alisMiring: -7, lihat: [-3, 0] },
  sedih:   { smile: -.8,  alis: 3,  alisMiring: -5, lihat: [0, 4]  },
  kaget:   { smile: 0,    alis: -9, alisMiring: 0,  lihat: [0, 0]  },
  dengar:  { smile: .5,   alis: -4, alisMiring: 0,  lihat: [0, -2] }
};

const GERAK = !matchMedia('(prefers-reduced-motion: reduce)').matches;

// Ekspresi yang dipakai untuk tag AI ([netral], [senang], …).
export function setEkspresi(n){ S.ekspresi = EKSPRESI[n] ? n : 'netral'; }

// Ambil objek ekspresi aktif.
const eksAktif = () => EKSPRESI[S.ekspresi];

// ===== Gambar ulang SVG untuk satu frame =====
function gambar(t){
  const eks = eksAktif();
  // menguap: mulut terbuka pelan, mata hampir tertutup, alis naik
  const uap = S.menguapSejak ? Math.min(1, (t - S.menguapSejak) / 2600) : 0;
  const kuatUap = uap ? Math.sin(uap * Math.PI) : 0;
  if (uap >= 1) S.menguapSejak = 0;

  const y = 134, s = eks.smile * (1 - kuatUap), o = Math.max(S.buka, kuatUap * 1.1);
  const lebar = 30 + (eks === EKSPRESI.kaget ? -10 : 0) - kuatUap * 12;
  const x1 = 100 - lebar, x2 = 100 + lebar, ujung = y - s * 8;
  const atas = y + s * 6 - o * 3 - kuatUap * 6, bawah = y + s * 16 + o * 26 + 3;
  $('mulut').setAttribute('d', `M${x1} ${ujung} Q100 ${atas} ${x2} ${ujung} Q100 ${bawah} ${x1} ${ujung} Z`);

  const a = eks.alis - kuatUap * 6 + (S.keadaan === 'tidur' ? 4 : 0), m = eks.alisMiring;
  $('alisL').setAttribute('d', `M54 ${64 + a + m} Q70 ${56 + a} 86 ${64 + a - m}`);
  $('alisR').setAttribute('d', `M114 ${64 + a - m} Q130 ${56 + a} 146 ${64 + a + m}`);

  const lx = eks.lihat[0] + S.mataX, ly = eks.lihat[1] + S.mataY;
  const tutup = Math.max(.06, Math.min(S.kedip, S.kantuk, 1 - kuatUap * .85));
  for (const [id, cx] of [['L', 70], ['R', 130]]) {
    $('pup' + id).setAttribute('cx', cx + lx);
    $('pup' + id).setAttribute('cy', 88 + ly);
    $('kilau' + id).setAttribute('cx', cx + 3 + lx * .8);
    $('kilau' + id).setAttribute('cy', 85 + ly * .8);
    $('mata' + id).setAttribute('transform', `translate(0 ${86 * (1 - tutup)}) scale(1 ${tutup})`);
  }
  const pipi = eks === EKSPRESI.senang ? .45 : .25;
  $('pipiL').setAttribute('opacity', pipi);
  $('pipiR').setAttribute('opacity', pipi);

  // napas pelan + lompat saat disentuh
  let dy = 0, sk = 1;
  if (GERAK) {
    sk = 1 + Math.sin(t / (S.keadaan === 'tidur' ? 1600 : 950)) * .012;
    if (S.lompatSejak) {
      const p = (t - S.lompatSejak) / 420;
      if (p >= 1) S.lompatSejak = 0;
      else dy = -12 * Math.sin(p * Math.PI);
    }
  }
  $('kepala').setAttribute('transform', `translate(100 ${100 + dy}) scale(${sk}) translate(-100 -100)`);
  $('bayang').setAttribute('rx', 58 + dy * 1.2);
  $('zzz').setAttribute('opacity', S.keadaan === 'tidur' ? (.45 + Math.sin(t / 700) * .35).toFixed(2) : 0);
  if (S.keadaan === 'tidur' && GERAK) $('zzz').setAttribute('transform', `translate(0 ${Math.sin(t / 900) * 4})`);
}

// ===== Loop animasi utama =====
function loop(t){
  // target buka mulut: dari analyser Fish bila tersedia, atau sinus bila TTS bawaan
  if (S.bicara && S.fishMain && S.analis) {
    S.analis.getByteTimeDomainData(S.dataAmp);
    let jml = 0;
    for (let i = 0; i < S.dataAmp.length; i++) { const x = (S.dataAmp[i] - 128) / 128; jml += x * x; }
    S.target = Math.min(1, Math.sqrt(jml / S.dataAmp.length) * 5.5);
  } else if (S.bicara) {
    const osc = (Math.sin(t / 70) + Math.sin(t / 43)) * .25 + .45;
    S.target = Math.max(S.target * .9, osc * .7);
  } else S.target = 0;
  S.buka += (S.target - S.buka) * .35;

  const now = Date.now();
  if (S.bicara || S.mendengar || S.sibuk) S.terakhirAktif = now;
  const diam = now - S.terakhirAktif;
  const batasNgantuk = S.malam ? 20000 : 45000;
  const batasTidur   = S.malam ? 90000 : 180000;
  const baru = diam > batasTidur ? 'tidur' : diam > batasNgantuk ? 'ngantuk' : 'segar';
  if (baru !== S.keadaan) {
    S.keadaan = baru;
    if (baru === 'tidur') { setEkspresi('netral'); status('Zzz… (sentuh wajah untuk membangunkan)'); }
    if (baru === 'ngantuk') S.uapBerikut = now + 2000;
  }
  const tujuanKantuk = S.keadaan === 'tidur' ? .06 : S.keadaan === 'ngantuk' ? .45 : 1;
  S.kantuk += (tujuanKantuk - S.kantuk) * .05;
  if (S.keadaan === 'ngantuk' && now > S.uapBerikut && GERAK) {
    S.menguapSejak = t;
    S.uapBerikut = now + 15000 + Math.random() * 12000;
  }

  // arah mata: kursor, atau melirik acak saat diam
  if (now - S.terakhirTunjuk > 3000) {
    if (S.keadaan !== 'segar' || S.bicara) { S.tujuanX = 0; S.tujuanY = S.keadaan === 'tidur' ? 2 : 0; }
    else if (Math.random() < .006) {
      S.tujuanX = (Math.random() * 2 - 1) * 4;
      S.tujuanY = (Math.random() * 2 - 1) * 2.5;
    }
  }
  S.mataX += (S.tujuanX - S.mataX) * .15;
  S.mataY += (S.tujuanY - S.mataY) * .15;

gambar(t);

  // Sinkronkan kelas state ke <body> agar CSS HUD bisa bereaksi.
  document.body.classList.toggle('bicara', S.bicara);
  document.body.classList.toggle('mendengar', S.mendengar);
  document.body.classList.toggle('tidur', S.keadaan === 'tidur');

  // HUD: gambarHud() dipasang oleh hud-panel.js.
  if (document.body.classList.contains('hud') && window.__gambarHud) window.__gambarHud();

  requestAnimationFrame(loop);}

// ===== Kedip berkala =====
function jadwalKedip(){
  setTimeout(() => {
    if (S.keadaan !== 'tidur') {
      S.kedip = .1;
      setTimeout(() => { S.kedip = 1; jadwalKedip(); }, S.keadaan === 'ngantuk' ? 320 : 130);
    } else jadwalKedip();
  }, (S.keadaan === 'ngantuk' ? 1500 : 2200) + Math.random() * 3000);
}

// ===== Aktivitas pengguna & bangun dari tidur =====
export function aktif(){
  const dulu = S.keadaan;
  S.terakhirAktif = Date.now();
  if (dulu === 'tidur') {
    S.baruBangun = Date.now();
    S.keadaan = 'segar';
    S.kantuk = .5;
    setEkspresi('kaget');
    status('Eh, saya terbangun!');
    setTimeout(() => { if (!S.bicara && !S.mendengar && !S.sibuk) setEkspresi('senang'); }, 700);
    setTimeout(() => { if (!S.bicara && !S.mendengar && !S.sibuk) setEkspresi('netral'); }, 2200);
  } else if (dulu === 'ngantuk') {
    S.keadaan = 'segar';
    S.menguapSejak = 0;
  }
}

// ===== Malam: redupkan wajah =====
export function cekMalam(){
  const j = new Date().getHours();
  S.malam = j >= 21 || j < 5;
  document.querySelector('.wajah').classList.toggle('malam', S.malam);
}

// ===== Interaksi pointer =====
export function pasangInteraksi(){
  window.addEventListener('pointermove', e => {
    const r = document.querySelector('.wajah').getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height * .44;
    const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (innerWidth / 2)));
    const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (innerHeight / 2)));
    S.tujuanX = nx * 5;
    S.tujuanY = ny * 4;
    S.terakhirTunjuk = Date.now();
    if (e.pointerType !== 'mouse' || S.keadaan !== 'tidur') S.terakhirAktif = Date.now();
  }, { passive: true });

  window.addEventListener('pointerdown', aktif, { passive: true });
  window.addEventListener('keydown', aktif);

  // Klik/tap wajah: lompat + ekspresi acak, atau bangun dari tidur.
  let sentuhan = [];
  document.querySelector('.wajah').addEventListener('click', () => {
    const tidur = S.keadaan === 'tidur';
    aktif();
    if (tidur || Date.now() - S.baruBangun < 800) return;
    S.lompatSejak = performance.now();
    const now = Date.now();
    sentuhan = sentuhan.filter(x => now - x < 1500);
    sentuhan.push(now);
    if (S.bicara || S.mendengar || S.sibuk) return;
    const r = sentuhan.length >= 4 ? 'bingung'
            : sentuhan.length >= 2 ? 'senang'
            : (Math.random() < .5 ? 'kaget' : 'senang');
    setEkspresi(r);
    if (sentuhan.length >= 4) status('Hihi, geli!');
    clearTimeout(window._balikEks);
    window._balikEks = setTimeout(() => {
      if (!S.bicara && !S.mendengar && !S.sibuk) setEkspresi('netral');
    }, 1400);
  });
}

// ===== Start animasi =====
export function mulaiWajah(){
  requestAnimationFrame(loop);
  jadwalKedip();
  cekMalam();
  setInterval(cekMalam, 60000);
  pasangInteraksi();
}
