# =============================================================================
# math_functions.bqn — Array-Oriented Math Kernels
# Part of the Vritta BQN/APL Array Math System
# =============================================================================
# Matrix operations, vector operations, quaternion operations
# =============================================================================

# --- Matrix Operations ---

# Matrix multiply: (m×n) × (n×p) → (m×p)
# Uses inner product: sum of element-wise products along inner dimension
MatMul ← +˝∘×⎉1‿∞

# Matrix transpose: swap axes
MatTranspose ← ⍉

# 3x3 matrix determinant (Leibniz formula)
MatDet3 ← {
  a‿b‿c‿d‿e‿f‿g‿h‿i ← ⥊𝕩
  a×(e×i - f×h) - b×(d×i - f×g) + c×(d×h - e×g)
}

# 3x3 matrix inverse via cofactors
MatInv3 ← {
  a‿b‿c‿d‿e‿f‿g‿h‿i ← ⥊𝕩
  det ← a×(e×i - f×h) - b×(d×i - f×g) + c×(d×h - e×g)
  cof ← ⟨
    e×i - f×h, f×g - d×i, d×h - e×g
    c×h - b×i, a×i - c×g, b×g - a×h
    b×f - c×e, c×d - a×f, a×e - b×d
  ⟩
  (⍉ 3‿3⥊cof) ÷ det
}

# Identity matrix NxN
Identity ← { =⌜˜↕𝕩 }

# --- Vector Operations ---

# Dot product: sum of element-wise products
Dot ← +´∘×

# Cross product (3D)
Cross ← {
  a1‿a2‿a3 ← 𝕨 ⋄ b1‿b2‿b3 ← 𝕩
  ⟨ a2×b3 - a3×b2, a3×b1 - a1×b3, a1×b2 - a2×b1 ⟩
}

# Vector magnitude
Mag ← √+´∘(×˜)

# Normalize to unit vector
Normalize ← { 𝕩 ÷ Mag 𝕩 }

# Linear interpolation: a + t×(b-a)
Lerp ← { a + t × b - a }

# Vector lerp (element-wise)
VecLerp ← { (⊑𝕨) + (⊑𝕩) × (1⊑𝕩) - ⊑𝕨 }

# Euclidean distance between two points
Dist ← { √+´ (×˜)¨ 𝕨 - 𝕩 }

# --- Quaternion Operations ---

# Format: ⟨w, x, y, z⟩

# Quaternion multiplication
QuatMul ← {
  w1‿x1‿y1‿z1 ← 𝕨
  w2‿x2‿y2‿z2 ← 𝕩
  ⟨
    w1×w2 - x1×x2 - y1×y2 - z1×z2
    w1×x2 + x1×w2 + y1×z2 - z1×y2
    w1×y2 - x1×z2 + y1×w2 + z1×x2
    w1×z2 + x1×y2 - y1×x2 + z1×w2
  ⟩
}

# Quaternion conjugate: negate vector part
QuatConj ← { ⟨ ⊑𝕩, -1⊑𝕩, -2⊑𝕩, -3⊑𝕩 ⟩ }

# Quaternion magnitude
QuatMag ← √+´∘(×˜)

# Quaternion normalize
QuatNorm ← { 𝕩 ÷ QuatMag 𝕩 }

# Rotate vector v by quaternion q: v' = q × v × q* 
QuatRotate ← {
  q‿v ← 𝕩
  vq ← ⟨0, ⊑v, 1⊑v, 2⊑v⟩
  qc ← QuatConj q
  1↓ q QuatMul (vq QuatMul qc)
}

# Quaternion to 3x3 rotation matrix
QuatToMat3 ← {
  w‿x‿y‿z ← 𝕩
  xx←x×x ⋄ xy←x×y ⋄ xz←x×z
  yy←y×y ⋄ yz←y×z ⋄ zz←z×z
  wx←w×x ⋄ wy←w×y ⋄ wz←w×z
  ⟨
    ⟨ 1-2×(yy+zz), 2×(xy-wz),   2×(xz+wy)   ⟩
    ⟨ 2×(xy+wz),   1-2×(xx+zz), 2×(yz-wx)   ⟩
    ⟨ 2×(xz-wy),   2×(yz+wx),   1-2×(xx+yy) ⟩
  ⟩
}

# --- Batch Operations ---

# Outer product of two vectors
Outer ← ×⌜˜

# Gram matrix: X × X^T
Gram ← { 𝕨 (+˝∘×⎉1‿∞) ⍉𝕩 }

# Pairwise distance matrix
PDist ← { 𝕨 { √+´(×˜𝕨-𝕩) }⌜ 𝕩 }
