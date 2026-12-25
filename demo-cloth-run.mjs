// demo-cloth-run.mjs — minimal cloth (E3 PBD) wiring demo via engine.js
// Usage: node demo-cloth-run.mjs [demo-cloth.json]
// Does NOT touch terrain/sky/water/tree code paths except additive cloth overlay.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const configPath = process.argv[2] || path.join(__dirname, 'demo-cloth.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf-8'));
const { VengianceEngine } = await import('./engine.js');

const seed = config.seed ?? 42;
const W = config.render?.width ?? 480;
const H = config.render?.height ?? 270;

const engine = new VengianceEngine({ seed });
await engine.initialize({ seed });
engine.createDefaultScene(seed);

// Baseline: render terrain/sky/water/tree pipeline WITHOUT cloth (regression check)
const fbBase = engine.renderFrame(W, H, { seed });
let baseChecksum = 0;
for (let i = 0; i < fbBase.data.length; i += 997) baseChecksum = (baseChecksum + fbBase.data[i]) >>> 0;

// Wire cloth (E3) — the only new system
const c = config.cloth;
const t0 = performance.now();
engine.addCloth({
  widthSegs: c.widthSegs, heightSegs: c.heightSegs,
  width: c.width, height: c.height,
  origin: c.origin, pinned: c.pinned, mass: c.mass,
  gravity: c.gravity, windStrength: c.windStrength,
  windDirection: c.windDirection, windVariation: c.windVariation,
  solverIterations: c.solverIterations, damping: c.damping,
});
const before = engine.getClothState();
engine.stepCloth(c.dt ?? 1 / 60, c.steps ?? 120);
const simMs = performance.now() - t0;
const after = engine.getClothState();

// Render WITH cloth overlay (same pipeline + additive overlay)
const fbCloth = engine.renderFrame(W, H, { seed });
let clothChecksum = 0, clothPixels = 0;
for (let i = 0; i < fbCloth.data.length; i += 4) {
  clothChecksum = (clothChecksum + fbCloth.data[i] + fbCloth.data[i + 1] * 2 + fbCloth.data[i + 2] * 3) >>> 0;
}
// Count pixels that differ from baseline → proves overlay drew without breaking base
let diffPixels = 0;
for (let i = 0; i < fbCloth.data.length; i += 4) {
  if (fbCloth.data[i] !== fbBase.data[i] || fbCloth.data[i + 1] !== fbBase.data[i + 1] || fbCloth.data[i + 2] !== fbBase.data[i + 2]) diffPixels++;
}

// Save PNG via engine's own exporter (same path as terrain pipeline)
const png = engine.renderToImage(W, H, 'png', { seed });
const outPng = path.join(__dirname, 'demo-cloth.png');
fs.writeFileSync(outPng, png);

// Also verify cloth:false path returns baseline-identical frame (pipeline untouched)
const fbNoCloth = engine.renderFrame(W, H, { seed, cloth: false });
let identicalToBase = fbNoCloth.data.length === fbBase.data.length;
if (identicalToBase) {
  for (let i = 0; i < fbNoCloth.data.length; i += 997) {
    if (fbNoCloth.data[i] !== fbBase.data[i]) { identicalToBase = false; break; }
  }
}

const summary = engine.getSceneSummary(seed);
const output = {
  wired: 'cloth-pbd E3 via VENGIANCE_Cloth + VengianceEngine.addCloth/stepCloth/renderFrame overlay',
  config: configPath,
  seed, width: W, height: H,
  particles: after.particleCount,
  structuralConstraints: after.structuralConstraints,
  shearConstraints: after.shearConstraints,
  bendConstraints: after.bendConstraints,
  pinnedCount: after.pinnedCount,
  yBefore: { min: before.minY, max: before.maxY },
  yAfter: { min: after.minY, max: after.maxY },
  droopAfter: after.droop,
  sagged: after.minY < before.minY,
  simMs: +simMs.toFixed(2),
  baseChecksum, clothChecksum, diffPixels,
  clothOverlayVisible: diffPixels > 100,
  clothOptOutIdenticalToBaseline: identicalToBase,
  sceneSummary: { hasCloth: summary.hasCloth, cloth: summary.cloth, nodeCounts: summary.nodeCounts },
  samplePositions: after.sample,
  png: 'demo-cloth.png',
  pngBytes: png.length,
};
fs.writeFileSync(path.join(__dirname, 'demo-cloth-output.json'), JSON.stringify(output, null, 2));
console.log(JSON.stringify(output, null, 2));
if (!output.sagged) { console.error('FAIL: cloth did not sag under gravity'); process.exitCode = 1; }
if (!output.clothOverlayVisible) { console.error('FAIL: cloth overlay not visible'); process.exitCode = 1; }
if (!output.clothOptOutIdenticalToBaseline) { console.error('FAIL: cloth:false did not restore baseline'); process.exitCode = 1; }
