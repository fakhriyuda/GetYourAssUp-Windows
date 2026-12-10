'use strict';

// Jembatan aman antara halaman (renderer) dan proses utama.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('gyau', {
  getState: () => ipcRenderer.invoke('state:get'),
  onState: (cb) => ipcRenderer.on('state', (_e, s) => cb(s)),
  onForce: (cb) => ipcRenderer.on('force', (_e, v) => cb(v)),
  onResetHover: (cb) => ipcRenderer.on('reset-hover', () => cb()),
  setExpanded: (v) => ipcRenderer.send('pill:expanded', !!v),
  // name: 'startChallenge' | 'skip' | 'snooze' | 'standUp' | 'tapGlass' | 'quit'
  action: (name, arg) => ipcRenderer.send('action', name, arg),
  challengeSuccess: () => ipcRenderer.send('challenge:success'),
  challengeClose: () => ipcRenderer.send('challenge:close'),
});
