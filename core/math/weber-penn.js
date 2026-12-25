// Weber-Penn Tree Generation Algorithm
// Generates realistic tree branch structures with hierarchy of segments

export const SPECIES_PRESETS = {
  oak: {
    trunkLength: [8, 12],
    trunkRadius: [0.8, 1.2],
    trunkSegments: [2, 3],
    primaryCount: [6, 10],
    primaryAngle: [35, 55],
    primaryLengthRatio: [0.5, 0.7],
    primaryHeightRange: [0.3, 0.9],
    secondaryCount: [2, 4],
    secondaryAngle: [30, 60],
    secondaryLengthRatio: [0.3, 0.6],
    twigCount: [1, 3],
    leafDensity: 150,
    leafSize: [0.3, 0.5],
    canopySpread: 1.2,
    droopAmount: 0.1,
    barkDisplacement: 0.02,
    phototropism: 0.3,
    curvatureDecay: 0.7,
  },
  pine: {
    trunkLength: [12, 18],
    trunkRadius: [0.6, 0.9],
    trunkSegments: [3, 4],
    primaryCount: [8, 15],
    primaryAngle: [25, 45],
    primaryLengthRatio: [0.4, 0.6],
    primaryHeightRange: [0.3, 0.95],
    secondaryCount: [1, 3],
    secondaryAngle: [20, 40],
    secondaryLengthRatio: [0.3, 0.5],
    twigCount: [1, 2],
    leafDensity: 300,
    leafSize: [0.15, 0.25],
    canopySpread: 0.6,
    droopAmount: 0.05,
    barkDisplacement: 0.015,
    phototropism: 0.4,
    curvatureDecay: 0.5,
    conicalShape: true,
    bottomBranchRatio: 0.3,
  },
  birch: {
    trunkLength: [10, 15],
    trunkRadius: [0.4, 0.7],
    trunkSegments: [2, 3],
    primaryCount: [8, 14],
    primaryAngle: [40, 70],
    primaryLengthRatio: [0.4, 0.6],
    primaryHeightRange: [0.25, 0.85],
    secondaryCount: [2, 5],
    secondaryAngle: [35, 65],
    secondaryLengthRatio: [0.3, 0.55],
    twigCount: [1, 3],
    leafDensity: 200,
    leafSize: [0.2, 0.35],
    canopySpread: 0.9,
    droopAmount: 0.15,
    barkDisplacement: 0.01,
    phototropism: 0.35,
    curvatureDecay: 0.6,
    whiteBark: true,
  },
  maple: {
    trunkLength: [7, 11],
    trunkRadius: [0.7, 1.1],
    trunkSegments: [2, 3],
    primaryCount: [5, 9],
    primaryAngle: [30, 50],
    primaryLengthRatio: [0.5, 0.75],
    primaryHeightRange: [0.35, 0.9],
    secondaryCount: [2, 4],
    secondaryAngle: [25, 55],
    secondaryLengthRatio: [0.35, 0.6],
    twigCount: [1, 3],
    leafDensity: 180,
    leafSize: [0.35, 0.55],
    canopySpread: 1.3,
    droopAmount: 0.08,
    barkDisplacement: 0.018,
    phototropism: 0.25,
    curvatureDecay: 0.65,
  },
  willow: {
    trunkLength: [9, 14],
    trunkRadius: [0.7, 1.0],
    trunkSegments: [2, 3],
    primaryCount: [6, 12],
    primaryAngle: [45, 75],
    primaryLengthRatio: [0.6, 0.85],
    primaryHeightRange: [0.3, 0.95],
    secondaryCount: [2, 5],
    secondaryAngle: [40, 70],
    secondaryLengthRatio: [0.4, 0.7],
    twigCount: [2, 4],
    leafDensity: 250,
    leafSize: [0.15, 0.3],
    canopySpread: 1.5,
    droopAmount: 0.4,
    barkDisplacement: 0.012,
    phototropism: 0.2,
    curvatureDecay: 0.8,
  },
  spruce: {
    trunkLength: [14, 20],
    trunkRadius: [0.5, 0.8],
    trunkSegments: [3, 5],
    primaryCount: [10, 18],
    primaryAngle: [20, 40],
    primaryLengthRatio: [0.35, 0.55],
    primaryHeightRange: [0.25, 0.95],
    secondaryCount: [1, 3],
    secondaryAngle: [15, 35],
    secondaryLengthRatio: [0.25, 0.45],
    twigCount: [1, 2],
    leafDensity: 350,
    leafSize: [0.1, 0.2],
    canopySpread: 0.5,
    droopAmount: 0.03,
    barkDisplacement: 0.01,
    phototropism: 0.5,
    curvatureDecay: 0.4,
    conicalShape: true,
    bottomBranchRatio: 0.2,
  },
  cedar: {
    trunkLength: [11, 16],
    trunkRadius: [0.6, 0.95],
    trunkSegments: [2, 4],
    primaryCount: [7, 13],
    primaryAngle: [30, 55],
    primaryLengthRatio: [0.45, 0.65],
    primaryHeightRange: [0.3, 0.9],
    secondaryCount: [2, 4],
    secondaryAngle: [25, 50],
    secondaryLengthRatio: [0.3, 0.55],
    twigCount: [1, 3],
    leafDensity: 220,
    leafSize: [0.12, 0.22],
    canopySpread: 0.7,
    droopAmount: 0.12,
    barkDisplacement: 0.014,
    phototropism: 0.35,
    curvatureDecay: 0.55,
    conicalShape: true,
    bottomBranchRatio: 0.25,
  },
  redwood: {
    trunkLength: [18, 28],
    trunkRadius: [1.0, 1.8],
    trunkSegments: [4, 6],
    primaryCount: [8, 14],
    primaryAngle: [20, 45],
    primaryLengthRatio: [0.3, 0.5],
    primaryHeightRange: [0.3, 0.95],
    secondaryCount: [2, 4],
    secondaryAngle: [20, 40],
    secondaryLengthRatio: [0.25, 0.45],
    twigCount: [1, 2],
    leafDensity: 280,
    leafSize: [0.08, 0.18],
    canopySpread: 0.4,
    droopAmount: 0.04,
    barkDisplacement: 0.025,
    phototropism: 0.6,
    curvatureDecay: 0.35,
    conicalShape: true,
    bottomBranchRatio: 0.35,
  },
};

function vec3Normalize(v) {
  const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  if (len < 1e-10) return [0, 1, 0];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function vec3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function vec3Scale(v, s) {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function vec3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function vec3Lerp(a, b, t) {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function angleAxisRotation(axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const t = 1 - c;
  const [x, y, z] = axis;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

function rotateVec3(v, axis, angle) {
  const m = angleAxisRotation(axis, angle);
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

function simpleNoise(x, y, z, seed) {
  const n = Math.sin(x * 12.9898 + y * 78.233 + z * 45.164 + seed * 43758.5453) * 43758.5453;
  return n - Math.floor(n);
}

function displacedDirection(dir, amount, seed) {
  const nx = (simpleNoise(seed, 1.0, 2.0, seed) - 0.5) * amount;
  const ny = (simpleNoise(1.0, seed, 3.0, seed) - 0.5) * amount;
  const nz = (simpleNoise(2.0, 3.0, seed, seed) - 0.5) * amount;
  return vec3Normalize(vec3Add(dir, [nx, ny, nz]));
}

export function generateTreeStructure(species, params = {}, rng = Math.random) {
  const preset = SPECIES_PRESETS[species] || SPECIES_PRESETS.oak;
  const config = { ...preset, ...params };

  let nextId = 0;
  const branches = [];
  const leaves = [];
  const bounds = {
    min: [Infinity, Infinity, Infinity],
    max: [-Infinity, -Infinity, -Infinity],
  };

  function updateBounds(pos) {
    for (let i = 0; i < 3; i++) {
      bounds.min[i] = Math.min(bounds.min[i], pos[i]);
      bounds.max[i] = Math.max(bounds.max[i], pos[i]);
    }
  }

  function rand(min, max) {
    return min + rng() * (max - min);
  }

  function createBranch(parent, depth, startPos, direction, length, radius) {
    const id = nextId++;
    const taper = depth === 0 ? 0.85 : depth === 1 ? 0.7 : 0.6;
    const endRadius = radius * taper;
    const curvature = rand(0.02, 0.08) * Math.pow(config.curvatureDecay, depth);
    const noise = rand(0.01, 0.04) * config.barkDisplacement * 10;

    const branch = {
      id,
      parentId: parent ? parent.id : null,
      depth,
      start: startPos,
      direction: vec3Normalize(direction),
      length,
      radius,
      endRadius,
      children: [],
      leafNodes: [],
      curvature,
      noise,
      generation: depth,
    };

    branches.push(branch);
    updateBounds(startPos);

    const endPos = vec3Add(startPos, vec3Scale(branch.direction, length));
    updateBounds(endPos);

    return branch;
  }

  function generateBranch(parent, depth, params, rng) {
    const preset = SPECIES_PRESETS[params.species || species] || config;
    const rand = (min, max) => min + rng() * (max - min);

    if (depth > 3) return [];

    let countRange, angleRange, lengthRatioRange;

    if (depth === 1) {
      countRange = preset.primaryCount;
      angleRange = preset.primaryAngle;
      lengthRatioRange = preset.primaryLengthRatio;
    } else if (depth === 2) {
      countRange = preset.secondaryCount;
      angleRange = preset.secondaryAngle;
      lengthRatioRange = preset.secondaryLengthRatio;
    } else {
      countRange = preset.twigCount;
      angleRange = [40, 70];
      lengthRatioRange = [0.2, 0.4];
    }

    const count = Math.floor(rand(countRange[0], countRange[1]));
    const newBranches = [];

    const parentEnd = vec3Add(parent.start, vec3Scale(parent.direction, parent.length));

    for (let i = 0; i < count; i++) {
      const t = rand(0.5, 1.0);
      const attachPoint = vec3Lerp(parent.start, parentEnd, t);

      const heightRatio = t;
      const heightBias = preset.conicalShape
        ? (1 - heightRatio) * (preset.bottomBranchRatio || 0.3)
        : 0;

      const angleFromParent = rand(angleRange[0], angleRange[1]) * (Math.PI / 180);
      const rotationAroundParent = rand(0, Math.PI * 2);

      let perpAxis = vec3Cross(parent.direction, [0, 1, 0]);
      if (vec3Dot(perpAxis, perpAxis) < 0.001) {
        perpAxis = vec3Cross(parent.direction, [1, 0, 0]);
      }
      perpAxis = vec3Normalize(perpAxis);

      let branchDir = rotateVec3(parent.direction, perpAxis, angleFromParent);
      branchDir = rotateVec3(branchDir, parent.direction, rotationAroundParent);

      if (depth === 1) {
        const heightFactor = (heightRatio - 0.5) * 2;
        branchDir[1] += heightFactor * 0.2 - preset.droopAmount * 0.5;
      } else {
        branchDir[1] += (rng() - 0.3) * 0.15;
      }

      branchDir = vec3Normalize(branchDir);
      branchDir = displacedDirection(branchDir, preset.barkDisplacement * 50, i + depth * 100);

      const upwardBias = [0, preset.phototropism, 0];
      branchDir = vec3Normalize(vec3Add(branchDir, upwardBias));

      const parentLength = parent.length;
      const branchLength = parentLength * rand(lengthRatioRange[0], lengthRatioRange[1]);
      const branchRadius = parent.radius * rand(0.3, 0.5);

      const child = createBranch(parent, depth, attachPoint, branchDir, branchLength, branchRadius);
      parent.children.push(child.id);
      newBranches.push(child);

      if (depth < 3) {
        const grandchildren = generateBranch(child, depth + 1, { ...params, species }, rng);
        newBranches.push(...grandchildren);
      }

      if (depth >= 2) {
        const leafCount = Math.floor(preset.leafDensity / 20);
        for (let l = 0; l < leafCount; l++) {
          const lt = rand(0.3, 1.0);
          const leafPos = vec3Lerp(child.start, vec3Add(child.start, vec3Scale(child.direction, child.length)), lt);
          const leafNormal = displacedDirection(child.direction, 0.5, l + i * 100 + depth * 1000);
          const leafSize = rand(preset.leafSize[0], preset.leafSize[1]) * (1 - lt * 0.3);

          const leaf = {
            position: leafPos,
            normal: leafNormal,
            size: leafSize,
            rotation: rand(0, Math.PI * 2),
            branchId: child.id,
            type: preset.conicalShape ? 'needle' : 'broadleaf',
          };

          child.leafNodes.push(leaf);
          leaves.push(leaf);
          updateBounds(leafPos);
        }
      }
    }

    return newBranches;
  }

  const trunkLength = rand(config.trunkLength[0], config.trunkLength[1]);
  const trunkRadius = rand(config.trunkRadius[0], config.trunkRadius[1]);
  const trunkSegments = Math.floor(rand(config.trunkSegments[0], config.trunkSegments[1]));

  let trunkDir = vec3Normalize([rand(-0.05, 0.05), 1, rand(-0.05, 0.05)]);
  let currentPos = [0, 0, 0];
  let currentRadius = trunkRadius;

  const trunk = createBranch(null, 0, currentPos, trunkDir, trunkLength / trunkSegments, currentRadius);
  let lastTrunk = trunk;

  for (let s = 1; s < trunkSegments; s++) {
    const segLength = trunkLength / trunkSegments;
    const segDir = displacedDirection(lastTrunk.direction, 0.03, s * 77);
    segDir[1] += config.phototropism * 0.1;
    const segDirNorm = vec3Normalize(segDir);
    const segRadius = currentRadius * 0.92;

    const seg = createBranch(lastTrunk, 0, lastTrunk.start, segDirNorm, segLength, segRadius);
    lastTrunk.children.push(seg.id);
    lastTrunk = seg;
    currentRadius = segRadius;
  }

  const primaryBranches = generateBranch(lastTrunk, 1, { species }, rng);

  return {
    trunk,
    branches,
    leaves,
    bounds,
    species,
  };
}
