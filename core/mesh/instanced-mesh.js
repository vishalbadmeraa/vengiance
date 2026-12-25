/**
 * VENGIANCE — Instanced Mesh Group
 * 
 * Manages shared geometry with per-instance transform matrices.
 * Supports dynamic add/remove/update of instances,
 * frustum culling per instance, and GPU instancing via drawMeshInstanced.
 */

import { Mat4, Vec3 } from '../math.js';

export class MeshInstance {
  constructor(transform = null, data = null) {
    this.transform = transform || Mat4.IDENTITY.clone();
    this.data = data || {};          // user-attached metadata
    this.visible = true;
    this.boundingCenter = null;      // Vec3 — computed from geometry + transform
    this.boundingRadius = 0;
  }
}

export class InstancedMeshGroup {
  /**
   * @param {object} geometry - Shared mesh geometry { positions, normals, uvs, indices }
   * @param {object|null} material - Shared material
   * @param {number} [maxInstances=1024] - Pre-allocated capacity
   */
  constructor(geometry, material, maxInstances = 1024) {
    this.geometry = geometry;
    this.material = material;
    this.maxInstances = maxInstances;
    this.instances = [];
    this._dirty = true;
    this._transformBuffer = new Float32Array(maxInstances * 16);
    this._instanceCount = 0;
    this.visible = true;
  }

  /**
   * Add an instance at the given world-space position with optional rotation/scale.
   * @param {Vec3|number[]} position - [x, y, z] or Vec3
   * @param {number[]} [rotation] - [x, y, z, w] quaternion or Euler angles
   * @param {number[]|number} [scale] - [x, y, z] or uniform scale
   * @param {object} [data] - User metadata
   * @returns {MeshInstance}
   */
  addInstance(position, rotation = null, scale = null, data = null) {
    const pos = Array.isArray(position) ? position : [position.x, position.y, position.z];
    const s = scale
      ? (typeof scale === 'number' ? [scale, scale, scale] : scale)
      : [1, 1, 1];
    const rot = rotation || [0, 0, 0, 1];

    const mat = new Mat4();
    mat.compose(
      new Vec3(pos[0], pos[1], pos[2]),
      { x: rot[0], y: rot[1], z: rot[2], w: rot[3] || 1 },
      new Vec3(s[0], s[1], s[2])
    );

    const instance = new MeshInstance(mat, data);

    // Simple bounding sphere from geometry bounds + transform
    if (this.geometry && this.geometry.positions) {
      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
      const p = this.geometry.positions;
      for (let i = 0; i < p.length; i += 3) {
        // Transform by instance matrix
        const x = p[i] * mat.elements[0] + p[i + 1] * mat.elements[4] + p[i + 2] * mat.elements[8] + mat.elements[12];
        const y = p[i] * mat.elements[1] + p[i + 1] * mat.elements[5] + p[i + 2] * mat.elements[9] + mat.elements[13];
        const z = p[i] * mat.elements[2] + p[i + 1] * mat.elements[6] + p[i + 2] * mat.elements[10] + mat.elements[14];
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (z < minZ) minZ = z;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
        if (z > maxZ) maxZ = z;
      }
      instance.boundingCenter = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
      const dx = maxX - minX, dy = maxY - minY, dz = maxZ - minZ;
      instance.boundingRadius = Math.sqrt(dx * dx + dy * dy + dz * dz) / 2;
    }

    this.instances.push(instance);
    this._dirty = true;
    return instance;
  }

  /**
   * Remove an instance by reference or index.
   */
  removeInstance(instanceOrIdx) {
    const idx = typeof instanceOrIdx === 'number' ? instanceOrIdx : this.instances.indexOf(instanceOrIdx);
    if (idx >= 0 && idx < this.instances.length) {
      this.instances.splice(idx, 1);
      this._dirty = true;
    }
    return this;
  }

  /**
   * Remove all instances.
   */
  clear() {
    this.instances = [];
    this._dirty = true;
    return this;
  }

  /**
   * Mark transforms as needing rebuild.
   */
  markDirty() {
    this._dirty = true;
  }

  /**
   * Frustum-cull instances and return the visible set as flat transforms + count.
   * @param {object} camera - With viewProjectionMatrix or vp
   * @returns {{ transforms: Float32Array, count: number }}
   */
  getVisibleTransforms(camera) {
    if (this._dirty) this._rebuildBuffer();
    if (!camera) return { transforms: this._transformBuffer, count: this.instances.length };

    const vp = camera.viewProjectionMatrix || camera.vp;
    if (!vp) return { transforms: this._transformBuffer, count: this.instances.length };

    const planes = this._extractFrustumPlanes(vp);
    let writeIdx = 0;

    for (let i = 0; i < this.instances.length; i++) {
      const inst = this.instances[i];
      if (!inst.visible) continue;

      const center = inst.boundingCenter || [0, 0, 0];
      const radius = inst.boundingRadius || 1000;
      let inFrustum = true;

      for (let p = 0; p < planes.length; p++) {
        const dist = planes[p].n[0] * center[0] + planes[p].n[1] * center[1] + planes[p].n[2] * center[2] + planes[p].d;
        if (dist < -radius) {
          inFrustum = false;
          break;
        }
      }

      if (inFrustum) {
        const m = inst.transform.elements;
        const dst = writeIdx * 16;
        for (let j = 0; j < 16; j++) this._transformBuffer[dst + j] = m[j];
        writeIdx++;
      }
    }

    return { transforms: this._transformBuffer, count: writeIdx };
  }

  /** Number of active instances. */
  get count() {
    return this.instances.length;
  }

  /** Rebuild the internal transform buffer from instance transforms. */
  _rebuildBuffer() {
    const n = Math.min(this.instances.length, this.maxInstances);
    for (let i = 0; i < n; i++) {
      const m = this.instances[i].transform.elements;
      const dst = i * 16;
      for (let j = 0; j < 16; j++) this._transformBuffer[dst + j] = m[j];
    }
    this._instanceCount = n;
    this._dirty = false;
  }

  _extractFrustumPlanes(vp) {
    const m = vp;
    const planes = [
      { n: [m[3] + m[0], m[7] + m[4], m[11] + m[8]], d: m[15] + m[12] },
      { n: [m[3] - m[0], m[7] - m[4], m[11] - m[8]], d: m[15] - m[12] },
      { n: [m[3] + m[1], m[7] + m[5], m[11] + m[9]], d: m[15] + m[13] },
      { n: [m[3] - m[1], m[7] - m[5], m[11] - m[9]], d: m[15] - m[13] },
      { n: [m[3] + m[2], m[7] + m[6], m[11] + m[10]], d: m[15] + m[14] },
      { n: [m[3] - m[2], m[7] - m[6], m[11] - m[10]], d: m[15] - m[14] },
    ];
    for (const p of planes) {
      const len = Math.sqrt(p.n[0] * p.n[0] + p.n[1] * p.n[1] + p.n[2] * p.n[2]) || 1;
      p.n[0] /= len; p.n[1] /= len; p.n[2] /= len;
      p.d /= len;
    }
    return planes;
  }
}

export default InstancedMeshGroup;
