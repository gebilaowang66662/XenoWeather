/* XenoWeather — shared weather-tag helper.
   A "weather tag" is the single unit both station weather lists and the event
   scripts are built from:

     { label, icon, detail, effect, window, chance, season }

   `season` is optional and turns a tag into a date-windowed one:
     { start: [month, day], end: [month, day] }   (inclusive, may wrap the year)

   Events (js/events.js) are simply station-wide bundles of these tags with a
   season, so the forecast and the event system agree on one shape. */

(function () {
  'use strict';

  function isEnglish() {
    return Boolean(window.XenoSceneI18n && window.XenoSceneI18n.isEnglish());
  }

  function dayOfMonth(year, month) {
    return new Date(year, month, 0).getDate();
  }

  function dateKey(month, day) {
    return month * 100 + day;
  }

  function parsePoint(value) {
    if (Array.isArray(value) && value.length >= 2) {
      return [Number(value[0]), Number(value[1] || 1)];
    }
    if (typeof value === 'string') {
      const parts = value.split('-');
      if (parts.length === 2) {
        return [Number(parts[0]), Number(parts[1] || 1)];
      }
    }
    if (value && typeof value === 'object') {
      return parsePoint([value.month, value.day]);
    }
    return null;
  }

  function normalizeSeason(season) {
    if (!season || typeof season !== 'object') return null;
    const start = parsePoint(season.start || season.from);
    const end = parsePoint(season.end || season.to);
    if (!start || !end) return null;
    const sm = Math.min(12, Math.max(1, Number(start[0]) || 1));
    const em = Math.min(12, Math.max(1, Number(end[0]) || 12));
    const sd = Math.min(31, Math.max(1, Number(start[1]) || 1));
    const ed = Math.min(31, Math.max(1, Number(end[1]) || dayOfMonth(2024, em)));
    return { start: [sm, sd], end: [em, ed] };
  }

  // Month-level window used by the station editor (start of month .. end of month).
  function monthRange(fromMonth, toMonth) {
    const from = Math.min(12, Math.max(1, Number(fromMonth)));
    const to = Math.min(12, Math.max(1, Number(toMonth)));
    if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
    return { start: [from, 1], end: [to, dayOfMonth(2024, to)] };
  }

  function monthOf(season) {
    const normalized = normalizeSeason(season);
    if (!normalized) return null;
    return { from: normalized.start[0], to: normalized.end[0] };
  }

  function inSeason(season, date) {
    const normalized = normalizeSeason(season);
    if (!normalized) return true;
    const when = date instanceof Date ? date : new Date();
    const current = dateKey(when.getMonth() + 1, when.getDate());
    const start = dateKey(normalized.start[0], normalized.start[1]);
    const end = dateKey(normalized.end[0], normalized.end[1]);
    if (start <= end) return current >= start && current <= end;
    // A window such as November–February wraps around New Year.
    return current >= start || current <= end;
  }

  function active(tags, date) {
    const list = (Array.isArray(tags) ? tags : []).filter(
      (tag) => tag && tag.label
    );
    if (!list.length) return [];
    const when = date instanceof Date ? date : new Date();
    const filtered = list.filter((tag) => inSeason(tag.season, when));
    // If everything is out of season keep the list so a station never goes
    // weather-less because of a bad edit.
    return filtered.length ? filtered : list;
  }

  function normalizeTag(tag) {
    const source = tag && typeof tag === 'object' ? tag : {};
    return Object.assign({}, source, {
      season: normalizeSeason(source.season)
    });
  }

  window.XenoWeatherTags = {
    inSeason,
    active,
    normalizeSeason,
    normalizeTag,
    monthRange,
    monthOf,
    isEnglish
  };
})();
