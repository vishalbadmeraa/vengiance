// Shader Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateShaderEditorJS() {
  return `
// ============================================================================
// VENGIANCE Shader/Material Node Editor — SVG-based visual shader graph
// ============================================================================

(function () {
'use strict';

// ─── EventBus ───────────────────────────────────────────────────────────────

window.VENGIANCE = window.VENGIANCE || {};
window.VENGIANCE.EventBus = window.VENGIANCE.EventBus || {
  _listeners: {},
  on(event, cb) { if (!this._listeners[event]) this._listeners[event] = []; this._listeners[event].push(cb); return this; },
  off(event, cb) { if (!this._listeners[event]) return; this._listeners[event] = this._listeners[event].filter(l => l !== cb); return this; },
  emit(event, data) { if (!this._listeners[event]) return; this._listeners[event].forEach(cb => cb(data)); return this; }
};

// ─── Shader Node Definitions ────────────────────────────────────────────────

const SHADER_TYPES = {
  'Principled BSDF': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Base Color', type: 'color', default: [0.8, 0.8, 0.8] },
      { name: 'Subsurface', type: 'value', default: 0 },
      { name: 'Subsurface Color', type: 'color', default: [0.8, 0.8, 0.8] },
      { name: 'Subsurface Radius', type: 'vector', default: [1, 0.2, 0.1] },
      { name: 'Metallic', type: 'value', default: 0 },
      { name: 'Specular', type: 'value', default: 0.5 },
      { name: 'Specular Tint', type: 'value', default: 0 },
      { name: 'Roughness', type: 'value', default: 0.5 },
      { name: 'Anisotropic', type: 'value', default: 0 },
      { name: 'Anisotropic Rotation', type: 'value', default: 0 },
      { name: 'Sheen', type: 'value', default: 0 },
      { name: 'Sheen Tint', type: 'value', default: 0.5 },
      { name: 'Clearcoat', type: 'value', default: 0 },
      { name: 'Clearcoat Roughness', type: 'value', default: 0.03 },
      { name: 'IOR', type: 'value', default: 1.45 },
      { name: 'Transmission', type: 'value', default: 0 },
      { name: 'Transmission Roughness', type: 'value', default: 0 },
      { name: 'Emission', type: 'color', default: [0, 0, 0] },
      { name: 'Emission Strength', type: 'value', default: 1 },
      { name: 'Alpha', type: 'value', default: 1 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
      { name: 'Clearcoat Normal', type: 'vector', default: [0, 0, 1] },
      { name: 'Tangent', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'BSDF', type: 'shader' }]
  },
  'Diffuse BSDF': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Color', type: 'color', default: [0.8, 0.8, 0.8] },
      { name: 'Roughness', type: 'value', default: 0.5 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'BSDF', type: 'shader' }]
  },
  'Glossy BSDF': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Color', type: 'color', default: [0.8, 0.8, 0.8] },
      { name: 'Roughness', type: 'value', default: 0.25 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'BSDF', type: 'shader' }]
  },
  'Glass BSDF': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Color', type: 'color', default: [0.8, 0.8, 0.8] },
      { name: 'Roughness', type: 'value', default: 0 },
      { name: 'IOR', type: 'value', default: 1.45 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'BSDF', type: 'shader' }]
  },
  'Transparent BSDF': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Color', type: 'color', default: [0.8, 0.8, 0.8] },
      { name: 'Roughness', type: 'value', default: 0 },
      { name: 'IOR', type: 'value', default: 1.45 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'BSDF', type: 'shader' }]
  },
  'Emission': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Color', type: 'color', default: [1, 1, 1] },
      { name: 'Strength', type: 'value', default: 1 },
    ],
    outputs: [{ name: 'Emission', type: 'shader' }]
  },
  'Mix Shader': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Fac', type: 'value', default: 0.5 },
      { name: 'Shader 1', type: 'shader' },
      { name: 'Shader 2', type: 'shader' },
    ],
    outputs: [{ name: 'Shader', type: 'shader' }]
  },
  'Add Shader': {
    cat: 'shader', color: '#22c55e',
    inputs: [
      { name: 'Shader 1', type: 'shader' },
      { name: 'Shader 2', type: 'shader' },
    ],
    outputs: [{ name: 'Shader', type: 'shader' }]
  },
  'RGB Curves': {
    cat: 'color', color: '#eab308',
    inputs: [
      { name: 'Fac', type: 'value', default: 1 },
      { name: 'Color', type: 'color', default: [1, 1, 1] },
    ],
    outputs: [{ name: 'Color', type: 'color' }]
  },
  'Hue/Saturation': {
    cat: 'color', color: '#eab308',
    inputs: [
      { name: 'Fac', type: 'value', default: 1 },
      { name: 'Color', type: 'color', default: [1, 1, 1] },
      { name: 'Hue', type: 'value', default: 0.5 },
      { name: 'Saturation', type: 'value', default: 1 },
      { name: 'Value', type: 'value', default: 1 },
    ],
    outputs: [{ name: 'Color', type: 'color' }]
  },
  'Brightness/Contrast': {
    cat: 'color', color: '#eab308',
    inputs: [
      { name: 'Color', type: 'color', default: [1, 1, 1] },
      { name: 'Brightness', type: 'value', default: 0 },
      { name: 'Contrast', type: 'value', default: 0 },
    ],
    outputs: [{ name: 'Color', type: 'color' }]
  },
  'Gamma': {
    cat: 'color', color: '#eab308',
    inputs: [
      { name: 'Color', type: 'color', default: [1, 1, 1] },
      { name: 'Gamma', type: 'value', default: 1 },
    ],
    outputs: [{ name: 'Color', type: 'color' }]
  },
  'Normal Map': {
    cat: 'vector', color: '#60a5fa',
    inputs: [
      { name: 'Strength', type: 'value', default: 1 },
      { name: 'Color', type: 'color', default: [0.5, 0.5, 1] },
    ],
    outputs: [{ name: 'Normal', type: 'vector' }]
  },
  'Bump': {
    cat: 'vector', color: '#60a5fa',
    inputs: [
      { name: 'Strength', type: 'value', default: 1 },
      { name: 'Height', type: 'value', default: 0 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'Normal', type: 'vector' }]
  },
  'Displacement': {
    cat: 'vector', color: '#60a5fa',
    inputs: [
      { name: 'Height', type: 'value', default: 0 },
      { name: 'Midlevel', type: 'value', default: 0.5 },
      { name: 'Scale', type: 'value', default: 0.5 },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'Displacement', type: 'vector' }]
  },
  'Texture Coordinate': {
    cat: 'input', color: '#94a3b8',
    inputs: [],
    outputs: [
      { name: 'Generated', type: 'vector' },
      { name: 'Normal', type: 'vector' },
      { name: 'UV', type: 'vector' },
      { name: 'Object', type: 'vector' },
      { name: 'Camera', type: 'vector' },
      { name: 'Window', type: 'vector' },
      { name: 'Reflection', type: 'vector' },
    ]
  },
  'Mapping': {
    cat: 'vector', color: '#60a5fa',
    inputs: [
      { name: 'Vector', type: 'vector', default: [0, 0, 0] },
    ],
    outputs: [{ name: 'Vector', type: 'vector' }],
    params: [
      { name: 'Location', type: 'vec3', default: [0, 0, 0] },
      { name: 'Rotation', type: 'vec3', default: [0, 0, 0] },
      { name: 'Scale', type: 'vec3', default: [1, 1, 1] },
    ]
  },
  'Value': {
    cat: 'input', color: '#94a3b8',
    inputs: [],
    outputs: [{ name: 'Value', type: 'value' }],
    params: [{ name: 'Value', type: 'float', default: 0.5, min: 0, max: 1 }]
  },
  'RGB': {
    cat: 'input', color: '#94a3b8',
    inputs: [],
    outputs: [{ name: 'Color', type: 'color' }],
    params: [{ name: 'Color', type: 'color', default: [1, 0, 0] }]
  },
  'Math': {
    cat: 'math', color: '#3b82f6',
    inputs: [
      { name: 'Value 1', type: 'value', default: 0 },
      { name: 'Value 2', type: 'value', default: 0 },
    ],
    outputs: [{ name: 'Value', type: 'value' }],
    params: [{ name: 'Operation', type: 'select', default: 'Add', options: ['Add', 'Subtract', 'Multiply', 'Divide', 'Power', 'Log', 'Sqrt', 'Absolute', 'Minimum', 'Maximum', 'Less Than', 'Greater Than', 'Round', 'Floor', 'Ceil', 'Modulo', 'Sine', 'Cosine', 'Tangent', 'Arcsine', 'Arccosine', 'Arctangent2'] }]
  },
  'Vector Math': {
    cat: 'math', color: '#3b82f6',
    inputs: [
      { name: 'Vector 1', type: 'vector', default: [0, 0, 0] },
      { name: 'Vector 2', type: 'vector', default: [0, 0, 0] },
    ],
    outputs: [{ name: 'Vector', type: 'vector' }],
    params: [{ name: 'Operation', type: 'select', default: 'Add', options: ['Add', 'Subtract', 'Multiply', 'Divide', 'Cross', 'Dot', 'Normalize', 'Scale', 'Distance', 'Reflect', 'Refract'] }]
  },
  'Color Ramp': {
    cat: 'color', color: '#eab308',
    inputs: [{ name: 'Fac', type: 'value', default: 0.5 }],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'Alpha', type: 'value' }],
    params: [{ name: 'Stops', type: 'stops', default: [
      { pos: 0, color: [0, 0, 0, 1] },
      { pos: 1, color: [1, 1, 1, 1] }
    ] }]
  },
  'Gradient Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [{ name: 'Vector', type: 'vector', default: [0, 0, 0] }],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'Fac', type: 'value' }],
    params: [{ name: 'Type', type: 'select', default: 'Linear', options: ['Linear', 'Quadratic', 'Easing', 'Diagonal', 'Radial'] }]
  },
  'Checker Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [
      { name: 'Vector', type: 'vector', default: [0, 0, 0] },
      { name: 'Color 1', type: 'color', default: [1, 1, 1] },
      { name: 'Color 2', type: 'color', default: [0, 0, 0] },
    ],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'Fac', type: 'value' }],
    params: [{ name: 'Scale', type: 'float', default: 5, min: 0.1, max: 100 }]
  },
  'Noise Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [
      { name: 'Vector', type: 'vector', default: [0, 0, 0] },
      { name: 'W', type: 'value', default: 0 },
    ],
    outputs: [
      { name: 'Color', type: 'color' }, { name: 'Fac', type: 'value' },
      { name: 'X', type: 'value' }, { name: 'Y', type: 'value' }, { name: 'Z', type: 'value' }
    ],
    params: [
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 1000 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Roughness', type: 'float', default: 0.5, min: 0, max: 1 },
      { name: 'Distortion', type: 'float', default: 0, min: 0, max: 100 },
    ]
  },
  'Voronoi Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [{ name: 'Vector', type: 'vector', default: [0, 0, 0] }],
    outputs: [
      { name: 'Color', type: 'color' }, { name: 'Fac', type: 'value' },
      { name: 'Intensity', type: 'value' }, { name: 'Cell', type: 'value' }
    ],
    params: [
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 1000 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Roughness', type: 'float', default: 0.5, min: 0, max: 1 },
      { name: 'Metric', type: 'select', default: 'Euclidean', options: ['Euclidean', 'Manhattan', 'Chebychev', 'Minkowski'] },
      { name: 'Feature', type: 'select', default: 'F1', options: ['F1', 'F2', 'Smooth F1', 'Distance to Edge', 'N-Sphere Radius'] },
    ]
  },
  'Wave Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [{ name: 'Vector', type: 'vector', default: [0, 0, 0] }],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'Fac', type: 'value' }],
    params: [
      { name: 'Type', type: 'select', default: 'Bands', options: ['Bands', 'Rings'] },
      { name: 'Wave Profile', type: 'select', default: 'Sine', options: ['Sine', 'Saw', 'Triangle'] },
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 100 },
      { name: 'Distortion', type: 'float', default: 0, min: 0, max: 100 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Phase Offset', type: 'float', default: 0, min: -100, max: 100 },
    ]
  },
  'Musgrave Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [{ name: 'Vector', type: 'vector', default: [0, 0, 0] }],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'Fac', type: 'value' }],
    params: [
      { name: 'Type', type: 'select', default: 'Multifractal', options: ['Multifractal', 'fBM', 'Hybrid Multifractal', 'Ridged Multifractal', 'Hetero Terrain'] },
      { name: 'Scale', type: 'float', default: 5, min: 0.1, max: 1000 },
      { name: 'Detail', type: 'float', default: 2, min: 0, max: 15 },
      { name: 'Dimension', type: 'float', default: 1, min: 0, max: 4 },
      { name: 'Lacunarity', type: 'float', default: 2, min: 0, max: 6 },
    ]
  },
  'Image Texture': {
    cat: 'texture', color: '#f97316',
    inputs: [{ name: 'Vector', type: 'vector', default: [0, 0, 0] }],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'Alpha', type: 'value' }],
    params: [
      { name: 'Image', type: 'file', default: null },
      { name: 'Projection', type: 'select', default: 'Flat', options: ['Flat', 'Box', 'Sphere', 'Tube'] },
      { name: 'Interpolation', type: 'select', default: 'Linear', options: ['Linear', 'Closest', 'Cubic', 'Smart'] },
    ]
  },
  'Layer Weight': {
    cat: 'input', color: '#94a3b8',
    inputs: [{ name: 'Blend', type: 'value', default: 0.5 }],
    outputs: [{ name: 'Facing', type: 'value' }, { name: 'Backfacing', type: 'value' }]
  },
  'Fresnel': {
    cat: 'input', color: '#94a3b8',
    inputs: [{ name: 'IOR', type: 'value', default: 1.45 }, { name: 'Normal', type: 'vector', default: [0, 0, 1] }],
    outputs: [{ name: 'Fac', type: 'value' }]
  },
  'Geometry': {
    cat: 'input', color: '#94a3b8',
    inputs: [],
    outputs: [
      { name: 'Position', type: 'vector' }, { name: 'Normal', type: 'vector' },
      { name: 'Tangent', type: 'vector' }, { name: 'Backfacing', type: 'value' },
      { name: 'Pointiness', type: 'value' }, { name: 'Random', type: 'value' }
    ]
  },
  'Light Path': {
    cat: 'input', color: '#94a3b8',
    inputs: [],
    outputs: [
      { name: 'Is Camera Ray', type: 'value' }, { name: 'Is Shadow Ray', type: 'value' },
      { name: 'Is Diffuse Ray', type: 'value' }, { name: 'Is Glossy Ray', type: 'value' },
      { name: 'Is Transmission Ray', type: 'value' }, { name: 'Ray Length', type: 'value' },
      { name: 'Is Singular Ray', type: 'value' }, { name: 'Is Reflection Ray', type: 'value' }
    ]
  },
  'Ambient Occlusion': {
    cat: 'input', color: '#94a3b8',
    inputs: [
      { name: 'Color', type: 'color', default: [1, 1, 1] },
      { name: 'Normal', type: 'vector', default: [0, 0, 1] },
    ],
    outputs: [{ name: 'Color', type: 'color' }, { name: 'AO', type: 'value' }],
    params: [
      { name: 'Samples', type: 'int', default: 16, min: 1, max: 64 },
      { name: 'Inside', type: 'bool', default: false },
      { name: 'Only Local', type: 'bool', default: false },
      { name: 'Distance', type: 'float', default: 0, min: 0, max: 100 },
    ]
  },
  'Material Output': {
    cat: 'output', color: '#ef4444',
    inputs: [
      { name: 'Surface', type: 'shader' },
      { name: 'Volume', type: 'shader' },
      { name: 'Displacement', type: 'vector', default: [0, 0, 0] },
      { name: 'Thickness', type: 'value', default: 0 },
    ],
    outputs: []
  },
};

const SHADER_CATEGORIES = {
  shader:   { color: '#22c55e', label: 'Shader' },
  color:    { color: '#eab308', label: 'Color' },
  vector:   { color: '#60a5fa', label: 'Vector' },
  input:    { color: '#94a3b8', label: 'Input' },
  math:     { color: '#3b82f6', label: 'Math' },
  texture:  { color: '#f97316', label: 'Texture' },
  output:   { color: '#ef4444', label: 'Output' },
};

const PORT_COLORS = { color: '#eab308', value: '#94a3b8', vector: '#60a5fa', shader: '#22c55e' };
const PORT_RADIUS = 7;
const HEADER_H = 30;
const PAD = 14;
const ROW_H = 24;
const MIN_NODE_W = 200;

// ─── Material Library Presets ───────────────────────────────────────────────

const MATERIAL_PRESETS = {
  metal: {
    label: 'Metal (Chrome)',
    nodes: [
      { id: 1, type: 'Principled BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { Metallic: 1, Roughness: 0.1, BaseColor: [0.9, 0.9, 0.95] } }
  },
  wood: {
    label: 'Wood',
    nodes: [
      { id: 1, type: 'Wave Texture', x: 50, y: 150, params: { Scale: 10 } },
      { id: 2, type: 'Principled BSDF', x: 350, y: 200, params: {} },
      { id: 3, type: 'Material Output', x: 650, y: 200, params: {} },
      { id: 4, type: 'Color Ramp', x: 200, y: 200, params: {} },
    ],
    connections: [
      { fromNode: 1, fromPort: 'Fac', toNode: 4, toPort: 'Fac' },
      { fromNode: 4, fromPort: 'Color', toNode: 2, toPort: 'Base Color' },
      { fromNode: 2, fromPort: 'BSDF', toNode: 3, toPort: 'Surface' },
    ],
    defaults: { 1: {}, 4: {}, 2: { Roughness: 0.6 } }
  },
  glass: {
    label: 'Glass',
    nodes: [
      { id: 1, type: 'Glass BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { Color: [0.9, 0.95, 1], Roughness: 0.01, IOR: 1.45 } }
  },
  skin: {
    label: 'Skin',
    nodes: [
      { id: 1, type: 'Principled BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { BaseColor: [0.85, 0.65, 0.5], Roughness: 0.4, Subsurface: 0.2, SubsurfaceColor: [0.9, 0.5, 0.3], Specular: 0.3 } }
  },
  plastic: {
    label: 'Plastic',
    nodes: [
      { id: 1, type: 'Principled BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { BaseColor: [0.9, 0.1, 0.1], Roughness: 0.3, Specular: 0.4 } }
  },
  velvet: {
    label: 'Velvet',
    nodes: [
      { id: 1, type: 'Principled BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { BaseColor: [0.6, 0.1, 0.3], Roughness: 0.9, Sheen: 0.8, SheenTint: 0.5 } }
  },
  rusty_metal: {
    label: 'Rusty Metal',
    nodes: [
      { id: 1, type: 'Noise Texture', x: 50, y: 100, params: { Scale: 20, Detail: 4 } },
      { id: 2, type: 'Color Ramp', x: 200, y: 100, params: {} },
      { id: 3, type: 'Principled BSDF', x: 400, y: 200, params: {} },
      { id: 4, type: 'Material Output', x: 650, y: 200, params: {} },
      { id: 5, type: 'Texture Coordinate', x: -100, y: 100, params: {} },
    ],
    connections: [
      { fromNode: 5, fromPort: 'UV', toNode: 1, toPort: 'Vector' },
      { fromNode: 1, fromPort: 'Fac', toNode: 2, toPort: 'Fac' },
      { fromNode: 2, fromPort: 'Color', toNode: 3, toPort: 'Base Color' },
      { fromNode: 3, fromPort: 'BSDF', toNode: 4, toPort: 'Surface' },
    ],
    defaults: { 2: { 'Stops': [{ pos: 0, color: [0.3, 0.15, 0.05, 1] }, { pos: 0.6, color: [0.7, 0.35, 0.1, 1] }, { pos: 1, color: [0.9, 0.5, 0.2, 1] }] }, 3: { Roughness: 0.7, Metallic: 0.8 } }
  },
  car_paint: {
    label: 'Car Paint (Metallic)',
    nodes: [
      { id: 1, type: 'Principled BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { BaseColor: [0.05, 0.2, 0.8], Metallic: 0.9, Roughness: 0.15, Clearcoat: 0.5, ClearcoatRoughness: 0.1, Specular: 0.6 } }
  },
  translucent: {
    label: 'Translucent Plastic',
    nodes: [
      { id: 1, type: 'Principled BSDF', x: 300, y: 200, params: {} },
      { id: 2, type: 'Material Output', x: 600, y: 200, params: {} },
    ],
    connections: [{ fromNode: 1, fromPort: 'BSDF', toNode: 2, toPort: 'Surface' }],
    defaults: { 1: { BaseColor: [0.8, 0.9, 1], Roughness: 0.2, Transmission: 0.8, IOR: 1.4, Specular: 0.5 } }
  },
};

const ALL_SHADER_TYPES = Object.keys(SHADER_TYPES);

// ─── Shader Editor State ────────────────────────────────────────────────────

class ShaderMaterialState {
  constructor() {
    this.nodes = [];
    this.connections = [];
    this.selection = new Set();
    this.history = [];
    this.historyIndex = -1;
    this.clipboard = [];
    this.nextNodeId = 1;
    this.viewport = { x: 0, y: 0, zoom: 1 };
    this.groups = [];
    this.nextGroupId = 1;
    this.materialName = 'Untitled';
    this.activeTab = 'material';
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
    const def = SHADER_TYPES[typeName];
    if (!def) return null;
    const id = this.nextNodeId++;
    const node = {
      id, type: typeName, x, y, width: MIN_NODE_W,
      inputs: def.inputs.map(i => ({ ...i })),
      outputs: def.outputs.map(o => ({ ...o })),
      params: def.params ? def.params.map(p => ({ ...p })) : [],
      collapsed: false,
    };
    this.nodes.push(node);
    this.pushHistory();
    return node;
  }

  removeNode(id) {
    this.nodes = this.nodes.filter(n => n.id !== id);
    this.connections = this.connections.filter(c => c.fromNode !== id && c.toNode !== id);
    this.groups = this.groups.filter(g => g.nodes.indexOf(id) < 0);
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
    if (!this.clipboard || !this.clipboard.nodes || !this.clipboard.nodes.length) return;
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
    const group = { id: this.nextGroupId++, label: 'Group', nodes: ids, color: '#3b82f6' };
    this.groups.push(group);
    this.pushHistory();
    return group;
  }

  exportJSON() {
    return JSON.stringify({
      name: this.materialName,
      version: 1,
      nodes: this.nodes.map(n => ({
        id: n.id, type: n.type, x: n.x, y: n.y, params: n.params ? n.params.map(p => ({ name: p.name, value: p.value, default: p.default })) : [],
        collapsed: n.collapsed
      })),
      connections: this.connections,
      groups: this.groups,
    }, null, 2);
  }
}

// ─── Port / Node Geometry Helpers ───────────────────────────────────────────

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

function canConnect(portA, portB, fromIsOutput) {
  const outType = fromIsOutput ? portA : portB;
  const inType = fromIsOutput ? portB : portA;
  if (outType === 'shader' && inType === 'shader') return true;
  if (outType === 'color' && inType === 'color') return true;
  if (outType === 'vector' && inType === 'vector') return true;
  if (outType === 'value' && inType === 'value') return true;
  if (outType === 'value' && inType === 'color') return true;
  if (outType === 'vector' && inType === 'color') return true;
  if (outType === 'color' && inType === 'value') return true;
  if (outType === 'vector' && inType === 'value') return true;
  return false;
}

function colorToHex(c) {
  if (Array.isArray(c)) return '#' + c.slice(0, 3).map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('');
  return '#ffffff';
}

// ─── Main Editor Class ──────────────────────────────────────────────────────

class VENGIANCE_ShaderEditor {
  constructor() {
    this.state = new ShaderMaterialState();
    this.container = null;
    this._handlers = {};
    this._listeners = [];
    this._ro = null;
    this._previewCanvas = null;
    this._propertyPanel = null;
    this._propertyNode = null;
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1;
    this.minZoom = 0.1;
    this.maxZoom = 5;
    this.isPanning = false;
    this.panStartX = 0;
    this.panStartY = 0;
    this.spaceHeld = false;
    this._zoomLevelEl = null;
  }

  init(container) {
    this.container = container;
    container.innerHTML = '';
    container.style.cssText = 'position:relative;overflow:hidden;background:#0a0a0f;display:flex;flex-direction:column;font-family:system-ui,sans-serif;';

    // ─── Top bar ──────────────────────────────────────────────────────────
    const topBar = document.createElement('div');
    topBar.style.cssText = 'display:flex;align-items:center;height:32px;background:#111118;border-bottom:1px solid #222;flex-shrink:0;padding:0 8px;gap:6px;';
    container.appendChild(topBar);

    const nameInput = document.createElement('input');
    nameInput.value = 'Untitled';
    nameInput.style.cssText = 'background:transparent;border:1px solid transparent;color:#ccc;font:13px/1 system-ui;padding:2px 6px;border-radius:3px;flex:1;outline:none;';
    nameInput.onfocus = () => nameInput.style.borderColor = '#555';
    nameInput.onblur = () => { nameInput.style.borderColor = 'transparent'; this.state.materialName = nameInput.value || 'Untitled'; };
    topBar.appendChild(nameInput);

    // Tabs
    const tabs = ['Material', 'World', 'Object'];
    tabs.forEach(t => {
      const tb = document.createElement('button');
      tb.textContent = t;
      tb.style.cssText = 'background:' + (t.toLowerCase() === this.state.activeTab ? '#1a1a28' : 'transparent') + ';border:1px solid ' + (t.toLowerCase() === this.state.activeTab ? '#444' : 'transparent') + ';color:#ccc;font:12px/1 system-ui;padding:4px 12px;border-radius:4px;cursor:pointer;';
      tb.onclick = () => {
        this.state.activeTab = t.toLowerCase();
        topBar.querySelectorAll('button').forEach(b => { b.style.background = 'transparent'; b.style.borderColor = 'transparent'; });
        tb.style.background = '#1a1a28'; tb.style.borderColor = '#444';
      };
      topBar.appendChild(tb);
    });

    // Presets dropdown
    const presetBtn = document.createElement('button');
    presetBtn.textContent = 'Presets ▾';
    presetBtn.style.cssText = 'background:#1a1a28;border:1px solid #333;color:#ccc;font:12px/1 system-ui;padding:4px 10px;border-radius:4px;cursor:pointer;';
    const presetMenu = document.createElement('div');
    presetMenu.style.cssText = 'position:absolute;top:100%;right:0;background:#151520;border:1px solid #333;border-radius:6px;min-width:180px;z-index:200;display:none;box-shadow:0 8px 32px rgba(0,0,0,0.6);padding:4px 0;';
    Object.keys(MATERIAL_PRESETS).forEach(key => {
      const p = MATERIAL_PRESETS[key];
      const item = document.createElement('div');
      item.textContent = p.label;
      item.style.cssText = 'padding:6px 14px;color:#ccc;font:12px/1 system-ui;cursor:pointer;';
      item.onmouseenter = () => item.style.background = '#1e1e3a';
      item.onmouseleave = () => item.style.background = 'transparent';
      item.onclick = () => { presetMenu.style.display = 'none'; this._loadPreset(key); };
      presetMenu.appendChild(item);
    });
    topBar.appendChild(presetBtn);
    topBar.appendChild(presetMenu);
    presetBtn.onclick = (e) => { e.stopPropagation(); presetMenu.style.display = presetMenu.style.display === 'block' ? 'none' : 'block'; };
    document.addEventListener('click', () => { presetMenu.style.display = 'none'; }, { once: false });

    // Export button
    const exportBtn = document.createElement('button');
    exportBtn.textContent = 'Export JSON';
    exportBtn.style.cssText = 'background:#1a1a28;border:1px solid #333;color:#ccc;font:12px/1 system-ui;padding:4px 10px;border-radius:4px;cursor:pointer;';
    exportBtn.onclick = () => {
      const blob = new Blob([this.state.exportJSON()], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = (this.state.materialName || 'material') + '.json'; a.click();
      URL.revokeObjectURL(url);
    };
    topBar.appendChild(exportBtn);

    // ─── Main area (graph + preview + props) ──────────────────────────────
    const mainArea = document.createElement('div');
    mainArea.style.cssText = 'display:flex;flex:1;overflow:hidden;';
    container.appendChild(mainArea);

    // Graph container
    const graphContainer = document.createElement('div');
    graphContainer.style.cssText = 'flex:1;position:relative;overflow:hidden;';
    mainArea.appendChild(graphContainer);

    // Preview panel (right sidebar)
    const rightPanel = document.createElement('div');
    rightPanel.style.cssText = 'width:280px;display:flex;flex-direction:column;border-left:1px solid #222;background:#111118;flex-shrink:0;';
    mainArea.appendChild(rightPanel);

    // Preview
    const previewSection = document.createElement('div');
    previewSection.style.cssText = 'height:200px;border-bottom:1px solid #222;position:relative;';
    rightPanel.appendChild(previewSection);

    this._previewCanvas = document.createElement('canvas');
    this._previewCanvas.width = 280;
    this._previewCanvas.height = 200;
    this._previewCanvas.style.cssText = 'width:100%;height:100%;display:block;background:#0a0a0f;';
    previewSection.appendChild(this._previewCanvas);
    this._drawPreviewSphere();

    const previewLabel = document.createElement('div');
    previewLabel.textContent = 'Material Preview';
    previewLabel.style.cssText = 'position:absolute;top:6px;left:8px;color:#666;font:11px/1 system-ui;pointer-events:none;';
    previewSection.appendChild(previewLabel);

    // Properties
    this._propertyPanel = document.createElement('div');
    this._propertyPanel.style.cssText = 'flex:1;overflow-y:auto;padding:10px;';
    rightPanel.appendChild(this._propertyPanel);
    this._showNoSelection();

    // ─── SVG Graph ────────────────────────────────────────────────────────
    this._initSVG(graphContainer);

    // ─── Keyboard ─────────────────────────────────────────────────────────
    this._initKeyboard();

    // ─── Resize observer ──────────────────────────────────────────────────
    this._ro = new ResizeObserver(() => this.render());
    this._ro.observe(graphContainer);

    if (this.state.history.length === 0) this.state.pushHistory();
    this.render();
  }

  // ─── SVG Init ───────────────────────────────────────────────────────────

  _initSVG(container) {
    const svgNS = 'http://www.w3.org/2000/svg';

    const svg = document.createElementNS(svgNS, 'svg');
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.style.cssText = 'position:absolute;top:0;left:0;';
    container.appendChild(svg);
    this._svg = svg;

    const defs = document.createElementNS(svgNS, 'defs');
    defs.innerHTML = '<pattern id="sg-small" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0L0 0 0 20" fill="none" stroke="#1a1a2e" stroke-width="0.5"/></pattern><pattern id="sg-large" width="100" height="100" patternUnits="userSpaceOnUse"><rect width="100" height="100" fill="url(#sg-small)"/><path d="M100 0L0 0 0 100" fill="none" stroke="#1e1e3a" stroke-width="1"/></pattern>';
    svg.insertBefore(defs, svg.firstChild);

    this._mainGroup = document.createElementNS(svgNS, 'g');
    svg.appendChild(this._mainGroup);

    const gridRect = document.createElementNS(svgNS, 'rect');
    gridRect.setAttribute('width', '10000'); gridRect.setAttribute('height', '10000');
    gridRect.setAttribute('x', '-5000'); gridRect.setAttribute('y', '-5000');
    gridRect.setAttribute('fill', 'url(#sg-large)');
    this._mainGroup.appendChild(gridRect);

    this._connGroup = document.createElementNS(svgNS, 'g');
    this._connGroup.setAttribute('class', 'conn-layer');
    this._mainGroup.appendChild(this._connGroup);

    this._groupGroup = document.createElementNS(svgNS, 'g');
    this._groupGroup.setAttribute('class', 'group-layer');
    this._mainGroup.appendChild(this._groupGroup);

    this._nodeGroup = document.createElementNS(svgNS, 'g');
    this._nodeGroup.setAttribute('class', 'node-layer');
    this._mainGroup.appendChild(this._nodeGroup);

    const tempLine = document.createElementNS(svgNS, 'path');
    tempLine.setAttribute('fill', 'none'); tempLine.setAttribute('stroke', '#60a5fa');
    tempLine.setAttribute('stroke-width', '2.5'); tempLine.setAttribute('stroke-dasharray', '6,4');
    tempLine.setAttribute('pointer-events', 'none'); tempLine.style.display = 'none';
    this._mainGroup.appendChild(tempLine);
    this._tempLine = tempLine;

    // ─── State variables ──────────────────────────────────────────────────
    let draggingNode = null, dragOff = { x: 0, y: 0 };
    let connecting = null;
    let rubberBand = null;

    const state = this.state;
    const self = this;

    // ─── Mouse ────────────────────────────────────────────────────────────
    svg.addEventListener('mousedown', e => {
      if (e.button === 1 || (e.button === 0 && self.spaceHeld)) {
        self.isPanning = true;
        self.panStartX = e.clientX - state.viewport.x;
        self.panStartY = e.clientY - state.viewport.y;
        svg.style.cursor = 'grabbing'; return;
      }
      if (e.button === 0 && !self.spaceHeld && !connecting) {
        const svgPt = self.screenToSvg(e.clientX, e.clientY);
        const mx = svgPt.x, my = svgPt.y;
        rubberBand = { x1: mx, y1: my, x2: mx, y2: my };
        if (!e.shiftKey) state.selection.clear();
        self.render();
      }
    });

    svg.addEventListener('mousemove', e => {
      if (self.isPanning) {
        state.viewport.x = e.clientX - self.panStartX; state.viewport.y = e.clientY - self.panStartY;
        self.render(); return;
      }
      if (draggingNode) {
        const svgPt = self.screenToSvg(e.clientX, e.clientY);
        const dx = svgPt.x - dragOff.x - draggingNode.x, dy = svgPt.y - dragOff.y - draggingNode.y;
        state.selection.forEach(sid => {
          const sn = state.nodes.find(n => n.id === sid);
          if (sn) { sn.x += dx; sn.y += dy; }
        });
        self.render(); return;
      }
      if (connecting) {
        const svgPt = self.screenToSvg(e.clientX, e.clientY);
        const mx = svgPt.x, my = svgPt.y;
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
        const svgPt = self.screenToSvg(e.clientX, e.clientY);
        rubberBand.x2 = svgPt.x; rubberBand.y2 = svgPt.y;
      }
    });

    svg.addEventListener('mouseup', e => {
      if (self.isPanning) { self.isPanning = false; svg.style.cursor = ''; return; }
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
            const cDef = SHADER_TYPES[state.nodes.find(n => n.id === connecting.nodeId)?.type];
            const tDef = SHADER_TYPES[state.nodes.find(n => n.id === tNid)?.type];
            if (connecting.type === 'output') {
              const outPort = cDef ? cDef.outputs[connecting.portIndex] : null;
              const inPort = tDef ? tDef.inputs.find(i => i.name === tPname) : null;
              if (outPort && inPort && canConnect(outPort.type, inPort.type, true))
                state.addConnection(connecting.nodeId, connecting.portName, tNid, tPname);
            } else {
              const inPort = cDef ? cDef.inputs[connecting.portIndex] : null;
              const outPort = tDef ? tDef.outputs.find(o => o.name === tPname) : null;
              if (outPort && inPort && canConnect(inPort.type, outPort.type, false))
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
        }
        rubberBand = null; self.render();
      }
    });

    svg.addEventListener('wheel', e => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const r = svg.getBoundingClientRect();
        const mx = e.clientX - r.left, my = e.clientY - r.top;
        const vp = state.viewport;
        const oldZ = vp.zoom;
        vp.zoom = Math.max(self.minZoom, Math.min(self.maxZoom, vp.zoom * (e.deltaY > 0 ? 0.9 : 1.1)));
        vp.x = mx - (mx - vp.x) * (vp.zoom / oldZ);
        vp.y = my - (my - vp.y) * (vp.zoom / oldZ);
        self.panX = vp.x; self.panY = vp.y; self.zoom = vp.zoom;
        self._updateZoomBar();
        self.render();
      }
    }, { passive: false });

    // ─── Zoom bar ─────────────────────────────────────────────────────────
    const zoomBar = document.createElement('div');
    zoomBar.style.cssText = 'position:absolute;bottom:8px;right:8px;display:flex;align-items:center;gap:6px;background:rgba(21,21,32,0.9);padding:4px 10px;border-radius:6px;border:1px solid #333;z-index:10;';

    const zoomOutBtn = document.createElement('button');
    zoomOutBtn.textContent = '−';
    zoomOutBtn.title = 'Zoom Out';
    zoomOutBtn.style.cssText = 'background:#2a2a3a;color:#ccc;border:none;width:24px;height:24px;border-radius:4px;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;';
    zoomOutBtn.onmouseenter = () => zoomOutBtn.style.background = '#3a3a4a';
    zoomOutBtn.onmouseleave = () => zoomOutBtn.style.background = '#2a2a3a';
    zoomOutBtn.onclick = () => {
      const vp = state.viewport;
      vp.zoom = Math.max(self.minZoom, vp.zoom * 0.8);
      self.panX = vp.x; self.panY = vp.y; self.zoom = vp.zoom;
      self._updateZoomBar();
      self.render();
    };

    const zoomLevelEl = document.createElement('span');
    zoomLevelEl.style.cssText = 'color:#888;font-size:11px;min-width:36px;text-align:center;';
    zoomLevelEl.textContent = '100%';
    self._zoomLevelEl = zoomLevelEl;

    const zoomInBtn = document.createElement('button');
    zoomInBtn.textContent = '+';
    zoomInBtn.title = 'Zoom In';
    zoomInBtn.style.cssText = 'background:#2a2a3a;color:#ccc;border:none;width:24px;height:24px;border-radius:4px;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;';
    zoomInBtn.onmouseenter = () => zoomInBtn.style.background = '#3a3a4a';
    zoomInBtn.onmouseleave = () => zoomInBtn.style.background = '#2a2a3a';
    zoomInBtn.onclick = () => {
      const vp = state.viewport;
      vp.zoom = Math.min(self.maxZoom, vp.zoom * 1.2);
      self.panX = vp.x; self.panY = vp.y; self.zoom = vp.zoom;
      self._updateZoomBar();
      self.render();
    };

    const fitBtn = document.createElement('button');
    fitBtn.textContent = '⊡';
    fitBtn.title = 'Fit to View';
    fitBtn.style.cssText = 'background:#2a2a3a;color:#ccc;border:none;width:24px;height:24px;border-radius:4px;cursor:pointer;font-size:14px;display:flex;align-items:center;justify-content:center;';
    fitBtn.onmouseenter = () => fitBtn.style.background = '#3a3a4a';
    fitBtn.onmouseleave = () => fitBtn.style.background = '#2a2a3a';
    fitBtn.onclick = () => self.fitToView();

    zoomBar.appendChild(zoomOutBtn);
    zoomBar.appendChild(zoomLevelEl);
    zoomBar.appendChild(zoomInBtn);
    zoomBar.appendChild(fitBtn);
    container.appendChild(zoomBar);

    container.addEventListener('contextmenu', e => {
      e.preventDefault();
      self._showContextMenu(e.clientX, e.clientY);
    });

    svg.addEventListener('click', e => {
      if (e.target === svg || e.target.tagName === 'rect') {
        if (!e.shiftKey) { state.selection.clear(); self._propertyNode = null; self._showNoSelection(); self.render(); }
      }
    });

    // ─── Expose for node events ───────────────────────────────────────────
    this._draggingNode = () => draggingNode;
    this._setDraggingNode = (v) => { draggingNode = v; };
    this._dragOff = dragOff;
    this._connecting = () => connecting;
    this._setConnecting = (v) => { connecting = v; };
    this._state = state;
    this._graphContainer = container;
  }

  // ─── Keyboard ───────────────────────────────────────────────────────────

  _initKeyboard() {
    const self = this;
    let paletteVisible = false, paletteFilter = '', paletteIndex = 0;
    let paletteOverlay, paletteInput, paletteList;

    function buildPalette() {
      paletteOverlay = document.createElement('div');
      paletteOverlay.style.cssText = 'position:fixed;display:none;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.4);z-index:10000;';

      const panel = document.createElement('div');
      panel.style.cssText = 'position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);width:380px;max-height:460px;background:#12121e;border:1px solid #333;border-radius:10px;overflow:hidden;display:flex;flex-direction:column;box-shadow:0 16px 64px rgba(0,0,0,0.7);';
      paletteOverlay.appendChild(panel);

      paletteInput = document.createElement('input');
      paletteInput.placeholder = 'Search shader nodes...';
      paletteInput.style.cssText = 'width:100%;padding:12px 16px;background:#0e0e1a;border:none;border-bottom:1px solid #2a2a3e;color:#e0e0e8;font:14px/1.4 system-ui;outline:none;box-sizing:border-box;';
      panel.appendChild(paletteInput);

      paletteList = document.createElement('div');
      paletteList.style.cssText = 'overflow-y:auto;flex:1;max-height:400px;padding:4px 0;';
      panel.appendChild(paletteList);

      paletteOverlay.addEventListener('click', e => { if (e.target === paletteOverlay) hidePalette(); });
      document.body.appendChild(paletteOverlay);

      function renderList() {
        paletteList.innerHTML = '';
        const filter = paletteFilter.toLowerCase();
        const matches = ALL_SHADER_TYPES.filter(t => t.toLowerCase().includes(filter) || (SHADER_CATEGORIES[SHADER_TYPES[t].cat]?.label.toLowerCase().includes(filter)));
        matches.forEach((name, i) => {
          const def = SHADER_TYPES[name]; const cat = SHADER_CATEGORIES[def.cat];
          const item = document.createElement('div');
          item.style.cssText = 'padding:9px 16px;color:#c8c8d8;font:13px/1.3 system-ui;cursor:pointer;display:flex;align-items:center;gap:10px;transition:background 0.1s;' + (i === paletteIndex ? 'background:#1e1e3a;' : '');
          item.innerHTML = '<span style="width:10px;height:10px;border-radius:50%;background:' + (cat ? cat.color : '#666') + ';flex-shrink:0;"></span><span>' + name + ' <span style="color:#666;font-size:11px;">(' + (cat ? cat.label : '?') + ')</span></span>';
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
        const node = self.state.addNode(name, cx - 100, cy - 40);
        if (node) { self.state.selection.clear(); self.state.selection.add(node.id); }
        hidePalette(); self.render();
      }

      paletteInput.addEventListener('input', () => { paletteFilter = paletteInput.value; paletteIndex = 0; renderList(); });
      paletteInput.addEventListener('keydown', e => {
        const filter = paletteFilter.toLowerCase();
        const matches = ALL_SHADER_TYPES.filter(t => t.toLowerCase().includes(filter));
        if (e.key === 'ArrowDown') { e.preventDefault(); paletteIndex = Math.min(paletteIndex + 1, matches.length - 1); renderList(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); paletteIndex = Math.max(paletteIndex - 1, 0); renderList(); }
        else if (e.key === 'Enter') { e.preventDefault(); if (matches[paletteIndex]) addNode(matches[paletteIndex]); }
        else if (e.key === 'Escape') { hidePalette(); }
      });

      function showPalette() { paletteVisible = true; paletteFilter = ''; paletteIndex = 0; paletteInput.value = ''; paletteOverlay.style.display = 'block'; setTimeout(() => paletteInput.focus(), 50); renderList(); }
      function hidePalette() { paletteVisible = false; paletteOverlay.style.display = 'none'; }
      self._showPalette = showPalette;
      self._hidePalette = hidePalette;
    }

    buildPalette();

    this._keydownHandler = e => {
      if (paletteVisible) return;
      if (e.key === ' ') { this.spaceHeld = true; this._svg.style.cursor = 'grab'; e.preventDefault(); }
      if (e.ctrlKey && e.key === ' ') { e.preventDefault(); self._showPalette(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.state.undo(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'y') { e.preventDefault(); this.state.redo(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'c') { this.state.copySelection(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') { this.state.paste(); this.render(); }
      // Zoom shortcuts
      if ((e.ctrlKey || e.metaKey) && e.key === '=') { e.preventDefault(); const vp = this.state.viewport; vp.zoom = Math.min(this.maxZoom, vp.zoom * 1.2); this.panX = vp.x; this.panY = vp.y; this.zoom = vp.zoom; this._updateZoomBar(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === '-') { e.preventDefault(); const vp = this.state.viewport; vp.zoom = Math.max(this.minZoom, vp.zoom * 0.8); this.panX = vp.x; this.panY = vp.y; this.zoom = vp.zoom; this._updateZoomBar(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === '0') { e.preventDefault(); this.fitToView(); }
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key === 'F') { e.preventDefault(); this.fitToView(); }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (document.activeElement && document.activeElement.tagName === 'INPUT') return;
        this.state.selection.forEach(sid => this.state.removeNode(sid));
        this._propertyNode = null; this._showNoSelection(); this.render();
      }
      if (e.key === 'Escape') { this.state.selection.clear(); this._propertyNode = null; this._showNoSelection(); self._hidePalette(); this.render(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'a') { e.preventDefault(); this.state.nodes.forEach(n => this.state.selection.add(n.id)); this.render(); }
      if (e.ctrlKey && e.key === 'g') {
        e.preventDefault();
        if (this.state.selection.size >= 2) {
          this.state.createGroup([...this.state.selection]); this.render();
        }
      }
    };

    this._keyupHandler = e => { if (e.key === ' ') { this.spaceHeld = false; this._svg.style.cursor = ''; } };

    document.addEventListener('keydown', this._keydownHandler);
    document.addEventListener('keyup', this._keyupHandler);
  }

  // ─── Context Menu ───────────────────────────────────────────────────────

  _showContextMenu(clientX, clientY) {
    const existing = this._contextMenu;
    if (existing) existing.remove();

    const menu = document.createElement('div');
    menu.style.cssText = 'position:fixed;background:#12121e;border:1px solid #333;border-radius:6px;min-width:190px;z-index:300;box-shadow:0 8px 32px rgba(0,0,0,0.6);padding:4px 0;';
    this._contextMenu = menu;

    const items = [];

    items.push({ label: 'Add Node...', action: () => this._showPalette() });

    if (this.state.selection.size > 0) {
      items.push('---');
      items.push({ label: 'Delete Selected', action: () => {
        this.state.selection.forEach(sid => this.state.removeNode(sid));
        this._propertyNode = null; this._showNoSelection(); this.render();
      }});
      items.push({ label: 'Disconnect Selected', action: () => {
        this.state.selection.forEach(sid => { this.state.connections = this.state.connections.filter(c => c.fromNode !== sid && c.toNode !== sid); });
        this.state.pushHistory(); this.render();
      }});
      items.push({ label: 'Group Selected (Ctrl+G)', action: () => {
        if (this.state.selection.size >= 2) { this.state.createGroup([...this.state.selection]); this.render(); }
      }});
      items.push({ label: 'Ungroup', action: () => {
        const sidArr = [...this.state.selection];
        this.state.groups = this.state.groups.filter(g => !sidArr.includes(g.id));
        this.render();
      }});
    }

    items.push('---');
    items.push({ label: 'Copy (Ctrl+C)', action: () => this.state.copySelection() });
    items.push({ label: 'Paste (Ctrl+V)', action: () => { this.state.paste(); this.render(); } });
    items.push('---');
    items.push({ label: 'Undo (Ctrl+Z)', action: () => { this.state.undo(); this.render(); } });
    items.push({ label: 'Redo (Ctrl+Y)', action: () => { this.state.redo(); this.render(); } });
    items.push('---');
    items.push({ label: 'Auto Layout', action: () => this._autoLayout() });

    items.forEach(item => {
      if (item === '---') {
        const sep = document.createElement('div');
        sep.style.cssText = 'height:1px;background:#2a2a3e;margin:4px 10px;';
        menu.appendChild(sep); return;
      }
      const btn = document.createElement('div');
      btn.textContent = item.label;
      btn.style.cssText = 'padding:7px 16px;color:#c8c8d8;font:13px/1 system-ui;cursor:pointer;transition:background 0.1s;';
      btn.onmouseenter = () => btn.style.background = '#1e1e3a';
      btn.onmouseleave = () => btn.style.background = 'transparent';
      btn.onclick = () => { item.action(); menu.remove(); };
      menu.appendChild(btn);
    });

    document.body.appendChild(menu);
    let mx = clientX, my = clientY;
    if (mx + 200 > window.innerWidth) mx = window.innerWidth - 205;
    if (my + menu.children.length * 30 > window.innerHeight) my = window.innerHeight - menu.children.length * 30 - 5;
    menu.style.left = mx + 'px';
    menu.style.top = my + 'px';

    const close = e => { if (!menu.contains(e.target)) { menu.remove(); document.removeEventListener('click', close); } };
    setTimeout(() => document.addEventListener('click', close), 10);
  }

  // ─── Render ─────────────────────────────────────────────────────────────

  render() {
    const vp = this.state.viewport;
    if (!this._mainGroup) return;
    this._mainGroup.setAttribute('transform', 'translate(' + vp.x + ',' + vp.y + ') scale(' + vp.zoom + ')');
    this.panX = vp.x; this.panY = vp.y; this.zoom = vp.zoom;
    this._updateZoomBar();

    this._groupGroup.innerHTML = '';
    this._connGroup.innerHTML = '';
    this._nodeGroup.innerHTML = '';

    // Groups
    this.state.groups.forEach(g => {
      const gx = [], gy = [], gmx = [], gmy = [];
      g.nodes.forEach(nid => {
        const n = this.state.nodes.find(nn => nn.id === nid);
        if (!n) return;
        gx.push(n.x); gy.push(n.y);
        gmx.push(n.x + n.width); gmy.push(n.y + getNodeHeight(n));
      });
      if (gx.length === 0) return;
      const minX = Math.min(...gx) - 20, minY = Math.min(...gy) - 25;
      const maxX = Math.max(...gmx) + 20, maxY = Math.max(...gmy) + 20;
      const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      r.setAttribute('x', minX); r.setAttribute('y', minY);
      r.setAttribute('width', maxX - minX); r.setAttribute('height', maxY - minY);
      r.setAttribute('rx', '10');
      r.setAttribute('fill', g.color || '#3b82f6');
      r.setAttribute('fill-opacity', '0.06');
      r.setAttribute('stroke', g.color || '#3b82f6');
      r.setAttribute('stroke-width', '1.5');
      r.setAttribute('stroke-dasharray', '6,4');
      this._groupGroup.appendChild(r);

      const lbl = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      lbl.setAttribute('x', minX + 8); lbl.setAttribute('y', minY + 14);
      lbl.setAttribute('fill', '#666'); lbl.setAttribute('font-size', '10');
      lbl.setAttribute('font-family', 'system-ui, sans-serif');
      lbl.textContent = g.label + ' (' + g.nodes.length + ')';
      this._groupGroup.appendChild(lbl);
    });

    // Connections
    this.state.connections.forEach(conn => {
      const fn = this.state.nodes.find(n => n.id === conn.fromNode);
      const tn = this.state.nodes.find(n => n.id === conn.toNode);
      if (!fn || !tn) return;
      const fDef = SHADER_TYPES[fn.type];
      const tDef = SHADER_TYPES[tn.type];
      if (!fDef || !tDef) return;
      const fi = fDef.outputs.findIndex(o => o.name === conn.fromPort);
      const ti = tDef.inputs.findIndex(p => p.name === conn.toPort);
      if (fi < 0 || ti < 0) return;
      const p1 = getOutputPos(fn, fi);
      const p2 = getInputPos(tn, ti);
      const color = PORT_COLORS[fDef.outputs[fi].type] || '#94a3b8';
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', bezierPath(p1.x, p1.y, p2.x, p2.y));
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', color);
      path.setAttribute('stroke-width', '2.5');
      path.setAttribute('stroke-opacity', '0.7');
      path.style.cursor = 'pointer';
      path.addEventListener('dblclick', () => {
        this.state.removeConnection(conn.fromNode, conn.fromPort, conn.toNode, conn.toPort);
        this.render();
      });
      this._connGroup.appendChild(path);
    });

    // Nodes
    this.state.nodes.forEach(node => {
      const def = SHADER_TYPES[node.type];
      if (!def) return;
      const cat = SHADER_CATEGORIES[def.cat] || SHADER_CATEGORIES.input;
      const isSel = this.state.selection.has(node.id);
      const h = getNodeHeight(node);
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      g.setAttribute('transform', 'translate(' + node.x + ',' + node.y + ')');
      g.setAttribute('data-node-id', node.id);

      // Shadow
      const sh = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      sh.setAttribute('x', '2'); sh.setAttribute('y', '3');
      sh.setAttribute('width', node.width); sh.setAttribute('height', h);
      sh.setAttribute('rx', '8'); sh.setAttribute('fill', 'rgba(0,0,0,0.35)');
      g.appendChild(sh);

      // Body
      const body = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      body.setAttribute('width', node.width); body.setAttribute('height', h);
      body.setAttribute('rx', '8');
      body.setAttribute('fill', isSel ? '#1a1a28' : '#14141e');
      body.setAttribute('stroke', isSel ? '#60a5fa' : '#2a2a3e');
      body.setAttribute('stroke-width', isSel ? '2' : '1');
      g.appendChild(body);

      // Header
      const hdr = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hdr.setAttribute('width', node.width); hdr.setAttribute('height', HEADER_H);
      hdr.setAttribute('rx', '8'); hdr.setAttribute('fill', cat.color);
      hdr.setAttribute('fill-opacity', '0.85');
      g.appendChild(hdr);

      const hc = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hc.setAttribute('y', '12'); hc.setAttribute('width', node.width); hc.setAttribute('height', '18');
      hc.setAttribute('fill', cat.color); hc.setAttribute('fill-opacity', '0.85');
      g.appendChild(hc);

      // Title
      const title = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      title.setAttribute('x', node.width / 2); title.setAttribute('y', HEADER_H / 2 + 1);
      title.setAttribute('text-anchor', 'middle');
      title.setAttribute('dominant-baseline', 'central');
      title.setAttribute('fill', '#fff');
      title.setAttribute('font-size', '11');
      title.setAttribute('font-weight', '600');
      title.setAttribute('font-family', 'system-ui, sans-serif');
      title.setAttribute('pointer-events', 'none');
      title.textContent = node.type;
      g.appendChild(title);

      // Input ports
      def.inputs.forEach((port, i) => {
        const py = getPortY(i);
        const col = PORT_COLORS[port.type] || '#94a3b8';
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', '0'); circle.setAttribute('cy', py);
        circle.setAttribute('r', PORT_RADIUS);
        circle.setAttribute('fill', '#14141e');
        circle.setAttribute('stroke', col);
        circle.setAttribute('stroke-width', '2');
        circle.style.cursor = 'crosshair';
        circle.setAttribute('data-port', 'input');
        circle.setAttribute('data-port-name', port.name);
        circle.setAttribute('data-port-type', port.type);
        circle.setAttribute('data-node-id', node.id);
        circle.addEventListener('mousedown', e => {
          if (e.button !== 0) return;
          e.stopPropagation();
          this._setConnecting({ type: 'input', nodeId: node.id, portName: port.name, portType: port.type, portIndex: i });
          this._tempLine.style.display = '';
        });
        g.appendChild(circle);

        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', '14'); label.setAttribute('y', py + 1);
        label.setAttribute('dominant-baseline', 'central');
        label.setAttribute('fill', '#888');
        label.setAttribute('font-size', '10');
        label.setAttribute('font-family', 'system-ui, sans-serif');
        label.setAttribute('pointer-events', 'none');
        label.textContent = port.name;
        g.appendChild(label);
      });

      // Output ports
      def.outputs.forEach((port, i) => {
        const py = getPortY(i);
        const col = PORT_COLORS[port.type] || '#94a3b8';
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', node.width); circle.setAttribute('cy', py);
        circle.setAttribute('r', PORT_RADIUS);
        circle.setAttribute('fill', '#14141e');
        circle.setAttribute('stroke', col);
        circle.setAttribute('stroke-width', '2');
        circle.style.cursor = 'crosshair';
        circle.setAttribute('data-port', 'output');
        circle.setAttribute('data-port-name', port.name);
        circle.setAttribute('data-port-type', port.type);
        circle.setAttribute('data-node-id', node.id);
        circle.addEventListener('mousedown', e => {
          if (e.button !== 0) return;
          e.stopPropagation();
          this._setConnecting({ type: 'output', nodeId: node.id, portName: port.name, portType: port.type, portIndex: i });
          this._tempLine.style.display = '';
        });
        g.appendChild(circle);

        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', node.width - 14); label.setAttribute('y', py + 1);
        label.setAttribute('text-anchor', 'end');
        label.setAttribute('dominant-baseline', 'central');
        label.setAttribute('fill', '#888');
        label.setAttribute('font-size', '10');
        label.setAttribute('font-family', 'system-ui, sans-serif');
        label.setAttribute('pointer-events', 'none');
        label.textContent = port.name;
        g.appendChild(label);
      });

      // Node drag handle
      const hdrArea = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      hdrArea.setAttribute('width', node.width); hdrArea.setAttribute('height', HEADER_H);
      hdrArea.setAttribute('fill', 'transparent');
      hdrArea.style.cursor = 'grab';
      g.appendChild(hdrArea);

      hdrArea.addEventListener('mousedown', e => {
        if (e.button !== 0) return;
        e.stopPropagation();
        if (!e.shiftKey && !this.state.selection.has(node.id)) this.state.selection.clear();
        this.state.selection.add(node.id);
        this._setDraggingNode(node);
        const svgPt = this.screenToSvg(e.clientX, e.clientY);
        this._dragOff.x = svgPt.x - node.x;
        this._dragOff.y = svgPt.y - node.y;
        hdrArea.style.cursor = 'grabbing';
        this.render();
      });

      hdrArea.addEventListener('dblclick', e => {
        e.stopPropagation();
        this._propertyNode = node;
        this._showProperties(node);
      });

      this._nodeGroup.appendChild(g);
    });

    this._updatePreview();
  }

  // ─── Property Panel ─────────────────────────────────────────────────────

  _showNoSelection() {
    if (!this._propertyPanel) return;
    this._propertyPanel.innerHTML = '<div style="color:#555;font:12px/1.4 system-ui;text-align:center;padding:30px 10px;">Select a node to edit its properties<br><span style="color:#444;font-size:11px;">Double-click a node header</span></div>';
  }

  _showProperties(node) {
    if (!this._propertyPanel || !node) return;
    const def = SHADER_TYPES[node.type];
    if (!def) { this._showNoSelection(); return; }

    this._propertyPanel.innerHTML = '';
    const panel = this._propertyPanel;

    const title = document.createElement('div');
    title.textContent = node.type;
    title.style.cssText = 'color:#e0e0e8;font:13px/1.4 system-ui;font-weight:600;padding-bottom:8px;border-bottom:1px solid #2a2a3e;margin-bottom:10px;';
    panel.appendChild(title);

    // Node params
    if (node.params && node.params.length > 0) {
      node.params.forEach((param, pi) => {
        const row = document.createElement('div');
        row.style.cssText = 'margin-bottom:10px;';

        const lbl = document.createElement('div');
        lbl.textContent = param.name;
        lbl.style.cssText = 'color:#aaa;font:11px/1.4 system-ui;margin-bottom:3px;';
        row.appendChild(lbl);

        if (param.type === 'float' || param.type === 'int') {
          const input = document.createElement('input');
          input.type = 'range';
          input.min = param.min !== undefined ? param.min : 0;
          input.max = param.max !== undefined ? param.max : 1;
          input.step = param.type === 'int' ? 1 : 0.01;
          input.value = param.value !== undefined ? param.value : param.default;
          input.style.cssText = 'width:100%;background:#0d0d14;accent-color:#60a5fa;';

          const valSpan = document.createElement('span');
          valSpan.textContent = input.value;
          valSpan.style.cssText = 'color:#888;font:10px/1 monospace;margin-left:4px;';

          input.addEventListener('input', () => {
            param.value = parseFloat(input.value);
            valSpan.textContent = input.value;
            this.state.pushHistory();
            this._updatePreview();
            this._emitParamChange();
          });

          const flex = document.createElement('div');
          flex.style.cssText = 'display:flex;align-items:center;gap:6px;';
          flex.appendChild(input);
          flex.appendChild(valSpan);
          row.appendChild(flex);
        } else if (param.type === 'color') {
          const val = param.value || param.default || [1, 1, 1];
          const hex = colorToHex(val);
          const picker = document.createElement('input');
          picker.type = 'color';
          picker.value = hex;
          picker.style.cssText = 'width:100%;height:28px;background:#0d0d14;border:1px solid #333;border-radius:4px;cursor:pointer;';
          picker.addEventListener('input', () => {
            const r = parseInt(picker.value.slice(1, 3), 16) / 255;
            const g = parseInt(picker.value.slice(3, 5), 16) / 255;
            const b = parseInt(picker.value.slice(5, 7), 16) / 255;
            param.value = [r, g, b];
            this.state.pushHistory();
            this._updatePreview();
            this._emitParamChange();
          });
          row.appendChild(picker);
        } else if (param.type === 'select') {
          const sel = document.createElement('select');
          sel.style.cssText = 'width:100%;background:#0d0d14;color:#ccc;border:1px solid #333;border-radius:4px;padding:4px 6px;font:12px/1 system-ui;outline:none;';
          (param.options || []).forEach(opt => {
            const op = document.createElement('option');
            op.value = opt; op.textContent = opt;
            if (opt === (param.value || param.default)) op.selected = true;
            sel.appendChild(op);
          });
          sel.addEventListener('change', () => {
            param.value = sel.value;
            this.state.pushHistory();
            this._updatePreview();
            this._emitParamChange();
          });
          row.appendChild(sel);
        } else if (param.type === 'bool') {
          const cb = document.createElement('input');
          cb.type = 'checkbox';
          cb.checked = !!param.value;
          cb.style.cssText = 'accent-color:#60a5fa;';
          cb.addEventListener('change', () => {
            param.value = cb.checked;
            this.state.pushHistory();
            this._updatePreview();
            this._emitParamChange();
          });
          row.appendChild(cb);
        } else if (param.type === 'vec3') {
          ['X', 'Y', 'Z'].forEach((axis, ai) => {
            const val = (param.value || param.default || [0, 0, 0])[ai];
            const inp = document.createElement('input');
            inp.type = 'number';
            inp.step = 0.1;
            inp.value = val;
            inp.style.cssText = 'width:30%;background:#0d0d14;color:#ccc;border:1px solid #333;border-radius:3px;padding:2px 4px;font:11px/1 monospace;outline:none;';
            inp.addEventListener('input', () => {
              const vals = param.value || [0, 0, 0];
              vals[ai] = parseFloat(inp.value) || 0;
              param.value = vals;
              this.state.pushHistory();
              this._updatePreview();
              this._emitParamChange();
            });
            row.appendChild(inp);
          });
        }

        panel.appendChild(row);
      });
    }

    // Default values from connected inputs
    const inputDefaults = def.inputs.filter(inp => {
      const isConnected = this.state.connections.some(c => c.toNode === node.id && c.toPort === inp.name);
      return !isConnected && inp.default !== undefined;
    });
    if (inputDefaults.length > 0) {
      const sep = document.createElement('div');
      sep.style.cssText = 'height:1px;background:#2a2a3e;margin:12px 0;';
      panel.appendChild(sep);

      const defTitle = document.createElement('div');
      defTitle.textContent = 'Input Values';
      defTitle.style.cssText = 'color:#e0e0e8;font:12px/1.4 system-ui;font-weight:600;margin-bottom:8px;';
      panel.appendChild(defTitle);

      inputDefaults.forEach(inp => {
        const row = document.createElement('div');
        row.style.cssText = 'margin-bottom:8px;';

        const lbl = document.createElement('div');
        lbl.textContent = inp.name;
        lbl.style.cssText = 'color:#aaa;font:11px/1.4 system-ui;margin-bottom:2px;';
        row.appendChild(lbl);

        if (inp.type === 'color') {
          const hex = colorToHex(inp.default);
          const picker = document.createElement('input');
          picker.type = 'color'; picker.value = hex;
          picker.style.cssText = 'width:100%;height:24px;background:#0d0d14;border:1px solid #333;border-radius:4px;cursor:pointer;';
          picker.addEventListener('input', () => {
            inp.default = [parseInt(picker.value.slice(1,3),16)/255, parseInt(picker.value.slice(3,5),16)/255, parseInt(picker.value.slice(5,7),16)/255];
            this.state.pushHistory();
            this._updatePreview();
            this._emitParamChange();
          });
          row.appendChild(picker);
        } else if (inp.type === 'value') {
          const input = document.createElement('input');
          input.type = 'range'; input.min = 0; input.max = 1; input.step = 0.01;
          input.value = inp.default;
          input.style.cssText = 'width:100%;background:#0d0d14;accent-color:#60a5fa;';
          const valSpan = document.createElement('span');
          valSpan.textContent = input.value;
          valSpan.style.cssText = 'color:#888;font:10px/1 monospace;margin-left:4px;';
          input.addEventListener('input', () => {
            inp.default = parseFloat(input.value);
            valSpan.textContent = input.value;
            this.state.pushHistory();
            this._updatePreview();
            this._emitParamChange();
          });
          const flex = document.createElement('div');
          flex.style.cssText = 'display:flex;align-items:center;gap:6px;';
          flex.appendChild(input); flex.appendChild(valSpan);
          row.appendChild(flex);
        }

        panel.appendChild(row);
      });
    }

    if (!node.params && inputDefaults.length === 0) {
      const ni = document.createElement('div');
      ni.textContent = 'No editable properties';
      ni.style.cssText = 'color:#555;font:12px/1.4 system-ui;text-align:center;padding:10px;';
      panel.appendChild(ni);
    }
  }

  // ─── Preview ────────────────────────────────────────────────────────────

  _drawPreviewSphere() {
    const c = this._previewCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;

    // Background
    const grad = ctx.createRadialGradient(w * 0.3, h * 0.3, 0, w * 0.5, h * 0.5, w * 0.7);
    grad.addColorStop(0, '#1a1a2e');
    grad.addColorStop(1, '#0a0a0f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Ground
    ctx.fillStyle = '#0d0d14';
    ctx.beginPath();
    ctx.ellipse(w / 2, h * 0.78, w * 0.45, h * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();

    // Try to extract base color from material tree
    let baseColor = [0.5, 0.5, 0.5];
    let roughness = 0.5;
    let metallic = 0;
    let colorShift = 0;

    const outputNode = this.state.nodes.find(n => n.type === 'Material Output');
    if (outputNode) {
      const conn = this.state.connections.find(c => c.toNode === outputNode.id && c.toPort === 'Surface');
      if (conn) {
        const srcNode = this.state.nodes.find(n => n.id === conn.fromNode);
        if (srcNode) {
          const sDef = SHADER_TYPES[srcNode.type];
          // Extract appearance from the connected shader node
          if (sDef) {
            srcNode.params.forEach(p => {
              if (p.name === 'Base Color' || p.name === 'Color') {
                if (p.value) baseColor = p.value;
              } else if (p.name === 'Roughness') {
                if (p.value !== undefined) roughness = p.value;
              } else if (p.name === 'Metallic') {
                if (p.value !== undefined) metallic = p.value;
              }
            });
            // Check input defaults
            sDef.inputs.forEach(inp => {
              if (inp.name === 'Base Color' || inp.name === 'Color') {
                const isCon = this.state.connections.some(c2 => c2.toNode === srcNode.id && c2.toPort === inp.name);
                if (!isCon && inp.default) baseColor = inp.default;
              } else if (inp.name === 'Roughness') {
                const isCon = this.state.connections.some(c2 => c2.toNode === srcNode.id && c2.toPort === inp.name);
                if (!isCon && inp.default !== undefined) roughness = inp.default;
              } else if (inp.name === 'Metallic') {
                const isCon = this.state.connections.some(c2 => c2.toNode === srcNode.id && c2.toPort === inp.name);
                if (!isCon && inp.default !== undefined) metallic = inp.default;
              }
            });
            // Apply texture influences if connected
            const baseColorConn = this.state.connections.find(c2 => c2.toNode === srcNode.id && c2.toPort === 'Base Color');
            if (baseColorConn) {
              const texNode = this.state.nodes.find(n => n.id === baseColorConn.fromNode);
              if (texNode && texNode.type === 'Noise Texture') {
                const noiseParams = texNode.params;
                const scale = noiseParams.find(p => p.name === 'Scale')?.value || 5;
                const cf = Math.sin(Date.now() / 2000) * 0.1;
                baseColor = [0.2 + cf * 0.3, 0.5 + cf * 0.2, 0.8 + cf * 0.1];
                colorShift = 0.05;
              } else if (texNode && texNode.type === 'Wave Texture') {
                baseColor = [0.6, 0.35, 0.1];
                colorShift = 0.02;
              } else if (texNode && texNode.type === 'Voronoi Texture') {
                baseColor = [0.3, 0.6, 0.3];
                colorShift = 0.03;
              } else if (texNode && texNode.type === 'Checker Texture') {
                baseColor = [0.8, 0.2, 0.2];
                colorShift = 0;
              } else if (texNode && texNode.type === 'Gradient Texture') {
                baseColor = [0.9, 0.5, 0.1];
                colorShift = 0.04;
              } else if (texNode && (texNode.type === 'Image Texture')) {
                baseColor = [0.6, 0.7, 0.8];
              }
            }
            // Check Color Ramp
            const colorRampConn = this.state.connections.find(c2 => c2.toNode === srcNode.id && c2.toPort === 'Base Color');
            if (colorRampConn) {
              const rampNode = this.state.nodes.find(n => n.id === colorRampConn.fromNode);
              if (rampNode && rampNode.type === 'Color Ramp') {
                const rampParam = rampNode.params.find(p => p.name === 'Stops');
                if (rampParam && rampParam.value && rampParam.value.length >= 2) {
                  const col1 = rampParam.value[0].color || [0, 0, 0, 1];
                  const col2 = rampParam.value[rampParam.value.length - 1].color || [1, 1, 1, 1];
                  const t = (Math.sin(Date.now() / 3000) + 1) / 2;
                  baseColor = [
                    col1[0] + (col2[0] - col1[0]) * t,
                    col1[1] + (col2[1] - col1[1]) * t,
                    col1[2] + (col2[2] - col1[2]) * t,
                  ];
                }
              }
            }
          }
        }
      }
    }

    // Drag base colors towards preset defaults for more realistic preview
    if (metallic > 0.5) {
      // Metallic look: more reflective, higher contrast
      baseColor = baseColor.map(v => v * 0.7 + 0.2);
    }
    if (roughness < 0.2) {
      // Smooth: brighter highlights
      baseColor = baseColor.map(v => Math.min(1, v * 1.1 + 0.1));
    }

    // Draw sphere
    const cx = w * 0.42, cy = h * 0.48, r = Math.min(w, h) * 0.26;

    // Gradient highlight
    const sg = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.35, r * 0.05, cx, cy, r);
    const highlight = 1 - roughness * 0.6;
    sg.addColorStop(0, 'rgba(255,255,255,' + (0.4 + metallic * 0.4) + ')');
    sg.addColorStop(0.3, 'rgba(255,255,255,' + (0.1 * highlight) + ')');
    sg.addColorStop(0.7, 'rgba(0,0,0,0)');
    sg.addColorStop(1, 'rgba(0,0,0,' + (0.4 + roughness * 0.3) + ')');

    // Sphere body
    const bodyGrad = ctx.createRadialGradient(cx - r * 0.2, cy - r * 0.3, r * 0.1, cx, cy, r);
    const bR = baseColor[0], bG = baseColor[1], bB = baseColor[2];
    bodyGrad.addColorStop(0, 'rgb(' + Math.round(Math.min(255, (bR + 0.4) * 255)) + ',' + Math.round(Math.min(255, (bG + 0.4) * 255)) + ',' + Math.round(Math.min(255, (bB + 0.4) * 255)) + ')');
    bodyGrad.addColorStop(0.5, 'rgb(' + Math.round(bR * 255) + ',' + Math.round(bG * 255) + ',' + Math.round(bB * 255) + ')');
    bodyGrad.addColorStop(1, 'rgb(' + Math.round(bR * 0.4 * 255) + ',' + Math.round(bG * 0.4 * 255) + ',' + Math.round(bB * 0.4 * 255) + ')');

    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Highlight overlay
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = sg;
    ctx.fill();

    // Rim light
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    const rim = ctx.createRadialGradient(cx + r * 0.5, cy - r * 0.5, r * 0.9, cx + r * 0.5, cy - r * 0.5, r * 1.1);
    rim.addColorStop(0, 'rgba(255,255,255,0)');
    rim.addColorStop(1, 'rgba(255,255,255,' + (0.15 + metallic * 0.2) + ')');
    ctx.fillStyle = rim;
    ctx.fill();

    // Specular highlight
    ctx.beginPath();
    ctx.arc(cx - r * 0.25, cy - r * 0.3, r * 0.15, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.3 * (1 - roughness) + 0.2 * metallic) + ')';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(cx - r * 0.2, cy - r * 0.35, r * 0.08, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,' + (0.5 * (1 - roughness)) + ')';
    ctx.fill();

    // Border
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#333';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Reflection hint for metallic
    if (metallic > 0.3) {
      ctx.beginPath();
      ctx.arc(cx + r * 0.4, cy + r * 0.2, r * 0.08, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(200,220,255,' + (metallic * 0.2) + ')';
      ctx.fill();
    }
  }

  _updatePreview() {
    this._drawPreviewSphere();
  }

  // ─── Auto Layout ────────────────────────────────────────────────────────

  _autoLayout() {
    const state = this.state;
    if (state.nodes.length === 0) return;

    const inDeg = {}; const adj = {};
    state.nodes.forEach(n => { inDeg[n.id] = 0; adj[n.id] = []; });
    state.connections.forEach(c => {
      if (inDeg[c.toNode] !== undefined) inDeg[c.toNode]++;
      if (adj[c.fromNode]) adj[c.fromNode].push(c.toNode);
    });

    const layers = [];
    let queue = state.nodes.filter(n => inDeg[n.id] === 0).map(n => n.id);
    const visited = new Set();
    while (queue.length > 0) {
      layers.push([...queue]);
      queue.forEach(id => visited.add(id));
      const next = [];
      queue.forEach(id => {
        (adj[id] || []).forEach(cid => {
          inDeg[cid]--;
          if (inDeg[cid] === 0 && !visited.has(cid)) next.push(cid);
        });
      });
      queue = next;
    }
    state.nodes.forEach(n => { if (!visited.has(n.id)) layers.push([n.id]); });

    const gap = 280;
    layers.forEach((layer, li) => {
      layer.forEach((nid, ni) => {
        const n = state.nodes.find(nd => nd.id === nid);
        if (n) { n.x = 100 + li * gap; n.y = 80 + ni * 120; }
      });
    });
    state.pushHistory();
    this.render();
  }

  // ─── Load Preset ────────────────────────────────────────────────────────

  _loadPreset(key) {
    const preset = MATERIAL_PRESETS[key];
    if (!preset) return;

    const state = this.state;
    state.nodes = [];
    state.connections = [];
    state.selection.clear();
    state.groups = [];
    state.nextNodeId = 1;

    const idMap = {};
    preset.nodes.forEach(n => {
      const newId = state.nextNodeId++;
      idMap[n.id] = newId;
      const node = state.addNode(n.type, n.x, n.y);
      if (node) {
        node.id = newId;
        node.x = n.x; node.y = n.y;
        // Apply defaults
        if (preset.defaults && preset.defaults[n.id]) {
          const defaults = preset.defaults[n.id];
          Object.keys(defaults).forEach(k => {
            const kLower = k.toLowerCase();
            const param = node.params.find(p => p.name.toLowerCase() === kLower || p.name.replace(/\s/g, '').toLowerCase() === kLower.replace(/\s/g, ''));
            if (param) {
              param.value = defaults[k];
            }
            const input = node.inputs.find(i => i.name.toLowerCase() === kLower);
            if (input) {
              input.default = defaults[k];
            }
          });
        }
      }
    });

    preset.connections.forEach(c => {
      const fn = idMap[c.fromNode]; const tn = idMap[c.toNode];
      if (fn && tn) state.addConnection(fn, c.fromPort, tn, c.toPort);
    });

    state.pushHistory();
    this.render();
    const cfg = this.getMaterialConfig();
    if (cfg) {
      window.VENGIANCE.EventBus.emit('shader:materialChanged', {
        name: key,
        nodes: this.state.nodes.map(n => n.type),
        materialConfig: cfg
      });
    }
  }

  // ─── Material Config (Three.js bridge) ──────────────────────────────────

  getMaterialConfig() {
    const outputNode = this.state.nodes.find(n => n.type === 'Material Output');
    if (!outputNode) return null;
    const conn = this.state.connections.find(c => c.toNode === outputNode.id && c.toPort === 'Surface');
    if (!conn) return null;
    const srcNode = this.state.nodes.find(n => n.id === conn.fromNode);
    if (!srcNode) return null;
    const config = { name: srcNode.type, color: '#ffffff', roughness: 0.5, metalness: 0, emissive: '#000000', transmission: 0, ior: 1.45 };
    const readVal = function(key) {
      const param = srcNode.params.find(p => p.name.toLowerCase() === key.toLowerCase());
      if (param && param.value !== undefined) return param.value;
      const input = srcNode.inputs.find(i => i.name.toLowerCase() === key.toLowerCase());
      if (input && input.default !== undefined) return input.default;
      return undefined;
    };
    const baseColor = readVal('Base Color') || readVal('Color') || [0.8, 0.8, 0.8];
    config.color = colorToHex(baseColor);
    const rough = readVal('Roughness');
    if (rough !== undefined) config.roughness = rough;
    const metal = readVal('Metallic');
    if (metal !== undefined) config.metalness = metal;
    const emiss = readVal('Emission') || (srcNode.type === 'Emission' ? readVal('Color') : null);
    if (emiss) config.emissive = colorToHex(emiss);
    const trans = readVal('Transmission');
    if (trans !== undefined) config.transmission = trans;
    const iorVal = readVal('IOR');
    if (iorVal !== undefined) config.ior = iorVal;
    return config;
  }

  _emitParamChange() {
    const config = this.getMaterialConfig();
    if (config) {
      window.VENGIANCE.EventBus.emit('shader:parameterChanged', { materialConfig: config });
    }
  }

  // ─── Zoom / Pan Helpers ──────────────────────────────────────────────────

  screenToSvg(sx, sy) {
    const rect = this._svg.getBoundingClientRect();
    const vp = this.state.viewport;
    return {
      x: (sx - rect.left - vp.x) / vp.zoom,
      y: (sy - rect.top - vp.y) / vp.zoom
    };
  }

  _updateZoomBar() {
    if (this._zoomLevelEl) {
      this._zoomLevelEl.textContent = Math.round(this.state.viewport.zoom * 100) + '%';
    }
  }

  fitToView() {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    const nodes = this.state.nodes;
    nodes.forEach(n => {
      const nh = getNodeHeight(n);
      if (n.x < minX) minX = n.x;
      if (n.y < minY) minY = n.y;
      if (n.x + n.width > maxX) maxX = n.x + n.width;
      if (n.y + nh > maxY) maxY = n.y + nh;
    });
    if (!isFinite(minX)) return;
    const pad = 60;
    const svgW = this._svg.clientWidth || 800;
    const svgH = this._svg.clientHeight || 600;
    const cw = maxX - minX + pad * 2;
    const ch = maxY - minY + pad * 2;
    const vp = this.state.viewport;
    vp.zoom = Math.min(svgW / cw, svgH / ch, 2);
    vp.x = svgW / 2 - (minX + maxX) / 2 * vp.zoom;
    vp.y = svgH / 2 - (minY + maxY) / 2 * vp.zoom;
    this.panX = vp.x; this.panY = vp.y; this.zoom = vp.zoom;
    this._updateZoomBar();
    this.render();
  }

  // ─── Cleanup ────────────────────────────────────────────────────────────

  destroy() {
    if (this._ro) this._ro.disconnect();
    if (this._keydownHandler) document.removeEventListener('keydown', this._keydownHandler);
    if (this._keyupHandler) document.removeEventListener('keyup', this._keyupHandler);
    if (this._contextMenu) this._contextMenu.remove();
    if (this._hidePalette) this._hidePalette();
    if (this.container) this.container.innerHTML = '';
  }
}

// ─── Expose ────────────────────────────────────────────────────────────────

// ─── EventBus Test (commented) ───────────────────────────────────────────
// (function testShaderEditorBridge() {
//   window.VENGIANCE.EventBus.on('shader:materialChanged', function(d) {
//     console.log('[Shader→Viewport] materialChanged:', d.name, d.materialConfig);
//   });
//   window.VENGIANCE.EventBus.on('shader:parameterChanged', function(d) {
//     console.log('[Shader→Viewport] parameterChanged:', d.materialConfig);
//   });
// })();

window.VENGIANCE_ShaderEditor = VENGIANCE_ShaderEditor;
window.SHADER_TYPES = SHADER_TYPES;
window.SHADER_CATEGORIES = SHADER_CATEGORIES;
window.SHADER_PORT_COLORS = PORT_COLORS;

})();
`;
}

export { generateShaderEditorJS };
export function generateJS() { return generateShaderEditorJS(); }
