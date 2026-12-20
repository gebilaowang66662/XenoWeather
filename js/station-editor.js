/* XenoWeather — custom observatory management (create / edit / delete). */

(function () {
  'use strict';

  const $ = (selector, root) => (root || document).querySelector(selector);
  const FORM_IDS = [
    'planet',
    'site',
    'planetEn',
    'coords',
    'temp',
    'high',
    'low',
    'condition',
    'icon',
    'pressure',
    'wind',
    'visibility',
    'gravity',
    'fact',
    'colorTop',
    'colorMid',
    'colorHorizon',
    'colorAccent',
    'colorOrb',
    'effect',
    'terrain',
    'orb',
    'type',
    'atmosphere'
  ];

  const state = {
    editingId: null,
    // Weather tags of the station being edited, plus the index in edit mode.
    weather: [],
    weatherEdit: -1,
    pendingDelete: null,
    pendingTimer: null,
    manage: false,
    selected: new Set(),
    batchConfirm: false
  };

  let dom = null;

  function cacheDom() {
    dom = {
      dialog: $('#station-editor-dialog'),
      form: $('#editor-form'),
      title: $('#editor-title'),
      close: $('#close-editor'),
      cancel: $('#cancel-editor'),
      remove: $('#delete-station'),
      error: $('#editor-error'),
      list: $('#custom-list'),
      hint: $('#custom-hint'),
      manage: $('#custom-manage'),
      selectAll: $('#custom-select-all'),
      deleteSelected: $('#custom-delete'),
      cancelManage: $('#custom-cancel')
    };
  }

  function dispatchChange() {
    document.dispatchEvent(new CustomEvent('xeno:stations-changed'));
  }

  function emitChange() {
    dispatchChange();
  }

  function localClock() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`;
  }

  function field(name) {
    return dom.form.elements.namedItem(name);
  }

  function setField(name, value) {
    const input = field(name);
    if (input) input.value = value === undefined || value === null ? '' : value;
  }
  function english() {
    return Boolean(window.XenoSceneI18n && window.XenoSceneI18n.isEnglish());
  }

  function presetList() {
    const api = window.XenoWeatherPresets;
    return api && Array.isArray(api.all) ? api.all : [];
  }

  // ---- weather tags -------------------------------------------------
  // A station carries a list of weather entries. The first one is the current
  // weather (hero + scene effect), the rest feed the 15-day forecast weighted by
  // their chance.
  function weField(name) {
    return document.querySelector('[data-we="' + name + '"]');
  }

  const WINDOW_LABELS = {
    all: '全天',
    day: '白昼',
    night: '夜间',
    dawn: '清晨',
    dusk: '黄昏'
  };

  function emptyWeather() {
    return {
      label: '',
      icon: 'clouds',
      detail: '',
      effect: 'clouds',
      chance: 30,
      window: 'all',
      season: null
    };
  }

  function weatherFromRecord(record) {
    if (record && Array.isArray(record.weather) && record.weather.length) {
      return record.weather
        .filter((item) => item && item.label)
        .map((item) => ({
          label: String(item.label).slice(0, 16),
          icon: item.icon || 'clouds',
          detail: item.detail || '',
          effect: item.effect || 'clouds',
          chance: Number.isFinite(Number(item.chance))
            ? Math.max(0, Math.min(100, Number(item.chance)))
            : 30,
          window: WINDOW_LABELS[item.window] ? item.window : 'all',
          season: item.season || null
        }));
    }
    // Old records had a single condition plus an optional secondary weather.
    const list = [];
    if (record && record.condition) {
      list.push({
        label: record.condition,
        icon: record.icon || 'clouds',
        detail: record.conditionDetail || '',
        effect: record.effect || 'clouds',
        chance: 60,
        window: 'all',
        season: null
      });
      if (record.secondaryCondition) {
        list.push({
          label: record.secondaryCondition,
          icon: record.secondaryIcon || 'calm',
          detail: '',
          effect: record.effect || 'clouds',
          chance: 25,
          window: 'all',
          season: null
        });
      }
    }
    return list;
  }

  // Presets live inside the editor: a chip fills description, detail, effect
  // and icon at once, and shows the weather glyph on the left.
  function renderWeatherPresets() {
    const box = document.querySelector('[data-weather-presets]');
    if (!box) return;
    box.textContent = '';
    presetList().forEach((preset) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'editor-chip weather-preset';
      chip.dataset.preset = preset.id;
      chip.innerHTML =
        '<span class="weather-preset__icon">' +
        weatherGlyph(preset.icon) +
        '</span><span>' +
        (english() ? preset.en : preset.zh) +
        '</span>';
      chip.addEventListener('click', () => {
        const icon = weField('icon');
        const label = weField('label');
        const detail = weField('detail');
        const effect = weField('effect');
        if (icon) icon.value = preset.icon;
        if (label) label.value = preset.zh;
        if (detail) detail.value = preset.detail || '';
        if (effect) effect.value = preset.effect || 'clouds';
        updateWeatherPreview();
        Array.from(box.querySelectorAll('.weather-preset')).forEach((item) => {
          item.classList.toggle('is-active', item === chip);
        });
      });
      box.appendChild(chip);
    });
  }

  function updateWeatherPreview() {
    const picker = weField('icon');
    const preview = document.querySelector('[data-we-preview]');
    if (preview && picker) preview.innerHTML = weatherGlyph(picker.value);
  }

  function fillWeatherControls() {
    const iconSelect = weField('icon');
    const effectSelect = weField('effect');
    const icons = field('icon');
    const effects = field('effect');
    if (iconSelect && icons && !iconSelect.options.length) {
      Array.from(icons.options).forEach((option) => {
        const copy = document.createElement('option');
        copy.value = option.value;
        copy.textContent = option.textContent;
        iconSelect.appendChild(copy);
      });
    }
    if (effectSelect && effects && !effectSelect.options.length) {
      Array.from(effects.options).forEach((option) => {
        const copy = document.createElement('option');
        copy.value = option.value;
        copy.textContent = option.textContent;
        effectSelect.appendChild(copy);
      });
    }
    fillSeasonSelects();
    bindWeatherCustomControls();
    renderWeatherPresets();
    const picker = weField('icon');
    if (picker && !picker.dataset.bound) {
      picker.dataset.bound = '1';
      picker.addEventListener('change', updateWeatherPreview);
    }
    updateWeatherPreview();
    renderWeatherTags();
  }

  function weatherGlyph(name) {
    const api = window.XenoIcons;
    const value = name || 'clouds';
    if (api && typeof api.icon === 'function') return api.icon(value, 'sm');
    return '';
  }

  /* ---------- custom icons and seasonal weather tags ---------- */

  const MONTH_EN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function monthLabel(month) {
    return english() ? MONTH_EN[month - 1] : month + ' 月';
  }

  function fillSeasonSelects() {
    ['seasonFrom', 'seasonTo'].forEach((name) => {
      const select = weField(name);
      if (!select || select.options.length) return;
      const all = document.createElement('option');
      all.value = '';
      all.textContent = t('editor.seasonAll') || '全年';
      select.appendChild(all);
      for (let month = 1; month <= 12; month += 1) {
        const option = document.createElement('option');
        option.value = String(month);
        option.textContent = monthLabel(month);
        select.appendChild(option);
      }
    });
  }

  // The icon select can hold a value that is not one of the built-in glyphs:
  // an emoji or a small data URL. A "custom" option is added on the fly.
  function setIconValue(value) {
    const select = weField('icon');
    if (!select) return;
    const target =
      value === undefined || value === null || value === ''
        ? 'clouds'
        : String(value);
    Array.from(select.querySelectorAll('option[data-custom-icon]')).forEach(
      (option) => option.remove()
    );
    const exists = Array.from(select.options).some(
      (option) => option.value === target
    );
    if (!exists) {
      const option = document.createElement('option');
      option.value = target;
      option.dataset.customIcon = '1';
      option.textContent = english() ? 'Custom' : '自定义';
      select.appendChild(option);
    }
    select.value = target;
    const emoji = weField('iconEmoji');
    if (emoji) {
      emoji.value = target.indexOf('data:') === 0 ? '' : target;
    }
    updateWeatherPreview();
  }

  function readAsText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(file);
    });
  }

  function readAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  function shrinkToPng(dataUrl) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        try {
          const size = 96;
          const width = image.naturalWidth || image.width || size;
          const height = image.naturalHeight || image.height || size;
          const scale = Math.min(size / width, size / height);
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const context = canvas.getContext('2d');
          context.clearRect(0, 0, size, size);
          context.drawImage(
            image,
            (size - width * scale) / 2,
            (size - height * scale) / 2,
            width * scale,
            height * scale
          );
          resolve(canvas.toDataURL('image/png'));
        } catch (error) {
          reject(error);
        }
      };
      image.onerror = () => reject(new Error('image'));
      image.src = dataUrl;
    });
  }

  async function readCustomIconFile(file) {
    if (!file) return;
    const type = file.type || '';
    if (type === 'image/svg+xml' || /\.svg$/i.test(file.name || '')) {
      const text = await readAsText(file);
      if (text.length > 12000) {
        aiHint(t('editor.weIconTooBig') || '图标文件太大（建议 12 KB 以内）。');
        return;
      }
      setIconValue(
        'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)
      );
      return;
    }
    if (!/^image\//.test(type)) {
      aiHint(t('editor.weIconBad') || '请选择 PNG 或 SVG 图片。');
      return;
    }
    const dataUrl = await readAsDataUrl(file);
    const png = await shrinkToPng(dataUrl);
    if (png.length > 24000) {
      aiHint(t('editor.weIconTooBig') || '图标文件太大（建议 12 KB 以内）。');
      return;
    }
    setIconValue(png);
  }

  function bindWeatherCustomControls() {
    const emoji = weField('iconEmoji');
    const pick = weField('iconPick');
    const file = weField('iconFile');
    if (emoji && !emoji.dataset.bound) {
      emoji.dataset.bound = '1';
      emoji.addEventListener('input', () => {
        const value = emoji.value.trim();
        if (value) setIconValue(value);
      });
      emoji.addEventListener('change', () => {
        if (!emoji.value.trim()) setIconValue('clouds');
      });
    }
    if (pick && file && !pick.dataset.bound) {
      pick.dataset.bound = '1';
      pick.addEventListener('click', () => file.click());
      file.addEventListener('change', () => {
        const chosen = file.files && file.files[0];
        file.value = '';
        readCustomIconFile(chosen).catch(() => {
          aiHint(t('editor.weIconBad') || '无法读取这个图标文件。');
        });
      });
    }
  }

  function setWeatherEditorOpen(open) {
    const panel = document.querySelector('[data-weather-editor]');
    if (panel) panel.hidden = !open;
    const commit = weField('commit');
    if (commit) {
      commit.textContent = state.weatherEdit >= 0
        ? t('editor.weUpdate') || '更新'
        : t('editor.weAdd') || '添加';
    }
  }

  function renderWeatherTags() {
    const box = document.querySelector('[data-weather-tags]');
    if (!box) return;
    box.textContent = '';
    state.weather.forEach((item, index) => {
      const tag = document.createElement('button');
      tag.type = 'button';
      tag.className = 'editor-chip weather-tag';
      if (index === state.weatherEdit) tag.classList.add('is-editing');
      if (index === 0) tag.classList.add('is-primary');
      tag.dataset.index = String(index);
      tag.innerHTML =
        '<span class="weather-tag__icon">' +
        weatherGlyph(item.icon) +
        '</span>' +
        '<span class="weather-tag__label">' +
        (index === 0 ? '主 · ' : '') +
        escapeHtml(item.label) +
        '</span>' +
        '<span class="weather-tag__meta">' +
        (item.chance ? item.chance + '%' : '') +
        (item.detail ? ' · ' + escapeHtml(item.detail) : '') +
        (item.season &&
        window.XenoWeatherTags &&
        window.XenoWeatherTags.monthOf
          ? ' · ' +
            (function () {
              const range = window.XenoWeatherTags.monthOf(item.season);
              return range.from + '–' + range.to + (english() ? '' : ' 月');
            })()
          : '') +
        '</span>' +
        '<span class="weather-tag__x" data-remove="' + index + '" role="button" title="删除">✕</span>';
      tag.addEventListener('click', (event) => {
        if (event.target && event.target.dataset
          && event.target.dataset.remove !== undefined) {
          event.preventDefault();
          event.stopPropagation();
          state.weather.splice(index, 1);
          state.weatherEdit = -1;
          state.dirty = true;
          setWeatherEditorOpen(false);
          fillWeatherEditor(emptyWeather());
          renderWeatherTags();
          syncLegacyWeather();
          return;
        }
        editWeather(index);
      });
      box.appendChild(tag);
    });

    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'editor-chip editor-chip--add';
    add.dataset.weatherAdd = '1';
    add.textContent = '+ ' + (t('editor.weAdd') || '添加');
    add.addEventListener('click', () => {
      state.weatherEdit = -1;
      fillWeatherEditor(emptyWeather());
      setWeatherEditorOpen(true);
      renderWeatherTags();
      const label = weField('label');
      if (label) label.focus();
    });
    box.appendChild(add);

    if (!state.weather.length) {
      const hint = document.createElement('span');
      hint.className = 'weather-tags__empty';
      hint.textContent =
        t('editor.weEmpty') || '还没有天气，点「+ 添加」开始';
      box.appendChild(hint);
    }
  }

  function escapeHtml(value) {
    return String(value || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function readWeatherEditor() {
    const icon = weField('icon');
    const label = weField('label');
    const detail = weField('detail');
    const effect = weField('effect');
    const windowField = weField('window');
    const chance = weField('chance');
    const seasonFrom = weField('seasonFrom');
    const seasonTo = weField('seasonTo');
    const from = seasonFrom && seasonFrom.value ? Number(seasonFrom.value) : 0;
    const to = seasonTo && seasonTo.value ? Number(seasonTo.value) : 0;
    const season =
      from && to && window.XenoWeatherTags && window.XenoWeatherTags.monthRange
        ? window.XenoWeatherTags.monthRange(from, to)
        : null;
    return {
      label: label ? label.value.trim().slice(0, 16) : '',
      icon: icon ? icon.value : 'clouds',
      detail: detail ? detail.value.trim().slice(0, 20) : '',
      effect: effect ? effect.value : 'clouds',
      window: windowField ? windowField.value : 'all',
      chance: chance
        ? Math.max(0, Math.min(100, Number(chance.value) || 0))
        : 30,
      season
    };
  }

  function fillWeatherEditor(item) {
    const value = item || emptyWeather();
    const icon = weField('icon');
    const label = weField('label');
    const detail = weField('detail');
    const effect = weField('effect');
    const windowField = weField('window');
    const chance = weField('chance');
    setIconValue(value.icon);
    if (label) label.value = value.label;
    if (detail) detail.value = value.detail;
    if (effect) effect.value = value.effect;
    if (windowField) windowField.value = value.window;
    if (chance) chance.value = value.chance;
    const range =
      value.season && window.XenoWeatherTags && window.XenoWeatherTags.monthOf
        ? window.XenoWeatherTags.monthOf(value.season)
        : null;
    const from = weField('seasonFrom');
    const to = weField('seasonTo');
    if (from) from.value = range ? String(range.from) : '';
    if (to) to.value = range ? String(range.to) : '';
    const emoji = weField('iconEmoji');
    if (emoji && value.icon && value.icon.indexOf('data:') !== 0) {
      const builtin = ['clouds','clear','rain','drizzle','sleet','storm','snow','blizzard','hail','fog','tornado','haze','dust','ash','heat','frost','ice','wind','calm','methane','acid','geyser','aurora','diamond','sun'];
      emoji.value = builtin.indexOf(value.icon) >= 0 ? '' : value.icon;
    }
    updateWeatherPreview();
  }

  function editWeather(index) {
    const item = state.weather[index];
    if (!item) return;
    state.weatherEdit = index;
    fillWeatherEditor(item);
    setWeatherEditorOpen(true);
    renderWeatherTags();
    const label = weField('label');
    if (label) label.focus();
  }

  function commitWeather() {
    const item = readWeatherEditor();
    if (!item.label) {
      aiHint(t('editor.weNeedLabel') || '天气描述不能为空。');
      return;
    }
    if (state.weatherEdit >= 0) {
      state.weather[state.weatherEdit] = item;
    } else {
      state.weather.push(item);
    }
    state.weatherEdit = -1;
    state.dirty = true;
    fillWeatherEditor(emptyWeather());
    setWeatherEditorOpen(false);
    renderWeatherTags();
    syncLegacyWeather();
  }

  // The rest of the app still reads the single condition fields.
  function syncLegacyWeather() {
    const primary = state.weather[0];
    setField('condition', primary ? primary.label : '');
    setField('icon', primary ? primary.icon : 'clouds');
    setField('effect', primary ? primary.effect : 'clouds');
    setField('conditionDetail', primary ? primary.detail : '');
    const second = state.weather[1];
    setField('secondaryCondition', second ? second.label : '');
    setField('secondaryIcon', second ? second.icon : 'calm');
  }

  // One preset fills the description, icon, effect, detail and secondary weather.
  function applyWeatherPreset(id) {
    const api = window.XenoWeatherPresets;
    const preset = api && api.byId ? api.byId(id) : null;
    if (!preset) return false;
    state.dirty = true;
    setField('condition', preset.zh);
    setField('icon', preset.icon);
    setField('effect', preset.effect);
    if (preset.detail) setField('conditionDetail', preset.detail);
    if (preset.secondary) setField('secondaryCondition', preset.secondary);
    if (preset.secondaryIcon) setField('secondaryIcon', preset.secondaryIcon);
    // No preset chips any more: only the values matter.
    aiHint(
      (t('editor.presetApplied') || '已套用天气预设') +
        '：' +
        (english() ? preset.en : preset.zh)
    );
    return true;
  }

  function typeList() {
    return (window.XenoBodyTypes && window.XenoBodyTypes.all) || [];
  }

  function currentType() {
    const select = field('type');
    return select && select.value ? select.value : 'planet';
  }

  function typeDef(id) {
    const list = typeList();
    return list.find((item) => item.id === id) || list[0] || null;
  }

  function fillTypeSelect() {
    const select = field('type');
    if (!select || select.options.length) return;
    typeList().forEach((item) => {
      const option = document.createElement('option');
      option.value = item.id;
      option.textContent = english() ? item.en : item.zh;
      select.appendChild(option);
    });
  }

  function typeFieldsBox() {
    return document.getElementById('editor-type-fields');
  }

  function renderTypeFields(typeId, values) {
    const box = typeFieldsBox();
    if (!box) return;
    const def = typeDef(typeId);
    if (!def) {
      box.innerHTML = '';
      return;
    }
    const data = values || {};
    box.innerHTML = def.fields
      .map((item) => {
        const label = english() ? item.en : item.zh;
        const hintText = english() ? item.hintEn || item.hint : item.hint;
        const hint = hintText ? `<small>${hintText}</small>` : '';
        const value = data[item.key] === undefined ? '' : String(data[item.key]);
        // A field with fixed choices renders as a select; everything else is a
        // free-text input.
        if (Array.isArray(item.options) && item.options.length) {
          const options = item.options
            .map((option) => {
              const text = english() ? option.en : option.zh;
              const selected = option.value === value ? ' selected' : '';
              return `<option value="${option.value}"${selected}>${text}</option>`;
            })
            .join('');
          return (
            '<label class="field">' +
            `<span><span>${label}</span>${hint}</span>` +
            `<select name="tf-${item.key}" data-type-field="${item.key}">${options}</select>` +
            '</label>'
          );
        }
        return (
          '<label class="field">' +
          `<span><span>${label}</span>${hint}</span>` +
          `<input name="tf-${item.key}" type="text" maxlength="40" data-type-field="${item.key}" ` +
          `placeholder="${(english() ? item.phEn || item.ph : item.ph) || ''}" value="${value.replace(/"/g, '&quot;')}">` +
          '</label>'
        );
      })
      .join('');
  }

  function readTypeData() {
    const box = typeFieldsBox();
    const data = {};
    if (!box) return data;
    box.querySelectorAll('[data-type-field]').forEach((input) => {
      const key = input.getAttribute('data-type-field');
      const value = input.value.trim();
      if (value) data[key] = value;
    });
    return data;
  }

  function applyTypePreset(typeId) {
    const def = typeDef(typeId);
    if (!def || !def.preset) return;
    const preset = def.preset;
    if (preset.top) setField('colorTop', preset.top);
    if (preset.mid) setField('colorMid', preset.mid);
    if (preset.horizon) setField('colorHorizon', preset.horizon);
    if (preset.accent) setField('colorAccent', preset.accent);
    if (preset.orbColor) setField('colorOrb', preset.orbColor);
    if (def.defaultEffect) setField('effect', def.defaultEffect);
    if (def.defaultTerrain) setField('terrain', def.defaultTerrain);
    if (def.defaultOrb) setField('orb', def.defaultOrb);
    syncOrbField(typeId);
  }

  function readForm() {
    const colors = {
      top: field('colorTop').value,
      mid: field('colorMid').value,
      horizon: field('colorHorizon').value,
      accent: field('colorAccent').value,
      orb: field('colorOrb').value
    };
    const themed = window.XenoTheme;
    colors.low = themed ? themed.lighten(colors.mid, 0.42) : colors.mid;
    colors.accent2 = themed ? themed.darken(colors.accent, 0.22) : colors.accent;

    const temp = Number(field('temp').value);
    const highRaw = field('high').value;
    const lowRaw = field('low').value;

    return {
      v: 2,
      type: currentType(),
      planet: field('planet').value.trim(),
      site: field('site').value.trim(),
      planetEn: field('planetEn').value.trim() || 'CUSTOM',
      siteEn: 'CUSTOM STATION',
      coords: field('coords').value.trim() || '00.0°N · 000.0°E',
      temp,
      high: highRaw === '' ? Math.round(temp + 4) : Number(highRaw),
      low: lowRaw === '' ? Math.round(temp - 6) : Number(lowRaw),
      weather: state.weather.slice(),
      condition: field('condition').value.trim(),
      icon: field('icon').value,
      conditionDetail: field('conditionDetail')
        ? field('conditionDetail').value.trim()
        : '',
      secondaryCondition: field('secondaryCondition')
        ? field('secondaryCondition').value.trim()
        : '',
      secondaryIcon: field('secondaryIcon')
        ? field('secondaryIcon').value
        : 'calm',
      pressure: field('pressure').value.trim() || '1.0 bar',
      wind: field('wind').value.trim() || '8 km/h',
      visibility: field('visibility').value.trim() || '20 km',
      gravity: field('gravity').value.trim() || '1.0 g',
      fact: field('fact').value.trim() || '这是一座由观测者自己定义的虚构观测站。',
      colors,
      effect: field('effect').value,
      terrain: field('terrain').value,
      orb: field('orb').value,
      atmosphere: field('atmosphere').value.trim(),
      data: readTypeData(),
      localTime: localClock()
    };
  }

  // ---------------------------------------------------------------
  // AI assist: copy a fill-in spec, paste the JSON the model returns
  // ---------------------------------------------------------------

  function selectOptions(name) {
    const element = field(name);
    if (!element || !element.options) return [];
    return Array.from(element.options).map((option) => option.value);
  }

  // Types where a planet hanging in the sky makes no sense (the body itself
  // fills the view). They always render with orb: none.
  function typeAllowsOrb(typeId) {
    const def = typeDef(typeId);
    return !def || def.allowOrb !== false;
  }

  function noOrbTypeNames() {
    return typeList()
      .filter((def) => def.allowOrb === false)
      .map((def) => (english() ? def.en : def.zh))
      .join('、');
  }

  function syncOrbField(typeId) {
    const select = field('orb');
    if (!select) return;
    const allowed = typeAllowsOrb(typeId);
    select.disabled = !allowed;
    select.dataset.locked = allowed ? 'false' : 'true';
    select.title = allowed
      ? ''
      : english()
        ? 'This body type has no sky orb'
        : t('editor.noOrb') || '该天体类型没有天际行星';
    if (!allowed) {
      select.value = 'none';
    }
  }
  function aiFields() {
    return {
      type: '天体类型：' + typeList().map((item) => item.id).join(' | '),
      planet: '天体名称（中文，2-10 字）',
      site: '观测站名称（中文）',
      planetEn: '天体英文名（全大写，可空）',
      coords: '坐标，形如 12.0°N · 40.0°E',
      temp: '当前温度，数字（摄氏度）',
      high: '最高温度，数字',
      low: '最低温度，数字',
      weatherPreset:
        '可选天气预设（科幻风格优先）：' +
        presetList()
          .map((item) => item.id + '=' + item.zh)
          .join(' | '),
      condition: '天气描述（中文短句，如 硫酸云层 · 微风）',
      icon: '天气图标：' + selectOptions('icon').join(' | '),
      weather:
        '天气标签数组，2-4 条，第一条是主天气：' +
        '[{label:中文2-6字, icon:' + selectOptions('icon').join('|') + ', ' +
        'detail:中文短句, effect:' + selectOptions('effect').join('|') + ', ' +
        'window:all|day|night|dawn|dusk, chance:0-100}]',
      conditionDetail: '天气细节（中文短句，如 持续 4 小时）',
      secondaryCondition: '第二种天气（中文短句，如 薄云）',
      secondaryIcon: '第二种天气图标：' + selectOptions('icon').join(' | '),
      pressure: '气压文本，如 1.2 bar',
      wind: '风速文本，如 12 km/h',
      visibility: '能见度文本，如 18 km',
      gravity: '重力文本，如 0.8 g',
      atmosphere: '大气成分，逗号分隔，如 氮 78, 氧 21',
      fact: '一句设定说明（中文，40 字以内）',
      colorTop: '天空顶部颜色 #RRGGBB',
      colorMid: '天空中部颜色 #RRGGBB',
      colorHorizon: '地平线颜色 #RRGGBB',
      colorAccent: '强调色 #RRGGBB',
      effect: '粒子效果：' + selectOptions('effect').join(' | '),
      terrain: '地表：' + selectOptions('terrain').join(' | '),
      orb: '天际球体：' + selectOptions('orb').join(' | ') + '（' + noOrbTypeNames() + ' 只能用 none）',
      data: '该天体类型的专属字段对象，键见下方说明'
    };
  }

  function aiPrompt() {
    const fields = aiFields();
    const lines = [];
    lines.push('你是 XenoWeather 的天体数据生成器。');
    lines.push('请只输出一个 JSON 对象，不要解释、不要 Markdown 代码块。');
    lines.push('字段与要求：');
    Object.keys(fields).forEach((key) => {
      lines.push(`- ${key}: ${fields[key]}`);
    });
    // Every type is described up front: one prompt is enough to ask for any
    // kind of body ("give me a black hole") and get a complete data object.
    lines.push('');
    lines.push('可选 type（天体类型）与各自的 data 字段，任选一种：');
    typeList().forEach((def) => {
      const label = english() ? def.en : def.zh;
      const keys = def.fields
        .map(
          (item) =>
            item.key +
            '（' +
            (english() ? item.en : item.zh) +
            '，如 ' +
            (item.ph || '') +
            '）'
        )
        .join('、');
      lines.push('- ' + def.id + '（' + label + '）：' + keys);
    });
    lines.push('');
    lines.push('规则：type 只能取上面列出的 id；data 只填该类型的字段，其他键会被忽略。');
    lines.push(
      '另外：' +
        noOrbTypeNames() +
        ' 这类天体没有天际行星，orb 必须写 none，colorOrb 保持与 colorAccent 一致即可。'
    );
    lines.push('示例：');
    const planetDef = typeDef('planet');
    const exampleData = {};
    if (planetDef) {
      planetDef.fields.slice(0, 3).forEach((item) => {
        exampleData[item.key] = item.ph || '';
      });
    }
    lines.push(
      JSON.stringify(
        {
          type: 'planet',
          planet: '塔图因',
          site: '沙丘观测站',
          planetEn: 'TATOOINE',
          coords: '12.0°N · 40.0°E',
          temp: 42,
          high: 47,
          low: 31,
          condition: '双日炙烤 · 干热风',
          icon: 'clear',
          pressure: '0.9 bar',
          wind: '18 km/h',
          visibility: '24 km',
          gravity: '0.9 g',
          atmosphere: '氮 78, 氧 21',
          fact: '双恒星系统里的沙漠行星，正午地表温度足以煎蛋。',
          colorTop: '#2a1608',
          colorMid: '#8a5220',
          colorHorizon: '#f0b463',
          colorAccent: '#ffcf7a',
          effect: 'dust',
          terrain: 'dunes',
          orb: 'none',
          data: exampleData
        },
        null,
        2
      )
    );
    lines.push('现在请生成一个新的天体配置。');
    return lines.join('\n');
  }

  function aiHint(message) {
    const hint = document.getElementById('editor-ai-hint');
    if (hint) hint.textContent = message;
  }

  async function copyAiPrompt() {
    const text = aiPrompt();
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        throw new Error('no clipboard');
      }
      aiHint(
        t('editor.promptCopied') ||
          '提示词已复制，发给任意 AI，让它按格式返回 JSON。'
      );
    } catch (error) {
      const box = document.getElementById('editor-ai-input');
      if (box) {
        box.value = text;
        box.focus();
        box.select();
      }
      aiHint('剪贴板不可用：提示词已填进下面的框，手动复制即可。');
    }
  }

  async function pasteAiResult() {
    const box = document.getElementById('editor-ai-input');
    try {
      if (navigator.clipboard && navigator.clipboard.readText) {
        const text = await navigator.clipboard.readText();
        if (text && box) {
          box.value = text;
          aiHint(t('editor.aiPasted') || '已从剪贴板粘贴，点「填入」。');
          return;
        }
      }
      throw new Error('no clipboard');
    } catch (error) {
      if (box) box.focus();
      aiHint(t('editor.aiPasteFailed') || '读取剪贴板失败：请手动粘贴到框里，再点「填入」。');
    }
  }

  function applyAiResult() {
    const box = document.getElementById('editor-ai-input');
    if (!box) return;
    let text = String(box.value || '').trim();
    if (!text) {
      aiHint(t('editor.aiEmpty') || '先把 AI 返回的 JSON 粘贴进来。');
      return;
    }
    // Chat models like to decorate JSON: fences, smart quotes, trailing commas
    // and a wrapper object. Normalise all of that before parsing.
    text = text
      .replace(/^```[a-z]*\s*/i, '')
      .replace(/```\s*$/i, '')
      .replace(/[\u201c\u201d]/g, '"')
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/,\s*([}\]])/g, '$1')
      .trim();
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) {
      aiHint('没找到 JSON 对象，请确认内容完整。');
      return;
    }
    let data;
    const slice = text.slice(start, end + 1);
    try {
      data = JSON.parse(slice);
    } catch (error) {
      // Last resort: drop the keys that are obviously not part of the shape.
      try {
        data = JSON.parse(slice.replace(/([{,])\s*\/\/[^\n]*/g, '$1'));
      } catch (error2) {
        aiHint(
          (t('editor.aiParseFailed') || 'JSON 解析失败：') +
            String((error && error.message) || error)
        );
        return;
      }
    }
    // A model may wrap the payload: {"data": {...}} / {"result": {...}}.
    if (data && typeof data === 'object' && !Array.isArray(data)) {
      const wrapper = ['data', 'result', 'answer', 'station', 'body'];
      const inner = wrapper
        .map((key) => data[key])
        .find((value) => value && typeof value === 'object' && !Array.isArray(value));
      if (inner && (inner.planet || inner.site || inner.condition)) {
        data = inner;
      }
    }

    let filled = 0;
    let skipped = 0;
    const fields = aiFields();

    // A weather array replaces the tag list outright.
    if (Array.isArray(data.weather) && data.weather.length) {
      const windows = { all: 1, day: 1, night: 1, dawn: 1, dusk: 1 };
      state.weather = data.weather
        .filter((item) => item && item.label)
        .slice(0, 6)
        .map((item) => ({
          label: String(item.label).slice(0, 16),
          icon: selectOptions('icon').includes(item.icon) ? item.icon : 'clouds',
          detail: String(item.detail || '').slice(0, 20),
          effect: selectOptions('effect').includes(item.effect)
            ? item.effect
            : 'clouds',
          window: windows[item.window] ? item.window : 'all',
          chance: Math.max(0, Math.min(100, Number(item.chance) || 30))
        }));
      state.weatherEdit = -1;
      renderWeatherTags();
      syncLegacyWeather();
      filled += 1;
    }

    // A preset fills several fields at once, so apply it before the rest.
    if (data.weatherPreset && applyWeatherPreset(data.weatherPreset)) {
      filled += 1;
    }

    // The type decides which extra inputs exist, so apply it first.
    if (data.type && typeof data.type === 'string') {
      const known = typeList().some((item) => item.id === data.type);
      if (known) {
        setField('type', data.type);
        applyTypePreset(data.type);
        renderTypeFields(data.type, {});
        filled += 1;
      } else {
        skipped += 1;
      }
    }

    Object.keys(fields).forEach((key) => {
      if (key === 'type' || key === 'data' || key === 'weatherPreset') return;
      // A locked orb select stays at none even if the model wrote something else.
      if (key === 'orb' && !typeAllowsOrb(field('type').value)) return;
      if (!(key in data)) return;
      const value = data[key];
      if (value === null || value === undefined || value === '') return;
      const element = field(key);
      if (element && element.tagName === 'SELECT') {
        const valid = Array.from(element.options).some(
          (option) => option.value === String(value)
        );
        if (!valid) {
          skipped += 1;
          return;
        }
      }
      if (element && element.type === 'color' && !/^#[0-9a-f]{6}$/i.test(String(value))) {
        skipped += 1;
        return;
      }
      setField(key, String(value));
      filled += 1;
    });

    const extra = data.data && typeof data.data === 'object' ? data.data : null;
    if (extra) {
      const fieldBox = typeFieldsBox();
      if (fieldBox) {
        fieldBox.querySelectorAll('[data-type-field]').forEach((input) => {
          const key = input.getAttribute('data-type-field');
          const value = extra[key];
          if (value === undefined || value === null || value === '') return;
          input.value = String(value);
          filled += 1;
        });
      }
    }

    const note = skipped ? '，跳过 ' + skipped + ' 个无效值' : '';
    aiHint(
      filled
        ? t('editor.aiFilled', { count: filled, note: note }) ||
          '已填入 ' + filled + ' 个字段' + note + '，检查后保存。'
        : 'JSON 里没有可识别的字段。'
    );
  }

  function bindAiAssist() {
    const copy = document.getElementById('editor-ai-copy');
    const paste = document.getElementById('editor-ai-paste');
    const apply = document.getElementById('editor-ai-apply');
    if (copy) copy.addEventListener('click', copyAiPrompt);
    if (paste) paste.addEventListener('click', pasteAiResult);
    if (apply) apply.addEventListener('click', applyAiResult);
    const clear = document.getElementById('editor-ai-clear');
    if (clear) clear.addEventListener('click', resetForm);
  }

  function showError(message) {
    if (!dom.error) return;
    dom.error.textContent = message;
    dom.error.hidden = !message;
  }

  function openEditor(id) {
    if (dom.dialog && dom.dialog.open) return;
    const custom = window.XenoStore.getCustom();
    const record = id ? custom.find((item) => item.id === id) : null;
    state.editingId = record ? record.id : null;
    state.openSnapshot = '';
    state.dirty = false;
    state.pendingDelete = null;

    fillTypeSelect();
    state.weather = weatherFromRecord(record);
    state.weatherEdit = -1;
    fillWeatherControls();
    fillWeatherEditor(emptyWeather());
    setWeatherEditorOpen(false);
    renderWeatherTags();
    syncLegacyWeather();
    if (window.XenoI18n && window.XenoI18n.apply && dom.dialog) {
      window.XenoI18n.apply(dom.dialog);
    }
    dom.title.textContent = record
      ? t('editor.editTitle') || '编辑天体'
      : t('editor.title') || '新建天体';
    dom.remove.hidden = !record;
    dom.remove.textContent = '删除天体';
    dom.remove.classList.remove('is-confirming');
    showError('');

    setField('planet', record ? record.planet : '');
    setField('site', record ? record.site : '');
    setField('planetEn', record ? record.planetEn : '');
    setField('coords', record ? record.coords : '');
    setField('temp', record ? record.temp : 12);
    setField('high', record ? record.high : '');
    setField('low', record ? record.low : '');
    setField('condition', record ? record.condition : '');
    setField('icon', record ? record.icon : 'clouds');
    setField(
      'conditionDetail',
      record && record.conditionDetail ? record.conditionDetail : ''
    );
    setField(
      'secondaryCondition',
      record && record.secondaryCondition ? record.secondaryCondition : ''
    );
    setField(
      'secondaryIcon',
      record && record.secondaryIcon ? record.secondaryIcon : 'calm'
    );
    setWeatherEditorOpen(false);
    setField('pressure', record ? record.pressure : '');
    setField('wind', record ? record.wind : '');
    setField('visibility', record ? record.visibility : '');
    setField('gravity', record ? record.gravity : '');
    setField('fact', record ? record.fact : '');
    setField('effect', record ? record.effect : 'clouds');
    setField('terrain', record ? record.terrain : 'mountains');
    setField('orb', record ? record.orb : 'none');
    setField('type', record && record.type ? record.type : 'planet');
    setField('atmosphere', record && record.atmosphere ? record.atmosphere : '');
    if (record) renderTypeFields(record.type || 'planet', record.data);
    else renderTypeFields('planet', {});
    bindImportExport();
    window.requestAnimationFrame(() => {
      state.openSnapshot = formSnapshot();
    });

    const colors =
      (record && record.colors) ||
      (typeDef(record && record.type ? record.type : 'planet') || {}).preset ||
      window.XenoStore.DEFAULT_THEME;
    setField('colorTop', colors.top);
    setField('colorMid', colors.mid);
    setField('colorHorizon', colors.horizon);
    setField('colorAccent', colors.accent);
    setField('colorOrb', colors.orb || colors.accent);
    if (!record) applyTypePreset('planet');

    dom.dialog.showModal();
    document.body.classList.add('is-locked');
    window.setTimeout(() => field('planet').focus(), 60);
  }

  // A toast, not the in-dialog hint: the editor is a modal <dialog>, so anything
  // appended inside it can end up behind the panel.
  // Export feedback is a line of text above the custom-station hint, so it is
  // readable on both platforms and never hidden behind a modal.
  function bindExportNoteClear() {
    const dialog = document.getElementById('settings-dialog');
    if (!dialog || dialog.dataset.exportNoteBound) return;
    dialog.dataset.exportNoteBound = '1';
    dialog.addEventListener('close', () => setExportNote(''));
  }

  function setExportNote(text) {
    let el = document.getElementById('custom-export-note');
    if (!el) {
      const hint = document.getElementById('custom-hint');
      if (!hint || !hint.parentElement) return;
      el = document.createElement('p');
      el.id = 'custom-export-note';
      el.className = 'custom-export-note';
      hint.parentElement.insertBefore(el, hint);
    }
    el.textContent = text || '';
    el.hidden = !text;
  }

  function showToast(message) {
    if (!message) return;
    if (window.XenoApp && typeof window.XenoApp.showToast === 'function') {
      window.XenoApp.setExportNote(message);
      return;
    }
    // A modal dialog lives in the top layer, so a toast appended to <body>
    // sits behind it. Put it inside the open dialog instead.
    let chip = document.getElementById('xeno-export-toast');
    if (!chip) {
      chip = document.createElement('div');
      chip.id = 'xeno-export-toast';
      chip.className = 'media-import-status';
    }
    const host =
      document.querySelector('dialog[open]') || document.body;
    if (chip.parentElement !== host) host.appendChild(chip);
    chip.hidden = false;
    chip.textContent = message;
    window.clearTimeout(chip._timer);
    chip._timer = window.setTimeout(() => {
      chip.hidden = true;
    }, 4000);
  }
  // Appending to an EMPTY order list made custom stations jump ahead of the
  // built-ins: they had no slot, so they were pushed first and the Sun followed.
  // The built-ins have a canonical default order; resetting the stored order
  // makes them fall back to it, and the custom stations (which are not part of
  // DEFAULT_ORDER) are appended after them. Appending ids by hand let a custom
  // station sit left of the Sun.
  function appendToOrder() {
    const store = window.XenoStore;
    if (typeof store.resetOrder === 'function') {
      store.resetOrder();
      return;
    }
    store.setOrder([]);
  }

  function exportCustom(onlySelected) {
    const all = window.XenoStore.getCustom();
    const list =
      onlySelected && state.selected.size
        ? all.filter((item) => state.selected.has(item.id))
        : all;
    if (!list.length) {
      aiHint(t('editor.exportEmpty') || '还没有自定义天体可导出。');
      return;
    }
    const payload = {
      app: 'XenoWeather',
      kind: 'custom-stations',
      version: 1,
      exportedAt: new Date().toISOString(),
      stations: list
    };
    const text = JSON.stringify(payload, null, 2);
    // Android WebView cannot download a blob; the native side saves it instead.
    if (window.xenoAndroid && typeof window.xenoAndroid.saveTextFile === 'function') {
      const stampName =
        'xenoweather-stations-' + new Date().toISOString().slice(0, 10) + '.json';
      let result = '';
      try {
        result = String(window.xenoAndroid.saveTextFile(stampName, text) || '');
      } catch (error) {
        result = 'error:' + String(error && error.message);
      }
      const message = result.startsWith('error')
        ? (t('editor.exportFailed') || '导出失败：') + result.replace('error:', '')
        : (t('editor.exportSavedTo') || '已保存到') + ' ' + result;
      setExportNote(message);
      return;
    }
    const blob = new Blob([text], {
      type: 'application/json'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const stamp = new Date().toISOString().slice(0, 10);
    link.href = url;
    link.download = 'xenoweather-stations-' + stamp + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    aiHint(
      (t('editor.exportDone') || '已导出') + ' ' + list.length + ' ' +
        (t('editor.exportUnit') || '个自定义天体')
    );
  }

  function importCustom(file) {
    if (!file) return;
    // The share dialog previews the incoming bodies and lets the user decide how
    // to resolve name/ID clashes; fall back to the old direct import only when
    // the share module is unavailable.
    if (window.XenoShare && typeof window.XenoShare.handleFile === 'function') {
      window.XenoShare.handleFile(file);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      let data = null;
      try {
        data = JSON.parse(String(reader.result || ''));
      } catch (error) {
        aiHint(t('editor.importBad') || '文件不是有效的 JSON。');
        return;
      }
      const incoming = Array.isArray(data)
        ? data
        : data && Array.isArray(data.stations)
          ? data.stations
          : null;
      if (!incoming) {
        aiHint(t('editor.importBad') || '文件里没有 stations 数组。');
        return;
      }
      const clean = incoming
        .filter((item) => item && item.planet && item.site)
        .map((item) => Object.assign({}, item, {
          id: item.id || window.XenoStore.customId()
        }));
      if (!clean.length) {
        aiHint(t('editor.importEmpty') || '文件里没有可用的天体。');
        return;
      }
      const existing = window.XenoStore.getCustom();
      const customIds = new Set(existing.map((item) => item.id));
      const builtinIds = new Set(
        ((window.XENO_DATA && window.XENO_DATA.locations) || [])
          .map((location) => location.id)
          .filter((id) => !customIds.has(id))
      );
      const known = new Set(existing.map((item) => item.id));
      let added = 0;
      let replaced = 0;
      clean.forEach((item) => {
        // Never let an imported id shadow a built-in station (the Sun, a planet):
        // buildLocations keys by id, so a clash silently replaces it.
        if (builtinIds.has(item.id)) {
          item = Object.assign({}, item, { id: window.XenoStore.customId() });
        }
        if (known.has(item.id)) {
          const index = existing.findIndex((old) => old.id === item.id);
          existing[index] = Object.assign({}, existing[index], item);
          replaced += 1;
        } else {
          existing.push(item);
          known.add(item.id);
          added += 1;
        }
      });
      window.XenoStore.saveCustom(existing);
      appendToOrder();
      dispatchChange();
      refresh();
      aiHint(
        (t('editor.importDone') || '导入完成') +
          '：+' + added + ' / ' + (t('editor.importReplaced') || '更新') +
          ' ' + replaced
      );
    };
    reader.readAsText(file);
  }

  function bindImportExport() {
    const exportBtn = document.getElementById('custom-export');
    const importBtn = document.getElementById('custom-import');
    const input = document.getElementById('custom-import-file');
    if (exportBtn && !exportBtn.dataset.bound) {
      exportBtn.dataset.bound = '1';
      exportBtn.addEventListener('click', () => exportCustom(true));
    }
    if (importBtn && input && !importBtn.dataset.bound) {
      importBtn.dataset.bound = '1';
      importBtn.addEventListener('click', () => {
        if (window.XenoShare && typeof window.XenoShare.openImport === 'function') {
          window.XenoShare.openImport();
          return;
        }
        input.click();
      });
      input.addEventListener('change', () => {
        const file = input.files && input.files[0];
        input.value = '';
        importCustom(file);
      });
    }
  }

  function formSnapshot() {
    try {
      return JSON.stringify(Object.assign({}, readForm(), {
        weather: state.weather
      }));
    } catch (error) {
      return '';
    }
  }

  function askConfirm(message) {
    return new Promise((resolve) => {
      let box = document.getElementById('xeno-confirm');
      if (!box) {
        box = document.createElement('dialog');
        box.id = 'xeno-confirm';
        box.className = 'xeno-confirm';
        box.innerHTML =
          '<div class="xeno-confirm__panel" role="dialog" aria-modal="true">' +
          '<p class="xeno-confirm__text"></p>' +
          '<div class="xeno-confirm__actions">' +
          '<button type="button" class="ghost-btn" data-confirm="no"></button>' +
          '<button type="button" class="primary-btn" data-confirm="yes"></button>' +
          '</div></div>';
        document.body.appendChild(box);
      }
      box.querySelector('.xeno-confirm__text').textContent = message;
      const no = box.querySelector('[data-confirm="no"]');
      const yes = box.querySelector('[data-confirm="yes"]');
      no.textContent = t('common.cancel') || '取消';
      yes.textContent = t('common.confirm') || '确定';
      if (typeof box.showModal === 'function') {
        if (!box.open) box.showModal();
      } else {
        box.hidden = false;
      }
      const done = (value) => {
        if (typeof box.close === 'function' && box.open) box.close();
        box.hidden = true;
        box.removeEventListener('click', onClick);
        document.removeEventListener('keydown', onKey, true);
        resolve(value);
      };
      const onClick = (event) => {
        const btn = event.target.closest('[data-confirm]');
        if (!btn) {
          if (event.target === box) done(false);
          return;
        }
        done(btn.dataset.confirm === 'yes');
      };
      const onKey = (event) => {
        if (event.key === 'Escape') done(false);
      };
      box.addEventListener('click', onClick);
      box.addEventListener('cancel', (event) => {
        event.preventDefault();
        done(false);
      });
      yes.focus();
    });
  }

  // Every close path ends in dialog.close(), including the x button (app.js
  // closes .close-btn through a global handler) and the backdrop. Wrapping it
  // is the only way to catch them all.
  function installCloseGuard() {
    if (!dom.dialog || dom.dialog.dataset.closeGuard === '1') return;
    dom.dialog.dataset.closeGuard = '1';
    const nativeClose = dom.dialog.close.bind(dom.dialog);
    dom.dialog.close = function guardedClose() {
      if (state.dirty) {
        const ok = window.confirm(
          t('editor.unsavedConfirm') || '有未保存的改动，确定关闭吗？'
        );
        if (!ok) return;
      }
      state.dirty = false;
      nativeClose();
    };
  }

  function closeEditor(force) {
    if (!dom.dialog.open) return;
    if (force !== true && state.dirty) {
      const ok = window.confirm(
        t('editor.unsavedConfirm') || '有未保存的改动，确定关闭吗？'
      );
      if (!ok) return;
    }
    state.openSnapshot = '';
    if (force === true) state.dirty = false;
    setExportNote('');
    dom.dialog.close();
  }

  function resetForm() {
    if (state.editingId) {
      const ok = window.confirm(t('editor.clearConfirm') || '清空表单？当前未保存的修改会丢失。');
      if (!ok) return;
    }
    const box = document.getElementById('editor-ai-input');
    if (box) box.value = '';
    aiHint('');
    showError('');
    setField('planet', '');
    setField('site', '');
    setField('planetEn', '');
    setField('coords', '');
    setField('temp', 12);
    setField('high', '');
    setField('low', '');
    setField('condition', '');
    setField('icon', 'clouds');
    setField('pressure', '');
    setField('wind', '');
    setField('visibility', '');
    setField('gravity', '');
    setField('fact', '');
    setField('atmosphere', '');
    setField('effect', 'clouds');
    setField('terrain', 'mountains');
    setField('orb', 'none');
    setField('type', 'planet');
    renderTypeFields('planet', {});
    applyTypePreset('planet');
    field('planet').focus();
  }
  function submit(event) {
    event.preventDefault();
    const data = readForm();

    if (!data.planet) return showError('请填写天体名称。');
    if (!data.site) return showError('请填写观测站名称。');
    if (!data.condition) return showError('请填写天气描述。');
    if (!Number.isFinite(data.temp)) return showError('当前温度需要填写数字。');
    if (data.high < data.low) return showError('最高温度不能低于最低温度。');

    const custom = window.XenoStore.getCustom();
    if (state.editingId) {
      const index = custom.findIndex((item) => item.id === state.editingId);
      if (index >= 0) {
        custom[index] = Object.assign({}, custom[index], data);
      }
    } else {
      const id = window.XenoStore.customId();
      custom.push(Object.assign({ id }, data));
      appendToOrder();
    }

    window.XenoStore.saveCustom(custom);
    state.openSnapshot = '';
    state.dirty = false;
    closeEditor(true);
    emitChange();
  }

  function deleteCustom(id) {
    const custom = window.XenoStore.getCustom().filter((item) => item.id !== id);
    window.XenoStore.saveCustom(custom);
    window.XenoStore.setOrder(
      window.XenoStore.getOrder().filter((entry) => entry !== id)
    );
    state.pendingDelete = null;
    closeEditor();
    emitChange();
  }

  function requestDelete(id) {
    if (state.pendingDelete === id) {
      deleteCustom(id);
      return;
    }
    state.pendingDelete = id;
    refresh();
    window.clearTimeout(state.pendingTimer);
    state.pendingTimer = window.setTimeout(() => {
      state.pendingDelete = null;
      refresh();
    }, 4000);
  }

  function t(key, vars) {
    if (window.XenoI18n) {
      const value = window.XenoI18n.t(key, vars);
      if (value) return value;
    }
    return '';
  }

  function syncManageButtons() {
    const count = state.selected.size;
    if (dom.manage) {
      dom.manage.hidden = state.manage;
    }
    if (dom.selectAll) {
      dom.selectAll.hidden = !state.manage;
    }
    if (dom.deleteSelected) {
      dom.deleteSelected.hidden = !state.manage;
      dom.deleteSelected.disabled = count === 0;
      dom.deleteSelected.textContent = state.manage
        ? state.batchConfirm
          ? t('custom.confirmDelete') || '再点一次确认删除'
          : `${t('custom.delete') || '删除'}${count ? ` (${count})` : ''}`
        : t('custom.delete') || '删除';
    }
    if (dom.cancelManage) {
      dom.cancelManage.hidden = !state.manage;
    }
    const exportBtn = document.getElementById('custom-export');
    if (exportBtn) {
      exportBtn.hidden = !state.manage;
      exportBtn.disabled = count === 0;
      exportBtn.textContent = count
        ? `${t('custom.export') || '导出'} (${count})`
        : t('custom.export') || '导出';
    }
    const manageLabel = document.getElementById('custom-manage');
    if (manageLabel) {
      manageLabel.textContent = t('custom.select') || '选择';
    }
  }

  function renderList() {
    const custom = window.XenoStore.getCustom();
    if (!dom.list) return;

    const cards = custom
      .map((item) => {
        // The tile is a 104 px block: if the station's sky colours are almost
        // black the card is unreadable, so lift the first stop to a usable
        // brightness. The scene itself keeps the original colours.
        const liftColor = (function () {
          const parse = (value) => {
            const text = String(value || '').trim();
            if (!/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(text)) return null;
            const full = text.length === 4
              ? '#' + text[1] + text[1] + text[2] + text[2] + text[3] + text[3]
              : text;
            return [
              parseInt(full.slice(1, 3), 16),
              parseInt(full.slice(3, 5), 16),
              parseInt(full.slice(5, 7), 16)
            ];
          };
          const toHex = (rgb) =>
            '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
          const lum = (rgb) => (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
          return function lift(color, fallback) {
            const rgb = parse(color);
            if (!rgb) return fallback;
            if (lum(rgb) >= 0.22) return toHex(rgb);
            // Scale towards white until the tile is readable.
            let scaled = rgb.slice();
            for (let step = 0; step < 12 && lum(scaled) < 0.22; step += 1) {
              scaled = scaled.map((v) => v + (255 - v) * 0.22);
            }
            return toHex(scaled);
          };
        })();
        const topColor = liftColor(
          item.colors?.top,
          item.colors?.mid || '#2b4a63'
        );
        const midColor = liftColor(
          item.colors?.mid,
          topColor
        );
        const horizonColor = item.colors?.horizon || '#1a2b3a';
        const swatch = `--c1:${topColor};--c2:${midColor};--c3:${horizonColor}`;
        const selected = state.selected.has(item.id);
        return `
          <div class="custom-card${state.manage ? ' is-managing' : ''}${
            selected ? ' is-selected' : ''
          }" data-id="${item.id}" style="${swatch}">
            <span class="custom-card__top">
              <span class="custom-card__tag">${t('obs.customTag') || '自定义'}</span>
              <span class="custom-card__temp">${item.temp}°</span>
            </span>
            <span class="custom-card__name">${item.planet}</span>
            <span class="custom-card__site">${item.site}</span>
            ${
              state.manage
                ? `<span class="custom-card__check" aria-hidden="true">
                     <svg viewBox="0 0 24 24"><path d="m5 12.5 4.6 4.6L19 7.6"></path></svg>
                   </span>`
                : `<button class="custom-card__edit" type="button" data-edit="${item.id}"
                     aria-label="${t('custom.edit') || '编辑'} ${item.planet}">
                     <svg viewBox="0 0 24 24" aria-hidden="true">
                       <path d="M4 20h4l10-10a2.8 2.8 0 0 0-4-4L4 16v4Z"></path>
                       <path d="m13.6 6.4 4 4"></path>
                     </svg>
                   </button>`
            }
          </div>`;
      })
      .join('');

    const newTile = state.manage
      ? ''
      : `<button class="custom-card custom-card--new" type="button" data-new="1" aria-label="${t(
          'obs.new'
        ) || '新建'}">
           <span class="custom-card__plus">＋</span>
         </button>`;

    dom.list.innerHTML = custom.length
      ? `<div class="custom-grid">${cards}${newTile}</div>`
      : `<div class="custom-grid">${newTile}</div>`;

    syncManageButtons();

    if (dom.hint) {
      if (state.manage) {
        dom.hint.textContent =
          t('custom.manageHint') ||
          '选择要删除的自定义观测站，点「删除」批量移除。';
      } else if (custom.length) {
        dom.hint.textContent =
          t('custom.count', { n: custom.length }) ||
          `已创建 ${custom.length} 个自定义观测站，只有它们可以删除。`;
      } else {
        dom.hint.textContent =
          t('custom.empty') ||
          '固定观测站不可删除，自定义观测站可随时编辑或删除。';
      }
    }
  }

  function refresh() {
    renderList();
  }

  function exitManage() {
    state.manage = false;
    state.selected.clear();
    state.batchConfirm = false;
    refresh();
  }

  function deleteSelected() {
    const ids = new Set(state.selected);
    if (!ids.size) return;
    const custom = window.XenoStore.getCustom().filter((item) => !ids.has(item.id));
    window.XenoStore.saveCustom(custom);
    window.XenoStore.setOrder(
      window.XenoStore.getOrder().filter((entry) => !ids.has(entry))
    );
    state.manage = false;
    state.selected.clear();
    state.batchConfirm = false;
    refresh();
    emitChange();
  }

  function toggleSelected(id) {
    if (state.selected.has(id)) state.selected.delete(id);
    else state.selected.add(id);
    state.batchConfirm = false;
    renderList();
  }

  function bind() {
    dom.close.addEventListener('click', () => closeEditor());

    if (dom.manage) {
      dom.manage.addEventListener('click', () => {
        state.manage = true;
        state.selected.clear();
        state.batchConfirm = false;
        refresh();
      });
    }
    if (dom.selectAll) {
      dom.selectAll.addEventListener('click', () => {
        const all = window.XenoStore.getCustom().map((item) => item.id);
        if (state.selected.size === all.length) state.selected.clear();
        else all.forEach((id) => state.selected.add(id));
        state.batchConfirm = false;
        renderList();
      });
    }
    if (dom.deleteSelected) {
      dom.deleteSelected.addEventListener('click', () => {
        if (!state.selected.size) return;
        if (!state.batchConfirm) {
          state.batchConfirm = true;
          syncManageButtons();
          window.clearTimeout(state.pendingTimer);
          state.pendingTimer = window.setTimeout(() => {
            state.batchConfirm = false;
            syncManageButtons();
          }, 4000);
          return;
        }
        deleteSelected();
      });
    }
    if (dom.cancelManage) {
      dom.cancelManage.addEventListener('click', exitManage);
    }
    if (dom.cancel) {
      dom.cancel.hidden = true;
      dom.cancel.addEventListener('click', () => closeEditor());
    }
    dom.form.addEventListener('submit', submit);
    const typeSelect = field('type');
    if (typeSelect) {
      typeSelect.addEventListener('change', () => {
        const next = currentType();
        applyTypePreset(next);
        renderTypeFields(next, {});
        aiHint('已套用「' + ((typeDef(next) || {}).zh || next) + '」的默认配色与场景。');
      });
    }
    const weCommit = weField('commit');
    if (weCommit) weCommit.addEventListener('click', commitWeather);
    const weCancel = weField('cancel');
    if (weCancel) {
      weCancel.addEventListener('click', () => {
        state.weatherEdit = -1;
        fillWeatherEditor(emptyWeather());
        setWeatherEditorOpen(false);
        renderWeatherTags();
      });
    }
    bindAiAssist();
    bindImportExport();

    dom.remove.addEventListener('click', () => {
      if (!state.editingId) return;
      if (!dom.remove.classList.contains('is-confirming')) {
        dom.remove.classList.add('is-confirming');
        dom.remove.textContent = '再点一次确认删除';
        window.clearTimeout(state.pendingTimer);
        state.pendingTimer = window.setTimeout(() => {
          dom.remove.classList.remove('is-confirming');
          dom.remove.textContent = '删除观测站';
        }, 4000);
        return;
      }
      deleteCustom(state.editingId);
    });

    dom.list.addEventListener('click', (event) => {
      if (event.target.closest('[data-new]')) {
        openEditor(null);
        return;
      }
      const edit = event.target.closest('[data-edit]');
      if (edit) {
        openEditor(edit.dataset.edit);
        return;
      }
      const card = event.target.closest('.custom-card[data-id]');
      if (card) {
        if (state.manage) {
          toggleSelected(card.dataset.id);
          return;
        }
        if (window.XenoApp) window.XenoApp.selectLocation(card.dataset.id);
        const dialog = document.querySelector('#destinations-dialog');
        if (dialog && dialog.open) dialog.close();
      }
    });

    dom.dialog.addEventListener('close', () => {
      document.body.classList.toggle(
        'is-locked',
        Boolean(document.querySelector('dialog[open]'))
      );
    });
    dom.dialog.addEventListener('click', (event) => {
      if (event.target === dom.dialog) closeEditor();
    });
  }

  function init() {
    cacheDom();
    if (dom.dialog) {
      installCloseGuard();
      dom.dialog.addEventListener('cancel', (event) => {
        event.preventDefault();
        closeEditor();
      });
      // Any edit inside the dialog makes it dirty; the flag is what the close
      // guard looks at, so a re-render cannot fake a clean form.
      dom.dialog.addEventListener('input', () => {
        state.dirty = true;
      });
      dom.dialog.addEventListener('change', () => {
        state.dirty = true;
      });
    }
    if (!dom.dialog) return;
    bind();
    refresh();
  }

  window.XenoStationEditor = {
    init,
    refresh,
    open: openEditor,
    selectedIds: () => Array.from(state.selected)
  };
})();
