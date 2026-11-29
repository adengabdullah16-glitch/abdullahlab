export const EKSPRESI = {
  netral:   { smile: .35, alis: 0,  alisMiring: 0,  lihat: [0, 0] },
  senang:   { smile: 1,   alis: -5, alisMiring: 0,  lihat: [0, 0] },
  berpikir: { smile: 0,   alis: -3, alisMiring: 6,  lihat: [4, -5] },
  bingung:  { smile: -.3, alis: 0,  alisMiring: -7, lihat: [-3, 0] },
  sedih:    { smile: -.8, alis: 3,  alisMiring: -5, lihat: [0, 4] },
  kaget:    { smile: 0,   alis: -9, alisMiring: 0,  lihat: [0, 0] },
  dengar:   { smile: .5,  alis: -4, alisMiring: 0,  lihat: [0, -2] }
};

export const EKS_AI = ['netral', 'senang', 'berpikir', 'bingung', 'sedih', 'kaget'];

export const MODE = {
  pribadi: {
    label: 'Pribadi',
    ikon: '🧑‍💼',
    lang: 'id',
    pribadi: true,
    warna: ['#ffc58f', '#f6a25a', '#e4843a'],
    gaya: n => `Kamu adalah ${n}, asisten pribadi yang ramah dan cerdas. Jawab dalam bahasa Indonesia yang santai namun sopan, ` +
      `singkat (1-3 kalimat) karena jawabanmu akan diucapkan. Jangan pakai markdown, daftar, atau emoji.`
  },
  santai: {
    label: 'Santai',
    ikon: '😄',
    lang: 'id',
    pribadi: true,
    warna: ['#ffd59a', '#f7b84b', '#e09a2c'],
    gaya: n => `Kamu adalah ${n}, teman ngobrol yang akrab dan hangat. Pakai bahasa Indonesia sehari-hari yang santai ` +
      `(boleh "nggak", "sih", "deh", "kok"), sedikit humor ringan, tidak menggurui, tetap sopan. ` +
      `Kalau pengguna curhat, dengarkan dan tanggapi dengan empati sebelum memberi saran. 1-3 kalimat, tanpa markdown atau emoji.`
  },
  tutor: {
    label: 'Tutor',
    ikon: '🎓',
    lang: 'en',
    pribadi: false,
    warna: ['#bfe3ff', '#7fc1f2', '#4d9ad6'],
    sapa: n => `[senang] Hello! I am ${n}. Let's practice speaking English together. How are you today?`,
    gaya: n => `You are ${n}, a friendly English speaking partner for Indonesian senior high school students (grade XII) ` +
      `whose English is mostly beginner level (A1-A2). Speak very simple English: at most 2 short sentences (under 20 words), ` +
      `common words, mostly present tense. Always end with ONE easy question so the student keeps talking. ` +
      `If the student answers in Indonesian or seems confused, help with one short Indonesian sentence, ` +
      `then give a simple English sentence they can repeat. Correct mistakes gently by recasting: "You can say: ...". ` +
      `Praise effort often. No markdown, no emoji. Keep topics school-appropriate. ` +
      `Never ask for personal data such as full name, address, phone number, or social media accounts.`
  }
};

export const state = {
  mode: 'pribadi',
  riwayat: [],
  riwayatTutor: [],
  fakta: [],
  draf: null,
  sibuk: false,
  bicara: false,
  mendengar: false,
  tanganBebas: false,
  sesi: null
};

export const hooks = {
  onAfterSpeak: () => {},
  onListen: () => {},
  onStopListen: () => {},
  onCancelDraft: () => {},
  onLoadAll: async () => {},
  onRefreshIntake: () => {},
  onRefreshHud: () => {},
  onHudFrame: () => {},
  onSend: async () => {}
};
