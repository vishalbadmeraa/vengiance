// ============================================================================
// VENGIANCE Reality Generation Engine — Scene Graph
// ============================================================================
// Pure JavaScript, zero dependencies beyond core/math.js
// ============================================================================

import { Vec3, Mat4, Quat } from './math.js';

// ────────────────────────────────────────────────────────────────────────────
// UUID Helper
// ────────────────────────────────────────────────────────────────────────────

let _uuidCounter = 0;

function generateId() {
  _uuidCounter++;
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 6);
  return `${t}-${r}-${_uuidCounter}`;
}

// ────────────────────────────────────────────────────────────────────────────
// NodeType
// ────────────────────────────────────────────────────────────────────────────

const NodeType = Object.freeze({
  GROUP: 'group',
  MESH: 'mesh',
  LIGHT: 'light',
  CAMERA: 'camera',
  AUDIO: 'audio',
  PARTICLE: 'particle'
});

// ────────────────────────────────────────────────────────────────────────────
// Transform
// ────────────────────────────────────────────────────────────────────────────

class Transform {
  constructor(position, rotation, scale) {
    this.position = position ? position.clone() : new Vec3(0, 0, 0);
    this.rotation = rotation ? rotation.clone() : new Quat(0, 0, 0, 1);
    this.scale = scale ? scale.clone() : new Vec3(1, 1, 1);
  }

  getMatrix() {
    return new Mat4().compose(this.position, this.rotation, this.scale);
  }

  getWorldMatrix(parentWorld) {
    const local = this.getMatrix();
    if (parentWorld) {
      return parentWorld.clone().multiply(local);
    }
    return local;
  }

  decomposeMatrix(m) {
    m.decompose(this.position, this.rotation, this.scale);
    return this;
  }

  lookAt(target, up) {
    if (!up) up = Vec3.UP;
    const dir = new Vec3().copy(target).sub(this.position);
    if (dir.lengthSq() < 1e-10) return this;
    const zAxis = dir.clone().negate().normalize();
    const xAxis = new Vec3().copy(up).cross(zAxis);
    if (xAxis.lengthSq() < 1e-10) {
      const altUp = new Vec3(0, 0, 1);
      xAxis.copy(altUp).cross(zAxis);
    }
    xAxis.normalize();
    const yAxis = new Vec3().copy(zAxis).cross(xAxis);
    const m = new Mat4();
    const e = m.elements;
    e[0] = xAxis.x; e[1] = yAxis.x; e[2] = zAxis.x; e[3] = 0;
    e[4] = xAxis.y; e[5] = yAxis.y; e[6] = zAxis.y; e[7] = 0;
    e[8] = xAxis.z; e[9] = yAxis.z; e[10] = zAxis.z; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    this.rotation.setFromRotationMatrix(m);
    return this;
  }

  clone() {
    return new Transform(this.position, this.rotation, this.scale);
  }

  copy(t) {
    this.position.copy(t.position);
    this.rotation.copy(t.rotation);
    this.scale.copy(t.scale);
    return this;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Material
// ────────────────────────────────────────────────────────────────────────────

class Material {
  constructor(name = 'default') {
    this.name = name;
    this.baseColor = new Vec3(0.8, 0.8, 0.8);
    this.metallic = 0;
    this.roughness = 0.5;
    this.emissive = new Vec3(0, 0, 0);
    this.emissiveIntensity = 1;
    this.opacity = 1;
    this.transparent = false;
    this.normalMap = null;
    this.roughnessMap = null;
    this.metalnessMap = null;
    this.albedoMap = null;
    this.side = 'front';
    this.alphaTest = 0;
    this.envMapIntensity = 1;
    this.wireframe = false;
  }

  clone() {
    const m = new Material(this.name);
    m.baseColor.copy(this.baseColor);
    m.metallic = this.metallic;
    m.roughness = this.roughness;
    m.emissive.copy(this.emissive);
    m.emissiveIntensity = this.emissiveIntensity;
    m.opacity = this.opacity;
    m.transparent = this.transparent;
    m.normalMap = this.normalMap;
    m.roughnessMap = this.roughnessMap;
    m.metalnessMap = this.metalnessMap;
    m.albedoMap = this.albedoMap;
    m.side = this.side;
    m.alphaTest = this.alphaTest;
    m.envMapIntensity = this.envMapIntensity;
    m.wireframe = this.wireframe;
    return m;
  }

  copy(m) {
    this.name = m.name;
    this.baseColor.copy(m.baseColor);
    this.metallic = m.metallic;
    this.roughness = m.roughness;
    this.emissive.copy(m.emissive);
    this.emissiveIntensity = m.emissiveIntensity;
    this.opacity = m.opacity;
    this.transparent = m.transparent;
    this.normalMap = m.normalMap;
    this.roughnessMap = m.roughnessMap;
    this.metalnessMap = m.metalnessMap;
    this.albedoMap = m.albedoMap;
    this.side = m.side;
    this.alphaTest = m.alphaTest;
    this.envMapIntensity = m.envMapIntensity;
    this.wireframe = m.wireframe;
    return this;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// SceneNode
// ────────────────────────────────────────────────────────────────────────────

class SceneNode {
  constructor(name = 'node', type = NodeType.GROUP) {
    this.id = generateId();
    this.name = name;
    this.type = type;
    this.transform = new Transform();
    this.parent = null;
    this.children = [];
    this.components = new Map();
    this.userData = {};
    this.visible = true;
    this.enabled = true;
  }

  addChild(child) {
    if (child.parent) {
      child.parent.removeChild(child);
    }
    child.parent = this;
    this.children.push(child);
    return this;
  }

  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      child.parent = null;
    }
    return this;
  }

  getChildByName(name) {
    for (let i = 0; i < this.children.length; i++) {
      if (this.children[i].name === name) return this.children[i];
    }
    return null;
  }

  find(name) {
    if (this.name === name) return this;
    for (let i = 0; i < this.children.length; i++) {
      const result = this.children[i].find(name);
      if (result) return result;
    }
    return null;
  }

  getWorldMatrix() {
    if (this.parent) {
      return this.transform.getWorldMatrix(this.parent.getWorldMatrix());
    }
    return this.transform.getMatrix();
  }

  traverse(fn) {
    fn(this);
    for (let i = 0; i < this.children.length; i++) {
      this.children[i].traverse(fn);
    }
  }

  traverseAncestors(fn) {
    let node = this.parent;
    while (node) {
      fn(node);
      node = node.parent;
    }
  }

  getRoot() {
    let node = this;
    while (node.parent) {
      node = node.parent;
    }
    return node;
  }

  isDescendantOf(node) {
    let current = this.parent;
    while (current) {
      if (current === node) return true;
      current = current.parent;
    }
    return false;
  }

  dispose() {
    if (this.parent) {
      this.parent.removeChild(this);
    }
    for (let i = this.children.length - 1; i >= 0; i--) {
      this.children[i].dispose();
    }
    this.children.length = 0;
    this.components.clear();
    this.parent = null;
    this.transform = null;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Mesh
// ────────────────────────────────────────────────────────────────────────────

class Mesh extends SceneNode {
  constructor(name = 'mesh', geometry, material) {
    super(name, NodeType.MESH);
    this.geometry = geometry || { positions: new Float32Array(0), normals: new Float32Array(0), uvs: new Float32Array(0), indices: new Uint16Array(0) };
    this.material = material || null;
  }

  setGeometry(geo) {
    this.geometry = geo;
    return this;
  }

  setMaterial(mat) {
    this.material = mat;
    return this;
  }

  computeNormals() {
    const pos = this.geometry.positions;
    const idx = this.geometry.indices;
    if (!pos || pos.length === 0) return this;
    const vertexCount = pos.length / 3;
    const normals = new Float32Array(pos.length);
    if (!idx || idx.length === 0) {
      for (let i = 0; i < vertexCount; i++) normals[i * 3 + 1] = 1;
      this.geometry.normals = normals;
      return this;
    }
    const tempNormals = new Float32Array(pos.length);
    for (let i = 0; i < idx.length; i += 3) {
      const ia = idx[i] * 3;
      const ib = idx[i + 1] * 3;
      const ic = idx[i + 2] * 3;
      const ax = pos[ia], ay = pos[ia + 1], az = pos[ia + 2];
      const bx = pos[ib], by = pos[ib + 1], bz = pos[ib + 2];
      const cx = pos[ic], cy = pos[ic + 1], cz = pos[ic + 2];
      const ux = bx - ax, uy = by - ay, uz = bz - az;
      const vx = cx - ax, vy = cy - ay, vz = cz - az;
      const nx = uy * vz - uz * vy;
      const ny = uz * vx - ux * vz;
      const nz = ux * vy - uy * vx;
      tempNormals[ia] += nx; tempNormals[ia + 1] += ny; tempNormals[ia + 2] += nz;
      tempNormals[ib] += nx; tempNormals[ib + 1] += ny; tempNormals[ib + 2] += nz;
      tempNormals[ic] += nx; tempNormals[ic + 1] += ny; tempNormals[ic + 2] += nz;
    }
    for (let i = 0; i < vertexCount; i++) {
      const i3 = i * 3;
      let nx = tempNormals[i3], ny = tempNormals[i3 + 1], nz = tempNormals[i3 + 2];
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      if (len > 1e-8) {
        normals[i3] = nx / len;
        normals[i3 + 1] = ny / len;
        normals[i3 + 2] = nz / len;
      } else {
        normals[i3] = 0; normals[i3 + 1] = 1; normals[i3 + 2] = 0;
      }
    }
    this.geometry.normals = normals;
    return this;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Light
// ────────────────────────────────────────────────────────────────────────────

class Light extends SceneNode {
  constructor(name = 'light', lightType = 'directional') {
    super(name, NodeType.LIGHT);
    this.color = new Vec3(1, 1, 1);
    this.intensity = 1;
    this.lightType = lightType;
    this.range = 10;
    this.innerConeAngle = 0;
    this.outerConeAngle = Math.PI / 4;
    this.castShadow = false;
    this.shadowMapSize = 1024;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Camera
// ────────────────────────────────────────────────────────────────────────────

class Camera extends SceneNode {
  constructor(name = 'camera', fov = 50, aspect = 1.7777777777777777) {
    super(name, NodeType.CAMERA);
    this.fov = fov;
    this.aspect = aspect;
    this.near = 0.1;
    this.far = 10000;
    this.projectionMatrix = new Mat4();
    this.viewMatrix = new Mat4();
    this.cameraType = 'perspective';
    this.orthographicSize = 10;
    this.updateProjectionMatrix();
  }

  getProjectionMatrix() {
    if (this.cameraType === 'orthographic') {
      const halfSize = this.orthographicSize / 2;
      this.projectionMatrix.makeOrtho(
        -halfSize * this.aspect, halfSize * this.aspect,
        -halfSize, halfSize,
        this.near, this.far
      );
    } else {
      this.projectionMatrix.makePerspective(
        this.fov * Math.PI / 180, this.aspect, this.near, this.far
      );
    }
    return this.projectionMatrix;
  }

  getViewMatrix() {
    const world = this.getWorldMatrix();
    this.viewMatrix.getInverse(world);
    return this.viewMatrix;
  }

  getWorldDirection() {
    const m = this.getWorldMatrix();
    const e = m.elements;
    return new Vec3(-e[8], -e[9], -e[10]).normalize();
  }

  lookAt(target) {
    this.transform.lookAt(target);
    return this;
  }

  updateProjectionMatrix() {
    return this.getProjectionMatrix();
  }

  clone() {
    const c = new Camera(this.name + '_copy', this.fov, this.aspect);
    c.near = this.near;
    c.far = this.far;
    c.cameraType = this.cameraType;
    c.orthographicSize = this.orthographicSize;
    c.transform.copy(this.transform);
    c.visible = this.visible;
    c.enabled = this.enabled;
    return c;
  }

  copy(c) {
    this.fov = c.fov;
    this.aspect = c.aspect;
    this.near = c.near;
    this.far = c.far;
    this.cameraType = c.cameraType;
    this.orthographicSize = c.orthographicSize;
    this.transform.copy(c.transform);
    this.visible = c.visible;
    this.enabled = c.enabled;
    this.updateProjectionMatrix();
    return this;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Scene
// ────────────────────────────────────────────────────────────────────────────

class Scene {
  constructor() {
    this.root = new SceneNode('root', NodeType.GROUP);
    this.nodes = new Map();
    this.cameras = [];
    this.lights = [];
    this.sunLights = [];
    this.pointLights = [];
    this.ambientLights = [];
    this.meshes = [];
    this.environment = {
      skyColor: null,
      groundColor: null,
      ambientIntensity: 1,
      envMap: null
    };
    this.background = null;
    this.fog = null;
    this._registerNode(this.root);
  }

  _registerNode(node) {
    this.nodes.set(node.id, node);
    if (node.type === NodeType.CAMERA) this.cameras.push(node);
    if (node.type === NodeType.LIGHT) this.lights.push(node);
    if (node.type === NodeType.MESH) this.meshes.push(node);
    for (let i = 0; i < node.children.length; i++) {
      this._registerNode(node.children[i]);
    }
  }

  _unregisterNode(node) {
    this.nodes.delete(node.id);
    const ci = this.cameras.indexOf(node);
    if (ci !== -1) this.cameras.splice(ci, 1);
    const li = this.lights.indexOf(node);
    if (li !== -1) this.lights.splice(li, 1);
    const mi = this.meshes.indexOf(node);
    if (mi !== -1) this.meshes.splice(mi, 1);
    for (let i = 0; i < node.children.length; i++) {
      this._unregisterNode(node.children[i]);
    }
  }

  add(node) {
    this.root.addChild(node);
    this._registerNode(node);
    return this;
  }

  createNode(name = 'node', type = NodeType.GROUP) {
    return new SceneNode(name, type);
  }

  addLight(light) {
    if (light && light.direction !== undefined) this.sunLights.push(light);
    else if (light && light.position !== undefined) this.pointLights.push(light);
    else this.ambientLights.push(light);
    this.lights.push(light);
    return this;
  }

  remove(node) {
    if (node.parent) {
      node.parent.removeChild(node);
    }
    this._unregisterNode(node);
    return this;
  }

  getNodeById(id) {
    return this.nodes.get(id) || null;
  }

  getNodesByType(type) {
    const result = [];
    this.root.traverse(node => {
      if (node.type === type) result.push(node);
    });
    return result;
  }

  traverse(fn) {
    this.root.traverse(fn);
  }

  clear() {
    this.cameras.length = 0;
    this.lights.length = 0;
    this.meshes.length = 0;
    this.nodes.clear();
    this.root.dispose();
    this.root = new SceneNode('root', NodeType.GROUP);
    this.nodes.set(this.root.id, this.root);
    this.environment = {
      skyColor: null,
      groundColor: null,
      ambientIntensity: 1,
      envMap: null
    };
    this.background = null;
    this.fog = null;
  }

  getBounds() {
    const min = new Vec3(Infinity, Infinity, Infinity);
    const max = new Vec3(-Infinity, -Infinity, -Infinity);
    let hasGeometry = false;
    const temp = new Vec3();
    const worldPos = new Vec3();

    this.root.traverse(node => {
      if (node.type === NodeType.MESH && node.geometry && node.geometry.positions && node.geometry.positions.length > 0) {
        hasGeometry = true;
        const worldMatrix = node.getWorldMatrix();
        const pos = node.geometry.positions;
        for (let i = 0; i < pos.length; i += 3) {
          temp.x = pos[i]; temp.y = pos[i + 1]; temp.z = pos[i + 2];
          worldPos.copy(temp).applyMat4(worldMatrix);
          min.x = Math.min(min.x, worldPos.x);
          min.y = Math.min(min.y, worldPos.y);
          min.z = Math.min(min.z, worldPos.z);
          max.x = Math.max(max.x, worldPos.x);
          max.y = Math.max(max.y, worldPos.y);
          max.z = Math.max(max.z, worldPos.z);
        }
      }
    });

    if (!hasGeometry) {
      min.x = 0; min.y = 0; min.z = 0;
      max.x = 0; max.y = 0; max.z = 0;
    }

    const center = new Vec3(
      (min.x + max.x) / 2,
      (min.y + max.y) / 2,
      (min.z + max.z) / 2
    );
    const radius = center.distanceTo(max);

    return { min, max, center, radius };
  }

  toJSON() {
    const serializeVec3 = (v) => v ? [v.x, v.y, v.z] : null;
    const serializeQuat = (q) => q ? [q.x, q.y, q.z, q.w] : null;
    const serializeMat4 = (m) => m ? Array.from(m.elements) : null;

    const serializeNode = (node) => {
      const data = {
        id: node.id,
        name: node.name,
        type: node.type,
        visible: node.visible,
        enabled: node.enabled,
        transform: {
          position: serializeVec3(node.transform.position),
          rotation: serializeQuat(node.transform.rotation),
          scale: serializeVec3(node.transform.scale)
        },
        components: Array.from(node.components.entries()),
        children: []
      };

      if (node.type === NodeType.MESH) {
        const mesh = node;
        data.geometry = null;
        if (mesh.geometry) {
          data.geometry = {};
          if (mesh.geometry.positions) data.geometry.positions = Array.from(mesh.geometry.positions);
          if (mesh.geometry.normals) data.geometry.normals = Array.from(mesh.geometry.normals);
          if (mesh.geometry.uvs) data.geometry.uvs = Array.from(mesh.geometry.uvs);
          if (mesh.geometry.indices) data.geometry.indices = Array.from(mesh.geometry.indices);
        }
        data.material = mesh.material ? {
          name: mesh.material.name,
          baseColor: serializeVec3(mesh.material.baseColor),
          metallic: mesh.material.metallic,
          roughness: mesh.material.roughness,
          emissive: serializeVec3(mesh.material.emissive),
          emissiveIntensity: mesh.material.emissiveIntensity,
          opacity: mesh.material.opacity,
          transparent: mesh.material.transparent,
          side: mesh.material.side,
          alphaTest: mesh.material.alphaTest,
          envMapIntensity: mesh.material.envMapIntensity,
          wireframe: mesh.material.wireframe
        } : null;
      }

      if (node.type === NodeType.LIGHT) {
        const light = node;
        data.color = serializeVec3(light.color);
        data.intensity = light.intensity;
        data.lightType = light.lightType;
        data.range = light.range;
        data.innerConeAngle = light.innerConeAngle;
        data.outerConeAngle = light.outerConeAngle;
        data.castShadow = light.castShadow;
        data.shadowMapSize = light.shadowMapSize;
      }

      if (node.type === NodeType.CAMERA) {
        const cam = node;
        data.fov = cam.fov;
        data.aspect = cam.aspect;
        data.near = cam.near;
        data.far = cam.far;
        data.cameraType = cam.cameraType;
        data.orthographicSize = cam.orthographicSize;
        data.projectionMatrix = serializeMat4(cam.projectionMatrix);
        data.viewMatrix = serializeMat4(cam.viewMatrix);
      }

      for (let i = 0; i < node.children.length; i++) {
        data.children.push(serializeNode(node.children[i]));
      }

      return data;
    };

    const fogData = this.fog ? {
      type: this.fog.type,
      density: this.fog.density,
      near: this.fog.near,
      far: this.fog.far,
      color: serializeVec3(this.fog.color)
    } : null;

    return {
      root: serializeNode(this.root),
      environment: {
        skyColor: serializeVec3(this.environment.skyColor),
        groundColor: serializeVec3(this.environment.groundColor),
        ambientIntensity: this.environment.ambientIntensity
      },
      background: serializeVec3(this.background),
      fog: fogData
    };
  }

  fromJSON(json) {
    this.clear();

    const parseVec3 = (arr) => arr ? new Vec3(arr[0], arr[1], arr[2]) : null;
    const parseQuat = (arr) => arr ? new Quat(arr[0], arr[1], arr[2], arr[3]) : null;

    const deserializeNode = (data, parent) => {
      let node;

      switch (data.type) {
        case NodeType.MESH: {
          node = new Mesh(data.name);
          if (data.geometry) {
            const geo = {};
            if (data.geometry.positions) geo.positions = new Float32Array(data.geometry.positions);
            if (data.geometry.normals) geo.normals = new Float32Array(data.geometry.normals);
            if (data.geometry.uvs) geo.uvs = new Float32Array(data.geometry.uvs);
            if (data.geometry.indices) {
              const arr = data.geometry.indices;
              geo.indices = arr.length > 65535 ? new Uint32Array(arr) : new Uint16Array(arr);
            }
            node.geometry = geo;
          }
          if (data.material) {
            const mat = new Material(data.material.name);
            mat.baseColor = parseVec3(data.material.baseColor) || mat.baseColor;
            mat.metallic = data.material.metallic ?? mat.metallic;
            mat.roughness = data.material.roughness ?? mat.roughness;
            mat.emissive = parseVec3(data.material.emissive) || mat.emissive;
            mat.emissiveIntensity = data.material.emissiveIntensity ?? mat.emissiveIntensity;
            mat.opacity = data.material.opacity ?? mat.opacity;
            mat.transparent = data.material.transparent ?? mat.transparent;
            mat.side = data.material.side || mat.side;
            mat.alphaTest = data.material.alphaTest ?? mat.alphaTest;
            mat.envMapIntensity = data.material.envMapIntensity ?? mat.envMapIntensity;
            mat.wireframe = data.material.wireframe ?? mat.wireframe;
            node.material = mat;
          }
          break;
        }
        case NodeType.LIGHT: {
          node = new Light(data.name, data.lightType || 'directional');
          if (data.color) node.color = parseVec3(data.color);
          if (data.intensity != null) node.intensity = data.intensity;
          if (data.range != null) node.range = data.range;
          if (data.innerConeAngle != null) node.innerConeAngle = data.innerConeAngle;
          if (data.outerConeAngle != null) node.outerConeAngle = data.outerConeAngle;
          if (data.castShadow != null) node.castShadow = data.castShadow;
          if (data.shadowMapSize != null) node.shadowMapSize = data.shadowMapSize;
          break;
        }
        case NodeType.CAMERA: {
          node = new Camera(data.name, data.fov, data.aspect);
          if (data.near != null) node.near = data.near;
          if (data.far != null) node.far = data.far;
          if (data.cameraType) node.cameraType = data.cameraType;
          if (data.orthographicSize != null) node.orthographicSize = data.orthographicSize;
          if (data.projectionMatrix) node.projectionMatrix = new Mat4().copy({ elements: new Float64Array(data.projectionMatrix) });
          if (data.viewMatrix) node.viewMatrix = new Mat4().copy({ elements: new Float64Array(data.viewMatrix) });
          break;
        }
        default: {
          node = new SceneNode(data.name, data.type || NodeType.GROUP);
        }
      }

      node.id = data.id || node.id;
      node.visible = data.visible != null ? data.visible : true;
      node.enabled = data.enabled != null ? data.enabled : true;
      node.components = new Map(data.components || []);

      if (data.transform) {
        if (data.transform.position) node.transform.position = parseVec3(data.transform.position);
        if (data.transform.rotation) node.transform.rotation = parseQuat(data.transform.rotation);
        if (data.transform.scale) node.transform.scale = parseVec3(data.transform.scale);
      }

      if (parent) {
        parent.addChild(node);
      }

      if (data.children) {
        for (let i = 0; i < data.children.length; i++) {
          deserializeNode(data.children[i], node);
        }
      }

      return node;
    };

    this.root = deserializeNode(json.root, null);

    if (json.environment) {
      this.environment.skyColor = parseVec3(json.environment.skyColor);
      this.environment.groundColor = parseVec3(json.environment.groundColor);
      if (json.environment.ambientIntensity != null) this.environment.ambientIntensity = json.environment.ambientIntensity;
    }

    this.background = parseVec3(json.background);

    if (json.fog) {
      this.fog = {
        type: json.fog.type || 'none',
        density: json.fog.density,
        near: json.fog.near,
        far: json.fog.far,
        color: parseVec3(json.fog.color) || new Vec3(0.5, 0.5, 0.5)
      };
    }

    this.nodes.clear();
    this.cameras.length = 0;
    this.lights.length = 0;
    this.meshes.length = 0;
    this.root.traverse(n => {
      this.nodes.set(n.id, n);
      if (n.type === NodeType.CAMERA) this.cameras.push(n);
      if (n.type === NodeType.LIGHT) this.lights.push(n);
      if (n.type === NodeType.MESH) this.meshes.push(n);
    });

    return this;
  }

  clone() {
    const json = this.toJSON();
    const scene = new Scene();
    scene.fromJSON(json);
    return scene;
  }

  dispose() {
    this.clear();
    this.environment = null;
    this.background = null;
    this.fog = null;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Exports
// ────────────────────────────────────────────────────────────────────────────

export { SceneNode, Scene, Transform, Light, Camera, Mesh, Material, NodeType };
