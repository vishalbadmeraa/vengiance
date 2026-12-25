import * as THREE from 'three';

export const LEAF_VERTEX_SHADER = `
// Leaf vertex shader
uniform float uTime;
uniform vec3 uWindDirection;
uniform float uWindStrength;

varying vec2 vUv;
varying vec3 vNormal;
varying vec3 vWorldPosition;
varying float vWindFactor;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  vUv = uv;
  vNormal = normalize(normalMatrix * normal);

  vec3 pos = position;
  float vertexRandom = hash(pos);

  float sway = sin(uTime * 0.8 + pos.y * 0.3 + vertexRandom * 6.28) * uWindStrength;
  float flutter = sin(uTime * 5.0 + pos.x * 2.0 + pos.z * 3.0 + vertexRandom * 20.0) * 0.02;

  pos += uWindDirection * sway * 0.05;
  pos.y += flutter;

  vWindFactor = sway;

  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPosition = worldPos.xyz;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}
`;

export const LEAF_FRAGMENT_SHADER = `
// Leaf fragment shader
uniform sampler2D uDiffuse;
uniform float uAlphaTest;
uniform vec3 uTranslucencyColor;
uniform float uTranslucency;
uniform float uEmissive;
uniform vec3 uColorShift;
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
varying float vWindFactor;

void main() {
  vec4 texColor = texture2D(uDiffuse, vUv);

  if (texColor.a < uAlphaTest) discard;

  vec3 color = texColor.rgb + uColorShift;

  vec3 normal = normalize(vNormal);
  vec3 lightDir = normalize(uLightDirection);

  float NdotL = max(dot(normal, lightDir), 0.0);
  vec3 diffuse = uLightColor * NdotL;

  float NdotL_back = max(dot(-normal, lightDir), 0.0);
  vec3 translucency = uTranslucencyColor * NdotL_back * uTranslucency;

  vec3 ambient = uAmbientColor;
  vec3 finalColor = color * (ambient + diffuse + translucency) + uEmissive * color;

  if (uFogEnabled) {
    float fogDist = length(vWorldPosition - cameraPosition);
    float fogFactor = smoothstep(uFogNear, uFogFar, fogDist);
    finalColor = mix(finalColor, uFogColor, fogFactor);
  }

  gl_FragColor = vec4(finalColor, texColor.a);
}
`;

export function createLeafMaterial(texture, options = {}) {
  const uniforms = createLeafUniforms(texture, options);

  return new THREE.ShaderMaterial({
    uniforms,
    vertexShader: LEAF_VERTEX_SHADER,
    fragmentShader: LEAF_FRAGMENT_SHADER,
    transparent: true,
    alphaTest: options.alphaTest || 0.5,
    side: options.doubleSided !== false ? THREE.DoubleSide : THREE.FrontSide,
    depthWrite: true,
  });
}

export function createLeafUniforms(texture, options = {}) {
  return {
    uDiffuse: { value: texture },
    uAlphaTest: { value: options.alphaTest || 0.5 },
    uTranslucencyColor: { value: new THREE.Color(...(options.translucencyColor || [0.2, 0.8, 0.1])) },
    uTranslucency: { value: options.translucency || 0.3 },
    uEmissive: { value: options.emissive || 0.05 },
    uColorShift: { value: new THREE.Color(...(options.colorShift || [0, 0, 0])) },
    uLightDirection: { value: new THREE.Vector3(1, 1, 0.5).normalize() },
    uLightColor: { value: new THREE.Color(1, 0.98, 0.9) },
    uAmbientColor: { value: new THREE.Color(0.15, 0.15, 0.2) },
    uWindDirection: { value: new THREE.Vector3(1, 0, 0.3) },
    uWindStrength: { value: 1.0 },
    uTime: { value: 0 },
    uFogEnabled: { value: options.fogEnabled !== false },
    uFogColor: { value: new THREE.Color(0.7, 0.8, 0.9) },
    uFogNear: { value: 50 },
    uFogFar: { value: 200 },
  };
}
