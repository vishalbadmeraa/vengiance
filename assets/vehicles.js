// VENGIANCE — Procedural Vehicle SDF Library
// Pure math SDF assemblies: cars, planes, boats, bikes, spaceships, trucks
// Zero dependencies on external models — all primitive SDF math
// Depends on: core/sdf.js, core/math.js, core/scene.js

import { V } from '../core/math.js';
import { Material } from '../core/material.js';
import {
  sdSphere, sdBox, sdCapsule, sdCone, sdCylinder, sdEllipsoid, sdTorus,
  opUnion, opSmoothUnion, opSubtract, opIntersection
} from '../core/sdf.js';

const blend = 0.25;

function mk(prim, pos, rot, mat, params) {
  return { prim, pos: pos.slice(), rot: rot || [0, 0, 0], mat, params: params || [] };
}

function evalPrim(p, wp) {
  let lp = V.sub(wp, p.pos);
  if (p.rot[1]) lp = V.rotY(lp, -p.rot[1]);
  if (p.rot[0]) lp = V.rotX(lp, -p.rot[0]);
  if (p.rot[2]) lp = V.rotZ(lp, -p.rot[2]);
  switch (p.prim) {
    case 's': return sdSphere(lp, [0, 0, 0], p.params[0]);
    case 'e': return sdEllipsoid(lp, [0, 0, 0], p.params);
    case 'c': return sdCapsule(lp, p.params[0], p.params[1], p.params[2]);
    case 'o': return sdCone(lp, [0, 0, 0], p.params[0], p.params[1]);
    case 'y': return sdCylinder(lp, [0, 0, 0], p.params[0], p.params[1]);
    case 'b': return sdBox(lp, [0, 0, 0], p.params);
    case 't': return sdTorus(lp, [0, 0, 0], p.params[0], p.params[1]);
    default: return 1e9;
  }
}

// Materials
const bodyPaint = (c) => new Material({ color: c, roughness: 0.3, metalness: 0.6 });
const chrome = new Material({ color: [0.85, 0.87, 0.91], roughness: 0.05, metalness: 1 });
const glass = new Material({ color: [0.85, 0.90, 0.95], roughness: 0.02, metalness: 0, opacity: 0.3 });
const rubber = new Material({ color: [0.12, 0.12, 0.14], roughness: 0.9 });
const leather = new Material({ color: [0.35, 0.25, 0.18], roughness: 0.55 });
const wood = new Material({ color: [0.55, 0.38, 0.22], roughness: 0.7 });
const sail = new Material({ color: [0.92, 0.90, 0.85], roughness: 0.85 });
const metal = new Material({ color: [0.6, 0.6, 0.62], roughness: 0.4, metalness: 0.8 });
const lightMat = new Material({ color: [1, 0.8, 0.4], roughness: 0.1, emissive: [1, 0.8, 0.4], emissiveIntensity: 2 });
const tailLightMat = new Material({ color: [1, 0.15, 0.05], roughness: 0.1, emissive: [1, 0.15, 0.05], emissiveIntensity: 1.5 });
const wingMat = new Material({ color: [0.7, 0.7, 0.72], roughness: 0.4, metalness: 0.5 });

// ─── CAR ────────────────────────────────────────────────────────
function buildCar(parts, color) {
  const bp = bodyPaint(color);
  // Body — rounded box shape
  parts.push(mk('e', [0, 0.25, 0], null, bp, [0.42, 0.18, 0.72]));
  // Cabin
  parts.push(mk('e', [0, 0.48, -0.05], null, bp, [0.35, 0.15, 0.35]));
  // Cabin glass (subtractive area — using glass material instead)
  parts.push(mk('e', [0, 0.50, -0.05], null, glass, [0.32, 0.12, 0.30]));
  // Windshield
  parts.push(mk('e', [0, 0.42, 0.28], [0.15, 0, 0], glass, [0.30, 0.10, 0.05]));
  // Rear window
  parts.push(mk('e', [0, 0.42, -0.35], [-0.15, 0, 0], glass, [0.30, 0.10, 0.05]));
  // Wheels
  const wPos = [[0.32, 0.08, 0.38], [0.32, 0.08, -0.38], [-0.32, 0.08, 0.38], [-0.32, 0.08, -0.38]];
  for (const w of wPos) {
    parts.push(mk('y', w, null, rubber, [0.06, 0.1]));
    parts.push(mk('t', [w[0], w[1], w[2]], null, chrome, [0.06, 0.025]));
  }
  // Headlights
  parts.push(mk('s', [0.22, 0.22, 0.70], null, lightMat, 0.06));
  parts.push(mk('s', [-0.22, 0.22, 0.70], null, lightMat, 0.06));
  // Taillights
  parts.push(mk('s', [0.22, 0.22, -0.70], null, tailLightMat, 0.04));
  parts.push(mk('s', [-0.22, 0.22, -0.70], null, tailLightMat, 0.04));
  // Bumpers
  parts.push(mk('b', [0, 0.12, 0.72], null, chrome, [0.35, 0.04, 0.02]));
  parts.push(mk('b', [0, 0.12, -0.72], null, chrome, [0.35, 0.04, 0.02]));
}

// ─── TRUCK ──────────────────────────────────────────────────────
function buildTruck(parts, color) {
  const bp = bodyPaint(color);
  // Cab
  parts.push(mk('b', [0, 0.30, 0.25], null, bp, [0.35, 0.22, 0.30]));
  // Cab glass
  parts.push(mk('b', [0, 0.40, 0.15], null, glass, [0.30, 0.15, 0.10]));
  // Cargo bed
  parts.push(mk('b', [0, 0.20, -0.30], null, bp, [0.38, 0.15, 0.50]));
  // Wheels
  const wPos = [[0.30, 0.08, 0.40], [0.30, 0.08, -0.20], [-0.30, 0.08, 0.40], [-0.30, 0.08, -0.20]];
  for (const w of wPos) {
    parts.push(mk('y', w, null, rubber, [0.08, 0.12]));
    parts.push(mk('t', w, null, chrome, [0.08, 0.03]));
  }
  // Headlights
  parts.push(mk('s', [0.18, 0.24, 0.55], null, lightMat, 0.05));
  parts.push(mk('s', [-0.18, 0.24, 0.55], null, lightMat, 0.05));
  // Bumper
  parts.push(mk('b', [0, 0.10, 0.55], null, chrome, [0.38, 0.04, 0.03]));
}

// ─── AIRPLANE ───────────────────────────────────────────────────
function buildAirplane(parts, color) {
  const bp = bodyPaint(color);
  // Fuselage
  parts.push(mk('e', [0, 0, 0], null, bp, [0.15, 0.12, 0.60]));
  // Nose
  parts.push(mk('o', [0, 0, 0.62], [0.15, 0, 0], bp, [0.10, 0.15]));
  // Cockpit glass
  parts.push(mk('e', [0, 0.08, 0.50], [0.1, 0, 0], glass, [0.10, 0.05, 0.10]));
  // Wings
  parts.push(mk('e', [0, -0.02, 0.10], [0, 0, 0], wingMat, [0.60, 0.015, 0.15]));
  // Wing tips
  parts.push(mk('e', [0.60, -0.05, 0.12], [-0.1, 0.1, 0], wingMat, [0.08, 0.025, 0.10]));
  parts.push(mk('e', [-0.60, -0.05, 0.12], [0.1, 0.1, 0], wingMat, [0.08, 0.025, 0.10]));
  // Tail horizontal stabilizer
  parts.push(mk('e', [0, -0.04, -0.55], [0, 0, 0], wingMat, [0.20, 0.01, 0.08]));
  // Tail vertical fin
  parts.push(mk('e', [0, 0.08, -0.55], [0, 0, 0], bp, [0.02, 0.10, 0.08]));
  // Engines
  parts.push(mk('y', [0.22, -0.04, 0.15], null, metal, [0.04, 0.08]));
  parts.push(mk('y', [-0.22, -0.04, 0.15], null, metal, [0.04, 0.08]));
  // Propeller hub
  parts.push(mk('s', [0, 0, 0.70], null, chrome, 0.03));
  // Landing gear
  parts.push(mk('s', [0.15, -0.12, 0.40], null, rubber, 0.025));
  parts.push(mk('s', [-0.15, -0.12, 0.40], null, rubber, 0.025));
  parts.push(mk('s', [0, -0.10, -0.50], null, rubber, 0.025));
}

// ─── BOAT ───────────────────────────────────────────────────────
function buildBoat(parts, color) {
  const bp = bodyPaint(color);
  // Hull
  parts.push(mk('e', [0, -0.05, 0], null, bp, [0.25, 0.10, 0.50]));
  // Deck
  parts.push(mk('b', [0, 0.05, 0], null, wood, [0.22, 0.01, 0.45]));
  // Cabin
  parts.push(mk('b', [0, 0.12, -0.10], null, bp, [0.15, 0.05, 0.20]));
  // Cabin window
  parts.push(mk('b', [0, 0.14, -0.05], null, glass, [0.12, 0.03, 0.12]));
  // Mast
  parts.push(mk('y', [0, 0.35, 0.15], null, metal, [0.015, 0.30]));
  // Sail
  parts.push(mk('e', [0.03, 0.20, 0.18], [0.2, 0, 0], sail, [0.02, 0.15, 0.10]));
  parts.push(mk('e', [-0.03, 0.20, 0.18], [-0.2, 0, 0], sail, [0.02, 0.15, 0.10]));
  // Railing
  for (let side = -1; side <= 1; side += 2) {
    parts.push(mk('c', [side * 0.24, 0.06, 0.15], null, metal, [[0, 0, 0], [0, 0.04, 0], 0.005]));
    parts.push(mk('c', [side * 0.24, 0.06, -0.15], null, metal, [[0, 0, 0], [0, 0.04, 0], 0.005]));
  }
}

// ─── BICYCLE ────────────────────────────────────────────────────
function buildBicycle(parts, color) {
  const frame = bodyPaint(color);
  // Wheels
  parts.push(mk('t', [0.30, 0.08, 0], null, rubber, [0.22, 0.02]));
  parts.push(mk('t', [-0.30, 0.08, 0], null, rubber, [0.22, 0.02]));
  // Wheel spokes (represented as capsules)
  parts.push(mk('c', [0.30, 0.08, 0], null, chrome, [[0, -0.15, 0], [0, 0.15, 0], 0.005]));
  parts.push(mk('c', [0.30, 0.08, 0], null, chrome, [[-0.15, 0, 0], [0.15, 0, 0], 0.005]));
  parts.push(mk('c', [-0.30, 0.08, 0], null, chrome, [[0, -0.15, 0], [0, 0.15, 0], 0.005]));
  parts.push(mk('c', [-0.30, 0.08, 0], null, chrome, [[-0.15, 0, 0], [0.15, 0, 0], 0.005]));
  // Frame tubes
  parts.push(mk('c', [0, 0.08, 0], null, frame, [[0, 0, 0], [0.20, 0.30, 0], 0.025]));
  parts.push(mk('c', [0, 0.08, 0], null, frame, [[0, 0, 0], [-0.20, 0.30, 0], 0.025]));
  parts.push(mk('c', [0.20, 0.30, 0], null, frame, [[0.20, 0.30, 0], [-0.20, 0.30, 0], 0.02]));
  // Seat
  parts.push(mk('e', [-0.02, 0.34, 0], null, leather, [0.05, 0.01, 0.03]));
  // Handlebars
  parts.push(mk('c', [0.22, 0.30, 0], null, chrome, [[0.22, 0.30, 0], [0.22, 0.34, 0], 0.015]));
  parts.push(mk('c', [0.22, 0.34, 0], null, chrome, [[0.18, 0.34, 0.03], [0.26, 0.34, -0.03], 0.01]));
  // Pedals
  parts.push(mk('s', [0.05, 0.03, 0], null, metal, 0.02));
}

// ─── SPACESHIP ──────────────────────────────────────────────────
function buildSpaceship(parts, color) {
  const bp = bodyPaint(color);
  // Main body
  parts.push(mk('o', [0, 0, 0], null, bp, [0.20, 0.50]));
  // Nose cone
  parts.push(mk('o', [0, 0, 0.55], null, bp, [0.08, 0.20]));
  // Cockpit
  parts.push(mk('e', [0, 0.05, 0.40], null, glass, [0.08, 0.04, 0.10]));
  // Wings/Stabilizers
  parts.push(mk('e', [0, -0.02, -0.10], null, wingMat, [0.40, 0.01, 0.10]));
  // Engine nacelles
  parts.push(mk('y', [0.12, -0.02, -0.30], null, metal, [0.04, 0.08]));
  parts.push(mk('y', [-0.12, -0.02, -0.30], null, metal, [0.04, 0.08]));
  // Engine glow
  parts.push(mk('s', [0.12, -0.02, -0.38], null, lightMat, 0.03));
  parts.push(mk('s', [-0.12, -0.02, -0.38], null, lightMat, 0.03));
  // Antenna
  parts.push(mk('s', [0, 0.20, 0.30], null, chrome, 0.01));
  // Landing struts (retracted)
  parts.push(mk('c', [0.10, -0.12, 0.10], null, metal, [[0.10, -0.12, 0.10], [0.10, -0.18, 0.10], 0.01]));
  parts.push(mk('c', [-0.10, -0.12, 0.10], null, metal, [[-0.10, -0.12, 0.10], [-0.10, -0.18, 0.10], 0.01]));
  parts.push(mk('c', [0, -0.10, -0.30], null, metal, [[0, -0.10, -0.30], [0, -0.16, -0.30], 0.01]));
  // Hull detail (ring)
  parts.push(mk('t', [0, 0, -0.15], null, chrome, [0.18, 0.01]));
}

// ─── MOTORCYCLE ─────────────────────────────────────────────────
function buildMotorcycle(parts, color) {
  const bp = bodyPaint(color);
  // Wheels
  parts.push(mk('t', [0.25, 0.08, 0], null, rubber, [0.18, 0.025]));
  parts.push(mk('t', [-0.25, 0.08, 0], null, rubber, [0.18, 0.025]));
  // Frame
  parts.push(mk('c', [0, 0.08, 0], null, bp, [[-0.15, 0.20, 0], [0.15, 0.20, 0], 0.03]));
  // Engine block
  parts.push(mk('b', [0, 0.06, 0.05], null, metal, [0.08, 0.04, 0.06]));
  // Seat
  parts.push(mk('e', [-0.04, 0.25, 0], null, leather, [0.08, 0.015, 0.04]));
  // Fuel tank
  parts.push(mk('e', [0.10, 0.18, 0], null, bp, [0.06, 0.04, 0.08]));
  // Handlebars
  parts.push(mk('c', [0.20, 0.22, 0], null, chrome, [[0.20, 0.22, 0], [0.20, 0.26, 0.05], 0.015]));
  parts.push(mk('c', [0.20, 0.22, 0], null, chrome, [[0.20, 0.22, 0], [0.20, 0.26, -0.05], 0.015]));
  // Headlight
  parts.push(mk('s', [0.25, 0.16, 0], null, lightMat, 0.035));
  // Exhaust pipe
  parts.push(mk('c', [-0.10, 0.06, 0], null, metal, [[-0.10, 0.06, 0], [-0.20, 0.02, 0], 0.012]));
}

// ─── TRAIN CAR ──────────────────────────────────────────────────
function buildTrain(parts, color) {
  const bp = bodyPaint(color);
  // Main body
  parts.push(mk('b', [0, 0.20, 0], null, bp, [0.35, 0.18, 0.90]));
  // Roof
  parts.push(mk('b', [0, 0.28, 0], null, metal, [0.33, 0.02, 0.85]));
  // Windows
  const wPos = [[-0.25, 0.20, 0.35], [-0.25, 0.20, 0.10], [-0.25, 0.20, -0.15], [-0.25, 0.20, -0.40]];
  for (const w of wPos) {
    parts.push(mk('b', w, null, glass, [0.12, 0.08, 0.05]));
  }
  // Wheels (bogies)
  const whPos = [[0.18, 0.02, 0.55], [0.18, 0.02, 0.20], [-0.18, 0.02, 0.55], [-0.18, 0.02, 0.20],
                 [0.18, 0.02, -0.20], [0.18, 0.02, -0.55], [-0.18, 0.02, -0.20], [-0.18, 0.02, -0.55]];
  for (const w of whPos) {
    parts.push(mk('y', w, null, rubber, [0.03, 0.04]));
    parts.push(mk('s', w, null, metal, 0.025));
  }
  // Couplers at ends
  parts.push(mk('s', [0, 0.12, 0.92], null, chrome, 0.02));
  parts.push(mk('s', [0, 0.12, -0.92], null, chrome, 0.02));
  // Headlight
  parts.push(mk('s', [0, 0.22, 0.92], null, lightMat, 0.03));
}

// ─── API ────────────────────────────────────────────────────────

function maxExt(p) {
  switch (p.prim) {
    case 's': return p.params;
    case 'e': return Math.max(...p.params);
    case 'c': return Math.max(V.len(p.params[0]), V.len(p.params[1])) + p.params[2];
    case 'o': return Math.max(p.params[0] * 2, p.params[1]);
    case 'y': return Math.max(p.params[0], p.params[1]);
    case 'b': return Math.max(...p.params);
    case 't': return p.params[0] + p.params[1];
    default: return 1;
  }
}

export function createVehicle(type, params) {
  params = params || {};
  const color = params.color || [0.85, 0.15, 0.15];
  const parts = [];
  switch (type) {
    case 'car': buildCar(parts, color); break;
    case 'truck': buildTruck(parts, color); break;
    case 'airplane': buildAirplane(parts, color); break;
    case 'boat': buildBoat(parts, color); break;
    case 'bicycle': buildBicycle(parts, color); break;
    case 'spaceship': buildSpaceship(parts, color); break;
    case 'motorcycle': buildMotorcycle(parts, color); break;
    case 'train': buildTrain(parts, color); break;
    default: buildCar(parts, color);
  }

  let bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
  for (const p of parts) {
    const ex = maxExt(p);
    for (let i = 0; i < 3; i++) {
      bmin[i] = Math.min(bmin[i], p.pos[i] - ex);
      bmax[i] = Math.max(bmax[i], p.pos[i] + ex);
    }
  }

  function sdf(wp) {
    let d = 1e9;
    for (const p of parts) d = opSmoothUnion(d, evalPrim(p, wp), blend);
    return d;
  }

  function material(wp) {
    let md = 1e9, mm = null;
    for (const p of parts) { const pd = evalPrim(p, wp); if (pd < md) { md = pd; mm = p.mat; } }
    return mm;
  }

  return { sdf, material, bounds: { min: bmin, max: bmax }, name: type, parts };
}

export const VEHICLE_TYPES = ['car', 'truck', 'airplane', 'boat', 'bicycle', 'spaceship', 'motorcycle', 'train'];
