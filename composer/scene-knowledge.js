const ENTITY_DATABASE = {

  cat: { tags: ['animal', 'mammal', 'pet', 'feline'], sdfType: 'cat', defaultScale: [0.5, 0.5, 0.5],
    behaviors: ['wander', 'sleep', 'hunt', 'flee'], sound: 'meow', lifespan: 15, diet: 'carnivore',
    materials: { primary: 'fur', secondary: 'skin' } },

  dog: { tags: ['animal', 'mammal', 'pet', 'canine'], sdfType: 'dog', defaultScale: [0.7, 0.7, 0.7],
    behaviors: ['follow', 'fetch', 'guard', 'wander'], sound: 'bark', lifespan: 13, diet: 'omnivore',
    materials: { primary: 'fur', secondary: 'skin' } },

  bird: { tags: ['animal', 'bird', 'flying'], sdfType: 'bird', defaultScale: [0.3, 0.3, 0.3],
    behaviors: ['fly', 'perch', 'peck', 'flee'], sound: 'chirp', lifespan: 5, diet: 'herbivore',
    materials: { primary: 'feather', secondary: 'bone' } },

  fish: { tags: ['animal', 'fish', 'aquatic'], sdfType: 'fish', defaultScale: [0.4, 0.2, 0.2],
    behaviors: ['swim', 'school', 'hide'], sound: null, lifespan: 8, diet: 'herbivore',
    materials: { primary: 'scale', secondary: 'flesh' } },

  horse: { tags: ['animal', 'mammal', 'mount', 'large'], sdfType: 'horse', defaultScale: [1.2, 1.2, 1.2],
    behaviors: ['gallop', 'trot', 'flee', 'follow'], sound: 'neigh', lifespan: 25, diet: 'herbivore',
    materials: { primary: 'fur', secondary: 'hair' } },

  wolf: { tags: ['animal', 'mammal', 'predator', 'pack'], sdfType: 'wolf', defaultScale: [0.8, 0.8, 0.8],
    behaviors: ['hunt', 'howl', 'chase', 'patrol'], sound: 'howl', lifespan: 12, diet: 'carnivore',
    materials: { primary: 'fur', secondary: 'skin' } },

  bear: { tags: ['animal', 'mammal', 'predator', 'large'], sdfType: 'bear', defaultScale: [1.5, 1.5, 1.5],
    behaviors: ['patrol', 'attack', 'sleep', 'forage'], sound: 'roar', lifespan: 20, diet: 'omnivore',
    materials: { primary: 'fur', secondary: 'fat' } },

  deer: { tags: ['animal', 'mammal', 'prey', 'herbivore'], sdfType: 'deer', defaultScale: [0.9, 0.9, 0.9],
    behaviors: ['graze', 'flee', 'leap', 'wander'], sound: 'bleat', lifespan: 10, diet: 'herbivore',
    materials: { primary: 'fur', secondary: 'antler' } },

  rabbit: { tags: ['animal', 'mammal', 'prey', 'small'], sdfType: 'rabbit', defaultScale: [0.3, 0.3, 0.3],
    behaviors: ['hop', 'burrow', 'flee', 'forage'], sound: 'squeak', lifespan: 6, diet: 'herbivore',
    materials: { primary: 'fur', secondary: 'skin' } },

  snake: { tags: ['animal', 'reptile', 'predator'], sdfType: 'snake', defaultScale: [0.2, 0.2, 1.0],
    behaviors: ['slither', 'strike', 'hide'], sound: 'hiss', lifespan: 15, diet: 'carnivore',
    materials: { primary: 'scale', secondary: 'scale' } },

  dragon: { tags: ['fantasy', 'creature', 'flying', 'boss'], sdfType: 'dragon', defaultScale: [3.0, 3.0, 3.0],
    behaviors: ['fly', 'breathe_fire', 'land', 'attack'], sound: 'dragon_roar', lifespan: 1000, diet: 'carnivore',
    materials: { primary: 'scale', secondary: 'leather' } },

  goblin: { tags: ['humanoid', 'fantasy', 'enemy', 'small'], sdfType: 'goblin', defaultScale: [0.6, 0.6, 0.6],
    behaviors: ['patrol', 'attack', 'flee', 'ambush'], sound: 'goblin_yell', lifespan: 40, diet: 'omnivore',
    materials: { primary: 'skin', secondary: 'cloth' } },

  elf: { tags: ['humanoid', 'fantasy', 'friendly'], sdfType: 'elf', defaultScale: [1.0, 1.0, 1.0],
    behaviors: ['wander', 'shoot', 'heal', 'craft'], sound: 'elf_speak', lifespan: 500, diet: 'herbivore',
    materials: { primary: 'skin', secondary: 'silk' } },

  dwarf: { tags: ['humanoid', 'fantasy', 'friendly'], sdfType: 'dwarf', defaultScale: [0.8, 0.8, 0.8],
    behaviors: ['mine', 'smith', 'guard', 'fight'], sound: 'dwarf_laugh', lifespan: 300, diet: 'omnivore',
    materials: { primary: 'skin', secondary: 'metal' } },

  fairy: { tags: ['fantasy', 'creature', 'flying', 'magical'], sdfType: 'fairy', defaultScale: [0.15, 0.15, 0.15],
    behaviors: ['flit', 'glow', 'heal', 'hide'], sound: 'fairy_chime', lifespan: 200, diet: 'nectar',
    materials: { primary: 'magic', secondary: 'wing' } },

  zombie: { tags: ['humanoid', 'undead', 'enemy'], sdfType: 'zombie', defaultScale: [0.9, 0.9, 0.9],
    behaviors: ['shamble', 'attack', 'groan', 'swarm'], sound: 'zombie_groan', lifespan: Infinity, diet: 'carnivore',
    materials: { primary: 'flesh', secondary: 'bone' } },

  skeleton: { tags: ['humanoid', 'undead', 'enemy'], sdfType: 'skeleton', defaultScale: [0.9, 0.9, 0.9],
    behaviors: ['patrol', 'shoot_bow', 'guard', 'rattle'], sound: 'skeleton_clatter', lifespan: Infinity, diet: null,
    materials: { primary: 'bone', secondary: 'bone' } },

  villager: { tags: ['humanoid', 'human', 'friendly'], sdfType: 'human', defaultScale: [0.9, 0.9, 0.9],
    behaviors: ['work', 'walk', 'talk', 'flee'], sound: 'human_talk', lifespan: 70, diet: 'omnivore',
    materials: { primary: 'skin', secondary: 'cloth' } },

  guard: { tags: ['humanoid', 'human', 'friendly'], sdfType: 'human', defaultScale: [1.0, 1.0, 1.0],
    behaviors: ['patrol', 'guard', 'attack', 'chase'], sound: 'guard_alert', lifespan: 60, diet: 'omnivore',
    materials: { primary: 'skin', secondary: 'metal_armor' } },

  merchant: { tags: ['humanoid', 'human', 'friendly'], sdfType: 'human', defaultScale: [0.9, 0.9, 0.9],
    behaviors: ['trade', 'idle', 'travel', 'barter'], sound: 'merchant_chant', lifespan: 65, diet: 'omnivore',
    materials: { primary: 'skin', secondary: 'velvet' } },

  wizard: { tags: ['humanoid', 'human', 'magical'], sdfType: 'human', defaultScale: [0.9, 0.9, 0.9],
    behaviors: ['cast', 'teleport', 'meditate', 'enchant'], sound: 'wizard_incant', lifespan: 200, diet: 'herbivore',
    materials: { primary: 'skin', secondary: 'robe' } },

  warrior: { tags: ['humanoid', 'human', 'combat'], sdfType: 'human', defaultScale: [1.1, 1.1, 1.1],
    behaviors: ['attack', 'block', 'charge', 'rally'], sound: 'warrior_shout', lifespan: 55, diet: 'omnivore',
    materials: { primary: 'skin', secondary: 'plate_armor' } },

  tree: { tags: ['vegetation', 'plant', 'static'], sdfType: 'tree', defaultScale: [1.0, 1.5, 1.0],
    behaviors: ['grow', 'sway', 'shed_leaves'], variations: ['oak', 'pine', 'birch', 'willow', 'palm'],
    sound: 'wind_rustle', materials: { primary: 'wood', secondary: 'leaf' } },

  bush: { tags: ['vegetation', 'plant', 'static'], sdfType: 'bush', defaultScale: [0.8, 0.6, 0.8],
    behaviors: ['rustle', 'grow'], variations: ['berry', 'flowering', 'thorn', 'evergreen'],
    sound: 'rustle', materials: { primary: 'leaf', secondary: 'wood' } },

  flower: { tags: ['vegetation', 'plant', 'decorative'], sdfType: 'flower', defaultScale: [0.2, 0.3, 0.2],
    behaviors: ['bloom', 'wilt', 'sway'], variations: ['rose', 'tulip', 'daisy', 'sunflower', 'lily'],
    sound: null, materials: { primary: 'petal', secondary: 'stem' } },

  mushroom: { tags: ['vegetation', 'fungus', 'magical'], sdfType: 'mushroom', defaultScale: [0.3, 0.3, 0.3],
    behaviors: ['spread_spores', 'glow'], variations: ['brown', 'red_spotted', 'glowing', 'tall'],
    sound: null, materials: { primary: 'flesh', secondary: 'fiber' } },

  rock: { tags: ['environment', 'terrain', 'static'], sdfType: 'rock', defaultScale: [0.8, 0.6, 0.8],
    behaviors: [], variations: ['granite', 'limestone', 'basalt', 'slate'],
    sound: null, materials: { primary: 'stone', secondary: 'mineral' } },

  chest: { tags: ['object', 'container', 'interactive'], sdfType: 'chest', defaultScale: [0.6, 0.5, 0.6],
    behaviors: ['open', 'close', 'locked', 'spawn_loot'], variations: ['wooden', 'iron', 'golden', 'magical', 'trapped'],
    sound: 'chest_open', materials: { primary: 'wood', secondary: 'metal' } },

  door: { tags: ['object', 'structure', 'interactive'], sdfType: 'door', defaultScale: [1.0, 2.0, 0.2],
    behaviors: ['open', 'close', 'lock', 'unlock'], variations: ['wooden', 'iron', 'stone', 'secret', 'portcullis'],
    sound: 'door_creak', materials: { primary: 'wood', secondary: 'metal' } },

  bridge: { tags: ['structure', 'terrain', 'passage'], sdfType: 'bridge', defaultScale: [3.0, 0.5, 1.2],
    behaviors: ['collapse', 'creak', 'repair'], variations: ['stone', 'rope', 'wooden', 'drawbridge'],
    sound: 'bridge_creak', materials: { primary: 'stone', secondary: 'wood' } },

  torch: { tags: ['object', 'light', 'interactive'], sdfType: 'torch', defaultScale: [0.15, 0.8, 0.15],
    behaviors: ['burn', 'flicker', 'extinguish'],
    sound: 'fire_crackle', materials: { primary: 'wood', secondary: 'fire' } },

  fountain: { tags: ['structure', 'water', 'decorative'], sdfType: 'fountain', defaultScale: [1.5, 1.0, 1.5],
    behaviors: ['flow', 'bubble', 'freeze', 'heal'],
    sound: 'water_flow', materials: { primary: 'stone', secondary: 'water' } },

  barrel: { tags: ['object', 'container', 'destructible'], sdfType: 'barrel', defaultScale: [0.5, 0.7, 0.5],
    behaviors: ['roll', 'break', 'explode'], variations: ['wooden', 'iron', 'explosive'],
    sound: 'barrel_roll', materials: { primary: 'wood', secondary: 'metal' } },

  water: { tags: ['environment', 'liquid', 'terrain'], sdfType: 'water', defaultScale: [1.0, 0.1, 1.0],
    behaviors: ['flow', 'rise', 'freeze', 'splash'], variations: ['river', 'lake', 'ocean', 'puddle'],
    sound: 'water_splash', materials: { primary: 'liquid', secondary: 'foam' } },

  fire: { tags: ['environment', 'hazard', 'light'], sdfType: 'fire', defaultScale: [0.5, 0.8, 0.5],
    behaviors: ['burn', 'spread', 'flicker', 'smoke'], variations: ['campfire', 'bonfire', 'wildfire'],
    sound: 'fire_crackle', materials: { primary: 'fire', secondary: 'smoke' } },

  cloud: { tags: ['environment', 'sky', 'weather'], sdfType: 'cloud', defaultScale: [2.0, 0.5, 1.5],
    behaviors: ['drift', 'rain', 'dissipate', 'thunder'], variations: ['cumulus', 'stratus', 'nimbus', 'storm'],
    sound: 'wind', materials: { primary: 'vapor', secondary: 'water' } },

  mountain: { tags: ['environment', 'terrain', 'large'], sdfType: 'mountain', defaultScale: [4.0, 3.0, 4.0],
    behaviors: ['erupt', 'rumble'], variations: ['volcano', 'peak', 'snow_capped'],
    sound: 'rumble', materials: { primary: 'stone', secondary: 'snow' } },

  crystal: { tags: ['object', 'mineral', 'magical', 'collectible'], sdfType: 'crystal', defaultScale: [0.3, 0.6, 0.3],
    behaviors: ['glow', 'pulse', 'shatter', 'resonate'], variations: ['blue', 'red', 'green', 'purple'],
    sound: 'crystal_chime', materials: { primary: 'crystal', secondary: 'mineral' } },

  statue: { tags: ['structure', 'decorative', 'ancient'], sdfType: 'statue', defaultScale: [1.0, 2.0, 0.8],
    behaviors: ['crumbles', 'animates', 'weeps'], variations: ['knight', 'angel', 'beast', 'guardian'],
    sound: 'stone_scrape', materials: { primary: 'stone', secondary: 'marble' } },

  campfire: { tags: ['object', 'light', 'interactive'], sdfType: 'campfire', defaultScale: [0.6, 0.4, 0.6],
    behaviors: ['burn', 'cook', 'smoke', 'extinguish'],
    sound: 'fire_crackle', materials: { primary: 'wood', secondary: 'fire' } },

  ladder: { tags: ['object', 'structure', 'interactive'], sdfType: 'ladder', defaultScale: [0.3, 1.5, 0.1],
    behaviors: ['climb', 'break', 'extend'], variations: ['wooden', 'rope', 'metal'],
    sound: 'ladder_creak', materials: { primary: 'wood', secondary: 'rope' } },

  well: { tags: ['structure', 'water', 'container'], sdfType: 'well', defaultScale: [0.8, 1.2, 0.8],
    behaviors: ['draw_water', 'echo'],
    sound: 'water_splash', materials: { primary: 'stone', secondary: 'wood' } },

  anvil: { tags: ['object', 'tool', 'crafting'], sdfType: 'anvil', defaultScale: [0.5, 0.4, 0.5],
    behaviors: ['smelt', 'hammer', 'repair'],
    sound: 'anvil_ring', materials: { primary: 'metal', secondary: 'metal' } },

  throne: { tags: ['structure', 'furniture', 'seat'], sdfType: 'throne', defaultScale: [1.0, 1.3, 0.8],
    behaviors: ['sit', 'command'], variations: ['iron', 'golden', 'stone', 'bone'],
    sound: null, materials: { primary: 'metal', secondary: 'velvet' } },

  bookcase: { tags: ['object', 'furniture', 'container'], sdfType: 'bookcase', defaultScale: [1.0, 1.8, 0.4],
    behaviors: ['search', 'reveal_secret'],
    sound: 'page_turn', materials: { primary: 'wood', secondary: 'paper' } },

  cage: { tags: ['object', 'structure', 'container'], sdfType: 'cage', defaultScale: [1.2, 1.2, 1.2],
    behaviors: ['trap', 'hold', 'rust'], variations: ['iron', 'bone', 'magical'],
    sound: 'metal_rattle', materials: { primary: 'metal', secondary: 'metal' } }
}

const keys = Object.keys(ENTITY_DATABASE)

function levenshtein(a, b) {
  const m = a.length
  const n = b.length
  const d = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0))
  for (let i = 0; i <= m; i++) d[i][0] = i
  for (let j = 0; j <= n; j++) d[0][j] = j
  for (let j = 1; j <= n; j++)
    for (let i = 1; i <= m; i++)
      d[i][j] = a[i - 1] === b[j - 1] ? d[i - 1][j - 1] : Math.min(d[i - 1][j], d[i][j - 1], d[i - 1][j - 1]) + 1
  return d[m][n]
}

function wrap(k, type) {
  return { key: k, matchType: type || 'exact', ...ENTITY_DATABASE[k] }
}

export function findEntity(query) {
  if (!query || typeof query !== 'string') return null
  const q = query.toLowerCase().trim()
  if (ENTITY_DATABASE[q]) return wrap(q)
  const exact = keys.find(k => k.toLowerCase() === q)
  if (exact) return wrap(exact)
  const prefix = keys.filter(k => k.toLowerCase().startsWith(q))
  if (prefix.length === 1) return wrap(prefix[0], 'prefix')
  const sub = keys.filter(k => k.toLowerCase().includes(q))
  if (sub.length === 1) return wrap(sub[0], 'substring')
  const byTag = keys.filter(k => (ENTITY_DATABASE[k].tags || []).some(t => t.toLowerCase().includes(q)))
  if (byTag.length) return wrap(byTag[0], 'tag')
  const byBeh = keys.filter(k => (ENTITY_DATABASE[k].behaviors || []).some(b => b.toLowerCase().includes(q)))
  if (byBeh.length) return wrap(byBeh[0], 'behavior')
  let bestScore = Infinity
  let bestKey = null
  keys.forEach(k => {
    const d = levenshtein(q, k.toLowerCase())
    if (d < bestScore) { bestScore = d; bestKey = k }
  })
  if (bestKey && bestScore <= 3) return wrap(bestKey, 'fuzzy')
  return null
}

export function getEntityDefaults(name) {
  if (!name) return null
  const key = name.toLowerCase().trim()
  const match = ENTITY_DATABASE[key] || ENTITY_DATABASE[keys.find(k => k.toLowerCase() === key)]
  return match ? { key, ...match } : null
}

export function getEntitiesByTag(tag) {
  if (!tag) return []
  const q = tag.toLowerCase().trim()
  return keys
    .filter(k => (ENTITY_DATABASE[k].tags || []).some(t => t.toLowerCase() === q))
    .map(k => ({ key: k, ...ENTITY_DATABASE[k] }))
}

export function getAllTags() {
  const set = new Set()
  keys.forEach(k => (ENTITY_DATABASE[k].tags || []).forEach(t => set.add(t)))
  return [...set].sort()
}

export function getEntitiesByBehavior(behavior) {
  if (!behavior) return []
  const q = behavior.toLowerCase().trim()
  return keys
    .filter(k => (ENTITY_DATABASE[k].behaviors || []).some(b => b.toLowerCase() === q))
    .map(k => ({ key: k, ...ENTITY_DATABASE[k] }))
}

export function getEntitiesByMaterial(material) {
  if (!material) return []
  const q = material.toLowerCase().trim()
  return keys
    .filter(k => Object.values(ENTITY_DATABASE[k].materials || {}).some(v => v.toLowerCase() === q))
    .map(k => ({ key: k, ...ENTITY_DATABASE[k] }))
}

export function getEntitiesByVariation(variation) {
  if (!variation) return []
  const q = variation.toLowerCase().trim()
  return keys
    .filter(k => (ENTITY_DATABASE[k].variations || []).some(v => v.toLowerCase() === q))
    .map(k => ({ key: k, ...ENTITY_DATABASE[k] }))
}

export function getEntityNames() {
  return [...keys]
}

export function getEntityCount() {
  return keys.length
}

export function queryDatabase(filters = {}) {
  let results = keys.map(k => ({ key: k, ...ENTITY_DATABASE[k] }))
  if (filters.tags) {
    const ft = filters.tags.map(t => t.toLowerCase())
    results = results.filter(e => ft.some(f => (e.tags || []).some(t => t.toLowerCase() === f)))
  }
  if (filters.behaviors) {
    const fb = filters.behaviors.map(b => b.toLowerCase())
    results = results.filter(e => fb.some(f => (e.behaviors || []).some(b => b.toLowerCase() === f)))
  }
  if (filters.diet) {
    results = results.filter(e => (e.diet || '').toLowerCase() === filters.diet.toLowerCase())
  }
  if (filters.hasSound !== undefined) {
    results = results.filter(e => filters.hasSound ? !!e.sound : !e.sound)
  }
  if (filters.lifespanMin !== undefined) {
    results = results.filter(e => e.lifespan >= filters.lifespanMin)
  }
  if (filters.lifespanMax !== undefined) {
    results = results.filter(e => e.lifespan <= filters.lifespanMax)
  }
  return results
}

export { ENTITY_DATABASE }
