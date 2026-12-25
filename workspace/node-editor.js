// ============================================================================
// VENGIANCE Node Editor — SVG-based visual graph editor
// ============================================================================

class NodeEditorState {
  constructor() {
    this.nodes = [];
    this.connections = [];
    this.selection = new Set();
    this.history = [];
    this.historyIndex = -1;
    this.clipboard = [];
    this.nextNodeId = 1;
    this.viewport = { x: 0, y: 0, zoom: 1 };
  }

  pushHistory() {
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push({
      nodes: JSON.parse(JSON.stringify(this.nodes)),
      connections: JSON.parse(JSON.stringify(this.connections)),
    });
    this.historyIndex = this.history.length - 1;
    if (this.history.length > 200) {
      this.history.shift();
      this.historyIndex--;
    }
  }

  undo() {
    if (this.historyIndex > 0) {
      this.historyIndex--;
      const snap = this.history[this.historyIndex];
      this.nodes = JSON.parse(JSON.stringify(snap.nodes));
      this.connections = JSON.parse(JSON.stringify(snap.connections));
      return true;
    }
    return false;
  }

  redo() {
    if (this.historyIndex < this.history.length - 1) {
      this.historyIndex++;
      const snap = this.history[this.historyIndex];
      this.nodes = JSON.parse(JSON.stringify(snap.nodes));
      this.connections = JSON.parse(JSON.stringify(snap.connections));
      return true;
    }
    return false;
  }

  addNode(type, category, x, y, label) {
    const id = this.nextNodeId++;
    const node = {
      id,
      type,
      category,
      label: label || type,
      x,
      y,
      width: 180,
      inputs: [],
      outputs: [],
    };
    this.nodes.push(node);
    this.pushHistory();
    return node;
  }

  removeNode(id) {
    this.nodes = this.nodes.filter((n) => n.id !== id);
    this.connections = this.connections.filter(
      (c) => c.fromNode !== id && c.toNode !== id
    );
    this.selection.delete(id);
    this.pushHistory();
  }

  addConnection(fromNode, fromPort, toNode, toPort) {
    const exists = this.connections.some(
      (c) =>
        c.fromNode === fromNode &&
        c.fromPort === fromPort &&
        c.toNode === toNode &&
        c.toPort === toPort
    );
    if (exists) return false;
    this.connections = this.connections.filter(
      (c) => c.toNode !== toNode || c.toPort !== toPort
    );
    this.connections.push({ fromNode, fromPort, toNode, toPort });
    this.pushHistory();
    return true;
  }

  removeConnection(fromNode, fromPort, toNode, toPort) {
    this.connections = this.connections.filter(
      (c) =>
        !(
          c.fromNode === fromNode &&
          c.fromPort === fromPort &&
          c.toNode === toNode &&
          c.toPort === toPort
        )
    );
    this.pushHistory();
  }

  disconnectNode(id) {
    this.connections = this.connections.filter(
      (c) => c.fromNode !== id && c.toNode !== id
    );
    this.pushHistory();
  }

  copySelection() {
    this.clipboard = this.nodes
      .filter((n) => this.selection.has(n.id))
      .map((n) => JSON.parse(JSON.stringify(n)));
  }

  paste() {
    if (!this.clipboard.length) return;
    const idMap = {};
    const newNodes = [];
    for (const n of this.clipboard) {
      const newId = this.nextNodeId++;
      idMap[n.id] = newId;
      newNodes.push({
        ...JSON.parse(JSON.stringify(n)),
        id: newId,
        x: n.x + 40,
        y: n.y + 40,
      });
    }
    this.selection.clear();
    for (const n of newNodes) {
      this.nodes.push(n);
      this.selection.add(n.id);
    }
    this.pushHistory();
  }
}

function generateNodeEditorJS() {
  return `
// ============================================================================
// VENGIANCE Node Editor — generated module
// ============================================================================

(function() {
'use strict';

class NodeEditorState {
  constructor() {
    this.nodes = [];
    this.connections = [];
    this.selection = new Set();
    this.history = [];
    this.historyIndex = -1;
    this.clipboard = [];
    this.nextNodeId = 1;
    this.viewport = { x: 0, y: 0, zoom: 1 };
  }
  pushHistory() {
    this.history = this.history.slice(0, this.historyIndex + 1);
    this.history.push({ nodes: JSON.parse(JSON.stringify(this.nodes)), connections: JSON.parse(JSON.stringify(this.connections)) });
    this.historyIndex = this.history.length - 1;
    if (this.history.length > 200) { this.history.shift(); this.historyIndex--; }
  }
  undo() {
    if (this.historyIndex > 0) { this.historyIndex--; const snap = this.history[this.historyIndex]; this.nodes = JSON.parse(JSON.stringify(snap.nodes)); this.connections = JSON.parse(JSON.stringify(snap.connections)); return true; }
    return false;
  }
  redo() {
    if (this.historyIndex < this.history.length - 1) { this.historyIndex++; const snap = this.history[this.historyIndex]; this.nodes = JSON.parse(JSON.stringify(snap.nodes)); this.connections = JSON.parse(JSON.stringify(snap.connections)); return true; }
    return false;
  }
  addNode(type, category, x, y, label) {
    const id = this.nextNodeId++;
    const node = { id, type, category, label: label || type, x, y, width: 180, inputs: [], outputs: [] };
    this.nodes.push(node); this.pushHistory(); return node;
  }
  removeNode(id) {
    this.nodes = this.nodes.filter((n) => n.id !== id);
    this.connections = this.connections.filter((c) => c.fromNode !== id && c.toNode !== id);
    this.selection.delete(id); this.pushHistory();
  }
  addConnection(fromNode, fromPort, toNode, toPort) {
    const exists = this.connections.some((c) => c.fromNode === fromNode && c.fromPort === fromPort && c.toNode === toNode && c.toPort === toPort);
    if (exists) return false;
    this.connections = this.connections.filter((c) => c.toNode !== toNode || c.toPort !== toPort);
    this.connections.push({ fromNode, fromPort, toNode, toPort }); this.pushHistory(); return true;
  }
  removeConnection(fromNode, fromPort, toNode, toPort) {
    this.connections = this.connections.filter((c) => !(c.fromNode === fromNode && c.fromPort === fromPort && c.toNode === toNode && c.toPort === toPort));
    this.pushHistory();
  }
  disconnectNode(id) {
    this.connections = this.connections.filter((c) => c.fromNode !== id && c.toNode !== id); this.pushHistory();
  }
  copySelection() { this.clipboard = this.nodes.filter((n) => this.selection.has(n.id)).map((n) => JSON.parse(JSON.stringify(n))); }
  paste() {
    if (!this.clipboard.length) return;
    const idMap = {}; const newNodes = [];
    for (const n of this.clipboard) { const newId = this.nextNodeId++; idMap[n.id] = newId; newNodes.push({ ...JSON.parse(JSON.stringify(n)), id: newId, x: n.x + 40, y: n.y + 40 }); }
    this.selection.clear(); for (const n of newNodes) { this.nodes.push(n); this.selection.add(n.id); }
    this.pushHistory();
  }
}

const NODE_CATEGORIES = {
  input:     { color: '#22c55e', label: 'Input',     ports: { inputs: [], outputs: [{ name: 'value', type: 'float' }] } },
  math:      { color: '#3b82f6', label: 'Math',      ports: { inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] } },
  color:     { color: '#eab308', label: 'Color',     ports: { inputs: [{ name: 'rgb', type: 'vec3' }], outputs: [{ name: 'r', type: 'float' }, { name: 'g', type: 'float' }, { name: 'b', type: 'float' }] } },
  utility:   { color: '#a855f7', label: 'Utility',   ports: { inputs: [{ name: 'in', type: 'float' }], outputs: [{ name: 'out', type: 'float' }] } },
  procedural:{ color: '#f97316', label: 'Procedural',ports: { inputs: [{ name: 'seed', type: 'float' }, { name: 'uv', type: 'vec2' }], outputs: [{ name: 'value', type: 'float' }, { name: 'color', type: 'vec3' }] } },
  output:    { color: '#ef4444', label: 'Output',    ports: { inputs: [{ name: 'color', type: 'vec3' }], outputs: [] } },
  execution: { color: '#ff6b6b', label: 'Execution', ports: { inputs: [{ name: 'trigger', type: 'exec' }], outputs: [{ name: 'trigger', type: 'exec' }] } },
  action:    { color: '#ff4757', label: 'Action',    ports: { inputs: [{ name: 'object', type: 'object' }, { name: 'value', type: 'float' }], outputs: [{ name: 'done', type: 'exec' }] } },
  scene:     { color: '#2ed573', label: 'Scene',     ports: { inputs: [], outputs: [{ name: 'object', type: 'object' }] } },
};

const NODE_TYPES = {
  'Float':       { cat: 'input',      inputs: [], outputs: [{ name: 'value', type: 'float' }] },
  'Vec2':        { cat: 'input',      inputs: [], outputs: [{ name: 'value', type: 'vec2' }] },
  'Vec3':        { cat: 'input',      inputs: [], outputs: [{ name: 'value', type: 'vec3' }] },
  'Float Slider':{ cat: 'input',      inputs: [], outputs: [{ name: 'value', type: 'float' }], params: [{ name: 'value', type: 'range', min: 0, max: 1, default: 0.5 }] },
  'Add':         { cat: 'math',       inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Multiply':    { cat: 'math',       inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Subtract':    { cat: 'math',       inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Divide':      { cat: 'math',       inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Power':       { cat: 'math',       inputs: [{ name: 'base', type: 'float' }, { name: 'exp', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Clamp':       { cat: 'math',       inputs: [{ name: 'value', type: 'float' }, { name: 'min', type: 'float' }, { name: 'max', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Lerp':        { cat: 'math',       inputs: [{ name: 'a', type: 'float' }, { name: 'b', type: 'float' }, { name: 't', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Abs':         { cat: 'math',       inputs: [{ name: 'value', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Sin':         { cat: 'math',       inputs: [{ name: 'value', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Cos':         { cat: 'math',       inputs: [{ name: 'value', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'RGB':         { cat: 'color',      inputs: [{ name: 'r', type: 'float' }, { name: 'g', type: 'float' }, { name: 'b', type: 'float' }], outputs: [{ name: 'color', type: 'vec3' }] },
  'HSV':         { cat: 'color',      inputs: [{ name: 'h', type: 'float' }, { name: 's', type: 'float' }, { name: 'v', type: 'float' }], outputs: [{ name: 'color', type: 'vec3' }] },
  'Mix Colors':  { cat: 'color',      inputs: [{ name: 'a', type: 'vec3' }, { name: 'b', type: 'vec3' }, { name: 't', type: 'float' }], outputs: [{ name: 'color', type: 'vec3' }] },
  'Grayscale':   { cat: 'color',      inputs: [{ name: 'color', type: 'vec3' }], outputs: [{ name: 'gray', type: 'float' }] },
  'Invert':      { cat: 'color',      inputs: [{ name: 'color', type: 'vec3' }], outputs: [{ name: 'color', type: 'vec3' }] },
  'Noise':       { cat: 'procedural', inputs: [{ name: 'uv', type: 'vec2' }, { name: 'seed', type: 'float' }], outputs: [{ name: 'value', type: 'float' }] },
  'Voronoi':     { cat: 'procedural', inputs: [{ name: 'uv', type: 'vec2' }], outputs: [{ name: 'value', type: 'float' }, { name: 'color', type: 'vec3' }] },
  'Checkerboard':{ cat: 'procedural', inputs: [{ name: 'uv', type: 'vec2' }, { name: 'scale', type: 'float' }], outputs: [{ name: 'value', type: 'float' }] },
  'Gradient':    { cat: 'procedural', inputs: [{ name: 'uv', type: 'vec2' }], outputs: [{ name: 'value', type: 'float' }, { name: 'color', type: 'vec3' }] },
  'Fbm':         { cat: 'procedural', inputs: [{ name: 'uv', type: 'vec2' }, { name: 'octaves', type: 'float' }], outputs: [{ name: 'value', type: 'float' }] },
  'Preview':     { cat: 'output',     inputs: [{ name: 'color', type: 'vec3' }], outputs: [] },
  'Final Output':{ cat: 'output',     inputs: [{ name: 'color', type: 'vec3' }], outputs: [] },
  'To Float':    { cat: 'utility',    inputs: [{ name: 'vec', type: 'vec3' }], outputs: [{ name: 'x', type: 'float' }, { name: 'y', type: 'float' }, { name: 'z', type: 'float' }] },
  'To Vec3':     { cat: 'utility',    inputs: [{ name: 'x', type: 'float' }, { name: 'y', type: 'float' }, { name: 'z', type: 'float' }], outputs: [{ name: 'vec', type: 'vec3' }] },
  'Time':        { cat: 'input',      inputs: [], outputs: [{ name: 'seconds', type: 'float' }, { name: 'frame', type: 'float' }] },
  'UV Coord':    { cat: 'input',      inputs: [], outputs: [{ name: 'uv', type: 'vec2' }] },
  'Smoothstep':  { cat: 'math',       inputs: [{ name: 'edge0', type: 'float' }, { name: 'edge1', type: 'float' }, { name: 'value', type: 'float' }], outputs: [{ name: 'result', type: 'float' }] },
  'Normalize':   { cat: 'utility',    inputs: [{ name: 'vec', type: 'vec3' }], outputs: [{ name: 'vec', type: 'vec3' }] },
  'Dot Product': { cat: 'math',       inputs: [{ name: 'a', type: 'vec3' }, { name: 'b', type: 'vec3' }], outputs: [{ name: 'result', type: 'float' }] },
  'Cross Product':{ cat: 'math',      inputs: [{ name: 'a', type: 'vec3' }, { name: 'b', type: 'vec3' }], outputs: [{ name: 'result', type: 'vec3' }] },
};

const PORT_TYPE_COLORS = { float: '#94a3b8', vec2: '#60a5fa', vec3: '#c084fc', int: '#fb923c' };
const PORT_RADIUS = 6;
const NODE_HEADER_HEIGHT = 28;
const NODE_PADDING = 12;
const PORT_ROW_HEIGHT = 22;

function createNodeEditor(containerId, state) {
  const container = document.getElementById(containerId);
  if (!container) return null;
  if (!state) state = new NodeEditorState();

  let draggingNode = null;
  let dragOffset = { x: 0, y: 0 };
  let connecting = null;
  let panning = false;
  let panStart = { x: 0, y: 0 };
  let spaceHeld = false;
  let rubberBand = null;
  let selectionBox = null;
  let menuVisible = false;
  let paletteVisible = false;
  let paletteFilter = '';
  let paletteIndex = 0;

  const allTypes = Object.keys(NODE_TYPES);

  container.innerHTML = '';
  container.style.position = 'relative';
  container.style.overflow = 'hidden';
  container.style.background = '#0a0a0f';
  container.style.userSelect = 'none';

  const svgNS = 'http://www.w3.org/2000/svg';

  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', '100%');
  svg.style.position = 'absolute';
  svg.style.top = '0';
  svg.style.left = '0';
  container.appendChild(svg);

  const mainGroup = document.createElementNS(svgNS, 'g');
  svg.appendChild(mainGroup);

  const gridPattern = document.createElementNS(svgNS, 'defs');
  gridPattern.innerHTML = \`
    <pattern id="grid-small" width="20" height="20" patternUnits="userSpaceOnUse">
      <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#1a1a2e" stroke-width="0.5"/>
    </pattern>
    <pattern id="grid-large" width="100" height="100" patternUnits="userSpaceOnUse">
      <rect width="100" height="100" fill="url(#grid-small)"/>
      <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#1e1e3a" stroke-width="1"/>
    </pattern>
  \`;
  svg.insertBefore(gridPattern, mainGroup);

  const gridRect = document.createElementNS(svgNS, 'rect');
  gridRect.setAttribute('width', '10000');
  gridRect.setAttribute('height', '10000');
  gridRect.setAttribute('x', '-5000');
  gridRect.setAttribute('y', '-5000');
  gridRect.setAttribute('fill', 'url(#grid-large)');
  mainGroup.appendChild(gridRect);

  const connectionsGroup = document.createElementNS(svgNS, 'g');
  connectionsGroup.setAttribute('class', 'connections-layer');
  mainGroup.appendChild(connectionsGroup);

  const nodesGroup = document.createElementNS(svgNS, 'g');
  nodesGroup.setAttribute('class', 'nodes-layer');
  mainGroup.appendChild(nodesGroup);

  const tempLine = document.createElementNS(svgNS, 'path');
  tempLine.setAttribute('fill', 'none');
  tempLine.setAttribute('stroke', '#60a5fa');
  tempLine.setAttribute('stroke-width', '2');
  tempLine.setAttribute('stroke-dasharray', '6,4');
  tempLine.setAttribute('pointer-events', 'none');
  tempLine.style.display = 'none';
  svg.appendChild(tempLine);

  const rubberBandRect = document.createElementNS(svgNS, 'rect');
  rubberBandRect.setAttribute('fill', 'rgba(96,165,250,0.08)');
  rubberBandRect.setAttribute('stroke', '#60a5fa');
  rubberBandRect.setAttribute('stroke-width', '1');
  rubberBandRect.setAttribute('stroke-dasharray', '4,4');
  rubberBandRect.style.display = 'none';
  svg.appendChild(rubberBandRect);

  // --- Minimap ---
  const minimapContainer = document.createElement('div');
  minimapContainer.style.cssText = 'position:absolute;top:12px;right:12px;width:200px;height:140px;background:rgba(10,10,20,0.85);border:1px solid #333;border-radius:6px;overflow:hidden;z-index:50;pointer-events:auto;';
  container.appendChild(minimapContainer);

  const minimapSvg = document.createElementNS(svgNS, 'svg');
  minimapSvg.setAttribute('width', '200');
  minimapSvg.setAttribute('height', '140');
  minimapSvg.style.cssText = 'background:#080812;';
  minimapContainer.appendChild(minimapSvg);

  const minimapContent = document.createElementNS(svgNS, 'g');
  minimapSvg.appendChild(minimapContent);

  const minimapViewport = document.createElementNS(svgNS, 'rect');
  minimapViewport.setAttribute('fill', 'rgba(96,165,250,0.12)');
  minimapViewport.setAttribute('stroke', '#60a5fa');
  minimapViewport.setAttribute('stroke-width', '1.5');
  minimapContent.appendChild(minimapViewport);

  // --- Zoom indicator ---
  const zoomIndicator = document.createElement('div');
  zoomIndicator.style.cssText = 'position:absolute;bottom:12px;right:12px;background:rgba(10,10,20,0.85);border:1px solid #333;border-radius:6px;padding:4px 10px;color:#94a3b8;font:12px/1 monospace;z-index:50;';
  zoomIndicator.textContent = '100%';
  container.appendChild(zoomIndicator);

  // --- Context Menu ---
  const contextMenu = document.createElement('div');
  contextMenu.style.cssText = 'position:absolute;display:none;background:#12121e;border:1px solid #333;border-radius:6px;min-width:170px;z-index:100;box-shadow:0 8px 32px rgba(0,0,0,0.6);padding:4px 0;';
  container.appendChild(contextMenu);

  function showContextMenu(x, y, items) {
    contextMenu.innerHTML = '';
    items.forEach((item) => {
      if (item === '---') {
        const sep = document.createElement('div');
        sep.style.cssText = 'height:1px;background:#2a2a3e;margin:4px 10px;';
        contextMenu.appendChild(sep);
        return;
      }
      const btn = document.createElement('div');
      btn.textContent = item.label;
      btn.style.cssText = 'padding:7px 16px;color:#c8c8d8;font:13px/1 system-ui;cursor:pointer;transition:background 0.1s;';
      btn.onmouseenter = () => btn.style.background = '#1e1e3a';
      btn.onmouseleave = () => btn.style.background = 'transparent';
      btn.onclick = () => { hideContextMenu(); item.action(); };
      contextMenu.appendChild(btn);
    });
    const rect = container.getBoundingClientRect();
    let mx = x - rect.left;
    let my = y - rect.top;
    if (mx + 180 > rect.width) mx = rect.width - 185;
    if (my + contextMenu.children.length * 32 > rect.height) my = rect.height - contextMenu.children.length * 32 - 5;
    contextMenu.style.left = mx + 'px';
    contextMenu.style.top = my + 'px';
    contextMenu.style.display = 'block';
    menuVisible = true;
  }

  function hideContextMenu() {
    contextMenu.style.display = 'none';
    menuVisible = false;
  }

  // --- Search Palette ---
  const paletteOverlay = document.createElement('div');
  paletteOverlay.style.cssText = 'position:absolute;display:none;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.3);z-index:200;';
  container.appendChild(paletteOverlay);

  const palettePanel = document.createElement('div');
  palettePanel.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:340px;max-height:420px;background:#12121e;border:1px solid #333;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 16px 64px rgba(0,0,0,0.7);';
  paletteOverlay.appendChild(palettePanel);

  const paletteInput = document.createElement('input');
  paletteInput.placeholder = 'Search nodes...';
  paletteInput.style.cssText = 'width:100%;padding:12px 16px;background:#0e0e1a;border:none;border-bottom:1px solid #2a2a3e;color:#e0e0e8;font:14px/1.4 system-ui;outline:none;';
  palettePanel.appendChild(paletteInput);

  const paletteList = document.createElement('div');
  paletteList.style.cssText = 'overflow-y:auto;flex:1;max-height:360px;padding:4px 0;';
  palettePanel.appendChild(paletteList);

  function showPalette() {
    paletteVisible = true;
    paletteFilter = '';
    paletteIndex = 0;
    paletteInput.value = '';
    paletteOverlay.style.display = 'block';
    paletteInput.focus();
    renderPaletteList();
  }

  function hidePalette() {
    paletteVisible = false;
    paletteOverlay.style.display = 'none';
  }

  function renderPaletteList() {
    paletteList.innerHTML = '';
    const filter = paletteFilter.toLowerCase();
    const matches = allTypes.filter((t) => {
      const cat = NODE_TYPES[t].cat;
      const catLabel = NODE_CATEGORIES[cat].label;
      return t.toLowerCase().includes(filter) || catLabel.toLowerCase().includes(filter);
    });
    matches.forEach((typeName, i) => {
      const def = NODE_TYPES[typeName];
      const cat = NODE_CATEGORIES[def.cat];
      const item = document.createElement('div');
      item.style.cssText = 'padding:9px 16px;color:#c8c8d8;font:13px/1.3 system-ui;cursor:pointer;display:flex;align-items:center;gap:10px;transition:background 0.1s;' + (i === paletteIndex ? 'background:#1e1e3a;' : '');
      item.innerHTML = '<span style="width:10px;height:10px;border-radius:50%;background:' + cat.color + ';flex-shrink:0;"></span>' +
        '<span>' + typeName + ' <span style="color:#666;font-size:11px;">(' + cat.label + ')</span></span>';
      item.onmouseenter = () => { paletteIndex = i; renderPaletteList(); };
      item.onclick = () => { addNodeFromPalette(typeName); };
      paletteList.appendChild(item);
    });
    if (matches.length === 0) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:20px;text-align:center;color:#555;font:13px system-ui;';
      empty.textContent = 'No matching nodes';
      paletteList.appendChild(empty);
    }
  }

  function addNodeFromPalette(typeName) {
    const vp = state.viewport;
    const cx = (container.clientWidth / 2 - vp.x) / vp.zoom;
    const cy = (container.clientHeight / 2 - vp.y) / vp.zoom;
    const def = NODE_TYPES[typeName];
    const node = state.addNode(def.cat, def.cat, cx - 90, cy - 30, typeName);
    node.inputs = (def.inputs || []).map((p) => ({ ...p }));
    node.outputs = (def.outputs || []).map((p) => ({ ...p }));
    if (def.params) node.params = def.params.map((p) => ({ ...p, value: p.default }));
    state.selection.clear();
    state.selection.add(node.id);
    hidePalette();
    render();
  }

  paletteInput.addEventListener('input', () => {
    paletteFilter = paletteInput.value;
    paletteIndex = 0;
    renderPaletteList();
  });

  paletteInput.addEventListener('keydown', (e) => {
    const filter = paletteFilter.toLowerCase();
    const matches = allTypes.filter((t) => {
      const cat = NODE_TYPES[t].cat;
      return t.toLowerCase().includes(filter) || NODE_CATEGORIES[cat].label.toLowerCase().includes(filter);
    });
    if (e.key === 'ArrowDown') { e.preventDefault(); paletteIndex = Math.min(paletteIndex + 1, matches.length - 1); renderPaletteList(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIndex = Math.max(paletteIndex - 1, 0); renderPaletteList(); }
    else if (e.key === 'Enter') { e.preventDefault(); if (matches[paletteIndex]) addNodeFromPalette(matches[paletteIndex]); }
    else if (e.key === 'Escape') { hidePalette(); }
  });

  paletteOverlay.addEventListener('click', (e) => { if (e.target === paletteOverlay) hidePalette(); });

  // --- Port geometry ---
  function getNodeHeaderHeight() { return NODE_HEADER_HEIGHT; }
  function getPortY(index) { return NODE_HEADER_HEIGHT + NODE_PADDING + index * PORT_ROW_HEIGHT + PORT_RADIUS; }
  function getNodeHeight(node) {
    const maxPorts = Math.max(node.inputs.length, node.outputs.length);
    return NODE_HEADER_HEIGHT + NODE_PADDING * 2 + maxPorts * PORT_ROW_HEIGHT;
  }

  function getInputPortPos(node, index) {
    return { x: node.x, y: node.y + getPortY(index) };
  }
  function getOutputPortPos(node, index) {
    return { x: node.x + node.width, y: node.y + getPortY(index) };
  }

  // --- Bezier path ---
  function bezierPath(x1, y1, x2, y2) {
    const dx = Math.abs(x2 - x1) * 0.5;
    const cp1x = x1 + dx;
    const cp2x = x2 - dx;
    return 'M' + x1 + ',' + y1 + ' C' + cp1x + ',' + y1 + ' ' + cp2x + ',' + y2 + ' ' + x2 + ',' + y2;
  }

  // --- Port type validation ---
  function canConnect(outType, inType) {
    if (outType === inType) return true;
    const hierarchy = { float: 0, vec2: 1, vec3: 2 };
    return hierarchy[outType] !== undefined && hierarchy[inType] !== undefined;
  }

  // --- Render ---
  function render() {
    const vp = state.viewport;
    mainGroup.setAttribute('transform', 'translate(' + vp.x + ',' + vp.y + ') scale(' + vp.zoom + ')');
    zoomIndicator.textContent = Math.round(vp.zoom * 100) + '%';

    connectionsGroup.innerHTML = '';
    nodesGroup.innerHTML = '';

    // Draw connections
    state.connections.forEach((conn) => {
      const fromNode = state.nodes.find((n) => n.id === conn.fromNode);
      const toNode = state.nodes.find((n) => n.id === conn.toNode);
      if (!fromNode || !toNode) return;
      const fromIdx = fromNode.outputs.findIndex((p) => p.name === conn.fromPort);
      const toIdx = toNode.inputs.findIndex((p) => p.name === conn.toPort);
      if (fromIdx < 0 || toIdx < 0) return;
      const p1 = getOutputPortPos(fromNode, fromIdx);
      const p2 = getInputPortPos(toNode, toIdx);
      const fromType = fromNode.outputs[fromIdx].type;
      const color = PORT_TYPE_COLORS[fromType] || '#60a5fa';
      const path = document.createElementNS(svgNS, 'path');
      path.setAttribute('d', bezierPath(p1.x, p1.y, p2.x, p2.y));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2.5');
      path.setAttribute('stroke-opacity', '0.7');
      path.style.cursor = 'pointer';
      path.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        state.removeConnection(conn.fromNode, conn.fromPort, conn.toNode, conn.toPort);
        render();
      });
      connectionsGroup.appendChild(path);
    });

    // Draw nodes
    state.nodes.forEach((node) => {
      const cat = NODE_CATEGORIES[node.category] || NODE_CATEGORIES.utility;
      const isSelected = state.selection.has(node.id);
      const h = getNodeHeight(node);

      const g = document.createElementNS(svgNS, 'g');
      g.setAttribute('transform', 'translate(' + node.x + ',' + node.y + ')');
      g.setAttribute('data-node-id', node.id);

      // Shadow
      const shadow = document.createElementNS(svgNS, 'rect');
      shadow.setAttribute('x', '2');
      shadow.setAttribute('y', '3');
      shadow.setAttribute('width', node.width);
      shadow.setAttribute('height', h);
      shadow.setAttribute('rx', '8');
      shadow.setAttribute('fill', 'rgba(0,0,0,0.35)');
      g.appendChild(shadow);

      // Body
      const body = document.createElementNS(svgNS, 'rect');
      body.setAttribute('width', node.width);
      body.setAttribute('height', h);
      body.setAttribute('rx', '8');
      body.setAttribute('fill', '#14141e');
      body.setAttribute('stroke', isSelected ? '#60a5fa' : '#2a2a3e');
      body.setAttribute('stroke-width', isSelected ? '2' : '1');
      g.appendChild(body);

      // Header
      const header = document.createElementNS(svgNS, 'rect');
      header.setAttribute('width', node.width);
      header.setAttribute('height', NODE_HEADER_HEIGHT);
      header.setAttribute('rx', '8');
      header.setAttribute('fill', cat.color);
      header.setAttribute('fill-opacity', '0.85');
      g.appendChild(header);

      const headerCover = document.createElementNS(svgNS, 'rect');
      headerCover.setAttribute('y', '12');
      headerCover.setAttribute('width', node.width);
      headerCover.setAttribute('height', '16');
      headerCover.setAttribute('fill', cat.color);
      headerCover.setAttribute('fill-opacity', '0.85');
      g.appendChild(headerCover);

      // Title
      const title = document.createElementNS(svgNS, 'text');
      title.setAttribute('x', node.width / 2);
      title.setAttribute('y', NODE_HEADER_HEIGHT / 2 + 1);
      title.setAttribute('text-anchor', 'middle');
      title.setAttribute('dominant-baseline', 'central');
      title.setAttribute('fill', '#fff');
      title.setAttribute('font-size', '12');
      title.setAttribute('font-weight', '600');
      title.setAttribute('font-family', 'system-ui, sans-serif');
      title.setAttribute('pointer-events', 'none');
      title.textContent = node.label;
      g.appendChild(title);

      // Input ports
      node.inputs.forEach((port, i) => {
        const py = getPortY(i);
        const circle = document.createElementNS(svgNS, 'circle');
        circle.setAttribute('cx', '0');
        circle.setAttribute('cy', py);
        circle.setAttribute('r', PORT_RADIUS);
        circle.setAttribute('fill', '#14141e');
        circle.setAttribute('stroke', PORT_TYPE_COLORS[port.type] || '#94a3b8');
        circle.setAttribute('stroke-width', '2');
        circle.style.cursor = 'crosshair';
        circle.setAttribute('data-port', 'input');
        circle.setAttribute('data-port-name', port.name);
        circle.setAttribute('data-port-type', port.type);
        circle.setAttribute('data-node-id', node.id);

        circle.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          connecting = { type: 'input', nodeId: node.id, portName: port.name, portType: port.type, portIndex: i };
          tempLine.style.display = '';
        });

        g.appendChild(circle);

        const label = document.createElementNS(svgNS, 'text');
        label.setAttribute('x', '14');
        label.setAttribute('y', py + 1);
        label.setAttribute('dominant-baseline', 'central');
        label.setAttribute('fill', '#888');
        label.setAttribute('font-size', '11');
        label.setAttribute('font-family', 'system-ui, sans-serif');
        label.setAttribute('pointer-events', 'none');
        label.textContent = port.name;
        g.appendChild(label);
      });

      // Output ports
      node.outputs.forEach((port, i) => {
        const py = getPortY(i);
        const circle = document.createElementNS(svgNS, 'circle');
        circle.setAttribute('cx', node.width);
        circle.setAttribute('cy', py);
        circle.setAttribute('r', PORT_RADIUS);
        circle.setAttribute('fill', '#14141e');
        circle.setAttribute('stroke', PORT_TYPE_COLORS[port.type] || '#94a3b8');
        circle.setAttribute('stroke-width', '2');
        circle.style.cursor = 'crosshair';
        circle.setAttribute('data-port', 'output');
        circle.setAttribute('data-port-name', port.name);
        circle.setAttribute('data-port-type', port.type);
        circle.setAttribute('data-node-id', node.id);

        circle.addEventListener('mousedown', (e) => {
          if (e.button !== 0) return;
          e.stopPropagation();
          connecting = { type: 'output', nodeId: node.id, portName: port.name, portType: port.type, portIndex: i };
          tempLine.style.display = '';
        });

        g.appendChild(circle);

        const label = document.createElementNS(svgNS, 'text');
        label.setAttribute('x', node.width - 14);
        label.setAttribute('y', py + 1);
        label.setAttribute('text-anchor', 'end');
        label.setAttribute('dominant-baseline', 'central');
        label.setAttribute('fill', '#888');
        label.setAttribute('font-size', '11');
        label.setAttribute('font-family', 'system-ui, sans-serif');
        label.setAttribute('pointer-events', 'none');
        label.textContent = port.name;
        g.appendChild(label);
      });

      // Node interactions
      const headerArea = document.createElementNS(svgNS, 'rect');
      headerArea.setAttribute('width', node.width);
      headerArea.setAttribute('height', NODE_HEADER_HEIGHT);
      headerArea.setAttribute('fill', 'transparent');
      headerArea.style.cursor = 'grab';
      g.appendChild(headerArea);

      headerArea.addEventListener('mousedown', (e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (!e.shiftKey && !state.selection.has(node.id)) {
          state.selection.clear();
        }
        state.selection.add(node.id);
        draggingNode = node;
        const vp = state.viewport;
        dragOffset.x = (e.clientX - vp.x) / vp.zoom - node.x;
        dragOffset.y = (e.clientY - vp.y) / vp.zoom - node.y;
        headerArea.style.cursor = 'grabbing';
        render();
      });

      nodesGroup.appendChild(g);
    });

    updateMinimap();
  }

  function updateMinimap() {
    minimapContent.innerHTML = '';
    if (state.nodes.length === 0) {
      minimapViewport.setAttribute('x', 0);
      minimapViewport.setAttribute('y', 0);
      minimapViewport.setAttribute('width', 200);
      minimapViewport.setAttribute('height', 140);
      return;
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    state.nodes.forEach((n) => {
      const h = getNodeHeight(n);
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + n.width > maxX) maxX = n.x + n.width;
      if (n.y + h > maxY) maxY = n.y + h;
    });

    const pad = 60;
    minX -= pad; minY -= pad; maxX += pad; maxY += pad;
    const gw = maxX - minX || 1;
    const gh = maxY - minY || 1;
    const scale = Math.min(200 / gw, 140 / gh);

    state.nodes.forEach((n) => {
      const cat = NODE_CATEGORIES[n.category] || NODE_CATEGORIES.utility;
      const h = getNodeHeight(n);
      const r = document.createElementNS(svgNS, 'rect');
      r.setAttribute('x', (n.x - minX) * scale);
      r.setAttribute('y', (n.y - minY) * scale);
      r.setAttribute('width', n.width * scale);
      r.setAttribute('height', h * scale);
      r.setAttribute('rx', '2');
      r.setAttribute('fill', cat.color);
      r.setAttribute('fill-opacity', '0.7');
      minimapContent.appendChild(r);
    });

    state.connections.forEach((conn) => {
      const fromNode = state.nodes.find((n) => n.id === conn.fromNode);
      const toNode = state.nodes.find((n) => n.id === conn.toNode);
      if (!fromNode || !toNode) return;
      const fromIdx = fromNode.outputs.findIndex((p) => p.name === conn.fromPort);
      const toIdx = toNode.inputs.findIndex((p) => p.name === conn.toPort);
      if (fromIdx < 0 || toIdx < 0) return;
      const p1 = getOutputPortPos(fromNode, fromIdx);
      const p2 = getInputPortPos(toNode, toIdx);
      const line = document.createElementNS(svgNS, 'line');
      line.setAttribute('x1', (p1.x - minX) * scale);
      line.setAttribute('y1', (p1.y - minY) * scale);
      line.setAttribute('x2', (p2.x - minX) * scale);
      line.setAttribute('y2', (p2.y - minY) * scale);
      line.setAttribute('stroke', '#60a5fa');
      line.setAttribute('stroke-width', '1');
      line.setAttribute('stroke-opacity', '0.5');
      minimapContent.appendChild(line);
    });

    const vp = state.viewport;
    const vw = container.clientWidth / vp.zoom;
    const vh = container.clientHeight / vp.zoom;
    const vpx = -vp.x / vp.zoom;
    const vpy = -vp.y / vp.zoom;
    minimapViewport.setAttribute('x', (vpx - minX) * scale);
    minimapViewport.setAttribute('y', (vpy - minY) * scale);
    minimapViewport.setAttribute('width', vw * scale);
    minimapViewport.setAttribute('height', vh * scale);
  }

  // --- Auto-layout ---
  function autoLayout(dir) {
    if (state.nodes.length === 0) return;
    const nodeMap = {};
    state.nodes.forEach((n) => { nodeMap[n.id] = n; });

    const inDeg = {};
    const adj = {};
    state.nodes.forEach((n) => { inDeg[n.id] = 0; adj[n.id] = []; });
    state.connections.forEach((c) => {
      if (inDeg[c.toNode] !== undefined) inDeg[c.toNode]++;
      if (adj[c.fromNode]) adj[c.fromNode].push(c.toNode);
    });

    const layers = [];
    let queue = state.nodes.filter((n) => inDeg[n.id] === 0).map((n) => n.id);
    const visited = new Set();
    while (queue.length > 0) {
      layers.push([...queue]);
      queue.forEach((id) => visited.add(id));
      const next = [];
      queue.forEach((id) => {
        (adj[id] || []).forEach((cid) => {
          inDeg[cid]--;
          if (inDeg[cid] === 0 && !visited.has(cid)) next.push(cid);
        });
      });
      queue = next;
    }
    state.nodes.forEach((n) => { if (!visited.has(n.id)) layers.push([n.id]); });

    const gap = dir === 'h' ? 280 : 120;
    const startGap = dir === 'h' ? 100 : 80;
    layers.forEach((layer, li) => {
      const offset = dir === 'h'
        ? { x: startGap + li * gap, y: 60 }
        : { x: 60, y: startGap + li * gap };
      layer.forEach((nid, ni) => {
        const n = nodeMap[nid];
        if (!n) return;
        n.x = offset.x;
        n.y = offset.y + ni * 100;
      });
    });
    state.pushHistory();
    render();
  }

  // --- Mouse events ---
  svg.addEventListener('mousedown', (e) => {
    hideContextMenu();
    if (paletteVisible) return;

    if (e.button === 1 || (e.button === 0 && spaceHeld)) {
      panning = true;
      panStart.x = e.clientX - state.viewport.x;
      panStart.y = e.clientY - state.viewport.y;
      svg.style.cursor = 'grabbing';
      return;
    }

    if (e.button === 0 && !spaceHeld && !connecting) {
      const rect = svg.getBoundingClientRect();
      const vp = state.viewport;
      const mx = (e.clientX - rect.left - vp.x) / vp.zoom;
      const my = (e.clientY - rect.top - vp.y) / vp.zoom;
      rubberBand = { x1: mx, y1: my, x2: mx, y2: my };
      rubberBandRect.style.display = '';
      if (!e.shiftKey) state.selection.clear();
      render();
    }
  });

  svg.addEventListener('mousemove', (e) => {
    if (panning) {
      state.viewport.x = e.clientX - panStart.x;
      state.viewport.y = e.clientY - panStart.y;
      render();
      return;
    }

    if (draggingNode) {
      const vp = state.viewport;
      const mx = (e.clientX - vp.x) / vp.zoom;
      const my = (e.clientY - vp.y) / vp.zoom;
      const dx = mx - dragOffset.x - draggingNode.x;
      const dy = my - dragOffset.y - draggingNode.y;
      state.selection.forEach((sid) => {
        const sn = state.nodes.find((n) => n.id === sid);
        if (sn) { sn.x += dx; sn.y += dy; }
      });
      render();
      return;
    }

    if (connecting) {
      const rect = svg.getBoundingClientRect();
      const vp = state.viewport;
      const mx = (e.clientX - rect.left - vp.x) / vp.zoom;
      const my = (e.clientY - rect.top - vp.y) / vp.zoom;
      let sx, sy;
      if (connecting.type === 'output') {
        const n = state.nodes.find((nd) => nd.id === connecting.nodeId);
        const p = getOutputPortPos(n, connecting.portIndex);
        sx = p.x; sy = p.y;
      } else {
        const n = state.nodes.find((nd) => nd.id === connecting.nodeId);
        const p = getInputPortPos(n, connecting.portIndex);
        sx = p.x; sy = p.y;
      }
      tempLine.setAttribute('d', bezierPath(sx, sy, mx, my));
      return;
    }

    if (rubberBand) {
      const rect = svg.getBoundingClientRect();
      const vp = state.viewport;
      const mx = (e.clientX - rect.left - vp.x) / vp.zoom;
      const my = (e.clientY - rect.top - vp.y) / vp.zoom;
      rubberBand.x2 = mx;
      rubberBand.y2 = my;
      const bx = Math.min(rubberBand.x1, rubberBand.x2);
      const by = Math.min(rubberBand.y1, rubberBand.y2);
      const bw = Math.abs(rubberBand.x2 - rubberBand.x1);
      const bh = Math.abs(rubberBand.y2 - rubberBand.y1);
      rubberBandRect.setAttribute('x', bx);
      rubberBandRect.setAttribute('y', by);
      rubberBandRect.setAttribute('width', bw);
      rubberBandRect.setAttribute('height', bh);
    }
  });

  svg.addEventListener('mouseup', (e) => {
    if (panning) {
      panning = false;
      svg.style.cursor = '';
      return;
    }

    if (draggingNode) {
      state.pushHistory();
      draggingNode = null;
      render();
      return;
    }

    if (connecting) {
      tempLine.style.display = 'none';
      const target = document.elementFromPoint(e.clientX, e.clientY);
      if (target && target.getAttribute('data-port')) {
        const targetType = target.getAttribute('data-port');
        const targetNodeId = parseInt(target.getAttribute('data-node-id'));
        const targetPortName = target.getAttribute('data-port-name');
        const targetPortType = target.getAttribute('data-port-type');

        if (targetType !== connecting.type && targetNodeId !== connecting.nodeId) {
          if (canConnect(connecting.portType, targetPortType)) {
            if (connecting.type === 'output') {
              state.addConnection(connecting.nodeId, connecting.portName, targetNodeId, targetPortName);
            } else {
              state.addConnection(targetNodeId, targetPortName, connecting.nodeId, connecting.portName);
            }
          }
        }
      }
      connecting = null;
      render();
      return;
    }

    if (rubberBand) {
      const bx = Math.min(rubberBand.x1, rubberBand.x2);
      const by = Math.min(rubberBand.y1, rubberBand.y2);
      const bw = Math.abs(rubberBand.x2 - rubberBand.x1);
      const bh = Math.abs(rubberBand.y2 - rubberBand.y1);
      if (bw > 4 || bh > 4) {
        state.nodes.forEach((n) => {
          const nh = getNodeHeight(n);
          if (n.x + n.width > bx && n.x < bx + bw && n.y + nh > by && n.y < by + bh) {
            state.selection.add(n.id);
          }
        });
      }
      rubberBand = null;
      rubberBandRect.style.display = 'none';
      render();
    }
  });

  svg.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = svg.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const vp = state.viewport;
    const oldZoom = vp.zoom;
    const factor = e.deltaY > 0 ? 0.92 : 1.08;
    vp.zoom = Math.max(0.1, Math.min(5, vp.zoom * factor));
    vp.x = mx - (mx - vp.x) * (vp.zoom / oldZoom);
    vp.y = my - (my - vp.y) * (vp.zoom / oldZoom);
    render();
  }, { passive: false });

  container.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    const rect = container.getBoundingClientRect();
    const vp = state.viewport;
    const mx = (e.clientX - rect.left - vp.x) / vp.zoom;
    const my = (e.clientY - rect.top - vp.y) / vp.zoom;

    const hoveredNode = state.nodes.find((n) => {
      const nh = getNodeHeight(n);
      return mx >= n.x && mx <= n.x + n.width && my >= n.y && my <= n.y + nh;
    });

    const items = [
      { label: 'Add Node', action: () => showPalette() },
    ];

    if (hoveredNode) {
      items.push('---');
      items.push({ label: 'Delete', action: () => {
        state.selection.forEach((sid) => state.removeNode(sid));
        render();
      }});
      items.push({ label: 'Disconnect', action: () => {
        state.selection.forEach((sid) => state.disconnectNode(sid));
        render();
      }});
    }

    items.push('---');
    items.push({ label: 'Copy', action: () => { state.copySelection(); } });
    items.push({ label: 'Paste', action: () => { state.paste(); render(); } });
    items.push('---');
    items.push({ label: 'Undo', action: () => { state.undo(); render(); } });
    items.push({ label: 'Redo', action: () => { state.redo(); render(); } });
    items.push('---');
    items.push({ label: 'Layout Vertical', action: () => autoLayout('v') });
    items.push({ label: 'Layout Horizontal', action: () => autoLayout('h') });

    showContextMenu(e.clientX, e.clientY, items);
  });

  // --- Keyboard ---
  document.addEventListener('keydown', (e) => {
    if (paletteVisible) return;
    if (e.key === ' ') { spaceHeld = true; svg.style.cursor = 'grab'; e.preventDefault(); }
    if (e.key === 'Tab') { e.preventDefault(); showPalette(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); state.undo(); render(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); state.redo(); render(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'c') { state.copySelection(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'v') { state.paste(); render(); }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (document.activeElement === paletteInput) return;
      state.selection.forEach((sid) => state.removeNode(sid));
      render();
    }
    if (e.key === 'Escape') { state.selection.clear(); hidePalette(); hideContextMenu(); render(); }
    if ((e.ctrlKey || e.metaKey) && e.key === 'a') {
      e.preventDefault();
      state.nodes.forEach((n) => state.selection.add(n.id));
      render();
    }
  });

  document.addEventListener('keyup', (e) => {
    if (e.key === ' ') { spaceHeld = false; svg.style.cursor = ''; }
  });

  // --- Click outside to deselect ---
  svg.addEventListener('click', (e) => {
    if (e.target === svg || e.target === gridRect) {
      if (!e.shiftKey) {
        state.selection.clear();
        render();
      }
    }
  });

  // --- Resize observer ---
  const ro = new ResizeObserver(() => render());
  ro.observe(container);

  // Initial render
  if (state.history.length === 0) state.pushHistory();
  render();

  return {
    render,
    autoLayout,
    addNode(typeName, x, y) { addNodeFromPalette(typeName); },
    destroy() { ro.disconnect(); container.innerHTML = ''; },
  };
}

// Expose
window.NodeEditorState = NodeEditorState;
window.createNodeEditor = createNodeEditor;
window.NODE_TYPES = NODE_TYPES;
window.NODE_CATEGORIES = NODE_CATEGORIES;

})();
`;
}

export { generateNodeEditorJS, NodeEditorState };

export function generateJS() { return generateNodeEditorJS(); }
