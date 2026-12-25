// End-to-end smoke (Phase 10, doc27 addendum 9) — STATUS: FILLED.
//
// Proves M1 through the REAL CLI: procedural 240×135 config →
// `node vengiance/cli.js render` with postprocess ON (the default path) →
// assert exit 0, the postprocess log line, and PNG magic + IHDR dimensions.
// No downloads, no fixtures on disk (everything procedural), total runtime
// budget < 3 minutes. Exit 0 = pass, any assertion = non-zero exit.

import { spawnSync } from 'child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'fs';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const vengianceDir = dirname(dirname(fileURLToPath(import.meta.url))); // …/vengiance
const W = 240;
const H = 135;
const BUDGET_MS = 180_000; // 3 minutes for the whole file

function assert(cond, msg) {
  if (!cond) {
    console.error(`RENDER-E2E FAIL: ${msg}`);
    process.exit(1);
  }
}

// ── procedural config (scene-composer defaults fill the rest) ────────────────
const config = {
  name: 'e2e-smoke',
  seed: 42,
  terrain: { type: 'hills', width: 120, depth: 120, heightScale: 5 },
  sky: { preset: 'clear', timeOfDay: 12 },
  camera: { type: 'perspective', position: [0, 6, 15], target: [0, 0, 0], fov: 55 },
  lighting: { sunAngle: [0.5, 0.8, 0.3], sunIntensity: 2.5, ambientIntensity: 0.6 },
  render: { maxSteps: 80, surfaceDist: 0.004 },
};

const t0 = Date.now();
const dir = mkdtempSync(join(tmpdir(), 'vengiance-e2e-'));
try {
  const cfgPath = join(dir, 'scene.json');
  const pngPath = join(dir, 'frame.png');
  writeFileSync(cfgPath, JSON.stringify(config));

  // ── real CLI, postprocess ON (cli.js only skips it for --postprocess off) ──
  const res = spawnSync(
    process.execPath,
    [join(vengianceDir, 'cli.js'), 'render', cfgPath, pngPath, String(W), String(H)],
    { cwd: vengianceDir, encoding: 'utf8', timeout: BUDGET_MS }
  );
  const stdout = res.stdout || '';
  const stderr = res.stderr || '';
  if (res.status !== 0) {
    console.error(stdout);
    console.error(stderr);
  }
  assert(res.status === 0, `CLI exited ${res.status} (signal ${res.signal})`);
  assert(/Postprocessing/.test(stdout), 'postprocess ON path not logged (M1 chain not reached)');
  assert(/Done/.test(stdout), 'CLI did not report Done');

  // ── PNG validity: magic + IHDR dimensions ─────────────────────────────────
  assert(existsSync(pngPath), 'output PNG missing');
  const png = readFileSync(pngPath);
  assert(png.length > 0, 'output PNG is empty');
  const magic = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < magic.length; i++) assert(png[i] === magic[i], `PNG magic byte ${i} wrong`);
  assert(png.toString('ascii', 12, 16) === 'IHDR', 'PNG IHDR chunk missing');
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  assert(width === W && height === H, `IHDR ${width}x${height} != ${W}x${H}`);

  const elapsed = Date.now() - t0;
  assert(elapsed < BUDGET_MS, `runtime ${elapsed}ms exceeded 3-minute budget`);
  console.log(`RENDER-E2E OK — ${W}x${H} png=${png.length}B in ${elapsed}ms (postprocess ON, CLI exit 0)`);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
