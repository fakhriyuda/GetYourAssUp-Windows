'use strict';

const $ = (id) => document.getElementById(id);
const pill = $('pill');
const GLASS_PATH = 'M1 1H21L18 27H4Z';

let snap = null;
let hovering = false;
let forced = null;          // dipakai mode screenshot (true/false/null)
let expanded = false;
let lastAlerting = false;
let hoverOutTimer = null;
let confirmQuit = false;
let confirmTimer = null;
let prevWater = 0;

function fmt(sec) {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

// ---------- Gelas air ----------
function buildGlasses(goal) {
  const box = $('glasses');
  box.innerHTML = '';
  for (let i = 0; i < goal; i++) {
    const b = document.createElement('button');
    b.className = 'glass';
    b.dataset.i = String(i);
    b.setAttribute('aria-label', `Glass ${i + 1}`);
    b.innerHTML = `
      <svg viewBox="0 0 22 28">
        <defs><clipPath id="gc${i}"><path d="${GLASS_PATH}"/></clipPath></defs>
        <g clip-path="url(#gc${i})"><rect class="water" x="0" y="6" width="22" height="22"/></g>
        <path class="outline" d="${GLASS_PATH}"/>
      </svg>`;
    b.addEventListener('click', () => window.gyau.action('tapGlass', i));
    box.appendChild(b);
  }
}

function renderGlasses(water, goal) {
  const box = $('glasses');
  if (box.children.length !== goal) buildGlasses(goal);
  [...box.children].forEach((el, i) => {
    // Gelas yang baru terisi menyala berurutan, 70 ms per gelas.
    el.style.setProperty('--delay', `${i >= prevWater && i < water ? (i - prevWater) * 70 : 0}ms`);
    el.classList.toggle('filled', i < water);
  });
  prevWater = water;
}

// ---------- Render ----------
function render() {
  if (!snap) return;
  const s = snap;
  document.documentElement.style.setProperty('--c', s.color);

  $('timer').textContent = fmt(s.elapsed);
  $('pct').textContent = `${Math.round(s.progress * 100)}%`;
  $('arc').style.strokeDashoffset = String(307.9 * (1 - s.progress));
  $('headline').textContent = s.message;

  // Tombol tunda hanya muncul saat merah dan belum ditunda.
  $('btnSnooze').style.display = s.stage === 'critical' && !s.snoozed ? '' : 'none';

  // Gelas kecil di baris atas.
  const level = Math.min(s.water / s.goal, 1);
  $('mgFill').setAttribute('y', String(15 * (1 - level)));
  $('mgFill').setAttribute('height', String(15 * level));
  $('mgOutline').setAttribute('stroke', level > 0 ? '#64D2FF' : '#fff');
  $('mgOutline').setAttribute('stroke-opacity', level > 0 ? '1' : '0.4');
  document.querySelector('.mini-glass').classList.toggle('full', level >= 1);

  renderGlasses(s.water, s.goal);
  const caption = $('caption');
  const reached = s.water >= s.goal;
  caption.textContent = reached ? `Water goal reached! ${s.water} glasses today` : `Water today: ${s.water} / ${s.goal} glasses`;
  caption.classList.toggle('goal', reached);

  pill.classList.toggle('pulse', s.stage === 'critical' && !s.snoozed);

  // Alarm sekali saat mulai merah (bukan tiap detik).
  if (s.alerting && !lastAlerting) playAlarm();
  lastAlerting = s.alerting;

  applyExpanded();
}

// ---------- Buka / tutup kartu ----------
function wantExpanded() {
  if (forced !== null) return forced;
  return hovering || !!(snap && snap.alerting);
}

function applyExpanded() {
  const want = wantExpanded();
  if (want === expanded) return;
  expanded = want;
  if (want) {
    // Besarkan jendela dulu, baru animasikan isinya.
    window.gyau.setExpanded(true);
    setTimeout(() => { if (expanded) pill.classList.add('card'); }, 30);
  } else {
    pill.classList.remove('card');
    window.gyau.setExpanded(false);
    confirmQuit = false;
    updateQuit();
  }
}

// Hover: buka segera, tutup dengan jeda singkat supaya keluar-masuk sekejap tidak membuatnya berkedip.
function hoverIn() {
  clearTimeout(hoverOutTimer);
  hovering = true;
  applyExpanded();
}
function hoverOut() {
  clearTimeout(hoverOutTimer);
  hoverOutTimer = setTimeout(() => { hovering = false; applyExpanded(); }, 250);
}
document.documentElement.addEventListener('mouseenter', hoverIn);
document.documentElement.addEventListener('mouseleave', hoverOut);
document.addEventListener('mousemove', () => { if (!hovering) hoverIn(); });

// ---------- Tombol ----------
$('btnStart').addEventListener('click', () => window.gyau.action('startChallenge'));
$('btnSnooze').addEventListener('click', () => window.gyau.action('snooze'));
$('btnSkip').addEventListener('click', () => window.gyau.action('skip'));

function updateQuit() {
  $('quitText').textContent = confirmQuit ? 'Tap again to quit' : 'Quit';
  $('btnQuit').classList.toggle('confirm', confirmQuit);
}
$('btnQuit').addEventListener('click', () => {
  if (confirmQuit) { window.gyau.action('quit'); return; }
  confirmQuit = true;
  updateQuit();
  clearTimeout(confirmTimer);
  confirmTimer = setTimeout(() => { confirmQuit = false; updateQuit(); }, 2500);
});

// ---------- Alarm: bip pendek berulang, total sekitar 5 detik ----------
let audioCtx = null;
function playAlarm() {
  try {
    audioCtx = audioCtx || new AudioContext();
    const beep = 0.3;
    const gap = 0.4;
    const count = Math.max(1, Math.floor((5 + gap) / (beep + gap)));
    const t0 = audioCtx.currentTime + 0.05;
    for (let i = 0; i < count; i++) {
      const t = t0 + i * (beep + gap);
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 1000;
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.45, t + 0.01);
      gain.gain.setValueAtTime(0.45, t + beep - 0.01);
      gain.gain.linearRampToValueAtTime(0, t + beep);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(t);
      osc.stop(t + beep);
    }
  } catch {
    // tanpa suara kalau perangkat audio tidak tersedia
  }
}

// ---------- Hubungan dengan proses utama ----------
window.gyau.onState((s) => { snap = s; render(); });
window.gyau.onForce((v) => { forced = v; applyExpanded(); });
window.gyau.onResetHover(() => { hovering = false; clearTimeout(hoverOutTimer); applyExpanded(); });
window.gyau.getState().then((s) => { if (s) { snap = s; render(); } });
