// =========================================================================
// ar-webxr.js — WebXR (Fase 2: AR Meja / Plane Detection)
// Langkah 2 (Revisi): Perbaikan Reference Space untuk Android
// =========================================================================
import * as THREE from 'three';
import { $, status, tambah } from './dom.js';
import { S } from './state.js';

let renderer, scene, camera;
let reticle, hitTestSource, xrSession = null;
let localSpace = null;
let viewerSpace = null;

export async function cekDukunganWebXR() {
  if (!navigator.xr) {
    tambah('❌ Browser ini tidak mendukung WebXR. Gunakan Chrome Android.', 'e');
    return false;
  }
  try {
    const didukung = await navigator.xr.isSessionSupported('immersive-ar');
    if (!didukung) {
      tambah('❌ HP ini tidak mendukung AR Immersive (WebXR).', 'e');
      return false;
    }
    return true;
  } catch (e) {
    tambah('❌ Gagal mengecek WebXR: ' + e.message, 'e');
    return false;
  }
}

function inisialisasiThree() {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 20);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.zIndex = '50';
  renderer.domElement.style.pointerEvents = 'none';
  document.body.appendChild(renderer.domElement);

  const light = new THREE.HemisphereLight(0xffffff, 0xbbbbff, 3);
  light.position.set(0.5, 1, 0.25);
  scene.add(light);

  reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.2, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x4fe3ff, opacity: 0.8, transparent: true })
  );
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);
}

export async function mulaiWebXR() {
  if (xrSession) {
    tambah('⚠️ Sesi AR 3D sudah aktif.', 'n');
    return;
  }

  const didukung = await cekDukunganWebXR();
  if (!didukung) return;

  status('Memulai WebXR…');
  
  if (typeof window.__matikanAR === 'function') window.__matikanAR();

  const btnKeluar = $('arKeluar3d');
  if (btnKeluar) btnKeluar.hidden = false;

  try {
    // 1. Minta sesi dengan fitur tambahan 'local-floor' atau 'hit-test'
    // Kita juga menambahkan 'local' ke requiredFeatures agar browser tahu kita butuh ruang lokal
    xrSession = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test', 'local'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: document.body }
    });

    xrSession.addEventListener('end', onSessionEnded);

    if (!renderer) inisialisasiThree();

    await renderer.xr.setSession(xrSession);

    // 2. Minta ruang referensi 'local' dan 'viewer'
    // Jika 'local' gagal, kita fallback ke 'viewer' (tapi hit-test butuh 'local' atau 'viewer')
    try {
      localSpace = await xrSession.requestReferenceSpace('local');
    } catch (e) {
      console.warn("Gagal minta 'local', mencoba 'viewer'...");
      localSpace = await xrSession.requestReferenceSpace('viewer');
    }

    // 3. Viewer space untuk hit-test (selalu didukung)
    viewerSpace = await xrSession.requestReferenceSpace('viewer');
    hitTestSource = await xrSession.requestHitTestSource({ space: viewerSpace });

    renderer.setAnimationLoop(onXRFrame);

    status('AR 3D Aktif · Arahkan HP ke lantai');
    tambah('📦 Kamera 3D menyala. Arahkan kamera ke bawah untuk mendeteksi lantai.', 'n');

  } catch (error) {
    console.error('Gagal memulai WebXR:', error);
    tambah('❌ Gagal memulai WebXR: ' + error.message, 'e');
    status('Gagal memulai AR 3D');
    if (btnKeluar) btnKeluar.hidden = true;
    
    // Pastikan sesi ditutup jika gagal di tengah jalan
    if (xrSession) {
      xrSession.end().catch(() => {});
      xrSession = null;
    }
  }
}

function onXRFrame(time, frame) {
  const session = frame.session;
  session.requestAnimationFrame(onXRFrame);

  if (hitTestSource && localSpace) {
    const hitTestResults = frame.getHitTestResults(hitTestSource);

    if (hitTestResults.length > 0) {
      const hit = hitTestResults[0];
      const pose = hit.getPose(localSpace);
      
      if (pose) {
        reticle.visible = true;
        reticle.matrix.fromArray(pose.transform.matrix);
      }
    } else {
      reticle.visible = false;
    }
  }

  renderer.render(scene, camera);
}

function onSessionEnded() {
  xrSession = null;
  hitTestSource = null;
  if (renderer) renderer.setAnimationLoop(null);
  
  if (renderer && renderer.domElement && renderer.domElement.parentNode) {
    renderer.domElement.parentNode.removeChild(renderer.domElement);
    renderer = null; 
  }

  status('AR 3D dimatikan');
  tambah('📦 Mode AR 3D ditutup.', 'n');
  
  const btn3d = $('ar3d');
  if (btn3d) btn3d.setAttribute('aria-pressed', 'false');

  const btnKeluar = $('arKeluar3d');
  if (btnKeluar) btnKeluar.hidden = true;
}

export function matikanWebXR() {
  if (xrSession) {
    xrSession.end().catch(e => console.warn('Gagal end session:', e));
  }
}

window.__mulaiWebXR = mulaiWebXR;
window.__matikanWebXR = matikanWebXR;

document.addEventListener('DOMContentLoaded', () => {
  const btnKeluar = $('arKeluar3d');
  if (btnKeluar) {
    btnKeluar.addEventListener('click', () => {
      matikanWebXR();
    });
  }
});
