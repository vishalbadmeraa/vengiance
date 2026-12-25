const WGSL_FLUID_SPH = `
struct Particle {
  posX : f32, posY : f32, posZ : f32, pad0 : f32,
  velX : f32, velY : f32, velZ : f32, pad1 : f32,
  density : f32, pressure : f32, lifetime : f32, age : f32
};

struct CellRef {
  particleIdx : u32, pad0 : u32, pad1 : u32, pad2 : u32
};

struct SimParams {
  dt : f32, gravity : f32, restDensity : f32, gasConstant : f32,
  viscosity : f32, surfaceTension : f32, particleMass : f32, kernelRadius : f32,
  numParticles : u32, numCells : u32, boundX : f32, boundY : f32
};

@group(0) @binding(0) var<storage, read_write> particles : array<Particle>;
@group(0) @binding(1) var<storage, read_write> grid : array<atomic<u32>>;
@group(0) @binding(2) var<storage, read_write> cellRefs : array<CellRef>;
@group(0) @binding(3) var<uniform> params : SimParams;

fn hashCell(cx : i32, cy : i32, cz : i32) -> u32 {
  let h = u32(cx * 73856093 + cy * 19349663 + cz * 83492791);
  return h % params.numCells;
}

fn poly6(r : f32, h : f32) -> f32 {
  if (r <= 0.0 || r >= h) { return 0.0; }
  let h2 = h * h;
  let diff = h2 - r * r;
  return 315.0 / (64.0 * 3.14159 * h * h * h * h * h * h * h * h * h) * diff * diff * diff;
}

fn spikyGrad(r : f32, h : f32) -> f32 {
  if (r <= 0.0 || r >= h) { return 0.0; }
  let diff = h - r;
  return -45.0 / (3.14159 * h * h * h * h * h * h) * diff * diff;
}

fn viscosityLaplacian(r : f32, h : f32) -> f32 {
  if (r <= 0.0 || r >= h) { return 0.0; }
  return 45.0 / (3.14159 * h * h * h * h * h * h) * (h - r);
}

fn buildGrid(id : u32) {
  let p = particles[id];
  let cs = params.kernelRadius;
  let cx = i32(floor(p.posX / cs));
  let cy = i32(floor(p.posY / cs));
  let cz = i32(floor(p.posZ / cs));
  let cellIdx = hashCell(cx, cy, cz);
  let slot = atomicAdd(&grid[cellIdx], 1u);
  if (slot < 64u) {
    let refIdx = cellIdx * 64u + slot;
    cellRefs[refIdx].particleIdx = id;
  }
}

fn computeDensityPressure(id : u32) {
  let p = particles[id];
  let h = params.kernelRadius;
  var density = 0.0;
  let cs = h;
  let cx = i32(floor(p.posX / cs));
  let cy = i32(floor(p.posY / cs));
  let cz = i32(floor(p.posZ / cs));
  for (var dz = -1; dz <= 1; dz++) {
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        let cellIdx = hashCell(cx + dx, cy + dy, cz + dz);
        let count = min(atomicLoad(&grid[cellIdx]), 64u);
        for (var ri = 0u; ri < count; ri++) {
          let refIdx = cellIdx * 64u + ri;
          let ni = cellRefs[refIdx].particleIdx;
          if (ni == id) { continue; }
          let np = particles[ni];
          let dx2 = p.posX - np.posX;
          let dy2 = p.posY - np.posY;
          let dz2 = p.posZ - np.posZ;
          let r = sqrt(dx2 * dx2 + dy2 * dy2 + dz2 * dz2);
          density += params.particleMass * poly6(r, h);
        }
      }
    }
  }
  var newP = particles[id];
  newP.density = max(density, 0.001);
  newP.pressure = params.gasConstant * (newP.density - params.restDensity);
  particles[id] = newP;
}

fn computeForces(id : u32) {
  let p = particles[id];
  let h = params.kernelRadius;
  var forceX = 0.0, forceY = 0.0, forceZ = 0.0;
  let cs = h;
  let cx = i32(floor(p.posX / cs));
  let cy = i32(floor(p.posY / cs));
  let cz = i32(floor(p.posZ / cs));
  for (var dz = -1; dz <= 1; dz++) {
    for (var dy = -1; dy <= 1; dy++) {
      for (var dx = -1; dx <= 1; dx++) {
        let cellIdx = hashCell(cx + dx, cy + dy, cz + dz);
        let count = min(atomicLoad(&grid[cellIdx]), 64u);
        for (var ri = 0u; ri < count; ri++) {
          let refIdx = cellIdx * 64u + ri;
          let ni = cellRefs[refIdx].particleIdx;
          if (ni == id) { continue; }
          let np = particles[ni];
          let dx2 = p.posX - np.posX;
          let dy2 = p.posY - np.posY;
          let dz2 = p.posZ - np.posZ;
          let r = sqrt(dx2 * dx2 + dy2 * dy2 + dz2 * dz2);
          if (r < 0.001 || r >= h) { continue; }
          let normX = dx2 / r;
          let normY = dy2 / r;
          let normZ = dz2 / r;
          let pressureForce = -params.particleMass * (p.pressure + np.pressure) / (2.0 * np.density) * spikyGrad(r, h);
          forceX += pressureForce * normX;
          forceY += pressureForce * normY;
          forceZ += pressureForce * normZ;
          let viscForce = params.viscosity * params.particleMass * (np.velX - p.velX) / np.density * viscosityLaplacian(r, h);
          forceX += viscForce;
          forceY += params.viscosity * params.particleMass * (np.velY - p.velY) / np.density * viscosityLaplacian(r, h);
          forceZ += params.viscosity * params.particleMass * (np.velZ - p.velZ) / np.density * viscosityLaplacian(r, h);
        }
      }
    }
  }
  var newP = particles[id];
  let dt = params.dt;
  newP.velX = newP.velX + (forceX / newP.density) * dt;
  newP.velY = newP.velY + (-params.gravity + forceY / newP.density) * dt;
  newP.velZ = newP.velZ + (forceZ / newP.density) * dt;
  newP.posX = newP.posX + newP.velX * dt;
  newP.posY = newP.posY + newP.velY * dt;
  newP.posZ = newP.posZ + newP.velZ * dt;
  let boundX = params.boundX;
  let boundY = params.boundY;
  if (newP.posY < 0.0) { newP.posY = 0.0; newP.velY = -newP.velY * 0.5; }
  if (newP.posX < -boundX) { newP.posX = -boundX; newP.velX = -newP.velX * 0.5; }
  if (newP.posX > boundX) { newP.posX = boundX; newP.velX = -newP.velX * 0.5; }
  if (newP.posZ < -boundX) { newP.posZ = -boundX; newP.velZ = -newP.velZ * 0.5; }
  if (newP.posZ > boundX) { newP.posZ = boundX; newP.velZ = -newP.velZ * 0.5; }
  newP.age = newP.age + dt;
  if (newP.age > newP.lifetime) {
    newP.posX = (f32(id) / f32(params.numParticles)) * boundX * 2.0 - boundX;
    newP.posY = 0.5;
    newP.posZ = (f32(id * 3) / f32(params.numParticles)) * boundX * 2.0 - boundX;
    newP.velX = 0.0;
    newP.velY = 0.0;
    newP.velZ = 0.0;
    newP.age = 0.0;
  }
  particles[id] = newP;
}

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id : vec3<u32>) {
  let i = id.x;
  let n = params.numParticles;
  if (i >= n) { return; }
  buildGrid(i);
  computeDensityPressure(i);
  computeForces(i);
}
`;

export class GPUFluiSimulation {
  constructor(options = {}) {
    this.maxParticles = options.maxParticles || 8000;
    this.gravity = options.gravity ?? 9.81;
    this.restDensity = options.restDensity ?? 1000;
    this.gasConstant = options.gasConstant ?? 200;
    this.viscosity = options.viscosity ?? 0.02;
    this.surfaceTension = options.surfaceTension ?? 0.007;
    this.particleMass = options.particleMass ?? 0.02;
    this.kernelRadius = options.kernelRadius ?? 0.1;
    this.bounds = options.bounds || { xMin: -1, xMax: 1, yMin: 0, yMax: 2, zMin: -1, zMax: 1 };
    this.numCells = options.numCells || 4096;
    this._device = null;
    this._pipeline = null;
    this._bindGroup = null;
    this._particleBuffer = null;
    this._gridBuffer = null;
    this._cellRefBuffer = null;
    this._paramsBuffer = null;
    this._initialized = false;
    this._particleData = new Float32Array(this.maxParticles * 16);
    this._gridData = new Uint32Array(this.numCells);
    this._cellRefData = new Uint32Array(this.numCells * 64);
    this._particleCount = 0;
  }

  async init(device) {
    this._device = device;
    this._initParticles();
    const particleSize = this.maxParticles * 64;
    const gridSize = this.numCells * 4;
    const cellRefSize = this.numCells * 64 * 16;
    this._particleBuffer = device.createBuffer({
      size: particleSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    this._gridBuffer = device.createBuffer({
      size: gridSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
    });
    this._cellRefBuffer = device.createBuffer({
      size: cellRefSize,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this._paramsBuffer = device.createBuffer({
      size: 48,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(this._particleBuffer, 0, this._particleData);
    const shaderModule = device.createShaderModule({ code: WGSL_FLUID_SPH });
    this._pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    });
    this._bindGroup = device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this._particleBuffer } },
        { binding: 1, resource: { buffer: this._gridBuffer } },
        { binding: 2, resource: { buffer: this._cellRefBuffer } },
        { binding: 3, resource: { buffer: this._paramsBuffer } },
      ],
    });
    this._initialized = true;
  }

  _initParticles() {
    const boundX = this.bounds.xMax - this.bounds.xMin;
    const n = this.maxParticles;
    const cols = Math.ceil(Math.sqrt(n));
    for (let i = 0; i < n; i++) {
      const off = i * 16;
      const col = i % cols;
      const row = Math.floor(i / cols);
      this._particleData[off] = (col / cols - 0.5) * boundX * 0.8;
      this._particleData[off + 1] = 0.5 + (row / cols) * 0.5;
      this._particleData[off + 2] = (row / cols - 0.5) * boundX * 0.5;
      this._particleData[off + 4] = (Math.random() - 0.5) * 0.1;
      this._particleData[off + 5] = 0;
      this._particleData[off + 6] = (Math.random() - 0.5) * 0.1;
      this._particleData[off + 10] = 8;
      this._particleData[off + 11] = Math.random() * 2;
    }
    this._particleCount = n;
  }

  addParticles(count) {
    const start = this._particleCount;
    const n = Math.min(count, this.maxParticles - start);
    const boundX = this.bounds.xMax - this.bounds.xMin;
    for (let i = 0; i < n; i++) {
      const off = (start + i) * 16;
      this._particleData[off] = (Math.random() - 0.5) * boundX * 0.8;
      this._particleData[off + 1] = 0.5 + Math.random() * 0.5;
      this._particleData[off + 2] = (Math.random() - 0.5) * boundX * 0.5;
      this._particleData[off + 4] = 0;
      this._particleData[off + 5] = 0;
      this._particleData[off + 6] = 0;
      this._particleData[off + 10] = 8;
      this._particleData[off + 11] = 0;
    }
    this._particleCount += n;
    if (this._device) {
      this._device.queue.writeBuffer(this._particleBuffer, 0, this._particleData);
    }
  }

  step(dt) {
    if (!this._initialized) return;
    const device = this._device;
    this._gridData.fill(0);
    device.queue.writeBuffer(this._gridBuffer, 0, this._gridData);
    device.queue.writeBuffer(this._particleBuffer, 0, this._particleData);
    const boundHalf = (this.bounds.xMax - this.bounds.xMin) * 0.5;
    const params = new Float32Array([
      dt, this.gravity, this.restDensity, this.gasConstant,
      this.viscosity, this.surfaceTension, this.particleMass, this.kernelRadius,
      this._particleCount, this.numCells, boundHalf, this.bounds.yMax
    ]);
    device.queue.writeBuffer(this._paramsBuffer, 0, params);
    const encoder = device.createCommandEncoder();
    const pass = encoder.beginComputePass();
    pass.setPipeline(this._pipeline);
    pass.setBindGroup(0, this._bindGroup);
    pass.dispatchWorkgroups(Math.ceil(this._particleCount / 64));
    pass.end();
    device.queue.submit([encoder.finish()]);
    this._readbackParticles();
  }

  async _readbackParticles() {
    if (!this._device) return;
    const size = this._particleCount * 64;
    const staging = this._device.createBuffer({
      size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = this._device.createCommandEncoder();
    encoder.copyBufferToBuffer(this._particleBuffer, 0, staging, 0, size);
    this._device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(staging.getMappedRange());
    for (let i = 0; i < this._particleCount * 16; i++) {
      this._particleData[i] = data[i];
    }
    staging.unmap();
    staging.destroy();
  }

  getPositions() {
    const positions = new Float32Array(this._particleCount * 3);
    for (let i = 0; i < this._particleCount; i++) {
      const off = i * 16;
      positions[i * 3] = this._particleData[off];
      positions[i * 3 + 1] = this._particleData[off + 1];
      positions[i * 3 + 2] = this._particleData[off + 2];
    }
    return positions;
  }

  getVelocities() {
    const velocities = new Float32Array(this._particleCount * 3);
    for (let i = 0; i < this._particleCount; i++) {
      const off = i * 16;
      velocities[i * 3] = this._particleData[off + 4];
      velocities[i * 3 + 1] = this._particleData[off + 5];
      velocities[i * 3 + 2] = this._particleData[off + 6];
    }
    return velocities;
  }

  getDensities() {
    const densities = new Float32Array(this._particleCount);
    for (let i = 0; i < this._particleCount; i++) {
      densities[i] = this._particleData[i * 16 + 8];
    }
    return densities;
  }

  getParticleCount() { return this._particleCount; }

  dispose() {
    for (const buf of [this._particleBuffer, this._gridBuffer, this._cellRefBuffer, this._paramsBuffer]) {
      if (buf) buf.destroy();
    }
    this._initialized = false;
  }
}

export default GPUFluiSimulation;
