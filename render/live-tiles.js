// live-tiles.js — Blender-style box-by-box live preview for the render pipeline.
// Runs alongside prompt-video.js: it coarse-renders EVERY frame of the same
// scene in shuffled tile order (via RayMarchRenderer.renderTiled) and writes a
// partial PNG per tile. Unfinished tiles stay black, so the browser shows
// boxes popping in one by one, then the next frame starts. The real HD render
// keeps marching independently in parallel.
//
// Usage:
//   node vengiance/render/live-tiles.js <scene.json> [--w 512] [--h 288] [--fps 24]
//       [--duration 2] [--seed 42] [--tile 64] [--port 7892] [--dir _live_tmp]

import { readFileSync, mkdirSync, writeFileSync, renameSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRNG } from '../core/rng.js';
import { RayMarchRenderer } from '../core/renderer.js';
import { composeScene } from '../scene-composer.js';
import { savePNG } from '../output/image.js';
import { normalizeComposerConfig, cameraForFrame, buildWorkPlan, skyTintForFrame } from './prompt-video.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const vengianceRoot = join(__dirname, '..');

function savePNGAtomic(data, width, height, filePath) {
  const png = savePNG(toU8(data, width, height), width, height);
  const tmp = `${filePath}.tmp`;
  writeFileSync(tmp, png);
  try { renameSync(tmp, filePath); } catch { try { renameSync(tmp, filePath); } catch { /* keep last */ } }
}

function toU8(pix, w, h) {
  if (pix instanceof Uint8Array || pix instanceof Uint8ClampedArray) return pix;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    out[i * 4] = Math.min(255, Math.max(0, pix[i * 4] * 255)) | 0;
    out[i * 4 + 1] = Math.min(255, Math.max(0, pix[i * 4 + 1] * 255)) | 0;
    out[i * 4 + 2] = Math.min(255, Math.max(0, pix[i * 4 + 2] * 255)) | 0;
    out[i * 4 + 3] = 255;
  }
  return out;
}

async function main() {
  const args = process.argv.slice(2);
  const jsonPath = args[0];
  if (!jsonPath || !existsSync(jsonPath)) {
    console.error('usage: node vengiance/render/live-tiles.js <scene.json> [--w] [--h] [--fps] [--duration] [--seed] [--tile] [--port]');
    process.exit(2);
  }
  const opts = { w: 512, h: 288, fps: 24, duration: 2, seed: 42, tile: 64, port: 0, dir: null };
  for (let i = 1; i < args.length; i++) {
    if (args[i] === '--w') opts.w = parseInt(args[++i], 10);
    else if (args[i] === '--h') opts.h = parseInt(args[++i], 10);
    else if (args[i] === '--fps') opts.fps = parseInt(args[++i], 10);
    else if (args[i] === '--duration') opts.duration = parseFloat(args[++i]);
    else if (args[i] === '--seed') opts.seed = parseInt(args[++i], 10);
    else if (args[i] === '--tile') opts.tile = parseInt(args[++i], 10);
    else if (args[i] === '--port') opts.port = parseInt(args[++i], 10);
    else if (args[i] === '--dir') opts.dir = args[++i];
  }

  const plan = JSON.parse(readFileSync(jsonPath, 'utf8'));
  const composer = normalizeComposerConfig(plan.composer || {});
  const composed = composeScene(composer, createRNG(opts.seed + 1));
  const work = buildWorkPlan(plan);
  const total = Math.ceil(opts.duration * opts.fps);

  const outDir = opts.dir
    ? join(vengianceRoot, opts.dir)
    : join(vengianceRoot, '_live_tmp');
  mkdirSync(outDir, { recursive: true });

  const rng = createRNG(opts.seed ?? 42);
  const camState = {};
  const renderer = new RayMarchRenderer(opts.w, opts.h);
  renderer.maxSteps = 110;
  renderer.surfaceDist = 0.0025;
  skyTintForFrame(renderer, plan, 0);

  const cameras = [];
  for (let f = 0; f < total; f++) {
    cameras.push(cameraForFrame(plan, plan.calibration || [], f / opts.fps, rng, camState));
  }

  let previewSrv = null;
  if (opts.port) {
    try {
      const { startPreview } = await import('./preview-server.js');
      previewSrv = startPreview({ dir: outDir, port: opts.port, total, width: opts.w, height: opts.h });
    } catch (e) { process.stderr.write(`[live] preview server unavailable: ${e.message}\n`); }
  }

  const startMs = Date.now();
  for (let f = 0; f < total; f++) {
    const cam = cameras[f];
    const frameIdx = String(f + 1).padStart(4, '0');
    let tileCount = 0;
    renderer.onTile = (done, all, pix) => {
      tileCount = done;
      const png = savePNG(toU8(pix, opts.w, opts.h), opts.w, opts.h);
      const tmp = join(outDir, `prog_frame_${frameIdx}.png.tmp`);
      writeFileSync(tmp, png);
      try { renameSync(tmp, join(outDir, `prog_frame_${frameIdx}.png`)); } catch {}
    };
    const { pixels } = renderer.renderTiled(
      composed.getSDF, composed.getMaterial,
      cam.pos, cam.target, cam.fov, [], composed.getNormal,
      opts.tile, opts.seed + f
    );
    savePNGAtomic(pixels, opts.w, opts.h, join(outDir, `frame_${frameIdx}.png`));
    const secs = ((Date.now() - startMs) / 1000).toFixed(1);
    process.stderr.write(`  [live] frame ${f + 1}/${total} (${tileCount} tiles) @${opts.w}x${opts.h} t=${secs}s\n`);
  }
  process.stderr.write(`[live] done: ${total} coarse frames → ${outDir}\n`);
  if (previewSrv) previewSrv.stop();
  process.exit(0);
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  main();
}
