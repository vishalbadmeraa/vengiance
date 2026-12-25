// Branch welding, joint blending, and noise displacement utilities.
// Pure math — no Three.js dependency.

// ── Noise primitives ────────────────────────────────────────────

function hash(x, y, z) {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263 + (z | 0) * 1274126177;
  n = (n ^ (n >> 13)) * 1274126177;
  n = n ^ (n >> 16);
  return (n & 0x7fffffff) / 0x7fffffff;
}

function lerp(a, b, t) {
  return a + t * (b - a);
}

function smoothstep(t) {
  return t * t * (3 - 2 * t);
}

export function noise3D(x, y, z) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;

  const sx = smoothstep(fx);
  const sy = smoothstep(fy);
  const sz = smoothstep(fz);

  return lerp(
    lerp(
      lerp(hash(ix, iy, iz), hash(ix + 1, iy, iz), sx),
      lerp(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), sx),
      sy,
    ),
    lerp(
      lerp(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), sx),
      lerp(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), sx),
      sy,
    ),
    sz,
  );
}

export function fbm(x, y, z, octaves = 3) {
  let value = 0;
  let amplitude = 0.5;
  let frequency = 1.0;
  for (let i = 0; i < octaves; i++) {
    value += amplitude * noise3D(x * frequency, y * frequency, z * frequency);
    amplitude *= 0.5;
    frequency *= 2.0;
  }
  return value;
}

// ── Vector helpers (operate on component arrays) ────────────────

function dist3(ax, ay, az, bx, by, bz) {
  const dx = ax - bx;
  const dy = ay - by;
  const dz = az - bz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function normalize3(x, y, z) {
  const len = Math.sqrt(x * x + y * y + z * z) || 1e-8;
  return [x / len, y / len, z / len];
}

function dot3(ax, ay, az, bx, by, bz) {
  return ax * bx + ay * by + az * bz;
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

// ── Core exports ────────────────────────────────────────────────

export function blendJointVertices(positions, normals, jointPos, blendRadius) {
  const vertCount = positions.length / 3;
  const jx = jointPos[0];
  const jy = jointPos[1];
  const jz = jointPos[2];

  // Collect average normal at the joint from affected vertices
  let avgNx = 0;
  let avgNy = 0;
  let avgNz = 0;
  let count = 0;
  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    const d = dist3(positions[i3], positions[i3 + 1], positions[i3 + 2], jx, jy, jz);
    if (d < blendRadius) {
      avgNx += normals[i3];
      avgNy += normals[i3 + 1];
      avgNz += normals[i3 + 2];
      count++;
    }
  }
  if (count === 0) return;

  if (count > 0) {
    avgNx /= count;
    avgNy /= count;
    avgNz /= count;
    [avgNx, avgNy, avgNz] = normalize3(avgNx, avgNy, avgNz);
  }

  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    const px = positions[i3];
    const py = positions[i3 + 1];
    const pz = positions[i3 + 2];
    const d = dist3(px, py, pz, jx, jy, jz);

    if (d < blendRadius) {
      const t = d / blendRadius;
      const blend = 1 - t * t; // smooth quadratic falloff

      // Pull position slightly toward the joint axis
      const pull = blend * 0.3;
      positions[i3] = px + (jx - px) * pull;
      positions[i3 + 1] = py + (jy - py) * pull;
      positions[i3 + 2] = pz + (jz - pz) * pull;

      // Blend normal toward the joint average
      normals[i3] = lerp(normals[i3], avgNx, blend * 0.6);
      normals[i3 + 1] = lerp(normals[i3 + 1], avgNy, blend * 0.6);
      normals[i3 + 2] = lerp(normals[i3 + 2], avgNz, blend * 0.6);

      const [nx, ny, nz] = normalize3(normals[i3], normals[i3 + 1], normals[i3 + 2]);
      normals[i3] = nx;
      normals[i3 + 1] = ny;
      normals[i3 + 2] = nz;
    }
  }
}

export function weldBranchJoints(parentMesh, childMeshes, blendRadius = 0.5) {
  // Clone parent data so we don't mutate the originals
  const out = {
    positions: new Float32Array(parentMesh.positions),
    normals: new Float32Array(parentMesh.normals),
    uvs: new Float32Array(parentMesh.uvs),
    indices: new Uint32Array(parentMesh.indices),
  };

  for (const child of childMeshes) {
    const childOffset = out.positions.length / 3;
    const childVertCount = child.positions.length / 3;

    // Append child vertex data
    const mergedPos = new Float32Array(out.positions.length + child.positions.length);
    mergedPos.set(out.positions, 0);
    mergedPos.set(child.positions, out.positions.length);

    const mergedNrm = new Float32Array(out.normals.length + child.normals.length);
    mergedNrm.set(out.normals, 0);
    mergedNrm.set(child.normals, out.normals.length);

    const mergedUvs = new Float32Array(out.uvs.length + child.uvs.length);
    mergedUvs.set(out.uvs, 0);
    mergedUvs.set(child.uvs, out.uvs.length);

    // Append child indices (offset by childOffset)
    const mergedIdx = new Uint32Array(out.indices.length + child.indices.length);
    mergedIdx.set(out.indices, 0);
    for (let i = 0; i < child.indices.length; i++) {
      mergedIdx[out.indices.length + i] = child.indices[i] + childOffset;
    }

    out.positions = mergedPos;
    out.normals = mergedNrm;
    out.uvs = mergedUvs;
    out.indices = mergedIdx;

    // Identify joint: find closest parent vertex to the child's root
    // (child root = vertex with smallest Y, i.e. bottom of branch)
    let rootY = Infinity;
    let rootIdx = 0;
    for (let i = 0; i < childVertCount; i++) {
      const y = child.positions[i * 3 + 1];
      if (y < rootY) {
        rootY = y;
        rootIdx = i;
      }
    }
    const jointPos = [
      child.positions[rootIdx * 3],
      child.positions[rootIdx * 3 + 1],
      child.positions[rootIdx * 3 + 2],
    ];

    // Find the nearest parent vertex to use as a merge target
    let bestDist = Infinity;
    let bestParentIdx = 0;
    const parentVertCount = out.positions.length / 3 - childVertCount;
    for (let i = 0; i < parentVertCount; i++) {
      const d = dist3(
        out.positions[i * 3], out.positions[i * 3 + 1], out.positions[i * 3 + 2],
        jointPos[0], jointPos[1], jointPos[2],
      );
      if (d < bestDist) {
        bestDist = d;
        bestParentIdx = i;
      }
    }

    // Snap the child root vertex to the parent vertex position
    if (bestDist < blendRadius * 2) {
      const pi3 = bestParentIdx * 3;
      const ci3 = (childOffset + rootIdx) * 3;
      out.positions[ci3] = out.positions[pi3];
      out.positions[ci3 + 1] = out.positions[pi3 + 1];
      out.positions[ci3 + 2] = out.positions[pi3 + 2];

      // Average normals at the shared point
      const fnx = (out.normals[pi3] + out.normals[ci3]) * 0.5;
      const fny = (out.normals[pi3 + 1] + out.normals[ci3 + 1]) * 0.5;
      const fnz = (out.normals[pi3 + 2] + out.normals[ci3 + 2]) * 0.5;
      const [snx, sny, snz] = normalize3(fnx, fny, fnz);
      out.normals[pi3] = snx;
      out.normals[pi3 + 1] = sny;
      out.normals[pi3 + 2] = snz;
      out.normals[ci3] = snx;
      out.normals[ci3 + 1] = sny;
      out.normals[ci3 + 2] = snz;
    }

    // Blend all vertices near the joint
    blendJointVertices(out.positions, out.normals, jointPos, blendRadius);
  }

  return out;
}

export function displaceBranchSurface(positions, normals, options = {}) {
  const {
    amount = 0.02,
    frequency = 3.0,
    octaves = 3,
    ridgeNoise = false,
  } = options;

  const vertCount = positions.length / 3;
  const displaced = new Float32Array(positions.length);

  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    const px = positions[i3];
    const py = positions[i3 + 1];
    const pz = positions[i3 + 2];
    const nx = normals[i3];
    const ny = normals[i3 + 1];
    const nz = normals[i3 + 2];

    let n = fbm(px * frequency, py * frequency, pz * frequency, octaves);

    if (ridgeNoise) {
      n = 1.0 - Math.abs(n * 2 - 1);
      n = n * n;
    }

    displaced[i3] = px + nx * n * amount;
    displaced[i3 + 1] = py + ny * n * amount;
    displaced[i3 + 2] = pz + nz * n * amount;
  }

  return displaced;
}

export function computeBranchNormals(positions, indices) {
  const vertCount = positions.length / 3;
  const normals = new Float32Array(positions.length);

  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3;
    const i1 = indices[i + 1] * 3;
    const i2 = indices[i + 2] * 3;

    const e1x = positions[i1] - positions[i0];
    const e1y = positions[i1 + 1] - positions[i0 + 1];
    const e1z = positions[i1 + 2] - positions[i0 + 2];

    const e2x = positions[i2] - positions[i0];
    const e2y = positions[i2 + 1] - positions[i0 + 1];
    const e2z = positions[i2 + 2] - positions[i0 + 2];

    // Cross product = face normal (area-weighted since no normalisation of edges)
    const [fx, fy, fz] = cross3(e1x, e1y, e1z, e2x, e2y, e2z);

    normals[i0] += fx;
    normals[i0 + 1] += fy;
    normals[i0 + 2] += fz;
    normals[i1] += fx;
    normals[i1 + 1] += fy;
    normals[i1 + 2] += fz;
    normals[i2] += fx;
    normals[i2 + 1] += fy;
    normals[i2 + 2] += fz;
  }

  for (let i = 0; i < vertCount; i++) {
    const i3 = i * 3;
    const [nx, ny, nz] = normalize3(normals[i3], normals[i3 + 1], normals[i3 + 2]);
    normals[i3] = nx;
    normals[i3 + 1] = ny;
    normals[i3 + 2] = nz;
  }

  return normals;
}

export function smoothNormalsAtJoints(positions, normals, joints, radius) {
  const vertCount = positions.length / 3;

  for (const joint of joints) {
    const jx = joint[0];
    const jy = joint[1];
    const jz = joint[2];

    // Gather indices of vertices within radius
    const affected = [];
    for (let i = 0; i < vertCount; i++) {
      const i3 = i * 3;
      const d = dist3(positions[i3], positions[i3 + 1], positions[i3 + 2], jx, jy, jz);
      if (d < radius) {
        affected.push(i);
      }
    }
    if (affected.length === 0) continue;

    // Compute average normal of affected vertices
    let avgNx = 0;
    let avgNy = 0;
    let avgNz = 0;
    for (const idx of affected) {
      avgNx += normals[idx * 3];
      avgNy += normals[idx * 3 + 1];
      avgNz += normals[idx * 3 + 2];
    }
    avgNx /= affected.length;
    avgNy /= affected.length;
    avgNz /= affected.length;
    const [anx, any, anz] = normalize3(avgNx, avgNy, avgNz);

    // Blend each affected vertex toward the average
    for (const idx of affected) {
      const i3 = idx * 3;
      const d = dist3(positions[i3], positions[i3 + 1], positions[i3 + 2], jx, jy, jz);
      const t = d / radius;        // 0 at centre, 1 at edge
      const blend = (1 - t) * 0.5; // stronger at centre

      const bx = normals[i3] + (anx - normals[i3]) * blend;
      const by = normals[i3 + 1] + (any - normals[i3 + 1]) * blend;
      const bz = normals[i3 + 2] + (anz - normals[i3 + 2]) * blend;
      const [fnx, fny, fnz] = normalize3(bx, by, bz);
      normals[i3] = fnx;
      normals[i3 + 1] = fny;
      normals[i3 + 2] = fnz;
    }
  }
}
