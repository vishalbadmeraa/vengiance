# =============================================================================
# bvh_traversal.bqn — BVH Ray Tracing Kernels
# Part of the Vritta BQN/APL Array Math System
# =============================================================================
# Ray-AABB intersection: broadcast over all boxes
# Nearest-hit search with array-parallel reduction
# Stack-based traversal using list operations
# =============================================================================

# --- Dot product ---
Dot ← +´∘×

# --- Cross product (3D) ---
Cross ← {
  a1‿a2‿a3 ← 𝕨 ⋄ b1‿b2‿b3 ← 𝕩
  ⟨ a2×b3 - a3×b2, a3×b1 - a1×b3, a1×b2 - a2×b1 ⟩
}

# --- Ray-AABB intersection (slab method) ---
# AABB: ⟨min_x, min_y, min_z, max_x, max_y, max_z⟩
# Ray:  ⟨ox, oy, oz, dx, dy, dz⟩

RayAABB ← {
  o‿d‿ab ← 𝕩
  invD ← 1÷d
  mins ← ab⊏0‿1‿2 ⋄ maxs ← ab⊏3‿4‿5
  t1 ← (mins - o) × invD
  t2 ← (maxs - o) × invD
  tNear ← ⌈´ t1 ⌊ t2
  tFar  ← ⌊´ t1 ⌈ t2
  hit ← (tNear ≤ tFar) ∧ (tFar > 0)
  hit ⟨⟩ tNear
}

# --- Batch ray vs array of AABBs ---

BatchRayAABB ← { 𝕨 RayAABB⟜⋈¨ 𝕩 }

# --- Nearest hit: find minimum t among hits ---

NearestHit ← {
  results ← 𝕩
  hits ← (⊑¨results) / results
  (⌊´ 1⊑¨hits) ⟨⟩ hits
}

# --- BVH flattened node: ⟨childL, childR, minX, minY, minZ, maxX, maxY, maxZ, primStart, primCount, isLeaf⟩ ---

MakeNode ← {
  l‿r‿aabb‿offset‿count‿leaf ← 𝕩
  ⟨l, r, ⊑aabb, 1⊑aabb, 2⊑aabb, 3⊑aabb, 4⊑aabb, 5⊑aabb, offset, count, leaf⟩
}

# --- Stack-based BVH traversal ---

TraverseBVH ← {
  ray‿nodes‿prims‿rootIdx ← 𝕩
  bestT ← ∞ ⋄ bestPrim ← ¯1
  stack ← ⟨ rootIdx ⟩

  {𝕤
    idx ← ⊑stack ⋄ stack ↩ 1↓stack
    node ← idx ⊏ nodes
    isLeaf ← ⊑⌽node

    aabb ← 3↓7↓node         # Hmm, let's use proper extraction
    # Actually: extract fields from flat node
    minX←2⊏node ⋄ minY←3⊏node ⋄ minZ←4⊏node
    maxX←5⊏node ⋄ maxY←6⊏node ⋄ maxZ←7⊏node
    aabb ← ⟨minX, minY, minZ, maxX, maxY, maxZ⟩
    hitt ← (⟨ray○(⊑), ray○(1⊑), aabb⟩) RayAABB

    {𝕤
      ps ← 8⊏node ⋄ pc ← 9⊏node
      i ← 0
      {𝕤
        prim ← (ps+i) ⊏ prims
        hit ← RayTri ray‿prim
        (⊑hit) ⟨⟩ {
          t ← 1⊑hit
          (t < bestT) ⟨⟩ { bestT↩t ⋄ bestPrim↩ps+i }
        }
        i+↩1
      }⁆⍟(i<pc) _inner_
    }⍟isLean ↩

    {𝕤
      stack ↩ stack ∾ ⟨ 1⊏node, ⊏node ⟩
    }⍟(¬isLeaf) ↩

  }⁆⍟(0<≠stack) _loop_

  bestT ⟨⟩ bestPrim
}

# --- Ray-Triangle intersection (Möller-Trumbore) ---

RayTri ← {
  o‿d‿tri ← 𝕩
  v0‿v1‿v2 ← tri
  e1 ← v1 - v0
  e2 ← v2 - v0
  p ← d Cross e2
  det ← e1 Dot p
  ¬(det > 0) ⟨⟩ ⟨0⟩
  invDet ← 1÷det
  T ← o - v0
  u ← (T Dot p) × invDet
  ¬(u≥0)∧(u≤1) ⟨⟩ ⟨0⟩
  q ← T Cross e1
  v ← (d Dot q) × invDet
  ¬(v≥0)∧(u+v≤1) ⟨⟩ ⟨0⟩
  t ← (e2 Dot q) × invDet
  ⟨1, t⟩
}
