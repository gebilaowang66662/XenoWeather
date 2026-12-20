/* XenoWeather — shared 3D lighting simulation and preset settings.

   When simulation is enabled, the station viewer and the space preview light
   each body from one side (the sun side) so the far hemisphere stays dark.
   When disabled, the scene uses a brighter, uniform fill so the whole model
   can be inspected. The station viewer also uses an image-based environment
   and ACES tone mapping with a choice of solar or studio lighting. */

(function () {
  'use strict';

  const KEY = 'xeno.lighting.sim';
  const PRESET_KEY = 'xeno.lighting.preset';
  const PRESETS = ['solar', 'studio'];

  const PRESET_CONFIGS = {
    solar: {
      simulated: {
        exposure: 1.08,
        environmentIntensity: 1.15,
        ambient: 0.14,
        key: { color: 0xfff1df, intensity: 2.75, position: [4.2, 1.2, 0.2] },
        fill: { color: 0x8fb4ff, intensity: 0.1, position: [-2.4, -1.2, -2.2] }
      },
      even: {
        exposure: 1.06,
        environmentIntensity: 1.25,
        ambient: 0.75,
        key: { color: 0xffffff, intensity: 2.1, position: [2.6, 1.8, 2.8] },
        fill: { color: 0x8fb4ff, intensity: 0.45, position: [-2.4, -1.2, -2.2] }
      }
    },
    studio: {
      simulated: {
        exposure: 1.16,
        environmentIntensity: 1.0,
        ambient: 0.32,
        key: { color: 0xffffff, intensity: 1.8, position: [3.2, 2.0, 2.8] },
        fill: { color: 0xd7e4ff, intensity: 0.6, position: [-3.2, 0.4, -2.4] }
      },
      even: {
        exposure: 1.18,
        environmentIntensity: 1.15,
        ambient: 0.8,
        key: { color: 0xffffff, intensity: 1.4, position: [2.6, 1.8, 2.8] },
        fill: { color: 0xd7e4ff, intensity: 0.55, position: [-3.2, 0.4, -2.4] }
      }
    }
  };

  function read() {
    try {
      const raw = window.localStorage.getItem(KEY);
      if (raw === null || raw === '') return true;
      return raw !== '0' && raw.toLowerCase() !== 'false';
    } catch (error) {
      return true;
    }
  }

  let enabled = read();

  function readPreset() {
    try {
      const raw = window.localStorage.getItem(PRESET_KEY);
      return PRESETS.indexOf(raw) >= 0 ? raw : 'solar';
    } catch (error) {
      return 'solar';
    }
  }

  let preset = readPreset();

  function presetConfig() {
    const group = PRESET_CONFIGS[preset] || PRESET_CONFIGS.solar;
    const mode = enabled ? group.simulated : group.even;
    return {
      preset,
      exposure: mode.exposure,
      environmentIntensity: mode.environmentIntensity,
      ambient: mode.ambient,
      key: mode.key,
      fill: mode.fill
    };
  }

  function T(key, fallback) {
    const value =
      window.XenoText && typeof window.XenoText.t === 'function'
        ? window.XenoText.t(key)
        : '';
    return value && value !== key ? value : fallback;
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function presetButton(name, key, fallback) {
    const active = preset === name;
    return (
      `<button type="button" class="lighting-preset${active ? ' is-active' : ''}" ` +
      `data-lighting-preset="${name}" aria-pressed="${active ? 'true' : 'false'}">` +
      `<span data-i18n="${key}">${escapeHtml(T(key, fallback))}</span></button>`
    );
  }

  function controlHtml() {
    const presetLabel = T('lighting.preset', '灯光预设');
    return (
      `<div class="lighting-controls">` +
      `<label class="mini-switch light-switch">` +
      `<span class="mini-switch__copy">` +
      `<strong data-i18n="model.lighting">${escapeHtml(T('model.lighting', '光照模拟'))}</strong>` +
      `<small data-i18n="model.lightingHint">${escapeHtml(T('model.lightingHint', '开启：朝向太阳的一侧受光；关闭：全亮查看整个模型'))}</small>` +
      `</span>` +
      `<input type="checkbox" class="switch-input" data-lighting-sim${enabled ? ' checked' : ''}>` +
      `<span class="switch-track" aria-hidden="true"><i></i></span>` +
      `</label>` +
      `<div class="lighting-presets">` +
      `<span class="lighting-presets__label" data-i18n="lighting.preset">${escapeHtml(presetLabel)}</span>` +
      `<div class="lighting-presets__group" role="group" aria-label="${escapeHtml(presetLabel)}" data-i18n-aria="lighting.preset">` +
      presetButton('solar', 'lighting.solar', '太阳光') +
      presetButton('studio', 'lighting.studio', '棚拍') +
      `</div></div></div>`
    );
  }

  function sync() {
    document.querySelectorAll('[data-lighting-sim]').forEach((input) => {
      input.checked = enabled;
    });
    document.querySelectorAll('[data-lighting-preset]').forEach((button) => {
      const active = button.getAttribute('data-lighting-preset') === preset;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function setEnabled(next) {
    const value = Boolean(next);
    const changed = value !== enabled;
    enabled = value;
    try {
      window.localStorage.setItem(KEY, enabled ? '1' : '0');
    } catch (error) {
      /* storage can be unavailable */
    }
    sync();
    if (changed) {
      document.dispatchEvent(
        new CustomEvent('xeno:lighting-changed', {
          detail: { enabled, preset }
        })
      );
    }
    return enabled;
  }

  function setPreset(next) {
    const value = PRESETS.indexOf(next) >= 0 ? next : 'solar';
    const changed = value !== preset;
    preset = value;
    try {
      window.localStorage.setItem(PRESET_KEY, preset);
    } catch (error) {
      /* storage can be unavailable */
    }
    sync();
    if (changed) {
      document.dispatchEvent(
        new CustomEvent('xeno:lighting-changed', {
          detail: { enabled, preset }
        })
      );
    }
    return preset;
  }

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (
      target &&
      target.matches &&
      target.matches('[data-lighting-sim]')
    ) {
      setEnabled(target.checked);
    }
  });

  document.addEventListener('click', (event) => {
    const target = event.target;
    const button =
      target && target.closest
        ? target.closest('[data-lighting-preset]')
        : null;
    if (!button) return;
    event.preventDefault();
    setPreset(button.getAttribute('data-lighting-preset'));
  });

  sync();

  window.XenoLighting = {
    key: KEY,
    presetKey: PRESET_KEY,
    presets: PRESETS.slice(),
    enabled: () => enabled,
    set: setEnabled,
    toggle: () => setEnabled(!enabled),
    preset: () => preset,
    presetConfig,
    setPreset,
    controlHtml,
    sync
  };
})();
