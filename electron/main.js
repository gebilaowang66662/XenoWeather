/* XenoWeather desktop shell.
   The web app stays a plain static site; this process only provides the
   window, a native HTTP bridge (no CORS) and live reload while developing. */

const { app, BrowserWindow, ipcMain, shell, dialog, Menu, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');

const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');

app.setName('XenoWeather');

function configureUserData() {
  const candidates = [
    path.join(app.getPath('appData'), 'XenoWeather'),
    path.join(app.getPath('temp'), 'XenoWeather')
  ];
  if (app.isPackaged) {
    candidates.push(path.join(path.dirname(process.execPath), 'XenoWeatherData'));
  }
  for (const dir of candidates) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      const probe = path.join(dir, '.xeno-write-test');
      fs.writeFileSync(probe, '1');
      fs.unlinkSync(probe);
      app.setPath('userData', dir);
      return dir;
    } catch (error) {
      /* try the next location */
    }
  }
  return null;
}

configureUserData();

const ALLOWED_HOSTS = [
  'geocoding-api.open-meteo.com',
  'api.open-meteo.com',
  'customer-api.open-meteo.com',
  'api.caiyunapp.com',
  'api.openweathermap.org'
];

function isAllowedHost(hostname) {
  if (!hostname) return false;
  if (ALLOWED_HOSTS.indexOf(hostname) >= 0) return true;
  if (/\.open-meteo\.com$/.test(hostname)) return true;
  if (/\.qweather\.com$/.test(hostname)) return true;
  if (/\.qweatherapi\.com$/.test(hostname)) return true;
  if (/\.openweathermap\.org$/.test(hostname)) return true;
  return false;
}

let mainWindow = null;
let watcher = null;
let reloadTimer = null;

const windowStateFile = () => path.join(app.getPath('userData'), 'window-state.json');

function loadWindowState() {
  try {
    const raw = fs.readFileSync(windowStateFile(), 'utf8').replace(/^\uFEFF/, '');
    const data = JSON.parse(raw);
    if (!data || typeof data.width !== 'number' || typeof data.height !== 'number') {
      return null;
    }
    return data;
  } catch (error) {
    return null;
  }
}

function isVisibleOnScreen(bounds) {
  try {
    return screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      const overlapX =
        Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x);
      const overlapY =
        Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y);
      return overlapX > 80 && overlapY > 80;
    });
  } catch (error) {
    return false;
  }
}

function displayForBounds(bounds) {
  try {
    const displays = screen.getAllDisplays();
    return (
      displays.find((display) => {
        const area = display.workArea;
        return (
          bounds.x >= area.x &&
          bounds.y >= area.y &&
          bounds.x + bounds.width <= area.x + area.width + 1 &&
          bounds.y + bounds.height <= area.y + area.height + 1
        );
      }) || displays[0]
    );
  } catch (error) {
    return null;
  }
}

let lastNormalBounds = null;
let customMaximized = false;

function saveWindowState(win) {
  if (!win || win.isDestroyed()) return;
  try {
    const maximized = win.isMaximized() || customMaximized;
    const fullscreen = win.isFullScreen();
    const bounds =
      maximized || fullscreen
        ? lastNormalBounds || win.getNormalBounds()
        : win.getBounds();
    fs.writeFileSync(
      windowStateFile(),
      JSON.stringify({
        x: bounds.x,
        y: bounds.y,
        width: bounds.width,
        height: bounds.height,
        maximized,
        fullscreen
      }),
      'utf8'
    );
  } catch (error) {
    /* remembering the window is optional */
  }
}

function installWindowControls() {
  ipcMain.handle('xeno:window', (event, action) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    if (!win) return false;
    if (action === 'fullscreen') {
      win.setFullScreen(!win.isFullScreen());
      return win.isFullScreen();
    } else if (action === 'fullscreenState') {
      return win.isFullScreen();
    } else if (action === 'minimize') win.minimize();
    else if (action === 'maximize') {
      if (customMaximized) {
        customMaximized = false;
        if (lastNormalBounds) win.setBounds(lastNormalBounds);
      } else if (win.isMaximized()) {
        win.unmaximize();
        if (lastNormalBounds) {
          setTimeout(() => {
            if (!win.isDestroyed() && !win.isMaximized()) {
              win.setBounds(lastNormalBounds);
            }
          }, 60);
        }
      } else {
        win.maximize();
      }
    } else if (action === 'close') win.close();
    return win.isMaximized();
  });
}

function installProviderBridge() {
  ipcMain.handle('xeno:fetch', async (event, rawUrl, timeoutMs) => {
    try {
      const target = new URL(String(rawUrl));
      if (target.protocol !== 'https:') {
        return { ok: false, status: 0, error: '只允许 HTTPS 请求' };
      }
      if (!isAllowedHost(target.hostname)) {
        return {
          ok: false,
          status: 0,
          error: `未授权的天气域名：${target.hostname}`
        };
      }
      const controller = new AbortController();
      const timer = setTimeout(
        () => controller.abort(),
        Number(timeoutMs) || 15000
      );
      let response;
      try {
        response = await fetch(target.toString(), {
          signal: controller.signal,
          headers: {
            Accept: 'application/json',
            'User-Agent': 'XenoWeather/1.0 (desktop)'
          }
        });
      } finally {
        clearTimeout(timer);
      }
      const body = await response.text();
      return { ok: response.ok, status: response.status, body };
    } catch (error) {
      return {
        ok: false,
        status: 0,
        error: String((error && error.message) || error)
      };
    }
  });
}

function installLiveReload(win) {
  if (app.isPackaged) return;
  const ignored = /([\\/])(dist|node_modules|screenshots|\.git|electron)([\\/])/;
  const relevant = /\.(html|css|js)$/i;
  try {
    watcher = fs.watch(ROOT, { recursive: true }, (event, filename) => {
      if (!filename) return;
      const name = filename.replace(/\\/g, '/');
      if (ignored.test(`/${name}/`)) return;
      if (!relevant.test(name)) return;
      clearTimeout(reloadTimer);
      reloadTimer = setTimeout(() => {
        if (win && !win.isDestroyed()) {
          win.webContents.reloadIgnoringCache();
        }
      }, 220);
    });
    win.on('closed', () => {
      if (watcher) {
        watcher.close();
        watcher = null;
      }
    });
  } catch (error) {
    /* live reload is optional */
  }
}

function createWindow() {
  const saved = loadWindowState();
  const restored = saved && isVisibleOnScreen(saved);
  const display = restored ? displayForBounds(saved) : null;
  const startMaximized = Boolean(restored && saved.maximized && display);
  customMaximized = startMaximized;
  const workArea = display ? display.workArea : null;

  if (restored) {
    lastNormalBounds = {
      x: Math.round(saved.x),
      y: Math.round(saved.y),
      width: Math.max(360, Math.round(saved.width)),
      height: Math.max(620, Math.round(saved.height))
    };
  }
  const windowOptions = {
    width: startMaximized
      ? workArea.width
      : restored
        ? Math.max(360, Math.round(saved.width))
        : 1280,
    height: startMaximized
      ? workArea.height
      : restored
        ? Math.max(620, Math.round(saved.height))
        : 880,
    minWidth: 360,
    minHeight: 620,
    show: false,
    titleBarStyle: 'hidden',
    backgroundColor: '#120c08',
    autoHideMenuBar: true,
    title: 'XenoWeather',
    icon: path.join(ROOT, 'assets', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  };

  if (startMaximized && workArea) {
    windowOptions.x = workArea.x;
    windowOptions.y = workArea.y;
  } else if (restored && typeof saved.x === 'number' && typeof saved.y === 'number') {
    windowOptions.x = Math.round(saved.x);
    windowOptions.y = Math.round(saved.y);
  }

  mainWindow = new BrowserWindow(windowOptions);

  mainWindow.loadFile(INDEX);
  mainWindow.once('ready-to-show', () => {
    mainWindow.show();
    readyForState = true;

    if (startMaximized) {
      setTimeout(() => {
        restoringMaximized = false;
      }, 260);
    }
    if (restored && saved.fullscreen) {
      mainWindow.setFullScreen(true);
    }
  });

  const reportFullscreen = (on) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('xeno:fullscreen-changed', on);
    }
  };

  mainWindow.on('enter-full-screen', () => reportFullscreen(true));
  mainWindow.on('leave-full-screen', () => reportFullscreen(false));

  mainWindow.on('maximize', () => {
    customMaximized = false;
    mainWindow.webContents.send('xeno:maximized-changed', true);
  });

  mainWindow.on('unmaximize', () => {
    customMaximized = false;
    mainWindow.webContents.send('xeno:maximized-changed', false);
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:/i.test(url)) shell.openExternal(url);
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (/^https?:/i.test(url)) shell.openExternal(url);
    }
  });

  // Native edit menu for text fields (and copy for any selection).
  mainWindow.webContents.on('context-menu', (event, params) => {
    const { editFlags, isEditable, selectionText } = params;
    const template = [];
    if (isEditable) {
      template.push({ label: '剪切', role: 'cut', enabled: editFlags.canCut });
      template.push({ label: '复制', role: 'copy', enabled: editFlags.canCopy });
      template.push({ label: '粘贴', role: 'paste', enabled: editFlags.canPaste });
      template.push({ type: 'separator' });
      template.push({ label: '全选', role: 'selectAll', enabled: editFlags.canSelectAll });
    } else if (selectionText && selectionText.trim()) {
      template.push({ label: '复制', role: 'copy' });
    }
    if (!template.length) return;
    Menu.buildFromTemplate(template).popup({ window: mainWindow });
  });

  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F12') {
      mainWindow.webContents.toggleDevTools();
      event.preventDefault();
    }
    if (input.key === 'F5' || (input.control && input.key.toLowerCase() === 'r')) {
      mainWindow.webContents.reloadIgnoringCache();
      event.preventDefault();
    }
  });

  installLiveReload(mainWindow);

  let stateTimer = null;
  let readyForState = false;
  let restoringMaximized = startMaximized;
  const scheduleSave = () => {
    if (!readyForState) return;
    clearTimeout(stateTimer);
    stateTimer = setTimeout(() => saveWindowState(mainWindow), 350);
  };

  const trackBounds = () => {
    if (!mainWindow || mainWindow.isDestroyed()) return;
    if (restoringMaximized) return;
    if (mainWindow.isMaximized() || mainWindow.isFullScreen()) return;
    lastNormalBounds = mainWindow.getBounds();
  };

  mainWindow.on('resize', () => {
    trackBounds();
    scheduleSave();
  });
  mainWindow.on('move', () => {
    trackBounds();
    scheduleSave();
  });
  mainWindow.on('maximize', scheduleSave);
  mainWindow.on('unmaximize', () => {
    if (lastNormalBounds && mainWindow) {
      mainWindow.setBounds(lastNormalBounds);
    }
    scheduleSave();
  });
  mainWindow.on('close', () => {
    clearTimeout(stateTimer);
    saveWindowState(mainWindow);
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

app.whenReady().then(() => {
  try {
    installProviderBridge();
    installWindowControls();
    createWindow();
  } catch (error) {
    dialog.showErrorBox(
      'XenoWeather 启动失败',
      String((error && error.stack) || error)
    );
    app.quit();
    return;
  }
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
