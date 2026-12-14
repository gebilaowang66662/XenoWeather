/* XenoWeather — 3D planet layer.

   One station can carry a 3D model: one of the three bundled GLBs or a user
   imported .glb. Three.js + GLTFLoader are vendored as js/vendor/three-bundle
   and loaded only the first time a 3D view is actually shown. The renderer is
   registered with XenoLayers as the "3d" layer, so viewing.js only talks to the
   layer interface.

   Built-in models: assets/models3d/{rock,gas,ringed}.glb (textures from Solar
   System Scope, CC BY 4.0 — see assets/models3d/README.txt).
   User models: IndexedDB (database xeno-models, store blobs). The per-station
   selection lives in localStorage under xeno.media. */

(function () {
  'use strict';

  const MEDIA_KEY = 'xeno.media';
  const DB_NAME = 'xeno-models';
  const DB_VERSION = 2;
  // No hard file-size cap: imported GLBs go to IndexedDB and GLTFLoader parses
  // them in memory. These thresholds only drive warnings; the browser's
  // storage quota and memory are the real limits.
  const PHONE_WARN_BYTES = 32 * 1024 * 1024;
  const DESKTOP_WARN_BYTES = 64 * 1024 * 1024;
  const PHONE_HUGE_BYTES = 128 * 1024 * 1024;
  const DESKTOP_HUGE_BYTES = 256 * 1024 * 1024;
  const FIT_FRACTION = 0.68;
  const AUTO_SPIN = 0.24; // radians per second
  const ANIMATION_SPEED_KEY = 'xeno.planet3d.anim';
  const ANIMATION_SPEED_MIN = 0;
  const ANIMATION_SPEED_MAX = 4;
  const ANIMATION_SPEED_DEFAULT = 1;
  const ZOOM_MIN_FACTOR = 0.12;
  const ZOOM_MAX_FACTOR = 1.65;
  const ZOOM_FLOOR_PAD = 0.18;
  const FOV = 35;

  const BUILTINS = [
    { id: 'builtin:rock', file: 'rock', key: 'model.rock', fallback: '岩质球', tone: 'rock' },
    { id: 'builtin:gas', file: 'gas', key: 'model.gas', fallback: '气态球', tone: 'gas' },
    { id: 'builtin:ringed', file: 'ringed', key: 'model.ringed', fallback: '带环星', tone: 'ringed' }
  ];

  // White "clay" models: grayscale detail maps multiplied by a tint colour
  // (the station accent by default, or a colour picked in the dossier).
  const CLAY = [
    { id: 'builtin:clay-rock', file: 'clay-rock', key: 'model.clayRock', fallback: '白模球', tone: 'clay-rock' },
    { id: 'builtin:clay-gas', file: 'clay-gas', key: 'model.clayGas', fallback: '白模气态球', tone: 'clay-gas' },
    { id: 'builtin:clay-ringed', file: 'clay-ringed', key: 'model.clayRinged', fallback: '白模环星', tone: 'clay-ringed' }
  ];

  // Only offer the generic built-in models that suit the body. Showing the
  // rocky, gas and ringed variants together for every station made the rail
  // long and hard to scan; the custom type is broad, so its generic planet
  // kind keeps all three.
  const BUILTIN_MODEL_TONES = {
    sun: [],
    mercury: ['rock'],
    venus: ['rock'],
    earth: ['rock'],
    moon: ['rock'],
    mars: ['rock'],
    jupiter: ['gas'],
    io: ['rock'],
    europa: ['rock'],
    saturn: ['ringed'],
    titan: ['rock'],
    enceladus: ['rock'],
    uranus: ['gas'],
    neptune: ['gas'],
    pluto: ['rock']
  };
  const CUSTOM_MODEL_TONES = {
    planet: ['rock', 'gas', 'ringed'],
    dwarf: ['rock'],
    moon: ['rock'],
    asteroid: ['rock'],
    comet: ['rock']
  };
  const STATION_FILES = [
    'sun',
    'mercury',
    'venus',
    'earth',
    'moon',
    'mars',
    'jupiter',
    'saturn',
    'uranus',
    'neptune',
    'pluto',
    'titan',
    'europa',
    'io',
    'enceladus'
  ];

  let threeLib = null;
  let threePromise = null;
  let canvas = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let root = null;
  let ambientLight = null;
  let keyLight = null;
  let fillLight = null;
  let environmentTargets = null;
  let mixer = null;
  let spinNode = null;
  let loadedRef = null;
  let currentModel = null;
  let rafId = 0;
  let active = false;
  let activationToken = 0;
  let prepared = { locationId: '', ref: 'none' };
  let zoomFactor = 1;
  let zoomLimit = 1.3;
  let panX = 0;
  let panY = 0;
  let rotateDrag = null;
  let panning = false;
  let pointers = new Map();
  let pinch = null;
  let inertiaX = 0;
  let inertiaY = 0;
  let lastInputAt = 0;
  let lastFrame = 0;
  let lastQualityRead = 0;
  let quality = { dpr: 1, fps: 24, idle: true };
  let pausedVideos = null;
  let customModels = [];
  let dbPromise = null;
  let pointerBound = false;
  let eventsBound = false;
  let animationSpeed = readAnimationSpeed();

  /* ---------- small helpers ---------- */

  function T(key, fallback, vars) {
    const value =
      window.XenoText && typeof window.XenoText.t === 'function'
        ? window.XenoText.t(key, vars)
        : '';
    return value && value !== key ? value : fallback !== undefined ? fallback : key;
  }

  function isEnglish() {
    return Boolean(
      (window.XenoSceneI18n && window.XenoSceneI18n.isEnglish && window.XenoSceneI18n.isEnglish()) ||
        (window.XenoText && window.XenoText.isEnglish && window.XenoText.isEnglish())
    );
  }

  function modelTones(locationId) {
    if (Object.prototype.hasOwnProperty.call(BUILTIN_MODEL_TONES, locationId)) {
      return BUILTIN_MODEL_TONES[locationId];
    }
    let custom = null;
    try {
      if (window.XenoStore && typeof window.XenoStore.getCustom === 'function') {
        custom =
          window.XenoStore.getCustom().find((item) => item && item.id === locationId) ||
          null;
      }
    } catch (error) {
      /* custom bodies are optional */
    }
    if (!custom) return [];
    return CUSTOM_MODEL_TONES[custom.type || 'planet'] || [];
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isPhone() {
    return Boolean(
      window.xenoAndroid ||
        (window.matchMedia && window.matchMedia('(max-width: 700px)').matches)
    );
  }

  // 0 = normal, 1 = large (confirm), 2 = very large (stronger confirm).
  function modelSizeTier(bytes) {
    const size = Number(bytes) || 0;
    const phone = isPhone();
    const warn = phone ? PHONE_WARN_BYTES : DESKTOP_WARN_BYTES;
    const huge = phone ? PHONE_HUGE_BYTES : DESKTOP_HUGE_BYTES;
    if (size >= huge) return 2;
    if (size >= warn) return 1;
    return 0;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function readAnimationSpeed() {
    try {
      const raw = window.localStorage.getItem(ANIMATION_SPEED_KEY);
      if (raw === null || raw === '') return ANIMATION_SPEED_DEFAULT;
      const value = Number(raw);
      return Number.isFinite(value)
        ? clamp(value, ANIMATION_SPEED_MIN, ANIMATION_SPEED_MAX)
        : ANIMATION_SPEED_DEFAULT;
    } catch (error) {
      return ANIMATION_SPEED_DEFAULT;
    }
  }

  function animationSpeedValue() {
    return animationSpeed;
  }

  function setAnimationSpeed(value) {
    const numeric = Number(value);
    const next =
      Math.round(
        clamp(
          Number.isFinite(numeric) ? numeric : ANIMATION_SPEED_DEFAULT,
          ANIMATION_SPEED_MIN,
          ANIMATION_SPEED_MAX
        ) * 100
      ) / 100;
    if (next === animationSpeed) return animationSpeed;
    animationSpeed = next;
    try {
      window.localStorage.setItem(ANIMATION_SPEED_KEY, String(animationSpeed));
    } catch (error) {
      /* storage can be unavailable */
    }
    document.dispatchEvent(
      new CustomEvent('xeno:animation-speed', {
        detail: { speed: animationSpeed }
      })
    );
    return animationSpeed;
  }

  function toast(message) {
    if (window.XenoApp && typeof window.XenoApp.showToast === 'function') {
      window.XenoApp.showToast(message);
    }
  }

  /* ---------- per-station selection ---------- */

  function readMedia() {
    let stored = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(MEDIA_KEY) || 'null');
    } catch (error) {
      stored = null;
    }
    if (!stored || typeof stored !== 'object') stored = { v: 1, stations: {} };
    if (!stored.stations || typeof stored.stations !== 'object') stored.stations = {};
    stored.v = 1;
    return stored;
  }

  function writeMedia(media) {
    try {
      window.localStorage.setItem(MEDIA_KEY, JSON.stringify(media));
    } catch (error) {
      /* storage can be unavailable; the choice then lasts for this session only */
    }
  }

  function modelFor(locationId) {
    const media = readMedia();
    const entry = media.stations[locationId];
    return entry && typeof entry.model === 'string' && entry.model
      ? entry.model
      : 'none';
  }

  function setModel(locationId, ref) {
    if (!locationId) return;
    const media = readMedia();
    const entry = Object.assign({}, media.stations[locationId] || {});
    entry.model = ref || 'none';
    media.stations[locationId] = entry;
    writeMedia(media);
    refreshPickers();
    document.dispatchEvent(
      new CustomEvent('xeno:model-selection', {
        detail: { locationId, model: entry.model }
      })
    );
  }

  function stationData(locationId) {
    const locations = (window.XENO_DATA && window.XENO_DATA.locations) || [];
    const bodies = window.XENO_BODIES || [];
    return (
      locations.find((item) => item.id === locationId) ||
      bodies.find((item) => item.id === locationId) ||
      null
    );
  }

  function stationLabel(locationId, english) {
    const data = stationData(locationId);
    if (!data) return locationId;
    return english ? data.planetEn || data.planet : data.planet || locationId;
  }

  function isTintable(ref) {
    return CLAY.some((item) => item.id === ref);
  }

  function normalizeColor(value) {
    const text = String(value || '').trim();
    if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
    if (/^#[0-9a-f]{3}$/i.test(text)) {
      return (
        '#' +
        text[1] + text[1] + text[2] + text[2] + text[3] + text[3]
      ).toLowerCase();
    }
    const match = text.match(/rgba?\(([^)]+)\)/i);
    if (match) {
      const parts = match[1].split(',').map((part) => parseFloat(part));
      if (parts.length >= 3 && parts.slice(0, 3).every((n) => Number.isFinite(n))) {
        const toHex = (n) =>
          Math.max(0, Math.min(255, Math.round(n)))
            .toString(16)
            .padStart(2, '0');
        return '#' + toHex(parts[0]) + toHex(parts[1]) + toHex(parts[2]);
      }
    }
    return null;
  }

  function accentFor(locationId) {
    const data = stationData(locationId);
    if (data && data.theme && data.theme.accent) {
      const normalized = normalizeColor(data.theme.accent);
      if (normalized) return normalized;
    }
    try {
      const store = window.XenoStore;
      if (store && typeof store.getCustom === 'function') {
        const custom = store
          .getCustom()
          .find((item) => item.id === locationId);
        if (custom) {
          const colors = custom.colors || {};
          const normalized = normalizeColor(colors.accent || '');
          if (normalized) return normalized;
        }
      }
    } catch (error) {
      /* fall through to the CSS variable */
    }
    try {
      const css = window
        .getComputedStyle(document.documentElement)
        .getPropertyValue('--accent');
      const normalized = normalizeColor(css);
      if (normalized) return normalized;
    } catch (error) {
      /* ignore */
    }
    return '#c9a06a';
  }

  function colorFor(locationId) {
    const media = readMedia();
    const entry = media.stations[locationId];
    return entry && typeof entry.color === 'string' && entry.color
      ? normalizeColor(entry.color) || null
      : null;
  }

  function setColor(locationId, color) {
    if (!locationId) return;
    const media = readMedia();
    const entry = Object.assign({}, media.stations[locationId] || {});
    const normalized = color ? normalizeColor(color) : null;
    if (normalized) entry.color = normalized;
    else delete entry.color;
    media.stations[locationId] = entry;
    writeMedia(media);
    refreshPickers();
  }

  function resolvedTint(locationId) {
    return colorFor(locationId) || accentFor(locationId);
  }

  /* ---------- IndexedDB (custom models) ---------- */

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('IndexedDB unavailable'));
        return;
      }
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains('blobs')) {
          db.createObjectStore('blobs');
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('IndexedDB failed'));
    });
    return dbPromise;
  }

  function idbRequest(storeName, mode, action) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction(storeName, mode);
          const store = transaction.objectStore(storeName);
          let request;
          try {
            request = action(store);
          } catch (error) {
            reject(error);
            return;
          }
          request.onsuccess = () => resolve(request.result);
          request.onerror = () => reject(request.error || new Error('IndexedDB request failed'));
        })
    );
  }

  function idbPutModel(meta, blob) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction(['meta', 'blobs'], 'readwrite');
          transaction.objectStore('meta').put(meta);
          transaction.objectStore('blobs').put(blob, meta.id);
          transaction.oncomplete = () => resolve(true);
          transaction.onerror = () => reject(transaction.error || new Error('IndexedDB write failed'));
        })
    );
  }

  function idbDeleteModel(id) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction(['meta', 'blobs'], 'readwrite');
          transaction.objectStore('meta').delete(id);
          transaction.objectStore('blobs').delete(id);
          transaction.oncomplete = () => resolve(true);
          transaction.onerror = () => reject(transaction.error || new Error('IndexedDB delete failed'));
        })
    );
  }

  function adoptLegacyCustomModels() {
    const media = readMedia();
    const updates = [];
    customModels.forEach((item) => {
      if (item.locationId) return;
      const owners = Object.keys(media.stations).filter((key) => {
        const entry = media.stations[key];
        return entry && entry.model === 'custom:' + item.id;
      });
      if (owners.length === 1) {
        item.locationId = owners[0];
        updates.push(
          idbRequest('meta', 'readwrite', (store) => store.put(item)).catch(
            () => {}
          )
        );
      }
    });
    return Promise.all(updates);
  }

  function loadCustomModels() {
    return idbRequest('meta', 'readonly', (store) => store.getAll())
      .then((list) => {
        customModels = (Array.isArray(list) ? list : []).sort(
          (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
        );
        const adoption = adoptLegacyCustomModels();
        refreshPickers();
        return adoption;
      })
      .catch(() => {});
  }

  /* ---------- picker markup ---------- */

  function pickerHtml(locationId, english) {
    const lang = english === undefined ? isEnglish() : Boolean(english);
    const active = modelFor(locationId);
    const label = (key, fallback) => escapeHtml(T(key, fallback));

    const noneTile =
      `<button type="button" class="model-tile model-tile--none${active === 'none' ? ' is-selected' : ''}" ` +
      `data-model-choice="" title="${label('model.none', lang ? 'None' : '无')}">` +
      `<span class="model-tile__glyph model-tile__glyph--none">∅</span>` +
      `<span class="model-tile__label">${label('model.none', lang ? 'None' : '无')}</span></button>`;

    const stationRef = 'builtin:station:' + locationId;
    const stationTile =
      STATION_FILES.indexOf(locationId) >= 0
        ? `<button type="button" class="model-tile${active === stationRef ? ' is-selected' : ''}" ` +
          `data-model-choice="${stationRef}" title="${escapeHtml(stationLabel(locationId, lang))}">` +
          `<span class="model-tile__glyph model-tile__orb model-tile__orb--station" style="background: radial-gradient(circle at 34% 30%, #fff, ${escapeHtml(accentFor(locationId))} 58%, #15100d)"></span>` +
          `<span class="model-tile__label">${escapeHtml(stationLabel(locationId, lang))}</span></button>`
        : '';

    const tones = modelTones(locationId);
    const toneAllowed = (item) => {
      const tone = item.tone.indexOf('clay-') === 0 ? item.tone.slice(5) : item.tone;
      return tones.indexOf(tone) >= 0 || active === item.id;
    };

    const builtinTiles = BUILTINS.filter(toneAllowed).map((item) => {
      const chosen = active === item.id;
      return (
        `<button type="button" class="model-tile${chosen ? ' is-selected' : ''}" ` +
        `data-model-choice="${item.id}" title="${label(item.key, item.fallback)}">` +
        `<span class="model-tile__glyph model-tile__orb model-tile__orb--${item.tone}"></span>` +
        `<span class="model-tile__label">${label(item.key, item.fallback)}</span></button>`
      );
    }).join('');

    const clayTiles = CLAY.filter(toneAllowed).map((item) => {
      const chosen = active === item.id;
      return (
        `<button type="button" class="model-tile${chosen ? ' is-selected' : ''}" ` +
        `data-model-choice="${item.id}" title="${label(item.key, lang ? item.fallback : item.fallback)}">` +
        `<span class="model-tile__glyph model-tile__orb model-tile__orb--${item.tone}"></span>` +
        `<span class="model-tile__label">${label(item.key, lang ? item.fallback : item.fallback)}</span></button>`
      );
    }).join('');

    const customTiles = customModels
      .filter(
        (item) =>
          !item.locationId ||
          item.locationId === locationId ||
          active === 'custom:' + item.id
      )
      .map((item) => {
        const ref = 'custom:' + item.id;
        const chosen = active === ref;
        return (
          `<button type="button" class="model-tile${chosen ? ' is-selected' : ''}" ` +
          `data-model-choice="${escapeHtml(ref)}" title="${escapeHtml(item.name)}">` +
          `<span class="model-tile__glyph model-tile__orb model-tile__orb--glb">GLB</span>` +
          `<span class="model-tile__label">${escapeHtml(item.name)}</span>` +
          `<span class="model-tile__x" data-model-delete="${escapeHtml(item.id)}" ` +
          `title="${label('model.delete', '删除模型')}">×</span></button>`
        );
      })
      .join('');

    const addTile =
      `<button type="button" class="model-tile model-tile--add" data-model-add="1" ` +
      `title="${label('model.add', '导入 GLB')}">` +
      `<span class="model-tile__plus">+</span>` +
      `<span class="model-tile__label">${label('model.addShort', '导入')}</span></button>`;

    const customColor = colorFor(locationId);
    const tintRow = isTintable(active)
      ? `<div class="model-tint" data-model-tint data-location="${escapeHtml(locationId)}">` +
        `<span class="model-tint__label">${label('model.color', '颜色')}</span>` +
        `<label class="model-tint__follow"><input type="checkbox" data-model-accent${customColor ? '' : ' checked'}>` +
        `<span>${label('model.followAccent', '跟随强调色')}</span></label>` +
        `<input type="color" data-model-color value="${escapeHtml(resolvedTint(locationId))}" ` +
        `title="${label('model.color', '颜色')}" aria-label="${label('model.color', '颜色')}"></div>`
      : '';

    const lightingRow =
      window.XenoLighting &&
      typeof window.XenoLighting.controlHtml === 'function'
        ? `<div class="model-lighting">${window.XenoLighting.controlHtml()}</div>`
        : '';

    const multi = customModels.length > 0;

    return (
      `<section class="model-picker" data-model-picker data-location="${escapeHtml(locationId)}">` +
      `<div class="model-picker__head">` +
      `<h4>${label('model.title', '3D 模型')}</h4>` +
      `<span>${label('model.hint', '按类型显示 · 导入归本天体')}</span>` +
      `</div>` +
      `<div class="model-picker__rail">` +
      noneTile +
      stationTile +
      clayTiles +
      builtinTiles +
      (multi ? customTiles : '') +
      addTile +
      `</div>` +
      tintRow +
      lightingRow +
      `<p class="model-picker__note">${label('model.credit', '内置纹理：NASA、Solar System Scope 等（CC BY 4.0）· 详见 README')}</p>` +
      `</section>`
    );
  }

  function refreshPickers() {
    const nodes = Array.from(document.querySelectorAll('[data-model-picker]'));
    nodes.forEach((node) => {
      const locationId = node.getAttribute('data-location') || '';
      if (!locationId) return;
      node.outerHTML = pickerHtml(locationId);
    });
  }

  /* ---------- picker events ---------- */

  function chooseFile(locationId) {
    let input = document.getElementById('model-file-input');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = 'model-file-input';
      input.accept = '.glb,model/gltf-binary';
      input.hidden = true;
      document.body.appendChild(input);
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        const target = input.getAttribute('data-location') || '';
        input.value = '';
        importFile(file, target);
      });
    }
    input.setAttribute('data-location', locationId || '');
    input.click();
  }

  async function importFile(file, locationId) {
    if (!file) return;
    const tier = modelSizeTier(file.size);
    if (tier > 0) {
      const sizeMb = (
        Math.max(0, Number(file.size) || 0) /
        (1024 * 1024)
      ).toFixed(1);
      const title =
        tier >= 2
          ? T('model.sizeHugeTitle', '模型文件非常大')
          : T('model.sizeWarnTitle', '这个模型文件较大');
      const fallback =
        tier >= 2
          ? `文件大小 ${sizeMb} MB。加载时可能失败或闪退；仍然导入吗？`
          : `文件大小 ${sizeMb} MB。导入和加载可能较慢，并占用较多内存；继续导入吗？`;
      const message =
        tier >= 2
          ? T('model.sizeHugeBody', fallback, { size: sizeMb })
          : T('model.sizeWarnBody', fallback, { size: sizeMb });
      let proceed = false;
      if (
        window.XenoPortrait &&
        typeof window.XenoPortrait.confirm === 'function'
      ) {
        proceed = await window.XenoPortrait.confirm({
          title,
          message,
          confirmLabel: T('model.importAnyway', '仍然导入'),
          cancelLabel: T('common.cancel', '取消')
        });
      } else {
        proceed = window.confirm(`${title}\n\n${message}`);
      }
      if (!proceed) return;
    }
    let buffer = null;
    try {
      buffer = await file.arrayBuffer();
    } catch (error) {
      toast(T('model.readFailed', '读取 3D 模型失败'));
      return;
    }
    const head = new Uint8Array(buffer, 0, 4);
    const magic = String.fromCharCode(head[0], head[1], head[2], head[3]);
    if (magic !== 'glTF') {
      toast(T('model.bad', '不是有效的 GLB 模型'));
      return;
    }
    const base = String(file.name || 'model').replace(/\.glb$/i, '').trim();
    const name = (base || 'model').slice(0, 18);
    const id =
      'model-' +
      Date.now().toString(36) +
      '-' +
      Math.random().toString(36).slice(2, 6);
    const addedAt = Date.now();
    try {
      await idbPutModel(
        { id, name, size: file.size, addedAt, locationId: locationId || '' },
        new Blob([buffer], { type: 'model/gltf-binary' })
      );
    } catch (error) {
      toast(T('model.readFailed', '读取 3D 模型失败'));
      return;
    }
    customModels.unshift({
      id,
      name,
      size: file.size,
      addedAt,
      locationId: locationId || ''
    });
    refreshPickers();
    if (locationId) setModel(locationId, 'custom:' + id);
    else refreshPickers();
    toast(
      locationId
        ? T('model.importedBody', '已导入 3D 模型（仅用于这个天体）')
        : T('model.imported', '已导入 3D 模型')
    );
  }

  async function deleteCustomModel(id) {
    try {
      await idbDeleteModel(id);
    } catch (error) {
      /* still drop it from the list */
    }
    customModels = customModels.filter((item) => item.id !== id);
    const media = readMedia();
    Object.keys(media.stations).forEach((key) => {
      const entry = media.stations[key];
      if (entry && entry.model === 'custom:' + id) entry.model = 'none';
    });
    writeMedia(media);
    refreshPickers();
    toast(T('model.deleted', '已删除 3D 模型'));
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;
    document.addEventListener('xeno:lighting-changed', applyLighting);
    document.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || !target.closest) return;
      const remove = target.closest('[data-model-delete]');
      if (remove) {
        event.preventDefault();
        event.stopPropagation();
        deleteCustomModel(remove.getAttribute('data-model-delete'));
        return;
      }
      const add = target.closest('[data-model-add]');
      if (add) {
        event.preventDefault();
        const picker = add.closest('[data-model-picker]');
        chooseFile(picker ? picker.getAttribute('data-location') || '' : '');
        return;
      }
      const choice = target.closest('[data-model-choice]');
      if (choice) {
        const picker = choice.closest('[data-model-picker]');
        const locationId = picker ? picker.getAttribute('data-location') : '';
        if (!locationId) return;
        event.preventDefault();
        setModel(locationId, choice.getAttribute('data-model-choice') || 'none');
      }
    });
    document.addEventListener('change', (event) => {
      const target = event.target;
      if (!target || !target.closest) return;
      const row = target.closest('[data-model-tint]');
      if (!row) return;
      const locationId = row.getAttribute('data-location') || '';
      if (!locationId) return;
      if (target.matches('[data-model-accent]')) {
        if (target.checked) {
          setColor(locationId, null);
        } else {
          const colorInput = row.querySelector('[data-model-color]');
          setColor(locationId, colorInput ? colorInput.value : null);
        }
      } else if (target.matches('[data-model-color]')) {
        setColor(locationId, target.value || null);
      }
    });
  }

  /* ---------- Three.js loading / rendering ---------- */

  function loadThree() {
    if (threeLib) return Promise.resolve(threeLib);
    if (threePromise) return threePromise;
    threePromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'js/vendor/three-bundle.min.js';
      script.async = true;
      script.onload = () => {
        if (window.XENO_THREE && window.XENO_THREE.THREE && window.XENO_THREE.GLTFLoader) {
          threeLib = window.XENO_THREE;
          resolve(threeLib);
        } else {
          reject(new Error('three bundle did not initialise'));
        }
      };
      script.onerror = () => reject(new Error('three bundle failed to load'));
      document.head.appendChild(script);
    });
    return threePromise;
  }

  function readQuality() {
    try {
      const settings =
        window.XenoStore && typeof window.XenoStore.getSettings === 'function'
          ? window.XenoStore.getSettings()
          : null;
      const q = settings && settings.quality;
      if (q) {
        quality = {
          dpr: Number(q.dpr) || 1,
          fps: Number(q.fps) || 24,
          idle: q.idle !== false
        };
      }
    } catch (error) {
      /* keep the previous quality */
    }
    return quality;
  }

  function bindPointer() {
    if (pointerBound || !canvas) return;
    pointerBound = true;
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    canvas.addEventListener('dblclick', onDoubleClick);
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 1) event.preventDefault();
    });
    canvas.addEventListener('auxclick', (event) => {
      event.preventDefault();
    });
    window.addEventListener('pointerdown', onAnyInput, { passive: true });
    window.addEventListener('pointermove', onAnyInput, { passive: true });
    window.addEventListener('keydown', onAnyInput, { passive: true });
  }

  function onAnyInput() {
    lastInputAt = performance.now();
  }

  // True when the screen point lands on the current model. Viewing uses this
  // to tell "drag the planet" (rotate) from "swipe the empty stage" (change
  // station), because Android's gesture navigation keeps the extreme edges.
  function isPointerOnModel(clientX, clientY) {
    if (!root || !camera || !threeLib || !canvas) return false;
    const { THREE } = threeLib;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return false;
    root.updateMatrixWorld(true);
    camera.updateMatrixWorld(true);
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera);
    try {
      return raycaster.intersectObject(root, true).length > 0;
    } catch (error) {
      return false;
    }
  }

  function onPointerDown(event) {
    if (!active) return;
    if (event.pointerType === 'mouse' && event.button === 1) {
      event.preventDefault();
      rotateDrag = {
        pointerId: event.pointerId,
        x: event.clientX,
        y: event.clientY
      };
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        /* not supported */
      }
      canvas.style.cursor = 'grabbing';
      lastInputAt = performance.now();
      return;
    }
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    try {
      canvas.setPointerCapture(event.pointerId);
    } catch (error) {
      /* not supported */
    }
    if (pointers.size === 1) {
      // A mouse left-drag pans anywhere on the stage; a single finger pans
      // when it starts on the model (dragging empty stage keeps switching
      // stations).
      panning =
        event.pointerType === 'mouse' ||
        isPointerOnModel(event.clientX, event.clientY);
      inertiaX = 0;
      inertiaY = 0;
    } else if (pointers.size === 2) {
      panning = false;
      pinch = {
        distance: pointerDistance(),
        zoom: zoomFactor,
        mid: pointerMidpoint()
      };
    }
    lastInputAt = performance.now();
    event.preventDefault();
  }

  function pointerDistance() {
    const list = Array.from(pointers.values());
    if (list.length < 2) return 0;
    const dx = list[0].x - list[1].x;
    const dy = list[0].y - list[1].y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function pointerMidpoint() {
    const list = Array.from(pointers.values());
    if (list.length < 2) return null;
    return {
      x: (list[0].x + list[1].x) / 2,
      y: (list[0].y + list[1].y) / 2
    };
  }

  function onPointerMove(event) {
    if (!active) return;
    if (rotateDrag && event.pointerId === rotateDrag.pointerId) {
      const dx = event.clientX - rotateDrag.x;
      const dy = event.clientY - rotateDrag.y;
      rotateDrag.x = event.clientX;
      rotateDrag.y = event.clientY;
      rotateModel(dx, dy);
      lastInputAt = performance.now();
      return;
    }
    const pointer = pointers.get(event.pointerId);
    if (!pointer) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    pointer.x = event.clientX;
    pointer.y = event.clientY;
    lastInputAt = performance.now();
    if (pointers.size === 2 && pinch) {
      const distance = pointerDistance();
      if (distance > 0 && pinch.distance > 0) {
        zoomFactor = clamp(
          pinch.zoom * (pinch.distance / distance),
          minZoomFactor(),
          ZOOM_MAX_FACTOR
        );
        applyCameraPosition();
      }
      const mid = pointerMidpoint();
      if (mid && pinch.mid) rotateModel(mid.x - pinch.mid.x, mid.y - pinch.mid.y);
      pinch.mid = mid;
      return;
    }
    if (panning) panBy(dx, dy);
  }

  function onPointerUp(event) {
    if (rotateDrag && event.pointerId === rotateDrag.pointerId) {
      rotateDrag = null;
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (error) {
        /* not captured */
      }
      canvas.style.cursor = '';
      lastInputAt = performance.now();
      return;
    }
    pointers.delete(event.pointerId);
    try {
      canvas.releasePointerCapture(event.pointerId);
    } catch (error) {
      /* not captured */
    }
    if (pointers.size < 2) pinch = null;
    if (pointers.size === 0) panning = false;
    lastInputAt = performance.now();
  }

  function onWheel(event) {
    if (!active) return;
    event.preventDefault();
    lastInputAt = performance.now();
    zoomFactor = clamp(
      zoomFactor * (event.deltaY > 0 ? 1.08 : 0.92),
      minZoomFactor(),
      ZOOM_MAX_FACTOR
    );
    applyCameraPosition();
  }

  function onDoubleClick(event) {
    if (!active) return;
    event.preventDefault();
    resetView();
  }

  function fitDistance() {
    const aspect =
      camera && camera.aspect > 0 ? camera.aspect : window.innerWidth / Math.max(1, window.innerHeight);
    const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
    return clamp(1 / (FIT_FRACTION * tan * Math.min(1, aspect)), 2.4, 16);
  }

  function minZoomFactor() {
    return Math.max(
      ZOOM_MIN_FACTOR,
      Math.min(ZOOM_MAX_FACTOR, zoomLimit / Math.max(0.001, fitDistance()))
    );
  }

  function cameraDistance() {
    return Math.max(zoomLimit, fitDistance() * zoomFactor);
  }

  function applyCameraPosition() {
    if (!camera) return;
    camera.position.set(panX, panY, cameraDistance());
  }

  function panBy(dx, dy) {
    if (!active || !camera || (!dx && !dy)) return;
    const height = Math.max(1, window.innerHeight || 1);
    const distance = cameraDistance();
    const scale =
      (2 * distance * Math.tan(((FOV / 2) * Math.PI) / 180)) / height;
    panX -= dx * scale;
    panY += dy * scale;
    applyCameraPosition();
  }

  function rotateModel(dx, dy) {
    if (!root || (!dx && !dy)) return;
    root.rotation.y += dx * 0.006;
    root.rotation.x = clamp(root.rotation.x + dy * 0.006, -1.35, 1.35);
    inertiaX = dx * 0.005;
    inertiaY = dy * 0.005;
  }

  function resetView() {
    if (root) root.rotation.set(0.12, 0, 0);
    zoomFactor = 1;
    panX = 0;
    panY = 0;
    inertiaX = 0;
    inertiaY = 0;
    applyCameraPosition();
  }

  function fallbackLightingConfig() {
    return {
      preset: 'solar',
      exposure: 1.08,
      environmentIntensity: 1.15,
      ambient: 0.14,
      key: { color: 0xfff1df, intensity: 2.75, position: [4.2, 1.2, 0.2] },
      fill: { color: 0x8fb4ff, intensity: 0.1, position: [-2.4, -1.2, -2.2] }
    };
  }

  function environmentGlow(ctx, x, y, radius, stops) {
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
    stops.forEach((stop) => gradient.addColorStop(stop[0], stop[1]));
    ctx.fillStyle = gradient;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }

  function environmentCanvas(preset) {
    const width = 512;
    const height = 256;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    if (preset === 'studio') {
      const base = ctx.createLinearGradient(0, 0, 0, height);
      base.addColorStop(0, '#788290');
      base.addColorStop(0.46, '#46505d');
      base.addColorStop(0.64, '#262c35');
      base.addColorStop(1, '#0b0e13');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);
      environmentGlow(ctx, width * 0.27, height * 0.38, width * 0.25, [
        [0, 'rgba(255,255,255,0.98)'],
        [0.26, 'rgba(255,255,255,0.72)'],
        [0.62, 'rgba(220,232,255,0.18)'],
        [1, 'rgba(0,0,0,0)']
      ]);
      environmentGlow(ctx, width * 0.7, height * 0.43, width * 0.23, [
        [0, 'rgba(205,226,255,0.78)'],
        [0.36, 'rgba(160,196,255,0.34)'],
        [1, 'rgba(0,0,0,0)']
      ]);
      environmentGlow(ctx, width * 0.5, height * 0.08, width * 0.34, [
        [0, 'rgba(255,250,240,0.62)'],
        [0.5, 'rgba(255,245,232,0.2)'],
        [1, 'rgba(0,0,0,0)']
      ]);
      environmentGlow(ctx, width * 0.5, height * 1.02, width * 0.5, [
        [0, 'rgba(255,196,140,0.16)'],
        [1, 'rgba(0,0,0,0)']
      ]);
    } else {
      const base = ctx.createLinearGradient(0, 0, 0, height);
      base.addColorStop(0, '#01030a');
      base.addColorStop(0.42, '#06101e');
      base.addColorStop(0.58, '#0c1726');
      base.addColorStop(1, '#120b08');
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);
      const band = ctx.createLinearGradient(0, height * 0.34, 0, height * 0.62);
      band.addColorStop(0, 'rgba(60,96,160,0)');
      band.addColorStop(0.5, 'rgba(86,130,210,0.12)');
      band.addColorStop(1, 'rgba(60,96,160,0)');
      ctx.fillStyle = band;
      ctx.fillRect(0, height * 0.34, width, height * 0.28);
      for (let index = 0; index < 170; index += 1) {
        const x = (index * 97.31) % width;
        const y = (index * 53.17) % (height * 0.66);
        const alpha = 0.18 + ((index * 37) % 50) / 100;
        ctx.fillStyle = `rgba(220,235,255,${alpha.toFixed(2)})`;
        ctx.fillRect(x, y, index % 17 === 0 ? 1.6 : 1, index % 17 === 0 ? 1.6 : 1);
      }
      environmentGlow(ctx, width * 0.506, height * 0.412, width * 0.13, [
        [0, 'rgba(255,255,250,1)'],
        [0.16, 'rgba(255,246,214,0.98)'],
        [0.42, 'rgba(255,175,84,0.46)'],
        [1, 'rgba(255,128,32,0)']
      ]);
      environmentGlow(ctx, width * 0.506, height * 0.412, width * 0.46, [
        [0, 'rgba(255,195,120,0.25)'],
        [0.5, 'rgba(255,160,96,0.08)'],
        [1, 'rgba(0,0,0,0)']
      ]);
      environmentGlow(ctx, width * 0.83, height * 0.5, width * 0.28, [
        [0, 'rgba(62,116,220,0.22)'],
        [0.5, 'rgba(50,90,160,0.08)'],
        [1, 'rgba(0,0,0,0)']
      ]);
    }
    return canvas;
  }

  function environmentTarget(THREE, preset) {
    if (!renderer || typeof THREE.PMREMGenerator !== 'function') return null;
    const canvas = environmentCanvas(preset);
    if (!canvas) return null;
    const texture = new THREE.CanvasTexture(canvas);
    texture.mapping = THREE.EquirectangularReflectionMapping;
    texture.colorSpace = THREE.SRGBColorSpace;
    const generator = new THREE.PMREMGenerator(renderer);
    if (typeof generator.compileEquirectangularShader === 'function') {
      generator.compileEquirectangularShader();
    }
    const target = generator.fromEquirectangular(texture);
    texture.dispose();
    generator.dispose();
    return target;
  }

  function buildEnvironmentTargets(THREE) {
    const targets = {};
    if (!renderer || typeof THREE.PMREMGenerator !== 'function') return targets;
    ['solar', 'studio'].forEach((name) => {
      try {
        const target = environmentTarget(THREE, name);
        if (target && target.texture) targets[name] = target;
      } catch (error) {
        /* environment lighting is an enhancement; keep the lamp fallback */
      }
    });
    return targets;
  }

  function applyLighting() {
    if (!threeLib || !ambientLight || !renderer) return;
    const config =
      window.XenoLighting && typeof window.XenoLighting.presetConfig === 'function'
        ? window.XenoLighting.presetConfig()
        : fallbackLightingConfig();
    const target =
      environmentTargets && environmentTargets[config.preset]
        ? environmentTargets[config.preset]
        : null;
    if (scene) {
      scene.environment = target && target.texture ? target.texture : null;
      scene.environmentIntensity = config.environmentIntensity;
    }
    renderer.toneMappingExposure = config.exposure;
    ambientLight.intensity = config.ambient;
    if (keyLight) {
      keyLight.intensity = config.key.intensity;
      keyLight.color.setHex(config.key.color);
      keyLight.position.set(
        config.key.position[0],
        config.key.position[1],
        config.key.position[2]
      );
    }
    if (fillLight) {
      fillLight.intensity = config.fill.intensity;
      fillLight.color.setHex(config.fill.color);
      fillLight.position.set(
        config.fill.position[0],
        config.fill.position[1],
        config.fill.position[2]
      );
    }
  }

  function resize() {
    if (!renderer || !camera) return;
    const width = window.innerWidth;
    const height = Math.max(1, window.innerHeight);
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, Math.max(0.5, quality.dpr || 1))
    );
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    applyCameraPosition();
  }

  function ensureRenderer() {
    const { THREE } = threeLib;
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'planet3d';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      bindPointer();
    }
    if (!renderer) {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      if (THREE.ACESFilmicToneMapping !== undefined) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
      }
      renderer.toneMappingExposure = 1;
      renderer.setClearColor(0x000000, 0);
      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 200);
      camera.position.set(0, 0, 3.6);
      root = new THREE.Group();
      root.rotation.x = 0.12;
      scene.add(root);
      ambientLight = new THREE.AmbientLight(0xffffff, 0.82);
      scene.add(ambientLight);
      keyLight = new THREE.DirectionalLight(0xfff1df, 2.1);
      keyLight.position.set(2.6, 1.8, 2.8);
      // Keep the sun lamps in the model's frame so the lit side follows a
      // user rotation (middle mouse / two fingers) instead of staying pinned
      // to the camera frame.
      root.add(keyLight);
      fillLight = new THREE.DirectionalLight(0x8fb4ff, 0.45);
      fillLight.position.set(-2.4, -1.2, -2.2);
      root.add(fillLight);
      try {
        environmentTargets = buildEnvironmentTargets(THREE);
      } catch (error) {
        environmentTargets = null;
      }
      applyLighting();
    }
  }

  function disposeCurrent() {
    if (!currentModel) {
      spinNode = null;
      mixer = null;
      return;
    }
    const { THREE } = threeLib;
    if (mixer) {
      mixer.stopAllAction();
      mixer = null;
    }
    if (currentModel.container && root) {
      root.remove(currentModel.container);
    }
    currentModel.source.traverse((node) => {
      if (node.geometry) {
        try {
          node.geometry.dispose();
        } catch (error) {
          /* ignore */
        }
      }
      const materials = Array.isArray(node.material)
        ? node.material
        : node.material
          ? [node.material]
          : [];
      materials.forEach((material) => {
        Object.keys(material).forEach((key) => {
          const value = material[key];
          if (value && value.isTexture) {
            try {
              value.dispose();
            } catch (error) {
              /* ignore */
            }
          }
        });
        try {
          material.dispose();
        } catch (error) {
          /* ignore */
        }
      });
    });
    if (THREE) {
      /* nothing else to release for groups */
    }
    currentModel = null;
    spinNode = null;
    loadedRef = null;
  }

  function setupModel(gltf, ref) {
    const { THREE } = threeLib;
    disposeCurrent();
    const container = new THREE.Group();
    container.add(gltf.scene);

    const box = new THREE.Box3().setFromObject(gltf.scene);
    if (box.isEmpty()) throw new Error('empty model');
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const radius = Math.max(size.x, size.y, size.z) * 0.5 || 1;
    const scale = 1 / radius;
    gltf.scene.scale.setScalar(scale);
    gltf.scene.position.copy(center).multiplyScalar(-scale);
    root.add(container);
    root.rotation.set(0.12, 0, 0);
    root.updateMatrixWorld(true);
    const clearance = new THREE.Box3().setFromObject(container);
    if (!clearance.isEmpty()) {
      const reach = Math.max(
        Math.abs(clearance.min.x),
        Math.abs(clearance.max.x),
        Math.abs(clearance.min.y),
        Math.abs(clearance.max.y),
        Math.abs(clearance.min.z),
        Math.abs(clearance.max.z)
      );
      zoomLimit = Math.max(1.1, reach + ZOOM_FLOOR_PAD);
    } else {
      zoomLimit = 1.3;
    }

    spinNode = null;
    gltf.scene.traverse((node) => {
      if (!spinNode && node.name === 'XenoSpin') spinNode = node;
    });

    mixer = null;
    if (gltf.animations && gltf.animations.length) {
      mixer = new THREE.AnimationMixer(gltf.scene);
      gltf.animations.forEach((clip) => {
        const action = mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.play();
      });
    }

    resetView();
    currentModel = { container, source: gltf.scene, ref };
    loadedRef = ref;
  }

  function modelUrl(ref) {
    if (ref.indexOf('builtin:') !== 0) return null;
    if (ref.indexOf('builtin:station:') === 0) {
      const stationId = ref.slice('builtin:station:'.length);
      return STATION_FILES.indexOf(stationId) >= 0
        ? 'assets/models3d/stations/' + stationId + '.glb'
        : null;
    }
    const builtin = BUILTINS.concat(CLAY).find((item) => item.id === ref);
    return builtin ? 'assets/models3d/' + builtin.file + '.glb' : null;
  }

  async function loadModel(ref) {
    const { GLTFLoader } = threeLib;
    const loader = new GLTFLoader();
    let buffer = null;
    if (ref.indexOf('builtin:') === 0) {
      const url = modelUrl(ref);
      if (!url) throw new Error('unknown built-in');
      const response = await fetch(url);
      if (!response.ok) throw new Error('fetch ' + response.status);
      buffer = await response.arrayBuffer();
    } else if (ref.indexOf('custom:') === 0) {
      const id = ref.slice(7);
      const blob = await idbRequest('blobs', 'readonly', (store) => store.get(id));
      if (!blob) throw new Error('missing model');
      buffer = await blob.arrayBuffer();
    } else {
      throw new Error('unknown model reference');
    }
    return new Promise((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });
  }

  /* ---------- video behind the 3D stage ---------- */

  function pausePortraitVideo() {
    pausedVideos = [];
    document.querySelectorAll('#portrait video').forEach((video) => {
      if (!video.paused) {
        pausedVideos.push(video);
        try {
          video.pause();
        } catch (error) {
          /* ignore */
        }
      }
    });
  }

  function resumePortraitVideo() {
    if (!pausedVideos) return;
    pausedVideos.forEach((video) => {
      try {
        video.play().catch(() => {});
      } catch (error) {
        /* ignore */
      }
    });
    pausedVideos = null;
  }

  /* ---------- lifecycle ---------- */

  function startLoop() {
    if (rafId) return;
    lastFrame = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (!rafId) return;
    window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  function tick(now) {
    rafId = 0;
    if (!active || !renderer) return;
    rafId = window.requestAnimationFrame(tick);
    if (now - lastQualityRead > 1500) {
      lastQualityRead = now;
      readQuality();
    }
    const fpsLimit = quality.idle && now - lastInputAt > 6000 ? Math.min(quality.fps, 12) : quality.fps;
    const interval = 1000 / Math.max(6, fpsLimit);
    if (lastFrame && now - lastFrame < interval - 0.5) return;
    const dt = lastFrame ? Math.min(0.1, (now - lastFrame) / 1000) : 0.016;
    lastFrame = now;

    const speed = animationSpeed;
    if (mixer) {
      mixer.update(dt * speed);
    } else {
      const target = spinNode || root;
      if (target) target.rotation.y += AUTO_SPIN * dt * speed;
    }
    if (!panning) {
      if (root && (Math.abs(inertiaX) > 0.00001 || Math.abs(inertiaY) > 0.00001)) {
        root.rotation.y += inertiaX;
        root.rotation.x = clamp(root.rotation.x + inertiaY, -1.35, 1.35);
        inertiaX *= 0.94;
        inertiaY *= 0.94;
        if (Math.abs(inertiaX) < 0.00001) inertiaX = 0;
        if (Math.abs(inertiaY) < 0.00001) inertiaY = 0;
      }
      if (root) root.rotation.x = clamp(root.rotation.x, -1.35, 1.35);
    }
    renderer.render(scene, camera);
  }

  function activatePrepared() {
    if (!active) return;
    const token = ++activationToken;
    readQuality();
    loadThree()
      .then(async () => {
        if (token !== activationToken || !active) return;
        ensureRenderer();
        resize();
        if (loadedRef !== prepared.ref) {
          const gltf = await loadModel(prepared.ref);
          if (token !== activationToken || !active) return;
          setupModel(gltf, prepared.ref);
        }
        applyTint(prepared.locationId, prepared.ref);
        pausePortraitVideo();
        startLoop();
      })
      .catch((error) => {
        if (token !== activationToken || !active) return;
        active = false;
        stopLoop();
        resumePortraitVideo();
        document.body.classList.remove('is-3d-view');
        document.dispatchEvent(
          new CustomEvent('xeno:3d-error', {
            detail: { message: String((error && error.message) || error) }
          })
        );
      });
  }

  function applyTint(locationId, ref) {
    if (!isTintable(ref) || !currentModel) return;
    const color = resolvedTint(locationId);
    currentModel.source.traverse((node) => {
      const materials = Array.isArray(node.material)
        ? node.material
        : node.material
          ? [node.material]
          : [];
      materials.forEach((material) => {
        if (material && material.color && material.color.set) {
          material.color.set(color);
        }
      });
    });
  }

  function prepare(locationId, ref) {
    prepared = {
      locationId: locationId || '',
      ref: ref || 'none'
    };
  }

  function enterLayer() {
    active = true;
    readQuality();
    document.body.classList.add('is-3d-view');
    activatePrepared();
  }

  function exitLayer() {
    active = false;
    activationToken += 1;
    stopLoop();
    resumePortraitVideo();
    document.body.classList.remove('is-3d-view');
  }

  function pauseLayer() {
    if (active) stopLoop();
  }

  function resumeLayer() {
    if (active && !rafId) startLoop();
  }

  function destroyLayer() {
    exitLayer();
    disposeCurrent();
    if (environmentTargets) {
      Object.keys(environmentTargets).forEach((key) => {
        try {
          environmentTargets[key].dispose();
        } catch (error) {
          /* ignore */
        }
      });
      environmentTargets = null;
    }
    if (renderer) {
      try {
        renderer.dispose();
      } catch (error) {
        /* ignore */
      }
      renderer = null;
      scene = null;
      camera = null;
      root = null;
    }
    if (canvas && canvas.parentNode) canvas.parentNode.removeChild(canvas);
    canvas = null;
    pointerBound = false;
    threeLib = null;
    threePromise = null;
  }

  /* ---------- boot ---------- */

  if (window.XenoLayers && typeof window.XenoLayers.register === 'function') {
    window.XenoLayers.register('3d', {
      kind: '3d',
      enter: enterLayer,
      exit: exitLayer,
      resize: resize,
      pause: pauseLayer,
      resume: resumeLayer,
      destroy: destroyLayer
    });
  }

  bindEvents();
  loadCustomModels();

  window.XenoPlanet3D = {
    BUILTINS,
    CLAY,
    pickerHtml,
    refreshPickers,
    modelFor,
    setModel,
    colorFor,
    setColor,
    accentFor,
    isTintable,
    isPointerOnModel,
    sizeTier: modelSizeTier,
    importModel: importFile,
    deleteModel: deleteCustomModel,
    resetView,
    animationSpeed: animationSpeedValue,
    setAnimationSpeed,
    modelTones,
    prepare,
    activatePrepared,
    loadThree,
    destroy: destroyLayer,
    debugObjects: () => ({
      root,
      scene,
      camera,
      renderer,
      three: threeLib
    }),
    debug: () => ({
      active,
      lighting: window.XenoLighting ? window.XenoLighting.enabled() : null,
      lightingPreset: window.XenoLighting ? window.XenoLighting.preset() : null,
      environmentMaps: environmentTargets ? Object.keys(environmentTargets) : [],
      environmentIntensity: scene ? scene.environmentIntensity : null,
      toneMapping: renderer ? renderer.toneMapping : null,
      toneMappingAces: Boolean(
        renderer &&
        threeLib &&
        renderer.toneMapping === threeLib.THREE.ACESFilmicToneMapping
      ),
      exposure: renderer ? renderer.toneMappingExposure : null,
      loadedRef,
      animationSpeed,
      hasRenderer: Boolean(renderer),
      customModels: customModels.length,
      prepared: prepared.ref,
      zoom: zoomFactor,
      zoomLimit,
      minZoom: minZoomFactor(),
      pan: { x: panX, y: panY },
      lightsFollowModel: Boolean(
        keyLight && root && keyLight.parent === root &&
        fillLight && fillLight.parent === root
      ),
      rotation:
        root
          ? { x: root.rotation.x, y: root.rotation.y }
          : null,
      tint: isTintable(loadedRef) ? resolvedTint(prepared.locationId) : null,
      cameraZ: camera ? camera.position.z : null,
      fit: camera ? fitDistance() : null,
      aspect: camera ? camera.aspect : null,
      rootBox:
        root && threeLib
          ? (function () {
              const box = new threeLib.THREE.Box3().setFromObject(root);
              return {
                min: box.min.toArray(),
                max: box.max.toArray()
              };
            })()
          : null
    })
  };
})();
