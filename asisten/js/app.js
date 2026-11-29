import { $, panggilOR, awan } from './config.js';
import { MODE, state, hooks } from './state.js';
import { status, tambah, urai, initPengaturanUI, cariMode } from './ui.js';
import { setEkspresi, initWajah } from './face.js';
import { initHud, KATA_TEMA, setTema } from './hud.js';
import {
  bukaKunciSuara,
  hentikanSuara,
  ucapkan,
  dengar,
  stopListen,
  initVoice,
  hasSpeech,
  hasMic,
  fishAktif
} from './voice.js';
import { parsePerintahBerita, ambilBerita, jalankanPerintahBerita } from './berita.js';
import { parsePerintahTimer, jalankanPerintahTimer, initTimer } from './timer.js';
import { parsePerintahPengingat, jalankanPerintahPengingat } from './reminder.js';
import { parsePerintahLMS, jalankanPerintahLMS } from './lms.js';
import {
  mulaiSesiTutor,
  catatSesiTutor,
  renderTutorBar,
  akhiriSesiTutor
} from './tutor.js';
import {
  DB,
  renderFakta,
  muatSemua,
  bangunKonteksKesehatan,
  KATA_SIMPAN,
  KATA_BATAL,
  batalkanDraf,
  simpanDraf,
  buatDraf,
  kirimFoto,
  sapaJikaPerlu,
  initHealth
} from './health.js';

export function setSibuk(v, eks = 'netral', st = '') {
  state.sibuk = v;
  $('kirim').disabled = v;
  if (v) {
    setEkspresi(eks);
    if (st) status(st);
  } else if (!state.bicara && !state.mendengar) {
    setEkspresi('netral');
  }
}

let gantiModeFn = async () => {};

function handlePilihTopikTutor(t) {
  mulaiSesiTutor(t.label);
  renderTutorBar(handlePilihTopikTutor, handleAkhiriSesiTutor);
  tambah(`Topik dipilih: ${t.label}`, 'n');
  kirim(t.prompt);
}

function handleAkhiriSesiTutor() {
  akhiriSesiTutor({ setSibuk, ucapkan });
}

export async function kirim(teks, { dariSuara = false } = {}) {
  teks = String(teks || '').trim();
  if (!teks || state.sibuk) return;
  bukaKunciSuara();
  hentikanSuara();

  const m = cariMode(teks);
  if (m) {
    $('teks').value = '';
    if (state.mode === 'tutor' && m.mode !== 'tutor' && dariSuara && !m.slash) {
      tambah(teks, 'u');
      const tolak = 'Untuk keluar dari mode Tutor, ketik /pribadi atau /santai ya.';
      tambah(tolak, 'a');
      await ucapkan('Please type slash pribadi or slash santai to leave tutor mode.', 'bingung');
      return;
    }
    tambah(teks, 'u');
    await gantiModeFn(m.mode);
    return;
  }

  const mTema = teks.match(KATA_TEMA);
  if (mTema) {
    $('teks').value = '';
    tambah(teks, 'u');
    const keHud = /^(hud|jarvis|futuristik)$/i.test(mTema[1]);
    setTema(keHud ? 'hud' : 'biasa');
    const balasan = keHud ? 'Tampilan HUD futuristik aktif.' : 'Tampilan kembali ke biasa.';
    tambah(balasan, 'a');
    status(balasan);
    await ucapkan(balasan, 'senang');
    return;
  }

  const cmdTimer = parsePerintahTimer(teks);
  if (cmdTimer) {
    $('teks').value = '';
    tambah(teks, 'u');
    await jalankanPerintahTimer(cmdTimer);
    return;
  }

  if (MODE[state.mode].pribadi) {
    const cmdPengingat = parsePerintahPengingat(teks);
    if (cmdPengingat) {
      $('teks').value = '';
      tambah(teks, 'u');
      await jalankanPerintahPengingat(cmdPengingat, { setSibuk, ucapkan });
      return;
    }

    const cmdLMS = parsePerintahLMS(teks);
    if (cmdLMS) {
      $('teks').value = '';
      tambah(teks, 'u');
      await jalankanPerintahLMS(cmdLMS, { setSibuk, ucapkan });
      return;
    }

    const cmdBerita = parsePerintahBerita(teks);
    if (cmdBerita) {
      $('teks').value = '';
      tambah(teks, 'u');
      await jalankanPerintahBerita(cmdBerita, { setSibuk, ucapkan });
      return;
    }

    if (state.draf && KATA_SIMPAN.test(teks)) {
      $('teks').value = '';
      tambah(teks, 'u');
      await simpanDraf();
      return;
    }
    if (state.draf && KATA_BATAL.test(teks)) {
      $('teks').value = '';
      tambah(teks, 'u');
      batalkanDraf(false);
      return;
    }
    if (state.draf) batalkanDraf(true);
  }

  tambah(teks, 'u');
  $('teks').value = '';
  setSibuk(true, 'berpikir', 'Berpikir…');

  try {
    const nama = $('nama').value || 'Jarvis';
    const isPribadi = MODE[state.mode].pribadi;
    const faktaTeks = isPribadi ? state.fakta.map(x => x.teks).join('; ') : '';
    const kes = isPribadi ? await bangunKonteksKesehatan() : '';
    const topikAktif = (!isPribadi && state.sesi?.topik) ? `\nCurrent topic: ${state.sesi.topik}.` : '';
    const sys = MODE[state.mode].gaya(nama) +
      (isPribadi
        ? ' Awali jawaban dengan satu tag ekspresi dari: [senang], [netral], [berpikir], [bingung], [sedih], [kaget].' +
          ' Jika pengguna meminta mengingat informasi penting tentang dirinya, sertakan [ingat: fakta singkat].' +
          ' Jika pengguna meminta melupakan sesuatu, sertakan [lupakan: kata kunci].' +
          (awan()
            ? ' Jika pengguna memberi tahu bahwa ia baru makan/minum atau berolahraga (bukan sekadar bertanya), sertakan [catat] di akhir.' + kes
            : '') +
          (faktaTeks ? `\nFakta yang diingat: ${faktaTeks}` : '')
        : topikAktif +
          ' Start your reply with one emotion tag from: [senang], [netral], [berpikir], [bingung], [sedih], [kaget].' +
          ' When introducing a helpful new English word, add [kosakata: word = arti singkat].' +
          ' When gently recasting an error, add [koreksi: salah -> benar].');

    const riwAktif = isPribadi ? state.riwayat : state.riwayatTutor;
    const pesan = [{ role: 'system', content: sys }, ...riwAktif.slice(-10), { role: 'user', content: teks }];
    const raw = await panggilOR(pesan);
    const h = urai(raw);

    if (isPribadi) {
      for (const f of h.ingatan) await DB.tambahFakta(f);
      for (const k of h.lupa) {
        const cocok = state.fakta.filter(x => x.teks.toLowerCase().includes(k.toLowerCase()));
        for (const c of cocok) await DB.hapusFaktaId(c.id);
      }
      if (h.ingatan.length || h.lupa.length) renderFakta();
      await DB.simpanPesan('user', teks);
      await DB.simpanPesan('assistant', `[${h.ekspresi}] ${h.jawaban}`);
    } else {
      state.riwayatTutor.push({ role: 'user', content: teks });
      state.riwayatTutor.push({ role: 'assistant', content: `[${h.ekspresi}] ${h.jawaban}` });
      state.riwayatTutor = state.riwayatTutor.slice(-12);
      catatSesiTutor(h);
    }

    setSibuk(false);
    tambah(h.jawaban, 'a');
    status('Siap');
    await ucapkan(h.jawaban, h.ekspresi);

    if (isPribadi && h.catat && awan()) {
      await buatDraf(teks);
    }
  } catch (e) {
    setSibuk(false);
    tambah(e.message, 'e');
    status('Terjadi kesalahan');
    setEkspresi('bingung');
    setTimeout(() => { if (!state.bicara && !state.mendengar && !state.sibuk) setEkspresi('netral'); }, 1500);
  }
}

hooks.onSend = kirim;

gantiModeFn = initPengaturanUI({
  onGantiMode: k => gantiModeFn(k),
  onUcap: ucapkan,
  onBukaKunci: bukaKunciSuara,
  onHentikanSuara: hentikanSuara,
  onRenderTutorBar: () => renderTutorBar(handlePilihTopikTutor, handleAkhiriSesiTutor),
  onMulaiSesiTutor: mulaiSesiTutor
});

initWajah();
initVoice();
initTimer({ ucapkan });
initHealth({ setSibuk, ucapkan });
initHud({
  ambilBerita,
  fishAktif,
  hasSpeech,
  hasMic
});

$('f').onsubmit = e => {
  e.preventDefault();
  kirim($('teks').value);
};

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

(async () => {
  await muatSemua();
  await sapaJikaPerlu();
})();
