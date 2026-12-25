export function subdivideMesh(mesh, levels = 1) {
  let current = mesh
  for (let l = 0; l < levels; l++) current = catmullClarkStep(current)
  return current
}

function catmullClarkStep(mesh) {
  const pos = mesh.positions, idx = mesh.indices
  if (!idx || idx.length === 0) return mesh
  const vertCount = pos.length / 3
  const edgeMap = new Map()
  const facePoints = []
  const faces = []
  for (let i = 0; i < idx.length; i += 3) {
    const f = [idx[i], idx[i + 1], idx[i + 2]]
    faces.push(f)
    const fp = [0, 0, 0]
    for (const vi of f) { fp[0] += pos[vi * 3]; fp[1] += pos[vi * 3 + 1]; fp[2] += pos[vi * 3 + 2] }
    fp[0] /= 3; fp[1] /= 3; fp[2] /= 3
    facePoints.push(fp)
    for (let e = 0; e < 3; e++) { const a = f[e], b = f[(e + 1) % 3]; const key = a < b ? `${a}-${b}` : `${b}-${a}`; if (!edgeMap.has(key)) edgeMap.set(key, { a: Math.min(a, b), b: Math.max(a, b), faces: [] }); edgeMap.get(key).faces.push(faces.length - 1) }
  }
  const edgePoints = new Map()
  for (const [key, edge] of edgeMap) {
    const mid: number[] = [(pos[edge.a * 3] + pos[edge.b * 3]) * 0.5, (pos[edge.a * 3 + 1] + pos[edge.b * 3 + 1]) * 0.5, (pos[edge.a * 3 + 2] + pos[edge.b * 3 + 2]) * 0.5]
    if (edge.faces.length === 2) { const fp0 = facePoints[edge.faces[0]], fp1 = facePoints[edge.faces[1]]; mid[0] = (mid[0] * 2 + fp0[0] + fp1[0]) * 0.25; mid[1] = (mid[1] * 2 + fp0[1] + fp1[1]) * 0.25; mid[2] = (mid[2] * 2 + fp0[2] + fp1[2]) * 0.25 }
    edgePoints.set(key, mid)
  }
  const vertFaces = new Map()
  const vertEdges = new Map()
  for (let fi = 0; fi < faces.length; fi++) for (const vi of faces[fi]) { if (!vertFaces.has(vi)) vertFaces.set(vi, []); vertFaces.get(vi).push(fi) }
  for (const [, edge] of edgeMap) { for (const vi of [edge.a, edge.b]) { if (!vertEdges.has(vi)) vertEdges.set(vi, []); vertEdges.get(vi).push(edge) } }
  const newVertPos = new Map()
  for (let vi = 0; vi < vertCount; vi++) {
    const adjFaces = vertFaces.get(vi) ?? [], adjEdges = vertEdges.get(vi) ?? []
    const n = adjFaces.length || 1
    const F = [0, 0, 0]; for (const fi of adjFaces) { F[0] += facePoints[fi][0]; F[1] += facePoints[fi][1]; F[2] += facePoints[fi][2] }; F[0] /= n; F[1] /= n; F[2] /= n
    const R = [0, 0, 0]; for (const edge of adjEdges) { const ep = edgePoints.get(edge.a < edge.b ? `${edge.a}-${edge.b}` : `${edge.b}-${edge.a}`) ?? [0, 0, 0]; R[0] += ep[0]; R[1] += ep[1]; R[2] += ep[2] }; const en = adjEdges.length || 1; R[0] /= en; R[1] /= en; R[2] /= en
    const P = [pos[vi * 3], pos[vi * 3 + 1], pos[vi * 3 + 2]]
    newVertPos.set(vi, [(F[0] + 2 * R[0] + (n - 3) * P[0]) / n, (F[1] + 2 * R[1] + (n - 3) * P[1]) / n, (F[2] + 2 * R[2] + (n - 3) * P[2]) / n])
  }
  const vertIdx = new Map()
  const newPositions: number[] = []
  const addVert = (p: number[]) => { const idx2 = newPositions.length / 3; newPositions.push(p[0], p[1], p[2]); return idx2 }
  for (let vi = 0; vi < vertCount; vi++) vertIdx.set(`v${vi}`, addVert(newVertPos.get(vi)))
  const faceIdx = new Map()
  for (let fi = 0; fi < facePoints.length; fi++) faceIdx.set(`f${fi}`, addVert(facePoints[fi]))
  const edgeIdx = new Map()
  for (const [key, pt] of edgePoints) edgeIdx.set(key, addVert(pt))
  const newIndices: number[] = []
  for (let fi = 0; fi < faces.length; fi++) {
    const f = faces[fi], fp = faceIdx.get(`f${fi}`)
    for (let e = 0; e < f.length; e++) {
      const curr = f[e], next = f[(e + 1) % f.length], prev = f[(e - 1 + f.length) % f.length]
      const eCurr = edgeIdx.get(curr < next ? `${curr}-${next}` : `${next}-${curr}`)
      const ePrev = edgeIdx.get(prev < curr ? `${prev}-${curr}` : `${curr}-${prev}`)
      const v = vertIdx.get(`v${curr}`)
      newIndices.push(v, eCurr, fp, fp, eCurr, ePrev)
    }
  }
  return { positions: new Float32Array(newPositions), indices: new Uint32Array(newIndices) }
}

export function decimateMesh(mesh, ratio = 0.5) {
  const targetFaces = Math.max(1, Math.floor(((mesh.indices?.length ?? 0) / 3) * ratio))
  const idx = mesh.indices
  if (!idx) return mesh
  const keep = Math.min(idx.length, targetFaces * 3)
  return { positions: mesh.positions, indices: new Uint32Array(idx.slice(0, keep)), normals: mesh.normals, uvs: mesh.uvs }
}

export function smoothMesh(mesh, iterations = 1, lambda = 0.5) {
  let pos = new Float32Array(mesh.positions)
  const idx = mesh.indices
  for (let iter = 0; iter < iterations; iter++) {
    const next = new Float32Array(pos)
    const neighbors = new Map<number, number[][]>()
    if (idx) for (let i = 0; i < idx.length; i += 3) {
      const tri = [idx[i], idx[i + 1], idx[i + 2]]
      for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) if (a !== b) { const va = tri[a], vb = tri[b]; if (!neighbors.has(va)) neighbors.set(va, []); neighbors.get(va)!.push([pos[vb * 3], pos[vb * 3 + 1], pos[vb * 3 + 2]]) }
    }
    for (const [vi, nbrs] of neighbors) {
      if (nbrs.length === 0) continue
      let cx = 0, cy = 0, cz = 0; for (const n of nbrs) { cx += n[0]; cy += n[1]; cz += n[2] }; cx /= nbrs.length; cy /= nbrs.length; cz /= nbrs.length
      next[vi * 3] = pos[vi * 3] * (1 - lambda) + cx * lambda
      next[vi * 3 + 1] = pos[vi * 3 + 1] * (1 - lambda) + cy * lambda
      next[vi * 3 + 2] = pos[vi * 3 + 2] * (1 - lambda) + cz * lambda
    }
    pos = next
  }
  return { ...mesh, positions: pos }
}
