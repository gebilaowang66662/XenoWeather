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
    'effect',
    'terrain',
    'orb'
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

  function readForm() {
    const colors = {
      top: field('colorTop').value,
      mid: field('colorMid').value,
      horizon: field('colorHorizon').value,
      accent: field('colorAccent').value
    };
    const themed = window.XenoTheme;
    colors.low = themed ? themed.lighten(colors.mid, 0.42) : colors.mid;
    colors.accent2 = themed ? themed.darken(colors.accent, 0.22) : colors.accent;

    const temp = Number(field('temp').value);
    const highRaw = field('high').value;
    const lowRaw = field('low').value;

    return {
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
      localTime: localClock()
    };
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

    dom.title.textContent = record ? '编辑观测站' : '新建观测站';
    dom.remove.hidden = !record;
    dom.remove.textContent = '删除观测站';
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

    const colors = (record && record.colors) || window.XenoStore.DEFAULT_THEME;
    setField('colorTop', colors.top);
    setField('colorMid', colors.mid);
    setField('colorHorizon', colors.horizon);
    setField('colorAccent', colors.accent);

    dom.dialog.showModal();
    document.body.classList.add('is-locked');
    window.setTimeout(() => field('planet').focus(), 60);
  }

  function closeEditor() {
    if (dom.dialog.open) dom.dialog.close();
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
