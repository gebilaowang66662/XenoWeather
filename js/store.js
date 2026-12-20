/* XenoWeather — persistence for station order, custom stations and settings. */

(function () {
  'use strict';

  const ORDER_KEY = 'xeno-order-v2';
  const CUSTOM_KEY = 'xeno-custom-v1';
  const SETTINGS_KEY = 'xeno-settings-v1';

  const DEFAULT_ORDER = [
    'sun',
    'mercury',
    'venus',
    'earth',
    'moon',
    'mars',
    'io',
    'jupiter',
    'europa',
    'saturn',
    'titan',
    'enceladus',
    'uranus',
    'neptune',
    'pluto'
  ];

  const DEFAULT_SETTINGS = {
    v: 2,
    realWeather: false,
    location: null,
    savedLocations: [],
    quality: { preset: 'medium', dpr: 1, fps: 24, idle: true },
    provider: 'open-meteo',
    credentials: {},
    language: 'zh',
    lastSync: 0
  };

  function read(key, fallback) {
    try {
      const raw = window.localStorage.getItem(key);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return parsed === null || parsed === undefined ? fallback : parsed;
    } catch (error) {
      return fallback;
    }
  }

  function write(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (error) {
      return false;
    }
  }

  function getOrder() {
    const list = read(ORDER_KEY, []);
    return Array.isArray(list) ? list.filter((id) => typeof id === 'string') : [];
  }

  function setOrder(ids) {
    write(ORDER_KEY, ids);
  }

  function resetOrder() {
    write(ORDER_KEY, []);
  }

  function getCustom() {
    const list = read(CUSTOM_KEY, []);
    if (!Array.isArray(list)) return [];
    const schema = window.XenoSchema;
    return list
      .filter((item) => item && item.id)
      .map((item) =>
        schema && schema.migrateStation ? schema.migrateStation(item) : item
      );
  }

  function saveCustom(list) {
    write(CUSTOM_KEY, list);
  }

  function getSettings() {
    const stored = read(SETTINGS_KEY, {});
    const schema = window.XenoSchema;
    const migrated =
      schema && schema.migrateSettings
        ? schema.migrateSettings(stored)
        : stored;
    const merged = Object.assign({}, DEFAULT_SETTINGS);
    if (migrated && typeof migrated === 'object') {
      Object.keys(DEFAULT_SETTINGS).forEach((key) => {
        if (migrated[key] !== undefined) merged[key] = migrated[key];
      });
      if (!merged.credentials || typeof merged.credentials !== 'object') {
        merged.credentials = {};
      }
      merged.v = schema ? schema.SETTINGS_VERSION : migrated.v || 2;
    }
    return merged;
  }

  function saveSettings(patch) {
    const next = Object.assign(getSettings(), patch);
    write(SETTINGS_KEY, next);
    return next;
  }

  function customId() {
    return `custom-${Date.now().toString(36)}${Math.random()
      .toString(36)
      .slice(2, 6)}`;
  }

  const DEFAULT_THEME = {
    top: '#152238',
    mid: '#3a6a92',
    low: '#b8d8e8',
    horizon: '#0d1a24',
    accent: '#9fe0ff',
    accent2: '#5db6d8'
  };

  // The scene orb is hidden unless the theme carries a size and an opacity;
  // built-in stations set those in their palettes, custom ones need a map.
  const ORB_PRESETS = {
    none: { size: '0vmax', opacity: 0 },
    smooth: { size: '58vmax', opacity: 0.4 },
    bands: { size: '62vmax', opacity: 0.42 },
    ringed: { size: '56vmax', opacity: 0.4 }
  };
  // Language for the fallback copy (the dossier text is otherwise data-file
  // Chinese translated by XenoSceneI18n).
  function isEnglish() {
    return Boolean(
      window.XenoI18n &&
        typeof window.XenoI18n.get === 'function' &&
        window.XenoI18n.get() === 'en'
    );
  }

  // Weighted pool for the 15-day forecast: each weather occupies slots in
  // proportion to its chance (the forecast picks uniformly from the pool).
  function buildPool(condition, weatherList, item) {
    const entries = weatherList.slice();
    if (!entries.length) {
      return [
        condition,
        { label: '薄云', icon: 'clouds' },
        { label: '晴', icon: 'clear' },
        { label: '薄雾', icon: 'haze' },
        {
          label: item.secondaryCondition || '弱风',
          icon: item.secondaryIcon || 'calm'
        }
      ];
    }
    if (entries.length === 1) {
      return [{ label: entries[0].label, icon: entries[0].icon || 'clouds' }];
    }
    const slots = 10;
    const total = entries.reduce(
      (sum, entry) => sum + (Number(entry.chance) || 0),
      0
    );
    const pool = [];
    entries.forEach((entry, index) => {
      const share =
        total > 0
          ? (Number(entry.chance) || 0) / total
          : 1 / entries.length;
      const count = Math.max(
        index === 0 ? 1 : 1,
        Math.round(share * slots)
      );
      for (let i = 0; i < count; i += 1) {
        pool.push({ label: entry.label, icon: entry.icon || 'clouds' });
      }
    });
    return pool.length ? pool : [{ label: condition.label, icon: condition.icon }];
  }

  function customToLocation(item) {
    const typeDef =
      window.XenoBodyTypes && window.XenoBodyTypes.byId
        ? window.XenoBodyTypes.byId(item.type || 'planet')
        : null;
    const preset = (typeDef && typeDef.preset) || {};
    // A custom orb colour tints the sky body; without one the theme derives it.
    const orbBase = (item.colors && item.colors.orb) || null;
    const atmosphereList = (() => {
      if (Array.isArray(item.atmosphere)) return item.atmosphere;
      if (typeof item.atmosphere !== 'string' || !item.atmosphere.trim()) return [];
      return item.atmosphere
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          // The escaped slashes in the old pattern matched a literal "\s", so
          // "氮 78" never parsed and every custom atmosphere row showed 0%.
          const match = part.match(/^(.+?)\s*([\d.]+)\s*%?$/);
          return match
            ? { label: match[1], value: Number(match[2]) }
            : { label: part, value: 0 };
        });
    })();
    const theme = window.XenoTheme.buildTheme({
      top: item.colors?.top || DEFAULT_THEME.top,
      mid: item.colors?.mid || DEFAULT_THEME.mid,
      low: item.colors?.low || DEFAULT_THEME.low,
      horizon: item.colors?.horizon || DEFAULT_THEME.horizon,
      accent: item.colors?.accent || DEFAULT_THEME.accent,
      accent2: item.colors?.accent2 || DEFAULT_THEME.accent2,
      sunSize: preset.sunSize || '14vmax',
      orbOpacity: ORB_PRESETS[item.orb || 'none'].opacity,
      orbA: orbBase ? window.XenoTheme.lighten(orbBase, 0.18) : undefined,
      orbB: orbBase || undefined,
      orbC: orbBase ? window.XenoTheme.darken(orbBase, 0.35) : undefined,
      orbSize: ORB_PRESETS[item.orb || 'none'].size,
      sunX: preset.sunX || '82%',
      sunY: preset.sunY || '14%',
      sunOpacity: preset.sunOpacity === undefined ? 0.5 : preset.sunOpacity
    });

    // A station may carry a list of weather tags; the first one is the current
    // weather. Older records only have the single condition fields.
    const rawWeather = Array.isArray(item.weather)
      ? item.weather.filter((entry) => entry && entry.label)
      : [];
    // Weather tags can carry a season (month-day window); only the tags in
    // season count for today. Events use the same rule via weather-tags.js.
    const weatherList =
      window.XenoWeatherTags && window.XenoWeatherTags.active
        ? window.XenoWeatherTags.active(rawWeather, new Date())
        : rawWeather;
    const primary = weatherList[0];
    const condition = {
      label: (primary && primary.label) || item.condition || '自定义天气',
      icon: (primary && primary.icon) || item.icon || 'clouds',
      detail:
        (primary && primary.detail) || item.conditionDetail || '自定义观测'
    };

    const temp = Number.isFinite(Number(item.temp)) ? Number(item.temp) : 12;
    const high = Number.isFinite(Number(item.high)) ? Number(item.high) : temp + 4;
    const low = Number.isFinite(Number(item.low)) ? Number(item.low) : temp - 6;

    return {
      id: item.id,
      custom: true,
      planet: item.planet || '自定义天体',
      planetEn: item.planetEn || 'CUSTOM',
      site: item.site || '自定义观测站',
      siteEn: item.siteEn || 'CUSTOM STATION',
      coords: item.coords || '00.0°N · 000.0°E',
      localTime: item.localTime || '12:00',
      temp,
      high,
      low,
      condition,
      pool: buildPool(condition, weatherList, item),
      pressure: item.pressure || '1.0 bar',
      wind: item.wind || '8 km/h',
      visibility: item.visibility || '20 km',
      gravity: item.gravity || '1.0 g',
      daylight: item.daylight || '24 小时',
      atmosphere: atmosphereList,
      fact: item.fact || '这是一座由观测者自己定义的虚构观测站。',
      summary: item.summary || '自定义观测站正在记录本地天气。',
      alert: {
        title:
          item.alertTitle ||
          (isEnglish() ? 'Custom observation notice' : '自定义观测提示'),
        detail:
          item.alertDetail ||
          (isEnglish()
            ? 'Data comes from your local custom settings'
            : '数据来自本地自定义设置')
      },
      effect: (primary && primary.effect) || item.effect || 'clouds',
      terrain: item.terrain || 'mountains',
      orb: item.orb || 'none',
      stars:
        item.stars === undefined
          ? preset.stars === undefined
            ? 0.3
            : Number(preset.stars)
          : Number(item.stars),
      atmosphereText:
        typeof item.atmosphere === 'string' ? item.atmosphere : '',
      bodyType: (typeDef && typeDef.id) || 'planet',
      bodyLabel: typeDef ? typeDef.zh : '行星',
      bodyLabelEn: typeDef ? typeDef.en : 'Planet',
      bodyData: item.data && typeof item.data === 'object' ? item.data : {},
      theme,
      science: item.science || null
    };
  }

  // A stable per-day offset, seeded by the body and the local date: the same
  // day always shows the same numbers, the next day moves them a little.
  function hashSeed(text) {
    let h = 1779033703 ^ String(text).length;
    for (let i = 0; i < String(text).length; i += 1) {
      h = Math.imul(h ^ String(text).charCodeAt(i), 3432918353);
      h = (h << 13) | (h >>> 19);
    }
    return h >>> 0;
  }

  function seededUnit(seed) {
    let t = seed + 0x6d2b79f5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  // Absolute swing in degrees. Earth is excluded: its numbers come from the
  // live weather provider and must not be faked.
  const TEMP_SWING = {
    sun: 12,
    mercury: 14,
    venus: 6,
    earth: 0,
    mars: 8,
    jupiter: 4,
    saturn: 4,
    uranus: 4,
    neptune: 4,
    pluto: 6,
    titan: 10,
    europa: 10
  };

  function dailyTemperatureOffset(location) {
    // Built-in bodies are matched by planet name before their id is assigned.
    const raw = String(location.id || location.planet || '').toLowerCase();
    const id = String(location.id || '').toLowerCase();
    if (!raw) return 0;
    if (id === 'earth' || raw === 'earth' || raw === '地球') return 0;
    const key = id || raw;
    const swing =
      TEMP_SWING[key] !== undefined
        ? TEMP_SWING[key]
        : location.custom
          ? 10
          : 6;
    if (!swing) return 0;
    const now = new Date();
    const day =
      now.getFullYear() +
      '-' +
      String(now.getMonth() + 1).padStart(2, '0') +
      '-' +
      String(now.getDate()).padStart(2, '0');
    const unit = seededUnit(hashSeed(key + '|' + day));
    return (unit - 0.5) * 2 * swing;
  }

  function withDailyTemperature(location) {
    const offset = dailyTemperatureOffset(location);
    if (!offset) return location;
    const base = Number(location.temp);
    if (!Number.isFinite(base)) return location;
    const round = (value) => Math.round(value);
    const temp = round(base + offset);
    const high = Number.isFinite(Number(location.high))
      ? round(Number(location.high) + offset)
      : round(base + Math.abs(offset) + 4);
    const low = Number.isFinite(Number(location.low))
      ? round(Number(location.low) + offset)
      : round(base - Math.abs(offset) - 4);
    return Object.assign({}, location, {
      temp,
      high: Math.max(high, temp),
      low: Math.min(low, temp)
    });
  }

  function buildLocations(builtin) {
    const customs = getCustom().map(customToLocation);
    const all = builtin.concat(customs);
    const stored = getOrder();
    const order = stored.length ? stored : DEFAULT_ORDER;
    const map = new Map();
    all.forEach((location) => map.set(location.id, location));
    const ordered = [];
    order.forEach((id) => {
      const location = map.get(id);
      if (location) {
        ordered.push(location);
        map.delete(id);
      }
    });
    map.forEach((location) => ordered.push(location));
    return ordered.map(withDailyTemperature).map((location) =>
      location.custom ||
      !window.XenoEvents ||
      typeof window.XenoEvents.apply !== 'function'
        ? location
        : window.XenoEvents.apply(location)
    );
  }

  function moveStation(orderedIds, id, direction) {
    const list = orderedIds.slice();
    const index = list.indexOf(id);
    if (index < 0) return list;
    const next = index + direction;
    if (next < 0 || next >= list.length) return list;
    list[index] = list[next];
    list[next] = id;
    return list;
  }

  // ---------------------------------------------------------------
  // Saved places: a small list of observation points the user keeps.
  // ---------------------------------------------------------------

  function placeKey(place) {
    if (!place || !Number.isFinite(Number(place.lat)) || !Number.isFinite(Number(place.lon))) {
      return '';
    }
    return Number(place.lat).toFixed(3) + ',' + Number(place.lon).toFixed(3);
  }

  function getSavedLocations() {
    const stored = getSettings().savedLocations;
    return Array.isArray(stored) ? stored.filter((item) => item && placeKey(item)) : [];
  }

  function saveLocation(place) {
    const key = placeKey(place);
    if (!key) return getSavedLocations();
    const list = getSavedLocations();
    const existing = list.findIndex((item) => placeKey(item) === key);
    const entry = Object.assign({}, place, { key });
    if (existing >= 0) list[existing] = Object.assign(list[existing], entry);
    else list.push(entry);
    saveSettings({ savedLocations: list });
    return list;
  }

  function removeSavedLocation(key) {
    const list = getSavedLocations().filter((item) => item.key !== key);
    saveSettings({ savedLocations: list });
    return list;
  }

  function renameSavedLocation(key, alias) {
    const list = getSavedLocations().map((item) =>
      item.key === key ? Object.assign({}, item, { alias: String(alias || '') }) : item
    );
    saveSettings({ savedLocations: list });
    return list;
  }

  window.XenoStore = {
    getSavedLocations,
    saveLocation,
    removeSavedLocation,
    renameSavedLocation,
    getOrder,
    setOrder,
    resetOrder,
    moveStation,
    getCustom,
    saveCustom,
    getSettings,
    saveSettings,
    customId,
    customToLocation,
    buildLocations,
    DEFAULT_THEME
  };
})();
