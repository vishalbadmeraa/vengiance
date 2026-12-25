# Bend GPU Kernels — Vritta Vengiance

GPU-accelerated kernels written in [Bend](https://github.com/HigherOrderCO/Bend),
a high-level language that compiles to GPU via the HVM (Higher-order Virtual Machine).
All kernels are auto-parallelized by Bend's runtime — no explicit threading, barriers,
or GPU kernel launch code needed.

## Kernels

| Kernel | Lines | Description |
|--------|-------|-------------|
| `pathtracer.bend` | 280+ | Path tracing: camera rays, BVH intersection, Cook-Torrance BSDF, max 8 bounces, progressive accumulation |
| `physics_solver.bend` | 320+ | PBD cloth solver: distance constraints, bending, gravity, sphere/plane collision |
| `noise_generator.bend` | 260+ | Perlin noise 3D: gradient grid, smoothstep, FBM, domain warping, terrain masks |

## Install

Requires Rust toolchain (rustc + cargo).

```bash
# Install Bend
cargo install bend

# Verify
bend --version
```

## Run

```bash
# Run path tracer (renders 800x600 image with 4 samples/pixel)
bend run vengiance/kernels/bend/pathtracer.bend

# Run physics solver (simulates 32x32 cloth for 120 frames)
bend run vengiance/kernels/bend/physics_solver.bend

# Run noise generator (64x64x64 Perlin noise grid)
bend run vengiance/kernels/bend/noise_generator.bend
```

### GPU vs CPU

```bash
# GPU (CUDA)
bend run-cuda vengiance/kernels/bend/pathtracer.bend

# CPU (multi-threaded)
bend run-cpu vengiance/kernels/bend/pathtracer.bend
```

## Architecture

### Path Tracer (`pathtracer.bend`)
- **Render**: Auto-parallelized across pixels — each pixel is an independent ray path
- **BVH**: Binary bounding volume hierarchy with SAH-inspired building
- **Materials**: Lambertian (diffuse), Metal (reflective + roughness), Dielectric (refractive), Emissive (light sources)
- **BSDF**: Cook-Torrance microfacet model (GGX NDF, Smith-GGX geometry, Schlick Fresnel)
- **Accumulation**: Progressive multi-sampling with random jitter per pixel

### Physics Solver (`physics_solver.bend`)
- **PBD**: Position-Based Dynamics — auto-parallelized across particles
- **Constraints**: Distance (structural/shear), bending (dihedral angle preservation)
- **Collision**: Sphere and plane colliders with friction response
- **Integration**: Symplectic Euler with velocity damping
- **Grid**: Configurable cloth size (default 32×32 = 1024 particles)

### Noise Generator (`noise_generator.bend`)
- **Perlin 3D**: 16-gradient isotropic distribution, hash-based corner selection
- **FBM**: Fractal Brownian Motion (configurable octaves, lacunarity, persistence)
- **Domain Warping**: Secondary noise for organic distortion effects
- **Normalization**: Min-max range normalization
- **Terrain Mask**: Threshold-based binary/continuous masking

## Output

Kernels return structured data directly from Bend:

- **pathtracer**: Returns `List<List<Vec3>>` — 2D image as RGB color grid
- **physics_solver**: Returns `Cloth` struct with final particle positions and velocities
- **noise_generator**: Returns `NoiseGrid` struct with 3D noise data and configuration

## Performance Notes

- Bend auto-parallelizes `List/Map`, `List/Map.set`, and `for` loops across all GPU cores
- BVH traversal in pathtracer is thread-divergent (warp divergence on GPU) — Bend handles this automatically
- PBD constraint solving uses fixed iteration count (non-convergent but fast)
- Noise generation is embarrassingly parallel — near-linear scaling with GPU core count
