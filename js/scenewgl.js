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
    'uniform int uBodyVariant;',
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
    '    vec2 bodyCenter = uSunPos * uRes;',
    '    float bodyR = max(uSunRadius, min(uRes.x, uRes.y) * 0.16);',
    '    // Galaxies and clusters get their own framing: the sun sits near the top',
    '    // edge, so centring a large disc on it clips the shape on phones.',
    '    if (uBodyKind >= 9 || uBodyKind == 8) {',
    '      bodyCenter = vec2(uRes.x * 0.5, uRes.y * (uBodyKind == 8 ? 0.46 : 0.42));',
    '      bodyR = min(uRes.x, uRes.y) * (uBodyKind == 8 ? 0.3 : 0.46);',
    '    }',
    '    vec2 bodyPixel = pixel - bodyCenter;',
    '    vec2 q = bodyPixel / bodyR;',
    '    float d = length(q);',
    '    float bodyAngle = atan(q.y, q.x);',
    '    float t = uTime;',
    '    if (uBodyKind == 1) {',
    '      float disc = smoothstep(1.03, 0.965, d);',
    '      float limb = pow(clamp(1.0 - d * 0.9, 0.0, 1.0), 0.5);',
    '      vec3 photosphere = mix(vec3(1.0, 0.48, 0.14), vec3(1.0, 0.97, 0.84), limb);',
    '      float gran = bodyFbm(q * 5.0 + vec2(t * 0.06, t * 0.02));',
    '      col = mix(col, photosphere * (0.93 + 0.32 * gran) * 1.15, disc);',
    '      col += uBodyAccent * exp(-pow((d - 1.02) * 10.0, 2.0)) * 0.5;',
    '      float rays = 0.5 + 0.5 * sin(bodyAngle * 22.0 + t * 0.2);',
    '      col += uBodyAccent * pow(max(0.0, 1.0 - d * 0.45), 4.0) * 0.18 * rays * step(1.0, d);',
    '    } else if (uBodyKind == 2) {',
    '      float disc = smoothstep(1.05, 0.975, d);',
    '      float limb = pow(clamp(1.0 - d * 0.85, 0.0, 1.0), 0.45);',
    '      vec3 photosphere = mix(vec3(0.5, 0.04, 0.01), vec3(1.0, 0.55, 0.28), limb);',
    '      float gran = bodyFbm(q * 3.2 + vec2(t * 0.03, t * 0.03));',
    '      float pulse = 1.0 + 0.07 * sin(t * 0.35);',
    '      col = mix(col, photosphere * (0.85 + 0.3 * gran) * 1.05 * pulse, disc);',
    '      col += vec3(1.0, 0.42, 0.12) * exp(-pow((d - 1.03) * 6.0, 2.0)) * 0.35;',
    '    } else if (uBodyKind == 3) {',
    '      float core = exp(-d * d * 6.0);',
    '      float spike = exp(-abs(q.x) * 90.0) * exp(-abs(q.y) * 1.6) + exp(-abs(q.y) * 90.0) * exp(-abs(q.x) * 1.6);',
    '      col += vec3(0.85, 0.93, 1.0) * core * 2.0;',
    '      float twinkle = 0.7 + 0.3 * sin(t * 1.3);',
    '      col += vec3(0.55, 0.75, 1.0) * spike * 0.32 * twinkle;',
    '    } else if (uBodyKind == 4) {',
    '      float core = exp(-d * d * 14.0);',
    '      float beamAngle = t * 1.1;',
    '      vec2 beamDir = vec2(cos(beamAngle), sin(beamAngle));',
    '      float along = dot(q, beamDir);',
    '      float across = abs(dot(q, vec2(-beamDir.y, beamDir.x)));',
    '      float beam = exp(-across * across * 90.0) * smoothstep(0.05, 2.4, abs(along)) * exp(-abs(along) * 0.55);',
    '      float jet = exp(-abs(q.x) * 26.0) * smoothstep(0.15, 2.6, abs(q.y));',
    '      col += vec3(0.78, 0.9, 1.0) * core * (2.2 + 0.4 * sin(t * 2.4));',
    '      col += vec3(0.55, 0.78, 1.0) * beam * (uBodyVariant == 1 ? 1.5 : 0.25);',
    '      col += vec3(0.42, 0.68, 1.0) * jet * 0.45;',
    '      float pulse = exp(-pow((d - fract(t * 0.35) * 3.2) * 5.0, 2.0));',
    '      col += vec3(0.5, 0.72, 1.0) * pulse * 0.32;',
    '    } else if (uBodyKind == 5) {',
    '      vec2 disk = vec2(q.x, q.y / 0.24);',
    '      float ring = exp(-pow((length(disk) - 2.4) * 2.0, 2.0));',
    '      float swirl = 0.55 + 0.45 * sin(bodyAngle * 3.0 + length(disk) * 5.0 - t * 1.6);',
    '      float arcs = exp(-pow((length(disk) - 1.75) * 9.0, 2.0)) * (0.5 + 0.5 * sin(bodyAngle * 5.0 - t * 2.2));',
    '      col += vec3(1.0, 0.78, 0.5) * arcs * 0.35;',
    '      vec3 diskCol = mix(vec3(1.0, 0.36, 0.06), vec3(1.0, 0.92, 0.7), swirl);',
    '      col += diskCol * ring * (0.35 + 0.85 * swirl);',
    '      col += vec3(1.0, 0.76, 0.4) * exp(-pow((d - 1.03) * 8.0, 2.0)) * 0.85;',
    '      col *= smoothstep(0.97, 1.04, d);',
    '    } else if (uBodyKind == 6) {',
    '      float core = exp(-d * d * 40.0);',
    '      float jet = exp(-abs(q.x) * 14.0) * smoothstep(0.3, 4.0, abs(q.y)) * (0.8 + 0.2 * sin(t * 0.9));',
    '      float ring = exp(-pow((length(vec2(q.x, q.y / 0.3)) - 1.7) * 3.0, 2.0));',
    '      col += vec3(0.95, 0.88, 1.0) * core * 2.6;',
    '      col += vec3(0.6, 0.45, 1.0) * jet * 0.7;',
    '      col += vec3(0.85, 0.55, 1.0) * ring * 0.55;',
    '    } else if (uBodyKind == 7) {',
    '      float cloud = bodyFbm(p * 3.4 + vec2(t * 0.012, -t * 0.008));',
    '      // The mask used to sit above the fbm range on some GPUs, zeroing the nebula.',
    '      float mask = clamp((cloud - 0.26) * 1.9, 0.0, 1.0) * (0.45 + 0.55 * (1.0 - p.y));',
    '      vec3 gasA = uBodyAccent * 0.9;',
    '      vec3 gasB = vec3(0.52, 0.2, 0.72);',
    '      float gain = 1.05;',
    '      if (uBodyVariant == 1) {',
    '        gain = 0.42;',
    '        gasA = uBodyAccent * 0.22;',
    '        gasB = vec3(0.04, 0.03, 0.06);',
    '      } else if (uBodyVariant == 2) {',
    '        gain = 1.55;',
    '        gasA = vec3(1.0, 0.38, 0.46);',
    '        gasB = vec3(0.92, 0.2, 0.55);',
    '      } else if (uBodyVariant == 3) {',
    '        gain = 1.1;',
    '        gasA = vec3(0.45, 0.66, 1.0);',
    '        gasB = vec3(0.24, 0.4, 0.92);',
    '      } else if (uBodyVariant == 4) {',
    '        gain = 1.35;',
    '        gasA = vec3(0.36, 1.0, 0.82);',
    '        gasB = vec3(0.18, 0.78, 0.9);',
    '      }',
    '      col += mix(gasA, gasB, cloud) * mask * gain;',
    '      col += gasA * (0.10 + 0.16 * (1.0 - p.y)) * gain;',
    '    } else if (uBodyKind == 8) {',
    '      vec2 dir = normalize(vec2(0.82, 0.57));',
    '      float along = dot(q, dir);',
    '      float side = abs(dot(q, vec2(-dir.y, dir.x)));',
    '      float flow = 0.75 + 0.25 * sin(along * 6.0 - t * 2.6);',
    '      float tail = exp(-side * side * 34.0) * smoothstep(0.1, 3.2, along) * exp(-along * 0.42) * flow;',
    '      float core = exp(-d * d * 22.0);',
    '      col += vec3(0.72, 0.92, 1.0) * core * 2.8;',
    '      col += vec3(0.5, 0.85, 1.0) * tail * 1.15;',
    '    } else if (uBodyKind == 9) {',
    '      float r = max(length(q), 0.0001);',
    '      float ang = atan(q.y, q.x);',
    '      float wave = ang * 2.0 + log(r) * 5.2 - t * 0.22;',
    '      float spiral = pow(0.5 + 0.5 * sin(wave), 2.8);',
    '      float disc = smoothstep(1.05, 0.18, r);',
    '      float bulge = exp(-r * r * 9.0);',
    '      vec3 armCol = mix(vec3(0.42, 0.5, 0.95), vec3(1.0, 0.88, 0.62), spiral);',
    '      col += armCol * disc * (0.10 + 0.90 * spiral) * 0.42;',
    '      col += vec3(1.0, 0.94, 0.78) * bulge * 0.72;',
    '      col += uBodyAccent * exp(-r * 2.2) * 0.14;',
    '    } else if (uBodyKind == 10) {',
    '      // Squashed along one axis and tilted, so an elliptical reads as an',
    '      // ellipse instead of a circular glow.',
    '      float twist = t * 0.05;',
    '      float ct = cos(twist);',
    '      float st = sin(twist);',
    '      vec2 e0 = vec2(q.x * 0.8776 + q.y * 0.4794, -q.x * 0.4794 + q.y * 0.8776);',
    '      vec2 e = vec2(e0.x * ct - e0.y * st, e0.x * st + e0.y * ct);',
    '      float r = length(vec2(e.x, e.y / 0.56));',
    '      float glow = exp(-r * 1.7);',
    '      float core = exp(-r * r * 4.5);',
    '      col += vec3(1.0, 0.92, 0.76) * glow * 0.55;',
    '      col += vec3(1.0, 0.86, 0.6) * core * 0.95;',
    '      col += uBodyAccent * exp(-r * 3.0) * 0.12;',
    '    } else if (uBodyKind == 11) {',
    '      // Irregular: clumpy, no symmetry, a couple of bright knots.',
    '      float blob = bodyFbm(q * 2.6 + vec2(t * 0.01, -t * 0.006));',
    '      float mask = smoothstep(0.26, 0.76, blob) * smoothstep(1.25, 0.12, length(q));',
    '      col += mix(vec3(0.45, 0.62, 1.0), vec3(1.0, 0.88, 0.66), blob) * mask * 1.15;',
    '      vec2 knotA = q - vec2(-0.34, 0.2);',
    '      vec2 knotB = q - vec2(0.42, -0.28);',
    '      col += vec3(0.95, 0.97, 1.0) * exp(-dot(knotA, knotA) * 11.0) * 0.7;',
    '      col += vec3(1.0, 0.86, 0.62) * exp(-dot(knotB, knotB) * 16.0) * 0.55;',
    '    } else if (uBodyKind == 13) {',
    '      // Interacting: a bright primary, a smaller companion and a faint bridge.',
    '      vec2 b = q - vec2(0.86, 0.42);',
    '      float primary = exp(-dot(q, q) * 5.0);',
    '      float inner = exp(-dot(q, q) * 26.0);',
    '      float companion = exp(-dot(b, b) * 13.0) * 1.15;',
    '      float line = q.y - 0.26 - q.x * 0.44;',
    '      float bridge = exp(-line * line * 60.0) * exp(-length(q) * 1.8) * 0.6;',
    '      col += vec3(1.0, 0.9, 0.72) * (primary * 0.5 + inner * 0.9);',
    '      col += vec3(0.78, 0.87, 1.0) * companion;',
    '      col += uBodyAccent * bridge * 0.55;',
    '    } else if (uBodyKind == 12) {',
    '      // Cluster: a few dozen point galaxies, jittered so it never looks',
    '      // like a regular grid.',
    '      // Cluster: member galaxies drift around the centre and twinkle.',
    '      float spin = t * 0.03;',
    '      float cs = cos(spin);',
    '      float sn = sin(spin);',
    '      vec2 qs = vec2(q.x * cs - q.y * sn, q.x * sn + q.y * cs);',
    '      float spread = uBodyVariant == 1 ? 4.6 : 6.0;',
    '      vec2 grid = qs * spread;',
    '      vec2 cell = floor(grid);',
    '      float h = bodyHash(cell);',
    '      float h2 = bodyHash(cell + vec2(31.7, 17.3));',
    '      vec2 jitter = vec2(h, h2) * 0.5;',
    '      float point = smoothstep(0.55, 0.0, length(fract(grid) - 0.5 - jitter * 0.5 + 0.25));',
    '      point *= 0.7 + 0.3 * sin(t * 1.6 + h * 6.283);',
    '      float halo = smoothstep(1.35, 0.08, length(q));',
    '      vec3 tint = mix(vec3(0.85, 0.9, 1.0), vec3(1.0, 0.86, 0.62), h);',
    '      col += tint * point * halo * step(0.14, h) * 7.5;',
    '      // Intracluster gas: a soft glow that pulses.',
    '      // Superclusters glow warmer and wider than a single cluster.',
    '      vec3 gasCol = uBodyVariant == 1 ? vec3(0.95, 0.72, 0.55) : vec3(0.55, 0.62, 1.0);',
    '      float gasR = uBodyVariant == 1 ? 0.85 : 1.0;',
    '      col += gasCol * exp(-length(q) * gasR) * (0.3 + 0.08 * sin(t * 0.8));',
    '    } else if (uBodyKind == 14) {',
    '      // Remnant: variant 0 is a supernova shell, 1 a planetary nebula.',
    '      float r = length(q);',
    '      float breathe = 0.05 * sin(t * 0.5);',
    '      float expand = 0.04 * fract(t * 0.03);',
    '      float shellR = (uBodyVariant == 1 ? 0.5 : 0.74) + breathe + expand;',
    '      float thick = (uBodyVariant == 1 ? 11.0 : 6.5);',
    '      float shell = exp(-pow((r - shellR) * thick, 2.0));',
    '      float fil = 0.55 + 0.45 * bodyFbm(q * 4.0 + vec2(t * 0.03, -t * 0.02));',
    '      float inner = smoothstep(shellR * 0.85, 0.0, r) * (uBodyVariant == 1 ? 0.7 : 0.32);',
    '      col += vec3(0.42, 0.78, 1.0) * shell * fil * 1.5;',
    '      col += vec3(0.85, 0.95, 1.0) * inner * 0.6;',
    '      col += vec3(1.0, 0.78, 0.5) * exp(-r * r * 34.0) * 1.1;',
    '      if (uBodyVariant == 1) {',
    '        float ring2 = exp(-pow((r - 0.3) * 16.0, 2.0));',
    '        col += vec3(0.6, 1.0, 0.85) * ring2 * 0.6 * (0.7 + 0.3 * sin(t * 1.4));',
    '      }',
    '    } else if (uBodyKind == 15) {',
    '      // Transient: 0 supernova, 1 gamma-ray burst, 2 fast radio burst.',
    '      float flick = 0.6 + 0.4 * sin(t * 3.0) * sin(t * 0.7);',
    '      col += vec3(0.85, 0.9, 1.0) * exp(-d * 3.5) * 0.18 * (0.5 + 0.5 * sin(t * 1.1));',
    '      col += vec3(1.0, 0.96, 0.9) * exp(-d * d * 60.0) * 2.4 * flick;',
    '      if (uBodyVariant == 1) {',
    '        float jet = exp(-abs(q.x) * 60.0) * smoothstep(0.1, 2.6, abs(q.y));',
    '        col += vec3(0.85, 0.9, 1.0) * jet * 1.3;',
    '        col += vec3(0.6, 0.7, 1.0) * exp(-d * 2.2) * 0.3;',
    '      } else if (uBodyVariant == 2) {',
    '        float rr = fract(t * 0.4) * 1.6;',
    '        float ring = exp(-pow((d - rr) * 12.0, 2.0)) * max(0.0, 1.0 - rr / 1.6);',
    '        col += vec3(0.7, 0.85, 1.0) * ring * 1.5;',
    '      } else {',
    '        float ray = exp(-abs(q.y) * 42.0) * exp(-abs(q.x) * 1.2) + exp(-abs(q.x) * 42.0) * exp(-abs(q.y) * 1.2);',
    '        col += vec3(0.8, 0.85, 1.0) * ray * 0.8;',
    '        col += uBodyAccent * exp(-d * 1.6) * 0.5;',
    '      }',
    '    } else if (uBodyKind == 16) {',
    '      // Large-scale structure: filaments that drift slowly.',
    '      float zoom = uBodyVariant == 0 ? 3.6 : 2.2;',
    '      float w = bodyFbm(q * zoom + vec2(t * 0.02, -t * 0.012));',
    '      float fil = smoothstep(0.3, 0.66, w);',
    '      float mask = smoothstep(1.45, 0.05, length(q));',
    '      if (uBodyVariant == 1) {',
    '        fil = 0.4 + 0.6 * fil;',
    '        mask = mask * (0.7 + 0.3 * exp(-length(q) * 1.2));',
    '      }',
    '      col += mix(vec3(0.3, 0.45, 1.0), vec3(1.0, 0.72, 0.45), w) * fil * mask * 2.2;',
    '      vec2 nodeGrid = q * 5.0 + vec2(t * 0.02, 0.0);',
    '      float nh = bodyHash(floor(nodeGrid));',
    '      float node = smoothstep(0.4, 0.0, length(fract(nodeGrid) - 0.5)) * step(0.6, nh);',
    '      node *= 0.4 + 0.6 * sin(t * 0.9 + nh * 6.283);',
    '      col += vec3(0.9, 0.85, 1.0) * node * 1.1;',
    '      col += vec3(0.45, 0.55, 1.0) * exp(-length(q) * 1.2) * 0.2;',
    '    } else if (uBodyKind == 17) {',
    '      // Brown dwarf: 0 class L, 1 class T, 2 class Y.',
    '      float disc = smoothstep(1.03, 0.96, d);',
    '      float limb = pow(clamp(1.0 - d * 0.9, 0.0, 1.0), 0.6);',
    '      vec3 warm = uBodyVariant == 0 ? vec3(1.0, 0.55, 0.3) : (uBodyVariant == 1 ? vec3(0.86, 0.28, 0.22) : vec3(0.58, 0.2, 0.44));',
    '      vec3 deep = uBodyVariant == 0 ? vec3(0.5, 0.15, 0.06) : (uBodyVariant == 1 ? vec3(0.3, 0.06, 0.06) : vec3(0.18, 0.05, 0.15));',
    '      vec3 surf = mix(deep, warm, limb);',
    '      float bands = 0.78 + 0.22 * sin(q.y * (9.0 + float(uBodyVariant) * 2.0) + t * 0.12);',
    '      col = mix(col, surf * bands, disc * 0.95);',
    '      vec2 spot = q - vec2(cos(t * 0.25) * 0.35, 0.22);',
    '      col -= warm * 0.35 * exp(-dot(spot, spot) * 26.0) * disc;',
    '      col += warm * exp(-pow((d - 1.02) * 12.0, 2.0)) * (0.35 + 0.1 * sin(t * 0.6));',
    '    } else if (uBodyKind == 18) {',
    '      // Multiple star: 0 binary, 1 triple, 2 quadruple, slowly orbiting.',
    '      float orbit = t * 0.35;',
    '      vec2 p1 = vec2(cos(orbit) * 0.42, sin(orbit) * 0.18);',
    '      vec2 p2 = vec2(cos(orbit + 3.14159) * 0.42, sin(orbit + 3.14159) * 0.18);',
    '      vec2 d1 = q - p1;',
    '      vec2 d2 = q - p2;',
    '      col += vec3(1.0, 0.93, 0.78) * exp(-dot(d1, d1) * 34.0) * 2.4;',
    '      col += vec3(0.8, 0.88, 1.0) * exp(-dot(d2, d2) * 52.0) * 1.8;',
    '      if (uBodyVariant >= 1) {',
    '        vec2 d3 = q - vec2(0.0, 0.56);',
    '        col += vec3(1.0, 0.8, 0.6) * exp(-dot(d3, d3) * 70.0) * 1.5;',
    '      }',
    '      if (uBodyVariant >= 2) {',
    '        vec2 d4 = q - vec2(0.0, -0.56);',
    '        col += vec3(0.85, 0.9, 1.0) * exp(-dot(d4, d4) * 80.0) * 1.2;',
    '      }',
    '      float trail = exp(-pow((length(q) - 0.44) * 22.0, 2.0));',
    '      col += vec3(0.7, 0.8, 1.0) * trail * 0.18 * (0.6 + 0.4 * sin(orbit * 2.0));',
    '      col += uBodyAccent * (exp(-dot(d1, d1) * 2.4) + exp(-dot(d2, d2) * 2.4)) * 0.24;',
    '    } else if (uBodyKind == 19) {',
    '      // Variable star: each class pulses at its own pace.',
    '      // 0 cepheid: smooth sine, 1 RR Lyrae: fast sine, 2 Mira: slow sawtooth,',
    '      ',
    '      // 3 eclipsing: flat with a sharp dip, 4 flare: flat with spikes.',
    '      float phase = t;',
    '      float pulse = 0.5 + 0.5 * sin(phase);',
    '      if (uBodyVariant == 1) {',
    '        pulse = 0.5 + 0.5 * sin(phase * 3.4);',
    '      } else if (uBodyVariant == 2) {',
    '        pulse = fract(phase * 0.16);',
    '      } else if (uBodyVariant == 3) {',
    '        pulse = 1.0 - 0.75 * pow(max(0.0, sin(phase * 1.2)), 24.0);',
    '      } else if (uBodyVariant == 4) {',
    '        pulse = 0.25 + 0.75 * pow(max(0.0, sin(phase * 2.2)), 10.0);',
    '      }',
    '      float swell = 1.0 + 0.09 * (pulse - 0.5);',
    '      float disc = smoothstep(swell, 0.9, d);',
    '      float limb = pow(clamp(1.0 - d * 0.85, 0.0, 1.0), 0.5);',
    '      vec3 surf = mix(vec3(0.9, 0.45, 0.2), vec3(1.0, 0.92, 0.8), limb);',
    '      col += surf * disc * (0.2 + 0.55 * pulse);',
    '      col += uBodyAccent * exp(-pow((d - 1.05) * 7.0, 2.0)) * 0.3 * pulse;',
    '      // Light echoes rippling outwards on every pulse.',
    '      float rippleR = 1.05 + 0.5 * fract(phase * 0.35);',
    '      float ripple = exp(-pow((d - rippleR) * 12.0, 2.0)) * (1.0 - fract(phase * 0.35));',
    '      col += uBodyAccent * ripple * 0.35;',
    '      if (uBodyVariant == 4) {',
    '        float flare = pow(max(0.0, sin(t * 2.2)), 8.0);',
    '        col += vec3(1.0, 0.95, 0.85) * exp(-d * d * 8.0) * flare * 1.2;',
    '      }',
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
        'uBodyVariant',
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
      if (uniforms.uBodyVariant) {
        gl.uniform1i(uniforms.uBodyVariant, state.bodyVariant || 0);
      }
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

    function portraitCovers() {
      return document.body.classList.contains('has-portrait');
    }

    function shouldRun() {
      return (
        !lost &&
        !paused &&
        !covered &&
        !portraitCovers() &&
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
      } else if (now - lastRender >= frameInterval()) {
        lastRender = now;
        render();
      }
      raf = window.requestAnimationFrame(tick);
    }

    function frameInterval() {
      const quality = qualityFor();
      const idleFor = lastInputAt ? performance.now() - lastInputAt : 0;
      const fps = quality.idle && idleFor > 5000 ? Math.min(15, quality.fps) : quality.fps;
      return 1000 / Math.max(1, fps);
    }

    // Settings changes apply live: the next resize/tick reads them again.
    document.addEventListener('xeno:quality-changed', () => {
      resize();
      render();
    });

    if (window.MutationObserver) {
      new MutationObserver(() => {
        if (portraitCovers()) stop();
        else start();
      }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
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

    // Quality settings come from the preferences dialog; defaults match the
    // 'medium' preset (1.0x backing store, 24 fps) so a 2K screen is not
    // rendered at 1.5x for no visible gain.
    let lastInputAt = 0;
    function qualityFor() {
      let quality = { dpr: 1, fps: 24, idle: true };
      try {
        const stored = window.XenoStore && window.XenoStore.getSettings().quality;
        if (stored && typeof stored === 'object') {
          quality = Object.assign(quality, stored);
        }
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

    function markInput() { lastInputAt = performance.now(); }
    ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart'].forEach((type) => {
      window.addEventListener(type, markInput, { passive: true });
    });

    function resize() {
      const width = Math.max(1, window.innerWidth);
      const height = Math.max(1, window.innerHeight);
      const coarse =
        window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      // The user chooses the backing-store multiplier: the sky is a soft
      // gradient, so 1.0 on a 2K screen looks identical to 1.5 and costs 56%
      // less fragment work.
      const ratio = coarse
        ? Math.min(qualityFor().dpr, 0.85)
        : qualityFor().dpr;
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
      setBodyType(type, variant) {
        const kinds = {
          star: 1,
          redgiant: 2,
          whitedwarf: 3,
          neutronstar: 4,
          pulsar: 4,
          blackhole: 5,
          quasar: 6,
          nebula: 7,
          comet: 8,
          galaxy: 9,
          remnant: 14,
          transient: 15,
          structure: 16,
          browndwarf: 17,
          multistar: 18,
          variable: 19
        };
        let next = kinds[type] || 0;
        const prevVariant = state.bodyVariant || 0;
        const shape = String(variant || '').toLowerCase();
        // The variant index lets one shader branch render several looks
        // (L/T/Y brown dwarfs, 2/3/4-star systems, and so on).
        if (type === 'browndwarf') {
          state.bodyVariant = /^y$/i.test(shape) ? 2 : /^t$/i.test(shape) ? 1 : 0;
        } else if (type === 'multistar') {
          state.bodyVariant = /quad|四/.test(shape) ? 2 : /tri|三/.test(shape) ? 1 : 0;
        } else if (type === 'transient') {
          state.bodyVariant = /grb|伽马/.test(shape) ? 1 : /frb|射电/.test(shape) ? 2 : 0;
        } else if (type === 'remnant') {
          state.bodyVariant = /planet|行星/.test(shape) ? 1 : 0;
        } else if (type === 'structure') {
          state.bodyVariant = /halo|晕/.test(shape) ? 1 : /ism|介质/.test(shape) ? 0 : 2;
        } else if (type === 'nebula') {
          state.bodyVariant = /^dark|暗/.test(shape) ? 1
            : /^hii|电离/.test(shape) ? 2
            : /reflect|反射/.test(shape) ? 3
            : /planet|行星/.test(shape) ? 4
            : 0;
        } else if (type === 'pulsar') {
          state.bodyVariant = 1;
        } else if (type === 'variable') {
          state.bodyVariant = /rr/.test(shape) ? 1 : /mira|米拉/.test(shape) ? 2 : /eclips|食/.test(shape) ? 3 : /flare|耀/.test(shape) ? 4 : 0;
        } else {
          state.bodyVariant = 0;
        }

        if (type === 'cluster') {
          state.bodyVariant = /super/.test(shape) ? 1 : 0;
        }
        if (type === 'galaxy') {
          if (/ellip|椭圆/.test(shape)) next = 10;
          else if (/interact|交互/.test(shape)) next = 13;
          else if (/irreg|不规则/.test(shape)) next = 11;
          else next = 9;
        }
        if (next === state.bodyKind) {
          // Same shader branch, different variant (nebula class, L/T/Y, 2/3/4
          // stars): the uniform changed, so the frame has to be redrawn.
          if ((state.bodyVariant || 0) !== prevVariant) render();
          return;
        }
        state.bodyKind = next;
        render();
      },
      resize,
      // Diagnostics: draw one frame and read it back, so tooling can tell
      // whether the shader actually painted something (screenshots lie on
      // some WebViews). Returns the average colour of the centre square.
      sample() {
        if (!program || lost) return null;
        try {
          render();
          const w = gl.drawingBufferWidth;
          const h = gl.drawingBufferHeight;
          const px = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
          let r = 0;
          let g = 0;
          let b = 0;
          let n = 0;
          const x0 = Math.floor(w * 0.25);
          const x1 = Math.floor(w * 0.75);
          const y0 = Math.floor(h * 0.25);
          const y1 = Math.floor(h * 0.75);
          for (let y = y0; y < y1; y += 4) {
            for (let x = x0; x < x1; x += 4) {
              const i = (y * w + x) * 4;
              r += px[i];
              g += px[i + 1];
              b += px[i + 2];
              n += 1;
            }
          }
          if (!n) return null;
          return {
            r: Math.round(r / n),
            g: Math.round(g / n),
            b: Math.round(b / n),
            kind: state.bodyKind,
            variant: state.bodyVariant || 0
          };
        } catch (error) {
          return { error: String((error && error.message) || error) };
        }
      },
      inspect() {
        return {
          bodyKind: state.bodyKind,
          hasVariantUniform: Boolean(uniforms.uBodyVariant),
          hasKindUniform: Boolean(uniforms.uBodyKind),
          bodyVariant: state.bodyVariant || 0,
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
