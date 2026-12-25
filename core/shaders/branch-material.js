import * as THREE from 'three';

export const BRANCH_VERTEX_SHADER = /* glsl */ `
uniform float uTime;
uniform vec2 uWindDirection;
uniform float uWindStrength;
uniform sampler2D uDisplacementMap;
uniform float uDisplacementScale;
uniform vec2 uTiling;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPosition;
varying vec3 vViewDirection;

void main() {
  vUv = uv * uTiling;

  vec3 displaced = position;
  float disp = texture2D(uDisplacementMap, uv).r * uDisplacementScale;
  displaced += normal * disp;

  float wave = sin(uTime * 1.5 + displaced.x * 0.5 + displaced.z * 0.3);
  displaced.x += uWindDirection.x * wave * uWindStrength * 0.3;
  displaced.z += uWindDirection.y * wave * uWindStrength * 0.3;

  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vWorldPosition = worldPos.xyz;
  vNormal = normalize(normalMatrix * normal);
  vViewDirection = normalize(cameraPosition - worldPos.xyz);

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const BRANCH_FRAGMENT_SHADER = /* glsl */ `
#ifdef USE_NORMAL_MAP
  uniform sampler2D uNormalMap;
  uniform float uNormalScale;
#endif

#ifdef USE_ROUGHNESS_MAP
  uniform sampler2D uRoughnessMap;
#endif

uniform sampler2D uDiffuse;
uniform float uRoughness;
uniform float uMetalness;
uniform vec3 uLightDirection;
uniform vec3 uLightColor;
uniform vec3 uAmbientColor;

uniform bool uFogEnabled;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPosition;
varying vec3 vViewDirection;

const float PI = 3.14159265359;

float fresnelSchlick(float cosTheta, float F0) {
  return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
}

float distributionGGX(vec3 N, vec3 H, float roughness) {
  float a = roughness * roughness;
  float a2 = a * a;
  float NdotH = max(dot(N, H), 0.0);
  float NdotH2 = NdotH * NdotH;
  float denom = NdotH2 * (a2 - 1.0) + 1.0;
  return a2 / (PI * denom * denom);
}

float geometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
  float k = (roughness + 1.0) * (roughness + 1.0) / 8.0;
  float NdotV = max(dot(N, V), 0.0);
  float NdotL = max(dot(N, L), 0.0);
  float ggx1 = NdotV / (NdotV * (1.0 - k) + k);
  float ggx2 = NdotL / (NdotL * (1.0 - k) + k);
  return ggx1 * ggx2;
}

void main() {
  vec4 albedo = texture2D(uDiffuse, vUv);

  vec3 N = normalize(vNormal);
  #ifdef USE_NORMAL_MAP
    vec3 tangent = normalize(dFdx(vWorldPosition));
    vec3 bitangent = normalize(dFdy(vWorldPosition));
    mat3 TBN = mat3(tangent, bitangent, N);
    vec3 normalTex = texture2D(uNormalMap, vUv).rgb * 2.0 - 1.0;
    N = normalize(TBN * (normalTex * vec3(uNormalScale, uNormalScale, 1.0)));
  #endif

  float roughness = uRoughness;
  #ifdef USE_ROUGHNESS_MAP
    roughness = texture2D(uRoughnessMap, vUv).r;
  #endif

  float metalness = uMetalness;

  vec3 V = normalize(vViewDirection);
  vec3 L = normalize(uLightDirection);
  vec3 H = normalize(V + L);

  float NdotL = max(dot(N, L), 0.0);
  float NdotV = max(dot(N, V), 0.0);
  float HdotV = max(dot(H, V), 0.0);

  float NDF = distributionGGX(N, H, roughness);
  float G = geometrySmith(N, V, L, roughness);
  float F = fresnelSchlick(HdotV, mix(0.04, 1.0, metalness));

  vec3 kS = vec3(F);
  vec3 kD = (vec3(1.0) - kS) * (1.0 - metalness);

  vec3 numerator = NDF * G * F;
  float denominator = 4.0 * NdotV * NdotL + 0.001;
  vec3 specular = numerator / denominator;

  vec3 diffuse = kD * albedo.rgb / PI;
  vec3 Lo = (diffuse + specular) * uLightColor * NdotL;

  vec3 ambient = uAmbientColor * albedo.rgb;
  vec3 color = ambient + Lo;

  if (uFogEnabled) {
    float dist = length(vWorldPosition - cameraPosition);
    float fogFactor = clamp((uFogFar - dist) / (uFogFar - uFogNear), 0.0, 1.0);
    color = mix(uFogColor, color, fogFactor);
  }

  gl_FragColor = vec4(color, albedo.a);
}
`;

export function createBranchUniforms(textures, options = {}) {
  const tiling = options.tiling || [1, 3];
  const fogColor = options.fogColor || [0.7, 0.8, 0.9];

  return {
    uTime: { value: 0.0 },
    uWindDirection: { value: new THREE.Vector2(1, 0.5).normalize() },
    uWindStrength: { value: 0.15 },
    uDisplacementMap: { value: textures.displacementMap || null },
    uDisplacementScale: { value: options.displacementScale ?? 0.02 },
    uTiling: { value: new THREE.Vector2(tiling[0], tiling[1]) },
    uDiffuse: { value: textures.diffuseMap },
    uNormalMap: { value: textures.normalMap || null },
    uNormalScale: { value: options.normalScale ?? 1.0 },
    uRoughnessMap: { value: textures.roughnessMap || null },
    uRoughness: { value: options.roughness ?? 0.7 },
    uMetalness: { value: options.metalness ?? 0.0 },
    uLightDirection: { value: new THREE.Vector3(1, 1, 1).normalize() },
    uLightColor: { value: new THREE.Color(1, 0.98, 0.92) },
    uAmbientColor: { value: new THREE.Color(0.15, 0.18, 0.25) },
    uFogEnabled: { value: options.fogEnabled !== false },
    uFogColor: { value: new THREE.Color(fogColor[0], fogColor[1], fogColor[2]) },
    uFogNear: { value: options.fogNear ?? 50 },
    uFogFar: { value: options.fogFar ?? 200 },
  };
}

export function createBranchMaterial(textures, options = {}) {
  const defines = {};

  if (textures.normalMap) defines.USE_NORMAL_MAP = '';
  if (textures.roughnessMap) defines.USE_ROUGHNESS_MAP = '';
  if (textures.displacementMap) defines.USE_DISPLACEMENT = '';

  const uniforms = createBranchUniforms(textures, options);

  return new THREE.ShaderMaterial({
    vertexShader: BRANCH_VERTEX_SHADER,
    fragmentShader: BRANCH_FRAGMENT_SHADER,
    uniforms: THREE.UniformsUtils.clone(uniforms),
    defines,
    side: THREE.DoubleSide,
  });
}
