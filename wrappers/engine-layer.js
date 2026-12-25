// SKELETON → FILLED. Engine-layer orchestrator (Phase 10, checklist 5.2 /
// doc27 addendum 2). Binds the seven zero-vengiance policy modules
// (vengiance-upgrades/) to the real engine (composeScene, RayMarchRenderer,
// pathtracer, savePNG) — the 8th orchestrator. Policy modules are imported
// READ-ONLY; no engine file and no vengiance-upgrades file is edited here.
//
// M4  createFrameDriver   — exported wrapper around createFixedLoop
//                           ("Fix Your Timestep", max-5 catch-up, no spiral).
// M7  repump interval     — unref'd timer kicking scheduler.schedule so
//                           background jobs re-pump after long sync renders;
//                           unref() ⇒ never holds the process open.
// M8  budget decrement    — spec.budget is decremented INSIDE every wrapped
//                           tier handler; router stops escalating at ≤ 0
//                           (cost-router.js:27), so budgets are hard caps.
// M5  warp-fold dropped   — qa-gates gateWarpFolds is NOT run: it validates
//                           warp-map column steps (colSteps) and no engine
//                           renderer emits colSteps. schema + stats only.
// QA                      — runGates(schema → stats, stop-first-FAIL) BEFORE
//                           savePNG; NaN pixels fail the stats gate.
// PROV                    — provenance sidecar written to `${output}.json`.
//
// Tier map (ORDER fixed by cost-router.js:4 pcg → cache → small → big):
//   pcg   (cost 1) → RayMarchRenderer full-res
//   cache (cost 0) → cas-cache deep-key run (retrieval is free)
//   small (cost 2) → half-res RayMarchRenderer + nearest upscale
//   big   (cost 4) → pathtracer spp samples/pixel
// Default budget 4 ⇒ all four can run in sequence; budget 2 ⇒ big is skipped
// (fail-closed cheap).

import { writeFileSync, mkdirSync } from 'fs';
import { dirname } from 'path';

import { createRNG } from '../core/rng.js';
import { RayMarchRenderer } from '../core/renderer.js';
import { renderScene as pathtraceScene } from '../core/pathtracer.js';
import { composeScene } from '../scene-composer.js';
import { savePNG } from '../output/image.js';
// Namespace import, mirroring cli.js:80-82: sky.js exports neither
// getSunDirection nor getSunColor (it exports {SkyDome, Atmosphere,
// CloudLayer, StarField, SunLight}), and named static imports would fail to
// link. cli guards both with `if (…)` — so do we; renderer defaults stand.
import * as skyMod from '../assets/sky.js';
const getSunDirection = skyMod.getSunDirection;
const getSunColor = skyMod.getSunColor;

import { applyFullPipeline, createDefaultPipeline, toRGBAFloat, floatToUint8 } from './full-pipeline.js';
import { createCasCache } from './cas-cache.js';

import { createCostRouter } from '../../vengiance-upgrades/cost-router.js';
import { createBudgetScheduler } from '../../vengiance-upgrades/budget-scheduler.js';
import { createFixedLoop } from '../../vengiance-upgrades/fixed-loop.js';
import { gateSchema, gateStats, runGates } from '../../vengiance-upgrades/qa-gates.js';
import { stableSeed, provenanceSidecar } from '../../vengiance-upgrades/seed-protocol.js';

const num = (v, d) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

// ─── M7: shared scheduler + unref'd repump ───────────────────────────────────

const scheduler = createBudgetScheduler();
let repumpTimer = null;

/** Returns the shared budget scheduler, lazily starting the M7 repump beat. */
export function getScheduler() {
  if (!repumpTimer) {
    repumpTimer = setInterval(() => {
      // Kick: re-enter pump() with a trivial background job. projectedMs 0 ⇒
      // never requeued by the hot-frame gate.
      scheduler.schedule('background', async () => {}, { projectedMs: 0 }).catch(() => {});
    }, 50);
    if (typeof repumpTimer.unref === 'function') repumpTimer.unref(); // M7: never keep the process alive
  }
  return scheduler;
}

/** Stop the repump beat (tests / embedders). Safe to call repeatedly. */
export function stopRepump() {
  if (repumpTimer) {
    clearInterval(repumpTimer);
    repumpTimer = null;
  }
}

// ─── M4: fixed-step frame driver ─────────────────────────────────────────────

/**
 * Wraps createFixedLoop (fixed-step accumulator, max 5 catch-up steps).
 * step(dt) advances the sim; render(alpha) interpolates — deterministic sim
 * decoupled from render rate.
 */
export function createFrameDriver({ stepHz = 60, maxSteps = 5, step = () => {}, render = () => {}, clock } = {}) {
  const loop = createFixedLoop({ stepHz, maxSteps });
  const now = clock || (() => Date.now());
  return {
    dt: loop.dt,
    reset: () => loop.reset(),
    /** One tick. Defaults to the step/render captured at construction. */
    frame(nowMs = now(), stepFn = step, renderFn = render) {
      return loop.frame(nowMs, stepFn, renderFn);
    },
  };
}

// ─── helpers ─────────────────────────────────────────────────────────────────

/** Engine disk I/O hands Float32 payloads back as Buffer — restore Float32Array. */
function asFloat32(v) {
  if (v instanceof Float32Array) return v;
  if (v instanceof Uint8Array) {
    const copy = new Uint8Array(v); // fresh, 4-byte-aligned buffer
    if (copy.length % 4 !== 0) throw new Error('cache payload not float32-aligned');
    return new Float32Array(copy.buffer);
  }
  if (Array.isArray(v)) return Float32Array.from(v);
  throw new Error(`cache: unsupported payload type ${typeof v}`);
}

/** Nearest-neighbor RGBA upscale (small tier renders at half res). */
function upscaleRGBA(src, w0, h0, w1, h1) {
  if (w0 === w1 && h0 === h1) return src;
  const out = new Float32Array(w1 * h1 * 4);
  for (let y = 0; y < h1; y++) {
    const sy = Math.min(h0 - 1, Math.floor((y * h0) / h1));
    for (let x = 0; x < w1; x++) {
      const sx = Math.min(w0 - 1, Math.floor((x * w0) / w1));
      const si = (sy * w0 + sx) * 4;
      const di = (y * w1 + x) * 4;
      out[di] = src[si];
      out[di + 1] = src[si + 1];
      out[di + 2] = src[si + 2];
      out[di + 3] = src[si + 3];
    }
  }
  return out;
}

/** Subsample luminance (≤64 samples) for gateStats; NaN ⇒ gate fails (fail-closed). */
function sampleLuma(pixels) {
  const samples = [];
  if (!pixels || pixels.length < 4) return samples;
  const step = Math.max(4, Math.floor((pixels.length / 4) / 64) * 4);
  for (let i = 0; i + 2 < pixels.length; i += step) {
    samples.push(0.2126 * pixels[i] + 0.7152 * pixels[i + 1] + 0.0722 * pixels[i + 2]);
  }
  return samples;
}

const TIER_RANK = { pcg: 0, cache: 1, small: 2, big: 3 };

// ─── renderTo ────────────────────────────────────────────────────────────────

/**
 * Deterministic frame render through the cost router.
 *
 * @param {object} config scene config (scene-composer JSON shape)
 * @param {object} opts { width, height, time, spp, seed, id, tier, budget,
 *                        postprocess, output, pipeline, prompt, version, license, cost }
 * @returns {Promise<object>} { ok, tier, seed, width, height, pixels, gates, audit, output, sidecar }
 */
export async function renderTo(config, opts = {}) {
  const width = Math.max(1, Math.floor(num(opts.width, 96)));
  const height = Math.max(1, Math.floor(num(opts.height, 54)));
  const time = num(opts.time, 14);
  const spp = Math.max(1, Math.floor(num(opts.spp, 16)));
  const postprocess = opts.postprocess !== false;
  const output = opts.output || null;

  // stableSeed → createRNG: world = f(seed, version, params).
  const seed = stableSeed(opts.id ?? 'vengiance-render', opts.seed ?? 42, `${width}x${height}`, opts.version ?? '1');
  const rng = createRNG(seed);
  const composed = composeScene(config, rng);

  const scheduler = getScheduler(); // M7: starts the unref'd repump beat

  const spec = {
    kind: opts.kind ?? 'frame',
    budget: num(opts.budget, 4), // M8 currency — decremented inside handlers
    qualityTarget: opts.qualityTarget ?? 'balanced',
    startRank: TIER_RANK[opts.tier] ?? 0,
    width,
    height,
    spp,
    time,
    seed,
  };

  // Scene knobs (mirrors cli.js:96-111 — the CLI's proven configuration path).
  const camPos = (config.camera && config.camera.position) || [0, 2, 8];
  const camTarget = (config.camera && config.camera.target) || [0, 0, 0];
  const camFov = (config.camera && config.camera.fov) || 50;
  const timeOfDay = (config.sky && config.sky.timeOfDay) || 14;

  const makeRay = (w, h) => {
    const r = new RayMarchRenderer(w, h);
    if (config.render && config.render.maxSteps) r.maxSteps = config.render.maxSteps;
    if (config.render && config.render.surfaceDist) r.surfaceDist = config.render.surfaceDist;
    if (getSunDirection) r.sunDir = getSunDirection(timeOfDay);
    if (getSunColor) r.sunColor = getSunColor(timeOfDay);
    if (config.sky && config.sky.color) r.skyColor = config.sky.color;
    if (config.fog) {
      if (config.fog.color) r.fogColor = config.fog.color;
      if (config.fog.density) r.fogDensity = config.fog.density;
    }
    if (config.lighting) {
      if (config.lighting.sunIntensity) r.sunIntensity = config.lighting.sunIntensity;
      if (config.lighting.ambientIntensity) r.ambientIntensity = config.lighting.ambientIntensity;
    }
    return r;
  };

  const raymarch = (w, h) =>
    makeRay(w, h).render(
      composed.getSDF,
      composed.getMaterial,
      camPos,
      camTarget,
      camFov,
      (composed.scene && composed.scene.lights) || [],
      composed.getNormal
    );

  // M8: decrement spec.budget inside every wrapped handler. Refusing work once
  // the budget is ≤ 0 (pass:false) makes it a hard cap even when earlier tiers
  // succeed — the router's own check (cost-router.js:27) only runs after a
  // handler fails, so both sides are fail-closed.
  const budgeted = (cost, fn) => async (s) => {
    if ((s.budget ?? Infinity) <= 0) return { pass: false, reason: 'budget-exhausted' };
    s.budget = (s.budget ?? Infinity) - cost;
    return fn(s);
  };

  const cas = createCasCache(opts.cacheDir || '.vengiance-cache');
  const cacheSpec = { config, width, height, seed, time, spp, version: opts.version ?? '1' };

  const router = createCostRouter({
    pcg: budgeted(1, async (s) => {
      const out = raymarch(s.width, s.height);
      return { pass: true, pixels: out.pixels, depth: out.depth };
    }),
    cache: budgeted(0, async (s) => {
      const { value, hit } = await cas.run(cacheSpec, async () => raymarch(s.width, s.height).pixels);
      return { pass: true, pixels: asFloat32(value), hit };
    }),
    small: budgeted(2, async (s) => {
      const w = Math.max(1, s.width >> 1);
      const h = Math.max(1, s.height >> 1);
      const out = raymarch(w, h);
      return { pass: true, pixels: upscaleRGBA(out.pixels, w, h, s.width, s.height) };
    }),
    big: budgeted(4, async (s) => {
      const out = pathtraceScene(composed.getSDF, composed.getMaterial, camPos, camTarget, camFov, s.width, s.height, s.spp);
      return { pass: true, pixels: out.pixels, depth: out.depth }; // RGB-only (w·h·3)
    }),
  });

  const res = await router.route(spec); // throws if every tier fails / budget exhausted

  // Encode: full pipeline (postprocess) or linear→bytes passthrough.
  const pipeline = opts.pipeline || createDefaultPipeline(); // same values cli.js:128-133 sets
  const bytes = postprocess
    ? applyFullPipeline(res.pixels, width, height, pipeline, time)
    : floatToUint8(toRGBAFloat(res.pixels, width, height));

  // qa-gates BEFORE savePNG — schema → stats, stop-first-FAIL (M5: no warp-fold).
  const gates = runGates({ pixels: bytes, width, height, seed }, [
    { name: 'schema', fn: (o) => gateSchema(o, ['pixels', 'width', 'height']) },
    { name: 'stats', fn: (o) => gateStats(sampleLuma(o.pixels), { min: 0, max: 255, maxStd: 255 }) },
  ]);
  if (!gates.pass) {
    throw new Error(`qa-gate FAIL [${gates.failedGate}]: ${JSON.stringify(gates.detail)}`);
  }

  let sidecar = null;
  if (output) {
    const outSidecar = `${output}.json`;
    await scheduler.schedule('critical', async () => {
      mkdirSync(dirname(output), { recursive: true });
      savePNG(bytes, width, height, output);
      // Provenance sidecar `${output}.json` (seed-protocol provenanceSidecar).
      const prov = provenanceSidecar({
        prompt: opts.prompt ?? opts.id ?? spec.kind,
        seed,
        modelId: 'vengiance',
        version: opts.version ?? '1',
        params: {
          width,
          height,
          time,
          spp,
          tier: res.tier,
          renderer: res.tier === 'big' ? 'pathtracer' : 'raymarch',
          postprocess,
          pipeline,
        },
        validator: 'qa-gates(schema,stats)',
        license: opts.license ?? 'unknown',
        cost: num(opts.cost, 0),
      });
      writeFileSync(outSidecar, JSON.stringify(prov, null, 2));
    });
    sidecar = outSidecar;
  }

  return {
    ok: true,
    tier: res.tier,
    seed,
    width,
    height,
    pixels: bytes,
    gates,
    budget: spec.budget,
    audit: router.audit,
    output,
    sidecar,
  };
}

export default renderTo;
