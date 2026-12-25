# PBD (Position-Based Dynamics) Cloth Solver — Bend GPU
# Auto-parallelized across particles by Bend's HVM runtime.
# Features: distance constraints, bending constraints,
# gravity integration, collision with sphere/plane.

type Vec3 = { x: f32, y: f32, z: f32 }

type Particle = {
  id: i32,
  position: Vec3,
  prev_position: Vec3,
  velocity: Vec3,
  inv_mass: f32,
  is_pinned: bool
}

type Constraint = {
  particle_a: i32,
  particle_b: i32,
  rest_length: f32
}

type BendingConstraint = {
  p1: i32,
  p2: i32,
  p3: i32,
  rest_angle: f32
}

type Cloth = {
  particles: List<Particle>,
  distance_constraints: List<Constraint>,
  bending_constraints: List<BendingConstraint>,
  width: i32,
  height: i32
}

type SphereCollider = {
  center: Vec3,
  radius: f32
}

type PlaneCollider = {
  normal: Vec3,
  distance: f32
}

type CollisionWorld = {
  spheres: List<SphereCollider>,
  planes: List<PlaneCollider>
}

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

def vec3_distance(a: Vec3, b: Vec3) -> f32:
  return vec3_length(vec3_sub(a, b))

def create_cloth(width: i32, height: i32, spacing: f32) -> Cloth:
  particles = List/Map.new()
  constraints = List/Map.new()
  bending = List/Map.new()

  idx = 0
  for y in range(0, height):
    for x in range(0, width):
      pos_x = f32(x) * spacing
      pos_y = 0.0
      pos_z = f32(y) * spacing
      is_pinned = (y == 0)
      inv_mass = if is_pinned: 0.0 else: 1.0

      particle = Particle {
        id: idx,
        position: Vec3 { x: pos_x, y: pos_y, z: pos_z },
        prev_position: Vec3 { x: pos_x, y: pos_y, z: pos_z },
        velocity: Vec3 { x: 0.0, y: 0.0, z: 0.0 },
        inv_mass: inv_mass,
        is_pinned: is_pinned
      }
      particles = List/Map.set(particles, idx, particle)
      idx = idx + 1

  idx = 0
  for y in range(0, height):
    for x in range(0, width):
      i = y * width + x
      if x < width - 1:
        constraints = List/Map.set(
          constraints,
          idx,
          Constraint {
            particle_a: i,
            particle_b: i + 1,
            rest_length: spacing
          }
        )
        idx = idx + 1
      if y < height - 1:
        constraints = List/Map.set(
          constraints,
          idx,
          Constraint {
            particle_a: i,
            particle_b: i + width,
            rest_length: spacing
          }
        )
        idx = idx + 1

  idx = 0
  for y in range(0, height - 1):
    for x in range(0, width - 1):
      i = y * width + x
      # Two triangles per quad: bend across shared edge
      bending = List/Map.set(
        bending,
        idx,
        BendingConstraint {
          p1: i,
          p2: i + 1,
          p3: i + width,
          rest_angle: 0.0
        }
      )
      idx = idx + 1
      bending = List/Map.set(
        bending,
        idx,
        BendingConstraint {
          p1: i + 1,
          p2: i + width,
          p3: i + width + 1,
          rest_angle: 0.0
        }
      )
      idx = idx + 1

  return Cloth {
    particles: particles,
    distance_constraints: constraints,
    bending_constraints: bending,
    width: width,
    height: height
  }

def integrate_particles(particles: List<Particle>, gravity: Vec3, dt: f32) -> List<Particle>:
  update_fn = lambda(id: i32, p: Particle) -> Particle:
    if p.is_pinned:
      return p
    velocity = vec3_add(p.velocity, vec3_scale(gravity, dt))
    velocity = vec3_scale(velocity, 0.998)  # Damping
    new_pos = vec3_add(
      p.position,
      vec3_add(vec3_scale(velocity, dt), vec3_scale(gravity, 0.5 * dt * dt))
    )
    return Particle {
      id: p.id,
      position: new_pos,
      prev_position: p.position,
      velocity: velocity,
      inv_mass: p.inv_mass,
      is_pinned: p.is_pinned
    }
  return List/Map.map(particles, update_fn)

def project_distance_constraint(p1: Particle, p2: Particle, rest_len: f32) -> (Particle, Particle):
  delta = vec3_sub(p2.position, p1.position)
  dist = vec3_length(delta)

  if dist < 0.0001:
    return (p1, p2)

  correction = vec3_scale(delta, 1.0 / dist)
  error = dist - rest_len

  w1 = p1.inv_mass
  w2 = p2.inv_mass
  total_w = w1 + w2

  if total_w < 0.0001:
    return (p1, p2)

  correction_vec = vec3_scale(correction, error / total_w)

  if not p1.is_pinned:
    new_p1 = Particle {
      id: p1.id,
      position: vec3_add(p1.position, vec3_scale(correction_vec, w1)),
      prev_position: p1.prev_position,
      velocity: p1.velocity,
      inv_mass: p1.inv_mass,
      is_pinned: p1.is_pinned
    }
  else:
    new_p1 = p1

  if not p2.is_pinned:
    new_p2 = Particle {
      id: p2.id,
      position: vec3_sub(p2.position, vec3_scale(correction_vec, w2)),
      prev_position: p2.prev_position,
      velocity: p2.velocity,
      inv_mass: p2.inv_mass,
      is_pinned: p2.is_pinned
    }
  else:
    new_p2 = p2

  return (new_p1, new_p2)

def project_bending_constraint(particles: List<Particle>,
                                bc: BendingConstraint) -> List<Particle>:
  p1 = List/Map.get(particles, bc.p1)
  p2 = List/Map.get(particles, bc.p2)
  p3 = List/Map.get(particles, bc.p3)

  edge = vec3_sub(p2.position, p1.position)
  edge_len = vec3_length(edge)
  if edge_len < 0.0001:
    return particles

  edge_n = vec3_scale(edge, 1.0 / edge_len)
  to_p3 = vec3_sub(p3.position, p1.position)

  # Project p3 onto plane defined by p1, edge_n
  proj_dist = vec3_dot(to_p3, edge_n)
  proj_point = vec3_add(p1.position, vec3_scale(edge_n, proj_dist))
  perp = vec3_sub(p3.position, proj_point)
  perp_len = vec3_length(perp)

  if perp_len < 0.0001:
    return particles

  perp_n = vec3_scale(perp, 1.0 / perp_len)
  target_height = 0.0  # flat cloth
  current_height = vec3_dot(vec3_sub(p3.position, p2.position), perp_n)
  error = current_height - target_height

  w1 = p1.inv_mass
  w2 = p2.inv_mass
  w3 = p3.inv_mass
  total_w = w1 + w2 + w3

  if total_w < 0.0001:
    return particles

  correction = vec3_scale(perp_n, error / total_w)

  if not p1.is_pinned:
    p1 = Particle {
      id: p1.id,
      position: vec3_add(p1.position, vec3_scale(correction, w1 * 0.25)),
      prev_position: p1.prev_position,
      velocity: p1.velocity,
      inv_mass: p1.inv_mass,
      is_pinned: p1.is_pinned
    }
  if not p2.is_pinned:
    p2 = Particle {
      id: p2.id,
      position: vec3_add(p2.position, vec3_scale(correction, w2 * 0.25)),
      prev_position: p2.prev_position,
      velocity: p2.velocity,
      inv_mass: p2.inv_mass,
      is_pinned: p2.is_pinned
    }
  if not p3.is_pinned:
    p3 = Particle {
      id: p3.id,
      position: vec3_sub(p3.position, vec3_scale(correction, w3 * 0.5)),
      prev_position: p3.prev_position,
      velocity: p3.velocity,
      inv_mass: p3.inv_mass,
      is_pinned: p3.is_pinned
    }

  particles = List/Map.set(particles, bc.p1, p1)
  particles = List/Map.set(particles, bc.p2, p2)
  particles = List/Map.set(particles, bc.p3, p3)
  return particles

def solve_constraints(cloth: Cloth, iterations: i32) -> Cloth:
  particles = cloth.particles
  # Parallel over distance constraints
  for iter in range(0, iterations):
    new_particles = particles
    for c in cloth.distance_constraints:
      p1 = List/Map.get(new_particles, c.particle_a)
      p2 = List/Map.get(new_particles, c.particle_b)
      (np1, np2) = project_distance_constraint(p1, p2, c.rest_length)
      new_particles = List/Map.set(new_particles, c.particle_a, np1)
      new_particles = List/Map.set(new_particles, c.particle_b, np2)
    particles = new_particles
  return Cloth { particles: particles, ..cloth }

def solve_bending(cloth: Cloth) -> Cloth:
  particles = cloth.particles
  for bc in cloth.bending_constraints:
    particles = project_bending_constraint(particles, bc)
  return Cloth { particles: particles, ..cloth }

def collide_sphere(particles: List<Particle>, collider: SphereCollider) -> List<Particle>:
  update_fn = lambda(id: i32, p: Particle) -> Particle:
    if p.is_pinned:
      return p
    to_center = vec3_sub(p.position, collider.center)
    dist = vec3_length(to_center)
    if dist < collider.radius:
      penetration = collider.radius - dist
      normal = vec3_normalize(to_center)
      new_pos = vec3_add(p.position, vec3_scale(normal, penetration))
      # Friction
      tangent = vec3_sub(
        vec3_sub(p.velocity, vec3_scale(normal, vec3_dot(p.velocity, normal))),
        vec3_scale(new_pos, 0.0)
      )
      new_vel = vec3_scale(tangent, 0.7)
      return Particle {
        id: p.id,
        position: new_pos,
        prev_position: p.prev_position,
        velocity: new_vel,
        inv_mass: p.inv_mass,
        is_pinned: p.is_pinned
      }
    return p
  return List/Map.map(particles, update_fn)

def collide_plane(particles: List<Particle>, plane: PlaneCollider) -> List<Particle>:
  update_fn = lambda(id: i32, p: Particle) -> Particle:
    if p.is_pinned:
      return p
    dist = vec3_dot(p.position, plane.normal) - plane.distance
    if dist < 0.0:
      new_pos = vec3_sub(p.position, vec3_scale(plane.normal, dist))
      vel_dot_n = vec3_dot(p.velocity, plane.normal)
      if vel_dot_n < 0.0:
        tangent = vec3_sub(p.velocity, vec3_scale(plane.normal, vel_dot_n))
        new_vel = vec3_add(tangent, vec3_scale(plane.normal, -vel_dot_n * 0.3))
      else:
        new_vel = p.velocity
      return Particle {
        id: p.id,
        position: new_pos,
        prev_position: p.prev_position,
        velocity: new_vel,
        inv_mass: p.inv_mass,
        is_pinned: p.is_pinned
      }
    return p
  return List/Map.map(particles, update_fn)

def update_velocity(particles: List<Particle>, dt: f32) -> List<Particle>:
  update_fn = lambda(id: i32, p: Particle) -> Particle:
    if p.is_pinned:
      return p
    vel = vec3_scale(
      vec3_sub(p.position, p.prev_position),
      1.0 / dt
    )
    return Particle {
      id: p.id,
      position: p.position,
      prev_position: p.prev_position,
      velocity: vel,
      inv_mass: p.inv_mass,
      is_pinned: p.is_pinned
    }
  return List/Map.map(particles, update_fn)

def simulate_cloth(cloth: Cloth, gravity: Vec3, dt: f32,
                    iterations: i32, colliders: CollisionWorld) -> Cloth:
  particles = cloth.particles

  # 1. Integrate
  particles = integrate_particles(particles, gravity, dt)
  cloth = Cloth { particles: particles, ..cloth }

  # 2. Solve constraints (repeated)
  cloth = solve_constraints(cloth, iterations)
  cloth = solve_bending(cloth)

  # 3. Collisions
  for sphere in colliders.spheres:
    cloth = Cloth {
      particles: collide_sphere(cloth.particles, sphere),
      ..cloth
    }
  for plane in colliders.planes:
    cloth = Cloth {
      particles: collide_plane(cloth.particles, plane),
      ..cloth
    }

  # 4. Update velocities
  cloth = Cloth {
    particles: update_velocity(cloth.particles, dt),
    ..cloth
  }

  return cloth

def compute_normals(cloth: Cloth) -> List<Vec3>:
  normals = List/Map.new()
  particles = cloth.particles

  for y in range(0, cloth.height - 1):
    for x in range(0, cloth.width - 1):
      i0 = y * cloth.width + x
      i1 = y * cloth.width + x + 1
      i2 = (y + 1) * cloth.width + x

      p0 = List/Map.get(particles, i0).position
      p1 = List/Map.get(particles, i1).position
      p2 = List/Map.get(particles, i2).position

      edge1 = vec3_sub(p1, p0)
      edge2 = vec3_sub(p2, p0)
      normal = vec3_normalize(vec3_cross(edge1, edge2))

      normals = List/Map.set(normals, i0, add_normal(List/Map.get(normals, i0), normal))
      normals = List/Map.set(normals, i1, add_normal(List/Map.get(normals, i1), normal))
      normals = List/Map.set(normals, i2, add_normal(List/Map.get(normals, i2), normal))

  return normals

def add_normal(current: Option<Vec3>, normal: Vec3) -> Vec3:
  match current:
    case Option/Some { value: v }:
      return vec3_add(v, normal)
    case Option/None {}:
      return normal

def main() -> Cloth:
  width = 32
  height = 32
  spacing = 0.25

  cloth = create_cloth(width, height, spacing)

  gravity = Vec3 { x: 0.0, y: -9.81, z: 0.0 }
  dt = 1.0 / 60.0
  iterations = 3

  colliders = CollisionWorld {
    spheres: [
      SphereCollider {
        center: Vec3 { x: 2.0, y: -1.0, z: 2.0 },
        radius: 1.5
      }
    ],
    planes: [
      PlaneCollider {
        normal: Vec3 { x: 0.0, y: 1.0, z: 0.0 },
        distance: -2.0
      }
    ]
  }

  for frame in range(0, 120):
    cloth = simulate_cloth(cloth, gravity, dt, iterations, colliders)

  normals = compute_normals(cloth)

  return cloth
