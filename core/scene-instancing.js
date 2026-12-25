import { Vec3, Mat4, Quat } from './math.js';

export class InstancedMesh {
  constructor(options = {}) {
    this.geometry = options.geometry || null;
    this.material = options.material || null;
    this.instanceCount = options.instanceCount || 0;
    this.maxInstances = options.maxInstances || 10000;
    this.transforms = [];
    this.colors = [];
    this.customData = [];
    this.visible = new Uint8Array(this.maxInstances);
    this.dirty = true;
    this._instanceData = new Float32Array(this.maxInstances * 20);
    this._colorData = new Float32Array(this.maxInstances * 4);
    this._gpuBuffer = null;
    this._colorGpuBuffer = null;
    this._device = null;
    this._built = false;
    this._boundingBox = {
      min: new Vec3(Infinity, Infinity, Infinity),
      max: new Vec3(-Infinity, -Infinity, -Infinity)
    };
    this.bvh = null;
  }

  addInstance(position, rotation, scale, color, data) {
    if (this.transforms.length >= this.maxInstances) return -1;
    const idx = this.transforms.length;
    this.transforms.push({
      position: position ? (position instanceof Vec3 ? position.clone() : new Vec3(position[0], position[1], position[2])) : new Vec3(),
      rotation: rotation ? (rotation instanceof Quat ? rotation.clone() : new Quat(rotation[0], rotation[1], rotation[2], rotation[3])) : new Quat(0, 0, 0, 1),
      scale: scale ? (scale instanceof Vec3 ? scale.clone() : new Vec3(scale[0], scale[1], scale[2])) : new Vec3(1, 1, 1)
    });
    this.colors.push(color ? new Float32Array(color) : new Float32Array([1, 1, 1, 1]));
    this.customData.push(data || null);
    this.visible[idx] = 1;
    this.dirty = true;
    this._updateBounds(idx);
    return idx;
  }

  removeInstance(index) {
    if (index < 0 || index >= this.transforms.length) return;
    const last = this.transforms.length - 1;
    if (index !== last) {
      this.transforms[index] = this.transforms[last];
      this.colors[index] = this.colors[last];
      this.customData[index] = this.customData[last];
      this.visible[index] = this.visible[last];
    }
    this.transforms.pop();
    this.colors.pop();
    this.customData.pop();
    this.dirty = true;
  }

  setTransform(index, position, rotation, scale) {
    if (index < 0 || index >= this.transforms.length) return;
    if (position) this.transforms[index].position.copy(position);
    if (rotation) this.transforms[index].rotation.copy(rotation);
    if (scale) this.transforms[index].scale.copy(scale);
    this.dirty = true;
    this._updateBounds(index);
  }

  setColor(index, r, g, b, a = 1) {
    if (index < 0 || index >= this.colors.length) return;
    const c = this.colors[index];
    c[0] = r; c[1] = g; c[2] = b; c[3] = a;
    this.dirty = true;
  }

  setVisibility(index, visible) {
    if (index < 0 || index >= this.visible.length) return;
    this.visible[index] = visible ? 1 : 0;
  }

  getInstanceCount() {
    return this.transforms.length;
  }

  getTransform(index) {
    if (index < 0 || index >= this.transforms.length) return null;
    return this.transforms[index];
  }

  getWorldMatrix(index) {
    const t = this.transforms[index];
    if (!t) return null;
    return new Mat4().compose(t.position, t.rotation, t.scale);
  }

  buildInstanceData() {
    const count = this.transforms.length;
    for (let i = 0; i < count; i++) {
      const off = i * 20;
      const tx = this.transforms[i];
      const m = new Mat4().compose(tx.position, tx.rotation, tx.scale);
      const e = m.elements;
      for (let j = 0; j < 16; j++) {
        this._instanceData[off + j] = e[j];
      }
      this._instanceData[off + 16] = this.visible[i];
      this._instanceData[off + 17] = i;
      this._instanceData[off + 18] = 0;
      this._instanceData[off + 19] = 0;
      const cOff = i * 4;
      const col = this.colors[i] || [1, 1, 1, 1];
      this._colorData[cOff] = col[0];
      this._colorData[cOff + 1] = col[1];
      this._colorData[cOff + 2] = col[2];
      this._colorData[cOff + 3] = col[3];
    }
    this.dirty = false;
    return { instanceData: this._instanceData, colorData: this._colorData, count };
  }

  _updateBounds(index) {
    if (index < 0 || !this.geometry) return;
    const t = this.transforms[index];
    if (!t) return;
    const radius = this.geometry.boundingRadius || 0.5;
    const scale = t.scale;
    const maxScale = Math.max(scale.x, scale.y, scale.z);
    const r = radius * maxScale;
    this._boundingBox.min.x = Math.min(this._boundingBox.min.x, t.position.x - r);
    this._boundingBox.min.y = Math.min(this._boundingBox.min.y, t.position.y - r);
    this._boundingBox.min.z = Math.min(this._boundingBox.min.z, t.position.z - r);
    this._boundingBox.max.x = Math.max(this._boundingBox.max.x, t.position.x + r);
    this._boundingBox.max.y = Math.max(this._boundingBox.max.y, t.position.y + r);
    this._boundingBox.max.z = Math.max(this._boundingBox.max.z, t.position.z + r);
  }

  buildBVH() {
    if (this.transforms.length === 0) return;
    const nodes = this.transforms.map((t, i) => ({
      min: t.position.clone().sub(new Vec3(0.5, 0.5, 0.5)),
      max: t.position.clone().add(new Vec3(0.5, 0.5, 0.5)),
      index: i
    }));
    this.bvh = this._buildBVHRecursive(nodes);
  }

  _buildBVHRecursive(nodes, depth = 0) {
    if (nodes.length <= 1) {
      return {
        leaf: true,
        count: nodes.length,
        instances: nodes.map(n => n.index),
        min: nodes[0] ? nodes[0].min : new Vec3(),
        max: nodes[0] ? nodes[0].max : new Vec3()
      };
    }
    let min = new Vec3(Infinity, Infinity, Infinity);
    let max = new Vec3(-Infinity, -Infinity, -Infinity);
    for (const n of nodes) {
      min = new Vec3(Math.min(min.x, n.min.x), Math.min(min.y, n.min.y), Math.min(min.z, n.min.z));
      max = new Vec3(Math.max(max.x, n.max.x), Math.max(max.y, n.max.y), Math.max(max.z, n.max.z));
    }
    const axis = depth % 3;
    const mid = (min.getComponent(axis) + max.getComponent(axis)) * 0.5;
    const left = [];
    const right = [];
    for (const n of nodes) {
      if (n.min.getComponent(axis) <= mid) left.push(n);
      else right.push(n);
    }
    if (left.length === 0 || right.length === 0) {
      const half = Math.floor(nodes.length / 2);
      left.push(...nodes.slice(0, half));
      right.push(...nodes.slice(half));
    }
    return {
      leaf: false,
      min, max,
      left: this._buildBVHRecursive(left, depth + 1),
      right: this._buildBVHRecursive(right, depth + 1)
    };
  }

  queryFrustum(frustumPlanes) {
    if (!this.bvh) this.buildBVH();
    const visible = [];
    this._queryFrustumRecursive(this.bvh, frustumPlanes, visible);
    return visible;
  }

  _queryFrustumRecursive(node, planes, visible) {
    if (!node) return;
    if (!this._aabbInFrustum(node.min, node.max, planes)) return;
    if (node.leaf) {
      for (const idx of node.instances) {
        if (this.visible[idx]) visible.push(idx);
      }
      return;
    }
    this._queryFrustumRecursive(node.left, planes, visible);
    this._queryFrustumRecursive(node.right, planes, visible);
  }

  _aabbInFrustum(min, max, planes) {
    for (const p of planes) {
      const px = p.normal.x > 0 ? max.x : min.x;
      const py = p.normal.y > 0 ? max.y : min.y;
      const pz = p.normal.z > 0 ? max.z : min.z;
      if (p.normal.x * px + p.normal.y * py + p.normal.z * pz + p.d < 0) return false;
    }
    return true;
  }

  sortByDistance(referencePoint) {
    const ref = referencePoint instanceof Vec3 ? referencePoint : new Vec3(referencePoint[0], referencePoint[1], referencePoint[2]);
    const indices = this.transforms.map((_, i) => i);
    indices.sort((a, b) => {
      const da = this.transforms[a].position.distanceToSq(ref);
      const db = this.transforms[b].position.distanceToSq(ref);
      return da - db;
    });
    return indices;
  }

  async uploadGPU(device) {
    this._device = device;
    const count = this.transforms.length;
    const instanceSize = 20 * 4;
    const colorSize = 4 * 4;
    this.buildInstanceData();
    this._gpuBuffer = device.createBuffer({
      size: count * instanceSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this._colorGpuBuffer = device.createBuffer({
      size: count * colorSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this._gpuBuffer, 0, this._instanceData);
    device.queue.writeBuffer(this._colorGpuBuffer, 0, this._colorData);
    this._built = true;
  }

  updateGPU() {
    if (!this._built || !this._device) return;
    this.buildInstanceData();
    this._device.queue.writeBuffer(this._gpuBuffer, 0, this._instanceData);
    this._device.queue.writeBuffer(this._colorGpuBuffer, 0, this._colorData);
  }

  getGPUResources() {
    return {
      instanceBuffer: this._gpuBuffer,
      colorBuffer: this._colorGpuBuffer,
      count: this.transforms.length
    };
  }

  getBoundingBox() {
    return this._boundingBox;
  }

  computeClusterCenters(k) {
    if (this.transforms.length === 0) return [];
    k = Math.min(k, this.transforms.length);
    const positions = this.transforms.map(t => t.position);
    const centers = [];
    centers.push(positions[0].clone());
    for (let c = 1; c < k; c++) {
      let maxDist = -1;
      let bestIdx = 0;
      for (let i = 0; i < positions.length; i++) {
        const minDist = centers.reduce((min, center) => Math.min(min, positions[i].distanceToSq(center)), Infinity);
        if (minDist > maxDist) { maxDist = minDist; bestIdx = i; }
      }
      centers.push(positions[bestIdx].clone());
    }
    const assignments = new Int32Array(this.transforms.length);
    for (let iter = 0; iter < 10; iter++) {
      for (let i = 0; i < positions.length; i++) {
        let bestC = 0;
        let bestD = positions[i].distanceToSq(centers[0]);
        for (let c = 1; c < k; c++) {
          const d = positions[i].distanceToSq(centers[c]);
          if (d < bestD) { bestD = d; bestC = c; }
        }
        assignments[i] = bestC;
      }
      const sums = centers.map(() => new Vec3());
      const counts = new Int32Array(k);
      for (let i = 0; i < positions.length; i++) {
        sums[assignments[i]].add(positions[i]);
        counts[assignments[i]]++;
      }
      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) centers[c] = sums[c].scale(1 / counts[c]);
      }
    }
    return centers;
  }

  dispose() {
    if (this._gpuBuffer) this._gpuBuffer.destroy();
    if (this._colorGpuBuffer) this._colorGpuBuffer.destroy();
    this.transforms.length = 0;
    this.colors.length = 0;
    this.customData.length = 0;
    this._built = false;
  }
}

export default InstancedMesh;
