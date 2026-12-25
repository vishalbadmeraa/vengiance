// frame-worker.js — worker_threads frame renderer for prompt-video.js.
// Each worker receives: the plain scene config + seed (deterministic scene
// composition), render opts, the output dir, and its assigned slice of frames
// with precomputed camera poses (computed sequentially in the parent so the
// rng/camState chain stays identical to single-threaded output).
// The worker composes its own scene copy and renders frames independently.

import { parentPort, workerData } from 'node:worker_threads';
import { join } from 'node:path';
import { renameSync, writeFileSync } from 'node:fs';
import { composeScene } from '../scene-composer.js';
import { RayMarchRenderer } from '../core/renderer.js';
import { createRNG } from '../core/rng.js';
import { savePNG } from '../output/image.js';
import { PostProcessStack } from '../core/postprocess.js';
import { skyTintForFrame, downscaleTo, downscaleFloatToU8 } from './prompt-video.js';

const { config, plan, seed, frames, w, h, ss, postprocess, dir, previewDir, mode } = workerData;

// Atomic write: png to temp file then rename, so the preview server/browser
// never reads a half-written PNG (truncated bytes = decode error = blinking).
function savePNGAtomic(data, width, height, filePath) {
  const png = savePNG(data, width, height);
  const tmp = `${filePath}.tmp`;
  writeFileSync(tmp, png);
  try {
    renameSync(tmp, filePath);
  } catch {
    try { renameSync(tmp, filePath); } catch { /* keep last good frame */ }
  }
}

async function run() {
  const composed = composeScene(config, createRNG(seed + 1));
  const rw = Math.max(64, Math.round(w * ss));
  const rh = Math.max(36, Math.round(h * ss));
  const renderer = new RayMarchRenderer(rw, rh);
  renderer.maxSteps = 110;
  renderer.surfaceDist = 0.0025;
  skyTintForFrame(renderer, plan, 0);
  const stack = postprocess !== 'off' ? PostProcessStack.defaultStack(rw, rh) : null;
  if (stack) {
    stack.passes[2].saturation = 1.12;
    stack.passes[2].contrast = 1.08;
    stack.passes[2].temperature = 0.03;
    stack.passes[2].vignette = 0.18;
  }
  const src = new Uint8ClampedArray(rw * rh * 4);
  const previewSize = previewDir && mode === 'pipe' ? { pw: Math.min(512, w), ph: Math.max(2, Math.round((Math.min(512, w) * h) / w)) } : null;
  for (const f of frames) {
    if (previewSize) {
      renderer.onTile = (done, all, pix) => {
        // sparse tile writes so the preview server isn't flooded + final write
        if (done % Math.max(1, Math.floor(all / 40)) !== 0 && done !== all) return;
        const pv = downscaleFloatToU8(pix, rw, rh, previewSize.pw, previewSize.ph);
        savePNGAtomic(pv, previewSize.pw, previewSize.ph, join(previewDir, `prog_frame_${String(f.index).padStart(4, '0')}.png`));
      };
    } else {
      renderer.onTile = null;
    }
    const { pixels } = renderer.renderTiled(
      composed.getSDF, composed.getMaterial,
      f.cam.pos, f.cam.target, f.cam.fov, [], composed.getNormal,
      48, f.index
    );
    const buf = renderer.toBuffer(pixels);
    let final;
    if (stack) {
      src.set(buf.subarray(0, rw * rh * 4));
      stack.run({ data: src, width: rw, height: rh });
      final = downscaleTo(src, rw, rh, w, h);
    } else {
      final = downscaleTo(buf, rw, rh, w, h);
    }
    if (mode === 'pipe') {
      if (previewDir) {
        const pw = Math.min(512, w);
        const ph = Math.max(2, Math.round((pw * h) / w));
        const prev = downscaleTo(final, w, h, pw, ph);
        savePNGAtomic(prev, pw, ph, join(previewDir, `frame_${String(f.index).padStart(4, '0')}.png`));
      }
      parentPort.postMessage({ type: 'frame', index: f.index, buffer: final.buffer }, [final.buffer]);
    } else {
      const path = join(dir, `frame_${String(f.index).padStart(4, '0')}.png`);
      savePNG(final, w, h, path);
    }
    parentPort.postMessage({ type: 'progress', index: f.index });
  }
  parentPort.postMessage({ type: 'finish' });
}

run().catch((err) => {
  parentPort.postMessage({ type: 'error', message: err && err.message ? err.message : String(err) });
});