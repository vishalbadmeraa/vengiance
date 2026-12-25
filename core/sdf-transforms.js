import { V } from './math.js';

export function opTwist(p, k, axis = 1) {
  const c = Math.cos(k * p[axis]);
  const s = Math.sin(k * p[axis]);
  const x = p[0], z = p[2];
  return [c * x - s * z, p[1], s * x + c * z];
}

export function opBend(p, k, axis = 1) {
  const c = Math.cos(k * p[axis]);
  const s = Math.sin(k * p[axis]);
  const x = p[0], z = p[2];
  const nx = c * x - s * z;
  const nz = s * x + c * z;
  return [nx, p[1], nz];
}

export function opTaper(p, k, axis = 1) {
  const scale = 1 + k * p[axis];
  const x = p[0], z = p[2];
  return [x * scale, p[1], z * scale];
}

export function opStretch(p, s, axis = 1) {
  const p2 = [p[0], p[1], p[2]];
  p2[axis] /= s;
  return p2;
}

export function opElongate(p, h) {
  return [
    p[0] - Math.sign(p[0]) * Math.max(0, Math.abs(p[0]) - h[0]),
    p[1] - Math.sign(p[1]) * Math.max(0, Math.abs(p[1]) - h[1]),
    p[2] - Math.sign(p[2]) * Math.max(0, Math.abs(p[2]) - h[2])
  ];
}

export function opRepeat(p, c) {
  return [
    p[0] - c[0] * Math.round(p[0] / c[0]),
    p[1] - c[1] * Math.round(p[1] / c[1]),
    p[2] - c[2] * Math.round(p[2] / c[2])
  ];
}

export function opDisplace(p, noiseFn) {
  const d = noiseFn(p);
  return [p[0] + d[0], p[1] + d[1], p[2] + d[2]];
}

export function opRound(d, r) {
  return d - r;
}

export function opOnion(d, t) {
  return Math.abs(d) - t;
}

export function sdTwistedTorus(p, R, r, twistK) {
  const tp = opTwist(p, twistK);
  const q = [Math.sqrt(tp[0] ** 2 + tp[2] ** 2) - R, tp[1]];
  return Math.sqrt(q[0] ** 2 + q[1] ** 2) - r;
}

export function sdBentCylinder(p, r, h, bendK) {
  const bp = opBend(p, bendK);
  const dx = Math.sqrt(bp[0] ** 2 + bp[2] ** 2) - r;
  const dy = Math.abs(bp[1]) - h;
  return Math.sqrt(Math.max(dx, 0) ** 2 + Math.max(dy, 0) ** 2) + Math.min(Math.max(dx, dy), 0);
}

export function sdTaperedBox(p, s, taperK) {
  const tp = opTaper(p, taperK);
  const q = [Math.abs(tp[0]) - s[0], Math.abs(tp[1]) - s[1], Math.abs(tp[2]) - s[2]];
  return Math.sqrt(Math.max(q[0], 0) ** 2 + Math.max(q[1], 0) ** 2 + Math.max(q[2], 0) ** 2) + Math.min(Math.max(q[0], q[1], q[2]), 0);
}

export function sdStretchedSphere(p, r, stretchFactor, axis = 1) {
  const sp = opStretch(p, stretchFactor, axis);
  return V.len(sp) - r;
}

export function sdElongatedCapsule(p, a, b, r, elongation) {
  const ep = opElongate(p, [elongation, elongation, elongation]);
  const ab = V.sub(b, a);
  const ap = V.sub(ep, a);
  const t = Math.min(Math.max(V.dot(ap, ab) / V.dot(ab, ab), 0), 1);
  return V.len(V.sub(ap, V.sc(ab, t))) - r;
}

export class SDFTransformStack {
  constructor() {
    this.transforms = [];
    this._currentPoint = [0, 0, 0];
  }

  clear() {
    this.transforms.length = 0;
  }

  addTwist(k, axis = 1) {
    this.transforms.push({ type: 'twist', k, axis });
    return this;
  }

  addBend(k, axis = 1) {
    this.transforms.push({ type: 'bend', k, axis });
    return this;
  }

  addTaper(k, axis = 1) {
    this.transforms.push({ type: 'taper', k, axis });
    return this;
  }

  addStretch(s, axis = 1) {
    this.transforms.push({ type: 'stretch', s, axis });
    return this;
  }

  addElongate(h) {
    this.transforms.push({ type: 'elongate', h });
    return this;
  }

  addRepeat(c) {
    this.transforms.push({ type: 'repeat', c });
    return this;
  }

  addRound(r) {
    this.transforms.push({ type: 'round', r });
    return this;
  }

  addOnion(t) {
    this.transforms.push({ type: 'onion', t });
    return this;
  }

  apply(point) {
    let p = [point[0], point[1], point[2]];
    let finalRound = 0;
    let finalOnion = 0;
    for (const t of this.transforms) {
      switch (t.type) {
        case 'twist': p = opTwist(p, t.k, t.axis); break;
        case 'bend': p = opBend(p, t.k, t.axis); break;
        case 'taper': p = opTaper(p, t.k, t.axis); break;
        case 'stretch': p = opStretch(p, t.s, t.axis); break;
        case 'elongate': p = opElongate(p, t.h); break;
        case 'repeat': p = opRepeat(p, t.c); break;
        case 'round': finalRound = t.r; break;
        case 'onion': finalOnion = t.t; break;
      }
    }
    this._currentPoint = p;
    return { point: p, round: finalRound, onion: finalOnion };
  }

  evaluateDistance(sdfFn, point) {
    const { point: tp, round, onion } = this.apply(point);
    let d = sdfFn(tp);
    if (round > 0) d = opRound(d, round);
    if (onion > 0) d = opOnion(d, onion);
    return d;
  }
}

export default {
  opTwist, opBend, opTaper, opStretch, opElongate,
  opRepeat, opDisplace, opRound, opOnion,
  sdTwistedTorus, sdBentCylinder, sdTaperedBox, sdStretchedSphere, sdElongatedCapsule,
  SDFTransformStack
};
