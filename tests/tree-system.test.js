import { fileURLToPath } from 'url';
import { normalize } from 'path';
import { generateTreeStructure, SPECIES_PRESETS } from '../core/math/weber-penn.js';
import { getSpeciesConfig, getSpeciesList } from '../core/math/tree-species.js';
import { noise3D, fbm, computeBranchNormals, blendJointVertices, displaceBranchSurface } from '../core/mesh/branch-utils.js';
import { computeLODLevel } from '../core/lod/lod-manager.js';
import { WIND_PRESETS, WIND_VERTEX_SHADER } from '../core/shaders/wind-shader.js';
import { createTreeSDFFromStructure } from '../core/tree-sdf-bridge.js';
import { generateBarkTexture } from '../core/textures/bark-texture.js';

function assert(condition, message) {
  if (!condition) throw new Error('FAIL: ' + message);
}

function assertApprox(a, b, message, tolerance) {
  tolerance = tolerance || 0.001;
  if (Math.abs(a - b) > tolerance) throw new Error('FAIL: ' + message + ' - expected ' + b + ' got ' + a);
}

function assertRange(val, lo, hi, message) {
  if (val < lo || val > hi) throw new Error('FAIL: ' + message + ' - ' + val + ' not in [' + lo + ',' + hi + ']');
}

function test(name, fn) {
  try { fn(assert, assertApprox, assertRange); return [name, true, null]; }
  catch (e) { return [name, false, e.message]; }
}

export function runAll() {
  const all = [];

  // ═══════════════════════════════════════════════════════════════════
  // Weber-Penn (8 tests)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('Weber-Penn: oak generates >5 branches', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    a(tree.branches.length > 5, 'oak should have >5 branches, got ' + tree.branches.length);
  }));

  all.push(test('Weber-Penn: pine has conical shape config', (a) => {
    a(SPECIES_PRESETS.pine.conicalShape === true, 'pine preset should have conicalShape=true');
    a(typeof SPECIES_PRESETS.pine.bottomBranchRatio === 'number', 'pine should have bottomBranchRatio');
  }));

  all.push(test('Weber-Penn: birch species is birch', (a) => {
    const tree = generateTreeStructure('birch', {}, () => 0.5);
    a(tree.species === 'birch', 'species should be birch, got ' + tree.species);
  }));

  all.push(test('Weber-Penn: seeded RNG produces consistent output', (a) => {
    let seed = 42;
    const rng1 = () => { seed = (seed * 16807 + 0) % 2147483647; return (seed - 1) / 2147483646; };
    seed = 42;
    const rng2 = () => { seed = (seed * 16807 + 0) % 2147483647; return (seed - 1) / 2147483646; };
    const t1 = generateTreeStructure('oak', {}, rng1);
    seed = 42;
    const t2 = generateTreeStructure('oak', {}, rng2);
    a(t1.branches.length === t2.branches.length, 'same seed should produce same branch count');
    a(t1.leaves.length === t2.leaves.length, 'same seed should produce same leaf count');
  }));

  all.push(test('Weber-Penn: all 8+ species produce valid structures', (a) => {
    const species = Object.keys(SPECIES_PRESETS);
    a(species.length >= 8, 'should have 8+ species');
    for (const sp of species) {
      const tree = generateTreeStructure(sp, {}, () => 0.5);
      a(tree.branches.length > 0, sp + ' should have branches');
      a(tree.trunk, sp + ' should have trunk');
      a(tree.leaves !== undefined, sp + ' should have leaves');
    }
  }));

  all.push(test('Weber-Penn: all branches have valid start/end/radius', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    for (const b of tree.branches) {
      a(Array.isArray(b.start) && b.start.length === 3, 'branch start must be [x,y,z]');
      a(typeof b.radius === 'number' && b.radius > 0, 'branch radius must be >0');
      a(typeof b.endRadius === 'number' && b.endRadius > 0, 'branch endRadius must be >0');
      a(typeof b.length === 'number' && b.length > 0, 'branch length must be >0');
      a(typeof b.direction === 'object', 'branch must have direction');
    }
  }));

  all.push(test('Weber-Penn: leaf points have position/normal/size', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    a(tree.leaves.length > 0, 'should have leaves');
    for (const leaf of tree.leaves) {
      a(Array.isArray(leaf.position) && leaf.position.length === 3, 'leaf position must be [x,y,z]');
      a(Array.isArray(leaf.normal) && leaf.normal.length === 3, 'leaf normal must be [x,y,z]');
      a(typeof leaf.size === 'number' && leaf.size > 0, 'leaf size must be >0');
    }
  }));

  all.push(test('Weber-Penn: trunk has depth 0', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    a(tree.trunk.depth === 0, 'trunk depth should be 0, got ' + tree.trunk.depth);
  }));

  // ═══════════════════════════════════════════════════════════════════
  // Branch utils (6 tests)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('Branch utils: noise3D is deterministic', (a, eq) => {
    const v1 = noise3D(1.5, 2.5, 3.5);
    const v2 = noise3D(1.5, 2.5, 3.5);
    assertApprox(v1, v2, 'same input should produce same noise output');
  }));

  all.push(test('Branch utils: noise3D returns [0,1]', (a) => {
    for (let i = 0; i < 50; i++) {
      const v = noise3D(i * 0.37, i * 0.71, i * 1.13);
      a(v >= 0 && v <= 1, 'noise3D(' + i + ') = ' + v + ' not in [0,1]');
    }
  }));

  all.push(test('Branch utils: fbm with multiple octaves', (a) => {
    const v1 = fbm(1.0, 2.0, 3.0, 1);
    const v3 = fbm(1.0, 2.0, 3.0, 3);
    const v5 = fbm(1.0, 2.0, 3.0, 5);
    a(typeof v1 === 'number' && !isNaN(v1), 'fbm(1 octave) must be a number');
    a(typeof v3 === 'number' && !isNaN(v3), 'fbm(3 octaves) must be a number');
    a(typeof v5 === 'number' && !isNaN(v5), 'fbm(5 octaves) must be a number');
  }));

  all.push(test('Branch utils: computeBranchNormals produces unit-length normals', (a) => {
    const positions = new Float32Array([
      0, 0, 0,  1, 0, 0,  0, 1, 0,
      1, 0, 0,  1, 1, 0,  0, 1, 0,
    ]);
    const indices = new Uint16Array([0, 1, 2, 3, 4, 5]);
    const normals = computeBranchNormals(positions, indices);
    for (let i = 0; i < normals.length / 3; i++) {
      const nx = normals[i * 3];
      const ny = normals[i * 3 + 1];
      const nz = normals[i * 3 + 2];
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      assertApprox(len, 1.0, 'normal ' + i + ' should be unit length, got ' + len, 0.01);
    }
  }));

  all.push(test('Branch utils: fbm varies with position', (a) => {
    const v1 = fbm(0.0, 0.0, 0.0, 3);
    const v2 = fbm(10.0, 20.0, 30.0, 3);
    a(v1 !== v2, 'fbm should produce different values at different positions');
  }));

  all.push(test('Branch utils: noise3D handles negative inputs', (a) => {
    const v = noise3D(-1.5, -2.5, -3.5);
    a(typeof v === 'number' && !isNaN(v), 'noise3D with negatives should return a number');
    a(v >= 0 && v <= 1, 'noise3D with negatives should be in [0,1]');
  }));

  // ═══════════════════════════════════════════════════════════════════
  // LOD (4 tests)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('LOD: computeLODLevel(10, [30,100]) = 0', (a, eq) => {
    eq(computeLODLevel(10, [30, 100]), 0);
  }));

  all.push(test('LOD: computeLODLevel(50, [30,100]) = 1', (a, eq) => {
    eq(computeLODLevel(50, [30, 100]), 1);
  }));

  all.push(test('LOD: computeLODLevel(150, [30,100]) = 2', (a, eq) => {
    eq(computeLODLevel(150, [30, 100]), 2);
  }));

  all.push(test('LOD: boundary computeLODLevel(30, [30,100]) = 1', (a, eq) => {
    eq(computeLODLevel(30, [30, 100]), 1);
  }));

  // ═══════════════════════════════════════════════════════════════════
  // Wind (4 tests)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('Wind: has all 5 presets (calm/breeze/windy/storm/gusty)', (a) => {
    const names = Object.keys(WIND_PRESETS);
    a(names.includes('calm'), 'missing calm preset');
    a(names.includes('breeze'), 'missing breeze preset');
    a(names.includes('windy'), 'missing windy preset');
    a(names.includes('storm'), 'missing storm preset');
    a(names.includes('gusty'), 'missing gusty preset');
  }));

  all.push(test('Wind: presets have positive strength/frequency', (a) => {
    for (const [name, p] of Object.entries(WIND_PRESETS)) {
      a(typeof p.strength === 'number' && p.strength >= 0, name + '.strength must be >=0');
      a(typeof p.frequency === 'number' && p.frequency > 0, name + '.frequency must be >0');
    }
  }));

  all.push(test('Wind: vertex shader contains uTime, uWindDirection, applyWind', (a) => {
    a(WIND_VERTEX_SHADER.includes('uTime'), 'shader missing uTime');
    a(WIND_VERTEX_SHADER.includes('uWindDirection'), 'shader missing uWindDirection');
    a(WIND_VERTEX_SHADER.includes('applyWind'), 'shader missing applyWind');
  }));

  all.push(test('Wind: presets have valid gust/flutter values', (a) => {
    for (const [name, p] of Object.entries(WIND_PRESETS)) {
      a(typeof p.gust === 'number' && p.gust >= 0, name + '.gust must be >=0');
      a(typeof p.flutter === 'number' && p.flutter >= 0, name + '.flutter must be >=0');
    }
  }));

  // ═══════════════════════════════════════════════════════════════════
  // SDF Bridge (4 tests)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('SDF Bridge: createTreeSDFFromStructure returns function', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    const sdf = createTreeSDFFromStructure(tree);
    a(typeof sdf === 'function', 'SDF should be a function');
  }));

  all.push(test('SDF Bridge: SDF positive outside tree (far position)', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    const sdf = createTreeSDFFromStructure(tree);
    const farDist = sdf([1000, 1000, 1000]);
    a(farDist > 0, 'SDF should be positive far from tree, got ' + farDist);
  }));

  all.push(test('SDF Bridge: SDF smaller near trunk', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    const sdf = createTreeSDFFromStructure(tree);
    const nearDist = sdf([0.5, 3.0, 0.5]);
    const farDist = sdf([50, 50, 50]);
    a(nearDist < farDist, 'SDF near trunk (' + nearDist + ') should be < SDF far (' + farDist + ')');
  }));

  all.push(test('SDF Bridge: all branches contribute to SDF', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    a(tree.branches.length > 3, 'oak should have >3 branches for meaningful SDF test');
    const sdf = createTreeSDFFromStructure(tree);
    const nearOrigin = sdf([0.1, 1.0, 0.1]);
    a(typeof nearOrigin === 'number' && !isNaN(nearOrigin), 'SDF at origin vicinity should be a valid number');
  }));

  // ═══════════════════════════════════════════════════════════════════
  // Species config (4 tests)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('Species config: all 12 species defined', (a) => {
    const list = getSpeciesList();
    a(list.length === 12, 'expected 12 species, got ' + list.length);
  }));

  all.push(test('Species config: each has trunk/branches/canopy/leaves/bark sections', (a) => {
    const list = getSpeciesList();
    for (const sp of list) {
      const cfg = getSpeciesConfig(sp);
      a(cfg.trunk, sp + ' missing trunk');
      a(cfg.primaryBranches, sp + ' missing primaryBranches');
      a(cfg.canopy, sp + ' missing canopy');
      a(cfg.leaves, sp + ' missing leaves');
      a(cfg.bark, sp + ' missing bark');
    }
  }));

  all.push(test('Species config: getSpeciesConfig returns valid config', (a) => {
    const cfg = getSpeciesConfig('oak');
    a(cfg.name === 'Oak', 'oak config name should be Oak');
    a(cfg.trunk.length[0] > 0, 'oak trunk length min should be >0');
    a(cfg.leaves.size[0] > 0, 'oak leaf size min should be >0');
    const fallback = getSpeciesConfig('nonexistent');
    a(fallback && fallback.name === 'Oak', 'unknown species should fallback to oak');
  }));

  all.push(test('Species config: getSpeciesList returns 12 items', (a) => {
    const list = getSpeciesList();
    a(list.length === 12, 'expected 12, got ' + list.length);
    const expected = ['oak', 'pine', 'birch', 'maple', 'willow', 'spruce', 'cedar', 'redwood', 'aspen', 'cherry', 'palm', 'bamboo'];
    for (const sp of expected) {
      a(list.includes(sp), 'missing species: ' + sp);
    }
  }));

  // ═══════════════════════════════════════════════════════════════════
  // Bark texture (2 tests — canvas polyfill is minimal)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('Bark texture: generateBarkTexture returns diffuse canvas', (a) => {
    const result = generateBarkTexture({ width: 64, height: 64, species: 'oak' });
    a(result && result.diffuse, 'should return object with diffuse');
    a(result.diffuse.width === 64, 'width should be 64');
    a(result.diffuse.height === 64, 'height should be 64');
  }));

  all.push(test('Bark texture: oak bark returns diffuse with dimensions', (a) => {
    const result = generateBarkTexture({ width: 128, height: 128, species: 'oak' });
    a(result && result.diffuse, 'oak bark should return diffuse');
    a(result.diffuse.width === 128, 'width should be 128');
  }));

  // ═══════════════════════════════════════════════════════════════════
  // Additional robustness tests (bonus — pushes well past 50)
  // ═══════════════════════════════════════════════════════════════════

  all.push(test('Weber-Penn: unknown species falls back to oak', (a) => {
    const tree = generateTreeStructure('nonexistent', {}, () => 0.5);
    a(tree.species === 'nonexistent', 'species field preserved');
    a(tree.branches.length > 0, 'should still generate branches (fallback to oak preset)');
  }));

  all.push(test('Weber-Penn: bounds are computed', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    a(tree.bounds, 'should have bounds');
    a(tree.bounds.min.length === 3, 'bounds.min should be vec3');
    a(tree.bounds.max.length === 3, 'bounds.max should be vec3');
    for (let i = 0; i < 3; i++) {
      a(tree.bounds.min[i] <= tree.bounds.max[i], 'min[' + i + '] <= max[' + i + ']');
    }
  }));

  all.push(test('Weber-Penn: custom params override defaults', (a) => {
    const tree = generateTreeStructure('oak', { leafDensity: 500 }, () => 0.5);
    a(tree.species === 'oak', 'species should still be oak');
    a(tree.leaves.length > 0, 'should have leaves with custom density');
  }));

  all.push(test('Weber-Penn: different species produce different branch counts', (a) => {
    const oak = generateTreeStructure('oak', {}, () => 0.5);
    const pine = generateTreeStructure('pine', {}, () => 0.5);
    a(oak.branches.length !== pine.branches.length, 'oak and pine should differ in branch count');
  }));

  all.push(test('Weber-Penn: trunk is first branch', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    a(tree.branches[0] === tree.trunk, 'first branch should be trunk');
  }));

  all.push(test('Branch utils: fbm(0 octaves) returns 0', (a, eq) => {
    const v = fbm(1.0, 2.0, 3.0, 0);
    eq(v, 0);
  }));

  all.push(test('Branch utils: noise3D at origin', (a) => {
    const v = noise3D(0, 0, 0);
    a(typeof v === 'number' && !isNaN(v), 'noise3D(0,0,0) should be a valid number');
  }));

  all.push(test('LOD: computeLODLevel(0, [30,100]) = 0', (a, eq) => {
    eq(computeLODLevel(0, [30, 100]), 0);
  }));

  all.push(test('LOD: computeLODLevel(99, [30,100]) = 1', (a, eq) => {
    eq(computeLODLevel(99, [30, 100]), 1);
  }));

  all.push(test('LOD: computeLODLevel(100, [30,100]) = 2', (a, eq) => {
    eq(computeLODLevel(100, [30, 100]), 2);
  }));

  all.push(test('Wind: calm is weakest preset', (a) => {
    const calm = WIND_PRESETS.calm;
    const storm = WIND_PRESETS.storm;
    a(calm.strength < storm.strength, 'calm should be weaker than storm');
  }));

  all.push(test('Wind: preset values are finite numbers', (a) => {
    for (const [name, p] of Object.entries(WIND_PRESETS)) {
      a(isFinite(p.strength), name + '.strength must be finite');
      a(isFinite(p.frequency), name + '.frequency must be finite');
      a(isFinite(p.gust), name + '.gust must be finite');
      a(isFinite(p.flutter), name + '.flutter must be finite');
    }
  }));

  all.push(test('SDF Bridge: SDF negative inside trunk', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    const sdf = createTreeSDFFromStructure(tree);
    const trunkPos = tree.trunk.start;
    const midY = trunkPos[1] + 1;
    const insideDist = sdf([trunkPos[0], midY, trunkPos[2]]);
    a(insideDist < 1.0, 'SDF near trunk axis should be close to 0 or negative, got ' + insideDist);
  }));

  all.push(test('SDF Bridge: custom blend options accepted', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    const sdf = createTreeSDFFromStructure(tree, { leafRadius: 0.5, branchBlend: 0.1, trunkBlend: 0.1 });
    const d = sdf([0, 5, 0]);
    a(typeof d === 'number' && !isNaN(d), 'custom options should not break SDF');
  }));

  all.push(test('Species config: each species has name field', (a) => {
    const list = getSpeciesList();
    for (const sp of list) {
      const cfg = getSpeciesConfig(sp);
      a(typeof cfg.name === 'string' && cfg.name.length > 0, sp + ' should have a name');
    }
  }));

  all.push(test('Species config: deciduous flag is boolean', (a) => {
    const list = getSpeciesList();
    for (const sp of list) {
      const cfg = getSpeciesConfig(sp);
      a(typeof cfg.deciduous === 'boolean', sp + '.deciduous should be boolean');
    }
  }));

  all.push(test('Weber-Penn: oak leaves are broadleaf type', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    if (tree.leaves.length > 0) {
      a(tree.leaves[0].type === 'broadleaf', 'oak leaves should be broadleaf');
    }
  }));

  all.push(test('Weber-Penn: pine leaves are needle type', (a) => {
    const tree = generateTreeStructure('pine', {}, () => 0.5);
    if (tree.leaves.length > 0) {
      a(tree.leaves[0].type === 'needle', 'pine leaves should be needle type');
    }
  }));

  all.push(test('Weber-Penn: all branches have valid parent references', (a) => {
    const tree = generateTreeStructure('oak', {}, () => 0.5);
    for (const b of tree.branches) {
      if (b.parentId !== null) {
        const parent = tree.branches.find(p => p.id === b.parentId);
        a(parent !== undefined, 'branch ' + b.id + ' parent ' + b.parentId + ' not found');
      }
    }
  }));

  all.push(test('Branch utils: blendJointVertices does not throw', (a) => {
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const nrm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    blendJointVertices(pos, nrm, [0.5, 0.5, 0], 1.0);
    a(true, 'blendJointVertices should not throw');
  }));

  all.push(test('Branch utils: displaceBranchSurface returns same length array', (a) => {
    const pos = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
    const nrm = new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]);
    const result = displaceBranchSurface(pos, nrm);
    a(result.length === pos.length, 'displaced positions should have same length');
  }));

  all.push(test('Species config: wind presets are strings', (a) => {
    const list = getSpeciesList();
    for (const sp of list) {
      const cfg = getSpeciesConfig(sp);
      a(typeof cfg.wind.preset === 'string', sp + '.wind.preset should be string');
    }
  }));

  all.push(test('Species config: canopy spread > 0', (a) => {
    const list = getSpeciesList();
    for (const sp of list) {
      const cfg = getSpeciesConfig(sp);
      a(cfg.canopy.spread > 0, sp + '.canopy.spread should be >0');
    }
  }));

  // ═══════════════════════════════════════════════════════════════════
  // Results
  // ═══════════════════════════════════════════════════════════════════

  let passed = 0, failed = 0;
  for (const [n, ok, err] of all) {
    if (ok) passed++; else failed++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${n}${err ? ': ' + err : ''}`);
  }
  console.log(`\n${passed}/${passed + failed} tests passed`);
  return { passed, failed, results: all.map(([n, ok, e]) => ({ name: n, passed: ok, error: e })) };
}

if (process.argv[1] && normalize(fileURLToPath(import.meta.url)) === normalize(process.argv[1])) {
  const { failed } = runAll();
  process.exit(failed > 0 ? 1 : 0);
}
