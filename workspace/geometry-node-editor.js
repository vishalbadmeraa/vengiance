// Geometry Node Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateGeometryNodeEditorJS() {
  return `
// ============================================================================
// VENGIANCE Geometry Node Editor — SVG-based geometry nodes graph
// ============================================================================

(function () {
'use strict';

const PORT_COLORS = { value: '#94a3b8', vector: '#60a5fa', color: '#eab308', geometry: '#22c55e', integer: '#fb923c', boolean: '#a78bfa', string: '#f472b6' };
const PORT_RADIUS = 7;
const HEADER_H = 30;
const PAD = 14;
const ROW_H = 24;
const MIN_NODE_W = 190;

const GEOM_CATEGORIES = {
  input:     { color: '#22c55e', label: 'Input' },
  output:    { color: '#ef4444', label: 'Output' },
  math:      { color: '#3b82f6', label: 'Math' },
  vector:    { color: '#60a5fa', label: 'Vector' },
  color:     { color: '#eab308', label: 'Color' },
  texture:   { color: '#f97316', label: 'Texture' },
  utility:   { color: '#a855f7', label: 'Utility' },
  geometry:  { color: '#22c55e', label: 'Geometry' },
  primitive: { color: '#14b8a6', label: 'Primitive' },
  curve:     { color: '#8b5cf6', label: 'Curve' },
  mesh:      { color: '#ec4899', label: 'Mesh' },
  attribute: { color: '#06b6d4', label: 'Attribute' },
};

function port(name, type, def) { return { name, type, default: def }; }

const GEOM_NODES = {
  // ─── Input ──────────────────────────────────────────────────────────────
  'Group Input': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Geometry', 'geometry'), port('Value', 'value')]
  },
  'Group Output': {
    cat: 'output', color: '#ef4444',
    inputs: [port('Geometry', 'geometry'), port('Value', 'value')],
    outputs: []
  },
  'Position': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Position', 'vector')]
  },
  'Normal': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Normal', 'vector')]
  },
  'Index': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Index', 'integer')]
  },
  'Random Value': {
    cat: 'input', color: '#22c55e',
    inputs: [port('Min', 'value', 0), port('Max', 'value', 1), port('Seed', 'integer', 0)],
    outputs: [port('Value', 'value'), port('Integer', 'integer'), port('Vector', 'vector')],
    params: [{ name: 'Data Type', type: 'select', default: 'Float', options: ['Float', 'Integer', 'Vector'] }]
  },
  'Integer': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Integer', 'integer')],
    params: [{ name: 'Integer', type: 'int', default: 0, min: -10000, max: 10000 }]
  },
  'Float': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Float', 'value')],
    params: [{ name: 'Float', type: 'float', default: 0, min: -10000, max: 10000 }]
  },
  'Boolean': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Boolean', 'boolean')],
    params: [{ name: 'Boolean', type: 'bool', default: true }]
  },
  'String': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('String', 'string')],
    params: [{ name: 'String', type: 'string', default: '' }]
  },
  'Vector': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Vector', 'vector')],
    params: [{ name: 'Vector', type: 'vec3', default: [0, 0, 0] }]
  },
  'Color': {
    cat: 'input', color: '#22c55e',
    inputs: [],
    outputs: [port('Color', 'color')],
    params: [{ name: 'Color', type: 'color', default: [1, 0, 0] }]
  },

  // ─── Math ────────────────────────────────────────────────────────────────
  'Math': {
    cat: 'math', color: '#3b82f6',
    inputs: [port('Value 1', 'value', 0), port('Value 2', 'value', 0)],
    outputs: [port('Value', 'value')],
    params: [{ name: 'Operation', type: 'select', default: 'Add', options: [
      'Add', 'Subtract', 'Multiply', 'Divide', 'Power', 'Sqrt', 'Absolute',
      'Minimum', 'Maximum', 'Round', 'Floor', 'Ceil', 'Sine', 'Cosine',
      'Tangent', 'Arctan2', 'Arcsin', 'Snap', 'Wrap', 'Compare',
      'Multiply Add', 'Ping-pong', 'Smooth Min', 'Smooth Max'
    ]}]
  },

  // ─── Vector Math ─────────────────────────────────────────────────────────
  'Vector Math': {
    cat: 'vector', color: '#60a5fa',
    inputs: [port('Vector 1', 'vector', [0,0,0]), port('Vector 2', 'vector', [0,0,0]), port('Scale', 'value', 1)],
    outputs: [port('Vector', 'vector'), port('Value', 'value')],
    params: [{ name: 'Operation', type: 'select', default: 'Add', options: [
      'Add', 'Subtract', 'Multiply', 'Divide', 'Cross', 'Dot',
      'Normalize', 'Length', 'Scale', 'Reflect', 'Project', 'Faceforward'
    ]}]
  },
  'Map Range': {
    cat: 'math', color: '#3b82f6',
    inputs: [port('Value', 'value', 0), port('From Min', 'value', 0), port('From Max', 'value', 1), port('To Min', 'value', 0), port('To Max', 'value', 1)],
    outputs: [port('Result', 'value')],
    params: [{ name: 'Data Type', type: 'select', default: 'Float', options: ['Float', 'Integer', 'Vector'] }]
  },
  'Clamp': {
    cat: 'math', color: '#3b82f6',
    inputs: [port('Value', 'value', 0), port('Min', 'value', 0), port('Max', 'value', 1)],
    outputs: [port('Result', 'value')]
  },
  'Combine XYZ': {
    cat: 'vector', color: '#60a5fa',
    inputs: [port('X', 'value', 0), port('Y', 'value', 0), port('Z', 'value', 0)],
    outputs: [port('Vector', 'vector')]
  },
  'Separate XYZ': {
    cat: 'vector', color: '#60a5fa',
    inputs: [port('Vector', 'vector', [0,0,0])],
    outputs: [port('X', 'value'), port('Y', 'value'), port('Z', 'value')]
  },

  // ─── Texture ─────────────────────────────────────────────────────────────
  'Noise Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [port('Vector', 'vector', [0,0,0]), port('W', 'value', 0)],
    outputs: [port('Color', 'color'), port('Fac', 'value')],
    params: [
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 1000 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Roughness', type: 'float', default: 0.5, min: 0, max: 1 },
      { name: 'Distortion', type: 'float', default: 0, min: 0, max: 100 },
    ]
  },
  'Voronoi Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [port('Vector', 'vector', [0,0,0])],
    outputs: [port('Color', 'color'), port('Fac', 'value'), port('Intensity', 'value'), port('Cell', 'value')],
    params: [
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 1000 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Roughness', type: 'float', default: 0.5, min: 0, max: 1 },
    ]
  },
  'Wave Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [port('Vector', 'vector', [0,0,0])],
    outputs: [port('Color', 'color'), port('Fac', 'value')],
    params: [
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 100 },
      { name: 'Distortion', type: 'float', default: 0, min: 0, max: 100 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Phase Offset', type: 'float', default: 0, min: -100, max: 100 },
    ]
  },
  'Checker Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [port('Vector', 'vector', [0,0,0]), port('Color 1', 'color', [1,1,1]), port('Color 2', 'color', [0,0,0])],
    outputs: [port('Color', 'color'), port('Fac', 'value')],
    params: [{ name: 'Scale', type: 'float', default: 5, min: 0.1, max: 100 }]
  },
  'Gradient Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [port('Vector', 'vector', [0,0,0])],
    outputs: [port('Color', 'color'), port('Fac', 'value')],
    params: [{ name: 'Type', type: 'select', default: 'Linear', options: ['Linear', 'Quadratic', 'Easing', 'Diagonal', 'Radial'] }]
  },
  'Musgrave Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [port('Vector', 'vector', [0,0,0])],
    outputs: [port('Color', 'color'), port('Fac', 'value')],
    params: [
      { name: 'Type', type: 'select', default: 'Multifractal', options: ['Multifractal', 'fBM', 'Hybrid Multifractal', 'Ridged Multifractal', 'Hetero Terrain'] },
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 1000 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
    ]
  },

  // ─── Color ───────────────────────────────────────────────────────────────
  'Color Ramp': {
    cat: 'color', color: '#eab308',
    inputs: [port('Fac', 'value', 0.5)],
    outputs: [port('Color', 'color'), port('Alpha', 'value')],
    params: [{ name: 'Stops', type: 'stops', default: [{ pos: 0, color: [0,0,0,1] }, { pos: 1, color: [1,1,1,1] }] }]
  },
  'Mix': {
    cat: 'color', color: '#eab308',
    inputs: [port('A', 'value', 0.5), port('B', 'value', 0.5), port('Factor', 'value', 0.5)],
    outputs: [port('Result', 'value'), port('Color', 'color'), port('Vector', 'vector')],
    params: [{ name: 'Data Type', type: 'select', default: 'Float', options: ['Float', 'Color', 'Vector'] }, { name: 'Factor Mode', type: 'select', default: 'Uniform', options: ['Uniform', 'Non-Uniform'] }]
  },
  'RGB Curves': {
    cat: 'color', color: '#eab308',
    inputs: [port('Fac', 'value', 1), port('Color', 'color', [1,1,1])],
    outputs: [port('Color', 'color')]
  },

  // ─── Geometry ────────────────────────────────────────────────────────────
  'Set Position': {
    cat: 'geometry', color: '#22c55e',
    inputs: [port('Geometry', 'geometry'), port('Selection', 'boolean', true), port('Position', 'vector', [0,0,0]), port('Offset', 'vector', [0,0,0])],
    outputs: [port('Geometry', 'geometry')]
  },
  'Set Material': {
    cat: 'geometry', color: '#22c55e',
    inputs: [port('Geometry', 'geometry'), port('Selection', 'boolean', true), port('Material', 'value')],
    outputs: [port('Geometry', 'geometry')]
  },
  'Join Geometry': {
    cat: 'geometry', color: '#22c55e',
    inputs: [port('Geometry', 'geometry'), port('Geometry 2', 'geometry')],
    outputs: [port('Geometry', 'geometry')]
  },
  'Bounding Box': {
    cat: 'geometry', color: '#22c55e',
    inputs: [port('Geometry', 'geometry')],
    outputs: [port('Bounding Box', 'geometry'), port('Min', 'vector'), port('Max', 'vector')]
  },
  'Convex Hull': {
    cat: 'geometry', color: '#22c55e',
    inputs: [port('Geometry', 'geometry')],
    outputs: [port('Convex Hull', 'geometry')]
  },
  'Transform Geometry': {
    cat: 'geometry', color: '#22c55e',
    inputs: [port('Geometry', 'geometry'), port('Translation', 'vector', [0,0,0]), port('Rotation', 'vector', [0,0,0]), port('Scale', 'vector', [1,1,1])],
    outputs: [port('Geometry', 'geometry')]
  },
  'Mesh Boolean': {
    cat: 'mesh', color: '#ec4899',
    inputs: [port('Mesh 1', 'geometry'), port('Mesh 2', 'geometry')],
    outputs: [port('Mesh', 'geometry')],
    params: [{ name: 'Operation', type: 'select', default: 'Intersect', options: ['Intersect', 'Union', 'Difference'] }]
  },
  'Subdivision Surface': {
    cat: 'mesh', color: '#ec4899',
    inputs: [port('Geometry', 'geometry')],
    outputs: [port('Geometry', 'geometry')],
    params: [{ name: 'Level', type: 'int', default: 1, min: 1, max: 6 }]
  },
  'Extrude Mesh': {
    cat: 'mesh', color: '#ec4899',
    inputs: [port('Geometry', 'geometry'), port('Selection', 'boolean', true), port('Offset', 'vector', [0,0,1])],
    outputs: [port('Geometry', 'geometry'), port('Top', 'geometry'), port('Side', 'geometry')],
    params: [{ name: 'Offset Mode', type: 'select', default: 'Faces', options: ['Faces', 'Edges', 'Vertices'] }]
  },

  // ─── Primitives ──────────────────────────────────────────────────────────
  'Ico Sphere': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Radius', 'value', 1), port('Subdivisions', 'integer', 2)],
    outputs: [port('Mesh', 'geometry')]
  },
  'UV Sphere': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Radius', 'value', 1), port('Segments', 'integer', 32), port('Rings', 'integer', 16)],
    outputs: [port('Mesh', 'geometry')]
  },
  'Cube': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Size', 'vector', [1,1,1])],
    outputs: [port('Mesh', 'geometry')]
  },
  'Cylinder': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Radius', 'value', 1), port('Depth', 'value', 2), port('Vertices', 'integer', 32)],
    outputs: [port('Mesh', 'geometry')]
  },
  'Cone': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Radius Top', 'value', 0), port('Radius Bottom', 'value', 1), port('Depth', 'value', 2), port('Vertices', 'integer', 32)],
    outputs: [port('Mesh', 'geometry')]
  },
  'Grid': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Size X', 'value', 10), port('Size Y', 'value', 10), port('Vertices X', 'integer', 10), port('Vertices Y', 'integer', 10)],
    outputs: [port('Mesh', 'geometry')]
  },
  'Circle': {
    cat: 'primitive', color: '#14b8a6',
    inputs: [port('Radius', 'value', 1), port('Vertices', 'integer', 32)],
    outputs: [port('Mesh', 'geometry')]
  },
  'Line': {
    cat: 'curve', color: '#8b5cf6',
    inputs: [port('Start', 'vector', [0,0,0]), port('End', 'vector', [0,0,1])],
    outputs: [port('Curve', 'geometry')]
  },
  'Curve Circle': {
    cat: 'curve', color: '#8b5cf6',
    inputs: [port('Radius', 'value', 1), port('Vertices', 'integer', 32)],
    outputs: [port('Curve', 'geometry')]
  },
  'Curve Line': {
    cat: 'curve', color: '#8b5cf6',
    inputs: [port('Start', 'vector', [0,0,0]), port('End', 'vector', [0,0,1])],
    outputs: [port('Curve', 'geometry')]
  },
  'Resample Curve': {
    cat: 'curve', color: '#8b5cf6',
    inputs: [port('Curve', 'geometry'), port('Length', 'value', 0.1)],
    outputs: [port('Curve', 'geometry')],
    params: [{ name: 'Mode', type: 'select', default: 'Length', options: ['Length', 'Count'] }]
  },
  'Fill Curve': {
    cat: 'curve', color: '#8b5cf6',
    inputs: [port('Curve', 'geometry')],
    outputs: [port('Mesh', 'geometry')]
  },
  'Fillet Curve': {
    cat: 'curve', color: '#8b5cf6',
    inputs: [port('Curve', 'geometry'), port('Radius', 'value', 0.25)],
    outputs: [port('Curve', 'geometry')],
    params: [{ name: 'Mode', type: 'select', default: 'Bevel', options: ['Bevel', 'Round'] }]
  },
};

const ALL_GEOM_TYPES = Object.keys(GEOM_NODES);

function getNodeHeight(node) {
  const maxPorts = Math.max(node.inputs.length, node.outputs.length);
  return HEADER_H + PAD * 2 + maxPorts * ROW_H;
}

function getPortY(index) {
  return HEADER_H + PAD + index * ROW_H + PORT_RADIUS;
}

function getInputPos(node, i) {
  return { x: node.x, y: node.y + getPortY(i) };
}

function getOutputPos(node, i) {
  return { x: node.x + node.width, y: node.y + getPortY(i) };
}

function bezierPath(x1, y1, x2, y2) {
  const dx = Math.abs(x2 - x1) * 0.5;
  return 'M' + x1 + ',' + y1 + ' C' + (x1 + dx) + ',' + y1 + ' ' + (x2 - dx) + ',' + y2 + ' ' + x2 + ',' + y2;
}

function canConnect(outType, inType) {
  if (outType === inType) return true;
  if (outType === 'value' && inType === 'integer') return true;
  if (outType === 'integer' && inType === 'value') return true;
  if (outType === 'value' && inType === 'boolean') return true;
  if (outType === 'boolean' && inType === 'value') return true;
  if (outType === 'vector' && inType === 'value') return true;
  if (outType === 'value' && inType === 'vector') return true;
  if (outType === 'color' && inType === 'value') return true;
  if (outType === 'value' && inType === 'color') return true;
  if (outType === 'color' && inType === 'vector') return true;
  if (outType === 'vector' && inType === 'color') return true;
  return false;
}

function colorToHex(c) {
  if (Array.isArray(c)) return '#' + c.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  return '#ffffff';
}

// ─── State ──────────────────────────────────────────────────────────────────

class GeomNodeState {
  constructor() {
    this.nodes = [];
    this.connections = [];
    this.selection = new Set();
    this.history = [];
    this.historyIndex = -1;
    this.clipboard = { nodes: [], connections: [] };
    this.nextNodeId = 1;
    this.viewport = { x: 0, y: 0, zoom: 1 };
    this.groups = [];
    this.nextGroupId = 1;
    this.modifiers = [];
    this.modifierNames = {};
  }

  pushHistory() {
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push(JSON.parse(JSON.stringify({ nodes: this.nodes, connections: this.connections, groups: this.groups })));
    this.historyIndex = this.history.length - 1;
    if (this.history.length > 100) { this.history.shift(); this.historyIndex--; }
  }

  undo() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      const s = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
      this.nodes = s.nodes; this.connections = s.connections; this.groups = s.groups || [];
      return true;
    }
    return false;
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      const s = JSON.parse(JSON.stringify(this.history[this.historyIndex]));
      this.nodes = s.nodes; this.connections = s.connections; this.groups = s.groups || [];
      return true;
    }
    return false;
  }

  addNode(typeName, x, y) {
    const def = GEOM_NODES[typeName];
    if (!def) return null;
    const id = this.nextNodeId++;
    const node = {
      id, type: typeName, x, y, width: MIN_NODE_W,
      inputs: def.inputs.map(i => ({ ...i })),
      outputs: def.outputs.map(o => ({ ...o })),
      params: def.params ? def.params.map(p => ({ ...p })) : [],
    };
    this.nodes.push(node);
    this.pushHistory();
    return node;
  }

  removeNode(id) {
    this.nodes = this.nodes.filter(n => n.id !== id);
    this.connections = this.connections.filter(c => c.fromNode !== id && c.toNode !== id);
    this.groups = this.groups.filter(g => {
      g.nodes = g.nodes.filter(nid => nid !== id);
      return g.nodes.length > 0;
    });
    this.selection.delete(id);
    this.pushHistory();
  }

  addConnection(fromNode, fromPort, toNode, toPort) {
    if (this.connections.some(c => c.fromNode === fromNode && c.fromPort === fromPort && c.toNode === toNode && c.toPort === toPort)) return false;
    this.connections = this.connections.filter(c => c.toNode !== toNode || c.toPort !== toPort);
    this.connections.push({ fromNode, fromPort, toNode, toPort });
    this.pushHistory();
    return true;
  }

  removeConnection(fromNode, fromPort, toNode, toPort) {
    this.connections = this.connections.filter(c => !(c.fromNode === fromNode && c.fromPort === fromPort && c.toNode === toNode && c.toPort === toPort));
    this.pushHistory();
  }

  copySelection() {
    const selectedNodes = this.nodes.filter(n => this.selection.has(n.id));
    const selectedIds = new Set(selectedNodes.map(n => n.id));
    const selectedConns = this.connections.filter(c => selectedIds.has(c.fromNode) && selectedIds.has(c.toNode));
    this.clipboard = { nodes: JSON.parse(JSON.stringify(selectedNodes)), connections: JSON.parse(JSON.stringify(selectedConns)) };
  }

  paste() {
    if (!this.clipboard.nodes.length) return;
    const idMap = {};
    const newNodes = [];
    for (const n of this.clipboard.nodes) {
      const newId = this.nextNodeId++;
      idMap[n.id] = newId;
      newNodes.push({ ...JSON.parse(JSON.stringify(n)), id: newId, x: n.x + 50, y: n.y + 50 });
    }
    const newConns = [];
    for (const c of this.clipboard.connections) {
      if (idMap[c.fromNode] && idMap[c.toNode]) {
        newConns.push({ fromNode: idMap[c.fromNode], fromPort: c.fromPort, toNode: idMap[c.toNode], toPort: c.toPort });
      }
    }
    this.selection.clear();
    for (const n of newNodes) { this.nodes.push(n); this.selection.add(n.id); }
    for (const c of newConns) { this.connections.push(c); }
    this.pushHistory();
  }

  createGroup(nodeIds) {
    const ids = nodeIds.filter(id => this.nodes.some(n => n.id === id));
    if (ids.length < 2) return null;
    const group = { id: this.nextGroupId++, label: 'Group', nodes: ids, color: '#3b82f6', x: 0, y: 0, w: 200, h: 150 };
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    ids.forEach(nid => {
      const n = this.nodes.find(nd => nd.id === nid);
      if (n) {
        const nh = getNodeHeight(n);
        if (n.x < minX) minX = n.x; if (n.y < minY) minY = n.y;
        if (n.x + n.width > maxX) maxX = n.x + n.width; if (n.y + nh > maxY) maxY = n.y + nh;
      }
    });
    if (isFinite(minX)) { group.x = minX - 20; group.y = minY - 30; group.w = (maxX - minX) + 40; group.h = (maxY - minY) + 60; }
    this.groups.push(group);
    this.pushHistory();
    return group;
  }

  getInputPortType(node, portName) {
    const def = GEOM_NODES[node.type];
    if (def) {
      const p = def.inputs.find(i => i.name === portName);
      if (p) return p.type;
    }
    const inp = node.inputs.find(i => i.name === portName);
    return inp ? inp.type : 'value';
  }

  getOutputPortType(node, portName) {
    const def = GEOM_NODES[node.type];
    if (def) {
      const p = def.outputs.find(o => o.name === portName);
      if (p) return p.type;
    }
    const out = node.outputs.find(o => o.name === portName);
    return out ? out.type : 'value';
  }

  addModifier(name) {
    const id = 'mod_' + (Object.keys(this.modifierNames).length + 1);
    this.modifiers.push(id);
    this.modifierNames[id] = name || 'Geometry Nodes';
    return id;
  }

  removeModifier(id) {
    this.modifiers = this.modifiers.filter(m => m !== id);
    delete this.modifierNames[id];
  }
}

// ─── Main Editor Class ──────────────────────────────────────────────────────

class VENGIANCE_GeometryNodes {
  constructor() {
    this.state = new GeomNodeState();
    this.container = null;
    this._svg = null;
    this._mainGroup = null;
    this._connGroup = null;
    this._nodeGroup = null;
    this._groupGroup = null;
    this._tempLine = null;
    this._contextMenu = null;
    this._propertyPanel = null;
    this._modifierStack = null;
    this._graphContainer = null;
    this._previewCanvas = null;
    this._ro = null;
    this._propertyNode = null;
    this._showPalette = null;
    this._hidePalette = null;
    this._zoomLevelDisplay = null;
  }

  init(container) {
    this.container = container;
    container.innerHTML = '';
    container.style.cssText = 'position:relative;overflow:hidden;background:#0a0a0f;display:flex;flex-direction:column;font-family:system-ui,sans-serif;color:#ccc;';

    // ─── Top Bar ────────────────────────────────────────────────────────────
    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;height:34px;background:#111118;border-bottom:1px solid #222;flex-shrink:0;padding:0 8px;gap:6px;z-index:10;';
    container.appendChild(topBar);

    const title = document.createElement('span');
    title.textContent = 'Geometry Nodes';
    title.style.cssText = 'color:#888;font:13px/1 system-ui;font-weight:600;margin-right:12px;';
    topBar.appendChild(title);

    const addModBtn = document.createElement('button');
    addModBtn.textContent = '+ New Modifier';
    addModBtn.style.cssText = 'background:#1a1a28;border:1px solid #333;color:#ccc;font:11px/1 system-ui;padding:4px 10px;border-radius:4px;cursor:pointer;';
    addModBtn.onclick = () => {
      this.state.addModifier('GeometryNodes.' + (this.state.modifiers.length + 1));
      this._renderModifierStack();
    };
    topBar.appendChild(addModBtn);

    const bakeBtn = document.createElement('button');
    bakeBtn.textContent = 'Bake';
    bakeBtn.style.cssText = 'background:#1a3a1a;border:1px solid #2a5a2a;color:#4ade80;font:11px/1 system-ui;padding:4px 14px;border-radius:4px;cursor:pointer;margin-left:auto;font-weight:600;';
    bakeBtn.title = 'Bake geometry operations';
    bakeBtn.onclick = () => { this._bakeGeometry(); };
    topBar.appendChild(bakeBtn);

    // ─── Main Layout ────────────────────────────────────────────────────────
    const mainArea = document.createElement('div');
    mainArea.style.cssText = 'display:flex;flex:1;overflow:hidden;';
    container.appendChild(mainArea);

    // Left: Modifier Stack
    const leftPanel = document.createElement('div');
    leftPanel.style.cssText = 'width:220px;display:flex;flex-direction:column;border-right:1px solid #222;background:#0e0e18;flex-shrink:0;';
    mainArea.appendChild(leftPanel);

    const modHeader = document.createElement('div');
    modHeader.textContent = 'Modifier Stack';
    modHeader.style.cssText = 'padding:8px 10px;color:#888;font:11px/1 system-ui;font-weight:600;text-transform:uppercase;border-bottom:1px solid #222;letter-spacing:0.5px;';
    leftPanel.appendChild(modHeader);

    this._modifierStack = document.createElement('div');
    this._modifierStack.style.cssText = 'flex:1;overflow-y:auto;padding:4px 0;';
    leftPanel.appendChild(this._modifierStack);
    this._renderModifierStack();

    // Center: Graph
    const graphContainer = document.createElement('div');
    graphContainer.style.cssText = 'flex:1;position:relative;overflow:hidden;';
    mainArea.appendChild(graphContainer);
    this._graphContainer = graphContainer;

    // Right: Properties + Preview
    const rightPanel = document.createElement('div');
    rightPanel.style.cssText = 'width:280px;display:flex;flex-direction:column;border-left:1px solid #222;background:#111118;flex-shrink:0;';
    mainArea.appendChild(rightPanel);

    // Attribute Viewer / Preview
    const previewSection = document.createElement('div');
    previewSection.style.cssText = 'height:180px;border-bottom:1px solid #222;position:relative;';
    rightPanel.appendChild(previewSection);

    this._previewCanvas = document.createElement('canvas');
    this._previewCanvas.width = 280;
    this._previewCanvas.height = 180;
    this._previewCanvas.style.cssText = 'width:100%;height:100%;display:block;background:#0a0a0f;';
    previewSection.appendChild(this._previewCanvas);

    const previewLabel = document.createElement('div');
    previewLabel.textContent = 'Attribute Viewer';
    previewLabel.style.cssText = 'position:absolute;top:6px;left:8px;color:#666;font:11px/1 system-ui;pointer-events:none;';
    previewSection.appendChild(previewLabel);
    this._drawPreviewMesh();

    // Properties Panel
    this._propertyPanel = document.createElement('div');
    this._propertyPanel.style.cssText = 'flex:1;overflow-y:auto;padding:10px;';
    rightPanel.appendChild(this._propertyPanel);
    this._showNoSelection();

    // ─── SVG Graph Init ──────────────────────────────────────────────────────
    this._initSVG(graphContainer);
    this._initKeyboard();
    this._initPalette();

    this._ro = new ResizeObserver(() => this.render());
    this._ro.observe(graphContainer);

    if (this.state.history.length === 0) this.state.pushHistory();
    this.render();

    // ─── Zoom Controls ────────────────────────────────────────────────────
    const zoomControls = document.createElement('div');
    zoomControls.style.cssText = 'position:absolute;bottom:8px;right:8px;display:flex;gap:4px;align-items:center;background:#151520;padding:4px 8px;border-radius:4px;border:1px solid #333;z-index:20;user-select:none;';
    const zcInner = '<button class="zoom-btn" data-zoom="out" style="background:transparent;border:1px solid #444;color:#ccc;font:14px/1 system-ui;width:24px;height:24px;border-radius:3px;cursor:pointer;display:flex;align-items:center;justify-content:center;">−</button>' +
      '<span class="zoom-level" style="color:#888;font:11px/1 system-ui;min-width:36px;text-align:center;">100%</span>' +
      '<button class="zoom-btn" data-zoom="in" style="background:transparent;border:1px solid #444;color:#ccc;font:14px/1 system-ui;width:24px;height:24px;border-radius:3px;cursor:pointer;display:flex;align-items:center;justify-content:center;">+</button>' +
      '<button class="zoom-btn" data-zoom="fit" style="background:transparent;border:1px solid #444;color:#ccc;font:11px/1 system-ui;padding:0 8px;height:24px;border-radius:3px;cursor:pointer;">Fit</button>';
    zoomControls.innerHTML = zcInner;
    graphContainer.appendChild(zoomControls);
    this._zoomLevelDisplay = zoomControls.querySelector('.zoom-level');
    const self = this;
    zoomControls.querySelectorAll('.zoom-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const action = btn.getAttribute('data-zoom');
        const vp = self.state.viewport;
        if (action === 'in') {
          vp.zoom = Math.min(5, vp.zoom * 1.2);
        } else if (action === 'out') {
          vp.zoom = Math.max(0.1, vp.zoom * 0.8);
        } else if (action === 'fit') {
          self.fitToView();
          if (self._zoomLevelDisplay) self._zoomLevelDisplay.textContent = Math.round(vp.zoom * 100) + '%';
          return;
        }
        if (self._zoomLevelDisplay) self._zoomLevelDisplay.textContent = Math.round(vp.zoom * 100) + '%';
        self.updateTransform();
      });
    });
  }

  _initSVG(container) {
    const svgNS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.cssText = 'position:absolute;top:0;left:0;';
    container.appendChild(svg);
    this._svg = svg;

    const defs = document.createElementNS(svgNS, 'defs');
    defs.innerHTML = '<pattern id="gn-small" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0L0 0 0 20" fill="none" stroke="#1a1a2e" stroke-width="0.5"/></pattern><pattern id="gn-large" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#gn-small)"/><path d="M100 0L0 0 0 100" fill="none" stroke="#1e1e3a" stroke-width="1"/></pattern>';
    svg.insertBefore(defs, svg.firstChild);

    this._mainGroup = document.createElementNS(svgNS, 'g');
    svg.appendChild(this._mainGroup);

    const gridRect = document.createElementNS(svgNS, 'rect');
    gridRect.setAttribute('width', '10000'); gridRect.setAttribute('height', '10000');
    gridRect.setAttribute('x', '-5000'); gridRect.setAttribute('y', '-5000');
    gridRect.setAttribute('fill', 'url(#gn-large)');
    this._mainGroup.appendChild(gridRect);

    this._groupGroup = document.createElementNS(svgNS, 'g');
    this._groupGroup.setAttribute('class', 'group-layer');
    this._mainGroup.appendChild(this._groupGroup);

    this._connGroup = document.createElementNS(svgNS, 'g');
    this._connGroup.setAttribute('class', 'conn-layer');
    this._mainGroup.appendChild(this._connGroup);

    this._nodeGroup = document.createElementNS(svgNS, 'g');
    this._nodeGroup.setAttribute('class', 'node-layer');
    this._mainGroup.appendChild(this._nodeGroup);

    const tempLine = document.createElementNS(svgNS, 'path');
    tempLine.setAttribute('fill', 'none'); tempLine.setAttribute('stroke', '#60a5fa');
    tempLine.setAttribute('stroke-width', '2.5'); tempLine.setAttribute('stroke-dasharray', '6,4');
    tempLine.setAttribute('pointer-events', 'none'); tempLine.style.display = 'none';
    this._mainGroup.appendChild(tempLine);
    this._tempLine = tempLine;

    // ─── Interaction State ──────────────────────────────────────────────────
    let draggingNode = null, dragOff = { x: 0, y: 0 };
    let connecting = null;
    let panning = false, panStart = { x: 0, y: 0 };
    let spaceHeld = false;
    let rubberBand = null;
    let snapToGrid = true;

    const state = this.state;
    const self = this;

    function snap(v) { return snapToGrid ? Math.round(v / 10) * 10 : v; }

    svg.addEventListener('mousedown', e => {
      if (e.button === 1 || (e.button === 0 && spaceHeld)) {
        panning = true; panStart.x = e.clientX - state.viewport.x; panStart.y = e.clientY - state.viewport.y;
        svg.style.cursor = 'grabbing'; return;
      }
      if (e.button === 0 && !spaceHeld && !connecting) {
        const r = svg.getBoundingClientRect(); const vp = state.viewport;
        const mx = snap((e.clientX - r.left - vp.x) / vp.zoom);
        const my = snap((e.clientY - r.top - vp.y) / vp.zoom);
        rubberBand = { x1: mx, y1: my, x2: mx, y2: my };
        if (!e.shiftKey) { state.selection.clear(); self._propertyNode = null; self._showNoSelection(); }
        self.render();
      }
    });

    svg.addEventListener('mousemove', e => {
      if (panning) {
        state.viewport.x = e.clientX - panStart.x; state.viewport.y = e.clientY - panStart.y;
        self.render(); return;
      }
      if (draggingNode) {
        const vp = state.viewport;
        const mx = snap((e.clientX - vp.x) / vp.zoom);
        const my = snap((e.clientY - vp.y) / vp.zoom);
        const dx = mx - dragOff.x - draggingNode.x;
        const dy = my - dragOff.y - draggingNode.y;
        state.selection.forEach(sid => {
          const sn = state.nodes.find(n => n.id === sid);
          if (sn) { sn.x += dx; sn.y += dy; }
        });
        self.render(); return;
      }
      if (connecting) {
        const r = svg.getBoundingClientRect(); const vp = state.viewport;
        const mx = (e.clientX - r.left - vp.x) / vp.zoom;
        const my = (e.clientY - r.top - vp.y) / vp.zoom;
        let sx, sy;
        const cn = state.nodes.find(n => n.id === connecting.nodeId);
        if (cn) {
          if (connecting.type === 'output') { const p = getOutputPos(cn, connecting.portIndex); sx = p.x; sy = p.y; }
          else { const p = getInputPos(cn, connecting.portIndex); sx = p.x; sy = p.y; }
        } else { sx = mx; sy = my; }
        tempLine.setAttribute('d', bezierPath(sx, sy, mx, my));
        return;
      }
      if (rubberBand) {
        const r = svg.getBoundingClientRect(); const vp = state.viewport;
        const mx = snap((e.clientX - r.left - vp.x) / vp.zoom);
        const my = snap((e.clientY - r.top - vp.y) / vp.zoom);
        rubberBand.x2 = mx; rubberBand.y2 = my;
      }
    });

    svg.addEventListener('mouseup', e => {
      if (panning) { panning = false; svg.style.cursor = ''; return; }
      if (draggingNode) { state.pushHistory(); draggingNode = null; self.render(); return; }
      if (connecting) {
        tempLine.style.display = 'none';
        const target = document.elementFromPoint(e.clientX, e.clientY);
        if (target && target.getAttribute('data-port')) {
          const tType = target.getAttribute('data-port');
          const tNid = parseInt(target.getAttribute('data-node-id'));
          const tPname = target.getAttribute('data-port-name');
          const tPtype = target.getAttribute('data-port-type');
          if (tType !== connecting.type && tNid !== connecting.nodeId) {
            if (connecting.type === 'output') {
              if (canConnect(connecting.portType, tPtype))
                state.addConnection(connecting.nodeId, connecting.portName, tNid, tPname);
            } else {
              if (canConnect(tPtype, connecting.portType))
                state.addConnection(tNid, tPname, connecting.nodeId, connecting.portName);
            }
          }
        }
        connecting = null; self.render(); return;
      }
      if (rubberBand) {
        const bx = Math.min(rubberBand.x1, rubberBand.x2), by = Math.min(rubberBand.y1, rubberBand.y2);
        const bw = Math.abs(rubberBand.x2 - rubberBand.x1), bh = Math.abs(rubberBand.y2 - rubberBand.y1);
        if (bw > 4 || bh > 4) {
          state.nodes.forEach(n => {
            const nh = getNodeHeight(n);
            if (n.x + n.width > bx && n.x < bx + bw && n.y + nh > by && n.y < by + bh) state.selection.add(n.id);
          });
          if (state.selection.size > 0) {
            const selNode = state.nodes.find(n => state.selection.has(n.id));
            if (selNode) { self._propertyNode = selNode; self._showProperties(selNode); }
          }
        }
        rubberBand = null; self.render();
      }
    });

    svg.addEventListener('wheel', e => {
      e.preventDefault();
      const r = svg.getBoundingClientRect();
      const mx = e.clientX - r.left, my = e.clientY - r.top;
      const vp = state.viewport;
      const oldZ = vp.zoom;
      vp.zoom = Math.max(0.1, Math.min(5, vp.zoom * (e.deltaY > 0 ? 0.92 : 1.08)));
      vp.x = mx - (mx - vp.x) * (vp.zoom / oldZ);
      vp.y = my - (my - vp.y) * (vp.zoom / oldZ);
      self.render();
    }, { passive: false });

    container.addEventListener('contextmenu', e => {
      e.preventDefault();
      self._showContextMenu(e.clientX, e.clientY);
    });

    svg.addEventListener('click', e => {
      if (e.target === svg || e.target.tagName === 'rect') {
        if (!e.shiftKey) { state.selection.clear(); self._propertyNode = null; self._showNoSelection(); self.render(); }
      }
    });

    this._draggingNode = () => draggingNode;
    this._setDraggingNode = (v) => { draggingNode = v; };
    this._dragOff = dragOff;
    this._connecting = () => connecting;
    this._setConnecting = (v) => { connecting = v; };
    this._state = state;
    this._graphContainer = container;
  }

  _initKeyboard() {
    const self = this;
    let spaceHeld = false;

    this._keydownHandler = e => {
      if (e.key === ' ') { spaceHeld = true; this._svg.style.cursor = 'grab'; e.preventDefault(); }
      if (e.ctrlKey && e.key === ' ') { e.preventDefault(); if (this._showPalette) this._showPalette(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.state.undo(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); this.state.redo(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') { this.state.copySelection(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') { this.state.paste(); this.render(); }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        this.state.selection.forEach(sid => this.state.removeNode(sid));
        this._propertyNode = null; this._showNoSelection(); this.render();
      }
      if (e.key === 'Escape') { this.state.selection.clear(); this._propertyNode = null; this._showNoSelection(); if (this._hidePalette) this._hidePalette(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'a') { e.preventDefault(); this.state.nodes.forEach(n => this.state.selection.add(n.id)); this.render(); }
      if (e.ctrlKey && e.key === 'g') {
        e.preventDefault();
        if (this.state.selection.size >= 2) {
          this.state.createGroup([...this.state.selection]); this.render();
        }
      }
      if (e.ctrlKey && e.key === 'd') {
        e.preventDefault();
        this.state.copySelection(); this.state.paste(); this.render();
      }
      // Zoom keyboard shortcuts
      if (e.key === '=' || e.key === '+') { e.preventDefault(); const vp = this.state.viewport; vp.zoom = Math.min(5, vp.zoom * 1.2); if (this._zoomLevelDisplay) this._zoomLevelDisplay.textContent = Math.round(vp.zoom * 100) + '%'; this.updateTransform(); }
      if (e.key === '-') { e.preventDefault(); const vp = this.state.viewport; vp.zoom = Math.max(0.1, vp.zoom * 0.8); if (this._zoomLevelDisplay) this._zoomLevelDisplay.textContent = Math.round(vp.zoom * 100) + '%'; this.updateTransform(); }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') { e.preventDefault(); this.fitToView(); this.render(); }
    };

    this._keyupHandler = e => { if (e.key === ' ') { spaceHeld = false; this._svg.style.cursor = ''; } };

    document.addEventListener('keydown', this._keydownHandler);
    document.addEventListener('keyup', this._keyupHandler);
  }

  _initPalette() {
    let paletteVisible = false, paletteFilter = '', paletteIndex = 0;
    let paletteOverlay, paletteInput, paletteList;
    const self = this;

    paletteOverlay = document.createElement('div');
    paletteOverlay.style.cssText = 'position:fixed;display:none;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:10000;';

    const panel = document.createElement('div');
    panel.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:400px;max-height:480px;background:#12121e;border:1px solid #333;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 16px 64px rgba(0,0,0,0.7);';
    paletteOverlay.appendChild(panel);

    const searchRow = document.createElement('div');
    searchRow.style.cssText = 'display:flex;border-bottom:1px solid #2a2a3e;';
    panel.appendChild(searchRow);

    paletteInput = document.createElement('input');
    paletteInput.placeholder = 'Search geometry nodes...';
    paletteInput.style.cssText = 'flex:1;padding:12px 16px;background:#0e0e1a;border:none;color:#e0e0e8;font:14px/1.4 system-ui;outline:none;box-sizing:border-box;';
    searchRow.appendChild(paletteInput);

    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'background:transparent;border:none;color:#666;font:16px/1;padding:0 14px;cursor:pointer;';
    closeBtn.onclick = () => hidePalette();
    searchRow.appendChild(closeBtn);

    paletteList = document.createElement('div');
    paletteList.style.cssText = 'overflow-y:auto;flex:1;max-height:420px;padding:4px 0;';
    panel.appendChild(paletteList);

    const categoryFilter = document.createElement('div');
    categoryFilter.style.cssText = 'display:flex;gap:4px;padding:6px 10px;border-bottom:1px solid #1a1a28;flex-wrap:wrap;';
    const cats = Object.keys(GEOM_CATEGORIES);
    let activeCat = '';
    cats.forEach(catKey => {
      const cat = GEOM_CATEGORIES[catKey];
      const btn = document.createElement('button');
      btn.textContent = cat.label;
      btn.style.cssText = 'background:' + (activeCat === catKey ? cat.color : 'transparent') + ';border:1px solid ' + (activeCat === catKey ? cat.color : '#333') + ';color:#ccc;font:10px/1 system-ui;padding:3px 8px;border-radius:10px;cursor:pointer;';
      btn.onclick = () => {
        activeCat = activeCat === catKey ? '' : catKey;
        categoryFilter.querySelectorAll('button').forEach(b => { b.style.background = 'transparent'; b.style.borderColor = '#333'; });
        if (activeCat) { btn.style.background = cat.color; btn.style.borderColor = cat.color; }
        paletteIndex = 0; renderList();
      };
      categoryFilter.appendChild(btn);
    });
    panel.insertBefore(categoryFilter, paletteList);

    function renderList() {
      paletteList.innerHTML = '';
      const filter = paletteFilter.toLowerCase();
      let matches = ALL_GEOM_TYPES.filter(t => t.toLowerCase().includes(filter));
      if (activeCat) {
        matches = matches.filter(t => (GEOM_NODES[t] && GEOM_NODES[t].cat === activeCat));
      }
      matches.forEach((name, i) => {
        const def = GEOM_NODES[name]; const cat = GEOM_CATEGORIES[def.cat];
        const item = document.createElement('div');
        item.style.cssText = 'padding:9px 16px;color:#c8c8d8;font:13px/1.3 system-ui;cursor:pointer;display:flex;align-items:center;gap:10px;transition:background 0.1s;' + (i === paletteIndex ? 'background:#1e1e3a;' : '');
        const pc = cat ? cat.color : '#666';
        item.innerHTML = '<span style="width:10px;height:10px;border-radius:50%;background:' + pc + ';flex-shrink:0;"></span><span>' + name + ' <span style="color:#666;font-size:11px;">(' + (cat ? cat.label : '?') + ')</span></span>';
        item.onmouseenter = () => { paletteIndex = i; renderList(); };
        item.onclick = () => { addNode(name); };
        paletteList.appendChild(item);
      });
      if (matches.length === 0) { const e = document.createElement('div'); e.style.cssText = 'padding:20px;text-align:center;color:#555;font:13px system-ui;'; e.textContent = 'No matching nodes'; paletteList.appendChild(e); }
    }

    function addNode(name) {
      const vp = self.state.viewport;
      const cx = (self._graphContainer.clientWidth / 2 - vp.x) / vp.zoom;
      const cy = (self._graphContainer.clientHeight / 2 - vp.y) / vp.zoom;
      const node = self.state.addNode(name, Math.round(cx / 10) * 10 - 90, Math.round(cy / 10) * 10 - 30);
      if (node) { self.state.selection.clear(); self.state.selection.add(node.id); self._propertyNode = node; self._showProperties(node); }
      hidePalette(); self.render();
    }

    paletteInput.addEventListener('input', () => { paletteFilter = paletteInput.value; paletteIndex = 0; renderList(); });
    paletteInput.addEventListener('keydown', e => {
      const filter = paletteFilter.toLowerCase();
      const matches = ALL_GEOM_TYPES.filter(t => t.toLowerCase().includes(filter));
      if (e.key === 'ArrowDown') { e.preventDefault(); paletteIndex = Math.min(paletteIndex + 1, matches.length - 1); renderList(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIndex = Math.max(paletteIndex - 1, 0); renderList(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (matches[paletteIndex]) addNode(matches[paletteIndex]); }
      else if (e.key === 'Escape') { hidePalette(); }
    });

    paletteOverlay.addEventListener('click', e => { if (e.target === paletteOverlay) hidePalette(); });
    document.body.appendChild(paletteOverlay);

    function showPalette() { paletteVisible = true; paletteFilter = ''; paletteIndex = 0; paletteInput.value = ''; paletteOverlay.style.display = 'block'; setTimeout(() => paletteInput.focus(), 50); renderList(); }
    function hidePalette() { paletteVisible = false; paletteOverlay.style.display = 'none'; }
    this._showPalette = showPalette;
    this._hidePalette = hidePalette;
  }

  _showContextMenu(clientX, clientY) {
    if (this._contextMenu) this._contextMenu.remove();
    const menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;background:#12121e;border:1px solid #333;border-radius:6px;min-width:200px;z-index:300;box-shadow:0 8px 32px rgba(0,0,0,0.6);padding:4px 0;';
    this._contextMenu = menu;

    const items = [];
    items.push({ label: 'Add Node...', action: () => { menu.remove(); this._showPalette(); } });

    if (this.state.selection.size > 0) {
      items.push('---');
      items.push({ label: 'Delete Selected', action: () => {
        this.state.selection.forEach(sid => this.state.removeNode(sid));
        this._propertyNode = null; this._showNoSelection(); menu.remove(); this.render();
      }});
      items.push({ label: 'Disconnect', action: () => {
        this.state.selection.forEach(sid => {
          this.state.connections = this.state.connections.filter(c => c.fromNode !== sid && c.toNode !== sid);
        });
        this.state.pushHistory(); menu.remove(); this.render();
      }});
      items.push({ label: 'Group (Ctrl+G)', action: () => {
        if (this.state.selection.size >= 2) { this.state.createGroup([...this.state.selection]); menu.remove(); this.render(); }
      }});
      items.push({ label: 'Duplicate (Ctrl+D)', action: () => {
        this.state.copySelection(); this.state.paste(); menu.remove(); this.render();
      }});
    }

    items.push('---');
    items.push({ label: 'Copy (Ctrl+C)', action: () => { this.state.copySelection(); menu.remove(); } });
    items.push({ label: 'Paste (Ctrl+V)', action: () => { this.state.paste(); menu.remove(); this.render(); } });
    items.push('---');
    items.push({ label: 'Undo (Ctrl+Z)', action: () => { this.state.undo(); menu.remove(); this.render(); } });
    items.push({ label: 'Redo (Ctrl+Y)', action: () => { this.state.redo(); menu.remove(); this.render(); } });
    items.push('---');
    items.push({ label: 'Select All (Ctrl+A)', action: () => { this.state.nodes.forEach(n => this.state.selection.add(n.id)); menu.remove(); this.render(); } });
    items.push({ label: 'Clear Selection (Esc)', action: () => { this.state.selection.clear(); this._propertyNode = null; this._showNoSelection(); menu.remove(); this.render(); } });
    items.push('---');
    items.push({ label: 'Bake Geometry', action: () => { this._bakeGeometry(); menu.remove(); } });

    items.forEach(item => {
      if (item === '---') {
        const sep = document.createElement('div');
        sep.style.cssText = 'height:1px;background:#2a2a3e;margin:4px 10px;';
        menu.appendChild(sep);
        return;
      }
      const btn = document.createElement('div');
      btn.textContent = item.label;
      btn.style.cssText = 'padding:7px 16px;color:#c8c8d8;font:13px/1 system-ui;cursor:pointer;transition:background 0.1s;';
      btn.onmouseenter = () => btn.style.background = '#1e1e3a';
      btn.onmouseleave = () => btn.style.background = 'transparent';
      btn.onclick = item.action;
      menu.appendChild(btn);
    });

    document.body.appendChild(menu);
    let mx = clientX, my = clientY;
    const mw = 220, mh = menu.children.length * 30;
    if (mx + mw > window.innerWidth) mx = window.innerWidth - mw - 10;
    if (my + mh > window.innerHeight) my = window.innerHeight - mh - 10;
    menu.style.left = mx + 'px';
    menu.style.top = my + 'px';

    const closeMenu = (e) => { if (!menu.contains(e.target)) { menu.remove(); this._contextMenu = null; document.removeEventListener('mousedown', closeMenu); } };
    setTimeout(() => document.addEventListener('mousedown', closeMenu), 10);
  }

  render() {
    const vp = this.state.viewport;
    this._mainGroup.setAttribute('transform', 'translate(' + vp.x + ',' + vp.y + ') scale(' + vp.zoom + ')');
    if (this._zoomLevelDisplay) this._zoomLevelDisplay.textContent = Math.round(vp.zoom * 100) + '%';
    this._connGroup.innerHTML = '';
    this._nodeGroup.innerHTML = '';
    this._groupGroup.innerHTML = '';

    // Groups
    this.state.groups.forEach(group => {
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      rect.setAttribute('x', group.x); rect.setAttribute('y', group.y);
      rect.setAttribute('width', group.w); rect.setAttribute('height', group.h);
      rect.setAttribute('rx', '10');
      rect.setAttribute('fill', group.color + '18');
      rect.setAttribute('stroke', group.color + '44');
      rect.setAttribute('stroke-width', '1.5');
      rect.setAttribute('stroke-dasharray', '6,3');
      g.appendChild(rect);

      const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      label.setAttribute('x', group.x + 10);
      label.setAttribute('y', group.y + 18);
      label.setAttribute('fill', group.color + '88');
      label.setAttribute('font-size', '10');
      label.setAttribute('font-family', 'system-ui, sans-serif');
      label.textContent = group.label;
      g.appendChild(label);

      this._groupGroup.appendChild(g);
    });

    // Connections
    this.state.connections.forEach(conn => {
      const fromNode = this.state.nodes.find(n => n.id === conn.fromNode);
      const toNode = this.state.nodes.find(n => n.id === conn.toNode);
      if (!fromNode || !toNode) return;
      const fromIdx = fromNode.outputs.findIndex(p => p.name === conn.fromPort);
      const toIdx = toNode.inputs.findIndex(p => p.name === conn.toPort);
      if (fromIdx < 0 || toIdx < 0) return;
      const p1 = getOutputPos(fromNode, fromIdx);
      const p2 = getInputPos(toNode, toIdx);
      const portType = fromNode.outputs[fromIdx].type;
      const color = PORT_COLORS[portType] || '#94a3b8';

      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', bezierPath(p1.x, p1.y, p2.x, p2.y));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2.5');
      path.setAttribute('stroke-opacity', '0.7');
      path.style.cursor = 'pointer';
      const self = this;
      path.addEventListener('dblclick', e => {
        e.stopPropagation();
        self.state.removeConnection(conn.fromNode, conn.fromPort, conn.toNode, conn.toPort);
        self.render();
      });
      this._connGroup.appendChild(path);

      // Socket dot
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', p1.x); dot.setAttribute('cy', p1.y);
      dot.setAttribute('r', '3');
      dot.setAttribute('fill', color);
      this._connGroup.appendChild(dot);
    });

    // Nodes
    this.state.nodes.forEach(node => {
      const def = GEOM_NODES[node.type];
      const cat = GEOM_CATEGORIES[def ? def.cat : 'utility'];
      const isSelected = this.state.selection.has(node.id);
      const h = getNodeHeight(node);
      const headerColor = cat ? cat.color : '#666';

      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', 'translate(' + node.x + ',' + node.y + ')');
      g.setAttribute('data-node-id', node.id);

      // Shadow
      const shadow = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      shadow.setAttribute('x', '2'); shadow.setAttribute('y', '3');
      shadow.setAttribute('width', node.width); shadow.setAttribute('height', h);
      shadow.setAttribute('rx', '8'); shadow.setAttribute('fill', 'rgba(0,0,0,0.4)');
      g.appendChild(shadow);

      // Body
      const body = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      body.setAttribute('width', node.width); body.setAttribute('height', h);
      body.setAttribute('rx', '8');
      body.setAttribute('fill', '#14141e');
      body.setAttribute('stroke', isSelected ? '#60a5fa' : '#2a2a3e');
      body.setAttribute('stroke-width', isSelected ? '2' : '1');
      g.appendChild(body);

      // Header
      const header = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      header.setAttribute('width', node.width); header.setAttribute('height', HEADER_H);
      header.setAttribute('rx', '8'); header.setAttribute('fill', headerColor);
      header.setAttribute('fill-opacity', '0.85');
      g.appendChild(header);

      const headerCover = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      headerCover.setAttribute('y', '12'); headerCover.setAttribute('width', node.width);
      headerCover.setAttribute('height', '18'); headerCover.setAttribute('fill', headerColor);
      headerCover.setAttribute('fill-opacity', '0.85');
      g.appendChild(headerCover);

      // Title
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      title.setAttribute('x', node.width / 2); title.setAttribute('y', HEADER_H / 2 + 1);
      title.setAttribute('text-anchor', 'middle'); title.setAttribute('dominant-baseline', 'central');
      title.setAttribute('fill', '#fff'); title.setAttribute('font-size', '12');
      title.setAttribute('font-weight', '600'); title.setAttribute('font-family', 'system-ui, sans-serif');
      title.setAttribute('pointer-events', 'none');
      title.textContent = node.type;
      g.appendChild(title);

      // Input ports
      node.inputs.forEach((port, i) => {
        const py = getPortY(i);
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', '0'); circle.setAttribute('cy', py);
        circle.setAttribute('r', PORT_RADIUS);
        circle.setAttribute('fill', '#14141e');
        circle.setAttribute('stroke', PORT_COLORS[port.type] || '#94a3b8');
        circle.setAttribute('stroke-width', '2');
        circle.style.cursor = 'crosshair';
        circle.setAttribute('data-port', 'input');
        circle.setAttribute('data-port-name', port.name);
        circle.setAttribute('data-port-type', port.type);
        circle.setAttribute('data-node-id', node.id);
        const self = this;
        circle.addEventListener('mousedown', e => {
          if (e.button !== 0) return;
          e.stopPropagation();
          const conn = { type: 'input', nodeId: node.id, portName: port.name, portType: port.type, portIndex: i };
          this._setConnecting(conn);
          this._tempLine.style.display = '';
        });
        g.appendChild(circle);

        const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        lbl.setAttribute('x', '14'); lbl.setAttribute('y', py + 1);
        lbl.setAttribute('dominant-baseline', 'central');
        lbl.setAttribute('fill', '#888'); lbl.setAttribute('font-size', '11');
        lbl.setAttribute('font-family', 'system-ui, sans-serif');
        lbl.setAttribute('pointer-events', 'none');
        lbl.textContent = port.name;
        g.appendChild(lbl);
      });

      // Output ports
      node.outputs.forEach((port, i) => {
        const py = getPortY(i);
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', node.width); circle.setAttribute('cy', py);
        circle.setAttribute('r', PORT_RADIUS);
        circle.setAttribute('fill', '#14141e');
        circle.setAttribute('stroke', PORT_COLORS[port.type] || '#94a3b8');
        circle.setAttribute('stroke-width', '2');
        circle.style.cursor = 'crosshair';
        circle.setAttribute('data-port', 'output');
        circle.setAttribute('data-port-name', port.name);
        circle.setAttribute('data-port-type', port.type);
        circle.setAttribute('data-node-id', node.id);
        const self = this;
        circle.addEventListener('mousedown', e => {
          if (e.button !== 0) return;
          e.stopPropagation();
          const conn = { type: 'output', nodeId: node.id, portName: port.name, portType: port.type, portIndex: i };
          this._setConnecting(conn);
          this._tempLine.style.display = '';
        });
        g.appendChild(circle);

        const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        lbl.setAttribute('x', node.width - 14); lbl.setAttribute('y', py + 1);
        lbl.setAttribute('text-anchor', 'end');
        lbl.setAttribute('dominant-baseline', 'central');
        lbl.setAttribute('fill', '#888'); lbl.setAttribute('font-size', '11');
        lbl.setAttribute('font-family', 'system-ui, sans-serif');
        lbl.setAttribute('pointer-events', 'none');
        lbl.textContent = port.name;
        g.appendChild(lbl);
      });

      // Header drag
      const headerArea = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      headerArea.setAttribute('width', node.width); headerArea.setAttribute('height', HEADER_H);
      headerArea.setAttribute('fill', 'transparent'); headerArea.style.cursor = 'grab';
      g.appendChild(headerArea);

      headerArea.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (!e.shiftKey && !this.state.selection.has(node.id)) {
          this.state.selection.clear();
          this._propertyNode = node;
          this._showProperties(node);
        }
        this.state.selection.add(node.id);
        this._setDraggingNode(node);
        const vp = this.state.viewport;
        this._dragOff.x = (e.clientX - vp.x) / vp.zoom - node.x;
        this._dragOff.y = (e.clientY - vp.y) / vp.zoom - node.y;
        headerArea.style.cursor = 'grabbing';
        this.render();
      });

      this._nodeGroup.appendChild(g);
    });
  }

  updateTransform() {
    const vp = this.state.viewport;
    this._mainGroup.setAttribute('transform', 'translate(' + vp.x + ',' + vp.y + ') scale(' + vp.zoom + ')');
    if (this._zoomLevelDisplay) this._zoomLevelDisplay.textContent = Math.round(vp.zoom * 100) + '%';
  }

  fitToView() {
    if (!this.state.nodes.length) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    this.state.nodes.forEach(n => {
      const h = getNodeHeight(n);
      if (n.x < minX) minX = n.x; if (n.y < minY) minY = n.y;
      if (n.x + n.width > maxX) maxX = n.x + n.width; if (n.y + h > maxY) maxY = n.y + h;
    });
    if (!isFinite(minX)) return;
    const pad = 50;
    const svgW = this._svg.clientWidth || 800;
    const svgH = this._svg.clientHeight || 600;
    const contentW = maxX - minX + pad * 2;
    const contentH = maxY - minY + pad * 2;
    if (contentW <= 0 || contentH <= 0) return;
    const vp = this.state.viewport;
    vp.zoom = Math.min(svgW / contentW, svgH / contentH, 2);
    vp.x = svgW / 2 - (minX + maxX) / 2 * vp.zoom;
    vp.y = svgH / 2 - (minY + maxY) / 2 * vp.zoom;
  }

  _renderModifierStack() {
    this._modifierStack.innerHTML = '';
    const self = this;
    this.state.modifiers.forEach(id => {
      const item = document.createElement('div');
      item.style.cssText = 'display:flex;align-items:center;padding:6px 10px;margin:2px 6px;background:#181828;border:1px solid #2a2a3e;border-radius:4px;cursor:pointer;font:12px/1 system-ui;color:#bbb;gap:6px;';
      item.innerHTML = '<span style="color:#22c55e;">◉</span> <span style="flex:1;">' + (this.state.modifierNames[id] || id) + '</span>';
      const del = document.createElement('span');
      del.textContent = '×';
      del.style.cssText = 'color:#666;cursor:pointer;font:14px/1;padding:0 2px;';
      del.onclick = e => { e.stopPropagation(); self.state.removeModifier(id); self._renderModifierStack(); };
      item.appendChild(del);
      item.onclick = () => {
        this._modifierStack.querySelectorAll('div').forEach(d => d.style.borderColor = '#2a2a3e');
        item.style.borderColor = '#22c55e';
      };
      this._modifierStack.appendChild(item);
    });
    if (this.state.modifiers.length === 0) {
      const empty = document.createElement('div');
      empty.textContent = 'No modifiers. Click "+ New Modifier" to add one.';
      empty.style.cssText = 'padding:16px 10px;color:#444;font:11px/1.4 system-ui;text-align:center;';
      this._modifierStack.appendChild(empty);
    }
  }

  _showNoSelection() {
    this._propertyPanel.innerHTML = '';
    const msg = document.createElement('div');
    msg.innerHTML = '<div style="color:#444;font:13px/1.5 system-ui;text-align:center;padding:20px;">Select a node to edit its properties</div>';
    this._propertyPanel.appendChild(msg);
  }

  _showProperties(node) {
    this._propertyPanel.innerHTML = '';
    if (!node) return;

    const def = GEOM_NODES[node.type];
    const cat = GEOM_CATEGORIES[def ? def.cat : 'utility'];
    const hColor = cat ? cat.color : '#666';

    const header = document.createElement('div');
    header.style.cssText = 'display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #222;margin-bottom:8px;';
    header.innerHTML = '<span style="width:12px;height:12px;border-radius:50%;background:' + hColor + ';"></span><span style="font:14px/1 system-ui;font-weight:600;color:#ddd;">' + node.type + '</span>';
    this._propertyPanel.appendChild(header);

    const idInfo = document.createElement('div');
    idInfo.style.cssText = 'font:11px/1 system-ui;color:#555;padding:4px 0 8px;';
    idInfo.textContent = 'ID: ' + node.id + ' | ' + (cat ? cat.label : '') + ' node';
    this._propertyPanel.appendChild(idInfo);

    // Params
    if (node.params && node.params.length > 0) {
      const paramHeader = document.createElement('div');
      paramHeader.textContent = 'Parameters';
      paramHeader.style.cssText = 'font:11px/1 system-ui;color:#888;font-weight:600;text-transform:uppercase;padding:8px 0 4px;letter-spacing:0.5px;';
      this._propertyPanel.appendChild(paramHeader);

      node.params.forEach((param, pi) => {
        const row = document.createElement('div');
        row.style.cssText = 'padding:4px 0;';

        const label = document.createElement('div');
        label.textContent = param.name;
        label.style.cssText = 'font:11px/1 system-ui;color:#999;margin-bottom:3px;';
        row.appendChild(label);

        if (param.type === 'select') {
          const sel = document.createElement('select');
          sel.style.cssText = 'width:100%;padding:5px 8px;background:#0e0e1a;border:1px solid #333;color:#ccc;border-radius:4px;font:12px/1 system-ui;outline:none;cursor:pointer;';
          (param.options || []).forEach(opt => {
            const op = document.createElement('option');
            op.value = opt; op.textContent = opt;
            if (opt === param.default) op.selected = true;
            sel.appendChild(op);
          });
          sel.onchange = () => {
            node.params[pi].default = sel.value;
            this.state.pushHistory();
          };
          row.appendChild(sel);
        } else if (param.type === 'float') {
          const input = document.createElement('input');
          input.type = 'number';
          input.step = '0.01';
          input.value = param.default !== undefined ? param.default : 0;
          input.style.cssText = 'width:100%;padding:5px 8px;background:#0e0e1a;border:1px solid #333;color:#ccc;border-radius:4px;font:12px/1 system-ui;outline:none;box-sizing:border-box;';
          input.onchange = () => {
            node.params[pi].default = parseFloat(input.value);
            this.state.pushHistory();
          };
          row.appendChild(input);
        } else if (param.type === 'int') {
          const input = document.createElement('input');
          input.type = 'number';
          input.step = '1';
          input.value = param.default !== undefined ? param.default : 0;
          input.style.cssText = 'width:100%;padding:5px 8px;background:#0e0e1a;border:1px solid #333;color:#ccc;border-radius:4px;font:12px/1 system-ui;outline:none;box-sizing:border-box;';
          input.onchange = () => {
            node.params[pi].default = parseInt(input.value);
            this.state.pushHistory();
          };
          row.appendChild(input);
        } else if (param.type === 'bool') {
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = param.default === true || param.default === 'true';
          cb.style.cssText = 'margin:4px 0;cursor:pointer;';
          cb.onchange = () => {
            node.params[pi].default = cb.checked;
            this.state.pushHistory();
          };
          row.appendChild(cb);
        } else if (param.type === 'string') {
          const input = document.createElement('input');
          input.type = 'text';
          input.value = param.default || '';
          input.style.cssText = 'width:100%;padding:5px 8px;background:#0e0e1a;border:1px solid #333;color:#ccc;border-radius:4px;font:12px/1 system-ui;outline:none;box-sizing:border-box;';
          input.onchange = () => {
            node.params[pi].default = input.value;
            this.state.pushHistory();
          };
          row.appendChild(input);
        } else if (param.type === 'vec3') {
          const v = param.default || [0, 0, 0];
          const vecRow = document.createElement('div');
          vecRow.style.cssText = 'display:flex;gap:4px;';
          'XYZ'.split('').forEach((axis, ai) => {
            const inp = document.createElement('input');
            inp.type = 'number'; inp.step = '0.01';
            inp.value = v[ai] !== undefined ? v[ai] : 0;
            inp.style.cssText = 'flex:1;padding:4px 6px;background:#0e0e1a;border:1px solid #333;color:#ccc;border-radius:4px;font:11px/1 monospace;outline:none;width:33%;box-sizing:border-box;';
            inp.onchange = () => {
              const arr = node.params[pi].default || [0,0,0];
              arr[ai] = parseFloat(inp.value);
              node.params[pi].default = arr;
              this.state.pushHistory();
            };
            const wrap = document.createElement('div');
            wrap.style.cssText = 'display:flex;flex-direction:column;align-items:center;flex:1;';
            const axisLabel = document.createElement('span');
            axisLabel.textContent = axis;
            axisLabel.style.cssText = 'font:9px/1 monospace;color:#666;';
            wrap.appendChild(axisLabel);
            wrap.appendChild(inp);
            vecRow.appendChild(wrap);
          });
          row.appendChild(vecRow);
        } else if (param.type === 'color') {
          const c = param.default || [1, 1, 1];
          const colorRow = document.createElement('div');
          colorRow.style.cssText = 'display:flex;gap:4px;align-items:center;';
          const swatch = document.createElement('div');
          swatch.style.cssText = 'width:28px;height:28px;border-radius:4px;background:' + colorToHex(c) + ';border:1px solid #444;flex-shrink:0;cursor:pointer;';
          colorRow.appendChild(swatch);
          const hexInput = document.createElement('input');
          hexInput.type = 'text';
          hexInput.value = colorToHex(c);
          hexInput.style.cssText = 'flex:1;padding:5px 8px;background:#0e0e1a;border:1px solid #333;color:#ccc;border-radius:4px;font:11px/1 monospace;outline:none;';
          hexInput.onchange = () => {
            const h = hexInput.value.replace('#', '');
            if (h.length === 6) {
              const r = parseInt(h.slice(0,2), 16) / 255;
              const g = parseInt(h.slice(2,4), 16) / 255;
              const b = parseInt(h.slice(4,6), 16) / 255;
              node.params[pi].default = [r, g, b];
              swatch.style.background = hexInput.value;
              this.state.pushHistory();
            }
          };
          colorRow.appendChild(hexInput);
          row.appendChild(colorRow);
        }

        this._propertyPanel.appendChild(row);
      });
    }

    // Input info
    if (node.inputs.length > 0) {
      const inHeader = document.createElement('div');
      inHeader.textContent = 'Inputs';
      inHeader.style.cssText = 'font:11px/1 system-ui;color:#888;font-weight:600;text-transform:uppercase;padding:8px 0 4px;letter-spacing:0.5px;margin-top:6px;';
      this._propertyPanel.appendChild(inHeader);

      node.inputs.forEach(inp => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:3px 0;font:11px/1 system-ui;';
        const dot = document.createElement('span');
        dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:' + (PORT_COLORS[inp.type] || '#666') + ';display:inline-block;';
        row.appendChild(dot);
        row.innerHTML += '<span style="color:#aaa;">' + inp.name + '</span><span style="color:#555;margin-left:auto;">' + inp.type + '</span>';
        this._propertyPanel.appendChild(row);
      });
    }

    // Output info
    if (node.outputs.length > 0) {
      const outHeader = document.createElement('div');
      outHeader.textContent = 'Outputs';
      outHeader.style.cssText = 'font:11px/1 system-ui;color:#888;font-weight:600;text-transform:uppercase;padding:8px 0 4px;letter-spacing:0.5px;margin-top:6px;';
      this._propertyPanel.appendChild(outHeader);

      node.outputs.forEach(out => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;gap:6px;padding:3px 0;font:11px/1 system-ui;';
        const dot = document.createElement('span');
        dot.style.cssText = 'width:8px;height:8px;border-radius:50%;background:' + (PORT_COLORS[out.type] || '#666') + ';display:inline-block;';
        row.appendChild(dot);
        row.innerHTML += '<span style="color:#aaa;">' + out.name + '</span><span style="color:#555;margin-left:auto;">' + out.type + '</span>';
        this._propertyPanel.appendChild(row);
      });
    }
  }

  _bakeGeometry() {
    const msg = document.createElement('div');
    msg.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#12121e;border:1px solid #2a5a2a;border-radius:10px;padding:24px 36px;z-index:10001;text-align:center;box-shadow:0 16px 64px rgba(0,0,0,0.8);';
    msg.innerHTML = '<div style="color:#4ade80;font:24px/1;margin-bottom:8px;">✓</div><div style="color:#ccc;font:14px/1.4 system-ui;margin-bottom:4px;">Geometry baked successfully</div><div style="color:#555;font:11px/1 system-ui;">' + this.state.nodes.length + ' nodes processed</div>';
    document.body.appendChild(msg);
    this._drawPreviewMesh(true);
    setTimeout(() => { msg.style.opacity = '0'; msg.style.transition = 'opacity 0.3s'; setTimeout(() => msg.remove(), 300); }, 1800);
  }

  _drawPreviewMesh(baked) {
    const ctx = this._previewCanvas.getContext('2d');
    const w = this._previewCanvas.width;
    const h = this._previewCanvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    const grad = ctx.createRadialGradient(w/2, h/2, 0, w/2, h/2, 120);
    grad.addColorStop(0, baked ? '#0a1a0a' : '#0a0a14');
    grad.addColorStop(1, '#06060a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Grid
    ctx.strokeStyle = '#1a1a2e';
    ctx.lineWidth = 0.5;
    for (let x = 0; x < w; x += 20) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 20) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }

    // Sphere preview
    const cx = w / 2, cy = h / 2, r = 45;
    const grad2 = ctx.createRadialGradient(cx - 15, cy - 15, 5, cx, cy, r);
    if (baked) {
      grad2.addColorStop(0, '#4ade80');
      grad2.addColorStop(0.6, '#22c55e');
      grad2.addColorStop(1, '#145a2e');
    } else {
      grad2.addColorStop(0, '#3b82f6');
      grad2.addColorStop(0.6, '#2563eb');
      grad2.addColorStop(1, '#1a3a6a');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = grad2;
    ctx.fill();

    // Highlight
    ctx.beginPath();
    ctx.arc(cx - 10, cy - 12, 14, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fill();

    // Wireframe overlay on baked
    if (baked) {
      ctx.strokeStyle = 'rgba(74,222,128,0.2)';
      ctx.lineWidth = 0.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * Math.cos(a) * 0.6, r * 0.3, a, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Info
    ctx.fillStyle = '#444';
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(baked ? 'Baked ✓' : this.state.nodes.length + ' nodes', w / 2, h - 10);
  }

  destroy() {
    if (this._ro) this._ro.disconnect();
    document.removeEventListener('keydown', this._keydownHandler);
    document.removeEventListener('keyup', this._keyupHandler);
    if (this.container) this.container.innerHTML = '';
  }
}

window.VENGIANCE_GeometryNodes = VENGIANCE_GeometryNodes;
window.GEOM_NODES = GEOM_NODES;
window.GEOM_CATEGORIES = GEOM_CATEGORIES;

})();
`;
}

export { generateGeometryNodeEditorJS };
export function generateJS() { return generateGeometryNodeEditorJS(); }
