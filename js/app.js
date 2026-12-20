/* XenoWeather — interface, forecast model, station navigation. */

(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const BUILTIN = (window.XENO_DATA.locations || []).concat(
    window.XENO_BODIES || []
  );
  const SCIENCE = window.XENO_SCIENCE || {};

  // Fictional body text (planet names, conditions, dossier copy) lives in the
  // data files as Chinese; this layer swaps it for the English dictionary.
  // Real weather arrives from js/weather.js as Chinese sentences such as
  // "湿度 84% · 东风风 · 23 km/h"; this rewrites those parts into English.
  function realtimeText(value) {
    const api = window.XenoSceneI18n;
    if (!api || !api.isEnglish() || typeof value !== 'string') return value;
    let out = api.text(value);
    // direction first: the generic "风向" rule would otherwise consume it
    out = out.replace(/风向\s*([东南西北]{1,2})/g, (match, dir) => {
      const mapped = api.map[dir];
      return mapped ? `Wind ${mapped}` : match;
    });
    out = out.replace(/([东南西北]{1,2}风)风/g, (match, dir) => {
      const mapped = api.map[dir];
      return mapped ? mapped + ' wind' : match;
    });
    out = out.replace(/([东南西北]{1,2})风(?=\s|$|·)/g, (match, dir) => {
      const mapped = api.map[dir + '风'];
      return mapped ? mapped + ' wind' : match;
    });
    out = out.replace(/风力\s*(\d+)\s*级/g, 'Beaufort $1');
    out = out.replace(/风速\s*(\d+)\s*级/g, 'Beaufort $1');
    out = out.replace(/风向\s*/g, 'Wind ');
    out = out.replace(/风速\s*/g, 'Wind ');
    out = out.replace(/降水概率\s*(\d+)%/g, 'Precipitation $1%');
    out = out.replace(/降水量\s*([\d.]+)/g, 'Precipitation $1');
    out = out.replace(/降水概率/g, 'Precipitation');
    out = out.replace(/降水量/g, 'Precipitation');
    out = out.replace(/湿度\s*(\d+)%/g, 'Humidity $1%');
    out = out.replace(/气压\s*/g, 'Pressure ');
    out = out.replace(/能见度\s*/g, 'Visibility ');
    out = out.replace(/体感\s*/g, 'Feels like ');
    out = out.replace(/彩云实况/g, 'Caiyun live');
    out = out.replace(/实时观测/g, 'Live observation');
    out = out.replace(/实况/g, 'live');
    return out;
  }
  function sceneText(value) {
    const api = window.XenoSceneI18n;
    return api ? api.text(value) : value;
  }
  let LOCATIONS = [];

  const prefersReducedMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  const UNITS = {
    c: { label: '°C', name: '摄氏度', short: '摄氏', spoken: '摄氏度', spokenEn: 'degrees Celsius' },
    f: { label: '°F', name: '华氏度', short: '华氏', spoken: '华氏度', spokenEn: 'degrees Fahrenheit' },
    k: { label: 'K', name: '开尔文', short: '开尔文', spoken: '开尔文', spokenEn: 'kelvin' }
  };

  const DAY_NAMES = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

  const TERRAIN = {
    mountains: {
      back:
        'M0 310 L110 210 L190 260 L300 130 L395 250 L500 180 L610 290 L730 150 L830 250 L950 120 L1060 240 L1180 170 L1310 270 L1440 190 L1440 420 L0 420Z',
      mid:
        'M0 350 L120 280 L240 330 L360 240 L470 320 L590 260 L720 340 L840 250 L980 330 L1100 260 L1230 330 L1340 280 L1440 320 L1440 420 L0 420Z',
      front:
        'M0 390 L100 350 L210 380 L330 320 L450 375 L570 330 L700 385 L820 340 L950 390 L1080 335 L1210 385 L1330 345 L1440 370 L1440 420 L0 420Z'
    },
    dunes: {
      back:
        'M0 305 C160 245 260 335 430 300 S720 235 900 292 S1240 335 1440 268 L1440 420 L0 420Z',
      mid:
        'M0 355 C150 305 280 370 455 335 S760 285 940 345 S1230 365 1440 315 L1440 420 L0 420Z',
      front:
        'M0 393 C190 350 300 400 500 365 S820 335 1010 385 S1270 390 1440 350 L1440 420 L0 420Z'
    },
    ice: {
      back:
        'M0 315 L90 255 L180 300 L285 205 L390 285 L505 230 L620 320 L735 245 L860 300 L985 215 L1100 290 L1230 235 L1340 305 L1440 260 L1440 420 L0 420Z',
      mid:
        'M0 360 L140 310 L250 355 L370 270 L500 345 L630 300 L760 365 L900 310 L1030 360 L1160 300 L1300 350 L1440 320 L1440 420 L0 420Z',
      front:
        'M0 398 L120 370 L255 397 L400 350 L540 393 L700 358 L850 400 L1000 362 L1160 396 L1310 365 L1440 388 L1440 420 L0 420Z'
    },
    sea: {
      back:
        'M0 340 C180 334 300 344 480 338 S780 344 960 338 S1260 344 1440 338 L1440 420 L0 420Z',
      mid:
        'M0 368 C170 360 330 374 520 366 S830 374 1030 366 S1290 374 1440 367 L1440 420 L0 420Z',
      front:
        'M0 396 C220 389 350 400 560 394 S900 402 1100 394 S1350 401 1440 396 L1440 420 L0 420Z'
    }
  };

  const ICONS = window.XENO_ICONS || {};

  const dom = {
    body: document.body,
    orb: $('.orb'),
    root: document.documentElement,
    sceneFlash: $('#scene-flash'),
    sceneGl: $('#scene-gl'),
    canvas: $('#weather-canvas'),
    liveStatus: $('#live-status'),
    livePillText: $('#live-pill-text'),
    sourceBadge: $('#source-badge'),
    sourceBadgeText: $('#source-badge-text'),
    windowControls: $('#window-controls'),
    brand: $('.brand'),
    unitToggle: $('#unit-toggle'),
    unitLabel: $('#unit-label'),
    unitHoverLabel: $('#unit-hover-label'),
    openSettings: $('#open-settings'),
    openDestinations: $('#open-destinations'),
    destinations: $('#destinations-dialog'),
    closeDestinations: $('#close-destinations'),
    destinationsIntro: $('#destinations-intro'),
    destGrid: $('#dest-grid'),
    search: $('#station-search'),
    searchClear: $('#search-clear'),
    searchEmpty: $('#search-empty'),
    openSort: $('#open-sort'),
    stationIndex: $('#station-index'),
    stationTotal: $('#station-total'),
    coords: $('#coords'),
    planetName: $('#planet-name'),
    siteName: $('#site-name'),
    placeEn: $('#place-en'),
    tempBlock: $('#temp-block'),
    tempValue: $('#temp-value'),
    tempExp: $('#temp-exp'),
    tempExpNum: $('#temp-exp-num'),
    tempMark: $('#temp-mark'),
    tempUnit: $('#temp-unit'),
    conditionIcon: $('#condition-icon'),
    conditionLabel: $('#condition-label'),
    conditionDetail: $('#condition-detail'),
    highTemp: $('#high-temp'),
    lowTemp: $('#low-temp'),
    localTime: $('#local-time'),
    pressure: $('#pressure'),
    wind: $('#wind'),
    visibility: $('#visibility'),
    heroFact: $('#hero-fact'),
    factLabel: $('#fact-label'),
    sideFact: $('#side-fact'),
    dots: $('#station-dots'),
    nav: $('.station-nav'),
    prev: $('#prev-station'),
    next: $('#next-station'),
    nextHint: $('#next-hint'),
    forecastKicker: $('#forecast-kicker'),
    panelFoot: $('#panel-foot'),
    panelViews: $('.panel-views'),
    panelBody: $('#panel-body'),
    panelChart: $('#panel-chart'),
    splash: $('#splash'),
    forecastList: $('#forecast-list'),
    sheet: $('#forecast-dialog'),
    closeSheet: $('#close-sheet'),
    openSheet: $('#open-sheet'),
    openSheetCta: $('#open-sheet-cta'),
    sheetPlace: $('#sheet-place'),
    sheetUnit: $('#sheet-unit'),
    sheetAlert: $('#sheet-alert'),
    alertTitle: $('#alert-title'),
    alertDetail: $('#alert-detail'),
    tempChart: $('#temp-chart'),
    sheetRange: $('#sheet-range'),
    forecastListFull: $('#forecast-list-full'),
    sheetFact: $('#sheet-fact'),
    sheetNote: $('#sheet-note'),
    toast: $('#toast'),
    terrainImage: $('#terrain-image'),
    metaTheme: $('meta[name="theme-color"]'),
    sortBar: $('#sort-bar'),
    resetOrder: $('#reset-order'),
    scienceDialog: $('#science-dialog'),
    closeScience: $('#close-science'),
    sciencePrev: $('#science-prev'),
    scienceNext: $('#science-next'),
    scienceTitle: $('#science-title'),
    scienceTagline: $('#science-tagline'),
    scienceBody: $('#science-body'),
    openScience: $('#open-science')
  };

  const state = {
    index: 0,
    unit: 'c',
    query: '',
    panelView: 'list',
    panelTimer: null,
    listHeight: 0,
    sortMode: false,
    forecast: [],
    displayedTemp: null,
    tempRaf: null,
    toastTimer: null,
    swapTimer: null,
    sky: null,
    real: null,
    realError: null,
    realFetching: false,
    realStatus: 'idle',
    pendingScience: false
  };

  function localizeLocation(location) {
    const api = window.XenoSceneI18n;
    if (!api || !api.isEnglish()) return location;
    const translated = Object.assign({}, location);
    for (const key of ['planet', 'site', 'coords', 'daylight', 'fact', 'summary']) {
      translated[key] = api.text(location[key]);
    }
    if (location.condition) {
      translated.condition = Object.assign({}, location.condition, {
        label: api.text(location.condition.label),
        detail: api.text(location.condition.detail)
      });
    }
    translated.pool = (location.pool || []).map((item) =>
      Object.assign({}, item, { label: api.text(item.label) })
    );
    translated.atmosphere = (location.atmosphere || []).map((item) =>
      Object.assign({}, item, { label: api.text(item.label) })
    );
    if (location.alert) {
      translated.alert = Object.assign({}, location.alert, {
        title: api.text(location.alert.title),
        detail: api.text(location.alert.detail)
      });
    }
    return translated;
  }

  function rebuildLocations() {
    const currentId = LOCATIONS[state.index] ? LOCATIONS[state.index].id : null;
    LOCATIONS = window.XenoStore.buildLocations(BUILTIN).map(localizeLocation);
    LOCATIONS.forEach((location, index) => {
      location.index = pad2(index + 1);
    });
    if (currentId) {
      const found = LOCATIONS.findIndex((location) => location.id === currentId);
      state.index = found >= 0 ? found : 0;
    } else {
      state.index = Math.min(state.index, Math.max(0, LOCATIONS.length - 1));
    }
  }

  function currentLocation() {
    return LOCATIONS[state.index] || LOCATIONS[0];
  }

  function icon(name, className) {
    const raw = typeof name === 'string' ? name.trim() : '';
    const cls = 'wi' + (className ? ' ' + className : '');
    if (raw.indexOf('data:image/') === 0) {
      return `<img class="${cls} wi--custom" src="${raw.replace(/"/g, '&quot;')}" alt="" aria-hidden="true">`;
    }
    if (ICONS[raw]) {
      return `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true">${ICONS[raw]}</svg>`;
    }
    // A non-ASCII glyph (emoji) works as a custom weather icon. Anything else
    // unknown falls back to the cloud so a bad value can never blank the card.
    if (raw && /[^\x00-\x7F]/.test(raw) && raw.length <= 16) {
      const safe = raw.replace(/[&<>]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[ch]);
      return `<span class="${cls} wi--emoji" aria-hidden="true">${safe}</span>`;
    }
    return `<svg class="${cls}" viewBox="0 0 32 32" aria-hidden="true">${ICONS.clouds}</svg>`;
  }

  // The station editor draws the same weather glyphs as the hero.
  window.XenoIcons = { icon };

  // Approximate CPK colours of the elements each gas is made of, so a dossier
  // reads like a chemistry chart instead of one flat accent colour.
  const ATMO_COLORS = {
    氢气: '#e8eef5',
    氦气: '#c9f0ff',
    氧气: '#ff5b4a',
    氮气: '#4f7dff',
    二氧化碳: '#8d8f96',
    一氧化碳: '#9aa0a8',
    甲烷: '#6f7681',
    氨气: '#5f8dff',
    水蒸气: '#ff6f5e',
    二氧化硫: '#e3c400',
    硫化氢: '#ffe066',
    氩气: '#7fd4ff',
    氖气: '#ff8a5c',
    氮霜: '#8fb6ff',
    二氧化碳霜: '#a8aab0',
    二氧化硫霜: '#efe08a',
    硫磺雾: '#e8d24a',
    钠: '#ffb347',
    钾: '#c58cff',
    铁: '#ff9d5c',
    硅: '#d8c3a5',
    硅酸盐: '#d8c3a5',
    镁: '#a8d8a0',
    钙: '#9be3c8',
    碳氢霾: '#b08a5a'
  };

  function atmoColor(label) {
    const key = String(label || '').trim();
    if (ATMO_COLORS[key]) return ATMO_COLORS[key];
    const hit = Object.keys(ATMO_COLORS).find(
      (name) => key.includes(name) || name.includes(key)
    );
    return hit ? ATMO_COLORS[hit] : '';
  }

  function convertTemp(celsius) {
    const value = Number(celsius);
    if (!Number.isFinite(value)) return NaN;
    if (state.unit === 'f') return Math.round((value * 9) / 5 + 32);
    if (state.unit === 'k') return Math.round(value + 273.15);
    return Math.round(value);
  }

  // Above this the digits no longer fit the hero, so the value switches to
  // scientific notation: 1 200 000 becomes 1.2 x 10^6.
  const TEMP_SCI_THRESHOLD = 10000;
  // Hero values keep two decimals; the narrow rows fall back to one.
  const TEMP_SCI_DIGITS = 2;
  const TEMP_SCI_DIGITS_TIGHT = 1;

  const SUPERSCRIPT = {
    '-': '\u207B',
    '0': '\u2070',
    '1': '\u00B9',
    '2': '\u00B2',
    '3': '\u00B3',
    '4': '\u2074',
    '5': '\u2075',
    '6': '\u2076',
    '7': '\u2077',
    '8': '\u2078',
    '9': '\u2079'
  };

  function superscript(text) {
    return String(text)
      .split('')
      .map((char) => SUPERSCRIPT[char] || char)
      .join('');
  }

  // Splits a value into the mantissa painted big and the optional decimal
  // exponent. Values below the threshold stay whole numbers.
  function tempParts(value, digits) {
    const precision = digits === undefined ? TEMP_SCI_DIGITS : digits;
    if (!Number.isFinite(value)) return { text: '\u2014', exponent: null };
    if (Math.abs(value) < TEMP_SCI_THRESHOLD) {
      return { text: String(Math.round(value)), exponent: null };
    }
    let exponent = Math.floor(Math.log10(Math.abs(value)));
    let mantissa = value / Math.pow(10, exponent);
    let text = mantissa.toFixed(precision);
    // 9.99 rounds to 10.00: promote to the next power instead of printing 10.
    if (Math.abs(Number(text)) >= 10) {
      exponent += 1;
      mantissa = value / Math.pow(10, exponent);
      text = mantissa.toFixed(precision);
    }
    return { text, exponent: String(exponent) };
  }

  // Axis ticks want something narrow: 1.2e6 reads fine at 11px and keeps the
  // chart gutter close to its original width.
  function axisTempLabel(value) {
    if (!Number.isFinite(value) || Math.abs(value) < TEMP_SCI_THRESHOLD) {
      return formatTemp(value, false);
    }
    const parts = tempParts(value, TEMP_SCI_DIGITS_TIGHT);
    return `${parts.text}e${parts.exponent}`;
  }
  function formatTemp(celsius, withSuffix) {
    const value = convertTemp(celsius);
    if (!Number.isFinite(value)) return '\u2014';
    const parts = tempParts(value, TEMP_SCI_DIGITS_TIGHT);
    const body = parts.exponent
      ? `${parts.text}\u00D710${superscript(parts.exponent)}`
      : parts.text;
    if (withSuffix === false) return body;
    return state.unit === 'k' ? `${body}K` : `${body}\u00B0`;
  }

  // Paints the hero value: big mantissa, small x10^n, and the wide flag that
  // trims the type when the number still runs long.
  function paintTempValue(value, digits) {
    const parts = tempParts(value, digits);
    if (!dom.tempValue) return;
    dom.tempValue.textContent = parts.text;
    if (dom.tempExp) {
      // Chromium ships `[hidden] { display: none !important }`, so the class
      // alone cannot reveal it; clear the attribute as well.
      dom.tempExp.hidden = !parts.exponent;
      dom.tempExp.classList.toggle('is-on', Boolean(parts.exponent));
      if (dom.tempExpNum && parts.exponent) {
        dom.tempExpNum.textContent = parts.exponent;
      }
    }
    dom.tempBlock.dataset.wide =
      parts.text.replace('-', '').length > 3 ? 'true' : 'false';
  }

  // Tries two decimals first; if the block would cross the hero edge it
  // drops to one. Only scientific values need this decision.
  function chooseTempDigits(value) {
    if (!Number.isFinite(value) || Math.abs(value) < TEMP_SCI_THRESHOLD) {
      return TEMP_SCI_DIGITS;
    }
    paintTempValue(value, TEMP_SCI_DIGITS);
    const hero = dom.tempBlock && dom.tempBlock.closest('.hero');
    if (!hero) return TEMP_SCI_DIGITS;
    const blockRight = dom.tempBlock.getBoundingClientRect().right;
    const heroRight = hero.getBoundingClientRect().right;
    return blockRight > heroRight - 4 ? TEMP_SCI_DIGITS_TIGHT : TEMP_SCI_DIGITS;
  }

  function animateTemperature(from, to, duration, digits) {
    if (state.tempRaf) {
      cancelAnimationFrame(state.tempRaf);
      state.tempRaf = null;
    }
    if (!duration || from === to || prefersReducedMotion) {
      paintTempValue(to, digits);
      return;
    }
    const start = performance.now();
    const change = to - from;
    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      paintTempValue(progress >= 1 ? to : from + change * eased, digits);
      if (progress < 1) {
        state.tempRaf = requestAnimationFrame(tick);
      } else {
        state.tempRaf = null;
      }
    };
    state.tempRaf = requestAnimationFrame(tick);
  }

  function spokenTemp(celsius) {
    const value = convertTemp(celsius);
    const english =
      window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en';
    if (!Number.isFinite(value)) return english ? 'unknown temperature' : '未知温度';
    const unit = UNITS[state.unit];
    return `${value} ${english ? unit.spokenEn : unit.spoken}`;
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function dateKey(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function shortDate(date) {
    return `${date.getMonth() + 1}/${date.getDate()}`;
  }

  function addDays(date, amount) {
    const copy = new Date(date);
    copy.setDate(copy.getDate() + amount);
    return copy;
  }

  function hashString(value) {
    let hash = 2166136261;
    for (let i = 0; i < value.length; i += 1) {
      hash ^= value.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
  }

  function mulberry32(seed) {
    let value = seed;
    return function random() {
      value += 0x6d2b79f5;
      let t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function buildForecast(location) {
    const today = new Date();
    today.setHours(12, 0, 0, 0);
    const random = mulberry32(
      hashString(`${location.id}:${dateKey(today)}:xeno7`)
    );
    const spread =
      location.effect === 'dust'
        ? 10
        : location.effect === 'acid'
          ? 3.5
          : location.effect === 'storm'
            ? 5
            : 6;
    const days = [];
    let high = location.high;
    let low = location.low;

    for (let i = 0; i < 15; i += 1) {
      if (i > 0) {
        high = Math.round(
          high + (random() - 0.5) * spread + (location.high - high) * 0.24
        );
        low = Math.round(
          low + (random() - 0.5) * spread + (location.low - low) * 0.24
        );
        if (high < low + 6) high = low + 6;
      }

      const condition =
        i === 0
          ? location.condition
          : location.pool[Math.floor(random() * location.pool.length)];

      days.push({
        date: addDays(today, i),
        high,
        low,
        condition
      });
    }

    return days;
  }

  function safeDate(value) {
    let date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
    if (!date || Number.isNaN(date.getTime())) date = new Date();
    date.setHours(12, 0, 0, 0);
    return date;
  }

  function buildRealForecast(payload) {
    const list = Array.isArray(payload.daily) ? payload.daily : [];
    const fallbackTemp = Number.isFinite(Number(payload.temp))
      ? Number(payload.temp)
      : 15;
    return list.map((day) => {
      const high = Number.isFinite(Number(day.high))
        ? Number(day.high)
        : fallbackTemp;
      const low = Number.isFinite(Number(day.low))
        ? Number(day.low)
        : fallbackTemp;
      const condition =
        day.condition && day.condition.label
          ? { label: realtimeText(day.condition.label), icon: day.condition.icon }
          : { label: sceneText('多云'), icon: 'clouds' };
      return {
        date: safeDate(day.date),
        high,
        low,
        condition
      };
    });
  }

  const DAY_KEYS = ['day.sun', 'day.mon', 'day.tue', 'day.wed', 'day.thu', 'day.fri', 'day.sat'];

  function translateKey(key, fallback) {
    const value = window.XenoI18n ? window.XenoI18n.t(key) : '';
    return value || fallback;
  }

  function dayLabel(date, index) {
    if (index === 0) return translateKey('day.today', '');
    if (index === 1) return translateKey('day.tomorrow', '');
    if (index < 7) {
      return translateKey(DAY_KEYS[date.getDay()], DAY_NAMES[date.getDay()]);
    }
    return shortDate(date);
  }

  function subLabel(date, index) {
    if (index < 7) return shortDate(date);
    return translateKey(DAY_KEYS[date.getDay()], DAY_NAMES[date.getDay()]);
  }

  function applyTheme(location) {
    const theme = location.theme;
    const vars = {
      top: '--sky-top',
      mid: '--sky-mid',
      low: '--sky-low',
      horizon: '--sky-horizon',
      glow: '--glow',
      cloudHi: '--cloud-hi',
      cloudLo: '--cloud-lo',
      ridgeBack: '--ridge-back',
      ridgeMid: '--ridge-mid',
      ridgeFront: '--ridge-front',
      band1: '--band1',
      band2: '--band2',
      sunCore: '--sun-core',
      sunGlow: '--sun-glow',
      sunSize: '--sun-size',
      sunOpacity: '--sun-opacity',
      sunX: '--sun-x',
      sunY: '--sun-y',
      orbOpacity: '--orb-opacity',
      orbSize: '--orb-size',
      orbA: '--orb-a',
      orbB: '--orb-b',
      orbC: '--orb-c',
      accent: '--accent',
      accent2: '--accent-2',
      panel: '--panel'
    };

    Object.keys(vars).forEach((key) => {
      if (theme[key] !== undefined) {
        dom.root.style.setProperty(vars[key], theme[key]);
      }
    });

    if (dom.metaTheme) {
      dom.metaTheme.setAttribute('content', theme.mid);
    }
  }

  function ridgeLayer(seed, count, baseY, amplitude, minY) {
    const random = mulberry32(seed);
    const points = [];
    for (let i = 0; i < count; i += 1) {
      const t = i / (count - 1);
      const x = t * 1440 + (random() - 0.5) * 18;
      const profile =
        Math.sin(t * Math.PI * 2.2 + seed * 0.011) * 0.3 +
        Math.sin(t * Math.PI * 5.1 + seed * 0.017) * 0.16;
      const peak =
        Math.pow(
          Math.max(0, Math.sin(t * Math.PI * 1.75 + seed * 0.013)),
          6
        ) * 1.1;
      const noise = (random() - 0.5) * 0.45;
      const y = Math.max(
        minY,
        Math.min(baseY + 6, baseY - amplitude * (0.14 + profile + peak + noise))
      );
      points.push([x, y]);
    }
    points.unshift([0, baseY]);
    points.push([1440, baseY]);
    return `M${points
      .map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`)
      .join(' L')} L1440 420 L0 420Z`;
  }

  function generatedTerrain(location) {
    const seed = hashString(`${location.id}:${location.terrain}:ridge`);
    if (location.terrain === 'dunes' || location.terrain === 'sea') {
      return TERRAIN[location.terrain];
    }
    if (location.terrain === 'ice') {
      return {
        back: ridgeLayer(seed + 3, 28, 330, 168, 118),
        mid: ridgeLayer(seed + 7, 36, 374, 132, 218),
        front: ridgeLayer(seed + 11, 44, 411, 88, 310)
      };
    }
    return {
      back: ridgeLayer(seed + 2, 30, 331, 150, 124),
      mid: ridgeLayer(seed + 5, 38, 376, 118, 222),
      front: ridgeLayer(seed + 9, 46, 412, 78, 318)
    };
  }

  const TERRAIN_IMAGES = {};

  function terrainImage(location) {
    if (TERRAIN_IMAGES[location.id]) return TERRAIN_IMAGES[location.id];
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 316;
    const ctx = canvas.getContext('2d');
    const terrain = generatedTerrain(location);
    const theme = location.theme || {};
    const layers = [
      { d: terrain.back, color: theme.ridgeBack || '#2b2118', alpha: 0.58 },
      { d: terrain.mid, color: theme.ridgeMid || '#1b1410', alpha: 0.82 },
      { d: terrain.front, color: theme.ridgeFront || '#0f0b09', alpha: 1 }
    ];
    ctx.setTransform(canvas.width / 1440, 0, 0, canvas.height / 420, 0, 0);
    layers.forEach((layer) => {
      if (!layer.d) return;
      ctx.globalAlpha = layer.alpha;
      ctx.fillStyle = layer.color;
      ctx.fill(new Path2D(layer.d));
    });
    const url = canvas.toDataURL('image/png');
    TERRAIN_IMAGES[location.id] = url;
    return url;
  }

  function applyTerrain(location) {
    if (!dom.terrainImage) return;
    dom.terrainImage.style.backgroundImage = `url("${terrainImage(location)}")`;
  }

  /* ---------------------------------------------------------
     Real weather (Earth)
     --------------------------------------------------------- */

  function realSettings() {
    return window.XenoStore.getSettings();
  }

  function realReady() {
    const settings = realSettings();
    return Boolean(
      settings.realWeather &&
        settings.location &&
        state.real &&
        !state.realError
    );
  }

  function providerInfo() {
    const settings = realSettings();
    const providers = window.XenoWeatherApi
      ? window.XenoWeatherApi.PROVIDERS
      : {};
    const found = providers[settings.provider] || providers['open-meteo'];
    if (!found) return { name: 'Open-Meteo' };
    return Object.assign({}, found, { name: realtimeText(found.name) });
  }

  const SITE_SUFFIX_MAP = {
    上海: '前哨',
    北京: '核心',
    广州: '节点',
    拉萨: '高塔',
    深圳: '枢纽',
    成都: '阵列',
    重庆: '节点',
    杭州: '中继站',
    武汉: '扇区',
    西安: '信号塔',
    南京: '监测中心',
    天津: '中继站',
    苏州: '节点',
    香港: '前哨',
    台北: '节点',
    澳门: '前哨'
  };

  const SITE_SUFFIX_POOL = [
    '前哨',
    '节点',
    '核心',
    '阵列',
    '扇区',
    '信号塔',
    '中继站',
    '数据锚点',
    '预警站',
    '高塔',
    '枢纽',
    '主控区'
  ];

  const SITE_SUFFIX_EN = {
    前哨: 'OUTPOST',
    节点: 'NODE',
    核心: 'CORE',
    阵列: 'ARRAY',
    扇区: 'SECTOR',
    信号塔: 'SIGNAL TOWER',
    中继站: 'RELAY',
    数据锚点: 'DATA ANCHOR',
    预警站: 'WATCH POST',
    高塔: 'TOWER',
    枢纽: 'HUB',
    主控区: 'CONTROL ZONE',
    监测中心: 'MONITORING CENTRE'
  };

  // Saved places keep both the Chinese and English names; prefer the English
  // one so a city picked in English never falls back to pinyin or Chinese.
  function placeEnName(place) {
    if (!place) return '';
    if (place.nameEn) return place.nameEn;
    if (place.pinyin) {
      return String(place.pinyin)
        .split(/[\s-]+/)
        .filter(Boolean)
        .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
        .join(' ');
    }
    return place.name || '';
  }

  // "临高" + "高塔" reads as "LINGAO TOWER" in English mode.
  function sciFiSiteNameEn(place) {
    if (!place) return null;
    if (place.name === '我的位置') return 'LOCAL OUTPOST';
    const suffix =
      SITE_SUFFIX_MAP[place.name] ||
      SITE_SUFFIX_POOL[hashString(place.name) % SITE_SUFFIX_POOL.length];
    const label = String(placeEnName(place)).toUpperCase();
    return `${label} ${SITE_SUFFIX_EN[suffix] || 'OUTPOST'}`;
  }

  function sciFiSiteName(place) {
    if (!place) return null;
    if (place.name === '我的位置') return '本地前哨';
    const suffix =
      SITE_SUFFIX_MAP[place.name] ||
      SITE_SUFFIX_POOL[hashString(place.name) % SITE_SUFFIX_POOL.length];
    return `${place.name}${suffix}`;
  }

  const STATUS_LABEL = {
    idle: ['离线', 'Offline'],
    loading: ['同步中', 'Syncing'],
    online: ['在线', 'Online'],
    offline: ['离线', 'Offline']
  };

  function renderSourceBadge(location) {
    if (!dom.sourceBadge) return;
    const settings = realSettings();
    const enabled = Boolean(
      location &&
        location.id === 'earth' &&
        settings.realWeather &&
        settings.location
    );
    dom.sourceBadge.hidden = !enabled;
    if (!enabled) return;
    let status = state.realStatus;
    if (status === 'idle') status = state.real ? 'online' : 'offline';
    if (dom.sourceBadgeText) {
      const statusEntry = STATUS_LABEL[status] || ['离线', 'Offline'];
      const statusText =
        window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en'
          ? statusEntry[1]
          : statusEntry[0];
      const provider = providerInfo();
      const providerName =
        window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en'
          ? provider.nameEn || provider.name
          : provider.name;
      dom.sourceBadgeText.textContent = `${statusText} · ${providerName}`;
    }
    dom.sourceBadge.dataset.status = status;
  }

  const EARTH_DAY_PALETTE = {
    top: '#0d2038',
    mid: '#2f6f9f',
    low: '#a9d8ea',
    horizon: '#123b2c',
    accent: '#8fd8f5',
    accent2: '#4fb0d8',
    sunSize: '16vmax',
    sunOpacity: 0.45,
    sunX: '77%',
    sunY: '17%',
    ridgeBack: '#1d4a34',
    ridgeMid: '#123024',
    ridgeFront: '#081a13',
    cloudHi: 'rgba(236, 248, 255, 0.56)'
  };

  const EARTH_NIGHT_PALETTE = {
    top: '#04070f',
    mid: '#0b1b30',
    low: '#24455e',
    horizon: '#050b10',
    accent: '#9ccbe4',
    accent2: '#5a8fae',
    sunSize: '4.5vmax',
    sunOpacity: 0.55,
    sunX: '82%',
    sunY: '14%',
    ridgeBack: '#132a20',
    ridgeMid: '#0a1812',
    ridgeFront: '#040a08',
    cloudHi: 'rgba(176, 209, 232, 0.34)',
    cloudLo: 'rgba(9, 22, 34, 0.5)'
  };

  function earthTheme(isDay) {
    return window.XenoTheme.buildTheme(
      isDay ? EARTH_DAY_PALETTE : EARTH_NIGHT_PALETTE
    );
  }

  const EARTH_RIDGE_DAY = {
    ridgeBack: '#1d4a34',
    ridgeMid: '#123024',
    ridgeFront: '#081a13'
  };
  const EARTH_RIDGE_NIGHT = {
    ridgeBack: '#132a20',
    ridgeMid: '#0a1812',
    ridgeFront: '#040a08'
  };

  const EARTH_SCENES = {
    clear: {
      day: {
        top: '#08243f',
        mid: '#2f86c4',
        low: '#c8ebf8',
        horizon: '#17452f',
        accent: '#9fe4ff',
        accent2: '#5db8e0',
        sunSize: '24vmax',
        sunOpacity: 0.66,
        cloudHi: 'rgba(246, 252, 255, 0.52)',
        cloudLo: 'rgba(72, 120, 150, 0.2)'
      },
      night: {
        top: '#02040a',
        mid: '#081326',
        low: '#1d3854',
        horizon: '#04090c',
        accent: '#a8c8e8',
        accent2: '#6690b8',
        sunSize: '3.6vmax',
        sunOpacity: 0.5,
        stars: 0.95
      }
    },
    partly: {
      day: {
        top: '#0c2236',
        mid: '#4a7fa8',
        low: '#c8dce8',
        horizon: '#173b2c',
        accent: '#a8d8ea',
        accent2: '#6aaac6',
        sunSize: '14vmax',
        sunOpacity: 0.4
      },
      night: {
        top: '#030711',
        mid: '#0c1c30',
        low: '#26445c',
        horizon: '#050b0e',
        accent: '#9cbcda',
        accent2: '#5d84a4',
        sunSize: '3vmax',
        sunOpacity: 0.4,
        stars: 0.7
      }
    },
    cloudy: {
      day: {
        top: '#15212c',
        mid: '#56718a',
        low: '#b4c6d3',
        horizon: '#1b2a2f',
        accent: '#b9d0dc',
        accent2: '#8aa6b6',
        sunSize: '9vmax',
        sunOpacity: 0.2
      },
      night: {
        top: '#080d14',
        mid: '#1b2a38',
        low: '#3d5262',
        horizon: '#080e11',
        accent: '#93a9b8',
        accent2: '#66808f',
        sunSize: '2vmax',
        sunOpacity: 0.28,
        stars: 0.28
      }
    },
    overcast: {
      day: {
        top: '#1b2228',
        mid: '#4c5a66',
        low: '#9aa8b2',
        horizon: '#1a2226',
        accent: '#b6c4cc',
        accent2: '#8c9aa2',
        sunSize: '6vmax',
        sunOpacity: 0.1
      },
      night: {
        top: '#0a0f13',
        mid: '#1a242c',
        low: '#36434c',
        horizon: '#0a1013',
        accent: '#8d9aa2',
        accent2: '#64737c',
        sunSize: '2vmax',
        sunOpacity: 0.2,
        stars: 0.12
      }
    },
    rain: {
      day: {
        top: '#101b26',
        mid: '#314b5f',
        low: '#7d99aa',
        horizon: '#14232a',
        accent: '#8fb7c9',
        accent2: '#5d8798',
        sunSize: '4vmax',
        sunOpacity: 0.08,
        cloudHi: 'rgba(210, 228, 238, 0.4)',
        cloudLo: 'rgba(18, 36, 48, 0.55)'
      },
      night: {
        top: '#050a10',
        mid: '#131f2a',
        low: '#2b3d4a',
        horizon: '#050b0e',
        accent: '#7d9cae',
        accent2: '#527486',
        sunSize: '2vmax',
        sunOpacity: 0.16,
        stars: 0.08
      }
    },
    storm: {
      day: {
        top: '#0a0d18',
        mid: '#262c44',
        low: '#5e6a88',
        horizon: '#121622',
        accent: '#a2a9d8',
        accent2: '#6a7099',
        sunSize: '3vmax',
        sunOpacity: 0.05,
        cloudHi: 'rgba(196, 202, 230, 0.34)',
        cloudLo: 'rgba(12, 14, 26, 0.62)'
      },
      night: {
        top: '#04050c',
        mid: '#12151f',
        low: '#2a3043',
        horizon: '#05070c',
        accent: '#8f96c4',
        accent2: '#5b6188',
        sunSize: '1.6vmax',
        sunOpacity: 0.1,
        stars: 0.18
      }
    },
    snow: {
      day: {
        top: '#16222e',
        mid: '#5b7186',
        low: '#dbe8f2',
        horizon: '#26343a',
        accent: '#dceeff',
        accent2: '#a8c4d6',
        sunSize: '6vmax',
        sunOpacity: 0.18,
        cloudHi: 'rgba(244, 250, 255, 0.62)',
        cloudLo: 'rgba(120, 140, 156, 0.34)'
      },
      night: {
        top: '#070d14',
        mid: '#1b2833',
        low: '#4a5c6a',
        horizon: '#0a1114',
        accent: '#c3d8e6',
        accent2: '#8ba4b4',
        sunSize: '2vmax',
        sunOpacity: 0.24,
        stars: 0.36
      }
    },
    fog: {
      day: {
        top: '#28313a',
        mid: '#6d7c86',
        low: '#c9d4da',
        horizon: '#2b3439',
        accent: '#d5e0e6',
        accent2: '#a6b4bc',
        sunSize: '8vmax',
        sunOpacity: 0.12
      },
      night: {
        top: '#0c1116',
        mid: '#232d34',
        low: '#4a565e',
        horizon: '#0c1114',
        accent: '#aab8c0',
        accent2: '#7d8b93',
        sunSize: '2vmax',
        sunOpacity: 0.18,
        stars: 0.15
      }
    },
    haze: {
      day: {
        top: '#2b2617',
        mid: '#6f6448',
        low: '#cdbd8f',
        horizon: '#2a2416',
        accent: '#e6d29a',
        accent2: '#b9a271',
        sunSize: '10vmax',
        sunOpacity: 0.26
      },
      night: {
        top: '#120f08',
        mid: '#2e2818',
        low: '#5c5133',
        horizon: '#12100a',
        accent: '#c2ac78',
        accent2: '#94815a',
        sunSize: '2.4vmax',
        sunOpacity: 0.3,
        stars: 0.1
      }
    },
    wind: {
      day: {
        top: '#142a2e',
        mid: '#3f6f74',
        low: '#b6d8d8',
        horizon: '#16302c',
        accent: '#a9dedd',
        accent2: '#76b0ae',
        sunSize: '12vmax',
        sunOpacity: 0.32
      },
      night: {
        top: '#060f11',
        mid: '#152a2d',
        low: '#2f4a4d',
        horizon: '#060f10',
        accent: '#8fbdbc',
        accent2: '#659090',
        sunSize: '2vmax',
        sunOpacity: 0.26,
        stars: 0.22
      }
    }
  };

  // Earth's fictional weather pool carries icons, not categories: map them onto
  // the scene palettes so each default condition gets its own sky (and its own
  // night variant) instead of every station looking like "cloudy".
  const EARTH_ICON_SCENE = {
    clear: 'clear',
    sun: 'clear',
    heat: 'clear',
    frost: 'clear',
    clouds: 'cloudy',
    cloud: 'cloudy',
    drizzle: 'rain',
    rain: 'rain',
    shower: 'rain',
    storm: 'storm',
    thunder: 'storm',
    hail: 'storm',
    tornado: 'storm',
    snow: 'snow',
    blizzard: 'snow',
    sleet: 'snow',
    fog: 'fog',
    mist: 'fog',
    haze: 'haze',
    ash: 'haze',
    smoke: 'haze',
    dust: 'haze',
    wind: 'wind'
  };

  function earthSceneCategory(location) {
    const icon = String(
      (location &&
        location.condition &&
        (location.condition.icon || location.condition.label)) ||
        ''
    ).toLowerCase();
    const label = String(
      (location && location.condition && location.condition.label) || ''
    );
    if (icon === 'clouds' || icon === 'cloud') {
      if (/局部|partly/i.test(label)) return 'partly';
      if (/阴|overcast/i.test(label)) return 'overcast';
      return 'cloudy';
    }
    return EARTH_ICON_SCENE[icon] || 'cloudy';
  }

  function weatherTheme(category, isDay) {
    const scene = EARTH_SCENES[category] || EARTH_SCENES.cloudy;
    const palette = scene[isDay ? 'day' : 'night'];
    return window.XenoTheme.buildTheme(
      Object.assign(
        {},
        isDay ? EARTH_RIDGE_DAY : EARTH_RIDGE_NIGHT,
        palette
      )
    );
  }

  function realEffect(payload) {
    if (window.XenoWeatherApi && window.XenoWeatherApi.effectForCode) {
      return window.XenoWeatherApi.effectForCode(payload.code);
    }
    return 'clouds';
  }

  function mergeReal(location, payload) {
    const settings = realSettings();
    const place = settings.location;
    const isDay = payload.isDay !== false;
    const siteName = sciFiSiteName(place);
    const category = payload.category || 'cloudy';
    return Object.assign({}, location, {
      real: true,
      effect: payload.effect || realEffect(payload),
      site: siteName
        ? window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
          ? sciFiSiteNameEn(place)
          : siteName
        : location.site,
      siteEn: siteName
        ? window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
          ? sciFiSiteNameEn(place)
          : `${placeEnName(place)} OUTPOST`
        : location.siteEn,
      theme: weatherTheme(category, isDay),
      weatherCategory: category,
      stars: isDay ? 0.04 : 0.92,
      temp: payload.temp,
      high: payload.high,
      low: payload.low,
      condition: {
        label: realtimeText(payload.described.label),
        icon: payload.described.icon,
        detail: realtimeText(payload.detail)
      },
      pressure: Number.isFinite(payload.pressure)
        ? `${Math.round(payload.pressure)} hPa`
        : '—',
      wind: Number.isFinite(payload.wind) ? `${payload.wind.toFixed(1)} km/h` : '—',
      visibility:
        Number.isFinite(payload.visibility) && payload.visibility !== null
          ? `${payload.visibility.toFixed(1)} km`
          : '—',
      localTime: payload.localTime || location.localTime,
      coords: place
        ? `${Math.abs(place.lat).toFixed(1)}°${place.lat >= 0 ? 'N' : 'S'} · ${Math.abs(
            place.lon
          ).toFixed(1)}°${place.lon >= 0 ? 'E' : 'W'}`
        : location.coords,
      placeName: place ? placeEnName(place) : null,
      summary:
        window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
          ? `Live observation: ${realtimeText(payload.described.label)}, ${realtimeText(
              payload.detail
            )}.`
          : `真实观测：${payload.described.label}，${payload.detail}。`,
      alert: {
        title: window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
          ? `${place ? placeEnName(place) : 'Earth'} · ${realtimeText(
              payload.described.label
            )}`
          : `${place ? place.name : '地球'} · ${payload.described.label}`,
        detail:
          window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
            ? `${sceneText(payload.providerName || providerInfo().name)} live · ${realtimeText(
                payload.detail
              )}`
            : `${payload.providerName || providerInfo().name} 实况 · ${
                payload.detail
              }`
      }
    });
  }

  function applyPlace(location) {
    if (!location || location.id !== 'earth') return location;
    const settings = realSettings();
    const place = settings.location;
    if (!place) return location;
    const english = Boolean(
      window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
    );
    const site = english ? sciFiSiteNameEn(place) : sciFiSiteName(place);
    return Object.assign({}, location, {
      site,
      siteEn: english ? sciFiSiteNameEn(place) : `${place.name} OUTPOST`,
      coords: `${Math.abs(place.lat).toFixed(1)}°${
        place.lat >= 0 ? 'N' : 'S'
      } · ${Math.abs(place.lon).toFixed(1)}°${place.lon >= 0 ? 'E' : 'W'}`,
      placeName: place.name
    });
  }

  // Day and night follow the saved region's own clock, not the device clock:
  // picking a city on the other side of the planet must flip the scene.
  function activeTimeZone() {
    const place = realSettings().location;
    if (place && place.timezone && place.timezone !== 'auto') return place.timezone;
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
    } catch (error) {
      return 'UTC';
    }
  }

  function localHourIn(timeZone) {
    try {
      const formatted = new Intl.DateTimeFormat('en-GB', {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).format(new Date());
      const hour = Number(String(formatted).slice(0, 2));
      return Number.isFinite(hour) ? hour % 24 : new Date().getHours();
    } catch (error) {
      return new Date().getHours();
    }
  }

  // Built-in cities carry no time zone, but they do carry a longitude, and
  // one hour per 15° is close enough to flip the scene at the right time.
  function localHour() {
    const place = realSettings().location;
    if (!place) return new Date().getHours();
    if (place.timezone && place.timezone !== 'auto') {
      return localHourIn(place.timezone);
    }
    if (typeof place.lon === 'number' && Number.isFinite(place.lon)) {
      const now = new Date();
      const utc = now.getUTCHours() + now.getUTCMinutes() / 60;
      const offset = Math.round(place.lon / 15);
      return (utc + offset + 24) % 24;
    }
    return new Date().getHours();
  }

  function localIsDay() {
    const hour = localHour();
    return hour >= 6 && hour < 19;
  }

  // "Local time" must be the saved region's wall clock: a city on the other
  // side of the planet cannot show the phone's hour.
  function regionClockText() {
    const place = realSettings().location;
    const now = new Date();
    if (place && place.timezone && place.timezone !== 'auto') {
      try {
        return new Intl.DateTimeFormat('en-GB', {
          timeZone: place.timezone,
          hour: '2-digit',
          minute: '2-digit',
          hour12: false
        }).format(now);
      } catch (error) {
        /* fall through to the longitude estimate */
      }
    }
    if (place && typeof place.lon === 'number' && Number.isFinite(place.lon)) {
      const utcMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
      const offsetMinutes = Math.round(place.lon / 15) * 60;
      const local = ((utcMinutes + offsetMinutes) % 1440 + 1440) % 1440;
      return `${pad2(Math.floor(local / 60))}:${pad2(local % 60)}`;
    }
    return `${pad2(now.getHours())}:${pad2(now.getMinutes())}`;
  }

  function displayLocation(location) {
    if (!location) return location;
    const placed = applyPlace(location);
    if (placed.id !== 'earth') return placed;
    if (!realReady() || !state.real) {
      // Without live weather the Earth scene still has to know the local hour.
      const category = placed.weatherCategory || earthSceneCategory(placed);
      const isDay = localIsDay();
      return Object.assign({}, placed, {
        isDay,
        weatherCategory: category,
        theme: weatherTheme(category, isDay)
      });
    }
    return mergeReal(placed, state.real);
  }

  function refreshBadgeIfEarth() {
    const location = currentLocation();
    if (location && location.id === 'earth') {
      renderSourceBadge(displayLocation(location));
    }
  }

  async function loadRealWeather(force) {
    const settings = realSettings();
    if (!settings.realWeather || !settings.location) {
      state.real = null;
      state.realError = null;
      state.realStatus = 'idle';
      refreshBadgeIfEarth();
      return false;
    }
    const fresh =
      state.real && Date.now() - state.real.updatedAt < 10 * 60 * 1000;
    if (!force && fresh) {
      state.realStatus = 'online';
      refreshBadgeIfEarth();
      return true;
    }
    if (state.realFetching) return null;

    const provider = settings.provider || 'open-meteo';
    const credentials = (settings.credentials || {})[provider] || {};
    state.realFetching = true;
    state.realStatus = 'loading';
    refreshBadgeIfEarth();

    try {
      const payload = await window.XenoWeatherApi.fetchWeather(
        settings.location.lat,
        settings.location.lon,
        { provider, credentials }
      );
      state.real = payload;
      state.realError = null;
      state.realStatus = 'online';
      return true;
    } catch (error) {
      state.realError = error;
      state.real = null;
      state.realStatus = 'offline';
      return false;
    } finally {
      state.realFetching = false;
      refreshBadgeIfEarth();
    }
  }

  /* ---------------------------------------------------------
     Rendering
     --------------------------------------------------------- */

  // The strip matches the big temperature number. Measured after the digits
  // are painted, otherwise the first frame uses a stale width.
  function syncNavWidth() {
    if (!dom.tempBlock || !dom.nav) return;
    const width = dom.tempBlock.getBoundingClientRect().width;
    if (width > 0) {
      dom.nav.style.setProperty('--nav-w', Math.round(width) + 'px');
    }
  }

  function renderDots() {
    dom.dots.innerHTML = LOCATIONS.map(
      (location, index) => `
        <button type="button" class="dot${index === state.index ? ' is-active' : ''}"
          data-index="${index}"
          aria-label="切换到 ${location.planet} · ${location.site}"
          ${index === state.index ? 'aria-current="true"' : ''}></button>`
    ).join('');
    revealActiveDot();
  }
  // Keep the active dot visible: with 20+ stations the strip scrolls.
  function revealActiveDot() {
    if (!dom.dots) return;
    const activeDot = dom.dots.querySelector('.dot.is-active');
    if (!activeDot) return;
    if (dom.dots.scrollWidth <= dom.dots.clientWidth + 2) {
      dom.dots.scrollLeft = 0;
      return;
    }
    // Measure with rects: offsetLeft is relative to the nearest positioned
    // ancestor, not the scroller, so it overshoots.
    const strip = dom.dots.getBoundingClientRect();
    const dot = activeDot.getBoundingClientRect();
    const inside = dot.left - strip.left;
    const target =
      dom.dots.scrollLeft + inside - (dom.dots.clientWidth - dot.width) / 2;
    // Instant: a later re-render rebuilds the strip, and a smooth animation
    // would be cancelled halfway, leaving the strip at zero.
    dom.dots.scrollTo({ left: Math.max(0, target), behavior: 'auto' });
  }

  function matchesQuery(location, query) {
    if (!query) return true;
    const haystack = [
      location.planet,
      location.planetEn,
      location.site,
      location.siteEn,
      location.coords,
      location.custom ? '自定义' : ''
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(query);
  }

  function filteredLocations() {
    const query = state.query.trim().toLowerCase();
    return LOCATIONS.filter((location) => matchesQuery(location, query));
  }


  function syncCardIndexes() {
    Array.from(dom.destGrid.querySelectorAll('.dest-card')).forEach((card, position) => {
      const location = LOCATIONS.find((item) => item.id === card.dataset.id);
      const label = card.querySelector('.dest-card__index');
      if (!location || !label) return;
      const value = `${String(position + 1).padStart(2, '0')} / ${location.planetEn}`;
      const node = label.firstChild;
      if (node && node.nodeType === 3) {
        if (node.nodeValue !== value) node.nodeValue = value;
      } else if (label.textContent !== value) {
        label.textContent = value;
      }
    });
  }

  function renderDestinationCards() {
    const query = state.query.trim();
    const list = filteredLocations();
    dom.searchEmpty.hidden = list.length > 0;

    dom.destGrid.innerHTML = list
      .map((location) => {
        const active = location.id === currentLocation().id;
        return `
          <div class="dest-card${active ? ' is-active' : ''}" data-id="${location.id}"
            role="button" tabindex="0"
            aria-label="${t('obs.viewStation', { planet: location.planet, site: location.site })}"
            style="--c1:${location.theme.top};--c2:${location.theme.mid};--c3:${location.theme.horizon};--c-accent:${location.theme.accent}">
            <span class="dest-card__top">
              <span class="dest-card__index">${location.index} / ${location.planetEn}${location.custom ? '<span class="dest-card__tag">自定义</span>' : ''}</span>
              <span class="dest-card__temp">${formatTemp(location.temp)}</span>
            </span>
            <span class="dest-card__icon">${icon(location.condition.icon)}</span>
            <span class="dest-card__bottom">
              <span class="dest-card__planet">${location.planet}</span>
              <span class="dest-card__site">${location.site}</span>
            </span>
            <button class="dest-card__info" type="button" data-science="${location.id}"
              aria-label="查看 ${location.planet} 的行星档案">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4"></circle><path d="M12 11v5.4M12 7.6v.2"></path></svg>
            </button>
            <button class="dest-card__drag" type="button" data-drag="${location.id}"
              aria-label="拖动 ${location.planet} 调整顺序，或用方向键移动">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <circle cx="9" cy="7" r="1.5"></circle>
                <circle cx="15" cy="7" r="1.5"></circle>
                <circle cx="9" cy="12" r="1.5"></circle>
                <circle cx="15" cy="12" r="1.5"></circle>
                <circle cx="9" cy="17" r="1.5"></circle>
                <circle cx="15" cy="17" r="1.5"></circle>
              </svg>
            </button>
          </div>`;
      })
      .join('');

    if (query && list.length && dom.destGrid.firstElementChild) {
      dom.destGrid.firstElementChild.classList.add('is-first-match');
    }
  }

  function setSortMode(enabled) {
    state.sortMode = Boolean(enabled);
    if (dom.destGrid) {
      dom.destGrid.classList.toggle('is-sorting', state.sortMode);
    }
    const searchRow = document.querySelector('.search-row');
    if (searchRow) searchRow.classList.toggle('is-sorting', state.sortMode);
    if (dom.sortBar) dom.sortBar.hidden = !state.sortMode;
    if (dom.openSort) {
      dom.openSort.classList.toggle('is-active', state.sortMode);
      const label = dom.openSort.querySelector('span');
      if (label) {
        const key = state.sortMode ? 'obs.done' : 'obs.sort';
        label.textContent = window.XenoI18n
          ? window.XenoI18n.t(key)
          : state.sortMode
            ? '完成'
            : '排序';
      }
      dom.openSort.setAttribute(
        'aria-pressed',
        state.sortMode ? 'true' : 'false'
      );
    }
    if (state.sortMode && state.query) {
      state.query = '';
      if (dom.search) dom.search.value = '';
      if (dom.searchClear) dom.searchClear.hidden = true;
    }
    if (state.sortMode) {
      if (window.XenoSideNav && typeof window.XenoSideNav.show === 'function') {
        window.XenoSideNav.show(dom.destinations, 'dest-builtin');
      }
      renderDestinationCards();
    }
  }

  function t(key, vars) {
    if (!window.XenoI18n) return '';
    return window.XenoI18n.t(key, vars);
  }

  function mountPortraitPicker(location) {
    if (!window.XenoPortrait || !location) return;
    const holder = dom.scienceBody.querySelector('.portrait-picker');
    if (!holder) return;
    holder.setAttribute('data-location', location.id);
    window.XenoPortrait.renderPicker(holder, location.id);
    // A dossier always opens on the imagery page; switching planets while the
    // info page is visible resets the paged body the same way settings does.
    if (window.XenoSideNav && typeof window.XenoSideNav.show === 'function') {
      window.XenoSideNav.show(dom.scienceDialog, 'science-imagery');
    }
    if (dom.scienceBody) dom.scienceBody.scrollTop = 0;
    if (window.XenoSideNav && typeof window.XenoSideNav.refresh === 'function') {
      window.XenoSideNav.refresh();
    }
  }

  function renderScience(location) {
    syncScienceNav(location);
    const science = SCIENCE[location.id] || location.science;
    dom.scienceTitle.textContent = `${location.planet} · ${
      window.XenoI18n ? window.XenoI18n.t('science.title') : '行星档案'
    }`;
    dom.scienceTagline.textContent = science
      ? sceneText(science.tagline || '')
      : window.XenoI18n
        ? window.XenoI18n.t('science.customTagline')
        : '自定义天体的资料由你填写。';

    if (!science) {
      const english = Boolean(
        window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
      );
      const typeDef =
        window.XenoBodyTypes && window.XenoBodyTypes.byId
          ? window.XenoBodyTypes.byId(location.bodyType || 'planet')
          : null;
      const bodyData = location.bodyData || {};
      // The editor collects the type-specific fields (radius, mass, parent
      // body, ...) but the dossier used to drop them, so a filled-in custom
      // body looked emptier than a built-in one.
      const typeRows =
        typeDef && Array.isArray(typeDef.fields)
          ? typeDef.fields
              .map((item) => {
                const raw = bodyData[item.key];
                if (
                  raw === undefined ||
                  raw === null ||
                  String(raw).trim() === ''
                ) {
                  return '';
                }
                let value = String(raw).trim();
                if (Array.isArray(item.options)) {
                  const option = item.options.find(
                    (entry) => entry.value === value
                  );
                  if (option) value = english ? option.en : option.zh;
                }
                const label = english ? item.en : item.zh;
                const hintText = english
                  ? item.hintEn || item.hint || ''
                  : item.hint || '';
                return `<div class="science-row"><span>${label}</span><strong>${value}</strong><small>${hintText}</small></div>`;
              })
              .join('')
          : '';
      const typeLabel = typeDef
        ? english
          ? typeDef.en
          : typeDef.zh
        : t('science.customStation');
      // Same atmosphere bars the built-in planets show, parsed from the
      // "氮 78, 氧 21" string the editor stores.
      const customAtmo = (
        Array.isArray(location.atmosphere) ? location.atmosphere : []
      ).filter((item) => item && item.label && Number(item.value) > 0);
      // Only bodies that actually carry an envelope get "主要大气成分"; stars,
      // galaxies, nebulae and the like list bulk composition instead.
      const compositionOnly =
        window.XenoBodyTypes && window.XenoBodyTypes.compositionOnly
          ? window.XenoBodyTypes.compositionOnly(location.bodyType || 'planet')
          : false;
      const customAtmoHtml = customAtmo.length
        ? `<section class="science-atmo"><h4>${t(
            compositionOnly ? 'science.composition' : 'science.atmosphere'
          )}</h4>${customAtmo
            .map(
              (item) => `
              <div class="atmo-row"${
                atmoColor(item.label)
                  ? ` style="--atmo-color: ${atmoColor(item.label)}"`
                  : ''
              }>
                <span>${sceneText(item.label)}</span>
                <span class="atmo-bar"><i style="width:${Math.min(
                  100,
                  item.value
                )}%"></i></span>
                <b>${item.value}%</b>
              </div>`
            )
            .join('')}</section>`
        : '';
      dom.scienceBody.innerHTML = `
        <section class="science-page" id="science-imagery" data-sidenav-page role="tabpanel">
          <section class="portrait-picker" data-location="${location.id}"></section>
        </section>
        <section class="science-page" id="science-info" data-sidenav-page role="tabpanel" hidden>
          <div class="science-rows">
            <div class="science-row"><span>${t('science.type')}</span><strong>${typeLabel}</strong><small>${t('science.notRealBody')}</small></div>
            <div class="science-row"><span>${t('science.coords')}</span><strong>${location.coords}</strong><small></small></div>
            <div class="science-row"><span>${t('science.temp')}</span><strong>${formatTemp(location.temp)}</strong><small>${t('science.custom')}</small></div>
            <div class="science-row"><span>${t('science.highLow')}</span><strong>${formatTemp(location.high)} / ${formatTemp(location.low)}</strong><small>${t('science.custom')}</small></div>
            <div class="science-row"><span>${t('science.pressure')}</span><strong>${location.pressure}</strong><small></small></div>
            <div class="science-row"><span>${t('science.gravity')}</span><strong>${location.gravity}</strong><small></small></div>
            ${typeRows}
          </div>
          ${customAtmoHtml}
          ${
            location.fact
              ? `<ul class="science-notes"><li>${sceneText(location.fact)}</li></ul>`
              : ''
          }
          <p class="science-source">${t('science.customSource')}</p>
        </section>`;
      mountPortraitPicker(location);
      return;
    }

    const rows = (science.rows || [])
      .map(
        (row) => `
        <div class="science-row">
          <span>${sceneText(row[0])}</span>
          <strong>${sceneText(row[1])}</strong>
          <small>${sceneText(row[2] || '')}</small>
        </div>`
      )
      .join('');

    const atmosphere = science.atmosphere || [];
    const atmosphereHtml = atmosphere.length
      ? atmosphere
          .map(
            (item) => `
          <div class="atmo-row"${atmoColor(item.label) ? ` style="--atmo-color: ${atmoColor(item.label)}"` : ''}>
            <span>${sceneText(item.label)}</span>
            <span class="atmo-bar"><i style="width:${Math.min(100, item.value)}%"></i></span>
            <b>${item.value}%</b>
          </div>`
          )
          .join('')
      : `<p class="science-none">${t('science.nearVacuum')}</p>`;

    const notes = (science.notes || [])
      .map((note) => `<li>${sceneText(note)}</li>`)
      .join('');

    const timelineData =
      (window.XENO_TIMELINE && window.XENO_TIMELINE[location.id]) || [];
    const timelineEn = Boolean(
      window.XenoSceneI18n && window.XenoSceneI18n.isEnglish()
    );
    const timelineHtml = timelineData.length
      ? `<section class="science-timeline">
          <h4>${t('science.timeline')}</h4>
          <ol class="timeline">${timelineData
            .map(
              (item) => `
            <li class="timeline__item">
              <span class="timeline__year">${item.y}</span>
              <p class="timeline__text">${timelineEn ? item.en : item.zh}</p>
            </li>`
            )
            .join('')}</ol>
        </section>`
      : '';

    dom.scienceBody.innerHTML = `
      <section class="science-page" id="science-imagery" data-sidenav-page role="tabpanel">
        <section class="portrait-picker" data-location="${location.id}"></section>
      </section>
      <section class="science-page" id="science-info" data-sidenav-page role="tabpanel" hidden>
        <div class="science-head">
          <span class="science-type">${sceneText(science.type || '')}</span>
          <h3>${sceneText(science.name || location.planet)}<small>${science.nameEn || location.planetEn}</small></h3>
        </div>
        <div class="science-rows">${rows}</div>
        <section class="science-atmo">
          <h4>${t(science.atmosphereTitleKey || 'science.atmosphere')}</h4>
          ${atmosphereHtml}
        </section>
        <ul class="science-notes">${notes}</ul>
        ${timelineHtml}
        <p class="science-source">${t('science.source', { source: sceneText(science.source || 'NASA') })}</p>
      </section>`;
    mountPortraitPicker(location);
  }

  function syncSelection() {
    const location = currentLocation();
    dom.stationIndex.textContent = location.index;
    dom.stationTotal.textContent = pad2(LOCATIONS.length);


    dom.dots.querySelectorAll('.dot').forEach((dot, index) => {
      const active = index === state.index;
      dot.classList.toggle('is-active', active);
      if (active) {
        dot.setAttribute('aria-current', 'true');
      } else {
        dot.removeAttribute('aria-current');
      }
    });
    revealActiveDot();

    dom.destGrid.querySelectorAll('.dest-card').forEach((card) => {
      const active = card.dataset.id === location.id;
      card.classList.toggle('is-active', active);
      if (active) {
        card.setAttribute('aria-current', 'true');
      } else {
        card.removeAttribute('aria-current');
      }
    });

    const nextLocation =
      LOCATIONS[(state.index + 1 + LOCATIONS.length) % LOCATIONS.length];
    dom.nextHint.textContent = nextLocation.planet;
  }

  function updateContent(location) {
    dom.coords.textContent = location.coords;
    dom.planetName.textContent = location.planet;
    dom.siteName.textContent = location.site;
    dom.placeEn.textContent = `${location.siteEn} / ${location.planetEn}`;
    dom.conditionIcon.innerHTML = icon(location.condition.icon);
    dom.conditionLabel.textContent = location.condition.label;
    dom.conditionDetail.textContent = location.condition.detail;
    dom.localTime.textContent = `${translateKey('hero.local', '')} ${regionClockText()}`.trim();
    dom.pressure.textContent = location.pressure;
    dom.wind.textContent = location.wind;
    dom.visibility.textContent = location.visibility;
    dom.heroFact.textContent = location.fact;
    dom.sideFact.textContent = location.fact;
    dom.sheetPlace.textContent = `${location.planet} · ${location.site}`;
    dom.alertTitle.textContent = location.alert.title;
    dom.alertDetail.textContent = location.alert.detail;
    dom.sheetFact.textContent = location.fact;

    const isReal = Boolean(location.real);
    renderSourceBadge(location);
    dom.livePillText.textContent = window.XenoI18n
      ? window.XenoI18n.t(isReal ? 'live.real' : 'live.sim')
      : isReal
        ? '真实实况'
        : '模拟实况';
    dom.forecastKicker.textContent = isReal
      ? `REAL FORECAST · ${providerInfo().name}`
      : 'NEXT 72 HOURS';
    dom.panelFoot.textContent = isReal
      ? window.XenoI18n.t('panel.footReal', { provider: providerInfo().name })
      : window.XenoI18n.t('panel.foot');
    dom.sheetNote.textContent = isReal
      ? window.XenoI18n.t('sheet.realNote', { provider: providerInfo().name })
      : window.XenoI18n.t('sheet.note');

    document.title = `${location.planet} · ${location.site} — XenoWeather`;
  }

  function unitText(unit) {
    const label = window.XenoI18n ? window.XenoI18n.t(`unit.${state.unit}`) : '';
    return label || `${unitText(unit)}`;
  }

  function updateUnitUI() {
    const unit = UNITS[state.unit];
    dom.unitLabel.textContent = unit.label;
    if (dom.unitHoverLabel) {
      // Hover text only exists on pointer devices; append the symbol when the
      // translated name lacks it (e.g. Chinese "开尔文" gets a trailing K).
      const hover = unitText(unit);
      dom.unitHoverLabel.textContent = hover.includes(unit.label)
        ? hover
        : `${hover} ${unit.label}`;
    }
    const english =
      window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en';
    dom.unitToggle.setAttribute(
      'aria-label',
      english
        ? `Switch temperature unit; currently ${unitText(unit)}`
        : `切换温度单位，当前为${unit.name}`
    );
    dom.sheetUnit.textContent = `${unitText(unit)}`;
    dom.root.dataset.unit = state.unit;
  }

  function refreshTemperature(options) {
    const opts = options || {};
    const location = displayLocation(currentLocation());
    const target = convertTemp(location.temp);
    if (!Number.isFinite(target)) {
      dom.tempValue.textContent = '—';
      dom.highTemp.textContent = '—';
      dom.lowTemp.textContent = '—';
      return;
    }
    const previous =
      opts.fromTemp !== undefined && opts.fromTemp !== null
        ? opts.fromTemp
        : state.displayedTemp === null
          ? target
          : state.displayedTemp;
    state.displayedTemp = target;

    const tempDigits = chooseTempDigits(target);
    paintTempValue(target, tempDigits);
    dom.tempMark.textContent = state.unit === 'k' ? '' : '°';
    dom.tempUnit.textContent = state.unit === 'k' ? 'K' : '';
    dom.tempBlock.setAttribute(
      'aria-label',
      `${location.planet} ${location.site} 当前温度 ${spokenTemp(location.temp)}`
    );
    if (dom.liveStatus) {
      dom.liveStatus.textContent =
        window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en'
          ? `${location.planet} ${location.site}: ${location.condition.label}. Now ${spokenTemp(
              location.temp
            )}, high ${spokenTemp(location.high)}, low ${spokenTemp(location.low)}.`
          : `${location.planet} ${location.site}，${
              location.condition.label
            }，当前温度 ${spokenTemp(location.temp)}，最高 ${spokenTemp(
              location.high
            )}，最低 ${spokenTemp(location.low)}。`;
    }

    const duration = opts.animate === false || prefersReducedMotion ? 0 : 380;
    const startCount = () =>
      animateTemperature(previous, target, duration, tempDigits);
    if (opts.delayAnimation && duration) {
      // Let the new theme paint first, then count up on a quiet frame.
      requestAnimationFrame(() => requestAnimationFrame(startCount));
    } else {
      startCount();
    }

    dom.highTemp.textContent = formatTemp(location.high);
    dom.lowTemp.textContent = formatTemp(location.low);
  }

  function animateNumber(element, from, to, duration) {
    if (state.tempRaf) {
      cancelAnimationFrame(state.tempRaf);
      state.tempRaf = null;
    }
    if (!duration || from === to || prefersReducedMotion) {
      element.textContent = String(to);
      return;
    }

    const textNode =
      element.firstChild && element.firstChild.nodeType === 3
        ? element.firstChild
        : null;
    const paint = (number) => {
      const rendered = String(number);
      if (textNode) {
        textNode.nodeValue = rendered;
      } else {
        element.textContent = rendered;
      }
    };

    const start = performance.now();
    const change = to - from;
    let lastPaint = 0;
    let value = Math.round(from);

    const tick = (now) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const next = Math.round(from + change * eased);
      // Touch the DOM at ~30fps and skip identical values: on a phone this
      // halves the layout/paint work while the scene is re-rendering.
      if (next !== value && (now - lastPaint >= 30 || progress >= 1)) {
        value = next;
        lastPaint = now;
        paint(next);
      }
      if (progress < 1) {
        state.tempRaf = requestAnimationFrame(tick);
      } else {
        state.tempRaf = null;
      }
    };

    state.tempRaf = requestAnimationFrame(tick);
  }

  function renderForecastRows(container, limit, full) {
    const days = state.forecast.slice(0, limit);
    const allLows = state.forecast.map((day) => day.low);
    const allHighs = state.forecast.map((day) => day.high);
    const min = Math.min(...allLows);
    const max = Math.max(...allHighs);
    const span = Math.max(1, max - min);

    container.classList.toggle('forecast-list--full', Boolean(full));
    container.innerHTML = days
      .map((day, index) => {
        const lowPercent = ((day.low - min) / span) * 100;
        const highPercent = ((day.high - min) / span) * 100;
        const barWidth = Math.max(4, highPercent - lowPercent);
        return `
          <div class="forecast-row" title="${day.condition.label}，最高 ${spokenTemp(day.high)}，最低 ${spokenTemp(day.low)}">
            <span class="forecast-row__day">
              <strong>${dayLabel(day.date, index)}</strong>
              <span>${subLabel(day.date, index)}</span>
            </span>
            <span class="forecast-row__weather">
              <span class="forecast-row__icon">${icon(day.condition.icon)}</span>
              <span class="forecast-row__condition">${day.condition.label}</span>
            </span>
            <span class="forecast-row__hi${sciClass(day.high)}">${formatTemp(day.high)}</span>
            <span class="forecast-row__bar" aria-hidden="true"><i style="left:${lowPercent.toFixed(
              1
            )}%;width:${barWidth.toFixed(1)}%"></i></span>
            <span class="forecast-row__lo${sciClass(day.low)}">${formatTemp(day.low)}</span>
          </div>`;
      })
      .join('');
  }

  // Scientific values need a smaller face so the row keeps its columns.
  function sciClass(celsius) {
    const value = convertTemp(celsius);
    return Number.isFinite(value) && Math.abs(value) >= TEMP_SCI_THRESHOLD
      ? ' is-sci'
      : '';
  }

  function smoothPath(points) {
    if (!points.length) return '';
    if (points.length === 1) {
      return `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    }

    let path = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i += 1) {
      const p0 = points[i - 1] || points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;
      const cp1x = p1.x + (p2.x - p0.x) / 6;
      const cp1y = p1.y + (p2.y - p0.y) / 6;
      const cp2x = p2.x - (p3.x - p1.x) / 6;
      const cp2y = p2.y - (p3.y - p1.y) / 6;
      path += ` C${cp1x.toFixed(1)},${cp1y.toFixed(1)} ${cp2x.toFixed(
        1
      )},${cp2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
    }
    return path;
  }

  function chartMarkup(days, opts) {
    const config = opts || {};
    if (!days.length) return '';
    const W = config.width || 620;
    const H = config.height || 176;
    const padR = 14;
    const padT = config.padT || 19;
    const padB = config.padB || 27;
    const fontSize = config.fontSize || 14;
    const labelSize = config.labelSize || 13;
    const labels = config.labels || [0, 4, 9, 14];
    const lows = days.map((day) => day.low);
    const highs = days.map((day) => day.high);
    const min = Math.min(...lows);
    const max = Math.max(...highs);
    const span = Math.max(1, max - min);
    // The axis labels decide the gutter: scientific values such as 1.2x10^6 are
    // wider than plain numbers, so measure the longest one first.
    const axisValues = [0, 0.5, 1].map((ratio) => Math.round(max - ratio * span));
    const axisLabels = axisValues.map((value) => axisTempLabel(value));
    const widestLabel = axisLabels.reduce(
      (longest, text) => Math.max(longest, text.length),
      0
    );
    const padL =
      config.padL ||
      Math.max(47, Math.min(86, Math.round(widestLabel * fontSize * 0.52) + 10));
    const stepX = (W - padL - padR) / Math.max(1, days.length - 1);
    const x = (index) => padL + index * stepX;
    const y = (value) => padT + ((max - value) / span) * (H - padT - padB);

    const highPoints = days.map((day, index) => ({
      x: x(index),
      y: y(day.high)
    }));
    const lowPoints = days.map((day, index) => ({
      x: x(index),
      y: y(day.low)
    }));

    const highPath = smoothPath(highPoints);
    const lowPath = smoothPath(lowPoints);
    const areaPath = [
      `M${highPoints.map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`).join(' L')}`,
      `L${lowPoints
        .slice()
        .reverse()
        .map((point) => `${point.x.toFixed(1)},${point.y.toFixed(1)}`)
        .join(' L')}`,
      'Z'
    ].join(' ');

    const grid = axisValues
      .map((value, index) => {
        const lineY = y(value);
        return `
          <line x1="${padL}" y1="${lineY.toFixed(1)}" x2="${W - padR}" y2="${lineY.toFixed(
            1
          )}" stroke="rgba(255,255,255,.13)" stroke-width="1" stroke-dasharray="2 6"/>
          <text x="${(padL - 8).toFixed(1)}" y="${(lineY + fontSize * 0.3).toFixed(
            1
          )}" text-anchor="end" fill="rgba(255,248,239,.48)" font-size="${fontSize}" font-family="system-ui, 'Segoe UI', sans-serif">${axisLabels[index]}</text>`;
      })
      .join('');

    const xLabels = labels
      .filter((index) => index < days.length)
      .map(
        (index) =>
          `<text x="${x(index).toFixed(1)}" y="${
            H - 5
          }" fill="rgba(255,248,239,.45)" font-size="${labelSize}" text-anchor="middle" font-family="system-ui, 'Segoe UI', sans-serif">${shortDate(
            days[index].date
          )}</text>`
      )
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="温度趋势：最高 ${spokenTemp(
        max
      )}，最低 ${spokenTemp(min)}">
        <defs>
          <linearGradient id="xeno-temp-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="var(--accent)" stop-opacity=".24"/>
            <stop offset="100%" stop-color="var(--accent)" stop-opacity="0"/>
          </linearGradient>
        </defs>
        ${grid}
        <path d="${areaPath}" fill="url(#xeno-temp-fill)"/>
        <path d="${lowPath}" fill="none" stroke="color-mix(in srgb, var(--accent) 44%, transparent)" stroke-width="1.4" stroke-linecap="round"/>
        <path d="${highPath}" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linecap="round"/>
        <circle cx="${highPoints[0].x.toFixed(1)}" cy="${highPoints[0].y.toFixed(
          1
        )}" r="3.2" fill="var(--accent)"/>
        <circle cx="${lowPoints[0].x.toFixed(1)}" cy="${lowPoints[0].y.toFixed(
          1
        )}" r="2.4" fill="var(--bg)" stroke="var(--accent)" stroke-width="1.2"/>
        ${xLabels}
      </svg>`;
  }

  function renderChart() {
    dom.tempChart.innerHTML = chartMarkup(state.forecast, {
      height: 176,
      labels: [0, 4, 9, 14]
    });
  }

  function measureListHeight() {
    if (!dom.forecastList || dom.forecastList.hidden) return;
    const height = dom.forecastList.offsetHeight;
    if (height > 40) state.listHeight = height;
  }

  function panelWidth() {
    const node = dom.panelBody || dom.forecastList || dom.panelChart;
    const width = node ? node.clientWidth : 0;
    return width > 80 ? Math.round(width) : 320;
  }

  function renderPanelChart() {
    if (!dom.panelChart || !state.forecast.length) return;
    const width = panelWidth();
    const height = Math.max(120, state.listHeight || 150);
    if (dom.panelBody) dom.panelBody.style.minHeight = `${height}px`;
    dom.panelChart.style.height = `${height}px`;
    dom.panelChart.innerHTML = chartMarkup(state.forecast.slice(0, 7), {
      width,
      height,
      padT: 16,
      padB: 24,
      fontSize: 11,
      labelSize: 11,
      labels: [0, 3, 6]
    });
  }

  function renderPanelView() {
    const isChart = state.panelView === 'chart';
    if (dom.forecastList) dom.forecastList.hidden = isChart;
    if (dom.panelChart) dom.panelChart.hidden = !isChart;
    if (dom.panelViews) {
      dom.panelViews.querySelectorAll('[data-view]').forEach((button) => {
        button.classList.toggle(
          'is-active',
          button.dataset.view === state.panelView
        );
        button.setAttribute(
          'aria-pressed',
          button.dataset.view === state.panelView ? 'true' : 'false'
        );
      });
    }
    if (isChart) {
      renderPanelChart();
    } else {
      measureListHeight();
      if (dom.panelBody && state.listHeight) {
        dom.panelBody.style.minHeight = `${state.listHeight}px`;
      }
    }
  }

  function syncPanelButtons() {
    if (!dom.panelViews) return;
    dom.panelViews.querySelectorAll('[data-view]').forEach((button) => {
      const active = button.dataset.view === state.panelView;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function switchPanelView(next) {
    if (!next || next === state.panelView) return;
    if (state.panelView === 'list') measureListHeight();
    state.panelView = next;
    syncPanelButtons();
    renderPanelView();
  }

  function updateSheetMeta() {
    const location = displayLocation(currentLocation());
    const first = state.forecast[0];
    const last = state.forecast[state.forecast.length - 1];
    dom.sheetPlace.textContent = `${location.planet} · ${location.site}`;
    dom.sheetUnit.textContent = unitText(UNITS[state.unit]);
    if (first && last) {
      dom.sheetRange.textContent = `${shortDate(first.date)} — ${shortDate(
        last.date
      )}`;
    }
    dom.alertTitle.textContent = location.alert.title;
    dom.alertDetail.textContent = location.alert.detail;
    dom.sheetFact.textContent = location.fact;
  }

  function writeHash(id) {
    if (window.location.protocol === 'file:') return;
    try {
      window.history.replaceState(null, '', `#${id}`);
    } catch (error) {
      /* History can be restricted in embedded or local previews. */
    }
  }

  function updateAll(options) {
    const opts = options || {};
    const base = currentLocation();
    const location = displayLocation(base);
    const usingReal = Boolean(
      location.real && state.real && base.id === 'earth'
    );

    state.forecast = usingReal ? buildRealForecast(state.real) : buildForecast(base);

    dom.body.dataset.id = location.id;
    dom.body.dataset.effect = location.effect;
    dom.body.dataset.terrain = location.terrain;
    dom.body.dataset.orb = location.orb;
    dom.body.dataset.bodyType = location.bodyType || 'planet';
    dom.body.dataset.bodyVariant = String(
      (location.bodyData && (location.bodyData.class || location.bodyData.kind)) || ''
    ).toLowerCase();
    dom.body.dataset.weather = location.weatherCategory || '';
    dom.body.dataset.bodyType = location.bodyType || 'planet';
    dom.body.dataset.bodyVariant = String(
      (location.bodyData && (location.bodyData.class || location.bodyData.kind)) || ''
    ).toLowerCase();

    const sceneIsDay =
        location.id === 'earth'
          ? location.isDay !== false
          : localIsDay();
    dom.body.classList.toggle(
      'is-night',
      !sceneIsDay
    );

    applyTheme(location);
    applyTerrain(location);
    if (window.XenoPortrait) window.XenoPortrait.syncStage(location);
    if (state.sceneGl && state.sceneGl.setBodyType) {
      state.sceneGl.setBodyType(
        location.bodyType || 'planet',
        (location.bodyData && (location.bodyData.class || location.bodyData.kind)) || ''
      );
    }
    if (state.sceneGl) {
      state.sceneGl.setTheme(location);
      state.sceneGl.setCovered(document.body.classList.contains('amb-covers'));
    }
    updateContent(location);
    updateUnitUI();
    syncSelection();
    refreshTemperature({
      animate: opts.initial ? false : true,
      fromTemp: opts.fromTemp,
      delayAnimation: Boolean(opts.delayAnimation)
    });

    renderForecastRows(dom.forecastList, 3, false);
    if (state.panelView === 'list') measureListHeight();
    renderPanelView();
    updateSheetMeta();

    // The visible frame is already complete; the 15-day sheet, the cards and
    // the particle system are rebuilt on the next tick so the switch paints
    // in a single frame instead of stalling mid-transition.
    window.clearTimeout(state.deferredTimer);
    state.deferredTimer = window.setTimeout(() => {
      // Rebuilding the 15 hidden destination cards and the sheet chart is the
      // most expensive part of a switch; only do it when those views are open.
      if (dom.sheet && dom.sheet.open) {
        renderForecastRows(dom.forecastListFull, 15, true);
        renderChart();
      }
      if (dom.destinations && dom.destinations.open) {
        renderDestinationCards();
      }
      if (state.sky && state.lastEffect !== location.effect) {
        state.lastEffect = location.effect;
        state.sky.setMode(location.effect, { stars: location.stars });
      }
    }, 260);

    if (!opts.skipHash) {
      writeHash(location.id);
    }
  }

  function flashScene() {
    dom.sceneFlash.classList.remove('is-active');
    void dom.sceneFlash.offsetWidth;
    dom.sceneFlash.classList.add('is-active');
    window.setTimeout(() => dom.sceneFlash.classList.remove('is-active'), 90);
  }


  function crossfadeScene() {
    const scene = document.getElementById('scene');
    if (!scene || prefersReducedMotion) return;
    const clone = scene.cloneNode(true);
    clone.removeAttribute('id');
    clone.querySelectorAll('canvas').forEach((canvas) => canvas.remove());
    const sourceNodes = [scene].concat(Array.from(scene.querySelectorAll('*')));
    const targetNodes = [clone].concat(Array.from(clone.querySelectorAll('*')));
    const props = [
      'background-image',
      'background-color',
      'opacity',
      'filter',
      'transform',
      'mix-blend-mode',
      'clip-path',
      'border-radius',
      'width',
      'height',
      'left',
      'top',
      'right',
      'bottom',
      'position',
      'z-index'
    ];
    sourceNodes.forEach((node, index) => {
      const target = targetNodes[index];
      if (!target) return;
      const computed = getComputedStyle(node);
      props.forEach((prop) => {
        target.style.setProperty(prop, computed.getPropertyValue(prop));
      });
    });
    clone.style.position = 'fixed';
    clone.style.inset = '0';
    clone.style.zIndex = '3';
    clone.style.pointerEvents = 'none';
    clone.style.transition = 'opacity 0.35s ease';
    scene.appendChild(clone);
    requestAnimationFrame(() => {
      clone.style.opacity = '0';
    });
    window.setTimeout(() => clone.remove(), 420);
  }

  let stationSwitchFrame = 0;

  function freezeSceneTransitions() {
    const root = document.documentElement;
    root.classList.add('is-station-switch');
    window.cancelAnimationFrame(stationSwitchFrame);
    stationSwitchFrame = window.requestAnimationFrame(() => {
      stationSwitchFrame = window.requestAnimationFrame(() => {
        root.classList.remove('is-station-switch');
      });
    });
  }

  function selectLocation(id, options) {
    const opts = options || {};
    const nextIndex = LOCATIONS.findIndex((location) => location.id === id);
    if (nextIndex < 0 || nextIndex === state.index) return;

    freezeSceneTransitions();
    state.index = nextIndex;
    document.dispatchEvent(
      new CustomEvent('xeno:station', { detail: { id: LOCATIONS[nextIndex].id } })
    );
    dom.body.classList.remove('is-entering');



    const fromTemp = state.displayedTemp;
    // No count-up or content fade on station switches: both read as flicker
    // on WebView, so the new station is painted in a single frame.
    updateAll({ skipHash: opts.skipHash, delayAnimation: true });



    if (currentLocation().id === 'earth') {
      const settings = realSettings();
      if (settings.realWeather && settings.location) {
        loadRealWeather(false).then((ok) => {
          if (currentLocation().id === 'earth') {
            freezeSceneTransitions();
            updateAll({ skipHash: true, fromTemp });
            if (ok === false) {
              const reason =
                state.realError && state.realError.message
                  ? state.realError.message
                  : '未知原因';
              showToast(`真实天气失败：${reason}`);
            }
          }
        });
      }
    }
  }

  function updateUnit() {
    const order = ['c', 'f', 'k'];
    const nextIndex = (order.indexOf(state.unit) + 1) % order.length;
    state.unit = order[nextIndex];
    updateUnitUI();
    refreshTemperature({ animate: true });
    renderForecastRows(dom.forecastList, 3, false);
    renderForecastRows(dom.forecastListFull, 15, true);
    renderChart();
    renderPanelView();
    updateSheetMeta();
    renderDestinationCards();

    try {
      window.localStorage.setItem('xeno-unit', state.unit);
    } catch (error) {
      /* Storage can be unavailable on file:// or private windows. */
    }

    const english =
      window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en';
    showToast(
      english
        ? `Switched to ${unitText(UNITS[state.unit])} · temperature converted`
        : `已切换为${UNITS[state.unit].name} · 温度已换算`
    );
  }

  function applyOrder(ids, options) {
    const opts = options || {};
    window.XenoStore.setOrder(ids);
    const currentId = currentLocation().id;
    rebuildLocations();
    const found = LOCATIONS.findIndex((location) => location.id === currentId);
    state.index = found >= 0 ? found : 0;
    if (opts.repaint !== false) renderDots();
    // A drag already reordered the cards in the DOM; rebuilding them here made
    // every icon re-rasterise right after the drop.
    if (opts.rerender !== false) {
      renderDestinationCards();
    }
    syncSelection();
    // Repainting the page while the dialog's blurred backdrop is on screen made
    // the whole panel flash on Android. A pure reorder does not change what the
    // page shows, so skip the full repaint then.
    if (opts.repaint !== false) updateAll({ skipHash: true });
  }

  function renderCustomSummary() {
    const hint = $('#custom-hint');
    if (!hint) return;
    const custom = window.XenoStore.getCustom();
    hint.textContent = custom.length
      ? `已创建 ${custom.length} 个自定义天体，只有它们可以删除。`
      : '固定观测站不可删除，自定义天体可随时编辑或删除。';
  }

  window.xenoToast = showToast;
  window.xenoStaggerIn = staggerIn;
  window.xenoCloseDialog = closeDialog;
  window.xenoOpenDialog = openDialog;

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('is-visible');
    window.clearTimeout(state.toastTimer);
    state.toastTimer = window.setTimeout(() => {
      dom.toast.classList.remove('is-visible');
    }, 2300);
  }

  function syncLock() {
    const open = Boolean(document.querySelector('dialog[open]'));
    dom.body.classList.toggle('is-locked', open);
  }

  // The backdrop has two renderers (the 2D particle canvas and the WebGL
  // scenery). One entry point means a pause can never be released in only one
  // of them, which is how the sky used to stay blank after a portrait closed.
  // File scope matters: bindEvents() cannot see anything declared inside it.
  function pauseBackdrop(reason, on) {
    if (state.sky) state.sky.setReason(reason, on);
    // The shader backdrop only cares about dialogs; it keeps running behind a
    // photo, which is what makes the photo edges shimmer.
    if (state.sceneGl && reason === 'modal') state.sceneGl.setPaused(Boolean(on));
  }

  function openDialog(dialog) {
    if (!dialog || dialog.open) {
      // Re-opening during the closing fade: just cancel the fade.
      if (dialog && dialog.classList.contains('is-closing')) {
        dialog.classList.remove('is-closing');
      }
      return;
    }
    dialog.showModal();
    dom.body.classList.add('is-locked');
    pauseBackdrop('modal', true);
    if (dialog === dom.destinations) {
      staggerIn(dom.destGrid, '.dest-card', { step: 18, limit: 15 });
    } else if (dialog === dom.sheet) {
      staggerIn(dialog.querySelector('.forecast-list'), '.forecast-row', {
        step: 16,
        limit: 15
      });
    }
  }


  // Reveals list rows one after another. Only opacity/transform animate, so the
  // cost stays on the compositor and the rows never reflow.
  function staggerIn(container, selector, options) {
    if (!container) return;
    const opts = options || {};
    if (prefersReducedMotion) return;
    const items = Array.from(container.querySelectorAll(selector));
    const limit = opts.limit || items.length;
    const step = opts.step || 22;
    items.slice(0, limit).forEach((item, index) => {
      if (item.dataset.staggered === 'true') return;
      item.dataset.staggered = 'true';
      item.classList.add('list-enter');
      item.style.animationDelay = `${index * step}ms`;
      item.addEventListener(
        'animationend',
        () => {
          item.classList.remove('list-enter');
          item.style.animationDelay = '';
          delete item.dataset.staggered;
        },
        { once: true }
      );
    });
  }

  function animateDialogOut(dialog) {
    if (!dialog || !dialog.open) return;
    if (dialog.classList.contains('is-closing')) return;
    dialog.classList.add('is-closing');
    const duration = parseFloat(getComputedStyle(dialog).animationDuration) || 0;
    if (!duration) {
      dialog.classList.remove('is-closing');
      dialog.close();
      return;
    }
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      // If something re-opened it while the fade ran, leave it alone.
      if (!dialog.classList.contains('is-closing')) return;
      dialog.classList.remove('is-closing');
      dialog.close();
    };
    dialog.addEventListener('animationend', finish, { once: true });
    window.setTimeout(finish, 150);
  }

  function closeDialog(dialog) {
    if (!dialog || !dialog.open) return;
    animateDialogOut(dialog);
  }

  // Resume the particle field once the last dialog has actually closed.
  document.addEventListener(
    'close',
    () => {
      if (!state.sky) return;
      const stillOpen = Boolean(document.querySelector('dialog[open]'));
      pauseBackdrop('modal', stillOpen);
    },
    true
  );

    document.addEventListener(
      'pointerdown',
      (event) => {
        const button = event.target.closest('.close-btn');
        if (!button) return;
        const dialog = button.closest('dialog');
        if (!dialog || !dialog.open) return;
        event.preventDefault();
        closeDialog(dialog);
      },
      { passive: false }
    );

  function bindGridSort() {
    let drag = null;
    let autoScrollTimer = 0;
    let autoScrollTime = 0;
    const AUTO_SCROLL_EDGE = 56;
    const AUTO_SCROLL_MIN = 90;
    const AUTO_SCROLL_MAX = 260;

    function removeDragListeners() {
      document.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('pointerup', onPointerUp);
      document.removeEventListener('pointercancel', onPointerUp);
      stopAutoScroll();
    }

    function stopAutoScroll() {
      if (autoScrollTimer) {
        window.clearInterval(autoScrollTimer);
        autoScrollTimer = 0;
      }
      autoScrollTime = 0;
    }

    function finishDrag() {
      if (!drag) return;
      const card = drag.card;
      removeDragListeners();
      card.style.transform = '';
      card.classList.remove('is-dragging');
      dom.destGrid.classList.remove('is-dragging');
      const ids = [...dom.destGrid.querySelectorAll('.dest-card')].map(
        (item) => item.dataset.id
      );
      drag = null;
      applyOrder(ids, { rerender: false, repaint: false });
      // Showing a toast here repaints the area right under the dialog's
      // backdrop blur, which flashed on Android. Defer it until the list closes.
      state.orderSaved = true;
    }

    function updateDragPosition() {
      if (!drag) return;
      const cards = [...dom.destGrid.querySelectorAll('.dest-card')].filter(
        (item) => item !== drag.card
      );
      let before = null;
      for (const card of cards) {
        const rect = card.getBoundingClientRect();
        const centerX = rect.left + rect.width / 2;
        const inRow = drag.lastY >= rect.top && drag.lastY <= rect.bottom;
        if (drag.lastY < rect.top || (inRow && drag.lastX < centerX)) {
          before = card;
          break;
        }
      }
      if (before) {
        if (drag.card.nextElementSibling !== before) {
          dom.destGrid.insertBefore(drag.card, before);
          syncCardIndexes();
        }
      } else if (dom.destGrid.lastElementChild !== drag.card) {
        dom.destGrid.appendChild(drag.card);
        syncCardIndexes();
      }

      // Follow the pointer using the card's real layout box. The current
      // translate is subtracted instead of clearing it, so dragging does not
      // force an extra layout/repaint on every pointermove (Android flicker).
      const box = drag.card.getBoundingClientRect();
      const baseLeft = box.left - drag.dx;
      const baseTop = box.top - drag.dy;
      drag.dx = drag.lastX - drag.offsetX - baseLeft;
      drag.dy = drag.lastY - drag.offsetY - baseTop;
      drag.card.style.transform = `translate(${drag.dx}px, ${drag.dy}px)`;
    }

    function scrollBox() {
      return dom.destGrid.closest('[data-sidenav-scroll]');
    }

    function autoScrollTick() {
      if (!drag) {
        stopAutoScroll();
        return;
      }
      const box = scrollBox();
      if (!box) {
        stopAutoScroll();
        return;
      }
      const rect = box.getBoundingClientRect();
      const header = box.querySelector('[data-sidenav-header]');
      let visibleTop = rect.top;
      if (header) {
        const headerRect = header.getBoundingClientRect();
        visibleTop = Math.max(
          rect.top,
          Math.min(rect.bottom, headerRect.bottom)
        );
      }
      let direction = 0;
      let depth = 0;
      if (drag.lastY < visibleTop + AUTO_SCROLL_EDGE) {
        direction = -1;
        depth = visibleTop + AUTO_SCROLL_EDGE - drag.lastY;
      } else if (drag.lastY > rect.bottom - AUTO_SCROLL_EDGE) {
        direction = 1;
        depth = drag.lastY - (rect.bottom - AUTO_SCROLL_EDGE);
      }
      if (!direction) {
        stopAutoScroll();
        return;
      }
      const maxScroll = Math.max(0, box.scrollHeight - box.clientHeight);
      if (
        direction < 0
          ? box.scrollTop <= 0
          : box.scrollTop >= maxScroll - 0.5
      ) {
        stopAutoScroll();
        return;
      }
      const at = window.performance.now();
      const delta = Math.min(
        0.05,
        autoScrollTime ? (at - autoScrollTime) / 1000 : 0.016
      );
      autoScrollTime = at;
      const strength = Math.max(0, Math.min(1, depth / 140));
      const speed =
        AUTO_SCROLL_MIN + (AUTO_SCROLL_MAX - AUTO_SCROLL_MIN) * strength;
      box.scrollTop = Math.max(
        0,
        Math.min(maxScroll, box.scrollTop + direction * speed * delta)
      );
      updateDragPosition();
    }

    function ensureAutoScroll() {
      if (autoScrollTimer) return;
      autoScrollTime = 0;
      autoScrollTimer = window.setInterval(autoScrollTick, 16);
    }

    function onPointerMove(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      if (event.cancelable) event.preventDefault();
      drag.lastX = event.clientX;
      drag.lastY = event.clientY;
      updateDragPosition();
      ensureAutoScroll();
    }

    function onPointerUp(event) {
      if (!drag || event.pointerId !== drag.pointerId) return;
      finishDrag();
    }

    dom.destGrid.addEventListener('pointerdown', (event) => {
      if (!state.sortMode) return;
      const handle = event.target.closest('[data-drag]');
      if (!handle) return;
      const card = handle.closest('.dest-card');
      if (!card) return;
      const rect = card.getBoundingClientRect();
      drag = {
        card,
        handle,
        pointerId: event.pointerId,
        offsetX: event.clientX - rect.left,
        offsetY: event.clientY - rect.top,
        dx: 0,
        dy: 0,
        lastX: event.clientX,
        lastY: event.clientY
      };
      card.classList.add('is-dragging');
      dom.destGrid.classList.add('is-dragging');
      document.addEventListener('pointermove', onPointerMove, {
        passive: false
      });
      document.addEventListener('pointerup', onPointerUp);
      document.addEventListener('pointercancel', onPointerUp);
      ensureAutoScroll();
      if (event.cancelable) event.preventDefault();
    });

    dom.destGrid.addEventListener('keydown', (event) => {
      if (!state.sortMode) return;
      if (
        event.key !== 'ArrowUp' &&
        event.key !== 'ArrowDown' &&
        event.key !== 'ArrowLeft' &&
        event.key !== 'ArrowRight'
      ) {
        return;
      }
      const handle = event.target.closest('[data-drag]');
      if (!handle) return;
      event.preventDefault();
      const card = handle.closest('.dest-card');
      const ids = LOCATIONS.map((location) => location.id);
      const direction =
        event.key === 'ArrowUp' || event.key === 'ArrowLeft' ? -1 : 1;
      const next = window.XenoStore.moveStation(ids, card.dataset.id, direction);
      if (next.join() === ids.join()) return;
      const focusId = card.dataset.id;
      applyOrder(next);
      const moved = dom.destGrid.querySelector(
        `.dest-card[data-id="${focusId}"] [data-drag]`
      );
      if (moved) moved.focus();
    });
  }

  function syncScienceNav(location) {
    const index = LOCATIONS.findIndex((item) => item.id === location.id);
    const prev = LOCATIONS[(index - 1 + LOCATIONS.length) % LOCATIONS.length];
    const next = LOCATIONS[(index + 1) % LOCATIONS.length];
    if (dom.sciencePrev) dom.sciencePrev.title = prev ? prev.planet : '';
    if (dom.scienceNext) dom.scienceNext.title = next ? next.planet : '';
  }

  function stepScience(direction) {
    if (!dom.scienceDialog.open) return;
    const next =
      LOCATIONS[(state.index + direction + LOCATIONS.length) % LOCATIONS.length];
    if (!next) return;
    // Only move the dossier while it is open. Repainting the whole home scene
    // behind the modal is what made Android drop the panel for one frame; the
    // home page is brought up to date when the dossier closes.
    state.index = LOCATIONS.findIndex((location) => location.id === next.id);
    state.pendingScience = true;
    renderScience(displayLocation(currentLocation()));
  }

  function openScienceFor(location) {
    state.pendingScience = false;
    renderScience(location);
    openDialog(dom.scienceDialog);
  }

  function bindEvents() {
    dom.unitToggle.addEventListener('click', updateUnit);

  // Dragging the dot strip scrubs through the stations: one dot pitch of
  // travel moves one station, and a plain tap jumps straight to that dot.
  let dotDrag = null;
  let dotDragGuard = 0;

  function stationPitch() {
    const dots = dom.dots ? dom.dots.querySelectorAll('.dot') : [];
    if (dots.length > 1) {
      return Math.max(8, dots[1].offsetLeft - dots[0].offsetLeft);
    }
    return 14;
  }

  function bindStationDrag() {
    if (!dom.dots) return;
    dom.dots.addEventListener('pointerdown', (event) => {
      const dot = event.target.closest('.dot');
      if (!dot) return;
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      const index = Number(dot.dataset.index);
      dotDrag = {
        x: event.clientX,
        index: Number.isFinite(index) ? index : state.index,
        pitch: stationPitch(),
        moved: false
      };
      dom.dots.classList.add('is-dragging');
    });

    document.addEventListener('pointermove', (event) => {
      if (!dotDrag) return;
      const dx = event.clientX - dotDrag.x;
      if (!dotDrag.moved && Math.abs(dx) < 4) return;
      dotDrag.moved = true;
      const steps = Math.round(dx / dotDrag.pitch);
      const next = Math.max(
        0,
        Math.min(LOCATIONS.length - 1, dotDrag.index + steps)
      );
      if (next !== state.index && LOCATIONS[next]) {
        selectLocation(LOCATIONS[next].id);
      }
    });

    const finish = (event) => {
      if (!dotDrag) return;
      const moved = dotDrag.moved;
      const drag = dotDrag;
      dotDrag = null;
      if (dom.dots) dom.dots.classList.remove('is-dragging');
      if (moved) {
        // Snap to wherever the finger ended: the browser also fires a click
        // on the dot under the pointer, which would shift the result by one.
        const dx = (event && event.clientX ? event.clientX : drag.x) - drag.x;
        const steps = Math.round(dx / drag.pitch);
        const next = Math.max(
          0,
          Math.min(LOCATIONS.length - 1, drag.index + steps)
        );
        dotDragGuard = Date.now();
        if (LOCATIONS[next] && next !== state.index) {
          selectLocation(LOCATIONS[next].id);
        }
        return;
      }
      const dot = event && event.target ? event.target.closest('.dot') : null;
      if (!dot) return;
      const index = Number(dot.dataset.index);
      if (Number.isFinite(index) && LOCATIONS[index]) {
        selectLocation(LOCATIONS[index].id);
      }
    };
    document.addEventListener('pointerup', finish);
    document.addEventListener('pointercancel', finish);
  }

    dom.prev.addEventListener('click', () => {
      const previous =
        LOCATIONS[(state.index - 1 + LOCATIONS.length) % LOCATIONS.length];
      selectLocation(previous.id);
    });

    bindStationDrag();

    dom.next.addEventListener('click', () => {
      const next = LOCATIONS[(state.index + 1) % LOCATIONS.length];
      selectLocation(next.id);
    });

    dom.openSettings.addEventListener('click', () => {
      if (window.XenoSettings) window.XenoSettings.open();
    });

    dom.openDestinations.addEventListener('click', () => {
      if (state.sortMode) setSortMode(false);
      renderDestinationCards();
      if (window.XenoSideNav && typeof window.XenoSideNav.show === 'function') {
        window.XenoSideNav.show(dom.destinations, 'dest-builtin');
      }
      openDialog(dom.destinations);
    });
    dom.closeDestinations.addEventListener('click', () => {
      closeDialog(dom.destinations);
    });

    // Leaving the list (close button, Esc, backdrop click or picking a
    // station) always ends sorting mode, so it never reopens half-sorted.
    dom.destinations.addEventListener('close', () => {
      if (state.sortMode) setSortMode(false);
      // Defer the dot rebuild and the toast: doing them inside the close event
      // held up the dialog teardown and made closing feel slow.
      window.setTimeout(() => {
        renderDots();
        if (state.orderSaved) {
          state.orderSaved = false;
          showToast(
            window.XenoI18n ? window.XenoI18n.t('toast.orderSaved') : '顺序已保存'
          );
        }
      }, 0);
    });

    dom.search.addEventListener('input', (event) => {
      state.query = event.target.value;
      dom.searchClear.hidden = !state.query;
      if (
        state.query.trim() &&
        window.XenoSideNav &&
        typeof window.XenoSideNav.show === 'function'
      ) {
        window.XenoSideNav.show(dom.destinations, 'dest-builtin');
      }
      renderDestinationCards();
    });

    dom.searchClear.addEventListener('click', () => {
      state.query = '';
      dom.search.value = '';
      dom.searchClear.hidden = true;
      renderDestinationCards();
      dom.search.focus();
    });

    dom.search.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const first = dom.destGrid.querySelector('.dest-card');
      if (first) {
        selectLocation(first.dataset.id);
        closeDialog(dom.destinations);
      }
    });

    dom.destGrid.addEventListener('click', (event) => {
      if (state.sortMode) return;
      const info = event.target.closest('[data-science]');
      if (info) {
        const location = LOCATIONS.find((item) => item.id === info.dataset.science);
        if (location) openScienceFor(location);
        return;
      }
      const card = event.target.closest('.dest-card');
      if (!card) return;
      selectLocation(card.dataset.id);
      closeDialog(dom.destinations);
    });

    dom.destGrid.addEventListener('keydown', (event) => {
      if (state.sortMode) return;
      if (event.key !== 'Enter' && event.key !== ' ') return;
      const card = event.target.closest('.dest-card');
      if (!card) return;
      event.preventDefault();
      selectLocation(card.dataset.id);
      closeDialog(dom.destinations);
    });

    dom.openSort.addEventListener('click', () => {
      setSortMode(!state.sortMode);
    });

    bindGridSort();
    bindSheetDrag();

    dom.panelViews.addEventListener('click', (event) => {
      const button = event.target.closest('[data-view]');
      if (!button) return;
      switchPanelView(button.dataset.view);
    });

    dom.resetOrder.addEventListener('click', () => {
      window.XenoStore.resetOrder();
      rebuildLocations();
      renderDots();
      renderDestinationCards();
      syncSelection();
      updateAll({ skipHash: true });
      showToast(
        window.XenoI18n ? window.XenoI18n.t('toast.reset') : '已恢复默认排序'
      );
    });

    dom.closeScience.addEventListener('click', () => {
      closeDialog(dom.scienceDialog);
    });

    // The dossier only previews stations while it is open; commit the scene
    // once it is gone, so the backdrop never has to repaint underneath it.
    dom.scienceDialog.addEventListener('close', () => {
      if (!state.pendingScience) return;
      state.pendingScience = false;
      updateAll({ skipHash: true });
      const id = currentLocation().id;
      if (window.location.hash !== `#${id}`) {
        window.location.hash = id;
      }
      if (id === 'earth') {
        const settings = realSettings();
        if (settings.realWeather && settings.location) {
          loadRealWeather(false).then(() => {
            if (currentLocation().id === 'earth') {
              updateAll({ skipHash: true });
            }
          });
        }
      }
    });

    if (dom.sciencePrev) {
      dom.sciencePrev.addEventListener('click', () => stepScience(-1));
    }
    if (dom.scienceNext) {
      dom.scienceNext.addEventListener('click', () => stepScience(1));
    }

    dom.openScience.addEventListener('click', () => {
      openScienceFor(displayLocation(currentLocation()));
    });

    [dom.openSheet, dom.openSheetCta].forEach((button) => {
      button.addEventListener('click', () => {
        // The 15-day list and chart are rebuilt lazily now, so paint them
        // right before the sheet becomes visible.
        renderForecastRows(dom.forecastListFull, 15, true);
        renderChart();
        updateSheetMeta();
        openDialog(dom.sheet);
      });
    });

    if (dom.closeSheet) {
      dom.closeSheet.addEventListener('click', () => {
        closeSheetAnimated();
      });
      // Fire on pointerdown as well: Chromium waits ~35ms before dispatching
      // click on touch, which made closing feel slow.
      dom.closeSheet.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        closeSheetAnimated();
      });
    }

    if (dom.sheet) {
      dom.sheet.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeSheetAnimated();
      });
    }

    const dialogs = [
      dom.destinations,
      dom.sheet,
      dom.scienceDialog,
      $('#space-dialog'),
      $('#station-editor-dialog'),
      $('#settings-dialog')
    ].filter(Boolean);

    dialogs.forEach((dialog) => {
      dialog.addEventListener('close', syncLock);
      dialog.addEventListener('click', (event) => {
        if (event.target === dialog) closeDialog(dialog);
      });
    });

    document.addEventListener('keydown', (event) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (document.querySelector('dialog[open]')) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      const direction = event.key === 'ArrowRight' ? 1 : -1;
      const next =
        LOCATIONS[(state.index + direction + LOCATIONS.length) % LOCATIONS.length];
      selectLocation(next.id);
    });

    window.addEventListener('hashchange', () => {
      const id = window.location.hash.replace('#', '');
      if (!id || id === currentLocation().id) return;
      if (LOCATIONS.some((location) => location.id === id)) {
        selectLocation(id, { skipHash: true });
      }
    });

    let swipeStart = null;
    const hero = $('#hero');
    hero.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      swipeStart = { x: event.clientX, y: event.clientY };
    });
    hero.addEventListener('pointerup', (event) => {
      if (!swipeStart) return;
      const dx = event.clientX - swipeStart.x;
      const dy = event.clientY - swipeStart.y;
      swipeStart = null;
      if (document.querySelector('dialog[open]')) return;
      if (Math.abs(dx) < 58 || Math.abs(dx) < Math.abs(dy) * 1.4) return;
      const direction = dx < 0 ? 1 : -1;
      const next =
        LOCATIONS[(state.index + direction + LOCATIONS.length) % LOCATIONS.length];
      selectLocation(next.id);
    });
    hero.addEventListener('pointercancel', () => {
      swipeStart = null;
    });

    let resizeTimer = null;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(() => {
        if (state.panelView === 'list') measureListHeight();
        if (state.panelView === 'chart') renderPanelChart();
        if (dom.panelBody && state.listHeight) {
          dom.panelBody.style.minHeight = `${state.listHeight}px`;
        }
      }, 200);
    });

    bindWindowControls();
    bindAndroidBridge();

    document.addEventListener('xeno:language-changed', () => {
      rebuildLocations();
      updateUnitUI();
      renderDestinationCards();
      if (window.XenoStationEditor) window.XenoStationEditor.refresh();
      updateAll({ skipHash: true });
      const location = displayLocation(currentLocation());
      if (dom.livePillText) {
        dom.livePillText.textContent = window.XenoI18n
          ? window.XenoI18n.t(location.real ? 'live.real' : 'live.sim')
          : dom.livePillText.textContent;
      }
    });

    document.addEventListener('xeno:stations-changed', () => {
      const id = currentLocation() ? currentLocation().id : null;
      rebuildLocations();
      const found = id
        ? LOCATIONS.findIndex((location) => location.id === id)
        : -1;
      state.index = found >= 0 ? found : 0;
      renderDots();
      renderDestinationCards();
      if (window.XenoStationEditor) window.XenoStationEditor.refresh();
      renderCustomSummary();
      updateAll({ skipHash: true });
      showToast(
        window.XenoI18n
          ? window.XenoI18n.t('toast.stationsUpdated')
          : '观测站已更新'
      );
    });

    document.addEventListener('xeno:settings-changed', () => {
      state.real = null;
      state.realError = null;
      updateAll({ skipHash: true });
      loadRealWeather(true).then((ok) => {
        updateAll({ skipHash: true });
        if (ok === null) return;
        const reason =
          state.realError && state.realError.message
            ? state.realError.message
            : '';
        document.dispatchEvent(
          new CustomEvent('xeno:weather-status', {
            detail: {
              ok,
              status: state.realStatus,
              message: reason,
              provider: providerInfo().name
            }
          })
        );
        if (ok === false && currentLocation().id === 'earth' && reason) {
          showToast(`真实天气失败：${reason}`);
        }
      });
    });
  }

  function readInitialState() {
    const hash = window.location.hash.replace('#', '');
    const index = LOCATIONS.findIndex((location) => location.id === hash);
    if (index >= 0) state.index = index;

    try {
      const storedUnit = window.localStorage.getItem('xeno-unit');
      if (storedUnit && UNITS[storedUnit]) state.unit = storedUnit;
    } catch (error) {
      /* Storage can be unavailable on file:// or private windows. */
    }
  }

  function bindWindowControls() {
    if (!dom.windowControls) return;
    const controls = dom.windowControls;
    const home = controls.parentElement;
    const homeAnchor = controls.nextSibling;

    // Modal dialogs live in the browser's top layer, above the topbar's fixed
    // controls. Keep the real controls with the topmost standard dialog so the
    // four window buttons stay reachable (and keep their cover/reveal
    // behaviour) on settings, the dossier, the observatory picker and other
    // dialogs. The full-screen viewing/space preview brings its own chrome, so
    // it is deliberately excluded.
    function syncControlsLayer() {
      const dialogs = Array.from(
        document.querySelectorAll('dialog[open]:not(.space-dialog)')
      );
      const top = dialogs.length ? dialogs[dialogs.length - 1] : null;
      const target = top || home;
      if (controls.parentElement !== target) {
        if (target === home) {
          home.insertBefore(
            controls,
            homeAnchor && homeAnchor.parentNode === home ? homeAnchor : null
          );
        } else {
          target.insertBefore(controls, target.firstChild);
        }
        controls.classList.remove('is-visible');
      }
      controls.classList.toggle('window-controls--in-dialog', Boolean(top));
    }

    syncControlsLayer();
    const layerObserver = new MutationObserver(syncControlsLayer);
    layerObserver.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['open'],
      childList: true
    });

    // The buttons only appear while the pointer is over the top-right corner,
    // and they hide again on any window resize (maximise / restore).
    const show = () => controls.classList.add('is-visible');
    const hide = () => controls.classList.remove('is-visible');
    controls.addEventListener('pointerenter', show);
    controls.addEventListener('pointerleave', hide);
    controls.addEventListener('focusin', show);
    controls.addEventListener('focusout', hide);
    window.addEventListener('resize', hide);
    window.addEventListener('blur', hide);

    if (!window.xenoWindow) return;
    controls.hidden = false;
    dom.body.classList.add('is-desktop');
    const min = $('#win-min');
    const max = $('#win-max');
    const close = $('#win-close');
    if (min) {
      min.addEventListener('click', () => {
        hide();
        window.xenoWindow.minimize();
      });
    }
    if (max) {
      max.addEventListener('click', () => {
        hide();
        window.xenoWindow.toggleMaximize();
      });
    }
    const full = $('#win-full');
    const setFullscreenState = (on) => {
      document.body.classList.toggle('is-fullscreen', Boolean(on));
      if (full) {
        full.setAttribute('title', on ? '退出全屏' : '全屏');
        full.setAttribute('aria-label', on ? '退出全屏' : '全屏');
      }
    };
    if (full) {
      full.addEventListener('click', () => {
        hide();
        window.xenoWindow.toggleFullscreen().then(setFullscreenState);
      });
    }
    if (window.xenoWindow && window.xenoWindow.onFullscreenChanged) {
      window.xenoWindow.onFullscreenChanged(setFullscreenState);
    }
    if (close) close.addEventListener('click', () => window.xenoWindow.close());
  }


  function closeSheetAnimated() {
    if (!dom.sheet || !dom.sheet.open) return;
    if (dom.sheet.classList.contains('is-closing')) return;
    dom.sheet.classList.add('is-closing');
    let finished = false;
    const done = () => {
      if (finished) return;
      finished = true;
      dom.sheet.classList.remove('is-closing');
      if (dom.sheet.open) dom.sheet.close();
    };
    dom.sheet.addEventListener('animationend', done, { once: true });
    window.setTimeout(done, 190);
  }

  function bindSheetDrag() {
    if (!dom.sheet) return;
    const grab = dom.sheet.querySelector('.sheet__grab');
    if (!grab) return;
    let startY = 0;
    let dy = 0;
    let pointerId = null;

    const begin = (event) => {
      if (!dom.sheet.open) return;
      pointerId = event.pointerId;
      startY = event.clientY;
      dy = 0;
      dom.sheet.classList.add('is-dragging');
      try {
        grab.setPointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }
      if (event.cancelable) event.preventDefault();
    };

    const move = (event) => {
      if (pointerId === null || event.pointerId !== pointerId) return;
      dy = Math.max(0, event.clientY - startY);
      dom.sheet.style.transform = `translateY(${dy}px)`;
    };

    const end = (event) => {
      if (pointerId === null) return;
      if (event && event.pointerId !== pointerId) return;
      const height = dom.sheet.getBoundingClientRect().height || 500;
      const shouldClose = dy > Math.max(80, height * 0.16);
      dom.sheet.classList.remove('is-dragging');
      dom.sheet.style.transform = '';
      if (shouldClose) closeDialog(dom.sheet);
      try {
        grab.releasePointerCapture(pointerId);
      } catch (error) {
        /* ignore */
      }
      pointerId = null;
      dy = 0;
    };

    grab.addEventListener('pointerdown', begin);
    grab.addEventListener('pointermove', move);
    grab.addEventListener('pointerup', end);
    grab.addEventListener('pointercancel', end);
  }

  // A window left open from noon to night kept the daytime payload, so the
  // Earth scene stayed bright. Refresh periodically and whenever the app comes
  // back to the foreground.
  const REAL_WEATHER_TICK = 10 * 60 * 1000;
  const DAY_NIGHT_TICK = 5 * 60 * 1000;
  function startClockTick() {
    window.setInterval(() => {
      if (!dom.localTime) return;
      dom.localTime.textContent = `${translateKey('hero.local', '')} ${regionClockText()}`.trim();
    }, 30 * 1000);
  }

  function startRealWeatherClock() {
    window.setInterval(() => {
      const settings = realSettings();
      if (!settings.realWeather || !settings.location) return;
      if (document.hidden) return;
      loadRealWeather(false).then((ok) => {
        if (ok) updateAll({ skipHash: true });
      });
    }, REAL_WEATHER_TICK);

    let lastDay = localIsDay();
    window.setInterval(() => {
      const now = localIsDay();
      if (now === lastDay) return;
      lastDay = now;
      updateAll({ skipHash: true });
    }, DAY_NIGHT_TICK);

    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      const settings = realSettings();
      if (!settings.realWeather || !settings.location) return;
      const stale =
        !state.real || Date.now() - state.real.updatedAt >= 10 * 60 * 1000;
      if (!stale) return;
      loadRealWeather(false).then((ok) => {
        if (ok) updateAll({ skipHash: true });
      });
    });
  }

  function bindAndroidBridge() {
    if (!window.xenoAndroid) return;
    const sync = () => {
      try {
        window.xenoAndroid.setDialogOpen(Boolean(document.querySelector('dialog[open]')));
      } catch (error) {
        /* ignore */
      }
    };
    const observer = new MutationObserver(sync);
    observer.observe(document.body, {
      subtree: true,
      attributes: true,
      attributeFilter: ['open']
    });
    sync();
    window.__xenoCloseTopDialog = () => {
      const dialogs = Array.from(document.querySelectorAll('dialog[open]'));
      const top = dialogs[dialogs.length - 1];
      if (!top) return false;
      top.close();
      sync();
      return true;
    };
  }
  function init() {
    if (window.XenoI18n) window.XenoI18n.init();
    rebuildLocations();
    readInitialState();
    renderDots();
    renderDestinationCards();
    renderCustomSummary();

    if (window.XenoSky && dom.canvas) {
      state.sky = new window.XenoSky(dom.canvas);
      window.__xenoSky = state.sky;
      // Pause the backdrop canvas while the page moves, resume when it settles.
      let scrollTimer = null;
      const onScroll = () => {
        if (state.sky) state.sky.setReason('scroll', true);
        dom.body.classList.add('is-scrolling');
        window.clearTimeout(scrollTimer);
        scrollTimer = window.setTimeout(() => {
          if (state.sky) state.sky.setReason('scroll', false);
          dom.body.classList.remove('is-scrolling');
        }, 140);
      };
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    // The sky / sun / clouds move to one WebGL pass when WebGL is available.
    // Terrain, the orb, the plume and the vignette stay CSS: they are cheap and
    // reproducing them exactly in GLSL would risk the look for no real win.
    let sceneGpuEnabled = true;
    try {
      sceneGpuEnabled = window.localStorage.getItem('xeno.scene.gpu') !== '0';
    } catch (error) {
      sceneGpuEnabled = true;
    }
    if (sceneGpuEnabled && window.XenoSceneGL && dom.sceneGl) {
      try {
        state.sceneGl = window.XenoSceneGL.create(dom.sceneGl);
        window.__xenoSceneGL = state.sceneGl;
      } catch (error) {
        state.sceneGl = null;
      }
      if (state.sceneGl) {
        dom.body.classList.add('scene-gpu');
        // Opt-in diagnostics: `localStorage['xeno.debug'] = '1'` exposes the
        // renderer so the sun glide and frame state can be measured.
        try {
          if (window.localStorage.getItem('xeno.debug') === '1') {
            window.__xenoSceneGL = state.sceneGl;
          }
        } catch (error) {
          /* storage can be unavailable */
        }
        document.addEventListener('xeno:cover-changed', (event) => {
          if (!state.sceneGl) return;
          state.sceneGl.setCovered(Boolean(event.detail && event.detail.covered));
        });
      }
    }

    updateAll({ initial: true });
    bindEvents();
    syncLock();

    if (window.XenoPortrait) {
      window.XenoPortrait.init();
      // Selecting a picture updates the home scene without a full re-render.
      window.XenoPortrait.subscribe(() =>
        window.XenoPortrait.syncStage(currentLocation())
      );
    }
    if (window.XenoStationEditor) window.XenoStationEditor.init();
    if (window.XenoSettings) window.XenoSettings.init();

    const settings = realSettings();
    if (
      currentLocation().id === 'earth' &&
      settings.realWeather &&
      settings.location
    ) {
      loadRealWeather(false).then((ok) => {
        if (ok) updateAll({ skipHash: true });
      });
    }

    startRealWeatherClock();
    startClockTick();

    window.setTimeout(() => {
      dom.body.classList.remove('is-entering');
    }, 1250);

    window.setTimeout(() => {
      if (!dom.splash) return;
      dom.splash.classList.add('is-hidden');
      window.setTimeout(() => {
        if (dom.splash && dom.splash.parentNode) {
          dom.splash.parentNode.removeChild(dom.splash);
        }
        dom.splash = null;
      }, 700);
    }, prefersReducedMotion ? 500 : 1500);
  }

window.XenoApp = {
  selectLocation,
  currentId: () => (currentLocation() ? currentLocation().id : ''),
  refresh: () => updateAll({ skipHash: true }),
    showToast,
    // Video portraits pause the particle loop; images keep it.
    setVideoAtmosphere: (on) => {
      if (state.sky) state.sky.setReason('video', Boolean(on));
    },
    debug: () => ({
      status: state.realStatus,
      fetching: state.realFetching,
      hasReal: Boolean(state.real),
      error: state.realError ? String(state.realError.message || state.realError) : null,
      provider: realSettings().provider,
      credentials: realSettings().credentials,
      location: realSettings().location
    }),
    rebuildLocations: () => {
      rebuildLocations();
      renderDots();
      renderDestinationCards();
    }
  };

  init();
})();
