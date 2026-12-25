import { V } from '../core/math.js'

const fbm = (x, y, p, o = 4) => {
  let v = 0, a = 1, f = 1
  for (let i = 0; i < o; i++) { v += a * p(x * f, y * f); a *= 0.5; f *= 2 }
  return v
}

const lrp = (a, b, t) => a + (b - a) * t
const clp = (x, lo = 0, hi = 1) => x < lo ? lo : x > hi ? hi : x

export class Material {
  constructor(p = {}) {
    this.color = p.color ?? [0.5, 0.5, 0.5]
    this.roughness = p.roughness ?? 0.5
    this.metalness = p.metalness ?? 0
    this.ao = p.ao ?? 1
    this.emission = p.emission ?? [0, 0, 0]
    this.sssStrength = p.sssStrength ?? 0
    this.sssColor = p.sssColor ?? [1, 1, 1]
    this.normalStrength = p.normalStrength ?? 1
  }

  toShaderData() {
    return {
      color: [...this.color],
      roughness: this.roughness,
      metalness: this.metalness,
      ao: this.ao,
      emission: [...this.emission],
      sssStrength: this.sssStrength,
      sssColor: [...this.sssColor],
      normalStrength: this.normalStrength
    }
  }
}

export function proceduralTexture(type, uv, params = {}, perlin) {
  const [u, v] = uv
  let r, g, b

  switch (type) {
    case 'bark': {
      const h = fbm(u * 3, v * 8, perlin)
      const g2 = fbm(u * 6 + 1.3, v * 16 + 2.7, perlin, 3)
      const s = Math.abs(v * 12 - Math.floor(v * 12 + 0.5)) * 2
      const bl = clp(s * 0.8 + h * 0.4 + g2 * 0.2)
      r = 0.3 + bl * 0.25; g = 0.2 + bl * 0.15; b = 0.1 + bl * 0.1
      break
    }
    case 'stone': {
      const h = fbm(u * 6, v * 6, perlin, 5)
      const d = fbm(u * 12, v * 12, perlin, 3)
      r = 0.45 + h * 0.3 + d * 0.1; g = 0.42 + h * 0.25 + d * 0.1; b = 0.38 + h * 0.2 + d * 0.1
      break
    }
    case 'grass': {
      const h = fbm(u * 4, v * 4, perlin, 4)
      const p = fbm(u * 8 + 5.1, v * 8 + 3.7, perlin, 2)
      r = 0.15 + h * 0.25; g = 0.4 + h * 0.4 + p * 0.15; b = 0.05 + h * 0.1
      break
    }
    case 'leaf': {
      const h = fbm(u * 5, v * 5, perlin, 3)
      const vn = Math.abs(perlin(u * 20, v * 20))
      const e = Math.abs(u - 0.5) * 2 + Math.abs(v - 0.5) * 2
      const d = clp(e * 0.3)
      r = 0.1 + h * 0.2 - d * 0.1; g = 0.35 + h * 0.4 + vn * 0.1 - d * 0.15; b = 0.02 + h * 0.05 - d * 0.02
      break
    }
    case 'dirt': {
      const h = fbm(u * 3, v * 3, perlin, 5)
      const s = fbm(u * 20, v * 20, perlin, 2)
      r = 0.35 + h * 0.2 + s * 0.05; g = 0.25 + h * 0.15 + s * 0.03; b = 0.12 + h * 0.08 + s * 0.02
      break
    }
    case 'sand': {
      const h = fbm(u * 8, v * 8, perlin, 4)
      const gr = fbm(u * 30, v * 30, perlin, 2)
      r = 0.65 + h * 0.15 + gr * 0.05; g = 0.55 + h * 0.12 + gr * 0.04; b = 0.35 + h * 0.08 + gr * 0.02
      break
    }
    case 'snow': {
      const h = fbm(u * 3, v * 3, perlin, 4)
      const d = fbm(u * 6 + 1.7, v * 6 + 4.3, perlin, 2)
      const bs = 0.85 + d * 0.1
      r = bs - h * 0.05; g = bs - h * 0.04; b = bs - h * 0.02
      break
    }
    case 'moss': {
      const h = fbm(u * 4, v * 4, perlin, 4)
      const p = fbm(u * 7 + 2.3, v * 7 + 1.1, perlin, 3)
      r = 0.08 + h * 0.12 + p * 0.1; g = 0.35 + h * 0.35 + p * 0.2; b = 0.05 + h * 0.08 + p * 0.05
      break
    }
    default: {
      const n = fbm(u, v, perlin)
      r = g = b = n
    }
  }

  return [clp(r), clp(g), clp(b)]
}

export function computeNormal(texFn, uv, eps = 0.001) {
  const [u, v] = uv
  const h = texFn(uv)[0]
  const hU = texFn([u + eps, v])[0]
  const hV = texFn([u, v + eps])[0]
  return V.nrm([-(hU - h) / eps, -(hV - h) / eps, 1])
}

export function sampleGradient(uv, stops) {
  if (!stops || !stops.length) return [0, 0, 0]
  if (stops.length === 1) return stops[0][1]
  const u = clp(uv[0])
  let i = 0
  while (i < stops.length - 2 && stops[i + 1][0] < u) i++
  const [t0, c0] = stops[i]
  const [t1, c1] = stops[i + 1]
  const t = (u - t0) / (t1 - t0)
  return [lrp(c0[0], c1[0], t), lrp(c0[1], c1[1], t), lrp(c0[2], c1[2], t)]
}
