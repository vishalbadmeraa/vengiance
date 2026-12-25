// vengiance/genres/genre-objects.js
// THE OBJECT INVENTORY — genre-aware props, environments, creatures, and
// set dressing. Every entry declares HOW it can be generated today:
//   tree      → core/tree-builder.js (Weber-Penn / L-system)
//   terrain   → core/terrain/erosion.js
//   water     → assets/water.js + particles
//   grass     → assets/grass.js
//   rocks     → assets/rocks.js
//   buildings → assets/buildings.js
//   vehicles  → assets/vehicles.js
//   animals   → assets/animals.js  (also ENTITY_DATABASE in composer/)
//   particles → core/gpu-particles.js
//   sdf       → core/sdf.js + sdf-transforms.js (primitive composition)
//   glb       → bundled asset (assets/models/*)
//   mesh      → procedural mesh gen (lib/ai-ml/ai-asset-gen.ts)
//   pixel     → generate.js 2D image parser
//   audio     → knowledge/sounds.json + audio/synth.js
//   wfc       → core/procedural/wfc.js (tiling)
//   unknown   → needs a new generator (the honest 1-5%)
// This is the "prefab library" layer — like Blender/Unity/Unreal node mixers.

const GEN = {
  tree: 'tree', terrain: 'terrain', water: 'water', grass: 'grass', rocks: 'rocks',
  buildings: 'buildings', vehicles: 'vehicles', animals: 'animals', particles: 'particles',
  sdf: 'sdf', glb: 'glb', mesh: 'mesh', pixel: 'pixel', audio: 'audio', wfc: 'wfc', unknown: 'unknown'
};

export const GENRE_OBJECTS = {

  horror: {
    environments: [
      { name: 'decaying mansion', gen: GEN.buildings, dressing: 'broken stairs, rotted beams, shattered windows' },
      { name: 'fog graveyard', gen: GEN.terrain, dressing: 'tilting headstones, dead trees, iron gates' },
      { name: 'dark asylum', gen: GEN.buildings, dressing: 'barred windows, peeling paint, flicker bulbs' },
      { name: 'abandoned basement', gen: GEN.sdf, dressing: 'rusted pipes, puddles, crumbling concrete' }
    ],
    props: [
      { name: 'broken piano', gen: GEN.unknown, dressing: 'missing keys, dust sheet over half, warped strings' },
      { name: 'cracked mirror', gen: GEN.sdf, dressing: 'spider-web fractures, tarnished frame' },
      { name: 'candelabra', gen: GEN.sdf, dressing: 'dripping wax, three guttering flames' },
      { name: 'old portrait frames', gen: GEN.pixel, dressing: 'eyes scratched out, bowing walls' },
      { name: 'cobwebs', gen: GEN.particles, dressing: 'corner drapes, dust motes caught in light' },
      { name: 'drop-cloth furniture', gen: GEN.sdf, dressing: 'sheet-covered shapes that might move' },
      { name: 'cursed objects', gen: GEN.mesh, dressing: 'puzzle box, dybbuk chest, haunted doll, storybook' },
      { name: 'rusty toys', gen: GEN.sdf, dressing: 'dolls, teddy bear with button eyes' },
      { name: 'rotting bed', gen: GEN.mesh, dressing: 'sagging mattress, stained linen, bedposts' },
      { name: 'creaking door', gen: GEN.sdf, dressing: 'warped frame, gap of darkness beneath' },
      { name: 'dust sheets', gen: GEN.sdf, dressing: 'draped over furniture shapes, settling motes' }
    ],
    creatures: [
      { name: 'ghost', gen: GEN.particles, dressing: 'translucent drift, trailing fog' },
      { name: 'shadow figure', gen: GEN.particles, dressing: 'tall silhouette, wrong stillness' },
      { name: 'rats', gen: GEN.animals, dressing: 'skittering at baseboards' },
      { name: 'faceless ghoul', gen: GEN.mesh, dressing: 'the Pishacha/Null family' }
    ],
    dressing: [
      'dust sheets', 'broken glass', 'dead flowers', 'overturned chairs', 'leaky ceilings',
      'scratch marks on walls', 'old letters', 'rust', 'mold', 'moth-eaten curtains', 'black mold veins'
    ]
  },

  scifi: {
    environments: [
      { name: 'neon city streets', gen: GEN.buildings, dressing: 'rain-slick asphalt reflecting signage' },
      { name: 'space station corridor', gen: GEN.wfc, dressing: 'modular panels, hazard stripes, ducts' },
      { name: 'ship bridge', gen: GEN.sdf, dressing: 'console banks, holo-displays, viewport' },
      { name: 'reactor core', gen: GEN.sdf, dressing: 'glowing power cells, pipes, warning lights' }
    ],
    props: [
      { name: 'neon signs', gen: GEN.particles, dressing: 'flickering glyphs, broken letters' },
      { name: 'holograms', gen: GEN.particles, dressing: 'floating interfaces, ghost projections' },
      { name: 'CRT/monitors', gen: GEN.sdf, dressing: 'static, scanning lines, worn casings' },
      { name: 'greebles', gen: GEN.sdf, dressing: 'panels, vents, antennas, random tech bits' },
      { name: 'pipes & ducts', gen: GEN.sdf, dressing: 'steam bursts, condensation drips' },
      { name: 'hazard containers', gen: GEN.sdf, dressing: 'sealed drums, biohazard labels' },
      { name: 'robots/drones', gen: GEN.vehicles, dressing: 'patrolling lights, hydraulic joints' },
      { name: 'shipping crates', gen: GEN.sdf, dressing: 'stacked containers, faded stamps' },
      { name: 'space suits', gen: GEN.unknown, dressing: 'empty and facing the wall' },
      { name: 'consoles', gen: GEN.sdf, dressing: 'keyboards, switches, red/blue status lights' }
    ],
    creatures: [
      { name: 'android', gen: GEN.mesh, dressing: 'unsettling stillness, glowing optic' },
      { name: 'hologram AI', gen: GEN.particles, dressing: 'face made of light' },
      { name: 'alien lifeform', gen: GEN.mesh, dressing: 'unknown silhouette in the vents' }
    ],
    dressing: [
      'warning stripes', 'static screens', 'wire bundles', 'steam vents', 'garbage drones',
      'painted arrows', 'flicker bulbs', 'catwalks', 'data cables', 'scorch marks'
    ]
  },

  crime: {
    environments: [
      { name: 'noir detective office', gen: GEN.buildings, dressing: 'venetian blinds, drawn shades' },
      { name: 'rain-soaked street', gen: GEN.terrain, dressing: 'puddles catching neon, mist' },
      { name: 'smoky bar/diner', gen: GEN.sdf, dressing: 'bar stools, jukebox, cracked vinyl' },
      { name: 'warehouse', gen: GEN.buildings, dressing: 'crates, hanging bulbs, oil stains' }
    ],
    props: [
      { name: 'venetian blinds', gen: GEN.sdf, dressing: 'slats casting prison-bar shadows' },
      { name: 'desk lamp', gen: GEN.sdf, dressing: 'single pool of light on the case file' },
      { name: 'trench coat & fedora', gen: GEN.unknown, dressing: 'hung on the door hook' },
      { name: 'whiskey glass & ashtray', gen: GEN.sdf, dressing: 'smoke curling up' },
      { name: 'typewriter/ledger', gen: GEN.sdf, dressing: 'half-typed confession' },
      { name: 'filing cabinet', gen: GEN.sdf, dressing: 'drawers open, papers spilling' },
      { name: 'revolver', gen: GEN.mesh, dressing: 'cold on the desk' },
      { name: 'rotary phone', gen: GEN.sdf, dressing: 'it rings at 3am' },
      { name: 'wall clock', gen: GEN.sdf, dressing: 'ticking, 10 past midnight' },
      { name: 'safe', gen: GEN.sdf, dressing: 'cracked dial, rusted hinges' }
    ],
    creatures: [
      { name: 'informant', gen: GEN.animals, dressing: 'shadow at the end of the alley' },
      { name: 'stray cat', gen: GEN.animals, dressing: 'walks across the wet street' }
    ],
    dressing: [
      'newspapers', 'cigarette butts', 'puddles', 'broken neon', 'fog', 'crow yarn shadows',
      'police tape', 'footprints in wet concrete', 'half-open curtains', 'gutter rain'
    ]
  },

  action: {
    environments: [
      { name: 'battlefield', gen: GEN.terrain, dressing: 'craters, smoke columns, wreckage' },
      { name: 'rooftop chase', gen: GEN.buildings, dressing: 'AC units, vents, gap jumps' },
      { name: 'warehouse fight', gen: GEN.sdf, dressing: 'catwalks, hanging chains, forklifts' },
      { name: 'highway', gen: GEN.terrain, dressing: 'flipped cars, barriers, fuel fires' }
    ],
    props: [
      { name: 'exploding barrels', gen: GEN.sdf, dressing: 'leaking, red bands' },
      { name: 'crash debris', gen: GEN.particles, dressing: 'smoke, sparks, glass spray' },
      { name: 'smoke columns', gen: GEN.particles, dressing: 'rising from wreckage' },
      { name: 'skid marks', gen: GEN.sdf, dressing: 'tire streaks on asphalt' },
      { name: 'vehicles', gen: GEN.vehicles, dressing: 'pursuit cars, bikes, truck' },
      { name: 'weapons rack', gen: GEN.sdf, dressing: 'silhouettes, muzzle flashes' },
      { name: 'cover walls', gen: GEN.sdf, dressing: 'concrete barriers, sandbags' },
      { name: 'scaffolding', gen: GEN.sdf, dressing: 'sways under weight' }
    ],
    creatures: [
      { name: 'enemy squad', gen: GEN.animals, dressing: 'advancing in formation' },
      { name: 'hostage', gen: GEN.animals, dressing: 'roped, eyes wide' }
    ],
    dressing: [
      'dust', 'sparks', 'bullet holes', 'broken glass', 'smoke trails', 'muzzle flash',
      'skid marks', 'loose cables', 'torn posters', 'helicopter wash'
    ]
  },

  romance: {
    environments: [
      { name: 'garden at golden hour', gen: GEN.terrain, dressing: 'blooming roses, gravel paths' },
      { name: 'seaside pier', gen: GEN.water, dressing: 'boardwalk, strings of lamps' },
      { name: 'cafe window', gen: GEN.buildings, dressing: 'fogging glass, warm light' },
      { name: 'rooftop terrace', gen: GEN.sdf, dressing: 'fairy lights, potted plants' }
    ],
    props: [
      { name: 'love letters', gen: GEN.pixel, dressing: 'tied in ribbon' },
      { name: 'wilting/getting flowers', gen: GEN.tree, dressing: 'bouquet, petals on the bed' },
      { name: 'matching umbrellas', gen: GEN.sdf, dressing: 'two leaning together' },
      { name: 'lanterns', gen: GEN.sdf, dressing: 'floating glow, paper softness' },
      { name: 'petals', gen: GEN.particles, dressing: 'drifting, landing, staying' },
      { name: 'old photos', gen: GEN.pixel, dressing: 'curling edges, faded' },
      { name: 'empty chair', gen: GEN.sdf, dressing: 'on the pier, facing the sunset' },
      { name: 'swing', gen: GEN.sdf, dressing: 'still moving slightly' },
      { name: 'record player', gen: GEN.sdf, dressing: 'vinyl spinning slow' }
    ],
    creatures: [
      { name: 'birds', gen: GEN.animals, dressing: 'taking off at the kiss' },
      { name: 'fireflies', gen: GEN.particles, dressing: 'drifting between them' }
    ],
    dressing: [
      'petals', 'candlelight', 'mist', 'string lights', 'soft rain', 'shared blanket',
      'two cups still steaming', 'bookmarks', 'polaroids on string', 'pastel dusk'
    ]
  },

  drama: {
    environments: [
      { name: 'family kitchen', gen: GEN.sdf, dressing: 'chipped countertops, kettle steam' },
      { name: 'hospital corridor', gen: GEN.buildings, dressing: 'linoleum, waiting chairs' },
      { name: 'rain window apartment', gen: GEN.buildings, dressing: 'drip trails, muted light' },
      { name: 'funeral hall empty', gen: GEN.sdf, dressing: 'folded chairs, single vase' }
    ],
    props: [
      { name: 'suitcase', gen: GEN.sdf, dressing: 'packed and waiting by the door' },
      { name: 'unfinished meal', gen: GEN.sdf, dressing: 'two plates, one untouched' },
      { name: 'letters', gen: GEN.pixel, dressing: 'unsent envelopes' },
      { name: 'phone', gen: GEN.sdf, dressing: 'screen lit with an old contact' },
      { name: 'medicine bottles', gen: GEN.sdf, dressing: 'counted out' },
      { name: 'wedding ring', gen: GEN.sdf, dressing: 'on the sink edge' }
    ],
    creatures: [
      { name: 'old dog', gen: GEN.animals, dressing: 'sleeping in the doorway' },
      { name: 'neighbor at the window', gen: GEN.animals, dressing: 'looking away' }
    ],
    dressing: [
      'laundry', 'unopened mail', 'cold tea', 'scratched photos', 'thinning curtains',
      'coats in a pile', 'cracked mug', 'dust on shelves', 'half-heard radio'
    ]
  },

  comedy: {
    environments: [
      { name: 'messy kitchen', gen: GEN.sdf, dressing: 'pancake chaos, flour cloud' },
      { name: 'living room', gen: GEN.sdf, dressing: 'tangled wires, overflowing couch' },
      { name: 'office open plan', gen: GEN.buildings, dressing: 'birthday balloons stuck in the fan' },
      { name: 'mall / street', gen: GEN.buildings, dressing: 'slip-and-slide hazards' }
    ],
    props: [
      { name: 'banana peel', gen: GEN.sdf, dressing: 'optically placed' },
      { name: 'confetti', gen: GEN.particles, dressing: 'drifting survivors of a party' },
      { name: 'googly eyes on everything', gen: GEN.particles, dressing: 'decal scatter, wrong on purpose' },
      { name: 'fart cushion', gen: GEN.sdf, dressing: 'on the chair' },
      { name: 'cake', gen: GEN.sdf, dressing: 'one slice missing, culprit crumbs' },
      { name: 'wardrobe malfunction props', gen: GEN.sdf, dressing: 'fake mustaches, clown noses' },
      { name: 'paint bucket', gen: GEN.sdf, dressing: 'on a half-open door' },
      { name: 'remote control', gen: GEN.sdf, dressing: 'stuck under the couch' },
      { name: 'trampoline', gen: GEN.sdf, dressing: 'definitely not rated for this' },
      { name: 'giant sandwich', gen: GEN.sdf, dressing: 'Tobo-grade snack stack' }
    ],
    creatures: [
      { name: 'cat', gen: GEN.animals, dressing: 'knocks the thing off the shelf' },
      { name: 'squirrel', gen: GEN.animals, dressing: 'steals the peanut' }
    ],
    dressing: [
      'confetti', 'party hats', 'duct tape solutions', 'sticky notes', 'mismatched socks',
      'lego on the floor', 'inflatable decorations', 'googly eyes on everything'
    ]
  },

  documentary: {
    environments: [
      { name: 'jungle interior', gen: GEN.terrain, dressing: 'canopy layers, leaf litter, shafts of light' },
      { name: 'savanna plain', gen: GEN.terrain, dressing: 'acacia silhouettes, dust devils' },
      { name: 'mountain trail', gen: GEN.terrain, dressing: 'switchbacks, scree, distant peaks' },
      { name: 'village / workshop', gen: GEN.buildings, dressing: 'tools of the craft, daily rhythm' }
    ],
    props: [
      { name: 'liana vines', gen: GEN.tree, dressing: 'dangling, swing weight' },
      { name: 'canopy trees', gen: GEN.tree, dressing: 'emergent, buttressed trunks' },
      { name: 'epiphytes', gen: GEN.grass, dressing: 'ferns, orchids, bromeliads on branches' },
      { name: 'river & waterfall', gen: GEN.water, dressing: 'mist, smooth stones' },
      { name: 'rock', gen: GEN.rocks, dressing: 'mossed, blade-edged, tilted' },
      { name: 'leaf litter', gen: GEN.particles, dressing: 'brown crackle floor layer' },
      { name: 'recording gear', gen: GEN.sdf, dressing: 'boom mic, field kit, tripod' },
      { name: 'field notebook', gen: GEN.pixel, dressing: 'handwritten observations' },
      { name: 'exhibit/craft table', gen: GEN.sdf, dressing: 'objects of the subject' },
      { name: 'camera rig', gen: GEN.sdf, dressing: 'long lens, weather-proofing' }
    ],
    creatures: [
      { name: 'jaguar', gen: GEN.animals, dressing: 'dappled light, still' },
      { name: 'macaw flock', gen: GEN.animals, dressing: 'screaming overhead' },
      { name: 'snake', gen: GEN.animals, dressing: 'coiled on a log' },
      { name: 'monkey troop', gen: GEN.animals, dressing: 'canopy travel' },
      { name: 'butterflies', gen: GEN.particles, dressing: 'mud-puddling' }
    ],
    dressing: [
      'leaf litter', 'moss', 'fallen fruit', 'termite mounds', 'animal tracks',
      'wind in grass', 'rain on leaves', 'village smoke', 'workshop dust in light'
    ]
  },

  thriller: {
    environments: [
      { name: 'empty train station', gen: GEN.buildings, dressing: 'single lit bench, schedule board' },
      { name: 'hotel corridor', gen: GEN.sdf, dressing: 'identical doors, one ajar' },
      { name: 'surveillance room', gen: GEN.sdf, dressing: 'screen wall, coffee cups, wires' },
      { name: 'rooftop at night', gen: GEN.buildings, dressing: 'antenna silhouettes, wind' }
    ],
    props: [
      { name: 'clocks', gen: GEN.sdf, dressing: 'all ticking out of sync' },
      { name: 'trap doors / panels', gen: GEN.sdf, dressing: 'hairline seams' },
      { name: 'telephones', gen: GEN.sdf, dressing: 'ringing in an empty room' },
      { name: 'release forms', gen: GEN.pixel, dressing: 'redacted, stamped, misfiled' },
      { name: 'expired tickets', gen: GEN.pixel, dressing: 'scattered by the vents' },
      { name: 'pursuit vehicles', gen: GEN.vehicles, dressing: 'headlights far behind' },
      { name: 'dossiers', gen: GEN.pixel, dressing: 'redacted lines' },
      { name: 'elevator', gen: GEN.sdf, dressing: 'doors parting on the wrong floor' },
      { name: 'gloves & tools', gen: GEN.sdf, dressing: 'arranged with obsession' },
      { name: 'mirrors', gen: GEN.sdf, dressing: 'reflections one beat late' }
    ],
    creatures: [
      { name: 'watcher', gen: GEN.animals, dressing: 'seen in the window across' },
      { name: 'pigeons', gen: GEN.animals, dressing: 'burst from nothing' }
    ],
    dressing: [
      'release forms', 'cellophane tape', 'empty coffee cups', 'expired tickets',
      'misaligned frames', 'cut wires', 'sent messages', 'turning pages'
    ]
  }
};

// ─── Scene packs (environment presets = the "WordPress site" of sets) ───
export const SCENE_PACKS = {
  'haunted-house': {
    genre: 'horror', title: 'Haunted House', sky: 'night', light: 'single flicker practicals',
    audioBed: ['whisper', 'door_creak', 'heartbeat'],
    objects: [
      ['decaying mansion', 1], ['cracked mirror', 2], ['candelabra', 3], ['cobwebs', 12],
      ['drop-cloth furniture', 4], ['broken piano', 1], ['old portrait frames', 5],
      ['creaking door', 6], ['rusty toys', 3], ['dust sheets', 9], ['cursed objects', 2]
    ],
    creatures: [['ghost', 2], ['shadow figure', 3], ['rats', 6]]
  },
  jungle: {
    genre: 'documentary', title: 'Deep Jungle', sky: 'canopy gaps', light: 'shafts of sun',
    audioBed: ['bird', 'water', 'wind'],
    objects: [
      ['canopy trees', 8], ['liana vines', 20], ['epiphytes', 15], ['rock', 10],
      ['river & waterfall', 1], ['leaf litter', 100]
    ],
    creatures: [['jaguar', 1], ['macaw flock', 4], ['snake', 2], ['monkey troop', 6], ['butterflies', 30]]
  },
  'neon-city': {
    genre: 'scifi', title: 'Neon City', sky: 'dark haze', light: 'neon strips + rain',
    audioBed: ['engine_hum', 'alarm', 'teleport'],
    objects: [
      ['neon signs', 30], ['greebles', 40], ['pipes & ducts', 12], ['shipping crates', 8],
      ['holograms', 6], ['CRT/monitors', 10], ['hazard containers', 5]
    ],
    creatures: [['android', 3], ['hologram AI', 2]]
  },
  'noir-office': {
    genre: 'crime', title: 'Noir Detective Office', sky: 'night rain', light: 'desk lamp + blinds',
    audioBed: ['siren', 'door_creak', 'telephone'],
    objects: [
      ['venetian blinds', 1], ['desk lamp', 1], ['trench coat & fedora', 1],
      ['whiskey glass & ashtray', 3], ['typewriter/ledger', 1], ['filing cabinet', 2],
      ['revolver', 1], ['rotary phone', 1], ['wall clock', 2], ['safe', 1], ['newspapers', 6]
    ],
    creatures: [['stray cat', 1]]
  },
  battlefield: {
    genre: 'action', title: 'Battlefield', sky: 'smoke-lit dusk', light: 'gunfire flashes',
    audioBed: ['explosion', 'gunshot', 'whoosh_large'],
    objects: [
      ['crash debris', 12], ['vehicles', 4], ['exploding barrels', 3], ['cover walls', 6],
      ['scaffolding', 2], ['weapons rack', 2], ['smoke columns', 8], ['skid marks', 4]
    ],
    creatures: [['enemy squad', 6], ['hostage', 1]]
  },
  'golden-garden': {
    genre: 'romance', title: 'Golden Hour Garden', sky: 'sunset', light: 'warm low sun',
    audioBed: ['bell', 'bird', 'water'],
    objects: [
      ['lanterns', 8], ['wilting/getting flowers', 30], ['swing', 1], ['empty chair', 2],
      ['old photos', 5], ['matching umbrellas', 2], ['petals', 50]
    ],
    creatures: [['birds', 4], ['fireflies', 20]]
  },
  'family-kitchen': {
    genre: 'drama', title: 'Family Kitchen', sky: 'overcast window', light: 'natural soft',
    audioBed: ['water', 'door_creak', 'wind'],
    objects: [
      ['unfinished meal', 1], ['letters', 4], ['suitcase', 1], ['phone', 1],
      ['medicine bottles', 3], ['wedding ring', 1], ['cold tea', 3], ['unopened mail', 5]
    ],
    creatures: [['old dog', 1]]
  },
  'comedy-kitchen': {
    genre: 'comedy', title: 'Comedy Kitchen', sky: 'bright day', light: 'flat high-key',
    audioBed: ['coin_pickup', 'bell', 'swoosh'],
    objects: [
      ['banana peel', 4], ['cake', 1], ['paint bucket', 2], ['fart cushion', 1],
      ['trampoline', 1], ['giant sandwich', 1], ['confetti', 30], ['googly eyes on everything', 20]
    ],
    creatures: [['cat', 2]]
  },
  'the-station': {
    genre: 'thriller', title: 'Empty Station', sky: 'night', light: 'single halogens',
    audioBed: ['heartbeat', 'whisper', 'siren'],
    objects: [
      ['clocks', 6], ['trap doors / panels', 3], ['telephones', 3], ['dossiers', 5],
      ['elevator', 1], ['mirrors', 4], ['release forms', 9], ['expired tickets', 15]
    ],
    creatures: [['watcher', 1], ['pigeons', 3]]
  }
};

export function getScenePack(name) {
  return SCENE_PACKS[name] || null;
}

export function packCoverage(pack) {
  const all = pack.objects.concat(pack.creatures || []);
  let n = 0, known = 0;
  const missing = [];
  const genMap = {};
  for (const [objName] of all) {
    const entry = findObject(pack.genre, objName);
    n++;
    if (entry && entry.gen !== GEN.unknown) { known++; genMap[entry.gen] = (genMap[entry.gen] || 0) + 1; }
    else missing.push(objName);
  }
  return {
    total: n,
    generatable: known,
    coveragePct: Math.round((known / n) * 100),
    missing,
    byGenerator: genMap
  };
}

export function findObject(genreId, name) {
  const g = GENRE_OBJECTS[genreId];
  if (!g) return null;
  for (const cat of ['environments', 'props', 'creatures']) {
    const hit = g[cat] && g[cat].find(o => o.name === name);
    if (hit) return { ...hit, category: cat };
  }
  return null;
}

export function listAllObjects() {
  const out = {};
  for (const [genreId, g] of Object.entries(GENRE_OBJECTS)) {
    const all = [...g.environments, ...g.props, ...g.creatures].map(o => ({ name: o.name, gen: o.gen, category: o.category || inferCategory(o, g), dressing: o.dressing }));
    out[genreId] = all;
  }
  return out;
}

function inferCategory(o, g) {
  if (g.environments.includes(o)) return 'environments';
  if (g.props.includes(o)) return 'props';
  return 'creatures';
}

// Overall readiness: what % of the entire inventory is already generatable
export function inventoryReadiness() {
  let n = 0, known = 0;
  const byGen = {};
  for (const [, g] of Object.entries(GENRE_OBJECTS)) {
    for (const cat of ['environments', 'props', 'creatures']) {
      for (const o of g[cat] || []) {
        n++;
        if (o.gen !== GEN.unknown) { known++; byGen[o.gen] = (byGen[o.gen] || 0) + 1; }
      }
    }
  }
  return { total: n, generatable: known, coveragePct: Math.round((known / n) * 100), byGen };
}

export { GEN };