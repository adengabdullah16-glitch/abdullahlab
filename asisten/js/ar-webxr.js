// =========================================================================
// ar-webxr.js — WebXR (Fase 2: AR Meja / Plane Detection)
// Langkah 1: Kerangka Dasar & Cek Dukungan
// =========================================================================
import * as THREE from 'three';
import { $, status, tambah } from './dom.js';
import { S } from './state.js';

// Cek apakah browser & perangkat mendukung WebXR immersive-ar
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

// Fungsi utama untuk memulai WebXR
export async function mulaiWebXR() {
  const didukung = await cekDukunganWebXR();
  if (!didukung) return;

  status('Memeriksa dukungan…');
  
  // Matikan AR 2D (Jendela) jika sedang aktif agar kamera tidak tabrakan
  if (typeof window.__matikanAR === 'function') {
    window.__matikanAR();
  }

  // Di Langkah 1, kita hanya mengecek tanpa membuka kamera.
  // Renderer, Scene, dan Camera akan disiapkan di Langkah 2.
  tambah('✅ Fondasi WebXR siap. (Langkah 1 selesai)', 'n');
  status('Siap untuk Langkah 2');
}

// Daftarkan hook global agar form.js bisa memanggil tanpa circular import
window.__mulaiWebXR = mulaiWebXR;
