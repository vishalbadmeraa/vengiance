export function booleanMeshes(meshA, meshB, op) {
  if (!meshA || !meshB) return meshA ?? meshB ?? null
  const aabb = (m) => {
    if (!m.positions || m.positions.length === 0) return null
    let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
    for (let i = 0; i < m.positions.length; i += 3) { minX = Math.min(minX, m.positions[i]); minY = Math.min(minY, m.positions[i + 1]); minZ = Math.min(minZ, m.positions[i + 2]); maxX = Math.max(maxX, m.positions[i]); maxY = Math.max(maxY, m.positions[i + 1]); maxZ = Math.max(maxZ, m.positions[i + 2]) }
    return { minX, minY, minZ, maxX, maxY, maxZ }
  }
  const overlap = (a, b) => a && b && a.minX <= b.maxX && a.maxX >= b.minX && a.minY <= b.maxY && a.maxY >= b.minY && a.minZ <= b.maxZ && a.maxZ >= b.minZ
  const boxA = aabb(meshA), boxB = aabb(meshB)
  if (!overlap(boxA, boxB)) {
    if (op === 'union') return mergeMeshes(meshA, meshB)
    if (op === 'difference') return cloneMesh(meshA)
    return null
  }
  return bspBoolean(meshA, meshB, op)
}

function cloneMesh(m) {
  return { positions: new Float32Array(m.positions), indices: m.indices ? new Uint32Array(m.indices) : undefined, normals: m.normals ? new Float32Array(m.normals) : undefined, uvs: m.uvs ? new Float32Array(m.uvs) : undefined }
}

function mergeMeshes(a, b) {
  const aPos = a.positions, bPos = b.positions
  const positions = new Float32Array(aPos.length + bPos.length)
  positions.set(aPos, 0); positions.set(bPos, aPos.length)
  let indices
  if (a.indices && b.indices) { indices = new Uint32Array(a.indices.length + b.indices.length); indices.set(a.indices, 0); const off = aPos.length / 3; for (let i = 0; i < b.indices.length; i++) indices[a.indices.length + i] = b.indices[i] + off }
  return { positions, indices, normals: undefined, uvs: undefined }
}

function bspBoolean(a, b, op) {
  const classifyPoint = (p, mesh) => {
    let winding = 0
    for (let i = 0; i < (mesh.indices?.length ?? 0); i += 3) {
      const i0 = mesh.indices[i] * 3, i1 = mesh.indices[i + 1] * 3, i2 = mesh.indices[i + 2] * 3
      const v0 = [mesh.positions[i0], mesh.positions[i0 + 1], mesh.positions[i0 + 2]]
      const v1 = [mesh.positions[i1], mesh.positions[i1 + 1], mesh.positions[i1 + 2]]
      const v2 = [mesh.positions[i2], mesh.positions[i2 + 1], mesh.positions[i2 + 2]]
      const e1 = [v1[0] - v0[0], v1[1] - v0[1], v1[2] - v0[2]]
      const e2 = [v2[0] - v0[0], v2[1] - v0[1], v2[2] - v0[2]]
      const n = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]]
      const len = Math.hypot(n[0], n[1], n[2]) || 1
      n[0] /= len; n[1] /= len; n[2] /= len
      const d = -(n[0] * v0[0] + n[1] * v0[1] + n[2] * v0[2])
      const dist = n[0] * p[0] + n[1] * p[1] + n[2] * p[2] + d
      if (dist > 1e-4) winding++
    }
    return winding % 2 === 1
  }
  const filterFaces = (src, other, keepInside) => {
    const outPos = [], outIdx = []
    const idx = src.indices
    if (!idx) return { positions: new Float32Array(src.positions), indices: undefined }
    for (let i = 0; i < idx.length; i += 3) {
      const p0 = [src.positions[idx[i] * 3], src.positions[idx[i] * 3 + 1], src.positions[idx[i] * 3 + 2]]
      const p1 = [src.positions[idx[i + 1] * 3], src.positions[idx[i + 1] * 3 + 1], src.positions[idx[i + 1] * 3 + 2]]
      const p2 = [src.positions[idx[i + 2] * 3], src.positions[idx[i + 2] * 3 + 1], src.positions[idx[i + 2] * 3 + 2]]
      const c = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3]
      const inside = classifyPoint(c, other)
      if (inside === keepInside) {
        const base = outPos.length / 3
        outPos.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2], p2[0], p2[1], p2[2])
        outIdx.push(base, base + 1, base + 2)
      }
    }
    return { positions: new Float32Array(outPos), indices: new Uint32Array(outIdx) }
  }
  if (op === 'union') {
    const aOut = filterFaces(a, b, false), bOut = filterFaces(b, a, false)
    return mergeMeshes(aOut, bOut)
  }
  if (op === 'difference') {
    const aOut = filterFaces(a, b, false), bOut = filterFaces(b, a, true)
    const flipped = bOut.indices ? { ...bOut, indices: new Uint32Array(Array.from(bOut.indices).map((_, i, arr) => i % 3 === 1 ? arr[i + 1] : i % 3 === 2 ? arr[i - 1] : arr[i])) } : bOut
    return mergeMeshes(aOut, flipped)
  }
  if (op === 'intersect') {
    const aOut = filterFaces(a, b, true), bOut = filterFaces(b, a, true)
    return mergeMeshes(aOut, bOut)
  }
  return cloneMesh(a)
}

export function unionMeshes(a, b) { return booleanMeshes(a, b, 'union') }
export function differenceMeshes(a, b) { return booleanMeshes(a, b, 'difference') }
export function intersectMeshes(a, b) { return booleanMeshes(a, b, 'intersect') }
