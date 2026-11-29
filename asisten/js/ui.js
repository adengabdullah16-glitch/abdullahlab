import { $, simpanLS, ambilLS, rpc, rpcLMS, kunciOR, awan, awanLMS } from './config.js';
import { MODE, state, hooks } from './state.js';

export const HARI_ID = ['minggu', 'senin', 'selasa', 'rabu', 'kamis', 'jumat', 'sabtu'];
export const NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function status(t) {
  $('status').textContent = t;
}

export function tambah(teks, kelas) {
  const d = document.createElement('div');
  d.className = 'msg ' + kelas;
  d.textContent = teks;
  $('log').appendChild(d);
  $('log').scrollTop = $('log').scrollHeight;
}

export function tambahFoto(dataUrl, teks) {
  const d = document.createElement('div');
  d.className = 'msg u';
  const img = document.createElement('img');
  img.className = 'fotoKirim';
  img.src = dataUrl;
  img.alt = 'Foto yang dikirim';
  d.appendChild(img);
  if (teks) d.appendChild(document.createTextNode(teks));
  $('log').appendChild(d);
  $('log').scrollTop = $('log').scrollHeight;
}

export function kartuTeks(judul, baris) {
  const box = document.createElement('div');
  box.className = 'msg a draf';
  const h = document.createElement('b');
  h.textContent = judul;
  box.appendChild(h);
  for (const b of baris) {
    const d = document.createElement('div');
    if (b.startsWith('·')) d.className = 'small';
    d.textContent = b;
    box.appendChild(d);
  }
  $('log').appendChild(box);
  $('log').scrollTop = $('log').scrollHeight;
}

export const tglLokal = (geser = 0) => {
  const d = new Date(Date.now() - geser * 86400000);
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
};

export const tglLokalDari = d =>
  d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');

export const ribuan = n => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');

export const rg = (a, b) => {
  a = Math.round(a / 10) * 10;
  b = Math.round(b / 10) * 10;
  return a === b ? `${a}` : `${a}–${b}`;
};

export const rgT = (a, b) => {
  a = Math.round(a / 10) * 10;
  b = Math.round(b / 10) * 10;
  return a === b ? ribuan(a) : ribuan(a) + '–' + ribuan(b);
};

export function lalu(iso) {
  if (!iso) return '';
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 60 ? m + ' menit lalu' : m < 1440 ? Math.round(m / 60) + ' jam lalu' : Math.round(m / 1440) + ' hari lalu';
}

export function urai(raw) {
  let t = String(raw || '').replace(/<think>[\s\S]*?(<\/think>|$)/gi, '').trim();
  let ekspresi = 'netral';
  const ingatan = [], lupa = [], kosakata = [], koreksi = [];
  t = t.replace(/\[ingat:\s*([^\]]+)\]/gi, (_, x) => { ingatan.push(x); return ''; });
  t = t.replace(/\[lupakan:\s*([^\]]+)\]/gi, (_, x) => { lupa.push(x); return ''; });
  t = t.replace(/\[kosakata:\s*([^\]]+)\]/gi, (_, x) => { kosakata.push(x.trim()); return ''; });
  t = t.replace(/\[koreksi:\s*([^\]]+)\]/gi, (_, x) => { koreksi.push(x.trim().replace(/\s*-+>\s*/g, ' → ')); return ''; });
  let catat = false;
  t = t.replace(/\[catat\]/gi, () => { catat = true; return ''; });
  const m = t.match(/^\s*\[([a-zA-Z]+)\]\s*/);
  if (m) {
    if (['netral', 'senang', 'berpikir', 'bingung', 'sedih', 'kaget'].includes(m[1].toLowerCase())) {
      ekspresi = m[1].toLowerCase();
    }
    t = t.slice(m[0].length);
  }
  t = t.replace(/\[(netral|senang|berpikir|bingung|sedih|kaget)\]/gi, '').replace(/[*_#`]/g, '').trim();
  return { ekspresi, jawaban: t, ingatan, lupa, catat, kosakata, koreksi };
}

export let daftarSuara = [];
function isiPilihan(id, daftar, tersimpan) {
  $(id).innerHTML = '';
  daftar.forEach(v => {
    const o = document.createElement('option');
    o.value = v.name;
    o.textContent = `${v.name} (${v.lang})`;
    if (v.name === tersimpan) o.selected = true;
    $(id).appendChild(o);
  });
}

export function isiSuara() {
  if (!('speechSynthesis' in window)) return;
  daftarSuara = speechSynthesis.getVoices();
  const id = daftarSuara.filter(v => /^id/i.test(v.lang));
  isiPilihan('suara', id.length ? id : daftarSuara, ambilLS('suara'));
  const en = daftarSuara.filter(v => /^en/i.test(v.lang));
  isiPilihan('suaraEn', en.length ? en : daftarSuara, ambilLS('suaraEn'));
}

export function tampilJudul() {
  $('judul').textContent = ($('nama').value || 'Asisten') + (state.mode === 'pribadi' ? '' : ' · ' + MODE[state.mode].label);
}

export function tampilMode() {
  MODE[state.mode].warna.forEach((w, i) => $('w' + i).setAttribute('stop-color', w));
  $('ingatPanel').hidden = !MODE[state.mode].pribadi;
  document.body.dataset.mode = state.mode;
  $('cincinMode').textContent = MODE[state.mode].label.toUpperCase();
  $('cincinNama').textContent = ($('nama').value || 'Jarvis').toUpperCase().slice(0, 16);
  tampilJudul();
}

const ALIAS = {
  pribadi: ['pribadi', 'personal', 'normal', 'asisten'],
  santai:  ['santai', 'casual', 'relax', 'teman'],
  tutor:   ['tutor', 'english', 'inggris', 'bahasa inggris', 'speaking', 'belajar']
};

export function cariMode(t) {
  t = t.toLowerCase().replace(/[.!?,]/g, '').trim();
  const slash = t.match(/^\/(\w+)$/);
  let kata = null;
  if (slash) kata = slash[1];
  else {
    const m = t.match(/^(?:(?:tolong\s+)?(?:ganti|pindah|ubah|masuk|aktifkan|switch|change|go)\s+(?:ke\s+|to\s+)?)?(?:mode\s+(.+)|(.+?)\s+mode)$/);
    if (m) kata = (m[1] || m[2]).trim();
  }
  if (!kata) return null;
  for (const [k, a] of Object.entries(ALIAS)) if (a.includes(kata)) return { mode: k, slash: !!slash };
  return null;
}

export function initPengaturanUI({ onGantiMode, onUcap, onBukaKunci, onHentikanSuara, onRenderTutorBar, onMulaiSesiTutor }) {
  for (const k of ['key', 'model', 'nama', 'laju', 'kode', 'panggilan', 'fishOn', 'fishId', 'fishEn', 'modelFoto', 'dengarSel']) {
    const v = ambilLS(k);
    if (v) $(k).value = v;
  }
  $('lajuV').textContent = (+$('laju').value).toFixed(1);
  if (!$('key').value) $('set').open = true;

  if ('speechSynthesis' in window) {
    isiSuara();
    speechSynthesis.onvoiceschanged = isiSuara;
  }

  $('laju').oninput = () => { $('lajuV').textContent = (+$('laju').value).toFixed(1); };

  $('simpan').onclick = () => {
    try { $('key').value = kunciOR(); } catch (e) {}
    for (const k of ['key', 'model', 'nama', 'laju', 'kode', 'panggilan', 'fishOn', 'fishId', 'fishEn', 'modelFoto', 'dengarSel']) {
      simpanLS(k, $(k).value.trim());
    }
    simpanLS('suara', $('suara').value);
    simpanLS('suaraEn', $('suaraEn').value);
    tampilJudul();
    status('Pengaturan disimpan');
    $('set').open = false;
    hooks.onLoadAll();
  };

  $('cekKey').onclick = async () => {
    try {
      const key = kunciOR();
      status('Memeriksa API key…');
      const res = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: 'Bearer ' + key } });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        $('key').value = key;
        simpanLS('key', key);
        status('✅ API key OpenRouter berlaku dan sudah disimpan' + (d.data?.label ? ' (' + d.data.label + ')' : '') + '.');
      } else {
        status('❌ OpenRouter menolak key ini: ' + (d.error?.message || res.status) + '. Buat key baru di openrouter.ai/settings/keys.');
      }
    } catch (e) {
      status('❌ ' + e.message);
    }
  };

  $('tes').onclick = () => {
    onBukaKunci();
    onUcap('Halo, saya ' + ($('nama').value || 'asisten Anda') + '. Senang bertemu dengan Anda.', 'senang');
  };

  state.mode = MODE[ambilLS('mode')] ? ambilLS('mode') : 'pribadi';
  tampilMode();

  return async function gantiMode(k) {
    if (k === state.mode) return;
    onBukaKunci();
    hooks.onStopListen();
    onHentikanSuara();
    hooks.onCancelDraft(true);
    const dariPribadi = MODE[state.mode].pribadi;
    state.mode = k;
    simpanLS('mode', k);
    tampilMode();
    if (!MODE[k].pribadi) {
      state.riwayatTutor = [];
      $('log').innerHTML = '';
      onMulaiSesiTutor(null);
      onRenderTutorBar();
      tambah('🎓 Mode Tutor: obrolan ini tidak disimpan dan tidak memakai ingatan pribadi. Pilih topik di atas, atau langsung mengobrol.', 'n');
      const h = urai(MODE[k].sapa($('nama').value || 'Jarvis'));
      state.riwayatTutor.push({ role: 'assistant', content: `[${h.ekspresi}] ${h.jawaban}` });
      tambah(h.jawaban, 'a');
      onUcap(h.jawaban, h.ekspresi);
    } else {
      if (!dariPribadi) await hooks.onLoadAll();
      tambah(MODE[k].ikon + ' Mode ' + MODE[k].label, 'n');
      status('Mode ' + MODE[k].label);
    }
  };
}

export { rpc, rpcLMS, awan, awanLMS };
