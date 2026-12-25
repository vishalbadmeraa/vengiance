export function generateDungeon(options = {}) {
  const { width = 20, height = 20, rooms = 8, seed = 42, minRoomSize = 3, maxRoomSize = 6 } = options
  const rng = mulberry32(seed)
  const grid = Array.from({ length: height }, () => Array(width).fill(1))
  const roomList = []
  for (let i = 0; i < rooms; i++) {
    for (let attempt = 0; attempt < 20; attempt++) {
      const rw = minRoomSize + Math.floor(rng() * (maxRoomSize - minRoomSize + 1))
      const rh = minRoomSize + Math.floor(rng() * (maxRoomSize - minRoomSize + 1))
      const rx = 1 + Math.floor(rng() * (width - rw - 1))
      const ry = 1 + Math.floor(rng() * (height - rh - 1))
      let overlap = false
      for (const r of roomList) if (!(rx + rw < r.x || rx > r.x + r.w || ry + rh < r.y || ry > r.y + r.h)) { overlap = true; break }
      if (!overlap) {
        roomList.push({ x: rx, y: ry, w: rw, h: rh, cx: Math.floor(rx + rw / 2), cy: Math.floor(ry + rh / 2) })
        for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) grid[y][x] = 0
        break
      }
    }
  }
  const corridors = []
  for (let i = 1; i < roomList.length; i++) {
    const a = roomList[i - 1], b = roomList[i]
    const path = []
    let x = a.cx, y = a.cy
    while (x !== b.cx) { x += x < b.cx ? 1 : -1; grid[y][x] = 0; path.push([x, y]) }
    while (y !== b.cy) { y += y < b.cy ? 1 : -1; grid[y][x] = 0; path.push([x, y]) }
    corridors.push(path)
  }
  const doors = []
  for (let i = 1; i < roomList.length; i++) {
    const a = roomList[i - 1], b = roomList[i]
    doors.push({ x: b.cx, y: b.cy, from: i - 1, to: i })
  }
  const positions = [], indices = []
  let vertIdx = 0
  const addFloor = (x, y) => { const base = vertIdx; positions.push(x, 0, y, x + 1, 0, y, x + 1, 0, y + 1, x, 0, y + 1); indices.push(base, base + 1, base + 2, base, base + 2, base + 3); vertIdx += 4 }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (grid[y][x] === 0) addFloor(x, y)
  return { grid, rooms: roomList, corridors, doors, positions: new Float32Array(positions), indices: new Uint32Array(indices), width, height }
}

function mulberry32(seed) { let t = seed >>> 0; return function () { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), t | 1); r ^= r + Math.imul(r ^ (r >>> 7), r | 61); return ((r ^ (r >>> 14)) >>> 0) / 4294967296 } }

export default generateDungeon
