/* XenoWeather desktop bridge: exposes a narrow, whitelisted HTTP call so the
   web layer can talk to weather providers without browser CORS limits. */

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('xenoFetch', (url, timeoutMs) =>
  ipcRenderer.invoke('xeno:fetch', String(url), Number(timeoutMs) || 15000)
);

contextBridge.exposeInMainWorld('xenoDesktop', {
  platform: process.platform,
  electron: process.versions.electron,
  chrome: process.versions.chrome
});

contextBridge.exposeInMainWorld('xenoWindow', {
  minimize: () => ipcRenderer.invoke('xeno:window', 'minimize'),
  toggleMaximize: () => ipcRenderer.invoke('xeno:window', 'maximize'),
  toggleFullscreen: () => ipcRenderer.invoke('xeno:window', 'fullscreen'),
  isFullscreen: () => ipcRenderer.invoke('xeno:window', 'fullscreenState'),
  onFullscreenChanged: (handler) => {
    const listener = (event, on) => handler(Boolean(on));
    ipcRenderer.on('xeno:fullscreen-changed', listener);
    return () => ipcRenderer.removeListener('xeno:fullscreen-changed', listener);
  },
  close: () => ipcRenderer.invoke('xeno:window', 'close'),
  isMaximized: () => ipcRenderer.invoke('xeno:window', 'state')
});
