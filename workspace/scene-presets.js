// vengiance/workspace/scene-presets.js
// Scene Preset Library — 20 deterministic environment presets for composeScene()

function generateScenePresetsJS() {
  return `
(function() {
var SCENE_PRESETS = [
  {
    name: 'jungle',
    description: 'Dense tropical jungle with exotic birds, monkeys, and a river',
    config: {
      seed: 42, terrain: { type: 'hills', width: 120, depth: 120, heightScale: 6 },
      sky: { preset: 'humid_day', timeOfDay: 13 },
      trees: [{ species: 'tropical', count: 80, minSpacing: 2, area: { x: [-28, 28], z: [-28, 28] }, params: { trunkHeight: 4.5, canopyRadius: 1.8, leafColor: '#1a8822' } }],
      grass: { species: 'tropical', count: 6000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite'], count: 15, area: { x: [-28, 28], z: [-28, 28] } },
      water: { type: 'river', position: [-8, 0, 0], width: 5, depth: 2 },
      animals: [{ type: 'bird', count: 15, area: { x: [-25, 25], z: [-25, 25] } }, { type: 'monkey', count: 6, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'fireflies', count: 60 },
      lighting: { sunElevation: 65, sunIntensity: 1.3, ambientIntensity: 0.4 },
      wind: { strength: 0.6, direction: 30 }
    }
  },
  {
    name: 'desert',
    description: 'Hot sandy desert with cacti, dunes, and intense sun',
    config: {
      seed: 13, terrain: { type: 'desert', width: 140, depth: 140, heightScale: 4 },
      sky: { preset: 'clear_day', timeOfDay: 14 },
      trees: [{ species: 'dead', count: 5, minSpacing: 10, area: { x: [-30, 30], z: [-30, 30] }, params: { trunkHeight: 2, canopyRadius: 0 } }],
      grass: { species: 'dry', count: 500, area: { x: [-35, 35], z: [-35, 35] } },
      rocks: { types: ['sandstone', 'granite'], count: 40, area: { x: [-35, 35], z: [-35, 35] } },
      water: null,
      animals: [{ type: 'lizard', count: 4, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'dust', count: 30 },
      lighting: { sunElevation: 75, sunIntensity: 2.5, ambientIntensity: 0.5 },
      wind: { strength: 0.4, direction: 180 }
    }
  },
  {
    name: 'arctic',
    description: 'Frozen tundra with snow, sparse pines, and aurora borealis',
    config: {
      seed: 77, terrain: { type: 'flat', width: 120, depth: 120, heightScale: 2 },
      sky: { preset: 'aurora', timeOfDay: 22 },
      trees: [{ species: 'pine', count: 12, minSpacing: 8, area: { x: [-25, 25], z: [-25, 25] }, params: { trunkHeight: 3, canopyRadius: 0.8, leafColor: '#2a5a2a' } }],
      grass: { species: 'lichen', count: 1000, area: { x: [-35, 35], z: [-35, 35] } },
      rocks: { types: ['granite'], count: 30, area: { x: [-35, 35], z: [-35, 35] } },
      water: { type: 'ice', position: [-5, 0, -8], width: 12, depth: 0.5 },
      animals: [{ type: 'fox', count: 3, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'snow', count: 120 },
      lighting: { sunElevation: 10, sunIntensity: 0.5, ambientIntensity: 0.2 },
      wind: { strength: 0.8, direction: 270 }
    }
  },
  {
    name: 'forest',
    description: 'Temperate forest with oak and birch trees, a stream, deer, and fireflies',
    config: {
      seed: 42, terrain: { type: 'hills', width: 120, depth: 120, heightScale: 7 },
      sky: { preset: 'clear_day', timeOfDay: 15 },
      trees: [{ species: 'oak', count: 40, minSpacing: 3, area: { x: [-25, 25], z: [-25, 25] }, params: { trunkHeight: 3.5, canopyRadius: 1.5 } }],
      grass: { species: 'fescue', count: 5000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite', 'basalt'], count: 30, area: { x: [-30, 30], z: [-30, 30] } },
      water: { type: 'stream', position: [3, 0, 0], width: 3, depth: 1 },
      animals: [{ type: 'deer', count: 5, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'fireflies', count: 40 },
      lighting: { sunElevation: 45, sunIntensity: 1.2, ambientIntensity: 0.3 },
      wind: { strength: 0.5, direction: 45 }
    }
  },
  {
    name: 'mountains',
    description: 'High rocky mountains with pine trees, mist, and an eagle',
    config: {
      seed: 99, terrain: { type: 'mountains', width: 140, depth: 140, heightScale: 18 },
      sky: { preset: 'clear_day', timeOfDay: 10 },
      trees: [{ species: 'pine', count: 25, minSpacing: 5, area: { x: [-30, 30], z: [-30, 30] }, params: { trunkHeight: 4, canopyRadius: 1.0, leafColor: '#1a5a20' } }],
      grass: { species: 'alpine', count: 3000, area: { x: [-35, 35], z: [-35, 35] } },
      rocks: { types: ['granite', 'basalt'], count: 60, area: { x: [-35, 35], z: [-35, 35] } },
      water: { type: 'lake', position: [-10, 0, 5], width: 8, depth: 3 },
      animals: [{ type: 'bird', count: 3, area: { x: [-25, 25], z: [-25, 25] } }],
      particles: { type: 'mist', count: 40 },
      lighting: { sunElevation: 35, sunIntensity: 1.0, ambientIntensity: 0.25 },
      wind: { strength: 0.7, direction: 90 }
    }
  },
  {
    name: 'ocean',
    description: 'Open ocean with islands, palm trees, and seabirds',
    config: {
      seed: 21, terrain: { type: 'flat', width: 160, depth: 160, heightScale: 1 },
      sky: { preset: 'clear_day', timeOfDay: 12 },
      trees: [{ species: 'palm', count: 8, minSpacing: 10, area: { x: [-15, 15], z: [-15, 15] }, params: { trunkHeight: 5, canopyRadius: 2.5 } }],
      grass: { species: 'beach', count: 500, area: { x: [-20, 20], z: [-20, 20] } },
      rocks: { types: ['granite'], count: 10, area: { x: [-25, 25], z: [-25, 25] } },
      water: { type: 'ocean', position: [0, -1.5, 0], width: 80, depth: 10 },
      animals: [{ type: 'bird', count: 8, area: { x: [-30, 30], z: [-30, 30] } }],
      particles: { type: 'spray', count: 20 },
      lighting: { sunElevation: 60, sunIntensity: 2.0, ambientIntensity: 0.4 },
      wind: { strength: 0.5, direction: 0 }
    }
  },
  {
    name: 'savanna',
    description: 'Flat savanna with acacia trees, tall grass, lions, and giraffes',
    config: {
      seed: 55, terrain: { type: 'flat', width: 140, depth: 140, heightScale: 3 },
      sky: { preset: 'clear_day', timeOfDay: 16 },
      trees: [{ species: 'acacia', count: 20, minSpacing: 6, area: { x: [-30, 30], z: [-30, 30] }, params: { trunkHeight: 4, canopyRadius: 2.2, leafColor: '#3a7a30' } }],
      grass: { species: 'savanna', count: 7000, area: { x: [-35, 35], z: [-35, 35] } },
      rocks: { types: ['granite'], count: 10, area: { x: [-35, 35], z: [-35, 35] } },
      water: { type: 'waterhole', position: [5, 0, -3], width: 8, depth: 2 },
      animals: [{ type: 'deer', count: 8, area: { x: [-25, 25], z: [-25, 25] } }, { type: 'bird', count: 5, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'dust', count: 20 },
      lighting: { sunElevation: 55, sunIntensity: 2.0, ambientIntensity: 0.35 },
      wind: { strength: 0.6, direction: 135 }
    }
  },
  {
    name: 'swamp',
    description: 'Wet, foggy swamp with dead trees, frogs, and murky water',
    config: {
      seed: 88, terrain: { type: 'flat', width: 100, depth: 100, heightScale: 2 },
      sky: { preset: 'overcast', timeOfDay: 11 },
      trees: [{ species: 'dead', count: 30, minSpacing: 3, area: { x: [-25, 25], z: [-25, 25] }, params: { trunkHeight: 3, canopyRadius: 0 } }],
      grass: { species: 'marsh', count: 3000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite'], count: 5, area: { x: [-25, 25], z: [-25, 25] } },
      water: { type: 'swamp', position: [0, 0, 0], width: 20, depth: 1 },
      animals: [{ type: 'lizard', count: 8, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'fog', count: 60 },
      lighting: { sunElevation: 25, sunIntensity: 0.6, ambientIntensity: 0.25 },
      wind: { strength: 0.2, direction: 0 }
    }
  },
  {
    name: 'city',
    description: 'Urban cityscape with buildings and street lights, no animals',
    config: {
      seed: 33, terrain: { type: 'flat', width: 120, depth: 120, heightScale: 0.5 },
      sky: { preset: 'clear_day', timeOfDay: 20 },
      trees: [{ species: 'oak', count: 10, minSpacing: 8, area: { x: [-20, 20], z: [-20, 20] }, params: { trunkHeight: 2.5, canopyRadius: 1.2 } }],
      grass: { species: 'fescue', count: 2000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: [], count: 0, area: { x: [0, 0], z: [0, 0] } },
      water: null,
      animals: [],
      particles: { type: 'smoke', count: 15 },
      lighting: { sunElevation: 5, sunIntensity: 0.3, ambientIntensity: 0.15 },
      wind: { strength: 0.3, direction: 0 }
    }
  },
  {
    name: 'moon',
    description: 'Lunar surface with craters, no atmosphere, no vegetation',
    config: {
      seed: 66, terrain: { type: 'craters', width: 140, depth: 140, heightScale: 8 },
      sky: { preset: 'space', timeOfDay: 0 },
      trees: [],
      grass: { species: 'none', count: 0, area: { x: [0, 0], z: [0, 0] } },
      rocks: { types: ['basalt'], count: 60, area: { x: [-35, 35], z: [-35, 35] } },
      water: null,
      animals: [],
      particles: { type: 'dust', count: 5 },
      lighting: { sunElevation: 30, sunIntensity: 1.0, ambientIntensity: 0.1 },
      wind: { strength: 0, direction: 0 }
    }
  },
  {
    name: 'volcano',
    description: 'Volcanic terrain with lava glow and ash particles',
    config: {
      seed: 44, terrain: { type: 'volcanic', width: 120, depth: 120, heightScale: 14 },
      sky: { preset: 'ash', timeOfDay: 14 },
      trees: [{ species: 'dead', count: 5, minSpacing: 8, area: { x: [-20, 20], z: [-20, 20] }, params: { trunkHeight: 1.5, canopyRadius: 0 } }],
      grass: { species: 'none', count: 0, area: { x: [0, 0], z: [0, 0] } },
      rocks: { types: ['basalt', 'granite'], count: 50, area: { x: [-35, 35], z: [-35, 35] } },
      water: null,
      animals: [],
      particles: { type: 'ash', count: 80 },
      lighting: { sunElevation: 40, sunIntensity: 0.8, ambientIntensity: 0.2 },
      wind: { strength: 0.5, direction: 90 }
    }
  },
  {
    name: 'meadow',
    description: 'Gentle rolling hills with wildflowers and butterflies',
    config: {
      seed: 17, terrain: { type: 'gentle', width: 100, depth: 100, heightScale: 4 },
      sky: { preset: 'clear_day', timeOfDay: 14 },
      trees: [{ species: 'birch', count: 12, minSpacing: 6, area: { x: [-20, 20], z: [-20, 20] }, params: { trunkHeight: 3.5, canopyRadius: 1.2, leafColor: '#4aaa40' } }],
      grass: { species: 'flower', count: 6000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite'], count: 10, area: { x: [-25, 25], z: [-25, 25] } },
      water: { type: 'pond', position: [5, 0, -5], width: 6, depth: 1.5 },
      animals: [{ type: 'bird', count: 8, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'fireflies', count: 30 },
      lighting: { sunElevation: 50, sunIntensity: 1.4, ambientIntensity: 0.35 },
      wind: { strength: 0.4, direction: 45 }
    }
  },
  {
    name: 'cave',
    description: 'Underground cave with rock walls, crystals, and bats',
    config: {
      seed: 31, terrain: { type: 'cave', width: 80, depth: 80, heightScale: 5 },
      sky: { preset: 'dark', timeOfDay: 0 },
      trees: [],
      grass: { species: 'none', count: 0, area: { x: [0, 0], z: [0, 0] } },
      rocks: { types: ['granite', 'basalt'], count: 80, area: { x: [-25, 25], z: [-25, 25] } },
      water: { type: 'underground', position: [-3, -1, 0], width: 4, depth: 1 },
      animals: [{ type: 'bird', count: 10, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'dust', count: 30 },
      lighting: { sunElevation: 0, sunIntensity: 0.1, ambientIntensity: 0.05 },
      wind: { strength: 0.1, direction: 0 }
    }
  },
  {
    name: 'underwater',
    description: 'Underwater world with coral reefs and colorful fish',
    config: {
      seed: 53, terrain: { type: 'flat', width: 120, depth: 120, heightScale: 3 },
      sky: { preset: 'underwater', timeOfDay: 12 },
      trees: [],
      grass: { species: 'kelp', count: 2000, area: { x: [-25, 25], z: [-25, 25] } },
      rocks: { types: ['granite'], count: 40, area: { x: [-30, 30], z: [-30, 30] } },
      water: { type: 'ocean', position: [0, 2, 0], width: 60, depth: 15 },
      animals: [{ type: 'fish', count: 25, area: { x: [-25, 25], z: [-25, 25] } }],
      particles: { type: 'bubble', count: 40 },
      lighting: { sunElevation: 60, sunIntensity: 0.6, ambientIntensity: 0.15 },
      wind: { strength: 0, direction: 0 }
    }
  },
  {
    name: 'autumn',
    description: 'Forest with orange and red foliage, mist, and fallen leaves',
    config: {
      seed: 47, terrain: { type: 'hills', width: 110, depth: 110, heightScale: 6 },
      sky: { preset: 'autumn', timeOfDay: 16 },
      trees: [{ species: 'autumn', count: 40, minSpacing: 3, area: { x: [-25, 25], z: [-25, 25] }, params: { trunkHeight: 3.5, canopyRadius: 1.6, leafColor: '#cc6622' } }],
      grass: { species: 'dry', count: 4000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite'], count: 20, area: { x: [-30, 30], z: [-30, 30] } },
      water: { type: 'stream', position: [-4, 0, 2], width: 2.5, depth: 0.8 },
      animals: [{ type: 'deer', count: 3, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'mist', count: 30 },
      lighting: { sunElevation: 30, sunIntensity: 0.9, ambientIntensity: 0.3 },
      wind: { strength: 0.5, direction: 60 }
    }
  },
  {
    name: 'tundra',
    description: 'Flat frozen tundra with lichen and arctic fox',
    config: {
      seed: 82, terrain: { type: 'flat', width: 130, depth: 130, heightScale: 2 },
      sky: { preset: 'overcast', timeOfDay: 14 },
      trees: [{ species: 'pine', count: 6, minSpacing: 12, area: { x: [-20, 20], z: [-20, 20] }, params: { trunkHeight: 2.5, canopyRadius: 0.6, leafColor: '#2a5a20' } }],
      grass: { species: 'lichen', count: 1500, area: { x: [-35, 35], z: [-35, 35] } },
      rocks: { types: ['granite'], count: 25, area: { x: [-35, 35], z: [-35, 35] } },
      water: null,
      animals: [{ type: 'fox', count: 2, area: { x: [-15, 15], z: [-15, 15] } }],
      particles: { type: 'snow', count: 60 },
      lighting: { sunElevation: 15, sunIntensity: 0.6, ambientIntensity: 0.2 },
      wind: { strength: 0.7, direction: 180 }
    }
  },
  {
    name: 'rainforest',
    description: 'Very dense tropical rainforest with constant rain and tall trees',
    config: {
      seed: 58, terrain: { type: 'hills', width: 120, depth: 120, heightScale: 8 },
      sky: { preset: 'rainy', timeOfDay: 13 },
      trees: [{ species: 'tropical', count: 120, minSpacing: 1.5, area: { x: [-28, 28], z: [-28, 28] }, params: { trunkHeight: 6, canopyRadius: 2.0, leafColor: '#0a6620' } }],
      grass: { species: 'tropical', count: 8000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite'], count: 10, area: { x: [-25, 25], z: [-25, 25] } },
      water: { type: 'river', position: [0, 0, -6], width: 6, depth: 2.5 },
      animals: [{ type: 'monkey', count: 10, area: { x: [-22, 22], z: [-22, 22] } }, { type: 'bird', count: 20, area: { x: [-25, 25], z: [-25, 25] } }],
      particles: { type: 'rain', count: 200 },
      lighting: { sunElevation: 50, sunIntensity: 0.8, ambientIntensity: 0.35 },
      wind: { strength: 0.5, direction: 45 }
    }
  },
  {
    name: 'canyon',
    description: 'Deep red rock canyon with sparse vegetation',
    config: {
      seed: 72, terrain: { type: 'canyon', width: 140, depth: 140, heightScale: 16 },
      sky: { preset: 'clear_day', timeOfDay: 15 },
      trees: [{ species: 'pine', count: 8, minSpacing: 8, area: { x: [-20, 20], z: [-20, 20] }, params: { trunkHeight: 2, canopyRadius: 0.8, leafColor: '#3a6a30' } }],
      grass: { species: 'dry', count: 2000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['sandstone', 'granite'], count: 50, area: { x: [-35, 35], z: [-35, 35] } },
      water: { type: 'river', position: [-8, -2, 0], width: 3, depth: 2 },
      animals: [{ type: 'bird', count: 4, area: { x: [-25, 25], z: [-25, 25] } }],
      particles: { type: 'dust', count: 15 },
      lighting: { sunElevation: 55, sunIntensity: 1.8, ambientIntensity: 0.3 },
      wind: { strength: 0.6, direction: 90 }
    }
  },
  {
    name: 'beach',
    description: 'Sandy beach with palm trees, seashells, and ocean waves',
    config: {
      seed: 25, terrain: { type: 'beach', width: 120, depth: 120, heightScale: 2 },
      sky: { preset: 'clear_day', timeOfDay: 14 },
      trees: [{ species: 'palm', count: 10, minSpacing: 7, area: { x: [-15, 15], z: [-10, 10] }, params: { trunkHeight: 4.5, canopyRadius: 2.2 } }],
      grass: { species: 'beach', count: 1500, area: { x: [-25, 25], z: [-25, 25] } },
      rocks: { types: ['granite'], count: 8, area: { x: [-20, 20], z: [-20, 20] } },
      water: { type: 'ocean', position: [0, -0.5, 3], width: 40, depth: 6 },
      animals: [{ type: 'bird', count: 6, area: { x: [-25, 25], z: [-25, 25] } }],
      particles: { type: 'spray', count: 15 },
      lighting: { sunElevation: 60, sunIntensity: 2.0, ambientIntensity: 0.4 },
      wind: { strength: 0.5, direction: 0 }
    }
  },
  {
    name: 'enchanted',
    description: 'Magical forest with glowing trees, purple and gold color scheme, and magic particles',
    config: {
      seed: 7, terrain: { type: 'hills', width: 100, depth: 100, heightScale: 5 },
      sky: { preset: 'twilight', timeOfDay: 20 },
      trees: [{ species: 'enchanted', count: 30, minSpacing: 3, area: { x: [-25, 25], z: [-25, 25] }, params: { trunkHeight: 4, canopyRadius: 1.5, leafColor: '#aa44ff' } }],
      grass: { species: 'enchanted', count: 4000, area: { x: [-30, 30], z: [-30, 30] } },
      rocks: { types: ['granite'], count: 15, area: { x: [-25, 25], z: [-25, 25] } },
      water: { type: 'lake', position: [2, 0, -3], width: 10, depth: 2.5 },
      animals: [{ type: 'bird', count: 8, area: { x: [-20, 20], z: [-20, 20] } }],
      particles: { type: 'magic', count: 60 },
      lighting: { sunElevation: 10, sunIntensity: 0.4, ambientIntensity: 0.2 },
      wind: { strength: 0.3, direction: 0 }
    }
  }
];

window.VENGIANCE_SCENE_PRESETS = SCENE_PRESETS;
window.VENGIANCE_SCENE_PRESETS_BY_NAME = {};
for (var i = 0; i < SCENE_PRESETS.length; i++) {
  window.VENGIANCE_SCENE_PRESETS_BY_NAME[SCENE_PRESETS[i].name] = SCENE_PRESETS[i];
}
})();
  `;
}

export function generateJS() { return generateScenePresetsJS(); }
export { generateScenePresetsJS };
