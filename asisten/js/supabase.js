// =========================================================================
// supabase.js — klien Supabase (RPC) + LMS
// =========================================================================
import { SUPABASE_URL, SUPABASE_ANON_KEY, LMS_URL, LMS_ANON_KEY } from './config.js';
import { $ } from './dom.js';

// Header Supabase: kunci publishable (sb_publishable_…) cukup di "apikey";
// kunci anon lama (JWT, diawali eyJ) juga dikirim sebagai Authorization.
export const hdrSupabase = () => SUPABASE_ANON_KEY.startsWith('eyJ')
  ? { 'apikey': SUPABASE_ANON_KEY, 'Authorization': 'Bearer ' + SUPABASE_ANON_KEY }
  : { 'apikey': SUPABASE_ANON_KEY };

export const hdrLMS = () => LMS_ANON_KEY.startsWith('eyJ')
  ? { 'apikey': LMS_ANON_KEY, 'Authorization': 'Bearer ' + LMS_ANON_KEY }
  : { 'apikey': LMS_ANON_KEY };

// true bila Supabase dikonfigurasi DAN kode rahasia sudah diisi.
export const awan = () =>
  !!(SUPABASE_URL && SUPABASE_ANON_KEY && $('kode')?.value.trim());

export const awanLMS = () => !!(LMS_URL && LMS_ANON_KEY);

async function panggilRPC(url, fn, args) {
  const res = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...hdrSupabase() },
    body: JSON.stringify({ p_kode: $('kode').value.trim(), ...args })
  });
  const t = await res.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch(e) { d = t; }
  if (!res.ok) {
    const m = 'Supabase: ' + (d?.message || res.status);
    throw new Error(/kode salah/i.test(m) ? 'Kode rahasia salah. Periksa di Pengaturan.' : m);
  }
  return d;
}

export const rpc = (fn, args = {}) => panggilRPC(SUPABASE_URL, fn, args);

export async function rpcLMS(fn, args = {}) {
  const res = await fetch(LMS_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...hdrLMS() },
    body: JSON.stringify({ p_kode: $('kode').value.trim(), ...args })
  });
  const t = await res.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch(e) { d = t; }
  if (!res.ok) throw new Error('LMS: ' + (d?.message || res.status));
  return d;
}
