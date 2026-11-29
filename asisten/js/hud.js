import { $, simpanLS, ambilLS, kunciOR, awan, rpc } from './config.js';
import { MODE, state, hooks } from './state.js';
import { tglLokal, ribuan, rgT, lalu } from './ui.js';
import { faceAudio, getKondisi } from './face.js';

export const KATA_TEMA = /^(?:ganti\s+(?:ke\s+)?)?(?:tampilan|tema|layar)\s+(hud|jarvis|futuristik|biasa|normal|standar|awal)[.!\s]*$/i;

const LOKASI = { nama: 'Pandeglang', lat: -6.3086, lon: 106.1052 };
const CUACA = {
  0: 'Cerah', 1: 'Cerah berawan', 2: 'Berawan sebagian', 3: 'Mendung',
  45: 'Berkabut', 48: 'Berkabut', 51: 'Gerimis ringan', 53: 'Gerimis', 55: 'Gerimis lebat',
  61: 'Hujan ringan', 63: 'Hujan sedang', 65: 'Hujan lebat', 66: 'Hujan beku', 67: 'Hujan beku',
  80: 'Hujan lokal ringan', 81: 'Hujan lokal', 82: 'Hujan lokal lebat',
  95: 'Badai petir', 96: 'Badai petir + es', 99: 'Badai petir + es'
};
const FAKTOR = { duduk: 1.2, ringan: 1.3, sedang: 1.4 };

let gel = new Array(120).fill(0), jedaHud = [];
let ambilBeritaFn = null, adaSuaraBawaan = false, fishAktifFn = () => false, adaMic = false;

function kebutuhanDasar(p) {
  if (!p || !p.jk || !p.usia || !p.berat_kg || !p.tinggi_cm) return null;
  const dasar = 10 * p.berat_kg + 6.25 * p.tinggi_cm - 5 * p.usia + (p.jk === 'L' ? 5 : -161);
  return Math.round(dasar * (FAKTOR[p.aktivitas] || 1.3) / 10) * 10;
}

(() => {
  let h = '';
  for (let i = 0; i < 120; i++) {
    const a = i * 3 * Math.PI / 180, pj = i % 10 === 0 ? 12 : i % 5 === 0 ? 8 : 4;
    const r1 = 186, r2 = r1 - pj;
    h += `<line x1="${(200 + r1 * Math.cos(a)).toFixed(1)}" y1="${(200 + r1 * Math.sin(a)).toFixed(1)}" x2="${(200 + r2 * Math.cos(a)).toFixed(1)}" y2="${(200 + r2 * Math.sin(a)).toFixed(1)}" stroke="var(--h)" stroke-width="${i % 10 === 0 ? 2 : 1}" opacity="${i % 10 === 0 ? .9 : .45}"/>`;
  }
  $('tikRing').innerHTML = h;
})();

export function detikHud() {
  const d = new Date();
  $('hJam').textContent = d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).replace(/\./g, ':');
  $('hTgl').textContent = d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  let otak = '—', okOtak = false;
  try { kunciOR(); otak = 'OpenRouter'; okOtak = true; } catch (e) { otak = 'key belum ada'; }

  const kondisi = getKondisi();
  const baris = [
    ['Mode', MODE[state.mode].label, true],
    ['Otak', otak, okOtak],
    ['Memori', awan() ? 'Supabase' : 'Perangkat', awan()],
    ['Mikrofon', !adaMic ? 'tidak ada' : state.mendengar ? 'mendengar' : state.tanganBebas ? 'tangan bebas' : 'siap', adaMic],
    ['Suara', (fishAktifFn() ? 'Fish · ' : 'bawaan · ') + (state.bicara ? 'bicara' : 'diam'), adaSuaraBawaan || fishAktifFn()],
    ['Kondisi', { segar: 'siaga', ngantuk: 'mengantuk', tidur: 'tidur' }[kondisi], kondisi === 'segar']
  ];
  const dl = $('hStatus');
  dl.replaceChildren();
  for (const [k, v, ok] of baris) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v; dd.className = ok ? 'ok' : 'no';
    dl.append(dt, dd);
  }
}

export async function perbaruiCuaca() {
  $('hLokasi').textContent = LOKASI.nama;
  try {
    const u = `https://api.open-meteo.com/v1/forecast?latitude=${LOKASI.lat}&longitude=${LOKASI.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=Asia%2FJakarta&forecast_days=1`;
    const d = await (await fetch(u)).json();
    const c = d.current, h = d.daily;
    const box = $('hCuaca');
    box.replaceChildren();
    const b = document.createElement('div'); b.className = 'besar'; b.textContent = Math.round(c.temperature_2m) + '°C';
    const k = document.createElement('div'); k.textContent = CUACA[c.weather_code] || 'Kode cuaca ' + c.weather_code;
    const r = document.createElement('div');
    r.textContent = `Terasa ${Math.round(c.apparent_temperature)}° · Lembap ${c.relative_humidity_2m}% · Angin ${Math.round(c.wind_speed_10m)} km/j`;
    const t = document.createElement('div');
    t.textContent = `Hari ini ${Math.round(h.temperature_2m_min[0])}–${Math.round(h.temperature_2m_max[0])}° · peluang hujan ${h.precipitation_probability_max[0] ?? '-'}%`;
    box.append(b, k, r, t);
  } catch (e) {
    $('hCuaca').textContent = 'Cuaca tidak terambil.';
  }
}

function barisProgres(label, nilai, persen, lebih) {
  const f = document.createDocumentFragment();
  const j = document.createElement('div'); j.className = 'barj';
  const a = document.createElement('span'); a.textContent = label;
  const b = document.createElement('b'); b.textContent = nilai;
  j.append(a, b);
  const bar = document.createElement('div'); bar.className = 'bar';
  const i = document.createElement('i');
  i.style.width = Math.min(100, Math.max(0, persen)) + '%';
  if (lebih) i.className = 'lebih';
  bar.appendChild(i);
  f.append(j, bar);
  return f;
}

export async function perbaruiAsupan() {
  if (!document.body.classList.contains('hud') || !MODE[state.mode].pribadi) return;
  const box = $('hAsupan');
  if (!awan()) { box.textContent = 'Isi kode rahasia Supabase untuk melihat asupan.'; return; }
  try {
    const d = await rpc('asisten_kesehatan', { p_hari: 1 });
    const hariIni = tglLokal(0);
    let mMin = 0, mMaks = 0, p = 0, oMin = 0, oMaks = 0;
    for (const c of d.catatan || []) if (c.tgl === hariIni) {
      if (c.jenis === 'makan') { mMin += +c.kkal_min; mMaks += +c.kkal_maks; p += +c.protein_g; }
      else { oMin += +c.kkal_min; oMaks += +c.kkal_maks; }
    }
    const pr = d.profil || {}, kb = kebutuhanDasar(pr);
    const tK = pr.target_aktif && pr.target_kkal ? +pr.target_kkal : kb;
    const tP = pr.target_aktif && pr.target_protein ? +pr.target_protein : (pr.berat_kg ? Math.round(.8 * pr.berat_kg) : null);
    box.replaceChildren();
    const tengah = (mMin + mMaks) / 2;
    box.appendChild(barisProgres('Kalori', `${rgT(mMin, mMaks)}${tK ? ' / ' + ribuan(tK) : ''} kkal`, tK ? tengah / tK * 100 : 0, tK && mMin > tK));
    box.appendChild(barisProgres('Protein', `${Math.round(p)}${tP ? ' / ' + tP : ''} g`, tP ? p / tP * 100 : 0, false));
    box.appendChild(barisProgres('Olahraga', oMaks ? `${rgT(oMin, oMaks)} kkal` : 'belum ada', oMaks ? Math.min(100, oMaks / 3) : 0, false));
    const k = document.createElement('div'); k.className = 'small';
    k.textContent = (pr.target_aktif ? 'Target dari bot.' : kb ? 'Dibanding kebutuhan dasar.' : 'Isi /profil di bot untuk target.') + ' Angka perkiraan.';
    box.appendChild(k);
  } catch (e) {
    box.textContent = 'Asupan tidak terbaca.';
  }
}

export async function perbaruiBeritaHud() {
  if (!document.body.classList.contains('hud') || !MODE[state.mode].pribadi) return;
  const ol = $('hBerita');
  if (!awan() || !ambilBeritaFn) {
    ol.replaceChildren(Object.assign(document.createElement('li'), { className: 'small', textContent: 'Isi kode rahasia Supabase.' }));
    return;
  }
  try {
    const d = await ambilBeritaFn({ kategori: 'umum', jumlah: 3 });
    ol.replaceChildren();
    for (const it of d.item || []) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = /^https?:\/\//.test(it.link) ? it.link : '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = it.judul;
      const s = document.createElement('div');
      s.className = 'small';
      s.textContent = [it.sumber, lalu(it.terbit)].filter(Boolean).join(' · ');
      li.append(a, s);
      ol.appendChild(li);
    }
    if (!ol.children.length) ol.appendChild(Object.assign(document.createElement('li'), { className: 'small', textContent: 'Belum ada berita.' }));
  } catch (e) {
    ol.replaceChildren(Object.assign(document.createElement('li'), { className: 'small', textContent: 'Berita tidak terambil.' }));
  }
}

export function gambarHud() {
  const kondisi = getKondisi();
  document.body.classList.toggle('berpikir', state.sibuk);
  document.body.classList.toggle('tidur', kondisi === 'tidur');
  const n = state.bicara
    ? faceAudio.buka
    : state.mendengar
      ? Math.min(1, faceAudio.micLevel * 8) || (.15 + Math.random() * .2)
      : .02 + Math.random() * .02;
  gel.push(n);
  gel.shift();

  const den = $('denyut');
  den.setAttribute('stroke-width', (4 + faceAudio.buka * 14).toFixed(1));
  den.setAttribute('opacity', (.15 + faceAudio.buka * .5).toFixed(2));

  const cv = $('hGel'), w = cv.clientWidth;
  if (!w) return;
  const dpr = window.devicePixelRatio || 1;
  if (cv.width !== Math.round(w * dpr)) {
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(60 * dpr);
  }
  const g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, w, 60);
  g.strokeStyle = 'rgba(79,227,255,.25)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(0, 30);
  g.lineTo(w, 30);
  g.stroke();

  g.strokeStyle = '#4fe3ff';
  g.lineWidth = 1.6;
  g.shadowColor = '#4fe3ff';
  g.shadowBlur = 6;
  g.beginPath();
  gel.forEach((v, i) => {
    const x = i / (gel.length - 1) * w, y = 30 + Math.sin(i * .9) * v * 26;
    i ? g.lineTo(x, y) : g.moveTo(x, y);
  });
  g.stroke();
  g.shadowBlur = 0;
}

export function setTema(t) {
  const hud = t === 'hud';
  document.body.classList.toggle('hud', hud);
  simpanLS('tema', hud ? 'hud' : 'biasa');
  $('temaSel').value = hud ? 'hud' : 'biasa';
  $('tc1').content = hud ? '#01070d' : '#d9efe9';
  $('tc2').content = hud ? '#01070d' : '#10201d';
  jedaHud.forEach(clearInterval);
  jedaHud = [];
  if (hud) {
    detikHud();
    perbaruiCuaca();
    perbaruiAsupan();
    perbaruiBeritaHud();
    jedaHud.push(
      setInterval(detikHud, 1000),
      setInterval(perbaruiCuaca, 30 * 60000),
      setInterval(perbaruiAsupan, 5 * 60000),
      setInterval(perbaruiBeritaHud, 30 * 60000)
    );
  }
}

export function initHud({ ambilBerita, fishAktif, hasSpeech, hasMic }) {
  ambilBeritaFn = ambilBerita;
  fishAktifFn = fishAktif;
  adaSuaraBawaan = hasSpeech;
  adaMic = hasMic;
  hooks.onRefreshIntake = perbaruiAsupan;
  hooks.onHudFrame = gambarHud;
  hooks.onRefreshHud = () => {
    if (document.body.classList.contains('hud')) {
      detikHud();
      perbaruiAsupan();
      perbaruiBeritaHud();
    }
  };
  $('temaSel').onchange = () => setTema($('temaSel').value);
  setTema(ambilLS('tema') === 'hud' ? 'hud' : 'biasa');
}
