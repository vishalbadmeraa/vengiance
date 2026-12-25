const MAX_LAYERS = 32;
const MAX_FRAMES = 100000;

export const BlendModes = {
  normal: 'normal',
  multiply: 'multiply',
  screen: 'screen',
  overlay: 'overlay',
  add: 'add',
  subtract: 'subtract',
  difference: 'difference',
};

export const TransitionTypes = {
  cut: 'cut',
  fade: 'fade',
  wipe: 'wipe',
  dissolve: 'dissolve',
};

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + t * (b - a); }
function lerpColor(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), lerp(a[3], b[3], t)]; }

function blendPixel(mode, base, overlay) {
  const br = base[0], bg = base[1], bb = base[2], ba = base[3];
  const or2 = overlay[0], og = overlay[1], ob = overlay[2], oa = overlay[3];
  let r, g, b;
  switch (mode) {
    case 'multiply':
      r = br * or2; g = bg * og; b = bb * ob; break;
    case 'screen':
      r = 1 - (1 - br) * (1 - or2); g = 1 - (1 - bg) * (1 - og); b = 1 - (1 - bb) * (1 - ob); break;
    case 'overlay':
      r = br < 0.5 ? 2 * br * or2 : 1 - 2 * (1 - br) * (1 - or2);
      g = bg < 0.5 ? 2 * bg * og : 1 - 2 * (1 - bg) * (1 - og);
      b = bb < 0.5 ? 2 * bb * ob : 1 - 2 * (1 - bb) * (1 - ob);
      break;
    case 'add':
      r = br + or2; g = bg + og; b = bb + ob; break;
    case 'subtract':
      r = br - or2; g = bg - og; b = bb - ob; break;
    case 'difference':
      r = Math.abs(br - or2); g = Math.abs(bg - og); b = Math.abs(bb - ob); break;
    default:
      r = or2; g = og; b = ob;
  }
  return [clamp01(r), clamp01(g), clamp01(b), clamp01(oa)];
}

function computeMask(mask, x, y, w, h) {
  if (!mask || mask.type === 'none') return 1;
  switch (mask.type) {
    case 'rectangle': {
      const rx = mask.x ?? 0, ry = mask.y ?? 0;
      const rw = mask.width ?? w, rh = mask.height ?? h;
      const soft = mask.softness ?? 0;
      let t = 1;
      if (x < rx - soft || x > rx + rw + soft || y < ry - soft || y > ry + rh + soft) return 0;
      if (x < rx) t = Math.min(t, (x - (rx - soft)) / (soft || 1));
      else if (x > rx + rw) t = Math.min(t, ((rx + rw + soft) - x) / (soft || 1));
      if (y < ry) t = Math.min(t, (y - (ry - soft)) / (soft || 1));
      else if (y > ry + rh) t = Math.min(t, ((ry + rh + soft) - y) / (soft || 1));
      return clamp01(t);
    }
    case 'circle': {
      const mcx = mask.x ?? w * 0.5, mcy = mask.y ?? h * 0.5;
      const radius = mask.radius ?? Math.min(w, h) * 0.5;
      const soft = mask.softness ?? 0;
      const dx = x - mcx, dy = y - mcy;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist > radius + soft) return 0;
      if (dist <= radius) return 1;
      return clamp01((radius + soft - dist) / (soft || 1));
    }
    case 'gradient': {
      const mx1 = mask.x1 ?? 0, my1 = mask.y1 ?? 0;
      const mx2 = mask.x2 ?? w, my2 = mask.y2 ?? h;
      const ddx = mx2 - mx1, ddy = my2 - my1;
      const len = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
      const t = ((x - mx1) * ddx + (y - my1) * ddy) / (len * len);
      return clamp01(mask.invert ? 1 - t : t);
    }
    case 'luma': {
      const src = mask.source;
      if (!src) return 1;
      const sx = clamp(Math.round((x / w) * (mask.width - 1)), 0, mask.width - 1);
      const sy = clamp(Math.round((y / h) * (mask.height - 1)), 0, mask.height - 1);
      const si = (sy * mask.width + sx) * 4;
      return clamp01(0.2126 * src[si] + 0.7152 * src[si + 1] + 0.0722 * src[si + 2]);
    }
    case 'alpha': {
      const src = mask.source;
      if (!src) return 1;
      const sx = clamp(Math.round((x / w) * (mask.width - 1)), 0, mask.width - 1);
      const sy = clamp(Math.round((y / h) * (mask.height - 1)), 0, mask.height - 1);
      const si = (sy * mask.width + sx) * 4;
      return src[si + 3];
    }
    default: return 1;
  }
}

const GLYPH_PATTERNS = {
  ' ': [0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0],
  'A': [0,1,1,1,0, 1,0,0,0,1, 1,1,1,1,1, 1,0,0,0,1],
  'B': [1,1,1,1,0, 1,0,0,0,1, 1,1,1,1,0, 1,0,0,0,1],
  'C': [0,1,1,1,0, 1,0,0,0,0, 1,0,0,0,0, 0,1,1,1,0],
  'D': [1,1,1,0,0, 1,0,0,1,0, 1,0,0,1,0, 1,1,1,0,0],
  'E': [1,1,1,1,1, 1,0,0,0,0, 1,1,1,0,0, 1,0,0,0,0],
  'F': [1,1,1,1,1, 1,0,0,0,0, 1,1,1,0,0, 1,0,0,0,0],
  'G': [0,1,1,1,0, 1,0,0,0,0, 1,0,0,1,1, 0,1,1,1,0],
  'H': [1,0,0,0,1, 1,0,0,0,1, 1,1,1,1,1, 1,0,0,0,1],
  'I': [1,1,1,1,1, 0,0,1,0,0, 0,0,1,0,0, 1,1,1,1,1],
  'J': [0,0,0,0,1, 0,0,0,0,1, 1,0,0,0,1, 0,1,1,1,0],
  'K': [1,0,0,1,0, 1,0,1,0,0, 1,1,0,0,0, 1,0,0,1,0],
  'L': [1,0,0,0,0, 1,0,0,0,0, 1,0,0,0,0, 1,1,1,1,1],
  'M': [1,0,0,0,1, 1,1,0,1,1, 1,0,1,0,1, 1,0,0,0,1],
  'N': [1,0,0,0,1, 1,1,0,0,1, 1,0,1,0,1, 1,0,0,0,1],
  'O': [0,1,1,1,0, 1,0,0,0,1, 1,0,0,0,1, 0,1,1,1,0],
  'P': [1,1,1,1,0, 1,0,0,0,1, 1,1,1,1,0, 1,0,0,0,0],
  'Q': [0,1,1,1,0, 1,0,0,0,1, 1,0,1,0,1, 0,1,1,1,0],
  'R': [1,1,1,1,0, 1,0,0,0,1, 1,1,1,1,0, 1,0,0,0,1],
  'S': [0,1,1,1,0, 1,0,0,0,0, 0,1,1,1,0, 0,0,0,0,1],
  'T': [1,1,1,1,1, 0,0,1,0,0, 0,0,1,0,0, 0,0,1,0,0],
  'U': [1,0,0,0,1, 1,0,0,0,1, 1,0,0,0,1, 0,1,1,1,0],
  'V': [1,0,0,0,1, 1,0,0,0,1, 0,1,0,1,0, 0,0,1,0,0],
  'W': [1,0,0,0,1, 1,0,1,0,1, 1,1,0,1,1, 1,0,0,0,1],
  'X': [1,0,0,0,1, 0,1,0,1,0, 0,0,1,0,0, 0,1,0,1,0],
  'Y': [1,0,0,0,1, 0,1,0,1,0, 0,0,1,0,0, 0,0,1,0,0],
  'Z': [1,1,1,1,1, 0,0,0,1,0, 0,0,1,0,0, 1,1,1,1,1],
  '0': [0,1,1,1,0, 1,0,0,1,1, 1,0,1,0,1, 0,1,1,1,0],
  '1': [0,0,1,0,0, 0,1,1,0,0, 0,0,1,0,0, 0,1,1,1,0],
  '2': [0,1,1,1,0, 1,0,0,0,1, 0,0,1,1,0, 1,1,1,1,1],
  '3': [1,1,1,1,0, 0,0,0,0,1, 0,1,1,1,0, 0,0,0,0,1],
  '4': [1,0,0,1,0, 1,0,0,1,0, 1,1,1,1,1, 0,0,0,1,0],
  '5': [1,1,1,1,1, 1,0,0,0,0, 1,1,1,1,0, 0,0,0,0,1],
  '6': [0,1,1,1,0, 1,0,0,0,0, 1,1,1,1,0, 0,1,1,1,0],
  '7': [1,1,1,1,1, 0,0,0,0,1, 0,0,0,1,0, 0,0,1,0,0],
  '8': [0,1,1,1,0, 1,0,0,0,1, 0,1,1,1,0, 1,0,0,0,1],
  '9': [0,1,1,1,0, 1,0,0,0,1, 0,1,1,1,1, 0,0,0,0,1],
  '.': [0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0, 0,0,1,0,0],
  ',': [0,0,0,0,0, 0,0,0,0,0, 0,0,1,0,0, 0,1,0,0,0],
  '!': [0,0,1,0,0, 0,0,1,0,0, 0,0,1,0,0, 0,0,1,0,0],
  '?': [0,1,1,1,0, 0,0,0,0,1, 0,0,1,0,0, 0,0,0,0,0],
  ':': [0,0,0,0,0, 0,0,1,0,0, 0,0,0,0,0, 0,0,1,0,0],
  '-': [0,0,0,0,0, 0,0,0,0,0, 1,1,1,1,1, 0,0,0,0,0],
  '_': [0,0,0,0,0, 0,0,0,0,0, 0,0,0,0,0, 1,1,1,1,1],
  '+': [0,0,1,0,0, 0,1,1,1,0, 0,0,1,0,0, 0,0,0,0,0],
  '=': [0,0,0,0,0, 1,1,1,1,1, 0,0,0,0,0, 1,1,1,1,1],
  '/': [0,0,0,0,1, 0,0,0,1,0, 0,0,1,0,0, 0,1,0,0,0],
  '(': [0,0,0,1,0, 0,0,1,0,0, 0,0,1,0,0, 0,0,0,1,0],
  ')': [0,0,1,0,0, 0,0,0,1,0, 0,0,0,1,0, 0,0,1,0,0],
  '[': [0,1,1,0,0, 0,1,0,0,0, 0,1,0,0,0, 0,1,1,0,0],
  ']': [0,0,1,1,0, 0,0,0,1,0, 0,0,0,1,0, 0,0,1,1,0],
  '@': [0,1,1,1,0, 1,0,0,1,1, 1,0,1,0,1, 0,1,1,0,0],
  '#': [0,1,0,1,0, 1,1,1,1,1, 0,1,0,1,0, 1,1,1,1,1],
  '$': [0,0,1,1,1, 0,1,1,0,0, 0,0,1,1,0, 1,1,1,0,0],
  '%': [1,0,0,0,1, 0,0,0,1,0, 0,0,1,0,0, 1,0,0,0,1],
  '&': [0,1,1,0,0, 1,0,0,1,0, 0,1,1,0,1, 1,0,0,1,0],
  '*': [0,0,0,0,0, 1,0,1,0,1, 0,1,1,1,0, 0,0,0,0,0],
  '\'': [0,0,1,0,0, 0,0,1,0,0, 0,0,0,0,0, 0,0,0,0,0],
  '"': [0,1,0,1,0, 0,1,0,1,0, 0,0,0,0,0, 0,0,0,0,0],
  ';': [0,0,1,0,0, 0,0,0,0,0, 0,0,1,0,0, 0,1,0,0,0],
  '<': [0,0,0,1,0, 0,0,1,0,0, 0,1,0,0,0, 0,0,1,0,0],
  '>': [0,1,0,0,0, 0,0,1,0,0, 0,0,0,1,0, 0,0,1,0,0],
  '^': [0,0,1,0,0, 0,1,0,1,0, 1,0,0,0,1, 0,0,0,0,0],
  '~': [0,0,0,0,0, 0,1,0,0,1, 0,0,1,1,0, 0,0,0,0,0],
  'a': [0,0,0,0,0, 0,1,1,1,0, 1,0,0,1,0, 0,1,1,1,1],
  'b': [1,0,0,0,0, 1,1,1,1,0, 1,0,0,0,1, 1,1,1,1,0],
  'c': [0,0,0,0,0, 0,1,1,1,0, 1,0,0,0,0, 0,1,1,1,0],
  'd': [0,0,0,0,1, 0,1,1,1,1, 1,0,0,0,1, 0,1,1,1,1],
  'e': [0,1,1,1,0, 1,0,0,0,1, 1,1,1,1,0, 0,1,1,1,0],
  'f': [0,0,1,1,0, 0,1,0,0,0, 1,1,1,0,0, 0,1,0,0,0],
  'g': [0,1,1,1,0, 1,0,0,0,1, 0,1,1,1,1, 0,0,0,0,1],
  'h': [1,0,0,0,0, 1,1,1,1,0, 1,0,0,0,1, 1,0,0,0,1],
  'i': [0,0,1,0,0, 0,0,0,0,0, 0,0,1,0,0, 0,0,1,0,0],
  'j': [0,0,0,1,0, 0,0,0,0,0, 0,0,0,1,0, 0,1,1,0,0],
  'k': [1,0,0,0,0, 1,0,1,0,0, 1,1,0,0,0, 1,0,1,0,0],
  'l': [1,1,0,0,0, 0,1,0,0,0, 0,1,0,0,0, 0,1,1,1,0],
  'm': [0,0,0,0,0, 1,1,0,1,0, 1,0,1,0,1, 1,0,1,0,1],
  'n': [0,0,0,0,0, 1,1,1,1,0, 1,0,0,0,1, 1,0,0,0,1],
  'o': [0,0,0,0,0, 0,1,1,1,0, 1,0,0,0,1, 0,1,1,1,0],
  'p': [1,1,1,1,0, 1,0,0,0,1, 1,1,1,1,0, 1,0,0,0,0],
  'q': [0,1,1,1,1, 1,0,0,0,1, 0,1,1,1,1, 0,0,0,0,1],
  'r': [0,0,0,0,0, 1,0,1,1,0, 1,1,0,0,1, 1,0,0,0,0],
  's': [0,1,1,1,0, 1,1,0,0,0, 0,0,1,1,0, 1,1,1,1,0],
  't': [0,1,0,0,0, 1,1,1,0,0, 0,1,0,0,0, 0,0,1,1,0],
  'u': [0,0,0,0,0, 1,0,0,0,1, 1,0,0,0,1, 0,1,1,1,1],
  'v': [0,0,0,0,0, 1,0,0,0,1, 0,1,0,1,0, 0,0,1,0,0],
  'w': [0,0,0,0,0, 1,0,1,0,1, 1,0,1,0,1, 0,1,0,1,0],
  'x': [0,0,0,0,0, 1,0,0,1,0, 0,1,1,0,0, 1,0,0,1,0],
  'y': [0,0,0,0,0, 1,0,0,0,1, 0,1,1,1,1, 0,0,0,0,1],
  'z': [0,0,0,0,0, 1,1,1,1,1, 0,0,1,0,0, 1,1,1,1,1],
};

function getCharPattern(ch) {
  if (!ch) return null;
  const upper = ch.toUpperCase();
  if (GLYPH_PATTERNS[upper]) return GLYPH_PATTERNS[upper];
  if (GLYPH_PATTERNS[ch]) return GLYPH_PATTERNS[ch];
  const code = ch.charCodeAt(0);
  if (code < 32 || code > 126) return null;
  const seed = code * 17;
  const pat = [];
  for (let r = 0; r < 4; r++) {
    const row = [];
    for (let c = 0; c < 5; c++) {
      row.push(((seed + r * 5 + c) % 3) !== 0 ? 1 : 0);
    }
    pat.push(row);
  }
  return pat;
}

function sampleText(layer, localX, localY, w, h) {
  const text = layer.text || '';
  if (!text) return [0, 0, 0, 0];
  const fontSize = layer.fontSize || 24;
  const chars = text.split('');
  const charW = fontSize * 0.6;
  const charH = fontSize;
  const align = layer.alignment || 'left';
  const totalW = chars.length * charW;
  let startX;
  switch (align) {
    case 'center': startX = (w - totalW) * 0.5; break;
    case 'right': startX = w - totalW; break;
    default: startX = 0;
  }
  const tx = localX - startX;
  const ty = localY;
  if (ty < 0 || ty > charH) return [0, 0, 0, 0];
  const charIdx = Math.floor(tx / charW);
  if (charIdx < 0 || charIdx >= chars.length) return [0, 0, 0, 0];
  const localCX = tx - charIdx * charW;
  const localCY = ty;
  const row = Math.floor(localCY / (charH / 4));
  const col = Math.floor((localCX / charW) * 5);
  if (row < 0 || row > 3 || col < 0 || col > 4) return [0, 0, 0, 0];
  const pattern = getCharPattern(chars[charIdx]);
  if (!pattern || !pattern[row] || !pattern[row][col]) return [0, 0, 0, 0];
  const c = layer.color || [1, 1, 1, 1];
  return [c[0], c[1], c[2], c[3]];
}

function sampleLayer(layer, px, py, frame, w, h) {
  const xf = layer.transform || {};
  const lx = xf.x ?? 0, ly = xf.y ?? 0;
  const sx = xf.scaleX ?? xf.scale ?? 1;
  const sy = xf.scaleY ?? xf.scale ?? 1;
  const rot = xf.rotation ?? 0;
  const cx = w * 0.5, cy = h * 0.5;
  let dx = (px - cx) - lx, dy = (py - cy) - ly;
  if (rot !== 0) {
    const cos = Math.cos(-rot), sin = Math.sin(-rot);
    const rdx = dx * cos - dy * sin;
    const rdy = dx * sin + dy * cos;
    dx = rdx; dy = rdy;
  }
  const localX = cx + dx / sx;
  const localY = cy + dy / sy;

  switch (layer.type) {
    case 'solid': {
      const c = layer.color || [0.5, 0.5, 0.5, 1];
      return [c[0], c[1], c[2], c[3]];
    }
    case 'text': {
      return sampleText(layer, localX, localY, w, h);
    }
    case 'image':
    case 'video': {
      const src = layer.source;
      if (!src) return [0, 0, 0, 0];
      const sw = layer.sourceWidth || 1;
      const sh = layer.sourceHeight || 1;
      const sx2 = clamp(Math.round((localX / w) * (sw - 1)), 0, sw - 1);
      const sy2 = clamp(Math.round((localY / h) * (sh - 1)), 0, sh - 1);
      const si = (sy2 * sw + sx2) * 4;
      if (si + 3 >= src.length) return [0, 0, 0, 0];
      return [src[si], src[si + 1], src[si + 2], src[si + 3]];
    }
    default:
      return [0, 0, 0, 0];
  }
}

function applyAdjustment(pixels, w, h, layer, frame) {
  const grade = layer.colorGrading || {};
  const contrast = grade.contrast ?? 1.0;
  const saturation = grade.saturation ?? 1.0;
  const brightness = grade.brightness ?? 1.0;
  const temperature = grade.temperature ?? 0;
  const shadows = grade.shadows ?? [0, 0, 0];
  const highlights = grade.highlights ?? [1, 1, 1];
  const out = new Float32Array(pixels.length);
  for (let i = 0; i < pixels.length; i += 4) {
    let r = pixels[i], g = pixels[i + 1], b = pixels[i + 2];
    r = (r - 0.5) * contrast + 0.5;
    g = (g - 0.5) * contrast + 0.5;
    b = (b - 0.5) * contrast + 0.5;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    r = lum + (r - lum) * saturation;
    g = lum + (g - lum) * saturation;
    b = lum + (b - lum) * saturation;
    r *= brightness; g *= brightness; b *= brightness;
    const lf = clamp(lum, 0, 1);
    r += temperature * 0.1 * (1 - lf) + temperature * 0.1 * lf * (-1);
    b += -temperature * 0.1 * (1 - lf) + temperature * 0.1 * lf;
    r *= 1 + (shadows[0] - 1) * (1 - lf) + (highlights[0] - 1) * lf;
    g *= 1 + (shadows[1] - 1) * (1 - lf) + (highlights[1] - 1) * lf;
    b *= 1 + (shadows[2] - 1) * (1 - lf) + (highlights[2] - 1) * lf;
    out[i] = clamp01(r);
    out[i + 1] = clamp01(g);
    out[i + 2] = clamp01(b);
    out[i + 3] = pixels[i + 3];
  }
  return out;
}

function interpolateKeyframes(keyframes, frame) {
  if (!keyframes || keyframes.length === 0) return null;
  if (frame <= keyframes[0].frame) return keyframes[0].value;
  if (frame >= keyframes[keyframes.length - 1].frame) return keyframes[keyframes.length - 1].value;
  for (let i = 0; i < keyframes.length - 1; i++) {
    if (frame >= keyframes[i].frame && frame < keyframes[i + 1].frame) {
      const span = keyframes[i + 1].frame - keyframes[i].frame;
      const t = span > 0 ? (frame - keyframes[i].frame) / span : 0;
      const eased = applyEasing(t, keyframes[i].easing || 'linear');
      const a = keyframes[i].value, b = keyframes[i + 1].value;
      if (typeof a === 'number') return lerp(a, b, eased);
      if (Array.isArray(a)) return lerpColor(a, b, eased);
      return b;
    }
  }
  return keyframes[keyframes.length - 1].value;
}

function applyEasing(t, type) {
  switch (type) {
    case 'linear': return t;
    case 'ease-in': return t * t;
    case 'ease-out': return t * (2 - t);
    case 'ease-in-out': return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
    case 'bounce':
      if (t < 0.3636) return 7.5625 * t * t;
      if (t < 0.7273) return 7.5625 * (t -= 0.5455) * t + 0.75;
      if (t < 0.9091) return 7.5625 * (t -= 0.8182) * t + 0.9375;
      return 7.5625 * (t -= 0.9545) * t + 0.9844;
    case 'elastic': {
      if (t === 0 || t === 1) return t;
      return Math.pow(2, -10 * t) * Math.sin((t - 0.1) * 5 * Math.PI) + 1;
    }
    case 'back': {
      const s = 1.70158;
      return t * t * ((s + 1) * t - s);
    }
    default: return t;
  }
}

function resolveTransform(layer, frame) {
  const base = layer.transform || {};
  const t = {
    x: base.x ?? 0,
    y: base.y ?? 0,
    scaleX: base.scaleX ?? base.scale ?? 1,
    scaleY: base.scaleY ?? base.scale ?? 1,
    rotation: base.rotation ?? 0,
  };
  for (const prop of ['x', 'y', 'scaleX', 'scaleY', 'rotation']) {
    const kfs = layer.keyframes?.[prop];
    if (kfs) {
      const val = interpolateKeyframes(kfs, frame);
      if (val !== null && val !== undefined) t[prop] = val;
    }
  }
  return t;
}

function applyTransition(topPx, botPx, transition, progress) {
  switch (transition.type) {
    case 'fade':
      return lerpColor(botPx, topPx, progress);
    case 'wipe': {
      return progress >= 0.5 ? topPx : botPx;
    }
    case 'dissolve': {
      const n = ((progress * 255 + 0.5) | 0) / 255;
      return n < progress ? topPx : botPx;
    }
    case 'cut':
    default:
      return progress >= 1 ? topPx : botPx;
  }
}

export class CompLayer {
  constructor(type, config = {}, id = null) {
    this.id = id || `layer_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    this.type = type;
    this.name = config.name || this.id;
    this.visible = config.visible ?? true;
    this.opacity = config.opacity ?? 1.0;
    this.blendMode = config.blendMode || BlendModes.normal;
    this.transform = {
      x: config.x ?? config.transform?.x ?? 0,
      y: config.y ?? config.transform?.y ?? 0,
      scaleX: config.scaleX ?? config.transform?.scaleX ?? config.transform?.scale ?? 1,
      scaleY: config.scaleY ?? config.transform?.scaleY ?? config.transform?.scale ?? 1,
      rotation: config.rotation ?? config.transform?.rotation ?? 0,
    };
    this.source = config.source || null;
    this.sourceWidth = config.sourceWidth || 0;
    this.sourceHeight = config.sourceHeight || 0;
    this.color = config.color || [0.5, 0.5, 0.5, 1];
    this.text = config.text || '';
    this.fontSize = config.fontSize || 24;
    this.fontFamily = config.fontFamily || 'sans-serif';
    this.alignment = config.alignment || 'left';
    this.mask = config.mask || null;
    this.maskEnabled = config.maskEnabled ?? false;
    this.transition = null;
    this.transitionStart = 0;
    this.transitionDuration = 0;
    this.keyframes = {};
    this.inPoint = config.inPoint ?? 0;
    this.outPoint = config.outPoint ?? MAX_FRAMES;
    this.colorGrading = config.colorGrading || null;
    if (config.transition) {
      this.transition = { type: config.transition.type || 'cut', direction: config.transition.direction || 'left' };
      this.transitionStart = config.transition.start ?? 0;
      this.transitionDuration = config.transition.duration ?? 30;
    }
  }

  addKeyframe(property, frame, value, easing = 'linear') {
    if (!this.keyframes[property]) this.keyframes[property] = [];
    const kfs = this.keyframes[property];
    const existing = kfs.findIndex(k => k.frame === frame);
    if (existing >= 0) {
      kfs[existing].value = value;
      kfs[existing].easing = easing;
    } else {
      kfs.push({ frame, value, easing });
      kfs.sort((a, b) => a.frame - b.frame);
    }
  }

  removeKeyframe(property, frame) {
    if (!this.keyframes[property]) return;
    this.keyframes[property] = this.keyframes[property].filter(k => k.frame !== frame);
  }

  isActiveAt(frame) {
    return frame >= this.inPoint && frame <= this.outPoint;
  }
}

export class Composition {
  constructor(width = 1920, height = 1080, fps = 30, durationFrames = 300) {
    this.width = width;
    this.height = height;
    this.fps = fps;
    this.durationFrames = durationFrames;
    this.layers = [];
    this._layerMap = new Map();
    this._pixelCount = width * height;
    this._bufferSize = this._pixelCount * 4;
  }

  addLayer(type, config = {}) {
    if (this.layers.length >= MAX_LAYERS) throw new Error(`Max ${MAX_LAYERS} layers`);
    const layer = new CompLayer(type, config);
    this.layers.push(layer);
    this._layerMap.set(layer.id, layer);
    return layer;
  }

  removeLayer(id) {
    const idx = this.layers.findIndex(l => l.id === id);
    if (idx >= 0) {
      this.layers.splice(idx, 1);
      this._layerMap.delete(id);
    }
  }

  getLayer(id) {
    return this._layerMap.get(id) || null;
  }

  setBlendMode(id, mode) {
    const layer = this._layerMap.get(id);
    if (layer) layer.blendMode = mode;
  }

  setOpacity(id, value) {
    const layer = this._layerMap.get(id);
    if (layer) layer.opacity = clamp01(value);
  }

  addKeyframe(layerId, property, frame, value, easing = 'linear') {
    const layer = this._layerMap.get(layerId);
    if (layer) layer.addKeyframe(property, frame, value, easing);
  }

  removeKeyframe(layerId, property, frame) {
    const layer = this._layerMap.get(layerId);
    if (layer) layer.removeKeyframe(property, frame);
  }

  setMask(id, mask) {
    const layer = this._layerMap.get(id);
    if (layer) {
      layer.mask = mask;
      layer.maskEnabled = mask !== null;
    }
  }

  setTransition(id, type, startFrame, durationFrames, direction) {
    const layer = this._layerMap.get(id);
    if (layer) {
      layer.transition = { type, direction: direction || 'left' };
      layer.transitionStart = startFrame;
      layer.transitionDuration = durationFrames;
    }
  }

  setColorGrading(id, grading) {
    const layer = this._layerMap.get(id);
    if (layer) layer.colorGrading = grading;
  }

  render(frame) {
    const w = this.width, h = this.height;
    const out = new Float32Array(this._bufferSize);

    const visible = this.layers.filter(l => l.visible && l.isActiveAt(frame));
    const bottom = visible.filter(l => l.type !== 'adjustment');
    const adjustments = visible.filter(l => l.type === 'adjustment');

    for (let i = 0; i < this._bufferSize; i += 4) {
      const px = (i / 4) % w;
      const py = ((i / 4) / w) | 0;
      let base = [0, 0, 0, 0];

      for (const layer of bottom) {
        const t = resolveTransform(layer, frame);
        const sampleX = px - t.x;
        const sampleY = py - t.y;
        let pixel = sampleLayer(layer, sampleX, sampleY, frame, w, h);

        if (layer.maskEnabled) {
          const maskVal = computeMask(layer.mask, px, py, w, h);
          pixel[3] *= maskVal;
        }

        const opacity = layer.opacity;
        pixel[0] *= opacity;
        pixel[1] *= opacity;
        pixel[2] *= opacity;
        pixel[3] *= opacity;

        const blended = blendPixel(layer.blendMode, base, pixel);
        const finalAlpha = base[3] + blended[3] * (1 - base[3]);
        if (finalAlpha > 0) {
          base[0] = (base[0] * base[3] + blended[0] * blended[3] * (1 - base[3])) / finalAlpha;
          base[1] = (base[1] * base[3] + blended[1] * blended[3] * (1 - base[3])) / finalAlpha;
          base[2] = (base[2] * base[3] + blended[2] * blended[3] * (1 - base[3])) / finalAlpha;
        }
        base[3] = finalAlpha;
      }

      for (const adj of adjustments) {
        const single = new Float32Array(4);
        single[0] = base[0]; single[1] = base[1]; single[2] = base[2]; single[3] = base[3];
        const graded = applyAdjustment(single, w, h, adj, frame);
        base[0] = graded[0]; base[1] = graded[1]; base[2] = graded[2]; base[3] = graded[3];
      }

      out[i] = base[0]; out[i + 1] = base[1]; out[i + 2] = base[2]; out[i + 3] = base[3];
    }

    for (let i = 0; i < bottom.length; i++) {
      const layer = bottom[i];
      if (!layer.transition || layer.transitionDuration <= 0) continue;
      const transProgress = clamp01((frame - layer.transitionStart) / layer.transitionDuration);
      if (transProgress <= 0 || transProgress >= 1) continue;
      const prevLayer = bottom[i - 1];
      if (!prevLayer) continue;
      for (let pi = 0; pi < this._bufferSize; pi += 4) {
        const px2 = (pi / 4) % w;
        const py2 = ((pi / 4) / w) | 0;
        const topPx = sampleLayer(layer, px2, py2, frame, w, h);
        const botPx = sampleLayer(prevLayer, px2, py2, frame, w, h);
        const result = applyTransition(topPx, botPx, layer.transition, transProgress);
        out[pi] = result[0]; out[pi + 1] = result[1]; out[pi + 2] = result[2]; out[pi + 3] = result[3];
      }
    }

    return out;
  }

  *renderRange(startFrame, endFrame) {
    const start = Math.max(0, startFrame);
    const end = Math.min(endFrame, this.durationFrames - 1);
    for (let f = start; f <= end; f++) {
      yield { frame: f, pixels: this.render(f) };
    }
  }

  getTotalDuration() {
    return this.durationFrames;
  }

  getLayerCount() {
    return this.layers.length;
  }

  getActiveLayerCount(frame) {
    return this.layers.filter(l => l.visible && l.isActiveAt(frame)).length;
  }
}
