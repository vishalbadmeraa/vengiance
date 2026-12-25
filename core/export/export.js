import { V, Mat4 } from '../math.js';
import { SceneNode } from '../scene.js';

// ── glTF 2.0 constants ──────────────────────────────────────────────
const GLTF_VERSION = 2;
const GLB_MAGIC = 0x46546C67; // "glTF"
const GLB_JSON_CHUNK = 0x4E4F534A;
const GLB_BIN_CHUNK = 0x004E4942;

const COMPONENT_BYTE = 5120;
const COMPONENT_UNSIGNED_BYTE = 5121;
const COMPONENT_SHORT = 5122;
const COMPONENT_UNSIGNED_SHORT = 5123;
const COMPONENT_UNSIGNED_INT = 5125;
const COMPONENT_FLOAT = 5126;

const TYPE_SCALAR = 'SCALAR';
const TYPE_VEC2 = 'VEC2';
const TYPE_VEC3 = 'VEC3';
const TYPE_VEC4 = 'VEC4';
const TYPE_MAT4 = 'MAT4';

const ATTR_POSITION = 'POSITION';
const ATTR_NORMAL = 'NORMAL';
const ATTR_TEXCOORD = 'TEXCOORD_0';
const ATTR_TANGENT = 'TANGENT';
const ATTR_JOINTS = 'JOINTS_0';
const ATTR_WEIGHTS = 'WEIGHTS_0';

const TARGET_POSITION = 0;
const TARGET_NORMAL = 1;
const TARGET_TANGENT = 2;

const ANIMATION_CHANNEL_TRANSLATION = 'translation';
const ANIMATION_CHANNEL_ROTATION = 'rotation';
const ANIMATION_CHANNEL_SCALE = 'scale';
const ANIMATION_CHANNEL_WEIGHTS = 'weights';

const ANIMATION_SAMPLER_LINEAR = 'LINEAR';
const ANIMATION_SAMPLER_STEP = 'STEP';

const FILTER_NEAREST = 9728;
const FILTER_LINEAR = 9729;
const FILTER_NEAREST_MIPMAP_NEAREST = 9984;
const FILTER_LINEAR_MIPMAP_NEAREST = 9985;
const FILTER_NEAREST_MIPMAP_LINEAR = 9986;
const FILTER_LINEAR_MIPMAP_LINEAR = 9987;

const WRAP_REPEAT = 10497;
const WRAP_CLAMP = 33071;
const WRAP_MIRRORED = 33648;

const CAMERA_PERSPECTIVE = 'perspective';
const CAMERA_ORTHOGRAPHIC = 'orthographic';

// ── Euler → Quaternion (VENGIANCE uses ZYX intrinsic euler) ─────────
function eulerToQuat(euler) {
  const [rx, ry, rz] = euler;
  const cx = Math.cos(rx * 0.5), sx = Math.sin(rx * 0.5);
  const cy = Math.cos(ry * 0.5), sy = Math.sin(ry * 0.5);
  const cz = Math.cos(rz * 0.5), sz = Math.sin(rz * 0.5);
  return [
    sx * cy * cz - cx * sy * sz,
    cx * sy * cz + sx * cy * sz,
    cx * cy * sz - sx * sy * cz,
    cx * cy * cz + sx * sy * sz
  ];
}

// ── Decompose a 4×4 matrix into TRS (for nodes with computed world) ──
function decomposeMat4(m) {
  const tx = m[12], ty = m[13], tz = m[14];
  const sx = Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]);
  const sy = Math.sqrt(m[4] * m[4] + m[5] * m[5] + m[6] * m[6]);
  const sz = Math.sqrt(m[8] * m[8] + m[9] * m[9] + m[10] * m[10]);
  const invSx = sx || 1, invSy = sy || 1, invSz = sz || 1;
  const r00 = m[0] / invSx, r01 = m[1] / invSx, r02 = m[2] / invSx;
  const r10 = m[4] / invSy, r11 = m[5] / invSy, r12 = m[6] / invSy;
  const r20 = m[8] / invSz, r21 = m[9] / invSz, r22 = m[10] / invSz;
  const tr = r00 + r11 + r22;
  let qw, qx, qy, qz;
  if (tr > 0) {
    const s = Math.sqrt(tr + 1) * 2;
    qw = 0.25 * s;
    qx = (r21 - r12) / s;
    qy = (r02 - r20) / s;
    qz = (r10 - r01) / s;
  } else if (r00 > r11 && r00 > r22) {
    const s = Math.sqrt(1 + r00 - r11 - r22) * 2;
    qw = (r21 - r12) / s;
    qx = 0.25 * s;
    qy = (r01 + r10) / s;
    qz = (r02 + r20) / s;
  } else if (r11 > r22) {
    const s = Math.sqrt(1 + r11 - r00 - r22) * 2;
    qw = (r02 - r20) / s;
    qx = (r01 + r10) / s;
    qy = 0.25 * s;
    qz = (r12 + r21) / s;
  } else {
    const s = Math.sqrt(1 + r22 - r00 - r11) * 2;
    qw = (r10 - r01) / s;
    qx = (r02 + r20) / s;
    qy = (r12 + r21) / s;
    qz = 0.25 * s;
  }
  const len = Math.sqrt(qx * qx + qy * qy + qz * qz + qw * qw) || 1;
  return {
    translation: [tx, ty, tz],
    rotation: [qx / len, qy / len, qz / len, qw / len],
    scale: [sx, sy, sz]
  };
}

// ── VENGIANCE Material → glTF PBR metallic-roughness ────────────────
function convertMaterial(mat) {
  if (!mat) return { baseColorFactor: [1, 1, 1, 1], metallicFactor: 0, roughnessFactor: 0.5, doubleSided: false };
  const src = mat.toShaderData ? mat.toShaderData() : mat;
  const color = src.color || [0.5, 0.5, 0.5];
  const alpha = color.length > 3 ? color[3] : 1;
  const emission = src.emission || [0, 0, 0];
  const emissionStrength = Math.max(emission[0], emission[1], emission[2]);
  return {
    baseColorFactor: [color[0], color[1], color[2], alpha],
    metallicFactor: src.metalness ?? src.metallic ?? 0,
    roughnessFactor: src.roughness ?? 0.5,
    emissiveFactor: [emission[0], emission[1], emission[2]],
    doubleSided: false,
    alphaMode: alpha < 1 ? 'BLEND' : 'OPAQUE',
    name: mat.name || undefined
  };
}

// ── Collect mesh data from a VENGIANCE node ─────────────────────────
function getMeshData(node) {
  const mesh = node.mesh || node.userData?.mesh || node.userData?.geometry;
  if (!mesh) return null;
  const positions = mesh.positions;
  const normals = mesh.normals;
  const uvs = mesh.uvs;
  const indices = mesh.indices;
  if (!positions || !indices) return null;
  return {
    positions: positions instanceof Float32Array ? positions : new Float32Array(positions),
    normals: normals ? (normals instanceof Float32Array ? normals : new Float32Array(normals)) : null,
    uvs: uvs ? (uvs instanceof Float32Array ? uvs : new Float32Array(uvs)) : null,
    indices: indices instanceof Uint16Array ? indices : new Uint16Array(indices)
  };
}

// ── Compute flat normals from positions + indices ───────────────────
function computeFlatNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const ia = indices[i] * 3, ib = indices[i + 1] * 3, ic = indices[i + 2] * 3;
    const ax = positions[ib] - positions[ia], ay = positions[ib + 1] - positions[ia + 1], az = positions[ib + 2] - positions[ia + 2];
    const bx = positions[ic] - positions[ia], by = positions[ic + 1] - positions[ia + 1], bz = positions[ic + 2] - positions[ia + 2];
    const nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx;
    normals[ia] += nx; normals[ia + 1] += ny; normals[ia + 2] += nz;
    normals[ib] += nx; normals[ib + 1] += ny; normals[ib + 2] += nz;
    normals[ic] += nx; normals[ic + 1] += ny; normals[ic + 2] += nz;
  }
  for (let i = 0; i < normals.length; i += 3) {
    const l = Math.sqrt(normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2) || 1;
    normals[i] /= l; normals[i + 1] /= l; normals[i + 2] /= l;
  }
  return normals;
}

// ── Compute tangent vectors for normal mapping ──────────────────────
function computeTangents(positions, normals, uvs, indices) {
  if (!uvs) return null;
  const tangents = new Float32Array((positions.length / 3) * 4);
  const tan1 = new Float32Array(positions.length);
  const tan2 = new Float32Array(positions.length);
  for (let i = 0; i < indices.length; i += 3) {
    const i0 = indices[i], i1 = indices[i + 1], i2 = indices[i + 2];
    const x0 = positions[i1 * 3] - positions[i0 * 3], y0 = positions[i1 * 3 + 1] - positions[i0 * 3 + 1], z0 = positions[i1 * 3 + 2] - positions[i0 * 3 + 2];
    const x1 = positions[i2 * 3] - positions[i0 * 3], y1 = positions[i2 * 3 + 1] - positions[i0 * 3 + 1], z1 = positions[i2 * 3 + 2] - positions[i0 * 3 + 2];
    const s0 = uvs[i1 * 2] - uvs[i0 * 2], t0 = uvs[i1 * 2 + 1] - uvs[i0 * 2 + 1];
    const s1 = uvs[i2 * 2] - uvs[i0 * 2], t1 = uvs[i2 * 2 + 1] - uvs[i0 * 2 + 1];
    const r = 1 / (s0 * t1 - s1 * t0 + 1e-10);
    const sx = (t1 * x0 - t0 * x1) * r, sy = (t1 * y0 - t0 * y1) * r, sz = (t1 * z0 - t0 * z1) * r;
    const tx = (s0 * x1 - s1 * x0) * r, ty = (s0 * y1 - s1 * y0) * r, tz = (s0 * z1 - s1 * z0) * r;
    for (const idx of [i0, i1, i2]) {
      tan1[idx * 3] += sx; tan1[idx * 3 + 1] += sy; tan1[idx * 3 + 2] += sz;
      tan2[idx * 3] += tx; tan2[idx * 3 + 1] += ty; tan2[idx * 3 + 2] += tz;
    }
  }
  for (let i = 0; i < tan1.length / 3; i++) {
    const nx = normals[i * 3], ny = normals[i * 3 + 1], nz = normals[i * 3 + 2];
    const tx = tan1[i * 3], ty = tan1[i * 3 + 1], tz = tan1[i * 3 + 2];
    const dot = nx * tx + ny * ty + nz * tz;
    let rx = tx - nx * dot, ry = ty - ny * dot, rz = tz - nz * dot;
    const rl = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
    const w = (nx * tan2[i * 3] + ny * tan2[i * 3 + 1] + nz * tan2[i * 3 + 2]) < 0 ? -1 : 1;
    tangents[i * 4] = rx / rl;
    tangents[i * 4 + 1] = ry / rl;
    tangents[i * 4 + 2] = rz / rl;
    tangents[i * 4 + 3] = w;
  }
  return tangents;
}

// ── Pack data into a typed buffer with alignment ────────────────────
class BufferPacker {
  constructor() {
    this.chunks = [];
    this.byteOffset = 0;
  }

  addFloat32Array(arr) {
    const aligned = this.byteOffset % 4 === 0 ? 0 : 4 - (this.byteOffset % 4);
    if (aligned > 0) {
      this.chunks.push(new Uint8Array(aligned));
      this.byteOffset += aligned;
    }
    const start = this.byteOffset;
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    this.chunks.push(buf);
    this.byteOffset += buf.byteLength;
    return { byteOffset: start, byteLength: buf.byteLength };
  }

  addUint16Array(arr) {
    const aligned = this.byteOffset % 2 === 0 ? 0 : 2 - (this.byteOffset % 2);
    if (aligned > 0) {
      this.chunks.push(new Uint8Array(aligned));
      this.byteOffset += aligned;
    }
    const start = this.byteOffset;
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    this.chunks.push(buf);
    this.byteOffset += buf.byteLength;
    return { byteOffset: start, byteLength: buf.byteLength };
  }

  addUint32Array(arr) {
    const aligned = this.byteOffset % 4 === 0 ? 0 : 4 - (this.byteOffset % 4);
    if (aligned > 0) {
      this.chunks.push(new Uint8Array(aligned));
      this.byteOffset += aligned;
    }
    const start = this.byteOffset;
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    this.chunks.push(buf);
    this.byteOffset += buf.byteLength;
    return { byteOffset: start, byteLength: buf.byteLength };
  }

  addBytes(data) {
    const start = this.byteOffset;
    this.chunks.push(data);
    this.byteOffset += data.byteLength;
    return { byteOffset: start, byteLength: data.byteLength };
  }

  addPadding(align = 4) {
    const pad = align - (this.byteOffset % align);
    if (pad < align) {
      this.chunks.push(new Uint8Array(pad));
      this.byteOffset += pad;
    }
  }

  addString(str) {
    const encoder = new TextEncoder();
    const encoded = encoder.encode(str);
    return this.addBytes(Buffer.from(encoded));
  }

  toBuffer() {
    return Buffer.concat(this.chunks);
  }
}

// ── Image → base64 PNG data URI ────────────────────────────────────
function imageToDataURI(image) {
  if (typeof image === 'string') return image;
  if (image && image.data && image.width && image.height) {
    const { createCanvas } = tryRequireCanvas();
    if (createCanvas) {
      const c = createCanvas(image.width, image.height);
      const ctx = c.getContext('2d');
      const id = ctx.createImageData(image.width, image.height);
      id.data.set(image.data);
      ctx.putImageData(id, 0, 0);
      return c.toDataURL('image/png');
    }
  }
  if (image && image.dataURI) return image.dataURI;
  return null;
}

function tryRequireCanvas() {
  try { return require('canvas'); } catch { return {}; }
}

// ── Texture → glTF texture descriptor ───────────────────────────────
function convertTexture(tex, textures, images, samplers) {
  if (!tex) return undefined;
  const samplerIdx = samplers.length;
  samplers.push({
    magFilter: FILTER_LINEAR,
    minFilter: FILTER_LINEAR_MIPMAP_LINEAR,
    wrapS: WRAP_REPEAT,
    wrapT: WRAP_REPEAT
  });
  const dataURI = imageToDataURI(tex);
  if (!dataURI) return undefined;
  const imageIdx = images.length;
  images.push({ uri: dataURI, mimeType: 'image/png' });
  const texIdx = textures.length;
  textures.push({ sampler: samplerIdx, source: imageIdx });
  return texIdx;
}

// ── Determine camera node index from scene graph ────────────────────
function isCameraNode(node) {
  return node instanceof SceneNode && node.type === 'camera' ||
    (node && typeof node.fov === 'number' && (node.near !== undefined || node.position));
}

// ── Extract glTF cameras from scene ─────────────────────────────────
function extractCameras(scene) {
  const cameras = [];
  const cameraNodeMap = new Map();
  scene.traverse((node) => {
    if (isCameraNode(node)) {
      const cam = {
        type: node.type === 'orthographic' ? CAMERA_ORTHOGRAPHIC : CAMERA_PERSPECTIVE
      };
      if (cam.type === CAMERA_PERSPECTIVE) {
        cam.perspective = {
          aspectRatio: node.aspect || 16 / 9,
          yfov: (node.fov || 50) * Math.PI / 180,
          znear: node.near || 0.1,
          zfar: node.far || 1000
        };
      } else {
        cam.orthographic = {
          xmag: 1, ymag: 1,
          znear: node.near || 0.1,
          zfar: node.far || 1000
        };
      }
      cam.name = node.name || `camera_${cameras.length}`;
      cameraNodeMap.set(node, cameras.length);
      cameras.push(cam);
    }
  });
  return { cameras, cameraNodeMap };
}

// ── Extract glTF lights (KHR_lights_punctual) ──────────────────────
function extractLights(scene) {
  const lights = [];
  const lightNodeMap = new Map();
  for (const light of scene.lights || []) {
    if (!light) continue;
    const idx = lights.length;
    let type = 'directional';
    const ldef = {};
    if (light.direction) {
      type = 'directional';
      ldef.direction = [light.direction[0], light.direction[1], light.direction[2]];
    } else if (light.position && light.radius !== undefined) {
      type = 'point';
      ldef.position = [0, 0, 0];
      ldef.range = light.radius || 0;
    }
    ldef.color = light.color || [1, 1, 1];
    ldef.intensity = light.intensity || 1;
    ldef.type = type;
    lights.push(ldef);
    if (light.name) lights[lights.length - 1].name = light.name;
    lightNodeMap.set(light, idx);
  }
  return { lights, lightNodeMap };
}

// ── Collect skinning data from scene nodes ──────────────────────────
function collectSkinData(scene) {
  const skins = [];
  const jointNodeIndices = [];
  scene.traverse((node) => {
    if (node.userData && node.userData.skin) {
      const skin = node.userData.skin;
      const joints = skin.joints || [];
      const invBindMatrices = skin.invBindMatrices || [];
      const jointIndices = [];
      for (const joint of joints) {
        jointIndices.push(jointNodeIndices.length);
        jointNodeIndices.push(joint);
      }
      skins.push({
        joints: jointIndices,
        inverseBindMatrices: invBindMatrices.length > 0 ? invBindMatrices : undefined,
        skeleton: skin.skeleton || undefined,
        name: skin.name || `skin_${skins.length}`
      });
    }
  });
  return { skins, jointNodeIndices };
}

// ── Collect morph target data ───────────────────────────────────────
function collectMorphTargets(node) {
  const targets = node.userData && node.userData.morphTargets;
  if (!targets || !Array.isArray(targets) || targets.length === 0) return null;
  return targets.map((t) => ({
    name: t.name || '',
    positions: t.positions ? new Float32Array(t.positions) : null,
    normals: t.normals ? new Float32Array(t.normals) : null,
    tangents: t.tangents ? new Float32Array(t.tangents) : null
  }));
}

// ── Convert timeline tracks → glTF animations ──────────────────────
function convertAnimations(scene, nodeIndexMap) {
  const animations = [];
  const hasTimeline = scene.root && scene.root.userData && scene.root.userData.timeline;
  if (!hasTimeline) return animations;
  const timeline = scene.root.userData.timeline;
  if (!timeline.tracks || Object.keys(timeline.tracks).length === 0) return animations;
  const anim = {
    name: timeline.name || 'default',
    channels: [],
    samplers: {}
  };
  const accessors = [];
  const bufferViews = [];
  const packer = new BufferPacker();
  let duration = 0;
  const trackEntries = Object.entries(timeline.tracks);
  for (const [trackName, trackData] of trackEntries) {
    const nodeIdx = nodeIndexMap.get(trackName);
    if (nodeIdx === undefined) continue;
    const keyframes = trackData.keyframes;
    if (!keyframes || keyframes.length === 0) continue;
    duration = Math.max(duration, trackData.duration || keyframes[keyframes.length - 1].time);
    for (const kf of keyframes) {
      duration = Math.max(duration, kf.time);
    }
    const channelType = detectChannelType(keyframes);
    const samplerKey = `${trackName}_${channelType}`;
    const times = new Float32Array(keyframes.length);
    let values;
    if (channelType === 'translation') {
      values = new Float32Array(keyframes.length * 3);
      for (let i = 0; i < keyframes.length; i++) {
        times[i] = keyframes[i].time;
        const v = Array.isArray(keyframes[i].value) ? keyframes[i].value : [0, 0, 0];
        values[i * 3] = v[0]; values[i * 3 + 1] = v[1]; values[i * 3 + 2] = v[2];
      }
    } else if (channelType === 'rotation') {
      values = new Float32Array(keyframes.length * 4);
      for (let i = 0; i < keyframes.length; i++) {
        times[i] = keyframes[i].time;
        const v = Array.isArray(keyframes[i].value) ? keyframes[i].value : [0, 0, 0, 1];
        if (v.length === 3) {
          const q = eulerToQuat(v);
          values[i * 4] = q[0]; values[i * 4 + 1] = q[1]; values[i * 4 + 2] = q[2]; values[i * 4 + 3] = q[3];
        } else {
          values[i * 4] = v[0]; values[i * 4 + 1] = v[1]; values[i * 4 + 2] = v[2]; values[i * 4 + 3] = v[3];
        }
      }
    } else if (channelType === 'scale') {
      values = new Float32Array(keyframes.length * 3);
      for (let i = 0; i < keyframes.length; i++) {
        times[i] = keyframes[i].time;
        const v = Array.isArray(keyframes[i].value) ? keyframes[i].value : [1, 1, 1];
        values[i * 3] = v[0]; values[i * 3 + 1] = v[1]; values[i * 3 + 2] = v[2];
      }
    } else if (channelType === 'weights') {
      const morphCount = keyframes[0].value ? (Array.isArray(keyframes[0].value) ? keyframes[0].value.length : 1) : 1;
      values = new Float32Array(keyframes.length * morphCount);
      for (let i = 0; i < keyframes.length; i++) {
        times[i] = keyframes[i].time;
        const v = keyframes[i].value;
        if (Array.isArray(v)) {
          for (let j = 0; j < morphCount; j++) values[i * morphCount + j] = v[j] || 0;
        } else {
          values[i * morphCount] = typeof v === 'number' ? v : 0;
        }
      }
    } else {
      continue;
    }
    const timeView = packer.addFloat32Array(times);
    const timeAccessorIdx = accessors.length;
    accessors.push({
      bufferView: bufferViews.length,
      componentType: COMPONENT_FLOAT,
      count: times.length,
      type: TYPE_SCALAR,
      max: [Math.max(...times)],
      min: [Math.min(...times)]
    });
    bufferViews.push({
      buffer: 0,
      byteOffset: timeView.byteOffset,
      byteLength: timeView.byteLength
    });
    const valView = packer.addFloat32Array(values);
    const valType = channelType === 'rotation' ? TYPE_VEC4 : TYPE_VEC3;
    const valCount = channelType === 'rotation' ? values.length / 4 : values.length / 3;
    const valAccessorIdx = accessors.length;
    const valMin = [], valMax = [];
    for (let c = 0; c < (channelType === 'rotation' ? 4 : 3); c++) {
      let mn = Infinity, mx = -Infinity;
      for (let i = 0; i < valCount; i++) {
        const v = values[i * (channelType === 'rotation' ? 4 : 3) + c];
        if (v < mn) mn = v; if (v > mx) mx = v;
      }
      valMin.push(mn); valMax.push(mx);
    }
    accessors.push({
      bufferView: bufferViews.length,
      componentType: COMPONENT_FLOAT,
      count: valCount,
      type: valType,
      max: valMax,
      min: valMin
    });
    bufferViews.push({
      buffer: 0,
      byteOffset: valView.byteOffset,
      byteLength: valView.byteLength
    });
    const interp = keyframes[0].easing === 'step' ? ANIMATION_SAMPLER_STEP : ANIMATION_SAMPLER_LINEAR;
    const samplerIdx = anim.channels.length;
    anim.samplers[samplerIdx] = {
      input: timeAccessorIdx,
      output: valAccessorIdx,
      interpolation: interp
    };
    anim.channels.push({
      sampler: samplerIdx,
      target: {
        node: nodeIdx,
        path: channelType
      }
    });
  }
  if (anim.channels.length > 0) {
    anim.duration = duration;
    anim.accessors = accessors;
    anim.bufferViews = bufferViews;
    anim.bufferData = packer.toBuffer();
    animations.push(anim);
  }
  return animations;
}

function detectChannelType(keyframes) {
  if (!keyframes || keyframes.length === 0) return 'translation';
  const v = keyframes[0].value;
  if (typeof v === 'number') return 'weights';
  if (!Array.isArray(v)) return 'translation';
  if (v.length === 4) return 'rotation';
  if (v.length === 3) return 'translation';
  return 'translation';
}

// ── Scene graph → glTF node hierarchy ───────────────────────────────
function buildNodeHierarchy(scene) {
  const gltfNodes = [];
  const nodeIndexMap = new Map();
  const meshIndexMap = new Map();
  const materialIndexMap = new Map();
  const meshes = [];
  const materials = [];
  const packer = new BufferPacker();
  const bufferViews = [];
  const accessors = [];
  const textures = [];
  const images = [];
  const samplers = [];
  const nodeMeshMap = new Map();
  const nodeSkinMap = new Map();
  const nodeCameraMap = new Map();
  const nodeLightMap = new Map();
  const childIndicesMap = new Map();
  const morphTargetsMap = new Map();
  const { cameras, cameraNodeMap } = extractCameras(scene);
  const { lights, lightNodeMap } = extractLights(scene);
  const { skins, jointNodeIndices } = collectSkinData(scene);
  const allNodes = [];
  scene.traverse((node) => allNodes.push(node));
  for (const node of allNodes) {
    nodeIndexMap.set(node.name, gltfNodes.length);
    const trs = decomposeMat4(node.getWorldMatrix());
    const gltfNode = {
      name: node.name || `node_${gltfNodes.length}`
    };
    const localTrs = {
      translation: [...node.position],
      rotation: eulerToQuat(node.rotation || [0, 0, 0]),
      scale: [...node.scale]
    };
    if (localTrs.translation.some((v) => v !== 0)) gltfNode.translation = localTrs.translation;
    if (localTrs.rotation.some((v, i) => v !== [0, 0, 0, 1][i])) gltfNode.rotation = localTrs.rotation;
    if (localTrs.scale.some((v, i) => v !== [1, 1, 1][i])) gltfNode.scale = localTrs.scale;
    const meshData = getMeshData(node);
    if (meshData) {
      let meshIdx = meshIndexMap.get(meshData);
      if (meshIdx === undefined) {
        meshIdx = meshes.length;
        const material = node.material || (node.userData && node.userData.material);
        let matIdx = materialIndexMap.get(material);
        if (matIdx === undefined && material) {
          matIdx = materials.length;
          const gltfMat = convertMaterial(material);
          if (material.normalTexture) gltfMat.normalTexture = { index: convertTexture(material.normalTexture, textures, images, samplers) };
          if (material.emissiveTexture) gltfMat.emissiveTexture = { index: convertTexture(material.emissiveTexture, textures, images, samplers) };
          if (material.aoTexture) gltfMat.occlusionTexture = { index: convertTexture(material.aoTexture, textures, images, samplers) };
          materials.push(gltfMat);
          materialIndexMap.set(material, matIdx);
        }
        let normals = meshData.normals;
        if (!normals) normals = computeFlatNormals(meshData.positions, meshData.indices);
        const tangents = computeTangents(meshData.positions, normals, meshData.uvs, meshData.indices);
        const posView = packer.addFloat32Array(meshData.positions);
        const posAccIdx = accessors.length;
        const posMin = [Infinity, Infinity, Infinity], posMax = [-Infinity, -Infinity, -Infinity];
        for (let i = 0; i < meshData.positions.length; i += 3) {
          for (let c = 0; c < 3; c++) {
            posMin[c] = Math.min(posMin[c], meshData.positions[i + c]);
            posMax[c] = Math.max(posMax[c], meshData.positions[i + c]);
          }
        }
        accessors.push({
          bufferView: bufferViews.length,
          componentType: COMPONENT_FLOAT,
          count: meshData.positions.length / 3,
          type: TYPE_VEC3,
          min: posMin,
          max: posMax
        });
        bufferViews.push({
          buffer: 0,
          byteOffset: posView.byteOffset,
          byteLength: posView.byteLength,
          target: 34962
        });
        const prim = { attributes: { POSITION: posAccIdx } };
        const nrmView = packer.addFloat32Array(normals);
        const nrmAccIdx = accessors.length;
        accessors.push({
          bufferView: bufferViews.length,
          componentType: COMPONENT_FLOAT,
          count: normals.length / 3,
          type: TYPE_VEC3
        });
        bufferViews.push({
          buffer: 0,
          byteOffset: nrmView.byteOffset,
          byteLength: nrmView.byteLength,
          target: 34962
        });
        prim.attributes.NORMAL = nrmAccIdx;
        if (meshData.uvs && meshData.uvs.length > 0) {
          const uvView = packer.addFloat32Array(meshData.uvs);
          const uvAccIdx = accessors.length;
          accessors.push({
            bufferView: bufferViews.length,
            componentType: COMPONENT_FLOAT,
            count: meshData.uvs.length / 2,
            type: TYPE_VEC2
          });
          bufferViews.push({
            buffer: 0,
            byteOffset: uvView.byteOffset,
            byteLength: uvView.byteLength,
            target: 34962
          });
          prim.attributes.TEXCOORD_0 = uvAccIdx;
        }
        if (tangents) {
          const tanView = packer.addFloat32Array(tangents);
          const tanAccIdx = accessors.length;
          accessors.push({
            bufferView: bufferViews.length,
            componentType: COMPONENT_FLOAT,
            count: tangents.length / 4,
            type: TYPE_VEC4
          });
          bufferViews.push({
            buffer: 0,
            byteOffset: tanView.byteOffset,
            byteLength: tanView.byteLength,
            target: 34962
          });
          prim.attributes.TANGENT = tanAccIdx;
        }
        const useUint32 = meshData.positions.length / 3 > 65535;
        const idxView = useUint32
          ? packer.addUint32Array(new Uint32Array(meshData.indices))
          : packer.addUint16Array(meshData.indices);
        const idxAccIdx = accessors.length;
        accessors.push({
          bufferView: bufferViews.length,
          componentType: useUint32 ? COMPONENT_UNSIGNED_INT : COMPONENT_UNSIGNED_SHORT,
          count: meshData.indices.length,
          type: TYPE_SCALAR
        });
        bufferViews.push({
          buffer: 0,
          byteOffset: idxView.byteOffset,
          byteLength: idxView.byteLength,
          target: 34963
        });
        prim.indices = idxAccIdx;
        if (matIdx !== undefined) prim.material = matIdx;
        const morphTargets = collectMorphTargets(node);
        if (morphTargets) {
          prim.targets = [];
          const morphAccIndices = [];
          for (const target of morphTargets) {
            const tDef = {};
            if (target.positions) {
              const tvView = packer.addFloat32Array(target.positions);
              const tvAccIdx = accessors.length;
              accessors.push({
                bufferView: bufferViews.length,
                componentType: COMPONENT_FLOAT,
                count: target.positions.length / 3,
                type: TYPE_VEC3
              });
              bufferViews.push({
                buffer: 0,
                byteOffset: tvView.byteOffset,
                byteLength: tvView.byteLength,
                target: 34962
              });
              tDef.POSITION = tvAccIdx;
            }
            if (target.normals) {
              const tnView = packer.addFloat32Array(target.normals);
              const tnAccIdx = accessors.length;
              accessors.push({
                bufferView: bufferViews.length,
                componentType: COMPONENT_FLOAT,
                count: target.normals.length / 3,
                type: TYPE_VEC3
              });
              bufferViews.push({
                buffer: 0,
                byteOffset: tnView.byteOffset,
                byteLength: tnView.byteLength,
                target: 34962
              });
              tDef.NORMAL = tnAccIdx;
            }
            if (target.tangents) {
              const ttView = packer.addFloat32Array(target.tangents);
              const ttAccIdx = accessors.length;
              accessors.push({
                bufferView: bufferViews.length,
                componentType: COMPONENT_FLOAT,
                count: target.tangents.length / 4,
                type: TYPE_VEC4
              });
              bufferViews.push({
                buffer: 0,
                byteOffset: ttView.byteOffset,
                byteLength: ttView.byteLength,
                target: 34962
              });
              tDef.TANGENT = ttAccIdx;
            }
            prim.targets.push(tDef);
            morphAccIndices.push(morphAccIndices.length);
          }
          morphTargetsMap.set(meshIdx, {
            names: morphTargets.map((t) => t.name),
            count: morphTargets.length
          });
        }
        meshes.push({ primitives: [prim], name: node.name || `mesh_${meshIdx}` });
        meshIndexMap.set(meshData, meshIdx);
      }
      nodeMeshMap.set(node, meshIdx);
      gltfNode.mesh = meshIdx;
      const morphInfo = morphTargetsMap.get(meshIdx);
      if (morphInfo && node.userData && node.userData.morphWeights) {
        gltfNode.weights = [...node.userData.morphWeights];
      }
    }
    if (cameraNodeMap.has(node)) {
      gltfNode.camera = cameraNodeMap.get(node);
      nodeCameraMap.set(node, gltfNode.camera);
    }
    if (lightNodeMap.has(node)) {
      if (!gltfNode.extensions) gltfNode.extensions = {};
      gltfNode.extensions.KHR_lights_punctual = { light: lightNodeMap.get(node) };
    }
    const skinIdx = skins.findIndex((s) => {
      for (const ji of s.joints) {
        const jn = jointNodeIndices[ji];
        if (jn === node) return true;
      }
      return false;
    });
    if (skinIdx >= 0) {
      gltfNode.skin = skinIdx;
      nodeSkinMap.set(node, skinIdx);
    }
    const childIndices = [];
    for (const child of node.children) {
      const childIdx = nodeIndexMap.get(child.name);
      if (childIdx !== undefined) childIndices.push(childIdx);
    }
    if (childIndices.length > 0) gltfNode.children = childIndices;
    gltfNodes.push(gltfNode);
  }
  return {
    gltfNodes,
    nodeIndexMap,
    meshes,
    materials,
    accessors,
    bufferViews,
    packer,
    textures,
    images,
    samplers,
    cameras,
    lights,
    skins,
    nodeMeshMap,
    nodeSkinMap,
    nodeCameraMap,
    nodeLightMap,
    morphTargetsMap
  };
}

// ── Encode base64 for embedded textures ─────────────────────────────
function toBase64(buffer) {
  return buffer.toString('base64');
}

// ── Build the final glTF JSON ───────────────────────────────────────
function buildGltfJson(hierarchy) {
  const {
    gltfNodes, meshes, materials, accessors, bufferViews,
    textures, images, samplers, cameras, lights, skins, morphTargetsMap
  } = hierarchy;
  const json = {
    asset: {
      version: '2.0',
      generator: 'VENGIANCE Export Pipeline v1.0'
    },
    scene: 0,
    scenes: [{ name: 'Scene', nodes: [0] }],
    nodes: gltfNodes,
    meshes: meshes,
    accessors: accessors,
    bufferViews: bufferViews,
    buffers: [{ byteLength: 0 }]
  };
  if (materials.length > 0) json.materials = materials;
  if (cameras.length > 0) json.cameras = cameras;
  if (samplers.length > 0) json.samplers = samplers;
  if (images.length > 0) json.images = images;
  if (textures.length > 0) json.textures = textures;
  if (skins.length > 0) json.skins = skins;
  if (lights.length > 0) {
    json.extensionsUsed = json.extensionsUsed || [];
    json.extensionsUsed.push('KHR_lights_punctual');
    json.extensions = json.extensions || {};
    json.extensions.KHR_lights_punctual = { lights };
  }
  for (const [meshIdx, morphInfo] of morphTargetsMap) {
    if (json.meshes[meshIdx] && morphInfo.names.length > 0) {
      json.meshes[meshIdx].extras = json.meshes[meshIdx].extras || {};
      json.meshes[meshIdx].extras.morphTargetNames = morphInfo.names;
    }
  }
  return json;
}

// ── Build the final glTF JSON with animations ──────────────────────
function buildGltfJsonWithAnims(hierarchy, animations) {
  const json = buildGltfJson(hierarchy);
  if (animations.length === 0) return { json, animBuffer: null };
  let totalAnimBytes = 0;
  for (const anim of animations) totalAnimBytes += anim.bufferData.byteLength;
  const mergedAnimBuffer = Buffer.alloc(totalAnimBytes);
  let offset = 0;
  const animAccessors = [];
  const animBufferViews = [];
  for (const anim of animations) {
    anim.bufferData.copy(mergedAnimBuffer, offset);
    const byteOffset = offset;
    for (const acc of anim.accessors) {
      animAccessors.push({
        ...acc,
        bufferView: json.bufferViews.length + (acc.bufferView - 0)
      });
    }
    for (const bv of anim.bufferViews) {
      animBufferViews.push({
        ...bv,
        byteOffset: bv.byteOffset + byteOffset
      });
    }
    offset += anim.bufferData.byteLength;
  }
  for (const bv of animBufferViews) json.bufferViews.push(bv);
  for (const acc of anim.accessors) {
    json.accessors.push({
      ...acc,
      bufferView: json.bufferViews.length - anim.accessors.indexOf(acc) - 1
    });
  }
  json.animations = [];
  let accessorOffset = json.accessors.length - animAccessors.length;
  let bvOffset = json.bufferViews.length - animBufferViews.length;
  for (const anim of animations) {
    const gltfAnim = { name: anim.name || 'animation', channels: [], samplers: [] };
    for (const ch of anim.channels) {
      gltfAnim.channels.push({
        sampler: ch.sampler,
        target: ch.target
      });
    }
    const samplerEntries = Object.entries(anim.samplers);
    for (const [key, s] of samplerEntries) {
      gltfAnim.samplers.push({
        input: json.accessors.length - anim.accessors.length + parseInt(key.split('_')[0]) || s.input,
        output: json.accessors.length - anim.accessors.length + parseInt(key.split('_')[1]) || s.output,
        interpolation: s.interpolation
      });
    }
    json.animations.push(gltfAnim);
  }
  return { json, animBuffer: mergedAnimBuffer };
}

// ── Assemble final accessor indices after merging ──────────────────
function remapAccessorIndices(json, animAccessors, animBufferViews, animCount) {
  if (json.animations) {
    for (const anim of json.animations) {
      for (const ch of anim.channels) {
        ch.sampler = ch.sampler;
      }
    }
  }
}

// ── GLB binary encoding ────────────────────────────────────────────
function encodeGLB(json, binBuffer) {
  const jsonStr = JSON.stringify(json);
  const jsonEncoded = Buffer.from(jsonStr, 'utf8');
  const jsonPadded = Buffer.alloc(Math.ceil(jsonEncoded.byteLength / 4) * 4, 0x20);
  jsonEncoded.copy(jsonPadded);
  let totalLength = 12 + 8 + jsonPadded.byteLength;
  if (binBuffer && binBuffer.byteLength > 0) {
    const binPadded = Buffer.alloc(Math.ceil(binBuffer.byteLength / 4) * 4, 0x00);
    binBuffer.copy(binPadded);
    totalLength += 8 + binPadded.byteLength;
    const header = Buffer.alloc(12);
    header.writeUInt32LE(GLB_MAGIC, 0);
    header.writeUInt32LE(GLTF_VERSION, 4);
    header.writeUInt32LE(totalLength, 8);
    const jsonChunk = Buffer.alloc(8);
    jsonChunk.writeUInt32LE(jsonPadded.byteLength, 0);
    jsonChunk.writeUInt32LE(GLB_JSON_CHUNK, 4);
    const binChunk = Buffer.alloc(8);
    binChunk.writeUInt32LE(binPadded.byteLength, 0);
    binChunk.writeUInt32LE(GLB_BIN_CHUNK, 4);
    return Buffer.concat([header, jsonChunk, jsonPadded, binChunk, binPadded]);
  }
  const header = Buffer.alloc(12);
  header.writeUInt32LE(GLB_MAGIC, 0);
  header.writeUInt32LE(GLTF_VERSION, 4);
  header.writeUInt32LE(totalLength, 8);
  const jsonChunk = Buffer.alloc(8);
  jsonChunk.writeUInt32LE(jsonPadded.byteLength, 0);
  jsonChunk.writeUInt32LE(GLB_JSON_CHUNK, 4);
  return Buffer.concat([header, jsonChunk, jsonPadded]);
}

// ══════════════════════════════════════════════════════════════════════
//  Exporter class
// ══════════════════════════════════════════════════════════════════════

export class Exporter {
  constructor(options = {}) {
    this.options = {
      binary: true,
      includeAnimations: true,
      includeMaterials: true,
      includeCameras: true,
      includeLights: true,
      applyTransform: false,
      preserveHierarchy: true,
      ...options
    };
  }

  exportGLB(scene) {
    if (!scene || !scene.root) throw new Error('Exporter.exportGLB: scene is required');
    const hierarchy = buildNodeHierarchy(scene);
    const anims = this.options.includeAnimations
      ? convertAnimations(scene, hierarchy.nodeIndexMap)
      : [];
    const { json, animBuffer } = buildGltfJsonWithAnims(hierarchy, anims);
    json.buffers[0].byteLength = hierarchy.packer.byteOffset + (animBuffer ? animBuffer.byteLength : 0);
    let binBuffer = hierarchy.packer.toBuffer();
    if (animBuffer && animBuffer.byteLength > 0) {
      binBuffer = Buffer.concat([binBuffer, animBuffer]);
    }
    return encodeGLB(json, binBuffer);
  }

  exportOBJ(scene) {
    if (!scene || !scene.root) throw new Error('Exporter.exportOBJ: scene is required');
    const lines = [];
    let vertexOffset = 1;
    let normalOffset = 1;
    let uvOffset = 1;
    lines.push('# VENGIANCE OBJ Export');
    lines.push('# https://vengiance.dev');
    lines.push(`# Generated ${new Date().toISOString()}`);
    lines.push('');
    const materialNames = new Map();
    const materialEntries = [];
    scene.traverse((node) => {
      const meshData = getMeshData(node);
      if (!meshData) return;
      const material = node.material || (node.userData && node.userData.material);
      let matName = 'default_material';
      if (material) {
        if (!materialNames.has(material)) {
          matName = `mat_${materialNames.size}`;
          materialNames.set(material, matName);
          materialEntries.push({ name: matName, material });
        } else {
          matName = materialNames.get(material);
        }
      }
      lines.push(`g ${node.name || 'unnamed'}`);
      lines.push(`usemtl ${matName}`);
      const positions = meshData.positions;
      const normals = meshData.normals;
      const uvs = meshData.uvs;
      const indices = meshData.indices;
      for (let i = 0; i < positions.length; i += 3) {
        lines.push(`v ${positions[i].toFixed(6)} ${positions[i + 1].toFixed(6)} ${positions[i + 2].toFixed(6)}`);
      }
      if (normals) {
        for (let i = 0; i < normals.length; i += 3) {
          lines.push(`vn ${normals[i].toFixed(6)} ${normals[i + 1].toFixed(6)} ${normals[i + 2].toFixed(6)}`);
        }
      }
      if (uvs) {
        for (let i = 0; i < uvs.length; i += 2) {
          lines.push(`vt ${uvs[i].toFixed(6)} ${uvs[i + 1].toFixed(6)}`);
        }
      }
      for (let i = 0; i < indices.length; i += 3) {
        const a = indices[i] + vertexOffset;
        const b = indices[i + 1] + vertexOffset;
        const c = indices[i + 2] + vertexOffset;
        const hasUV = uvs && uvs.length > 0;
        const hasNrm = normals && normals.length > 0;
        if (hasUV && hasNrm) {
          lines.push(`f ${a}/${a - vertexOffset + uvOffset}/${a - vertexOffset + normalOffset} ${b}/${b - vertexOffset + uvOffset}/${b - vertexOffset + normalOffset} ${c}/${c - vertexOffset + uvOffset}/${c - vertexOffset + normalOffset}`);
        } else if (hasNrm) {
          lines.push(`f ${a}//${a - vertexOffset + normalOffset} ${b}//${b - vertexOffset + normalOffset} ${c}//${c - vertexOffset + normalOffset}`);
        } else if (hasUV) {
          lines.push(`f ${a}/${a - vertexOffset + uvOffset} ${b}/${b - vertexOffset + uvOffset} ${c}/${c - vertexOffset + uvOffset}`);
        } else {
          lines.push(`f ${a} ${b} ${c}`);
        }
      }
      vertexOffset += positions.length / 3;
      if (normals) normalOffset += normals.length / 3;
      if (uvs) uvOffset += uvs.length / 2;
      lines.push('');
    });
    if (materialEntries.length > 0) {
      lines.unshift(`mtllib scene.mtl`);
      lines.push('');
    }
    return lines.join('\n');
  }

  exportMTL(materials) {
    if (!materials || materials.length === 0) {
      return '# VENGIANCE MTL Export - No materials\nnewmtl default_material\nKd 0.5 0.5 0.5\nKa 0.0 0.0 0.0\nNs 50.0\nd 1.0\nillum 2\n';
    }
    const lines = ['# VENGIANCE MTL Export', '# Generated ' + new Date().toISOString(), ''];
    for (const mat of materials) {
      const src = mat.material || mat;
      const data = src.toShaderData ? src.toShaderData() : src;
      const name = mat.name || `material_${lines.length}`;
      lines.push(`newmtl project`);
      const color = data.color || [0.5, 0.5, 0.5];
      lines.push(`Kd ${color[0].toFixed(4)} ${color[1].toFixed(4)} ${color[2].toFixed(4)}`);
      lines.push(`Ka 0.0000 0.0000 0.0000`);
      const roughness = data.roughness ?? 0.5;
      lines.push(`Ns ${(1 - roughness) * 900 + 10}`);
      const metalness = data.metalness ?? data.metallic ?? 0;
      lines.push(`Ks ${(metalness * 0.5).toFixed(4)} ${(metalness * 0.5).toFixed(4)} ${(metalness * 0.5).toFixed(4)}`);
      const alpha = color.length > 3 ? color[3] : 1;
      lines.push(`d ${alpha.toFixed(4)}`);
      lines.push(`illum 2`);
      lines.push('');
    }
    return lines.join('\n');
  }
}

// ══════════════════════════════════════════════════════════════════════
//  Convenience functions (standalone, no class needed)
// ══════════════════════════════════════════════════════════════════════

export function exportGLB(scene, options = {}) {
  const exp = new Exporter(options);
  return exp.exportGLB(scene);
}

export function exportOBJ(scene, options = {}) {
  const exp = new Exporter(options);
  return exp.exportOBJ(scene);
}

export function exportMTL(materials, options = {}) {
  const exp = new Exporter(options);
  return exp.exportMTL(materials);
}

export default Exporter;
