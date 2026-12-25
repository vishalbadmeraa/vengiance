class Quadtree {
  constructor(bounds, maxAgents = 8, maxDepth = 8, depth = 0) {
    this.bounds = bounds;
    this.maxAgents = maxAgents;
    this.maxDepth = maxDepth;
    this.depth = depth;
    this.agents = [];
    this.children = null;
  }

  clear() {
    this.agents = [];
    this.children = null;
  }

  split() {
    const { x, y, w, h } = this.bounds;
    const hw = w / 2, hh = h / 2;
    this.children = [
      new Quadtree({ x, y, w: hw, h: hh }, this.maxAgents, this.maxDepth, this.depth + 1),
      new Quadtree({ x: x + hw, y, w: hw, h: hh }, this.maxAgents, this.maxDepth, this.depth + 1),
      new Quadtree({ x, y: y + hh, w: hw, h: hh }, this.maxAgents, this.maxDepth, this.depth + 1),
      new Quadtree({ x: x + hw, y: y + hh, w: hw, h: hh }, this.maxAgents, this.maxDepth, this.depth + 1)
    ];
  }

  insert(agent) {
    if (this.children) {
      const idx = this._getQuadrant(agent.x, agent.y);
      if (idx !== -1) { this.children[idx].insert(agent); return; }
    }
    this.agents.push(agent);
    if (this.agents.length > this.maxAgents && this.depth < this.maxDepth && !this.children) {
      this.split();
      const remaining = [];
      for (const a of this.agents) {
        const idx = this._getQuadrant(a.x, a.y);
        if (idx !== -1) this.children[idx].insert(a);
        else remaining.push(a);
      }
      this.agents = remaining;
    }
  }

  _getQuadrant(x, y) {
    const { x: bx, y: by, w, h } = this.bounds;
    const mx = bx + w / 2, my = by + h / 2;
    if (x < bx || x >= bx + w || y < by || y >= by + h) return -1;
    const left = x < mx, top = y < my;
    if (left && top) return 0;
    if (!left && top) return 1;
    if (left && !top) return 2;
    return 3;
  }

  query(range, result = []) {
    if (!this._intersects(range)) return result;
    for (const a of this.agents) {
      if (a.x >= range.x && a.x <= range.x + range.w && a.y >= range.y && a.y <= range.y + range.h)
        result.push(a);
    }
    if (this.children) {
      for (const child of this.children) child.query(range, result);
    }
    return result;
  }

  _intersects(range) {
    const b = this.bounds;
    return !(range.x > b.x + b.w || range.x + range.w < b.x || range.y > b.y + b.h || range.y + range.h < b.y);
  }
}

const AGENT_STATES = { Idle: 0, Walk: 1, Run: 2, Flee: 3, Seek: 4, Attack: 5, Wander: 6, Dead: 7 };
const STATE_NAMES = ['Idle', 'Walk', 'Run', 'Flee', 'Seek', 'Attack', 'Wander', 'Dead'];

const STATE_TRANSITIONS = {
  Idle: ['Walk', 'Flee', 'Seek', 'Wander', 'Dead'],
  Walk: ['Idle', 'Run', 'Flee', 'Seek', 'Attack', 'Wander', 'Dead'],
  Run: ['Idle', 'Walk', 'Flee', 'Dead'],
  Flee: ['Idle', 'Walk', 'Run', 'Dead'],
  Seek: ['Idle', 'Walk', 'Attack', 'Dead'],
  Attack: ['Idle', 'Walk', 'Flee', 'Dead'],
  Wander: ['Idle', 'Walk', 'Seek', 'Dead'],
  Dead: ['Idle']
};

const STATE_DURATIONS = {
  Idle: [1, 4], Walk: [2, 8], Run: [1, 4], Flee: [2, 6],
  Seek: [3, 10], Attack: [1, 3], Wander: [3, 12], Dead: [999, 999]
};

class Agent {
  constructor(x, y, z = 0) {
    this.x = x; this.y = y; this.z = z;
    this.vx = 0; this.vy = 0; this.vz = 0;
    this.dvx = 0; this.dvy = 0; this.dvz = 0;
    this.radius = 0.3 + Math.random() * 0.2;
    this.mass = 1;
    this.maxSpeed = 3 + Math.random() * 2;
    this.maxForce = 10;
    this.maxAccel = 8;
    this.state = 'Idle';
    this.stateTimer = 0;
    this.stateDuration = STATE_DURATIONS[this.state][0] + Math.random() * (STATE_DURATIONS[this.state][1] - STATE_DURATIONS[this.state][0]);
    this.targetX = 0; this.targetY = 0;
    this.path = [];
    this.pathIndex = 0;
    this.wanderAngle = Math.random() * Math.PI * 2;
    this.wanderRadius = 2;
    this.wanderDistance = 5;
    this.wanderJitter = 0.5;
    this.color = this._randomColor();
    this.alive = true;
    this.formationOffset = null;
    this.slopeLimit = 0.8;
    this.groundHeight = 0;
    this.lookAhead = 3;
    this.avoidanceRadius = 1.5;
    this.neighborRadius = 5;
    this.separationRadius = 1;
    this.separationWeight = 0.5;
    this.alignmentWeight = 0.3;
    this.cohesionWeight = 0.2;
  }

  _randomColor() {
    const hue = Math.random() * 360;
    return `hsl(${hue}, 70%, 55%)`;
  }

  get speed() { return Math.sqrt(this.vx * this.vx + this.vy * this.vy + this.vz * this.vz); }

  setState(newState) {
    if (!STATE_TRANSITIONS[this.state].includes(newState)) return false;
    this.state = newState;
    const d = STATE_DURATIONS[newState];
    this.stateDuration = d[0] + Math.random() * (d[1] - d[0]);
    this.stateTimer = 0;
    return true;
  }

  updateState(dt) {
    this.stateTimer += dt;
    if (this.stateTimer >= this.stateDuration && this.state !== 'Dead') {
      const choices = STATE_TRANSITIONS[this.state].filter(s => s !== 'Dead');
      this.setState(choices[Math.floor(Math.random() * choices.length)]);
    }
  }
}

class MinHeap {
  constructor() { this.heap = []; }
  push(node, priority) { this.heap.push({ node, priority }); this._bubbleUp(this.heap.length - 1); }
  pop() {
    if (this.heap.length === 1) return this.heap.pop();
    const top = this.heap[0];
    this.heap[0] = this.heap.pop();
    this._sinkDown(0);
    return top;
  }
  isEmpty() { return this.heap.length === 0; }
  _bubbleUp(i) {
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (this.heap[i].priority >= this.heap[p].priority) break;
      [this.heap[i], this.heap[p]] = [this.heap[p], this.heap[i]];
      i = p;
    }
  }
  _sinkDown(i) {
    const n = this.heap.length;
    while (true) {
      let smallest = i;
      const l = 2 * i + 1, r = 2 * i + 2;
      if (l < n && this.heap[l].priority < this.heap[smallest].priority) smallest = l;
      if (r < n && this.heap[r].priority < this.heap[smallest].priority) smallest = r;
      if (smallest === i) break;
      [this.heap[i], this.heap[smallest]] = [this.heap[smallest], this.heap[i]];
      i = smallest;
    }
  }
}

class SpatialHash {
  constructor(cellSize = 2) {
    this.cellSize = cellSize;
    this.cells = new Map();
  }

  clear() { this.cells.clear(); }

  _key(x, y) {
    const cx = Math.floor(x / this.cellSize);
    const cy = Math.floor(y / this.cellSize);
    return `${cx},${cy}`;
  }

  insert(agent) {
    const k = this._key(agent.x, agent.y);
    if (!this.cells.has(k)) this.cells.set(k, []);
    this.cells.get(k).push(agent);
  }

  query(x, y, radius, result = []) {
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCy = Math.floor((y - radius) / this.cellSize);
    const maxCy = Math.floor((y + radius) / this.cellSize);
    const r2 = radius * radius;
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cy = minCy; cy <= maxCy; cy++) {
        const cell = this.cells.get(`${cx},${cy}`);
        if (cell) {
          for (const a of cell) {
            const dx = a.x - x, dy = a.y - y;
            if (dx * dx + dy * dy <= r2) result.push(a);
          }
        }
      }
    }
    return result;
  }
}

const dirs = [[0, -1], [0, 1], [-1, 0], [1, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]];
const dirCosts = [1, 1, 1, 1, 1.414, 1.414, 1.414, 1.414];

class VENGIANCE_Crowd {
  constructor(options = {}) {
    this.agents = [];
    this.width = options.width || 100;
    this.height = options.height || 100;
    this.gridSize = options.gridSize || 1;
    this.obstacles = options.obstacles || [];
    this.terrain = options.terrain || null;
    this.quadtree = new Quadtree({ x: 0, y: 0, w: this.width, h: this.height });
    this.spatialHash = new SpatialHash(2);
    this.gridCols = Math.ceil(this.width / this.gridSize);
    this.gridRows = Math.ceil(this.height / this.gridSize);
    this.navGrid = [];
    this.spawners = [];
    this.formations = {};
    this.elapsed = 0;
    this.debug = { neighbors: false, paths: false, velocityObstacles: false };
    this._buildNavGrid();
  }

  _buildNavGrid() {
    this.navGrid = [];
    for (let y = 0; y < this.gridRows; y++) {
      this.navGrid[y] = [];
      for (let x = 0; x < this.gridCols; x++) this.navGrid[y][x] = 1;
    }
    for (const obs of this.obstacles) {
      const gx = Math.floor(obs.x / this.gridSize);
      const gy = Math.floor(obs.y / this.gridSize);
      const gw = Math.ceil((obs.w || 1) / this.gridSize);
      const gh = Math.ceil((obs.h || 1) / this.gridSize);
      for (let dy = 0; dy < gh; dy++) {
        for (let dx = 0; dx < gw; dx++) {
          const cx = gx + dx, cy = gy + dy;
          if (cx >= 0 && cx < this.gridCols && cy >= 0 && cy < this.gridRows)
            this.navGrid[cy][cx] = 0;
        }
      }
    }
  }

  addAgent(x, y, z = 0) {
    const a = new Agent(x, y, z);
    this.agents.push(a);
    return a;
  }

  removeAgent(agent) {
    const idx = this.agents.indexOf(agent);
    if (idx !== -1) this.agents.splice(idx, 1);
  }

  getAgents() {
    return this.agents.map(a => ({
      x: a.x, y: a.y, z: a.z,
      vx: a.vx, vy: a.vy, vz: a.vz,
      state: a.state,
      color: a.color,
      radius: a.radius,
      alive: a.alive
    }));
  }

  addSpawner(x, y, radius, rate, maxAgents) {
    this.spawners.push({ x, y, radius, rate: rate || 2, maxAgents: maxAgents || 50, timer: 0, count: 0 });
  }

  removeSpawner(x, y) {
    this.spawners = this.spawners.filter(s => s.x !== x || s.y !== y);
  }

  addObstacle(x, y, w, h) {
    this.obstacles.push({ x, y, w, h });
    this._buildNavGrid();
  }

  removeObstacle(x, y) {
    this.obstacles = this.obstacles.filter(o => o.x !== x || o.y !== y);
    this._buildNavGrid();
  }

  setTerrain(terrainObj) {
    this.terrain = terrainObj;
  }

  addFormation(name, type, count) {
    this.formations[name] = { type, positions: this._generateFormation(type, count) };
  }

  _generateFormation(type, count) {
    const positions = [];
    switch (type) {
      case 'line':
        for (let i = 0; i < count; i++) positions.push({ ox: i * 1.5, oy: 0 });
        break;
      case 'column':
        for (let i = 0; i < count; i++) positions.push({ ox: 0, oy: i * 1.5 });
        break;
      case 'square': {
        const side = Math.ceil(Math.sqrt(count));
        for (let i = 0; i < count; i++)
          positions.push({ ox: (i % side) * 1.5 - (side * 1.5) / 2, oy: Math.floor(i / side) * 1.5 - (side * 1.5) / 2 });
        break;
      }
      case 'circle':
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2;
          positions.push({ ox: Math.cos(ang) * count * 0.3, oy: Math.sin(ang) * count * 0.3 });
        }
        break;
      case 'V': {
        const half = Math.floor(count / 2);
        for (let i = 0; i < count; i++) {
          const side = i < half ? -1 : 1;
          const idx = i < half ? i : i - half;
          positions.push({ ox: idx * 1.2, oy: side * (idx + 1) * 0.8 });
        }
        break;
      }
      case 'arrow':
        for (let i = 0; i < count; i++) {
          const row = Math.floor(i / 3);
          const col = i % 3;
          positions.push({ ox: row * 1.5, oy: (col - 1) * 1.2 });
        }
        break;
      case 'wedge':
        for (let i = 0; i < count; i++) {
          const row = Math.floor(i / 5);
          const col = i % 5;
          positions.push({ ox: row * 1.5, oy: (col - 2) * (0.5 + row * 0.3) });
        }
        break;
      default:
        for (let i = 0; i < count; i++) positions.push({ ox: 0, oy: 0 });
    }
    return positions;
  }

  assignFormation(agents, formationName, leaderX, leaderY) {
    const f = this.formations[formationName];
    if (!f) return;
    const count = Math.min(agents.length, f.positions.length);
    const angle = Math.atan2(leaderY - agents[0].y, leaderX - agents[0].x);
    const cos = Math.cos(angle), sin = Math.sin(angle);
    for (let i = 0; i < count; i++) {
      const off = f.positions[i];
      agents[i].formationOffset = { dx: off.ox * cos - off.oy * sin, dy: off.ox * sin + off.oy * cos };
    }
  }

  releaseFormation(agents) {
    for (const a of agents) a.formationOffset = null;
  }

  setDebug(flags) {
    if (typeof flags === 'object') Object.assign(this.debug, flags);
    else this.debug = { neighbors: !!flags, paths: !!flags, velocityObstacles: !!flags };
  }

  getStats() {
    const counts = {};
    for (const n of STATE_NAMES) counts[n] = 0;
    for (const a of this.agents) counts[a.state] = (counts[a.state] || 0) + 1;
    return { total: this.agents.length, states: counts, spawners: this.spawners.length };
  }

  setAgentTarget(agent, tx, ty) {
    agent.targetX = tx;
    agent.targetY = ty;
    agent.path = this._findPath(agent.x, agent.y, tx, ty);
    agent.pathIndex = 0;
    if (agent.path.length > 0) agent.setState('Walk');
  }

  findPath(sx, sy, ex, ey) {
    return this._findPath(sx, sy, ex, ey);
  }

  _findPath(sx, sy, ex, ey) {
    const gsx = Math.floor(sx / this.gridSize);
    const gsy = Math.floor(sy / this.gridSize);
    const gex = Math.floor(ex / this.gridSize);
    const gey = Math.floor(ey / this.gridSize);
    if (gsx < 0 || gsx >= this.gridCols || gsy < 0 || gsy >= this.gridRows) return [];
    if (gex < 0 || gex >= this.gridCols || gey < 0 || gey >= this.gridRows) return [];
    if (this.navGrid[gsy][gsx] === 0 || this.navGrid[gey][gex] === 0) return [];

    const open = new MinHeap();
    const cameFrom = new Map();
    const gScore = new Map();
    const sk = `${gsx},${gsy}`, ek = `${gex},${gey}`;
    gScore.set(sk, 0);
    open.push(sk, 0);

    while (!open.isEmpty()) {
      const cur = open.pop().node;
      if (cur === ek) {
        const path = [];
        let c = ek;
        while (c) {
          const [px, py] = c.split(',').map(Number);
          path.unshift({ x: px * this.gridSize + this.gridSize / 2, y: py * this.gridSize + this.gridSize / 2 });
          c = cameFrom.get(c);
        }
        return path;
      }
      const [cx, cy] = cur.split(',').map(Number);
      for (let i = 0; i < 8; i++) {
        const nx = cx + dirs[i][0], ny = cy + dirs[i][1];
        if (nx < 0 || nx >= this.gridCols || ny < 0 || ny >= this.gridRows) continue;
        if (this.navGrid[ny][nx] === 0) continue;
        const nk = `${nx},${ny}`;
        const tentG = gScore.get(cur) + dirCosts[i];
        if (tentG < (gScore.get(nk) || Infinity)) {
          cameFrom.set(nk, cur);
          gScore.set(nk, tentG);
          open.push(nk, tentG + Math.abs(nx - gex) + Math.abs(ny - gey));
        }
      }
    }
    return [];
  }

  simulate(dt) {
    this.elapsed += dt;
    for (const s of this.spawners) {
      s.timer += dt;
      const interval = 1 / s.rate;
      while (s.timer >= interval && s.count < s.maxAgents) {
        s.timer -= interval;
        const ang = Math.random() * Math.PI * 2;
        const dist = Math.random() * s.radius;
        const a = this.addAgent(s.x + Math.cos(ang) * dist, s.y + Math.sin(ang) * dist);
        a.setState('Wander');
        s.count++;
      }
    }

    this.quadtree.clear();
    this.spatialHash.clear();
    for (const a of this.agents) {
      if (!a.alive) continue;
      this.quadtree.insert(a);
      this.spatialHash.insert(a);
    }

    for (const a of this.agents) {
      if (!a.alive) continue;
      this._updateAgent(a, dt);
    }

    for (let i = this.agents.length - 1; i >= 0; i--) {
      if (this.agents[i].state === 'Dead' && this.agents[i].stateTimer > 2) {
        this.agents.splice(i, 1);
      }
    }
  }

  _updateAgent(a, dt) {
    a.updateState(dt);
    if (a.state === 'Dead') {
      a.vx *= 0.9; a.vy *= 0.9; a.vz *= 0.9;
      a.x += a.vx * dt; a.y += a.vy * dt; a.z += a.vz * dt;
      return;
    }

    let fx = 0, fy = 0;

    switch (a.state) {
      case 'Idle':
        a.dvx *= 0.95; a.dvy *= 0.95; a.dvz *= 0.95;
        break;
      case 'Seek':
      case 'Attack': {
        const f = this._seek(a, a.targetX, a.targetY);
        fx += f.x; fy += f.y;
        break;
      }
      case 'Flee': {
        const f = this._flee(a, a.targetX, a.targetY);
        fx += f.x; fy += f.y;
        break;
      }
      case 'Wander': {
        const f = this._wander(a);
        fx += f.x; fy += f.y;
        break;
      }
      case 'Walk':
      case 'Run': {
        if (a.path && a.path.length > 0) {
          const f = this._pathFollow(a);
          fx += f.x; fy += f.y;
        } else {
          const f = this._wander(a);
          fx += f.x; fy += f.y;
        }
        break;
      }
    }

    if (a.formationOffset) {
      const leader = this.agents[0];
      if (leader && leader !== a) {
        const tx = leader.x + a.formationOffset.dx;
        const ty = leader.y + a.formationOffset.dy;
        const f = this._seek(a, tx, ty);
        fx += f.x * 2; fy += f.y * 2;
      }
    }

    const sep = this._separation(a);
    fx += sep.x * a.separationWeight;
    fy += sep.y * a.separationWeight;

    const ali = this._alignment(a);
    fx += ali.x * a.alignmentWeight;
    fy += ali.y * a.alignmentWeight;

    const coh = this._cohesion(a);
    fx += coh.x * a.cohesionWeight;
    fy += coh.y * a.cohesionWeight;

    const avoid = this._obstacleAvoidance(a);
    fx += avoid.x * 3; fy += avoid.y * 3;

    a.dvx += fx * dt;
    a.dvy += fy * dt;
    const accel = Math.sqrt(a.dvx * a.dvx + a.dvy * a.dvy);
    if (accel > a.maxAccel) {
      a.dvx = (a.dvx / accel) * a.maxAccel;
      a.dvy = (a.dvy / accel) * a.maxAccel;
    }

    const maxSpd = a.state === 'Run' ? a.maxSpeed * 1.8 : a.state === 'Flee' ? a.maxSpeed * 2 : a.maxSpeed;
    a.vx += a.dvx * dt;
    a.vy += a.dvy * dt;
    const spd = Math.sqrt(a.vx * a.vx + a.vy * a.vy);
    if (spd > maxSpd) { a.vx = (a.vx / spd) * maxSpd; a.vy = (a.vy / spd) * maxSpd; }
    if (spd < 0.001 && a.state !== 'Idle') { a.vx = 0; a.vy = 0; }

    this._applyRVO(a, dt);
    this._applyTerrainAdaptation(a);
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.z += a.vz * dt;
    this._enforceBounds(a);
  }

  _applyRVO(a, dt) {
    const neighbors = this.spatialHash.query(a.x, a.y, a.avoidanceRadius * 2, []);
    for (const b of neighbors) {
      if (b === a) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      const combinedR = a.radius + b.radius;
      if (dist < 0.01 || dist > combinedR * 3) continue;

      const nx = dx / dist, ny = dy / dist;
      const relVx = a.vx - b.vx, relVy = a.vy - b.vy;
      const relVn = relVx * nx + relVy * ny;

      if (relVn > 0) {
        const tc = (dist - combinedR) / relVn;
        if (tc > 0 && tc < 2) {
          const avoidance = (combinedR / dist) * 0.5;
          a.vx += nx * avoidance * a.maxSpeed * 0.5;
          a.vy += ny * avoidance * a.maxSpeed * 0.5;
        }
      }
    }
  }

  _applyTerrainAdaptation(a) {
    if (!this.terrain) return;
    const h = typeof this.terrain.getHeight === 'function' ? this.terrain.getHeight(a.x, a.y) : 0;
    const slope = typeof this.terrain.getSlope === 'function' ? this.terrain.getSlope(a.x, a.y) : 0;
    if (slope > a.slopeLimit) { a.vx *= 0.5; a.vy *= 0.5; }
    a.z += (h - a.z) * 0.1;
    a.groundHeight = h;
  }

  _enforceBounds(a) {
    const m = a.radius;
    if (a.x < m) { a.x = m; a.vx = Math.abs(a.vx) * 0.5; }
    if (a.x > this.width - m) { a.x = this.width - m; a.vx = -Math.abs(a.vx) * 0.5; }
    if (a.y < m) { a.y = m; a.vy = Math.abs(a.vy) * 0.5; }
    if (a.y > this.height - m) { a.y = this.height - m; a.vy = -Math.abs(a.vy) * 0.5; }
  }

  _seek(a, tx, ty) {
    const dx = tx - a.x, dy = ty - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.01) return { x: 0, y: 0 };
    return { x: (dx / d) * a.maxSpeed - a.vx, y: (dy / d) * a.maxSpeed - a.vy };
  }

  _flee(a, tx, ty) {
    const dx = a.x - tx, dy = a.y - ty;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.01) return { x: 0, y: 0 };
    return { x: (dx / d) * a.maxSpeed * 2 - a.vx, y: (dy / d) * a.maxSpeed * 2 - a.vy };
  }

  _arrival(a, tx, ty, slowingDist = 3) {
    const dx = tx - a.x, dy = ty - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.01) return { x: 0, y: 0 };
    const speed = d < slowingDist ? a.maxSpeed * (d / slowingDist) : a.maxSpeed;
    return { x: (dx / d) * speed - a.vx, y: (dy / d) * speed - a.vy };
  }

  _pursuit(a, target) {
    const dx = target.x - a.x, dy = target.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const t = d / (a.maxSpeed + 0.01);
    return this._seek(a, target.x + target.vx * t, target.y + target.vy * t);
  }

  _evasion(a, target) {
    const dx = target.x - a.x, dy = target.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    const t = d / (a.maxSpeed + 0.01);
    return this._flee(a, target.x + target.vx * t, target.y + target.vy * t);
  }

  _wander(a) {
    a.wanderAngle += (Math.random() - 0.5) * a.wanderJitter;
    const spd = a.speed || 1;
    const fwdX = a.vx / spd, fwdY = a.vy / spd;
    const cx = Math.cos(a.wanderAngle) * a.wanderRadius;
    const cy = Math.sin(a.wanderAngle) * a.wanderRadius;
    const dx = fwdX * a.wanderDistance + cx;
    const dy = fwdY * a.wanderDistance + cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < 0.01) return { x: 0, y: 0 };
    return { x: (dx / d) * a.maxSpeed - a.vx, y: (dy / d) * a.maxSpeed - a.vy };
  }

  _pathFollow(a) {
    if (!a.path || a.path.length === 0) return { x: 0, y: 0 };
    let target = a.path[a.pathIndex];
    const dx = target.x - a.x, dy = target.y - a.y;
    const d = Math.sqrt(dx * dx + dy * dy);
    if (d < a.lookAhead) {
      a.pathIndex = Math.min(a.pathIndex + 1, a.path.length - 1);
      target = a.path[a.pathIndex];
    }
    return this._arrival(a, target.x, target.y);
  }

  _obstacleAvoidance(a) {
    let fx = 0, fy = 0;
    const spd = a.speed || 0.01;
    const lookAhead = spd * 2 + 2;
    const fwdX = a.vx / spd, fwdY = a.vy / spd;
    const aheadX = a.x + fwdX * lookAhead, aheadY = a.y + fwdY * lookAhead;

    for (const obs of this.obstacles) {
      const cx = obs.x + (obs.w || 1) / 2, cy = obs.y + (obs.h || 1) / 2;
      const hw = (obs.w || 1) / 2 + a.radius, hh = (obs.h || 1) / 2 + a.radius;
      const dx = aheadX - cx, dy = aheadY - cy;
      if (Math.abs(dx) < hw && Math.abs(dy) < hh) {
        const ox = hw - Math.abs(dx), oy = hh - Math.abs(dy);
        if (ox < oy) fx = dx > 0 ? -ox : ox;
        else fy = dy > 0 ? -oy : oy;
      }
    }
    return { x: fx, y: fy };
  }

  _separation(a) {
    let fx = 0, fy = 0;
    const neighbors = this.spatialHash.query(a.x, a.y, a.separationRadius, []);
    for (const b of neighbors) {
      if (b === a) continue;
      const dx = a.x - b.x, dy = a.y - b.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < a.separationRadius && d > 0.01) {
        const s = (a.separationRadius - d) / a.separationRadius;
        fx += (dx / d) * s;
        fy += (dy / d) * s;
      }
    }
    return { x: fx, y: fy };
  }

  _alignment(a) {
    let fx = 0, fy = 0, count = 0;
    const neighbors = this.spatialHash.query(a.x, a.y, a.neighborRadius, []);
    for (const b of neighbors) {
      if (b === a) continue;
      fx += b.vx; fy += b.vy; count++;
    }
    if (count > 0) {
      const avgVx = fx / count, avgVy = fy / count;
      const spd = Math.sqrt(avgVx * avgVx + avgVy * avgVy);
      if (spd > 0.01) {
        const desired = a.state === 'Run' ? a.maxSpeed * 1.8 : a.maxSpeed;
        return { x: (avgVx / spd) * desired - a.vx, y: (avgVy / spd) * desired - a.vy };
      }
    }
    return { x: 0, y: 0 };
  }

  _cohesion(a) {
    let cx = 0, cy = 0, count = 0;
    const neighbors = this.spatialHash.query(a.x, a.y, a.neighborRadius, []);
    for (const b of neighbors) {
      if (b === a) continue;
      cx += b.x; cy += b.y; count++;
    }
    if (count > 0) {
      cx /= count; cy /= count;
      const dx = cx - a.x, dy = cy - a.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d > 0.01) return { x: (dx / d) * a.maxSpeed * 0.5 - a.vx, y: (dy / d) * a.maxSpeed * 0.5 - a.vy };
    }
    return { x: 0, y: 0 };
  }

  renderDebug(ctx, cameraX = 0, cameraY = 0, scale = 1) {
    if (this.debug.neighbors) {
      ctx.strokeStyle = 'rgba(0, 255, 100, 0.12)';
      ctx.lineWidth = 1;
      for (const a of this.agents) {
        ctx.beginPath();
        ctx.arc((a.x - cameraX) * scale, (a.y - cameraY) * scale, a.neighborRadius * scale, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    if (this.debug.paths) {
      ctx.strokeStyle = 'rgba(100, 200, 255, 0.25)';
      ctx.lineWidth = 1;
      for (const a of this.agents) {
        if (a.path && a.path.length > 1) {
          ctx.beginPath();
          ctx.moveTo((a.path[0].x - cameraX) * scale, (a.path[0].y - cameraY) * scale);
          for (let i = 1; i < a.path.length; i++)
            ctx.lineTo((a.path[i].x - cameraX) * scale, (a.path[i].y - cameraY) * scale);
          ctx.stroke();
        }
      }
    }
    if (this.debug.velocityObstacles) {
      ctx.fillStyle = 'rgba(255, 50, 50, 0.06)';
      for (const a of this.agents) {
        ctx.beginPath();
        ctx.arc((a.x - cameraX) * scale, (a.y - cameraY) * scale, (a.avoidanceRadius * 2 + 0.5) * scale, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  render(ctx, cameraX = 0, cameraY = 0, scale = 1) {
    for (const a of this.agents) {
      const sx = (a.x - cameraX) * scale, sy = (a.y - cameraY) * scale;
      const r = Math.max(a.radius * scale, 2);
      ctx.fillStyle = a.alive ? a.color : '#666';
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      const spd = a.speed;
      if (spd > 0.1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.5)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (a.vx / spd) * r * 1.8, sy + (a.vy / spd) * r * 1.8);
        ctx.stroke();
      }

      if (a.state === 'Dead') {
        ctx.strokeStyle = 'rgba(255,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sx - r, sy - r);
        ctx.lineTo(sx + r, sy + r);
        ctx.moveTo(sx + r, sy - r);
        ctx.lineTo(sx - r, sy + r);
        ctx.stroke();
      }
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VENGIANCE_Crowd, Agent, Quadtree, SpatialHash, AGENT_STATES, STATE_NAMES };
}
