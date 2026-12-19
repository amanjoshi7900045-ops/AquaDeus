import '@fontsource/space-grotesk/400.css';
import '@fontsource/space-grotesk/500.css';
import '@fontsource/space-grotesk/600.css';
import '@fontsource/space-grotesk/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './styles.css';

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildRov } from './buildRov.js';
import { COMPONENTS, COMPONENT_BY_ID, VIEWS, SPECS } from './data.js';

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => Array.from(root.querySelectorAll(selector));

const EYE_ON = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.2 12s3.6-6.8 9.8-6.8S21.8 12 21.8 12s-3.6 6.8-9.8 6.8S2.2 12 2.2 12Z"/><circle cx="12" cy="12" r="2.9"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.2 3.2 20.8 20.8"/><path d="M10.5 5.3c.5-.1 1-.1 1.5-.1 6.2 0 9.8 6.8 9.8 6.8a18 18 0 0 1-3.2 4.1M6.2 6.8A17.4 17.4 0 0 0 2.2 12s3.6 6.8 9.8 6.8c1.5 0 2.8-.3 4-.8"/><path d="M9.8 9.8a3.1 3.1 0 0 0 4.4 4.4"/></svg>`;

// Label definitions. Anchor points live inside the 3D assembly groups.
const ALL_VIEWS = ['iso', 'front', 'rear', 'left', 'right', 'top'];
// Parts that stay visible with the solid hull in place. All other parts sit inside
// the torpedo hull and are shown with Cutaway or by hiding the hull.
const OPEN_VIEW_IDS = ['hull', 'thruster-left', 'thruster-right', 'tether'];
const isEnclosedPart = (id) => !OPEN_VIEW_IDS.includes(id);

const LABEL_DEFS = [
  { id: 'hull', text: 'TORPEDO HULL', views: ALL_VIEWS },
  { id: 'thruster-vertical', text: 'VERTICAL TUNNEL', views: ALL_VIEWS },
  { id: 'thruster-right', text: 'STERN THRUSTERS', views: ['iso', 'rear', 'left', 'right'] },
  { id: 'camera', text: 'CAMERA', views: ['iso', 'front', 'left', 'right', 'top'] },
  { id: 'tether', text: 'TETHER + CLAMP', views: ['iso', 'rear', 'left', 'right', 'top'] },
  { id: 'enclosure', text: 'ELECTRONICS BAY', views: ALL_VIEWS, interior: true },
  { id: 'buoyancy', text: 'BUOYANCY', views: ALL_VIEWS, interior: true },
  { id: 'ballast', text: 'BALLAST', views: ['iso', 'front', 'rear', 'left', 'right'], interior: true },
  { id: 'frame', text: 'INTERNAL CHASSIS', views: ALL_VIEWS, interior: true }
];

// Straight-line explode offsets. Each assembly keeps its original orientation.
// Laid out as a parts diagram so all eleven assemblies stay readable in the
// isometric view, including in the narrow preview pane.
const EXPLODE_OFFSETS = {
  hull: new THREE.Vector3(-0.52, 1.14, 0.21),
  frame: new THREE.Vector3(0.1, -1.04, 0.75),
  'thruster-left': new THREE.Vector3(-1.73, -1.18, 2.22),
  'thruster-right': new THREE.Vector3(-0.42, -0.87, 1.42),
  'thruster-vertical': new THREE.Vector3(1.97, -0.63, -1.23),
  enclosure: new THREE.Vector3(0.97, 1.43, -1.46),
  internals: new THREE.Vector3(1.73, 1.48, -1.68),
  camera: new THREE.Vector3(1.37, 0.92, -1.13),
  buoyancy: new THREE.Vector3(-1.45, 0.34, 2.51),
  ballast: new THREE.Vector3(0.58, -0.8, -0.17),
  tether: new THREE.Vector3(-1.56, 0.45, 1.43)
};

const state = {
  selectedId: 'hull',
  visible: Object.fromEntries(COMPONENTS.map((c) => [c.id, true])),
  labels: true,
  cutaway: false,
  exploded: false,
  spinProps: false,
  view: 'iso'
};

const dom = {
  partList: $('#partList'),
  showAllBtn: $('#showAllBtn'),
  inspector: $('#inspector'),
  specList: $('#specList'),
  labels: $('#labels'),
  viewState: $('#viewState'),
  loading: $('#loading'),
  loaderTitle: $('#loaderTitle'),
  loaderText: $('#loaderText'),
  viewportShell: $('#viewportShell'),
  viewport: $('#viewport')
};

let renderer;
let scene;
let camera;
let controls;
let rov;
let basePositions = {};
let floorObjects = [];
let selectionBox;
let labelElements = new Map();
let explodeFactor = 0;
let cutFactor = 0;
let explodeAnim = null;
let cutAnim = null;
let spinBlend = 0;
let cameraTween = null;
let orbitStart = null;
let loaderHidden = false;
let sceneReady = false;
let lastFrameTime = 0;
let reduceMotion = false;

const raycaster = new THREE.Raycaster();
const pointerNdc = new THREE.Vector2();
let pointerDown = null;

// -----------------------------------------------------------------------------
// UI: assembly list, inspector, specifications
// -----------------------------------------------------------------------------
function renderPartList() {
  dom.partList.innerHTML = COMPONENTS.map(
    (c) => `
      <div class="part-row" data-row="${c.id}">
        <button type="button" class="part-main" data-select="${c.id}" aria-pressed="false">
          <span class="part-swatch" style="background:${c.swatch}" aria-hidden="true"></span>
          <span class="part-copy">
            <span class="part-name">${c.short}</span>
            <span class="part-meta">${c.meta}</span>
          </span>
        </button>
        <button type="button" class="eye-btn" data-visibility="${c.id}" aria-pressed="true" aria-label="Hide ${c.name}" title="Hide ${c.name}">${EYE_ON}</button>
      </div>`
  ).join('');
  updatePartListState();
}

function updatePartListState() {
  for (const row of $$('.part-row', dom.partList)) {
    const id = row.dataset.row;
    const comp = COMPONENT_BY_ID[id];
    const visible = Boolean(state.visible[id]);
    const active = state.selectedId === id;
    row.classList.toggle('is-active', active);
    row.classList.toggle('is-hidden', !visible);
    const main = $('.part-main', row);
    main.setAttribute('aria-pressed', String(active));
    const eye = $('.eye-btn', row);
    eye.setAttribute('aria-pressed', String(visible));
    eye.setAttribute('aria-label', `${visible ? 'Hide' : 'Show'} ${comp.name}`);
    eye.title = `${visible ? 'Hide' : 'Show'} ${comp.name}`;
    eye.innerHTML = visible ? EYE_ON : EYE_OFF;
  }
  dom.showAllBtn.disabled = COMPONENTS.every((c) => state.visible[c.id]);
}

function renderInspector() {
  const c = COMPONENT_BY_ID[state.selectedId];
  const total = String(COMPONENTS.length).padStart(2, '0');
  const showCutawayHint = isEnclosedPart(c.id) && !state.cutaway && state.visible.hull;

  dom.inspector.innerHTML = `
    <div class="inspector-top">
      <span class="eyebrow">Component dossier</span>
      <span class="inspector-index"><strong>${c.index}</strong> / ${total}</span>
    </div>
    <div class="inspector-title-row">
      <h2>${c.name}</h2>
    </div>
    <span class="tag">Provisional concept</span>
    <p class="inspector-lead">${c.function}</p>
    ${
      showCutawayHint
        ? `<div class="inspector-hint">
             <p>This part sits inside the torpedo hull. Turn on Cutaway to see it in place.</p>
             <button type="button" class="inline-action" data-action="cutaway">Enable cutaway</button>
           </div>`
        : ''
    }
    <dl class="fact-list">
      <div class="fact"><dt>Approx. size</dt><dd>${c.dimensions}</dd></div>
      <div class="fact"><dt>Material</dt><dd>${c.material}</dd></div>
      <div class="fact"><dt>Mounting</dt><dd>${c.mounting}</dd></div>
    </dl>
    <div class="note-card">
      <span>Design note</span>
      <p>${c.note}</p>
    </div>`;
}

function renderSpecs() {
  dom.specList.innerHTML = SPECS.map(
    (s) => `
      <div class="spec-row${s.alert ? ' is-alert' : ''}">
        <span class="spec-label">${s.label}</span>
        <span class="spec-value">${s.value}</span>
        <span class="spec-note">${s.note}</span>
      </div>`
  ).join('');
}

function updateFlagUI() {
  for (const btn of $$('.toggle-chip[data-flag]')) {
    const key = btn.dataset.flag;
    const value = key === 'labels' ? state.labels : key === 'cutaway' ? state.cutaway : state.spinProps;
    btn.setAttribute('aria-pressed', String(Boolean(value)));
  }
  dom.labels.classList.toggle('is-hidden', !state.labels);
}

function updateExplodeUI() {
  for (const btn of $$('.seg-btn[data-explode]')) {
    const value = btn.dataset.explode === '1';
    btn.setAttribute('aria-pressed', String(value === state.exploded));
  }
  updateViewStateText();
}

function updateViewStateText() {
  const viewName = state.view ? VIEWS[state.view].title.toUpperCase() : 'FREE ORBIT';
  dom.viewState.textContent = `${viewName} · ${state.exploded ? 'EXPLODED' : 'ASSEMBLED'}`;
}

function updateViewUI() {
  for (const btn of $$('.view-btn[data-view]')) {
    btn.setAttribute('aria-pressed', String(state.view === btn.dataset.view));
  }
  updateViewStateText();
}

function updateLabelSelection() {
  for (const [id, el] of labelElements) {
    const active = id === state.selectedId;
    el.classList.toggle('is-active', active);
    el.setAttribute('aria-pressed', String(active));
  }
}

function selectComponent(id) {
  if (!COMPONENT_BY_ID[id]) return;
  state.selectedId = id;
  updatePartListState();
  renderInspector();
  updateLabelSelection();
}

function toggleVisibility(id) {
  if (!COMPONENT_BY_ID[id]) return;
  state.visible[id] = !state.visible[id];
  if (rov) rov.groups[id].visible = state.visible[id];
  updatePartListState();
  renderInspector();
}

function showAllComponents() {
  for (const c of COMPONENTS) {
    state.visible[c.id] = true;
    if (rov) rov.groups[c.id].visible = true;
  }
  updatePartListState();
  renderInspector();
}

function setCutaway(value) {
  state.cutaway = Boolean(value);
  if (sceneReady) {
    cutAnim = {
      from: cutFactor,
      to: state.cutaway ? 1 : 0,
      start: performance.now(),
      duration: reduceMotion ? 1 : 620
    };
  }
  updateFlagUI();
  renderInspector();
}

function setLabels(value) {
  state.labels = Boolean(value);
  updateFlagUI();
}

function setSpinProps(value) {
  state.spinProps = Boolean(value);
  updateFlagUI();
}

function setExploded(value) {
  state.exploded = Boolean(value);
  if (sceneReady) {
    explodeAnim = {
      from: explodeFactor,
      to: state.exploded ? 1 : 0,
      start: performance.now(),
      duration: reduceMotion ? 1 : 720
    };
    // When a preset view is active, pull back with the parts so the whole stack stays in frame.
    if (state.view) {
      animateCameraTo(getViewPose(state.view, state.exploded ? 1 : 0), reduceMotion ? 1 : 760, easeInOutCubic);
    }
  }
  updateExplodeUI();
}

// -----------------------------------------------------------------------------
// Scene setup
// -----------------------------------------------------------------------------
function makeFloor() {
  const floorY = -0.614;

  const padMat = new THREE.MeshStandardMaterial({
    color: 0x0b141d,
    roughness: 0.78,
    metalness: 0.32,
    transparent: true,
    opacity: 0.84,
    depthWrite: false
  });
  const pad = new THREE.Mesh(new THREE.CircleGeometry(2.9, 128), padMat);
  pad.rotation.x = -Math.PI / 2;
  pad.position.y = floorY - 0.003;
  pad.receiveShadow = true;
  scene.add(pad);

  const shadowMat = new THREE.ShadowMaterial({ opacity: 0.42 });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(18, 18), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = floorY;
  shadow.receiveShadow = true;
  scene.add(shadow);

  const grid = new THREE.GridHelper(18, 36, 0x2d5065, 0x162834);
  grid.position.y = floorY + 0.001;
  grid.material.transparent = true;
  grid.material.opacity = 0.56;
  grid.material.depthWrite = false;
  scene.add(grid);

  // Technical reference rings and tick marks around the pad.
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0x4a819d,
    transparent: true,
    opacity: 0.5,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false
  });
  const ringA = new THREE.Mesh(new THREE.RingGeometry(2.895, 2.905, 160), ringMat);
  ringA.rotation.x = -Math.PI / 2;
  ringA.position.y = floorY + 0.002;
  scene.add(ringA);

  const ringB = new THREE.Mesh(
    new THREE.RingGeometry(3.3, 3.307, 160),
    new THREE.MeshBasicMaterial({
      color: 0x315a70,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false
    })
  );
  ringB.rotation.x = -Math.PI / 2;
  ringB.position.y = floorY + 0.002;
  scene.add(ringB);

  const tickPositions = [];
  for (let i = 0; i < 72; i++) {
    const a = (i / 72) * Math.PI * 2;
    const major = i % 6 === 0;
    const r0 = 2.95;
    const r1 = major ? 3.14 : 3.04;
    tickPositions.push(Math.cos(a) * r0, 0, Math.sin(a) * r0, Math.cos(a) * r1, 0, Math.sin(a) * r1);
  }
  const tickGeo = new THREE.BufferGeometry();
  tickGeo.setAttribute('position', new THREE.Float32BufferAttribute(tickPositions, 3));
  const ticks = new THREE.LineSegments(
    tickGeo,
    new THREE.LineBasicMaterial({ color: 0x497b96, transparent: true, opacity: 0.52, depthWrite: false, toneMapped: false })
  );
  ticks.position.y = floorY + 0.002;
  scene.add(ticks);
  return [pad, shadow, grid, ringA, ringB, ticks];
}

function initScene() {
  reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  dom.viewport.appendChild(renderer.domElement);
  renderer.domElement.setAttribute('role', 'img');
  renderer.domElement.setAttribute('aria-label', 'Interactive 3D model of the AquaDeus ROV. Drag to orbit, scroll to zoom, right-drag to pan.');

  scene = new THREE.Scene();
  scene.background = null;

  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new RoomEnvironment();
  const envTarget = pmrem.fromScene(envScene, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.86;
  envScene.dispose?.();
  pmrem.dispose();

  camera = new THREE.PerspectiveCamera(34, 1, 0.04, 90);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.085;
  controls.enablePan = true;
  controls.screenSpacePanning = true;
  controls.enableZoom = true;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.85;
  controls.panSpeed = 0.72;
  controls.minDistance = 1.45;
  controls.maxDistance = 14;
  controls.minPolarAngle = 0.04;
  controls.maxPolarAngle = Math.PI * 0.497;

  // Lighting: warm key, cool rim and a gentle fill.
  scene.add(new THREE.HemisphereLight(0xa8d9f5, 0x0b1219, 0.48));

  const keyLight = new THREE.DirectionalLight(0xfff1df, 2.65);
  keyLight.position.set(3.8, 5.6, 4.4);
  keyLight.target.position.set(-0.2, 0, 0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -3.4;
  keyLight.shadow.camera.right = 3.4;
  keyLight.shadow.camera.top = 3.4;
  keyLight.shadow.camera.bottom = -3.4;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 18;
  keyLight.shadow.bias = -0.0003;
  keyLight.shadow.normalBias = 0.02;
  keyLight.shadow.radius = 3;
  scene.add(keyLight, keyLight.target);

  const rimLight = new THREE.DirectionalLight(0x67ccff, 2.35);
  rimLight.position.set(-4.2, 2.7, -4.2);
  rimLight.target.position.set(0, 0, 0);
  scene.add(rimLight, rimLight.target);

  const fillLight = new THREE.DirectionalLight(0x86b4d5, 0.72);
  fillLight.position.set(0.5, -2.8, 4.5);
  fillLight.target.position.set(0, 0, 0);
  scene.add(fillLight, fillLight.target);

  const rearWarm = new THREE.DirectionalLight(0xffc58c, 0.55);
  rearWarm.position.set(-3.5, -1.2, 3.2);
  scene.add(rearWarm);

  floorObjects = makeFloor();

  rov = buildRov();
  scene.add(rov.root);

  basePositions = {};
  for (const [id, group] of Object.entries(rov.groups)) {
    basePositions[id] = group.position.clone();
    group.traverse((obj) => {
      if (obj.isMesh) {
        obj.castShadow = !obj.userData.decal;
        obj.receiveShadow = true;
      }
    });
  }

  // Selection bounding box.
  selectionBox = new THREE.Box3Helper(new THREE.Box3(), 0x62dcff);
  selectionBox.material.depthTest = false;
  selectionBox.material.transparent = true;
  selectionBox.material.opacity = 0.72;
  selectionBox.material.toneMapped = false;
  selectionBox.renderOrder = 30;
  selectionBox.visible = false;
  scene.add(selectionBox);

  // Orbit state tracking, so manual movement clears the active camera preset.
  controls.addEventListener('start', () => {
    orbitStart = { pos: camera.position.clone(), target: controls.target.clone() };
    cameraTween = null;
    dom.viewport.classList.add('is-grabbing');
  });
  controls.addEventListener('end', () => {
    dom.viewport.classList.remove('is-grabbing');
    if (orbitStart) {
      const moved =
        camera.position.distanceTo(orbitStart.pos) > 0.004 || controls.target.distanceTo(orbitStart.target) > 0.004;
      if (moved && state.view !== null) {
        state.view = null;
        updateViewUI();
      }
    }
    orbitStart = null;
  });

  // Native canvas selection: a short click without drag picks a component.
  renderer.domElement.addEventListener('pointerdown', (event) => {
    pointerDown = { x: event.clientX, y: event.clientY, t: performance.now() };
  });
  renderer.domElement.addEventListener('pointerup', (event) => {
    if (!pointerDown) return;
    const dx = event.clientX - pointerDown.x;
    const dy = event.clientY - pointerDown.y;
    const elapsed = performance.now() - pointerDown.t;
    pointerDown = null;
    if (Math.hypot(dx, dy) > 5 || elapsed > 420) return;
    pickAt(event.clientX, event.clientY);
  });
  renderer.domElement.addEventListener('pointercancel', () => {
    pointerDown = null;
  });

  const resizeObserver = new ResizeObserver(resizeViewport);
  resizeObserver.observe(dom.viewport);
  window.addEventListener('resize', resizeViewport);

  resizeViewport();
  setView('iso', true);

  sceneReady = true;
  lastFrameTime = performance.now();
  requestAnimationFrame(animate);
}

function resizeViewport() {
  if (!renderer || !camera) return;
  const w = dom.viewport.clientWidth;
  const h = dom.viewport.clientHeight;
  if (!w || !h) return;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

// -----------------------------------------------------------------------------
// Camera views and zoom
// -----------------------------------------------------------------------------
function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - t, 3);
}

function animateCameraTo(pose, duration = 720, ease = easeInOutCubic) {
  if (!camera || !controls) return;
  if (reduceMotion || duration <= 1) {
    cameraTween = null;
    camera.position.copy(pose.position);
    controls.target.copy(pose.target);
    camera.lookAt(pose.target);
    controls.enabled = true;
    controls.update();
    return;
  }
  cameraTween = {
    fromPos: camera.position.clone(),
    toPos: pose.position,
    fromTarget: controls.target.clone(),
    toTarget: pose.target,
    start: performance.now(),
    duration,
    ease
  };
  controls.enabled = false;
}

function getViewPose(name, factor = state.exploded ? 1 : 0) {
  const view = VIEWS[name];
  const baseTarget = new THREE.Vector3(...view.target);
  const basePos = new THREE.Vector3(...view.position);
  const target = baseTarget.clone();
  const offset = basePos.clone().sub(baseTarget);
  const aspect = camera.aspect || 1;

  let aspectScale = 1;
  if (name === 'iso') {
    const snug = aspect < 0.85 ? 1.26 : 1.06;
    aspectScale = Math.max(1, Math.min(1.95, snug / Math.max(aspect, 0.5)));
  } else if (name === 'top') {
    aspectScale = Math.max(1, Math.min(1.55, 0.96 / Math.max(aspect, 0.5)));
  } else {
    aspectScale = Math.max(1, Math.min(1.35, 0.86 / Math.max(aspect, 0.5)));
  }

  if (factor > 0.001) {
    // Exploded view uses its own framing so the parts diagram fits the viewport.
    target.set(-0.08, 0.79, 0);
    offset.multiplyScalar(2.4 * Math.max(1, 1.1 / Math.max(aspect, 0.5)));
  } else {
    offset.multiplyScalar(aspectScale);
  }
  return { position: target.clone().add(offset), target };
}

function setView(name, immediate = false) {
  if (!VIEWS[name] || !camera || !controls) return;
  const pose = getViewPose(name);
  state.view = name;
  updateViewUI();

  if (immediate) {
    cameraTween = null;
    camera.position.copy(pose.position);
    controls.target.copy(pose.target);
    camera.lookAt(pose.target);
    controls.enabled = true;
    controls.update();
    return;
  }

  animateCameraTo(pose, 720, easeInOutCubic);
}

function zoomBy(factor) {
  if (!camera || !controls) return;
  const fromTarget = controls.target.clone();
  const offset = camera.position.clone().sub(fromTarget);
  const distance = THREE.MathUtils.clamp(offset.length() * factor, controls.minDistance, controls.maxDistance);
  const toPos = fromTarget.clone().add(offset.setLength(distance));

  if (reduceMotion) {
    camera.position.copy(toPos);
    controls.update();
    return;
  }

  cameraTween = {
    fromPos: camera.position.clone(),
    toPos,
    fromTarget,
    toTarget: fromTarget.clone(),
    start: performance.now(),
    duration: 240,
    ease: easeOutCubic
  };
  controls.enabled = false;
}

// -----------------------------------------------------------------------------
// Labels in the viewport
// -----------------------------------------------------------------------------
function buildLabelElements() {
  dom.labels.innerHTML = '';
  labelElements.clear();
  for (const def of LABEL_DEFS) {
    const comp = COMPONENT_BY_ID[def.id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'scene-label';
    btn.dataset.labelFor = def.id;
    btn.setAttribute('aria-label', `Select ${comp.name}`);
    btn.setAttribute('aria-pressed', 'false');
    btn.innerHTML = `<span class="scene-label__dot" aria-hidden="true"></span><span class="scene-label__line" aria-hidden="true"></span><span class="scene-label__text">${def.text}</span>`;
    btn.addEventListener('click', () => selectComponent(def.id));
    dom.labels.appendChild(btn);
    labelElements.set(def.id, btn);
  }
  updateLabelSelection();
}

const labelWorld = new THREE.Vector3();
const labelProjected = new THREE.Vector3();

function updateLabels() {
  // Labels pause while parts are separated so the exploded view stays readable.
  if (!state.labels || !rov || !camera || explodeFactor > 0.12) return;
  const vw = dom.viewport.clientWidth;
  const vh = dom.viewport.clientHeight;
  if (!vw || !vh) return;

  // Screen-space boxes that are already taken. On wider layouts the zoom buttons are a keep-out zone.
  const placed = [];
  if (vw > 700) placed.push({ l: vw - 62, t: vh * 0.5 - 56, r: vw, b: vh * 0.5 + 56 });
  const ordered = [...LABEL_DEFS].sort(
    (a, b) => Number(b.id === state.selectedId) - Number(a.id === state.selectedId)
  );

  for (const def of ordered) {
    const el = labelElements.get(def.id);
    const anchor = rov.anchors[def.id];
    const group = rov.groups[def.id];
    if (!el || !anchor || !group) continue;

    // Each preset only shows callouts that can be seen from that side. Free orbit shows all.
    const viewAllows = !state.view || def.views.includes(state.view);
    const hiddenByHull = def.interior && state.visible.hull && cutFactor < 0.45;
    if (!group.visible || !viewAllows || hiddenByHull) {
      el.style.display = 'none';
      continue;
    }

    anchor.getWorldPosition(labelWorld);
    labelProjected.copy(labelWorld).project(camera);
    const sx = (labelProjected.x * 0.5 + 0.5) * vw;
    const sy = (-labelProjected.y * 0.5 + 0.5) * vh;
    const offscreen =
      labelProjected.z < -1 ||
      labelProjected.z > 1 ||
      sx < 34 ||
      sx > vw - 34 ||
      sy < 74 ||
      sy > vh - 82;

    if (offscreen) {
      el.style.display = 'none';
      continue;
    }

    const flip = sx > vw * 0.63;
    el.style.display = 'flex';
    el.classList.toggle('is-flipped', flip);
    el.style.transform = flip
      ? `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(calc(-100% + 4px), -50%)`
      : `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-4px, -50%)`;

    // Collision check: the selected part keeps its callout; lower-priority callouts hide.
    const lw = el.offsetWidth;
    const lh = el.offsetHeight;
    const left = flip ? sx - lw + 4 : sx - 4;
    const top = sy - lh / 2;
    const pad = 5;
    const box = { l: left - pad, t: top - pad, r: left + lw + pad, b: top + lh + pad };
    const collides = placed.some((p) => box.l < p.r && box.r > p.l && box.t < p.b && box.b > p.t);
    if (collides) {
      el.style.display = 'none';
      continue;
    }
    placed.push(box);
  }
}

// -----------------------------------------------------------------------------
// Picking
// -----------------------------------------------------------------------------
function objectChainVisible(obj) {
  let node = obj;
  while (node) {
    if (node.visible === false) return false;
    node = node.parent;
  }
  return true;
}

function findComponentId(obj) {
  let node = obj;
  while (node) {
    if (node.userData && node.userData.componentId) return node.userData.componentId;
    node = node.parent;
  }
  return null;
}

function pickAt(clientX, clientY) {
  if (!renderer || !camera || !rov) return;
  const rect = renderer.domElement.getBoundingClientRect();
  if (!rect.width || !rect.height) return;
  pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(pointerNdc, camera);

  const hits = raycaster.intersectObject(rov.root, true);
  for (const hit of hits) {
    const obj = hit.object;
    if (!objectChainVisible(obj)) continue;
    // Ghosted enclosure shell must not block the internal electronics.
    if (obj.userData.shell && cutFactor > 0.35) continue;
    const id = findComponentId(obj);
    if (id) {
      selectComponent(id);
      return;
    }
  }
}

// -----------------------------------------------------------------------------
// Frame loop
// -----------------------------------------------------------------------------
const shellBaseSides = new Map();

function updateCutaway(now) {
  if (cutAnim) {
    const raw = Math.min(Math.max((now - cutAnim.start) / cutAnim.duration, 0), 1);
    cutFactor = THREE.MathUtils.lerp(cutAnim.from, cutAnim.to, easeInOutCubic(raw));
    if (raw >= 1) {
      cutFactor = cutAnim.to;
      cutAnim = null;
    }
  }

  for (const entry of rov.shellMaterials) {
    const mat = entry.mat;
    if (!shellBaseSides.has(mat)) {
      shellBaseSides.set(mat, {
        side: mat.side,
        transparent: mat.transparent,
        depthWrite: mat.depthWrite,
        opacity: mat.opacity
      });
    }
    const base = shellBaseSides.get(mat);
    const ghost = cutFactor > 0.002;
    mat.opacity = THREE.MathUtils.lerp(base.opacity, entry.cutOpacity, cutFactor);
    if (mat.transparent !== ghost) {
      mat.transparent = ghost;
      mat.depthWrite = !ghost;
      mat.side = ghost ? THREE.DoubleSide : base.side;
      mat.needsUpdate = true;
    }
  }
}

function updateExploded(now) {
  if (explodeAnim) {
    const raw = Math.min(Math.max((now - explodeAnim.start) / explodeAnim.duration, 0), 1);
    explodeFactor = THREE.MathUtils.lerp(explodeAnim.from, explodeAnim.to, easeInOutCubic(raw));
    if (raw >= 1) {
      explodeFactor = explodeAnim.to;
      explodeAnim = null;
    }
  }

  for (const [id, group] of Object.entries(rov.groups)) {
    group.position.copy(basePositions[id]).addScaledVector(EXPLODE_OFFSETS[id], explodeFactor);
  }
  // The ground pad would cut through parts that move below the vehicle in exploded view.
  for (const obj of floorObjects) obj.visible = explodeFactor < 0.08;
  dom.labels.classList.toggle('is-suppressed', explodeFactor > 0.12);
}

function updateSelectionBox() {
  if (!selectionBox) return;
  const group = rov.groups[state.selectedId];
  let show = Boolean(group) && group.visible;

  // Parts inside the sealed hull do not get a selection box while the hull is solid.
  if (isEnclosedPart(state.selectedId) && cutFactor < 0.35 && state.visible.hull) show = false;

  if (!show) {
    selectionBox.visible = false;
    return;
  }
  const box = selectionBox.box;
  box.setFromObject(group);
  if (box.isEmpty()) {
    selectionBox.visible = false;
    return;
  }
  box.expandByScalar(0.008);
  selectionBox.visible = true;
}

function updatePropellers(dt) {
  spinBlend = THREE.MathUtils.damp(spinBlend, state.spinProps ? 1 : 0, 5, dt);
  if (Math.abs(spinBlend - (state.spinProps ? 1 : 0)) < 0.001) spinBlend = state.spinProps ? 1 : 0;
  for (const prop of rov.props) {
    prop.group.rotation.x += prop.speed * spinBlend * dt;
  }
}

function animate(now) {
  requestAnimationFrame(animate);
  if (!sceneReady) return;

  const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.05);
  lastFrameTime = now;

  updateExploded(now);
  updateCutaway(now);
  updatePropellers(dt);
  updateSelectionBox();

  if (cameraTween) {
    const raw = Math.min((now - cameraTween.start) / cameraTween.duration, 1);
    const k = cameraTween.ease(raw);
    camera.position.lerpVectors(cameraTween.fromPos, cameraTween.toPos, k);
    controls.target.lerpVectors(cameraTween.fromTarget, cameraTween.toTarget, k);
    camera.lookAt(controls.target);
    if (raw >= 1) {
      cameraTween = null;
      controls.enabled = true;
      controls.update();
    }
  } else {
    controls.update();
  }

  updateLabels();
  renderer.render(scene, camera);

  // Hide the loader after two rendered frames so the first paint is never blank.
  if (!loaderHidden) {
    animate._frames = (animate._frames || 0) + 1;
    if (animate._frames >= 2) hideLoader();
  }
}

function hideLoader() {
  if (loaderHidden) return;
  loaderHidden = true;
  dom.loading.classList.add('is-hidden');
  dom.loading.setAttribute('aria-hidden', 'true');
  window.setTimeout(() => {
    if (dom.loading && dom.loading.parentNode) dom.loading.parentNode.removeChild(dom.loading);
  }, 750);
}

function showFatal(message) {
  if (!dom.loading) return;
  dom.loading.classList.remove('is-hidden');
  dom.loading.classList.add('is-error');
  dom.loading.removeAttribute('aria-hidden');
  dom.loaderTitle.textContent = '3D VIEW UNAVAILABLE';
  dom.loaderText.textContent = message;
}

// -----------------------------------------------------------------------------
// Wiring
// -----------------------------------------------------------------------------
function wireUI() {
  dom.partList.addEventListener('click', (event) => {
    const selectBtn = event.target.closest('[data-select]');
    if (selectBtn) {
      selectComponent(selectBtn.dataset.select);
      return;
    }
    const eyeBtn = event.target.closest('[data-visibility]');
    if (eyeBtn) {
      const id = eyeBtn.dataset.visibility;
      toggleVisibility(id);
      // Keep keyboard focus on the same control after the icon update.
      const again = $(`[data-visibility="${id}"]`, dom.partList);
      if (again) again.focus({ preventScroll: true });
    }
  });

  dom.showAllBtn.addEventListener('click', showAllComponents);

  dom.inspector.addEventListener('click', (event) => {
    if (event.target.closest('[data-action="cutaway"]')) {
      setCutaway(true);
    }
  });

  for (const btn of $$('.view-btn[data-view]')) {
    btn.addEventListener('click', () => setView(btn.dataset.view));
  }

  $('#resetCameraBtn').addEventListener('click', () => setView('iso'));

  for (const btn of $$('.seg-btn[data-explode]')) {
    btn.addEventListener('click', () => setExploded(btn.dataset.explode === '1'));
  }

  for (const btn of $$('.toggle-chip[data-flag]')) {
    btn.addEventListener('click', () => {
      const key = btn.dataset.flag;
      if (key === 'labels') setLabels(!state.labels);
      else if (key === 'cutaway') setCutaway(!state.cutaway);
      else if (key === 'spin') setSpinProps(!state.spinProps);
    });
  }

  $('#zoomInBtn').addEventListener('click', () => zoomBy(0.84));
  $('#zoomOutBtn').addEventListener('click', () => zoomBy(1.19));
}

function init() {
  renderPartList();
  renderSpecs();
  renderInspector();
  updateFlagUI();
  updateExplodeUI();
  updateViewUI();
  wireUI();

  try {
    initScene();
  } catch (error) {
    console.error('AquaDeus: 3D viewer failed to start.', error);
    showFatal('WebGL could not start in this browser. Use a current browser and enable hardware acceleration, then reload.');
    return;
  }

  buildLabelElements();

  // Read-only-friendly debug handle for validation and future presentation tooling.
  window.aquadeus = {
    state,
    groups: rov.groups,
    hull: rov.hull,
    hullRadiusAt: rov.hullRadiusAt,
    fairing: rov.fairing,
    fairingAt: rov.fairingAt,
    anchors: rov.anchors,
    scene,
    camera,
    renderer,
    controls,
    setView,
    selectComponent,
    setExploded,
    setCutaway,
    setLabels,
    setSpinProps,
    zoomBy,
    measure() {
      const parts = {};
      const hull = new THREE.Box3();
      for (const [id, group] of Object.entries(rov.groups)) {
        const box = new THREE.Box3().setFromObject(group);
        parts[id] = {
          min: box.min.toArray().map((v) => +v.toFixed(3)),
          max: box.max.toArray().map((v) => +v.toFixed(3)),
          size: box.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(3))
        };
        if (id !== 'tether') hull.union(box);
      }
      return {
        parts,
        hullWithoutTether: {
          min: hull.min.toArray().map((v) => +v.toFixed(3)),
          max: hull.max.toArray().map((v) => +v.toFixed(3)),
          size: hull.getSize(new THREE.Vector3()).toArray().map((v) => +v.toFixed(4))
        }
      };
    },
    propAxes() {
      return rov.props.map((entry) => {
        const center = entry.group.getWorldPosition(new THREE.Vector3());
        const axis = new THREE.Vector3(1, 0, 0)
          .applyQuaternion(entry.group.getWorldQuaternion(new THREE.Quaternion()))
          .normalize();
        return {
          center: center.toArray().map((v) => +v.toFixed(3)),
          axis: axis.toArray().map((v) => +v.toFixed(3)),
          spin: +entry.group.rotation.x.toFixed(4)
        };
      });
    },
    get explodeFactor() {
      return explodeFactor;
    },
    get cutFactor() {
      return cutFactor;
    }
  };
}

init();
