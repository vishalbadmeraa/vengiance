# =============================================================================
# fluid_sim.bqn — Fluid Simulation Kernels
# Part of the Vritta BQN/APL Array Math System
# =============================================================================
# Array-parallel fluid simulation:
#   pressure solve (Jacobi iteration)
#   divergence-free projection
#   advection (semi-Lagrangian)
# =============================================================================

# --- Laplacian operator via stencil ---
# ∇2φ = φ[i+1,j] + φ[i-1,j] + φ[i,j+1] + φ[i,j-1] - 4×φ[i,j]
# Uses array shifts via Rotate (⌽) on each axis

Laplacian ← {
  up    ← ¯1⌽˘ 𝕩
  down  ← 1⌽˘  𝕩
  left  ← ¯1⌽  𝕩
  right ← 1⌽   𝕩
  up + down + left + right - 4 × 𝕩
}

# --- Divergence of velocity field ---
# ∂u/∂x + ∂v/∂y via central differences

Divergence ← {
  u‿v ← 𝕩
  du ← (1⌽u) - ¯1⌽u
  dv ← (1⌽˘v) - ¯1⌽˘v
  du + dv
}

# --- Gradient of pressure field ---
# ⟨∂p/∂x, ∂p/∂y⟩

Gradient ← {
  p ← 𝕩
  dpdx ← (1⌽p) - ¯1⌽p
  dpdy ← (1⌽˘p) - ¯1⌽˘p
  ⟨ dpdx, dpdy ⟩
}

# --- Pressure Solve via Jacobi Iteration ---
# p_new[i,j] = (p[i+1,j] + p[i-1,j] + p[i,j+1] + p[i,j-1] - b[i,j]) / 4

PressureSolve ← {
  b‿iterations ← 𝕩
  p ← 0 × b
  i ← 0
  {𝕤
    up    ← ¯1⌽˘ p
    down  ← 1⌽˘  p
    left  ← ¯1⌽  p
    right ← 1⌽   p
    p ↩ (up + down + left + right - b) ÷ 4
    i +↩ 1
  }⁆⍟(i < iterations) _loop_
  p
}

# --- Divergence-Free Projection ---
# Subtract gradient of pressure from velocity

Project ← {
  u‿v‿p ← 𝕩
  dpdx‿dpdy ← Gradient p
  ⟨ u - dpdx, v - dpdy ⟩
}

# --- Semi-Lagrangian Advection ---
# Trace velocity backwards: sample q_old[x - u×dt]
# Simplified to integer shifts for array parallelism

SimpleAdvect ← {
  field‿u‿v‿dt ← 𝕩
  du ← ⌊ 0.5 + u × dt
  dv ← ⌊ 0.5 + v × dt
  (-du) ⌽˘ (-dv) ⌽ field
}

# --- Full simulation step ---
# Pressure solve + projection + advection

SimStep ← {
  u‿v‿d‿dt‿iter ← 𝕩
  div ← Divergence ⟨ u, v ⟩
  p ← PressureSolve ⟨ div, iter ⟩
  uNew‿vNew ← Project ⟨ u, v, p ⟩
  dNew ← SimpleAdvect ⟨ d, uNew, vNew, dt ⟩
  ⟨ uNew, vNew, dNew ⟩
}

# --- Vorticity (2D: ∂v/∂x - ∂u/∂y) ---

Vorticity ← {
  u‿v ← 𝕩
  (1⌽v - ¯1⌽v) - (1⌽˘u - ¯1⌽˘u)
}

# --- Initial velocity field: two counter-rotating vortices ---

InitVortex ← {
  m‿n ← 𝕩
  cx ← m÷2 ⋄ cy ← n÷2
  i ← (↕m) ⌜ (↕n)       # Row indices as 2D
  j ← (↕m) ⌜˜ (↕n)       # Col indices as 2D
  dx ← i - cx
  dy ← j - cy
  r ← √ dx×dx + dy×dy
  mask ← r < m÷4
  strength ← mask × (m÷4 - r) ÷ (m÷4)
  u ← -dy × strength
  v ←  dx × strength
  ⟨ u, v ⟩
}
