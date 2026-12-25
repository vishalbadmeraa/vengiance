/**
 * VENGIANCE — Realistic Eye Rendering (SDF + Snell's Law Refraction)
 *
 * Pure SDF-based eye model with:
 * - Cornea (convex lens with refractive interface)
 * - Iris + pupil (color, dilation)
 * - Sclera (white with tint, veins)
 * - Snell's law refraction at cornea-air interface
 * - Fresnel reflection at cornea
 * - Subsurface scattering through sclera
 * - Catching light (specular highlight on cornea)
 *
 * All functions composable. No Three.js dependency.
 */

import { V } from './math.js';
import { sdSphere, opUnion, opSubtract } from './sdf.js';

// ─── Default eye parameters (world-space) ───────────────────────────

const DEFAULT_EYE_PARAMS = {
  // Overall
  eyeRadius: 0.12,           // Radius of the eyeball (sclera sphere)
  
  // Cornea (front transparent bulge)
  corneaRadius: 0.08,        // Radius of cornea sphere (smaller = more curved)
  corneaOffset: 0.11,        // How far cornea center is pushed forward from eyeball center
  corneaIOR: 1.376,          // Refractive index of cornea (actual human: ~1.376)
  aqueousIOR: 1.336,         // Refractive index of aqueous humor
  
  // Iris + Pupil
  irisRadius: 0.055,         // Radius of iris disc on cornea plane
  pupilRadius: 0.02,         // Radius of pupil opening
  pupilDilation: 0.5,        // 0 = fully constricted, 1 = fully dilated
  irisColor: [0.3, 0.55, 0.7],  // Default: blue-ish iris
  pupilColor: [0.0, 0.0, 0.0],  // Black pupil
  
  // Sclera (white)
  scleraColor: [0.85, 0.82, 0.78], // Off-white with blood vessels
  scleraVeinColor: [0.6, 0.3, 0.3],
  scleraVeinAmount: 0.3,
  
  // Positioning
  lookDir: [0, 0, 1],        // Direction the eye is looking
  
  // Specular
  specularStrength: 8.0,     // Corneal highlight brightness
};

// ─── Snell's Law ────────────────────────────────────────────────────

/**
 * Compute refraction direction via Snell's law.
 * @param {number[]} i - Incident direction (normalized)
 * @param {number[]} n - Surface normal at hit point (normalized)
 * @param {number} eta - Ratio of indices (n1 / n2)
 * @returns {number[]|null} Refracted direction, or null for total internal reflection
 */
export function snellRefract(i, n, eta) {
  const cosI = -V.dot(n, i);
  const sin2T = eta * eta * (1 - cosI * cosI);
  if (sin2T > 1) return null; // TIR
  const cosT = Math.sqrt(1 - sin2T);
  return V.add(V.sc(i, eta), V.sc(n, eta * cosI - cosT));
}

/**
 * Fresnel reflectance (Schlick approximation).
 * @param {number} cosI - Cosine of incident angle
 * @param {number} eta - Ratio of indices
 * @returns {number} Reflectance [0,1]
 */
export function fresnelReflectance(cosI, eta) {
  const r0 = (eta - 1) / (eta + 1);
  const r0Sq = r0 * r0;
  const t = 1 - Math.abs(cosI);
  const t5 = t * t * t * t * t;
  return r0Sq + (1 - r0Sq) * t5;
}

/**
 * Fresnel reflectance (exact for dielectric).
 */
export function fresnelExact(cosI, ior) {
  const sin2T = (1 / ior) * (1 / ior) * (1 - cosI * cosI);
  if (sin2T >= 1) return 1;
  const cosT = Math.sqrt(1 - sin2T);
  const rS = (cosI - ior * cosT) / (cosI + ior * cosT);
  const rP = (ior * cosI - cosT) / (ior * cosI + cosT);
  return (rS * rS + rP * rP) * 0.5;
}

// ─── Eye SDF ────────────────────────────────────────────────────────

/**
 * Create an SDF function for a realistic eye.
 * @param {object} params - Eye parameters (extends DEFAULT_EYE_PARAMS)
 * @returns {function} sceneSDF(point)
 */
export function createEyeSDF(params = {}) {
  const p = { ...DEFAULT_EYE_PARAMS, ...params };
  const R = p.eyeRadius;
  const cr = p.corneaRadius;
  const co = p.corneaOffset;
  const ir = p.irisRadius;
  const pr = p.pupilRadius * (0.3 + 0.7 * (1 - p.pupilDilation * 0.5));

  return function eyeSDF(pt) {
    // Sclera: large sphere
    const dSclera = V.len(pt) - R;

    // Cornea: smaller sphere pushed forward
    const corneaCenter = V.sc(p.lookDir, co);
    const dCornea = V.len(V.sub(pt, corneaCenter)) - cr;

    // The eye surface is the union of sclera and cornea
    const eyeSurface = opUnion(dSclera, dCornea);

    // Iris plane: slice at cornea depth
    const look = V.nrm(p.lookDir);
    const depth = V.dot(pt, look);
    const irisDepth = co * 0.7;
    const radialDist = V.len(V.sub(pt, V.sc(look, depth)));
    const irisPlane = Math.abs(depth - irisDepth) - 0.002;
    const irisDisc = radialDist - ir;
    const pupilDisc = radialDist - pr;
    const irisRing = Math.max(irisPlane, irisDisc);
    const pupilHole = Math.max(irisPlane, pupilDisc);

    // Subtract pupil from iris, then subtract iris from eye surface
    const iris = opSubtract(irisRing, pupilHole);
    const eyeWithIris = V.len(pt) > R
      ? eyeSurface
      : Math.max(eyeSurface, -iris);

    return eyeWithIris;
  };
}

/**
 * Create an eye material function that returns { albedo, roughness, metallic, emission, ior, transmission, iris, sclera, cornea }.
 */
export function createEyeMaterial(params = {}) {
  const p = { ...DEFAULT_EYE_PARAMS, ...params };
  const look = V.nrm(p.lookDir);
  const co = p.corneaOffset;
  const irisDepth = co * 0.7;

  return function eyeMat(pt) {
    const depth = V.dot(pt, look);
    const radialDist = V.len(V.sub(pt, V.sc(look, depth)));

    // How far from eye center
    const distFromCenter = V.len(pt);

    // Cornea region check
    const corneaCenter = V.sc(look, co);
    const dCornea = V.len(V.sub(pt, corneaCenter)) - p.corneaRadius;

    // Iris region check
    const inIrisZone = radialDist < p.irisRadius && Math.abs(depth - irisDepth) < 0.01;
    const inPupil = radialDist < (p.pupilRadius * (0.3 + 0.7 * (1 - p.pupilDilation * 0.5)));

    // Which zone?
    if (Math.abs(dCornea) < 0.01 && distFromCenter > p.eyeRadius * 0.8) {
      // Cornea (transparent)
      return {
        albedo: [1, 1, 1],
        roughness: 0.0,
        metallic: 0,
        emission: [0, 0, 0],
        ior: p.corneaIOR,
        transmission: 0.95,
        cornea: true,
        sclera: false,
        iris: false,
        specularStrength: p.specularStrength,
      };
    }

    if (inIrisZone) {
      if (inPupil) {
        return {
          albedo: p.pupilColor,
          roughness: 0.05,
          metallic: 0,
          emission: [0, 0, 0],
          ior: 1.0,
          transmission: 0,
          cornea: false,
          sclera: false,
          iris: true,
          pupil: true,
          specularStrength: 0,
        };
      }
      // Iris with texture
      const angle = Math.atan2(
        pt[0] - look[0] * depth,
        pt[2] - look[2] * depth
      );
      // Radial gradient + spoke pattern
      const radialFrac = radialDist / p.irisRadius;
      const spoke = Math.sin(angle * 30 + radialFrac * 10) * 0.08 + 0.92;
      const colorRadial = V.lerp(
        p.irisColor,
        V.sc(p.irisColor, 0.7),
        radialFrac
      );
      const finalColor = V.sc(colorRadial, spoke);
      return {
        albedo: finalColor,
        roughness: 0.2,
        metallic: 0.1,
        emission: [0, 0, 0],
        ior: p.aqueousIOR,
        transmission: 0,
        cornea: false,
        sclera: false,
        iris: true,
        pupil: false,
        specularStrength: 0.3,
      };
    }

    if (distFromCenter < p.eyeRadius * 1.05) {
      // Sclera with vein pattern
      const veinNoise = Math.sin(radialDist * 40) * Math.sin(angle * 12) * 0.5 + 0.5;
      const veinAmount = veinNoise * p.scleraVeinAmount;
      const scleraColor = V.lerp(p.scleraColor, p.scleraVeinColor, veinAmount);
      return {
        albedo: scleraColor,
        roughness: 0.3,
        metallic: 0,
        emission: [0, 0, 0],
        ior: 1.0,
        transmission: 0,
        sssStrength: 0.3,
        sssColor: [0.9, 0.85, 0.8],
        cornea: false,
        sclera: true,
        iris: false,
        specularStrength: 0.5,
      };
    }

    // Fallback
    return {
      albedo: [0.5, 0.5, 0.5],
      roughness: 0.5,
      metallic: 0,
      emission: [0, 0, 0],
      ior: 1.0,
      transmission: 0,
      cornea: false,
      sclera: false,
      iris: false,
      specularStrength: 0,
    };
  };
}

// ─── Refractive Ray Tracing for Eye ──────────────────────────────────

/**
 * Trace a ray through the refractive eye model.
 * Returns color contribution after cornea refraction + iris/sclera hit.
 *
 * @param {number[]} rayOrigin - Ray origin
 * @param {number[]} rayDir - Ray direction (normalized)
 * @param {object} params - Eye parameters
 * @param {function} sceneSDF - Scene SDF for external shadowing
 * @param {number[]} sunDir - Sun direction
 * @returns {{ color: number[], hitDist: number }}
 */
export function traceEyeRay(rayOrigin, rayDir, params = {}, sceneSDF = null, sunDir = [0.6, 0.8, 0.3]) {
  const p = { ...DEFAULT_EYE_PARAMS, ...params };
  const eyeSDF = createEyeSDF(p);
  const eyeMat = createEyeMaterial(p);
  const look = V.nrm(p.lookDir);

  // Ray march to find cornea interface
  let t = 0.01;
  let hit = false;
  let hitPoint = null;
  let normal = null;

  for (let i = 0; i < 100; i++) {
    const pt = V.add(rayOrigin, V.sc(rayDir, t));
    const d = eyeSDF(pt);
    if (d < 0.001) {
      hit = true;
      hitPoint = pt;
      // Finite difference normal
      const e = 0.002;
      const dx = eyeSDF([pt[0] + e, pt[1], pt[2]]) - eyeSDF([pt[0] - e, pt[1], pt[2]]);
      const dy = eyeSDF([pt[0], pt[1] + e, pt[2]]) - eyeSDF([pt[0], pt[1] - e, pt[2]]);
      const dz = eyeSDF([pt[0], pt[1], pt[2] + e]) - eyeSDF([pt[0], pt[1], pt[2] - e]);
      normal = V.nrm([dx, dy, dz]);
      break;
    }
    if (t > 10) break;
    t += Math.max(d, 0.005) * 0.85;
  }

  if (!hit || !normal) {
    return { color: [0, 0, 0], hitDist: Infinity };
  }

  const mat = eyeMat(hitPoint);

  // If cornea: apply refraction
  if (mat.cornea) {
    const cosI = V.dot(normal, V.sc(rayDir, -1));
    const eta = 1.0 / p.corneaIOR; // air -> cornea
    const refracted = snellRefract(rayDir, normal, eta);

    if (refracted) {
      // Ray enters cornea, then hits iris/sclera
      const innerRayO = V.add(hitPoint, V.sc(refracted, 0.002));
      const innerResult = traceEyeRay(innerRayO, refracted, {
        ...p,
        corneaIOR: p.aqueousIOR, // now inside aqueous humor
      }, sceneSDF, sunDir);

      // Fresnel: blend reflection and refraction
      const fresnel = fresnelReflectance(cosI, p.corneaIOR);
      const reflection = V.sc(computeCorneaHighlight(hitPoint, normal, rayDir, sunDir, p), fresnel);
      const transmission = V.sc(innerResult.color, 1 - fresnel);

      return {
        color: V.add(reflection, transmission),
        hitDist: t,
      };
    }

    // TIR: full reflection off cornea
    const refl = V.add(rayDir, V.sc(normal, -2 * V.dot(rayDir, normal)));
    return {
      color: computeCorneaHighlight(hitPoint, normal, refl, sunDir, p),
      hitDist: t,
    };
  }

  // Iris or sclera: compute lighting
  const albedo = mat.albedo || [0.5, 0.5, 0.5];
  const ndotl = V.dot(normal, V.nrm(sunDir));
  const diff = Math.max(0, ndotl) * 0.5 + 0.5;
  const color = V.sc(albedo, diff);

  return { color, hitDist: t };
}

/**
 * Compute bright specular highlight on cornea (catch light).
 */
function computeCorneaHighlight(point, normal, viewDir, sunDir, params) {
  const h = V.nrm(V.add(V.nrm(viewDir), V.nrm(sunDir)));
  const ndoth = Math.max(0, V.dot(normal, h));
  const spec = Math.pow(ndoth, 64) * params.specularStrength || 8.0;
  return V.sc([1, 1, 1], Math.min(1, spec));
}

// ─── Convenience: Full Eye Assembly ─────────────────────────────────

/**
 * Build complete eye SDF + material pair for use in a scene.
 * Returns { sdf: function, mat: function }.
 */
export function buildEye(params = {}) {
  const sdf = createEyeSDF(params);
  const mat = createEyeMaterial(params);
  return { sdf, mat };
}

/**
 * Build a pair of eyes (left + right) at given positions.
 * Returns { sdf: function, mat: function } that evaluates both eyes.
 */
export function buildEyePair(leftPos, rightPos, params = {}) {
  const eyeRight = buildEye({ ...params, lookDir: [0, 0, 1] });
  const eyeLeft = buildEye({ ...params, lookDir: [0, 0, 1] });

  return {
    sdf: (pt) => {
      // Translate world point to eye-local space for each eye
      const pL = V.sub(pt, leftPos);
      const pR = V.sub(pt, rightPos);
      const dL = eyeRight.sdf(pL);
      const dR = eyeLeft.sdf(pR);
      return Math.min(dL, dR);
    },
    mat: (pt) => {
      const pL = V.sub(pt, leftPos);
      const pR = V.sub(pt, rightPos);
      const dL = eyeRight.sdf(pL);
      const dR = eyeLeft.sdf(pR);
      if (dL < dR) return eyeRight.mat(pL);
      return eyeLeft.mat(pR);
    },
  };
}

export default {
  createEyeSDF,
  createEyeMaterial,
  snellRefract,
  fresnelReflectance,
  traceEyeRay,
  buildEye,
  buildEyePair,
  DEFAULT_EYE_PARAMS,
};
