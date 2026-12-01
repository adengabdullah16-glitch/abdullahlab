// =========================================================================
// openrouter.js — klien OpenRouter, parsing tag, instruksi sistem.
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { EKS_AI } from './config.js';
import { ingatan, ingat, lupakan, DB } from './db.js';
import { konteksKesehatan } from './kesehatan.js';
import { rpc } from './supabase.js'; // Tambahan untuk data smartwatch

// Konteks berita dipasang oleh berita.js lewat hook global.
const hookKonteksBerita = () =>
  typeof window.__konteksBerita === 'function' ? window.__konteksBerita : null;

// Deteksi kata kunci untuk memicu ambil data smartwatch
const KATA_SMARTWATCH = /(tidur|sleep|bangun|istirahat|hrv|kesiapan|stamina|detak|jantung|suhu|stres)/i;

export function kunciOR(){
  const k = $('key').value.replace(/[\s​-‍﻿"'`]/g, '').replace(/^Bearer/i, '');
  if (!k) throw new Error('API key OpenRouter belum diisi. Buka Pengaturan.');
  if (!/^sk-or-/.test(k)) {
    throw new Error('API key OpenRouter tidak dikenali (harus diawali "sk-or-").');
  }
  if (/[^\x21-\x7E]/.test(k)) {
    throw new Error('API key OpenRouter mengandung karakter aneh. Salin ulang.');
  }
  return k;
}

// =========================================================================
// Instruksi sistem
// =========================================================================
export function instruksi(sehat = '', berita = '', smartwatch = ''){
  const nama = $('nama').value || 'Asisten';
  const m = MODE[S.mode];
  const sekarang = new Date().toLocaleString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit'
  });
  const format = `\n\nFORMAT WAJIB / REQUIRED FORMAT: start every reply with one expression label: ` +
    EKS_AI.map(k => `[${k}]`).join(' ') + `.`;

  // ---------- MODE TUTOR ----------
  if (!m.pribadi) {
    return m.gaya(nama) +
      (S.sesi?.topik ? ` Today's topic is "${window.__topikEn?.(S.sesi.topik) || ''}". Keep the conversation on this topic.` : '') +
      format +
      `\nAfter your reply, you may add at most ONE tag of each kind:` +
      `\n[kosakata: english word = arti bahasa Indonesia]` +
      `\n[koreksi: student's wrong phrase → correct phrase]`;
  }

  // ---------- MODE PRIBADI / SANTAI ----------
  const tahu = ingatan.fakta.length
    ? '\n\nYang kamu ketahui tentang pengguna:\n' + ingatan.fakta.map(f => '- ' + f.fakta).join('\n')
    : '';

  return m.gaya(nama) + ` Sekarang ${sekarang}.` +
    (berita ? `\n\n${berita}\n` : '') +
    (smartwatch ? `\n\nDATA SMARTWATCH (Huawei GT5):\n${smartwatch}\n` : '') + 
    ` Gunakan pengetahuan tentang pengguna secara wajar, jangan diumbar.` + format + `\n` +
    `Jika pengguna menyampaikan fakta penting tentang dirinya, tambahkan: [ingat: fakta singkat]. ` +
    `Jika pengguna meminta melupakan sesuatu, tambahkan [lupakan: kata kunci].\n` +
    `Contoh: [senang] Salam kenal, Pak Ade! [ingat: Nama pengguna Pak Ade, guru SMA]` + tahu +
    `\n\nPAPAN TULIS: jika pengguna meminta kamu MENCATAT sesuatu di papan, tambahkan: [papan: teks item].\n` +
    (sehat ? `\n${sehat}\n\nATURAN DATA KESEHATAN: untuk pertanyaan soal makan/kalori, jawab HANYA berdasarkan data di atas.` : '') +
    (kodeRahasiaAda() ? `\n\nMENCATAT: jika pengguna MELAPORKAN makanan/minuman, tambahkan [catat].` : '');
}

function kodeRahasiaAda(){ return !!$('kode').value.trim(); }

// =========================================================================
// Parsing tag
// =========================================================================
export function urai(raw){
  let t = String(raw || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
  let ekspresi = 'netral';
  const ingatanBaru = [], lupa = [], kosakata = [], koreksi = [], papan = [];
  let catat = false;

  t = t.replace(/\[ingat:\s*([^\]]+)\]/gi, (_, x) => { ingatanBaru.push(x); return ''; });
  t = t.replace(/\[lupakan:\s*([^\]]+)\]/gi, (_, x) => { lupa.push(x); return ''; });
  t = t.replace(/\[kosakata:\s*([^\]]+)\]/gi, (_, x) => { kosakata.push(x.trim()); return ''; });
  t = t.replace(/\[koreksi:\s*([^\]]+)\]/gi, (_, x) => { koreksi.push(x.trim().replace(/\s*-+>\s*/g, ' → ')); return ''; });
  t = t.replace(/\[catat\]/gi, () => { catat = true; return ''; });
  t = t.replace(/\[papan:\s*([^\]]+)\]/gi, (_, x) => { papan.push(x.trim()); return ''; });

  const m = t.match(/^\s*\[([a-zA-Z]+)\]\s*/);
  if (m) {
    if (EKS_AI.includes(m[1].toLowerCase())) ekspresi = m[1].toLowerCase();
    t = t.slice(m[0].length);
  }
  t = t.replace(/\[(netral|senang|berpikir|bingung|sedih|kaget)\]/gi, '').replace(/[*_#`]/g, '').trim();

  return { ekspresi, jawaban: t, ingatan: ingatanBaru, lupa, catat, kosakata, koreksi, papan };
}

// =========================================================================
// Panggilan generik
// =========================================================================
export async function panggilOR(messages, maxTokens = 3000, modelPakai = null){
  const key = kunciOR();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + key, 'X-Title': 'Asisten Berwajah' },
    body: JSON.stringify({
      model: modelPakai || $('model').value.trim() || 'openrouter/free',
      messages, max_tokens: maxTokens, temperature: 0.2,
      reasoning: { effort: 'low', exclude: true }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const m = data.error?.message || String(res.status);
    if (/image|vision|modalit/i.test(m)) throw new Error('OpenRouter: model ini tidak bisa membaca gambar.');
    throw new Error('OpenRouter: ' + m);
  }
  let isi = data.choices?.[0]?.message?.content;
  if (Array.isArray(isi)) isi = isi.map(p => p.text || '').join('');
  return String(isi || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
}

// =========================================================================
// Alur utama
// =========================================================================
export async function tanyaAI(pesan){
  const model = $('model').value.trim() || 'openrouter/free';
  
  // 1. Konteks Kesehatan (Kalori)
  const sehat = await konteksKesehatan(pesan);
  
  // 2. Konteks Smartwatch (Tidur/HR/Suhu/Stres)
  let sw = '';
  if (KATA_SMARTWATCH.test(pesan) && kodeRahasiaAda()) {
    try { sw = await rpc('asisten_smartwatch_teks'); } 
    catch(e) { console.warn('Gagal ambil data jam:', e.message); }
  }

  // 3. Konteks Berita
  const hBerita = hookKonteksBerita();
  const berita = hBerita ? await hBerita(pesan) : '';
  
  if (sehat || sw) status('Sedang berpikir…');

  const pribadi = MODE[S.mode].pribadi;
  const pesanKirim = [
    { role: 'system', content: instruksi(sehat, berita, sw) },
    ...(pribadi ? ingatan.riwayat : S.riwayatTutor).slice(-16),
    { role: 'user', content: pesan }
  ];

  let hasil = null, info = '';
  for (let coba = 1; coba <= 3 && !hasil; coba++) {
    if (coba > 1) status('Jawaban kosong, mencoba lagi (' + coba + '/3)…');
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + kunciOR(), 'X-Title': 'Asisten Berwajah' },
      body: JSON.stringify({ model, messages: pesanKirim, max_tokens: 3000, reasoning: { effort: 'low', exclude: true } })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      let msg = 'OpenRouter: ' + (data.error?.message || ('gagal dihubungi (' + res.status + ')'));
      if (res.status === 401) msg += ' — API key tidak terbaca.';
      if (res.status === 429) msg = 'Batas pemakaian model gratis tercapai.';
      if (/data policy/i.test(msg)) msg += ' — Buka openrouter.ai/settings/privacy.';
      throw new Error(msg);
    }
    const c = data.choices?.[0];
    let isi = c?.message?.content;
    if (Array.isArray(isi)) isi = isi.map(p => p.text || '').join('');
    const h = urai(isi);
    info = 'model: ' + (data.model || model);
    if (h.jawaban) hasil = h;
  }
  if (!hasil) throw new Error('Model tidak memberi jawaban.');

  const balasan = `[${hasil.ekspresi}] ${hasil.jawaban}`;
  if (!pribadi) {
    S.riwayatTutor.push({ role: 'user', content: pesan }, { role: 'assistant', content: balasan });
    return hasil;
  }

  ingatan.riwayat.push({ role: 'user', content: pesan }, { role: 'assistant', content: balasan });
  DB.simpanPesan('user', pesan).then(() => DB.simpanPesan('assistant', balasan));
  for (const x of hasil.lupa) await lupakan(x);
  for (const x of hasil.ingatan) await ingat(x);
  for (const x of hasil.papan || []) { if (typeof window.__tambahPapan === 'function') await window.__tambahPapan(x); }
  if (hasil.catat && typeof window.__buatDraf === 'function') window.__buatDraf(pesan, 'chat');

  return hasil;
}
