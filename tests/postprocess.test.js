// VENGIANCE Post-Processing Stack — Unit Tests
// Run with: node tests/postprocess.test.js

import assert from 'node:assert/strict';
import VENGIANCE_PostProcess from '../core/postprocess-stack.js';

function runTest(name, fn) {
  try {
    fn();
    console.log(`  \u2713 project`);
    return true;
  } catch (e) {
    console.log(`  \u2717 project: ${e.message}`);
    return false;
  }
}

function runSuite(suiteName, tests) {
  console.log(`\n${suiteName}`);
  let pass = 0, fail = 0;
  for (const t of tests) {
    if (runTest(t.name, t.fn)) pass++; else fail++;
  }
  console.log(`  ${pass}/${pass + fail} passed`);
  if (fail > 0) process.exitCode = 1;
}

const approx = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;
const clamp = (v, lo = 0, hi = 1) => v < lo ? lo : v > hi ? hi : v;

function alloc(len) {
  return new Float32Array(len);
}

function makeTestImage(w, h, fill) {
  const data = alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const pi = i * 4;
    data[pi] = fill[0];
    data[pi + 1] = fill[1];
    data[pi + 2] = fill[2];
    data[pi + 3] = fill[3] ?? 1;
  }
  return data;
}

function makeGradientImage(w, h) {
  const data = alloc(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pi = (y * w + x) * 4;
      data[pi] = x / w;
      data[pi + 1] = y / h;
      data[pi + 2] = 0.5;
      data[pi + 3] = 1;
    }
  }
  return data;
}

// ─── Stack Management Tests ─────────────────────────────────────────────────

function testAddEffect() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.5 } });
  assert.equal(pp.stack.length, 1, 'Stack has 1 effect');
  assert.equal(pp.stack[0].name, 'bloom', 'Effect name matches');
  assert.equal(pp.stack[0].enabled, true, 'Effect enabled');
  pp.add({ name: 'toneMap', enabled: false, params: {} });
  assert.equal(pp.stack.length, 2, 'Stack has 2 effects');
  assert.equal(pp.stack[1].enabled, false, 'Second effect disabled');
}

function testRemoveEffect() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: {} });
  pp.add({ name: 'toneMap', enabled: true, params: {} });
  pp.add({ name: 'vignette', enabled: true, params: {} });
  assert.equal(pp.stack.length, 3, 'Stack has 3 effects');
  pp.remove('toneMap');
  assert.equal(pp.stack.length, 2, 'Stack has 2 after remove');
  assert.equal(pp.stack[0].name, 'bloom', 'First effect preserved');
  assert.equal(pp.stack[1].name, 'vignette', 'Last effect preserved');
  pp.remove('nonexistent');
  assert.equal(pp.stack.length, 2, 'Remove nonexistent no-op');
}

function testGetEffect() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.8 } });
  const bloom = pp.get('bloom');
  assert.ok(bloom !== undefined, 'Get finds effect');
  assert.equal(bloom.params.intensity, 0.8, 'Get returns correct effect');
  assert.equal(pp.get('nonexistent'), undefined, 'Get returns undefined for missing');
}

function testClear() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: {} });
  pp.add({ name: 'toneMap', enabled: true, params: {} });
  pp.clear();
  assert.equal(pp.stack.length, 0, 'Stack empty after clear');
  assert.equal(pp._history, null, 'History cleared');
}

// ─── Bloom Tests (via PostProcess class) ────────────────────────────────────

function testBloomPreservesSize() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [2.0, 0, 0, 1]);
  pp.add({
    name: 'bloom',
    enabled: true,
    params: { threshold: 0.5, intensity: 0.3, radius: 4, mode: 'kawase', adaptive: false }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Bloom preserves size');
  for (let i = 0; i < result.length; i++) {
    assert.ok(isFinite(result[i]), `Bloom finite at ${i}`);
    assert.ok(result[i] >= 0, `Bloom non-negative at ${i}`);
  }
}

function testBloomGaussianMode() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [1.5, 0, 0, 1]);
  pp.add({
    name: 'bloom',
    enabled: true,
    params: { threshold: 0.5, intensity: 0.3, radius: 3, mode: 'gaussian', adaptive: false }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Gaussian bloom preserves size');
  assert.ok(isFinite(result[0]), 'Gaussian bloom finite');
}

function testAdaptiveBloom() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [0.5, 0.5, 0.5, 1]);
  pp.add({
    name: 'bloom',
    enabled: true,
    params: { threshold: 0.7, intensity: 0.3, radius: 4, mode: 'kawase', adaptive: true }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Adaptive bloom preserves size');
  assert.ok(isFinite(result[0]), 'Adaptive bloom finite');
}

function testBloomNoThreshold() {
  // Very high threshold = no bloom
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeTestImage(w, h, [0.5, 0.5, 0.5, 1]);
  pp.add({
    name: 'bloom',
    enabled: true,
    params: { threshold: 10, intensity: 1, mode: 'kawase' }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'No-threshold bloom ok');
}

// ─── Tone Mapping Tests ─────────────────────────────────────────────────────

function testToneMapChain() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const types = ['aces', 'reinhard', 'uncharted2', 'khronos', 'filmic', 'linear'];
  for (const type of types) {
    pp.clear();
    pp.add({ name: 'toneMap', enabled: true, params: { type, exposure: 1.0, whitePoint: 1.0 } });
    const result = pp.apply(src, w, h, 0);
    assert.equal(result.length, src.length, `${type} preserves length`);
    // apply() returns Uint8Array (0-255), check valid byte range
    for (let i = 0; i < w * h; i++) {
      const pi = i * 4;
      assert.ok(isFinite(result[pi]), `${type} R finite at ${i}`);
      assert.ok(isFinite(result[pi + 1]), `${type} G finite at ${i}`);
      assert.ok(isFinite(result[pi + 2]), `${type} B finite at ${i}`);
      assert.ok(result[pi] >= 0 && result[pi] <= 255, `${type} R in uint8 [0,255]: ${result[pi]}`);
      assert.ok(result[pi + 1] >= 0 && result[pi + 1] <= 255, `${type} G in uint8`);
      assert.ok(result[pi + 2] >= 0 && result[pi + 2] <= 255, `${type} B in uint8`);
    }
  }
}

function testToneMapExposure() {
  const pp = new VENGIANCE_PostProcess();
  const w = 2, h = 2;
  const src = makeTestImage(w, h, [0.5, 0.5, 0.5, 1]);
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 2.0, whitePoint: 1.0 } });
  const result = pp.apply(src, w, h, 0);
  assert.ok(isFinite(result[0]), 'Exposure produces finite values');
  assert.ok(result[0] >= 0 && result[0] <= 255, 'Exposure output in byte range');
}

function testToneMapWhitePoint() {
  const pp = new VENGIANCE_PostProcess();
  const w = 2, h = 2;
  const src = makeTestImage(w, h, [0.3, 0.3, 0.3, 1]);
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.0, whitePoint: 4.0 } });
  const result = pp.apply(src, w, h, 0);
  assert.ok(isFinite(result[0]), 'White point produces finite values');
  assert.ok(result[0] >= 0 && result[0] <= 255, 'White point output in byte range');
}

// ─── Vignette Tests ─────────────────────────────────────────────────────────

function testVignetteDefault() {
  const pp = new VENGIANCE_PostProcess();
  const w = 16, h = 16;
  const src = makeTestImage(w, h, [1, 1, 1, 1]);
  pp.add({
    name: 'vignette',
    enabled: true,
    params: { innerRadius: 0.1, outerRadius: 0.6, feather: 0.3, color: [0, 0, 0] }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Vignette preserves size');
  // Effect produces variation between center and corner
  const center = ((h >> 1) * w + (w >> 1)) * 4;
  const corner = 0;
  assert.notEqual(result[corner], result[center], 'Vignette varies across image');
  assert.ok(isFinite(result[center]), 'Vignette center finite');
}

function testVignetteCustomParams() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [1, 1, 1, 1]);
  pp.add({
    name: 'vignette',
    enabled: true,
    params: { innerRadius: 0.5, outerRadius: 1.0, roundness: 0.5, feather: 0.3, color: [0.1, 0, 0] }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Custom vignette preserves size');
}

// ─── Sharpening Tests ───────────────────────────────────────────────────────

function testSharpeningCAS() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'sharpening', enabled: true, params: { mode: 'cas', intensity: 0.5 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'CAS sharpening preserves size');
  assert.ok(isFinite(result[0]), 'CAS sharpening finite');
}

function testSharpeningUnsharp() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'sharpening', enabled: true, params: { mode: 'unsharp', radius: 1, amount: 1, threshold: 0.02 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Unsharp preserves size');
  assert.ok(isFinite(result[0]), 'Unsharp finite');
}

// ─── Chromatic Aberration Tests ─────────────────────────────────────────────

function testChromaticAberration() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [1, 1, 1, 1]);
  pp.add({ name: 'chromaticAberration', enabled: true, params: { radial: true, redOffset: 0.01, blueOffset: -0.01 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'CA preserves size');
  assert.ok(isFinite(result[0]), 'CA finite');
}

function testChromaticAberrationNonRadial() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [1, 1, 1, 1]);
  pp.add({ name: 'chromaticAberration', enabled: true, params: { radial: false, redOffset: 0.005, blueOffset: -0.005 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Non-radial CA preserves size');
}

// ─── Film Grain Tests ───────────────────────────────────────────────────────

function testFilmGrain() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [0.5, 0.5, 0.5, 1]);
  pp.add({
    name: 'filmGrain',
    enabled: true,
    params: { intensity: 0.05, grainSize: 1, luminanceDependent: true, animated: true }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Film grain preserves size');
  // apply() returns Uint8Array (0-255)
  for (let i = 0; i < result.length; i++) {
    assert.ok(isFinite(result[i]), `Film grain finite at ${i}`);
    assert.ok(result[i] >= 0 && result[i] <= 255, `Film grain uint8 at ${i}`);
  }
  // Frame-to-frame variation (animated grain)
  const result2 = pp.apply(src, w, h, 1);
  let different = false;
  for (let i = 0; i < result.length; i += 4) {
    if (result[i] !== result2[i]) { different = true; break; }
  }
  assert.ok(different, 'Animated grain changes between frames');
}

// ─── Effect Chaining Tests ──────────────────────────────────────────────────

function testEffectChaining() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.0 } });
  pp.add({ name: 'vignette', enabled: true, params: {} });
  pp.add({ name: 'sharpening', enabled: true, params: { mode: 'cas', intensity: 0.3 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Chained effects preserve size');
  assert.ok(result[0] >= 0 && result[0] <= 255, 'Chained result in uint8 range');
}

function testDisableEffect() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces' } });
  pp.add({ name: 'bloom', enabled: false, params: { threshold: 0.5, intensity: 1 } });
  pp.add({ name: 'vignette', enabled: false, params: {} });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Disabled effects pass through');
  assert.ok(isFinite(result[0]), 'Disabled chain finite');
}

function testEffectOrder() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const order = [];
  const origRun = pp._runEffect;
  pp._runEffect = function(data, w, h, t, effect, depth, vel, norm) {
    order.push(effect.name);
    return origRun.call(this, data, w, h, t, effect, depth, vel, norm);
  };
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'linear' } });
  pp.add({ name: 'vignette', enabled: true, params: {} });
  pp.add({ name: 'sharpening', enabled: true, params: { mode: 'cas', intensity: 0.3 } });
  pp.apply(src, w, h, 0);
  assert.deepEqual(order, ['toneMap', 'vignette', 'sharpening'], 'Effects apply in insertion order');
  pp._runEffect = origRun;
}

// ─── Preset Stack Tests ─────────────────────────────────────────────────────

function testDefaultStack() {
  const pp = new VENGIANCE_PostProcess();
  const stack = pp.createDefaultStack();
  assert.ok(stack.length > 0, 'Default stack non-empty');
  const names = stack.map(e => e.name);
  assert.ok(names.includes('toneMap'), 'Default stack has toneMap');
  assert.ok(names.includes('bloom'), 'Default stack has bloom');
  const enabled = stack.filter(e => e.enabled).length;
  assert.ok(enabled > 0, 'Default stack has enabled effects');
}

function testPerformanceStack() {
  const pp = new VENGIANCE_PostProcess();
  const stack = pp.createPerformanceStack();
  assert.ok(stack.length <= 6, 'Performance stack compact');
  assert.ok(stack.some(e => e.name === 'toneMap'), 'Performance has toneMap');
}

function testCinematicStack() {
  const pp = new VENGIANCE_PostProcess();
  const stack = pp.createCinematicStack();
  assert.ok(stack.some(e => e.name === 'dof'), 'Cinematic has DoF');
  assert.ok(stack.some(e => e.name === 'filmGrain'), 'Cinematic has filmGrain');
}

function testGameStack() {
  const pp = new VENGIANCE_PostProcess();
  const stack = pp.createGameStack();
  assert.ok(stack.some(e => e.name === 'ssao'), 'Game has SSAO');
  assert.ok(stack.some(e => e.name === 'motionBlur'), 'Game has motionBlur');
  assert.ok(stack.some(e => e.name === 'taa'), 'Game has TAA');
}

function testAllPresetsApply() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeGradientImage(w, h);
  const stacks = [
    { name: 'default', fn: () => pp.createDefaultStack() },
    { name: 'performance', fn: () => pp.createPerformanceStack() },
    { name: 'cinematic', fn: () => pp.createCinematicStack() },
    { name: 'game', fn: () => pp.createGameStack() },
  ];
  for (const preset of stacks) {
    pp.clear();
    for (const effect of preset.fn()) pp.add(effect);
    const result = pp.apply(src, w, h, 0);
    assert.equal(result.length, src.length, `${preset.name} preserves size`);
    assert.ok(isFinite(result[0]), `${preset.name} produces finite`);
  }
}

// ─── Edge Case Tests ────────────────────────────────────────────────────────

function testZeroInput() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const zero = new Float32Array(w * h * 4);
  const effects = ['bloom', 'toneMap', 'vignette', 'chromaticAberration', 'filmGrain', 'sharpening', 'fxaa'];
  for (const name of effects) {
    pp.clear();
    pp.add({ name, enabled: true, params: {} });
    let result;
    try {
      result = pp.apply(zero, w, h, 0);
    } catch (e) {
      assert.fail(`project throws on zero input: ${e.message}`);
    }
    assert.equal(result.length, zero.length, `project zero input length`);
    for (let i = 0; i < result.length; i++) {
      assert.ok(isFinite(result[i]), `project zero input finite at ${i}`);
    }
  }
}

function testExtremeValues() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const extreme = alloc(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    const pi = i * 4;
    extreme[pi] = 0;
    extreme[pi + 1] = 1e6;
    extreme[pi + 2] = -1e6;
    extreme[pi + 3] = 1;
  }
  const effects = ['bloom', 'toneMap', 'vignette', 'chromaticAberration', 'sharpening'];
  for (const name of effects) {
    pp.clear();
    pp.add({ name, enabled: true, params: {} });
    let result;
    try {
      result = pp.apply(extreme, w, h, 0);
    } catch (e) {
      assert.fail(`project throws on extreme: ${e.message}`);
    }
    assert.equal(result.length, extreme.length, `project extreme length`);
    for (let i = 0; i < result.length; i++) {
      assert.ok(isFinite(result[i]), `project extreme finite at ${i}`);
    }
  }
}

function testInvalidParameters() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  // Bloom with invalid params
  pp.clear();
  pp.add({ name: 'bloom', enabled: true, params: { threshold: -1, intensity: NaN, radius: -5, mode: 'invalid' } });
  const bloomR = pp.apply(src, w, h, 0);
  assert.equal(bloomR.length, src.length, 'Invalid bloom params handled');
  // ToneMap with invalid params
  pp.clear();
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'nonexistent', exposure: -1, whitePoint: 0 } });
  const toneR = pp.apply(src, w, h, 0);
  assert.equal(toneR.length, src.length, 'Invalid tonemap handled');
  // Vignette with invalid params
  pp.clear();
  pp.add({ name: 'vignette', enabled: true, params: { innerRadius: -5, outerRadius: 0, feather: -1 } });
  const vigR = pp.apply(src, w, h, 0);
  assert.equal(vigR.length, src.length, 'Invalid vignette handled');
}

function testNullAuxBuffers() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.setDepthBuffer(null);
  pp.setVelocityBuffer(null);
  pp.setNormalBuffer(null);
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces' } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Null aux buffers handled');
}

// ─── DoF / Motion Blur / TAA Tests (null-safe) ──────────────────────────────

function testDOFNullDepth() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.setDepthBuffer(null);
  pp.add({ name: 'dof', enabled: true, params: {} });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'DoF with null depth');
}

function testDOFWithDepth() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const depth = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) depth[i] = 5;
  pp.setDepthBuffer(depth);
  pp.add({ name: 'dof', enabled: true, params: { focalDistance: 5, aperture: 0.15, maxBlurRadius: 4 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'DoF with depth buffer');
  assert.ok(isFinite(result[0]), 'DoF produces finite values');
}

function testDOFBokehShapes() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const depth = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) depth[i] = 2;
  pp.setDepthBuffer(depth);
  for (const shape of ['circle', 'hexagon', 'octagon']) {
    pp.clear();
    pp.add({ name: 'dof', enabled: true, params: { focalDistance: 5, aperture: 0.3, bokehShape: shape } });
    const result = pp.apply(src, w, h, 0);
    assert.equal(result.length, src.length, `DoF ${shape} shape`);
  }
}

function testMotionBlurNullVelocity() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.setVelocityBuffer(null);
  pp.add({ name: 'motionBlur', enabled: true, params: {} });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Motion blur with null velocity');
}

function testMotionBlurWithVelocity() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [1, 1, 1, 1]);
  const vel = new Float32Array(w * h * 2);
  for (let i = 0; i < w * h; i++) { vel[i * 2] = 0.5; vel[i * 2 + 1] = 0; }
  pp.setVelocityBuffer(vel);
  pp.add({ name: 'motionBlur', enabled: true, params: { samples: 4, maxLength: 8 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Motion blur with velocity');
}

function testTAANoHistory() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'taa', enabled: true, params: { feedback: 0.9, motionRejection: true } });
  const result1 = pp.apply(src, w, h, 0);
  assert.equal(result1.length, src.length, 'TAA first frame');
  const result2 = pp.apply(src, w, h, 1);
  assert.equal(result2.length, src.length, 'TAA second frame');
  assert.ok(isFinite(result2[0]), 'TAA second frame finite');
}

function testTAADifferentResolutions() {
  const pp = new VENGIANCE_PostProcess();
  const w1 = 4, h1 = 4;
  const w2 = 8, h2 = 8;
  const src1 = makeGradientImage(w1, h1);
  const src2 = makeGradientImage(w2, h2);
  pp.add({ name: 'taa', enabled: true, params: {} });
  pp.apply(src1, w1, h1, 0);
  const result2 = pp.apply(src2, w2, h2, 0);
  assert.equal(result2.length, src2.length, 'TAA resets on resolution change');
}

// ─── SSAO / SSR Tests (null-safe) ───────────────────────────────────────────

function testSSAONullBuffers() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.setDepthBuffer(null);
  pp.setNormalBuffer(null);
  pp.add({ name: 'ssao', enabled: true, params: {} });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'SSAO with null buffers');
}

function testSSAOWitBuffers() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeTestImage(w, h, [0.5, 0.5, 0.5, 1]);
  const depth = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) depth[i] = 0.5 + (i / (w * h)) * 0.5;
  const normal = new Float32Array(w * h * 3);
  for (let i = 0; i < w * h; i++) { normal[i * 3] = 0; normal[i * 3 + 1] = 1; normal[i * 3 + 2] = 0; }
  pp.setDepthBuffer(depth);
  pp.setNormalBuffer(normal);
  pp.add({ name: 'ssao', enabled: true, params: { radius: 2, bias: 0.01, power: 1.5, samples: 8 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'SSAO with depth/normal');
  assert.ok(isFinite(result[0]), 'SSAO produces finite');
}

function testSSRNullBuffers() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.setDepthBuffer(null);
  pp.setNormalBuffer(null);
  pp.add({ name: 'ssr', enabled: true, params: {} });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'SSR with null buffers');
}

// ─── FXAA Tests ─────────────────────────────────────────────────────────────

function testFXAA() {
  const pp = new VENGIANCE_PostProcess();
  const w = 8, h = 8;
  const src = makeGradientImage(w, h);
  pp.add({ name: 'fxaa', enabled: true, params: { subpixelQuality: 0.75, edgeThreshold: 0.166 } });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'FXAA preserves size');
  assert.ok(isFinite(result[0]), 'FXAA finite');
}

// ─── Color Grading Tests ────────────────────────────────────────────────────

function testColorGradingLiftGammaGain() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.add({
    name: 'colorGrading',
    enabled: true,
    params: { lift: [0.05, 0, 0], gamma: [1, 1, 1], gain: [1.5, 1, 0.5], contrast: 1, saturation: 1 }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Lift/gamma/gain preserves size');
  assert.ok(isFinite(result[0]), 'Lift/gamma/gain finite');
}

function testColorGradingShadowsMidtonesHighlights() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.add({
    name: 'colorGrading',
    enabled: true,
    params: {
      shadows: [0.1, 0, 0], midtones: [0, 0.1, 0], highlights: [0, 0, 0.1],
      contrast: 1, saturation: 1,
    }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'SMH wheels preserve size');
}

function testColorGradingSaturationContrast() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  pp.add({
    name: 'colorGrading',
    enabled: true,
    params: { contrast: 1.5, saturation: 0.5, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1] }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Saturation/contrast preserves size');
}

function testColorGradingCurves() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const curve = [0, 0.2, 0.4, 0.6, 0.8, 1.0];
  pp.add({
    name: 'colorGrading',
    enabled: true,
    params: {
      rgbCurves: { r: curve, g: curve, b: curve },
      lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1],
      contrast: 1, saturation: 1,
    }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'RGB curves preserve size');
}

function testLUTIdentity() {
  const pp = new VENGIANCE_PostProcess();
  const lutSize = 32; // Must match hardcoded lutSize in _colorGrading
  const lutData = new Array(lutSize * lutSize * lutSize);
  for (let b = 0; b < lutSize; b++) {
    for (let g = 0; g < lutSize; g++) {
      for (let r = 0; r < lutSize; r++) {
        const idx = (b * lutSize + g) * lutSize + r;
        lutData[idx] = [r / (lutSize - 1), g / (lutSize - 1), b / (lutSize - 1)];
      }
    }
  }
  pp.setLUT(lutData, lutSize);
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  // Convert input to 0-255 for comparison since apply() returns Uint8Array
  const srcU8 = new Uint8Array(src.length);
  for (let i = 0; i < src.length; i++) srcU8[i] = Math.round(clamp(src[i]) * 255);
  pp.add({ name: 'colorGrading', enabled: true, params: { lut: true, lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1], contrast: 1, saturation: 1 } });
  const result = pp.apply(src, w, h, 0);
  // Identity LUT should produce output close to input (within error due to quantization & interpolation)
  for (let i = 0; i < w * h; i++) {
    const pi = i * 4;
    const err = Math.abs(result[pi] - srcU8[pi]);
    assert.ok(err <= 20, `LUT identity R at ${i}: ${result[pi]} ≈ ${srcU8[pi]} (err=${err})`);
    const errG = Math.abs(result[pi + 1] - srcU8[pi + 1]);
    assert.ok(errG <= 20, `LUT identity G at ${i}: ${result[pi+1]} ≈ ${srcU8[pi+1]} (err=${errG})`);
  }
}

function testHueVsHue() {
  const pp = new VENGIANCE_PostProcess();
  const w = 4, h = 4;
  const src = makeGradientImage(w, h);
  const curve = [0, 0.05, 0, -0.05, 0];
  pp.add({
    name: 'colorGrading',
    enabled: true,
    params: {
      hueVsHue: curve,
      lift: [0, 0, 0], gamma: [1, 1, 1], gain: [1, 1, 1],
      contrast: 1, saturation: 1,
    }
  });
  const result = pp.apply(src, w, h, 0);
  assert.equal(result.length, src.length, 'Hue vs hue preserves size');
}

// ─── Clone / Serialization Tests ────────────────────────────────────────────

function testClone() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.8, threshold: 0.5 } });
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'filmic', exposure: 1.2 } });
  const c = pp.clone();
  assert.equal(c.stack.length, pp.stack.length, 'Clone same length');
  assert.equal(c.stack[0].name, 'bloom', 'Clone preserves names');
  assert.equal(c.stack[0].params.intensity, 0.8, 'Clone preserves params');
  c.stack[0].params.intensity = 0.5;
  assert.equal(pp.stack[0].params.intensity, 0.8, 'Clone deep copy params');
}

function testCloneHistory() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'taa', enabled: true, params: { feedback: 0.9 } });
  const w = 2, h = 2;
  const src = makeGradientImage(w, h);
  pp.apply(src, w, h, 0); // fills TAA history
  const c = pp.clone();
  assert.ok(c._history !== null, 'Clone preserves TAA history');
  assert.equal(c._histW, w, 'Clone preserves histW');
  assert.equal(c._histH, h, 'Clone preserves histH');
}

function testToJSON() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.5, threshold: 0.7 } });
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces' } });
  const json = pp.toJSON();
  assert.ok(json.stack, 'JSON has stack');
  assert.equal(json.stack.length, 2, 'JSON stack length');
  assert.equal(json.stack[0].name, 'bloom', 'JSON name');
  assert.equal(json.stack[1].params.type, 'aces', 'JSON params');
}

function testFromJSON() {
  const pp = new VENGIANCE_PostProcess();
  const json = {
    stack: [
      { name: 'bloom', enabled: true, params: { intensity: 0.5 } },
      { name: 'toneMap', enabled: true, params: { type: 'klassik' } },
    ]
  };
  pp.fromJSON(json);
  assert.equal(pp.stack.length, 2, 'fromJSON length');
  assert.equal(pp.stack[0].name, 'bloom', 'fromJSON name');
  assert.equal(pp.stack[1].params.type, 'klassik', 'fromJSON params');
}

function testToJSONFromJSONRoundTrip() {
  const pp = new VENGIANCE_PostProcess();
  pp.add({ name: 'bloom', enabled: true, params: { intensity: 0.5, threshold: 0.7 } });
  pp.add({ name: 'toneMap', enabled: true, params: { type: 'aces', exposure: 1.2 } });
  pp.add({ name: 'vignette', enabled: false, params: { innerRadius: 0.3 } });
  const json = pp.toJSON();
  const pp2 = new VENGIANCE_PostProcess();
  pp2.fromJSON(json);
  assert.equal(pp2.stack.length, 3, 'Round-trip length');
  assert.deepEqual(pp2.stack[0].params, pp.stack[0].params, 'Round-trip params');
  assert.equal(pp2.stack[2].enabled, false, 'Round-trip enabled flag');
}

// ─── Run All Suites ─────────────────────────────────────────────────────────

runSuite('Post-Process — Stack Management', [
  { name: 'add effect to stack', fn: testAddEffect },
  { name: 'remove effect from stack', fn: testRemoveEffect },
  { name: 'get effect by name', fn: testGetEffect },
  { name: 'clear resets stack', fn: testClear },
]);

runSuite('Post-Process — Bloom', [
  { name: 'bloom kawase mode', fn: testBloomPreservesSize },
  { name: 'bloom gaussian mode', fn: testBloomGaussianMode },
  { name: 'adaptive bloom', fn: testAdaptiveBloom },
  { name: 'bloom with high threshold (no bloom)', fn: testBloomNoThreshold },
]);

runSuite('Post-Process — Tone Mapping', [
  { name: 'all 6 tone mappers produce valid output', fn: testToneMapChain },
  { name: 'tone map with exposure', fn: testToneMapExposure },
  { name: 'tone map with white point', fn: testToneMapWhitePoint },
]);

runSuite('Post-Process — Vignette & Sharpening', [
  { name: 'vignette darkens corners', fn: testVignetteDefault },
  { name: 'vignette with custom params', fn: testVignetteCustomParams },
  { name: 'CAS sharpening', fn: testSharpeningCAS },
  { name: 'Unsharp mask', fn: testSharpeningUnsharp },
]);

runSuite('Post-Process — Chromatic Aberration & Film Grain', [
  { name: 'radial chromatic aberration', fn: testChromaticAberration },
  { name: 'non-radial chromatic aberration', fn: testChromaticAberrationNonRadial },
  { name: 'film grain produces valid output', fn: testFilmGrain },
  { name: 'FXAA anti-aliasing', fn: testFXAA },
]);

runSuite('Post-Process — Effect Chaining', [
  { name: 'chained effects preserve size', fn: testEffectChaining },
  { name: 'disabled effects pass through', fn: testDisableEffect },
  { name: 'effects apply in insertion order', fn: testEffectOrder },
]);

runSuite('Post-Process — Presets', [
  { name: 'default stack has correct effects', fn: testDefaultStack },
  { name: 'performance stack compact', fn: testPerformanceStack },
  { name: 'cinematic stack has DoF and grain', fn: testCinematicStack },
  { name: 'game stack has SSAO and motion blur', fn: testGameStack },
  { name: 'all preset stacks produce valid output', fn: testAllPresetsApply },
]);

runSuite('Post-Process — Edge Cases', [
  { name: 'all effects handle zero input', fn: testZeroInput },
  { name: 'effects handle extreme values', fn: testExtremeValues },
  { name: 'invalid parameters handled gracefully', fn: testInvalidParameters },
  { name: 'null auxiliary buffers handled', fn: testNullAuxBuffers },
]);

runSuite('Post-Process — Depth of Field', [
  { name: 'DoF with null depth buffer', fn: testDOFNullDepth },
  { name: 'DoF with depth buffer', fn: testDOFWithDepth },
  { name: 'DoF bokeh shapes (circle/hexagon/octagon)', fn: testDOFBokehShapes },
]);

runSuite('Post-Process — Motion Blur & TAA', [
  { name: 'motion blur null velocity passthrough', fn: testMotionBlurNullVelocity },
  { name: 'motion blur with velocity', fn: testMotionBlurWithVelocity },
  { name: 'TAA first and second frames', fn: testTAANoHistory },
  { name: 'TAA handles resolution change', fn: testTAADifferentResolutions },
]);

runSuite('Post-Process — SSAO & SSR', [
  { name: 'SSAO null depth/normal passthrough', fn: testSSAONullBuffers },
  { name: 'SSAO with depth and normal buffers', fn: testSSAOWitBuffers },
  { name: 'SSR null depth/normal passthrough', fn: testSSRNullBuffers },
]);

runSuite('Post-Process — Color Grading', [
  { name: 'lift/gamma/gain correction', fn: testColorGradingLiftGammaGain },
  { name: 'shadows/midtones/highlights wheels', fn: testColorGradingShadowsMidtonesHighlights },
  { name: 'saturation and contrast', fn: testColorGradingSaturationContrast },
  { name: 'RGB curves', fn: testColorGradingCurves },
  { name: 'identity LUT round-trip', fn: testLUTIdentity },
  { name: 'hue vs hue curve', fn: testHueVsHue },
]);

runSuite('Post-Process — Serialization', [
  { name: 'clone creates deep copy', fn: testClone },
  { name: 'clone preserves TAA history', fn: testCloneHistory },
  { name: 'toJSON exports stack', fn: testToJSON },
  { name: 'fromJSON restores stack', fn: testFromJSON },
  { name: 'toJSON/fromJSON round-trip', fn: testToJSONFromJSONRoundTrip },
]);
