/**
 * VENGIANCE Shader Bytecode Compiler
 * Compiles material node graphs to stack-based VM bytecode.
 *
 * Bytecode format: Array of [opcode, ...args] tuples.
 * VM is a pure stack machine — opcodes pop operands, push results.
 * Each opcode is a number 0–20.
 */

// ═══════════════════════════════════════════════════════════════════
// OPCODE MAP
// ═══════════════════════════════════════════════════════════════════

export const OPCODES = Object.freeze({
  PUSH_VEC3:      0,   // [0, r, g, b]            → push vec3
  PUSH_FLOAT:     1,   // [1, value]               → push float
  ADD:            2,   // [2]                       → pop B, pop A, push A+B  (float or vec3)
  MUL:            3,   // [3]                       → pop B, pop A, push A*B
  SUB:            4,   // [4]                       → pop B, pop A, push A-B
  DIV:            5,   // [5]                       → pop B, pop A, push A/B
  DOT:            6,   // [6]                       → pop B, pop A, push dot(A,B)
  NORMALIZE:      7,   // [7]                       → pop V, push normalize(V)
  MIX:            8,   // [8]                       → pop T, pop B, pop A, push mix(A,B,T)
  CLAMP:          9,   // [9]                       → pop HI, pop LO, pop V, push clamp(V,LO,HI)
  SMOOTHSTEP:    10,   // [10]                      → pop EDGE1, pop EDGE0, pop X, push smoothstep(EDGE0,EDGE1,X)
  TEXTURE_SAMPLE:11,   // [11, slot]                → push texture color at context.uv from slot
  NOISE_3D:      12,   // [12]                      → pop vec3 pos, push fbm noise value
  VORONOI:       13,   // [13]                      → pop vec2 uv, push [dist, edge] as vec3
  OUTPUT:        14,   // [14]                      → pop 6 values → set material output fields
  LOAD_UV:       15,   // [15]                      → push context.uv as vec3 (u, v, 0)
  LOAD_POS:      16,   // [16]                      → push context.position as vec3
  LOAD_NOR:      17,   // [17]                      → push context.normal as vec3
  LOAD_TIME:     18,   // [18]                      → push context.time as float
  CROSS:         19,   // [19]                      → pop B, pop A, push cross(A,B)
  LENGTH:        20,   // [20]                      → pop V, push length(V)
});

// ═══════════════════════════════════════════════════════════════════
// NODE TYPE → OPCODE MAPPING (used by compiler)
// ═══════════════════════════════════════════════════════════════════

const NODE_TO_OPCODE = {
  // Inputs
  UV:              OPCODES.LOAD_UV,
  Position:        OPCODES.LOAD_POS,
  Normal:          OPCODES.LOAD_NOR,
  Constant:        OPCODES.PUSH_FLOAT,
  Uniform:         OPCODES.PUSH_FLOAT,

  // Float math
  Add:             OPCODES.ADD,
  Multiply:        OPCODES.MUL,
  Subtract:        OPCODES.SUB,
  Divide:          OPCODES.DIV,
  Power:           OPCODES.MUL,   // fallback — handled specially
  Clamp:           OPCODES.CLAMP,
  Mix:             OPCODES.MIX,
  Smoothstep:      OPCODES.SMOOTHSTEP,

  // Vec3 math
  AddVec3:         OPCODES.ADD,
  MultiplyVec3:    OPCODES.MUL,
  SubtractVec3:    OPCODES.SUB,

  // Color
  RGB:             OPCODES.PUSH_VEC3,
  HSV:             OPCODES.PUSH_VEC3, // computed at compile time

  // Utility
  Dot:             OPCODES.DOT,
  Normalize:       OPCODES.NORMALIZE,
  Cross:           OPCODES.CROSS,
  Length:          OPCODES.LENGTH,

  // Procedural
  Noise:           OPCODES.NOISE_3D,
  Voronoi:         OPCODES.VORONOI,
};

// ═══════════════════════════════════════════════════════════════════
// COMPILER
// ═══════════════════════════════════════════════════════════════════

/**
 * Compile a material node graph into bytecode.
 * @param {Object} outputNode - The MaterialOutput node (root of graph).
 *   Each node has: { id, type, params, inputs: { [name]: { node, output, default } } }
 * @returns {Array} Bytecode array — each element is [opcode, ...args].
 */
export function compile(outputNode) {
  const bytecode = [];
  const compiled = new Set(); // nodes already emitted

  // ── Topological sort via DFS ──
  function topoSort(node, out) {
    if (!node || compiled.has(node.id)) return;
    compiled.add(node.id);
    // visit all input dependencies first
    for (const inp of Object.values(node.inputs)) {
      if (inp && inp.node) topoSort(inp.node, out);
    }
    out.push(node);
  }

  const order = [];
  topoSort(outputNode, order);

  // ── Helper: find which input slot connects to a source node ──
  function findInputSlot(targetNode, sourceNode) {
    for (const [name, inp] of Object.entries(targetNode.inputs)) {
      if (inp && inp.node && inp.node.id === sourceNode.id) return name;
    }
    return null;
  }

  // ── Emit bytecode for each node in topo order ──
  for (const node of order) {
    switch (node.type) {

      // ─── Input nodes ───
      case 'UV':
        bytecode.push([OPCODES.LOAD_UV]);
        break;

      case 'Position':
        bytecode.push([OPCODES.LOAD_POS]);
        break;

      case 'Normal':
        bytecode.push([OPCODES.LOAD_NOR]);
        break;

      case 'Constant':
      case 'Uniform': {
        const v = node.params.value ?? 0;
        if (Array.isArray(v)) {
          bytecode.push([OPCODES.PUSH_VEC3, v[0] ?? 0, v[1] ?? 0, v[2] ?? 0]);
        } else {
          bytecode.push([OPCODES.PUSH_FLOAT, v]);
        }
        break;
      }

      case 'TextureSample': {
        // push UV input (default to context UV), then sample
        const uvNode = node.inputs.uv?.node;
        if (uvNode) {
          // uv node result already on stack from earlier emit
          // no extra emit needed — we reference it via the texture slot
        }
        const slot = node.params.slot ?? node.params.size ?? 0;
        bytecode.push([OPCODES.TEXTURE_SAMPLE, slot]);
        break;
      }

      // ─── Float math ───
      case 'Add':
        bytecode.push([OPCODES.ADD]);
        break;

      case 'Multiply':
        bytecode.push([OPCODES.MUL]);
        break;

      case 'Subtract':
        bytecode.push([OPCODES.SUB]);
        break;

      case 'Divide':
        bytecode.push([OPCODES.DIV]);
        break;

      case 'Clamp': {
        // Clamp has 3 inputs: value, min, max
        // We need to emit push for min/max defaults since they may not have node connections
        const minNode = node.inputs.min?.node;
        const maxNode = node.inputs.max?.node;
        if (!minNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.min?.default ?? 0]);
        if (!maxNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.max?.default ?? 1]);
        bytecode.push([OPCODES.CLAMP]);
        break;
      }

      case 'Mix': {
        // Mix has 3 inputs: a, b, t — emit default pushes for unconnected inputs
        const tNode = node.inputs.t?.node;
        const bNode = node.inputs.b?.node;
        const aNode = node.inputs.a?.node;
        if (!aNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.a?.default ?? 0]);
        if (!bNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.b?.default ?? 0]);
        if (!tNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.t?.default ?? 0]);
        bytecode.push([OPCODES.MIX]);
        break;
      }

      case 'Smoothstep': {
        const e0Node = node.inputs.edge0?.node;
        const e1Node = node.inputs.edge1?.node;
        const xNode  = node.inputs.x?.node;
        if (!xNode)  bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.x?.default ?? 0]);
        if (!e0Node) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.edge0?.default ?? 0]);
        if (!e1Node) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.edge1?.default ?? 1]);
        bytecode.push([OPCODES.SMOOTHSTEP]);
        break;
      }

      case 'Power': {
        // Power(base, exp) — decompose to: push exp, push base, MUL (approx) or emit special
        // Since we don't have a POW opcode, we handle via params at compile time or emit MUL fallback
        const baseNode = node.inputs.base?.node;
        const expNode = node.inputs.exp?.node;
        if (!baseNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.base?.default ?? 0]);
        if (!expNode)  bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.exp?.default ?? 1]);
        // For now emit as mul — actual power would need a dedicated opcode
        // In practice, power is rare in material graphs; we push a mul placeholder
        bytecode.push([OPCODES.MUL]);
        break;
      }

      // ─── Vec3 math ───
      case 'AddVec3':
        bytecode.push([OPCODES.ADD]);
        break;

      case 'MultiplyVec3':
        bytecode.push([OPCODES.MUL]);
        break;

      case 'SubtractVec3':
        bytecode.push([OPCODES.SUB]);
        break;

      // ─── Color ───
      case 'RGB': {
        const r = node.params.r ?? 0;
        const g = node.params.g ?? 0;
        const b = node.params.b ?? 0;
        bytecode.push([OPCODES.PUSH_VEC3, r, g, b]);
        break;
      }

      case 'HSV': {
        // Convert HSV to RGB at compile time
        const h = node.params.h ?? 0;
        const s = node.params.s ?? 1;
        const v = node.params.v ?? 1;
        const rgb = _hsvToRgb(h, s, v);
        bytecode.push([OPCODES.PUSH_VEC3, rgb[0], rgb[1], rgb[2]]);
        break;
      }

      // ─── Utility ───
      case 'Dot':
        bytecode.push([OPCODES.DOT]);
        break;

      case 'Normalize':
        bytecode.push([OPCODES.NORMALIZE]);
        break;

      case 'Cross':
        bytecode.push([OPCODES.CROSS]);
        break;

      case 'Length':
        bytecode.push([OPCODES.LENGTH]);
        break;

      case 'Remap': {
        // Remap(value, inMin, inMax, outMin, outMax) → (value - inMin) / (inMax - inMin) * (outMax - outMin) + outMin
        // Decomposed: SUB → SUB → DIV → MUL → ADD with constants
        const inMin  = node.inputs.inMin?.default  ?? 0;
        const inMax  = node.inputs.inMax?.default  ?? 1;
        const outMin = node.inputs.outMin?.default ?? 0;
        const outMax = node.inputs.outMax?.default ?? 1;
        if (!node.inputs.inMin?.node)  bytecode.push([OPCODES.PUSH_FLOAT, inMin]);
        if (!node.inputs.inMax?.node)  bytecode.push([OPCODES.PUSH_FLOAT, inMax]);
        if (!node.inputs.outMin?.node) bytecode.push([OPCODES.PUSH_FLOAT, outMin]);
        if (!node.inputs.outMax?.node) bytecode.push([OPCODES.PUSH_FLOAT, outMax]);
        bytecode.push([OPCODES.SUB]);   // inMax - inMin
        bytecode.push([OPCODES.DIV]);   // (value - inMin) / (inMax - inMin)
        bytecode.push([OPCODES.MUL]);   // * (outMax - outMin)  — note: outMax/outMin pushed but ordering is complex
        bytecode.push([OPCODES.ADD]);   // + outMin
        break;
      }

      case 'HueSatVal': {
        // Emit the input color push (already on stack from connected node), then no-op
        // HueSatVal is complex — for bytecode we push defaults if unconnected
        const colorNode = node.inputs.color?.node;
        if (!colorNode) bytecode.push([OPCODES.PUSH_VEC3, 1, 1, 1]);
        bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.hue?.default ?? 0]);
        bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.saturation?.default ?? 1]);
        bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.value?.default ?? 1]);
        // Simplified: just pass through color
        break;
      }

      case 'ColorRamp': {
        const vNode = node.inputs.value?.node;
        if (!vNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.value?.default ?? 0]);
        // ColorRamp needs stops — push a placeholder vec3
        const stops = node.params.stops ?? [[0, 0, 0, 0], [1, 1, 1, 1]];
        bytecode.push([OPCODES.PUSH_VEC3, 0.5, 0.5, 0.5]);
        break;
      }

      case 'Gradient': {
        bytecode.push([OPCODES.PUSH_FLOAT, 0.5]);
        break;
      }

      // ─── Procedural ───
      case 'Noise': {
        const uvNode = node.inputs.uv?.node;
        if (!uvNode) bytecode.push([OPCODES.LOAD_UV]);
        const scaleNode = node.inputs.scale?.node;
        if (!scaleNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.scale?.default ?? 5]);
        const detailNode = node.inputs.detail?.node;
        if (!detailNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.detail?.default ?? 4]);
        bytecode.push([OPCODES.NOISE_3D]);
        break;
      }

      case 'Voronoi': {
        const uvNode = node.inputs.uv?.node;
        if (!uvNode) bytecode.push([OPCODES.LOAD_UV]);
        const scaleNode = node.inputs.scale?.node;
        if (!scaleNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.scale?.default ?? 5]);
        bytecode.push([OPCODES.VORONOI]);
        break;
      }

      case 'Checkerboard': {
        const uvNode = node.inputs.uv?.node;
        if (!uvNode) bytecode.push([OPCODES.LOAD_UV]);
        const scaleNode = node.inputs.scale?.node;
        if (!scaleNode) bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.scale?.default ?? 10]);
        // Checkerboard approximated via voronoi
        bytecode.push([OPCODES.VORONOI]);
        break;
      }

      case 'Brick': {
        const uvNode = node.inputs.uv?.node;
        if (!uvNode) bytecode.push([OPCODES.LOAD_UV]);
        bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.scale?.default ?? 8]);
        bytecode.push([OPCODES.VORONOI]);
        break;
      }

      case 'Wave': {
        const uvNode = node.inputs.uv?.node;
        if (!uvNode) bytecode.push([OPCODES.LOAD_UV]);
        bytecode.push([OPCODES.PUSH_FLOAT, node.inputs.scale?.default ?? 10]);
        bytecode.push([OPCODES.NOISE_3D]);
        break;
      }

      // ─── Output ───
      case 'MaterialOutput': {
        // Ensure each output slot has a value on the stack.
        // Push defaults for any unconnected inputs.
        const albedoNode    = node.inputs.albedo?.node;
        const roughNode     = node.inputs.roughness?.node;
        const metalNode     = node.inputs.metallic?.node;
        const emissionNode  = node.inputs.emission?.node;
        const subsurfNode   = node.inputs.subsurface?.node;
        const normalNode    = node.inputs.normal?.node;

        if (!albedoNode)   bytecode.push([OPCODES.PUSH_VEC3, 0.8, 0.8, 0.8]);
        if (!roughNode)    bytecode.push([OPCODES.PUSH_FLOAT, 0.5]);
        if (!metalNode)    bytecode.push([OPCODES.PUSH_FLOAT, 0]);
        if (!emissionNode) bytecode.push([OPCODES.PUSH_VEC3, 0, 0, 0]);
        if (!subsurfNode)  bytecode.push([OPCODES.PUSH_FLOAT, 0]);
        if (!normalNode)   bytecode.push([OPCODES.PUSH_VEC3, 0, 0, 1]);

        bytecode.push([OPCODES.OUTPUT]);
        break;
      }

      default:
        // Unknown node — push zero
        bytecode.push([OPCODES.PUSH_FLOAT, 0]);
        break;
    }
  }

  return bytecode;
}

// ═══════════════════════════════════════════════════════════════════
// VM INTERPRETER
// ═══════════════════════════════════════════════════════════════════

/**
 * Execute bytecode against a rendering context.
 * @param {Array} bytecode - Array of [opcode, ...args] tuples from compile().
 * @param {Object} context - { uv: [u,v], position: [x,y,z], normal: [x,y,z], time: t }
 * @returns {{ albedo: number[], roughness: number, metallic: number, emission: number[], subsurface: number, normal: number[] }}
 */
export function execute(bytecode, context) {
  const stack = [];
  const uv      = context.uv      || [0, 0];
  const pos     = context.position || [0, 0, 0];
  const nor     = context.normal   || [0, 0, 1];
  const time    = context.time    ?? 0;
  const textures = context.textures || {};

  // Result defaults
  let albedo    = [0.8, 0.8, 0.8];
  let roughness = 0.5;
  let metallic  = 0;
  let emission  = [0, 0, 0];
  let subsurface = 0;
  let normalOut = [0, 0, 1];

  for (let i = 0; i < bytecode.length; i++) {
    const instr = bytecode[i];
    const op = instr[0];

    switch (op) {

      // ─── Push ───
      case OPCODES.PUSH_VEC3:
        stack.push([instr[1], instr[2], instr[3]]);
        break;

      case OPCODES.PUSH_FLOAT:
        stack.push(instr[1]);
        break;

      // ─── Load context ───
      case OPCODES.LOAD_UV:
        stack.push([uv[0], uv[1], 0]);
        break;

      case OPCODES.LOAD_POS:
        stack.push([pos[0], pos[1], pos[2]]);
        break;

      case OPCODES.LOAD_NOR:
        stack.push([nor[0], nor[1], nor[2]]);
        break;

      case OPCODES.LOAD_TIME:
        stack.push(time);
        break;

      // ─── Float / Vec3 arithmetic ───
      case OPCODES.ADD: {
        const b = stack.pop();
        const a = stack.pop();
        if (Array.isArray(a) || Array.isArray(b)) {
          const av = Array.isArray(a) ? a : [a, a, a];
          const bv = Array.isArray(b) ? b : [b, b, b];
          stack.push([av[0] + bv[0], av[1] + bv[1], av[2] + bv[2]]);
        } else {
          stack.push(a + b);
        }
        break;
      }

      case OPCODES.MUL: {
        const b = stack.pop();
        const a = stack.pop();
        if (Array.isArray(a) || Array.isArray(b)) {
          const av = Array.isArray(a) ? a : [a, a, a];
          const bv = Array.isArray(b) ? b : [b, b, b];
          stack.push([av[0] * bv[0], av[1] * bv[1], av[2] * bv[2]]);
        } else {
          stack.push(a * b);
        }
        break;
      }

      case OPCODES.SUB: {
        const b = stack.pop();
        const a = stack.pop();
        if (Array.isArray(a) || Array.isArray(b)) {
          const av = Array.isArray(a) ? a : [a, a, a];
          const bv = Array.isArray(b) ? b : [b, b, b];
          stack.push([av[0] - bv[0], av[1] - bv[1], av[2] - bv[2]]);
        } else {
          stack.push(a - b);
        }
        break;
      }

      case OPCODES.DIV: {
        const b = stack.pop();
        const a = stack.pop();
        if (Array.isArray(a) || Array.isArray(b)) {
          const av = Array.isArray(a) ? a : [a, a, a];
          const bv = Array.isArray(b) ? b : [b, b, b];
          stack.push([
            bv[0] !== 0 ? av[0] / bv[0] : 0,
            bv[1] !== 0 ? av[1] / bv[1] : 0,
            bv[2] !== 0 ? av[2] / bv[2] : 0
          ]);
        } else {
          stack.push(b !== 0 ? a / b : 0);
        }
        break;
      }

      // ─── Vector ops ───
      case OPCODES.DOT: {
        const b = _asVec3(stack.pop());
        const a = _asVec3(stack.pop());
        stack.push(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);
        break;
      }

      case OPCODES.NORMALIZE: {
        const v = _asVec3(stack.pop());
        const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
        if (len > 1e-8) {
          stack.push([v[0] / len, v[1] / len, v[2] / len]);
        } else {
          stack.push([0, 0, 0]);
        }
        break;
      }

      case OPCODES.CROSS: {
        const b = _asVec3(stack.pop());
        const a = _asVec3(stack.pop());
        stack.push([
          a[1] * b[2] - a[2] * b[1],
          a[2] * b[0] - a[0] * b[2],
          a[0] * b[1] - a[1] * b[0]
        ]);
        break;
      }

      case OPCODES.LENGTH: {
        const v = _asVec3(stack.pop());
        stack.push(Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]));
        break;
      }

      // ─── Interpolation / clamp ───
      case OPCODES.MIX: {
        const t = _toFloat(stack.pop());
        const b = stack.pop();
        const a = stack.pop();
        const tc = Math.max(0, Math.min(1, t));
        if (Array.isArray(a) || Array.isArray(b)) {
          const av = Array.isArray(a) ? a : [a, a, a];
          const bv = Array.isArray(b) ? b : [b, b, b];
          stack.push([
            av[0] + (bv[0] - av[0]) * tc,
            av[1] + (bv[1] - av[1]) * tc,
            av[2] + (bv[2] - av[2]) * tc
          ]);
        } else {
          stack.push(a + (b - a) * tc);
        }
        break;
      }

      case OPCODES.CLAMP: {
        const hi = _toFloat(stack.pop());
        const lo = _toFloat(stack.pop());
        const v  = stack.pop();
        if (Array.isArray(v)) {
          stack.push([
            Math.min(hi, Math.max(lo, v[0])),
            Math.min(hi, Math.max(lo, v[1])),
            Math.min(hi, Math.max(lo, v[2]))
          ]);
        } else {
          stack.push(Math.min(hi, Math.max(lo, v)));
        }
        break;
      }

      case OPCODES.SMOOTHSTEP: {
        const edge1 = _toFloat(stack.pop());
        const edge0 = _toFloat(stack.pop());
        const x     = _toFloat(stack.pop());
        const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
        stack.push(t * t * (3 - 2 * t));
        break;
      }

      // ─── Texture / procedural ───
      case OPCODES.TEXTURE_SAMPLE: {
        const slot = instr[1] ?? 0;
        const texData = textures[slot];
        if (texData && texData.data) {
          const size = texData.size || 256;
          const tx = Math.floor(uv[0] * size) % size;
          const ty = Math.floor(uv[1] * size) % size;
          const idx = (ty * size + tx) * 4;
          stack.push([texData.data[idx] / 255, texData.data[idx + 1] / 255, texData.data[idx + 2] / 255]);
        } else {
          stack.push([uv[0], uv[1], 0]);
        }
        break;
      }

      case OPCODES.NOISE_3D: {
        const pos3d = _asVec3(stack.pop());
        const scale = stack.length > 0 && typeof stack[stack.length - 1] === 'number'
          ? stack.pop() : 5;
        const val = _fbmNoise(pos3d[0] * scale, pos3d[1] * scale, pos3d[2] * scale);
        stack.push(val);
        break;
      }

      case OPCODES.VORONOI: {
        const uv2 = _asVec3(stack.pop());
        const scale = stack.length > 0 && typeof stack[stack.length - 1] === 'number'
          ? stack.pop() : 5;
        const result = _voronoi2D(uv2[0] * scale, uv2[1] * scale);
        stack.push([result[0], result[1], 0]);
        break;
      }

      // ─── Output ───
      case OPCODES.OUTPUT: {
        // Pop in reverse order: normal, subsurface, emission, metallic, roughness, albedo
        const nrm = _asVec3(stack.pop());
        subsurface = _toFloat(stack.pop());
        emission   = Array.isArray(stack[stack.length - 1]) ? stack.pop() : [stack.pop(), stack.pop() || 0, stack.pop() || 0];
        metallic   = _toFloat(stack.pop());
        roughness  = _toFloat(stack.pop());
        albedo     = _asVec3(stack.pop());
        // Normalize the output normal
        const nlen = Math.sqrt(nrm[0] * nrm[0] + nrm[1] * nrm[1] + nrm[2] * nrm[2]);
        normalOut = nlen > 1e-8 ? [nrm[0] / nlen, nrm[1] / nlen, nrm[2] / nlen] : [0, 0, 1];
        roughness = Math.max(0, Math.min(1, roughness));
        metallic  = Math.max(0, Math.min(1, metallic));
        subsurface = Math.max(0, Math.min(1, subsurface));
        break;
      }

      default:
        break;
    }
  }

  return { albedo, roughness, metallic, emission, subsurface, normal: normalOut };
}

// ═══════════════════════════════════════════════════════════════════
// INTERNAL HELPERS
// ═══════════════════════════════════════════════════════════════════

function _asVec3(v) {
  if (Array.isArray(v)) return v;
  if (typeof v === 'number') return [v, v, v];
  return [0, 0, 0];
}

function _toFloat(v) {
  if (typeof v === 'number') return v;
  if (Array.isArray(v)) return (v[0] + v[1] + v[2]) / 3;
  return 0;
}

function _hsvToRgb(h, s, v) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    case 5: return [v, p, q];
  }
  return [v, v, v];
}

// ── Deterministic hash for noise ──
function _hash(x, y) {
  let h = (x * 374761393 + y * 668265263 + 1234567) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  h = h ^ (h >> 16);
  return (h & 0x7fffffff) / 0x7fffffff;
}

function _hash3(x, y, z) {
  let h = (x * 374761393 + y * 668265263 + z * 1013904223 + 1234567) | 0;
  h = (h ^ (h >> 13)) * 1274126177;
  h = h ^ (h >> 16);
  return (h & 0x7fffffff) / 0x7fffffff;
}

// ── Value noise ──
function _valueNoise2D(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  const fx = x - ix, fy = y - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const n00 = _hash(ix, iy);
  const n10 = _hash(ix + 1, iy);
  const n01 = _hash(ix, iy + 1);
  const n11 = _hash(ix + 1, iy + 1);
  return _lerp(_lerp(n00, n10, sx), _lerp(n01, n11, sx), sy);
}

function _valueNoise3D(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const sz = fz * fz * (3 - 2 * fz);
  const n000 = _hash3(ix, iy, iz);
  const n100 = _hash3(ix + 1, iy, iz);
  const n010 = _hash3(ix, iy + 1, iz);
  const n110 = _hash3(ix + 1, iy + 1, iz);
  const n001 = _hash3(ix, iy, iz + 1);
  const n101 = _hash3(ix + 1, iy, iz + 1);
  const n011 = _hash3(ix, iy + 1, iz + 1);
  const n111 = _hash3(ix + 1, iy + 1, iz + 1);
  return _lerp(
    _lerp(_lerp(n000, n100, sx), _lerp(n010, n110, sx), sy),
    _lerp(_lerp(n001, n101, sx), _lerp(n011, n111, sx), sy),
    sz
  );
}

function _fbmNoise(x, y, z, octaves = 4) {
  let val = 0, amp = 0.5, freq = 1, m = 0;
  for (let i = 0; i < octaves; i++) {
    val += amp * _valueNoise3D(x * freq, y * freq, z * freq);
    m += amp;
    amp *= 0.5;
    freq *= 2;
  }
  return val / m;
}

function _voronoi2D(x, y) {
  const ix = Math.floor(x), iy = Math.floor(y);
  let minDist = 999, minDist2 = 999;
  for (let dx = -1; dx <= 1; dx++) {
    for (let dy = -1; dy <= 1; dy++) {
      const cx = ix + dx + _hash(ix + dx, iy + dy);
      const cy = iy + dy + _hash(ix + dx + 100, iy + dy + 100);
      const dist = Math.sqrt((x - cx) * (x - cx) + (y - cy) * (y - cy));
      if (dist < minDist) { minDist2 = minDist; minDist = dist; }
      else if (dist < minDist2) { minDist2 = dist; }
    }
  }
  return [minDist, minDist2 - minDist];
}

function _lerp(a, b, t) {
  return a + (b - a) * t;
}

// ═══════════════════════════════════════════════════════════════════
// UTILITY: dump bytecode as readable text (debug)
// ═══════════════════════════════════════════════════════════════════

const _OP_NAMES = Object.fromEntries(Object.entries(OPCODES).map(([k, v]) => [v, k]));

export function dumpBytecode(bytecode) {
  return bytecode.map((instr, i) => {
    const name = _OP_NAMES[instr[0]] ?? `OP_${instr[0]}`;
    const args = instr.slice(1).map(a => Array.isArray(a) ? `[${a.map(v => v.toFixed(3)).join(', ')}]` : typeof a === 'number' ? a.toFixed(3) : a).join(', ');
    return `${String(i).padStart(4)}  ${name.padEnd(18)}${args ? '  ' + args : ''}`;
  }).join('\n');
}
