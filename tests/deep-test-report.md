# VENGIANCE Deep Test Report
Date: 2026-07-24T13:36:20.847Z

| Metric | Count |
|--------|-------|
| PASS | 137 |
| FAIL | 0 |
| WARN | 4 |
| TOTAL | 141 |
| Health | 97% |


### 1. Vec3 Operations

PASS | Vec3.add
PASS | Vec3.sub
PASS | Vec3.scale
PASS | Vec3.dot = 32
PASS | Vec3.cross
PASS | Vec3.length = sqrt(14)
PASS | Vec3.normalize → unit vector
PASS | lerp applied to Vec3
PASS | Vec3.distanceTo
PASS | V === Vec3 alias

### 2. Utility Functions

PASS | clamp
PASS | lerp
PASS | mix
PASS | smoothstep(0,1,0.5)=0.5
PASS | smoothstep clamping

### 3. Noise Functions

PASS | fbm is deterministic
PASS | fbm output in [-1, 1]
PASS | fbm same input = same output
PASS | noise2D returns number
PASS | noise3D returns number

### 4. Mat4 Operations

PASS | Mat4 identity
PASS | Mat4.makeTranslation (3,4,5)
PASS | Mat4.makeScale (2,3,4)
PASS | Mat4.makeRotationY(90°)
PASS | Mat4.multiply
PASS | Mat4.transpose

### 5. SSAO Pass

PASS | SSAOPass dimensions
PASS | SSAO kernel: 16 samples
WARN | SSAO kernel hemisphere: 12/16 in hemisphere
PASS | SSAO noise: 16 vectors
PASS | SSAO output: 65536 pixels
WARN | SSAO uniform depth: all occlusion is 0 (expected for flat depth)

### 6. Bloom Pass

PASS | BloomPass threshold
PASS | Bloom extracts bright pixels
PASS | Bloom blur spreads light

### 7. Color Grading Pass

PASS | ColorGrading vignette darkens corners
PASS | ColorGrading shifts colors

### 8. PostProcess Stack

PASS | PostProcessStack: 2 passes
PASS | PostProcessStack.run() completed without error

### 9. GodRays Shader

PASS | GodRays has both shaders
PASS | GodRays defaults: uIntensity, uDecay, uDensity
PASS | GodRays: 64 samples in radial blur
PASS | GodRays: reads scene texture

### 10. VolumetricFog Shader

PASS | VolumetricFog defaults present
PASS | VolumetricFog: reads depth buffer
PASS | VolumetricFog: animated noise

### 11. Sky Shader

PASS | Sky defaults: sunDir, turbidity, cloudCoverage
PASS | Sky: atmospheric scattering
PASS | Sky: cloud rendering

### 12. Grass Shader

PASS | Grass defaults: 8 uniforms
PASS | Grass vertex shader: 1268 chars
PASS | Grass vertex: wind animation

### 13. Water Shader

WARN | Water defaults: uWaterColor,uDeepColor,uFresnelColor,uSunDir,uFresnelPower,uRefractionStrength,uCausticIntensity,uTime,uWave1Dir,uWave2Dir,uWave3Dir,uWave1Params,uWave2Params,uWave3Params
PASS | Water: Fresnel reflection
PASS | Water: caustics

### 14. PhysicalMaterial Presets

PASS | PhysicalMaterial.wood() created
PASS | PhysicalMaterial.bark() created
PASS | PhysicalMaterial.needle() created
PASS | PhysicalMaterial.glass() created
PASS | PhysicalMaterial.metal() created
PASS | PhysicalMaterial.fabric() created
PASS | PhysicalMaterial.stone() created
PASS | PhysicalMaterial.grass() created

### 15. Material toThreeMaterial conversion

PASS | toThreeMaterial: roughness present
PASS | toThreeMaterial: metalness present
PASS | toThreeMaterial: color=[0.65,0.47,0.28]
PASS | Glass transmission: 0.95
PASS | Glass IOR: 1.5

### 16. Terrain Generator

PASS | Heightmap: 4096 pixels
PASS | Heightmap range: -28.697 to 27.345 (span=56.042)
PASS | Heightmap deterministic (same seed = same result)

### 17. Terrain SplatMap

PASS | SplatMap: 1024 pixels
PASS | SplatMap has grass material (index 0)
PASS | SplatMap has rock material (index 2)

### 18. Terrain NormalMap

PASS | NormalMap: 1024 normals
PASS | NormalMap: all normals ~unit length

### 19. Terrain Erosion

PASS | Erosion: 1024 pixels preserved
PASS | Erosion: heights changed (erosion applied)
PASS | Erosion: range reduced 56.042 → 55.683

### 20. Tree Positions

PASS | Tree positions: 20 generated
PASS | First tree: species=oak, scale=1.07, pos=(-20.0,1.0)

### 21. Rock Positions

PASS | Rock positions: 15 generated
PASS | First rock: scale=0.90, rot=4.31

### 22. Grass Density Map

PASS | Grass density: 1024 pixels
PASS | Grass density range: 0.000 to 1.000

### 23. VengianceEngine Construction

PASS | Engine starts uninitialized
PASS | Engine initialized successfully
PASS | Engine.scene created
PASS | Engine.terrain created

### 24. Engine createDefaultScene

PASS | createDefaultScene returns scene
WARN | Scene nodes: undefined — check scene structure

### 25. Engine Procedural HDR

PASS | Procedural HDR: 131072 texels
PASS | Sun direction: valid
PASS | Sky color: valid

### 26. Engine IBL Lighting

PASS | IBL: 5 lights created

### 27. Preview HTML Generation

PASS | HTML generated: 25369 chars
PASS | HTML: ES module import map
PASS | HTML: Three.js r168
PASS | HTML: Post-processing
PASS | HTML: Bloom
PASS | HTML: FXAA
PASS | HTML: Tone mapping
PASS | HTML: ACES tonemap
PASS | HTML: Soft shadows
PASS | HTML: Ground generation
PASS | HTML: Tree generation
PASS | HTML: Grass instancing
PASS | HTML: Rock generation
PASS | HTML: Cloud sprites
PASS | HTML: GLTF loading
PASS | HTML: House model
PASS | HTML: Grass slider
PASS | HTML: Wind slider
PASS | HTML: Time slider
PASS | HTML: Bloom slider
PASS | HTML: Hemisphere light
PASS | HTML: Directional light
PASS | HTML: Ambient light
PASS | HTML: Exponential fog
PASS | HTML: Camera
PASS | HTML: Fragment shader output

### 28. GLTF Model File Integrity

PASS | GLTF version: 2.0
PASS | GLTF meshes: 3
PASS | GLTF materials: 2
PASS | GLTF images: 6
PASS | Buffer file exists: model.bin

### 29. House Model Integrity

PASS | House GLB: 371.1KB
PASS | House GLB: valid glTF magic bytes

### 30. Full Generation Pipeline

PASS | Scene created in 40ms
PASS | Terrain heightmap: 4096 values
PASS | SplatMap: 4096 values
PASS | Tree positions: 10 locations
PASS | Rock positions: 8 locations
PASS | Grass density map: 4096 values
PASS | HDR environment: 131072 texels
PASS | IBL lights: 5
PASS | Full HTML: 25381 chars

### 31. Edge Cases

PASS | Vec3(NaN).length() = NaN
PASS | Clamp at boundaries
PASS | fbm no NaN at any scale
PASS | 1x1 terrain works