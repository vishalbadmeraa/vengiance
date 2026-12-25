import * as THREE from 'three';

export const WIND_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform vec3 uWindDirection;
uniform float uWindStrength;
uniform float uWindFrequency;
uniform float uBranchDepth;
uniform float uGustStrength;
uniform float uGustFrequency;
uniform float uLeafFlutter;

vec3 applyWind(vec3 position, float branchDepth, float vertexRandom) {
  float freq = uWindFrequency * (1.0 + branchDepth * 0.5);

  float phase = uTime * freq + position.y * 0.3 + vertexRandom * 6.28318;
  float sway1 = sin(phase) * uWindStrength;
  float sway2 = sin(phase * 1.7 + 0.5) * uWindStrength * 0.3;
  float sway3 = sin(phase * 2.9 + 1.2) * uWindStrength * 0.1;
  float sway = (sway1 + sway2 + sway3) * (1.0 + branchDepth * 0.3);

  float gustPhase = sin(uTime * uGustFrequency * 0.7 + vertexRandom * 10.0);
  float gustBurst = max(0.0, gustPhase);
  float gust = gustBurst * gustBurst * uGustStrength * (1.0 + branchDepth * 0.5);

  float flutterBase = sin(uTime * 5.0 + position.x * 2.0 + position.z * 3.0 + vertexRandom * 20.0);
  float flutterHarmonic = sin(uTime * 7.3 + position.x * -1.5 + position.z * 4.1 + vertexRandom * 13.0);
  float flutter = (flutterBase * 0.7 + flutterHarmonic * 0.3) * uLeafFlutter * step(0.5, branchDepth);

  vec3 windDisp = uWindDirection * (sway + gust) * 0.1;
  windDisp.y += flutter * 0.02;

  float trunkSway1 = sin(uTime * 0.3 + vertexRandom) * 0.005 * uWindStrength;
  float trunkSway2 = sin(uTime * 0.47 + vertexRandom * 2.0) * 0.003 * uWindStrength;
  windDisp.x += trunkSway1 + trunkSway2;

  return position + windDisp;
}
`;

export const WIND_UNIFORMS = {
  uTime: { value: 0.0 },
  uWindDirection: { value: new THREE.Vector3(1, 0, 0.3) },
  uWindStrength: { value: 1.0 },
  uWindFrequency: { value: 0.8 },
  uBranchDepth: { value: 0.0 },
  uGustStrength: { value: 0.3 },
  uGustFrequency: { value: 0.2 },
  uLeafFlutter: { value: 0.5 },
};

export const WIND_PRESETS = {
  calm:   { strength: 0.3, frequency: 0.5, gust: 0.1, flutter: 0.2 },
  breeze: { strength: 0.7, frequency: 0.8, gust: 0.3, flutter: 0.5 },
  windy:  { strength: 1.5, frequency: 1.2, gust: 0.6, flutter: 0.8 },
  storm:  { strength: 3.0, frequency: 2.0, gust: 1.5, flutter: 1.2 },
  gusty:  { strength: 1.0, frequency: 0.6, gust: 1.0, flutter: 0.4 },
};

export function createWindMaterial(baseMaterial, options = {}) {
  const material = baseMaterial.clone();

  const preset = options.preset ? WIND_PRESETS[options.preset] : null;
  const merged = { ...preset, ...options };

  material.uniforms = Object.assign({}, material.uniforms, WIND_UNIFORMS);

  if (merged.strength !== undefined)   material.uniforms.uWindStrength.value = merged.strength;
  if (merged.frequency !== undefined) material.uniforms.uWindFrequency.value = merged.frequency;
  if (merged.gust !== undefined)      material.uniforms.uGustStrength.value = merged.gust;
  if (merged.flutter !== undefined)   material.uniforms.uLeafFlutter.value = merged.flutter;
  if (merged.direction) {
    material.uniforms.uWindDirection.value.copy(merged.direction);
  }

  if (material.vertexShader) {
    material.vertexShader = material.vertexShader.replace(
      'void main() {',
      `void main() {\n${WIND_VERTEX_SHADER}`
    );
    material.vertexShader = material.vertexShader.replace(
      /gl_Position\s*=\s*projectionMatrix\s*\*\s*modelViewMatrix\s*\*\s*vec4\(\s*position/g,
      [
        'float _wRand = fract(sin(position.x * 12.9898) * 43758.5453);',
        'vec3 _wDisp = applyWind(position, aBranchDepth, _wRand);',
        'gl_Position = projectionMatrix * modelViewMatrix * vec4(_wDisp'
      ].join('\n    ')
    );
  }

  return material;
}

export function updateWindUniforms(material, time, windDirection) {
  if (!material || !material.uniforms) return;
  if (!material.uniforms.uTime) return;
  material.uniforms.uTime.value = time;
  if (windDirection) {
    material.uniforms.uWindDirection.value.copy(windDirection.normalize());
  }
}

export function applyPreset(material, presetName) {
  const preset = WIND_PRESETS[presetName];
  if (!preset || !material.uniforms) return;
  material.uniforms.uWindStrength.value = preset.strength;
  material.uniforms.uWindFrequency.value = preset.frequency;
  material.uniforms.uGustStrength.value = preset.gust;
  material.uniforms.uLeafFlutter.value = preset.flutter;
}
