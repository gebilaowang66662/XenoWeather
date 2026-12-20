/* XenoWeather — real weather for Earth.
   Providers: Open-Meteo (no key), QWeather 和风天气 (key),
   Caiyun 彩云天气 (key), OpenWeatherMap (key).
   All requests go straight from the browser to the provider. */

(function () {
  'use strict';

  const GEOCODE_URL = 'https://geocoding-api.open-meteo.com/v1/search';
  const OPEN_METEO_URL = 'https://api.open-meteo.com/v1/forecast';
  const OPEN_METEO_CUSTOMER = 'https://customer-api.open-meteo.com/v1/forecast';
  const OWM_URL = 'https://api.openweathermap.org/data/2.5';
  const QWEATHER_HOST = 'devapi.qweather.com';
  const CAIYUN_URL = 'https://api.caiyunapp.com/v2.6';

  const PROVIDERS = {
    'open-meteo': {
      id: 'open-meteo',
      name: 'Open-Meteo',
      needsKey: false,
      needsHost: false,
      maxDays: 16,
      note: '免费开放接口，无需注册。全球覆盖，数据来自 ECMWF、DWD 等模型。',
      noteEn:
        'Free and keyless. Worldwide coverage powered by the ECMWF, DWD and other models.',
      docs: 'https://open-meteo.com/'
    },
    qweather: {
      id: 'qweather',
      name: '和风天气',
      nameEn: 'QWeather',
      needsKey: true,
      needsHost: true,
      maxDays: 15,
      note: '国内数据更准。需在官网创建项目，复制 API Key 与专属 API Host。',
      noteEn:
        'Most accurate inside China. Create a project on the official site, then copy the API Key and your dedicated API Host.',
      docs: 'https://dev.qweather.com/'
    },
    caiyun: {
      id: 'caiyun',
      name: '彩云天气',
      nameEn: 'Caiyun',
      needsKey: true,
      needsHost: false,
      needsProxy: true,
      maxDays: 15,
      note: '国内分钟级降水。安卓版与桌面版内置原生请求，可直接连接；仅在浏览器里打开时需要填写代理地址。',
      noteEn:
        'Minute-level precipitation for China. The Android and desktop builds use a native request and connect directly; only the browser build needs a proxy.',
      docs: 'https://docs.caiyunapp.com/weather-api/start.html'
    },
    openweathermap: {
      id: 'openweathermap',
      name: 'OpenWeatherMap',
      needsKey: true,
      needsHost: true,
      maxDays: 5,
      note: '注册即可获得免费 Key；官方域名是 api.openweathermap.org，cn-api 子域并非官方。',
      noteEn:
        'A free key comes with registration. The official domain is api.openweathermap.org; the cn-api subdomain is not official.',
      docs: 'https://openweathermap.org/api'
    }
  };

  const CODES = {
    0: { label: '晴', icon: 'clear' },
    1: { label: '大部晴朗', icon: 'clear' },
    2: { label: '局部多云', icon: 'clouds' },
    3: { label: '阴', icon: 'clouds' },
    45: { label: '雾', icon: 'haze' },
    48: { label: '雾凇', icon: 'frost' },
    51: { label: '毛毛雨', icon: 'drizzle' },
    53: { label: '小雨', icon: 'drizzle' },
    55: { label: '密集毛毛雨', icon: 'drizzle' },
    56: { label: '冻毛毛雨', icon: 'sleet' },
    57: { label: '强冻毛毛雨', icon: 'sleet' },
    61: { label: '小雨', icon: 'rain' },
    63: { label: '中雨', icon: 'rain' },
    65: { label: '大雨', icon: 'rain' },
    66: { label: '冻雨', icon: 'sleet' },
    67: { label: '强冻雨', icon: 'sleet' },
    71: { label: '小雪', icon: 'snow' },
    73: { label: '中雪', icon: 'snow' },
    75: { label: '大雪', icon: 'snow' },
    77: { label: '米雪', icon: 'snow' },
    80: { label: '阵雨', icon: 'rain' },
    81: { label: '强阵雨', icon: 'rain' },
    82: { label: '暴雨', icon: 'rain' },
    85: { label: '阵雪', icon: 'blizzard' },
    86: { label: '强阵雪', icon: 'blizzard' },
    95: { label: '雷阵雨', icon: 'storm' },
    96: { label: '雷暴冰雹', icon: 'hail' },
    99: { label: '强雷暴冰雹', icon: 'hail' }
  };

  function describe(code) {
    return CODES[code] || { label: '多云', icon: 'clouds' };
  }

  function effectForCode(code) {
    if (code === 0 || code === 1) return 'none';
    if (code === 2 || code === 3) return 'clouds';
    if (code === 45 || code === 48) return 'haze';
    if ([51, 53, 55, 61, 63, 65, 80, 81, 82].indexOf(code) >= 0) return 'rain';
    if ([56, 57, 66, 67].indexOf(code) >= 0) return 'ice';
    if ([71, 73, 75, 77, 85, 86].indexOf(code) >= 0) return 'snow';
    if ([95, 96, 99].indexOf(code) >= 0) return 'storm';
    return 'clouds';
  }

  function effectForText(text) {
    const value = String(text || '');
    if (/thunder|storm|hail/i.test(value)) return 'storm';
    if (/snow|blizzard/i.test(value)) return 'snow';
    if (/fog|mist|haze|smog|dust|sand/i.test(value)) return 'haze';
    if (/rain|drizzle|shower|sleet|freezing/i.test(value)) return 'rain';
    if (/overcast|cloud/i.test(value)) return 'clouds';
    if (/clear|sunny/i.test(value)) return 'none';
    if (/雷/.test(value)) return 'storm';
    if (/冰雹/.test(value)) return 'storm';
    if (/雪/.test(value)) return 'snow';
    if (/雾|霾|沙|尘/.test(value)) return 'haze';
    if (/雨/.test(value)) return 'rain';
    if (/阴|云/.test(value)) return 'clouds';
    if (/晴/.test(value)) return 'none';
    return 'clouds';
  }

  function categoryFor(code) {
    if (code === 0 || code === 1) return 'clear';
    if (code === 2) return 'partly';
    if (code === 3) return 'overcast';
    if (code === 45) return 'fog';
    if (code === 48) return 'haze';
    if ([51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82].indexOf(code) >= 0) {
      return 'rain';
    }
    if ([71, 73, 75, 77, 85, 86].indexOf(code) >= 0) return 'snow';
    if ([95, 96, 99].indexOf(code) >= 0) return 'storm';
    return 'cloudy';
  }

  function categoryForText(text) {
    const value = String(text || '');
    if (/thunder|storm/i.test(value)) return 'storm';
    if (/blizzard|snow/i.test(value)) return 'snow';
    if (/hail/i.test(value)) return 'storm';
    if (/fog|mist/i.test(value)) return 'fog';
    if (/haze|smog|dust|sand/i.test(value)) return 'haze';
    if (/rain|drizzle|shower/i.test(value)) return 'rain';
    if (/overcast/i.test(value)) return 'overcast';
    if (/partly|cloud/i.test(value)) return 'partly';
    if (/clear|sunny/i.test(value)) return 'clear';
    if (/wind/i.test(value)) return 'wind';
    if (/雷/.test(value)) return 'storm';
    if (/暴雪|大雪|雪/.test(value)) return 'snow';
    if (/冰雹/.test(value)) return 'storm';
    if (/雾凇|霜/.test(value)) return 'haze';
    if (/雾/.test(value)) return 'fog';
    if (/霾|沙|尘/.test(value)) return 'haze';
    if (/雨/.test(value)) return 'rain';
    if (/阴/.test(value)) return 'overcast';
    if (/多云|局部/.test(value)) return 'partly';
    if (/云/.test(value)) return 'cloudy';
    if (/晴/.test(value)) return 'clear';
    if (/风/.test(value)) return 'wind';
    return 'cloudy';
  }

  function iconForText(text) {
    const value = String(text || '');
    if (/thunder|storm/i.test(value)) return 'storm';
    if (/hail/i.test(value)) return 'hail';
    if (/blizzard/i.test(value)) return 'blizzard';
    if (/sleet|freezing/i.test(value)) return 'sleet';
    if (/drizzle/i.test(value)) return 'drizzle';
    if (/rain|shower/i.test(value)) return 'rain';
    if (/snow/i.test(value)) return 'snow';
    if (/fog|mist|haze|smog|dust|sand/i.test(value)) return 'haze';
    if (/clear|sunny/i.test(value)) return 'clear';
    if (/overcast|cloud/i.test(value)) return 'clouds';
    if (/雷/.test(value)) return 'storm';
    if (/冰雹/.test(value)) return 'hail';
    if (/暴雪/.test(value)) return 'blizzard';
    if (/雨夹雪|冻雨|冻毛毛雨/.test(value)) return 'sleet';
    if (/雪/.test(value)) return 'snow';
    if (/毛毛雨|小雨/.test(value)) return 'drizzle';
    if (/雨/.test(value)) return 'rain';
    if (/雾凇|霜/.test(value)) return 'frost';
    if (/雾|霾|沙|尘/.test(value)) return 'haze';
    if (/阴/.test(value)) return 'clouds';
    if (/多云|局部/.test(value)) return 'clouds';
    if (/晴/.test(value)) return 'clear';
    return 'clouds';
  }

  function applyProxy(url, proxy) {
    if (!proxy) return url;
    if (proxy.indexOf('{url}') >= 0) {
      return proxy.replace('{url}', encodeURIComponent(url));
    }
    return `${proxy}${proxy.indexOf('?') >= 0 ? '&url=' : '?url='}${encodeURIComponent(
      url
    )}`;
  }

  // Android shell: the WebView is bound by CORS, so requests go through the
  // native bridge instead. That is why the Caiyun proxy field can stay empty.
  // Async bridge: the synchronous one blocks the JS thread for the whole
  // request, which froze typing in the city search until the answer arrived.
  let nativeSeq = 0;
  const nativePending = new Map();
  if (window.xenoAndroid && typeof window.xenoAndroid.fetchJsonAsync === 'function') {
    window.__xenoHttp = function (requestId, payload) {
      const entry = nativePending.get(requestId);
      if (!entry) return;
      nativePending.delete(requestId);
      try {
        entry.resolve(JSON.parse(payload));
      } catch (error) {
        entry.reject(error);
      }
    };
  }

  function nativeFetch() {
    if (window.xenoAndroid && typeof window.xenoAndroid.fetchJsonAsync === 'function') {
      return function (url, timeoutMs) {
        return new Promise((resolve, reject) => {
          const requestId = 'h' + (++nativeSeq) + '-' + Date.now().toString(36);
          nativePending.set(requestId, { resolve, reject });
          const timer = setTimeout(() => {
            if (!nativePending.has(requestId)) return;
            nativePending.delete(requestId);
            reject(new Error('请求超时'));
          }, (timeoutMs || 12000) + 3000);
          const settle = (fn) => (value) => {
            clearTimeout(timer);
            fn(value);
          };
          nativePending.set(requestId, {
            resolve: settle(resolve),
            reject: settle(reject)
          });
          try {
            window.xenoAndroid.fetchJsonAsync(url, timeoutMs || 12000, requestId);
          } catch (error) {
            nativePending.delete(requestId);
            clearTimeout(timer);
            reject(error);
          }
        });
      };
    }
    if (window.xenoAndroid && typeof window.xenoAndroid.fetchJson === 'function') {
      return function (url, timeoutMs) {
        try {
          const raw = window.xenoAndroid.fetchJson(url, timeoutMs || 12000);
          return Promise.resolve(JSON.parse(raw));
        } catch (error) {
          return Promise.reject(error);
        }
      };
    }
    if (typeof window.xenoFetch === 'function') {
      return function (url, timeoutMs) {
        return window.xenoFetch(url, timeoutMs || 12000);
      };
    }
    return null;
  }

  function friendlyError(error, status) {
    const message = String((error && error.message) || error || '');
    if (/Failed to fetch|NetworkError|Load failed|blocked by CORS/i.test(message)) {
      return new Error('浏览器直连失败（可能是 CORS 限制或断网）');
    }
    if (status === 401) return new Error('Key 无效或尚未生效（401）');
    if (status === 403) return new Error('无权限或该接口需要付费（403）');
    if (status === 429) return new Error('请求过于频繁，请稍后再试（429）');
    if (/abort/i.test(message)) return new Error('请求超时');
    return new Error(message || '请求失败');
  }

  async function requestJson(url, timeoutMs, options) {
    const opts = options || {};
    const bridge = nativeFetch();
    if (bridge) {
      const result = await bridge(url, timeoutMs || 12000);
      if (!result || !result.ok) {
        throw friendlyError(
          new Error(
            (result && result.error) || `HTTP ${(result && result.status) || 0}`
          ),
          result && result.status
        );
      }
      try {
        return JSON.parse(result.body);
      } catch (error) {
        throw new Error('天气接口返回了无法解析的内容');
      }
    }
    const target = applyProxy(url, opts.proxy);
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs || 12000);
    try {
      let response;
      try {
        response = await fetch(target, {
          signal: controller.signal,
          headers: Object.assign({ Accept: 'application/json' }, opts.headers)
        });
      } catch (networkError) {
        throw friendlyError(networkError);
      }
      if (!response.ok) {
        throw friendlyError(new Error(`HTTP ${response.status}`), response.status);
      }
      return await response.json();
    } finally {
      window.clearTimeout(timer);
    }
  }

  // Province/city/district/township list bundled with the app (~42k rows).
  // Searching it first answers Chinese names the remote geocoder never indexed.
  // The bundled list is 2.7 MB of JSON-ish data: inject it on demand so the
  // first paint is not delayed by parsing 42k rows.
  let chinaCitiesPromise = null;
  function ensureChinaCities() {
    if (Array.isArray(window.XenoCitiesCn)) return Promise.resolve(window.XenoCitiesCn);
    if (chinaCitiesPromise) return chinaCitiesPromise;
    chinaCitiesPromise = new Promise((resolve) => {
      const script = document.createElement('script');
      script.src = 'js/cities-cn.js';
      script.onload = () => resolve(window.XenoCitiesCn || []);
      script.onerror = () => resolve([]);
      document.head.appendChild(script);
    });
    return chinaCitiesPromise;
  }

  function chinaMatch(text) {
    const raw = String(text || '').trim();
    if (!raw || !Array.isArray(window.XenoCitiesCn)) return [];
    const lower = raw.toLowerCase();
    const latin = /^[a-z]+$/.test(lower);
    const hits = [];
    const list = window.XenoCitiesCn;
    for (let i = 0; i < list.length; i += 1) {
      const row = list[i];
      const name = row[0];
      const pinyin = row[1];
      const context = row[2];
      let score = -1;
      if (name === raw) score = 0;
      else if (name.indexOf(raw) === 0) score = 1;
      else if (name.indexOf(raw) > 0) score = 2;
      if (score < 0 && latin && pinyin) {
        if (pinyin === lower) score = 3;
        else if (pinyin.indexOf(lower) === 0) score = 4;
      }
      if (score < 0 && context && context.indexOf(raw) >= 0) score = 5;
      if (score < 0) continue;
      hits.push({ score, level: row[5], row });
    }
    hits.sort((a, b) => a.score - b.score || a.level - b.level);
    const places = window.XenoPlaces;
    return hits.slice(0, 30).map((hit) => {
      const row = hit.row;
      return {
        id: 'cn-' + (row[1] || row[0]) + '-' + row[3] + '-' + row[4],
        name: row[0],
        admin: row[2],
        country: '中国',
        nameEn: places ? places.cityNameEn(row[1], row[0]) : row[0],
        adminEn: '',
        countryEn: 'China',
        timezone: 'auto',
        lat: row[4],
        lon: row[3],
        local: true
      };
    });
  }

  function localCityMatches(text) {
    const raw = String(text || '').trim().toLowerCase();
    if (!raw) return [];
    const compact = raw.replace(/\s+/g, '');
    const latin = /^[a-z'’-]+$/.test(compact);
    const list = Array.isArray(window.XenoCities) ? window.XenoCities : [];
    const scored = [];
    list.forEach((city) => {
      const name = String(city.name || '');
      const pinyin = String(city.pinyin || '').toLowerCase();
      const aliases = (city.aliases || []).map((alias) => String(alias).toLowerCase());
      if (city.en) aliases.push(String(city.en).toLowerCase());
      let score = -1;
      if (name === raw) score = 0;
      else if (name.startsWith(raw)) score = 1;
      else if (name.includes(raw)) score = 2;
      if (score < 0 && latin) {
        const hit = (value) => value.startsWith(compact);
        const has = (value) => value.includes(compact);
        if (hit(pinyin) || aliases.some(hit)) score = 3;
        else if (has(pinyin) || aliases.some(has)) score = 4;
      }
      if (score >= 0) scored.push({ score, city });
    });
    scored.sort((a, b) => a.score - b.score);
    const places = window.XenoPlaces;
    return scored.map(({ city }) => ({
      id: `local-${city.pinyin || city.name}`,
      name: city.name,
      admin: city.admin || '',
      country: city.country || '',
      nameEn: places
        ? places.cityNameEn(city.pinyin, city.name, city.en)
        : city.en || city.name,
      adminEn: places ? places.adminEn(city.admin || '') : city.admin || '',
      countryEn: places ? places.countryEn(city.country || '') : city.country || '',
      lat: city.lat,
      lon: city.lon,
      timezone: 'auto',
      local: true
    }));
  }

  function mergeCityResults(local, remote) {
    const seen = new Set();
    const merged = [];
    local.concat(remote).forEach((item) => {
      const key = `${Math.round(Number(item.lat) * 10)}:${Math.round(Number(item.lon) * 10)}`;
      if (seen.has(key)) return;
      seen.add(key);
      merged.push(item);
    });
    return merged;
  }

  async function searchCity(query) {
    const text = String(query || '').trim();
    if (text.length < 1) return [];
    await ensureChinaCities();
    const local = chinaMatch(text).concat(localCityMatches(text));
    // Open-Meteo needs two characters, so single-character queries are
    // answered from the bundled list instead of an empty request.
    if (text.length < 2) return local.slice(0, 20);
    const buildUrl = (lang) =>
      `${GEOCODE_URL}?name=${encodeURIComponent(text)}` +
      `&count=20&language=${lang}&format=json`;
    // Always fetch both languages: the saved place keeps a Chinese name for the
    // Chinese UI and an English one for the English UI, whichever is active now.
    let data;
    let enData = null;
    try {
      const both = await Promise.all([
        requestJson(buildUrl('zh'), 10000),
        requestJson(buildUrl('en'), 10000).catch(() => null)
      ]);
      data = both[0];
      enData = both[1];
    } catch (error) {
      try {
        data = await requestJson(buildUrl('en'), 10000);
        enData = data;
      } catch (fallbackError) {
        if (local.length) return local.slice(0, 20);
        throw error;
      }
    }
    const results = Array.isArray(data.results) ? data.results : [];
    const englishById = new Map(
      ((enData && enData.results) || []).map((item) => [`${item.id}`, item])
    );
    const remote = results.map((item) => {
      const english = englishById.get(`${item.id}`) || {};
      return {
        id: `${item.id}`,
        name: item.name,
        admin: item.admin1 || '',
        country: item.country || '',
        nameEn: english.name || item.name,
        adminEn: english.admin1 || '',
        countryEn: english.country || '',
        lat: item.latitude,
        lon: item.longitude,
        timezone: item.timezone || 'auto'
      };
    });
    return mergeCityResults(local, remote).slice(0, 20);
  }

  function clockToHours(iso) {
    const match = String(iso || '').match(/[T ](\d{2}):(\d{2})/);
    if (!match) return 12;
    return Number(match[1]) + Number(match[2]) / 60;
  }

  function formatLocalTime(timezone) {
    if (!timezone || timezone === 'auto') return null;
    try {
      return new Intl.DateTimeFormat('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: timezone
      }).format(new Date());
    } catch (error) {
      return null;
    }
  }

  function pad2(number) {
    return String(number).padStart(2, '0');
  }

  function isoDate(date) {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  }

  function dayFromIso(value) {
    const match = String(value || '').match(/(\d{4})-(\d{2})-(\d{2})/);
    if (!match) return new Date();
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12);
  }

  function num(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }

  function buildResult(payload) {
    const daily = (Array.isArray(payload.daily) ? payload.daily : []).map(
      (day) => ({
        date: day.date instanceof Date ? day.date : dayFromIso(day.date),
        high: num(day.high, null),
        low: num(day.low, null),
        condition: day.condition || { label: '多云', icon: 'clouds' }
      })
    );
    const temp = num(payload.temp, 15);
    const first = daily[0] || { high: temp, low: temp };
    daily.forEach((day) => {
      if (day.high === null) day.high = temp;
      if (day.low === null) day.low = temp;
    });
    return {
      temp,
      high: Number.isFinite(payload.high) ? payload.high : first.high,
      low: Number.isFinite(payload.low) ? payload.low : first.low,
      feels: payload.feels,
      wind: payload.wind,
      windUnit: payload.windUnit || 'km/h',
      pressure: payload.pressure,
      visibility: payload.visibility,
      humidity: payload.humidity,
      code: payload.code,
      described: payload.described,
      detail: payload.detail,
      timezone: payload.timezone || 'auto',
      localTime: payload.localTime || null,
      isDay: payload.isDay !== false,
      effect: payload.effect || effectForText(payload.described.label),
      category:
        payload.category ||
        categoryForText((payload.described && payload.described.label) || ''),
      updatedAt: Date.now(),
      daily,
      source: payload.source
    };
  }

  /* ---------- Open-Meteo ---------- */

  async function fetchOpenMeteo(lat, lon, creds) {
    const base = creds && creds.key ? OPEN_METEO_CUSTOMER : OPEN_METEO_URL;
    const params = [
      `latitude=${Number(lat).toFixed(4)}`,
      `longitude=${Number(lon).toFixed(4)}`,
      'current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,surface_pressure,wind_speed_10m,is_day',
      'hourly=visibility',
      'daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,wind_speed_10m_max',
      'timezone=auto',
      'forecast_days=16',
      'wind_speed_unit=kmh'
    ];
    if (creds && creds.key) params.push(`apikey=${encodeURIComponent(creds.key)}`);
    const data = await requestJson(`${base}?${params.join('&')}`, 15000, {
      proxy: creds.proxy
    });
    const current = data.current || {};
    const hourly = data.hourly || {};
    const dailyRaw = data.daily || {};
    const timezone = data.timezone || 'auto';
    const hours = clockToHours(current.time);
    const visList = Array.isArray(hourly.visibility) ? hourly.visibility : [];
    const vis = visList.length
      ? visList[Math.max(0, Math.min(visList.length - 1, Math.round(hours)))] / 1000
      : null;
    const code = Number(current.weather_code);
    const probability = dailyRaw.precipitation_probability_max?.[0];
    const humidity = Number(current.relative_humidity_2m);
    const parts = [];
    if (Number.isFinite(probability)) parts.push(`降水概率 ${probability}%`);
    if (Number.isFinite(humidity)) parts.push(`湿度 ${humidity}%`);
    if (!parts.length) parts.push('实时观测');

    const dates = Array.isArray(dailyRaw.time) ? dailyRaw.time : [];
    const daily = dates.map((date, index) => ({
      date: dayFromIso(date),
      high: Number(dailyRaw.temperature_2m_max[index]),
      low: Number(dailyRaw.temperature_2m_min[index]),
      code: Number(dailyRaw.weather_code[index]),
      condition: describe(Number(dailyRaw.weather_code[index]))
    }));

    return buildResult({
      temp: Number(current.temperature_2m),
      high: daily[0]?.high,
      low: daily[0]?.low,
      feels: Number(current.apparent_temperature),
      wind: Number(current.wind_speed_10m),
      pressure: Number(current.surface_pressure),
      visibility: vis,
      humidity,
      code,
      described: describe(code),
      detail: parts.join(' · '),
      timezone,
      localTime: formatLocalTime(timezone),
      isDay:
        current.is_day === undefined
          ? hours >= 6 && hours < 19
          : Number(current.is_day) === 1,
      category: categoryFor(code),
      daily,
      source: 'Open-Meteo'
    });
  }

  /* ---------- QWeather 和风天气 ---------- */

  function qweatherIcon(text) {
    return iconForText(text);
  }

  function qweatherError(code) {
    const map = {
      401: 'Key 无效或未生效（401）',
      402: '超出免费额度（402）',
      403: '无权限或该服务未开通（403）',
      404: '未找到该地区（404）',
      429: '请求过于频繁（429）'
    };
    return new Error(map[String(code)] || `和风天气错误码 ${code}`);
  }

  async function qweatherDaily(base, query, proxy) {
    for (const range of ['15d', '7d', '3d']) {
      try {
        const data = await requestJson(`${base}/${range}?${query}`, 15000, {
          proxy
        });
        if (String(data.code) === '200' && Array.isArray(data.daily)) {
          return data;
        }
        if (String(data.code) === '402' || String(data.code) === '403') continue;
        if (String(data.code) === '401') throw qweatherError(data.code);
      } catch (error) {
        if (error && /402|403|付费|未开通/.test(error.message)) continue;
        throw error;
      }
    }
    throw new Error('和风天气日预报不可用（可能不在免费套餐内）');
  }

  // QWeather icons use 1xx for daytime and the matching +50 code at night
  // (100 sunny day, 150 sunny night), so the code alone is authoritative.
  function dayFromQWeatherIcon(icon, obsTime) {
    const value = String(icon || '');
    if (/夜/.test(value)) return false;
    if (/日|昼/.test(value)) return true;
    const hasClock = /[T ]\d{2}:\d{2}/.test(String(obsTime || ''));
    const hour = hasClock ? clockToHours(obsTime) : new Date().getHours();
    const code = Number(value);
    if (Number.isFinite(code) && code > 0) {
      const offset = code % 100;
      if (offset >= 50 && offset < 60) return false;
      // Only the 1xx family has a night counterpart (100 day / 150 night).
      // Rain, snow, thunder and fog codes are identical day and night, so the
      // code alone would always read as "day" and the scene would never turn.
      if (code >= 100 && code < 200 && offset >= 0 && offset <= 9) return true;
      return hour >= 6 && hour < 19;
    }
    return hour >= 6 && hour < 19;
  }

  async function fetchQWeather(lat, lon, creds) {
    const key = creds && creds.key;
    if (!key) throw new Error('和风天气需要 API Key');
    const host = (creds.host || QWEATHER_HOST).replace(/^https?:\/\//, '').replace(/\/$/, '');
    const location = `${Number(lon).toFixed(4)},${Number(lat).toFixed(4)}`;
    const base = `https://${host}/v7/weather`;
    const uiLang =
    window.XenoPlaces && window.XenoPlaces.isEnglish() ? 'en' : 'zh';
  const query = `location=${location}&key=${encodeURIComponent(key)}&lang=${uiLang}`;
    const proxy = creds && creds.proxy;

    const [now, daily] = await Promise.all([
      requestJson(`${base}/now?${query}`, 12000, { proxy }),
      qweatherDaily(base, query, proxy)
    ]);
    if (String(now.code) !== '200') {
      throw qweatherError(now.code);
    }
    const current = now.now || {};
    const days = (daily.daily || []).map((item) => ({
      date: dayFromIso(item.fxDate),
      high: Number(item.tempMax),
      low: Number(item.tempMin),
      condition: {
        label: item.textDay || '多云',
        icon: qweatherIcon(item.textDay)
      }
    }));
    const text = current.text || '多云';
    const detailParts = [];
    if (Number.isFinite(Number(current.humidity))) {
      detailParts.push(`湿度 ${Number(current.humidity)}%`);
    }
    if (current.windDir) detailParts.push(`${current.windDir}风`);
    if (Number.isFinite(Number(current.windSpeed))) {
      detailParts.push(`${Number(current.windSpeed)} km/h`);
    }
    if (!detailParts.length) detailParts.push('实时观测');

    return buildResult({
      temp: Number(current.temp),
      high: days[0]?.high,
      low: days[0]?.low,
      feels: Number(current.feelsLike),
      wind: Number(current.windScale) ? Number(current.windSpeed) : null,
      pressure: Number(current.pressure),
      visibility: Number(current.vis),
      humidity: Number(current.humidity),
      described: { label: text, icon: qweatherIcon(text) },
      detail: detailParts.join(' · '),
      timezone: 'Asia/Shanghai',
      localTime: formatLocalTime('Asia/Shanghai'),
      isDay: dayFromQWeatherIcon(current.icon, current.obsTime),
      effect: effectForText(text),
      category: categoryForText(text),
      daily: days,
      source: '和风天气'
    });
  }

  /* ---------- Caiyun 彩云天气 ---------- */

  const CAIYUN_SKYCON = {
    CLEAR_DAY: ['晴', 'clear'],
    CLEAR_NIGHT: ['晴', 'clear'],
    PARTLY_CLOUDY_DAY: ['局部多云', 'clouds'],
    PARTLY_CLOUDY_NIGHT: ['局部多云', 'clouds'],
    CLOUDY: ['阴', 'clouds'],
    LIGHT_HAZE: ['轻度雾霾', 'haze'],
    MODERATE_HAZE: ['中度雾霾', 'haze'],
    HEAVY_HAZE: ['重度雾霾', 'haze'],
    LIGHT_RAIN: ['小雨', 'rain'],
    MODERATE_RAIN: ['中雨', 'rain'],
    HEAVY_RAIN: ['大雨', 'rain'],
    STORM_RAIN: ['暴雨', 'storm'],
    FOG: ['雾', 'fog'],
    LIGHT_SNOW: ['小雪', 'snow'],
    MODERATE_SNOW: ['中雪', 'snow'],
    HEAVY_SNOW: ['大雪', 'snow'],
    STORM_SNOW: ['暴雪', 'blizzard'],
    DUST: ['浮尘', 'haze'],
    SAND: ['沙尘', 'haze'],
    WIND: ['大风', 'wind']
  };

  function caiyunCondition(value) {
    const entry = CAIYUN_SKYCON[value] || CAIYUN_SKYCON.CLOUDY;
    return { label: entry[0], icon: entry[1] };
  }

  async function fetchCaiyun(lat, lon, creds) {
    const token = creds && creds.key;
    if (!token) throw new Error('彩云天气需要 Token');
    const point = `${Number(lon).toFixed(4)},${Number(lat).toFixed(4)}`;
    // A native shell already bypasses CORS, so only the browser build needs the
    // user supplied proxy.
    const proxy = nativeFetch() ? '' : creds && creds.proxy;
    const url =
      `${CAIYUN_URL}/${encodeURIComponent(token)}/${point}/weather` +
      '?alert=false&dailysteps=15&hourlysteps=12';
    const data = await requestJson(url, 15000, { proxy });
    if (String(data.status) !== 'ok') {
      throw new Error(
        `彩云天气错误：${data.error || data.status || '未知'}`
      );
    }
    const now = data.result?.realtime || {};
    const dailyResult = data.result?.daily || {};
    const temperatures = dailyResult.temperature || [];
    const skys = dailyResult.skycon || [];
    const days = temperatures.map((item, index) => {
      const sky = skys[index] ? caiyunCondition(skys[index].value) : caiyunCondition('CLOUDY');
      return {
        date: dayFromIso(item.date),
        high: Number(item.max),
        low: Number(item.min),
        condition: sky
      };
    });
    const condition = caiyunCondition(now.skycon);
    const wind = Number(now.wind?.speed);
    return buildResult({
      temp: Number(now.temperature),
      high: days[0]?.high,
      low: days[0]?.low,
      feels: Number(now.apparent_temperature),
      wind,
      pressure: Number(now.pressure) / 1000,
      visibility: Number(now.visibility),
      humidity: Number(now.humidity) * 100,
      described: condition,
      detail: `湿度 ${Math.round(Number(now.humidity) * 100)}% · 彩云实况`,
      timezone: 'Asia/Shanghai',
      localTime: formatLocalTime('Asia/Shanghai'),
      isDay: (() => {
        const sky = String(now.skycon || '');
        if (/_NIGHT$/.test(sky)) return false;
        if (/_DAY$/.test(sky)) return true;
        const hour = clockToHours(now.time);
        return hour >= 6 && hour < 19;
      })(),
      effect: effectForText(condition.label),
      category: categoryForText(condition.label),
      daily: days,
      source: '彩云天气'
    });
  }

  /* ---------- OpenWeatherMap ---------- */

  function owmCondition(item) {
    const code = Number(item.id);
    const text = item.description || '';
    let icon = 'clouds';
    if (code >= 200 && code < 300) icon = 'storm';
    else if (code >= 300 && code < 400) icon = 'drizzle';
    else if (code >= 500 && code < 600) icon = code >= 502 ? 'rain' : 'rain';
    else if (code >= 600 && code < 700) icon = 'snow';
    else if (code >= 700 && code < 800) icon = 'haze';
    else if (code === 800) icon = 'clear';
    else if (code > 800) icon = 'clouds';
    return { label: text || '多云', icon: iconForText(text) === 'clouds' ? icon : iconForText(text) };
  }

  async function fetchOpenWeatherMap(lat, lon, creds) {
    const key = creds && creds.key;
    if (!key) throw new Error('OpenWeatherMap 需要 API Key');
    const proxy = creds && creds.proxy;
    const hosts = [];
    if (creds && creds.host) {
      hosts.push(
        creds.host.replace(/^https?:\/\//, '').replace(/\/$/, '')
      );
    }
    hosts.push('api.openweathermap.org');

    let current = null;
    let forecast = null;
    let lastError = null;
    for (const host of hosts) {
      try {
        const query = `lat=${Number(lat).toFixed(4)}&lon=${Number(lon).toFixed(
          4
        )}&appid=${encodeURIComponent(key)}&units=metric&lang=${
          window.XenoPlaces && window.XenoPlaces.isEnglish() ? 'en' : 'zh_cn'
        }`;
        const [nowData, forecastData] = await Promise.all([
          requestJson(`https://${host}/data/2.5/weather?${query}`, 12000, {
            proxy
          }),
          requestJson(`https://${host}/data/2.5/forecast?${query}`, 15000, {
            proxy
          })
        ]);
        current = nowData;
        forecast = forecastData;
        break;
      } catch (error) {
        lastError = error;
        if (!/401|无效/.test(error.message)) break;
      }
    }
    if (!current || !forecast) {
      throw lastError || new Error('OpenWeatherMap 请求失败');
    }
    const list = Array.isArray(forecast.list) ? forecast.list : [];
    const byDate = new Map();
    list.forEach((item) => {
      const date = isoDate(new Date(item.dt * 1000));
      if (!byDate.has(date)) {
        byDate.set(date, {
          date: dayFromIso(date),
          high: item.main.temp_max,
          low: item.main.temp_min,
          counts: new Map()
        });
      }
      const entry = byDate.get(date);
      entry.high = Math.max(entry.high, item.main.temp_max);
      entry.low = Math.min(entry.low, item.main.temp_min);
      const key = item.weather?.[0]?.description || '多云';
      entry.counts.set(key, (entry.counts.get(key) || 0) + 1);
    });
    const daily = [...byDate.values()].slice(0, 5).map((entry) => {
      let top = '多云';
      let max = 0;
      entry.counts.forEach((count, text) => {
        if (count > max) {
          max = count;
          top = text;
        }
      });
      return {
        date: entry.date,
        high: Math.round(entry.high),
        low: Math.round(entry.low),
        condition: { label: top, icon: iconForText(top) }
      };
    });

    const weather = current.weather?.[0] || {};
    const condition = owmCondition(weather);
    return buildResult({
      temp: Number(current.main?.temp),
      high: daily[0]?.high,
      low: daily[0]?.low,
      feels: Number(current.main?.feels_like),
      wind: Number(current.wind?.speed) * 3.6,
      pressure: Number(current.main?.pressure),
      visibility: Number(current.visibility) / 1000,
      humidity: Number(current.main?.humidity),
      described: condition,
      detail: `湿度 ${current.main?.humidity ?? '—'}% · ${weather.description || '实况'}`,
      timezone: 'auto',
      localTime: null,
      isDay: (() => {
        const icon = String(weather.icon || '');
        if (/n$/.test(icon)) return false;
        if (/d$/.test(icon)) return true;
        const now = Math.floor(Date.now() / 1000);
        if (current.sys?.sunrise && current.sys?.sunset) {
          return now > current.sys.sunrise && now < current.sys.sunset;
        }
        const hour = clockToHours(new Date().toISOString());
        return hour >= 6 && hour < 19;
      })(),
      effect: effectForText(condition.label),
      category: categoryForText(condition.label),
      daily,
      source: 'OpenWeatherMap'
    });
  }

  const FETCHERS = {
    'open-meteo': fetchOpenMeteo,
    qweather: fetchQWeather,
    caiyun: fetchCaiyun,
    openweathermap: fetchOpenWeatherMap
  };

  async function fetchWeather(lat, lon, options) {
    const opts = options || {};
    const provider = FETCHERS[opts.provider] ? opts.provider : 'open-meteo';
    const fetcher = FETCHERS[provider];
    const result = await fetcher(lat, lon, opts.credentials || {});
    result.provider = provider;
    result.providerName = PROVIDERS[provider].name;
    return result;
  }

  window.XenoWeatherApi = {
    PROVIDERS,
    searchCity,
    fetchWeather,
    describe,
    effectForCode,
    effectForText,
    iconForText,
    formatLocalTime
  };
})();
