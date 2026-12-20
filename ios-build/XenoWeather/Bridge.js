// Injected into the bundled main frame before the shared scripts start.
(() => {
  'use strict';
  const send = (body) => window.webkit.messageHandlers.xeno.postMessage(body);
  window.xenoFetch = (url, timeout) => send({ action: 'weather', url, timeout });
  window.xenoIOS = {
    requestLocation: () => send({ action: 'location' }),
    cancelVideo: () => send({ action: 'videoClear' }),
    async importVideo(url, report) {
      const parts = [];
      try {
        await send({ action: 'videoStart', url });
        while (true) {
          const result = await send({ action: 'videoNext' });
          if (result.chunk === '') {
            return new File(parts, 'video', { type: result.type });
          }
          if (result.chunk) {
            parts.push(Uint8Array.from(atob(result.chunk), c => c.charCodeAt(0)));
          } else {
            report(result);
            await new Promise(resolve => setTimeout(resolve, 250));
          }
        }
      } catch (error) {
        const en = document.documentElement.lang === 'en';
        if (/cancelled/.test(String(error))) throw Object.assign(new Error(), { cancelled: true });
        if (/size/.test(String(error))) throw new Error(en ? 'Video limit: 80 MB' : '视频上限为 80 MB');
        throw new Error(en ? 'Use a direct HTTPS video link.' : '下载失败，请使用 HTTPS 视频直链。');
      } finally {
        await send({ action: 'videoClear' });
      }
    }
  };

  document.addEventListener('DOMContentLoaded', () => {
    document.documentElement.style.setProperty('--safe-top', 'env(safe-area-inset-top, 0px)');
    const style = document.createElement('style');
    style.textContent = `
      input:not([type=range]), textarea, select { font-size: max(16px, 1em) !important; }
      .settings-block--cache { display: none; }
      .topbar {
        position: sticky;
        top: 0;
        z-index: 20;
        padding-top: max(14px, env(safe-area-inset-top));
      }
      .topbar.is-pinned::before {
        content: "";
        position: absolute;
        inset: 0 calc(50% - 50vw);
        z-index: -1;
        background: rgba(18, 12, 8, .86);
        -webkit-backdrop-filter: blur(18px);
        backdrop-filter: blur(18px);
      }
    `;
    document.head.appendChild(style);
    const bar = document.querySelector('.topbar');
    const sync = () => bar?.classList.toggle('is-pinned', window.scrollY > 2);
    window.addEventListener('scroll', sync, { passive: true });
    sync();
    for (const id of ['about-electron', 'about-chrome']) {
      document.getElementById(id)?.parentElement?.remove();
    }
  }, { once: true });
})();
