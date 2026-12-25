// ============================================================================
// VENGIANCE Reality Generation Engine — Sky / Atmosphere System
// ============================================================================
// All math, zero textures. Preetham + Hosek-Wilkie analytic sky model.
// Dependencies: core/math.js (Vec3, Noise)
// ============================================================================

import { Vec3, Noise } from '../core/math.js';

// ────────────────────────────────────────────────────────────────────────────
// Constants
// ────────────────────────────────────────────────────────────────────────────

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const STELLAR_MAG_SCALE = 2.511886; // Pogson's ratio

// CIE 1931 2° standard observer → sRGB conversion matrix
const XYZ_TO_SRGB = [
   3.2406, -1.5372, -0.4986,
  -0.9689,  1.8758,  0.0415,
   0.0557, -0.2040,  1.0570
];

// CIE standard illuminant D65 white point in XYZ
const D65_XYZ = { X: 0.95047, Y: 1.0, Z: 1.08883 };

// Wavelengths for R, G, B channels (nm)
const WAVELENGTHS = [680, 550, 440];

// Rayleigh scattering coefficients at each wavelength
// scattering ∝ 1/λ⁴, normalized at 550nm
const RAYLEIGH_COEF = WAVELENGTHS.map(l => {
  const l550 = l / 550;
  return 1 / (l550 * l550 * l550 * l550);
});

// Mie scattering coefficients (aerosol) ∝ 1/λ²
const MIE_COEF = WAVELENGTHS.map(l => {
  const l550 = l / 550;
  return 1 / (l550 * l550);
});

// Ozone absorption (relative) — strongest in red/orange
const OZONE_ABSORPTION = [0.35, 0.12, 0.85]; // R, G, B — more absorption in R and B

// Preetham 1999 tabulated coefficients for the Perez model
// Each row: [a, b, c, d, e, f] where value = a + b*T + c*θs + d*T² + e*θs² + f*T*θs
// θs is solar zenith angle in radians
const PREETHAM_Y = {
  A: [-0.0193, -0.0258,  0.0342,  0.0294, -0.0182,  0.0   ],
  B: [-0.0665,  0.0435, -0.1155,  0.0085,  0.0200,  0.0   ],
  C: [-0.0017,  0.0023, -0.0045,  0.0041,  0.0064,  0.0   ],
  D: [-0.0313,  0.0318, -0.0538,  0.0095,  0.0215,  0.0   ],
  E: [-0.0172,  0.0282, -0.0317,  0.0070,  0.0280,  0.0   ]
};

const PREETHAM_X = {
  A: [-0.0091, -0.0035, -0.0249, -0.0055, -0.0254,  0.0   ],
  B: [-0.0121, -0.0070, -0.0258, -0.0025, -0.0263,  0.0   ],
  C: [-0.0022, -0.0006, -0.0035, -0.0024, -0.0028,  0.0   ],
  D: [-0.0120, -0.0049, -0.0332, -0.0034, -0.0362,  0.0   ],
  E: [-0.0019, -0.0017, -0.0238, -0.0021, -0.0247,  0.0   ]
};

const PREETHAM_Y_CHROM = {
  A: [-0.0157, -0.0062, -0.0302, -0.0040, -0.0262,  0.0   ],
  B: [-0.0136, -0.0078, -0.0312, -0.0023, -0.0305,  0.0   ],
  C: [-0.0019, -0.0010, -0.0017, -0.0027, -0.0025,  0.0   ],
  D: [-0.0139, -0.0060, -0.0320, -0.0040, -0.0320,  0.0   ],
  E: [-0.0039, -0.0008, -0.0177, -0.0032, -0.0178,  0.0   ]
};

// ────────────────────────────────────────────────────────────────────────────
// Helpers
// ────────────────────────────────────────────────────────────────────────────

function _clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function _saturate(v) {
  return _clamp(v, 0, 1);
}

function _lerp(a, b, t) {
  return a + (b - a) * t;
}

function _fresnelSchlick(cosTheta, f0) {
  return f0 + (1 - f0) * Math.pow(1 - cosTheta, 5);
}

function _pow5(v) {
  const v2 = v * v;
  return v2 * v2 * v;
}

// Evaluate a Perez coefficient at given turbidity (T) and solar zenith (θs)
function _evalPerezCoef(tab, T, theta) {
  return tab[0] + tab[1] * T + tab[2] * theta +
         tab[3] * T * T + tab[4] * theta * theta +
         tab[5] * T * theta;
}

// Extract 5 Perez parameters [A, B, C, D, E] from coefficient tables
function _getPerezParams(tables, T, theta) {
  return [
    _evalPerezCoef(tables.A, T, theta),
    _evalPerezCoef(tables.B, T, theta),
    _evalPerezCoef(tables.C, T, theta),
    _evalPerezCoef(tables.D, T, theta),
    _evalPerezCoef(tables.E, T, theta)
  ];
}

// Perez distribution function: f(θ, γ) = (1 + A*exp(B/cosθ)) * (1 + C*exp(D*γ) + E*cos²γ)
function _perezFunction(theta, gamma, params) {
  const [A, B, C, D, E] = params;
  const cosTheta = Math.cos(theta);
  const cosThetaClamped = Math.max(cosTheta, 0.001);
  const cosGamma = Math.cos(gamma);
  const cos2Gamma = cosGamma * cosGamma;

  const term1 = 1 + A * Math.exp(B / cosThetaClamped);
  const term2 = 1 + C * Math.exp(D * gamma) + E * cos2Gamma;

  return term1 * term2;
}

// Convert xyY to linear sRGB
function _xyYToLinearRGB(x, y, Y) {
  if (y < 1e-8) return new Vec3(0, 0, 0);
  const X = x * Y / y;
  const Z = (1 - x - y) * Y / y;
  const m = XYZ_TO_SRGB;
  return new Vec3(
    m[0] * X + m[1] * Y + m[2] * Z,
    m[3] * X + m[4] * Y + m[5] * Z,
    m[6] * X + m[7] * Y + m[8] * Z
  );
}

// Compute sun zenith angle from direction
function _zenithAngle(dir) {
  return Math.acos(_clamp(dir.y, -1, 1));
}

// Compute angle between two directions
function _angleBetween(a, b) {
  return Math.acos(_clamp(a.dot(b), -1, 1));
}

// Simple tone mapping (uncharted2-inspired)
function _toneMap(color, exposure = 1.0) {
  const x = color.x * exposure;
  const y = color.y * exposure;
  const z = color.z * exposure;
  const a = 2.51;
  const b = 0.03;
  const c = 2.43;
  const d = 0.59;
  const e = 0.14;
  return new Vec3(
    (x * (a * x + b)) / (x * (c * x + d) + e),
    (y * (a * y + b)) / (y * (c * y + d) + e),
    (z * (a * z + b)) / (z * (c * z + d) + e)
  );
}

// ────────────────────────────────────────────────────────────────────────────
// SunLight
// ────────────────────────────────────────────────────────────────────────────

class SunLight {
  constructor(dir = null, color = null, intensity = 1.0) {
    this.direction = dir ? dir.clone().normalize() : new Vec3(0.5, 0.8, 0.3).normalize();
    this.color = color ? color.clone() : new Vec3(1, 0.97, 0.92);
    this.intensity = intensity;
    this.shadowEnabled = true;
    this.shadowMapSize = 2048;
  }

  setDirection(dir) {
    this.direction.copy(dir).normalize();
  }

  setTime(azimuth, elevation) {
    const a = azimuth * DEG2RAD;
    const e = elevation * DEG2RAD;
    this.direction.set(
      Math.cos(e) * Math.sin(a),
      Math.sin(e),
      Math.cos(e) * Math.cos(a)
    ).normalize();
  }

  getLightParams() {
    return {
      direction: this.direction.clone(),
      color: this.color.clone(),
      intensity: this.intensity
    };
  }

  clone() {
    const l = new SunLight(this.direction, this.color, this.intensity);
    l.shadowEnabled = this.shadowEnabled;
    l.shadowMapSize = this.shadowMapSize;
    return l;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// StarField
// ────────────────────────────────────────────────────────────────────────────

class StarField {
  constructor(starCount = 5000, seed = 42) {
    this.starCount = starCount;
    this.stars = [];
    this.twinkleSpeed = 0.5;
    this.twinkleAmount = 0.3;
    this._noise = new Noise(seed + 999);
    if (starCount > 0) this.generate(seed);
  }

  generate(seed) {
    const rng = new (function(s) {
      this._state = typeof s === 'string'
        ? s.split('').reduce((h, c) => { h = (Math.imul(31, h) + c.charCodeAt(0)) | 0; return h; }, 0) >>> 0
        : s >>> 0;
      this.next = function() {
        let t = (this._state += 0x6D2B79F5);
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    })(seed);

    this.stars = [];
    const count = this.starCount;

    for (let i = 0; i < count; i++) {
      // Use Fibonacci sphere algorithm for uniform distribution with Milky Way bias
      const goldenRatio = (1 + Math.sqrt(5)) / 2;
      const theta = 2 * Math.PI * i / goldenRatio;
      const phiFactor = 1 - 2 * i / count;

      // Milky Way bias: warp phi toward galactic plane
      // Galactic plane is roughly at y=0 (in our coordinate system, y is up)
      const milkyWayBias = 0.3;
      const r = rng.next() < milkyWayBias
        ? _clamp(phiFactor + (rng.next() - 0.5) * 0.4, -1, 1)
        : phiFactor;

      const phi = Math.acos(r);
      const x = Math.sin(phi) * Math.cos(theta);
      const y = Math.sin(phi) * Math.sin(theta);
      const z = Math.cos(phi);

      // Star magnitude: power law distribution (more dim stars than bright)
      // Magnitude range: -1 to 8 (brightest to barely visible)
      const mag = -Math.log(1 - rng.next() * 0.995) * 1.5 - 1;
      const clampedMag = _clamp(mag, -1.5, 9);

      // Star color from temperature (B-V color index from -0.4 to 2.0)
      // Hot (blue) to cool (red)
      const tempR = rng.next();
      let color;
      if (tempR < 0.1) {
        color = new Vec3(0.8, 0.85, 1.0); // O-type (hot blue)
      } else if (tempR < 0.25) {
        color = new Vec3(0.9, 0.92, 1.0); // B-type (blue-white)
      } else if (tempR < 0.45) {
        color = new Vec3(1.0, 0.98, 0.95); // A/F-type (white)
      } else if (tempR < 0.65) {
        color = new Vec3(1.0, 0.95, 0.85); // G-type (yellow, like Sun)
      } else if (tempR < 0.8) {
        color = new Vec3(1.0, 0.88, 0.7);  // K-type (orange)
      } else {
        color = new Vec3(1.0, 0.75, 0.5);  // M-type (red)
      }

      // Brightness from magnitude
      const brightness = Math.pow(STELLAR_MAG_SCALE, -clampedMag);
      color.scale(brightness);

      this.stars.push({
        position: new Vec3(x, z, y),
        magnitude: clampedMag,
        color: color,
        baseBrightness: brightness,
        phase: rng.next() * Math.PI * 2
      });
    }
  }

  getStarColor(dir, time) {
    const viewDir = dir.clone().normalize();
    let closest = null;
    let closestDist = Infinity;
    const threshold = 0.005;

    // Find nearest star within angular threshold
    for (let i = 0; i < this.stars.length; i++) {
      const star = this.stars[i];
      const dist = 1 - viewDir.dot(star.position);
      if (dist < closestDist && dist < threshold) {
        closestDist = dist;
        closest = star;
      }
    }

    if (!closest) return null;

    // Twinkle
    const twinkle = 1 - this.twinkleAmount * (
      0.5 + 0.5 * Math.sin(time * this.twinkleSpeed * 2 + closest.phase)
    );

    const brightness = closest.baseBrightness * twinkle;
    if (brightness < 0.001) return null;

    return new Vec3(
      closest.color.x * brightness,
      closest.color.y * brightness,
      closest.color.z * brightness
    );
  }

  renderToMesh(segments = 8) {
    const positions = [];
    const colors = [];
    const sizes = [];

    for (const star of this.stars) {
      const brightness = star.baseBrightness;
      if (brightness < 0.005) continue;
      positions.push(star.position.x, star.position.y, star.position.z);
      colors.push(star.color.x, star.color.y, star.color.z);
      // Size inversely proportional to magnitude
      const size = Math.max(0.5, Math.min(4, 4 * brightness / (brightness + 0.1)));
      sizes.push(size);
    }

    return { positions: new Float32Array(positions), colors: new Float32Array(colors), sizes: new Float32Array(sizes) };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Atmosphere — Preetham / Hosek-Wilkie Sky Model
// ────────────────────────────────────────────────────────────────────────────

class Atmosphere {
  constructor(turbidity = 3, groundAlbedo = 0.1) {
    this.turbidity = _clamp(turbidity, 1, 10);
    this.groundAlbedo = new Vec3(groundAlbedo, groundAlbedo, groundAlbedo);
    this.sunDirection = new Vec3(0, 1, 0);
    this.solarZenith = 0;
    this.solarElevation = Math.PI / 2;
    this.wavelengths = WAVELENGTHS;
    this._cacheValid = false;

    this._zenithY = 0;
    this._zenithX = 0;
    this._zenithYchrom = 0;
    this._yParams = [0, 0, 0, 0, 0];
    this._xParams = [0, 0, 0, 0, 0];
    this._yChromParams = [0, 0, 0, 0, 0];

    this._normalizationY = 1;
    this._normalizationX = 1;
    this._normalizationYchrom = 1;

    this.setSunDirection(this.sunDirection);
  }

  setSunDirection(dir) {
    this.sunDirection.copy(dir).normalize();
    this.solarZenith = _zenithAngle(this.sunDirection);
    this.solarElevation = Math.PI / 2 - this.solarZenith;
    this._cacheValid = false;
  }

  setTurbidity(t) {
    this.turbidity = _clamp(t, 1, 10);
    this._cacheValid = false;
  }

  _computeCoefficients() {
    if (this._cacheValid) return;
    const T = this.turbidity;
    const theta = this.solarZenith;

    // Compute Perez parameters for Y, x, y
    this._yParams = _getPerezParams(PREETHAM_Y, T, theta);
    this._xParams = _getPerezParams(PREETHAM_X, T, theta);
    this._yChromParams = _getPerezParams(PREETHAM_Y_CHROM, T, theta);

    // Compute zenith values
    const T2 = T * T;
    const theta3 = theta * theta * theta;

    // Zenith luminance (cd/m²)
    const chi = (4.0453 * T - 4.9710) * Math.tan(theta) - 0.2155 * T + 2.4192;
    this._zenithY = _clamp(chi, 0, 1e6);

    // Zenith chromaticity x
    this._zenithX = (
      (0.00165 * theta3 - 0.00375 * theta * theta + 0.00209 * theta) / T2 +
      (-0.02903 * theta3 + 0.02977 * theta * theta + 0.00956 * theta + 0.00317) / T +
      (0.11693 * theta3 - 0.21196 * theta * theta + 0.06052 * theta + 0.25886)
    );

    // Zenith chromaticity y
    this._zenithYchrom = (
      (0.00275 * theta3 - 0.00610 * theta * theta + 0.00317 * theta) / T2 +
      (-0.04214 * theta3 + 0.04809 * theta * theta + 0.00586 * theta + 0.00697) / T +
      (0.15346 * theta3 - 0.26756 * theta * theta + 0.06670 * theta + 0.26688)
    );

    // Normalization factors: evaluate Perez function at zenith (θ=0) with angle to sun = θs
    this._normalizationY = _perezFunction(0, theta, this._yParams);
    this._normalizationX = _perezFunction(0, theta, this._xParams);
    this._normalizationYchrom = _perezFunction(0, theta, this._yChromParams);

    this._cacheValid = true;
  }

  getSkyColor(viewDir) {
    this._computeCoefficients();

    const theta = _zenithAngle(viewDir);
    const gamma = _angleBetween(viewDir, this.sunDirection);

    // Compute sky luminance and chromaticity
    const fY = _perezFunction(theta, gamma, this._yParams);
    const Y = this._zenithY * fY / this._normalizationY;

    const fx = _perezFunction(theta, gamma, this._xParams);
    const x = this._zenithX * fx / this._normalizationX;

    const fy = _perezFunction(theta, gamma, this._yChromParams);
    const y = this._zenithYchrom * fy / this._normalizationYchrom;

    // Convert to linear RGB
    const color = _xyYToLinearRGB(x, y, Y);

    // Handle numerical issues near the sun (saturation clamping)
    color.x = isFinite(color.x) ? color.x : 0;
    color.y = isFinite(color.y) ? color.y : 0;
    color.z = isFinite(color.z) ? color.z : 0;

    return color;
  }

  getSunColor() {
    this._computeCoefficients();
    const T = this.turbidity;
    const theta = this.solarZenith;
    const cosTheta = Math.cos(theta);

    // Sun color from Rayleigh + Mie scattering through atmosphere
    // Attenuation increases with turbidity and path length
    const opticalDepth = 1 / Math.max(cosTheta, 0.01);
    const rayleighDepth = 0.0088 * opticalDepth;
    const mieDepth = 0.004 * T * opticalDepth;

    const color = new Vec3(
      Math.exp(-rayleighDepth / RAYLEIGH_COEF[0] - mieDepth / MIE_COEF[0] - OZONE_ABSORPTION[0] * 0.01 * opticalDepth),
      Math.exp(-rayleighDepth / RAYLEIGH_COEF[1] - mieDepth / MIE_COEF[1] - OZONE_ABSORPTION[1] * 0.01 * opticalDepth),
      Math.exp(-rayleighDepth / RAYLEIGH_COEF[2] - mieDepth / MIE_COEF[2] - OZONE_ABSORPTION[2] * 0.01 * opticalDepth)
    );

    // Sun chromacity (warm/white)
    const temp = _clamp(1.0 / (opticalDepth * 0.1 + 0.3), 0.2, 1.0);
    color.x = Math.max(color.x, temp * 0.8);
    color.y = Math.max(color.y, temp * 0.7);
    color.z = Math.max(color.z, temp * 0.5);

    // Scale by intensity
    const intensity = _clamp(1.0 - theta / (Math.PI * 0.45), 0, 1);
    color.x *= intensity * 50;
    color.y *= intensity * 50;
    color.z *= intensity * 50;

    return _saturateVec3(color);
  }

  getHorizonColor() {
    return this.getSkyColor(new Vec3(0, 0.01, 1));
  }

  getZenithColor() {
    return this.getSkyColor(new Vec3(0, 1, 0));
  }

  getSunPosition(azimuth, elevation) {
    const a = azimuth * DEG2RAD;
    const e = elevation * DEG2RAD;
    return new Vec3(
      Math.cos(e) * Math.sin(a),
      Math.sin(e),
      Math.cos(e) * Math.cos(a)
    );
  }

  computeSunlight(zenithAngle) {
    const theta = _clamp(zenithAngle, 0, Math.PI * 0.49);
    const cosTheta = Math.cos(theta);
    const T = this.turbidity;

    // Preetham irradiance model
    // Direct solar irradiance
    const am = 1 / (cosTheta + 0.15 * Math.pow(93.885 - theta * RAD2DEG, -1.253));
    const tauR = 0.10806 * Math.pow(0.55, 0.84) * (1 + 0.0349 * am - 0.000337 * am * am);
    const tauA = 0.1 * Math.pow(0.55, 0.3) * am;
    const tauO = 0.045 * am;
    const tauG = 0.005 * am;
    const tauW = 0.005 * am;

    const opticalDepth = tauR + tauA + tauO + tauG + tauW;
    const direct = new Vec3(
      Math.exp(-opticalDepth * RAYLEIGH_COEF[0]) * Math.exp(-opticalDepth * MIE_COEF[0]),
      Math.exp(-opticalDepth * RAYLEIGH_COEF[1]) * Math.exp(-opticalDepth * MIE_COEF[1]),
      Math.exp(-opticalDepth * RAYLEIGH_COEF[2]) * Math.exp(-opticalDepth * MIE_COEF[2])
    );

    // Diffuse (skylight) — higher when turbidity is high
    const diffuseFactor = T * 0.02 + 0.05;
    const diffuse = new Vec3(diffuseFactor, diffuseFactor * 0.8, diffuseFactor * 1.2);

    // Ambient (bounced light) — ground albedo dependent
    const ambientFactor = 0.01 * (1 + this.groundAlbedo.x);
    const ambient = new Vec3(ambientFactor, ambientFactor * 0.9, ambientFactor * 1.1);

    return { direct, diffuse, ambient };
  }

  sampleSky(cameraDir, sampleCount = 16) {
    const dir = cameraDir.clone().normalize();
    let color = new Vec3(0, 0, 0);

    // Multi-sample with jitter around the camera direction
    for (let i = 0; i < sampleCount; i++) {
      const phi = Math.random() * Math.PI * 2;
      const cosAngle = Math.random() * 0.02; // Small cone around view
      const sinAngle = Math.sqrt(1 - cosAngle * cosAngle);

      const sampleDir = new Vec3(
        dir.x * cosAngle + (dir.y * sinAngle * Math.cos(phi) - dir.z * sinAngle * Math.sin(phi)) * (1 - cosAngle),
        dir.y * cosAngle + dir.z * sinAngle * Math.cos(phi) + dir.x * sinAngle * Math.sin(phi) * (1 - cosAngle),
        dir.z * cosAngle + dir.x * sinAngle * Math.cos(phi) - dir.y * sinAngle * Math.sin(phi) * (1 - cosAngle)
      ).normalize();

      color.add(this.getSkyColor(sampleDir));
    }

    color.scale(1 / sampleCount);
    return color;
  }
}

function _saturateVec3(v) {
  v.x = _saturate(v.x);
  v.y = _saturate(v.y);
  v.z = _saturate(v.z);
  return v;
}

// ────────────────────────────────────────────────────────────────────────────
// CloudLayer — Procedural Volumetric Clouds
// ────────────────────────────────────────────────────────────────────────────

class CloudLayer {
  constructor(options = {}) {
    this.coverage = options.coverage !== undefined ? _clamp(options.coverage, 0, 1) : 0.5;
    this.density = options.density !== undefined ? _clamp(options.density, 0, 1) : 0.8;
    this.thickness = options.thickness || 500;
    this.height = options.height || 2000;
    this.scale = options.scale || 10000;
    this.windSpeed = options.windSpeed ? new Vec3(options.windSpeed.x || 0, 0, options.windSpeed.y || 0) : new Vec3(0.5, 0, 0);
    this.time = 0;
    this.seed = options.seed || 42;

    this.colors = {
      top: options.colorTop ? options.colorTop.clone() : new Vec3(1, 1, 1),
      bottom: options.colorBottom ? options.colorBottom.clone() : new Vec3(0.3, 0.3, 0.35),
      mid: options.colorMid ? options.colorMid.clone() : new Vec3(0.7, 0.7, 0.75)
    };

    this._noise = new Noise(this.seed);
    this._weatherNoise = new Noise(this.seed + 100);

    // Cloud map cache
    this._cloudMap = null;
    this._cloudMapWidth = 0;
    this._cloudMapHeight = 0;
  }

  setCoverage(c) {
    this.coverage = _clamp(c, 0, 1);
  }

  setDensity(d) {
    this.density = _clamp(d, 0, 1);
  }

  setWind(speed, direction) {
    const a = direction * DEG2RAD;
    this.windSpeed.set(
      speed * Math.sin(a),
      0,
      speed * Math.cos(a)
    );
  }

  _sampleWeatherMap(x, y) {
    // Large-scale weather noise for coverage patterns
    return this._weatherNoise.domainWarp2D(x * 0.3, y * 0.3, 5);
  }

  getCloudDensityAt(position) {
    const p = position;
    const s = this.scale;

    // Domain warp for organic shapes
    const warpX = this._noise.simplex2(p.x / s + 10.3, p.z / s + 20.7) * 0.3;
    const warpZ = this._noise.simplex2(p.x / s - 5.1, p.z / s + 15.9) * 0.3;

    const nx = (p.x + this.windSpeed.x * this.time) / s + warpX;
    const nz = (p.z + this.windSpeed.z * this.time) / s + warpZ;

    // FBM noise for cloud density
    let density = this._noise.fbm(nx, nz, 5, 2.1, 0.5);

    // Add detail with domain warp
    const detail = this._noise.domainWarp2D(nx * 2, nz * 2, 3) * 0.3;
    density += detail;

    // Weather map for coverage masking
    const weather = this._sampleWeatherMap(
      (p.x + this.windSpeed.x * this.time) / (s * 3),
      (p.z + this.windSpeed.z * this.time) / (s * 3)
    );

    // Remap density based on coverage
    const coverageThreshold = 1 - this.coverage;
    const remapped = (density - coverageThreshold) / (1 - coverageThreshold);
    const cloudDensity = _clamp(remapped * weather, 0, 1);

    // Apply density multiplier
    return cloudDensity * this.density;
  }

  getCloudColorAt(position, lightDir) {
    const density = this.getCloudDensityAt(position);
    if (density < 0.01) return new Vec3(0, 0, 0);

    // Height-based color blending
    const p = position;
    const heightFraction = ((p.y - this.height) / this.thickness);

    // Bottom color → mid → top
    let baseColor;
    if (heightFraction < 0.3) {
      const t = heightFraction / 0.3;
      baseColor = new Vec3().copy(this.colors.bottom).lerp(this.colors.mid, t);
    } else if (heightFraction < 0.7) {
      const t = (heightFraction - 0.3) / 0.4;
      baseColor = new Vec3().copy(this.colors.mid).lerp(this.colors.top, t);
    } else {
      baseColor = this.colors.top.clone();
    }

    // Forward scattering (lit side)
    const normal = new Vec3(0, 1, 0);
    const NdotL = normal.dot(lightDir);
    const litAmount = Math.max(0, NdotL) * density;

    // Simple forward scattering
    const scattering = 0.5 + 0.5 * Math.pow(Math.max(0, NdotL), 2);

    // Silver lining (edge glow)
    const viewDir = new Vec3(0, 1, 0);
    const halfDir = new Vec3().copy(lightDir).add(viewDir).normalize();
    const edgeGlow = Math.pow(Math.max(0, normal.dot(halfDir)), 8);

    // Ambient from underside
    const ambient = (1 - heightFraction) * 0.3;

    // Composite
    const light = Math.max(ambient, litAmount * scattering * 0.8 + edgeGlow * 0.2);
    return new Vec3(
      baseColor.x * light,
      baseColor.y * light,
      baseColor.z * light
    ).scale(density);
  }

  generateCloudMap(width, height, resolution = 1) {
    const w = Math.floor(width / resolution);
    const h = Math.floor(height / resolution);
    const data = new Float32Array(w * h);
    const halfW = w / 2;
    const halfH = h / 2;
    const s = this.scale;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const wx = (x - halfW) * resolution + this.windSpeed.x * this.time;
        const wz = (y - halfH) * resolution + this.windSpeed.z * this.time;

        const warpX = this._noise.simplex2(wx / s + 10.3, wz / s + 20.7) * 0.3;
        const warpZ = this._noise.simplex2(wx / s - 5.1, wz / s + 15.9) * 0.3;
        const nx = wx / s + warpX;
        const nz = wz / s + warpZ;

        let density = this._noise.fbm(nx, nz, 5, 2.1, 0.5);
        const detail = this._noise.domainWarp2D(nx * 2, nz * 2, 3) * 0.3;
        density += detail;

        const weather = this._sampleWeatherMap(wx / (s * 3), wz / (s * 3));
        const coverageThreshold = 1 - this.coverage;
        const remapped = (density - coverageThreshold) / (1 - coverageThreshold);
        data[y * w + x] = _clamp(remapped * weather, 0, 1) * this.density;
      }
    }

    this._cloudMap = data;
    this._cloudMapWidth = w;
    this._cloudMapHeight = h;
    return data;
  }

  update(dt) {
    this.time += dt;
  }

  renderToMesh(segments = 32, bounds = 50000) {
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const vertsPerRow = segments + 1;

    // Create a hemispherical dome mesh
    for (let y = 0; y <= segments; y++) {
      const v = y / segments;
      const theta = v * Math.PI * 0.5;

      for (let x = 0; x <= segments; x++) {
        const u = x / segments;
        const phi = u * Math.PI * 2;

        const nx = Math.sin(theta) * Math.cos(phi);
        const ny = Math.cos(theta);
        const nz = Math.sin(theta) * Math.sin(phi);

        const worldPos = new Vec3(nx, ny, nz).scale(bounds);
        worldPos.y += this.height;

        // Sample cloud density at this point
        const density = this.getCloudDensityAt(worldPos);

        // Generate color from cloud density
        const lightDir = new Vec3(0.5, 0.8, 0.3).normalize();
        const color = this.getCloudColorAt(worldPos, lightDir);

        const radius = bounds * (1 + density * this.thickness * 0.002);
        positions.push(nx * radius, ny * radius + this.height, nz * radius);
        normals.push(nx, ny, nz);
        uvs.push(u, v);

        // Store color as packed vertex attribute (3 floats)
        positions.push(color.x, color.y, color.z); // appended per-vertex
        // We'll store the color in a separate array
      }
    }

    // Actually, let's store colors separately
    // Re-do properly
    const posArr = [];
    const normArr = [];
    const uvArr = [];
    const colArr = [];
    const idxArr = [];

    for (let y = 0; y <= segments; y++) {
      for (let x = 0; x <= segments; x++) {
        const u = x / segments;
        const v = y / segments;
        const theta = v * Math.PI * 0.5;
        const phi = u * Math.PI * 2;

        const nx = Math.sin(theta) * Math.cos(phi);
        const ny = Math.cos(theta);
        const nz = Math.sin(theta) * Math.sin(phi);

        const density = y === 0 ? 0 : this.getCloudDensityAt(
          new Vec3(nx, ny, nz).scale(bounds).add(new Vec3(0, this.height, 0))
        );

        const lightDir = new Vec3(0.5, 0.8, 0.3).normalize();
        const color = y === 0
          ? new Vec3(0, 0, 0)
          : this.getCloudColorAt(
              new Vec3(nx, ny, nz).scale(bounds).add(new Vec3(0, this.height, 0)),
              lightDir
            );

        const offset = 1 + density * this.thickness * 0.001;
        posArr.push(nx * bounds * offset, ny * bounds * offset + this.height, nz * bounds * offset);
        normArr.push(nx, ny, nz);
        uvArr.push(u, v);
        colArr.push(color.x, color.y, color.z);
      }
    }

    for (let y = 0; y < segments; y++) {
      for (let x = 0; x < segments; x++) {
        const a = y * vertsPerRow + x;
        const b = a + 1;
        const c = (y + 1) * vertsPerRow + x;
        const d = c + 1;
        idxArr.push(a, b, c);
        idxArr.push(b, d, c);
      }
    }

    return {
      positions: new Float32Array(posArr),
      normals: new Float32Array(normArr),
      uvs: new Float32Array(uvArr),
      colors: new Float32Array(colArr),
      indices: new Uint16Array(idxArr)
    };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// SkyDome — Complete Sky System
// ────────────────────────────────────────────────────────────────────────────

class SkyDome {
  constructor(options = {}) {
    this.atmosphere = new Atmosphere(
      options.turbidity !== undefined ? options.turbidity : 3,
      options.groundAlbedo !== undefined ? options.groundAlbedo : 0.1
    );

    this.clouds = new CloudLayer({
      coverage: options.cloudCoverage !== undefined ? options.cloudCoverage : 0.5,
      density: options.cloudDensity !== undefined ? options.cloudDensity : 0.8,
      thickness: options.cloudThickness || 500,
      height: options.cloudHeight || 2000,
      scale: options.cloudScale || 10000,
      windSpeed: options.windSpeed || { x: 0.5, y: 0 },
      seed: options.seed || 42
    });

    this.stars = new StarField(
      options.starCount || 5000,
      (options.seed || 42) + 1
    );

    this.sun = new SunLight(
      null,
      null,
      options.sunIntensity !== undefined ? options.sunIntensity : 1.0
    );

    this.moon = options.moon !== undefined ? options.moon : false;
    this.moonPhase = options.moonPhase || 0;

    // Day/night cycle
    this.timeOfDay = options.timeOfDay || 12; // 0-24 hours
    this.latitude = options.latitude || 0;
    this.longitude = options.longitude || 0;
    this.dayOfYear = options.dayOfYear || 172; // June 21

    // Colors
    this.horizonColor = options.horizonColor
      ? options.horizonColor.clone()
      : new Vec3(0.85, 0.65, 0.4);
    this.zenithColor = options.zenithColor
      ? options.zenithColor.clone()
      : new Vec3(0.1, 0.15, 0.6);
    this.nightHorizonColor = new Vec3(0.05, 0.05, 0.1);
    this.nightZenithColor = new Vec3(0.0, 0.0, 0.02);

    // Moon directional light approximation
    this.moonDirection = new Vec3(0, 1, 0);
    this.moonColor = new Vec3(0.4, 0.45, 0.6);
    this.moonIntensity = 0.02;

    this._needsUpdate = true;
    this._cachedSunDir = new Vec3(0, 1, 0);

    if (options.sunDirection) {
      this.setSunPositionFromDir(options.sunDirection);
    } else {
      this.setSunPosition(this._calcSunAzimuth(this.timeOfDay), this._calcSunElevation(this.timeOfDay));
    }
  }

  _calcSunAzimuth(time) {
    const hourAngle = (time - 12) * 15 * DEG2RAD;
    const declination = 23.44 * DEG2RAD * Math.sin(2 * Math.PI * (this.dayOfYear - 81) / 365);
    const lat = this.latitude * DEG2RAD;
    const alt = Math.asin(
      Math.sin(lat) * Math.sin(declination) +
      Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle)
    );
    const az = Math.atan2(
      -Math.sin(hourAngle),
      Math.cos(lat) * Math.tan(declination) - Math.sin(lat) * Math.cos(hourAngle)
    );
    return (az * RAD2DEG + 180) % 360;
  }

  _calcSunElevation(time) {
    const hourAngle = (time - 12) * 15 * DEG2RAD;
    const declination = 23.44 * DEG2RAD * Math.sin(2 * Math.PI * (this.dayOfYear - 81) / 365);
    const lat = this.latitude * DEG2RAD;
    const alt = Math.asin(
      Math.sin(lat) * Math.sin(declination) +
      Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle)
    );
    return alt * RAD2DEG;
  }

  setTime(t) {
    this.timeOfDay = ((t % 24) + 24) % 24;
    const azimuth = this._calcSunAzimuth(this.timeOfDay);
    const elevation = this._calcSunElevation(this.timeOfDay);
    this.setSunPosition(azimuth, elevation);

    // Adjust cloud colors based on time
    const nightFactor = _clamp(1 - Math.max(0, elevation) / 20, 0, 1);
    const sunsetFactor = _clamp(1 - Math.abs(elevation + 5) / 15, 0, 1);

    if (nightFactor > 0.5) {
      // Night — dark clouds with moonlight
      const moonPhaseBrightness = 1 - Math.abs(this.moonPhase - 0.5) * 2;
      const moonLight = nightFactor * moonPhaseBrightness * 0.3;
      this.clouds.colors.top.set(
        _lerp(0.1, 0.3, moonLight),
        _lerp(0.1, 0.28, moonLight),
        _lerp(0.15, 0.35, moonLight)
      );
      this.clouds.colors.mid.set(
        _lerp(0.05, 0.15, moonLight),
        _lerp(0.05, 0.14, moonLight),
        _lerp(0.08, 0.18, moonLight)
      );
      this.clouds.colors.bottom.set(0.02, 0.02, 0.03);
    } else if (sunsetFactor > 0.3) {
      // Sunset/sunrise — warm colors
      const t = sunsetFactor;
      this.clouds.colors.top.set(
        _lerp(1.0, 0.8, t),
        _lerp(0.7, 0.4, t),
        _lerp(0.5, 0.2, t)
      );
      this.clouds.colors.mid.set(
        _lerp(0.9, 0.6, t),
        _lerp(0.5, 0.3, t),
        _lerp(0.3, 0.15, t)
      );
      this.clouds.colors.bottom.set(
        _lerp(0.4, 0.2, t),
        _lerp(0.2, 0.1, t),
        _lerp(0.15, 0.05, t)
      );
    } else {
      // Day — white clouds
      this.clouds.colors.top.set(1, 1, 1);
      this.clouds.colors.mid.set(0.7, 0.7, 0.75);
      this.clouds.colors.bottom.set(0.3, 0.3, 0.35);
    }

    this._needsUpdate = true;
  }

  setSunPosition(azimuthDeg, elevationDeg) {
    const a = azimuthDeg * DEG2RAD;
    const e = elevationDeg * DEG2RAD;
    const dir = new Vec3(
      Math.cos(e) * Math.sin(a),
      Math.sin(e),
      Math.cos(e) * Math.cos(a)
    ).normalize();
    this.setSunPositionFromDir(dir);
  }

  setSunPositionFromDir(dir) {
    this._cachedSunDir.copy(dir).normalize();
    this.atmosphere.setSunDirection(this._cachedSunDir);
    this.sun.setDirection(this._cachedSunDir);

    // Adjust sun color based on elevation
    const elevation = Math.asin(_clamp(this._cachedSunDir.y, -1, 1)) * RAD2DEG;

    if (elevation > 10) {
      // Daytime — bright white/yellow
      this.sun.color.set(1, 0.97, 0.92);
      this.sun.intensity = _clamp(elevation / 45, 0.3, 1.0);
    } else if (elevation > -5) {
      // Sunset — warm orange/red
      const t = (elevation + 5) / 15;
      this.sun.color.set(
        _lerp(1.0, 1.0, t),
        _lerp(0.3, 0.97, t),
        _lerp(0.05, 0.92, t)
      );
      this.sun.intensity = _lerp(0.1, 0.8, t);
    } else {
      // Night — no sun
      this.sun.intensity = 0;
      this.sun.color.set(0, 0, 0);
    }

    this._needsUpdate = true;
  }

  getSkyColor(dir) {
    const viewDir = dir.clone().normalize();
    const isNight = this.sun.intensity < 0.01;

    // Atmosphere sky color
    let skyColor = this.atmosphere.getSkyColor(viewDir);

    // Star contribution (night)
    if (viewDir.y > -0.1) {
      const starColor = this.stars.getStarColor(viewDir, this.timeOfDay * 3600);
      if (starColor) {
        const starVisibility = isNight ? 1.0 : _clamp(1 - this.sun.intensity * 2, 0, 1);
        skyColor.add(starColor.clone().scale(starVisibility));
      }
    }

    // Cloud contribution
    const cloudPos = new Vec3(
      viewDir.x * 10000,
      viewDir.y * 10000 + this.clouds.height,
      viewDir.z * 10000
    );

    const cloudDensity = this.clouds.getCloudDensityAt(cloudPos);
    if (cloudDensity > 0.01) {
      const cloudColor = this.clouds.getCloudColorAt(cloudPos, this._cachedSunDir);
      // Alpha blend clouds over sky
      const alpha = cloudDensity * 0.8;
      skyColor.x = skyColor.x * (1 - alpha) + cloudColor.x * alpha;
      skyColor.y = skyColor.y * (1 - alpha) + cloudColor.y * alpha;
      skyColor.z = skyColor.z * (1 - alpha) + cloudColor.z * alpha;
    }

    return skyColor;
  }

  sampleEnvironment(dir) {
    const color = this.getSkyColor(dir);
    // Tone map for environment map usage
    return _toneMap(color, 1.0);
  }

  getSunlight() {
    return {
      direction: this._cachedSunDir.clone(),
      color: this.sun.color.clone(),
      intensity: this.sun.intensity
    };
  }

  update(dt) {
    this.clouds.update(dt);

    // Update star twinkle
    this.stars.twinkleSpeed = 0.5 + 0.2 * Math.sin(this.timeOfDay * 0.1);
  }

  getEnvironmentMap(samples = 64) {
    const irradiance = [];
    const specular = [];

    // Sample upper hemisphere for irradiance
    for (let i = 0; i < samples; i++) {
      const phi = Math.random() * Math.PI * 2;
      const cosTheta = Math.random();
      const theta = Math.acos(cosTheta);
      const dir = new Vec3(
        Math.sin(theta) * Math.cos(phi),
        cosTheta,
        Math.sin(theta) * Math.sin(phi)
      );
      const color = this.getSkyColor(dir);
      irradiance.push(color);
    }

    // Specular: sample in reflection dominant directions
    for (let i = 0; i < samples; i++) {
      const roughness = Math.random();
      const phi = Math.random() * Math.PI * 2;
      const cosTheta = Math.pow(Math.random(), 1 / (1 + roughness * 10));
      const theta = Math.acos(cosTheta);
      const dir = new Vec3(
        Math.sin(theta) * Math.cos(phi),
        cosTheta,
        Math.sin(theta) * Math.sin(phi)
      );
      const color = this.getSkyColor(dir);
      specular.push(color);
    }

    return { irradiance, specular };
  }

  toJSON() {
    return {
      timeOfDay: this.timeOfDay,
      latitude: this.latitude,
      longitude: this.longitude,
      dayOfYear: this.dayOfYear,
      turbidity: this.atmosphere.turbidity,
      groundAlbedo: this.atmosphere.groundAlbedo.x,
      cloudCoverage: this.clouds.coverage,
      cloudDensity: this.clouds.density,
      cloudThickness: this.clouds.thickness,
      cloudHeight: this.clouds.height,
      cloudScale: this.clouds.scale,
      windSpeed: { x: this.clouds.windSpeed.x, y: this.clouds.windSpeed.z },
      starCount: this.stars.starCount,
      sunIntensity: this.sun.intensity,
      moon: this.moon,
      moonPhase: this.moonPhase
    };
  }

  fromJSON(json) {
    if (json.timeOfDay !== undefined) this.timeOfDay = json.timeOfDay;
    if (json.latitude !== undefined) this.latitude = json.latitude;
    if (json.longitude !== undefined) this.longitude = json.longitude;
    if (json.dayOfYear !== undefined) this.dayOfYear = json.dayOfYear;
    if (json.turbidity !== undefined) this.atmosphere.setTurbidity(json.turbidity);
    if (json.groundAlbedo !== undefined) this.atmosphere.groundAlbedo.set(json.groundAlbedo, json.groundAlbedo, json.groundAlbedo);
    if (json.cloudCoverage !== undefined) this.clouds.setCoverage(json.cloudCoverage);
    if (json.cloudDensity !== undefined) this.clouds.setDensity(json.cloudDensity);
    if (json.cloudThickness !== undefined) this.clouds.thickness = json.cloudThickness;
    if (json.cloudHeight !== undefined) this.clouds.height = json.cloudHeight;
    if (json.cloudScale !== undefined) this.clouds.scale = json.cloudScale;
    if (json.windSpeed !== undefined) this.clouds.setWind(json.windSpeed.x, json.windSpeed.y);
    if (json.starCount !== undefined) { this.stars = new StarField(json.starCount, (json.seed || 42) + 1); }
    if (json.sunIntensity !== undefined) this.sun.intensity = json.sunIntensity;
    if (json.moon !== undefined) this.moon = json.moon;
    if (json.moonPhase !== undefined) this.moonPhase = json.moonPhase;

    this.setSunPosition(this._calcSunAzimuth(this.timeOfDay), this._calcSunElevation(this.timeOfDay));

    return this;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Exports
// ────────────────────────────────────────────────────────────────────────────

export { SkyDome, Atmosphere, CloudLayer, StarField, SunLight };
