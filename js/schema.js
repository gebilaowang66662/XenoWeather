/* XenoWeather — storage schema and migrations.
   Saved settings and custom stations are plain JSON in localStorage, so every
   record carries a version. New fields (custom icons, weather seasons, event
   tags, …) bump the version and old records are upgraded on read or import.
   Nothing here touches the DOM; callers pass plain objects in and get plain
   objects out. */

(function () {
  'use strict';

  const SETTINGS_VERSION = 2;
  const STATION_VERSION = 2;

  function isEnglish() {
    return Boolean(window.XenoSceneI18n && window.XenoSceneI18n.isEnglish());
  }

  function migrateWeatherTag(tag) {
    if (!tag || typeof tag !== 'object') return null;
    const label = String(tag.label || '').trim().slice(0, 16);
    if (!label) return null;
    const next = Object.assign({}, tag, { label });
    if (!next.icon) next.icon = 'clouds';
    if (!next.effect) next.effect = 'clouds';
    if (typeof next.detail !== 'string') next.detail = '';
    if (['all', 'day', 'night', 'dawn', 'dusk'].indexOf(next.window) < 0) {
      next.window = 'all';
    }
    const chance = Number(next.chance);
    next.chance = Number.isFinite(chance)
      ? Math.max(0, Math.min(100, chance))
      : 30;
    if (window.XenoWeatherTags && window.XenoWeatherTags.normalizeSeason) {
      next.season = window.XenoWeatherTags.normalizeSeason(next.season);
    }
    return next;
  }

  function weatherFromLegacy(item) {
    const list = [];
    if (item.condition) {
      list.push({
        label: item.condition,
        icon: item.icon || 'clouds',
        detail: item.conditionDetail || '',
        effect: item.effect || 'clouds',
        chance: 60,
        window: 'all'
      });
    }
    if (item.secondaryCondition) {
      list.push({
        label: item.secondaryCondition,
        icon: item.secondaryIcon || 'calm',
        detail: '',
        effect: item.effect || 'clouds',
        chance: 25,
        window: 'all'
      });
    }
    return list;
  }

  function migrateStation(item) {
    if (!item || typeof item !== 'object') return item;
    const station = Object.assign({}, item);
    if (!station.v) station.v = 1;
    let weather = Array.isArray(station.weather) ? station.weather : [];
    if (station.v < 2) {
      weather = weather.map(migrateWeatherTag).filter(Boolean);
      if (!weather.length) {
        weather = weatherFromLegacy(station)
          .map(migrateWeatherTag)
          .filter(Boolean);
      }
      station.weather = weather;
      station.v = STATION_VERSION;
    } else {
      station.weather = weather.map(migrateWeatherTag).filter(Boolean);
    }
    return station;
  }

  function migrateSettings(stored) {
    const next = Object.assign(
      {},
      stored && typeof stored === 'object' ? stored : {}
    );
    if (!next.v) next.v = 1;
    if (next.v < 2) {
      if (!Array.isArray(next.savedLocations)) next.savedLocations = [];
      if (!next.quality || typeof next.quality !== 'object') {
        next.quality = { preset: 'medium', dpr: 1, fps: 24, idle: true };
      }
      if (!next.credentials || typeof next.credentials !== 'object') {
        next.credentials = {};
      }
      if (!next.provider) next.provider = 'open-meteo';
      if (next.language !== 'en') next.language = 'zh';
      next.v = SETTINGS_VERSION;
    }
    return next;
  }

  window.XenoSchema = {
    SETTINGS_VERSION,
    STATION_VERSION,
    migrateStation,
    migrateSettings,
    migrateWeatherTag,
    isEnglish
  };
})();
