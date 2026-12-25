// God Rays — radial blur from sun position
export const GodRaysShader = {
  vertexShader: `#version 300 es
precision highp float;
in vec2 position;
out vec2 vUv;
void main(){
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`,
  fragmentShader: `#version 300 es
precision highp float;
uniform sampler2D tDiffuse;
uniform vec2 uSunPosition;
uniform float uIntensity;
uniform float uDecay;
uniform float uDensity;
uniform float uWeight;
in vec2 vUv;
out vec4 fragColor;

void main(){
  vec2 delta = vUv - uSunPosition;
  vec2 step = delta * uDensity / 64.0;
  vec2 uv = vUv;
  vec4 color = vec4(0.0);
  float illuminationDecay = 1.0;
  for(int i = 0; i < 64; i++){
    uv -= step;
    vec4 sample = texture(tDiffuse, uv);
    sample *= illuminationDecay * uWeight;
    color += sample;
    illuminationDecay *= uDecay;
  }
  color *= uIntensity;
  fragColor = vec4(color.rgb, 1.0);
}`,
  defaults(){
    return {
      uSunPosition: [0.5, 0.5],
      uIntensity: 0.35,
      uDecay: 0.96,
      uDensity: 0.8,
      uWeight: 0.04
    };
  }
};

// Volumetric Fog — depth-based with animated noise
export const VolumetricFogShader = {
  vertexShader: `#version 300 es
precision highp float;
in vec2 position;
out vec2 vUv;
void main(){
  vUv = position * 0.5 + 0.5;
  gl_Position = vec4(position, 0.0, 1.0);
}`,
  fragmentShader: `#version 300 es
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform float uFogNear;
uniform float uFogFar;
uniform float uHeight;
uniform float uHeightFalloff;
uniform float uTime;
uniform float uNoiseScale;
in vec2 vUv;
out vec4 fragColor;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm(vec2 p){
  float v = 0.0;
  float a = 0.5;
  for(int i = 0; i < 5; i++){
    v += a * noise(p);
    p *= 2.0;
    a *= 0.5;
  }
  return v;
}

void main(){
  vec4 scene = texture(tDiffuse, vUv);
  float depth = texture(tDepth, vUv).r;
  float linearDepth = uFogNear / (uFogFar - uFogFar * depth + uFogNear);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * linearDepth * linearDepth);

  float heightFactor = exp(-max(0.0, (uHeight - (1.0 - vUv.y) * uHeight)) * uHeightFalloff);
  float n = fbm(vUv * uNoiseScale + uTime * 0.05);
  fogFactor *= heightFactor * (0.8 + 0.4 * n);

  fogFactor = clamp(fogFactor, 0.0, 1.0);
  vec3 result = mix(scene.rgb, uFogColor, fogFactor);
  fragColor = vec4(result, 1.0);
}`,
  defaults(){
    return {
      uFogColor: [0.75, 0.82, 0.92],
      uFogDensity: 0.04,
      uFogNear: 0.5,
      uFogFar: 80.0,
      uHeight: 15.0,
      uHeightFalloff: 0.06,
      uTime: 0.0,
      uNoiseScale: 4.0
    };
  }
};

// Procedural Sky — Rayleigh + Mie, clouds, god rays
export const SkyShader = {
  vertexShader: `#version 300 es
precision highp float;
in vec3 position;
in vec2 uv;
out vec3 vWorldDir;
out vec2 vUv;
void main(){
  vUv = uv;
  vWorldDir = normalize(position);
  gl_Position = vec4(position.xy, 0.9999, 1.0);
}`,
  fragmentShader: `#version 300 es
precision highp float;
uniform vec3 uSunDir;
uniform float uTime;
uniform float uTurbidity;
uniform float uCloudCoverage;
in vec3 vWorldDir;
in vec2 vUv;
out vec4 fragColor;

const float PI = 3.14159265359;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float noise(vec2 p){
  vec2 i = floor(p);
  vec2 f = fract(p);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(a, b, u.x) + (c - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
}

float fbm5(vec2 p){
  float v = 0.0;
  float a = 0.5;
  vec2 shift = vec2(100.0);
  for(int i = 0; i < 5; i++){
    v += a * noise(p);
    p = p * 2.0 + shift;
    a *= 0.5;
  }
  return v;
}

vec3 rayleighScatter(float cosTheta, float turbidity){
  float rayleigh = 0.0596831037 * turbidity;
  float depolar = 0.09 * turbidity / (1.0 + 0.0029 * turbidity);
  return vec3(rayleigh, rayleigh * depolar, rayleigh * depolar * depolar) * (1.0 + cosTheta * cosTheta);
}

vec3 mieScatter(float cosTheta){
  float mie = 0.115 * uTurbidity / (1.0 + 0.0029 * uTurbidity);
  float g = 0.76;
  float g2 = g * g;
  float denom = 1.0 + g2 - 2.0 * g * cosTheta;
  return vec3(mie * (1.0 - g2) / (denom * denom * denom));
}

void main(){
  vec3 dir = normalize(vWorldDir);
  float sunDot = max(dot(dir, uSunDir), 0.0);

  float elevation = dir.y;
  float turb = max(uTurbidity, 1.0);

  vec3 rayleigh = rayleighScatter(sunDot, turb);
  vec3 mie = mieScatter(sunDot);
  vec3 sky = vec3(0.0);

  if(elevation > 0.0){
    float zenith = exp(-elevation * (2.0 + turb * 0.3));
    vec3 zenithColor = mix(vec3(0.2, 0.4, 0.9), vec3(0.5, 0.6, 0.85), turb / 6.0);
    vec3 horizonColor = mix(vec3(0.85, 0.6, 0.3), vec3(0.95, 0.85, 0.7), turb / 6.0);
    sky = mix(horizonColor, zenithColor, zenith);
    sky = sky * rayleigh * 8.0 + mie * 2.0;
  } else {
    vec3 belowColor = mix(vec3(0.1, 0.12, 0.2), vec3(0.3, 0.2, 0.15), turb / 6.0);
    sky = belowColor * (1.0 + sunDot);
  }

  // clouds
  vec2 cloudUv = vWorldDir.xz / (abs(vWorldDir.y) + 0.01) * 0.8;
  float cloudShape = fbm5(cloudUv * 3.0 + uTime * 0.008);
  float cloud = smoothstep(0.35 - uCloudCoverage * 0.3, 0.65, cloudShape);
  vec3 cloudColor = mix(vec3(0.85, 0.88, 0.95), vec3(1.0, 0.98, 0.92), sunDot);
  sky = mix(sky, cloudColor, cloud * smoothstep(-0.05, 0.15, elevation));

  // sun disc
  float sunAngle = acos(sunDot);
  float sunDisc = smoothstep(0.0349, 0.032, sunAngle);
  float sunGlow = exp(-sunAngle * 6.0) * 0.8;
  vec3 sunColor = vec3(1.0, 0.95, 0.85);
  sky += (sunDisc + sunGlow) * sunColor;

  // god ray streaks
  float streaks = 0.0;
  for(int i = 0; i < 6; i++){
    float angle = float(i) * PI / 3.0 + 0.5;
    vec2 dir2d = vec2(cos(angle), sin(angle));
    float proj = dot(vec2(dir.x, dir.z), dir2d);
    streaks += exp(-abs(proj) * 12.0) * 0.03;
  }
  sky += streaks * sunColor * (1.0 - elevation);

  fragColor = vec4(sky, 1.0);
}`,
  defaults(){
    return {
      uSunDir: [0.5, 0.4, 0.3],
      uTime: 0.0,
      uTurbidity: 2.5,
      uCloudCoverage: 0.55
    };
  }
};

// Instanced Grass with wind and translucency
export const GrassShader = {
  vertexShader: `#version 300 es
precision highp float;
in vec3 position;
in vec3 normal;
in vec2 uv;
in mat4 instanceMatrix;
in vec3 instanceColor;

uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform float uTime;
uniform vec2 uWindDir;
uniform float uWindStrength;

out vec3 vNormal;
out vec3 vWorldPos;
out vec3 vColor;
out float vHeight;
out float vBackLight;

void main(){
  vColor = instanceColor;
  vHeight = uv.y;

  // wind displacement — stronger at tip
  float windPhase = uTime * 2.0 + dot(position.xz, vec2(0.7, 0.3));
  float windBend = sin(windPhase) * uWindStrength * uv.y * uv.y;
  float windSway = cos(windPhase * 0.7) * uWindStrength * 0.3 * uv.y;
  vec3 displaced = position;
  displaced.x += windBend * uWindDir.x + windSway;
  displaced.z += windBend * uWindDir.y + windSway;

  vec4 worldPos = instanceMatrix * vec4(displaced, 1.0);
  vec4 viewPos = viewMatrix * worldPos;

  vec3 worldNormal = normalize(mat3(instanceMatrix) * normal);
  vNormal = worldNormal;
  vWorldPos = worldPos.xyz;

  // back-lighting for translucency
  vec3 toCamera = normalize(-viewPos.xyz);
  vec3 sunDir = normalize(vec3(0.5, 0.6, 0.3));
  vBackLight = max(0.0, dot(worldNormal, -sunDir)) * max(0.0, dot(toCamera, sunDir));

  gl_Position = projectionMatrix * viewPos;
}`,
  fragmentShader: `#version 300 es
precision highp float;
in vec3 vNormal;
in vec3 vWorldPos;
in vec3 vColor;
in float vHeight;
in float vBackLight;

uniform vec3 uGrassBase;
uniform vec3 uGrassTip;
uniform vec3 uDryColor;
uniform vec3 uSunDir;
uniform float uDryness;
out vec4 fragColor;

void main(){
  vec3 normal = normalize(vNormal);
  float NdotL = max(dot(normal, normalize(uSunDir)), 0.0);

  vec3 baseColor = mix(uGrassBase, uGrassTip, vHeight);
  baseColor = mix(baseColor, uDryColor, uDryness * (1.0 - vHeight));

  // diffuse lighting
  vec3 diffuse = baseColor * (0.3 + 0.7 * NdotL);

  // translucency when back-lit
  vec3 translucent = vec3(0.4, 0.6, 0.2) * vBackLight * 0.6;

  // subtle rim for depth
  vec3 viewDir = normalize(-vWorldPos);
  float rim = 1.0 - max(dot(normal, viewDir), 0.0);
  rim = pow(rim, 3.0) * 0.15;

  vec3 color = diffuse + translucent + vec3(rim);
  fragColor = vec4(color, 0.95 + 0.05 * vHeight);
}`,
  defaults(){
    return {
      uGrassBase: [0.15, 0.45, 0.1],
      uGrassTip: [0.45, 0.7, 0.2],
      uDryColor: [0.72, 0.6, 0.3],
      uSunDir: [0.5, 0.6, 0.3],
      uWindDir: [1.0, 0.5],
      uWindStrength: 0.15,
      uTime: 0.0,
      uDryness: 0.0
    };
  }
};

// Water — Gerstner waves, Fresnel, caustics, foam
export const WaterShader = {
  vertexShader: `#version 300 es
precision highp float;
in vec3 position;
in vec3 normal;
in vec2 uv;

uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
uniform float uTime;
uniform vec3 uWave1Dir;
uniform vec3 uWave2Dir;
uniform vec3 uWave3Dir;
uniform vec2 uWave1Params;
uniform vec2 uWave2Params;
uniform vec2 uWave3Params;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out float vWaveHeight;
out float vFoam;

void gerstnerWave(vec2 dir, float steepness, float wavelength, vec3 pos, inout vec3 displaced, inout vec3 tangent, inout vec3 bitangent){
  float k = 6.28318 / wavelength;
  float c = sqrt(9.81 / k);
  float f = k * (dot(dir, pos.xz) - c * uTime);
  float a = steepness / k;
  tangent += vec3(-dir.x * dir.x * steepness * sin(f), dir.x * steepness * cos(f), -dir.x * dir.y * steepness * sin(f));
  bitangent += vec3(-dir.x * dir.y * steepness * sin(f), dir.y * steepness * cos(f), -dir.y * dir.y * steepness * sin(f));
  displaced += vec3(dir.x * a * cos(f), a * sin(f), dir.y * a * cos(f));
}

void main(){
  vec3 displaced = position;
  vec3 tangent = vec3(1.0, 0.0, 0.0);
  vec3 bitangent = vec3(0.0, 0.0, 1.0);

  gerstnerWave(normalize(uWave1Dir.xy), uWave1Params.x, uWave1Params.y, position, displaced, tangent, bitangent);
  gerstnerWave(normalize(uWave2Dir.xy), uWave2Params.x, uWave2Params.y, position, displaced, tangent, bitangent);
  gerstnerWave(normalize(uWave3Dir.xy), uWave3Params.x, uWave3Params.y, position, displaced, tangent, bitangent);

  vWaveHeight = displaced.y;
  vFoam = smoothstep(0.8, 1.2, displaced.y);

  vec4 worldPos = modelMatrix * vec4(displaced, 1.0);
  vWorldPos = worldPos.xyz;
  vNormal = normalize(cross(bitangent, tangent));
  vUv = uv;

  gl_Position = projectionMatrix * viewMatrix * worldPos;
}`,
  fragmentShader: `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in float vWaveHeight;
in float vFoam;

uniform vec3 uWaterColor;
uniform vec3 uDeepColor;
uniform vec3 uFresnelColor;
uniform vec3 uSunDir;
uniform vec3 uCameraPos;
uniform float uFresnelPower;
uniform float uRefractionStrength;
uniform float uCausticIntensity;
uniform float uTime;
uniform samplerCube uEnvMap;

out vec4 fragColor;

float hash(vec2 p){
  return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
}

float caustics(vec2 uv, float time){
  float c = 0.0;
  for(int i = 0; i < 3; i++){
    float t = time * (0.2 + float(i) * 0.05);
    vec2 p = uv * (2.0 + float(i)) + t;
    vec2 i2 = floor(p);
    vec2 f = fract(p);
    float a = hash(i2);
    float b = hash(i2 + vec2(1.0, 0.0));
    float cc = hash(i2 + vec2(0.0, 1.0));
    float d = hash(i2 + vec2(1.0, 1.0));
    vec2 u = f * f * (3.0 - 2.0 * f);
    c += mix(a, b, u.x) + (cc - a) * u.y * (1.0 - u.x) + (d - b) * u.x * u.y;
  }
  return c / 3.0;
}

void main(){
  vec3 normal = normalize(vNormal);
  vec3 viewDir = normalize(uCameraPos - vWorldPos);
  vec3 sunDir = normalize(uSunDir);
  vec3 halfVec = normalize(sunDir + viewDir);

  // Fresnel
  float fresnel = pow(1.0 - max(dot(viewDir, normal), 0.0), uFresnelPower);

  // refraction tint
  vec3 refractDir = refract(-viewDir, normal, 1.0 / 1.33);
  vec3 refraction = mix(uDeepColor, uWaterColor, 0.5 + 0.5 * refractDir.y);
  refraction *= 1.0 - fresnel;

  // reflection from env map
  vec3 reflectDir = reflect(-viewDir, normal);
  vec3 reflection = texture(uEnvMap, reflectDir).rgb;
  reflection = mix(reflection, uFresnelColor, 0.3);

  // caustics
  vec2 causticUv = vWorldPos.xz * 0.4;
  float caustic = caustics(causticUv, uTime) * uCausticIntensity;
  caustic *= smoothstep(-2.0, 0.5, vWorldPos.y);

  // specular
  float specular = pow(max(dot(normal, halfVec), 0.0), 256.0) * 1.5;

  // foam
  vec3 foam = vec3(0.95, 0.97, 1.0) * vFoam * 0.8;

  vec3 color = mix(refraction, reflection, fresnel);
  color += caustic + specular + foam;
  color = pow(color, vec3(1.0 / 2.2)); // gamma

  fragColor = vec4(color, 0.88 + fresnel * 0.12);
}`,
  defaults(){
    return {
      uWaterColor: [0.15, 0.45, 0.55],
      uDeepColor: [0.01, 0.06, 0.15],
      uFresnelColor: [0.6, 0.75, 0.9],
      uSunDir: [0.5, 0.6, 0.3],
      uFresnelPower: 5.0,
      uRefractionStrength: 0.1,
      uCausticIntensity: 0.25,
      uTime: 0.0,
      uWave1Dir: [1.0, 0.0, 0.0],
      uWave2Dir: [0.0, 1.0, 0.3],
      uWave3Dir: [0.7, 0.7, 0.0],
      uWave1Params: [0.05, 12.0],
      uWave2Params: [0.03, 8.0],
      uWave3Params: [0.02, 5.0]
    };
  }
};

// --- WebGL Helpers ---

export function compileShader(gl, type, source){
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if(!gl.getShaderParameter(shader, gl.COMPILE_STATUS)){
    const info = gl.getShaderInfoLog(shader);
    gl.deleteShader(shader);
    throw new Error('Shader compile error: ' + info);
  }
  return shader;
}

export function createProgram(gl, vs, fs){
  const program = gl.createProgram();
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if(!gl.getProgramParameter(program, gl.LINK_STATUS)){
    const info = gl.getProgramInfoLog(program);
    gl.deleteProgram(program);
    throw new Error('Program link error: ' + info);
  }

  // enumerate uniforms
  const uniforms = {};
  const uniformCount = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for(let i = 0; i < uniformCount; i++){
    const info = gl.getActiveUniform(program, i);
    uniforms[info.name] = gl.getUniformLocation(program, info.name);
  }

  // enumerate attributes
  const attributes = {};
  const attrCount = gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES);
  for(let i = 0; i < attrCount; i++){
    const info = gl.getActiveAttrib(program, i);
    attributes[info.name] = gl.getAttribLocation(program, info.name);
  }

  return { program, uniforms, attributes };
}
