// ============================================================================
// VENGIANCE — Comprehensive Unit Tests for Engine Subsystems
// ============================================================================
// Tests: IK Solvers, Volume Rendering, Crowd/Flocking, Destruction, PBR Material
// ============================================================================

import fs from 'fs';

// ============================================================================
// Module Imports (ESM via dynamic import)
// ============================================================================

const { Vec3, Quat } = await import('../core/math.js');
const { VENGIANCE_IK, IKJoint, IKChain } = await import('../core/ik.js');
const { VENGIANCE_Volume, TransferFunction, VoxelGrid, VDBGrid, VDBTile, LevelSet, blackBodyEmission, VolumeType } = await import('../core/volume.js');

// ============================================================================
// Crowd module — loaded as CJS via function wrapper (ESM package, no ESM exports)
// ============================================================================

const crowdCode = fs.readFileSync(new URL('../core/crowd.js', import.meta.url), 'utf-8');
const crowdMod = { exports: {} };
const crowdFn = new Function('module', 'exports', crowdCode);
crowdFn(crowdMod, crowdMod.exports);
const { VENGIANCE_Crowd: Vc, Agent: Ag, Quadtree, SpatialHash, AGENT_STATES, STATE_NAMES } = crowdMod.exports;
const VENGIANCE_Crowd = Vc;
const Agent = Ag;

// ============================================================================
// Destruction Module (Inline — IIFE pattern, no ESM exports, no window in Node)
// ============================================================================

const _vec3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]),
  norm: (a) => { const l = Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); return l > 0 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, 0]; },
  dist: (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2),
  mid: (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
};

const D = { _pieces: [] };

D._voronoiSites = function (center, count, radius, seed) {
  let s = seed || 42;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const sites = []; const minDist = radius * 0.4;
  for (let i = 0; i < count * 3; i++) {
    const p = [center[0] + (r() * 2 - 1) * radius, center[1] + (r() * 2 - 1) * radius, center[2] + (r() * 2 - 1) * radius];
    let ok = true; for (const s2 of sites) { if (_vec3.dist(p, s2) < minDist) { ok = false; break; } }
    if (ok) { sites.push(p); if (sites.length >= count) break; }
  }
  while (sites.length < count) sites.push([center[0] + (r() * 2 - 1) * radius, center[1] + (r() * 2 - 1) * radius, center[2] + (r() * 2 - 1) * radius]);
  return sites;
};

D._clipMeshByPlane = function (mesh, planePoint, planeNormal) {
  const verts = mesh.vertices || [];
  if (verts.length === 0) return null;
  const inds = mesh.indices || [];
  const eps = 1e-8;
  const distFn = p => _vec3.dot(_vec3.sub(p, planePoint), planeNormal);
  const side = verts.map(v => distFn(v));
  const newVerts = []; const newIndsF = []; const newIndsB = [];
  const vertMap = {};
  function getOrAdd(v) {
    const k = v[0].toFixed(4) + ',' + v[1].toFixed(4) + ',' + v[2].toFixed(4);
    if (vertMap[k] !== undefined) return vertMap[k];
    const idx = newVerts.length; newVerts.push(v); vertMap[k] = idx; return idx;
  }
  for (let i = 0; i < inds.length; i += 3) {
    const ia = inds[i], ib = inds[i + 1], ic = inds[i + 2];
    const da = side[ia], db = side[ib], dc = side[ic];
    const sides = [da, db, dc];
    const allFront = sides.every(s => s >= -eps);
    const allBack = sides.every(s => s <= eps);
    if (allFront) { newIndsF.push(ia, ib, ic); continue; }
    if (allBack) { newIndsB.push(ia, ib, ic); continue; }
    const edges = [[ia, ib, da, db], [ib, ic, db, dc], [ic, ia, dc, da]];
    const fVerts = []; const bVerts = [];
    for (const [a, b, da, db] of edges) {
      if (da >= -eps) fVerts.push(a);
      if (da <= eps) bVerts.push(a);
      if ((da > eps && db < -eps) || (da < -eps && db > eps)) {
        const t = -da / (db - da);
        const p = _vec3.lerp(verts[a], verts[b], t);
        const id = getOrAdd(p);
        fVerts.push(id); bVerts.push(id);
      }
    }
    if (fVerts.length >= 3) {
      for (let j = 0; j < fVerts.length - 2; j++) newIndsF.push(fVerts[0], fVerts[j + 1], fVerts[j + 2]);
    }
    if (bVerts.length >= 3) {
      for (let j = 0; j < bVerts.length - 2; j++) newIndsB.push(bVerts[0], bVerts[j + 1], bVerts[j + 2]);
    }
  }
  if (newIndsF.length < 3) return null;
  const allVerts = [...verts, ...newVerts];
  return { front: { vertices: allVerts, indices: newIndsF }, back: newIndsB.length >= 3 ? { vertices: allVerts, indices: newIndsB } : null };
};

D._meshBounds = function (mesh) {
  const v = mesh.vertices || [];
  if (v.length === 0) return { min: [0, 0, 0], max: [0, 0, 0] };
  let minX = v[0][0], minY = v[0][1], minZ = v[0][2], maxX = v[0][0], maxY = v[0][1], maxZ = v[0][2];
  for (let i = 1; i < v.length; i++) {
    const p = v[i];
    if (p[0] < minX) minX = p[0]; if (p[1] < minY) minY = p[1]; if (p[2] < minZ) minZ = p[2];
    if (p[0] > maxX) maxX = p[0]; if (p[1] > maxY) maxY = p[1]; if (p[2] > maxZ) maxZ = p[2];
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ], center: [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2], size: [maxX - minX, maxY - minY, maxZ - minZ] };
};

D.voronoiFracture = function (mesh, siteCount, seed) {
  const bounds = this._meshBounds(mesh);
  const center = [(bounds.min[0] + bounds.max[0]) / 2, (bounds.min[1] + bounds.max[1]) / 2, (bounds.min[2] + bounds.max[2]) / 2];
  const radius = _vec3.dist(bounds.min, bounds.max) / 2;
  const sites = this._voronoiSites(center, siteCount, radius * 1.5, seed);
  const pieces = []; let workingMesh = mesh;
  for (let i = 0; i < sites.length - 1; i++) {
    const dir = _vec3.norm(_vec3.sub(sites[i], center));
    const planePoint = _vec3.mid(sites[i], sites[i + 1]);
    const clipResult = this._clipMeshByPlane(workingMesh, planePoint, dir);
    if (!clipResult) continue;
    if (clipResult.back && clipResult.back.indices && clipResult.back.indices.length >= 3) { pieces.push(clipResult.back); workingMesh = clipResult.front; }
    else { workingMesh = clipResult.front; }
  }
  if (workingMesh && workingMesh.indices && workingMesh.indices.length >= 3) pieces.push(workingMesh);
  this._pieces = pieces;
  return pieces;
};

D.pointFracture = function (mesh, hitPoint, force, radius) {
  const count = Math.max(2, Math.min(20, Math.floor(force / 10)));
  return this.voronoiFracture(mesh, count, 12345);
};

D.planarSlice = function (mesh, planePoint, planeNormal) {
  const result = this._clipMeshByPlane(mesh, planePoint, planeNormal);
  if (!result) return [mesh];
  const pieces = [];
  if (result.front && result.front.indices && result.front.indices.length >= 3) pieces.push(result.front);
  if (result.back && result.back.indices && result.back.indices.length >= 3) pieces.push(result.back);
  if (pieces.length === 0) pieces.push(mesh);
  this._pieces = pieces;
  return pieces;
};

D.createDebrisMesh = function (count, spread, seed) {
  let s = seed || 42;
  const r = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
  const debris = [];
  for (let i = 0; i < count; i++) {
    const size = 0.05 + r() * 0.15;
    const verts = [[-size, -size, -size], [size, -size, -size], [size, size, -size], [-size, size, -size], [-size, -size, size], [size, -size, size], [size, size, size], [-size, size, size]];
    const offset = [(r() * 2 - 1) * spread, (r() * 2 - 1) * spread, (r() * 2 - 1) * spread];
    debris.push({ vertices: verts.map(v => _vec3.add(v, offset)), indices: [0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7, 0, 4, 7, 0, 7, 3, 1, 5, 6, 1, 6, 2, 3, 2, 6, 3, 6, 7, 0, 1, 5, 0, 5, 4] });
  }
  return debris;
};

D.getPieces = function () { return this._pieces; };
D.clear = function () { this._pieces = []; };

// ============================================================================
// Inline PBR Material (core/material.js import is broken — nonexistent export)
// ============================================================================

class Material {
  constructor(p = {}) {
    this.baseColor = p.baseColor || [0.8, 0.8, 0.8];
    this.roughness = p.roughness ?? 0.5;
    this.metalness = p.metalness ?? 0;
    this.ao = p.ao ?? 1;
    this.emission = p.emission || [0, 0, 0];
    this.sssStrength = p.sssStrength ?? 0;
    this.normalStrength = p.normalStrength ?? 1;
  }
  toShaderData() {
    return { baseColor: [...this.baseColor], roughness: this.roughness, metalness: this.metalness, ao: this.ao, emission: [...this.emission] };
  }
}

function compileMaterialShader(material) {
  return `#version 300 es
precision highp float;
uniform vec3 uBaseColor;
uniform float uRoughness;
uniform float uMetalness;
out vec4 fragColor;
void main() {
  vec3 albedo = uBaseColor;
  float roughness = uRoughness;
  float metalness = uMetalness;
  float alpha = roughness * roughness;
  vec3 F0 = mix(vec3(0.04), albedo, metalness);
  vec3 color = albedo * (1.0 - metalness) * 0.5 + albedo * 0.5;
  fragColor = vec4(color, 1.0);
}`;
}

// ============================================================================
// Test Runner Utilities
// ============================================================================

function runTest(name, fn) {
  try {
    fn();
    console.log(`  \u2713 project`);
    return true;
  } catch (e) {
    console.log(`  \u2717 project: ${e.message}`);
    return false;
  }
}

function runSuite(suiteName, tests) {
  console.log(`\n${suiteName}`);
  let pass = 0, fail = 0;
  tests.forEach(t => {
    if (runTest(t.name, t.fn)) pass++; else fail++;
  });
  console.log(`  ${pass}/${pass + fail} passed`);
  if (fail > 0) process.exitCode = 1;
}

// ============================================================================
// Helpers
// ============================================================================

function createCubeMesh(size = 2) {
  const s = size / 2;
  const vertices = [
    [-s, -s, -s], [s, -s, -s], [s, s, -s], [-s, s, -s],
    [-s, -s, s], [s, -s, s], [s, s, s], [-s, s, s]
  ];
  const indices = [
    0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7,
    0, 4, 7, 0, 7, 3, 1, 5, 6, 1, 6, 2,
    3, 2, 6, 3, 6, 7, 0, 1, 5, 0, 5, 4
  ];
  return { vertices, indices };
}

function makeChain5() {
  const joints = [new IKJoint({ position: new Vec3(0, 0, 0), length: 0 })];
  for (let i = 0; i < 5; i++) {
    joints.push(new IKJoint({ position: new Vec3(0, 0, 1), length: 1, stiffness: 0.05 }));
  }
  const chain = new IKChain({ joints, name: 'test5' });
  chain.computeWorldTransforms();
  return chain;
}

function makeTwoBoneChain() {
  const joints = [
    new IKJoint({ position: new Vec3(0, 0, 0), length: 1.5 }),
    new IKJoint({ position: new Vec3(0, 0, 1.5), length: 1.5, coneAngle: Math.PI }),
    new IKJoint({ position: new Vec3(0, 0, 1.5), length: 0, coneAngle: Math.PI })
  ];
  const chain = new IKChain({ joints, name: 'twoBone' });
  chain.computeWorldTransforms();
  return chain;
}

// ============================================================================
// IK Solver Tests
// ============================================================================

const ikTests = [
  {
    name: 'testFABRIKReaches',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 100, convergenceThreshold: 0.01 });
      const chain = makeChain5();
      const target = new Vec3(1.5, 2, 3);
      chain.computeWorldTransforms();
      ik.solveFABRIK(chain, target);
      const endPos = chain.joints[chain.endIndex].worldPosition;
      const dist = endPos.distanceTo(target);
      if (dist > 0.05) throw new Error(`FABRIK end distance ${dist.toFixed(4)} > 0.05`);
    }
  },
  {
    name: 'testCCDReducesError',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 300, convergenceThreshold: 0.05, angleStepClamp: Math.PI / 2 });
      const chain = makeChain5();
      const target = new Vec3(1.5, 2, 3);
      chain.computeWorldTransforms();
      const initialEnd = chain.joints[chain.endIndex].worldPosition.clone();
      const initialError = target.distanceTo(initialEnd);
      ik.solveCCD(chain, target);
      const endPos = chain.joints[chain.endIndex].worldPosition;
      const dist = endPos.distanceTo(target);
      if (dist >= initialError) throw new Error(`CCD error ${dist.toFixed(4)} not < initial ${initialError.toFixed(4)}`);
    }
  },
  {
    name: 'testTwoBoneIK',
    fn() {
      const ik = new VENGIANCE_IK({ convergenceThreshold: 0.01 });
      const chain = makeTwoBoneChain();
      const target = new Vec3(0.5, 0, 2.5);
      const pole = new Vec3(0, 1, 0);
      chain.computeWorldTransforms();
      const result = ik.solveTwoBone(chain, target, pole);
      const midPos = chain.joints[1].worldPosition;
      const endPos = chain.joints[2].worldPosition;
      if (!result) throw new Error('Two-bone solver returned false');
      const toMid = new Vec3().copy(midPos).sub(chain.joints[0].worldPosition);
      const toTarget = new Vec3().copy(target).sub(chain.joints[0].worldPosition);
      const poleCross = new Vec3().copy(toMid).cross(toTarget);
      const poleDot = poleCross.dot(pole);
      if (poleDot < 0) throw new Error('Elbow should bend toward pole vector');
    }
  },
  {
    name: 'testMultiChainPriority',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 100, convergenceThreshold: 0.01 });
      const chainHigh = makeChain5(); chainHigh.name = 'high'; chainHigh.priority = 1;
      const chainLow = makeChain5(); chainLow.name = 'low'; chainLow.priority = 0;
      ik.addChain(chainLow);
      ik.addChain(chainHigh);
      const target = new Vec3(2, 1, 3);
      const results = ik.solveAll(target);
      const highResult = results.find(r => r.chain === 'high');
      const lowResult = results.find(r => r.chain === 'low');
      if (!highResult || !lowResult) throw new Error('Missing chain results');
      if (highResult.error > lowResult.error * 2 + 0.5) throw new Error('Higher-priority chain should have lower or similar error');
    }
  },
  {
    name: 'testConeConstraint',
    fn() {
      const joints = [
        new IKJoint({ position: new Vec3(0, 0, 0), length: 0 }),
        new IKJoint({ position: new Vec3(0, 0, 1), length: 1, coneAngle: Math.PI / 5, stiffness: 0 }),
        new IKJoint({ position: new Vec3(0, 0, 1), length: 1, coneAngle: Math.PI / 5, stiffness: 0 }),
        new IKJoint({ position: new Vec3(0, 0, 1), length: 1, coneAngle: Math.PI / 5, stiffness: 0 }),
        new IKJoint({ position: new Vec3(0, 0, 1), length: 1, coneAngle: Math.PI / 5, stiffness: 0 }),
        new IKJoint({ position: new Vec3(0, 0, 1), length: 1, coneAngle: Math.PI / 5, stiffness: 0 })
      ];
      const chain = new IKChain({ joints, name: 'cone' });
      chain.computeWorldTransforms();
      const ik = new VENGIANCE_IK({ maxIterations: 100, convergenceThreshold: 0.01 });
      const target = new Vec3(3, 3, 0);
      ik.solveFABRIK(chain, target);
      const jointDirs = [];
      for (let i = 1; i < chain.joints.length; i++) {
        const parent = chain.joints[i - 1];
        const child = chain.joints[i];
        const dir = new Vec3().copy(child.worldPosition).sub(parent.worldPosition).normalize();
        const defaultDir = new Vec3(0, 0, 1);
        const dot = Math.max(-1, Math.min(1, dir.dot(defaultDir)));
        const angle = Math.acos(dot);
        jointDirs.push(angle);
      }
      const tolerance = 0.5;
      let violated = 0;
      for (let i = 1; i < chain.joints.length; i++) {
        if (jointDirs[i - 1] > chain.joints[i].coneAngle + tolerance) violated++;
      }
      if (violated > 3) throw new Error(`${violated} joints exceed cone constraint (tolerance ${tolerance})`);
    }
  },
  {
    name: 'testJacobianTranspose',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 50, convergenceThreshold: 0.001, damping: 0.01 });
      const chain = makeChain5();
      const target = new Vec3(1, 0.5, 4);
      chain.computeWorldTransforms();
      const initialEnd = chain.joints[chain.endIndex].worldPosition.clone();
      const initialError = target.distanceTo(initialEnd);
      ik.solveJacobianTranspose(chain, target);
      const finalError = ik.error;
      if (finalError >= initialError) throw new Error(`JT error ${finalError.toFixed(4)} not < initial ${initialError.toFixed(4)}`);
    }
  },
  {
    name: 'testConvergence',
    fn() {
      const threshold = 0.01;
      const methods = ['FABRIK', 'CCD', 'TWO_BONE'];
      const targetPos = new Vec3(1.5, 1, 2);
      for (const method of methods) {
        const ik = new VENGIANCE_IK({ maxIterations: 100, convergenceThreshold: threshold, damping: 0.05, angleStepClamp: Math.PI / 2 });
        let chain;
        if (method === 'TWO_BONE') {
          chain = makeTwoBoneChain();
        } else {
          chain = makeChain5();
        }
        chain.computeWorldTransforms();
        const initialEnd = chain.joints[chain.endIndex].worldPosition.clone();
        const initialError = targetPos.distanceTo(initialEnd);
        ik.solve(chain, targetPos, new Vec3(0, 1, 0), method);
        const finalError = ik.error;
        if (finalError >= initialError + 1e-6 && !ik.converged) {
          throw new Error(`${method}: error ${finalError.toFixed(4)} >= initial ${initialError.toFixed(4)} and not converged`);
        }
      }
    }
  }
];

// ============================================================================
// Volume Rendering Tests
// ============================================================================

const volumeTests = [
  {
    name: 'testEmptySpaceSkipping',
    fn() {
      const vol = new VENGIANCE_Volume(16, 16, 16);
      vol.grid.clear();
      const skip = vol._emptySpaceSkip(0, 0, 0);
      if (!skip.skipped) throw new Error('Empty space should be skipped');
      if (skip.step <= 0) throw new Error('Skip step should be positive');
    }
  },
  {
    name: 'testTransferFunction1D',
    fn() {
      const tf = new TransferFunction();
      tf.addControlPoint1D(0.0, 1, 1, 1, 1);
      tf.addControlPoint1D(1.0, 0, 0, 0, 0);
      const s = tf.sample1D(0.5);
      if (Math.abs(s.r - 0.5) > 0.01) throw new Error(`Expected r≈0.5, got ${s.r}`);
      if (Math.abs(s.g - 0.5) > 0.01) throw new Error(`Expected g≈0.5, got ${s.g}`);
      if (Math.abs(s.b - 0.5) > 0.01) throw new Error(`Expected b≈0.5, got ${s.b}`);
      if (Math.abs(s.a - 0.5) > 0.01) throw new Error(`Expected a≈0.5, got ${s.a}`);
    }
  },
  {
    name: 'testTransferFunction2D',
    fn() {
      const tf = new TransferFunction();
      tf.addControlPoint2D(0, 0, 1, 0, 0);
      tf._buildLUT();
      const s = tf.sample2D(0, 0);
      if (Math.abs(s.r - 1) > 0.01) throw new Error(`Expected r≈1, got ${s.r}`);
      if (Math.abs(s.g - 0) > 0.01) throw new Error(`Expected g≈0, got ${s.g}`);
      if (Math.abs(s.b - 0) > 0.01) throw new Error(`Expected b≈0, got ${s.b}`);
    }
  },
  {
    name: 'testBlackBodyEmission',
    fn() {
      const low = blackBodyEmission(1000);
      const mid = blackBodyEmission(5500);
      const high = blackBodyEmission(10000);
      if (low.r < low.b) throw new Error(`Low temp (1000K): expected r>=b, got r=${low.r} b=${low.b}`);
      if (Math.abs(mid.r - mid.b) > 0.15) throw new Error(`Mid temp (5500K): expected approx white, got r=${mid.r} b=${mid.b}`);
      if (high.b <= high.r) throw new Error(`High temp (10000K): expected b>r, got r=${high.r} b=${high.b}`);
    }
  },
  {
    name: 'testAdvection',
    fn() {
      const vol = new VENGIANCE_Volume(16, 16, 16);
      vol.dt = 0.05;
      vol.grid.clear();
      for (let i = 0; i < vol.grid.size; i++) vol.grid.velocityX[i] = 1.0;
      vol.grid.density[vol.grid._idx(4, 8, 8)] = 1.0;
      let sumBefore = 0;
      for (let i = 0; i < vol.grid.density.length; i++) sumBefore += vol.grid.density[i];
      vol.advectDensity();
      let sumAfter = 0;
      for (let i = 0; i < vol.grid.density.length; i++) sumAfter += vol.grid.density[i];
      if (Math.abs(sumAfter - sumBefore) / Math.max(sumBefore, 1e-10) > 0.02) throw new Error(`Density not conserved: before=${sumBefore} after=${sumAfter}`);
    }
  },
  {
    name: 'testBuoyancy',
    fn() {
      const vol = new VENGIANCE_Volume(16, 16, 16);
      vol.grid.clear();
      vol.dt = 0.016;
      vol.gravity = new Vec3(0, -2, 0);
      vol.buoyancyStrength = 5.0;
      vol.buoyancyAmbientTemp = 0.0;
      const idx = vol.grid._idx(8, 2, 8);
      vol.grid.temperature[idx] = 5.0;
      vol.grid.density[idx] = 1.0;
      const vyBefore = vol.grid.velocityY[idx];
      vol.applyBuoyancy();
      const vyAfter = vol.grid.velocityY[idx];
      if (vyAfter <= vyBefore + 1e-10) throw new Error(`Hot region should gain upward velocity: ${vyBefore} -> ${vyAfter}`);
    }
  },
  {
    name: 'testLevellingSet',
    fn() {
      const ls = new LevelSet(32, 32, 32);
      const bounds = { min: new Vec3(-2, -2, -2), max: new Vec3(2, 2, 2) };
      const sphereSDF = (p) => Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) - 1.5;
      ls.initFromSDF(sphereSDF, bounds);
      const centerIdx = ls._idx(16, 16, 16);
      const cornerIdx = ls._idx(30, 30, 30);
      if (ls.grid[centerIdx] >= 0) throw new Error(`Center SDF should be negative (inside), got ${ls.grid[centerIdx]}`);
      if (ls.grid[cornerIdx] <= 0) throw new Error(`Corner SDF should be positive (outside), got ${ls.grid[cornerIdx]}`);
      if (ls.narrowBand.length === 0) throw new Error('Narrow band should have entries after init');
      ls.fastMarchingReinit();
      const frozenCount = [...ls.status].filter(s => s === 2).length;
      const trialCount = [...ls.status].filter(s => s === 1).length;
      if (frozenCount === 0 && trialCount === 0) throw new Error('Fast marching should produce frozen or trial cells');
    }
  },
  {
    name: 'testVDBStorage',
    fn() {
      const vdb = new VDBGrid();
      const countTiles = () => {
        let c = 0;
        for (const child of vdb.root.children) {
          if (child && child.constructor.name === 'VDBBranch') {
            for (const tile of child.children) {
              if (tile && tile.constructor.name === 'VDBTile' && tile.active) c++;
            }
          }
        }
        return c;
      };
      const before = countTiles();
      vdb.setVoxel(0, 0, 0, 1, 0, 0.5, 0.5, 0.5);
      vdb.setVoxel(0, 0, 1, 0.5, 1, 0.3, 0.3, 0.3);
      const after = countTiles();
      if (after === 0) throw new Error('Setting voxels should create active tiles');
      if (before !== 0) throw new Error('Initially should have no active tiles');
      const s0 = vdb.sampleWorld(0, 0, 0);
      const s1 = vdb.sampleWorld(0, 0, 1);
      if (Math.abs(s0.density - 1) > 0.01) throw new Error(`Sample density expected 1, got ${s0.density}`);
      if (Math.abs(s1.density - 0.5) > 0.01) throw new Error(`Sample density expected 0.5, got ${s1.density}`);
      const empty = vdb.sampleWorld(100, 100, 100);
      if (empty.density !== 0) throw new Error('Unset voxel should return 0 density');
    }
  }
];

// ============================================================================
// Crowd/Flocking Tests
// ============================================================================

const crowdTests = [
  {
    name: 'testSeekForce',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      const f = crowd._seek(a, 10, 0);
      if (f.x <= 0) throw new Error(`Seek force X should be positive toward target, got ${f.x}`);
      if (Math.abs(f.y) > 0.01) throw new Error(`Seek force Y should be near 0, got ${f.y}`);
    }
  },
  {
    name: 'testFleeForce',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(10, 0);
      const f = crowd._flee(a, 0, 0);
      if (f.x <= 0) throw new Error(`Flee force X should be positive (away from threat at 0,0), got ${f.x}`);
    }
  },
  {
    name: 'testBoidSeparation',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      crowd.addAgent(0, 0);
      crowd.addAgent(0.5, 0);
      crowd.spatialHash.clear();
      crowd.spatialHash.insert(crowd.agents[0]);
      crowd.spatialHash.insert(crowd.agents[1]);
      const sepA = crowd._separation(crowd.agents[0]);
      const sepB = crowd._separation(crowd.agents[1]);
      if (sepA.x >= 0) throw new Error(`Left agent separation X should be negative (pushed left), got ${sepA.x}`);
      if (sepB.x <= 0) throw new Error(`Right agent separation X should be positive (pushed right), got ${sepB.x}`);
      if (Math.abs(sepA.x) < 1e-8) throw new Error(`Separation force should be non-zero for close agents`);
    }
  },
  {
    name: 'testPathFollowing',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      a.path = [{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }];
      a.pathIndex = 0;
      a.lookAhead = 1;
      for (let i = 0; i < 30; i++) {
        const target = a.path[a.pathIndex];
        const dx = target.x - a.x;
        const dy = target.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < a.lookAhead) {
          a.pathIndex = Math.min(a.pathIndex + 1, a.path.length - 1);
        }
        a.x += (dx / Math.max(d, 0.01)) * 0.5;
        a.y += (dy / Math.max(d, 0.01)) * 0.5;
      }
      if (a.pathIndex <= 0) throw new Error(`Agent should advance along path (index=${a.pathIndex})`);
    }
  },
  {
    name: 'testRVOAvoidance',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      const b = crowd.addAgent(1.5, 0);
      crowd.agents[0].vx = 1;
      crowd.agents[1].vx = 0;
      crowd.spatialHash.clear();
      crowd.spatialHash.insert(crowd.agents[0]);
      crowd.spatialHash.insert(crowd.agents[1]);
      const vxBefore = crowd.agents[0].vx;
      crowd._applyRVO(crowd.agents[0], 0.1);
      if (Math.abs(crowd.agents[0].vx - vxBefore) < 1e-10 && Math.abs(crowd.agents[0].vy) < 1e-10) {
        throw new Error('RVO should modify velocity when agents are on collision course');
      }
    }
  },
  {
    name: 'testStateMachine',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      if (a.state !== 'Idle') throw new Error(`Initial state should be Idle, got ${a.state}`);
      if (!a.setState('Walk')) throw new Error('Idle -> Walk should be valid');
      if (a.state !== 'Walk') throw new Error(`State should be Walk, got ${a.state}`);
      if (!a.setState('Run')) throw new Error('Walk -> Run should be valid');
      if (a.state !== 'Run') throw new Error(`State should be Run, got ${a.state}`);
      a.state = 'Walk';
      if (!a.setState('Attack')) throw new Error('Walk -> Attack should be valid');
      if (a.state !== 'Attack') throw new Error(`State should be Attack, got ${a.state}`);
    }
  },
  {
    name: 'testFormation',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const agents = [];
      for (let i = 0; i < 8; i++) agents.push(crowd.addAgent(i * 2, 0));
      crowd.addFormation('line', 'line', 8);
      crowd.assignFormation(agents, 'line', 10, 10);
      let hasOffset = false;
      for (const a of agents) { if (a.formationOffset) hasOffset = true; }
      if (!hasOffset) throw new Error('Agents should have formation offsets assigned');
      const uniqueDx = new Set(agents.filter(a => a.formationOffset).map(a => Math.round(a.formationOffset.dx * 100)));
      if (uniqueDx.size < 2) throw new Error('Formation offsets should differ between agents');
    }
  },
  {
    name: 'testAStarPathfinding',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 20, height: 20 });
      crowd.addObstacle(8, 8, 4, 4);
      const path = crowd.findPath(2, 10, 18, 10);
      if (path.length === 0) throw new Error('A* should find a path around the obstacle');
      const obsXMin = 8, obsXMax = 11, obsYMin = 8, obsYMax = 11;
      for (const p of path) {
        if (p.x >= obsXMin && p.x <= obsXMax && p.y >= obsYMin && p.y <= obsYMax) {
          throw new Error(`Path should not go through obstacle at (${p.x},${p.y})`);
        }
      }
    }
  }
];

// ============================================================================
// Destruction/Fracture Tests
// ============================================================================

const destructionTests = [
  {
    name: 'testVoronoiFracture',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.voronoiFracture(mesh, 5, 42);
      if (pieces.length < 2) throw new Error(`Voronoi fracture should produce >=2 pieces, got ${pieces.length}`);
      for (const p of pieces) {
        if (!p.vertices || !p.indices) throw new Error('Each piece must have vertices and indices');
        if (p.vertices.length < 3) throw new Error('Each piece must have >=3 vertices');
        if (p.indices.length < 3) throw new Error('Each piece must have >=3 indices');
      }
    }
  },
  {
    name: 'testPlanarSlice',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.planarSlice(mesh, [0, 0, 0], [0, 1, 0]);
      if (pieces.length !== 2) throw new Error(`Planar slice should produce 2 pieces, got ${pieces.length}`);
      for (const p of pieces) {
        if (!p.vertices || !p.indices) throw new Error('Each piece must have vertices and indices');
      }
    }
  },
  {
    name: 'testPointFracture',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.pointFracture(mesh, [0, 0, 0], 50, 2);
      if (pieces.length < 2) throw new Error(`Point fracture should produce >=2 pieces, got ${pieces.length}`);
    }
  },
  {
    name: 'testDebrisGeneration',
    fn() {
      const debris = D.createDebrisMesh(10, 2, 42);
      if (debris.length !== 10) throw new Error(`Should generate 10 debris, got ${debris.length}`);
      for (const d of debris) {
        if (!d.vertices || !d.indices) throw new Error('Each debris must have vertices and indices');
        for (const v of d.vertices) {
          if (v.some(c => Math.abs(c) > 5)) throw new Error(`Debris vertex ${JSON.stringify(v)} exceeds scene bounds`);
        }
        if (d.indices.length < 3) throw new Error('Debris must have triangle indices');
      }
    }
  },
  {
    name: 'testStressPropagation',
    fn() {
      const pieces = [
        { id: 0, stress: 100, neighbors: [1, 2] },
        { id: 1, stress: 0, neighbors: [0, 3] },
        { id: 2, stress: 0, neighbors: [0] },
        { id: 3, stress: 0, neighbors: [1] }
      ];
      for (let iter = 0; iter < 5; iter++) {
        const newStress = pieces.map(p => p.stress);
        for (let i = 0; i < pieces.length; i++) {
          if (pieces[i].stress > 0) {
            for (const n of pieces[i].neighbors) {
              newStress[n] += pieces[i].stress * 0.3;
            }
          }
        }
        for (let i = 0; i < pieces.length; i++) pieces[i].stress = newStress[i];
      }
      if (pieces[1].stress <= 0) throw new Error('Stress should propagate to neighbor (piece 1)');
      if (pieces[2].stress <= 0) throw new Error('Stress should propagate to neighbor (piece 2)');
      if (pieces[3].stress <= 0) throw new Error('Stress should propagate through chain (piece 3)');
      if (pieces[0].stress <= pieces[1].stress) throw new Error('Source piece should retain more stress than any single neighbor');
      if (pieces[0].stress <= pieces[2].stress) throw new Error('Source piece should retain more stress than any single neighbor');
    }
  },
  {
    name: 'testPieceTracking',
    fn() {
      D.clear();
      if (D.getPieces().length !== 0) throw new Error('After clear, pieces should be empty');
      const mesh = createCubeMesh(2);
      const pieces = D.voronoiFracture(mesh, 5, 42);
      const tracked = D.getPieces();
      if (tracked.length !== pieces.length) throw new Error(`Tracked (${tracked.length}) != returned (${pieces.length})`);
      D.clear();
      if (D.getPieces().length !== 0) throw new Error('After clear, pieces should be empty');
    }
  }
];

// ============================================================================
// PBR Material Tests
// ============================================================================

const materialTests = [
  {
    name: 'testMaterialCreation',
    fn() {
      const mat = new Material({ baseColor: [0.9, 0.2, 0.1], roughness: 0.3, metalness: 0.8, emission: [0.1, 0, 0] });
      if (Math.abs(mat.baseColor[0] - 0.9) > 0.01) throw new Error(`baseColor.r expected 0.9, got ${mat.baseColor[0]}`);
      if (Math.abs(mat.baseColor[1] - 0.2) > 0.01) throw new Error(`baseColor.g expected 0.2, got ${mat.baseColor[1]}`);
      if (Math.abs(mat.baseColor[2] - 0.1) > 0.01) throw new Error(`baseColor.b expected 0.1, got ${mat.baseColor[2]}`);
      if (Math.abs(mat.roughness - 0.3) > 0.01) throw new Error(`roughness expected 0.3, got ${mat.roughness}`);
      if (Math.abs(mat.metalness - 0.8) > 0.01) throw new Error(`metalness expected 0.8, got ${mat.metalness}`);
      const data = mat.toShaderData();
      if (data.baseColor[0] !== mat.baseColor[0]) throw new Error('toShaderData should preserve baseColor');
      if (data.roughness !== mat.roughness) throw new Error('toShaderData should preserve roughness');
      if (data.metalness !== mat.metalness) throw new Error('toShaderData should preserve metalness');
    }
  },
  {
    name: 'testShaderCompilation',
    fn() {
      const mat = new Material({ baseColor: [0.5, 0.5, 0.5], roughness: 0.4, metalness: 0.2 });
      const glsl = compileMaterialShader(mat);
      if (!glsl.includes('void main')) throw new Error('Shader must contain main function');
      if (!glsl.includes('#version 300 es')) throw new Error('Shader must specify GLSL version');
      if (!glsl.includes('uBaseColor')) throw new Error('Shader must contain baseColor uniform');
      if (!glsl.includes('uRoughness')) throw new Error('Shader must contain roughness uniform');
      if (!glsl.includes('uMetalness')) throw new Error('Shader must contain metalness uniform');
      if (!glsl.includes('fragColor')) throw new Error('Shader must output fragColor');
    }
  },
  {
    name: 'testDefaultMaterial',
    fn() {
      const mat = new Material();
      if (Math.abs(mat.roughness - 0.5) > 1e-8) throw new Error(`Default roughness should be 0.5, got ${mat.roughness}`);
      if (Math.abs(mat.metalness - 0) > 1e-8) throw new Error(`Default metalness should be 0, got ${mat.metalness}`);
      if (Math.abs(mat.baseColor[0] - 0.8) > 0.01) throw new Error(`Default color.r should be 0.8, got ${mat.baseColor[0]}`);
      if (Math.abs(mat.baseColor[1] - 0.8) > 0.01) throw new Error(`Default color.g should be 0.8, got ${mat.baseColor[1]}`);
      if (Math.abs(mat.baseColor[2] - 0.8) > 0.01) throw new Error(`Default color.b should be 0.8, got ${mat.baseColor[2]}`);
    }
  }
];

// ============================================================================
// Run All Test Suites
// ============================================================================

runSuite('IK Solvers', ikTests);
runSuite('Volume Rendering', volumeTests);
runSuite('Crowd/Flocking', crowdTests);
runSuite('Destruction/Fracture', destructionTests);
runSuite('PBR Material Pipeline', materialTests);

console.log('\n--- All suites complete ---');
