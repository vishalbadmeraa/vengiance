// VENGIANCE — Procedural Building SDF Library
// Pure math SDF assemblies: houses, skyscrapers, castles, temples, bridges, warehouses
// All geometry from primitives — zero external models

import { V } from '../core/math.js';
import { Material } from '../core/material.js';
import {
  sdSphere, sdBox, sdCapsule, sdCone, sdCylinder, sdEllipsoid, sdTorus,
  opUnion, opSmoothUnion, opSubtract, opIntersection
} from '../core/sdf.js';

const blend = 0.2;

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

// Common materials
const stucco = new Material({ color: [0.82, 0.78, 0.72], roughness: 0.85 });
const brickMat = new Material({ color: [0.70, 0.34, 0.22], roughness: 0.85 });
const wood = new Material({ color: [0.55, 0.38, 0.22], roughness: 0.7 });
const roofMat = new Material({ color: [0.45, 0.20, 0.10], roughness: 0.8 });
const glass = new Material({ color: [0.75, 0.85, 0.95], roughness: 0.02, metalness: 0, opacity: 0.35 });
const metal = new Material({ color: [0.55, 0.55, 0.58], roughness: 0.4, metalness: 0.7 });
const stone = new Material({ color: [0.55, 0.50, 0.42], roughness: 0.85 });
const concrete = new Material({ color: [0.68, 0.68, 0.70], roughness: 0.9 });
const whitePaint = new Material({ color: [0.90, 0.88, 0.84], roughness: 0.5 });
const golden = new Material({ color: [0.95, 0.80, 0.30], roughness: 0.3, metalness: 0.6 });
const darkRoof = new Material({ color: [0.20, 0.15, 0.12], roughness: 0.85 });

// Used for windows across multiple buildings
function addWindows(parts, wallMin, wallMax, winSize, spacing) {
  for (let x = wallMin[0] + spacing; x <= wallMax[0] - spacing; x += spacing) {
    for (let y = wallMin[1] + spacing; y <= wallMax[1] - spacing; y += spacing) {
      parts.push(mk('b', [x, y, wallMax[2]], null, glass, [winSize, winSize, 0.01]));
    }
  }
}

// ─── HOUSE (cottage with pitched roof) ──────────────────────────
function buildHouse(parts, color) {
  const walls = new Material({ color: color || [0.82, 0.78, 0.72], roughness: 0.85 });
  const wallH = 0.30, wallW = 0.80, wallD = 0.60;
  // Main box
  parts.push(mk('b', [0, wallH / 2, 0], null, walls, [wallW, wallH, wallD]));
  // Roof (prism via two intersecting boxes)
  const roofH = 0.20;
  parts.push(mk('o', [0, wallH + roofH / 2, 0], [0.35, 0, 0], roofMat, [wallW * 0.55, roofH]));
  // Chimney
  parts.push(mk('b', [wallW * 0.35, wallH + roofH * 0.5, 0], null, brickMat, [0.06, roofH * 0.6, 0.06]));
  // Door
  parts.push(mk('b', [0, wallH * 0.35, wallD * 0.51], null, wood, [0.10, wallH * 0.30, 0.01]));
  // Door handle
  parts.push(mk('s', [0.06, wallH * 0.35, wallD * 0.53], null, golden, 0.01));
  // Windows (left side)
  parts.push(mk('b', [-wallW * 0.25, wallH * 0.50, wallD * 0.51], null, glass, [0.10, 0.10, 0.01]));
  parts.push(mk('b', [wallW * 0.25, wallH * 0.50, wallD * 0.51], null, glass, [0.10, 0.10, 0.01]));
  // Window cross
  parts.push(mk('b', [-wallW * 0.25, wallH * 0.50, wallD * 0.52], null, wood, [0.03, 0.10, 0.005]));
  parts.push(mk('b', [-wallW * 0.25, wallH * 0.50, wallD * 0.52], null, wood, [0.10, 0.03, 0.005]));
  parts.push(mk('b', [wallW * 0.25, wallH * 0.50, wallD * 0.52], null, wood, [0.03, 0.10, 0.005]));
  parts.push(mk('b', [wallW * 0.25, wallH * 0.50, wallD * 0.52], null, wood, [0.10, 0.03, 0.005]));
  // Steps
  parts.push(mk('b', [0, 0.02, wallD * 0.55], null, stone, [0.20, 0.03, 0.08]));
}

// ─── SKYSCRAPER ─────────────────────────────────────────────────
function buildSkyscraper(parts, color) {
  const facade = new Material({ color: color || [0.55, 0.60, 0.70], roughness: 0.4, metalness: 0.3 });
  const h = 1.8, w = 0.30, d = 0.25;
  // Main shaft
  parts.push(mk('b', [0, h / 2, 0], null, facade, [w, h, d]));
  // Windows (procedural grid)
  for (let floor = 0; floor < 20; floor++) {
    const fy = 0.04 + floor * (h / 20);
    const cols = 6;
    for (let ci = 0; ci < cols; ci++) {
      const fx = -w * 0.38 + ci * (w * 0.76 / (cols - 1));
      parts.push(mk('b', [fx, fy, d * 0.51], null, glass, [w * 0.08, h / 22, 0.01]));
    }
  }
  // Antenna
  parts.push(mk('y', [0, h + 0.15, 0], null, metal, [0.005, 0.25]));
  // Antenna tip
  parts.push(mk('s', [0, h + 0.40, 0], null, new Material({ color: [1, 0.2, 0.05], emissive: [1, 0.2, 0.05], emissiveIntensity: 2 }), 0.008));
  // Top cap
  parts.push(mk('b', [0, h + 0.02, 0], null, metal, [w + 0.02, 0.02, d + 0.02]));
  // Base
  parts.push(mk('b', [0, -0.02, 0], null, concrete, [w + 0.06, 0.02, d + 0.06]));
}

// ─── CASTLE ─────────────────────────────────────────────────────
function buildCastle(parts, color) {
  const wallMat = new Material({ color: color || [0.55, 0.48, 0.38], roughness: 0.85 });
  const wallH = 0.40, wallThick = 0.08;
  const halfExt = 0.30;
  // Outer walls (4 sides)
  parts.push(mk('b', [0, wallH / 2, halfExt], null, wallMat, [halfExt * 2, wallH, wallThick]));
  parts.push(mk('b', [0, wallH / 2, -halfExt], null, wallMat, [halfExt * 2, wallH, wallThick]));
  parts.push(mk('b', [halfExt, wallH / 2, 0], null, wallMat, [wallThick, wallH, halfExt * 2]));
  parts.push(mk('b', [-halfExt, wallH / 2, 0], null, wallMat, [wallThick, wallH, halfExt * 2]));
  // Corner towers
  const towerPos = [[halfExt * 0.85, 0, halfExt * 0.85], [halfExt * 0.85, 0, -halfExt * 0.85],
                    [-halfExt * 0.85, 0, halfExt * 0.85], [-halfExt * 0.85, 0, -halfExt * 0.85]];
  for (const tp of towerPos) {
    parts.push(mk('y', [tp[0], wallH * 0.7, tp[2]], null, wallMat, [0.07, wallH * 0.7]));
    parts.push(mk('o', [tp[0], wallH * 1.0, tp[2]], null, roofMat, [0.07, 0.10]));
  }
  // Main gate
  parts.push(mk('b', [0, wallH * 0.2, halfExt * 1.02], null, wood, [0.12, wallH * 0.30, 0.01]));
  // Gate arch
  parts.push(mk('b', [0, wallH * 0.45, halfExt * 1.02], null, stone, [0.14, 0.04, 0.01]));
  // Crenellations (battlements on front wall)
  for (let c = -halfExt + 0.04; c < halfExt; c += 0.08) {
    parts.push(mk('b', [c, wallH + 0.02, halfExt], null, stone, [0.04, 0.04, wallThick + 0.01]));
  }
  // Flag pole on front-left tower
  parts.push(mk('y', [-halfExt * 0.85, wallH * 1.05, halfExt * 0.85], null, metal, [0.003, 0.10]));
  parts.push(mk('e', [-halfExt * 0.85, wallH * 1.12, halfExt * 0.85], null, new Material({ color: [0.85, 0.2, 0.15], roughness: 0.7 }), [0.001, 0.03, 0.02]));
}

// ─── TEMPLE ─────────────────────────────────────────────────────
function buildTemple(parts, color) {
  const stoneMat = new Material({ color: color || [0.85, 0.82, 0.75], roughness: 0.6 });
  const baseW = 0.40, baseD = 0.30, baseH = 0.15;
  // Base platform
  parts.push(mk('b', [0, 0.02, 0], null, stoneMat, [baseW + 0.08, 0.03, baseD + 0.08]));
  // Main chamber
  parts.push(mk('b', [0, baseH + 0.10, 0], null, stoneMat, [baseW * 0.7, baseH * 0.8, baseD * 0.7]));
  // Pediment (triangular roof front)
  parts.push(mk('o', [0, baseH + 0.30, baseD * 0.36], [0.3, 0, 0], stoneMat, [baseW * 0.35, 0.08]));
  parts.push(mk('o', [0, baseH + 0.30, -baseD * 0.36], [-0.3, 0, 0], stoneMat, [baseW * 0.35, 0.08]));
  // Columns
  const colPos = [[-0.16, baseH, 0.22], [-0.16, baseH, -0.22], [0.16, baseH, 0.22], [0.16, baseH, -0.22]];
  for (const cp of colPos) {
    parts.push(mk('y', cp, null, stoneMat, [0.02, baseH * 0.7]));
    // Capital
    parts.push(mk('b', [cp[0], cp[1] + baseH * 0.35, cp[2]], null, stoneMat, [0.03, 0.015, 0.03]));
  }
  // Roof
  parts.push(mk('b', [0, baseH + 0.22, 0], null, stoneMat, [baseW * 0.8, 0.015, baseD * 0.8]));
  // Door opening
  parts.push(mk('b', [0, baseH * 0.6, baseD * 0.36], null, new Material({ color: [0.15, 0.12, 0.08], roughness: 0.9 }), [0.06, 0.12, 0.01]));
  // Steps
  parts.push(mk('b', [0, -0.005, baseD * 0.42], null, stoneMat, [0.25, 0.01, 0.06]));
  parts.push(mk('b', [0, -0.015, baseD * 0.46], null, stoneMat, [0.28, 0.01, 0.06]));
}

// ─── BRIDGE ─────────────────────────────────────────────────────
function buildBridge(parts, color) {
  const structure = new Material({ color: color || [0.55, 0.50, 0.42], roughness: 0.8 });
  const span = 0.50, deckH = 0.04, wide = 0.12;
  // Deck
  parts.push(mk('b', [0, 0.04, 0], null, concrete, [span, deckH, wide]));
  // Arch
  const archR = span * 0.45;
  for (let a = 0; a <= 10; a++) {
    const t = a / 10;
    const angle = t * Math.PI - Math.PI / 2;
    const px = (t - 0.5) * span * 0.9;
    const py = 0.04 + Math.cos(angle) * archR - archR * 0.3;
    parts.push(mk('s', [px, py, 0], null, structure, 0.015));
  }
  // Pillars
  parts.push(mk('b', [-span * 0.45, 0.02, 0], null, structure, [0.03, 0.04, wide + 0.02]));
  parts.push(mk('b', [span * 0.45, 0.02, 0], null, structure, [0.03, 0.04, wide + 0.02]));
  // Railing (left)
  parts.push(mk('c', [-span * 0.40, 0.10, wide * 0.6], null, metal, [[-span * 0.40, 0.10, wide * 0.6], [span * 0.40, 0.10, wide * 0.6], 0.005]));
  // Railing posts
  for (let p = -4; p <= 4; p++) {
    const px2 = p * (span / 10);
    parts.push(mk('y', [px2, 0.08, wide * 0.6], null, metal, [0.003, 0.07]));
  }
  // Lamp posts
  parts.push(mk('s', [-span * 0.30, 0.15, wide * 0.6], null, golden, 0.008));
  parts.push(mk('s', [span * 0.30, 0.15, wide * 0.6], null, golden, 0.008));
}

// ─── WAREHOUSE ──────────────────────────────────────────────────
function buildWarehouse(parts, color) {
  const wallMat = new Material({ color: color || [0.68, 0.65, 0.60], roughness: 0.9 });
  const w = 0.60, h = 0.25, d = 0.45;
  // Main structure
  parts.push(mk('b', [0, h / 2, 0], null, wallMat, [w, h, d]));
  // Roof (sawtooth profile via angled boxes)
  for (let s = 0; s < 8; s++) {
    const sx = -w * 0.42 + s * (w / 8);
    parts.push(mk('e', [sx, h + 0.03, 0], [0.1, 0, 0], metal, [w / 12, 0.03, d * 0.48]));
  }
  // Large roll-up door
  parts.push(mk('b', [0, h * 0.35, d * 0.51], null, metal, [w * 0.30, h * 0.50, 0.01]));
  // Side windows (high, thin)
  for (let i = -3; i <= 3; i++) {
    parts.push(mk('b', [i * (w / 8), h * 0.55, d * 0.51], null, glass, [w / 15, h / 6, 0.01]));
  }
  // Foundation
  parts.push(mk('b', [0, -0.015, 0], null, concrete, [w + 0.04, 0.015, d + 0.04]));
  // Roof ventilator
  parts.push(mk('b', [0, h + 0.06, 0], null, metal, [0.04, 0.03, 0.04]));
  parts.push(mk('b', [0, h + 0.08, -d * 0.20], null, metal, [0.04, 0.02, 0.04]));
}

// ─── CHURCH ─────────────────────────────────────────────────────
function buildChurch(parts, color) {
  const stoneMat = new Material({ color: color || [0.70, 0.65, 0.58], roughness: 0.8 });
  const nawW = 0.30, nawH = 0.28, nawD = 0.50;
  // Nave (main hall)
  parts.push(mk('b', [0, nawH / 2, 0], null, stoneMat, [nawW, nawH, nawD]));
  // Roof on nave
  parts.push(mk('o', [0, nawH + 0.06, 0], null, roofMat, [nawW * 0.55, 0.10]));
  // Apse (semicircular end)
  parts.push(mk('e', [0, nawH / 2, -nawD * 0.45], null, stoneMat, [nawW * 0.35, nawH / 2, nawD * 0.10]));
  // Bell tower
  const twH = 0.40, twW = 0.08;
  parts.push(mk('b', [nawW * 0.35, twH / 2, 0], null, stoneMat, [twW, twH, twW]));
  // Tower spire
  parts.push(mk('o', [nawW * 0.35, twH + 0.08, 0], null, roofMat, [twW * 0.8, 0.15]));
  // Cross on top
  parts.push(mk('y', [nawW * 0.35, twH + 0.20, 0], null, golden, [0.003, 0.04]));
  parts.push(mk('y', [nawW * 0.35, twH + 0.22, 0], [0.5, 0, 0], golden, [0.003, 0.02]));
  // Rose window
  parts.push(mk('t', [0, nawH * 0.40, nawD * 0.51], null, glass, [nawW * 0.15, 0.08]));
  parts.push(mk('c', [0, nawH * 0.40, nawD * 0.52], null, stoneMat, [[0, -nawW * 0.12, 0], [0, nawW * 0.12, 0], 0.003]));
  parts.push(mk('c', [0, nawH * 0.40, nawD * 0.52], null, stoneMat, [[-nawW * 0.12, 0, 0], [nawW * 0.12, 0, 0], 0.003]));
  // Door
  parts.push(mk('b', [0, nawH * 0.20, nawD * 0.51], null, wood, [0.08, nawH * 0.25, 0.01]));
  // Door arch
  parts.push(mk('b', [0, nawH * 0.40, nawD * 0.51], null, stoneMat, [0.10, 0.03, 0.01]));
}

// ─── WINDMILL ───────────────────────────────────────────────────
function buildWindmill(parts, color) {
  const wallMat = new Material({ color: color || [0.75, 0.72, 0.65], roughness: 0.8 });
  const h = 0.35, r = 0.08;
  // Tower (tapered cylinder)
  parts.push(mk('y', [0, h / 2, 0], null, wallMat, [r, h / 2]));
  parts.push(mk('y', [0, h * 0.75, 0], null, wallMat, [r * 0.7, h / 4]));
  // Conical roof
  parts.push(mk('o', [0, h + 0.02, 0], null, roofMat, [r * 0.6, 0.08]));
  // Blades (4 arms)
  for (let b = 0; b < 4; b++) {
    const angle = (b / 4) * Math.PI * 2;
    const bx = Math.cos(angle) * 0.15;
    const bz = Math.sin(angle) * 0.15;
    parts.push(mk('b', [bx, h + 0.02, bz], null, wood, [0.20, 0.01, 0.015]));
    // Sail cloth
    const sbx = bx * 0.6;
    const sbz = bz * 0.6;
    parts.push(mk('b', [sbx, h + 0.02, sbz], null, new Material({ color: [0.90, 0.88, 0.80], roughness: 0.9 }), [0.08, 0.10, 0.002]));
  }
  // Hub
  parts.push(mk('s', [0, h + 0.02, 0], null, metal, 0.015));
  // Door
  parts.push(mk('b', [0, h * 0.3, r * 1.02], null, wood, [0.04, h * 0.15, 0.005]));
  // Window
  parts.push(mk('b', [r * 1.02, h * 0.5, 0], null, glass, [0.02, 0.03, 0.005]));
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

export function createBuilding(type, params) {
  params = params || {};
  const color = params.color || [0.75, 0.72, 0.65];
  const parts = [];
  switch (type) {
    case 'house': buildHouse(parts, color); break;
    case 'skyscraper': buildSkyscraper(parts, color); break;
    case 'castle': buildCastle(parts, color); break;
    case 'temple': buildTemple(parts, color); break;
    case 'bridge': buildBridge(parts, color); break;
    case 'warehouse': buildWarehouse(parts, color); break;
    case 'church': buildChurch(parts, color); break;
    case 'windmill': buildWindmill(parts, color); break;
    default: buildHouse(parts, color);
  }

  let bmin = [1e9, 1e9, 1e9], bmax = [-1e9, -1e9, -1e9];
  for (const p of parts) {
    const ex = maxExt(p);
    if (typeof ex === 'number') {
      for (let i = 0; i < 3; i++) {
        bmin[i] = Math.min(bmin[i], p.pos[i] - ex);
        bmax[i] = Math.max(bmax[i], p.pos[i] + ex);
      }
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

export const BUILDING_TYPES = ['house', 'skyscraper', 'castle', 'temple', 'bridge', 'warehouse', 'church', 'windmill'];
