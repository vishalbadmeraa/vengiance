import { createPerlin } from '../core/noise.js'
import { V } from '../core/math.js'
import { SceneNode } from '../core/scene.js'
import { Material } from '../core/material.js'

export const GRASS_TEMPLATES = {
  fescue: { height: 0.6, width: 0.02, density: 8, colorMin: [0.25, 0.55, 0.1], colorMax: [0.35, 0.65, 0.15], stiffness: 0.7, segments: 8 },
  ryegrass: { height: 0.5, width: 0.025, density: 10, colorMin: [0.2, 0.5, 0.05], colorMax: [0.3, 0.6, 0.12], stiffness: 0.5, segments: 7 },
  bermuda: { height: 0.15, width: 0.015, density: 15, colorMin: [0.2, 0.45, 0.05], colorMax: [0.28, 0.55, 0.1], stiffness: 0.9, segments: 6 },
  bamboo: { height: 2.5, width: 0.06, density: 3, colorMin: [0.3, 0.6, 0.1], colorMax: [0.4, 0.7, 0.15], stiffness: 0.95, segments: 10 },
  cattail: { height: 1.8, width: 0.04, density: 2, colorMin: [0.25, 0.5, 0.08], colorMax: [0.35, 0.6, 0.12], stiffness: 0.6, segments: 8 },
  wheat: { height: 0.9, width: 0.03, density: 6, colorMin: [0.35, 0.5, 0.05], colorMax: [0.5, 0.6, 0.1], stiffness: 0.4, segments: 8 },
}

export function generateGrassField(scene, params, rng, wind) {
  const { count, area, species = 'fescue', heightMultiplier = 1, density } = params
  const tpl = GRASS_TEMPLATES[species] || GRASS_TEMPLATES.fescue
  const rand = rng ? (rng.next ? () => rng.next() : rng) : Math.random
  const perlin = createPerlin((rand() * 2147483647) | 0)
  const blades = []
  const placed = []
  const gap = 1 / (density || tpl.density)

  for (let i = 0; i < count * 3 && blades.length < count; i++) {
    const x = (rand() - 0.5) * area
    const z = (rand() - 0.5) * area
    const clump = perlin.fbm(x * 0.3 + 5.7, z * 0.3 + 3.1, 0, 3) * 0.5 + 0.5
    if (clump < 0.35) continue
    let blocked = false
    for (const p of placed) {
      if (V.dist([x, 0, z], p) < gap * clump) { blocked = true; break }
    }
    if (blocked) continue
    placed.push([x, 0, z])
    const hs = (0.8 + rand() * 0.4) * heightMultiplier
    const height = tpl.height * hs
    const phase = rand() * Math.PI * 2
    const cn = perlin.fbm(x * 2.1 + 1.7, z * 2.1 + 0.3, 0, 2) * 0.5 + 0.5
    const color = [
      tpl.colorMin[0] + (tpl.colorMax[0] - tpl.colorMin[0]) * cn,
      tpl.colorMin[1] + (tpl.colorMax[1] - tpl.colorMin[1]) * cn,
      tpl.colorMin[2] + (tpl.colorMax[2] - tpl.colorMin[2]) * cn,
    ]
    blades.push({
      position: [x, 0, z],
      height,
      width: tpl.width * (0.8 + rand() * 0.4),
      phase,
      color,
      bend: (rand() - 0.5) * 0.3,
      stiffness: tpl.stiffness * (0.9 + rand() * 0.2),
      segments: tpl.segments,
    })
  }

  const group = new SceneNode(`grass-${species}`)
  scene.root.addChild(group)
  const mesh = buildGrassMesh(blades, wind)
  mesh.name = 'grass-field'
  group.addChild(mesh)
  mesh.material = new Material({ color: [0.3, 0.6, 0.1], roughness: 0.9, sssStrength: 0.3, sssColor: [0.2, 0.5, 0.08] })
  return blades
}

function buildGrassMesh(blades, wind) {
  const verts = []
  const idx = []
  let vo = 0
  for (const b of blades) {
    const s = b.segments
    const spine = []
    for (let i = 0; i <= s; i++) {
      const t = i / s
      const p = [b.position[0], b.position[1] + t * b.height, b.position[2]]
      if (wind) {
        const d = wind.getDisplacement(p, t, b.phase)
        const flex = 1 - b.stiffness
        p[0] += d[0] * flex; p[1] += d[1] * flex; p[2] += d[2] * flex
      }
      p[1] += b.bend * Math.sin(t * Math.PI) * b.height * 0.1
      spine.push(p)
    }
    for (let i = 0; i <= s; i++) {
      const t = i / s
      const hw = b.width * (1 - t * 0.85) * 0.5
      let rx = 1, ry = 0, rz = 0
      if (i < s) {
        const tan = V.nrm(V.sub(spine[i + 1], spine[i]))
        const cr = V.cross(tan, [0, 1, 0])
        const cl = V.len(cr)
        if (cl > 0.001) { rx = cr[0] / cl; ry = cr[1] / cl; rz = cr[2] / cl }
      }
      const p = spine[i]
      verts.push(p[0] + rx * hw, p[1] + ry * hw, p[2] + rz * hw, t, b.color[0], b.color[1], b.color[2])
      verts.push(p[0] - rx * hw, p[1] - ry * hw, p[2] - rz * hw, t, b.color[0], b.color[1], b.color[2])
      if (i < s) idx.push(vo, vo + 2, vo + 1, vo + 1, vo + 2, vo + 3)
      vo += 2
    }
  }
  const mesh = new SceneNode('grass-mesh', 'mesh')
  mesh.userData.positions = new Float32Array(verts)
  mesh.userData.indices = new Uint16Array(idx)
  mesh.userData.stride = 7
  return mesh
}

export function grassSDF(blades, pos, wind) {
  let minD = Infinity
  for (const b of blades) {
    let best = Infinity
    for (let i = 0; i <= b.segments; i++) {
      const t = i / b.segments
      const p = [b.position[0], b.position[1] + t * b.height, b.position[2]]
      if (wind) {
        const d = wind.getDisplacement(p, t, b.phase)
        const flex = 1 - b.stiffness
        p[0] += d[0] * flex; p[1] += d[1] * flex; p[2] += d[2] * flex
      }
      const r = b.width * (1 - t * 0.85) * 0.5
      best = Math.min(best, V.dist(pos, p) - r)
    }
    minD = Math.min(minD, best)
  }
  return minD
}

export function grassMaterial(blade, pos) {
  const t = Math.max(0, Math.min(1, pos[1] / blade.height))
  const root = [0.5, 0.35, 0.05]
  const tip = blade.color
  const col = V.lerp(root, tip, t)
  const n = (Math.sin(pos[0] * 17.3 + pos[1] * 31.7 + pos[2] * 41.1) * 0.5 + 0.5) * 0.08
  return [col[0] + n, col[1] + n, col[2] + n]
}

export function customizeGrass(template, params) {
  const r = { ...template }
  if (params.height !== undefined) r.height *= params.height
  if (params.color !== undefined) {
    r.colorMin = params.color
    r.colorMax = [params.color[0] + 0.1, params.color[1] + 0.1, params.color[2] + 0.05]
  }
  if (params.season === 'autumn') { r.colorMin = [0.5, 0.4, 0.05]; r.colorMax = [0.6, 0.45, 0.1] }
  if (params.season === 'winter') { r.colorMin = [0.5, 0.48, 0.35]; r.colorMax = [0.55, 0.52, 0.4]; r.stiffness *= 1.3 }
  if (params.stiffness !== undefined) r.stiffness = params.stiffness
  if (params.width !== undefined) r.width = params.width
  if (params.segments !== undefined) r.segments = params.segments
  if (params.density !== undefined) r.density = params.density
  return r
}
