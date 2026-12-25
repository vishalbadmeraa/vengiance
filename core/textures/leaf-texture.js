/**
 * Procedural Leaf Cluster Texture Generator
 * Generates alpha-masked leaf textures for billboard quads in 3D tree renderers.
 * Pure Canvas2D — no WebGL, no external image dependencies.
 */

const SPECIES_DEFAULTS = {
  oak:       { leafShape: 'lobed',      baseColor: [34, 120, 34],  tipColor: [60, 160, 40],  stemColor: [80, 60, 30]  },
  pine:      { leafShape: 'needle',     baseColor: [20, 90, 20],   tipColor: [50, 140, 40],  stemColor: [70, 50, 25]  },
  birch:     { leafShape: 'round',      baseColor: [50, 140, 50],  tipColor: [100, 180, 60], stemColor: [90, 70, 35]  },
  maple:     { leafShape: 'lobed',      baseColor: [30, 110, 30],  tipColor: [55, 155, 35],  stemColor: [75, 55, 28]  },
  willow:    { leafShape: 'elongated',  baseColor: [40, 130, 35],  tipColor: [80, 170, 55],  stemColor: [85, 65, 32]  },
};

const SHAPE_DEFAULTS = {
  lobed:     'oak',
  needle:    'pine',
  round:     'birch',
  pointed:   'maple',
  elongated: 'willow',
};

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function rand(min, max) { return min + Math.random() * (max - min); }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }

function rgbShift(color, amount) {
  return [
    clamp(color[0] + rand(-amount, amount), 0, 255) | 0,
    clamp(color[1] + rand(-amount, amount), 0, 255) | 0,
    clamp(color[2] + rand(-amount, amount), 0, 255) | 0,
  ];
}

function lerpColor(a, b, t) {
  return [
    (a[0] + (b[0] - a[0]) * t) | 0,
    (a[1] + (b[1] - a[1]) * t) | 0,
    (a[2] + (b[2] - a[2]) * t) | 0,
  ];
}

function rgba(c, a) { return `rgba(${c[0]},${c[1]},${c[2]},${a})`; }

// ---------------------------------------------------------------------------
// Leaf shape drawers — all assume ctx is translated/rotated to leaf center
// ---------------------------------------------------------------------------

function drawOakLeaf(ctx, size, randVal) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(-s * 0.3, -s * 0.8, -s * 0.7, -s * 0.5, -s * 0.5, -s * 0.3);
  ctx.bezierCurveTo(-s * 0.9, -s * 0.15, -s * 0.6, s * 0.1, -s * 0.7, s * 0.3);
  ctx.bezierCurveTo(-s * 0.4, s * 0.5, -s * 0.3, s * 0.7, -s * 0.15, s * 0.6);
  ctx.bezierCurveTo(-s * 0.1, s * 0.8, 0, s * 0.9, 0, s);
  ctx.bezierCurveTo(0, s * 0.9, s * 0.1, s * 0.8, s * 0.15, s * 0.6);
  ctx.bezierCurveTo(s * 0.3, s * 0.7, s * 0.4, s * 0.5, s * 0.7, s * 0.3);
  ctx.bezierCurveTo(s * 0.6, s * 0.1, s * 0.9, -s * 0.15, s * 0.5, -s * 0.3);
  ctx.bezierCurveTo(s * 0.7, -s * 0.5, s * 0.3, -s * 0.8, 0, -s);
  ctx.closePath();
}

function drawPineNeedleCluster(ctx, size, randVal) {
  const count = randInt(5, 8);
  const s = size * 1.5;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + rand(-0.2, 0.2);
    const len = s * rand(0.7, 1.0);
    const curve = rand(-0.3, 0.3);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(
      Math.cos(angle + curve) * len * 0.5,
      Math.sin(angle + curve) * len * 0.5,
      Math.cos(angle) * len,
      Math.sin(angle) * len,
    );
    ctx.lineWidth = rand(1, 2);
    ctx.stroke();
  }
}

function drawBirchLeaf(ctx, size, randVal) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(s * 0.1, -s * 0.6, s * 0.6, -s * 0.3);
  ctx.quadraticCurveTo(s * 0.8, 0, s * 0.6, s * 0.3);
  ctx.quadraticCurveTo(s * 0.3, s * 0.7, 0, s);
  ctx.quadraticCurveTo(-s * 0.3, s * 0.7, -s * 0.6, s * 0.3);
  ctx.quadraticCurveTo(-s * 0.8, 0, -s * 0.6, -s * 0.3);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.6, 0, -s);
  ctx.closePath();
  // Serrated edge detail
  for (let i = 0; i < 6; i++) {
    const t = (i + 1) / 7;
    const x = (i % 2 === 0 ? 1 : -1) * s * 0.15;
    const y = -s + t * s * 2;
    ctx.moveTo(x, y);
    ctx.lineTo(x * 0.5, y + s * 0.05);
  }
}

function drawMapleLeaf(ctx, size, randVal) {
  const s = size;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.bezierCurveTo(-s * 0.15, -s * 0.7, -s * 0.6, -s * 0.5, -s * 0.7, -s * 0.35);
  ctx.bezierCurveTo(-s * 0.5, -s * 0.3, -s * 0.3, -s * 0.15, -s * 0.5, 0);
  ctx.bezierCurveTo(-s * 0.4, s * 0.1, -s * 0.7, s * 0.3, -s * 0.55, s * 0.5);
  ctx.bezierCurveTo(-s * 0.3, s * 0.7, -s * 0.1, s * 0.85, 0, s);
  ctx.bezierCurveTo(s * 0.1, s * 0.85, s * 0.3, s * 0.7, s * 0.55, s * 0.5);
  ctx.bezierCurveTo(s * 0.7, s * 0.3, s * 0.4, s * 0.1, s * 0.5, 0);
  ctx.bezierCurveTo(s * 0.3, -s * 0.15, s * 0.5, -s * 0.3, s * 0.7, -s * 0.35);
  ctx.bezierCurveTo(s * 0.6, -s * 0.5, s * 0.15, -s * 0.7, 0, -s);
  ctx.closePath();
}

function drawWillowLeaf(ctx, size, randVal) {
  const s = size;
  const w = s * 0.22;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.quadraticCurveTo(w * 1.5, -s * 0.5, w, 0);
  ctx.quadraticCurveTo(w * 0.8, s * 0.5, 0, s);
  ctx.quadraticCurveTo(-w * 0.8, s * 0.5, -w, 0);
  ctx.quadraticCurveTo(-w * 1.5, -s * 0.5, 0, -s);
  ctx.closePath();
}

function drawLeafVeins(ctx, size, leafShape) {
  ctx.strokeStyle = 'rgba(0,0,0,0.15)';
  ctx.lineWidth = 0.8;
  const s = size * 0.8;
  ctx.beginPath();
  ctx.moveTo(0, -s);
  ctx.lineTo(0, s);
  ctx.stroke();
  if (leafShape !== 'needle' && leafShape !== 'elongated') {
    const branches = leafShape === 'lobed' ? 3 : 2;
    for (let i = 1; i <= branches; i++) {
      const yOff = (i / (branches + 1)) * s * 1.6 - s * 0.8;
      ctx.beginPath();
      ctx.moveTo(0, yOff);
      ctx.lineTo(-s * 0.4, yOff + s * 0.25);
      ctx.moveTo(0, yOff);
      ctx.lineTo(s * 0.4, yOff + s * 0.25);
      ctx.stroke();
    }
  }
}

// ---------------------------------------------------------------------------
// Main generation
// ---------------------------------------------------------------------------

export function generateLeafTexture(options = {}) {
  const {
    width = 512,
    height = 512,
    species: rawSpecies = 'oak',
    leafDensity = 200,
    leafSize = 12,
    leafShape: rawShape,
    baseColor: rawBase,
    tipColor: rawTip,
    stemColor: rawStem,
    clusterSize = 3,
    randomness = 0.3,
    alphaThreshold = 128,
  } = options;

  const species = SPECIES_DEFAULTS[rawSpecies] ? rawSpecies : 'oak';
  const defaults = SPECIES_DEFAULTS[species];
  const leafShape = rawShape || defaults.leafShape;
  const baseColor = rawBase || defaults.baseColor;
  const tipColor = rawTip || defaults.tipColor;
  const stemColor = rawStem || defaults.stemColor;

  let canvas;
  try {
    canvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(width, height)
      : typeof document !== 'undefined'
        ? (() => { const c = document.createElement('canvas'); c.width = width; c.height = height; return c; })()
        : (() => { const { createCanvas } = require('canvas'); return createCanvas(width, height); })();
  } catch {
    const { createCanvas } = require('canvas');
    canvas = createCanvas(width, height);
  }

  const ctx = canvas.getContext('2d');

  // Chroma key background
  ctx.fillStyle = 'rgb(255,0,255)';
  ctx.fillRect(0, 0, width, height);

  if (leafDensity <= 0) {
    return { canvas, width, height };
  }

  const drawLeaf =
    leafShape === 'needle'   ? drawPineNeedleCluster :
    leafShape === 'round'    ? drawBirchLeaf :
    leafShape === 'elongated'? drawWillowLeaf :
    leafShape === 'pointed'  ? drawMapleLeaf :
    leafShape === 'lobed'    ? (species === 'maple' ? drawMapleLeaf : drawOakLeaf) :
    drawOakLeaf;

  const useNeedles = leafShape === 'needle';

  const totalLeaves = Math.round(leafDensity * clusterSize);
  const clusters = Math.ceil(leafDensity);

  for (let ci = 0; ci < clusters; ci++) {
    const cx = rand(width * 0.1, width * 0.9);
    const cy = rand(height * 0.1, height * 0.9);
    const count = Math.min(clusterSize, totalLeaves - ci * clusterSize);

    for (let li = 0; li < count; li++) {
      const ox = rand(-leafSize * 1.5, leafSize * 1.5) * randomness;
      const oy = rand(-leafSize * 1.5, leafSize * 1.5) * randomness;
      const px = clamp(cx + ox, 0, width);
      const py = clamp(cy + oy, 0, height);
      const rot = rand(0, Math.PI * 2);
      const sc = rand(1 - randomness * 0.4, 1 + randomness * 0.4);
      const sz = leafSize * sc;
      const rv = rand(0, 1);

      const hueShift = (rv - 0.5) * 30 * randomness;
      const col = [
        clamp(baseColor[0] + hueShift + rand(-15, 15) * randomness, 0, 255) | 0,
        clamp(baseColor[1] + hueShift + rand(-15, 15) * randomness, 0, 255) | 0,
        clamp(baseColor[2] + hueShift + rand(-10, 10) * randomness, 0, 255) | 0,
      ];

      // Some leaves shift toward yellow/brown
      if (rv > 0.85) {
        col[0] = clamp(col[0] + 40, 0, 255) | 0;
        col[1] = clamp(col[1] + 10, 0, 255) | 0;
        col[2] = clamp(col[2] - 20, 0, 255) | 0;
      }

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(rot);

      // Draw stem first
      if (!useNeedles) {
        ctx.strokeStyle = rgba(stemColor, 0.9);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(0, sz);
        ctx.lineTo(0, sz * 1.4);
        ctx.stroke();
      }

      if (useNeedles) {
        // Needle clusters
        ctx.strokeStyle = rgba(col, 0.9);
        drawLeaf(ctx, sz, rv);
      } else {
        // Filled leaf with tip gradient
        drawLeaf(ctx, sz, rv);
        const grad = ctx.createLinearGradient(0, -sz, 0, sz);
        grad.addColorStop(0, rgba(tipColor, 1));
        grad.addColorStop(1, rgba(col, 1));
        ctx.fillStyle = grad;
        ctx.fill();

        // Veins
        drawLeafVeins(ctx, sz, leafShape);
      }

      ctx.restore();
    }
  }

  // ---------------------------------------------------------------------------
  // Alpha channel processing — chroma key removal
  // ---------------------------------------------------------------------------
  const imageData = ctx.getImageData(0, 0, width, height);
  const d = imageData.data;
  const magR = 255, magG = 0, magB = 255;
  const tolerance = 40;

  // First pass: mark magenta vs non-magenta
  const mask = new Uint8Array(width * height);
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const dist = Math.abs(r - magR) + Math.abs(g - magG) + Math.abs(b - magB);
    mask[i / 4] = dist <= tolerance ? 0 : 1;
  }

  // Second pass: compute edge alpha (distance to boundary)
  const alpha = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = y * width + x;
      if (mask[idx] === 1) {
        // Check if near edge (has a magenta neighbor within 2px)
        let minDist = 999;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
              if (mask[ny * width + nx] === 0) {
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < minDist) minDist = dist;
              }
            }
          }
        }
        if (minDist <= 2) {
          alpha[idx] = clamp(128 + (2 - minDist) / 2 * 127, 128, 255) | 0;
        } else {
          alpha[idx] = 255;
        }
      } else {
        alpha[idx] = 0;
      }
    }
  }

  // Third pass: 1px Gaussian-ish blur on alpha
  const blurred = new Uint8Array(width * height);
  const kernel = [0.25, 0.5, 0.25];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -1; k <= 1; k++) {
        const nx = clamp(x + k, 0, width - 1);
        sum += alpha[y * width + nx] * kernel[k + 1];
      }
      blurred[y * width + x] = sum | 0;
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -1; k <= 1; k++) {
        const ny = clamp(y + k, 0, height - 1);
        sum += blurred[ny * width + x] * kernel[k + 1];
      }
      blurred[y * width + x] = sum | 0;
    }
  }

  // Write final alpha
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = blurred[i / 4];
  }
  ctx.putImageData(imageData, 0, 0);

  return { canvas, width, height };
}

// ---------------------------------------------------------------------------
// Normal map generator from diffuse texture
// ---------------------------------------------------------------------------

export function generateLeafNormalMap(diffuseCanvas) {
  const w = diffuseCanvas.width;
  const h = diffuseCanvas.height;

  let normalCanvas;
  try {
    normalCanvas = typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(w, h)
      : typeof document !== 'undefined'
        ? (() => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; })()
        : (() => { const { createCanvas } = require('canvas'); return createCanvas(w, h); })();
  } catch {
    const { createCanvas } = require('canvas');
    normalCanvas = createCanvas(w, h);
  }

  const nCtx = normalCanvas.getContext('2d');
  const srcCtx = diffuseCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const out = nCtx.createImageData(w, h);
  const od = out.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = srcData[idx + 3];
      if (a < 10) {
        // Transparent — flat normal pointing out
        od[idx] = 128;
        od[idx + 1] = 128;
        od[idx + 2] = 255;
        od[idx + 3] = 0;
        continue;
      }

      // Sobel-style gradient from alpha to create bump from veins/edges
      const getA = (px, py) => {
        const cx = clamp(px, 0, w - 1);
        const cy = clamp(py, 0, h - 1);
        return srcData[(cy * w + cx) * 4 + 3] / 255;
      };

      const left  = getA(x - 1, y);
      const right = getA(x + 1, y);
      const up    = getA(x, y - 1);
      const down  = getA(x, y + 1);

      const dx = (left - right) * 0.5;
      const dy = (up - down) * 0.5;

      // Vein darkening creates slight indent
      const brightness = (srcData[idx] + srcData[idx + 1] + srcData[idx + 2]) / (3 * 255);
      const bump = (0.5 - brightness) * 0.3;

      const nx = clamp(dx + bump, -1, 1);
      const ny = clamp(dy, -1, 1);
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));

      od[idx]     = ((nx * 0.5 + 0.5) * 255) | 0;
      od[idx + 1] = ((ny * 0.5 + 0.5) * 255) | 0;
      od[idx + 2] = (nz * 255) | 0;
      od[idx + 3] = a;
    }
  }

  nCtx.putImageData(out, 0, 0);
  return normalCanvas;
}
