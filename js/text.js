/* XenoWeather — one translation helper for runtime-created UI.
   The dictionary itself lives in js/i18n.js; modules call XenoText.t('key').
   If a key is missing the helper returns the key so gaps show up immediately
   instead of silently rendering another language. */

(function () {
  'use strict';

  function isEnglish() {
    return Boolean(
      window.XenoI18n &&
        typeof window.XenoI18n.get === 'function' &&
        window.XenoI18n.get() === 'en'
    );
  }

  function t(key, vars) {
    const value =
      window.XenoI18n && typeof window.XenoI18n.t === 'function'
        ? window.XenoI18n.t(key, vars)
        : '';
    return value || key;
  }

  window.XenoText = { isEnglish, t };
})();
