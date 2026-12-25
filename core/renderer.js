import { V } from './math.js';
import { computeLighting, computeShadow } from './lighting.js';
const _MARCH = [0, 0, 0];
const _NSQ = [0, 0, 0];
const _AOS = [0, 0, 0];
const _NORM = [0, 0, 0];
const _VDIR = [0, 0, 0];
let _GPURenderBridge = null;
let _gpuRenderBridgeLoading = false;
let _gpuRenderBridgeLoaded = false;
async function _initGPURender() {
  if (_gpuRenderBridgeLoaded || _gpuRenderBridgeLoading) return;
  _gpuRenderBridgeLoading = true;
  try {
    _GPURenderBridge = await import('./gpu-render-bridge.js');
    _gpuRenderBridgeLoaded = true;
  } catch (e) {
    /* GPU render bridge unavailable */
  }
}
_initGPURender();

export function detectRenderer() {
  if (typeof navigator !== 'undefined' && navigator.gpu) {
    return 'webgpu';
  }
  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    if (canvas.getContext('webgl2')) return 'webgl2';
    if (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) return 'webgl1';
  }
  return 'webgl1';
}

export class WebGPURenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.device = null;
    this.context = null;
    this.format = options.format || 'bgra8unorm';
    this.depthFormat = options.depthFormat || 'depth24plus';
    this._adapter = null;
    this._commandEncoder = null;
    this._pipelineCache = new Map();
    this._bufferPool = [];
    this._texturePool = [];
    this._stats = { drawCalls: 0, triangles: 0, fps: 0, framesThisSecond: 0, lastFpsTime: 0 };
  }

  async init() {
    this._adapter = await navigator.gpu.requestAdapter();
    if (!this._adapter) throw new Error('WebGPU: no adapter found');
    this.device = await this._adapter.requestDevice();
    this.context = this.canvas.getContext('webgpu');
    this.context.configure({
      device: this.device,
      format: this.format,
      alphaMode: 'premultiplied',
    });
    return this;
  }

  initPipeline(descriptor) {
    const key = JSON.stringify({
      vertex: descriptor.vertex?.module?.label || '',
      fragment: descriptor.fragment?.module?.label || '',
      format: descriptor.format || this.format,
    });
    if (this._pipelineCache.has(key)) return this._pipelineCache.get(key);
    const pipeline = this.device.createRenderPipeline(descriptor);
    this._pipelineCache.set(key, pipeline);
    return pipeline;
  }

  createBuffer(data, usage = GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST) {
    const buffer = this.device.createBuffer({
      size: Math.max(64, data.byteLength || 64),
      usage,
      mappedAtCreation: true,
    });
    if (data && data.length > 0) {
      const Ctor = data.constructor;
      new Ctor(buffer.getMappedRange()).set(data);
    }
    buffer.unmap();
    return buffer;
  }

  createTexture(width, height, format = this.format) {
    return this.device.createTexture({
      size: [width, height],
      format,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    });
  }

  render(scene, camera) {
    this._stats.drawCalls = 0;
    this._stats.triangles = 0;
    this._commandEncoder = this.device.createCommandEncoder();
    const textureView = this.context.getCurrentTexture().createView();
    const renderPass = this._commandEncoder.beginRenderPass({
      colorAttachments: [{
        view: textureView,
        clearValue: { r: 0, g: 0, b: 0, a: 1 },
        loadOp: 'clear',
        storeOp: 'store',
      }],
    });
    if (scene && scene.draw) {
      scene.draw(renderPass, camera);
      this._stats.drawCalls++;
    }
    renderPass.end();
    if (this._postprocessEffects && this._postprocessEffects.length > 0 && _gpuRenderBridgeLoaded && _GPURenderBridge) {
      try {
        const w = this.canvas.width, h = this.canvas.height;
        if (w >= 512 && h >= 512) {
          for (const effect of this._postprocessEffects) {
            _GPURenderBridge.applyPostprocessGPU(null, [{ type: effect }], { width: w, height: h });
          }
        }
      } catch (e) {
        /* GPU postprocess unavailable */
      }
    }
  }

  setPostprocess(effects) {
    this._postprocessEffects = effects || [];
  }

  present() {
    if (this._commandEncoder) {
      this.device.queue.submit([this._commandEncoder.finish()]);
      this._commandEncoder = null;
    }
    this._stats.framesThisSecond++;
    const now = performance.now();
    if (now - this._stats.lastFpsTime >= 1000) {
      this._stats.fps = this._stats.framesThisSecond;
      this._stats.framesThisSecond = 0;
      this._stats.lastFpsTime = now;
    }
  }

  getInfo() {
    return { renderer: 'webgpu', fps: this._stats.fps, drawCalls: this._stats.drawCalls, triangles: this._stats.triangles };
  }

  destroy() {
    if (this.device) {
      this._pipelineCache.clear();
      this.device.destroy();
      this.device = null;
    }
  }
}

export class RayMarchRenderer {
  constructor(width = 640, height = 360) {
    this.width = width;
    this.height = height;
    this.maxSteps = 100;
    this.maxDist = 120;
    this.surfaceDist = 0.004;
    this.sunDir = V.nrm([0.6, 0.8, 0.3]);
    this.sunColor = [1.0, 0.95, 0.85];
    this.skyColor = [0.15, 0.25, 0.45];
    this.fogColor = [0.6, 0.65, 0.7];
    this.fogDensity = 0.006;
    this.shadowSoftness = 3;
    this.aoSteps = 5;
    this.aoRadius = 2.0;
    this.aoFalloff = 1.5;
    this.sunIntensity = 2.5;
    this.ambientIntensity = 1.0;
    this.onProgress = null; // (doneRows, totalRows, pixelsFloat32) called while marching
    this.onTile = null; // (doneTiles, totalTiles, pixelsFloat32) called per tile in renderTiled()
  }

  setSize(w, h) { this.width = w; this.height = h; }

  render(sceneSDF, sceneMat, camPos, lookAt, fov = 50, lights = [], sceneNormal) {
    const W = this.width, H = this.height;
    const f = fov * Math.PI / 180, asp = W / H, tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const pixels = new Float32Array(W * H * 4);
    const depth = new Float32Array(W * H);
    const normals = new Float32Array(W * H * 3);

    const sunDir = this.sunDir;
    const fogColor = this.fogColor;
    const sunColor = this.sunColor;
    const skyColor = this.skyColor;
    const fogDensity = this.fogDensity;

    const progChunk = this.onProgress ? Math.max(1, Math.floor(H / 6)) : 0;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const px = (2 * (x + 0.5) / W - 1) * asp * tf;
        const py = (1 - 2 * (y + 0.5) / H) * tf;
        const dir = V.nrm(V.add(V.add(V.sc(right, px), V.sc(up, py)), fwd));

        let t = 0.1, hit = false, pt = null;
        for (let i = 0; i < this.maxSteps; i++) {
          pt = V.add(camPos, V.sc(dir, t));
          const d = sceneSDF(pt);
          if (d < this.surfaceDist) { hit = true; break; }
          if (t > this.maxDist) break;
          t += Math.max(d, 0.01) * 0.85;
        }

        const idx = y * W + x;
        const pi = idx * 4;
        depth[idx] = hit ? t : this.maxDist;

        if (hit) {
          const n = sceneNormal ? sceneNormal(pt) : this._normal(pt, sceneSDF);
          normals[pi] = n[0]; normals[pi + 1] = n[1]; normals[pi + 2] = n[2];
          // Phase 1A: sceneMat returns PBR {albedo, roughness, metallic, ...};
          // accept legacy flat [r,g,b] arrays for backward compat.
          const rawMat = sceneMat(pt);
          const mat = Array.isArray(rawMat) ? { albedo: rawMat } : rawMat;
          const albedo = mat.albedo || mat.color || [0.5, 0.5, 0.5];
          const roughness = mat.roughness ?? 0.5;
          const metallic = mat.metallic ?? 0;
          const subsurface = mat.subsurface ?? mat.sssStrength ?? 0;
          const emission = mat.emission || [0, 0, 0];
          const foliage = mat.foliage ?? false;

          const viewDir = V.sc(dir, -1);
          const material = { albedo, roughness, metallic, subsurface, emission, foliage };
          let color = computeLighting(pt, n, viewDir, material, lights, sunDir, skyColor, this.sunIntensity, this.ambientIntensity);

          const shadow = computeShadow(pt, sunDir, sceneSDF);
          color = V.sc(color, 0.7 + 0.3 * shadow);

          const ao = this._ambientOcclusion(pt, n, sceneSDF);
          color = V.sc(color, Math.max(ao, 0.5));

          color = V.add(color, emission);

          const fog = Math.min(1, 1 - Math.exp(-t * fogDensity));
          color = V.lerp(color, fogColor, fog);

          pixels[pi] = Math.min(color[0], 2.0);
          pixels[pi + 1] = Math.min(color[1], 2.0);
          pixels[pi + 2] = Math.min(color[2], 2.0);
          pixels[pi + 3] = 1.0;
        } else {
          const skyGrad = Math.max(0, dir[1]);
          const zenith = [0.12, 0.18, 0.38];
          const horizon = [0.55, 0.65, 0.8];
          const sky = V.lerp(horizon, zenith, skyGrad);
          const sunDisk = Math.max(0, V.dot(dir, sunDir));
          const sunGlow = Math.pow(sunDisk, 256) * 2.0;
          const sunHalo = Math.pow(sunDisk, 8) * 0.15;
          const skyC = V.add(sky, V.sc(sunColor, sunGlow + sunHalo));

          pixels[pi] = skyC[0];
          pixels[pi + 1] = skyC[1];
          pixels[pi + 2] = skyC[2];
          pixels[pi + 3] = 0.0;
        }
      }
      if (progChunk && (y + 1) % progChunk === 0 && this.onProgress) {
        this.onProgress(y + 1, H, pixels);
      }
    }
    return { pixels, depth, normals };
  }

  // Blender-style tile renderer: marches the image in shuffled boxes so a live
  // preview shows blocks popping in. Per-pixel math is identical to render(),
  // so the final image is bit-identical — only the iteration ORDER changes.
  // onTile(doneTiles, totalTiles, pixelsFloat32) fires after every tile.
  renderTiled(sceneSDF, sceneMat, camPos, lookAt, fov = 50, lights = [], sceneNormal, tileSize = 32, tileSeed = 7) {
    const W = this.width, H = this.height;
    const f = fov * Math.PI / 180, asp = W / H, tf = Math.tan(f / 2);
    const fwd = V.nrm(V.sub(lookAt, camPos));
    const right = V.nrm(V.cross(fwd, [0, 1, 0]));
    const up = V.cross(right, fwd);
    const pixels = new Float32Array(W * H * 4);
    const depth = new Float32Array(W * H);
    const normals = new Float32Array(W * H * 3);

    const sunDir = this.sunDir;
    const fogColor = this.fogColor;
    const sunColor = this.sunColor;
    const skyColor = this.skyColor;
    const fogDensity = this.fogDensity;

    const tw = Math.max(1, Math.ceil(W / tileSize));
    const th = Math.max(1, Math.ceil(H / tileSize));
    const tiles = [];
    for (let ty = 0; ty < th; ty++) {
      for (let tx = 0; tx < tw; tx++) tiles.push([tx, ty]);
    }
    // Deterministic shuffle (mulberry-ish LCG) so box order is stable per seed.
    let s = (tileSeed >>> 0) || 7;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    for (let i = tiles.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const tmp = tiles[i]; tiles[i] = tiles[j]; tiles[j] = tmp;
    }

    const tilePixel = (x, y) => {
      const px = (2 * (x + 0.5) / W - 1) * asp * tf;
      const py = (1 - 2 * (y + 0.5) / H) * tf;
      const dir = V.nrm(V.add(V.add(V.sc(right, px), V.sc(up, py)), fwd));
      let t = 0.1, hit = false, pt = null;
      for (let i = 0; i < this.maxSteps; i++) {
        pt = V.add(camPos, V.sc(dir, t));
        const d = sceneSDF(pt);
        if (d < this.surfaceDist) { hit = true; break; }
        if (t > this.maxDist) break;
        t += Math.max(d, 0.01) * 0.85;
      }
      const idx = y * W + x;
      const pi = idx * 4;
      depth[idx] = hit ? t : this.maxDist;
      if (hit) {
        const n = sceneNormal ? sceneNormal(pt) : this._normal(pt, sceneSDF);
        normals[pi] = n[0]; normals[pi + 1] = n[1]; normals[pi + 2] = n[2];
        const rawMat = sceneMat(pt);
        const mat = Array.isArray(rawMat) ? { albedo: rawMat } : rawMat;
        const albedo = mat.albedo || mat.color || [0.5, 0.5, 0.5];
        const roughness = mat.roughness ?? 0.5;
        const metallic = mat.metallic ?? 0;
        const subsurface = mat.subsurface ?? mat.sssStrength ?? 0;
        const emission = mat.emission || [0, 0, 0];
        const foliage = mat.foliage ?? false;
        const viewDir = V.sc(dir, -1);
        const material = { albedo, roughness, metallic, subsurface, emission, foliage };
        let color = computeLighting(pt, n, viewDir, material, lights, sunDir, skyColor, this.sunIntensity, this.ambientIntensity);
        const shadow = computeShadow(pt, sunDir, sceneSDF);
        color = V.sc(color, 0.7 + 0.3 * shadow);
        const ao = this._ambientOcclusion(pt, n, sceneSDF);
        color = V.sc(color, Math.max(ao, 0.5));
        color = V.add(color, emission);
        const fog = Math.min(1, 1 - Math.exp(-t * fogDensity));
        color = V.lerp(color, fogColor, fog);
        pixels[pi] = Math.min(color[0], 2.0);
        pixels[pi + 1] = Math.min(color[1], 2.0);
        pixels[pi + 2] = Math.min(color[2], 2.0);
        pixels[pi + 3] = 1.0;
      } else {
        const skyGrad = Math.max(0, dir[1]);
        const zenith = [0.12, 0.18, 0.38];
        const horizon = [0.55, 0.65, 0.8];
        const sky = V.lerp(horizon, zenith, skyGrad);
        const sunDisk = Math.max(0, V.dot(dir, sunDir));
        const sunGlow = Math.pow(sunDisk, 256) * 2.0;
        const sunHalo = Math.pow(sunDisk, 8) * 0.15;
        const skyC = V.add(sky, V.sc(sunColor, sunGlow + sunHalo));
        pixels[pi] = skyC[0];
        pixels[pi + 1] = skyC[1];
        pixels[pi + 2] = skyC[2];
        pixels[pi + 3] = 0.0;
      }
    };

    for (let ti = 0; ti < tiles.length; ti++) {
      const [tx, ty] = tiles[ti];
      const x0 = tx * tileSize, y0 = ty * tileSize;
      const x1 = Math.min(W, x0 + tileSize), y1 = Math.min(H, y0 + tileSize);
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) tilePixel(x, y);
      }
      if (this.onTile) this.onTile(ti + 1, tiles.length, pixels);
    }
    return { pixels, depth, normals };
  }

  _normal(p, sceneSDF) {
    const e = 0.01;
    const dx = sceneSDF([p[0] + e, p[1], p[2]]) - sceneSDF([p[0] - e, p[1], p[2]]);
    const dy = sceneSDF([p[0], p[1] + e, p[2]]) - sceneSDF([p[0], p[1] - e, p[2]]);
    const dz = sceneSDF([p[0], p[1], p[2] + e]) - sceneSDF([p[0], p[1], p[2] - e]);
    return V.nrm([dx, dy, dz]);
  }

  _ambientOcclusion(p, n, sceneSDF) {
    let occ = 0;
    let scale = 1;
    for (let i = 1; i <= this.aoSteps; i++) {
      const dist = (i / this.aoSteps) * this.aoRadius;
      const sample = V.add(p, V.sc(n, dist));
      const d = sceneSDF(sample);
      if (d < 0.001) { occ += (dist - d) * scale; }
      scale *= this.aoFalloff;
    }
    return Math.max(0, 1 - occ * 0.8);
  }

  toImageData(pixels) {
    const W = this.width, H = this.height;
    const out = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const pi = i * 4;
      out[pi] = Math.min(255, Math.max(0, pixels[pi] * 255))|0;
      out[pi + 1] = Math.min(255, Math.max(0, pixels[pi + 1] * 255))|0;
      out[pi + 2] = Math.min(255, Math.max(0, pixels[pi + 2] * 255))|0;
      out[pi + 3] = 255;
    }
    if (typeof ImageData !== 'undefined') {
      return new ImageData(new Uint8ClampedArray(out), W, H);
    }
    return out;
  }

  toBuffer(pixels) {
    const W = this.width, H = this.height;
    const out = new Uint8Array(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const pi = i * 4;
      out[pi] = Math.min(255, Math.max(0, pixels[pi] * 255))|0;
      out[pi + 1] = Math.min(255, Math.max(0, pixels[pi + 1] * 255))|0;
      out[pi + 2] = Math.min(255, Math.max(0, pixels[pi + 2] * 255))|0;
      out[pi + 3] = 255;
    }
    return Buffer.from(out);
  }
}

export function drawMeshInstanced(renderer, geometry, material, transforms) {
  if (!geometry || !transforms || transforms.length === 0) return;
  const count = transforms.length;
  const flatData = new Float32Array(count * 16);
  for (let i = 0; i < count; i++) {
    const m = transforms[i];
    flatData.set(m.length === 16 ? m : [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1], i * 16);
  }
  if (renderer._backend === 'webgpu' && renderer._device) {
    const buffer = renderer._device.createBuffer({
      size: flatData.byteLength,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    renderer._device.queue.writeBuffer(buffer, 0, flatData);
    renderer._stats.drawCalls++;
    renderer._stats.triangles += count * (geometry.indexCount || geometry.vertexCount || 3) / 3;
    return { buffer, count, geometry, material };
  }
  renderer._stats.drawCalls++;
  renderer._stats.triangles += count * (geometry.indexCount || geometry.vertexCount || 3) / 3;
  return { data: flatData, count, geometry, material };
}

export function frustumCull(meshes, camera) {
  if (!meshes || meshes.length === 0) return [];
  const planes = extractFrustumPlanes(camera);
  const visible = [];
  for (let i = 0; i < meshes.length; i++) {
    const mesh = meshes[i];
    const center = mesh.boundingCenter || mesh.position || [0, 0, 0];
    const radius = mesh.boundingRadius ?? mesh.scale ?? 1.0;
    if (isInFrustum(planes, center, radius)) {
      visible.push(mesh);
    }
  }
  return visible;
}

export function selectLOD(distances, camera, mesh) {
  if (!mesh || !mesh.lodLevels || mesh.lodLevels.length === 0) return 0;
  const lodLevels = mesh.lodLevels;
  let bestLOD = 0;
  const d = distances !== undefined ? distances : (mesh.position && camera.position ? V.len(V.sub(mesh.position, camera.position)) : 0);
  for (let i = lodLevels.length - 1; i >= 0; i--) {
    if (d >= lodLevels[i].distance) {
      bestLOD = lodLevels[i].level !== undefined ? lodLevels[i].level : i;
      break;
    }
  }
  return Math.min(bestLOD, lodLevels.length - 1);
}

function extractFrustumPlanes(camera) {
  const vp = camera.viewProjectionMatrix || camera.vp;
  if (!vp) return [];
  const planes = [];
  const m = vp;
  planes.push({ n: [m[3] + m[0], m[7] + m[4], m[11] + m[8]], d: m[15] + m[12] });
  planes.push({ n: [m[3] - m[0], m[7] - m[4], m[11] - m[8]], d: m[15] - m[12] });
  planes.push({ n: [m[3] + m[1], m[7] + m[5], m[11] + m[9]], d: m[15] + m[13] });
  planes.push({ n: [m[3] - m[1], m[7] - m[5], m[11] - m[9]], d: m[15] - m[13] });
  planes.push({ n: [m[3] + m[2], m[7] + m[6], m[11] + m[10]], d: m[15] + m[14] });
  planes.push({ n: [m[3] - m[2], m[7] - m[6], m[11] - m[10]], d: m[15] - m[14] });
  for (const plane of planes) {
    const len = V.len(plane.n);
    plane.n = V.sc(plane.n, 1 / len);
    plane.d /= len;
  }
  return planes;
}

function isInFrustum(planes, center, radius) {
  for (let i = 0; i < planes.length; i++) {
    const p = planes[i];
    const dist = V.dot(p.n, center) + p.d;
    if (dist < -radius) return false;
  }
  return true;
}

export class HybridRenderer {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this._backend = null;
    this._webgpu = null;
    this._webgl = null;
    this._fallback = null;
    this._options = options;
    this._stats = { drawCalls: 0, triangles: 0, fps: 0, framesThisSecond: 0, lastFpsTime: 0 };
  }

  async init() {
    const detected = detectRenderer();
    if (detected === 'webgpu') {
      try {
        this._webgpu = new WebGPURenderer(this.canvas, this._options);
        await this._webgpu.init();
        this._backend = 'webgpu';
        this._fallback = this._webgpu;
        return this;
      } catch (e) {
        console.warn('WebGPU init failed, falling back:', e);
      }
    }
    this._webgl = new RayMarchRenderer(this.canvas.width, this.canvas.height);
    this._backend = 'webgl1';
    this._fallback = this._webgl;
    return this;
  }

  render(scene, camera) {
    if (this._backend === 'webgpu' && this._webgpu) {
      this._webgpu.render(scene, camera);
      return;
    }
    if (this._webgl && scene && scene.sdf) {
      const result = this._webgl.render(
        scene.sdf, scene.mat || (() => ({ albedo: [0.5, 0.5, 0.5] })),
        camera.position, camera.lookAt, camera.fov,
        scene.lights || [], scene.normal
      );
      if (this.canvas.getContext) {
        const ctx = this.canvas.getContext('2d');
        if (ctx) {
          const imgData = this._webgl.toImageData(result.pixels);
          ctx.putImageData(imgData, 0, 0);
        }
      }
    }
    this._stats.drawCalls++;
    this._stats.triangles += 2;
  }

  renderFrame(scene, camera, postProcessing) {
    this.render(scene, camera);
    if (postProcessing && typeof postProcessing === 'function') {
      postProcessing(this.canvas, this._backend);
    }
  }

  present() {
    if (this._backend === 'webgpu' && this._webgpu) {
      this._webgpu.present();
    }
    this._stats.framesThisSecond++;
    const now = performance.now();
    if (now - this._stats.lastFpsTime >= 1000) {
      this._stats.fps = this._stats.framesThisSecond;
      this._stats.framesThisSecond = 0;
      this._stats.lastFpsTime = now;
    }
  }

  getInfo() {
    return {
      renderer: this._backend,
      fps: this._stats.fps,
      drawCalls: this._stats.drawCalls,
      triangles: this._stats.triangles,
    };
  }

  drawMeshInstanced(geometry, material, transforms) {
    return drawMeshInstanced(this, geometry, material, transforms);
  }

  frustumCull(meshes, camera) {
    return frustumCull(meshes, camera);
  }

  selectLOD(distances, camera, mesh) {
    return selectLOD(distances, camera, mesh);
  }

  setSize(w, h) {
    this.canvas.width = w;
    this.canvas.height = h;
    if (this._webgl) this._webgl.setSize(w, h);
  }

  destroy() {
    if (this._webgpu) this._webgpu.destroy();
    this._webgpu = null;
    this._webgl = null;
    this._fallback = null;
    this._backend = null;
  }
}

export default HybridRenderer;
