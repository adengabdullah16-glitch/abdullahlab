// =========================================================================
// papan.js — papan tulis (scratchpad): CRUD via Supabase atau localStorage
// =========================================================================
import { $, simpanLS, ambilJSON, status, tambah } from './dom.js';
import { S } from './state.js';
import { MODE } from './mode.js';
import { awan, rpc } from './supabase.js';

const LS_KEY = 'papan';

// Cache lokal agar render cepat & fallback offline.
let papanCache = ambilJSON(LS_KEY, []);

function simpanCache(){ simpanLS(LS_KEY, JSON.stringify(papanCache)); }

// ---------- CRUD ----------
export async function muatPapan(){
  if (awan()) {
    try {
      const d = await rpc('asisten_papan_muat');
      papanCache = Array.isArray(d) ? d : [];
      simpanCache();
    } catch(e) {
      console.warn('papan muat:', e.message);
    }
  }
  renderPapan();
  return papanCache;
}

export async function tambahPapan(teks){
  teks = String(teks || '').trim().slice(0, 200);
  if (!teks) return null;
  if (papanCache.length >= 50) {
    status('Papan penuh (maks 50). Hapus beberapa dulu.');
    return null;
  }
  try {
    if (awan()) {
      const baru = await rpc('asisten_papan_tambah', { p_teks: teks });
      papanCache.push(baru);
    } else {
      papanCache.push({
        id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()),
        teks, selesai: false,
        urutan: papanCache.length
      });
    }
    simpanCache();
    renderPapan();
    tambah('📋 Ditambahkan ke papan: ' + teks, 'n');
    return papanCache[papanCache.length - 1];
  } catch(e) {
    status('Gagal menambah papan: ' + e.message);
    return null;
  }
}

export async function togglePapan(id){
  const item = papanCache.find(x => x.id === id);
  if (!item) return;
  item.selesai = !item.selesai;
  simpanCache();
  renderPapan();
  try {
    if (awan()) await rpc('asisten_papan_toggle', { p_id: id });
  } catch(e) {
    status('Gagal menyimpan: ' + e.message);
    item.selesai = !item.selesai;
    simpanCache();
    renderPapan();
  }
}

export async function hapusPapan(id){
  papanCache = papanCache.filter(x => x.id !== id);
  simpanCache();
  renderPapan();
  try {
    if (awan()) await rpc('asisten_papan_hapus', { p_id: id });
  } catch(e) {
    status('Gagal menghapus: ' + e.message);
  }
}

export async function bersihkanPapan(){
  const n = papanCache.filter(x => x.selesai).length;
  if (!n) { status('Tidak ada item selesai.'); return; }
  papanCache = papanCache.filter(x => !x.selesai);
  simpanCache();
  renderPapan();
  try {
    if (awan()) await rpc('asisten_papan_bersihkan');
    tambah(`🧹 ${n} item selesai dibersihkan.`, 'n');
  } catch(e) {
    status('Gagal membersihkan: ' + e.message);
  }
}

export async function ubahPapan(id, teks){
  teks = String(teks || '').trim().slice(0, 200);
  if (!teks) return;
  const item = papanCache.find(x => x.id === id);
  if (!item) return;
  item.teks = teks;
  simpanCache();
  renderPapan();
  try {
    if (awan()) await rpc('asisten_papan_ubah', { p_id: id, p_teks: teks });
  } catch(e) { status('Gagal mengubah: ' + e.message); }
}

// ---------- Render ----------
export function renderPapan(){
  const box = $('papan');
  if (!box) return;
  box.replaceChildren();

  // Header
  const head = document.createElement('div');
  head.className = 'pj';
  head.textContent = 'Papan tulis';
  box.appendChild(head);

  // Kosong
  if (!papanCache.length) {
    const k = document.createElement('div');
    k.className = 'small';
    k.style.fontStyle = 'italic';
    k.style.opacity = '.7';
    k.textContent = 'Kosong. Ketik "tulis di papan: beli susu".';
    box.appendChild(k);
    return;
  }

  // Daftar item
  const list = document.createElement('ul');
  list.style.listStyle = 'none';
  list.style.padding = '0';
  list.style.margin = '0';
  list.style.display = 'grid';
  list.style.gap = '6px';
  list.style.maxHeight = '220px';
  list.style.overflowY = 'auto';

  for (const item of papanCache) {
    const li = document.createElement('li');
    li.style.display = 'flex';
    li.style.alignItems = 'flex-start';
    li.style.gap = '8px';
    li.style.padding = '6px 8px';
    li.style.background = 'rgba(79,227,255,.05)';
    li.style.border = '1px solid rgba(79,227,255,.18)';
    li.style.borderRadius = '2px';
    if (item.selesai) li.style.opacity = '.5';

    // Checkbox
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = !!item.selesai;
    chk.style.marginTop = '3px';
    chk.style.cursor = 'pointer';
    chk.style.accentColor = '#4fe3ff';
    chk.onchange = () => togglePapan(item.id);

    // Teks (bisa diklik untuk edit)
    const span = document.createElement('span');
    span.textContent = item.teks;
    span.style.flex = '1';
    span.style.fontSize = '13px';
    span.style.lineHeight = '1.35';
    span.style.wordBreak = 'break-word';
    if (item.selesai) span.style.textDecoration = 'line-through';
    span.style.cursor = 'pointer';
    span.title = 'Klik untuk ubah';
    span.onclick = () => {
      const baru = prompt('Ubah teks:', item.teks);
      if (baru != null && baru.trim() && baru.trim() !== item.teks) ubahPapan(item.id, baru);
    };

    // Tombol hapus
    const del = document.createElement('button');
    del.type = 'button';
    del.textContent = '×';
    del.setAttribute('aria-label', 'Hapus dari papan');
    del.style.background = 'transparent';
    del.style.border = '1px solid rgba(79,227,255,.3)';
    del.style.color = '#4fe3ff';
    del.style.padding = '0';
    del.style.width = '22px';
    del.style.height = '22px';
    del.style.minHeight = 'auto';
    del.style.minWidth = 'auto';
    del.style.borderRadius = '2px';
    del.style.cursor = 'pointer';
    del.style.lineHeight = '1';
    del.style.fontSize = '14px';
    del.onclick = () => hapusPapan(item.id);

    li.append(chk, span, del);
    list.appendChild(li);
  }
  box.appendChild(list);

  // Tombol bersihkan selesai
  const adaSelesai = papanCache.some(x => x.selesai);
  if (adaSelesai) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = 'Bersihkan yang selesai';
    b.style.marginTop = '8px';
    b.style.padding = '6px 10px';
    b.style.fontSize = '12px';
    b.style.background = 'transparent';
    b.style.color = '#86b8cc';
    b.style.border = '1px solid rgba(79,227,255,.3)';
    b.style.borderRadius = '2px';
    b.style.cursor = 'pointer';
    b.onclick = bersihkanPapan;
    box.appendChild(b);
  }
}

// ---------- Perintah teks/suara ----------
const RE_TULIS = /^(?:tolong\s+)?(?:tulis|catat|tambahkan|add)\s+(?:di\s+)?papan(?:\s*[:：]\s*|\s+)(.+)$/i;
const RE_CENTANG = /^(?:tolong\s+)?(?:centang|selesaikan|sudah|done)\s+(.+?)(?:\s+(?:di\s+)?papan)?$/i;
const RE_HAPUS = /^(?:tolong\s+)?(?:hapus|buang)\s+(.+?)\s+(?:dari\s+)?papan$/i;
const RE_BERSIH = /^(?:tolong\s+)?(?:bersihkan|hapus semua)\s+papan(?:\s+yang\s+selesai)?$/i;
const RE_LIHAT = /^(?:tolong\s+)?(?:lihat|tampilkan|buka|apa saja di)\s+papan(?:\s+apa)?$/i;

function cariItem(kata){
  kata = kata.toLowerCase().trim();
  return papanCache.find(x => x.teks.toLowerCase().includes(kata));
}

export function perintahPapan(t){
  if (!MODE[S.mode].pribadi) return false;
  const s = t.trim();

  const mt = s.match(RE_TULIS);
  if (mt) {
    tambahPapan(mt[1]);
    return true;
  }
  const mc = s.match(RE_CENTANG);
  if (mc) {
    const it = cariItem(mc[1]);
    if (it) { togglePapan(it.id); tambah('✅ Dicentang: ' + it.teks, 'n'); return true; }
    status('Item tidak ditemukan di papan: ' + mc[1]);
    return true;
  }
  const mh = s.match(RE_HAPUS);
  if (mh) {
    const it = cariItem(mh[1]);
    if (it) { hapusPapan(it.id); tambah('🗑️ Dihapus dari papan: ' + it.teks, 'n'); return true; }
    status('Item tidak ditemukan di papan: ' + mh[1]);
    return true;
  }
  if (RE_BERSIH.test(s)) { bersihkanPapan(); return true; }
  if (RE_LIHAT.test(s)) {
    if (!papanCache.length) { tambah('Papan kosong.', 'n'); return true; }
    const baris = papanCache.map(x => (x.selesai ? '☑ ' : '☐ ') + x.teks).join('\n');
    tambah('📋 Papan tulis:\n' + baris, 'n');
    return true;
  }
  return false;
}

// ---------- Hook untuk form.js & AI ----------
window.__perintahPapan = perintahPapan;
window.__tambahPapan = tambahPapan;
window.__muatPapan = muatPapan;
