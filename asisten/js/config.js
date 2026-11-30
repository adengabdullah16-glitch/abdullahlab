// =========================================================================
// config.js — konstanta global. Satu-satunya tempat untuk URL & key.
// =========================================================================

// Supabase URL & anon/publishable key (Project Settings → API).
// Aman ditaruh di sini karena tabel hanya bisa diakses lewat fungsi yang
// memeriksa kode rahasia. JANGAN isi service_role / secret key!
export const SUPABASE_URL = 'https://mhdswzvwvscsshbqbbzq.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_snrVdhfDKZj-3KoWIJmMdA_eGy9z-Iu';

// Proyek LMS (baca-saja lewat fungsi asisten_lms_*). Kosongkan bila belum dipasang.
export const LMS_URL = 'https://ngmisemjfnamklajtjeg.supabase.co';
export const LMS_ANON_KEY = 'sb_publishable_8fui-5-oUHxX5_yuDVF_Tg_IQJbK2pR';

// Daftar ekspresi yang dikenali dari tag [netral]/[senang]/… di awal jawaban AI.
export const EKS_AI = ['netral','senang','berpikir','bingung','sedih','kaget'];
