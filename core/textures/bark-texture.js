export function generateBarkTexture(options = {}) {
  const {
    width = 512,
    height = 512,
    species = 'oak',
    baseColor = [80, 60, 40],
    crackColor = [40, 30, 20],
    ridgeColor = [100, 75, 50],
    scale = 1.0,
    ridgeDepth = 0.6,
    crackDensity = 0.3,
  } = options;

  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  const imageData = ctx.createImageData(width, height);
  const data = imageData.data;

  // Fill base with noise
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const n = noise2d(x * 0.05, y * 0.05) * 20;
      data[i] = clamp(baseColor[0] + n);
      data[i + 1] = clamp(baseColor[1] + n);
      data[i + 2] = clamp(baseColor[2] + n);
      data[i + 3] = 255;
    }
  }

  ctx.putImageData(imageData, 0, 0);

  if (species === 'oak') drawOak(ctx, width, height, scale, ridgeDepth, crackDensity, ridgeColor, crackColor);
  else if (species === 'pine') drawPine(ctx, width, height, scale, ridgeDepth, crackDensity, ridgeColor, crackColor);
  else if (species === 'birch' || species === 'birch_white') drawBirch(ctx, width, height, scale, ridgeDepth, crackDensity);
  else if (species === 'maple') drawMaple(ctx, width, height, scale, ridgeDepth, crackDensity, ridgeColor, crackColor);
  else if (species === 'willow') drawWillow(ctx, width, height, scale, ridgeDepth, crackDensity, ridgeColor, crackColor);

  addSurfaceNoise(ctx, width, height);

  return { diffuse: canvas };
}

export function generateBarkNormalMap(diffuseCanvas) {
  const w = diffuseCanvas.width;
  const h = diffuseCanvas.height;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  const srcCtx = diffuseCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const outData = ctx.createImageData(w, h);
  const out = outData.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const lum = (dx, dy) => {
        const cx = Math.min(Math.max(x + dx, 0), w - 1);
        const cy = Math.min(Math.max(y + dy, 0), h - 1);
        const i = (cy * w + cx) * 4;
        return (srcData[i] * 0.299 + srcData[i + 1] * 0.587 + srcData[i + 2] * 0.114) / 255;
      };

      const dLdx = lum(1, 0) - lum(-1, 0);
      const dLdy = lum(0, 1) - lum(0, -1);
      const strength = 2.0;
      let nx = -dLdx * strength;
      let ny = -dLdy * strength;
      let nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= len; ny /= len; nz /= len;

      const i = (y * w + x) * 4;
      out[i] = Math.round((nx * 0.5 + 0.5) * 255);
      out[i + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      out[i + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      out[i + 3] = 255;
    }
  }

  ctx.putImageData(outData, 0, 0);
  return canvas;
}

export function generateBarkRoughnessMap(diffuseCanvas) {
  const w = diffuseCanvas.width;
  const h = diffuseCanvas.height;
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');

  const srcCtx = diffuseCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;
  const outData = ctx.createImageData(w, h);
  const out = outData.data;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const r = srcData[i] / 255;
      const g = srcData[i + 1] / 255;
      const b = srcData[i + 2] / 255;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;

      // Darker areas (cracks) are rougher, lighter areas (ridges) are smoother
      let roughness = 0.65;
      if (lum < 0.25) roughness = 0.85;
      else if (lum < 0.4) roughness = 0.75;
      else if (lum > 0.6) roughness = 0.45;
      else if (lum > 0.5) roughness = 0.55;

      // Add noise
      roughness += (Math.random() - 0.5) * 0.08;
      roughness = Math.min(1, Math.max(0, roughness));

      const v = Math.round(roughness * 255);
      out[i] = v;
      out[i + 1] = v;
      out[i + 2] = v;
      out[i + 3] = 255;
    }
  }

  ctx.putImageData(outData, 0, 0);
  return canvas;
}

// --- Helpers ---

function createCanvas(w, h) {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
  const c = { width: w, height: h };
  // Fallback for environments without OffscreenCanvas — plain object with minimal API
  c.getContext = function () {
    return {
      createImageData: (w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      putImageData: () => {},
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }),
      fillRect: () => {},
      fillStyle: '',
      beginPath: () => {},
      moveTo: () => {},
      lineTo: () => {},
      quadraticCurveTo: () => {},
      stroke: () => {},
      closePath: () => {},
      arc: () => {},
      fill: () => {},
      strokeStyle: '',
      lineWidth: 1,
    };
  };
  return c;
}

function clamp(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

// Simple 2D noise (value noise with smoothstep)
function noise2d(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);

  function hash(px, py) {
    let h = px * 374761393 + py * 668265263;
    h = (h ^ (h >> 13)) * 1274126177;
    return (h & 0x7fffffff) / 0x7fffffff;
  }

  const a = hash(xi, yi);
  const b = hash(xi + 1, yi);
  const c = hash(xi, yi + 1);
  const d = hash(xi + 1, yi + 1);
  return a + u * (b - a) + v * (c - a) + u * v * (a - b - c + d);
}

function addSurfaceNoise(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const n = (Math.random() - 0.5) * 20;
    d[i] = clamp(d[i] + n);
    d[i + 1] = clamp(d[i + 1] + n);
    d[i + 2] = clamp(d[i + 2] + n);
  }
  ctx.putImageData(imgData, 0, 0);
}

function lerpColor(a, b, t) {
  return [clamp(a[0] + (b[0] - a[0]) * t), clamp(a[1] + (b[1] - a[1]) * t), clamp(a[2] + (b[2] - a[2]) * t)];
}

// --- Species renderers ---

function drawOak(ctx, w, h, scale, ridgeDepth, crackDensity, ridgeColor, crackColor) {
  const ridgeSpacing = Math.max(20, 40 / scale);

  // Vertical ridges
  for (let x = 0; x < w; x += ridgeSpacing) {
    const offsetX = Math.sin(x * 0.02) * 5 * scale;
    const rw = 5 + Math.random() * 10 * scale;
    const col = lerpColor(ridgeColor, crackColor, Math.random() * 0.3);
    ctx.strokeStyle = `rgb(${col[0]},${col[1]},${col[2]})`;
    ctx.lineWidth = rw;
    ctx.beginPath();
    ctx.moveTo(x + offsetX, 0);
    for (let y = 0; y < h; y += 30) {
      const cx = x + offsetX + Math.sin(y * 0.03 + x) * 8 * scale;
      ctx.quadraticCurveTo(cx + Math.random() * 6, y + 15, cx + Math.random() * 4, y + 30);
    }
    ctx.stroke();
  }

  // Cross-hatching
  const crossCount = Math.floor(w * crackDensity * 0.02);
  for (let i = 0; i < crossCount; i++) {
    const sx = Math.random() * w;
    const sy = Math.random() * h;
    const len = 20 + Math.random() * 60;
    const angle = (Math.random() - 0.5) * 1.2;
    ctx.strokeStyle = `rgba(${crackColor[0]},${crackColor[1]},${crackColor[2]},0.7)`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + Math.cos(angle) * len, sy + Math.sin(angle) * len);
    ctx.stroke();
  }
}

function drawPine(ctx, w, h, scale, ridgeDepth, crackDensity, ridgeColor, crackColor) {
  // Plate-like scales
  const plateW = 30 * scale;
  const plateH = 20 * scale;
  for (let y = 0; y < h; y += plateH) {
    for (let x = 0; x < w; x += plateW) {
      const ox = x + (Math.random() - 0.5) * 10 * scale;
      const oy = y + (Math.random() - 0.5) * 6 * scale;
      const pw = plateW * (0.6 + Math.random() * 0.5);
      const ph = plateH * (0.6 + Math.random() * 0.5);

      const bright = Math.random() > 0.5;
      const col = bright
        ? lerpColor(ridgeColor, [140, 100, 60], Math.random() * 0.3)
        : lerpColor(ridgeColor, [80, 55, 30], Math.random() * 0.3);
      ctx.fillStyle = `rgba(${col[0]},${col[1]},${col[2]},0.6)`;
      ctx.fillRect(ox, oy, pw, ph);
    }
  }

  // Dark plate edges
  for (let y = 0; y < h; y += plateH) {
    for (let x = 0; x < w; x += plateW) {
      const ox = x + (Math.random() - 0.5) * 10 * scale;
      const oy = y + (Math.random() - 0.5) * 6 * scale;
      const pw = plateW * (0.6 + Math.random() * 0.5);
      const ph = plateH * (0.6 + Math.random() * 0.5);
      ctx.strokeStyle = `rgba(${crackColor[0]},${crackColor[1]},${crackColor[2]},0.8)`;
      ctx.lineWidth = 1 + Math.random();
      ctx.strokeRect(ox, oy, pw, ph);
    }
  }

  // Horizontal cracks
  const hCracks = Math.floor(h * crackDensity * 0.01);
  for (let i = 0; i < hCracks; i++) {
    const cy = Math.random() * h;
    ctx.strokeStyle = `rgba(${crackColor[0]},${crackColor[1]},${crackColor[2]},0.6)`;
    ctx.lineWidth = 1 + Math.random();
    ctx.beginPath();
    ctx.moveTo(0, cy);
    for (let x = 0; x < w; x += 20) {
      ctx.lineTo(x, cy + (Math.random() - 0.5) * 4);
    }
    ctx.stroke();
  }
}

function drawBirch(ctx, w, h, scale, ridgeDepth, crackDensity) {
  // Light gray base is already from the base fill; add silver patches
  const patchCount = Math.floor(15 * scale);
  for (let i = 0; i < patchCount; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    const pw = 30 + Math.random() * 80;
    const ph = 20 + Math.random() * 50;
    ctx.fillStyle = `rgba(200,200,205,0.3)`;
    ctx.beginPath();
    ctx.ellipse(px, py, pw, ph, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lenticels (horizontal dark lines)
  const lenticelCount = Math.floor(h * 0.15 * crackDensity);
  for (let i = 0; i < lenticelCount; i++) {
    const ly = Math.random() * h;
    const lx = Math.random() * w * 0.5;
    const lw = 15 + Math.random() * 60;
    ctx.strokeStyle = `rgba(50,40,35,${0.4 + Math.random() * 0.4})`;
    ctx.lineWidth = 1 + Math.random() * 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + lw, ly + (Math.random() - 0.5) * 3);
    ctx.stroke();
  }

  // Peeling paper patches
  const peelCount = Math.floor(5 * scale);
  for (let i = 0; i < peelCount; i++) {
    const px = Math.random() * w;
    const py = Math.random() * h;
    ctx.fillStyle = `rgba(140,130,120,0.25)`;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + 30, py - 10, px + 50, py + 5);
    ctx.quadraticCurveTo(px + 25, py + 20, px, py);
    ctx.fill();
  }
}

function drawMaple(ctx, w, h, scale, ridgeDepth, crackDensity, ridgeColor, crackColor) {
  // Subtle vertical grooves
  const grooveSpacing = Math.max(15, 25 / scale);
  for (let x = 0; x < w; x += grooveSpacing) {
    const offset = Math.sin(x * 0.04) * 3;
    ctx.strokeStyle = `rgba(${crackColor[0] + 20},${crackColor[1] + 15},${crackColor[2] + 10},${0.3 + ridgeDepth * 0.3})`;
    ctx.lineWidth = 1 + Math.random() * 2;
    ctx.beginPath();
    ctx.moveTo(x + offset, 0);
    for (let y = 0; y < h; y += 40) {
      const cx = x + offset + Math.sin(y * 0.02 + x * 0.1) * 3;
      ctx.quadraticCurveTo(cx + Math.random() * 2, y + 20, cx + Math.random() * 2, y + 40);
    }
    ctx.stroke();
  }

  // Sparse horizontal marks
  const markCount = Math.floor(10 * crackDensity);
  for (let i = 0; i < markCount; i++) {
    const mx = Math.random() * w;
    const my = Math.random() * h;
    ctx.fillStyle = `rgba(60,50,40,0.2)`;
    ctx.fillRect(mx, my, 5 + Math.random() * 15, 1 + Math.random() * 2);
  }
}

function drawWillow(ctx, w, h, scale, ridgeDepth, crackDensity, ridgeColor, crackColor) {
  // Deep vertical fissures
  const fissureSpacing = Math.max(12, 20 / scale);
  for (let x = 0; x < w; x += fissureSpacing) {
    const offset = Math.sin(x * 0.05) * 4;
    const fw = 2 + Math.random() * 4;

    // Deep crack
    ctx.strokeStyle = `rgba(${crackColor[0]},${crackColor[1]},${crackColor[2]},${0.7 + ridgeDepth * 0.3})`;
    ctx.lineWidth = fw;
    ctx.beginPath();
    ctx.moveTo(x + offset, 0);
    for (let y = 0; y < h; y += 20) {
      const cx = x + offset + Math.sin(y * 0.04 + x) * 6 * scale;
      ctx.quadraticCurveTo(cx + Math.random() * 3, y + 10, cx + Math.random() * 3, y + 20);
    }
    ctx.stroke();

    // Flat ridge highlight between fissures
    const ridgeX = x + fissureSpacing * 0.5;
    if (ridgeX < w) {
      ctx.strokeStyle = `rgba(${ridgeColor[0] + 15},${ridgeColor[1] + 10},${ridgeColor[2] + 5},${0.25 + ridgeDepth * 0.15})`;
      ctx.lineWidth = fissureSpacing * 0.3;
      ctx.beginPath();
      ctx.moveTo(ridgeX, 0);
      for (let y = 0; y < h; y += 30) {
        const cx = ridgeX + Math.sin(y * 0.02 + ridgeX * 0.1) * 3;
        ctx.quadraticCurveTo(cx, y + 15, cx, y + 30);
      }
      ctx.stroke();
    }
  }
}
