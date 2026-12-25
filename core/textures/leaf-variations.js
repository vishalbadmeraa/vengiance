export const LEAF_SHAPES = {
  oak: {
    variants: [
      { lobeDepth: 0.45, width: 0.95 },
      { lobeDepth: 0.55, width: 1.05 },
      { lobeDepth: 0.50, width: 1.10 },
    ],
    draw(ctx, v) {
      const d = v.lobeDepth;
      const w = v.width;
      ctx.moveTo(0, -0.5);
      ctx.bezierCurveTo(-0.1 * w, -0.55, -0.25 * w, -0.35, -0.3 * w, -0.2);
      ctx.bezierCurveTo(-0.2 * w, -0.15, -0.4 * w, 0.0, -0.45 * w, 0.15);
      ctx.bezierCurveTo(-0.35 * w, 0.1, -0.15 * w, 0.05, -0.1 * w, 0.1);
      ctx.bezierCurveTo(-0.2 * w, 0.3, -0.5 * w, 0.4, -0.55 * w, 0.5);
      ctx.bezierCurveTo(-0.4 * w, 0.45, -0.2 * w, 0.35, 0, 0.3);
      ctx.bezierCurveTo(0.2 * w, 0.35, 0.4 * w, 0.45, 0.55 * w, 0.5);
      ctx.bezierCurveTo(0.5 * w, 0.4, 0.2 * w, 0.3, 0.1 * w, 0.1);
      ctx.bezierCurveTo(0.15 * w, 0.05, 0.35 * w, 0.1, 0.45 * w, 0.15);
      ctx.bezierCurveTo(0.4 * w, 0.0, 0.2 * w, -0.15, 0.3 * w, -0.2);
      ctx.bezierCurveTo(0.25 * w, -0.35, 0.1 * w, -0.55, 0, -0.5);
    },
  },
  pine: {
    variants: [
      { needleLen: 0.8, count: 6 },
      { needleLen: 1.0, count: 8 },
    ],
    draw(ctx, v) {
      const n = v.count;
      const len = v.needleLen;
      for (let i = 0; i < n; i++) {
        const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
        const ex = Math.cos(angle) * 0.5 * len;
        const ey = Math.sin(angle) * 0.5 * len;
        const mx = Math.cos(angle) * 0.2 * len + (Math.random() - 0.5) * 0.02;
        const my = Math.sin(angle) * 0.2 * len;
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(mx, my, ex, ey);
      }
    },
  },
  birch: {
    variants: [
      { serration: 0.3, width: 0.9 },
      { serration: 0.5, width: 1.0 },
      { serration: 0.7, width: 1.1 },
    ],
    draw(ctx, v) {
      const s = v.serration;
      const w = v.width;
      const steps = 20;
      ctx.moveTo(0, -0.5);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const angle = t * Math.PI;
        const baseW = Math.sin(angle) * 0.35 * w;
        const serr = (i % 2 === 0 ? s * 0.04 : -s * 0.04) * (1 - Math.abs(t - 0.5) * 2);
        ctx.lineTo(baseW + serr, -0.5 + t);
      }
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const angle = t * Math.PI;
        const baseW = Math.sin(angle) * 0.35 * w;
        const serr = (i % 2 === 0 ? -s * 0.04 : s * 0.04) * (1 - Math.abs(t - 0.5) * 2);
        ctx.lineTo(-baseW + serr, -0.5 + t);
      }
    },
  },
  maple: {
    variants: [
      { lobes: 3, width: 1.0 },
      { lobes: 4, width: 1.05 },
      { lobes: 5, width: 1.1 },
    ],
    draw(ctx, v) {
      const n = v.lobes;
      const w = v.width;
      const angleStep = Math.PI / (n + 1);
      ctx.moveTo(0, -0.5);
      for (let i = 0; i < n; i++) {
        const a = -Math.PI / 2 + (i - (n - 1) / 2) * angleStep;
        const tipX = Math.cos(a) * 0.5 * w;
        const tipY = Math.sin(a) * 0.5;
        const midA = -Math.PI / 2 + (i - (n - 1) / 2 - 0.5) * angleStep;
        const sinX = Math.cos(midA) * 0.15 * w;
        const sinY = Math.sin(midA) * 0.15;
        ctx.quadraticCurveTo(sinX, sinY, tipX, tipY);
        const nextA = -Math.PI / 2 + (i - (n - 1) / 2 + 0.5) * angleStep;
        const sin2X = Math.cos(nextA) * 0.15 * w;
        const sin2Y = Math.sin(nextA) * 0.15;
        ctx.quadraticCurveTo(sin2X, sin2Y, 0, 0.3);
      }
      ctx.quadraticCurveTo(0, 0.35, 0, 0.3);
    },
  },
  willow: {
    variants: [
      { width: 0.12 },
      { width: 0.18 },
    ],
    draw(ctx, v) {
      const hw = v.width;
      ctx.moveTo(0, -0.5);
      ctx.bezierCurveTo(-hw, -0.3, -hw * 0.8, 0.1, -hw * 0.5, 0.35);
      ctx.bezierCurveTo(-hw * 0.3, 0.45, -hw * 0.1, 0.48, 0, 0.5);
      ctx.bezierCurveTo(hw * 0.1, 0.48, hw * 0.3, 0.45, hw * 0.5, 0.35);
      ctx.bezierCurveTo(hw * 0.8, 0.1, hw, -0.3, 0, -0.5);
    },
  },
  spruce: {
    variants: [
      { density: 5 },
      { density: 7 },
    ],
    draw(ctx, v) {
      const rows = v.density;
      const needleW = 0.04;
      for (let r = 0; r < rows; r++) {
        const y = -0.4 + (r / (rows - 1)) * 0.8;
        const spread = 0.1 + Math.abs(y) * 0.3;
        const count = 4 + Math.floor(r * 0.5);
        for (let i = 0; i < count; i++) {
          const t = i / (count - 1);
          const nx = (t - 0.5) * spread * 2;
          ctx.moveTo(nx, y);
          ctx.lineTo(nx - needleW, y - 0.06);
          ctx.moveTo(nx, y);
          ctx.lineTo(nx + needleW, y - 0.06);
        }
      }
    },
  },
  cedar: {
    variants: [
      { spraySize: 0.8 },
      { spraySize: 1.0 },
    ],
    draw(ctx, v) {
      const sz = v.spraySize;
      const fans = 3;
      for (let f = 0; f < fans; f++) {
        const baseAngle = (f - 1) * 0.5;
        const baseX = (f - 1) * 0.15;
        ctx.moveTo(baseX, 0.3);
        for (let i = 0; i < 6; i++) {
          const a = baseAngle - 0.8 + i * 0.3;
          const tipX = baseX + Math.cos(a) * 0.3 * sz;
          const tipY = 0.3 - Math.sin(Math.abs(a) + 0.3) * 0.4 * sz;
          ctx.lineTo(tipX, tipY);
        }
        ctx.lineTo(baseX, 0.3);
      }
    },
  },
  redwood: {
    variants: [
      { needleSize: 0.6 },
      { needleSize: 0.8 },
    ],
    draw(ctx, v) {
      const ns = v.needleSize;
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const y = -0.3 + (r / (rows - 1)) * 0.6;
        const count = 3 + r;
        for (let i = 0; i < count; i++) {
          const t = (i / (count - 1) - 0.5) * 0.6;
          ctx.moveTo(t, y);
          ctx.lineTo(t - 0.015 * ns, y - 0.04 * ns);
          ctx.moveTo(t, y);
          ctx.lineTo(t + 0.015 * ns, y - 0.04 * ns);
        }
      }
    },
  },
  aspen: {
    variants: [
      { roundness: 0.85 },
      { roundness: 0.95 },
      { roundness: 1.0 },
    ],
    draw(ctx, v) {
      const r = v.roundness;
      ctx.moveTo(0, -0.45);
      ctx.bezierCurveTo(-0.35 * r, -0.45, -0.4 * r, -0.1, -0.35 * r, 0.1);
      ctx.bezierCurveTo(-0.3 * r, 0.3, -0.15 * r, 0.4, 0, 0.4);
      ctx.bezierCurveTo(0.15 * r, 0.4, 0.3 * r, 0.3, 0.35 * r, 0.1);
      ctx.bezierCurveTo(0.4 * r, -0.1, 0.35 * r, -0.45, 0, -0.45);
    },
  },
  cherry: {
    variants: [
      { width: 0.85 },
      { width: 1.0 },
    ],
    draw(ctx, v) {
      const w = v.width;
      const steps = 24;
      ctx.moveTo(0, -0.5);
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const y = -0.5 + t;
        const baseW = Math.sin(t * Math.PI) * 0.3 * w;
        const serr = (i % 3 === 0 ? 0.008 : -0.005) * (1 - t * 0.5);
        ctx.lineTo(baseW + serr, y);
      }
      for (let i = steps; i >= 0; i--) {
        const t = i / steps;
        const y = -0.5 + t;
        const baseW = Math.sin(t * Math.PI) * 0.3 * w;
        const serr = (i % 3 === 0 ? -0.008 : 0.005) * (1 - t * 0.5);
        ctx.lineTo(-baseW + serr, y);
      }
    },
  },
  palm: {
    variants: [
      { pinnae: 20 },
    ],
    draw(ctx, v) {
      const count = v.pinnae;
      ctx.moveTo(0, -0.5);
      ctx.lineTo(0, 0.5);
      for (let i = 0; i < count; i++) {
        const t = i / (count - 1);
        const y = -0.45 + t * 0.9;
        const side = i % 2 === 0 ? 1 : -1;
        const pinnaLen = 0.2 * (1 - Math.abs(t - 0.5) * 1.5);
        ctx.moveTo(0, y);
        ctx.lineTo(side * pinnaLen, y - 0.03);
      }
    },
  },
  bamboo: {
    variants: [
      { width: 0.15 },
      { width: 0.2 },
    ],
    draw(ctx, v) {
      const hw = v.width;
      ctx.moveTo(0, -0.5);
      ctx.bezierCurveTo(-hw, -0.35, -hw * 0.9, 0, -hw * 0.6, 0.3);
      ctx.bezierCurveTo(-hw * 0.3, 0.45, -hw * 0.1, 0.49, 0, 0.5);
      ctx.bezierCurveTo(hw * 0.1, 0.49, hw * 0.3, 0.45, hw * 0.6, 0.3);
      ctx.bezierCurveTo(hw * 0.9, 0, hw, -0.35, 0, -0.5);
    },
  },
};

export const LEAF_COLORS = {
  oak:   { base: [34, 120, 34], tip: [60, 160, 40], vein: [25, 90, 25], stem: [80, 60, 30], autumn: [180, 100, 20] },
  pine:  { base: [25, 85, 25], tip: [50, 130, 35], vein: [20, 70, 20], stem: [90, 60, 30] },
  birch: { base: [45, 140, 45], tip: [80, 170, 50], vein: [30, 100, 30], stem: [85, 55, 25], autumn: [200, 180, 30] },
  maple: { base: [40, 130, 40], tip: [70, 165, 45], vein: [28, 95, 28], stem: [75, 55, 28], autumn: [200, 60, 20] },
  willow:{ base: [50, 135, 50], tip: [85, 160, 55], vein: [35, 100, 35], stem: [80, 60, 30] },
  spruce:{ base: [20, 75, 20], tip: [40, 110, 30], vein: [15, 60, 15], stem: [85, 55, 25] },
  cedar: { base: [30, 95, 30], tip: [55, 125, 40], vein: [22, 75, 22], stem: [80, 55, 28] },
  redwood:{ base: [28, 80, 28], tip: [48, 115, 35], vein: [18, 65, 18], stem: [75, 50, 25] },
  aspen: { base: [55, 150, 50], tip: [90, 175, 55], vein: [38, 110, 38], stem: [70, 50, 22], autumn: [210, 190, 40] },
  cherry:{ base: [45, 130, 45], tip: [75, 160, 50], vein: [30, 95, 30], stem: [80, 55, 28], autumn: [220, 80, 60] },
  palm:  { base: [35, 110, 35], tip: [60, 140, 45], vein: [25, 85, 25], stem: [90, 65, 30] },
  bamboo:{ base: [50, 140, 50], tip: [80, 165, 55], vein: [35, 105, 35], stem: [75, 55, 25] },
};

export function drawLeafShape(ctx, species, x, y, size, rotation, variant = 0) {
  const shape = LEAF_SHAPES[species];
  if (!shape) return;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.scale(size, size);
  ctx.beginPath();
  shape.draw(ctx, shape.variants[variant % shape.variants.length]);
  ctx.fill();
  ctx.restore();
}

export function getLeafOutlinePoints(species, size, resolution = 24) {
  const shape = LEAF_SHAPES[species];
  if (!shape) return [];
  const v = shape.variants[0];
  const pts = [];
  const canvas = { _currentX: 0, _currentY: 0 };
  const mockCtx = {
    moveTo(x, y) { canvas._currentX = x; canvas._currentY = y; },
    lineTo(x, y) { pts.push([x * size, y * size]); canvas._currentX = x; canvas._currentY = y; },
    bezierCurveTo() { pts.push([canvas._currentX * size, canvas._currentY * size]); },
    quadraticCurveTo() { pts.push([canvas._currentX * size, canvas._currentY * size]); },
    beginPath() {},
  };
  shape.draw(mockCtx, v);
  return pts;
}
