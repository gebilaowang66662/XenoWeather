/* XenoWeather — shared collapsible section navigation.

   Three dialogs use the same markup: the planet dossier, the observatory
   chooser and settings. Desktop shows a left rail (icons + labels, collapsible
   to icons); narrow screens turn the same element into a horizontal top bar.
   Paged navs show one panel at a time (settings handles its own tabs; the
   dossier and observatory chooser use the shared pages mode below). The older
   scroll-mode tracker is kept as a fallback for any future anchor-style nav. */

(function () {
  'use strict';

  const COLLAPSE_KEY = 'xeno.sidenav.collapsed';
  const MOBILE_QUERY = '(max-width: 900px)';

  const ICONS = {
    image:
      '<rect x="3" y="5" width="18" height="14" rx="2"></rect>' +
      '<circle cx="8.5" cy="9.5" r="1.4"></circle>' +
      '<path d="m4 17 5-5 4 4 3-2 4 4"></path>',
    info:
      '<circle cx="12" cy="12" r="9"></circle>' +
      '<path d="M12 11v5M12 8h.01"></path>',
    planet:
      '<circle cx="12" cy="12" r="5.2"></circle>' +
      '<path d="M4 16.5c3.7 2.2 12.8.5 16-4.4"></path>',
    sparkle:
      '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8Z"></path>' +
      '<path d="M19 16l.7 2.1L22 19l-2.3.7L19 22l-.7-2.3L16 19l2.3-.9Z"></path>',
    cloud:
      '<path d="M6.2 16.5a4 4 0 0 1 .5-8A5.5 5.5 0 0 1 17 9.6a3.5 3.5 0 0 1-.6 6.9Z"></path>' +
      '<path d="M8 20h8"></path>',
    globe:
      '<circle cx="12" cy="12" r="9"></circle>' +
      '<path d="M3 12h18M12 3c2.6 2.6 4 5.6 4 9s-1.4 6.4-4 9c-2.6-2.6-4-5.6-4-9s1.4-6.4 4-9Z"></path>',
    heart:
      '<path d="M12 20.5S4 15.8 4 9.7A4.2 4.2 0 0 1 12 7a4.2 4.2 0 0 1 8 2.7c0 6.1-8 10.8-8 10.8Z"></path>'
  };

  const setups = [];
  const pageSetups = new Map();
  let collapsed = false;

  function readCollapsed() {
    try {
      return window.localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch (error) {
      return false;
    }
  }

  function writeCollapsed() {
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch (error) {
      /* storage can be unavailable */
    }
  }

  function isMobile() {
    return Boolean(
      window.matchMedia && window.matchMedia(MOBILE_QUERY).matches
    );
  }

  function iconMarkup(name) {
    const paths = ICONS[name];
    if (!paths) return '';
    return (
      '<svg class="sidenav__icon" viewBox="0 0 24 24" aria-hidden="true">' +
      paths +
      '</svg>'
    );
  }

  function injectIcons() {
    document.querySelectorAll('[data-sidenav-icon]').forEach((button) => {
      if (button.querySelector('.sidenav__icon')) return;
      const markup = iconMarkup(button.getAttribute('data-sidenav-icon'));
      if (markup) button.insertAdjacentHTML('afterbegin', markup);
    });
  }

  function syncTitles() {
    document.querySelectorAll('.sidenav__item').forEach((button) => {
      const label = button.querySelector('.sidenav__label');
      const text = label ? label.textContent.trim() : '';
      if (text) button.setAttribute('title', text);
      else button.removeAttribute('title');
    });
  }

  function applyCollapsed() {
    document.querySelectorAll('[data-sidenav]').forEach((nav) => {
      nav.classList.toggle('is-collapsed', collapsed);
      nav.querySelectorAll('[data-sidenav-toggle]').forEach((button) => {
        button.setAttribute('aria-expanded', String(!collapsed));
      });
    });
    syncTitles();
  }

  function bindToggles() {
    document.querySelectorAll('[data-sidenav-toggle]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        collapsed = !collapsed;
        writeCollapsed();
        applyCollapsed();
      });
    });
  }

  function setupScrollNav(nav) {
    const dialog = nav.closest('dialog');
    const layout = nav.parentElement;
    if (!dialog || !layout) return;
    const container =
      dialog.querySelector('[data-sidenav-scroll]') ||
      dialog.querySelector('.modal__panel');
    if (!container) return;
    const header =
      dialog.querySelector('[data-sidenav-header]') ||
      dialog.querySelector('.modal__head');
    let timer = 0;
    let jumpFallback = 0;

    function updateTop() {
      const height = header ? header.getBoundingClientRect().height : 0;
      layout.style.setProperty('--sidenav-top', Math.round(height) + 'px');
    }

    function activeButtons() {
      return Array.from(nav.querySelectorAll('[data-sidenav-jump]'));
    }

    function sync() {
      const buttons = activeButtons();
      if (!buttons.length) return;
      const mobile = isMobile();
      const headerHeight = header ? header.getBoundingClientRect().height : 0;
      const navHeight = mobile ? nav.getBoundingClientRect().height : 0;
      const rect = container.getBoundingClientRect();
      const limit = rect.top + headerHeight + navHeight + 22;
      let active = buttons[0].getAttribute('data-sidenav-jump');
      buttons.forEach((button) => {
        const id = button.getAttribute('data-sidenav-jump');
        const target = id ? document.getElementById(id) : null;
        if (!target) return;
        if (target.getBoundingClientRect().top <= limit) active = id;
      });
      if (
        container.scrollHeight > container.clientHeight &&
        container.scrollTop + container.clientHeight >=
          container.scrollHeight - 2
      ) {
        active = buttons[buttons.length - 1].getAttribute('data-sidenav-jump');
      }
      buttons.forEach((button) => {
        const on = button.getAttribute('data-sidenav-jump') === active;
        button.classList.toggle('is-active', on);
        if (on) button.setAttribute('aria-current', 'true');
        else button.removeAttribute('aria-current');
      });
    }

    function schedule() {
      if (timer) return;
      timer = window.setTimeout(() => {
        timer = 0;
        sync();
      }, 30);
    }

    function jump(id) {
      const target = id ? document.getElementById(id) : null;
      if (!target) return;
      const mobile = isMobile();
      const headerHeight = header ? header.getBoundingClientRect().height : 0;
      const navHeight = mobile ? nav.getBoundingClientRect().height : 0;
      const rect = container.getBoundingClientRect();
      const targetRect = target.getBoundingClientRect();
      const top =
        container.scrollTop + (targetRect.top - rect.top) - headerHeight - navHeight - 12;
      const reduce =
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const before = container.scrollTop;
      container.scrollTo({
        top: Math.max(0, top),
        behavior: reduce ? 'auto' : 'smooth'
      });
      // Hidden windows (and some embedded WebViews) suppress smooth scrolling
      // entirely. If the position has not moved shortly after the jump, settle
      // synchronously instead of leaving the click with no visible effect.
      if (jumpFallback) window.clearTimeout(jumpFallback);
      jumpFallback = 0;
      if (!reduce) {
        jumpFallback = window.setTimeout(() => {
          jumpFallback = 0;
          if (
            Math.abs(container.scrollTop - before) < 1 &&
            Math.abs(container.scrollTop - Math.max(0, top)) > 1
          ) {
            container.scrollTop = Math.max(0, top);
          }
          schedule();
        }, 90);
      }
      // The scroll listener updates the active item while the animation runs;
      // also settle once more in case the target was already in place.
      window.setTimeout(schedule, 520);
    }

    nav.addEventListener('click', (event) => {
      const button =
        event.target && event.target.closest
          ? event.target.closest('[data-sidenav-jump]')
          : null;
      if (!button) return;
      event.preventDefault();
      jump(button.getAttribute('data-sidenav-jump'));
    });

    container.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', () => {
      updateTop();
      schedule();
    });
    if (window.ResizeObserver && header) {
      const observer = new ResizeObserver(() => {
        updateTop();
        schedule();
      });
      observer.observe(header);
    }
    if (window.MutationObserver) {
      const observer = new MutationObserver(() => {
        updateTop();
        schedule();
      });
      observer.observe(dialog, { attributes: true, attributeFilter: ['open'] });
    }
    dialog.addEventListener('toggle', () => {
      updateTop();
      schedule();
    });

    updateTop();
    schedule();
    setups.push({ dialog, container, updateTop, schedule });
  }

  function setupPageNav(nav) {
    const dialog = nav.closest('dialog');
    const container = dialog
      ? dialog.querySelector('[data-sidenav-pages]')
      : null;
    if (!dialog || !container) return;

    function buttons() {
      return Array.from(nav.querySelectorAll('[data-sidenav-jump]'));
    }

    // Show exactly one page inside the dialog body. The body keeps its own
    // scroll position (like settings), so each page starts at the top.
    function show(id, options) {
      const target = id ? document.getElementById(id) : null;
      if (!target || !dialog.contains(target)) return false;
      const list = buttons();
      list.forEach((button) => {
        const on = button.getAttribute('data-sidenav-jump') === id;
        button.classList.toggle('is-active', on);
        button.setAttribute('aria-selected', on ? 'true' : 'false');
      });
      list.forEach((button) => {
        const pageId = button.getAttribute('data-sidenav-jump');
        const page = pageId ? document.getElementById(pageId) : null;
        if (page && dialog.contains(page)) page.hidden = pageId !== id;
      });
      const opts = options || {};
      if (opts.scroll !== false) container.scrollTop = 0;
      if (opts.focus) {
        const current = list.find((button) =>
          button.classList.contains('is-active')
        );
        if (current) current.focus();
      }
      return true;
    }

    nav.addEventListener('click', (event) => {
      const button =
        event.target && event.target.closest
          ? event.target.closest('[data-sidenav-jump]')
          : null;
      if (!button || !nav.contains(button)) return;
      event.preventDefault();
      show(button.getAttribute('data-sidenav-jump'));
    });

    pageSetups.set(nav, { show });
    const initial =
      buttons().find((button) => button.classList.contains('is-active')) ||
      buttons()[0];
    if (initial) show(initial.getAttribute('data-sidenav-jump'));
  }

  function init() {
    collapsed = readCollapsed();
    injectIcons();
    applyCollapsed();
    bindToggles();
    document.querySelectorAll('[data-sidenav]').forEach((nav) => {
      const mode = nav.getAttribute('data-sidenav-mode');
      if (mode === 'tabs') return;
      if (mode === 'pages') {
        setupPageNav(nav);
      } else {
        setupScrollNav(nav);
      }
    });
    document.addEventListener('xeno:language-changed', () => {
      window.setTimeout(syncTitles, 0);
    });
  }

  window.XenoSideNav = {
    refresh: () => {
      setups.forEach((setup) => {
        setup.updateTop();
        setup.schedule();
      });
    },
    show: (navOrDialog, id, options) => {
      const nav =
        navOrDialog && navOrDialog.querySelector
          ? navOrDialog.matches && navOrDialog.matches('dialog')
            ? navOrDialog.querySelector('[data-sidenav]')
            : navOrDialog
          : null;
      const setup = nav ? pageSetups.get(nav) : null;
      return setup ? setup.show(id, options) : false;
    },
    setUp: syncTitles,
    debug: () => ({
      navs: document.querySelectorAll('[data-sidenav]').length,
      pageNavs: pageSetups.size,
      collapsed,
      mobile: isMobile()
    })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
