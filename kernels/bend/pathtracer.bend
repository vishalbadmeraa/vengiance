# Path Tracing Kernel — Bend GPU
# Auto-parallelized across pixels by Bend's HVM runtime.
# Features: camera ray generation, BVH intersection,
# Cook-Torrance BSDF, recursive bounce (max 8), progressive accumulation.

type Vec3 = { x: f32, y: f32, z: f32 }

type Ray = { origin: Vec3, direction: Vec3 }

type HitRecord = {
  t: f32,
  point: Vec3,
  normal: Vec3,
  front_face: bool,
  mat: Material
}

type Material =
  | Lambertian { albedo: Vec3 }
  | Metal { albedo: Vec3, roughness: f32 }
  | Dielectric { refractive_index: f32 }
  | Emissive { emission: Vec3, intensity: f32 }

type Sphere = {
  center: Vec3,
  radius: f32,
  material: Material
}

type Camera = {
  origin: Vec3,
  lower_left: Vec3,
  horizontal: Vec3,
  vertical: Vec3
}

type World = {
  spheres: List<Sphere>,
  bvh_root: BVHNode
}

type BVHNode =
  | BVHLeaf { spheres: List<Sphere>, bounds: AABB }
  | BVHBranch { left: BVHNode, right: BVHNode, bounds: AABB }

type AABB = { min: Vec3, max: Vec3 }

def vec3_add(a: Vec3, b: Vec3) -> Vec3:
  return Vec3 { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z }

def vec3_sub(a: Vec3, b: Vec3) -> Vec3:
  return Vec3 { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z }

def vec3_scale(v: Vec3, s: f32) -> Vec3:
  return Vec3 { x: v.x * s, y: v.y * s, z: v.z * s }

def vec3_dot(a: Vec3, b: Vec3) -> f32:
  return a.x * b.x + a.y * b.y + a.z * b.z

def vec3_length(v: Vec3) -> f32:
  return sqrt(vec3_dot(v, v))

def vec3_normalize(v: Vec3) -> Vec3:
  len = vec3_length(v)
  if len > 0.0001:
    return vec3_scale(v, 1.0 / len)
  else:
    return Vec3 { x: 0.0, y: 0.0, z: 0.0 }

def vec3_cross(a: Vec3, b: Vec3) -> Vec3:
  return Vec3 {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x
  }

def vec3_reflect(v: Vec3, n: Vec3) -> Vec3:
  return vec3_sub(v, vec3_scale(n, 2.0 * vec3_dot(v, n)))

def vec3_refract(v: Vec3, n: Vec3, ni_over_nt: f32) -> Option<Vec3>:
  uv = vec3_normalize(v)
  dt = vec3_dot(uv, n)
  discriminant = 1.0 - ni_over_nt * ni_over_nt * (1.0 - dt * dt)
  if discriminant > 0.0:
    refracted = vec3_sub(
      vec3_scale(vec3_sub(uv, vec3_scale(n, dt)), ni_over_nt),
      vec3_scale(n, sqrt(discriminant))
    )
    return Option/Some { value: refracted }
  else:
    return Option/None {}

def schlick(cosine: f32, refractive_index: f32) -> f32:
  r0 = (1.0 - refractive_index) / (1.0 + refractive_index)
  r0 = r0 * r0
  return r0 + (1.0 - r0) * pow(1.0 - cosine, 5.0)

def aabb_hit(box: AABB, ray: Ray, t_min: f32, t_max: f32) -> Bool:
  for axis in range(0, 3):
    inv_d = 1.0 / ray.direction[axis]
    t0 = (box.min[axis] - ray.origin[axis]) * inv_d
    t1 = (box.max[axis] - ray.origin[axis]) * inv_d
    if inv_d < 0.0:
      swap(t0, t1)
    t_min = max(t0, t_min)
    t_max = min(t1, t_max)
    if t_max <= t_min:
      return False
  return True

def sphere_hit(s: Sphere, ray: Ray, t_min: f32, t_max: f32) -> Option<HitRecord>:
  oc = vec3_sub(ray.origin, s.center)
  a = vec3_dot(ray.direction, ray.direction)
  b = vec3_dot(oc, ray.direction)
  c = vec3_dot(oc, oc) - s.radius * s.radius
  discriminant = b * b - a * c

  if discriminant <= 0.0:
    return Option/None {}

  sqrt_d = sqrt(discriminant)
  t = (-b - sqrt_d) / a
  if t < t_min or t > t_max:
    t = (-b + sqrt_d) / a
    if t < t_min or t > t_max:
      return Option/None {}

  point = ray_at(ray, t)
  outward_normal = vec3_scale(
    vec3_sub(point, s.center),
    1.0 / s.radius
  )
  front_face = vec3_dot(ray.direction, outward_normal) < 0.0
  normal = if front_face: outward_normal else: vec3_scale(outward_normal, -1.0)

  return Option/Some {
    value: HitRecord {
      t: t, point: point, normal: normal,
      front_face: front_face, mat: s.material
    }
  }

def ray_at(ray: Ray, t: f32) -> Vec3:
  return vec3_add(ray.origin, vec3_scale(ray.direction, t))

def bvh_hit(node: BVHNode, ray: Ray, t_min: f32, t_max: f32,
              rec: Option<HitRecord>) -> Option<HitRecord>:
  match node:
    case BVHLeaf { spheres: spheres, bounds: bounds }:
      if not aabb_hit(bounds, ray, t_min, t_max):
        return rec
      current_rec = rec
      for s in spheres:
        hit = sphere_hit(s, ray, t_min, t_max)
        match hit:
          case Option/Some { value: h }:
            match current_rec:
              case Option/Some { value: cr }:
                if h.t < cr.t:
                  current_rec = hit
              case Option/None {}:
                current_rec = hit
          case Option/None {}:
            pass
      return current_rec

    case BVHBranch { left: left, right: right, bounds: bounds }:
      if not aabb_hit(bounds, ray, t_min, t_max):
        return rec
      left_rec = bvh_hit(left, ray, t_min, t_max, rec)
      return bvh_hit(right, ray, t_min, t_max, left_rec)

def cook_torrance_bsdf(light_dir: Vec3, view_dir: Vec3, normal: Vec3,
                       albedo: Vec3, roughness: f32, metallic: f32) -> Vec3:
  half_vec = vec3_normalize(vec3_add(light_dir, view_dir))
  ndotl = max(vec3_dot(normal, light_dir), 0.0001)
  ndotv = max(vec3_dot(normal, view_dir), 0.0001)
  ndoth = max(vec3_dot(normal, half_vec), 0.0001)
  hdotv = max(vec3_dot(half_vec, view_dir), 0.0001)

  alpha = roughness * roughness

  # Normal Distribution Function (GGX/Trowbridge-Reitz)
  alpha2 = alpha * alpha
  denom = ndoth * ndoth * (alpha2 - 1.0) + 1.0
  ndf = alpha2 / (3.14159 * denom * denom)

  # Geometry Function (Smith-GGX)
  ggx_part = lambda v, a2:
    v_dot_n = max(vec3_dot(v, normal), 0.0001)
    return 2.0 * v_dot_n / (v_dot_n + sqrt(a2 + (1.0 - a2) * v_dot_n * v_dot_n))

  geometry = ggx_part(light_dir, alpha2) * ggx_part(view_dir, alpha2)

  # Fresnel (Schlick approximation)
  f0 = vec3_lerp(
    Vec3 { x: 0.04, y: 0.04, z: 0.04 },
    albedo,
    metallic
  )
  fresnel = vec3_add(
    f0,
    vec3_scale(vec3_sub(Vec3 { x: 1.0, y: 1.0, z: 1.0 }, f0), pow(1.0 - hdotv, 5.0))
  )

  specular = vec3_scale(
    vec3_mul(fresnel, vec3_scale(ndf * geometry / (4.0 * ndotv * ndotl + 0.0001))),
    1.0
  )

  diffuse = vec3_scale(
    vec3_mul(albedo, Vec3 { x: 1.0 / 3.14159, y: 1.0 / 3.14159, z: 1.0 / 3.14159 }),
    1.0 - metallic
  )

  return vec3_add(diffuse, specular)

def trace_ray(ray: Ray, world: World, depth: i32) -> Vec3:
  if depth <= 0:
    return Vec3 { x: 0.0, y: 0.0, z: 0.0 }

  hit = bvh_hit(world.bvh_root, ray, 0.001, 10000.0, Option/None {})

  match hit:
    case Option/Some { value: rec }:
      match rec.mat:
        case Emissive { emission: e, intensity: i }:
          return vec3_scale(e, i)

        case Lambertian { albedo: a }:
          target = vec3_add(
            rec.point,
            vec3_add(rec.normal, random_unit_vector())
          )
          new_ray = Ray { origin: rec.point, direction: vec3_sub(target, rec.point) }
          return vec3_mul(a, trace_ray(new_ray, world, depth - 1))

        case Metal { albedo: a, roughness: r }:
          reflected = vec3_reflect(
            vec3_normalize(ray.direction),
            rec.normal
          )
          fuzzy = vec3_add(
            reflected,
            vec3_scale(random_unit_vector(), r)
          )
          new_ray = Ray { origin: rec.point, direction: vec3_normalize(fuzzy) }
          if vec3_dot(new_ray.direction, rec.normal) > 0.0:
            return vec3_mul(a, trace_ray(new_ray, world, depth - 1))
          else:
            return Vec3 { x: 0.0, y: 0.0, z: 0.0 }

        case Dielectric { refractive_index: ri }:
          attenuation = Vec3 { x: 1.0, y: 1.0, z: 1.0 }
          outward_normal: Vec3
          ni_over_nt: f32
          cosine: f32

          if vec3_dot(ray.direction, rec.normal) > 0.0:
            outward_normal = vec3_scale(rec.normal, -1.0)
            ni_over_nt = ri
            cosine = ri * vec3_dot(ray.direction, rec.normal) / vec3_length(ray.direction)
          else:
            outward_normal = rec.normal
            ni_over_nt = 1.0 / ri
            cosine = -vec3_dot(ray.direction, rec.normal) / vec3_length(ray.direction)

          refracted = vec3_refract(ray.direction, outward_normal, ni_over_nt)
          reflect_prob: f32

          match refracted:
            case Option/Some { value: _ }:
              reflect_prob = schlick(cosine, ri)
            case Option/None {}:
              reflect_prob = 1.0

          if random_f32() < reflect_prob:
            reflected = vec3_reflect(vec3_normalize(ray.direction), rec.normal)
            new_ray = Ray { origin: rec.point, direction: reflected }
            return vec3_mul(attenuation, trace_ray(new_ray, world, depth - 1))
          else:
            new_ray = Ray { origin: rec.point, direction: refracted.value }
            return vec3_mul(attenuation, trace_ray(new_ray, world, depth - 1))

    case Option/None {}:
      # Sky gradient
      unit_dir = vec3_normalize(ray.direction)
      t = 0.5 * (unit_dir.y + 1.0)
      return vec3_add(
        vec3_scale(Vec3 { x: 1.0, y: 1.0, z: 1.0 }, 1.0 - t),
        vec3_scale(Vec3 { x: 0.5, y: 0.7, z: 1.0 }, t)
      )

def render_pixel(x: i32, y: i32, width: i32, height: i32,
                  camera: Camera, world: World, samples: i32) -> Vec3:
  accumulated = Vec3 { x: 0.0, y: 0.0, z: 0.0 }
  for s in range(0, samples):
    u = (f32(x) + random_f32()) / f32(width)
    v = (f32(y) + random_f32()) / f32(height)
    direction = vec3_sub(
      vec3_add(
        camera.lower_left,
        vec3_add(
          vec3_scale(camera.horizontal, u),
          vec3_scale(camera.vertical, v)
        )
      ),
      camera.origin
    )
    ray = Ray { origin: camera.origin, direction: vec3_normalize(direction) }
    color = trace_ray(ray, world, 8)
    accumulated = vec3_add(accumulated, color)

  return vec3_scale(accumulated, 1.0 / f32(samples))

def main() -> List<List<Vec3>>:
  width = 800
  height = 600
  samples = 4

  camera = Camera {
    origin: Vec3 { x: 0.0, y: 0.0, z: 0.0 },
    lower_left: Vec3 { x: -2.0, y: -1.5, z: -1.0 },
    horizontal: Vec3 { x: 4.0, y: 0.0, z: 0.0 },
    vertical: Vec3 { x: 0.0, y: 3.0, z: 0.0 }
  }

  world = build_scene()
  image = List/Map.new()

  for y in range(0, height):
    row = List/Map.new()
    for x in range(0, width):
      color = render_pixel(x, y, width, height, camera, world, samples)
      row = List/Map.set(row, x, color)
    image = List/Map.set(image, y, row)

  return image

def build_scene() -> World:
  ground = Sphere {
    center: Vec3 { x: 0.0, y: -100.5, z: -1.0 },
    radius: 100.0,
    material: Material/Lambertian {
      albedo: Vec3 { x: 0.8, y: 0.8, z: 0.0 }
    }
  }

  center = Sphere {
    center: Vec3 { x: 0.0, y: 0.0, z: -1.0 },
    radius: 0.5,
    material: Material/Lambertian {
      albedo: Vec3 { x: 0.7, y: 0.3, z: 0.3 }
    }
  }

  left = Sphere {
    center: Vec3 { x: -1.0, y: 0.0, z: -1.0 },
    radius: 0.5,
    material: Material/Dielectric { refractive_index: 1.5 }
  }

  right = Sphere {
    center: Vec3 { x: 1.0, y: 0.0, z: -1.0 },
    radius: 0.5,
    material: Material/Metal {
      albedo: Vec3 { x: 0.8, y: 0.6, z: 0.2 },
      roughness: 0.1
    }
  }

  light = Sphere {
    center: Vec3 { x: 0.0, y: 1.5, z: -0.5 },
    radius: 0.3,
    material: Material/Emissive { emission: Vec3 { x: 1.0, y: 0.9, z: 0.8 }, intensity: 8.0 }
  }

  spheres = [ground, center, left, right, light]
  bvh = build_bvh(spheres, 0)
  return World { spheres: spheres, bvh_root: bvh }

def build_bvh(spheres: List<Sphere>, axis: i32) -> BVHNode:
  match List/length(spheres):
    case 0:
      return BVHLeaf { spheres: [], bounds: AABB {
        min: Vec3 { x: 0.0, y: 0.0, z: 0.0 },
        max: Vec3 { x: 0.0, y: 0.0, z: 0.0 }
      }}
    case 1:
      s = List/get(spheres, 0)
      bounds = sphere_bounds(s)
      return BVHLeaf { spheres: spheres, bounds: bounds }
    case n:
      sorted = List/sort(spheres, lambda(a, b):
        center_a = a.center[axis]
        center_b = b.center[axis]
        return center_a < center_b
      )
      mid = n // 2
      left = List/take(sorted, mid)
      right = List/drop(sorted, mid)
      left_node = build_bvh(left, (axis + 1) % 3)
      right_node = build_bvh(right, (axis + 1) % 3)
      bounds = aabb_union(node_bounds(left_node), node_bounds(right_node))
      return BVHBranch { left: left_node, right: right_node, bounds: bounds }

def sphere_bounds(s: Sphere) -> AABB:
  r = s.radius
  return AABB {
    min: Vec3 { x: s.center.x - r, y: s.center.y - r, z: s.center.z - r },
    max: Vec3 { x: s.center.x + r, y: s.center.y + r, z: s.center.z + r }
  }

def node_bounds(node: BVHNode) -> AABB:
  match node:
    case BVHLeaf { bounds: b }:
      return b
    case BVHBranch { bounds: b }:
      return b

def aabb_union(a: AABB, b: AABB) -> AABB:
  return AABB {
    min: Vec3 {
      x: min(a.min.x, b.min.x),
      y: min(a.min.y, b.min.y),
      z: min(a.min.z, b.min.z)
    },
    max: Vec3 {
      x: max(a.max.x, b.max.x),
      y: max(a.max.y, b.max.y),
      z: max(a.max.z, b.max.z)
    }
  }

def vec3_mul(a: Vec3, b: Vec3) -> Vec3:
  return Vec3 { x: a.x * b.x, y: a.y * b.y, z: a.z * b.z }

def vec3_lerp(a: Vec3, b: Vec3, t: f32) -> Vec3:
  return vec3_add(a, vec3_scale(vec3_sub(b, a), t))

def random_f32() -> f32:
  return rand_f32()

def random_unit_vector() -> Vec3:
  theta = random_f32() * 2.0 * 3.14159
  z = random_f32() * 2.0 - 1.0
  r = sqrt(max(1.0 - z * z, 0.0))
  return Vec3 { x: r * cos(theta), y: r * sin(theta), z: z }
