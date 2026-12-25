// prompt-video.js — zero-model scene-to-video bridge.
//
// Input: a "simulated scene" JSON blob produced by lib/prompt-simulator
// (intent/expanded/calibration/plans). Output: an .mp4 rendered through the
// deterministic vengiance 3D stack (scene-composer → RayMarchRenderer →
// PNG frames → ffmpeg) plus an optional muxed audio bed.
//
//   node vengiance/render/prompt-video.js <scene.json> <out.mp4> [--w 640] [--h 360] [--fps 24] [--audio yes]
//
// The planner's SceneComposerConfig is intentionally schema-loose (tree
// species as bare strings, rocks as a count, water as a boolean, grass as a
// species list), so this file normalizes it into scene-composer descriptors.

import { readFileSync, existsSync, mkdirSync, unlinkSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));
const vengianceRoot = resolve(__dirname, '..');

async function loadModules() {
  const { composeScene } = await import('../scene-composer.js');
  const { RayMarchRenderer } = await import('../core/renderer.js');
  const { createRNG } = await import('../core/rng.js');
  const { savePNG } = await import('../output/image.js');
  const postMod = await import('../core/postprocess.js');
  return { composeScene, RayMarchRenderer, createRNG, savePNG, postMod };
}

const SPECIES_LIST = ['oak', 'birch', 'pine', 'willow', 'redwood', 'banyan', 'neem', 'peepal', 'cherry', 'cypress', 'maple', 'palm'];

function normalizeComposerConfig(composer) {
  const defaultSkies = {
    clear: 'clear_day', cloudy: 'overcast', rain: 'rainy', storm: 'stormy',
    fog: 'foggy', mist: 'misty', snow: 'snowy', night: 'night', dawn: 'dawn',
    dusk: 'dusk',
  };
  const tod = composer.sky?.timeOfDay ?? 14;
  const preset = composer.sky?.preset ?? defaultSkies[composer.sky?.weather] ?? 'clear_day';
  const timeOfDay =
    typeof tod === 'number' ? tod :
    { morning: 8, noon: 12, afternoon: 14, evening: 17, dusk: 19, night: 22, midnight: 0, dawn: 6, day: 12 }[tod] ?? 14;

  const trees = Array.isArray(composer.trees) && composer.trees.length
    ? composer.trees.slice(0, 4).map((entry, i) => {
        // DWS manifests carry descriptor objects {species,count,area,minSpacing,params};
        // prompt-simulator carries bare species strings. Support both honestly.
        if (entry && typeof entry === 'object') {
          const species = SPECIES_LIST.includes(entry.species) ? entry.species : 'oak';
          return {
            species,
            count: Number.isFinite(entry.count) ? Math.max(0, Math.floor(entry.count)) : 8 + i * 2,
            area: entry.area && Array.isArray(entry.area.x) && Array.isArray(entry.area.z)
              ? { x: entry.area.x, z: entry.area.z }
              : { x: [-24, 24], z: [-24, 24] },
            ...(Number.isFinite(entry.minSpacing) ? { minSpacing: entry.minSpacing } : {}),
            params: entry.params && typeof entry.params === 'object' ? entry.params : {},
          };
        }
        const s = SPECIES_LIST.includes(entry) ? entry : 'oak';
        const jungly = s === 'palm' || s === 'banyan';
        return {
          species: s,
          count: jungly ? 16 : 8 + i * 2,
          area: { x: [-24, 24], z: [-24, 24] },
          params: jungly ? { spread: 1.4 } : {},
        };
      })
    : [];

  const grassInput = composer.grass;
  const grass = grassInput && typeof grassInput === 'object' && !Array.isArray(grassInput)
    ? {
        species: typeof grassInput.species === 'string' ? grassInput.species : 'fescue',
        count: Number.isFinite(grassInput.count) ? Math.max(0, Math.floor(grassInput.count)) : 1800,
        area: grassInput.area && Array.isArray(grassInput.area.x) && Array.isArray(grassInput.area.z)
          ? { x: grassInput.area.x, z: grassInput.area.z }
          : { x: [-30, 30], z: [-30, 30] },
      }
    : (Array.isArray(grassInput) && grassInput.length
      ? { species: 'fescue', count: 1800, area: { x: [-30, 30], z: [-30, 30] } }
      : null);

  const rocks = typeof composer.rocks === 'number' && composer.rocks > 0
    ? { types: ['granite'], count: Math.min(composer.rocks, 40), area: { x: [-30, 30], z: [-30, 30] } }
    : null;

  const waterInput = composer.water;
  const water = waterInput && typeof waterInput === 'object'
    ? {
        type: typeof waterInput.type === 'string' ? waterInput.type : 'lake',
        position: Array.isArray(waterInput.position) ? waterInput.position : [0, 0, 0],
        width: Number.isFinite(waterInput.width) ? waterInput.width : 14,
        depth: Number.isFinite(waterInput.depth) ? waterInput.depth : 9,
        ...(Number.isFinite(waterInput.height) ? { height: waterInput.height } : {}),
      }
    : (waterInput ? { type: 'lake', position: [0, 0, 0], width: 14, depth: 9 } : null);

  const animals = Array.isArray(composer.animals) && composer.animals.length
    ? composer.animals.slice(0, 2).map((type) => ({ type, count: 3, area: { x: [-16, 16], z: [-16, 16] } }))
    : [];

  const particles = composer.particles
    ? { type: composer.particles, count: 26 }
    : null;

  const lighting = composer.lighting || {};
  const sunIntensity = typeof lighting.sunIntensity === 'number' ? lighting.sunIntensity
    : timeOfDay >= 20 || timeOfDay <= 5 ? 0.35 : timeOfDay >= 11 && timeOfDay <= 16 ? 1.35 : 1.0;

  return {
    terrain: {
      type: composer.terrain?.type ?? 'hills',
      width: composer.terrain?.width ?? 100,
      depth: composer.terrain?.depth ?? 100,
      heightScale: composer.terrain?.heightScale ?? 8,
    },
    sky: { preset, timeOfDay, weather: composer.sky?.weather ?? 'clear' },
    lighting: {
      sunIntensity,
      ambientIntensity: 0.25 + sunIntensity * 0.18,
      warmth: timeOfDay >= 20 || timeOfDay <= 5 ? 0.25 : 0.8,
    },
    wind: { strength: composer.wind?.strength ?? 0.5, direction: composer.wind?.direction ?? 0 },
    trees,
    grass,
    rocks,
    water,
    animals,
    particles,
    lightingExtra: lighting,
    seed: 42,
  };
}

// Build a camera position for frame t out of the planner's calibration slices.
// move: static | orbit | pushIn | track | aside | swing | rise
function cameraForFrame(plan, calibration, t, rng, camState) {
  // DWS manifest path: explicit camera {position,target,fov,type} wins over
  // planner calibration. 'orbit' rotates the position around the target;
  // every other declared type renders as the static framed shot.
  const direct = plan.camera || plan.composer?.camera;
  if (direct && Array.isArray(direct.position) && Array.isArray(direct.target)) {
    const vec = (a) => [Number(a?.[0]) || 0, Number(a?.[1]) || 0, Number(a?.[2]) || 0];
    const pos = vec(direct.position);
    const target = vec(direct.target);
    const fov = Number.isFinite(direct.fov) ? direct.fov : 50;
    const prog = plan.duration > 0 ? t / plan.duration : 0;
    const type = String(direct.type || 'static').toLowerCase();
    if (type.includes('orbit') || type.includes('360')) {
      const angle = prog * Math.PI * 2;
      const dx = pos[0] - target[0];
      const dz = pos[2] - target[2];
      pos[0] = target[0] + dx * Math.cos(angle) - dz * Math.sin(angle);
      pos[2] = target[2] + dx * Math.sin(angle) + dz * Math.cos(angle);
    }
    return { pos, target, fov };
  }
  const base = { x: 0, y: 1.6, zoom: 1.0, angle: 0, move: 'orbit' };
  if (calibration && calibration.length) {
    const i = Math.min(calibration.length - 1, Math.floor(t / (plan.duration / calibration.length)));
    const c = calibration[i];
    if (c) {
      base.x = c.camera?.x ?? base.x;
      base.y = (c.camera?.y ?? 1.6) * 0.045 + 1.6;
      base.zoom = c.camera?.zoom ?? 1.0;
      base.angle = c.camera?.angle ?? 0;
      base.move = c.camera?.move ?? 'orbit';
    }
  }
  const radius = 13 * base.zoom * 0.6 + 4;
  const prog = plan.duration > 0 ? t / plan.duration : 0;
  let theta = (base.angle || 0) + 0.4;
  let rx = 0;
  switch (base.move) {
    case 'orbit': theta += prog * Math.PI * 2; break;
    case 'pushIn': camState.pushIn = (camState.pushIn ?? 0) + 0.018; break;
    case 'track': rx = Math.sin(prog * Math.PI * 2) * 4; break;
    case 'aside': rx = 6 * Math.sin(prog * Math.PI * 1.5) * 0.4; break;
    case 'swing': theta += Math.sin(prog * 3.2) * 0.5; break;
    case 'rise': base.y += prog * 2.2; break;
    default: break;
  }
  const rEff = Math.max(4, radius - (camState.pushIn ?? 0) * 60);
  const x = Math.sin(theta) * rEff + base.x + rx;
  const z = Math.cos(theta) * rEff;
  const y = base.y + Math.sin(t * 0.6) * 0.12;
  const jitter = 0.02;
  return {
    pos: [x + (rng.next() - 0.5) * jitter, y + (rng.next() - 0.5) * jitter, z + (rng.next() - 0.5) * jitter],
    target: [base.x, 1.0, 0],
    fov: 50,
  };
}

function skyTintForFrame(renderer, plan, t) {
  const sky = plan.composer?.sky ?? {};
  const fog = plan.composer?.fog;
  const light = plan.composer?.lighting ?? {};
  const tod = sky.timeOfDay;
  const timeOfDay =
    typeof tod === 'number' ? normalizeTod(tod) : { dawn: 6, morning: 8, noon: 12, afternoon: 14, dusk: 19, night: 22 }[tod] ?? 14;
  const weather = sky.weather ?? 'clear';
  let elev = Math.max(0.06, Math.sin(((timeOfDay - 6) / 24) * Math.PI * 2));
  const sunDir = [Math.max(-0.9, Math.min(0.9, -0.5 - Math.sin(t * 0.1) * 0.1)), elev, -0.4];
  const sunColor =
    timeOfDay >= 20 || timeOfDay <= 5 ? [0.6, 0.65, 0.95]
    : timeOfDay < 7 || timeOfDay > 17 ? [1.0, 0.62, 0.4]
    : [1.0, 0.96, 0.88];
  renderer.sunDir = Array.isArray(light.sunAngle) ? light.sunAngle : sunDir;
  renderer.sunColor = Array.isArray(light.sunColor) ? light.sunColor : sunColor;
  const gray = weather === 'cloudy' || weather === 'fog' || weather === 'mist' || weather === 'rain' || weather === 'storm' || weather === 'snow' ? 0.25 : 0;
  renderer.skyColor = Array.isArray(sky.color)
    ? sky.color
    : [0.18 - gray, 0.24 - gray, 0.42 - gray * 0.4];
  renderer.fogDensity = typeof fog?.density === 'number'
    ? fog.density
    : (weather === 'fog' || weather === 'mist' ? 0.02 : weather === 'storm' || weather === 'rain' || weather === 'snow' ? 0.012 : 0.006);
  if (Array.isArray(fog?.color)) renderer.fogColor = fog.color;
}

function normalizeTod(v) {
  if (v < 0) return v + 24;
  if (v >= 24) return v - 24;
  return v;
}

async function hasFfmpeg() {
  try {
    const r = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' });
    return r.status === 0;
  } catch {
    return false;
  }
}

function muxAudio(videoPath, wavPath, outPath) {
  const r = spawnSync('ffmpeg', ['-y', '-i', videoPath, '-i', wavPath, '-c:v', 'copy', '-c:a', 'aac', '-shortest', outPath], { stdio: 'ignore' });
  return r.status === 0;
}

function renderAudioBed(plan, sampleRate = 22050, duration = 0) {
  // Deterministic ambient bed: gentle sine chord + filtered noise, driven by the
  // audio recipes for mood. Output: 16-bit WAV in memory.
  const recipes = plan.audio?.recipes || [];
  const dur = duration || plan.audio?.duration || plan.duration || 8;
  const n = Math.floor(sampleRate * dur);
  const samples = new Float32Array(n);
  const baseFreqs = { calm: [220, 277.2, 329.6], epic: [110, 164.8, 196], sad: [174.6, 220, 261.6], happy: [329.6, 392, 440], suspense: [196, 233, 294], ambient: [220, 277.2, 329.6] };
  let mood = 'ambient';
  for (const r of recipes) {
    if (r && r.params && r.params.mood) mood = r.params.mood;
  }
  const freqs = baseFreqs[mood] || baseFreqs.ambient;
  for (const f of freqs) {
    for (let i = 0; i < n; i++) {
      const t = i / sampleRate;
      const vib = 1 + Math.sin(t * 0.5) * 0.002;
      samples[i] += 0.04 * Math.sin(2 * Math.PI * f * vib * t);
    }
  }
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    samples[i] += (Math.random() * 2 - 1) * 0.006 * Math.max(0, Math.sin(Math.PI * Math.min(1, t / 0.05)));
  }
  // gentle swell envelope, avoid clicks
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const t = i / sampleRate;
    const env = 0.6 + 0.4 * Math.min(1, t / 2);
    const val = samples[i] * env;
    samples[i] = val;
    if (Math.abs(val) > peak) peak = Math.abs(val);
  }
  const gain = peak > 0 ? 0.85 / peak : 0;
  const pcm = Buffer.alloc(44 + n * 2);
  pcm.write('RIFF', 0); pcm.writeUInt32LE(36 + n * 2, 4); pcm.write('WAVE', 8);
  pcm.write('fmt ', 12); pcm.writeUInt32LE(16, 16); pcm.writeUInt16LE(1, 20); pcm.writeUInt16LE(1, 22);
  pcm.writeUInt32LE(sampleRate, 24); pcm.writeUInt32LE(sampleRate * 2, 28); pcm.writeUInt16LE(2, 32); pcm.writeUInt16LE(16, 34);
  pcm.write('data', 36); pcm.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    let v = Math.max(-1, Math.min(1, samples[i] * gain));
    pcm.writeInt16LE((v * 32767) | 0, 44 + i * 2);
  }
  return pcm;
}

function buildWorkPlan(plan) {
  const dur = Math.max(0.5, plan.duration ?? plan.video?.duration ?? 8);
  const fps = plan.fps ?? plan.video?.fps ?? 24;
  const w = plan.width ?? plan.video?.width ?? 640;
  const h = plan.height ?? plan.video?.height ?? 360;
  return { dur, fps, w, h, total: Math.ceil(dur * fps) };
}

function _framePath(dir, index) {
  return join(dir, `frame_${String(index).padStart(4, '0')}.png`);
}

function downscaleTo(hiBuf, rw, rh, w, h) {
  const out = new Uint8Array(w * h * 4);
  const sx = rw / w, sy = rh / h;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0, a = 0, n = 0;
      const x0 = Math.floor(x * sx), x1 = Math.min(rw - 1, Math.floor((x + 1) * sx));
      const y0 = Math.floor(y * sy), y1 = Math.min(rh - 1, Math.floor((y + 1) * sy));
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const pi = (yy * rw + xx) * 4;
          r += hiBuf[pi]; g += hiBuf[pi + 1]; b += hiBuf[pi + 2]; a += hiBuf[pi + 3]; n++;
        }
      }
      const oi = (y * w + x) * 4;
      out[oi] = r / n; out[oi + 1] = g / n; out[oi + 2] = b / n; out[oi + 3] = a / n;
    }
  }
  return out;
}

// Downscale a partial Float32 RGBA buffer (raw march output, unrendered rows = 0)
// to a small Uint8 preview — used for the live pixel-formation canvas.
function downscaleFloatToU8(hiF, rw, rh, w, h) {
  const out = new Uint8Array(w * h * 4);
  const sx = rw / w, sy = rh / h;
  for (let y = 0; y < h; y++) {
    const y0 = Math.floor(y * sy), y1 = Math.min(rh - 1, Math.floor((y + 1) * sy));
    for (let x = 0; x < w; x++) {
      const x0 = Math.floor(x * sx), x1 = Math.min(rw - 1, Math.floor((x + 1) * sx));
      let r = 0, g = 0, b = 0, n = 0;
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          const pi = (yy * rw + xx) * 4;
          r += hiF[pi]; g += hiF[pi + 1]; b += hiF[pi + 2]; n++;
        }
      }
      const oi = (y * w + x) * 4;
      out[oi] = r / n * 255 | 0; out[oi + 1] = g / n * 255 | 0; out[oi + 2] = b / n * 255 | 0; out[oi + 3] = 255;
    }
  }
  return out;
}

function downscaleFrame(hiBuf, rw, rh, w, h, dir, index, framePaths, saver) {
  const out = downscaleTo(hiBuf, rw, rh, w, h);
  const path = _framePath(dir, index);
  framePaths.push(path);
  saver(out, w, h, path);
}

function processFrame(fb, rw, rh, w, h, dir, index, framePaths, saver) {
  downscaleFrame(fb, rw, rh, w, h, dir, index, framePaths, saver);
}

async function renderSequential({ plan, config, rng, cameras, w, h, rw, rh, total, ss, dir, framePaths, opts }) {
  const { composeScene, RayMarchRenderer, createRNG, savePNG, postMod } = await loadModules();
  const composed = composeScene(config, createRNG((opts.seed ?? 42) + 1));
  const renderer = new RayMarchRenderer(rw, rh);
  renderer.maxSteps = 110;
  renderer.surfaceDist = 0.0025;
  skyTintForFrame(renderer, plan, 0);
  const stack = opts.postprocess !== 'off'
    ? postMod.PostProcessStack.defaultStack(rw, rh)
    : null;
  if (stack) {
    stack.passes[2].saturation = 1.12;
    stack.passes[2].contrast = 1.08;
    stack.passes[2].temperature = 0.03;
    stack.passes[2].vignette = 0.18;
  }
  const src = new Uint8ClampedArray(rw * rh * 4);
  let lastPct = -1;
  if (opts.previewPort && typeof renderer.onProgress === 'function') {
    const pw = Math.min(512, w);
    const ph = Math.max(2, Math.round((pw * h) / w));
    renderer.onProgress = (doneRows, totalRows, pix) => {
      const pv = downscaleFloatToU8(pix, rw, rh, pw, ph);
      savePNG(pv, pw, ph, join(dir, `prog_frame_${String(f + 1).padStart(4, '0')}.png`));
    };
  }
  for (let f = 0; f < total; f++) {
    const cam = cameras[f];
    const { pixels } = renderer.render(composed.getSDF, composed.getMaterial, cam.pos, cam.target, cam.fov, [], composed.getNormal);
    const buf = renderer.toBuffer(pixels);
    if (stack) {
      src.set(buf.subarray(0, rw * rh * 4));
      stack.run({ data: src, width: rw, height: rh });
      processFrame(src, rw, rh, w, h, dir, f + 1, framePaths, savePNG);
    } else {
      downscaleFrame(buf, rw, rh, w, h, dir, f + 1, framePaths, savePNG);
    }
    const pct = Math.floor(((f + 1) / total) * 100);
    if (pct !== lastPct) {
      lastPct = pct;
      process.stderr.write(`\r  [render] ${pct}% (${f + 1}/${total} frames @${rw}x${rh}${stack ? ' +pp' : ''})`);
    }
  }
}

export async function assembleFromPngs(fps, dir, silentPath, framePaths) {
  const pattern = join(dir, 'frame_%04d.png');
  const asm = spawnSync('ffmpeg', ['-y', '-framerate', String(fps), '-i', pattern, '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '21', silentPath], { stdio: 'ignore' });
  if (asm.status !== 0) throw new Error('ffmpeg frame assembly failed with status ' + asm.status);
  for (const p of framePaths) { try { unlinkSync(p); } catch {} }
}

export async function renderPromptScene(sceneJson, outPath, opts = {}) {
  const plan = typeof sceneJson === 'string' ? JSON.parse(sceneJson) : sceneJson;
  const composer = normalizeComposerConfig(plan.composer || {});
  const { composeScene, RayMarchRenderer, createRNG, savePNG, postMod } = await loadModules();
  const rng = createRNG(opts.seed ?? 42);
  const work = buildWorkPlan(plan);
  const w = opts.w || work.w;
  const h = opts.h || work.h;
  const fps = opts.fps || work.fps;
  const duration = opts.duration || work.dur;

  const dir = join(vengianceRoot, '_render_tmp');
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
  // clean stale frames
  for (const f of ['frame_0001.png', 'frame_0002.png']) {
    try { unlinkSync(join(dir, f)); } catch {}
  }

  const total = Math.ceil(duration * fps);
  const ss = opts.ss || 2; // supersample factor (smooth AA)
  const rw = Math.max(64, Math.round(w * ss));
  const rh = Math.max(36, Math.round(h * ss));

  // Live canvas preview — start before iterating so the page is up when the
  // first frame lands. Frames (or tiny previews) are written into `dir`, which
  // the preview server polls and shows on a self-refreshing canvas.
  let previewSrv = null;
  if (opts.previewPort) {
    try {
      const { startPreview } = await import('./preview-server.js');
      previewSrv = startPreview({ dir, port: opts.previewPort, total, width: w, height: h });
    } catch (e) {
      process.stderr.write(`[preview] unavailable: ${e.message}\n`);
    }
  }

  const config = {
    terrain: composer.terrain,
    sky: composer.sky,
    lighting: { ...composer.lighting, ...(composer.lightingExtra || {}) },
    wind: composer.wind,
    trees: composer.trees,
    grass: composer.grass,
    rocks: composer.rocks,
    water: composer.water,
    animals: composer.animals,
    particles: composer.particles,
  };

  // Precompute every camera sequentially (deterministic rng + camState chain),
  // so output is identical regardless of how frames are distributed.
  const cameras = [];
  const camState = {};
  for (let f = 0; f < total; f++) {
    cameras.push(cameraForFrame(plan, plan.calibration || [], f / fps, rng, camState));
  }

  const framePaths = [];
  let lastPct = -1;
  const report = (done) => {
    const pct = Math.floor((done / total) * 100);
    if (pct !== lastPct) {
      lastPct = pct;
      process.stderr.write(`\r  [render] ${pct}% (${done}/${total} frames @${rw}x${rh}${opts.postprocess !== 'off' ? ' +pp' : ''}${opts.mode === 'pipe' ? ' |pipe|' : ''})`);
    }
  };

  const hasFf = await hasFfmpeg();
  const silentPath = outPath.replace(/\.(mp4|mov|mkv)$/i, '.silent.mp4');
  const pipeMode = opts.mode === 'pipe' && hasFf;

  const workerCount = Math.max(1, Math.min(
    opts.workers || (availableParallelism ? availableParallelism() : 4),
    total
  ));

  let encoder = null;
  const pending = new Map();
  let nextIndex = 1;
  let done = 0;
  let feeding = false;
  const feed = () => {
    // Write contiguous frames in order; pause on backpressure and resume on drain.
    if (feeding) return;
    feeding = true;
    while (pending.has(nextIndex)) {
      const b = pending.get(nextIndex);
      pending.delete(nextIndex);
      nextIndex++;
      if (encoder && encoder.stdin.writable) {
        const ok = encoder.stdin.write(Buffer.from(b));
        if (!ok) { encoder.stdin.once('drain', () => { feeding = false; feed(); }); return; }
      }
    }
    feeding = false;
  };

  if (pipeMode && workerCount > 1) {
    // Parallel path: worker threads stream zero-copy RGBA frames into
    // ffmpeg's stdin — no PNG/disk round-trip at all. When Intel QSV is
    // available the iGPU does the H.264 encode while the CPU stays on marching.
    const { Worker } = await import(/* webpackIgnore: true */ 'node:worker_threads');
    const { spawn } = await import('node:child_process');
    const baseArgs = [
      '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-r', String(fps),
      '-i', 'pipe:0', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '21',
      silentPath,
    ];
    let encoderArgs = baseArgs;
    if (opts.qsv !== '0') {
      try {
        const q = await import('./qsv.js');
        if (await q.detectQsv()) encoderArgs = q.pickEncoderArgs(baseArgs);
      } catch { /* QSV fallback silent */ }
    }
    encoder = spawn('ffmpeg', encoderArgs, { stdio: ['pipe', 'ignore', 'ignore'] });
    const workerUrl = new URL('./frame-worker.js', import.meta.url);
    const slices = Array.from({ length: workerCount }, () => []);
    cameras.forEach((cam, i) => slices[i % workerCount].push({ index: i + 1, cam }));
    const encodeErr = new Promise((resolvePromise) => encoder.on('error', resolvePromise));
    const result = await Promise.all(slices.filter((s) => s.length > 0).map((slice) => new Promise((resolvePromise, rejectPromise) => {
      const worker = new Worker(workerUrl, {
        workerData: {
          config, plan, seed: opts.seed ?? 42,
          frames: slice, w, h, ss,
          postprocess: opts.postprocess !== 'off' ? 'yes' : 'off',
          dir, previewDir: dir, mode: 'pipe',
        },
      });
      worker.on('message', (msg) => {
        if (msg.type === 'frame') {
          pending.set(msg.index, msg.buffer);
          done++;
          feed();
          report(done);
        } else if (msg.type === 'finish') resolvePromise(true);
        else if (msg.type === 'error') rejectPromise(new Error(msg.message));
      });
      worker.on('error', rejectPromise);
      worker.on('exit', (code) => { if (code !== 0) rejectPromise(new Error('worker exit ' + code)); });
    }))).catch((err) => ({ __error: err }));

    if (result.__error) {
      // fall back to PNG frames + sequential rendering
      encoder.kill();
      encoder = null;
      opts.mode = 'png';
      if (!(await hasFfmpeg())) throw new Error('ffmpeg not found — cannot render');
      await renderSequential({ plan, config, rng, cameras, w, h, rw, rh, total, ss, dir, framePaths, opts });
      process.stderr.write('\n');
      for (const p of readdirSync(dir)) {
        if (p.startsWith('frame_') && p.endsWith('.png')) framePaths.push(join(dir, p));
      }
      await assembleFromPngs(fps, dir, silentPath, framePaths);
    } else {
      // flush remainder, close stdin, wait for encoder
      feed();
      await new Promise((resolvePromise) => {
        const drainDone = () => {
          if (pending.size === 0) {
            encoder.stdin.end();
            resolvePromise(undefined);
          }
        };
        if (pending.size === 0) drainDone();
        else {
          const iv = setInterval(() => { feed(); if (pending.size === 0) { clearInterval(iv); drainDone(); } }, 25);
        }
      });
      await Promise.race([
        new Promise((resolvePromise) => encoder.on('exit', (c) => resolvePromise(c ?? 1))),
        encodeErr.then((e) => Promise.reject(new Error('ffmpeg spawn failed: ' + (e && e.message)))),
      ]).then((code) => {
        if (code !== 0 && !existsSync(silentPath)) throw new Error('ffmpeg pipe encode failed (exit ' + code + ')');
      });
      process.stderr.write('\n');
    }
  } else {
    // Sequential or PNG path
    if (!(await hasFfmpeg())) {
      throw new Error('ffmpeg not found — PNG frames remain in ' + dir);
    }
    await renderSequential({ plan, config, rng, cameras, w, h, rw, rh, total, ss, dir, framePaths, opts });
    process.stderr.write('\n');
    if (framePaths.length === 0) throw new Error('no frames rendered');
    await assembleFromPngs(fps, dir, silentPath, framePaths);
  }

  let usedAudio = false;
  if (opts.audio !== 'no' && (opts.audio === 'yes' || plan.audio?.recipes?.length)) {
    const wav = renderAudioBed(plan, 22050, duration);
    const wavPath = join(vengianceRoot, '_render_tmp', 'audio.wav');
    const { writeFileSync } = await import('node:fs');
    writeFileSync(wavPath, wav);
    if (muxAudio(silentPath, wavPath, outPath)) usedAudio = true;
  }
  if (!usedAudio) {
    const { renameSync } = await import('node:fs');
    renameSync(silentPath, outPath);
  }
  return { ok: total, total, frames: total, usedAudio, outPath, w, h, fps, duration, mode: pipeMode ? 'pipe' : 'png' };
}

async function main() {
  const args = process.argv.slice(2);
  const jsonPath = args[0];
  const outPath = args[1] || 'out.mp4';
  if (!jsonPath || !existsSync(jsonPath)) {
    console.error('usage: node vengiance/render/prompt-video.js <scene.json> <out.mp4> [--w] [--h] [--fps] [--duration] [--audio yes|no] [--seed]');
    process.exit(2);
  }
  const opts = { w: 640, h: 360, fps: 24, audio: 'yes', ss: 2, mode: 'pipe' };
  for (let i = 2; i < args.length; i++) {
    if (args[i] === '--w') opts.w = parseInt(args[++i]);
    else if (args[i] === '--h') opts.h = parseInt(args[++i]);
    else if (args[i] === '--fps') opts.fps = parseInt(args[++i]);
    else if (args[i] === '--duration') opts.duration = parseFloat(args[++i]);
    else if (args[i] === '--audio') opts.audio = args[++i];
    else if (args[i] === '--seed') opts.seed = parseInt(args[++i]);
    else if (args[i] === '--ss') opts.ss = parseFloat(args[++i]);
    else if (args[i] === '--postprocess') opts.postprocess = args[++i];
    else if (args[i] === '--workers') opts.workers = parseInt(args[++i]);
    else if (args[i] === '--mode') opts.mode = args[++i];
    else if (args[i] === '--preview-port') opts.previewPort = parseInt(args[++i]);
    else if (args[i] === '--qsv') opts.qsv = args[++i];
  }
  const sceneJson = readFileSync(jsonPath, 'utf8');
  try {
    const result = await renderPromptScene(sceneJson, outPath, opts);
    await sleep(60);
    console.error(`[render] OK: ${result.ok}/${result.total} frames → ${result.outPath}${result.usedAudio ? ' (+audio)' : ''}`);
    process.exit(0);
  } catch (err) {
    console.error('[render] FAILED:', err && err.message ? err.message : err);
    await sleep(60);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  main();
}

export {
  normalizeComposerConfig,
  cameraForFrame,
  buildWorkPlan,
  renderAudioBed,
  skyTintForFrame,
  processFrame,
  downscaleFrame,
  downscaleTo,
  downscaleFloatToU8,
  SPECIES_LIST,
};