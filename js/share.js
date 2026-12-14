/* XenoWeather — custom-body export / import dialog.
   Export writes a JSON file; import reads a JSON file, previews every body and
   asks how to resolve name / ID clashes (overwrite, save a copy, skip). Images
   and videos are never part of the package. */

(function () {
  'use strict';

  let dialog = null;

  function T(key, vars) {
    const value =
      window.XenoText && typeof window.XenoText.t === 'function'
        ? window.XenoText.t(key, vars)
        : '';
    return value || key;
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* ---------- share code (text only) ---------- */

  const PREFIX_COMPRESSED = 'XENO2:';
  const PREFIX_PLAIN = 'XENO1:';

  function bytesToBinary(bytes) {
    let out = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      out += String.fromCharCode.apply(
        null,
        bytes.subarray(i, Math.min(bytes.length, i + chunk))
      );
    }
    return out;
  }

  function binaryToBytes(binary) {
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  }

  function base64UrlEncode(bytes) {
    return btoa(bytesToBinary(bytes))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');
  }

  function base64UrlDecode(text) {
    let value = String(text || '')
      .replace(/\s+/g, '')
      .replace(/-/g, '+')
      .replace(/_/g, '/');
    while (value.length % 4) value += '=';
    return binaryToBytes(atob(value));
  }

  async function deflate(bytes) {
    if (typeof CompressionStream !== 'function') return null;
    try {
      const stream = new Blob([bytes])
        .stream()
        .pipeThrough(new CompressionStream('deflate-raw'));
      const buffer = await new Response(stream).arrayBuffer();
      return new Uint8Array(buffer);
    } catch (error) {
      return null;
    }
  }

  async function inflate(bytes) {
    if (typeof DecompressionStream !== 'function') {
      throw new Error('deflate-raw is not supported here');
    }
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream('deflate-raw'));
    const buffer = await new Response(stream).arrayBuffer();
    return new Uint8Array(buffer);
  }

  async function encode(stations) {
    const list = Array.isArray(stations) ? stations : [];
    if (!list.length) throw new Error(T('share.exportNone'));
    const schema = window.XenoSchema;
    const payload = {
      app: 'XenoWeather',
      kind: 'custom-stations',
      version: schema ? schema.STATION_VERSION : 2,
      exportedAt: new Date().toISOString(),
      stations: list
    };
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    const compressed = await deflate(bytes);
    if (compressed) return PREFIX_COMPRESSED + base64UrlEncode(compressed);
    return PREFIX_PLAIN + base64UrlEncode(bytes);
  }

  async function decode(text) {
    const raw = String(text || '').trim();
    if (!raw) throw new Error(T('share.importBad'));
    let json = null;
    try {
      if (raw.charAt(0) === '{' || raw.charAt(0) === '[') {
        json = raw;
      } else if (raw.startsWith(PREFIX_COMPRESSED)) {
        const bytes = base64UrlDecode(raw.slice(PREFIX_COMPRESSED.length));
        json = new TextDecoder().decode(await inflate(bytes));
      } else if (raw.startsWith(PREFIX_PLAIN)) {
        json = new TextDecoder().decode(
          base64UrlDecode(raw.slice(PREFIX_PLAIN.length))
        );
      } else {
        json = new TextDecoder().decode(base64UrlDecode(raw));
      }
    } catch (error) {
      throw new Error(T('share.importBad'));
    }
    return parseImportText(json);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (error) {
      /* fall through to execCommand */
    }
    try {
      const area = document.createElement('textarea');
      area.value = text;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      area.remove();
      return ok;
    } catch (error) {
      return false;
    }
  }

  function builtinList() {
    return ((window.XENO_DATA && window.XENO_DATA.locations) || []).concat(
      window.XENO_BODIES || []
    );
  }

  /* ---------- payload parsing ---------- */

  function readStationsFromData(data) {
    const list = Array.isArray(data)
      ? data
      : data && Array.isArray(data.stations)
        ? data.stations
        : null;
    if (!list) return null;
    const schema = window.XenoSchema;
    return list
      .filter((item) => item && item.planet && item.site)
      .map((item) =>
        schema && schema.migrateStation ? schema.migrateStation(item) : item
      );
  }

  function parseImportText(text) {
    let data = null;
    try {
      data = JSON.parse(String(text || ''));
    } catch (error) {
      throw new Error(T('share.importBad'));
    }
    const stations = readStationsFromData(data);
    if (!stations) {
      throw new Error(T('share.importBad'));
    }
    if (!stations.length) {
      throw new Error(T('share.importEmpty'));
    }
    return stations;
  }

  /* ---------- conflict analysis / apply ---------- */

  function analyze(stations) {
    const store = window.XenoStore;
    const existing = store ? store.getCustom() : [];
    const builtins = builtinList();
    const builtinIds = new Set(builtins.map((item) => item.id));
    const builtinNames = new Set(builtins.map((item) => item.planet));
    return stations.map((item) => {
      const sameId = item.id
        ? existing.find((entry) => entry.id === item.id)
        : null;
      const sameName = existing.find(
        (entry) =>
          entry.planet === item.planet && (!sameId || entry.id !== sameId.id)
      );
      return {
        item,
        sameId: sameId ? sameId.id : null,
        sameName: sameName ? sameName.id : null,
        conflictCustom: Boolean(sameId || sameName),
        builtinId: Boolean(item.id && builtinIds.has(item.id)),
        builtinName: builtinNames.has(item.planet)
      };
    });
  }

  function importStations(stations, mode) {
    const store = window.XenoStore;
    const schema = window.XenoSchema;
    const existing = store.getCustom().slice();
    const builtinIds = new Set(builtinList().map((item) => item.id));
    let added = 0;
    let replaced = 0;
    let skipped = 0;

    stations.forEach((source) => {
      let entry = schema && schema.migrateStation
        ? schema.migrateStation(source)
        : Object.assign({}, source);
      // A built-in id must never be shadowed: buildLocations keys by id.
      if (builtinIds.has(entry.id)) {
        entry.id = store.customId();
      }
      const idIndex = entry.id
        ? existing.findIndex((item) => item.id === entry.id)
        : -1;
      const nameIndex = existing.findIndex(
        (item) => item.planet === entry.planet && item.id !== entry.id
      );
      const conflict = idIndex >= 0 || nameIndex >= 0;
      if (conflict) {
        if (mode === 'skip') {
          skipped += 1;
          return;
        }
        if (mode === 'copy') {
          entry.id = store.customId();
          if (existing.some((item) => item.planet === entry.planet)) {
            entry.planet = entry.planet + T('share.copySuffix');
          }
          existing.push(entry);
          added += 1;
          return;
        }
        if (idIndex >= 0) {
          existing[idIndex] = Object.assign({}, existing[idIndex], entry);
        } else {
          existing[nameIndex] = Object.assign({}, existing[nameIndex], entry);
        }
        replaced += 1;
        return;
      }
      if (!entry.id) entry.id = store.customId();
      existing.push(entry);
      added += 1;
    });

    store.saveCustom(existing);
    if (typeof store.resetOrder === 'function') store.resetOrder();
    else if (typeof store.setOrder === 'function') store.setOrder([]);
    document.dispatchEvent(new CustomEvent('xeno:stations-changed'));
    if (
      window.XenoStationEditor &&
      typeof window.XenoStationEditor.refresh === 'function'
    ) {
      window.XenoStationEditor.refresh();
    }
    return { added, replaced, skipped };
  }

  /* ---------- dialog ---------- */

  function dialogHtml() {
    return (
      '<div class="modal__panel modal__panel--share">' +
      '  <header class="modal__head">' +
      '    <div>' +
      '      <p class="kicker">IMPORT / EXPORT</p>' +
      '      <h2 id="share-title" data-share="title"></h2>' +
      '      <p class="modal__intro" data-share="intro"></p>' +
      '    </div>' +
      '    <button class="close-btn" id="close-share" type="button">' +
      '      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"></path></svg>' +
      '    </button>' +
      '  </header>' +
      '  <div class="share-body">' +
      '    <section class="share-block" id="share-out">' +
      '      <div class="share-block__head">' +
      '        <h3 data-share="codeTitle"></h3>' +
      '        <span class="share-count" id="share-count"></span>' +
      '      </div>' +
      '      <textarea class="share-code" id="share-code" readonly spellcheck="false"></textarea>' +
      '      <div class="share-actions">' +
      '        <button class="mini-btn" id="share-copy" type="button" data-share="copyCode"></button>' +
      '        <button class="mini-btn" id="share-export" type="button" data-share="exportButton"></button>' +
      '      </div>' +
      '      <p class="share-export-note" id="share-export-note" hidden></p>' +
      '      <p class="share-note" data-share="configOnly"></p>' +
      '    </section>' +
      '    <section class="share-block" id="share-in">' +
      '      <div class="share-block__head">' +
      '        <h3 data-share="importTitle"></h3>' +
      '      </div>' +
      '      <textarea class="share-code" id="share-import-code" spellcheck="false"></textarea>' +
      '      <div class="share-actions">' +
      '        <button class="mini-btn" id="share-parse" type="button" data-share="parse"></button>' +
      '        <button class="mini-btn" id="share-file" type="button" data-share="importChoose"></button>' +
      '        <input type="file" id="share-file-input" accept="application/json,.json" hidden>' +
      '      </div>' +
      '      <p class="share-note" data-share="importHint"></p>' +
      '    </section>' +
      '    <section class="share-preview" id="share-preview" hidden></section>' +
      '    <p class="share-status" id="share-status" hidden></p>' +
      '  </div>' +
      '</div>'
    );
  }

  const SHARE_TEXT = {
    title: () => T('share.title'),
    intro: () => T('share.intro'),
    exportTitle: () => T('share.exportTitle'),
    exportButton: () => T('share.exportButton'),
    codeTitle: () => T('share.codeTitle'),
    copyCode: () => T('share.copyCode'),
    parse: () => T('share.parse'),
    configOnly: () => T('share.configOnly'),
    importTitle: () => T('share.importTitle'),
    importChoose: () => T('share.importChoose'),
    importHint: () => T('share.importHint')
  };

  function refreshTexts() {
    if (!dialog) return;
    dialog.querySelectorAll('[data-share]').forEach((node) => {
      const key = node.getAttribute('data-share');
      const value = SHARE_TEXT[key];
      if (value) node.textContent = value();
    });
    const closeBtn = dialog.querySelector('#close-share');
    if (closeBtn) closeBtn.setAttribute('aria-label', T('share.close'));
    const importCode = dialog.querySelector('#share-import-code');
    if (importCode) {
      importCode.placeholder = T('share.importCodePlaceholder');
    }
  }

  function buildDialog() {
    if (dialog) return dialog;
    dialog = document.createElement('dialog');
    dialog.className = 'modal modal--slide';
    dialog.id = 'share-dialog';
    dialog.setAttribute('aria-labelledby', 'share-title');
    dialog.innerHTML = dialogHtml();
    document.body.appendChild(dialog);

    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
    dialog.querySelector('#close-share').addEventListener('click', () => {
      dialog.close();
    });
    dialog.querySelector('#share-export').addEventListener('click', () => {
      exportCurrent();
    });
    dialog.querySelector('#share-copy').addEventListener('click', async () => {
      const code = dialog.querySelector('#share-code').value;
      if (!code) return;
      const ok = await copyText(code);
      setStatus(ok ? T('share.copied') : T('share.copyFailed'));
    });
    dialog.querySelector('#share-parse').addEventListener('click', () => {
      const text = dialog.querySelector('#share-import-code').value;
      previewFromText(text);
    });
    dialog.querySelector('#share-file').addEventListener('click', () => {
      dialog.querySelector('#share-file-input').click();
    });
    dialog.querySelector('#share-file-input').addEventListener('change', (event) => {
      const input = event.target;
      const file = input.files && input.files[0];
      input.value = '';
      handleFile(file);
    });
    refreshTexts();
    return dialog;
  }

  function showDialog() {
    const dlg = buildDialog();
    refreshTexts();
    if (dlg.open) return dlg;
    if (typeof dlg.showModal === 'function') dlg.showModal();
    else dlg.setAttribute('open', '');
    return dlg;
  }

  function setStatus(message) {
    if (!dialog) return;
    const node = dialog.querySelector('#share-status');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  function setExportNote(message) {
    if (!dialog) return;
    const node = dialog.querySelector('#share-export-note');
    if (!node) return;
    node.textContent = message || '';
    node.hidden = !message;
  }

  /* ---------- export ---------- */

  function currentSelection() {
    const store = window.XenoStore;
    const all = store ? store.getCustom() : [];
    const selected =
      window.XenoStationEditor && window.XenoStationEditor.selectedIds
        ? window.XenoStationEditor.selectedIds()
        : [];
    return selected.length
      ? all.filter((item) => selected.indexOf(item.id) >= 0)
      : all;
  }

  function refreshExportState() {
    if (!dialog) return;
    const list = currentSelection();
    const count = dialog.querySelector('#share-count');
    if (count) {
      count.textContent = list.length ? T('share.exportCount', { n: list.length }) : '';
    }
    const exportButton = dialog.querySelector('#share-export');
    if (exportButton) exportButton.disabled = !list.length;
    const copyButton = dialog.querySelector('#share-copy');
    if (copyButton) copyButton.disabled = !list.length;
    const codeArea = dialog.querySelector('#share-code');
    if (!list.length) {
      setExportNote(T('share.exportNone'));
      if (codeArea) codeArea.value = '';
      return;
    }
    if (codeArea) {
      encode(list)
        .then((code) => {
          if (dialog && dialog.querySelector('#share-code') === codeArea) {
            codeArea.value = code;
          }
        })
        .catch(() => {
          if (codeArea) codeArea.value = '';
        });
    }
  }

  function exportCurrent() {
    const list = currentSelection();
    if (!list.length) {
      setExportNote(T('share.exportNone'));
      return;
    }
    const schema = window.XenoSchema;
    const payload = {
      app: 'XenoWeather',
      kind: 'custom-stations',
      version: schema ? schema.STATION_VERSION : 2,
      exportedAt: new Date().toISOString(),
      stations: list
    };
    const text = JSON.stringify(payload, null, 2);
    const stamp = new Date().toISOString().slice(0, 10);
    if (window.xenoAndroid && typeof window.xenoAndroid.saveTextFile === 'function') {
      try {
        const saved = String(
          window.xenoAndroid.saveTextFile(
            'xenoweather-stations-' + stamp + '.json',
            text
          ) || ''
        );
        setExportNote(
          saved && !saved.startsWith('error')
            ? T('share.exportSaved', { path: saved })
            : T('share.exportFailed')
        );
      } catch (error) {
        setExportNote(T('share.exportFailed'));
      }
      return;
    }
    const blob = new Blob([text], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'xenoweather-stations-' + stamp + '.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
    setExportNote(T('share.exportDone'));
  }

  function conditionLabel(item) {
    if (Array.isArray(item.weather) && item.weather[0] && item.weather[0].label) {
      return item.weather[0].label;
    }
    return item.condition || '';
  }

  function typeLabel(item) {
    const def =
      window.XenoBodyTypes && window.XenoBodyTypes.byId
        ? window.XenoBodyTypes.byId(item.type || 'planet')
        : null;
    return def
      ? window.XenoText && window.XenoText.isEnglish() && window.XenoText.isEnglish()
        ? def.en
        : def.zh
      : item.type || 'planet';
  }

  function hidePreview() {
    if (!dialog) return;
    const preview = dialog.querySelector('#share-preview');
    if (preview) {
      preview.hidden = true;
      preview.innerHTML = '';
    }
  }

  function renderPreview(stations, analysis) {
    const preview = dialog.querySelector('#share-preview');
    const conflicts = analysis.filter((entry) => entry.conflictCustom);
    const rows = stations
      .map((item, index) => {
        const colors = item.colors || {};
        const swatches = ['top', 'mid', 'horizon']
          .map(
            (key) =>
              '<i style="background:' +
              escapeHtml(colors[key] || '#2b4a63') +
              '"></i>'
          )
          .join('');
        const fieldCount =
          item.data && typeof item.data === 'object'
            ? Object.keys(item.data).length
            : 0;
        const entry = analysis[index];
        const flags = [];
        if (entry.conflictCustom) flags.push(T('share.flagClash'));
        if (entry.builtinId) flags.push(T('share.flagBuiltinId'));
        if (entry.builtinName) flags.push(T('share.flagBuiltinName'));
        return (
          '<div class="share-item">' +
          '<span class="share-item__swatch">' + swatches + '</span>' +
          '<div class="share-item__body">' +
          '<div class="share-item__title">' +
          '<strong>' + escapeHtml(item.planet) + '</strong>' +
          '<span class="share-item__type">' + escapeHtml(typeLabel(item)) + '</span>' +
          '</div>' +
          '<div class="share-item__meta">' +
          escapeHtml(item.site || '') +
          (conditionLabel(item) ? ' · ' + escapeHtml(conditionLabel(item)) : '') +
          '</div>' +
          '<div class="share-item__meta share-item__meta--dim">' +
          T('share.fields', { n: fieldCount }) +
          '</div>' +
          (flags.length
            ? '<div class="share-item__flags">' +
              flags
                .map((flag) => '<span class="share-flag">' + flag + '</span>')
                .join('') +
              '</div>'
            : '') +
          '</div>' +
          '</div>'
        );
      })
      .join('');
    preview.innerHTML =
      '<div class="share-preview__head">' +
      '<span>' + T('share.previewHead', { n: stations.length }) + '</span>' +
      (conflicts.length
        ? '<span class="share-preview__clash">' +
          T('share.previewClash', { n: conflicts.length }) + '</span>'
        : '') +
      '</div>' +
      '<div class="share-preview__list">' + rows + '</div>' +
      '<fieldset class="share-conflict">' +
      '<legend>' + T('share.conflictLegend') + '</legend>' +
      '<div class="share-conflict__options">' +
      '<label class="share-conflict__option is-checked">' +
      '<input type="radio" name="share-conflict-mode" value="overwrite" checked>' +
      '<span class="share-conflict__title">' + T('share.overwrite') + '</span>' +
      '<span class="share-conflict__hint">' + T('share.overwriteHint') + '</span></label>' +
      '<label class="share-conflict__option">' +
      '<input type="radio" name="share-conflict-mode" value="copy">' +
      '<span class="share-conflict__title">' + T('share.copy') + '</span>' +
      '<span class="share-conflict__hint">' + T('share.copyHint') + '</span></label>' +
      '<label class="share-conflict__option">' +
      '<input type="radio" name="share-conflict-mode" value="skip">' +
      '<span class="share-conflict__title">' + T('share.skip') + '</span>' +
      '<span class="share-conflict__hint">' + T('share.skipHint') + '</span></label>' +
      '</div>' +
      '</fieldset>' +
      '<div class="share-actions">' +
      '<button class="mini-btn" id="share-confirm" type="button">' +
      T('share.confirm') + '</button>' +
      '<button class="mini-btn" id="share-cancel-preview" type="button">' +
      T('share.cancel') + '</button>' +
      '</div>';
    preview.hidden = false;
    preview
      .querySelectorAll('input[name="share-conflict-mode"]')
      .forEach((input) => {
        input.addEventListener('change', () => {
          preview
            .querySelectorAll('.share-conflict__option')
            .forEach((label) => {
              const radio = label.querySelector('input');
              label.classList.toggle(
                'is-checked',
                Boolean(radio && radio.checked)
              );
            });
        });
      });
    const confirm = preview.querySelector('#share-confirm');
    if (confirm) {
      confirm.addEventListener('click', () => {
        const checked = preview.querySelector(
          'input[name="share-conflict-mode"]:checked'
        );
        const mode = checked ? checked.value : 'overwrite';
        const result = importStations(stations, mode);
        setStatus(
          T('share.importDone', {
            added: result.added,
            replaced: result.replaced,
            skipped: result.skipped
          })
        );
        hidePreview();
      });
    }
    const cancel = preview.querySelector('#share-cancel-preview');
    if (cancel) {
      cancel.addEventListener('click', () => {
        hidePreview();
        setStatus('');
      });
    }
  }

  async function previewFromText(text) {
    const dlg = buildDialog();
    if (!dlg.open) showDialog();
    setStatus('');
    hidePreview();
    try {
      const stations = await decode(text);
      renderPreview(stations, analyze(stations));
    } catch (error) {
      setStatus(String(error && error.message ? error.message : error));
    }
  }

  function handleFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      previewFromText(String(reader.result || ''));
    };
    reader.onerror = () => {
      buildDialog();
      if (!dialog.open) showDialog();
      setStatus(T('share.importReadFail'));
    };
    reader.readAsText(file);
  }

  function openImport() {
    showDialog();
    refreshExportState();
    const area = dialog.querySelector('#share-import-code');
    if (area) area.focus();
  }

  function openShare() {
    showDialog();
    setStatus('');
    hidePreview();
    setExportNote('');
    refreshExportState();
  }

  function ensureShareButton() {
    const actions = document.querySelector('.custom-actions');
    if (!actions || document.getElementById('custom-share')) return;
    const button = document.createElement('button');
    button.className = 'mini-btn';
    button.id = 'custom-share';
    button.type = 'button';
    button.textContent = T('share.button');
    button.addEventListener('click', () => openShare());
    const importBtn = document.getElementById('custom-import');
    if (importBtn && importBtn.parentNode === actions) {
      importBtn.insertAdjacentElement('afterend', button);
    } else {
      actions.insertBefore(button, actions.firstChild);
    }
  }

  ensureShareButton();

  window.XenoShare = {
    encode,
    decode,
    analyze,
    importStations,
    previewFromText,
    openImport,
    openShare,
    handleFile,
    exportCurrent,
    parseImportText
  };
})();
