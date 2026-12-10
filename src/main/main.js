'use strict';

const {
  app, BrowserWindow, Tray, Menu, screen, ipcMain, globalShortcut,
  powerMonitor, protocol, net, session, nativeImage,
} = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const Store = require('./store');
const { stageFor } = require('./stage');

// ---------- Pengaturan ----------
function arg(name) {
  const a = process.argv.find((x) => x.startsWith(`--${name}=`));
  return a ? a.split('=')[1] : null;
}
const LIMIT = Number(arg('limit')) || 3600;          // batas duduk (detik). --limit=60 untuk uji cepat
const START_ELAPSED = Number(arg('elapsed')) || 0;   // mulai dengan sekian detik sudah duduk (untuk uji)
const SHOTS = process.argv.includes('--screenshots');
const GOAL = 8;                                       // target gelas air per hari
const SNOOZE_MS = 10 * 60 * 1000;
const AWAY_SECONDS = 600;                             // tidak menyentuh PC selama ini = dianggap pergi dari meja
const TAB = { w: 150, h: 28 };
const CARD = { w: 340, h: 410 };

if (SHOTS) {
  // Kamera palsu untuk uji otomatis tanpa kamera sungguhan.
  app.commandLine.appendSwitch('use-fake-device-for-media-stream');
  app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
}

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
]);

// ---------- State ----------
let store;
const state = { lastStandUp: Date.now() - START_ELAPSED * 1000, snoozedUntil: 0, water: 0 };
let pillWin = null;
let challengeWin = null;
let tray = null;
let shrinkTimer = null;
let awayFlag = false;

const fmt = (sec) => {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
};

function snapshot() {
  const now = Date.now();
  const elapsed = (now - state.lastStandUp) / 1000;
  const stage = stageFor(elapsed, LIMIT);
  const snoozed = now < state.snoozedUntil;
  return {
    elapsed, limit: LIMIT, progress: Math.min(elapsed / LIMIT, 1),
    stage: stage.name, color: stage.color, message: stage.message,
    snoozed, alerting: elapsed >= LIMIT && !snoozed,
    water: state.water, goal: GOAL, challengeActive: !!challengeWin,
  };
}

function broadcast() {
  const s = snapshot();
  if (pillWin && !pillWin.isDestroyed()) pillWin.webContents.send('state', s);
  if (tray) tray.setToolTip(`GetYourAssUp · sitting ${fmt(s.elapsed)}`);
}

// ---------- Aksi ----------
function standUp() { state.lastStandUp = Date.now(); state.snoozedUntil = 0; broadcast(); refreshTray(); }
function snooze() { state.snoozedUntil = Date.now() + SNOOZE_MS; broadcast(); refreshTray(); }
function setWater(n) {
  state.water = Math.max(0, Math.min(n, GOAL));
  store.setWater(state.water);
  broadcast(); refreshTray();
}
// Klik gelas ke-i (0-based): isi dari gelas pertama sampai gelas itu; klik gelas terisi terakhir = kurangi satu.
function tapGlass(i) { setWater(state.water === i + 1 ? i : i + 1); }

function getAutoLaunch() {
  try { return app.getLoginItemSettings().openAtLogin; } catch { return false; }
}
function setAutoLaunch(on) {
  try { app.setLoginItemSettings({ openAtLogin: !!on }); } catch { /* abaikan */ }
  refreshTray();
}

// ---------- Protokol app:// (memuat berkas lokal dengan tipe MIME yang benar) ----------
const ROOTS = {
  pill: 'src/renderer/pill', challenge: 'src/renderer/challenge',
  vendor: 'vendor', models: 'models', assets: 'assets',
};
const MIME = {
  '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml', '.task': 'application/octet-stream',
};

function registerAppProtocol() {
  protocol.handle('app', async (req) => {
    const u = new URL(req.url);
    const rootRel = ROOTS[u.hostname];
    if (!rootRel) return new Response('not found', { status: 404 });
    const root = path.join(app.getAppPath(), rootRel);
    const file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!file.startsWith(root)) return new Response('forbidden', { status: 403 });
    const res = await net.fetch(pathToFileURL(file).toString());
    const type = MIME[path.extname(file).toLowerCase()];
    return type ? new Response(res.body, { status: res.status, headers: { 'content-type': type } }) : res;
  });
}

const fromApp = (e) => !!e.senderFrame && e.senderFrame.url.startsWith('app://');

// ---------- Jendela pill ----------
function pillBounds(size) {
  const d = screen.getPrimaryDisplay().bounds;
  return { x: Math.round(d.x + d.width / 2 - size.w / 2), y: d.y, width: size.w, height: size.h };
}

function createPill() {
  pillWin = new BrowserWindow({
    ...pillBounds(TAB),
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: true,
    focusable: false, // tidak pernah merebut fokus: Alt+F4 tetap menutup jendela yang sedang kamu pakai
    show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  pillWin.setAlwaysOnTop(true, 'screen-saver');
  pillWin.loadURL('app://pill/index.html');
  pillWin.once('ready-to-show', () => pillWin.showInactive());
  // Jendela ini tidak boleh ditutup oleh pengguna; app berhenti lewat menu Quit.
  pillWin.on('close', (e) => { if (!app.isQuiting) e.preventDefault(); });
}

function setPillExpanded(expanded) {
  if (!pillWin || pillWin.isDestroyed()) return;
  clearTimeout(shrinkTimer);
  if (expanded) pillWin.setBounds(pillBounds(CARD));
  else shrinkTimer = setTimeout(() => { if (pillWin && !pillWin.isDestroyed()) pillWin.setBounds(pillBounds(TAB)); }, 350);
}

// ---------- Tantangan ----------
function startChallenge() {
  if (challengeWin) return;
  const d = screen.getPrimaryDisplay().bounds;
  challengeWin = new BrowserWindow({
    x: d.x, y: d.y, width: d.width, height: d.height,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    resizable: false, movable: false, minimizable: false, maximizable: false, fullscreenable: false,
    alwaysOnTop: true, skipTaskbar: true, show: false,
    webPreferences: {
      preload: path.join(__dirname, '..', 'preload', 'preload.js'),
      contextIsolation: true, sandbox: true, nodeIntegration: false,
      backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  challengeWin.setAlwaysOnTop(true, 'screen-saver');
  challengeWin.loadURL('app://challenge/index.html');
  challengeWin.once('ready-to-show', () => challengeWin.show());
  challengeWin.on('closed', () => {
    challengeWin = null;
    globalShortcut.unregister('Escape');
    if (pillWin && !pillWin.isDestroyed()) {
      pillWin.webContents.send('reset-hover');
      setPillExpanded(false);
      pillWin.showInactive();
    }
    broadcast(); refreshTray();
  });
  // Esc langsung berfungsi walau jendela tantangan tidak sedang fokus.
  globalShortcut.register('Escape', closeChallenge);
  if (pillWin && !pillWin.isDestroyed()) pillWin.hide();
  broadcast(); refreshTray();
}

function closeChallenge() {
  if (challengeWin && !challengeWin.isDestroyed()) challengeWin.close();
}

// ---------- Tray ----------
function buildTrayMenu() {
  const s = snapshot();
  return Menu.buildFromTemplate([
    { label: `Sitting: ${fmt(s.elapsed)}`, enabled: false },
    { label: `Water today: ${s.water} / ${GOAL} glasses`, enabled: false },
    { type: 'separator' },
    { label: 'Start challenge', click: startChallenge },
    { label: 'Drank a glass (+1)', enabled: s.water < GOAL, click: () => setWater(state.water + 1) },
    { label: 'Remove one glass', enabled: s.water > 0, click: () => setWater(state.water - 1) },
    { label: 'Snooze 10 minutes', click: snooze },
    { label: 'I stood up (reset timer)', click: standUp },
    { type: 'separator' },
    { label: 'Launch at login', type: 'checkbox', checked: getAutoLaunch(), click: (item) => setAutoLaunch(item.checked) },
    { label: 'Quit', click: () => { app.isQuiting = true; app.quit(); } },
  ]);
}

function refreshTray() { if (tray) tray.setContextMenu(buildTrayMenu()); }

function createTray() {
  const img = nativeImage.createFromPath(path.join(app.getAppPath(), 'assets', 'tray.png')).resize({ width: 16, height: 16 });
  tray = new Tray(img);
  tray.setToolTip('GetYourAssUp');
  refreshTray();
  tray.on('click', () => { if (pillWin && !pillWin.isDestroyed()) pillWin.showInactive(); });
}

// ---------- Deteksi pengguna pergi dari meja ----------
// Kalau PC tidak disentuh lama, terkunci, atau tidur, kamu jelas tidak sedang duduk di depannya.
// Begitu kembali, timer dimulai dari nol.
function watchAway() {
  setInterval(() => {
    const idle = powerMonitor.getSystemIdleTime();
    if (idle >= AWAY_SECONDS) awayFlag = true;
    else if (awayFlag) { awayFlag = false; standUp(); }
  }, 10000);
  const away = () => { awayFlag = true; };
  const back = () => { if (awayFlag) { awayFlag = false; standUp(); } };
  powerMonitor.on('lock-screen', away);
  powerMonitor.on('suspend', away);
  powerMonitor.on('unlock-screen', back);
  powerMonitor.on('resume', back);
}

// ---------- IPC ----------
function setupIpc() {
  ipcMain.handle('state:get', (e) => (fromApp(e) ? snapshot() : null));
  ipcMain.on('pill:expanded', (e, expanded) => { if (fromApp(e)) setPillExpanded(expanded); });
  ipcMain.on('action', (e, name, a) => {
    if (!fromApp(e)) return;
    switch (name) {
      case 'startChallenge': startChallenge(); break;
      case 'skip': standUp(); break;
      case 'snooze': snooze(); break;
      case 'standUp': standUp(); break;
      case 'tapGlass': if (Number.isInteger(a)) tapGlass(a); break;
      case 'quit': app.isQuiting = true; app.quit(); break;
      default: break;
    }
  });
  ipcMain.on('challenge:success', (e) => { if (fromApp(e)) standUp(); });
  ipcMain.on('challenge:close', (e) => { if (fromApp(e)) closeChallenge(); });
}

// ---------- Mode screenshot (untuk uji visual otomatis) ----------
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function runScreenshots() {
  const dir = path.join(app.getAppPath(), 'screenshots');
  fs.mkdirSync(dir, { recursive: true });
  const shoot = async (win, name) => {
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, name), img.toPNG());
    console.log('screenshot', name, img.getSize().width, 'x', img.getSize().height);
  };
  await sleep(1500);
  state.water = 3;
  const scenes = [
    ['tab-green', 0.1, false], ['card-green', 0.1, true], ['tab-yellow', 0.6, false],
    ['card-orange', 0.8, true], ['card-red', 1.05, true],
  ];
  for (const [name, frac, expanded] of scenes) {
    state.lastStandUp = Date.now() - frac * LIMIT * 1000;
    state.snoozedUntil = 0;
    broadcast();
    pillWin.webContents.send('force', expanded);
    setPillExpanded(expanded);
    await sleep(1200);
    await shoot(pillWin, `${name}.png`);
  }
  pillWin.webContents.send('force', null);
  state.lastStandUp = Date.now() - 0.2 * LIMIT * 1000;
  broadcast();
  startChallenge();
  await sleep(1500);
  await shoot(challengeWin, 'challenge-starting.png');
  await sleep(7000);
  await shoot(challengeWin, 'challenge-running.png');
  closeChallenge();
  await sleep(500);
  app.isQuiting = true;
  app.quit();
}

// ---------- Siklus hidup app ----------
if (!app.requestSingleInstanceLock() && !SHOTS) {
  app.quit();
} else {
  app.on('second-instance', () => { if (pillWin && !pillWin.isDestroyed()) pillWin.showInactive(); });

  app.whenReady().then(() => {
    store = new Store(app.getPath('userData'));
    state.water = store.waterCount();

    registerAppProtocol();
    // Izin kamera hanya untuk halaman app sendiri.
    session.defaultSession.setPermissionRequestHandler((wc, permission, cb, details) => {
      cb(permission === 'media' && String(details.requestingUrl || '').startsWith('app://'));
    });
    session.defaultSession.setPermissionCheckHandler((wc, permission, origin) =>
      permission === 'media' && String(origin || '').startsWith('app://'));

    setupIpc();
    createPill();
    createTray();
    watchAway();
    setInterval(() => {
      // Ganti hari: gelas air kembali ke 0.
      const w = store.waterCount();
      if (w !== state.water && !SHOTS) state.water = w;
      broadcast();
    }, 1000);
    setInterval(refreshTray, 5000);

    if (SHOTS) runScreenshots().catch((err) => { console.error(err); app.exit(1); });
  });

  // App tetap hidup di tray walau semua jendela tertutup.
  app.on('window-all-closed', () => { /* jangan keluar */ });
  app.on('will-quit', () => globalShortcut.unregisterAll());
}
