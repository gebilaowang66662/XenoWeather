/* XenoWeather — GPU ambilight renderer.
 *
 * The DOM stack paints one full-screen <img> per brightness step and blurs each
 * of them with a CSS filter. That is beautiful on a desktop GPU and hopeless on
 * a phone: 6-16 composited layers, rebuilt on every slider move.
 *
 * This module replaces the whole stack with a single WebGL canvas. One texture,
 * one draw call, continuous falloff computed per fragment, and it only redraws
 * when something actually changed (new portrait, new layout, new settings).
 *
 * WebGL2 is not available on either target (Electron/ANGLE and the Android
 * WebView both report WebGL1 only), so everything here is GLSL ES 1.00.
 */
(function () {
  'use strict';

  const VERTEX = [
    'attribute vec2 aPos;',
    'varying vec2 vUv;',
    'void main() {',
    '  vUv = aPos * 0.5 + 0.5;',
    '  gl_Position = vec4(aPos, 0.0, 1.0);',
    '}'
  ].join('\n');

  const FRAGMENT = [
    'precision mediump float;',
    'varying vec2 vUv;',
    'uniform sampler2D uTex;',
    'uniform vec2 uRes;',
    'uniform float uNoise;',
    'uniform float uOpacity;',
    'uniform float uBright;',
    'uniform float uSat;',
    '',
    'float hash(vec2 p) {',
    '  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);',
    '}',
    '',
    'void main() {',
    '  // The layered glow is composed on a 2D canvas (same maths as the plugin',
    '  // projectors) and this pass just shows it with brightness / saturation /',
    '  // debanding on top. The composed canvas is transparent outside the halo,',
    '  // so its alpha has to be honoured: forcing it to 1 painted those areas',
    '  // solid black (the "big black bars").',
    '  vec4 tex = texture2D(uTex, vec2(vUv.x, 1.0 - vUv.y));',
    '  vec3 col = tex.rgb;',
    '  float lum = dot(col, vec3(0.299, 0.587, 0.114));',
    '  col = mix(vec3(lum), col, uSat) * uBright;',
    '  float n = (hash(gl_FragCoord.xy) - 0.5) * uNoise;',
    '  // Noise is a debanding dither on the COLOUR, never on alpha: perturbing',
    '  // alpha made an opaque field speckle and let the page show through.',
    '  col *= (1.0 + n);',
    '  float a = clamp(tex.a * uOpacity, 0.0, 1.0);',
    '  gl_FragColor = vec4(col * a, a);',
    '}'
  ].join('\n');

  function compile(gl, type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader);
      gl.deleteShader(shader);
      throw new Error('shader: ' + log);
    }
    return shader;
  }

  function isSupported() {
    if (isSupported.cached !== undefined) return isSupported.cached;
    try {
      const canvas = document.createElement('canvas');
      const gl =
        canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true }) ||
        canvas.getContext('experimental-webgl');
      isSupported.cached = Boolean(gl && gl.getExtension);
      if (gl) {
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
      }
    } catch (error) {
      isSupported.cached = false;
    }
    return isSupported.cached;
  }

  function createRenderer(canvas) {
    if (!canvas || !isSupported()) return null;
    const gl =
      canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        preserveDrawingBuffer: false,
        powerPreference: 'high-performance'
      }) || canvas.getContext('experimental-webgl');
    if (!gl) return null;

    let program = null;
    let buffer = null;
    let texture = null;
    let lost = false;
    let source = '';
    let image = null;
    let videoEl = null;
    let ready = false;

    const state = {
      noise: 0,
      opacity: 1,
      bright: 1,
      sat: 1
    };
    const uniforms = {};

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
        throw new Error('link: ' + log);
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
      const loc = gl.getAttribLocation(program, 'aPos');
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

      ['uTex', 'uRes', 'uNoise', 'uOpacity', 'uBright', 'uSat'].forEach((name) => {
        uniforms[name] = gl.getUniformLocation(program, name);
      });

      gl.disable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.clearColor(0, 0, 0, 0);

      texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      ready = false;
    }

    function upload(imageElement) {
      if (!texture || !gl.isTexture(texture)) {
        texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      }
      gl.bindTexture(gl.TEXTURE_2D, texture);
      try {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          imageElement
        );
        ready = true;
      } catch (error) {
        ready = false;
        if (window.console) console.warn('washgl upload failed', error && error.name, error && error.message);
      }
    }

    function render() {
      if (lost || !program) return;
      const width = canvas.width;
      const height = canvas.height;
      if (!width || !height) return;
      gl.viewport(0, 0, width, height);
      gl.clear(gl.COLOR_BUFFER_BIT);
      // Live video: re-upload the current frame so the glow follows the picture
      // (throttled by the caller, not per rAF).
      if (videoEl) {
        if (videoEl.readyState < 2) return;
        try {
          gl.bindTexture(gl.TEXTURE_2D, texture);
          gl.texImage2D(
            gl.TEXTURE_2D,
            0,
            gl.RGBA,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            videoEl
          );
          ready = true;
        } catch (error) {
          ready = false;
          return;
        }
      }
      if (!ready || !texture) return;
      gl.useProgram(program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.uniform1i(uniforms.uTex, 0);
      gl.uniform2f(uniforms.uRes, width, height);
      gl.uniform1f(uniforms.uNoise, state.noise);
      gl.uniform1f(uniforms.uOpacity, state.opacity);
      gl.uniform1f(uniforms.uBright, state.bright);
      gl.uniform1f(uniforms.uSat, state.sat);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    function onLost(event) {
      event.preventDefault();
      lost = true;
      program = null;
      texture = null;
      buffer = null;
    }

    function onRestored() {
      lost = false;
      try {
        build();
        if (image) upload(image);
        render();
      } catch (error) {
        lost = true;
      }
    }

    canvas.addEventListener('webglcontextlost', onLost, false);
    canvas.addEventListener('webglcontextrestored', onRestored, false);

    try {
      build();
    } catch (error) {
      return null;
    }

    const api = {
      ok: true,
      get available() {
        return !lost;
      },
      resize(cssWidth, cssHeight, scale) {
        // The glow is smooth, but the debanding noise is per-fragment: on a 3x
        // phone screen a 1x backing store turns it into visible blocks. Render
        // at up to 2x (or 1x while a slider is being dragged).
        const ratio = Math.max(1, Math.min(3, Number(scale) || 1));
        const width = Math.max(1, Math.round(cssWidth * ratio));
        const height = Math.max(1, Math.round(cssHeight * ratio));
        if (canvas.width === width && canvas.height === height) return;
        canvas.width = width;
        canvas.height = height;
        render();
      },
      // Live video texture: the caller drives render() at a low rate, so the
      // upload happens a dozen times a second instead of once per frame.
      useVideo(element) {
        videoEl = element || null;
        if (videoEl) {
          source = '';
          ready = false;
        }
        render();
      },
      // Blank the old glow immediately. The wash underneath keeps the page
      // covered with the accent colour while the next field is built.
      clear() {
        if (lost || !gl) return;
        // Drop the source as well as the framebuffer: otherwise the next
        // setSettings()/resize() render would re-upload the previous station's
        // field from the still-referenced canvas.
        videoEl = null;
        image = null;
        source = '';
        ready = false;
        gl.viewport(0, 0, canvas.width, canvas.height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      setSource(url) {
        if (!url || url === source) return;
        source = url;
        ready = false;
        const img = new Image();
        img.onload = () => {
          if (lost || source !== url) return;
          image = img;
          upload(img);
          render();
        };
        img.onerror = () => {
          ready = false;
          if (window.console) console.warn('washgl image failed', url);
        };
        img.src = url;
      },
      setTint() {
        // The composed glow canvas already carries the accent fill.
      },
      setStage() {
        // Screen-space pass: the composed canvas already has the geometry.
      },
      setCrop() {
        // Crop is applied while composing the layered canvas.
      },
      setSettings(settings) {
        state.noise = (Math.max(0, Number(settings.noise)) / 100) * 0.35;
        // The composed canvas already covers the whole screen with the blurred
        // picture; fading it out by spread would let the default scene show.
        state.opacity = 1;
        state.bright = Math.max(0, Number(settings.brightness) / 100);
        state.sat = Math.max(0, Number(settings.saturation) / 100);
        render();
      },      render,
      inspect() {
        return {
          ready,
          lost,
          source: String(source).slice(0, 40),
          imageW: image ? image.naturalWidth : 0,
          canvas: canvas.width + 'x' + canvas.height
        };
      },
      dispose() {
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
        const ext = gl.getExtension('WEBGL_lose_context');
        if (ext) ext.loseContext();
      }
    };
    return api;
  }

  window.XenoWashGL = {
    isSupported,
    createRenderer
  };
})();
