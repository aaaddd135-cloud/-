const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('screenMonkey', {
  setPointerInteractive: (interactive) => ipcRenderer.send('pointer-interactive', interactive),
  onWindowRects: (listener) => {
    const wrapped = (_event, rects) => listener(rects);
    ipcRenderer.on('visible-window-rects', wrapped);
    return () => ipcRenderer.removeListener('visible-window-rects', wrapped);
  },
  onPaused: (listener) => {
    const wrapped = (_event, paused) => listener(paused);
    ipcRenderer.on('activity-paused', wrapped);
    return () => ipcRenderer.removeListener('activity-paused', wrapped);
  }
});
