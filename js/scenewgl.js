/* XenoWeather — GPU scene backdrop.

 * The default scene is a stack of CSS gradients: a sky, a sun, and eleven
 * blurred, screen-blended cloud blobs. On a phone every station change forces
 * the compositor to throw that stack away and re-rasterise it, and the eleven
 * `filter: blur(38px)` layers are the most expensive thing on the page.
 *
 * This module draws the sky, the sun and the clouds in one fragment shader.
 * The orb, the plume, the terrain, the bands and the vignette stay CSS: they
 * are cheap, and reproducing them exactly in GLSL would risk the look for no
 * measurable win.
 *
 * If WebGL is unavailable the module simply never installs itself; the CSS
 * scene remains the fallback and app.js only adds `body.scene-gpu` when
 * `create()` returned a renderer.
 */
(function () {
  'use strict';

  const VERTEX = [
    'attribute vec2 aPos;',
    'void main() {',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  // Cloud data is unrolled instead of indexed from a uniform array: some
  // WebGL1 drivers refuse non-constant indexing of uniform arrays in a
  // fragment shader, and this costs nothing at runtime.
  const CLOUD_UNIFORMS = Array.from(
    { length: 11 },
    (unused, index) =>
      `uniform vec4 uCloud${index};\nuniform float uCloudOpacity${index};`
  ).join('\n');
  const CLOUD_BODY = Array.from(
    { length: 11 },
    (unused, index) =>
      [
        '  {',
        `    float alpha = cloudBlob(p, uCloud${index}, ${index}.0, uTime) * uCloudOpacity${index};`,
        '    vec3 tint = mix(uCloudHi, uCloudLo, smoothstep(0.05, 0.9, p.y));',
        '    vec3 cloud = tint * alpha * 0.55;',
        '    // .cloud uses mix-blend-mode: screen.',
        '    col = 1.0 - (1.0 - col) * (1.0 - cloud);',
        '  }'
      ].join('\n')
  ).join('\n');

  const FRAGMENT = [
    'precision mediump float;',
    'uniform vec2 uRes;',
    'uniform float uTime;',
    'uniform vec3 uSkyTop;',
    'uniform vec3 uSkyMid;',
    'uniform vec3 uSkyLow;',
    'uniform vec3 uSkyHorizon;',
    'uniform vec3 uGlow;',
    'uniform float uGlowAlpha;',
    'uniform vec2 uSunPos;',
    'uniform float uSunRadius;',
    'uniform vec3 uSunCore;',
    'uniform vec3 uSunGlow;',
    'uniform float uSunOpacity;',
    'uniform vec3 uCloudHi;',
    'uniform vec3 uCloudLo;',
    'uniform int uBodyKind;',
    'uniform vec3 uBodyAccent;',
    CLOUD_UNIFORMS,
    '',
    'float cloudBlob(vec2 p, vec4 rect, float index, float time) {',
    '  float phase = index * 1.7;',
    '  vec2 drift = vec2(sin(time * 0.055 + phase), sin(time * 0.041 + phase) * 0.4) * 0.012;',
    '  vec2 centre = rect.xy + drift;',
    '  float scale = 1.0 + sin(time * 0.04 + phase) * 0.025;',
    '  vec2 radius = max(rect.zw * scale, vec2(0.0001));',
    '  vec2 d = (p - centre) / radius;',
    '  return exp(-dot(d, d) * 2.15);',
    '}',
    '',
    'float bodyHash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);',
    '}',
    'float bodyNoise(vec2 p) {',
    '  vec2 i = floor(p);',
    '  vec2 f = fract(p);',
    '  f = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(bodyHash(i), bodyHash(i + vec2(1.0, 0.0)), f.x), mix(bodyHash(i + vec2(0.0, 1.0)), bodyHash(i + vec2(1.0, 1.0)), f.x), f.y);',
    '}',
    'float bodyFbm(vec2 p) {',
    '  float value = 0.0;',
    '  float amplitude = 0.5;',
    '  for (int i = 0; i < 4; i++) {',
    '    value += amplitude * bodyNoise(p);',
    '    p *= 2.03;',
    '    amplitude *= 0.5;',
    '  }',
    '  return value;',
    '}',
    '',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / uRes;',
    '  // CSS coordinates: y grows downwards, the sky is darkest at the top.',
    '  vec2 p = vec2(uv.x, 1.0 - uv.y);',
    '  // The CSS gradient stops interpolate linearly, not with smoothstep.',
    '  vec3 col;',
    '  if (p.y < 0.43) {',
    '    col = mix(uSkyTop, uSkyMid, clamp(p.y / 0.43, 0.0, 1.0));',
    '  } else if (p.y < 0.69) {',
    '    col = mix(uSkyMid, uSkyLow, clamp((p.y - 0.43) / 0.26, 0.0, 1.0));',
    '  } else {',
    '    col = mix(uSkyLow, uSkyHorizon, clamp((p.y - 0.69) / 0.31, 0.0, 1.0));',
    '  }',
    '  // .sky::after: 0.14 at the top, clear by 24%, clear until 54%, 0.34 at the bottom.',
    '  float shade = 0.0;',
    '  if (p.y < 0.24) shade = 0.14 * (1.0 - p.y / 0.24);',
    '  else if (p.y > 0.54) shade = 0.34 * ((p.y - 0.54) / 0.46);',
    '  col *= (1.0 - shade);',
    '',
    '  // The sun glow from the first sky radial gradient (90% x 55% ellipse).',
    '  vec2 glowDelta = (p - uSunPos) / vec2(0.90, 0.55);',
    '  float glow = clamp(1.0 - length(glowDelta) / 0.64, 0.0, 1.0);',
    '  // The glow is the sky background gradient: composite, do not add twice.',
    '  col = mix(col, uGlow, uGlowAlpha * glow);',
    '',
    '  // The sun itself, measured in pixels so it stays circular.',
    '  vec2 pixel = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);',
    '  vec2 sunPixel = uSunPos * uRes;',
    '  float sunDistance = length(pixel - sunPixel) / max(uSunRadius, 1.0);',
    '  // CSS radial-gradient stops: core 0-4.5%, glow 14%, transparent 64%.',
    '  float toGlow = clamp((sunDistance - 0.045) / (0.14 - 0.045), 0.0, 1.0);',
    '  float sunAlpha = 1.0 - clamp((sunDistance - 0.14) / (0.64 - 0.14), 0.0, 1.0);',
    '  vec3 sun = mix(uSunCore, uSunGlow, toGlow) * sunAlpha * uSunOpacity;',
    '  // .sun uses mix-blend-mode: screen.',
    '  col = 1.0 - (1.0 - col) * (1.0 - sun);',
    '',
    '  // Eleven soft screen-blended cloud blobs.',
    CLOUD_BODY,
    '',
    '  // --- body types: star / pulsar / black hole / nebula / comet ---',
    '  if (uBodyKind > 0) {',
    '    vec2 bodyPixel = pixel - uSunPos * uRes;',
    '    float bodyR = max(uSunRadius, min(uRes.x, uRes.y) * 0.16);',
    '    vec2 q = bodyPixel / bodyR;',
    '    float d = length(q);',
    '    float bodyAngle = atan(q.y, q.x);',
    '    float t = uTime;',
    '    if (uBodyKind == 1) {',
    '      float disc = smoothstep(1.03, 0.965, d);',
    '      float limb = pow(clamp(1.0 - d * 0.9, 0.0, 1.0), 0.5);',
    '      vec3 photosphere = mix(vec3(1.0, 0.48, 0.14), vec3(1.0, 0.97, 0.84), limb);',
    '      float gran = bodyFbm(q * 5.0 + vec2(t * 0.02, 0.0));',
    '      col = mix(col, photosphere * (0.95 + 0.25 * gran) * 1.15, disc);',
    '      col += uBodyAccent * exp(-pow((d - 1.02) * 10.0, 2.0)) * 0.5;',
    '      float rays = 0.5 + 0.5 * sin(bodyAngle * 22.0 + t * 0.2);',
    '      col += uBodyAccent * pow(max(0.0, 1.0 - d * 0.45), 4.0) * 0.18 * rays * step(1.0, d);',
    '    } else if (uBodyKind == 2) {',
    '      float disc = smoothstep(1.05, 0.975, d);',
    '      float limb = pow(clamp(1.0 - d * 0.85, 0.0, 1.0), 0.45);',
    '      vec3 photosphere = mix(vec3(0.5, 0.04, 0.01), vec3(1.0, 0.55, 0.28), limb);',
    '      float gran = bodyFbm(q * 3.2 + vec2(0.0, t * 0.015));',
    '      col = mix(col, photosphere * (0.85 + 0.3 * gran) * 1.05, disc);',
    '      col += vec3(1.0, 0.42, 0.12) * exp(-pow((d - 1.03) * 6.0, 2.0)) * 0.35;',
    '    } else if (uBodyKind == 3) {',
    '      float core = exp(-d * d * 6.0);',
    '      float spike = exp(-abs(q.x) * 90.0) * exp(-abs(q.y) * 1.6) + exp(-abs(q.y) * 90.0) * exp(-abs(q.x) * 1.6);',
    '      col += vec3(0.85, 0.93, 1.0) * core * 2.0;',
    '      col += vec3(0.55, 0.75, 1.0) * spike * 0.32;',
    '    } else if (uBodyKind == 4) {',
    '      float core = exp(-d * d * 14.0);',
    '      float jet = exp(-abs(q.x) * 26.0) * smoothstep(0.15, 2.6, abs(q.y)) * (0.55 + 0.45 * sin(t * 3.2));',
    '      col += vec3(0.78, 0.9, 1.0) * core * 2.4;',
    '      col += vec3(0.42, 0.68, 1.0) * jet * 0.95;',
    '      float pulse = exp(-pow((d - fract(t * 0.35) * 3.2) * 5.0, 2.0));',
    '      col += vec3(0.5, 0.72, 1.0) * pulse * 0.32;',
    '    } else if (uBodyKind == 5) {',
    '      vec2 disk = vec2(q.x, q.y / 0.24);',
    '      float ring = exp(-pow((length(disk) - 2.4) * 2.0, 2.0));',
    '      float swirl = 0.55 + 0.45 * sin(bodyAngle * 3.0 + length(disk) * 5.0 - t * 0.9);',
    '      vec3 diskCol = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.92, 0.7), swirl);',
    '      col += diskCol * ring * (0.35 + 0.85 * swirl);',
    '      col += vec3(1.0, 0.76, 0.4) * exp(-pow((d - 1.03) * 8.0, 2.0)) * 0.85;',
    '      col *= smoothstep(0.97, 1.04, d);',
    '    } else if (uBodyKind == 6) {',
    '      float core = exp(-d * d * 40.0);',
    '      float jet = exp(-abs(q.x) * 14.0) * smoothstep(0.3, 4.0, abs(q.y));',
    '      float ring = exp(-pow((length(vec2(q.x, q.y / 0.3)) - 1.7) * 3.0, 2.0));',
    '      col += vec3(0.95, 0.88, 1.0) * core * 2.6;',
    '      col += vec3(0.6, 0.45, 1.0) * jet * 0.7;',
    '      col += vec3(0.85, 0.55, 1.0) * ring * 0.55;',
    '    } else if (uBodyKind == 7) {',
    '      float cloud = bodyFbm(p * 3.4 + vec2(t * 0.012, -t * 0.008));',
    '      float mask = smoothstep(0.42, 0.95, cloud) * (0.35 + 0.65 * (1.0 - p.y));',
    '      col += mix(uBodyAccent * 0.8, vec3(0.42, 0.16, 0.62), cloud) * mask * 0.75;',
    '    } else if (uBodyKind == 8) {',
    '      vec2 dir = normalize(vec2(0.82, 0.57));',
    '      float along = dot(q, dir);',
    '      float side = abs(dot(q, vec2(-dir.y, dir.x)));',
    '      float tail = exp(-side * side * 34.0) * smoothstep(0.1, 3.2, along) * exp(-along * 0.42);',
    '      float core = exp(-d * d * 22.0);',
    '      col += vec3(0.72, 0.92, 1.0) * core * 1.9;',
    '      col += vec3(0.5, 0.85, 1.0) * tail * 0.8;',
    '    }',
    '  }',
    '',
    '  col = clamp(col, 0.0, 1.0);',
    '  gl_FragColor = vec4(col, 1.0);',
    '}'
  ].join('\n');

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('scene shader: ' + log);
    }
    return shader;
  }

  function isSupported() {
    if (isSupported.cached !== undefined) return isSupported.cached;
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl', { alpha: false, antialias: false }) ||
        canvas.getContext('experimental-webgl');
      isSupported.cached = Boolean(gl && gl.getExtension);
      if (gl) {
        // Do not leave a probe context alive: Android WebViews have a small
        // per-page context budget and the wash canvas needs one too.
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (error) {
      isSupported.cached = false;
    }
    return isSupported.cached;
  }

  function parseColor(value, fallback) {
    const text = String(value || '').trim();
    if (!text) return fallback;
    if (text.charAt(0) === '#') {
      let hex = text.slice(1);
      if (hex.length === 3) {
        hex = hex
          .split('')
          .map((part) => part + part)
          .join('');
      }
      if (hex.length === 6 || hex.length === 8) {
        const number = parseInt(hex.slice(0, 6), 16);
        const alpha = hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1;
        if (!Number.isNaN(number)) {
          return [
            ((number >> 16) & 255) / 255,
            ((number >> 8) & 255) / 255,
            (number & 255) / 255,
            alpha
          ];
        }
      }
      return fallback;
    }
    const match = /^rgba?\(([^)]+)\)$/i.exec(text);
    if (match) {
      const parts = match[1].split(/[\s,/]+/).filter(Boolean);
      if (parts.length >= 3) {
        const channel = (part) => {
          const number = parseFloat(part);
          if (!Number.isFinite(number)) return 0;
          return part.indexOf('%') >= 0 ? number / 100 : number / 255;
        };
        return [
          channel(parts[0]),
          channel(parts[1]),
          channel(parts[2]),
          parts.length >= 4 ? Math.max(0, Math.min(1, parseFloat(parts[3]))) : 1
        ];
      }
    }
    return fallback;
  }

  function cssLength(value, viewport, fallback, percentBase) {
    const text = String(value || '').trim();
    const match = /^(-?[\d.]+)(vmax|vmin|vh|vw|px|%)$/.exec(text);
    if (!match) return fallback;
    const number = parseFloat(match[1]);
    if (!Number.isFinite(number)) return fallback;
    const unit = match[2];
    const vw = viewport.width;
    const vh = viewport.height;
    if (unit === 'px') return number;
    if (unit === '%') {
      return (number / 100) * (percentBase === 'height' ? vh : vw);
    }
    if (unit === 'vw') return (number / 100) * vw;
    if (unit === 'vh') return (number / 100) * vh;
    if (unit === 'vmin') return (number / 100) * Math.min(vw, vh);
    return (number / 100) * Math.max(vw, vh);
  }

  function create(canvas) {
    if (!canvas || !isSupported()) return null;
    const gl =
      canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      }) || canvas.getContext('experimental-webgl');
    if (!gl) return null;

    let program = null;
    let buffer = null;
    let lost = false;
    let paused = false;
    let covered = false;
    let raf = 0;
    let lastTime = 0;
    let lastRender = 0;
    let time = 0;
    const reduced =
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const uniforms = {};
    const cloudRects = new Float32Array(11 * 4);
    const cloudOpacity = new Float32Array(11);
    const cloudGeometry = [];
    let theme = null;
    // 1.0.9 moved the sun with a 0.6 s CSS transition on top/left/width/opacity.
    // The GPU scene replaces that element, so the same glide is reproduced by
    // interpolating the uniforms instead of letting the sun jump.
    let sunTween = null;
    const SUN_TWEEN_MS = 600;

    const state = {
      skyTop: [0.05, 0.04, 0.04],
      skyMid: [0.12, 0.06, 0.04],
      skyLow: [0.24, 0.12, 0.06],
      skyHorizon: [0.36, 0.2, 0.09],
      glow: [1, 0.8, 0.4],
      glowAlpha: 0.4,
      sunPos: [0.77, 0.17],
      sunRadius: 60,
      sunCore: [1, 0.9, 0.7],
      sunGlow: [1, 0.7, 0.3],
      sunOpacity: 0.45,
      cloudHi: [0.9, 0.9, 0.9],
      cloudLo: [0.3, 0.3, 0.35]
    };

    function build() {
      const vs = compile(gl, gl.VERTEX_SHADER, VERTEX);
      const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT);
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const log = gl.getProgramInfoLog(program);
        gl.deleteProgram(program);
        program = null;
        throw new Error('scene link: ' + log);
      }
      gl.deleteShader(vs);
      gl.deleteShader(fs);
      gl.useProgram(program);

      buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 3, -1, -1, 3]),
        gl.STATIC_DRAW
      );
      const location = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);

      [
        'uRes',
        'uTime',
        'uSkyTop',
        'uSkyMid',
        'uSkyLow',
        'uSkyHorizon',
        'uGlow',
        'uGlowAlpha',
        'uSunPos',
        'uSunRadius',
        'uSunCore',
        'uSunGlow',
        'uSunOpacity',
        'uBodyKind',
        'uBodyAccent',
        'uCloudHi',
        'uCloudLo',
        ...Array.from({ length: 11 }, (unused, index) => `uCloud${index}`),
        ...Array.from({ length: 11 }, (unused, index) => `uCloudOpacity${index}`)
      ].forEach((name) => {
        uniforms[name] =
          gl.getUniformLocation(program, name) ||
          gl.getUniformLocation(program, name + '[0]');
      });

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 1);
    }

    function measureClouds() {
      // Geometry is captured once, while the CSS scene is still laid out.
      // Afterwards the CSS layer is hidden and its measured boxes are zero; the
      // stored fractions stay valid because every cloud uses vw/vh units.
      if (cloudGeometry.length) return;
      const field = document.querySelector('.cloudfield');
      const clouds = Array.from(document.querySelectorAll('.cloud'));
      if (!field || !clouds.length) return;
      const vw = Math.max(1, window.innerWidth);
      const vh = Math.max(1, window.innerHeight);
      const fieldX = field.offsetLeft || 0;
      const fieldY = field.offsetTop || 0;
      clouds.forEach((element, index) => {
        if (index >= 11) return;
        const width = element.offsetWidth || 0;
        const height = element.offsetHeight || 0;
        if (!width || !height) return;
        const cx = (fieldX + element.offsetLeft + width / 2) / vw;
        const cy = (fieldY + element.offsetTop + height / 2) / vh;
        const rx = width / 2 / vw;
        const ry = height / 2 / vh;
        cloudGeometry.push({ index, cx, cy, rx, ry });
        const offset = index * 4;
        cloudRects[offset] = cx;
        cloudRects[offset + 1] = cy;
        cloudRects[offset + 2] = rx;
        cloudRects[offset + 3] = ry;
      });
    }

    function readTheme(animate) {
      const root = getComputedStyle(document.documentElement);
      const read = (name) => root.getPropertyValue(name).trim();
      const viewport = {
        width: Math.max(1, window.innerWidth),
        height: Math.max(1, window.innerHeight)
      };
      const bodyAccent = parseColor(read('--accent'), [1, 0.8, 0.5, 1]);
      const skyTop = parseColor(read('--sky-top'), state.skyTop);
      const skyMid = parseColor(read('--sky-mid'), state.skyMid);
      const skyLow = parseColor(read('--sky-low'), state.skyLow);
      const skyHorizon = parseColor(read('--sky-horizon'), state.skyHorizon);
      const glow = parseColor(read('--glow'), [1, 0.8, 0.4, 0.4]);
      const sunCore = parseColor(read('--sun-core'), state.sunCore);
      const sunGlow = parseColor(read('--sun-glow'), [
        state.sunGlow[0],
        state.sunGlow[1],
        state.sunGlow[2],
        1
      ]);
      const cloudHi = parseColor(read('--cloud-hi'), [
        state.cloudHi[0],
        state.cloudHi[1],
        state.cloudHi[2],
        1
      ]);
      const cloudLo = parseColor(read('--cloud-lo'), [
        state.cloudLo[0],
        state.cloudLo[1],
        state.cloudLo[2],
        1
      ]);
      // Read the target value, not the computed one: .sun has a 0.6 s opacity
      // transition, so getComputedStyle() would hand back the previous theme's
      // value for the whole first second after a station change.
      let sunOpacity = parseFloat(read('--sun-opacity'));
      if (!Number.isFinite(sunOpacity)) sunOpacity = state.sunOpacity;
      if (document.body.classList.contains('is-night')) sunOpacity *= 0.55;
      const sunX = cssLength(
        read('--sun-x'),
        viewport,
        state.sunPos[0] * viewport.width,
        'width'
      );
      const sunY = cssLength(
        read('--sun-y'),
        viewport,
        state.sunPos[1] * viewport.height,
        'height'
      );
      const sunSize = cssLength(
        read('--sun-size'),
        viewport,
        state.sunRadius * 2
      );
      state.bodyAccent = bodyAccent.slice(0, 3);
      state.skyTop = skyTop.slice(0, 3);
      state.skyMid = skyMid.slice(0, 3);
      state.skyLow = skyLow.slice(0, 3);
      state.skyHorizon = skyHorizon.slice(0, 3);
      state.glow = glow.slice(0, 3);
      state.glowAlpha = glow[3];
      state.sunCore = [
        sunCore[0] * sunCore[3],
        sunCore[1] * sunCore[3],
        sunCore[2] * sunCore[3]
      ];
      // The CSS colours carry their own alpha; the shader adds them directly,
      // so fold that alpha into the RGB instead of losing it.
      state.sunGlow = [
        sunGlow[0] * sunGlow[3],
        sunGlow[1] * sunGlow[3],
        sunGlow[2] * sunGlow[3]
      ];
      const nextOpacity = Math.max(0, Math.min(1, sunOpacity));
      const nextPos = [sunX / viewport.width, sunY / viewport.height];
      // A CSS `radial-gradient(circle, ...)` defaults to farthest-corner, not
      // half the width. Using half made every sun too small and too dim.
      const nextRadius = Math.max(1, sunSize * 0.70710678);
      // `animate` is only set by setTheme(): resizes and context restores jump.
      if (animate && theme) {
        sunTween = {
          fromPos: state.sunPos.slice(),
          fromRadius: state.sunRadius,
          fromOpacity: state.sunOpacity,
          toPos: nextPos,
          toRadius: nextRadius,
          toOpacity: nextOpacity,
          startedAt: performance.now()
        };
        start();
      } else {
        sunTween = null;
        state.sunPos = nextPos;
        state.sunRadius = nextRadius;
        state.sunOpacity = nextOpacity;
      }
      state.cloudHi = [
        cloudHi[0] * cloudHi[3],
        cloudHi[1] * cloudHi[3],
        cloudHi[2] * cloudHi[3]
      ];
      state.cloudLo = [
        cloudLo[0] * cloudLo[3],
        cloudLo[1] * cloudLo[3],
        cloudLo[2] * cloudLo[3]
      ];

      // Cloud opacity is per-element (weather and night rules change it); the
      // geometry itself is static and was measured before the CSS layer hid.
      const clouds = Array.from(document.querySelectorAll('.cloud'));
      clouds.forEach((element, index) => {
        if (index >= 11) return;
        const opacity = parseFloat(getComputedStyle(element).opacity);
        cloudOpacity[index] = Number.isFinite(opacity)
          ? Math.max(0, Math.min(1, opacity))
          : 0;
      });
      theme = { updatedAt: Date.now() };
    }

    function render() {
      if (lost || !program) return;
      const width = canvas.width;
      const height = canvas.height;
      if (!width || !height) return;
      gl.viewport(0, 0, width, height);
      gl.useProgram(program);
      gl.uniform2f(uniforms.uRes, width, height);
      gl.uniform1f(uniforms.uTime, time);
      gl.uniform3fv(uniforms.uSkyTop, state.skyTop);
      gl.uniform3fv(uniforms.uSkyMid, state.skyMid);
      gl.uniform3fv(uniforms.uSkyLow, state.skyLow);
      gl.uniform3fv(uniforms.uSkyHorizon, state.skyHorizon);
      gl.uniform3fv(uniforms.uGlow, state.glow);
      gl.uniform1f(uniforms.uGlowAlpha, state.glowAlpha);
      gl.uniform2f(uniforms.uSunPos, state.sunPos[0], state.sunPos[1]);
      // uSunRadius is measured in CSS pixels; the fragment shader works in
      // backing-store pixels.
      gl.uniform1f(
        uniforms.uSunRadius,
        state.sunRadius * (canvas.width / Math.max(1, window.innerWidth))
      );
      gl.uniform3fv(uniforms.uSunCore, state.sunCore);
      gl.uniform3fv(uniforms.uSunGlow, state.sunGlow);
      gl.uniform1f(uniforms.uSunOpacity, state.sunOpacity);
      gl.uniform1i(uniforms.uBodyKind, state.bodyKind);
      gl.uniform3fv(uniforms.uBodyAccent, state.bodyAccent);
      gl.uniform3fv(uniforms.uCloudHi, state.cloudHi);
      gl.uniform3fv(uniforms.uCloudLo, state.cloudLo);
      for (let index = 0; index < 11; index += 1) {
        const offset = index * 4;
        gl.uniform4f(
          uniforms[`uCloud${index}`],
          cloudRects[offset],
          cloudRects[offset + 1],
          cloudRects[offset + 2],
          cloudRects[offset + 3]
        );
        gl.uniform1f(uniforms[`uCloudOpacity${index}`], cloudOpacity[index]);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function shouldRun() {
      return (
        !lost &&
        !paused &&
        !covered &&
        !reduced &&
        !document.hidden &&
        !document.querySelector('dialog[open]')
      );
    }

    // Smoothstep, the closest cheap match to the CSS `ease` curve the 1.0.9
    // sun transition used.
    function easeSun(u) {
      return u * u * (3 - 2 * u);
    }

    function stepSunTween(now) {
      if (!sunTween) return;
      const raw = Math.min(1, (now - sunTween.startedAt) / SUN_TWEEN_MS);
      const k = easeSun(raw);
      state.sunPos = [
        sunTween.fromPos[0] + (sunTween.toPos[0] - sunTween.fromPos[0]) * k,
        sunTween.fromPos[1] + (sunTween.toPos[1] - sunTween.fromPos[1]) * k
      ];
      state.sunRadius =
        sunTween.fromRadius + (sunTween.toRadius - sunTween.fromRadius) * k;
      state.sunOpacity =
        sunTween.fromOpacity + (sunTween.toOpacity - sunTween.fromOpacity) * k;
      if (raw >= 1) sunTween = null;
    }

    // Used when the scene stops: land on the target instead of freezing mid-move.
    function finishSunTween() {
      if (!sunTween) return;
      state.sunPos = sunTween.toPos.slice();
      state.sunRadius = sunTween.toRadius;
      state.sunOpacity = sunTween.toOpacity;
      sunTween = null;
    }

    function tick(now) {
      raf = 0;
      if (!shouldRun()) return;
      if (!lastTime) lastTime = now;
      const delta = Math.min(100, now - lastTime);
      lastTime = now;
      time += delta / 1000;
      // A sun move needs every frame it can get; the cloud drift is fine at 30.
      if (sunTween) {
        stepSunTween(now);
        lastRender = now;
        render();
      } else if (now - lastRender >= 32) {
        lastRender = now;
        render();
      }
      raf = window.requestAnimationFrame(tick);
    }

    function start() {
      if (raf || reduced || lost) return;
      if (!shouldRun()) return;
      lastTime = 0;
      lastRender = 0;
      raf = window.requestAnimationFrame(tick);
    }

    function stop() {
      if (raf) window.cancelAnimationFrame(raf);
      raf = 0;
      lastTime = 0;
    }

    function resize() {
      const width = Math.max(1, window.innerWidth);
      const height = Math.max(1, window.innerHeight);
      const coarse =
        window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      // A soft sky/cloud field does not need a 3x backing store. Capping the
      // phone at 0.85x keeps the fragment count around 300k instead of 1M.
      const ratio = coarse
        ? Math.min(window.devicePixelRatio || 1, 0.85)
        : Math.min(window.devicePixelRatio || 1, 1.5);
      const nextWidth = Math.max(1, Math.round(width * ratio));
      const nextHeight = Math.max(1, Math.round(height * ratio));
      if (canvas.width !== nextWidth || canvas.height !== nextHeight) {
        canvas.width = nextWidth;
        canvas.height = nextHeight;
      }
      measureClouds();
      readTheme();
      render();
      if (reduced) return;
      start();
    }

    function onLost(event) {
      event.preventDefault();
      lost = true;
      stop();
      program = null;
      buffer = null;
      // The CSS scene is the fallback: bring it back immediately instead of
      // leaving a blank canvas where the sky used to be.
      document.body.classList.remove('scene-gpu');
    }

    function onRestored() {
      lost = false;
      try {
        build();
        measureClouds();
        readTheme();
        render();
        document.body.classList.add('scene-gpu');
        start();
      } catch (error) {
        lost = true;
      }
    }

    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) stop();
      else start();
    });
    let resizeTimer = 0;
    window.addEventListener('resize', () => {
      window.clearTimeout(resizeTimer);
      resizeTimer = window.setTimeout(resize, 140);
    });

    try {
      build();
    } catch (error) {
      return null;
    }

    measureClouds();
    resize();

    return {
      ok: true,
      get available() {
        return !lost;
      },
      setTheme() {
        // Station changes glide the sun (1.0.9 behaviour); resizes jump. A scene
        // that is hidden (covered by a portrait, or a dialog is open) snaps, so a
        // tween can never be left half-finished while the loop is stopped.
        readTheme(!covered && !paused);
        render();
      },
      setPaused(on) {
        paused = Boolean(on);
        if (paused) {
          finishSunTween();
          stop();
        } else {
          start();
        }
      },
      setCovered(on) {
        covered = Boolean(on);
        if (covered) {
          finishSunTween();
          stop();
        } else {
          start();
        }
      },
      setBodyType(type) {
        const kinds = {
          star: 1,
          redgiant: 2,
          whitedwarf: 3,
          neutronstar: 4,
          pulsar: 4,
          blackhole: 5,
          quasar: 6,
          nebula: 7,
          comet: 8
        };
        const next = kinds[type] || 0;
        if (next === state.bodyKind) return;
        state.bodyKind = next;
        render();
      },
      resize,
      inspect() {
        return {
          theme,
          clouds: cloudGeometry.length,
          canvas: canvas.width + 'x' + canvas.height,
          running: Boolean(raf),
          paused,
          covered,
          // Diagnostics: the sun glide is otherwise invisible to tooling.
          sun: {
            pos: [Number(state.sunPos[0].toFixed(4)), Number(state.sunPos[1].toFixed(4))],
            radius: Math.round(state.sunRadius),
            opacity: Number(state.sunOpacity.toFixed(3)),
            tweening: Boolean(sunTween)
          }
        };
      },
      dispose() {
        stop();
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        const extension = gl.getExtension('WEBGL_lose_context');
        if (extension) extension.loseContext();
      }
    };
  }

  window.XenoSceneGL = {
    isSupported,
    create
  };
})();
