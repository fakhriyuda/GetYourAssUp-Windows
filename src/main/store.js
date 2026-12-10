'use strict';

const fs = require('fs');
const path = require('path');

// Penyimpanan JSON sederhana di folder data pengguna (%APPDATA%\GetYourAssUp di Windows).
// Yang disimpan hanya jumlah gelas air hari ini.
class Store {
  constructor(dir) {
    this.file = path.join(dir, 'data.json');
    this.data = { water: { date: '', count: 0 } };
    try {
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      if (raw && raw.water) this.data.water = raw.water;
    } catch {
      // belum ada berkas atau rusak: mulai dari kosong
    }
  }

  static today() {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  }

  // Jumlah gelas hari ini. Reset otomatis kalau sudah ganti hari.
  waterCount() {
    if (this.data.water.date !== Store.today()) return 0;
    return this.data.water.count;
  }

  setWater(count) {
    this.data.water = { date: Store.today(), count };
    this.save();
  }

  save() {
    try {
      fs.mkdirSync(path.dirname(this.file), { recursive: true });
      fs.writeFileSync(this.file, JSON.stringify(this.data));
    } catch {
      // gagal menyimpan bukan masalah besar; tidak perlu menghentikan app
    }
  }
}

module.exports = Store;
