/* XenoWeather — real-weather settings: provider, credentials, location. */

(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);

  let dom = null;
  let searchTimer = null;
  let searchToken = 0;

  function api() {
    return window.XenoWeatherApi;
  }

  function cacheDom() {
    dom = {
      dialog: $('#settings-dialog'),
      close: $('#close-settings'),
      toggle: $('#real-weather-toggle'),
      location: $('#settings-location'),
      savedPlaces: $('#saved-places'),
      savePlace: $('#save-current-location'),
      qualityPreset: $('#quality-preset'),
      qualityDpr: $('#quality-dpr'),
      qualityDprValue: $('#quality-dpr-value'),
      qualityFps: $('#quality-fps'),
      qualityFpsValue: $('#quality-fps-value'),
      qualityIdle: $('#quality-idle'),
      qualityCustom: $('#quality-custom'),
      qualityRecommend: $('#quality-recommend'),
      qualityLive: $('#quality-live'),
      citySearch: $('#city-search'),
      cityResults: $('#city-results'),
      cityHint: $('#city-hint'),
      useMyLocation: $('#use-my-location'),
      providerSelect: $('#provider-select'),
      providerNote: $('#provider-note'),
      providerDocs: $('#provider-docs'),
      keyField: $('#provider-key-field'),
      keyLabel: $('#provider-key-label'),
      keyInput: $('#api-key'),
      hostField: $('#provider-host-field'),
      hostLabel: $('#provider-host-label'),
      hostInput: $('#api-host'),
      proxyField: $('#provider-proxy-field'),
      proxyInput: $('#api-proxy'),
      refresh: $('#refresh-weather'),
      tabs: document.querySelector('[data-settings-tabs]'),
      panels: document.querySelectorAll('.settings-tab-panel'),
      languageSwitch: $('#language-switch'),
      aboutVersion: $('#about-version'),
      aboutElectron: $('#about-electron'),
      aboutChrome: $('#about-chrome'),
      aboutDataDir: $('#about-data-dir'),
      uninstallApp: $('#uninstall-app'),
      checkUpdate: $('#check-update'),
      updateStatus: $('#update-status')
    };
  }

  function settings() {
    return window.XenoStore.getSettings();
  }

  function dispatchChanged() {
    document.dispatchEvent(new CustomEvent('xeno:settings-changed'));
  }

  function save(patch) {
    window.XenoStore.saveSettings(patch);
    dispatchChanged();
  }

  function switchTab(name) {
    if (!dom.tabs) return;
    dom.tabs.querySelectorAll('[data-tab]').forEach((button) => {
      const active = button.dataset.tab === name;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-selected', active ? 'true' : 'false');
    });
    dom.panels.forEach((panel) => {
      const active = panel.dataset.panel === name;
      panel.hidden = !active;
      panel.classList.remove('is-entering');
      if (active) {
        if (window.xenoStaggerIn) {
          window.xenoStaggerIn(
            panel,
            '.settings-block, .about-card, .sponsor-card, .lang-option',
            { step: 20, limit: 8 }
          );
        }
        void panel.offsetWidth;
        panel.classList.add('is-entering');
        panel.addEventListener(
          'animationend',
          () => panel.classList.remove('is-entering'),
          { once: true }
        );
      }
    });
  }

  function providerMeta() {
    const providers = api() ? api().PROVIDERS : {};
    const current = settings().provider || 'open-meteo';
    return providers[current] || providers['open-meteo'] || { name: 'Open-Meteo' };
  }

  function saveCredentials(id, patch) {
    const all = Object.assign({}, settings().credentials || {});
    all[id] = Object.assign({}, all[id] || {}, patch);
    save({ credentials: all });
  }

  function credentialsOf(id) {
    const all = settings().credentials || {};
    const current = all[id] || {};
    return {
      key: current.key || '',
      host: current.host || '',
      proxy: current.proxy || ''
    };
  }

  function renderProviders() {
    if (!dom.providerSelect || !api()) return;
    const providers = api().PROVIDERS;
    const current = settings().provider || 'open-meteo';
    const english = window.XenoI18n && window.XenoI18n.get() === 'en';
    dom.providerSelect.innerHTML = Object.keys(providers)
      .map((id) => {
        const meta = providers[id];
        const label = english ? meta.nameEn || meta.name : meta.name;
        return `<option value="${id}"${id === current ? ' selected' : ''}>${label}</option>`;
      })
      .join('');
    renderProviderDetail();
  }

  function refreshI18n() {
    if (window.XenoI18n && window.XenoI18n.apply && dom.dialog) {
      window.XenoI18n.apply(dom.dialog);
    }
  }

  function renderProviderDetail() {
    refreshI18n();
    const meta = providerMeta();
    const id = settings().provider || 'open-meteo';
    const creds = credentialsOf(id);

    if (dom.providerNote) {
      const english = window.XenoI18n && window.XenoI18n.get() === 'en';
      const note = english ? meta.noteEn || meta.note : meta.note;
      const name = english ? meta.nameEn || meta.name : meta.name;
      dom.providerNote.textContent = english
        ? `${name}: ${note} Up to ${meta.maxDays || '—'} days.`
        : `${name}：${note} 最多 ${meta.maxDays || '—'} 天预报。`;
    }
    if (dom.providerDocs) {
      dom.providerDocs.innerHTML = meta.docs
        ? `${hintText('获取 Key：', 'Get key: ')}<a href="${meta.docs}" target="_blank" rel="noreferrer">${meta.docs}</a>`
        : '';
      dom.providerDocs.hidden = !meta.docs;
    }
    if (dom.keyField) {
      dom.keyField.hidden = !meta.needsKey;
    }
    if (dom.keyLabel) {
      dom.keyLabel.textContent =
        id === 'caiyun'
          ? i18nText('settings.caiyunToken', '彩云 Token')
          : 'API Key';
    }
    if (dom.keyInput) {
      dom.keyInput.value = creds.key;
      dom.keyInput.placeholder = meta.needsKey
        ? i18nText('settings.keyStored', '粘贴官网生成的 Key，只保存在本机')
        : i18nText('settings.keyNotNeeded', '该提供商无需 Key');
      dom.keyInput.disabled = !meta.needsKey;
    }
    if (dom.hostField) {
      dom.hostField.hidden = !meta.needsHost;
    }
    if (dom.hostLabel) {
      dom.hostLabel.textContent =
        id === 'openweathermap'
          ? i18nText('settings.hostLabelOptional', 'API Host（可选，默认官方）')
          : 'API Host';
    }
    if (dom.hostInput) {
      dom.hostInput.value = creds.host;
      dom.hostInput.placeholder =
        id === 'openweathermap'
          ? i18nText('settings.hostOfficial', 'api.openweathermap.org（官方）')
          : i18nText('settings.hostExample', '例如 abcd.re.qweatherapi.com');
    }
    if (dom.proxyField) {
      // A native shell (Android / Electron) bypasses CORS on its own, so the
      // proxy field is only meaningful in a plain browser.
      const nativeShell = Boolean(
        (window.xenoAndroid && window.xenoAndroid.fetchJson) ||
          typeof window.xenoFetch === 'function'
      );
      dom.proxyField.hidden = !meta.needsProxy || nativeShell;
    }
    if (dom.proxyInput) {
      dom.proxyInput.value = creds.proxy || '';
    }
  }

  function hintText(zh, en) {
    return window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en'
      ? en
      : zh;
  }

  // Dictionary lookup with a Chinese fallback: used by the strings that are
  // built in JS rather than in the markup.
  function i18nText(key, fallback, vars) {
    if (window.XenoI18n && window.XenoI18n.t) {
      const value = window.XenoI18n.t(key, vars);
      if (value) return value;
    }
    return fallback || key;
  }
  function placeText(place, key) {
    const english =
      window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en';
    if (!english || !place) return place ? place[key] : '';
    const value = place[key + 'En'];
    if (value) return value;
    if (key === 'name' && place.name === '我的位置') {
      return i18nText('settings.myLocation', '我的位置');
    }
    return place[key] || '';
  }

  function renderLocation() {
    const current = settings();
    renderSavedPlaces();
    if (!dom.location) return;
    if (current.location) {
      const place = current.location;
      const parts = [placeText(place, 'admin'), placeText(place, 'country')]
        .filter(Boolean)
        .filter((value, index, list) => list.indexOf(value) === index)
        .filter((value) => value !== placeText(place, 'name'));
      const extra = parts.join(' · ');
      dom.location.innerHTML = `${hintText('当前：', 'Current: ')}<strong>${placeText(place, 'name')}</strong>${
        extra ? ` · <small>${extra}</small>` : ''
      } <small>${place.lat.toFixed(2)}, ${place.lon.toFixed(2)}</small>`;
    } else {
      dom.location.textContent =
        hintText(
          '尚未设置，地球将显示虚构的太平洋观测站数据。',
          'Not set yet — Earth shows the fictional Pacific Station data.'
        );
    }
    if (dom.toggle) dom.toggle.checked = Boolean(current.realWeather);
  }

  function placeLabel(place) {
    if (!place) return '';
    return place.alias || placeText(place, 'name') || place.name || '';
  }

  const QUALITY_PRESETS = {
    high: { dpr: 1.5, fps: 30 },
    medium: { dpr: 1, fps: 24 },
    low: { dpr: 0.75, fps: 15 }
  };

  function qualitySettings() {
    const stored = settings().quality;
    const base = QUALITY_PRESETS.medium;
    return Object.assign({ preset: 'medium', dpr: base.dpr, fps: base.fps, idle: true }, stored || {});
  }

  function renderQuality() {
    const q = qualitySettings();
    if (dom.qualityDpr) dom.qualityDpr.value = String(q.dpr);
    if (dom.qualityFps) dom.qualityFps.value = String(q.fps);
    if (dom.qualityIdle) dom.qualityIdle.checked = q.idle !== false;
    if (dom.qualityDprValue) dom.qualityDprValue.textContent = Number(q.dpr).toFixed(2) + '×';
    if (dom.qualityFpsValue) dom.qualityFpsValue.textContent = Math.round(q.fps) + ' fps';
    if (dom.qualityPreset) {
      dom.qualityPreset.querySelectorAll('[data-quality]').forEach((chip) => {
        chip.classList.toggle('is-active', chip.dataset.quality === q.preset);
      });
    }
    if (dom.qualityCustom) dom.qualityCustom.hidden = q.preset !== 'custom';
    document.body.dataset.quality = q.preset || 'custom';
    qualityReadout();
  }

  function qualityReadout() {
    const scene = document.querySelector(".scene-gl");
    const stars = document.querySelector(".weather-canvas");
    if (!dom.qualityDprValue) return;
    const parts = [];
    if (scene) parts.push("天空 " + scene.width + "×" + scene.height);
    if (stars) parts.push("星空 " + stars.width + "×" + stars.height);
    if (dom.qualityLive) dom.qualityLive.textContent = parts.join("   ");
  }

  function applyQuality(patch) {
    const next = Object.assign(qualitySettings(), patch);
    save({ quality: next });
    renderQuality();
    document.dispatchEvent(new CustomEvent('xeno:quality-changed'));
    window.setTimeout(qualityReadout, 60);
  }

  function renderSavedPlaces() {
    if (!dom.savedPlaces) return;
    const store = window.XenoStore;
    const list =
      store && typeof store.getSavedLocations === 'function'
        ? store.getSavedLocations()
        : [];
    const current = settings().location;
    const currentKey =
      current && Number.isFinite(Number(current.lat))
        ? Number(current.lat).toFixed(3) + ',' + Number(current.lon).toFixed(3)
        : '';
    if (!list.length) {
      dom.savedPlaces.hidden = true;
      dom.savedPlaces.innerHTML = '';
      return;
    }
    dom.savedPlaces.hidden = false;
    dom.savedPlaces.innerHTML = list
      .map((item) => {
        const active = item.key === currentKey;
        const meta = [placeText(item, 'admin'), placeText(item, 'country')]
          .filter(Boolean)
          .join(' · ');
        return `
          <div class="city-row saved-place${active ? ' is-active' : ''}" data-key="${item.key}">
            <button class="saved-place__use" type="button" data-use="${item.key}">
              <span class="city-row__name">${placeLabel(item)}</span>
              <span class="city-row__meta">${meta || `${item.lat.toFixed(2)}, ${item.lon.toFixed(2)}`}</span>
            </button>
            <button class="text-link saved-place__remove" type="button" data-remove="${item.key}" aria-label="${hintText('删除', 'Remove')}">×</button>
          </div>`;
      })
      .join('');
  }

  function useSavedPlace(key) {
    const store = window.XenoStore;
    if (!store) return;
    const place = store.getSavedLocations().find((item) => item.key === key);
    if (!place) return;
    const location = Object.assign({}, place);
    delete location.key;
    save({ location, realWeather: true });
    renderLocation();
    if (dom.cityHint) {
      dom.cityHint.textContent = hintText(
        `已切换到 ${placeLabel(place)}。`,
        `Switched to ${placeLabel(place)}.`
      );
    }
  }

  let lastResults = [];
  let lastQuery = '';

  // Only the first rows are painted: a 100-row result list janked the phone
  // while the user was still typing.
  const RESULT_LIMIT = 20;

  function renderResults(list, query) {
    lastResults = Array.isArray(list) ? list : [];
    lastQuery = String(query || '');
    if (!dom.cityResults) return;
    if (!list.length) {
      dom.cityResults.innerHTML = query
        ? `<p class="city-empty">${hintText(
            `没有找到「${query}」对应的城市。`,
            `No city matches "${query}".`
          )}</p>`
        : '';
      return;
    }
    const shown = list.slice(0, RESULT_LIMIT);
    dom.cityResults.innerHTML = shown
      .map((item) => {
        // The row always carries both languages so switching later keeps working.
        const name = placeText(item, 'name');
        const meta = [placeText(item, 'admin'), placeText(item, 'country')]
          .filter(Boolean)
          .join(' · ');
        return `
        <button class="city-row" type="button" data-lat="${item.lat}" data-lon="${item.lon}"
          data-name="${item.name}" data-admin="${item.admin}" data-country="${item.country}"
          data-name-en="${item.nameEn || item.name}"
          data-admin-en="${item.adminEn || ''}"
          data-country-en="${item.countryEn || ''}">
          <span class="city-row__name">${name}</span>
          <span class="city-row__meta">${meta}</span>
        </button>`;
      })
      .join('');
    if (list.length > shown.length) {
      dom.cityResults.insertAdjacentHTML(
        'beforeend',
        `<p class="city-empty">${hintText(
          `仅显示前 ${shown.length} 条（共 ${list.length} 条），继续输入可缩小范围。`,
          `Showing the first ${shown.length} of ${list.length} — type more to narrow it down.`
        )}</p>`
      );
    }
  }

  function selectCity(row) {
    const location = {
      name: row.dataset.name,
      admin: row.dataset.admin,
      country: row.dataset.country,
      nameEn: row.dataset.nameEn || row.dataset.name,
      adminEn: row.dataset.adminEn || '',
      countryEn: row.dataset.countryEn || '',
      lat: Number(row.dataset.lat),
      lon: Number(row.dataset.lon),
      timezone: 'auto'
    };
    save({ location, realWeather: true });
    if (window.XenoStore) window.XenoStore.saveLocation(location);
    renderLocation();
    if (dom.cityResults) dom.cityResults.innerHTML = '';
    if (dom.citySearch) dom.citySearch.value = '';
    if (dom.cityHint) {
      dom.cityHint.textContent = hintText(
        `已选择 ${location.name}，地球观测站会显示这里的真实天气。`,
        `Selected ${placeText(location, 'name')} — Earth will show live weather here.`
      );
    }
  }


function showSponsorGuide(pay, saved) {
    const isAlipay = pay === 'alipay';
    const name = isAlipay ? '支付宝' : '微信';
    const fileName = `XenoWeather-${isAlipay ? 'alipay' : 'wechat'}.png`;
    const dialog = document.createElement('dialog');
    dialog.className = 'modal sponsor-guide';
    dialog.innerHTML = `
      <div class="modal__panel">
        <header class="modal__head">
          <div>
            <p class="kicker">TIP JAR</p>
            <h2>${name}打赏</h2>
          </div>
          <button class="close-btn" type="button" aria-label="关闭" data-close>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>
          </button>
        </header>
        <div class="modal__body">
          <p class="modal__intro">${
            saved
              ? `二维码已保存到相册（${fileName}），按下面三步即可付款。`
              : '请直接扫描上方二维码完成打赏。'
          }</p>
          <ol class="sponsor-guide__steps">
            <li>打开${name}</li>
            <li>${isAlipay ? '点首页的「扫一扫」' : '点右上角「+」，选择「扫一扫」'}</li>
            <li>点右下角「相册」，选中刚保存的二维码</li>
          </ol>
          <div class="sponsor-guide__actions">
            <button class="ghost-btn" type="button" data-close>取消</button>
            <button class="primary-btn" type="button" data-open>去${name}</button>
          </div>
        </div>
      </div>`;
    document.body.appendChild(dialog);
    dialog.showModal();
    dialog.querySelectorAll('[data-close]').forEach((button) => {
      button.addEventListener('click', () => dialog.close());
    });
    dialog.addEventListener('close', () => dialog.remove());
    const openButton = dialog.querySelector('[data-open]');
    openButton.addEventListener('click', () => {
      const scheme = isAlipay
        ? 'alipays://platformapi/startapp?saId=10000007'
        : 'weixin://';
      if (window.xenoAndroid && window.xenoAndroid.openScheme) {
        if (!window.xenoAndroid.openScheme(scheme) && window.xenoToast) {
          window.xenoToast(`没有找到${name}，请先安装`);
        }
      } else if (window.xenoToast) {
        window.xenoToast(`请在手机上打开${name}扫一扫`);
      }
      dialog.close();
    });
  }

  function bindSponsorLinks() {
    document.querySelectorAll('.sponsor-link').forEach((button) => {
      button.addEventListener('click', () => {
        const pay = button.dataset.pay === 'alipay' ? 'alipay' : 'wechat';
        let saved = false;
        if (window.xenoAndroid && window.xenoAndroid.saveQrToGallery) {
          try {
            saved = Boolean(window.xenoAndroid.saveQrToGallery(pay));
          } catch (error) {
            saved = false;
          }
        }
        showSponsorGuide(pay, saved);
      });
    });
  }

  function useMyLocation() {
    const setHint = (text) => {
      if (dom.cityHint) dom.cityHint.textContent = text;
    };
    const apply = (lat, lon) => {
      const location = {
        name: '我的位置',
        admin: '',
        country: '',
        lat,
        lon,
        timezone: 'auto'
      };
      save({ location, realWeather: true });
      if (window.XenoStore) window.XenoStore.saveLocation(location);
      renderLocation();
      setHint(
        `已使用当前位置（${lat.toFixed(2)}, ${lon.toFixed(2)}）。`
      );
    };
    const fail = (reason) => {
      setHint(`定位失败：${reason}。可以改用城市搜索。`);
    };

    if (window.xenoIOS && window.xenoIOS.requestLocation) {
      setHint(hintText('正在请求定位权限…', 'Requesting location…'));
      window.xenoIOS.requestLocation()
        .then(({ lat, lon }) => apply(lat, lon))
        .catch((error) => {
          setHint(/denied/.test(String(error))
            ? hintText('定位权限被拒绝，请改用城市搜索或在系统设置中允许定位。',
                       'Location denied. Search for a city or allow location in Settings.')
            : hintText('暂时无法定位，请重试或搜索城市。',
                       'Location unavailable. Try again or search for a city.'));
        });
      return;
    }

    // Android WebView: go through the native bridge, which handles the
    // runtime permission and returns coordinates via __xenoLocation.
    if (window.xenoAndroid && window.xenoAndroid.requestLocation) {
      setHint('正在请求定位权限…');
      window.__xenoLocation = apply;
      window.__xenoLocationError = fail;
      try {
        window.xenoAndroid.requestLocation();
        return;
      } catch (error) {
        /* fall through to the web API */
      }
    }

    if (!navigator.geolocation) {
      if (dom.cityHint) dom.cityHint.textContent = '当前环境不支持定位，请改用城市搜索。';
      return;
    }
    if (dom.cityHint) dom.cityHint.textContent = '正在请求定位权限…';
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const location = {
          name: '我的位置',
          admin: '',
          country: '',
          lat: position.coords.latitude,
          lon: position.coords.longitude,
          timezone: 'auto'
        };
        save({ location, realWeather: true });
        renderLocation();
        if (dom.cityHint) {
          dom.cityHint.textContent = `已使用当前位置（${location.lat.toFixed(
            2
          )}, ${location.lon.toFixed(2)}）。`;
        }
      },
      (error) => {
        const reasons = {
          1: '定位权限被拒绝，可以在系统设置里允许，或改用城市搜索。',
          2: '暂时无法获取位置，请改用城市搜索。',
          3: '定位超时，请重试或改用城市搜索。'
        };
        if (dom.cityHint) {
          dom.cityHint.textContent =
            reasons[error.code] || '定位失败，请改用城市搜索。';
        }
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  function searchCity(query) {
    const text = String(query || '').trim();
    if (!text) {
      if (dom.cityResults) dom.cityResults.innerHTML = '';
      return;
    }
    const token = ++searchToken;
    if (dom.cityHint) dom.cityHint.textContent = hintText('正在搜索城市…', 'Searching cities…');
    api()
      .searchCity(text)
      .then((list) => {
        if (token !== searchToken) return;
        renderResults(list, text);
        if (dom.cityHint) {
          dom.cityHint.textContent = list.length
            ? '选择一个城市即可开始使用真实天气。'
            : hintText('没有找到结果，试试拼音或英文名。', 'No results — try a pinyin or English name.');
        }
      })
      .catch(() => {
        if (token !== searchToken) return;
        if (dom.cityResults) {
          dom.cityResults.innerHTML =
            '<p class="city-empty">城市搜索失败，请检查网络后重试。</p>';
        }
      });
  }

  function refreshLanguage() {
    renderLocation();
    renderQuality();
    renderProviders();
    if (lastResults.length) renderResults(lastResults, lastQuery);
  }

  // After the keyboard opens only part of the panel is visible; nudge the
  // scroll so the result rows are not hidden underneath it.
  let lastScrollAt = 0;

  function keepResultsVisible() {
    if (!dom.cityResults) return;
    const body = dom.cityResults.closest('.settings-body');
    if (!body) return;
    const viewport = window.visualViewport;
    const visibleBottom = viewport ? viewport.height : window.innerHeight;
    const box = dom.cityResults.getBoundingClientRect();
    if (box.bottom > visibleBottom - 8 && box.height > 0) {
      body.scrollTop += box.bottom - (visibleBottom - 8);
    }
  }

  function scrollSearchIntoView() {
    if (!dom.citySearch) return;
    const body = dom.citySearch.closest('.settings-body');
    if (!body) return;
    // Deterministic lift for both languages: the field always ends up the same
    // distance from the top of the scroll area, so English is not over-scrolled.
    const bodyBox = body.getBoundingClientRect();
    const fieldBox = dom.citySearch.getBoundingClientRect();
    body.scrollTop += fieldBox.top - bodyBox.top - 12;
  }

  function bind() {
    const closeSelf = () => {
      if (!dom.dialog.open) return;
      if (window.xenoCloseDialog) window.xenoCloseDialog(dom.dialog);
      else dom.dialog.close();
    };

    dom.close.addEventListener('click', closeSelf);

    if (dom.checkUpdate) {
      dom.checkUpdate.addEventListener('click', checkForUpdates);
    }

    if (dom.savePlace) {
      dom.savePlace.addEventListener('click', () => {
        const place = settings().location;
        if (!place || !window.XenoStore) return;
        window.XenoStore.saveLocation(place);
        renderSavedPlaces();
        if (dom.cityHint) {
          dom.cityHint.textContent = hintText(
            `已保存 ${placeLabel(place)}。`,
            `Saved ${placeLabel(place)}.`
          );
        }
      });
    }

    if (dom.savedPlaces) {
      dom.savedPlaces.addEventListener('click', (event) => {
        const remove = event.target.closest('[data-remove]');
        if (remove && window.XenoStore) {
          window.XenoStore.removeSavedLocation(remove.getAttribute('data-remove'));
          renderSavedPlaces();
          return;
        }
        const use = event.target.closest('[data-use]');
        if (use) useSavedPlace(use.getAttribute('data-use'));
      });
    }

    if (dom.uninstallApp) {
      dom.uninstallApp.addEventListener('click', () => {
        if (window.xenoDesktop && typeof window.xenoDesktop.uninstall === 'function') {
          window.xenoDesktop.uninstall();
        }
      });
    }

    document.addEventListener('xeno:language-changed', refreshLanguage);

    dom.dialog.addEventListener('close', () => {
      document.body.classList.toggle(
        'is-locked',
        Boolean(document.querySelector('dialog[open]'))
      );
    });

    dom.dialog.addEventListener('click', (event) => {
      if (event.target === dom.dialog && dom.dialog.open) closeSelf();
    });

    dom.dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      closeSelf();
    });

    dom.toggle.addEventListener('change', () => {
      save({ realWeather: dom.toggle.checked });
      if (dom.cityHint) {
        dom.cityHint.textContent = dom.toggle.checked
          ? '已开启：地球会显示真实天气。请先选择城市或使用定位。'
          : '已关闭：地球恢复为虚构天气。';
      }
    });

    if (dom.tabs) {
      dom.tabs.addEventListener('click', (event) => {
        const button = event.target.closest('[data-tab]');
        if (button) switchTab(button.dataset.tab);
      });
    }

    if (dom.languageSwitch) {
      dom.languageSwitch.addEventListener('click', (event) => {
        const button = event.target.closest('[data-lang]');
        if (!button) return;
        const lang = button.dataset.lang === 'en' ? 'en' : 'zh';
        save({ language: lang });
        if (window.XenoI18n) window.XenoI18n.set(lang);
        syncLanguageSwitch();
        renderProviderDetail();
        renderLocation();
      });
    }

    dom.providerSelect.addEventListener('change', () => {
      save({ provider: dom.providerSelect.value });
      renderProviderDetail();
      if (dom.cityHint) {
        const meta = providerMeta();
        const english =
          window.XenoI18n && window.XenoI18n.get && window.XenoI18n.get() === 'en';
        const name = english ? meta.nameEn || meta.name : meta.name;
        dom.cityHint.textContent =
          i18nText('settings.providerSwitched', '', { provider: name }) ||
          `已切换到 ${name}，点「立即刷新」重新获取。`;
      }
    });

    let credentialTimer = null;
    function persistCredentials(patch) {
      window.clearTimeout(credentialTimer);
      credentialTimer = window.setTimeout(() => {
        saveCredentials(settings().provider || 'open-meteo', patch);
      }, 420);
    }

    dom.keyInput.addEventListener('input', () => {
      persistCredentials({ key: dom.keyInput.value.trim() });
    });
    dom.keyInput.addEventListener('change', () => {
      saveCredentials(settings().provider || 'open-meteo', {
        key: dom.keyInput.value.trim()
      });
    });

    dom.hostInput.addEventListener('change', () => {
      saveCredentials(settings().provider || 'open-meteo', {
        host: dom.hostInput.value.trim()
      });
    });

    if (dom.proxyInput) {
      dom.proxyInput.addEventListener('change', () => {
        saveCredentials(settings().provider || 'open-meteo', {
          proxy: dom.proxyInput.value.trim()
        });
      });
    }

    dom.citySearch.addEventListener('focus', () => {
      window.setTimeout(scrollSearchIntoView, 260);
    });

    const viewport = window.visualViewport;
    if (viewport) {
      viewport.addEventListener('resize', () => {
        if (document.activeElement === dom.citySearch) {
          const now = Date.now();
          if (now - lastScrollAt < 450) return;
          lastScrollAt = now;
          window.setTimeout(scrollSearchIntoView, 80);
        }
      });
    }

    dom.citySearch.addEventListener('input', (event) => {
      window.clearTimeout(searchTimer);
      const value = event.target.value;
      searchTimer = window.setTimeout(() => searchCity(value), 360);
    });

    dom.citySearch.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      const first = dom.cityResults.querySelector('.city-row');
      if (first) selectCity(first);
    });

    dom.cityResults.addEventListener('click', (event) => {
      const row = event.target.closest('.city-row');
      if (row) selectCity(row);
    });

    if (dom.qualityPreset) {
      dom.qualityPreset.addEventListener('click', (event) => {
        const chip = event.target.closest('[data-quality]');
        if (!chip) return;
        const preset = QUALITY_PRESETS[chip.dataset.quality];
        if (!preset) return;
        applyQuality({ preset: chip.dataset.quality, dpr: preset.dpr, fps: preset.fps });
      });
    }

    if (dom.qualityDpr) {
      dom.qualityDpr.addEventListener('input', () => {
        applyQuality({ preset: 'custom', dpr: Number(dom.qualityDpr.value) });
      });
    }

    if (dom.qualityFps) {
      dom.qualityFps.addEventListener('input', () => {
        applyQuality({ preset: 'custom', fps: Number(dom.qualityFps.value) });
      });
    }

    const idleRow = document.querySelector('.quality-idle-row');
    if (idleRow) {
      idleRow.addEventListener('click', (event) => {
        // The row is a div: toggle the checkbox ourselves and keep the click
        // from reaching the dialog (which used to collapse the panel).
        event.preventDefault();
        event.stopPropagation();
        if (event.target === dom.qualityIdle) return;
        dom.qualityIdle.checked = !dom.qualityIdle.checked;
        dom.qualityIdle.dispatchEvent(new Event('change', { bubbles: false }));
      });
    }

    if (dom.qualityIdle) {
      dom.qualityIdle.addEventListener('change', (event) => {
        event.stopPropagation();
        applyQuality({ idle: dom.qualityIdle.checked });
      });
    }

    if (dom.qualityRecommend) {
      dom.qualityRecommend.addEventListener('click', () => {
        const screen = Math.max(window.screen.width, window.screen.height) * (window.devicePixelRatio || 1);
        const dpr = screen >= 3200 ? 0.75 : screen >= 2200 ? 1 : 1.25;
        applyQuality({ preset: 'custom', dpr });
        renderQuality();
      });
    }

    dom.useMyLocation.addEventListener('click', useMyLocation);

    dom.refresh.addEventListener('click', () => {
      if (!dom.toggle.checked) {
        save({ realWeather: true });
        dom.toggle.checked = true;
      }
      dispatchChanged();
      if (dom.cityHint) {
        dom.cityHint.textContent = i18nText(
          'settings.refreshing',
          '正在刷新真实天气…'
        );
      }
    });

    document.addEventListener('xeno:weather-status', (event) => {
      if (!dom.dialog || !dom.dialog.open) return;
      const detail = event.detail || {};
      if (!dom.cityHint) return;
      if (detail.ok) {
        dom.cityHint.textContent =
          i18nText('settings.weatherUpdated', '', { provider: detail.provider || '' }) ||
          `已更新：${detail.provider || ''} 获取成功。`;
      } else {
        dom.cityHint.textContent = i18nText('settings.weatherFailed', '', {
          message:
            detail.message || i18nText('settings.unknownReason', '未知原因')
        }) || `获取失败：${
          detail.message || '未知原因'
        }。${
          (settings().provider || 'open-meteo') === 'caiyun' &&
          !(window.xenoAndroid && window.xenoAndroid.fetchJson) &&
          typeof window.xenoFetch !== 'function'
            ? i18nText(
                'settings.proxyNeeded',
                '彩云接口不支持浏览器直连，请填写代理地址。'
              )
            : ''
        }`;
      }
    });
  }

  function syncLanguageSwitch() {
    if (!dom.languageSwitch) return;
    const lang = window.XenoI18n ? window.XenoI18n.get() : 'zh';
    dom.languageSwitch.querySelectorAll('[data-lang]').forEach((button) => {
      const active = button.dataset.lang === lang;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-checked', active ? 'true' : 'false');
    });
  }

  // ---------------------------------------------------------------
  // Update check: asks the public GitHub release feed for the newest
  // tag and compares it with the version baked into js/data.js.
  // ---------------------------------------------------------------

  const RELEASE_API =
    'https://api.github.com/repos/gebilaowang66662/XenoWeather/releases/latest';
  const RELEASE_PAGE = 'https://github.com/gebilaowang66662/XenoWeather/releases/latest';

  function currentVersion() {
    const app = (window.XENO_DATA && window.XENO_DATA.app) || {};
    return String(app.version || '0.0.0');
  }

  function versionParts(text) {
    return String(text || '')
      .trim()
      .replace(/^v/i, '')
      .split(/[.+-]/)
      .map((part) => parseInt(part, 10))
      .map((value) => (Number.isFinite(value) ? value : 0));
  }

  function compareVersions(a, b) {
    const left = versionParts(a);
    const right = versionParts(b);
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index += 1) {
      const x = left[index] || 0;
      const y = right[index] || 0;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }

  function updateHint(zh, en) {
    return window.XenoI18n && window.XenoI18n.get() === 'en' ? en : zh;
  }

  function setUpdatestatus(text, tone) {
    if (!dom.updateStatus) return;
    dom.updateStatus.textContent = text;
    dom.updateStatus.dataset.tone = tone || '';
  }

  async function checkForUpdates() {
    if (!dom.checkUpdate) return;
    if (dom.checkUpdate.disabled) return;
    const current = currentVersion();
    dom.checkUpdate.disabled = true;
    setUpdatestatus(updateHint('正在检查…', 'Checking…'), 'pending');
    try {
      const response = await fetch(RELEASE_API, {
        headers: { Accept: 'application/vnd.github+json' },
        cache: 'no-store'
      });
      if (!response.ok) throw new Error('HTTP ' + response.status);
      const payload = await response.json();
      const latestTag = String(payload.tag_name || '').trim();
      const latest = latestTag.replace(/^v/i, '');
      if (!latest) throw new Error('no tag');
      if (compareVersions(latest, current) > 0) {
        setUpdatestatus('', 'newer');
        if (dom.updateStatus) {
          const link = document.createElement('a');
          link.href = payload.html_url || RELEASE_PAGE;
          link.target = '_blank';
          link.rel = 'noreferrer';
          link.className = 'text-link';
          link.textContent = updateHint(
            '发现新版本 v' + latest + '，去下载',
            'Version v' + latest + ' is available - download'
          );
          dom.updateStatus.appendChild(
            document.createTextNode(updateHint('当前 v' + current + '，', 'You have v' + current + '. '))
          );
          dom.updateStatus.appendChild(link);
        }
      } else {
        setUpdatestatus(updateHint('已是最新版本 v' + current, 'Up to date (v' + current + ')'), 'ok');
      }
    } catch (error) {
      // Offline is the common case; keep the message calm and actionable.
      setUpdatestatus(
        updateHint('检查失败，请检查网络后重试', 'Check failed - check your connection'),
        'error'
      );
    } finally {
      dom.checkUpdate.disabled = false;
    }
  }
  function open() {
    if (!dom.dialog || dom.dialog.open) return;
    switchTab('data');
    syncLanguageSwitch();
    if (dom.aboutVersion) dom.aboutVersion.textContent = currentVersion();
    const desktop = window.xenoDesktop || null;
    if (dom.aboutElectron) {
      dom.aboutElectron.textContent = desktop ? desktop.electron : 'Web';
    }
    if (dom.aboutChrome) {
      dom.aboutChrome.textContent = desktop ? desktop.chrome : '—';
    }
    if (dom.aboutDataDir) {
      dom.aboutDataDir.textContent = '—';
      if (desktop && typeof desktop.dataDir === 'function') {
        desktop
          .dataDir()
          .then((info) => {
            dom.aboutDataDir.textContent = (info && info.dir) || '—';
          })
          .catch(() => {
            /* older shell */
          });
      }
    }
    renderLocation();
    renderProviders();
    if (dom.cityHint) {
      dom.cityHint.textContent = hintText(
        '在手机上使用「我的位置」需要授予定位权限；浏览器需在 https 或 localhost 下才能定位。',
        'On phones, "Use my location" needs permission; browsers need https or localhost.'
      );
    }
    if (dom.cityResults) dom.cityResults.innerHTML = '';
    dom.dialog.showModal();
    // fade the first panel's blocks in so the dialog is not a wall of text
    if (window.xenoStaggerIn) {
      window.xenoStaggerIn(
        dom.dialog.querySelector('.settings-tab-panel:not([hidden])'),
        '.settings-block, .about-card, .sponsor-card, .lang-option',
        { step: 24, limit: 8 }
      );
    }
    document.body.classList.add('is-locked');
  }

  function init() {
    cacheDom();
    if (!dom.dialog) return;
    bind();
    renderLocation();
    renderQuality();
    renderProviders();
  }

  window.XenoSettings = {
    init,
    open,
    refresh: () => {
      renderLocation();
      renderProviderDetail();
    }
  };
  bindSponsorLinks();
})();
