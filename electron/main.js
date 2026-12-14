/* XenoWeather desktop shell.
   The web app stays a plain static site; this process only provides the
   window, a native HTTP bridge (no CORS) and live reload while developing. */

const { app, BrowserWindow, ipcMain, shell, dialog, Menu, screen } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const http = require('node:http');
const { pathToFileURL } = require('node:url');

// A startup failure must be visible. Without this the window simply never
// appears (or stays blank), which reads as "double-clicking does nothing".
let startupFailureShown = false;
function reportStartupFailure(title, detail) {
  const text = String(detail || '未知错误').slice(0, 4000);
  try {
    console.error(title, text);
  } catch (error) {
    /* no console attached */
  }
  if (startupFailureShown) return;
  startupFailureShown = true;
  try {
    dialog.showErrorBox(
      title,
      text +
        '\n\n可以尝试：\n' +
        '· 关闭程序后重新打开\n' +
        '· 删除 %APPDATA%\\XenoWeather 再启动\n' +
        '· 重新解压一份完整的程序目录'
    );
  } catch (error) {
    /* a dialog is best effort only */
  }
}

process.on('uncaughtException', (error) => {
  reportStartupFailure('XenoWeather 运行出错', (error && error.stack) || error);
});
process.on('unhandledRejection', (error) => {
  reportStartupFailure('XenoWeather 后台任务出错', (error && error.stack) || error);
});

const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'index.html');

app.setName('XenoWeather');



const LEGACY_PROFILE = () => path.join(app.getPath('appData'), 'XenoWeather');
const PORTABLE_DIR = () =>
  path.join(path.dirname(process.execPath), 'XenoWeatherData');
let usingPortableData = false;

function isWritable(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    const probe = path.join(dir, '.xeno-write-test');
    fs.writeFileSync(probe, '1');
    fs.unlinkSync(probe);
    return true;
  } catch (error) {
    return false;
  }
}

// Everything the user cares about. Chromium caches are rebuilt, so the copy
// skips them.
const PROFILE_ITEMS = [
  'Local Storage',
  'IndexedDB',
  'Session Storage',
  'WebStorage',
  'blob_storage',
  'media-cache',
  'Preferences',
  'window-state.json'
];

function profileLooksEmpty(dir) {
  try {
    return fs.readdirSync(dir).length === 0;
  } catch (error) {
    return true;
  }
}

function copyProfileItems(from, to) {
  let copied = 0;
  for (const name of PROFILE_ITEMS) {
    const src = path.join(from, name);
    const dst = path.join(to, name);
    if (!fs.existsSync(src)) continue;
    if (fs.existsSync(dst)) continue;
    try {
      fs.cpSync(src, dst, { recursive: true, errorOnExist: false });
      copied += 1;
    } catch (error) {
      /* skip what cannot be copied */
    }
  }
  return copied;
}

// A new version is usually extracted next to the old one. Pull the data from
// the newest sibling so upgrading does not look like data loss.
function siblingProfileDir(exeDir) {
  const parent = path.dirname(exeDir);
  const wanted = path.basename(path.dirname(app.getPath('exe')));
  let best = null;
  try {
    for (const entry of fs.readdirSync(parent, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      if (entry.name === wanted) continue;
      if (!/^XenoWeather-/i.test(entry.name)) continue;
      const candidate = path.join(parent, entry.name, 'XenoWeatherData');
      if (!fs.existsSync(candidate)) continue;
      const stamp = fs.statSync(candidate).mtimeMs;
      if (!best || stamp > best.stamp) best = { dir: candidate, stamp };
    }
  } catch (error) {
    return null;
  }
  return best ? best.dir : null;
}

function configureUserData() {
  const candidates = [];
  if (app.isPackaged) candidates.push(PORTABLE_DIR());
  candidates.push(LEGACY_PROFILE());
  candidates.push(path.join(app.getPath('temp'), 'XenoWeather'));

  for (const dir of candidates) {
    if (!isWritable(dir)) continue;
    const portable = app.isPackaged && dir === PORTABLE_DIR();
    if (portable && profileLooksEmpty(dir)) {
      const sibling = siblingProfileDir(path.dirname(process.execPath));
      if (sibling) copyProfileItems(sibling, dir);
      copyProfileItems(LEGACY_PROFILE(), dir);
    }
    usingPortableData = portable;
    app.setPath('userData', dir);
    return dir;
  }
  return null;
}

configureUserData();

// Windows cannot delete a running executable: hand the work to a detached
// shell that waits for this process to exit.
const KEEP_ON_UNINSTALL = [
  'XenoWeatherData',
  'media-cache',
  '卸载.cmd',
  'uninstall.cmd',
  'README.txt',
  'README.zh-CN.txt'
];

// cmd.exe mangles long quoted command lines, and the folder may contain CJK
// characters, so the cleanup runs as a small PowerShell script instead.
function runDetachedScript(lines) {
  const os = require('node:os');
  const { spawn } = require('child_process');
  const file = path.join(
    os.tmpdir(),
    'xeno-uninstall-' + Date.now().toString(36) + '.ps1'
  );
  try {
    fs.writeFileSync(file, '\uFEFF' + lines.join('\r\n'), 'utf8');
    // A plain spawn dies with the Electron process; cmd /c start detaches the
    // cleanup so it can delete the folder after we are gone.
    spawn('cmd.exe', [
      '/c',
      'start',
      '',
      '/b',
      'powershell.exe',
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-File',
      file
    ], {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
      cwd: os.tmpdir()
    }).unref();
  } catch (error) {
    /* best effort */
  }
}

function uninstallTargets(exeDir, purgeData) {
  const targets = [];
  let entries = [];
  try {
    entries = fs.readdirSync(exeDir);
  } catch (error) {
    entries = [];
  }
  for (const name of entries) {
    if (!purgeData && KEEP_ON_UNINSTALL.includes(name)) continue;
    targets.push(path.join(exeDir, name));
  }
  if (purgeData) {
    const legacy = path.join(app.getPath('appData'), 'XenoWeather');
    if (fs.existsSync(legacy)) targets.push(legacy);
  }
  return targets;
}

function startUninstall(purgeData) {
  // The console uninstaller shows progress, so prefer it when the package has
  // one; the PowerShell path below stays as a fallback for older layouts.
  const launcher = path.join(path.dirname(app.getPath('exe')), '卸载.cmd');
  if (fs.existsSync(launcher)) {
    try {
      const { spawn } = require('child_process');
      spawn(
        'cmd.exe',
        ['/c', 'start', '', '/min', launcher, purgeData ? 'purge' : 'keep'],
        {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
          cwd: path.dirname(path.dirname(app.getPath('exe')))
        }
      ).unref();
      app.quit();
      return;
    } catch (error) {
      /* fall through to the scripted cleanup */
    }
  }
  const exeDir = path.dirname(app.getPath('exe'));
  const targets = uninstallTargets(exeDir, purgeData);
  const lines = [
    // Wait until every XenoWeather process is gone: the exe and its DLLs stay
    // locked until then.
    "$deadline = (Get-Date).AddSeconds(90)",
    'while ((Get-Date) -lt $deadline) {' +
      '  if (-not (Get-Process -Name XenoWeather -ErrorAction SilentlyContinue)) { break }' +
      '  Start-Sleep -Milliseconds 500' +
      '}'
  ];
  for (const target of targets) {
    const quoted = String(target).replace(/'/g, "''");
    lines.push("$t = '" + quoted + "'");
    lines.push('for ($i = 0; $i -lt 30; $i++) {');
    lines.push('  if (-not (Test-Path -LiteralPath $t)) { break }');
    lines.push('  Remove-Item -LiteralPath $t -Recurse -Force -ErrorAction SilentlyContinue');
    lines.push('  Start-Sleep -Milliseconds 1000');
    lines.push('}');
  }
  // Only a full removal takes the folder itself: keeping the data means the
  // folder stays with XenoWeatherData and the uninstaller inside it.
  if (purgeData) {
    const dirQuoted = String(exeDir).replace(/'/g, "''");
    lines.push("$d = '" + dirQuoted + "'");
    lines.push('for ($i = 0; $i -lt 30; $i++) {');
    lines.push('  if (-not (Test-Path -LiteralPath $d)) { break }');
    lines.push('  Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction SilentlyContinue');
    lines.push('  Start-Sleep -Milliseconds 1000');
    lines.push('}');
  }
  lines.push('Remove-Item -LiteralPath $PSCommandPath -Force -ErrorAction SilentlyContinue');
  if (lines.length) runDetachedScript(lines);
  app.quit();
}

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
let appServer = null;
let appBaseUrl = '';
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

// The cache lives next to the app once it is packaged, so the whole thing is
// portable and nothing is hidden in %APPDATA%. Development keeps the old
// location to avoid writing into node_modules.
function videoCacheDir() {
  const dir = app.isPackaged
    ? path.join(path.dirname(app.getPath('exe')), 'media-cache')
    : path.join(app.getPath('userData'), 'media-cache');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// Older builds kept the cache in %APPDATA%. Copy those files next to the app
// once, so a portable folder has everything and the records keep working.
function migrateLegacyCache() {
  if (!app.isPackaged) return 0;
  const legacy = path.join(app.getPath('userData'), 'media-cache');
  const target = videoCacheDir();
  if (!fs.existsSync(legacy) || path.resolve(legacy) === path.resolve(target)) {
    return 0;
  }
  let copied = 0;
  try {
    for (const name of fs.readdirSync(legacy)) {
      const from = path.join(legacy, name);
      const to = path.join(target, name);
      try {
        if (!fs.statSync(from).isFile()) continue;
        if (fs.existsSync(to)) continue;
        fs.copyFileSync(from, to);
        copied += 1;
      } catch (error) {
        /* skip unreadable file */
      }
    }
  } catch (error) {
    return copied;
  }
  return copied;
}

// Upgrading usually means extracting a new folder next to the old one. Pull any
// cache files from those sibling folders so videos survive the update.
function migrateSiblingCaches() {
  if (!app.isPackaged) return 0;
  const exeDir = path.dirname(app.getPath('exe'));
  const parent = path.dirname(exeDir);
  const target = videoCacheDir();
  let copied = 0;
  let entries = [];
  try {
    entries = fs.readdirSync(parent);
  } catch (error) {
    return 0;
  }
  for (const entry of entries) {
    if (!/^XenoWeather-/i.test(entry)) continue;
    const cache = path.join(parent, entry, 'media-cache');
    if (path.resolve(cache) === path.resolve(target)) continue;
    if (!fs.existsSync(cache)) continue;
    let names = [];
    try {
      names = fs.readdirSync(cache);
    } catch (error) {
      continue;
    }
    for (const name of names) {
      const from = path.join(cache, name);
      const to = path.join(target, name);
      try {
        if (!fs.statSync(from).isFile()) continue;
        if (fs.existsSync(to)) continue;
        fs.copyFileSync(from, to);
        copied += 1;
      } catch (error) {
        /* skip */
      }
    }
  }
  return copied;
}

function cacheFileUrl(name) {
  const clean = String(name || '').trim();
  if (!clean || clean.includes('..') || /[\\/]/.test(clean)) return '';
  const file = path.join(videoCacheDir(), clean);
  if (!fs.existsSync(file)) return '';
  return pathToFileURL(file).toString();
}

// Registered once, at module scope: these were lost once when the
// startUninstall block was rewritten in place.
ipcMain.handle('xeno:data-dir', () => ({
  dir: app.getPath('userData'),
  portable: usingPortableData,
  exe: path.dirname(app.getPath('exe'))
}));

async function runUninstallFlow(parent) {
  const answer = await dialog.showMessageBox(parent, {
    type: 'warning',
    buttons: ['取消', '保留数据，仅删除程序', '彻底删除（含数据）'],
    defaultId: 0,
    cancelId: 0,
    title: '卸载 XenoWeather',
    message: '确定要卸载 XenoWeather 吗？',
    detail:
      '保留数据：删除程序文件，设置与你导入的影像会留在原处。' + String.fromCharCode(10) +
      '彻底删除：程序、设置、自定义天体、导入的影像全部清除。'
  });
  if (answer.response === 0) return { started: false };
  const purgeData = answer.response === 2;
  startUninstall(purgeData);
  return { started: true, purgeData };
}

ipcMain.handle('xeno:uninstall', (event) => {
  const win = BrowserWindow.fromWebContents(event.sender) || mainWindow;
  return runUninstallFlow(win);
});

function installVideoCache() {
  // requestId -> AbortController, so the page can cancel an ongoing download.
  const cacheControllers = new Map();
  ipcMain.handle('xeno:cache-status', (event, requestId) =>
    cacheJobSnapshot(requestId)
  );

  ipcMain.on('xeno:cancel-cache', (event, requestId) => {
    rememberCacheJob(requestId, { state: 'cancelled', finishedAt: Date.now() });
    const controller = cacheControllers.get(String(requestId || ''));
    if (!controller) return;
    try {
      controller.abort();
    } catch (error) {
      /* already aborted */
    }
  });

ipcMain.handle('xeno:cache-open', async () => {
    const dir = videoCacheDir();
    const error = await shell.openPath(dir);
    return { dir, error: String(error || '') };
  });

  // A video picked from disk is copied (or hard-linked) into the portable
    // media-cache so it travels with the application folder instead of pointing
    // at a path the user may move or delete.
  ipcMain.handle('xeno:import-video', async (event, rawPath) => {
    try {
      const source = String(rawPath || '');
      if (!source) return { ok: false, error: 'no-path' };
      const stat = await fs.promises.stat(source);
      if (!stat.isFile()) return { ok: false, error: 'not-file' };
      const ext = (path.extname(source) || '').toLowerCase();
      if (!['.mp4', '.webm', '.mov', '.m4v', '.ogv', '.ogg'].includes(ext)) {
        return { ok: false, error: 'unsupported' };
      }
      const hash = crypto
        .createHash('sha1')
        .update(source + ':' + stat.size + ':' + Math.round(stat.mtimeMs))
        .digest('hex')
        .slice(0, 16);
      const name = 'import-' + hash + ext;
      const target = path.join(videoCacheDir(), name);
      if (!fs.existsSync(target)) {
        try {
          // Same volume: instant, no second copy of the bytes.
          await fs.promises.link(source, target);
        } catch (linkError) {
          if (stat.size > 2 * 1024 * 1024 * 1024) {
            return { ok: false, error: 'copy-too-large' };
          }
          await fs.promises.copyFile(source, target);
        }
      }
      return {
        ok: true,
        name,
        url: cacheFileUrl(name),
        size: stat.size,
        linked: false
      };
    } catch (error) {
      return { ok: false, error: String((error && error.message) || error) };
    }
  });

  ipcMain.handle('xeno:cache-resolve', (event, name) => cacheFileUrl(name));

  ipcMain.handle('xeno:cache-stats', () => {
    const dir = videoCacheDir();
    let bytes = 0;
    let count = 0;
    try {
      for (const name of fs.readdirSync(dir)) {
        try {
          const info = fs.statSync(path.join(dir, name));
          if (info.isFile()) {
            bytes += info.size;
            count += 1;
          }
        } catch (error) {
          /* skip */
        }
      }
    } catch (error) {
      /* directory missing */
    }
    return { dir, count, bytes };
  });

  // Deletes every cached file that no record points at any more.
  ipcMain.handle('xeno:cache-prune', (event, keepNames) => {
    const dir = videoCacheDir();
    const keep = new Set(
      (Array.isArray(keepNames) ? keepNames : []).map((name) => String(name))
    );
    let freed = 0;
    let removed = 0;
    try {
      for (const name of fs.readdirSync(dir)) {
        if (keep.has(name)) continue;
        const file = path.join(dir, name);
        try {
          const info = fs.statSync(file);
          if (!info.isFile()) continue;
          fs.unlinkSync(file);
          freed += info.size;
          removed += 1;
        } catch (error) {
          /* in use */
        }
      }
    } catch (error) {
      /* directory missing */
    }
    return { removed, freed };
  });

  // Removing a record also removes the file it was playing from.
  ipcMain.handle('xeno:cache-delete', (event, nameOrUrl) => {
    const dir = videoCacheDir();
    const raw = String(nameOrUrl || '');
    const name = raw.includes('/') ? decodeURIComponent(raw.split('/').pop()) : raw;
    if (!name || name.includes('..') || /[\\/]/.test(name)) return false;
    const file = path.join(dir, name);
    if (path.dirname(file) !== dir) return false;
    try {
      if (fs.existsSync(file)) fs.unlinkSync(file);
      return true;
    } catch (error) {
      return false;
    }
  });

  // Jobs outlive the window that started them: the renderer can close, reopen
  // and ask for the same id to keep showing progress and offer cancel.
  const cacheJobs = new Map();

  function cacheJobSnapshot(id) {
    const job = cacheJobs.get(String(id || ''));
    if (!job) return { state: 'missing' };
    return {
      state: job.state,
      received: job.received,
      total: job.total,
      url: job.url || '',
      error: job.error || ''
    };
  }

  function rememberCacheJob(id, patch) {
    if (!id) return;
    const key = String(id);
    const job = cacheJobs.get(key) || {
      state: 'running',
      received: 0,
      total: 0,
      url: '',
      error: '',
      startedAt: Date.now()
    };
    Object.assign(job, patch);
    cacheJobs.set(key, job);
    // Finished jobs stick around for a while so a reopened page can finish the
    // bookkeeping; anything older is dropped.
    const cutoff = Date.now() - 15 * 60 * 1000;
    cacheJobs.forEach((value, key2) => {
      if (value.state !== 'running' && (value.finishedAt || 0) < cutoff) {
        cacheJobs.delete(key2);
      }
    });
  }
  ipcMain.handle('xeno:cache-video', async (event, rawUrl, requestId) => {
    let lastReport = 0;
    const report = (received, total, force) => {
      if (!requestId) return;
      const now = Date.now();
      // ~10 updates per second is plenty for a progress label.
      if (!force && now - lastReport < 100 && received !== total) return;
      lastReport = now;
      rememberCacheJob(requestId, { received, total });
      try {
        event.sender.send('xeno:cache-progress', {
          id: String(requestId),
          received,
          total
        });
      } catch (error) {
        /* the window may be gone */
      }
    };
    try {
      const target = new URL(String(rawUrl));
      if (target.protocol !== 'https:' && target.protocol !== 'http:') {
        throw new Error('只允许 HTTP(S) 视频链接');
      }
      const cacheDir = videoCacheDir();
      fs.mkdirSync(cacheDir, { recursive: true });
      const hash = crypto
        .createHash('sha1')
        .update(target.toString())
        .digest('hex');
      const existing = fs
        .readdirSync(cacheDir)
        .find((name) => name.startsWith(hash + '.'));
      if (existing) {
        const size = fs.statSync(path.join(cacheDir, existing)).size;
        report(size, size, true);
        return pathToFileURL(path.join(cacheDir, existing)).toString();
      }
      const controller = new AbortController();
      if (requestId) cacheControllers.set(String(requestId), controller);
      const timer = setTimeout(() => controller.abort(), 180000);
      let response;
      try {
        response = await fetch(target.toString(), {
          signal: controller.signal,
          headers: { 'User-Agent': 'XenoWeather/1.0 (desktop)' }
        });
      } finally {
        clearTimeout(timer);
      }
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const total = Number(response.headers.get('content-length') || 0);
      report(0, total, true);
      // Stream the body so the page can show a real percentage.
      let buffer;
      if (response.body && typeof response.body.getReader === 'function') {
        const reader = response.body.getReader();
        const chunks = [];
        let received = 0;
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          const chunk = Buffer.from(value);
          chunks.push(chunk);
          received += chunk.length;
          report(received, total);
        }
        buffer = Buffer.concat(chunks);
      } else {
        buffer = Buffer.from(await response.arrayBuffer());
        report(buffer.length, total);
      }
      if (buffer.length > 200 * 1024 * 1024) {
        throw new Error('视频文件过大（上限 200MB）');
      }
      const type = String(response.headers.get('content-type') || '');
      const extension = /webm/i.test(type)
        ? '.webm'
        : /ogg/i.test(type)
          ? '.ogv'
          : '.mp4';
      const file = path.join(cacheDir, hash + extension);
      fs.writeFileSync(file, buffer);
      report(buffer.length, buffer.length, true);
      const fileUrl = pathToFileURL(file).toString();
      rememberCacheJob(requestId, {
        state: 'done',
        url: fileUrl,
        received: buffer.length,
        total: buffer.length,
        finishedAt: Date.now()
      });
      return fileUrl;
    } catch (error) {
      rememberCacheJob(requestId, {
        state: error && error.name === 'AbortError' ? 'cancelled' : 'error',
        error: String((error && error.message) || error),
        finishedAt: Date.now()
      });
      if (error && error.name === 'AbortError' && requestId) {
        try {
          event.sender.send('xeno:cache-progress', { id: String(requestId), cancelled: true });
        } catch (sendError) {
          // window gone
        }
      }
    } finally {
      if (requestId) cacheControllers.delete(String(requestId));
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

function startAppServer() {
  return new Promise((resolve, reject) => {
    const server = http.createServer((request, response) => {
      try {
        const requestUrl = new URL(
          String(request.url || '/'),
          'http://127.0.0.1'
        );
        if (requestUrl.pathname === '/__video') {
          const videoPath = requestUrl.searchParams.get('path') || '';
          if (!videoPath || !fs.existsSync(videoPath)) {
            response.writeHead(404);
            response.end('Not found');
            return;
          }
          const stat = fs.statSync(videoPath);
          const extension = path.extname(videoPath).toLowerCase();
          response.writeHead(200, {
            'Content-Type':
              extension === '.webm'
                ? 'video/webm'
                : extension === '.ogv'
                  ? 'video/ogg'
                  : 'video/mp4',
            'Content-Length': stat.size,
            'Cache-Control': 'no-cache'
          });
          fs.createReadStream(videoPath).pipe(response);
          return;
        }
        let requestPath = decodeURIComponent(requestUrl.pathname);
        if (requestPath === '/') requestPath = '/index.html';
        const filePath = path.normalize(path.join(ROOT, requestPath));
        if (!filePath.startsWith(ROOT)) {
          response.writeHead(403);
          response.end('Forbidden');
          return;
        }
        fs.stat(filePath, (error, stat) => {
          if (error || !stat.isFile()) {
            response.writeHead(404, { 'Content-Type': 'text/plain' });
            response.end('Not found');
            return;
          }
          const extension = path.extname(filePath).toLowerCase();
          const types = {
            '.html': 'text/html; charset=utf-8',
            '.css': 'text/css; charset=utf-8',
            '.js': 'application/javascript; charset=utf-8',
            '.mjs': 'application/javascript; charset=utf-8',
            '.json': 'application/json; charset=utf-8',
            '.svg': 'image/svg+xml',
            '.png': 'image/png',
            '.jpg': 'image/jpeg',
            '.jpeg': 'image/jpeg',
            '.webp': 'image/webp',
            '.gif': 'image/gif',
            '.wasm': 'application/wasm',
            '.mp4': 'video/mp4',
            '.webm': 'video/webm'
          };
          response.writeHead(200, {
            'Content-Type': types[extension] || 'application/octet-stream',
            'Content-Length': stat.size,
            'Cache-Control': 'no-cache'
          });
          const stream = fs.createReadStream(filePath);
          stream.pipe(response);
          stream.on('error', () => response.destroy());
        });
      } catch (error) {
        response.writeHead(500);
        response.end('Server error');
      }
    });
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      appServer = server;
      appBaseUrl = `http://127.0.0.1:${server.address().port}/`;
      resolve();
    });
  });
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
  let windowShown = false;
  mainWindow.webContents.on('did-fail-load', (event, code, desc, url, isMainFrame) => {
    if (isMainFrame === false) return;
    reportStartupFailure(
      'XenoWeather 界面加载失败',
      `错误码 ${code}（${desc || '未知'}）\n${url || INDEX}`
    );
  });
  mainWindow.webContents.on('render-process-gone', (event, details) => {
    reportStartupFailure(
      'XenoWeather 渲染进程已退出',
      `原因：${(details && details.reason) || 'unknown'}（退出码 ${
        (details && details.exitCode) ?? '?'
      }）`
    );
  });
  mainWindow.webContents.on('preload-error', (event, file, error) => {
    reportStartupFailure(
      'XenoWeather 预加载脚本出错',
      `${file}\n${(error && error.stack) || error}`
    );
  });

  mainWindow.loadFile(INDEX).catch((error) => {
    reportStartupFailure('XenoWeather 无法打开界面文件', (error && error.stack) || error);
  });

  // A missing ready-to-show is exactly the "nothing happens" case: surface it
  // instead of leaving an invisible window behind.
  const showTimer = setTimeout(() => {
    if (windowShown || (mainWindow && mainWindow.isDestroyed())) return;
    reportStartupFailure(
      'XenoWeather 界面启动超时',
      '主界面在 20 秒内没有完成首次绘制，已强制显示窗口。'
    );
    if (mainWindow && !mainWindow.isDestroyed()) mainWindow.show();
  }, 20000);

  mainWindow.once('ready-to-show', () => {
    windowShown = true;
    clearTimeout(showTimer);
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
    if (appBaseUrl && url.startsWith(appBaseUrl)) return;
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

app.whenReady().then(async () => {
  const uninstallFlag = process.argv.find((arg) =>
    arg === '--uninstall' || arg.startsWith('--uninstall=')
  );
  if (uninstallFlag) {
    // --uninstall=keep / =purge skip the dialog (used by the tests and by
    // anyone who wants a scripted removal).
    const mode = uninstallFlag.split('=')[1] || '';
    if (mode === 'keep' || mode === 'purge') {
      startUninstall(mode === 'purge');
      return;
    }
    const result = await runUninstallFlow(null);
    if (!result || !result.started) app.quit();
    return;
  }
  try {
    installProviderBridge();
    installVideoCache();
    try {
      const moved = migrateLegacyCache() + migrateSiblingCaches();
      if (moved) console.log('[cache] migrated ' + moved + ' file(s) next to the app');
    } catch (error) {
      /* migration is best effort */
    }
    installWindowControls();
    createWindow();
  } catch (error) {
    reportStartupFailure('XenoWeather 启动失败', (error && error.stack) || error);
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

app.on('will-quit', () => {
  if (appServer) {
    appServer.close();
    appServer = null;
  }
});
