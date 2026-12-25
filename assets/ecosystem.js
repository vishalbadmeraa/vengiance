export function simulateEcosystem(species, dt = 0.016) {
  for (const s of species) {
    if (s.type === 'prey') {
      const growth = s.rate * s.population * (1 - s.population / (s.carrying ?? 1000))
      const predation = species.filter((p) => p.type === 'predator').reduce((sum, p) => sum + (p.efficiency ?? 0.01) * p.population * s.population, 0)
      s.population = Math.max(0, s.population + (growth - predation) * dt)
    } else if (s.type === 'predator') {
      const preyTotal = species.filter((p) => p.type === 'prey').reduce((sum, p) => sum + p.population, 0)
      const growth = (s.efficiency ?? 0.01) * preyTotal * s.population * 0.1
      const death = (s.mortality ?? 0.1) * s.population
      s.population = Math.max(0, s.population + (growth - death) * dt)
    }
  }
  return species
}

export function successionStep(cells, dt) {
  const stages = ['bare', 'pioneer', 'grass', 'shrub', 'forest', 'climax']
  for (const cell of cells) {
    if (cell.stage === undefined) cell.stage = 0
    cell.successionTime = (cell.successionTime ?? 0) + dt
    const threshold = [5, 15, 30, 60, 120][cell.stage] ?? Infinity
    if (cell.successionTime > threshold && cell.stage < stages.length - 1) {
      cell.stage++
      cell.successionTime = 0
      cell.biome = stages[cell.stage]
    }
  }
  return cells
}

export class Ecosystem {
  constructor(species) { this.species = species.map((s) => ({ ...s })); this.time = 0 }
  step(dt) { this.time += dt; return simulateEcosystem(this.species, dt) }
  addSpecies(s) { this.species.push({ ...s }) }
  removeSpecies(name) { this.species = this.species.filter((s) => s.name !== name) }
  getPopulations() { return this.species.map((s) => ({ name: s.name, population: Math.round(s.population) })) }
}

export default Ecosystem
