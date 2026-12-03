// =========================================================================
// ar-webxr.js — WebXR (Fase 2: AR Meja / Plane Detection)
// Langkah 2: Membuka Kamera & Deteksi Lantai (Hit-Test)
// =========================================================================
import * as THREE from 'three';
import { $, status, tambah } from './dom.js';
import { S } from './state.js';

let renderer, scene, camera;
let reticle, hitTestSource, xrSession = null;
let localSpace = null;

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

// Inisialisasi awal Three.js
function inisialisasiThree(videoEl) {
  scene = new THREE.Scene();
  
  // Kamera WebXR akan otomatis mengatur proyeksinya, tapi kita butuh objek kamera dasar
  camera = new THREE.PerspectiveCamera(70, window.innerWidth / window.innerHeight, 0.01, 20);

  // Renderer
  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(window.devicePixelRatio);
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  
  // Sembunyikan canvas Three.js agar tidak menutupi UI lain, tapi tetap merender
  // Kita akan taruh canvas ini di dalam #arOverlay atau body
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.inset = '0';
  renderer.domElement.style.zIndex = '50';
  renderer.domElement.style.pointerEvents = 'none'; // Klik tembus ke UI
  document.body.appendChild(renderer.domElement);

  // Cahaya dasar
  const light = new THREE.HemisphereLight(0xffffff, 0xbbbbff, 3);
  light.position.set(0.5, 1, 0.25);
  scene.add(light);

  // Reticle (Cincin Penanda Lantai)
  reticle = new THREE.Mesh(
    new THREE.RingGeometry(0.15, 0.2, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0x4fe3ff, opacity: 0.8, transparent: true })
  );
  reticle.matrixAutoUpdate = false;
  reticle.visible = false;
  scene.add(reticle);
}

export async function mulaiWebXR() {
  const didukung = await cekDukunganWebXR();
  if (!didukung) return;

  status('Memulai WebXR…');
  
  // Matikan AR 2D jika aktif
  if (typeof window.__matikanAR === 'function') window.__matikanAR();

  try {
    // Minta sesi immersive-ar dengan fitur hit-test (deteksi lantai)
    xrSession = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: document.body } // Agar UI kita tetap terlihat di atas kamera
    });

    xrSession.addEventListener('end', onSessionEnded);

    // Siapkan renderer jika belum
    if (!renderer) inisialisasiThree();

    // Hubungkan renderer dengan sesi WebXR
    await renderer.xr.setSession(xrSession);

    // Minta referensi ruang (local space) dan sumber hit-test (tembakan ke lantai)
    localSpace = await xrSession.requestReferenceSpace('local');
    const viewerSpace = await xrSession.requestReferenceSpace('viewer');
    hitTestSource = await xrSession.requestHitTestSource({ space: viewerSpace });

    // Jalankan render loop
    renderer.setAnimationLoop(onXRFrame);

    status('AR 3D Aktif · Arahkan HP ke lantai');
    tambah('📦 Kamera 3D menyala. Arahkan kamera ke bawah untuk mendeteksi lantai.', 'n');

  } catch (error) {
    console.error('Gagal memulai WebXR:', error);
    tambah('❌ Gagal memulai WebXR: ' + error.message, 'e');
    status('Gagal memulai AR 3D');
  }
}

function onXRFrame(time, frame) {
  const session = frame.session;
  session.requestAnimationFrame(onXRFrame);

  // Lakukan hit-test (tembakan sinar dari kamera ke lantai)
  if (hitTestSource && localSpace) {
    const hitTestResults = frame.getHitTestResults(hitTestSource);

    if (hitTestResults.length > 0) {
      const hit = hitTestResults[0];
      const pose = hit.getPose(localSpace);

      // Pindahkan reticle ke titik pertemuan sinar dengan lantai
      reticle.visible = true;
      reticle.matrix.fromArray(pose.transform.matrix);
    } else {
      // Jika tidak ada lantai yang terdeteksi (misal diarahkan ke langit-langit)
      reticle.visible = false;
    }
  }

  // Render scene (kamera WebXR)
  renderer.render(scene, camera);
}

function onSessionEnded() {
  xrSession = null;
  hitTestSource = null;
  if (renderer) renderer.setAnimationLoop(null);
  
  // Bersihkan canvas dari DOM
  if (renderer && renderer.domElement && renderer.domElement.parentNode) {
    renderer.domElement.parentNode.removeChild(renderer.domElement);
    renderer = null; // Paksa inisialisasi ulang di sesi berikutnya
  }

  status('AR 3D dimatikan');
  tambah('📦 Mode AR 3D ditutup.', 'n');
  
  // Reset tombol
  const btn3d = $('ar3d');
  if (btn3d) btn3d.setAttribute('aria-pressed', 'false');
}

// Ekspos hook
window.__mulaiWebXR = mulaiWebXR;
