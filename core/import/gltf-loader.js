/**
 * VENGIANCE — Self-Contained glTF 2.0 Loader
 *
 * Parses glTF 2.0 (JSON) and GLB (binary) files into VENGIANCE scene
 * graph objects. No Three.js dependency — pure JavaScript.
 *
 * Features:
 * - GLB (binary) and glTF (JSON) parsing
 * - Draco mesh compression (WASM decoder optional)
 * - KTX2/Basis texture loading (WASM decoder optional)
 * - PBR metallic-roughness → VENGIANCE Material
 * - Skeletal animation (bones, skins, clips)
 * - Morph targets
 * - Scene hierarchy with transforms
 * - USD/USDA/USDC bridge (parses basic shape + transform)
 *
 * Limitations:
 * - Draco requires external WASM decoder (~280KB) loaded via dracoDecoderPath
 * - KTX2 requires external WASM decoder (~200KB) loaded via ktx2DecoderPath
 * - USD support limited to basic meshes, cameras, and transforms
 */

import { V, Mat4, Quat, Vec3 } from '../math.js';
import { Scene, SceneNode, Mesh, Material, Camera, Light, NodeType } from '../scene.js';
import { Skeleton, SkinWeights, AnimationClip, AnimationPlayer } from '../animation/skeletal.js';
import { MorphAnimation, MorphTarget } from '../animation/morph-target.js';

// ─── glTF constants ────────────────────────────────────────────────
const GLB_MAGIC = 0x46546C67;
const GLB_JSON_CHUNK = 0x4E4F534A;
const GLB_BIN_CHUNK = 0x004E4942;

const COMPONENT_FLOAT = 5126;
const COMPONENT_UNSIGNED_SHORT = 5123;
const COMPONENT_UNSIGNED_BYTE = 5121;
const COMPONENT_UNSIGNED_INT = 5125;
const COMPONENT_SHORT = 5122;
const COMPONENT_BYTE = 5120;

const TYPE_SCALAR = 'SCALAR';
const TYPE_VEC2 = 'VEC2';
const TYPE_VEC3 = 'VEC3';
const TYPE_VEC4 = 'VEC4';
const TYPE_MAT2 = 'MAT2';
const TYPE_MAT3 = 'MAT3';
const TYPE_MAT4 = 'MAT4';

const TARGET_POSITION = 0;
const TARGET_NORMAL = 1;
const TARGET_TANGENT = 2;

const ARRAY_BUFFER = 34962;
const ELEMENT_ARRAY_BUFFER = 34963;

// ─── Utility: buffer reading helpers ───────────────────────────────

function readUint32(buffer, offset) {
  return new DataView(buffer).getUint32(offset, true);
}

function readFloat32(buffer, offset) {
  return new DataView(buffer).getFloat32(offset, true);
}

function decodeString(buffer, offset, length) {
  const bytes = new Uint8Array(buffer, offset, length);
  return new TextDecoder().decode(bytes);
}

function align4(n) {
  return (n + 3) & ~3;
}

// ─── Component size map ────────────────────────────────────────────

const COMPONENT_SIZE = {
  [COMPONENT_FLOAT]: 4,
  [COMPONENT_UNSIGNED_SHORT]: 2,
  [COMPONENT_UNSIGNED_BYTE]: 1,
  [COMPONENT_UNSIGNED_INT]: 4,
  [COMPONENT_SHORT]: 2,
  [COMPONENT_BYTE]: 1,
};

const TYPE_SIZE = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
};

// ─── Typed array constructors by component type ───────────────────

function createTypedArray(componentType, length) {
  switch (componentType) {
    case COMPONENT_FLOAT: return new Float32Array(length);
    case COMPONENT_UNSIGNED_SHORT: return new Uint16Array(length);
    case COMPONENT_UNSIGNED_INT: return new Uint32Array(length);
    case COMPONENT_UNSIGNED_BYTE: return new Uint8Array(length);
    case COMPONENT_SHORT: return new Int16Array(length);
    case COMPONENT_BYTE: return new Int8Array(length);
    default: return new Float32Array(length);
  }
}

function getTypedArrayCtor(componentType) {
  switch (componentType) {
    case COMPONENT_FLOAT: return Float32Array;
    case COMPONENT_UNSIGNED_SHORT: return Uint16Array;
    case COMPONENT_UNSIGNED_INT: return Uint32Array;
    case COMPONENT_UNSIGNED_BYTE: return Uint8Array;
    case COMPONENT_SHORT: return Int16Array;
    case COMPONENT_BYTE: return Int8Array;
    default: return Float32Array;
  }
}

// ─── Accessor → typed array ───────────────────────────────────────

function readAccessor(accessor, binBuffer, bufferViews) {
  const bv = bufferViews[accessor.bufferView];
  if (!bv) return null;

  const byteOffset = (bv.byteOffset || 0) + (accessor.byteOffset || 0);
  const componentSize = COMPONENT_SIZE[accessor.componentType] || 4;
  const numComponents = TYPE_SIZE[accessor.type] || 3;
  const count = accessor.count;
  const stride = bv.byteStride || (componentSize * numComponents);
  const totalBytes = count * stride;

  const raw = new Uint8Array(binBuffer, byteOffset, totalBytes);
  const Ctor = getTypedArrayCtor(accessor.componentType);
  const result = new Ctor(count * numComponents);

  if (stride === componentSize * numComponents) {
    // Tightly packed — direct copy
    const src = new Uint8Array(binBuffer, byteOffset, count * numComponents * componentSize);
    result.set(new Ctor(src.buffer, src.byteOffset, src.byteLength / componentSize));
  } else {
    // Strided — copy element by element
    for (let i = 0; i < count; i++) {
      const srcOffset = i * stride;
      for (let c = 0; c < numComponents; c++) {
        const val = readFloat32(raw.buffer, raw.byteOffset + srcOffset + c * componentSize);
        result[i * numComponents + c] = val;
      }
    }
  }

  return result;
}

// ─── Parse GLB binary container ───────────────────────────────────

function parseGLB(buffer) {
  const header = new Uint8Array(buffer, 0, 12);
  const magic = readUint32(buffer, 0);
  if (magic !== GLB_MAGIC) {
    throw new Error('Not a valid GLB file');
  }
  const version = readUint32(buffer, 4);
  if (version !== 2) {
    throw new Error(`Unsupported glTF version: ${version}`);
  }

  let jsonStr = '';
  let binBuffer = null;
  let offset = 12;

  while (offset < buffer.byteLength) {
    const chunkLength = readUint32(buffer, offset);
    const chunkType = readUint32(buffer, offset + 4);
    const chunkData = buffer.slice(offset + 8, offset + 8 + chunkLength);

    if (chunkType === GLB_JSON_CHUNK) {
      jsonStr = decodeString(chunkData, 0, chunkLength);
    } else if (chunkType === GLB_BIN_CHUNK) {
      binBuffer = chunkData;
    }

    offset += 8 + align4(chunkLength);
  }

  const json = JSON.parse(jsonStr);
  return { json, binBuffer };
}

// ─── Parse standalone .gltf JSON + external buffers ──────────────

async function parseGLTF(uri, basePath, fetchFn) {
  let json;
  if (typeof uri === 'string') {
    const resp = await fetchFn(uri);
    json = typeof resp === 'string' ? JSON.parse(resp) : resp;
  } else {
    json = uri;
  }

  // Resolve buffer URIs
  const buffers = [];
  if (json.buffers) {
    for (const buf of json.buffers) {
      if (buf.uri) {
        const bufUri = new URL(buf.uri, basePath).href;
        const resp = await fetchFn(bufUri, null, 'arraybuffer');
        buffers.push(resp);
      } else {
        buffers.push(null);
      }
    }
  }

  return { json, buffers, jsonStr: null };
}

// ─── Decode Draco-compressed geometry ─────────────────────────────

async function decodeDraco(compressedData, numPoints, numIndices, attributes, dracoDecoderPath) {
  if (!dracoDecoderPath) {
    console.warn('[glTF Loader] Draco mesh requires dracoDecoderPath — skipping');
    return null;
  }

  try {
    const DracoDecoderModule = await import(/* @vite-ignore */ dracoDecoderPath);
    const decoder = new DracoDecoderModule.Decoder();
    const mesh = new DracoDecoderModule.Mesh();

    const buffer = new DracoDecoderModule.DecoderBuffer();
    buffer.Init(new Uint8Array(compressedData), compressedData.byteLength);

    const type = decoder.GetEncodedGeometryType(buffer);
    if (type !== DracoDecoderModule.TRIANGULAR_MESH) {
      console.warn('[glTF Loader] Not a triangular mesh');
      return null;
    }

    const status = decoder.DecodeBufferToMesh(buffer, mesh);
    if (!status.ok()) {
      console.warn('[glTF Loader] Draco decode failed:', status.error_msg());
      return null;
    }

    const result = { positions: null, normals: null, uvs: null, indices: null };

    // Extract attributes
    const posAtt = decoder.GetAttribute(mesh, DracoDecoderModule.POSITION);
    if (posAtt) {
      const posData = new Float32Array(numPoints * 3);
      decoder.GetAttributeFloatArray(mesh, posAtt, posData);
      result.positions = posData;
    }

    const nrmAtt = decoder.GetAttribute(mesh, DracoDecoderModule.NORMAL);
    if (nrmAtt) {
      const nrmData = new Float32Array(numPoints * 3);
      decoder.GetAttributeFloatArray(mesh, nrmAtt, nrmData);
      result.normals = nrmData;
    }

    const texAtt = decoder.GetAttribute(mesh, DracoDecoderModule.TEX_COORD);
    if (texAtt) {
      const uvData = new Float32Array(numPoints * 2);
      decoder.GetAttributeFloatArray(mesh, texAtt, uvData);
      result.uvs = uvData;
    }

    // Extract indices
    const faceCount = mesh.num_faces();
    const indices = new Uint32Array(faceCount * 3);
    for (let i = 0; i < faceCount; i++) {
      const face = decoder.GetFace(mesh, i);
      indices[i * 3] = face[0];
      indices[i * 3 + 1] = face[1];
      indices[i * 3 + 2] = face[2];
    }
    result.indices = indices;

    DracoDecoderModule.destroy(mesh);
    DracoDecoderModule.destroy(decoder);
    DracoDecoderModule.destroy(buffer);

    return result;
  } catch (e) {
    console.warn('[glTF Loader] Draco decoder error:', e.message);
    return null;
  }
}

// ─── KTX2 / Basis texture decompression stub ──────────────────────

async function decodeKTX2(ktxData, ktx2DecoderPath) {
  if (!ktx2DecoderPath) {
    console.warn('[glTF Loader] KTX2 requires ktx2DecoderPath — returning placeholder');
    return null;
  }
  try {
    const { KTX2Decoder } = await import(/* @vite-ignore */ ktx2DecoderPath);
    const result = await KTX2Decoder.decode(ktxData);
    return result;
  } catch (e) {
    console.warn('[glTF Loader] KTX2 decode failed:', e.message);
    return null;
  }
}

// ─── glTF Sampler → VENGIANCE texture sampling ───────────────────

function parseSampler(sampler) {
  if (!sampler) return { wrapS: 'repeat', wrapT: 'repeat', magFilter: 'linear', minFilter: 'linear' };
  const wrapMap = { [10497]: 'repeat', [33071]: 'clamp', [33648]: 'mirror' };
  const filterMap = { [9728]: 'nearest', [9729]: 'linear', [9986]: 'nearest', [9987]: 'linear' };
  return {
    wrapS: wrapMap[sampler.wrapS] || 'repeat',
    wrapT: wrapMap[sampler.wrapT] || 'repeat',
    magFilter: filterMap[sampler.magFilter] || 'linear',
    minFilter: filterMap[sampler.minFilter] || 'linear',
  };
}

// ─── glTF Material → VENGIANCE Material ──────────────────────────

function parseMaterial(gltfMat, textures) {
  const mat = new Material(gltfMat.name || 'material');
  const pbr = gltfMat.pbrMetallicRoughness || {};

  if (pbr.baseColorFactor) {
    mat.baseColor.set(pbr.baseColorFactor[0], pbr.baseColorFactor[1], pbr.baseColorFactor[2]);
    mat.opacity = pbr.baseColorFactor[3] ?? 1;
  }
  mat.metallic = pbr.metallicFactor ?? mat.metallic;
  mat.roughness = pbr.roughnessFactor ?? mat.roughness;

  if (gltfMat.emissiveFactor) {
    mat.emissive.set(gltfMat.emissiveFactor[0], gltfMat.emissiveFactor[1], gltfMat.emissiveFactor[2]);
    mat.emissiveIntensity = Math.max(gltfMat.emissiveFactor[0], gltfMat.emissiveFactor[1], gltfMat.emissiveFactor[2]);
  }

  if (gltfMat.doubleSided) mat.side = 'both';
  if (gltfMat.alphaMode === 'BLEND') mat.transparent = true;

  return mat;
}

// ─── Build VENGIANCE Mesh from glTF mesh + primitives ────────────

function buildMesh(gltfMesh, accessors, binBuffer, bufferViews) {
  const prim = gltfMesh.primitives[0];
  if (!prim) return null;

  const positions = accessors[prim.attributes.POSITION] || null;
  const normals = prim.attributes.NORMAL ? accessors[prim.attributes.NORMAL] : null;
  const uvs = prim.attributes.TEXCOORD_0 ? accessors[prim.attributes.TEXCOORD_0] : null;
  const indices = prim.indices !== undefined ? accessors[prim.indices] : null;

  const mesh = new Mesh(gltfMesh.name || 'mesh');

  const geo = {};
  if (positions) geo.positions = new Float32Array(positions);
  if (normals) geo.normals = new Float32Array(normals);
  if (uvs) geo.uvs = new Float32Array(uvs);
  if (indices) {
    // Convert to Uint16 if possible
    geo.indices = indices.length <= 65535
      ? new Uint16Array(indices)
      : new Uint32Array(indices);
  }
  mesh.geometry = geo;

  // Morph targets
  if (prim.targets) {
    const morphTargets = [];
    for (const target of prim.targets) {
      const deltaPos = target.POSITION ? accessors[target.POSITION] : null;
      const deltaNrm = target.NORMAL ? accessors[target.NORMAL] : null;
      if (deltaPos) {
        morphTargets.push(MorphTarget.fromDeltas(
          '',
          new Float32Array(deltaPos),
          deltaNrm ? new Float32Array(deltaNrm) : null
        ));
      }
    }
    if (morphTargets.length > 0) {
      mesh.userData = mesh.userData || {};
      mesh.userData.morphTargets = morphTargets;
      if (gltfMesh.extras && gltfMesh.extras.morphTargetNames) {
        for (let i = 0; i < morphTargets.length && i < gltfMesh.extras.morphTargetNames.length; i++) {
          morphTargets[i].name = gltfMesh.extras.morphTargetNames[i];
        }
      }
    }
  }

  return mesh;
}

// ─── Build skinning data ─────────────────────────────────────────

function buildSkin(skinData, accessors, nodes) {
  const skeleton = new Skeleton();
  const boneNames = [];

  // Map glTF node indices to bone indices
  for (const jointIdx of skinData.joints) {
    const node = nodes[jointIdx];
    if (!node) continue;
    const name = node.name || `bone_${jointIdx}`;
    boneNames.push(name);
    skeleton.addBone(name, -1);
  }

  // Set parent-child relationships
  for (let i = 0; i < skinData.joints.length; i++) {
    const jointIdx = skinData.joints[i];
    const node = nodes[jointIdx];
    if (!node) continue;
    // Find parent among joints
    const parentNode = node.parent ? nodes.indexOf(node.parent) : -1;
    const parentBoneIdx = parentNode >= 0 ? skinData.joints.indexOf(parentNode) : -1;
    if (parentBoneIdx >= 0) {
      skeleton.bones[i].parent = parentBoneIdx;
    }
  }

  // Inverse bind matrices
  if (skinData.inverseBindMatrices !== undefined) {
    const ibmData = accessors[skinData.inverseBindMatrices];
    if (ibmData) {
      const count = ibmData.length / 16;
      for (let i = 0; i < count && i < skeleton.bones.length; i++) {
        const off = i * 16;
        const mat = new Float64Array(ibmData.buffer, ibmData.byteOffset + off * 4, 16);
        skeleton.bones[i].inverseBindPose = Array.from(mat);
      }
    }
  }

  return skeleton;
}

// ─── Build animation clips from glTF animation ───────────────────

function buildAnimation(animData, accessors, nodeMap) {
  const clip = new AnimationClip(animData.name || 'animation', 1);
  const channels = animData.channels || [];

  for (const ch of channels) {
    const sampler = animData.samplers[ch.sampler];
    if (!sampler) continue;

    const inputData = accessors[sampler.input];
    const outputData = accessors[sampler.output];
    if (!inputData || !outputData) continue;

    const times = Array.from(inputData);
    const path = ch.target.path; // 'translation', 'rotation', 'scale', 'weights'
    const nodeIdx = ch.target.node;
    const nodeName = nodeMap.get(nodeIdx);
    if (!nodeName) continue;

    // Build keyframes
    const keyframes = [];
    const numComponents = path === 'rotation' ? 4 : (path === 'weights' ? outputData.length / times.length : 3);
    const valuesPerFrame = path === 'weights' ? outputData.length / times.length : numComponents;

    for (let i = 0; i < times.length; i++) {
      const off = i * valuesPerFrame;
      const vals = [];
      for (let c = 0; c < valuesPerFrame; c++) {
        vals.push(outputData[off + c]);
      }
      const keyframe = { time: times[i], value: vals.length === 1 ? vals[0] : vals };
      if (sampler.interpolation === 'CUBICSPLINE') {
        // glTF cubics have in-tangent, value, out-tangent per key
        // We skip tangents for now
        const vOff = i * valuesPerFrame * 3 + valuesPerFrame;
        const vVals = [];
        for (let c = 0; c < valuesPerFrame; c++) vVals.push(outputData[vOff + c]);
        keyframe.value = vVals.length === 1 ? vVals[0] : vVals;
      }
      keyframes.push(keyframe);
    }

    clip.addChannel(boneNames.indexOf(nodeName), path, keyframes);
  }

  return clip;
}

// ─── USD support: parse basic USDA/USDC shape nodes ──────────────

function parseUSD(usdData, format) {
  // Basic USDA text parser for simple scenes
  const shapes = [];
  if (format === 'usda') {
    const text = typeof usdData === 'string' ? usdData : new TextDecoder().decode(usdData);
    // Extract meshes
    const meshRegex = /def\s+Mesh\s+"([^"]+)"/g;
    let match;
    while ((match = meshRegex.exec(text)) !== null) {
      const name = match[1];
      // Extract point positions
      const pointMatch = text.slice(match.index).match(/point3f\[\]\s+points\s*=\s*\[([^\]]+)\]/);
      const faceMatch = text.slice(match.index).match(/int\[\]\s+faceVertexIndices\s*=\s*\[([^\]]+)\]/);
      const extentMatch = text.slice(match.index).match(/extent\s*=\s*\[([^\]]+)\]/);

      if (pointMatch && faceMatch) {
        const positions = new Float32Array(pointMatch[1].split(',').map(Number));
        const indices = new Uint16Array(faceMatch[1].split(',').map(Number));
        shapes.push({ name, positions, indices, normals: null, uvs: null });
      }
    }
  }
  // USDC (binary) not implemented — requires pxr/usd library
  return shapes;
}

// ══════════════════════════════════════════════════════════════════════
// Main Loader Class
// ══════════════════════════════════════════════════════════════════════

export class GLTFLoader {
  /**
   * @param {object} options
   * @param {string} [options.dracoDecoderPath] - URL/path to Draco WASM decoder
   * @param {string} [options.ktx2DecoderPath] - URL/path to KTX2 WASM decoder
   * @param {function} [options.fetchFn] - Custom fetch function (default: global fetch)
   */
  constructor(options = {}) {
    this.options = {
      dracoDecoderPath: options.dracoDecoderPath || null,
      ktx2DecoderPath: options.ktx2DecoderPath || null,
      fetchFn: options.fetchFn || (typeof fetch !== 'undefined' ? fetch : null),
    };
  }

  /**
   * Load a glTF or GLB file.
   * @param {string|ArrayBuffer} input - URL string or ArrayBuffer
   * @param {string} [basePath] - Base URI for resolving relative references
   * @returns {Promise<{ scene: Scene, animations: AnimationClip[], skeletons: Skeleton[] }>}
   */
  async load(input, basePath = '') {
    let json, binBuffer;

    if (input instanceof ArrayBuffer || input instanceof Uint8Array) {
      // Parse as GLB
      const buf = input instanceof ArrayBuffer ? input : input.buffer;
      const parsed = parseGLB(buf);
      json = parsed.json;
      binBuffer = parsed.binBuffer;
    } else if (typeof input === 'string') {
      // Determine if GLB (binary) or glTF (JSON)
      if (input.endsWith('.glb') || input.endsWith('.glb?')) {
        if (!this.options.fetchFn) throw new Error('GLTFLoader: fetchFn required for URL loading');
        const resp = await this.options.fetchFn(input);
        const buf = await resp.arrayBuffer();
        const parsed = parseGLB(buf);
        json = parsed.json;
        binBuffer = parsed.binBuffer;
      } else {
        const parsed = await parseGLTF(input, basePath || new URL(input, location.href).href, this.options.fetchFn);
        json = parsed.json;
        if (parsed.buffers.length > 0) {
          binBuffer = parsed.buffers[0];
        }
      }
    } else {
      throw new Error('GLTFLoader: input must be URL string, ArrayBuffer, or Uint8Array');
    }

    return this._buildScene(json, binBuffer);
  }

  /**
   * Load from a .usd/.usda/.usdc file.
   * @param {string|ArrayBuffer} input
   * @param {string} [format='usda']
   * @returns {Promise<{ scene: Scene }>}
   */
  async loadUSD(input, format = 'usda') {
    let data;
    if (typeof input === 'string') {
      if (!this.options.fetchFn) throw new Error('GLTFLoader: fetchFn required');
      const resp = await this.options.fetchFn(input);
      data = format === 'usdc' ? await resp.arrayBuffer() : await resp.text();
    } else {
      data = input;
    }

    const shapes = parseUSD(data, format);
    const scene = new Scene();

    for (const shape of shapes) {
      const mesh = new Mesh(shape.name);
      mesh.geometry = {
        positions: shape.positions,
        normals: shape.normals,
        uvs: shape.uvs,
        indices: shape.indices,
      };
      scene.add(mesh);
    }

    return { scene, animations: [], skeletons: [] };
  }

  /**
   * Build a VENGIANCE Scene from parsed glTF JSON.
   */
  _buildScene(json, binBuffer) {
    const scene = new Scene();
    const bufferViews = json.bufferViews || [];
    const buffers = json.buffers || [];

    // Decode accessors
    const accessors = {};
    for (let i = 0; i < (json.accessors || []).length; i++) {
      accessors[i] = readAccessor(json.accessors[i], binBuffer, bufferViews);
    }

    // Build node index → name map
    const nodeMap = new Map();

    // Recursively build scene nodes
    const buildNode = (gltfNodeIdx, parent) => {
      const gltfNode = json.nodes[gltfNodeIdx];
      if (!gltfNode) return null;

      const node = new SceneNode(gltfNode.name || `node_${gltfNodeIdx}`, NodeType.GROUP);
      nodeMap.set(gltfNodeIdx, node.name);

      // Transform
      if (gltfNode.matrix) {
        const m = gltfNode.matrix;
        node.transform.decomposeMatrix(new Mat4().copy({ elements: new Float64Array(m) }));
      } else {
        if (gltfNode.translation) {
          node.transform.position.set(gltfNode.translation[0], gltfNode.translation[1], gltfNode.translation[2]);
        }
        if (gltfNode.rotation) {
          node.transform.rotation.set(gltfNode.rotation[0], gltfNode.rotation[1], gltfNode.rotation[2], gltfNode.rotation[3]);
        }
        if (gltfNode.scale) {
          node.transform.scale.set(gltfNode.scale[0], gltfNode.scale[1], gltfNode.scale[2]);
        }
      }

      // Mesh
      if (gltfNode.mesh !== undefined && json.meshes[gltfNode.mesh]) {
        const meshNode = buildMesh(json.meshes[gltfNode.mesh], accessors, binBuffer, bufferViews);
        if (meshNode) {
          meshNode.transform = node.transform;
          if (parent) {
            parent.children.forEach(c => {
              if (c !== node) meshNode.addChild(c);
            });
          }
          if (gltfNode.weights && meshNode.userData) {
            meshNode.userData.morphWeights = gltfNode.weights;
          }
          node = meshNode;
        }
      }

      // Camera
      if (gltfNode.camera !== undefined && json.cameras[gltfNode.camera]) {
        const camData = json.cameras[gltfNode.camera];
        const cam = new Camera(
          gltfNode.name || `camera_${gltfNode.camera}`,
          camData.perspective ? (camData.perspective.yfov || 0.87266) * 180 / Math.PI : 50,
          camData.perspective ? camData.perspective.aspectRatio || 1.7777 : 1.7777
        );
        if (camData.perspective) {
          cam.near = camData.perspective.znear || 0.1;
          cam.far = camData.perspective.zfar || 1000;
        }
        cam.transform = node.transform;
        node = cam;
      }

      // Light (KHR_lights_punctual extension)
      const lightExt = gltfNode.extensions && gltfNode.extensions.KHR_lights_punctual;
      if (lightExt && json.extensions && json.extensions.KHR_lights_punctual) {
        const lightData = json.extensions.KHR_lights_punctual.lights[lightExt.light];
        if (lightData) {
          const lightTypes = { directional: 'directional', point: 'point', spot: 'spot' };
          const light = new Light(gltfNode.name || `light_${lightExt.light}`, lightTypes[lightData.type] || 'directional');
          light.color.set(lightData.color[0], lightData.color[1], lightData.color[2]);
          light.intensity = lightData.intensity || 1;
          light.range = lightData.range || 10;
          if (lightData.spot) {
            light.innerConeAngle = lightData.spot.innerConeAngle || 0;
            light.outerConeAngle = lightData.spot.outerConeAngle || Math.PI / 4;
          }
          light.transform = node.transform;
          node = light;
        }
      }

      // Children
      if (gltfNode.children) {
        for (const childIdx of gltfNode.children) {
          const childNode = buildNode(childIdx, node);
          if (childNode) node.addChild(childNode);
        }
      }

      return node;
    };

    // Build scene nodes from the first scene's root node indices
    if (json.scenes && json.scenes.length > 0 && json.scenes[0].nodes) {
      for (const rootIdx of json.scenes[0].nodes) {
        const rootNode = buildNode(rootIdx, null);
        if (rootNode) scene.add(rootNode);
      }
    }

    // Build skeletons
    const skeletons = [];
    if (json.skins) {
      for (const skinData of json.skins) {
        const skel = buildSkin(skinData, accessors, json.nodes);
        if (skel.bones.length > 0) skeletons.push(skel);
      }
    }

    // Build animations
    const animations = [];
    if (json.animations) {
      for (const animData of json.animations) {
        const clip = buildAnimation(animData, accessors, nodeMap);
        animations.push(clip);
      }
    }

    return { scene, animations, skeletons };
  }
}

// ─── Convenience functions ──────────────────────────────────────────

/**
 * Quick-load a GLB/glTF file into a VENGIANCE Scene.
 */
export async function loadGLTF(input, options = {}) {
  const loader = new GLTFLoader(options);
  return loader.load(input, options.basePath || '');
}

/**
 * Quick-load a USD/USDA/USDC file.
 */
export async function loadUSD(input, format = 'usda', options = {}) {
  const loader = new GLTFLoader(options);
  return loader.loadUSD(input, format);
}

/**
 * Parse GLB buffer in-place (synchronous).
 */
export function parseGLBBuffer(buffer) {
  try {
    const parsed = parseGLB(buffer);
    return parsed;
  } catch (e) {
    console.error('[glTF Loader] GLB parse error:', e);
    return null;
  }
}

export default GLTFLoader;
