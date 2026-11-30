// =========================================================================
// openrouter.js — klien OpenRouter, parsing tag, instruksi sistem
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { EKS_AI } from './config.js';
import { ingatan, ingat, lupakan, DB } from './db.js';
import { konteksKesehatan } from './kesehatan.js';

// [rekonstruksi] Konteks berita dipasang oleh berita.js (Batch 4) lewat hook global.
const hookKonteksBerita = () => typeof window.__konteksBerita === 'function' ? window.__konteksBerita : null;

// Bersihkan API key OpenRouter: buang spasi, baris baru, karakter tak terlihat,
// tanda kutip, dan awalan "Bearer".
export function kunci
