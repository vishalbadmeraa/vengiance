# VENGIANCE Test Report
Date: 2026-07-24T13:35:54.814Z


## 1. Core Files

  PASS | CLI server (cli.js) — 20.6KB
  PASS | Generation pipeline (generate.js) — 51.8KB
  PASS | Engine core (engine.js) — 17.4KB
  PASS | Three.js adapter (render/three-adapter.js) — 24.8KB
  PASS | Demo config (demo-forest-v2.json) — 1.6KB
  PASS | Math utilities (core/math.js) — 47.6KB
  PASS | Renderer (WebGPU) (core/renderer.js) — 15.1KB
  PASS | Post-processing (core/postprocess.js) — 15.6KB
  PASS | GLSL shaders (core/shaders.js) — 14.7KB
  PASS | PBR materials (assets/materials.js) — 50.2KB
  PASS | Terrain generator (assets/terrain.js) — 39.5KB
  PASS | Tree generator (assets/trees.js) — 33.6KB
  PASS | Grass generator (assets/grass.js) — 6.0KB
  PASS | Rock generator (assets/rocks.js) — 7.7KB
  PASS | Audio engine (audio/engine.js) — 34.8KB
  PASS | Physics (physics/rigid.js) — 66.6KB

## 1b. 3D Assets

  PASS | House model — 371.1KB
  PASS | Pine tree GLTF — 11.0KB
  PASS | Bark diffuse texture — 708.3KB
  PASS | Bark normal texture — 993.0KB
  PASS | Bark ARM texture — 782.5KB
  PASS | Needle/twig diffuse texture — 466.7KB
  PASS | Needle/twig normal texture — 676.5KB
  PASS | Needle/twig ARM texture — 384.8KB
  PASS | Model binary data — 17355.3KB

## 1c. Custom Textures

  PASS | House model — 371.1KB
  PASS | Pine tree GLTF — 11.0KB
  PASS | Bark diffuse texture — 708.3KB
  PASS | Bark normal texture — 993.0KB
  PASS | Bark ARM texture — 782.5KB
  PASS | Needle/twig diffuse texture — 466.7KB
  PASS | Needle/twig normal texture — 676.5KB
  PASS | Needle/twig ARM texture — 384.8KB
  PASS | Model binary data — 17355.3KB

## 2. Server

  INFO | Server output: [32mVENGIANCE Preview[0m |   [4mhttp://localhost:3001[0m |  |   Config: [33mdemo-forest-v2.json[0m |   Assets: [33mC:\Users\OM\Desktop\Website\vritta-site\vengiance\assets[0m
  PASS | HTTP 200 from http://localhost:3001
  INFO | HTML length: 26357 chars
  PASS | Cache-Control: no-cache set

## 3. HTML Structure

  PASS | HTML has DOCTYPE declaration
  PASS | HTML has Title tag
  PASS | HTML has HUD overlay div
  PASS | HTML has Control panel div
  PASS | HTML has Grass density slider
  PASS | HTML has Wind speed slider
  PASS | HTML has Time of day slider
  PASS | HTML has Bloom intensity slider
  PASS | HTML has Reset button

## 4. Three.js & Post-Processing

  PASS | Has Import map for ES modules
  PASS | Has Three.js r168 (modern)
  PASS | Has Post-processing composer
  PASS | Has Render pass
  PASS | Has Bloom pass
  PASS | Has FXAA anti-aliasing
  PASS | Has Output pass (tone mapping)
  PASS | Has Custom shader pass
  PASS | Has ACES tone mapping
  PASS | Has Soft shadow maps
  PASS | Has Shadows enabled
  PASS | Has 4K shadow maps

## 5. Scene Features

  PASS | Ground generation present
  PASS | Procedural trees present
  PASS | Rock generation present
  PASS | Grass instancing present
  PASS | Volumetric clouds (sprite) present
  PASS | Canvas texture generation present
  PASS | Ground texture present
  PASS | Bark texture (procedural) present
  PASS | Needle texture (procedural) present
  PASS | Terrain height function present
  PASS | Perlin noise present
  PASS | Fractal brownian motion present
  PASS | GLTF model loading present
  PASS | House model reference present
  PASS | Pine tree model reference present
  PASS | Rock geometry present
  PASS | Tree cone geometry present
  PASS | Tree trunk geometry present
  PASS | Sky sphere present
  PASS | Ground plane present

## 6. Shaders & Effects

  PASS | Sun direction uniform
  PASS | Time uniform
  PASS | Wind uniform
  PASS | Height uniform
  PASS | Sun disc (high specular)
  PASS | Sun glow halo
  PASS | Cloud noise (fBm)
  PASS | Cloud density threshold
  PASS | Cloud coloring
  PASS | Vertex ambient occlusion
  PASS | Distance fog
  PASS | Post-process input texture
  PASS | Vignette post-process
  PASS | Vignette calculation
  PASS | Desaturation/saturation control

## 7. Lighting System

  PASS | Hemisphere (sky/ground) light
  PASS | Directional (sun) light
  PASS | Ambient light
  PASS | Warm sun color
  PASS | Warm hemisphere sky color
  PASS | Hemisphere ground color
  PASS | Shadow casting
  PASS | Shadow receiving
  PASS | 4K shadow resolution

## 8. Camera & Controls

  PASS | Perspective camera
  PASS | Exponential fog
  PASS | Mouse drag orbit
  PASS | Scroll zoom
  PASS | Camera orbit angle
  PASS | Camera polar angle
  PASS | Camera distance
  PASS | Camera look-at

## 9. Grass Shader

  PASS | Instance scale attribute
  PASS | Instance phase attribute
  PASS | Instance bend attribute
  PASS | Instance color attribute
  PASS | Wind animation (sin)
  PASS | Wind secondary wave
  PASS | Height scaling
  PASS | Wind bend offset
  PASS | Height-based brightness
  PASS | AO at blade base
  PASS | Golden sun tint on grass
  PASS | Double-sided grass

## 10. Color Grading

  PASS | Vignette intensity
  PASS | Vignette radius
  PASS | Red channel tint
  PASS | Green channel tint
  PASS | Blue channel boost
  PASS | Contrast (lift red)
  PASS | Contrast (crush blue)
  PASS | Luminance calculation
  PASS | Saturation adjustment

## 11. Asset Serving

  PASS | /assets/models/woodenhouse.glb — 375332 bytes
  PASS | /assets/models/pine_sapling_small/model.gltf — 11237 bytes

## 12. Demo Config

  INFO | Name: forest-meadow-v2
  INFO | Seed: 42
  INFO | Terrain: 120x120
  INFO | Trees: 2 species groups
  INFO |   - pine: 40 trees in area
  INFO |   - oak: 20 trees in area
  INFO | Grass: 60000 blades (fescue)
  INFO | Rocks: 40 rocks
  INFO | Water: lake at [-8,0,5]
  INFO | Particles: fireflies (80)
  INFO | Fog density: 0.005
  INFO | Render: 1920x1080
  PASS | Config parsed successfully

## 13. Engine Modules (require test)

  PASS | core/math.js: all 10 exports found
  PASS | core/postprocess.js: all 4 exports found
  PASS | core/shaders.js: all 5 exports found
  PASS | assets/materials.js: all 2 exports found

## 14. Three-Adapter

  PASS | generatePreviewHTML exported
  PASS | Three-adapter: Post-processing
  PASS | Three-adapter: Bloom
  PASS | Three-adapter: FXAA
  PASS | Three-adapter: Tone mapping output
  PASS | Three-adapter: Cloud generation
  PASS | Three-adapter: Rock generation
  PASS | Three-adapter: Grass with wind
  PASS | Three-adapter: Procedural trees
  PASS | Three-adapter: GLTF loading
  PASS | Three-adapter: Terrain mesh

## 15. Performance

  PASS | Perf: Grass frustum culling control
  PASS | Perf: Shadow receiving
  PASS | Perf: Shadow bias (reduces acne)
  PASS | Perf: Pixel ratio capped
  PASS | Perf: Warm fog for depth
  PASS | Perf: 4K shadow maps (high quality)
  PASS | Perf: Soft shadow maps

## SUMMARY

| Metric | Count |
|--------|-------|
| PASS | 155 |
| FAIL | 0 |
| WARN | 0 |
| TOTAL | 155 |

**Health Score: 100%**

All critical checks passed!