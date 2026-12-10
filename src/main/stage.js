'use strict';

// Tahap peringatan berdasarkan lama duduk, sama seperti versi Mac:
// hijau (0-50%), kuning (50-75%), oranye (75-100%), merah (>= batas).
const STAGES = {
  ok: { name: 'ok', color: '#30D158', message: "Nice flow. I'm keeping time." },
  warn: { name: 'warn', color: '#FFD60A', message: 'Getting stiff? Stretch a bit.' },
  urgent: { name: 'urgent', color: '#FF9F0A', message: 'Almost time. Stand up!' },
  critical: { name: 'critical', color: '#FF453A', message: 'GET YOUR ASS UP!' },
};

function stageFor(elapsedSeconds, limitSeconds) {
  const f = elapsedSeconds / limitSeconds;
  if (f < 0.5) return STAGES.ok;
  if (f < 0.75) return STAGES.warn;
  if (f < 1) return STAGES.urgent;
  return STAGES.critical;
}

module.exports = { STAGES, stageFor };
