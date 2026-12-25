import { Scene, SceneNode, Material } from './core/scene.js';
import { Vec3 } from './core/math.js';
import './core/math-bridge.js';
import { TerrainGenerator } from './assets/terrain.js';
import { SkyDome } from './assets/sky.js';
import { WaterSurface } from './assets/water.js';
import { TreeGenerator } from './assets/trees.js';
import { MaterialLibrary } from './assets/materials.js';
import { PhysicsWorld, RigidBody, Collider } from './physics/rigid.js';
import { VENGIANCE_Cloth } from './physics/cloth.js';
import { Timeline, AnimationClip, Track, Keyframe } from './core/timeline.js';
import { AudioEngine } from './audio/engine.js';
import { ImageExporter, FrameBuffer } from './output/image.js';
import { FMSynth, KarplusStrong, GranularSynth } from './audio/synth.js';

const version = '1.0.0';

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0 || 1));
  return t * t * (3 - 2 * t);
}

function hash2(x, y, seed) {
  let n = (x | 0) * 374761393 + (y | 0) * 668265263 + (seed | 0) * 1442695041;
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function blendPixel(fb, x, y, r, g, b, a = 255) {
  if (x < 0 || x >= fb.width || y < 0 || y >= fb.height) return;
  const i = (y * fb.width + x) * 4;
  const srcA = a / 255;
  const dstA = fb.data[i + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) {
    fb.data[i] = 0;
    fb.data[i + 1] = 0;
    fb.data[i + 2] = 0;
    fb.data[i + 3] = 0;
    return;
  }
  fb.data[i] = Math.round((r * srcA + fb.data[i] * dstA * (1 - srcA)) / outA);
  fb.data[i + 1] = Math.round((g * srcA + fb.data[i + 1] * dstA * (1 - srcA)) / outA);
  fb.data[i + 2] = Math.round((b * srcA + fb.data[i + 2] * dstA * (1 - srcA)) / outA);
  fb.data[i + 3] = Math.round(outA * 255);
}

function fillCircle(fb, cx, cy, radius, color, alpha = 255) {
  const x0 = Math.max(0, Math.floor(cx - radius));
  const y0 = Math.max(0, Math.floor(cy - radius));
  const x1 = Math.min(fb.width - 1, Math.ceil(cx + radius));
  const y1 = Math.min(fb.height - 1, Math.ceil(cy + radius));
  const rr = radius * radius;
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      const dy = y + 0.5 - cy;
      if (dx * dx + dy * dy <= rr) {
        blendPixel(fb, x, y, color[0], color[1], color[2], alpha);
      }
    }
  }
}

function drawLine(fb, x0, y0, x1, y1, color, alpha = 255) {
  let dx = Math.abs(x1 - x0);
  let dy = -Math.abs(y1 - y0);
  let sx = x0 < x1 ? 1 : -1;
  let sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    blendPixel(fb, x0 | 0, y0 | 0, color[0], color[1], color[2], alpha);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}

function sampleHeight(heightmap, width, height, x, z) {
  const fx = clamp01(x) * (width - 1);
  const fz = clamp01(z) * (height - 1);
  const x0 = Math.floor(fx);
  const z0 = Math.floor(fz);
  const x1 = Math.min(width - 1, x0 + 1);
  const z1 = Math.min(height - 1, z0 + 1);
  const tx = fx - x0;
  const tz = fz - z0;
  const i00 = z0 * width + x0;
  const i10 = z0 * width + x1;
  const i01 = z1 * width + x0;
  const i11 = z1 * width + x1;
  const h0 = lerp(heightmap[i00], heightmap[i10], tx);
  const h1 = lerp(heightmap[i01], heightmap[i11], tx);
  return lerp(h0, h1, tz);
}

class VengianceEngine {
  constructor(options = {}) {
    this.scene = null;
    this.physics = null;
    this.timeline = null;
    this.audio = null;
    this.materials = null;
    this.terrain = null;
    this.sky = null;
    this.water = null;
    this.environment = null;
    this.cloth = null;
    this.clothNode = null;
    this.clothMeta = null;
    this._initialized = false;
    this._options = { ...options };
  }

  createProceduralHDR(seed = 42) {
    const W = 256;
    const H = 128;
    const texels = new Float32Array(W * H * 4);

    const sunAngle = ((seed * 0.618033988749895) % 1) * Math.PI;
    const sunElevation = 0.15 + 0.45 * Math.abs(Math.sin(sunAngle * 1.37));
    const sunDir = [
      Math.cos(sunAngle) * Math.cos(sunElevation),
      Math.sin(sunElevation),
      Math.sin(sunAngle) * Math.cos(sunElevation)
    ];

    const sunColor = [3.2 + 1.5 * Math.sin(sunAngle), 2.0 + 0.8 * Math.sin(sunAngle), 0.8 + 0.3 * Math.cos(sunAngle)];
    const skyZenith = [0.15, 0.35, 0.75];
    const skyHorizon = [0.55, 0.65, 0.85];
    const groundColor = [0.18, 0.15, 0.12];
    const ambientIntensity = 0.25;

    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const u = x / W;
        const v = y / H;
        const phi = u * Math.PI * 2;
        const theta = v * Math.PI;
        const dirX = Math.sin(theta) * Math.cos(phi);
        const dirY = Math.cos(theta);
        const dirZ = Math.sin(theta) * Math.sin(phi);

        let r, g, b;

        if (dirY > 0) {
          const t = Math.pow(1.0 - dirY, 2.5);
          r = skyZenith[0] + (skyHorizon[0] - skyZenith[0]) * t;
          g = skyZenith[1] + (skyHorizon[1] - skyZenith[1]) * t;
          b = skyZenith[2] + (skyHorizon[2] - skyZenith[2]) * t;

          const sunDot = dirX * sunDir[0] + dirY * sunDir[1] + dirZ * sunDir[2];
          const sunGlow = Math.pow(Math.max(0, sunDot), 256.0);
          const sunHalo = Math.pow(Math.max(0, sunDot), 32.0) * 0.35;
          const sunDisk = Math.pow(Math.max(0, sunDot), 8.0) * 0.08;
          r += sunColor[0] * (sunGlow * 6.0 + sunHalo + sunDisk);
          g += sunColor[1] * (sunGlow * 6.0 + sunHalo + sunDisk);
          b += sunColor[2] * (sunGlow * 6.0 + sunHalo + sunDisk);

          const warmTint = Math.pow(Math.max(0, 1.0 - dirY), 6.0) * 0.15;
          r += warmTint;
          g += warmTint * 0.6;
        } else {
          const t = Math.pow(1.0 + dirY, 1.5);
          r = groundColor[0] * t;
          g = groundColor[1] * t;
          b = groundColor[2] * t;

          const bounce = Math.pow(Math.max(0, -sunDir[1]), 0.5) * 0.06;
          const wrap = 0.5 + 0.5 * (dirX * sunDir[0] + dirZ * sunDir[2]);
          r += bounce * wrap * sunColor[0];
          g += bounce * wrap * sunColor[1];
          b += bounce * wrap * sunColor[2];
        }

        const idx = (y * W + x) * 4;
        texels[idx]     = Math.max(0, r);
        texels[idx + 1] = Math.max(0, g);
        texels[idx + 2] = Math.max(0, b);
        texels[idx + 3] = 1.0;
      }
    }

    this.environment = {
      texels,
      width: W,
      height: H,
      sunDirection: new Vec3(sunDir[0], sunDir[1], sunDir[2]),
      skyColor: new Vec3(skyZenith[0], skyZenith[1], skyZenith[2]),
      groundColor: new Vec3(groundColor[0], groundColor[1], groundColor[2]),
      sunColor: new Vec3(sunColor[0], sunColor[1], sunColor[2]),
      ambientIntensity
    };
    return this.environment;
  }

  _sampleEnvironment(direction) {
    if (!this.environment) return { r: 0.3, g: 0.35, b: 0.45 };
    const { texels, width: W, height: H } = this.environment;
    const nx = direction.x;
    const ny = direction.y;
    const nz = direction.z;

    const u = (Math.atan2(nz, nx) / (Math.PI * 2) + 0.5);
    const v = Math.acos(Math.max(-1, Math.min(1, ny))) / Math.PI;
    const px = Math.min(W - 1, Math.max(0, Math.floor(u * W)));
    const py = Math.min(H - 1, Math.max(0, Math.floor(v * H)));
    const idx = (py * W + px) * 4;
    return { r: texels[idx], g: texels[idx + 1], b: texels[idx + 2] };
  }

  applyEnvironmentMap(scene) {
    if (!this.environment) this.createProceduralHDR();
    if (!scene && this.scene) scene = this.scene;
    if (!scene) return;

    const NUM_SAMPLES = 8;
    const envLights = [];

    for (let i = 0; i < NUM_SAMPLES; i++) {
      const phi = (i / NUM_SAMPLES) * Math.PI * 2;
      for (let j = 0; j < 3; j++) {
        const theta = (j / 3) * Math.PI * 0.5 + 0.1;
        const dir = new Vec3(
          Math.sin(theta) * Math.cos(phi),
          Math.cos(theta),
          Math.sin(theta) * Math.sin(phi)
        );
        const color = this._sampleEnvironment(dir);
        const lum = 0.2126 * color.r + 0.7152 * color.g + 0.0722 * color.b;
        const intensity = Math.min(lum * 1.5, 3.0);
        if (intensity < 0.02) continue;

        const lightNode = new SceneNode(`env_light_${envLights.length}`);
        lightNode.type = 'directional-light';
        lightNode.direction = dir;
        lightNode.color = new Vec3(color.r, color.g, color.b);
        lightNode.intensity = intensity;
        lightNode.angularRadius = 0.05 + (1.0 - j / 3) * 0.15;
        scene.add(lightNode);
        envLights.push(lightNode);
      }
    }

    const sunDir = this.environment.sunDirection;
    const sunSample = this._sampleEnvironment(sunDir);
    const sunLum = 0.2126 * sunSample.r + 0.7152 * sunSample.g + 0.0722 * sunSample.b;
    if (sunLum > 0.5) {
      const sunLight = new SceneNode('env_sun');
      sunLight.type = 'directional-light';
      sunLight.direction = new Vec3(sunDir.x, sunDir.y, sunDir.z);
      sunLight.color = new Vec3(
        Math.min(sunSample.r * 2, 4),
        Math.min(sunSample.g * 2, 4),
        Math.min(sunSample.b * 2, 4)
      );
      sunLight.intensity = Math.min(sunLum * 3, 6.0);
      sunLight.angularRadius = 0.02;
      scene.add(sunLight);
    }

    return envLights;
  }

  createIBLLighting() {
    if (!this.environment) this.createProceduralHDR();

    const env = this.environment;
    const sunDir = env.sunDirection;
    const sunLum = 0.2126 * env.sunColor.x + 0.7152 * env.sunColor.y + 0.0722 * env.sunColor.z;
    const skyLum = 0.2126 * env.skyColor.x + 0.7152 * env.skyColor.y + 0.0722 * env.skyColor.z;
    const groundLum = 0.2126 * env.groundColor.x + 0.7152 * env.groundColor.y + 0.0722 * env.groundColor.z;

    const lights = [];

    const keyDir = new Vec3(sunDir.x, Math.max(sunDir.y, 0.3), sunDir.z);
    const keyColor = new Vec3(
      env.sunColor.x * 1.2,
      env.sunColor.y * 1.1,
      env.sunColor.z * 0.9
    );
    const keyIntensity = Math.max(sunLum * 2.5, 1.2);
    const keyLight = new SceneNode('ibl_key');
    keyLight.type = 'directional-light';
    keyLight.direction = keyDir;
    keyLight.color = keyColor;
    keyLight.intensity = keyIntensity;
    keyLight.angularRadius = 0.02;
    lights.push(keyLight);

    const fillAngle = Math.atan2(sunDir.z, sunDir.x) + Math.PI * 0.75;
    const fillDir = new Vec3(
      Math.cos(fillAngle),
      0.4 + Math.sin(fillAngle) * 0.2,
      Math.sin(fillAngle)
    );
    const fillColor = new Vec3(
      env.skyColor.x * 0.8,
      env.skyColor.y * 0.9,
      env.skyColor.z * 1.1
    );
    const fillIntensity = Math.max(skyLum * 1.2, 0.6);
    const fillLight = new SceneNode('ibl_fill');
    fillLight.type = 'directional-light';
    fillLight.direction = fillDir;
    fillLight.color = fillColor;
    fillLight.intensity = fillIntensity;
    fillLight.angularRadius = 0.1;
    lights.push(fillLight);

    const rimAngle = Math.atan2(sunDir.z, sunDir.x) + Math.PI * 1.5;
    const rimDir = new Vec3(
      Math.cos(rimAngle),
      0.2,
      Math.sin(rimAngle)
    );
    const rimColor = new Vec3(
      env.sunColor.x * 0.6 + env.skyColor.x * 0.4,
      env.sunColor.y * 0.6 + env.skyColor.y * 0.4,
      env.sunColor.z * 0.6 + env.skyColor.z * 0.4
    );
    const rimIntensity = Math.max(sunLum * 0.8, 0.4);
    const rimLight = new SceneNode('ibl_rim');
    rimLight.type = 'directional-light';
    rimLight.direction = rimDir;
    rimLight.color = rimColor;
    rimLight.intensity = rimIntensity;
    rimLight.angularRadius = 0.08;
    lights.push(rimLight);

    const hemiUp = new Vec3(0, 1, 0);
    const hemiSkyColor = this._sampleEnvironment(hemiUp);
    const hemiDown = new Vec3(0, -1, 0);
    const hemiGroundColor = this._sampleEnvironment(hemiDown);
    const hemiLight = new SceneNode('ibl_hemisphere');
    hemiLight.type = 'hemisphere-light';
    hemiLight.direction = hemiUp;
    hemiLight.color = new Vec3(hemiSkyColor.r, hemiSkyColor.g, hemiSkyColor.b);
    hemiLight.groundColor = new Vec3(hemiGroundColor.r, hemiGroundColor.g, hemiGroundColor.b);
    hemiLight.intensity = env.ambientIntensity * 1.5;
    lights.push(hemiLight);

    const avgR = (env.skyColor.x * 0.6 + env.groundColor.x * 0.4);
    const avgG = (env.skyColor.y * 0.6 + env.groundColor.y * 0.4);
    const avgB = (env.skyColor.z * 0.6 + env.groundColor.z * 0.4);
    const ambientLight = new SceneNode('ibl_ambient');
    ambientLight.type = 'ambient-light';
    ambientLight.color = new Vec3(avgR, avgG, avgB);
    ambientLight.intensity = env.ambientIntensity;
    lights.push(ambientLight);

    return lights;
  }

  async initialize(options = {}) {
    const opts = { ...this._options, ...options };
    this.scene = new Scene();
    this.physics = new PhysicsWorld(new Vec3(0, -9.81, 0));
    this.timeline = new Timeline();
    this.materials = new MaterialLibrary();
    this.terrain = new TerrainGenerator(opts.terrain || {});
    this.sky = new SkyDome(opts.sky || {});
    this.water = new WaterSurface(opts.waterType || 'tessendorf', opts.water || {});
    if (opts.audio !== false) {
      this.audio = new AudioEngine(opts.sampleRate || 44100);
    }
    this.cloth = null;
    this.clothNode = null;
    this.clothMeta = null;
    this._initialized = true;
  }

  createDefaultScene(seed = 42) {
    if (!this._initialized) throw new Error('Engine not initialized. Call initialize() first.');
    const scene = this.scene;
    this.terrain.setSeed(seed);
    const h = this.terrain.generateHeightmap({ seed });
    this.terrain.setHeightCache(h);
    const terrainMesh = this.terrain.generateTerrainMesh({ heightmap: h });
    const terrainNode = new SceneNode('terrain');
    terrainNode.type = 'mesh';
    terrainNode.geometry = terrainMesh;
    const terrainMat = this.materials.get('ground') || new Material('ground');
    terrainMat.baseColor.set(0.3, 0.25, 0.15);
    terrainNode.material = terrainMat;
    scene.add(terrainNode);

    this.createProceduralHDR(seed);
    const iblLights = this.createIBLLighting();
    for (const light of iblLights) {
      scene.add(light);
    }
    this.applyEnvironmentMap(scene);

    return scene;
  }

  addTree(species, position, scale = 1, seed) {
    const tree = TreeGenerator.create(species, { seed: seed || Date.now() });
    const mesh = tree.buildMesh();
    const node = new SceneNode('tree', 'mesh');
    node.geometry = mesh;
    node.transform.position.copy(
      position instanceof Vec3 ? position : new Vec3(position.x, position.y, position.z)
    );
    node.transform.scale.set(scale, scale, scale);
    this.scene.add(node);
    return node;
  }

  addTerrain(width, depth, params = {}) {
    this.terrain.width = width || this.terrain.width;
    this.terrain.depth = depth || this.terrain.depth;
    const h = this.terrain.generateHeightmap(params);
    this.terrain.setHeightCache(h);
    const mesh = this.terrain.generateTerrainMesh({ heightmap: h, ...params });
    const node = new SceneNode('terrain', 'mesh');
    node.geometry = mesh;
    const mat = this.materials.get('terrain') || new Material('terrain');
    mat.baseColor.set(0.3, 0.25, 0.15);
    node.material = mat;
    this.scene.add(node);
    return node;
  }

  addWater(type, size = 200, params = {}) {
    const water = new WaterSurface(type || 'tessendorf', { patchSize: size, ...params });
    const mesh = water.getMesh();
    const node = new SceneNode('water', 'mesh');
    node.geometry = mesh;
    node.material = this.materials.get('water') || new Material('water');
    this.scene.add(node);
    this.water = water;
    return node;
  }

  setSky(params = {}) {
    if (params.turbidity !== undefined) this.sky.atmosphere.setTurbidity(params.turbidity);
    if (params.timeOfDay !== undefined) this.sky.setTime(params.timeOfDay);
    if (params.cloudCoverage !== undefined) this.sky.clouds.setCoverage(params.cloudCoverage);
    if (params.cloudDensity !== undefined) this.sky.clouds.setDensity(params.cloudDensity);
    if (params.sunDirection) {
      this.sky.setSunPositionFromDir(
        params.sunDirection instanceof Vec3 ? params.sunDirection : new Vec3(params.sunDirection.x, params.sunDirection.y, params.sunDirection.z)
      );
    }
  }

  addPhysicalBody(node, mass = 1, shape = 'box') {
    const collider = new Collider(shape, {
      halfExtents: new Vec3(0.5, 0.5, 0.5),
      radius: 0.5,
      height: 1
    });
    const body = new RigidBody(mass, collider, node.transform.position, node.transform.rotation);
    this.physics.addBody(body);
    return body;
  }

  // ── Cloth (PBD, E3) — additive overlay, never touches terrain/sky/water/tree ──
  addCloth(opts = {}) {
    if (!this._initialized) throw new Error('Engine not initialized. Call initialize() first.');
    const widthSegs = opts.widthSegs ?? 12;
    const heightSegs = opts.heightSegs ?? 8;
    const width = opts.width ?? 8;
    const height = opts.height ?? 5;
    const origin = opts.origin instanceof Vec3
      ? opts.origin.clone()
      : new Vec3(opts.origin?.x ?? -4, opts.origin?.y ?? 7, opts.origin?.z ?? 0);
    const gravity = opts.gravity instanceof Vec3
      ? opts.gravity.clone()
      : new Vec3(opts.gravity?.x ?? 0, opts.gravity?.y ?? -9.81, opts.gravity?.z ?? 0);
    const cloth = new VENGIANCE_Cloth({
      gravity,
      damping: opts.damping ?? 0.05,
      solverIterations: opts.solverIterations ?? 5,
      subSteps: opts.subSteps ?? 2,
      enableSelfCollision: opts.enableSelfCollision ?? false,
    });
    cloth.createFromGrid(widthSegs, heightSegs, width, height, origin, opts.rotation ?? 0);
    cloth.setUniformMass(opts.mass ?? 0.15);
    const windDir = opts.windDirection instanceof Vec3
      ? opts.windDirection.clone()
      : new Vec3(opts.windDirection?.x ?? 1, opts.windDirection?.y ?? 0.15, opts.windDirection?.z ?? 0.4);
    cloth.setWind(windDir, opts.windStrength ?? 2.5, opts.windVariation ?? 0.5);
    // Pin top edge (row 0) by default → banner/flag drape. 'none' skips pinning.
    const pinned = opts.pinned ?? 'top';
    const cols = widthSegs + 1;
    if (pinned === 'top') {
      for (let c = 0; c < cols; c++) cloth.pinVertex(c);
    } else if (Array.isArray(pinned)) {
      for (const i of pinned) cloth.pinVertex(i);
    }
    this.cloth = cloth;
    this.clothMeta = {
      widthSegs, heightSegs, width, height,
      origin: { x: origin.x, y: origin.y, z: origin.z },
      pinned, mass: opts.mass ?? 0.15,
      windStrength: opts.windStrength ?? 2.5,
      windDirection: { x: windDir.x, y: windDir.y, z: windDir.z },
    };
    // Keep scene graph consistent (software rasterizer draws overlay directly).
    try {
      const node = new SceneNode('cloth', 'cloth');
      node.geometry = cloth.getMesh();
      node.material = this.materials?.get('cloth') || new Material('cloth');
      node.material.baseColor.set(0.78, 0.17, 0.2);
      this.scene.add(node);
      this.clothNode = node;
    } catch { this.clothNode = null; }
    return cloth;
  }

  stepCloth(dt = 1 / 60, steps = 1) {
    if (!this.cloth) return 0;
    for (let i = 0; i < steps; i++) this.cloth.simulate(dt);
    try {
      if (this.clothNode) this.clothNode.geometry = this.cloth.getMesh();
    } catch {}
    return steps;
  }

  getClothState(sampleCount = 5) {
    if (!this.cloth) return null;
    const positions = this.cloth.particles.map(p => ({ x: p.position.x, y: p.position.y, z: p.position.z }));
    let minY = Infinity, maxY = -Infinity;
    for (const p of positions) { if (p.y < minY) minY = p.y; if (p.y > maxY) maxY = p.y; }
    return {
      particleCount: positions.length,
      structuralConstraints: this.cloth.structuralConstraints.length,
      shearConstraints: this.cloth.shearConstraints.length,
      bendConstraints: this.cloth.bendConstraints.length,
      pinnedCount: this.cloth.particles.filter(p => p.pinned).length,
      minY, maxY,
      droop: maxY - minY,
      sample: positions.slice(0, sampleCount),
      meta: this.clothMeta,
    };
  }

  clearCloth() {
    try { this.cloth?.dispose?.(); } catch {}
    this.cloth = null;
    this.clothNode = null;
    this.clothMeta = null;
  }

  animate(node, property, keyframes, loop = false) {
    const track = new Track(node, property);
    for (const kf of keyframes) {
      track.addKeyframe(new Keyframe(kf.time, kf.value, kf.easing || 'linear'));
    }
    const clip = new AnimationClip('anim_' + Date.now(), [track], loop);
    this.timeline.addClip(clip);
    this.timeline.play(clip.name);
    return clip;
  }

  playAudio(type, params = {}) {
    if (!this.audio) return;
    const ctx = this.audio.init();
    if (type === 'tone') {
      this.audio.playTone(params.frequency || 440, params.duration || 0.5, params.waveform || 'sine', params.volume || 0.3);
    } else if (type === 'fm') {
      const synth = new FMSynth(ctx.sampleRate, params.algorithm || 1);
      synth.noteOn(params.frequency || 440, params.velocity || 1);
      const samples = synth.generate(Math.floor((params.duration || 1) * ctx.sampleRate));
      const source = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
    } else if (type === 'karplus') {
      const ks = new KarplusStrong(params.frequency || 220, params.duration || 1, {
        decay: params.decay || 0.996,
        stringType: params.stringType || 'pluck'
      });
      const samples = ks.generate();
      const source = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
    } else if (type === 'granular') {
      const gs = new GranularSynth({ sampleRate: ctx.sampleRate, ...params });
      gs.start();
      const samples = gs.generate(Math.floor((params.duration || 2) * ctx.sampleRate));
      const source = ctx.createBufferSource();
      const buffer = ctx.createBuffer(1, samples.length, ctx.sampleRate);
      buffer.getChannelData(0).set(samples);
      source.buffer = buffer;
      source.connect(ctx.destination);
      source.start();
    }
  }

  renderFrame(width, height, options = {}) {
    const fb = new FrameBuffer(width, height);
    const seed = Number.isFinite(options.seed) ? options.seed : (this._options.seed ?? 42);
    const terrainWidth = options.terrainWidth || this.terrain?.width || 128;
    const terrainDepth = options.terrainDepth || this.terrain?.depth || 128;
    const terrain = this.terrain || new TerrainGenerator({ width: terrainWidth, depth: terrainDepth, seed });
    if (!terrain._heightCache || terrain._heightCache.length !== terrain.width * terrain.depth) {
      const generated = terrain.generateHeightmap({ seed });
      terrain.setHeightCache(generated);
    }

    const heightmap = terrain._heightCache;
    const tw = terrain.width;
    const th = terrain.depth;
    let minH = Infinity;
    let maxH = -Infinity;
    for (let i = 0; i < heightmap.length; i++) {
      const h = heightmap[i];
      if (h < minH) minH = h;
      if (h > maxH) maxH = h;
    }
    const heightRange = maxH - minH || 1;
    const sunAngle = ((seed * 0.618033988749895) % 1) * Math.PI * 2;
    const skyHue = 0.5 + 0.5 * Math.sin(seed * 0.0013);
    const skyTop = [
      Math.round(18 + 35 * skyHue),
      Math.round(50 + 40 * skyHue),
      Math.round(95 + 45 * skyHue)
    ];
    const skyBottom = [
      Math.round(120 + 60 * Math.max(0, Math.sin(sunAngle))),
      Math.round(110 + 35 * Math.max(0, Math.cos(sunAngle))),
      Math.round(150 + 20 * Math.max(0, Math.sin(sunAngle + 0.7)))
    ];
    const sunDir = this.environment?.sunDirection || new Vec3(
      Math.cos(sunAngle) * 0.8,
      0.35 + 0.45 * Math.abs(Math.sin(sunAngle * 0.7)),
      Math.sin(sunAngle) * 0.8
    );
    const lightLen = Math.sqrt(sunDir.x * sunDir.x + sunDir.y * sunDir.y + sunDir.z * sunDir.z) || 1;
    const lx = sunDir.x / lightLen;
    const ly = sunDir.y / lightLen;
    const lz = sunDir.z / lightLen;
    const horizon = Math.round(height * 0.58);
    const hazeStart = Math.max(0, horizon - Math.round(height * 0.08));

    for (let y = 0; y < height; y++) {
      const t = y / Math.max(1, height - 1);
      const horizonFade = smoothstep(0.0, 0.95, t);
      const r = Math.round(lerp(skyTop[0], skyBottom[0], horizonFade));
      const g = Math.round(lerp(skyTop[1], skyBottom[1], horizonFade));
      const b = Math.round(lerp(skyTop[2], skyBottom[2], horizonFade));
      for (let x = 0; x < width; x++) {
        let rr = r;
        let gg = g;
        let bb = b;
        const cloudNoise = hash2((x / 24) | 0, (y / 18) | 0, seed + 31);
        const cloudBand = hash2((x / 80) | 0, (y / 60) | 0, seed + 97);
        if (y < horizon && cloudNoise > 0.88 && cloudBand > 0.45) {
          const cloud = Math.min(1, (cloudNoise - 0.88) * 8);
          rr = Math.round(lerp(rr, 255, cloud * 0.4));
          gg = Math.round(lerp(gg, 255, cloud * 0.35));
          bb = Math.round(lerp(bb, 255, cloud * 0.25));
        }
        fb.setPixel(x, y, rr, gg, bb, 255);
      }
    }

    const sunX = Math.round(width * (0.22 + 0.55 * clamp01((sunDir.x + 1) * 0.5)));
    const sunY = Math.round(height * (0.12 + 0.24 * clamp01(1 - sunDir.y)));
    fillCircle(fb, sunX, sunY, Math.max(12, Math.round(Math.min(width, height) * 0.05)), [255, 232, 180], 255);
    fillCircle(fb, sunX, sunY, Math.max(24, Math.round(Math.min(width, height) * 0.09)), [255, 210, 130], 70);

    const tileW = width / Math.max(1, tw + th) * 1.9;
    const tileH = height / Math.max(1, tw + th) * 1.05;
    const baseX = width * 0.5;
    const baseY = height * 0.72;
    const elevationScale = Math.max(10, Math.min(height * 0.23, 68));
    const waterLevel = minH + heightRange * 0.34;
    const treeCount = options.treeCount ?? Math.max(24, Math.floor((tw * th) / 320));
    const rockCount = options.rockCount ?? Math.max(12, Math.floor((tw * th) / 640));
    const trees = typeof terrain.generateTreePositions === 'function'
      ? terrain.generateTreePositions(heightmap, tw, th, treeCount, seed + 17)
      : [];
    const rocks = typeof terrain.generateRockPositions === 'function'
      ? terrain.generateRockPositions(heightmap, tw, th, rockCount, seed + 29)
      : [];

    for (let z = 0; z < th; z++) {
      for (let x = 0; x < tw; x++) {
        const idx = z * tw + x;
        const h = heightmap[idx];
        const hn = (h - minH) / heightRange;
        const left = heightmap[z * tw + Math.max(0, x - 1)];
        const right = heightmap[z * tw + Math.min(tw - 1, x + 1)];
        const up = heightmap[Math.max(0, z - 1) * tw + x];
        const down = heightmap[Math.min(th - 1, z + 1) * tw + x];
        const slopeX = right - left;
        const slopeZ = down - up;
        const normalY = Math.max(0.1, 1 - Math.min(1, Math.abs(slopeX) + Math.abs(slopeZ)) * 0.015);
        const lighting = clamp01(0.42 + 0.46 * normalY + 0.2 * (slopeX * lx + normalY * ly - slopeZ * lz) / (heightRange || 1));
        const xN = x / Math.max(1, tw - 1);
        const zN = z / Math.max(1, th - 1);
        const worldX = x - tw * 0.5;
        const worldZ = z - th * 0.5;
        const screenX = Math.round(baseX + worldX * tileW * 0.72 - worldZ * tileW * 0.78);
        const screenY = Math.round(baseY + worldX * tileH * 0.26 + worldZ * tileH * 0.46 - hn * elevationScale);
        if (screenX < -6 || screenX > width + 6 || screenY < -8 || screenY > height + 8) continue;

        let color;
        if (h <= waterLevel) {
          const depth = clamp01((waterLevel - h) / (heightRange * 0.35 || 1));
          color = [
            Math.round(18 + 18 * depth),
            Math.round(55 + 42 * depth),
            Math.round(100 + 55 * depth)
          ];
        } else if (hn < 0.42) {
          color = [68, 122, 63];
        } else if (hn < 0.72) {
          color = [105, 102, 83];
        } else {
          color = [220, 220, 220];
        }

        const heightTint = clamp01((hn - 0.25) / 0.75);
        color = [
          Math.round(color[0] * (0.72 + 0.48 * lighting) + heightTint * 14),
          Math.round(color[1] * (0.72 + 0.46 * lighting) + heightTint * 10),
          Math.round(color[2] * (0.74 + 0.40 * lighting) + heightTint * 8)
        ];
        const fog = clamp01(zN * 0.64 + Math.max(0, 0.16 - (screenY / height)));
        color = [
          Math.round(lerp(color[0], skyBottom[0], fog * 0.28)),
          Math.round(lerp(color[1], skyBottom[1], fog * 0.32)),
          Math.round(lerp(color[2], skyBottom[2], fog * 0.36))
        ];
        const size = h <= waterLevel ? 2 : Math.max(2, Math.min(6, Math.round(1 + hn * 4)));
        fillCircle(fb, screenX, screenY, size, color, 255);
      }
    }

    for (const rock of rocks) {
      const xN = (rock.x + tw * 0.5) / tw;
      const zN = (rock.z + th * 0.5) / th;
      const h = sampleHeight(heightmap, tw, th, xN, zN);
      const hn = (h - minH) / heightRange;
      const screenX = Math.round(baseX + (rock.x) * tileW * 0.72 - (rock.z) * tileW * 0.78);
      const screenY = Math.round(baseY + (rock.x) * tileH * 0.26 + (rock.z) * tileH * 0.46 - hn * elevationScale);
      const tint = rock.scale > 2.4 ? [132, 124, 116] : [118, 110, 100];
      fillCircle(fb, screenX, screenY, Math.max(1, Math.round(rock.scale * 0.7)), tint, 255);
      drawLine(fb, screenX - 1, screenY, screenX + 1, screenY + 1, [78, 72, 66], 180);
    }

    for (const tree of trees) {
      const xN = (tree.x + tw * 0.5) / tw;
      const zN = (tree.z + th * 0.5) / th;
      const h = sampleHeight(heightmap, tw, th, xN, zN);
      const hn = (h - minH) / heightRange;
      const screenX = Math.round(baseX + tree.x * tileW * 0.72 - tree.z * tileW * 0.78);
      const screenY = Math.round(baseY + tree.x * tileH * 0.26 + tree.z * tileH * 0.46 - hn * elevationScale);
      const trunkHeight = Math.max(6, Math.round(tree.scale * 8));
      const trunkColor = tree.species === 'pine' ? [86, 67, 47] : [98, 72, 49];
      drawLine(fb, screenX, screenY, screenX, screenY - trunkHeight, trunkColor, 255);
      const canopyColor = tree.species === 'pine'
        ? [58, 104, 52]
        : [72, 126, 68];
      fillCircle(fb, screenX, screenY - trunkHeight - 2, Math.max(3, Math.round(tree.scale * 4)), canopyColor, 240);
      if (tree.species === 'pine') {
        fillCircle(fb, screenX, screenY - trunkHeight - 8, Math.max(2, Math.round(tree.scale * 2.6)), [44, 92, 48], 220);
      } else {
        fillCircle(fb, screenX - 2, screenY - trunkHeight - 1, Math.max(2, Math.round(tree.scale * 2.1)), [80, 136, 78], 220);
        fillCircle(fb, screenX + 2, screenY - trunkHeight - 1, Math.max(2, Math.round(tree.scale * 2.1)), [66, 118, 66], 220);
      }
    }

    for (let x = 0; x < width; x++) {
      const xN = x / Math.max(1, width - 1);
      const ridge = Math.sin(xN * Math.PI * 3 + seed * 0.004) * 0.018;
      const mountain = Math.sin(xN * Math.PI * 1.4 + 0.5) * 0.035 + ridge;
      const peakY = Math.round(horizon - mountain * height - 8);
      if (peakY < horizon + 26) {
        for (let y = peakY; y < horizon + 26; y++) {
          const depth = clamp01((y - peakY) / 42);
          const alpha = Math.round(90 * (1 - depth));
          blendPixel(fb, x, y, skyBottom[0] - 12, skyBottom[1] - 10, skyBottom[2] - 8, alpha);
        }
      }
    }

    for (let y = hazeStart; y < horizon; y++) {
      const haze = clamp01((horizon - y) / Math.max(1, horizon - hazeStart));
      for (let x = 0; x < width; x++) {
        if (((x + y + seed) % 17) === 0) continue;
        blendPixel(fb, x, y, skyBottom[0], skyBottom[1], skyBottom[2], Math.round(28 * haze));
      }
    }

    // ── Cloth overlay (additive, topmost; skipped when no cloth → pipeline untouched) ──
    if (this.cloth && options.cloth !== false) {
      try {
        const clothPxPerUnit = elevationScale / 6;
        const n = this.cloth.particles.length;
        const projected = new Array(n);
        for (let i = 0; i < n; i++) {
          const p = this.cloth.particles[i].position;
          const sx = Math.round(baseX + p.x * tileW * 0.72 - p.z * tileW * 0.78);
          const sy = Math.round(baseY + p.x * tileH * 0.26 + p.z * tileH * 0.46 - p.y * clothPxPerUnit);
          projected[i] = [sx, sy];
        }
        const lineColor = options.clothColor || [198, 44, 52];
        for (const c of this.cloth.structuralConstraints) {
          const a = projected[c.i1], b = projected[c.i2];
          if (!a || !b) continue;
          drawLine(fb, a[0], a[1], b[0], b[1], lineColor, 230);
        }
        for (let i = 0; i < n; i++) {
          const s = projected[i];
          if (s[0] < 0 || s[0] >= width || s[1] < 0 || s[1] >= height) continue;
          const pinned = this.cloth.particles[i].pinned;
          if (pinned) fillCircle(fb, s[0], s[1], 2, [255, 220, 220], 255);
          else blendPixel(fb, s[0], s[1], 255, 200, 200, 200);
        }
      } catch { /* overlay must never break terrain/sky/water/tree pipeline */ }
    }

    return fb;
  }

  renderToImage(width, height, format = 'png', options = {}) {
    const fb = this.renderFrame(width, height, options);
    if (format === 'png') {
      return ImageExporter.toPNG(width, height, fb.data);
    }
    if (format === 'bmp') {
      return ImageExporter.toBMP(width, height, fb.data);
    }
    if (format === 'exr') {
      const floatData = new Float32Array(width * height * 4);
      for (let i = 0; i < fb.data.length; i++) {
        floatData[i] = fb.data[i] / 255;
      }
      return ImageExporter.toEXR(width, height, floatData);
    }
    return ImageExporter.toPNG(width, height, fb.data);
  }

  getSceneSummary(seed = this._options.seed ?? 42) {
    const nodeCounts = { total: 0, meshes: 0, lights: 0, cameras: 0, groups: 0 };
    if (this.scene && typeof this.scene.traverse === 'function') {
      this.scene.traverse((node) => {
        nodeCounts.total += 1;
        if (!node || !node.type) {
          nodeCounts.groups += 1;
          return;
        }
        const type = String(node.type).toLowerCase();
        if (type.includes('mesh')) nodeCounts.meshes += 1;
        else if (type.includes('light')) nodeCounts.lights += 1;
        else if (type.includes('camera')) nodeCounts.cameras += 1;
        else nodeCounts.groups += 1;
      });
    }

    const terrain = this.terrain || null;
    return {
      version,
      seed,
      initialized: this._initialized,
      hasAudio: !!this.audio,
      hasEnvironment: !!this.environment,
      hasPhysics: !!this.physics,
      hasCloth: !!this.cloth,
      cloth: this.cloth ? {
        particles: this.cloth.particles.length,
        structural: this.cloth.structuralConstraints.length,
        shear: this.cloth.shearConstraints.length,
        bend: this.cloth.bendConstraints.length,
        meta: this.clothMeta,
      } : null,
      nodeCounts,
      terrain: terrain ? {
        width: terrain.width,
        depth: terrain.depth,
        resolution: terrain.resolution,
        hasHeightCache: !!terrain._heightCache,
      } : null,
      outputModes: ['scene', 'image', 'audio', 'video', 'game', '3d']
    };
  }

  toJSON() {
    return {
      version,
      scene: this.scene ? this.scene.toJSON() : null,
      sky: this.sky ? this.sky.toJSON() : null,
      cloth: this.clothMeta,
      options: this._options
    };
  }

  fromJSON(json) {
    if (!json) return;
    if (json.version) {}
    if (json.scene && this.scene) {
      this.scene.fromJSON(json.scene);
    }
    if (json.sky && this.sky) {
      this.sky.fromJSON(json.sky);
    }
    if (json.cloth && this._initialized) {
      try { this.addCloth(json.cloth); } catch {}
    }
  }

  reset() {
    if (this.scene) this.scene.clear();
    if (this.physics) {
      this.physics.bodies = [];
      this.physics.joints = [];
      this.physics.contacts = [];
    }
    this.clearCloth();
    this.clothNode = null;
    if (this.timeline) this.timeline.stop();
  }

  dispose() {
    try { this.cloth?.dispose?.(); } catch {}
    this.cloth = null;
    this.clothNode = null;
    this.clothMeta = null;
    if (this.scene) this.scene.dispose();
    if (this.audio) this.audio.dispose();
    if (this.timeline) this.timeline.dispose();
    this.physics = null;
    this.scene = null;
    this.audio = null;
    this.timeline = null;
    this.materials = null;
    this.terrain = null;
    this.sky = null;
    this.water = null;
    this._initialized = false;
  }

  static getVersion() {
    return version;
  }
}

function createEngine(options) {
  return new VengianceEngine(options);
}

export { VengianceEngine, createEngine, version };
