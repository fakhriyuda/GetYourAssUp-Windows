'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { stageFor } = require('../src/main/stage');

test('tahap warna mengikuti persentase dari batas', () => {
  const L = 3600;
  assert.equal(stageFor(0, L).name, 'ok');
  assert.equal(stageFor(1799, L).name, 'ok');
  assert.equal(stageFor(1800, L).name, 'warn');
  assert.equal(stageFor(2699, L).name, 'warn');
  assert.equal(stageFor(2700, L).name, 'urgent');
  assert.equal(stageFor(3599, L).name, 'urgent');
  assert.equal(stageFor(3600, L).name, 'critical');
  assert.equal(stageFor(99999, L).name, 'critical');
});

test('pesan tahap hijau dan merah', () => {
  assert.equal(stageFor(0, 60).message, "Nice flow. I'm keeping time.");
  assert.equal(stageFor(60, 60).message, 'GET YOUR ASS UP!');
});
