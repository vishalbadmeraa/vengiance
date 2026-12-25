// VENGIANCE → Three.js adapter v4 — Photorealistic UHD

export function generatePreviewHTML(config, opts = {}) {
  const c = JSON.stringify(config);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>VENGIANCE — ${config.name || 'Scene'}</title>
<style>
*{margin:0;padding:0;box-sizing:border-box}
body{overflow:hidden;background:#000;font-family:'Segoe UI',sans-serif}
canvas{display:block}
#hud{position:fixed;top:12px;left:12px;color:rgba(255,255,255,0.85);font-size:11px;pointer-events:none;z-index:10;line-height:1.7;text-shadow:0 1px 6px rgba(0,0,0,0.9)}
#hud b{color:#ffd89a}
#ctrl{position:fixed;bottom:12px;left:50%;transform:translateX(-50%);display:flex;gap:14px;background:rgba(0,0,0,0.55);padding:10px 18px;border-radius:10px;backdrop-filter:blur(12px);z-index:10;border:1px solid rgba(255,200,100,0.1)}
#ctrl label{color:rgba(255,220,160,0.65);font-size:10px}
#ctrl input[type=range]{width:70px;accent-color:#daa}
#ctrl button{background:rgba(218,170,100,0.12);border:1px solid rgba(218,170,100,0.25);color:rgba(255,220,160,0.8);padding:4px 12px;cursor:pointer;border-radius:5px;font-size:11px}
</style>
</head>
<body>
<div id="hud">
  <b>VENGIANCE</b><br>
  <span id="i-blades">0 blades</span> | <span id="i-trees">0 trees</span><br>
  <span id="i-time">12:00</span> | <span id="i-fps">0 FPS</span>
</div>
<div id="ctrl">
  <label>Grass <input type="range" id="sl-d" min="5000" max="120000" value="50000"></label>
  <label>Wind <input type="range" id="sl-w" min="0" max="3" value="0.8" step="0.05"></label>
  <label>Time <input type="range" id="sl-t" min="5" max="20" value="17" step="0.1"></label>
  <label>Bloom <input type="range" id="sl-bl" min="0" max="2" value="0.6" step="0.05"></label>
  <button id="btn-reset">Reset</button>
</div>
<script type="importmap">
{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.168.0/build/three.module.js","three/addons/":"https://cdn.jsdelivr.net/npm/three@0.168.0/examples/jsm/"}}
</script>
<script type="module" nonce="${Date.now()}">
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const CONFIG = ${c};
let scene, cam, ren, composer, field = null, sunLight, time = 0, fpsCount = 0, fpsTime = 0;
let sunDir = new THREE.Vector3(0.4, 0.6, 0.3).normalize();

function RNG(s) { this.t = s * 1664525 + 1013904223 | 0; }
RNG.prototype.next = function () { this.t = this.t * 1664525 + 1013904223 | 0; return ((this.t >>> 0) / 4294967296); };

class Perlin {
  constructor(seed) {
    const r = new RNG(seed), p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) { const j = r.next() * (i + 1) | 0; const t = p[i]; p[i] = p[j]; p[j] = t; }
    this.p = new Uint8Array(512); for (let i = 0; i < 512; i++) this.p[i] = p[i & 255];
  }
  n(x, y, z) {
    const P = this.p, X = Math.floor(x) & 255, Y = Math.floor(y) & 255, Z = Math.floor(z) & 255;
    x -= Math.floor(x); y -= Math.floor(y); z -= Math.floor(z);
    const u = x * x * x * (x * (x * 6 - 15) + 10), v = y * y * y * (y * (y * 6 - 15) + 10), w = z * z * z * (z * (z * 6 - 15) + 10);
    const A = P[X] + Y, AA = P[A] + Z, AB = P[A + 1] + Z, B = P[X + 1] + Y, BA = P[B] + Z, BB = P[B + 1] + Z;
    const l = (a, b, t) => a + t * (b - a);
    const g = (h, x, y, z) => { const v = h & 15; return ((v & 1) ? -(v < 8 ? x : y) : (v < 8 ? x : y)) + ((v & 2) ? -(v < 4 ? y : (v == 12 || v == 14 ? x : z)) : (v < 4 ? y : (v == 12 || v == 14 ? x : z))); };
    return l(l(l(g(P[AA], x, y, z), g(P[BA], x - 1, y, z), u), l(g(P[AB], x, y - 1, z), g(P[BB], x - 1, y - 1, z), u), v),
      l(l(g(P[AA + 1], x, y, z - 1), g(P[BA + 1], x - 1, y, z - 1), u), l(g(P[AB + 1], x, y - 1, z - 1), g(P[BB + 1], x - 1, y - 1, z - 1), u), v), w);
  }
  fbm(x, y, z, o) {
    o = o || 3; let v = 0, a = 1, m = 0;
    for (let i = 0; i < o; i++) { v += a * this.n(x, y, z); m += a; a *= .5; x *= 2; y *= 2; z *= 2; }
    return v / m;
  }
}

const _P = new Perlin(777);
function getHeight(x, z) {
  return _P.fbm(x * .12, 0, z * .12, 5) * .8 + _P.fbm(x * .3, 0, z * .3, 3) * .3 + _P.n(x * .6, 0, z * .6) * .1;
}

function mkCanvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

// --- TEXTURES ---

function mkGroundTex() {
  const c = mkCanvas(1024, 1024), ctx = c.getContext('2d');
  const r = new RNG(333);
  ctx.fillStyle = '#5a6e2a'; ctx.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 80000; i++) {
    const x = r.next() * 1024, y = r.next() * 1024;
    const golden = r.next() > 0.4;
    let g, rb, b;
    if (golden) {
      g = Math.floor(80 + r.next() * 60);
      rb = Math.floor(120 + r.next() * 80);
      b = Math.floor(30 + r.next() * 30);
    } else {
      g = Math.floor(50 + r.next() * 70);
      rb = Math.floor(40 + r.next() * 40);
      b = Math.floor(15 + r.next() * 20);
    }
    ctx.fillStyle = 'rgb(' + rb + ',' + g + ',' + b + ')';
    ctx.fillRect(x, y, 1 + r.next() * 2, 1 + r.next() * 3);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function mkBarkTex() {
  const c = mkCanvas(256, 512), ctx = c.getContext('2d');
  const r = new RNG(444);
  ctx.fillStyle = '#2a1a0a'; ctx.fillRect(0, 0, 256, 512);
  for (let y = 0; y < 512; y += 2) {
    for (let x = 0; x < 256; x += 2) {
      const grain = Math.sin(y * 0.1 + r.next() * 2) * 0.3 + 0.7;
      const v = Math.floor((30 + r.next() * 50) * grain);
      const crack = r.next() > 0.97;
      if (crack) {
        ctx.fillStyle = 'rgb(' + (v - 10) + ',' + (v - 15) + ',' + Math.floor(v * 0.2) + ')';
      } else {
        ctx.fillStyle = 'rgb(' + (v + 20) + ',' + v + ',' + Math.floor(v * 0.3) + ')';
      }
      ctx.fillRect(x, y, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
}

function mkNeedleTex() {
  const c = mkCanvas(512, 512), ctx = c.getContext('2d');
  const r = new RNG(666);
  ctx.fillStyle = 'rgba(0,0,0,0)'; ctx.clearRect(0, 0, 512, 512);
  for (let i = 0; i < 60000; i++) {
    const x = r.next() * 512, y = r.next() * 512;
    const len = 3 + r.next() * 10, angle = r.next() * 6.28;
    const dark = r.next() > 0.5;
    const green = dark ? Math.floor(30 + r.next() * 60) : Math.floor(60 + r.next() * 90);
    const red = dark ? Math.floor(10 + r.next() * 15) : Math.floor(20 + r.next() * 30);
    ctx.strokeStyle = 'rgba(' + red + ',' + green + ',' + (5 + r.next() * 12 | 0) + ',' + (0.5 + r.next() * 0.5) + ')';
    ctx.lineWidth = 0.4 + r.next() * 1.2;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; return tex;
}

let _barkTex = null, _needleTex = null;
function getBarkTex() { if (!_barkTex) _barkTex = mkBarkTex(); return _barkTex; }
function getNeedleTex() { if (!_needleTex) _needleTex = mkNeedleTex(); return _needleTex; }

// --- GROUND ---

function mkGround() {
  const sz = (CONFIG.terrain || {}).width || 80;
  const geo = new THREE.PlaneGeometry(sz, sz, 200, 200);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = getHeight(x, z);
    pos.setY(i, h);
    const nh = (h + 2) / 4;
    const variation = _P.fbm(x * .5, 0, z * .5, 2) * .5 + .5;
    cols[i * 3] = .32 + nh * .08 + variation * .15;
    cols[i * 3 + 1] = .38 + nh * .1 + variation * .08;
    cols[i * 3 + 2] = .12 + nh * .03 + variation * .03;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  geo.computeVertexNormals();
  const tex = mkGroundTex();
  tex.repeat.set(sz / 8, sz / 8);
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    map: tex, vertexColors: true, roughness: .92, metalness: 0.01,
    aoMapIntensity: 1.5
  }));
  m.receiveShadow = true;
  return m;
}

// --- TREES (layered pine with visible trunk) ---

function mkTreeProc(x, z, seed, scale) {
  const R = new RNG(seed);
  const g = new THREE.Group();
  const s = scale || (0.8 + R.next() * 0.6);
  const tH = (5 + R.next() * 7) * s;
  const tR = (.08 + R.next() * .12) * s;
  g.position.set(x, getHeight(x, z), z);

  const bark = getBarkTex(); bark.repeat.set(1, 3);
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(tR * .25, tR * 1.1, tH, 10, 8),
    new THREE.MeshStandardMaterial({ map: bark, roughness: .95, metalness: 0, color: 0x5a3a1a })
  );
  trunk.position.y = tH / 2; trunk.castShadow = true; trunk.receiveShadow = true;
  g.add(trunk);

  const needle = getNeedleTex();
  const layers = 6 + Math.floor(R.next() * 3);
  for (let i = 0; i < layers; i++) {
    const ly = tH * .28 + i * tH * .12;
    const lr = (1 - i / layers) * 2.8 * s + R.next() * .3 * s;
    const lh = tH * .18;
    const dark = R.next() > 0.4;
    const gc = dark ? .18 + R.next() * .1 : .28 + R.next() * .12;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(lr, lh, 9, 4),
      new THREE.MeshStandardMaterial({
        map: needle,
        color: new THREE.Color(.06 + R.next() * .04, gc, .04 + R.next() * .02),
        roughness: .85, side: THREE.DoubleSide
      })
    );
    cone.position.y = ly; cone.castShadow = true; cone.receiveShadow = true;
    g.add(cone);
  }

  scene.add(g); return g;
}

// --- ROCKS ---

function mkRock(x, z, seed) {
  const R = new RNG(seed);
  const sz = .3 + R.next() * 1.2;
  const geo = new THREE.DodecahedronGeometry(sz, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
    const noise = _P.fbm(px * 3, py * 3, pz * 3, 2) * .3;
    pos.setX(i, px + noise * (R.next() - .5));
    pos.setY(i, py * .6 + noise);
    pos.setZ(i, pz + noise * (R.next() - .5));
  }
  geo.computeVertexNormals();
  const gray = .25 + R.next() * .2;
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: new THREE.Color(gray, gray * .95, gray * .88),
    roughness: .92, metalness: .02
  }));
  m.position.set(x, getHeight(x, z) - .1, z);
  m.rotation.set(R.next() * .5, R.next() * 6.28, R.next() * .3);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
}

// --- GRASS (instanced blades, golden tones) ---

const BSEGS = 8, BW = 0.025;
function bladeGeo() {
  const v = [], u = [], ix = [];
  for (let i = 0; i <= BSEGS; i++) {
    const t = i / BSEGS, w = BW * (1 - t) * (1 - t);
    v.push(-w, t, 0, w, t, 0); u.push(0, t, 1, t);
    if (i < BSEGS) { const b = i * 2; ix.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  }
  return { v: new Float32Array(v), u: new Float32Array(u), ix: new Uint32Array(ix) };
}
const BG = bladeGeo();

const gVS = [
  'attribute float aS,aP,aB;attribute vec3 aC;',
  'uniform float uT,uW,uH;',
  'varying vec3 vC;varying float vAO,vF;',
  'void main(){',
  'float t=position.y,h=aS*uH;',
  'float w1=sin(aP+uT*.5+position.x*1.5);',
  'float w2=sin(aP*.7+uT*.3-position.z*1.2)*.5;',
  'float w=(w1*.5+w2*.5)*uW;',
  'float b=w*t*t*t;',
  'vec3 pos=position;pos.y*=h;pos.x+=b;pos.z+=b*.3;',
  'vC=aC*mix(.5,1.2,t);vAO=mix(.2,1.,pow(t,.5));',
  'vec4 mv=modelViewMatrix*vec4(pos,1.);gl_Position=projectionMatrix*mv;vF=1.-exp(-dot(mv.xyz,mv.xyz)*.003);}'
].join('\\n');

const gFS = [
  'precision highp float;varying vec3 vC;varying float vAO,vF;',
  'uniform vec3 uSD;',
  'void main(){',
  'vec3 L=normalize(uSD);',
  'float df=clamp(dot(normalize(vec3(0,1,0)),L)*.5+.5,0.,1.);',
  'vec3 skyCol=vec3(.55,.65,.82);',
  'vec3 c=vC*(skyCol*.25+vec3(1.,.92,.75)*df*.75);',
  'c*=mix(.3,1.,vAO);c=mix(c,vec3(.18,.2,.28),vF*.4);',
  'c=pow(c,vec3(1./2.2));',
  'gl_FragColor=vec4(c,1.);}'
].join('\\n');

function mkGrass(N, bh, w) {
  const P = new Perlin(42), R = new RNG(42);
  const iPos = new Float32Array(N * 3), iS = new Float32Array(N), iP = new Float32Array(N), iB = new Float32Array(N), iC = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const x = (R.next() - .5) * 50, z = (R.next() - .5) * 50;
    const y = getHeight(x, z);
    iPos[i * 3] = x; iPos[i * 3 + 1] = y; iPos[i * 3 + 2] = z;
    iS[i] = .3 + R.next() * .5;
    iP[i] = R.next() * 6.28; iB[i] = (R.next() - .5) * .5;
    const gold = P.fbm(x * .08, 0, z * .08, 2) * .5 + .5;
    const dry = R.next() > 0.35;
    if (dry) {
      iC[i * 3] = .55 + gold * .25;
      iC[i * 3 + 1] = .5 + R.next() * .2;
      iC[i * 3 + 2] = .1 + gold * .05;
    } else {
      iC[i * 3] = .25 + R.next() * .15;
      iC[i * 3 + 1] = .45 + R.next() * .2;
      iC[i * 3 + 2] = .08;
    }
  }
  const vPB = (BSEGS + 1) * 2, tV = N * vPB, tI = N * BSEGS * 6;
  const pos = new Float32Array(tV * 3), uv = new Float32Array(tV * 2), ix = new Uint32Array(tI);
  const aS = new Float32Array(tV), aP = new Float32Array(tV), aB = new Float32Array(tV), aC = new Float32Array(tV * 3);
  for (let i = 0; i < N; i++) {
    const vo = i * vPB * 3, uo = i * vPB * 2, ii = i * BSEGS * 6;
    for (let v = 0; v < vPB; v++) {
      pos[vo + v * 3] = BG.v[v * 3] + iPos[i * 3]; pos[vo + v * 3 + 1] = BG.v[v * 3 + 1] * iS[i] + iPos[i * 3 + 1]; pos[vo + v * 3 + 2] = BG.v[v * 3 + 2] + iPos[i * 3 + 2];
      uv[uo + v * 2] = BG.u[v * 2]; uv[uo + v * 2 + 1] = BG.u[v * 2 + 1];
      aS[i * vPB + v] = iS[i]; aP[i * vPB + v] = iP[i]; aB[i * vPB + v] = iB[i];
      aC[(i * vPB + v) * 3] = iC[i * 3]; aC[(i * vPB + v) * 3 + 1] = iC[i * 3 + 1]; aC[(i * vPB + v) * 3 + 2] = iC[i * 3 + 2];
    }
    for (let j = 0; j < BSEGS * 6; j++) ii + j < ix.length ? (ix[ii + j] = BG.ix[j] + i * vPB) : 0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setAttribute('aS', new THREE.BufferAttribute(aS, 1));
  geo.setAttribute('aP', new THREE.BufferAttribute(aP, 1));
  geo.setAttribute('aB', new THREE.BufferAttribute(aB, 1));
  geo.setAttribute('aC', new THREE.BufferAttribute(aC, 3));
  geo.setIndex(new THREE.BufferAttribute(ix, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uW: { value: w }, uH: { value: bh }, uSD: { value: sunDir.clone() } },
    vertexShader: gVS, fragmentShader: gFS, side: THREE.DoubleSide
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  scene.add(mesh);
  return { mesh, mat, update(t, ww) { mat.uniforms.uT.value = t; mat.uniforms.uW.value = ww; mat.uniforms.uSD.value.copy(sunDir); } };
}

// --- SKY (warm gradient + cloud layer) ---

const skyVS = 'varying vec3 d;varying vec2 vUv;void main(){d=position;vUv=uv;vec4 p=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=p.xyww;}';
const skyFS = [
  'precision highp float;varying vec3 d;varying vec2 vUv;uniform vec3 uSD;uniform float uTime;',
  'float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}',
  'float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}',
  'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<5;i++){v+=a*noise(p);p*=2.;a*=.5;}return v;}',
  'void main(){',
  'vec3 n=normalize(d);float h=n.y;',
  'vec3 zen=vec3(.28,.48,.82),hor=vec3(.62,.72,.88);',
  'vec3 c=mix(hor,zen,clamp(pow(max(h,0.),.5),0.,1.));',
  'float sd=max(dot(n,normalize(uSD)),0.);',
  'c+=vec3(1.,.92,.78)*(pow(sd,128.)*4.0+pow(sd,16.)*.8);',
  'vec2 cuv=n.xz/(.1+abs(n.y))*1.5;',
  'float cloud=fbm(cuv+uTime*.01);',
  'cloud=smoothstep(.35,.75,cloud)*smoothstep(0.,.3,h);',
  'vec3 cloudCol=mix(vec3(1.,.98,.95),vec3(.85,.88,.92),pow(1.-sd,3.));',
  'cloudCol+=vec3(1.,.92,.78)*pow(sd,20.)*.6;',
  'c=mix(c,cloudCol,cloud*.7);',
  'c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);c=clamp(c,0.,1.);c=pow(c,vec3(1./2.2));',
  'gl_FragColor=vec4(c,1.);}'
].join('\\n');

// --- VIGNETTE + COLOR GRADING ---

const vignetteFS = [
  'precision highp float;uniform sampler2D tDiffuse;uniform float uTime;varying vec2 vUv;',
  'void main(){',
  'vec4 c=texture2D(tDiffuse,vUv);',
  'vec2 uv=vUv;',
  'float vig=1.-.35*length((uv-.5)*1.6);',
  'c.rgb*=vig;',
  'c.rgb=vec3(c.r*.95+c.g*.03+c.b*.02,c.r*.02+c.g*.93+c.b*.05,c.r*.04+c.g*.03+c.b*.93);',
  'c.rgb=vec3(pow(c.r,1.05),pow(c.g,1.0),pow(c.b,.95));',
  'c.rgb=mix(c.rgb,vec3(dot(c.rgb,vec3(.299,.587,.114))),-.15);',
  'c.rgb=pow(c.rgb,vec3(1./2.2));',
  'gl_FragColor=c;}'
].join('\\n');

// --- CLOUD BILLBOARDS ---

function mkClouds() {
  const group = new THREE.Group();
  const canvas = mkCanvas(256, 128), ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(128, 64, 10, 128, 64, 100);
  gradient.addColorStop(0, 'rgba(255,255,255,0.7)');
  gradient.addColorStop(.5, 'rgba(255,255,255,0.3)');
  gradient.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 256, 128);
  const tex = new THREE.CanvasTexture(canvas);
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, opacity: .6, depthWrite: false });
  const R = new RNG(999);
  for (let i = 0; i < 25; i++) {
    const sprite = new THREE.Sprite(mat.clone());
    const dist = 60 + R.next() * 80;
    const angle = R.next() * 6.28;
    sprite.position.set(Math.cos(angle) * dist, 30 + R.next() * 30, Math.sin(angle) * dist);
    sprite.scale.set(15 + R.next() * 25, 5 + R.next() * 8, 1);
    sprite.material.opacity = .3 + R.next() * .35;
    sprite.material.rotation = R.next() * Math.PI;
    group.add(sprite);
  }
  scene.add(group);
  return group;
}

// --- GLTF LOADER ---

const _modelCache = {};
function loadModel(url, x, z, scale) {
  const th = getHeight(x, z);
  if (_modelCache[url]) {
    const cl = _modelCache[url].scene.clone();
    cl.position.set(x, th, z); cl.scale.setScalar(scale);
    cl.rotation.y = Math.random() * 6.28;
    cl.traverse(ch => { if (ch.isMesh) { ch.castShadow = true; ch.receiveShadow = true; } });
    scene.add(cl); return;
  }
  import('three/addons/loaders/GLTFLoader.js').then(({ GLTFLoader }) => {
    new GLTFLoader().load(url, gltf => {
      _modelCache[url] = gltf;
      const cl = gltf.scene.clone();
      cl.position.set(x, th, z); cl.scale.setScalar(scale);
      cl.rotation.y = Math.random() * 6.28;
      cl.traverse(ch => { if (ch.isMesh) { ch.castShadow = true; ch.receiveShadow = true; } });
      scene.add(cl);
    }, undefined, () => mkTreeProc(x, z, 42 + Math.floor(x * 100 + z)));
  });
}

// --- INIT ---

function init() {
  scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0xc8b8a0, 0.005);
  cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, .1, 600);

  ren = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  ren.setSize(innerWidth, innerHeight); ren.setPixelRatio(Math.min(devicePixelRatio, 2));
  ren.toneMapping = THREE.ACESFilmicToneMapping; ren.toneMappingExposure = 1.0;
  ren.shadowMap.enabled = true; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.prepend(ren.domElement);

  // Post-processing
  composer = new EffectComposer(ren);
  composer.addPass(new RenderPass(scene, cam));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.4, 0.85);
  composer.addPass(bloomPass);
  const fxaaPass = new ShaderPass(FXAAShader);
  fxaaPass.uniforms['resolution'].value.set(1 / innerWidth, 1 / innerHeight);
  composer.addPass(fxaaPass);
  const vignettePass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uTime: { value: 0 } },
    vertexShader: 'varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: vignetteFS
  });
  composer.addPass(vignettePass);
  composer.addPass(new OutputPass());

  // Camera orbit
  let theta = Math.PI * .3, phi = 1.0, radius = 22;
  const tgt = new THREE.Vector3(0, 1.5, 0);
  let drag = false, px, py;
  ren.domElement.onmousedown = e => { drag = true; px = e.clientX; py = e.clientY; };
  ren.domElement.onmousemove = e => { if (!drag) return; theta -= (e.clientX - px) * .003; phi = Math.max(.1, Math.min(1.5, phi - (e.clientY - py) * .003)); px = e.clientX; py = e.clientY; };
  ren.domElement.onmouseup = ren.domElement.onmouseleave = () => { drag = false; };
  ren.domElement.onwheel = e => { radius = Math.max(3, Math.min(80, radius + e.deltaY * .005)); e.preventDefault(); };
  function updateCam() {
    cam.position.set(tgt.x + radius * Math.sin(phi) * Math.sin(theta), tgt.y + radius * Math.cos(phi), tgt.z + radius * Math.sin(phi) * Math.cos(theta));
    cam.lookAt(tgt);
  }
  updateCam();

  // Sky sphere
  const skyG = new THREE.SphereGeometry(250, 48, 48);
  const skyM = new THREE.ShaderMaterial({
    uniforms: { uSD: { value: sunDir.clone() }, uTime: { value: 0 } },
    vertexShader: skyVS, fragmentShader: skyFS, side: THREE.BackSide, depthWrite: false
  });
  scene.add(new THREE.Mesh(skyG, skyM));

  // Ground
  scene.add(mkGround());

  // Lighting — warm golden hour
  scene.add(new THREE.HemisphereLight(0xc8a882, 0x3a5a2a, 0.7));
  sunLight = new THREE.DirectionalLight(0xffe0b0, 3.0);
  sunLight.position.set(10, 15, 6); sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(4096, 4096);
  sunLight.shadow.camera.near = .5; sunLight.shadow.camera.far = 80;
  sunLight.shadow.camera.left = -35; sunLight.shadow.camera.right = 35;
  sunLight.shadow.camera.top = 35; sunLight.shadow.camera.bottom = -35;
  sunLight.shadow.bias = -.0003;
  scene.add(sunLight);
  scene.add(new THREE.AmbientLight(0x556677, 0.5));
  const fillLight = new THREE.DirectionalLight(0x8899bb, 0.4);
  fillLight.position.set(-8, 10, -6); scene.add(fillLight);

  // House + GLTF trees
  loadModel('/assets/models/woodenhouse.glb', 0, 0, 1.0);
  const tR = new RNG(42);
  for (let i = 0; i < 20; i++) {
    const a = tR.next() * 6.28, d = 10 + tR.next() * 30;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < 4 && Math.abs(z) < 4) continue;
    loadModel('/assets/models/pine_sapling_small/model.gltf', x, z, 0.7 + tR.next() * 0.3);
  }

  // Procedural trees (ring around scene)
  const treePositions = [];
  for (let i = 0; i < 50; i++) {
    const a = (i / 50) * 6.28 + (new RNG(i)).next() * .3;
    const d = 15 + (new RNG(i + 100)).next() * 25;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.abs(x) < 5 && Math.abs(z) < 5) continue;
    treePositions.push([x, z]);
  }
  for (let i = 0; i < treePositions.length; i++) {
    mkTreeProc(treePositions[i][0], treePositions[i][1], i * 7 + 10);
  }

  // Rocks
  for (let i = 0; i < 30; i++) {
    const R = new RNG(i + 500);
    const x = (R.next() - .5) * 40, z = (R.next() - .5) * 40;
    if (Math.abs(x) < 3 && Math.abs(z) < 3) continue;
    mkRock(x, z, i + 500);
  }

  // Clouds
  mkClouds();

  // Grass
  field = mkGrass(50000, .8, 1);
  document.getElementById('i-blades').textContent = '50,000 blades';
  document.getElementById('i-trees').textContent = (20 + treePositions.length) + ' trees';

  document.getElementById('btn-reset').addEventListener('click', () => {
    theta = Math.PI * .3; phi = 1.0; radius = 22; tgt.set(0, 1.5, 0); updateCam();
  });

  // Animation loop
  const animate = () => {
    requestAnimationFrame(animate);
    time += .016;
    const tod = +document.getElementById('sl-t').value;
    const w = +document.getElementById('sl-w').value;
    const bloomVal = +document.getElementById('sl-bl').value;

    fpsCount++;
    if (time - fpsTime > 1) { document.getElementById('i-fps').textContent = fpsCount + ' FPS'; fpsCount = 0; fpsTime = time; }
    const hr = tod | 0, mn = ((tod % 1) * 60) | 0;
    document.getElementById('i-time').textContent = (hr < 10 ? '0' : '') + hr + ':' + (mn < 10 ? '0' : '') + mn;

    const sunAngle = ((tod - 6) / 12) * Math.PI;
    const sx = Math.cos(sunAngle) * .7, sy = Math.sin(sunAngle);
    sunLight.position.set(sx * 14, sy * 14, 6);
    sunLight.intensity = Math.max(0, sy) * 3.0;
    sunLight.color.setRGB(1, .78 + sy * .17, .55 + sy * .3);
    sunDir.set(sx, Math.max(sy, .05), .3).normalize();
    skyM.uniforms.uSD.value.copy(sunDir);
    skyM.uniforms.uTime.value = time;
    bloomPass.strength = bloomVal;

    if (field) field.update(time, w);
    updateCam();
    composer.render();
  };
  animate();

  document.getElementById('sl-d').addEventListener('input', () => {
    const count = +document.getElementById('sl-d').value;
    if (field) { scene.remove(field.mesh); field.mesh.geometry.dispose(); field.mesh.material.dispose(); }
    field = mkGrass(count, .8, 1);
    document.getElementById('i-blades').textContent = count.toLocaleString() + ' blades';
  });

  window.addEventListener('resize', () => {
    const w = innerWidth, h = innerHeight;
    cam.aspect = w / h; cam.updateProjectionMatrix();
    ren.setSize(w, h); composer.setSize(w, h);
    fxaaPass.uniforms['resolution'].value.set(1 / w, 1 / h);
  });
}
init();
})();
</script>
</body>
</html>`;
}
