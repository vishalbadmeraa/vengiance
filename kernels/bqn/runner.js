// =============================================================================
// runner.js — Node.js wrapper for BQN evaluation
// Part of the Vritta BQN/APL Array Math System
// =============================================================================
// Evaluates BQN expressions using the @ktye/bqn package.
// Exports evalBQN() function for programmatic use.
// =============================================================================

const bqn = require('@ktye/bqn');
const fs = require('fs');
const path = require('path');

/**
 * Evaluate a BQN expression string.
 * @param {string} code - BQN source code
 * @param {object} [context] - optional context values
 * @returns {any} - evaluated result
 */
function evalBQN(code, context = {}) {
  // Build preamble with any context bindings
  const preamble = Object.entries(context)
    .map(([k, v]) => `${k} ← ${JSON.stringify(v)}`)
    .join('\n');

  const fullCode = preamble ? `${preamble}\n${code}` : code;
  return bqn.eval(fullCode);
}

/**
 * Evaluate a BQN file.
 * @param {string} filePath - path to .bqn file
 * @param {object} [context] - optional context
 * @returns {any} - last expression result
 */
function evalBQNFile(filePath, context = {}) {
  const code = fs.readFileSync(filePath, 'utf-8');
  return evalBQN(code, context);
}

/**
 * Load and evaluate all kernel modules.
 * Returns an object with all defined names.
 */
function loadKernels() {
  const kernelsDir = __dirname;
  const files = fs.readdirSync(kernelsDir)
    .filter(f => f.endsWith('.bqn'))
    .sort();

  const results = {};
  for (const file of files) {
    const filePath = path.join(kernelsDir, file);
    const name = path.basename(file, '.bqn');
    try {
      const result = evalBQNFile(filePath);
      results[name] = { status: 'ok', result };
    } catch (err) {
      results[name] = { status: 'error', error: err.message };
    }
  }
  return results;
}

// --- Test suite ---
function runTests() {
  const tests = [
    { name: 'Dot product', fn: () => {
      const r = evalBQN('⟨1,2,3⟩ Dot ⟨4,5,6⟩');
      return r === 32 ? 'PASS' : `FAIL: got ${r}`;
    }},
    { name: 'Matrix multiply', fn: () => {
      const r = evalBQN('a ← 2‿3⥊⟨1,2,3,4,5,6⟩ ⋄ b ← 3‿2⥊⟨7,8,9,10,11,12⟩ ⋄ a MatMul b');
      return r ? 'PASS' : 'FAIL: no result';
    }},
    { name: '3x3 determinant', fn: () => {
      const r = evalBQN('MatDet3 3‿3⥊⟨1,2,3,4,5,6,7,8,10⟩');
      return Math.abs(r - (-3)) < 0.001 ? 'PASS' : `FAIL: got ${r}`;
    }},
    { name: 'Cross product', fn: () => {
      const r = evalBQN('⟨1,0,0⟩ Cross ⟨0,1,0⟩');
      const arr = Array.isArray(r) ? r : (r && r.toArray ? r.toArray() : []);
      return (arr[0] === 0 && arr[1] === 0 && arr[2] === 1)
        ? 'PASS' : `FAIL: got ${JSON.stringify(arr)}`;
    }},
    { name: 'Normalize', fn: () => {
      const r = evalBQN('Normalize ⟨3,4,0⟩');
      const arr = Array.isArray(r) ? r : (r && r.toArray ? r.toArray() : []);
      return Math.abs(arr[0] - 0.6) < 0.001 ? 'PASS' : `FAIL: got ${JSON.stringify(arr)}`;
    }},
    { name: 'Quaternion multiply', fn: () => {
      const r = evalBQN('⟨1,0,0,0⟩ QuatMul ⟨1,0,0,0⟩');
      return r ? 'PASS' : 'FAIL';
    }},
    { name: 'Load all kernels', fn: () => {
      const results = loadKernels();
      const errors = Object.entries(results)
        .filter(([_, v]) => v.status === 'error')
        .map(([k, v]) => `${k}: ${v.error}`);
      return errors.length === 0
        ? `PASS (${Object.keys(results).length} kernels loaded)`
        : `FAIL: ${errors.join(', ')}`;
    }},
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      const result = test.fn();
      if (result.startsWith('PASS')) {
        console.log(`  ✓ ${test.name}: ${result}`);
        passed++;
      } else {
        console.log(`  ✗ ${test.name}: ${result}`);
        failed++;
      }
    } catch (err) {
      console.log(`  ✗ ${test.name}: EXCEPTION ${err.message}`);
      failed++;
    }
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  return failed === 0;
}

// --- CLI ---
if (require.main === module) {
  const args = process.argv.slice(2);

  if (args.includes('--test')) {
    console.log('Running BQN kernel tests...\n');
    const ok = runTests();
    process.exit(ok ? 0 : 1);
  }

  if (args.length > 0 && !args[0].startsWith('--')) {
    // Evaluate expression from command line
    const code = args.join(' ');
    try {
      const result = evalBQN(code);
      console.log(JSON.stringify(result, null, 2));
    } catch (err) {
      console.error('Error:', err.message);
      process.exit(1);
    }
    // CLI evaluation is complete; exit before the default kernel summary.
    process.exit(0);
  }

  // Default: load all kernels and print summary
  console.log('Loading BQN kernels...\n');
  const results = loadKernels();
  let ok = 0, err = 0;
  for (const [name, result] of Object.entries(results)) {
    const icon = result.status === 'ok' ? '✓' : '✗';
    console.log(`  ${icon} project: ${result.status}`);
    if (result.status === 'ok') ok++; else err++;
  }
  console.log(`\n${ok} loaded, ${err} failed`);
}

module.exports = { evalBQN, evalBQNFile, loadKernels };
