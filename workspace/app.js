// vengiance/workspace/app.js — Creator workspace
// Generates self-contained workspace HTML with Three.js r168 + importmap

import { generateViewportJS } from './viewport.js';
import { generatePropertiesJS } from './properties.js';
import { generateNodeEditorJS } from './node-editor.js';
import { generateTimelineJS } from './timeline.js';
import { generateConsoleJS } from './console.js';
import { generateAIPanelJS } from './ai-panel.js';
import { generateGraphEditorJS } from './graph-editor.js';
import { generateDopeSheetJS } from './dope-sheet.js';
import { generateShaderEditorJS } from './shader-editor.js';
import { generateColorGradingJS } from './color-grading.js';
import { generateAudioMixerJS } from './audio-mixer.js';
import { generatePianoRollJS } from './piano-roll.js';
import { generateImageEditorJS } from './image-editor.js';
import { generateVideoSequencerJS } from './video-sequencer.js';
import { generateGeometryNodeEditorJS } from './geometry-node-editor.js';
import { generateParticleEditorJS } from './particle-editor.js';
import { generateSculptPanelJS } from './sculpt-panel.js';
import { generateSpreadsheetJS } from './spreadsheet.js';
import { generateCodeEditorJS } from './code-editor.js';
import { generateUVEditorJS } from './uv-editor.js';
import { generateGameViewJS } from './game-view.js';
import { generateBlueprintEditorJS } from './blueprint-editor.js';
import { generateFileBrowserJS } from './file-browser.js';
import { generateScriptConsoleJS } from './script-console.js';
import { generateMenuJS } from './menu.js';
import { generateScenePresetsJS } from './scene-presets.js';
import { generateRealisticTreeJS } from './realistic-tree.js';
import { generateModeSwitcherJS } from './mode-switcher.js';

const WORKSPACE_JS = `
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PhysicsWorld, RigidBody, Collider, Vec3 } from '/api/vengiance/vendor/vengiance/physics/rigid.js';

window.THREE = THREE;

const state = { scene: new THREE.Scene(), camera: null, renderer: null, composer: null, clock: new THREE.Clock(), objects: [], selected: null, bloomPass: null, animId: null };
const physics = {
  world: new PhysicsWorld(),
  bodies: []
};

const _r = (s) => { let t = s * 1664525 + 1013904223 | 0; return () => { t = t * 1664525 + 1013904223 | 0; return (t >>> 0) / 4294967296; }; };

/* ── Three.js Viewport Core Initialization ── */
function initThreeJSViewport() {
  const c = document.getElementById('vp-canvas');
  const container = document.getElementById('vp');
  if (!c || !container) return;
  const r = container.getBoundingClientRect();
  c.width = r.width; c.height = r.height;
  state.renderer = new THREE.WebGLRenderer({canvas:c, antialias:true});
  state.renderer.setClearColor(0x0a0a0f);
  state.renderer.setPixelRatio(Math.min(devicePixelRatio,2));
  state.renderer.shadowMap.enabled = true;
  state.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  state.renderer.toneMapping = THREE.ACESFilmicToneMapping;
  state.renderer.toneMappingExposure = 1.0;
  state.camera = new THREE.PerspectiveCamera(50, c.width/c.height, 0.1, 10000);
  state.camera.position.set(15, 12, 18);
  state.scene.background = new THREE.Color(0x0a0a0f);

  const hemi = new THREE.HemisphereLight(0xc8a882, 0x3a5a2a, 0.6);
  state.scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffe0b0, 1.2);
  sun.position.set(10, 20, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  state.scene.add(sun);

  const gGeo = new THREE.PlaneGeometry(50, 50);
  const gMat = new THREE.MeshStandardMaterial({color:0x2a3e1a, roughness:0.9});
  const g = new THREE.Mesh(gGeo, gMat);
  g.rotation.x = -Math.PI/2; g.receiveShadow = true;
  state.scene.add(g);
  state.objects.push({mesh:g, name:'Ground', type:'mesh'});

  // Ground physical body
  const groundCollider = new Collider('plane');
  const groundBody = new RigidBody(0, groundCollider, new Vec3(0, 0, 0));
  groundBody.friction = 0.8;
  physics.world.addBody(groundBody);

  try {
    state.composer = new EffectComposer(state.renderer);
    state.composer.addPass(new RenderPass(state.scene, state.camera));
    state.bloomPass = new UnrealBloomPass(new THREE.Vector2(c.width, c.height), 0.3, 0.5, 0.1);
    state.composer.addPass(state.bloomPass);
    state.composer.addPass(new OutputPass());
  } catch(e) { state.composer = null; }

  let phi = 0.6, theta = 0.6, radius = 22, mx = 0, my = 0, dragging = false;
  c.onmousedown = (e) => { dragging = true; mx = e.clientX; my = e.clientY; };
  window.onmousemove = (e) => { if(!dragging) return; theta-=(e.clientX-mx)*0.005; phi=Math.max(0.1,Math.min(1.4,phi+(e.clientY-my)*0.005)); mx=e.clientX; my=e.clientY; };
  window.onmouseup = () => { dragging = false; };
  c.onwheel = (e) => { radius = Math.max(5, Math.min(100, radius+e.deltaY*0.02)); };

  new ResizeObserver(() => {
    const vpr = container.getBoundingClientRect();
    if (vpr.width === 0 || vpr.height === 0) return;
    c.width = vpr.width; c.height = vpr.height;
    state.camera.aspect = c.width / c.height;
    state.camera.updateProjectionMatrix();
    if(state.composer) state.composer.setSize(c.width, c.height);
  }).observe(container);

  let lastTime = performance.now();
  function animate() {
    state.animId = requestAnimationFrame(animate);
    const now = performance.now();
    const dt = Math.min((now - lastTime) / 1000, 0.1);
    lastTime = now;

    // Physics step
    physics.world.step(dt, 2);

    // Sync mesh transforms
    physics.bodies.forEach(({ body, mesh }) => {
      mesh.position.set(body.position.x, body.position.y, body.position.z);
      mesh.quaternion.set(body.rotation.x, body.rotation.y, body.rotation.z, body.rotation.w);
    });

    state.camera.position.x = radius * Math.sin(theta) * Math.cos(phi);
    state.camera.position.y = radius * Math.sin(phi);
    state.camera.position.z = radius * Math.cos(theta) * Math.cos(phi);
    state.camera.lookAt(0, 0, 0);
    const fpsText = document.getElementById('st-info');
    if (fpsText) fpsText.textContent = (1/(state.clock.getDelta()||0.016)).toFixed(0)+' FPS';
    if(state.composer) state.composer.render(); else state.renderer.render(state.scene, state.camera);
  }
  animate();

  document.getElementById('vp-info').textContent = '0 objects';
  document.getElementById('st-scene').textContent = '';
}

function ub() {
  const info = document.getElementById('vp-info');
  const sc = document.getElementById('st-scene');
  if (info) info.textContent = state.objects.length + ' objects';
  if (sc) sc.textContent = state.objects.length + ' objects';
}

function sel(obj) {
  state.selected = obj;
  if(obj && obj.material) {
    const c = obj.material.color || {r:0.8,g:0.6,b:0.4};
    const colEl = document.getElementById('p-color');
    const roughEl = document.getElementById('p-rough');
    const metalEl = document.getElementById('p-metal');
    if (colEl) colEl.value = '#' + new THREE.Color(c.r,c.g,c.b).getHexString();
    if (roughEl) {
      roughEl.value = obj.material.roughness || 0.5;
      document.getElementById('p-rough-v').textContent = (obj.material.roughness||0.5).toFixed(2);
    }
    if (metalEl) {
      metalEl.value = obj.material.metalness || 0;
      document.getElementById('p-metal-v').textContent = (obj.material.metalness||0).toFixed(2);
    }
  }
}

window.updateMat = () => {
  if(!state.selected) return;
  const m = state.selected.material;
  if(m){
    const col = document.getElementById('p-color')?.value;
    const rough = document.getElementById('p-rough')?.value;
    const metal = document.getElementById('p-metal')?.value;
    if(col) m.color.set(col);
    if(rough) {
      m.roughness = +rough;
      const v = document.getElementById('p-rough-v');
      if (v) v.textContent = m.roughness.toFixed(2);
    }
    if(metal) {
      m.metalness = +metal;
      const v = document.getElementById('p-metal-v');
      if (v) v.textContent = m.metalness.toFixed(2);
    }
  }
};

window.updateCam = () => {
  const fovVal = document.getElementById('p-fov')?.value;
  if(fovVal) {
    const v = +fovVal;
    state.camera.fov = v;
    state.camera.updateProjectionMatrix();
    const fv = document.getElementById('p-fov-v');
    if (fv) fv.textContent = v;
  }
};

window.updateBloom = () => {
  const bloomVal = document.getElementById('cg-bloom')?.value;
  if(bloomVal) {
    const v = +bloomVal;
    const bv = document.getElementById('cg-bloom-v');
    if (bv) bv.textContent = v.toFixed(2);
    if(state.bloomPass) state.bloomPass.strength = v;
  }
};

window.showTab = (p,t) => {
  if(p==='viewport') {
    const hud = document.getElementById('vp-hud');
    if (hud) hud.textContent = t.charAt(0).toUpperCase()+t.slice(1)+' View';
  }
};

window.switchTab = (p,t) => {
  const ct = document.getElementById(p);
  if (!ct) return;
  ct.querySelectorAll('button.on').forEach(b => b.classList.remove('on'));
  ct.querySelectorAll('.tab-body').forEach(b => b.style.display = 'none');
  const tb = ct.querySelector('button[onclick*="' + t + '"]');
  if (tb) tb.classList.add('on');
  const bd = document.getElementById(p + '-' + t);
  if (bd) bd.style.display = 'flex';
};

function clearPhysicsAndScene() {
  physics.bodies.forEach(({ body }) => {
    physics.world.removeBody(body);
  });
  physics.bodies = [];

  state.scene.children.filter(c => c.type === 'Mesh' || c.type === 'Group' || c.type === 'Points').forEach(c => {
    if (c.geometry && c.geometry.type === 'PlaneGeometry' && c.geometry.parameters.width === 50) return;
    state.scene.remove(c);
  });

  state.objects = state.objects.filter(obj => obj.name === 'Ground');
  ub();
}

window.addMesh = (type) => {
  const map = {
    box: [new THREE.BoxGeometry(1,1,1), 'Cube'],
    sphere: [new THREE.SphereGeometry(0.8,32,24), 'Sphere'],
    cylinder: [new THREE.CylinderGeometry(0.6,0.6,1.2,24), 'Cylinder'],
    plane: [new THREE.PlaneGeometry(2,2), 'Plane']
  };
  if(!map[type]) return;

  const mesh = new THREE.Mesh(map[type][0], new THREE.MeshStandardMaterial({color:0x88bb88, roughness:0.5}));
  const rng = _r(Date.now());
  const startPos = new Vec3((rng()-0.5)*6, 8 + rng()*4, (rng()-0.5)*6);
  mesh.position.set(startPos.x, startPos.y, startPos.z);
  mesh.castShadow = mesh.receiveShadow = true;
  state.scene.add(mesh);
  state.objects.push({mesh, name:map[type][1], type:'mesh'});

  // Setup rigid body physics
  let colType = type;
  let halfExtents = new Vec3(0.5, 0.5, 0.5);
  if (type === 'cylinder') colType = 'capsule';

  const collider = new Collider(colType, { halfExtents, radius: 0.8, height: 1.2 });
  const body = new RigidBody(1.0, collider, startPos);
  body.restitution = 0.5;
  body.friction = 0.4;
  physics.world.addBody(body);
  physics.bodies.push({ body, mesh });

  ub(); sel(mesh);
};

window.addLight = () => {
  const l = new THREE.PointLight(0xffe0b0, 0.5, 10);
  const rng = _r(Date.now());
  l.position.set((rng()-0.5)*6, 3, (rng()-0.5)*6);
  state.scene.add(l);
  state.objects.push({mesh:l, name:'Light', type:'light'});
  ub();
};

window.addTree = () => {
  const t = new THREE.Mesh(new THREE.CylinderGeometry(0.12,0.18,1.8,6), new THREE.MeshStandardMaterial({color:0x4a3520, roughness:0.9}));
  t.position.y = 0.9; t.castShadow = true;
  const f = new THREE.Mesh(new THREE.ConeGeometry(1.2,1.6,8), new THREE.MeshStandardMaterial({color:0x3a7a2a, roughness:0.8}));
  f.position.y = 1.8; f.castShadow = true;
  const g = new THREE.Group(); g.add(t); g.add(f);
  const rng = _r(Date.now());
  const startPos = new Vec3((rng()-0.5)*8, 5, (rng()-0.5)*8);
  g.position.set(startPos.x, startPos.y, startPos.z);
  state.scene.add(g);
  state.objects.push({mesh:g, name:'Tree', type:'group'});

  // Physics body for tree trunk
  const collider = new Collider('capsule', { radius: 0.18, height: 1.8 });
  const body = new RigidBody(2.5, collider, startPos);
  body.restitution = 0.1;
  body.friction = 0.8;
  physics.world.addBody(body);
  physics.bodies.push({ body, mesh: g });

  ub();
};

window.addGrass = () => {
  const p = new Float32Array(6000);
  for(let i=0; i<2000; i++){
    const a = Math.random()*Math.PI*2, r = Math.random()*5;
    p[i*3] = Math.cos(a)*r; p[i*3+1] = 0; p[i*3+2] = Math.sin(a)*r;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p,3));
  const gp = new THREE.Points(g, new THREE.PointsMaterial({color:0x5a8a3a, size:0.06, transparent:true, opacity:0.8}));
  state.scene.add(gp);
  state.objects.push({mesh:gp, name:'Grass', type:'particles'});
  ub();
};

window.addRock = () => {
  const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.3+Math.random()*0.4), new THREE.MeshStandardMaterial({color:0x666, roughness:0.9}));
  const rng = _r(Date.now());
  const startPos = new Vec3((rng()-0.5)*6, 6, (rng()-0.5)*6);
  r.position.set(startPos.x, startPos.y, startPos.z);
  r.scale.set(1, Math.random()*0.5+0.5, 1);
  r.castShadow = r.receiveShadow = true;
  state.scene.add(r);
  state.objects.push({mesh:r, name:'Rock', type:'mesh'});

  const collider = new Collider('sphere', { radius: 0.5 });
  const body = new RigidBody(1.5, collider, startPos);
  body.restitution = 0.3;
  body.friction = 0.6;
  physics.world.addBody(body);
  physics.bodies.push({ body, mesh: r });

  ub();
};

window.setMat = (t) => {
  if(!state.selected||!state.selected.material) return;
  const m = state.selected.material;
  const map = {
    wood: function(){ m.color.setHex(0x8a5a2a); m.roughness=0.8; m.metalness=0; },
    stone: function(){ m.color.setHex(0x777); m.roughness=0.9; m.metalness=0.1; },
    metal: function(){ m.color.setHex(0x888); m.roughness=0.2; m.metalness=0.8; },
    glass: function(){ m.color.setHex(0x8ac); m.roughness=0.05; m.metalness=0; m.transparent=true; m.opacity=0.6; }
  };
  if(map[t]) map[t]();
  sel(state.selected);
};

window.genForest = () => {
  clearPhysicsAndScene();
  const rng = _r(42);
  for(let i=0; i<12; i++){
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 1.5, 6), new THREE.MeshStandardMaterial({color:0x4a3520, roughness:0.9}));
    t.position.y = 0.75; t.castShadow = true;
    const s = 0.8+rng()*0.6;
    const f = new THREE.Mesh(new THREE.ConeGeometry(s, s*1.3, 7), new THREE.MeshStandardMaterial({color:0x3a7a2a, roughness:0.8}));
    f.position.y = 1.5+s*0.5; f.castShadow = true;
    const g = new THREE.Group(); g.add(t); g.add(f);
    const startPos = new Vec3((rng()-0.5)*14, 5, (rng()-0.5)*14);
    g.position.set(startPos.x, startPos.y, startPos.z);
    state.scene.add(g);
    state.objects.push({mesh:g, name:'Tree', type:'group'});

    const collider = new Collider('capsule', { radius: 0.15, height: 1.5 });
    const body = new RigidBody(2.5, collider, startPos);
    physics.world.addBody(body);
    physics.bodies.push({ body, mesh: g });
  }
  for(let i=0; i<8; i++){
    const r = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2+rng()*0.3), new THREE.MeshStandardMaterial({color:0x666, roughness:0.9}));
    const startPos = new Vec3((rng()-0.5)*14, 4, (rng()-0.5)*14);
    r.position.set(startPos.x, startPos.y, startPos.z);
    r.scale.set(1, rng()*0.5+0.3, 1);
    r.castShadow = r.receiveShadow = true;
    state.scene.add(r);
    state.objects.push({mesh:r, name:'Rock', type:'mesh'});

    const collider = new Collider('sphere', { radius: 0.35 });
    const body = new RigidBody(1.5, collider, startPos);
    physics.world.addBody(body);
    physics.bodies.push({ body, mesh: r });
  }
  const gp = [];
  for(let i=0; i<8000; i++){
    const a = rng()*Math.PI*2, r = rng()*12;
    gp.push(Math.cos(a)*r, 0.01, Math.sin(a)*r);
  }
  const gg = new THREE.BufferGeometry();
  gg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3));
  const gs = new THREE.Points(gg, new THREE.PointsMaterial({color:0x5a8a3a, size:0.05, transparent:true, opacity:0.7}));
  state.scene.add(gs);
  state.objects.push({mesh:gs, name:'Grass', type:'particles'});
  const hud = document.getElementById('vp-hud');
  if (hud) hud.textContent = 'Forest Scene — ' + state.objects.length + ' objects';
  ub();
  state.scene.background = new THREE.Color(0x6a9aca);
};

window.genGame = () => {
  genForest();
  const wm = new THREE.MeshStandardMaterial({color:0x555, roughness:0.7});
  for(let i=0; i<4; i++){
    const w = new THREE.Mesh(new THREE.BoxGeometry(12, 2, 0.2), wm);
    const startPos = new Vec3(i<2?0:(i%2===0?6:-6), 1, i<2?(i===0?-6:6):0);
    w.position.set(startPos.x, startPos.y, startPos.z);
    state.scene.add(w);
    state.objects.push({mesh:w, name:'Wall', type:'mesh'});

    const collider = new Collider('box', { halfExtents: new Vec3(6, 1, 0.1) });
    const body = new RigidBody(0, collider, startPos);
    physics.world.addBody(body);
    physics.bodies.push({ body, mesh: w });
  }
  const cat = new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), new THREE.MeshStandardMaterial({color:0xd70, roughness:0.6}));
  const catPos = new Vec3(2, 0.3, 2);
  cat.position.set(catPos.x, catPos.y, catPos.z); cat.castShadow = true;
  state.scene.add(cat);
  state.objects.push({mesh:cat, name:'Cat', type:'mesh'});

  const catCollider = new Collider('sphere', { radius: 0.3 });
  const catBody = new RigidBody(1.0, catCollider, catPos);
  physics.world.addBody(catBody);
  physics.bodies.push({ body: catBody, mesh: cat });

  const mouse = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8), new THREE.MeshStandardMaterial({color:0x888, roughness:0.7}));
  const mousePos = new Vec3(-2, 0.15, -2);
  mouse.position.set(mousePos.x, mousePos.y, mousePos.z); mouse.castShadow = true;
  state.scene.add(mouse);
  state.objects.push({mesh:mouse, name:'Mouse', type:'mesh'});

  const mouseCollider = new Collider('sphere', { radius: 0.15 });
  const mouseBody = new RigidBody(0.5, mouseCollider, mousePos);
  physics.world.addBody(mouseBody);
  physics.bodies.push({ body: mouseBody, mesh: mouse });

  const hud = document.getElementById('vp-hud');
  if (hud) hud.textContent = 'Cat & Mouse Game Arena';
  ub();
};

window.genShowcase = () => {
  genForest();
  state.scene.background = new THREE.Color(0x7ab8d4);
  const rng = _r(123);
  for(let i=0; i<20; i++){
    const t = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.15, 1.8, 6), new THREE.MeshStandardMaterial({color:0x4a3520, roughness:0.9}));
    t.position.y = 0.9; t.castShadow = true;
    const s = 0.6+rng()*0.8;
    const f = new THREE.Mesh(new THREE.ConeGeometry(s, s*1.5, 7), new THREE.MeshStandardMaterial({color:0x3a8a2a, roughness:0.8}));
    f.position.y = 1.8+s*0.6; f.castShadow = true;
    const g = new THREE.Group(); g.add(t); g.add(f);
    g.position.set((rng()-0.5)*24, 0, (rng()-0.5)*24);
    state.scene.add(g);
    state.objects.push({mesh:g, name:'Tree', type:'group'});
  }
  ub();
  const st = document.getElementById('st-scene');
  if (st) st.textContent = state.objects.length + ' objects | Cinematic Mode';
  const bloomEl = document.getElementById('cg-bloom');
  if (bloomEl) {
    bloomEl.value = '0.6';
    if(state.bloomPass) state.bloomPass.strength = 0.6;
    document.getElementById('cg-bloom-v').textContent = '0.60';
  }
};

window.genCatSound = () => {
  const ac = new (window.AudioContext || window.webkitAudioContext)();
  const sr = ac.sampleRate;
  const len = sr * 2;
  const buf = ac.createBuffer(1, len, sr);
  const d = buf.getChannelData(0);
  for(let i=0; i<len; i++){
    const t = i/sr;
    const freq = 700 - 300*(t/2);
    let amp = t < 0.05 ? t/0.05 : t < 0.3 ? 1 : t < 0.5 ? 1-(t-0.3)/0.2 : 0;
    d[i] = amp * 0.4 * Math.sin(2*Math.PI*(freq+Math.sin(2*Math.PI*6*t)*0.02)*t);
  }
  const src = ac.createBufferSource();
  src.buffer = buf; src.connect(ac.destination);
  src.start();
  const st = document.getElementById('st-scene');
  if (st) st.textContent = 'Playing cat sound...';
  src.onended = () => { if (st) st.textContent = ''; };
};

/* ── Foley Sound Synthesis ── */
async function playFoleySound(type) {
  try {
    const { FoleyGenerator } = await import('/vengiance/audio/synth.js');
    const foley = new FoleyGenerator();
    let samples;
    if (type === 'footstep') {
      samples = foley.generateFootstep({ surface: 'wood' });
    } else if (type === 'wind') {
      samples = foley.generateWind({ duration: 2.0 });
    } else if (type === 'explosion') {
      samples = foley.generateExplosion({ size: 1.0 });
    }
    if (samples && window.VENGIANCE && window.VENGIANCE.playBuffer) {
      window.VENGIANCE.playBuffer(samples, 44100);
    }
  } catch(e) {
    console.error('Foley generation failed:', e);
  }
}
window.playFoleySound = playFoleySound;

/* ── Path Tracer Rendering Integration ── */
async function triggerPathTracerRender() {
  const c = document.getElementById('vp-canvas');
  const container = document.getElementById('vp');
  if (!c || !container) return;

  const sc = document.getElementById('st-scene');
  if (sc) sc.textContent = 'Path tracing scene (16 SPP)...';

  cancelAnimationFrame(state.animId);

  setTimeout(async () => {
    try {
      const { PathTracer } = await import('/vengiance/core/pathtracer.js');
      const tracer = new PathTracer(c.width, c.height);
      tracer.samplesPerPixel = 16;
      
      const camPos = [state.camera.position.x, state.camera.position.y, state.camera.position.z];
      const lookAt = [0, 0, 0];
      
      // Scene SDF bridge
      const getSceneSDF = (p) => {
        let minDist = Infinity;
        state.objects.forEach(obj => {
          if (obj.name === 'Ground') {
            minDist = Math.min(minDist, p[1]);
          } else if (obj.name === 'Sphere') {
            const pos = obj.mesh.position;
            const d = Math.sqrt((p[0]-pos.x)**2 + (p[1]-pos.y)**2 + (p[2]-pos.z)**2) - 0.8;
            minDist = Math.min(minDist, d);
          } else if (obj.name === 'Cube') {
            const pos = obj.mesh.position;
            const dx = Math.abs(p[0]-pos.x) - 0.5;
            const dy = Math.abs(p[1]-pos.y) - 0.5;
            const dz = Math.abs(p[2]-pos.z) - 0.5;
            const d = Math.sqrt(Math.max(0, dx)**2 + Math.max(0, dy)**2 + Math.max(0, dz)**2) + Math.min(0, Math.max(dx, Math.max(dy, dz)));
            minDist = Math.min(minDist, d);
          } else if (obj.name === 'Cylinder') {
            const pos = obj.mesh.position;
            const dX = Math.sqrt((p[0]-pos.x)**2 + (p[2]-pos.z)**2) - 0.6;
            const dY = Math.abs(p[1]-pos.y) - 0.6;
            const d = Math.sqrt(Math.max(0, dX)**2 + Math.max(0, dY)**2) + Math.min(0, Math.max(dX, dY));
            minDist = Math.min(minDist, d);
          }
        });
        return minDist === Infinity ? 1000 : minDist;
      };

      // Scene Material bridge
      const getSceneMaterial = (p) => {
        let minDist = Infinity;
        let nearestMat = { albedo: [0.8, 0.6, 0.4], roughness: 0.5, metallic: 0 };
        state.objects.forEach(obj => {
          let d = Infinity;
          if (obj.name === 'Ground') d = p[1];
          else if (obj.name === 'Sphere') {
            const pos = obj.mesh.position;
            d = Math.sqrt((p[0]-pos.x)**2 + (p[1]-pos.y)**2 + (p[2]-pos.z)**2) - 0.8;
          } else if (obj.name === 'Cube') {
            const pos = obj.mesh.position;
            const dx = Math.abs(p[0]-pos.x) - 0.5;
            const dy = Math.abs(p[1]-pos.y) - 0.5;
            const dz = Math.abs(p[2]-pos.z) - 0.5;
            d = Math.sqrt(Math.max(0, dx)**2 + Math.max(0, dy)**2 + Math.max(0, dz)**2) + Math.min(0, Math.max(dx, Math.max(dy, dz)));
          } else if (obj.name === 'Cylinder') {
            const pos = obj.mesh.position;
            const dX = Math.sqrt((p[0]-pos.x)**2 + (p[2]-pos.z)**2) - 0.6;
            const dY = Math.abs(p[1]-pos.y) - 0.6;
            d = Math.sqrt(Math.max(0, dX)**2 + Math.max(0, dY)**2) + Math.min(0, Math.max(dX, dY));
          }
          if (d < minDist) {
            minDist = d;
            if (obj.mesh && obj.mesh.material) {
              const c = obj.mesh.material.color || {r:0.8,g:0.6,b:0.4};
              nearestMat = {
                albedo: [c.r, c.g, c.b],
                roughness: obj.mesh.material.roughness !== undefined ? obj.mesh.material.roughness : 0.5,
                metallic: obj.mesh.material.metalness !== undefined ? obj.mesh.material.metalness : 0
              };
            }
          }
        });
        return nearestMat;
      };

      const renderResult = tracer.render(getSceneSDF, getSceneMaterial, [], [0.6, 0.8, 0.3], c.width, c.height, state.camera.fov, camPos, lookAt, 16);
      const hdr = renderResult.pixels;
      
      const ctx = c.getContext('2d');
      const imgData = ctx.createImageData(c.width, c.height);
      const data = imgData.data;
      for (let i = 0; i < c.width * c.height; i++) {
        const idx = i * 3;
        const oIdx = i * 4;
        let r = hdr[idx] / (hdr[idx] + 1.0);
        let g = hdr[idx+1] / (hdr[idx+1] + 1.0);
        let b = hdr[idx+2] / (hdr[idx+2] + 1.0);
        data[oIdx] = Math.min(255, Math.max(0, Math.pow(r, 1/2.2) * 255)) | 0;
        data[oIdx+1] = Math.min(255, Math.max(0, Math.pow(g, 1/2.2) * 255)) | 0;
        data[oIdx+2] = Math.min(255, Math.max(0, Math.pow(b, 1/2.2) * 255)) | 0;
        data[oIdx+3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
      if (sc) sc.textContent = 'Path Tracing complete. Click Viewport to resume real-time mode.';
      
      c.onclick = () => {
        c.onclick = null;
        if (sc) sc.textContent = '';
        lastTime = performance.now();
        animate();
      };
    } catch(e) {
      console.error(e);
      if (sc) sc.textContent = 'Path tracing failed: ' + e.message;
      lastTime = performance.now();
      animate();
    }
  }, 100);
}

window.triggerPathTracerRender = triggerPathTracerRender;
window.VENGIANCE_ACTIONS = window.VENGIANCE_ACTIONS || {};
window.VENGIANCE_ACTIONS['render-image'] = triggerPathTracerRender;
window.VENGIANCE_ACTIONS['render-preview'] = triggerPathTracerRender;

/* ── Workspace / Dynamic Grid Dock Management ── */
const WORKSPACE_LAYOUTS = {
  Layout: { columns: '240px 1fr 300px', rows: '1fr', left: 'file-browser', centerTop: 'viewport', centerBottom: 'timeline', right: 'properties' },
  Model: { columns: '200px 1fr 300px', rows: '1fr', left: 'assets', centerTop: 'viewport', right: 'properties' },
  Sculpt: { columns: '220px 1fr 300px', rows: '1fr', left: 'sculpt-panel', centerTop: 'viewport', right: 'properties' },
  Shading: { columns: '240px 1fr 300px', rows: '1fr', left: 'file-browser', centerTop: 'viewport', centerBottom: 'shader-editor', right: 'properties' },
  Animate: { columns: '240px 1fr 300px', rows: '1fr', left: 'dope-sheet', centerTop: 'viewport', centerBottom: 'graph-editor', right: 'properties', bottom: 'timeline' },
  Audio: { columns: '240px 1fr 300px', rows: '1fr', left: 'script-console', centerTop: 'audio-mixer', centerBottom: 'piano-roll', right: 'properties' },
  Video: { columns: '260px 1fr 300px', rows: '1fr', left: 'image-editor', centerTop: 'video-sequencer', centerBottom: 'timeline', right: 'properties' },
  Color: { columns: '1fr 300px', rows: '1fr', centerTop: 'viewport', centerBottom: 'color-grading', right: 'properties' },
  Script: { columns: '240px 1fr 320px', rows: '1fr', left: 'file-browser', centerTop: 'code-editor', centerBottom: 'script-console', right: 'console' },
  Game: { columns: '240px 1fr 300px', rows: '1fr', left: 'file-browser', centerTop: 'game-view', centerBottom: 'console', right: 'properties' },
  Nodes: { columns: '240px 1fr 300px', rows: '1fr', left: 'assets', centerTop: 'viewport', centerBottom: 'geometry-node-editor', right: 'properties' },
  Blueprint: { columns: '240px 1fr 300px', rows: '1fr', left: 'assets', centerTop: 'blueprint-editor', centerBottom: 'console', right: 'properties' }
};

let currentWorkspace = 'Layout';

function switchWorkspace(name) {
  const lay = WORKSPACE_LAYOUTS[name] || WORKSPACE_LAYOUTS.Layout;
  currentWorkspace = name;

  document.querySelectorAll('.ws-btn').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.workspace === name);
  });

  // Empty slots
  const slots = ['left', 'center-top', 'center-bottom', 'right', 'bottom'];
  slots.forEach(slot => {
    const el = document.getElementById('vng-slot-' + slot);
    if (el) {
      while (el.firstChild) {
        document.getElementById('vng-panel-cache').appendChild(el.firstChild);
      }
      el.style.display = 'none';
    }
  });

  const grid = document.getElementById('vng-layout-grid');
  if (grid) {
    grid.style.gridTemplateColumns = lay.columns || '1fr';
    grid.style.gridTemplateRows = lay.rows || '1fr';
  }

  // Handle center slot height partitioning
  const centerBottom = document.getElementById('vng-slot-center-bottom');
  if (centerBottom) {
    centerBottom.style.display = lay.centerBottom ? 'block' : 'none';
  }

  // Mount
  if (lay.left) mountPanel('left', lay.left);
  if (lay.centerTop) mountPanel('center-top', lay.centerTop);
  if (lay.centerBottom) mountPanel('center-bottom', lay.centerBottom);
  if (lay.right) mountPanel('right', lay.right);
  if (lay.bottom) mountPanel('bottom', lay.bottom);

  window.dispatchEvent(new Event('resize'));
  if (window.VENGIANCE && window.VENGIANCE.EventBus) {
    window.VENGIANCE.EventBus.emit('viewport:resize');
  }
}

function mountPanel(slotId, panelId) {
  const slot = document.getElementById('vng-slot-' + slotId);
  const panel = document.getElementById('panel-' + panelId);
  if (slot && panel) {
    slot.appendChild(panel);
    slot.style.display = 'block';
  }
}

function toggleAIDrawer() {
  const drawer = document.getElementById('ai-assistant-drawer');
  if (drawer) {
    drawer.classList.toggle('drawer-open');
    drawer.classList.toggle('drawer-closed');
  }
}

function initLayoutGrid() {
  const workspace = document.querySelector('.vg-workspace');
  if (!workspace) {
    setTimeout(initLayoutGrid, 100);
    return;
  }
  workspace.innerHTML = '';
  const gridHTML = \`
    <div id="vng-layout-grid">
      <div id="vng-slot-left" class="vng-slot"></div>
      <div id="vng-slot-center" class="vng-slot">
        <div id="vng-slot-center-top" class="vng-slot"></div>
        <div id="vng-slot-center-bottom" class="vng-slot"></div>
      </div>
      <div id="vng-slot-right" class="vng-slot"></div>
      <div id="vng-slot-bottom" class="vng-slot"></div>
    </div>
  \`;
  workspace.insertAdjacentHTML('beforeend', gridHTML);
  initAllPanels();
  initWorkspaceSwitcher();
  setTimeout(() => { try { switchWorkspace('Layout'); } catch (e) { /* non-fatal */ } }, 400);
}

function safeInitPanel(panelId, bodyEl, initFn) {
  try {
    initFn(bodyEl);
  } catch(e) {
    console.error('Failed to initialize panel ' + panelId + ':', e);
    bodyEl.innerHTML = '<div style="padding:10px; color:#ff6666;">Error loading panel: ' + e.message + '</div>';
  }
}

function initAllPanels() {
  const cache = document.createElement('div');
  cache.id = 'vng-panel-cache';
  cache.style.display = 'none';
  document.body.appendChild(cache);

  const panels = [
    { id: 'viewport', name: '3D Viewport', init: (el) => {} },
    { id: 'properties', name: 'Properties', init: (el) => { if(window.PropertyInspector) new window.PropertyInspector(el.id); } },
    { id: 'node-editor', name: 'Node Editor', init: (el) => { if(window.createNodeEditor) window.createNodeEditor(el.id); } },
    { id: 'timeline', name: 'Timeline', init: (el) => { if(window.VENGIANCE_Timeline) window.VENGIANCE_Timeline.init(el); } },
    { id: 'console', name: 'Console Log', init: (el) => { if(window.ConsoleLogger) new window.ConsoleLogger({ containerId: el.id }); } },
    { id: 'graph-editor', name: 'Graph Editor', init: (el) => { if(window.VENGIANCE_GraphEditor) window.VENGIANCE_GraphEditor.init(el); } },
    { id: 'dope-sheet', name: 'Dope Sheet', init: (el) => { if(window.VENGIANCE_DopeSheet) window.VENGIANCE_DopeSheet.init(el); } },
    { id: 'shader-editor', name: 'Shader Editor', init: (el) => { if(window.VENGIANCE_ShaderEditor) new window.VENGIANCE_ShaderEditor().init(el); } },
    { id: 'color-grading', name: 'Color Grading', init: (el) => { if(window.VENGIANCE_ColorGrading) new window.VENGIANCE_ColorGrading().init(el); } },
    { id: 'audio-mixer', name: 'Audio Mixer', init: (el) => { if(window.VENGIANCE_AudioMixer) new window.VENGIANCE_AudioMixer().init(el); } },
    { id: 'piano-roll', name: 'Piano Roll / MIDI', init: (el) => { if(window.VENGIANCE_PianoRoll) new window.VENGIANCE_PianoRoll().init(el); } },
    { id: 'image-editor', name: 'Image Editor', init: (el) => { if(window.VENGIANCE_ImageEditor) new window.VENGIANCE_ImageEditor().init(el); } },
    { id: 'video-sequencer', name: 'Video Sequencer', init: (el) => { if(window.VENGIANCE_VideoSequencer) new window.VENGIANCE_VideoSequencer().init(el); } },
    { id: 'geometry-node-editor', name: 'Geometry Nodes', init: (el) => { if(window.VENGIANCE_GeometryNodes) new window.VENGIANCE_GeometryNodes().init(el); } },
    { id: 'particle-editor', name: 'Particle Editor', init: (el) => { if(window.VENGIANCE_ParticleEditor) new window.VENGIANCE_ParticleEditor().init(el); } },
    { id: 'sculpt-panel', name: 'Sculpting Panel', init: (el) => { if(window.VENGIANCE_SculptPanel) new window.VENGIANCE_SculptPanel().init(el); } },
    { id: 'spreadsheet', name: 'Spreadsheet', init: (el) => { if(window.VENGIANCE_Spreadsheet) new window.VENGIANCE_Spreadsheet().init(el); } },
    { id: 'code-editor', name: 'Code Editor', init: (el) => { if(window.VENGIANCE_CodeEditor) new window.VENGIANCE_CodeEditor().init(el); } },
    { id: 'uv-editor', name: 'UV Editor', init: (el) => { if(window.VENGIANCE_UVEditor) new window.VENGIANCE_UVEditor().init(el); } },
    { id: 'game-view', name: 'Game View', init: (el) => { if(window.VENGIANCE_GameView) new window.VENGIANCE_GameView().init(el); } },
    { id: 'blueprint-editor', name: 'Blueprint Logic', init: (el) => { if(window.VENGIANCE_BlueprintEditor) new window.VENGIANCE_BlueprintEditor().init(el); } },
    { id: 'file-browser', name: 'File System', init: (el) => { if(window.VENGIANCE_FileBrowser) new window.VENGIANCE_FileBrowser().init(el); } },
    { id: 'script-console', name: 'Script Console', init: (el) => { if(window.VENGIANCE_ScriptConsole) new window.VENGIANCE_ScriptConsole().init(el); } },
    { id: 'assets', name: 'Assets', init: (el) => {} },
    { id: 'mode-switcher', name: 'Modes (VOID/VOD/VYAN)', init: (el) => { if (window.VENGIANCE_ModeSwitcher) new window.VENGIANCE_ModeSwitcher().init(el); } }
  ];

  panels.forEach(p => {
    const container = document.createElement('div');
    container.className = 'vng-panel';
    container.id = 'panel-' + p.id;
    const hdr = document.createElement('div');
    hdr.className = 'vng-panel-hdr';
    hdr.textContent = p.name;
    container.appendChild(hdr);
    const body = document.createElement('div');
    body.className = 'vng-panel-body';
    body.id = 'vng-body-' + p.id;

    if (p.id === 'viewport') {
      body.id = 'vp';
      body.style.width = '100%'; body.style.height = '100%';
      body.innerHTML = \`
        <canvas id="vp-canvas" style="width:100%; height:100%; display:block;"></canvas>
        <div class="hud" style="position:absolute; top:8px; left:10px; font-size:10px; color:rgba(255,255,255,0.5); pointer-events:none; font-family:monospace; line-height:1.6; text-shadow:0 1px 4px rgba(0,0,0,0.8)">
          <b>VENGIANCE</b><br><span id="vp-hud">Scene View</span>
        </div>
        <div class="info" id="vp-info" style="position:absolute; bottom:8px; left:10px; font-size:9px; color:rgba(255,255,255,0.3); font-family:monospace;">0 objects</div>
      \`;
    } else if (p.id === 'assets') {
      body.id = 'ab';
      body.style.display = 'flex'; body.style.flexDirection = 'column'; body.style.height = '100%';
      body.innerHTML = \`
        <div class="tabs" style="display:flex; height:24px; min-height:24px; gap:1px; background:#222;">
          <button class="on" onclick="switchTab('ab','scene')" style="flex:1; border:none; background:#111118; color:#ffd89a; font-size:10px; cursor:pointer;">Scene</button>
          <button onclick="switchTab('ab','create')" style="flex:1; border:none; background:#111118; color:#666; font-size:10px; cursor:pointer;">Create</button>
          <button onclick="switchTab('ab','materials')" style="flex:1; border:none; background:#111118; color:#666; font-size:10px; cursor:pointer;">Materials</button>
        </div>
        <div id="ab-scene" class="tab-body on" style="display:flex; flex-direction:column; flex:1; overflow-y:auto; padding:4px;"></div>
        <div id="ab-create" class="tab-body" style="display:none; flex-direction:column; flex:1; overflow-y:auto; padding:4px;">
          <div class="item" onclick="addMesh('box')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>▣</span> Cube</div>
          <div class="item" onclick="addMesh('sphere')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>◯</span> Sphere</div>
          <div class="item" onclick="addMesh('cylinder')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>⬡</span> Cylinder</div>
          <div class="item" onclick="addMesh('plane')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>▬</span> Plane</div>
          <div class="item" onclick="addLight()" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>☀</span> Light</div>
          <div class="item" onclick="addTree()" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>🌲</span> Tree</div>
          <div class="item" onclick="addGrass()" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>🌿</span> Grass</div>
          <div class="item" onclick="addRock()" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>🪨</span> Rock</div>
        </div>
        <div id="ab-materials" class="tab-body" style="display:none; flex-direction:column; flex:1; overflow-y:auto; padding:4px;">
          <div class="item" onclick="setMat('wood')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>🪵</span> Wood</div>
          <div class="item" onclick="setMat('stone')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>🪨</span> Stone</div>
          <div class="item" onclick="setMat('metal')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>⚙</span> Metal</div>
          <div class="item" onclick="setMat('glass')" style="padding:4px 6px; margin:2px 0; border-radius:3px; font-size:11px; cursor:pointer; color:#999; display:flex; align-items:center; gap:6px;"><span>🔮</span> Glass</div>
        </div>
      \`;
    }

    container.appendChild(body);
    cache.appendChild(container);
    safeInitPanel(p.id, body, p.init);
  });

  if (window.createAIPanel) {
    try { window.createAIPanel('vengiance-ai-panel'); } catch(e) { console.warn('AI panel init failed:', e.message); }
  }

  initThreeJSViewport();
  if (window.genForest) window.genForest();
}

function initWorkspaceSwitcher() {
  const tb = document.querySelector('.vg-toolbar');
  if (!tb) {
    try { switchWorkspace('Layout'); } catch (e) { /* non-fatal */ }
    setTimeout(initWorkspaceSwitcher, 300);
    return;
  }
  if (tb.querySelector('.vng-ws-switcher')) return;
  const sep = document.createElement('div');
  sep.className = 'vg-toolbar-separator';
  tb.appendChild(sep);

  const switcher = document.createElement('div');
  switcher.className = 'vng-ws-switcher';
  switcher.style.display = 'flex'; switcher.style.gap = '4px'; switcher.style.alignItems = 'center'; switcher.style.marginLeft = '8px';

  const workspaces = ['Layout', 'Model', 'Sculpt', 'Shading', 'Animate', 'Audio', 'Video', 'Color', 'Script', 'Game', 'Nodes', 'Blueprint'];
  workspaces.forEach(ws => {
    const btn = document.createElement('button');
    btn.className = 'ws-btn';
    btn.dataset.workspace = ws;
    btn.textContent = ws;
    btn.onclick = () => switchWorkspace(ws);
    btn.style.background = 'transparent'; btn.style.border = 'none'; btn.style.color = '#778'; btn.style.padding = '2px 8px'; btn.style.fontSize = '11px'; btn.style.fontWeight = '600'; btn.style.cursor = 'pointer'; btn.style.borderRadius = '3px'; btn.style.transition = 'all 0.15s';
    btn.onmouseover = () => { if (!btn.classList.contains('active')) btn.style.color = '#ccc'; };
    btn.onmouseout = () => { if (!btn.classList.contains('active')) btn.style.color = '#778'; };
    switcher.appendChild(btn);
  });
  tb.appendChild(switcher);

  const sep2 = document.createElement('div');
  sep2.className = 'vg-toolbar-separator'; sep2.style.marginLeft = 'auto';
  tb.appendChild(sep2);

  const aiBtn = document.createElement('button');
  aiBtn.className = 'ai-toggle-btn';
  aiBtn.innerHTML = '✨ AI Assistant';
  aiBtn.onclick = toggleAIDrawer;
  aiBtn.style.background = 'rgba(0, 200, 160, 0.15)'; aiBtn.style.border = '1px solid rgba(0, 200, 160, 0.35)'; aiBtn.style.color = '#00c8a0'; aiBtn.style.padding = '3px 10px'; aiBtn.style.fontSize = '11px'; aiBtn.style.fontWeight = '700'; aiBtn.style.cursor = 'pointer'; aiBtn.style.borderRadius = '4px'; aiBtn.style.marginRight = '8px'; aiBtn.style.transition = 'all 0.2s';
  aiBtn.onmouseover = () => { aiBtn.style.background = 'rgba(0, 200, 160, 0.25)'; };
  aiBtn.onmouseout = () => { aiBtn.style.background = 'rgba(0, 200, 160, 0.15)'; };
  tb.appendChild(aiBtn);

  const style = document.createElement('style');
  style.textContent = '.ws-btn.active { color:#66ccff !important; background:rgba(102,204,255,0.1) !important; }';
  document.head.appendChild(style);

  switchWorkspace('Layout');
}

window.toggleAIDrawer = toggleAIDrawer;
window.switchWorkspace = switchWorkspace;

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initLayoutGrid);
} else {
  initLayoutGrid();
}
`;

export function generateWorkspaceHTML(config = {}) {
  const { title = 'VENGIANCE — Creator Workspace', port = 4200 } = config;

  const viewportJS = generateViewportJS();
  const propertiesJS = generatePropertiesJS();
  const nodeEditorJS = generateNodeEditorJS();
  const timelineJS = generateTimelineJS();
  const consoleJS = generateConsoleJS();
  const aiPanelJS = generateAIPanelJS();
  const graphEditorJS = generateGraphEditorJS();
  const dopeSheetJS = generateDopeSheetJS();
  const shaderEditorJS = generateShaderEditorJS();
  const colorGradingJS = generateColorGradingJS();
  const audioMixerJS = generateAudioMixerJS();
  const pianoRollJS = generatePianoRollJS();
  const imageEditorJS = generateImageEditorJS();
  const videoSequencerJS = generateVideoSequencerJS();
  const geometryNodeEditorJS = generateGeometryNodeEditorJS();
  const particleEditorJS = generateParticleEditorJS();
  const sculptPanelJS = generateSculptPanelJS();
  const spreadsheetJS = generateSpreadsheetJS();
  const codeEditorJS = generateCodeEditorJS();
  const uvEditorJS = generateUVEditorJS();
  const gameViewJS = generateGameViewJS();
  const blueprintEditorJS = generateBlueprintEditorJS();
  const fileBrowserJS = generateFileBrowserJS();
  const scriptConsoleJS = generateScriptConsoleJS();
  const menuJS = generateMenuJS();
  const presetsJS = generateScenePresetsJS();
  const treeJS = generateRealisticTreeJS();
  const modeSwitcherJS = generateModeSwitcherJS();

  return `<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1.0">
<title>${title}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Outfit:wght@400;700&display=swap" rel="stylesheet">
<script type="importmap">{"imports":{"three":"/api/vengiance/vendor/three/build/three.module.js","three/addons/":"/api/vengiance/vendor/three/addons/"}}</script>
<script>window.__VENGIANCE_ERRORS=[];window.addEventListener('error',e=>{window.__VENGIANCE_ERRORS.push(e.message+' @ '+e.filename+':'+e.lineno);console.error('[VENGIANCE]',e.message)});window.addEventListener('unhandledrejection',e=>{window.__VENGIANCE_ERRORS.push('promise:'+e.reason);console.error(e.reason)});</script>
<style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{height:100%;overflow:hidden;background:#0a0a0f;color:#ccc;font-family:'Inter',Segoe UI,sans-serif;font-size:13px;user-select:none}
  
  /* Overrides for default menu.js spacing */
  .vg-workspace {
    display: block !important;
    position: absolute !important;
    top: 50px !important;
    bottom: 22px !important;
    left: 0 !important;
    right: 0 !important;
    height: auto !important;
    padding: 3px !important;
    background: #06060a !important;
    overflow: hidden !important;
  }
  
  /* Multi-slot Layout Grid */
  #vng-layout-grid {
    display: grid;
    width: 100%;
    height: 100%;
    gap: 3px;
  }
  
  .vng-slot {
    position: relative;
    overflow: hidden;
    height: 100%;
    border-radius: 4px;
  }
  
  #vng-slot-center {
    display: flex;
    flex-direction: column;
    gap: 3px;
    height: 100%;
  }
  
  .vng-panel {
    display: flex;
    flex-direction: column;
    width: 100%;
    height: 100%;
    background: #11111a;
    border: 1px solid #202030;
    border-radius: 4px;
    overflow: hidden;
  }
  
  .vng-panel-hdr {
    height: 24px;
    background: #151522;
    border-bottom: 1px solid #202030;
    display: flex;
    align-items: center;
    padding: 0 8px;
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    color: #8080a8;
    letter-spacing: 0.5px;
  }
  
  .vng-panel-body {
    flex: 1;
    overflow: auto;
    position: relative;
  }
  
  /* Floating sliding drawer for AI Panel */
  #ai-assistant-drawer {
    position: fixed;
    right: -360px;
    top: 28px;
    bottom: 22px;
    width: 350px;
    background: #12121d;
    border-left: 1px solid #252538;
    z-index: 1000;
    box-shadow: -5px 0 25px rgba(0,0,0,0.6);
    display: flex;
    flex-direction: column;
    transition: right 0.25s cubic-bezier(0.1, 0.9, 0.2, 1);
  }
  
  #ai-assistant-drawer.drawer-open {
    right: 0;
  }
  
  .ai-drawer-hdr {
    height: 30px;
    background: #191928;
    border-bottom: 1px solid #252538;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 10px;
    font-size: 11px;
    font-weight: 700;
    color: #00c8a0;
  }
  
  /* Status Bar styles */
  #st {
    position: fixed;
    bottom: 0;
    left: 0;
    right: 0;
    height: 22px;
    display: flex;
    align-items: center;
    padding: 0 8px;
    gap: 12px;
    background: #08080c;
    border-top: 1px solid #202030;
    font-size: 10px;
    color: #555;
    z-index: 1001;
  }
  
  #st .s { color: #5a8a3a; }
</style>
</head>
<body>
  <!-- Load all 26 panel scripts globally -->
  <script>${viewportJS}</script>
  <script>${propertiesJS}</script>
  <script>${nodeEditorJS}</script>
  <script>${timelineJS}</script>
  <script>${consoleJS}</script>
  <script>${graphEditorJS}</script>
  <script>${dopeSheetJS}</script>
  <script>${shaderEditorJS}</script>
  <script>${colorGradingJS}</script>
  <script>${audioMixerJS}</script>
  <script>${pianoRollJS}</script>
  <script>${imageEditorJS}</script>
  <script>${videoSequencerJS}</script>
  <script>${geometryNodeEditorJS}</script>
  <script>${particleEditorJS}</script>
  <script>${sculptPanelJS}</script>
  <script>${spreadsheetJS}</script>
  <script>${codeEditorJS}</script>
  <script>${uvEditorJS}</script>
  <script>${gameViewJS}</script>
  <script>${modeSwitcherJS}</script>
  <script>${blueprintEditorJS}</script>
  <script>${fileBrowserJS}</script>
  <script>${scriptConsoleJS}</script>
  <script>${presetsJS}</script>
  <script>${treeJS}</script>
  <script>${aiPanelJS}</script>
  <script>${menuJS}</script>

  <!-- Floating sliding drawer for AI Panel -->
  <div id="ai-assistant-drawer" class="drawer-closed">
    <div class="ai-drawer-hdr">
      <span>AI Creative Partner</span>
      <button onclick="toggleAIDrawer()" style="background:transparent; border:none; color:#c8ccd0; cursor:pointer; font-size:14px;">✕</button>
    </div>
    <div id="vengiance-ai-panel" style="width: 100%; height: calc(100% - 30px);"></div>
  </div>

  <div class="vg-workspace"></div>

  <!-- Status Bar -->
  <div id="st"><span class="s">●</span> Engine Ready <span id="st-scene"></span><span style="margin-left:auto" id="st-info">0 FPS</span></div>

  <!-- Main module script -->
  <script type="module">${WORKSPACE_JS}</script>
</body>
</html>`;
}