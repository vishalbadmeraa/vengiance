/**
 * VENGIANCE Composer Engine — Prompt Planner
 * Rule-based prompt → pipeline parser.
 * No ML/AI — pure deterministic pattern matching.
 */

// ─── Intent Trigger Phrases (50+ across 8 categories) ──────────────────────

const INTENT_SIGNATURES = [
  {
    intent: 'EDIT_VIDEO',
    triggers: [
      /edit/, /trim/, /cut (video|clip|scene)/, /clip/, /splice/, /montage/, /timeline/,
      /color grade/i, /colour grade/i, /stabilize/, /slow motion/, /speed up/,
      /add intro/, /remove noise/, /cinematic/, /transition/, /overlay/,
      /subtitle/, /caption/, /crop video/, /resize video/, /join video/, /merge video/,
      /music video/, /vlog edit/, /tutorial edit/, /assemble/, /compilation/,
      /cut footage/, /video effect/, /motion graphics/
    ]
  },
  {
    intent: 'CREATE_SCENE',
    triggers: [
      /create scene/, /new scene/, /scene /, /shot /, /sequence/, /storyboard/,
      /establish(ing)? shot/, /dialogue scene/, /action scene/, /cutscene/,
      /scene transition/, /scene setup/, /compose scene/, /build scene/
    ]
  },
  {
    intent: 'GENERATE_AUDIO',
    triggers: [
      /generate audio/, /sound effect/, /sfx/, /ambiance/, /ambient/,
      /voiceover/, /narration/, /dub/, /dubbing/, /audio track/,
      /sound design/, /foley/, /dialogue/, /record voice/, /audio clip/
    ]
  },
  {
    intent: 'GENERATE_IMAGE',
    triggers: [
      /generate image/, /generate picture/, /generate photo/,
      /thumbnail/, /cover art/, /background image/, /sprite/, /texture/,
      /concept art/, /illustration/, /digital painting/, /image gen/,
      /create image/, /create picture/, /artwork/, /poster/,
      /draw/, /painting of/, /picture of/, /render image/,
      /make an image/, /create an image/, /photo of/, /art of/,
      /landscape (image|photo|shot|scene)/, /fantasy (art|scene|landscape)/,
      /digital art/, /2d art/, /concept sketch/, /character design/,
      /portrait/, /logo/, /banner/, /wallpaper/, /mood board/
    ]
  },
  {
    intent: 'GENERATE_GAME',
    triggers: [
      /generate game/, /create game/, /make game/, /build game/,
      /platformer/, /shooter/, /rpg/, /puzzle game/, /racing game/,
      /game (level|map|world|scene|logic|mechanic|prototype|asset|character)/,
      /character/, /enemy/, /npc/, /gameplay/, /hero/, /villain/,
      /interactive/, /playable/, /boss fight/, /collectible/, /power.?up/,
      /level design/, /game dev/, /game jam/, /retro game/, /arcade/
    ]
  },
  {
    intent: 'COMPOSE_MUSIC',
    triggers: [
      /compose music/, /create music/, /melody/, /beat/, /track/,
      /soundtrack/, /bgm/, /background music/, /song/, /instrumental/,
      /music compose/, /write music/, /orchestrate/, /harmony/, /rhythm/,
      /music production/, /synth/, /loop /
    ]
  },
  {
    intent: 'APPLY_EFFECT',
    triggers: [
      /apply effect/, /visual effect/, /vfx/, /glow/, /blur/,
      /shadow/, /particles/, /lens flare/, /chromatic aberration/, /distortion/,
      /transition effect/, /color filter/, /effect layer/, /add effect/,
      /filter/, /sparks/, /explosion/, /lightning/, /fog/, /smoke/
    ]
  },
  {
    intent: 'RENDER_3D',
    triggers: [
      /render/, /3d render/, /render 3d/, /3d model/, /mesh /,
      /lighting/, /bake /, /final render/, /preview render/,
      /animation render/, /3d scene/, /raytrace/, /render pass/,
      /3d object/, /texture bake/, /render settings/, /global illumination/
    ]
  }
]

// ─── Operation Definitions per Intent ──────────────────────────────────────

const OPERATION_DEFS = {
  EDIT_VIDEO: [
    { type: 'trim',     patterns: [/trim/, /cut /, /remove (start|end)/] },
    { type: 'denoise',  patterns: [/remove noise/, /denoise/, /reduce noise/] },
    { type: 'intro',    patterns: [/add intro/, /intro/, /opening/] },
    { type: 'outro',    patterns: [/add outro/, /outro/, /ending/, /closing/] },
    { type: 'color_grade', patterns: [/color grade/i, /colour grade/i, /cinematic/, /look/] },
    { type: 'stabilize',patterns: [/stabilize/, /steady/] },
    { type: 'slow_motion', patterns: [/slow motion/, /slow down/, /slo-mo/] },
    { type: 'speed_up', patterns: [/speed up/, /fast motion/, /timelapse/i, /time.?lapse/] },
    { type: 'crop',     patterns: [/crop/, /resize/] },
    { type: 'transition', patterns: [/transition/, /crossfade/, /wipe/, /dissolve/] },
    { type: 'subtitle', patterns: [/subtitle/, /caption/, /text overlay/] },
    { type: 'overlay',  patterns: [/overlay/, /pip/, /picture in picture/i] },
    { type: 'export',   patterns: [/export/, /render out/, /save video/, /output/] }
  ],
  CREATE_SCENE: [
    { type: 'new_scene',   patterns: [/new scene/, /create scene/, /add scene/] },
    { type: 'set_duration', patterns: [/(\d+)\s*(sec|second|min)/] },
    { type: 'set_camera',  patterns: [/camera (angle|position|shot)/, /dolly/, /pan /, /zoom/] },
    { type: 'set_lighting', patterns: [/lighting/, /key light/, /fill light/] },
    { type: 'set_background', patterns: [/background/, /backdrop/, /environment/] },
    { type: 'add_dialogue', patterns: [/dialogue/, /dialog/, /line /] }
  ],
  GENERATE_AUDIO: [
    { type: 'generate_sfx',  patterns: [/sfx/, /sound effect/, /foley/] },
    { type: 'generate_ambient', patterns: [/ambient/, /ambiance/, /atmosphere/] },
    { type: 'voiceover',     patterns: [/voiceover/, /narration/, /voice over/] },
    { type: 'dub',           patterns: [/dub/, /dubbing/] },
    { type: 'mix_audio',     patterns: [/mix/, /audio track/, /layer audio/] },
    { type: 'export_audio',  patterns: [/export audio/, /save audio/, /render audio/] }
  ],
  GENERATE_IMAGE: [
    { type: 'generate_image', patterns: [/generate/, /create/] },
    { type: 'upscale',       patterns: [/upscale/, /upsize/, /enhance resolution/] },
    { type: 'remove_bg',     patterns: [/remove background/, /remove bg/i, /transparent bg/i] },
    { type: 'add_texture',   patterns: [/texture/, /material/] },
    { type: 'export_image',  patterns: [/export/, /save image/, /download/] }
  ],
  GENERATE_GAME: [
    { type: 'generate_level', patterns: [/level/, /map/, /world/] },
    { type: 'create_character', patterns: [/character/, /player/, /avatar/] },
    { type: 'create_enemy',    patterns: [/enemy/, /foe/, /hostile/] },
    { type: 'create_npc',    patterns: [/npc/, /villager/, /merchant/] },
    { type: 'setup_mechanics', patterns: [/mechanic/, /gameplay/, /rule/] },
    { type: 'export_asset',  patterns: [/export asset/, /save asset/] }
  ],
  COMPOSE_MUSIC: [
    { type: 'set_tempo',   patterns: [/bpm/, /tempo/, /speed/] },
    { type: 'set_key',     patterns: [/key of /i, /in [A-G][#b]? (major|minor)/i] },
    { type: 'drums',       patterns: [/drums/, /beat/, /percussion/] },
    { type: 'melody',      patterns: [/melody/, /lead/, /synth lead/] },
    { type: 'bassline',    patterns: [/bass/, /bassline/, /low end/] },
    { type: 'harmony',     patterns: [/harmony/, /chord/, /pad/] },
    { type: 'arrangement', patterns: [/arrange/, /structure/, /intro music/, /outro music/] },
    { type: 'export_track', patterns: [/export/, /save track/, /render music/] }
  ],
  APPLY_EFFECT: [
    { type: 'glow',      patterns: [/glow/, /bloom/] },
    { type: 'blur',      patterns: [/blur/, /soften/, /gaussian/] },
    { type: 'shadow',    patterns: [/shadow/, /drop shadow/] },
    { type: 'particles', patterns: [/particle/, /sparks/, /smoke/, /fog/] },
    { type: 'lens_flare', patterns: [/lens flare/, /flare/] },
    { type: 'chroma_aberration', patterns: [/chromatic aberration/, /chroma aberration/i, /color fringe/] },
    { type: 'distortion', patterns: [/distort/, /warp/, /ripple/] },
    { type: 'color_filter', patterns: [/filter/, /color filter/, /lut /i] },
    { type: 'explosion', patterns: [/explosion/, /explode/, /blast/] }
  ],
  RENDER_3D: [
    { type: 'set_resolution', patterns: [/(1080p|4k|720p|1440p|2k)/i] },
    { type: 'set_samples',    patterns: [/sample/, /quality/] },
    { type: 'set_lighting',   patterns: [/lighting/, /gi /i, /global illumination/i, /hdr/i] },
    { type: 'set_output',     patterns: [/output format/, /png/, /exr/, /image sequence/] },
    { type: 'bake_textures',  patterns: [/bake/, /texture bake/] },
    { type: 'render_pass',    patterns: [/render pass/, /pass /, /aov/] },
    { type: 'start_render',   patterns: [/start render/, /render now/, /begin render/] }
  ]
}

// ─── Parameter Extraction Patterns ─────────────────────────────────────────

const PARAM_PATTERNS = [
  { key: 'duration',    regex: /(\d+)\s*(?:sec|second|s)\b/i,        transform: v => parseInt(v, 10) },
  { key: 'speed',       regex: /speed\s*(\d+(?:\.\d+)?)x/i,          transform: v => parseFloat(v) },
  { key: 'intensity',   regex: /intensity\s*([\d.]+)/i,              transform: v => parseFloat(v) },
  { key: 'resolution',  regex: /\b(1080p|4k|720p|1440p|2k|2160p)\b/i, transform: v => v.toLowerCase() },
  { key: 'bitrate',     regex: /(\d+)\s*(?:mbps|mb|mbit)/i,         transform: v => parseInt(v, 10) },
  { key: 'startTime',   regex: /from\s*(\d{1,2}:\d{2}(?::\d{2})?)/i, transform: v => v },
  { key: 'endTime',     regex: /to\s*(\d{1,2}:\d{2}(?::\d{2})?)/i,   transform: v => v },
  { key: 'color',       regex: /(?:color|colour)\s+(\w+)/i,          transform: v => v.toLowerCase() },
  { key: 'position',    regex: /(?:at|position)\s*\(?(\d+)\s*[,x]\s*(\d+)\)?/i, transform: (_, x, y) => ({ x: +x, y: +y }) },
  { key: 'fps',         regex: /(\d+)\s*fps/i,                       transform: v => parseInt(v, 10) },
  { key: 'angle',       regex: /(?:angle|camera)\s*(\d+)/i,          transform: v => parseInt(v, 10) },
  { key: 'scale',       regex: /scale\s*([\d.]+)/i,                  transform: v => parseFloat(v) },
  { key: 'audioBitrate', regex: /audio\s*(\d+)\s*(?:kbps|kb)/i,      transform: v => parseInt(v, 10) },
  { key: 'format',      regex: /\b(mp4|mov|avi|wav|mp3|png|jpg|exr|glb|fbx|obj)\b/i, transform: v => v.toLowerCase() }
]

// ─── Dependency Graphs per Intent ──────────────────────────────────────────

const DEPENDENCY_GRAPHS = {
  EDIT_VIDEO: [
    ['denoise', 'color_grade'],
    ['denoise', 'stabilize'],
    ['trim', 'intro'],
    ['trim', 'transition'],
    ['intro', 'transition'],
    ['transition', 'subtitle'],
    ['subtitle', 'overlay'],
    ['overlay', 'export']
  ],
  CREATE_SCENE: [
    ['new_scene', 'set_background'],
    ['set_background', 'set_lighting'],
    ['set_lighting', 'set_camera'],
    ['set_camera', 'add_dialogue'],
    ['set_duration', 'new_scene']
  ],
  GENERATE_AUDIO: [
    ['generate_ambient', 'mix_audio'],
    ['generate_sfx', 'mix_audio'],
    ['voiceover', 'mix_audio'],
    ['dub', 'mix_audio'],
    ['mix_audio', 'export_audio']
  ],
  GENERATE_IMAGE: [
    ['generate_image', 'remove_bg'],
    ['generate_image', 'add_texture'],
    ['remove_bg', 'upscale'],
    ['add_texture', 'upscale'],
    ['upscale', 'export_image']
  ],
  GENERATE_GAME: [
    ['generate_level', 'create_character'],
    ['generate_level', 'create_enemy'],
    ['generate_level', 'create_npc'],
    ['create_character', 'setup_mechanics'],
    ['create_enemy', 'setup_mechanics'],
    ['create_npc', 'setup_mechanics'],
    ['setup_mechanics', 'export_asset']
  ],
  COMPOSE_MUSIC: [
    ['set_tempo', 'drums'],
    ['set_tempo', 'melody'],
    ['set_key', 'melody'],
    ['set_key', 'harmony'],
    ['drums', 'bassline'],
    ['bassline', 'melody'],
    ['melody', 'harmony'],
    ['harmony', 'arrangement'],
    ['arrangement', 'export_track']
  ],
  APPLY_EFFECT: [
    ['color_filter', 'glow'],
    ['glow', 'blur'],
    ['blur', 'shadow'],
    ['shadow', 'lens_flare'],
    ['lens_flare', 'particles'],
    ['particles', 'distortion'],
    ['distortion', 'chroma_aberration']
  ],
  RENDER_3D: [
    ['set_resolution', 'set_samples'],
    ['set_samples', 'set_lighting'],
    ['set_lighting', 'bake_textures'],
    ['bake_textures', 'render_pass'],
    ['render_pass', 'start_render']
  ]
}

// ─── Validation Rules per Intent ───────────────────────────────────────────

const VALIDATION_RULES = {
  EDIT_VIDEO: [
    { check: ops => ops.some(o => o.type === 'export'), message: 'No export operation — output will not be produced' }
  ],
  CREATE_SCENE: [
    { check: ops => ops.some(o => o.type === 'new_scene'), message: 'No new_scene operation — nothing to create' },
    { check: ops => ops.some(o => o.type === 'set_duration'), message: 'Scene duration not set — using default 5s' }
  ],
  GENERATE_AUDIO: [
    { check: ops => ops.some(o => o.type === 'export_audio'), message: 'No audio export — output will not be produced' }
  ],
  GENERATE_IMAGE: [
    { check: ops => ops.some(o => o.type === 'export_image'), message: 'No image export — output will not be produced' }
  ],
  GENERATE_GAME: [
    { check: ops => ops.some(o => o.type === 'export_asset'), message: 'No export operation — assets will not be persisted' }
  ],
  COMPOSE_MUSIC: [
    { check: ops => ops.some(o => o.type === 'export_track'), message: 'No export operation — track will not be rendered' }
  ],
  APPLY_EFFECT: [
    { check: ops => ops.length === 0, message: 'No effects specified — nothing to apply' }
  ],
  RENDER_3D: [
    { check: ops => ops.some(o => o.type === 'start_render'), message: 'No start_render — render will not kick off' }
  ]
}

// ─── Helper: Normalize prompt ──────────────────────────────────────────────

function normalizePrompt (prompt) {
  return prompt.trim().replace(/\s+/g, ' ')
}

// ─── Intent Scoring ────────────────────────────────────────────────────────

function scoreIntent (prompt, signature) {
  let score = 0
  for (const pattern of signature.triggers) {
    if (pattern.test(prompt)) {
      score += pattern.source.length // longer pattern = more specific = higher weight
    }
  }
  return score
}

function detectIntent (prompt) {
  let best = { intent: 'EDIT_VIDEO', score: 0 }
  for (const sig of INTENT_SIGNATURES) {
    const s = scoreIntent(prompt, sig)
    if (s > best.score) {
      best = { intent: sig.intent, score: s }
    }
  }
  return best
}

// ─── Operation Extraction ──────────────────────────────────────────────────

function extractParams (segment) {
  const params = {}
  for (const { key, regex, transform } of PARAM_PATTERNS) {
    const m = segment.match(regex)
    if (m) {
      const val = transform.length > 1 ? transform(...m) : transform(m[1])
      if (val != null) params[key] = val
    }
  }
  return params
}

function extractOperations (prompt, intent) {
  const defs = OPERATION_DEFS[intent] || []
  const found = []
  const seen = new Set()

  // Split compound segments on comma, semicolon, or pipe within the prompt
  const segments = prompt.split(/\s*[,;|]\s*/)

  for (const segment of segments) {
    for (const def of defs) {
      if (seen.has(def.type)) continue
      if (def.patterns.some(p => p.test(segment))) {
        const params = extractParams(segment)
        const priority = def.type === 'export' || def.type === 'start_render' ? 0 : 5
        found.push({ type: def.type, params, priority })
        seen.add(def.type)
      }
    }
  }

  // If nothing found, inject default operations for the intent
  if (found.length === 0) {
    const defaults = {
      EDIT_VIDEO:      [{ type: 'trim', params: {}, priority: 5 }, { type: 'export', params: {}, priority: 0 }],
      CREATE_SCENE:    [{ type: 'new_scene', params: {}, priority: 5 }, { type: 'set_duration', params: { duration: 5 }, priority: 3 }],
      GENERATE_AUDIO:  [{ type: 'generate_ambient', params: {}, priority: 5 }, { type: 'export_audio', params: {}, priority: 0 }],
      GENERATE_IMAGE:  [{ type: 'generate_image', params: {}, priority: 5 }, { type: 'export_image', params: {}, priority: 0 }],
      GENERATE_GAME:   [{ type: 'generate_level', params: {}, priority: 5 }, { type: 'export_asset', params: {}, priority: 0 }],
      COMPOSE_MUSIC:   [{ type: 'set_tempo', params: { bpm: 120 }, priority: 5 }, { type: 'export_track', params: {}, priority: 0 }],
      APPLY_EFFECT:    [{ type: 'glow', params: { intensity: 0.5 }, priority: 5 }],
      RENDER_3D:       [{ type: 'set_resolution', params: { resolution: '1080p' }, priority: 5 }, { type: 'start_render', params: {}, priority: 0 }]
    }
    return defaults[intent] || []
  }

  // Sort by priority descending
  found.sort((a, b) => b.priority - a.priority)
  return found
}

// ─── Public API ────────────────────────────────────────────────────────────

/**
 * Parse a natural language prompt into a structured pipeline plan.
 * @param {string} prompt
 * @returns {Plan}
 */
export function parsePrompt (prompt) {
  const raw = normalizePrompt(prompt)
  const { intent, score } = detectIntent(raw)
  const operations = extractOperations(raw, intent)

  // Confidence: ratio of matched chars to total length, clamped [0, 1]
  const matchedLen = operations.reduce((sum, op) => {
    const defs = OPERATION_DEFS[intent] || []
    const def = defs.find(d => d.type === op.type)
    return def ? 0 : sum // simple heuristic
  }, 0)

  const triggerChars = INTENT_SIGNATURES
    .find(s => s.intent === intent)
    .triggers
    .reduce((sum, p) => {
      const m = raw.match(p)
      return m ? sum + m[0].length : sum
    }, 0)

  const confidence = raw.length > 0
    ? Math.min(1, Math.round(((score / Math.max(...INTENT_SIGNATURES.map(s => scoreIntent(raw, s)), 1)) * 0.6 + (triggerChars / raw.length) * 0.4) * 100) / 100)
    : 0

  return { intent, operations, confidence, rawPrompt: raw }
}

/**
 * Expand a plan into a full pipeline specification.
 * @param {Plan} plan
 * @returns {ExpandedPlan}
 */
export function expandPlan (plan) {
  const { intent, operations } = plan
  const deps = DEPENDENCY_GRAPHS[intent] || []

  // Filter dependency edges to only include operations present in the plan
  const opTypes = new Set(operations.map(o => o.type))
  const dependencyGraph = deps
    .filter(([from, to]) => opTypes.has(from) && opTypes.has(to))
    .map(([from, to]) => [from, to])

  // Run validation rules
  const rules = VALIDATION_RULES[intent] || []
  const validation = rules
    .filter(rule => !rule.check(operations))
    .map(rule => rule.message)

  return { operations: [...operations], dependencyGraph, validation }
}

/**
 * Estimate computational complexity of a plan.
 * @param {Plan} plan
 * @returns {number}
 */
export function estimateComplexity (plan) {
  const baseCosts = {
    EDIT_VIDEO:      10,
    CREATE_SCENE:     8,
    GENERATE_AUDIO:   5,
    GENERATE_IMAGE:   6,
    GENERATE_GAME:   12,
    COMPOSE_MUSIC:    7,
    APPLY_EFFECT:     4,
    RENDER_3D:       15
  }

  const opCosts = {
    export: 2, start_render: 3, upscale: 3, bake_textures: 4,
    render_pass: 3, generate_image: 4, generate_level: 5
  }

  const base = baseCosts[plan.intent] || 5
  const ops = plan.operations.reduce((sum, op) => sum + (opCosts[op.type] || 1), 0)
  const paramBonus = plan.operations.reduce((sum, op) => sum + Object.keys(op.params).length * 0.5, 0)

  return Math.round(base + ops + paramBonus)
}
