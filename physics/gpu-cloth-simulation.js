const WGSL_CLOTH_SIMULATION = `
struct Particle {
  posX : f32, posY : f32, posZ : f32, pad0 : f32,
  prevX : f32, prevY : f32, prevZ : f32, pad1 : f32,
  velX : f32, velY : f32, velZ : f32, pad2 : f32,
  invMass : f32, pinned : f32, pad3 : f32, pad4 : f32
};

struct Constraint {
  i1 : u32, i2 : u32,
  restLen : f32, stiffness : f32,
  broken : f32, pad0 : f32, pad1 : f32, pad2 : f32
};

struct SimParams {
  dt : f32, gravity : f32, damping : f32, windX : f32,
  windY : f32, windZ : f32, solverIterations : u32, numParticles : u32,
  numConstraints : u32, pad0 : f32, pad1 : f32, pad2 : f32
};

@group(0) @binding(0) var<storage, read_write> particles : array<Particle>;
@group(0) @binding(1) var<storage, read> constraints : array<Constraint>;
@group(0) @binding(2) var<uniform> params : SimParams;

fn integrateParticle(id : u32) {
  var p = particles[id];
  if (p.pinned > 0.5 || p.invMass < 1e-10) { return; }
  let dt = params.dt;
  p.prevX = p.posX;
  p.prevY = p.posY;
  p.prevZ = p.posZ;
  p.velY = p.velY - params.gravity * dt;
  let windStrength = 0.5;
  p.velX = p.velX + params.windX * windStrength * dt;
  p.velY = p.velY + params.windY * windStrength * dt;
  p.velZ = p.velZ + params.windZ * windStrength * dt;
  let damp = 1.0 / (1.0 + params.damping * dt);
  p.velX = p.velX * damp;
  p.velY = p.velY * damp;
  p.velZ = p.velZ * damp;
  p.posX = p.posX + p.velX * dt;
  p.posY = p.posY + p.velY * dt;
  p.posZ = p.posZ + p.velZ * dt;
  particles[id] = p;
}

fn satisfyConstraint(id : u32) {
  var p1 = particles[id];
  if (p1.pinned > 0.5 || p1.invMass < 1e-10) { return; }
  let numConstraints = params.numConstraints;
  for (var i = 0u; i < numConstraints; i++) {
    let c = constraints[i];
    if (c.broken > 0.5) { continue; }
    if (c.i1 != id && c.i2 != id) { continue; }
    let otherId = (c.i1 == id) ? c.i2 : c.i1;
    var p2 = particles[otherId];
    let dx = p2.posX - p1.posX;
    let dy = p2.posY - p1.posY;
    let dz = p2.posZ - p1.posZ;
    let dist = sqrt(dx * dx + dy * dy + dz * dz);
    if (dist < 1e-10) { continue; }
    let invMassTotal = p1.invMass + p2.invMass;
    if (invMassTotal < 1e-10) { continue; }
    let diff = (dist - c.restLen) / dist * c.stiffness;
    let corrX = dx * diff / invMassTotal;
    let corrY = dy * diff / invMassTotal;
    let corrZ = dz * diff / invMassTotal;
    p1.posX = p1.posX + corrX * p1.invMass;
    p1.posY = p1.posY + corrY * p1.invMass;
    p1.posZ = p1.posZ + corrZ * p1.invMass;
  }
  particles[id] = p1;
}

fn updateVelocity(id : u32) {
  var p = particles[id];
  if (p.pinned > 0.5 || p.invMass < 1e-10) { return; }
  let dt = max(params.dt, 1e-10);
  p.velX = (p.posX - p.prevX) / dt;
  p.velY = (p.posY - p.prevY) / dt;
  p.velZ = (p.posZ - p.prevZ) / dt;
  particles[id] = p;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id : vec3<u32>) {
  let i = id.x;
  let numParticles = params.numParticles;
  if (i >= numParticles) { return; }
  integrateParticle(i);
  let iters = params.solverIterations;
  for (var iter = 0u; iter < iters; iter++) {
    satisfyConstraint(i);
  }
  updateVelocity(i);
}
`;

export class GPUClothSimulation {
  constructor(options = {}) {
    this.width = options.width || 20;
    this.height = options.height || 20;
    this.totalParticles = (this.width + 1) * (this.height + 1);
    this.totalConstraints = (this.width * (this.height + 1) + (this.width + 1) * this.height) + (this.width * this.height * 2);
    this.gravity = options.gravity ?? 9.81;
    this.damping = options.damping ?? 0.05;
    this.wind = options.wind || [0.3, 0.1, 0.2];
    this.solverIterations = options.solverIterations || 3;
    this._device = null;
    this._pipeline = null;
    this._bindGroup = null;
    this._particleBuffer = null;
    this._constraintBuffer = null;
    this._paramsBuffer = null;
    this._initialized = false;
    this._particleData = new Float32Array(this.totalParticles * 16);
    this._constraintData = new Float32Array(this.totalConstraints * 8);
    this._built = false;
  }

  async init(device) {
    this._device = device;
    this._buildClothGrid();
    this._buildConstraints();
    const particleSize = this.totalParticles * 64;
    const constraintSize = this.totalConstraints * 32;
    this._particleBuffer = device.createBuffer({
      size: particleSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    this._constraintBuffer = device.createBuffer({
      size: constraintSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this._paramsBuffer = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this._particleBuffer, 0, this._particleData);
    device.queue.writeBuffer(this._constraintBuffer, 0, this._constraintData);
    const shaderModule = device.createShaderModule({ code: WGSL_CLOTH_SIMULATION });
    this._pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    });
    this._bindGroup = device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this._particleBuffer } },
        { binding: 1, resource: { buffer: this._constraintBuffer } },
        { binding: 2, resource: { buffer: this._paramsBuffer } },
      ],
    });
    this._initialized = true;
  }

  _buildClothGrid() {
    const cols = this.width + 1;
    const rows = this.height + 1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = (r * cols + c) * 16;
        const x = (c / this.width - 0.5) * this.width * 0.1;
        const z = (r / this.height - 0.5) * this.height * 0.1;
        const y = 2;
        this._particleData[idx] = x;
        this._particleData[idx + 1] = y;
        this._particleData[idx + 2] = z;
        this._particleData[idx + 4] = x;
        this._particleData[idx + 5] = y;
        this._particleData[idx + 6] = z;
        this._particleData[idx + 12] = 1;
        this._particleData[idx + 13] = 0;
        if (r === 0) {
          this._particleData[idx + 15] = 1;
        } else {
          this._particleData[idx + 14] = 0;
          this._particleData[idx + 15] = 0;
        }
      }
    }
  }

  _buildConstraints() {
    const cols = this.width + 1;
    const rows = this.height + 1;
    let ci = 0;
    const restLenX = 0.1;
    const restLenY = 0.1;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const off = ci++ * 8;
        this._constraintData[off] = r * cols + c;
        this._constraintData[off + 1] = r * cols + c + 1;
        this._constraintData[off + 2] = restLenX;
        this._constraintData[off + 3] = 0.9;
      }
    }
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols; c++) {
        const off = ci++ * 8;
        this._constraintData[off] = r * cols + c;
        this._constraintData[off + 1] = (r + 1) * cols + c;
        this._constraintData[off + 2] = restLenY;
        this._constraintData[off + 3] = 0.9;
      }
    }
    const shearRest = Math.sqrt(restLenX * restLenX + restLenY * restLenY);
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        let off = ci++ * 8;
        this._constraintData[off] = r * cols + c + 1;
        this._constraintData[off + 1] = (r + 1) * cols + c;
        this._constraintData[off + 2] = shearRest;
        this._constraintData[off + 3] = 0.5;
        off = ci++ * 8;
        this._constraintData[off] = r * cols + c;
        this._constraintData[off + 1] = (r + 1) * cols + c + 1;
        this._constraintData[off + 2] = shearRest;
        this._constraintData[off + 3] = 0.5;
      }
    }
  }

  step(dt) {
    if (!this._initialized) return;
    const device = this._device;
    const params = new Float32Array([
      dt, this.gravity, this.damping,
      this.wind[0], this.wind[1], this.wind[2],
      this.solverIterations, this.totalParticles, this.totalConstraints, 0, 0, 0
    ]);
    device.queue.writeBuffer(this._paramsBuffer, 0, params);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this._pipeline);
    pass.setBindGroup(0, this._bindGroup);
    pass.dispatchWorkgroups(Math.ceil(this.totalParticles / 64));
    pass.end();
    device.queue.submit([encoder.finish()]);
    this._readbackParticles();
  }

  async _readbackParticles() {
    if (!this._device) return;
    const size = this.totalParticles * 64;
    const staging = this._device.createBuffer({
      size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = this._device.createCommandEncoder();
    encoder.copyBufferToBuffer(this._particleBuffer, 0, staging, 0, size);
    this._device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(staging.getMappedRange());
    for (let i = 0; i < this.totalParticles * 16; i++) {
      this._particleData[i] = data[i];
    }
    staging.unmap();
    staging.destroy();
  }

  getPositions() {
    const count = this.totalParticles;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const off = i * 16;
      positions[i * 3] = this._particleData[off];
      positions[i * 3 + 1] = this._particleData[off + 1];
      positions[i * 3 + 2] = this._particleData[off + 2];
    }
    return positions;
  }

  getMesh() {
    const cols = this.width + 1;
    const rows = this.height + 1;
    const positions = this.getPositions();
    const indices = new Uint32Array(this.width * this.height * 6);
    let idx = 0;
    for (let r = 0; r < this.height; r++) {
      for (let c = 0; c < this.width; c++) {
        const i0 = r * cols + c;
        const i1 = r * cols + c + 1;
        const i2 = (r + 1) * cols + c;
        const i3 = (r + 1) * cols + c + 1;
        indices[idx++] = i0; indices[idx++] = i1; indices[idx++] = i2;
        indices[idx++] = i1; indices[idx++] = i3; indices[idx++] = i2;
      }
    }
    return { positions, indices };
  }

  pinVertex(index) {
    if (index >= 0 && index < this.totalParticles) {
      this._particleData[index * 16 + 15] = 1;
    }
  }

  unpinVertex(index) {
    if (index >= 0 && index < this.totalParticles) {
      this._particleData[index * 16 + 15] = 0;
    }
  }

  setWind(x, y, z) {
    this.wind = [x, y, z];
  }

  getParticleCount() { return this.totalParticles; }

  dispose() {
    for (const buf of [this._particleBuffer, this._constraintBuffer, this._paramsBuffer]) {
      if (buf) buf.destroy();
    }
    this._initialized = false;
  }
}

export default GPUClothSimulation;
