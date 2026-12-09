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
    realWeather: false,
    location: null,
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
    return Array.isArray(list) ? list.filter((item) => item && item.id) : [];
  }

  function saveCustom(list) {
    write(CUSTOM_KEY, list);
  }

  function getSettings() {
    const stored = read(SETTINGS_KEY, {});
    const merged = Object.assign({}, DEFAULT_SETTINGS);
    if (stored && typeof stored === 'object') {
      Object.keys(DEFAULT_SETTINGS).forEach((key) => {
        if (stored[key] !== undefined) merged[key] = stored[key];
      });
      if (!merged.credentials || typeof merged.credentials !== 'object') {
        merged.credentials = {};
      }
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
          const match = part.match(/^(.+?)\\s+([\\d.]+)\\s*%?$/);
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

    const condition = {
      label: item.condition || '自定义天气',
      icon: item.icon || 'clouds',
      detail: item.conditionDetail || '自定义观测'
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
      pool: [
        condition,
        { label: '薄云', icon: 'clouds' },
        { label: '晴', icon: 'clear' },
        { label: '薄雾', icon: 'haze' },
        { label: item.secondaryCondition || '弱风', icon: item.secondaryIcon || 'calm' }
      ],
      pressure: item.pressure || '1.0 bar',
      wind: item.wind || '8 km/h',
      visibility: item.visibility || '20 km',
      gravity: item.gravity || '1.0 g',
      daylight: item.daylight || '24 小时',
      atmosphere: atmosphereList,
      fact: item.fact || '这是一座由观测者自己定义的虚构观测站。',
      summary: item.summary || '自定义观测站正在记录本地天气。',
      alert: {
        title: item.alertTitle || '自定义观测提示',
        detail: item.alertDetail || '数据来自本地自定义设置'
      },
      effect: item.effect || 'clouds',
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
    return ordered;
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

  window.XenoStore = {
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
