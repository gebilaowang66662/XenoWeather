/* Keyboard-aware viewport height.
   The CSP forbids inline scripts, so this lives in its own file: it mirrors
   window.visualViewport.height into --vvh so dialogs can shrink when the
   software keyboard opens and keep the city search results visible. */

(function () {
  'use strict';

  var root = document.documentElement;

  function sync() {
    var viewport = window.visualViewport;
    if (!viewport) return;
    // The Android shell reports the IME height because Android 15 ignores
    // adjustResize in edge-to-edge mode.
    var ime = Number(window.__xenoIme || 0);
    var height = viewport.height;
    if (ime > 0) {
      height = Math.min(height, Math.max(240, window.innerHeight - ime));
    }
    root.style.setProperty('--vvh', Math.round(height) + 'px');
    // Chromium shifts the visual viewport to reveal a focused field; the dialog
    // compensates with this offset so the page does not appear to jump up.
    root.style.setProperty('--vv-top', Math.round(viewport.offsetTop || 0) + 'px');
    // How much of the layout viewport the keyboard covers. WebViews that do not
    // support interactive-widget still report the full innerHeight here.
    var covered = Math.max(0, window.innerHeight - viewport.height);
    root.style.setProperty('--kb', Math.round(covered) + 'px');
    root.classList.toggle('kb-open', covered > 80 || ime > 80);
  }

  if (window.visualViewport) {
    sync();
    window.visualViewport.addEventListener('resize', sync);
    window.visualViewport.addEventListener('scroll', sync);
  }

  // Android WebView shifts the visual viewport when the keyboard opens instead of
  // resizing the page, so a focused field near the bottom of a dialog can end up
  // under the keyboard. Pull it back into view once the keyboard animation ends.
  function revealFocusedField() {
    var field = document.activeElement;
    if (!field || !field.closest) return;
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) return;
    var dialog = field.closest('dialog');
    if (!dialog) return;
    // The browser's own reveal can scroll the dialog box itself (overflow:hidden
    // is still script-scrollable), which pushes the last rows under the keyboard.
    dialog.scrollTop = 0;
    var panel = field.closest('.modal__panel');
    if (!panel) return;
    var rect = field.getBoundingClientRect();
    var panelRect = panel.getBoundingClientRect();
    var margin = 28;
    if (rect.bottom > panelRect.bottom - margin) {
      panel.scrollTop += rect.bottom - (panelRect.bottom - margin);
    } else if (rect.top < panelRect.top + margin) {
      panel.scrollTop -= panelRect.top + margin - rect.top;
    }
  }

  document.addEventListener('focusin', function (event) {
    var field = event.target;
    if (!field || !field.closest || !field.closest('dialog[open]')) return;
    window.setTimeout(revealFocusedField, 180);
    window.setTimeout(revealFocusedField, 420);
    window.setTimeout(revealFocusedField, 760);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      var field = document.activeElement;
      if (!field || !field.closest || !field.closest('dialog[open]')) return;
      window.setTimeout(revealFocusedField, 140);
    });
  }
  window.XenoViewport = { sync: sync, syncDialogSticky: syncDialogSticky };
  // The destination list pins its header above the search row, so the search
  // row needs the measured header height as its sticky offset.
  function syncDialogSticky() {
    var dialog = document.getElementById('destinations-dialog');
    if (!dialog) return;
    var head = dialog.querySelector('.modal__head');
    if (!head) return;
    dialog.style.setProperty('--dest-head', Math.round(head.offsetHeight) + 'px');
  }

  document.addEventListener(
    'toggle',
    function (event) {
      var target = event.target;
      if (target && target.id === 'destinations-dialog' && target.open) {
        window.setTimeout(syncDialogSticky, 30);
      }
    },
    true
  );

  window.addEventListener('resize', syncDialogSticky);
  window.addEventListener('orientationchange', syncDialogSticky);
  window.setTimeout(syncDialogSticky, 400);

  window.addEventListener('orientationchange', sync);
})();
