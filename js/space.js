/* XenoWeather — M3 space preview.

   A modal 3D overview of the solar system. All fifteen built-in bodies use the
   station GLBs (moons orbit their parent), custom stations sit in a separate
   field outside the solar system, and the right-hand panel groups every body
   by type. Clicking a body closes the preview and enters viewing mode for that
   station. */

(function () {
  'use strict';

  const FOV = 40;
  const SIDE_QUERY = '(max-width: 760px)';
  const CUSTOM_FIELD_X = -20.4;
  const CUSTOM_FIELD_Z = 0;
  const CUSTOM_COLUMNS = 3;
  const CUSTOM_SPACING = 1.25;
  const CUSTOM_FIELD_PAD = 0.9;
  const MAX_PIXEL_RATIO = 2;

  // span = half of the model's largest bounding-box dimension. Orbits are a
  // deliberately compressed overview scale, not true proportions.
  const BODY_VISUALS = {
    sun: { span: 1.35, orbit: 0, phase: 0, speed: 0, spin: 0.04 },
    mercury: { span: 0.17, orbit: 2.2, phase: 0.5, speed: 0.032, spin: 0.12 },
    venus: { span: 0.25, orbit: 2.95, phase: 2.2, speed: 0.026, spin: 0.09 },
    earth: { span: 0.28, orbit: 3.75, phase: 4.4, speed: 0.021, spin: 0.14 },
    moon: { span: 0.09, parent: 'earth', orbit: 0.62, phase: 1.1, speed: 0.12, spin: 0.08 },
    mars: { span: 0.21, orbit: 4.65, phase: 5.3, speed: 0.017, spin: 0.13 },
    jupiter: { span: 0.78, orbit: 6.4, phase: 1.5, speed: 0.01, spin: 0.1 },
    io: { span: 0.09, parent: 'jupiter', orbit: 1.05, phase: 0.3, speed: 0.09, spin: 0.06 },
    europa: { span: 0.09, parent: 'jupiter', orbit: 1.35, phase: 3.2, speed: 0.065, spin: 0.06 },
    saturn: { span: 0.96, orbit: 8.5, phase: 4.7, speed: 0.007, spin: 0.1 },
    titan: { span: 0.1, parent: 'saturn', orbit: 1.38, phase: 1.6, speed: 0.06, spin: 0.05 },
    enceladus: { span: 0.08, parent: 'saturn', orbit: 1.62, phase: 4.3, speed: 0.075, spin: 0.05 },
    uranus: { span: 0.44, orbit: 10.6, phase: 3, speed: 0.005, spin: 0.07 },
    neptune: { span: 0.42, orbit: 12.8, phase: 0.3, speed: 0.004, spin: 0.07 },
    pluto: { span: 0.14, orbit: 15.2, phase: 5.8, speed: 0.003, spin: 0.08 }
  };

  const GROUPS = [
    { key: 'space.group.star', fallback: '恒星', ids: ['sun'] },
    {
      key: 'space.group.planets',
      fallback: '行星',
      ids: ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune']
    },
    { key: 'space.group.dwarf', fallback: '矮行星', ids: ['pluto'] },
    {
      key: 'space.group.moons',
      fallback: '卫星',
      ids: ['moon', 'io', 'europa', 'titan', 'enceladus']
    }
  ];

  // Major bodies known to exist in the solar system but not represented by a
  // station GLB. Kept deliberately to major bodies: the Sun, eight planets,
  // five dwarf planets and nineteen large moons. Small moons, asteroids and
  // comets are far too numerous to give a meaningful fixed number.
  const UNMODELED_MAJOR = [
    {
      key: 'space.unmodeledDwarf',
      fallback: '矮行星',
      names: [
        { zh: '谷神星', en: 'Ceres' },
        { zh: '妊神星', en: 'Haumea' },
        { zh: '鸟神星', en: 'Makemake' },
        { zh: '阋神星', en: 'Eris' }
      ]
    },
    {
      key: 'space.unmodeledMoons',
      fallback: '大卫星',
      names: [
        { zh: '木卫三', en: 'Ganymede' },
        { zh: '木卫四', en: 'Callisto' },
        { zh: '土卫一', en: 'Mimas' },
        { zh: '土卫三', en: 'Tethys' },
        { zh: '土卫四', en: 'Dione' },
        { zh: '土卫五', en: 'Rhea' },
        { zh: '土卫八', en: 'Iapetus' },
        { zh: '天卫五', en: 'Miranda' },
        { zh: '天卫一', en: 'Ariel' },
        { zh: '天卫二', en: 'Umbriel' },
        { zh: '天卫三', en: 'Titania' },
        { zh: '天卫四', en: 'Oberon' },
        { zh: '海卫一', en: 'Triton' },
        { zh: '冥卫一', en: 'Charon' }
      ]
    }
  ];
  const UNMODELED_COUNT = UNMODELED_MAJOR.reduce(
    (total, group) => total + group.names.length,
    0
  );

  let dialog = null;
  let shell = null;
  let canvas = null;
  let listEl = null;
  let sideEl = null;
  let loadingEl = null;
  let tipEl = null;
  let listToggle = null;
  let resetButton = null;
  let headEl = null;

  let THREE = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let raycaster = null;
  let loader = null;
  let gltfLoaderClass = null;
  let ambientLight = null;
  let sunLight = null;
  let fillLight = null;
  let orbitGroup = null;
  let customOrbitGroup = null;
  let resizeObserver = null;
  let target = null;

  let bodies = [];
  let bodyById = Object.create(null);
  let customBodies = [];

  const state = {
    open: false,
    ready: false,
    loading: null,
    customSig: ''
  };

  const view = {
    theta: 0.58,
    phi: 0.95,
    radius: 40,
    minRadius: 5,
    maxRadius: 260
  };
  let fitRadius = 40;
  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let activePointers = new Map();
  let dragStart = null;
  let lastPinch = 0;
  let lastPinchMid = null;
  let rotateDrag = null;
  let reduceMotion = false;

  function T(key, fallback) {
    const value =
      window.XenoText && typeof window.XenoText.t === 'function'
        ? window.XenoText.t(key)
        : '';
    return value && value !== key ? value : fallback !== undefined ? fallback : key;
  }

  function sceneText(value) {
    const api = window.XenoSceneI18n;
    return api && value ? api.text(value) : value;
  }

  function isEnglish() {
    return Boolean(
      window.XenoText &&
      typeof window.XenoText.isEnglish === 'function' &&
      window.XenoText.isEnglish()
    );
  }

  function escapeHtml(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function isNarrow() {
    return Boolean(
      window.matchMedia && window.matchMedia(SIDE_QUERY).matches
    );
  }

  function builtinLocations() {
    return (window.XENO_DATA.locations || []).concat(window.XENO_BODIES || []);
  }

  function customLocations() {
    if (
      !window.XenoStore ||
      typeof window.XenoStore.getCustom !== 'function' ||
      typeof window.XenoStore.customToLocation !== 'function'
    ) {
      return [];
    }
    try {
      return window.XenoStore.getCustom().map((item) =>
        window.XenoStore.customToLocation(item)
      );
    } catch (error) {
      return [];
    }
  }

  function nameOf(body) {
    return sceneText(body.location.planet || body.id);
  }

  function accentOf(location, id) {
    const theme = location && location.theme;
    if (theme && theme.accent) return theme.accent;
    if (
      window.XenoPlanet3D &&
      typeof window.XenoPlanet3D.accentFor === 'function'
    ) {
      try {
        const accent = window.XenoPlanet3D.accentFor(id);
        if (accent) return accent;
      } catch (error) {
        /* use the fallback below */
      }
    }
    return '#b8c6ff';
  }

  function threeColor(value, fallback) {
    try {
      return new THREE.Color(value || fallback);
    } catch (error) {
      return new THREE.Color(fallback);
    }
  }

  function customSignature() {
    return customLocations()
      .map(
        (location) =>
          location.id +
          '|' +
          (location.planet || '') +
          '|' +
          ((location.theme && location.theme.accent) || '') +
          '|' +
          (location.type || '')
      )
      .join('~');
  }

  /* ---------- scene setup ---------- */

  function makeSunGlow() {
    const size = 256;
    const glow = document.createElement('canvas');
    glow.width = size;
    glow.height = size;
    const ctx = glow.getContext('2d');
    if (!ctx) return null;
    const gradient = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2
    );
    gradient.addColorStop(0, 'rgba(255, 244, 210, 0.95)');
    gradient.addColorStop(0.22, 'rgba(255, 205, 120, 0.52)');
    gradient.addColorStop(0.55, 'rgba(255, 148, 64, 0.13)');
    gradient.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
    const texture = new THREE.CanvasTexture(glow);
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const sprite = new THREE.Sprite(material);
    sprite.scale.set(7, 7, 1);
    sprite.position.set(0, 0, 0);
    return sprite;
  }

  function applyLighting() {
    if (!ambientLight) return;
    const simulated = window.XenoLighting
      ? window.XenoLighting.enabled()
      : true;
    ambientLight.intensity = simulated ? 0.12 : 0.92;
    if (sunLight) sunLight.intensity = simulated ? 3.1 : 0.35;
    if (fillLight) fillLight.intensity = simulated ? 0 : 0.8;
  }

  function createRenderer() {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance'
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(
      Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
    );
    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500);
    raycaster = new THREE.Raycaster();
    target = new THREE.Vector3(0, 0, 0);
    loader = new gltfLoaderClass();

    ambientLight = new THREE.AmbientLight(0xffffff, 0.12);
    sunLight = new THREE.PointLight(0xfff1df, 3.1, 0, 0);
    sunLight.position.set(0, 0, 0);
    fillLight = new THREE.DirectionalLight(0xa9c8ff, 0);
    fillLight.position.set(8, 10, 14);
    scene.add(ambientLight, sunLight, fillLight);

    orbitGroup = new THREE.Group();
    customOrbitGroup = new THREE.Group();
    scene.add(orbitGroup, customOrbitGroup);

    const glow = makeSunGlow();
    if (glow) scene.add(glow);

    applyLighting();
    bindCanvas();
    document.addEventListener('xeno:lighting-changed', applyLighting);
    document.addEventListener('visibilitychange', onVisibility);
    if (window.ResizeObserver && shell) {
      resizeObserver = new ResizeObserver(() => {
        resizeCanvas();
        syncSideTop();
      });
      resizeObserver.observe(shell);
      if (headEl) resizeObserver.observe(headEl);
    }
  }

  function createFallbackVisual(body) {
    const geometry = new THREE.SphereGeometry(
      Math.max(0.045, body.span),
      24,
      16
    );
    let material;
    if (body.id === 'sun') {
      material = new THREE.MeshBasicMaterial({
        color: threeColor(body.color, '#ffb347')
      });
    } else {
      material = new THREE.MeshStandardMaterial({
        color: threeColor(body.color, '#b8c6ff'),
        roughness: 0.82,
        metalness: 0
      });
    }
    const mesh = new THREE.Mesh(geometry, material);
    mesh.userData.isSpaceFallback = true;
    return mesh;
  }

  function disposeMaterial(material) {
    if (!material) return;
    if (Array.isArray(material)) {
      material.forEach(disposeMaterial);
      return;
    }
    if (material.map) {
      try {
        material.map.dispose();
      } catch (error) {
        /* shared texture */
      }
    }
    try {
      material.dispose();
    } catch (error) {
      /* ignore */
    }
  }

  function disposeObject(object) {
    if (!object) return;
    object.traverse((node) => {
      if (node.geometry) {
        try {
          node.geometry.dispose();
        } catch (error) {
          /* ignore */
        }
      }
      if (node.material) disposeMaterial(node.material);
    });
  }

  function bodyOrbitLine(radius, group, opacity, centerX, centerZ) {
    if (!radius || !group) return;
    const points = [];
    const segments = 128;
    const cx = centerX || 0;
    const cz = centerZ || 0;
    for (let index = 0; index < segments; index += 1) {
      const angle = (index / segments) * Math.PI * 2;
      points.push(
        new THREE.Vector3(
          cx + Math.cos(angle) * radius,
          0,
          cz + Math.sin(angle) * radius
        )
      );
    }
    const geometry = new THREE.BufferGeometry().setFromPoints(points);
    const material = new THREE.LineBasicMaterial({
      color: 0x8fb9ff,
      transparent: true,
      opacity: opacity === undefined ? 0.16 : opacity
    });
    const line = new THREE.LineLoop(geometry, material);
    line.userData.spaceOrbit = true;
    group.add(line);
  }

  function clearGroup(group) {
    if (!group) return;
    while (group.children.length) {
      const child = group.children[0];
      group.remove(child);
      disposeObject(child);
    }
  }

  function addBody(options) {
    const body = Object.assign({}, options);
    body.pivot = new THREE.Group();
    body.pivot.userData.spaceId = body.id;
    scene.add(body.pivot);

    body.visual = createFallbackVisual(body);
    body.pivot.add(body.visual);

    // A slightly larger invisible sphere makes the small inner bodies and
    // moons easier to pick, especially on a phone. It neither writes colour
    // nor depth, so it is invisible but still participates in raycasting.
    const hit = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.32, body.span * 1.15), 16, 12),
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity: 0,
        depthWrite: false,
        colorWrite: false
      })
    );
    hit.userData.spaceHit = true;
    body.pivot.add(hit);

    body.spinTarget = null;
    body.modelLoaded = false;

    bodies.push(body);
    bodyById[body.id] = body;
    if (body.kind === 'custom') customBodies.push(body);
    return body;
  }

  function buildBuiltins() {
    const locations = builtinLocations().reduce((map, location) => {
      map[location.id] = location;
      return map;
    }, {});
    const order = Object.keys(BODY_VISUALS);
    order.forEach((id) => {
      const location = locations[id];
      const visual = BODY_VISUALS[id];
      if (!location || !visual) return;
      const body = addBody({
        id,
        kind: 'builtin',
        location,
        parentId: visual.parent || '',
        orbitRadius: visual.orbit || 0,
        phase: visual.phase || 0,
        speed: visual.speed || 0,
        span: visual.span,
        spinRate: visual.spin || 0.08,
        color: accentOf(location, id)
      });
      if (!body.parentId && body.orbitRadius > 0) {
        bodyOrbitLine(body.orbitRadius, orbitGroup, 0.15);
      }
    });
  }

  function customFieldLayout(count) {
    const total = Math.max(0, count || 0);
    const columns = Math.max(1, Math.min(CUSTOM_COLUMNS, total || 1));
    const rows = Math.max(1, Math.ceil(total / columns));
    return {
      columns,
      rows,
      radius:
        Math.max(
          ((columns - 1) / 2) * CUSTOM_SPACING,
          ((rows - 1) / 2) * CUSTOM_SPACING
        ) + CUSTOM_FIELD_PAD
    };
  }

  function installCustomBodies() {
    customBodies.forEach((body) => {
      if (body.pivot && body.pivot.parent === scene) {
        scene.remove(body.pivot);
      }
      disposeObject(body.pivot);
      delete bodyById[body.id];
    });
    customBodies = [];
    bodies = bodies.filter((body) => body.kind !== 'custom');
    clearGroup(customOrbitGroup);

    const customs = customLocations();
    const layout = customFieldLayout(customs.length);
    customs.forEach((location, index) => {
      const column = index % layout.columns;
      const row = Math.floor(index / layout.columns);
      const x =
        CUSTOM_FIELD_X +
        (column - (layout.columns - 1) / 2) * CUSTOM_SPACING;
      const z =
        CUSTOM_FIELD_Z + (row - (layout.rows - 1) / 2) * CUSTOM_SPACING;
      addBody({
        id: location.id,
        kind: 'custom',
        location,
        parentId: '',
        orbitRadius: 0,
        phase: 0,
        speed: 0,
        static: true,
        x,
        z,
        span: 0.22,
        spinRate: 0.05,
        color: accentOf(location, location.id)
      });
    });
    if (customs.length) {
      bodyOrbitLine(
        layout.radius,
        customOrbitGroup,
        0.1,
        CUSTOM_FIELD_X,
        CUSTOM_FIELD_Z
      );
    }
    state.customSig = customSignature();
    renderList();
  }

  function loadGlb(url) {
    return new Promise((resolve, reject) => {
      loader.load(url, resolve, undefined, reject);
    });
  }

  function installModel(body, gltf) {
    if (!body || !body.pivot || !gltf || !gltf.scene) return;
    const root = gltf.scene;
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);
    const maxDim = Math.max(size.x, size.y, size.z) || 1;
    const scale = (body.span * 2) / maxDim;

    if (body.visual) {
      body.pivot.remove(body.visual);
      disposeObject(body.visual);
    }
    root.scale.setScalar(scale);
    root.position.copy(center).multiplyScalar(-scale);
    body.visual = root;
    body.pivot.add(root);

    let spinNode = null;
    root.traverse((node) => {
      if (!spinNode && node.name === 'XenoSpin') spinNode = node;
    });
    body.spinTarget = spinNode || root;
    body.modelLoaded = true;
  }

  async function loadModels() {
    const builtinBodies = bodies.filter((body) => body.kind === 'builtin');
    await Promise.all(
      builtinBodies.map((body) =>
        loadGlb('assets/models3d/stations/' + body.id + '.glb')
          .then((gltf) => installModel(body, gltf))
          .catch(() => {
            /* the coloured fallback sphere stays */
          })
      )
    );
  }

  async function initScene() {
    if (!window.XenoPlanet3D || typeof window.XenoPlanet3D.loadThree !== 'function') {
      throw new Error('3D bundle unavailable');
    }
    const bundle = await window.XenoPlanet3D.loadThree();
    if (!bundle || !bundle.THREE || !bundle.GLTFLoader) {
      throw new Error('3D bundle incomplete');
    }
    THREE = bundle.THREE;
    gltfLoaderClass = bundle.GLTFLoader;
    createRenderer();
    buildBuiltins();
    installCustomBodies();
    await loadModels();
    updateBodies(0);
    state.ready = true;
  }

  function ensureScene() {
    if (state.ready) return Promise.resolve();
    if (state.loading) return state.loading;
    state.loading = initScene().finally(() => {
      state.loading = null;
    });
    return state.loading;
  }

  function syncCustomBodies() {
    if (!state.ready) return;
    if (state.customSig === customSignature()) return;
    installCustomBodies();
    updateBodies(0);
  }

  /* ---------- camera and controls ---------- */

  function sceneRadius() {
    let max = 4;
    bodies.forEach((body) => {
      if (body.static) {
        max = Math.max(
          max,
          Math.hypot(body.x || 0, body.z || 0) + body.span * 2
        );
      } else if (!body.parentId) {
        max = Math.max(max, body.orbitRadius + body.span * 2);
      }
    });
    if (customBodies.length) {
      const layout = customFieldLayout(customBodies.length);
      max = Math.max(
        max,
        Math.hypot(CUSTOM_FIELD_X, CUSTOM_FIELD_Z) + layout.radius + 0.5
      );
    }
    return max + 1.4;
  }

  function updateCamera() {
    if (!camera) return;
    const center = target || { x: 0, y: 0, z: 0 };
    const sinPhi = Math.sin(view.phi);
    camera.position.set(
      center.x + view.radius * sinPhi * Math.sin(view.theta),
      center.y + view.radius * Math.cos(view.phi),
      center.z + view.radius * sinPhi * Math.cos(view.theta)
    );
    camera.lookAt(center.x, center.y, center.z);
  }

  function panBy(dx, dy) {
    if (!camera || !target || (!dx && !dy) || !THREE) return;
    updateCamera();
    camera.updateMatrixWorld();
    const rect = canvas ? canvas.getBoundingClientRect() : null;
    const height = Math.max(
      1,
      (rect && rect.height) || window.innerHeight || 1
    );
    const right = new THREE.Vector3().setFromMatrixColumn(
      camera.matrixWorld,
      0
    );
    const up = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
    const scale = (2 * view.radius * Math.tan((FOV * Math.PI) / 360)) / height;
    target.addScaledVector(right, -dx * scale);
    target.addScaledVector(up, dy * scale);
    updateCamera();
  }

  function rotateViewBy(dx, dy) {
    view.theta -= dx * 0.006;
    view.phi -= dy * 0.006;
    clampView();
    updateCamera();
  }

  function resetView() {
    if (!camera) return;
    fitCamera();
    hideTip();
  }

  function resizeCanvas() {
    if (!renderer || !camera || !shell) return;
    const width = shell.clientWidth;
    const height = shell.clientHeight;
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  }

  function fitCamera() {
    if (!camera) return;
    const aspect = camera.aspect > 0 ? camera.aspect : 1;
    const tan = Math.tan((FOV * Math.PI) / 360);
    const radius = sceneRadius();
    const fitAspect = Math.max(aspect, 0.72);
    const horizontal = radius / (tan * fitAspect);
    const vertical = (radius * 0.62) / tan;
    fitRadius = Math.max(horizontal, vertical) * 1.08;
    view.radius = fitRadius;
    view.minRadius = Math.max(4, fitRadius * 0.12);
    view.maxRadius = Math.max(fitRadius * 3.2, 40);
    view.theta = 0.58;
    view.phi = 0.95;
    if (target) target.set(0, 0, 0);
    updateCamera();
  }

  function clampView() {
    view.phi = Math.max(0.18, Math.min(1.46, view.phi));
    view.radius = Math.max(view.minRadius, Math.min(view.maxRadius, view.radius));
  }

  function pickAt(clientX, clientY) {
    if (!raycaster || !camera) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const pointer = new THREE.Vector2(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(
      bodies.map((body) => body.pivot),
      true
    );
    for (let index = 0; index < hits.length; index += 1) {
      let node = hits[index].object;
      while (node) {
        if (node.userData && node.userData.spaceId) {
          return bodyById[node.userData.spaceId] || null;
        }
        node = node.parent;
      }
    }
    return null;
  }

  function hideTip() {
    if (tipEl) tipEl.hidden = true;
  }

  function showTip(event, body) {
    if (!tipEl) return;
    const name = nameOf(body);
    tipEl.textContent = name + ' · ' + T('space.sideHint', '点击进入鉴赏');
    tipEl.hidden = false;
    const maxX = Math.max(8, window.innerWidth - 230);
    const maxY = Math.max(8, window.innerHeight - 52);
    tipEl.style.left = Math.min(maxX, event.clientX + 14) + 'px';
    tipEl.style.top = Math.min(maxY, event.clientY + 14) + 'px';
  }

  function pinchDistance() {
    const points = Array.from(activePointers.values());
    if (points.length < 2) return 0;
    const dx = points[0].x - points[1].x;
    const dy = points[0].y - points[1].y;
    return Math.hypot(dx, dy);
  }

  function pinchMidpoint() {
    const points = Array.from(activePointers.values());
    if (points.length < 2) return null;
    return {
      x: (points[0].x + points[1].x) / 2,
      y: (points[0].y + points[1].y) / 2
    };
  }

  function bindCanvas() {
    canvas.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button === 1) {
        event.preventDefault();
        rotateDrag = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY
        };
        try {
          canvas.setPointerCapture(event.pointerId);
        } catch (error) {
          /* older WebViews can reject pointer capture */
        }
        canvas.style.cursor = 'grabbing';
        hideTip();
        return;
      }
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        /* older WebViews can reject pointer capture */
      }
      activePointers.set(event.pointerId, {
        x: event.clientX,
        y: event.clientY
      });
      if (activePointers.size === 1) {
        lastPinch = 0;
        lastPinchMid = null;
        dragStart = {
          x: event.clientX,
          y: event.clientY,
          time: window.performance.now(),
          moved: false
        };
      } else {
        dragStart = null;
        lastPinch = pinchDistance();
        lastPinchMid = pinchMidpoint();
      }
      canvas.style.cursor = 'grabbing';
      hideTip();
    });

    canvas.addEventListener('pointermove', (event) => {
      if (rotateDrag && event.pointerId === rotateDrag.pointerId) {
        const dx = event.clientX - rotateDrag.x;
      const dy = event.clientY - rotateDrag.y;
      rotateDrag.x = event.clientX;
      rotateDrag.y = event.clientY;
      rotateViewBy(dx, dy);
      return;
      }
      const previous = activePointers.get(event.pointerId);
      if (previous) {
        activePointers.set(event.pointerId, {
          x: event.clientX,
          y: event.clientY
        });
        if (activePointers.size === 1 && dragStart) {
          const dx = event.clientX - previous.x;
          const dy = event.clientY - previous.y;
          const total = Math.hypot(
            event.clientX - dragStart.x,
            event.clientY - dragStart.y
          );
          if (total > 5) dragStart.moved = true;
          if (dragStart.moved) {
            panBy(dx, dy);
          }
        } else if (activePointers.size === 2) {
          const distance = pinchDistance();
          if (distance > 0 && lastPinch > 0) {
            view.radius *= lastPinch / distance;
            clampView();
          }
          const mid = pinchMidpoint();
          if (mid && lastPinchMid) {
            rotateViewBy(mid.x - lastPinchMid.x, mid.y - lastPinchMid.y);
          } else {
            updateCamera();
          }
          lastPinch = distance;
          lastPinchMid = mid;
        }
        return;
      }
      if (event.pointerType !== 'mouse') return;
      const body = pickAt(event.clientX, event.clientY);
      canvas.style.cursor = body ? 'pointer' : 'grab';
      if (body) showTip(event, body);
      else hideTip();
    });

    const finishPointer = (event) => {
      if (rotateDrag && event.pointerId === rotateDrag.pointerId) {
        rotateDrag = null;
        try {
          canvas.releasePointerCapture(event.pointerId);
        } catch (error) {
          /* ignore */
        }
        canvas.style.cursor = 'grab';
        return;
      }
      const start = dragStart;
      activePointers.delete(event.pointerId);
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (error) {
        /* ignore */
      }
      if (activePointers.size === 0) {
        lastPinch = 0;
        lastPinchMid = null;
        dragStart = null;
        canvas.style.cursor = 'grab';
        if (
          start &&
          !start.moved &&
          window.performance.now() - start.time < 650
        ) {
          const body = pickAt(event.clientX, event.clientY);
          if (body) visit(body.id);
        }
        hideTip();
      } else if (activePointers.size === 1) {
        dragStart = null;
        lastPinch = 0;
        lastPinchMid = null;
      }
    };
    canvas.addEventListener('pointerup', finishPointer);
    canvas.addEventListener('pointercancel', finishPointer);
    canvas.addEventListener('pointerleave', (event) => {
      if (!activePointers.has(event.pointerId)) {
        hideTip();
        canvas.style.cursor = 'grab';
      }
    });
    canvas.addEventListener('mousedown', (event) => {
      if (event.button === 1) event.preventDefault();
    });
    canvas.addEventListener('auxclick', (event) => {
      event.preventDefault();
    });
    canvas.addEventListener(
      'wheel',
      (event) => {
        event.preventDefault();
        view.radius *= Math.exp(event.deltaY * 0.0012);
        clampView();
        updateCamera();
        hideTip();
      },
      { passive: false }
    );
  }

  function updateBodies(delta) {
    const positions = Object.create(null);
    const speedScale = reduceMotion ? 0 : 1;
    bodies.forEach((body) => {
      let x = 0;
      let y = 0;
      let z = 0;
      if (body.static) {
        x = body.x || 0;
        y = body.y || 0;
        z = body.z || 0;
      } else if (body.id === 'sun') {
        x = 0;
        y = 0;
        z = 0;
      } else if (body.parentId) {
        const parent = positions[body.parentId] || { x: 0, y: 0, z: 0 };
        const angle = body.phase + elapsed * body.speed * speedScale;
        x = parent.x + Math.cos(angle) * body.orbitRadius;
        y = parent.y;
        z = parent.z + Math.sin(angle) * body.orbitRadius;
      } else {
        const angle = body.phase + elapsed * body.speed * speedScale;
        x = Math.cos(angle) * body.orbitRadius;
        z = Math.sin(angle) * body.orbitRadius;
      }
      body.pivot.position.set(x, y, z);
      positions[body.id] = { x, y, z };
      if (body.spinTarget) {
        body.spinTarget.rotation.y += delta * body.spinRate * speedScale;
      }
    });
  }

  function tick(now) {
    rafId = 0;
    if (!state.open) return;
    rafId = window.requestAnimationFrame(tick);
    if (document.hidden) return;
    const delta = lastTime ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
    lastTime = now;
    elapsed += delta;
    updateBodies(delta);
    if (renderer && scene && camera) renderer.render(scene, camera);
  }

  function startLoop() {
    if (rafId) return;
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
    lastTime = 0;
  }

  function onVisibility() {
    if (!state.open) return;
    if (document.hidden) stopLoop();
    else startLoop();
  }

  function onResize() {
    resizeCanvas();
    syncSideTop();
  }

  /* ---------- list ---------- */

  function bodyButton(body) {
    const name = nameOf(body);
    return (
      `<button type="button" class="space-body${body.kind === 'custom' ? ' space-body--custom' : ''}" ` +
      `data-space-id="${escapeHtml(body.id)}" title="${escapeHtml(name)}">` +
      `<i class="space-body__dot" style="background:${escapeHtml(body.color)}"></i>` +
      `<span>${escapeHtml(name)}</span></button>`
    );
  }

  function renderList() {
    if (!listEl) return;
    let html = '';
    GROUPS.forEach((group) => {
      const ids = group.ids.filter((id) => bodyById[id]);
      if (!ids.length) return;
      html +=
        `<section class="space-group">` +
        `<h3 class="space-group__title">${escapeHtml(
          T(group.key, group.fallback)
        )}<b>${ids.length}</b></h3>` +
        `<div class="space-group__items">` +
        ids.map((id) => bodyButton(bodyById[id])).join('') +
        `</div></section>`;
    });
    html +=
      `<section class="space-group">` +
      `<h3 class="space-group__title">${escapeHtml(
        T('space.group.custom', '自定义天体')
      )}<b>${customBodies.length}</b></h3>` +
      (customBodies.length
        ? `<div class="space-group__items">${customBodies
            .map((body) => bodyButton(body))
            .join('')}</div>`
        : `<p class="space-group__empty">${escapeHtml(
            T('space.noCustom', '还没有自定义天体')
          )}</p>`) +
      `</section>`;
    const english = isEnglish();
    const unmodeledRows = UNMODELED_MAJOR.map((group) => {
      const names = group.names
        .map((entry) => escapeHtml(english ? entry.en : entry.zh))
        .join(english ? ', ' : '、');
      return (
        `<p class="space-unmodeled__row">` +
        `<span class="space-unmodeled__type">${escapeHtml(
          T(group.key, group.fallback)
        )} · ${group.names.length}</span>` +
        `${names}</p>`
      );
    }).join('');
    html +=
      `<section class="space-group space-group--unmodeled" id="space-unmodeled">` +
      `<h3 class="space-group__title">${escapeHtml(
        T('space.unmodeled', '未建模主要天体')
      )}<b>${UNMODELED_COUNT}</b></h3>` +
      unmodeledRows +
      `<p class="space-unmodeled__note">${escapeHtml(
        T('space.unmodeledNote', '共 33 个主要天体：未建模 18；不含小卫星、小行星和彗星。')
      )}</p>` +
      `</section>`;
    listEl.innerHTML = html;
  }

  function setSideVisible(visible) {
    if (!shell) return;
    shell.classList.toggle('is-side-closed', !visible);
    if (listToggle) {
      listToggle.setAttribute('aria-expanded', String(Boolean(visible)));
    }
    if (!visible) hideTip();
  }

  /* ---------- open / close / visit ---------- */

  function cacheElements() {
    dialog = document.getElementById('space-dialog');
    shell = document.getElementById('space-shell');
    canvas = document.getElementById('space-canvas');
    listEl = document.getElementById('space-list');
    sideEl = document.getElementById('space-side');
    loadingEl = document.getElementById('space-loading');
    tipEl = document.getElementById('space-tip');
    listToggle = document.getElementById('space-list-toggle');
    resetButton = document.getElementById('space-reset');
    headEl = shell ? shell.querySelector('.space-head') : null;
  }

  function syncSideTop() {
    if (!shell || !headEl || !dialog || !dialog.open) return;
    const height = Math.round(headEl.getBoundingClientRect().height);
    if (height > 0) {
      shell.style.setProperty('--space-head-h', height + 'px');
    }
  }

  function showLoading(text) {
    if (!loadingEl) return;
    loadingEl.hidden = false;
    if (text) loadingEl.textContent = text;
  }

  function hideLoading() {
    if (loadingEl) loadingEl.hidden = true;
  }

  function closeSpace() {
    if (!dialog || !dialog.open) return;
    if (window.xenoCloseDialog) window.xenoCloseDialog(dialog);
    else dialog.close();
  }

  function visit(id) {
    if (!id || !window.XenoApp || typeof window.XenoApp.selectLocation !== 'function') {
      return;
    }
    window.XenoApp.selectLocation(id);
    closeSpace();
    window.setTimeout(() => {
      if (window.XenoViewing && !window.XenoViewing.isActive()) {
        window.XenoViewing.enter();
      }
    }, 140);
  }

  async function openSpace() {
    if (!dialog) cacheElements();
    if (!dialog || state.open) return;
    setSideVisible(!isNarrow());
    if (window.xenoOpenDialog) window.xenoOpenDialog(dialog);
    else dialog.showModal();
    state.open = true;
    syncSideTop();
    hideTip();
    if (
      window.XenoAmbience &&
      typeof window.XenoAmbience.pause === 'function'
    ) {
      window.XenoAmbience.pause();
    }
    if (!state.ready) showLoading(T('space.loading', '正在布置太阳系…'));
    try {
      await ensureScene();
      if (!state.open) return;
      syncCustomBodies();
      hideLoading();
      resizeCanvas();
      syncSideTop();
      fitCamera();
      renderList();
      startLoop();
    } catch (error) {
      state.open = false;
      showLoading(T('space.loadFailed', '空间预览加载失败'));
      if (dialog.open) {
        if (window.xenoCloseDialog) window.xenoCloseDialog(dialog);
      }
      if (window.XenoApp && typeof window.XenoApp.showToast === 'function') {
        window.XenoApp.showToast(T('space.loadFailed', '空间预览加载失败'));
      }
    }
  }

  function onDialogClose() {
    state.open = false;
    stopLoop();
    hideTip();
    activePointers.clear();
    dragStart = null;
    lastPinch = 0;
    lastPinchMid = null;
    rotateDrag = null;
    if (
      window.XenoAmbience &&
      typeof window.XenoAmbience.resume === 'function'
    ) {
      window.XenoAmbience.resume();
    }
  }

  function onLanguage() {
    renderList();
    syncSideTop();
    if (resetButton) resetButton.title = T('space.resetAria', '重置坐标');
    if (tipEl && !tipEl.hidden) hideTip();
  }

  function bindEvents() {
    if (!dialog) return;
    const closeButton = document.getElementById('close-space');
    if (closeButton) {
      closeButton.addEventListener('click', (event) => {
        event.preventDefault();
        closeSpace();
      });
    }
    if (resetButton) {
      resetButton.title = T('space.resetAria', '重置坐标');
      resetButton.addEventListener('click', (event) => {
        event.preventDefault();
        resetView();
      });
    }
    if (listToggle) {
      listToggle.addEventListener('click', (event) => {
        event.preventDefault();
        setSideVisible(shell.classList.contains('is-side-closed'));
      });
    }
    if (listEl) {
      listEl.addEventListener('click', (event) => {
        const button =
          event.target && event.target.closest
            ? event.target.closest('[data-space-id]')
            : null;
        if (button) visit(button.getAttribute('data-space-id'));
      });
    }
    dialog.addEventListener('close', onDialogClose);
    window.addEventListener('resize', onResize);
    document.addEventListener('xeno:language-changed', onLanguage);
  }

  function init() {
    cacheElements();
    if (!dialog) return;
    reduceMotion = Boolean(
      window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
    bindEvents();
  }

  window.XenoSpace = {
    open: openSpace,
    close: closeSpace,
    resetView,
    visit,
    debug: () => ({
      open: state.open,
      ready: state.ready,
      bodies: bodies.length,
      models: bodies.filter((body) => body.modelLoaded).length,
      custom: customBodies.length,
      customField: {
        x: CUSTOM_FIELD_X,
        z: CUSTOM_FIELD_Z,
        radius: customFieldLayout(customBodies.length).radius,
        count: customBodies.length,
        allStatic:
          customBodies.length === 0 ||
          customBodies.every((body) => body.static === true && !body.orbitRadius)
      },
      unmodeled: UNMODELED_COUNT,
      lighting: window.XenoLighting ? window.XenoLighting.enabled() : null,
      sideClosed: shell ? shell.classList.contains('is-side-closed') : null,
      view: {
        theta: view.theta,
        phi: view.phi,
        radius: view.radius,
        target: target ? target.toArray() : null
      }
    })
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
