import * as THREE from 'three';

const DEFAULT_OPTIONS = {
  lodDistances: [30, 100],
  fadeDistance: 5,
  updateInterval: 0.1,
  hysteresis: 2,
  maxTreesPerLOD: [50, 100, 200],
  crossfadeDuration: 0.3,
};

export function computeLODLevel(distance, thresholds) {
  if (distance < thresholds[0]) return 0;
  if (distance < thresholds[1]) return 1;
  return 2;
}

export function setMeshAlpha(mesh, alpha) {
  if (!mesh) return;
  mesh.traverse((child) => {
    if (!child.isMesh) return;
    const mat = child.material;
    if (mat.transparent !== true) {
      mat.transparent = true;
      mat.depthWrite = false;
    }
    mat.opacity = alpha;
    mat.needsUpdate = true;
  });
}

export function createLODCrossfadeMaterial(options = {}) {
  const uniforms = {
    alpha: { value: 1.0 },
    map: { value: options.map || null },
  };

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: options.side !== undefined ? options.side : THREE.FrontSide,
    uniforms,
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */`
      uniform float alpha;
      uniform sampler2D map;
      varying vec2 vUv;
      void main() {
        vec4 color = texture2D(map, vUv);
        gl_FragColor = vec4(color.rgb, color.a * alpha);
      }
    `,
  });
}

export class TreeLODManager {
  constructor(camera, options = {}) {
    this.camera = camera;
    this.options = { ...DEFAULT_OPTIONS, ...options };
    this.trees = new Map();
    this.updateTimer = 0;
    this.lodCounts = [0, 0, 0];
  }

  registerTree(treeId, position, fullMesh, reducedMesh, impostorMesh) {
    const pos = position instanceof THREE.Vector3
      ? position
      : new THREE.Vector3(position[0], position[1], position[2]);

    fullMesh.visible = false;
    reducedMesh.visible = false;
    impostorMesh.visible = true;

    this.trees.set(treeId, {
      position: pos,
      meshes: [fullMesh, reducedMesh, impostorMesh],
      currentLOD: 2,
      targetLOD: 2,
      fadeProgress: 0,
      fading: false,
    });

    this._recalcCounts();
  }

  unregisterTree(treeId) {
    const tree = this.trees.get(treeId);
    if (tree) {
      tree.meshes.forEach((m) => { m.visible = false; });
      this.trees.delete(treeId);
      this._recalcCounts();
    }
  }

  update(deltaTime) {
    this.updateTimer += deltaTime;
    if (this.updateTimer < this.options.updateInterval) return;
    const dt = this.updateTimer;
    this.updateTimer = 0;

    const cameraPos = this.camera.position;
    const { lodDistances, hysteresis, crossfadeDuration } = this.options;

    for (const [treeId, tree] of this.trees) {
      const distance = cameraPos.distanceTo(tree.position);

      let newLOD = computeLODLevel(distance, lodDistances);

      if (newLOD > tree.currentLOD) {
        const switchDist = lodDistances[newLOD - 1] + hysteresis;
        if (distance < switchDist) continue;
      } else if (newLOD < tree.currentLOD) {
        const switchDist = lodDistances[newLOD] - hysteresis;
        if (distance > switchDist) continue;
      }

      if (newLOD !== tree.targetLOD) {
        if (this._canAddToLOD(newLOD)) {
          tree.targetLOD = newLOD;
          tree.fadeProgress = 0;
          tree.fading = true;
        }
      }

      if (tree.fading) {
        tree.fadeProgress += dt / crossfadeDuration;

        const fromMesh = tree.meshes[tree.currentLOD];
        const toMesh = tree.meshes[tree.targetLOD];

        fromMesh.visible = true;
        toMesh.visible = true;

        const alpha = Math.min(tree.fadeProgress, 1.0);
        setMeshAlpha(fromMesh, 1.0 - alpha);
        setMeshAlpha(toMesh, alpha);

        if (tree.fadeProgress >= 1.0) {
          fromMesh.visible = false;
          fromMesh.traverse((c) => {
            if (c.isMesh) {
              c.material.opacity = 1.0;
              c.material.transparent = false;
              c.material.depthWrite = true;
              c.material.needsUpdate = true;
            }
          });

          toMesh.visible = true;
          toMesh.traverse((c) => {
            if (c.isMesh) {
              c.material.opacity = 1.0;
              c.material.transparent = false;
              c.material.depthWrite = true;
              c.material.needsUpdate = true;
            }
          });

          tree.currentLOD = tree.targetLOD;
          tree.fadeProgress = 0;
          tree.fading = false;

          this._recalcCounts();
        }
      }
    }
  }

  getTreeLOD(treeId) {
    const tree = this.trees.get(treeId);
    return tree ? tree.currentLOD : -1;
  }

  _canAddToLOD(level) {
    const max = this.options.maxTreesPerLOD[level];
    if (max <= 0) return true;
    return this.lodCounts[level] < max;
  }

  _recalcCounts() {
    this.lodCounts = [0, 0, 0];
    for (const tree of this.trees.values()) {
      if (tree.currentLOD >= 0 && tree.currentLOD < 3) {
        this.lodCounts[tree.currentLOD]++;
      }
    }
  }
}
