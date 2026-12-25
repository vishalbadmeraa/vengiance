const path = require('path');
const fs = require('fs');

const SOLVER_TYPES = ['cloth', 'fluid', 'rigid', 'bvh', 'pt'];

class NativePhysics {
  constructor() {
    this.modules = {};
    this.fallbackMode = false;
  }

  async init(options = {}) {
    const wasmDir = options.wasmDir || path.join(__dirname, 'wasm');
    this.fallbackMode = options.fallback !== undefined ? options.fallback : false;

    if (typeof WebAssembly === 'undefined' || this.fallbackMode) {
      console.warn('[NativePhysics] WebAssembly not available, using JS fallback');
      this.fallbackMode = true;
      return;
    }

    for (const name of SOLVER_TYPES) {
      const wasmPath = path.join(wasmDir, `project_solver.wasm`);
      const jsPath = path.join(wasmDir, `project_solver.js`);

      try {
        if (fs.existsSync(wasmPath)) {
          const module = await this._loadWasm(wasmPath, jsPath);
          this.modules[name] = module;
          console.log(`[NativePhysics] Loaded project WASM module`);
        } else {
          console.warn(`[NativePhysics] ${wasmPath} not found, using JS fallback for project`);
          this.modules[name] = null;
        }
      } catch (err) {
        console.warn(`[NativePhysics] Failed to load project WASM: ${err.message}`);
        this.modules[name] = null;
      }
    }
  }

  async _loadWasm(wasmPath, jsPath) {
    if (fs.existsSync(jsPath)) {
      const glue = require(jsPath);
      const module = await glue({
        locateFile: (file) => path.join(path.dirname(wasmPath), file),
      });
      return module;
    }

    const wasmBuffer = fs.readFileSync(wasmPath);
    const importObject = {
      env: {
        memory: new WebAssembly.Memory({ initial: 256, maximum: 65536 }),
        table: new WebAssembly.Table({ initial: 0, element: 'anyfunc' }),
        abort: () => { throw new Error('WASM abort'); },
      },
      wasi_snapshot_preview1: {
        fd_write: () => 0,
        fd_close: () => 0,
        fd_seek: () => 0,
        proc_exit: () => {},
      },
    };

    const result = await WebAssembly.instantiate(wasmBuffer, importObject);
    return result.instance;
  }

  isAvailable(name) {
    return !this.fallbackMode && this.modules[name] !== undefined && this.modules[name] !== null;
  }

  isAnyAvailable() {
    return !this.fallbackMode && Object.values(this.modules).some(m => m !== null);
  }

  getModule(name) {
    return this.modules[name] || null;
  }

  // Cloth solver
  clothCreate(width, height, spacing) {
    if (this.isAvailable('cloth')) {
      const mod = this.modules.cloth;
      if (mod._cloth_create) {
        const ptr = mod._cloth_create(width, height, spacing);
        return { ptr, mod };
      }
      const ptr = mod.ccall('cloth_create', 'number', ['number', 'number', 'number'], [width, height, spacing]);
      return { ptr, mod };
    }
    return null;
  }

  clothSimulate(handle, dt) {
    if (handle) {
      handle.mod._cloth_simulate(handle.ptr, dt);
    }
  }

  clothGetParticles(handle) {
    if (!handle) return null;
    const count = handle.mod._cloth_get_particle_count(handle.ptr);
    const ptr = handle.mod._cloth_get_particles(handle.ptr);
    const floatView = new Float32Array(handle.mod.memory.buffer, ptr, count * 4);
    const result = [];
    for (let i = 0; i < count; i++) {
      result.push({
        x: floatView[i * 4],
        y: floatView[i * 4 + 1],
        z: floatView[i * 4 + 2],
      });
    }
    return result;
  }

  clothDestroy(handle) {
    if (handle) {
      handle.mod._cloth_destroy(handle.ptr);
    }
  }

  // Fluid solver
  fluidCreate(radius) {
    if (this.isAvailable('fluid')) {
      const mod = this.modules.fluid;
      const ptr = mod.ccall('fluid_create', 'number', ['number'], [radius]);
      return { ptr, mod };
    }
    return null;
  }

  fluidEmit(handle, x, y, z, count) {
    if (handle) {
      handle.mod._fluid_emit(handle.ptr, x, y, z, count);
    }
  }

  fluidSimulate(handle, dt) {
    if (handle) {
      handle.mod._fluid_simulate(handle.ptr, dt);
    }
  }

  fluidGetParticles(handle) {
    if (!handle) return null;
    const count = handle.mod._fluid_get_particle_count(handle.ptr);
    const ptr = handle.mod._fluid_get_particles(handle.ptr);
    const floatView = new Float32Array(handle.mod.memory.buffer, ptr, count * 4);
    const result = [];
    for (let i = 0; i < count; i++) {
      result.push({
        x: floatView[i * 4],
        y: floatView[i * 4 + 1],
        z: floatView[i * 4 + 2],
      });
    }
    return result;
  }

  fluidDestroy(handle) {
    if (handle) {
      handle.mod._fluid_destroy(handle.ptr);
    }
  }

  // Rigid body solver
  rigidCreate() {
    if (this.isAvailable('rigid')) {
      const mod = this.modules.rigid;
      const ptr = mod.ccall('rigid_create', 'number', [], []);
      return { ptr, mod };
    }
    return null;
  }

  rigidAddSphere(handle, radius, mass) {
    if (handle) return handle.mod._rigid_add_sphere(handle.ptr, radius, mass);
    return -1;
  }

  rigidAddBox(handle, hx, hy, hz, mass) {
    if (handle) return handle.mod._rigid_add_box(handle.ptr, hx, hy, hz, mass);
    return -1;
  }

  rigidSimulate(handle, dt) {
    if (handle) handle.mod._rigid_simulate(handle.ptr, dt);
  }

  rigidDestroy(handle) {
    if (handle) handle.mod._rigid_destroy(handle.ptr);
  }

  // BVH builder
  bvhCreate() {
    if (this.isAvailable('bvh')) {
      const mod = this.modules.bvh;
      const ptr = mod.ccall('bvh_create', 'number', [], []);
      return { ptr, mod };
    }
    return null;
  }

  bvhDestroy(handle) {
    if (handle) handle.mod._bvh_destroy(handle.ptr);
  }

  // Path tracer
  ptCreate() {
    if (this.isAvailable('pt')) {
      const mod = this.modules.pt;
      const ptr = mod.ccall('pt_create', 'number', [], []);
      const width = 512;
      const height = 512;
      const bufferSize = width * height * 4;
      const bufferPtr = mod._malloc(bufferSize);
      return { ptr, mod, bufferPtr, width, height };
    }
    return null;
  }

  ptRender(handle) {
    if (!handle) return null;
    const mod = handle.mod;
    mod._pt_render(handle.ptr, handle.bufferPtr, handle.width, handle.height);

    const buf = new Uint8Array(mod.memory.buffer, handle.bufferPtr, handle.width * handle.height * 4);
    const pixels = new Uint8Array(buf);

    mod._free(handle.bufferPtr);
    mod._pt_destroy(handle.ptr);

    return { pixels, width: handle.width, height: handle.height };
  }
}

module.exports = { NativePhysics };
