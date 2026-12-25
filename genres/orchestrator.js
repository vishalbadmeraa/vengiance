// vengiance/genres/orchestrator.js
// THE GENRE ORCHESTRATOR — decomposes a genre blend into concrete parameters
// for every zero-model engine: generate.js parsers (image/audio/video/game),
// color grade stacks, effect stacks, camera grammar, pacing, and the 6-block
// film brief used by external models. All deterministic — no ML/AI.
//
// Analogy: atoms (generate.js + knowledge JSON) are nutrients; the 9 genre
// profiles are organs; this orchestrator is the nervous system that decides
// which organ responds, at what intensity, and how they co-operate.

import { GENRES, GENRE_ORDER } from './genre-library.js';
import { detectGenreBlend } from './genre-detector.js';
import { SCENE_PACKS, packCoverage, findObject, inventoryReadiness, getScenePack } from './genre-objects.js';

// ─── Environment keyword → scene pack resolver (the "prefab mixer" docs) ─
export const ENVIRONMENT_KEYWORDS = [
  { names: ['haunted house', 'haunted mansion', 'abandoned mansion', 'haunted'], pack: 'haunted-house' },
  { names: ['jungle', 'rainforest', 'forest', 'swamp', 'deep woods'], pack: 'jungle' },
  { names: ['neon city', 'cyberpunk', 'neon alley', 'neo city'], pack: 'neon-city' },
  { names: ['detective office', 'noir office', 'police station', 'interrogation', 'case file', 'noir'], pack: 'noir-office' },
  { names: ['battlefield', 'war zone', 'frontline', 'combat zone'], pack: 'battlefield' },
  { names: ['garden', 'golden hour', 'terrace', 'pier', 'sunset date'], pack: 'golden-garden' },
  { names: ['kitchen', 'living room', 'family home'], pack: 'family-kitchen' },
  { names: ['train station', 'station', 'hotel corridor', 'surveillance', 'elevator'], pack: 'the-station' }
];

export function resolveScenePack(prompt) {
  const lower = prompt.toLowerCase();
  for (const rule of ENVIRONMENT_KEYWORDS) {
    if (rule.names.some(n => lower.includes(n))) {
      const pack = getScenePack(rule.pack);
      if (pack) return { packId: rule.pack, pack };
    }
  }
  return null;
}

// ─── Object plan: scene pack → object inventory + placement + coverage ──
export function planObjects(prompt) {
  const p = blendProfile(prompt);
  const resolved = resolveScenePack(prompt);
  if (!resolved) {
    return {
      profile: p,
      packId: null,
      objects: [],
      creatures: [],
      coverage: null,
      setDressing: []
    };
  }
  const { packId, pack } = resolved;
  const coverage = packCoverage(pack);
  const objects = pack.objects.map(([name, count]) => {
    const e = findObject(pack.genre, name);
    return { name, count, gen: e ? e.gen : 'unknown', category: e ? e.category : 'dressing', dressing: e ? e.dressing : '' };
  });
  const creatures = (pack.creatures || []).map(([name, count]) => {
    const e = findObject(pack.genre, name);
    return { name, count, gen: e ? e.gen : 'unknown', category: 'creatures', dressing: e ? e.dressing : '' };
  });
  return {
    profile: p,
    packId,
    pack: {
      title: pack.title, genre: pack.genre, sky: pack.sky, light: pack.light, audioBed: pack.audioBed
    },
    objects,
    creatures,
    coverage,
    setDressing: pack.objects.map(([name, count]) => `project ×${count}`)
  };
}

// ─── Blended profile (weighted average across the blend) ──────────────
export function blendProfile(prompt) {
  const { primary, weights } = detectGenreBlend(prompt);
  const entries = Object.entries(weights);
  const base = GENRES[primary];
  const profile = {
    primary,
    weights,
    palette: { bg: [...base.palette.bg], fg: [...base.palette.fg], accents: [...base.palette.accents] },
    grade: { ...base.grade },
    camera: { moves: [...base.camera.moves], shots: [...base.camera.shots], energy: base.camera.energy },
    pacing: { ...base.pacing },
    music: [...base.music],
    sfx: [...base.sfx],
    effects: [...base.effects],
    image: { keywords: [...base.image.keywords], filters: [...base.image.filters] },
    archetypes: base.archetypes,
    style: base.style,
    light: base.light
  };
  // Secondary genres tint the palette (organ co-operation, 20% pull each)
  for (const [id, w] of entries) {
    if (id === primary) continue;
    const g = GENRES[id];
    for (let i = 0; i < 3; i++) {
      const pull = w * 0.2;
      profile.palette.bg[i] = Math.round(profile.palette.bg[i] * (1 - pull) + g.palette.bg[i] * pull);
      profile.palette.fg[i] = Math.round(profile.palette.fg[i] * (1 - pull) + g.palette.fg[i] * pull);
    }
    profile.grade.saturation = +(profile.grade.saturation * (1 - w * 0.15) + g.grade.saturation * w * 0.15).toFixed(3);
    profile.grade.contrast = +(profile.grade.contrast * (1 - w * 0.15) + g.grade.contrast * w * 0.15).toFixed(3);
    for (const mv of g.camera.moves) if (!profile.camera.moves.includes(mv)) profile.camera.moves.push(mv);
    for (const sx of g.sfx) if (!profile.sfx.includes(sx)) profile.sfx.push(sx);
    for (const fx of g.effects) if (!profile.effects.includes(fx)) profile.effects.push(fx);
  }
  return profile;
}

// ─── Image plan: genre-aware prompt rewrite for generate.js parseImagePrompt
export function planImage(prompt) {
  const p = blendProfile(prompt);
  const kw = p.image.keywords.join(' ');
  const bg = p.palette.bg.map(v => Math.round(v)).join(',');
  const fg = p.palette.fg.map(v => Math.round(v)).join(',');
  return {
    profile: p,
    prompt: `${prompt} ${kw} dark background ${bg === '8,6,10' ? 'black' : ''}`.trim(),
    frame: { bg: p.palette.bg, fg: p.palette.fg },
    grade: p.grade,
    filters: p.image.filters,
    key: `${p.primary}:${kw}`,
    // hex swatches from the accents (readable by later pipelines if colors.json is loaded)
    accents: p.palette.accents
  };
}

// ─── Audio plan: genre music + SFX → knowledge/sounds.json + AUDIO_GENERATORS
export function planAudio(prompt) {
  const p = blendProfile(prompt);
  const AUDIO_STYLES = ['epic', 'happy', 'sad', 'suspense', 'ambient'];
  const generator = AUDIO_STYLES.includes(p.music[0]) ? p.music[0] : 'ambient';
  return {
    profile: p,
    musicStyle: p.music[0],
    musicPalette: p.music,
    sfx: p.sfx,
    // select a deterministic preset from the genre's music list
    generator,
    // generateAudio matches a music style by keyword — hand it back a prompt
    // built from the blended profile so the zero-model synth picks the right mode
    generatePrompt: `${p.primary} ${p.music[0]} ${p.light}`,
    sfxStack: p.sfx.slice(0, 3)
  };
}

// ─── Video plan: scene archetypes + pacing + camera for generate.js / briefs
export function planVideo(prompt) {
  const p = blendProfile(prompt);
  const arch = p.archetypes[Math.abs(hash(prompt)) % p.archetypes.length];
  return {
    profile: p,
    genre: p.primary,
    archetype: arch,
    scenes: p.archetypes.map(a => ({ type: a.sceneType, dur: a.dur, beats: a.beats, camera: a.camera, lightAudio: a.lightAudio })),
    pacing: p.pacing,
    camera: { moves: p.camera.moves.slice(0, 4), shots: p.camera.shots.slice(0, 4), energy: p.camera.energy },
    frame: p.palette,
    grade: p.grade,
    effects: p.effects
  };
}

// ─── Effect stack (filters/edits that are pre-built anyway) ───────────
export function planEffects(prompt) {
  const p = blendProfile(prompt);
  return {
    stack: p.effects,
    grade: p.grade,
    // maps 1:1 onto lib/video-studio effects where present (ve-*, vt-* ids)
    presetHint: p.primary
  };
}

// ─── Full deterministic brief in the FILM-MAKING-SKILL 6-block format ──
export function buildFilmBrief(prompt) {
  const p = blendProfile(prompt);
  const v = planVideo(prompt);
  const a = planAudio(prompt);
  const i = planImage(prompt);
  const o = planObjects(prompt);
  const setBlock = o.objects.length
    ? `[SET] ${o.pack.title}: ${o.setDressing.join(', ')}.`
    : `[SET] ${o.setDressing.length ? o.setDressing.join(', ') : 'minimal set, genre-consistent dressing.'}`;
  return {
    prompt,
    genreBlend: Object.entries(p.weights).map(([id, w]) => `${GENRES[id].name} ${Math.round(w * 100)}%`).join(' · '),
    blocks: {
      style: p.style,
      scene: `${prompt}. ${p.light}.`,
      beats: v.archetype.beats.join('; '),
      camera: `${v.camera.moves[0]} ${v.camera.shots[0]}`,
      lightAudio: `${i.grade.tint} palette, ${p.grade.lut} grade / ${a.generator} score, ${a.sfx.slice(0, 2).join(', ')}`,
      set: setBlock
    },
    filmBrief: `[STYLE] ${p.style}\n[SCENE] ${prompt}. ${p.light}.\n[SET] ${o.objects.length ? o.pack.title + ': ' + o.setDressing.join(', ') : 'minimal set, genre-consistent dressing.'}\n[BEATS] ${v.archetype.beats.join('; ')}\n[CAMERA] ${v.camera.moves[0]} ${v.camera.shots[0]}\n[LIGHT/AUDIO] ${i.grade.tint} palette, ${p.grade.lut} grade / ${a.generator} score, ${a.sfx.slice(0, 2).join(', ')}`,
    shotSeconds: p.pacing.shotSeconds,
    cutsPerMinute: p.pacing.cutsPerMinute,
    grade: p.grade,
    effects: p.effects
  };
}

// ─── One-call composer: everything for all engines, zero models ───────
export function composeGenre(prompt) {
  const { primary, weights } = detectGenreBlend(prompt);
  return {
    primary,
    weights,
    profile: blendProfile(prompt),
    image: planImage(prompt),
    audio: planAudio(prompt),
    video: planVideo(prompt),
    objects: planObjects(prompt),
    effects: planEffects(prompt),
    brief: buildFilmBrief(prompt),
    readiness: inventoryReadiness()
  };
}

function hash(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = (Math.imul(31, h) + str.charCodeAt(i)) | 0;
  }
  return Math.abs(h);
}