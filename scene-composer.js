import { Scene, SceneNode } from './core/scene.js';
import { createPerlin } from './core/noise.js';
import { buildHeightField } from './core/height-field.js';
import { V } from './core/math.js';
import { SunLight, SkyLight, PointLight } from './core/lighting.js';
import { Material } from './core/material.js';
import { proceduralTexture } from './core/material.js';
import { WindSimulation } from './physics/wind.js';
import { GRASS_TEMPLATES, generateGrassField } from './assets/grass.js';
import { ROCK_TEMPLATES, generateRock, scatterRocks } from './assets/rocks.js';
import { rockSDF } from './assets/rocks.js';
import { createAnimal, animateAnimal } from './assets/animals.js';
import { ParticleSystem } from './assets/particles.js';

// ── Local asset helpers (self-contained; does not depend on missing named
//    exports from assets/trees.js, assets/sky.js, assets/terrain.js,
//    assets/water.js). Each resolves from a simple config so composeScene is
//    importable and renderable in any Node ESM environment.

const LOCAL_TREE_SPECIES = {
  oak:      { height: 5.2, radius: 0.28, canopy: 2.6, leaf: [0.10, 0.34, 0.12] },
  pine:     { height: 6.0, radius: 0.22, canopy: 2.0, leaf: [0.08, 0.24, 0.10] },
  birch:    { height: 5.0, radius: 0.16, canopy: 1.6, leaf: [0.22, 0.38, 0.14] },
  willow:   { height: 4.4, radius: 0.20, canopy: 2.8, leaf: [0.12, 0.30, 0.10] },
  palm:     { height: 5.8, radius: 0.18, canopy: 2.2, leaf: [0.14, 0.32, 0.12] },
  banyan:   { height: 5.5, radius: 0.34, canopy: 3.2, leaf: [0.09, 0.30, 0.11] },
  neem:     { height: 6.2, radius: 0.26, canopy: 2.4, leaf: [0.11, 0.30, 0.12] },
  peepal:   { height: 6.0, radius: 0.30, canopy: 2.6, leaf: [0.10, 0.29, 0.11] },
  cherry:   { height: 4.2, radius: 0.18, canopy: 2.3, leaf: [0.18, 0.36, 0.16] },
  cypress:  { height: 5.0, radius: 0.20, canopy: 1.4, leaf: [0.07, 0.22, 0.09] },
  baobab:   { height: 4.8, radius: 0.42, canopy: 2.4, leaf: [0.12, 0.30, 0.11] },
  maple:    { height: 4.6, radius: 0.22, canopy: 2.6, leaf: [0.16, 0.32, 0.12] },
  redwood:  { height: 7.0, radius: 0.30, canopy: 1.8, leaf: [0.08, 0.26, 0.10] },
};

function segDist(p, a, b) {
  const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]];
  const l2 = ab[0] * ab[0] + ab[1] * ab[1] + ab[2] * ab[2];
  if (l2 === 0) return V.len(ap);
  let t = (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / l2;
  t = Math.max(0, Math.min(1, t));
  return V.len([ap[0] - ab[0] * t, ap[1] - ab[1] * t, ap[2] - ab[2] * t]);
}

function generateTree(scene, species, params, rng) {
  const tpl = LOCAL_TREE_SPECIES[species] || LOCAL_TREE_SPECIES.oak;
  const height = (params && params.height) || tpl.height * (0.85 + (rng ? rng.next() : Math.random()) * 0.3);
  const radius = tpl.radius;
  const canopy = tpl.canopy;
  const canopyCenter = [0, height * 0.72 + canopy * 0.5, 0];
  const data = {
    trunk: { base: [0, 0, 0], top: [0, height, 0] },
    radius,
    canopy,
    canopyCenter,
    leaf: tpl.leaf,
  };
  const node = new SceneNode(`tree-${species}`, 'mesh');
  node.userData.treeData = data;
  return node;
}

function treeSDF(node, localPos, data) {
  if (!data) return Infinity;
  const trunkBase = data.trunk.base || [0, 0, 0];
  const trunkTop = data.trunk.top || [0, 4, 0];
  const trunkD = segDist(localPos, trunkBase, trunkTop) - data.radius;
  const canopyD = V.len([localPos[0] - data.canopyCenter[0], localPos[1] - data.canopyCenter[1], localPos[2] - data.canopyCenter[2]]) - data.canopy;
  return Math.min(trunkD, canopyD);
}

function treeMaterial(localPos, data) {
  if (!data) return { albedo: [0.1, 0.3, 0.12], roughness: 0.7, metallic: 0, emission: [0, 0, 0] };
  const trunkBase = data.trunk.base || [0, 0, 0];
  const isTrunk = localPos[1] < (data.trunk.top ? data.trunk.top[1] : 4) * 0.45;
  if (isTrunk) {
    return { albedo: [0.36, 0.23, 0.13], roughness: 0.85, metallic: 0, emission: [0, 0, 0] };
  }
  return { albedo: data.leaf || [0.1, 0.3, 0.12], roughness: 0.6, metallic: 0, subsurface: 0.3, foliage: true, emission: [0, 0, 0] };
}

function getSunDirection(skyCfg) {
  let tod = 14;
  if (typeof skyCfg === 'number') tod = skyCfg;
  else if (skyCfg && skyCfg.timeOfDay != null) tod = skyCfg.timeOfDay;
  const elev = Math.max(0.08, Math.sin(((tod - 6) / 24) * Math.PI * 2));
  const az = 0.6;
  return V.nrm([-az, elev, -0.4]);
}

function getSunColor(skyCfg) {
  let tod = 14;
  if (typeof skyCfg === 'number') tod = skyCfg;
  else if (skyCfg && skyCfg.timeOfDay != null) tod = skyCfg.timeOfDay;
  if (tod < 6 || tod > 19) return [0.55, 0.6, 0.85];
  if (tod < 7 || tod > 17) return [1.0, 0.8, 0.55];
  return [1.0, 0.96, 0.85];
}

function createWater(scene, cfg, rng) {
  const node = new SceneNode('water', 'mesh');
  node.userData.waterHeight = cfg && typeof cfg.height === 'number' ? cfg.height : 0;
  return { mesh: node };
}

const generateTerrain = null;

function poissonDiscSamples(xMin, xMax, zMin, zMax, radius, maxAttempts, rng) {
  const cellSize = radius / Math.SQRT2;
  const cols = Math.ceil((xMax - xMin) / cellSize);
  const rows = Math.ceil((zMax - zMin) / cellSize);
  const grid = new Array(cols * rows);
  const samples = [];
  function getCell(px, pz) {
    const c = Math.floor((px - xMin) / cellSize);
    const r = Math.floor((pz - zMin) / cellSize);
    return r * cols + c;
  }
  function valid(px, pz) {
    const c = Math.floor((px - xMin) / cellSize);
    const r = Math.floor((pz - zMin) / cellSize);
    for (let dr = -2; dr <= 2; dr++) {
      for (let dc = -2; dc <= 2; dc++) {
        const nr = r + dr, nc = c + dc;
        if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
        const idx = nr * cols + nc;
        const s = grid[idx];
        if (s && V.dist([px, 0, pz], [s[0], 0, s[2]]) < radius) return false;
      }
    }
    return true;
  }
  const first = [xMin + rng.next() * (xMax - xMin), 0, zMin + rng.next() * (zMax - zMin)];
  samples.push(first);
  grid[getCell(first[0], first[2])] = first;
  const active = [first];
  while (active.length > 0 && samples.length < maxAttempts * 10) {
    const idx = Math.floor(rng.next() * active.length);
    const p = active[idx];
    let found = false;
    for (let i = 0; i < maxAttempts; i++) {
      const a = rng.next() * Math.PI * 2;
      const d = radius + rng.next() * radius;
      const nx = p[0] + Math.cos(a) * d;
      const nz = p[2] + Math.sin(a) * d;
      if (nx < xMin || nx > xMax || nz < zMin || nz > zMax) continue;
      if (!valid(nx, nz)) continue;
      const ns = [nx, 0, nz];
      samples.push(ns);
      grid[getCell(nx, nz)] = ns;
      active.push(ns);
      found = true;
      break;
    }
    if (!found) active.splice(idx, 1);
  }
  return samples;
}

function sampleTerrainHeights(positions, heightFn) {
  for (const p of positions) {
    p[1] = heightFn(p[0], p[2]);
  }
  return positions;
}

export function composeScene(config, rng) {
  const scene = new Scene();
  const terrain = config.terrain || { type: 'hills', width: 100, depth: 100, heightScale: 8 };
  const skyCfg = config.sky || { preset: 'clear_day', timeOfDay: 14 };
  const perlin = createPerlin(config.seed || 42);

  const sunDir = getSunDirection ? getSunDirection(skyCfg) : [0.5, 0.8, 0.3];
  const sunCol = getSunColor ? getSunColor(skyCfg) : [1, 0.95, 0.8];

  const sunLight = new SunLight(sunDir, sunCol, (config.lighting && config.lighting.sunIntensity) || 1.2);
  scene.addLight(sunLight);
  const ambIntensity = (config.lighting && config.lighting.ambientIntensity) || 0.3;
  const skyLight = new SkyLight([0.4, 0.6, 1], ambIntensity);
  scene.addLight(skyLight);

  const wind = new WindSimulation(config.wind || { strength: 0.5, direction: 0 });
  scene.root.userData.wind = wind;

  const heightField = buildHeightField(perlin, terrain);
  const terrainNode = new SceneNode('terrain', 'mesh');
  terrainNode.position = [0, 0, 0];
  terrainNode.userData.terrainConfig = terrain;
  terrainNode.userData.getHeight = (x, z) => heightField.sample(x, z);
  if (generateTerrain) {
    generateTerrain(scene, terrainNode, terrain, perlin);
  }
  scene.root.addChild(terrainNode);

  const heightFn = (x, z) => heightField.sample(x, z);
  const terrainSDF = (pos) => {
    return pos[1] - heightFn(pos[0], pos[2]);
  };

  const treeDataList = [];
  if (config.trees) {
    for (const tc of config.trees) {
      const species = tc.species || 'oak';
      const areaX = tc.area && tc.area.x || [-20, 20];
      const areaZ = tc.area && tc.area.z || [-20, 20];
      const radius = tc.minSpacing || 3;
      const samples = poissonDiscSamples(areaX[0], areaX[1], areaZ[0], areaZ[1], radius, 10, rng);
      const actual = Math.min(samples.length, tc.count || 30);
      for (let i = 0; i < actual; i++) {
        const s = samples[i];
        const h = heightFn(s[0], s[2]);
        const treeNode = generateTree(scene, species, tc.params || {}, rng);
        treeNode.position = [s[0], h, s[2]];
        scene.root.addChild(treeNode);
        treeDataList.push({ node: treeNode, data: treeNode.userData.treeData });
      }
    }
  }

  const rockDataList = [];
  if (config.rocks) {
    const rc = config.rocks;
    const areaX = rc.area && rc.area.x || [-30, 30];
    const areaZ = rc.area && rc.area.z || [-30, 30];
    for (let i = 0; i < (rc.count || 50); i++) {
      const x = areaX[0] + rng.next() * (areaX[1] - areaX[0]);
      const z = areaZ[0] + rng.next() * (areaZ[1] - areaZ[0]);
      const h = heightFn(x, z);
      const type = rc.types ? rc.types[Math.floor(rng.next() * rc.types.length)] : 'granite';
      const rockNode = generateRock ? generateRock(scene, type, {}, rng) : null;
      if (rockNode) {
        rockNode.position = [x, h, z];
        scene.root.addChild(rockNode);
        rockDataList.push(rockNode);
      }
    }
  }

  if (config.grass) {
    const gc = config.grass;
    if (generateGrassField) {
      const areaX = gc.area && gc.area.x || [-30, 30];
      const areaZ = gc.area && gc.area.z || [-30, 30];
      const areaRadius = Math.max(Math.abs(areaX[1] - areaX[0]), Math.abs(areaZ[1] - areaZ[0])) / 2;
      const grassBlades = generateGrassField(scene, { count: gc.count || 5000, area: areaRadius, species: gc.species || 'fescue' }, rng, wind);
    }
  }

  let waterNode = null;
  if (config.water) {
    const wc = config.water;
    const wpos = wc.position || [0, 0, 0];
    const waterH = heightFn(wpos[0], wpos[2]) - 0.3;
    if (createWater) {
      const waterResult = createWater(scene, wc, rng);
      if (waterResult && waterResult.mesh) {
        waterNode = waterResult.mesh;
        waterNode.position = [wpos[0], waterH, wpos[2]];
        waterNode.userData.waterHeight = waterH;
        scene.root.addChild(waterNode);
      }
    }
  }
  const waterSDF = waterNode ? ((pos) => (waterNode.userData.waterHeight || waterNode.position[1] || 0) - pos[1]) : null;

  const animalNodes = [];
  if (config.animals) {
    for (const ac of config.animals) {
      const areaX = ac.area && ac.area.x || [-20, 20];
      const areaZ = ac.area && ac.area.z || [-20, 20];
      for (let i = 0; i < (ac.count || 5); i++) {
        const x = areaX[0] + rng.next() * (areaX[1] - areaX[0]);
        const z = areaZ[0] + rng.next() * (areaZ[1] - areaZ[0]);
        const h = heightFn(x, z);
        const animal = createAnimal ? createAnimal(ac.type || 'deer', { seed: rng.next() * 10000 }, () => rng.next()) : null;
        if (animal) {
          animal.position = [x, h, z];
          animal.userData = animal.userData || {};
          animal.userData.animalType = ac.type || 'deer';
          scene.root.addChild(animal);
          animalNodes.push(animal);
        }
      }
    }
  }

  let particleSystem = null;
  if (config.particles) {
    const pc = config.particles;
    particleSystem = new ParticleSystem(pc.type || 'fireflies', pc.count || 30, rng);
    const psNode = scene.createNode('particles', 'particles');
    psNode.userData.particleSystem = particleSystem;
  }

  const pointLights = [];
  if (config.lighting && config.lighting.pointLights) {
    for (const pl of config.lighting.pointLights) {
      const light = new PointLight(pl.position || [0, 2, 0], pl.color || [1, 1, 1], pl.intensity || 1, pl.radius || 0);
      scene.addLight(light);
      pointLights.push(light);
    }
  }

  const state = {
    wind,
    time: 0,
    particleSystem,
    animals: animalNodes,
    treeDataList,
    rockDataList,
    waterNode,
    terrain
  };

  function update(dt) {
    state.time += dt;
    if (wind) wind.update(dt);
    if (particleSystem && particleSystem.update) particleSystem.update(dt);
    for (const animal of animalNodes) {
      if (animateAnimal && animal.userData && animal.userData.animalType) {
        animateAnimal(animal, state.time, animal.userData.animalType);
      }
    }
  }

  function getSDF(pos) {
    let d = terrainSDF(pos);
    if (d < 5) {
      for (const td of treeDataList) {
        if (td.data) {
          const treePos = td.node.position || [0, 0, 0];
          const dx = pos[0] - treePos[0];
          const dy = pos[1] - treePos[1];
          const dz = pos[2] - treePos[2];
          const treeRadius = (td.data.trunk.top ? td.data.trunk.top[1] : 15) * 0.6;
          if (dx*dx + dy*dy + dz*dz > treeRadius * treeRadius) continue;
          const localPos = [dx, dy, dz];
          const treeD = treeSDF(td.node, localPos, td.data);
          if (treeD < 1 && treeD < d) d = treeD;
        }
      }
    }
    if (d < 1) {
      for (const rock of rockDataList) {
        if (rock && rock.userData && rock.userData.template) {
          const rd = rockSDF(rock, pos);
          if (rd < d) d = rd;
        }
      }
    }
    if (waterSDF) {
      const wd = waterSDF(pos);
      if (wd > -0.5 && wd < 1 && wd < d) d = wd;
    }
    return d;
  }

  function getMaterial(pos) {
    const td = terrainSDF(pos);
    const treeHit = treeDataList.find(tdItem => {
      if (!tdItem.data) return false;
      const tp = tdItem.node.position || [0, 0, 0];
      const lp = [pos[0] - tp[0], pos[1] - tp[1], pos[2] - tp[2]];
      return treeSDF(tdItem.node, lp, tdItem.data) < 0.5;
    });

    if (waterSDF && waterSDF(pos) > -0.1 && waterSDF(pos) < 0.3) {
      return { albedo: [0.02, 0.08, 0.15], roughness: 0.05, metallic: 0.1, subsurface: 0, foliage: false, emission: [0, 0, 0] };
    }

    if (treeHit) {
      const tp = treeHit.node.position || [0, 0, 0];
      const treeLocalPos = [pos[0] - tp[0], pos[1] - tp[1], pos[2] - tp[2]];
      // treeMaterial() returns a full PBR object — unwrap, don't nest (1B).
      const treeCol = treeMaterial(treeLocalPos, treeHit.data);
      const albedo = treeCol.albedo || treeCol.color || [0.1, 0.3, 0.12];
      const isTrunk = treeLocalPos[1] < 1.5;
      if (isTrunk) {
        return { albedo, roughness: treeCol.roughness ?? 0.85, metallic: 0.0, subsurface: 0, foliage: false, emission: [0, 0, 0] };
      }
      return { albedo, roughness: treeCol.roughness ?? 0.6, metallic: 0.0, subsurface: treeCol.subsurface ?? 0.3, foliage: true, emission: [0, 0, 0] };
    }

    const nx = pos[0] / terrain.width * 2;
    const nz = pos[2] / terrain.depth * 2;
    const h = heightField.sample(pos[0], pos[2]) / heightField.heightScale;
    const slope = Math.abs(perlin.fbm(nx + 0.01, nz, 0, 2) - perlin.fbm(nx - 0.01, nz, 0, 2)) * 50;

    // Phase 1B: procedural terrain textures (material.js) with perlin-noise adapter.
    // createPerlin() returns {noise, fbm}; proceduralTexture expects fn(x, y).
    const uv = [pos[0] * 0.01, pos[2] * 0.01];
    const noiseFn = (x, y) => perlin.noise(x, y, 0);
    if (h < -0.15) {
      return { albedo: proceduralTexture('sand', uv, {}, noiseFn), roughness: 0.7, metallic: 0.0, subsurface: 0, foliage: false, emission: [0, 0, 0] };
    }
    if (h > 0.45 || slope > 0.6) {
      return { albedo: proceduralTexture('stone', uv, {}, noiseFn), roughness: 0.9, metallic: 0.0, subsurface: 0, foliage: false, emission: [0, 0, 0] };
    }
    if (h > 0.3) {
      return { albedo: proceduralTexture('grass', uv, {}, noiseFn), roughness: 0.75, metallic: 0.0, subsurface: 0, foliage: true, emission: [0, 0, 0] };
    }
    return { albedo: proceduralTexture('grass', uv, {}, noiseFn), roughness: 0.8, metallic: 0.0, subsurface: 0, foliage: false, emission: [0, 0, 0] };
  }

  function getNormal(pos) {
    const e = 0.01;
    const td = terrainSDF(pos);
    const dx = terrainSDF([pos[0] + e, pos[1], pos[2]]) - terrainSDF([pos[0] - e, pos[1], pos[2]]);
    const dy = terrainSDF([pos[0], pos[1] + e, pos[2]]) - terrainSDF([pos[0], pos[1] - e, pos[2]]);
    const dz = terrainSDF([pos[0], pos[1], pos[2] + e]) - terrainSDF([pos[0], pos[1], pos[2] - e]);
    const tn = V.nrm([dx, dy, dz]);
    for (const td of treeDataList) {
      if (!td.data) continue;
      const treePos = td.node.position || [0, 0, 0];
      const lp = [pos[0] - treePos[0], pos[1] - treePos[1], pos[2] - treePos[2]];
      const treeRadius = (td.data.trunk.top ? td.data.trunk.top[1] : 15) * 0.5;
      const dx2 = lp[0]*lp[0] + lp[2]*lp[2];
      if (dx2 > treeRadius * treeRadius) continue;
      const treeD = treeSDF(td.node, lp, td.data);
      if (treeD < 0.05) {
        const te = 0.005;
        const tdx = treeSDF(td.node, [lp[0]+te, lp[1], lp[2]], td.data) - treeSDF(td.node, [lp[0]-te, lp[1], lp[2]], td.data);
        const tdy = treeSDF(td.node, [lp[0], lp[1]+te, lp[2]], td.data) - treeSDF(td.node, [lp[0], lp[1]-te, lp[2]], td.data);
        const tdz = treeSDF(td.node, [lp[0], lp[1], lp[2]+te], td.data) - treeSDF(td.node, [lp[0], lp[1], lp[2]-te], td.data);
        return V.nrm([tdx, tdy, tdz]);
      }
    }
    return tn;
  }

  return { scene, state, update, getSDF, getMaterial, getNormal };
}

export async function loadSceneConfig(filePath) {
  const fs = await import('fs');
  const content = await fs.promises.readFile(filePath, 'utf-8');
  return JSON.parse(content);
}

export async function saveSceneConfig(config, filePath) {
  const fs = await import('fs');
  await fs.promises.writeFile(filePath, JSON.stringify(config, null, 2), 'utf-8');
}

export function sceneDefaults() {
  return {
    seed: 42,
    terrain: { type: 'hills', width: 100, depth: 100, heightScale: 8 },
    sky: { preset: 'clear_day', timeOfDay: 14 },
    trees: [
      { species: 'oak', count: 30, area: { x: [-20, 20], z: [-20, 20] }, params: {} }
    ],
    grass: { species: 'fescue', count: 5000, area: { x: [-30, 30], z: [-30, 30] } },
    rocks: { types: ['granite', 'basalt'], count: 50, area: { x: [-30, 30], z: [-30, 30] } },
    water: { type: 'lake', position: [0, 0, 0], width: 15, depth: 10 },
    animals: [
      { type: 'deer', count: 5, area: { x: [-20, 20], z: [-20, 20] } }
    ],
    particles: { type: 'fireflies', count: 30 },
    lighting: { sunElevation: 45, sunIntensity: 1.2, ambientIntensity: 0.3 },
    wind: { strength: 0.8, direction: 45 }
  };
}

export { getSunDirection, getSunColor, generateTree, treeSDF, treeMaterial, createWater, LOCAL_TREE_SPECIES };
