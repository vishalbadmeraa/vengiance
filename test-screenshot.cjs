// VENGIANCE Terminal Screenshot using Three.js + Node OffscreenCanvas
const THREE = require('three');
const { GLTFLoader } = require('three/examples/jsm/loaders/GLTFLoader.js');
const { OrbitControls } = require('three/examples/jsm/controls/OrbitControls.js');
const fs = require('fs');
const path = require('path');

async function main() {
  console.log('Creating OffscreenCanvas...');
  const { createCanvas } = require('canvas') || {};
  
  // Use canvas package if available, otherwise try OffscreenCanvas
  let canvas;
  try {
    const { createCanvas: cc } = require('canvas');
    canvas = cc(1280, 720);
    console.log('Using node-canvas');
  } catch(e) {
    // Node 19+ has OffscreenCanvas
    const { OffscreenCanvas } = globalThis;
    if (OffscreenCanvas) {
      canvas = new OffscreenCanvas(1280, 720);
      console.log('Using OffscreenCanvas');
    } else {
      console.error('No canvas available. Install: npm install canvas');
      process.exit(1);
    }
  }

  const renderer = new THREE.WebGLRenderer({
    canvas: canvas,
    antialias: true,
    preserveDrawingBuffer: true
  });
  renderer.setSize(1280, 720);
  renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x87CEEB);
  scene.fog = new THREE.FogExp2(0x87CEEB, 0.008);

  const camera = new THREE.PerspectiveCamera(50, 1280/720, 0.1, 200);
  camera.position.set(8, 6, 10);
  camera.lookAt(0, 0, 0);

  // Lights
  const hemi = new THREE.HemisphereLight(0x87CEEB, 0x3a5a2a, 0.8);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xFFEEDD, 2.2);
  sun.position.set(8, 12, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0x445566, 0.4));

  // Ground plane
  const groundGeo = new THREE.PlaneGeometry(30, 30);
  groundGeo.rotateX(-Math.PI/2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x3a6a2a,
    roughness: 0.9,
    metalness: 0.0
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.receiveShadow = true;
  scene.add(ground);

  // Grid helper
  const grid = new THREE.GridHelper(30, 30, 0x88aacc, 0x445566);
  grid.position.y = 0.01;
  scene.add(grid);

  // Simple trees (cone + cylinder)
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x8B5E3C, roughness: 0.9 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2d7a2d, roughness: 0.8 });
  
  function makeTree(x, z) {
    const g = new THREE.Group();
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.5, 6), trunkMat);
    trunk.position.y = 0.75;
    trunk.castShadow = true;
    g.add(trunk);
    const crown = new THREE.Mesh(new THREE.ConeGeometry(0.8, 1.2, 7), leafMat);
    crown.position.y = 1.8;
    crown.castShadow = true;
    g.add(crown);
    g.position.set(x, 0, z);
    return g;
  }

  for (let i = 0; i < 20; i++) {
    const x = (Math.random() - 0.5) * 22;
    const z = (Math.random() - 0.5) * 22;
    if (Math.abs(x) < 2 && Math.abs(z) < 2) continue;
    scene.add(makeTree(x, z));
  }

  // Wooden house (if GLTF available)
  try {
    const loader = new GLTFLoader();
    const gltf = await new Promise((resolve, reject) => {
      const p = 'C:\\Users\\OM\\Desktop\\Website\\vritta-site\\vengiance\\assets\\models\\woodenhouse.glb';
      if (!fs.existsSync(p)) { reject('File not found'); return; }
      loader.load(p, resolve, undefined, reject);
    });
    const house = gltf.scene;
    house.position.set(0, 0, 0);
    house.scale.set(1, 1, 1);
    house.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
    scene.add(house);
    console.log('Wooden house loaded!');
  } catch(e) {
    console.log('House model not loaded:', e.message || e);
    // Placeholder cube at center
    const cube = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 1.5, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xcc8844, roughness: 0.7 })
    );
    cube.position.set(0, 0.75, 0);
    cube.castShadow = true;
    scene.add(cube);
  }

  // Render
  renderer.render(scene, camera);
  
  // Extract image data
  const gl = renderer.getContext();
  const pixels = new Uint8Array(1280 * 720 * 4);
  gl.readPixels(0, 0, 1280, 720, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

  // Flip Y
  const flipped = Buffer.alloc(1280 * 720 * 4);
  for (let y = 0; y < 720; y++) {
    for (let x = 0; x < 1280; x++) {
      const src = (y * 1280 + x) * 4;
      const dst = ((719 - y) * 1280 + x) * 4;
      flipped[dst] = pixels[src];
      flipped[dst+1] = pixels[src+1];
      flipped[dst+2] = pixels[src+2];
      flipped[dst+3] = 255;
    }
  }

  // Save as PPM (no dependencies)
  const ppm = Buffer.concat([
    Buffer.from('P6\n1280 720\n255\n'),
    Buffer.from(flipped.filter((_, i) => i % 4 !== 3)) // strip alpha
  ]);
  fs.writeFileSync('vengiance/test-screenshot.ppm', ppm);
  console.log('Saved: test-screenshot.ppm (convert to PNG manually)');

  // Try to convert to PNG using built-in methods
  const outDir = 'vengiance/test-output-30';
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir);
  const outfile = path.join(outDir, 'screenshot-househd.png');
  
  // Try using generate.js FrameBuffer to write PNG
  try {
    const { generate } = require('./vengiance/generate.js');
    const { FrameBuffer } = require('./vengiance/generate.js');
    // Use the FrameBuffer's toPNG if available
    const fb = new FrameBuffer(1280, 720);
    fb.clear(60, 80, 100);
    // Copy pixels to framebuffer
    for (let y = 0; y < 720; y++) {
      for (let x = 0; x < 1280; x++) {
        const src = (y * 1280 + x) * 4;
        fb.data[src] = pixels[src];     // R
        fb.data[src+1] = pixels[src+1]; // G
        fb.data[src+2] = pixels[src+2]; // B
        fb.data[src+3] = 255;           // A
      }
    }
    const png = fb.toPNG();
    if (png) {
      fs.writeFileSync('vengiance/test-screenshot-househd.png', png);
      console.log('Saved: vengiance/test-screenshot-househd.png (' + png.length + ' bytes)');
    }
  } catch(e) {
    console.log('PNG save fallback needed:', e.message);
  }

  renderer.dispose();
  console.log('Done!');
}

main().catch(console.error);
