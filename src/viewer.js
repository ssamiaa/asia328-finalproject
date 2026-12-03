import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { PointerLockControls } from "three/addons/controls/PointerLockControls.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/addons/loaders/DRACOLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { buildPlaceholderMosque } from "./placeholderMosque.js";
import { hotspots } from "./hotspots.js";

const MODEL_URL = `${import.meta.env.BASE_URL}models/mosque.glb`;
const EYE_HEIGHT = 1.65; // meters
const WALK_SPEED = 4; // m/s
const RUN_MULT = 2.2;

const LIGHTING = {
  day: { sky: ["#7fb0c9", "#e9e2d2"], hemi: 1.1, sun: 2.6, sunPos: [40, 70, 30], sunColor: 0xfff4e0, lamps: 0, exposure: 1.0, ground: 0xd8c9ad },
  dusk: { sky: ["#2c3e63", "#f0a36a"], hemi: 0.55, sun: 1.8, sunPos: [-70, 14, 40], sunColor: 0xffa35c, lamps: 1.2, exposure: 1.05, ground: 0xb79a7c },
  night: { sky: ["#050c18", "#1a2c46"], hemi: 0.18, sun: 0.25, sunPos: [-30, 60, -40], sunColor: 0x9fb4ff, lamps: 3, exposure: 1.2, ground: 0x2e3440 },
};

export function initViewer(root) {
  const canvas = root.querySelector("#viewer-canvas");
  const labelsEl = root.querySelector("#viewer-labels");
  const loadingEl = root.querySelector("#viewer-loading");
  const loadingText = root.querySelector("#viewer-loading-text");
  const walkHint = root.querySelector("#walk-hint");
  const placeholderBadge = root.querySelector("#placeholder-badge");

  // ---------- Renderer / scene ----------
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 2000);

  // ---------- Lights ----------
  const hemi = new THREE.HemisphereLight(0xffffff, 0x8a7a63, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 2);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const lamps = new THREE.Group(); // warm interior/courtyard lights for dusk & night
  scene.add(lamps);

  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1, 64), // scaled to the model in frameModel()
    new THREE.MeshStandardMaterial({ color: 0xd8c9ad, roughness: 1 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  ground.name = "Ground";
  scene.add(ground);

  // ---------- Controls ----------
  const orbit = new OrbitControls(camera, canvas);
  orbit.enableDamping = true;
  orbit.dampingFactor = 0.06;
  orbit.maxPolarAngle = Math.PI / 2 - 0.03;
  orbit.autoRotateSpeed = 1.2;

  const walk = new PointerLockControls(camera, canvas);
  const keys = new Set();
  const raycaster = new THREE.Raycaster();
  let collidables = [];

  // ---------- State ----------
  let model = null;
  let bounds = { center: new THREE.Vector3(), size: new THREE.Vector3(30, 20, 30), radius: 30 };
  let mode = "orbit";
  let savedOrbit = null;
  let running = false;
  const clock = new THREE.Clock();

  // ---------- Sky ----------
  function skyTexture([top, bottom]) {
    const c = document.createElement("canvas");
    c.width = 2;
    c.height = 256;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, top);
    grad.addColorStop(1, bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 2, 256);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }

  function setLighting(name) {
    const L = LIGHTING[name];
    if (scene.background?.dispose) scene.background.dispose();
    scene.background = skyTexture(L.sky);
    scene.fog = new THREE.Fog(new THREE.Color(L.sky[1]), bounds.radius * 2.5, bounds.radius * 9);
    hemi.intensity = L.hemi;
    sun.intensity = L.sun;
    sun.color.set(L.sunColor);
    const s = bounds.radius / 40;
    sun.position.set(L.sunPos[0] * s, L.sunPos[1] * s, L.sunPos[2] * s).add(bounds.center);
    sun.target.position.copy(bounds.center);
    lamps.children.forEach((l) => (l.intensity = L.lamps * l.userData.base));
    renderer.toneMappingExposure = L.exposure;
    ground.material.color.set(L.ground);
  }

  // ---------- Model ----------
  function frameModel(obj) {
    // Guess units: SketchUp/Rhino exports in mm or cm come out huge.
    let box = new THREE.Box3().setFromObject(obj);
    let maxDim = Math.max(...box.getSize(new THREE.Vector3()).toArray());
    if (maxDim > 2000) obj.scale.multiplyScalar(0.001);
    else if (maxDim > 400) obj.scale.multiplyScalar(0.01);
    else if (maxDim < 2) obj.scale.multiplyScalar(30 / maxDim); // tiny/unitless model
    obj.updateMatrixWorld(true);

    // Sit on the ground, centered.
    box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    obj.position.x -= c.x;
    obj.position.z -= c.z;
    obj.position.y -= box.min.y;
    obj.updateMatrixWorld(true);

    box = new THREE.Box3().setFromObject(obj);
    bounds.size = box.getSize(new THREE.Vector3());
    bounds.center = box.getCenter(new THREE.Vector3());
    bounds.radius = box.getBoundingSphere(new THREE.Sphere()).radius;

    ground.scale.setScalar(bounds.radius * 12);

    // Shadow camera covers the model.
    const r = bounds.radius * 1.2;
    Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.5, far: r * 6 });
    sun.shadow.camera.updateProjectionMatrix();

    camera.near = Math.max(0.05, bounds.radius / 2000);
    camera.far = bounds.radius * 40;
    camera.updateProjectionMatrix();
    orbit.minDistance = bounds.radius * 0.15;
    orbit.maxDistance = bounds.radius * 5;
    resetOrbitView();
  }

  function resetOrbitView() {
    const d = bounds.radius * 2.1;
    orbit.target.set(0, bounds.size.y * 0.3, 0);
    camera.position.set(d * 0.75, bounds.size.y * 0.55 + d * 0.3, d * 0.85);
    orbit.update();
  }

  function addLamps() {
    lamps.clear();
    const { size, center } = bounds;
    const spots = [
      [0, size.y * 0.35, 0],
      [0, size.y * 0.15, size.z * 0.3],
      [-size.x * 0.25, size.y * 0.15, -size.z * 0.2],
      [size.x * 0.25, size.y * 0.15, -size.z * 0.2],
    ];
    for (const [x, y, z] of spots) {
      const l = new THREE.PointLight(0xffb866, 0, bounds.radius * 1.2, 1.6);
      l.userData.base = bounds.radius * 1.5;
      l.position.set(center.x + x, y, center.z + z);
      lamps.add(l);
    }
  }

  async function loadModel() {
    const loader = new GLTFLoader();
    const draco = new DRACOLoader();
    draco.setDecoderPath("https://www.gstatic.com/draco/versioned/decoders/1.5.7/");
    loader.setDRACOLoader(draco);

    let usedPlaceholder = false;
    try {
      // Vite returns index.html for missing files, so check the type first.
      const head = await fetch(MODEL_URL, { method: "HEAD" });
      const type = head.headers.get("content-type") || "";
      if (!head.ok || type.includes("text/html")) throw new Error("no model");
      const gltf = await loader.loadAsync(MODEL_URL, (e) => {
        if (e.total) loadingText.textContent = `Loading model… ${Math.round((e.loaded / e.total) * 100)}%`;
      });
      model = gltf.scene;
    } catch (err) {
      if (err.message !== "no model") console.warn("Could not load mosque.glb, using placeholder.", err);
      model = buildPlaceholderMosque();
      usedPlaceholder = true;
    }

    model.traverse((o) => {
      if (o.isMesh) {
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    scene.add(model);
    frameModel(model);
    addLamps();
    collidables = [model, ground];
    setLighting(currentLight);
    buildHotspots(usedPlaceholder);

    placeholderBadge.hidden = !usedPlaceholder;
    loadingEl.classList.add("is-done");
  }

  // ---------- Hotspots ----------
  const hotspotEls = [];
  const tmpV = new THREE.Vector3();
  function buildHotspots(isPlaceholder) {
    labelsEl.innerHTML = "";
    hotspotEls.length = 0;
    // Hotspot coordinates were written for the placeholder. Real models
    // still show them, so update src/hotspots.js once the model is in.
    for (const h of hotspots) {
      const el = document.createElement("div");
      el.className = "hotspot";
      el.innerHTML = `<div class="hotspot__dot" role="button" tabindex="0" aria-label="${h.title}"></div>
        <div class="hotspot__card"><strong>${h.title}</strong>${h.text}</div>`;
      el.querySelector(".hotspot__dot").addEventListener("click", (e) => {
        e.stopPropagation();
        const open = el.classList.contains("is-open");
        hotspotEls.forEach((x) => x.el.classList.remove("is-open"));
        if (!open) el.classList.add("is-open");
      });
      labelsEl.appendChild(el);
      hotspotEls.push({ el, pos: new THREE.Vector3(...h.position) });
    }
    if (!isPlaceholder) console.info("[viewer] Real model loaded. Alt+click the model to get hotspot coordinates.");
  }

  function updateHotspots() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const { el, pos } of hotspotEls) {
      tmpV.copy(pos).project(camera);
      const visible = tmpV.z < 1 && Math.abs(tmpV.x) < 1.1 && Math.abs(tmpV.y) < 1.1;
      // In walk mode, only show nearby labels.
      const near = mode !== "walk" || camera.position.distanceTo(pos) < bounds.radius * 0.6;
      el.style.display = visible && near ? "" : "none";
      if (visible) {
        el.style.transform = `translate(-50%, -50%) translate(${((tmpV.x + 1) / 2) * w}px, ${((1 - tmpV.y) / 2) * h}px)`;
      }
    }
  }

  // Alt/Option + click prints a coordinate for hotspots.js
  canvas.addEventListener("click", (e) => {
    if (!e.altKey || !model) return;
    const rect = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = Infinity;
    const hit = raycaster.intersectObject(model, true)[0];
    if (hit) {
      const p = hit.point.toArray().map((n) => +n.toFixed(2));
      console.log(`position: [${p.join(", ")}],`);
    }
  });

  // ---------- Modes ----------
  function setMode(next) {
    if (next === mode) return;
    if (mode === "walk") {
      walk.unlock();
      walkHint.hidden = true;
      if (savedOrbit) {
        camera.position.copy(savedOrbit.pos);
        orbit.target.copy(savedOrbit.target);
      }
      camera.near = Math.max(0.05, bounds.radius / 2000);
      camera.updateProjectionMatrix();
    }
    mode = next;
    orbit.enabled = mode !== "walk";
    orbit.autoRotate = mode === "spin";

    if (mode === "walk") {
      savedOrbit = { pos: camera.position.clone(), target: orbit.target.clone() };
      // Start outside the entrance (+Z), facing the building.
      const startZ = bounds.center.z + bounds.size.z / 2 + 6;
      camera.position.set(bounds.center.x, EYE_HEIGHT, startZ);
      camera.near = 0.05;
      camera.updateProjectionMatrix();
      camera.lookAt(bounds.center.x, EYE_HEIGHT + 1.5, bounds.center.z);
      walkHint.hidden = false;
    }
    orbit.update();
  }

  canvas.addEventListener("pointerdown", (e) => {
    if (mode === "walk" && !walk.isLocked && !e.altKey) walk.lock();
  });
  walk.addEventListener("lock", () => (walkHint.hidden = true));
  walk.addEventListener("unlock", () => {
    keys.clear();
    if (mode === "walk") walkHint.hidden = false;
  });

  window.addEventListener("keydown", (e) => {
    if (mode !== "walk" || !walk.isLocked) return;
    keys.add(e.code);
    if (e.code.startsWith("Arrow") || e.code === "Space") e.preventDefault();
  });
  window.addEventListener("keyup", (e) => keys.delete(e.code));

  const fwd = new THREE.Vector3(), right = new THREE.Vector3(), move = new THREE.Vector3();
  const down = new THREE.Vector3(0, -1, 0);
  function updateWalk(dt) {
    if (!walk.isLocked) return;
    move.set(0, 0, 0);
    camera.getWorldDirection(fwd);
    fwd.y = 0;
    fwd.normalize();
    right.crossVectors(fwd, camera.up).normalize();
    if (keys.has("KeyW") || keys.has("ArrowUp")) move.add(fwd);
    if (keys.has("KeyS") || keys.has("ArrowDown")) move.sub(fwd);
    if (keys.has("KeyD") || keys.has("ArrowRight")) move.add(right);
    if (keys.has("KeyA") || keys.has("ArrowLeft")) move.sub(right);
    if (move.lengthSq() === 0) return;
    move.normalize();
    const speed = WALK_SPEED * (keys.has("ShiftLeft") || keys.has("ShiftRight") ? RUN_MULT : 1);
    const step = speed * dt;

    // Simple collision: don't walk into walls (check at knee and chest height).
    for (const h of [0.5, 1.2]) {
      const origin = camera.position.clone();
      origin.y = camera.position.y - EYE_HEIGHT + h;
      raycaster.set(origin, move);
      raycaster.far = step + 0.4;
      if (raycaster.intersectObjects(collidables, true).length) return;
    }
    camera.position.addScaledVector(move, step);

    // Follow the floor (steps, platforms): find surface below.
    raycaster.set(camera.position.clone().add(new THREE.Vector3(0, 0.6, 0)), down);
    raycaster.far = 20;
    const floor = raycaster.intersectObjects(collidables, true)[0];
    const targetY = (floor ? floor.point.y : 0) + EYE_HEIGHT;
    camera.position.y += (targetY - camera.position.y) * Math.min(1, dt * 12);
  }

  // ---------- UI wiring ----------
  let currentLight = "day";
  root.querySelectorAll("[data-mode]").forEach((btn) =>
    btn.addEventListener("click", () => {
      root.querySelectorAll("[data-mode]").forEach((b) => b.classList.toggle("is-active", b === btn));
      setMode(btn.dataset.mode);
    })
  );
  root.querySelectorAll("[data-light]").forEach((btn) =>
    btn.addEventListener("click", () => {
      root.querySelectorAll("[data-light]").forEach((b) => b.classList.toggle("is-active", b === btn));
      currentLight = btn.dataset.light;
      setLighting(currentLight);
    })
  );
  const labelsBtn = root.querySelector("#btn-labels");
  labelsBtn.addEventListener("click", () => {
    const on = labelsBtn.getAttribute("aria-pressed") !== "true";
    labelsBtn.setAttribute("aria-pressed", String(on));
    labelsEl.classList.toggle("is-hidden", !on);
  });
  root.querySelector("#btn-fullscreen").addEventListener("click", () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.requestFullscreen?.();
  });

  // ---------- Resize & loop ----------
  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(resize).observe(canvas);

  function tick() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.1);
    if (mode === "walk") updateWalk(dt);
    else orbit.update();
    renderer.render(scene, camera);
    updateHotspots();
    requestAnimationFrame(tick);
  }

  // Only render while the viewer is on screen.
  new IntersectionObserver(([entry]) => {
    const wasRunning = running;
    running = entry.isIntersecting;
    if (running && !wasRunning) {
      clock.getDelta();
      requestAnimationFrame(tick);
    }
  }).observe(root);

  setLighting(currentLight);
  resize();
  loadModel();
}
