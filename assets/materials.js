// ============================================================================
// VENGIANCE — Material Preset Library
// ============================================================================
// PBR material catalog with procedural texture generation.
// Zero dependencies beyond Vec3/Noise from core/math.
// ============================================================================

import { Vec3 } from '../core/math.js';
import { Noise } from '../core/math.js';

// ============================================================================
// Helpers
// ============================================================================

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function lerp(a, b, t) { return a + (b - a) * t; }

function toByte(f) { return clamp(Math.round(f * 255), 0, 255); }

function packRGBA(r, g, b, a) { return [toByte(r), toByte(g), toByte(b), toByte(a)]; }

function fract(x) { return x - Math.floor(x); }

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// Seeded PRNG (mulberry32, same as Random in math.js)
function mulberry32(seed) {
  let s = seed >>> 0;
  return function () {
    s |= 0;
    s = (s + 0x6D2B79F5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 2D hash for procedural patterns
function hash2D(ix, iy) {
  let h = (ix * 374761393 + iy * 668265263) >>> 0;
  h = ((h ^ (h >> 13)) * 1274126177) >>> 0;
  return (h ^ (h >> 16)) / 4294967296;
}

// ============================================================================
// MaterialDef
// ============================================================================

class MaterialDef {
  constructor(def) {
    this.name = def.name || '';
    this.category = def.category || 'plastic';
    this.baseColor = def.baseColor || [0.8, 0.8, 0.8];
    this.metallic = def.metallic ?? 0;
    this.roughness = def.roughness ?? 0.5;
    this.emissive = def.emissive || null;
    this.emissiveIntensity = def.emissiveIntensity ?? 1;
    this.opacity = def.opacity ?? 1;
    this.transparent = def.transparent ?? false;
    this.normalStrength = def.normalStrength ?? 1;
    this.clearcoat = def.clearcoat ?? 0;
    this.clearcoatRoughness = def.clearcoatRoughness ?? 0;
    this.subsurface = def.subsurface ?? 0;
    this.subsurfaceColor = def.subsurfaceColor || [0, 0, 0];
    this.anisotropy = def.anisotropy ?? 0;
    this.sheen = def.sheen ?? 0;
    this.sheenColor = def.sheenColor || [0, 0, 0];
    this.ior = def.ior ?? 1.5;
    this.description = def.description || '';
  }

  clone() {
    return new MaterialDef({
      name: this.name,
      category: this.category,
      baseColor: [...this.baseColor],
      metallic: this.metallic,
      roughness: this.roughness,
      emissive: this.emissive ? [...this.emissive] : null,
      emissiveIntensity: this.emissiveIntensity,
      opacity: this.opacity,
      transparent: this.transparent,
      normalStrength: this.normalStrength,
      clearcoat: this.clearcoat,
      clearcoatRoughness: this.clearcoatRoughness,
      subsurface: this.subsurface,
      subsurfaceColor: [...this.subsurfaceColor],
      anisotropy: this.anisotropy,
      sheen: this.sheen,
      sheenColor: [...this.sheenColor],
      ior: this.ior,
      description: this.description,
    });
  }
}

// ============================================================================
// Built-in Presets
// ============================================================================

const PRESETS = {

  // ─── METALS ────────────────────────────────────────────────────────────────

  aluminum: new MaterialDef({
    name: 'aluminum', category: 'metal',
    baseColor: [0.91, 0.92, 0.95], metallic: 1, roughness: 0.25,
    normalStrength: 0.3, ior: 1.5,
    description: 'Lightweight silvery metal with moderate gloss',
  }),

  iron: new MaterialDef({
    name: 'iron', category: 'metal',
    baseColor: [0.56, 0.57, 0.58], metallic: 1, roughness: 0.4,
    normalStrength: 0.5, ior: 1.5,
    description: 'Dark gray ferrous metal, matte finish',
  }),

  copper: new MaterialDef({
    name: 'copper', category: 'metal',
    baseColor: [0.95, 0.64, 0.38], metallic: 1, roughness: 0.2,
    normalStrength: 0.4, ior: 1.5,
    description: 'Warm reddish-orange conductive metal',
  }),

  brass: new MaterialDef({
    name: 'brass', category: 'metal',
    baseColor: [0.88, 0.79, 0.38], metallic: 1, roughness: 0.3,
    normalStrength: 0.4, ior: 1.5,
    description: 'Yellow alloy of copper and zinc',
  }),

  gold: new MaterialDef({
    name: 'gold', category: 'metal',
    baseColor: [1.0, 0.84, 0.0], metallic: 1, roughness: 0.15,
    normalStrength: 0.2, ior: 1.5,
    description: 'Precious yellow metal, highly reflective',
  }),

  silver: new MaterialDef({
    name: 'silver', category: 'metal',
    baseColor: [0.95, 0.93, 0.88], metallic: 1, roughness: 0.1,
    normalStrength: 0.2, ior: 1.5,
    description: 'Bright white precious metal, mirror-like',
  }),

  titanium: new MaterialDef({
    name: 'titanium', category: 'metal',
    baseColor: [0.74, 0.76, 0.78], metallic: 1, roughness: 0.35,
    normalStrength: 0.5, ior: 1.5,
    description: 'Strong lightweight metal with slight blue tint',
  }),

  chrome: new MaterialDef({
    name: 'chrome', category: 'metal',
    baseColor: [0.85, 0.87, 0.91], metallic: 1, roughness: 0.05,
    normalStrength: 0.1, ior: 1.5,
    description: 'Highly reflective plated metal, mirror finish',
  }),

  rustedIron: new MaterialDef({
    name: 'rustedIron', category: 'metal',
    baseColor: [0.55, 0.28, 0.12], metallic: 0.7, roughness: 0.85,
    normalStrength: 0.8, ior: 1.5,
    description: 'Oxidized iron with rough orange-brown patina',
  }),

  brushedSteel: new MaterialDef({
    name: 'brushedSteel', category: 'metal',
    baseColor: [0.78, 0.79, 0.81], metallic: 1, roughness: 0.5,
    anisotropy: 0.8, normalStrength: 0.4, ior: 1.5,
    description: 'Steel with directional brushed grain',
  }),

  // ─── WOODS ────────────────────────────────────────────────────────────────

  oak: new MaterialDef({
    name: 'oak', category: 'wood',
    baseColor: [0.65, 0.47, 0.28], metallic: 0, roughness: 0.7,
    normalStrength: 0.6, ior: 1.5,
    description: 'Hard reddish-brown wood with prominent grain',
  }),

  pine: new MaterialDef({
    name: 'pine', category: 'wood',
    baseColor: [0.82, 0.71, 0.52], metallic: 0, roughness: 0.75,
    normalStrength: 0.5, ior: 1.5,
    description: 'Soft light-yellow wood with subtle grain',
  }),

  mahogany: new MaterialDef({
    name: 'mahogany', category: 'wood',
    baseColor: [0.45, 0.22, 0.12], metallic: 0, roughness: 0.6,
    normalStrength: 0.7, ior: 1.5,
    description: 'Rich dark-red tropical hardwood',
  }),

  birch: new MaterialDef({
    name: 'birch', category: 'wood',
    baseColor: [0.88, 0.82, 0.70], metallic: 0, roughness: 0.65,
    normalStrength: 0.4, ior: 1.5,
    description: 'Pale cream wood with tight grain',
  }),

  walnut: new MaterialDef({
    name: 'walnut', category: 'wood',
    baseColor: [0.40, 0.26, 0.16], metallic: 0, roughness: 0.6,
    normalStrength: 0.7, ior: 1.5,
    description: 'Dark chocolate-brown hardwood',
  }),

  bamboo: new MaterialDef({
    name: 'bamboo', category: 'wood',
    baseColor: [0.76, 0.70, 0.42], metallic: 0, roughness: 0.55,
    normalStrength: 0.5, ior: 1.5,
    description: 'Straw-yellow grass with smooth grain',
  }),

  cork: new MaterialDef({
    name: 'cork', category: 'wood',
    baseColor: [0.62, 0.52, 0.38], metallic: 0, roughness: 0.9,
    normalStrength: 0.8, ior: 1.5,
    description: 'Soft porous bark material, very matte',
  }),

  plywood: new MaterialDef({
    name: 'plywood', category: 'wood',
    baseColor: [0.75, 0.63, 0.41], metallic: 0, roughness: 0.65,
    normalStrength: 0.5, ior: 1.5,
    description: 'Engineered wood composite with uniform grain',
  }),

  // ─── STONE ────────────────────────────────────────────────────────────────

  granite: new MaterialDef({
    name: 'granite', category: 'stone',
    baseColor: [0.60, 0.56, 0.52], metallic: 0, roughness: 0.85,
    normalStrength: 0.7, ior: 1.55,
    description: 'Speckled igneous rock, coarse grain',
  }),

  marble: new MaterialDef({
    name: 'marble', category: 'stone',
    baseColor: [0.90, 0.88, 0.84], metallic: 0, roughness: 0.4,
    normalStrength: 0.5, ior: 1.6,
    description: 'White metamorphic rock with veined pattern',
  }),

  limestone: new MaterialDef({
    name: 'limestone', category: 'stone',
    baseColor: [0.78, 0.74, 0.68], metallic: 0, roughness: 0.9,
    normalStrength: 0.6, ior: 1.5,
    description: 'Soft beige sedimentary rock',
  }),

  slate: new MaterialDef({
    name: 'slate', category: 'stone',
    baseColor: [0.32, 0.30, 0.28], metallic: 0, roughness: 0.75,
    normalStrength: 0.6, ior: 1.5,
    description: 'Dark gray foliated metamorphic rock',
  }),

  sandstone: new MaterialDef({
    name: 'sandstone', category: 'stone',
    baseColor: [0.70, 0.60, 0.48], metallic: 0, roughness: 0.9,
    normalStrength: 0.7, ior: 1.5,
    description: 'Porous tan sedimentary rock',
  }),

  concrete: new MaterialDef({
    name: 'concrete', category: 'stone',
    baseColor: [0.72, 0.72, 0.72], metallic: 0, roughness: 0.92,
    normalStrength: 0.5, ior: 1.5,
    description: 'Gray cementitious building material',
  }),

  brick: new MaterialDef({
    name: 'brick', category: 'stone',
    baseColor: [0.70, 0.34, 0.22], metallic: 0, roughness: 0.85,
    normalStrength: 0.7, ior: 1.5,
    description: 'Red fired-clay building block',
  }),

  cobblestone: new MaterialDef({
    name: 'cobblestone', category: 'stone',
    baseColor: [0.50, 0.47, 0.42], metallic: 0, roughness: 0.9,
    normalStrength: 0.9, ior: 1.55,
    description: 'Rounded paving stones with deep mortar gaps',
  }),

  basalt: new MaterialDef({
    name: 'basalt', category: 'stone',
    baseColor: [0.22, 0.22, 0.24], metallic: 0.1, roughness: 0.8,
    normalStrength: 0.7, ior: 1.6,
    description: 'Dark volcanic rock, fine-grained',
  }),

  obsidian: new MaterialDef({
    name: 'obsidian', category: 'stone',
    baseColor: [0.08, 0.08, 0.10], metallic: 0.2, roughness: 0.15,
    normalStrength: 0.3, ior: 1.65,
    description: 'Black volcanic glass, glossy and sharp',
  }),

  // ─── FABRIC ───────────────────────────────────────────────────────────────

  cotton: new MaterialDef({
    name: 'cotton', category: 'fabric',
    baseColor: [0.90, 0.88, 0.82], metallic: 0, roughness: 0.95,
    sheen: 0.05, sheenColor: [1, 1, 1], normalStrength: 0.3, ior: 1.3,
    description: 'Soft matte natural fiber textile',
  }),

  silk: new MaterialDef({
    name: 'silk', category: 'fabric',
    baseColor: [0.92, 0.85, 0.70], metallic: 0, roughness: 0.25,
    sheen: 0.6, sheenColor: [1.0, 0.95, 0.8], normalStrength: 0.2, ior: 1.4,
    description: 'Luxurious smooth woven fiber with luster',
  }),

  velvet: new MaterialDef({
    name: 'velvet', category: 'fabric',
    baseColor: [0.50, 0.10, 0.25], metallic: 0, roughness: 0.7,
    sheen: 0.4, sheenColor: [0.8, 0.3, 0.5], normalStrength: 0.6, ior: 1.35,
    description: 'Plush piled fabric with deep color and soft sheen',
  }),

  denim: new MaterialDef({
    name: 'denim', category: 'fabric',
    baseColor: [0.22, 0.30, 0.52], metallic: 0, roughness: 0.85,
    normalStrength: 0.5, ior: 1.3,
    description: 'Durable cotton twill weave, indigo blue',
  }),

  leather: new MaterialDef({
    name: 'leather', category: 'fabric',
    baseColor: [0.40, 0.22, 0.12], metallic: 0, roughness: 0.55,
    sheen: 0.15, sheenColor: [0.6, 0.4, 0.3], normalStrength: 0.7, ior: 1.5,
    description: 'Tanned animal hide with natural grain',
  }),

  wool: new MaterialDef({
    name: 'wool', category: 'fabric',
    baseColor: [0.75, 0.65, 0.55], metallic: 0, roughness: 0.95,
    normalStrength: 0.4, ior: 1.3,
    description: 'Warm fuzzy natural fiber with high diffuse',
  }),

  felt: new MaterialDef({
    name: 'felt', category: 'fabric',
    baseColor: [0.65, 0.55, 0.45], metallic: 0, roughness: 1.0,
    normalStrength: 0.2, ior: 1.3,
    description: 'Compressed fibrous matte textile',
  }),

  canvas: new MaterialDef({
    name: 'canvas', category: 'fabric',
    baseColor: [0.75, 0.68, 0.55], metallic: 0, roughness: 0.9,
    normalStrength: 0.5, ior: 1.3,
    description: 'Heavy-duty woven fabric with visible weave',
  }),

  satin: new MaterialDef({
    name: 'satin', category: 'fabric',
    baseColor: [0.88, 0.82, 0.75], metallic: 0, roughness: 0.2,
    sheen: 0.7, sheenColor: [1.0, 0.97, 0.9], normalStrength: 0.15, ior: 1.4,
    description: 'Glossy weave with high light reflection',
  }),

  // ─── ORGANIC ───────────────────────────────────────────────────────────────

  skin: new MaterialDef({
    name: 'skin', category: 'organic',
    baseColor: [0.85, 0.65, 0.55], metallic: 0, roughness: 0.6,
    subsurface: 0.4, subsurfaceColor: [0.85, 0.35, 0.25], normalStrength: 0.3,
    ior: 1.4,
    description: 'Human skin with warm subsurface scattering',
  }),

  hair: new MaterialDef({
    name: 'hair', category: 'organic',
    baseColor: [0.12, 0.08, 0.06], metallic: 0, roughness: 0.4,
    anisotropy: 0.9, normalStrength: 0.2, ior: 1.55,
    description: 'Anisotropic fiber with directional specular',
  }),

  eye: new MaterialDef({
    name: 'eye', category: 'organic',
    baseColor: [0.90, 0.87, 0.82], metallic: 0, roughness: 0.05,
    clearcoat: 0.8, clearcoatRoughness: 0.02, ior: 1.38,
    description: 'Wet cornea with high clarity and reflectivity',
  }),

  tooth: new MaterialDef({
    name: 'tooth', category: 'organic',
    baseColor: [0.92, 0.88, 0.80], metallic: 0, roughness: 0.15,
    subsurface: 0.15, subsurfaceColor: [0.95, 0.90, 0.80],
    normalStrength: 0.2, ior: 1.63,
    description: 'Enamel surface with slight subsurface transmittance',
  }),

  bone: new MaterialDef({
    name: 'bone', category: 'organic',
    baseColor: [0.82, 0.78, 0.70], metallic: 0, roughness: 0.7,
    normalStrength: 0.5, ior: 1.55,
    description: 'Off-white calcified tissue with microporous surface',
  }),

  coral: new MaterialDef({
    name: 'coral', category: 'organic',
    baseColor: [0.90, 0.50, 0.40], metallic: 0, roughness: 0.75,
    normalStrength: 0.8, ior: 1.5,
    description: 'Pink-red calcareous marine skeleton',
  }),

  leaf: new MaterialDef({
    name: 'leaf', category: 'organic',
    baseColor: [0.25, 0.55, 0.15], metallic: 0, roughness: 0.6,
    subsurface: 0.5, subsurfaceColor: [0.3, 0.7, 0.2],
    normalStrength: 0.6, ior: 1.4,
    description: 'Thin plant surface with strong subsurface scattering',
  }),

  bark: new MaterialDef({
    name: 'bark', category: 'organic',
    baseColor: [0.40, 0.28, 0.18], metallic: 0, roughness: 0.9,
    normalStrength: 0.9, ior: 1.5,
    description: 'Rough tree trunk outer layer, deeply textured',
  }),

  grass: new MaterialDef({
    name: 'grass', category: 'organic',
    baseColor: [0.35, 0.60, 0.20], metallic: 0, roughness: 0.85,
    subsurface: 0.3, subsurfaceColor: [0.4, 0.7, 0.2],
    normalStrength: 0.7, ior: 1.4,
    description: 'Fresh green turf with slight translucency',
  }),

  moss: new MaterialDef({
    name: 'moss', category: 'organic',
    baseColor: [0.30, 0.50, 0.20], metallic: 0, roughness: 0.95,
    normalStrength: 0.6, ior: 1.4,
    description: 'Soft spongy green growth, highly diffuse',
  }),

  // ─── PLASTIC ──────────────────────────────────────────────────────────────

  abs: new MaterialDef({
    name: 'abs', category: 'plastic',
    baseColor: [0.85, 0.85, 0.88], metallic: 0, roughness: 0.35,
    normalStrength: 0.2, ior: 1.57,
    description: 'Light gray thermoplastic, slight gloss',
  }),

  acrylic: new MaterialDef({
    name: 'acrylic', category: 'plastic',
    baseColor: [0.90, 0.92, 0.95], metallic: 0, roughness: 0.1,
    transparent: true, opacity: 0.85, clearcoat: 0.3, clearcoatRoughness: 0.05,
    normalStrength: 0.1, ior: 1.49,
    description: 'Transparent glossy plexiglass',
  }),

  nylon: new MaterialDef({
    name: 'nylon', category: 'plastic',
    baseColor: [0.82, 0.80, 0.78], metallic: 0, roughness: 0.55,
    normalStrength: 0.3, ior: 1.53,
    description: 'Smooth synthetic polymer with satin finish',
  }),

  rubber: new MaterialDef({
    name: 'rubber', category: 'plastic',
    baseColor: [0.12, 0.12, 0.14], metallic: 0, roughness: 0.9,
    normalStrength: 0.4, ior: 1.5,
    description: 'Dark elastomeric material, very matte',
  }),

  silicone: new MaterialDef({
    name: 'silicone', category: 'plastic',
    baseColor: [0.78, 0.80, 0.82], metallic: 0, roughness: 0.4,
    normalStrength: 0.2, ior: 1.43,
    description: 'Soft translucent polymer with matte finish',
  }),

  teflon: new MaterialDef({
    name: 'teflon', category: 'plastic',
    baseColor: [0.92, 0.92, 0.94], metallic: 0, roughness: 0.15,
    normalStrength: 0.1, ior: 1.35,
    description: 'Low-friction fluoropolymer, slick surface',
  }),

  // ─── GLASS ────────────────────────────────────────────────────────────────

  clearGlass: new MaterialDef({
    name: 'clearGlass', category: 'glass',
    baseColor: [0.97, 0.98, 1.0], metallic: 0, roughness: 0.02,
    transparent: true, opacity: 0.15, clearcoat: 1, clearcoatRoughness: 0.01,
    ior: 1.52,
    description: 'Optically clear float glass',
  }),

  frostedGlass: new MaterialDef({
    name: 'frostedGlass', category: 'glass',
    baseColor: [0.92, 0.93, 0.95], metallic: 0, roughness: 0.3,
    transparent: true, opacity: 0.3, clearcoat: 0.5, clearcoatRoughness: 0.2,
    ior: 1.52,
    description: 'Acid-etched translucent glass',
  }),

  stainedGlass: new MaterialDef({
    name: 'stainedGlass', category: 'glass',
    baseColor: [0.55, 0.20, 0.65], metallic: 0, roughness: 0.1,
    transparent: true, opacity: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.05,
    emissive: [0.55, 0.20, 0.65], emissiveIntensity: 0.15,
    subsurface: 0.3, subsurfaceColor: [0.6, 0.3, 0.7],
    ior: 1.54,
    description: 'Colored glass with deep hue and light emission',
  }),

  bulbGlass: new MaterialDef({
    name: 'bulbGlass', category: 'glass',
    baseColor: [0.95, 0.96, 0.98], metallic: 0, roughness: 0.15,
    transparent: true, opacity: 0.4, clearcoat: 0.4, clearcoatRoughness: 0.05,
    ior: 1.47,
    description: 'Thin blown glass with subtle frosted coating',
  }),

  diamond: new MaterialDef({
    name: 'diamond', category: 'glass',
    baseColor: [0.98, 0.99, 1.0], metallic: 0, roughness: 0.0,
    transparent: true, opacity: 0.05, clearcoat: 1, clearcoatRoughness: 0.0,
    ior: 2.42,
    description: 'Brilliant gemstone, extremely high refractive index',
  }),

  // ─── LIQUID ───────────────────────────────────────────────────────────────

  water: new MaterialDef({
    name: 'water', category: 'liquid',
    baseColor: [0.15, 0.35, 0.55], metallic: 0, roughness: 0.02,
    transparent: true, opacity: 0.2,
    clearcoat: 1, clearcoatRoughness: 0.0,
    ior: 1.33,
    description: 'Clear liquid with subtle blue tint',
  }),

  oil: new MaterialDef({
    name: 'oil', category: 'liquid',
    baseColor: [0.55, 0.50, 0.15], metallic: 0, roughness: 0.05,
    transparent: true, opacity: 0.4,
    clearcoat: 0.8, clearcoatRoughness: 0.02,
    ior: 1.47,
    description: 'Viscous amber hydrocarbon liquid',
  }),

  mercury: new MaterialDef({
    name: 'mercury', category: 'liquid',
    baseColor: [0.85, 0.87, 0.90], metallic: 1, roughness: 0.02,
    normalStrength: 0.1, ior: 1.5,
    description: 'Silvery reflective liquid metal',
  }),

  milk: new MaterialDef({
    name: 'milk', category: 'liquid',
    baseColor: [0.92, 0.90, 0.82], metallic: 0, roughness: 0.2,
    transparent: true, opacity: 0.5,
    subsurface: 0.3, subsurfaceColor: [0.95, 0.93, 0.85],
    ior: 1.35,
    description: 'Opaque white dairy liquid with scattering',
  }),

  wine: new MaterialDef({
    name: 'wine', category: 'liquid',
    baseColor: [0.40, 0.05, 0.10], metallic: 0, roughness: 0.1,
    transparent: true, opacity: 0.35,
    clearcoat: 0.5, clearcoatRoughness: 0.02,
    subsurface: 0.2, subsurfaceColor: [0.5, 0.1, 0.15],
    ior: 1.36,
    description: 'Deep red alcoholic beverage',
  }),

  lava: new MaterialDef({
    name: 'lava', category: 'liquid',
    baseColor: [1.0, 0.25, 0.05], metallic: 0.2, roughness: 0.6,
    emissive: [1.0, 0.3, 0.05], emissiveIntensity: 2.0,
    normalStrength: 0.5, ior: 1.5,
    description: 'Molten rock emitting intense orange light',
  }),

  honey: new MaterialDef({
    name: 'honey', category: 'liquid',
    baseColor: [0.85, 0.65, 0.15], metallic: 0, roughness: 0.08,
    transparent: true, opacity: 0.3,
    clearcoat: 0.6, clearcoatRoughness: 0.02,
    ior: 1.50,
    description: 'Viscous golden sweet liquid',
  }),

  // ─── GROUND ───────────────────────────────────────────────────────────────

  soil: new MaterialDef({
    name: 'soil', category: 'ground',
    baseColor: [0.35, 0.25, 0.15], metallic: 0, roughness: 0.95,
    normalStrength: 0.8, ior: 1.5,
    description: 'Dark brown loamy earth',
  }),

  sand: new MaterialDef({
    name: 'sand', category: 'ground',
    baseColor: [0.76, 0.70, 0.50], metallic: 0, roughness: 0.9,
    normalStrength: 0.5, ior: 1.5,
    description: 'Fine granular silica particles',
  }),

  gravel: new MaterialDef({
    name: 'gravel', category: 'ground',
    baseColor: [0.55, 0.50, 0.42], metallic: 0, roughness: 0.92,
    normalStrength: 0.9, ior: 1.5,
    description: 'Small mixed stone fragments',
  }),

  mud: new MaterialDef({
    name: 'mud', category: 'ground',
    baseColor: [0.40, 0.30, 0.18], metallic: 0, roughness: 0.85,
    normalStrength: 0.6, ior: 1.5,
    description: 'Wet soil with slight sheen',
  }),

  snow: new MaterialDef({
    name: 'snow', category: 'ground',
    baseColor: [0.95, 0.96, 0.97], metallic: 0, roughness: 0.85,
    normalStrength: 0.3, ior: 1.3,
    description: 'Compressed crystalline white precipitation',
  }),

  ice: new MaterialDef({
    name: 'ice', category: 'ground',
    baseColor: [0.85, 0.90, 0.95], metallic: 0, roughness: 0.1,
    transparent: true, opacity: 0.6,
    clearcoat: 0.7, clearcoatRoughness: 0.05,
    normalStrength: 0.3, ior: 1.31,
    description: 'Frozen water with glassy clarity',
  }),

  asphalt: new MaterialDef({
    name: 'asphalt', category: 'ground',
    baseColor: [0.15, 0.15, 0.17], metallic: 0, roughness: 0.88,
    normalStrength: 0.6, ior: 1.5,
    description: 'Dark bituminous paving surface',
  }),

  clay: new MaterialDef({
    name: 'clay', category: 'ground',
    baseColor: [0.68, 0.48, 0.32], metallic: 0, roughness: 0.85,
    normalStrength: 0.5, ior: 1.5,
    description: 'Fine-grained earthy sediment',
  }),

  // ─── SPECIAL ──────────────────────────────────────────────────────────────

  neon: new MaterialDef({
    name: 'neon', category: 'plastic',
    baseColor: [1.0, 0.15, 0.55], metallic: 0, roughness: 0.4,
    emissive: [1.0, 0.15, 0.55], emissiveIntensity: 3.0,
    normalStrength: 0.1, ior: 1.5,
    description: 'Brightly glowing fluorescent color',
  }),

  hologram: new MaterialDef({
    name: 'hologram', category: 'plastic',
    baseColor: [0.2, 0.8, 1.0], metallic: 0, roughness: 0.05,
    transparent: true, opacity: 0.35,
    emissive: [0.2, 0.8, 1.0], emissiveIntensity: 1.5,
    clearcoat: 0.5, clearcoatRoughness: 0.0,
    ior: 1.0,
    description: 'Projected light display with ethereal quality',
  }),

  iridescent: new MaterialDef({
    name: 'iridescent', category: 'plastic',
    baseColor: [0.5, 0.7, 0.9], metallic: 0.3, roughness: 0.15,
    clearcoat: 0.6, clearcoatRoughness: 0.05,
    anisotropy: 0.5, normalStrength: 0.2, ior: 1.45,
    description: 'Thin-film interference with shifting colors',
  }),

  velvet_drape: new MaterialDef({
    name: 'velvet_drape', category: 'fabric',
    baseColor: [0.45, 0.08, 0.20], metallic: 0, roughness: 0.65,
    sheen: 0.5, sheenColor: [0.8, 0.2, 0.4],
    normalStrength: 0.5, ior: 1.35,
    description: 'Deep crimson draped velvet with rich luster',
  }),

  mirror: new MaterialDef({
    name: 'mirror', category: 'metal',
    baseColor: [1.0, 1.0, 1.0], metallic: 1, roughness: 0.0,
    normalStrength: 0.0, ior: 1.5,
    description: 'Perfect reflective surface',
  }),

  carbonFiber: new MaterialDef({
    name: 'carbonFiber', category: 'plastic',
    baseColor: [0.12, 0.12, 0.14], metallic: 0.2, roughness: 0.25,
    anisotropy: 0.9, normalStrength: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.1,
    ior: 1.5,
    description: 'Woven black composite with directional weave pattern',
  }),
};

// ============================================================================
// MaterialLibrary
// ============================================================================

class MaterialLibrary {
  constructor() {
    this._map = new Map();
    this._initDefaults();
  }

  _initDefaults() {
    for (const [name, def] of Object.entries(PRESETS)) {
      this._map.set(name, def.clone());
    }
  }

  get(name) {
    return this._map.get(name) || null;
  }

  getAll() {
    return Array.from(this._map.values());
  }

  getByCategory(cat) {
    return this.getAll().filter(m => m.category === cat);
  }

  add(name, def) {
    if (def instanceof MaterialDef) {
      def.name = name;
      this._map.set(name, def);
    } else {
      def.name = name;
      this._map.set(name, new MaterialDef(def));
    }
  }

  remove(name) {
    this._map.delete(name);
  }

  toJSON() {
    return this.getAll().map(m => ({
      name: m.name,
      category: m.category,
      baseColor: m.baseColor,
      metallic: m.metallic,
      roughness: m.roughness,
      emissive: m.emissive,
      emissiveIntensity: m.emissiveIntensity,
      opacity: m.opacity,
      transparent: m.transparent,
      normalStrength: m.normalStrength,
      clearcoat: m.clearcoat,
      clearcoatRoughness: m.clearcoatRoughness,
      subsurface: m.subsurface,
      subsurfaceColor: m.subsurfaceColor,
      anisotropy: m.anisotropy,
      sheen: m.sheen,
      sheenColor: m.sheenColor,
      ior: m.ior,
      description: m.description,
    }));
  }

  fromJSON(json) {
    this._map.clear();
    for (const item of json) {
      this._map.set(item.name, new MaterialDef(item));
    }
  }
}

// ============================================================================
// PBRPresets
// ============================================================================

class PBRPresets {
  static metal(name) {
    const lib = new MaterialLibrary();
    const metals = lib.getByCategory('metal');
    for (const m of metals) {
      if (m.name.toLowerCase() === name.toLowerCase()) return m;
    }
    return null;
  }

  static wood(name) {
    const lib = new MaterialLibrary();
    const woods = lib.getByCategory('wood');
    for (const m of woods) {
      if (m.name.toLowerCase() === name.toLowerCase()) return m;
    }
    return null;
  }

  static stone(name) {
    const lib = new MaterialLibrary();
    const stones = lib.getByCategory('stone');
    for (const m of stones) {
      if (m.name.toLowerCase() === name.toLowerCase()) return m;
    }
    return null;
  }

  static fabric(name) {
    const lib = new MaterialLibrary();
    const fabrics = lib.getByCategory('fabric');
    for (const m of fabrics) {
      if (m.name.toLowerCase() === name.toLowerCase()) return m;
    }
    return null;
  }

  static random(seed) {
    const rng = seed != null ? mulberry32(typeof seed === 'string' ? seed.length + seed.charCodeAt(0) : seed) : mulberry32(Date.now());
    const categories = ['metal', 'wood', 'stone', 'fabric', 'organic', 'plastic', 'glass', 'liquid', 'ground'];
    const cat = categories[Math.floor(rng() * categories.length)];
    const lib = new MaterialLibrary();
    const pool = lib.getByCategory(cat);
    if (pool.length === 0) return lib.get('aluminum');
    const base = pool[Math.floor(rng() * pool.length)];
    const r = new MaterialDef({
      name: `random_${base.name}`,
      category: cat,
      baseColor: [rng(), rng(), rng()],
      metallic: clamp(base.metallic + (rng() - 0.5) * 0.3, 0, 1),
      roughness: clamp(base.roughness + (rng() - 0.5) * 0.3, 0, 1),
      emissive: rng() > 0.7 ? [rng() * 0.5, rng() * 0.5, rng() * 0.5] : null,
      emissiveIntensity: rng() * 3,
      opacity: clamp(base.opacity + (rng() - 0.5) * 0.2, 0, 1),
      transparent: base.transparent || rng() > 0.85,
      normalStrength: clamp(base.normalStrength + (rng() - 0.5) * 0.4, 0, 1),
      clearcoat: clamp(base.clearcoat + (rng() - 0.5) * 0.3, 0, 1),
      clearcoatRoughness: clamp(base.clearcoatRoughness + (rng() - 0.5) * 0.2, 0, 1),
      subsurface: clamp(base.subsurface + (rng() - 0.5) * 0.3, 0, 1),
      subsurfaceColor: [rng(), rng(), rng()],
      anisotropy: clamp((rng() - 0.5) * 0.8, 0, 1),
      sheen: clamp((rng() - 0.5) * 0.6, 0, 1),
      sheenColor: [rng(), rng(), rng()],
      ior: 1.3 + rng() * 0.7,
      description: `Randomly generated material based on ${base.name}`,
    });
    return r;
  }
}

// ============================================================================
// ProceduralTexture
// ============================================================================

class ProceduralTexture {

  // ─── Checkerboard ─────────────────────────────────────────────────────────

  static checkerboard(w, h, scale = 8, color1 = [1, 1, 1], color2 = [0, 0, 0]) {
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cx = Math.floor(x / scale);
        const cy = Math.floor(y / scale);
        const even = (cx + cy) % 2 === 0;
        const col = even ? color1 : color2;
        const i = (y * w + x) * 4;
        out[i] = toByte(col[0]);
        out[i + 1] = toByte(col[1]);
        out[i + 2] = toByte(col[2]);
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Grid ─────────────────────────────────────────────────────────────────

  static grid(w, h, cellSize = 32, lineWidth = 2, lineColor = [0, 0, 0], bgColor = [1, 1, 1]) {
    const out = new Uint8Array(w * h * 4);
    const lw = Math.max(1, Math.round(lineWidth));
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const mx = x % cellSize;
        const my = y % cellSize;
        const onLine = mx < lw || my < lw;
        const col = onLine ? lineColor : bgColor;
        const i = (y * w + x) * 4;
        out[i] = toByte(col[0]);
        out[i + 1] = toByte(col[1]);
        out[i + 2] = toByte(col[2]);
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Perlin Noise ─────────────────────────────────────────────────────────

  static noise(w, h, scale = 16, seed = 42) {
    const noiseGen = new Noise(seed);
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / scale;
        const ny = y / scale;
        const n = noiseGen.noise2D(nx, ny) * 0.5 + 0.5;
        const i = (y * w + x) * 4;
        const b = toByte(clamp(n, 0, 1));
        out[i] = b;
        out[i + 1] = b;
        out[i + 2] = b;
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Marble ───────────────────────────────────────────────────────────────

  static marble(w, h, scale = 20, veinFreq = 4, colors = null) {
    const c1 = colors ? colors[0] || [0.9, 0.85, 0.8] : [0.9, 0.85, 0.8];
    const c2 = colors ? colors[1] || [0.45, 0.40, 0.35] : [0.45, 0.40, 0.35];
    const noiseGen = new Noise(42);
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / scale;
        const ny = y / scale;
        const n = noiseGen.noise2D(nx * 0.5, ny * 0.5);
        const d = Math.sin((nx + n * 0.5) * veinFreq * Math.PI) * 0.5 + 0.5;
        const t = clamp(d + n * 0.15, 0, 1);
        const r = lerp(c1[0], c2[0], t);
        const g = lerp(c1[1], c2[1], t);
        const b = lerp(c1[2], c2[2], t);
        const i = (y * w + x) * 4;
        out[i] = toByte(r);
        out[i + 1] = toByte(g);
        out[i + 2] = toByte(b);
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Wood ─────────────────────────────────────────────────────────────────

  static wood(w, h, scale = 30, ringFreq = 6, grainNoise = 0.3) {
    const noiseGen = new Noise(42);
    const out = new Uint8Array(w * h * 4);
    const centerX = w / 2;
    const centerY = h / 2;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - centerX) / scale;
        const dy = (y - centerY) / scale;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const n = noiseGen.noise2D(x / (scale * 0.5), y / (scale * 0.5)) * grainNoise;
        const ring = Math.sin((dist + n) * ringFreq * Math.PI * 2) * 0.5 + 0.5;
        const light = lerp(0.55, 0.75, ring);
        const dark = lerp(0.30, 0.50, ring);
        const t = clamp(ring * 0.7 + n * 0.3, 0, 1);
        const r = lerp(0.65, 0.45, t);
        const g = lerp(0.50, 0.30, t);
        const b = lerp(0.30, 0.15, t);
        const i = (y * w + x) * 4;
        out[i] = toByte(r);
        out[i + 1] = toByte(g);
        out[i + 2] = toByte(b);
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Granite ──────────────────────────────────────────────────────────────

  static granite(w, h, scale = 12, seed = 42) {
    const noiseGen = new Noise(seed);
    const rng = mulberry32(seed + 1);
    const speckles = [];
    for (let i = 0; i < 200; i++) {
      speckles.push({
        x: rng() * w,
        y: rng() * h,
        size: 1 + rng() * 3,
        color: [0.3 + rng() * 0.2, 0.3 + rng() * 0.2, 0.3 + rng() * 0.2],
      });
    }
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const nx = x / scale;
        const ny = y / scale;
        const n = noiseGen.noise2D(nx, ny) * 0.5 + 0.5;
        let r = lerp(0.55, 0.65, n);
        let g = lerp(0.50, 0.60, n);
        let b = lerp(0.45, 0.55, n);
        for (const s of speckles) {
          const dx = x - s.x;
          const dy = y - s.y;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < s.size) {
            const t = 1 - d / s.size;
            r = lerp(r, s.color[0], t * 0.8);
            g = lerp(g, s.color[1], t * 0.8);
            b = lerp(b, s.color[2], t * 0.8);
          }
        }
        const i = (y * w + x) * 4;
        out[i] = toByte(clamp(r, 0, 1));
        out[i + 1] = toByte(clamp(g, 0, 1));
        out[i + 2] = toByte(clamp(b, 0, 1));
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Brick ────────────────────────────────────────────────────────────────

  static brick(w, h, brickW = 64, brickH = 32, mortarW = 4,
    mortarColor = [0.50, 0.45, 0.40],
    brickColor1 = [0.70, 0.34, 0.22],
    brickColor2 = [0.60, 0.28, 0.18]) {
    const mw = Math.max(1, Math.round(mortarW));
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const row = Math.floor(y / (brickH + mw));
        const col = Math.floor(x / (brickW + mw));
        const offsetX = (row % 2) * ((brickW + mw) / 2);
        const bx = (x + offsetX) % (brickW + mw);
        const by = y % (brickH + mw);
        const isMortar = bx < mw || by < mw;
        const colIdx = (row * 1000 + col) % 2 === 0;
        const brickCol = colIdx ? brickColor1 : brickColor2;
        const c = isMortar ? mortarColor : brickCol;
        const i = (y * w + x) * 4;
        out[i] = toByte(c[0]);
        out[i + 1] = toByte(c[1]);
        out[i + 2] = toByte(c[2]);
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Hexagon ──────────────────────────────────────────────────────────────

  static hexagon(w, h, scale = 20, color1 = [0.8, 0.2, 0.2], color2 = [0.2, 0.2, 0.8]) {
    const out = new Uint8Array(w * h * 4);
    const dx = scale * 1.5;
    const dy = scale * Math.sqrt(3);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const cx = x / dx;
        const cy = y / dy;
        const ix = Math.round(cx);
        const iy = Math.round(cy);
        const ox = cx - ix;
        const oy = cy - iy;
        let minDist = Infinity;
        let idx = 0;
        for (let oxx = -1; oxx <= 1; oxx++) {
          for (let oyy = -1; oyy <= 1; oyy++) {
            const nx = ix + oxx;
            const ny = iy + oyy;
            const hexX = nx * dx + (ny % 2) * (dx / 2);
            const hexY = ny * dy;
            const hx = x - hexX;
            const hy = y - hexY;
            const dist = hx * hx + hy * hy;
            if (dist < minDist) {
              minDist = dist;
              idx = nx * 10007 + ny;
            }
          }
        }
        const col = idx % 2 === 0 ? color1 : color2;
        const i = (y * w + x) * 4;
        out[i] = toByte(col[0]);
        out[i + 1] = toByte(col[1]);
        out[i + 2] = toByte(col[2]);
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Voronoi ──────────────────────────────────────────────────────────────

  static voronoi(w, h, cells = 16, seed = 42) {
    const rng = mulberry32(seed);
    const points = [];
    for (let i = 0; i < cells; i++) {
      points.push({ x: rng() * w, y: rng() * h });
    }
    const colors = [];
    const colorRng = mulberry32(seed + 1);
    for (let i = 0; i < cells; i++) {
      colors.push([colorRng() * 0.8 + 0.2, colorRng() * 0.8 + 0.2, colorRng() * 0.8 + 0.2]);
    }
    const out = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let minDist = Infinity;
        let nearest = 0;
        for (let pi = 0; pi < points.length; pi++) {
          const dx = x - points[pi].x;
          const dy = y - points[pi].y;
          const d = dx * dx + dy * dy;
          if (d < minDist) {
            minDist = d;
            nearest = pi;
          }
        }
        const col = colors[nearest];
        const edge = Math.sqrt(minDist) < 1.5 ? 0 : 1;
        const i = (y * w + x) * 4;
        out[i] = toByte(clamp(col[0] * edge, 0, 1));
        out[i + 1] = toByte(clamp(col[1] * edge, 0, 1));
        out[i + 2] = toByte(clamp(col[2] * edge, 0, 1));
        out[i + 3] = 255;
      }
    }
    return out;
  }

  // ─── Normal Map from Height ───────────────────────────────────────────────

  static normalMapFromHeight(heightMap, w, h, strength = 1) {
    const out = new Float32Array(w * h * 4);
    const s = strength * 0.1;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ix = (y * w + x);
        const left = x > 0 ? heightMap[y * w + (x - 1)] : heightMap[y * w + x];
        const right = x < w - 1 ? heightMap[y * w + (x + 1)] : heightMap[y * w + x];
        const up = y > 0 ? heightMap[(y - 1) * w + x] : heightMap[y * w + x];
        const down = y < h - 1 ? heightMap[(y + 1) * w + x] : heightMap[y * w + x];
        const dx = (right - left) * s;
        const dy = (down - up) * s;
        const len = Math.sqrt(dx * dx + dy * dy + 1);
        const i = ix * 4;
        out[i] = (dx / len) * 0.5 + 0.5;
        out[i + 1] = (dy / len) * 0.5 + 0.5;
        out[i + 2] = (1 / len) * 0.5 + 0.5;
        out[i + 3] = 1;
      }
    }
    return out;
  }

  // ─── Roughness from Height ────────────────────────────────────────────────

  static roughnessFromHeight(heightMap, w, h) {
    const out = new Float32Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ix = y * w + x;
        const left = x > 0 ? heightMap[y * w + (x - 1)] : heightMap[ix];
        const right = x < w - 1 ? heightMap[y * w + (x + 1)] : heightMap[ix];
        const up = y > 0 ? heightMap[(y - 1) * w + x] : heightMap[ix];
        const down = y < h - 1 ? heightMap[(y + 1) * w + x] : heightMap[ix];
        const dx = Math.abs(right - left);
        const dy = Math.abs(down - up);
        out[ix] = clamp((dx + dy) * 2, 0, 1);
      }
    }
    return out;
  }

  // ─── Triplanar Texture ────────────────────────────────────────────────────

  static triplanarTexture(position, normal, texFunc) {
    const nAbs = new Vec3(Math.abs(normal.x), Math.abs(normal.y), Math.abs(normal.z));
    const total = nAbs.x + nAbs.y + nAbs.z;
    if (total < 1e-8) return new Vec3(0, 0, 0);
    const weights = new Vec3(nAbs.x / total, nAbs.y / total, nAbs.z / total);

    const sampleXY = texFunc(position.x, position.y);
    const sampleXZ = texFunc(position.x, position.z);
    const sampleZY = texFunc(position.z, position.y);

    const blend = new Vec3(
      weights.x * sampleXY + weights.y * sampleXZ + weights.z * sampleZY,
      0, 0
    );
    return blend;
  }

  // ─── Blend Maps ───────────────────────────────────────────────────────────

  static blendMaps(base, overlay, mode) {
    const len = Math.min(base.length, overlay.length);
    const out = new Uint8Array(len);
    for (let i = 0; i < len; i += 4) {
      const br = base[i] / 255;
      const bg = base[i + 1] / 255;
      const bb = base[i + 2] / 255;
      const or = overlay[i] / 255;
      const og = overlay[i + 1] / 255;
      const ob = overlay[i + 2] / 255;
      const ba = i + 3 < base.length ? base[i + 3] / 255 : 1;
      const oa = i + 3 < overlay.length ? overlay[i + 3] / 255 : 1;

      let r, g, b, a;
      switch (mode) {
        case 'multiply':
          r = br * or;
          g = bg * og;
          b = bb * ob;
          a = ba * oa;
          break;
        case 'overlay':
          r = br < 0.5 ? 2 * br * or : 1 - 2 * (1 - br) * (1 - or);
          g = bg < 0.5 ? 2 * bg * og : 1 - 2 * (1 - bg) * (1 - og);
          b = bb < 0.5 ? 2 * bb * ob : 1 - 2 * (1 - bb) * (1 - ob);
          a = lerp(ba, oa, 0.5);
          break;
        case 'screen':
          r = 1 - (1 - br) * (1 - or);
          g = 1 - (1 - bg) * (1 - og);
          b = 1 - (1 - bb) * (1 - ob);
          a = lerp(ba, oa, 0.5);
          break;
        case 'add':
          r = Math.min(br + or, 1);
          g = Math.min(bg + og, 1);
          b = Math.min(bb + ob, 1);
          a = Math.min(ba + oa, 1);
          break;
        default:
          r = br; g = bg; b = bb; a = ba;
      }
      out[i] = toByte(r);
      out[i + 1] = toByte(g);
      out[i + 2] = toByte(b);
      out[i + 3] = toByte(a);
    }
    return out;
  }
}

// ============================================================================
// PhysicalMaterial — MeshPhysicalMaterial-level PBR
// ============================================================================

class PhysicalMaterial extends MaterialDef {
  constructor(def) {
    super(def);
    this.transmission = def.transmission ?? 0;
    this.thickness = def.thickness ?? 0;
    this.anisotropyRotation = def.anisotropyRotation ?? 0;
    this.iridescence = def.iridescence ?? 0;
    this.specularIntensity = def.specularIntensity ?? 1;
    this.envMapIntensity = def.envMapIntensity ?? 1;
    this.doubleSided = def.doubleSided ?? false;
  }

  clone() {
    return new PhysicalMaterial({
      name: this.name,
      category: this.category,
      baseColor: [...this.baseColor],
      metallic: this.metallic,
      roughness: this.roughness,
      emissive: this.emissive ? [...this.emissive] : null,
      emissiveIntensity: this.emissiveIntensity,
      opacity: this.opacity,
      transparent: this.transparent,
      normalStrength: this.normalStrength,
      clearcoat: this.clearcoat,
      clearcoatRoughness: this.clearcoatRoughness,
      subsurface: this.subsurface,
      subsurfaceColor: [...this.subsurfaceColor],
      anisotropy: this.anisotropy,
      anisotropyRotation: this.anisotropyRotation,
      sheen: this.sheen,
      sheenColor: [...this.sheenColor],
      ior: this.ior,
      transmission: this.transmission,
      thickness: this.thickness,
      iridescence: this.iridescence,
      specularIntensity: this.specularIntensity,
      envMapIntensity: this.envMapIntensity,
      doubleSided: this.doubleSided,
      description: this.description,
    });
  }

  toThreeMaterial() {
    const m = {
      color: new Array(this.baseColor[0], this.baseColor[1], this.baseColor[2]),
      metalness: this.metallic,
      roughness: this.roughness,
      clearcoat: this.clearcoat,
      clearcoatRoughness: this.clearcoatRoughness,
      sheen: this.sheen,
      sheenColor: this.sheenColor ? new Array(this.sheenColor[0], this.sheenColor[1], this.sheenColor[2]) : undefined,
      transmission: this.transmission,
      thickness: this.thickness,
      ior: this.ior,
      anisotropy: this.anisotropy,
      anisotropyRotation: this.anisotropyRotation,
      iridescence: this.iridescence,
      specularIntensity: this.specularIntensity,
      envMapIntensity: this.envMapIntensity,
      side: this.doubleSided ? 2 : 0,
    };
    if (this.emissive) {
      m.emissive = new Array(this.emissive[0], this.emissive[1], this.emissive[2]);
      m.emissiveIntensity = this.emissiveIntensity;
    }
    if (this.opacity < 1) {
      m.transparent = true;
      m.opacity = this.opacity;
    }
    return m;
  }

  // ─── Presets ─────────────────────────────────────────────────────────────

  static wood() {
    return new PhysicalMaterial({
      name: 'physicalWood', category: 'wood',
      baseColor: [0.65, 0.47, 0.28], metallic: 0, roughness: 0.72,
      normalStrength: 0.6, ior: 1.5,
      description: 'Warm brown wood, rough, no clearcoat',
    });
  }

  static bark() {
    return new PhysicalMaterial({
      name: 'physicalBark', category: 'organic',
      baseColor: [0.40, 0.28, 0.18], metallic: 0, roughness: 0.92,
      normalStrength: 0.95, ior: 1.5,
      description: 'Dark rough bark with deep normal detail',
    });
  }

  static needle() {
    return new PhysicalMaterial({
      name: 'physicalNeedle', category: 'organic',
      baseColor: [0.20, 0.48, 0.12], metallic: 0, roughness: 0.55,
      subsurface: 0.4, subsurfaceColor: [0.25, 0.55, 0.15],
      transmission: 0.15, thickness: 0.5,
      normalStrength: 0.5, ior: 1.4, doubleSided: true,
      description: 'Green pine needle with subsurface, double-sided',
    });
  }

  static glass() {
    return new PhysicalMaterial({
      name: 'physicalGlass', category: 'glass',
      baseColor: [0.97, 0.98, 1.0], metallic: 0, roughness: 0.02,
      transmission: 0.95, thickness: 0.5, ior: 1.5,
      clearcoat: 0.8, clearcoatRoughness: 0.01,
      envMapIntensity: 1.2,
      description: 'Clear glass with high transmission',
    });
  }

  static metal() {
    return new PhysicalMaterial({
      name: 'physicalMetal', category: 'metal',
      baseColor: [0.85, 0.87, 0.91], metallic: 1, roughness: 0.08,
      sheen: 0.3, sheenColor: [0.9, 0.9, 0.95],
      normalStrength: 0.2, ior: 1.5,
      description: 'Polished metal with subtle sheen',
    });
  }

  static fabric() {
    return new PhysicalMaterial({
      name: 'physicalFabric', category: 'fabric',
      baseColor: [0.75, 0.65, 0.55], metallic: 0, roughness: 0.65,
      sheen: 0.6, sheenColor: [0.9, 0.85, 0.75],
      normalStrength: 0.4, ior: 1.3,
      description: 'Soft fabric with pronounced sheen',
    });
  }

  static stone() {
    return new PhysicalMaterial({
      name: 'physicalStone', category: 'stone',
      baseColor: [0.60, 0.56, 0.52], metallic: 0, roughness: 0.85,
      clearcoat: 0.15, clearcoatRoughness: 0.6,
      normalStrength: 0.7, ior: 1.55,
      description: 'Rough stone with subtle clearcoat',
    });
  }

  static grass() {
    return new PhysicalMaterial({
      name: 'physicalGrass', category: 'organic',
      baseColor: [0.35, 0.60, 0.20], metallic: 0, roughness: 0.80,
      sheen: 0.25, sheenColor: [0.6, 0.8, 0.3],
      subsurface: 0.2, subsurfaceColor: [0.4, 0.65, 0.2],
      normalStrength: 0.6, ior: 1.4, doubleSided: true,
      description: 'Fresh green grass with gold sheen, double-sided',
    });
  }
}

// ============================================================================
// Exports
// ============================================================================

export { MaterialLibrary, MaterialDef, PBRPresets, ProceduralTexture, PhysicalMaterial };
