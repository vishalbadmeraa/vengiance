import * as THREE from 'three';

// --- Hash-based 3D value noise (no library) ---
const P = new Uint8Array(512);
const perm = new Uint8Array(256);
for (let i = 0; i < 256; i++) perm[i] = i;
for (let i = 255; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [perm[i], perm[j]] = [perm[j], perm[i]];
}
for (let i = 0; i < 512; i++) P[i] = perm[i & 255];

function fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
function lerp(t, a, b) { return a + t * (b - a); }

function grad3d(hash, x, y, z) {
  const h = hash & 15;
  const u = h < 8 ? x : y;
  const v = h < 4 ? y : h === 12 || h === 14 ? x : z;
  return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
}

function noise3D(x, y, z) {
  const X = Math.floor(x) & 255;
  const Y = Math.floor(y) & 255;
  const Z = Math.floor(z) & 255;
  const xf = x - Math.floor(x);
  const yf = y - Math.floor(y);
  const zf = z - Math.floor(z);
  const u = fade(xf);
  const v = fade(yf);
  const w = fade(zf);
  const a = P[X] + Y, aa = P[a] + Z, ab = P[a + 1] + Z;
  const b = P[X + 1] + Y, ba = P[b] + Z, bb = P[b + 1] + Z;
  return lerp(w,
    lerp(v,
      lerp(u, grad3D(P[aa], xf, yf, zf), grad3D(P[ba], xf - 1, yf, zf)),
      lerp(u, grad3D(P[ab], xf, yf - 1, zf), grad3D(P[bb], xf - 1, yf - 1, zf))
    ),
    lerp(v,
      lerp(u, grad3D(P[aa + 1], xf, yf, zf - 1), grad3D(P[ba + 1], xf - 1, yf, zf - 1)),
      lerp(u, grad3D(P[ab + 1], xf, yf - 1, zf - 1), grad3D(P[bb + 1], xf - 1, yf - 1, zf - 1))
    )
  );
}

// --- Helper: build orthonormal frame from axis ---
function buildFrame(dir, out = {}) {
  const up = new THREE.Vector3(0, 1, 0);
  let right = new THREE.Vector3().crossVectors(dir, up);
  if (right.lengthSq() < 1e-6) right.set(1, 0, 0);
  right.normalize();
  const normal = new THREE.Vector3().crossVectors(right, dir).normalize();
  out.right = right;
  out.up = normal;
  return out;
}

// --- Core geometry builder ---
export function createTaperedCylinder(
  start, end,
  startRadius, endRadius,
  lengthSegs = 1, radialSegs = 8,
  options = {}
) {
  const {
    noiseAmount = 0.02,
    noiseFrequency = 3.0,
    uvTiling = true,
    barkTextureScale = 0.15
  } = options;

  const startPos = start instanceof THREE.Vector3 ? start : new THREE.Vector3(...start);
  const endPos   = end   instanceof THREE.Vector3 ? end   : new THREE.Vector3(...end);
  const dir = new THREE.Vector3().subVectors(endPos, startPos);
  const branchLength = dir.length();
  if (branchLength < 1e-6) return null;
  dir.normalize();

  const frame = buildFrame(dir);
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  const vTiling = uvTiling ? branchLength / barkTextureScale : 1.0;

  for (let i = 0; i <= lengthSegs; i++) {
    const t = i / lengthSegs;
    const radius = startRadius + (endRadius - startRadius) * t;
    const center = new THREE.Vector3().lerpVectors(startPos, endPos, t);

    for (let j = 0; j <= radialSegs; j++) {
      const angle = (j / radialSegs) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);

      // Outward normal direction
      const nx = cosA * frame.right.x + sinA * frame.up.x;
      const ny = cosA * frame.right.y + sinA * frame.up.y;
      const nz = cosA * frame.right.z + sinA * frame.up.z;

      // Position on cylinder surface
      let px = center.x + nx * radius;
      let py = center.y + ny * radius;
      let pz = center.z + nz * radius;

      // Noise displacement (more at tip, less at base)
      const depthFactor = 1.0 + t * 0.5;
      const n = noise3D(px * noiseFrequency, py * noiseFrequency, pz * noiseFrequency)
                * noiseAmount * depthFactor;
      px += nx * n;
      py += ny * n;
      pz += nz * n;

      // Recompute normal after displacement
      const displacedDir = new THREE.Vector3(px - center.x, py - center.y, pz - center.z);
      const len = displacedDir.length();
      if (len > 1e-8) displacedDir.divideScalar(len);
      else displacedDir.set(nx, ny, nz);

      positions.push(px, py, pz);
      normals.push(displacedDir.x, displacedDir.y, displacedDir.z);
      uvs.push(j / radialSegs, t * vTiling);
    }
  }

  // Build triangle indices
  const vertsPerRing = radialSegs + 1;
  for (let i = 0; i < lengthSegs; i++) {
    const ringA = i * vertsPerRing;
    const ringB = (i + 1) * vertsPerRing;
    for (let j = 0; j < radialSegs; j++) {
      const a = ringA + j;
      const b = a + 1;
      const c = ringB + j;
      const d = c + 1;
      indices.push(a, c, b);
      indices.push(b, c, d);
    }
  }

  return {
    positions: new Float32Array(positions),
    normals:   new Float32Array(normals),
    uvs:       new Float32Array(uvs),
    indices:   new Uint16Array(indices),
    branchLength
  };
}

// --- Branch mesh: merge all branch geometries ---
export function createBranchMesh(branches, options = {}) {
  const {
    radialSegments = 8,
    lengthSegments = 1,
    noiseAmount = 0.02,
    noiseFrequency = 3.0,
    uvTiling = true,
    species = 'oak',
    barkTextureScale = 0.15,
    material = null
  } = options;

  // Accumulate into single arrays
  const allPos = [];
  const allNorm = [];
  const allUV = [];
  const allIdx = [];
  let vertexOffset = 0;

  for (const branch of branches) {
    const startRadius = branch.radius ?? 0.01;
    const endRadius   = branch.endRadius ?? Math.max(startRadius * 0.4, 0.002);
    const lengthSegs  = branch.lengthSegments ?? lengthSegments;

    // Depth-based noise scaling: thinner branches wobble more
    const depth = branch.depth ?? 0;
    const noiseMult = 1.0 + depth * 0.15;

    const geo = createTaperedCylinder(
      branch.start, branch.end,
      startRadius, endRadius,
      lengthSegs, radialSegments,
      {
        noiseAmount: noiseAmount * noiseMult,
        noiseFrequency,
        uvTiling,
        barkTextureScale
      }
    );
    if (!geo) continue;

    allPos.push(...geo.positions);
    allNorm.push(...geo.normals);
    allUV.push(...geo.uvs);

    // Offset indices for this branch
    for (let k = 0; k < geo.indices.length; k++) {
      allIdx.push(geo.indices[k] + vertexOffset);
    }
    vertexOffset += geo.positions.length / 3;
  }

  if (allPos.length === 0) return null;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(allPos, 3));
  geometry.setAttribute('normal',   new THREE.Float32BufferAttribute(allNorm, 3));
  geometry.setAttribute('uv',       new THREE.Float32BufferAttribute(allUV, 2));
  geometry.setIndex(new THREE.Uint16BufferAttribute(allIdx, 1));

  if (material) {
    return new THREE.Mesh(geometry, material);
  }
  return geometry;
}

// --- Trunk mesh: single tapered cylinder with heavier noise ---
export function createTrunkMesh(trunk, options = {}) {
  const {
    radialSegments = 12,
    lengthSegments = 4,
    noiseAmount = 0.04,
    noiseFrequency = 2.0,
    uvTiling = true,
    species = 'oak',
    barkTextureScale = 0.2,
    material = null
  } = options;

  const startRadius = trunk.radius ?? 0.1;
  const endRadius   = trunk.endRadius ?? startRadius * 0.6;

  const geo = createTaperedCylinder(
    trunk.start, trunk.end,
    startRadius, endRadius,
    lengthSegments, radialSegments,
    {
      noiseAmount,
      noiseFrequency,
      uvTiling,
      barkTextureScale
    }
  );
  if (!geo) return null;

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(Array.from(geo.positions), 3));
  geometry.setAttribute('normal',   new THREE.Float32BufferAttribute(Array.from(geo.normals), 3));
  geometry.setAttribute('uv',       new THREE.Float32BufferAttribute(Array.from(geo.uvs), 2));
  geometry.setIndex(new THREE.Uint16BufferAttribute(Array.from(geo.indices), 1));

  if (material) {
    return new THREE.Mesh(geometry, material);
  }
  return geometry;
}
