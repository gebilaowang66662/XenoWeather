/* XenoWeather — procedural weather canvas.
   No images, no dependencies: clouds are CSS, particles live here. */

(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const prefersReducedMotion = window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : { matches: false };

  const rand = (min, max) => min + Math.random() * (max - min);
  const clamp = (v, min, max) => Math.max(min, Math.min(max, v));

  class SkyEngine {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.mode = 'acid';
      this.starsEnabled = 0;
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.stars = [];
      this.particles = [];
      this.flash = 0;
      this.boltLife = 0;
      this.bolt = null;
      this.nextBoltAt = 0;
      this.lastTime = 0;
      this.raf = null;
      this.running = true;
      this.reduced = prefersReducedMotion.matches;

      this._loop = this._loop.bind(this);
      this._onResize = this._onResize.bind(this);
      this._onVisibility = this._onVisibility.bind(this);

      // Everything that can stop the field is recorded as a named reason, so
      // resuming only ever happens when the last reason is gone. Four separate
      // booleans let one of them stay stuck and blank the sky.
      //   modal  - a dialog needs its backdrop-filter re-blurred every frame
      //   video  - a video portrait is playing; nothing behind it is visible
      //   scroll - the fixed backdrop does not need redrawing while it moves
      //   hidden - the page is in the background
      this.reasons = new Set();
      // A planet portrait covers the whole scene, so the star field behind it
      // is invisible. Mirror that state here: painting stars then put them on
      // top of the photo, and whoever paused the loop did not always resume it,
      // which left the sky blank after the photo closed.
      this._covered = document.body.classList.contains('has-portrait');
      this.observeCover();

      this.resize();
      window.addEventListener('resize', this._onResize, { passive: true });
      document.addEventListener('visibilitychange', this._onVisibility);

      // Input tracking feeds the idle throttle.
      this.lastInputAt = 0;
      ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((type) => {
        window.addEventListener(type, () => { this.lastInputAt = performance.now(); }, { passive: true });
      });
      document.addEventListener('xeno:quality-changed', () => {
        this.resize();
        this.paint();
      });

      if (this.reduced) {
        this.drawStatic();
      } else {
        this.raf = requestAnimationFrame(this._loop);
      }
    }

    observeCover() {
      if (!window.MutationObserver) return;
      this._coverObserver = new MutationObserver(() => {
        const covered = document.body.classList.contains('has-portrait');
        if (covered === this._covered) return;
        this._covered = covered;
        if (!covered) {
          // No portrait is on screen any more, so a video pause that was
          // never released cannot still be justified.
          this.reasons.delete('video');
        }
        this.buildStars();
        // Paint one frame right away: the loop may still be stopped, which used
        // to freeze the canvas on the previous station and look like the stars
        // never came back. paint() drops the particles when a video is playing.
        this.paint();
        this.sync();
      });
      this._coverObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ['class']
      });
    }

    _onResize() {
      window.clearTimeout(this._resizeTimer);
      this._resizeTimer = window.setTimeout(() => {
        this.resize();
        if (this.reduced) this.drawStatic();
      }, 160);
    }

    _onVisibility() {
      this.running = !document.hidden;
      this.sync();
    }

    // Picture-quality settings (settings dialog): the star field is a full-screen
    // canvas, so it must follow the same resolution/frame-rate budget as the sky.
    quality() {
      let quality = { dpr: 1, fps: 24, idle: true };
      try {
        const stored = window.XenoStore && window.XenoStore.getSettings().quality;
        if (stored && typeof stored === "object") quality = Object.assign(quality, stored);
      } catch (error) {
        /* store not ready */
      }
      const dpr = Number(quality.dpr);
      const fps = Number(quality.fps);
      return {
        dpr: Number.isFinite(dpr) ? Math.min(1.5, Math.max(0.5, dpr)) : 1,
        fps: Number.isFinite(fps) ? Math.min(60, Math.max(10, fps)) : 24,
        idle: quality.idle !== false
      };
    }

    idleMs() {
      return this.lastInputAt ? performance.now() - this.lastInputAt : 0;
    }

    resize() {
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      const coarse = window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
      const quality = this.quality();
      this.dpr = coarse ? Math.min(quality.dpr, 0.85) : quality.dpr;
      this.canvas.width = Math.round(this.width * this.dpr);
      this.canvas.height = Math.round(this.height * this.dpr);
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.buildStars();
      this.buildParticles();
      if (this.reduced) this.drawStatic();
    }

    setReason(name, on) {
      if (!name) return;
      const next = Boolean(on);
      if (next === this.reasons.has(name)) return;
      if (next) this.reasons.add(name);
      else this.reasons.delete(name);
      // A playing video is the subject: clear on the way in, repaint on the way
      // out, so particles never freeze on top of the picture.
      if (name === 'video') {
        if (next) this.clearOverlay();
        else this.paint();
      }
      this.sync();
    }

    clearOverlay() {
      const ctx = this.ctx;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }

    // Modal and video pauses cancel the frame loop outright; a scroll pause only
    // skips drawing, so the field is already warm when the scroll settles.
    hardPaused() {
      return (
        this.reduced ||
        !this.running ||
        this.reasons.has('modal') ||
        this.reasons.has('video')
      );
    }

    sync() {
      if (this.hardPaused()) {
        if (this.raf) cancelAnimationFrame(this.raf);
        this.raf = null;
        return;
      }
      if (!this.raf) {
        this.lastTime = 0;
        this.raf = requestAnimationFrame(this._loop);
      }
    }
    // Exposed so device tooling can assert the rule table instead of guessing.
    pauseState() {
      return {
        reasons: Array.from(this.reasons),
        hardPaused: this.hardPaused(),
        loopRunning: Boolean(this.raf),
        covered: this._covered,
        reduced: this.reduced,
        visible: this.running
      };
    }

    setMode(mode, options) {
      const nextMode = mode || 'none';
      const changed = nextMode !== this.mode;
      this.mode = nextMode;
      this.starsEnabled = Number((options && options.stars) || 0);
      this.buildStars();
      this.buildParticles();
      if (this.reduced) {
        this.drawStatic();
      } else if (changed) {
        this.nextBoltAt = performance.now() + 3800;
      }
    }

    buildStars() {
      const density = clamp((this.width * this.height) / 14500, 40, 210);
      const count = this._covered ? 0 : Math.round(density * this.starsEnabled);
      this.stars = [];
      for (let i = 0; i < count; i += 1) {
        this.stars.push({
          x: Math.random() * this.width,
          y: Math.random() * this.height * 0.78,
          r: rand(0.35, 1.45),
          alpha: rand(0.18, 0.85),
          speed: rand(0.4, 1.9),
          phase: rand(0, TAU),
          glint: Math.random() > 0.9
        });
      }
      // Only a third of the field twinkles per frame; the rest is baked into an
      // offscreen layer and blitted in one call (210 arcs per frame was the
      // single most expensive thing this canvas did).
      this.twinkleStars = this.stars.filter((star, index) => index % 3 === 0);
      this.buildStarLayer();
    }

    buildStarLayer() {
      const width = this.canvas.width;
      const height = this.canvas.height;
      if (!width || !height) return;
      let layer = this.starLayer;
      if (!layer || layer.width !== width || layer.height !== height) {
        layer = document.createElement('canvas');
        layer.width = width;
        layer.height = height;
        this.starLayer = layer;
      }
      const ctx = layer.getContext('2d');
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, width, height);
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.fillStyle = 'rgba(232, 241, 255, 1)';
      for (const star of this.stars) {
        if (this.twinkleStars.indexOf(star) !== -1) continue;
        ctx.globalAlpha = star.alpha;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.r, 0, TAU);
        ctx.fill();
        if (star.glint) {
          ctx.globalAlpha = star.alpha * 0.45;
          ctx.strokeStyle = 'rgba(220, 237, 255, 1)';
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(star.x - star.r * 4, star.y);
          ctx.lineTo(star.x + star.r * 4, star.y);
          ctx.moveTo(star.x, star.y - star.r * 4);
          ctx.lineTo(star.x, star.y + star.r * 4);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    buildParticles() {
      const small = this.width < 620;
      const counts = {
        rain: small ? 70 : 110,
        hail: small ? 54 : 84,
        ash: small ? 62 : 96,
        corona: small ? 46 : 74,
        acid: small ? 58 : 96,
        dust: small ? 72 : 118,
        methane: small ? 56 : 86,
        storm: small ? 62 : 106,
        ice: small ? 62 : 92,
        geyser: small ? 38 : 58,
        diamond: small ? 58 : 90,
        snow: small ? 64 : 96,
        wind: small ? 54 : 86,
        none: 0
      };
      // Phones get fewer particles: the fixed canvas is redrawn on every
      // scroll frame, so a lighter field keeps scrolling smooth.
      const coarse = window.matchMedia
        ? window.matchMedia('(pointer: coarse)').matches
        : false;
      const count = Math.round((counts[this.mode] || 0) * (coarse ? 0.6 : 1));
      this.particles = [];
      for (let i = 0; i < count; i += 1) {
        this.particles.push(this._makeParticle(true));
      }
      this.flash = 0;
      this.boltLife = 0;
    }

    _makeParticle(initial) {
      const w = this.width;
      const h = this.height;
      switch (this.mode) {
        case 'rain':
          return {
            x: rand(-20, w + 20),
            y: initial ? rand(-h * 0.2, h) : rand(-70, -10),
            vx: rand(-1.6, -0.5),
            vy: rand(9, 15),
            len: rand(10, 22),
            alpha: rand(0.16, 0.5),
            width: rand(0.7, 1.5)
          };
        case 'hail':
          return {
            x: rand(-20, w + 20),
            y: initial ? rand(-h * 0.2, h) : rand(-60, -8),
            vx: rand(-1.2, -0.2),
            vy: rand(7, 12),
            r: rand(1.1, 2.8),
            alpha: rand(0.2, 0.6)
          };
        case 'ash':
          return {
            x: rand(-20, w + 20),
            y: initial ? rand(-h * 0.1, h) : rand(-40, -6),
            vx: rand(0.3, 1.4),
            vy: rand(1.1, 2.8),
            r: rand(0.6, 2),
            alpha: rand(0.14, 0.5),
            phase: rand(0, TAU),
            rot: rand(0, TAU),
            spin: rand(-0.02, 0.02)
          };
        case 'corona':
          return {
            x: rand(0, w),
            y: initial ? rand(h * 0.2, h * 1.05) : rand(h * 0.45, h * 1.1),
            vx: rand(-0.5, 0.5),
            vy: rand(-1.6, -0.5),
            r: rand(0.8, 2.6),
            alpha: rand(0.1, 0.5),
            phase: rand(0, TAU),
            speed: rand(0.7, 2.2)
          };
        case 'acid':
          return {
            x: rand(-20, w + 20),
            y: initial ? rand(-h * 0.2, h) : rand(-60, -8),
            vx: rand(-0.45, 0.25),
            vy: rand(3.2, 6.8),
            len: rand(7, 17),
            alpha: rand(0.14, 0.5),
            width: rand(0.5, 1.15)
          };
        case 'methane':
          return {
            x: rand(-20, w + 20),
            y: initial ? rand(0, h) : rand(-30, -5),
            vx: rand(-0.2, 0.2),
            vy: rand(1.1, 2.7),
            len: rand(3, 8),
            alpha: rand(0.14, 0.42),
            width: rand(0.45, 1)
          };
        case 'dust':
          return {
            x: initial ? rand(0, w) : rand(-40, -8),
            y: rand(h * 0.05, h * 0.92),
            vx: rand(1.4, 5.2),
            vy: rand(-0.35, 0.35),
            r: rand(0.4, 1.7),
            alpha: rand(0.08, 0.38),
            phase: rand(0, TAU)
          };
        case 'storm':
          return {
            x: initial ? rand(0, w) : rand(-90, -20),
            y: rand(h * 0.04, h * 0.8),
            vx: rand(8, 16),
            vy: rand(-0.4, 0.4),
            len: rand(20, 78),
            alpha: rand(0.05, 0.24),
            width: rand(0.5, 1.4)
          };
        case 'ice':
          return {
            x: rand(-10, w + 10),
            y: initial ? rand(0, h) : rand(-20, -3),
            vx: rand(-0.28, 0.28),
            vy: rand(0.55, 1.8),
            r: rand(1, 2.8),
            alpha: rand(0.18, 0.66),
            rot: rand(0, TAU),
            spin: rand(-0.012, 0.012)
          };
        case 'geyser':
          return {
            x: rand(w * 0.34, w * 0.66),
            y: initial ? rand(h * 0.38, h * 0.84) : rand(h * 0.74, h * 0.88),
            vy: rand(-2.3, -1.05),
            vx: rand(-0.34, 0.34),
            len: rand(4, 17),
            alpha: rand(0.15, 0.56),
            width: rand(0.5, 1.3)
          };
        case 'diamond':
          return {
            x: initial ? rand(0, w) : rand(-20, w * 0.2),
            y: rand(h * 0.1, h * 0.88),
            vx: rand(0.4, 1.5),
            vy: rand(-0.8, -0.22),
            r: rand(0.7, 2.2),
            alpha: rand(0.18, 0.7),
            phase: rand(0, TAU),
            speed: rand(0.8, 2.4)
          };
        case 'snow':
          return {
            x: rand(-10, w + 10),
            y: initial ? rand(0, h) : rand(-18, -3),
            vx: rand(-0.38, 0.38),
            vy: rand(0.35, 1.3),
            r: rand(0.55, 2),
            alpha: rand(0.14, 0.6),
            phase: rand(0, TAU),
            wobble: rand(0.4, 1.5)
          };
        case 'wind':
          return {
            x: initial ? rand(-w, w) : rand(-w, -20),
            y: rand(h * 0.03, h * 0.84),
            vx: rand(5, 14),
            vy: rand(-0.35, 0.35),
            len: rand(40, 150),
            alpha: rand(0.045, 0.22),
            curve: rand(-8, 8)
          };
        default:
          return null;
      }
    }

    _spawn(particle) {
      const fresh = this._makeParticle(false);
      Object.assign(particle, fresh);
    }

    _updateParticles(dt, now) {
      const w = this.width;
      const h = this.height;
      const step = clamp(dt / 16.67, 0.2, 2.6);

      for (const p of this.particles) {
        switch (this.mode) {
          case 'rain':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.y > h + 26) this._spawn(p);
            break;
          case 'hail':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.y > h + 14) this._spawn(p);
            break;
          case 'ash':
            p.x += p.vx * step;
            p.y += p.vy * step + Math.sin(now * 0.0011 + p.phase) * 0.14;
            p.rot += p.spin * step;
            if (p.y > h + 10) this._spawn(p);
            break;
          case 'corona':
            p.x += (p.vx + Math.sin(now * 0.0008 + p.phase) * 0.22) * step;
            p.y += p.vy * step;
            if (p.y < h * 0.16) this._spawn(p);
            break;
          case 'acid':
          case 'methane':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.y > h + 22) this._spawn(p);
            break;
          case 'dust':
            p.x += p.vx * step;
            p.y += p.vy * step + Math.sin(now * 0.0006 + p.phase) * 0.09;
            if (p.x > w + 26) this._spawn(p);
            break;
          case 'storm':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.x > w + p.len + 40) this._spawn(p);
            break;
          case 'ice':
            p.x += p.vx * step;
            p.y += p.vy * step;
            p.rot += p.spin * step;
            if (p.y > h + 12) this._spawn(p);
            break;
          case 'geyser':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.y < h * 0.23) this._spawn(p);
            break;
          case 'diamond':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.y < -16 || p.x > w + 18) this._spawn(p);
            break;
          case 'snow':
            p.x += (p.vx + Math.sin(now * 0.0009 + p.phase) * 0.16) * step;
            p.y += p.vy * step;
            if (p.y > h + 8) this._spawn(p);
            break;
          case 'wind':
            p.x += p.vx * step;
            p.y += p.vy * step;
            if (p.x > w + p.len + 60) this._spawn(p);
            break;
          default:
            break;
        }
      }
    }

    _drawStars(now) {
      // A planet portrait covers the scene: the star field lives behind it, so
      // painting stars here put them on top of the photo.
      if (this._covered) return;
      // Coming back from a portrait: the field may have been built empty.
      if (!this.stars.length && this.starsEnabled > 0) this.buildStars();
      const ctx = this.ctx;
      // Blit the baked field first (device pixels), then animate only the
      // twinkling subset on top.
      if (this.starLayer) {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.globalAlpha = 1;
        ctx.drawImage(this.starLayer, 0, 0);
        ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      }
      const list = this.twinkleStars || this.stars;
      for (const s of list) {
        const twinkle = this.reduced
          ? 1
          : 0.74 + Math.sin(now * 0.001 * s.speed + s.phase) * 0.26;
        ctx.globalAlpha = s.alpha * twinkle;
        ctx.fillStyle = 'rgba(232, 241, 255, 1)';
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, TAU);
        ctx.fill();
        if (s.glint) {
          ctx.globalAlpha = s.alpha * twinkle * 0.45;
          ctx.strokeStyle = 'rgba(220, 237, 255, 1)';
          ctx.lineWidth = 0.55;
          ctx.beginPath();
          ctx.moveTo(s.x - s.r * 4, s.y);
          ctx.lineTo(s.x + s.r * 4, s.y);
          ctx.moveTo(s.x, s.y - s.r * 4);
          ctx.lineTo(s.x, s.y + s.r * 4);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }

    _drawParticles(now) {
      const ctx = this.ctx;
      ctx.lineCap = 'round';

      for (const p of this.particles) {
        switch (this.mode) {
          case 'rain':
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(198, 230, 255, 1)';
            ctx.lineWidth = p.width;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 1.6, p.y + p.len);
            ctx.stroke();
            break;

          case 'hail':
            ctx.globalAlpha = p.alpha;
            ctx.fillStyle = 'rgba(226, 244, 255, 1)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, TAU);
            ctx.fill();
            break;

          case 'ash':
            ctx.globalAlpha =
              p.alpha * (0.65 + Math.sin(now * 0.0013 + p.phase) * 0.35);
            ctx.fillStyle = 'rgba(255, 196, 120, 1)';
            ctx.beginPath();
            ctx.ellipse(p.x, p.y, p.r, p.r * 0.72, p.rot, 0, TAU);
            ctx.fill();
            break;

          case 'corona': {
            const glow = 0.5 + Math.sin(now * 0.0016 * p.speed + p.phase) * 0.5;
            ctx.globalAlpha = p.alpha * clamp(glow, 0.12, 1);
            ctx.fillStyle = 'rgba(255, 226, 160, 1)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, TAU);
            ctx.fill();
            break;
          }

          case 'acid':
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(255, 226, 184, 1)';
            ctx.lineWidth = p.width;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 2.2, p.y + p.len);
            ctx.stroke();
            break;

          case 'methane':
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(255, 201, 129, 1)';
            ctx.lineWidth = p.width;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x - 0.8, p.y + p.len);
            ctx.stroke();
            break;

          case 'dust':
            ctx.globalAlpha =
              p.alpha * (0.7 + Math.sin(now * 0.001 + p.phase) * 0.3);
            ctx.fillStyle = 'rgba(255, 196, 154, 1)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, TAU);
            ctx.fill();
            break;

          case 'storm':
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(255, 240, 219, 1)';
            ctx.lineWidth = p.width;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.len, p.y + p.vy * 4);
            ctx.stroke();
            break;

          case 'ice': {
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(224, 249, 255, 1)';
            ctx.lineWidth = 0.7;
            const c = Math.cos(p.rot) * p.r * 2.1;
            const s = Math.sin(p.rot) * p.r * 2.1;
            ctx.beginPath();
            ctx.moveTo(p.x - c, p.y - s);
            ctx.lineTo(p.x + c, p.y + s);
            ctx.moveTo(p.x + s, p.y - c);
            ctx.lineTo(p.x - s, p.y + c);
            ctx.stroke();
            break;
          }

          case 'geyser':
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(178, 239, 255, 1)';
            ctx.lineWidth = p.width;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.lineTo(p.x + p.vx * 2, p.y - p.len);
            ctx.stroke();
            break;

          case 'diamond': {
            const twinkle = 0.45 + Math.sin(now * 0.002 * p.speed + p.phase) * 0.55;
            ctx.globalAlpha = p.alpha * clamp(twinkle, 0.08, 1);
            ctx.strokeStyle = 'rgba(184, 247, 255, 1)';
            ctx.lineWidth = 0.75;
            ctx.beginPath();
            ctx.moveTo(p.x - p.r * 2.6, p.y);
            ctx.lineTo(p.x + p.r * 2.6, p.y);
            ctx.moveTo(p.x, p.y - p.r * 2.6);
            ctx.lineTo(p.x, p.y + p.r * 2.6);
            ctx.stroke();
            ctx.fillStyle = 'rgba(231, 253, 255, 1)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 0.65, 0, TAU);
            ctx.fill();
            break;
          }

          case 'snow':
            ctx.globalAlpha =
              p.alpha * (0.72 + Math.sin(now * 0.0012 + p.phase) * 0.28);
            ctx.fillStyle = 'rgba(224, 236, 255, 1)';
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, TAU);
            ctx.fill();
            break;

          case 'wind':
            ctx.globalAlpha = p.alpha;
            ctx.strokeStyle = 'rgba(206, 242, 255, 1)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(p.x, p.y);
            ctx.bezierCurveTo(
              p.x + p.len * 0.34,
              p.y + p.curve,
              p.x + p.len * 0.7,
              p.y - p.curve,
              p.x + p.len,
              p.y + p.curve * 0.2
            );
            ctx.stroke();
            break;

          default:
            break;
        }
      }
      ctx.globalAlpha = 1;
    }

    _maybeLightning(now) {
      if (this.mode !== 'storm') return;
      if (now < this.nextBoltAt) return;
      if (this.flash > 0.08) return;

      this.flash = 1;
      this.boltLife = 1;
      const x = rand(this.width * 0.14, this.width * 0.84);
      const startY = rand(0, this.height * 0.14);
      const endY = rand(this.height * 0.42, this.height * 0.66);
      const segments = 7;
      const points = [{ x, y: startY }];
      for (let i = 1; i <= segments; i += 1) {
        points.push({
          x: x + rand(-30, 30) * (1 - i / (segments + 1)),
          y: startY + ((endY - startY) * i) / segments
        });
      }
      this.bolt = points;
      this.nextBoltAt = now + rand(7200, 16000);
    }

    _drawLightning() {
      const ctx = this.ctx;
      if (this.flash > 0.01) {
        ctx.globalAlpha = clamp(this.flash * 0.18, 0, 0.18);
        ctx.fillStyle = 'rgba(255, 246, 225, 1)';
        ctx.fillRect(0, 0, this.width, this.height);
      }
      if (this.boltLife > 0.02 && this.bolt) {
        ctx.globalAlpha = clamp(this.boltLife, 0, 1) * 0.58;
        ctx.strokeStyle = 'rgba(255, 251, 239, 1)';
        ctx.lineWidth = 1.35;
        ctx.shadowColor = 'rgba(255, 230, 188, 0.8)';
        ctx.shadowBlur = 13;
        ctx.beginPath();
        ctx.moveTo(this.bolt[0].x, this.bolt[0].y);
        for (let i = 1; i < this.bolt.length; i += 1) {
          ctx.lineTo(this.bolt[i].x, this.bolt[i].y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
      ctx.globalAlpha = 1;
    }

    _loop(now) {
      if (this.hardPaused()) {
        this.raf = null;
        return;
      }
      // The canvas is a fixed backdrop: redrawing it on every scroll frame is
      // pure waste, so scrolling pauses the loop and it resumes shortly after.
      if (this.reasons.has('scroll')) {
        this.lastTime = now;
        this.raf = requestAnimationFrame(this._loop);
        return;
      }
      const quality = this.quality();
      const fps = quality.idle && this.idleMs() > 5000 ? Math.min(15, quality.fps) : quality.fps;
      const interval = 1000 / Math.max(1, fps);
      if (this.lastPaint && now - this.lastPaint < interval) {
        this.raf = requestAnimationFrame(this._loop);
        return;
      }
      this.lastPaint = now;

      const dt = this.lastTime ? now - this.lastTime : 16.67;
      this.lastTime = now;

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      this._drawStars(now);
      this._updateParticles(dt, now);
      this._drawParticles(now);
      this._maybeLightning(now);
      if (this.flash > 0.01) this.flash *= 0.9;
      if (this.boltLife > 0) this.boltLife -= 0.07;
      this._drawLightning();

      this.raf = requestAnimationFrame(this._loop);
    }

    // One frame painted from the rule table, not from whatever the caller
    // assumed. A playing video owns the canvas: nothing may be drawn over it,
    // otherwise the particles freeze on top of the film.
    paint() {
      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      if (this.reasons.has('video')) {
        ctx.globalAlpha = 1;
        return;
      }
      this._drawStars(1200);
      this._drawParticles(1200);
      ctx.globalAlpha = 1;
    }

    drawStatic() {
      this.paint();
    }
  }

  window.XenoSky = SkyEngine;
})();
