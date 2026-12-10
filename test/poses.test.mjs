import test from 'node:test';
import assert from 'node:assert/strict';
import {
  POSE_IDS, POSES, matches, positionOf, sampleFromLandmarks, pickPoses, pickPrimaryPerson, skeletonFor,
} from '../src/renderer/challenge/poses.mjs';

// Orang dasar: bahu selebar 0,2 di y=0,6; hidung di y=0,78; kedua tangan turun di samping badan.
const base = (over = {}) => ({
  nose: { x: 0.5, y: 0.78 }, neck: { x: 0.5, y: 0.6 },
  ls: { x: 0.4, y: 0.6 }, rs: { x: 0.6, y: 0.6 },
  lw: { x: 0.38, y: 0.35 }, rw: { x: 0.62, y: 0.35 },
  lh: null, rh: null, le: null, re: null, lear: null, rear: null,
  ...over,
});
const only = (s) => POSE_IDS.filter((id) => matches(id, s));

test('15 gerakan lengkap dengan judul, petunjuk, dan kerangka', () => {
  assert.equal(POSE_IDS.length, 15);
  for (const id of POSE_IDS) {
    assert.ok(POSES[id].title && POSES[id].hint, id);
    assert.ok(skeletonFor(id).head, id);
  }
});

test('badan netral (tangan turun) tidak cocok dengan gerakan mana pun', () => {
  assert.deepEqual(only(base()), []);
});

test('handsUp: kedua tangan tinggi dan renggang', () => {
  const s = base({ lw: { x: 0.25, y: 0.9 }, rw: { x: 0.75, y: 0.9 } });
  assert.ok(matches('handsUp', s));
  assert.ok(!matches('handsUp', base({ lw: { x: 0.45, y: 0.9 }, rw: { x: 0.55, y: 0.9 } })), 'tangan menyatu tidak boleh');
});

test('tPose dan armsLow', () => {
  assert.ok(matches('tPose', base({ lw: { x: 0.1, y: 0.6 }, rw: { x: 0.9, y: 0.6 } })));
  assert.ok(matches('armsLow', base({ lw: { x: 0.15, y: 0.4 }, rw: { x: 0.85, y: 0.4 } })));
  assert.ok(!matches('tPose', base({ lw: { x: 0.15, y: 0.4 }, rw: { x: 0.85, y: 0.4 } })));
});

test('gerakan campuran (satu tangan beda dari yang lain)', () => {
  const up = { x: 0.25, y: 0.9 };
  assert.ok(matches('upAndSide', base({ lw: up, rw: { x: 0.9, y: 0.6 } })));
  assert.ok(matches('disco', base({ lw: up, rw: { x: 0.85, y: 0.4 } })));
  assert.ok(matches('upAndDown', base({ lw: { x: 0.3, y: 0.9 } })));
  assert.ok(matches('sideAndDown', base({ lw: { x: 0.1, y: 0.6 } })));
  assert.ok(matches('sideAndLow', base({ lw: { x: 0.1, y: 0.6 }, rw: { x: 0.85, y: 0.4 } })));
});

test('tangan tidak terlihat dihitung sebagai turun', () => {
  assert.ok(matches('upAndDown', base({ lw: { x: 0.3, y: 0.9 }, rw: null })));
});

test('tigerClaws, chickenWings, elbowsOut', () => {
  assert.ok(matches('tigerClaws', base({ lw: { x: 0.2, y: 0.75 }, rw: { x: 0.8, y: 0.75 } })));
  assert.ok(matches('chickenWings', base({
    le: { x: 0.2, y: 0.6 }, re: { x: 0.8, y: 0.6 }, lw: { x: 0.2, y: 0.45 }, rw: { x: 0.8, y: 0.45 },
  })));
  assert.ok(matches('elbowsOut', base({
    le: { x: 0.2, y: 0.7 }, re: { x: 0.8, y: 0.7 }, lw: { x: 0.4, y: 0.8 }, rw: { x: 0.6, y: 0.8 },
  })));
});

test('headTilt, bodyLean, sideBend, headTurn', () => {
  assert.ok(matches('headTilt', base({ lear: { x: 0.45, y: 0.78 }, rear: { x: 0.55, y: 0.82 } })));
  assert.ok(!matches('headTilt', base({ lear: { x: 0.45, y: 0.8 }, rear: { x: 0.55, y: 0.8 } })));
  const lean = { ls: { x: 0.4, y: 0.55 }, rs: { x: 0.6, y: 0.65 } };
  assert.ok(matches('bodyLean', base(lean)));
  assert.ok(matches('sideBend', base({ ...lean, lw: { x: 0.3, y: 0.95 } })));
  assert.ok(!matches('sideBend', base({ lw: { x: 0.3, y: 0.95 } })), 'tanpa condong tidak boleh');
  assert.ok(matches('headTurn', base({ nose: { x: 0.6, y: 0.78 } })));
  assert.ok(!matches('headTurn', base()));
});

test('positionOf', () => {
  assert.equal(positionOf(null), 'noPerson');
  assert.equal(positionOf({ nose: null, neck: null, ls: null, rs: null }), 'noPerson');
  assert.equal(positionOf({ nose: { x: 0.5, y: 0.8 }, ls: null, rs: null }), 'notStanding');
  assert.equal(positionOf(base({ ls: { x: 0.46, y: 0.6 }, rs: { x: 0.54, y: 0.6 } })), 'tooFar');
  assert.equal(positionOf(base()), 'good');
  assert.equal(positionOf(base({ ls: { x: 0.2, y: 0.6 }, rs: { x: 0.8, y: 0.6 } })), 'tooClose');
});

test('sampleFromLandmarks membalik sumbu y dan membuang titik yang kurang jelas', () => {
  const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.25, visibility: 0.9 }));
  lm[0] = { x: 0.5, y: 0.2, visibility: 0.95 };
  lm[15] = { x: 0.1, y: 0.5, visibility: 0.1 }; // pergelangan kiri tidak terlihat
  const s = sampleFromLandmarks(lm);
  assert.ok(Math.abs(s.nose.y - 0.8) < 1e-9, 'y MediaPipe 0,2 menjadi 0,8');
  assert.equal(s.lw, null);
  assert.ok(s.neck, 'leher dihitung dari kedua bahu');
});

test('pickPrimaryPerson memilih orang yang bahunya paling lebar', () => {
  const mk = (w) => {
    const lm = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    lm[11] = { x: 0.5 - w / 2, y: 0.5, visibility: 0.9 };
    lm[12] = { x: 0.5 + w / 2, y: 0.5, visibility: 0.9 };
    return lm;
  };
  const best = pickPrimaryPerson([mk(0.08), mk(0.3), mk(0.12)]);
  assert.ok(Math.abs(Math.abs(best.ls.x - best.rs.x) - 0.3) < 1e-9);
  assert.equal(pickPrimaryPerson([]), null);
});

test('pickPoses memberi gerakan berbeda sebanyak yang diminta', () => {
  const p = pickPoses(5);
  assert.equal(p.length, 5);
  assert.equal(new Set(p).size, 5);
  for (const id of p) assert.ok(POSE_IDS.includes(id));
});
