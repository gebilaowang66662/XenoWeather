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
        const hint = item.hint ? `<small>${item.hint}</small>` : '';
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
          `placeholder="${item.ph || ''}" value="${value.replace(/"/g, '&quot;')}">` +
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
      type: currentType(),
      planet: field('planet').value.trim(),
      site: field('site').value.trim(),
      planetEn: field('planetEn').value.trim() || 'CUSTOM',
      siteEn: 'CUSTOM STATION',
      coords: field('coords').value.trim() || '00.0°N · 000.0°E',
      temp,
      high: highRaw === '' ? Math.round(temp + 4) : Number(highRaw),
      low: lowRaw === '' ? Math.round(temp - 6) : Number(lowRaw),
      condition: field('condition').value.trim(),
      icon: field('icon').value,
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
        : '该天体类型没有天际行星';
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
      condition: '天气描述（中文短句，如 硫酸云层 · 微风）',
      icon: '天气图标：' + selectOptions('icon').join(' | '),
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
      aiHint('提示词已复制，发给任意 AI，让它按格式返回 JSON。');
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
          aiHint('已从剪贴板粘贴，点「填入」。');
          return;
        }
      }
      throw new Error('no clipboard');
    } catch (error) {
      if (box) box.focus();
      aiHint('读取剪贴板失败：请手动粘贴到框里，再点「填入」。');
    }
  }

  function applyAiResult() {
    const box = document.getElementById('editor-ai-input');
    if (!box) return;
    let text = String(box.value || '').trim();
    if (!text) {
      aiHint('先把 AI 返回的 JSON 粘贴进来。');
      return;
    }
    text = text.replace(/^```[a-z]*\s*/i, '').replace(/```\s*$/i, '');
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start < 0 || end <= start) {
      aiHint('没找到 JSON 对象，请确认内容完整。');
      return;
    }
    let data;
    try {
      data = JSON.parse(text.slice(start, end + 1));
    } catch (error) {
      aiHint('JSON 解析失败，检查一下引号和逗号。');
      return;
    }

    let filled = 0;
    let skipped = 0;
    const fields = aiFields();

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
      if (key === 'type' || key === 'data') return;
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
        ? '已填入 ' + filled + ' 个字段' + note + '，检查后保存。'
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
    state.pendingDelete = null;

    fillTypeSelect();
    dom.title.textContent = record ? '编辑天体' : '新建天体';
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

  function closeEditor() {
    if (dom.dialog.open) dom.dialog.close();
  }

  function resetForm() {
    if (state.editingId) {
      const ok = window.confirm('清空表单？当前未保存的修改会丢失。');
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
      const order = window.XenoStore.getOrder();
      if (order.length) {
        window.XenoStore.setOrder(order.concat(id));
      }
    }

    window.XenoStore.saveCustom(custom);
    closeEditor();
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
  }

  function renderList() {
    const custom = window.XenoStore.getCustom();
    if (!dom.list) return;

    const cards = custom
      .map((item) => {
        const swatch = `linear-gradient(150deg, ${item.colors?.top || '#152238'}, ${
          item.colors?.mid || '#3a6a92'
        } 60%, ${item.colors?.horizon || '#0d1a24'})`;
        const selected = state.selected.has(item.id);
        return `
          <div class="custom-card${state.manage ? ' is-managing' : ''}${
            selected ? ' is-selected' : ''
          }" data-id="${item.id}" style="background:${swatch}">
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
    dom.close.addEventListener('click', closeEditor);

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
    dom.cancel.addEventListener('click', closeEditor);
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
    bindAiAssist();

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
    if (!dom.dialog) return;
    bind();
    refresh();
  }

  window.XenoStationEditor = { init, refresh, open: openEditor };
})();
