# VENGIANCE Engine — Implementation Plan

> Based on full codebase analysis of 30 files (~4,888 lines)

---

## PHASE 1: Fix Current Renderer (Immediate Visual Improvement)

**Goal:** Make the existing renderer produce dramatically better images by wiring up code that already exists.

### 1A. Wire Cook-Torrance PBR into renderer.js

**Problem:** `renderer.js:47-52` uses flat Lambertian:
```js
const ndl = Math.max(0, V.dot(n, this.sunDir));
const li = Math.min(1, this.ambient + ndl * 0.7);
```
Meanwhile `lighting.js` has full Cook-Torrance BRDF (`computeLighting`) + soft shadows (`computeShadow`) that are exported but never called.

**File:** `core/renderer.js`

**Changes:**
1. Add imports: `computeLighting`, `computeShadow` from `./lighting.js`
2. Add a `materials` config to constructor (lights array, sunDir, skyColor)
3. Replace the Lambertian shading block (lines 44-53) with:

```js
// Replace lines 44-53 with:
if (hit) {
  const n = this._normal(pt, sceneSDF);
  const v = V.nrm(V.sub(camPos, pt));
  const mat = sceneMat(pt); // now returns {albedo, roughness, metallic, ...}
  const shadow = computeShadow(pt, this.sunDir, sceneSDF);
  const lit = computeLighting(
    pt, n, v, mat, this.lights, this.sunDir, this.skyColor
  );
  // Apply shadow
  const shadowFactor = this.ambient + (1 - this.ambient) * shadow;
  const fog = Math.min(1, Math.exp(-t * this.fogDensity));
  const r = lit[0] * shadowFactor;
  const g = lit[1] * shadowFactor;
  const b = lit[2] * shadowFactor;
  pixels[i]   = Math.min(255, (r * fog + this.fogColor[0] * (1 - fog)) * 255) | 0;
  pixels[i+1] = Math.min(255, (g * fog + this.fogColor[1] * (1 - fog)) * 255) | 0;
  pixels[i+2] = Math.min(255, (b * fog + this.fogColor[2] * (1 - fog)) * 255) | 0;
} else { /* sky unchanged */ }
```

4. Update `sceneMat()` call — it must now return a material object `{albedo, roughness, metallic, subsurface, foliage}` instead of flat `[r,g,b]`.

**Dependency:** Requires 1B (getMaterial returns PBR material).

### 1B. Upgrade scene-composer.js getMaterial to Return PBR Objects

**Problem:** `scene-composer.js:249-264` returns flat `[r,g,b]` arrays. The `computeLighting` function expects `{albedo, roughness, metallic, subsurface, foliage}`.

**File:** `scene-composer.js`

**Changes:**
Replace `getMaterial()` (lines 249-264):

```js
function getMaterial(pos) {
  const td = terrainSDF(pos);
  if (td > 0) {
    // Terrain — use procedural textures from material.js
    const nx = pos[0] / terrain.width * 2;
    const nz = pos[2] / terrain.depth * 2;
    const h = perlin.fbm(nx, nz, 0, 4);
    const uv = [pos[0] * 0.01, pos[2] * 0.01];
    const texColor = proceduralTexture(
      h < -0.1 ? 'sand' : h > 0.3 ? 'grass' : 'dirt',
      uv, {}, perlin
    );
    return {
      albedo: texColor,
      roughness: 0.85,
      metallic: 0,
      subsurface: 0,
      foliage: false
    };
  }
  for (const tdItem of treeDataList) {
    if (tdItem.data) {
      const tdSDF = treeSDF(pos, tdItem.data);
      if (tdSDF < 0.5) {
        const baseColor = treeMaterial(pos, tdItem.data);
        const isLeaf = tdSDF > tdItem.data.trunk.bottomR * 0.5; // rough heuristic
        return {
          albedo: baseColor,
          roughness: isLeaf ? 0.6 : 0.85,
          metallic: 0,
          subsurface: isLeaf ? 0.3 : 0,
          foliage: isLeaf
        };
      }
    }
  }
  // Default
  return { albedo: [0.25, 0.5, 0.12], roughness: 0.8, metallic: 0, foliage: false };
}
```

**Add import:** `import { proceduralTexture } from './core/material.js';`

### 1C. Wire Post-Processing into CLI render Command

**Problem:** `cli.js:58-59` renders directly to PNG with no post-processing. The entire 408-line `postprocess.js` is exported but never applied.

**File:** `cli.js`

**Changes to `render` case (lines 33-61):**

```js
case 'render': {
  // ... existing config loading ...
  
  // Add postprocess import
  const { applyFullPipeline, createDefaultPipeline } = await import('./core/postprocess.js');
  
  LOG(`${C.Y}Rendering${C.Z} ${width}x${height}...`);
  const pixels = renderer.render(composed.getSDF, composed.getMaterial, camPos, camTarget, camFov);
  
  // Apply post-processing pipeline
  const ppConfig = config.postprocess || createDefaultPipeline();
  const processed = applyFullPipeline(pixels, width, height, ppConfig);
  
  await savePNG(processed, width, height, output);
  LOG(`${C.G}Done${C.Z} — ${output}`);
  break;
}
```

### 1D. Add Jittered Supersampling AA to Renderer

**File:** `core/renderer.js`

**Changes:**
1. Add `samples` property (default 1 for no AA, 4 for 2x2 SSAA)
2. For each pixel, cast multiple rays with jittered offsets:

```js
constructor(width = 640, height = 360) {
  // ... existing ...
  this.samples = 1; // 1 = no AA, 4 = 2x2, 9 = 3x3
}

render(sceneSDF, sceneMat, camPos, lookAt, fov = 50) {
  const W = this.width, H = this.height;
  const pixels = new Float32Array(W * H * 4); // use float for accumulation
  const sqrtSamples = Math.ceil(Math.sqrt(this.samples));
  
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let r = 0, g = 0, b = 0;
      for (let sy = 0; sy < sqrtSamples; sy++) {
        for (let sx = 0; sx < sqrtSamples; sx++) {
          const jitterX = (sx + Math.random()) / sqrtSamples - 0.5;
          const jitterY = (sy + Math.random()) / sqrtSamples - 0.5;
          const px = (2 * (x + 0.5 + jitterX) / W - 1) * asp * tf;
          const py = (1 - 2 * (y + 0.5 + jitterY) / H) * tf;
          // ... ray march, accumulate ...
          r += pixelR; g += pixelG; b += pixelB;
        }
      }
      const inv = 1 / (sqrtSamples * sqrtSamples);
      const i = (y * W + x) * 4;
      pixels[i]   = r * inv;
      pixels[i+1] = g * inv;
      pixels[i+2] = b * inv;
      pixels[i+3] = 1;
    }
  }
  // Convert to Uint8
  const out = new Uint8Array(W * H * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    out[i]   = Math.min(255, Math.max(0, Math.round(pixels[i] * 255)));
    out[i+1] = Math.min(255, Math.max(0, Math.round(pixels[i+1] * 255)));
    out[i+2] = Math.min(255, Math.max(0, Math.round(pixels[i+2] * 255)));
    out[i+3] = 255;
  }
  return out;
}
```

### 1E. Fix Water Position Bug in scene-composer.js

**Problem:** `scene-composer.js:174` reads `wc.position` but `forest-scene.json:38` uses `level: -0.3` instead of `position: [0, -0.3, 0]`. Also `createWater` in `water.js:58` expects `(scene, params, rng)` but scene-composer calls `createWater(scene, wc, waterH)` passing a number as 3rd arg.

**File:** `scene-composer.js`

**Fix lines 172-179:**
```js
if (config.water) {
  const wc = config.water;
  // Support both 'position' array and 'level' number
  const waterPos = wc.position || [0, wc.level ?? -0.3, 0];
  const waterH = heightFn(waterPos[0], waterPos[2]) + waterPos[1];
  if (createWater) {
    waterNode = createWater(scene, { ...wc, position: waterPos }, rng);
    if (waterNode) scene.root.addChild(waterNode);
  }
}
```

Also fix `waterSDF` (line 180) to use the water node's actual position:
```js
const waterSDF = waterNode
  ? ((pos) => (waterNode.position ? waterNode.position[1] : 0) - pos[1])
  : null;
```

### 1F. Fix animate Command Re-importing Modules Every Frame

**Problem:** `cli.js:109` — inside the render loop:
```js
const composed = await import('./scene-composer.js').then(m => m.composeScene(config, createRNG(42)));
```
This dynamic `import()` is called every frame (300 times for 10s@30fps).

**File:** `cli.js`

**Fix:** Hoist the import outside the loop (lines 98-119):
```js
case 'animate': {
  // ... existing setup ...
  
  const { composeScene } = await import('./scene-composer.js');
  const { RayMarchRenderer, Camera, Timeline, createRNG } = await import('./index.js');
  const renderer = new RayMarchRenderer(1920, 1080);
  
  // Compose scene ONCE
  const composed = composeScene(config, createRNG(42));
  
  LOG(`${C.Y}Animating${C.Z} ${duration}s at ${fps}fps (${totalFrames} frames)`);
  const frames = [];
  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    const cam = new Camera('main');
    cam.orbit(t * 0.2, 6, 1.5);
    // Use pre-composed scene, only move camera
    const pixels = renderer.render(
      composed.getSDF, composed.getMaterial,
      cam.position, cam.target, cam.fov
    );
    frames.push(pixels);
    // ... progress bar unchanged ...
  }
  // ... rest unchanged ...
}
```

### 1G. Wire Lights from Config into Renderer

**Problem:** `scene-composer.js` creates `SunLight`, `SkyLight`, `PointLight` objects and adds them to the scene, but `renderer.js` has its own hardcoded `sunDir` and `ambient`. The lights from config are ignored.

**File:** `core/renderer.js` + `cli.js`

**renderer.js changes:**
```js
constructor(width = 640, height = 360) {
  // ... existing ...
  this.lights = [];       // point lights from config
  this.sunDir = V.nrm([0.6, 0.8, 0.3]);
  this.skyColor = [0.4, 0.6, 1.0];
}

setSceneLights(sceneLights) {
  for (const l of sceneLights) {
    if (l instanceof SunLight || l.constructor.name === 'SunLight') {
      this.sunDir = l.direction;
    } else if (l.direction !== undefined) {
      // SunLight-like
      this.sunDir = l.direction;
    } else if (l.position !== undefined) {
      // PointLight
      this.lights.push(l);
    }
  }
}
```

**cli.js changes (render case):**
```js
const renderer = new RayMarchRenderer(width, height);
renderer.setSceneLights(composed.scene.lights);
```

### Phase 1 Testing Strategy

1. **Visual comparison:** Render `forest-scene.json` before/after — should show shadows, PBR materials, post-processing
2. **Unit test for water fix:** Create test config with `level: -0.3`, verify water renders at correct height
3. **Animate performance:** Render 100 frames, measure time — should be 30-50% faster without re-imports
4. **AA test:** Render at 2x with `samples=4`, verify smoother edges

### Phase 1 Expected Outcome

- Shadows visible on terrain and trees
- Bark textures show proper roughness/metallic response
- Leaf materials have subsurface scattering glow
- Post-processing (bloom, vignette, color grading, tone mapping) applied
- Anti-aliased edges on geometry
- Water at correct height
- Animate 30-50% faster

---

## PHASE 2: Upgrade to Path Tracer

**Goal:** Replace the direct-illumination ray marcher with a Monte Carlo path tracer for global illumination.

### 2A. Create Path Tracer Core

**New file:** `core/pathtracer.js`

**Algorithm: Unidirectional Path Tracing with Next Event Estimation (NEE)**

```js
import { V } from './math.js';
import { computeShadow } from './lighting.js';

export class PathTracer {
  constructor(width = 640, height = 360) {
    this.width = width;
    this.height = height;
    this.maxDepth = 5;         // max bounces
    this.samplesPerPixel = 16; // spp
    this.maxSteps = 80;        // SDF march steps
    this.surfaceDist = 0.005;
    this.maxDist = 100;
    this.bgColor = [0.15, 0.25, 0.45];
  }

  render(sceneSDF, sceneMat, camPos, lookAt, fov = 50) {
    const W = this.width, H = this.height;
    const f = fov * Math.PI / 180;
    const asp = W / H;
    const tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    
    const hdr = new Float32Array(W * H * 3); // HDR RGB
    
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        let r = 0, g = 0, b = 0;
        for (let s = 0; s < this.samplesPerPixel; s++) {
          // Jittered pixel center
          const jx = (x + Math.random()) / W;
          const jy = (y + Math.random()) / H;
          const px = (2 * jx - 1) * asp * tf;
          const py = (1 - 2 * jy) * tf;
          const dir = V.nrm(V.add(V.add(V.sc(right, px), V.sc(up, py)), fwd));
          
          const [lr, lg, lb] = this._trace(sceneSDF, sceneMat, camPos, dir);
          r += lr; g += lg; b += lb;
        }
        const inv = 1 / this.samplesPerPixel;
        const i = (y * W + x) * 3;
        hdr[i] = r * inv;
        hdr[i+1] = g * inv;
        hdr[i+2] = b * inv;
      }
    }
    return hdr;
  }

  _trace(sceneSDF, sceneMat, origin, direction) {
    let throughput = [1, 1, 1];
    let radiance = [0, 0, 0];
    let rayOrigin = origin;
    let rayDir = direction;
    
    for (let depth = 0; depth < this.maxDepth; depth++) {
      // March ray to find intersection
      const { hit, point, dist } = this._march(sceneSDF, rayOrigin, rayDir);
      
      if (!hit) {
        // Sky
        const sky = this._skyColor(rayDir);
        radiance = V.add(radiance, V.mul(throughput, sky));
        break;
      }
      
      const mat = sceneMat(point);
      const normal = this._normal(point, sceneSDF);
      const viewDir = V.sc(rayDir, -1);
      
      // Direct lighting (NEE)
      const direct = this._directLight(sceneSDF, point, normal, viewDir, mat);
      radiance = V.add(radiance, V.mul(throughput, direct));
      
      // Sample BRDF for next bounce
      const { newDir, brdf, pdf } = this._sampleBRDF(normal, viewDir, mat);
      if (pdf < 0.001) break;
      
      throughput = V.mul(throughput, V.sc(brdf, 1 / pdf));
      
      // Offset origin to avoid self-intersection
      rayOrigin = V.add(point, V.sc(normal, 0.01));
      rayDir = newDir;
    }
    return radiance;
  }

  _march(sceneSDF, origin, dir) {
    let t = 0;
    for (let i = 0; i < this.maxSteps; i++) {
      const p = V.add(origin, V.sc(dir, t));
      const d = sceneSDF(p);
      if (d < this.surfaceDist) return { hit: true, point: p, dist: t };
      if (t > this.maxDist) break;
      t += d * 0.8;
    }
    return { hit: false, point: null, dist: t };
  }

  _normal(p, sceneSDF) {
    const e = 0.01;
    return V.nrm([
      sceneSDF([p[0]+e,p[1],p[2]]) - sceneSDF([p[0]-e,p[1],p[2]]),
      sceneSDF([p[0],p[1]+e,p[2]]) - sceneSDF([p[0],p[1]-e,p[2]]),
      sceneSDF([p[0],p[1],p[2]+e]) - sceneSDF([p[0],p[1],p[2]-e])
    ]);
  }

  _directLight(sceneSDF, point, normal, viewDir, mat) {
    // Next Event Estimation: sample the sun directly
    const sunDir = V.nrm([0.6, 0.8, 0.3]);
    const sunColor = [1.2, 1.14, 0.96]; // sun intensity * color
    const shadow = computeShadow(point, sunDir, sceneSDF);
    if (shadow < 0.01) return [0, 0, 0];
    
    const ndl = Math.max(0, V.dot(normal, sunDir));
    const albedo = mat.albedo || [0.5, 0.5, 0.5];
    const diff = V.sc(albedo, ndl * INV_PI * shadow);
    return V.mul(diff, sunColor);
  }

  _sampleBRDF(normal, viewDir, mat) {
    // Cosine-weighted hemisphere sampling for diffuse
    // GGX importance sampling for specular (simplified)
    const r1 = Math.random() * 2 * Math.PI;
    const r2 = Math.random();
    const r2s = Math.sqrt(r2);
    
    const w = normal;
    const u = Math.abs(w[0]) > 0.1 ? V.cross([0,1,0], w) : V.cross([1,0,0], w);
    const v = V.cross(w, u);
    
    const dir = V.nrm(V.add(V.add(V.sc(u, Math.cos(r1)*r2s), V.sc(v, Math.sin(r1)*r2s)), V.sc(w, Math.sqrt(1-r2))));
    
    const albedo = mat.albedo || [0.5, 0.5, 0.5];
    const pdf = Math.max(0, V.dot(normal, dir)) * INV_PI;
    const brdf = V.sc(albedo, INV_PI);
    
    return { newDir: dir, brdf, pdf };
  }

  _skyColor(dir) {
    const t = Math.max(0, dir[1]);
    return [
      0.15 + t * 0.6,
      0.25 + t * 0.5,
      0.45 + t * 0.35
    ];
  }
}
```

### 2B. Add Refraction/Transmission

**File:** `core/pathtracer.js`

Add to `_trace()` — after computing `mat`, check for transmission:

```js
// In _trace, after getting mat:
if (mat.transmission > 0 && depth < this.maxDepth - 1) {
  const ior = mat.ior || 1.5;
  const cosI = -V.dot(normal, rayDir);
  const k = 1 - ior * ior * (1 - cosI * cosI);
  if (k > 0) {
    const refractDir = V.add(V.sc(rayDir, ior), V.sc(normal, ior * cosI - Math.sqrt(k)));
    // Fresnel
    const fresnel = Math.pow(1 - cosI, 5);
    const { newDir: reflDir } = this._sampleBRDF(normal, viewDir, mat);
    // Mix refraction and reflection based on Fresnel
    const useRefract = Math.random() > fresnel;
    rayDir = useRefract ? V.nrm(refractDir) : reflDir;
    throughput = V.mul(throughput, mat.albedo);
    continue; // skip the normal BRDF sample
  }
}
```

### 2C. Add Volumetric Rendering (Clouds/Fog)

**File:** `core/pathtracer.js`

Add volumetric scattering for participating media:

```js
_volumetricScatter(sceneSDF, origin, dir, maxDist) {
  const stepSize = 0.5;
  let t = 0;
  let transmittance = 1;
  let scattered = [0, 0, 0];
  
  while (t < maxDist && transmittance > 0.01) {
    const p = V.add(origin, V.sc(dir, t));
    const density = this._mediumDensity(p); // fog/cloud density at point
    
    if (density > 0.01) {
      // In-scattering
      const sunDir = V.nrm([0.6, 0.8, 0.3]);
      const sunLight = this._trace(sceneSDF, sceneMat, p, sunDir); // expensive!
      const scatterCoeff = density * 0.1;
      scattered = V.add(scattered, V.sc(sunLight, scatterCoeff * transmittance));
      transmittance *= Math.exp(-density * stepSize);
    }
    t += stepSize;
  }
  return { transmittance, scattered };
}

_mediumDensity(p) {
  // Height-based fog
  const heightFog = Math.max(0, 1 - p[1] / 5) * 0.02;
  return heightFog;
}
```

### 2D. HDR Output (Real EXR)

**File:** `output/image.js`

Replace the stub `saveEXR` with a real minimal EXR writer:

```js
function saveEXR(pixels, width, height, filePath) {
  // pixels is Float32Array [r,g,b, r,g,b, ...] (3 channels, no alpha)
  // Minimal EXR implementation — half-float compression
  const FLOAT_RANGE = 65504;
  const SIGN = 0x8000;
  const EXP = 0x7C00;
  const MANT = 0x03FF;
  
  function floatToHalf(f) {
    if (f === 0) return 0;
    const sign = f < 0 ? SIGN : 0;
    f = Math.abs(f);
    if (f > FLOAT_RANGE) return sign | EXP;
    let e = Math.floor(Math.log2(f)) + 15;
    if (e < 0) e = 0;
    const m = Math.round((f / Math.pow(2, e - 15) - 1) * MANT);
    return sign | (e << 10) | m;
  }
  
  // EXR header + data
  // This is a simplified single-channel-half-float EXR
  // For production use a proper EXR library
  const channels = 3; // RGB
  const pixelCount = width * height;
  
  // Build raw half-float data
  const rawData = Buffer.alloc(pixelCount * channels * 2);
  for (let i = 0; i < pixelCount; i++) {
    for (let c = 0; c < channels; c++) {
      const val = floatToHalf(pixels[i * channels + c]);
      rawData.writeUInt16LE(val, (i * channels + c) * 2);
    }
  }
  
  // For now, write as PFM (Portable Float Map) — simpler, still HDR
  savePFM(pixels, width, height, filePath.replace(/\.exr$/i, '.pfm'));
}

function savePFM(pixels, width, height, filePath) {
  const header = `PF\n${width} ${height}\n-1.0\n`; // -1.0 = little-endian
  const buf = Buffer.alloc(header.length + width * height * 12);
  buf.write(header);
  let offset = header.length;
  for (let i = 0; i < width * height; i++) {
    buf.writeFloatLE(pixels[i * 3], offset); offset += 4;
    buf.writeFloatLE(pixels[i * 3 + 1], offset); offset += 4;
    buf.writeFloatLE(pixels[i * 3 + 2], offset); offset += 4;
  }
  fs.writeFileSync(filePath, buf);
}
```

### Phase 2 Testing Strategy

1. **Cornell Box test:** Create a simple box scene, verify color bleeding (red wall tints nearby white floor)
2. **Glass sphere test:** Create a sphere with `transmission: 1, ior: 1.5`, verify refraction
3. **Performance:** Measure SPP/time tradeoff — 16 SPP should look decent, 64 SPP should be clean
4. **EXR output:** Verify HDR values > 1.0 are preserved (check with image viewer)

### Phase 2 Expected Outcome

- Global illumination: indirect lighting, color bleeding, soft shadows
- Refraction through glass/water materials
- Volumetric fog in atmosphere
- HDR output for compositing

---

## PHASE 3: Efficient Rendering Architecture

**Goal:** Make rendering fast enough for practical use through spatial acceleration, caching, and parallelism.

### 3A. BVH Acceleration Structure

**New file:** `core/bvh.js`

For scenes with many SDF objects (trees, rocks, animals), the ray marcher evaluates every SDF per step. A BVH bounding volume hierarchy skips objects that the ray can't possibly hit.

```js
export class BVH {
  constructor() {
    this.nodes = [];
    this.root = null;
  }

  build(objects) {
    // objects: [{bounds: {min, max}, sdf, material}]
    this.nodes = objects.map((o, i) => ({
      bounds: o.bounds,
      object: o,
      index: i
    }));
    this.root = this._buildRecursive(this.nodes);
  }

  _buildRecursive(nodes) {
    if (nodes.length === 0) return null;
    if (nodes.length === 1) return { leaf: true, object: nodes[0].object };
    
    // Split along largest axis
    let minB = [Infinity, Infinity, Infinity];
    let maxB = [-Infinity, -Infinity, -Infinity];
    for (const n of nodes) {
      for (let i = 0; i < 3; i++) {
        minB[i] = Math.min(minB[i], n.bounds.min[i]);
        maxB[i] = Math.max(maxB[i], n.bounds.max[i]);
      }
    }
    
    const size = [maxB[0]-minB[0], maxB[1]-minB[1], maxB[2]-minB[2]];
    const axis = size[0] > size[1] && size[0] > size[2] ? 0 : size[1] > size[2] ? 1 : 2;
    
    nodes.sort((a, b) => {
      const ca = (a.bounds.min[axis] + a.bounds.max[axis]) / 2;
      const cb = (b.bounds.min[axis] + b.bounds.max[axis]) / 2;
      return ca - cb;
    });
    
    const mid = nodes.length >> 1;
    return {
      leaf: false,
      axis,
      bounds: { min: minB, max: maxB },
      left: this._buildRecursive(nodes.slice(0, mid)),
      right: this._buildRecursive(nodes.slice(mid))
    };
  }

  // Replace sceneSDF with BVH-accelerated version
  createSDF(originalSDF) {
    return (pos) => this._query(this.root, pos, originalSDF);
  }

  _query(node, pos, fallback) {
    if (!node) return fallback(pos);
    if (node.leaf) return node.object.sdf(pos);
    if (!this._inBounds(pos, node.bounds)) return Infinity;
    return Math.min(
      this._query(node.left, pos, fallback),
      this._query(node.right, pos, fallback)
    );
  }

  _inBounds(pos, bounds) {
    return pos[0] >= bounds.min[0] - 1 && pos[0] <= bounds.max[0] + 1 &&
           pos[1] >= bounds.min[1] - 1 && pos[1] <= bounds.max[1] + 1 &&
           pos[2] >= bounds.min[2] - 1 && pos[2] <= bounds.max[2] + 1;
  }
}
```

### 3B. Temporal Coherence (Frame Reuse)

**New file:** `core/temporal.js`

For animation, reuse spatial data between frames when camera movement is small:

```js
export class TemporalCache {
  constructor(width, height) {
    this.prevHDR = null;
    this.prevDepth = null;
    this.prevNormal = null;
    this.width = width;
    this.height = height;
  }

  // Reproject previous frame using camera motion
  reproject(prevCam, newCam, prevPixels) {
    if (!this.prevHDR) return null;
    // Compute camera matrices
    const prevView = Mat4.lookAt(prevCam.position, prevCam.target, [0,1,0]);
    const newView = Mat4.lookAt(newCam.position, newCam.target, [0,1,0]);
    const delta = Mat4.mul(newView, Mat4.invert(prevView));
    
    const reprojected = new Float32Array(this.width * this.height * 3);
    const valid = new Uint8Array(this.width * this.height);
    
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const i = (y * this.width + x) * 3;
        // Simple reprojection — transform prev pixel through delta matrix
        // If reprojected position is within bounds, reuse
        // (simplified — full implementation needs depth buffer)
        reprojected[i] = this.prevHDR[i] * 0.8; // temporal blend
        reprojected[i+1] = this.prevHDR[i+1] * 0.8;
        reprojected[i+2] = this.prevHDR[i+2] * 0.8;
      }
    }
    return reprojected;
  }

  store(hdr, depth, normal) {
    this.prevHDR = hdr;
    this.prevDepth = depth;
    this.prevNormal = normal;
  }
}
```

### 3C. Adaptive Sampling

**File:** `core/pathtracer.js`

Add adaptive sampling — more samples in noisy areas:

```js
render(sceneSDF, sceneMat, camPos, lookAt, fov = 50) {
  // ... setup ...
  
  const sampleCount = new Float32Array(W * H);
  const hdr = new Float32Array(W * H * 3);
  const variance = new Float32Array(W * H);
  
  // First pass: 4 SPP everywhere
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      for (let s = 0; s < 4; s++) {
        const { r, g, b } = this._sample(sceneSDF, sceneMat, x, y, W, H, ...);
        const i = (y * W + x) * 3;
        hdr[i] += r; hdr[i+1] += g; hdr[i+2] += b;
      }
      sampleCount[y * W + x] = 4;
    }
  }
  
  // Compute variance per pixel
  for (let i = 0; i < W * H; i++) {
    const n = sampleCount[i];
    const mean = (hdr[i*3] + hdr[i*3+1] + hdr[i*3+2]) / (3 * n);
    variance[i] = mean; // simplified — full version tracks sum of squares
  }
  
  // Adaptive pass: more samples where variance is high
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const idx = y * W + x;
      const targetSPP = variance[idx] > 0.1 ? 32 : 8;
      const current = sampleCount[idx];
      for (let s = current; s < targetSPP; s++) {
        const { r, g, b } = this._sample(sceneSDF, sceneMat, x, y, W, H, ...);
        const i = idx * 3;
        hdr[i] += r; hdr[i+1] += g; hdr[i+2] += b;
      }
      sampleCount[idx] = targetSPP;
      // Normalize
      const n = targetSPP;
      hdr[idx*3] /= n; hdr[idx*3+1] /= n; hdr[idx*3+2] /= n;
    }
  }
  
  return hdr;
}
```

### 3D. Tile-Based Rendering with Web Workers

**New file:** `core/tile-renderer.js`

Split image into tiles for parallel rendering:

```js
export class TileRenderer {
  constructor(renderer, tileSize = 64) {
    this.renderer = renderer;
    this.tileSize = tileSize;
  }

  async renderTiled(sceneSDF, sceneMat, camPos, lookAt, fov, width, height, onProgress) {
    const tilesX = Math.ceil(width / this.tileSize);
    const tilesY = Math.ceil(height / this.tileSize);
    const totalTiles = tilesX * tilesY;
    const pixels = new Uint8Array(width * height * 4);
    
    // Sequential tile rendering (Node.js — no workers)
    let completed = 0;
    for (let ty = 0; ty < tilesY; ty++) {
      for (let tx = 0; tx < tilesX; tx++) {
        this._renderTile(pixels, tx, ty, tilesX, tilesY, width, height,
          sceneSDF, sceneMat, camPos, lookAt, fov);
        completed++;
        if (onProgress) onProgress(completed / totalTiles);
      }
    }
    return pixels;
  }

  _renderTile(pixels, tx, ty, tilesX, tilesY, fullW, fullH,
    sceneSDF, sceneMat, camPos, lookAt, fov) {
    const ts = this.tileSize;
    const x0 = tx * ts, y0 = ty * ts;
    const w = Math.min(ts, fullW - x0);
    const h = Math.min(ts, fullH - y0);
    
    // Create sub-renderer for this tile region
    const f = fov * Math.PI / 180;
    const asp = fullW / fullH;
    const tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        const px = (2 * (x + 0.5) / fullW - 1) * asp * tf;
        const py = (1 - 2 * (y + 0.5) / fullH) * tf;
        const dir = V.nrm(V.add(V.add(V.sc(right, px), V.sc(up, py)), fwd));
        
        // March + shade (same as renderer)
        let t = 0, hit = false, pt = null;
        for (let i = 0; i < 80; i++) {
          pt = V.add(camPos, V.sc(dir, t));
          const d = sceneSDF(pt);
          if (d < 0.005) { hit = true; break; }
          if (t > 100) break;
          t += d * 0.8;
        }
        
        const pi = (y * fullW + x) * 4;
        if (hit) {
          // PBR shading (from Phase 1)
          const n = this._normal(pt, sceneSDF);
          const v = V.nrm(V.sub(camPos, pt));
          const mat = sceneMat(pt);
          const lit = computeLighting(pt, n, v, mat, [], V.nrm([0.6, 0.8, 0.3]), [0.4, 0.6, 1]);
          pixels[pi] = Math.min(255, lit[0] * 255) | 0;
          pixels[pi+1] = Math.min(255, lit[1] * 255) | 0;
          pixels[pi+2] = Math.min(255, lit[2] * 255) | 0;
        } else {
          pixels[pi] = 40; pixels[pi+1] = 65; pixels[pi+2] = 115;
        }
        pixels[pi+3] = 255;
      }
    }
  }

  _normal(p, sceneSDF) {
    const e = 0.01;
    return V.nrm([
      sceneSDF([p[0]+e,p[1],p[2]]) - sceneSDF([p[0]-e,p[1],p[2]]),
      sceneSDF([p[0],p[1]+e,p[2]]) - sceneSDF([p[0],p[1]-e,p[2]]),
      sceneSDF([p[0],p[1],p[2]+e]) - sceneSDF([p[0],p[1],p[2]-e])
    ]);
  }
}
```

### 3E. Quantized Computation

**File:** `core/renderer.js` + `core/pathtracer.js`

Add quantization options for extreme efficiency:

```js
// In constructor:
this.quantizeNormals = false;  // 8-bit normals (saves bandwidth)
this.quantizeMaterials = false; // 4-bit material indices
this.sparseRendering = false;  // skip sky pixels, only render geometry

// Normal quantization
_quantizeNormal(n) {
  // Map [-1,1] to [0,255]
  return [
    ((n[0] * 0.5 + 0.5) * 255) | 0,
    ((n[1] * 0.5 + 0.5) * 255) | 0,
    ((n[2] * 0.5 + 0.5) * 255) | 0
  ];
}

// Sparse rendering — only shade pixels near geometry
_sparseRender(sceneSDF, camPos, dir) {
  // Quick low-res depth pass first
  const lr = 4; // 4x downsample
  const lrDepth = new Float32Array(Math.ceil(W/lr) * Math.ceil(H/lr));
  // ... fill lrDepth at 4x downsample ...
  
  // Only fully shade pixels adjacent to depth discontinuities
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const lrIdx = Math.floor(y/lr) * Math.ceil(W/lr) + Math.floor(x/lr);
      const d = lrDepth[lrIdx];
      if (d > 90) continue; // sky — use fast lookup
      // ... full shade ...
    }
  }
}
```

### 3F. Deterministic Caching

**New file:** `core/cache.js`

Cache rendered tiles/regions so identical seeds produce identical output:

```js
import { createHash } from 'crypto';

export class RenderCache {
  constructor(cacheDir = '.vengiance-cache') {
    this.cacheDir = cacheDir;
    this.memoryCache = new Map();
  }

  key(sceneConfig, camera, width, height, spp) {
    const hash = createHash('sha256');
    hash.update(JSON.stringify(sceneConfig));
    hash.update(JSON.stringify(camera));
    hash.update(`${width}x${height}@${spp}`);
    return hash.digest('hex').slice(0, 16);
  }

  get(key) {
    return this.memoryCache.get(key) || null;
  }

  set(key, pixels) {
    this.memoryCache.set(key, pixels);
  }

  // Tile-level caching
  tileKey(sceneConfig, camera, tx, ty, spp) {
    return this.key(sceneConfig, camera, tx, ty, spp) + `_${tx}_${ty}`;
  }
}
```

### Phase 3 Testing Strategy

1. **BVH benchmark:** Create scene with 100 trees, measure SDF evaluation time with/without BVH
2. **Temporal test:** Render 2 frames with small camera movement, verify reprojection reduces noise
3. **Adaptive test:** Render Cornell box, verify edge pixels get more samples than flat walls
4. **Cache test:** Render same scene twice, verify second render uses cache

### Phase 3 Expected Outcome

- BVH: 2-5x speedup for scenes with many objects
- Adaptive sampling: 30-50% fewer total samples for same quality
- Tile rendering: enables future Web Worker parallelism
- Deterministic cache: instant re-render for identical parameters

---

## PHASE 4: Blender MCP Integration

**Goal:** Export VENGIANCE scenes to Blender for production rendering with Cycles.

### 4A. Scene JSON Export Format

**New file:** `export/blender-export.js`

```js
export function exportToBlender(composedScene, config) {
  const blenderScene = {
    format: 'vengiance_1.0',
    version: '0.2.0',
    camera: exportCamera(config),
    lights: exportLights(composedScene),
    materials: exportMaterials(composedScene),
    objects: exportObjects(composedScene),
    world: exportWorld(config)
  };
  return blenderScene;
}

function exportCamera(config) {
  const cam = config.camera || { position: [0,2,8], target: [0,0,0], fov: 50 };
  return {
    type: 'PERSP',
    position: cam.position,
    rotation_euler: computeEuler(cam.position, cam.target, [0,1,0]),
    lens: cam.fov,
    clip_start: 0.1,
    clip_end: 1000
  };
}

function exportLights(composedScene) {
  const lights = [];
  for (const light of composedScene.scene.lights) {
    if (light.direction) {
      // Sun light
      lights.push({
        type: 'SUN',
        direction: light.direction,
        color: light.color,
        energy: light.intensity * 1000, // Blender uses different units
        angle: Math.acos(0.99) // angular diameter
      });
    } else if (light.position) {
      lights.push({
        type: 'POINT',
        position: light.position,
        color: light.color,
        energy: light.intensity * 100,
        shadow_soft_size: light.radius || 0
      });
    }
  }
  return lights;
}

function exportMaterials(composedScene) {
  // Map VENGIANCE materials to Principled BSDF
  const materials = new Map();
  
  function mapMaterial(name, mat) {
    return {
      name,
      PrincipledBSDF: {
        base_color: mat.albedo || [0.5, 0.5, 0.5],
        metallic: mat.metallic || 0,
        roughness: mat.roughness || 0.5,
        subsurface: mat.subsurface || 0,
        subsurface_color: mat.sssColor || [1, 1, 1],
        transmission: mat.transmission || 0,
        ior: mat.ior || 1.45,
        emission_strength: mat.emission ? 1 : 0,
        emission_color: mat.emission || [0, 0, 0]
      }
    };
  }
  
  // Collect unique materials
  composedScene.scene.traverse(node => {
    if (node.userData.material) {
      const m = node.userData.material;
      const key = `${m.type}_${JSON.stringify(m.color)}`;
      if (!materials.has(key)) {
        materials.set(key, mapMaterial(key, m));
      }
    }
  });
  
  return [...materials.values()];
}

function exportObjects(composedScene) {
  const objects = [];
  composedScene.scene.traverse(node => {
    if (node.type === 'mesh' || node.type === 'sphere' || node.type === 'cylinder') {
      objects.push({
        name: node.name,
        type: node.type,
        position: node.position,
        rotation: node.rotation,
        scale: node.scale,
        material: node.userData.material ? node.userData.material.type : null,
        // SDF data for Cycles displacement
        sdf: node.userData.treeData ? 'tree' : node.type
      });
    }
  });
  return objects;
}

function exportWorld(config) {
  const sky = config.sky || { preset: 'clear_day', timeOfDay: 14 };
  return {
    type: 'SKY_TEXTURE',
    sky_type: 'NISHITA',
    sun_elevation: ((config.lighting?.sunElevation || 45) * Math.PI) / 180,
    sun_rotation: 0,
    air_density: 1.0,
    dust_density: 0.1,
    ozone_density: 1.0
  };
}
```

### 4B. Blender Import Script

**New file:** `export/blender_import.py`

```python
"""
VENGIANCE Scene Importer for Blender
Run: blender --python blender_import.py -- scene.json
"""
import bpy
import json
import sys
import math
import os

def import_scene(filepath):
    with open(filepath) as f:
        scene = json.load(f)
    
    # Clear existing
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.object.delete()
    
    # Import camera
    cam_data = scene.get('camera', {})
    bpy.ops.object.camera_add(
        location=cam_data.get('position', (0, 2, 8))
    )
    cam = bpy.context.object
    cam.rotation_euler = tuple(cam_data.get('rotation_euler', (0, 0, 0)))
    cam.data.lens = cam_data.get('lens', 50)
    cam.data.clip_start = cam_data.get('clip_start', 0.1)
    cam.data.clip_end = cam_data.get('clip_end', 1000)
    bpy.context.scene.camera = cam
    
    # Import lights
    for light in scene.get('lights', []):
        if light['type'] == 'SUN':
            bpy.ops.object.light_add(type='SUN', location=(0, 0, 0))
            obj = bpy.context.object
            obj.data.energy = light.get('energy', 1)
            obj.data.color = light.get('color', (1, 1, 1))
            # Point sun direction
            d = light.get('direction', (0.6, 0.8, 0.3))
            obj.rotation_euler = (
                math.atan2(d[2], d[1]),
                0,
                math.atan2(d[0], d[1])
            )
        elif light['type'] == 'POINT':
            bpy.ops.object.light_add(type='POINT', location=light.get('position', (0, 2, 0)))
            obj = bpy.context.object
            obj.data.energy = light.get('energy', 100)
            obj.data.color = light.get('color', (1, 1, 1))
            if light.get('shadow_soft_size', 0) > 0:
                obj.data.shadow_soft_size = light['shadow_soft_size']
    
    # Import materials
    mat_cache = {}
    for mat_def in scene.get('materials', []):
        mat = bpy.data.materials.new(name=mat_def['name'])
        mat.use_nodes = True
        bsdf = mat.node_tree.nodes.get('Principled BSDF')
        if bsdf and 'PrincipledBSDF' in mat_def:
            pbsdf = mat_def['PrincipledBSDF']
            bsdf.inputs['Base Color'].default_value = (*pbsdf.get('base_color', (0.5, 0.5, 0.5)), 1)
            bsdf.inputs['Metallic'].default_value = pbsdf.get('metallic', 0)
            bsdf.inputs['Roughness'].default_value = pbsdf.get('roughness', 0.5)
            if 'Subsurface' in bsdf.inputs:
                bsdf.inputs['Subsurface'].default_value = pbsdf.get('subsurface', 0)
            if 'Transmission' in bsdf.inputs:
                bsdf.inputs['Transmission'].default_value = pbsdf.get('transmission', 0)
            if 'IOR' in bsdf.inputs:
                bsdf.inputs['IOR'].default_value = pbsdf.get('ior', 1.45)
            if pbsdf.get('emission_strength', 0) > 0:
                bsdf.inputs['Emission Strength'].default_value = pbsdf['emission_strength']
                bsdf.inputs['Emission Color'].default_value = (*pbsdf.get('emission_color', (0,0,0)), 1)
        mat_cache[mat_def['name']] = mat
    
    # Import world
    world_data = scene.get('world', {})
    world = bpy.context.scene.world
    if world_data.get('type') == 'SKY_TEXTURE':
        world.use_nodes = True
        bg = world.node_tree.nodes.get('Background')
        sky_tex = world.node_tree.nodes.new('ShaderNodeTexSky')
        sky_tex.sky_type = world_data.get('sky_type', 'NISHITA')
        sky_tex.sun_elevation = world_data.get('sun_elevation', math.pi/4)
        world.node_tree.links.new(sky_tex.outputs['Color'], bg.inputs['Color'])
    
    # Import objects
    for obj_def in scene.get('objects', []):
        obj_type = obj_def.get('type', 'mesh')
        if obj_type in ('sphere', 'mesh'):
            bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=3)
            obj = bpy.context.object
            obj.name = obj_def.get('name', 'VENGIANCE_Object')
            obj.location = obj_def.get('position', (0, 0, 0))
            if obj_def.get('rotation'):
                obj.rotation_euler = obj_def['rotation']
            if obj_def.get('scale'):
                obj.scale = obj_def['scale']
            mat_name = obj_def.get('material')
            if mat_name and mat_name in mat_cache:
                obj.data.materials.append(mat_cache[mat_name])
    
    # Set render engine to Cycles
    bpy.context.scene.render.engine = 'CYCLES'
    bpy.context.scene.cycles.samples = 128
    
    print(f"VENGIANCE scene imported: {filepath}")

if __name__ == '__main__':
    args = sys.argv
    json_path = None
    for i, arg in enumerate(args):
        if arg == '--' and i + 1 < len(args):
            json_path = args[i + 1]
            break
    if json_path:
        import_scene(json_path)
    else:
        print("Usage: blender --python blender_import.py -- scene.json")
```

### 4C. CLI Export Command

**File:** `cli.js`

Add new `export-blender` command:

```js
case 'export-blender': {
  const [configPath, outputPath] = args.filter(a => !a.startsWith('--'));
  if (!configPath) E('Usage: vengiance export-blender <config.json> [output.json]');
  const output = outputPath || configPath.replace('.json', '-blender.json');
  
  const config = await loadSceneConfig(configPath);
  const { composeScene } = await import('./scene-composer.js');
  const { createRNG } = await import('./index.js');
  const { exportToBlender } = await import('./export/blender-export.js');
  
  const rng = createRNG(config.seed || 42);
  const composed = composeScene(config, rng);
  const blenderScene = exportToBlender(composed, config);
  
  const fs = await import('fs');
  fs.writeFileSync(output, JSON.stringify(blenderScene, null, 2));
  LOG(`${C.G}Done${C.Z} — ${output} (Blender-ready JSON)`);
  break;
}
```

### Phase 4 Testing Strategy

1. **Round-trip test:** Export → import → verify materials match
2. **Blender test:** Open Blender, run import script, verify scene loads
3. **Cycles render:** Verify Cycles renders the imported scene with correct PBR

### Phase 4 Expected Outcome

- One CLI command exports scene to Blender-ready format
- Python script imports into Blender with correct materials, lights, camera
- Cycles can render the scene with production quality

---

## PHASE 5: Multi-Renderer Architecture

**Goal:** Abstract the renderer interface so the same scene can be rendered by different backends.

### 5A. Renderer Abstraction Layer

**New file:** `core/renderer-interface.js`

```js
export class IRenderer {
  render(scene, camera, options) { throw new Error('Not implemented'); }
  getOutputFormat() { return 'rgba8'; }
  supportsFeature(feature) { return false; }
}

export class RendererRegistry {
  constructor() {
    this.renderers = new Map();
  }

  register(name, renderer) {
    this.renderers.set(name, renderer);
  }

  get(name) {
    return this.renderers.get(name);
  }

  list() {
    return [...this.renderers.keys()];
  }
}
```

### 5B. Concrete Renderers

**File structure:**
```
core/
  renderers/
    raymarch-renderer.js    — existing, wrapped
    pathtracer-renderer.js  — Phase 2, wrapped
    preview-renderer.js     — Three.js wrapper
    blender-renderer.js     — export to Blender
```

Each implements `IRenderer`:

```js
// core/renderers/raymarch-renderer.js
import { RayMarchRenderer } from '../renderer.js';
import { IRenderer } from '../renderer-interface.js';

export class RayMarchBackend extends IRenderer {
  constructor() {
    super();
    this.inner = new RayMarchRenderer();
  }

  render(composedScene, camera, options = {}) {
    this.inner.setSize(options.width || 1920, options.height || 1080);
    this.inner.samples = options.samples || 1;
    return this.inner.render(
      composedScene.getSDF,
      composedScene.getMaterial,
      camera.position,
      camera.target,
      camera.fov
    );
  }

  getOutputFormat() { return 'rgba8'; }
  supportsFeature(f) {
    return ['pbr', 'shadows', 'fog', 'aa'].includes(f);
  }
}
```

```js
// core/renderers/pathtracer-renderer.js
import { PathTracer } from '../pathtracer.js';
import { IRenderer } from '../renderer-interface.js';

export class PathTracerBackend extends IRenderer {
  constructor() {
    super();
    this.inner = new PathTracer();
  }

  render(composedScene, camera, options = {}) {
    this.inner.width = options.width || 1920;
    this.inner.height = options.height || 1080;
    this.inner.maxDepth = options.bounces || 5;
    this.inner.samplesPerPixel = options.spp || 16;
    const hdr = this.inner.render(
      composedScene.getSDF,
      composedScene.getMaterial,
      camera.position,
      camera.target,
      camera.fov
    );
    // Tone map to RGBA8
    return this._toneMap(hdr);
  }

  getOutputFormat() { return 'hdr_rgb'; }
  supportsFeature(f) {
    return ['pbr', 'shadows', 'fog', 'aa', 'gi', 'refraction', 'volumetrics'].includes(f);
  }

  _toneMap(hdr) {
    const pixels = new Uint8Array(hdr.length / 3 * 4);
    for (let i = 0; i < hdr.length; i += 3) {
      let r = hdr[i], g = hdr[i+1], b = hdr[i+2];
      // ACES tone mapping
      r = r * (2.51 * r + 0.03) / (r * (2.43 * r + 0.59) + 0.14);
      g = g * (2.51 * g + 0.03) / (g * (2.43 * g + 0.59) + 0.14);
      b = b * (2.51 * b + 0.03) / (b * (2.43 * b + 0.59) + 0.14);
      const pi = (i / 3) * 4;
      pixels[pi] = Math.min(255, Math.max(0, r * 255)) | 0;
      pixels[pi+1] = Math.min(255, Math.max(0, g * 255)) | 0;
      pixels[pi+2] = Math.min(255, Math.max(0, b * 255)) | 0;
      pixels[pi+3] = 255;
    }
    return pixels;
  }
}
```

### 5C. Updated CLI with Renderer Selection

**File:** `cli.js`

```js
case 'render': {
  const [configPath, outputPath, w, h] = args.filter(a => !a.startsWith('--'));
  // ... existing setup ...
  
  const rendererName = opts.renderer || 'raymarch'; // --renderer pathtracer
  const { RendererRegistry } = await import('./core/renderer-interface.js');
  const { RayMarchBackend } = await import('./core/renderers/raymarch-renderer.js');
  const { PathTracerBackend } = await import('./core/renderers/pathtracer-renderer.js');
  
  const registry = new RendererRegistry();
  registry.register('raymarch', new RayMarchBackend());
  registry.register('pathtracer', new PathTracerBackend());
  
  const renderer = registry.get(rendererName);
  if (!renderer) E(`Unknown renderer: ${rendererName}. Available: ${registry.list().join(', ')}`);
  
  LOG(`${C.Y}Rendering with ${rendererName}${C.Z} ${width}x${height}...`);
  const pixels = renderer.render(composed, { position: camPos, target: camTarget, fov: camFov }, {
    width, height,
    samples: parseInt(opts.samples) || 1,
    spp: parseInt(opts.spp) || 16,
    bounces: parseInt(opts.bounces) || 5
  });
  
  await savePNG(pixels, width, height, output);
  LOG(`${C.G}Done${C.Z} — ${output}`);
  break;
}
```

### Phase 5 Testing Strategy

1. **Registry test:** Verify all renderers register and list correctly
2. **Same scene, different renderers:** Render `forest-scene.json` with `--renderer raymarch` and `--renderer pathtracer`, compare outputs
3. **Feature detection:** Verify `supportsFeature('gi')` returns true only for pathtracer

### Phase 5 Expected Outcome

- Single CLI command can switch between renderers
- Same scene definition works with any renderer
- Feature detection enables quality/cost tradeoffs
- Extensible architecture for future GPU compute shader renderer

---

## File Change Summary

### Files to MODIFY
| File | Phase | Changes |
|------|-------|---------|
| `core/renderer.js` | 1 | Wire PBR, add AA, add lights array |
| `scene-composer.js` | 1 | Fix water bug, return PBR materials |
| `cli.js` | 1,2,4,5 | Wire postprocess, fix animate, add export-blender, add renderer selection |
| `output/image.js` | 2 | Real EXR/PFM output |
| `index.js` | 2,5 | Export new modules |

### Files to CREATE
| File | Phase | Purpose |
|------|-------|---------|
| `core/pathtracer.js` | 2 | Monte Carlo path tracer |
| `core/bvh.js` | 3 | Spatial acceleration |
| `core/temporal.js` | 3 | Frame reuse cache |
| `core/tile-renderer.js` | 3 | Tile-based parallel rendering |
| `core/cache.js` | 3 | Deterministic render cache |
| `core/renderer-interface.js` | 5 | Abstract renderer interface |
| `core/renderers/raymarch-renderer.js` | 5 | Wrapped ray marcher |
| `core/renderers/pathtracer-renderer.js` | 5 | Wrapped path tracer |
| `export/blender-export.js` | 4 | Scene JSON exporter |
| `export/blender_import.py` | 4 | Blender Python importer |

### Lines Changed (Estimated)
| Phase | New Lines | Modified Lines | Total |
|-------|-----------|----------------|-------|
| 1 | ~50 | ~120 | ~170 |
| 2 | ~400 | ~30 | ~430 |
| 3 | ~350 | ~50 | ~400 |
| 4 | ~300 | ~20 | ~320 |
| 5 | ~250 | ~40 | ~290 |
| **Total** | **~1,350** | **~260** | **~1,610** |

### Dependencies Between Phases
```
Phase 1 (Fix Renderer)
  ├── 1A (PBR) depends on 1B (getMaterial PBR)
  ├── 1C (PostProcess) independent
  ├── 1D (AA) independent
  ├── 1E (Water fix) independent
  ├── 1F (Animate fix) independent
  └── 1G (Lights) depends on 1A
Phase 2 (Path Tracer) depends on Phase 1 (PBR materials)
Phase 3 (Efficiency) depends on Phase 2 (path tracer structure)
Phase 4 (Blender) depends on Phase 1 (PBR materials)
Phase 5 (Multi-Renderer) depends on Phases 1-2 (both renderers)
```
