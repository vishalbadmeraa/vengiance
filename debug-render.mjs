import { composeScene } from './scene-composer.js';
import { createRNG } from './index.js';
import { RayMarchRenderer } from './index.js';
import fs from 'fs';

const config = JSON.parse(fs.readFileSync('demo-forest.json','utf-8'));
const rng = createRNG(42);
const composed = composeScene(config, rng);
const lights = composed.scene.lights || [];
console.log('lights:', lights.length, lights.map(l => l.constructor?.name || typeof l));
const r = new RayMarchRenderer(64, 36);
const result = r.render(composed.getSDF, composed.getMaterial, [0,4,18], [0,2,0], 55, lights);
console.log('pixels type:', result.pixels.constructor.name, 'length:', result.pixels.length);
let nonZero = 0, maxVal = 0;
for (let i = 0; i < result.pixels.length; i++) {
  if (result.pixels[i] > 0) nonZero++;
  if (result.pixels[i] > maxVal) maxVal = result.pixels[i];
  if (isNaN(result.pixels[i])) { console.log('NaN at', i); break; }
}
console.log('non-zero:', nonZero, '/', result.pixels.length, 'max:', maxVal);
console.log('first 16:', Array.from(result.pixels.slice(0,16)).map(v => v.toFixed(4)));
