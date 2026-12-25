// ============================================================================
// VENGIANCE Math Bridge — Auto-detect SIMD path, fallback to original math.js
// ============================================================================
// Strategy:
//   1. Try loading the SIMD-optimized path (Float32Array, temp-reuse)
//   2. If that fails (older JS engine), fall back to original math.js
// Both exports are identical — consuming code sees no difference.
// ============================================================================

let useSimd = false;
let math;

try {
  math = await import('./math-native-simd.js');
  useSimd = true;
} catch (_e) {
  math = await import('./math.js');
}

const {
  Vec2, Vec3, V, Vec4, Mat3, Mat4, Quat,
  Noise, SDF, Random, Perlin,
  clamp, lerp, mix, smoothstep, noise2D, noise3D, fbm
} = math;

export {
  Vec2, Vec3, V, Vec4, Mat3, Mat4, Quat,
  Noise, SDF, Random, Perlin,
  clamp, lerp, mix, smoothstep, noise2D, noise3D, fbm
};

export { useSimd };
