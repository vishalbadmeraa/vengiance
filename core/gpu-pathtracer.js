const WGSL_PATH_TRACE_SHADER = `
struct Ray {
  originX : f32, originY : f32, originZ : f32, pad0 : f32,
  dirX : f32, dirY : f32, dirZ : f32, pad1 : f32
};

struct Hit {
  hit : f32, dist : f32,
  posX : f32, posY : f32, posZ : f32,
  normX : f32, normY : f32, normZ : f32,
  albedoR : f32, albedoG : f32, albedoB : f32,
  emissiveR : f32, emissiveG : f32, emissiveB : f32,
  roughness : f32, metallic : f32
};

struct Sphere {
  cx : f32, cy : f32, cz : f32, radius : f32,
  albedoR : f32, albedoG : f32, albedoB : f32,
  emissiveR : f32, emissiveG : f32, emissiveB : f32,
  roughness : f32, metallic : f32
};

struct Camera {
  ox : f32, oy : f32, oz : f32,
  ux : f32, uy : f32, uz : f32,
  vx : f32, vy : f32, vz : f32,
  wx : f32, wy : f32, wz : f32
};

struct Frame {
  sampleIndex : u32, bounceCount : u32, frameNum : u32, pad : u32
};

@group(0) @binding(0) var<storage, read_write> rays : array<Ray>;
@group(0) @binding(1) var<storage, read_write> hits : array<Hit>;
@group(0) @binding(2) var<storage, read_write> output : array<vec4<f32>>;
@group(0) @binding(3) var<uniform> camera : Camera;
@group(0) @binding(4) var<uniform> frame : Frame;
@group(0) @binding(5) var<storage, read> spheres : array<Sphere>;

fn rand(seed : u32) -> f32 {
  let x = seed * 1664525u + 1013904223u;
  return f32(x & 0x7fffffffu) / f32(0x80000000u);
}

fn intersectSphere(ox : f32, oy : f32, oz : f32, dx : f32, dy : f32, dz : f32, sphere : Sphere) -> f32 {
  let cxo = ox - sphere.cx;
  let cyo = oy - sphere.cy;
  let czo = oz - sphere.cz;
  let b = 2.0 * (dx * cxo + dy * cyo + dz * czo);
  let c = cxo * cxo + cyo * cyo + czo * czo - sphere.radius * sphere.radius;
  let disc = b * b - 4.0 * c;
  if (disc < 0.0) { return -1.0; }
  let sqrtDisc = sqrt(disc);
  let t1 = (-b - sqrtDisc) * 0.5;
  if (t1 > 0.001) { return t1; }
  let t2 = (-b + sqrtDisc) * 0.5;
  if (t2 > 0.001) { return t2; }
  return -1.0;
}

fn traceScene(ox : f32, oy : f32, oz : f32, dx : f32, dy : f32, dz : f32, numSpheres : u32) -> Hit {
  var hit : Hit;
  hit.hit = 0.0;
  hit.dist = 1e10;
  var i = 0u;
  while (i < numSpheres) {
    let t = intersectSphere(ox, oy, oz, dx, dy, dz, spheres[i]);
    if (t > 0.001 && t < hit.dist) {
      hit.hit = 1.0;
      hit.dist = t;
      hit.posX = ox + dx * t;
      hit.posY = oy + dy * t;
      hit.posZ = oz + dz * t;
      let nx = hit.posX - spheres[i].cx;
      let ny = hit.posY - spheres[i].cy;
      let nz = hit.posZ - spheres[i].cz;
      let nlen = sqrt(nx * nx + ny * ny + nz * nz);
      hit.normX = nx / nlen;
      hit.normY = ny / nlen;
      hit.normZ = nz / nlen;
      hit.albedoR = spheres[i].albedoR;
      hit.albedoG = spheres[i].albedoG;
      hit.albedoB = spheres[i].albedoB;
      hit.emissiveR = spheres[i].emissiveR;
      hit.emissiveG = spheres[i].emissiveG;
      hit.emissiveB = spheres[i].emissiveB;
      hit.roughness = spheres[i].roughness;
      hit.metallic = spheres[i].metallic;
    }
    i++;
  }
  return hit;
}

fn cosWeightedHemisphere(nx : f32, ny : f32, nz : f32, seed1 : f32, seed2 : f32) -> vec3<f32> {
  let theta = 6.28318 * seed1;
  let u = seed2;
  let r = sqrt(1.0 - u * u);
  let tx = nx;
  let ty = ny;
  let tz = nz;
  var up = vec3<f32>(0.0, 1.0, 0.0);
  if (abs(ty) > 0.99) { up = vec3<f32>(1.0, 0.0, 0.0); }
  let tangent = normalize(cross(up, vec3<f32>(tx, ty, tz)));
  let bitangent = cross(vec3<f32>(tx, ty, tz), tangent);
  return tangent * r * cos(theta) + bitangent * r * sin(theta) + vec3<f32>(tx, ty, tz) * u;
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) id : vec3<u32>) {
  let width = 512u;
  let height = 512u;
  let px = id.x;
  let py = id.y;
  if (px >= width || py >= height) { return; }
  let idx = py * width + px;
  let pixelSeed = px * 2654435761u + py * 2246822519u + frame.sampleIndex * 3266489917u;
  let sx = rand(pixelSeed);
  let sy = rand(pixelSeed + 1u);
  let u = (f32(px) + sx) / f32(width);
  let v = (f32(py) + sy) / f32(height);
  let rayDir = normalize(camera.ux * u * 2.0 - 1.0 + camera.vx * v * 2.0 - 1.0 + vec3<f32>(camera.wx, camera.wy, camera.wz));
  var ox = camera.ox;
  var oy = camera.oy;
  var oz = camera.oz;
  var dx = rayDir.x;
  var dy = rayDir.y;
  var dz = rayDir.z;
  var accumR = 0.0;
  var accumG = 0.0;
  var accumB = 0.0;
  var throughputR = 1.0;
  var throughputG = 1.0;
  var throughputB = 1.0;
  var bounces = 0u;
  while (bounces < frame.bounceCount) {
    let hit = traceScene(ox, oy, oz, dx, dy, dz, 8u);
    if (hit.hit < 0.5) {
      accumR += throughputR * 0.5;
      accumG += throughputG * 0.5;
      accumB += throughputB * 0.5;
      break;
    }
    accumR += throughputR * hit.emissiveR;
    accumG += throughputG * hit.emissiveG;
    accumB += throughputB * hit.emissiveB;
    let s1 = rand(pixelSeed + bounces * 5u + 10u);
    let s2 = rand(pixelSeed + bounces * 5u + 11u);
    let n = vec3<f32>(hit.normX, hit.normY, hit.normZ);
    let rough = max(hit.roughness, 0.01);
    let metal = hit.metallic;
    let newDir = cosWeightedHemisphere(n.x, n.y, n.z, s1, s2);
    ox = hit.posX + newDir.x * 0.001;
    oy = hit.posY + newDir.y * 0.001;
    oz = hit.posZ + newDir.z * 0.001;
    dx = newDir.x;
    dy = newDir.y;
    dz = newDir.z;
    let f0 = mix(0.04, hit.albedoR, metal);
    let f1 = mix(0.04, hit.albedoG, metal);
    let f2 = mix(0.04, hit.albedoB, metal);
    let ndotl = max(dot(newDir, n), 0.0);
    let diffuseR = (1.0 - metal) * hit.albedoR / 3.14159;
    let diffuseG = (1.0 - metal) * hit.albedoG / 3.14159;
    let diffuseB = (1.0 - metal) * hit.albedoB / 3.14159;
    let invPi = 0.31831;
    throughputR *= (diffuseR + f0 * 0.5) * invPi;
    throughputG *= (diffuseG + f1 * 0.5) * invPi;
    throughputB *= (diffuseB + f2 * 0.5) * invPi;
    let lum = (throughputR + throughputG + throughputB) * 0.333;
    if (lum < 0.001) { break; }
    bounces++;
  }
  output[idx] = vec4<f32>(accumR, accumG, accumB, 1.0);
}
`;

export class GPURayTracer {
  constructor(options = {}) {
    this.width = options.width || 512;
    this.height = options.height || 512;
    this.bounceCount = options.bounceCount || 4;
    this.samples = 0;
    this.maxSamples = options.maxSamples || 1024;
    this._device = null;
    this._pipeline = null;
    this._bindGroup = null;
    this._outputBuffer = null;
    this._cameraBuffer = null;
    this._frameBuffer = null;
    this._sphereBuffer = null;
    this._accumBuffer = null;
    this._initialized = false;
    this._frame = 0;
    this.camera = {
      position: [0, 0, 5],
      lookAt: [0, 0, 0],
      up: [0, 1, 0],
      fov: 60
    };
    this.spheres = [];
  }

  async init(device, format = 'bgra8unorm') {
    this._device = device;
    const pixelCount = this.width * this.height;
    this._outputBuffer = device.createBuffer({
      size: pixelCount * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    this._accumBuffer = device.createBuffer({
      size: pixelCount * 16,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    this._cameraBuffer = device.createBuffer({
      size: 64,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    this._frameBuffer = device.createBuffer({
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const sphereData = new Float32Array(16 * 64);
    this._sphereBuffer = device.createBuffer({
      size: sphereData.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    this._setupDefaultScene();
    this._uploadSpheres();
    const shaderModule = device.createShaderModule({ code: WGSL_PATH_TRACE_SHADER });
    this._pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: shaderModule, entryPoint: 'main' },
    });
    this._bindGroup = device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(0),
      entries: [
        { binding: 0, resource: { buffer: this._outputBuffer } },
        { binding: 1, resource: { buffer: this._outputBuffer } },
        { binding: 2, resource: { buffer: this._accumBuffer } },
        { binding: 3, resource: { buffer: this._cameraBuffer } },
        { binding: 4, resource: { buffer: this._frameBuffer } },
        { binding: 5, resource: { buffer: this._sphereBuffer } },
      ],
    });
    this._initialized = true;
  }

  _setupDefaultScene() {
    this.spheres = [
      { cx: 0, cy: -100.5, cz: 0, radius: 100, albedo: [0.7, 0.7, 0.7], emissive: [0, 0, 0], roughness: 0.8, metallic: 0 },
      { cx: 0, cy: 0, cz: -1, radius: 0.5, albedo: [0.8, 0.2, 0.2], emissive: [0, 0, 0], roughness: 0.3, metallic: 0.8 },
      { cx: 1, cy: -0.2, cz: 0, radius: 0.3, albedo: [0.2, 0.8, 0.2], emissive: [0, 0, 0], roughness: 0.1, metallic: 0 },
      { cx: -1, cy: -0.2, cz: 0, radius: 0.3, albedo: [0.2, 0.2, 0.8], emissive: [0, 0, 0], roughness: 0.5, metallic: 0 },
      { cx: 0, cy: 0.8, cz: -0.5, radius: 0.2, albedo: [1, 1, 1], emissive: [5, 5, 5], roughness: 1, metallic: 0 },
      { cx: 0.5, cy: 0.3, cz: 1, radius: 0.2, albedo: [1, 0.8, 0.5], emissive: [0.5, 0.3, 0.1], roughness: 0.5, metallic: 0.5 },
      { cx: -0.5, cy: -0.1, cz: 0.8, radius: 0.15, albedo: [0.3, 0.5, 1], emissive: [0, 0, 0], roughness: 0.2, metallic: 0.9 },
      { cx: 0, cy: -0.4, cz: 1.5, radius: 0.25, albedo: [0.9, 0.9, 0.1], emissive: [0, 0, 0], roughness: 0.6, metallic: 0 },
    ];
  }

  _uploadSpheres() {
    const data = new Float32Array(8 * 16);
    for (let i = 0; i < Math.min(this.spheres.length, 8); i++) {
      const s = this.spheres[i];
      const off = i * 16;
      data[off] = s.cx; data[off + 1] = s.cy; data[off + 2] = s.cz; data[off + 3] = s.radius;
      data[off + 4] = s.albedo[0]; data[off + 5] = s.albedo[1]; data[off + 6] = s.albedo[2];
      data[off + 7] = s.emissive[0]; data[off + 8] = s.emissive[1]; data[off + 9] = s.emissive[2];
      data[off + 10] = s.roughness; data[off + 11] = s.metallic;
    }
    if (this._device && this._sphereBuffer) {
      this._device.queue.writeBuffer(this._sphereBuffer, 0, data);
    }
  }

  addSphere(cx, cy, cz, radius, albedo, emissive, roughness, metallic) {
    this.spheres.push({ cx, cy, cz, radius, albedo, emissive, roughness, metallic });
    this._uploadSpheres();
  }

  updateCamera() {
    const eye = this.camera.position;
    const target = this.camera.lookAt;
    const up = this.camera.up;
    const fwd = [target[0] - eye[0], target[1] - eye[1], target[2] - eye[2]];
    const flen = Math.sqrt(fwd[0] ** 2 + fwd[1] ** 2 + fwd[2] ** 2);
    if (flen < 1e-10) return;
    const wz = fwd[0] / flen, wy = fwd[1] / flen, wz2 = fwd[2] / flen;
    const r = [up[1] * wz2 - up[2] * wy, up[2] * wz - up[0] * wz2, up[0] * wy - up[1] * wz];
    const rlen = Math.sqrt(r[0] ** 2 + r[1] ** 2 + r[2] ** 2);
    if (rlen < 1e-10) return;
    const ux = r[0] / rlen, uy = r[1] / rlen, uz = r[2] / rlen;
    const vx = wy * uz - wz2 * uy, vy = wz2 * ux - wz * uz, vz = wz * uy - wy * ux;
    const fovRad = this.camera.fov * Math.PI / 180;
    const tanHalf = Math.tan(fovRad * 0.5);
    const aspect = this.width / this.height;
    const data = new Float32Array([
      eye[0], eye[1], eye[2],
      ux * tanHalf * aspect, uy * tanHalf * aspect, uz * tanHalf * aspect,
      vx * tanHalf, vy * tanHalf, vz * tanHalf,
      wz, wy, wz2
    ]);
    if (this._device) {
      this._device.queue.writeBuffer(this._cameraBuffer, 0, data);
    }
  }

  render() {
    if (!this._initialized) return;
    this._frame++;
    this.updateCamera();
    this.samples++;
    const frameData = new Uint32Array([this._frame, this.bounceCount, 0, 0]);
    if (this._device) {
      this._device.queue.writeBuffer(this._frameBuffer, 0, frameData);
      const encoder = this._device.createCommandEncoder();
      const pass = encoder.beginComputePass();
      pass.setPipeline(this._pipeline);
      pass.setBindGroup(0, this._bindGroup);
      pass.dispatchWorkgroups(Math.ceil(this.width / 8), Math.ceil(this.height / 8));
      pass.end();
      this._device.queue.submit([encoder.finish()]);
    }
  }

  async readback() {
    if (!this._device) return null;
    const size = this.width * this.height * 16;
    const staging = this._device.createBuffer({
      size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const encoder = this._device.createCommandEncoder();
    encoder.copyBufferToBuffer(this._accumBuffer, 0, staging, 0, size);
    this._device.queue.submit([encoder.finish()]);
    await staging.mapAsync(GPUMapMode.READ);
    const data = new Float32Array(staging.getMappedRange());
    const pixels = new Uint8Array(this.width * this.height * 4);
    for (let i = 0; i < this.width * this.height; i++) {
      const r = Math.min(data[i * 4] / Math.max(1, this.samples), 1);
      const g = Math.min(data[i * 4 + 1] / Math.max(1, this.samples), 1);
      const b = Math.min(data[i * 4 + 2] / Math.max(1, this.samples), 1);
      pixels[i * 4] = Math.floor(Math.pow(r, 1 / 2.2) * 255);
      pixels[i * 4 + 1] = Math.floor(Math.pow(g, 1 / 2.2) * 255);
      pixels[i * 4 + 2] = Math.floor(Math.pow(b, 1 / 2.2) * 255);
      pixels[i * 4 + 3] = 255;
    }
    staging.unmap();
    staging.destroy();
    return pixels;
  }

  reset() {
    this._frame = 0;
    this.samples = 0;
  }

  dispose() {
    for (const buf of [this._outputBuffer, this._accumBuffer, this._cameraBuffer, this._frameBuffer, this._sphereBuffer]) {
      if (buf) buf.destroy();
    }
    this._initialized = false;
  }
}

export default GPURayTracer;
