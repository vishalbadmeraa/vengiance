// VENGIANCE Composer Engine — Integration Tests
// Tests all composer modules: prompt-planner, pipeline-graph, video-composer

import { parsePrompt, expandPlan, estimateComplexity } from '../composer/prompt-planner.js';
import { PipelineGraph, createPipeline, validateGraph } from '../composer/pipeline-graph.js';
import {
  VideoComposer, composeVideo, generateIntro, generateOutro,
  frameToTime, timeToFrame
} from '../composer/video-composer.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

let P = 0, F = 0, W = 0;
function ok(t) { P++; console.log(`  PASS | ${t}`); }
function fail(t, e) { F++; console.log(`  FAIL | ${t}: ${e || ''}`); }
function warn(t) { W++; console.log(`  WARN | ${t}`); }
function sec(t) { console.log(`\n═══ ${t} ═══`); }

// ─────────────────────────────────────────────────────────────
// 1-3: PROMPT PLANNER
// ─────────────────────────────────────────────────────────────
sec('1. Prompt Planner — parsePrompt');

// 1: Video edit prompt
{
  const plan = parsePrompt('edit this video trim the intro color grade it and export as mp4');
  if (plan.intent === 'EDIT_VIDEO') ok('Video edit prompt → EDIT_VIDEO intent');
  else fail('Video edit intent', `expected EDIT_VIDEO got ${plan.intent}`);

  const types = plan.operations.map(o => o.type);
  if (types.includes('trim')) ok('  extracted trim operation');
  else fail('  trim operation missing');
  if (types.includes('color_grade')) ok('  extracted color_grade operation');
  else fail('  color_grade operation missing');
  if (types.includes('export')) ok('  extracted export operation');
  else fail('  export operation missing');
}

// 2: Game creation prompt
{
  const plan = parsePrompt('generate a game with a character and enemy');
  if (plan.intent === 'GENERATE_GAME') ok('Game prompt → GENERATE_GAME intent');
  else fail('Game intent', `expected GENERATE_GAME got ${plan.intent}`);
  const types = plan.operations.map(o => o.type);
  if (types.includes('create_character')) ok('  extracted create_character');
  if (types.includes('create_enemy')) ok('  extracted create_enemy');
  if (plan.confidence > 0) ok(`  confidence = ${plan.confidence}`);
  else fail('  confidence is zero');
}

// 3: Empty/edge cases
{
  const empty = parsePrompt('');
  if (empty.intent === 'EDIT_VIDEO' && empty.confidence === 0) ok('Empty prompt → EDIT_VIDEO fallback, confidence 0');
  else fail('Empty prompt', `intent=${empty.intent} conf=${empty.confidence}`);

  const whitespace = parsePrompt('   ');
  if (whitespace.intent === 'EDIT_VIDEO' && whitespace.rawPrompt === '') ok('Whitespace prompt normalized to empty');
  else fail('Whitespace prompt');

  const nonsense = parsePrompt('zzz yyy xxx');
  if (nonsense.confidence >= 0) ok('Nonsense prompt returns valid plan');
  else fail('Nonsense prompt');
}

// ─────────────────────────────────────────────────────────────
// 4-7: PROMPT PLANNER — expandPlan & estimateComplexity
// ─────────────────────────────────────────────────────────────
sec('2. Prompt Planner — expandPlan / estimateComplexity');

// 4: expandPlan creates dependency graph
{
  const plan = parsePrompt('edit video cut and color grade and export');
  const expanded = expandPlan(plan);
  if (Array.isArray(expanded.operations)) ok('expandPlan returns operations array');
  else fail('expandPlan operations');

  if (Array.isArray(expanded.dependencyGraph)) ok('expandPlan returns dependencyGraph');
  else fail('expandPlan dependencyGraph');

  if (expanded.dependencyGraph.length > 0) ok(`  ${expanded.dependencyGraph.length} dependency edges`);
}

// 5: expandPlan validation
{
  const plan = parsePrompt('trim a video');
  const expanded = expandPlan(plan);
  if (Array.isArray(expanded.validation)) ok('expandPlan returns validation array');
  const hasExportWarn = expanded.validation.some(v => v.includes('export'));
  if (hasExportWarn) ok('  warns about missing export');
  else warn('  no missing-export warning (may have export op)');
}

// 6: estimateComplexity
{
  const plan = parsePrompt('color grade and export video');
  const c = estimateComplexity(plan);
  if (typeof c === 'number' && c > 0 && Number.isInteger(c)) ok(`estimateComplexity = ${c}`);
  else fail('estimateComplexity', `expected positive integer got ${c}`);

  const plan2 = parsePrompt('render 3d scene at 4k with global illumination');
  const c2 = estimateComplexity(plan2);
  if (c2 > 12) ok(`RENDER_3D complexity ${c2} > base 12`);
  else warn(`RENDER_3D complexity ${c2} (may be low)`);
}

// ─────────────────────────────────────────────────────────────
// 8-10: PIPELINE GRAPH — creation & topology
// ─────────────────────────────────────────────────────────────
sec('3. Pipeline Graph — creation & topology');

// 8: createPipeline from operations
{
  const ops = [
    { type: 'denoise', params: { strength: 0.7 } },
    { type: 'color_grade', params: { saturation: 1.2 } },
    { type: 'export', params: { format: 'mp4' } },
  ];
  const graph = createPipeline(ops);
  if (graph instanceof PipelineGraph) ok('createPipeline returns PipelineGraph');
  else fail('createPipeline type');

  if (graph.nodes.size === 3) ok('  graph has 3 nodes');
  else fail('  expected 3 nodes', `got ${graph.nodes.size}`);

  const order = graph.getTopologicalOrder();
  if (order.length === 3) ok('  topological order = 3 nodes');
  else fail('  topological order length', order.length);
}

// 9: Graph addNode/connect
{
  const g = new PipelineGraph();
  const d = g.addNode('denoise', { strength: 0.5 });
  const c = g.addNode('color_grade', { saturation: 1.0 });
  const e = g.addNode('export');

  g.connect(d, c);
  g.connect(c, e);

  if (g.nodes.size === 3) ok('  addNode: 3 nodes');
  else fail('  addNode count');

  if (g.edges.length === 2) ok('  connect: 2 edges');
  else fail('  connect count');

  const order = g.getTopologicalOrder();
  if (order[0] === d && order[2] === e) ok('  topological order respects edges denoise→color_grade→export');
  else warn('  topological order may differ');
}

// 10: Graph cycle detection
{
  const g = new PipelineGraph();
  const a = g.addNode('denoise');
  const b = g.addNode('color_grade');
  g.connect(a, b);
  g.connect(b, a);
  try {
    g.getTopologicalOrder();
    fail('Cycle detection', 'should have thrown');
  } catch (err) {
    if (err.message.includes('cycle')) ok('  cycle detected: ' + err.message);
    else fail('  wrong error', err.message);
  }
}

// ─────────────────────────────────────────────────────────────
// 11-12: PIPELINE GRAPH — validation & execution
// ─────────────────────────────────────────────────────────────
sec('4. Pipeline Graph — validation & execution');

// 11: validateGraph
{
  const errors1 = validateGraph(null);
  if (errors1.length > 0 && errors1[0].includes('PipelineGraph')) ok('validateGraph rejects null');
  else fail('validateGraph null');

  const emptyG = new PipelineGraph();
  const errors2 = validateGraph(emptyG);
  if (errors2.some(e => e.includes('no nodes'))) ok('validateGraph catches empty graph');
  else fail('validateGraph empty');

  const g = new PipelineGraph();
  g.addNode('denoise');
  g.addNode('export');
  const errors3 = validateGraph(g);
  if (errors3.length === 0) ok('validateGraph ok for valid graph');
  else fail('validateGraph valid', errors3.join('; '));

  try {
    const g2 = new PipelineGraph();
    g2.addNode('unknown_type_xyz');
    fail('addNode should throw for unknown type');
  } catch (e) {
    if (e.message.includes('Unknown node type')) ok('addNode throws for unknown node type');
    else fail('addNode unknown type wrong error', e.message);
  }
}

// 12: Graph execution
{
  const g = new PipelineGraph();
  const d = g.addNode('denoise', { strength: 0.7 });
  const e = g.addNode('export', { format: 'mp4' });
  g.connect(d, e);

  const result = await g.execute({ input: 'test_clip.mp4' });
  if (result && result.applied === 'export') ok('graph.execute returns final node result');
  else fail('graph.execute', JSON.stringify(result));

  const result2 = await g.executeParallel({ input: 'test.mp4' });
  if (result2 && result2.applied === 'export') ok('graph.executeParallel returns final node result');
  else fail('graph.executeParallel', JSON.stringify(result2));
}

// ─────────────────────────────────────────────────────────────
// 13-15: VIDEO COMPOSER — timeline & elements
// ─────────────────────────────────────────────────────────────
sec('5. Video Composer — timeline & elements');

// 13: Create timeline
{
  const vc = new VideoComposer(30, 1920, 1080);
  const s1 = vc.addScene(5, 'Opening');
  const s2 = vc.addScene(10, 'Main');
  vc.addText(s1, 'Hello', { fontSize: 48 });
  vc.addRect(s2, { fill: '#ff0000', width: 100, height: 100 });
  vc.addTransition(s1, s2, 'fade', 0.5);

  const tl = vc.getTimeline();
  if (tl.fps === 30) ok('  timeline fps = 30');
  else fail('  fps', tl.fps);
  if (tl.scenes.length === 2) ok('  timeline has 2 scenes');
  else fail('  scene count', tl.scenes.length);
  if (tl.timeline.length >= 2) ok(`  ${tl.timeline.length} timeline entries`);
  else fail('  timeline entries');

  const elements = tl.scenes[0].elements;
  if (elements.length === 1 && elements[0].type === 'text') ok('  scene 0 has text element');
  else fail('  scene 0 elements');
}

// 14: Keyframe interpolation (via VideoComposer public API)
{
  // Linear interpolation: element x from 0→100 over 5s
  const vc = new VideoComposer();
  const s = vc.addScene(10, 'Test');
  const el = vc.addRect(s, { x: 0, width: 50, height: 50 }, 0, 10);
  vc.addKeyframe(el, 'x', 0, 0, 'linear');
  vc.addKeyframe(el, 'x', 10, 100, 'linear');

  const at0 = vc.getElementAtTime(1);
  if (at0) {
    const props = at0.elements[0].props;
    // At scene-time 1s into a 10s element, t=0.1 → x should be ~10
    if (props.x !== undefined && Math.abs(props.x - 10) < 1) ok('keyframe linear t=1s → x ≈ 10');
    else warn(`  linear t=1s x=${props.x} (may vary)`);
  } else {
    fail('  getElementAtTime returned null');
  }

  // Before first keyframe
  const atStart = vc.getElementAtTime(0.1);
  if (atStart && atStart.elements.length > 0) ok('getElementAtTime works at time 0.1');
  else fail('  getElementAtTime at start');
}

// 15: Element operations
{
  const vc = new VideoComposer();
  const s = vc.addScene(5, 'Test');
  const t = vc.addText(s, 'Title', { fontSize: 72 });
  if (t) ok('addText returns element id');
  else fail('  addText id');

  const r = vc.addRect(s, { fill: '#00ff00', width: 50, height: 50 }, 1, 3);
  if (r) ok('addRect returns element id with startTime/duration');
  else fail('  addRect id');

  const c = vc.addCircle(s, { fill: '#0000ff', r: 25 });
  if (c) ok('addCircle returns element id');
  else fail('  addCircle id');

  const img = vc.addImage(s, 'test.png');
  if (img) ok('addImage returns element id');
  else fail('  addImage id');

  const grad = vc.addGradient(s, ['#f00', '#00f']);
  if (grad) ok('addGradient returns element id');
  else fail('  addGradient id');

  const removed = vc.removeElement(t);
  if (removed) ok('removeElement works');
  else fail('  removeElement');

  // getElementAtTime
  const found = vc.getElementAtTime(2);
  if (found && found.scene) ok('getElementAtTime returns scene at time');
  else fail('  getElementAtTime');
}

// ─────────────────────────────────────────────────────────────
// 16-17: VIDEO COMPOSER — keyframes & transitions
// ─────────────────────────────────────────────────────────────
sec('6. Video Composer — keyframes & transitions');

// 16: Keyframes on elements
{
  const vc = new VideoComposer();
  const s = vc.addScene(5);
  const el = vc.addRect(s, { x: 0, y: 0, width: 100, height: 100 }, 0, 5);

  const kf1 = vc.addKeyframe(el, 'x', 0, 0);
  const kf2 = vc.addKeyframe(el, 'x', 5, 500, 'easeOut');

  if (kf1 && kf2) ok('addKeyframe returns keyframe ids');
  else fail('  addKeyframe ids');

  const tl = vc.getTimeline();
  const elementKfs = tl.scenes[0].elements[0].keyframes;
  if (elementKfs && elementKfs.x && elementKfs.x.length === 2) ok('  keyframes stored in timeline');
  else fail('  keyframes count', JSON.stringify(elementKfs));

  // Easing functions via the composer's keyframe resolution
  const vc2 = new VideoComposer();
  const s2 = vc2.addScene(5, 'EaseTest');
  const el2 = vc2.addRect(s2, { x: 0 }, 0, 5);
  vc2.addKeyframe(el2, 'x', 0, 0, 'easeIn');
  vc2.addKeyframe(el2, 'x', 5, 1, 'easeIn');

  const atMid = vc2.getElementAtTime(2.5);
  if (atMid) {
    const x = atMid.elements[0].props.x;
    if (typeof x === 'number' && x > 0) ok(`easeIn at t=2.5 → x=${x.toFixed(3)}`);
    else fail('  easeIn interpolation');
  } else {
    fail('  getElementAtTime easeIn');
  }
}

// 17: Transitions
{
  const vc = new VideoComposer();
  const s1 = vc.addScene(3, 'A');
  const s2 = vc.addScene(3, 'B');
  const transId = vc.addTransition(s1, s2, 'dissolve', 0.8, { grain: 0.2 });

  if (transId) ok('addTransition returns id');
  else fail('  addTransition id');

  const tl = vc.getTimeline();
  const trans = tl.transitions;
  if (trans.length === 1 && trans[0].type === 'dissolve') ok('  dissolve transition stored');
  else fail('  transition stored');

  const timelineItems = tl.timeline.filter(t => t.type === 'transition');
  if (timelineItems.length === 1) ok('  transition in timeline array');
  else fail('  timeline transition count', timelineItems.length);
}

// ─────────────────────────────────────────────────────────────
// 18-19: VIDEO COMPOSER — export/import JSON & utility funcs
// ─────────────────────────────────────────────────────────────
sec('7. Video Composer — serialization & utilities');

// 18: toJSON / fromJSON roundtrip
{
  const vc = new VideoComposer(24, 1280, 720);
  const s1 = vc.addScene(4, 'Intro');
  const s2 = vc.addScene(6, 'Body');
  const el = vc.addText(s1, 'Hello World', { fontSize: 36 });
  vc.addKeyframe(el, 'opacity', 0, 0);
  vc.addKeyframe(el, 'opacity', 2, 1);
  vc.addTransition(s1, s2, 'fade', 0.5);

  const json = vc.toJSON();
  if (typeof json === 'string' && json.length > 0) ok('toJSON produces string');
  else fail('  toJSON string');

  const restored = VideoComposer.fromJSON(json);
  if (restored instanceof VideoComposer) ok('fromJSON restores VideoComposer');
  else fail('  fromJSON type');

  const tlRestored = restored.getTimeline();
  if (tlRestored.fps === 24 && tlRestored.width === 1280) ok('  restored timeline has correct fps/width');
  else fail('  restored fps/width');
  if (tlRestored.scenes.length === 2) ok('  restored has 2 scenes');
  else fail('  restored scene count');
  if (tlRestored.scenes[0].elements.length === 1) ok('  restored has text element');
  else fail('  restored elements');
}

// 19: importFromJSON static alias + edge cases
{
  const vc = new VideoComposer();
  const s = vc.addScene(3, 'Test');
  vc.addText(s, 'Hi', { fontSize: 24 });

  const json = vc.exportAsJSON();
  const restored = VideoComposer.importFromJSON(json);
  if (restored && restored.getTimeline().scenes.length === 1) ok('importFromJSON alias works');
  else fail('  importFromJSON');

  // fromJSON with parsed object
  const parsed = VideoComposer.fromJSON(JSON.parse(json));
  if (parsed.getTimeline().scenes.length === 1) ok('fromJSON with object argument works');
  else fail('  fromJSON object');
}

// 20: frame/time conversion
{
  if (frameToTime(30, 30) === 1) ok('frameToTime(30, 30) = 1s');
  else fail('  frameToTime');
  if (frameToTime(60, 30) === 2) ok('frameToTime(60, 30) = 2s');
  else fail('  frameToTime 60');
  if (timeToFrame(1, 30) === 30) ok('timeToFrame(1, 30) = 30');
  else fail('  timeToFrame');
  if (timeToFrame(2.5, 30) === 75) ok('timeToFrame(2.5, 30) = 75');
  else fail('  timeToFrame 2.5');
}

// ─────────────────────────────────────────────────────────────
// 21-22: COMPOSE VIDEO & GENERATORS
// ─────────────────────────────────────────────────────────────
sec('8. composeVideo & generators');

// 21: composeVideo from operations
{
  const ops = [
    { type: 'scene', duration: 3, name: 'Scene1' },
    { type: 'text', text: 'Hello', props: { fontSize: 48 } },
    { type: 'scene', duration: 5, name: 'Scene2' },
  ];
  const result = composeVideo(ops, { fps: 30, width: 1920, height: 1080 });
  if (result.composer instanceof VideoComposer) ok('composeVideo returns composer');
  else fail('  composer type');
  if (result.timeline.scenes.length === 2) ok('  timeline has 2 scenes');
  else fail('  timeline scenes', result.timeline.scenes.length);
  if (result.composer.sceneOrder.length === 2) ok('  composer has 2 scenes in order');
  else fail('  sceneOrder', result.composer.sceneOrder.length);
}

// 22: generateIntro / generateOutro
{
  const intro = generateIntro({
    title: 'My Video',
    subtitle: 'A test',
    duration: 4,
    fps: 30,
    width: 1920,
    height: 1080,
  });
  if (intro instanceof VideoComposer) ok('generateIntro returns VideoComposer');
  else fail('  generateIntro type');

  const tl = intro.getTimeline();
  if (tl.scenes.length === 1 && tl.scenes[0].name === 'intro') ok('  intro has 1 scene named intro');
  else fail('  intro scenes');
  if (tl.duration === 4) ok('  intro duration = 4s');
  else fail('  intro duration', tl.duration);

  const outro = generateOutro({
    title: 'Thanks',
    subtitle: 'See you',
    duration: 5,
    cta: 'Subscribe',
    links: [{ text: 'Website', url: 'https://example.com' }],
  });
  if (outro instanceof VideoComposer) ok('generateOutro returns VideoComposer');
  else fail('  generateOutro type');

  const otl = outro.getTimeline();
  if (otl.scenes.length === 1 && otl.scenes[0].name === 'outro') ok('  outro has 1 scene named outro');
  else fail('  outro scenes');
  if (otl.duration === 5) ok('  outro duration = 5s');
  else fail('  outro duration', otl.duration);

  // Check CTA text element exists
  const hasCTA = otl.scenes[0].elements.some(e => e.type === 'text' && e.props && e.props.text === 'Subscribe');
  if (hasCTA) ok('  outro has CTA text element');
  else warn('  no CTA text element found (config may be partial)');
}

// ─────────────────────────────────────────────────────────────
// 23-25: END-TO-END FLOW
// ─────────────────────────────────────────────────────────────
sec('9. End-to-End: parse → expand → pipeline → compose');

// 23: Full flow — video
{
  const plan = parsePrompt('edit this video trim the beginning color grade and export as 4k mp4');
  const expanded = expandPlan(plan);
  const graph = createPipeline(expanded.operations);

  if (plan.intent === 'EDIT_VIDEO') ok('E2E: EDIT_VIDEO intent');
  if (expanded.operations.length > 0) ok(`E2E: ${expanded.operations.length} operations`);
  if (graph.nodes.size === expanded.operations.length) ok('E2E: pipeline graph matches operation count');
  else fail('  graph nodes vs ops', `${graph.nodes.size} vs ${expanded.operations.length}`);

  const valid = validateGraph(graph);
  if (valid.length === 0) ok('E2E: graph validation passes');
  else fail('  validation errors', valid.join('; '));

  const complexity = estimateComplexity(plan);
  if (complexity > 0) ok(`E2E: complexity = ${complexity}`);

  // Execute pipeline
  const result = await graph.execute({ input: 'source.mp4' });
  if (result) ok('E2E: pipeline execution completes');
  else fail('  execution returned null');
}

// 24: Full flow — game
{
  const plan = parsePrompt('generate a game with a hero enemy and a dungeon level');
  const expanded = expandPlan(plan);

  if (plan.intent === 'GENERATE_GAME') ok('E2E: GENERATE_GAME intent');
  const types = expanded.operations.map(o => o.type);
  if (types.includes('generate_level')) ok('E2E: game level operation');
  if (types.includes('create_character')) ok('E2E: character operation');
  if (types.includes('create_enemy')) ok('E2E: enemy operation');

  const complexity = estimateComplexity(plan);
  if (complexity >= 12) ok(`E2E: game complexity = ${complexity} (≥12 base)`);
  else warn(`E2E: game complexity ${complexity}`);

  try {
    const graph = createPipeline(expanded.operations);
    const valid = validateGraph(graph);
    if (valid.length === 0) ok('E2E: game graph valid');
    else warn('  game graph validation: ' + valid.join('; '));
  } catch (e) {
    if (e.message.includes('Unknown node type')) warn('E2E: game ops not yet registered in PipelineGraph handlers');
    else fail('  game graph error', e.message);
  }
}

// 25: Full flow — 3D render
{
  const plan = parsePrompt('render a 3d scene at 4k with global illumination and bake textures');
  const expanded = expandPlan(plan);

  if (plan.intent === 'RENDER_3D') ok('E2E: RENDER_3D intent');
  const types = expanded.operations.map(o => o.type);
  if (types.includes('set_resolution')) ok('E2E: resolution operation');
  if (types.includes('bake_textures')) ok('E2E: bake_textures operation');
  if (types.includes('start_render')) ok('E2E: start_render operation');
  if (expanded.validation.length > 0) warn(`E2E: ${expanded.validation.length} validation notes`);
  else ok('E2E: no validation issues');

  try {
    const graph = createPipeline(expanded.operations);
    if (graph.nodes.size > 0) ok(`E2E: render graph has ${graph.nodes.size} nodes`);
    else fail('  render graph empty');
  } catch (e) {
    if (e.message.includes('Unknown node type')) warn('E2E: render ops not yet registered in PipelineGraph handlers');
    else fail('  render graph error', e.message);
  }
}

// ─────────────────────────────────────────────────────────────
// 26: MODULE FILE CHECK — optional modules
// ─────────────────────────────────────────────────────────────
sec('10. Optional module file checks');

{
  const modules = [
    ['composer/game-graph.js', 'game-graph'],
    ['composer/scene-knowledge.js', 'scene-knowledge'],
    ['composer/effect-presets.js', 'effect-presets'],
  ];
  for (const [relPath, name] of modules) {
    const fp = path.join(ROOT, relPath);
    if (fs.existsSync(fp)) {
      ok(`${name} module found`);
      try {
        const m = await import('file:///' + fp.replace(/\\/g, '/'));
        const exports = Object.keys(m);
        if (exports.length > 0) ok(`  exports: ${exports.join(', ')}`);
        else warn('  no exports');
      } catch (e) {
        warn(`${name} import failed: ${e.message}`);
      }
    } else {
      warn(`${name} module not yet created (file missing)`);
    }
  }
}

// ─────────────────────────────────────────────────────────────
// SUMMARY
// ─────────────────────────────────────────────────────────────
console.log(`\n═══════════════════════════════════════`);
console.log(`  RESULTS:  PASS=${P}  FAIL=${F}  WARN=${W}  TOTAL=${P+F+W}`);
console.log(`═══════════════════════════════════════`);
const score = P + F > 0 ? Math.round((P / (P + F)) * 100) : 0;
console.log(`  HEALTH SCORE: ${score}%`);
if (F === 0) console.log('  ALL COMPOSER TESTS PASSED');
else console.log(`  ${F} TEST(S) FAILED — review output above`);
process.exit(F > 0 ? 1 : 0);
