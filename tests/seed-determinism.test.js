// vengiance/tests/seed-determinism.test.js
// Finding C2: opts.seed threading — same-seed → same-output, no-seed path intact.
// Harness mirrors vengiance/tests/genre-layer.test.js (node:test + strict assert).
// NOTE: lib/vengiance-connect/seed-system.ts is TypeScript and NOT trivially
// requireable from plain node, so generate.js carries a small local
// FNV-1a + mulberry32 (seed-system.ts untouched).

import test from 'node:test';
import assert from 'node:assert/strict';

import { generate, generateImage, generateSeeded } from '../generate.js';

const PROMPT = 'neon city skyline at night';
const SMALL = { width: 48, height: 32 };

function pngBytes(out) {
  assert.ok(Buffer.isBuffer(out.data), 'Node data should be a Buffer');
  return out.data;
}

test('image seeded determinism: same seed → identical PNG bytes', () => {
  const a = generateImage(PROMPT, { ...SMALL, seed: 'seed-123' });
  const b = generateImage(PROMPT, { ...SMALL, seed: 'seed-123' });
  assert.equal(a.seed, 'seed-123');
  assert.equal(b.seed, 'seed-123');
  assert.ok(pngBytes(a).equals(pngBytes(b)), 'same seed must give byte-identical PNG');
  assert.ok(
    Buffer.from(a.frameBuffer.data).equals(Buffer.from(b.frameBuffer.data)),
    'same seed must give identical framebuffer pixels'
  );
});

test('image seeds diverge: different seeds → different output', () => {
  const a = generateImage('white noise static', { ...SMALL, seed: 'seed-A' });
  const b = generateImage('white noise static', { ...SMALL, seed: 'seed-B' });
  assert.ok(!pngBytes(a).equals(pngBytes(b)), 'different seeds should diverge');
});

test('numeric seed is deterministic too', () => {
  const a = generateImage(PROMPT, { ...SMALL, seed: 12345 });
  const b = generateImage(PROMPT, { ...SMALL, seed: 12345 });
  assert.ok(pngBytes(a).equals(pngBytes(b)), 'numeric seed must be deterministic');
});

test('no-seed path works and keeps legacy shape', () => {
  const a = generateImage(PROMPT, { ...SMALL });
  const b = generate(PROMPT === PROMPT ? 'image' : 'image', PROMPT, { ...SMALL });
  for (const out of [a, b]) {
    assert.equal(out.format, 'png');
    assert.equal(out.mime, 'image/png');
    assert.equal(out.filename, 'vengiance-image.png');
    assert.equal(out.width, SMALL.width);
    assert.equal(out.height, SMALL.height);
    assert.ok(out.data.length > 0, 'PNG bytes must be non-empty');
    assert.ok(out.frameBuffer.data.length === SMALL.width * SMALL.height * 4);
    assert.ok(!('seed' in out), 'unseeded output must not gain a seed field');
  }
});

test('generateSeeded wrapper matches opts.seed threading', () => {
  const viaWrapper = generateSeeded('image', PROMPT, 'seed-123', { ...SMALL });
  const viaOpts = generateImage(PROMPT, { ...SMALL, seed: 'seed-123' });
  assert.ok(pngBytes(viaWrapper).equals(pngBytes(viaOpts)), 'wrapper must equal direct seeded call');
  // Alternate (prompt, seed, type, opts) overload resolves the same way.
  const alt = generateSeeded(PROMPT, 'seed-123', 'image', { ...SMALL });
  assert.ok(pngBytes(alt).equals(pngBytes(viaOpts)), 'alternate overload must match');
});
