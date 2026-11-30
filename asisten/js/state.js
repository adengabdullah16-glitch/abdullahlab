// =========================================================================
// state.js — state global yang dipakai lintas modul.
// Nilai primitif (angka/boolean) di dalam objek S ikut ter-update oleh
// modul yang menulis S.xxx = .... Jangan meng-export ulang nilai primitif
// secara langsung (mis. `export let bicara`) karena ES Module tidak
// me-link ulang otomatis untuk nilai primitif — selalu akses lewat S.
// =========================================================================
export const S = {
  ekspresi: 'netral',      // nama ekspresi aktif
  buka: 0,                 // 0..1 seberapa terbuka mulut (animasi)
  target: 0,               // target buka (dihitung dari audio / sinus)
  bicara: false,           // sedang TTS
  mendengar: false,        // sedang STT
  sibuk: false,            // sedang menunggu AI / hitung kalori
  kedip: 1,                // 1 = mata terbuka, .1 = berkedip
  kantuk: 1,               // 1 segar … .06 tidur
  keadaan: 'segar',        // segar | ngantuk | tidur
  menguapSejak: 0,         // performance.now() saat mulai menguap
  lompatSejak: 0,          // performance.now() saat wajah "melompat" (klik)
  terakhirAktif: Date.now(),
  uapBerikut: 0,           // jadwal menguap berikut
  malam: false,            // jam malam → filter redup
  mataX: 0, mataY: 0,      // posisi pupil saat ini
  tujuanX: 0, tujuanY: 0,  // target posisi pupil
  terakhirTunjuk: 0,       // timestamp terakhir kursor digerakkan
  baruBangun: 0,           // timestamp bangun dari tidur
  mode: 'pribadi',         // pribadi | santai | tutor
  sesi: null,              // { topik, mulai, giliran, kosakata[], koreksi[] }
  riwayatTutor: [],        // riwayat obrolan mode Tutor (in-memory saja)
  draf: null,              // draf kalori aktif { data, sumber, el }
  sapaanTertunda: null,    // { teks, kapan } sapaan yang belum diucapkan
  timers: [],              // daftar timer (dimuat dari LS)
  detakTimer: null,        // interval detak timer
  kunciLayar: null,        // WakeLockSentinel
  bunyiTimer: null,        // interval bip
  kunciTerbuka: false,     // audio sudah di-unlock (iOS)
  audioEl: null,           // <audio> untuk Fish / WAV senyap
  actx: null,              // AudioContext
  analis: null,            // AnalyserNode untuk gerak mulut
  dataAmp: null,           // Uint8Array data amplitudo
  fishMain: false,         // sedang memutar audio Fish
  fishToken: 0,            // counter untuk membatalkan Fish yang berjalan
  rek: null,               // SpeechRecognition
  daftarSuara: []          // voice bawaan browser
};
