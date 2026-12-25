/**
 * Cross-billboard leaf card mesh builder
 * Generates alpha-masked billboard quads from Weber-Penn leaf attachment points.
 * Uses instancing for thousands of leaves with a single draw call.
 */

const DEG = Math.PI / 180;

const DEFAULTS = {
  species: 'oak',
  leafSize: 0.4,
  leafScale: 1.0,
  doubleSided: true,
  alphaTest: 0.5,
  billboardMode: 'cross',
  windGroup: 0,
};

// ---------------------------------------------------------------------------
// Cross-billboard geometry builder
// ---------------------------------------------------------------------------

export function createCrossBillboard(position, normal, size, rotation = 0) {
  const px = position[0], py = position[1], pz = position[2];
  const s = size;
  const r = rotation;

  const cosR = Math.cos(r), sinR = Math.sin(r);

  // Rotate offsets around the normal axis (assumed Y-up for leaf cards)
  const ox1 = cosR * s, oz1 = sinR * s;
  const ox2 = -sinR * s, oz2 = cosR * s;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];

  // Quad 1: XZ-aligned (horizontal cross arm)
  // v0, v1, v2, v3 — rotated around Y
  const q1 = [
    [px - ox1 - ox2, py - s, pz - oz1 - oz2],
    [px + ox1 - ox2, py - s, pz + oz1 - oz2],
    [px + ox1 + ox2, py + s, pz + oz1 + oz2],
    [px - ox1 + ox2, py + s, pz - oz1 + oz2],
  ];

  for (let i = 0; i < 4; i++) {
    positions.push(q1[i][0], q1[i][1], q1[i][2]);
    normals.push(0, 0, 1);
  }
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  indices.push(0, 1, 2, 0, 2, 3);

  // Quad 2: XY-aligned (vertical cross arm, perpendicular)
  const off = 4;
  const q2 = [
    [px - ox1 - ox2, py - ox1 + ox2, pz - s],
    [px + ox1 - ox2, py + ox1 + ox2, pz - s],
    [px + ox1 + ox2, py + ox1 - ox2, pz + s],
    [px - ox1 + ox2, py - ox1 - ox2, pz + s],
  ];

  for (let i = 0; i < 4; i++) {
    positions.push(q2[i][0], q2[i][1], q2[i][2]);
    normals.push(0, 1, 0);
  }
  uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  indices.push(off, off + 1, off + 2, off, off + 2, off + 3);

  return { positions, normals, uvs, indices };
}

// Octahedral mode: 3 perpendicular quads (6 faces)
function createOctahedralBillboard(position, normal, size, rotation = 0) {
  const base = createCrossBillboard(position, normal, size, rotation);
  // Third quad: YZ-aligned
  const px = position[0], py = position[1], pz = position[2];
  const s = size, r = rotation;
  const cosR = Math.cos(r), sinR = Math.sin(r);
  const ox = cosR * s, oy = sinR * s;

  const off = base.positions.length / 3;
  const q3 = [
    [px - s, py - ox + oy, pz - ox - oy],
    [px - s, py + ox + oy, pz + ox - oy],
    [px + s, py + ox - oy, pz + ox + oy],
    [px + s, py - ox - oy, pz - ox + oy],
  ];

  for (let i = 0; i < 4; i++) {
    base.positions.push(q3[i][0], q3[i][1], q3[i][2]);
    base.normals.push(1, 0, 0);
  }
  base.uvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  base.indices.push(off, off + 1, off + 2, off, off + 2, off + 3);

  return base;
}

// ---------------------------------------------------------------------------
// Aggregate geometry from all leaves
// ---------------------------------------------------------------------------

export function createLeafCardGeometry(leaves, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const scale = opts.leafSize * opts.leafScale;
  const mode = opts.billboardMode;

  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vertexOffset = 0;

  for (let i = 0; i < leaves.length; i++) {
    const leaf = leaves[i];
    const pos = leaf.position || leaf.center || [0, 0, 0];
    const nrm = leaf.normal || [0, 1, 0];
    const sz = (leaf.size || leaf.radius || 1) * scale;
    const rot = leaf.rotation || 0;

    let card;
    if (mode === 'octahedral') {
      card = createOctahedralBillboard(pos, nrm, sz, rot);
    } else if (mode === 'single') {
      // Single quad only — first half of cross
      const full = createCrossBillboard(pos, nrm, sz, rot);
      card = {
        positions: full.positions.slice(0, 12),
        normals: full.normals.slice(0, 12),
        uvs: full.uvs.slice(0, 8),
        indices: full.indices.slice(0, 6),
      };
    } else {
      card = createCrossBillboard(pos, nrm, sz, rot);
    }

    for (let j = 0; j < card.indices.length; j++) {
      indices.push(card.indices[j] + vertexOffset);
    }
    positions.push(...card.positions);
    normals.push(...card.normals);
    uvs.push(...card.uvs);
    vertexOffset += card.positions.length / 3;
  }

  return {
    positions: new Float32Array(positions),
    normals: new Float32Array(normals),
    uvs: new Float32Array(uvs),
    indices: new Uint32Array(indices),
  };
}

// ---------------------------------------------------------------------------
// Three.js material helpers
// ---------------------------------------------------------------------------

const LEAF_VS = /* glsl */ `
  attribute float aWindGroup;
  attribute float aInstanceId;
  uniform float uTime;
  uniform float uWindStrength;
  varying vec2 vUv;
  varying float vWind;

  void main() {
    vUv = uv;
    vWind = aWindGroup;

    vec3 pos = position;

    // Wind displacement: sine wave scaled by wind group (0=none, 1=low, 2=high)
    float windFactor = aWindGroup * 0.25;
    float wave = sin(uTime * 1.8 + pos.x * 0.7 + pos.z * 0.5) * windFactor;
    float wave2 = cos(uTime * 1.2 + pos.x * 0.3 + pos.z * 0.9) * windFactor * 0.6;
    pos.x += wave * uWindStrength;
    pos.z += wave2 * uWindStrength;
    pos.y += abs(wave) * 0.1 * uWindStrength;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const LEAF_FS = /* glsl */ `
  precision highp float;
  uniform sampler2D uLeafTex;
  uniform float uAlphaTest;
  uniform vec3 uTint;
  varying vec2 vUv;
  varying float vWind;

  void main() {
    vec4 tex = texture2D(uLeafTex, vUv);
    if (tex.a < uAlphaTest) discard;
    vec3 col = tex.rgb * uTint;
    gl_FragColor = vec4(col, tex.a);
  }
`;

const INSTANCED_VS = /* glsl */ `
  attribute vec3 iPos;
  attribute vec2 iScale;
  attribute float iRot;
  attribute float iWindGroup;
  attribute vec3 iColor;
  uniform float uTime;
  uniform float uWindStrength;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vWind;

  void main() {
    vUv = uv;
    vColor = iColor;
    vWind = iWindGroup;

    float c = cos(iRot), s = sin(iRot);
    // Rotate quad vertices around Y, then scale
    vec3 local = vec3(
      (position.x * c - position.z * s) * iScale.x,
      position.y * iScale.y,
      position.x * s + position.z * c
    );

    // Wind
    float windFactor = iWindGroup * 0.25;
    float wave = sin(uTime * 1.8 + iPos.x * 0.7 + iPos.z * 0.7) * windFactor;
    float wave2 = cos(uTime * 1.2 + iPos.x * 0.3 + iPos.z * 0.9) * windFactor * 0.6;
    local.x += wave * uWindStrength;
    local.z += wave2 * uWindStrength;
    local.y += abs(wave) * 0.1 * uWindStrength;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(local + iPos, 1.0);
  }
`;

const INSTANCED_FS = /* glsl */ `
  precision highp float;
  uniform sampler2D uLeafTex;
  uniform float uAlphaTest;
  varying vec2 vUv;
  varying vec3 vColor;
  varying float vWind;

  void main() {
    vec4 tex = texture2D(uLeafTex, vUv);
    if (tex.a < uAlphaTest) discard;
    gl_FragColor = vec4(tex.rgb * vColor, tex.a);
  }
`;

// ---------------------------------------------------------------------------
// createLeafCards — Three.js Group with instanced leaf billboards
// ---------------------------------------------------------------------------

export function createLeafCards(leaves, texture, options = {}) {
  const opts = { ...DEFAULTS, ...options };
  const mode = opts.billboardMode;
  const vertsPerCard = mode === 'octahedral' ? 12 : mode === 'single' ? 4 : 8;
  const idxPerCard = mode === 'octahedral' ? 18 : mode === 'single' ? 6 : 12;
  const count = leaves.length;

  if (count === 0) return { group: null, mesh: null, geometry: null, material: null };

  // Build unit quad template based on mode
  const unitPositions = [];
  const unitNormals = [];
  const unitUvs = [];

  if (mode === 'octahedral') {
    // Quad 1: XZ
    unitPositions.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    unitNormals.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    unitUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    // Quad 2: XY
    unitPositions.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    unitNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    unitUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    // Quad 3: YZ
    unitPositions.push(0, -1, -1, 0, -1, 1, 0, 1, 1, 0, 1, -1);
    unitNormals.push(1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0);
    unitUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  } else if (mode === 'single') {
    unitPositions.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    unitNormals.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    unitUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  } else {
    // Cross: quad1 XZ + quad2 XY
    unitPositions.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    unitNormals.push(0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1);
    unitUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
    unitPositions.push(-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0);
    unitNormals.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0);
    unitUvs.push(0, 0, 1, 0, 1, 1, 0, 1);
  }

  const unitIndices = [];
  const quadsPerCard = mode === 'octahedral' ? 3 : mode === 'single' ? 1 : 2;
  for (let q = 0; q < quadsPerCard; q++) {
    const base = q * 4;
    unitIndices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Build base geometry (one card)
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(unitPositions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(unitNormals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(unitUvs, 2));
  geo.setIndex(unitIndices);

  // Per-instance attributes
  const iPos = new Float32Array(count * 3);
  const iScale = new Float32Array(count * 2);
  const iRot = new Float32Array(count);
  const iWind = new Float32Array(count);
  const iColor = new Float32Array(count * 3);

  const scale = opts.leafSize * opts.leafScale;

  for (let i = 0; i < count; i++) {
    const leaf = leaves[i];
    const pos = leaf.position || leaf.center || [0, 0, 0];
    const sz = (leaf.size || leaf.radius || 1) * scale;
    const rot = leaf.rotation || 0;
    const col = leaf.color || [1, 1, 1];

    iPos[i * 3]     = pos[0];
    iPos[i * 3 + 1] = pos[1];
    iPos[i * 3 + 2] = pos[2];
    iScale[i * 2]     = sz;
    iScale[i * 2 + 1] = sz;
    iRot[i] = rot;
    iWind[i] = leaf.windGroup ?? opts.windGroup;
    iColor[i * 3]     = col[0];
    iColor[i * 3 + 1] = col[1];
    iColor[i * 3 + 2] = col[2];
  }

  geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(iPos, 3));
  geo.setAttribute('iScale', new THREE.InstancedBufferAttribute(iScale, 2));
  geo.setAttribute('iRot', new THREE.InstancedBufferAttribute(iRot, 1));
  geo.setAttribute('iWindGroup', new THREE.InstancedBufferAttribute(iWind, 1));
  geo.setAttribute('iColor', new THREE.InstancedBufferAttribute(iColor, 3));

  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uLeafTex: { value: texture },
      uAlphaTest: { value: opts.alphaTest },
      uTime: { value: 0 },
      uWindStrength: { value: 1.0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: INSTANCED_VS,
    fragmentShader: INSTANCED_FS,
    transparent: true,
    side: opts.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: true,
  });

  const mesh = new THREE.InstancedMesh(geo, mat, count);
  mesh.frustumCulled = false;

  const group = new THREE.Group();
  group.add(mesh);

  return { group, mesh, geometry: geo, material: mat };
}

// ---------------------------------------------------------------------------
// Wind animation updater — call each frame
// ---------------------------------------------------------------------------

export function updateLeafCards(cardResult, time, windStrength = 1.0) {
  if (!cardResult || !cardResult.material) return;
  cardResult.material.uniforms.uTime.value = time;
  cardResult.material.uniforms.uWindStrength.value = windStrength;
}
