// Menyalin berkas MediaPipe (modul JS dan WebAssembly) dari node_modules ke vendor/,
// supaya app membacanya dari disk tanpa internet. Dijalankan otomatis setelah `npm install`.
const fs = require('fs');
const path = require('path');

const src = path.join(__dirname, '..', 'node_modules', '@mediapipe', 'tasks-vision');
const dst = path.join(__dirname, '..', 'vendor', 'mediapipe');
fs.mkdirSync(path.join(dst, 'wasm'), { recursive: true });

fs.copyFileSync(path.join(src, 'vision_bundle.mjs'), path.join(dst, 'vision_bundle.mjs'));
for (const f of fs.readdirSync(path.join(src, 'wasm'))) {
  fs.copyFileSync(path.join(src, 'wasm', f), path.join(dst, 'wasm', f));
}
console.log('MediaPipe disalin ke vendor/mediapipe');
