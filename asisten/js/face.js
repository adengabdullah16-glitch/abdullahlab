import { $, simpanLS, ambilLS, kunciOR, awan } from './config.js';
import { EKSPRESI, MODE, state, hooks } from './state.js';
import { status } from './ui.js';

const GERAK = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let eks = EKSPRESI.netral;
let mataX = 0, mataY = 0, tujuanX = 0, tujuanY = 0, terakhirTunjuk = 0;
let kantuk = 1;
let keadaan = 'segar';
let menguapSejak = 0, lompatSejak = 0, terakhirAktif = Date.now(), uapBerikut = 0;
let malam = false;
let sentuhan = [], baruBangun = 0;

export const faceAudio = {
  fishMain: false,
  analis: null,
  dataAmp: null,
  buka: 0,
  target: 0,
  micLevel: 0
};

export function setEkspresi(n) {
  eks = EKSPRESI[n] || EKSPRESI.netral;
}

export function getKondisi() {
  return keadaan;
}

export function getMalam() {
  return malam;
}

function gambar(t) {
  const uap = menguapSejak ? Math.min(1, (t - menguapSejak) / 2600) : 0;
  const kuatUap = uap ? Math.sin(uap * Math.PI) : 0;
  if (uap >= 1) menguapSejak = 0;

  const y = 134, s = eks.smile * (1 - kuatUap), o = Math.max(faceAudio.buka, kuatUap * 1.1);
  const lebar = 30 + (eks === EKSPRESI.kaget ? -10 : 0) - kuatUap * 12;
  const x1 = 100 - lebar, x2 = 100 + lebar, ujung = y - s * 8;
  const atas = y + s * 6 - o * 3 - kuatUap * 6, bawah = y + s * 16 + o * 26 + 3;
  $('mulut').setAttribute('d', `M${x1} ${ujung} Q100 ${atas} ${x2} ${ujung} Q100 ${bawah} ${x1} ${ujung} Z`);

  const a = eks.alis - kuatUap * 6 + (keadaan === 'tidur' ? 4 : 0), m = eks.alisMiring;
  $('alisL').setAttribute('d', `M54 ${64 + a + m} Q70 ${56 + a} 86 ${64 + a - m}`);
  $('alisR').setAttribute('d', `M114 ${64 + a - m} Q130 ${56 + a} 146 ${64 + a + m}`);

  const lx = eks.lihat[0] + mataX, ly = eks.lihat[1] + mataY;
  const tutup = Math.max(.06, Math.min(1, kantuk, 1 - kuatUap * .85));
  for (const [id, cx] of [['L', 70], ['R', 130]]) {
    $('pup' + id).setAttribute('cx', cx + lx);
    $('pup' + id).setAttribute('cy', 88 + ly);$('kilau' + id).setAttribute('cx', cx + 3 + lx * .8);
    $('kilau' + id).setAttribute('cy', 85 + ly * .8);$('mata' + id).setAttribute('transform', `translate(0 ${86 * (1 - tutup)}) scale(1 ${tutup})`);
  }

  const pipi = eks === EKSPRESI.senang ? .45 : .25;
  $('pipiL').setAttribute('opacity', pipi);$('pipiR').setAttribute('opacity', pipi);

  let dy = 0, sk = 1;
  if (GERAK) {
    sk = 1 + Math.sin(t / (keadaan === 'tidur' ? 1600 : 950)) * .012;
    if (lompatSejak) {
      const p = (t - lompatSejak) / 420;
      if (p >= 1) lompatSejak = 0;
      else dy = -12 * Math.sin(p * Math.PI);
    }
  }
  $('kepala').setAttribute('transform', `translate(100 ${100 + dy}) scale(${sk}) translate(-100 -100)`);
  $('bayang').setAttribute('rx', 58 + dy * 1.2);$('zzz').setAttribute('opacity', keadaan === 'tidur' ? (.45 + Math.sin(t / 700) * .35).toFixed(2) : 0);
  if (keadaan === 'tidur' && GERAK) $('zzz').setAttribute('transform', `translate(0 ${Math.sin(t / 900) * 4})`);
}

function loop(t) {
  if (state.bicara && faceAudio.fishMain && faceAudio.analis) {
    faceAudio.analis.getByteTimeDomainData(faceAudio.dataAmp);
    let jml = 0;
    for (let i = 0; i < faceAudio.dataAmp.length; i++) {
      const x = (faceAudio.dataAmp[i] - 128) / 128;
      jml += x * x;
    }
    faceAudio.target = Math.min(1, Math.sqrt(jml / faceAudio.dataAmp.length) * 5.5);
  } else if (state.bicara) {
    const osc = (Math.sin(t / 70) + Math.sin(t / 43)) * .25 + .45;
    faceAudio.target = Math.max(faceAudio.target * .9, osc * .7);
  } else {
    faceAudio.target = 0;
  }
  faceAudio.buka += (faceAudio.target - faceAudio.buka) * .35;

  const now = Date.now();
  if (state.bicara || state.mendengar || state.sibuk) terakhirAktif = now;
  const diam = now - terakhirAktif;
  const batasNgantuk = malam ? 20000 : 45000, batasTidur = malam ? 90000 : 180000;
  const baru = diam > batasTidur ? 'tidur' : diam > batasNgantuk ? 'ngantuk' : 'segar';
  if (baru !== keadaan) {
    keadaan = baru;
    if (baru === 'tidur') {
      setEkspresi('netral');
      status('Zzz… (sentuh wajah untuk membangunkan)');
    }
    if (baru === 'ngantuk') uapBerikut = now + 2000;
  }

  const tujuanKantuk = keadaan === 'tidur' ? .06 : keadaan === 'ngantuk' ? .45 : 1;
  kantuk += (tujuanKantuk - kantuk) * .05;
  if (keadaan === 'ngantuk' && now > uapBerikut && GERAK) {
    menguapSejak = t;
    uapBerikut = now + 15000 + Math.random() * 12000;
  }

  if (now - terakhirTunjuk > 3000) {
    if (keadaan !== 'segar' || state.bicara) {
      tujuanX = 0;
      tujuanY = keadaan === 'tidur' ? 2 : 0;
    } else if (Math.random() < .006) {
      tujuanX = (Math.random() * 2 - 1) * 4;
      tujuanY = (Math.random() * 2 - 1) * 2.5;
    }
  }
  mataX += (tujuanX - mataX) * .15;
  mataY += (tujuanY - mataY) * .15;

  gambar(t);
  if (document.body.classList.contains('hud')) hooks.onHudFrame();
  requestAnimationFrame(loop);
}

export function aktifkanWajah() {
  const dulu = keadaan;
  terakhirAktif = Date.now();
  if (dulu === 'tidur') {
    baruBangun = Date.now();
    keadaan = 'segar';
    kantuk = .5;
    setEkspresi('kaget');
    status('Eh, saya terbangun!');
    setTimeout(() => { if (!state.bicara && !state.mendengar && !state.sibuk) setEkspresi('senang'); }, 700);
    setTimeout(() => { if (!state.bicara && !state.mendengar && !state.sibuk) setEkspresi('netral'); }, 2200);
  } else if (dulu === 'ngantuk') {
    keadaan = 'segar';
    menguapSejak = 0;
  }
}

function cekMalam() {
  const j = new Date().getHours();
  malam = j >= 21 || j < 5;
  document.querySelector('.wajah').classList.toggle('malam', malam);
}

export function initWajah() {
  requestAnimationFrame(loop);
  (function jadwalKedip() {
    setTimeout(() => {
      if (keadaan !== 'tidur') {
        const asal = kantuk;
        kantuk = .08;
        setTimeout(() => { kantuk = asal; jadwalKedip(); }, keadaan === 'ngantuk' ? 320 : 130);
      } else {
        jadwalKedip();
      }
    }, (keadaan === 'ngantuk' ? 1500 : 2200) + Math.random() * 3000);
  })();

  window.addEventListener('pointermove', e => {
    const r = document.querySelector('.wajah').getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height * .44;
    const nx = Math.max(-1, Math.min(1, (e.clientX - cx) / (innerWidth / 2)));
    const ny = Math.max(-1, Math.min(1, (e.clientY - cy) / (innerHeight / 2)));
    tujuanX = nx * 5;
    tujuanY = ny * 4;
    terakhirTunjuk = Date.now();
    if (e.pointerType !== 'mouse' || keadaan !== 'tidur') terakhirAktif = Date.now();
  }, { passive: true });

  window.addEventListener('pointerdown', aktifkanWajah, { passive: true });
  window.addEventListener('keydown', aktifkanWajah);

  document.querySelector('.wajah').addEventListener('click', () => {
    const tidur = keadaan === 'tidur';
    aktifkanWajah();
    if (tidur || Date.now() - baruBangun < 800) return;
    lompatSejak = performance.now();
    const now = Date.now();
    sentuhan = sentuhan.filter(x => now - x < 1500);
    sentuhan.push(now);
    if (state.bicara || state.mendengar || state.sibuk) return;
    const r = sentuhan.length >= 4 ? 'bingung' : sentuhan.length >= 2 ? 'senang' : (Math.random() < .5 ? 'kaget' : 'senang');
    setEkspresi(r);
    if (sentuhan.length >= 4) status('Hihi, geli!');
    clearTimeout(window._balikEks);
    window._balikEks = setTimeout(() => { if (!state.bicara && !state.mendengar && !state.sibuk) setEkspresi('netral'); }, 1400);
  });

  cekMalam();
  setInterval(cekMalam, 60000);
}
