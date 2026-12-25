let _nextId = 0;
function uid() { return `node_${++_nextId}`; }

const HANDLERS = {
  denoise: async (ctx, params) => {
    const strength = params.strength ?? 0.5;
    return { applied: 'denoise', strength, input: ctx.currentInput };
  },
  scene_detect: async (ctx, params) => {
    const threshold = params.threshold ?? 0.3;
    return { applied: 'scene_detect', threshold, scenes: [], input: ctx.currentInput };
  },
  trim: async (ctx, params) => {
    const { start = 0, end = 0 } = params;
    return { applied: 'trim', start, end, input: ctx.currentInput };
  },
  intro: async (ctx, params) => {
    const { duration = 3, style = 'fade_in' } = params;
    return { applied: 'intro', duration, style, input: ctx.currentInput };
  },
  climax: async (ctx, params) => {
    const { intensity = 0.8, effect = 'zoom_pan' } = params;
    return { applied: 'climax', intensity, effect, input: ctx.currentInput };
  },
  outro: async (ctx, params) => {
    const { duration = 3, style = 'fade_out' } = params;
    return { applied: 'outro', duration, style, input: ctx.currentInput };
  },
  color_grade: async (ctx, params) => {
    const { lut = 'default', saturation = 1.0, contrast = 1.0 } = params;
    return { applied: 'color_grade', lut, saturation, contrast, input: ctx.currentInput };
  },
  audio_mix: async (ctx, params) => {
    const { volume = 1.0, bgTrack = null } = params;
    return { applied: 'audio_mix', volume, bgTrack, input: ctx.currentInput };
  },
  composite: async (ctx, params) => {
    const { mode = 'normal', layers = [] } = params;
    return { applied: 'composite', mode, layers, input: ctx.currentInput };
  },
  render: async (ctx, params) => {
    const { format = 'mp4', quality = 'high', resolution = '1080p' } = params;
    return { applied: 'render', format, quality, resolution, input: ctx.currentInput };
  },
  export: async (ctx, params) => {
    const { destination = './output', format = 'mp4', metadata = {} } = params;
    return { applied: 'export', destination, format, metadata, input: ctx.currentInput };
  },
};

export class PipelineGraph {
  constructor() {
    this.nodes = new Map();
    this.edges = [];
  }

  addNode(type, params = {}) {
    if (!HANDLERS[type]) throw new Error(`Unknown node type: ${type}`);
    const id = uid();
    this.nodes.set(id, { id, type, params, inputs: new Map(), outputs: new Map() });
    return id;
  }

  connect(fromId, toId, fromPort = 'output', toPort = 'input') {
    const fromNode = this.nodes.get(fromId);
    const toNode = this.nodes.get(toId);
    if (!fromNode) throw new Error(`Source node ${fromId} not found`);
    if (!toNode) throw new Error(`Target node ${toId} not found`);

    fromNode.outputs.set(fromPort, { nodeId: toId, port: toPort });
    toNode.inputs.set(toPort, { nodeId: fromId, port: fromPort });
    this.edges.push({ fromId, toId, fromPort, toPort });
  }

  getTopologicalOrder() {
    const inDegree = new Map();
    for (const id of this.nodes.keys()) inDegree.set(id, 0);

    for (const edge of this.edges) {
      inDegree.set(edge.toId, (inDegree.get(edge.toId) || 0) + 1);
    }

    const queue = [];
    for (const [id, deg] of inDegree) {
      if (deg === 0) queue.push(id);
    }

    const order = [];
    while (queue.length) {
      const id = queue.shift();
      order.push(id);
      const node = this.nodes.get(id);
      for (const [port, conn] of node.outputs) {
        const nextDeg = inDegree.get(conn.nodeId) - 1;
        inDegree.set(conn.nodeId, nextDeg);
        if (nextDeg === 0) queue.push(conn.nodeId);
      }
    }

    if (order.length !== this.nodes.size) {
      throw new Error('Graph contains a cycle — topological sort failed');
    }

    return order;
  }

  async execute(context = {}) {
    const order = this.getTopologicalOrder();
    const results = new Map();
    const ancestors = this._buildAncestorMap();

    for (const id of order) {
      const node = this.nodes.get(id);
      const deps = ancestors.get(id) || [];

      const nodeCtx = {
        ...context,
        currentInput: context.input,
        results: Object.fromEntries(results),
        dependencies: deps.map(d => results.get(d)).filter(Boolean),
      };

      const handler = HANDLERS[node.type];
      const result = await handler(nodeCtx, { ...node.params });
      results.set(id, result);
    }

    const lastId = order[order.length - 1];
    return lastId ? results.get(lastId) : null;
  }

  async executeParallel(context = {}) {
    const order = this.getTopologicalOrder();
    const results = new Map();
    const ancestors = this._buildAncestorMap();
    const levels = this._buildLevels(order, ancestors);
    const blocked = new Set();

    for (const level of levels) {
      const tasks = level.filter(id => !blocked.has(id)).map(async (id) => {
        const node = this.nodes.get(id);
        const deps = ancestors.get(id) || [];
        const ready = deps.every(d => results.has(d));
        if (!ready) { blocked.add(id); return; }

        const nodeCtx = {
          ...context,
          currentInput: context.input,
          results: Object.fromEntries(results),
          dependencies: deps.map(d => results.get(d)).filter(Boolean),
        };

        const handler = HANDLERS[node.type];
        const result = await handler(nodeCtx, { ...node.params });
        results.set(id, result);
      });

      await Promise.all(tasks);
    }

    const lastId = order[order.length - 1];
    return lastId ? results.get(lastId) : null;
  }

  _buildAncestorMap() {
    const map = new Map();
    for (const [id] of this.nodes) map.set(id, []);
    for (const edge of this.edges) {
      map.get(edge.toId).push(edge.fromId);
    }
    return map;
  }

  _buildLevels(order, ancestors) {
    const levelOf = new Map();
    const levels = [];

    for (const id of order) {
      const deps = ancestors.get(id) || [];
      let maxLevel = 0;
      for (const dep of deps) {
        const l = levelOf.get(dep) ?? 0;
        if (l >= maxLevel) maxLevel = l + 1;
      }
      levelOf.set(id, maxLevel);
      if (!levels[maxLevel]) levels[maxLevel] = [];
      levels[maxLevel].push(id);
    }

    return levels;
  }
}

export function createPipeline(operations) {
  const graph = new PipelineGraph();
  const nodeMap = new Map();

  for (const [index, op] of operations.entries()) {
    if (!op.type) throw new Error(`Operation at index ${index} missing type`);
    const id = graph.addNode(op.type, op.params || {});
    nodeMap.set(op.id || index, id);
  }

  for (const [index, op] of operations.entries()) {
    const fromId = nodeMap.get(op.id || index);
    if (op.dependsOn) {
      for (const dep of op.dependsOn) {
        const toId = nodeMap.get(dep);
        if (toId) graph.connect(toId, fromId);
      }
    }
    if (op.connections) {
      for (const conn of op.connections) {
        const targetId = nodeMap.get(conn.to);
        if (targetId) {
          graph.connect(fromId, targetId, conn.fromPort || 'output', conn.toPort || 'input');
        }
      }
    }
  }

  return graph;
}

export function validateGraph(graph) {
  const errors = [];

  if (!graph || !(graph instanceof PipelineGraph)) {
    errors.push('Graph must be a PipelineGraph instance');
    return errors;
  }

  if (graph.nodes.size === 0) {
    errors.push('Graph has no nodes');
    return errors;
  }

  for (const [id, node] of graph.nodes) {
    if (!HANDLERS[node.type]) {
      errors.push(`Node ${id}: unknown type "${node.type}"`);
    }
    if (!node.params || typeof node.params !== 'object') {
      errors.push(`Node ${id}: params must be an object`);
    }
  }

  const edgeSet = new Set();
  for (const edge of graph.edges) {
    const key = `${edge.fromId}->${edge.toId}:${edge.fromPort}->${edge.toPort}`;
    if (edgeSet.has(key)) errors.push(`Duplicate edge: ${key}`);
    edgeSet.add(key);

    if (!graph.nodes.has(edge.fromId)) {
      errors.push(`Edge source ${edge.fromId} does not exist`);
    }
    if (!graph.nodes.has(edge.toId)) {
      errors.push(`Edge target ${edge.toId} does not exist`);
    }
  }

  try {
    graph.getTopologicalOrder();
  } catch (e) {
    errors.push(e.message);
  }

  return errors;
}
