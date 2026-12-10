<p align="center">
  <img src="docs/images/app-icon.png" width="120" alt="GetYourAssUp">
</p>

<h1 align="center">GetYourAssUp <sup>for Windows</sup></h1>

<p align="center">
  <b>Timer kecil yang melayang di atas layar dan memaksa kamu bangun dari kursi.</b><br>
  Alarm kalau kelamaan duduk, tantangan pose lewat kamera, dan pencatat minum air.
</p>

<p align="center">
  <a href="https://github.com/fakhriyuda/GetYourAssUp-Windows/releases/latest/download/GetYourAssUp-Setup.exe">
    <img src="https://img.shields.io/badge/%E2%AC%87%20Unduh%20untuk%20Windows-Installer%20(.exe)-0078D4?style=for-the-badge" alt="Unduh untuk Windows">
  </a>
</p>

<p align="center">
  <img src="docs/images/card-red.png" width="260" alt="Kartu saat tahap merah">
  &nbsp;&nbsp;
  <img src="docs/images/card-green.png" width="260" alt="Kartu saat tahap hijau">
</p>

> Ini versi **Windows** (dan bisa dijalankan di Linux/Mac untuk uji). Untuk macOS ada app native tersendiri: [GetYourAssUp untuk Mac](https://github.com/fakhriyuda/GetYourAssUp).

---

## ✨ Fitur

| | |
|---|---|
| ⏱️ **Tab melayang** | Tab kecil di tengah atas layar, selalu di atas aplikasi lain, tidak merebut fokus. Hover untuk membuka kartu penuh. |
| 🚦 **Peringatan bertahap** | Hijau → kuning → oranye → **merah**, lalu kartu mengembang sendiri dan berbunyi. |
| 📷 **Tantangan pose** | Seperti game: tiru gerakan di layar, border berubah **hijau** kalau cocok. 5 gerakan acak dari 15. Boleh sambil duduk. |
| 💧 **Pencatat minum** | 8 gelas sehari, tinggal klik. Reset otomatis tiap ganti hari. |
| 🔔 **Ikon di system tray** | Tooltip timer, menu cepat, dan pilihan "Launch at login". |
| 🚶 **Deteksi pergi dari meja** | Kalau PC tidak disentuh 10 menit, terkunci, atau tidur, timer mulai dari nol saat kamu kembali. |

## 📥 Pasang

1. Unduh **`GetYourAssUp-Setup.exe`** dari halaman [Releases](https://github.com/fakhriyuda/GetYourAssUp-Windows/releases) dan jalankan.
2. Windows mungkin menampilkan **"Windows protected your PC"** (SmartScreen), karena installer belum bertanda tangan digital. Itu normal:
   klik **More info › Run anyway**.
3. Installer menanyakan apakah app dijalankan **otomatis saat Windows mulai**. Bisa diubah nanti dari ikon tray (**Launch at login**).
4. Izinkan **kamera** untuk app desktop di **Settings › Privacy & security › Camera** kalau belum aktif.

Kebutuhan: Windows 10 atau 11 (64-bit).

## 🎬 Cara pakai

- **Tab di atas layar** menampilkan orang, jam, dan gelas. Warnanya berubah mengikuti lama duduk (batas bawaan 60 menit).
- **Hover** untuk membuka kartu: **Start challenge**, **Snooze 10 min** (saat merah), **Skip** (reset timer tanpa kamera), deretan gelas, dan **Quit** (klik dua kali).
- **Tantangan:** layar penuh menampilkan kamera (kiri) dan gerakan target (kanan). Atur posisi sampai border hijau, lalu tahan tiap gerakan 1,5 detik. **Esc** atau **Cancel** untuk keluar kapan saja.
- **Menutup app:** menutup jendela tidak mematikan app. Pakai **Quit** di kartu atau di menu ikon tray.

## 🔒 Privasi

- Kamera **hanya menyala selama tantangan**.
- Pose dibaca **di komputermu** dengan [MediaPipe Pose Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker). Model dan runtime-nya ikut terpasang, jadi **tidak ada yang diunduh dan tidak ada gambar yang dikirim ke mana pun**.

---

## 🛠️ Untuk developer

```bash
npm install        # memasang dependensi dan menyalin runtime MediaPipe ke vendor/
npm start          # jalankan app (juga bisa di Mac/Linux untuk uji)
npm test           # uji aturan pose dan tahap warna
npm run dist       # bangun installer Windows (dist/*.exe), disarankan di Windows atau lewat CI
```

Opsi uji cepat: `npm start -- --limit=60 --elapsed=50` (batas 60 detik, mulai di detik ke-50 supaya langsung melihat tahap merah).

`npm run shots` menjalankan app dengan kamera palsu dan menyimpan screenshot tiap keadaan ke `screenshots/`.

**Membangun installer lewat GitHub Actions:** buka tab **Actions › Build Windows installer › Run workflow**, atau dorong tag versi (mis. `git tag v1.0.0 && git push --tags`). Hasilnya terlampir sebagai artifact (dan di Release kalau lewat tag).

**Struktur**

```
src/main/        proses utama: jendela, tray, tantangan, deteksi aktivitas, penyimpanan
src/preload/     jembatan aman ke halaman
src/renderer/    pill/ (tab + kartu) dan challenge/ (kamera, pose, layar penuh)
build/           skrip installer NSIS (startup otomatis)
test/            uji aturan pose dan tahap
```

Dibuat dengan Electron dan MediaPipe.
