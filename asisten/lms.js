// =========================================================================
// lms.js — baca jadwal LMS via rpcLMS (dipakai sapaan & HUD)
// =========================================================================
import { $ } from './dom.js';
import { awanLMS, rpcLMS } from './supabase.js';

// Tanggal lokal YYYY-MM-DD, dengan offset hari.
export const tglLokal = (geser = 0) => {
  const d = new Date(Date.now() - geser * 86400000);
  return d.getFullYear() + '-' +
    String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
};

// Jadwal hari ini (default) atau tanggal tertentu.
export async function jadwal(tanggal = tglLokal(0)){
  if (!awanLMS()) return null;
  try {
    return await rpcLMS('asisten_lms_jadwal', { p_tanggal: tanggal });
  } catch(e) {
    console.warn('LMS jadwal:', e.message);
    return null;
  }
}
