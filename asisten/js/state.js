// ===== AR (Fase 1: AR Jendela) =====
  ar: {
    aktif: false,          
    stream: null,          
    video: null,           
    overlay: null,         
    clone: null,           
    raf: null,             
    timerCahaya: null,     
    anchor: null,          
    zoom: 1,               
    nol: { alpha: 0, beta: 0, gamma: 0 },   
    rotasi: { alpha: 0, beta: 0, gamma: 0 }, 
    nolSiap: false,        // <--- TAMBAHAN: Penanda kalibrasi giroskop selesai
    filter: { x: 0, y: 0 }, 
    cahaya: 1,             
    malam: false,          
    hint: null,            
    indikator: null,       
    listeners: [],         
    gesture: {             
      mode: null,          
      startX: 0, startY: 0,
      startAnchorX: 0, startAnchorY: 0,
      startZoom: 1,
      jarakAwal: 0
    }
  }
