export const SUPABASE_URL = 'https://mhdswzvwvscsshbqbbzq.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_snrVdhfDKZj-3KoWIJmMdA_eGy9z-Iu';
export const LMS_URL = 'https://ngmisemjfnamklajtjeg.supabase.co';
export const LMS_ANON_KEY = 'sb_publishable_8fui-5-oUHxX5_yuDVF_Tg_IQJbK2pR';

export const $ = id => document.getElementById(id);

export const simpanLS = (k, v) => {
  try { localStorage.setItem('asw_' + k, v); } catch (e) {}
};

export const ambilLS = k => {
  try { return localStorage.getItem('asw_' + k); } catch (e) { return null; }
};

export const ambilJSON = (k, d) => {
  try { return JSON.parse(ambilLS(k)) ?? d; } catch (e) { return d; }
};

export const hdrSupabase = () => SUPABASE_ANON_KEY.startsWith('eyJ')
  ? { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + SUPABASE_ANON_KEY }
  : { apikey: SUPABASE_ANON_KEY };

export const awan = () => !!(SUPABASE_URL && SUPABASE_ANON_KEY && $('kode').value.trim());
export const awanLMS = () => !!(LMS_URL && LMS_ANON_KEY && $('kode').value.trim());

export async function rpc(fn, args = {}) {
  const res = await fetch(SUPABASE_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...hdrSupabase() },
    body: JSON.stringify({ p_kode: $('kode').value.trim(), ...args })
  });
  const t = await res.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
  if (!res.ok) {
    const m = 'Supabase: ' + (d?.message || res.status);
    throw new Error(/kode salah/i.test(m) ? 'Kode rahasia salah. Periksa di Pengaturan.' : m);
  }
  return d;
}

export async function rpcLMS(fn, args = {}) {
  const h = LMS_ANON_KEY.startsWith('eyJ')
    ? { apikey: LMS_ANON_KEY, Authorization: 'Bearer ' + LMS_ANON_KEY }
    : { apikey: LMS_ANON_KEY };
  const res = await fetch(LMS_URL.replace(/\/$/, '') + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...h },
    body: JSON.stringify({ p_kode: $('kode').value.trim(), ...args })
  });
  const t = await res.text();
  let d = null;
  try { d = t ? JSON.parse(t) : null; } catch (e) { d = t; }
  if (!res.ok) {
    const m = d?.message || res.status;
    throw new Error('LMS: ' + (/kode salah/i.test(m) ? 'kode rahasia di proyek LMS berbeda. Samakan kodenya di SQL LMS.' : m));
  }
  return d;
}

export function kunciOR() {
  const k = $('key').value.replace(/[\s\u200b-\u200d\ufeff"'`]/g, '').replace(/^Bearer/i, '');
  if (!k) throw new Error('API key OpenRouter belum diisi. Buka Pengaturan.');
  if (!/^sk-or-/.test(k)) throw new Error('API key OpenRouter tidak dikenali (harus diawali "sk-or-"). Pastikan yang ditempel adalah key OpenRouter, bukan key Supabase atau Gemini.');
  if (/[^\x21-\x7E]/.test(k)) throw new Error('API key OpenRouter mengandung karakter aneh. Salin ulang dari openrouter.ai/settings/keys.');
  return k;
}

export async function panggilOR(messages, maxTokens = 3000, modelPakai = null) {
  const key = kunciOR();
  const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + key,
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
