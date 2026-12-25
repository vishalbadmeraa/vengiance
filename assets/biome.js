const BIOMES = [
  { name: 'desert', temp: [0.7, 1], precip: [0, 0.3], species: ['cactus', 'palm'], colors: ['#D2B48C', '#C19A6B'], grassDensity: 0.1 },
  { name: 'savanna', temp: [0.6, 1], precip: [0.2, 0.5], species: ['acacia', 'baobab'], colors: ['#9ACD32', '#DAA520'], grassDensity: 0.4 },
  { name: 'grassland', temp: [0.3, 0.7], precip: [0.3, 0.6], species: ['oak', 'birch'], colors: ['#7CFC00', '#228B22'], grassDensity: 0.7 },
  { name: 'forest', temp: [0.3, 0.6], precip: [0.5, 0.8], species: ['oak', 'maple', 'pine'], colors: ['#228B22', '#006400'], grassDensity: 0.5 },
  { name: 'rainforest', temp: [0.6, 1], precip: [0.7, 1], species: ['mahogany', 'palm', 'fern'], colors: ['#004000', '#2E8B57'], grassDensity: 0.6 },
  { name: 'tundra', temp: [0, 0.3], precip: [0, 0.5], species: ['spruce', 'pine'], colors: ['#B0C4DE', '#778899'], grassDensity: 0.15 },
  { name: 'taiga', temp: [0.1, 0.4], precip: [0.3, 0.7], species: ['spruce', 'fir', 'pine'], colors: ['#2F4F4F', '#556B2F'], grassDensity: 0.3 },
  { name: 'alpine', temp: [0, 0.2], precip: [0.4, 0.8], species: ['pine', 'juniper'], colors: ['#708090', '#A9A9A9'], grassDensity: 0.1 },
]

export function getBiome(temp, precip) {
  for (const b of BIOMES) if (temp >= b.temp[0] && temp <= b.temp[1] && precip >= b.precip[0] && precip <= b.precip[1]) return b
  return BIOMES[2]
}

export function generateBiomeMap(width, height, tempNoise, precipNoise) {
  const map = []
  for (let y = 0; y < height; y++) {
    map[y] = []
    for (let x = 0; x < width; x++) {
      const t = tempNoise ? (tempNoise(x * 0.01, y * 0.01) + 1) * 0.5 : Math.random()
      const p = precipNoise ? (precipNoise(x * 0.01, y * 0.01) + 1) * 0.5 : Math.random()
      map[y][x] = getBiome(t, p)
    }
  }
  return map
}

export function biomeToSpecies(biome) { return biome.species }
export function biomeToPalette(biome) { return biome.colors }
export function biomeToGrassDensity(biome) { return biome.grassDensity }

export function applyBiomeToScene(scene, biomeMap) {
  const speciesFilter = (species) => biomeMap.flat().some((b) => b.species.includes(species))
  return { speciesFilter, biomeMap }
}

export { BIOMES }
export default getBiome
