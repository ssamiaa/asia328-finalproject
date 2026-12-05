import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { OutlinePass } from "three/addons/postprocessing/OutlinePass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { features, ROOF_PARTS } from "./features.js";

const MODEL_URL = `${import.meta.env.BASE_URL}models/mosque.glb`;
const EYE = 1.65; // meters
const WALK_SPEED = 4.5;
const HOME_VIEW = [[62, 48, 92], [0, 4, 2]];
const WALK_START = [[0, EYE, 40], [0, 5, 0]];
// Parts you can walk through (doors, screens).
const PASS_THROUGH = /Door_Glass|Door_Mullion|Spring_Bar|Transom|Jali|Lantern|Chandelier/;

const LIGHTING = {
  day: { sky: ["#8fb6cc", "#efe4d0"], hemi: 1.0, sun: 2.8, sunPos: [45, 80, 55], sunColor: 0xfff1dc, lamps: 0, glow: 0.4, domeGlow: 0, exposure: 1.0, ground: 0x7f8f5e },
  dusk: { sky: ["#3a2a4a", "#f2a06a"], hemi: 0.5, sun: 2.2, sunPos: [-90, 22, 50], sunColor: 0xffa060, lamps: 0.8, glow: 1.5, domeGlow: 0.25, exposure: 1.05, ground: 0x55573a },
  night: { sky: ["#07080f", "#2a1a24"], hemi: 0.14, sun: 0.35, sunPos: [-40, 70, -50], sunColor: 0xa8b8ff, lamps: 2.2, glow: 4, domeGlow: 0.9, exposure: 1.15, ground: 0x1d221c },
};

// Warm lights placed in the hall, wings, courtyard and minaret lantern.
const LAMP_SPOTS = [
  [0, 8, -12, 1.6], [-19, 6, 8, 1], [19, 6, 8, 1], [0, 3, 13, 0.9], [14, 24, -17, 0.5],
  [-19, 3, 22, 0.5], [19, 3, 22, 0.5], [0, 3, 30, 0.6],
];

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export function initViewer({ root, panel }) {
  const canvas = root.querySelector("#viewer-canvas");
  const pinsEl = root.querySelector("#viewer-pins");
  const tipEl = root.querySelector("#viewer-tip");
  const loadingEl = root.querySelector("#viewer-loading");
  const loadingText = root.querySelector("#viewer-loading-text");
  const walkOverlay = root.querySelector("#walk-overlay");
  const walkTitle = root.querySelector("#walk-title");
  const walkHud = root.querySelector("#walk-hud");
  const isTouch = matchMedia("(pointer: coarse)").matches;
  if (isTouch) walkOverlay.classList.add("is-touch");

  // ---------- Renderer / scene ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1500);
  camera.position.set(...HOME_VIEW[0]);

  // Post-processing: a glowing gold outline around the selected parts.
  const composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { samples: 4, type: THREE.HalfFloatType }));
  composer.addPass(new RenderPass(scene, camera));
  const outline = new OutlinePass(new THREE.Vector2(1, 1), scene, camera);
  outline.visibleEdgeColor.set(0xffd27a);
  outline.hiddenEdgeColor.set(0xc8902e); // shows through walls, so interior parts are findable
  outline.edgeStrength = 6;
  outline.edgeGlow = 0.9;
  outline.edgeThickness = 2.5;
  outline.pulsePeriod = 2.6;
  composer.addPass(outline);
  composer.addPass(new OutputPass());

  const hemi = new THREE.HemisphereLight(0xffffff, 0x7a6450, 1);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 1, far: 400 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(hemi, sun, sun.target);

  const lamps = new THREE.Group();
  for (const [x, y, z, s] of LAMP_SPOTS) {
    const l = new THREE.PointLight(0xffb45e, 0, 30, 1.4);
    l.position.set(x, y, z);
    l.userData.base = s * 120;
    lamps.add(l);
  }
  scene.add(lamps);

  const ground = new THREE.Mesh(new THREE.CircleGeometry(700, 64), new THREE.MeshStandardMaterial({ roughness: 1 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.33;
  ground.receiveShadow = true;
  scene.add(ground);

  // ---------- Controls ----------
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.07;
  orbit.maxPolarAngle = Math.PI / 2 - 0.04;
  orbit.minDistance = 3;
  orbit.maxDistance = 240;
  orbit.target.set(...HOME_VIEW[1]);
  // On touch screens, let a vertical swipe scroll the page (so the full-screen
  // viewer never traps you). Sideways swipes spin the model; pinch zooms.
  if (matchMedia("(pointer: coarse)").matches) canvas.style.touchAction = "pan-y";

  // Mouse wheel / trackpad: plain scrolling always scrolls the page, so the
  // viewer never traps you. Zooming needs a trackpad pinch (browsers send it as
  // ctrl + wheel) or ⌘/Ctrl + scroll; a hint says so when you scroll over it.
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  const zoomKey = isMac ? "⌘" : "Ctrl";
  root.querySelectorAll("[data-zoomkey]").forEach((el) => (el.textContent = zoomKey));
  const zoomHint = document.createElement("div");
  zoomHint.className = "viewer__zoomhint";
  zoomHint.innerHTML = `Pinch, or hold <kbd>${zoomKey}</kbd> and scroll, to zoom`;
  root.appendChild(zoomHint);
  let zoomHintTimer;
  root.addEventListener(
    "wheel",
    (e) => {
      if (e.ctrlKey || e.metaKey) return; // let the orbit controls zoom
      e.stopPropagation(); // keep it from the orbit controls; the page scrolls as normal
      if (e.target !== canvas || mode !== "orbit") return;
      zoomHint.classList.add("is-on");
      clearTimeout(zoomHintTimer);
      zoomHintTimer = setTimeout(() => zoomHint.classList.remove("is-on"), 1300);
    },
    { capture: true }
  );

  const walk = new PointerLockControls(camera, canvas);
  const keys = new Set();
  const raycaster = new THREE.Raycaster();

  // ---------- State ----------
  let mode = "orbit";
  let focus = null; // index into features
  let roofOff = false;
  let lightName = "dusk";
  let fly = null;
  let running = false;
  const clock = new THREE.Clock();
  const meshes = []; // all model meshes
  let pickables = []; // non-vegetation meshes
  let walkColliders = [];
  const matsByName = {};

  // When a design choice is selected, the rest of the mosque keeps its real
  // colors but sinks into a dim plum tone; the chosen parts stay bright,
  // get a soft gold glow and a glowing outline.
  const DIM_TINT = new THREE.Color(0x2a1416);
  const dimCache = new Map();
  function dimOf(mat) {
    let d = dimCache.get(mat);
    if (!d) {
      d = mat.clone();
      d.color.lerp(DIM_TINT, 0.5).multiplyScalar(0.55);
      d.emissiveIntensity = (mat.emissiveIntensity || 0) * 0.3;
      if (d.transparent) d.opacity *= 0.5;
      d.userData.dim = true;
      dimCache.set(mat, d);
    }
    return d;
  }
  const highlightCache = new Map();
  function highlightOf(mat) {
    let h = highlightCache.get(mat);
    if (!h) {
      h = mat.clone();
      h.emissive = new THREE.Color(0xd4aa48);
      h.userData.baseEmissive = mat.emissiveIntensity || 0;
      if (h.transparent) h.opacity = Math.max(h.opacity, 0.55);
      highlightCache.set(mat, h);
    }
    return h;
  }
  let pulseT = 0;

  // ---------- Sky & lighting ----------
  function skyTexture([top, bottom]) {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 256;
    const ctx = c.getContext("2d");
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, top);
    g.addColorStop(1, bottom);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 2, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function setLighting(name) {
    lightName = name;
    const L = LIGHTING[name];
    scene.background?.dispose?.();
    scene.background = skyTexture(L.sky);
    scene.fog = new THREE.Fog(new THREE.Color(L.sky[1]), 160, 520);
    hemi.intensity = L.hemi;
    sun.intensity = L.sun;
    sun.color.set(L.sunColor);
    sun.position.set(...L.sunPos);
    lamps.children.forEach((l) => (l.intensity = L.lamps * l.userData.base));
    renderer.toneMappingExposure = L.exposure;
    ground.material.color.set(L.ground);
    if (matsByName.Lamp_Glow) matsByName.Lamp_Glow.emissiveIntensity = L.glow;
    for (const n of ["Dome_Glass", "Glass"]) {
      const m = matsByName[n];
      if (m) {
        m.emissive.set(0xffc27a);
        m.emissiveIntensity = n === "Dome_Glass" ? L.domeGlow : L.domeGlow * 0.6;
      }
    }
  }

  // ---------- Model ----------
  async function loadModel() {
    const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
    const gltf = await loader.loadAsync(MODEL_URL, (e) => {
      if (e.total) loadingText.textContent = `Loading the mosque… ${Math.round((e.loaded / e.total) * 100)}%`;
    });
    const model = gltf.scene;
    // Each child of the root "Mosque" node is one named part.
    let rootNode = model;
    while (rootNode.children.length === 1 && !rootNode.children[0].isMesh) rootNode = rootNode.children[0];
    for (const partNode of rootNode.children) {
      partNode.traverse((o) => setupMesh(o, partNode.name));
    }
    function setupMesh(o, part) {
      if (!o.isMesh) return;
      const veg = part.startsWith("Vegetation");
      o.userData.part = part;
      o.userData.veg = veg;
      o.userData.feature = veg ? -1 : features.findIndex((f) => f.parts.test(part));
      o.userData.roof = !veg && ROOF_PARTS.test(part);
      o.userData.mat = o.material;
      o.castShadow = true;
      o.receiveShadow = !o.material.transparent;
      const m = o.material;
      matsByName[m.name] = m;
      if (m.transparent) m.depthWrite = false;
      meshes.push(o);
    }
    scene.add(model);
    pickables = meshes.filter((m) => !m.userData.veg);
    walkColliders = pickables.filter((m) => !PASS_THROUGH.test(m.userData.part));
    setLighting(lightName);
    buildPins();
    loadingEl.classList.add("is-done");
  }

  // ---------- Focus / ghosting ----------
  function applyFocus() {
    for (const m of meshes) {
      const orig = m.userData.mat;
      const focused = focus !== null && m.userData.feature === focus;
      if (focus === null) m.material = orig;
      else if (focused) m.material = highlightOf(orig);
      else m.material = dimOf(orig);
      const hideRoof = roofOff && m.userData.roof && !focused;
      const hideVeg = focus !== null && (m.userData.veg || /Chandelier/.test(m.userData.part));
      m.visible = !hideRoof && !hideVeg;
    }
    outline.selectedObjects = focus === null ? [] : meshes.filter((m) => m.visible && m.userData.feature === focus);
    pulseT = 0;
  }

  function select(i, { fromTour = false } = {}) {
    if (!fromTour) stopTour();
    if (mode === "walk") setMode("orbit");
    focus = i;
    applyFocus();
    const f = features[i];
    flyTo(f.view[0], f.view[1]);
    pinEls.forEach((p, j) => {
      p.classList.toggle("is-active", j === i);
      p.classList.toggle("is-dim", j !== i);
    });
    panel.show(i);
  }

  function clearFocus() {
    focus = null;
    applyFocus();
    pinEls.forEach((p) => p.classList.remove("is-active", "is-dim"));
    panel.show(null);
  }

  // ---------- Camera flights ----------
  function flyTo(pos, target, duration = 1.6) {
    fly = {
      fromPos: camera.position.clone(),
      fromTarget: orbit.target.clone(),
      toPos: new THREE.Vector3(...pos),
      toTarget: new THREE.Vector3(...target),
      t: 0,
      duration,
    };
    orbit.enabled = false;
  }
  function updateFly(dt) {
    if (!fly) return;
    fly.t = Math.min(1, fly.t + dt / fly.duration);
    const k = ease(fly.t);
    camera.position.lerpVectors(fly.fromPos, fly.toPos, k);
    // Lift the path a little so the camera arcs instead of going through walls.
    camera.position.y += Math.sin(Math.PI * k) * fly.fromPos.distanceTo(fly.toPos) * 0.15;
    orbit.target.lerpVectors(fly.fromTarget, fly.toTarget, k);
    camera.lookAt(orbit.target);
    if (fly.t >= 1) {
      fly = null;
      orbit.enabled = mode === "orbit";
    }
  }

  // ---------- Pins ----------
  const pinEls = [];
  const tmp = new THREE.Vector3();
  function buildPins() {
    features.forEach((f, i) => {
      const b = document.createElement("button");
      b.className = "pin";
      b.textContent = i + 1;
      b.title = f.title;
      b.style.display = "none"; // shown once the first frame places it
      b.addEventListener("click", () => select(i));
      pinsEl.appendChild(b);
      pinEls.push(b);
    });
  }
  function updatePins() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    features.forEach((f, i) => {
      tmp.set(...f.pin).project(camera);
      const show = tmp.z < 1 && Math.abs(tmp.x) < 1.05 && Math.abs(tmp.y) < 1.05;
      const el = pinEls[i];
      if (!el) return;
      el.style.display = show ? "" : "none";
      if (show) el.style.transform = `translate(${((tmp.x + 1) / 2) * w}px, ${((1 - tmp.y) / 2) * h}px)`;
    });
  }

  // ---------- Hover + click on the model ----------
  const ndc = new THREE.Vector2();
  function pick(e) {
    const r = canvas.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = Infinity;
    const hits = raycaster.intersectObjects(pickables, false);
    for (const h of hits) {
      if (!h.object.visible) continue;
      if (h.object.material.userData.dim && h.object.material.transparent) continue; // click through glass
      return h.object;
    }
    return null;
  }

  let hoverQueued = null;
  canvas.addEventListener("pointermove", (e) => {
    if (mode !== "orbit" || e.buttons || e.pointerType === "touch") {
      tipEl.hidden = true;
      return;
    }
    if (!hoverQueued) requestAnimationFrame(doHover);
    hoverQueued = e;
  });
  canvas.addEventListener("pointerleave", () => {
    tipEl.hidden = true;
    canvas.classList.remove("is-hovering");
  });
  function doHover() {
    const e = hoverQueued;
    hoverQueued = null;
    if (!e || !meshes.length) return;
    const m = pick(e);
    const fi = m ? m.userData.feature : -1;
    canvas.classList.toggle("is-hovering", fi >= 0);
    if (fi >= 0) {
      const r = root.getBoundingClientRect();
      tipEl.textContent = `${fi + 1} · ${features[fi].title}`;
      tipEl.style.transform = `translate(${e.clientX - r.left + 14}px, ${e.clientY - r.top + 14}px)`;
      tipEl.hidden = false;
    } else {
      tipEl.hidden = true;
    }
  }

  let downAt = null;
  canvas.addEventListener("pointerdown", (e) => {
    downAt = [e.clientX, e.clientY];
    stopTour();
    if (mode === "walk" && !walk.isLocked) walk.lock();
  });
  canvas.addEventListener("pointerup", (e) => {
    if (mode !== "orbit" || !downAt) return;
    const moved = Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]);
    downAt = null;
    if (moved > 5) return; // it was a drag
    const m = pick(e);
    const fi = m ? m.userData.feature : -1;
    if (fi >= 0 && fi !== focus) select(fi);
    else if (!m && focus !== null) clearFocus();
  });

  // ---------- Modes ----------
  function setMode(next) {
    if (next === mode) return;
    root.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("is-active", b.dataset.mode === next));
    if (mode === "walk") {
      walk.unlock();
      walkOverlay.hidden = true;
      walkHud.hidden = true;
      camera.near = 0.1;
      camera.updateProjectionMatrix();
    }
    mode = next;
    root.classList.toggle("is-walking", mode === "walk");
    pinsEl.classList.toggle("is-hidden", mode === "walk");
    tipEl.hidden = true;
    if (mode === "walk") {
      stopTour();
      if (focus !== null) clearFocus();
      fly = null;
      orbit.enabled = false;
      camera.position.set(...WALK_START[0]);
      camera.lookAt(...WALK_START[1]);
      camera.near = 0.05;
      camera.updateProjectionMatrix();
      walkTitle.textContent = "Walk through the mosque";
      walkOverlay.hidden = false;
    } else {
      flyTo(homePos(), HOME_VIEW[1], 1.4);
    }
  }

  walk.addEventListener("lock", () => {
    walkOverlay.hidden = true;
    walkHud.hidden = false;
  });
  walk.addEventListener("unlock", () => {
    keys.clear();
    walkHud.querySelectorAll(".is-down").forEach((k) => k.classList.remove("is-down"));
    walkHud.hidden = true;
    if (mode === "walk") {
      walkTitle.textContent = "Paused";
      walkOverlay.hidden = false;
    }
  });
  root.querySelector("#walk-start").addEventListener("click", () => walk.lock());
  walkOverlay.addEventListener("click", (e) => {
    if (e.target === walkOverlay && !isTouch) walk.lock();
  });
  root.querySelector("#walk-exit").addEventListener("click", () => setMode("orbit"));

  // Light up the on-screen keys as you press them.
  const KEY_ALIAS = { ArrowUp: "KeyW", ArrowLeft: "KeyA", ArrowDown: "KeyS", ArrowRight: "KeyD", ShiftRight: "ShiftLeft" };
  const hudKey = (code) => walkHud.querySelector(`[data-key="${KEY_ALIAS[code] || code}"]`);
  window.addEventListener("keydown", (e) => {
    if (mode !== "walk" || !walk.isLocked) return;
    keys.add(e.code);
    hudKey(e.code)?.classList.add("is-down");
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
  });
  window.addEventListener("keyup", (e) => {
    keys.delete(e.code);
    hudKey(e.code)?.classList.remove("is-down");
  });

  const fwd = new THREE.Vector3(), side = new THREE.Vector3(), move = new THREE.Vector3(), origin = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0);
  function updateWalk(dt) {
    if (!walk.isLocked) return;
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    side.crossVectors(fwd, camera.up).normalize();
    move.set(0, 0, 0);
    if (keys.has("KeyW") || keys.has("ArrowUp")) move.add(fwd);
    if (keys.has("KeyS") || keys.has("ArrowDown")) move.sub(fwd);
    if (keys.has("KeyD") || keys.has("ArrowRight")) move.add(side);
    if (keys.has("KeyA") || keys.has("ArrowLeft")) move.sub(side);
    if (!move.lengthSq()) return;
    move.normalize();
    const step = WALK_SPEED * (keys.has("ShiftLeft") || keys.has("ShiftRight") ? 2.2 : 1) * dt;
    const colliders = walkColliders.filter((m) => m.visible);
    // Rays at knee and chest height; knee is above the 0.6 m plinth so you can step up.
    for (const hgt of [0.75, 1.4]) {
      origin.copy(camera.position);
      origin.y += hgt - EYE;
      raycaster.set(origin, move);
      raycaster.far = step + 0.35;
      if (raycaster.intersectObjects(colliders, false).length) return;
    }
    camera.position.addScaledVector(move, step);
    origin.copy(camera.position);
    origin.y += 1 - EYE;
    raycaster.set(origin, DOWN);
    raycaster.far = 6;
    const floor = raycaster.intersectObjects(colliders, false)[0];
    const y = (floor ? floor.point.y : 0) + EYE;
    camera.position.y += (y - camera.position.y) * Math.min(1, dt * 12);
  }

  // ---------- Guided tour ----------
  let tourTimer = null;
  function startTour() {
    let i = focus === null ? 0 : (focus + 1) % features.length;
    panel.setTour(true);
    select(i, { fromTour: true });
    tourTimer = setInterval(() => {
      i = (i + 1) % features.length;
      select(i, { fromTour: true });
    }, 7000);
  }
  function stopTour() {
    if (!tourTimer) return;
    clearInterval(tourTimer);
    tourTimer = null;
    panel.setTour(false);
  }

  // ---------- Toolbar ----------
  root.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
  root.querySelectorAll("[data-light]").forEach((b) =>
    b.addEventListener("click", () => {
      root.querySelectorAll("[data-light]").forEach((x) => x.classList.toggle("is-active", x === b));
      setLighting(b.dataset.light);
    })
  );
  const roofBtn = root.querySelector("#btn-roof");
  roofBtn.addEventListener("click", () => {
    roofOff = !roofOff;
    roofBtn.setAttribute("aria-pressed", String(roofOff));
    applyFocus();
  });
  root.querySelector("#btn-fullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.requestFullscreen?.();
  });

  // Pull the overview camera back on tall/narrow (phone) screens.
  function homePos() {
    const k = camera.aspect < 1 ? 1.9 : camera.aspect < 1.3 ? 1.3 : 1;
    return HOME_VIEW[0].map((v, i) => HOME_VIEW[1][i] + (v - HOME_VIEW[1][i]) * k);
  }

  // ---------- Loop ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  function tick() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    if (mode === "walk") updateWalk(dt);
    else if (fly) updateFly(dt);
    else orbit.update();
    if (focus !== null && mode !== "walk") {
      // Bright flash on select, then a gentle pulse.
      pulseT += dt;
      const k = 0.06 + 0.04 * Math.sin(pulseT * 2.4) + 0.35 * Math.exp(-pulseT * 2.5);
      for (const h of highlightCache.values()) h.emissiveIntensity = h.userData.baseEmissive + k;
      composer.render(dt);
    } else {
      renderer.render(scene, camera);
    }
    if (mode !== "walk") updatePins();
    requestAnimationFrame(tick);
  }
  new IntersectionObserver(([entry]) => {
    const was = running;
    running = entry.isIntersecting;
    if (running && !was) {
      clock.getDelta();
      requestAnimationFrame(tick);
    }
  }).observe(root);

  setLighting(lightName);
  resize();
  camera.position.set(...homePos());
  loadModel().catch((err) => {
    console.error(err);
    loadingText.textContent = "Couldn't load the model.";
  });


  // Dev-only handle for debugging in the browser console.
  if (import.meta.env.DEV)
    window.__viewer = {
      camera,
      orbit,
      getFly: () => fly,
      // Render one still frame at a given size and return it as a JPEG data URL.
      // cutout: true renders the model alone on a transparent background (WebP),
      // by rendering on black and on white and recovering the alpha from the difference.
      capture({ pos, target, light = "dusk", w = 2400, h = 1350, fov = 40, cutout = false }) {
        setLighting(light);
        if (cutout) {
          ground.visible = false;
          scene.fog = null;
        }
        camera.position.set(...pos);
        orbit.target.set(...target);
        camera.lookAt(...target);
        const pr = renderer.getPixelRatio(), oldFov = camera.fov;
        renderer.setPixelRatio(1);
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.fov = fov;
        camera.updateProjectionMatrix();
        let url;
        if (cutout) {
          const grab = (color) => {
            scene.background = new THREE.Color(color);
            renderer.render(scene, camera);
            const c = document.createElement("canvas");
            c.width = w;
            c.height = h;
            const x = c.getContext("2d");
            x.drawImage(canvas, 0, 0);
            return { c, x, d: x.getImageData(0, 0, w, h) };
          };
          const B = grab(0x000000), W = grab(0xffffff);
          const out = B.x.createImageData(w, h);
          for (let i = 0; i < out.data.length; i += 4) {
            const diff = (W.d.data[i] - B.d.data[i] + W.d.data[i + 1] - B.d.data[i + 1] + W.d.data[i + 2] - B.d.data[i + 2]) / 3;
            const a = Math.max(0, Math.min(255, 255 - diff));
            for (let k = 0; k < 3; k++) out.data[i + k] = a ? Math.min(255, (B.d.data[i + k] * 255) / a) : 0;
            out.data[i + 3] = a;
          }
          B.x.putImageData(out, 0, 0);
          url = B.c.toDataURL("image/webp", 0.9);
          ground.visible = true;
        } else {
          renderer.render(scene, camera);
          url = canvas.toDataURL("image/jpeg", 0.86);
        }
        camera.fov = oldFov;
        renderer.setPixelRatio(pr);
        resize();
        if (cutout) setLighting(light); // restore sky + fog
        return url;
      },
    };

  return {
    select,
    clearFocus,
    toggleTour: () => (tourTimer ? stopTour() : startTour()),
    walk: () => setMode("walk"),
  };
}
