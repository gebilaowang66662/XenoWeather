/* XenoWeather — per-station ambient sound.

   A station can carry one looping ambient recording: one of the three bundled
   NASA / PDS recordings or a user-imported audio file. The picker lives in the
   dossier next to the 3D model picker; playback happens only in viewing mode.
   Selection is stored in localStorage under xeno.ambience; custom sounds live
   in IndexedDB (database xeno-sounds). Decoding and looping use Web Audio so
   the volume is app-local (no system-volume side effects) and two sounds can
   be crossfaded when the station changes. */

(function () {
  'use strict';

  const STORE_KEY = 'xeno.ambience';
  const DB_NAME = 'xeno-sounds';
  const DB_VERSION = 1;
  const MAX_SOUND_BYTES = 12 * 1024 * 1024;
  const DEFAULT_VOLUME = 50;
  const FADE_IN = 0.4;
  const FADE_OUT = 0.32;

  // Each bundled recording belongs to one built-in body, like the station 3D
  // models. Bodies with no recording get no built-in tile (custom uploads are
  // still available everywhere).
  const BUILTINS = [
    { id: 'builtin:solar-flare', station: 'sun', file: 'solar-flare.wav', key: 'sound.builtin.sun', fallback: '太阳耀斑' },
    { id: 'builtin:earth-chorus', station: 'earth', file: 'earth-chorus.mp3', key: 'sound.builtin.earth', fallback: '地球合唱' },
    { id: 'builtin:mars-wind', station: 'mars', file: 'mars-wind.mp3', key: 'sound.builtin.mars', fallback: '火星风声' },
    { id: 'builtin:jupiter-chorus', station: 'jupiter', file: 'jupiter-chorus.mp3', key: 'sound.builtin.jupiter', fallback: '木星合唱' },
    { id: 'builtin:saturn-radio', station: 'saturn', file: 'saturn-radio.wav', key: 'sound.builtin.saturn', fallback: '土星射电' },
    { id: 'builtin:io-waves', station: 'io', file: 'io-waves.wav', key: 'sound.builtin.io', fallback: '木卫一波动' },
    { id: 'builtin:europa-waves', station: 'europa', file: 'europa-waves.mp3', key: 'sound.builtin.europa', fallback: '木卫二波动' },
    { id: 'builtin:enceladus-waves', station: 'enceladus', file: 'enceladus-waves.mp3', key: 'sound.builtin.enceladus', fallback: '土卫二波动' },
    { id: 'builtin:huygens-radar', station: 'titan', file: 'huygens-radar.mp3', key: 'sound.builtin.titan', fallback: '土卫六雷达' }
  ];

  let state = readState();
  let custom = [];
  let dbPromise = null;
  let audioContext = null;
  let current = null; // { ref, source, gain }
  let cachedRef = null;
  let cachedBuffer = null;
  let loadToken = 0;
  let active = false;
  let paused = false;
  let eventsBound = false;

  /* ---------- small helpers ---------- */

  function T(key, fallback, vars) {
    const value =
      window.XenoText && typeof window.XenoText.t === 'function'
        ? window.XenoText.t(key, vars)
        : '';
    return value && value !== key ? value : fallback !== undefined ? fallback : key;
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isEnglish() {
    return Boolean(
      (window.XenoSceneI18n && window.XenoSceneI18n.isEnglish && window.XenoSceneI18n.isEnglish()) ||
        (window.XenoText && window.XenoText.isEnglish && window.XenoText.isEnglish())
    );
  }

  function toast(message) {
    if (window.XenoApp && typeof window.XenoApp.showToast === 'function') {
      window.XenoApp.showToast(message);
    }
  }

  function currentStation() {
    return window.XenoApp && typeof window.XenoApp.currentId === 'function'
      ? window.XenoApp.currentId()
      : '';
  }

  /* ---------- per-station selection + volume ---------- */

  function readState() {
    let stored = null;
    try {
      stored = JSON.parse(window.localStorage.getItem(STORE_KEY) || 'null');
    } catch (error) {
      stored = null;
    }
    const next = { v: 1, volume: DEFAULT_VOLUME, enabled: true, stations: {} };
    if (stored && typeof stored === 'object') {
      if (stored.stations && typeof stored.stations === 'object') {
        next.stations = stored.stations;
      }
      if (typeof stored.enabled === 'boolean') next.enabled = stored.enabled;
      const volume = Number(stored.volume);
      if (Number.isFinite(volume)) {
        next.volume = Math.max(0, Math.min(100, Math.round(volume)));
      }
    }
    return next;
  }

  function writeState() {
    try {
      window.localStorage.setItem(STORE_KEY, JSON.stringify(state));
    } catch (error) {
      /* storage can be unavailable; the choice then lasts for this session */
    }
  }

  function availableBuiltins(locationId) {
    return BUILTINS.filter((item) => item.station === locationId);
  }

  function soundFor(locationId) {
    const entry = state.stations[locationId];
    const ref =
      entry && typeof entry.sound === 'string' && entry.sound
        ? entry.sound
        : 'none';
    // A built-in clip only exists on its own body. Older 1.10.225/226 builds
    // let any built-in be chosen anywhere; such a leftover choice is ignored.
    if (ref.indexOf('builtin:') === 0) {
      return availableBuiltins(locationId).some((item) => item.id === ref)
        ? ref
        : 'none';
    }
    return ref;
  }

  function setSound(locationId, ref) {
    if (!locationId) return;
    const entry = Object.assign({}, state.stations[locationId] || {});
    entry.sound = ref || 'none';
    state.stations[locationId] = entry;
    writeState();
    refreshPickers();
    if (active) refresh();
    document.dispatchEvent(
      new CustomEvent('xeno:sound-selection', {
        detail: { locationId, sound: entry.sound }
      })
    );
  }

  function volumeValue() {
    return state.volume;
  }

  function setVolume(percent) {
    const value = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));
    state.volume = value;
    writeState();
    document.querySelectorAll('[data-ambience-output]').forEach((out) => {
      out.textContent = value + '%';
    });
    document.querySelectorAll('[data-ambience-volume]').forEach((input) => {
      if (input !== document.activeElement) input.value = String(value);
    });
    if (current && audioContext && current.gain) {
      try {
        const now = audioContext.currentTime;
        current.gain.gain.cancelScheduledValues(now);
        current.gain.gain.setTargetAtTime(value / 100, now, 0.05);
      } catch (error) {
        /* ignore */
      }
    }
  }

  function enabledValue() {
    return state.enabled !== false;
  }

  function setEnabled(on) {
    state.enabled = Boolean(on);
    writeState();
    document.querySelectorAll('[data-ambience-enabled]').forEach((input) => {
      input.checked = state.enabled;
    });
    document.querySelectorAll('[data-ambience-volume]').forEach((input) => {
      input.disabled = !state.enabled;
    });
    if (active) refresh();
  }

  /* ---------- custom sounds (IndexedDB) ---------- */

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
      request.onerror = () =>
        reject(request.error || new Error('IndexedDB failed'));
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
          request.onerror = () =>
            reject(request.error || new Error('IndexedDB request failed'));
        })
    );
  }

  function idbPutSound(meta, blob) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction(['meta', 'blobs'], 'readwrite');
          transaction.objectStore('meta').put(meta);
          transaction.objectStore('blobs').put(blob, meta.id);
          transaction.oncomplete = () => resolve(true);
          transaction.onerror = () =>
            reject(transaction.error || new Error('IndexedDB write failed'));
        })
    );
  }

  function idbDeleteSound(id) {
    return openDb().then(
      (db) =>
        new Promise((resolve, reject) => {
          const transaction = db.transaction(['meta', 'blobs'], 'readwrite');
          transaction.objectStore('meta').delete(id);
          transaction.objectStore('blobs').delete(id);
          transaction.oncomplete = () => resolve(true);
          transaction.onerror = () =>
            reject(transaction.error || new Error('IndexedDB delete failed'));
        })
    );
  }

  function loadCustomSounds() {
    return idbRequest('meta', 'readonly', (store) => store.getAll())
      .then((list) => {
        custom = (Array.isArray(list) ? list : []).sort(
          (a, b) => (b.addedAt || 0) - (a.addedAt || 0)
        );
        refreshPickers();
      })
      .catch(() => {});
  }

  /* ---------- picker markup ---------- */

  function pickerHtml(locationId, english) {
    const lang = english === undefined ? isEnglish() : Boolean(english);
    const activeRef = soundFor(locationId);
    const label = (key, fallback) => escapeHtml(T(key, fallback));

    const noneTile =
      `<button type="button" class="model-tile model-tile--none${activeRef === 'none' ? ' is-selected' : ''}" ` +
      `data-sound-choice="" title="${label('sound.none', lang ? 'None' : '无')}">` +
      `<span class="model-tile__glyph model-tile__glyph--none">∅</span>` +
      `<span class="model-tile__label">${label('sound.none', lang ? 'None' : '无')}</span></button>`;

    const waveGlyph =
      '<span class="model-tile__glyph sound-tile__wave" aria-hidden="true">' +
      '<svg viewBox="0 0 32 32"><path d="M4 16h3l2.5-8 4 16 3-12 2.5 5H28"/></svg></span>';

    const stationBuiltins = availableBuiltins(locationId);
    const builtinTiles = stationBuiltins.map((item) => {
      const chosen = activeRef === item.id;
      return (
        `<button type="button" class="model-tile${chosen ? ' is-selected' : ''}" ` +
        `data-sound-choice="${item.id}" title="${label(item.key, item.fallback)}">` +
        waveGlyph +
        `<span class="model-tile__label">${label(item.key, item.fallback)}</span></button>`
      );
    }).join('');

    const customTiles = custom
      .map((item) => {
        const ref = 'custom:' + item.id;
        const chosen = activeRef === ref;
        return (
          `<button type="button" class="model-tile${chosen ? ' is-selected' : ''}" ` +
          `data-sound-choice="${escapeHtml(ref)}" title="${escapeHtml(item.name)}">` +
          `<span class="model-tile__glyph sound-tile__note" aria-hidden="true">♪</span>` +
          `<span class="model-tile__label">${escapeHtml(item.name)}</span>` +
          `<span class="model-tile__x" data-sound-delete="${escapeHtml(item.id)}" ` +
          `title="${label('sound.delete', '删除音频')}">×</span></button>`
        );
      })
      .join('');

    const addTile =
      `<button type="button" class="model-tile model-tile--add" data-sound-add="1" ` +
      `title="${label('sound.add', '导入音频')}">` +
      `<span class="model-tile__plus">+</span>` +
      `<span class="model-tile__label">${label('sound.addShort', '导入')}</span></button>`;

    const volumeRow =
      activeRef !== 'none'
        ? `<label class="sound-volume" data-sound-volume-row data-location="${escapeHtml(locationId)}">` +
          `<span class="sound-volume__label">${label('sound.volume', '音量')}</span>` +
          `<input type="range" data-ambience-volume min="0" max="100" step="1" value="${state.volume}"${state.enabled ? '' : ' disabled'}>` +
          `<output data-ambience-output>${state.volume}%</output></label>`
        : '';

    const masterSwitch =
      `<label class="mini-switch sound-master">` +
      `<span class="mini-switch__copy">` +
      `<strong>${label('sound.enabled', lang ? 'Play ambient sound' : '播放环境声')}</strong>` +
      `<small>${label('sound.enabledHint', lang ? 'When off, viewing stays silent while per-body choices and volume are kept' : '关闭后观赏模式静音，保留各天体的选择和音量')}</small>` +
      `</span>` +
      `<input type="checkbox" class="switch-input" data-ambience-enabled${state.enabled ? ' checked' : ''}>` +
      `<span class="switch-track" aria-hidden="true"><i></i></span>` +
      `</label>`;

    return (
      `<section class="model-picker sound-picker" data-sound-picker data-location="${escapeHtml(locationId)}">` +
      `<div class="model-picker__head">` +
      `<h4>${label('sound.title', '声音')}</h4>` +
      `<span>${label('sound.hint', '观赏模式下循环播放；默认无')}</span>` +
      `</div>` +
      `<div class="model-picker__rail">` +
      noneTile +
      builtinTiles +
      customTiles +
      addTile +
      `</div>` +
      masterSwitch +
      volumeRow +
      (stationBuiltins.length
        ? `<p class="model-picker__note">${label('sound.credit', '内置录音：NASA / JPL / PDS / 爱荷华大学（详见 README）')}</p>`
        : '') +
      `</section>`
    );
  }

  function refreshPickers() {
    const nodes = Array.from(document.querySelectorAll('[data-sound-picker]'));
    nodes.forEach((node) => {
      const locationId = node.getAttribute('data-location') || '';
      if (!locationId) return;
      node.outerHTML = pickerHtml(locationId);
    });
  }

  /* ---------- picker events ---------- */

  function chooseFile(locationId) {
    let input = document.getElementById('sound-file-input');
    if (!input) {
      input = document.createElement('input');
      input.type = 'file';
      input.id = 'sound-file-input';
      input.accept = 'audio/*,.mp3,.wav,.ogg,.m4a';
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

  function validateAudio(buffer) {
    return new Promise((resolve, reject) => {
      let context = null;
      try {
        if (typeof window.OfflineAudioContext === 'function') {
          context = new window.OfflineAudioContext(1, 1, 48000);
        } else {
          const AC = window.AudioContext || window.webkitAudioContext;
          if (AC) context = new AC();
        }
      } catch (error) {
        context = null;
      }
      if (!context || typeof context.decodeAudioData !== 'function') {
        reject(new Error('audio decoding unavailable'));
        return;
      }
      // decodeAudioData detaches its input, so give it a copy for validation.
      context
        .decodeAudioData(buffer.slice(0))
        .then((decoded) => {
          try {
            if (typeof context.close === 'function') context.close();
          } catch (error) {
            /* ignore */
          }
          resolve(decoded.duration);
        })
        .catch(reject);
    });
  }

  async function importFile(file, locationId) {
    if (!file) return;
    const name = String(file.name || '');
    const extOk = /\.(mp3|wav|ogg|m4a|aac)$/i.test(name);
    const typeOk = /^audio\//i.test(file.type || '');
    if (!typeOk && !extOk) {
      toast(T('sound.bad', '这个音频无法播放（用 MP3 / WAV / OGG）'));
      return;
    }
    if (file.size > MAX_SOUND_BYTES) {
      toast(T('sound.tooBig', '音频文件太大（最大 12MB）'));
      return;
    }
    let buffer = null;
    try {
      buffer = await file.arrayBuffer();
    } catch (error) {
      toast(T('sound.readFailed', '读取音频失败'));
      return;
    }
    try {
      await validateAudio(buffer);
    } catch (error) {
      toast(T('sound.bad', '这个音频无法播放（用 MP3 / WAV / OGG）'));
      return;
    }
    const base = name.replace(/\.[^.]+$/, '').trim();
    const soundName = (base || 'audio').slice(0, 18);
    const id =
      'sound-' +
      Date.now().toString(36) +
      '-' +
      Math.random().toString(36).slice(2, 6);
    const addedAt = Date.now();
    try {
      await idbPutSound(
        { id, name: soundName, size: file.size, addedAt },
        new Blob([buffer], { type: file.type || 'audio/mpeg' })
      );
    } catch (error) {
      toast(T('sound.readFailed', '读取音频失败'));
      return;
    }
    custom.unshift({ id, name: soundName, size: file.size, addedAt });
    refreshPickers();
    if (locationId) setSound(locationId, 'custom:' + id);
    toast(T('sound.imported', '已导入声音'));
  }

  async function deleteCustomSound(id) {
    try {
      await idbDeleteSound(id);
    } catch (error) {
      /* still drop it from the list */
    }
    custom = custom.filter((item) => item.id !== id);
    let changed = false;
    Object.keys(state.stations).forEach((key) => {
      const entry = state.stations[key];
      if (entry && entry.sound === 'custom:' + id) {
        entry.sound = 'none';
        changed = true;
      }
    });
    if (changed) {
      writeState();
      if (active) refresh();
    }
    refreshPickers();
    toast(T('sound.deleted', '已删除声音'));
  }

  function bindEvents() {
    if (eventsBound) return;
    eventsBound = true;
    document.addEventListener('click', (event) => {
      const target = event.target;
      if (!target || !target.closest) return;
      const remove = target.closest('[data-sound-delete]');
      if (remove) {
        event.preventDefault();
        event.stopPropagation();
        deleteCustomSound(remove.getAttribute('data-sound-delete'));
        return;
      }
      const add = target.closest('[data-sound-add]');
      if (add) {
        event.preventDefault();
        const picker = add.closest('[data-sound-picker]');
        chooseFile(picker ? picker.getAttribute('data-location') || '' : '');
        return;
      }
      const choice = target.closest('[data-sound-choice]');
      if (choice) {
        const picker = choice.closest('[data-sound-picker]');
        const locationId = picker ? picker.getAttribute('data-location') : '';
        if (!locationId) return;
        event.preventDefault();
        setSound(locationId, choice.getAttribute('data-sound-choice') || 'none');
      }
    });
    document.addEventListener('input', (event) => {
      const target = event.target;
      if (target && target.matches && target.matches('[data-ambience-volume]')) {
        setVolume(target.value);
      }
    });
    document.addEventListener('change', (event) => {
      const target = event.target;
      if (target && target.matches && target.matches('[data-ambience-enabled]')) {
        setEnabled(target.checked);
      }
    });
  }

  /* ---------- playback ---------- */

  function ensureContext() {
    if (audioContext) return audioContext;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioContext = new AC();
    } catch (error) {
      audioContext = null;
    }
    return audioContext;
  }

  function fadeOut() {
    if (!current) return;
    const old = current;
    current = null;
    try {
      if (audioContext) {
        const now = audioContext.currentTime;
        old.gain.gain.cancelScheduledValues(now);
        old.gain.gain.setTargetAtTime(0, now, 0.08);
        old.source.stop(now + FADE_OUT);
      } else {
        old.source.stop();
      }
    } catch (error) {
      try {
        old.source.stop();
      } catch (error2) {
        /* already stopped */
      }
    }
  }

  async function decodeSound(ref) {
    if (cachedRef === ref && cachedBuffer) return cachedBuffer;
    let data = null;
    if (ref.indexOf('builtin:') === 0) {
      const item = BUILTINS.find((entry) => entry.id === ref);
      if (!item) throw new Error('unknown sound');
      const response = await fetch('assets/audio/' + item.file);
      if (!response.ok) throw new Error('fetch ' + response.status);
      data = await response.arrayBuffer();
    } else if (ref.indexOf('custom:') === 0) {
      const id = ref.slice(7);
      const blob = await idbRequest('blobs', 'readonly', (store) => store.get(id));
      if (!blob) throw new Error('missing sound');
      data = await blob.arrayBuffer();
    } else {
      throw new Error('unknown sound reference');
    }
    const context = ensureContext();
    if (!context) throw new Error('audio unavailable');
    const buffer = await context.decodeAudioData(data);
    cachedRef = ref;
    cachedBuffer = buffer;
    return buffer;
  }

  async function playRef(ref) {
    const token = ++loadToken;
    fadeOut();
    let buffer = null;
    try {
      buffer = await decodeSound(ref);
    } catch (error) {
      return;
    }
    if (token !== loadToken || !active || paused) return;
    const context = ensureContext();
    if (!context) return;
    try {
      if (context.state === 'suspended') await context.resume();
    } catch (error) {
      /* autoplay may still be blocked */
    }
    if (token !== loadToken || !active || paused) return;
    try {
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.loop = true;
      const gain = context.createGain();
      const level = state.volume / 100;
      gain.gain.setValueAtTime(0, context.currentTime);
      gain.gain.linearRampToValueAtTime(level, context.currentTime + FADE_IN);
      source.connect(gain);
      gain.connect(context.destination);
      source.start();
      current = { ref, source, gain };
    } catch (error) {
      current = null;
    }
  }

  function refresh() {
    if (!active || paused) return;
    const ref = soundFor(currentStation());
    if (!enabledValue() || ref === 'none') {
      loadToken += 1;
      fadeOut();
      return;
    }
    if (current && current.ref === ref) return;
    playRef(ref);
  }

  function enter() {
    active = true;
    paused = false;
    const ref = soundFor(currentStation());
    if (enabledValue() && ref !== 'none') {
      // Create/resume the context inside the eye-click gesture so Web Audio is
      // allowed to start on Android WebView as well.
      const context = ensureContext();
      if (context && context.state === 'suspended') {
        try {
          context.resume().catch(() => {});
        } catch (error) {
          /* ignore */
        }
      }
    }
    refresh();
  }

  function exit() {
    active = false;
    paused = false;
    loadToken += 1;
    fadeOut();
    // The AudioContext keeps an AAudio stream alive even after the source has
    // stopped. Suspend it once the fade has finished so leaving viewing mode
    // releases the media stream (and audio focus) on Android.
    if (audioContext) {
      window.setTimeout(() => {
        if (!active && audioContext && audioContext.state === 'running') {
          try {
            audioContext.suspend().catch(() => {});
          } catch (error) {
            /* ignore */
          }
        }
      }, 450);
    }
  }

  // A modal opened from viewing (currently the space preview) must not keep
  // the current station's ambient recording running underneath it. The
  // AudioContext stays alive; only the source fades out, and resume() brings
  // the current station's choice back when the dialog closes.
  function pause() {
    if (!active) return;
    paused = true;
    loadToken += 1;
    fadeOut();
  }

  function resume() {
    if (!active) {
      paused = false;
      return;
    }
    paused = false;
    refresh();
  }

  function bindGlobal() {
    document.addEventListener('xeno:station', () => {
      if (active) refresh();
    });
    document.addEventListener('visibilitychange', () => {
      if (!audioContext) return;
      if (document.hidden) {
        try {
          audioContext.suspend().catch(() => {});
        } catch (error) {
          /* ignore */
        }
      } else if (active) {
        try {
          audioContext.resume().catch(() => {});
        } catch (error) {
          /* ignore */
        }
      }
    });
  }

  bindEvents();
  bindGlobal();
  loadCustomSounds();

  window.XenoAmbience = {
    BUILTINS,
    pickerHtml,
    refreshPickers,
    soundFor,
    setSound,
    volume: volumeValue,
    setVolume,
    importSound: importFile,
    deleteSound: deleteCustomSound,
    enter,
    exit,
    pause,
    resume,
    refresh,
    debug: () => ({
      active,
      paused,
      enabled: enabledValue(),
      current: current ? current.ref : null,
      volume: state.volume,
      custom: custom.length,
      audioState: audioContext ? audioContext.state : null
    }),
    setEnabled,
    enabled: enabledValue
  };
})();
