import * as THREE from 'three';
import { generateTreeStructure, SPECIES_PRESETS } from './math/weber-penn.js';
import { createBranchMesh, createTrunkMesh } from './mesh/tapered-mesh.js';
import { createLeafCards } from './mesh/leaf-cards.js';
import { createBillboardQuad, createBillboardGroup, updateBillboards } from './mesh/billboard-quad.js';
import { generateLeafTexture } from './textures/leaf-texture.js';
import { generateBarkTexture } from './textures/bark-texture.js';
import { generatePineNeedleTexture } from './textures/pine-texture.js';
import { createBranchMaterial } from './shaders/branch-material.js';
import { createLeafMaterial } from './shaders/leaf-material.js';
import { WIND_PRESETS, createWindMaterial, updateWindUniforms } from './shaders/wind-shader.js';

const CONIFER_SPECIES = ['pine', 'spruce', 'fir', 'cedar', 'redwood'];

function isConifer(species) {
  return CONIFER_SPECIES.includes(species);
}

function canvasToTexture(canvas, options = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = options.wrap ?? THREE.RepeatWrapping;
  tex.minFilter = options.minFilter ?? THREE.LinearMipmapLinearFilter;
  tex.magFilter = options.magFilter ?? THREE.LinearFilter;
  tex.generateMipmaps = options.generateMipmaps ?? true;
  tex.needsUpdate = true;
  return tex;
}

function resolveBranchEnd(branch) {
  return [
    branch.start[0] + branch.direction[0] * branch.length,
    branch.start[1] + branch.direction[1] * branch.length,
    branch.start[2] + branch.direction[2] * branch.length,
  ];
}

function resolveAllEnds(branches) {
  for (const b of branches) {
    if (!b.end) b.end = resolveBranchEnd(b);
  }
}

function filterBranchesByDepth(branches, maxDepth) {
  return branches.filter(b => b.depth <= maxDepth);
}

function filterLeavesByBranchDepth(leaves, branches, maxDepth) {
  const allowedIds = new Set();
  for (const b of branches) {
    if (b.depth <= maxDepth) allowedIds.add(b.id);
  }
  return leaves.filter(l => allowedIds.has(l.branchId));
}

function generateTreeSilhouetteTexture(species, size = 512) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  ctx.clearRect(0, 0, size, size);

  ctx.fillStyle = '#5C3D2E';
  ctx.fillRect(size * 0.45, size * 0.5, size * 0.1, size * 0.5);

  if (isConifer(species)) {
    ctx.fillStyle = '#2A7A2A';
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.05);
    ctx.lineTo(size * 0.2, size * 0.55);
    ctx.lineTo(size * 0.8, size * 0.55);
    ctx.fill();
  } else {
    ctx.fillStyle = '#2A7A2A';
    ctx.beginPath();
    ctx.arc(size * 0.5, size * 0.35, size * 0.3, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#1E6B1E';
    ctx.beginPath();
    ctx.arc(size * 0.38, size * 0.3, size * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#258F25';
    ctx.beginPath();
    ctx.arc(size * 0.62, size * 0.28, size * 0.2, 0, Math.PI * 2);
    ctx.fill();
  }

  return canvas;
}

// ---------------------------------------------------------------------------
// buildRealisticTree — full-quality tree with all LOD levels
// ---------------------------------------------------------------------------

export async function buildRealisticTree(species, position, options = {}) {
  const preset = SPECIES_PRESETS[species] || SPECIES_PRESETS.oak;
  const rng = options.rng || Math.random;
  const windEnabled = options.wind !== false;
  const windPreset = options.windPreset || 'breeze';

  const structure = generateTreeStructure(species, preset, rng);
  resolveAllEnds(structure.trunk);
  resolveAllEnds(structure.branches);

  if (structure.trunk && !structure.trunk.end) {
    structure.trunk.end = resolveBranchEnd(structure.trunk);
  }

  const barkResult = generateBarkTexture({ species });
  const barkCanvas = barkResult.diffuse;
  const barkDiffuse = canvasToTexture(barkCanvas);

  let leafTextureResult;
  if (isConifer(species)) {
    leafTextureResult = generatePineNeedleTexture({ species });
  } else {
    leafTextureResult = generateLeafTexture({ species });
  }
  const leafCanvas = leafTextureResult.canvas || leafTextureResult.diffuse;
  const leafDiffuse = canvasToTexture(leafCanvas, { wrap: THREE.ClampToEdgeWrapping });

  let barkNormalCanvas, barkRoughCanvas;
  try {
    const { generateBarkNormalMap } = await import('./textures/bark-texture.js');
    barkNormalCanvas = generateBarkNormalMap(barkCanvas);
  } catch { barkNormalCanvas = null; }
  try {
    const { generateBarkRoughnessMap } = await import('./textures/bark-texture.js');
    barkRoughCanvas = generateBarkRoughnessMap(barkCanvas);
  } catch { barkRoughCanvas = null; }

  const barkTextures = {
    diffuseMap: barkDiffuse,
    normalMap: barkNormalCanvas ? canvasToTexture(barkNormalCanvas) : null,
    roughnessMap: barkRoughCanvas ? canvasToTexture(barkRoughCanvas) : null,
  };
  const barkMat = createBranchMaterial(barkTextures, {
    species,
    tiling: [1, 3],
  });

  const group = new THREE.Group();
  group.position.set(position[0] ?? position.x ?? 0, position[1] ?? position.y ?? 0, position[2] ?? position.z ?? 0);

  const trunkMat = barkMat.clone();
  const trunkMesh = createTrunkMesh(structure.trunk, {
    species,
    radialSegments: 12,
    lengthSegments: 4,
    material: trunkMat,
  });
  if (trunkMesh) {
    group.add(trunkMesh);
    trunkMesh.userData.lodLevel = 0;
  }

  const branchGeo = createBranchMesh(structure.branches, {
    species,
    radialSegments: 8,
    material: null,
  });
  let branchMesh = null;
  if (branchGeo) {
    branchMesh = new THREE.Mesh(branchGeo, barkMat);
    branchMesh.frustumCulled = false;
    branchMesh.userData.lodLevel = 0;
    group.add(branchMesh);
  }

  const leafMat = createLeafMaterial(leafDiffuse, {
    doubleSided: true,
    alphaTest: 0.5,
    translucency: isConifer(species) ? 0.2 : 0.3,
  });

  const leafResult = createLeafCards(structure.leaves, leafDiffuse, {
    species,
    leafSize: preset.leafSize ? (preset.leafSize[0] + preset.leafSize[1]) / 2 : 0.4,
    billboardMode: 'cross',
  });
  if (leafResult && leafResult.group) {
    leafResult.group.userData.lodLevel = 0;
    group.add(leafResult.group);
  }

  let barkWindMat = barkMat;
  if (windEnabled) {
    barkWindMat = createWindMaterial(barkMat, { preset: windPreset });
    if (trunkMesh) trunkMesh.material = barkWindMat;
    if (branchMesh) branchMesh.material = barkWindMat;
  }

  if (leafResult && leafResult.material && leafResult.material.uniforms) {
    const u = leafResult.material.uniforms;
    if (u.uTime) u.uTime.value = 0;
    if (u.uWindStrength) u.uWindStrength.value = WIND_PRESETS[windPreset]?.strength ?? 1.0;
  }

  const lod1 = buildTreeLOD1(structure, { barkTextures, barkCanvas, leafDiffuse }, options);
  if (lod1) {
    lod1.position.copy(group.position);
    lod1.visible = false;
    group.add(lod1);
  }

  const lod2 = buildTreeLOD2(species, [0, 0, 0], structure.bounds);
  if (lod2) {
    lod2.position.copy(group.position);
    lod2.visible = false;
    group.add(lod2);
  }

  return {
    group,
    structure,
    materials: { bark: barkWindMat, leaf: leafResult?.material || leafMat },
    billboards: [],
    lod: { full: group, reduced: lod1, billboard: lod2 },
  };
}

// ---------------------------------------------------------------------------
// buildTreeLOD1 — reduced branch count, fewer radial segments
// ---------------------------------------------------------------------------

export function buildTreeLOD1(structure, textures, options = {}) {
  const reducedBranches = filterBranchesByDepth(structure.branches, 2);
  const reducedLeaves = filterLeavesByBranchDepth(structure.leaves, structure.branches, 2);

  resolveAllEnds(structure.trunk);
  resolveAllEnds(reducedBranches);

  const barkMat = createBranchMaterial(textures.barkTextures || {}, {
    species: structure.species,
    tiling: [1, 2],
  });

  const group = new THREE.Group();
  group.userData.lodLevel = 1;

  const trunkMesh = createTrunkMesh(structure.trunk, {
    species: structure.species,
    radialSegments: 6,
    lengthSegments: 2,
    material: barkMat,
  });
  if (trunkMesh) {
    trunkMesh.userData.lodLevel = 1;
    group.add(trunkMesh);
  }

  const branchGeo = createBranchMesh(reducedBranches, {
    species: structure.species,
    radialSegments: 5,
    lengthSegments: 1,
    material: null,
  });
  if (branchGeo) {
    const branchMesh = new THREE.Mesh(branchGeo, barkMat);
    branchMesh.frustumCulled = false;
    branchMesh.userData.lodLevel = 1;
    group.add(branchMesh);
  }

  if (reducedLeaves.length > 0) {
    const leafTex = textures.leafDiffuse;
    if (leafTex) {
      const leafResult = createLeafCards(reducedLeaves, leafTex, {
        species: structure.species,
        leafSize: 0.4,
        billboardMode: 'single',
      });
      if (leafResult && leafResult.group) {
        leafResult.group.userData.lodLevel = 1;
        group.add(leafResult.group);
      }
    }
  }

  return group;
}

// ---------------------------------------------------------------------------
// buildTreeLOD2 — billboard impostor from 2 perpendicular quads
// ---------------------------------------------------------------------------

export function buildTreeLOD2(species, position, bounds) {
  const size = bounds
    ? Math.max(
        bounds.max[0] - bounds.min[0],
        bounds.max[2] - bounds.min[2],
        (bounds.max[1] - bounds.min[1]) * 0.5
      ) * 1.2
    : 8;

  const silhouetteCanvas = generateTreeSilhouetteTexture(species, 512);
  const silhouetteTexture = canvasToTexture(silhouetteCanvas, {
    wrap: THREE.ClampToEdgeWrapping,
    generateMipmaps: false,
  });

  const pos = new THREE.Vector3(
    position[0] ?? position.x ?? 0,
    position[1] ?? position.y ?? 0,
    position[2] ?? position.z ?? 0
  );

  const group = new THREE.Group();
  group.position.copy(pos);
  group.userData.lodLevel = 2;

  const mat = new THREE.MeshBasicMaterial({
    map: silhouetteTexture,
    transparent: true,
    alphaTest: 0.1,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  const quad1 = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  quad1.rotation.y = 0;
  group.add(quad1);

  const quad2 = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat.clone());
  quad2.rotation.y = Math.PI / 2;
  group.add(quad2);

  group.userData.billboard = true;

  return group;
}

// ---------------------------------------------------------------------------
// updateTreeWind — per-frame wind uniform update
// ---------------------------------------------------------------------------

export function updateTreeWind(treeGroup, time, windDirection) {
  if (!treeGroup) return;

  const dir = windDirection instanceof THREE.Vector3
    ? windDirection
    : new THREE.Vector3(windDirection?.x ?? 1, windDirection?.y ?? 0, windDirection?.z ?? 0.3);

  treeGroup.traverse((child) => {
    if (!child.isMesh) return;
    const mat = child.material;
    if (!mat || !mat.uniforms) return;

    if (mat.uniforms.uTime) {
      updateWindUniforms(mat, time, dir);
    }

    if (mat.uniforms.uWindStrength && !mat.uniforms.uWindDirection) {
      mat.uniforms.uTime.value = time;
      mat.uniforms.uWindStrength.value = dir.length();
    }
  });
}
