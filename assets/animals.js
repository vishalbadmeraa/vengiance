import { V, Mat4 } from '../core/math.js';
import { Material } from '../core/material.js';
import { sdSphere, sdBox, sdCapsule, sdCone, sdCylinder, sdEllipsoid, sdTorus,
  opUnion, opSmoothUnion, opSubtract, opIntersection } from '../core/sdf.js';

function applyRot(p, rot) {
  let q = p;
  if (rot[2]) { const c = Math.cos(-rot[2]), s = Math.sin(-rot[2]); q = [q[0]*c - q[1]*s, q[0]*s + q[1]*c, q[2]]; }
  if (rot[1]) q = V.rotY(q, -rot[1]);
  if (rot[0]) q = V.rotX(q, -rot[0]);
  return q;
}

function mk(prim, pos, rot, mat, anim, params) {
  const p = { prim, pos: pos.slice(), rot: rot||[0,0,0], mat, anim: anim||null, params };
  p.basePos = pos.slice();
  p.baseRot = rot ? rot.slice() : [0,0,0];
  return p;
}

function maxExt(p) {
  switch (p.prim) {
    case 's': return p.params;
    case 'e': return Math.max(...p.params);
    case 'c': return Math.max(V.len(p.params[0]), V.len(p.params[1])) + p.params[2];
    case 'o': return Math.max(p.params[0]*2, p.params[1]);
    case 'y': return Math.max(p.params[0], p.params[1]);
    default: return 1;
  }
}

function evalPrim(p, wp) {
  let lp = V.sub(wp, p.pos);
  if (p.rot[1]) lp = V.rotY(lp, -p.rot[1]);
  if (p.rot[0]) lp = V.rotX(lp, -p.rot[0]);
  switch (p.prim) {
    case 's': return sdSphere(lp, [0,0,0], p.params);
    case 'e': return sdEllipsoid(lp, [0,0,0], p.params);
    case 'c': return sdCapsule(lp, p.params[0], p.params[1], p.params[2]);
    case 'o': return sdCone(lp, [0,0,0], p.params[0], p.params[1]);
    case 'y': return sdCylinder(lp, [0,0,0], p.params[0], p.params[1]);
    case 'b': return sdBox(lp, [0,0,0], p.params);
    default: return 1e9;
  }
}

const blend = 0.35;

function fur(c) { return new Material({ color: c, roughness: 0.85 }); }
function skin(c) { return new Material({ color: c, roughness: 0.5 }); }
function eye(c) { return new Material({ color: c, roughness: 0.1, metalness: 0.2 }); }
function scale(c) { return new Material({ color: c, roughness: 0.3, metalness: 0.3 }); }
function feather(c) { return new Material({ color: c, roughness: 0.75 }); }
function fin(c) { return new Material({ color: c, roughness: 0.4, sssStrength: 0.3, sssColor: c }); }

const noseMat = new Material({ color: [0.9,0.5,0.5], roughness: 0.6 });
const beakMat = new Material({ color: [0.95,0.7,0.2], roughness: 0.4 });
const tuskMat = new Material({ color: [0.95,0.92,0.85], roughness: 0.3 });
const hoofMat = new Material({ color: [0.15,0.15,0.15], roughness: 0.8 });
const pupilMat = new Material({ color: [0,0,0], roughness: 0.05 });
const eyeWhite = new Material({ color: [0.95,0.95,0.95], roughness: 0.1 });

function buildCat(parts, c) {
  const f = fur(c);
  parts.push(mk('e', [0,0.04,0], null, f, null, [0.3,0.16,0.42]));
  parts.push(mk('s', [0,0.26,0.44], null, f, null, 0.145));
  parts.push(mk('o', [-0.09,0.46,0.44], [0.1,0.3,0], f, null, [0.025,0.065]));
  parts.push(mk('o', [0.09,0.46,0.44], [0.1,-0.3,0], f, null, [0.025,0.065]));
  parts.push(mk('s', [-0.055,0.28,0.54], null, eyeWhite, 'body', 0.032));
  parts.push(mk('s', [0.055,0.28,0.54], null, eyeWhite, 'body', 0.032));
  parts.push(mk('e', [-0.055,0.28,0.56], null, pupilMat, null, [0.006,0.024,0.006]));
  parts.push(mk('e', [0.055,0.28,0.56], null, pupilMat, null, [0.006,0.024,0.006]));
  parts.push(mk('s', [0,0.24,0.57], null, noseMat, null, 0.015));
  const legs = [[0.18,0.22,0.28],[0.18,0.22,-0.28],[-0.18,0.22,0.28],[-0.18,0.22,-0.28]];
  const legPhases = [0,Math.PI,Math.PI,0];
  for (let i = 0; i < 4; i++) {
    const p = legs[i], ph = legPhases[i];
    parts.push(mk('c', [p[0],0.08,p[2]], [0.15,0,0], f, {g:'leg',ph}, [[0,-0.07,0],[0,0.07,0],0.04]));
    parts.push(mk('c', [p[0],-0.04,p[2]], [-0.08,0,0], f, {g:'leg',ph}, [[0,-0.06,0.01],[0,0.06,-0.01],0.03]));
  }
  parts.push(mk('c', [0,0.02,-0.48], [0,0,0], f, null, [[0,-0.04,0],[0,0.04,0],0.035]));
  parts.push(mk('c', [0,0.08,-0.54], [0.35,0,0], f, null, [[0,-0.04,0],[0,0.04,0],0.03]));
  parts.push(mk('c', [0,0.15,-0.58], [0.6,0,0], f, null, [[0,-0.04,0],[0,0.04,0],0.025]));
  const w = f;
  parts.push(mk('c', [-0.04,0.24,0.56], [0,-0.08,0], w, null, [[-0.01,-0.01,0],[-0.11,0.01,0.02],0.003]));
  parts.push(mk('c', [-0.04,0.23,0.56], [0,0.08,0], w, null, [[-0.01,-0.01,0],[-0.1,0.02,0.03],0.003]));
  parts.push(mk('c', [0.04,0.24,0.56], [0,0.08,0], w, null, [[0.01,-0.01,0],[0.11,0.01,0.02],0.003]));
  parts.push(mk('c', [0.04,0.23,0.56], [0,-0.08,0], w, null, [[0.01,-0.01,0],[0.1,0.02,0.03],0.003]));
}

function buildElephant(parts, c) {
  const f = skin(c);
  parts.push(mk('e', [0,0.3,0], null, f, null, [0.55,0.45,0.8]));
  parts.push(mk('s', [0,0.7,0.75], null, f, null, 0.35));
  const tusks = [[0.12,0.55,0.9],[-0.12,0.55,0.9]];
  for (const t of tusks) {
    for (let j = 0; j < 5; j++) {
      const t0 = j/5, t1 = (j+1)/5;
      const r = 0.04*(1-t0*0.7), a = t0*0.5;
      const p = [t[0]+a*0.08, t[1]-t0*0.3, t[2]+t0*0.15];
      parts.push(mk('c', p, [a,0.1,0], tuskMat, null, [[0,-r*0.5,0],[0,r*0.5,0],r]));
    }
  }
  for (let j = 0; j < 7; j++) {
    const t0 = j/7;
    const r = 0.12*(1-t0*0.6);
    const p = [0, 0.55-t0*0.7, 0.85+t0*0.4];
    const ang = t0*0.8;
    parts.push(mk('c', p, [ang,0,0], f, null, [[0,-r,0],[0,r,0],r]));
  }
  parts.push(mk('e', [-0.3,0.55,0.7], [0.3,0,0], f, 'ear', [0.35,0.05,0.45]));
  parts.push(mk('e', [0.3,0.55,0.7], [-0.3,0,0], f, 'ear', [0.35,0.05,0.45]));
  const legPos = [[0.3,0.2,0.45],[0.3,0.2,-0.45],[-0.3,0.2,0.45],[-0.3,0.2,-0.45]];
  const legPhases = [0,0,Math.PI,Math.PI];
  for (let i = 0; i < 4; i++) {
    const p = legPos[i], ph = legPhases[i];
    parts.push(mk('y', [p[0],0.1,p[2]], null, f, {g:'leg',ph}, [0.15,0.4]));
    parts.push(mk('e', [p[0],-0.25,p[2]], null, f, null, [0.18,0.05,0.22]));
  }
  parts.push(mk('s', [-0.1,0.75,1.0], null, eyeWhite, 'body', 0.04));
  parts.push(mk('s', [0.1,0.75,1.0], null, eyeWhite, 'body', 0.04));
  parts.push(mk('s', [-0.1,0.75,1.01], null, pupilMat, null, 0.025));
  parts.push(mk('s', [0.1,0.75,1.01], null, pupilMat, null, 0.025));
  parts.push(mk('c', [0,0.35,-0.75], [-0.2,0,0], f, null, [[0,-0.05,0],[0,0.05,0],0.03]));
  parts.push(mk('c', [0,0.25,-0.8], [-0.4,0,0], f, null, [[0,-0.04,0],[0,0.04,0],0.025]));
}

function buildBird(parts, c) {
  const f = feather(c);
  const bodyR = [0.1,0.08,0.16];
  parts.push(mk('e', [0,0.02,0], null, f, null, bodyR));
  parts.push(mk('s', [0,0.08,0.18], null, f, null, 0.055));
  parts.push(mk('c', [0,0.05,0.14], [0.15,0,0], f, null, [[0,-0.02,0],[0,0.02,0],0.025]));
  parts.push(mk('o', [0,0.06,0.23], [0.2,0,0], beakMat, null, [0.015,0.04]));
  parts.push(mk('e', [-0.13,0.06,0.02], [0,0,0.6], f, {g:'wing',ph:0}, [0.06,0.015,0.1]));
  parts.push(mk('e', [0.13,0.06,0.02], [0,0,-0.6], f, {g:'wing',ph:0}, [0.06,0.015,0.1]));
  parts.push(mk('e', [-0.1,0.03,0.01], [0.2,0.2,0.4], f, {g:'wing',ph:0}, [0.04,0.01,0.07]));
  parts.push(mk('e', [0.1,0.03,0.01], [0.2,-0.2,-0.4], f, {g:'wing',ph:0}, [0.04,0.01,0.07]));
  parts.push(mk('e', [0,-0.02,-0.14], [0.5,0,0], f, null, [0.04,0.02,0.07]));
  parts.push(mk('e', [0,0.02,-0.18], [0.3,-0.2,0], f, null, [0.03,0.015,0.06]));
  parts.push(mk('c', [0.03,-0.06,0.08], [0.1,0,0], f, {g:'leg',ph:0}, [[0,-0.04,0],[0,0.04,0],0.008]));
  parts.push(mk('c', [-0.03,-0.06,0.08], [-0.1,0,0], f, {g:'leg',ph:0}, [[0,-0.04,0],[0,0.04,0],0.008]));
  parts.push(mk('s', [-0.02,0.1,0.22], null, eyeWhite, 'body', 0.012));
  parts.push(mk('s', [0.02,0.1,0.22], null, eyeWhite, 'body', 0.012));
  parts.push(mk('s', [-0.02,0.1,0.225], null, pupilMat, null, 0.008));
  parts.push(mk('s', [0.02,0.1,0.225], null, pupilMat, null, 0.008));
}

function buildFish(parts, c) {
  const s = scale(c);
  const bodyLen = 0.35;
  parts.push(mk('e', [0,0,0], null, s, {g:'body'}, [0.08,0.06,bodyLen]));
  parts.push(mk('e', [0,0,0], null, s, {g:'body'}, [0.06,0.05,bodyLen*0.7]));
  parts.push(mk('c', [0,0,-bodyLen+0.04], null, s, {g:'body'}, [[0,-0.02,0],[0,0.02,0],0.03]));
  parts.push(mk('e', [0,0.01,-bodyLen-0.06], [0.3,0,0], fin([c[0]*0.8,c[1]*0.8,c[2]*0.9]), null, [0.04,0.005,0.08]));
  parts.push(mk('e', [0,0.03,0.05], null, fin(c), null, [0.02,0.025,0.005]));
  parts.push(mk('e', [0,-0.03,0.02], null, fin(c), null, [0.015,0.02,0.005]));
  parts.push(mk('e', [-0.04,0.01,0.02], [-0.3,0.4,0], fin(c), null, [0.025,0.005,0.015]));
  parts.push(mk('e', [0.04,0.01,0.02], [0.3,-0.4,0], fin(c), null, [0.025,0.005,0.015]));
  parts.push(mk('s', [0,0.02,bodyLen-0.02], null, eyeWhite, 'body', 0.015));
  parts.push(mk('s', [0,0.02,bodyLen-0.015], null, pupilMat, null, 0.01));
  parts.push(mk('e', [0,-0.03,bodyLen-0.01], null, skin([c[0]*0.5,c[1]*0.3,c[2]*0.5]), null, [0.02,0.01,0.008]));
  parts.push(mk('e', [0,0.035,bodyLen-0.04], null, s, {g:'body'}, [0.025,0.015,0.02]));
}

function buildDog(parts, c) {
  const f = fur(c);
  parts.push(mk('e', [0,0.03,0], null, f, null, [0.33,0.19,0.45]));
  parts.push(mk('s', [0,0.28,0.48], null, f, null, 0.16));
  parts.push(mk('e', [-0.14,0.16,0.52], [0.2,0.1,0.2], f, null, [0.05,0.015,0.04]));
  parts.push(mk('e', [0.14,0.16,0.52], [0.2,-0.1,-0.2], f, null, [0.05,0.015,0.04]));
  parts.push(mk('s', [-0.05,0.3,0.58], null, eyeWhite, 'body', 0.028));
  parts.push(mk('s', [0.05,0.3,0.58], null, eyeWhite, 'body', 0.028));
  parts.push(mk('s', [-0.05,0.3,0.6], null, pupilMat, null, 0.018));
  parts.push(mk('s', [0.05,0.3,0.6], null, pupilMat, null, 0.018));
  parts.push(mk('s', [0,0.25,0.62], null, noseMat, null, 0.025));
  const legs = [[0.2,0.18,0.3],[0.2,0.18,-0.3],[-0.2,0.18,0.3],[-0.2,0.18,-0.3]];
  const legPhases = [0,Math.PI,Math.PI,0];
  for (let i = 0; i < 4; i++) {
    const p = legs[i], ph = legPhases[i];
    parts.push(mk('c', [p[0],0.06,p[2]], [0.1,0,0], f, {g:'leg',ph}, [[0,-0.07,0],[0,0.07,0],0.05]));
    parts.push(mk('c', [p[0],-0.06,p[2]], [-0.05,0,0], f, {g:'leg',ph}, [[0,-0.06,0],[0,0.06,0],0.04]));
  }
  parts.push(mk('c', [0,0.04,-0.46], [0.2,0,0], f, null, [[0,-0.04,0],[0,0.04,0],0.04]));
  parts.push(mk('c', [0,0.12,-0.5], [0.5,0,0], f, null, [[0,-0.035,0],[0,0.035,0],0.03]));
}

function buildHorse(parts, c) {
  const f = fur(c);
  const mane = fur(V.lerp(c, [0.1,0.06,0.04], 0.4));
  parts.push(mk('e', [0,0.35,0], null, f, null, [0.35,0.3,0.65]));
  parts.push(mk('s', [0,0.75,0.65], null, f, null, 0.2));
  parts.push(mk('e', [0,0.55,0.45], [0.2,0,0], f, null, [0.12,0.08,0.2]));
  parts.push(mk('s', [0,0.8,0.82], null, f, null, 0.12));
  parts.push(mk('s', [-0.04,0.82,0.92], null, eyeWhite, 'body', 0.025));
  parts.push(mk('s', [0.04,0.82,0.92], null, eyeWhite, 'body', 0.025));
  parts.push(mk('s', [-0.04,0.82,0.93], null, pupilMat, null, 0.015));
  parts.push(mk('s', [0.04,0.82,0.93], null, pupilMat, null, 0.015));
  parts.push(mk('o', [-0.08,0.92,0.72], [-0.1,0.3,0], f, null, [0.015,0.04]));
  parts.push(mk('o', [0.08,0.92,0.72], [-0.1,-0.3,0], f, null, [0.015,0.04]));
  const legs = [[0.18,0.2,0.45],[0.18,0.2,-0.45],[-0.18,0.2,0.45],[-0.18,0.2,-0.45]];
  const legPhases = [0,Math.PI,Math.PI,0];
  for (let i = 0; i < 4; i++) {
    const p = legs[i], ph = legPhases[i];
    parts.push(mk('c', [p[0],0.1,p[2]], [0.08,0,0], f, {g:'leg',ph}, [[0,-0.1,0],[0,0.1,0],0.06]));
    parts.push(mk('c', [p[0],-0.1,p[2]], [-0.05,0,0], f, {g:'leg',ph}, [[0,-0.12,0],[0,0.12,0],0.045]));
    parts.push(mk('y', [p[0],-0.22,p[2]], null, hoofMat, null, [0.04,0.02]));
  }
  parts.push(mk('c', [0,0.35,-0.6], [-0.2,0,0], f, null, [[0,-0.1,0],[0,0.1,0],0.07]));
  parts.push(mk('c', [0,0.2,-0.7], [-0.4,0,0], f, null, [[0,-0.08,0],[0,0.08,0],0.05]));
  parts.push(mk('c', [0,0.05,-0.78], [-0.6,0,0], f, null, [[0,-0.06,0],[0,0.06,0],0.035]));
  for (let j = 0; j < 5; j++) {
    const t = j/5;
    const p = [0, 0.60+t*0.25, 0.50+t*0.2];
    parts.push(mk('c', p, [0.1,0,0], mane, null, [[0,-0.015,0],[0,0.015,0],0.015]));
    parts.push(mk('c', [p[0]-0.04,p[1],p[2]-0.02], [0.2,0.1,0], mane, null, [[0,-0.012,0],[0,0.012,0],0.01]));
    parts.push(mk('c', [p[0]+0.04,p[1],p[2]-0.02], [0.2,-0.1,0], mane, null, [[0,-0.012,0],[0,0.012,0],0.01]));
  }
}

export function createAnimal(type, params, rng) {
  params = params || {};
  const r = rng ? rng() : 0.5;
  const sat = 0.7 + r * 0.3;
  const baseColor = params.color || [0.55, 0.45, 0.4];
  const color = [baseColor[0]*sat, baseColor[1]*sat, baseColor[2]*sat];
  const parts = [];
  switch (type) {
    case 'cat': buildCat(parts, color); break;
    case 'elephant': buildElephant(parts, color); break;
    case 'bird': buildBird(parts, color); break;
    case 'fish': buildFish(parts, color); break;
    case 'dog': buildDog(parts, color); break;
    case 'horse': buildHorse(parts, color); break;
  }
  let bmin = [1e9,1e9,1e9], bmax = [-1e9,-1e9,-1e9];
  for (const p of parts) {
    const ex = maxExt(p);
    for (let i = 0; i < 3; i++) {
      bmin[i] = Math.min(bmin[i], p.pos[i] - ex);
      bmax[i] = Math.max(bmax[i], p.pos[i] + ex);
    }
  }
  function sdf(wp) {
    let d = 1e9;
    for (const p of parts) d = opSmoothUnion(d, evalPrim(p, wp), blend);
    return d;
  }
  function material(wp) {
    let md = 1e9, mm = null;
    for (const p of parts) { const pd = evalPrim(p, wp); if (pd < md) { md = pd; mm = p.mat; } }
    return mm;
  }
  return { sdf, material, bounds: { min: bmin, max: bmax }, name: type, parts,
    reset() { for (const p of parts) { p.pos = p.basePos.slice(); p.rot = p.baseRot.slice(); } }
  };
}

export function animateAnimal(animal, time, animType) {
  const parts = animal.parts;
  const speed = animType === 'run' ? 8 : animType === 'walk' ? 3.5 : 0;
  const amp = animType === 'run' ? 0.035 : 0.02;
  const lift = animType === 'run' ? 0.04 : 0.025;
  const t = time * speed;
  if (animType === 'walk' || animType === 'run') {
    for (const p of parts) {
      if (!p.anim || p.anim.g !== 'leg') continue;
      const ph = p.anim.ph || 0;
      const s = Math.sin(t + ph);
      const s2 = Math.sin(t * 2 + ph);
      p.pos[1] = p.basePos[1] + Math.abs(s) * lift;
      p.pos[2] = p.basePos[2] + s * amp * 0.5;
      p.rot[0] = p.baseRot[0] + s * 0.3;
    }
  }
  if (animType === 'idle') {
    for (const p of parts) {
      if (!p.anim) continue;
      const br = Math.sin(time * 1.5) * 0.015;
      if (p.anim === 'body' || (p.anim.g && p.anim.g !== 'wing')) {
        p.pos[1] = p.basePos[1] + br;
      }
    }
  }
  if (animType === 'fly') {
    for (const p of parts) {
      if (!p.anim || p.anim.g !== 'wing') continue;
      const flap = Math.sin(time * 5 + p.anim.ph) * 0.8;
      p.rot[2] = flap;
    }
  }
  if (animType === 'swim') {
    for (const p of parts) {
      if (!p.anim || p.anim.g !== 'body') continue;
      const z = p.basePos[2];
      const wave = Math.sin(time * 4 + z * 8) * 0.04 * (z + 0.05);
      p.pos[0] = p.basePos[0] + wave;
      p.rot[1] = wave * 3;
    }
  }
}
