/**
 * VENGIANCE Material Node System
 * Node-based material graph for procedural material generation
 */

let _idCounter = 0;
function generateId() { return `mat_node_${_idCounter++}`; }

function clamp(v, min = 0, max = 1) { return Math.min(max, Math.max(min, v)); }

function mix(a, b, t) { return a + (b - a) * t; }

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function vec3Add(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vec3Sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vec3Mul(a, b) { return [a[0] * b[0], a[1] * b[1], a[2] * b[2]]; }
function vec3Scale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vec3Dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vec3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0]
  ];
}
function vec3Length(a) { return Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]); }
function vec3Normalize(a) {
  const len = vec3Length(a);
  return len > 1e-8 ? vec3Scale(a, 1 / len) : [0, 0, 0];
}

function rgbToHsv(r, g, b) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  const d = mx - mn;
  let h = 0, s = mx === 0 ? 0 : d / mx, v = mx;
  if (d !== 0) {
    if (mx === r) h = ((g - b) / d) % 6;
    else if (mx === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h / 360, s, v];
}

function hsvToRgb(h, s, v) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6), f = h * 6 - i;
  const p = v * (1 - s), q = v * (1 - f * s), t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    case 5: return [v, p, q];
  }
}

function hashFloat(x, y) {
  let h = (x * 374761393 + y * 668265263 + 1234567) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  h = h ^ (h >> 16);
  return (h & 0x7fffffff) / 0x7fffffff;
}

function valueNoise2D(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
  const n00 = hashFloat(ix, iy), n10 = hashFloat(ix + 1, iy);
  const n01 = hashFloat(ix, iy + 1), n11 = hashFloat(ix + 1, iy + 1);
  return mix(mix(n00, n10, sx), mix(n01, n11, sx), sy);
}

function fbmNoise(x, y, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1;
  for (let i = 0; i < octaves; i++) {
    val += amp * valueNoise2D(x * freq, y * freq);
    amp *= 0.5;
    freq *= 2;
  }
  return val;
}

function voronoi2D(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let minDist = 999, minDist2 = 999;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const cx = ix + dx + hashFloat(ix + dx, iy + dy);
      const cy = iy + dy + hashFloat(ix + dx + 100, iy + dy + 100);
      const dist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (dist < minDist) { minDist2 = minDist; minDist = dist; }
      else if (dist < minDist2) { minDist2 = dist; }
    }
  }
  return [minDist, minDist2 - minDist];
}

class MaterialNode {
  constructor(type, params = {}) {
    this.id = generateId();
    this.type = type;
    this.inputs = {};
    this.params = params;
    this.outputs = {};
    this._setupPorts();
  }

  _setupPorts() {
    const def = NODE_REGISTRY[this.type];
    if (!def) return;
    if (def.inputs) {
      for (const [name, cfg] of Object.entries(def.inputs)) {
        this.inputs[name] = { node: null, output: null, default: cfg.default };
      }
    }
    if (def.outputs) {
      for (const [name, cfg] of Object.entries(def.outputs)) {
        this.outputs[name] = { type: cfg.type };
      }
    }
  }

  _getInput(name, context) {
    const inp = this.inputs[name];
    if (!inp) return undefined;
    if (inp.node && inp.output) {
      const result = inp.node.evaluate(context);
      return result[inp.output] !== undefined ? result[inp.output] : result;
    }
    return inp.default !== undefined ? inp.default : 0;
  }

  _ensureVec3(v) {
    if (typeof v === 'number') return [v, v, v];
    if (Array.isArray(v)) return v.length >= 3 ? v : [v[0] || 0, v[1] || 0, v[2] || 0];
    return [0, 0, 0];
  }

  evaluate(context) {
    const uv = context.uv || [0, 0];
    const pos = context.position || [0, 0, 0];
    const nor = context.normal || [0, 0, 1];
    const t = context.time || 0;
    const p = this.params;

    switch (this.type) {
      // ─── Input ───
      case 'Constant':
        return { value: p.value !== undefined ? p.value : 0 };
      case 'Uniform':
        return { value: p.value !== undefined ? p.value : 0 };
      case 'TextureSample':
        return this._evalTexture(p, uv);
      case 'UV':
        return { uv: [uv[0], uv[1]] };
      case 'Position':
        return { position: [...pos] };
      case 'Normal':
        return { normal: [...nor] };

      // ─── Math (float) ───
      case 'Add': {
        const a = this._getInput('a', context) || 0;
        const b = this._getInput('b', context) || 0;
        return { value: a + b };
      }
      case 'Multiply': {
        const a = this._getInput('a', context) || 0;
        const b = this._getInput('b', context) || 0;
        return { value: a * b };
      }
      case 'Subtract': {
        const a = this._getInput('a', context) || 0;
        const b = this._getInput('b', context) || 0;
        return { value: a - b };
      }
      case 'Divide': {
        const a = this._getInput('a', context) || 0;
        const b = this._getInput('b', context) || 1;
        return { value: b !== 0 ? a / b : 0 };
      }
      case 'Power': {
        const base = this._getInput('base', context) || 0;
        const exp = this._getInput('exp', context) || 1;
        return { value: Math.pow(Math.abs(base), exp) };
      }
      case 'Clamp': {
        const v = this._getInput('value', context) || 0;
        const lo = this._getInput('min', context);
        const hi = this._getInput('max', context);
        return { value: clamp(v, lo !== undefined ? lo : 0, hi !== undefined ? hi : 1) };
      }
      case 'Mix': {
        const a = this._getInput('a', context) || 0;
        const b = this._getInput('b', context) || 0;
        const t_val = this._getInput('t', context) || 0;
        return { value: mix(a, b, clamp(t_val)) };
      }
      case 'Smoothstep': {
        const edge0 = this._getInput('edge0', context) || 0;
        const edge1 = this._getInput('edge1', context) || 1;
        const x = this._getInput('x', context) || 0;
        return { value: smoothstep(edge0, edge1, x) };
      }

      // ─── Math (vec3) ───
      case 'AddVec3': {
        const a = this._ensureVec3(this._getInput('a', context));
        const b = this._ensureVec3(this._getInput('b', context));
        return { value: vec3Add(a, b) };
      }
      case 'MultiplyVec3': {
        const a = this._ensureVec3(this._getInput('a', context));
        const b = this._ensureVec3(this._getInput('b', context));
        return { value: vec3Mul(a, b) };
      }
      case 'SubtractVec3': {
        const a = this._ensureVec3(this._getInput('a', context));
        const b = this._ensureVec3(this._getInput('b', context));
        return { value: vec3Sub(a, b) };
      }
      case 'ScaleVec3': {
        const a = this._ensureVec3(this._getInput('a', context));
        const s = this._getInput('s', context) || 1;
        return { value: vec3Scale(a, s) };
      }

      // ─── Color ───
      case 'RGB':
        return { color: [p.r || 0, p.g || 0, p.b || 0] };
      case 'HSV': {
        const h = p.h !== undefined ? p.h : 0;
        const s = p.s !== undefined ? p.s : 1;
        const v = p.v !== undefined ? p.v : 1;
        return { color: hsvToRgb(h, s, v) };
      }
      case 'HueSatVal': {
        const inp = this._ensureVec3(this._getInput('color', context) || [1, 1, 1]);
        const hueShift = this._getInput('hue', context) || 0;
        const satMult = this._getInput('saturation', context) || 1;
        const valMult = this._getInput('value', context) || 1;
        const [h, s, v] = rgbToHsv(inp[0], inp[1], inp[2]);
        return { color: hsvToRgb(h + hueShift, clamp(s * satMult, 0, 1), clamp(v * valMult, 0, 1)) };
      }
      case 'ColorRamp': {
        const v = clamp(this._getInput('value', context) || 0);
        const stops = p.stops || [[0, 0, 0, 0], [1, 1, 1, 1]];
        return { color: this._sampleRamp(v, stops) };
      }
      case 'Gradient': {
        const uv2 = this._getInput('uv', context) || uv;
        const dir = p.direction || 'horizontal';
        const t_val = dir === 'vertical' ? uv2[1] : uv2[0];
        return { color: [t_val, t_val, t_val] };
      }

      // ─── Utility ───
      case 'Dot': {
        const a = this._ensureVec3(this._getInput('a', context));
        const b = this._ensureVec3(this._getInput('b', context));
        return { value: vec3Dot(a, b) };
      }
      case 'Cross': {
        const a = this._ensureVec3(this._getInput('a', context));
        const b = this._ensureVec3(this._getInput('b', context));
        return { value: vec3Cross(a, b) };
      }
      case 'Normalize': {
        const a = this._ensureVec3(this._getInput('a', context));
        return { value: vec3Normalize(a) };
      }
      case 'Length': {
        const a = this._ensureVec3(this._getInput('a', context));
        return { value: vec3Length(a) };
      }
      case 'Remap': {
        const v = this._getInput('value', context) || 0;
        const inMin = this._getInput('inMin', context) || 0;
        const inMax = this._getInput('inMax', context) || 1;
        const outMin = this._getInput('outMin', context) || 0;
        const outMax = this._getInput('outMax', context) || 1;
        const t = inMax !== inMin ? (v - inMin) / (inMax - inMin) : 0;
        return { value: mix(outMin, outMax, t) };
      }

      // ─── Procedural ───
      case 'Noise': {
        const uv2 = this._getInput('uv', context) || uv;
        const scale = this._getInput('scale', context) || 5;
        const detail = this._getInput('detail', context) || 4;
        const value = fbmNoise(uv2[0] * scale, uv2[1] * scale, Math.max(1, Math.floor(detail)));
        return { value, color: [value, value, value] };
      }
      case 'Voronoi': {
        const uv2 = this._getInput('uv', context) || uv;
        const scale = this._getInput('scale', context) || 5;
        const [dist, edge] = voronoi2D(uv2[0] * scale, uv2[1] * scale);
        return { distance: dist, edge, color: [dist, edge, 0] };
      }
      case 'Checkerboard': {
        const uv2 = this._getInput('uv', context) || uv;
        const scale = this._getInput('scale', context) || 10;
        const cx = Math.floor(uv2[0] * scale);
        const cy = Math.floor(uv2[1] * scale);
        const isWhite = (cx + cy) % 2 === 0;
        return { value: isWhite ? 1 : 0, color: isWhite ? [1, 1, 1] : [0, 0, 0] };
      }
      case 'Brick': {
        const uv2 = this._getInput('uv', context) || uv;
        const scale = this._getInput('scale', context) || 8;
        const mortarWidth = this._getInput('mortarWidth', context) || 0.05;
        const bx = uv2[0] * scale, by = uv2[1] * scale;
        const row = Math.floor(by);
        const offsetX = (row % 2) * 0.5;
        const bx2 = bx + offsetX;
        const fx = bx2 % 1, fy = by % 1;
        const isMortar = fx < mortarWidth || fx > (1 - mortarWidth) || fy < mortarWidth || fy > (1 - mortarWidth);
        return { value: isMortar ? 0 : 1, color: isMortar ? [0.3, 0.3, 0.3] : [0.8, 0.4, 0.2] };
      }
      case 'Wave': {
        const uv2 = this._getInput('uv', context) || uv;
        const scale = this._getInput('scale', context) || 10;
        const freq = this._getInput('frequency', context) || 2;
        const dir = p.direction || 'horizontal';
        const axis = dir === 'vertical' ? uv2[1] : uv2[0];
        const v = Math.sin(axis * scale * freq * Math.PI * 2) * 0.5 + 0.5;
        return { value: v, color: [v, v, v] };
      }

      // ─── Output ───
      case 'MaterialOutput': {
        return {
          albedo: this._ensureVec3(this._getInput('albedo', context) || [0.8, 0.8, 0.8]),
          roughness: clamp(this._getInput('roughness', context) || 0.5),
          metallic: clamp(this._getInput('metallic', context) || 0),
          emission: this._ensureVec3(this._getInput('emission', context) || [0, 0, 0]),
          subsurface: clamp(this._getInput('subsurface', context) || 0),
          normal: vec3Normalize(this._ensureVec3(this._getInput('normal', context) || [0, 0, 1])),
          opacity: clamp(this._getInput('opacity', context) || 1),
          ambientOcclusion: clamp(this._getInput('ambientOcclusion', context) || 1),
        };
      }

      default:
        return { value: 0 };
    }
  }

  _evalTexture(p, uv) {
    const size = p.size || 256;
    const tx = Math.floor(uv[0] * size) % size;
    const ty = Math.floor(uv[1] * size) % size;
    if (p.data) {
      const idx = (ty * size + tx) * 4;
      return {
        color: [p.data[idx] / 255, p.data[idx + 1] / 255, p.data[idx + 2] / 255],
        alpha: p.data[idx + 3] / 255
      };
    }
    return { color: [uv[0], uv[1], 0], alpha: 1 };
  }

  _sampleRamp(v, stops) {
    if (stops.length === 0) return [v, v, v];
    if (v <= stops[0][0]) return [stops[0][1], stops[0][2], stops[0][3]];
    if (v >= stops[stops.length - 1][0]) {
      const last = stops[stops.length - 1];
      return [last[1], last[2], last[3]];
    }
    for (let i = 0; i < stops.length - 1; i++) {
      if (v >= stops[i][0] && v <= stops[i + 1][0]) {
        const t = (v - stops[i][0]) / (stops[i + 1][0] - stops[i][0]);
        return [
          mix(stops[i][1], stops[i + 1][1], t),
          mix(stops[i][2], stops[i + 1][2], t),
          mix(stops[i][3], stops[i + 1][3], t),
        ];
      }
    }
    return [v, v, v];
  }

  connect(inputName, sourceNode, outputName) {
    if (this.inputs[inputName]) {
      this.inputs[inputName].node = sourceNode;
      this.inputs[inputName].output = outputName;
    }
  }

  disconnect(inputName) {
    if (this.inputs[inputName]) {
      this.inputs[inputName].node = null;
      this.inputs[inputName].output = null;
    }
  }
}

// ═══════════════════════════════════════════════════════════════════
// NODE REGISTRY — all node type definitions
// ═══════════════════════════════════════════════════════════════════

const NODE_REGISTRY = {
  // ─── Input ───
  Constant: {
    category: 'input',
    inputs: {},
    outputs: { value: { type: 'float' } },
  },
  Uniform: {
    category: 'input',
    inputs: {},
    outputs: { value: { type: 'float' } },
  },
  TextureSample: {
    category: 'input',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
    },
    outputs: {
      color: { type: 'vec3' },
      alpha: { type: 'float' },
    },
  },
  UV: {
    category: 'input',
    inputs: {},
    outputs: { uv: { type: 'vec2' } },
  },
  Position: {
    category: 'input',
    inputs: {},
    outputs: { position: { type: 'vec3' } },
  },
  Normal: {
    category: 'input',
    inputs: {},
    outputs: { normal: { type: 'vec3' } },
  },

  // ─── Math (scalar) ───
  Add: {
    category: 'math',
    inputs: {
      a: { type: 'float', default: 0 },
      b: { type: 'float', default: 0 },
    },
    outputs: { value: { type: 'float' } },
  },
  Multiply: {
    category: 'math',
    inputs: {
      a: { type: 'float', default: 0 },
      b: { type: 'float', default: 0 },
    },
    outputs: { value: { type: 'float' } },
  },
  Subtract: {
    category: 'math',
    inputs: {
      a: { type: 'float', default: 0 },
      b: { type: 'float', default: 0 },
    },
    outputs: { value: { type: 'float' } },
  },
  Divide: {
    category: 'math',
    inputs: {
      a: { type: 'float', default: 0 },
      b: { type: 'float', default: 1 },
    },
    outputs: { value: { type: 'float' } },
  },
  Power: {
    category: 'math',
    inputs: {
      base: { type: 'float', default: 0 },
      exp: { type: 'float', default: 1 },
    },
    outputs: { value: { type: 'float' } },
  },
  Clamp: {
    category: 'math',
    inputs: {
      value: { type: 'float', default: 0 },
      min: { type: 'float', default: 0 },
      max: { type: 'float', default: 1 },
    },
    outputs: { value: { type: 'float' } },
  },
  Mix: {
    category: 'math',
    inputs: {
      a: { type: 'float', default: 0 },
      b: { type: 'float', default: 0 },
      t: { type: 'float', default: 0 },
    },
    outputs: { value: { type: 'float' } },
  },
  Smoothstep: {
    category: 'math',
    inputs: {
      edge0: { type: 'float', default: 0 },
      edge1: { type: 'float', default: 1 },
      x: { type: 'float', default: 0 },
    },
    outputs: { value: { type: 'float' } },
  },

  // ─── Math (vec3) ───
  AddVec3: {
    category: 'math',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
      b: { type: 'vec3', default: [0, 0, 0] },
    },
    outputs: { value: { type: 'vec3' } },
  },
  MultiplyVec3: {
    category: 'math',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
      b: { type: 'vec3', default: [0, 0, 0] },
    },
    outputs: { value: { type: 'vec3' } },
  },
  SubtractVec3: {
    category: 'math',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
      b: { type: 'vec3', default: [0, 0, 0] },
    },
    outputs: { value: { type: 'vec3' } },
  },
  ScaleVec3: {
    category: 'math',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
      s: { type: 'float', default: 1 },
    },
    outputs: { value: { type: 'vec3' } },
  },

  // ─── Color ───
  RGB: {
    category: 'color',
    inputs: {},
    outputs: { color: { type: 'vec3' } },
  },
  HSV: {
    category: 'color',
    inputs: {},
    outputs: { color: { type: 'vec3' } },
  },
  HueSatVal: {
    category: 'color',
    inputs: {
      color: { type: 'vec3', default: [1, 1, 1] },
      hue: { type: 'float', default: 0 },
      saturation: { type: 'float', default: 1 },
      value: { type: 'float', default: 1 },
    },
    outputs: { color: { type: 'vec3' } },
  },
  ColorRamp: {
    category: 'color',
    inputs: {
      value: { type: 'float', default: 0 },
    },
    outputs: { color: { type: 'vec3' } },
  },
  Gradient: {
    category: 'color',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
    },
    outputs: { color: { type: 'vec3' } },
  },

  // ─── Utility ───
  Dot: {
    category: 'utility',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
      b: { type: 'vec3', default: [0, 0, 0] },
    },
    outputs: { value: { type: 'float' } },
  },
  Cross: {
    category: 'utility',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
      b: { type: 'vec3', default: [0, 0, 0] },
    },
    outputs: { value: { type: 'vec3' } },
  },
  Normalize: {
    category: 'utility',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 1] },
    },
    outputs: { value: { type: 'vec3' } },
  },
  Length: {
    category: 'utility',
    inputs: {
      a: { type: 'vec3', default: [0, 0, 0] },
    },
    outputs: { value: { type: 'float' } },
  },
  Remap: {
    category: 'utility',
    inputs: {
      value: { type: 'float', default: 0 },
      inMin: { type: 'float', default: 0 },
      inMax: { type: 'float', default: 1 },
      outMin: { type: 'float', default: 0 },
      outMax: { type: 'float', default: 1 },
    },
    outputs: { value: { type: 'float' } },
  },

  // ─── Procedural ───
  Noise: {
    category: 'procedural',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
      scale: { type: 'float', default: 5 },
      detail: { type: 'float', default: 4 },
    },
    outputs: {
      value: { type: 'float' },
      color: { type: 'vec3' },
    },
  },
  Voronoi: {
    category: 'procedural',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
      scale: { type: 'float', default: 5 },
    },
    outputs: {
      distance: { type: 'float' },
      edge: { type: 'float' },
      color: { type: 'vec3' },
    },
  },
  Checkerboard: {
    category: 'procedural',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
      scale: { type: 'float', default: 10 },
    },
    outputs: {
      value: { type: 'float' },
      color: { type: 'vec3' },
    },
  },
  Brick: {
    category: 'procedural',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
      scale: { type: 'float', default: 8 },
      mortarWidth: { type: 'float', default: 0.05 },
    },
    outputs: {
      value: { type: 'float' },
      color: { type: 'vec3' },
    },
  },
  Wave: {
    category: 'procedural',
    inputs: {
      uv: { type: 'vec2', default: [0, 0] },
      scale: { type: 'float', default: 10 },
      frequency: { type: 'float', default: 2 },
    },
    outputs: {
      value: { type: 'float' },
      color: { type: 'vec3' },
    },
  },

  // ─── Output ───
  MaterialOutput: {
    category: 'output',
    inputs: {
      albedo: { type: 'vec3', default: [0.8, 0.8, 0.8] },
      roughness: { type: 'float', default: 0.5 },
      metallic: { type: 'float', default: 0 },
      emission: { type: 'vec3', default: [0, 0, 0] },
      subsurface: { type: 'float', default: 0 },
      normal: { type: 'vec3', default: [0, 0, 1] },
      opacity: { type: 'float', default: 1 },
      ambientOcclusion: { type: 'float', default: 1 },
    },
    outputs: {},
  },
};

// ═══════════════════════════════════════════════════════════════════
// FACTORY
// ═══════════════════════════════════════════════════════════════════

function createNode(type, params = {}) {
  if (!NODE_REGISTRY[type]) throw new Error(`Unknown node type: ${type}`);
  return new MaterialNode(type, params);
}

// ═══════════════════════════════════════════════════════════════════
// TOPOLOGICAL EVALUATION
// ═══════════════════════════════════════════════════════════════════

function _collectNodes(outputNode) {
  const visited = new Set();
  const result = [];
  const stack = [outputNode];
  while (stack.length > 0) {
    const n = stack.pop();
    if (visited.has(n.id)) continue;
    visited.add(n.id);
    for (const inp of Object.values(n.inputs)) {
      if (inp.node) stack.push(inp.node);
    }
    result.push(n);
  }
  return result;
}

function _topoSort(nodes) {
  const inDeg = new Map();
  const adj = new Map();
  for (const n of nodes) {
    inDeg.set(n.id, 0);
    adj.set(n.id, []);
  }
  for (const n of nodes) {
    for (const inp of Object.values(n.inputs)) {
      if (inp.node && inDeg.has(n.id)) {
        inDeg.set(n.id, (inDeg.get(n.id) || 0) + 1);
        if (adj.has(inp.node.id)) {
          adj.get(inp.node.id).push(n.id);
        }
      }
    }
  }
  const queue = [];
  for (const [id, deg] of inDeg) {
    if (deg === 0) queue.push(id);
  }
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const sorted = [];
  while (queue.length > 0) {
    const id = queue.shift();
    sorted.push(nodeMap.get(id));
    for (const dep of adj.get(id) || []) {
      inDeg.set(dep, inDeg.get(dep) - 1);
      if (inDeg.get(dep) === 0) queue.push(dep);
    }
  }
  return sorted;
}

function evaluateGraph(outputNode, context) {
  const allNodes = _collectNodes(outputNode);
  const sorted = _topoSort(allNodes);
  const results = new Map();
  for (const node of sorted) {
    results.set(node.id, node.evaluate(context));
  }
  return results.get(outputNode.id);
}

// ═══════════════════════════════════════════════════════════════════
// BYTECODE COMPILATION
// ═══════════════════════════════════════════════════════════════════

const OP = {
  PUSH_FLOAT: 0,
  PUSH_VEC2: 1,
  PUSH_VEC3: 2,
  OP_ADD_F: 3,
  OP_MUL_F: 4,
  OP_SUB_F: 5,
  OP_DIV_F: 6,
  OP_POW: 7,
  OP_CLAMP: 8,
  OP_MIX: 9,
  OP_SMOOTHSTEP: 10,
  OP_ADD_V3: 11,
  OP_MUL_V3: 12,
  OP_SUB_V3: 13,
  OP_SCALE_V3: 14,
  OP_DOT: 15,
  OP_CROSS: 16,
  OP_NORMALIZE: 17,
  OP_LENGTH: 18,
  OP_REMAP: 19,
  OP_NOISE: 20,
  OP_VORONOI: 21,
  OP_CHECKER: 22,
  OP_BRICK: 23,
  OP_WAVE: 24,
  OP_HSV2RGB: 25,
  OP_RGB2HSV: 26,
  OP_COLOR_RAMP: 27,
  OP_GRADIENT: 28,
  OP_OUTPUT: 29,
  OP_LOAD_UV: 30,
  OP_LOAD_POS: 31,
  OP_LOAD_NOR: 32,
  OP_LOAD_TIME: 33,
  OP_RET: 34,
  OP_DUP: 35,
  OP_POP: 36,
};

function compileToBytecode(outputNode) {
  const allNodes = _collectNodes(outputNode);
  const sorted = _topoSort(allNodes);
  const bytecode = [];
  const stackMap = new Map();

  let stackIdx = 0;

  function emitLoad(nodeId, outputName) {
    bytecode.push(OP.LOAD_UV);
  }

  for (const node of sorted) {
    const reg = stackIdx;
    stackMap.set(node.id, { idx: reg, output: stackIdx });
    stackIdx++;

    switch (node.type) {
      case 'Constant':
      case 'Uniform': {
        const v = node.params.value !== undefined ? node.params.value : 0;
        bytecode.push(OP.PUSH_FLOAT, v);
        break;
      }
      case 'UV':
        bytecode.push(OP.LOAD_UV);
        break;
      case 'Position':
        bytecode.push(OP.LOAD_POS);
        break;
      case 'Normal':
        bytecode.push(OP.LOAD_NOR);
        break;
      case 'Add':
        bytecode.push(OP.OP_ADD_F);
        break;
      case 'Multiply':
        bytecode.push(OP.OP_MUL_F);
        break;
      case 'Subtract':
        bytecode.push(OP.OP_SUB_F);
        break;
      case 'Divide':
        bytecode.push(OP.OP_DIV_F);
        break;
      case 'Power':
        bytecode.push(OP.OP_POW);
        break;
      case 'Clamp':
        bytecode.push(OP.OP_CLAMP);
        break;
      case 'Mix':
        bytecode.push(OP.OP_MIX);
        break;
      case 'Smoothstep':
        bytecode.push(OP.OP_SMOOTHSTEP);
        break;
      case 'AddVec3':
        bytecode.push(OP.OP_ADD_V3);
        break;
      case 'MultiplyVec3':
        bytecode.push(OP.OP_MUL_V3);
        break;
      case 'SubtractVec3':
        bytecode.push(OP.OP_SUB_V3);
        break;
      case 'ScaleVec3':
        bytecode.push(OP.OP_SCALE_V3);
        break;
      case 'Dot':
        bytecode.push(OP.OP_DOT);
        break;
      case 'Cross':
        bytecode.push(OP.OP_CROSS);
        break;
      case 'Normalize':
        bytecode.push(OP.OP_NORMALIZE);
        break;
      case 'Length':
        bytecode.push(OP.OP_LENGTH);
        break;
      case 'Remap':
        bytecode.push(OP.OP_REMAP);
        break;
      case 'Noise':
        bytecode.push(OP.OP_NOISE);
        break;
      case 'Voronoi':
        bytecode.push(OP.OP_VORONOI);
        break;
      case 'Checkerboard':
        bytecode.push(OP.OP_CHECKER);
        break;
      case 'Brick':
        bytecode.push(OP.OP_BRICK);
        break;
      case 'Wave':
        bytecode.push(OP.OP_WAVE);
        break;
      case 'HSV':
        bytecode.push(OP.OP_HSV2RGB);
        break;
      case 'HueSatVal':
        bytecode.push(OP.OP_HSV2RGB);
        break;
      case 'RGB':
        bytecode.push(OP.PUSH_VEC3, node.params.r || 0, node.params.g || 0, node.params.b || 0);
        break;
      case 'ColorRamp':
        bytecode.push(OP.OP_COLOR_RAMP);
        break;
      case 'Gradient':
        bytecode.push(OP.OP_GRADIENT);
        break;
      case 'MaterialOutput':
        bytecode.push(OP.OP_OUTPUT);
        break;
      default:
        bytecode.push(OP.PUSH_FLOAT, 0);
        break;
    }
  }

  bytecode.push(OP.OP_RET);
  return bytecode;
}

// ═══════════════════════════════════════════════════════════════════
// EXPORTS
// ═══════════════════════════════════════════════════════════════════

export { MaterialNode, createNode, evaluateGraph, compileToBytecode, NODE_REGISTRY, OP };
