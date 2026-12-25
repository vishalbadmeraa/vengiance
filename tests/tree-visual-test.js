import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { generateTreeStructure, SPECIES_PRESETS } from '../core/math/weber-penn.js';

let createCanvas;
try {
  const canvas = await import('canvas');
  createCanvas = canvas.createCanvas;
} catch {
  createCanvas = null;
}

const EXTRA_SPECIES = {
  aspen: { ...SPECIES_PRESETS.birch, trunkLength: [8, 12], leafDensity: 200, leafSize: [0.25, 0.4] },
  ash: { ...SPECIES_PRESETS.oak, primaryCount: [5, 8], leafSize: [0.3, 0.45] },
  cherry: { ...SPECIES_PRESETS.maple, trunkLength: [5, 9], canopySpread: 1.4, leafSize: [0.2, 0.35] },
  holly: { ...SPECIES_PRESETS.oak, trunkLength: [4, 7], leafDensity: 120, leafSize: [0.15, 0.25] },
};

const ALL_SPECIES = { ...SPECIES_PRESETS, ...EXTRA_SPECIES };
const SPECIES_NAMES = Object.keys(ALL_SPECIES);

const VIEWS = [
  { name: 'front', angle: 0 },
  { name: 'side', angle: Math.PI / 2 },
  { name: 'angled', angle: Math.PI / 4 },
];

const SIZE = 512;
const BG_SKY_TOP = '#87CEEB';
const BG_SKY_BOT = '#E0F0FF';
const BG_GROUND = '#4A7A3D';
const BARK_COLORS = ['#5C3D2E', '#6B4423', '#7A5233'];
const LEAF_FILL = 'rgba(34, 120, 34, 0.7)';

function seededRng(seed) {
  let s = seed;
  return () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
}

function renderTree2D(treeStructure, viewAngle, size) {
  if (!createCanvas) return null;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 0, size);
  grad.addColorStop(0, BG_SKY_TOP);
  grad.addColorStop(1, BG_SKY_BOT);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = BG_GROUND;
  ctx.fillRect(0, size * 0.8, size, size * 0.2);

  const cos = Math.cos(viewAngle);
  const sin = Math.sin(viewAngle);
  const focal = size * 2;
  const center = size / 2;

  const sorted = [...treeStructure.branches].sort((a, b) => b.depth - a.depth);

  for (const branch of sorted) {
    const sx = branch.start[0] * cos + branch.start[2] * sin;
    const sz = -branch.start[0] * sin + branch.start[2] * cos;
    const ex = branch.end[0] * cos + branch.end[2] * sin;
    const ez = -branch.end[0] * sin + branch.end[2] * cos;

    if (!branch.end) {
      branch.end = [
        branch.start[0] + branch.direction[0] * branch.length,
        branch.start[1] + branch.direction[1] * branch.length,
        branch.start[2] + branch.direction[2] * branch.length,
      ];
    }

    const x1 = (sx / (sz + focal)) * focal + center;
    const y1 = size - ((branch.start[1] / (sz + focal)) * focal + center);
    const x2 = (ex / (ez + focal)) * focal + center;
    const y2 = size - ((branch.end[1] / (ez + focal)) * focal + center);

    const w = Math.max((branch.radius * focal) / (sz + focal), 1);

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.lineWidth = w;
    ctx.lineCap = 'round';
    ctx.strokeStyle = BARK_COLORS[Math.min(branch.depth, 2)];
    ctx.stroke();
  }

  for (const leaf of treeStructure.leaves) {
    const lx = leaf.position[0] * cos + leaf.position[2] * sin;
    const lz = -leaf.position[0] * sin + leaf.position[2] * cos;
    const x = (lx / (lz + focal)) * focal + center;
    const y = size - ((leaf.position[1] / (lz + focal)) * focal + center);
    const r = (leaf.size * focal) / (lz + focal);

    ctx.beginPath();
    ctx.arc(x, y, Math.max(r, 2), 0, Math.PI * 2);
    ctx.fillStyle = LEAF_FILL;
    ctx.fill();
  }

  return canvas;
}

function toPngBuffer(canvas) {
  return canvas.toBuffer('image/png');
}

function heightStr(bounds) {
  return (bounds.max[1] - bounds.min[1]).toFixed(1);
}

function generateComparisonHtml(results) {
  const rows = results.map((r) => {
    const cells = VIEWS.map(
      (v) => `<td><img src="${r.species}_${v.name}.png" width="320" height="320" /></td>`
    ).join('');
    return `<tr>
      <td><strong>${r.species}</strong></td>
      ${cells}
      <td>${r.branches}</td>
      <td>${r.leaves}</td>
      <td>${r.height}</td>
    </tr>`;
  });

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<title>Tree Visual Test Comparison</title>
<style>
  body { font-family: sans-serif; background: #1a1a2e; color: #eee; margin: 2rem; }
  h1 { text-align: center; }
  table { border-collapse: collapse; margin: 2rem auto; }
  th, td { border: 1px solid #444; padding: 8px 12px; text-align: center; }
  th { background: #16213e; }
  td img { display: block; margin: auto; border-radius: 4px; }
  .stats { text-align: center; margin-top: 1rem; color: #aaa; }
</style>
</head>
<body>
<h1>Tree Species Visual Comparison</h1>
<table>
  <thead>
    <tr>
      <th>Species</th>
      <th>Front</th>
      <th>Side</th>
      <th>3/4 View</th>
      <th>Branches</th>
      <th>Leaves</th>
      <th>Height</th>
    </tr>
  </thead>
  <tbody>
    ${rows.join('\n    ')}
  </tbody>
</table>
<p class="stats">Generated ${new Date().toISOString()} | ${results.length} species | ${VIEWS.length} views each</p>
</body>
</html>`;
}

export async function runVisualTests(outputDir = './tree-visual-tests') {
  if (!createCanvas) {
    console.error('Canvas package not available. Install with: npm install canvas');
    console.log('Falling back to HTML-only generation (no PNG output).');
  }

  await mkdir(outputDir, { recursive: true });

  const results = [];

  for (const species of SPECIES_NAMES) {
    const rng = seededRng(42);
    const tree = generateTreeStructure(species, {}, rng);

    const branchEnds = tree.branches.map((b) => {
      if (!b.end) {
        b.end = [
          b.start[0] + b.direction[0] * b.length,
          b.start[1] + b.direction[1] * b.length,
          b.start[2] + b.direction[2] * b.length,
        ];
      }
      return b.end;
    });

    const entry = {
      species,
      branches: tree.branches.length,
      leaves: tree.leaves.length,
      height: heightStr(tree.bounds),
    };

    for (const view of VIEWS) {
      if (createCanvas) {
        const canvas = renderTree2D(tree, view.angle, SIZE);
        const buf = toPngBuffer(canvas);
        await writeFile(join(outputDir, `${species}_${view.name}.png`), buf);
      }
    }

    results.push(entry);
    console.log(`  [${species}] branches=${entry.branches} leaves=${entry.leaves} height=${entry.height}`);
  }

  const html = generateComparisonHtml(results);
  await writeFile(join(outputDir, 'comparison.html'), html);

  console.log(`\nVisual tests complete: ${results.length} species rendered.`);
  console.log(`Output: ${outputDir}/`);
  if (createCanvas) {
    console.log(`  PNGs: ${results.length * VIEWS.length} files`);
  }
  console.log(`  HTML: comparison.html`);

  return results;
}

if (process.argv[1] && process.argv[1].endsWith('tree-visual-test.js')) {
  const dir = process.argv[2] || './tree-visual-tests';
  runVisualTests(dir).catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
