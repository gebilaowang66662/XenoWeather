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
  }

  if (window.visualViewport) {
    sync();
    window.visualViewport.addEventListener('resize', sync);
    window.visualViewport.addEventListener('scroll', sync);
  }

  window.addEventListener('orientationchange', sync);
})();
