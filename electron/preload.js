/* XenoWeather desktop bridge: exposes a narrow, whitelisted HTTP call so the
   web layer can talk to weather providers without browser CORS limits. */

const { contextBridge, ipcRenderer, webUtils } = require('electron');
const { pathToFileURL } = require('node:url');

contextBridge.exposeInMainWorld('xenoFetch', (url, timeoutMs) =>
  ipcRenderer.invoke('xeno:fetch', String(url), Number(timeoutMs) || 15000)
);

contextBridge.exposeInMainWorld('xenoDesktop', {
  platform: process.platform,
  electron: process.versions.electron,
  chrome: process.versions.chrome,
  // file:// pages cannot play File/Blob videos; use the real path instead.
  getFileUrl: (file) => {
    try {
      const filePath = webUtils.getPathForFile(file);
      return filePath ? pathToFileURL(filePath).toString() : '';
    } catch (error) {
      return '';
    }
  },
  // Network videos are downloaded once and played from the local cache.
  // requestId lets the main process stream progress back to this page.
  cacheVideo: (url, requestId) =>
    ipcRenderer.invoke(
      'xeno:cache-video',
      String(url),
      requestId ? String(requestId) : ''
    ),
  cacheStatus: (requestId) =>
    ipcRenderer.invoke('xeno:cache-status', String(requestId || '')),
  cancelCache: (requestId) =>
    ipcRenderer.send('xeno:cancel-cache', String(requestId || '')),
  openCacheFolder: () => ipcRenderer.invoke('xeno:cache-open'),
  resolveCachedVideo: (name) => ipcRenderer.invoke('xeno:cache-resolve', String(name || '')),
  cacheStats: () => ipcRenderer.invoke('xeno:cache-stats'),
  pruneCache: (keepNames) => ipcRenderer.invoke('xeno:cache-prune', keepNames),
  deleteCachedVideo: (name) =>
    ipcRenderer.invoke('xeno:cache-delete', String(name || '')),
  onCacheProgress: (handler) => {
    const listener = (event, payload) => handler(payload);
    ipcRenderer.on('xeno:cache-progress', listener);
    return () => ipcRenderer.removeListener('xeno:cache-progress', listener);
  }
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
