/**
 * VENGIANCE Node Graph — generic DAG engine for node editors
 *
 * Directed acyclic graph with typed nodes, edge-based connections,
 * topological evaluation, cycle detection, change propagation,
 * serialization, and deep cloning.
 */

let _nextId = 1;
function uid() { return `ng_${_nextId++}`; }

// ────────────────────────────────────────────────────────────────────
//  GraphEdge
// ────────────────────────────────────────────────────────────────────

export class GraphEdge {
  /**
   * @param {{nodeId:string, output:string}} from
   * @param {{nodeId:string, input:string}} to
   */
  constructor(from, to) {
    this.from = { nodeId: from.nodeId, output: from.output };
    this.to = { nodeId: to.nodeId, input: to.input };
  }

  key() {
    return `${this.from.nodeId}:${this.from.output}->${this.to.nodeId}:${this.to.input}`;
  }

  clone() {
    return new GraphEdge(this.from, this.to);
  }

  toJSON() {
    return { from: { ...this.from }, to: { ...this.to } };
  }

  static fromJSON(json) {
    return new GraphEdge(json.from, json.to);
  }
}

// ────────────────────────────────────────────────────────────────────
//  GraphNode
// ────────────────────────────────────────────────────────────────────

export class GraphNode {
  /**
   * @param {string} type      — node type identifier (e.g. "Add", "MaterialOutput")
   * @param {object} params    — type-specific parameter bag
   * @param {[number,number]} position — editor canvas position [x, y]
   * @param {{name:string, type:string}[]} inputs
   * @param {{name:string, type:string}[]} outputs
   */
  constructor(type, params = {}, position = [0, 0], inputs = [], outputs = []) {
    this.id = uid();
    this.type = type;
    this.params = { ...params };
    this.position = [...position];
    this.inputs = inputs.map(p => ({ name: p.name, type: p.type }));
    this.outputs = outputs.map(p => ({ name: p.name, type: p.type }));

    /** Cached evaluation result — cleared on dirty */
    this._cache = undefined;
    this._dirty = true;
  }

  clone() {
    const c = new GraphNode(this.type, this.params, this.position, this.inputs, this.outputs);
    c.id = this.id;
    c._dirty = this._dirty;
    return c;
  }

  toJSON() {
    return {
      id: this.id,
      type: this.type,
      params: this.params,
      position: this.position,
      inputs: this.inputs.map(p => ({ ...p })),
      outputs: this.outputs.map(p => ({ ...p })),
    };
  }

  static fromJSON(json) {
    const n = new GraphNode(json.type, json.params, json.position, json.inputs, json.outputs);
    n.id = json.id;
    return n;
  }
}

// ────────────────────────────────────────────────────────────────────
//  NodeGraph
// ────────────────────────────────────────────────────────────────────

export class NodeGraph {
  /**
   * @param {Map<string, function(node:GraphNode, context:object, getInput:Function):object>} [typeRegistry]
   *   Maps node type names to evaluate functions. If omitted, nodes must carry
   *   their own evaluate method.
   */
  constructor(typeRegistry) {
    /** @type {Map<string, GraphNode>} */
    this.nodes = new Map();
    /** @type {GraphEdge[]} */
    this.edges = [];
    /** @type {Map<string, GraphNode>} — input-name → source node for quick lookup */
    this._inputMap = new Map();
    /** @type {Map<string, function>} — type name → evaluate function */
    this.typeRegistry = typeRegistry || new Map();
  }

  // ── Node CRUD ──────────────────────────────────────────────────────

  /**
   * Register a new node in the graph.
   * @returns {GraphNode}
   */
  addNode(type, params, position, inputs = [], outputs = []) {
    const node = new GraphNode(type, params, position, inputs, outputs);
    this.nodes.set(node.id, node);
    return node;
  }

  removeNode(id) {
    const node = this.nodes.get(id);
    if (!node) return;
    this.edges = this.edges.filter(e => {
      if (e.to.nodeId === id || e.from.nodeId === id) {
        this._inputMap.delete(e.to.input);
        return false;
      }
      return true;
    });
    this.nodes.delete(id);
    this._rebuildInputMap();
  }

  getNode(id) {
    return this.nodes.get(id) || null;
  }

  // ── Edge management ────────────────────────────────────────────────

  /**
   * Connect an output port of fromNode to an input port of toNode.
   * Validates types before connecting.
   * @returns {GraphEdge|null} the created edge or null on failure
   */
  connect(fromNode, fromOutput, toNode, topoInput) {
    if (typeof fromNode === 'string') fromNode = this.nodes.get(fromNode);
    if (typeof toNode === 'string') toNode = this.nodes.get(toNode);
    if (!fromNode || !toNode) return null;

    const outPort = fromNode.outputs.find(p => p.name === fromOutput);
    const inPort = toNode.inputs.find(p => p.name === topoInput);
    if (!outPort || !inPort) return null;

    if (!this._typesCompatible(outPort.type, inPort.type)) return null;

    // reject exact duplicate
    const existing = this.edges.find(e =>
      e.from.nodeId === fromNode.id && e.from.output === fromOutput &&
      e.to.nodeId === toNode.id && e.to.input === topoInput);
    if (existing) return null;

    // disconnect existing connection on this input
    this.disconnect(toNode.id, topoInput);

    const edge = new GraphEdge(
      { nodeId: fromNode.id, output: fromOutput },
      { nodeId: toNode.id, input: topoInput },
    );

    // pre-connect cycle check: temporarily add edge, run DFS, remove if cycle
    this.edges.push(edge);
    if (this.findCycles()) {
      this.edges.pop();
      return null;
    }

    this._inputMap.set(`${toNode.id}:${topoInput}`, fromNode);
    toNode._dirty = true;
    return edge;
  }

  disconnect(toNodeId, inputName) {
    const before = this.edges.length;
    this.edges = this.edges.filter(e => {
      if (e.to.nodeId === toNodeId && e.to.input === inputName) {
        return false;
      }
      return true;
    });
    if (this.edges.length < before) {
      this._rebuildInputMap();
      const node = this.nodes.get(toNodeId);
      if (node) node._dirty = true;
    }
  }

  getEdgesForNode(nodeId) {
    return this.edges.filter(e => e.from.nodeId === nodeId || e.to.nodeId === nodeId);
  }

  getInputSource(nodeId, inputName) {
    const key = `${nodeId}:${inputName}`;
    return this._inputMap.get(key) || null;
  }

  // ── Type compatibility ─────────────────────────────────────────────

  _typesCompatible(outputType, inputType) {
    if (outputType === inputType) return true;
    const sub = { float: ['int'], int: ['float'], vec2: ['float'], vec3: ['float'], vec4: ['float'] };
    if (sub[outputType] && sub[outputType].includes(inputType)) return true;
    if (sub[inputType] && sub[inputType].includes(outputType)) return true;
    return false;
  }

  // ── Cycle detection (DFS coloring) ─────────────────────────────────

  /**
   * Detect cycles in the graph using DFS white/gray/black coloring.
   * @returns {string[]|null} — cycle path if found, null otherwise
   */
  findCycles() {
    const WHITE = 0, GRAY = 1, BLACK = 2;
    const color = new Map();
    const parent = new Map();
    for (const id of this.nodes.keys()) {
      color.set(id, WHITE);
      parent.set(id, null);
    }

    for (const id of this.nodes.keys()) {
      if (color.get(id) !== WHITE) continue;
      const cycle = this._dfs(id, color, parent, WHITE, GRAY, BLACK);
      if (cycle) return cycle;
    }
    return null;
  }

  _dfs(startId, color, parent, WHITE, GRAY, BLACK) {
    const stack = [{ id: startId, edgeIdx: 0 }];
    color.set(startId, GRAY);

    while (stack.length > 0) {
      const frame = stack[stack.length - 1];
      const neighbors = this._getDownstreamIds(frame.id);

      if (frame.edgeIdx >= neighbors.length) {
        color.set(frame.id, BLACK);
        stack.pop();
        continue;
      }

      const nextId = neighbors[frame.edgeIdx];
      frame.edgeIdx++;

      if (color.get(nextId) === GRAY) {
        const cyclePath = [nextId];
        let cur = frame.id;
        while (cur !== nextId) {
          cyclePath.unshift(cur);
          cur = parent.get(cur);
          if (!cur) break;
        }
        cyclePath.unshift(nextId);
        return cyclePath;
      }

      if (color.get(nextId) === WHITE) {
        parent.set(nextId, frame.id);
        color.set(nextId, GRAY);
        stack.push({ id: nextId, edgeIdx: 0 });
      }
    }
    return null;
  }

  _getDownstreamIds(nodeId) {
    const result = [];
    for (const e of this.edges) {
      if (e.from.nodeId === nodeId) {
        result.push(e.to.nodeId);
      }
    }
    return result;
  }

  // ── Topological sort (Kahn's algorithm) ────────────────────────────

  /**
   * @returns {GraphNode[]} topologically ordered nodes (sources first)
   * @throws if graph has cycles
   */
  topoSort() {
    const inDeg = new Map();
    const adj = new Map();
    for (const id of this.nodes.keys()) {
      inDeg.set(id, 0);
      adj.set(id, []);
    }
    for (const e of this.edges) {
      inDeg.set(e.to.nodeId, (inDeg.get(e.to.nodeId) || 0) + 1);
      adj.get(e.from.nodeId).push(e.to.nodeId);
    }

    const queue = [];
    for (const [id, deg] of inDeg) {
      if (deg === 0) queue.push(id);
    }

    const sorted = [];
    while (queue.length > 0) {
      const id = queue.shift();
      sorted.push(this.nodes.get(id));
      for (const dep of adj.get(id)) {
        inDeg.set(dep, inDeg.get(dep) - 1);
        if (inDeg.get(dep) === 0) queue.push(dep);
      }
    }

    if (sorted.length !== this.nodes.size) {
      throw new Error('Cannot topologically sort graph with cycles');
    }
    return sorted;
  }

  // ── Change propagation ─────────────────────────────────────────────

  /**
   * Return all nodes that need re-evaluation after a change at changedId,
   * in topological order (downstream dependents only).
   * @param {string} changedId
   * @returns {GraphNode[]}
   */
  getDirtyNodes(changedId) {
    const visited = new Set();
    const queue = [changedId];
    const dirty = [];

    while (queue.length > 0) {
      const id = queue.shift();
      if (visited.has(id)) continue;
      visited.add(id);

      for (const e of this.edges) {
        if (e.from.nodeId === id) {
          const downstream = this.nodes.get(e.to.nodeId);
          if (downstream) {
            downstream._dirty = true;
            dirty.push(downstream);
            queue.push(e.to.nodeId);
          }
        }
      }
    }

    dirty.sort((a, b) => {
      const order = this.topoSort();
      const idxA = order.findIndex(n => n.id === a.id);
      const idxB = order.findIndex(n => n.id === b.id);
      return idxA - idxB;
    });

    return dirty;
  }

  /**
   * Mark a node and its downstream dependents as dirty.
   */
  markDirty(nodeId) {
    for (const n of this.getDirtyNodes(nodeId)) {
      n._dirty = true;
    }
    const node = this.nodes.get(nodeId);
    if (node) node._dirty = true;
  }

  // ── Evaluation ─────────────────────────────────────────────────────

  /**
   * Resolve the evaluate function for a node: checks typeRegistry first,
   * then falls back to node.evaluate if it exists.
   */
  _evalNode(node, context, getInput) {
    const fn = this.typeRegistry.get(node.type);
    if (fn) return fn(node, context, getInput);
    if (typeof node.evaluate === 'function') return node.evaluate(context, getInput);
    throw new Error(`No evaluator for node type "${node.type}" — register one via graph.typeRegistry.set()`);
  }

  /**
   * Evaluate the entire graph in topological order.
   * Each node's evaluate() method receives (context, getInputs).
   * @param {object} context — user-provided context passed to every node
   * @returns {Map<string, any>} — nodeId → evaluation result
   */
  evaluate(context = {}) {
    const sorted = this.topoSort();
    const results = new Map();

    const getInput = (nodeId, inputName) => {
      const edge = this.edges.find(e => e.to.nodeId === nodeId && e.to.input === inputName);
      if (!edge) return undefined;
      const upstream = results.get(edge.from.nodeId);
      if (upstream === undefined) return undefined;
      return upstream[edge.from.output] !== undefined ? upstream[edge.from.output] : upstream;
    };

    for (const node of sorted) {
      if (!node._dirty && node._cache !== undefined) {
        results.set(node.id, node._cache);
        continue;
      }

      const result = this._evalNode(node, context, getInput);
      node._cache = result;
      node._dirty = false;
      results.set(node.id, result);
    }

    return results;
  }

  /**
   * Evaluate only the changed node and its downstream dependents.
   * @param {string} changedId — the node that changed
   * @param {object} context
   * @returns {Map<string, any>} — results for affected nodes only
   */
  evaluatePartial(changedId, context = {}) {
    const dirty = this.getDirtyNodes(changedId);
    const results = new Map();

    const getInput = (nodeId, inputName) => {
      const edge = this.edges.find(e => e.to.nodeId === nodeId && e.to.input === inputName);
      if (!edge) return undefined;
      if (results.has(edge.from.nodeId)) {
        const upstream = results.get(edge.from.nodeId);
        return upstream[edge.from.output] !== undefined ? upstream[edge.from.output] : upstream;
      }
      const source = this.nodes.get(edge.from.nodeId);
      if (!source || source._cache === undefined) return undefined;
      return source._cache[edge.from.output] !== undefined ? source._cache[edge.from.output] : source._cache;
    };

    for (const node of dirty) {
      const result = this._evalNode(node, context, getInput);
      node._cache = result;
      node._dirty = false;
      results.set(node.id, result);
    }

    return results;
  }

  // ── Serialization ──────────────────────────────────────────────────

  toJSON() {
    return {
      nodes: Array.from(this.nodes.values()).map(n => n.toJSON()),
      edges: this.edges.map(e => e.toJSON()),
    };
  }

  serialize() {
    return JSON.stringify(this.toJSON());
  }

  static fromJSON(json, typeRegistry) {
    const g = new NodeGraph(typeRegistry);
    const data = typeof json === 'string' ? JSON.parse(json) : json;

    let maxId = 0;
    for (const nj of data.nodes) {
      const node = GraphNode.fromJSON(nj);
      g.nodes.set(node.id, node);
      const num = parseInt(node.id.replace('ng_', ''), 10);
      if (num > maxId) maxId = num;
    }
    for (const ej of data.edges) {
      g.edges.push(GraphEdge.fromJSON(ej));
    }
    g._rebuildInputMap();
    _nextId = Math.max(_nextId, maxId + 1);
    return g;
  }

  deserialize(json) {
    const restored = NodeGraph.fromJSON(json);
    this.nodes = restored.nodes;
    this.edges = restored.edges;
    this._inputMap = restored._inputMap;
    return this;
  }

  // ── Deep clone ─────────────────────────────────────────────────────

  clone() {
    const g = new NodeGraph(this.typeRegistry);
    for (const node of this.nodes.values()) {
      const c = node.clone();
      g.nodes.set(c.id, c);
    }
    for (const edge of this.edges) {
      g.edges.push(edge.clone());
    }
    g._rebuildInputMap();
    return g;
  }

  // ── Helpers ────────────────────────────────────────────────────────

  _rebuildInputMap() {
    this._inputMap.clear();
    for (const e of this.edges) {
      const sourceNode = this.nodes.get(e.from.nodeId);
      if (sourceNode) {
        this._inputMap.set(`${e.to.nodeId}:${e.to.input}`, sourceNode);
      }
    }
  }

  get nodeCount() { return this.nodes.size; }
  get edgeCount() { return this.edges.length; }

  /**
   * Get all root nodes (no incoming edges).
   */
  getRoots() {
    const hasIncoming = new Set(this.edges.map(e => e.to.nodeId));
    return Array.from(this.nodes.values()).filter(n => !hasIncoming.has(n.id));
  }

  /**
   * Get all leaf nodes (no outgoing edges).
   */
  getLeaves() {
    const hasOutgoing = new Set(this.edges.map(e => e.from.nodeId));
    return Array.from(this.nodes.values()).filter(n => !hasOutgoing.has(n.id));
  }

  /**
   * Clear all evaluation caches.
   */
  invalidateAll() {
    for (const node of this.nodes.values()) {
      node._dirty = true;
      node._cache = undefined;
    }
  }

  /**
   * Clear a specific node's cache.
   */
  invalidate(nodeId) {
    this.markDirty(nodeId);
    const node = this.nodes.get(nodeId);
    if (node) {
      node._cache = undefined;
    }
  }

  /**
   * Replace a node's type and params while preserving connections.
   * Disconnects ports that no longer exist on the new type.
   */
  replaceNodeType(nodeId, newType, newInputs, newOutputs, newParams = {}) {
    const node = this.nodes.get(nodeId);
    if (!node) return;

    this.edges = this.edges.filter(e => {
      if (e.to.nodeId === nodeId) {
        const stillExists = newInputs.some(p => p.name === e.to.input);
        if (!stillExists) {
          this._inputMap.delete(`${nodeId}:${e.to.input}`);
          return false;
        }
      }
      if (e.from.nodeId === nodeId) {
        const stillExists = newOutputs.some(p => p.name === e.from.output);
        return stillExists;
      }
      return true;
    });

    node.type = newType;
    node.inputs = newInputs.map(p => ({ ...p }));
    node.outputs = newOutputs.map(p => ({ ...p }));
    node.params = { ...newParams };
    node._dirty = true;
    node._cache = undefined;
  }
}
