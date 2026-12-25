export class BVHNode {
  constructor() {
    this.min = [0, 0, 0];
    this.max = [0, 0, 0];
    this.children = [];
    this.isLeaf = false;
    this.primitiveOffset = 0;
    this.primitiveCount = 0;
  }
}

const C_TRAV = 1.0;
const C_ISECT = 1.0;
const NUM_BINS = 32;
const MAX_LEAF_SIZE = 4;
const MAX_children = 4;

function surfaceArea(min, max) {
  const dx = max[0] - min[0];
  const dy = max[1] - min[1];
  const dz = max[2] - min[2];
  return 2 * (dx * dy + dy * dz + dx * dz);
}

function triAABB(tri) {
  const min = [
    Math.min(tri.v0[0], tri.v1[0], tri.v2[0]),
    Math.min(tri.v0[1], tri.v1[1], tri.v2[1]),
    Math.min(tri.v0[2], tri.v1[2], tri.v2[2])
  ];
  const max = [
    Math.max(tri.v0[0], tri.v1[0], tri.v2[0]),
    Math.max(tri.v0[1], tri.v1[1], tri.v2[1]),
    Math.max(tri.v0[2], tri.v1[2], tri.v2[2])
  ];
  return { min, max };
}

function mergeAABBInto(target, a) {
  target.min[0] = Math.min(target.min[0], a.min[0]);
  target.min[1] = Math.min(target.min[1], a.min[1]);
  target.min[2] = Math.min(target.min[2], a.min[2]);
  target.max[0] = Math.max(target.max[0], a.max[0]);
  target.max[1] = Math.max(target.max[1], a.max[1]);
  target.max[2] = Math.max(target.max[2], a.max[2]);
}

function chooseSplitAxis(boundsMin, boundsMax) {
  const ext = [
    boundsMax[0] - boundsMin[0],
    boundsMax[1] - boundsMin[1],
    boundsMax[2] - boundsMin[2]
  ];
  if (ext[0] >= ext[1] && ext[0] >= ext[2]) return 0;
  if (ext[1] >= ext[0] && ext[1] >= ext[2]) return 1;
  return 2;
}

function findBestSplit(primBounds, primOrder, lo, hi, boundsMin, boundsMax) {
  const axis = chooseSplitAxis(boundsMin, boundsMax);
  const extent = boundsMax[axis] - boundsMin[axis];

  if (extent < 1e-8) return { axis: -1, splitPos: 0, cost: Infinity };

  const binCount = Math.min(NUM_BINS, hi - lo);
  const binWidth = extent / binCount;
  const invBinWidth = 1 / binWidth;

  const binCounts = new Int32Array(binCount);
  const binBounds = new Array(binCount);
  for (let i = 0; i < binCount; i++) {
    binBounds[i] = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  }

  for (let i = lo; i < hi; i++) {
    const b = primBounds[primOrder[i]];
    let binIdx = ((b.min[axis] + b.max[axis]) * 0.5 - boundsMin[axis]) * invBinWidth;
    if (binIdx < 0) binIdx = 0;
    else if (binIdx >= binCount) binIdx = binCount - 1;
    binIdx = binIdx | 0;
    binCounts[binIdx]++;
    mergeAABBInto(binBounds[binIdx], b);
  }

  const nodeArea = surfaceArea(boundsMin, boundsMax);
  const invNodeArea = 1 / nodeArea;

  const leftCounts = new Int32Array(binCount);
  const leftBounds = new Array(binCount);
  for (let i = 0; i < binCount; i++) {
    leftBounds[i] = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  }

  let runningCount = 0;
  let runningBounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = 0; i < binCount - 1; i++) {
    if (binCounts[i] > 0) {
      runningCount += binCounts[i];
      mergeAABBInto(runningBounds, binBounds[i]);
    }
    leftCounts[i] = runningCount;
    leftBounds[i] = { min: [...runningBounds.min], max: [...runningBounds.max] };
  }

  const rightCounts = new Int32Array(binCount);
  const rightBounds = new Array(binCount);
  for (let i = 0; i < binCount; i++) {
    rightBounds[i] = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  }

  runningCount = 0;
  runningBounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
  for (let i = binCount - 1; i > 0; i--) {
    if (binCounts[i] > 0) {
      runningCount += binCounts[i];
      mergeAABBInto(runningBounds, binBounds[i]);
    }
    rightCounts[i] = runningCount;
    rightBounds[i] = { min: [...runningBounds.min], max: [...runningBounds.max] };
  }

  let bestCost = Infinity;
  let bestSplit = -1;
  for (let i = 0; i < binCount - 1; i++) {
    const nLeft = leftCounts[i];
    const nRight = rightCounts[i];
    if (nLeft === 0 || nRight === 0) continue;
    const areaLeft = surfaceArea(leftBounds[i].min, leftBounds[i].max);
    const areaRight = surfaceArea(rightBounds[i + 1].min, rightBounds[i + 1].max);
    const cost = C_TRAV + C_ISECT * (areaLeft * nLeft + areaRight * nRight) * invNodeArea;
    if (cost < bestCost) {
      bestCost = cost;
      bestSplit = i;
    }
  }

  if (bestSplit === -1) return { axis: -1, splitPos: 0, cost: Infinity };

  const splitPos = boundsMin[axis] + (bestSplit + 1) * binWidth;
  return { axis, splitPos, cost: bestCost };
}

function partitionPrimitives(primBounds, primOrder, lo, hi, axis, splitPos) {
  let mid = lo;
  for (let i = lo; i < hi; i++) {
    const b = primBounds[primOrder[i]];
    const center = (b.min[axis] + b.max[axis]) * 0.5;
    if (center < splitPos) {
      const tmp = primOrder[i];
      primOrder[i] = primOrder[mid];
      primOrder[mid] = tmp;
      mid++;
    }
  }
  if (mid === lo) mid = lo + 1;
  if (mid === hi) mid = hi - 1;
  return mid;
}

function computeBounds(primBounds, primOrder, lo, hi) {
  const bMin = [Infinity, Infinity, Infinity];
  const bMax = [-Infinity, -Infinity, -Infinity];
  for (let i = lo; i < hi; i++) {
    const b = primBounds[primOrder[i]];
    bMin[0] = Math.min(bMin[0], b.min[0]);
    bMin[1] = Math.min(bMin[1], b.min[1]);
    bMin[2] = Math.min(bMin[2], b.min[2]);
    bMax[0] = Math.max(bMax[0], b.max[0]);
    bMax[1] = Math.max(bMax[1], b.max[1]);
    bMax[2] = Math.max(bMax[2], b.max[2]);
  }
  return { min: bMin, max: bMax };
}

function buildBVH4Recursive(primBounds, primOrder, lo, hi) {
  const count = hi - lo;
  const node = new BVHNode();

  if (count <= MAX_LEAF_SIZE) {
    node.isLeaf = true;
    node.primitiveOffset = lo;
    node.primitiveCount = count;
    node.children = [];
    const b = computeBounds(primBounds, primOrder, lo, hi);
    node.min = b.min;
    node.max = b.max;
    return node;
  }

  const bounds = computeBounds(primBounds, primOrder, lo, hi);
  node.min = bounds.min;
  node.max = bounds.max;

  const leafCost = C_ISECT * count;
  const split = findBestSplit(primBounds, primOrder, lo, hi, bounds.min, bounds.max);
  if (split.cost >= leafCost) {
    node.isLeaf = true;
    node.primitiveOffset = lo;
    node.primitiveCount = count;
    node.children = [];
    return node;
  }

  const mid = partitionPrimitives(primBounds, primOrder, lo, hi, split.axis, split.splitPos);
  const leftCount = mid - lo;
  const rightCount = hi - mid;

  const children = [];

  if (leftCount <= MAX_LEAF_SIZE) {
    const child = new BVHNode();
    child.isLeaf = true;
    child.primitiveOffset = lo;
    child.primitiveCount = leftCount;
    child.children = [];
    const b = computeBounds(primBounds, primOrder, lo, mid);
    child.min = b.min;
    child.max = b.max;
    children.push(child);
  } else {
    const leftBounds = computeBounds(primBounds, primOrder, lo, mid);
    const leftSplit = findBestSplit(primBounds, primOrder, lo, mid, leftBounds.min, leftBounds.max);
    const leftLeafCost = C_ISECT * leftCount;

    if (leftSplit.cost < leftLeafCost) {
      const midL = partitionPrimitives(primBounds, primOrder, lo, mid, leftSplit.axis, leftSplit.splitPos);

      if (midL - lo <= MAX_LEAF_SIZE) {
        const c = new BVHNode();
        c.isLeaf = true;
        c.primitiveOffset = lo;
        c.primitiveCount = midL - lo;
        c.children = [];
        const bb = computeBounds(primBounds, primOrder, lo, midL);
        c.min = bb.min;
        c.max = bb.max;
        children.push(c);
      } else {
        children.push(buildBVH4Recursive(primBounds, primOrder, lo, midL));
      }

      if (mid - midL <= MAX_LEAF_SIZE) {
        const c = new BVHNode();
        c.isLeaf = true;
        c.primitiveOffset = midL;
        c.primitiveCount = mid - midL;
        c.children = [];
        const bb = computeBounds(primBounds, primOrder, midL, mid);
        c.min = bb.min;
        c.max = bb.max;
        children.push(c);
      } else {
        children.push(buildBVH4Recursive(primBounds, primOrder, midL, mid));
      }
    } else {
      children.push(buildBVH4Recursive(primBounds, primOrder, lo, mid));
    }
  }

  if (rightCount <= MAX_LEAF_SIZE) {
    const child = new BVHNode();
    child.isLeaf = true;
    child.primitiveOffset = mid;
    child.primitiveCount = rightCount;
    child.children = [];
    const b = computeBounds(primBounds, primOrder, mid, hi);
    child.min = b.min;
    child.max = b.max;
    children.push(child);
  } else {
    const rightBounds = computeBounds(primBounds, primOrder, mid, hi);
    const rightSplit = findBestSplit(primBounds, primOrder, mid, hi, rightBounds.min, rightBounds.max);
    const rightLeafCost = C_ISECT * rightCount;

    if (rightSplit.cost < rightLeafCost) {
      const midR = partitionPrimitives(primBounds, primOrder, mid, hi, rightSplit.axis, rightSplit.splitPos);

      if (midR - mid <= MAX_LEAF_SIZE) {
        const c = new BVHNode();
        c.isLeaf = true;
        c.primitiveOffset = mid;
        c.primitiveCount = midR - mid;
        c.children = [];
        const bb = computeBounds(primBounds, primOrder, mid, midR);
        c.min = bb.min;
        c.max = bb.max;
        children.push(c);
      } else {
        children.push(buildBVH4Recursive(primBounds, primOrder, mid, midR));
      }

      if (hi - midR <= MAX_LEAF_SIZE) {
        const c = new BVHNode();
        c.isLeaf = true;
        c.primitiveOffset = midR;
        c.primitiveCount = hi - midR;
        c.children = [];
        const bb = computeBounds(primBounds, primOrder, midR, hi);
        c.min = bb.min;
        c.max = bb.max;
        children.push(c);
      } else {
        children.push(buildBVH4Recursive(primBounds, primOrder, midR, hi));
      }
    } else {
      children.push(buildBVH4Recursive(primBounds, primOrder, mid, hi));
    }
  }

  if (children.length <= MAX_children) {
    node.isLeaf = false;
    node.children = children;
    return node;
  }

  while (children.length > MAX_children) {
    let bestPairCost = Infinity;
    let bestPairIdx = 0;
    for (let i = 0; i < children.length - 1; i++) {
      const merged = {
        min: [
          Math.min(children[i].min[0], children[i + 1].min[0]),
          Math.min(children[i].min[1], children[i + 1].min[1]),
          Math.min(children[i].min[2], children[i + 1].min[2])
        ],
        max: [
          Math.max(children[i].max[0], children[i + 1].max[0]),
          Math.max(children[i].max[1], children[i + 1].max[1]),
          Math.max(children[i].max[2], children[i + 1].max[2])
        ]
      };
      const area = surfaceArea(merged.min, merged.max);
      const cost = area * (children[i].isLeaf ? children[i].primitiveCount : countChildren(children[i]))
                 + area * (children[i + 1].isLeaf ? children[i + 1].primitiveCount : countChildren(children[i + 1]));
      if (cost < bestPairCost) {
        bestPairCost = cost;
        bestPairIdx = i;
      }
    }

    const parent = new BVHNode();
    parent.isLeaf = false;
    parent.children = [children[bestPairIdx], children[bestPairIdx + 1]];
    parent.min = [
      Math.min(children[bestPairIdx].min[0], children[bestPairIdx + 1].min[0]),
      Math.min(children[bestPairIdx].min[1], children[bestPairIdx + 1].min[1]),
      Math.min(children[bestPairIdx].min[2], children[bestPairIdx + 1].min[2])
    ];
    parent.max = [
      Math.max(children[bestPairIdx].max[0], children[bestPairIdx + 1].max[0]),
      Math.max(children[bestPairIdx].max[1], children[bestPairIdx + 1].max[1]),
      Math.max(children[bestPairIdx].max[2], children[bestPairIdx + 1].max[2])
    ];

    children.splice(bestPairIdx, 2, parent);
  }

  node.isLeaf = false;
  node.children = children;
  return node;
}

function countChildren(node) {
  if (node.isLeaf) return node.primitiveCount;
  let n = 0;
  for (let i = 0; i < node.children.length; i++) n += countChildren(node.children[i]);
  return n;
}

export function buildBVH(triangles) {
  if (!triangles || triangles.length === 0) {
    const root = new BVHNode();
    root.isLeaf = true;
    root.children = [];
    return { root, primitives: [] };
  }

  const primBounds = new Array(triangles.length);
  for (let i = 0; i < triangles.length; i++) {
    primBounds[i] = triAABB(triangles[i]);
  }

  const primOrder = new Int32Array(triangles.length);
  for (let i = 0; i < triangles.length; i++) primOrder[i] = i;

  const root = buildBVH4Recursive(primBounds, primOrder, 0, triangles.length);

  const sortedPrims = new Array(triangles.length);
  for (let i = 0; i < triangles.length; i++) {
    sortedPrims[i] = triangles[primOrder[i]];
  }

  return { root, primitives: sortedPrims };
}

function triIntersect(ray, tri) {
  const edge1 = [tri.v1[0] - tri.v0[0], tri.v1[1] - tri.v0[1], tri.v1[2] - tri.v0[2]];
  const edge2 = [tri.v2[0] - tri.v0[0], tri.v2[1] - tri.v0[1], tri.v2[2] - tri.v0[2]];

  const h = [
    ray.dir[1] * edge2[2] - ray.dir[2] * edge2[1],
    ray.dir[2] * edge2[0] - ray.dir[0] * edge2[2],
    ray.dir[0] * edge2[1] - ray.dir[1] * edge2[0]
  ];
  const a = edge1[0] * h[0] + edge1[1] * h[1] + edge1[2] * h[2];

  if (a > -1e-8 && a < 1e-8) return null;

  const f = 1 / a;
  const s = [ray.origin[0] - tri.v0[0], ray.origin[1] - tri.v0[1], ray.origin[2] - tri.v0[2]];
  const u = f * (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]);

  if (u < 0 || u > 1) return null;

  const q = [
    s[1] * edge1[2] - s[2] * edge1[1],
    s[2] * edge1[0] - s[0] * edge1[2],
    s[0] * edge1[1] - s[1] * edge1[0]
  ];
  const v = f * (ray.dir[0] * q[0] + ray.dir[1] * q[1] + ray.dir[2] * q[2]);

  if (v < 0 || u + v > 1) return null;

  const t = f * (edge2[0] * q[0] + edge2[1] * q[1] + edge2[2] * q[2]);
  if (t < 1e-6) return null;

  const point = [
    ray.origin[0] + ray.dir[0] * t,
    ray.origin[1] + ray.dir[1] * t,
    ray.origin[2] + ray.dir[2] * t
  ];

  let normal;
  if (tri.normal) {
    normal = tri.normal;
  } else {
    const nrm = [
      edge1[1] * edge2[2] - edge1[2] * edge2[1],
      edge1[2] * edge2[0] - edge1[0] * edge2[2],
      edge1[0] * edge2[1] - edge1[1] * edge2[0]
    ];
    const len = Math.sqrt(nrm[0] * nrm[0] + nrm[1] * nrm[1] + nrm[2] * nrm[2]);
    normal = len > 0 ? [nrm[0] / len, nrm[1] / len, nrm[2] / len] : [0, 1, 0];
  }

  return { t, point, normal };
}

function aabbIntersect(ray, min, max) {
  let tmin = -Infinity;
  let tmax = Infinity;

  for (let i = 0; i < 3; i++) {
    const invD = 1 / ray.dir[i];
    let t0 = (min[i] - ray.origin[i]) * invD;
    let t1 = (max[i] - ray.origin[i]) * invD;
    if (invD < 0) { const tmp = t0; t0 = t1; t1 = tmp; }
    tmin = t0 > tmin ? t0 : tmin;
    tmax = t1 < tmax ? t1 : tmax;
    if (tmax < tmin) return null;
  }
  if (tmax < 0) return null;
  return tmin;
}

function traverseClosest(node, ray, primitives, best) {
  const t = aabbIntersect(ray, node.min, node.max);
  if (t === null || t > best.t) return best;

  if (node.isLeaf) {
    for (let i = 0; i < node.primitiveCount; i++) {
      const tri = primitives[node.primitiveOffset + i];
      const hit = triIntersect(ray, tri);
      if (hit && hit.t < best.t) {
        best.t = hit.t;
        best.point = hit.point;
        best.normal = hit.normal;
        best.primitiveIndex = node.primitiveOffset + i;
      }
    }
    return best;
  }

  let closestChild = null;
  let closestT = Infinity;

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const childT = aabbIntersect(ray, child.min, child.max);
    if (childT !== null && childT < closestT) {
      closestT = childT;
      closestChild = child;
    }
  }

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    if (child === closestChild) continue;
    const childT = aabbIntersect(ray, child.min, child.max);
    if (childT !== null && childT < best.t) {
      best = traverseClosest(child, ray, primitives, best);
    }
  }

  if (closestChild) {
    best = traverseClosest(closestChild, ray, primitives, best);
  }

  return best;
}

export function intersectBVH(ray, bvh) {
  const best = { t: Infinity, point: null, normal: null, primitiveIndex: -1 };
  traverseClosest(bvh.root, ray, bvh.primitives, best);
  if (best.t === Infinity) return null;
  return best;
}

function traverseAny(node, ray, primitives) {
  const t = aabbIntersect(ray, node.min, node.max);
  if (t === null) return false;

  if (node.isLeaf) {
    for (let i = 0; i < node.primitiveCount; i++) {
      if (triIntersect(ray, primitives[node.primitiveOffset + i])) return true;
    }
    return false;
  }

  for (let i = 0; i < node.children.length; i++) {
    if (traverseAny(node.children[i], ray, primitives)) return true;
  }
  return false;
}

export function intersectAnyBVH(ray, bvh) {
  return traverseAny(bvh.root, ray, bvh.primitives);
}
