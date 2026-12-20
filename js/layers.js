/* XenoWeather — visual layer contract (2D scenery / portrait / future 3D).
   The page's backdrop can be provided by more than one "visual layer". A layer
   is a plain object:

     {
       id: '2d' | '3d',
       kind: '2d' | '3d',
       enter(), exit(),           // viewing mode / layer activation
       resize({ width, height }), // viewport changed
       pause(), resume(),         // page hidden / shown, idle throttle
       destroy()                  // optional: release GL context
     }

   Layers must not touch each other; the manager owns the active one. Only the
   default "2d" layer exists today — it wraps the existing sky / portrait /
   ambilight rendering, which needs no hooks. A future 3D planet renderer
   registers itself here and the viewing code only talks to this interface. */

(function () {
  'use strict';

  const layers = new Map();
  let activeId = '2d';
  let active = null;

  function safeCall(layer, method, arg) {
    if (!layer || typeof layer[method] !== 'function') return;
    try {
      layer[method](arg);
    } catch (error) {
      if (window.console && console.warn) {
        console.warn('XenoLayers:', method, error);
      }
    }
  }

  function register(id, layer) {
    if (!id || !layer) return null;
    const entry = Object.assign({ id }, layer);
    layers.set(id, entry);
    if (id === activeId) active = entry;
    return entry;
  }

  function list() {
    return Array.from(layers.values()).map((layer) => ({
      id: layer.id,
      kind: layer.kind || layer.id
    }));
  }

  function getActive() {
    return active;
  }

  function setActive(id) {
    if (!layers.has(id)) return false;
    if (id === activeId) return true;
    safeCall(active, 'exit');
    activeId = id;
    active = layers.get(id);
    safeCall(active, 'enter');
    return true;
  }

  function enter() {
    safeCall(active, 'enter');
  }

  function exit() {
    safeCall(active, 'exit');
  }

  function resize(size) {
    safeCall(active, 'resize', size);
  }

  function pause() {
    safeCall(active, 'pause');
  }

  function resume() {
    safeCall(active, 'resume');
  }

  // The existing 2D backdrop (sky shader + sky canvas + portrait + ambilight)
  // needs no hooks; registering it makes the boundary complete.
  register('2d', {
    kind: '2d',
    enter() {},
    exit() {},
    resize() {},
    pause() {},
    resume() {}
  });
  active = layers.get('2d');

  window.XenoLayers = {
    register,
    list,
    getActive,
    get activeId() {
      return activeId;
    },
    setActive,
    enter,
    exit,
    resize,
    pause,
    resume
  };
})();
