// =========================================================================
// openrouter.js — klien OpenRouter, parsing tag, instruksi sistem.
// Tag yang dikenali:
//   [netral]/[senang]/…       → ekspresi wajah
//   [ingat: ...]              → simpan fakta
//   [lupakan: ...]            → hapus fakta
//   [catat]                   → picu draf kalori (draf-kalori.js)
//   [papan: ...]              → tambah item ke papan tulis (papan.js)
//   [kosakata: ...]           → mode Tutor: catat kosakata
//   [koreksi: ...]            → mode Tutor: catat koreksi
// =========================================================================
import { $, status } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { EKS_AI } from './config.js';
import { ingatan, ingat, lupakan, DB } from './db.js';
import { konteksKesehatan } from './kesehatan.js';

// Konteks berita dipasang oleh berita.js lewat hook global.
const hookKonteksBerita = () =>
  typeof window.__konteksBerita === 'function' ? window.__konteksBerita : null;

// Bersihkan API key OpenRouter: buang spasi, baris baru, karakter tak terlihat,
// tanda kutip, dan awalan "Bearer".
export function kunciOR(){
  const k = $('key').value.replace(/[\s​-‍﻿"'`]/g, '').replace(/^Bearer/i, '');
  if (!k) throw new Error('API key OpenRouter belum diisi. Buka Pengaturan.');
  if (!/^sk-or-/.test(k)) {
    throw new Error('API key OpenRouter tidak dikenali (harus diawali "sk-or-"). Pastikan yang ditempel adalah key OpenRouter, bukan key Supabase atau Gemini.');
  }
  if (/[^\x21-\x7E]/.test(k)) {
    throw new Error('API key OpenRouter mengandung karakter aneh. Salin ulang dari openrouter.ai/settings/keys.');
  }
  return k;
}

// =========================================================================
// Instruksi sistem
// =========================================================================
export function instruksi(sehat = '', berita = ''){
  const KATA_TIDUR = /(tidur|sleep|bangun|istirahat|hrv|kesiapan|stamina)/i;
  const nama = $('nama').value || 'Asisten';
  const m = MODE[S.mode];
  const sekarang = new Date().toLocaleString('id-ID', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
    hour: '2-digit', minute: '2-digit'
  });
  const format = `\n\nFORMAT WAJIB / REQUIRED FORMAT: start every reply with one expression label: ` +
    EKS_AI.map(k => `[${k}]`).join(' ') + `.`;

  // ---------- MODE TUTOR ----------
  if (!m.pribadi) {
    return m.gaya(nama) +
      (S.sesi?.topik
        ? ` Today's topic is "${window.__topikEn?.(S.sesi.topik) || ''}". Keep the conversation on this topic.`
        : '') +
      format +
      `\nAfter your reply, you may add at most ONE tag of each kind (they are hidden from the student):` +
      `\n[kosakata: english word = arti bahasa Indonesia] when you introduce or the student uses a useful new word;` +
      `\n[koreksi: student's wrong phrase → correct phrase] when you recast a mistake.` +
      `\nExample: [senang] Great job! You can say: "I like football." What sport do you like? ` +
      `[koreksi: I like play football → I like playing football] [kosakata: sport = olahraga]`;
  }

  // ---------- MODE PRIBADI / SANTAI ----------
  const tahu = ingatan.fakta.length
    ? '\n\nYang kamu ketahui tentang pengguna:\n' + ingatan.fakta.map(f => '- ' + f.fakta).join('\n')
    : '';

  return m.gaya(nama) + ` Sekarang ${sekarang}.` +
    (berita ? `\n\n${berita}\n` : '') +
    (smartwatch ? `\n\nDATA SMARTWATCH:\n${smartwatch}\n` : '') + 
    ` Gunakan pengetahuan tentang pengguna secara wajar, jangan diumbar.` + format + `\n` +
    `Jika pengguna menyampaikan fakta penting tentang dirinya yang berguna untuk percakapan berikutnya ` +
    `(nama, pekerjaan, keluarga, kebiasaan, preferensi, rencana), tambahkan di akhir: ` +
    `[ingat: fakta singkat sudut pandang orang ketiga]. ` +
    `Jangan mengulang fakta yang sudah diketahui. Jika pengguna meminta melupakan sesuatu, ` +
    `tambahkan [lupakan: kata kunci].\n` +
    `Contoh: [senang] Salam kenal, Pak Adeng! [ingat: Nama pengguna Pak Adeng, guru SMA]` + tahu +
    // --- PAPAN TULIS ---
    `\n\nPAPAN TULIS: jika pengguna meminta kamu MENCATAT sesuatu di papan ` +
    `(daftar tugas, belanja, poin rapat, hal yang harus diingat), ` +
    `tambahkan satu tag per item di akhir jawaban: [papan: teks item]. ` +
    `Jawab singkat bahwa kamu sudah menuliskannya. ` +
    `Jangan pakai [papan:] untuk obrolan biasa atau untuk hal yang seharusnya masuk ingatan permanen.\n` +
    // --- KESEHATAN ---
    (sehat
      ? `\n${sehat}\n\nATURAN DATA KESEHATAN: untuk pertanyaan soal makan, kalori, atau olahraga, ` +
        `jawab HANYA berdasarkan data di atas. Jangan mengarang catatan atau angka. ` +
        `Sebut angka sebagai perkiraan dan bulatkan. Bukan saran medis. ` +
        `Jangan pakai [ingat:] untuk angka harian.`
      : '') +
    // --- MENCATAT KALORI ---
    (kodeRahasiaAda()
      ? `\n\nMENCATAT: jika pengguna MELAPORKAN makanan/minuman yang sudah atau sedang ia konsumsi, ` +
        `atau olahraga yang sudah ia lakukan (bukan sekadar bertanya atau berencana), ` +
        `tambahkan [catat] di akhir jawaban, dan jawab singkat bahwa kamu akan menghitung perkiraannya. ` +
        `Jangan menyebut angka kalori sendiri; perhitungan dilakukan terpisah.`
      : `\n\nKamu tidak bisa mencatat makanan; bila pengguna ingin mencatat, arahkan ke bot Telegram-nya.`);
}

function kodeRahasiaAda(){ return !!$('kode').value.trim(); }

// =========================================================================
// Parsing tag pada jawaban AI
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
  t = t.replace(/\[(netral|senang|berpikir|bingung|sedih|kaget)\]/gi, '')
       .replace(/[*_#`]/g, '')
       .trim();

  return { ekspresi, jawaban: t, ingatan: ingatanBaru, lupa, catat, kosakata, koreksi, papan };
}

// =========================================================================
// Panggilan generik ke OpenRouter (dipakai juga oleh draf-kalori.js, foto.js)
// =========================================================================
export async function panggilOR(messages, maxTokens = 3000, modelPakai = null){
  const key = kunciOR();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + key,
      'X-Title': 'Asisten Berwajah'
    },
    body: JSON.stringify({
      model: modelPakai || $('model').value.trim() || 'openrouter/free',
      messages,
      max_tokens: maxTokens,
      temperature: 0.2,
      reasoning: { effort: 'low', exclude: true }
    })
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error) {
    const m = data.error?.message || String(res.status);
    if (/image|vision|modalit/i.test(m)) {
      throw new Error('OpenRouter: model ini tidak bisa membaca gambar. Isi "Model untuk foto" di Pengaturan dengan model vision :free. (' + m + ')');
    }
    throw new Error('OpenRouter: ' + m);
  }
  let isi = data.choices?.[0]?.message?.content;
  if (Array.isArray(isi)) isi = isi.map(p => p.text || '').join('');
  return String(isi || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
}

// =========================================================================
// Alur utama obrolan
// =========================================================================
export async function tanyaAI(pesan){
  const model = $('model').value.trim() || 'openrouter/free';
  const sehat = await konteksKesehatan(pesan);
  const hBerita = hookKonteksBerita();
  const berita = hBerita ? await hBerita(pesan) : '';
   // 2. Ambil data Smartwatch (Tidur/HR) jika relevan
  let sw = '';
  if (KATA_TIDUR.test(pesan) && $('kode').value.trim()) {
    try {
      sw = await rpc('asisten_smartwatch_teks');
    } catch(e) { console.warn('Gagal ambil data jam:', e.message); }
  }
  
  if (sehat) status('Sedang berpikir…');

  const pribadi = MODE[S.mode].pribadi;
  const pesanKirim = [
    { role: 'system', content: instruksi(sehat, berita) },
    ...(pribadi ? ingatan.riwayat : S.riwayatTutor).slice(-16),
    { role: 'user', content: pesan }
  ];

  let hasil = null, info = '';
  for (let coba = 1; coba <= 3 && !hasil; coba++) {
    if (coba > 1) status('Jawaban kosong, mencoba lagi (' + coba + '/3)…');
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': 'Bearer ' + kunciOR(),
        'X-Title': 'Asisten Berwajah'
      },
      body: JSON.stringify({
        model,
        messages: pesanKirim,
        max_tokens: 3000,
        reasoning: { effort: 'low', exclude: true }
      })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data.error) {
      let msg = 'OpenRouter: ' + (data.error?.message || ('gagal dihubungi (' + res.status + ')'));
      if (res.status === 401) msg += ' — API key tidak terbaca atau tidak berlaku. Buka Pengaturan, tempel ulang key, lalu tekan "Cek API key".';
      if (res.status === 429) msg = 'Batas pemakaian model gratis tercapai. Tunggu sebentar atau coba model lain. (' + msg + ')';
      if (/data policy/i.test(msg)) msg += ' — Buka openrouter.ai/settings/privacy dan izinkan endpoint model gratis.';
      throw new Error(msg);
    }
    const c = data.choices?.[0];
    let isi = c?.message?.content;
    if (Array.isArray(isi)) isi = isi.map(p => p.text || '').join('');
    const h = urai(isi);
    info = 'model: ' + (data.model || model) + ', finish: ' + (c?.finish_reason || '-');
    if (h.jawaban) hasil = h;
  }
  if (!hasil) {
    throw new Error('Model tidak memberi jawaban setelah 3 kali coba (' + info + '). ' +
      'Coba lagi, atau isi kolom Model dengan ID model :free tertentu.');
  }

  const balasan = `[${hasil.ekspresi}] ${hasil.jawaban}`;

  // ---------- MODE TUTOR ----------
  if (!pribadi) {
    S.riwayatTutor.push({ role: 'user', content: pesan }, { role: 'assistant', content: balasan });
    if (!S.sesi) window.__sesiBaru?.();
    if (S.sesi) {
      S.sesi.giliran++;
      for (const x of hasil.kosakata) {
        if (x.length <= 80 && !S.sesi.kosakata.includes(x) && S.sesi.kosakata.length < 30) {
          S.sesi.kosakata.push(x);
        }
      }
      for (const x of hasil.koreksi) {
        if (x.length <= 160 && !S.sesi.koreksi.includes(x) && S.sesi.koreksi.length < 30) {
          S.sesi.koreksi.push(x);
        }
      }
    }
    return hasil;
  }

  // ---------- MODE PRIBADI / SANTAI ----------
  ingatan.riwayat.push(
    { role: 'user', content: pesan },
    { role: 'assistant', content: balasan }
  );
  DB.simpanPesan('user', pesan).then(() => DB.simpanPesan('assistant', balasan));

  // Proses tag
  for (const x of hasil.lupa) await lupakan(x);
  for (const x of hasil.ingatan) await ingat(x);
  for (const x of hasil.papan || []) {
    if (typeof window.__tambahPapan === 'function') await window.__tambahPapan(x);
  }
  if (hasil.catat && typeof window.__buatDraf === 'function') {
    window.__buatDraf(pesan, 'chat');
  }

  return hasil;
}
