/* XenoWeather — built-in weather glyphs (SVG path fragments), rendered by
   icon() in js/app.js. Pure data; keep one glyph per line group. */

window.XENO_ICONS = {
    acid:
      '<path d="M8 19.4h15.8a3.9 3.9 0 0 0 .3-7.8 6.7 6.7 0 0 0-12.7-1.2A4.8 4.8 0 0 0 8 19.4Z"/><path class="wi-drop" d="m11.7 22.2-1.3 3.6"/><path class="wi-drop" style="animation-delay:.38s" d="m16.1 22.2-1.3 3.6"/><path class="wi-drop" style="animation-delay:.76s" d="m20.5 22.2-1.3 3.6"/>',
    clouds:
      '<path d="M7.8 20.4h16a4.1 4.1 0 0 0 .3-8.2 6.6 6.6 0 0 0-12.7-1.1 4.9 4.9 0 0 0-3.6 9.3Z"/><path d="M10.5 25h10" opacity=".42"/>',
    storm:
      '<path d="M8 18.9h15.7a3.8 3.8 0 0 0 .2-7.6A6.6 6.6 0 0 0 11.3 10 4.8 4.8 0 0 0 8 18.9Z"/><path class="wi-bolt" d="m16.8 20.5-3 4.9h3.5l-1 3.2 5.3-6.4h-3.6l1.7-1.7Z"/>',
    lightning:
      '<path d="M7.8 18.2h15.9a3.9 3.9 0 0 0 .1-7.7A6.6 6.6 0 0 0 11.2 9.4 4.8 4.8 0 0 0 7.8 18.2Z"/><path class="wi-bolt" d="m14.2 20.2-2.8 4.6h3.3l-1 3 4.8-6h-3.2l1.4-1.6Z"/><path class="wi-bolt" style="animation-delay:.55s" d="m22 20.2-2.4 4h2.8l-.9 2.6 4.2-5.2h-2.9l1.2-1.4Z"/>',
    haze:
      '<path d="M6 11.8c4.4-2.5 15.6-2.5 20 0"/><path d="M4.5 16.4c5.4-2.4 17.6-2.4 23 0"/><path d="M8.5 21c4-1.7 11-1.7 15 0"/>',
    heat:
      '<circle cx="16" cy="15" r="4.6"/><path d="M16 3.5v3M16 23.5v3M5.5 15h3M23.5 15h3M8.6 7.6l2.1 2.1M21.3 20.3l2.1 2.1M23.4 7.6l-2.1 2.1M10.7 20.3l-2.1 2.1"/>',
    ash:
      '<path d="M8 18.8h15.8a3.9 3.9 0 0 0 .2-7.8A6.6 6.6 0 0 0 11.3 9.8 4.8 4.8 0 0 0 8 18.8Z"/><circle class="wi-fill" cx="12" cy="23" r="1"/><circle class="wi-fill" cx="17" cy="26" r="1.2"/><circle class="wi-fill" cx="21.5" cy="23.4" r=".9"/>',
    dust:
      '<path d="M6 13.2c2.8-5.2 10.8-5.5 14.6-1.2 3.7 4.2.4 9.3-3.7 9.1-3.5-.2-4.8-4.2-2.1-6 2.3-1.5 5.3.2 4.4 2.7"/><circle class="wi-fill" cx="8" cy="21.5" r=".8"/><circle class="wi-fill" cx="12" cy="25.2" r=".65"/><circle class="wi-fill" cx="23.5" cy="8.2" r=".7"/>',
    clear:
      '<circle cx="16" cy="16" r="5.8"/><path d="M16 3.8v3.4M16 24.8v3.4M3.8 16h3.4M24.8 16h3.4M7.4 7.4l2.4 2.4M22.2 22.2l2.4 2.4M24.6 7.4l-2.4 2.4M9.8 22.2l-2.4 2.4"/>',
    frost:
      '<path d="M16 5.5v21M6.7 10.8l18.6 10.4M25.3 10.8 6.7 21.2"/><path d="m16 9.5-2.4-2.4M16 9.5l2.4-2.4M16 22.5l-2.4 2.4M16 22.5l2.4 2.4M9.8 13.3 6.6 12.7M9.8 13.3l-1.4 3M22.2 18.7l3.2.6M22.2 18.7l1.4-3"/>',
    methane:
      '<path d="M8 19.2h15.7a3.8 3.8 0 0 0 .2-7.6A6.6 6.6 0 0 0 11.3 10 4.8 4.8 0 0 0 8 19.2Z"/><path class="wi-drop" d="M13 22.2l-.8 2.1"/><path class="wi-drop" style="animation-delay:.5s" d="M18.2 22.2l-.8 2.1"/>',
    calm:
      '<path d="M5 14.5c4.4-4.5 9.3-4.2 12.3-.1 3 4.2 6.2 3.1 9.2-.4"/><path d="M7 21.5h11"/><circle class="wi-fill" cx="23" cy="21.5" r="1"/>',
    ice:
      '<circle cx="16" cy="16" r="9.6" opacity=".32"/><path d="M16 6.3v19.4M7.6 11.2l16.8 9.6M24.4 11.2 7.6 20.8"/><path d="m16 9.8-2-2M16 9.8l2-2M16 22.2l-2 2M16 22.2l2 2"/>',
    ring:
      '<circle cx="16" cy="16" r="5.7"/><ellipse cx="16" cy="16" rx="12" ry="4.3" transform="rotate(-17 16 16)"/><circle class="wi-fill" cx="4.8" cy="19.2" r=".8"/>',
    geyser:
      '<path d="M4.6 27.2 11 17.1l4 4.4 4.3-7.5 8.2 13.2Z"/><path class="wi-drop" d="M16.5 13V5.6"/><path class="wi-drop" style="animation-delay:.4s" d="M12.8 12.4V8.4"/><path class="wi-drop" style="animation-delay:.7s" d="M20.3 12.4V7.5"/>',
    snow:
      '<path d="M10.2 7.5v9.4M6 10l8.4 4.4M14.4 10 6 14.4"/><path d="M21.8 15.2v9.3M17.6 17.6l8.4 4.4M26 17.6l-8.4 4.4"/>',
    aurora:
      '<path d="M4 22c2.2-8 5.5-13 8.2-13 3.2 0 3.6 6.3 6.2 6.3 2.5 0 3-7.7 5.4-7.7 2.3 0 3.8 8.1 4.2 14.4"/><path d="M4 25.5c4.8-4.2 7.8-5.3 10.5-5.3 3 0 4.2 3.2 6.8 3.2 2 0 3.2-2.1 6.7-2.7" opacity=".55"/>',
    fissure:
      '<path d="M5 5.5 12 12l-3.5 3.5 8 7-3 3 9 4"/><path d="M22.3 5.2 20 10.5l3.6 2.1-2.8 5" opacity=".42"/>',
    diamond:
      '<path d="M10 11h12l-6 15-6-15Z"/><path d="M10 11l3-4h6l3 4M13 11l3 15 3-15"/><path class="wi-twinkle" d="M25 5v4M23 7h4M7 20v3M5.5 21.5h3"/>',
    wind:
      '<path d="M4 11h14a3 3 0 1 0-3-3"/><path d="M4 16h19a3 3 0 1 1-3 3"/><path d="M4 21h11"/>',
    sun:
      '<circle cx="16" cy="16" r="5.6"/><path d="M16 3.4v3.2M16 25.4v3.2M3.4 16h3.2M25.4 16h3.2M6.9 6.9l2.3 2.3M22.8 22.8l2.3 2.3M25.1 6.9l-2.3 2.3M9.2 22.8l-2.3 2.3"/><circle class="wi-fill" cx="14" cy="14" r="1.1"/><circle class="wi-fill" cx="18.4" cy="17.6" r=".8"/>',
    rain:
      '<path d="M7.8 18.6h15.9a3.9 3.9 0 0 0 .2-7.7A6.6 6.6 0 0 0 11.3 9.6 4.8 4.8 0 0 0 7.8 18.6Z"/><path class="wi-drop" d="M11 21.4 9.6 25.6"/><path class="wi-drop" style="animation-delay:.34s" d="M15.8 21.4 14.4 25.6"/><path class="wi-drop" style="animation-delay:.68s" d="M20.6 21.4 19.2 25.6"/>',
    hail:
      '<path d="M7.8 18.4h15.9a3.9 3.9 0 0 0 .2-7.7A6.6 6.6 0 0 0 11.3 9.4 4.8 4.8 0 0 0 7.8 18.4Z"/><circle class="wi-fill" cx="11.4" cy="23" r="1.2"/><circle class="wi-fill" cx="16" cy="25.6" r="1.2"/><circle class="wi-fill" cx="20.6" cy="22.4" r="1.2"/>',
    drizzle:
      '<path d="M7.8 18.6h15.9a3.9 3.9 0 0 0 .2-7.7A6.6 6.6 0 0 0 11.3 9.6 4.8 4.8 0 0 0 7.8 18.6Z"/><path class="wi-drop" d="M12.4 21.6 11.4 24.4"/><path class="wi-drop" style="animation-delay:.5s" d="M17.6 21.6 16.6 24.4"/>',
    sleet:
      '<path d="M7.8 18.6h15.9a3.9 3.9 0 0 0 .2-7.7A6.6 6.6 0 0 0 11.3 9.6 4.8 4.8 0 0 0 7.8 18.6Z"/><path class="wi-drop" d="M11.4 21.6 10.4 24.6"/><circle class="wi-fill" cx="16.4" cy="23.6" r="1.1"/><path class="wi-drop" style="animation-delay:.5s" d="M21 21.6 20 24.6"/>',
    blizzard:
      '<path d="M7.8 17.6h15.9a3.9 3.9 0 0 0 .2-7.7A6.6 6.6 0 0 0 11.3 8.6 4.8 4.8 0 0 0 7.8 17.6Z"/><path d="M6 22.6c4.4-1.6 15.6-1.6 20 0"/><path d="M8 26.4c4-1.4 10.4-1.4 14 0"/>',
    fog:
      '<path d="M6 11.8c4.4-2.5 15.6-2.5 20 0"/><path d="M4.5 16.4c5.4-2.4 17.6-2.4 23 0"/><path d="M8.5 21c4-1.7 11-1.7 15 0"/>',
    tornado:
      '<path d="M6 8h20M8.6 12.4h14.8M11 16.8h10M13.4 21.2h5.2M15.6 25.4h2.2"/>'
  };
