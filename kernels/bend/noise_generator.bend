# Perlin Noise 3D Generator — Bend GPU
# Auto-parallelized across grid cells by Bend's HVM runtime.
# Features: gradient grid, smoothstep interpolation, fractal sum (FBM).
# Generates entire noise grid in parallel.

type Vec3 = { x: f32, y: f32, z: f32 }

type NoiseConfig = {
  seed: i32,
  octaves: i32,
  lacunarity: f32,
  persistence: f32,
  scale: f32,
  amplitude: f32,
  offset: Vec3
}

type NoiseGrid = {
  width: i32,
  height: i32,
  depth: i32,
  data: List<List<List<f32>>>,
  config: NoiseConfig
}

# Gradient vectors for Perlin noise (pre-computed, isotropic distribution)
gradients: List<Vec3> = [
  Vec3 { x: 1.0, y: 1.0, z: 0.0 },
  Vec3 { x: -1.0, y: 1.0, z: 0.0 },
  Vec3 { x: 1.0, y: -1.0, z: 0.0 },
  Vec3 { x: -1.0, y: -1.0, z: 0.0 },
  Vec3 { x: 1.0, y: 0.0, z: 1.0 },
  Vec3 { x: -1.0, y: 0.0, z: 1.0 },
  Vec3 { x: 1.0, y: 0.0, z: -1.0 },
  Vec3 { x: -1.0, y: 0.0, z: -1.0 },
  Vec3 { x: 0.0, y: 1.0, z: 1.0 },
  Vec3 { x: 0.0, y: -1.0, z: 1.0 },
  Vec3 { x: 0.0, y: 1.0, z: -1.0 },
  Vec3 { x: 0.0, y: -1.0, z: -1.0 },
  Vec3 { x: 1.0, y: 1.0, z: 1.0 },
  Vec3 { x: -1.0, y: 1.0, z: 1.0 },
  Vec3 { x: 1.0, y: -1.0, z: 1.0 },
  Vec3 { x: -1.0, y: -1.0, z: 1.0 },
]

def vec3_add(a: Vec3, b: Vec3) -> Vec3:
  return Vec3 { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }

def vec3_sub(a: Vec3, b: Vec3) -> Vec3:
  return Vec3 { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }

def vec3_scale(v: Vec3, s: f32) -> Vec3:
  return Vec3 { x: v.x * s, y: v.y * s, z: v.z * s }

def vec3_dot(a: Vec3, b: Vec3) -> f32:
  return a.x * b.x + a.y * b.y + a.z * b.z

def hash_int3(x: i32, y: i32, z: i32) -> i32:
  h = x * 374761393 + y * 668265263 + z * 1274126177
  h = (h ^ (h >> 13)) * 1274126177
  return h ^ (h >> 16)

def smoothstep(t: f32) -> f32:
  return t * t * (3.0 - 2.0 * t)

def smootherstep(t: f32) -> f32:
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)

def lerp(a: f32, b: f32, t: f32) -> f32:
  return a + (b - a) * t

def get_gradient(hash: i32) -> Vec3:
  idx = hash & 15
  return List/get(gradients, idx)

def perlin_noise_3d(x: f32, y: f32, z: f32, seed: i32) -> f32:
  # Grid cell coordinates
  ix0 = floor(x) |> i32
  iy0 = floor(y) |> i32
  iz0 = floor(z) |> i32
  ix1 = ix0 + 1
  iy1 = iy0 + 1
  iz1 = iz0 + 1

  # Fractional part
  fx = x - f32(ix0)
  fy = y - f32(iy0)
  fz = z - f32(iz0)

  # Smooth interpolation weights
  sx = smootherstep(fx)
  sy = smootherstep(fy)
  sz = smootherstep(fz)

  # Hash corners
  h000 = hash_int3(ix0 + seed, iy0, iz0)
  h100 = hash_int3(ix1 + seed, iy0, iz0)
  h010 = hash_int3(ix0 + seed, iy1, iz0)
  h110 = hash_int3(ix1 + seed, iy1, iz0)
  h001 = hash_int3(ix0 + seed, iy0, iz1)
  h101 = hash_int3(ix1 + seed, iy0, iz1)
  h011 = hash_int3(ix0 + seed, iy1, iz1)
  h111 = hash_int3(ix1 + seed, iy1, iz1)

  # Gradient vectors at corners
  g000 = get_gradient(h000)
  g100 = get_gradient(h100)
  g010 = get_gradient(h010)
  g110 = get_gradient(h110)
  g001 = get_gradient(h001)
  g101 = get_gradient(h101)
  g011 = get_gradient(h011)
  g111 = get_gradient(h111)

  # Displacement vectors from corners to sample point
  d000 = Vec3 { x: fx, y: fy, z: fz }
  d100 = Vec3 { x: fx - 1.0, y: fy, z: fz }
  d010 = Vec3 { x: fx, y: fy - 1.0, z: fz }
  d110 = Vec3 { x: fx - 1.0, y: fy - 1.0, z: fz }
  d001 = Vec3 { x: fx, y: fy, z: fz - 1.0 }
  d101 = Vec3 { x: fx - 1.0, y: fy, z: fz - 1.0 }
  d011 = Vec3 { x: fx, y: fy - 1.0, z: fz - 1.0 }
  d111 = Vec3 { x: fx - 1.0, y: fy - 1.0, z: fz - 1.0 }

  # Dot products
  n000 = vec3_dot(g000, d000)
  n100 = vec3_dot(g100, d100)
  n010 = vec3_dot(g010, d010)
  n110 = vec3_dot(g110, d110)
  n001 = vec3_dot(g001, d001)
  n101 = vec3_dot(g101, d101)
  n011 = vec3_dot(g011, d011)
  n111 = vec3_dot(g111, d111)

  # Trilinear interpolation
  nx00 = lerp(n000, n100, sx)
  nx10 = lerp(n010, n110, sx)
  nx01 = lerp(n001, n101, sx)
  nx11 = lerp(n011, n111, sx)

  nxy0 = lerp(nx00, nx10, sy)
  nxy1 = lerp(nx01, nx11, sy)

  result = lerp(nxy0, nxy1, sz)

  # Normalize to [0, 1] range
  return result * 0.5 + 0.5

def fbm_noise_3d(x: f32, y: f32, z: f32, config: NoiseConfig) -> f32:
  value = 0.0
  amplitude = config.amplitude
  frequency = config.scale
  max_value = 0.0

  for octave in range(0, config.octaves):
    px = x * frequency + config.offset.x
    py = y * frequency + config.offset.y
    pz = z * frequency + config.offset.z

    noise_val = perlin_noise_3d(px, py, pz, config.seed + octave)
    value = value + noise_val * amplitude
    max_value = max_value + amplitude

    frequency = frequency * config.lacunarity
    amplitude = amplitude * config.persistence

  return value / max_value

def domain_warp(x: f32, y: f32, z: f32, config: NoiseConfig) -> f32:
  warp_config = NoiseConfig {
    seed: config.seed + 100,
    octaves: 3,
    lacunarity: 2.0,
    persistence: 0.5,
    scale: config.scale * 0.5,
    amplitude: 1.0,
    offset: Vec3 { x: 0.0, y: 0.0, z: 0.0 }
  }

  dx = fbm_noise_3d(x, y, z, warp_config) - 0.5
  dy = fbm_noise_3d(x + 100.0, y, z, warp_config) - 0.5
  dz = fbm_noise_3d(x, y + 100.0, z, warp_config) - 0.5

  warp_strength = 2.0
  warped_x = x + dx * warp_strength
  warped_y = y + dy * warp_strength
  warped_z = z + dz * warp_strength

  return fbm_noise_3d(warped_x, warped_y, warped_z, config)

def generate_noise_cell(x: i32, y: i32, z: i32, config: NoiseConfig) -> f32:
  fx = f32(x)
  fy = f32(y)
  fz = f32(z)
  return domain_warp(fx, fy, fz, config)

def generate_noise_grid(width: i32, height: i32, depth: i32,
                         config: NoiseConfig) -> NoiseGrid:
  data = List/Map.new()

  for z in range(0, depth):
    z_slice = List/Map.new()
    for y in range(0, height):
      row = List/Map.new()
      for x in range(0, width):
        value = generate_noise_cell(x, y, z, config)
        row = List/Map.set(row, x, value)
      z_slice = List/Map.set(z_slice, y, row)
    data = List/Map.set(data, z, z_slice)

  return NoiseGrid {
    width: width,
    height: height,
    depth: depth,
    data: data,
    config: config
  }

def generate_fractal_sum(config: NoiseConfig, scale: f32) -> f32:
  result = 0.0
  amp = 1.0
  freq = 1.0
  max_amp = 0.0

  for i in range(0, config.octaves):
    result = result + amp * sin(freq * scale)
    max_amp = max_amp + amp
    freq = freq * config.lacunarity
    amp = amp * config.persistence

  return result / max_amp

def generate_heightmap(width: i32, height: i32, config: NoiseConfig) -> List<List<f32>>:
  heightmap = List/Map.new()

  for y in range(0, height):
    row = List/Map.new()
    for x in range(0, width):
      # 2D slice of 3D noise (z=0 plane)
      value = domain_warp(f32(x), f32(y), 0.0, config)
      row = List/Map.set(row, x, value)
    heightmap = List/Map.set(heightmap, y, row)

  return heightmap

def generate_terrain_mask(grid: NoiseGrid, threshold: f32) -> NoiseGrid:
  masked_data = List/Map.map(grid.data, lambda(z_idx: i32, z_slice: List) ->
    List/Map.map(z_slice, lambda(y_idx: i32, row: List) ->
      List/Map.map(row, lambda(x_idx: i32, value: f32) ->
        if value >= threshold:
          value
        else:
          0.0
      )
    )
  )

  return NoiseGrid {
    width: grid.width,
    height: grid.height,
    depth: grid.depth,
    data: masked_data,
    config: grid.config
  }

def normalize_grid(grid: NoiseGrid) -> NoiseGrid:
  min_val = 1e10
  max_val = -1e10

  for z_slice in grid.data:
    for row in z_slice:
      for value in row:
        if value < min_val: min_val = value
        if value > max_val: max_val = value

  range_val = max_val - min_val
  if range_val < 0.0001: range_val = 1.0

  normalized = List/Map.map(grid.data, lambda(z_idx: i32, z_slice: List) ->
    List/Map.map(z_slice, lambda(y_idx: i32, row: List) ->
      List/Map.map(row, lambda(x_idx: i32, value: f32) ->
        (value - min_val) / range_val
      )
    )
  )

  return NoiseGrid {
    width: grid.width,
    height: grid.height,
    depth: grid.depth,
    data: normalized,
    config: grid.config
  }

def main() -> NoiseGrid:
  config = NoiseConfig {
    seed: 42,
    octaves: 6,
    lacunarity: 2.0,
    persistence: 0.5,
    scale: 0.05,
    amplitude: 1.0,
    offset: Vec3 { x: 0.0, y: 0.0, z: 0.0 }
  }

  width = 64
  height = 64
  depth = 64

  grid = generate_noise_grid(width, height, depth, config)
  grid = normalize_grid(grid)

  heightmap = generate_heightmap(128, 128, config)

  return grid
