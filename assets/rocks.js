import { createPerlin } from '../core/noise.js';
import { V } from '../core/math.js';
import { SceneNode } from '../core/scene.js';
import { Material, proceduralTexture } from '../core/material.js';

const PHI = (1 + Math.sqrt(5)) / 2;
const IV = [[-1,PHI,0],[1,PHI,0],[-1,-PHI,0],[1,-PHI,0],[0,-1,PHI],[0,1,PHI],[0,-1,-PHI],[0,1,-PHI],[PHI,0,-1],[PHI,0,1],[-PHI,0,-1],[-PHI,0,1]].map(v => V.nrm(v));
const IF = [[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]];

export const ROCK_TEMPLATES = {
  granite: { size: [0.5,2], color: [[0.5,0.45,0.4],[0.65,0.6,0.55]], roughness: 0.7, texture: 'stone', shape: { d: 0.15, f: 3 } },
  limestone: { size: [0.3,1.5], color: [[0.75,0.72,0.65],[0.85,0.82,0.78]], roughness: 0.5, texture: 'stone', shape: { d: 0.08, f: 2.5 } },
  basalt: { size: [0.4,3], color: [[0.15,0.15,0.18],[0.25,0.25,0.3]], roughness: 0.9, texture: 'stone', shape: { d: 0.25, f: 5 } },
  sandstone: { size: [0.2,1.8], color: [[0.7,0.6,0.4],[0.8,0.7,0.5]], roughness: 0.6, texture: 'sand', shape: { d: 0.06, f: 2 } },
  slate: { size: [0.3,1.2], color: [[0.2,0.22,0.25],[0.3,0.32,0.38]], roughness: 0.4, texture: 'stone', shape: { d: 0.04, f: 4, flat: true } },
  marble: { size: [0.5,2.5], color: [[0.8,0.78,0.75],[0.9,0.88,0.85]], roughness: 0.3, texture: 'stone', shape: { d: 0.05, f: 1.5 } }
};

function subIcosa(detail) {
  let verts = IV.map(v => [...v]);
  let faces = IF.map(f => [...f]);
  for (let d = 0; d < detail; d++) {
    const cache = {};
    const mid = (a, b) => {
      const k = a < b ? a+','+b : b+','+a;
      if (cache[k] !== void 0) return cache[k];
      const p = V.nrm(V.add(verts[a], verts[b]));
      verts.push(p);
      return cache[k] = verts.length - 1;
    };
    const nf = [];
    for (const [a,b,c] of faces) {
      const ab = mid(a,b), bc = mid(b,c), ca = mid(c,a);
      nf.push([a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]);
    }
    faces = nf;
  }
  return { verts, faces };
}

function sphUV(p) {
  const theta = Math.acos(Math.max(-1, Math.min(1, p[1])));
  return [Math.atan2(p[2], p[0]) / 6.283185 + 0.5, theta / 3.141593];
}

function calcNormals(pos, idx) {
  const n = new Float32Array(pos.length);
  for (let i = 0; i < idx.length; i += 3) {
    const ia = idx[i]*3, ib = idx[i+1]*3, ic = idx[i+2]*3;
    const ab = V.sub([pos[ib],pos[ib+1],pos[ib+2]], [pos[ia],pos[ia+1],pos[ia+2]]);
    const ac = V.sub([pos[ic],pos[ic+1],pos[ic+2]], [pos[ia],pos[ia+1],pos[ia+2]]);
    const cn = V.cross(ab, ac);
    for (const j of [ia,ib,ic]) { n[j] += cn[0]; n[j+1] += cn[1]; n[j+2] += cn[2]; }
  }
  for (let i = 0; i < n.length; i += 3) {
    const l = Math.sqrt(n[i]*n[i]+n[i+1]*n[i+1]+n[i+2]*n[i+2]) || 1;
    n[i] /= l; n[i+1] /= l; n[i+2] /= l;
  }
  return n;
}

export function generateRock(scene, species, params, rng) {
  const tpl = ROCK_TEMPLATES[species] || ROCK_TEMPLATES.granite;
  const s = params.scale ?? (rng ? rng.range(tpl.size[0], tpl.size[1]) : 1);
  const detail = params.detail ?? 2;
  const rou = params.roughness ?? tpl.roughness;
  const round = params.roundness ?? 0.5;
  const seed = rng ? (rng.next() * 2147483647) | 0 : 42;
  const perlin = createPerlin(seed);
  const { verts, faces } = subIcosa(detail);
  const pos = [], uv = [], idx = [];
  const disp = tpl.shape.d * rou * (1 - round * 0.8);

  for (const v of verts) {
    const dn = perlin.fbm(v[0]*tpl.shape.f, v[1]*tpl.shape.f, v[2]*tpl.shape.f, 4) * disp;
    let x = v[0]*(1+dn), y = v[1]*(1+dn), z = v[2]*(1+dn);
    if (tpl.shape.flat) y *= 0.35;
    pos.push(x, y, z);
    uv.push(...sphUV(v));
  }
  for (const f of faces) idx.push(f[0], f[1], f[2]);

  const nrm = calcNormals(pos, idx);
  const n = new SceneNode(`rock_${species}`, 'mesh');
  n.mesh = { positions: new Float32Array(pos), normals: nrm, uvs: new Float32Array(uv), indices: new Uint16Array(idx) };
  n.scale = [s, s, s];
  const bc = tpl.color[0].map((c,i) => c + (tpl.color[1][i] - c) * (rng ? rng.next() : 0.5));
  n.material = new Material({ color: bc, roughness: rou });
  n.userData = { template: tpl, seed };
  scene.root.addChild(n);
  return n;
}

export function rockSDF(rock, pos) {
  const tpl = rock.userData.template;
  const s = rock.scale[0];
  const perlin = createPerlin(rock.userData.seed);
  const lp = [pos[0]/s, pos[1]/s, pos[2]/s];
  const dist = V.len(lp);
  if (dist < 1e-8) return -s;
  const n = [lp[0]/dist, lp[1]/dist, lp[2]/dist];
  const f = tpl.shape.f;
  const d = tpl.shape.d * (perlin.fbm(n[0]*f, n[1]*f, n[2]*f, 5) + perlin.noise(n[0]*f*5, n[1]*f*5, n[2]*f*5) * 0.3);
  return (dist - (1 + d)) * s;
}

export function rockMaterial(rock, pos) {
  const tpl = rock.userData.template;
  const s = rock.scale[0];
  const perlin = createPerlin(rock.userData.seed + 1);
  const lp = [pos[0]/s, pos[1]/s, pos[2]/s];
  const dist = V.len(lp) || 1;
  const n = [lp[0]/dist, lp[1]/dist, lp[2]/dist];
  const u = Math.atan2(n[2], n[0]) / 6.283185 + 0.5;
  const v = Math.acos(Math.max(-1, Math.min(1, n[1]))) / 3.141593;

  const base = proceduralTexture(tpl.texture, [u, v], {}, (x, y) => perlin.noise(x, y, 0));
  const grain = perlin.fbm(u*40, v*40, 0.5, 3) * 0.06;
  const crack = perlin.fbm(u*25, v*25, 1.5, 2) > 0.82 ? -0.08 : 0;
  const lichen = Math.max(0, perlin.fbm(u*6, v*6, 3.7, 3) - 0.55) * 0.12;

  const mm = x => x < 0 ? 0 : x > 1 ? 1 : x;
  const color = [mm(base[0]+grain+crack+lichen), mm(base[1]+grain*0.7+crack*0.5+lichen*0.4), mm(base[2]+grain*0.5+crack*0.3)];
  const roughness = mm(rock.material.roughness + perlin.noise(u*15, v*15, 0.1) * 0.03);

  return { color, roughness };
}

function poissonDisc(w, h, radius, rng) {
  const cell = radius / Math.SQRT2;
  const cols = Math.ceil(w / cell), rows = Math.ceil(h / cell);
  const grid = new Int32Array(cols * rows).fill(-1);
  const points = [];
  const active = [];

  const valid = p => {
    if (p[0] < 0 || p[0] > w || p[1] < 0 || p[1] > h) return false;
    const gx = Math.floor(p[0] / cell), gy = Math.floor(p[1] / cell);
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) {
      const nx = gx + dx, ny = gy + dy;
      if (nx < 0 || nx >= cols || ny < 0 || ny >= rows) continue;
      const gi = grid[nx + ny * cols];
      if (gi >= 0 && (p[0]-points[gi][0])**2 + (p[1]-points[gi][1])**2 < radius*radius) return false;
    }
    return true;
  };

  const first = [rng.next() * w, rng.next() * h];
  points.push(first);
  grid[Math.floor(first[0]/cell) + Math.floor(first[1]/cell)*cols] = 0;
  active.push(0);

  while (active.length) {
    const ai = Math.floor(rng.next() * active.length);
    const p = points[active[ai]];
    let found = false;
    for (let i = 0; i < 30; i++) {
      const a = rng.next() * 6.283185;
      const d = radius + rng.next() * radius;
      const q = [p[0] + Math.cos(a)*d, p[1] + Math.sin(a)*d];
      if (valid(q)) {
        points.push(q);
        grid[Math.floor(q[0]/cell) + Math.floor(q[1]/cell)*cols] = points.length - 1;
        active.push(points.length - 1);
        found = true;
        break;
      }
    }
    if (!found) active.splice(ai, 1);
  }
  return points;
}

export function scatterRocks(scene, count, area, templates, rng) {
  const [w, h] = area;
  const radius = Math.sqrt(w * h / count) * 0.6;
  const speciesList = templates && templates.length ? templates : Object.keys(ROCK_TEMPLATES);
  const pts = poissonDisc(w, h, radius, rng).slice(0, count);
  const rocks = [];

  for (const p of pts) {
    const species = speciesList[Math.floor(rng.next() * speciesList.length)];
    const rock = generateRock(scene, species, { detail: 2, roughness: rng.range(0.4, 0.9), roundness: rng.range(0.3, 0.8) }, rng);
    rock.position = [p[0] - w/2, 0, p[1] - h/2];
    rock.rotation = [0, rng.next() * 6.283185, 0];
    rocks.push(rock);
  }

  return rocks;
}
