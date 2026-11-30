// =========================================================================
// dom.js — utilitas DOM & localStorage
// =========================================================================
export const $ = id => document.getElementById(id);

export const simpanLS = (k, v) => { try { localStorage.setItem('asw_' + k, v); } catch(e){} };
export const ambilLS  = k => { try { return localStorage.getItem('asw_' + k); } catch(e){ return null; } };
export const ambilJSON = (k, d) => { try { return JSON.parse(ambilLS(k)) ?? d; } catch(e){ return d; } };

// Tulis status di bawah judul.
export function status(t){ $('status').textContent = t; }

// Tambah satu balon pesan ke #log.
export function tambah(teks, kelas){
  const d = document.createElement('div');
  d.className = 'msg ' + kelas;
  d.textContent = teks;
  $('log').appendChild(d);
  $('log').scrollTop = $('log').scrollHeight;
  return d;
}
