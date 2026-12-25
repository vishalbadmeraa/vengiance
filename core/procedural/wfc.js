/**
 * Wave Function Collapse (WFC) — Overlapping Model
 * Procedural tile generation using constraint propagation + entropy-based selection
 */

// ─── Helpers ───────────────────────────────────────────────────────────────────

function xorshift32(state) {
  let x = state | 0;
  return () => {
    x ^= x << 13;
    x ^= x >> 17;
    x ^= x << 5;
    return (x >>> 0) / 4294967296;
  };
}

function mulberry32(seed) {
  let t = (seed | 0) + 0x6d2b79f5;
  return () => {
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled(arr, rng) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const DIRECTIONS = [
  { dx: 0, dy: -1, opposite: 2 }, // top → bottom
  { dx: 1, dy: 0, opposite: 3 },  // right → left
  { dx: 0, dy: 1, opposite: 0 },  // bottom → top
  { dx: -1, dy: 0, opposite: 1 }, // left → right
];

const DIR_NAMES = ['top', 'right', 'bottom', 'left'];

const D4_TRANSFORMS = (() => {
  const transforms = [];
  // rotations: 0, 90, 180, 270
  for (let r = 0; r < 4; r++) {
    transforms.push({ rotation: r, flipH: false, flipV: false });
    transforms.push({ rotation: r, flipH: true, flipV: false });
  }
  return transforms;
})();

// ─── WFCConstraint ─────────────────────────────────────────────────────────────

export class WFCConstraint {
  constructor() {
    this.allowed = new Map();
  }

  add(tileA, tileB, direction) {
    const key = direction;
    if (!this.allowed.has(key)) this.allowed.set(key, new Set());
    this.allowed.get(key).add(`${tileA}:${tileB}`);
  }

  remove(tileA, tileB, direction) {
    const key = direction;
    if (!this.allowed.has(key)) return;
    this.allowed.get(key).delete(`${tileA}:${tileB}`);
  }

  isAllowed(tileA, tileB, direction) {
    const set = this.allowed.get(direction);
    return set ? set.has(`${tileA}:${tileB}`) : true;
  }

  getCompatible(tileA, direction) {
    const set = this.allowed.get(direction);
    if (!set) return null;
    const result = [];
    for (const pair of set) {
      const [a, b] = pair.split(':');
      if (a === tileA) result.push(parseInt(b, 10));
    }
    return result;
  }

  clone() {
    const c = new WFCConstraint();
    for (const [dir, set] of this.allowed) {
      c.allowed.set(dir, new Set(set));
    }
    return c;
  }
}

// ─── WFCPattern ────────────────────────────────────────────────────────────────

export class WFCPattern {
  constructor(grid, freq = 1) {
    this.grid = grid;
    this.freq = freq;
    this.hash = grid.flat().join(',');
  }

  equals(other) {
    if (this.grid.length !== other.grid.length) return false;
    for (let y = 0; y < this.grid.length; y++) {
      for (let x = 0; x < this.grid[y].length; x++) {
        if (this.grid[y][x] !== other.grid[y][x]) return false;
      }
    }
    return true;
  }

  rotate90() {
    const h = this.grid.length;
    const w = this.grid[0].length;
    const out = Array.from({ length: w }, () => new Array(h));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        out[x][h - 1 - y] = this.grid[y][x];
      }
    }
    return new WFCPattern(out, this.freq);
  }

  flipH() {
    return new WFCPattern(
      this.grid.map(row => row.slice().reverse()),
      this.freq
    );
  }

  flipV() {
    return new WFCPattern(
      this.grid.slice().reverse().map(row => row.slice()),
      this.freq
    );
  }

  variants() {
    const seen = new Set();
    const result = [];
    let current = this;
    for (let r = 0; r < 4; r++) {
      const h = current.flipH();
      const key1 = current.hash;
      const key2 = h.hash;
      if (!seen.has(key1)) { seen.add(key1); result.push(current); }
      if (!seen.has(key2)) { seen.add(key2); result.push(h); }
      current = current.rotate90();
    }
    return result;
  }
}

// ─── Tile Definition ───────────────────────────────────────────────────────────

export function createTile(id, edges, weight = 1, rotation = 0, flipH = false, flipV = false) {
  return {
    id,
    edges,
    weight,
    rotation,
    flipH,
    flipV,
  };
}

export function generateTileVariants(baseTiles) {
  const variants = [];
  const seen = new Set();

  for (const tile of baseTiles) {
    const patterns = tile.variants || [tile];
    for (const pattern of patterns) {
      let current = { ...pattern };
      for (let r = 0; r < 4; r++) {
        const h = { ...current, edges: rotateEdges(current.edges, r), rotation: r, flipH: false, flipV: false };
        const hv = { ...h, edges: flipEdges(h.edges, 'h'), flipH: true };
        for (const t of [h, hv]) {
          const key = t.edges.join(',');
          if (!seen.has(key)) {
            seen.add(key);
            variants.push({
              id: variants.length,
              edges: t.edges,
              weight: tile.weight || 1,
              rotation: t.rotation,
              flipH: t.flipH,
              flipV: t.flipV,
              baseId: tile.id,
            });
          }
        }
        current = {
          ...current,
          edges: rotateEdges(current.edges, 1),
          rotation: (current.rotation + 1) % 4,
        };
      }
    }
  }
  return variants;
}

function rotateEdges(edges, times) {
  let e = edges.slice();
  for (let i = 0; i < times; i++) {
    e = [e[3], e[0], e[1], e[2]];
  }
  return e;
}

function flipEdges(edges, axis) {
  if (axis === 'h') return [edges[2], edges[1], edges[0], edges[3]];
  return [edges[0], edges[3], edges[2], edges[1]];
}

// ─── Core WFC ──────────────────────────────────────────────────────────────────

export class WFC {
  constructor(tileset, config = {}) {
    this.tileset = tileset;
    this.tileCount = tileset.length;
    this.config = {
      patternSize: config.patternSize ?? 2,
      symmetry: config.symmetry ?? true,
      periodic: config.periodic ?? false,
      backtrackingLimit: config.backtrackingLimit ?? 10000,
      maxIterations: config.maxIterations ?? 1000000,
      ...config,
    };

    this.constraints = new WFCConstraint();
    this.weights = new Float64Array(this.tileCount);
    this.adjacencyLists = Array.from({ length: 4 }, () =>
      Array.from({ length: this.tileCount }, () => new Set())
    );

    this._initWeights();
  }

  _initWeights() {
    for (let i = 0; i < this.tileCount; i++) {
      this.weights[i] = this.tileset[i].weight ?? 1;
    }
  }

  // ─── Constraint building ───────────────────────────────────────────────────

  setConstraint(tileA, tileB, direction) {
    this.constraints.add(tileA, tileB, direction);
    this.adjacencyLists[direction][tileA].add(tileB);
    const opp = DIRECTIONS[direction].opposite;
    this.constraints.add(tileB, tileA, opp);
    this.adjacencyLists[opp][tileB].add(tileA);
  }

  buildConstraintsFromPatterns(patterns) {
    const ps = this.config.patternSize;
    for (const pat of patterns) {
      for (let y = 0; y < pat.grid.length; y++) {
        for (let x = 0; x < pat.grid[y].length; x++) {
          const tile = pat.grid[y][x];
          if (tile < 0 || tile >= this.tileCount) continue;

          for (let d = 0; d < 4; d++) {
            const nx = x + DIRECTIONS[d].dx;
            const ny = y + DIRECTIONS[d].dy;
            if (ny >= 0 && ny < pat.grid.length && nx >= 0 && nx < pat.grid[0].length) {
              const neighbor = pat.grid[ny][nx];
              if (neighbor >= 0 && neighbor < this.tileCount) {
                this.setConstraint(tile, neighbor, d);
              }
            }
          }
        }
      }
    }
  }

  // ─── Auto-generate constraints from sample ─────────────────────────────────

  autoGenerateConstraints(sampleGrid) {
    const ps = this.config.patternSize;
    const patterns = this.extractPatterns(sampleGrid, ps);

    if (this.config.symmetry) {
      const expanded = [];
      for (const p of patterns) {
        for (const v of p.variants()) {
          expanded.push(v);
        }
      }
      this.buildConstraintsFromPatterns(expanded);
    } else {
      this.buildConstraintsFromPatterns(patterns);
    }

    return patterns;
  }

  extractPatterns(grid, size) {
    const h = grid.length;
    const w = grid[0].length;
    const freq = new Map();
    const ps = size || this.config.patternSize;

    for (let y = 0; y <= h - ps; y++) {
      for (let x = 0; x <= w - ps; x++) {
        const sub = [];
        for (let dy = 0; dy < ps; dy++) {
          const row = [];
          for (let dx = 0; dx < ps; dx++) {
            row.push(grid[y + dy][x + dx]);
          }
          sub.push(row);
        }
        const pat = new WFCPattern(sub);
        const key = pat.hash;
        if (freq.has(key)) {
          freq.get(key).freq++;
        } else {
          freq.set(key, pat);
        }
      }
    }

    return Array.from(freq.values());
  }

  // ─── Generation ────────────────────────────────────────────────────────────

  generate(width, height) {
    const rng = mulberry32(Date.now());
    return this._solve(width, height, rng);
  }

  generateWithSeed(width, height, seed) {
    const rng = mulberry32(seed);
    return this._solve(width, height, rng);
  }

  _solve(width, height, rng) {
    const w = width;
    const h = height;

    // Initialize grid: each cell has full domain
    const grid = Array.from({ length: h }, () =>
      Array.from({ length: w }, () => ({
        possible: new Set(Array.from({ length: this.tileCount }, (_, i) => i)),
        entropy: this.tileCount,
        collapsed: false,
        value: -1,
      }))
    );

    let backtracks = 0;
    let iterations = 0;

    const stack = [];

    while (true) {
      iterations++;
      if (iterations > this.config.maxIterations) {
        console.warn('WFC: max iterations reached');
        return this._extractGrid(grid, w, h);
      }

      // Find cell with lowest entropy (>1 possible)
      let minEntropy = Infinity;
      let minCell = null;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const cell = grid[y][x];
          if (cell.collapsed || cell.possible.size <= 1) continue;

          const ent = this._entropy(cell, rng);
          if (ent < minEntropy) {
            minEntropy = ent;
            minCell = { x, y };
          }
        }
      }

      if (!minCell) {
        // All cells collapsed
        return this._extractGrid(grid, w, h);
      }

      // Save state for backtracking
      stack.push({
        x: minCell.x,
        y: minCell.y,
        possible: new Set(grid[minCell.y][minCell.x].possible),
        grid: this._snapshotGrid(grid, w, h),
      });

      // Collapse cell
      const cell = grid[minCell.y][minCell.x];
      const chosen = this._weightedChoice(cell.possible, rng);
      cell.possible = new Set([chosen]);
      cell.collapsed = true;
      cell.value = chosen;

      // Propagate
      const propResult = this._propagate(grid, w, h, minCell.x, minCell.y);

      if (!propResult) {
        // Contradiction — backtrack
        backtracks++;
        if (backtracks > this.config.backtrackingLimit) {
          console.warn('WFC: backtracking limit reached');
          return this._extractGrid(grid, w, h);
        }

        const state = stack.pop();
        if (!state) {
          console.warn('WFC: no more backtrack states');
          return this._extractGrid(grid, w, h);
        }

        // Restore grid
        this._restoreGrid(grid, w, h, state.grid);

        // Remove chosen from possible
        grid[state.y][state.x].possible.delete(chosen);
        if (grid[state.y][state.x].possible.size === 0) {
          // Dead end — keep backtracking
          continue;
        }
      }
    }
  }

  _entropy(cell, rng) {
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (const t of cell.possible) {
      const w = this.weights[t];
      sum += w;
      sumSq += w * w;
      count++;
    }
    // Add small random tiebreaker
    return Math.log(sum) - (sumSq / sum) + rng() * 0.001;
  }

  _weightedChoice(possibleSet, rng) {
    let total = 0;
    for (const t of possibleSet) total += this.weights[t];
    let r = rng() * total;
    for (const t of possibleSet) {
      r -= this.weights[t];
      if (r <= 0) return t;
    }
    // Fallback
    for (const t of possibleSet) return t;
  }

  // ─── Constraint propagation (AC-3) ─────────────────────────────────────────

  _propagate(grid, w, h, startX, startY) {
    const queue = [];

    // Initialize queue with all neighbors of the collapsed cell
    for (let d = 0; d < 4; d++) {
      const nx = startX + DIRECTIONS[d].dx;
      const ny = startY + DIRECTIONS[d].dy;
      if (this._inBounds(nx, ny, w, h)) {
        queue.push({ x: nx, y: ny, fromDir: d });
      }
    }

    const visited = new Set();
    let maxSteps = this.config.maxIterations;

    while (queue.length > 0 && maxSteps-- > 0) {
      const { x, y, fromDir } = queue.shift();
      const cellKey = `${x},${y}:${fromDir}`;
      if (visited.has(cellKey)) continue;
      visited.add(cellKey);

      const cell = grid[y][x];
      if (cell.collapsed && cell.possible.size === 1) continue;

      const reduced = this._reduceDomain(grid, w, h, x, y, fromDir);

      if (cell.possible.size === 0) {
        return false;
      }

      if (reduced < 0) {
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRECTIONS[d].dx;
          const ny = y + DIRECTIONS[d].dy;
          if (this._inBounds(nx, ny, w, h)) {
            const key2 = `${nx},${ny}:${d}`;
            if (!visited.has(key2)) {
              queue.push({ x: nx, y: ny, fromDir: d });
            }
          }
        }
      }
    }

    return true;
  }

  _reduceDomain(grid, w, h, x, y, fromDir) {
    const cell = grid[y][x];
    const oldSize = cell.possible.size;
    const toRemove = [];
    const oppDir = DIRECTIONS[fromDir].opposite;
    // Source cell is in the opposite direction from this cell
    let srcX = x + DIRECTIONS[oppDir].dx;
    let srcY = y + DIRECTIONS[oppDir].dy;

    if (!this._inBounds(srcX, srcY, w, h)) {
      if (this.config.periodic) {
        srcX = ((srcX % w) + w) % w;
        srcY = ((srcY % h) + h) % h;
      } else {
        return 0;
      }
    }

    const neighbor = grid[srcY][srcX];

    for (const t of cell.possible) {
      let supported = false;
      for (const n of neighbor.possible) {
        // adjacencyLists[fromDir][n].has(t) means: tile n (in source) allows tile t in direction `fromDir`
        if (this.adjacencyLists[fromDir][n].has(t)) {
          supported = true;
          break;
        }
      }
      if (!supported) toRemove.push(t);
    }

    for (const t of toRemove) cell.possible.delete(t);

    if (cell.possible.size === 1 && !cell.collapsed) {
      cell.collapsed = true;
      cell.value = [...cell.possible][0];
    }

    return cell.possible.size - oldSize;
  }

  _inBounds(x, y, w, h) {
    return x >= 0 && x < w && y >= 0 && y < h;
  }

  // ─── Grid snapshot/restore for backtracking ────────────────────────────────

  _snapshotGrid(grid, w, h) {
    return grid.map(row =>
      row.map(cell => ({
        possible: new Set(cell.possible),
        entropy: cell.entropy,
        collapsed: cell.collapsed,
        value: cell.value,
      }))
    );
  }

  _restoreGrid(grid, w, h, snapshot) {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        grid[y][x].possible = new Set(snapshot[y][x].possible);
        grid[y][x].entropy = snapshot[y][x].entropy;
        grid[y][x].collapsed = snapshot[y][x].collapsed;
        grid[y][x].value = snapshot[y][x].value;
      }
    }
  }

  _extractGrid(grid, w, h) {
    return grid.map(row => row.map(cell => cell.value));
  }
}

// ─── Factory: createTilesetFromGrid ────────────────────────────────────────────

export function createTilesetFromGrid(sampleGrid, options = {}) {
  const { patternSize = 2, symmetry = true, edgeMode = 'color' } = options;

  // Extract unique tiles from sample
  const uniqueTiles = new Map();
  for (let y = 0; y < sampleGrid.length; y++) {
    for (let x = 0; x < sampleGrid[0].length; x++) {
      const val = sampleGrid[y][x];
      if (!uniqueTiles.has(val)) {
        uniqueTiles.set(val, { id: val, edges: [0, 0, 0, 0], weight: 0 });
      }
      uniqueTiles.get(val).weight++;
    }
  }

  // Assign edge labels based on neighboring values
  const tileArray = [...uniqueTiles.values()];
  const edgeLabels = new Map();
  let nextLabel = 0;

  for (const tile of tileArray) {
    const val = tile.id;
    // Find all neighbors in sample for each direction
    const edgeSets = [new Set(), new Set(), new Set(), new Set()];
    for (let y = 0; y < sampleGrid.length; y++) {
      for (let x = 0; x < sampleGrid[0].length; x++) {
        if (sampleGrid[y][x] !== val) continue;
        for (let d = 0; d < 4; d++) {
          const nx = x + DIRECTIONS[d].dx;
          const ny = y + DIRECTIONS[d].dy;
          if (ny >= 0 && ny < sampleGrid.length && nx >= 0 && nx < sampleGrid[0].length) {
            edgeSets[d].add(sampleGrid[ny][nx]);
          }
        }
      }
    }
    for (let d = 0; d < 4; d++) {
      const key = [...edgeSets[d]].sort().join(',') || 'empty';
      if (!edgeLabels.has(key)) edgeLabels.set(key, nextLabel++);
      tile.edges[d] = edgeLabels.get(key);
    }
  }

  // Generate variants with D4 symmetry
  let finalTiles;
  if (symmetry) {
    finalTiles = generateTileVariants(tileArray);
  } else {
    finalTiles = tileArray.map((t, i) => ({
      id: i,
      edges: t.edges,
      weight: t.weight,
      rotation: 0,
      flipH: false,
      flipV: false,
      baseId: t.id,
    }));
  }

  return finalTiles;
}

export default WFC;
