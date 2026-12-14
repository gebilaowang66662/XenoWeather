/* XenoWeather — viewing mode (观赏模式) and screensaver rotation.
   The mode is entered from the 观赏模式 link beside the planet dossier link;
   the top-bar / window-control eyes are kept as exit controls only while
   viewing. Every piece of page chrome is hidden and the sky / portrait /
   ambilight stays; the exit eye and cursor hide after a few seconds and come
   back on a tap or mouse move. Swiping left/right switches stations; the
   first entry shows a short hint. */

(function () {
  'use strict';

  const ROTATE_KEY = 'xeno.viewing.rotate';
  const HINT_KEY = 'xeno.viewing.hinted';
  const DEFAULT_ROTATE_SECONDS = 60;
  const IDLE_MS = 3000;
  const HINT_MS = 4500;

  let rotateTimer = null;
  let idleTimer = null;
  let hintTimer = null;
  let savedScroll = 0;
  let hint = null;
  let touchStart = null;
  const eyeButtons = [];
  let bound = false;
  let modeBar = null;
  let speedPanel = null;
  let speedRange = null;
  let speedOutput = null;
  // Once the user picks 3D, later stations that have a model open in 3D too.
  let prefer3d = true;

  function T(key, vars) {
    const value =
      window.XenoText && typeof window.XenoText.t === 'function'
        ? window.XenoText.t(key, vars)
        : '';
    return value || key;
  }

  function isActive() {
    return document.body.classList.contains('is-viewing');
  }

  function dialogBlocking() {
    return Boolean(document.querySelector('dialog[open]'));
  }

  function rotateSeconds() {
    let seconds = DEFAULT_ROTATE_SECONDS;
    try {
      const raw = window.localStorage.getItem(ROTATE_KEY);
      if (raw !== null && raw !== '') {
        const value = Number(raw);
        if (Number.isFinite(value) && value >= 0) seconds = value;
      }
    } catch (error) {
      /* storage can be unavailable */
    }
    return seconds;
  }

  function setRotateSeconds(seconds) {
    const value = Math.max(0, Math.round(Number(seconds) || 0));
    try {
      window.localStorage.setItem(ROTATE_KEY, String(value));
    } catch (error) {
      /* storage can be unavailable; the timer still updates */
    }
    if (isActive()) startRotation();
    return value;
  }

  /* ---------- 2D / 3D view mode (the 3D layer lives in js/planet3d.js) ---------- */

  function stationId() {
    return window.XenoApp && typeof window.XenoApp.currentId === 'function'
      ? window.XenoApp.currentId()
      : '';
  }

  function modelRef() {
    return window.XenoPlanet3D && typeof window.XenoPlanet3D.modelFor === 'function'
      ? window.XenoPlanet3D.modelFor(stationId())
      : 'none';
  }

  function has3dLayer() {
    return Boolean(
      window.XenoLayers &&
        typeof window.XenoLayers.list === 'function' &&
        window.XenoLayers.list().some((layer) => layer.id === '3d')
    );
  }

  function can3d() {
    return has3dLayer() && modelRef() !== 'none';
  }

  function is3dActive() {
    return Boolean(window.XenoLayers && window.XenoLayers.activeId === '3d');
  }

  function currentAnimationSpeed() {
    if (
      window.XenoPlanet3D &&
      typeof window.XenoPlanet3D.animationSpeed === 'function'
    ) {
      const value = Number(window.XenoPlanet3D.animationSpeed());
      if (Number.isFinite(value)) return value;
    }
    return 1;
  }

  function formatAnimationSpeed(value) {
    const speed = Math.round(Number(value || 0) * 100) / 100;
    return String(speed) + '×';
  }

  function syncSpeedPanel() {
    if (!speedPanel) return;
    const speed = currentAnimationSpeed();
    if (speedRange) speedRange.value = String(speed);
    if (speedOutput) speedOutput.textContent = formatAnimationSpeed(speed);
  }

  function hideSpeedPanel() {
    if (!speedPanel) return;
    speedPanel.hidden = true;
    if (modeBar) {
      const button = modeBar.querySelector('[data-view-speed]');
      if (button) {
        button.setAttribute('aria-expanded', 'false');
        button.classList.remove('is-open');
      }
    }
  }

  function createSpeedPanel() {
    if (speedPanel) return;
    speedPanel = document.createElement('div');
    speedPanel.id = 'viewing-speed';
    speedPanel.className = 'viewing-speed';
    speedPanel.hidden = true;
    speedPanel.innerHTML =
      '<label class="viewing-speed__row">' +
      `<span class="viewing-speed__label" data-i18n="viewing.speedTitle">${T('viewing.speedTitle')}</span>` +
      `<input class="viewing-speed__range" type="range" min="0" max="4" step="0.25" value="1" data-i18n-aria="viewing.speedAria" aria-label="${T('viewing.speedAria')}">` +
      '<output class="viewing-speed__value">1×</output></label>';
    document.body.appendChild(speedPanel);
    speedRange = speedPanel.querySelector('.viewing-speed__range');
    speedOutput = speedPanel.querySelector('.viewing-speed__value');
    if (speedRange) {
      speedRange.addEventListener('input', () => {
        if (
          window.XenoPlanet3D &&
          typeof window.XenoPlanet3D.setAnimationSpeed === 'function'
        ) {
          window.XenoPlanet3D.setAnimationSpeed(Number(speedRange.value));
        }
        syncSpeedPanel();
        armIdle();
      });
    }
    syncSpeedPanel();
  }

  function showSpeedPanel() {
    createSpeedPanel();
    syncSpeedPanel();
    speedPanel.hidden = false;
    if (modeBar) {
      const button = modeBar.querySelector('[data-view-speed]');
      if (button) {
        button.setAttribute('aria-expanded', 'true');
        button.classList.add('is-open');
      }
    }
  }

  function createModeBar() {
    if (modeBar) return;
    modeBar = document.createElement('div');
    modeBar.id = 'viewing-modes';
    modeBar.className = 'viewing-modes';
    modeBar.setAttribute('role', 'group');
    modeBar.innerHTML =
      '<button type="button" class="viewing-mode" data-view-mode="2d">2D</button>' +
      '<button type="button" class="viewing-mode" data-view-mode="3d">3D</button>' +
      `<button type="button" class="viewing-mode viewing-mode--light" data-view-light aria-pressed="false" data-i18n="model.lightingShort" title="${T('model.lighting', '光照模拟')}">${T('model.lightingShort', '光照')}</button>` +
      `<button type="button" class="viewing-mode viewing-mode--speed" data-view-speed data-i18n="viewing.speed" data-i18n-aria="viewing.speedTitle" aria-label="${T('viewing.speedTitle', '动画速度')}" title="${T('viewing.speedTitle', '动画速度')}" aria-expanded="false">${T('viewing.speed', '速度')}</button>` +
      `<button type="button" class="viewing-mode viewing-mode--reset" data-view-reset data-i18n="viewing.reset" data-i18n-aria="viewing.resetAria" aria-label="${T('viewing.resetAria', '重置坐标')}">${T('viewing.reset', '重置')}</button>` +
      `<button type="button" class="viewing-mode viewing-mode--space" data-view-space data-i18n="space.open" data-i18n-aria="space.open" aria-label="${T('space.open', '空间预览')}">${T('space.open', '空间预览')}</button>`;
    modeBar.addEventListener('click', (event) => {
      const spaceButton = event.target.closest
        ? event.target.closest('[data-view-space]')
        : null;
      if (spaceButton) {
        if (!isActive()) return;
        if (window.XenoSpace) window.XenoSpace.open();
        armIdle();
        return;
      }
      const speedButton = event.target.closest
        ? event.target.closest('[data-view-speed]')
        : null;
      if (speedButton) {
        if (!isActive()) return;
        if (speedPanel && !speedPanel.hidden) hideSpeedPanel();
        else showSpeedPanel();
        armIdle();
        return;
      }
      const resetButton = event.target.closest
        ? event.target.closest('[data-view-reset]')
        : null;
      if (resetButton) {
        if (!isActive()) return;
        if (window.XenoPlanet3D && typeof window.XenoPlanet3D.resetView === 'function') {
          window.XenoPlanet3D.resetView();
        }
        armIdle();
        return;
      }
      const lightButton = event.target.closest
        ? event.target.closest('[data-view-light]')
        : null;
      if (lightButton) {
        if (!isActive()) return;
        if (window.XenoLighting) window.XenoLighting.toggle();
        armIdle();
        return;
      }
      const button = event.target.closest
        ? event.target.closest('[data-view-mode]')
        : null;
      if (!button || !isActive()) return;
      const mode = button.getAttribute('data-view-mode');
      if (mode === '3d' && !can3d()) return;
      prefer3d = mode === '3d';
      applyViewMode();
      armIdle();
    });
    document.body.appendChild(modeBar);
  }

  function updateModeBar() {
    if (!modeBar) return;
    const available = can3d();
    const active3d = is3dActive();
    modeBar.querySelectorAll('[data-view-mode]').forEach((button) => {
      const mode = button.getAttribute('data-view-mode');
      const selected = mode === '3d' ? active3d : !active3d;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', selected ? 'true' : 'false');
      const disabled = mode === '3d' && !available;
      button.disabled = disabled;
      button.classList.toggle('is-disabled', disabled);
    });
    const lightButton = modeBar.querySelector('[data-view-light]');
    if (lightButton) {
      const simulated = window.XenoLighting
        ? window.XenoLighting.enabled()
        : true;
      lightButton.classList.toggle('is-active', simulated);
      lightButton.setAttribute('aria-pressed', simulated ? 'true' : 'false');
      lightButton.hidden = !active3d;
      lightButton.disabled = !active3d;
    }
    const resetButton = modeBar.querySelector('[data-view-reset]');
    if (resetButton) {
      resetButton.hidden = !active3d;
      resetButton.disabled = !active3d;
    }
    const speedButton = modeBar.querySelector('[data-view-speed]');
    if (speedButton) {
      speedButton.hidden = !active3d;
      speedButton.disabled = !active3d;
      if (!active3d) hideSpeedPanel();
    }
  }

  function applyViewMode() {
    if (!window.XenoLayers) return;
    const id = stationId();
    const ref = modelRef();
    const want3d = prefer3d && can3d();
    if (want3d) {
      const was3d = is3dActive();
      if (window.XenoPlanet3D) window.XenoPlanet3D.prepare(id, ref);
      if (!was3d) window.XenoLayers.setActive('3d');
      else if (window.XenoPlanet3D) window.XenoPlanet3D.activatePrepared();
    } else if (is3dActive()) {
      window.XenoLayers.setActive('2d');
    }
    updateModeBar();
  }

  function eyeIconMarkup() {
    return (
      '<svg class="win-eye__open" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M2.6 12S6.1 5.6 12 5.6 21.4 12 21.4 12 17.9 18.4 12 18.4 2.6 12 2.6 12Z"></path>' +
      '<circle cx="12" cy="12" r="3"></circle>' +
      '</svg>' +
      '<svg class="win-eye__closed" viewBox="0 0 24 24" aria-hidden="true">' +
      '<path d="M3.2 3.2 20.8 20.8"></path>' +
      '<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"></path>' +
      '<path d="M6.4 7.7A17 17 0 0 0 2.6 12S6.1 18.4 12 18.4c1.2 0 2.3-.24 3.3-.63"></path>' +
      '<path d="M10.5 5.9c.5-.07 1-.12 1.5-.12 5.9 0 9.4 6.22 9.4 6.22a17.5 17.5 0 0 1-3 3.9"></path>' +
      '</svg>'
    );
  }

  function updateEye() {
    const active = isActive();
    const label = active
      ? T('viewing.exit')
      : T('viewing.toggle');
    eyeButtons.forEach((button) => {
      button.classList.toggle('is-on', active);
      button.setAttribute('aria-pressed', active ? 'true' : 'false');
      button.setAttribute('aria-label', label);
      button.title = label;
    });
  }

  function makeEyeButton(id, className) {
    const button = document.createElement('button');
    button.id = id;
    button.type = 'button';
    button.className = className + ' view-eye';
    button.setAttribute('aria-pressed', 'false');
    button.innerHTML = eyeIconMarkup();
    button.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggle();
    });
    eyeButtons.push(button);
    return button;
  }

  function createEyeButton() {
    const controls = document.getElementById('window-controls');
    // Only the desktop shell gets the eye inside the window-controls strip:
    // showing that hidden strip in a phone WebView widened the layout viewport
    // and blew the whole background up.
    if (
      window.xenoWindow &&
      controls &&
      !document.getElementById('win-eye')
    ) {
      const button = makeEyeButton('win-eye', 'win-btn win-btn--eye');
      const min = document.getElementById('win-min');
      if (min && min.parentNode === controls) {
        controls.insertBefore(button, min);
      } else {
        controls.appendChild(button);
      }
    }
    // Android / browser: there are no window buttons, so the eye sits at the
    // top of the page, left of the temperature-unit button.
    if (!window.xenoWindow && !document.getElementById('win-eye-mobile')) {
      const actions = document.querySelector('.topbar__actions');
      if (actions) {
        const unit = document.getElementById('unit-toggle');
        const mobile = makeEyeButton(
          'win-eye-mobile',
          'icon-btn view-eye-btn'
        );
        if (unit && unit.parentNode === actions) {
          actions.insertBefore(mobile, unit);
        } else {
          actions.insertBefore(mobile, actions.firstChild);
        }
        document.body.classList.add('has-view-eye');
      }
    }
    updateEye();
  }

  /* ---------- idle timers ---------- */

  function armIdle() {
    if (idleTimer) window.clearTimeout(idleTimer);
    document.body.classList.remove('is-cursor-idle', 'is-ui-idle');
    if (!isActive()) return;
    idleTimer = window.setTimeout(() => {
      idleTimer = null;
      if (!isActive()) return;
      document.body.classList.add('is-cursor-idle', 'is-ui-idle');
    }, IDLE_MS);
  }

  function onInput() {
    if (!isActive()) return;
    dismissHint();
    armIdle();
  }

  /* ---------- first-time hint ---------- */

  function hintShown() {
    try {
      return window.localStorage.getItem(HINT_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function markHintShown() {
    try {
      window.localStorage.setItem(HINT_KEY, '1');
    } catch (error) {
      /* ignore */
    }
  }

  function showHint() {
    if (hintShown() || !isActive()) return;
    if (!hint) {
      hint = document.createElement('div');
      hint.id = 'viewing-hint';
      hint.className = 'viewing-hint';
      hint.setAttribute('role', 'status');
      hint.innerHTML =
        '<span class="viewing-hint__swipe">' +
        '<i class="viewing-hint__arrow">‹</i>' +
        '<span class="viewing-hint__text" data-viewing-hint="swipe"></span>' +
        '<i class="viewing-hint__arrow">›</i>' +
        '</span>' +
        '<span class="viewing-hint__sub" data-viewing-hint="tap"></span>';
      document.body.appendChild(hint);
    }
    hint.querySelector('[data-viewing-hint="swipe"]').textContent = T(
      is3dActive() ? 'viewing.swipeHint3d' : 'viewing.swipeHint'
    );
    hint.querySelector('[data-viewing-hint="tap"]').textContent = T(
      'viewing.tapHint'
    );
    hint.classList.add('is-on');
    hintTimer = window.setTimeout(() => {
      dismissHint();
    }, HINT_MS);
    markHintShown();
  }

  function dismissHint() {
    if (hintTimer) {
      window.clearTimeout(hintTimer);
      hintTimer = null;
    }
    if (hint) hint.classList.remove('is-on');
  }

  /* ---------- rotation ---------- */

  function startRotation() {
    stopRotation();
    const seconds = rotateSeconds();
    if (!seconds) return;
    rotateTimer = window.setInterval(() => {
      if (!isActive() || document.hidden || dialogBlocking()) return;
      const next = document.getElementById('next-station');
      if (next) next.click();
    }, seconds * 1000);
  }

  function stopRotation() {
    if (rotateTimer) {
      window.clearInterval(rotateTimer);
      rotateTimer = null;
    }
  }

  /* ---------- enter / exit ---------- */

  function closeOpenDialogs() {
    document.querySelectorAll('dialog[open]').forEach((dialog) => {
      try {
        dialog.close();
      } catch (error) {
        /* ignore */
      }
    });
  }

  function enter() {
    if (isActive()) return;
    savedScroll = window.scrollY || document.documentElement.scrollTop || 0;
    closeOpenDialogs();
    createModeBar();
    hideSpeedPanel();
    document.body.classList.add('is-viewing');
    document.documentElement.classList.add('is-viewing');
    window.scrollTo(0, 0);
    updateEye();
    applyViewMode();
    if (window.XenoAmbience && typeof window.XenoAmbience.enter === 'function') {
      window.XenoAmbience.enter();
    }
    startRotation();
    armIdle();
    showHint();
  }

  function exit() {
    if (!isActive()) return;
    if (window.XenoAmbience && typeof window.XenoAmbience.exit === 'function') {
      window.XenoAmbience.exit();
    }
    if (is3dActive()) window.XenoLayers.setActive('2d');
    hideSpeedPanel();
    document.body.classList.remove('is-viewing', 'is-cursor-idle', 'is-ui-idle');
    document.documentElement.classList.remove('is-viewing');
    updateEye();
    stopRotation();
    dismissHint();
    if (idleTimer) {
      window.clearTimeout(idleTimer);
      idleTimer = null;
    }
    window.requestAnimationFrame(() => {
      window.scrollTo(0, savedScroll);
    });
  }

  function toggle() {
    if (isActive()) exit();
    else enter();
  }

  /* ---------- input: keyboard, swipe, double click ---------- */

  function onKeydown(event) {
    if (event.ctrlKey || event.metaKey || event.altKey || event.isComposing) {
      return;
    }
    if (dialogBlocking()) return;
    const target = event.target;
    const tag = target && target.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      (target && target.isContentEditable)
    ) {
      return;
    }
    if (event.key === 'Escape') {
      if (isActive()) {
        event.preventDefault();
        exit();
      }
      return;
    }
    if ((event.key === 'v' || event.key === 'V') && !event.repeat) {
      event.preventDefault();
      toggle();
    }
  }

  function onDoubleClick(event) {
    if (!isActive()) return;
    if (dialogBlocking()) return;
    if (
      window.matchMedia &&
      window.matchMedia('(hover: hover) and (pointer: fine)').matches !== true
    ) {
      return;
    }
    if (
      event.target &&
      event.target.closest &&
      (event.target.closest('#window-controls') ||
        event.target.closest('.viewing-speed'))
    ) {
      return;
    }
    event.preventDefault();
    exit();
  }

  function onTouchStart(event) {
    if (!isActive() || !event.touches || !event.touches[0]) return;
    if (dialogBlocking() || event.touches.length !== 1) {
      touchStart = null;
      return;
    }
    const target = event.target;
    if (
      target &&
      target.closest &&
      target.closest('#win-eye, #win-eye-mobile, #window-controls, .viewing-modes, .viewing-speed')
    ) {
      touchStart = null;
      return;
    }
    const touch = event.touches[0];
    touchStart = {
      x: touch.clientX,
      y: touch.clientY,
      at: Date.now(),
      onModel:
        is3dActive() &&
        window.XenoPlanet3D &&
        typeof window.XenoPlanet3D.isPointerOnModel === 'function'
          ? window.XenoPlanet3D.isPointerOnModel(touch.clientX, touch.clientY)
          : false
    };
  }

  function onTouchEnd(event) {
    if (!isActive() || !touchStart) return;
    if (dialogBlocking()) {
      touchStart = null;
      return;
    }
    const start = touchStart;
    touchStart = null;
    const touch =
      (event.changedTouches && event.changedTouches[0]) ||
      (event.touches && event.touches[0]);
    if (!touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    if (Math.abs(dx) < 48 || Math.abs(dx) < Math.abs(dy) * 1.6) return;
    if (Date.now() - start.at > 900) return;
    // On the 3D stage a touch that begins on the planet drags it; a swipe that
    // begins beside the planet changes stations. (Gesture navigation owns the
    // extreme screen edges on Android, so the empty stage is the reliable area.)
    if (is3dActive() && start.onModel) return;
    const button = document.getElementById(dx < 0 ? 'next-station' : 'prev-station');
    if (button) button.click();
  }

  function onStationChange() {
    if (!isActive()) return;
    applyViewMode();
    // A manual (or automatic) switch gives the new station a full interval
    // instead of inheriting the previous station's countdown.
    startRotation();
  }

  function on3dError() {
    if (!isActive()) return;
    prefer3d = false;
    applyViewMode();
    if (window.XenoApp && typeof window.XenoApp.showToast === 'function') {
      window.XenoApp.showToast(T('model.loadFailed'));
    }
  }

  function setMode(mode) {
    if (mode === '3d' && !can3d()) return;
    prefer3d = mode === '3d';
    if (isActive()) applyViewMode();
  }

  function bind() {
    if (bound) return;
    bound = true;
    ['pointermove', 'pointerdown', 'keydown', 'touchstart', 'wheel'].forEach(
      (type) => {
        window.addEventListener(type, onInput, { passive: true });
      }
    );
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('dblclick', onDoubleClick);
    document.addEventListener('touchstart', onTouchStart, { passive: true });
    document.addEventListener('touchend', onTouchEnd, { passive: true });
    document.addEventListener('xeno:station', onStationChange);
    document.addEventListener('xeno:3d-error', on3dError);
    document.addEventListener('xeno:lighting-changed', updateModeBar);
    document.addEventListener('xeno:animation-speed', syncSpeedPanel);
    const viewingEntry = document.getElementById('open-viewing');
    if (viewingEntry) {
      viewingEntry.addEventListener('click', (event) => {
        event.preventDefault();
        enter();
      });
    }
    window.addEventListener('resize', () => {
      if (window.XenoLayers && window.XenoLayers.resize) {
        window.XenoLayers.resize({
          width: window.innerWidth,
          height: window.innerHeight
        });
      }
    });
    document.addEventListener('visibilitychange', () => {
      if (!window.XenoLayers) return;
      if (document.hidden) {
        if (window.XenoLayers.pause) window.XenoLayers.pause();
      } else if (window.XenoLayers.resume) {
        window.XenoLayers.resume();
      }
    });
  }

  createEyeButton();
  bind();

  window.XenoViewing = {
    enter,
    exit,
    toggle,
    isActive,
    rotateSeconds,
    setRotateSeconds,
    mode: () => (is3dActive() ? '3d' : '2d'),
    setMode
  };
})();
