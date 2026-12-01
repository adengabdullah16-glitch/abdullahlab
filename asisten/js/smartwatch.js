// =========================================================================
// smartwatch.js — panel detak jantung, langkah, suhu, stres.
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { awan, rpc } from './supabase.js';

function el(tag, style, text){
  const e = document.createElement(tag);
  if (style) Object.assign(e.style, style);
  if (text != null) e.textContent = text;
  return e;
}

function relatif(iso){
  if (!iso) return '—';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  if (m < 1) return 'baru saja';
  if (m < 60) return m + ' menit lalu';
  if (m < 1440) return Math.round(m / 60) + ' jam lalu';
  return Math.round(m / 1440) + ' hari lalu';
}

function warnaBpm(bpm){
  if (bpm < 60) return '#4fa8ff';
  if (bpm > 100) return '#ff8a70';
  return '#4fe3ff';
}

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

  const poly = document.createElementNS(svgNS, 'polyline');
  poly.setAttribute('points', titik);
  poly.setAttribute('fill', 'none');
  poly.setAttribute('stroke', warna);
  poly.setAttribute('stroke-width', '1.5');
  poly.style.filter = `drop-shadow(0 0 3px ${warna})`;
  svg.appendChild(poly);

  return svg;
}

export async function renderSmartwatch(box){
  if (!box) return;
  if (!awan()) {
    box.replaceChildren(el('div', { fontSize: '12px', color: '#86b8cc' }, 'Butuh kode Supabase.'));
    return;
  }
  if (!box.querySelector('.hr-isi')) {
    box.replaceChildren(
      el('div', { fontFamily: '"Share Tech Mono", monospace', fontSize: '12px', letterSpacing: '.14em', textTransform: 'uppercase', color: '#4fe3ff', marginBottom: '8px' }, 'Detak jantung'),
      el('div', { fontSize: '13px', color: '#86b8cc' }, 'Memuat…')
    );
  }

  let d;
  try { d = await rpc('asisten_smartwatch'); }
  catch(e) {
    box.replaceChildren(
      el('div', { fontFamily: '"Share Tech Mono", monospace', fontSize: '12px', letterSpacing: '.14em', textTransform: 'uppercase', color: '#4fe3ff', marginBottom: '8px' }, 'Detak jantung'),
      el('div', { fontSize: '12px', color: '#ff9a8a' }, 'Gagal: ' + e.message)
    );
    return;
  }

  box.replaceChildren();
  box.appendChild(el('div', { fontFamily: '"Share Tech Mono", monospace', fontSize: '12px', letterSpacing: '.14em', textTransform: 'uppercase', color: '#4fe3ff', marginBottom: '8px' }, 'Detak jantung'));

  const wrap = el('div');
  wrap.className = 'hr-isi';
  const terakhir = d.hr_terakhir;
  const stats = d.hr_stats || {};

  if (terakhir) {
    const bpm = terakhir.bpm;
    const warna = warnaBpm(bpm);
    const utama = el('div', { display: 'flex', alignItems: 'baseline', gap: '8px', marginBottom: '4px' });
    utama.append(
      el('span', { fontSize: '18px' }, '❤️'),
      el('span', { fontFamily: '"Share Tech Mono", monospace', fontSize: '34px', lineHeight: '1', color: warna, textShadow: `0 0 10px ${warna}80` }, String(bpm)),
      el('span', { fontSize: '13px', color: '#86b8cc' }, 'bpm')
    );
    wrap.appendChild(utama);
    wrap.appendChild(el('div', { fontSize: '11px', color: '#86b8cc', marginBottom: '8px' }, relatif(terakhir.waktu)));

    if (stats.n > 0) {
      const statsBox = el('div', { display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '4px', padding: '8px 0', borderTop: '1px solid rgba(79,227,255,.3)', borderBottom: '1px solid rgba(79,227,255,.3)', marginBottom: '8px' });
      for (const [label, val] of [['Rata', stats.rata], ['Min', stats.min], ['Max', stats.max]]) {
        const sel = el('div', { display: 'flex', flexDirection: 'column', alignItems: 'center' });
        sel.append(el('span', { fontSize: '10px', color: '#86b8cc' }, label), el('span', { fontFamily: '"Share Tech Mono", monospace', fontSize: '15px', color: '#e9fbff' }, String(val)));
        statsBox.appendChild(sel);
      }
      wrap.appendChild(statsBox);
    }
    const svg = grafikHR(d.hr_grafik, warna);
    if (svg) wrap.appendChild(svg);
  }

  // Suhu & Stres
  const barisTambahan = el('div', { display: 'flex', justifyContent: 'space-between', marginTop: '12px', fontFamily: '"Share Tech Mono", monospace', fontSize: '12px', color: '#86b8cc' });
  
  if (d.suhu) {
    barisTambahan.appendChild(el('span', {}, `🌡️ ${Number(d.suhu.nilai).toFixed(1)}°C`));
  }
  if (d.stres) {
    const labelStres = d.stres.level === 1 ? 'Rileks' : d.stres.level === 2 ? 'Normal' : 'Tinggi';
    barisTambahan.appendChild(el('span', {}, `🧠 ${labelStres} (${d.stres.skor})`));
  }
  if (d.suhu || d.stres) wrap.appendChild(barisTambahan);

  // Langkah
  if (d.langkah != null) {
    wrap.appendChild(el('div', { marginTop: '6px', fontFamily: '"Share Tech Mono", monospace', fontSize: '12px', color: '#86b8cc' }, `👣 ${Number(d.langkah).toLocaleString('id-ID')} langkah`));
  }

  box.appendChild(wrap);
}

export async function muatSmartwatch(){
  await renderSmartwatch($('hrPanel'));
}
