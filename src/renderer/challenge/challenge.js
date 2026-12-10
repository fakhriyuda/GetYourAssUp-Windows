import { PoseLandmarker, FilesetResolver } from 'app://vendor/mediapipe/vision_bundle.mjs';
import {
  POSES, pickPoses, pickPrimaryPerson, positionOf, matches, skeletonFor,
  POSITION_TEXT, POSITION_SUBTITLE,
} from './poses.mjs';

const STEPS = 5;          // jumlah gerakan per tantangan (dipilih acak dari 15)
const HOLD_SECONDS = 1.5; // lama menahan tiap gerakan
const DETECT_EVERY_MS = 100;
const SLOW_AFTER_MS = 6000;

const $ = (id) => document.getElementById(id);
const video = $('video');

let poses = pickPoses(STEPS);
let stepIndex = 0;
let hold = 0;             // 0..HOLD_SECONDS untuk gerakan saat ini
let position = 'noPerson';
let lastRawPosition = 'noPerson';
let matched = false;
let mode = 'starting';    // starting | running | success
let landmarker = null;
let stream = null;
let lastRun = 0;
let lastFrame = 0;
let finished = false;

// ---------- Skala layar ----------
function fit() {
  const scale = Math.min(window.innerWidth / 1500, window.innerHeight / 1120);
  document.documentElement.style.setProperty('--scale', String(scale));
}
window.addEventListener('resize', fit);
fit();

// ---------- Layar ----------
function show(name) {
  mode = name;
  for (const id of ['starting', 'running', 'success']) $(id).hidden = id !== name;
}

// ---------- Tokoh stik ----------
function drawFigure(id, color) {
  const c = $('fig');
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  ctx.clearRect(0, 0, W, H);
  const s = skeletonFor(id);
  const P = ([x, y]) => [x * W, y * H];
  ctx.strokeStyle = color;
  ctx.lineWidth = H * 0.03;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const line = (pts) => {
    ctx.beginPath();
    pts.forEach((p, i) => { const [x, y] = P(p); if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y); });
    ctx.stroke();
  };
  const r = H * 0.07;
  const [hx, hy] = P(s.head);
  const [nx, ny] = P(s.neck);
  const len = Math.max(Math.hypot(hx - nx, hy - ny), 1);
  ctx.beginPath();
  ctx.moveTo(nx, ny);
  ctx.lineTo(hx - ((hx - nx) / len) * r, hy - ((hy - ny) / len) * r);
  ctx.stroke();
  if (s.turned) { // tanda hidung: kepala menoleh
    ctx.beginPath();
    ctx.moveTo(hx + r, hy - r * 0.3);
    ctx.lineTo(hx + r * 1.7, hy + r * 0.1);
    ctx.lineTo(hx + r, hy + r * 0.4);
    ctx.stroke();
  }
  line([s.neck, [(s.lh[0] + s.rh[0]) / 2, s.lh[1]]]);
  line([s.ls, s.rs]);
  line([s.ls, s.le, s.lw]);
  line([s.rs, s.re, s.rw]);
  line([s.lh, s.rh]);
  line([s.lh, s.lk, s.la]);
  line([s.rh, s.rk, s.ra]);
  ctx.beginPath();
  ctx.arc(hx, hy, r, 0, Math.PI * 2);
  ctx.stroke();
}

// ---------- UI ----------
function updateUI() {
  if (mode !== 'running') return;
  const id = poses[stepIndex];
  const pose = POSES[id];
  const good = position === 'good';

  const title = $('title');
  title.classList.toggle('problem', !good);
  title.classList.toggle('matched', good && matched);
  if (!good) {
    title.textContent = POSITION_TEXT[position].headline;
    $('hint').textContent = POSITION_SUBTITLE;
    $('step').textContent = '';
  } else {
    title.textContent = pose.title;
    $('hint').textContent = pose.hint;
    $('step').textContent = `MOVE ${stepIndex + 1} / ${STEPS}`;
  }

  const cam = $('camBox');
  cam.classList.toggle('good', good);
  cam.classList.toggle('matched', good && matched);
  $('posMsg').textContent = POSITION_TEXT[position].message;

  drawFigure(id, good && matched ? '#30D158' : '#ffffff');
  $('dots').innerHTML = Array.from({ length: STEPS }, (_, i) =>
    `<i class="${i < stepIndex ? 'done' : i === stepIndex ? 'now' : ''}"></i>`).join('');
  $('barFill').style.width = `${((stepIndex + hold / HOLD_SECONDS) / STEPS) * 100}%`;
}

// ---------- Alur ----------
function advance() {
  stepIndex += 1;
  hold = 0;
  matched = false;
  lastFrame = 0;
  if (stepIndex >= STEPS) finish();
  else updateUI();
}

function finish() {
  if (finished) return;
  finished = true;
  show('success');
  window.gyau.challengeSuccess();            // timer duduk di-reset
  setTimeout(() => window.gyau.challengeClose(), 1600);
}

function cancel() { window.gyau.challengeClose(); }

function handleResult(res) {
  const sample = pickPrimaryPerson(res && res.landmarks);
  const raw = positionOf(sample);
  // Status posisi baru dipakai kalau muncul 2 frame berturut-turut, supaya tidak berkedip.
  if (raw === lastRawPosition) position = raw;
  lastRawPosition = raw;

  const now = performance.now();
  const dt = Math.min(lastFrame ? (now - lastFrame) / 1000 : 0, 0.5);
  lastFrame = now;

  matched = position === 'good' && raw === 'good' && matches(poses[stepIndex], sample);
  // Naik saat cocok, turun dua kali lebih cepat saat lepas.
  hold = matched ? hold + dt : Math.max(0, hold - dt * 2);
  if (hold >= HOLD_SECONDS) { advance(); return; }
  updateUI();
}

function loop() {
  requestAnimationFrame(loop);
  if (finished || !landmarker || video.readyState < 2) return;
  const now = performance.now();
  if (now - lastRun < DETECT_EVERY_MS) return;
  lastRun = now;
  let res;
  try { res = landmarker.detectForVideo(video, now); } catch { return; }
  if (mode === 'starting') { show('running'); updateUI(); } // frame pertama berhasil: kamera siap
  handleResult(res);
}

// ---------- Kamera dan model ----------
async function createLandmarker() {
  const fileset = await FilesetResolver.forVisionTasks('app://vendor/mediapipe/wasm');
  const make = (delegate) => PoseLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: 'app://models/pose_landmarker_lite.task', delegate },
    runningMode: 'VIDEO',
    numPoses: 3,
  });
  try { return await make('GPU'); } catch { return await make('CPU'); }
}

function showError(message) {
  $('slowHint').hidden = true;
  const e = $('errorHint');
  e.hidden = false;
  e.textContent = message;
}

async function init() {
  const slow = setTimeout(() => { if (mode === 'starting') $('slowHint').hidden = false; }, SLOW_AFTER_MS);
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false,
    });
    video.srcObject = stream;
    await video.play();
    landmarker = await createLandmarker();
    requestAnimationFrame(loop);
  } catch (err) {
    clearTimeout(slow);
    const denied = err && (err.name === 'NotAllowedError' || err.name === 'SecurityError');
    showError(denied
      ? 'Camera access is blocked. Allow it in Windows Settings › Privacy & security › Camera, then try again.'
      : `Camera unavailable (${(err && err.message) || err}). Press Cancel.`);
  }
}

// ---------- Tombol dan keyboard ----------
$('btnCancelStart').addEventListener('click', cancel);
$('btnCancel').addEventListener('click', cancel);
$('btnSkipMove').addEventListener('click', advance);
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') cancel(); });

// Matikan kamera saat jendela ditutup.
window.addEventListener('beforeunload', () => {
  if (stream) stream.getTracks().forEach((t) => t.stop());
});

show('starting');
init();
