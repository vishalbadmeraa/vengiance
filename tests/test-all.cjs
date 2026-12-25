// VENGIANCE Automated Test Suite
// Tests server, assets, HTML features, WebGL, and generates report

const http = require('http');
const fs = require('fs');
const path = require('path');
const { execSync, spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const REPORT_FILE = path.join(__dirname, 'test-report.md');
const PORT = 3001;
const BASE = `http://localhost:${PORT}`;

let report = [];
let pass = 0, fail = 0, warn = 0;

function log(msg) { console.log(msg); report.push(msg); }
function ok(msg) { pass++; log(`  PASS | ${msg}`); }
function fail_(msg) { fail++; log(`  FAIL | ${msg}`); }
function warn_(msg) { warn++; log(`  WARN | ${msg}`); }
function section(msg) { log(`\n## ${msg}\n`); }
function info(msg) { log(`  INFO | ${msg}`); }

function fetch(url) {
  return new Promise((resolve, reject) => {
    http.get(url, res => {
      let data = '';
      res.on('data', c => data += c);
      res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body: data }));
    }).on('error', reject);
  });
}

function fileExists(p) { return fs.existsSync(p); }
function fileSize(p) { try { return fs.statSync(p).size; } catch { return 0; } }

async function main() {
  report.push('# VENGIANCE Test Report');
  report.push(`Date: ${new Date().toISOString()}\n`);

  // ─── 1. FILE SYSTEM CHECK ────────────────────────────────────
  section('1. Core Files');
  
  const coreFiles = [
    ['cli.js', 'CLI server'],
    ['generate.js', 'Generation pipeline'],
    ['engine.js', 'Engine core'],
    ['render/three-adapter.js', 'Three.js adapter'],
    ['demo-forest-v2.json', 'Demo config'],
    ['core/math.js', 'Math utilities'],
    ['core/renderer.js', 'Renderer (WebGPU)'],
    ['core/postprocess.js', 'Post-processing'],
    ['core/shaders.js', 'GLSL shaders'],
    ['assets/materials.js', 'PBR materials'],
    ['assets/terrain.js', 'Terrain generator'],
    ['assets/trees.js', 'Tree generator'],
    ['assets/grass.js', 'Grass generator'],
    ['assets/rocks.js', 'Rock generator'],
    ['audio/engine.js', 'Audio engine'],
    ['physics/rigid.js', 'Physics'],
  ];

  for (const [f, desc] of coreFiles) {
    const fp = path.join(ROOT, f);
    if (fileExists(fp)) {
      const sz = fileSize(fp);
      ok(`${desc} (${f}) — ${(sz/1024).toFixed(1)}KB`);
    } else {
      fail_(`${desc} (${f}) — MISSING`);
    }
  }

  section('1b. 3D Assets');
  const assets = [
    ['assets/models/woodenhouse.glb', 'House model'],
    ['assets/models/pine_sapling_small/model.gltf', 'Pine tree GLTF'],
    ['assets/models/pine_sapling_small/bark_diff.jpg', 'Bark diffuse texture'],
    ['assets/models/pine_sapling_small/bark_nor.jpg', 'Bark normal texture'],
    ['assets/models/pine_sapling_small/bark_arm.jpg', 'Bark ARM texture'],
    ['assets/models/pine_sapling_small/twig_diff.jpg', 'Needle/twig diffuse texture'],
    ['assets/models/pine_sapling_small/twig_nor.jpg', 'Needle/twig normal texture'],
    ['assets/models/pine_sapling_small/twig_arm.jpg', 'Needle/twig ARM texture'],
    ['assets/models/pine_sapling_small/model.bin', 'Model binary data'],
  ];
  for (const [f, desc] of assets) {
    const fp = path.join(ROOT, f);
    if (fileExists(fp)) ok(`${desc} — ${(fileSize(fp)/1024).toFixed(1)}KB`);
    else fail_(`${desc} — MISSING`);
  }

  section('1c. Custom Textures');
  const textures = [
    ['assets/textures/grass_diff.png', 'Grass diffuse'],
    ['assets/textures/grass_norm.png', 'Grass normal'],
    ['assets/textures/grass_rough.png', 'Grass roughness'],
    ['assets/textures/bark_diff.png', 'Bark diffuse (custom)'],
    ['assets/textures/bark_norm.png', 'Bark normal (custom)'],
    ['assets/textures/bark_rough.png', 'Bark roughness (custom)'],
    ['assets/textures/rock_diff.png', 'Rock diffuse'],
    ['assets/textures/rock_norm.png', 'Rock normal'],
    ['assets/textures/rock_rough.png', 'Rock roughness'],
  ];
  for (const [f, desc] of assets) {
    const fp = path.join(ROOT, f);
    if (fileExists(fp)) ok(`${desc} — ${(fileSize(fp)/1024).toFixed(1)}KB`);
    else warn_(`${desc} — not found (procedural fallback)`);
  }

  // ─── 2. SERVER START + RESPONSE ─────────────────────────────
  section('2. Server');
  
  let serverProc;
  let serverStarted = false;
  try {
    serverProc = spawn(process.execPath, ['cli.js', 'preview', 'demo-forest-v2.json', String(PORT)], {
      cwd: ROOT,
      stdio: 'pipe',
      shell: false
    });
    let serverOutput = '';
    serverProc.stdout.on('data', d => serverOutput += d.toString());
    serverProc.stderr.on('data', d => serverOutput += d.toString());
    
    await new Promise(r => setTimeout(r, 4000));
    info(`Server output: ${serverOutput.trim().substring(0, 200).replace(/\n/g, ' | ')}`);
    
    // Check if server actually started by testing connection
    try {
      const testRes = await fetch(BASE);
      serverStarted = testRes.status === 200;
    } catch { serverStarted = false; }
    
    if (!serverStarted) {
      fail_('Server failed to start on port ' + PORT);
    }
  } catch (e) {
    fail_(`Server failed to start: ${e.message}`);
  }

  // Test HTTP response
  let html = '';
  try {
    const res = await fetch(BASE);
    if (res.status === 200) ok(`HTTP 200 from ${BASE}`);
    else fail_(`HTTP ${res.status}`);
    
    html = res.body;
    info(`HTML length: ${html.length} chars`);
    
    // Check cache headers
    const cc = res.headers['cache-control'] || '';
    if (cc.includes('no-cache') || cc.includes('no-store')) ok('Cache-Control: no-cache set');
    else warn_('Cache-Control: no-cache-header missing');

  } catch (e) {
    fail_(`Server not responding: ${e.message}`);
    // Write report and exit
    fs.writeFileSync(REPORT_FILE, report.join('\n'));
    console.log(`\nReport: ${REPORT_FILE}`);
    process.exit(1);
  }

  // ─── 3. HTML CONTENT CHECK ──────────────────────────────────
  section('3. HTML Structure');
  
  const htmlChecks = [
    ['<!DOCTYPE html>', 'DOCTYPE declaration'],
    ['<title>VENGIANCE', 'Title tag'],
    ['#hud', 'HUD overlay div'],
    ['#ctrl', 'Control panel div'],
    ['sl-d', 'Grass density slider'],
    ['sl-w', 'Wind speed slider'],
    ['sl-t', 'Time of day slider'],
    ['sl-bl', 'Bloom intensity slider'],
    ['btn-reset', 'Reset button'],
  ];
  for (const [needle, desc] of htmlChecks) {
    if (html.includes(needle)) ok(`HTML has ${desc}`);
    else fail_(`HTML missing ${desc}`);
  }

  // ─── 4. THREE.JS + ADDONS ───────────────────────────────────
  section('4. Three.js & Post-Processing');
  
  const jsChecks = [
    ['importmap', 'Import map for ES modules'],
    ['three@0.168', 'Three.js r168 (modern)'],
    ['EffectComposer', 'Post-processing composer'],
    ['RenderPass', 'Render pass'],
    ['UnrealBloomPass', 'Bloom pass'],
    ['FXAAShader', 'FXAA anti-aliasing'],
    ['OutputPass', 'Output pass (tone mapping)'],
    ['ShaderPass', 'Custom shader pass'],
    ['ACESFilmicToneMapping', 'ACES tone mapping'],
    ['PCFSoftShadowMap', 'Soft shadow maps'],
    ['shadowMap.enabled', 'Shadows enabled'],
    ['4096', '4K shadow maps'],
  ];
  for (const [needle, desc] of jsChecks) {
    if (html.includes(needle)) ok(`Has ${desc}`);
    else fail_(`Missing ${desc}`);
  }

  // ─── 5. SCENE FEATURES ──────────────────────────────────────
  section('5. Scene Features');
  
  const sceneChecks = [
    ['mkGround', 'Ground generation'],
    ['mkTreeProc', 'Procedural trees'],
    ['mkRock', 'Rock generation'],
    ['mkGrass', 'Grass instancing'],
    ['mkClouds', 'Volumetric clouds (sprite)'],
    ['mkCanvas', 'Canvas texture generation'],
    ['mkGroundTex', 'Ground texture'],
    ['mkBarkTex', 'Bark texture (procedural)'],
    ['mkNeedleTex', 'Needle texture (procedural)'],
    ['getHeight', 'Terrain height function'],
    ['Perlin', 'Perlin noise'],
    ['fbm', 'Fractal brownian motion'],
    ['loadModel', 'GLTF model loading'],
    ['woodenhouse.glb', 'House model reference'],
    ['pine_sapling_small', 'Pine tree model reference'],
    ['DodecahedronGeometry', 'Rock geometry'],
    ['ConeGeometry', 'Tree cone geometry'],
    ['CylinderGeometry', 'Tree trunk geometry'],
    ['SphereGeometry', 'Sky sphere'],
    ['PlaneGeometry', 'Ground plane'],
  ];
  for (const [needle, desc] of sceneChecks) {
    if (html.includes(needle)) ok(`${desc} present`);
    else fail_(`${desc} MISSING`);
  }

  // ─── 6. SHADER FEATURES ─────────────────────────────────────
  section('6. Shaders & Effects');
  
  const shaderChecks = [
    ['uSD', 'Sun direction uniform'],
    ['uTime', 'Time uniform'],
    ['uW', 'Wind uniform'],
    ['uH', 'Height uniform'],
    ['pow(sd,128.)', 'Sun disc (high specular)'],
    ['pow(sd,16.)', 'Sun glow halo'],
    ['fbm(cuv', 'Cloud noise (fBm)'],
    ['smoothstep(.35,.75,cloud)', 'Cloud density threshold'],
    ['cloudCol', 'Cloud coloring'],
    ['vAO', 'Vertex ambient occlusion'],
    ['vF', 'Distance fog'],
    ['tDiffuse', 'Post-process input texture'],
    ['tDiffuse', 'Vignette post-process'],
    ['vig=', 'Vignette calculation'],
    ['mix(c.rgb,vec3(dot', 'Desaturation/saturation control'],
  ];
  for (const [needle, desc] of shaderChecks) {
    if (html.includes(needle)) ok(`${desc}`);
    else warn_(`${desc} — not found in shader code`);
  }

  // ─── 7. LIGHTING ────────────────────────────────────────────
  section('7. Lighting System');
  
  const lightChecks = [
    ['HemisphereLight', 'Hemisphere (sky/ground) light'],
    ['DirectionalLight', 'Directional (sun) light'],
    ['AmbientLight', 'Ambient light'],
    ['0xffe0b0', 'Warm sun color'],
    ['0xc8a882', 'Warm hemisphere sky color'],
    ['0x3a5a2a', 'Hemisphere ground color'],
    ['castShadow', 'Shadow casting'],
    ['receiveShadow', 'Shadow receiving'],
    ['shadow.mapSize.set(4096', '4K shadow resolution'],
  ];
  for (const [needle, desc] of lightChecks) {
    if (html.includes(needle)) ok(`${desc}`);
    else warn_(`${desc}`);
  }

  // ─── 8. CAMERA & CONTROLS ───────────────────────────────────
  section('8. Camera & Controls');
  
  const camChecks = [
    ['PerspectiveCamera', 'Perspective camera'],
    ['FogExp2', 'Exponential fog'],
    ['onmousedown', 'Mouse drag orbit'],
    ['onwheel', 'Scroll zoom'],
    ['theta', 'Camera orbit angle'],
    ['phi', 'Camera polar angle'],
    ['radius', 'Camera distance'],
    ['cam.lookAt', 'Camera look-at'],
  ];
  for (const [needle, desc] of camChecks) {
    if (html.includes(needle)) ok(`${desc}`);
    else warn_(`${desc}`);
  }

  // ─── 9. GRASS SHADER DETAILS ────────────────────────────────
  section('9. Grass Shader');
  
  const grassChecks = [
    ['aS', 'Instance scale attribute'],
    ['aP', 'Instance phase attribute'],
    ['aB', 'Instance bend attribute'],
    ['aC', 'Instance color attribute'],
    ['sin(aP+uT', 'Wind animation (sin)'],
    ['sin(aP*.7', 'Wind secondary wave'],
    ['pos.y*=h', 'Height scaling'],
    ['pos.x+=b', 'Wind bend offset'],
    ['mix(.5,1.2,t)', 'Height-based brightness'],
    ['mix(.2,1.,pow(t,.5))', 'AO at blade base'],
    ['vec3(1.,.92,.75)', 'Golden sun tint on grass'],
    ['DoubleSide', 'Double-sided grass'],
  ];
  for (const [needle, desc] of grassChecks) {
    if (html.includes(needle)) ok(`${desc}`);
    else warn_(`${desc}`);
  }

  // ─── 10. COLOR GRADING ──────────────────────────────────────
  section('10. Color Grading');
  
  const gradingChecks = [
    ['vig=', 'Vignette intensity'],
    ['.35*length', 'Vignette radius'],
    ['c.r*.95+c.g*.03', 'Red channel tint'],
    ['c.r*.02+c.g*.93', 'Green channel tint'],
    ['c.r*.04+c.g*.03+c.b*.93', 'Blue channel boost'],
    ['pow(c.r,1.05)', 'Contrast (lift red)'],
    ['pow(c.b,.95)', 'Contrast (crush blue)'],
    ['dot(c.rgb,vec3(.299,.587,.114))', 'Luminance calculation'],
    ['c.rgb=mix(c.rgb,vec3(dot', 'Saturation adjustment'],
  ];
  for (const [needle, desc] of gradingChecks) {
    if (html.includes(needle)) ok(`${desc}`);
    else warn_(`${desc}`);
  }

  // ─── 11. ASSET SERVING ──────────────────────────────────────
  section('11. Asset Serving');
  
  const assetUrls = [
    '/assets/models/woodenhouse.glb',
    '/assets/models/pine_sapling_small/model.gltf',
  ];
  for (const url of assetUrls) {
    try {
      const res = await fetch(`${BASE}${url}`);
      if (res.status === 200) ok(`${url} — ${res.body.length} bytes`);
      else fail_(`${url} — HTTP ${res.status}`);
    } catch (e) {
      fail_(`${url} — ${e.message}`);
    }
  }

  // ─── 12. CONFIG ANALYSIS ────────────────────────────────────
  section('12. Demo Config');
  
  try {
    const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'demo-forest-v2.json'), 'utf8'));
    info(`Name: ${cfg.name}`);
    info(`Seed: ${cfg.seed}`);
    info(`Terrain: ${cfg.terrain?.width}x${cfg.terrain?.depth}`);
    info(`Trees: ${cfg.trees?.length} species groups`);
    for (const t of (cfg.trees || [])) {
      info(`  - ${t.species}: ${t.count} trees in area`);
    }
    info(`Grass: ${cfg.grass?.count} blades (${cfg.grass?.species})`);
    info(`Rocks: ${cfg.rocks?.count} rocks`);
    info(`Water: ${cfg.water?.type} at [${cfg.water?.position}]`);
    info(`Particles: ${cfg.particles?.type} (${cfg.particles?.count})`);
    info(`Fog density: ${cfg.fog?.density}`);
    info(`Render: ${cfg.render?.width}x${cfg.render?.height}`);
    
    ok('Config parsed successfully');
  } catch (e) {
    fail_(`Config parse error: ${e.message}`);
  }

  // ─── 13. ENGINE MODULES (Node.js) ───────────────────────────
  section('13. Engine Modules (require test)');
  
  const moduleTests = [
    ['core/math.js', ['Vec3', 'V', 'clamp', 'lerp', 'mix', 'smoothstep', 'Perlin', 'noise2D', 'noise3D', 'fbm']],
    ['core/postprocess.js', ['SSAOPass', 'BloomPass', 'ColorGradingPass', 'PostProcessStack']],
    ['core/shaders.js', ['GodRaysShader', 'VolumetricFogShader', 'SkyShader', 'GrassShader', 'WaterShader']],
    ['assets/materials.js', ['PhysicalMaterial', 'MaterialDef']],
  ];

  for (const [mod, exports] of moduleTests) {
    const fp = path.join(ROOT, mod);
    if (!fileExists(fp)) { fail_(`${mod} not found`); continue; }
    
    try {
      // Dynamic import
      const modPath = 'file:///' + fp.replace(/\\/g, '/');
      const m = await import(modPath);
      let found = 0, missing = [];
      for (const exp of exports) {
        if (m[exp]) found++;
        else missing.push(exp);
      }
      if (missing.length === 0) ok(`${mod}: all ${found} exports found`);
      else warn_(`${mod}: ${found}/${exports.length} exports (${missing.join(', ')} missing)`);
    } catch (e) {
      fail_(`${mod}: ${e.message.substring(0, 120)}`);
    }
  }

  // ─── 14. THREE-ADAPTER EXPORTS ──────────────────────────────
  section('14. Three-Adapter');
  
  const ta = fs.readFileSync(path.join(ROOT, 'render/three-adapter.js'), 'utf8');
  if (ta.includes('export function generatePreviewHTML')) ok('generatePreviewHTML exported');
  else fail_('generatePreviewHTML not exported');
  
  const features = [
    ['EffectComposer', 'Post-processing'],
    ['UnrealBloomPass', 'Bloom'],
    ['FXAAShader', 'FXAA'],
    ['OutputPass', 'Tone mapping output'],
    ['mkClouds', 'Cloud generation'],
    ['mkRock', 'Rock generation'],
    ['mkGrass', 'Grass with wind'],
    ['mkTreeProc', 'Procedural trees'],
    ['loadModel', 'GLTF loading'],
    ['mkGround', 'Terrain mesh'],
  ];
  for (const [needle, desc] of features) {
    if (ta.includes(needle)) ok(`Three-adapter: ${desc}`);
    else fail_(`Three-adapter missing: ${desc}`);
  }

  // ─── 15. PERFORMANCE CHECKS ─────────────────────────────────
  section('15. Performance');
  
  const perfChecks = [
    ['frustumCulled', 'Grass frustum culling control'],
    ['receiveShadow', 'Shadow receiving'],
    ['shadow.bias', 'Shadow bias (reduces acne)'],
    ['devicePixelRatio', 'Pixel ratio capped'],
    ['FogExp2', 'Warm fog for depth'],
    ['4096', '4K shadow maps (high quality)'],
    ['PCFSoftShadowMap', 'Soft shadow maps'],
  ];
  for (const [needle, desc] of perfChecks) {
    if (html.includes(needle)) ok(`Perf: ${desc}`);
    else warn_(`Perf: ${desc} — not found`);
  }

  // ─── SUMMARY ────────────────────────────────────────────────
  section('SUMMARY');
  log(`| Metric | Count |`);
  log(`|--------|-------|`);
  log(`| PASS | ${pass} |`);
  log(`| FAIL | ${fail} |`);
  log(`| WARN | ${warn} |`);
  log(`| TOTAL | ${pass + fail + warn} |`);
  
  const score = Math.round((pass / (pass + fail + warn)) * 100);
  log(`\n**Health Score: ${score}%**\n`);

  if (fail === 0) log('All critical checks passed!');
  else log(`${fail} critical issues need attention.`);

  // ─── WRITE REPORT ───────────────────────────────────────────
  fs.writeFileSync(REPORT_FILE, report.join('\n'));
  console.log(`\n\nReport saved: ${REPORT_FILE}`);

  // Kill server
  if (serverProc) {
    try { serverProc.kill('SIGTERM'); } catch {}
    setTimeout(() => { try { serverProc.kill('SIGKILL'); } catch {} }, 2000);
  }
}

main().catch(e => {
  console.error('Test crashed:', e);
  report.push(`\nCRASH: ${e.message}`);
  fs.writeFileSync(REPORT_FILE, report.join('\n'));
  process.exit(1);
});
