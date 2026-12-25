export function generateCave(options = {}) {
  const { width = 20, height = 8, depth = 20, seed = 1337, density = 0.45, iterations = 4 } = options
  const rng = mulberry32(seed)
  const grid = []
  for (let y = 0; y < height; y++) {
    grid[y] = []
    for (let z = 0; z < depth; z++) {
      grid[y][z] = []
      for (let x = 0; x < width; x++) {
        if (x === 0 || x === width - 1 || y === 0 || y === height - 1 || z === 0 || z === depth - 1) grid[y][z][x] = 1
        else grid[y][z][x] = rng() < density ? 1 : 0
      }
    }
  }
  for (let iter = 0; iter < iterations; iter++) {
    const next = JSON.parse(JSON.stringify(grid))
    for (let y = 1; y < height - 1; y++) for (let z = 1; z < depth - 1; z++) for (let x = 1; x < width - 1; x++) {
      let walls = 0
      for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) if (grid[y + dy][z + dz][x + dx] === 1) walls++
      next[y][z][x] = walls >= 5 ? 1 : 0
    }
    for (let y = 0; y < height; y++) for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) grid[y][z][x] = next[y][z][x]
  }
  const positions = [], indices = []
  let vertIdx = 0
  const addFace = (verts) => {
    const base = vertIdx
    for (const v of verts) positions.push(v[0], v[1], v[2])
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
    vertIdx += 4
  }
  for (let y = 0; y < height; y++) for (let z = 0; z < depth; z++) for (let x = 0; x < width; x++) if (grid[y][z][x] === 0) {
    if (grid[y][z][x + 1] === 1) addFace([[x + 1, y, z], [x + 1, y + 1, z], [x + 1, y + 1, z + 1], [x + 1, y, z + 1]])
    if (x > 0 && grid[y][z][x - 1] === 1) addFace([[x, y, z + 1], [x, y + 1, z + 1], [x, y + 1, z], [x, y, z]])
    if (grid[y][z + 1]?.[x] === 1) addFace([[x, y, z + 1], [x + 1, y, z + 1], [x + 1, y + 1, z + 1], [x, y + 1, z + 1]])
    if (z > 0 && grid[y][z - 1]?.[x] === 1) addFace([[x, y, z], [x + 1, y, z], [x + 1, y + 1, z], [x, y + 1, z]])
    if (grid[y + 1]?.[z][x] === 1) addFace([[x, y + 1, z], [x, y + 1, z + 1], [x + 1, y + 1, z + 1], [x + 1, y + 1, z]])
    if (y > 0 && grid[y - 1][z][x] === 1) addFace([[x, y, z], [x, y, z + 1], [x + 1, y, z + 1], [x + 1, y, z]])
  }
  const stalactites = []
  for (let i = 0; i < Math.floor(width * depth * 0.02); i++) {
    const x = Math.floor(rng() * width), z = Math.floor(rng() * depth)
    for (let y = height - 1; y >= 0; y--) if (grid[y][z][x] === 0 && y + 1 < height && grid[y + 1][z][x] === 1) { stalactites.push({ pos: [x + 0.5, y + 1, z + 0.5], length: 0.5 + rng() * 2 }); break }
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices), stalactites, grid }
}

function mulberry32(seed) { let t = seed >>> 0; return function () { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296 } }

export default generateCave
