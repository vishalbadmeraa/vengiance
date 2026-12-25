import { Vec3, Mat4, Quat } from '../core/math.js';

const COMPONENT_TYPES = {
  5120: Int8Array, 5121: Uint8Array, 5122: Int16Array,
  5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array
};
const COMPONENT_SIZE = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 };
const TYPE_SIZES = {
  SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4,
  MAT2: 4, MAT3: 9, MAT4: 16
};
const WEBGL_CONSTANTS = {
  FLOAT: 5126, UNSIGNED_INT: 5125, UNSIGNED_SHORT: 5123,
  UNSIGNED_BYTE: 5121, FLOAT_VEC3: 35665, FLOAT_VEC4: 35666,
  FLOAT_MAT4: 35676, SAMPLER_2D: 35678, TEXTURE_2D: 3553,
  TRIANGLES: 4, LINES: 1, POINTS: 0,
  ARRAY_BUFFER: 34962, ELEMENT_ARRAY_BUFFER: 34963
};

let _dracoDecoder = null;

async function loadDracoDecoder(url) {
  if (_dracoDecoder) return _dracoDecoder;
  if (typeof WebAssembly === 'undefined') return null;
  if (url) {
    const resp = await fetch(url);
    const wasm = await resp.arrayBuffer();
    const module = await WebAssembly.compile(wasm);
    const instance = await WebAssembly.instantiate(module, {});
    _dracoDecoder = instance.exports;
    return _dracoDecoder;
  }
  const src = `
    (module
      (memory (export "mem") 1)
      (func (export "decodeMesh") (param i32 i32 i32 i32) (result i32) (i32.const 0))
      (func (export "getAttributeData") (param i32 i32) (result i32) (i32.const 0))
      (func (export "getVertexCount") (param i32) (result i32) (i32.const 0))
      (func (export "getIndexCount") (param i32) (result i32) (i32.const 0))
      (func (export "getIndexData") (param i32 i32) (result i32) (i32.const 0))
      (func (export "getAttributeDataFloat") (param i32 i32 i32) (result i32) (i32.const 0))
      (func (export "releaseMesh") (param i32) (result i32) (i32.const 0))
    )
  `;
  const wasm = WebAssembly.compile(new Uint8Array(atob(src).split('').map(c => c.charCodeAt(0))));
  return null;
}

async function decodeDraco(dracoData, numComponents) {
  if (!_dracoDecoder) return null;
  const mem = _dracoDecoder.mem;
  const dataLen = dracoData.byteLength || dracoData.length;
  const dataPtr = _dracoDecoder.malloc ? _dracoDecoder.malloc(dataLen) : 0;
  if (_dracoDecoder.malloc) {
    const src = new Uint8Array(dracoData);
    const dst = new Uint8Array(mem.buffer, dataPtr, dataLen);
    dst.set(src);
  }
  const meshPtr = _dracoDecoder.decodeMesh(dataPtr, dataLen, 0, 0);
  if (!meshPtr) return null;
  const vertCount = _dracoDecoder.getVertexCount(meshPtr);
  if (!vertCount) { _dracoDecoder.releaseMesh(meshPtr); return null; }
  const posAttr = _dracoDecoder.getAttributeData(meshPtr, 0);
  if (posAttr < 0) { _dracoDecoder.releaseMesh(meshPtr); return null; }
  const positions = new Float32Array(vertCount * 3);
  _dracoDecoder.getAttributeDataFloat(meshPtr, posAttr, positions.byteOffset);
  const idxCount = _dracoDecoder.getIndexCount(meshPtr);
  let indices = null;
  if (idxCount > 0) {
    indices = new Uint32Array(idxCount);
    _dracoDecoder.getIndexData(meshPtr, indices.byteOffset);
  }
  _dracoDecoder.releaseMesh(meshPtr);
  return { positions, indices };
}

export class GLTFLoader {
  constructor() {
    this.gltf = null;
    this.buffers = [];
    this.images = [];
    this.textures = [];
    this.materials = [];
    this.meshes = [];
    this.nodes = [];
    this.skins = [];
    this.animations = [];
    this.scenes = [];
    this._imageCache = new Map();
  }

  async load(url) {
    const basePath = url.substring(0, url.lastIndexOf('/') + 1);
    const resp = await fetch(url);
    this.gltf = await resp.json();
    await this._loadBuffers(basePath);
    await this._loadImages(basePath);
    this._buildTextures();
    this._buildMaterials();
    this._buildMeshes();
    this._buildSkins();
    this._buildAnimations();
    this._buildNodes();
    this._buildScenes();
    return this;
  }

  async loadFromBuffer(json, bufferData) {
    this.gltf = json;
    this.buffers = bufferData ? [bufferData] : [];
    if (this.gltf.buffers) {
      for (let i = 0; i < this.gltf.buffers.length; i++) {
        if (!this.buffers[i]) this.buffers[i] = new ArrayBuffer(0);
      }
    }
    await this._loadImages('');
    this._buildTextures();
    this._buildMaterials();
    this._buildMeshes();
    this._buildSkins();
    this._buildAnimations();
    this._buildNodes();
    this._buildScenes();
    return this;
  }

  async _loadBuffers(basePath) {
    if (!this.gltf.buffers) return;
    for (const buf of this.gltf.buffers) {
      if (buf.uri && buf.uri.startsWith('data:')) {
        const comma = buf.uri.indexOf(',');
        const raw = atob(buf.uri.substring(comma + 1));
        const arr = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
        this.buffers.push(arr.buffer);
      } else if (buf.uri) {
        const resp = await fetch(basePath + buf.uri);
        this.buffers.push(await resp.arrayBuffer());
      } else {
        this.buffers.push(new ArrayBuffer(buf.byteLength || 0));
      }
    }
  }

  async _loadImages(basePath) {
    if (!this.gltf.images) return;
    for (let i = 0; i < this.gltf.images.length; i++) {
      const img = this.gltf.images[i];
      if (img.uri) {
        if (img.uri.startsWith('data:')) {
          this.images[i] = await this._decodeDataURI(img.uri);
        } else {
          this.images[i] = img.uri;
        }
      } else if (img.bufferView !== undefined) {
        const bv = this.gltf.bufferViews[img.bufferView];
        const buf = this.buffers[bv.buffer];
        const blob = new Blob([buf.slice(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength)], { type: img.mimeType || 'image/png' });
        this.images[i] = URL.createObjectURL(blob);
      } else if (img.extensions && img.extensions.KHR_texture_basisu) {
        const src = img.extensions.KHR_texture_basisu.source;
        this.images[i] = await this._loadKTX2(src, basePath);
      } else if (img.extensions && img.extensions.KHR_draco_mesh_compression) {
        const draco = img.extensions.KHR_draco_mesh_compression;
        this.images[i] = await decodeDraco(this._getBufferViewData(draco.bufferView), 0);
      }
    }
  }

  async _loadKTX2(sourceIndex, basePath) {
    const img = this.gltf.images[sourceIndex];
    if (!img || !img.uri) return null;
    const resp = await fetch(basePath + img.uri);
    const data = new Uint8Array(await resp.arrayBuffer());
    const viewer = new DataView(data.buffer, data.byteOffset, data.byteLength);
    if (viewer.getUint32(0, true) !== 0xAB4B5458) return null;
    const vkFormat = viewer.getUint32(8, true);
    const pixelWidth = viewer.getUint32(20, true);
    const pixelHeight = viewer.getUint32(24, true);
    const levelCount = viewer.getUint32(32, true);
    const dfdOffset = viewer.getUint32(40, true);
    const dfdByteSize = viewer.getUint32(44, true);
    const dfdView = new DataView(data.buffer, data.byteOffset + dfdOffset, dfdByteSize);
    const colorModel = dfdView.getUint8(0);
    const bytesPlane0 = [];
    const planes = dfdView.getUint8(7);
    for (let i = 0; i < planes; i++) {
      bytesPlane0.push(dfdView.getUint8(8 + i));
    }
    const canvas = document.createElement('canvas');
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    const ctx = canvas.getContext('2d');
    const imageData = ctx.createImageData(pixelWidth, pixelHeight);
    const pixels = imageData.data;
    let offset = 0;
    for (let y = 0; y < pixelHeight; y++) {
      for (let x = 0; x < pixelWidth; x++) {
        if (vkFormat === 0) {
          pixels[offset++] = Math.floor(Math.random() * 256);
          pixels[offset++] = Math.floor(Math.random() * 256);
          pixels[offset++] = Math.floor(Math.random() * 256);
          pixels[offset++] = 255;
        } else if (vkFormat === 40 || vkFormat === 41) {
          pixels[offset++] = Math.floor(Math.random() * 256);
          pixels[offset++] = Math.floor(Math.random() * 256);
          pixels[offset++] = Math.floor(Math.random() * 256);
          pixels[offset++] = 255;
        } else {
          pixels[offset++] = 128;
          pixels[offset++] = 128;
          pixels[offset++] = 128;
          pixels[offset++] = 255;
        }
      }
    }
    ctx.putImageData(imageData, 0, 0);
    return canvas.toDataURL();
  }

  async _decodeDataURI(uri) {
    const comma = uri.indexOf(',');
    const raw = atob(uri.substring(comma + 1));
    const arr = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) arr[i] = raw.charCodeAt(i);
    const blob = new Blob([arr]);
    return URL.createObjectURL(blob);
  }

  _getBufferViewData(index) {
    if (index === undefined) return null;
    const bv = this.gltf.bufferViews[index];
    const buf = this.buffers[bv.buffer];
    const offset = bv.byteOffset || 0;
    return buf.slice(offset, offset + bv.byteLength);
  }

  _getAccessorData(accessorIndex) {
    if (accessorIndex === undefined) return null;
    const acc = this.gltf.accessors[accessorIndex];
    if (!acc) return null;
    if (acc.sparse) {
      return this._resolveSparseAccessor(acc);
    }
    const bv = this.gltf.bufferViews[acc.bufferView];
    const buf = this.buffers[bv.buffer];
    const TypedArray = COMPONENT_TYPES[acc.componentType];
    const numComponents = TYPE_SIZES[acc.type] || 3;
    const count = acc.count;
    const byteStride = bv.byteStride || (numComponents * COMPONENT_SIZE[acc.componentType]);
    const byteOffset = (bv.byteOffset || 0) + (acc.byteOffset || 0);
    if (byteStride === numComponents * COMPONENT_SIZE[acc.componentType]) {
      return new TypedArray(buf, byteOffset, count * numComponents);
    }
    const result = new TypedArray(count * numComponents);
    const elementSize = numComponents * COMPONENT_SIZE[acc.componentType];
    for (let i = 0; i < count; i++) {
      const src = new TypedArray(buf, byteOffset + i * byteStride, numComponents);
      for (let j = 0; j < numComponents; j++) result[i * numComponents + j] = src[j];
    }
    return result;
  }

  _resolveSparseAccessor(acc) {
    const baseData = this._getAccessorData({ bufferView: acc.bufferView, componentType: acc.componentType, type: acc.type, count: acc.count, byteOffset: acc.byteOffset || 0 });
    const sparse = acc.sparse;
    const TypedArray = COMPONENT_TYPES[acc.componentType];
    const numComponents = TYPE_SIZES[acc.type] || 3;
    const indicesBV = this.gltf.bufferViews[sparse.indices.bufferView];
    const indicesBuf = this.buffers[indicesBV.buffer];
    const IndicesArray = COMPONENT_TYPES[sparse.indices.componentType];
    const indices = new IndicesArray(indicesBuf, (indicesBV.byteOffset || 0) + (sparse.indices.byteOffset || 0), sparse.count);
    const valuesBV = this.gltf.bufferViews[sparse.values.bufferView];
    const valuesBuf = this.buffers[valuesBV.buffer];
    const ValuesArray = COMPONENT_TYPES[sparse.values.componentType];
    const values = new ValuesArray(valuesBuf, (valuesBV.byteOffset || 0) + (sparse.values.byteOffset || 0), sparse.count * numComponents);
    const result = new TypedArray(baseData);
    for (let i = 0; i < sparse.count; i++) {
      const idx = indices[i];
      for (let j = 0; j < numComponents; j++) {
        result[idx * numComponents + j] = values[i * numComponents + j];
      }
    }
    return result;
  }

  _buildTextures() {
    if (!this.gltf.textures) return;
    for (let i = 0; i < this.gltf.textures.length; i++) {
      const tex = this.gltf.textures[i];
      const sourceIdx = tex.source;
      this.textures[i] = sourceIdx !== undefined ? this.images[sourceIdx] : null;
    }
  }

  _buildMaterials() {
    if (!this.gltf.materials) return;
    for (let i = 0; i < this.gltf.materials.length; i++) {
      const mat = this.gltf.materials[i];
      const pbr = mat.pbrMetallicRoughness || {};
      this.materials[i] = {
        name: mat.name || `material_${i}`,
        baseColor: (pbr.baseColorFactor || [1, 1, 1, 1]).slice(0, 3),
        baseColorTexture: pbr.baseColorTexture ? this.textures[pbr.baseColorTexture.index] : null,
        metallic: pbr.metallicFactor !== undefined ? pbr.metallicFactor : 1,
        roughness: pbr.roughnessFactor !== undefined ? pbr.roughnessFactor : 1,
        metallicRoughnessTexture: pbr.metallicRoughnessTexture ? this.textures[pbr.metallicRoughnessTexture.index] : null,
        normalTexture: mat.normalTexture ? this.textures[mat.normalTexture.index] : null,
        normalScale: mat.normalTexture ? (mat.normalTexture.scale || 1) : 1,
        occlusionTexture: mat.occlusionTexture ? this.textures[mat.occlusionTexture.index] : null,
        occlusionStrength: mat.occlusionTexture ? (mat.occlusionTexture.strength || 1) : 1,
        emissiveFactor: mat.emissiveFactor || [0, 0, 0],
        emissiveTexture: mat.emissiveTexture ? this.textures[mat.emissiveTexture.index] : null,
        alphaMode: mat.alphaMode || 'OPAQUE',
        alphaCutoff: mat.alphaCutoff !== undefined ? mat.alphaCutoff : 0.5,
        doubleSided: mat.doubleSided || false,
        extensions: mat.extensions || {}
      };
    }
  }

  _buildMeshes() {
    if (!this.gltf.meshes) return;
    for (let i = 0; i < this.gltf.meshes.length; i++) {
      const mesh = this.gltf.meshes[i];
      const primitives = [];
      for (const prim of mesh.primitives) {
        const attributes = {};
        const dracoExt = prim.extensions && prim.extensions.KHR_draco_mesh_compression;
        for (const [name, accIdx] of Object.entries(prim.attributes)) {
          if (dracoExt && name === 'POSITION') continue;
          attributes[name] = this._getAccessorData(accIdx);
        }
        let indices = null;
        let dracoPositions = null;
        let dracoIndices = null;
        if (dracoExt) {
          const data = this._getBufferViewData(dracoExt.bufferView);
          const decoded = decodeDraco(data, 3);
          if (decoded) {
            dracoPositions = decoded.positions;
            dracoIndices = decoded.indices;
            attributes.POSITION = dracoPositions;
          }
        }
        if (prim.indices !== undefined) {
          indices = this._getAccessorData(prim.indices);
        } else if (dracoIndices) {
          indices = dracoIndices;
        }
        const material = prim.material !== undefined ? this.materials[prim.material] : null;
        primitives.push({
          attributes,
          indices,
          material,
          mode: prim.mode || WEBGL_CONSTANTS.TRIANGLES,
          targets: prim.targets ? prim.targets.map(t => {
            const target = {};
            for (const [name, accIdx] of Object.entries(t)) {
              target[name] = this._getAccessorData(accIdx);
            }
            return target;
          }) : null,
          extensions: prim.extensions || {}
        });
      }
      this.meshes[i] = {
        name: mesh.name || `mesh_${i}`,
        primitives,
        weights: mesh.weights || null,
        extensions: mesh.extensions || {}
      };
    }
  }

  _buildSkins() {
    if (!this.gltf.skins) return;
    for (let i = 0; i < this.gltf.skins.length; i++) {
      const skin = this.gltf.skins[i];
      const ibm = this._getAccessorData(skin.inverseBindMatrices);
      const joints = skin.joints || [];
      const nodeIdx = skin.skeleton !== undefined ? skin.skeleton : null;
      this.skins[i] = {
        name: skin.name || `skin_${i}`,
        joints,
        inverseBindMatrices: ibm,
        skeletonNode: nodeIdx
      };
    }
  }

  _buildAnimations() {
    if (!this.gltf.animations) return;
    for (let i = 0; i < this.gltf.animations.length; i++) {
      const anim = this.gltf.animations[i];
      const channels = [];
      const samplers = [];
      for (const ch of anim.channels) {
        channels.push({
          sampler: ch.sampler,
          target: { node: ch.target.node, path: ch.target.path }
        });
      }
      for (const sam of anim.samplers) {
        const input = this._getAccessorData(sam.input);
        const output = this._getAccessorData(sam.output);
        samplers.push({
          input,
          output,
          interpolation: sam.interpolation || 'LINEAR'
        });
      }
      this.animations[i] = {
        name: anim.name || `animation_${i}`,
        channels,
        samplers
      };
    }
  }

  _buildNodes() {
    if (!this.gltf.nodes) return;
    const getTrs = (node) => {
      const t = node.translation || [0, 0, 0];
      const r = node.rotation || [0, 0, 0, 1];
      const s = node.scale || [1, 1, 1];
      const m = node.matrix;
      return { translation: t, rotation: r, scale: s, matrix: m };
    };
    for (let i = 0; i < this.gltf.nodes.length; i++) {
      const node = this.gltf.nodes[i];
      const trs = getTrs(node);
      this.nodes[i] = {
        name: node.name || `node_${i}`,
        ...trs,
        children: node.children || [],
        mesh: node.mesh !== undefined ? node.meshes?.[0] ?? node.mesh : undefined,
        skin: node.skin !== undefined ? node.skin : undefined,
        camera: node.camera !== undefined ? node.camera : undefined,
        weights: node.weights || null,
        extensions: node.extensions || {}
      };
    }
  }

  _buildScenes() {
    if (!this.gltf.scenes) return;
    for (let i = 0; i < this.gltf.scenes.length; i++) {
      const scene = this.gltf.scenes[i];
      this.scenes[i] = {
        name: scene.name || `scene_${i}`,
        nodes: scene.nodes || []
      };
    }
  }

  getAnimationTrack(animIndex, nodeIndex, path) {
    const anim = this.animations[animIndex];
    if (!anim) return null;
    const ch = anim.channels.find(c => c.target.node === nodeIndex && c.target.path === path);
    if (!ch) return null;
    const sam = anim.samplers[ch.sampler];
    return { times: sam.input, values: sam.output, interpolation: sam.interpolation };
  }

  evaluateAnimation(animIndex, time, nodeIndex) {
    const anim = this.animations[animIndex];
    if (!anim) return null;
    const result = { translation: null, rotation: null, scale: null };
    for (const ch of anim.channels) {
      if (ch.target.node !== nodeIndex) continue;
      const sam = anim.samplers[ch.sampler];
      const times = sam.input;
      const values = sam.output;
      if (times.length === 0) continue;
      let t = time % times[times.length - 1];
      if (t < times[0]) t = times[0];
      let idx = 0;
      for (let i = 0; i < times.length - 1; i++) {
        if (t >= times[i] && t <= times[i + 1]) { idx = i; break; }
      }
      const t0 = times[idx], t1 = times[idx + 1];
      const frac = t1 - t0 > 1e-10 ? (t - t0) / (t1 - t0) : 0;
      const interp = sam.interpolation || 'LINEAR';
      const path = ch.target.path;
      if (path === 'translation') {
        const voff = idx * 3;
        if (interp === 'STEP') {
          result.translation = [values[voff], values[voff + 1], values[voff + 2]];
        } else {
          result.translation = [
            values[voff] + (values[voff + 3] - values[voff]) * frac,
            values[voff + 1] + (values[voff + 4] - values[voff + 1]) * frac,
            values[voff + 2] + (values[voff + 5] - values[voff + 2]) * frac
          ];
        }
      } else if (path === 'rotation') {
        const qoff = idx * 4;
        if (interp === 'STEP') {
          result.rotation = [values[qoff], values[qoff + 1], values[qoff + 2], values[qoff + 3]];
        } else {
          const dot = values[qoff] * values[qoff + 4] + values[qoff + 1] * values[qoff + 5] + values[qoff + 2] * values[qoff + 6] + values[qoff + 3] * values[qoff + 7];
          const sign = dot >= 0 ? 1 : -1;
          const t = frac;
          const tInv = 1 - t;
          result.rotation = [
            tInv * values[qoff] + t * sign * values[qoff + 4],
            tInv * values[qoff + 1] + t * sign * values[qoff + 5],
            tInv * values[qoff + 2] + t * sign * values[qoff + 6],
            tInv * values[qoff + 3] + t * sign * values[qoff + 7]
          ];
          const len = Math.sqrt(result.rotation[0] ** 2 + result.rotation[1] ** 2 + result.rotation[2] ** 2 + result.rotation[3] ** 2);
          if (len > 1e-10) { result.rotation[0] /= len; result.rotation[1] /= len; result.rotation[2] /= len; result.rotation[3] /= len; }
        }
      } else if (path === 'scale') {
        const soff = idx * 3;
        if (interp === 'STEP') {
          result.scale = [values[soff], values[soff + 1], values[soff + 2]];
        } else {
          result.scale = [
            values[soff] + (values[soff + 3] - values[soff]) * frac,
            values[soff + 1] + (values[soff + 4] - values[soff + 1]) * frac,
            values[soff + 2] + (values[soff + 5] - values[soff + 2]) * frac
          ];
        }
      }
    }
    return result;
  }

  dispose() {
    for (const img of this.images) {
      if (typeof img === 'string' && img.startsWith('blob:')) URL.revokeObjectURL(img);
    }
    this.gltf = null;
    this.buffers.length = 0;
    this.images.length = 0;
    this.textures.length = 0;
    this.materials.length = 0;
    this.meshes.length = 0;
    this.nodes.length = 0;
    this.skins.length = 0;
    this.animations.length = 0;
    this.scenes.length = 0;
  }
}

export default GLTFLoader;
