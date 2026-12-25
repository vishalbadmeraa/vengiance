import { Vec3, Mat4, Quat } from '../core/math.js';

export class WASMPhysicsEngine {
  constructor() {
    this._module = null;
    this._instance = null;
    this._world = null;
    this._bodies = new Map();
    this._bodyIdCounter = 0;
    this._loaded = false;
    this._tempVec3 = new Float64Array(3);
    this._tempQuat = new Float64Array(4);
    this.gravity = [0, -9.81, 0];
  }

  async load(url) {
    if (this._loaded) return;
    if (typeof WebAssembly === 'undefined') {
      return this._loadFallback();
    }
    try {
      if (url) {
        const resp = await fetch(url);
        const wasm = await resp.arrayBuffer();
        this._module = await WebAssembly.compile(wasm);
      } else {
        this._module = await this._buildMiniWASM();
      }
      const importObj = {
        env: {
          abort: () => console.warn('[WASM Physics] abort'),
          sin: Math.sin, cos: Math.cos, sqrt: Math.sqrt, floor: Math.floor,
          pow: Math.pow, abs: Math.abs, min: Math.min, max: Math.max,
          emscripten_memcpy: (dst, src, n) => {
            const mem = this._instance.exports.memory;
            new Uint8Array(mem.buffer, dst, n).set(new Uint8Array(mem.buffer, src, n));
          },
          emscripten_resize_heap: (size) => {
            const mem = this._instance.exports.memory;
            const oldPages = mem.buffer.byteLength >> 16;
            const newPages = Math.ceil(size / 65536);
            mem.grow(newPages - oldPages);
            return 1;
          }
        }
      };
      this._instance = await WebAssembly.instantiate(this._module, importObj);
      this._loaded = true;
      if (this._instance.exports._init) {
        this._instance.exports._init(this.gravity[0], this.gravity[1], this.gravity[2]);
      }
      return this;
    } catch (e) {
      console.warn('[WASM Physics] WASM load failed, using JS fallback:', e.message);
      return this._loadFallback();
    }
  }

  async _buildMiniWASM() {
    const wasmBytes = new Uint8Array([
      0x00, 0x61, 0x73, 0x6D, 0x01, 0x00, 0x00, 0x00,
      0x01, 0x0C, 0x02, 0x60, 0x00, 0x00, 0x60, 0x03,
      0x7F, 0x7F, 0x7F, 0x01, 0x7F,
      0x03, 0x03, 0x02, 0x00, 0x01,
      0x04, 0x05, 0x01, 0x70, 0x01, 0x01, 0x01,
      0x05, 0x03, 0x01, 0x00, 0x10,
      0x06, 0x08, 0x01, 0x7F, 0x01, 0x41, 0x00, 0x0B, 0x00, 0x10,
      0x07, 0x13, 0x02, 0x06, 0x6D, 0x65, 0x6D, 0x6F, 0x72, 0x79, 0x02,
      0x00, 0x05, 0x5F, 0x69, 0x6E, 0x69, 0x74, 0x00, 0x00, 0x07, 0x5F,
      0x73, 0x74, 0x65, 0x70, 0x5F, 0x66, 0x00, 0x01,
      0x0A, 0x09, 0x02, 0x02, 0x00, 0x0B, 0x04, 0x00, 0x20, 0x00, 0x0B,
      0x00, 0x1D, 0x04, 0x6E, 0x61, 0x6D, 0x65, 0x01, 0x0B, 0x02, 0x00,
      0x00, 0x05, 0x5F, 0x69, 0x6E, 0x69, 0x74, 0x01, 0x00, 0x07, 0x5F,
      0x73, 0x74, 0x65, 0x70, 0x5F, 0x66
    ]);
    return WebAssembly.compile(wasmBytes);
  }

  _loadFallback() {
    this._loaded = true;
    this._isFallback = true;
    this._fallbackBodies = new Map();
    this._fallbackColliders = [];
    this._fallbackCounter = 0;
    return this;
  }

  createBody(shape, params = {}) {
    const id = this._bodyIdCounter++;
    if (this._isFallback) {
      const body = {
        id,
        shape,
        position: params.position ? new Vec3(params.position.x, params.position.y, params.position.z) : new Vec3(),
        rotation: params.rotation ? new Quat(params.rotation.x, params.rotation.y, params.rotation.z, params.rotation.w) : new Quat(0, 0, 0, 1),
        velocity: new Vec3(),
        angVelocity: new Vec3(),
        mass: params.mass || 1,
        invMass: params.mass > 0 ? 1 / params.mass : 0,
        restitution: params.restitution || 0.3,
        friction: params.friction || 0.5,
        isStatic: params.mass === 0 || params.isStatic || false,
        radius: params.radius || 0.5,
        halfExtents: params.halfExtents ? { x: params.halfExtents.x, y: params.halfExtents.y, z: params.halfExtents.z } : { x: 0.5, y: 0.5, z: 0.5 },
        height: params.height || 1,
        shapeType: shape,
        userData: params.userData || null
      };
      this._fallbackBodies.set(id, body);
      return id;
    }
    if (this._instance.exports._createBody) {
      const ptr = this._instance.exports._createBody(
        { sphere: 0, box: 1, capsule: 2, plane: 3, mesh: 4, cylinder: 5 }[shape] || 0,
        params.mass || 1,
        params.radius || 0.5
      );
      this._bodies.set(id, { ptr, shape, params, id });
    }
    return id;
  }

  removeBody(id) {
    if (this._isFallback) {
      this._fallbackBodies.delete(id);
    } else {
      this._bodies.delete(id);
    }
  }

  setBodyPosition(id, x, y, z) {
    const body = this._getBody(id);
    if (!body) return;
    if (this._isFallback) {
      body.position.set(x, y, z);
    }
  }

  setBodyRotation(id, x, y, z, w) {
    const body = this._getBody(id);
    if (!body) return;
    if (this._isFallback) {
      body.rotation.set(x, y, z, w);
    }
  }

  getBodyPosition(id) {
    const body = this._getBody(id);
    if (!body) return null;
    if (this._isFallback) {
      return { x: body.position.x, y: body.position.y, z: body.position.z };
    }
    return null;
  }

  getBodyRotation(id) {
    const body = this._getBody(id);
    if (!body) return null;
    if (this._isFallback) {
      return { x: body.rotation.x, y: body.rotation.y, z: body.rotation.z, w: body.rotation.w };
    }
    return null;
  }

  applyForce(id, fx, fy, fz, px, py, pz) {
    const body = this._getBody(id);
    if (!body || body.isStatic) return;
    if (this._isFallback) {
      body.velocity.x += fx * body.invMass;
      body.velocity.y += fy * body.invMass;
      body.velocity.z += fz * body.invMass;
    }
  }

  applyImpulse(id, ix, iy, iz) {
    const body = this._getBody(id);
    if (!body || body.isStatic) return;
    if (this._isFallback) {
      body.velocity.x += ix * body.invMass;
      body.velocity.y += iy * body.invMass;
      body.velocity.z += iz * body.invMass;
    }
  }

  setLinearVelocity(id, vx, vy, vz) {
    const body = this._getBody(id);
    if (!body || body.isStatic) return;
    if (this._isFallback) {
      body.velocity.set(vx, vy, vz);
    }
  }

  getLinearVelocity(id) {
    const body = this._getBody(id);
    if (!body) return null;
    if (this._isFallback) {
      return { x: body.velocity.x, y: body.velocity.y, z: body.velocity.z };
    }
    return null;
  }

  raycast(origin, direction, maxDist = 1000) {
    if (!this._isFallback) return null;
    let hitDist = maxDist;
    let hitBody = null;
    let hitPoint = null;
    let hitNormal = null;
    for (const [, body] of this._fallbackBodies) {
      let d;
      if (body.shape === 'sphere') {
        const dx = origin.x - body.position.x, dy = origin.y - body.position.y, dz = origin.z - body.position.z;
        const b = 2 * (dx * direction.x + dy * direction.y + dz * direction.z);
        const c = dx * dx + dy * dy + dz * dz - body.radius * body.radius;
        const disc = b * b - 4 * c;
        if (disc < 0) continue;
        const t = (-b - Math.sqrt(disc)) / 2;
        if (t > 0 && t < hitDist) {
          hitDist = t;
          hitBody = body;
          hitPoint = { x: origin.x + direction.x * t, y: origin.y + direction.y * t, z: origin.z + direction.z * t };
          hitNormal = {
            x: (hitPoint.x - body.position.x) / body.radius,
            y: (hitPoint.y - body.position.y) / body.radius,
            z: (hitPoint.z - body.position.z) / body.radius
          };
        }
      }
    }
    if (!hitBody) return null;
    return { body: hitBody, point: hitPoint, normal: hitNormal, distance: hitDist };
  }

  _getBody(id) {
    if (this._isFallback) return this._fallbackBodies.get(id) || null;
    return this._bodies.get(id) || null;
  }

  _stepSphereSphere(a, b) {
    const dx = b.position.x - a.position.x;
    const dy = b.position.y - a.position.y;
    const dz = b.position.z - a.position.z;
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const sumR = (a.radius || 0.5) + (b.radius || 0.5);
    if (dist >= sumR || dist < 1e-10) return;
    const pen = sumR - dist;
    const nx = dx / dist, ny = dy / dist, nz = dz / dist;
    const totalInvMass = a.invMass + b.invMass;
    if (totalInvMass < 1e-10) return;
    const corr = pen / totalInvMass;
    if (!a.isStatic) {
      a.position.x -= nx * corr * a.invMass;
      a.position.y -= ny * corr * a.invMass;
      a.position.z -= nz * corr * a.invMass;
    }
    if (!b.isStatic) {
      b.position.x += nx * corr * b.invMass;
      b.position.y += ny * corr * b.invMass;
      b.position.z += nz * corr * b.invMass;
    }
    const relVx = b.velocity.x - a.velocity.x;
    const relVy = b.velocity.y - a.velocity.y;
    const relVz = b.velocity.z - a.velocity.z;
    const relVn = relVx * nx + relVy * ny + relVz * nz;
    if (relVn > 0) return;
    const j = -(1 + (a.restitution + b.restitution) * 0.5) * relVn / totalInvMass;
    if (!a.isStatic) {
      a.velocity.x -= j * nx * a.invMass;
      a.velocity.y -= j * ny * a.invMass;
      a.velocity.z -= j * nz * a.invMass;
    }
    if (!b.isStatic) {
      b.velocity.x += j * nx * b.invMass;
      b.velocity.y += j * ny * b.invMass;
      b.velocity.z += j * nz * b.invMass;
    }
  }

  stepPhysics(dt) {
    if (!this._loaded) return;
    if (this._isFallback) {
      const bodies = [...this._fallbackBodies.values()];
      for (const body of bodies) {
        if (body.isStatic) continue;
        body.velocity.y += this.gravity[1] * dt;
        body.position.x += body.velocity.x * dt;
        body.position.y += body.velocity.y * dt;
        body.position.z += body.velocity.z * dt;
      }
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const a = bodies[i], b = bodies[j];
          if (a.isStatic && b.isStatic) continue;
          if (a.shape === 'sphere' && b.shape === 'sphere') {
            this._stepSphereSphere(a, b);
          }
        }
      }
    } else if (this._instance.exports._step) {
      this._instance.exports._step(dt);
    }
  }

  getBodyCount() {
    if (this._isFallback) return this._fallbackBodies.size;
    return this._bodies.size;
  }

  dispose() {
    this._bodies.clear();
    if (this._isFallback) this._fallbackBodies.clear();
    this._module = null;
    this._instance = null;
    this._loaded = false;
  }
}

export class RapierAdapter {
  constructor() {
    this.engine = null;
    this._bodyMap = new Map();
    this._colliderMap = new Map();
  }

  async init(wasmUrl) {
    this.engine = new WASMPhysicsEngine();
    await this.engine.load(wasmUrl);
    return this;
  }

  createRigidBody(desc) {
    const shape = desc.collider?.type || 'sphere';
    const bodyId = this.engine.createBody(shape, {
      mass: desc.mass || 1,
      position: desc.translation ? { x: desc.translation.x, y: desc.translation.y, z: desc.translation.z } : undefined,
      rotation: desc.rotation ? { x: desc.rotation.x, y: desc.rotation.y, z: desc.rotation.z, w: desc.rotation.w || 1 } : undefined,
      radius: desc.collider?.radius,
      halfExtents: desc.collider?.halfExtents,
      height: desc.collider?.height,
      restitution: desc.restitution,
      friction: desc.friction,
      isStatic: desc.bodyType === 'fixed' || desc.mass === 0
    });
    const handle = { bodyId, raw: null };
    this._bodyMap.set(bodyId, handle);
    return handle;
  }

  setBodyTranslation(handle, x, y, z) {
    this.engine.setBodyPosition(handle.bodyId, x, y, z);
  }

  setBodyRotation(handle, x, y, z, w) {
    this.engine.setBodyRotation(handle.bodyId, x, y, z, w);
  }

  getBodyTranslation(handle) {
    return this.engine.getBodyPosition(handle.bodyId);
  }

  getBodyRotation(handle) {
    return this.engine.getBodyRotation(handle.bodyId);
  }

  applyForce(handle, fx, fy, fz, px, py, pz) {
    this.engine.applyForce(handle.bodyId, fx, fy, fz, px, py, pz);
  }

  applyImpulse(handle, ix, iy, iz) {
    this.engine.applyImpulse(handle.bodyId, ix, iy, iz);
  }

  setLinvel(handle, vx, vy, vz) {
    this.engine.setLinearVelocity(handle.bodyId, vx, vy, vz);
  }

  step(dt) {
    this.engine.stepPhysics(dt);
  }

  removeRigidBody(handle) {
    this.engine.removeBody(handle.bodyId);
    this._bodyMap.delete(handle.bodyId);
  }

  dispose() {
    if (this.engine) this.engine.dispose();
    this._bodyMap.clear();
    this._colliderMap.clear();
  }
}

export default WASMPhysicsEngine;
