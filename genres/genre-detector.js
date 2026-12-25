// vengiance/genres/genre-detector.js
// THE GENRE DETECTOR — maps any prompt to a genre blend with weights.
// Pure keyword scoring: explicit genre words weigh 3x, thematic words weigh 1x,
// negation/anti-genre words subtract. Output is a normalized blend the
// orchestrator decomposes into per-engine parameters. No ML/AI.

import { GENRES, GENRE_ORDER } from './genre-library.js';

const EXPLICIT = {
  action: ['action', 'action movie', 'action scene'],
  thriller: ['thriller', 'suspenseful', 'edge of your seat'],
  crime: ['crime', 'noir', 'gangster', 'heist film'],
  romance: ['romance', 'romantic', 'love story', 'rom-com'],
  drama: ['drama', 'dramatic', 'emotional film'],
  comedy: ['comedy', 'comedic', 'funny film', 'sitcom'],
  documentary: ['documentary', 'docu', 'verite', 'true crime film'],
  scifi: ['sci-fi', 'scifi', 'science fiction', 'space opera', 'cyberpunk film'],
  horror: ['horror', 'scary film', 'horror film', 'creepy film']
};

const ANTI = {
  action: ['slow', 'calm', 'quiet', 'meditation'],
  comedy: ['dark', 'serious', 'tense', 'bleak', 'sad'],
  horror: ['cozy', 'bright', 'wholesome', 'heartwarming'],
  scifi: ['medieval', 'ancient', 'historical'],
  documentary: ['fictional', 'animated', 'cartoon'],
  crime: ['wholesome', 'space', 'jungle']
};

// ─── Scoring ──────────────────────────────────────────────────────────
export function scoreGenres(prompt) {
  const text = ' ' + prompt.toLowerCase() + ' ';
  const scores = {};
  for (const id of GENRE_ORDER) {
    let s = 0;
    const kw = GENRES[id].keywords || [];
    const exp = EXPLICIT[id] || [];
    for (const e of exp) {
      if (text.includes(e)) s += 6;
    }
    for (const k of kw) {
      if (text.includes(k)) s += 2;
    }
    // compound signal: "x + fight" strongly suggests action even without the word
    if (id === 'action' && /fight|chase|explosion/.test(text) && /movie|film|scene|clip|video/.test(text)) s += 3;
    if (id === 'horror' && /dark|shadow|ghost|evil|night|alone/.test(text) && /movie|film|scene|clip/.test(text)) s += 2;
    if (id === 'romance' && /together|hold|hug|soft|sunset/.test(text) && /movie|film|scene/.test(text)) s += 2;
    const anti = ANTI[id] || [];
    for (const a of anti) {
      if (text.includes(a)) s -= 3;
    }
    if (s > 0) scores[id] = s;
  }
  return Object.entries(scores).sort((a, b) => b[1] - a[1]).map(([id, score]) => ({ id, score }));
}

export function detectGenreBlend(prompt) {
  const ranked = scoreGenres(prompt);
  if (ranked.length === 0) {
    return { primary: 'drama', weights: { drama: 1 }, ranked: [{ id: 'drama', score: 0 }] };
  }
  const top = ranked[0].score;
  const blend = ranked.filter(r => r.score >= top * 0.55); // 55%+ of peak joins the blend
  const total = blend.reduce((sum, b) => sum + b.score, 0);
  const weights = {};
  for (const b of blend) weights[b.id] = b.score / total;
  return { primary: blend[0].id, weights, ranked };
}

// Blend label like FILM-MAKING-SKILL's mandate strings: "action · crime · thriller"
export function blendLabel(prompt) {
  const { weights } = detectGenreBlend(prompt);
  return Object.entries(weights)
    .sort((a, b) => b[1] - a[1])
    .map(([id, w]) => `${GENRES[id].name} ${Math.round(w * 100)}%`)
    .join(' · ');
}