export function computeFlowAccumulation(heightfield) {
  const h = heightfield.length, w = heightfield[0]?.length ?? 0
  const flow = Array.from({ length: h }, () => Array(w).fill(1))
  const order = []
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) order.push([x, y, heightfield[y][x]])
  order.sort((a, b) => b[2] - a[2])
  for (const [x, y] of order) {
    let lowest = heightfield[y][x], lx = -1, ly = -1
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      const nx = x + dx, ny = y + dy
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
      if (heightfield[ny][nx] < lowest) { lowest = heightfield[ny][nx]; lx = nx; ly = ny }
    }
    if (lx !== -1) flow[ly][lx] += flow[y][x]
  }
  return flow
}

export function carveRiver(heightfield, source, mouth, options = {}) {
  const { depth = 2, width = 1, smooth = 2 } = options
  const h = heightfield.length, w = heightfield[0]?.length ?? 0
  const result = heightfield.map((row) => [...row])
  const path = traceFlowPath(heightfield, source, mouth)
  for (let s = 0; s < smooth + 1; s++) {
    for (const [x, y] of path) {
      for (let dy = -width; dy <= width; dy++) for (let dx = -width; dx <= width; dx++) {
        const nx = x + dx, ny = y + dy
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
        const dist = Math.hypot(dx, dy)
        const factor = Math.max(0, 1 - dist / (width + 1))
        result[ny][nx] -= depth * factor / (s + 1)
      }
    }
  }
  return { heightfield: result, path }
}

function traceFlowPath(heightfield, source, mouth) {
  const h = heightfield.length, w = heightfield[0]?.length ?? 0
  const path = []
  let [x, y] = source
  const visited = new Set()
  for (let steps = 0; steps < w * h; steps++) {
    const key = `${x},${y}`
    if (visited.has(key)) break
    visited.add(key)
    path.push([x, y])
    if (x === mouth[0] && y === mouth[1]) break
    let lowest = heightfield[y][x], lx = -1, ly = -1
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      if (dx === 0 && dy === 0) continue
      const nx = x + dx, ny = y + dy
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue
      if (visited.has(`${nx},${ny}`)) continue
      if (heightfield[ny][nx] < lowest) { lowest = heightfield[ny][nx]; lx = nx; ly = ny }
    }
    if (lx === -1) break
    x = lx; y = ly
  }
  return path
}

export function carveRoadNetwork(heightfield, waypoints, options = {}) {
  const { roadWidth = 1, flatten = 0.5 } = options
  let result = heightfield.map((row) => [...row])
  for (let i = 1; i < waypoints.length; i++) {
    const r = carveRiver(result, waypoints[i - 1], waypoints[i], { depth: flatten, width: roadWidth, smooth: 1 })
    result = r.heightfield
  }
  return result
}
