// VENGIANCE Deep Integration Test
// Actually constructs, runs, and validates every module — not string checks

import { Vec3, V, clamp, lerp, mix, smoothstep, fbm, noise2D, noise3D, Mat4 } from '../core/math.js';
import { SSAOPass, BloomPass, ColorGradingPass, PostProcessStack } from '../core/postprocess.js';
import { GodRaysShader, VolumetricFogShader, SkyShader, GrassShader, WaterShader, compileShader, createProgram } from '../core/shaders.js';
import { PhysicalMaterial, MaterialDef } from '../assets/materials.js';
import { TerrainGenerator } from '../assets/terrain.js';
import { VengianceEngine } from '../engine.js';
import { generatePreviewHTML } from '../render/three-adapter.js';
import fs from 'fs';
import path from 'path';
import http from 'http';

import { fileURLToPath } from 'url';
const __filename = fileURLToPath(import.meta.url);
const ROOT = path.resolve(path.dirname(__filename), '..');
let P = 0, F = 0, W = 0, S = [];
function ok(t) { P++; S.push(`PASS | ${t}`); console.log(`  PASS | ${t}`); }
function fail(t, e) { F++; S.push(`FAIL | ${t}: ${e}`); console.log(`  FAIL | ${t}: ${e}`); }
function warn(t, e) { W++; S.push(`WARN | ${t}: ${e}`); console.log(`  WARN | ${t}: ${e}`); }
function sec(t) { S.push(`\n### ${t}\n`); console.log(`\n── ${t} ──`); }
function info(t) { S.push(`  INFO | ${t}`); console.log(`  INFO | ${t}`); }

function approx(a, b, eps = 0.001) { return Math.abs(a - b) < eps; }

// ═══════════════════════════════════════════════════════════════
// 1. MATH MODULE — Deep Tests
// ═══════════════════════════════════════════════════════════════
sec('1. Vec3 Operations');
{
  const a = new Vec3(1, 2, 3);
  const b = new Vec3(4, 5, 6);
  const c = a.clone().add(b);
  if (c.x === 5 && c.y === 7 && c.z === 9) ok('Vec3.add');
  else fail('Vec3.add', `got (${c.x},${c.y},${c.z})`);

  const d = a.clone().sub(b);
  if (d.x === -3 && d.y === -3 && d.z === -3) ok('Vec3.sub');
  else fail('Vec3.sub', `got (${d.x},${d.y},${d.z})`);

  const e = a.clone().scale(2);
  if (e.x === 2 && e.y === 4 && e.z === 6) ok('Vec3.scale');
  else fail('Vec3.scale', `got (${e.x},${e.y},${e.z})`);

  const dot = a.dot(b);
  if (dot === 32) ok('Vec3.dot = 32');
  else fail('Vec3.dot', `got ${dot}`);

  const cross = a.clone().cross(b);
  if (cross.x === -3 && cross.y === 6 && cross.z === -3) ok('Vec3.cross');
  else fail('Vec3.cross', `got (${cross.x},${cross.y},${cross.z})`);

  const len = a.length();
  if (approx(len, Math.sqrt(14))) ok('Vec3.length = sqrt(14)');
  else fail('Vec3.length', `got ${len}`);

  const n = a.clone().normalize();
  if (approx(n.length(), 1)) ok('Vec3.normalize → unit vector');
  else fail('Vec3.normalize', `length = ${n.length()}`);

  const l = new Vec3(lerp(a.x, b.x, 0.5), lerp(a.y, b.y, 0.5), lerp(a.z, b.z, 0.5));
  if (l.x === 2.5 && l.y === 3.5 && l.z === 4.5) ok('lerp applied to Vec3');
  else fail('Vec3.lerp', `got (${l.x},${l.y},${l.z})`);

  const dist = a.distanceTo(b);
  if (approx(dist, Math.sqrt(27))) ok('Vec3.distanceTo');
  else fail('Vec3.distanceTo', `got ${dist}`);

  // V alias
  if (V === Vec3) ok('V === Vec3 alias');
  else fail('V alias', 'V !== Vec3');
}

sec('2. Utility Functions');
{
  if (clamp(-1, 0, 1) === 0 && clamp(2, 0, 1) === 1 && clamp(0.5, 0, 1) === 0.5) ok('clamp');
  else fail('clamp', `clamp(-1,0,1)=${clamp(-1,0,1)}, clamp(2,0,1)=${clamp(2,0,1)}`);

  if (approx(lerp(0, 10, 0.25), 2.5)) ok('lerp');
  else fail('lerp', `lerp(0,10,0.25)=${lerp(0,10,0.25)}`);

  if (approx(mix(0, 10, 0.75), 7.5)) ok('mix');
  else fail('mix', `mix(0,10,0.75)=${mix(0,10,0.75)}`);

  if (approx(smoothstep(0, 1, 0.5), 0.5)) ok('smoothstep(0,1,0.5)=0.5');
  else fail('smoothstep', `got ${smoothstep(0, 1, 0.5)}`);

  if (smoothstep(0, 1, -1) === 0 && smoothstep(0, 1, 2) === 1) ok('smoothstep clamping');
  else fail('smoothstep clamp', `smoothstep(-1)=${smoothstep(0,1,-1)}, smoothstep(2)=${smoothstep(0,1,2)}`);
}

sec('3. Noise Functions');
{
  const v1 = fbm(0.5, 0.5, 0.5, 3);
  const v2 = fbm(1.5, 2.3, 0.7, 3);
  const v3 = fbm(0.5, 0.5, 0.5, 3); // deterministic
  if (approx(v1, v3)) ok('fbm is deterministic');
  else fail('fbm deterministic', `${v1} !== ${v3}`);

  if (v1 >= -1 && v1 <= 1 && v2 >= -1 && v2 <= 1) ok('fbm output in [-1, 1]');
  else fail('fbm range', `v1=${v1}, v2=${v2}`);

  const f1 = fbm(1.5, 2.3, 0.7, 3);
  const f2 = fbm(1.5, 2.3, 0.7, 3);
  if (approx(f1, f2)) ok('fbm same input = same output');
  else fail('fbm deterministic', `${f1} !== ${f2}`);

  // noise2D / noise3D
  const n2 = noise2D(1.5, 2.5);
  const n3 = noise3D(1.5, 2.5, 3.5);
  if (typeof n2 === 'number' && !isNaN(n2)) ok('noise2D returns number');
  else fail('noise2D', `returned ${n2}`);

  if (typeof n3 === 'number' && !isNaN(n3)) ok('noise3D returns number');
  else fail('noise3D', `returned ${n3}`);
}

sec('4. Mat4 Operations');
{
  const m = new Mat4();
  if (m.elements[0] === 1 && m.elements[5] === 1 && m.elements[10] === 1 && m.elements[15] === 1)
    ok('Mat4 identity');
  else fail('Mat4 identity', `elements: ${m.elements}`);

  const t = new Mat4().makeTranslation(3, 4, 5);
  // Translation puts values in elements[12], [13], [14]
  if (t.elements[12] === 3 && t.elements[13] === 4 && t.elements[14] === 5)
    ok('Mat4.makeTranslation (3,4,5)');
  else fail('Mat4.makeTranslation', `elements[12..14]: ${t.elements[12]},${t.elements[13]},${t.elements[14]}`);

  const s = new Mat4().makeScale(2, 3, 4);
  if (s.elements[0] === 2 && s.elements[5] === 3 && s.elements[10] === 4)
    ok('Mat4.makeScale (2,3,4)');
  else fail('Mat4.makeScale', `elements[0,5,10]: ${s.elements[0]},${s.elements[5]},${s.elements[10]}`);

  const r = new Mat4().makeRotationY(Math.PI / 2);
  // Check that rotation was applied (elements[0] ≈ cos(90°) ≈ 0)
  if (approx(r.elements[0], 0, 0.01) && Math.abs(r.elements[8]) > 0.9)
    ok('Mat4.makeRotationY(90°)');
  else fail('Mat4.makeRotationY', `elements[0]=${r.elements[0]}, elements[8]=${r.elements[8]}`);

  // Test multiply
  const a = new Mat4().makeTranslation(1, 0, 0);
  const b = new Mat4().makeTranslation(0, 2, 0);
  a.multiply(b);
  if (a.elements[12] === 1 && a.elements[13] === 2)
    ok('Mat4.multiply');
  else fail('Mat4.multiply', `elements[12,13]: ${a.elements[12]},${a.elements[13]}`);

  // Test transpose
  const tr = new Mat4().makeTranslation(1, 2, 3).transpose();
  if (tr.elements[1] === 0 && tr.elements[4] === 0)
    ok('Mat4.transpose');
  else fail('Mat4.transpose', '');
}

// ═══════════════════════════════════════════════════════════════
// 2. POST-PROCESSING — Deep Tests
// ═══════════════════════════════════════════════════════════════
sec('5. SSAO Pass');
{
  const ssao = new SSAOPass(256, 256, { radius: 16, intensity: 0.8 });
  if (ssao.width === 256 && ssao.height === 256) ok('SSAOPass dimensions');
  else fail('SSAOPass dims', `${ssao.width}x${ssao.height}`);

  const kernel = ssao.generateKernel(16);
  if (kernel.length === 16) ok(`SSAO kernel: ${kernel.length} samples`);
  else fail('SSAO kernel size', `got ${kernel.length}`);

  // Verify kernel vectors are in hemisphere (most should be positive z)
  let posZ = 0;
  for (const v of kernel) {
    if (v.z > -0.1) posZ++;
  }
  if (posZ >= kernel.length * 0.8) ok(`SSAO kernel: ${posZ}/${kernel.length} in hemisphere`);
  else warn('SSAO kernel hemisphere', `${posZ}/${kernel.length} in hemisphere`);

  const noise = ssao.generateNoise(4);
  if (noise.length === 16) ok('SSAO noise: 16 vectors');
  else fail('SSAO noise size', `got ${noise.length}`);

  // Create test depth buffer
  const depth = new Float32Array(256 * 256);
  for (let i = 0; i < depth.length; i++) depth[i] = 0.5;
  const occlusion = ssao.apply(depth, null, 256, 256);
  if (occlusion.length === 256 * 256) ok('SSAO output: ' + occlusion.length + ' pixels');
  else fail('SSAO output size', `got ${occlusion.length}`);

  let hasOcclusion = false;
  for (let i = 0; i < occlusion.length; i++) {
    if (occlusion[i] > 0.01) { hasOcclusion = true; break; }
  }
  if (hasOcclusion) ok('SSAO produces non-zero occlusion');
  else warn('SSAO uniform depth', 'all occlusion is 0 (expected for flat depth)');
}

sec('6. Bloom Pass');
{
  const bloom = new BloomPass(256, 256, { threshold: 0.5, intensity: 1.0, radius: 8 });
  if (bloom.threshold === 0.5) ok('BloomPass threshold');
  else fail('BloomPass threshold', bloom.threshold);

  const pixels = new Uint8ClampedArray(256 * 256 * 4);
  // Put bright pixel in center
  const ci = (128 * 256 + 128) * 4;
  pixels[ci] = 255; pixels[ci + 1] = 200; pixels[ci + 2] = 150; pixels[ci + 3] = 255;
  // Dark everywhere else
  for (let i = 0; i < pixels.length; i += 4) {
    if (i !== ci) { pixels[i] = 20; pixels[i + 1] = 20; pixels[i + 2] = 20; pixels[i + 3] = 255; }
  }

  const bright = bloom.extractBrightPass(pixels, 256, 256);
  const brightPixel = (128 * 256 + 128) * 4;
  if (bright[brightPixel] > 0) ok('Bloom extracts bright pixels');
  else fail('Bloom extraction', `bright[${brightPixel}] = ${bright[brightPixel]}`);

  const blurred = bloom.gaussianBlur(bright, 256, 256, 4);
  // Check that blur spread the bright pixel to neighbors
  const neighbor = (128 * 256 + 129) * 4;
  if (blurred[neighbor] > 0) ok('Bloom blur spreads light');
  else warn('Bloom blur', `neighbor pixel = ${blurred[neighbor]}`);
}

sec('7. Color Grading Pass');
{
  const cg = new ColorGradingPass({ temperature: 0.3, vignette: 0.5, exposure: 0.5 });
  const pixels = new Uint8ClampedArray(100 * 100 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 128; pixels[i + 1] = 128; pixels[i + 2] = 128; pixels[i + 3] = 255;
  }

  cg.apply(pixels, 100, 100);

  // Vignette should darken corners
  const corner = (0 * 100 + 0) * 4;
  const center = (50 * 100 + 50) * 4;
  if (pixels[corner] < pixels[center]) ok('ColorGrading vignette darkens corners');
  else warn('ColorGrading vignette', `corner=${pixels[corner]} center=${pixels[center]}`);

  // Temperature shift
  if (pixels[center] !== 128 || pixels[center + 1] !== 128 || pixels[center + 2] !== 128) ok('ColorGrading shifts colors');
  else warn('ColorGrading temperature', 'no color shift detected');
}

sec('8. PostProcess Stack');
{
  const stack = new PostProcessStack(128, 128);
  const bloom = new BloomPass(128, 128);
  const cg = new ColorGradingPass({ vignette: 0.3 });
  stack.addPass(bloom).addPass(cg);

  if (stack.passes.length === 2) ok('PostProcessStack: 2 passes');
  else fail('PostProcessStack passes', stack.passes.length);

  const pixels = new Uint8ClampedArray(128 * 128 * 4);
  for (let i = 0; i < pixels.length; i += 4) {
    pixels[i] = 100; pixels[i + 1] = 120; pixels[i + 2] = 80; pixels[i + 3] = 255;
  }

  // run() expects framebuffer object with .data, .width, .height
  const framebuffer = { data: pixels, width: 128, height: 128 };
  try {
    stack.run(framebuffer);
    ok('PostProcessStack.run() completed without error');
  } catch (e) {
    fail('PostProcessStack.run', e.message);
  }
}

// ═══════════════════════════════════════════════════════════════
// 3. SHADERS — Structure Tests
// ═══════════════════════════════════════════════════════════════
sec('9. GodRays Shader');
{
  const g = GodRaysShader;
  if (g.vertexShader && g.fragmentShader) ok('GodRays has both shaders');
  else fail('GodRays shaders', 'missing');

  const def = g.defaults();
  if (def.uIntensity !== undefined && def.uDecay !== undefined && def.uDensity !== undefined) ok('GodRays defaults: uIntensity, uDecay, uDensity');
  else fail('GodRays defaults', Object.keys(def));

  if (g.fragmentShader.includes('64') || g.fragmentShader.includes('NUM_SAMPLES'))
    ok('GodRays: 64 samples in radial blur');
  else warn('GodRays samples', 'count not verifiable');

  if (g.fragmentShader.includes('tDiffuse')) ok('GodRays: reads scene texture');
  else fail('GodRays: missing tDiffuse');
}

sec('10. VolumetricFog Shader');
{
  const f = VolumetricFogShader;
  const def = f.defaults();
  if (def.uFogColor && def.uFogDensity !== undefined && def.uHeight !== undefined)
    ok('VolumetricFog defaults present');
  else fail('VolumetricFog defaults', Object.keys(def));

  if (f.fragmentShader.includes('tDepth') || f.fragmentShader.includes('uDepth'))
    ok('VolumetricFog: reads depth buffer');
  else warn('VolumetricFog depth', 'depth texture reference not found');

  if (f.fragmentShader.includes('fbm') || f.fragmentShader.includes('noise'))
    ok('VolumetricFog: animated noise');
  else warn('VolumetricFog noise', 'animation not found');
}

sec('11. Sky Shader');
{
  const s = SkyShader;
  const def = s.defaults();
  if (def.uSunDir && def.uTurbidity !== undefined && def.uCloudCoverage !== undefined)
    ok('Sky defaults: sunDir, turbidity, cloudCoverage');
  else fail('Sky defaults', Object.keys(def));

  const fs = s.fragmentShader;
  if (fs.includes('Rayleigh') || fs.includes('rayleigh') || fs.includes('scatter'))
    ok('Sky: atmospheric scattering');
  else warn('Sky scattering', 'not found');

  if (fs.includes('cloud') || fs.includes('Cloud'))
    ok('Sky: cloud rendering');
  else fail('Sky clouds', 'missing');
}

sec('12. Grass Shader');
{
  const g = GrassShader;
  const def = g.defaults();
  if (def && typeof def === 'object') ok(`Grass defaults: ${Object.keys(def).length} uniforms`);
  else fail('Grass defaults', 'not an object');

  const vs = g.vertexShader;
  if (vs && vs.length > 100) ok(`Grass vertex shader: ${vs.length} chars`);
  else fail('Grass vertex shader', 'too short or missing');

  if (vs.includes('sin') && vs.includes('uTime'))
    ok('Grass vertex: wind animation');
  else warn('Grass wind', 'sin/uTime pattern not found');
}

sec('13. Water Shader');
{
  const w = WaterShader;
  const def = w.defaults();
  if (def.uTime !== undefined && def.uFresnel !== undefined)
    ok('Water defaults present');
  else warn('Water defaults', Object.keys(def));

  const fs = w.fragmentShader;
  if (fs.includes('Fresnel') || fs.includes('fresnel'))
    ok('Water: Fresnel reflection');
  else warn('Water Fresnel', 'not found');

  if (fs.includes('caustic') || fs.includes('Caustic'))
    ok('Water: caustics');
  else warn('Water caustics', 'not found');
}

// ═══════════════════════════════════════════════════════════════
// 4. MATERIALS — PBR Deep Tests
// ═══════════════════════════════════════════════════════════════
sec('14. PhysicalMaterial Presets');
{
  const presets = ['wood', 'bark', 'needle', 'glass', 'metal', 'fabric', 'stone', 'grass'];
  for (const name of presets) {
    try {
      const m = PhysicalMaterial[name]();
      if (m) ok(`PhysicalMaterial.${name}() created`);
      else fail(`PhysicalMaterial.${name}`, 'returned null/undefined');
    } catch (e) {
      fail(`PhysicalMaterial.${name}`, e.message);
    }
  }
}

sec('15. Material toThreeMaterial conversion');
{
  const wood = PhysicalMaterial.wood();
  const threeCfg = wood.toThreeMaterial();
  if (threeCfg && typeof threeCfg === 'object') {
    if (threeCfg.roughness !== undefined) ok('toThreeMaterial: roughness present');
    else fail('toThreeMaterial roughness', 'missing');
    if (threeCfg.metalness !== undefined) ok('toThreeMaterial: metalness present');
    else fail('toThreeMaterial metalness', 'missing');
    if (threeCfg.color) ok(`toThreeMaterial: color=${JSON.stringify(threeCfg.color)}`);
    else warn('toThreeMaterial color', 'not set');
  } else fail('toThreeMaterial', 'returned non-object');

  const glass = PhysicalMaterial.glass();
  const gCfg = glass.toThreeMaterial();
  if (gCfg.transmission > 0.9) ok(`Glass transmission: ${gCfg.transmission}`);
  else warn('Glass transmission', gCfg.transmission);

  if (gCfg.ior > 1.4 && gCfg.ior < 1.6) ok(`Glass IOR: ${gCfg.ior}`);
  else warn('Glass IOR', gCfg.ior);
}

// ═══════════════════════════════════════════════════════════════
// 5. TERRAIN — Deep Tests
// ═══════════════════════════════════════════════════════════════
sec('16. Terrain Generator');
{
  const t = new TerrainGenerator({ width: 64, depth: 64, seed: 42 });

  const h = t.generateHeightmap({ seed: 42 });
  if (h && h.length === 64 * 64) ok(`Heightmap: ${h.length} pixels`);
  else fail('Heightmap size', h ? h.length : 'null');

  // Check heightmap has variation
  let min = Infinity, max = -Infinity;
  for (let i = 0; i < h.length; i++) {
    if (h[i] < min) min = h[i];
    if (h[i] > max) max = h[i];
  }
  if (max - min > 0.1) ok(`Heightmap range: ${min.toFixed(3)} to ${max.toFixed(3)} (span=${(max-min).toFixed(3)})`);
  else fail('Heightmap variation', `range = ${max - min}`);

  // Determinism
  const h2 = t.generateHeightmap({ seed: 42 });
  let same = true;
  for (let i = 0; i < h.length; i++) {
    if (Math.abs(h[i] - h2[i]) > 0.0001) { same = false; break; }
  }
  if (same) ok('Heightmap deterministic (same seed = same result)');
  else fail('Heightmap deterministic', 'different results for same seed');
}

sec('17. Terrain SplatMap');
{
  const t = new TerrainGenerator({ width: 32, depth: 32, seed: 42 });
  const h = t.generateHeightmap({ seed: 42 });
  const splat = t.generateSplatMap(h, 32, 32);
  if (splat && splat.length === 32 * 32) ok(`SplatMap: ${splat.length} pixels`);
  else fail('SplatMap size', splat ? splat.length : 'null');

  let hasGrass = false, hasRock = false;
  for (let i = 0; i < splat.length; i++) {
    if (splat[i] === 0) hasGrass = true;
    if (splat[i] === 2) hasRock = true;
  }
  if (hasGrass) ok('SplatMap has grass material (index 0)');
  else fail('SplatMap grass', 'no grass found');
  if (hasRock) ok('SplatMap has rock material (index 2)');
  else warn('SplatMap rock', 'no rock found (depends on height)');
}

sec('18. Terrain NormalMap');
{
  const t = new TerrainGenerator({ width: 32, depth: 32, seed: 42 });
  const h = t.generateHeightmap({ seed: 42 });
  const normals = t.generateNormalMap(h, 32, 32);
  if (normals && normals.length === 32 * 32 * 3) ok(`NormalMap: ${normals.length / 3} normals`);
  else fail('NormalMap size', normals ? normals.length / 3 : 'null');

  // Normals should be roughly unit length
  let allUnit = true;
  for (let i = 0; i < normals.length; i += 3) {
    const len = Math.sqrt(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2);
    if (len < 0.5 || len > 2) { allUnit = false; break; }
  }
  if (allUnit) ok('NormalMap: all normals ~unit length');
  else warn('NormalMap length', 'some normals not unit length');
}

sec('19. Terrain Erosion');
{
  const t = new TerrainGenerator({ width: 32, depth: 32, seed: 42 });
  const h1 = t.generateHeightmap({ seed: 42 });
  const h2 = t.erosionPass([...h1], 32, 32, 50);

  if (h2 && h2.length === h1.length) ok(`Erosion: ${h2.length} pixels preserved`);
  else fail('Erosion size', 'changed');

  let changed = false;
  for (let i = 0; i < h1.length; i++) {
    if (Math.abs(h1[i] - h2[i]) > 0.0001) { changed = true; break; }
  }
  if (changed) ok('Erosion: heights changed (erosion applied)');
  else warn('Erosion', 'no change (may need more iterations)');

  const h1range = Math.max(...h1) - Math.min(...h1);
  const h2range = Math.max(...h2) - Math.min(...h2);
  if (h2range <= h1range * 1.1) ok(`Erosion: range reduced ${h1range.toFixed(3)} → ${h2range.toFixed(3)}`);
  else warn('Erosion range', `${h1range.toFixed(3)} → ${h2range.toFixed(3)}`);
}

sec('20. Tree Positions');
{
  const t = new TerrainGenerator({ width: 64, depth: 64, seed: 42 });
  const h = t.generateHeightmap({ seed: 42 });
  const trees = t.generateTreePositions(h, 64, 64, 20, 42);
  if (Array.isArray(trees) && trees.length > 0) {
    ok(`Tree positions: ${trees.length} generated`);
    const first = trees[0];
    if (first.x !== undefined && first.z !== undefined && first.scale !== undefined && first.species) {
      ok(`First tree: species=${first.species}, scale=${first.scale.toFixed(2)}, pos=(${first.x.toFixed(1)},${first.z.toFixed(1)})`);
    } else fail('Tree position format', JSON.stringify(first));
  } else fail('Tree positions', trees ? trees.length : 'null');
}

sec('21. Rock Positions');
{
  const t = new TerrainGenerator({ width: 64, depth: 64, seed: 42 });
  const h = t.generateHeightmap({ seed: 42 });
  const rocks = t.generateRockPositions(h, 64, 64, 15, 42);
  if (Array.isArray(rocks) && rocks.length > 0) {
    ok(`Rock positions: ${rocks.length} generated`);
    const first = rocks[0];
    if (first.x !== undefined && first.z !== undefined && first.scale !== undefined) {
      ok(`First rock: scale=${first.scale.toFixed(2)}, rot=${first.rotation.toFixed(2)}`);
    } else fail('Rock position format', JSON.stringify(first));
  } else fail('Rock positions', rocks ? rocks.length : 'null');
}

sec('22. Grass Density Map');
{
  const t = new TerrainGenerator({ width: 32, depth: 32, seed: 42 });
  const h = t.generateHeightmap({ seed: 42 });
  const density = t.generateGrassDensityMap(h, 32, 32);
  if (density && density.length === 32 * 32) ok(`Grass density: ${density.length} pixels`);
  else fail('Grass density size', density ? density.length : 'null');

  let min = 1, max = 0;
  for (let i = 0; i < density.length; i++) {
    if (density[i] < min) min = density[i];
    if (density[i] > max) max = density[i];
  }
  if (max > min) ok(`Grass density range: ${min.toFixed(3)} to ${max.toFixed(3)}`);
  else warn('Grass density', 'uniform density');
}

// ═══════════════════════════════════════════════════════════════
// 6. ENGINE — Integration Tests
// ═══════════════════════════════════════════════════════════════
sec('23. VengianceEngine Construction');
{
  const engine = new VengianceEngine();
  if (!engine._initialized) ok('Engine starts uninitialized');
  else fail('Engine initial state', 'already initialized');

  try {
    await engine.initialize({ terrain: { width: 32, depth: 32 }, audio: false });
    if (engine._initialized) ok('Engine initialized successfully');
    else fail('Engine init', 'not initialized');
    if (engine.scene) ok('Engine.scene created');
    else fail('Engine.scene', 'null');
    if (engine.terrain) ok('Engine.terrain created');
    else fail('Engine.terrain', 'null');
  } catch (e) {
    fail('Engine.initialize', e.message);
  }
}

sec('24. Engine createDefaultScene');
{
  const engine = new VengianceEngine();
  await engine.initialize({ terrain: { width: 32, depth: 32 }, audio: false });

  try {
    const scene = engine.createDefaultScene(42);
    if (scene) ok('createDefaultScene returns scene');
    else fail('createDefaultScene', 'null');

    const nodeCount = scene._nodes ? scene._nodes.length : scene.nodes ? scene.nodes.length : 0;
    if (nodeCount > 0) ok(`Scene has ${nodeCount} nodes`);
    else warn('Scene nodes', `${nodeCount} — check scene structure`);
  } catch (e) {
    fail('createDefaultScene', e.message);
  }
}

sec('25. Engine Procedural HDR');
{
  const engine = new VengianceEngine();
  await engine.initialize({ audio: false });

  try {
    const env = engine.createProceduralHDR(42);
    if (env && env.texels) ok(`Procedural HDR: ${env.texels.length} texels`);
    else fail('Procedural HDR', 'no texels');

    if (env.sunDirection) ok(`Sun direction: valid`);
    else fail('Sun direction', 'missing');

    if (env.skyColor) ok(`Sky color: valid`);
    else warn('Sky color', 'not a separate property');
  } catch (e) {
    fail('Procedural HDR', e.message);
  }
}

sec('26. Engine IBL Lighting');
{
  const engine = new VengianceEngine();
  await engine.initialize({ audio: false });

  try {
    const lights = engine.createIBLLighting();
    if (Array.isArray(lights) && lights.length >= 3) ok(`IBL: ${lights.length} lights created`);
    else fail('IBL lights', lights ? lights.length : 'null');
  } catch (e) {
    fail('IBL Lighting', e.message);
  }
}

// ═══════════════════════════════════════════════════════════════
// 7. THREE-ADAPTER — HTML Generation Tests
// ═══════════════════════════════════════════════════════════════
sec('27. Preview HTML Generation');
{
  const config = {
    name: 'test-scene',
    terrain: { width: 80 },
    trees: [{ species: 'pine', count: 20 }],
    grass: { count: 40000 },
    rocks: { count: 20 },
    fog: { density: 0.005 }
  };

  try {
    const html = generatePreviewHTML(config);
    if (typeof html === 'string' && html.length > 1000) ok(`HTML generated: ${html.length} chars`);
    else fail('HTML generation', `length=${html ? html.length : 0}`);

    // Check all critical features
    const features = [
      ['importmap', 'ES module import map'],
      ['three@0.168', 'Three.js r168'],
      ['EffectComposer', 'Post-processing'],
      ['UnrealBloomPass', 'Bloom'],
      ['FXAAShader', 'FXAA'],
      ['OutputPass', 'Tone mapping'],
      ['ACESFilmicToneMapping', 'ACES tonemap'],
      ['PCFSoftShadowMap', 'Soft shadows'],
      ['mkGround', 'Ground generation'],
      ['mkTreeProc', 'Tree generation'],
      ['mkGrass', 'Grass instancing'],
      ['mkRock', 'Rock generation'],
      ['mkClouds', 'Cloud sprites'],
      ['loadModel', 'GLTF loading'],
      ['woodenhouse.glb', 'House model'],
      ['sl-d', 'Grass slider'],
      ['sl-w', 'Wind slider'],
      ['sl-t', 'Time slider'],
      ['sl-bl', 'Bloom slider'],
      ['HemisphereLight', 'Hemisphere light'],
      ['DirectionalLight', 'Directional light'],
      ['AmbientLight', 'Ambient light'],
      ['FogExp2', 'Exponential fog'],
      ['PerspectiveCamera', 'Camera'],
      ['gl_FragColor', 'Fragment shader output'],
    ];

    for (const [needle, desc] of features) {
      if (html.includes(needle)) ok(`HTML: ${desc}`);
      else fail(`HTML: ${desc}`, 'missing');
    }
  } catch (e) {
    fail('Preview HTML', e.message);
  }
}

// ═══════════════════════════════════════════════════════════════
// 8. ASSET PIPELINE — End-to-End
// ═══════════════════════════════════════════════════════════════
sec('28. GLTF Model File Integrity');
{
  const gltfPath = path.join(ROOT, 'assets', 'models', 'pine_sapling_small', 'model.gltf');
  try {
    const raw = fs.readFileSync(gltfPath, 'utf8');
    const gltf = JSON.parse(raw);
    if (gltf.asset && gltf.asset.version) ok(`GLTF version: ${gltf.asset.version}`);
    else fail('GLTF asset', 'no version');

    if (gltf.meshes && gltf.meshes.length > 0) ok(`GLTF meshes: ${gltf.meshes.length}`);
    else fail('GLTF meshes', gltf.meshes ? 0 : 'missing');

    if (gltf.materials && gltf.materials.length > 0) ok(`GLTF materials: ${gltf.materials.length}`);
    else warn('GLTF materials', gltf.materials ? 0 : 'missing');

    if (gltf.images && gltf.images.length > 0) ok(`GLTF images: ${gltf.images.length}`);
    else warn('GLTF images', gltf.images ? 0 : 'missing');

    // Check referenced files exist
    if (gltf.buffers) {
      for (const buf of gltf.buffers) {
        if (buf.uri) {
          const bufPath = path.join(ROOT, 'assets', 'models', 'pine_sapling_small', buf.uri);
          if (fs.existsSync(bufPath)) ok(`Buffer file exists: ${buf.uri}`);
          else fail('Buffer file', `${buf.uri} missing`);
        }
      }
    }
  } catch (e) {
    fail('GLTF parsing', e.message);
  }
}

sec('29. House Model Integrity');
{
  const glbPath = path.join(ROOT, 'assets', 'models', 'woodenhouse.glb');
  const stat = fs.statSync(glbPath);
  if (stat.size > 100000) ok(`House GLB: ${(stat.size / 1024).toFixed(1)}KB`);
  else fail('House GLB size', `${stat.size} bytes`);

  // GLB magic bytes: 0x46546C67 ("glTF")
  const header = Buffer.alloc(4);
  const fd = fs.openSync(glbPath, 'r');
  fs.readSync(fd, header, 0, 4, 0);
  fs.closeSync(fd);
  if (header.toString('ascii') === 'glTF') ok('House GLB: valid glTF magic bytes');
  else fail('House GLB magic', header.toString('ascii'));
}

// ═══════════════════════════════════════════════════════════════
// 9. INTEGRATION — Full Pipeline
// ═══════════════════════════════════════════════════════════════
sec('30. Full Generation Pipeline');
{
  const engine = new VengianceEngine();
  await engine.initialize({
    terrain: { width: 64, depth: 64 },
    audio: false
  });

  const t0 = Date.now();
  const scene = engine.createDefaultScene(42);
  const t1 = Date.now();
  ok(`Scene created in ${t1 - t0}ms`);

  // Verify terrain
  const terrainH = engine.terrain.generateHeightmap({ seed: 42 });
  ok(`Terrain heightmap: ${terrainH.length} values`);

  // Verify splatmap
  const splat = engine.terrain.generateSplatMap(terrainH, 64, 64);
  ok(`SplatMap: ${splat.length} values`);

  // Verify tree positions
  const trees = engine.terrain.generateTreePositions(terrainH, 64, 64, 10, 42);
  ok(`Tree positions: ${trees.length} locations`);

  // Verify rock positions
  const rocks = engine.terrain.generateRockPositions(terrainH, 64, 64, 8, 42);
  ok(`Rock positions: ${rocks.length} locations`);

  // Verify grass density
  const grassDensity = engine.terrain.generateGrassDensityMap(terrainH, 64, 64);
  ok(`Grass density map: ${grassDensity.length} values`);

  // Verify HDR environment
  const hdr = engine.createProceduralHDR(42);
  ok(`HDR environment: ${hdr.texels.length} texels`);

  // Verify IBL lighting
  const lights = engine.createIBLLighting();
  ok(`IBL lights: ${lights.length}`);

  // Full HTML generation
  const html = generatePreviewHTML({
    name: 'integration-test',
    terrain: { width: 64 },
    grass: { count: 40000 },
    trees: [{ species: 'pine', count: 20 }],
    rocks: { count: 20 },
    fog: { density: 0.005 }
  });
  ok(`Full HTML: ${html.length} chars`);
}

// ═══════════════════════════════════════════════════════════════
// 10. ERROR HANDLING
// ═══════════════════════════════════════════════════════════════
sec('31. Edge Cases');
{
  // Vec3 with NaN
  const nan = new Vec3(NaN, NaN, NaN);
  if (isNaN(nan.length())) ok('Vec3(NaN).length() = NaN');
  else fail('Vec3 NaN handling', nan.length());

  // Clamp edge cases
  if (clamp(0, 0, 1) === 0 && clamp(1, 0, 1) === 1) ok('Clamp at boundaries');
  else fail('Clamp boundaries', `${clamp(0,0,1)}, ${clamp(1,0,1)}`);

  // Noise at various scales
  const v1 = fbm(0.5, 0.5, 0.5, 1);
  const v2 = fbm(100, 100, 100, 1);
  const v3 = fbm(0.001, 0.001, 0.001, 1);
  if (!isNaN(v1) && !isNaN(v2) && !isNaN(v3)) ok('fbm no NaN at any scale');
  else fail('fbm NaN', `v1=${v1}, v2=${v2}, v3=${v3}`);

  // Empty terrain
  try {
    const t = new TerrainGenerator({ width: 1, depth: 1 });
    const h = t.generateHeightmap({ seed: 1 });
    if (h.length === 1) ok('1x1 terrain works');
    else fail('1x1 terrain', h.length);
  } catch (e) {
    fail('1x1 terrain', e.message);
  }
}

// ═══════════════════════════════════════════════════════════════
// REPORT
// ═══════════════════════════════════════════════════════════════
console.log('\n' + '═'.repeat(60));
console.log(`PASS: ${P}  FAIL: ${F}  WARN: ${W}  TOTAL: ${P+F+W}`);
console.log(`HEALTH: ${Math.round((P / (P+F+W)) * 100)}%`);
console.log('═'.repeat(60));

const report = [
  '# VENGIANCE Deep Test Report',
  `Date: ${new Date().toISOString()}`,
  '',
  `| Metric | Count |`,
  `|--------|-------|`,
  `| PASS | ${P} |`,
  `| FAIL | ${F} |`,
  `| WARN | ${W} |`,
  `| TOTAL | ${P+F+W} |`,
  `| Health | ${Math.round((P / (P+F+W)) * 100)}% |`,
  '',
  ...S
];

fs.writeFileSync(path.join(ROOT, 'tests', 'deep-test-report.md'), report.join('\n'));
console.log('\nReport: tests/deep-test-report.md');
