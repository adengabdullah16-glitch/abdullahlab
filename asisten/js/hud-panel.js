// =========================================================================
// hud-panel.js — panel kanan/kiri HUD: jam, tanggal, cuaca, berita,
//                asupan, gelombang suara, status sistem.
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { awan, rpc } from './supabase.js';
import { ambilBerita, lalu } from './berita.js';
import { kebutuhanDasar } from './kesehatan.js';
import { tglLokal } from './lms.js';
import { renderCuaca } from './cuaca.js';

// ---------- Jam & tanggal ----------
function tickJam(){
  const jam = $('hJam');
  if (!jam) return;
  const d = new Date();
  jam.textContent = d.toLocaleTimeString('id-ID', { hour12: false });
  $('hTgl').textContent = d.toLocaleDateString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
  });
}

// ---------- Status sistem ----------
function tickStatus(){
  const dl = $('hStatus');
  if (!dl) return;
  const keyOk = !!$('key').value.trim();
  const kodeOk = !!$('kode').value.trim();
  const online = navigator.onLine;
  const fish = $('fishOn').value === 'on';
  const baris = [
    ['Jaringan', online ? 'Online' : 'Offline', online ? 'ok' : 'no'],
    ['API key', keyOk ? 'Terisi' : 'Kosong', keyOk ? 'ok' : 'no'],
    ['Supabase', kodeOk ? 'Terhubung' : 'Lokal', kodeOk ? 'ok' : 'no'],
    ['Suara Fish', fish ? 'Nyala' : 'Mati', fish ? 'ok' : ''],
    ['Mode', S.mode, 'ok'],
    ['Keadaan', S.keadaan, S.keadaan === 'segar' ? 'ok' : '']
  ];
  dl.replaceChildren();
  for (const [k, v, c] of baris) {
    const dt = document.createElement('dt'); dt.textContent = k;
    const dd = document.createElement('dd'); dd.textContent = v; if (c) dd.className = c;
    dl.append(dt, dd);
  }
}

// ---------- Cuaca (placeholder sederhana) ----------
// [rekonstruksi] Tidak ada di kode asli; saya buat minimal via Open-Meteo
// (gratis, tanpa key) memakai koordinat Pandeglang. Bisa Anda ganti.
async function tickCuaca(){
  const box = $('hCuaca');
  if (!box) return;
  try {
    const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=-6.31&longitude=106.11&current=temperature_2m,weather_code&timezone=Asia%2FJakarta');
    if (!r.ok) throw new Error('cuaca ' + r.status);
    const d = await r.json();
    const t = d.current?.temperature_2m;
    const kode = d.current?.weather_code;
    box.textContent = `${t ?? '?'}°C · ${kodeCuaca(kode)}`;
  } catch(e) {
    box.textContent = 'Cuaca tidak tersedia';
  }
}

function kodeCuaca(k){
  const peta = { 0: 'Cerah', 1: 'Cerah berawan', 2: 'Berawan', 3: 'Mendung',
    45: 'Berkabut', 48: 'Kabut', 51: 'Gerimis', 61: 'Hujan ringan', 63: 'Hujan', 65: 'Hujan lebat',
    80: 'Hujan lokal', 95: 'Badai' };
  return peta[k] || '—';
}

// ---------- Berita teratas (panel) ----------
async function tickBerita(){
  const ol = $('hBerita');
  if (!ol || !awan()) return;
  try {
    const d = await ambilBerita({ kategori: 'umum', jumlah: 5 });
    ol.replaceChildren();
    if (!d.item?.length) { ol.innerHTML = '<li class="small">Tidak ada berita.</li>'; return; }
    for (const it of d.item) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = /^https?:\/\//.test(it.link) ? it.link : '#';
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.textContent = it.judul;
      const s = document.createElement('span');
      s.className = 'small';
      s.textContent = [it.sumber, lalu(it.terbit)].filter(Boolean).join(' · ');
      li.append(a, s);
      ol.appendChild(li);
    }
  } catch(e) {
    ol.innerHTML = '<li class="small">Berita tidak terambil.</li>';
  }
}

// ---------- Asupan hari ini (multi-metrik: kalori, protein, olahraga) ----------
export async function perbaruiAsupan(){
  const box = $('hAsupan');
  if (!box) return;
  if (!awan()) { box.textContent = 'Butuh kode Supabase.'; return; }
  try {
    const d = await rpc('asisten_kesehatan', { p_hari: 1 });
    const hariIni = tglLokal(0);
    const t = { mMin: 0, mMaks: 0, p: 0, oMin: 0, oMaks: 0 };
    for (const c of d.catatan || []) {
      if (c.tgl !== hariIni) continue;
      if (c.jenis === 'makan') {
        t.mMin += +c.kkal_min; t.mMaks += +c.kkal_maks; t.p += +c.protein_g;
      } else {
        t.oMin += +c.kkal_min; t.oMaks += +c.kkal_maks;
      }
    }
    const profil = d.profil || {};
    const kb = kebutuhanDasar(profil) || 0;
    const targetKkal = profil.target_aktif && profil.target_kkal ? +profil.target_kkal : kb;
    const berat = +profil.berat_kg || 0;
    const targetProtein = (profil.target_aktif && profil.target_protein)
      ? +profil.target_protein
      : (berat ? Math.round(berat * 0.8) : 0);
    const masuk  = Math.round((t.mMin + t.mMaks) / 2);
    const protein = Math.round(t.p);
    const olahraga = Math.round((t.oMin + t.oMaks) / 2);

    box.replaceChildren();
    box.appendChild(metrik({
      judul: 'Kalori',
      angka: masuk,
      satuan: 'kkal',
      nilai: masuk,
      target: targetKkal,
      labelKiri: 'masuk',
      labelKanan: targetKkal ? 'target ' + targetKkal.toLocaleString('id-ID') : ''
    }));
    box.appendChild(metrik({
      judul: 'Protein',
      angka: protein,
      satuan: 'g',
      nilai: protein,
      target: targetProtein,
      labelKiri: 'protein',
      labelKanan: targetProtein ? 'target ' + targetProtein + ' g' : ''
    }));
    // Olahraga: tanpa bar, hanya angka + ikon api.
    const ol = document.createElement('div');
    ol.className = 'metrik';
    ol.innerHTML = '<div class="metrik-judul">Olahraga</div>';
    if (olahraga > 0) {
      const baris = document.createElement('div');
      baris.className = 'metrik-olahraga';
      baris.innerHTML = `<span class="api">🔥</span><b>${olahraga.toLocaleString('id-ID')}</b><span>kkal terbakar</span>`;
      ol.appendChild(baris);
    } else {
      const kosong = document.createElement('div');
      kosong.className = 'metrik-kosong';
      kosong.textContent = 'Belum ada olahraga hari ini.';
      ol.appendChild(kosong);
    }
    box.appendChild(ol);
  } catch(e) {
    box.textContent = 'Gagal memuat asupan: ' + e.message;
  }
}

// Bangun satu baris metrik (judul, angka, bar, label).
function metrik({ judul, angka, satuan, nilai, target, labelKiri, labelKanan }){
  const w = document.createElement('div');
  w.className = 'metrik';
  const j = document.createElement('div');
  j.className = 'metrik-judul';
  j.textContent = judul;
  const a = document.createElement('div');
  a.className = 'metrik-angka';
  a.textContent = angka.toLocaleString('id-ID');
  if (satuan) {
    const s = document.createElement('small');
    s.textContent = satuan;
    a.appendChild(s);
  }
  w.append(j, a);
  if (target) {
    const persen = Math.min(100, nilai / target * 100);
    const lebih = nilai > target * 1.1;
    const bar = document.createElement('div');
    bar.className = 'bar';
    const i = document.createElement('i');
    i.style.width = persen.toFixed(0) + '%';
    if (lebih) i.className = 'lebih';
    bar.appendChild(i);
    const barj = document.createElement('div');
    barj.className = 'barj';
    barj.innerHTML = `<span>${labelKiri || ''}</span><b>${labelKanan || ''}</b>`;
    w.append(bar, barj);
  }
  return w;
}

// ---------- Gelombang suara ----------
function gambarGelombang(){
  const c = $('hGel');
  if (!c) return;
  const ctx = c.getContext('2d');
  const w = c.width = c.clientWidth || 300;
  const h = c.height;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = '#4fe3ff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  const t = performance.now() / 1000;
  const amp = S.bicara ? 1 : .15;
  for (let x = 0; x < w; x++) {
    const y = h / 2 + Math.sin(x / 20 + t * 3) * h * .35 * amp * (0.5 + Math.sin(x / 7 + t * 2) * .5);
    if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

// ---------- Loop HUD ----------
let timerJam = null, timerCuaca = null, timerBerita = null, timerAsupan = null;

export function mulaiHud(){
  tickJam();
  tickStatus();
  tickCuaca();
  tickBerita();
  perbaruiAsupan();
  if (timerJam) clearInterval(timerJam);
  if (timerCuaca) clearInterval(timerCuaca);
  if (timerBerita) clearInterval(timerBerita);
  if (timerAsupan) clearInterval(timerAsupan);
  timerJam = setInterval(() => { tickJam(); tickStatus(); }, 1000);
  timerCuaca = setInterval(tickCuaca, 15 * 60000);
  timerBerita = setInterval(tickBerita, 10 * 60000);
  timerAsupan = setInterval(perbaruiAsupan, 60000);
}

// ---------- Hook ke loop wajah: denyut inti, sonar, kecepatan putar ----------
let terakhirPancar = 0;
let durasiTerakhir = { p2: 110, p3: 38, p4: 150, p1: 70 };   // detik
let denyutTerakhir = { r: 140, op: 0.18 };

function setDurasi(el, s){
  if (!el) return;
  if (Math.abs(el.__durasi - s) < 0.5) return;   // hindari tulis ulang tiap frame
  el.__durasi = s;
  el.style.animationDuration = s + 's';
}

function pancarSonar(now){
  const g = $('gelombang');
  if (!g) return;
  if (S.target < 0.25) return;
  if (now - terakhirPancar < 200) return;
  terakhirPancar = now;
  if (g.childElementCount >= 2) g.firstElementChild?.remove();   // maks 2
  const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  c.setAttribute('cx', 200);
  c.setAttribute('cy', 200);
  c.setAttribute('r', 140);
  g.appendChild(c);
  setTimeout(() => c.remove(), 1300);
}

window.__gambarHud = function(){
  // Gelombang suara panel kiri (tetap dipertahankan)
  if (S.bicara) gambarGelombang();

  const dny = $('denyut');
  if (!dny) return;
  const cincin = $('cincin');

  // Hitung target efek berdasarkan state.
  let targetR = 140, targetOp = 0.18, targetStroke = 4;
  if (S.bicara) {
    targetR      = 140 + 30 * S.target;
    targetOp     = 0.18 + 0.40 * S.target;
    targetStroke = 3 + 4 * S.target;
  } else if (S.mendengar) {
    // Denyut pelan konstan tanpa amplitudo
    targetR  = 140 + 8 * Math.sin(performance.now() / 400);
    targetOp = 0.22;
  }

  // Lerp halus agar tidak "kaget".
  denyutTerakhir.r  += (targetR  - denyutTerakhir.r)  * 0.18;
  denyutTerakhir.op += (targetOp - denyutTerakhir.op) * 0.18;
  dny.setAttribute('r', denyutTerakhir.r.toFixed(1));
  dny.setAttribute('opacity', denyutTerakhir.op.toFixed(3));
  dny.setAttribute('stroke-width', targetStroke.toFixed(1));

  // Kecepatan putar cincin mengikuti state (hanya tulis saat berubah).
  const p2 = $('cincin')?.querySelector('.putar2');
  const p3 = $('cincin')?.querySelector('.putar3');
  const p4 = $('cincin')?.querySelector('.putar4');
  const p1 = $('cincin')?.querySelector('.putar1');
  let d2 = 110, d3 = 38, d4 = 150, d1 = 70;
  if (S.bicara)            { d2 = 20;  d3 = 6;  }
  else if (S.keadaan === 'tidur') { /* biarkan, CSS paused */ }
  else if (document.body.classList.contains('berpikir')) { d2 = 14; d3 = 4; }
  else if (S.mendengar)    { d1 = 30; }
  setDurasi(p1, d1); setDurasi(p2, d2); setDurasi(p3, d3); setDurasi(p4, d4);

  // Sonar hanya saat bicara.
  if (S.bicara) pancarSonar(performance.now());
};
