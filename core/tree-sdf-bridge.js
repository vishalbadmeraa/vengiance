// tree-sdf-bridge.js — Converts Weber-Penn TreeStructure to SDF functions
// for the CPU ray marcher in scene-composer.js
// Pure math, no Three.js. ES module.

import { smin } from './sdf.js';

// ---------- helpers ----------

const V3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const V3add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const V3sc = (v, s) => [v[0] * s, v[1] * s, v[2] * s];
const V3dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// ---------- SDF for a single tapered cylinder segment ----------

export function createBranchSegmentSDF(start, end, startRadius, endRadius) {
  const ax = end[0] - start[0];
  const ay = end[1] - start[1];
  const az = end[2] - start[2];
  const axisLen2 = ax * ax + ay * ay + az * az;
  const degenerate = axisLen2 < 1e-6;

  return function branchSegmentSDF(pos) {
    if (degenerate) {
      const dx = pos[0] - start[0], dy = pos[1] - start[1], dz = pos[2] - start[2];
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - startRadius;
    }

    // project pos onto axis, clamp t to [0,1]
    const px = pos[0] - start[0];
    const py = pos[1] - start[1];
    const pz = pos[2] - start[2];
    let t = (px * ax + py * ay + pz * az) / axisLen2;
    if (t < 0) t = 0; else if (t > 1) t = 1;

    // radius at t (linear taper)
    const r = startRadius + t * (endRadius - startRadius);

    // closest point on axis, distance minus radius
    const cx = start[0] + t * ax;
    const cy = start[1] + t * ay;
    const cz = start[2] + t * az;
    const dx = pos[0] - cx, dy = pos[1] - cy, dz = pos[2] - cz;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  };
}

// ---------- full tree SDF from Weber-Penn structure ----------

export function createTreeSDFFromStructure(treeStructure, options = {}) {
  const leafRadius = options.leafRadius || 0.3;
  const leafBlend = options.leafBlend !== undefined ? options.leafBlend : 0.12;
  const branchBlend = options.branchBlend !== undefined ? options.branchBlend : 0.04;
  const trunkBlend = options.trunkBlend !== undefined ? options.trunkBlend : 0.08;

  const { branches, leaves } = treeStructure;

  // pre-build SDF closures for every branch segment
  const segmentSDFs = new Array(branches.length);
  for (let i = 0; i < branches.length; i++) {
    const br = branches[i];
    const endPos = V3add(br.start, V3sc(br.direction, br.length));
    segmentSDFs[i] = createBranchSegmentSDF(br.start, endPos, br.radius, br.endRadius);
  }

  return function treeSDF(pos) {
    let d = Infinity;

    for (let i = 0; i < segmentSDFs.length; i++) {
      const sd = segmentSDFs[i](pos);
      // trunk segments (depth 0) get a wider smooth blend, twigs less
      const depth = branches[i].depth;
      const blend = depth === 0 ? trunkBlend : depth === 1 ? branchBlend : branchBlend * 0.6;
      d = smin(d, sd, blend);
    }

    // leaf clusters — approximate each leaf as a sphere
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      const size = lf.size !== undefined ? lf.size : leafRadius;
      const dx = pos[0] - lf.position[0];
      const dy = pos[1] - lf.position[1];
      const dz = pos[2] - lf.position[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) - size;
      d = smin(d, dist, leafBlend);
    }

    return d;
  };
}

// ---------- material from Weber-Penn structure ----------

export function createTreeMaterialFromStructure(treeStructure, originalTreeData) {
  // colors from the original tree data (bark / leaf)
  const barkColor = (originalTreeData && originalTreeData.barkColor) || [0.28, 0.17, 0.09];
  const leafColor = (originalTreeData && originalTreeData.leafColor) || [0.12, 0.38, 0.06];
  const defaultLeafSize = 0.3;

  // build a lookup of branch leaf colors if the structure carries them
  const branchLeafColors = new Map();
  if (treeStructure.leaves) {
    for (const lf of treeStructure.leaves) {
      if (lf.color) branchLeafColors.set(lf.branchId, lf.color);
    }
  }

  const { branches, leaves } = treeStructure;

  // pre-compute end positions for branch queries
  const branchEnds = branches.map(br => V3add(br.start, V3sc(br.direction, br.length)));

  return function treeMaterial(pos) {
    let bestD = Infinity;
    let bestColor = barkColor;

    // check branches
    for (let i = 0; i < branches.length; i++) {
      const br = branches[i];
      const ab = V3(branchEnds[i], br.start);
      const ap = V3(pos, br.start);
      const ab2 = V3dot(ab, ab);
      const t = Math.max(0, Math.min(1, V3dot(ap, ab) / (ab2 || 1)));
      const r = br.radius + t * (br.endRadius - br.radius);
      const cx = br.start[0] + t * ab[0];
      const cy = br.start[1] + t * ab[1];
      const cz = br.start[2] + t * ab[2];
      const dx = pos[0] - cx, dy = pos[1] - cy, dz = pos[2] - cz;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
      if (dist < bestD) { bestD = dist; bestColor = barkColor; }
    }

    // check leaves
    for (let i = 0; i < leaves.length; i++) {
      const lf = leaves[i];
      const size = lf.size !== undefined ? lf.size : defaultLeafSize;
      const dx = pos[0] - lf.position[0];
      const dy = pos[1] - lf.position[1];
      const dz = pos[2] - lf.position[2];
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) - size;
      if (dist < bestD) {
        bestD = dist;
        bestColor = lf.color || branchLeafColors.get(lf.branchId) || leafColor;
      }
    }

    return bestColor;
  };
}
