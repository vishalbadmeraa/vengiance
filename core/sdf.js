// Signed Distance Function primitives and operations
import { V } from './math.js';

export function sdSphere(p, c, r) {
  return V.len(V.sub(p, c)) - r;
}

export function sdBox(p, c, s) {
  const d = V.sub(p, c);
  const q = [Math.abs(d[0]) - s[0], Math.abs(d[1]) - s[1], Math.abs(d[2]) - s[2]];
  return Math.sqrt(Math.max(q[0], 0)**2 + Math.max(q[1], 0)**2 + Math.max(q[2], 0)**2)
    + Math.min(Math.max(q[0], q[1], q[2]), 0);
}

export function sdCylinder(p, c, r, h) {
  const d = V.sub(p, c);
  const dx = Math.sqrt(d[0]**2 + d[2]**2) - r;
  const dy = Math.abs(d[1]) - h;
  return Math.sqrt(Math.max(dx, 0)**2 + Math.max(dy, 0)**2) + Math.min(Math.max(dx, dy), 0);
}

export function sdEllipsoid(p, c, r) {
  const d = V.sub(p, c);
  const k = [d[0] / r[0], d[1] / r[1], d[2] / r[2]];
  return (V.len(k) - 1) * Math.min(r[0], r[1], r[2]);
}

export function sdCapsule(p, a, b, r) {
  const ab = V.sub(b, a), ap = V.sub(p, a);
  const t = Math.min(Math.max(V.dot(ap, ab) / V.dot(ab, ab), 0), 1);
  return V.len(V.sub(ap, V.sc(ab, t))) - r;
}

export function sdCone(p, c, r, h) {
  const d = V.sub(p, c);
  const q = [Math.sqrt(d[0]**2 + d[2]**2), d[1]];
  const rr = r * (1 - q[1] / h);
  return Math.max(Math.abs(q[1]) - h, q[0] - rr);
}

export function sdTorus(p, c, R, r) {
  const d = V.sub(p, c);
  const q = [Math.sqrt(d[0]**2 + d[2]**2) - R, d[1]];
  return Math.sqrt(q[0]**2 + q[1]**2) - r;
}

// Smooth min for blending SDFs
export function smin(a, b, k = 0.3) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

// Union of two SDFs (return minimum)
export function opUnion(a, b) { return Math.min(a, b); }

// Intersection
export function opIntersection(a, b) { return Math.max(a, b); }

// Subtraction (a - b)
export function opSubtract(a, b) { return Math.max(a, -b); }

// Smooth union
export function opSmoothUnion(a, b, k) { return smin(a, b, k); }
