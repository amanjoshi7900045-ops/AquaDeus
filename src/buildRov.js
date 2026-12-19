import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// -----------------------------------------------------------------------------
// AquaDeus ROV — procedural concept model
// Units: 1 unit = 100 mm.  Axes: +X forward, +Y up, +Z starboard (pilot's right).
// Everything below is a provisional engineering assumption for visualisation.
// -----------------------------------------------------------------------------

const PI = Math.PI;
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V3(0, 1, 0);
const AXIS_Z = V3(0, 0, 1);

const FRAME = { hx: 0.86, hz: 0.66, yt: 0.42, yb: -0.45, r: 0.06 };

// Torpedo-style electronics enclosure, in model units (1 unit = 100 mm).
// A round nose cap, a straight cylindrical mid-body and a tapered tail cone give
// a smaller frontal area and a smooth shape in forward motion. The shape is a
// qualitative drag-reduction concept; it is not a CFD result or a tested design.
const FAIRING = {
  noseX: 0.79,
  tailX: -0.15,
  length: 0.94,
  cy: 0.565,
  radius: 0.115,
  tipRadius: 0.028,
  noseLen: 0.12,
  tailLen: 0.31,
  sNose: 0.12 / 0.94,
  sCylEnd: 1 - 0.31 / 0.94
};

// s = 0 at the nose, 1 at the tail. The section is circular, so rz = ry.
function fairingRadii(s) {
  const { radius, tipRadius, sNose, sCylEnd } = FAIRING;
  if (s <= sNose) {
    const u = Math.max(0, 1 - Math.max(0, s) / sNose);
    const f = Math.sqrt(Math.max(0, 1 - u * u));
    return { rz: radius * f, ry: radius * f };
  }
  if (s >= sCylEnd) {
    const u = Math.min(1, (s - sCylEnd) / (1 - sCylEnd));
    const r = tipRadius + (radius - tipRadius) * (0.5 + 0.5 * Math.cos(PI * u));
    return { rz: r, ry: r };
  }
  return { rz: radius, ry: radius };
}

function fairingAt(x) {
  const s = Math.min(1, Math.max(0, (FAIRING.noseX - x) / FAIRING.length));
  return { s, ...fairingRadii(s) };
}

// Smooth skin as a grid around the X axis. 'body' covers the rounded nose cap
// and the cylindrical mid-body up to the tail-cone joint. 'tail' covers the
// tapered tail cone from that joint to the small end opening.
function makeFairingGeometry(part) {
  const { noseX, cy, length, sNose, sCylEnd } = FAIRING;
  const radial = 72;
  const sList = [];
  if (part === 'body') {
    // Denser rings near the rounded nose tip.
    const n = 20;
    for (let i = 1; i <= n; i++) sList.push(sNose * Math.sin((i / n) * (PI / 2)));
    // Straight cylindrical mid-body. Extra rings keep the shoulder transitions clean.
    sList.push(sNose + (sCylEnd - sNose) * 0.02);
    sList.push(sNose + (sCylEnd - sNose) * 0.25);
    sList.push(sNose + (sCylEnd - sNose) * 0.5);
    sList.push(sNose + (sCylEnd - sNose) * 0.75);
    sList.push(sCylEnd);
  } else {
    // Tapered tail cone, from the tail shoulder to the small end opening.
    const n = 32;
    for (let i = 0; i <= n; i++) sList.push(sCylEnd + (1 - sCylEnd) * (i / n));
  }

  const positions = [];
  for (const s of sList) {
    const x = noseX - s * length;
    const { rz, ry } = fairingRadii(s);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * PI * 2;
      positions.push(x, cy + ry * Math.sin(a), rz * Math.cos(a));
    }
  }

  const indices = [];
  for (let i = 0; i < sList.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      indices.push(a, b, c, b, d, c);
    }
  }
  if (part === 'body') {
    const pole = positions.length / 3;
    positions.push(noseX, cy, 0);
    for (let j = 0; j < radial; j++) indices.push(pole, (j + 1) % radial, j);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

// Round band or tube that follows a circular or oval cross-section.
function makeEllipseBand(parent, x, yc, rz, ry, tube, mat, radial = 10, tubular = 96) {
  const pts = [];
  for (let i = 0; i < tubular; i++) {
    const a = (i / tubular) * PI * 2;
    pts.push(V3(x, yc + ry * Math.sin(a), rz * Math.cos(a)));
  }
  const curve = new THREE.CatmullRomCurve3(pts, true, 'centripetal');
  return add(parent, new THREE.TubeGeometry(curve, tubular, tube, radial, true), mat);
}

function std(color, metalness, roughness, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness, roughness, ...extra });
}

function makeMaterials() {
  return {
    frame: std(0x3a454e, 0.84, 0.35),
    frameJoint: std(0x5d6a74, 0.9, 0.28),
    alu: std(0xc7d0d7, 0.9, 0.24),
    aluSatin: std(0x9da9b2, 0.88, 0.34),
    cameraBody: std(0x7d8a94, 0.88, 0.3),
    darkMetal: std(0x222b32, 0.86, 0.4),
    steel: std(0x8a959e, 0.92, 0.24),
    thruster: std(0x142a3e, 0.62, 0.33, { side: THREE.DoubleSide }),
    thrusterInner: std(0x091118, 0.55, 0.52, { side: THREE.DoubleSide }),
    propBlue: std(0x1e659d, 0.82, 0.24),
    rubber: std(0x0b0e12, 0.05, 0.8),
    tether: std(0x10161c, 0.16, 0.56),
    boot: std(0x151b21, 0.2, 0.62),
    ballast: std(0x373f46, 0.82, 0.42),
    foam: new THREE.MeshPhysicalMaterial({
      color: 0xffa11d,
      metalness: 0.0,
      roughness: 0.46,
      clearcoat: 0.16,
      clearcoatRoughness: 0.55
    }),
    glass: new THREE.MeshPhysicalMaterial({
      color: 0x062b4f,
      metalness: 0.35,
      roughness: 0.035,
      clearcoat: 1.0,
      clearcoatRoughness: 0.02,
      transparent: true,
      opacity: 0.94,
      envMapIntensity: 2.3
    }),
    lensBlack: std(0x02070c, 0.3, 0.12),
    pcbGreen: std(0x1d7255, 0.08, 0.5),
    pcbBlue: std(0x1b4f8b, 0.08, 0.5),
    pcbDark: std(0x182027, 0.1, 0.46),
    pcbRed: std(0xa02d2d, 0.1, 0.45),
    chip: std(0x0b0e11, 0.18, 0.42),
    cap: std(0x253646, 0.55, 0.34),
    copper: std(0xb87333, 0.9, 0.28),
    gold: std(0xd8b25e, 0.92, 0.25),
    wireRed: std(0xcb2f2c, 0.05, 0.5),
    wireBlack: std(0x0b0c0e, 0.05, 0.55),
    wireYellow: std(0xe5bd2f, 0.05, 0.48),
    wireBlue: std(0x2b7dbf, 0.05, 0.48),
    wireOrange: std(0xf08a2d, 0.05, 0.48),
    wireWhite: std(0xd7dbdc, 0.05, 0.5),
    // Dedicated fairing-shell materials so the cutaway can fade them only.
    enclosureNose: std(0xa6b2ba, 0.9, 0.25),
    enclosureTail: std(0x84919b, 0.9, 0.28),
    enclosureSeam: std(0x2a343d, 0.8, 0.4),
    enclosureBolt: std(0xbcc6cd, 0.92, 0.23),
    // Outer torpedo hull materials (also registered for the cutaway fade).
    hullBody: std(0x93a2ad, 0.82, 0.33),
    hullSeam: std(0x2a343d, 0.8, 0.4),
    hullBolt: std(0xbcc6cd, 0.92, 0.23),
    tunnelDark: std(0x050a0f, 0.25, 0.55, { side: THREE.DoubleSide })
  };
}

function add(parent, geo, mat, p = [0, 0, 0], r = [0, 0, 0], cast = true, receive = true) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(p[0], p[1], p[2]);
  m.rotation.set(r[0], r[1], r[2]);
  m.castShadow = cast;
  m.receiveShadow = receive;
  parent.add(m);
  return m;
}

function rod(parent, a, b, radius, mat, radial = 18) {
  const A = Array.isArray(a) ? V3(...a) : a;
  const B = Array.isArray(b) ? V3(...b) : b;
  const d = B.clone().sub(A);
  const len = d.length();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radial), mat);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

// Flat bar between two points. Local X = width, local Y = thickness, local Z = length.
function barBetween(parent, a, b, width, thickness, mat) {
  const A = Array.isArray(a) ? V3(...a) : a;
  const B = Array.isArray(b) ? V3(...b) : b;
  const d = B.clone().sub(A);
  const len = d.length();
  const m = new THREE.Mesh(new THREE.BoxGeometry(width, thickness, len), mat);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(AXIS_Z, d.normalize());
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function torusX(parent, x, y, z, R, tube, mat, radial = 12, tubular = 56) {
  return add(parent, new THREE.TorusGeometry(R, tube, radial, tubular), mat, [x, y, z], [0, PI / 2, 0]);
}

function torusY(parent, x, y, z, R, tube, mat, radial = 12, tubular = 56) {
  return add(parent, new THREE.TorusGeometry(R, tube, radial, tubular), mat, [x, y, z], [PI / 2, 0, 0]);
}

function torusZ(parent, x, y, z, R, tube, mat, radial = 12, tubular = 56) {
  return add(parent, new THREE.TorusGeometry(R, tube, radial, tubular), mat, [x, y, z]);
}

let boltHeadGeo;
let washerGeo;

function bolt(parent, p, axis, mat, s = 1) {
  const g = new THREE.Group();
  g.position.set(p[0], p[1], p[2]);
  const a = Array.isArray(axis) ? V3(...axis).normalize() : axis.clone().normalize();
  g.quaternion.setFromUnitVectors(UP, a);

  const washer = new THREE.Mesh(washerGeo, mat);
  washer.scale.setScalar(s);
  washer.position.y = 0.002 * s;
  washer.castShadow = true;
  g.add(washer);

  const head = new THREE.Mesh(boltHeadGeo, mat);
  head.scale.setScalar(s);
  head.position.y = 0.014 * s;
  head.castShadow = true;
  g.add(head);

  parent.add(g);
  return g;
}

function makeDecal(lines, options = {}) {
  const {
    width = 1024,
    height = 200,
    bg = null,
    align = 'left',
    padding = 36,
    fontFamily = 'Arial, Helvetica, sans-serif',
    accent = '#61dcff'
  } = options;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (bg) {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;

  for (const line of lines) {
    const {
      text,
      size = 48,
      weight = 700,
      color = '#ffffff',
      y = height / 2,
      spacing = 2,
      alpha = 1
    } = line;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    ctx.letterSpacing = `${spacing}px`;
    const x = align === 'center' ? width / 2 : align === 'right' ? width - padding : padding;
    ctx.fillText(text, x, y);
    ctx.restore();
  }
  if (options.accentBar) {
    ctx.fillStyle = accent;
    ctx.fillRect(padding, height - 18, options.accentBar, 6);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function decalPlane(parent, tex, w, h, p, r = [0, 0, 0], opts = {}) {
  const mat = new THREE.MeshStandardMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.04,
    roughness: 0.5,
    metalness: opts.metalness ?? 0.15,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -3
  });
  const m = add(parent, new THREE.PlaneGeometry(w, h), mat, p, r, false, false);
  m.userData.decal = true;
  return m;
}

let bladeGeometryCache = null;

function getBladeGeometry(handedness) {
  const key = handedness >= 0 ? 'pos' : 'neg';
  bladeGeometryCache = bladeGeometryCache || {};
  if (bladeGeometryCache[key]) return bladeGeometryCache[key];

  const s = new THREE.Shape();
  s.moveTo(-0.020, 0.028);
  s.quadraticCurveTo(-0.031, 0.078, -0.045, 0.136);
  s.quadraticCurveTo(-0.028, 0.143, -0.022, 0.142);
  s.quadraticCurveTo(0.024, 0.133, 0.039, 0.128);
  s.quadraticCurveTo(0.031, 0.076, 0.020, 0.030);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.010,
    bevelEnabled: true,
    bevelThickness: 0.0025,
    bevelSize: 0.0025,
    bevelSegments: 2,
    curveSegments: 10,
    steps: 1
  });
  geo.translate(0, 0, -0.005);
  // Thickness now runs along local X, radial direction stays local Y.
  geo.rotateY(PI / 2 + (handedness >= 0 ? 0.56 : -0.56));
  geo.computeVertexNormals();
  bladeGeometryCache[key] = geo;
  return geo;
}

// Builds a thruster whose duct axis is local X. Returns the prop group for animation.
function buildThrusterCore(M, handedness = 1) {
  const t = new THREE.Group();
  const ductProfile = [
    [0.142, -0.14],
    [0.142, 0.14],
    [0.17, 0.15],
    [0.183, 0.134],
    [0.183, -0.134],
    [0.17, -0.15],
    [0.142, -0.14]
  ];
  const ductGeo = new THREE.LatheGeometry(
    ductProfile.map(([rr, yy]) => new THREE.Vector2(rr, yy)),
    64
  );
  ductGeo.rotateZ(-PI / 2);
  const duct = add(t, ductGeo, M.thruster);
  duct.name = 'Thruster duct';

  // Coloured lip accents.
  torusX(t, 0.151, 0, 0, 0.173, 0.0065, M.propBlue);
  torusX(t, -0.151, 0, 0, 0.173, 0.0065, M.propBlue);

  // Mounting clamp bands around the duct (outside the propeller sweep).
  torusX(t, -0.172, 0, 0, 0.187, 0.010, M.aluSatin);
  torusX(t, -0.085, 0, 0, 0.187, 0.009, M.aluSatin);
  // Small clamp ears on the bands.
  add(t, new RoundedBoxGeometry(0.038, 0.03, 0.06, 2, 0.006), M.aluSatin, [-0.172, 0.196, 0]);

  // Motor pod behind the duct.
  add(t, new THREE.CapsuleGeometry(0.065, 0.13, 8, 24), M.thruster, [-0.235, 0, 0], [0, 0, -PI / 2]);
  torusX(t, -0.132, 0, 0, 0.0665, 0.006, M.propBlue);
  torusX(t, -0.338, 0, 0, 0.0665, 0.006, M.aluSatin);
  add(t, new THREE.CylinderGeometry(0.034, 0.038, 0.018, 20), M.darkMetal, [-0.365, 0, 0], [0, 0, PI / 2]);

  // Four stator struts from the pod to the duct wall.
  const strutGeo = new THREE.BoxGeometry(0.04, 0.088, 0.011);
  for (let k = 0; k < 4; k++) {
    add(t, strutGeo, M.thruster, [-0.114, 0.105, 0], [k * (PI / 2) + PI / 4, 0, 0]);
  }

  // Shaft and bearing collar.
  rod(t, [-0.11, 0, 0], [-0.06, 0, 0], 0.016, M.steel, 18);
  torusX(t, -0.104, 0, 0, 0.036, 0.007, M.aluSatin);

  // Front protective grille.
  torusX(t, 0.154, 0, 0, 0.058, 0.0045, M.aluSatin, 8, 40);
  torusX(t, 0.154, 0, 0, 0.108, 0.0045, M.aluSatin, 8, 48);
  for (let k = 0; k < 4; k++) {
    add(t, new THREE.BoxGeometry(0.009, 0.115, 0.007), M.aluSatin, [0.154, 0.088, 0], [k * (PI / 2) + PI / 4, 0, 0]);
  }
  add(t, new THREE.CylinderGeometry(0.026, 0.03, 0.016, 20), M.propBlue, [0.154, 0, 0], [0, 0, PI / 2]);

  // Rear guard rings.
  torusX(t, -0.146, 0, 0, 0.112, 0.0045, M.darkMetal, 8, 48);
  for (let k = 0; k < 4; k++) {
    add(t, new THREE.BoxGeometry(0.008, 0.112, 0.007), M.darkMetal, [-0.146, 0.086, 0], [k * (PI / 2) + PI / 4, 0, 0]);
  }

  // Propeller.
  const prop = new THREE.Group();
  prop.position.x = 0.03;
  add(prop, new THREE.CapsuleGeometry(0.039, 0.07, 8, 24), M.propBlue, [-0.004, 0, 0], [0, 0, -PI / 2]);
  add(prop, new THREE.ConeGeometry(0.043, 0.078, 24), M.propBlue, [0.092, 0, 0], [0, 0, -PI / 2]);
  const bladeGeo = getBladeGeometry(handedness);
  for (let k = 0; k < 5; k++) {
    const blade = new THREE.Mesh(bladeGeo, M.propBlue);
    blade.rotation.x = k * ((PI * 2) / 5) + (handedness >= 0 ? 0 : PI / 5);
    blade.castShadow = true;
    blade.receiveShadow = true;
    prop.add(blade);
  }
  t.add(prop);

  return { group: t, prop, handedness };
}

// =============================================================================
// TORPEDO HULL: outer shell that surrounds the whole ROV
// Axis: +X forward, +Y up, +Z starboard. Units: 1 unit = 100 mm.
// =============================================================================
const HULL = {
  cy: -0.08,
  radius: 0.52,
  tailX: -0.72,
  tailRadius: 0.38,
  midA: -0.26,
  midB: 0.48,
  ringX: 1.04,
  ringRadius: 0.35,
  noseX: 1.24,
  noseLen: 0.2,
  tunnelX: 0.22,
  thrusterX: -0.77,
  thrusterZ: 0.185,
  electronicsOffset: [-0.27, -0.295, 0]
};

// Outer radius of the hull at any station x. The nose window is included.
function hullRadiusAt(x) {
  const { cy, radius: R, midA, midB, ringX, ringRadius, noseX, tailX, tailRadius } = HULL;
  if (x >= ringX) {
    const u = Math.min(1, Math.max(0, (x - ringX) / (noseX - ringX)));
    return ringRadius * Math.sqrt(Math.max(0, 1 - u * u));
  }
  if (x >= midB) {
    const u = (x - midB) / (ringX - midB);
    return ringRadius + (R - ringRadius) * (0.5 + 0.5 * Math.cos(PI * u));
  }
  if (x >= midA) return R;
  if (x >= tailX) {
    const u = (midA - x) / (midA - tailX);
    return tailRadius + (R - tailRadius) * (0.5 + 0.5 * Math.cos(PI * u));
  }
  return 0;
}

// -----------------------------------------------------------------------------
// Internal tubular chassis (was the open outer frame in the first concept)
// -----------------------------------------------------------------------------
function buildFrame(g, M) {
  const x0 = -0.5;
  const x1 = 0.36;
  const yT = 0.1;
  const yB = -0.34;
  const zT = 0.26;
  const zB = 0.24;
  const r = 0.022;

  // Four longitudinal rails.
  for (const z of [-zT, zT]) rod(g, [x0, yT, z], [x1, yT, z], r, M.frame, 18);
  for (const z of [-zB, zB]) rod(g, [x0, yB, z], [x1, yB, z], r, M.frame, 18);

  // Hoop stations with cast corner nodes.
  const stations = [x0, -0.04, 0.29, x1];
  for (const x of stations) {
    rod(g, [x, yT, -zT], [x, yT, zT], r * 0.82, M.frame, 16);
    rod(g, [x, yB, -zB], [x, yB, zB], r * 0.82, M.frame, 16);
    for (const s of [-1, 1]) {
      add(g, new THREE.SphereGeometry(0.033, 14, 10), M.frameJoint, [x, yT, s * zT]);
      add(g, new THREE.SphereGeometry(0.031, 14, 10), M.frameJoint, [x, yB, s * zB]);
    }
  }

  // End uprights.
  for (const x of [x0, x1]) {
    for (const s of [-1, 1]) rod(g, [x, yB, s * zB], [x, yT, s * zT], r * 0.85, M.frame, 16);
  }

  // Diagonal X-braces in each bay on both sides.
  for (const [a, b] of [
    [x0, -0.04],
    [-0.04, 0.29],
    [0.29, x1]
  ]) {
    for (const s of [-1, 1]) {
      rod(g, [a, yT, s * zT], [b, yB, s * zB], 0.013, M.frameJoint, 12);
      rod(g, [a, yB, s * zB], [b, yT, s * zT], 0.013, M.frameJoint, 12);
    }
  }

  // Saddle posts under the electronics-bay clamp bands (world x = -0.04 and 0.29).
  for (const x of [-0.04, 0.29]) {
    for (const s of [-1, 1]) {
      add(g, new RoundedBoxGeometry(0.05, 0.018, 0.07, 2, 0.006), M.aluSatin, [x, yT + 0.01, s * 0.13]);
      rod(g, [x, yT + 0.012, s * 0.13], [x, 0.148, s * 0.095], 0.015, M.aluSatin, 14);
    }
  }
}

// -----------------------------------------------------------------------------
// Thrusters: the same detailed cores, now mounted as stern pods and a tunnel unit
// -----------------------------------------------------------------------------
function buildHorizontalThruster(g, M, sideSign) {
  g.position.set(HULL.thrusterX, HULL.cy, sideSign * HULL.thrusterZ);
  const core = buildThrusterCore(M, sideSign);
  g.add(core.group);

  // Trim collar where the duct passes through the hull stern.
  torusX(g, 0.05, 0, 0, 0.185, 0.009, M.aluSatin, 12, 48);
  // Short support tab, visible in cutaway and exploded views.
  add(g, new RoundedBoxGeometry(0.06, 0.032, 0.045, 2, 0.008), M.aluSatin, [0.02, 0.0, sideSign * 0.19]);
  return core;
}

function buildVerticalThruster(g, M) {
  g.position.set(HULL.tunnelX, HULL.cy, 0);
  const core = buildThrusterCore(M, 1);
  // Local +X of the core maps to world +Y: the duct axis is vertical.
  core.group.rotation.z = PI / 2;
  g.add(core.group);

  // Four tie rods carry the tunnel unit inside the hull.
  for (const y of [0.1, -0.1]) {
    for (const s of [-1, 1]) {
      rod(g, [0, y, s * 0.172], [0, y, s * 0.495], 0.014, M.aluSatin, 12);
      add(g, new RoundedBoxGeometry(0.055, 0.036, 0.04, 2, 0.007), M.aluSatin, [0, y, s * 0.19]);
    }
  }
  return core;
}

// -----------------------------------------------------------------------------
// Outer hull shell, clear nose window and tunnel grilles
// -----------------------------------------------------------------------------
function makeHullGeometry() {
  const { cy, midA, midB, ringX, tailX } = HULL;
  const radial = 80;
  const xs = [];
  const nFore = 18;
  const nMid = 6;
  const nTail = 28;
  for (let i = 0; i <= nFore; i++) xs.push(ringX + (midB - ringX) * (i / nFore));
  for (let i = 1; i <= nMid; i++) xs.push(midB + (midA - midB) * (i / nMid));
  for (let i = 1; i <= nTail; i++) xs.push(midA + (tailX - midA) * (i / nTail));

  const positions = [];
  for (const x of xs) {
    const r = hullRadiusAt(x);
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * PI * 2;
      positions.push(x, cy + r * Math.sin(a), r * Math.cos(a));
    }
  }

  const indices = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < radial; j++) {
      const a = i * radial + j;
      const b = i * radial + ((j + 1) % radial);
      const c = (i + 1) * radial + j;
      const d = (i + 1) * radial + ((j + 1) % radial);
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

function buildHull(shell, M, shellMaterials) {
  const { cy, radius: R, midA, midB, tailX, tailRadius, ringX, ringRadius, noseLen, tunnelX } = HULL;

  const shellMat = (mat, cutOpacity) => {
    const m = mat.clone();
    shellMaterials.push({ mat: m, cutOpacity });
    return m;
  };
  const bodyMat = shellMat(M.hullBody, 0.07);
  const seamMat = shellMat(M.hullSeam, 0.18);
  const boltMat = shellMat(M.hullBolt, 0.2);
  const glassMat = shellMat(M.glass, 0.045);
  const grilleMat = shellMat(M.tunnelDark, 0.1);
  const bezelMat = shellMat(M.aluSatin, 0.16);

  const markShell = (mesh) => {
    mesh.userData.shell = true;
    return mesh;
  };

  // Smooth body shell: forebody blend, cylinder middle and tapered stern.
  markShell(add(shell, makeHullGeometry(), bodyMat));

  // Clear nose window: ellipsoidal glass dome that continues the hull profile.
  const domeGeo = new THREE.SphereGeometry(1, 72, 30, 0, PI * 2, 0, PI / 2);
  domeGeo.rotateZ(-PI / 2);
  const dome = markShell(add(shell, domeGeo, glassMat, [ringX, cy, 0], [0, 0, 0], false, false));
  dome.scale.set(noseLen, ringRadius, ringRadius);
  dome.name = 'Clear nose window';

  // Nose retaining ring.
  markShell(torusX(shell, ringX, cy, 0, ringRadius, 0.012, bezelMat, 12, 80));

  // Flat tail cap behind the twin stern thrusters.
  markShell(
    add(shell, new THREE.CircleGeometry(tailRadius - 0.004, 64), seamMat, [tailX - 0.001, cy, 0], [0, -PI / 2, 0], false, true)
  );

  // Flush seams at the forebody and stern-taper shoulders.
  for (const x of [midB, midA]) {
    const r = hullRadiusAt(x);
    markShell(makeEllipseBand(shell, x, cy, r + 0.0005, r + 0.0005, 0.0022, seamMat, 8, 128));
  }

  // Low-profile flush fasteners just aft of the forebody seam.
  const bx = midB - 0.028;
  const br = hullRadiusAt(bx);
  const flushGeo = new THREE.CylinderGeometry(0.0075, 0.0085, 0.004, 18);
  for (let i = 0; i < 10; i++) {
    const a = ((i + 0.5) / 10) * PI * 2;
    const n = V3(0, Math.sin(a), Math.cos(a)).normalize();
    const p = V3(bx, cy + br * Math.sin(a), br * Math.cos(a)).addScaledVector(n, 0.0004);
    const screw = markShell(add(shell, flushGeo, boltMat, p.toArray()));
    screw.quaternion.setFromUnitVectors(UP, n);
  }

  // Vertical-thruster tunnel grilles on the hull top and bottom.
  const rT = hullRadiusAt(tunnelX);
  const grille = (sign) => {
    const yFace = cy + sign * (rT + 0.002);
    const yRing = cy + sign * (rT + 0.004);
    const yBar = yFace + sign * 0.006;

    markShell(
      add(shell, new THREE.CircleGeometry(0.146, 56), grilleMat, [tunnelX, yFace, 0], [sign > 0 ? -PI / 2 : PI / 2, 0, 0], false, false)
    );
    markShell(torusY(shell, tunnelX, yRing, 0, 0.166, 0.009, bezelMat, 12, 72));
    markShell(torusY(shell, tunnelX, yBar, 0, 0.15, 0.005, bezelMat, 8, 64));
    markShell(
      add(shell, new THREE.BoxGeometry(0.3, 0.007, 0.007), bezelMat, [tunnelX, yBar, 0])
    );
    markShell(
      add(shell, new THREE.BoxGeometry(0.007, 0.007, 0.3), bezelMat, [tunnelX, yBar, 0])
    );
    markShell(
      add(shell, new THREE.CylinderGeometry(0.024, 0.028, 0.014, 20), bezelMat, [tunnelX, yBar, 0])
    );
  };
  grille(1);
  grille(-1);

  // Side identification decals, flush on the cylindrical middle of the hull.
  const hullTex = makeDecal(
    [
      { text: 'AQUADEUS  ·  AQ-ROV-01', size: 50, weight: 700, color: '#e5eef3', y: 54, spacing: 6 },
      { text: 'TORPEDO HULL  ·  NOT PRESSURE RATED', size: 24, weight: 500, color: '#80d9f6', y: 116, spacing: 2 }
    ],
    { width: 1024, height: 160, align: 'center' }
  );
  for (const s of [-1, 1]) {
    const decal = decalPlane(
      shell,
      hullTex,
      0.42,
      0.061,
      [-0.04, cy, s * (R + 0.0012)],
      [0, s > 0 ? 0 : PI, 0],
      { metalness: 0.3 }
    );
    decal.userData.shell = true;
    shellMaterials.push({ mat: decal.material, cutOpacity: 0.035 });
  }
}

// -----------------------------------------------------------------------------
// E. BUOYANCY: two foam pods inside the upper sides of the hull
// -----------------------------------------------------------------------------
function buildBuoyancy(g, M) {
  const cx = -0.02;
  const cyP = HULL.cy + 0.32;
  const len = 0.48;
  const h = 0.07;
  const w = 0.12;
  const seam = new THREE.MeshStandardMaterial({ color: 0xd27f0d, metalness: 0.0, roughness: 0.6 });

  for (const s of [-1, 1]) {
    const cz = s * 0.21;
    add(g, new RoundedBoxGeometry(len, h, w, 6, 0.032), M.foam, [cx, cyP, cz]);
    // Thin moulded seam on the outer face.
    add(g, new RoundedBoxGeometry(len - 0.04, 0.003, 0.003, 2, 0.001), seam, [cx, cyP, cz + s * (w / 2 + 0.0005)], [0, 0, 0], false, false);

    for (const sx of [-0.19, 0.15]) {
      // Aluminium retention straps.
      add(g, new RoundedBoxGeometry(0.03, 0.008, w + 0.01, 2, 0.003), M.alu, [sx, cyP + h / 2 + 0.004, cz]);
      add(g, new RoundedBoxGeometry(0.03, 0.008, w + 0.01, 2, 0.003), M.alu, [sx, cyP - h / 2 - 0.004, cz]);
      for (const zs of [-1, 1]) {
        add(g, new RoundedBoxGeometry(0.03, h + 0.016, 0.008, 2, 0.003), M.alu, [sx, cyP, cz + zs * (w / 2 + 0.004)]);
      }
      // Short post down to the top chassis rail.
      rod(g, [sx, 0.105, s * 0.25], [sx, cyP - h / 2 - 0.006, cz], 0.014, M.aluSatin, 12);
    }
  }
}


function buildBallast(g, M) {
  // Carrier tray under the bottom cross-members.
  add(g, new RoundedBoxGeometry(0.52, 0.028, 0.44, 4, 0.012), M.aluSatin, [0, -0.525, 0]);

  // Three dark steel blocks on the centreline.
  for (let i = -1; i <= 1; i++) {
    const x = i * 0.137;
    add(g, new RoundedBoxGeometry(0.128, 0.102, 0.38, 4, 0.012), M.ballast, [x, -0.591, 0]);
    // Machined relief groove on each block end.
    add(g, new RoundedBoxGeometry(0.012, 0.06, 0.3, 2, 0.004), M.darkMetal, [x + 0.065, -0.591, 0], [0, 0, 0], false, false);
  }

  // Tray fasteners, visible from below and at the corners.
  for (const x of [-0.226, 0.226]) {
    for (const z of [-0.18, 0.18]) {
      bolt(g, [x, -0.54, z], [0, -1, 0], M.steel, 0.82);
      bolt(g, [x, -0.51, z], [0, 1, 0], M.darkMetal, 0.76);
    }
  }

  // Small tie bars under the tray edges and their bolts.
  for (const x of [-0.12, 0.12]) {
    add(g, new RoundedBoxGeometry(0.028, 0.014, 0.4, 2, 0.005), M.darkMetal, [x, -0.65, 0]);
    for (const z of [-0.17, 0.17]) bolt(g, [x, -0.657, z], [0, -1, 0], M.steel, 0.66);
  }

  const tex = makeDecal(
    [
      { text: 'BALLAST  ·  STEEL', size: 48, weight: 800, color: '#dfe8ee', y: 66, spacing: 6 },
      { text: 'TRAY MOUNTED  ·  MASS NOT CALCULATED', size: 24, weight: 600, color: '#9fb1bd', y: 130, spacing: 2 }
    ],
    { width: 900, height: 180, align: 'center' }
  );
  decalPlane(g, tex, 0.24, 0.048, [0, -0.588, 0.1915], [0, 0, 0], { metalness: 0.2 });
}


function buildInternals(g, M) {
  // Sit the tray in the fuller, forward part of the fairing on short mounting pucks.
  const inner = new THREE.Group();
  inner.name = 'Internal electronics carrier';
  inner.position.set(0, 0.036, 0);
  g.add(inner);
  g = inner;

  const trayY = 0.45;

  // Shorter, narrower carrier tray that fits inside the circular fairing between x ≈ 0.095 and 0.605.
  add(g, new RoundedBoxGeometry(0.51, 0.012, 0.11, 3, 0.005), M.darkMetal, [0.35, trayY, 0]);
  for (const x of [0.13, 0.51]) {
    for (const z of [-0.028, 0.028]) {
      add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.01, 16), M.aluSatin, [x, trayY - 0.011, z]);
      add(g, new THREE.CylinderGeometry(0.016, 0.016, 0.006, 16), M.gold, [x, trayY + 0.009, z]);
    }
  }

  const by = trayY + 0.006 + 0.0045; // centre height of an 8–9 mm thick board

  const addBoard = (cx, len, wid, mat, thick = 0.009) =>
    add(g, new RoundedBoxGeometry(len, thick, wid, 3, 0.004), mat, [cx, trayY + 0.006 + thick / 2, 0]);

  // --- Power distribution board ---
  addBoard(0.135, 0.075, 0.105, M.pcbDark, 0.01);
  const pdbTop = trayY + 0.006 + 0.01 + 0.003;
  for (const z of [-0.03, 0, 0.03]) {
    add(g, new RoundedBoxGeometry(0.017, 0.017, 0.024, 2, 0.004), M.pcbGreen, [0.162, pdbTop + 0.0085, z]);
    add(g, new RoundedBoxGeometry(0.004, 0.004, 0.007, 1, 0.001), M.gold, [0.172, pdbTop + 0.018, z]);
  }
  add(g, new RoundedBoxGeometry(0.026, 0.009, 0.015, 2, 0.003), M.pcbRed, [0.136, pdbTop + 0.0045, -0.025]);
  add(g, new RoundedBoxGeometry(0.02, 0.009, 0.02, 2, 0.003), M.cap, [0.132, pdbTop + 0.0045, 0.028]);
  add(g, new THREE.CylinderGeometry(0.011, 0.011, 0.022, 18), M.cap, [0.115, pdbTop + 0.013, 0.012]);
  add(g, new THREE.CylinderGeometry(0.0115, 0.0115, 0.002, 18), M.alu, [0.115, pdbTop + 0.025, 0.012]);

  // --- Raspberry Pi (concept representation, not a fit check) ---
  addBoard(0.245, 0.105, 0.075, M.pcbGreen, 0.008);
  const piTop = trayY + 0.006 + 0.008 + 0.003;
  for (const z of [-0.026, -0.009, 0.009, 0.026]) {
    add(g, new RoundedBoxGeometry(0.023, 0.022, 0.0155, 2, 0.0025), M.steel, [0.285, piTop + 0.011, z]);
  }
  add(g, new RoundedBoxGeometry(0.028, 0.006, 0.028, 2, 0.002), M.chip, [0.238, piTop + 0.003, -0.006]);
  add(g, new RoundedBoxGeometry(0.056, 0.008, 0.011, 2, 0.002), M.chip, [0.254, piTop + 0.004, 0.027]);
  add(g, new RoundedBoxGeometry(0.052, 0.0025, 0.007, 1, 0.001), M.gold, [0.254, piTop + 0.0095, 0.027]);
  for (const x of [0.256, 0.269]) {
    add(g, new RoundedBoxGeometry(0.006, 0.004, 0.016, 1, 0.001), M.cap, [x, piTop + 0.002, -0.024]);
  }
  add(g, new THREE.CylinderGeometry(0.009, 0.009, 0.004, 16), M.steel, [0.208, piTop + 0.002, 0.023]);
  add(g, new THREE.CylinderGeometry(0.009, 0.009, 0.004, 16), M.steel, [0.208, piTop + 0.002, -0.023]);
  const rpiTex = makeDecal([{ text: 'Raspberry Pi', size: 74, weight: 700, color: '#e8f1ea', y: 100, spacing: 1 }], {
    width: 512,
    height: 200,
    align: 'center',
    fontFamily: 'Georgia, serif'
  });
  decalPlane(g, rpiTex, 0.048, 0.018, [0.248, piTop + 0.0032, -0.028], [-PI / 2, 0, 0]);

  // --- Microcontroller board ---
  addBoard(0.345, 0.065, 0.06, M.pcbBlue, 0.008);
  const mcuTop = trayY + 0.006 + 0.008 + 0.003;
  add(g, new RoundedBoxGeometry(0.022, 0.007, 0.022, 2, 0.002), M.chip, [0.338, mcuTop + 0.0035, 0]);
  for (const z of [-0.026, 0.026]) {
    add(g, new RoundedBoxGeometry(0.052, 0.008, 0.009, 2, 0.002), M.chip, [0.345, mcuTop + 0.004, z]);
  }
  add(g, new RoundedBoxGeometry(0.014, 0.012, 0.016, 2, 0.002), M.steel, [0.3725, mcuTop + 0.006, 0.0]);
  add(g, new RoundedBoxGeometry(0.012, 0.009, 0.012, 2, 0.002), M.chip, [0.328, mcuTop + 0.0045, 0.0]);
  add(g, new RoundedBoxGeometry(0.008, 0.004, 0.008, 1, 0.001), M.wireYellow, [0.352, mcuTop + 0.002, 0.012]);

  // --- ESC / motor control board ---
  addBoard(0.452, 0.105, 0.105, M.pcbDark, 0.01);
  const escTop = trayY + 0.006 + 0.01 + 0.003;
  for (const z of [-0.03, 0.03]) {
    add(g, new THREE.CylinderGeometry(0.012, 0.012, 0.036, 20), M.cap, [0.42, escTop + 0.018, z]);
    add(g, new THREE.CylinderGeometry(0.0124, 0.0124, 0.003, 20), M.alu, [0.42, escTop + 0.037, z]);
    add(g, new THREE.CylinderGeometry(0.011, 0.011, 0.003, 20), M.darkMetal, [0.42, escTop + 0.021, z]);
  }
  for (const x of [0.425, 0.444, 0.463]) {
    for (const z of [-0.034, 0.034]) {
      add(g, new RoundedBoxGeometry(0.012, 0.008, 0.018, 2, 0.002), M.chip, [x, escTop + 0.004, z]);
    }
  }
  // Aluminium heat sink with four fins.
  add(g, new RoundedBoxGeometry(0.052, 0.008, 0.064, 2, 0.002), M.aluSatin, [0.492, escTop + 0.004, 0]);
  for (let i = 0; i < 4; i++) {
    add(g, new RoundedBoxGeometry(0.005, 0.028, 0.064, 2, 0.0015), M.alu, [0.474 + i * 0.012, escTop + 0.02, 0]);
  }

  // --- Auxiliary power / driver board ---
  addBoard(0.552, 0.08, 0.075, M.pcbDark, 0.008);
  const auxTop = trayY + 0.006 + 0.008 + 0.003;
  add(g, new THREE.TorusGeometry(0.017, 0.006, 10, 28), M.copper, [0.54, auxTop + 0.006, 0.004], [PI / 2, 0, 0]);
  add(g, new RoundedBoxGeometry(0.018, 0.008, 0.018, 2, 0.002), M.chip, [0.572, auxTop + 0.004, -0.014]);
  add(g, new RoundedBoxGeometry(0.02, 0.01, 0.012, 2, 0.002), M.pcbGreen, [0.583, auxTop + 0.005, 0.022]);
  add(g, new THREE.CylinderGeometry(0.009, 0.009, 0.024, 18), M.cap, [0.522, auxTop + 0.012, -0.026]);
  add(g, new THREE.CylinderGeometry(0.0095, 0.0095, 0.002, 18), M.alu, [0.522, auxTop + 0.025, -0.026]);

  // --- Internal wiring harness ---
  const wire = (pts, r, mat) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => V3(...p)), false, 'centripetal');
    add(g, new THREE.TubeGeometry(curve, 30, r, 7, false), mat);
  };

  const wireY = pdbTop + 0.014;
  wire([[0.173, wireY, 0.034], [0.19, 0.535, 0.05], [0.205, 0.52, 0.038], [0.208, piTop + 0.005, 0.026]], 0.0034, M.wireRed);
  wire([[0.173, wireY - 0.003, 0.02], [0.19, 0.505, 0.018], [0.208, piTop + 0.005, 0.018]], 0.0034, M.wireBlack);
  wire([[0.173, wireY, -0.02], [0.255, 0.585, -0.045], [0.36, 0.605, -0.045], [0.405, 0.52, -0.036], [0.414, escTop + 0.005, -0.032]], 0.0042, M.wireRed);
  wire([[0.173, wireY - 0.004, -0.034], [0.27, 0.58, -0.038], [0.37, 0.59, -0.032], [0.405, 0.515, -0.028], [0.432, escTop + 0.005, -0.032]], 0.0042, M.wireBlack);
  wire([[0.299, piTop + 0.005, 0.026], [0.312, 0.5, 0.03], [0.326, mcuTop + 0.004, 0.02]], 0.003, M.wireWhite);
  wire([[0.299, piTop + 0.005, -0.024], [0.312, 0.49, -0.02], [0.326, mcuTop + 0.004, -0.018]], 0.003, M.wireBlue);
  wire([[0.378, mcuTop + 0.005, 0.021], [0.392, 0.51, 0.036], [0.404, escTop + 0.005, 0.03]], 0.0032, M.wireYellow);
  wire([[0.505, escTop + 0.006, -0.02], [0.518, 0.5, -0.012], [0.529, auxTop + 0.005, -0.022]], 0.0034, M.wireOrange);
  wire([[0.505, escTop + 0.006, 0.024], [0.516, 0.52, 0.03], [0.523, auxTop + 0.005, 0.026]], 0.0034, M.wireWhite);
  // Three phase leads looping over the ESC.
  const phase = [M.wireYellow, M.wireBlue, M.wireRed];
  for (let i = 0; i < 3; i++) {
    const dz = -0.02 + i * 0.02;
    wire(
      [[0.418, escTop + 0.005, dz], [0.435, 0.56 + i * 0.008, dz - 0.008], [0.462, 0.605 - i * 0.01, dz - 0.012], [0.486, 0.56, dz - 0.008], [0.49, escTop + 0.005, dz]],
      0.0036,
      phase[i]
    );
  }
  // Supply leads to the front cable gland.
  wire([[0.592, auxTop + 0.005, 0.02], [0.625, 0.52, 0.04], [0.642, 0.55, 0.06]], 0.0034, M.wireRed);
  wire([[0.592, auxTop + 0.005, -0.012], [0.625, 0.51, -0.03], [0.64, 0.54, 0.0], [0.645, 0.545, 0.045]], 0.0034, M.wireBlack);
}


function buildEnclosure(shell, M, shellMaterials) {
  const cy = FAIRING.cy;
  const { tailX, tailLen } = FAIRING;
  const xJoint = tailX + tailLen; // shoulder where the tapered tail cone starts

  const shellMat = (mat, cutOpacity) => {
    const m = mat.clone();
    shellMaterials.push({ mat: m, cutOpacity });
    return m;
  };
  const noseMat = shellMat(M.enclosureNose, 0.08);
  const tailMat = shellMat(M.enclosureTail, 0.1);
  const seamMat = shellMat(M.enclosureSeam, 0.2);
  const boltMat = shellMat(M.enclosureBolt, 0.2);

  const markShell = (mesh) => {
    mesh.userData.shell = true;
    return mesh;
  };

  // Torpedo shells: round nose, straight cylindrical middle and tapered tail cone.
  // There are no flat end plates or large flanges.
  markShell(add(shell, makeFairingGeometry('body'), noseMat));
  markShell(add(shell, makeFairingGeometry('tail'), tailMat));

  // Flush circumferential service joint at the tail-cone shoulder.
  const joint = fairingAt(xJoint);
  markShell(makeEllipseBand(shell, xJoint, cy, joint.rz + 0.0004, joint.ry + 0.0004, 0.0022, seamMat, 8, 96));

  // Low-profile flush fasteners just ahead of the tail-cone joint.
  const bx = xJoint + 0.028;
  const br = fairingAt(bx);
  const flushGeo = new THREE.CylinderGeometry(0.006, 0.0068, 0.0036, 18);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * PI * 2;
    const n = V3(0, Math.sin(a) / br.ry, Math.cos(a) / br.rz).normalize();
    const p = V3(bx, cy + br.ry * Math.sin(a), br.rz * Math.cos(a)).addScaledVector(n, 0.0004);
    const screw = markShell(add(shell, flushGeo, boltMat, p.toArray()));
    screw.quaternion.setFromUnitVectors(UP, n);
  }

  // Round tail end cap, slightly proud of the tapered tail cone.
  const tailGeo = new THREE.CylinderGeometry(1, 1, 0.014, 56);
  tailGeo.rotateZ(-PI / 2);
  const tailCap = markShell(add(shell, tailGeo, seamMat, [tailX - 0.003, cy, 0]));
  tailCap.scale.set(1, FAIRING.tipRadius + 0.0032, FAIRING.tipRadius + 0.0032);

  // Single capped service port on the tail centreline.
  add(shell, new THREE.CylinderGeometry(0.023, 0.023, 0.01, 6), M.aluSatin, [tailX - 0.011, cy, 0], [0, 0, -PI / 2]);
  add(shell, new THREE.CylinderGeometry(0.017, 0.017, 0.026, 24), M.aluSatin, [tailX - 0.028, cy, 0], [0, 0, -PI / 2]);
  add(shell, new THREE.CylinderGeometry(0.02, 0.016, 0.02, 24), M.boot, [tailX - 0.05, cy, 0], [0, 0, -PI / 2]);
  torusX(shell, tailX - 0.058, cy, 0, 0.0165, 0.0045, M.boot, 8, 28);
  add(shell, new THREE.CylinderGeometry(0.014, 0.014, 0.004, 20), M.rubber, [tailX - 0.061, cy, 0], [0, 0, -PI / 2]);

  // Side identification decals on both flanks. No plate sits on the crown.
  const plateTex = makeDecal(
    [
      { text: 'AQ-ELX-03  ·  AQUADEUS', size: 42, weight: 700, color: '#e5eef3', y: 52, spacing: 5 },
      { text: 'TORPEDO FAIRING  ·  SEALING NOT VERIFIED', size: 23, weight: 500, color: '#80d9f6', y: 112, spacing: 2 }
    ],
    { width: 1024, height: 160, align: 'center' }
  );
  for (const s of [-1, 1]) {
    const plate = decalPlane(
      shell,
      plateTex,
      0.21,
      0.036,
      [xJoint + 0.24, cy + 0.008, s * (FAIRING.radius + 0.0012)],
      [0, s > 0 ? 0 : PI, 0],
      { metalness: 0.3 }
    );
    plate.userData.shell = true;
    shellMaterials.push({ mat: plate.material, cutOpacity: 0.04 });
  }

  // Two round aluminium clamp bands around the cylindrical mid-body. The internal
  // chassis has support posts under these bands at x = -0.07 and x = 0.26.
  for (const x of [0.23, 0.56]) {
    const r = fairingAt(x);
    makeEllipseBand(shell, x, cy, r.rz + 0.006, r.ry + 0.006, 0.0075, M.alu, 10, 96);
  }
}


// =============================================================================
// C + D. CAMERA, TETHER AND PUBLIC API
// =============================================================================
function buildCamera(g, M) {
  const cy = HULL.cy;

  // Compact camera module behind the clear nose window.
  add(g, new THREE.CylinderGeometry(0.082, 0.082, 0.17, 40), M.cameraBody, [0.765, cy, 0], [0, 0, -PI / 2]);
  const rear = add(g, new THREE.SphereGeometry(0.082, 32, 20), M.cameraBody, [0.682, cy, 0]);
  rear.scale.x = 0.45;

  // Front bezel and retaining rings.
  add(g, new THREE.CylinderGeometry(0.098, 0.094, 0.034, 48), M.darkMetal, [0.853, cy, 0], [0, 0, -PI / 2]);
  torusX(g, 0.872, cy, 0, 0.092, 0.006, M.aluSatin, 10, 56);

  // Lens aperture and gloss dome.
  const iris = add(g, new THREE.CircleGeometry(0.072, 48), M.lensBlack, [0.871, cy, 0], [0, PI / 2, 0], false, false);
  iris.name = 'Camera aperture';
  const domeGeo = new THREE.SphereGeometry(0.073, 48, 26, 0, PI * 2, 0, PI / 2);
  domeGeo.rotateZ(-PI / 2);
  const dome = add(g, domeGeo, M.glass, [0.868, cy, 0], [0, 0, 0], false, false);
  dome.scale.x = 0.36;
  dome.name = 'Camera lens dome';

  // Six bezel bolts.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * PI * 2 + PI / 6;
    bolt(g, [0.872, cy + Math.sin(a) * 0.086, Math.cos(a) * 0.086], [1, 0, 0], M.alu, 0.42);
  }

  // Saddle clamp and radial brackets to the nose structure.
  torusX(g, 0.755, cy, 0, 0.09, 0.012, M.alu, 12, 56);
  add(g, new RoundedBoxGeometry(0.06, 0.04, 0.06, 2, 0.008), M.alu, [0.755, cy + 0.105, 0]);
  for (const s of [-1, 1]) {
    rod(g, [0.755, cy + s * 0.13, 0], [0.755, cy + s * 0.3, 0], 0.014, M.aluSatin, 14);
    add(g, new RoundedBoxGeometry(0.055, 0.018, 0.06, 2, 0.006), M.aluSatin, [0.755, cy + s * 0.3, 0]);
  }

  // Short signal cable from the camera back toward the electronics bay.
  const cable = new THREE.CatmullRomCurve3(
    [
      V3(0.652, cy + 0.012, 0.018),
      V3(0.61, cy + 0.04, 0.026),
      V3(0.56, -0.02, 0.025),
      V3(0.49, 0.1, 0.012),
      V3(0.4, 0.235, 0.0)
    ],
    false,
    'centripetal'
  );
  add(g, new THREE.TubeGeometry(cable, 40, 0.009, 8, false), M.rubber);
}

function buildTether(g, M) {
  const topX = -0.36;
  const yTop = HULL.cy + hullRadiusAt(topX);
  const gy = yTop + 0.02;

  // Saddle clamp block on the hull crown near the stern.
  add(g, new RoundedBoxGeometry(0.09, 0.075, 0.09, 4, 0.018), M.alu, [topX, yTop + 0.008, 0]);
  for (const dx of [-0.028, 0.028]) {
    for (const z of [-0.028, 0.028]) {
      bolt(g, [topX + dx, yTop + 0.046, z], [0, 0.85, 0], M.darkMetal, 0.62);
    }
  }

  // Aft-facing gland, hex nut and ribbed boot.
  add(g, new THREE.CylinderGeometry(0.032, 0.032, 0.06, 24), M.aluSatin, [topX - 0.025, gy, 0], [0, 0, -PI / 2]);
  add(g, new THREE.CylinderGeometry(0.041, 0.041, 0.022, 6), M.darkMetal, [topX - 0.018, gy, 0], [0, 0, -PI / 2]);
  torusX(g, topX - 0.058, gy, 0, 0.032, 0.005, M.alu, 10, 32);
  add(g, new THREE.CylinderGeometry(0.03, 0.034, 0.075, 24), M.boot, [topX - 0.1, gy, 0], [0, 0, -PI / 2]);
  for (let i = 0; i < 3; i++) {
    torusX(g, topX - 0.078 - i * 0.022, gy, 0, 0.032 - i * 0.002, 0.006, M.rubber, 8, 28);
  }

  // Tether cable, held by the P-clip before it curves up and away.
  const pts = [
    V3(topX - 0.1, gy, 0),
    V3(topX - 0.14, gy, 0),
    V3(topX - 0.2, gy, 0),
    V3(-0.62, gy + 0.008, 0.005),
    V3(-0.72, gy + 0.06, 0.03),
    V3(-0.88, gy + 0.14, 0.08),
    V3(-1.12, gy + 0.24, 0.15),
    V3(-1.45, gy + 0.34, 0.25),
    V3(-1.9, gy + 0.44, 0.36)
  ];
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const cable = add(g, new THREE.TubeGeometry(curve, 110, 0.022, 14, false), M.tether);
  cable.name = 'Tether cable';
  const end = pts[pts.length - 1];
  const prev = pts[pts.length - 2];
  const endDir = end.clone().sub(prev).normalize();
  const cap = add(g, new THREE.CylinderGeometry(0.022, 0.022, 0.012, 20), M.tether);
  cap.position.copy(end);
  cap.quaternion.setFromUnitVectors(UP, endDir);
  const band = add(g, new THREE.CylinderGeometry(0.0235, 0.0235, 0.025, 20), M.propBlue);
  band.position.copy(end).addScaledVector(endDir, -0.08);
  band.quaternion.setFromUnitVectors(UP, endDir);

  // Aluminium strain-relief arm and P-clip above the cable.
  barBetween(g, [topX, yTop + 0.078, 0], [topX - 0.19, yTop + 0.088, 0], 0.058, 0.014, M.alu);
  add(g, new RoundedBoxGeometry(0.042, 0.04, 0.07, 2, 0.008), M.alu, [topX - 0.17, yTop + 0.065, 0]);
  torusX(g, topX - 0.17, gy, 0, 0.031, 0.01, M.alu, 10, 36);
  for (const z of [-0.023, 0.023]) {
    bolt(g, [topX - 0.17, yTop + 0.092, z], [0, 1, 0], M.darkMetal, 0.6);
  }
  bolt(g, [topX - 0.19, yTop + 0.1, 0], [0, 1, 0], M.darkMetal, 0.6);
}

// =============================================================================
// PUBLIC API
// =============================================================================
export function buildRov() {
  boltHeadGeo = new THREE.CylinderGeometry(0.021, 0.021, 0.018, 6);
  washerGeo = new THREE.CylinderGeometry(0.03, 0.03, 0.004, 18);

  const M = makeMaterials();
  const root = new THREE.Group();
  root.name = 'AquaDeus torpedo ROV';

  const hull = new THREE.Group();
  hull.name = 'Torpedo outer hull';
  const frame = new THREE.Group();
  frame.name = 'Internal chassis';
  const thrusterLeft = new THREE.Group();
  thrusterLeft.name = 'Left horizontal thruster';
  const thrusterRight = new THREE.Group();
  thrusterRight.name = 'Right horizontal thruster';
  const thrusterVertical = new THREE.Group();
  thrusterVertical.name = 'Vertical tunnel thruster';
  const enclosure = new THREE.Group();
  enclosure.name = 'Electronics enclosure';
  const internals = new THREE.Group();
  internals.name = 'Internal electronics';
  const camera = new THREE.Group();
  camera.name = 'Camera assembly';
  const buoyancy = new THREE.Group();
  buoyancy.name = 'Buoyancy assembly';
  const ballast = new THREE.Group();
  ballast.name = 'Ballast assembly';
  const tether = new THREE.Group();
  tether.name = 'Tether assembly';

  const groups = {
    hull,
    frame,
    'thruster-left': thrusterLeft,
    'thruster-right': thrusterRight,
    'thruster-vertical': thrusterVertical,
    enclosure,
    internals,
    camera,
    buoyancy,
    ballast,
    tether
  };
  for (const [id, group] of Object.entries(groups)) {
    group.userData.componentId = id;
    root.add(group);
  }

  const shellMaterials = [];
  buildHull(hull, M, shellMaterials);
  buildFrame(frame, M);
  const leftCore = buildHorizontalThruster(thrusterLeft, M, -1);
  const rightCore = buildHorizontalThruster(thrusterRight, M, 1);
  const verticalCore = buildVerticalThruster(thrusterVertical, M);

  // Move the existing torpedo canister and its electronics tray inside the hull,
  // above the vertical-thruster tunnel. Ballast sits low in the hull.
  const [ex, ey, ez] = HULL.electronicsOffset;
  enclosure.position.set(ex, ey, ez);
  internals.position.set(ex, ey, ez);
  camera.position.x = 0.12;
  ballast.position.y = 0.115;

  buildBuoyancy(buoyancy, M);
  buildBallast(ballast, M);
  buildEnclosure(enclosure, M, shellMaterials);
  buildInternals(internals, M);
  buildCamera(camera, M);
  buildTether(tether, M);

  // Label anchors (children move with their groups in exploded view).
  const anchor = (group, p) => {
    const a = new THREE.Object3D();
    a.position.set(p[0], p[1], p[2]);
    group.add(a);
    return a;
  };
  const anchors = {
    hull: anchor(hull, [-0.56, 0.338, 0.0]),
    frame: anchor(frame, [-0.2, 0.15, -0.26]),
    'thruster-left': anchor(thrusterLeft, [-0.16, 0.08, -0.14]),
    'thruster-right': anchor(thrusterRight, [-0.16, 0.08, 0.14]),
    'thruster-vertical': anchor(thrusterVertical, [0.16, 0.495, 0.16]),
    enclosure: anchor(enclosure, [0.44, 0.685, 0.0]),
    camera: anchor(camera, [1.04, 0.02, 0.0]),
    buoyancy: anchor(buoyancy, [-0.02, 0.285, 0.27]),
    ballast: anchor(ballast, [-0.09, -0.575, 0.19]),
    tether: anchor(tether, [-0.8, 0.62, 0.14])
  };

  const props = [
    { group: leftCore.prop, speed: 9.0 },
    { group: rightCore.prop, speed: -9.0 },
    { group: verticalCore.prop, speed: 8.0 }
  ];

  return {
    root,
    groups,
    anchors,
    props,
    shellMaterials,
    materials: M,
    hull: HULL,
    hullRadiusAt,
    fairing: FAIRING,
    fairingAt
  };
}
