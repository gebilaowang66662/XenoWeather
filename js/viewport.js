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
    root.style.setProperty('--vvh', Math.round(viewport.height) + 'px');
    // Chromium shifts the visual viewport to reveal a focused field; the dialog
    // compensates with this offset so the page does not appear to jump up.
    root.style.setProperty('--vv-top', Math.round(viewport.offsetTop || 0) + 'px');
    // How much of the layout viewport the keyboard covers. WebViews that do not
    // support interactive-widget still report the full innerHeight here.
    var covered = Math.max(0, window.innerHeight - viewport.height);
    root.style.setProperty('--kb', Math.round(covered) + 'px');
    root.classList.toggle('kb-open', covered > 100);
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
    var dialog = field.closest('dialog[open]');
    if (!dialog) return;
    if (!/^(INPUT|TEXTAREA|SELECT)$/.test(field.tagName)) return;
    try {
      field.scrollIntoView({ block: 'center', behavior: 'smooth' });
    } catch (error) {
      field.scrollIntoView();
    }
  }

  document.addEventListener('focusin', function (event) {
    var field = event.target;
    if (!field || !field.closest || !field.closest('dialog[open]')) return;
    window.setTimeout(revealFocusedField, 340);
  });

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', function () {
      var field = document.activeElement;
      if (!field || !field.closest || !field.closest('dialog[open]')) return;
      window.setTimeout(revealFocusedField, 140);
    });
  }
  window.addEventListener('orientationchange', sync);
})();
