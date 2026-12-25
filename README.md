# Vengiance

**Reality generation engine** — image, video, audio, and game scenes generated from one shared scene graph. A custom JavaScript engine (no framework dependency) with its own renderer, physics, audio, composer pipeline, and a Blender/Unity-style scene editor.

## What's inside

| Area | Contents |
|---|---|
| `engine.js` | Core engine — scene graph, materials, lighting, render loop |
| `core/` | Renderer internals: camera, BVH, crowd, denoiser, shadows, export (EXR), eye-renderer, animation (bake/constraints/morph/skeletal), audio DSP + spatial |
| `composer/` | Pipeline graph, video composer, effect presets, prompt planner, scene knowledge |
| `physics/` | Rigid-body / cloth / fluid / destruction systems |
| `render/` | Render passes and post-processing |
| `kernels/` | Alternative compute kernels (bend, bqn, julia interop) |
| `native/` | Native (C++) acceleration layer |
| `mcp/` | MCP server — drive the engine from AI agents |
| `wrappers/` | Engine-layer / full-pipeline / CAS-cache wrappers |
| `genres/` | Genre detection + orchestration for generated scenes |
| `audio/` | Synth + engine audio |
| `assets/` | Procedural asset generators (terrain, trees, water, buildings, cave, dungeon, ecosystem, grass…) + PBR texture sets |
| `editor/` | `scene-editor.js` — Unity/Blender-style editor: click-select, drag, inspector sliders (pos/yaw/scale/color/roughness/metalness), duplicate/delete, JSON export/import, localStorage persistence, touch orbit/pinch |
| `workspace/` | Workspace/editor app shell (blueprint editor, dope sheet, color grading, code editor, collab cursor…) |
| `output/` | Generated-scene HTML exporters (image / video / game / audio / sound) |
| `cli.js` | CLI — `node cli.js demo`, `node cli.js mcp` |
| `generate.js` | Scene generation pipeline |

## Demos

Serve the folder and open:

- `demo-vengiance.html` — interactive grass-field scene with live sliders (**✎ EDIT** button attaches the scene editor)
- `demo-kitchen.html` — interior kitchen scene, fully editable
- `demo-forest*.json`, `demo-lake.json`, `demo-landscape*.json`, `forest-scene.json` — scene descriptions for `cli.js`

```bash
npm install        # optional three for some paths; engine core is dependency-free
node cli.js demo
```

## Editor attach (any page)

```html
<script src="editor/scene-editor.js"></script>
<script>
  VengianceEditor.attach({ scene, camera: cam, renderer: ren, dom: ren.domElement, orbit: ctrl });
</script>
```

Mark non-editable scenery with `mesh.userData.noEdit = true`.

## Status

Early-stage / research engine. APIs are evolving; expect breaking changes. Docs: `FILM-MAKING-SKILL.md`, `GAP_ANALYSIS.md`, `IMPLEMENTATION_PLAN.md`.
