import * as THREE from 'three';

/**
 * Creates a camera-facing billboard quad.
 * @param {THREE.Vector3} position - World position
 * @param {number} size - Quad size in world units
 * @param {object} options - Configuration
 * @returns {THREE.Mesh}
 */
export function createBillboardQuad(position, size, options = {}) {
  const geometry = new THREE.PlaneGeometry(size, size);

  const material = options.material || new THREE.MeshBasicMaterial({
    map: options.texture || null,
    transparent: true,
    alphaTest: options.alphaTest ?? 0.5,
    side: THREE.DoubleSide,
    depthWrite: options.depthWrite ?? false,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  mesh.renderOrder = options.renderOrder ?? 0;
  mesh.userData.billboard = true;
  mesh.userData.billboardMode = options.mode || 'billboard';
  mesh.userData.size = size;
  mesh.userData.sizeAttenuation = options.sizeAttenuation ?? true;

  return mesh;
}

/**
 * Creates an impostor billboard group using an atlas texture.
 * @param {THREE.Vector3} position - World position
 * @param {object} atlas - Atlas descriptor with texture, views, size
 * @param {object} options - Configuration
 * @returns {THREE.Group}
 */
export function createBillboardGroup(position, atlas, options = {}) {
  const group = new THREE.Group();
  group.position.copy(position);
  group.renderOrder = options.renderOrder ?? 0;

  const size = options.size || 5;
  const geometry = new THREE.PlaneGeometry(size, size);

  const material = createImpostorMaterial(atlas);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.billboard = true;
  mesh.userData.atlasMaterial = true;
  mesh.userData.billboardMode = options.mode || 'billboard';
  mesh.userData.size = size;
  mesh.userData.sizeAttenuation = options.sizeAttenuation ?? true;

  group.add(mesh);
  return group;
}

/**
 * Updates an array of billboards to face the camera each frame.
 * Handles both simple billboards and atlas-based impostors.
 * @param {Array} billboards - Array of billboard Mesh or Group objects
 * @param {THREE.Vector3} cameraPosition - Camera world position
 * @param {THREE.Quaternion} [cameraQuaternion] - Camera quaternion for facing
 */
export function updateBillboards(billboards, cameraPosition, cameraQuaternion) {
  for (let i = 0; i < billboards.length; i++) {
    const billboard = billboards[i];

    if (!billboard.userData.billboard) continue;
    if (billboard.userData.billboardMode === 'fixed') continue;

    if (cameraQuaternion) {
      billboard.quaternion.copy(cameraQuaternion);
    }

    if (billboard.userData.atlasMaterial && billboard.children.length > 0) {
      const child = billboard.children[0];
      if (child.material && child.material.uniforms) {
        const dir = _tempVec3.subVectors(cameraPosition, billboard.position).normalize();
        const theta = Math.atan2(dir.x, dir.z);
        const phi = Math.acos(THREE.MathUtils.clamp(dir.y, -1, 1));

        if (child.material.uniforms.blendAngle) {
          child.material.uniforms.blendAngle.value = theta;
        }
        if (child.material.uniforms.blendElev) {
          child.material.uniforms.blendElev.value = phi;
        }
      }
    }

    if (billboard.userData.sizeAttenuation) {
      const dist = billboard.position.distanceTo(cameraPosition);
      if (dist > 0.01) {
        const scale = billboard.userData.size / dist;
        const clamped = Math.max(scale, 0.01);
        billboard.scale.setScalar(clamped);
      }
    }
  }
}

/**
 * Creates a tree billboard using an impostor atlas.
 * @param {THREE.Vector3} position - Tree base position
 * @param {object} atlas - Atlas from impostor-atlas.js
 * @param {number} canopyRadius - Radius of the tree canopy
 * @param {object} options - Additional configuration
 * @returns {THREE.Group}
 */
export function createTreeBillboard(position, atlas, canopyRadius, options = {}) {
  const quadSize = canopyRadius * 2;
  const group = createBillboardGroup(position, atlas, {
    ...options,
    size: quadSize,
  });

  group.userData.treeBillboard = true;
  group.userData.canopyRadius = canopyRadius;

  return group;
}

/**
 * Creates a ShaderMaterial that samples an impostor atlas
 * based on camera angle relative to the billboard.
 * @param {object} atlas - { texture, views, size }
 * @returns {THREE.ShaderMaterial}
 */
function createImpostorMaterial(atlas) {
  const views = atlas.views || 8;
  const atlasW = atlas.size?.width || 1024;
  const atlasH = atlas.size?.height || 1024;

  return new THREE.ShaderMaterial({
    uniforms: {
      uAtlas: { value: atlas.texture },
      uViews: { value: views },
      uAtlasSize: { value: new THREE.Vector2(atlasW, atlasH) },
      blendAngle: { value: 0 },
      blendElev: { value: Math.PI / 2 },
      uAlphaTest: { value: 0.5 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D uAtlas;
      uniform float uViews;
      uniform vec2 uAtlasSize;
      uniform float blendAngle;
      uniform float blendElev;
      uniform float uAlphaTest;
      varying vec2 vUv;

      void main() {
        float normAngle = (blendAngle / 6.2831853 + 0.5);
        float viewIndex = floor(normAngle * uViews + 0.5);
        float nextIndex = mod(viewIndex + 1.0, uViews);

        float blend = fract(normAngle * uViews + 0.5);

        float viewW = uAtlasSize.x / uViews;
        float viewH = uAtlasSize.y / max(floor(uAtlasSize.y / uAtlasSize.x), 1.0);

        float row = floor(viewIndex / uViews);
        float col = mod(viewIndex, uViews);

        vec2 uvA = vec2(
          (col * viewW + vUv.x * viewW) / uAtlasSize.x,
          (row * viewH + vUv.y * viewH) / uAtlasSize.y
        );

        float nextRow = floor(nextIndex / uViews);
        float nextCol = mod(nextIndex, uViews);

        vec2 uvB = vec2(
          (nextCol * viewW + vUv.x * viewW) / uAtlasSize.x,
          (nextRow * viewH + vUv.y * viewH) / uAtlasSize.y
        );

        vec4 colorA = texture2D(uAtlas, uvA);
        vec4 colorB = texture2D(uAtlas, uvB);

        vec4 color = mix(colorA, colorB, blend);

        if (color.a < uAlphaTest) discard;

        gl_FragColor = color;
      }
    `,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    alphaTest: 0.5,
  });
}

const _tempVec3 = new THREE.Vector3();
