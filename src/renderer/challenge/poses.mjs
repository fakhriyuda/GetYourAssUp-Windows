// 15 gerakan, aturan pencocokan, dan penentuan posisi. Diterjemahkan dari versi Mac (TargetPose.swift).
//
// Koordinat sampel: x dari kiri (0..1), y NAIK ke atas (0..1), sama seperti Vision di Mac.
// MediaPipe memakai y turun, jadi sampleFromLandmarks() membaliknya (y' = 1 - y).
// Semua aturan simetris kiri-kanan, jadi cermin kamera tidak mempengaruhi.

export const POSE_IDS = [
  'handsUp', 'tPose', 'armsLow', 'tigerClaws', 'chickenWings',
  'upAndSide', 'disco', 'sideAndLow', 'upAndDown', 'sideAndDown',
  'headTilt', 'sideBend', 'bodyLean', 'headTurn', 'elbowsOut',
];

export const POSES = {
  handsUp: { title: 'HANDS UP!', hint: 'raise both hands high, spread apart' },
  tPose: { title: 'EAGLE POSE', hint: 'stretch both arms straight out to the sides' },
  armsLow: { title: 'LOW WINGS', hint: 'both arms angled down, away from your body' },
  tigerClaws: { title: 'TIGER CLAWS', hint: 'elbows out, both hands raised beside your head' },
  chickenWings: { title: 'DUCK WINGS', hint: 'elbows out at shoulder height, hands hanging down' },
  upAndSide: { title: 'UP + OUT', hint: 'one hand up, the other straight out to the side' },
  disco: { title: 'DISCO POSE', hint: 'one hand up, the other angled down' },
  sideAndLow: { title: 'OUT + ANGLED DOWN', hint: 'one hand straight out, the other angled down' },
  upAndDown: { title: 'UP + DOWN', hint: 'one hand up, the other down' },
  sideAndDown: { title: 'OUT + DOWN', hint: 'one hand straight out to the side, the other down' },
  headTilt: { title: 'TILT YOUR HEAD', hint: 'tilt your head to one side' },
  sideBend: { title: 'SIDE STRETCH', hint: 'one hand over your head, lean your body' },
  bodyLean: { title: 'BODY LEAN', hint: 'lean your body to one side' },
  headTurn: { title: 'LOOK AROUND', hint: 'turn your head to the side' },
  elbowsOut: { title: 'ELBOWS OUT', hint: 'both hands beside your head, elbows wide' },
};

// Pilih n gerakan acak yang berbeda.
export function pickPoses(n, rng = Math.random) {
  const a = [...POSE_IDS];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

// Indeks titik tubuh MediaPipe Pose (33 titik).
const LM = { nose: 0, lear: 7, rear: 8, ls: 11, rs: 12, le: 13, re: 14, lw: 15, rw: 16, lh: 23, rh: 24 };
const MIN_VISIBILITY = 0.3;

// Ubah 33 titik MediaPipe menjadi sampel sendi. Titik yang kurang jelas menjadi null.
export function sampleFromLandmarks(lm) {
  const get = (i) => {
    const p = lm && lm[i];
    if (!p || (p.visibility ?? 1) < MIN_VISIBILITY) return null;
    return { x: p.x, y: 1 - p.y };
  };
  const ls = get(LM.ls);
  const rs = get(LM.rs);
  const neck = ls && rs ? { x: (ls.x + rs.x) / 2, y: (ls.y + rs.y) / 2 } : null;
  return {
    nose: get(LM.nose), neck,
    ls, rs, lw: get(LM.lw), rw: get(LM.rw),
    lh: get(LM.lh), rh: get(LM.rh),
    le: get(LM.le), re: get(LM.re),
    lear: get(LM.lear), rear: get(LM.rear),
  };
}

// Dari beberapa orang di frame, pilih yang bahunya paling lebar (paling dekat kamera).
export function pickPrimaryPerson(people) {
  let best = null;
  let bestScore = -1;
  for (const lm of people || []) {
    const s = sampleFromLandmarks(lm);
    const width = s.ls && s.rs ? Math.abs(s.ls.x - s.rs.x) : 0;
    const joints = Object.values(s).filter(Boolean).length;
    const score = width * 10 + joints * 0.01;
    if (score > bestScore) { bestScore = score; best = s; }
  }
  return best;
}

// Posisi badan di depan kamera (mode duduk: cukup kedua bahu terlihat).
export function positionOf(s) {
  if (!s) return 'noPerson';
  const any = Object.values(s).some(Boolean);
  if (!any) return 'noPerson';
  if (!s.ls || !s.rs) return 'notStanding';
  const width = Math.abs(s.ls.x - s.rs.x);
  if (width < 0.10) return 'tooFar';
  if (width > 0.55) return 'tooClose';
  return 'good';
}

export const POSITION_TEXT = {
  noPerson: { message: "You're not in view. Step into the camera frame.", headline: 'STEP INTO FRAME' },
  notStanding: { message: "Both shoulders aren't visible. Adjust your position in front of the camera.", headline: 'ADJUST POSITION' },
  tooFar: { message: 'Too far. Move a little closer.', headline: 'MOVE CLOSER' },
  tooClose: { message: 'Too close. Move back a little.', headline: 'MOVE BACK' },
  good: { message: 'Position looks good!', headline: '' },
};
export const POSITION_SUBTITLE = 'both of your shoulders must be visible to the camera';

const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Apakah sampel cocok dengan gerakan `id`.
export function matches(id, s) {
  if (!s) return false;
  const head = s.nose || s.neck;
  const { ls, rs, lw, rw } = s;
  if (!head || !ls || !rs) return false;

  const wrists = [lw, rw].filter(Boolean);
  const aboveHead = wrists.filter((w) => w.y > head.y + 0.03);

  // Lebar bahu jadi satuan ukuran, supaya tidak tergantung jarak ke kamera.
  const sw = Math.max(Math.abs(ls.x - rs.x), 0.05);
  const sy = (ls.y + rs.y) / 2;
  const mx = (ls.x + rs.x) / 2;

  // Zona pergelangan tangan terhadap bahu dan kepala. Tidak terlihat = tangan turun.
  const zone = (w) => {
    if (!w) return 'down';
    if (w.y > head.y + 0.03) return 'up';
    if (Math.abs(w.y - sy) < 0.1) return Math.abs(w.x - mx) > 1.2 * sw ? 'side' : null;
    if (w.y < sy - 0.1) return Math.abs(w.x - mx) > 0.9 * sw ? 'low' : 'down';
    return null;
  };
  const zl = zone(lw);
  const zr = zone(rw);

  // Kedua tangan harus terpisah minimal 0,8 lebar bahu (kalau keduanya terlihat).
  const gap = lw && rw ? Math.abs(lw.x - rw.x) : Infinity;
  const apart = gap >= 0.8 * sw;
  const pair = (a, b) => apart && ((zl === a && zr === b) || (zl === b && zr === a));

  switch (id) {
    case 'handsUp': return zl === 'up' && zr === 'up' && gap >= 0.7 * sw;
    case 'tPose': return zl === 'side' && zr === 'side' && gap > 2.0 * sw;
    case 'armsLow': return zl === 'low' && zr === 'low' && gap > 2.0 * sw;
    case 'upAndSide': return pair('up', 'side');
    case 'disco': return pair('up', 'low');
    case 'sideAndLow': return pair('side', 'low');
    case 'upAndDown': return pair('up', 'down');
    case 'sideAndDown': return pair('side', 'down');

    case 'tigerClaws': {
      if (!lw || !rw) return false;
      const raised = [lw, rw].every((w) => w.y > sy + 0.06 && w.y < head.y + 0.08);
      return raised && Math.abs(lw.x - rw.x) > 1.5 * sw;
    }
    case 'chickenWings': {
      const { le, re } = s;
      if (!le || !re || !lw || !rw) return false;
      const out = Math.abs(le.y - sy) < 0.08 && Math.abs(re.y - sy) < 0.08 && Math.abs(le.x - re.x) > 1.4 * sw;
      const down = lw.y < le.y - 0.06 && rw.y < re.y - 0.06;
      return out && down;
    }
    case 'elbowsOut': {
      const { le, re } = s;
      if (!le || !re || !lw || !rw) return false;
      const wide = le.y > sy - 0.05 && re.y > sy - 0.05 && Math.abs(le.x - re.x) > 1.4 * sw;
      const near = dist(lw, head) < 0.8 * sw && dist(rw, head) < 0.8 * sw;
      return wide && near && Math.abs(lw.x - rw.x) > 0.5 * sw;
    }
    case 'headTilt': {
      const { lear, rear } = s;
      if (!lear || !rear) return false;
      const dx = Math.abs(lear.x - rear.x);
      if (dx <= 0.01) return false;
      return Math.atan2(Math.abs(lear.y - rear.y), dx) > 0.26; // sekitar 15 derajat
    }
    case 'sideBend': return aboveHead.length === 1 && Math.abs(ls.y - rs.y) / sw > 0.25;
    case 'bodyLean': return Math.abs(ls.y - rs.y) / sw > 0.25;
    case 'headTurn': return !!s.nose && Math.abs(s.nose.x - mx) > 0.35 * sw;
    default: return false;
  }
}

// Kerangka untuk digambar. Koordinat 0..1, y turun ke bawah (untuk kanvas).
export function skeletonFor(id) {
  const s = {
    head: [0.5, 0.22], neck: [0.5, 0.33], turned: false,
    ls: [0.38, 0.36], rs: [0.62, 0.36],
    le: [0.34, 0.5], lw: [0.34, 0.64], re: [0.66, 0.5], rw: [0.66, 0.64],
    lh: [0.44, 0.62], rh: [0.56, 0.62],
    lk: [0.43, 0.8], rk: [0.57, 0.8], la: [0.42, 0.97], ra: [0.58, 0.97],
  };
  const arms = (le, lw, re, rw) => { s.le = le; s.lw = lw; s.re = re; s.rw = rw; };
  const up = [[0.3, 0.24], [0.26, 0.08]];
  const side = [[0.25, 0.37], [0.1, 0.37]];
  const low = [[0.72, 0.5], [0.84, 0.66]];
  const down = [[0.66, 0.5], [0.65, 0.64]];
  switch (id) {
    case 'handsUp': arms([0.3, 0.24], [0.26, 0.08], [0.7, 0.24], [0.74, 0.08]); break;
    case 'tPose': arms([0.25, 0.37], [0.1, 0.37], [0.75, 0.37], [0.9, 0.37]); break;
    case 'armsLow': arms([0.28, 0.5], [0.16, 0.64], [0.72, 0.5], [0.84, 0.64]); break;
    case 'tigerClaws': arms([0.26, 0.38], [0.18, 0.22], [0.74, 0.38], [0.82, 0.22]); break;
    case 'chickenWings': arms([0.22, 0.38], [0.2, 0.54], [0.78, 0.38], [0.8, 0.54]); break;
    case 'upAndSide': arms(up[0], up[1], [0.75, 0.37], [0.9, 0.37]); break;
    case 'disco': arms(up[0], up[1], low[0], low[1]); break;
    case 'sideAndLow': arms(side[0], side[1], low[0], low[1]); break;
    case 'upAndDown': arms(up[0], up[1], down[0], down[1]); break;
    case 'sideAndDown': arms(side[0], side[1], down[0], down[1]); break;
    case 'headTilt': s.head = [0.58, 0.24]; break;
    case 'sideBend':
      s.head = [0.36, 0.18]; s.neck = [0.42, 0.33];
      s.ls = [0.28, 0.42]; s.rs = [0.54, 0.3];
      arms([0.24, 0.54], [0.24, 0.66], [0.54, 0.14], [0.4, 0.04]);
      break;
    case 'bodyLean':
      s.head = [0.36, 0.18]; s.neck = [0.42, 0.33];
      s.ls = [0.28, 0.42]; s.rs = [0.54, 0.3];
      arms([0.24, 0.54], [0.24, 0.66], [0.6, 0.46], [0.62, 0.6]);
      break;
    case 'headTurn': s.turned = true; break;
    case 'elbowsOut': arms([0.2, 0.22], [0.38, 0.14], [0.8, 0.22], [0.62, 0.14]); break;
    default: break;
  }
  return s;
}
