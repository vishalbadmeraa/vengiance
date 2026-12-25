import { V, Mat4 } from '../math.js';

const PI = Math.PI;
const TAU = PI * 2;

const SPECIES_PALETTE = {
  oak: { trunk: [92, 64, 51], bark: [74, 52, 40], foliage: [60, 120, 50], highlight: [85, 145, 65] },
  pine: { trunk: [80, 55, 40], bark: [65, 45, 35], foliage: [30, 85, 40], highlight: [45, 105, 55] },
  birch: { trunk: [200, 195, 185], bark: [170, 165, 155], foliage: [90, 150, 60], highlight: [110, 170, 75] },
  maple: { trunk: [100, 70, 55], bark: [85, 60, 45], foliage: [140, 50, 30], highlight: [170, 70, 40] },
  willow: { trunk: [85, 65, 50], bark: [70, 55, 42], foliage: [100, 140, 55], highlight: [120, 160, 70] },
  default: { trunk: [90, 65, 50], bark: [75, 55, 42], foliage: [65, 125, 55], highlight: [90, 150, 70] },
};

function sphericalToCartesian(r, theta, phi) {
  return [
    r * Math.sin(phi) * Math.sin(theta),
    r * Math.cos(phi),
    r * Math.sin(phi) * Math.cos(theta),
  ];
}

function perspectiveProject(vertex, viewProj, w, h) {
  const m = viewProj;
  const x = vertex[0], y = vertex[1], z = vertex[2];
  const cx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const cy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const cz = m[2] * x + m[6] * y + m[10] * z + m[14];
  const cw = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (cw <= 0.001) return null;
  const ndcX = cx / cw;
  const ndcY = cy / cw;
  return [
    (ndcX * 0.5 + 0.5) * w,
    (1.0 - (ndcY * 0.5 + 0.5)) * h,
    cz / cw,
  ];
}

function rasterizeTriangle(ctx, v0, v1, v2, color) {
  const minX = Math.max(0, Math.floor(Math.min(v0[0], v1[0], v2[0])));
  const maxX = Math.min(ctx.canvas.width - 1, Math.ceil(Math.max(v0[0], v1[0], v2[0])));
  const minY = Math.max(0, Math.floor(Math.min(v0[1], v1[1], v2[1])));
  const maxY = Math.min(ctx.canvas.height - 1, Math.ceil(Math.max(v0[1], v1[1], v2[1])));
  if (minX > maxX || minY > maxY) return;

  const denom = (v1[1] - v2[1]) * (v0[0] - v2[0]) + (v2[0] - v1[0]) * (v0[1] - v2[1]);
  if (Math.abs(denom) < 0.001) return;

  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(v0[0], v0[1]);
  ctx.lineTo(v1[0], v1[1]);
  ctx.lineTo(v2[0], v2[1]);
  ctx.closePath();
  ctx.fill();
}

function computeFaceNormal(p0, p1, p2) {
  return V.nrm(V.cross(V.sub(p1, p0), V.sub(p2, p0)));
}

function triangleCentroid(p0, p1, p2) {
  return [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3, (p0[2] + p1[2] + p2[2]) / 3];
}

function computeViewProj(eye, target, up, fov, aspect, near, far) {
  const view = Mat4.lookAt(eye, target, up);
  const proj = Mat4.perspective(fov * Math.PI / 180, aspect, near, far);
  return Mat4.mul(proj, view);
}

function extractTriangles(mesh) {
  if (mesh.triangles) return mesh.triangles;
  if (mesh.positions && mesh.indices) {
    const tris = [];
    for (let i = 0; i < mesh.indices.length; i += 3) {
      tris.push({
        positions: [
          mesh.positions[mesh.indices[i]],
          mesh.positions[mesh.indices[i + 1]],
          mesh.positions[mesh.indices[i + 2]],
        ],
        normals: mesh.normals
          ? [mesh.normals[mesh.indices[i]], mesh.normals[mesh.indices[i + 1]], mesh.normals[mesh.indices[i + 2]]]
          : null,
      });
    }
    return tris;
  }
  if (mesh.vertices) {
    const tris = [];
    for (let i = 0; i < mesh.vertices.length; i += 3) {
      tris.push({
        positions: mesh.vertices[i],
        normals: mesh.normals ? mesh.normals[i] : null,
      });
    }
    return tris;
  }
  return [];
}

function getTriangleColor(tri, palette, viewDir, lightDir) {
  const p0 = tri.positions[0], p1 = tri.positions[1], p2 = tri.positions[2];
  const avgY = (p0[1] + p1[1] + p2[1]) / 3;
  const center = triangleCentroid(p0, p1, p2);
  const isFoliage = avgY > 0.3 || (tri.material && tri.material.foliage);

  let base;
  if (isFoliage) {
    const mix = (Math.sin(center[0] * 3.7 + center[2] * 2.3) + 1) * 0.5;
    base = mix > 0.6 ? palette.highlight : palette.foliage;
  } else {
    const mix = (Math.sin(center[0] * 5.1 + center[1] * 3.2) + 1) * 0.5;
    base = mix > 0.5 ? palette.bark : palette.trunk;
  }

  let normal;
  if (tri.normals) {
    normal = V.nrm(V.add(V.add(tri.normals[0], tri.normals[1]), tri.normals[2]));
  } else {
    normal = computeFaceNormal(p0, p1, p2);
  }

  const ndl = Math.max(0, V.dot(normal, lightDir));
  const ambient = 0.35;
  const diffuse = ndl * 0.65;
  const light = Math.min(1, ambient + diffuse);

  const r = Math.min(255, Math.round(base[0] * light));
  const g = Math.min(255, Math.round(base[1] * light));
  const b = Math.min(255, Math.round(base[2] * light));
  return `rgb(${r},${g},${b})`;
}

export function renderTreeFromAngle(treeMesh, theta, phi, size, options = {}) {
  const {
    species = 'oak',
    cameraDistance = 15,
    cameraFov = 30,
    background = 'transparent',
  } = options;

  const palette = SPECIES_PALETTE[species] || SPECIES_PALETTE.default;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  if (background === 'transparent') {
    ctx.clearRect(0, 0, size, size);
  } else {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size, size);
  }

  const eye = sphericalToCartesian(cameraDistance, theta, phi);
  const target = [0, 0, 0];
  const up = Math.abs(Math.cos(phi)) > 0.99 ? [0, 0, -1] : [0, 1, 0];
  const viewProj = computeViewProj(eye, target, up, cameraFov, 1, 0.1, 100);

  const lightDir = V.nrm([0.6, 0.8, 0.3]);
  const viewDir = V.nrm(V.sub(target, eye));
  const triangles = extractTriangles(treeMesh);

  const projected = [];
  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];
    const positions = tri.positions;
    const p0 = perspectiveProject(positions[0], viewProj, size, size);
    const p1 = perspectiveProject(positions[1], viewProj, size, size);
    const p2 = perspectiveProject(positions[2], viewProj, size, size);
    if (!p0 || !p1 || !p2) continue;

    const centroid3D = triangleCentroid(positions[0], positions[1], positions[2]);
    const depth = V.dot(V.sub(centroid3D, eye), viewDir);
    if (depth < 0) continue;

    const color = getTriangleColor(tri, palette, viewDir, lightDir);
    projected.push({ v0: p0, v1: p1, v2: p2, depth, color });
  }

  projected.sort((a, b) => b.depth - a.depth);

  for (let i = 0; i < projected.length; i++) {
    const t = projected[i];
    rasterizeTriangle(ctx, t.v0, t.v1, t.v2, t.color);
  }

  return canvas;
}

export function generateImpostorAtlas(treeMesh, options = {}) {
  const {
    angleCount = 16,
    atlasSize = 1024,
    viewSize = 256,
    species = 'oak',
    background = 'transparent',
    cameraDistance = 15,
    cameraFov = 30,
  } = options;

  const cols = Math.ceil(Math.sqrt(angleCount));
  const rows = Math.ceil(angleCount / cols);

  const canvas = document.createElement('canvas');
  canvas.width = atlasSize;
  canvas.height = atlasSize;
  const ctx = canvas.getContext('2d');

  if (background === 'transparent') {
    ctx.clearRect(0, 0, atlasSize, atlasSize);
  } else {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, atlasSize, atlasSize);
  }

  const angles = [];

  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      const idx = i * cols + j;
      if (idx >= angleCount) break;

      const theta = (j / cols) * TAU;
      const phi = Math.acos(1 - 2 * (i + 0.5) / (rows * cols));
      const clampedPhi = Math.max(0.15, Math.min(PI - 0.15, phi));

      const viewCanvas = renderTreeFromAngle(treeMesh, theta, clampedPhi, viewSize, {
        species,
        cameraDistance,
        cameraFov,
        background,
      });

      ctx.drawImage(viewCanvas, j * viewSize, i * viewSize, viewSize, viewSize);

      angles.push({
        row: i,
        col: j,
        theta,
        phi: clampedPhi,
        x: j * viewSize,
        y: i * viewSize,
      });
    }
  }

  return {
    canvas,
    angles,
    rows,
    cols,
    format: 'rgba',
  };
}

export function createImpostorMaterial(atlas, options = {}) {
  const {
    cutout = true,
    alphaThreshold = 0.1,
    doubleSided = true,
  } = options;

  const { canvas, rows, cols } = atlas;
  const atlasW = canvas.width;
  const atlasH = canvas.height;

  const vertexShader = `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vNormal;
    void main() {
      vUv = uv;
      vNormal = normalize(normalMatrix * normal);
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const fragmentShader = `
    uniform sampler2D atlas;
    uniform vec2 atlasSize;
    uniform vec2 gridSize;
    uniform vec3 cameraWorldPos;
    uniform vec3 treeCenter;
    uniform vec3 sunDir;
    uniform vec3 sunColor;
    uniform vec3 ambientColor;
    uniform float alphaThreshold;
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vNormal;

    void main() {
      vec3 toTree = normalize(treeCenter - cameraWorldPos);
      float viewTheta = atan(toTree.x, toTree.z);
      float viewPhi = acos(clamp(toTree.y / length(toTree), -1.0, 1.0));

      float colF = fract((viewTheta + 3.14159) / 6.28318 * gridSize.x);
      float rowF = viewPhi / 3.14159 * gridSize.y;

      float col0 = floor(colF);
      float row0 = floor(rowF);
      float col1 = col0 + 1.0;
      float row1 = row0 + 1.0;

      vec2 cellSize = vec2(1.0 / gridSize.x, 1.0 / gridSize.y);
      vec2 uv00 = vec2(col0, row0) * cellSize;
      vec2 uv10 = vec2(col1, row0) * cellSize;
      vec2 uv01 = vec2(col0, row1) * cellSize;
      vec2 uv11 = vec2(col1, row1) * cellSize;

      vec2 cellUV = fract(vec2(colF, rowF));
      vec2 texelSize = vec2(1.0) / atlasSize;

      vec4 c00 = texture2D(atlas, uv00 + cellUV * cellSize + texelSize * 0.5);
      vec4 c10 = texture2D(atlas, uv10 + cellUV * cellSize + texelSize * 0.5);
      vec4 c01 = texture2D(atlas, uv01 + cellUV * cellSize + texelSize * 0.5);
      vec4 c11 = texture2D(atlas, uv11 + cellUV * cellSize + texelSize * 0.5);

      float fx = fract(colF);
      float fy = fract(rowF);
      vec4 sampled = mix(mix(c00, c10, fx), mix(c01, c11, fx), fy);

      float ndl = max(dot(vNormal, sunDir), 0.0);
      vec3 lit = sampled.rgb * (ambientColor + sunColor * ndl);

      float alpha = sampled.a;
      ${cutout ? `if (alpha < alphaThreshold) discard;` : ''}

      gl_FragColor = vec4(lit, alpha);
    }
  `;

  const uniforms = {
    atlas: { value: null },
    atlasSize: { value: [atlasW, atlasH] },
    gridSize: { value: [cols, rows] },
    cameraWorldPos: { value: [0, 0, 15] },
    treeCenter: { value: [0, 0, 0] },
    sunDir: { value: [0.6, 0.8, 0.3] },
    sunColor: { value: [1.0, 0.95, 0.85] },
    ambientColor: { value: [0.35, 0.35, 0.4] },
    alphaThreshold: { value: alphaThreshold },
  };

  return {
    vertexShader,
    fragmentShader,
    uniforms,
    transparent: true,
    side: doubleSided ? 2 : 0,
    depthWrite: !cutout,
    alphaTest: cutout ? alphaThreshold : 0,
    name: 'ImpostorMaterial',
  };
}
