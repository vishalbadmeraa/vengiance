export function buildHeightField(perlin, cfg) {
  const width = Math.max(1, cfg.width || 100);
  const depth = Math.max(1, cfg.depth || 100);
  const heightScale = cfg.heightScale != null ? cfg.heightScale : 8;
  const res = Math.max(128, (Number.isInteger(cfg.gridResolution) && cfg.gridResolution >= 2) ? cfg.gridResolution : 256);
  const margin = cfg.gridMargin != null && cfg.gridMargin >= 0 ? cfg.gridMargin : Math.max(10, Math.max(width, depth) * 0.15);
  const smooth = cfg.gridSmooth !== false;
  const xMin = -width / 2 - margin;
  const xMax = width / 2 + margin;
  const zMin = -depth / 2 - margin;
  const zMax = depth / 2 + margin;
  const kx = 2 / width;
  const kz = 2 / depth;
  const nx = res + 1;
  const nz = res + 1;
  const data = new Float64Array(nx * nz);
  const cellX = (xMax - xMin) / res;
  const cellZ = (zMax - zMin) / res;
  const invCellX = 1 / cellX;
  const invCellZ = 1 / cellZ;
  let idx = 0;
  for (let j = 0; j < nz; j++) {
    const wz = zMin + j * cellZ;
    for (let i = 0; i < nx; i++) {
      const wx = xMin + i * cellX;
      data[idx++] = perlin.fbm(wx * kx, wz * kz, 0, 4) * heightScale;
    }
  }
  const smoothstep = (t) => t * t * (3 - 2 * t);
  const sample = (x, z) => {
    let gx = (x - xMin) * invCellX;
    let gz = (z - zMin) * invCellZ;
    if (gx < 0) gx = 0; else if (gx > res) gx = res;
    if (gz < 0) gz = 0; else if (gz > res) gz = res;
    const i = gx | 0;
    const j = gz | 0;
    let tx = gx - i;
    let tz = gz - j;
    if (smooth) {
      tx = smoothstep(tx);
      tz = smoothstep(tz);
    }
    const i1 = i + 1 < nx ? i + 1 : i;
    const j1 = j + 1 < nz ? j + 1 : j;
    const a = data[j * nx + i];
    const b = data[j * nx + i1];
    const c = data[j1 * nx + i];
    const d = data[j1 * nx + i1];
    const ab = a + tx * (b - a);
    const cd = c + tx * (d - c);
    return ab + tz * (cd - ab);
  };
  return { sample, width, depth, heightScale, res, xMin, xMax, zMin, zMax };
}