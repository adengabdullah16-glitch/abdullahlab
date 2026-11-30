// =========================================================================
// cuaca.js — panel cuaca kompak: ikon, suhu, 3 metrik, strip 5 jam.
// Data: Open-Meteo (gratis, tanpa API key). Koordinat Pandeglang.
// =========================================================================
import { $ } from './dom.js';

const LAT = -6.31;
const LON = 106.11;
const LOKASI = 'Pandeglang';
const JAM_KE_DEPAN = 5;

// Pemetaan kode WMO → emoji + label.
const CUACA = {
  0:  ['☀️', 'Cerah'],
  1:  ['🌤️', 'Cerah berawan'],
  2:  ['⛅', 'Berawan'],
  3:  ['☁️', 'Mendung'],
  45: ['🌫️', 'Berkabut'],
  48: ['🌫️', 'Kabut'],
  51: ['🌦️', 'Gerimis'],
  53: ['🌦️', 'Gerimis'],
  55: ['🌦️', 'Gerimis lebat'],
  56: ['🌧️', 'Gerimis beku'],
  57: ['🌧️', 'Gerimis beku'],
  61: ['🌧️', 'Hujan ringan'],
  63: ['🌧️', 'Hujan'],
  65: ['🌧️', 'Hujan lebat'],
  66: ['🌧️', 'Hujan beku'],
  67: ['🌧️', 'Hujan beku'],
  71: ['🌨️', 'Salju ringan'],
  73: ['🌨️', 'Salju'],
  75: ['🌨️', 'Salju lebat'],
  77: ['🌨️', 'Butir salju'],
  80: ['🌦️', 'Hujan lokal'],
  81: ['🌧️', 'Hujan lokal'],
  82: ['⛈️', 'Hujan lebat lokal'],
  85: ['🌨️', 'Hujan salju'],
  86: ['🌨️', 'Hujan salju lebat'],
  95: ['⛈️', 'Badai petir'],
  96: ['⛈️', 'Badai + hujan es'],
  99: ['⛈️', 'Badai + hujan es']
};

export function emojiCuaca(kode){ return (CUACA[kode] || ['❓', '—'])[0]; }
export function labelCuaca(kode){ return (CUACA[kode] || ['❓', '—'])[1]; }

function angka(x, desimal = 0){
  const n = Number(x);
  if (!Number.isFinite(n)) return '—';
  return desimal ? n.toFixed(desimal) : Math.round(n).toString();
}

// Ambil data cuaca dari Open-Meteo.
export async function ambilCuaca(){
  const url = 'https://api.open-meteo.com/v1/forecast' +
    `?latitude=${LAT}&longitude=${LON}` +
    '&current=temperature_2m,relative_humidity_2m,wind_speed_10m,pressure_msl,weather_code' +
    '&hourly=temperature_2m,weather_code' +
    '&timezone=Asia%2FJakarta' +
    `&forecast_hours=${JAM_KE_DEPAN + 1}`;
  const r = await fetch(url);
  if (!r.ok) throw new Error('cuaca ' + r.status);
  return r.json();
}

// Bangun satu elemen jam di strip.
function jamItem(jam, kode, suhu){
  const w = document.createElement('div');
  w.className = 'cuaca-jam-item';
  const t = document.createElement('div');
  t.className = 'cuaca-jam-waktu';
  t.textContent = jam;
  const i = document.createElement('div');
  i.className = 'cuaca-jam-ikon';
  i.textContent = emojiCuaca(kode);
  const s = document.createElement('div');
  s.className = 'cuaca-jam-suhu';
  s.textContent = angka(suhu) + '°';
  w.append(t, i, s);
  return w;
}

// Render panel cuaca ke dalam `box` (#hCuaca).
export async function renderCuaca(box){
  if (!box) return;
  box.textContent = 'Memuat…';
  let d;
  try { d = await ambilCuaca(); }
  catch(e) {
    box.replaceChildren();
    const p = document.createElement('div');
    p.className = 'small';
    p.textContent = 'Cuaca tidak tersedia.';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'alt';
    b.style.marginTop = '6px';
    b.textContent = 'Coba lagi';
    b.onclick = () => renderCuaca(box);
    box.append(p, b);
    return;
  }
  const c = d.current || {};
  const h = d.hourly || {};
  const kode = c.weather_code;

  box.replaceChildren();

  // --- Blok utama: ikon + suhu + label ---
  const utama = document.createElement('div');
  utama.className = 'cuaca-utama';
  const ikon = document.createElement('div');
  ikon.className = 'cuaca-ikon';
  ikon.textContent = emojiCuaca(kode);
  const info = document.createElement('div');
  info.className = 'cuaca-info';
  const suhu = document.createElement('div');
  suhu.className = 'cuaca-suhu';
  suhu.textContent = angka(c.temperature_2m) + '°C';
  const label = document.createElement('div');
  label.className = 'cuaca-label';
  label.textContent = labelCuaca(kode);
  info.append(suhu, label);
  utama.append(ikon, info);
  box.appendChild(utama);

  // --- Baris metrik: kelembapan, angin, tekanan ---
  const metrik = document.createElement('div');
  metrik.className = 'cuaca-metrik';
  const sel = (ikonTeks, isi, judul) => {
    const w = document.createElement('div');
    w.title = judul;
    const s = document.createElement('span');
    s.textContent = ikonTeks;
    w.append(s, document.createTextNode(isi));
    return w;
  };
  metrik.append(
    sel('💧', angka(c.relative_humidity_2m) + '%', 'Kelembapan'),
    sel('💨', angka(c.wind_speed_10m, 1) + ' km/j', 'Kec. angin'),
    sel('🌡', angka(c.pressure_msl) + ' hPa', 'Tekanan udara')
  );
  box.appendChild(metrik);

  // --- Strip 5 jam ke depan ---
  const times = h.time || [];
  const temps = h.temperature_2m || [];
  const kodes = h.weather_code || [];
  const sekarang = new Date();
  // Cari indeks jam yang >= sekarang (Open-Meteo mulai dari jam berjalan).
  let mulai = 0;
  for (let i = 0; i < times.length; i++) {
    if (new Date(times[i]) >= sekarang) { mulai = i; break; }
  }
  // Ambil 5 jam setelah jam sekarang (bukan termasuk sekarang).
  const mulaiSetelah = Math.min(times.length - 1, mulai + 1);
  const potong = [];
  for (let i = mulaiSetelah; i < times.length && potong.length < JAM_KE_DEPAN; i++) {
    potong.push(i);
  }
  if (potong.length) {
    const wrap = document.createElement('div');
    wrap.className = 'cuaca-jam';
    const judul = document.createElement('div');
    judul.className = 'cuaca-jam-judul';
    judul.textContent = JAM_KE_DEPAN + ' jam ke depan';
    const strip = document.createElement('div');
    strip.className = 'cuaca-jam-strip';
    for (const i of potong) {
      const jam = new Date(times[i]).toLocaleTimeString('id-ID', { hour: '2-digit', hour12: false }).slice(0, 2);
      strip.appendChild(jamItem(jam, kodes[i], temps[i]));
    }
    wrap.append(judul, strip);
    box.appendChild(wrap);
  }
}

// Alias untuk hud-panel.js.
export const LOKASI_NAMA = LOKASI;
