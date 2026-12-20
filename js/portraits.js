/* Planet portraits.

   Each location can show a real photograph: the picker sits at the top of the
   planet dossier, and the chosen image is also blended into the home scene with
   a soft edge and a background tint sampled from its own dominant colour.

   Storage: the selection map lives in localStorage, the uploaded pictures are
   downscaled to 1400 px (phone) or 2560 px (desktop) / JPEG 0.86 before being
   still fits the WebView quota. */

(function () {
  'use strict';

  const SELECT_KEY = 'xeno.portraits';
  const CUSTOM_KEY = 'xeno.portraits.custom';
  const MEDIA_DB_NAME = 'xeno-portraits-media';
  const MEDIA_DB_STORE = 'media';
  const AMB_KEY = 'xeno.ambilight';
  const SOUND_KEY = 'xeno.portrait.sound';
  const VOLUME_KEY = 'xeno.portrait.volume';
  // Stored picture size. 900 px was sharp enough on a phone but visibly soft on
  // a desktop monitor, so the cap follows the device class. Only the stored copy
  // is affected; the uploaded file itself is never modified.
  const MAX_EDGE_PHONE = 1400;
  const MAX_EDGE_DESKTOP = 2560;
  function maxEdgePx() {
    const phone =
      window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
    return phone ? MAX_EDGE_PHONE : MAX_EDGE_DESKTOP;
  }
  const MAX_CUSTOM = 6;
  // Animated pictures still go through IndexedDB on both platforms.
  const MAX_MEDIA = 80 * 1024 * 1024;
  // Desktop keeps a reference to the file on disk (xenoDesktop.getFileUrl) or
  // copies it into media-cache, so a multi-gigabyte video never has to fit in
  // IndexedDB. Android stores the blob in IndexedDB: measured 147 MB/s and a
  // 10 GB quota on a real phone, so 1 GB is ~7 s and well inside the budget.
  const MAX_MEDIA_DESKTOP = 4 * 1024 * 1024 * 1024;
  const MAX_MEDIA_MOBILE_VIDEO = 1024 * 1024 * 1024;
  // Above this the import is slow enough to need a progress message.
  const IMPORT_NOTICE_BYTES = 200 * 1024 * 1024;

  function desktopFileRefs() {
    return Boolean(
      window.xenoDesktop && typeof window.xenoDesktop.getFileUrl === 'function'
    );
  }

  function mediaLimit(kind) {
    if (kind === 'video') {
      return desktopFileRefs() ? MAX_MEDIA_DESKTOP : MAX_MEDIA_MOBILE_VIDEO;
    }
    return MAX_MEDIA;
  }

  // The IndexedDB fallback is the NORMAL path on Android and a last resort on
  // desktop, so the ceiling differs.
  // Import progress: IndexedDB gives no progress events, so show a timed notice
  // instead of letting a multi-gigabyte copy look like a hang.
  let importStatusTimer = 0;
  let importStatusStarted = 0;

  function importStatusText(bytes) {
    const seconds = Math.max(
      0,
      Math.round((Date.now() - importStatusStarted) / 1000)
    );
    const size = formatBytes(bytes);
    const base =
      t('portrait.importing', '正在导入，请稍候…') || '正在导入，请稍候…';
    return `${base} ${size} · ${seconds}s`;
  }

  function showImportStatus(bytes) {
    let el = document.getElementById('media-import-status');
    if (!el) {
      el = document.createElement('div');
      el.id = 'media-import-status';
      el.className = 'media-import-status';
      el.setAttribute('role', 'status');
      el.setAttribute('aria-live', 'polite');
      document.body.appendChild(el);
    }
    importStatusStarted = Date.now();
    el.hidden = false;
    el.textContent = importStatusText(bytes);
    window.clearInterval(importStatusTimer);
    importStatusTimer = window.setInterval(() => {
      const node = document.getElementById('media-import-status');
      if (!node || node.hidden) return;
      node.textContent = importStatusText(bytes);
    }, 400);
  }

  function hideImportStatus() {
    window.clearInterval(importStatusTimer);
    importStatusTimer = 0;
    const el = document.getElementById('media-import-status');
    if (el) el.hidden = true;
  }
  function indexedDbLimit() {
    return desktopFileRefs() ? MAX_MEDIA : MAX_MEDIA_MOBILE_VIDEO;
  }
  const AMB_DEFAULTS = {
    enabled: true,
    blur: 51,
    edge: 0.3,
    spread: 217,
    // Ported from the plugin: where the outer fade starts (%), how sharp that
    // fade is, and the debanding noise strength (%).
    fade: -50,
    curve: 100,
    noise: 0,
    brightness: 100,
    saturation: 100,
    // Video letterbox removal (plugin-style bar detection), on by default.
    debars: true,
    // Symmetric bar percentages, like the plugin's two sliders.
    barsY: 0,
    barsX: 0,
    barsManual: false,
    // Quality (plugin: quality section). fps drives the live video refresh,
    // res scales the composition / GPU canvas.
    fps: 24,
    // Picture edge feather (%) and the readability shade strength (%).
    feather: 2,
    scrim: 44,
    res: 85,
    // Per-side switches (plugin: directionTop/Right/Bottom/LeftEnabled).
    dirTop: true,
    dirRight: true,
    dirBottom: true,
    dirLeft: true,
    // Glow source. 'frame' is what the plugin does (scaled copies of the real
    // picture). Our planet photos have black space around the disc, so scaling
    // the frame puts black in the halo; the colour field is the default until
    // the picture is cropped to its content box.
    source: 'frame',
    // Render the ambilight on a single WebGL canvas instead of a DOM stack.
    gpu: true
  };

  // Values tuned on each side, shipped as the starting point. Stored settings
  // still win; these only apply before the first edit or after a reset.
  let mediaDbPromise = null;
  // The ambilight layer stack is rebuilt on demand while a slider is dragged.
  let washRebuilder = null;
  // Set while a network video is downloading, so the cancel button can stop it.
  let activeCacheCancel = null;
  // The dossier can be closed while a video downloads; the job keeps running in
  // the main process, so its progress lives here instead of in the picker DOM.
  let cacheJob = null;

  // A download keeps running after the page is closed, so the job is also
  // written to localStorage: reopening the dossier shows the same progress and
  // the same cancel button until the user cancels or it finishes.
  const PENDING_KEY = 'xeno-cache-pending-v1';
  const PENDING_TTL = 12 * 60 * 60 * 1000;
  let pendingWriteAt = 0;

  function readPendingJob() {
    try {
      const raw = window.localStorage.getItem(PENDING_KEY);
      if (!raw) return null;
      const job = JSON.parse(raw);
      if (!job || !job.url || !job.platform) return null;
      if (Date.now() - Number(job.startedAt || 0) > PENDING_TTL) return null;
      return job;
    } catch (error) {
      return null;
    }
  }

  function writePendingJob(job, force) {
    if (!job) return;
    const now = Date.now();
    // Progress ticks arrive ~4x a second; the label does not need that many writes.
    if (!force && now - pendingWriteAt < 600) return;
    pendingWriteAt = now;
    try {
      window.localStorage.setItem(PENDING_KEY, JSON.stringify(job));
    } catch (error) {
      /* storage full: the job still runs, it just cannot be resumed */
    }
  }

  function clearPendingJob(id) {
    const job = readPendingJob();
    if (id && job && job.id && job.id !== id) return;
    try {
      window.localStorage.removeItem(PENDING_KEY);
    } catch (error) {
      /* ignore */
    }
    pendingWriteAt = 0;
  }

  function pendingPercent(job) {
    if (!job) return null;
    if (job.total > 0) {
      return Math.min(99, Math.round((job.received / job.total) * 100));
    }
    return null;
  }
  // True while a slider is being dragged: the phone renders a cheaper stack.
  let tuningActive = false;
  let lastBlurWritten = -1;
  let washRebuildFrame = 0;
  const mediaUrls = new Map();
  const mediaRequests = new Map();

  const BUILTIN = [
    {
      id: 'p-sun',
      planet: 'sun',
      src: 'assets/photos/sun.jpg',
      ambilight: 'assets/photos/ambilight/sun.jpg',
      nasa: 'https://images.nasa.gov/search?q=Sun%20SDO&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '太阳 · 全日面',
      labelEn: 'Sun · Full disc',
      credit: 'NASA / SDO',
      accent: '#d3380c'
    },
    {
      id: 'p-mercury',
      planet: 'mercury',
      src: 'assets/photos/mercury.jpg',
      ambilight: 'assets/photos/ambilight/mercury.jpg',
      nasa: 'https://images.nasa.gov/search?q=Mercury%20MESSENGER&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '水星 · 全球影像',
      labelEn: 'Mercury · Globe',
      credit: 'NASA / MESSENGER',
      accent: '#797979'
    },
    {
      id: 'p-venus',
      planet: 'venus',
      src: 'assets/photos/venus.jpg',
      ambilight: 'assets/photos/ambilight/venus.jpg',
      nasa: 'https://photojournal.jpl.nasa.gov/catalog/PIA00252',
      label: '金星 · 全球影像',
      labelEn: 'Venus · Global view',
      credit: 'NASA / Magellan',
      accent: '#717171'
    },
    {
      id: 'p-earth',
      planet: 'earth',
      src: 'assets/photos/earth.jpg',
      ambilight: 'assets/photos/ambilight/earth.jpg',
      nasa: 'https://images.nasa.gov/search?q=Blue%20Marble%20Apollo%2017&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '地球 · 蓝色弹珠',
      labelEn: 'Earth · Blue Marble',
      credit: 'NASA / Apollo 17',
      accent: '#828c9d'
    },
    {
      id: 'p-moon',
      planet: 'moon',
      src: 'assets/photos/moon.jpg',
      ambilight: 'assets/photos/ambilight/moon.jpg',
      nasa: 'https://images.nasa.gov/search?q=Moon%20Clementine&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '月球 · 正面',
      labelEn: 'Moon · Nearside',
      credit: 'NASA / Clementine',
      accent: '#595959'
    },
    {
      id: 'p-mars',
      planet: 'mars',
      src: 'assets/photos/mars.jpg',
      ambilight: 'assets/photos/ambilight/mars.jpg',
      nasa: 'https://images.nasa.gov/search?q=Mars%20Viking&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '火星 · 全球影像',
      labelEn: 'Mars · Global view',
      credit: 'NASA / Viking',
      accent: '#947b62'
    },
    {
      id: 'p-jupiter',
      planet: 'jupiter',
      src: 'assets/photos/jupiter.jpg',
      ambilight: 'assets/photos/ambilight/jupiter.jpg',
      nasa: 'https://images.nasa.gov/search?q=Jupiter%20Juno&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '木星 · 大理石',
      labelEn: 'Jupiter · Marble',
      credit: 'NASA / Juno',
      accent: '#8e8070'
    },
    {
      id: 'p-saturn',
      planet: 'saturn',
      src: 'assets/photos/saturn.jpg',
      ambilight: 'assets/photos/ambilight/saturn.jpg',
      nasa: 'https://images.nasa.gov/search?q=Saturn%20Cassini&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '土星 · 北半球',
      labelEn: 'Saturn · Northern summer',
      credit: 'NASA / Cassini',
      accent: '#887c58'
    },
    {
      id: 'p-uranus',
      planet: 'uranus',
      src: 'assets/photos/uranus.jpg',
      ambilight: 'assets/photos/ambilight/uranus.jpg',
      nasa: 'https://images.nasa.gov/search?q=Uranus%20Voyager%202&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '天王星 · 旅行者 2 号',
      labelEn: 'Uranus · Voyager 2',
      credit: 'NASA / Voyager 2',
      accent: '#a8ccd0'
    },
    {
      id: 'p-neptune',
      planet: 'neptune',
      src: 'assets/photos/neptune.jpg',
      ambilight: 'assets/photos/ambilight/neptune.jpg',
      nasa: 'https://images.nasa.gov/search?q=Neptune%20Voyager%202&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '海王星 · 蓝绿大气',
      labelEn: 'Neptune · Blue-green atmosphere',
      credit: 'NASA / Voyager 2',
      accent: '#3d5887'
    },
    {
      id: 'p-pluto',
      planet: 'pluto',
      src: 'assets/photos/pluto.jpg',
      ambilight: 'assets/photos/ambilight/pluto.jpg',
      nasa: 'https://images.nasa.gov/search?q=Pluto%20New%20Horizons&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '冥王星 · 色彩变化',
      labelEn: 'Pluto · Rich colour',
      credit: 'NASA / New Horizons',
      accent: '#98908b'
    },
    {
      id: 'p-titan',
      planet: 'titan',
      src: 'assets/photos/titan.jpg',
      ambilight: 'assets/photos/ambilight/titan.jpg',
      nasa: 'https://images.nasa.gov/search?q=Titan%20Cassini&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '土卫六 · 自然色',
      labelEn: 'Titan · Natural colour',
      credit: 'NASA / Cassini',
      accent: '#b08f3c'
    },
    {
      id: 'p-europa',
      planet: 'europa',
      src: 'assets/photos/europa.jpg',
      ambilight: 'assets/photos/ambilight/europa.jpg',
      nasa: 'https://images.nasa.gov/search?q=Europa%20Galileo&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '木卫二 · 冰面',
      labelEn: 'Europa · Icy surface',
      credit: 'NASA / Galileo',
      accent: '#8c8783'
    },
    {
      id: 'p-io',
      planet: 'io',
      src: 'assets/photos/io.jpg',
      ambilight: 'assets/photos/ambilight/io.jpg',
      nasa: 'https://images.nasa.gov/search?q=Io%20Galileo&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '木卫一 · 真实色彩',
      labelEn: 'Io · True colour',
      credit: 'NASA / Galileo',
      accent: '#beb15c'
    },
    {
      id: 'p-enceladus',
      planet: 'enceladus',
      src: 'assets/photos/enceladus.jpg',
      ambilight: 'assets/photos/ambilight/enceladus.jpg',
      nasa: 'https://images.nasa.gov/search?q=Enceladus%20Cassini&media=image&page=1&yearStart=1900&yearEnd=2030',
      label: '土卫二 · 接近飞掠',
      labelEn: 'Enceladus · Close flyby',
      credit: 'NASA / Cassini',
      accent: '#a4a4a4'
    }
  ];;

  const listeners = [];
  const ambilightCache = new Map();
  let customCache = null;
  let stage = null;
  let stageToken = 0;

  function isEnglish() {
    return window.XenoI18n && window.XenoI18n.get() === 'en';
  }

  // Slider readout: fps is a rate, everything else is a percentage. Shared by
  // the first render and the input handler.
  function ambOutputText(key, value) {
    return key === 'fps' ? `${value} fps` : `${value}%`;
  }

  // Third form: t(key, vars) or t(key, fallback, vars). Placeholders such as
  // {size} used to be left literal because the vars object was treated as the
  // fallback string.
  function t(key, fallback, vars) {
    const values =
      vars || (fallback && typeof fallback === 'object' ? fallback : null);
    const text = typeof fallback === 'string' ? fallback : '';
    if (window.XenoI18n && window.XenoI18n.t) {
      const value = window.XenoI18n.t(key, values || undefined);
      if (value && value !== key) return value;
    }
    return text;
  }

  /* ---------- storage ---------- */

  function readJson(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  /* ---------- large media store (videos / animated images) ---------- */

  function mediaDb() {
    if (mediaDbPromise) return mediaDbPromise;
    mediaDbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const request = window.indexedDB.open(MEDIA_DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(MEDIA_DB_STORE)) {
          request.result.createObjectStore(MEDIA_DB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB error'));
    });
    return mediaDbPromise;
  }

  function putMediaBlob(key, blob) {
    return mediaDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const tx = db.transaction(MEDIA_DB_STORE, 'readwrite');
          tx.objectStore(MEDIA_DB_STORE).put(blob, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () =>
            reject(tx.error || new Error('IndexedDB write error'));
        })
    );
  }

  function getMediaBlob(key) {
    return mediaDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const request = db
            .transaction(MEDIA_DB_STORE, 'readonly')
            .objectStore(MEDIA_DB_STORE)
            .get(key);
          request.onsuccess = () => resolve(request.result || null);
          request.onerror = () =>
            reject(request.error || new Error('IndexedDB read error'));
        })
    );
  }

  function deleteMediaBlob(key) {
    return mediaDb()
      .then(
        (db) =>
          new Promise((resolve) => {
            const tx = db.transaction(MEDIA_DB_STORE, 'readwrite');
            tx.objectStore(MEDIA_DB_STORE).delete(key);
            tx.oncomplete = () => resolve(true);
            tx.onerror = () => resolve(false);
          })
      )
      .catch(() => false);
  }

  function sameOriginVideoUrl(src) {
    // Desktop keeps the file path (Electron can play file: video); only the
    // Android proxy needs a same-origin URL.
    return src;
  }

  async function androidCacheVideo(url, report, state) {
    const bridge = window.xenoAndroid;
    if (!bridge) return '';
    const notify =
      typeof report === 'function' ? report : function () {};
    // Preferred path: the native side keeps a job id, so the page can poll the
    // counters and show a real percentage while the file downloads.
    if (typeof bridge.startVideoCache === 'function') {
      try {
        const started = JSON.parse(String(bridge.startVideoCache(url) || '{}'));
        if (!started || !started.ok || !started.id) return '';
        if (state && typeof state.onStart === 'function') state.onStart(started.id);
        if (!state || !state.cancel) {
          if (state) state.cancel = () => {};
        }
        if (state) {
          state.cancel = () => {
            try {
              if (typeof bridge.cancelVideoCache === 'function') {
                bridge.cancelVideoCache(started.id);
              }
            } catch (error) {
              /* the job may already be gone */
            }
          };
        }
        for (;;) {
          await new Promise((resolve) => window.setTimeout(resolve, 250));
          if (state && state.cancelled) {
            if (state.cancel) state.cancel();
            return '';
          }
          const status = JSON.parse(
            String(bridge.videoCacheProgress(started.id) || '{}')
          );
          if (status.state === 'done' && status.name) {
            notify({ received: status.received, total: status.total, percent: 100 });
            return new URL(
              `__video-cache/${status.name}`,
              window.location.href
            ).href;
          }
          if (
            status.state === 'error' ||
            status.state === 'missing' ||
            status.state === 'cancelled'
          ) {
            return '';
          }
          notify({
            received: status.received || 0,
            total: status.total || 0,
            percent:
              status.total > 0
                ? Math.min(99, Math.round((status.received / status.total) * 100))
                : null
          });
        }
      } catch (error) {
        return '';
      }
    }
    if (typeof bridge.cacheVideo !== 'function') return '';
    try {
      const raw = await Promise.resolve(bridge.cacheVideo(url, 120000));
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.ok || !parsed.name) return '';
      return new URL(
        `__video-cache/${parsed.name}`,
        window.location.href
      ).href;
    } catch (error) {
      return '';
    }
  }
  function androidProxyVideoUrl(src) {
    if (!window.xenoAndroid || !/^https?:/i.test(src)) return src;
    try {
      return new URL(
        `__video?url=${encodeURIComponent(src)}`,
        window.location.href
      ).href;
    } catch (error) {
      return src;
    }
  }

  // Electron's file:// renderer rejects blob: as a *video* source ("URL safety
  // check"), so videos there keep data URLs. Images are fine with blob: on both
  // platforms, and a blob avoids a huge base64 string plus a re-decode.
  function useObjectUrl(record) {
    const isDesktop =
      window.xenoDesktop && typeof window.xenoDesktop.getFileUrl === 'function';
    if (!isDesktop) return true;
    return !record || record.type !== 'video';
  }

  function blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('read failed'));
      reader.readAsDataURL(blob);
    });
  }

  function mediaUrlFor(record) {
    if (!record || !record.mediaKey) return record ? record.src : '';
    const key = record.mediaKey;
    if (mediaUrls.has(key)) return mediaUrls.get(key);
    if (!mediaRequests.has(key)) {
      mediaRequests.set(
        key,
        getMediaBlob(key)
          .then(async (blob) => {
            if (!blob) return null;
            const url = useObjectUrl(record)
              ? URL.createObjectURL(blob)
              : await blobToDataUrl(blob);
            mediaUrls.set(key, url);
            emit();
            const holder = document.querySelector('.portrait-picker');
            if (holder && holder.getAttribute('data-location')) {
              renderPicker(holder, holder.getAttribute('data-location'));
            }
            return url;
          })
          .catch(() => null)
          .finally(() => mediaRequests.delete(key))
      );
    }
    return '';
  }

  /* ---------- ambilight settings (plugin's collapsed panel) ---------- */

  function soundEnabled() {
    // Ships muted: a fresh install must never surprise anyone with sound.
    return readJson(SOUND_KEY, false) === true;
  }

  // Android routes media through the system stream, so the shipped default is
  // a moderate 50% instead of a full-blast 100%.
  function defaultVolumePercent() {
    return window.xenoAndroid ? 50 : 100;
  }

  // Android plays through the media stream, so the slider should start from the
  // phone's current music volume instead of a number that means nothing there.
  function syncVolumeFromSystem() {
    if (!window.xenoAndroid || typeof window.xenoAndroid.getMediaVolume !== 'function') {
      return false;
    }
    try {
      const value = Number(window.xenoAndroid.getMediaVolume());
      if (!Number.isFinite(value)) return false;
      writeJson(VOLUME_KEY, Math.max(0, Math.min(100, Math.round(value))));
      return true;
    } catch (error) {
      return false;
    }
  }

  function soundVolume() {
    const value = Number(readJson(VOLUME_KEY, defaultVolumePercent()));
    if (!Number.isFinite(value)) return defaultVolumePercent() / 100;
    return Math.min(1, Math.max(0, value / 100));
  }

  function setSoundVolume(percent) {
    const value = Math.min(100, Math.max(0, Number(percent) || 0));
    writeJson(VOLUME_KEY, Math.round(value));
    const node = ensureStage();
    if (node && node.video) node.video.volume = value / 100;
    // Android ignores the element volume: playback uses the media stream, so
    // the slider has to move the system volume as well.
    if (window.xenoAndroid && typeof window.xenoAndroid.setMediaVolume === 'function') {
      try {
        window.xenoAndroid.setMediaVolume(Math.round(value));
      } catch (error) {
        /* the bridge can be busy */
      }
    }
  }

  function setSoundEnabled(on) {
    writeJson(SOUND_KEY, Boolean(on));
    const node = ensureStage();
    if (node && node.video) {
      node.video.muted = !on;
      if (on) node.video.volume = soundVolume();
      if (on) setSoundVolume(Math.round(soundVolume() * 100));
    }
  }

  function soundToggleHtml(language) {
    syncVolumeFromSystem();
    const percent = Math.round(soundVolume() * 100);
    return (
      `<label class="portrait-sound">` +
      `<span>${language ? 'Video sound' : '视频声音'}</span>` +
      `<input type="checkbox" data-sound${soundEnabled() ? ' checked' : ''}>` +
      `<i></i></label>` +
      `<label class="portrait-volume">` +
      `<input type="range" data-sound-volume min="0" max="100" step="1" value="${percent}">` +
      `<output data-sound-output>${percent}%</output>` +
      `</label>`
    );
  }

  function autoSwitchHtml() {
    const seconds =
      window.XenoViewing && typeof window.XenoViewing.rotateSeconds === 'function'
        ? window.XenoViewing.rotateSeconds()
        : 60;
    const on = seconds > 0;
    const current = on ? seconds : 60;
    const presets = [15, 30, 60, 120]
      .map(
        (value) =>
          `<button type="button" class="auto-chip${on && value === current ? ' is-active' : ''}" data-auto-preset="${value}"${on ? '' : ' disabled'}>${t(
            'viewing.autoPreset',
            '{n} 秒',
            { n: value }
          )}</button>`
      )
      .join('');
    return (
      `<div class="auto-switch" data-auto-switch-block>` +
      `<label class="mini-switch">` +
      `<span class="mini-switch__copy"><strong>${t('viewing.autoTitle', '自动切换')}</strong>` +
      `<small>${t('viewing.autoHint', '观赏模式下自动切到下一个观测站')}</small></span>` +
      `<input type="checkbox" class="switch-input" data-auto-switch${on ? ' checked' : ''}>` +
      `<span class="switch-track" aria-hidden="true"><i></i></span></label>` +
      `<div class="auto-switch__row">` +
      `<label class="auto-switch__field">` +
      `<span class="auto-switch__label">${t('viewing.autoInterval', '自动切换时间')}</span>` +
      `<span class="auto-switch__value"><input type="number" data-auto-seconds min="5" max="600" step="5" inputmode="numeric" value="${current}"${on ? '' : ' disabled'}>` +
      `<em>${t('viewing.autoSeconds', '秒')}</em></span></label>` +
      `<div class="auto-switch__presets">${presets}</div>` +
      `</div></div>`
    );
  }

  // Stored values come from sliders and from older builds, so they can arrive
  // out of range (a legacy profile had spread 159 / fade -50, which built a
  // 32-layer DOM stack and made every station switch look frozen on a phone).
  // Clamp on read: every consumer then works from a sane budget.
  function ambSettings() {
    const stored = readJson(AMB_KEY, {});
    const merged = Object.assign(
      {},
      AMB_DEFAULTS,
      stored && typeof stored === 'object' ? stored : {}
    );
    const clamp = (value, min, max, fallback) => {
      const number = Number(value);
      if (!Number.isFinite(number)) return fallback;
      return Math.min(max, Math.max(min, number));
    };
    // Ranges mirror the plugin's sliders (settings-config.js): spread 0-400,
    // spreadFadeStart -50..100, spreadFadeCurve 1..100, edge in percent.
    merged.blur = clamp(merged.blur, 0, 100, AMB_DEFAULTS.blur);
    // The sliders run 0.3..60, so the clamp has to match: clamping to 1..40 left
    // the bottom of the range dead and silently capped the top.
    merged.edge = clamp(merged.edge, 0.3, 60, AMB_DEFAULTS.edge);
    merged.spread = clamp(merged.spread, 0, 400, AMB_DEFAULTS.spread);
    merged.fade = clamp(merged.fade, -50, 100, AMB_DEFAULTS.fade);
    merged.curve = clamp(merged.curve, 1, 100, AMB_DEFAULTS.curve);
    merged.brightness = clamp(merged.brightness, 20, 160, AMB_DEFAULTS.brightness);
    merged.saturation = clamp(merged.saturation, 0, 200, AMB_DEFAULTS.saturation);
    merged.fps = clamp(merged.fps, 4, 60, AMB_DEFAULTS.fps);
    merged.res = clamp(merged.res, 50, 150, AMB_DEFAULTS.res);
    merged.feather = clamp(merged.feather, 0, 20, AMB_DEFAULTS.feather);
    merged.scrim = clamp(merged.scrim, 0, 150, AMB_DEFAULTS.scrim);
    merged.source = merged.source === 'field' ? 'field' : 'frame';
    return merged;
  }

  // When a portrait plus a visible ambilight cover the scene, the sun/orb/
  // clouds/bands underneath are invisible but still blurred and animated every
  // frame. Flag that state so CSS can take them out of the compositor.
  function updateCover(hasPortrait) {
    const settings = ambSettings();
    const covers = Boolean(hasPortrait) && settings.enabled !== false;
    document.body.classList.toggle('amb-covers', covers);
    document.dispatchEvent(
      new CustomEvent('xeno:cover-changed', { detail: { covered: covers } })
    );
  }

  function writeAmbSettings(next) {
    writeJson(AMB_KEY, Object.assign({}, AMB_DEFAULTS, next));
  }

  function applyAmbilightVars(root, options) {
    if (!root) return;
    const fast = Boolean(options && options.fast);
    const settings = ambSettings();
    let blur = Math.round(Number(settings.blur) * 1.6);
    // While dragging, quantise so the full-screen blur is re-rasterised a few
    // times per gesture instead of on every frame (mobile GPU killer).
    if (fast) blur = Math.round(blur / 8) * 8;
    // A video's backdrop comes from a small still that is already smooth, so the
    // top of the range used to be clipped here. Keep a generous ceiling instead
    // of 12 px so the slider still does something on video.
    const shouldWriteBlur = !fast || blur !== lastBlurWritten;
    lastBlurWritten = blur;
    const spread = Math.max(0, Number(settings.spread));
    if (shouldWriteBlur) {
      root.style.setProperty('--amb-blur', `${Math.max(0, blur)}px`);
    }
    root.style.setProperty('--photo-feather', `${Math.max(0, Number(settings.feather))}%`);
    root.style.setProperty('--scrim-gain', String(Math.max(0, Number(settings.scrim)) / 100));
    root.style.setProperty(
      '--amb-saturation',
      String(Math.max(0, Number(settings.saturation)) / 100)
    );
    root.style.setProperty(
      '--amb-brightness',
      String(Math.max(0, Number(settings.brightness)) / 100)
    );
    // The layer stack owns the scaling now (same maths as the plugin), so the
    // wrapper stays neutral: no extra scale, no extra inset.
    root.style.setProperty('--amb-scale', '1');
    root.style.setProperty('--amb-inset', '0%');
    // The blurred full-page copy is the colour extension: no spread, no
    // extension. This is what makes "spread 0" actually mean "nothing there".
    // Coverage and spread are different things: the page is always fully
    // covered by the colour extension, spread only decides how far the light
    // reaches before it finishes fading.
    root.style.setProperty('--amb-wash-opacity', '1');
    root.style.setProperty(
      '--amb-noise',
      String((Math.max(0, Math.min(100, Number(settings.noise) || 0)) / 100) * 0.14)
    );
    root.classList.toggle('ambilight-off', settings.enabled === false);
  }

  // Tuning state lives at module scope: a release that happens outside the
  // viewport must still be able to end it (a stuck .is-tuning made the dossier
  // look empty on the phone).
  function applyTuning(on, control) {
    const dialog = document.getElementById('science-dialog');
    tuningActive = Boolean(on);
    // The enable checkbox lives in the <summary>. Hiding the summary through the
    // dialog class alone missed whenever the dialog was not the element holding
    // the panel (and some WebViews keep a summary painted over display:none), so
    // the body also carries the state and the element itself is hidden directly.
    document.body.classList.toggle('is-tuning', Boolean(on));
    const summaries = document.querySelectorAll('.ambilight-settings summary');
    summaries.forEach((summary) => {
      summary.style.display = on ? 'none' : '';
    });
    if (dialog) {
      dialog
        .querySelectorAll('.ambilight-settings__row.is-active')
        .forEach((row) => row.classList.remove('is-active'));
      if (on && control) {
        const row = control.closest('.ambilight-settings__row');
        if (row) row.classList.add('is-active');
      }
      dialog.classList.toggle('is-tuning', Boolean(on));
    }
    const node = ensureStage();
    if (node) applyAmbilightVars(node.root, { fast: tuningActive });
    // Leaving tuning restores the full layer stack that the drag trimmed.
    if (!on && washRebuilder) washRebuilder();
  }
  function selections() {
    const map = readJson(SELECT_KEY, {});
    return map && typeof map === 'object' ? map : {};
  }

  function customs() {
    if (!customCache) {
      const list = readJson(CUSTOM_KEY, []);
      customCache = Array.isArray(list) ? list : [];
      let migrated = false;
      customCache = customCache.map((item, index) => {
        const label = String(item.label || '');
        // Anything that is not the generic slot name came from an older build
        // that used the file name as a caption.
        if (!/^(自选影像|Custom) \d+$/.test(label)) {
          migrated = true;
          return Object.assign({}, item, {
            label: `自选影像 ${index + 1}`,
            labelEn: `Custom ${index + 1}`
          });
        }
        return item;
      });
      if (migrated) writeJson(CUSTOM_KEY, customCache);
    }
    return customCache;
  }

  function customsFor(locationId) {
    if (!locationId) return customs();
    return customs().filter((item) => item.planet === locationId);
  }

  function persistCustoms(next) {
    if (!writeJson(CUSTOM_KEY, next)) return false;
    customCache = next;
    return true;
  }

  function builtinById(id) {
    return BUILTIN.find((item) => item.id === id) || null;
  }

  function customById(id) {
    return customs().find((item) => item.id === id) || null;
  }

  // Bundled example pictures (js/presets.js). They live in the app package, so
  // "delete" records the id in a hidden list instead of removing a file; the
  // picker offers a restore entry while that list is not empty.
  const PRESET_KEY = 'xeno.portrait.hidden';

  function allPresets() {
    return Array.isArray(window.XenoPresets) ? window.XenoPresets : [];
  }

  function presets() {
    const hidden = readJson(PRESET_KEY, []);
    const skip = new Set(Array.isArray(hidden) ? hidden : []);
    return allPresets().filter((item) => !skip.has(item.id));
  }

  function presetById(id) {
    return allPresets().find((item) => item.id === id) || null;
  }

  function hiddenPresetCount() {
    const hidden = readJson(PRESET_KEY, []);
    return Array.isArray(hidden) ? hidden.length : 0;
  }

  function hidePreset(id) {
    const hidden = readJson(PRESET_KEY, []);
    const list = Array.isArray(hidden) ? hidden : [];
    if (!list.includes(id)) list.push(id);
    writeJson(PRESET_KEY, list);
  }

  function restorePresets() {
    writeJson(PRESET_KEY, []);
  }

  function resolve(locationId) {
    if (!locationId) return null;
    const map = selections();
    const id = map[locationId];
    if (!id) return null;
    const builtin = builtinById(id);
    if (builtin) {
      // The baked glow is an opaque colour field (not the picture and not the
      // final composed halo): it is settings-independent and lets file:// pages
      // skip canvas pixel readback, which they cannot do safely.
      return Object.assign(
        { custom: false, glow: `assets/photos/glow/${builtin.planet}.jpg` },
        builtin
      );
    }
    const custom = customById(id);
    if (custom) {
      const src = custom.mediaKey ? mediaUrlFor(custom) : custom.src;
      if (!src) return null;
      return {
        id: custom.id,
        src,
        type: custom.type === 'video' ? 'video' : 'image',
        animated: Boolean(custom.animated),
        mediaKey: custom.mediaKey || '',
        label: custom.label,
        labelEn: custom.labelEn || custom.label,
        accent: custom.accent || '#7d8590',
        credit: custom.credit || '',
        transparent: Boolean(custom.transparent),
        custom: true
      };
    }
    const preset = presetById(id);
    if (preset) {
      return {
        id: preset.id,
        src: preset.src,
        type: 'image',
        label: preset.label,
        labelEn: preset.labelEn || preset.label,
        accent: preset.accent || '#7d8590',
        credit: preset.credit || '',
        preset: true
      };
    }
    return null;
  }

  function selectionFor(locationId) {
    const map = selections();
    return map[locationId] || '';
  }

  function select(locationId, portraitId) {
    if (!locationId) return;
    const map = selections();
    if (portraitId) map[locationId] = portraitId;
    else delete map[locationId];
    writeJson(SELECT_KEY, map);
    emit();
  }

  // Lightweight telemetry for the in-app/perf checks: preview -> exact compose.
  // It has no visual effect and is useful on a phone where DevTools is awkward.
  function markWashStage(stage, portraitId) {
    try {
      document.dispatchEvent(
        new CustomEvent('xeno:wash-stage', {
          detail: { stage: String(stage || ''), id: String(portraitId || '') }
        })
      );
    } catch (error) {
      /* CustomEvent can be unavailable in very old shells */
    }
  }

  function emit() {
    listeners.forEach((fn) => {
      try {
        fn();
      } catch (error) {
        /* a broken listener must not stall the rest */
      }
    });
  }

  function subscribe(fn) {
    if (typeof fn === 'function') listeners.push(fn);
  }

  /* ---------- importing pictures ---------- */

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error || new Error('read failed'));
      reader.readAsDataURL(file);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('decode failed'));
      image.src = src;
    });
  }

  // Encode straight to a Blob: a blob lives in IndexedDB and is played/shown
  // through an object URL, so no base64 copy ever lands in localStorage.
  function canvasToBlob(canvas, type, quality) {
    return new Promise((resolve) => {
      if (typeof canvas.toBlob !== 'function') {
        resolve(new Blob([]));
        return;
      }
      canvas.toBlob((blob) => resolve(blob || new Blob([])), type, quality);
    });
  }

  // Letterboxed pictures often arrive with solid black bars. Detect them by
  // scanning inward from each edge: a bar is a nearly uniform, near-black line
  // (no stars, no texture). Returns the content rectangle, or null.
  function contentRect(context, width, height) {
    let data;
    try {
      data = context.getImageData(0, 0, width, height).data;
    } catch (error) {
      return null;
    }

    function lineIsBlank(start, step, count) {
      const stride = Math.max(1, Math.floor(count / 180));
      let dark = 0;
      let total = 0;
      let sum = 0;
      let sumSquares = 0;
      let spreadSum = 0;
      for (let i = 0; i < count; i += stride) {
        const offset = (start + i * step) * 4;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        const luminance = Math.max(r, g, b);
        sum += luminance;
        sumSquares += luminance * luminance;
        // Compare the channels separately: a dark but coloured strip (a deep
        // blue night sky, for example) must not be mistaken for black bars.
        spreadSum += luminance - Math.min(r, g, b);
        total += 1;
        if (luminance <= 22) dark += 1;
      }
      if (!total) return false;
      const mean = sum / total;
      const variance = sumSquares / total - mean * mean;
      const spread = spreadSum / total;
      // 98.5% near-black, a very dark average, almost no texture and no colour
      // cast. A real night sky fails this because it has stars, noise or hue.
      return dark / total >= 0.985 && mean <= 12 && variance <= 12 && spread <= 6;
    }

    const maxY = Math.floor(height * 0.35);
    const maxX = Math.floor(width * 0.35);
    let top = 0;
    let bottom = height - 1;
    let left = 0;
    let right = width - 1;

    while (top < maxY && lineIsBlank(top * width, 1, width)) top += 1;
    while (bottom > height - 1 - maxY && lineIsBlank(bottom * width, 1, width)) {
      bottom -= 1;
    }
    while (left < maxX && lineIsBlank(left, width, height)) left += 1;
    while (right > width - 1 - maxX && lineIsBlank(right, width, height)) {
      right -= 1;
    }

    if (top === 0 && left === 0 && bottom === height - 1 && right === width - 1) {
      return null;
    }
    // Never crop away most of the picture: bad detection is worse than a bar.
    if (right - left < width * 0.2 || bottom - top < height * 0.2) return null;
    return { x: left, y: top, width: right - left + 1, height: bottom - top + 1 };
  }

  // Average the picture's outer band. This is the fallback tint and the seed
  // for the ambilight; the black bars have already been cropped away above, so
  // the glow is not diluted by letterbox black.
  function edgeColour(context, width, height) {
    let data;
    try {
      data = context.getImageData(0, 0, width, height).data;
    } catch (error) {
      return '#7d8590';
    }

    const band = Math.max(2, Math.round(Math.min(width, height) * 0.06));
    const step = Math.max(1, Math.round(Math.min(width, height) / 260));
    let red = 0;
    let green = 0;
    let blue = 0;
    let count = 0;

    for (let y = 0; y < height; y += step) {
      for (let x = 0; x < width; x += step) {
        if (x >= band && x < width - band && y >= band && y < height - band) {
          continue;
        }
        const offset = (y * width + x) * 4;
        red += data[offset];
        green += data[offset + 1];
        blue += data[offset + 2];
        count += 1;
      }
    }

    if (!count) return '#7d8590';
    return `#${[red, green, blue]
      .map((value) => Math.round(value / count))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')}`;
  }

  // Ambilight backdrop, after youtube-ambilight: clamp every background pixel
  // to the nearest point of the picture, so the picture's own edges are
  // stretched outward instead of duplicating its centre. Black edges therefore
  // produce a black page; coloured edges produce a matching colour bleed.
  function ambilightSource(portrait, viewWidth, viewHeight) {
    const bucketWidth = Math.max(1, Math.round(viewWidth / 80));
    const bucketHeight = Math.max(1, Math.round(viewHeight / 80));
    const key = `${portrait.id}:${bucketWidth}x${bucketHeight}`;
    if (ambilightCache.has(key)) return Promise.resolve(ambilightCache.get(key));

    return loadImage(portrait.src)
      .then((image) => {
        const imageWidth = image.naturalWidth || image.width;
        const imageHeight = image.naturalHeight || image.height;
        if (!imageWidth || !imageHeight || !viewWidth || !viewHeight) return null;

        const sampleScale = Math.min(
          1,
          160 / Math.max(imageWidth, imageHeight)
        );
        const sampleWidth = Math.max(1, Math.round(imageWidth * sampleScale));
        const sampleHeight = Math.max(1, Math.round(imageHeight * sampleScale));
        const sample = document.createElement('canvas');
        sample.width = sampleWidth;
        sample.height = sampleHeight;
        const sampleContext = sample.getContext('2d');
        sampleContext.drawImage(image, 0, 0, sampleWidth, sampleHeight);
        let sampleData;
        try {
          sampleData = sampleContext.getImageData(
            0,
            0,
            sampleWidth,
            sampleHeight
          ).data;
        } catch (error) {
          return null;
        }

        const outWidth = 160;
        const outHeight = Math.max(
          24,
          Math.round((outWidth * viewHeight) / viewWidth)
        );
        const out = document.createElement('canvas');
        out.width = outWidth;
        out.height = outHeight;
        const outContext = out.getContext('2d');
        const outFrame = outContext.createImageData(outWidth, outHeight);
        const outData = outFrame.data;

        // The picture is displayed with "contain": this is its viewport box.
        const containScale = Math.min(
          viewWidth / imageWidth,
          viewHeight / imageHeight
        );
        const boxWidth = imageWidth * containScale;
        const boxHeight = imageHeight * containScale;
        const boxLeft = (viewWidth - boxWidth) / 2;
        const boxTop = (viewHeight - boxHeight) / 2;

        for (let y = 0; y < outHeight; y += 1) {
          const viewY = ((y + 0.5) / outHeight) * viewHeight;
          const clampedY = Math.min(
            Math.max(viewY, boxTop),
            boxTop + boxHeight
          );
          const sourceY = Math.min(
            sampleHeight - 1,
            Math.max(
              0,
              Math.floor(((clampedY - boxTop) / boxHeight) * sampleHeight)
            )
          );
          for (let x = 0; x < outWidth; x += 1) {
            const viewX = ((x + 0.5) / outWidth) * viewWidth;
            const clampedX = Math.min(
              Math.max(viewX, boxLeft),
              boxLeft + boxWidth
            );
            const sourceX = Math.min(
              sampleWidth - 1,
              Math.max(
                0,
                Math.floor(((clampedX - boxLeft) / boxWidth) * sampleWidth)
              )
            );
            const sourceOffset = (sourceY * sampleWidth + sourceX) * 4;
            const targetOffset = (y * outWidth + x) * 4;
            outData[targetOffset] = sampleData[sourceOffset];
            outData[targetOffset + 1] = sampleData[sourceOffset + 1];
            outData[targetOffset + 2] = sampleData[sourceOffset + 2];
            outData[targetOffset + 3] = 255;
          }
        }

        outContext.putImageData(outFrame, 0, 0);
        const url = out.toDataURL('image/jpeg', 0.82);
        ambilightCache.set(key, url);
        if (ambilightCache.size > 32) {
          ambilightCache.delete(ambilightCache.keys().next().value);
        }
        return url;
      })
      .catch(() => null);
  }

  function imageHasAlpha(data) {
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] < 250) return true;
    }
    return false;
  }

  function visibleAccent(data) {
    let red = 0;
    let green = 0;
    let blue = 0;
    let brightCount = 0;
    let allRed = 0;
    let allGreen = 0;
    let allBlue = 0;
    let visibleCount = 0;
    for (let i = 0; i < data.length; i += 4 * 4) {
      if (data[i + 3] < 128) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      allRed += r;
      allGreen += g;
      allBlue += b;
      visibleCount += 1;
      if (Math.max(r, g, b) < 46) continue;
      red += r;
      green += g;
      blue += b;
      brightCount += 1;
    }
    const values = brightCount
      ? [red, green, blue, brightCount]
      : [allRed, allGreen, allBlue, visibleCount];
    if (!values[3]) return '#7d8590';
    return `#${values
      .slice(0, 3)
      .map((value) => Math.round(value / values[3]))
      .map((value) => value.toString(16).padStart(2, '0'))
      .join('')}`;
  }

  function prepare(file) {
    return readFile(file)
      .then(loadImage)
      .then((image) => {
        const scale = Math.min(
          1,
          maxEdgePx() / Math.max(image.width, image.height)
        );
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, width, height);

        let frame = null;
        try {
          frame = context.getImageData(0, 0, width, height);
        } catch (error) {
          frame = null;
        }

        // PNG/WebP uploads may carry a real alpha channel. Keep it: the page
        // colour fills the transparent parts, and the image blends into it.
        if (frame && imageHasAlpha(frame.data)) {
          return canvasToBlob(canvas, 'image/webp', 0.88).then((blob) => ({
            blob,
            accent: visibleAccent(frame.data),
            cropped: false,
            transparent: true
          }));
        }

        // Opaque pictures: crop solid black bars so the page never shows them;
        // the uncovered area is filled with the sampled colour instead.
        const crop = contentRect(context, width, height);
        let content = canvas;
        let contentWidth = width;
        let contentHeight = height;
        if (crop) {
          content = document.createElement('canvas');
          content.width = crop.width;
          content.height = crop.height;
          const croppedContext = content.getContext('2d');
          croppedContext.drawImage(
            canvas,
            crop.x,
            crop.y,
            crop.width,
            crop.height,
            0,
            0,
            crop.width,
            crop.height
          );
          contentWidth = crop.width;
          contentHeight = crop.height;
        }

        const accent = edgeColour(content.getContext('2d'), contentWidth, contentHeight);

        return canvasToBlob(content, 'image/jpeg', 0.86).then((blob) => ({
          blob,
          accent,
          cropped: Boolean(crop),
          transparent: false
        }));
      });
  }

  async function storeMediaCustom(file, locationId, kind, animated) {
    const index = customsFor(locationId).length + 1;
    const id = `c-${Date.now().toString(36)}`;
    const mediaKey = `m-${Date.now().toString(36)}`;
    try {
      // Desktop: copy (or hard-link) the video into media-cache so the record
      // survives moving or deleting the original file, and so a portable folder
      // carries its videos. Falls through to the path reference if the bridge
      // cannot do it.
      if (
        kind === 'video' &&
        window.xenoDesktop &&
        typeof window.xenoDesktop.importVideo === 'function' &&
        file.size > 20 * 1024 * 1024
      ) {
        const importing = file.size > IMPORT_NOTICE_BYTES;
        if (importing) showImportStatus(file.size);
        let imported = null;
        try {
          imported = await window.xenoDesktop.importVideo(file);
        } finally {
          if (importing) hideImportStatus();
        }
        if (imported && imported.ok && imported.url) {
          const record = {
            id,
            mediaKey: '',
            src: imported.url,
            type: 'video',
            animated: false,
            accent: '#7d8590',
            label: `自选视频 ${index}`,
            labelEn: `Custom video ${index}`,
            planet: locationId || '',
            fileName: file.name.slice(0, 60),
            credit: '',
            createdAt: Date.now()
          };
          if (!persistCustoms(customs().concat(record))) {
            throw new Error(
              t('portrait.storageFull', '本地存储已满，请删除旧的图片')
            );
          }
          if (locationId) select(locationId, record.id);
          emit();
          return record;
        }
      }
      // Desktop file:// renderer cannot play File/Blob videos, but it can play
      // the real file path. Android has no such path, so it keeps the blob.
      if (
        kind === 'video' &&
        window.xenoDesktop &&
        typeof window.xenoDesktop.getFileUrl === 'function'
      ) {
        const src = sameOriginVideoUrl(window.xenoDesktop.getFileUrl(file));
        if (src) {
          const record = {
            id,
            mediaKey: '',
            src,
            type: 'video',
            animated: false,
            accent: '#7d8590',
            label: `自选视频 ${index}`,
            labelEn: `Custom video ${index}`,
            planet: locationId || '',
            fileName: file.name.slice(0, 60),
            credit: '',
            createdAt: Date.now()
          };
          if (!persistCustoms(customs().concat(record))) {
            throw new Error(
              t('portrait.storageFull', '本地存储已满，请删除旧的图片')
            );
          }
          if (locationId) select(locationId, record.id);
          emit();
          return record;
        }
      }
      // Reaching here means the file is copied into IndexedDB.
      if (file.size > indexedDbLimit()) {
        throw new Error(
          desktopFileRefs()
            ? t('portrait.videoTooLarge', '视频/动态图太大（上限 80MB）')
            : t('portrait.videoTooLarge1G', '视频太大（上限 1GB）')
        );
      }
      const big = file.size > IMPORT_NOTICE_BYTES;
      if (big) showImportStatus(file.size);
      try {
        await putMediaBlob(mediaKey, file);
      } finally {
        if (big) hideImportStatus();
      }
      // Android plays straight from an object URL; Electron needs the data URL
      // because its file:// renderer refuses blob: as a media source.
      const url = useObjectUrl()
        ? URL.createObjectURL(file)
        : await blobToDataUrl(file);
      mediaUrls.set(mediaKey, url);
      const record = {
        id,
        mediaKey,
        src: '',
        type: kind,
        animated,
        accent: '#7d8590',
        label:
          kind === 'video' ? `自选视频 ${index}` : `动态影像 ${index}`,
        labelEn:
          kind === 'video'
            ? `Custom video ${index}`
            : `Animated image ${index}`,
        planet: locationId || '',
        fileName: file.name.slice(0, 60),
        credit: '',
        createdAt: Date.now()
      };
      const next = customs().concat(record);
      if (!persistCustoms(next)) {
        if (url.startsWith('blob:')) URL.revokeObjectURL(url);
        mediaUrls.delete(mediaKey);
        deleteMediaBlob(mediaKey);
        throw new Error(
          t('portrait.storageFull', '本地存储已满，请删除旧的图片')
        );
      }
      if (locationId) select(locationId, record.id);
      emit();
      return record;
    } catch (error) {
      throw new Error(
        t('portrait.mediaStoreFailed', '视频/动态图保存失败，请重试')
      );
    }
  }

  async function addVideoUrl(rawUrl, locationId, onProgress) {
    const url = String(rawUrl || '').trim();
    if (!/^https?:\/\//i.test(url)) {
      throw new Error(t('portrait.badVideoUrl', '请输入 http(s) 视频链接'));
    }
    if (customsFor(locationId).length >= MAX_CUSTOM) {
      throw new Error(t('portrait.tooMany', '最多保存 6 张自选图片，请先删除一张'));
    }
    const report =
      typeof onProgress === 'function' ? onProgress : function () {};
    if (window.xenoIOS && window.xenoIOS.importVideo) {
      activeCacheCancel = () => window.xenoIOS.cancelVideo();
      try {
        const file = await window.xenoIOS.importVideo(url, report);
        return await addFile(file, locationId);
      } finally {
        activeCacheCancel = null;
      }
    }
    let src = url;
    const desktopBridge = window.xenoDesktop;
    const androidBridge = window.xenoAndroid;
    const job = {
      id: '',
      platform:
        desktopBridge && typeof desktopBridge.cacheVideo === 'function'
          ? 'desktop'
          : androidBridge && typeof androidBridge.startVideoCache === 'function'
            ? 'android'
            : 'web',
      url,
      locationId: locationId || '',
      startedAt: Date.now(),
      received: 0,
      total: 0
    };
    // Every tick updates both the label and the resume record.
    const track = (progress) => {
      const p = progress || {};
      job.received = Number(p.received || 0);
      job.total = Number(p.total || 0);
      writePendingJob(job);
      report(p);
    };
    const cacheState = { cancelled: false, cancel: null };
    activeCacheCancel = () => {
      cacheState.cancelled = true;
      if (cacheState.cancel) cacheState.cancel();
    };
    if (job.platform === 'desktop') {
      const requestId = `r-${Date.now().toString(36)}`;
      job.id = requestId;
      writePendingJob(job, true);
      cacheState.cancel = () => {
        if (typeof window.xenoDesktop.cancelCache === 'function') {
          window.xenoDesktop.cancelCache(requestId);
        }
      };
      const unsubscribe =
        typeof window.xenoDesktop.onCacheProgress === 'function'
          ? window.xenoDesktop.onCacheProgress((payload) => {
              if (!payload || payload.id !== requestId) return;
              if (payload.cancelled) {
                cacheState.cancelled = true;
                return;
              }
              track({
                received: payload.received || 0,
                total: payload.total || 0,
                percent: payload.total
                  ? Math.min(100, Math.round((payload.received / payload.total) * 100))
                  : null
              });
            })
          : function () {};
      let cached = '';
      try {
        cached = await window.xenoDesktop.cacheVideo(url, requestId);
      } finally {
        unsubscribe();
      }
      if (cacheState.cancelled) {
        const abort = new Error(t('portrait.cacheCancelled', '已取消下载'));
        abort.cancelled = true;
        throw abort;
      }
      if (!cached) {
        throw new Error(
          t('portrait.videoUrlFailed', '视频下载失败，请检查链接或网络')
        );
      }
      src = sameOriginVideoUrl(cached);
    } else if (job.platform === 'android') {
      // A cached file beats a live proxy: the media stack can seek it and the
      // bytes arrive once instead of being re-read by the demuxer.
      const cached = await androidCacheVideo(url, track, cacheState);
      if (cacheState.cancelled) {
        const abort = new Error(t('portrait.cacheCancelled', '已取消下载'));
        abort.cancelled = true;
        throw abort;
      }
      src = cached || androidProxyVideoUrl(url);
    }
    activeCacheCancel = null;
    const record = persistVideoRecord(src, url, locationId);
    clearPendingJob(job.id);
    return record;
  }

  // Shared by a live download and by a resumed one.
  function persistVideoRecord(src, url, locationId) {
    const index = customsFor(locationId).length + 1;
    const record = {
      id: `c-${Date.now().toString(36)}`,
      mediaKey: '',
      src,
      type: 'video',
      animated: false,
      accent: '#7d8590',
      label: `网络视频 ${index}`,
      labelEn: `Online video ${index}`,
      planet: locationId || '',
      fileName: url.slice(0, 80),
      sourceUrl: url,
      credit: '',
      createdAt: Date.now()
    };
    if (!persistCustoms(customs().concat(record))) {
      throw new Error(t('portrait.storageFull', '本地存储已满，请删除旧的图片'));
    }
    if (locationId) select(locationId, record.id);
    emit();
    return record;
  }

  // Human-readable state of the running download: the picker row renders it, so
  // progress survives closing and reopening the dossier.
  function cacheJobText(job) {
    if (!job) return '';
    const label = t('portrait.caching', '缓存中');
    if (typeof job.percent === 'number') {
      return label + ' ' + job.percent + '%';
    }
    if (job.received > 0) {
      const mb = (job.received / 1048576).toFixed(1);
      const total =
        job.total > 0 ? ' / ' + (job.total / 1048576).toFixed(1) : '';
      return label + ' ' + mb + total + ' MB';
    }
    return label + ' …';
  }

  // Called by the cancel button next to the progress label.
  function cancelCache() {
    if (!activeCacheCancel) return false;
    try {
      activeCacheCancel();
    } catch (error) {
      /* the job may already have finished */
    }
    return true;
  }

  function clearCacheCancel() {
    activeCacheCancel = null;
  }


  // ---------------------------------------------------------------
  // Resume: a job started before the page was closed (or reloaded) keeps its
  // progress row and its cancel button until it finishes or the user cancels.
  // ---------------------------------------------------------------

  async function cacheJobStatus(job) {
    if (!job) return null;
    try {
      if (
        job.platform === 'android' &&
        window.xenoAndroid &&
        typeof window.xenoAndroid.videoCacheProgress === 'function'
      ) {
        return JSON.parse(
          String(window.xenoAndroid.videoCacheProgress(job.id) || '{}')
        );
      }
      if (
        job.platform === 'desktop' &&
        window.xenoDesktop &&
        typeof window.xenoDesktop.cacheStatus === 'function'
      ) {
        return await window.xenoDesktop.cacheStatus(job.id);
      }
    } catch (error) {
      return null;
    }
    return null;
  }

  function cancelRemoteCache(job) {
    if (!job) return false;
    try {
      if (
        job.platform === 'android' &&
        window.xenoAndroid &&
        typeof window.xenoAndroid.cancelVideoCache === 'function'
      ) {
        window.xenoAndroid.cancelVideoCache(job.id);
        return true;
      }
      if (
        job.platform === 'desktop' &&
        window.xenoDesktop &&
        typeof window.xenoDesktop.cancelCache === 'function'
      ) {
        window.xenoDesktop.cancelCache(job.id);
        return true;
      }
    } catch (error) {
      return false;
    }
    return false;
  }

  function repaintPicker(locationId) {
    const picker = document.querySelector('.portrait-picker');
    if (picker && picker.isConnected) renderPicker(picker, locationId || '');
  }

  // The download finished while the page was closed: turn it into a record.
  function finalizeResumedJob(job, status) {
    let src = '';
    if (job.platform === 'android' && status && status.name) {
      src = new URL(`__video-cache/${status.name}`, window.location.href).href;
    } else if (job.platform === 'desktop' && status && status.url) {
      src = sameOriginVideoUrl(status.url);
    }
    clearPendingJob(job.id);
    if (!src) return;
    try {
      persistVideoRecord(src, job.url, job.locationId || '');
      if (window.XenoApp && window.XenoApp.showToast) {
        window.XenoApp.showToast(t('portrait.cacheDone', '视频已缓存'));
      }
    } catch (error) {
      if (window.XenoApp && window.XenoApp.showToast) {
        window.XenoApp.showToast(String(error.message || error));
      }
    }
    repaintPicker(job.locationId);
  }

  function pollResumedJob(job) {
    const jobId = job.id;
    const tick = async () => {
      if (!cacheJob || cacheJob.remoteId !== jobId) return;
      const status = await cacheJobStatus(job);
      if (!cacheJob || cacheJob.remoteId !== jobId) return;
      if (!status || status.state === 'missing') {
        clearPendingJob(jobId);
        cacheJob = null;
        repaintPicker(job.locationId);
        // The process died with the download (phones kill the WebView): say so
        // instead of dropping the row without a word.
        if (job.platform === 'android' && window.XenoApp && window.XenoApp.showToast) {
          window.XenoApp.showToast(
            t('portrait.cacheInterrupted', '下载已中断，请重新添加链接')
          );
        }
        return;
      }
      if (status.state === 'done') {
        cacheJob = null;
        finalizeResumedJob(job, status);
        return;
      }
      if (status.state === 'cancelled' || status.state === 'error') {
        clearPendingJob(jobId);
        cacheJob = null;
        repaintPicker(job.locationId);
        return;
      }
      cacheJob.received = Number(status.received || 0);
      cacheJob.total = Number(status.total || 0);
      cacheJob.percent =
        cacheJob.total > 0
          ? Math.min(99, Math.round((cacheJob.received / cacheJob.total) * 100))
          : null;
      const live = document.querySelector('[data-cache-status]');
      if (live) live.textContent = cacheJobText(cacheJob);
      window.setTimeout(tick, 700);
    };
    window.setTimeout(tick, 350);
  }

  // Reattaches the picker to a running download; safe to call on every render.
  function resumePendingJob() {
    if (cacheJob) return;
    const job = readPendingJob();
    if (!job) return;
    cacheJob = {
      locationId: job.locationId || '',
      percent: pendingPercent(job),
      received: Number(job.received || 0),
      total: Number(job.total || 0),
      startedAt: Number(job.startedAt || 0),
      resumed: true,
      remoteId: job.id,
      platform: job.platform
    };
    pollResumedJob(job);
  }

  // The cancel button inside the progress row.
  function cancelActiveCache() {
    const resumed = cacheJob && cacheJob.resumed;
    if (resumed) {
      const job = readPendingJob();
      if (job) cancelRemoteCache(job);
      clearPendingJob();
      cacheJob = null;
      repaintPicker(job ? job.locationId : '');
      return true;
    }
    return cancelCache();
  }
  function addFile(file, locationId) {
    if (!file) return Promise.reject(new Error(t('portrait.noFile', '没有选择图片')));
    const type = file.type || '';
    const name = String(file.name || '').toLowerCase();
    const isVideo =
      /^video\//.test(type) || /\.(mp4|webm|ogv|mov|m4v)$/.test(name);
    const isAnimatedImage =
      /^image\/(gif|webp|apng)/.test(type) || /\.(gif|webp|apng)$/.test(name);
    if (!/^image\//.test(type) && !isVideo) {
      return Promise.reject(new Error(t('portrait.notImage', '请选择图片或视频文件')));
    }
    if (customsFor(locationId).length >= MAX_CUSTOM) {
      return Promise.reject(
        new Error(t('portrait.tooMany', '最多保存 6 张自选图片，请先删除一张'))
      );
    }
    if (isVideo || isAnimatedImage) {
      const limit = mediaLimit(isVideo ? 'video' : 'image');
      if (file.size > limit) {
        const big = limit >= MAX_MEDIA_DESKTOP;
        return Promise.reject(
          new Error(
            big
              ? t('portrait.videoTooLargeDesktop', '视频太大（上限 4GB）')
              : t('portrait.videoTooLarge', '视频/动态图太大（上限 80MB）')
          )
        );
      }
      return storeMediaCustom(
        file,
        locationId,
        isVideo ? 'video' : 'image',
        isAnimatedImage
      );
    }
    if (file.size > 20 * 1024 * 1024) {
      return Promise.reject(new Error(t('portrait.tooLarge', '图片太大（上限 20MB）')));
    }

    return prepare(file).then((prepared) => {
      const index = customsFor(locationId).length + 1;
      const mediaKey = `m-${Date.now().toString(36)}`;
      const record = {
        id: `c-${Date.now().toString(36)}`,
        mediaKey,
        // The picture itself lives in IndexedDB as a Blob; only metadata is
        // written to localStorage, so the quota no longer limits the count.
        src: '',
        type: 'image',
        animated: false,
        accent: prepared.accent,
        transparent: Boolean(prepared.transparent),
        // A file name is not a label: the tile just says which custom slot it is.
        label: `自选影像 ${index}`,
        labelEn: `Custom ${index}`,
        planet: locationId || '',
        fileName: file.name.slice(0, 60),
        credit: '',
        createdAt: Date.now()
      };
      return putMediaBlob(mediaKey, prepared.blob).then(() => {
        // Warm the URL before selecting: reading the blob back from IndexedDB is
        // async, so the first render used to find no source and the picture only
        // appeared after the next repaint (a tap anywhere). Videos never had the
        // problem because their URL is created synchronously.
        try {
          if (!mediaUrls.has(mediaKey)) {
            mediaUrls.set(mediaKey, URL.createObjectURL(prepared.blob));
          }
        } catch (error) {
          /* fall back to the async read */
        }
        const next = customs().concat(record);
        if (!persistCustoms(next)) {
          deleteMediaBlob(mediaKey);
          // Metadata is tiny now, so this only happens with a broken profile.
          throw new Error(t('portrait.storageFull', '本地存储已满，请删除旧的图片'));
        }
        if (locationId) select(locationId, record.id);
        emit();
        return record;
      });
    });
  }

  function releaseMediaUrl(record) {
    if (!record || !record.mediaKey) return;
    const url = mediaUrls.get(record.mediaKey);
    if (url && url.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(url);
      } catch (error) {
        /* already gone */
      }
    }
    mediaUrls.delete(record.mediaKey);
  }

  // ---------------------------------------------------------------
  // Video cache housekeeping
  // ---------------------------------------------------------------

  // Cached files are named after the sha1 of their URL (desktop) or "v-<hex>"
  // (Android). Both surfaces put the name last in the URL they hand out.
  function cacheFileNameFor(src) {
    const value = String(src || '');
    const marks = ['/media-cache/', '/__video-cache/'];
    for (const mark of marks) {
      const at = value.indexOf(mark);
      if (at < 0) continue;
      const name = value.slice(at + mark.length).split(/[?#]/)[0];
      if (!name || name.includes('/')) return '';
      try {
        return decodeURIComponent(name);
      } catch (error) {
        return name;
      }
    }
    return '';
  }

  function deleteCachedFile(name) {
    if (!name) return Promise.resolve(false);
    if (window.xenoDesktop && typeof window.xenoDesktop.deleteCachedVideo === 'function') {
      return Promise.resolve(window.xenoDesktop.deleteCachedVideo(name)).catch(
        () => false
      );
    }
    if (window.xenoAndroid && typeof window.xenoAndroid.deleteVideoCache === 'function') {
      try {
        return Promise.resolve(Boolean(window.xenoAndroid.deleteVideoCache(name)));
      } catch (error) {
        return Promise.resolve(false);
      }
    }
    return Promise.resolve(false);
  }

  function cachedNamesInUse() {
    const names = new Set();
    customs().forEach((item) => {
      const name = cacheFileNameFor(item.src);
      if (name) names.add(name);
    });
    return names;
  }

  function cacheUsage() {
    if (window.xenoDesktop && typeof window.xenoDesktop.cacheStats === 'function') {
      return Promise.resolve(window.xenoDesktop.cacheStats()).catch(() => null);
    }
    if (window.xenoAndroid && typeof window.xenoAndroid.videoCacheStats === 'function') {
      try {
        return Promise.resolve(JSON.parse(String(window.xenoAndroid.videoCacheStats())));
      } catch (error) {
        return Promise.resolve(null);
      }
    }
    return Promise.resolve(null);
  }

  function pruneCache() {
    const keep = Array.from(cachedNamesInUse());
    if (window.xenoDesktop && typeof window.xenoDesktop.pruneCache === 'function') {
      return Promise.resolve(window.xenoDesktop.pruneCache(keep)).catch(() => null);
    }
    if (window.xenoAndroid && typeof window.xenoAndroid.pruneVideoCache === 'function') {
      try {
        return Promise.resolve(
          JSON.parse(String(window.xenoAndroid.pruneVideoCache(keep.join(','))))
        );
      } catch (error) {
        return Promise.resolve(null);
      }
    }
    return Promise.resolve(null);
  }

  // Android cannot open the app's cache directory in a file manager, so print
  // the path under the cache line instead of doing nothing.
  function showCachePath(dir) {
    let note = document.getElementById('cache-path-note');
    if (!note) {
      const usage = document.getElementById('cache-usage');
      if (!usage || !usage.parentElement) return;
      note = document.createElement('p');
      note.id = 'cache-path-note';
      note.className = 'custom-export-note';
      usage.parentElement.insertBefore(note, usage.nextSibling);
    }
    const text = dir
      ? dir
      : t('settings.cacheAndroidPath', '文件在应用私有目录 Android/data/com.xenoweather.app/files/media-cache');
    note.textContent = text;
    note.hidden = !text;
    // Clear the line when the settings window closes: it is a transient hint.
    const dialog = document.getElementById('settings-dialog');
    if (dialog && !dialog.dataset.cacheNoteBound) {
      dialog.dataset.cacheNoteBound = '1';
      dialog.addEventListener('close', () => {
        const el = document.getElementById('cache-path-note');
        if (el) {
          el.textContent = '';
          el.hidden = true;
        }
      });
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text);
      }
    } catch (error) {
      /* clipboard unavailable */
    }
  }

  function openCacheFolder() {
    if (window.xenoDesktop && typeof window.xenoDesktop.openCacheFolder === 'function') {
      return Promise.resolve(window.xenoDesktop.openCacheFolder()).catch(() => null);
    }
    // Android: ask the native side to open the app's cache directory.
    if (window.xenoAndroid && typeof window.xenoAndroid.openCacheFolder === 'function') {
      try {
        const ok = window.xenoAndroid.openCacheFolder();
        return Promise.resolve({ ok: Boolean(ok) });
      } catch (error) {
        return Promise.resolve({ error: String(error && error.message) });
      }
    }
    // Android: the folder is inside the app sandbox, so show where it is
    // instead of pretending a file manager can open it.
    return cacheUsage().then((info) => {
      const dir =
        (info && info.dir) ||
        '/data/data/com.xenoweather.app/files/video-cache';
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(dir);
        }
      } catch (error) {
        /* clipboard is best effort */
      }
      if (window.XenoApp && window.XenoApp.showToast) {
        window.XenoApp.showToast('缓存目录（已复制）：' + dir);
      }
      return { dir, error: '' };
    });
  }

  function formatBytes(bytes) {
    const value = Number(bytes) || 0;
    if (value < 1024) return `${value} B`;
    if (value < 1024 * 1024) return `${(value / 1024).toFixed(0)} KB`;
    return `${(value / (1024 * 1024)).toFixed(1)} MB`;
  }

  function refreshCacheUsage() {
    const out = document.getElementById('cache-usage');
    if (!out) return;
    cacheUsage().then((info) => {
      if (!info) {
        out.textContent =
          t('settings.cacheUnsupported', '这个平台不支持统计缓存。');
        return;
      }
      const count = Number(info.count) || 0;
      const bytes = Number(info.bytes) || 0;
      out.textContent = count
        ? t('settings.cacheVideo', {
            size: formatBytes(bytes),
            count: count
          }) || `视频缓存 ${formatBytes(bytes)}（${count} 个文件）`
        : t('settings.cacheVideoEmpty', '视频缓存为空。');
    });
  }

  // Once the app folder owns the cache, old file:/// URLs from %APPDATA% still
  // point at the legacy copy. Rewrite them to the portable location.
  // Cached videos are stored by file name, not by absolute path: the record is
  // looked up again in the CURRENT cache folder on every launch, so moving or
  // renaming the portable folder does not break playback.
  function resolveCachedUrl(name) {
    if (!name) return Promise.resolve('');
    if (window.xenoDesktop && typeof window.xenoDesktop.resolveCachedVideo === 'function') {
      return Promise.resolve(window.xenoDesktop.resolveCachedVideo(name)).catch(
        () => ''
      );
    }
    if (window.xenoAndroid && typeof window.xenoAndroid.videoCacheStats === 'function') {
      try {
        return Promise.resolve(new URL('__video-cache/' + encodeURIComponent(name), window.location.href).href);
      } catch (error) {
        return Promise.resolve('');
      }
    }
    return Promise.resolve('');
  }

  function migrateCachedSources() {
    const list = customs();
    if (!list.length) return;
    Promise.all(
      list.map((item) => {
        const name = cacheFileNameFor(item.src);
        if (!name) return Promise.resolve(item);
        return resolveCachedUrl(name).then((url) =>
          url && url !== item.src ? Object.assign({}, item, { src: url }) : item
        );
      })
    ).then((next) => {
      const changed = next.some((item, index) => item.src !== list[index].src);
      if (!changed) return;
      if (!persistCustoms(next)) return;
      emit();
      if (window.XenoApp && window.XenoApp.showToast) {
        window.XenoApp.showToast(t('settings.cachePathUpdated', '缓存路径已更新'));
      }
    });
  }

  function removeCustom(id) {
    const item = customById(id);
    const next = customs().filter((entry) => entry.id !== id);
    persistCustoms(next);
    if (item && item.mediaKey) {
      const url = mediaUrls.get(item.mediaKey);
      if (url) URL.revokeObjectURL(url);
      mediaUrls.delete(item.mediaKey);
      deleteMediaBlob(item.mediaKey);
    }
    // Drop the cached still and any blob URL of that video with the record.
    if (item) {
      videoFrames.delete(item.id);
      // The record owned that cache file: drop it as well, otherwise every
      // deleted video leaves its bytes behind for good.
      const cachedName = cacheFileNameFor(item.src);
      if (cachedName) deleteCachedFile(cachedName);
      if (item.src && item.src.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(item.src);
        } catch (error) {
          /* already gone */
        }
      }
    }
    const map = selections();
    let touched = false;
    Object.keys(map).forEach((key) => {
      if (map[key] === id) {
        delete map[key];
        touched = true;
      }
    });
    if (touched) writeJson(SELECT_KEY, map);
    emit();
  }

  /* ---------- home scene ---------- */

  // The picture is shown whole (no crop). Its on-screen box is computed from
  // the natural size so its own edges — not the viewport's — can be feathered
  // into the sampled-colour / blurred background around it.
  // "Manual" only counts when the sliders actually request a crop: the flag used
  // to stay true after any touch, which silently disabled automatic detection
  // (so "remove black bars" did nothing).
  function manualBarsActive(settings) {
    if (!settings || settings.barsManual !== true) return false;
    return Number(settings.barsY) > 0 || Number(settings.barsX) > 0;
  }

  // Black bars are a video feature (detected letterbox, or the two sliders).
  // A still picture is always shown whole.
  function barsFor(node, settings) {
    if (!node || !node.root || !node.root.classList.contains('is-video')) {
      return { bars: null, manual: false };
    }
    return {
      bars: videoBars.get(node.root.dataset.portraitId || ''),
      manual: manualBarsActive(settings)
    };
  }

  function layoutStage(node, metrics) {
    if (!node || !node.image) return;
    const media =
      node.video && !node.video.hidden ? node.video : node.image;
    // A station change knows the next picture's size before it is swapped in,
    // so it passes it here. Fall back to the element for every other caller.
    const naturalWidth = metrics
      ? metrics.width || 0
      : media.videoWidth || media.naturalWidth || media.width || 0;
    const naturalHeight = metrics
      ? metrics.height || 0
      : media.videoHeight || media.naturalHeight || media.height || 0;
    const viewWidth = node.root.clientWidth || window.innerWidth;
    const viewHeight = node.root.clientHeight || window.innerHeight;
    if (!naturalWidth || !naturalHeight || !viewWidth || !viewHeight) return;

    const scale = Math.min(viewWidth / naturalWidth, viewHeight / naturalHeight);
    // Floor rather than round: a rounded-up box can be a subpixel wider than
    // the viewport and poke out past the right edge.
    const boxWidth = Math.max(1, Math.floor(naturalWidth * scale));
    const boxHeight = Math.max(1, Math.floor(naturalHeight * scale));
    const left = Math.round((viewWidth - boxWidth) / 2);
    const top = Math.round((viewHeight - boxHeight) / 2);
    media.style.width = `${boxWidth}px`;
    media.style.height = `${boxHeight}px`;
    media.style.left = `${left}px`;
    media.style.top = `${top}px`;
    // Letterbox removal: crop the bars with clip-path instead of scaling, so
    // the picture keeps its aspect ratio and the ambilight shows through
    // wherever the frame no longer covers (the plugin crops, never stretches).
    const settings = ambSettings();
    const portraitId = node.root.dataset.portraitId || '';
    const detected = videoBars.get(portraitId);
    // Bars are a video-only feature: a still picture is shown whole, whatever
    // the bar sliders say. Decide from the media element that is on screen: the
    // .is-video class still describes the previous station while a switch is in
    // flight, which used to clip the next planet's picture with the video crop.
    const isVideoPortrait = media === node.video;
    let bars = null;
    if (isVideoPortrait && settings.debars !== false) {
      bars = manualBarsActive(settings)
        ? {
            top: Number(settings.barsY) / 100,
            bottom: Number(settings.barsY) / 100,
            left: Number(settings.barsX) / 100,
            right: Number(settings.barsX) / 100
          }
        : detected || null;
    }
    const hasBars =
      bars &&
      (bars.top || bars.bottom || bars.left || bars.right) &&
      Number(bars.top) + Number(bars.bottom) < 0.8 &&
      Number(bars.left) + Number(bars.right) < 0.8;
    if (hasBars) {
      media.style.clipPath = `inset(${(bars.top * 100).toFixed(2)}% ${(bars.right * 100).toFixed(2)}% ${(bars.bottom * 100).toFixed(2)}% ${(bars.left * 100).toFixed(2)}%)`;
    } else {
      media.style.clipPath = '';
    }

    // Anchor the ambilight to the *visible content* box, not the raw frame.
    const contentLeft = left + (hasBars ? bars.left * boxWidth : 0);
    const contentTop = top + (hasBars ? bars.top * boxHeight : 0);
    const contentW = Math.max(1, boxWidth * (hasBars ? 1 - bars.left - bars.right : 1));
    const contentH = Math.max(1, boxHeight * (hasBars ? 1 - bars.top - bars.bottom : 1));
    node.root.style.setProperty('--stage-x', `${Math.round(contentLeft)}px`);
    node.root.style.setProperty('--stage-y', `${Math.round(contentTop)}px`);
    node.root.style.setProperty('--stage-w', `${Math.round(contentW)}px`);
    node.root.style.setProperty('--stage-h', `${Math.round(contentH)}px`);

    const glRenderer = washRenderers.get(node);
    if (glRenderer) {
      glRenderer.resize(viewWidth, viewHeight, washScale());
      glRenderer.setStage(contentLeft, contentTop, contentW, contentH);
      // Bars are cropped out of the photo; the glow must not sample them.
      glRenderer.setCrop(
        hasBars ? bars.left : 0,
        hasBars ? bars.top : 0,
        hasBars ? bars.right : 0,
        hasBars ? bars.bottom : 0
      );
    }
  }

  // One WebGL renderer per stage. The canvas replaces the DOM layer stack when
  // "GPU 渲染" is on and the platform actually has WebGL.
  // Backing-store scale for the GPU wash: match the display up to 2x. The
  // redraw is cheap enough that dragging keeps full resolution (a mid-drag
  // resolution drop was visible as a softness pop).
  function washScale() {
    const base = Math.min(Number(window.devicePixelRatio) || 1, 2);
    const res = Number(ambSettings().res) || 100;
    return Math.max(0.35, base * (res / 100));
  }

  // Ambilight is composed offline, exactly like the plugin does it: a 2D canvas
  // receives N scaled copies of the picture (step = edge/100) each with its own
  // fade alpha, then the GPU just shows that canvas. No per-fragment layering.
  let washLayerCanvas = null;
  let washLayerKey = '';
  // Exact compositions are cached per portrait + settings + viewport. Switching
  // back to a station that was already seen then skips the whole 2D compose.
  const washComposeCache = new Map();
  const WASH_COMPOSE_CACHE_LIMIT = 4;

  // The glow is a colour field, not a second copy of the picture. A downscaled
  // copy still carries the object's silhouette: scaled back up it reads as a
  // faint enlarged disc around a large planet. This builds the field instead by
  // clamping every pixel to the picture's edge, then walking inward until a
  // visible (opaque, non-black) pixel is found. The limb colour survives, the
  // outline does not, and the result is fully opaque so the wash can cover the
  // whole viewport even for a transparent PNG.
  const glowFieldCache = new Map();
  const glowFieldDataUrlCache = new WeakMap();
  const bakedGlowCache = new Map();
  let glowFieldVideoCanvas = null;
  let glowFieldSmoothCanvas = null;
  // The field is deliberately tiny: it is a colour wash, and a 24-32px source
  // scaled over the viewport is what removes the last of the object's texture
  // as well as its outline.
  const GLOW_FIELD_EDGE = 32;
  const GLOW_FIELD_EDGE_SMALL = 24;

  function glowFieldKey(node, source, viewW, viewH, options) {
    const id = (node && node.root && node.root.dataset.portraitId) || '';
    const srcW =
      (source && (source.videoWidth || source.naturalWidth || source.width)) || 0;
    const srcH =
      (source && (source.videoHeight || source.naturalHeight || source.height)) || 0;
    const crop = (options && options.crop) || {};
    return [
      id,
      srcW,
      srcH,
      Math.round(viewW / 16),
      Math.round(viewH / 16),
      (options && options.mode) || 'content',
      options && options.baked ? 'b' : 'r',
      Math.round(Number(options && options.edge) || 0),
      Math.round((Number(crop.left) || 0) * 1000),
      Math.round((Number(crop.right) || 0) * 1000),
      Math.round((Number(crop.top) || 0) * 1000),
      Math.round((Number(crop.bottom) || 0) * 1000)
    ].join('|');
  }

  // Built-in portraits ship a baked, opaque colour field. It is used directly
  // as the field source (no pixel readback) and it is what makes the feature
  // work on file:// pages where drawing a local file taints the canvas.
  function bakedGlowImage(url) {
    if (!url) return null;
    let image = bakedGlowCache.get(url);
    if (!image) {
      image = new Image();
      image.decoding = 'async';
      image.src = url;
      bakedGlowCache.set(url, image);
    }
    return image.complete && image.naturalWidth ? image : null;
  }

  function preloadGlow() {
    BUILTIN.forEach((item) => {
      bakedGlowImage(`assets/photos/glow/${item.planet}.jpg`);
    });
  }

  function hexToRgb(value, fallback) {
    const text = String(value || '');
    const match = /^#([0-9a-f]{6})$/i.exec(text);
    if (match) {
      const number = parseInt(match[1], 16);
      return [(number >> 16) & 255, (number >> 8) & 255, number & 255];
    }
    return fallback || [125, 133, 144];
  }

  // Reading pixels back from a file:// image can taint the canvas on some
  // WebViews. The rich field is impossible then, but a smooth accent field is
  // still opaque, silhouette-free and covers the viewport — the exact
  // properties this change is about. Never fall back to "no glow".
  function solidGlowField(width, height, accent, noCache) {
    let canvas;
    if (noCache) {
      if (!glowFieldVideoCanvas) glowFieldVideoCanvas = document.createElement('canvas');
      canvas = glowFieldVideoCanvas;
    } else {
      canvas = document.createElement('canvas');
    }
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return canvas;
    const colour = hexToRgb(accent, [125, 133, 144]);
    const gradient = context.createRadialGradient(
      width / 2,
      height / 2,
      0,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    gradient.addColorStop(
      0,
      `rgb(${Math.round(colour[0] * 1.05)},${Math.round(colour[1] * 1.05)},${Math.round(colour[2] * 1.05)})`
    );
    gradient.addColorStop(
      1,
      `rgb(${Math.round(colour[0] * 0.42)},${Math.round(colour[1] * 0.42)},${Math.round(colour[2] * 0.42)})`
    );
    context.fillStyle = gradient;
    context.fillRect(0, 0, width, height);
    return canvas;
  }

  function glowFieldFor(node, source, viewW, viewH, options) {
    const opts = options || {};
    const noCache = Boolean(opts.noCache);
    const mode = opts.mode === 'view' ? 'view' : 'content';
    const key = glowFieldKey(node, source, viewW, viewH, opts);
    if (!noCache && glowFieldCache.has(key)) return glowFieldCache.get(key);

    const srcW =
      (source && (source.videoWidth || source.naturalWidth || source.width)) || 0;
    const srcH =
      (source && (source.videoHeight || source.naturalHeight || source.height)) || 0;
    if (!srcW || !srcH || !viewW || !viewH) return null;

    const crop = opts.crop || {};
    const left = Math.max(0, Math.min(0.45, Number(crop.left) || 0));
    const right = Math.max(0, Math.min(0.45, Number(crop.right) || 0));
    const top = Math.max(0, Math.min(0.45, Number(crop.top) || 0));
    const bottom = Math.max(0, Math.min(0.45, Number(crop.bottom) || 0));
    const sw = Math.max(1, srcW * (1 - left - right));
    const sh = Math.max(1, srcH * (1 - top - bottom));

    // The picture is displayed "contain"; the content rect is that box minus
    // the cropped bars. The field is built in content space by default and in
    // viewport space for the instant GPU preview / live video.
    const fit = Math.min(viewW / srcW, viewH / srcH);
    const boxW = srcW * fit;
    const boxH = srcH * fit;
    const contentW = Math.max(1, boxW * (1 - left - right));
    const contentH = Math.max(1, boxH * (1 - top - bottom));
    const boxLeft = (viewW - boxW) / 2 + left * boxW;
    const boxTop = (viewH - boxH) / 2 + top * boxH;

    const edge = Math.max(
      8,
      Math.round(
        Number(opts.edge) ||
          (opts.small ? GLOW_FIELD_EDGE_SMALL : GLOW_FIELD_EDGE)
      )
    );
    const outW = edge;
    const outH = Math.min(
      320,
      Math.max(
        8,
        Math.round(
          mode === 'view' ? (outW * viewH) / viewW : (outW * contentH) / contentW
        )
      )
    );

    // A baked field is already opaque, smoothed and silhouette-free. Drawing it
    // is a plain canvas blit: no getImageData, so file:// cannot taint it.
    if (opts.baked && opts.baked.naturalWidth) {
      let bakedCanvas;
      if (noCache) {
        if (!glowFieldVideoCanvas) {
          glowFieldVideoCanvas = document.createElement('canvas');
        }
        bakedCanvas = glowFieldVideoCanvas;
      } else {
        bakedCanvas = document.createElement('canvas');
      }
      bakedCanvas.width = outW;
      bakedCanvas.height = outH;
      const bakedCtx = bakedCanvas.getContext('2d');
      bakedCtx.imageSmoothingEnabled = true;
      bakedCtx.imageSmoothingQuality = 'high';
      bakedCtx.clearRect(0, 0, outW, outH);
      try {
        bakedCtx.drawImage(opts.baked, 0, 0, outW, outH);
      } catch (error) {
        return solidGlowField(outW, outH, opts.accent, noCache);
      }
      if (!noCache) {
        glowFieldCache.set(key, bakedCanvas);
        if (glowFieldCache.size > 10) {
          glowFieldCache.delete(glowFieldCache.keys().next().value);
        }
      }
      return bakedCanvas;
    }

    const sampleScale = Math.min(1, 96 / Math.max(sw, sh));
    const sampleW = Math.max(8, Math.round(sw * sampleScale));
    const sampleH = Math.max(8, Math.round(sh * sampleScale));
    const sample = document.createElement('canvas');
    sample.width = sampleW;
    sample.height = sampleH;
    const sampleCtx = sample.getContext('2d');
    sampleCtx.imageSmoothingEnabled = true;
    sampleCtx.imageSmoothingQuality = 'high';
    let data;
    try {
      sampleCtx.drawImage(source, left * srcW, top * srcH, sw, sh, 0, 0, sampleW, sampleH);
      data = sampleCtx.getImageData(0, 0, sampleW, sampleH).data;
    } catch (error) {
      // file:// (or cross-origin) picture: the canvas is tainted. A solid
      // accent field keeps coverage and removes the silhouette anyway.
      const solid = solidGlowField(outW, outH, opts.accent, noCache);
      if (!noCache) {
        glowFieldCache.set(key, solid);
        if (glowFieldCache.size > 10) {
          glowFieldCache.delete(glowFieldCache.keys().next().value);
        }
      }
      return solid;
    }

    let out;
    if (noCache) {
      if (!glowFieldVideoCanvas) {
        glowFieldVideoCanvas = document.createElement('canvas');
      }
      out = glowFieldVideoCanvas;
    } else {
      out = document.createElement('canvas');
    }
    if (out.width !== outW || out.height !== outH) {
      out.width = outW;
      out.height = outH;
    }
    const outCtx = out.getContext('2d');
    if (!outCtx) return null;
    const frame = outCtx.createImageData(outW, outH);
    const pixels = frame.data;
    const fallback = hexToRgb(opts.accent, [125, 133, 144]);
    const centreX = boxLeft + contentW / 2;
    const centreY = boxTop + contentH / 2;

    const read = (viewX, viewY) => {
      const clampedX = Math.min(boxLeft + contentW, Math.max(boxLeft, viewX));
      const clampedY = Math.min(boxTop + contentH, Math.max(boxTop, viewY));
      const u = (clampedX - boxLeft) / contentW;
      const v = (clampedY - boxTop) / contentH;
      const px = Math.min(sampleW - 1, Math.max(0, Math.floor(u * sampleW)));
      const py = Math.min(sampleH - 1, Math.max(0, Math.floor(v * sampleH)));
      const offset = (py * sampleW + px) * 4;
      return {
        r: data[offset],
        g: data[offset + 1],
        b: data[offset + 2],
        a: data[offset + 3]
      };
    };

    for (let y = 0; y < outH; y += 1) {
      const viewY =
        mode === 'view'
          ? ((y + 0.5) / outH) * viewH
          : boxTop + ((y + 0.5) / outH) * contentH;
      for (let x = 0; x < outW; x += 1) {
        const viewX =
          mode === 'view'
            ? ((x + 0.5) / outW) * viewW
            : boxLeft + ((x + 0.5) / outW) * contentW;
        let colour = read(viewX, viewY);
        if (colour.a < 128 || Math.max(colour.r, colour.g, colour.b) < 22) {
          // Walk toward the content centre until something visible is found.
          // A planet on black therefore contributes its limb colour instead of
          // its black surround, and transparent PNGs never leave holes.
          let found = false;
          for (let step = 1; step <= 12; step += 1) {
            const t = (step / 12) * 0.88;
            const probeX = viewX + (centreX - viewX) * t;
            const probeY = viewY + (centreY - viewY) * t;
            const probe = read(probeX, probeY);
            if (probe.a >= 128 && Math.max(probe.r, probe.g, probe.b) >= 22) {
              colour = probe;
              found = true;
              break;
            }
          }
          if (!found) {
            colour = { r: fallback[0], g: fallback[1], b: fallback[2], a: 255 };
          }
        }
        if (opts.falloff) {
          // Live-video fields are not run through the layered compose, so the
          // spread slider has to show up here. Alpha stays 255: only the colour
          // is allowed to fade, never the page coverage.
          const spread = Math.max(0, Math.min(400, Number(opts.spread) || 0)) / 100;
          const dx =
            Math.max(0, Math.abs(viewX - centreX) - contentW / 2) /
            Math.max(1, (contentW / 2) * spread);
          const dy =
            Math.max(0, Math.abs(viewY - centreY) - contentH / 2) /
            Math.max(1, (contentH / 2) * spread);
          const t = Math.min(1, Math.max(dx, dy));
          const dim = 1 - 0.55 * t * t;
          colour = {
            r: colour.r * dim,
            g: colour.g * dim,
            b: colour.b * dim,
            a: 255
          };
        }
        const offset = (y * outW + x) * 4;
        pixels[offset] = colour.r;
        pixels[offset + 1] = colour.g;
        pixels[offset + 2] = colour.b;
        pixels[offset + 3] = 255;
      }
    }
    outCtx.putImageData(frame, 0, 0);

    // One cheap down/up pass melts the remaining texture into a smooth colour
    // field. Without it a large planet's bands are recognisable in the halo.
    if (outW > 12 && outH > 12) {
      const smoothW = Math.max(8, Math.round(outW * 0.42));
      const smoothH = Math.max(8, Math.round(outH * 0.42));
      if (!glowFieldSmoothCanvas) {
        glowFieldSmoothCanvas = document.createElement('canvas');
      }
      const smooth = glowFieldSmoothCanvas;
      if (smooth.width !== smoothW || smooth.height !== smoothH) {
        smooth.width = smoothW;
        smooth.height = smoothH;
      }
      const smoothCtx = smooth.getContext('2d');
      smoothCtx.clearRect(0, 0, smoothW, smoothH);
      smoothCtx.imageSmoothingEnabled = true;
      smoothCtx.imageSmoothingQuality = 'high';
      try {
        smoothCtx.drawImage(out, 0, 0, smoothW, smoothH);
        outCtx.clearRect(0, 0, outW, outH);
        outCtx.imageSmoothingEnabled = true;
        outCtx.imageSmoothingQuality = 'high';
        outCtx.drawImage(smooth, 0, 0, outW, outH);
      } catch (error) {
        /* keep the unsmoothed field */
      }
    }

    if (!noCache) {
      glowFieldCache.set(key, out);
      if (glowFieldCache.size > 10) {
        glowFieldCache.delete(glowFieldCache.keys().next().value);
      }
    }
    return out;
  }

  function composeWashLayers(node, source, settings, options) {
    if (node) node.washComposeError = '';
    if (!node || !node.root || !source) {
      if (node) node.washComposeError = 'no-source';
      return null;
    }
    const opts = options || {};
    const viewW = Math.max(1, Math.round(opts.viewW || node.root.clientWidth));
    const viewH = Math.max(1, Math.round(opts.viewH || node.root.clientHeight));
    const phone =
      window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
    // The plugin keeps one full-size projector per layer. A viewport-sized
    // canvas with a generous cap keeps the gradients sharp at a sane cost.
    // The phone budget is tighter because every recompose happens while a
    // slider is being dragged.
    const resScale = Math.max(0.5, Math.min(1.5, (Number(settings.res) || 100) / 100));
    // Live frames (video, animated pictures) are recomposed many times a second,
    // so they get a much smaller canvas: a glow this soft cannot show the
    // difference, and a 420 px stack cost ~130 ms per frame on a phone.
    const liveFrame = Boolean(opts.video) || source.tagName === 'VIDEO';
    const baseSide = phone ? (liveFrame ? 200 : 420) : liveFrame ? 460 : 1100;
    const maxSide = baseSide * resScale;
    const scale = Math.min(1, maxSide / Math.max(viewW, viewH));
    const width = Math.max(2, Math.round(viewW * scale));
    const height = Math.max(2, Math.round(viewH * scale));
    const portraitId = (node.root.dataset.portraitId || '').slice(0, 48);
    // A baked field may finish loading between two composes: the cached result
    // must not pin the earlier readback/solid fallback forever.
    const bakedGlow = bakedGlowImage(node.root.dataset.glowUrl || '');
    const cacheKey =
      opts.video || source.tagName === 'VIDEO'
        ? ''
        : [
            portraitId,
            width,
            height,
            Math.round(Number(settings.blur) || 0),
            Number(settings.edge),
            Number(settings.spread),
            // fade/curve/source build into the mask or the layers, so they have
            // to invalidate the cache as well.
            Number(settings.fade),
            Number(settings.curve),
            settings.source || 'frame',
            Math.round(Number(settings.brightness) || 0),
            Math.round(Number(settings.saturation) || 0),
            Number(settings.barsY) || 0,
            Number(settings.barsX) || 0,
            settings.debars === false ? 0 : 1,
            settings.barsManual === true ? 1 : 0,
            settings.dirTop === false ? 0 : 1,
            settings.dirRight === false ? 0 : 1,
            settings.dirBottom === false ? 0 : 1,
            settings.dirLeft === false ? 0 : 1,
            bakedGlow ? 'b' : 'r'
          ].join('|');
    if (cacheKey && washComposeCache.has(cacheKey)) {
      return washComposeCache.get(cacheKey);
    }
    let canvas = washLayerCanvas;
    if (!canvas) {
      canvas = document.createElement('canvas');
      washLayerCanvas = canvas;
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const context = canvas.getContext('2d');
    const k = width / viewW;
    // Black-bar handling is a video feature (the plugin detects letterbox bars
    // in the frame). A still picture is never cropped by those sliders.
    const isVideoNode = node.root.classList.contains('is-video');
    const bars = isVideoNode
      ? videoBars.get(node.root.dataset.portraitId || '')
      : null;
    const manual = isVideoNode && manualBarsActive(settings);
    const left = manual ? Number(settings.barsX) / 100 : (bars && bars.left) || 0;
    const right = manual ? Number(settings.barsX) / 100 : (bars && bars.right) || 0;
    const top = manual ? Number(settings.barsY) / 100 : (bars && bars.top) || 0;
    const bottom = manual ? Number(settings.barsY) / 100 : (bars && bars.bottom) || 0;

    const srcW = source.videoWidth || source.naturalWidth || source.width || 0;
    const srcH = source.videoHeight || source.naturalHeight || source.height || 0;
    if (!srcW || !srcH) {
      node.washComposeError = 'no-size';
      return null;
    }

    // Geometry is derived from the picture being drawn, never from the CSS vars:
    // right after a station change those still describe the previous picture,
    // which stretched the glow for a frame.
    const fit = Math.min(viewW / srcW, viewH / srcH);
    const fullW = Math.max(2, srcW * fit) * k;
    const fullH = Math.max(2, srcH * fit) * k;
    const contentW = Math.max(2, fullW * (1 - left - right));
    const contentH = Math.max(2, fullH * (1 - top - bottom));
    const boxX = (width - contentW) / 2;
    const boxY = (height - contentH) / 2;

    const spread = Math.max(0, Number(settings.spread));
    const edge = Math.max(0.3, Number(settings.edge) || 12);
    // Plugin (ambientlight.js:1556): levels = round(spread / edge) + innerStrength + 1
    // Drawing spread/edge layers literally means 240 full-size drawImage calls at
    // spread 400 / edge 1, which took multiple seconds and made the sliders feel
    // dead (the frame only updated after the drag finished). The stack is capped
    // and the per-layer step is stretched so the halo still reaches the same
    // distance with far fewer layers.
    const hardCap = liveFrame ? (phone ? 12 : 20) : phone ? 24 : 48;
    // Live video re-composes every 80 ms, so the budget adapts to the last
    // measured cost instead of always paying for the full stack.
    const cap = Math.max(
      12,
      Math.min(hardCap, Math.round(node.washLayerBudget || hardCap))
    );
    const wanted = Math.round(spread / edge) + 3;
    const levels = Math.min(cap, Math.max(2, wanted));
    const startedAt = performance.now();
    // Plugin: scaleStep = edge / 100 (ambientlight.js:2541). No stretching: the
    // layer spacing has to match the plugin or blur 0 looks like a stack of
    // faint copies instead of a clean spread.
    const baseStep = Math.max(0, Number(settings.edge) || 0) / 100;
    // Keep the total reach identical when the cap kicks in.
    const step =
      wanted > levels && levels > 2
        ? baseStep * ((wanted - 2) / (levels - 2))
        : baseStep;
    // Plugin ratios (ambientlight.js:2516-2529): X and Y scale by different
    // amounts, which is what keeps the halo proportional on non-square pictures.
    let ratio;
    if (fullW > fullH) {
      ratio = {
        x: fullW / contentW,
        y: (fullW / contentW) * (contentW / contentH)
      };
    } else {
      ratio = {
        y: fullH / contentH,
        x: (fullH / contentH) * (contentH / contentW)
      };
    }

    // Plugin: spreadFadeStart / spreadFadeCurve (settings-config.js:684-702).
    const fade = Math.max(-0.5, Math.min(1, (Number(settings.fade) || 0) / 100));
    const curve = Math.max(1, Math.min(100, Number(settings.curve) || 35));
    // Per-axis reach: the layer stack grows by spread% of EACH half side, so the
    // mask has to fade over the same distance. A single min(w, h) reach cut the
    // halo short by 40-60% on the long axis of non-square pictures (it looked
    // like the glow never reached its full spread).
    // Full coverage: the falloff still exists, but it must complete OFF screen.
    // Otherwise the glow ends on a visible edge and the theme shows through.
    const farX = Math.max(boxX, width - (boxX + contentW));
    const farY = Math.max(boxY, height - (boxY + contentH));
    let reachX = Math.max(4, (contentW / 2) * (spread / 100));
    let reachY = Math.max(4, (contentH / 2) * (spread / 100));
    reachX = Math.max(reachX, farX * 1.12);
    reachY = Math.max(reachY, farY * 1.12);
    // Plugin blur (projector-webgl.js:1364): blur2 * (height / 512) * 1.275
    const blurPx = Math.max(
      0,
      ((Number(settings.blur) || 0) * (contentH / Math.max(k, 0.0001)) * 1.275 * k) / 512
    );
    const dirs = {
      top: settings.dirTop !== false,
      right: settings.dirRight !== false,
      bottom: settings.dirBottom !== false,
      left: settings.dirLeft !== false
    };

    // Every layer is the colour field, drawn opaque and largest first: the
    // centre is the picture itself and the halo is the union of the rings,
    // exactly like the plugin's DOM stack of canvas elements. The field has no
    // silhouette, so a large planet cannot leave an enlarged disc behind it.
    const stack = washCompositeScratch(width, height);
    const stackCtx = stack.getContext('2d');
    stackCtx.setTransform(1, 0, 0, 1, 0, 0);
    stackCtx.globalCompositeOperation = 'source-over';
    stackCtx.globalAlpha = 1;
    stackCtx.filter = 'none';
    stackCtx.clearRect(0, 0, stack.width, stack.height);

    // Glow source. 'frame' = the plugin behaviour: the real picture (or video
    // frame), cropped to the content box, scaled per layer. That keeps the
    // layers sharp while blur is 0. 'field' swaps in the silhouette-free colour
    // field for large planets, where a scaled frame reads as an enlarged disc.
    const useFrame = settings.source !== 'field';
    let drawSource = source;
    // Source rectangle = the picture minus the cropped bars, in source pixels.
    let drawW = Math.max(1, srcW * (1 - left - right));
    let drawH = Math.max(1, srcH * (1 - top - bottom));
    let drawX = srcW * left;
    let drawY = srcH * top;
    if (!useFrame) {
      const colourSource = glowFieldFor(node, source, viewW, viewH, {
        mode: 'content',
        crop: { left, right, top, bottom },
        baked: bakedGlow,
        accent: node.root.dataset.accent || '#7d8590'
      });
      if (!colourSource) {
        node.washComposeError = 'no-field';
        return null;
      }
      drawSource = colourSource;
      drawW = colourSource.width;
      drawH = colourSource.height;
      drawX = 0;
      drawY = 0;
    }
    const cx = width / 2;
    const cy = height / 2;

    for (let index = levels - 1; index >= 0; index -= 1) {
      const pos = index - 2;
      const sX =
        pos > 0 ? 1 + step * ratio.x * pos : pos < 0 ? 1 - step * ratio.x * -pos : 1;
      const sY =
        pos > 0 ? 1 + step * ratio.y * pos : pos < 0 ? 1 - step * ratio.y * -pos : 1;
      if (sX <= 0.05 || sY <= 0.05) continue;
      const w = contentW * sX;
      const h = contentH * sY;
      try {
        stackCtx.drawImage(
          drawSource,
          drawX,
          drawY,
          drawW,
          drawH,
          cx - w / 2,
          cy - h / 2,
          w,
          h
        );
      } catch (error) {
        /* not ready */
      }
    }

    // One mask over the finished stack: the plugin masks the whole container,
    // not each projector.
    const mask = washMask(
      width,
      height,
      boxX,
      boxY,
      contentW,
      contentH,
      fade,
      curve,
      reachX,
      reachY,
      dirs
    );
    stackCtx.globalAlpha = 1;
    stackCtx.globalCompositeOperation = 'destination-in';
    let maskError = '';
    try {
      stackCtx.drawImage(mask.canvas, mask.offsetX, mask.offsetY);
    } catch (error) {
      maskError = String((error && error.message) || error);
    }
    stackCtx.globalCompositeOperation = 'source-over';

    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, width, height);

    // Black base. The plugin has no backdrop at all, and the user asked for the
    // area outside the photo to be black rather than a colour wash: the photo
    // then floats on black and the glow is the only thing that carries colour.
    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);

    if (blurPx > 0.2) {
      blurThrough(context, width, height, blurPx, 1, (smallCtx, smallW, smallH) => {
        smallCtx.drawImage(stack, 0, 0, smallW, smallH);
      });
    } else {
      try {
        context.drawImage(stack, 0, 0);
      } catch (error) {
        /* stack not ready */
      }
    }
    context.filter = 'none';
    // Keep the stack inside the frame budget: too slow -> fewer layers next time
    // (the step compensation keeps the same reach), cheap -> spend it again.
    const spent = performance.now() - startedAt;
    // Remembered so the next station can skip the low-res preview when the
    // composition is already cached and would appear immediately anyway.
    node.washComposeMs = spent;
    const budget = node.washLayerBudget || hardCap;
    node.washLayerBudget =
      spent > 16
        ? Math.max(24, Math.round(Math.min(budget, levels) * 0.7))
        : spent < 6 && budget < hardCap
          ? Math.min(hardCap, budget + 6)
          : budget;

    // Diagnostics for the ambilight panel: a recompose should change these.
    try {
      if (window.localStorage.getItem('xeno.debug') === '1') {
        window.__washComposeCount = (window.__washComposeCount || 0) + 1;
        window.__lastCompose = {
          spread,
          edge,
          levels,
          step,
          blur: Math.round(Number(settings.blur) || 0),
          fade,
          curve,
          reachX: Math.round(reachX),
          reachY: Math.round(reachY),
          width,
          height,
          source: settings.source || 'frame',
          maskError,
          maskOffset: [mask.offsetX, mask.offsetY],
          maskSize: [mask.canvas.width, mask.canvas.height]
        };
        // Signature of the finished canvas: proves a slider reached the pixels
        // even when the compositor cannot be screenshotted (headless runs).
        try {
          const probe = canvas.getContext('2d');
          const data = probe.getImageData(0, 0, canvas.width, canvas.height).data;
          let sumA = 0;
          let sumC = 0;
          let n = 0;
          for (let i = 0; i < data.length; i += 4 * 61) {
            sumA += data[i + 3];
            sumC += data[i] + data[i + 1] + data[i + 2];
            n += 1;
          }
          window.__lastCompose.meanAlpha = +(sumA / n).toFixed(2);
          window.__lastCompose.meanColor = +(sumC / n / 3).toFixed(2);
          // Gradient energy: drops as blur grows, so the slider can be measured.
          let sharp = 0;
          let sn = 0;
          for (let y = 0; y < canvas.height; y += 11) {
            for (let x = 0; x + 8 < canvas.width; x += 11) {
              const i0 = (y * canvas.width + x) * 4;
              const i1 = (y * canvas.width + x + 8) * 4;
              sharp += Math.abs(data[i0] - data[i1]) + Math.abs(data[i0 + 1] - data[i1 + 1]);
              sn += 1;
            }
          }
          window.__lastCompose.sharpness = +(sharp / Math.max(1, sn)).toFixed(2);
        } catch (error) {
          window.__lastCompose.meanError = String((error && error.message) || error);
        }
      }
    } catch (error) {
      /* storage can be unavailable */
    }
    if (cacheKey) {
      // The working canvas is reused by the next compose, so the cached entry
      // has to be an independent copy.
      const cached = document.createElement('canvas');
      cached.width = width;
      cached.height = height;
      const cachedCtx = cached.getContext('2d');
      try {
        cachedCtx.drawImage(canvas, 0, 0);
      } catch (error) {
        return canvas;
      }
      washComposeCache.set(cacheKey, cached);
      if (washComposeCache.size > WASH_COMPOSE_CACHE_LIMIT) {
        washComposeCache.delete(washComposeCache.keys().next().value);
      }
      return cached;
    }
    return canvas;
  }

  // Soft frame mask: alpha 1 inside the picture, falling to 0 outside over
  // `reach`, with the plugin easing (pow(u, 16 / (curve * 0.64))). Built once
  // per geometry and reused by every animation frame.
  let washMaskCanvas = null;
  let washMaskResult = null;
  let washMaskKey = '';

  function axisStops(gradient, lowEdge, highEdge, lowOuter, highOuter, power, fade) {
    const span = Math.max(0.0001, 1 - fade);
    const steps = 10;
    const alpha = (u) => Math.pow(Math.max(0, (u - fade) / span), power);
    const push = (position, value) => {
      gradient.addColorStop(
        Math.min(1, Math.max(0, position)),
        `rgba(255,255,255,${Number(value).toFixed(4)})`
      );
    };
    push(0, 0);
    push(lowOuter, 0);
    for (let step = 1; step < steps; step += 1) {
      const u = step / steps;
      push(lowOuter + (lowEdge - lowOuter) * u, alpha(u));
    }
    push(lowEdge, 1);
    push(highEdge, 1);
    for (let step = steps - 1; step >= 1; step -= 1) {
      const u = step / steps;
      push(highEdge + (highOuter - highEdge) * (1 - u), alpha(u));
    }
    push(highOuter, 0);
    push(1, 0);
  }

  function washMask(width, height, x, y, w, h, fade, curve, reachX, reachY, dirs) {
    // The fade must finish OUTSIDE the window: with a spreadFadeStart above 0
    // the mask stays transparent until that fraction of the reach, so clipping
    // the mask to the viewport left a faint dark band along the edges. Building
    // it on a canvas padded by the reach keeps every gradient stop on-canvas and
    // puts the falloff past the screen edge.
    // Capped: a very large spread on a small picture could otherwise ask for a
    // multi-thousand-pixel mask (tens of MB) on a phone.
    const padX = Math.min(1400, Math.max(2, Math.ceil(reachX)));
    const padY = Math.min(1400, Math.max(2, Math.ceil(reachY)));
    const maskW = width + padX * 2;
    const maskH = height + padY * 2;
    const key = [
      width,
      height,
      Math.round(x),
      Math.round(y),
      Math.round(w),
      Math.round(h),
      padX,
      padY,
      fade,
      curve,
      dirs.top ? 1 : 0,
      dirs.right ? 1 : 0,
      dirs.bottom ? 1 : 0,
      dirs.left ? 1 : 0
    ].join('|');
    if (washMaskResult && washMaskKey === key) return washMaskResult;
    const canvas = washMaskCanvas || document.createElement('canvas');
    washMaskCanvas = canvas;
    washMaskKey = key;
    canvas.width = maskW;
    canvas.height = maskH;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.clearRect(0, 0, maskW, maskH);
    const power = 16 / Math.max(0.01, curve * 0.64);
    // Picture box in mask space (the padded canvas).
    const ox = x + padX;
    const oy = y + padY;
    const lowX = (ox - reachX) / maskW;
    const highX = (ox + w + reachX) / maskW;
    const lowY = (oy - reachY) / maskH;
    const highY = (oy + h + reachY) / maskH;
    const vertical = ctx.createLinearGradient(0, 0, 0, maskH);
    axisStops(vertical, oy / maskH, (oy + h) / maskH, lowY, highY, power, fade);
    ctx.fillStyle = vertical;
    ctx.fillRect(0, 0, maskW, maskH);
    const horizontal = ctx.createLinearGradient(0, 0, maskW, 0);
    axisStops(horizontal, ox / maskW, (ox + w) / maskW, lowX, highX, power, fade);
    ctx.globalCompositeOperation = 'destination-in';
    ctx.fillStyle = horizontal;
    ctx.fillRect(0, 0, maskW, maskH);
    ctx.globalCompositeOperation = 'source-over';

    // Direction switches (projector-shadow.js): each disabled side loses the
    // band outside the picture plus a wedge tapering to the centre.
    const cx = ox + w / 2;
    const cy = oy + h / 2;
    const cut = (points) => {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.beginPath();
      ctx.moveTo(points[0][0], points[0][1]);
      for (let i = 1; i < points.length; i += 1) {
        ctx.lineTo(points[i][0], points[i][1]);
      }
      ctx.closePath();
      ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    };
    if (!dirs.top) {
      cut([[0, 0], [maskW, 0], [maskW, oy], [cx, cy], [0, oy]]);
    }
    if (!dirs.right) {
      cut([[maskW, 0], [maskW, maskH], [ox + w, maskH], [cx, cy], [ox + w, 0]]);
    }
    if (!dirs.bottom) {
      cut([[0, maskH], [maskW, maskH], [maskW, oy + h], [cx, cy], [0, oy + h]]);
    }
    if (!dirs.left) {
      cut([[0, 0], [0, maskH], [ox, oy + h], [cx, cy], [ox, oy]]);
    }
    washMaskResult = { canvas, offsetX: -padX, offsetY: -padY };
    return washMaskResult;
  }

  // Blur by downscale: the composed canvas is drawn from a tiny copy, so the
  // softness follows the Blur slider without relying on ctx.filter.
  let washTinyCanvas = null;

  function washTinyScratch(width) {
    const target = Math.max(8, Math.min(160, Math.round(width) || 160));
    let canvas = washTinyCanvas;
    if (!canvas) {
      canvas = document.createElement('canvas');
      washTinyCanvas = canvas;
    }
    if (canvas.width !== target) {
      canvas.width = target;
      canvas.height = Math.max(4, Math.round((target * 3) / 4));
    }
    return canvas;
  }
  let washLayerScratchCanvas = null;
  let washCompositeScratchCanvas = null;

  function scratchCanvas(current, width, height) {
    let canvas = current;
    if (!canvas) canvas = document.createElement('canvas');
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return canvas;
  }

  function washLayerScratch(width, height) {
    washLayerScratchCanvas = scratchCanvas(
      washLayerScratchCanvas,
      width,
      height
    );
    return washLayerScratchCanvas;
  }

  function washCompositeScratch(width, height) {
    washCompositeScratchCanvas = scratchCanvas(
      washCompositeScratchCanvas,
      width,
      height
    );
    return washCompositeScratchCanvas;
  }

  // The pre-blurred picture the layers are drawn from.
  let washPictureScratchCanvas = null;

  function washPictureScratch(width, height) {
    washPictureScratchCanvas = scratchCanvas(
      washPictureScratchCanvas,
      width,
      height
    );
    return washPictureScratchCanvas;
  }

  // The edge-extended backdrop, blurred once to hide the patch seams.
  let washSmudgeScratchCanvas = null;

  function washSmudgeScratch(width, height) {
    washSmudgeScratchCanvas = scratchCanvas(
      washSmudgeScratchCanvas,
      width,
      height
    );
    return washSmudgeScratchCanvas;
  }

  // Cheap blur: draw through a small canvas and scale it back up. On Android
  // WebView a ctx.filter blur runs on the software path and costs hundreds of
  // ms per frame; a downscale/upscale is a normal GPU blit.
  let washBlurScratchCanvas = null;

  function blurThrough(dstCtx, width, height, radius, alpha, drawSmall) {
    // The downscale factor used to be capped at 14, so every radius past ~31 px
    // produced the same picture and the Blur slider looked dead at the top end.
    // The only real limit is keeping the scratch canvas at least a few pixels.
    const wanted = Math.max(1, radius / 2.2);
    const minSide = 6;
    const maxFactor = Math.max(1, Math.min(width, height) / minSide);
    const factor = Math.max(1, Math.min(wanted, maxFactor));
    const smallW = Math.max(2, Math.round(width / factor));
    const smallH = Math.max(2, Math.round(height / factor));
    washBlurScratchCanvas = scratchCanvas(
      washBlurScratchCanvas,
      smallW,
      smallH
    );
    const small = washBlurScratchCanvas;
    const smallCtx = small.getContext('2d');
    smallCtx.setTransform(1, 0, 0, 1, 0, 0);
    smallCtx.globalCompositeOperation = 'source-over';
    smallCtx.globalAlpha = 1;
    smallCtx.filter = 'none';
    smallCtx.clearRect(0, 0, small.width, small.height);
    smallCtx.imageSmoothingEnabled = true;
    smallCtx.imageSmoothingQuality = 'high';
    try {
      drawSmall(smallCtx, small.width, small.height);
    } catch (error) {
      /* frame not ready */
    }
    dstCtx.save();
    dstCtx.globalAlpha = Math.max(0, Math.min(1, alpha));
    dstCtx.imageSmoothingEnabled = true;
    dstCtx.imageSmoothingQuality = 'high';
    try {
      dstCtx.drawImage(small, 0, 0, width, height);
    } catch (error) {
      /* not ready */
    }
    dstCtx.restore();
  }

  // Live ambilight for video and animated images. The frame is downscaled into
  // a 160px scratch canvas first: uploading a 1080p frame straight to a texture
  // needs a GPU read-back and hitches, while drawing it small costs ~1ms.
  let videoWashTimer = 0;
  let videoWashScratch = null;
  let videoWashCancelFrame = null;

  function stopVideoWash() {
    if (typeof videoWashCancelFrame === 'function') {
      try {
        videoWashCancelFrame();
      } catch (error) {
        /* already gone */
      }
    }
    if (videoWashTimer) {
      window.clearInterval(videoWashTimer);
      videoWashTimer = 0;
    }
    videoWashScratch = null;
    // The decoders are deliberately NOT stopped here: the ticker is restarted on
    // every settings change, and dropping the decoder made the animation replay
    // from its first frame, out of step with the picture. They are released when
    // the portrait changes instead (see applyWash).
  }

  // Refresh interval for the live video glow, from the quality setting.
  function washIntervalMs() {
    const fps = Math.max(4, Math.min(60, Number(ambSettings().fps) || 15));
    // 60 fps needs a 16 ms floor; the old 33 ms floor capped everything at 30.
    return Math.max(16, Math.round(1000 / fps));
  }

  /* ---------- animated pictures: own frame decoder ----------
     drawImage() of an animated <img> always yields the first frame here, so the
     ambilight of a GIF never moved. ImageDecoder (WebCodecs) gives us the real
     frames; we paint them into a small canvas at the file's own timing and let
     the wash sample that canvas instead. */
  const animatedEntries = new Map();
  // When a picture's src is assigned, the browser starts animating right away.
  // Recording that moment lets the decoder start on the same phase instead of
  // drifting a second behind on a slow device.
  const animatedAnchors = new Map();

  function animatedAnchorFor(url) {
    const at = animatedAnchors.get(animatedEntryKey(url));
    return typeof at === 'number' ? at : 0;
  }

  function animatedEntryKey(url) {
    return String(url || '').slice(-96);
  }

  function stopAnimatedEntry(key) {
    const entry = animatedEntries.get(key);
    if (!entry) return;
    window.clearTimeout(entry.timer);
    if (entry.decoder) {
      try {
        entry.decoder.close();
      } catch (error) {
        /* already closed */
      }
    }
    animatedEntries.delete(key);
  }

  function stopAllAnimatedEntries() {
    Array.from(animatedEntries.keys()).forEach(stopAnimatedEntry);
  }

  async function readAnimatedBytes(portrait, url) {
    // A custom GIF lives in IndexedDB as a blob; fetching its blob: URL from a
    // file:// page is blocked, so read the stored bytes directly.
    const mediaKey = portrait && portrait.mediaKey;
    if (mediaKey && typeof getMediaBlob === 'function') {
      try {
        const blob = await getMediaBlob(mediaKey);
        if (blob) return new Uint8Array(await blob.arrayBuffer());
      } catch (error) {
        /* fall through to the URL */
      }
    }
    const response = await fetch(url);
    return new Uint8Array(await response.arrayBuffer());
  }

  async function openAnimatedEntry(url, onReady, portrait, onFrame, anchorAt) {
    if (!window.ImageDecoder || !url) {
      return null;
    }
    const key = animatedEntryKey(url);
    const existing = animatedEntries.get(key);
    if (existing) {
      if (!existing.ok) return null;
      // The ticker was recreated (a settings change, or the resume after a
      // scroll), so it owns a fresh paint callback: adopt it instead of replaying
      // the animation from the first frame.
      existing.onFrame = onFrame;
      if (typeof onReady === 'function') onReady(existing);
      return existing;
    }
    const entry = { ok: false, canvas: null, timer: 0, decoder: null, onFrame };
    animatedEntries.set(key, entry);
    try {
      const bytes = await readAnimatedBytes(portrait, url);
      const type = (portrait && /webp$/i.test(portrait.fileName || ''))
        ? 'image/webp'
        : 'image/gif';
      const decoder = new window.ImageDecoder({ data: bytes, type });
      // tracks.ready has to resolve before selectedTrack/frameCount exist.
      if (decoder.tracks && decoder.tracks.ready) await decoder.tracks.ready;
      await decoder.completed;
      const track = decoder.tracks && decoder.tracks.selectedTrack;
      const count = track && track.frameCount ? track.frameCount : 0;
      if (count < 2) {
        decoder.close();
        return null;
      }
      const first = await decoder.decode({ frameIndex: 0 });
      const frame = first.image;
      const width = frame.displayWidth || frame.codedWidth;
      const height = frame.displayHeight || frame.codedHeight;
      if (!width || !height) {
        frame.close();
        decoder.close();
        return null;
      }
      const target = 160;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(8, Math.round((target * width) / Math.max(width, height)));
      canvas.height = Math.max(8, Math.round((canvas.width * height) / width));
      const context = canvas.getContext('2d');
      context.imageSmoothingEnabled = true;
      context.drawImage(frame, 0, 0, canvas.width, canvas.height);
      const firstDelay = frame.duration ? frame.duration / 1000 : 100;
      frame.close();
      entry.decoder = decoder;
      entry.canvas = canvas;
      entry.ok = true;
      // Debug handle: lets tooling compare the decoded frame with the glow.
      try {
        if (window.localStorage.getItem('xeno.debug') === '1') window.__animEntry = entry;
      } catch (error) {
        /* storage unavailable */
      }
      entry.frames = 0;
      // The schedule is derived from a wall clock, not from a chain of timeouts:
      // each decode costs time, and adding that to every wait let the glow fall
      // further and further behind the picture.
      // Start on the picture's own clock when we know it (never in the future).
      const now = performance.now();
      const startAt =
        typeof anchorAt === 'number' && anchorAt > 0 && anchorAt < now
          ? anchorAt
          : now;
      let elapsed = firstDelay;
      let drawn = 0;
      const step = async () => {
        if (!animatedEntries.has(key) || !entry.ok) return;
        let delay = firstDelay;
        // Which frame should be on screen right now? Skip ahead if late.
        let behind = Math.floor((performance.now() - startAt) / Math.max(40, firstDelay));
        let frameIndex = (drawn + 1) % count;
        if (behind > drawn + 1) frameIndex = behind % count;
        drawn = frameIndex;
        try {
          const result = await decoder.decode({
            frameIndex,
            completeFramesOnly: true
          });
          const image = result.image;
          context.drawImage(image, 0, 0, canvas.width, canvas.height);
          entry.frames += 1;
          // Paint the glow as soon as the picture changed, otherwise the glow
          // trails the animation by a whole frame interval or more.
          if (typeof entry.onFrame === 'function') entry.onFrame();
          if (image.duration) delay = image.duration / 1000;
          image.close();
        } catch (error) {
          /* a corrupt frame must not kill the loop */
        }
        elapsed += delay;
        const due = startAt + elapsed;
        const wait = Math.max(30, Math.min(1200, due - performance.now()));
        entry.timer = window.setTimeout(step, wait);
      };
      entry.timer = window.setTimeout(step, Math.max(40, Math.min(1200, firstDelay)));
      if (typeof onReady === 'function') onReady(entry);
      return entry;
    } catch (error) {
      stopAnimatedEntry(key);
      return null;
    }
  }

  function startLiveWash(node, renderer, source, isVideo, portrait) {
    stopVideoWash();
    if (!renderer || !source) return;
    const scratch = document.createElement('canvas');
    scratch.width = 160;
    scratch.height = 90;
    const context = scratch.getContext('2d');
    videoWashScratch = scratch;
    const washSettings = ambSettings();

    const animated = !isVideo && source.tagName === 'IMG';
    // Animated pictures are drawn from our own decoded frame canvas once it is
    // ready; until then the element itself is the source.
    let liveSource = source;
    let lastPaintAt = 0;
    // Repaint now, but never more often than the frame budget allows.
    const paintNow = () => {
      if (!videoWashScratch || document.hidden) return;
      if (washScrollPaused) return;
      const now = Date.now();
      const fps = Math.max(4, Math.min(60, Number(ambSettings().fps) || 8));
      // Respect both the requested rate and the measured cost of a compose:
      // asking for 20 fps while a compose takes 60 ms would only queue work.
      const budget = Math.max(16, Math.round(1000 / fps) - 10);
      const cost = Number(node.washComposeMs) || 0;
      // Never faster than the requested rate, never slower than a compose takes.
      const minGap = Math.max(16, Math.max(budget, Math.round(cost * 1.1)));
      if (now - lastPaintAt < minGap) return;
      lastPaintAt = now;
      const next = paint();
      if (!next) return;
      const target = washRenderers.get(node);
      if (node.washFadePending) {
        // First real frame after a switch: dissolve the previous glow out
        // instead of replacing it in one frame.
        node.washFadePending = false;
        const fadeOut = crossFadeWash(node);
        if (fadeOut) {
          target.setSettings(ambSettings());
          target.useVideo(next);
          target.render();
          fadeOut();
          return;
        }
      }
      if (!target) return;
      target.setSettings(ambSettings());
      target.useVideo(next);
      target.render();
      restoreWashSurface(node);
    };
    // A video exposes its decoded frames; composing on those (rather than on a
    // 125 ms timer) is what removes the half-beat lag between picture and glow.
    let videoFrameHandle = 0;
    let videoFrameAlive = true;
    if (isVideo && typeof source.requestVideoFrameCallback === 'function') {
      const onVideoFrame = () => {
        if (!videoFrameAlive) return;
        paintNow();
        if (videoFrameAlive) {
          videoFrameHandle = source.requestVideoFrameCallback(onVideoFrame);
        }
      };
      try {
        videoFrameHandle = source.requestVideoFrameCallback(onVideoFrame);
      } catch (error) {
        videoFrameHandle = 0;
      }
    }
    videoWashCancelFrame = () => {
      videoFrameAlive = false;
      if (videoFrameHandle && source.cancelVideoFrameCallback) {
        try {
          source.cancelVideoFrameCallback(videoFrameHandle);
        } catch (error) {
          /* already gone */
        }
      }
      videoFrameHandle = 0;
    };
    if (animated) {
      const url = source.currentSrc || source.src || '';
      openAnimatedEntry(
        url,
        (entry) => {
          liveSource = entry.canvas;
        },
        portrait,
        paintNow,
        animatedAnchorFor(url)
      ).catch(() => {
        /* fall back to the element */
      });
    }
    const paint = () => {
      const width = isVideo ? source.videoWidth : source.naturalWidth;
      const height = isVideo ? source.videoHeight : source.naturalHeight;
      if (!width || !height) return null;
      const target = 160;
      const tall = Math.max(24, Math.round((target * height) / width));
      if (scratch.height !== tall) scratch.height = tall;
      context.filter = 'none';
      try {
        context.drawImage(liveSource, 0, 0, target, tall);
      } catch (error) {
        try {
          context.drawImage(source, 0, 0, target, tall);
        } catch (error2) {
          return null;
        }
      }
      // Compose the real stack, exactly like a still picture. The old shortcut
      // (a plain colour field) ignored blur, edge, fade and curve, which is why
      // those sliders did nothing while a video was playing.
      const fresh = ambSettings();
      const layered = composeWashLayers(node, scratch, fresh, { video: true });
      if (layered) return layered;
      const { bars, manual } = barsFor(node, fresh);
      return glowFieldFor(node, scratch, node.root.clientWidth, node.root.clientHeight, {
        mode: 'view',
        noCache: true,
        edge: 48,
        falloff: true,
        spread: fresh.spread,
        accent: node.root.dataset.accent,
        crop: {
          left: manual ? Number(fresh.barsX) / 100 : (bars && bars.left) || 0,
          right: manual ? Number(fresh.barsX) / 100 : (bars && bars.right) || 0,
          top: manual ? Number(fresh.barsY) / 100 : (bars && bars.top) || 0,
          bottom: manual ? Number(fresh.barsY) / 100 : (bars && bars.bottom) || 0
        }
      });
    };

    const field = paint();
    if (!field) return;
    renderer.useVideo(field);
    renderer.render();
    markWashStage('live', node.root.dataset.portraitId);

    // A video's glow only needs a handful of updates per second: the picture
    // itself plays at full rate, and rebuilding a full 2D stack every 80 ms was
    // the most expensive thing on a phone while a video was on screen.
    videoWashTimer = window.setInterval(() => {
      if (!videoWashScratch) return;
      if (washScrollPaused) return;
      if (isVideo && (source.paused || source.ended)) return;
      if (animated && document.hidden) return;
      if (document.hidden) return;
      // The dossier is the tuning surface: the glow has to keep moving while it
      // is open, otherwise an animated picture looks frozen exactly when the
      // ambilight sliders are being judged. Other dialogs still pause it.
      const blockingDialog = Array.prototype.some.call(
        document.querySelectorAll('dialog[open]'),
        (dialog) => dialog.id !== 'science-dialog'
      );
      if (blockingDialog) return;
      const next = paint();
      if (!next) return;
      const target = washRenderers.get(node);
      if (!target) return;
      // Settings can change while the video plays, so refresh the uniforms too.
      target.setSettings(ambSettings());
      target.useVideo(next);
      target.render();
      // Animated pictures are driven by paintNow(); this is only a safety net.
      // Videos are frame-driven now; this is only a fallback.
    }, animated ? Math.max(600, washIntervalMs() * 3) : 900);
  }

  // Scrolling the dossier repaints the whole fixed backdrop; composing the glow
  // at the same time made it flash and twitch. Every gesture that can move the
  // page arms the pause, because Android throttles scroll events during a flick
  // and a scroll-only listener never hears them.
  let washScrollPaused = false;
  let washScrollTimer = 0;
  let washDeferredTimer = 0;

  function holdWashStill(ms) {
    washScrollPaused = true;
    window.clearTimeout(washScrollTimer);
    washScrollTimer = window.setTimeout(() => {
      washScrollPaused = false;
    }, ms || 240);
  }

  if (typeof window !== 'undefined' && !window.__xenoWashScrollBound) {
    window.__xenoWashScrollBound = true;
    // Capture phase: the dossier scrolls an inner panel and scroll does not
    // bubble, so a plain window listener never saw it.
    document.addEventListener('scroll', () => holdWashStill(240), true);
    // Dragging an ambilight slider is a touchmove as well. Treating it as a
    // scroll froze the glow for the whole drag, which is exactly what "tuning a
    // video is not real time" looked like on the phone.
    const onControl = (event) => {
      const target = event.target;
      if (!target || !target.closest) return false;
      return Boolean(
        target.closest('input[type="range"], [data-amb], .ambilight-settings')
      );
    };
    ['touchmove', 'wheel', 'touchstart'].forEach((type) => {
      document.addEventListener(
        type,
        (event) => {
          if (onControl(event)) return;
          holdWashStill(240);
        },
        { passive: true, capture: true }
      );
    });
    // A fling keeps the page moving after the finger is gone.
    document.addEventListener(
      'touchend',
      (event) => {
        if (onControl(event)) return;
        holdWashStill(320);
      },
      { passive: true, capture: true }
    );
  }

  const washRenderers = new WeakMap();

  function washRenderer(node) {
    const settings = ambSettings();
    if (settings.gpu === false) return null;
    // Animated pictures used to be forced onto the DOM stack (a frozen still).
    // They now use the GPU path like a video, refreshed from the live <img>.
    if (!node || !node.washGl) return null;
    if (!window.XenoWashGL || !window.XenoWashGL.isSupported()) return null;
    let renderer = washRenderers.get(node);
    if (!renderer) {
      try {
        renderer = window.XenoWashGL.createRenderer(node.washGl);
      } catch (error) {
        renderer = null;
      }
      if (!renderer) return null;
      washRenderers.set(node, renderer);
    }
    if (!renderer.ok || !renderer.available) return null;
    // Opt-in diagnostics, same switch as the scene renderer.
    try {
      if (window.localStorage.getItem('xeno.debug') === '1') {
        window.__xenoWash = renderer;
      }
    } catch (error) {
      /* storage can be unavailable */
    }
    return renderer;
  }

  // Instant glow: the colour field is built from the already-decoded picture and
  // uploaded straight to the pass-through shader. The exact layered compose then
  // replaces it a frame later, so a station switch never leaves the previous
  // planet's glow on screen for the duration of the 2D work.
  // Copy the current wash canvas into a throwaway layer, then fade that layer
  // out while the new texture is already on screen. Without this the preview and
  // the exact composition replaced each other in a single frame.
  // Undo the reveal-time tint: the real texture is on screen now.
  function restoreWashSurface(node) {
    if (!node || !node.wash || !node.washGl) return;
    node.washGl.style.opacity = '';
    node.wash.style.backgroundColor = '';
  }

  function crossFadeWash(node) {
    const gl = node && node.washGl;
    const wash = node && node.wash;
    if (!gl || !wash || !gl.width || !gl.height) {
      return null;
    }
    let clone = node.washFadeClone;
    if (!clone) {
      clone = document.createElement('canvas');
      clone.className = 'portrait__wash-fade';
      clone.setAttribute('aria-hidden', 'true');
      node.washFadeClone = clone;
      wash.appendChild(clone);
    }
    clone.width = gl.width;
    clone.height = gl.height;
    const context = clone.getContext('2d');
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, clone.width, clone.height);
    try {
      context.drawImage(gl, 0, 0);
    } catch (error) {
      return null;
    }
    clone.style.transition = 'none';
    clone.style.opacity = '1';
    return () => {
      window.requestAnimationFrame(() => {
        clone.style.transition = 'opacity 180ms ease-out';
        clone.style.opacity = '0';
      });
    };
  }

  // Compose a still picture's glow BEFORE the picture is revealed: the swap then
  // lands on an already finished texture, so there is no black edge and no need
  // for a placeholder of any kind.
  function primeStaticWash(node, portrait) {
    if (!node || !portrait || portrait.animated || portrait.type === 'video') {
      return false;
    }
    const image = node.image;
    if (!image || !image.complete || !image.naturalWidth) {
      return false;
    }
    const renderer = washRenderer(node);
    if (!renderer) return false;
    const host = node.root.parentElement || document.documentElement;
    const viewW = Math.max(1, host.clientWidth || window.innerWidth);
    const viewH = Math.max(1, host.clientHeight || window.innerHeight);
    node.root.dataset.portraitId = portrait.id || '';
    node.root.dataset.glowUrl = portrait.glow || '';
    let composed = null;
    try {
      composed = composeWashLayers(node, image, ambSettings(), {
        viewW,
        viewH
      });
    } catch (error) {
      composed = null;
    }
    if (!composed) {
      return false;
    }
    try {
      renderer.setSettings(ambSettings());
      renderer.useVideo(composed);
      renderer.render();
    } catch (error) {
      return false;
    }
    node.washPrimedId = portrait.id || '';
    node.washPrimedCanvas = composed;
    return true;
  }

  function previewWash(node, source, settings, portrait, force) {
    if (!node || !node.root || !node.wash || !source) return null;
    // A compose under ~8 ms means it came back from the cache; showing the
    // preview first only produces a visible swap a moment later. Not so when the
    // caller already blanked the canvas: then a preview is the only thing that
    // stops the edges from going black until the exact composition lands.
    if (
      !force &&
      Number(node.washComposeMs) > 0 &&
      Number(node.washComposeMs) < 8
    ) {
      return null;
    }
    if (node.root.dataset.animatedWash === '1') return null;
    const renderer = washRenderer(node);
    if (!renderer) return null;
    const viewW = Math.max(1, node.root.clientWidth);
    const viewH = Math.max(1, node.root.clientHeight);
    if (!viewW || !viewH) return null;
    // barsFor() reads the .is-video class, which still describes the PREVIOUS
    // station at preview time. Deciding from the portrait itself keeps a video's
    // crop from being painted onto the next planet's picture.
    const isVideoPortrait = Boolean(
      portrait && (portrait.type === 'video' || source.tagName === 'VIDEO')
    );
    const bars = isVideoPortrait
      ? videoBars.get(node.root.dataset.portraitId || '')
      : null;
    const manual = isVideoPortrait && manualBarsActive(settings);
    // 'frame' is the plugin behaviour, so the instant frame comes from the frame
    // too; 'field' uses the silhouette-free colour field.
    const frameMode = settings.source !== 'field';
    const field = frameMode
      ? null
      : glowFieldFor(node, source, viewW, viewH, {
          mode: 'view',
          noCache: source.tagName === 'VIDEO',
          edge: 64,
          falloff: source.tagName === 'VIDEO',
          spread: settings.spread,
          baked: portrait && portrait.glow ? bakedGlowImage(portrait.glow) : null,
          accent: node.root.dataset.accent,
          crop: {
            left: manual ? Number(settings.barsX) / 100 : (bars && bars.left) || 0,
            right: manual ? Number(settings.barsX) / 100 : (bars && bars.right) || 0,
            top: manual ? Number(settings.barsY) / 100 : (bars && bars.top) || 0,
            bottom: manual ? Number(settings.barsY) / 100 : (bars && bars.bottom) || 0
          }
        });
    if (!frameMode && !field) return null;
    node.wash.classList.add('is-gpu');
    if (node.washGl) node.washGl.hidden = false;
    renderer.resize(viewW, viewH, washScale());
    renderer.setSettings(settings);
    // Preview the same black base the exact compose will produce, so the instant
    // frame does not read as a full-screen blurred picture.
    renderer.useVideo(
      frameMode
        ? previewFrameSheet(node, source, viewW, viewH)
        : previewSheet(node, field, viewW, viewH)
    );
    renderer.render();
    markWashStage('preview', node.root.dataset.portraitId);
    node.wash.style.backgroundImage = 'none';
    return frameMode ? node.previewSheet : field;
  }

  // Frame mode: black + the picture scaled slightly past its box, dimmed. This
  // is what the layer stack will look like once it is composed.
  function previewFrameSheet(node, source, viewW, viewH) {
    const ratio = Math.min(1, 900 / Math.max(viewW, viewH));
    const width = Math.max(2, Math.round(viewW * ratio));
    const height = Math.max(2, Math.round(viewH * ratio));
    let canvas = node.previewFrame;
    if (!canvas) {
      canvas = document.createElement('canvas');
      node.previewFrame = canvas;
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    const css = getComputedStyle(node.root);
    const num = (name, fallback) => {
      const value = parseFloat(css.getPropertyValue(name));
      return Number.isFinite(value) ? value : fallback;
    };
    const boxX = num('--stage-x', 0) * ratio;
    const boxY = num('--stage-y', 0) * ratio;
    const boxW = Math.max(2, num('--stage-w', viewW) * ratio);
    const boxH = Math.max(2, num('--stage-h', viewH) * ratio);
    const grow = 1.06;
    ctx.globalAlpha = 0.55;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try {
      ctx.drawImage(
        source,
        boxX - (boxW * (grow - 1)) / 2,
        boxY - (boxH * (grow - 1)) / 2,
        boxW * grow,
        boxH * grow
      );
    } catch (error) {
      /* not ready: black alone is fine for one frame */
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  // Flat accent + the colour field at low alpha: one cheap canvas, reused.
  function previewSheet(node, field, viewW, viewH) {    const ratio = Math.min(1, 900 / Math.max(viewW, viewH));
    const width = Math.max(2, Math.round(viewW * ratio));
    const height = Math.max(2, Math.round(viewH * ratio));
    let canvas = node.previewSheet;
    if (!canvas) {
      canvas = document.createElement('canvas');
      node.previewSheet = canvas;
    }
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext('2d');
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    ctx.globalAlpha = 0.5;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try {
      ctx.drawImage(field, 0, 0, width, height);
    } catch (error) {
      /* field not ready: the flat colour alone is fine for one frame */
    }
    ctx.globalAlpha = 1;
    return canvas;
  }

  function ensureStage() {
    if (stage && stage.root && document.body.contains(stage.root)) return stage;
    const root = document.getElementById('portrait');
    if (!root) return null;
    const washHost = root.querySelector('.portrait__wash');
    const buffers = washHost
      ? Array.from(washHost.querySelectorAll('.portrait__wash-media'))
      : [];
    stage = {
      root,
      wash: washHost,
      washGl: root.querySelector('.portrait__wash-gl'),
      washBuffers: buffers,
      washActive: 0,
      washSource: '',
      washMedia: buffers[0] || root.querySelector('.portrait__wash-media'),
      image: root.querySelector('.portrait__photo img'),
      video: root.querySelector('.portrait__photo video')
    };
    if (stage.image && stage.image.dataset.layoutBound !== '1') {
      stage.image.dataset.layoutBound = '1';
      stage.image.addEventListener('load', () => layoutStage(stage));
    }
    if (stage.video && stage.video.dataset.layoutBound !== '1') {
      stage.video.dataset.layoutBound = '1';
      stage.video.addEventListener('loadedmetadata', () => layoutStage(stage));
      stage.video.addEventListener('error', () => {
        // A broken video must not leave the particle loop paused for good: the
        // paused state is a video-only optimisation, and there is no video now.
        if (window.XenoApp && window.XenoApp.setVideoAtmosphere) {
          window.XenoApp.setVideoAtmosphere(false);
        }
        if (window.XenoApp && window.XenoApp.showToast) {
          window.XenoApp.showToast(
            t(
              'portrait.videoUnsupported',
              '此视频编码无法播放，后续将接入原生 FFmpeg 解码'
            )
          );
        }
      });
      // Some codecs fail silently (no error event, just "never ready"). Treat a
      // video that still has no frame after a few seconds as unavailable.
      stage.video.addEventListener('loadeddata', () => {
        if (stage.video) delete stage.video.dataset.resumeWatchdog;
      });
    }
    applyAmbilightVars(stage.root);
    return stage;
  }

  // Video ambilight used to be built from extra <video> clones: up to four
  // simultaneous decoders for one picture. One still frame in a 96px canvas is
  // enough for a blurred backdrop and costs nothing after the first capture.
  const videoFrames = new Map();
  // Detected letterbox bars per video portrait (fractions of the frame).
  const videoBars = new Map();

  // Ported from the plugin's bar detection, but one shot per video instead of
  // per frame: scan the captured still for near-uniform dark rows/columns.
  function detectBars(context, width, height) {
    const data = context.getImageData(0, 0, width, height).data;
    const rowDark = (y) => {
      let min = 255;
      let max = 0;
      let sum = 0;
      for (let x = 0; x < width; x += 1) {
        const i = (y * width + x) * 4;
        const v = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
      }
      return sum / width < 0.085 && max - min < 0.05;
    };
    const colDark = (x) => {
      let min = 255;
      let max = 0;
      let sum = 0;
      for (let y = 0; y < height; y += 1) {
        const i = (y * width + x) * 4;
        const v = (data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114) / 255;
        if (v < min) min = v;
        if (v > max) max = v;
        sum += v;
      }
      return sum / height < 0.085 && max - min < 0.05;
    };
    const limitY = Math.floor(height * 0.4);
    const limitX = Math.floor(width * 0.4);
    let top = 0;
    while (top < limitY && rowDark(top)) top += 1;
    let bottom = 0;
    while (bottom < limitY && rowDark(height - 1 - bottom)) bottom += 1;
    let left = 0;
    while (left < limitX && colDark(left)) left += 1;
    let right = 0;
    while (right < limitX && colDark(width - 1 - right)) right += 1;
    if (top + bottom > height * 0.6 || left + right > width * 0.6) {
      return null;
    }
    if (top + bottom + left + right === 0) return null;
    return {
      top: top / height,
      bottom: bottom / height,
      left: left / width,
      right: right / width
    };
  }

  function captureVideoFrame(video, key, expectedSrc) {
    if (!video || !key) return '';
    if (videoFrames.has(key)) return videoFrames.get(key);
    if (video.readyState < 2 || !video.videoWidth) return '';
    // The element still holds the previous planet's video for a moment after a
    // switch; capturing then would cache that frame under the new portrait.
    if (expectedSrc && video.currentSrc && video.currentSrc !== expectedSrc) {
      return '';
    }
    try {
      const width = 96;
      const height = Math.max(
        24,
        Math.round((width * (video.videoHeight || 9)) / (video.videoWidth || 16))
      );
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      // Sample the raw frame first (the blur below would hide the bars).
      context.drawImage(video, 0, 0, width, height);
      if (!videoBars.has(key)) {
        let bars = null;
        try {
          bars = detectBars(context, width, height);
        } catch (error) {
          bars = null;
        }
        videoBars.set(key, bars || { top: 0, bottom: 0, left: 0, right: 0 });
        if (bars) {
          // Show the detected values on the sliders, unless the user overrode them.
          const settings = ambSettings();
          if (!settings.barsManual) {
            const y = Math.round(((bars.top + bars.bottom) / 2) * 200) / 2;
            const x = Math.round(((bars.left + bars.right) / 2) * 200) / 2;
            if (y !== Number(settings.barsY) || x !== Number(settings.barsX)) {
              writeAmbSettings(Object.assign({}, settings, { barsY: y, barsX: x }));
              const holder = document.querySelector('.portrait-picker');
              if (holder && holder.getAttribute('data-location')) {
                renderPicker(holder, holder.getAttribute('data-location'));
              }
            }
          }
        }
      }
      context.clearRect(0, 0, width, height);
      // A blur at this size costs almost nothing and saves a full-screen blur.
      context.filter = 'blur(5px)';
      context.drawImage(video, 0, 0, width, height);
      const url = canvas.toDataURL('image/jpeg', 0.7);
      videoFrames.set(key, url);
      if (videoFrames.size > 12) {
        videoFrames.delete(videoFrames.keys().next().value);
      }
      return url;
    } catch (error) {
      return '';
    }
  }

  // Animated GIF/WebP portraits must not be decoded once per ambilight layer:
  // that turned into a dozen decoders and made the whole strip flicker. One
  // still (first frame) is captured and reused by the wash and the thumbnails.
  const stillPending = new Set();

  function stillForAnimated(portrait) {
    const key = portrait.id || portrait.src;
    if (videoFrames.has(key)) return videoFrames.get(key);
    if (stillPending.has(key)) return '';
    stillPending.add(key);
    const image = new Image();
    image.onload = () => {
      try {
        const width = 96;
        const height = Math.max(
          24,
          Math.round((width * (image.naturalHeight || 9)) / (image.naturalWidth || 16))
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const context = canvas.getContext('2d');
        context.drawImage(image, 0, 0, width, height);
        videoFrames.set(key, canvas.toDataURL('image/jpeg', 0.7));
        emit();
        const holder = document.querySelector('.portrait-picker');
        if (holder && holder.getAttribute('data-location')) {
          renderPicker(holder, holder.getAttribute('data-location'));
        }
        if (washRebuilder) washRebuilder();
      } catch (error) {
        /* tainted or undrawable: fall back to the animated source */
      }
      stillPending.delete(key);
    };
    image.onerror = () => stillPending.delete(key);
    image.src = portrait.src;
    return '';
  }
  // Re-samples the live video and updates the crop when the bars changed. The
  // first detection runs in captureVideoFrame; this keeps it honest while the
  // video plays (black bars appearing later, or a different scene).
  function redetectBars(node, key) {
    const video = node && node.video;
    if (!video || video.readyState < 2 || !video.videoWidth) return;
    const width = 96;
    const height = Math.max(
      24,
      Math.round((width * video.videoHeight) / video.videoWidth)
    );
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    try {
      context.drawImage(video, 0, 0, width, height);
      const next = detectBars(context, width, height) || {
        top: 0,
        bottom: 0,
        left: 0,
        right: 0
      };
      const prev = videoBars.get(key);
      videoBars.set(key, next);
      const delta = prev
        ? Math.abs(prev.top - next.top) +
          Math.abs(prev.bottom - next.bottom) +
          Math.abs(prev.left - next.left) +
          Math.abs(prev.right - next.right)
        : 1;
      if (delta <= 0.02) return;
      const settings = ambSettings();
      if (!manualBarsActive(settings)) {
        const y = Math.round(((next.top + next.bottom) / 2) * 200) / 2;
        const x = Math.round(((next.left + next.right) / 2) * 200) / 2;
        writeAmbSettings(Object.assign({}, settings, { barsY: y, barsX: x }));
        const holder = document.querySelector('.portrait-picker');
        if (holder && holder.getAttribute('data-location')) {
          renderPicker(holder, holder.getAttribute('data-location'));
        }
      }
      layoutStage(node);
    } catch (error) {
      /* frame not drawable yet */
    }
  }
  function preloadVideo(src) {
    return new Promise((resolve) => {
      const video = document.createElement('video');
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        const size = {
          width: video.videoWidth || 0,
          height: video.videoHeight || 0
        };
        video.removeAttribute('src');
        video.load();
        resolve(size);
      };
      video.preload = 'metadata';
      video.muted = true;
      video.playsInline = true;
      video.onloadedmetadata = done;
      video.onerror = done;
      window.setTimeout(done, 4000);
      video.src = src;
    });
  }

  const cachedVideoUrls = new Map();
  const cachedVideoPending = new Map();

  function blobUrlForCachedVideo(src) {
    if (cachedVideoUrls.has(src)) return Promise.resolve(cachedVideoUrls.get(src));
    if (cachedVideoPending.has(src)) return cachedVideoPending.get(src);
    const job = fetch(src)
      .then((response) => (response.ok ? response.blob() : null))
      .then((blob) => {
        if (!blob) return '';
        const url = URL.createObjectURL(blob);
        cachedVideoUrls.set(src, url);
        return url;
      })
      .catch(() => '')
      .finally(() => cachedVideoPending.delete(src));
    cachedVideoPending.set(src, job);
    return job;
  }

  function preloadImage(src) {
    return new Promise((resolve) => {
      const image = new Image();
      // The element is handed back so the caller can size the box from the NEW
      // picture before it is swapped in: reading naturalWidth off the visible
      // <img> right after setting src still reported the previous picture.
      const done = () => resolve(image);
      image.onload = () => {
        if (image.decode) image.decode().then(done, done);
        else done();
      };
      image.onerror = done;
      image.src = src;
    });
  }

  function syncStage(location) {
    const node = ensureStage();
    if (!node) return;
    const locationId = (location && location.id) || '';
    let portrait = resolve(locationId);

    if (!portrait) {
      const token = ++stageToken;
      washRebuilder = null;
      stopVideoWash();
      node.root.dataset.glowUrl = '';
      if (window.XenoApp && window.XenoApp.setVideoAtmosphere) {
        window.XenoApp.setVideoAtmosphere(false);
      }
      updateCover(false);
      node.root.classList.remove('is-on');
      document.body.classList.remove('has-portrait');
      if (node.video) node.video.pause();
      if (node.washMedia) {
        node.washMedia.hidden = true;
        node.washMedia.innerHTML = '';
      }
      if (node.wash) node.wash.classList.remove('is-gpu');
      if (node.washGl) node.washGl.hidden = true;
      window.setTimeout(() => {
        if (token === stageToken) node.root.setAttribute('hidden', '');
      }, 700);
      return;
    }

    const accent = portrait.accent || '#7d8590';
    const token = ++stageToken;
    const previousPortrait = node.root.dataset.portraitId || '';
    // The stage is hidden while a station has no picture, but the portrait id is
    // still the previous one. Returning then looked like "same portrait, nothing
    // changed" and the glow was never recomposed: the leftover preview (a flat
    // accent field) stayed on screen until the next input event.
    const returningFromEmpty =
      !previousPortrait || node.root.hasAttribute('hidden');
    const portraitChanged =
      returningFromEmpty || previousPortrait !== (portrait.id || '');
    // Bring the stage back right away: the old frame is still in the <img> and
    // covers the gap while the new picture decodes.
    if (returningFromEmpty) {
      document.body.classList.add('has-portrait');
      node.root.removeAttribute('hidden');
      window.requestAnimationFrame(() => {
        if (token !== stageToken) return;
        node.root.classList.add('is-on');
      });
    }
    // A different picture means the old decoded frames are worthless.
    if (portraitChanged) stopAllAnimatedEntries();
    node.root.dataset.portraitId = portrait.id || '';
    node.root.dataset.glowUrl = portrait.glow || '';
    // Animated portraits render their glow with the DOM stack instead of WebGL.
    node.root.dataset.animatedWash = portrait.animated ? '1' : '';
    applyAmbilightVars(node.root);
    updateCover(true);
    node.root.style.setProperty('--photo-accent', accent);
    node.root.style.setProperty('--photo-glow', accent);
    node.root.dataset.accent = accent;
    document.documentElement.style.setProperty('--photo-accent', accent);

    const isVideo = portrait.type === 'video';
    if (window.XenoApp && window.XenoApp.setVideoAtmosphere) {
      window.XenoApp.setVideoAtmosphere(isVideo);
    }
    if (isVideo) {
      // Watchdog: a video that never produces a frame (unsupported codec, blocked
      // autoplay, dead URL) would otherwise keep the particle loop paused.
      window.setTimeout(() => {
        if (token !== stageToken) return;
        if (node.video && node.video.readyState >= 2) return;
        if (window.XenoApp && window.XenoApp.setVideoAtmosphere) {
          window.XenoApp.setVideoAtmosphere(false);
        }
      }, 5000);
    }
    // Leaving a video: drop the live texture immediately, before the (async)
    // preload for the next portrait runs. Otherwise an early return in
    // applyWash left the previous planet's video frame on screen.
    if (!isVideo) {
      stopVideoWash();
      // The animated player is stopped by applyWash, which knows whether the new
      // portrait is the same animation. Stopping it here restarted the decoder on
      // every settings change.
      // The previous texture is intentionally kept: applyWash replaces it as soon
      // as the new picture is composed, and clearing it here left the stage blank
      // for the whole first compose (2-3 s on a phone).
    }
    const activeMedia = isVideo ? node.video : node.image;
    const sourceChanged =
      !activeMedia || activeMedia.getAttribute('src') !== portrait.src;

    const clearWashMedia = () => {
      if (!node.washMedia) return;
      node.washMedia.hidden = true;
      node.washMedia.innerHTML = '';
    };

    const applyWash = () => {
      if (!node.wash || !node.washMedia) return;
      // Never rebuild the whole backdrop while the page is moving: the compositor
      // is busy and the swap reads as a flash. Re-run once the gesture settles.
      if (washScrollPaused) {
        window.clearTimeout(washDeferredTimer);
        washDeferredTimer = window.setTimeout(() => {
          if (washRebuilder) washRebuilder();
        }, 280);
        return;
      }
      // A new portrait or a changed setting deserves the full layer stack. The
      // budget below only exists to keep live video frames cheap, and it used to
      // decay permanently: once it hit the floor, spread and edge stopped
      // responding until the app was restarted.
      const stamp = node.root.dataset.portraitId || '';
      const settingsStamp = [
        ambSettings().edge,
        ambSettings().spread,
        ambSettings().blur,
        ambSettings().fade,
        ambSettings().curve,
        ambSettings().source
      ].join('|');
      if (stamp !== node.washBudgetPortrait || settingsStamp !== node.washBudgetSettings) {
        node.washBudgetPortrait = stamp;
        node.washBudgetSettings = settingsStamp;
        node.washLayerBudget = 0;
        // The cached composition was built with the OLD layer budget, so it has
        // to go too: a stale entry kept serving the degraded picture forever.
        washComposeCache.clear();
      }
      // Register before the GPU branch returns: otherwise slider changes never
      // reach the renderer (the assignment at the end is DOM-only).
      washRebuilder = applyWash;
      const settings = ambSettings();
      const edge = Math.max(0.5, Number(settings.edge));
      const spread = Math.max(0, Number(settings.spread));

      // Ported from youtube-ambilight (ambientlight.js):
      //   levels  = max(2, round(spread / edge) + innerStrength + 1)
      //   scale(i)= 1 + (edge / 100) * (i - innerStrength)
      const innerStrength = 2;
      const isPhone =
        window.matchMedia && window.matchMedia('(max-width: 700px)').matches;
      // Same layer budget on every platform now that the GPU canvas is the
      // default renderer; the slimmer stack is only a drag-time fallback.
      // The DOM path scales every clone with a CSS blur, so a phone that falls
      // back to it (GPU rendering switched off) must never build a big stack:
      // 30+ blurred layers took longer than a second to paint.
      const gpuActive = Boolean(washRenderer(node));
      const maxLayers = gpuActive
        ? tuningActive && isPhone
          ? 6
          : 16
        : isPhone
          ? 6
          : 10;
      const levels = Math.min(
        maxLayers,
        Math.max(2, Math.round(spread / edge) + innerStrength + 1)
      );
      // Plugin step: edge / 100 (ambientlight.js:2541).
      const scaleStep = Math.max(0, edge) / 100;

      // No GPU: drop back to the layered DOM path.
      stopVideoWash();
      if (node.wash.classList.contains('is-gpu')) {
        node.wash.classList.remove('is-gpu');
        if (node.washGl) node.washGl.hidden = true;
      }

      // A video is decoded exactly once. Its ambilight is a single captured
      // still, so the backdrop never spawns extra decoders.
      let washSource = portrait.src;
      if (!isVideo && portrait.animated) {
        // DOM fallback only: keep the still for the thumbnail path, but the
        // backdrop itself is the colour field built from one decoded frame.
        washSource = stillForAnimated(portrait) || washSource;
      }
      if (isVideo) {
        washSource = captureVideoFrame(node.video, portrait.id || portrait.src, portrait.src);
        if (washSource) {
          // The first frame may just have revealed the bars: apply them now
          // instead of waiting for the next unrelated layout pass.
          layoutStage(node);
        }
        if (!washSource) {
          // A file:// video can taint the capture canvas, so no still exists.
          // The GPU path can still draw the live frame (or a solid accent field
          // if that is tainted too) and must not be blocked by the still.
          const liveRenderer = washRenderer(node);
          if (liveRenderer && node.video && node.video.readyState >= 2) {
            node.wash.classList.add('is-gpu');
            if (node.washGl) node.washGl.hidden = false;
            liveRenderer.resize(
              node.root.clientWidth,
              node.root.clientHeight,
              washScale()
            );
            liveRenderer.setSettings(settings);
            startLiveWash(node, liveRenderer, node.video, true);
            node.wash.style.backgroundImage = 'none';
            return;
          }
          // No frame yet: keep whatever is on screen instead of blanking it.
          node.wash.style.backgroundImage = 'none';
          if (node.video && node.video.dataset.frameWait !== '1') {
            node.video.dataset.frameWait = '1';
            node.video.addEventListener(
              'loadeddata',
              () => {
                delete node.video.dataset.frameWait;
                applyWash();
              },
              { once: true }
            );
          }
          return;
        }
      }

      const wasVideo = node.root.classList.contains('is-video');
      node.root.classList.toggle('is-video', isVideo);
      if (wasVideo !== Boolean(isVideo)) {
        applyAmbilightVars(node.root, { video: isVideo });
      }

      // GPU path: the layered stack is composed offline on a 2D canvas (same
      // layer maths as the plugin), then shown by a pass-through shader.
      const renderer = washRenderer(node);
      if (renderer) {
        node.wash.classList.add('is-gpu');
        if (node.washGl) node.washGl.hidden = false;
        node.washTint = portrait.accent || node.washTint || 'rgba(0,0,0,0)';
        renderer.resize(node.root.clientWidth, node.root.clientHeight, washScale());
        renderer.setSettings(settings);
        if (
          !isVideo &&
          node.washPrimedCanvas &&
          node.washPrimedId === (portrait.id || '')
        ) {
          // Already composed before the picture was shown: reuse it instead of
          // recomposing, otherwise the glow lands a beat late.
          renderer.resize(
            node.root.clientWidth,
            node.root.clientHeight,
            washScale()
          );
          renderer.setSettings(ambSettings());
          renderer.useVideo(node.washPrimedCanvas);
          renderer.render();
          markWashStage('composed', node.root.dataset.portraitId);
          node.wash.style.backgroundImage = 'none';
          // Drop the primed frame only after the switch has settled: the first
          // upload can land on a canvas that is not visible yet, and the retries
          // in reveal() need the texture. Later rebuilds (sliders) then compose
          // normally again.
          const primedRelease = node.washPrimedCanvas;
          window.setTimeout(() => {
            if (node.washPrimedCanvas === primedRelease) {
              node.washPrimedCanvas = null;
            }
          }, 800);
          return;
        }
        if (isVideo && node.video) {
          startLiveWash(node, renderer, node.video, true);
        } else if (portrait.animated && node.image) {
          // The <img> keeps decoding; sampling it at a low rate gives the glow
          // the same motion without a second decoder.
          startLiveWash(node, renderer, node.image, false, portrait);
        } else {
          // Animated pictures deliberately use a static backdrop: the picture
          // itself keeps playing, the glow is composed once from its current
          // frame (no decoder running behind the scenes).
          stopVideoWash();
          const viewW = node.root.clientWidth;
          const viewH = node.root.clientHeight;
          const { bars, manual } = barsFor(node, settings);
          const crop = {
            left: manual ? Number(settings.barsX) / 100 : (bars && bars.left) || 0,
            right: manual ? Number(settings.barsX) / 100 : (bars && bars.right) || 0,
            top: manual ? Number(settings.barsY) / 100 : (bars && bars.top) || 0,
            bottom: manual ? Number(settings.barsY) / 100 : (bars && bars.bottom) || 0
          };
          let composed = null;
          try {
            composed = composeWashLayers(node, node.image, settings);
          } catch (error) {
            composed = null;
          }
          if (!composed) {
            // The 2D compose can fail on an undecodable frame. A direct colour
            // field still covers the page instead of showing the old picture.
            composed = glowFieldFor(node, node.image, viewW, viewH, {
              mode: 'view',
              crop,
              small: true,
              baked: bakedGlowImage(node.root.dataset.glowUrl || ''),
              accent: node.root.dataset.accent || accent
            });
          }
          if (composed) {
            // Snapshot what is on screen (the preview) and fade it out over the
            // final composite: swapping textures in one frame read as a flash.
            // The fade layer is a snapshot of the PREVIOUS station's glow. Its
            // coverage differs from the new one, so fading it out reads as the
            // edge layer shrinking. Only cross-fade within the same picture.
            const fade = portraitChanged ? null : crossFadeWash(node);
            renderer.useVideo(composed);
            renderer.render();
            if (fade) fade();
            restoreWashSurface(node);
            markWashStage('composed', node.root.dataset.portraitId);
          }
        }
        node.wash.style.backgroundImage = 'none';
        return;
      }

      // DOM fallback: the clones are the opaque colour field, never the picture
      // itself. That is what keeps a large planet from leaving a silhouette on
      // the no-WebGL path as well.
      const bakedUrl = node.root.dataset.glowUrl || '';
      const fieldSource =
        isVideo && node.video && node.video.readyState >= 2 ? node.video : node.image;
      if (bakedUrl) {
        // Use the baked JPEG directly. Converting it through a canvas and
        // toDataURL() fails on file:// because drawing the local image taints
        // the canvas; an <img> clone can show the same file without readback.
        washSource = bakedUrl;
      } else if (fieldSource) {
        const { bars, manual } = barsFor(node, settings);
        const field = glowFieldFor(
          node,
          fieldSource,
          node.root.clientWidth,
          node.root.clientHeight,
          {
            mode: 'content',
            crop: {
              left: manual ? Number(settings.barsX) / 100 : (bars && bars.left) || 0,
              right: manual ? Number(settings.barsX) / 100 : (bars && bars.right) || 0,
              top: manual ? Number(settings.barsY) / 100 : (bars && bars.top) || 0,
              bottom: manual ? Number(settings.barsY) / 100 : (bars && bars.bottom) || 0
            },
            small: true,
            baked: bakedGlowImage(node.root.dataset.glowUrl || ''),
            accent: node.root.dataset.accent || portrait.accent
          }
        );
        if (field) {
          try {
            if (!isVideo && glowFieldDataUrlCache.has(field)) {
              washSource = glowFieldDataUrlCache.get(field);
            } else {
              const url = field.toDataURL('image/jpeg', 0.82);
              if (!isVideo) glowFieldDataUrlCache.set(field, url);
              washSource = url;
            }
          } catch (error) {
            /* a tainted canvas keeps the original source */
          }
        }
      }

      // Spread fade (plugin: spreadFadeStart / spreadFadeCurve): the outer
      // layers fade out instead of ending in a visible rim.
      const fadeStart = Math.max(0, Math.min(100, Number(settings.fade))) / 100;
      const curve = Math.max(1, Math.min(100, Number(settings.curve) || 35));

      const stack = [];
      for (let index = 0; index < levels; index += 1) {
        const position = index - innerStrength;
        const scale = 1 + scaleStep * position;
        if (scale <= 0.35) continue; // a collapsed layer would paint nothing
        let alpha = 1;
        if (position > 0 && outerSteps > 0) {
          const t = position / outerSteps;
          if (t > fadeStart) {
            const k = (t - fadeStart) / Math.max(0.001, 1 - fadeStart);
            alpha = Math.pow(Math.max(0, 1 - k), 100 / curve);
          }
        }
        stack.push({ scale, alpha });
      }
      // The plugin prepends its layers, so the most zoomed-out one sits on top
      // and the bigger ones peek out around it. Keep the same order.
      stack.sort((a, b) => b.scale - a.scale);

      // Two buffers: the new source fills the hidden one, decodes, then the
      // pair cross-fades. Same-source rebuilds (slider drags) update in place.
      const buffers =
        node.washBuffers && node.washBuffers.length
          ? node.washBuffers
          : [node.washMedia];
      const activeIndex = Math.min(node.washActive || 0, buffers.length - 1);
      const active = buffers[activeIndex] || node.washMedia;
      const sameSource = node.washSource === washSource;

      const fill = (group, limit) => {
        const layers = group.querySelectorAll('.portrait__wash-clone');
        const count = Math.min(stack.length, limit || stack.length);
        for (let index = 0; index < count; index += 1) {
          const layer = stack[index];
          let clone = layers[index];
          if (!clone) {
            clone = document.createElement('img');
            clone.className = 'portrait__wash-clone';
            clone.alt = '';
            clone.decoding = 'async';
            group.appendChild(clone);
          }
          if (clone.getAttribute('src') !== washSource) {
            clone.setAttribute('src', washSource);
          }
          clone.style.display = '';
          clone.style.transform = `scale(${layer.scale.toFixed(4)})`;
          clone.style.opacity = String(Math.max(0, Math.min(1, layer.alpha)));
        }
        for (let index = count; index < layers.length; index += 1) {
          layers[index].style.display = 'none';
        }
        group.hidden = stack.length === 0;
        return group;
      };

      if (sameSource || buffers.length < 2) {
        fill(active);
        node.washSource = washSource;
        node.wash.style.backgroundImage = 'none';
        markWashStage('dom', node.root.dataset.portraitId);
        return;
      }

      const nextIndex = activeIndex === 0 ? 1 : 0;
      const next = buffers[nextIndex];
      // Phones cannot composite two full stacks at 60fps. While the old buffer
      // fades out its outer layers are invisible anyway, so keep only the
      // biggest one; that 67ms frame is what read as a flash.
      if (isPhone) {
        const oldLayers = active.querySelectorAll('.portrait__wash-clone');
        for (let index = 1; index < oldLayers.length; index += 1) {
          oldLayers[index].style.display = 'none';
        }
      }
      next.style.opacity = '0';
      next.hidden = false;
      fill(next, isPhone ? 3 : stack.length);
      const pending = Array.from(next.querySelectorAll('.portrait__wash-clone')).map(
        (img) => (img.decode ? img.decode().catch(() => {}) : Promise.resolve())
      );
      Promise.all(pending).then(() => {
        window.requestAnimationFrame(() => {
          next.style.opacity = '1';
          active.style.opacity = '0';
          node.washActive = nextIndex;
          node.washMedia = next;
          node.washSource = washSource;
          node.wash.style.backgroundImage = 'none';
          window.setTimeout(() => {
            if (node.washActive !== nextIndex) return;
            active.hidden = true;
            active.style.opacity = '1';
            // Restore the full stack now that the fade is over.
            if (isPhone && washRebuilder) washRebuilder();
          }, 260);
        });
      });
    };
    // Slider drags must rebuild this stack live, not only on a station change.
    washRebuilder = applyWash;

    const showMainMedia = (metrics) => {
      if (isVideo) {
        node.image.hidden = true;
        node.video.hidden = false;
        // The video has no field until its first frame decodes. Blank the
        // previous station's glow now instead of leaving the wrong planet
        // visible under the new video.
        if (portraitChanged) {
          const videoRenderer = washRenderer(node);
          if (videoRenderer) videoRenderer.clear();
        }
        // Box first, then source: the metadata preload already told us the new
        // size, so the old frame is never stretched into the new box for a frame.
        layoutStage(node, metrics);
        if (node.video.getAttribute('src') !== portrait.src) {
          node.video.setAttribute('src', portrait.src);
        }
        node.video.muted = !soundEnabled();
        node.video.volume = soundVolume();
        node.video.loop = true;
        node.video.playsInline = true;
        node.video.preload = 'metadata';
        node.video.disablePictureInPicture = true;
        if (node.video.dataset.barsWatch !== '1') {
          node.video.dataset.barsWatch = '1';
          let lastCheck = 0;
          node.video.addEventListener('timeupdate', () => {
            const now = Date.now();
            if (now - lastCheck < 1200) return;
            lastCheck = now;
            if (manualBarsActive(ambSettings())) return;
            redetectBars(node, node.root.dataset.portraitId || '');
          });
        }
        if (node.video.paused) {
          const started = node.video.play();
          if (started && typeof started.catch === 'function') {
            started.catch((error) => {
              // Autoplay or codec refusal must be visible, not swallowed.
              if (error && error.name === 'AbortError') return;
              if (node.video.error) return; // the error event already reports it
              if (window.XenoApp && window.XenoApp.showToast) {
                window.XenoApp.showToast(
                  t('portrait.videoBlocked', '浏览器阻止了视频播放，请点一下画面')
                );
              }
            });
          }
        }
      } else {
        if (node.video) {
          node.video.pause();
          node.video.hidden = true;
        }
        node.image.hidden = false;
        // Box first, then src, in the same task: the browser paints once, with
        // the new picture already inside its own box.
        layoutStage(node, metrics);
        if (node.image.getAttribute('src') !== portrait.src) {
          node.image.setAttribute('src', portrait.src);
          if (portrait.animated) {
            animatedAnchors.set(
              animatedEntryKey(portrait.src),
              performance.now()
            );
          }
        }
        node.image.setAttribute(
          'alt',
          isEnglish() ? portrait.labelEn : portrait.label
        );
      }
    };

    const reveal = (metrics) => {
      if (token !== stageToken) return;
      // Compose the still picture's glow while the stage is still hidden, so the
      // swap shows picture and glow together. The options must match the exact
      // composition or the glow changes size a moment later.
      if (portraitChanged) {
        try {
          primeStaticWash(node, portrait);
        } catch (error) {
          /* fall back to the deferred compose */
        }
      }
      node.root.removeAttribute('hidden');
      document.body.classList.add('has-portrait');
      updateCover(true);
      // The canvas still holds the PREVIOUS planet's glow; leaving it there until
      // the new composition lands is exactly the "picture appears, glow lingers"
      // delay. Blank it now, then start the animated decoder immediately so its
      // clock matches the picture instead of starting after a deferred compose.
      if (portraitChanged) {
        const earlyRenderer = washRenderer(node);
        // A still picture is already composed by now (primeStaticWash ran before
        // the swap), so there is nothing to blank. A video or an animated
        // picture has no frame yet: keep the previous glow and cross-fade it out
        // when the first real frame lands, instead of flashing black or accent.
        node.washFadePending = !(
          node.washPrimedId && node.washPrimedId === (portrait.id || '')
        );
        void earlyRenderer;
        if (portrait.animated && node.image) {
          const url = node.image.currentSrc || node.image.src || '';
          openAnimatedEntry(url, null, portrait, null, animatedAnchorFor(url));
        }
      }
      if (metrics) layoutStage(node, metrics);
      // layoutStage may resize the GL canvas, which clears it: put the primed
      // frame back immediately instead of waiting for the deferred compose.
      if (
        node.washPrimedCanvas &&
        node.washPrimedId === (portrait.id || '')
      ) {
        const renderer = washRenderer(node);
        const primedFrame = node.washPrimedCanvas;
        const paint = () => {
          if (!renderer || node.washPrimedId !== (portrait.id || '')) return;
          try {
            renderer.resize(
              node.root.clientWidth,
              node.root.clientHeight,
              washScale()
            );
            renderer.setSettings(ambSettings());
            renderer.useVideo(primedFrame);
            renderer.render();
          } catch (error) {
            /* context lost */
          }
        };
        // The first upload happens while the canvas is still unlocking from the
        // default background; repaint on the next frames so the glow is there
        // without waiting for the next input event.
        paint();
        window.requestAnimationFrame(paint);
        window.setTimeout(paint, 180);
        window.setTimeout(paint, 450);
      }
      window.requestAnimationFrame(() => {
        if (token !== stageToken) return;
        node.root.classList.add('is-on');
      });
    };

    // Decode the media (and a static image's pre-rendered ambilight) before
    // swapping, so a station change never paints an empty frame.
    // Natively cached videos are read into memory once and played from a blob:
    // URL, which is fully seekable and independent of the proxy's range replies.
    const prepared =
      isVideo && /\/__video-cache\//.test(portrait.src)
        ? blobUrlForCachedVideo(portrait.src).then((blobUrl) => {
            if (blobUrl) portrait = Object.assign({}, portrait, { src: blobUrl });
          })
        : Promise.resolve();

    const ready = prepared.then(() =>
      isVideo ? preloadVideo(portrait.src) : preloadImage(portrait.src)
    );

    // The photo is revealed as soon as IT is ready. The glow gets an immediate
    // colour-field preview; the exact layered compose follows on a later frame,
    // so a slow CPU compose can neither hold the picture back nor leave the
    // previous station's glow on screen.
    ready.then((loaded) => {
      if (token !== stageToken) return;
      const metrics = isVideo
        ? {
            width: (loaded && loaded.width) || node.video.videoWidth || 0,
            height: (loaded && loaded.height) || node.video.videoHeight || 0
          }
        : {
            width: (loaded && loaded.naturalWidth) || 0,
            height: (loaded && loaded.naturalHeight) || 0
          };
      showMainMedia(metrics);
      // The <img> decodes again after src is assigned. Across a station change
      // that can cost a frame or two of pure black, which reads as the black
      // background flashing before the picture. Defer the reveal until the
      // decode finishes, and keep the old frame visible meanwhile.
      const decoded =
        !isVideo && node.image && typeof node.image.decode === 'function'
          ? node.image.decode().catch(() => {})
          : Promise.resolve();
      decoded.then(() => {
        if (token !== stageToken) return;
        reveal(metrics);
      });

      const settings = ambSettings();
      // Only preview when the exact composition is NOT already on screen. The
      // preview is a full-bleed sheet, so painting it over a primed composition
      // made the glow open wide and then shrink to the real one.
      if (
        !isVideo &&
        loaded &&
        node.washPrimedId !== (portrait.id || '')
      ) {
        previewWash(node, loaded, settings, portrait);
      } else if (isVideo && node.video && node.video.readyState >= 2) {
        previewWash(node, node.video, settings, portrait);
      }

      const runWash = () => {
        if (token !== stageToken) return;
        applyWash();
      };
      // Compose off the critical path. The preview field is already on screen,
      // so even a 300 ms 2D compose on a phone no longer delays the picture or
      // blocks the next interaction.
      // A cached/cheap compose should land next frame; only an expensive one is
      // worth deferring to idle time, where it can wait up to 600 ms.
      const cheap =
        Number(node.washComposeMs) > 0 && Number(node.washComposeMs) < 8;
      if (window.requestIdleCallback && !cheap) {
        window.requestIdleCallback(runWash, { timeout: 600 });
      } else {
        window.requestAnimationFrame(runWash);
      }
    });
  }

  /* ---------- picker ---------- */

  function banIcon() {
    return (
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<circle cx="12" cy="12" r="8.4"></circle>' +
      '<path d="M6.4 17.6 17.6 6.4"></path></svg>'
    );
  }

  function tileHtml(portrait, active, language) {
    const label = language ? portrait.labelEn : portrait.label;
    // A delete control must be a sibling of the tile button, never a child:
    // nesting <button> inside <button> makes the parser close the outer one
    // early, which used to throw the × out of the thumbnail (it landed at the
    // top-right corner of the whole strip instead of the picture).
    const remove = portrait.custom || portrait.preset
      ? `<button class="portrait-tile__remove" type="button" data-remove="${portrait.id}"` +
        ` aria-label="${t('portrait.remove', '删除')}" title="${t('portrait.remove', '删除')}">` +
        `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4.6 4.6l6.8 6.8M11.4 4.6l-6.8 6.8"></path></svg>` +
        `</button>`
      : '';
    const src = portrait.mediaKey ? mediaUrlFor(portrait) : portrait.src;
    // A video tile never starts a decoder: it shows the still captured for the
    // stage, or a plain "play" badge until a frame exists.
    const animated = Boolean(portrait.animated);
    const frame =
      portrait.type === 'video' || animated
        ? videoFrames.get(portrait.id || portrait.src) || ''
        : '';
    const preview =
      portrait.type === 'video' || animated
        ? frame
          ? `<img src="${frame}" alt="${label}">`
          : `<span class="portrait-tile__play" aria-hidden="true">▶</span>`
        : `<img src="${src}" alt="${label}">`;
    return (
      `<div class="portrait-tile-wrap">` +
      `<button class="portrait-tile${active ? ' is-selected' : ''}" type="button" data-portrait="${portrait.id}"` +
      ` title="${label}${portrait.credit ? ' · ' + portrait.credit : ''}">` +
      preview +
      `<span class="portrait-tile__label">${label}</span></button>${remove}` +
      `</div>`
    );
  }

  function ambilightPanelHtml(language) {
    const settings = ambSettings();
    // The bar controls only ever touch videos; say so instead of pretending
    // they apply to a still picture.
    const label = (zh, en) => (language ? en : zh);
    // The plugin formats every list value as a percentage, so do the same.
    const range = (key, text, min, max, step) =>
      `<label class="ambilight-settings__row" data-amb-row="${key}">` +
      `<span>${text}</span>` +
      `<input type="range" data-amb="${key}" min="${min}" max="${max}" step="${step}" value="${settings[key]}">` +
      `<output data-amb-output="${key}">${ambOutputText(key, settings[key])}</output>` +
      `</label>`;
    // Plugin directionTop/Right/Bottom/LeftEnabled: turn one side of the halo off.
    const dirRow = (key, text) =>
      `<label class="ambilight-settings__row ambilight-settings__row--check" data-amb-row="${key}">` +
      `<span>${text}</span>` +
      `<input type="checkbox" data-amb="${key}"` +
      (settings[key] === false ? '' : ' checked') +
      `>` +
      `</label>`;
    const checkbox = (key, text) =>
      `<label class="ambilight-settings__row ambilight-settings__row--check" data-amb-row="${key}">` +
      `<span>` +
      text +
      `</span>` +
      `<input type="checkbox" data-amb="${key}"` +
      (settings[key] === false ? '' : ' checked') +
      `>` +
      `</label>`;
    // `source` is a string ('frame' | 'field'), not a boolean.
    const sourceRow =
      `<label class="ambilight-settings__row ambilight-settings__row--check" data-amb-row="source">` +
      `<span>${label('光晕用原图（插件行为）', 'Glow from the frame (plugin)')}</span>` +
      `<input type="checkbox" data-amb="source"${
        settings.source === 'field' ? '' : ' checked'
      }>` +
      `</label>`;
    return (
      `<details class="ambilight-settings">` +
      `<summary><span>${label('环境光设置', 'Ambilight settings')}</span>` +
      `<input type="checkbox" data-amb="enabled"${
        settings.enabled === false ? '' : ' checked'
      }>` +
      `</summary>` +
      `<div class="ambilight-settings__body">` +
      `<div class="ambilight-settings__row ambilight-settings__row--reset">` +
      `<span>${label('调乱了？', 'Sliders off?')}</span>` +
      `<button type="button" class="ambilight-settings__reset" data-amb-reset="1">${label('恢复默认', 'Reset')}</button>` +
      `</div>` +
      range('blur', label('模糊', 'Blur'), 0, 100, 1) +
      range('edge', label('边缘大小', 'Edge size'), 0.3, 60, 0.1) +
      range('spread', label('扩散', 'Spread'), 0, 400, 1) +
      range(
        'fade',
        label('扩散淡出起点', 'Spread fade start'),
        -50,
        100,
        0.1
      ) +
      range(
        'curve',
        label('扩散淡出曲线', 'Spread fade curve'),
        1,
        100,
        1
      ) +
      range('feather', label('画面边缘羽化', 'Picture feather'), 0, 20, 1) +
      range('scrim', label('压暗强度', 'Shade strength'), 0, 150, 1) +
      range('noise', label('去色带噪点', 'Debanding noise'), 0, 100, 1) +
      range('brightness', label('亮度', 'Brightness'), 0, 200, 1) +
      range('saturation', label('饱和度', 'Saturation'), 0, 200, 1) +
      range('fps', label('刷新率（视频辉光）', 'Frame rate (video glow)'), 4, 60, 1) +
      range('res', label('解析度', 'Resolution'), 50, 150, 5) +
      range('barsY', label('上下黑边（仅视频）', 'Bars up/down (video only)'), 0, 40, 0.5) +
      range('barsX', label('左右黑边（仅视频）', 'Bars left/right (video only)'), 0, 40, 0.5) +
      sourceRow +
      checkbox('gpu', label('GPU 渲染（关闭后手机端会明显变慢）', 'GPU rendering (much slower on phones if off)')) +
      checkbox('debars', label('视频去黑边（仅视频）', 'Remove black bars (video only)')) +
      `</div></details>`
    );
  }

  function videoUrlFormHtml(language) {
    return (
      `<form class="portrait-url" data-video-url-form>` +
      `<input type="url" data-video-url required ` +
      `placeholder="${language ? 'Paste a video URL (https://…)' : '粘贴视频链接（https://…）'}">` +
      `<button type="submit">${language ? 'Play link' : '播放链接'}</button>` +
      `<button class="portrait-url__cancel" type="button" data-cancel-cache hidden>${language ? 'Cancel' : '取消'}</button>` +
      `</form>`
    );
  }

  function renderPicker(container, locationId) {
    if (!container) return;
    // The picker is rebuilt whenever the portrait changes (video start/stop
    // included). Remember whether the ambilight panel was open so the rebuild
    // does not fold it back up under the user's finger.
    if (locationId !== ambilightPanelStation) {
      // Opening another station starts folded again.
      ambilightPanelStation = locationId;
      ambilightOpenState = false;
    }
    const previousDetails = container.querySelector('.ambilight-settings');
    if (previousDetails) {
      ambilightOpenState = previousDetails.open;
    }
    // Reopening the dossier re-attaches to a download that is still running.
    if (!cacheJob) resumePendingJob();
    // A dossier must never open in tuning mode: a missed pointer release used to
    // leave the whole panel hidden (it looked like the info screen vanished).
    if (tuningActive) applyTuning(false);
    const language = isEnglish();
    const active = selectionFor(locationId);
    const list = customsFor(locationId).map((item) =>
      Object.assign({ custom: true }, item, {
        labelEn: item.labelEn || item.label
      })
    );
    // Animated tiles need their still before they can be drawn without a decoder.
    list.forEach((item) => {
      if (!item.animated) return;
      const url = item.mediaKey ? mediaUrlFor(item) : item.src;
      if (url) stillForAnimated({ id: item.id, src: url });
    });

    const activeBuiltin = BUILTIN.find((item) => item.id === active) || null;
    const planetBuiltin =
      BUILTIN.find((item) => !locationId || item.planet === locationId) || null;
    const nasaSource = activeBuiltin || planetBuiltin;
    const nasaLink =
      nasaSource && nasaSource.nasa
        ? `<div class="portrait-picker__foot">` +
          `<a class="portrait-picker__nasa" href="${nasaSource.nasa}" target="_blank" rel="noopener">` +
          `${t('portrait.nasa', '在 NASA 查看原图')} · ${
            language ? nasaSource.labelEn : nasaSource.label
          } ↗</a></div>`
        : '';

    const keepOpen = ambilightOpenState;
    container.innerHTML =
      `<div class="portrait-picker__head">` +
      `<h4>${t('portrait.title', '行星影像')}</h4>` +
      `<span>${t('portrait.hint', '选用一张照片，主页会同步显示')}</span>` +
      `</div>` +
      (cacheJob && (!cacheJob.locationId || cacheJob.locationId === locationId)
        ? `<div class="portrait-cachebar">` +
          `<p class="portrait-cache" data-cache-status>${cacheJobText(cacheJob)}</p>` +
          `<button class="portrait-cache__cancel" type="button" data-cancel-pending>${
            language ? 'Cancel' : '取消'
          }</button>` +
          `</div>` +
          `<p class="portrait-cache__hint" data-cache-hint>${t(
              'portrait.cacheHint',
              '可以关闭档案，下载会继续'
            )}</p>`
        : '') +
      `<div class="portrait-picker__rail">` +
      `<button class="portrait-tile portrait-tile--none${
        active ? '' : ' is-selected'
      }" type="button" data-portrait="" title="${t('portrait.none', '无')}">` +
      `<span class="portrait-tile__ban">${banIcon()}</span>` +
      `<span class="portrait-tile__label">${t('portrait.none', '无')}</span></button>` +
      BUILTIN.filter((item) => !locationId || item.planet === locationId)
        .map((item) =>
          tileHtml(Object.assign({ custom: false }, item), active === item.id, language)
        )
        .join('') +
      presets()
        .filter((item) => !locationId || item.planet === locationId)
        .map((item) =>
          tileHtml(
            Object.assign({ preset: true }, item),
            active === item.id,
            language
          )
        )
        .join('') +
      list
        .map((item) => tileHtml(item, active === item.id, language))
        .join('') +
      (hiddenPresetCount()
        ? `<button class="portrait-tile portrait-tile--add" type="button" data-restore-presets="1" title="${t(
            'portrait.restorePresets',
            '恢复示例图片'
          )}"><span class="portrait-tile__plus">↺</span>` +
          `<span class="portrait-tile__label">${t(
            'portrait.restoreShort',
            '恢复示例'
          )}</span></button>`
        : '') +
      `<button class="portrait-tile portrait-tile--add" type="button" data-add="1" title="${t(
        'portrait.add',
        '添加图片'
      )}"><span class="portrait-tile__plus">+</span>` +
      `<span class="portrait-tile__label">${t('portrait.add', '添加')}</span></button>` +
      `</div>` +
      videoUrlFormHtml(language) +
      (window.XenoAmbience && window.XenoAmbience.pickerHtml
        ? window.XenoAmbience.pickerHtml(locationId, language)
        : '') +
      (window.XenoPlanet3D && window.XenoPlanet3D.pickerHtml
        ? window.XenoPlanet3D.pickerHtml(locationId, language)
        : '') +
      soundToggleHtml(language) +
      autoSwitchHtml() +
      ambilightPanelHtml(language) +
      nasaLink;

    // Restore the expanded state of the ambilight panel after the rebuild.
    const restored = container.querySelector('.ambilight-settings');
    if (restored) restored.open = keepOpen;
  }


  // Open/closed state of the ambilight <details>, kept across re-renders.
  let ambilightOpenState = false;
  // The panel starts folded for every station: it is a tuning surface, not a
  // place the dossier should open on its own.
  let ambilightPanelStation = null;

  let clicksBound = false;

  function bindClicks() {
    if (clicksBound) return;
    clicksBound = true;

    // The enable checkbox lives in the <summary>; stop the click from also
    // folding/unfolding the panel, but let the checkbox do its own toggle.
    document.addEventListener(
      'click',
      (event) => {
        const toggle = event.target.closest(
          '.ambilight-settings summary [data-amb="enabled"]'
        );
        if (toggle) event.stopPropagation();
      },
      true
    );

    // Collapsed ambilight panel controls (only the values are persisted; the
    // wash itself is CSS-filtered from these custom properties).
    document.addEventListener('input', (event) => {
      const sound = event.target.closest('[data-sound]');
      if (sound) {
        setSoundEnabled(sound.checked);
        return;
      }
      const volume = event.target.closest('[data-sound-volume]');
      if (volume) {
        setSoundVolume(volume.value);
        const out = volume.parentElement
          ? volume.parentElement.querySelector('[data-sound-output]')
          : null;
        if (out) out.textContent = volume.value + '%';
        return;
      }
      const control = event.target.closest('[data-amb]');
      if (!control) return;
      const key = control.getAttribute('data-amb');
      const settings = ambSettings();
      if (key === 'source') {
        // 'frame' is the plugin behaviour; the colour field is the silhouette-
        // free alternative for pictures whose subject fills the frame.
        settings.source = control.checked ? 'frame' : 'field';
      } else {
        settings[key] =
          control.type === 'checkbox' ? control.checked : Number(control.value);
      }
      // Touching a bar slider takes over from the automatic detection.
      // Back to zero means "detect it for me" again, otherwise the flag stays
      // set and the automatic bar removal is dead for good.
      if (key === 'barsY' || key === 'barsX') {
        settings.barsManual =
          Number(settings.barsY) > 0 || Number(settings.barsX) > 0;
      }
      writeAmbSettings(settings);
      const output = control.parentElement
        ? control.parentElement.querySelector(`[data-amb-output="${key}"]`)
        : null;
      if (output) output.textContent = ambOutputText(key, control.value);
      const node = ensureStage();
      if (node) applyAmbilightVars(node.root);
      // The scene-under-the-photo shortcut follows the master switch and spread.
      if (key === 'enabled' || key === 'spread') {
        updateCover(document.body.classList.contains('has-portrait'));
      }
      if (key === 'barsY' || key === 'barsX') {
        if (node) layoutStage(node);
        if (washRebuilder) washRebuilder();
      }
      // Live rebuild: edge/spread only exist in the layer stack, which used to be
      // built once per station change. Debounce to one rebuild per frame.
      // A recompose blocks the main thread for tens of milliseconds. Running it
      // from rAF meant it landed in the same frame as the slider readout, so the
      // number only appeared once the compose was done (it felt laggy). A short
      // timer lets the browser paint the number first.
      // Uniform-only settings (no geometry involved): push them straight into the
      // shader so a video reacts while the finger is still moving.
      const uniformOnly =
        key === 'brightness' ||
        key === 'saturation' ||
        key === 'noise' ||
        key === 'opacity' ||
        key === 'enabled' ||
        key === 'fps';
      if (uniformOnly) {
        const live = node ? washRenderers.get(node) : null;
        window.__uniformProbe = {
          key,
          hasRenderer: Boolean(live),
          at: Math.round(performance.now())
        };
        if (live) {
          try {
            live.setSettings(ambSettings());
            live.render();
          } catch (error) {
            /* context lost */
          }
        }
        if (key === 'fps') {
          // A new rate only needs the ticker restarted, not a recompose.
          if (washRebuilder && !washRebuildFrame) {
            washRebuildFrame = window.setTimeout(() => {
              washRebuildFrame = 0;
              if (washRebuilder) washRebuilder();
            }, 90);
          }
        }
        return;
      }
      // Geometry settings on a moving picture: the live ticker already composes
      // with fresh settings on its next frame, so a full rebuild would only add
      // latency. Stills still need one.
      if (videoWashTimer) {
        const live = node ? washRenderers.get(node) : null;
        if (live) {
          try {
            live.setSettings(ambSettings());
            live.render();
          } catch (error) {
            /* context lost */
          }
        }
        return;
      }
      if (washRebuilder && !washRebuildFrame) {
        washRebuildFrame = window.setTimeout(() => {
          washRebuildFrame = 0;
          if (washRebuilder) washRebuilder();
        }, 90);
      }
    });

    // Dragging a slider hides everything except that one row (and drops the
    // backdrop blur), so the scene behind can be judged while tuning.
    const setTuning = (on, control) => applyTuning(on, control);
    document.addEventListener(
      'pointerdown',
      (event) => {
        const control = event.target.closest('[data-amb]');
        if (control && control.type !== 'checkbox') setTuning(true, control);
      },
      true
    );
    // Any of these can end a drag, including releasing outside the window.
    ['pointerup', 'pointercancel', 'mouseup', 'touchend', 'change'].forEach((type) => {
      document.addEventListener(
        type,
        (event) => {
          if (type === 'change' && !event.target.closest('[data-amb]')) return;
          setTuning(false);
        },
        true
      );
    });
    window.addEventListener('blur', () => setTuning(false));
    // Safety net: a pointer released outside the page never reaches the dialog.
    ['pointerup', 'pointercancel', 'touchend'].forEach((type) => {
      window.addEventListener(type, () => { if (tuningActive) applyTuning(false); }, true);
    });

    document.addEventListener('submit', (event) => {
      const form = event.target.closest('[data-video-url-form]');
      if (!form) return;
      event.preventDefault();
      const holder = form.closest('.portrait-picker');
      const locationId = holder ? holder.getAttribute('data-location') : '';
      const input = form.querySelector('[data-video-url]');
      if (!input || !holder) return;
      const button = form.querySelector('button[type="submit"]') ||
        form.querySelector('button');
      const label = button ? button.textContent : '';
      const caching = t('portrait.caching', '缓存中');
      const cancelBtn = form.querySelector('[data-cancel-cache]');
      if (cancelBtn) {
        cancelBtn.hidden = false;
        cancelBtn.disabled = false;
      }
      if (button) {
        button.disabled = true;
        button.classList.add('is-caching');
        button.textContent = `${caching} 0%`;
      }
      const job = {
        locationId,
        percent: null,
        received: 0,
        total: 0,
        startedAt: Date.now()
      };
      cacheJob = job;
      // Paint the progress row straight away so the cancel button is reachable
      // without closing and reopening the dossier first.
      if (holder && holder.isConnected) renderPicker(holder, locationId);
      const paintJob = () => {
        const live = document.querySelector('[data-cache-status]');
        if (live) live.textContent = cacheJobText(job);
      };
      addVideoUrl(input.value, locationId, (progress) => {
        const p = progress || {};
        job.percent = typeof p.percent === 'number' ? p.percent : null;
        job.received = Number(p.received || 0);
        job.total = Number(p.total || 0);
        paintJob();
        if (!button || !button.isConnected) return;
        button.textContent =
          typeof p.percent === 'number'
            ? `${caching} ${p.percent}%`
            : Number(p.received || 0) > 0
              ? `${caching} ${(Number(p.received) / 1048576).toFixed(1)}MB`
              : `${caching} …`;
      })
        .then(() => {
          input.value = '';
          cacheJob = null;
          const live = document.querySelector('.portrait-picker');
          if (live && live.isConnected) renderPicker(live, locationId);
          if (holder && holder.isConnected) renderPicker(holder, locationId);
          if (window.XenoApp && window.XenoApp.showToast) {
            window.XenoApp.showToast(t('portrait.cacheDone', '视频已缓存'));
          }
        })
        .catch((error) => {
          clearPendingJob();
          if (error && error.cancelled) return; // user cancelled, no toast
          if (window.XenoApp && window.XenoApp.showToast) {
            window.XenoApp.showToast(String(error.message || error));
          }
        })
        .finally(() => {
          clearCacheCancel();
          if (cacheJob === job) cacheJob = null;
          const openPicker = document.querySelector('.portrait-picker');
          if (openPicker && openPicker.isConnected) {
            renderPicker(openPicker, locationId);
          }
          if (cancelBtn) {
            cancelBtn.hidden = true;
            cancelBtn.disabled = false;
          }
          if (!button) return;
          button.disabled = false;
          button.classList.remove('is-caching');
          button.textContent = label;
        });
    });

    // One listener for the whole page: the picker is re-rendered on
    // every dossier open, and per-node listeners were the source of two bugs
    // (duplicate bindings, and a stale body id writing to the wrong planet).
    document.addEventListener('click', (event) => {
      // Android WebView ignores target="_blank"; route the NASA credit through
      // the native bridge so it opens in the system browser.
      const pendingCancel = event.target.closest('[data-cancel-pending]');
      if (pendingCancel) {
        event.preventDefault();
        event.stopPropagation();
        pendingCancel.disabled = true;
        cancelActiveCache();
        return;
      }

      const cancelBtn = event.target.closest('[data-cancel-cache]');
      if (cancelBtn) {
        event.preventDefault();
        event.stopPropagation();
        cancelBtn.disabled = true;
        cancelCache();
        return;
      }

      const nasa = event.target.closest('.portrait-picker__nasa');
      if (nasa && window.xenoAndroid && window.xenoAndroid.openScheme) {
        event.preventDefault();
        window.xenoAndroid.openScheme(nasa.href);
        return;
      }
      if (event.target.closest('#open-settings, [data-tab="about"]')) {
        window.setTimeout(refreshCacheUsage, 150);
      }

      const openBtn = event.target.closest('#cache-open');
      if (openBtn) {
        event.preventDefault();
        openCacheFolder().then((info) => {
          const ok = info && !info.error && info.ok !== false;
          if (!ok) showCachePath(info && info.dir ? info.dir : '');
        });
        return;
      }

      if (event.target.closest('#cache-refresh')) {
        event.preventDefault();
        refreshCacheUsage();
        return;
      }
      const pruneBtn = event.target.closest('#cache-prune');
      if (pruneBtn) {
        event.preventDefault();
        pruneBtn.disabled = true;
        pruneCache().then((info) => {
          pruneBtn.disabled = false;
          refreshCacheUsage();
          if (window.XenoApp && window.XenoApp.showToast) {
            const freed = info && info.freed ? formatBytes(info.freed) : '';
            const count = info && info.removed ? Number(info.removed) : 0;
            window.XenoApp.showToast(
              count > 0
                ? t('settings.cachePruned', { size: freed, count: count }) ||
          '已清理 ' + freed + '（' + count + ' 个文件）'
                : t('settings.cacheNothing', '没有可清理的缓存（仍被引用的文件会保留）')
            );
          }
        });
        return;
      }

      const holder = event.target.closest('.portrait-picker');
      if (!holder) return;
      const locationId2 = holder.getAttribute('data-location');
      if (!locationId2) return;

      const remove = event.target.closest('[data-remove]');
      if (remove) {
        event.stopPropagation();
        const id = remove.getAttribute('data-remove');
        const preset = presetById(id);
        const portrait = preset || customById(id);
        const name = portrait
          ? isEnglish()
            ? portrait.labelEn || portrait.label
            : portrait.label
          : '';
        confirmAction({
          title: t('portrait.removeAsk', '删除这张影像？'),
          message: preset
            ? `${name}${
                name ? ' · ' : ''
              }${t(
                'portrait.removePreset',
                '这是内置示例图片，可以从选择条底部恢复。'
              )}`
            : `${name}${
                name ? ' · ' : ''
              }${t('portrait.removeBody', '删除后无法恢复，主页会回到默认的矢量动画。')}`,
          confirmLabel: t('common.delete', '删除')
        }).then((ok) => {
          if (!ok) return;
          if (preset) {
            hidePreset(id);
            if (selectionFor(locationId2) === id) select(locationId2, null);
            renderPicker(holder, locationId2);
            emit();
          } else {
            removeCustom(id);
            renderPicker(holder, locationId2);
          }
        });
        return;
      }

      const reset = event.target.closest('[data-amb-reset]');
      if (reset) {
        event.stopPropagation();
        writeAmbSettings(Object.assign({}, AMB_DEFAULTS));
        renderPicker(holder, locationId2);
        if (washRebuilder) washRebuilder();
        return;
      }


      const restore = event.target.closest('[data-restore-presets]');
      if (restore) {
        event.stopPropagation();
        restorePresets();
        renderPicker(holder, locationId2);
        return;
      }

      const add = event.target.closest('[data-add]');
      if (add) {
        pickFile(locationId2);
        return;
      }

      const tile = event.target.closest('[data-portrait]');
      if (!tile) return;
      const id = tile.getAttribute('data-portrait');
      select(locationId2, id || null);
      renderPicker(holder, locationId2);
    });
  }

  // A styled replacement for window.confirm: same glass panel as the rest of the
  // app, keyboard friendly (Esc cancels) and safe by default (cancel is focused).
  function confirmAction(options) {
    const opts = options || {};
    const dialog = document.getElementById('confirm-dialog');
    if (!dialog) {
      return Promise.resolve(window.confirm(opts.message || ''));
    }
    const title = document.getElementById('confirm-title');
    const body = document.getElementById('confirm-body');
    const okButton = document.getElementById('confirm-ok');
    const cancelButton = document.getElementById('confirm-cancel');
    if (title) title.textContent = opts.title || '';
    if (body) body.textContent = opts.message || '';
    if (okButton) {
      okButton.textContent = opts.confirmLabel || t('common.delete', '删除');
    }
    if (cancelButton) {
      cancelButton.textContent = opts.cancelLabel || t('common.cancel', '取消');
    }

    return new Promise((resolve) => {
      let settled = false;
      const finish = (value) => {
        if (settled) return;
        settled = true;
        dialog.removeEventListener('click', onClick);
        dialog.removeEventListener('cancel', onCancel);
        if (window.xenoCloseDialog) window.xenoCloseDialog(dialog);
        else if (dialog.open) dialog.close();
        resolve(value);
      };
      const onClick = (event) => {
        const button = event.target.closest('[data-confirm]');
        if (button) {
          finish(button.getAttribute('data-confirm') === 'ok');
          return;
        }
        // Clicking the dimmed backdrop means "no".
        if (event.target === dialog) finish(false);
      };
      const onCancel = (event) => {
        event.preventDefault();
        finish(false);
      };
      dialog.addEventListener('click', onClick);
      dialog.addEventListener('cancel', onCancel);
      if (window.xenoOpenDialog) window.xenoOpenDialog(dialog);
      else if (!dialog.open) dialog.showModal();
      window.setTimeout(() => {
        if (cancelButton) {
          try {
            cancelButton.focus();
          } catch (error) {
            /* focus is best effort */
          }
        }
      }, 40);
    });
  }

  function pickFile(locationId) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,video/*';
    input.addEventListener('change', () => {
      const file = input.files && input.files[0];
      if (!file) return;
      addFile(file, locationId).then(
        () => {
          const holder = document.querySelector('.portrait-picker');
          if (holder) renderPicker(holder, locationId);
          emit();
        },
        (error) => {
          if (window.XenoApp && window.XenoApp.showToast) {
            window.XenoApp.showToast(String(error.message || error));
          }
        }
      );
    });
    input.click();
  }

  let resizeTimer = 0;

  // Dossier pickers are rebuilt when the station changes. Decoding the
  // thumbnails up front keeps those rebuilt tiles from showing a blank frame,
  // which read as a flicker on Android.
  function preloadTiles() {
    const sources = BUILTIN.map((item) => item.src);
    customs().forEach((item) => {
      // Videos are never decoded for a thumbnail: their stills come from the
      // stage capture, so an <img> preload would be wasted work.
      if (item.type !== 'video' && !item.mediaKey && item.src) {
        sources.push(item.src);
      }
    });
    sources.forEach((src) => {
      const image = new Image();
      image.decoding = 'async';
      image.src = src;
      if (image.decode) image.decode().catch(() => {});
    });
  }

  function syncAutoSwitchUi() {
    if (!window.XenoViewing) return;
    const seconds = window.XenoViewing.rotateSeconds();
    const on = seconds > 0;
    const shown = on ? seconds : 60;
    document.querySelectorAll('[data-auto-switch-block]').forEach((block) => {
      const toggle = block.querySelector('[data-auto-switch]');
      const field = block.querySelector('[data-auto-seconds]');
      if (toggle) toggle.checked = on;
      if (field) {
        field.disabled = !on;
        if (on) field.value = String(shown);
      }
      block.querySelectorAll('[data-auto-preset]').forEach((button) => {
        const value = Number(button.getAttribute('data-auto-preset'));
        button.disabled = !on;
        button.classList.toggle('is-active', on && value === shown);
      });
    });
  }

  function setAutoSeconds(value) {
    if (!window.XenoViewing) return;
    const next = Math.max(0, Math.min(600, Math.round(Number(value) || 0)));
    window.XenoViewing.setRotateSeconds(next);
    syncAutoSwitchUi();
  }

  function bindAutoSwitch() {
    document.addEventListener('change', (event) => {
      const target = event.target;
      if (!target || !target.closest) return;
      const toggle = target.closest('[data-auto-switch]');
      if (toggle) {
        if (toggle.checked) {
          const block = toggle.closest('[data-auto-switch-block]');
          const field = block ? block.querySelector('[data-auto-seconds]') : null;
          let value = Number(field && field.value);
          if (!Number.isFinite(value) || value <= 0) value = 60;
          value = Math.max(5, Math.min(600, Math.round(value)));
          setAutoSeconds(value);
        } else {
          setAutoSeconds(0);
        }
        return;
      }
      const field = target.closest('[data-auto-seconds]');
      if (field && !field.disabled) {
        let value = Number(field.value);
        if (!Number.isFinite(value) || value < 5) value = 5;
        if (value > 600) value = 600;
        setAutoSeconds(value);
      }
    });
    document.addEventListener('click', (event) => {
      const button =
        event.target && event.target.closest
          ? event.target.closest('[data-auto-preset]')
          : null;
      if (!button || button.disabled) return;
      event.preventDefault();
      const value = Number(button.getAttribute('data-auto-preset'));
      if (Number.isFinite(value)) setAutoSeconds(value);
    });
  }

  function init() {
    syncVolumeFromSystem();
    migrateCachedSources();
    ensureStage();
    document.addEventListener('visibilitychange', () => {
      const node = ensureStage();
      if (!node || !node.video) return;
      if (document.hidden) {
        node.video.pause();
        return;
      }
      if (!node.video.hidden && node.video.getAttribute('src')) {
        node.video.play().catch(() => {});
      }
    });
    bindClicks();
    bindAutoSwitch();
    // Dossier thumbnails hold stills, never <video>, but a stale element from an
    // older build must not keep decoding after the dialog closes.
    document.addEventListener(
      'close',
      (event) => {
        const target = event.target;
        if (!target || typeof target.querySelectorAll !== 'function') return;
        // A dossier must never reopen in tuning mode.
        if (tuningActive) applyTuning(false);
        target.querySelectorAll('.portrait-picker video').forEach((video) => {
          try {
            video.pause();
          } catch (error) {
            /* already stopped */
          }
          video.removeAttribute('src');
          try {
            video.load();
          } catch (error) {
            /* ignore */
          }
        });
      },
      true
    );
    customs()
      .filter((item) => item.mediaKey)
      .forEach((item) => mediaUrlFor(item));
    preloadGlow();
    preloadTiles();
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => layoutStage(ensureStage()), 120);
    });
  }

  // Start loading the baked colour fields at parse time: the first station
  // change can happen before init() and must not fall back to a solid field.
  preloadGlow();

  window.XenoPortrait = {
    BUILTIN,
    init,
    subscribe,
    select,
    selectionFor,
    resolve,
    customs,
    addFile,
    addVideoUrl,
    mediaLimit,
    cancelCache,
    clearCacheCancel,
    removeCustom,
    renderPicker,
    syncStage,
    prepare,
    confirm: confirmAction
  };
})();
