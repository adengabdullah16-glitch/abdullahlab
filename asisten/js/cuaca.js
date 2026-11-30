// =========================================================================
// cuaca.js — panel cuaca kompak: ikon, suhu, 3 metrik, strip 5 jam.
// Data: Open-Meteo (gratis, tanpa API key). Koordinat Pandeglang.
// Layout ditulis sebagai inline style agar tidak bisa tertimpa CSS lain.
// =========================================================================

const LAT = -6.31;
const LON = 106.11;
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

function emojiCuaca(kode){ return (CUACA[kode] || ['❓', '—'])[0]; }
function labelCuaca(kode){ return (CUACA[kode] || ['❓', '—'])[1]; }

function angka(x, desimal = 0){
  const n = Number(x);
  if (!Number.isFinite(n)) return '—';
  return desimal ? n.toFixed(desimal) : Math.round(n).toString();
}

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

// Helper buat elemen dengan style inline.
function el(tag, style, text){
  const e = document.createElement(tag);
  if (style) Object.assign(e.style, style);
  if (text != null) e.textContent = text;
  return e;
}

// Bangun satu kotak jam di strip.
function jamItem(jam, kode, suhu){
  return el('div', {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '2px',
    padding: '6px 2px',
    background: 'rgba(79,227,255,.05)',
    border: '1px solid rgba(79,227,255,.2)',
    borderRadius: '2px',
    minWidth: '0'
  }, null).appendChild
    ? (() => {
        const w = el('div', {
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: '2px',
          padding: '6px 2px',
          background: 'rgba(79,227,255,.05)',
          border: '1px solid rgba(79,227,255,.2)',
          borderRadius: '2px',
          minWidth: '0'
        });
        w.append(
          el('div', {
            fontFamily: '"Share Tech Mono", monospace',
            fontSize: '11px',
            color: '#86b8cc',
            lineHeight: '1'
          }, jam),
          el('div', {
            fontSize: '20px',
            lineHeight: '1'
          }, emojiCuaca(kode)),
          el('div', {
            fontFamily: '"Share Tech Mono", monospace',
            fontSize: '13px',
            color: '#e9fbff',
            textShadow: '0 0 6px rgba(79,227,255,.5)',
            lineHeight: '1'
          }, angka(suhu) + '°')
        );
        return w;
      })()
    : null;
}

export async function renderCuaca(box){
  if (!box) return;
  box.textContent = 'Memuat…';

  let d;
  try { d = await ambilCuaca(); }
  catch(e) {
    box.replaceChildren();
    const p = el('div', { fontSize: '13px', color: '#86b8cc' }, 'Cuaca tidak tersedia.');
    const b = el('button', {
      marginTop: '6px',
      padding: '6px 12px',
      border: '1px solid rgba(79,227,255,.35)',
      background: 'transparent',
      color: '#4fe3ff',
      fontFamily: 'inherit',
      cursor: 'pointer'
    }, 'Coba lagi');
    b.type = 'button';
    b.onclick = () => renderCuaca(box);
    box.append(p, b);
    return;
  }

  const c = d.current || {};
  const h = d.hourly || {};
  const kode = c.weather_code;

  box.replaceChildren();

  // ===== Blok utama: ikon + suhu + label =====
  const utama = el('div', {
    display: 'flex',
    flexDirection: 'row',
    alignItems: 'center',
    gap: '14px',
    marginBottom: '10px'
  });
  utama.append(
    el('div', {
      fontSize: '52px',
      lineHeight: '1',
      flex: '0 0 auto',
      filter: 'drop-shadow(0 0 8px rgba(79,227,255,.5))'
    }, emojiCuaca(kode)),
    el('div', {
      display: 'flex',
      flexDirection: 'column',
      gap: '2px',
      minWidth: '0',
      flex: '1 1 auto'
    }, null)
  );
  const info = utama.lastChild;
  info.append(
    el('div', {
      fontFamily: '"Share Tech Mono", monospace',
      fontSize: '36px',
      lineHeight: '1',
      color: '#e9fbff',
      textShadow: '0 0 10px rgba(79,227,255,.7)'
    }, angka(c.temperature_2m) + '°C'),
    el('div', {
      fontFamily: '"Share Tech Mono", monospace',
      fontSize: '13px',
      letterSpacing: '.1em',
      textTransform: 'uppercase',
      color: '#86b8cc'
    }, labelCuaca(kode))
  );
  box.appendChild(utama);

  // ===== Baris metrik: 3 kolom sejajar =====
  const metrik = el('div', {
    display: 'grid',
    gridTemplateColumns: 'repeat(3, 1fr)',
    gap: '6px',
    padding: '8px 0',
    borderTop: '1px solid rgba(79,227,255,.3)',
    borderBottom: '1px solid rgba(79,227,255,.3)'
  });
  const sel = (ikonTeks, isi, judul) => {
    const w = el('div', {
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: '2px',
      minWidth: '0',
      textAlign: 'center'
    });
    w.title = judul;
    w.append(
      el('span', { fontSize: '16px', lineHeight: '1' }, ikonTeks),
      el('span', {
        fontFamily: '"Share Tech Mono", monospace',
        fontSize: '12px',
        color: '#d4f3ff',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        maxWidth: '100%'
      }, isi)
    );
    return w;
  };
  metrik.append(
    sel('💧', angka(c.relative_humidity_2m) + '%', 'Kelembapan'),
    sel('💨', angka(c.wind_speed_10m, 1) + ' km/j', 'Kec. angin'),
    sel('🌡', angka(c.pressure_msl) + ' hPa', 'Tekanan udara')
  );
  box.appendChild(metrik);

  // ===== Strip 5 jam ke depan =====
  const times = h.time || [];
  const temps = h.temperature_2m || [];
  const kodes = h.weather_code || [];
  const sekarang = new Date();
  let mulai = 0;
  for (let i = 0; i < times.length; i++) {
    if (new Date(times[i]) >= sekarang) { mulai = i; break; }
  }
  const mulaiSetelah = Math.min(times.length - 1, mulai + 1);
  const potong = [];
  for (let i = mulaiSetelah; i < times.length && potong.length < JAM_KE_DEPAN; i++) {
    potong.push(i);
  }

  if (potong.length) {
    const wrap = el('div', { marginTop: '10px' });
    wrap.append(
      el('div', {
        fontFamily: '"Share Tech Mono", monospace',
        fontSize: '11px',
        letterSpacing: '.12em',
        textTransform: 'uppercase',
        color: '#86b8cc',
        marginBottom: '6px'
      }, JAM_KE_DEPAN + ' jam ke depan')
    );
    const strip = el('div', {
      display: 'grid',
      gridTemplateColumns: `repeat(${JAM_KE_DEPAN}, 1fr)`,
      gap: '4px'
    });
    for (const i of potong) {
      const jam = new Date(times[i])
        .toLocaleTimeString('id-ID', { hour: '2-digit', hour12: false })
        .slice(0, 2);
      const w = el('div', {
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '2px',
        padding: '6px 2px',
        background: 'rgba(79,227,255,.05)',
        border: '1px solid rgba(79,227,255,.2)',
        borderRadius: '2px',
        minWidth: '0'
      });
      w.append(
        el('div', {
          fontFamily: '"Share Tech Mono", monospace',
          fontSize: '11px',
          color: '#86b8cc',
          lineHeight: '1'
        }, jam),
        el('div', { fontSize: '20px', lineHeight: '1' }, emojiCuaca(kodes[i])),
        el('div', {
          fontFamily: '"Share Tech Mono", monospace',
          fontSize: '13px',
          color: '#e9fbff',
          textShadow: '0 0 6px rgba(79,227,255,.5)',
          lineHeight: '1'
        }, angka(temps[i]) + '°')
      );
      strip.appendChild(w);
    }
    wrap.appendChild(strip);
    box.appendChild(wrap);
  }
}
