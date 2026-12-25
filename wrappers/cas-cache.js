// SKELETON → FILLED. cas-cache deep-key fix wrapper (Phase 10, checklist 5.3 /
// doc27 addendum 3, M6).
//
// BUG BEING FIXED (in the wrapper, never in the engine): the engine key
//   JSON.stringify(config, Object.keys(config).sort())
// passes a replacer ARRAY, which — per the JSON spec — applies to EVERY level
// of the walk. Nested values are therefore collapsed to {} (only top-level
// keys survive), so any two configs sharing top-level key names collide and
// distinct nested content (camera targets, bloom params, terrain seeds…) map
// to the SAME hash: false cache hits serve the wrong world.
//
// FIX: deepCanonicalize() — recursive, key-sorted, faithful stringify.
//   • objects: own enumerable keys, sorted, undefined-valued keys dropped
//   • arrays: preserved as arrays (order is content, not sorted)
//   • primitives: JSON-normalized (NaN/Infinity → null, like JSON)
// The engine's cache module is imported READ-ONLY for its memory+disk I/O;
// zero engine files are edited. Only the key computation is replaced here.
//
// DECISION: the wrapper exports both `deepCacheKey` and a drop-in `cacheKey`
// alias so callers can swap the engine import 1:1 without renaming.

import { createHash } from 'crypto';
import { createCasCache as createEngineCache } from '../../vengiance-upgrades/cas-cache.js';

/**
 * Deterministic canonical JSON for hashing.
 * Same value  →  byte-identical string, regardless of insertion order.
 * Nested structure is fully preserved (the engine's array-replacer bug).
 */
export function deepCanonicalize(value) {
  const walk = (v) => {
    if (v === null) return 'null';
    const t = typeof v;
    if (t === 'number') return Number.isFinite(v) ? JSON.stringify(v) : 'null'; // NaN/Inf → null
    if (t === 'boolean') return v ? 'true' : 'false';
    if (t === 'string') return JSON.stringify(v);
    if (t === 'bigint') return JSON.stringify(v.toString());
    if (t === 'undefined' || t === 'function' || t === 'symbol') return 'null';
    if (Array.isArray(v)) return '[' + v.map(walk).join(',') + ']'; // order preserved
    const keys = Object.keys(v).sort();
    const parts = [];
    for (const k of keys) {
      if (v[k] === undefined) continue;
      parts.push(JSON.stringify(k) + ':' + walk(v[k]));
    }
    return '{' + parts.join(',') + '}';
  };
  return walk(value);
}

/** sha256 of the canonical form — the fixed cache key. */
export function deepCacheKey(config) {
  return createHash('sha256').update(deepCanonicalize(config)).digest('hex');
}

// Drop-in name matching the engine's buggy export.
export { deepCacheKey as cacheKey };

/**
 * Same shape/contract as the engine's createCasCache (has/get/set/run with
 * .bin/.json storage and an in-memory map), but keyed with deepCacheKey.
 * Storage I/O is delegated to the engine module untouched.
 *
 * @param {string} dir cache directory (memory + disk)
 * @param {{maxMem?: number}} opts engine options
 */
export function createCasCache(dir, opts = {}) {
  const inner = createEngineCache(dir, opts); // engine read-only: has/get/set
  return {
    key: deepCacheKey,
    has: (key) => inner.has(key),
    get: (key, json = false) => inner.get(key, json),
    set: (key, value, json = false) => inner.set(key, value, json),
    // Run fn(config) only on miss; returns { value, hit, key } (engine contract).
    // Key comes from deepCanonicalize — nested configs never collide.
    async run(config, fn, runOpts = {}) {
      const key = deepCacheKey(config);
      if (inner.has(key)) return { value: inner.get(key, runOpts.json), hit: true, key };
      const value = await fn(config);
      inner.set(key, value, runOpts.json);
      return { value, hit: false, key };
    },
  };
}

export default createCasCache;
