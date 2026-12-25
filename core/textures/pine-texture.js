const MAGENTA = [255, 0, 255];
const SPECIES_PROFILES = {
  pine: { needleLen: 1.0, spread: 360, density: 1.0, curveAmt: 0.15, forwardTilt: 0 },
  spruce: { needleLen: 0.7, spread: 340, density: 1.3, curveAmt: 0.1, forwardTilt: 0.2 },
  fir: { needleLen: 0.8, spread: 180, density: 1.2, curveAmt: 0.05, forwardTilt: 0.1 },
  cedar: { needleLen: 0.4, spread: 360, density: 1.8, curveAmt: 0.2, forwardTilt: 0 },
  redwood: { needleLen: 0.35, spread: 200, density: 1.5, curveAmt: 0.08, forwardTilt: 0.05 },
};

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpColor(c1, c2, t) {
  return [lerp(c1[0], c2[0], t), lerp(c1[1], c2[1], t), lerp(c1[2], c2[2], t)];
}
function rgbStr(c, a = 1) { return `rgba(${c[0]|0},${c[1]|0},${c[2]|0},${a})`; }
function rand(min, max) { return Math.random() * (max - min) + min; }
function randInt(min, max) { return Math.floor(rand(min, max + 1)); }

function drawNeedle(ctx, x, y, angle, len, width, baseColor, tipColor, hasMidrib) {
  const ex = x + Math.cos(angle) * len;
  const ey = y + Math.sin(angle) * len;
  const perp = angle + Math.PI / 2;
  const curveDist = len * 0.3;
  const cx = (x + ex) / 2 + Math.cos(perp) * curveDist * (Math.random() > 0.5 ? 1 : -1);
  const cy = (y + ey) / 2 + Math.sin(perp) * curveDist * (Math.random() > 0.5 ? 1 : -1);

  const grad = ctx.createLinearGradient(x, y, ex, ey);
  grad.addColorStop(0, rgbStr(baseColor));
  grad.addColorStop(1, rgbStr(tipColor));

  ctx.strokeStyle = grad;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(cx, cy, ex, ey);
  ctx.stroke();

  if (hasMidrib) {
    const midColor = [baseColor[0] * 0.7, baseColor[1] * 0.7, baseColor[2] * 0.7];
    ctx.strokeStyle = rgbStr(midColor, 0.4);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(cx * 0.98 + x * 0.02, cy * 0.98 + y * 0.02, ex, ey);
    ctx.stroke();
  }
}

function drawCluster(ctx, cx, cy, opts, profile) {
  const { needleLength, needlesPerCluster, baseColor, tipColor } = opts;
  const len = needleLength * profile.needleLen;
  const spreadRad = (profile.spread * Math.PI) / 180;
  const startAngle = rand(0, Math.PI * 2);

  for (let i = 0; i < needlesPerCluster; i++) {
    const t = i / needlesPerCluster;
    let angle;
    if (profile.spread >= 350) {
      angle = startAngle + t * Math.PI * 2 + rand(-0.15, 0.15);
    } else {
      const side = i % 2 === 0 ? -1 : 1;
      angle = side * (spreadRad / 2) + startAngle + rand(-0.2, 0.2);
      angle += profile.forwardTilt * side;
    }
    const nLen = len * rand(0.7, 1.15);
    const nWidth = rand(1.5, 3);
    const hasMidrib = Math.random() > 0.6;
    const colorT = rand(0, 0.3);
    const bc = lerpColor(baseColor, tipColor, colorT);
    const tc = lerpColor(baseColor, tipColor, rand(0.6, 1.0));
    const offsetDist = rand(0, 3);
    const ox = cx + Math.cos(angle) * offsetDist;
    const oy = cy + Math.sin(angle) * offsetDist;
    drawNeedle(ctx, ox, oy, angle, nLen, nWidth, bc, tc, hasMidrib);
  }
}

function drawCedarSpray(ctx, cx, cy, opts, profile) {
  const { needleLength, needlesPerCluster, baseColor, tipColor } = opts;
  const len = needleLength * profile.needleLen;
  const layers = 3;
  for (let l = 0; l < layers; l++) {
    const layerAngle = rand(0, Math.PI * 2);
    const count = Math.ceil(needlesPerCluster / layers);
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const angle = layerAngle + (t - 0.5) * 0.8 + rand(-0.1, 0.1);
      const nLen = len * rand(0.5, 0.9) * (1 - l * 0.15);
      const offset = l * 2;
      const ox = cx + Math.cos(layerAngle) * offset;
      const oy = cy + Math.sin(layerAngle) * offset;
      drawNeedle(ctx, ox, oy, angle, nLen, rand(1.5, 2.5), baseColor, tipColor, false);
    }
  }
}

function drawBranch(ctx, x1, y1, x2, y2, color, thickness) {
  ctx.strokeStyle = rgbStr(color);
  ctx.lineWidth = thickness;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();

  ctx.strokeStyle = rgbStr([color[0] * 0.6, color[1] * 0.6, color[2] * 0.6], 0.3);
  ctx.lineWidth = thickness * 0.4;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

function drawSnowTips(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] > 0 && Math.random() > 0.92) {
      const brightness = (d[i] + d[i + 1] + d[i + 2]) / 3;
      if (brightness > 80) {
        d[i] = Math.min(255, d[i] + 120);
        d[i + 1] = Math.min(255, d[i + 1] + 130);
        d[i + 2] = Math.min(255, d[i + 2] + 140);
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

function alphaFromMagenta(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    if (r > 240 && g < 15 && b > 240) {
      d[i + 3] = 0;
    } else if (d[i + 3] > 0) {
      const dist = Math.sqrt(
        (r - MAGENTA[0]) ** 2 + (g - MAGENTA[1]) ** 2 + (b - MAGENTA[2]) ** 2
      );
      if (dist < 30) {
        d[i + 3] = Math.max(0, Math.min(255, (dist / 30) * 255));
      }
    }
  }
  ctx.putImageData(imgData, 0, 0);
}

export function generatePineNeedleTexture(options = {}) {
  const opts = {
    width: 256,
    height: 256,
    species: 'pine',
    needleLength: 40,
    needlesPerCluster: 8,
    clusterCount: 15,
    baseColor: [25, 85, 25],
    tipColor: [50, 130, 35],
    branchColor: [90, 60, 30],
    barkTexture: true,
    snowTip: false,
    ...options,
  };

  const profile = SPECIES_PROFILES[opts.species] || SPECIES_PROFILES.pine;
  const canvas = document.createElement('canvas');
  canvas.width = opts.width;
  canvas.height = opts.height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = rgbStr(MAGENTA);
  ctx.fillRect(0, 0, opts.width, opts.height);

  const padding = opts.needleLength * 0.6;
  const clusters = [];

  for (let i = 0; i < opts.clusterCount; i++) {
    clusters.push({
      x: rand(padding, opts.width - padding),
      y: rand(padding, opts.height - padding),
    });
  }

  if (opts.barkTexture && clusters.length > 1) {
    const sorted = [...clusters].sort((a, b) => a.y - b.y);
    ctx.globalCompositeOperation = 'source-over';
    for (let i = 0; i < sorted.length - 1; i++) {
      const a = sorted[i], b = sorted[i + 1];
      drawBranch(ctx, a.x, a.y, b.x, b.y, opts.branchColor, rand(2, 3.5));
      if (Math.random() > 0.5 && i < sorted.length - 2) {
        const c = sorted[i + 2];
        const mx = (b.x + c.x) / 2 + rand(-10, 10);
        const my = (b.y + c.y) / 2 + rand(-5, 5);
        drawBranch(ctx, b.x, b.y, mx, my, opts.branchColor, rand(1, 2));
      }
    }
  }

  ctx.globalCompositeOperation = 'source-over';
  for (const cl of clusters) {
    if (opts.species === 'cedar') {
      drawCedarSpray(ctx, cl.x, cl.y, opts, profile);
    } else {
      drawCluster(ctx, cl.x, cl.y, opts, profile);
    }
  }

  if (opts.snowTip) {
    drawSnowTips(ctx, opts.width, opts.height);
  }

  alphaFromMagenta(ctx, opts.width, opts.height);

  return { canvas, width: opts.width, height: opts.height };
}

export function generatePineNormalMap(diffuseCanvas) {
  const w = diffuseCanvas.width;
  const h = diffuseCanvas.height;
  const srcCtx = diffuseCanvas.getContext('2d');
  const srcData = srcCtx.getImageData(0, 0, w, h).data;

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  const out = ctx.createImageData(w, h);
  const d = out.data;

  const strength = 2.0;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const a = srcData[idx + 3];
      if (a < 10) {
        d[idx] = 128; d[idx + 1] = 128; d[idx + 2] = 255; d[idx + 3] = 0;
        continue;
      }

      const getAlpha = (px, py) => {
        if (px < 0 || px >= w || py < 0 || py >= h) return 0;
        return srcData[(py * w + px) * 4 + 3] / 255;
      };

      const l = getAlpha(x - 1, y);
      const r = getAlpha(x + 1, y);
      const u = getAlpha(x, y - 1);
      const d2 = getAlpha(x, y + 1);

      let nx = (l - r) * strength;
      let ny = (u - d2) * strength;
      const nz = 1.0;
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      nx /= len; ny /= len;
      const nzNorm = nz / len;

      d[idx] = ((nx * 0.5 + 0.5) * 255) | 0;
      d[idx + 1] = ((ny * 0.5 + 0.5) * 255) | 0;
      d[idx + 2] = ((nzNorm * 0.5 + 0.5) * 255) | 0;
      d[idx + 3] = a;
    }
  }

  ctx.putImageData(out, 0, 0);
  return { canvas, width: w, height: h };
}
