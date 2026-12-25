import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { Scene, SceneNode, Mesh, Light, Camera, NodeType } from '../core/scene.js';
import { Vec3, Mat4, Quat, Random } from '../core/math.js';
import { createRNG } from '../core/rng.js';
import { TerrainGenerator } from '../assets/terrain.js';
import { generateTree } from '../assets/trees.js';
import { WaterSurface } from '../assets/water.js';
import { SkyDome, Atmosphere } from '../assets/sky.js';
import { DSPGraph, DSPNode, createDSPNode } from '../core/audio/dsp.js';
import { RayMarchRenderer } from '../core/renderer.js';
import { savePNG } from '../output/image.js';
import { Exporter } from '../core/export/export.js';
import { Skeleton, AnimationClip, AnimationPlayer, Keyframe } from '../core/animation/skeletal.js';
import { composeScene } from '../scene-composer.js';
import { createPerlin } from '../core/noise.js';
import { ErosionSimulator } from '../core/terrain/erosion.js';
import { Material as EngineMaterial } from '../core/material.js';
import path from 'path';
import fs from 'fs';

const TOOLS = [
  {
    name: 'create_scene',
    description: 'Create a new scene with description',
    inputSchema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Scene description prompt' },
        seed: { type: 'number', description: 'Random seed for reproducibility' }
      },
      required: ['prompt']
    }
  },
  {
    name: 'add_mesh',
    description: 'Add a geometric mesh to the scene',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        type: { type: 'string', enum: ['box', 'sphere', 'cylinder', 'plane', 'torus'], description: 'Mesh type' },
        position: { type: 'array', items: { type: 'number' }, description: 'Position [x, y, z]' },
        scale: { type: 'array', items: { type: 'number' }, description: 'Scale [x, y, z]' },
        rotation: { type: 'array', items: { type: 'number' }, description: 'Rotation [x, y, z] in radians' },
        material: { type: 'object', properties: { color: { type: 'array', items: { type: 'number' } }, roughness: { type: 'number' }, metallic: { type: 'number' } }, description: 'Material properties' }
      },
      required: ['sceneId', 'type']
    }
  },
  {
    name: 'add_light',
    description: 'Add a light source to the scene',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        type: { type: 'string', enum: ['directional', 'point', 'spot', 'ambient'], description: 'Light type' },
        position: { type: 'array', items: { type: 'number' }, description: 'Position [x, y, z]' },
        color: { type: 'array', items: { type: 'number' }, description: 'RGB color [r, g, b]' },
        intensity: { type: 'number', description: 'Light intensity' }
      },
      required: ['sceneId', 'type']
    }
  },
  {
    name: 'set_camera',
    description: 'Set camera position and target',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        position: { type: 'array', items: { type: 'number' }, description: 'Camera position [x, y, z]' },
        target: { type: 'array', items: { type: 'number' }, description: 'Look-at target [x, y, z]' },
        fov: { type: 'number', description: 'Field of view in degrees' }
      },
      required: ['sceneId', 'position', 'target']
    }
  },
  {
    name: 'add_terrain',
    description: 'Generate procedural terrain',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        width: { type: 'number', description: 'Terrain width in units' },
        depth: { type: 'number', description: 'Terrain depth in units' },
        heightScale: { type: 'number', description: 'Height amplitude' },
        seed: { type: 'number', description: 'Random seed' },
        erosion: { type: 'boolean', description: 'Apply hydraulic erosion' }
      },
      required: ['sceneId', 'width', 'depth']
    }
  },
  {
    name: 'add_water',
    description: 'Add water surface to scene',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        type: { type: 'string', enum: ['tessendorf', 'gerstner'], description: 'Water simulation type' },
        size: { type: 'number', description: 'Patch size' },
        windSpeed: { type: 'number', description: 'Wind speed for wave generation' },
        seed: { type: 'number', description: 'Random seed' }
      },
      required: ['sceneId', 'type']
    }
  },
  {
    name: 'add_sky',
    description: 'Set sky/atmosphere parameters',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        turbidity: { type: 'number', description: 'Atmospheric turbidity (1-10)' },
        sunPosition: { type: 'array', items: { type: 'number' }, description: 'Sun direction [x, y, z]' },
        time: { type: 'number', description: 'Time of day (0-24)' }
      },
      required: ['sceneId']
    }
  },
  {
    name: 'add_tree',
    description: 'Add a procedural tree to scene',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        species: { type: 'string', enum: ['oak', 'pine', 'palm'], description: 'Tree species' },
        position: { type: 'array', items: { type: 'number' }, description: 'Position [x, y, z]' },
        scale: { type: 'number', description: 'Scale multiplier' },
        seed: { type: 'number', description: 'Random seed' }
      },
      required: ['sceneId', 'species', 'position']
    }
  },
  {
    name: 'add_audio',
    description: 'Add an audio source to scene',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        type: { type: 'string', enum: ['tone', 'noise', 'synth'], description: 'Audio source type' },
        frequency: { type: 'number', description: 'Frequency in Hz (for tone/synth)' },
        duration: { type: 'number', description: 'Duration in seconds' },
        position: { type: 'array', items: { type: 'number' }, description: 'Spatial position [x, y, z]' }
      },
      required: ['sceneId', 'type']
    }
  },
  {
    name: 'render_scene',
    description: 'Render scene to image',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        width: { type: 'number', description: 'Output width in pixels' },
        height: { type: 'number', description: 'Output height in pixels' },
        format: { type: 'string', enum: ['png', 'exr'], description: 'Output format' },
        tonemap: { type: 'string', description: 'Tone mapping operator' },
        samples: { type: 'number', description: 'Samples per pixel' }
      },
      required: ['sceneId', 'width', 'height']
    }
  },
  {
    name: 'export_scene',
    description: 'Export scene as glTF/USD/OBJ',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        format: { type: 'string', enum: ['gltf', 'usd', 'obj'], description: 'Export format' },
        path: { type: 'string', description: 'Output file path' }
      },
      required: ['sceneId', 'format']
    }
  },
  {
    name: 'add_physics',
    description: 'Enable physics body on a node',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        nodeId: { type: 'string', description: 'Node ID' },
        mass: { type: 'number', description: 'Mass in kg' },
        shape: { type: 'string', enum: ['box', 'sphere', 'mesh'], description: 'Collision shape' },
        restitution: { type: 'number', description: 'Bounciness (0-1)' },
        friction: { type: 'number', description: 'Friction coefficient' }
      },
      required: ['sceneId', 'nodeId']
    }
  },
  {
    name: 'animate',
    description: 'Add animation to a node',
    inputSchema: {
      type: 'object',
      properties: {
        sceneId: { type: 'string', description: 'Scene ID' },
        nodeId: { type: 'string', description: 'Node ID' },
        property: { type: 'string', enum: ['position', 'rotation', 'scale'], description: 'Animated property' },
        keyframes: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              time: { type: 'number', description: 'Time in seconds' },
              value: { type: 'array', items: { type: 'number' }, description: 'Property value' }
            },
            required: ['time', 'value']
          },
          description: 'Keyframe sequence'
        },
        loop: { type: 'boolean', description: 'Loop animation' }
      },
      required: ['sceneId', 'nodeId', 'property', 'keyframes']
    }
  }
];

function makeResult(data) {
  return {
    content: [{ type: 'text', text: JSON.stringify(data) }]
  };
}

function makeError(message) {
  return {
    content: [{ type: 'text', text: JSON.stringify({ error: message }) }],
    isError: true
  };
}

class VengianceMCPServer {
  constructor(options = {}) {
    this.name = options.name || 'vengiance';
    this.version = options.version || '1.0.0';
    this._scenes = new Map();
    this._engine = options.engine || {};
    this.mcpServer = new Server(
      { name: this.name, version: this.version },
      { capabilities: { tools: {} } }
    );
    this._sceneIdCounter = 0;
    this._generatorTimelines = new Map();
    this._generatorAnimationPlayers = new Map();
  }

  get engine() {
    return this._engine;
  }

  _generateSceneId() {
    this._sceneIdCounter++;
    return `scene_${Date.now().toString(36)}_${this._sceneIdCounter}`;
  }

  _getScene(sceneId) {
    const scene = this._scenes.get(sceneId);
    if (!scene) throw new Error(`Scene not found: ${sceneId}`);
    return scene;
  }

  registerTools() {
    this.mcpServer.setRequestHandler(ListToolsRequestSchema, async () => ({
      tools: TOOLS
    }));

    this.mcpServer.setRequestHandler(CallToolRequestSchema, async (request) => {
      try {
        const { name, arguments: args } = request.params;
        return await this._handleToolCall(name, args || {});
      } catch (err) {
        return makeError(err.message);
      }
    });
  }

  async _handleToolCall(name, args) {
    switch (name) {
      case 'create_scene': return this._toolCreateScene(args);
      case 'add_mesh': return this._toolAddMesh(args);
      case 'add_light': return this._toolAddLight(args);
      case 'set_camera': return this._toolSetCamera(args);
      case 'add_terrain': return this._toolAddTerrain(args);
      case 'add_water': return this._toolAddWater(args);
      case 'add_sky': return this._toolAddSky(args);
      case 'add_tree': return this._toolAddTree(args);
      case 'add_audio': return this._toolAddAudio(args);
      case 'render_scene': return this._toolRenderScene(args);
      case 'export_scene': return this._toolExportScene(args);
      case 'add_physics': return this._toolAddPhysics(args);
      case 'animate': return this._toolAnimate(args);
      default: return makeError(`Unknown tool: project`);
    }
  }

  _toolCreateScene(args) {
    const { prompt, seed } = args;
    const sceneId = this._generateSceneId();
    const scene = new Scene();
    const rng = seed != null ? createRNG(seed) : createRNG(Date.now() & 0x7fffffff);
    scene.userData = { prompt: prompt || '', seed: seed ?? null, rng, createdAt: Date.now() };
    this._scenes.set(sceneId, scene);
    const bounds = scene.getBounds();
    return makeResult({
      sceneId,
      nodeCount: scene.nodes.size,
      bounds: {
        min: [bounds.min.x, bounds.min.y, bounds.min.z],
        max: [bounds.max.x, bounds.max.y, bounds.max.z],
        center: [bounds.center.x, bounds.center.y, bounds.center.z]
      }
    });
  }

  _toolAddMesh(args) {
    const { sceneId, type, position, scale, rotation, material } = args;
    const scene = this._getScene(sceneId);
    const mesh = new Mesh(`mesh_${type}_${scene.meshes.length}`);
    if (position) {
      mesh.transform.position = new Vec3(position[0], position[1], position[2]);
    }
    if (scale) {
      mesh.transform.scale = new Vec3(scale[0], scale[1], scale[2]);
    }
    if (rotation) {
      const q = new Quat();
      q.fromEuler(rotation[0], rotation[1], rotation[2]);
      mesh.transform.rotation = q;
    }
    if (material) {
      const mat = { baseColor: new Vec3(0.8, 0.8, 0.8), roughness: 0.5, metallic: 0 };
      if (material.color) mat.baseColor = new Vec3(material.color[0], material.color[1], material.color[2]);
      if (material.roughness != null) mat.roughness = material.roughness;
      if (material.metallic != null) mat.metallic = material.metallic;
      mesh.material = mat;
    }
    const geo = this._generateGeometry(type);
    mesh.geometry = geo;
    scene.add(mesh);
    const vertexCount = geo.positions ? geo.positions.length / 3 : 0;
    return makeResult({ nodeId: mesh.id, vertexCount });
  }

  _generateGeometry(type) {
    switch (type) {
      case 'box': {
        const p = [];
        const n = [];
        const u = [];
        const idx = [];
        const verts = [
          [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
          [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
        ];
        const faces = [
          [0,1,2,3],[1,5,6,2],[5,4,7,6],
          [4,0,3,7],[3,2,6,7],[1,0,4,5]
        ];
        const faceNormals = [
          [0,0,-1],[1,0,0],[0,0,1],
          [-1,0,0],[0,1,0],[0,-1,0]
        ];
        for (let f = 0; f < 6; f++) {
          const face = faces[f];
          const fn = faceNormals[f];
          const a = face[0], b = face[1], c = face[2], d = face[3];
          const triA = [a, b, c], triB = [a, c, d];
          for (const tri of [triA, triB]) {
            for (const vi of tri) {
              const v = verts[vi];
              p.push(v[0], v[1], v[2]);
              n.push(fn[0], fn[1], fn[2]);
              u.push(v[0]*0.5+0.5, v[1]*0.5+0.5);
            }
            const base = p.length / 3 - 3;
            idx.push(base, base + 1, base + 2);
          }
        }
        return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint16Array(idx) };
      }
      case 'sphere': {
        const p = [], n = [], u = [], idx = [];
        const segs = 24;
        for (let j = 0; j <= segs; j++) {
          const theta = j * Math.PI / segs;
          const sinT = Math.sin(theta), cosT = Math.cos(theta);
          for (let i = 0; i <= segs; i++) {
            const phi = i * 2 * Math.PI / segs;
            const sinP = Math.sin(phi), cosP = Math.cos(phi);
            const x = sinT * cosP, y = cosT, z = sinT * sinP;
            p.push(x, y, z);
            n.push(x, y, z);
            u.push(i / segs, j / segs);
          }
        }
        for (let j = 0; j < segs; j++) {
          for (let i = 0; i < segs; i++) {
            const a = j * (segs + 1) + i;
            const b = a + segs + 1;
            idx.push(a, b, a + 1, b, b + 1, a + 1);
          }
        }
        return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint16Array(idx) };
      }
      case 'cylinder': {
        const p = [], n = [], u = [], idx = [];
        const segs = 24;
        const topCenter = 0, botCenter = 1;
        const topVerts = [], botVerts = [];
        const topIdx = [], botIdx = [];
        for (let i = 0; i <= segs; i++) {
          const phi = i * 2 * Math.PI / segs;
          const cosP = Math.cos(phi), sinP = Math.sin(phi);
          const tx = cosP, tz = sinP;
          topVerts.push({ x: tx, y: 1, z: tz });
          botVerts.push({ x: tx, y: -1, z: tz });
          p.push(tx, 1, tz, tx, -1, tz);
          n.push(cosP, 0, sinP, cosP, 0, sinP);
          u.push(i / segs, 0, i / segs, 1);
        }
        for (let i = 0; i < segs; i++) {
          const a = i * 2, b = i * 2 + 2, c = i * 2 + 1, d = i * 2 + 3;
          idx.push(a, b, c, c, b, d);
        }
        return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint16Array(idx) };
      }
      case 'plane': {
        const p = [-1,0,-1, 1,0,-1, 1,0,1, -1,0,1];
        const n = [0,1,0, 0,1,0, 0,1,0, 0,1,0];
        const u = [0,0, 1,0, 1,1, 0,1];
        const idx = [0,1,2, 0,2,3];
        return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint16Array(idx) };
      }
      case 'torus': {
        const p = [], n = [], u = [], idx = [];
        const majorSegs = 24, minorSegs = 12;
        const R = 1, r = 0.3;
        for (let j = 0; j <= majorSegs; j++) {
          const theta = j * 2 * Math.PI / majorSegs;
          const cosT = Math.cos(theta), sinT = Math.sin(theta);
          for (let i = 0; i <= minorSegs; i++) {
            const phi = i * 2 * Math.PI / minorSegs;
            const cosP = Math.cos(phi), sinP = Math.sin(phi);
            const cx = (R + r * cosP) * cosT;
            const cy = r * sinP;
            const cz = (R + r * cosP) * sinT;
            const nx = cosP * cosT, ny = sinP, nz = cosP * sinT;
            p.push(cx, cy, cz);
            n.push(nx, ny, nz);
            u.push(j / majorSegs, i / minorSegs);
          }
        }
        for (let j = 0; j < majorSegs; j++) {
          for (let i = 0; i < minorSegs; i++) {
            const a = j * (minorSegs + 1) + i;
            const b = a + minorSegs + 1;
            idx.push(a, b, a + 1, b, b + 1, a + 1);
          }
        }
        return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint16Array(idx) };
      }
      default: {
        const p = [0,0,0, 1,0,0, 0,1,0];
        const n = [0,0,1, 0,0,1, 0,0,1];
        const u = [0,0, 1,0, 0,1];
        const idx = [0,1,2];
        return { positions: new Float32Array(p), normals: new Float32Array(n), uvs: new Float32Array(u), indices: new Uint16Array(idx) };
      }
    }
  }

  _toolAddLight(args) {
    const { sceneId, type, position, color, intensity } = args;
    const scene = this._getScene(sceneId);
    const light = new Light(`light_${type}_${scene.lights.length}`, type);
    if (position) {
      light.transform.position = new Vec3(position[0], position[1], position[2]);
    }
    if (color) {
      light.color = new Vec3(color[0], color[1], color[2]);
    }
    if (intensity != null) {
      light.intensity = intensity;
    }
    scene.add(light);
    return makeResult({ nodeId: light.id });
  }

  _toolSetCamera(args) {
    const { sceneId, position, target, fov } = args;
    const scene = this._getScene(sceneId);
    const cam = new Camera('mcp_camera', fov || 50, 16 / 9);
    cam.transform.position = new Vec3(position[0], position[1], position[2]);
    cam.lookAt(new Vec3(target[0], target[1], target[2]));
    scene.add(cam);
    scene.userData.activeCamera = cam;
    return makeResult({ success: true });
  }

  _toolAddTerrain(args) {
    const { sceneId, width, depth, heightScale, seed, erosion } = args;
    const scene = this._getScene(sceneId);
    const rng = scene.userData.rng || createRNG(seed || 42);
    const actualSeed = seed != null ? seed : Math.floor(rng.next() * 100000);
    const gen = new TerrainGenerator({ width: width || 256, depth: depth || 256, seed: actualSeed, heightScale: heightScale || 50 });
    const params = { seed: actualSeed, heightScale: heightScale || 50 };
    let heightmap = gen.generateHeightmap(params);
    if (erosion) {
      heightmap = ErosionSimulator.simulate(heightmap, gen.width, gen.depth, { iterations: 200 });
    }
    const meshData = gen.generateTerrainMesh({ heightmap });
    const mesh = new Mesh('terrain');
    mesh.geometry = meshData;
    const mat = new EngineMaterial({ color: [0.22, 0.38, 0.22], roughness: 0.8 });
    mesh.material = mat;
    scene.add(mesh);
    scene.userData.terrainMesh = mesh;
    scene.userData.terrainGenerator = gen;
    return makeResult({ nodeId: mesh.id, vertexCount: meshData.positions.length / 3 });
  }

  _toolAddWater(args) {
    const { sceneId, type, size, windSpeed, seed } = args;
    const scene = this._getScene(sceneId);
    const rng = scene.userData.rng || createRNG(seed || 42);
    const actualSeed = seed != null ? seed : Math.floor(rng.next() * 100000);
    const waterSurface = new WaterSurface(type || 'tessendorf', {
      size: size || 256,
      patchSize: size || 100,
      windSpeed: windSpeed || 10,
      seed: actualSeed
    });
    waterSurface.update(0);
    const meshData = waterSurface.getMesh();
    const mesh = new Mesh('water');
    mesh.geometry = meshData;
    const waterMat = new EngineMaterial({
      color: [0.02, 0.1, 0.25],
      roughness: 0.05,
      metalness: 0.1
    });
    mesh.material = waterMat;
    scene.add(mesh);
    scene.userData.waterSurface = waterSurface;
    return makeResult({ nodeId: mesh.id });
  }

  _toolAddSky(args) {
    const { sceneId, turbidity, sunPosition, time } = args;
    const scene = this._getScene(sceneId);
    const skyDome = new SkyDome({
      turbidity: turbidity != null ? turbidity : 3,
      seed: scene.userData.seed || 42
    });
    if (sunPosition) {
      skyDome.setSunPositionFromDir(new Vec3(sunPosition[0], sunPosition[1], sunPosition[2]));
    }
    if (time != null) {
      skyDome.setTime(time);
    }
    scene.userData.skyDome = skyDome;
    scene.environment.skyColor = skyDome.atmosphere.getZenithColor();
    return makeResult({ success: true });
  }

  _toolAddTree(args) {
    const { sceneId, species, position, scale, seed } = args;
    const scene = this._getScene(sceneId);
    const rng = scene.userData.rng || createRNG(seed || 42);
    const actualSeed = seed != null ? seed : Math.floor(rng.next() * 100000);
    const treeRng = createRNG(actualSeed);
    const treeNode = generateTree(scene, species || 'oak', scale != null ? { heightScale: scale } : {}, treeRng);
    treeNode.transform.position = new Vec3(position[0], position[1], position[2]);
    scene.add(treeNode);
    const branchCount = treeNode.children.length - 1;
    return makeResult({ nodeId: treeNode.id, branchCount: Math.max(0, branchCount) });
  }

  _toolAddAudio(args) {
    const { sceneId, type, frequency, duration, position } = args;
    const scene = this._getScene(sceneId);
    const graph = new DSPGraph(44100);
    let nodeType = 'oscillator';
    let params = { waveform: type === 'noise' ? 'noise' : 'sine', frequency: frequency || 440, gain: 0.5 };
    if (type === 'noise') {
      params.waveform = 'noise';
    } else if (type === 'synth') {
      params.waveform = 'saw';
    }
    const oscId = graph.addNode(nodeType, params);
    const gainId = graph.addNode('gain', { gain: 0.3 });
    const outId = graph.addNode('output', { volume: 0.5 });
    graph.connect(oscId, gainId);
    graph.connect(gainId, outId);
    const audioNode = new SceneNode('audio_' + type, NodeType.AUDIO);
    if (position) {
      audioNode.transform.position = new Vec3(position[0], position[1], position[2]);
    }
    audioNode.components.set('dspGraph', graph);
    audioNode.components.set('dspDuration', duration || 2);
    if (!scene.userData.audioGraphs) scene.userData.audioGraphs = [];
    scene.userData.audioGraphs.push(graph);
    scene.add(audioNode);
    return makeResult({ nodeId: audioNode.id });
  }

  _toolRenderScene(args) {
    const { sceneId, width, height, format, tonemap, samples } = args;
    const scene = this._getScene(sceneId);
    const renderer = new RayMarchRenderer(width || 640, height || 360);
    if (!scene.userData.composed) {
      const config = {
        terrain: { width: 100, depth: 100, heightScale: 8 },
        sky: { timeOfDay: scene.userData.skyDome ? scene.userData.skyDome.timeOfDay : 14 },
        seed: scene.userData.seed || 42
      };
      scene.userData.composed = composeScene(config, scene.userData.rng || createRNG(42));
    }
    const composed = scene.userData.composed;
    const cam = scene.userData.activeCamera || (() => {
      const c = new Camera('default');
      c.transform.position = new Vec3(0, 5, 15);
      c.lookAt(new Vec3(0, 0, 0));
      return c;
    })();
    const camPos = [cam.transform.position.x, cam.transform.position.y, cam.transform.position.z];
    const fwd = cam.getWorldDirection ? cam.getWorldDirection() : new Vec3(0, 0, -1);
    const target = new Vec3(
      camPos[0] + fwd.x,
      camPos[1] + fwd.y,
      camPos[2] + fwd.z
    );
    const result = renderer.render(
      composed.getSDF,
      composed.getMaterial,
      camPos,
      [target.x, target.y, target.z],
      cam.fov || 50,
      scene.lights
    );
    const w = renderer.width;
    const h = renderer.height;
    const pixels = renderer.toBuffer(result.pixels);
    const fmt = format || 'png';
    const tmpPath = path.join(
      process.env.TEMP || '/tmp',
      `vengiance_${sceneId}_${Date.now()}.${fmt}`
    );
    if (fmt === 'exr') {
      savePNG(pixels, w, h, tmpPath.replace(/\.exr$/, '.ppm'));
    } else {
      savePNG(pixels, w, h, tmpPath);
    }
    const imageData = fs.readFileSync(tmpPath).toString('base64');
    try { fs.unlinkSync(tmpPath); } catch {}
    return makeResult({
      imageData,
      width: w,
      height: h,
      format: fmt
    });
  }

  _toolExportScene(args) {
    const { sceneId, format, path: outputPath } = args;
    const scene = this._getScene(sceneId);
    const exporter = new Exporter({ binary: format === 'gltf' });
    let buffer, ext;
    switch (format) {
      case 'gltf': {
        buffer = exporter.exportGLB(scene);
        ext = '.glb';
        break;
      }
      case 'obj': {
        const objStr = exporter.exportOBJ(scene);
        buffer = Buffer.from(objStr, 'utf8');
        ext = '.obj';
        break;
      }
      default: {
        const objStr = exporter.exportOBJ(scene);
        buffer = Buffer.from(objStr, 'utf8');
        ext = '.obj';
      }
    }
    const outPath = outputPath || path.join(
      process.cwd(),
      `export_${sceneId}${ext}`
    );
    fs.writeFileSync(outPath, buffer);
    const stat = fs.statSync(outPath);
    return makeResult({ path: outPath, size: stat.size, format: format || 'gltf' });
  }

  _toolAddPhysics(args) {
    const { sceneId, nodeId, mass, shape, restitution, friction } = args;
    const scene = this._getScene(sceneId);
    const node = scene.getNodeById(nodeId);
    if (!node) return makeError(`Node not found: ${nodeId}`);
    const bodyId = `body_${nodeId}`;
    node.components.set('physics', {
      bodyId,
      mass: mass || 1,
      shape: shape || 'box',
      restitution: restitution ?? 0.3,
      friction: friction ?? 0.5,
      enabled: true
    });
    if (!scene.userData.physicsBodies) scene.userData.physicsBodies = [];
    scene.userData.physicsBodies.push(node);
    return makeResult({ bodyId });
  }

  _toolAnimate(args) {
    const { sceneId, nodeId, property, keyframes, loop } = args;
    const scene = this._getScene(sceneId);
    const node = scene.getNodeById(nodeId);
    if (!node) return makeError(`Node not found: ${nodeId}`);
    const kfObjects = keyframes.map(kf => new Keyframe(kf.time, kf.value));
    const clip = new AnimationClip(`anim_${nodeId}_${property}`, keyframes[keyframes.length - 1].time, 30);
    clip.addChannel(0, property, kfObjects);
    if (!scene.userData.animationClips) scene.userData.animationClips = [];
    scene.userData.animationClips.push({ nodeId, clip, loop: !!loop });
    const duration = clip.duration;
    const trackId = `track_${nodeId}_${property}`;
    return makeResult({ trackId, duration });
  }

  async start() {
    this.registerTools();
    const transport = new StdioServerTransport();
    await this.mcpServer.connect(transport);
  }

  async stop() {
    await this.mcpServer.close();
  }
}

function createMCPServer(options) {
  return new VengianceMCPServer(options);
}

export { VengianceMCPServer, createMCPServer };
