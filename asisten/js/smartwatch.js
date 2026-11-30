// =========================================================================
// smartwatch.js — panel detak jantung, langkah, kalori, & tidur dari Supabase.
// Layout inline-style agar tidak bisa tertimpa CSS lain.
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { awan, rpc } from './supabase.js';

// Helper elemen.
function el(tag, style, text){
  const e = document.createElement(tag);
  if (style) Object.assign(e.style, style);
  if (text != null) e.textContent = text;
  return e;
}

// Format waktu relatif: "3 menit lalu", "2 jam lalu".
function relatif(iso){
  if (!iso) return '—';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return 'baru saja';
  if (m < 60) return m + ' menit lalu';
  if (m < 1440) return Math.round(m / 60) + ' jam lalu';
  return Math.round(m / 1440) + ' hari lalu';
}

// Warna berdasarkan bpm.
function warnaBpm(bpm){
  if (bpm < 60) return '#4fa8ff';   // rendah → biru
  if (bpm > 100) return '#ff8a70';  // tinggi → oranye
  return '#4fe3ff';                 // normal → cyan
}

// Zona HR untuk label.
function zonaBpm(bpm){
  if (bpm < 60) return 'Rendah';
  if (bpm > 100) return 'Tinggi';
  return 'Normal';
}

// Format menit menjadi "Xj Ym" (contoh: 1j 20m)
function fmtDurasi(menit){
  if (!menit || menit <= 0) return '0m';
  const j = Math.floor(menit / 60);
  const m = menit % 60;
  return j > 0 ? `${j}j ${m}m` : `${m}m`;
}

// Buat grafik SVG garis sederhana dari array {waktu, bpm}.
function grafikHR(data, warna){
  const W = 260, H = 60, P = 4;
  if (!data || data.length < 2) return null;
  const min = Math.min(...data.map(d => d.bpm));
  const max = Math.max(...data.map(d => d.bpm));
  const rentang = Math.max(1, max - min);
  const x = i => P + (i / (data.length - 1)) * (W - 2 * P);
  const y = bpm => H - P - ((bpm - min) / rentang) * (H - 2 * P);
  const titik = data.map((d, i) => `${x(i).toFixed(1)},${y(d.bpm).toFixed(1)}`).join(' ');
  
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  Object.assign(svg.style, { width: '100%', height: '48px', display: 'block', marginTop: '8px' });

  // garis horizontal tipis
  for (const frac of [0.25, 0.5, 0.75]) {
    const line = document.createElementNS(svgNS, 'line');
    line.setAttribute('x1', P); line.setAttribute('x2', W - P);
    line.setAttribute('y1', H * frac); line.setAttribute('y2', H * frac);
    line.setAttribute('stroke', 'rgba(79,227,255,.1)');
    line.setAttribute('stroke-width', '0.5');
    svg.appendChild(line);
  }

  // garis data
  const poly = document.createElementNS(svgNS, 'polyline');
  poly.setAttribute('points', titik);
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', warna);
  poly.setAttribute('stroke-width', '1.5');
  poly.setAttribute('stroke-linejoin', 'round');
  poly.setAttribute('stroke-linecap', 'round');
  poly.style.filter = `drop-shadow(0 0 3px ${warna})`;
  svg.appendChild(poly);

  // titik terakhir
  const last = data[data.length - 1];
  const c = document.createElementNS(svgNS, 'circle');
  c.setAttribute('cx', x(data.length - 1));
  c.setAttribute('cy', y(last.bpm));
  c.setAttribute('r', '2.5');
  c.setAttribute('fill', warna);
  svg.appendChild(c);

  return svg;
}

// Render panel ke #hrPanel.
export async function renderSmartwatch(box){
  if (!box) return;
  if (!awan()) {
    box.replaceChildren(el('div', { fontSize: '12px', color: '#86b8cc' }, 'Butuh kode Supabase.'));
    return;
  }
  
  // Tampilkan loading saat fetch pertama kali
  if (!box.querySelector('.hr-isi')) {
    box.replaceChildren(
      el('div', { fontFamily: '"Share Tech Mono", monospace', fontSize: '12px',
        letterSpacing: '.14em', textTransform: 'uppercase', color: '#4fe3ff',
        marginBottom: '8px' }, 'Detak jantung'),
      el('div', { fontSize: '13px', color: '#86b8cc' }, 'Memuat…')
    );
  }

  let d;
  try { d = await rpc('asisten_smartwatch'); }
  catch(e) {
    box.replaceChildren(
      el('div', { fontFamily: '"Share Tech Mono", monospace', fontSize: '12px',
        letterSpacing: '.14em', textTransform: 'uppercase', color: '#4fe3ff',
        marginBottom: '8px' }, 'Detak jantung'),
      el('div', { fontSize: '12px', color: '#ff9a8a' }, 'Gagal: ' + e.message)
    );
    return;
  }

  // ----- Bangun ulang isi panel -----
  box.replaceChildren();

  // Judul
  box.appendChild(el('div', {
    fontFamily: '"Share Tech Mono", monospace', fontSize: '12px',
    letterSpacing: '.14em', textTransform: 'uppercase', color: '#4fe3ff',
    marginBottom: '8px'
  }, 'Detak jantung'));

  const wrap = el('div');
  wrap.className = 'hr-isi';

  const terakhir = d.hr_terakhir;
  const stats = d.hr_stats || {};

  if (!terakhir) {
    wrap.appendChild(el('div', { fontSize: '12px', color: '#86b8cc', fontStyle: 'italic' },
      'Belum ada data. Pastikan jam sudah sinkron ke Gadgetbridge.'));
    box.appendChild(wrap);
    return;
  }

  const bpm = terakhir.bpm;
  const warna = warnaBpm(bpm);
  const zona = zonaBpm(bpm);

  // Baris besar: angka + satuan + waktu
  const utama = el('div', { display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px' });
  utama.append(
    el('span', { fontSize: '18px', lineHeight: '1' }, '❤️'),
    el('span', {
      fontFamily: '"Share Tech Mono", monospace', fontSize: '34px', lineHeight: '1',
      color: warna, textShadow: `0 0 10px ${warna}80`
    }, String(bpm)),
    el('span', { fontSize: '13px', color: '#86b8cc' }, 'bpm'),
    el('span', {
      fontFamily: '"Share Tech Mono", monospace', fontSize: '11px',
      letterSpacing: '.08em', textTransform: 'uppercase',
      color: warna, marginLeft: 'auto'
    }, zona)
  );
  wrap.appendChild(utama);
  wrap.appendChild(el('div', { fontSize: '11px', color: '#86b8cc', marginBottom: '8px' },
    relatif(terakhir.waktu)));

  // Statistik hari ini
  if (stats.n > 0) {
    const statsBox = el('div', {
      display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px',
      padding: '8px 0', borderTop: '1px solid rgba(79,227,255,.3)',
      borderBottom: '1px solid rgba(79,227,255,.3)', marginBottom: '8px'
    });
    for (const [label, val] of [['Rata', stats.rata], ['Min', stats.min], ['Max', stats.max]]) {
      const sel = el('div', {
        display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px'
      });
      sel.append(
        el('span', { fontSize: '10px', color: '#86b8cc', letterSpacing: '.1em' }, label),
        el('span', {
          fontFamily: '"Share Tech Mono", monospace', fontSize: '15px', color: '#e9fbff'
        }, String(val))
      );
      statsBox.appendChild(sel);
    }
    wrap.appendChild(statsBox);
  }

  // Grafik
  const svg = grafikHR(d.hr_grafik, warna);
  if (svg) wrap.appendChild(svg);

  // Langkah & kalori
  if (d.langkah != null || d.kalori != null) {
    const lk = el('div', {
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      marginTop: '8px', fontFamily: '"Share Tech Mono", monospace',
      fontSize: '12px', color: '#86b8cc'
    });
    lk.append(
      el('span', {}, '👣 ' + Number(d.langkah || 0).toLocaleString('id-ID') + ' langkah'),
      el('span', {}, '🔥 ' + Number(d.kalori || 0).toLocaleString('id-ID') + ' kkal')
    );
    wrap.appendChild(lk);
  }

  // Tidur
  if (d.tidur && (d.tidur.nyenyak > 0 || d.tidur.ringan > 0 || d.tidur.rem > 0)) {
    const totalMenit = d.tidur.nyenyak + d.tidur.ringan + d.tidur.rem;
    
    const sleepBox = el('div', {
      display: 'flex', flexDirection: 'column', gap: '4px',
      marginTop: '8px', paddingTop: '8px',
      borderTop: '1px dashed rgba(79,227,255,.2)'
    });
    
    // Header durasi total
    const header = el('div', {
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      fontFamily: '"Share Tech Mono", monospace', fontSize: '12px', color: '#e9fbff'
    });
    header.append(
      el('span', {}, '🛌 Tidur'),
      el('b', { color: '#4fe3ff' }, fmtDurasi(totalMenit))
    );
    sleepBox.appendChild(header);

    // Detail (Nyenyak, REM, Ringan)
    const detail = el('div', {
      display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px',
      fontSize: '10px', color: '#86b8cc', textAlign: 'center'
    });
    
    detail.append(
      el('div', {}, `Nyenyak: ${fmtDurasi(d.tidur.nyenyak)}`),
      el('div', {}, `REM: ${fmtDurasi(d.tidur.rem)}`),
      el('div', {}, `Ringan: ${fmtDurasi(d.tidur.ringan)}`)
    );
    
    sleepBox.appendChild(detail);
    wrap.appendChild(sleepBox);
  }

  box.appendChild(wrap);
}

// Alias untuk dipanggil dari hud-panel.js
export async function muatSmartwatch(){
  await renderSmartwatch($('hrPanel'));
}
