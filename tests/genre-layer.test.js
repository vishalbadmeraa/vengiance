// vengiance/tests/genre-layer.test.js
// Zero-model genre intelligence verification: detection, blending, per-engine plans.

import test from 'node:test';
import assert from 'node:assert/strict';

import { GENRES, GENRE_ORDER, getGenre, listGenres } from '../genres/genre-library.js';
import { scoreGenres, detectGenreBlend, blendLabel } from '../genres/genre-detector.js';
import { composeGenre, blendProfile, planImage, planAudio, planVideo, planEffects, buildFilmBrief, planObjects, resolveScenePack } from '../genres/orchestrator.js';
import { GENRE_OBJECTS, SCENE_PACKS, getScenePack, packCoverage, findObject, listAllObjects, inventoryReadiness } from '../genres/genre-objects.js';

test('all 9 genres present with required fields', () => {
  assert.equal(GENRE_ORDER.length, 9);
  for (const id of GENRE_ORDER) {
    const g = GENRES[id];
    assert.ok(g.name, `${id}.name`);
    assert.ok(g.keywords.length >= 8, `${id}.keywords`);
    assert.ok(g.palette.bg.length === 3 && g.palette.fg.length === 3, `${id}.palette`);
    assert.ok(g.grade.lut && g.grade.saturation > 0, `${id}.grade`);
    assert.ok(g.camera.moves.length >= 3, `${id}.camera`);
    assert.ok(g.music.length >= 1 && g.sfx.length >= 3, `${id}.audio`);
    assert.ok(g.archetypes.length >= 3, `${id}.archetypes`);
    assert.ok(g.archetypes.every(a => a.beats.length === 4), `${id} 4-beat structure`);
    assert.ok(g.style.startsWith('[STYLE-'), `${id}.style block`);
  }
  assert.equal(listGenres().length, 9);
  assert.ok(getGenre('horror').name === 'Horror');
});

test('detector: explicit genre words dominate', () => {
  const r = scoreGenres('a horror movie in a dark haunted house at night');
  assert.equal(r[0].id, 'horror');
  const blend = detectGenreBlend('horror thriller about a demon possession in a big city');
  assert.ok(blend.primary === 'horror' || blend.primary === 'thriller');
  assert.ok(Object.keys(blend.weights).length >= 2, 'blend has 2+ genres');
});

test('detector: blend label human-readable percentages', () => {
  const label = blendLabel('action crime heist chase through the city at night');
  assert.ok(/Action/.test(label) && /Crime/.test(label));
  assert.ok(/100%|\d+%/.test(label));
});

test('detector: no keywords → deterministic drama default', () => {
  const blend = detectGenreBlend('a thing happens');
  assert.equal(blend.primary, 'drama');
});

test('planImage: genre-aware prompt + frame + grade', () => {
  const p = planImage('a creepy basement scene for a horror clip');
  assert.equal(p.profile.primary, 'horror');
  assert.ok(p.grade.lut === 'crushed-blacks');
  assert.ok(p.frame.bg[0] < 40, 'dark horror bg');
  assert.equal(p.frame.fg[0], 120); // sick-green fg locked
});

test('planAudio: music palette + sfx fall in genre family', () => {
  const a = planAudio('romantic first meeting at sunset');
  assert.ok(a.musicPalette.includes('soft-piano') || a.musicPalette.includes('happy'));
  assert.ok(a.sfx.length >= 5);
});

test('planVideo: archetype chosen, beats 4-part, pacing present', () => {
  const v = planVideo('mountain chase documentary style');
  assert.ok(v.archetype.beats.length === 4);
  assert.ok(v.scenes.length === v.profile.archetypes.length);
  assert.ok(v.pacing.shotSeconds[0] > 0 && v.pacing.cutsPerMinute > 0);
  assert.ok(v.camera.moves.length <= 4);
});

test('planEffects: stack + grade emit for every genre', () => {
  for (const id of GENRE_ORDER) {
    const e = planEffects(`a ${GENRES[id].name.toLowerCase()} scene`);
    assert.ok(e.stack.length >= 2, `${id} effects`);
    assert.ok(e.grade.lut, `${id} lut`);
  }
});

test('buildFilmBrief: emits full 6-block model-ready brief', () => {
  const b = buildFilmBrief('final battle in the burning city, hero charge');
  const brief = b.filmBrief;
  assert.ok(brief.includes('[STYLE]'));
  assert.ok(brief.includes('[SCENE]'));
  assert.ok(brief.includes('[BEATS]'));
  assert.ok(brief.includes('[CAMERA]'));
  assert.ok(brief.includes('[LIGHT/AUDIO]'));
  assert.ok(brief.includes('[0s]') && brief.includes('[18s]'), '4 beat structure in brief');
  assert.ok(b.genreBlend.split(' · ').length >= 1);
});

test('composeGenre: one call gives every plan', () => {
  const c = composeGenre('a comedy heist documentary gone wrong, with car chases');
  assert.ok(c.primary);
  assert.ok(c.profile && c.image && c.audio && c.video && c.effects && c.brief);
  assert.ok(c.primary === 'comedy' || c.primary === 'crime' || c.primary === 'action' || c.primary === 'documentary');
});

test('composeGenre: deterministic under repeated calls', () => {
  const p1 = composeGenre('spaceship chase in neon city');
  const p2 = composeGenre('spaceship chase in neon city');
  assert.deepEqual(p1.profile.grade, p2.profile.grade);
  assert.equal(p1.video.archetype.id, p2.video.archetype.id);
});

test('blendProfile: secondary genre tints primary palette (organ co-op)', () => {
  const pure = blendProfile('pure horror film');
  const mixed = blendProfile('horror romance film');
  assert.notDeepEqual(pure.grade, mixed.grade, 'grade differs when romance pulls');
  assert.ok(mixed.camera.moves.length >= pure.camera.moves.length, 'camera vocabulary unions');
});

test('object inventory: every genre has 4 categories with usable entries', () => {
  for (const id of GENRE_ORDER) {
    const g = GENRE_OBJECTS[id];
    assert.ok(g, `${id} present`);
    assert.ok(g.environments.length >= 3, `${id}.environments`);
    assert.ok(g.props.length >= 6, `${id}.props`);
    assert.ok(g.creatures.length >= 1, `${id}.creatures`);
    assert.ok(g.dressing.length >= 8, `${id}.dressing`);
    for (const o of [...g.environments, ...g.props, ...g.creatures]) {
      assert.ok(o.name && o.gen && o.dressing, `${id}: ${o.name} fully populated`);
    }
  }
});

test('object inventory: readiness honesty — every object resolves to a known or honest-unknown generator', () => {
  const r = inventoryReadiness();
  assert.ok(r.total >= 80, `inventory size ${r.total}`);
  assert.ok(r.coveragePct >= 80, `coverage ${r.coveragePct}%`);
  const known = new Set(Object.keys(r.byGen));
  for (const gen of known) {
    assert.ok(!['', null, undefined].includes(gen), 'no empty gen keys');
  }
});

test('object inventory: scene packs resolve coverage and missing lists', () => {
  for (const [id, pack] of Object.entries(SCENE_PACKS)) {
    const cov = packCoverage(pack);
    assert.ok(cov.total >= 8, `${id} has ${cov.total} objects`);
    assert.ok(cov.coveragePct >= 70, `${id} coverage ${cov.coveragePct}%`);
    assert.ok(pack.objects.every(([name]) => findObject(pack.genre, name) !== null || findObject(pack.genre, name) === null && cov.missing.includes(name), `${id}: unknown object flagged missing`));
  }
});

test('planObjects: environmental keyword → pack + placement + coverage', () => {
  const o = planObjects('a haunted house at midnight for a horror short');
  assert.equal(o.packId, 'haunted-house');
  assert.ok(o.objects.length >= 8, 'objects placed');
  assert.ok(o.creatures.length >= 1, 'creatures placed');
  assert.ok(o.coverage.coveragePct >= 70);
  assert.ok(o.setDressing.every(s => /\d+$/.test(s) === false || s.includes('×')), 'setDressing lists counts');
});

test('planObjects: no environment match → empty deterministic plan', () => {
  const o = planObjects('abstract shapes colliding');
  assert.equal(o.packId, null);
  assert.equal(o.objects.length, 0);
  assert.deepEqual(o.setDressing, []);
});

test('planObjects: jungle keywords resolve regardless of genre phrasing', () => {
  const o = planObjects('documentary about deep rainforest wildlife');
  assert.equal(o.packId, 'jungle');
  assert.ok(o.objects.some(x => x.name === 'canopy trees'));
  assert.ok(o.creatures.some(x => x.name === 'jaguar'));
});

test('buildFilmBrief: [SET] block included with pack title', () => {
  const b = buildFilmBrief('neon city chase at night');
  assert.ok(b.filmBrief.includes('[SET]'));
  assert.ok(/Neon City/.test(b.filmBrief));
});

test('composeGenre: objects + readiness ride along in one call', () => {
  const c = composeGenre('haunted mansion horror');
  assert.ok(c.objects.packId === 'haunted-house');
  assert.ok(c.readiness.total > 0 && c.readiness.coveragePct > 0);
});