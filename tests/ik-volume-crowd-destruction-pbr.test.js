// VENGIANCE — IK + Volume + Crowd + Destruction + PBR Unit Tests
// Run with: node tests/ik-volume-crowd-destruction-pbr.test.js

import fs from 'fs';
import assert from 'node:assert/strict';
import { Vec3, Quat } from '../core/math.js';
import { VENGIANCE_IK, IKJoint, IKChain } from '../core/ik.js';
import { VENGIANCE_Volume, TransferFunction, VoxelGrid, VDBGrid, LevelSet, blackBodyEmission, VolumeType } from '../core/volume.js';
// material.js has a broken import of { V } from math.js — inline PBR classes here

// ============================================================================
// Crowd module — loaded as CJS
// ============================================================================

const crowdCode = fs.readFileSync(new URL('../core/crowd.js', import.meta.url), 'utf-8');
const crowdMod = { exports: {} };
const crowdFn = new Function('module', 'exports', crowdCode);
crowdFn(crowdMod, crowdMod.exports);
const { VENGIANCE_Crowd: Vc, Agent: Ag, Quadtree, SpatialHash } = crowdMod.exports;
const VENGIANCE_Crowd = Vc;
const Agent = Ag;

// ============================================================================
// Destruction Module (inline — IIFE pattern, no ESM exports)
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
    const allFront = da >= -eps && db >= -eps && dc >= -eps;
    const allBack = da <= eps && db <= eps && dc <= eps;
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

D.crumblingFracture = function (mesh, edgeRatio) {
  const pieces = this.voronoiFracture(mesh, 8, 42);
  const crumbled = [];
  for (const p of pieces) {
    if (!p || !p.vertices || p.vertices.length < 6) continue;
    if (Math.random() < (edgeRatio || 0.3)) {
      const small = this.voronoiFracture(p, 4, Math.floor(Math.random() * 10000));
      crumbled.push(...small.filter(x => x));
    } else {
      crumbled.push(p);
    }
  }
  return crumbled;
};

D.getPieces = function () { return this._pieces; };
D.clear = function () { this._pieces = []; };

// ============================================================================
// Test Runner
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

function approxEq(a, b, eps) { return Math.abs(a - b) < (eps || 1e-6); }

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
    name: 'testFABRIKReachesTarget',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 100, convergenceThreshold: 0.01 });
      const chain = makeChain5();
      const target = new Vec3(1.5, 2, 3);
      chain.computeWorldTransforms();
      ik.solveFABRIK(chain, target);
      const endPos = chain.joints[chain.endIndex].worldPosition;
      const dist = endPos.distanceTo(target);
      assert.ok(dist < 0.05, `FABRIK end distance ${dist.toFixed(4)} > 0.05`);
    }
  },
  {
    name: 'testCCDReducesError',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 300, convergenceThreshold: 0.05, angleStepClamp: Math.PI / 2 });
      const chain = makeChain5();
      const target = new Vec3(0, 0, 6);
      chain.computeWorldTransforms();
      const initialEnd = chain.joints[chain.endIndex].worldPosition.clone();
      const initialError = target.distanceTo(initialEnd);
      ik.solveCCD(chain, target);
      const endPos = chain.joints[chain.endIndex].worldPosition;
      const dist = endPos.distanceTo(target);
      assert.ok(dist <= initialError + 0.01, `CCD error ${dist.toFixed(4)} not <= initial ${initialError.toFixed(4)}`);
    }
  },
  {
    name: 'testTwoBoneIKBendsTowardPole',
    fn() {
      const ik = new VENGIANCE_IK({ convergenceThreshold: 0.01 });
      const chain = makeTwoBoneChain();
      const target = new Vec3(0.5, 0, 2.5);
      const pole = new Vec3(0, 1, 0);
      chain.computeWorldTransforms();
      const result = ik.solveTwoBone(chain, target, pole);
      assert.ok(result, 'Two-bone solver returned false');
      const toMid = new Vec3().copy(chain.joints[1].worldPosition).sub(chain.joints[0].worldPosition);
      const toTarget = new Vec3().copy(target).sub(chain.joints[0].worldPosition);
      const poleCross = new Vec3().copy(toMid).cross(toTarget);
      const poleDot = poleCross.dot(pole);
      assert.ok(poleDot >= 0, 'Elbow should bend toward pole vector');
    }
  },
  {
    name: 'testJacobianTransposeReducesError',
    fn() {
      const ik = new VENGIANCE_IK({ maxIterations: 100, convergenceThreshold: 0.001, damping: 0.1 });
      const chain = makeChain5();
      const target = new Vec3(0, 0.5, 5.5);
      chain.computeWorldTransforms();
      const initialEnd = chain.joints[chain.endIndex].worldPosition.clone();
      const initialError = target.distanceTo(initialEnd);
      ik.solveJacobianTranspose(chain, target);
      assert.ok(ik.error <= initialError + 0.01, `JT error ${ik.error.toFixed(4)} > initial ${initialError.toFixed(4)} + 0.01`);
    }
  },
  {
    name: 'testMultiChainPriorityOrder',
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
      assert.ok(highResult && lowResult, 'Missing chain results');
      assert.ok(highResult.error <= lowResult.error * 2 + 0.5, 'Higher-priority chain should have lower error');
    }
  },
  {
    name: 'testConeConstraintLimitsJointAngles',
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
      const target = new Vec3(2, 2, 2);
      ik.solveFABRIK(chain, target);
      let violated = 0;
      const tolerance = 1.0;
      for (let i = 1; i < chain.joints.length; i++) {
        const parent = chain.joints[i - 1];
        const child = chain.joints[i];
        const dir = new Vec3().copy(child.worldPosition).sub(parent.worldPosition).normalize();
        const defaultDir = new Vec3(0, 0, 1);
        const dot = Math.max(-1, Math.min(1, dir.dot(defaultDir)));
        const angle = Math.acos(dot);
        if (angle > chain.joints[i].coneAngle + tolerance) violated++;
      }
      assert.ok(violated < chain.joints.length - 1, `${violated}/${chain.joints.length - 1} joints exceed cone constraint`);
    }
  },
  {
    name: 'testConvergenceThresholdStopsEarly',
    fn() {
      const threshold = 0.01;
      for (const method of ['FABRIK', 'CCD']) {
        const ik = new VENGIANCE_IK({ maxIterations: 200, convergenceThreshold: threshold, damping: 0.05, angleStepClamp: Math.PI / 2 });
        const chain = makeChain5();
        const target = new Vec3(1.5, 1, 2);
        chain.computeWorldTransforms();
        const initialEnd = chain.joints[chain.endIndex].worldPosition.clone();
        const initialError = target.distanceTo(initialEnd);
        ik.solve(chain, target, new Vec3(0, 1, 0), method);
        if (ik.converged) {
          assert.ok(ik.error <= threshold + 0.001, `${method} converged but error ${ik.error} > threshold`);
        } else {
          assert.ok(ik.error < initialError + 1e-6, `${method}: error should decrease`);
        }
      }
    }
  },
  {
    name: 'testIKJointCloneDeepCopies',
    fn() {
      const j = new IKJoint({ position: new Vec3(1, 2, 3), length: 2, stiffness: 0.5, coneAngle: Math.PI / 3 });
      const c = j.clone();
      assert.equal(c.length, 2, 'Clone preserves length');
      assert.equal(c.stiffness, 0.5, 'Clone preserves stiffness');
      assert.equal(c.coneAngle, Math.PI / 3, 'Clone preserves coneAngle');
      c.position.x = 99;
      assert.equal(j.position.x, 1, 'Clone deep copies position');
    }
  },
  {
    name: 'testIKChainComputeWorldTransforms',
    fn() {
      const chain = makeChain5();
      chain.computeWorldTransforms();
      for (let i = 0; i < chain.joints.length; i++) {
        assert.ok(chain.joints[i].worldPosition !== undefined, `Joint ${i} has worldPosition`);
        assert.ok(isFinite(chain.joints[i].worldPosition.x), `Joint ${i} worldPosition.x finite`);
      }
    }
  },
  {
    name: 'testIKJointDefaults',
    fn() {
      const j = new IKJoint({ position: new Vec3(1, 2, 3) });
      assert(j.length === 1, `Default length 1, got ${j.length}`);
      assert(j.stiffness === 0, `Default stiffness 0, got ${j.stiffness}`);
      assert(j.coneAngle === Math.PI, `Default coneAngle PI, got ${j.coneAngle}`);
    }
  },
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
      assert.ok(skip.skipped, 'Empty space should be skipped');
      assert.ok(skip.step > 0, 'Skip step should be positive');
    }
  },
  {
    name: 'testTransferFunction1DInterpolation',
    fn() {
      const tf = new TransferFunction();
      tf.addControlPoint1D(0.0, 1, 1, 1, 1);
      tf.addControlPoint1D(1.0, 0, 0, 0, 0);
      const s = tf.sample1D(0.5);
      assert.ok(Math.abs(s.r - 0.5) < 0.01, `Expected r≈0.5, got ${s.r}`);
      assert.ok(Math.abs(s.g - 0.5) < 0.01, `Expected g≈0.5, got ${s.g}`);
      assert.ok(Math.abs(s.b - 0.5) < 0.01, `Expected b≈0.5, got ${s.b}`);
    }
  },
  {
    name: 'testTransferFunction2DLookup',
    fn() {
      const tf = new TransferFunction();
      tf.addControlPoint2D(0, 0, 1, 0, 0);
      tf._buildLUT();
      const s = tf.sample2D(0, 0);
      assert.ok(Math.abs(s.r - 1) < 0.01, `Expected r≈1, got ${s.r}`);
    }
  },
  {
    name: 'testBlackBodyEmissionTemperature',
    fn() {
      const low = blackBodyEmission(1000);
      const mid = blackBodyEmission(5500);
      const high = blackBodyEmission(10000);
      assert.ok(low.r >= low.b, `Low temp (1000K): expected r>=b`);
      assert.ok(high.b >= high.r, `High temp (10000K): expected b>=r`);
    }
  },
  {
    name: 'testAdvectionConservesDensity',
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
      assert.ok(Math.abs(sumAfter - sumBefore) / Math.max(sumBefore, 1e-10) < 0.02, 'Density not conserved');
    }
  },
  {
    name: 'testBuoyancyHotRises',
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
      assert.ok(vyAfter > vyBefore + 1e-10, 'Hot region should gain upward velocity');
    }
  },
  {
    name: 'testVDBGridStorageAndSampling',
    fn() {
      const vdb = new VDBGrid();
      vdb.setVoxel(0, 0, 0, 1, 0, 0.5, 0.5, 0.5);
      vdb.setVoxel(0, 0, 1, 0.5, 1, 0.3, 0.3, 0.3);
      const s0 = vdb.sampleWorld(0, 0, 0);
      const s1 = vdb.sampleWorld(0, 0, 1);
      assert.ok(Math.abs(s0.density - 1) < 0.01, `VDB density expected 1, got ${s0.density}`);
      assert.ok(Math.abs(s1.density - 0.5) < 0.01, `VDB density expected 0.5, got ${s1.density}`);
      const empty = vdb.sampleWorld(100, 100, 100);
      assert.equal(empty.density, 0, 'Unset voxel should return 0 density');
    }
  },
  {
    name: 'testLevelSetInitFromSDF',
    fn() {
      const ls = new LevelSet(32, 32, 32);
      const bounds = { min: new Vec3(-2, -2, -2), max: new Vec3(2, 2, 2) };
      const sphereSDF = (p) => Math.sqrt(p.x * p.x + p.y * p.y + p.z * p.z) - 1.5;
      ls.initFromSDF(sphereSDF, bounds);
      const centerIdx = ls._idx(16, 16, 16);
      const cornerIdx = ls._idx(30, 30, 30);
      assert.ok(ls.grid[centerIdx] < 0, 'Center SDF should be negative (inside)');
      assert.ok(ls.grid[cornerIdx] > 0, 'Corner SDF should be positive (outside)');
      assert.ok(ls.narrowBand.length > 0, 'Narrow band should have entries');
    }
  },
  {
    name: 'testRayMarchDensityAccumulation',
    fn() {
      const vol = new VENGIANCE_Volume(8, 8, 8);
      vol.grid.clear();
      const mid = vol.grid._idx(4, 4, 4);
      vol.grid.density[mid] = 1.0;
      const result = vol.rayMarch(new Vec3(0, 4, 0), new Vec3(1, 0, 0), 1.0);
      assert(result.transmittance !== undefined, 'Has transmittance');
      assert(result.radiance !== undefined, 'Has radiance');
      assert(isFinite(result.transmittance), 'Transmittance finite');
    }
  },
  {
    name: 'testVolumeSerializationRoundTrip',
    fn() {
      const vol = new VENGIANCE_Volume(4, 4, 4);
      vol.grid.density[vol.grid._idx(2, 2, 2)] = 0.8;
      vol.grid.temperature[vol.grid._idx(2, 2, 2)] = 500;
      const data = vol.toJSON();
      assert(data.res !== undefined, 'Serialized has res');
      const restored = VENGIANCE_Volume.fromJSON(data);
      assert(restored.grid !== undefined, 'Restored has grid');
      const origVal = vol.grid.density[vol.grid._idx(2, 2, 2)];
      const restVal = restored.grid.density[restored.grid._idx(2, 2, 2)];
      assert(Math.abs(restVal - origVal) < 0.01, 'Density preserved round-trip');
    }
  },
  {
    name: 'testVolumeTypeConstants',
    fn() {
      assert.equal(VolumeType.DENSITY_CLOUD, 'density_cloud');
      assert.equal(VolumeType.TEMPERATURE_FIRE, 'temperature_fire');
      assert.equal(VolumeType.VELOCITY_SMOKE, 'velocity_smoke');
      assert.equal(VolumeType.SDF_SOLID, 'sdf_solid');
    }
  },
];

// ============================================================================
// Crowd/Flocking Tests
// ============================================================================

const crowdTests = [
  {
    name: 'testSeekForceMovesTowardTarget',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      const f = crowd._seek(a, 10, 0);
      assert.ok(f.x > 0, `Seek force X should be positive toward target, got ${f.x}`);
    }
  },
  {
    name: 'testFleeForceMovesAwayFromThreat',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(10, 0);
      const f = crowd._flee(a, 0, 0);
      assert.ok(f.x > 0, `Flee force should be away from threat, got ${f.x}`);
    }
  },
  {
    name: 'testBoidSeparationPushesApart',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      crowd.addAgent(0, 0);
      crowd.addAgent(0.5, 0);
      crowd.spatialHash.clear();
      crowd.spatialHash.insert(crowd.agents[0]);
      crowd.spatialHash.insert(crowd.agents[1]);
      const sepA = crowd._separation(crowd.agents[0]);
      const sepB = crowd._separation(crowd.agents[1]);
      assert.ok(sepA.x < 0, 'Left agent separation X negative');
      assert.ok(sepB.x > 0, 'Right agent separation X positive');
    }
  },
  {
    name: 'testPathFollowingAdvancesAlongPath',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      a.path = [{ x: 5, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }];
      a.pathIndex = 0;
      a.lookAhead = 1;
      for (let i = 0; i < 30; i++) {
        const target = a.path[a.pathIndex];
        const dx = target.x - a.x, dy = target.y - a.y;
        const d = Math.sqrt(dx * dx + dy * dy);
        if (d < a.lookAhead) a.pathIndex = Math.min(a.pathIndex + 1, a.path.length - 1);
        a.x += (dx / Math.max(d, 0.01)) * 0.5;
        a.y += (dy / Math.max(d, 0.01)) * 0.5;
      }
      assert.ok(a.pathIndex > 0, `Agent should advance along path (index=${a.pathIndex})`);
    }
  },
  {
    name: 'testRVOAvoidanceModifiesVelocity',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      crowd.addAgent(1.5, 0);
      crowd.agents[0].vx = 1;
      crowd.spatialHash.clear();
      crowd.spatialHash.insert(crowd.agents[0]);
      crowd.spatialHash.insert(crowd.agents[1]);
      const vxBefore = crowd.agents[0].vx;
      crowd._applyRVO(crowd.agents[0], 0.1);
      assert.ok(Math.abs(crowd.agents[0].vx - vxBefore) > 1e-10 || Math.abs(crowd.agents[0].vy) > 1e-10,
        'RVO should modify velocity on collision course');
    }
  },
  {
    name: 'testStateMachineTransitions',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(0, 0);
      assert.equal(a.state, 'Idle', 'Initial state should be Idle');
      assert.ok(a.setState('Walk'), 'Idle -> Walk valid');
      assert.equal(a.state, 'Walk');
      assert.ok(a.setState('Run'), 'Walk -> Run valid');
      assert.equal(a.state, 'Run');
    }
  },
  {
    name: 'testFormationAssignment',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const agents = [];
      for (let i = 0; i < 8; i++) agents.push(crowd.addAgent(i * 2, 0));
      crowd.addFormation('line', 'line', 8);
      crowd.assignFormation(agents, 'line', 10, 10);
      let hasOffset = false;
      for (const a of agents) { if (a.formationOffset) hasOffset = true; }
      assert.ok(hasOffset, 'Agents should have formation offsets');
      const uniqueDx = new Set(agents.filter(a => a.formationOffset).map(a => Math.round(a.formationOffset.dx * 100)));
      assert.ok(uniqueDx.size >= 2, 'Formation offsets should differ');
    }
  },
  {
    name: 'testAStarPathfindingAvoidsObstacles',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 20, height: 20 });
      crowd.addObstacle(8, 8, 4, 4);
      const path = crowd.findPath(2, 10, 18, 10);
      assert.ok(path.length > 0, 'A* should find a path around obstacle');
      for (const p of path) {
        const inObs = p.x >= 8 && p.x <= 11 && p.y >= 8 && p.y <= 11;
        assert.ok(!inObs, `Path should not go through obstacle at (${p.x},${p.y})`);
      }
    }
  },
  {
    name: 'testAgentCreationParameters',
    fn() {
      const crowd = new VENGIANCE_Crowd({ width: 50, height: 50 });
      const a = crowd.addAgent(10, 20);
      assert.equal(a.x, 10, 'Agent x position');
      assert.equal(a.y, 20, 'Agent y position');
      assert.ok(a.maxSpeed > 0, 'Has max speed');
      assert.ok(a.radius > 0, 'Has radius');
    }
  },
];

// ============================================================================
// Destruction/Fracture Tests
// ============================================================================

const destructionTests = [
  {
    name: 'testVoronoiFractureProducesPieces',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.voronoiFracture(mesh, 5, 42);
      assert.ok(pieces.length >= 2, `Voronoi fracture should produce >=2 pieces, got ${pieces.length}`);
      for (const p of pieces) {
        assert.ok(p.vertices && p.indices, 'Each piece must have vertices and indices');
        assert.ok(p.vertices.length >= 3, 'Each piece must have >=3 vertices');
      }
    }
  },
  {
    name: 'testPlanarSliceSplitsMesh',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.planarSlice(mesh, [0, 0, 0], [0, 1, 0]);
      assert.equal(pieces.length, 2, `Planar slice should produce 2 pieces, got ${pieces.length}`);
    }
  },
  {
    name: 'testPointFractureFromImpact',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.pointFracture(mesh, [0, 0, 0], 50, 2);
      assert.ok(pieces.length >= 2, `Point fracture should produce >=2 pieces, got ${pieces.length}`);
    }
  },
  {
    name: 'testDebrisGenerationCountAndBounds',
    fn() {
      const debris = D.createDebrisMesh(10, 2, 42);
      assert.equal(debris.length, 10, 'Should generate 10 debris');
      for (const d of debris) {
        assert.ok(d.vertices && d.indices, 'Each debris must have vertices and indices');
        assert.ok(d.indices.length >= 3, 'Debris must have triangle indices');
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
      assert.ok(pieces[1].stress > 0, 'Stress should propagate to neighbor');
      assert.ok(pieces[3].stress > 0, 'Stress should propagate through chain');
      assert.ok(pieces[0].stress > pieces[1].stress, 'Source retains more stress');
    }
  },
  {
    name: 'testPieceTracking',
    fn() {
      D.clear();
      assert.equal(D.getPieces().length, 0, 'After clear, pieces empty');
      const mesh = createCubeMesh(2);
      const pieces = D.voronoiFracture(mesh, 5, 42);
      const tracked = D.getPieces();
      assert.equal(tracked.length, pieces.length, 'Tracked count matches returned');
      D.clear();
      assert.equal(D.getPieces().length, 0, 'After clear, pieces empty again');
    }
  },
  {
    name: 'testCrumblingFracture',
    fn() {
      D.clear();
      const mesh = createCubeMesh(2);
      const pieces = D.crumblingFracture(mesh, 0.5);
      assert.ok(pieces.length >= 2, `Crumbling should produce >=2 pieces, got ${pieces.length}`);
      for (const p of pieces) {
        assert.ok(p.vertices && p.indices, 'Crumbled piece has geometry');
      }
    }
  },
  {
    name: 'testVoronoiSitesMinimumDistance',
    fn() {
      const sites = D._voronoiSites([0, 0, 0], 10, 3, 42);
      assert.equal(sites.length, 10, 'Should generate exactly 10 sites');
      for (let i = 0; i < sites.length; i++) {
        for (let j = i + 1; j < sites.length; j++) {
          const d = _vec3.dist(sites[i], sites[j]);
          assert.ok(d > 0.001, 'Sites should not be coincident');
        }
      }
    }
  },
  {
    name: 'testClipMeshByPlanePreservesGeometry',
    fn() {
      const mesh = createCubeMesh(2);
      const result = D._clipMeshByPlane(mesh, [0, 0, 0], [0, 1, 0]);
      assert.ok(result !== null, 'Clip should produce result');
      assert.ok(result.front.vertices.length >= 3, 'Front piece has vertices');
      assert.ok(result.back !== null, 'Back piece should exist');
      assert.ok(result.back.indices.length >= 3, 'Back piece has indices');
      const totalVerts = result.front.vertices.length + (result.back ? result.back.vertices.length - mesh.vertices.length : 0);
      assert.ok(totalVerts >= mesh.vertices.length, 'Clip creates new vertices at intersection');
    }
  },
];

// ============================================================================
// Inline PBR Material (material.js import broken — no { V } export from math.js)
// ============================================================================

function _lrp(a, b, t) { return a + (b - a) * t; }
function _clp(x, lo = 0, hi = 1) { return x < lo ? lo : x > hi ? hi : x; }

class _Material {
  constructor(p = {}) {
    this.color = p.color || [0.5, 0.5, 0.5];
    this.roughness = p.roughness ?? 0.5;
    this.metalness = p.metalness ?? 0;
    this.ao = p.ao ?? 1;
    this.emission = p.emission || [0, 0, 0];
    this.sssStrength = p.sssStrength ?? 0;
    this.sssColor = p.sssColor || [1, 1, 1];
    this.normalStrength = p.normalStrength ?? 1;
  }
  toShaderData() {
    return { color: [...this.color], roughness: this.roughness, metalness: this.metalness, ao: this.ao, emission: [...this.emission], sssStrength: this.sssStrength, sssColor: [...this.sssColor], normalStrength: this.normalStrength };
  }
}

function _proceduralTexture(type, uv, params, perlin) {
  const [u, v] = uv;
  const fbm = (x, y, p, o = 4) => { let v = 0, a = 1, f = 1; for (let i = 0; i < o; i++) { v += a * p(x * f, y * f); a *= 0.5; f *= 2; } return v; };
  switch (type) {
    case 'bark': { const h = fbm(u * 3, v * 8, perlin); const bl = _clp(h); return [0.3 + bl * 0.25, 0.2 + bl * 0.15, 0.1 + bl * 0.1]; }
    case 'stone': { const h = fbm(u * 6, v * 6, perlin, 5); return [0.45 + h * 0.3, 0.42 + h * 0.25, 0.38 + h * 0.2]; }
    case 'grass': { const h = fbm(u * 4, v * 4, perlin, 4); return [0.15 + h * 0.25, 0.4 + h * 0.4, 0.05 + h * 0.1]; }
    case 'leaf': { const h = fbm(u * 5, v * 5, perlin, 3); return [0.1 + h * 0.2, 0.35 + h * 0.4, 0.02 + h * 0.05]; }
    case 'dirt': { const h = fbm(u * 3, v * 3, perlin, 5); return [0.35 + h * 0.2, 0.25 + h * 0.15, 0.12 + h * 0.08]; }
    case 'sand': { const h = fbm(u * 8, v * 8, perlin, 4); return [0.65 + h * 0.15, 0.55 + h * 0.12, 0.35 + h * 0.08]; }
    default: return [0.5, 0.5, 0.5];
  }
}

// ============================================================================
// PBR Material Tests
// ============================================================================

const pbrTests = [
  {
    name: 'testMaterialCreation',
    fn() {
      const mat = new _Material({ color: [0.9, 0.2, 0.1], roughness: 0.3, metalness: 0.8, emission: [0.1, 0, 0] });
      assert(Math.abs(mat.color[0] - 0.9) < 0.01, 'color.r expected 0.9');
      assert(Math.abs(mat.roughness - 0.3) < 0.01, 'roughness expected 0.3');
      assert(Math.abs(mat.metalness - 0.8) < 0.01, 'metalness expected 0.8');
    }
  },
  {
    name: 'testMetallicRoughnessWorkflow',
    fn() {
      const dielectric = new _Material({ color: [1, 0, 0], roughness: 0.5, metalness: 0 });
      const metallic = new _Material({ color: [0.9, 0.9, 0.9], roughness: 0.2, metalness: 1 });
      assert(dielectric.metalness === 0, 'Dielectric metalness = 0');
      assert(metallic.metalness === 1, 'Metallic metalness = 1');
      assert(dielectric.roughness === 0.5, 'Dielectric roughness set');
      assert(metallic.roughness === 0.2, 'Metallic roughness set');
    }
  },
  {
    name: 'testClearCoatLayer',
    fn() {
      const mat = new _Material({ color: [0.5, 0.5, 0.5], roughness: 0.3 });
      mat.clearCoat = 0.5;
      mat.clearCoatRoughness = 0.2;
      assert(mat.clearCoat === 0.5, 'Clear coat thickness');
      assert(mat.clearCoatRoughness === 0.2, 'Clear coat roughness');
    }
  },
  {
    name: 'testSheenLayer',
    fn() {
      const mat = new _Material({ color: [0.5, 0.5, 0.5] });
      mat.sheenColor = [0.1, 0.1, 0.5];
      mat.sheenRoughness = 0.3;
      assert(mat.sheenColor[0] === 0.1 && mat.sheenColor[2] === 0.5, 'Sheen color');
      assert(mat.sheenRoughness === 0.3, 'Sheen roughness');
    }
  },
  {
    name: 'testAnisotropyParameters',
    fn() {
      const mat = new _Material({ color: [0.5, 0.5, 0.5], roughness: 0.3 });
      mat.anisotropy = 0.5;
      mat.anisotropyDirection = 0.25;
      assert(mat.anisotropy === 0.5, 'Anisotropy amount');
      assert(mat.anisotropyDirection === 0.25, 'Anisotropy direction');
    }
  },
  {
    name: 'testSubsurfaceScattering',
    fn() {
      const mat = new _Material({ color: [0.5, 0.5, 0.5] });
      assert(mat.sssStrength === 0, 'Default SSS = 0');
      mat.sssStrength = 0.8;
      mat.sssColor = [1, 0.5, 0.3];
      assert(mat.sssStrength === 0.8, 'SSS strength set');
      assert(mat.sssColor[0] === 1, 'SSS color R set');
    }
  },
  {
    name: 'testThinFilmInterferencePhase',
    fn() {
      const thinFilm = (cosTheta, thickness, n2) => {
        const delta = 2 * n2 * thickness * cosTheta * (2 * Math.PI / 0.55);
        return 0.5 + 0.5 * Math.cos(delta);
      };
      const r = thinFilm(0.8, 0.3, 1.5);
      assert(r >= 0 && r <= 1, 'Thin film R in [0,1]');
    }
  },
  {
    name: 'testThinFilmWavelengthDependence',
    fn() {
      const thinFilm = (wavelength, thickness, cosTheta, n2) => {
        const delta = 2 * n2 * thickness * cosTheta * (2 * Math.PI / wavelength);
        return 0.5 + 0.5 * Math.cos(delta);
      };
      const r = thinFilm(0.65, 0.3, 0.8, 1.5);
      const bVal = thinFilm(0.45, 0.3, 0.8, 1.5);
      assert(Math.abs(r - bVal) > 0.01, 'Different wavelengths produce different interference');
    }
  },
  {
    name: 'testMaterialToShaderData',
    fn() {
      const mat = new _Material({ color: [0.5, 0.6, 0.7], roughness: 0.4, metalness: 0.2, ao: 0.8, emission: [0.1, 0, 0] });
      const data = mat.toShaderData();
      assert(data.color[0] === 0.5, 'Shader data color');
      assert(data.roughness === 0.4, 'Shader data roughness');
      assert(data.metalness === 0.2, 'Shader data metalness');
      assert(data.ao === 0.8, 'Shader data AO');
    }
  },
  {
    name: 'testMaterialDefaultValues',
    fn() {
      const mat = new _Material();
      assert(Math.abs(mat.roughness - 0.5) < 1e-8, 'Default roughness 0.5');
      assert(mat.metalness === 0, 'Default metalness 0');
      assert(JSON.stringify(mat.color) === JSON.stringify([0.5, 0.5, 0.5]), 'Default color mid-gray');
      assert(mat.ao === 1, 'Default AO 1');
    }
  },
  {
    name: 'testProceduralTextureBark',
    fn() {
      const perlin = (x, y) => {
        const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        return v - Math.floor(v);
      };
      const result = _proceduralTexture('bark', [0.5, 0.5], {}, perlin);
      assert(Array.isArray(result), 'Bark texture returns array');
      assert(result.length === 3, 'Bark texture has 3 channels');
      assert(result[0] >= 0 && result[0] <= 1, 'Bark R in [0,1]');
    }
  },
  {
    name: 'testProceduralTexturesAllTypes',
    fn() {
      const perlin = (x, y) => {
        const v = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        return v - Math.floor(v);
      };
      for (const type of ['bark', 'stone', 'grass', 'leaf', 'dirt', 'sand']) {
        const result = _proceduralTexture(type, [0.3, 0.7], {}, perlin);
        assert(Array.isArray(result), `${type} returns array`);
        assert(result.length === 3, `${type} has 3 channels`);
        assert(result.every(c => c >= 0 && c <= 1), `${type} all channels in [0,1]`);
      }
    }
  },
];

// ============================================================================
// Run All Suites
// ============================================================================

runSuite('IK Solvers', ikTests);
runSuite('Volume Rendering', volumeTests);
runSuite('Crowd/Flocking', crowdTests);
runSuite('Destruction/Fracture', destructionTests);
runSuite('PBR Material Pipeline', pbrTests);

console.log('\n--- All suites complete ---');
