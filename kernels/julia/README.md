# Vritta Julia Math Kernels

High-performance numerical kernels for the Vritta agent pipeline. 3 computation kernels + 1 HTTP runner.

## Install Julia

**Windows:**
```powershell
winget install Julia
# or
choco install julia
```

**Verify:**
```powershell
julia --version
```

## Files

| File | Purpose |
|------|---------|
| `path_tracer.jl` | Monte Carlo path tracer: ray generation, BVH traversal, Cook-Torrance BSDF, MIS, progressive rendering |
| `fluid_solver.jl` | Navier-Stokes solver: MAC grid, CG pressure projection, semi-Lagrangian advection, vorticity confinement |
| `bvh_builder.jl` | BVH with SAH binning: Morton code sorting, radix tree, SIMD ray-AABB |
| `runner.jl` | HTTP server on `:8500` — accepts JSON jobs, dispatches to kernels, returns results |

## Run HTTP Server

```powershell
julia runner.jl
```

Server listens on `http://127.0.0.1:8500`.

## API

### `POST /execute`

```json
{
  "id": "job-001",
  "kernel": "path_tracer",
  "params": { "width": 800, "height": 600, "samples": 4 }
}
```

Response:
```json
{
  "id": "job-001",
  "success": true,
  "data": { "width": 800, "height": 600, "samples": 4, "pixels": "accumulated_800x600" },
  "duration_ms": 142.7
}
```

### `GET /kernels`

List available kernels.

### `GET /health`

Health check — returns PID and status.
