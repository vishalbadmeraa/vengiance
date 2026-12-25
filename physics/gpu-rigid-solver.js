const WGSL_RIGID_SOLVER = `
struct RigidBody {
  posX : f32, posY : f32, posZ : f32, pad0 : f32,
  rotX : f32, rotY : f32, rotZ : f32, rotW : f32,
  velX : f32, velY : f32, velZ : f32, pad1 : f32,
  angVelX : f32, angVelY : f32, angVelZ : f32, pad2 : f32,
  invMass : f32, invInertiaX : f32, invInertiaY : f32, invInertiaZ : f32,
  radius : f32, restitution : f32, friction : f32, isStatic : f32
};

struct Contact {
  bodyA : u32, bodyB : u32,
  posX : f32, posY : f32, posZ : f32,
  normX : f32, normY : f32, normZ : f32,
  penetration : f32
};

struct SimParams {
  dt : f32, gravity : f32, damping : f32, pad : f32
};

@group(0) @binding(0) var<storage, read_write> bodies : array<RigidBody>;
@group(0) @binding(1) var<storage, read> contacts : array<Contact>;
@group(0) @binding(2) var<uniform> params : SimParams;
@group(0) @binding(3) var<storage, read_write> pairCount : atomic<u32>;

fn integratePosition(id : u32) {
  var body = bodies[id];
  if (body.isStatic > 0.5) { return; }
  let dt = params.dt;
  body.velY = body.velY - params.gravity * dt;
  body.velX = body.velX * (1.0 - params.damping * dt);
  body.velY = body.velY * (1.0 - params.damping * dt);
  body.velZ = body.velZ * (1.0 - params.damping * dt);
  body.posX = body.posX + body.velX * dt;
  body.posY = body.posY + body.velY * dt;
  body.posZ = body.posZ + body.velZ * dt;
  let ax = body.angVelX;
  let ay = body.angVelY;
  let az = body.angVelZ;
  let halfDt = 0.5 * dt;
  let qx = body.rotX, qy = body.rotY, qz = body.rotZ, qw = body.rotW;
  let dqx = halfDt * (ax * qw + ay * qz - az * qy);
  let dqy = halfDt * (ay * qw + az * qx - ax * qz);
  let dqz = halfDt * (az * qw + ax * qy - ay * qx);
  let dqw = halfDt * (-ax * qx - ay * qy - az * qz);
  qx = qx + dqx;
  qy = qy + dqy;
  qz = qz + dqz;
  qw = qw + dqw;
  let qlen = sqrt(qx * qx + qy * qy + qz * qz + qw * qw);
  if (qlen > 0.0) {
    body.rotX = qx / qlen;
    body.rotY = qy / qlen;
    body.rotZ = qz / qlen;
    body.rotW = qw / qlen;
  }
  bodies[id] = body;
}

fn resolveContact(id : u32) {
  var body = bodies[id];
  if (body.isStatic > 0.5) { return; }
  let numContacts = atomicLoad(&pairCount);
  if (numContacts == 0u) { return; }
  let dt = params.dt;
  for (var ci = 0u; ci < numContacts; ci++) {
    let c = contacts[ci];
    if (c.bodyA != id && c.bodyB != id) { continue; }
    let isA = c.bodyA == id;
    var other = bodies[isA ? c.bodyB : c.bodyA];
    let normX = c.normX;
    let normY = c.normY;
    let normZ = c.normZ;
    let pen = c.penetration;
    let totalInvMass = body.invMass + other.invMass;
    if (totalInvMass < 1e-10) { continue; }
    let corr = pen / totalInvMass;
    if (isA) {
      body.posX = body.posX + normX * corr * body.invMass;
      body.posY = body.posY + normY * corr * body.invMass;
      body.posZ = body.posZ + normZ * corr * body.invMass;
    }
    let relVx = body.velX - other.velX;
    let relVy = body.velY - other.velY;
    let relVz = body.velZ - other.velZ;
    let relVn = relVx * normX + relVy * normY + relVz * normZ;
    if (relVn > 0.0) { return; }
    let rest = (body.restitution + other.restitution) * 0.5;
    let j = -(1.0 + rest) * relVn / totalInvMass;
    if (isA) {
      body.velX = body.velX + j * normX * body.invMass;
      body.velY = body.velY + j * normY * body.invMass;
      body.velZ = body.velZ + j * normZ * body.invMass;
    }
  }
  bodies[id] = body;
}

fn detectCollisions(id : u32) {
  let numBodies = arrayLength(&bodies);
  for (var j = id + 1u; j < numBodies; j++) {
    var a = bodies[id];
    var b = bodies[j];
    if (a.isStatic > 0.5 && b.isStatic > 0.5) { continue; }
    let dx = b.posX - a.posX;
    let dy = b.posY - a.posY;
    let dz = b.posZ - a.posZ;
    let dist = sqrt(dx * dx + dy * dy + dz * dz);
    let sumR = a.radius + b.radius;
    if (dist < sumR && dist > 1e-10) {
      let pen = sumR - dist;
      let nx = dx / dist;
      let ny = dy / dist;
      let nz = dz / dist;
      let contactIdx = atomicAdd(&pairCount, 1u);
      if (contactIdx < 256u) {
        contacts[contactIdx].bodyA = id;
        contacts[contactIdx].bodyB = j;
        contacts[contactIdx].posX = (a.posX + b.posX) * 0.5;
        contacts[contactIdx].posY = (a.posY + b.posY) * 0.5;
        contacts[contactIdx].posZ = (a.posZ + b.posZ) * 0.5;
        contacts[contactIdx].normX = nx;
        contacts[contactIdx].normY = ny;
        contacts[contactIdx].normZ = nz;
        contacts[contactIdx].penetration = pen;
      }
    }
  }
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id : vec3<u32>) {
  let i = id.x;
  let numBodies = arrayLength(&bodies);
  if (i >= numBodies) { return; }
  detectCollisions(i);
  integratePosition(i);
  resolveContact(i);
}
`;

export class GPURigidSolver {
  constructor(options = {}) {
    this.maxBodies = options.maxBodies || 1024;
    this.maxContacts = options.maxContacts || 256;
    this.gravity = options.gravity ?? 9.81;
    this.damping = options.damping ?? 0.01;
    this._device = null;
    this._pipeline = null;
    this._bindGroup = null;
    this._bodyBuffer = null;
    this._contactBuffer = null;
    this._paramsBuffer = null;
    this._pairCountBuffer = null;
    this._initialized = false;
    this._bodyData = new Float32Array(this.maxBodies * 16);
    this._bodyCount = 0;
  }

  async init(device) {
    this._device = device;
    const bodySize = this.maxBodies * 64;
    const contactSize = this.maxContacts * 40;
    this._bodyBuffer = device.createBuffer({
      size: bodySize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    this._contactBuffer = device.createBuffer({
      size: contactSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this._paramsBuffer = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this._pairCountBuffer = device.createBuffer({
      size: 4,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    const shaderModule = device.createShaderModule({ code: WGSL_RIGID_SOLVER });
    this._pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    });
    this._bindGroup = device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this._bodyBuffer } },
        { binding: 1, resource: { buffer: this._contactBuffer } },
        { binding: 2, resource: { buffer: this._paramsBuffer } },
        { binding: 3, resource: { buffer: this._pairCountBuffer } },
      ],
    });
    this._initialized = true;
  }

  addBody(params = {}) {
    const idx = this._bodyCount++;
    const off = idx * 16;
    this._bodyData[off] = params.x || 0;
    this._bodyData[off + 1] = params.y || 0;
    this._bodyData[off + 2] = params.z || 0;
    this._bodyData[off + 4] = params.rx || 0;
    this._bodyData[off + 5] = params.ry || 0;
    this._bodyData[off + 6] = params.rz || 0;
    this._bodyData[off + 7] = params.rw || 1;
    this._bodyData[off + 12] = params.radius || 0.5;
    this._bodyData[off + 13] = params.restitution ?? 0.3;
    this._bodyData[off + 14] = params.friction ?? 0.5;
    this._bodyData[off + 15] = params.isStatic ? 1 : 0;
    const mass = params.mass || 1;
    this._bodyData[off + 8] = mass > 0 ? 1 / mass : 0;
    const inertia = params.inertia || 0.4 * mass * (params.radius || 0.5) ** 2;
    this._bodyData[off + 9] = inertia > 0 ? 1 / inertia : 0;
    this._bodyData[off + 10] = inertia > 0 ? 1 / inertia : 0;
    this._bodyData[off + 11] = inertia > 0 ? 1 / inertia : 0;
    return idx;
  }

  removeBody(index) {
    if (index >= this._bodyCount) return;
    const last = this._bodyCount - 1;
    if (index !== last) {
      const srcOff = last * 16, dstOff = index * 16;
      for (let i = 0; i < 16; i++) this._bodyData[dstOff + i] = this._bodyData[srcOff + i];
    }
    this._bodyCount--;
  }

  setBodyPosition(index, x, y, z) {
    if (index >= this._bodyCount) return;
    const off = index * 16;
    this._bodyData[off] = x;
    this._bodyData[off + 1] = y;
    this._bodyData[off + 2] = z;
  }

  setBodyVelocity(index, vx, vy, vz) {
    if (index >= this._bodyCount) return;
    const off = index * 16;
    this._bodyData[off + 8] = vx;
    this._bodyData[off + 9] = vy;
    this._bodyData[off + 10] = vz;
  }

  setBodyRotation(index, rx, ry, rz, rw) {
    if (index >= this._bodyCount) return;
    const off = index * 16;
    this._bodyData[off + 4] = rx;
    this._bodyData[off + 5] = ry;
    this._bodyData[off + 6] = rz;
    this._bodyData[off + 7] = rw;
  }

  step(dt) {
    if (!this._initialized) return;
    const device = this._device;
    device.queue.writeBuffer(this._bodyBuffer, 0, this._bodyData);
    const params = new Float32Array([dt, this.gravity, this.damping, 0]);
    device.queue.writeBuffer(this._paramsBuffer, 0, params);
    const zero = new Uint32Array([0]);
    device.queue.writeBuffer(this._pairCountBuffer, 0, zero);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this._pipeline);
    pass.setBindGroup(0, this._bindGroup);
    pass.dispatchWorkgroups(Math.ceil(this._bodyCount / 64));
    pass.end();
    device.queue.submit([encoder.finish()]);
    this._readbackBodies();
  }

  async _readbackBodies() {
    if (!this._device) return;
    const size = this._bodyCount * 64;
    const staging = this._device.createBuffer({
      size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = this._device.createCommandEncoder();
    encoder.copyBufferToBuffer(this._bodyBuffer, 0, staging, 0, size);
    this._device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(staging.getMappedRange());
    for (let i = 0; i < this._bodyCount; i++) {
      const srcOff = i * 16, dstOff = i * 16;
      for (let j = 0; j < 16; j++) this._bodyData[dstOff + j] = data[srcOff + j];
    }
    staging.unmap();
    staging.destroy();
  }

  getBodyPosition(index) {
    if (index >= this._bodyCount) return null;
    const off = index * 16;
    return { x: this._bodyData[off], y: this._bodyData[off + 1], z: this._bodyData[off + 2] };
  }

  getBodyRotation(index) {
    if (index >= this._bodyCount) return null;
    const off = index * 16;
    return { x: this._bodyData[off + 4], y: this._bodyData[off + 5], z: this._bodyData[off + 6], w: this._bodyData[off + 7] };
  }

  getBodyVelocity(index) {
    if (index >= this._bodyCount) return null;
    const off = index * 16;
    return { x: this._bodyData[off + 8], y: this._bodyData[off + 9], z: this._bodyData[off + 10] };
  }

  getBodyCount() { return this._bodyCount; }

  dispose() {
    for (const buf of [this._bodyBuffer, this._contactBuffer, this._paramsBuffer, this._pairCountBuffer]) {
      if (buf) buf.destroy();
    }
    this._initialized = false;
    this._bodyCount = 0;
  }
}

export default GPURigidSolver;
