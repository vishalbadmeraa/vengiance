/**
 * L-System Procedural Generation Engine
 * VENGIANCE Core — Lindenmayer systems with turtle graphics interpretation
 */

// ─── Stochastic Helper ───────────────────────────────────────────────────────

function pickStochastic(options) {
  if (!Array.isArray(options)) return options;
  const r = Math.random();
  let cum = 0;
  for (const opt of options) {
    cum += opt.probability;
    if (r <= cum) return opt.value;
  }
  return options[options.length - 1].value;
}

// ─── LSystem Class ───────────────────────────────────────────────────────────

export class LSystem {
  /**
   * @param {string} axiom - Starting string
   * @param {Object} rules - Production rules: symbol → string or [{value, probability}]
   * @param {number} iterations - Number of derivation steps
   */
  constructor(axiom, rules, iterations = 4) {
    this.axiom = axiom;
    this.rules = rules;
    this.iterations = iterations;
    this._cache = new Map();
  }

  /**
   * Apply production rules to a single symbol
   */
  _applyRule(symbol) {
    if (this.rules[symbol] !== undefined) {
      return pickStochastic(this.rules[symbol]);
    }
    return symbol;
  }

  /**
   * Derive the string after n iterations
   */
  deriveN(n) {
    const key = n;
    if (this._cache.has(key)) return this._cache.get(key);

    let current = this.axiom;
    for (let i = 0; i < n; i++) {
      let next = '';
      for (let j = 0; j < current.length; j++) {
        next += this._applyRule(current[j]);
      }
      current = next;
    }
    this._cache.set(key, current);
    return current;
  }

  /**
   * Derive the final string after all iterations
   */
  derive() {
    return this.deriveN(this.iterations);
  }

  /**
   * Parse derived string into turtle commands
   */
  getCommands() {
    return parseTurtleCommands(this.derive());
  }
}

// ─── Turtle Command Parser ───────────────────────────────────────────────────

function parseTurtleCommands(str) {
  const commands = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    switch (ch) {
      case 'F': case 'f':
      case '+': case '-':
      case '&': case '^':
      case '/': case '\\':
      case '[': case ']':
      case '{': case '}':
      case '|':
        commands.push(ch);
        break;
      default:
        // Skip unknown symbols (variables like X, Y, etc.)
        break;
    }
  }
  return commands;
}

// ─── Turtle Graphics Interpreter ─────────────────────────────────────────────

const DEG_TO_RAD = Math.PI / 180;

function createVec3(x = 0, y = 0, z = 0) {
  return { x, y, z };
}

function vec3Add(a, b) {
  return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
}

function vec3Scale(v, s) {
  return { x: v.x * s, y: v.y * s, z: v.z * s };
}

function vec3Copy(v) {
  return { x: v.x, y: v.y, z: v.z };
}

/**
 * Creates a rotation matrix from yaw (Y), pitch (X), roll (Z)
 */
function rotationMatrix(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);

  return [
    [cy * cr + sy * sp * sr, -cy * sr + sy * sp * cr, sy * cp],
    [cp * sr, cp * cr, -sp],
    [-sy * cr + cy * sp * sr, sy * sr + cy * sp * cr, cy * cp]
  ];
}

function matMulVec3(m, v) {
  return {
    x: m[0][0] * v.x + m[0][1] * v.y + m[0][2] * v.z,
    y: m[1][0] * v.x + m[1][1] * v.y + m[1][2] * v.z,
    z: m[2][0] * v.x + m[2][1] * v.y + m[2][2] * v.z
  };
}

function matMultiply(a, b) {
  const r = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      for (let k = 0; k < 3; k++) {
        r[i][j] += a[i][k] * b[k][j];
      }
    }
  }
  return r;
}

/**
 * Turtle state: position + orientation angles
 */
function createTurtleState(pos, yaw, pitch, roll) {
  return {
    pos: pos ? vec3Copy(pos) : createVec3(0, 0, 0),
    yaw: yaw || 0,
    pitch: pitch || 0,
    roll: roll || 0
  };
}

function copyTurtleState(state) {
  return createTurtleState(vec3Copy(state.pos), state.yaw, state.pitch, state.roll);
}

/**
 * Interpret turtle commands into line segments
 * @param {string[]} commands - Array of turtle command characters
 * @param {Object} params - { angle, length, lengthDecay, widthDecay, startWidth }
 * @returns {Array<{type, start, end, width, depth}>}
 */
export function turtleInterpret(commands, params = {}) {
  const {
    angle = 25,
    length = 10,
    lengthDecay = 1.0,
    widthDecay = 1.0,
    startWidth = 1.0
  } = params;

  const angleRad = angle * DEG_TO_RAD;
  const segments = [];
  const stack = [];
  let current = createTurtleState();
  let currentLength = length;
  let currentWidth = startWidth;
  let depth = 0;
  let inPolygon = false;
  let polyStart = null;

  for (let i = 0; i < commands.length; i++) {
    const cmd = commands[i];

    switch (cmd) {
      case 'F': {
        // Move forward + draw
        const m = rotationMatrix(current.yaw, current.pitch, current.roll);
        const dir = matMulVec3(m, createVec3(0, 1, 0)); // forward is Y-axis
        const newPos = vec3Add(current.pos, vec3Scale(dir, currentLength));
        segments.push({
          type: 'line',
          start: vec3Copy(current.pos),
          end: vec3Copy(newPos),
          width: currentWidth,
          depth
        });
        current.pos = newPos;
        currentLength *= lengthDecay;
        currentWidth *= widthDecay;
        break;
      }
      case 'f': {
        // Move forward (no draw)
        const m = rotationMatrix(current.yaw, current.pitch, current.roll);
        const dir = matMulVec3(m, createVec3(0, 1, 0));
        current.pos = vec3Add(current.pos, vec3Scale(dir, currentLength));
        currentLength *= lengthDecay;
        currentWidth *= widthDecay;
        break;
      }
      case '+': current.yaw += angleRad; break;
      case '-': current.yaw -= angleRad; break;
      case '&': current.pitch += angleRad; break;
      case '^': current.pitch -= angleRad; break;
      case '/': current.roll += angleRad; break;
      case '\\': current.roll -= angleRad; break;
      case '|': current.yaw += Math.PI; break;
      case '[':
        stack.push({
          state: copyTurtleState(current),
          length: currentLength,
          width: currentWidth,
          depth
        });
        depth++;
        break;
      case ']': {
        if (stack.length > 0) {
          const saved = stack.pop();
          current = saved.state;
          currentLength = saved.length;
          currentWidth = saved.width;
          depth = saved.depth;
        }
        break;
      }
      case '{':
        inPolygon = true;
        polyStart = vec3Copy(current.pos);
        break;
      case '}':
        if (inPolygon && polyStart) {
          segments.push({
            type: 'polygon-close',
            start: vec3Copy(current.pos),
            end: vec3Copy(polyStart),
            width: currentWidth,
            depth
          });
          inPolygon = false;
          polyStart = null;
        }
        break;
    }
  }

  return segments;
}

// ─── Mesh Generation ─────────────────────────────────────────────────────────

/**
 * Convert turtle segments to a triangle mesh
 * @param {Array} segments - Output from turtleInterpret
 * @param {Object} opts - { tubeRadius, capSegments, mergeVertices }
 * @returns {{ vertices: Float32Array, normals: Float32Array, indices: Uint32Array }}
 */
export function LToMesh(segments, opts = {}) {
  const {
    tubeRadius = 0.3,
    capSegments = 6,
    mergeVertices = true
  } = opts;

  const vertices = [];
  const normals = [];
  const indices = [];

  for (const seg of segments) {
    if (seg.type === 'line') {
      generateTube(seg.start, seg.end, seg.width * tubeRadius, capSegments, vertices, normals, indices);
    }
    // polygon-close segments could generate a face cap — skip for now
  }

  const vArr = new Float32Array(vertices);
  const nArr = new Float32Array(normals);
  const iArr = new Uint32Array(indices);

  if (mergeVertices) {
    return mergeMesh(vArr, nArr, iArr);
  }

  return { vertices: vArr, normals: nArr, indices: iArr };
}

function generateTube(start, end, radius, capSeg, verts, norms, inds) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const dz = end.z - start.z;
  const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (len < 1e-6) return;

  const dirX = dx / len, dirY = dy / len, dirZ = dz / len;

  // Build orthonormal basis
  let upX = 0, upY = 1, upZ = 0;
  if (Math.abs(dirY) > 0.99) {
    upX = 1; upY = 0; upZ = 0;
  }
  const rightX = dirY * upZ - dirZ * upY;
  const rightY = dirZ * upX - dirX * upZ;
  const rightZ = dirX * upY - dirY * upX;
  const rl = Math.sqrt(rightX * rightX + rightY * rightY + rightZ * rightZ) || 1;
  const rx = rightX / rl, ry = rightY / rl, rz = rightZ / rl;

  const up2X = dirY * rz - dirZ * ry;
  const up2Y = dirZ * rx - dirX * rz;
  const up2Z = dirX * ry - dirY * rx;

  const baseIdx = verts.length / 3;

  // Two rings of vertices
  for (let ring = 0; ring < 2; ring++) {
    const cx = ring === 0 ? start.x : end.x;
    const cy = ring === 0 ? start.y : end.y;
    const cz = ring === 0 ? start.z : end.z;

    for (let i = 0; i < capSeg; i++) {
      const a = (i / capSeg) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);

      const nx = rx * ca + up2X * sa;
      const ny = ry * ca + up2Y * sa;
      const nz = rz * ca + up2Z * sa;

      verts.push(cx + nx * radius, cy + ny * radius, cz + nz * radius);
      norms.push(nx, ny, nz);
    }
  }

  // Side faces
  for (let i = 0; i < capSeg; i++) {
    const a = i;
    const b = (i + 1) % capSeg;
    const c = a + capSeg;
    const d = b + capSeg;

    inds.push(baseIdx + a, baseIdx + b, baseIdx + d);
    inds.push(baseIdx + a, baseIdx + d, baseIdx + c);
  }
}

function mergeMesh(verts, norms, inds) {
  // Simple vertex dedup by rounded position
  const map = new Map();
  const outV = [];
  const outN = [];
  const outI = [];
  let idx = 0;

  for (let i = 0; i < inds.length; i++) {
    const vi = inds[i];
    const key = `${(verts[vi * 3]).toFixed(4)},${(verts[vi * 3 + 1]).toFixed(4)},${(verts[vi * 3 + 2]).toFixed(4)}`;
    if (map.has(key)) {
      outI.push(map.get(key));
    } else {
      outV.push(verts[vi * 3], verts[vi * 3 + 1], verts[vi * 3 + 2]);
      outN.push(norms[vi * 3], norms[vi * 3 + 1], norms[vi * 3 + 2]);
      map.set(key, idx);
      outI.push(idx);
      idx++;
    }
  }

  return {
    vertices: new Float32Array(outV),
    normals: new Float32Array(outN),
    indices: new Uint32Array(outI)
  };
}

// ─── Preset L-Systems ────────────────────────────────────────────────────────

export const LSystemPresets = {
  /**
   * Koch Snowflake — classic fractal curve
   */
  kochSnowflake: {
    name: 'Koch Snowflake',
    axiom: 'F--F--F',
    rules: { F: 'F+F--F+F' },
    iterations: 4,
    params: { angle: 60, length: 5, lengthDecay: 1.0, widthDecay: 1.0, startWidth: 1.0 }
  },

  /**
   * Sierpinski Triangle — self-similar triangular pattern
   */
  sierpinskiTriangle: {
    name: 'Sierpinski Triangle',
    axiom: 'F-G-G',
    rules: { F: 'F-G+F+G-F', G: 'GG' },
    iterations: 6,
    params: { angle: 120, length: 5, lengthDecay: 1.0, widthDecay: 1.0, startWidth: 1.0 }
  },

  /**
   * Fractal Plant — Lindenmayer's botanical model
   */
  fractalPlant: {
    name: 'Fractal Plant (Lindenmayer)',
    axiom: 'X',
    rules: {
      X: 'F+[[X]-X]-F[-FX]+X',
      F: 'FF'
    },
    iterations: 6,
    params: { angle: 25, length: 5, lengthDecay: 0.95, widthDecay: 0.85, startWidth: 1.5 }
  },

  /**
   * Hilbert Curve — space-filling curve (2D, use with flat z)
   */
  hilbertCurve: {
    name: 'Hilbert Curve',
    axiom: 'A',
    rules: {
      A: '-BF+AFA+FB-',
      B: '+AF-BFB-FA+'
    },
    iterations: 5,
    params: { angle: 90, length: 5, lengthDecay: 0.5, widthDecay: 1.0, startWidth: 1.0 }
  },

  /**
   * Binary Tree — symmetric branching
   */
  binaryTree: {
    name: 'Binary Tree',
    axiom: '0',
    rules: {
      '1': '11',
      '0': '1[0]0'
    },
    iterations: 7,
    params: { angle: 45, length: 5, lengthDecay: 0.7, widthDecay: 0.75, startWidth: 2.0 }
  },

  /**
   * Stochastic Tree — randomized branching with varied angles
   */
  stochasticTree: {
    name: 'Stochastic Tree',
    axiom: 'F',
    rules: {
      F: [
        { value: 'F[+F]F[-F]F', probability: 0.33 },
        { value: 'F[+F]F', probability: 0.33 },
        { value: 'F[-F]F', probability: 0.34 }
      ]
    },
    iterations: 5,
    params: { angle: 25.7, length: 5, lengthDecay: 0.8, widthDecay: 0.7, startWidth: 2.0 }
  },

  /**
   * Dragon Curve — Heighway dragon
   */
  dragonCurve: {
    name: 'Dragon Curve',
    axiom: 'FX',
    rules: {
      X: 'X+YF+',
      Y: '-FX-Y'
    },
    iterations: 12,
    params: { angle: 90, length: 3, lengthDecay: 0.707, widthDecay: 1.0, startWidth: 1.0 }
  },

  /**
   * Gosper Curve — flowsnake space-filling
   */
  gosperCurve: {
    name: 'Gosper Curve',
    axiom: 'A',
    rules: {
      A: 'A-B--B+A++AA+B-',
      B: '+A-BB--B-A++A+B'
    },
    iterations: 4,
    params: { angle: 60, length: 4, lengthDecay: 0.65, widthDecay: 1.0, startWidth: 1.0 }
  },

  /**
   * Penrose Tiling — aperiodic 5-fold (approximation via L-System)
   */
  penroseTiling: {
    name: 'Penrose Tiling (L-System Approx)',
    axiom: '[7]++[7]++[7]++[7]++[7]',
    rules: {
      '6': '81++91----71[-81----61]++',
      '7': '+81--91[---61--71]+',
      '8': '-61++71[+++81++91]-',
      '9': '--81++++61[+91]++71',
      '1': ''
    },
    iterations: 5,
    params: { angle: 36, length: 5, lengthDecay: 0.5, widthDecay: 1.0, startWidth: 1.0 }
  },

  /**
   * 3D Tree — asymmetric branches with pitch/roll
   */
  tree3D: {
    name: '3D Tree',
    axiom: 'F',
    rules: {
      F: 'F[+F][-F][&F][^F][/F][\\F]F'
    },
    iterations: 4,
    params: { angle: 25, length: 4, lengthDecay: 0.72, widthDecay: 0.65, startWidth: 2.5 }
  }
};

// ─── Factory Helper ──────────────────────────────────────────────────────────

/**
 * Create an LSystem from a preset
 */
export function createFromPreset(presetKey) {
  const preset = LSystemPresets[presetKey];
  if (!preset) throw new Error(`Unknown L-System preset: ${presetKey}`);
  return new LSystem(preset.axiom, preset.rules, preset.iterations);
}

/**
 * Convenience: generate segments from a preset in one call
 */
export function generateFromPreset(presetKey) {
  const preset = LSystemPresets[presetKey];
  if (!preset) throw new Error(`Unknown L-System preset: ${presetKey}`);

  const lsys = new LSystem(preset.axiom, preset.rules, preset.iterations);
  const commands = lsys.getCommands();
  return turtleInterpret(commands, preset.params);
}
