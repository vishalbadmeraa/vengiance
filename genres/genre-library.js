// vengiance/genres/genre-library.js
// THE GENRE ORGAN SYSTEM — 9 film genres fully parametrized for zero-model generation.
// Every genre is a complete "organ": palette, light, grade, camera grammar, pacing,
// music, SFX, scene archetypes (4-beat structure), effect stack, and a STYLE block.
// Atoms (generate.js parsers, knowledge/*.json, effect-presets) get composed by the
// orchestrator — this file is pure data + no ML/AI.

export const GENRE_ORDER = ['action', 'thriller', 'crime', 'romance', 'drama', 'comedy', 'documentary', 'scifi', 'horror'];

const M = {
  moves: ['slow push-in', 'dolly-in', 'tracking L to R', 'whip pan', 'crash zoom', 'orbit 180', 'crane up', 'handheld shake', 'static locked frame', 'low-angle hero shot', 'Dutch angle', 'overhead slow push-in', 'slow dolly-out'],
  shots: ['wide establishing', 'medium', 'close-up', 'extreme close-up', 'two-shot', 'over-shoulder', 'low-angle', 'high-angle', 'POV', 'dollhouse long shot']
};

export const GENRES = {
  action: {
    id: 'action',
    name: 'Action',
    description: 'High energy, kinetic stakes, impact frames, speed lines',
    keywords: ['action', 'fight', 'chase', 'explosion', 'explode', 'battle', 'punch', 'kick', 'shootout', 'run', 'escape', 'jump', 'crash', 'collision', 'hero', 'combat', 'war', 'pursuit', 'attack'],
    palette: { bg: [20, 26, 44], fg: [255, 120, 40], accents: ['orange-red', 'gold', 'firebrick', 'steel-blue'] },
    light: 'hard daylight with dust, backlit smoke, high-contrast sun flare',
    image: { keywords: ['gradient', 'orange', 'dark', 'line', 'spark'], filters: ['contrast', 'lens-flare', 'motion-smear'] },
    grade: { lut: 'teal-orange', saturation: 1.25, contrast: 1.3, warmth: 0.15, grain: 0.18, vignette: 0.3, tint: 'orange' },
    camera: { moves: ['crash zoom', 'whip pan', 'tracking L to R', 'low-angle hero shot', 'handheld shake', 'orbit 180'], shots: ['wide establishing', 'low-angle', 'medium', 'close-up'], energy: 0.9 },
    pacing: { shotSeconds: [2, 4], cutsPerMinute: 22, twos: true },
    music: ['epic', 'battle-drums', 'percussion'],
    sfx: ['explosion', 'gunshot', 'punch', 'sword_clash', 'engine_rev', 'impact', 'whoosh_large'],
    effects: ['impact-frame', 'speed-lines', 'lens-flare', 'chromatic-aberration', 'motion-smear'],
    style: '[STYLE-ACTION] High-energy cinematic, hard contrast, motion smear, impact flashes, speed lines, saturated warm palette with teal shadows, 24fps feel.',
    archetypes: [
      { id: 'chase', title: 'Chase', sceneType: 'bouncingBall', dur: 3,
        beats: ['[0s] subject bursts into frame, dust and motion smear', '[7s] obstacle — near miss, whip pan', '[14s] pursuer closes, low-angle', '[18s] leap/escape — impact flash, hard cut'],
        camera: 'tracking L to R, crash zoom on impact', lightAudio: 'teal shadows, warm highlights / battle drums, engine rev' },
      { id: 'fight', title: 'Fight', sceneType: 'particles', dur: 3,
        beats: ['[0s] locked stance, silence', '[7s] first exchange — impact frames', '[14s] counter — orbit 180 around combatants', '[18s] finisher — speed lines, freeze on hit'],
        camera: 'low-angle hero shot, handheld shake', lightAudio: 'hard daylight, dust / punch impacts, whoosh' },
      { id: 'explosion', title: 'Explosion', sceneType: 'particles', dur: 3,
        beats: ['[0s] wide calm, ticking beat', '[7s] flash — white bloom', '[14s] shockwave ripple across frame', '[18s] debris rain, slow-mo collapse'],
        camera: 'wide establishing then crash zoom', lightAudio: 'orange bloom, dark smoke / thunder, explosion' }
    ]
  },

  thriller: {
    id: 'thriller',
    name: 'Thriller',
    description: 'Tension, misdirection, ticking clocks, controlled dread',
    keywords: ['thriller', 'suspense', 'tense', 'conspiracy', 'spy', 'agent', 'hostage', 'deadline', 'countdown', 'stalk', 'surveillance', 'mystery', 'mind game', 'trap', 'betrayal'],
    palette: { bg: [12, 16, 30], fg: [90, 160, 220], accents: ['teal', 'steel-blue', 'night-sky', 'smoke'] },
    light: 'low-key teal night, shafts of cold window light, half-lit faces, fog',
    image: { keywords: ['dark', 'city', 'gradient', 'blue'], filters: ['contrast', 'grain', 'shadows'] },
    grade: { lut: 'teal-shadow', saturation: 0.85, contrast: 1.2, warmth: -0.2, grain: 0.32, vignette: 0.45, tint: 'teal' },
    camera: { moves: ['slow push-in', 'dolly-in', 'static locked frame', 'overhead slow push-in', 'handheld shake'], shots: ['close-up', 'over-shoulder', 'POV', 'extreme close-up'], energy: 0.45 },
    pacing: { shotSeconds: [4, 9], cutsPerMinute: 10, twos: false },
    music: ['suspense', 'drone', 'heartbeat-pulse'],
    sfx: ['heartbeat', 'whisper', 'teleport', 'door_creak', 'siren', 'static', 'clock-tick'],
    effects: ['film-grain', 'slow-push', 'shadow-deepening', 'dutch-angle'],
    style: '[STYLE-THRILLER] Controlled dread: low-key teal shadows, cold window shafts, long held takes with sudden spike cuts, subtle handheld drift, fine film grain, 24fps feel.',
    archetypes: [
      { id: 'pursuit', title: 'Silent Pursuit', sceneType: 'wave', dur: 3,
        beats: ['[0s] empty frame, distant sound', '[7s] shadow crosses — nothing there', '[14s] turn — too late', '[18s] spike cut to black'],
        camera: 'slow push-in, then smash cut', lightAudio: 'teal night, fog / heartbeat, whisper' },
      { id: 'reveal', title: 'The Reveal', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] wrong answer, closest', '[7s] second-guess, closer', '[14s] lights shift — truth', '[18s] freeze on widened eyes'],
        camera: 'slow push-in on face', lightAudio: 'half-lit face, cold light / dead air, single piano note' },
      { id: 'countdown', title: 'Countdown', sceneType: 'colorCycle', dur: 3,
        beats: ['[0s] clock sound, calm', '[7s] faster, sweat bead', '[14s] hands shake, choice', '[18s] decision — cut to action'],
        camera: 'static locked frame', lightAudio: 'cold shaft light / ticking, rising strings' }
    ]
  },

  crime: {
    id: 'crime',
    name: 'Crime',
    description: 'Noir shadows, venetian blinds, moral weight, procedural beats',
    keywords: ['crime', 'noir', 'gangster', 'mafia', 'heist', 'bank robbery', 'thief', 'steal', 'detective', 'investigation', 'case', 'murder', 'smuggling', 'drugs', 'police', 'interrogation', 'underworld', 'betrayal'],
    palette: { bg: [18, 14, 12], fg: [230, 170, 90], accents: ['amber', 'smoke', 'metal-brass', 'asphalt'] },
    light: 'amber tungsten through venetian blinds, cigarette smoke strips, deep noir shadows',
    image: { keywords: ['dark', 'gradient', 'amber', 'line'], filters: ['low-key', 'grain', 'sepia-tint'] },
    grade: { lut: 'noir-amber', saturation: 0.65, contrast: 1.35, warmth: 0.3, grain: 0.42, vignette: 0.55, tint: 'amber' },
    camera: { moves: ['slow dolly-in', 'static locked frame', 'tracking L to R', 'Dutch angle', 'overhead slow push-in'], shots: ['low-angle', 'two-shot', 'over-shoulder', 'close-up', 'dollhouse long shot'], energy: 0.35 },
    pacing: { shotSeconds: [5, 12], cutsPerMinute: 8, twos: false },
    music: ['smokey-bass', 'piano-noir', 'ambient'],
    sfx: ['gunshot', 'footstep_concrete', 'door_creak', 'door_slam', 'siren', 'telephone', 'glass_break', 'chains'],
    effects: ['film-grain', 'noir-shadow', 'venetian-light', 'desaturation'],
    style: '[STYLE-CRIME] Noir realism: deep black shadows, amber tungsten, venetian blind striping, cigarette haze, muted desaturated palette, slow deliberate moves, 24fps feel.',
    archetypes: [
      { id: 'deal', title: 'The Deal', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] two hands, one briefcase', '[7s] exchange — slow motion', '[14s] counterpart double-cross', '[18s] gunshot echo, cut to black'],
        camera: 'over-shoulder, static', lightAudio: 'amber blind light / door_creak, gunshot' },
      { id: 'stakeout', title: 'Stakeout', sceneType: 'wave', dur: 3,
        beats: ['[0s] parked car, rain ticking', '[7s] door opens, silhouette', '[14s] signal passed, headlight flash', '[18s] engine starts — pursuit begins'],
        camera: 'static locked frame from inside', lightAudio: 'rain-grey night / siren far, engine_idle' },
      { id: 'interrogation', title: 'Interrogation', sceneType: 'colorCycle', dur: 3,
        beats: ['[0s] single lamp on table', '[7s] question — silence', '[14s] lie detected, sweat', '[18s] ledger closed — case breaks'],
        camera: 'two-shot, slow dolly-in', lightAudio: 'harsh lamp / heartbeat, whisper' }
    ]
  },

  romance: {
    id: 'romance',
    name: 'Romance',
    description: 'Golden hour, soft focus, close intimacy, gentle arcs',
    keywords: ['romance', 'love', 'romantic', 'date', 'kiss', 'wedding', 'couple', 'confession', 'heartbreak', 'crush', 'affair', 'first meeting', 'reunion', 'proposal', 'valentine'],
    palette: { bg: [255, 214, 170], fg: [230, 120, 140], accents: ['peach-puff', 'blush', 'soft-pink', 'ivory'] },
    light: 'golden hour glow, soft warm bounce light, lens gentle flare, pastel dusk',
    image: { keywords: ['gradient', 'pink', 'soft', 'circle'], filters: ['soft-focus', 'bloom', 'warmth'] },
    grade: { lut: 'golden-dusk', saturation: 1.1, contrast: 0.9, warmth: 0.4, grain: 0.08, vignette: 0.15, tint: 'peach' },
    camera: { moves: ['slow dolly-in', 'slow dolly-out', 'orbit 180', 'static locked frame'], shots: ['close-up', 'two-shot', 'medium', 'extreme close-up'], energy: 0.2 },
    pacing: { shotSeconds: [5, 10], cutsPerMinute: 9, twos: false },
    music: ['soft-piano', 'happy', 'strings'],
    sfx: ['bell', 'water', 'bird', 'coin_pickup', 'wind', 'swoosh'],
    effects: ['soft-focus', 'bloom', 'golden-hour', 'warm-glow'],
    style: '[STYLE-ROMANCE] Golden-hour intimacy: warm peach palette, soft focus and bloom, gentle lens flare, slow tender moves on close-ups, 24fps feel.',
    archetypes: [
      { id: 'meeting', title: 'First Meeting', sceneType: 'wave', dur: 3,
        beats: ['[0s] crowd parts, lock eyes', '[7s] uncertain smile', '[14s] small laugh, step closer', '[18s] held glance — world softens'],
        camera: 'slow dolly-in on two-shot', lightAudio: 'golden hour / soft piano' },
      { id: 'confession', title: 'Confession', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] both open their mouths', '[7s] words tangle, laugh', '[14s] one voice carries: "I like you"', '[18s] relieved exhale, hold'],
        camera: 'extreme close-up, static', lightAudio: 'warm lamplight / strings rise' },
      { id: 'parting', title: 'Parting / Reunion', sceneType: 'particles', dur: 3,
        beats: ['[0s] distance growing, quiet', '[7s] look back — missed chance', '[14s] rain stops, turn around', '[18s] reunion frame, bloom'],
        camera: 'slow dolly-out then in', lightAudio: 'dusk pastels / soft piano' }
    ]
  },

  drama: {
    id: 'drama',
    name: 'Drama',
    description: 'Realism, human consequence, natural light, honest performances',
    keywords: ['drama', 'emotional', 'tragedy', 'loss', 'grief', 'family', 'therapy', 'sad', 'conflict', 'apology', 'forgiveness', 'identity', 'struggle', 'mother', 'father', 'child', 'divorce', 'illness'],
    palette: { bg: [70, 66, 60], fg: [180, 170, 150], accents: ['bone', 'linen', 'soil', 'brick-red'] },
    light: 'natural window light, overcast softness, practical lamps, honest skin tones',
    image: { keywords: ['gradient', 'neutral', 'soft'], filters: ['natural-look', 'subtle-grain'] },
    grade: { lut: 'natural-soft', saturation: 0.95, contrast: 1.0, warmth: 0.05, grain: 0.15, vignette: 0.1, tint: 'neutral' },
    camera: { moves: ['static locked frame', 'slow dolly-in', 'handheld subtle'], shots: ['medium', 'close-up', 'two-shot', 'over-shoulder'], energy: 0.25 },
    pacing: { shotSeconds: [6, 14], cutsPerMinute: 6, twos: false },
    music: ['ambient', 'sad', 'soft-piano'],
    sfx: ['water', 'wind', 'door_creak', 'footstep_grass'],
    effects: ['natural-light', 'subtle-grain', 'soft-contrast'],
    style: '[STYLE-DRAMA] Honest realism: natural window light, muted neutral palette, subtle grain, long patient takes on faces, restrained moves, 24fps feel.',
    archetypes: [
      { id: 'argument', title: 'Argument', sceneType: 'colorCycle', dur: 3,
        beats: ['[0s] kitchen, two plates, silence', '[7s] raised voice, door frame', '[14s] apology refused, sink running', '[18s] defeated exhale — hold'],
        camera: 'two-shot, static', lightAudio: 'overcast window / door_slam, water' },
      { id: 'loss', title: 'Loss', sceneType: 'wave', dur: 3,
        beats: ['[0s] empty chair, full cup', '[7s] hands touch the letters', '[14s] memory flash, restrained', '[18s] slow breath, continues'],
        camera: 'slow dolly-in on hands', lightAudio: 'soft lamp / ambient, wind' },
      { id: 'decision', title: 'The Decision', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] suitcase at the door', '[7s] glance back once', '[14s] hand on handle, long second', '[18s] choice made — step out'],
        camera: 'over-shoulder then reverse', lightAudio: 'neutral daylight / soft piano' }
    ]
  },

  comedy: {
    id: 'comedy',
    name: 'Comedy',
    description: 'Bright high-key, rapid gags, punchline timing, physical energy',
    keywords: ['comedy', 'funny', 'fun', 'joke', 'gag', 'sitcom', 'laugh', 'prank', 'slapstick', 'parody', 'mock', 'silly', 'clumsy', 'fart', 'awkward', 'comedian', 'humor', 'hilarious'],
    palette: { bg: [255, 240, 200], fg: [255, 90, 90], accents: ['lemon-chiffon', 'hot-pink', 'sky-clear', 'lime'] },
    light: 'flat high-key even light, bright saturated colors, no harsh shadows',
    image: { keywords: ['circle', 'pink', 'yellow', 'checker'], filters: ['bright', 'pop-colors', 'quick-zoom'] },
    grade: { lut: 'pop-bright', saturation: 1.35, contrast: 1.05, warmth: 0.1, grain: 0.05, vignette: 0.05, tint: 'yellow' },
    camera: { moves: ['quick zoom', 'crash zoom', 'handheld shake', 'whip pan', 'static locked frame'], shots: ['medium', 'close-up', 'wide', 'two-shot'], energy: 0.7 },
    pacing: { shotSeconds: [1, 4], cutsPerMinute: 26, twos: true },
    music: ['happy', 'playful-pizzicato', 'kazoostring'],
    sfx: ['coin_pickup', 'click', 'bell', 'swoosh', 'comedy-sting'],
    effects: ['pop-colors', 'quick-zoom', 'speed-ramp', 'slapstick-timing'],
    style: '[STYLE-COMEDY] Bright pop comedy: flat high-key light, saturated cheerful palette, quick zooms, bouncy physical timing, punchline freeze frames, 24fps feel.',
    archetypes: [
      { id: 'gag', title: 'The Gag', sceneType: 'bouncingBall', dur: 3,
        beats: ['[0s] innocent setup, too easy', '[7s] over-confidence, wobble', '[14s] mishap — freeze frame', '[18s] aftermath, crowd stares'],
        camera: 'static medium, quick zoom on mishap', lightAudio: 'bright daylight / comedy sting' },
      { id: 'misunderstanding', title: 'Misunderstanding', sceneType: 'colorCycle', dur: 3,
        beats: ['[0s] A says X, B hears Y', '[7s] escalating wrong replies', '[14s] reveal — silence then', '[18s] shared awkward laugh'],
        camera: 'two-shot, whip pan reveals', lightAudio: 'flat bright / playful pizzicato' },
      { id: 'punchline', title: 'Punchline', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] setup, straight face', '[7s] build, crowd holds breath', '[14s] delivery — burst frame', '[18s] freeze on shocked face'],
        camera: 'crash zoom on delivery', lightAudio: 'high-key / kazoo sting, laugh track-esque' }
    ]
  },

  documentary: {
    id: 'documentary',
    name: 'Documentary',
    description: 'Verité truth, observation, interviews, natural cause and effect',
    keywords: ['documentary', 'docu', 'real', 'true story', 'interview', 'history', 'nature', 'wildlife', 'travel vlog', 'reportage', 'facts', 'evidence', 'archival', 'observational', 'journalism', 'profile'],
    palette: { bg: [80, 84, 74], fg: [200, 195, 170], accents: ['olive-drab', 'sand', 'clay', 'sky-storm'] },
    light: 'natural available light, mixed practicals, honest handheld framing',
    image: { keywords: ['gradient', 'landscape', 'mountain', 'neutral'], filters: ['natural', 'verite-grain'] },
    grade: { lut: 'verite-natural', saturation: 0.9, contrast: 1.05, warmth: 0.0, grain: 0.25, vignette: 0.08, tint: 'neutral' },
    camera: { moves: ['handheld shake', 'tracking L to R', 'static locked frame', 'slow dolly-in'], shots: ['wide establishing', 'interview framing', 'medium', 'close-up'], energy: 0.3 },
    pacing: { shotSeconds: [4, 12], cutsPerMinute: 8, twos: false },
    music: ['ambient', 'field-recording', 'minimal'],
    sfx: ['bird', 'wind', 'water', 'footstep_grass', 'wave_crash'],
    effects: ['verite-grain', 'natural-color', 'handheld'],
    style: '[STYLE-DOCUMENTARY] Verité realism: natural available light, handheld framing, honest interview compositions, muted organic palette, medium grain, 24fps feel.',
    archetypes: [
      { id: 'observation', title: 'Observation', sceneType: 'wave', dur: 3,
        beats: ['[0s] subject goes about routine', '[7s] small detail noticed, linger', '[14s] rhythm of work, no narration', '[18s] hold on hands — quiet weight'],
        camera: 'handheld, wide to medium', lightAudio: 'natural light / field sound only' },
      { id: 'interview', title: 'Interview', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] subject settles, eyes down', '[7s] first answer, stumbling', '[14s] direct gaze — memory surface', '[18s] pause, breath, continue'],
        camera: 'interview framing, static', lightAudio: 'window light / room tone' },
      { id: 'journey', title: 'Journey / B-Roll', sceneType: 'particles', dur: 3,
        beats: ['[0s] departure, wide country', '[7s] detail inserts — hands, signs', '[14s] arrival, change of light', '[18s] destination reached'],
        camera: 'tracking, then static', lightAudio: 'varying natural light / wind, birds' }
    ]
  },

  scifi: {
    id: 'scifi',
    name: 'Sci-Fi',
    description: 'Neon futurism, chrome geometry, cosmic scale, speculative systems',
    keywords: ['sci-fi', 'scifi', 'space', 'alien', 'robot', 'cyberpunk', 'future', 'futuristic', 'neon', 'portal', 'ship', 'starship', 'time travel', 'dystopia', 'utopia', 'android', 'hologram', 'cyber', 'cryo', 'laser', 'orbit', 'galaxy'],
    palette: { bg: [10, 12, 30], fg: [80, 220, 255], accents: ['cyan', 'magenta', 'metal-chrome', 'rebecca-purple'] },
    light: 'neon cyan-magenta strips, chrome reflections, sterile roof lights, hologram glow',
    image: { keywords: ['dark', 'city', 'gradient', 'cyan'], filters: ['neon', 'chromatic-aberration', 'glow'] },
    grade: { lut: 'neon-cyber', saturation: 1.3, contrast: 1.2, warmth: -0.3, grain: 0.12, vignette: 0.25, tint: 'cyan' },
    camera: { moves: ['orbit 180', 'crane up', 'slow push-in', 'tracking L to R', 'Dutch angle'], shots: ['wide establishing', 'extreme close-up', 'low-angle', 'overhead'], energy: 0.55 },
    pacing: { shotSeconds: [3, 7], cutsPerMinute: 14, twos: false },
    music: ['synth-dream', 'ambient', 'techno-pulse'],
    sfx: ['teleport', 'laser', 'alarm', 'engine_hum', 'magic_spell', 'bubble'],
    effects: ['neon-glow', 'chromatic-aberration', 'holo-overlay', 'scan-lines'],
    style: '[STYLE-SCIFI] Neon futurism: cyan-magenta neon strips, chrome geometry, holographic glow, clean architectural lines, deep voids between lights, 24fps feel.',
    archetypes: [
      { id: 'corridor', title: 'Corridor', sceneType: 'wave', dur: 3,
        beats: ['[0s] empty white corridor, hum', '[7s] lights flicker — wrong sequence', '[14s] distant silhouette at the far end', '[18s] it turns — face unreadable'],
        camera: 'tracking forward, then static', lightAudio: 'sterile white / engine hum, alarm far' },
      { id: 'interface', title: 'Interface', sceneType: 'colorCycle', dur: 3,
        beats: ['[0s] system boot, glyph rows', '[7s] data resolves, AI speaks', '[14s] choice presented — red/blue', '[18s] decision — world redraws'],
        camera: 'extreme close-up on holo-panel', lightAudio: 'holo glow on face / synth tones' },
      { id: 'void', title: 'The Void', sceneType: 'particles', dur: 3,
        beats: ['[0s] silent stars, scale impossible', '[7s] distant light flares', '[14s] thing drifts closer', '[18s] proximity alarm — cut'],
        camera: 'slow push-in, deep space', lightAudio: 'black with cyan rim / low synth drone' }
    ]
  },

  horror: {
    id: 'horror',
    name: 'Horror',
    description: 'Dread, jumps, shadows that move, the breath between screams',
    keywords: ['horror', 'scary', 'scare', 'fear', 'ghost', 'demon', 'monster', 'haunted', 'haunt', 'possession', 'scream', 'creepy', 'blood', 'gore', 'dark room', 'basement', 'cemetery', 'zombie', 'vampire', 'curse', 'ritual', 'paranormal'],
    palette: { bg: [8, 6, 10], fg: [120, 190, 150], accents: ['sick-green', 'pale-blue', 'blood-red', 'stone-basalt'] },
    light: 'near-black shadows, sickly green underlight, single flickering practicals, fog layers',
    image: { keywords: ['dark', 'black', 'green', 'circle'], filters: ['crushed-blacks', 'grain', 'flicker'] },
    grade: { lut: 'crushed-blacks', saturation: 0.7, contrast: 1.4, warmth: -0.25, grain: 0.45, vignette: 0.6, tint: 'green' },
    camera: { moves: ['slow push-in', 'handheld shake', 'Dutch angle', 'static locked frame', 'crash zoom'], shots: ['extreme close-up', 'POV', 'wide dark', 'low-angle'], energy: 0.5 },
    pacing: { shotSeconds: [3, 11], cutsPerMinute: 12, twos: false },
    music: ['suspense', 'drone-sub-bass', 'jump-sting'],
    sfx: ['whisper', 'heartbeat', 'door_creak', 'door_slam', 'chains', 'thunder', 'glass_break', 'static'],
    effects: ['crushed-blacks', 'jump-sting', 'ghost-trail', 'flicker'],
    style: '[STYLE-HORROR] Slow dread: near-black crushed shadows, sickly green underlight, fog layers, long creep takes interrupted by jump stings, heavy grain, 24fps feel.',
    archetypes: [
      { id: 'approach', title: 'The Approach', sceneType: 'wave', dur: 3,
        beats: ['[0s] hallway, single bulb, hum', '[7s] bulb flickers — silhouette', '[14s] it tilts its head — wrong angle', '[18s] blackout — heartbeat only'],
        camera: 'slow push-in, then handheld shake', lightAudio: 'sickly green underlight / whisper, bulb hum' },
      { id: 'reveal', title: 'The Reveal', sceneType: 'textSlide', dur: 3,
        beats: ['[0s] fingers at the door seam', '[7s] breath on the other side', '[14s] door creaks open — nothing', '[18s] turn around — THERE'],
        camera: 'extreme close-up then whip pan', lightAudio: 'near-black / door_creak, jump sting' },
      { id: 'breath', title: 'The Breath', sceneType: 'particles', dur: 3,
        beats: ['[0s] hiding, own heartbeat loud', '[7s] shadow passes the crack', '[14s] silence — too long', '[18s] exhale of relief — wrongness blooms'],
        camera: 'POV from hiding spot', lightAudio: 'black void / heartbeat, sub-bass drone' }
    ]
  }
};

export function getGenre(id) {
  return GENRES[id] || null;
}

export function listGenres() {
  return GENRE_ORDER.map(id => ({ id, name: GENRES[id].name, description: GENRES[id].description }));
}

// Shared vocabulary for brief building
export { M };