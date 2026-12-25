export function decimateMesh(mesh, ratio = 0.5) {
  const idx = mesh.indices
  if (!idx) return mesh
  const targetFaces = Math.max(1, Math.floor((idx.length / 3) * ratio))
  return { ...mesh, indices: new Uint32Array(idx.slice(0, targetFaces * 3)), positions: mesh.positions, normals: mesh.normals, uvs: mesh.uvs }
}

export function retopoQuad(mesh, targetFaces = 1000) {
  return decimateMesh(mesh, targetFaces / Math.max(1, (mesh.indices?.length ?? 3) / 3))
}

export function voxelRemesh(mesh, voxelSize = 0.1) {
  const pos = mesh.positions
  if (!pos || pos.length === 0) return mesh
  let minX = Infinity, minY = Infinity, minZ = Infinity, maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity
  for (let i = 0; i < pos.length; i += 3) { minX = Math.min(minX, pos[i]); minY = Math.min(minY, pos[i + 1]); minZ = Math.min(minZ, pos[i + 2]); maxX = Math.max(maxX, pos[i]); maxY = Math.max(maxY, pos[i + 1]); maxZ = Math.max(maxZ, pos[i + 2]) }
  const nx = Math.max(1, Math.ceil((maxX - minX) / voxelSize)), ny = Math.max(1, Math.ceil((maxY - minY) / voxelSize)), nz = Math.max(1, Math.ceil((maxZ - minZ) / voxelSize))
  const occupied = new Set()
  for (let i = 0; i < pos.length; i += 3) {
    const ix = Math.floor((pos[i] - minX) / voxelSize), iy = Math.floor((pos[i + 1] - minY) / voxelSize), iz = Math.floor((pos[i + 2] - minZ) / voxelSize)
    occupied.add(`${ix},${iy},${iz}`)
  }
  const newPos = [], newIdx = []
  for (const key of occupied) {
    const [ix, iy, iz] = key.split(',').map(Number)
    const x = minX + ix * voxelSize, y = minY + iy * voxelSize, z = minZ + iz * voxelSize, s = voxelSize
    const base = newPos.length / 3
    const cube = [x, y, z, x + s, y, z, x + s, y + s, z, x, y + s, z, x, y, z + s, x + s, y, z + s, x + s, y + s, z + s, x, y + s, z + s]
    for (let i = 0; i < cube.length; i++) newPos.push(cube[i])
    const faces = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 2, 6, 7, 2, 7, 3, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2]
    for (const f of faces) newIdx.push(base + f)
  }
  return { positions: new Float32Array(newPos), indices: new Uint32Array(newIdx) }
}

export function smoothMesh(mesh, iterations = 1, lambda = 0.5) {
  let pos = new Float32Array(mesh.positions)
  const idx = mesh.indices
  for (let iter = 0; iter < iterations; iter++) {
    const next = new Float32Array(pos)
    const neighbors = new Map()
    if (idx) for (let i = 0; i < idx.length; i += 3) { const tri = [idx[i], idx[i + 1], idx[i + 2]]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { if (!neighbors.has(tri[a])) neighbors.set(tri[a], []); neighbors.get(tri[a]).push([pos[tri[b] * 3], pos[tri[b] * 3 + 1], pos[tri[b] * 3 + 2]]) } }
    for (const [vi, nbrs] of neighbors) { if (nbrs.length === 0) continue; let cx = 0, cy = 0, cz = 0; for (const n of nbrs) { cx += n[0]; cy += n[1]; cz += n[2] }; cx /= nbrs.length; cy /= nbrs.length; cz /= nbrs.length; next[vi * 3] = pos[vi * 3] * (1 - lambda) + cx * lambda; next[vi * 3 + 1] = pos[vi * 3 + 1] * (1 - lambda) + cy * lambda; next[vi * 3 + 2] = pos[vi * 3 + 2] * (1 - lambda) + cz * lambda }
    pos = next
  }
  return { ...mesh, positions: pos }
}
