import { NodeGraph, GraphNode } from '../nodes/node-graph.js'

function createBoxGeometry(params) {
  const sx = params.sizeX ?? params.size ?? 1
  const sy = params.sizeY ?? params.size ?? 1
  const sz = params.sizeZ ?? params.size ?? 1
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5
  const positions = new Float32Array([
    -hx, -hy, -hz,  hx, -hy, -hz,  hx,  hy, -hz, -hx,  hy, -hz,
    -hx, -hy,  hz,  hx, -hy,  hz,  hx,  hy,  hz, -hx,  hy,  hz,
  ])
  const indices = new Uint32Array([
    0, 1, 2, 0, 2, 3,  4, 6, 5, 4, 7, 6,
    0, 4, 5, 0, 5, 1,  2, 6, 7, 2, 7, 3,
    0, 3, 7, 0, 7, 4,  1, 5, 6, 1, 6, 2,
  ])
  return { positions, indices, normals: computeNormals(positions, indices), uvs: genBoxUVs() }
}

function createSphereGeometry(params) {
  const r = params.radius ?? 1
  const segW = Math.max(3, params.segmentsW ?? 16)
  const segH = Math.max(2, params.segmentsH ?? 12)
  const pos = [], idx = [], uv = []
  for (let y = 0; y <= segH; y++) {
    const v = y / segH
    const theta = v * Math.PI
    const sinT = Math.sin(theta), cosT = Math.cos(theta)
    for (let x = 0; x <= segW; x++) {
      const u = x / segW
      const phi = u * Math.PI * 2
      pos.push(r * sinT * Math.cos(phi), r * cosT, r * sinT * Math.sin(phi))
      uv.push(u, v)
    }
  }
  for (let y = 0; y < segH; y++) {
    for (let x = 0; x < segW; x++) {
      const a = y * (segW + 1) + x, b = a + segW + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }
  const positions = new Float32Array(pos)
  const indices = new Uint32Array(idx)
  const normals = computeNormals(positions, indices)
  return { positions, indices, normals, uvs: new Float32Array(uv) }
}

function createCylinderGeometry(params) {
  const rTop = params.radiusTop ?? params.radius ?? 0.5
  const rBot = params.radiusBottom ?? params.radius ?? 0.5
  const h = params.height ?? 2
  const segs = Math.max(3, params.segments ?? 16)
  const hh = h * 0.5
  const pos = [], idx = [], uv = []
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI * 2
    const c = Math.cos(a), s = Math.sin(a)
    pos.push(c * rTop, hh, s * rTop, c * rBot, -hh, s * rBot)
    uv.push(i / segs, 1, i / segs, 0)
  }
  for (let i = 0; i < segs; i++) {
    const a = i * 2, b = a + 2, c = a + 1, d = a + 3
    idx.push(a, c, b, b, c, d)
  }
  const capCenterTop = pos.length / 3
  pos.push(0, hh, 0); uv.push(0.5, 0.5)
  const capCenterBot = pos.length / 3
  pos.push(0, -hh, 0); uv.push(0.5, 0.5)
  const topRing = 0, botRing = 1
  for (let i = 0; i < segs; i++) {
    const curr = i * 2, next = ((i + 1) % (segs + 1)) * 2
    if (next === 0) continue
    idx.push(capCenterTop, curr, next)
    idx.push(capCenterBot, next + 1, curr + 1)
  }
  const positions = new Float32Array(pos)
  const indices = new Uint32Array(idx)
  return { positions, indices, normals: computeNormals(positions, indices), uvs: new Float32Array(uv) }
}

function createPlaneGeometry(params) {
  const sx = params.sizeX ?? 2, sy = params.sizeY ?? 2
  const segX = Math.max(1, params.segmentsX ?? 1), segY = Math.max(1, params.segmentsY ?? 1)
  const pos = [], idx = [], uv = [], nrm = []
  for (let y = 0; y <= segY; y++) {
    for (let x = 0; x <= segX; x++) {
      pos.push((x / segX - 0.5) * sx, 0, (y / segY - 0.5) * sy)
      uv.push(x / segX, y / segY)
      nrm.push(0, 1, 0)
    }
  }
  for (let y = 0; y < segY; y++) {
    for (let x = 0; x < segX; x++) {
      const a = y * (segX + 1) + x
      idx.push(a, a + segX + 1, a + 1, a + 1, a + segX + 1, a + segX + 2)
    }
  }
  return { positions: new Float32Array(pos), indices: new Uint32Array(idx), normals: new Float32Array(nrm), uvs: new Float32Array(uv) }
}

function computeNormals(positions, indices) {
  const n = new Float32Array(positions.length)
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i] * 3, i1 = indices[i + 1] * 3, i2 = indices[i + 2] * 3
    const ax = positions[i1] - positions[i0], ay = positions[i1 + 1] - positions[i0 + 1], az = positions[i1 + 2] - positions[i0 + 2]
    const bx = positions[i2] - positions[i0], by = positions[i2 + 1] - positions[i0 + 1], bz = positions[i2 + 2] - positions[i0 + 2]
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx
    n[i0] += nx; n[i0 + 1] += ny; n[i0 + 2] += nz
    n[i1] += nx; n[i1 + 1] += ny; n[i1 + 2] += nz
    n[i2] += nx; n[i2 + 1] += ny; n[i2 + 2] += nz
  }
  for (let i = 0; i < n.length; i += 3) {
    const len = Math.sqrt(n[i] ** 2 + n[i + 1] ** 2 + n[i + 2] ** 2) || 1
    n[i] /= len; n[i + 1] /= len; n[i + 2] /= len
  }
  return n
}

function genBoxUVs() {
  return new Float32Array([
    0, 0, 1, 0, 1, 1, 0, 1,
    0, 0, 1, 0, 1, 1, 0, 1,
  ])
}

function cloneGeometry(geo) {
  return {
    positions: new Float32Array(geo.positions),
    indices: new Uint32Array(geo.indices),
    normals: geo.normals ? new Float32Array(geo.normals) : computeNormals(geo.positions, geo.indices),
    uvs: geo.uvs ? new Float32Array(geo.uvs) : null,
  }
}

function applyTransform(geo, matrix) {
  const out = cloneGeometry(geo)
  const m = matrix
  for (let i = 0; i < out.positions.length; i += 3) {
    const x = out.positions[i], y = out.positions[i + 1], z = out.positions[i + 2]
    out.positions[i] = m[0] * x + m[4] * y + m[8] * z + m[12]
    out.positions[i + 1] = m[1] * x + m[5] * y + m[9] * z + m[13]
    out.positions[i + 2] = m[2] * x + m[6] * y + m[10] * z + m[14]
  }
  if (out.normals) {
    for (let i = 0; i < out.normals.length; i += 3) {
      const x = out.normals[i], y = out.normals[i + 1], z = out.normals[i + 2]
      out.normals[i] = m[0] * x + m[4] * y + m[8] * z
      out.normals[i + 1] = m[1] * x + m[5] * y + m[9] * z
      out.normals[i + 2] = m[2] * x + m[6] * y + m[10] * z
      const len = Math.sqrt(out.normals[i] ** 2 + out.normals[i + 1] ** 2 + out.normals[i + 2] ** 2) || 1
      out.normals[i] /= len; out.normals[i + 1] /= len; out.normals[i + 2] /= len
    }
  }
  return out
}

function buildTranslationMatrix(tx, ty, tz) {
  return new Float64Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, tx, ty, tz, 1])
}

function buildScaleMatrix(sx, sy, sz) {
  return new Float64Array([sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1])
}

function buildRotationMatrix(rx, ry, rz) {
  const cx = Math.cos(rx), sx = Math.sin(rx)
  const cy = Math.cos(ry), sy = Math.sin(ry)
  const cz = Math.cos(rz), sz = Math.sin(rz)
  const mx = new Float64Array([1, 0, 0, 0, 0, cx, sx, 0, 0, -sx, cx, 0, 0, 0, 0, 1])
  const my = new Float64Array([cy, 0, -sy, 0, 0, 1, 0, 0, sy, 0, cy, 0, 0, 0, 0, 1])
  const mz = new Float64Array([cz, sz, 0, 0, -sz, cz, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
  return multiplyMat4(multiplyMat4(mz, my), mx)
}

function multiplyMat4(a, b) {
  const r = new Float64Array(16)
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      r[col * 4 + row] = a[0 * 4 + row] * b[col * 4 + 0] + a[1 * 4 + row] * b[col * 4 + 1] + a[2 * 4 + row] * b[col * 4 + 2] + a[3 * 4 + row] * b[col * 4 + 3]
    }
  }
  return r
}

function scatterInstances(geo, params) {
  const count = Math.max(1, params.count ?? 16)
  const seed = params.seed ?? 42
  let rng = seed >>> 0
  function rnd() { rng = (rng * 1664525 + 1013904223) >>> 0; return rng / 4294967296 }
  const allPos = [], allIdx = [], allNrm = [], allUV = []
  let vOff = 0
  const hasUV = !!geo.uvs
  for (let i = 0; i < count; i++) {
    const tx = (rnd() - 0.5) * (params.spreadX ?? 4)
    const ty = (rnd() - 0.5) * (params.spreadY ?? 0)
    const tz = (rnd() - 0.5) * (params.spreadZ ?? 4)
    const sc = params.randomScale ? 0.5 + rnd() * 0.5 : 1
    const mat = buildTranslationMatrix(tx, ty, tz)
    if (sc !== 1) {
      const sMat = buildScaleMatrix(sc, sc, sc)
      for (let k = 0; k < 16; k++) mat[k] = sMat[k] // simplified combine via translate*scale
      mat[12] = tx; mat[13] = ty; mat[14] = tz
    }
    for (let v = 0; v < geo.positions.length; v += 3) {
      let x = geo.positions[v] * sc + tx, y = geo.positions[v + 1] * sc + ty, z = geo.positions[v + 2] * sc + tz
      allPos.push(x, y, z)
    }
    if (geo.normals) for (let v = 0; v < geo.normals.length; v++) allNrm.push(geo.normals[v])
    else for (let v = 0; v < geo.positions.length; v++) allNrm.push(0, 1, 0)
    if (hasUV) for (let v = 0; v < geo.uvs.length; v++) allUV.push(geo.uvs[v])
    for (let j = 0; j < geo.indices.length; j++) allIdx.push(geo.indices[j] + vOff)
    vOff += geo.positions.length / 3
  }
  return {
    positions: new Float32Array(allPos),
    indices: new Uint32Array(allIdx),
    normals: new Float32Array(allNrm),
    uvs: hasUV ? new Float32Array(allUV) : null,
  }
}

function subdivideSimple(geo, levels) {
  let cur = cloneGeometry(geo)
  for (let l = 0; l < levels; l++) {
    const pos = Array.from(cur.positions), idx = Array.from(cur.indices)
    const uvArr = cur.uvs ? Array.from(cur.uvs) : null
    const edgeMid = new Map()
    const newPos = [...pos]
    const newUV = uvArr ? [...uvArr] : null
    function midPt(a, b) {
      const key = a < b ? `${a}-${b}` : `${b}-${a}`
      if (edgeMid.has(key)) return edgeMid.get(key)
      const ax = pos[a * 3], ay = pos[a * 3 + 1], az = pos[a * 3 + 2]
      const bx = pos[b * 3], by = pos[b * 3 + 1], bz = pos[b * 3 + 2]
      const mi = newPos.length / 3
      newPos.push((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5)
      if (newUV) {
        newUV.push((uvArr[a * 2] + uvArr[b * 2]) * 0.5, (uvArr[a * 2 + 1] + uvArr[b * 2 + 1]) * 0.5)
      }
      edgeMid.set(key, mi)
      return mi
    }
    const newIdx = []
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2]
      const mAB = midPt(a, b), mBC = midPt(b, c), mCA = midPt(c, a)
      newIdx.push(a, mAB, mCA, mAB, b, mBC, mCA, mBC, c, mAB, mBC, mCA)
    }
    cur = { positions: new Float32Array(newPos), indices: new Uint32Array(newIdx), normals: null, uvs: newUV ? new Float32Array(newUV) : null }
    cur.normals = computeNormals(cur.positions, cur.indices)
  }
  return cur
}

function mergeGeometries(a, b) {
  if (!a) return b ? cloneGeometry(b) : null
  if (!b) return cloneGeometry(a)
  const pos = new Float32Array(a.positions.length + b.positions.length)
  pos.set(a.positions, 0); pos.set(b.positions, a.positions.length)
  const off = a.positions.length / 3
  const idx = new Uint32Array(a.indices.length + b.indices.length)
  idx.set(a.indices, 0)
  for (let i = 0; i < b.indices.length; i++) idx[a.indices.length + i] = b.indices[i] + off
  const nrm = (a.normals && b.normals) ? new Float32Array(a.normals.length + b.normals.length) : computeNormals(pos, idx)
  if (a.normals && b.normals) { nrm.set(a.normals, 0); nrm.set(b.normals, a.normals.length) }
  let uvs = null
  if (a.uvs && b.uvs) { uvs = new Float32Array(a.uvs.length + b.uvs.length); uvs.set(a.uvs, 0); uvs.set(b.uvs, a.uvs.length) }
  return { positions: pos, indices: idx, normals: nrm, uvs }
}

function curveToTube(geo, params) {
  const points = params.points || geo.positions
  const radius = params.radius ?? 0.05
  const segs = Math.max(3, params.radialSegments ?? 8)
  const pts = []
  if (points instanceof Float32Array) {
    for (let i = 0; i < points.length; i += 3) pts.push([points[i], points[i + 1], points[i + 2]])
  } else if (Array.isArray(points) && typeof points[0] === 'number') {
    for (let i = 0; i < points.length; i += 3) pts.push([points[i], points[i + 1], points[i + 2]])
  } else if (Array.isArray(points)) {
    for (const p of points) pts.push(Array.isArray(p) ? p : [p.x, p.y, p.z])
  }
  if (pts.length < 2) return geo
  const pos = [], idx = [], uv = []
  function frameAt(i) {
    const curr = pts[i], next = pts[Math.min(i + 1, pts.length - 1)], prev = pts[Math.max(i - 1, 0)]
    let tx = next[0] - prev[0], ty = next[1] - prev[1], tz = next[2] - prev[2]
    const len = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1
    tx /= len; ty /= len; tz /= len
    let rx = -tz, ry = 0, rz = tx
    const rlen = Math.sqrt(rx * rx + rz * rz) || 1
    rx /= rlen; rz /= rlen
    const ux = ty * rz - tz * ry, uy = tz * rx - tx * rz, uz = tx * ry - ty * rx
    return { t: [tx, ty, tz], r: [rx, ry, rz], u: [ux, uy, uz] }
  }
  for (let i = 0; i < pts.length; i++) {
    const f = frameAt(i)
    for (let j = 0; j <= segs; j++) {
      const ang = (j / segs) * Math.PI * 2
      const ca = Math.cos(ang), sa = Math.sin(ang)
      const nx = ca * f.r[0] + sa * f.u[0], ny = ca * f.r[1] + sa * f.u[1], nz = ca * f.r[2] + sa * f.u[2]
      pos.push(pts[i][0] + nx * radius, pts[i][1] + ny * radius, pts[i][2] + nz * radius)
      uv.push(j / segs, i / (pts.length - 1))
    }
  }
  const stride = segs + 1
  for (let i = 0; i < pts.length - 1; i++) {
    for (let j = 0; j < segs; j++) {
      const a = i * stride + j, b = a + 1, c = (i + 1) * stride + j, d = c + 1
      idx.push(a, c, b, b, c, d)
    }
  }
  const positions = new Float32Array(pos)
  const indices = new Uint32Array(idx)
  return { positions, indices, normals: computeNormals(positions, indices), uvs: new Float32Array(uv) }
}

export function evaluateGeometry(nodeGraph) {
  if (!nodeGraph || !nodeGraph.nodes) throw new Error('evaluateGeometry: nodeGraph required')
  const sorted = nodeGraph.topoSort()
  const results = new Map()

  function getInput(nodeId, inputName) {
    const edge = nodeGraph.edges.find(e => e.to.nodeId === nodeId && e.to.input === inputName)
    if (!edge) return undefined
    const upstream = results.get(edge.from.nodeId)
    if (upstream === undefined) return undefined
    if (upstream && typeof upstream === 'object' && edge.from.output in upstream) return upstream[edge.from.output]
    return upstream
  }

  for (const node of sorted) {
    const p = node.params || {}
    let geo = null

    switch (node.type) {
      case 'PrimitiveCube':
      case 'Box':
      case 'Cube': {
        geo = createBoxGeometry(p)
        break
      }
      case 'PrimitiveSphere':
      case 'Sphere':
      case 'IcoSphere': {
        geo = createSphereGeometry(p)
        break
      }
      case 'PrimitiveCylinder':
      case 'Cylinder': {
        geo = createCylinderGeometry(p)
        break
      }
      case 'PrimitivePlane':
      case 'Plane':
      case 'Grid': {
        geo = createPlaneGeometry(p)
        break
      }
      case 'Transform': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        if (!input) { geo = null; break }
        const tx = p.translateX ?? p.x ?? 0, ty = p.translateY ?? p.y ?? 0, tz = p.translateZ ?? p.z ?? 0
        const sx = p.scaleX ?? p.scale?.[0] ?? p.scale ?? 1, sy = p.scaleY ?? p.scale?.[1] ?? p.scale ?? 1, sz = p.scaleZ ?? p.scale?.[2] ?? p.scale ?? 1
        const rx = p.rotateX ?? p.rotX ?? 0, ry = p.rotateY ?? p.rotY ?? 0, rz = p.rotateZ ?? p.rotZ ?? 0
        let mat = buildTranslationMatrix(tx, ty, tz)
        if (rx !== 0 || ry !== 0 || rz !== 0) mat = multiplyMat4(mat, buildRotationMatrix(rx, ry, rz))
        if (sx !== 1 || sy !== 1 || sz !== 1) mat = multiplyMat4(mat, buildScaleMatrix(sx, sy, sz))
        geo = applyTransform(input, mat)
        break
      }
      case 'Translate':
      case 'Move': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        if (!input) { geo = null; break }
        geo = applyTransform(input, buildTranslationMatrix(p.x ?? 0, p.y ?? 0, p.z ?? 0))
        break
      }
      case 'Rotate': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        if (!input) { geo = null; break }
        geo = applyTransform(input, buildRotationMatrix(p.x ?? 0, p.y ?? 0, p.z ?? 0))
        break
      }
      case 'Scale': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        if (!input) { geo = null; break }
        geo = applyTransform(input, buildScaleMatrix(p.x ?? 1, p.y ?? 1, p.z ?? 1))
        break
      }
      case 'Boolean':
      case 'MeshBoolean': {
        const a = getInput(node.id, 'meshA') || getInput(node.id, 'a') || getInput(node.id, 'geometry')
        const b = getInput(node.id, 'meshB') || getInput(node.id, 'b')
        if (!a || !b) { geo = a || b || null; break }
        const op = p.operation ?? p.op ?? 'union'
        try {
          const { booleanMeshes } = await import('../mesh/boolean.js').catch(() => ({ booleanMeshes: null }))
          if (booleanMeshes) geo = booleanMeshes(a, b, op)
          else geo = mergeGeometries(a, b)
        } catch { geo = mergeGeometries(a, b) }
        if (!geo) geo = mergeGeometries(a, b)
        break
      }
      case 'Subdivide':
      case 'Subdivision':
      case 'CatmullClark': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        if (!input) { geo = null; break }
        geo = subdivideSimple(input, Math.max(1, p.levels ?? p.iterations ?? 1))
        break
      }
      case 'Scatter':
      case 'Distribute':
      case 'InstanceOnPoints': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        if (!input) { geo = null; break }
        geo = scatterInstances(input, p)
        break
      }
      case 'Curve':
      case 'CurveToMesh':
      case 'Tube': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'curve') || getInput(node.id, 'input')
        if (input) geo = curveToTube(input, p)
        else {
          const pts = p.points || [[0, 0, 0], [0, 1, 0], [0.5, 2, 0]]
          geo = curveToTube({ positions: new Float32Array(pts.flat()) }, p)
        }
        break
      }
      case 'Join':
      case 'Merge': {
        const a = getInput(node.id, 'geometry') || getInput(node.id, 'a')
        const b = getInput(node.id, 'geometryB') || getInput(node.id, 'b')
        const inputs = []
        for (const edge of nodeGraph.edges.filter(e => e.to.nodeId === node.id)) {
          const v = results.get(edge.from.nodeId)
          const val = v && typeof v === 'object' && edge.from.output in v ? v[edge.from.output] : v
          if (val && val.positions) inputs.push(val)
        }
        if (inputs.length === 0) geo = null
        else if (inputs.length === 1) geo = cloneGeometry(inputs[0])
        else { geo = cloneGeometry(inputs[0]); for (let k = 1; k < inputs.length; k++) geo = mergeGeometries(geo, inputs[k]) }
        break
      }
      case 'Output':
      case 'GeometryOutput':
      case 'GroupOutput': {
        const input = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input')
        geo = input ? cloneGeometry(input) : null
        break
      }
      default: {
        const fallback = getInput(node.id, 'geometry') || getInput(node.id, 'mesh') || getInput(node.id, 'input') || getInput(node.id, 'a')
        if (fallback && fallback.positions) geo = cloneGeometry(fallback)
        else if (typeof node.compute === 'function') {
          const inputs = {}
          for (const inp of (node.inputs || [])) inputs[inp.name] = getInput(node.id, inp.name)
          geo = node.compute(inputs, p)
        } else geo = fallback || null
        break
      }
    }

    const out = geo ? { geometry: geo, mesh: geo } : {}
    results.set(node.id, out)
    node._cache = out
    node._dirty = false
  }

  const leaves = nodeGraph.getLeaves()
  if (leaves.length === 1) {
    const r = results.get(leaves[0].id)
    if (r && r.geometry) return r.geometry
  }
  for (const leaf of leaves) {
    const r = results.get(leaf.id)
    if (r && r.geometry) return r.geometry
  }
  const allGeos = []
  for (const v of results.values()) if (v && v.geometry) allGeos.push(v.geometry)
  if (allGeos.length === 0) return null
  if (allGeos.length === 1) return allGeos[0]
  let merged = cloneGeometry(allGeos[0])
  for (let i = 1; i < allGeos.length; i++) merged = mergeGeometries(merged, allGeos[i])
  return merged
}

export function createGeometryNodeGraph() {
  return new NodeGraph()
}

export function evaluateGeometryNode(node, inputs, params) {
  const geo = inputs.geometry || inputs.mesh || inputs.input
  if (!geo) return null
  return cloneGeometry(geo)
}

export default evaluateGeometry
