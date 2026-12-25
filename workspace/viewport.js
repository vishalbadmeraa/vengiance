// ============================================================================
// VENGIANCE Creator Workspace — WebGL Viewport
// Self-contained browser-side script for 3D viewport panel
// ============================================================================

function generateViewportJS() {
  return `
(function() {
  'use strict';

  // ---- Global VENGIANCE EventBus & Scene Registry ----
  window.VENGIANCE = window.VENGIANCE || {};
  window.VENGIANCE.EventBus = window.VENGIANCE.EventBus || {
    _listeners: {},
    on: function(event, cb) { if (!this._listeners[event]) this._listeners[event] = []; this._listeners[event].push(cb); return this; },
    off: function(event, cb) { if (!this._listeners[event]) return; this._listeners[event] = this._listeners[event].filter(function(l) { return l !== cb; }); return this; },
    emit: function(event, data) { if (!this._listeners[event]) return; this._listeners[event].forEach(function(cb) { cb(data); }); return this; }
  };
  window.VENGIANCE.SceneObjects = window.VENGIANCE.SceneObjects || {};

  // ---- Blueprint API — scene manipulation for blueprint engine ----
  window.VENGIANCE.blueprintAPI = window.VENGIANCE.blueprintAPI || {
    getObject: function(name) { return window.VENGIANCE.SceneObjects[name]; },
    getPosition: function(name) {
      var o = this.getObject(name);
      return o ? [o.position.x, o.position.y, o.position.z] : null;
    },
    getRotation: function(name) {
      var o = this.getObject(name);
      return o ? [o.rotation.x, o.rotation.y, o.rotation.z] : null;
    },
    setPosition: function(name, x, y, z) {
      var o = this.getObject(name);
      if (o) { o.position.set(x, y, z); } else { this.log('Blueprint: object "' + name + '" not found', 'error'); }
    },
    setRotation: function(name, x, y, z) {
      var o = this.getObject(name);
      if (o) { o.rotation.set(x, y, z); } else { this.log('Blueprint: object "' + name + '" not found', 'error'); }
    },
    setScale: function(name, x, y, z) {
      var o = this.getObject(name);
      if (o) { o.scale.set(x, y, z); } else { this.log('Blueprint: object "' + name + '" not found', 'error'); }
    },
    setVisible: function(name, visible) {
      var o = this.getObject(name);
      if (o) { o.visible = visible; } else { this.log('Blueprint: object "' + name + '" not found', 'error'); }
    },
    setColor: function(name, r, g, b) {
      var o = this.getObject(name);
      if (o && o.material) { o.material.color.setRGB(r, g, b); } else if (o) {
        this.log('Blueprint: object "' + name + '" has no material color', 'warn');
      } else { this.log('Blueprint: object "' + name + '" not found', 'error'); }
    },
    createPrimitive: function(type, name) {
      var THREE = window.THREE;
      if (!THREE) { this.log('Blueprint: THREE not available', 'error'); return null; }
      var geo, mat = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.5, metalness: 0.1 });
      switch (type) {
        case 'box': geo = new THREE.BoxGeometry(1, 1, 1); break;
        case 'sphere': geo = new THREE.SphereGeometry(0.5, 24, 16); break;
        case 'plane': geo = new THREE.PlaneGeometry(2, 2); break;
        default: this.log('Blueprint: unknown primitive "' + type + '"', 'error'); return null;
      }
      var mesh = new THREE.Mesh(geo, mat);
      mesh.name = name || (type + '_' + Date.now());
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      var scene = window.VENGIANCE.sceneViewport || null;
      if (scene) { scene.add(mesh); }
      window.VENGIANCE.SceneObjects[mesh.name] = mesh;
      this.log('Blueprint: created "' + mesh.name + '" (' + type + ')', 'success');
      return mesh.name;
    },
    removeObject: function(name) {
      var o = this.getObject(name);
      if (o) {
        if (o.parent) o.parent.remove(o);
        delete window.VENGIANCE.SceneObjects[name];
        this.log('Blueprint: removed "' + name + '"', 'info');
      } else { this.log('Blueprint: cannot remove "' + name + '" — not found', 'error'); }
    },
    log: function(msg, type) {
      window.VENGIANCE.EventBus.emit('blueprint:log', { message: msg, type: type || 'info' });
    }
  };

  // --------------------------------------------------------------------------
  // Constants
  // --------------------------------------------------------------------------
  const GIZMO_SENSITIVITY = 0.01;
  const ORBIT_SENSITIVITY = 0.005;
  const PAN_SENSITIVITY = 0.002;
  const ZOOM_SENSITIVITY = 0.1;
  const FLY_SPEED = 0.08;
  const FLY_FAST_MULTIPLIER = 3;
  const GRID_DEFAULT_SPACING = 1.0;
  const GRID_DEFAULT_SIZE = 50;
  const NEAR_PLANE = 0.01;
  const FAR_PLANE = 10000;
  const FOV = 45;
  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 1000;
  const GIZMO_SIZE = 0.15;
  const OUTLINE_SCALE = 1.02;
  const MAX_FPS_SAMPLES = 60;
  const ORBIT_DAMPING = 0.92;
  const ZOOM_DAMPING = 0.85;
  const PAN_DAMPING = 0.85;
  const MIN_VELOCITY = 0.0001;

  // --------------------------------------------------------------------------
  // Grid Shader — infinite grid with distance fade
  // --------------------------------------------------------------------------
  const GRID_VERTEX_SHADER = \`#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    uniform mat4 uView;
    uniform mat4 uProjection;
    uniform float uGridSpacing;
    uniform float uGridSize;
    uniform vec3 uGridCenter;
    out vec3 vWorldPos;
    out float vFade;

    void main() {
      vWorldPos = aPosition * uGridSize + uGridCenter;
      vec4 viewPos = uView * vec4(vWorldPos, 1.0);
      gl_Position = uProjection * viewPos;
      float dist = length(vWorldPos.xz);
      vFade = 1.0 - smoothstep(uGridSize * 0.4, uGridSize * 0.5, dist);
    }
  \`;

  const GRID_FRAGMENT_SHADER = \`#version 300 es
    precision highp float;
    in vec3 vWorldPos;
    in float vFade;
    uniform vec4 uGridColor;
    uniform vec4 uGridColorMajor;
    uniform float uGridSpacing;
    uniform float uGridSize;
    uniform float uCameraY;
    out vec4 fragColor;

    float gridLine(float coord, float lineWidth) {
      float d = abs(fract(coord - 0.5) - 0.5);
      return 1.0 - smoothstep(lineWidth, lineWidth + fwidth(coord), d);
    }

    void main() {
      vec2 coord = vWorldPos.xz / uGridSpacing;
      float minor = gridLine(coord.x, 0.5) + gridLine(coord.y, 0.5);
      float major = gridLine(coord.x * 0.2, 0.5) + gridLine(coord.y * 0.2, 0.5);
      major = min(major, 1.0);
      minor = min(minor, 1.0);
      float lineAlpha = max(minor * 0.3, major * 0.8);
      float fade = vFade;
      float heightFade = 1.0 - smoothstep(0.0, 2.0, abs(uCameraY) * 0.1);
      fade *= heightFade;
      vec4 col = mix(uGridColor, uGridColorMajor, major);
      fragColor = vec4(col.rgb, col.a * lineAlpha * fade);
    }
  \`;

  // --------------------------------------------------------------------------
  // PBR Shader — metallic-roughness with IBL
  // --------------------------------------------------------------------------
  const PBR_VERTEX_SHADER = \`#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    layout(location = 2) in vec2 aUV;
    layout(location = 3) in vec3 aTangent;
    uniform mat4 uModel;
    uniform mat4 uView;
    uniform mat4 uProjection;
    uniform mat3 uNormalMatrix;
    out vec3 vWorldPos;
    out vec3 vNormal;
    out vec2 vUV;
    out vec3 vTangent;
    out vec3 vBitangent;

    void main() {
      vec4 worldPos = uModel * vec4(aPosition, 1.0);
      vWorldPos = worldPos.xyz;
      vNormal = normalize(uNormalMatrix * aNormal);
      vUV = aUV;
      vTangent = normalize(uNormalMatrix * aTangent);
      vBitangent = cross(vNormal, vTangent);
      gl_Position = uProjection * uView * worldPos;
    }
  \`;

  const PBR_FRAGMENT_SHADER = \`#version 300 es
    precision highp float;
    in vec3 vWorldPos;
    in vec3 vNormal;
    in vec2 vUV;
    in vec3 vTangent;
    in vec3 vBitangent;
    uniform vec3 uAlbedo;
    uniform float uMetallic;
    uniform float uRoughness;
    uniform vec3 uCameraPos;
    uniform vec3 uLightDir;
    uniform vec3 uLightColor;
    uniform samplerCube uIrradianceMap;
    uniform samplerCube uPrefilterMap;
    uniform sampler2D uBRDF_LUT;
    uniform bool uHasIBL;
    out vec4 fragColor;

    const float PI = 3.14159265359;

    float DistributionGGX(vec3 N, vec3 H, float roughness) {
      float a = roughness * roughness;
      float a2 = a * a;
      float NdotH = max(dot(N, H), 0.0);
      float NdotH2 = NdotH * NdotH;
      float denom = NdotH2 * (a2 - 1.0) + 1.0;
      return a2 / (PI * denom * denom);
    }

    float GeometrySchlickGGX(float NdotV, float roughness) {
      float r = roughness + 1.0;
      float k = (r * r) / 8.0;
      return NdotV / (NdotV * (1.0 - k) + k);
    }

    float GeometrySmith(vec3 N, vec3 V, vec3 L, float roughness) {
      float NdotV = max(dot(N, V), 0.0);
      float NdotL = max(dot(N, L), 0.0);
      float ggx1 = GeometrySchlickGGX(NdotV, roughness);
      float ggx2 = GeometrySchlickGGX(NdotL, roughness);
      return ggx1 * ggx2;
    }

    vec3 FresnelSchlick(float cosTheta, vec3 F0) {
      return F0 + (1.0 - F0) * pow(clamp(1.0 - cosTheta, 0.0, 1.0), 5.0);
    }

    void main() {
      vec3 N = normalize(vNormal);
      vec3 V = normalize(uCameraPos - vWorldPos);
      vec3 L = normalize(uLightDir);
      vec3 H = normalize(V + L);

      vec3 F0 = mix(vec3(0.04), uAlbedo, uMetallic);

      float NDF = DistributionGGX(N, H, uRoughness);
      float G = GeometrySmith(N, V, L, uRoughness);
      vec3 F = FresnelSchlick(max(dot(H, V), 0.0), F0);

      vec3 kS = F;
      vec3 kD = (vec3(1.0) - kS) * (1.0 - uMetallic);

      float NdotL = max(dot(N, L), 0.0);
      vec3 numerator = NDF * G * F;
      float denominator = 4.0 * max(dot(N, V), 0.0) * NdotL + 0.001;
      vec3 specular = numerator / denominator;

      vec3 Lo = (kD * uAlbedo / PI + specular) * uLightColor * NdotL;

      vec3 ambient = vec3(0.03) * uAlbedo;
      if (uHasIBL) {
        vec3 F_env = FresnelSchlick(max(dot(N, V), 0.0), F0);
        vec3 kD_env = (1.0 - F_env) * (1.0 - uMetallic);
        vec3 irradiance = texture(uIrradianceMap, N).rgb;
        ambient = kD_env * irradiance * uAlbedo;
        vec3 R = reflect(-V, N);
        float mipLevel = uRoughness * 4.0;
        vec3 prefiltered = textureLod(uPrefilterMap, R, mipLevel).rgb;
        vec2 brdf = texture(uBRDF_LUT, vec2(max(dot(N, V), 0.0), uRoughness)).rgb;
        vec3 specular_env = prefiltered * (F_env * brdf.x + brdf.y);
        ambient += specular_env;
      }

      vec3 color = ambient + Lo;
      color = color / (color + vec3(1.0));
      color = pow(color, vec3(1.0 / 2.2));
      fragColor = vec4(color, 1.0);
    }
  \`;

  // --------------------------------------------------------------------------
  // Outline Shader — selection highlight
  // --------------------------------------------------------------------------
  const OUTLINE_VERTEX_SHADER = \`#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    layout(location = 1) in vec3 aNormal;
    uniform mat4 uModel;
    uniform mat4 uView;
    uniform mat4 uProjection;
    uniform float uOutlineWidth;
    void main() {
      vec3 expanded = aPosition + aNormal * uOutlineWidth;
      gl_Position = uProjection * uView * uModel * vec4(expanded, 1.0);
    }
  \`;

  const OUTLINE_FRAGMENT_SHADER = \`#version 300 es
    precision highp float;
    uniform vec3 uOutlineColor;
    out vec4 fragColor;
    void main() {
      fragColor = vec4(uOutlineColor, 0.8);
    }
  \`;

  // --------------------------------------------------------------------------
  // Gizmo Shader — axis handles + rings
  // --------------------------------------------------------------------------
  const GIZMO_VERTEX_SHADER = \`#version 300 es
    precision highp float;
    layout(location = 0) in vec3 aPosition;
    uniform mat4 uMVP;
    void main() {
      gl_Position = uMVP * vec4(aPosition, 1.0);
    }
  \`;

  const GIZMO_FRAGMENT_SHADER = \`#version 300 es
    precision highp float;
    uniform vec3 uGizmoColor;
    uniform float uAlpha;
    out vec4 fragColor;
    void main() {
      fragColor = vec4(uGizmoColor, uAlpha);
    }
  \`;

  // --------------------------------------------------------------------------
  // WebGL State & Helpers
  // --------------------------------------------------------------------------
  class Viewport {
    constructor(canvas) {
      this.canvas = canvas;
      this.gl = null;
      this.version = 0;
      this.shaders = {};
      this.programs = {};
      this.buffers = {};
      this.textures = {};
      this.framebuffers = {};
      this.quadVAO = null;

      this.width = canvas.clientWidth;
      this.height = canvas.clientHeight;
      this.dpr = window.devicePixelRatio || 1;

      this.camera = {
        position: [5, 5, 5],
        target: [0, 0, 0],
        up: [0, 1, 0],
        fov: FOV,
        near: NEAR_PLANE,
        far: FAR_PLANE,
        orbit: { distance: 7.07, theta: Math.PI / 4, phi: Math.PI / 4 },
        fly: { yaw: -Math.PI / 4, pitch: -0.61 },
        orbitVelocity: { theta: 0, phi: 0 },
        zoomVelocity: 0,
        panVelocity: [0, 0, 0],
        targetLerp: null
      };

      this.grid = {
        spacing: GRID_DEFAULT_SPACING,
        size: GRID_DEFAULT_SIZE,
        center: [0, 0, 0],
        visible: true,
        colorMajor: [0.5, 0.5, 0.5, 1.0],
        colorMinor: [0.35, 0.35, 0.35, 0.4]
      };

      this.renderMode = 'solid';
      this.scene = { meshes: [], lights: [], materials: [] };
      this.selectedMeshId = null;
      this.gizmoMode = 'translate';
      this.gizmoAxis = null;
      this.showLOD = false;
      this.showStats = true;

      this.input = {
        mouse: { x: 0, y: 0, dx: 0, dy: 0, buttons: 0 },
        keys: {},
        orbiting: false,
        panning: false,
        flying: false,
        lastTime: 0,
        dt: 0
      };

      this.stats = { fps: 0, triangles: 0, drawCalls: 0, frameTime: 0 };
      this.fpsSamples = [];
      this.rafId = null;
      this.running = false;

      this._mat4 = {
        perspective: this._perspective.bind(this),
        lookAt: this._lookAt.bind(this),
        multiply: this._multiply.bind(this),
        invert: this._invert.bind(this),
        identity: this._identity.bind(this),
        translate: this._translate.bind(this),
        scale: this._scale.bind(this),
        rotateX: this._rotateX.bind(this),
        rotateY: this._rotateY.bind(this),
        rotateZ: this._rotateZ.bind(this),
        normalMatrix: this._normalMatrix.bind(this)
      };
    }

    // ---- Matrix Utilities (column-major Float32Array) ----
    _identity() {
      return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
    }
    _perspective(fovY, aspect, near, far) {
      const f = 1.0 / Math.tan(fovY / 2);
      const nf = 1 / (near - far);
      return new Float32Array([
        f/aspect,0,0,0, 0,f,0,0, 0,0,(far+near)*nf,-1, 0,0,2*far*near*nf,0
      ]);
    }
    _lookAt(eye, center, up) {
      const zx=eye[0]-center[0], zy=eye[1]-center[1], zz=eye[2]-center[2];
      let len=1/Math.sqrt(zx*zx+zy*zy+zz*zz);
      const z=[zx*len,zy*len,zz*len];
      const xx=up[1]*z[2]-up[2]*z[1], xy=up[2]*z[0]-up[0]*z[2], xz=up[0]*z[1]-up[1]*z[0];
      len=Math.sqrt(xx*xx+xy*xy+xz*xz);
      const x=len>0?[xx/len,xy/len,xz/len]:[0,0,0];
      const y=[x[1]*z[2]-x[2]*z[1], x[2]*z[0]-x[0]*z[2], x[0]*z[1]-x[1]*z[0]];
      return new Float32Array([
        x[0],y[0],z[0],0, x[1],y[1],z[1],0, x[2],y[2],z[2],0,
        -(x[0]*eye[0]+x[1]*eye[1]+x[2]*eye[2]),
        -(y[0]*eye[0]+y[1]*eye[1]+y[2]*eye[2]),
        -(z[0]*eye[0]+z[1]*eye[1]+z[2]*eye[2]),1
      ]);
    }
    _multiply(a, b) {
      const r=new Float32Array(16);
      for(let i=0;i<4;i++) for(let j=0;j<4;j++) {
        r[j*4+i]=a[i]*b[j*4]+a[4+i]*b[j*4+1]+a[8+i]*b[j*4+2]+a[12+i]*b[j*4+3];
      }
      return r;
    }
    _invert(m) {
      const o=new Float32Array(16);
      const a=m[0],b=m[1],c=m[2],d=m[3],e=m[4],f=m[5],g=m[6],h=m[7],
            i=m[8],j=m[9],k=m[10],l=m[11],n=m[12],p=m[13],q=m[14],r=m[15];
      const A=f*k*q-f*l*p-g*j*q+g*l*p+h*j*k-h*k*p;
      const B=-e*k*q+e*l*p+g*i*q-g*l*p-h*i*k+h*k*p;
      const C=e*j*q-e*l*p-f*i*q+f*l*p+h*i*j-h*j*p;
      const D=-e*j*k+e*k*p+f*i*k-f*k*q-g*i*j+g*j*q;
      const E=-b*k*q+b*l*p+c*j*q-c*l*p-d*j*k+d*k*p;
      const F=a*k*q-a*l*p-c*i*q+c*l*p+d*i*k-d*k*p;
      const G=-a*j*q+a*l*p+b*i*q-b*l*p-d*i*j+d*j*q;
      const H=a*j*k-a*k*p-b*i*k+b*k*q+c*i*j-c*j*q;
      const I=b*g*q-b*h*p+c*f*q-c*g*p+d*f*h-d*g*q;
      const J=-a*g*q+a*h*p+c*e*q-c*f*p+d*e*g-d*f*q;
      const K=a*f*q-a*h*p-b*e*q+b*f*p+d*e*h-d*f*h;
      const L=-a*f*h+a*g*p+b*e*h-b*g*p-c*e*q+c*f*q;
      const M=-b*g*l+b*h*k+c*f*l-c*g*k+d*g*j-d*h*f;
      const N=a*g*l-a*h*k-c*e*l+c*g*k+d*e*h-d*f*k;
      const O=-a*f*l+a*h*k+b*e*l-b*g*k+d*e*g-d*f*h;
      const P=a*f*g-a*g*h-b*e*f+b*g*h+c*e*g-c*f*h;
      const det=a*A+b*B+c*C+d*D;
      if(Math.abs(det)<1e-10) return this._identity();
      const inv=1/det;
      o[0]=A*inv;o[1]=B*inv;o[2]=C*inv;o[3]=D*inv;
      o[4]=E*inv;o[5]=F*inv;o[6]=G*inv;o[7]=H*inv;
      o[8]=I*inv;o[9]=J*inv;o[10]=K*inv;o[11]=L*inv;
      o[12]=M*inv;o[13]=N*inv;o[14]=O*inv;o[15]=P*inv;
      return o;
    }
    _translate(m, v) {
      const t=this._identity();
      t[12]=v[0]; t[13]=v[1]; t[14]=v[2];
      return this._multiply(m, t);
    }
    _scale(m, v) {
      const s=this._identity();
      s[0]=v[0]; s[5]=v[1]; s[10]=v[2];
      return this._multiply(m, s);
    }
    _rotateX(m, a) {
      const c=Math.cos(a), s=Math.sin(a), r=this._identity();
      r[5]=c; r[6]=s; r[9]=-s; r[10]=c;
      return this._multiply(m, r);
    }
    _rotateY(m, a) {
      const c=Math.cos(a), s=Math.sin(a), r=this._identity();
      r[0]=c; r[2]=-s; r[8]=s; r[10]=c;
      return this._multiply(m, r);
    }
    _rotateZ(m, a) {
      const c=Math.cos(a), s=Math.sin(a), r=this._identity();
      r[0]=c; r[1]=s; r[4]=-s; r[5]=c;
      return this._multiply(m, r);
    }
    _normalMatrix(m) {
      const a=m[0],b=m[1],c=m[2],d=m[4],e=m[5],f=m[6],g=m[8],h=m[9],i=m[10];
      const det=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
      if(Math.abs(det)<1e-10) return new Float32Array([1,0,0,0,1,0,0,0,1]);
      const inv=1/det;
      return new Float32Array([
        (e*i-f*h)*inv,(c*h-b*i)*inv,(b*f-c*e)*inv,
        (f*g-d*i)*inv,(a*i-c*g)*inv,(c*d-a*f)*inv,
        (d*h-e*g)*inv,(b*g-a*h)*inv,(a*e-b*d)*inv
      ]);
    }
    _clamp(v,min,max){return Math.max(min,Math.min(max,v));}

    // ---- Initialize ----
    init() {
      const opts = { alpha: true, antialias: true, premultipliedAlpha: false,
        preserveDrawingBuffer: true, powerPreference: 'high-performance' };
      this.gl = this.canvas.getContext('webgl2', opts);
      if (this.gl) {
        this.version = 2;
      } else {
        this.gl = this.canvas.getContext('webgl', opts) || this.canvas.getContext('experimental-webgl', opts);
        if (!this.gl) { console.error('VENGIANCE: WebGL not available'); return false; }
        this.version = 1;
        console.warn('VENGIANCE: Falling back to WebGL1');
      }
      const gl = this.gl;

      if (this.version === 2) {
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      } else {
        gl.enable(gl.DEPTH_TEST);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      }

      this._compileAllShaders();
      this._createGridGeometry();
      this._createGizmoGeometry();
      this._createQuadGeometry();

      this._resize();
      this._bindEvents();
      this.running = true;
      this.input.lastTime = performance.now();
      this._loop();

      console.log(\`VENGIANCE Viewport initialized — WebGL\${this.version}, \${this.width}x\${this.height}\`);
      return true;
    }

    // ---- Shader Compilation ----
    _createShader(type, source) {
      const gl = this.gl;
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error('Shader compile error:', gl.getShaderInfoLog(shader));
        gl.deleteShader(shader);
        return null;
      }
      return shader;
    }
    _createProgram(vs, fs, attribs) {
      const gl = this.gl;
      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      if (attribs) {
        for (let i = 0; i < attribs.length; i++) {
          gl.bindAttribLocation(prog, i, attribs[i]);
        }
      }
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
        console.error('Program link error:', gl.getProgramInfoLog(prog));
        return null;
      }
      return prog;
    }
    _compileAllShaders() {
      const gl = this.gl;
      const prefix = this.version === 2 ? '#version 300 es\\n' : '';
      const vsSuffix = this.version === 2 ? '' : '';
      const fsSuffix = this.version === 2 ? '' : '';
      const fragOut = this.version === 2 ? 'out vec4 fragColor;\\n' : '';
      const fragIn = this.version === 2 ? 'in ' : 'varying ';
      const texFunc = this.version === 2 ? 'texture' : 'texture2D';

      const adapt = (src) => {
        let s = src;
        if (this.version === 1) {
          s = s.replace(/#version 300 es\\n/g, '');
          s = s.replace(/layout\\(location\\s*=\\s*\\d+\\)\\s+in\\s+/g, 'attribute ');
          s = s.replace(/\\bin\\s+(vec[234]|float|mat[23]|sampler)/g, 'varying $1');
          s = s.replace(/\\bout\\s+vec4\\s+fragColor;/g, '');
          s = s.replace(/textureLod/g, 'textureCubeLodEXT');
          s = s.replace(/texture\\(/g, 'texture2D(');
          s = s.replace(/out vec4 fragColor;/g, '');
        }
        return s;
      };

      const compile = (name, vsSrc, fsSrc, attribs) => {
        const vs = this._createShader(gl.VERTEX_SHADER, this.version === 2 ? vsSrc : adapt(vsSrc));
        const fs = this._createShader(gl.FRAGMENT_SHADER, this.version === 2 ? fsSrc : adapt(fsSrc));
        if (!vs || !fs) return null;
        const prog = this._createProgram(vs, fs, attribs);
        if (!prog) return null;
        gl.deleteShader(vs);
        gl.deleteShader(fs);
        return prog;
      };

      this.programs.grid = compile('grid', GRID_VERTEX_SHADER, GRID_FRAGMENT_SHADER,
        ['aPosition']);
      this.programs.pbr = compile('pbr', PBR_VERTEX_SHADER, PBR_FRAGMENT_SHADER,
        ['aPosition', 'aNormal', 'aUV', 'aTangent']);
      this.programs.outline = compile('outline', OUTLINE_VERTEX_SHADER, OUTLINE_FRAGMENT_SHADER,
        ['aPosition', 'aNormal']);
      this.programs.gizmo = compile('gizmo', GIZMO_VERTEX_SHADER, GIZMO_FRAGMENT_SHADER,
        ['aPosition']);
    }

    // ---- Geometry Creation ----
    _createGridGeometry() {
      const gl = this.gl;
      const s = this.grid.size;
      const verts = new Float32Array([
        -s, 0, -s,  s, 0, -s,  s, 0, s,
        -s, 0, -s,  s, 0, s,  -s, 0, s
      ]);
      this.buffers.grid = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.grid);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STATIC_DRAW);
      this.gridVertCount = 6;
    }

    _createGizmoGeometry() {
      const gl = this.gl;
      const s = GIZMO_SIZE;
      const len = 1.5;

      // Arrow (line + cone tip)
      const axisX = new Float32Array([0,0,0, len,0,0]);
      const axisY = new Float32Array([0,0,0, 0,len,0]);
      const axisZ = new Float32Array([0,0,0, 0,0,len]);
      const coneX = this._coneMesh(12, s, s*2, [len, 0, 0], [1,0,0]);
      const coneY = this._coneMesh(12, s, s*2, [0, len, 0], [0,1,0]);
      const coneZ = this._coneMesh(12, s, s*2, [0, 0, len], [0,0,1]);

      this.buffers.gizmoLineX = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoLineX);
      gl.bufferData(gl.ARRAY_BUFFER, axisX, gl.STATIC_DRAW);
      this.gizmoLineXCount = 2;

      this.buffers.gizmoLineY = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoLineY);
      gl.bufferData(gl.ARRAY_BUFFER, axisY, gl.STATIC_DRAW);
      this.gizmoLineYCount = 2;

      this.buffers.gizmoLineZ = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoLineZ);
      gl.bufferData(gl.ARRAY_BUFFER, axisZ, gl.STATIC_DRAW);
      this.gizmoLineZCount = 2;

      this.buffers.gizmoConeX = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoConeX);
      gl.bufferData(gl.ARRAY_BUFFER, coneX, gl.STATIC_DRAW);
      this.gizmoConeXCount = coneX.length / 3;

      this.buffers.gizmoConeY = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoConeY);
      gl.bufferData(gl.ARRAY_BUFFER, coneY, gl.STATIC_DRAW);
      this.gizmoConeYCount = coneY.length / 3;

      this.buffers.gizmoConeZ = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoConeZ);
      gl.bufferData(gl.ARRAY_BUFFER, coneZ, gl.STATIC_DRAW);
      this.gizmoConeZCount = coneZ.length / 3;

      // Rotation rings (torus approximation)
      const ringX = this._ringMesh(48, 0.8, 0.015, [1,0,0]);
      const ringY = this._ringMesh(48, 0.8, 0.015, [0,1,0]);
      const ringZ = this._ringMesh(48, 0.8, 0.015, [0,0,1]);

      this.buffers.gizmoRingX = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoRingX);
      gl.bufferData(gl.ARRAY_BUFFER, ringX, gl.STATIC_DRAW);
      this.gizmoRingXCount = ringX.length / 3;

      this.buffers.gizmoRingY = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoRingY);
      gl.bufferData(gl.ARRAY_BUFFER, ringY, gl.STATIC_DRAW);
      this.gizmoRingYCount = ringY.length / 3;

      this.buffers.gizmoRingZ = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoRingZ);
      gl.bufferData(gl.ARRAY_BUFFER, ringZ, gl.STATIC_DRAW);
      this.gizmoRingZCount = ringZ.length / 3;

      // Scale box tips
      const boxX = this._boxMesh(s*0.4, [len,0,0]);
      const boxY = this._boxMesh(s*0.4, [0,len,0]);
      const boxZ = this._boxMesh(s*0.4, [0,0,len]);

      this.buffers.gizmoBoxX = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoBoxX);
      gl.bufferData(gl.ARRAY_BUFFER, boxX, gl.STATIC_DRAW);
      this.gizmoBoxXCount = boxX.length / 3;

      this.buffers.gizmoBoxY = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoBoxY);
      gl.bufferData(gl.ARRAY_BUFFER, boxY, gl.STATIC_DRAW);
      this.gizmoBoxYCount = boxY.length / 3;

      this.buffers.gizmoBoxZ = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoBoxZ);
      gl.bufferData(gl.ARRAY_BUFFER, boxZ, gl.STATIC_DRAW);
      this.gizmoBoxZCount = boxZ.length / 3;

      // Plane handles (small quads at corners for planar drag)
      const planeXY = this._quadMesh(s*0.3, [len*0.35, len*0.35, 0]);
      const planeXZ = this._quadMesh(s*0.3, [len*0.35, 0, len*0.35]);
      const planeYZ = this._quadMesh(s*0.3, [0, len*0.35, len*0.35]);
      // Store for later use if needed
    }

    _coneMesh(segments, radius, height, center, normal) {
      const verts = [];
      const tip = center;
      const base = [center[0] - normal[0]*height, center[1] - normal[1]*height, center[2] - normal[2]*height];
      for (let i = 0; i < segments; i++) {
        const a1 = (i / segments) * Math.PI * 2;
        const a2 = ((i + 1) / segments) * Math.PI * 2;
        const perp1 = this._perpVector(normal);
        const perp2 = this._cross(normal, perp1);
        const p1 = [base[0] + (Math.cos(a1)*perp1[0] + Math.sin(a1)*perp2[0])*radius,
                     base[1] + (Math.cos(a1)*perp1[1] + Math.sin(a1)*perp2[1])*radius,
                     base[2] + (Math.cos(a1)*perp1[2] + Math.sin(a1)*perp2[2])*radius];
        const p2 = [base[0] + (Math.cos(a2)*perp1[0] + Math.sin(a2)*perp2[0])*radius,
                     base[1] + (Math.cos(a2)*perp1[1] + Math.sin(a2)*perp2[1])*radius,
                     base[2] + (Math.cos(a2)*perp1[2] + Math.sin(a2)*perp2[2])*radius];
        verts.push(tip[0],tip[1],tip[2], p1[0],p1[1],p1[2], p2[0],p2[1],p2[2]);
      }
      return new Float32Array(verts);
    }

    _ringMesh(segments, radius, thickness, normal) {
      const verts = [];
      const perp1 = this._perpVector(normal);
      const perp2 = this._cross(normal, perp1);
      for (let i = 0; i < segments; i++) {
        const a1 = (i / segments) * Math.PI * 2;
        const a2 = ((i + 1) / segments) * Math.PI * 2;
        const cos1 = Math.cos(a1), sin1 = Math.sin(a1);
        const cos2 = Math.cos(a2), sin2 = Math.sin(a2);
        const p1 = [perp1[0]*cos1 + perp2[0]*sin1, perp1[1]*cos1 + perp2[1]*sin1, perp1[2]*cos1 + perp2[2]*sin1];
        const p2 = [perp1[0]*cos2 + perp2[0]*sin2, perp1[1]*cos2 + perp2[1]*sin2, perp1[2]*cos2 + perp2[2]*sin2];
        verts.push(p1[0]*radius,p1[1]*radius,p1[2]*radius,
                   p2[0]*radius,p2[1]*radius,p2[2]*radius);
      }
      return new Float32Array(verts);
    }

    _boxMesh(size, center) {
      const h = size/2;
      const x=center[0], y=center[1], z=center[2];
      const v = [
        x-h,y-h,z-h, x+h,y-h,z-h, x+h,y+h,z-h,
        x-h,y-h,z-h, x+h,y+h,z-h, x-h,y+h,z-h,
        x-h,y-h,z+h, x+h,y-h,z+h, x+h,y+h,z+h,
        x-h,y-h,z+h, x+h,y+h,z+h, x-h,y+h,z+h,
        x-h,y+h,z-h, x+h,y+h,z-h, x+h,y+h,z+h,
        x-h,y+h,z-h, x+h,y+h,z+h, x-h,y+h,z+h,
        x-h,y-h,z-h, x+h,y-h,z-h, x+h,y-h,z+h,
        x-h,y-h,z-h, x+h,y-h,z+h, x-h,y-h,z+h,
      ];
      return new Float32Array(v);
    }

    _quadMesh(size, center) {
      const h = size/2;
      const x=center[0], y=center[1], z=center[2];
      return new Float32Array([
        x-h,y,z-h, x+h,y,z-h, x+h,y,z+h,
        x-h,y,z-h, x+h,y,z+h, x-h,y,z+h
      ]);
    }

    _perpVector(v) {
      if (Math.abs(v[0]) < 0.9) return this._cross(v, [1,0,0]);
      return this._cross(v, [0,1,0]);
    }
    _cross(a, b) {
      return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
    }

    _createQuadGeometry() {
      const gl = this.gl;
      const quadVerts = new Float32Array([-1,-1, 1,-1, 1,1, -1,-1, 1,1, -1,1]);
      this.buffers.quad = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.quad);
      gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
    }

    // ---- Mesh Buffer Helpers ----
    _createMeshBuffers(mesh) {
      const gl = this.gl;
      mesh.vao = gl.createVertexArray ? gl.createVertexArray() : null;
      mesh.buffers = {};

      if (this.version === 2 && mesh.vao) {
        gl.bindVertexArray(mesh.vao);
      }

      if (mesh.vertices) {
        mesh.buffers.position = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.position);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.vertices), gl.STATIC_DRAW);
      }
      if (mesh.normals) {
        mesh.buffers.normal = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.normal);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.normals), gl.STATIC_DRAW);
      }
      if (mesh.uvs) {
        mesh.buffers.uv = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.uv);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.uvs), gl.STATIC_DRAW);
      }
      if (mesh.tangents) {
        mesh.buffers.tangent = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.tangent);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh.tangents), gl.STATIC_DRAW);
      }
      if (mesh.indices) {
        mesh.buffers.index = gl.createBuffer();
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.buffers.index);
        gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(mesh.indices), gl.STATIC_DRAW);
        mesh.indexCount = mesh.indices.length;
      } else {
        mesh.indexCount = (mesh.vertices ? mesh.vertices.length / 3 : 0);
      }

      if (this.version === 2 && mesh.vao) {
        if (mesh.buffers.position) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.position);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.normal) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.normal);
          gl.enableVertexAttribArray(1);
          gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.uv) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.uv);
          gl.enableVertexAttribArray(2);
          gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.tangent) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.tangent);
          gl.enableVertexAttribArray(3);
          gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.index) {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.buffers.index);
        }
        gl.bindVertexArray(null);
      }

      mesh.ready = true;
    }

    // ---- Event Binding ----
    _bindEvents() {
      const c = this.canvas;

      c.addEventListener('mousedown', (e) => {
        this.input.mouse.buttons = e.buttons;
        this.input.mouse.x = e.clientX;
        this.input.mouse.y = e.clientY;
        if (e.button === 0) {
          this.input.orbiting = true;
          this._pickMesh(e.clientX, e.clientY);
        }
        if (e.button === 1) { e.preventDefault(); this.input.panning = true; }
        if (e.button === 2) { this.input.flying = true; c.requestPointerLock(); }
      });

      c.addEventListener('mousemove', (e) => {
        const isPointerLocked = document.pointerLockElement === c;
        if (isPointerLocked) {
          this.input.mouse.dx = e.movementX;
          this.input.mouse.dy = e.movementY;
        } else {
          this.input.mouse.dx = e.clientX - this.input.mouse.x;
          this.input.mouse.dy = e.clientY - this.input.mouse.y;
          this.input.mouse.x = e.clientX;
          this.input.mouse.y = e.clientY;
        }

        if (this.input.orbiting && this.input.mouse.buttons & 1) {
          this._orbitCamera(this.input.mouse.dx, this.input.mouse.dy);
        }
        if (this.input.panning && this.input.mouse.buttons & 4) {
          this._panCamera(this.input.mouse.dx, this.input.mouse.dy);
        }
        if (this.gizmoAxis !== null && (this.input.mouse.buttons & 1)) {
          this._applyGizmoDrag(this.input.mouse.dx, this.input.mouse.dy);
        }
      });

      c.addEventListener('mouseup', (e) => {
        this.input.mouse.buttons = e.buttons;
        if (e.button === 0) this.input.orbiting = false;
        if (e.button === 1) this.input.panning = false;
        if (e.button === 2) {
          this.input.flying = false;
          document.exitPointerLock();
        }
        this.gizmoAxis = null;
      });

      c.addEventListener('wheel', (e) => {
        e.preventDefault();
        const delta = -e.deltaY * ZOOM_SENSITIVITY;
        this._zoomCamera(delta);
      }, { passive: false });

      c.addEventListener('contextmenu', (e) => e.preventDefault());

      document.addEventListener('keydown', (e) => {
        this.input.keys[e.code] = true;
        if (e.code === 'KeyG') this.gizmoMode = 'translate';
        if (e.code === 'KeyR') this.gizmoMode = 'rotate';
        if (e.code === 'KeyS' && !e.ctrlKey) this.gizmoMode = 'scale';
        if (e.code === 'KeyW' && !e.ctrlKey && !this.input.flying) {
          // Don't override if flying
        }
        if (e.code === 'Tab') { e.preventDefault(); this.showStats = !this.showStats; }
        if (e.code === 'KeyH') this.showLOD = !this.showLOD;
        if (e.code === 'Digit1') this.renderMode = 'wireframe';
        if (e.code === 'Digit2') this.renderMode = 'solid';
        if (e.code === 'Digit3') this.renderMode = 'textured';
        if (e.code === 'Digit4') this.renderMode = 'material';
        if (e.code === 'Home') this._resetCamera();
        if (e.code === 'Delete' || e.code === 'Backspace') {
          if (this.selectedMeshId !== null) this._deselectMesh();
        }
        // Camera preset views (Ctrl+1..5)
        if (e.ctrlKey || e.metaKey) {
          switch (e.code) {
            case 'Digit1': e.preventDefault(); this._setCameraPreset('front'); break;
            case 'Digit2': e.preventDefault(); this._setCameraPreset('right'); break;
            case 'Digit3': e.preventDefault(); this._setCameraPreset('top'); break;
            case 'Digit4': e.preventDefault(); this._setCameraPreset('perspective'); break;
            case 'Digit5': e.preventDefault(); this._resetCamera(); break;
          }
        }
      });

      document.addEventListener('keyup', (e) => {
        this.input.keys[e.code] = false;
      });

      window.addEventListener('resize', () => this._resize());
    }

    // ---- Camera Controls ----
    _orbitCamera(dx, dy) {
      this.camera.orbitVelocity.theta -= dx * ORBIT_SENSITIVITY;
      this.camera.orbitVelocity.phi -= dy * ORBIT_SENSITIVITY;
    }

    _panCamera(dx, dy) {
      const forward = this._sub(this.camera.target, this.camera.position);
      const dist = this._len(forward);
      const normForward = this._normalize(forward);
      const right = this._cross(normForward, this.camera.up);
      const up = this._cross(right, normForward);
      const panScale = dist * PAN_SENSITIVITY;
      this.camera.panVelocity[0] += right[0]*(-dx*panScale) + up[0]*(dy*panScale);
      this.camera.panVelocity[1] += right[1]*(-dx*panScale) + up[1]*(dy*panScale);
      this.camera.panVelocity[2] += right[2]*(-dx*panScale) + up[2]*(dy*panScale);
    }

    _zoomCamera(delta) {
      this.camera.zoomVelocity += delta * 0.1;
    }

    _syncCameraFromOrbit() {
      const orb = this.camera.orbit;
      const x = orb.distance * Math.sin(orb.phi) * Math.cos(orb.theta);
      const y = orb.distance * Math.cos(orb.phi);
      const z = orb.distance * Math.sin(orb.phi) * Math.sin(orb.theta);
      this.camera.position = [
        this.camera.target[0] + x,
        this.camera.target[1] + y,
        this.camera.target[2] + z
      ];
    }

    _flyUpdate(dt) {
      if (!this.input.flying) return;
      const keys = this.input.keys;
      const speed = (keys['ShiftLeft'] || keys['ShiftRight']) ? FLY_SPEED * FLY_FAST_MULTIPLIER : FLY_SPEED;

      // Mouse look (yaw/pitch)
      this.camera.fly.yaw -= this.input.mouse.dx * 0.003;
      this.camera.fly.pitch = this._clamp(
        this.camera.fly.pitch - this.input.mouse.dy * 0.003,
        -Math.PI/2 + 0.01,
        Math.PI/2 - 0.01
      );
      this.input.mouse.dx = 0;
      this.input.mouse.dy = 0;

      // Apply yaw/pitch to camera direction
      const cosYaw = Math.cos(this.camera.fly.yaw);
      const sinYaw = Math.sin(this.camera.fly.yaw);
      const cosPitch = Math.cos(this.camera.fly.pitch);
      const sinPitch = Math.sin(this.camera.fly.pitch);
      const lookDir = [cosYaw * cosPitch, sinPitch, sinYaw * cosPitch];
      this.camera.target = this._add(this.camera.position, lookDir);

      const forward = this._normalize(this._sub(this.camera.target, this.camera.position));
      const right = this._normalize(this._cross(forward, this.camera.up));

      let move = [0, 0, 0];
      if (keys['KeyW']) move = this._add(move, forward);
      if (keys['KeyS']) move = this._sub(move, forward);
      if (keys['KeyA']) move = this._sub(move, right);
      if (keys['KeyD']) move = this._add(move, right);
      if (keys['Space']) move[1] += 1;
      if (keys['ControlLeft']) move[1] -= 1;

      const len = this._len(move);
      if (len > 0.001) {
        move = this._scaleVec(move, speed / len);
        this.camera.position = this._add(this.camera.position, move);
        this.camera.target = this._add(this.camera.target, move);
      }
    }

    _resetCamera() {
      this.camera.target = [0, 0, 0];
      this.camera.orbit = { distance: 7.07, theta: Math.PI / 4, phi: Math.PI / 4 };
      this.camera.fly = { yaw: -Math.PI / 4, pitch: -0.61 };
      this.camera.orbitVelocity = { theta: 0, phi: 0 };
      this.camera.zoomVelocity = 0;
      this.camera.panVelocity = [0, 0, 0];
      this.camera.targetLerp = null;
      this._syncCameraFromOrbit();
    }

    _setCameraPreset(preset) {
      var presets = {
        front:       { theta: 0,           phi: Math.PI/2, dist: 30 },
        right:       { theta: Math.PI/2,   phi: Math.PI/2, dist: 30 },
        top:         { theta: 0,           phi: 0.01,      dist: 40 },
        perspective: { theta: Math.PI/4,   phi: Math.PI/4, dist: 35 },
        home:        { theta: Math.PI/4,   phi: Math.PI/4, dist: 7.07 }
      };
      var p = presets[preset];
      if (!p) return;
      this.camera.orbit.theta = p.theta;
      this.camera.orbit.phi = p.phi;
      this.camera.orbit.distance = p.dist;
      this.camera.orbitVelocity = { theta: 0, phi: 0 };
      this.camera.zoomVelocity = 0;
      this.camera.panVelocity = [0, 0, 0];
      this.camera.target = [0, 0, 0];
      this.camera.targetLerp = null;
      this._syncCameraFromOrbit();
    }

    // ---- Mesh Picking ----
    _pickMesh(mx, my) {
      if (this.scene.meshes.length === 0) { this.selectedMeshId = null; return; }

      const ndcX = ((mx - this.canvas.getBoundingClientRect().left) / this.width) * 2 - 1;
      const ndcY = -(((my - this.canvas.getBoundingClientRect().top) / this.height) * 2 - 1);

      const proj = this._mat4.perspective(
        this.camera.fov * Math.PI / 180, this.width / this.height,
        this.camera.near, this.camera.far
      );
      const view = this._mat4.lookAt(this.camera.position, this.camera.target, this.camera.up);
      const vp = this._mat4.multiply(proj, view);
      const invVP = this._mat4.invert(vp);

      // Simple center-distance pick (sufficient for gizmo)
      let bestId = null;
      let bestDist = Infinity;
      for (const mesh of this.scene.meshes) {
        const center = mesh.transform ? mesh.transform.position || [0,0,0] : [0,0,0];
        const clip = this._transformPoint(invVP, center);
        if (clip[2] < 0) continue;
        const dx = clip[0] - ndcX;
        const dy = clip[1] - ndcY;
        const dist = Math.sqrt(dx*dx + dy*dy);
        if (dist < 0.15 && dist < bestDist) {
          bestDist = dist;
          bestId = mesh.id;
        }
      }
      this.selectedMeshId = bestId;
    }

    _transformPoint(m, p) {
      const w = m[3]*p[0] + m[7]*p[1] + m[11]*p[2] + m[15];
      return [
        (m[0]*p[0] + m[4]*p[1] + m[8]*p[2] + m[12]) / w,
        (m[1]*p[0] + m[5]*p[1] + m[9]*p[2] + m[13]) / w,
        (m[2]*p[0] + m[6]*p[1] + m[10]*p[2] + m[14]) / w
      ];
    }

    _deselectMesh() {
      this.selectedMeshId = null;
    }

    // ---- Gizmo Interaction ----
    _applyGizmoDrag(dx, dy) {
      if (this.selectedMeshId === null) return;
      const mesh = this.scene.meshes.find(m => m.id === this.selectedMeshId);
      if (!mesh || !mesh.transform) return;

      const sensitivity = GIZMO_SENSITIVITY;
      const delta = (dx + dy) * sensitivity;

      if (this.gizmoAxis === 'x') {
        if (this.gizmoMode === 'translate') mesh.transform.position[0] += delta * 10;
        else if (this.gizmoMode === 'scale') mesh.transform.scale[0] *= (1 + delta);
      } else if (this.gizmoAxis === 'y') {
        if (this.gizmoMode === 'translate') mesh.transform.position[1] += delta * 10;
        else if (this.gizmoMode === 'scale') mesh.transform.scale[1] *= (1 + delta);
      } else if (this.gizmoAxis === 'z') {
        if (this.gizmoMode === 'translate') mesh.transform.position[2] += delta * 10;
        else if (this.gizmoMode === 'scale') mesh.transform.scale[2] *= (1 + delta);
      }
    }

    // ---- Scene Management ----
    loadScene(config) {
      this.scene.meshes = [];
      this.scene.lights = config.lights || [
        { direction: [0.5, 0.8, 0.3], color: [1, 0.98, 0.95], intensity: 1.0 }
      ];
      this.scene.materials = config.materials || [];

      if (config.meshes) {
        for (const meshDef of config.meshes) {
          const mesh = {
            id: meshDef.id || 'mesh_' + Math.random().toString(36).substr(2, 6),
            name: meshDef.name || 'Unnamed',
            vertices: meshDef.vertices || [],
            normals: meshDef.normals || [],
            uvs: meshDef.uvs || [],
            tangents: meshDef.tangents || [],
            indices: meshDef.indices || [],
            material: meshDef.material || { albedo: [0.8, 0.8, 0.8], metallic: 0.0, roughness: 0.5 },
            transform: {
              position: meshDef.position || [0, 0, 0],
              rotation: meshDef.rotation || [0, 0, 0],
              scale: meshDef.scale || [1, 1, 1]
            },
            lodLevels: meshDef.lodLevels || null,
            visible: meshDef.visible !== false,
            boundSphere: { center: [0,0,0], radius: 1 }
          };
          this._computeBounds(mesh);
          this._createMeshBuffers(mesh);
          this.scene.meshes.push(mesh);
        }
      }

      if (config.grid) {
        Object.assign(this.grid, config.grid);
        this._createGridGeometry();
      }
      if (config.camera) {
        this.camera.target = config.camera.target || this.camera.target;
        if (config.camera.position) {
          this.camera.position = config.camera.position;
          const d = this._len(this._sub(this.camera.position, this.camera.target));
          this.camera.orbit.distance = d;
          this.camera.orbit.theta = Math.atan2(
            this.camera.position[2] - this.camera.target[2],
            this.camera.position[0] - this.camera.target[0]
          );
          this.camera.orbit.phi = Math.acos(
            (this.camera.position[1] - this.camera.target[1]) / d
          );
        }
      }

      return { meshes: this.scene.meshes.length, lights: this.scene.lights.length };
    }

    _computeBounds(mesh) {
      if (!mesh.vertices || mesh.vertices.length === 0) return;
      let minX=Infinity, minY=Infinity, minZ=Infinity;
      let maxX=-Infinity, maxY=-Infinity, maxZ=-Infinity;
      for (let i = 0; i < mesh.vertices.length; i += 3) {
        minX = Math.min(minX, mesh.vertices[i]);
        minY = Math.min(minY, mesh.vertices[i+1]);
        minZ = Math.min(minZ, mesh.vertices[i+2]);
        maxX = Math.max(maxX, mesh.vertices[i]);
        maxY = Math.max(maxY, mesh.vertices[i+1]);
        maxZ = Math.max(maxZ, mesh.vertices[i+2]);
      }
      mesh.boundSphere.center = [
        (minX+maxX)/2, (minY+maxY)/2, (minZ+maxZ)/2
      ];
      mesh.boundSphere.radius = this._len([
        (maxX-minX)/2, (maxY-minY)/2, (maxZ-minZ)/2
      ]);
    }

    // ---- Frustum Culling ----
    _extractFrustum(viewProj) {
      const frustum = [];
      for (let i = 0; i < 3; i++) {
        frustum.push([
          viewProj[i] + viewProj[4], viewProj[i+1] + viewProj[5],
          viewProj[i+2] + viewProj[6], viewProj[i+3] + viewProj[7]
        ]);
        frustum.push([
          viewProj[i] - viewProj[4], viewProj[i+1] - viewProj[5],
          viewProj[i+2] - viewProj[6], viewProj[i+3] - viewProj[7]
        ]);
      }
      return frustum;
    }

    _isInFrustum(frustum, center, radius) {
      for (const plane of frustum) {
        const d = plane[0]*center[0] + plane[1]*center[1] + plane[2]*center[2] + plane[3];
        if (d < -radius) return false;
      }
      return true;
    }

    // ---- Vector Helpers ----
    _add(a,b){return [a[0]+b[0],a[1]+b[1],a[2]+b[2]];}
    _sub(a,b){return [a[0]-b[0],a[1]-b[1],a[2]-b[2]];}
    _scaleVec(a,s){return [a[0]*s,a[1]*s,a[2]*s];}
    _len(a){return Math.sqrt(a[0]*a[0]+a[1]*a[1]+a[2]*a[2]);}
    _normalize(a){const l=this._len(a);return l>0?[a[0]/l,a[1]/l,a[2]/l]:[0,0,0];}

    // ---- Resize ----
    _resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect ? parent.getBoundingClientRect() : { width: this.canvas.clientWidth, height: this.canvas.clientHeight };
      this.width = rect.width || this.canvas.clientWidth;
      this.height = rect.height || this.canvas.clientHeight;
      this.canvas.width = this.width * this.dpr;
      this.canvas.height = this.height * this.dpr;
      this.canvas.style.width = this.width + 'px';
      this.canvas.style.height = this.height + 'px';
      if (this.gl) {
        this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
      }
    }

    // ---- Render Loop ----
    _loop() {
      if (!this.running) return;
      this.rafId = requestAnimationFrame(() => this._loop());

      const now = performance.now();
      this.input.dt = (now - this.input.lastTime) / 1000;
      this.input.lastTime = now;

      this._flyUpdate(this.input.dt);
      this._updateDamping(this.input.dt);
      this._render();
      this._updateStats(this.input.dt);
    }

    _updateDamping(dt) {
      // Orbit damping
      var orb = this.camera.orbit;
      var ov = this.camera.orbitVelocity;
      orb.theta += ov.theta;
      orb.phi += ov.phi;
      orb.phi = this._clamp(orb.phi, 0.01, Math.PI - 0.01);
      ov.theta *= ORBIT_DAMPING;
      ov.phi *= ORBIT_DAMPING;
      if (Math.abs(ov.theta) < MIN_VELOCITY) ov.theta = 0;
      if (Math.abs(ov.phi) < MIN_VELOCITY) ov.phi = 0;

      // Zoom damping
      this.camera.zoomVelocity *= ZOOM_DAMPING;
      if (Math.abs(this.camera.zoomVelocity) < MIN_VELOCITY) this.camera.zoomVelocity = 0;
      orb.distance *= (1 - this.camera.zoomVelocity * 0.01);
      orb.distance = this._clamp(orb.distance, MIN_ZOOM, MAX_ZOOM);

      // Pan damping — only target moves, position computed from orbit
      var pv = this.camera.panVelocity;
      this.camera.target[0] += pv[0];
      this.camera.target[1] += pv[1];
      this.camera.target[2] += pv[2];
      pv[0] *= PAN_DAMPING;
      pv[1] *= PAN_DAMPING;
      pv[2] *= PAN_DAMPING;
      if (Math.abs(pv[0]) < MIN_VELOCITY && Math.abs(pv[1]) < MIN_VELOCITY && Math.abs(pv[2]) < MIN_VELOCITY) {
        pv[0] = pv[1] = pv[2] = 0;
      }

      // Smooth target lerp for selection focus
      if (this.camera.targetLerp) {
        var t = this.camera.target;
        var tl = this.camera.targetLerp;
        var lerpF = 1 - Math.pow(0.001, dt);
        t[0] += (tl[0] - t[0]) * lerpF;
        t[1] += (tl[1] - t[1]) * lerpF;
        t[2] += (tl[2] - t[2]) * lerpF;
        var dd = (tl[0]-t[0])*(tl[0]-t[0]) + (tl[1]-t[1])*(tl[1]-t[1]) + (tl[2]-t[2])*(tl[2]-t[2]);
        if (dd < 0.0001) {
          t[0] = tl[0]; t[1] = tl[1]; t[2] = tl[2];
          this.camera.targetLerp = null;
        }
      }

      this._syncCameraFromOrbit();
    }

    _render() {
      const gl = this.gl;
      if (!gl) return;

      this.stats.triangles = 0;
      this.stats.drawCalls = 0;

      gl.clearColor(0.12, 0.12, 0.14, 1.0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      const aspect = this.width / this.height;
      const proj = this._mat4.perspective(
        this.camera.fov * Math.PI / 180, aspect,
        this.camera.near, this.camera.far
      );
      const view = this._mat4.lookAt(
        this.camera.position, this.camera.target, this.camera.up
      );
      const vp = this._mat4.multiply(proj, view);

      // Frustum
      const frustum = this._extractFrustum(vp);

      // --- Grid ---
      if (this.grid.visible) {
        this._renderGrid(proj, view);
      }

      // --- Meshes ---
      for (const mesh of this.scene.meshes) {
        if (!mesh.visible || !mesh.ready) continue;

        const cullCenter = mesh.boundSphere.center;
        const cullRadius = mesh.boundSphere.radius * Math.max(
          mesh.transform.scale[0], mesh.transform.scale[1], mesh.transform.scale[2]
        );
        if (!this._isInFrustum(frustum, cullCenter, cullRadius)) continue;

        // LOD selection
        let drawMesh = mesh;
        if (mesh.lodLevels && this.showLOD) {
          const dist = this._len(this._sub(this.camera.position, cullCenter));
          drawMesh = this._selectLOD(mesh, dist) || mesh;
        }

        const isSelected = drawMesh.id === this.selectedMeshId;
        this._renderMesh(drawMesh, vp, proj, view, isSelected);

        // Outline pass
        if (isSelected) {
          this._renderOutline(drawMesh, vp);
        }
      }

      // --- Gizmo ---
      if (this.selectedMeshId !== null) {
        const sel = this.scene.meshes.find(m => m.id === this.selectedMeshId);
        if (sel) this._renderGizmo(sel, vp);
      }
    }

    _renderGrid(proj, view) {
      const gl = this.gl;
      const prog = this.programs.grid;
      if (!prog) return;

      gl.useProgram(prog);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uView'), false, view);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uProjection'), false, proj);
      gl.uniform1f(gl.getUniformLocation(prog, 'uGridSpacing'), this.grid.spacing);
      gl.uniform1f(gl.getUniformLocation(prog, 'uGridSize'), this.grid.size);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uGridCenter'), this.grid.center);
      gl.uniform4fv(gl.getUniformLocation(prog, 'uGridColor'), this.grid.colorMinor);
      gl.uniform4fv(gl.getUniformLocation(prog, 'uGridColorMajor'), this.grid.colorMajor);
      gl.uniform1f(gl.getUniformLocation(prog, 'uCameraY'), this.camera.position[1]);

      gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.grid);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      gl.depthMask(false);
      gl.drawArrays(gl.TRIANGLES, 0, this.gridVertCount);
      gl.depthMask(true);
      this.stats.drawCalls++;
    }

    _renderMesh(mesh, vp, proj, view, isSelected) {
      const gl = this.gl;
      const prog = this.programs.pbr;
      if (!prog) return;

      gl.useProgram(prog);

      const model = this._computeModelMatrix(mesh.transform);
      const normalMat = this._normalMatrix(model);

      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uModel'), false, model);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uView'), false, view);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uProjection'), false, proj);
      gl.uniformMatrix3fv(gl.getUniformLocation(prog, 'uNormalMatrix'), false, normalMat);

      const mat = mesh.material || { albedo: [0.8,0.8,0.8], metallic: 0.0, roughness: 0.5 };
      gl.uniform3fv(gl.getUniformLocation(prog, 'uAlbedo'), mat.albedo || [0.8,0.8,0.8]);
      gl.uniform1f(gl.getUniformLocation(prog, 'uMetallic'), mat.metallic || 0.0);
      gl.uniform1f(gl.getUniformLocation(prog, 'uRoughness'), mat.roughness || 0.5);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uCameraPos'), this.camera.position);

      if (this.scene.lights.length > 0) {
        const light = this.scene.lights[0];
        gl.uniform3fv(gl.getUniformLocation(prog, 'uLightDir'), light.direction || [0.5,0.8,0.3]);
        gl.uniform3fv(gl.getUniformLocation(prog, 'uLightColor'),
          this._scaleVec(light.color || [1,0.98,0.95], light.intensity || 1.0));
      }

      // IBL stubs
      gl.uniform1i(gl.getUniformLocation(prog, 'uHasIBL'), 0);

      // Bind vertex data
      if (this.version === 2 && mesh.vao) {
        gl.bindVertexArray(mesh.vao);
      } else {
        if (mesh.buffers.position) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.position);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.normal) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.normal);
          gl.enableVertexAttribArray(1);
          gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.uv) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.uv);
          gl.enableVertexAttribArray(2);
          gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.tangent) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.tangent);
          gl.enableVertexAttribArray(3);
          gl.vertexAttribPointer(3, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.index) {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.buffers.index);
        }
      }

      // Render mode
      let drawMode = gl.TRIANGLES;
      if (this.renderMode === 'wireframe') {
        if (this.version === 2) glPolygonMode(gl, gl.LINE);
        drawMode = gl.LINES;
      } else {
        if (this.version === 2) glPolygonMode(gl, gl.FILL);
      }

      if (mesh.buffers.index) {
        gl.drawElements(drawMode, mesh.indexCount, gl.UNSIGNED_INT, 0);
      } else {
        gl.drawArrays(drawMode, 0, mesh.indexCount);
      }

      if (this.version === 2 && mesh.vao) {
        gl.bindVertexArray(null);
      }

      this.stats.triangles += Math.floor(mesh.indexCount / 3);
      this.stats.drawCalls++;

      // Textured mode fallback: if material has texture and mode is textured, apply
      if (this.renderMode === 'textured' && mat.albedoMap) {
        // Would bind texture here; stub for now
      }
    }

    _renderOutline(mesh, vp) {
      const gl = this.gl;
      const prog = this.programs.outline;
      if (!prog || !mesh.ready) return;

      gl.useProgram(prog);

      const model = this._computeModelMatrix(mesh.transform);
      const scale = this._scaleVec([1,1,1], OUTLINE_SCALE);
      const scaledModel = this._scale(model, scale);

      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uModel'), false, scaledModel);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uView'), false,
        this._mat4.lookAt(this.camera.position, this.camera.target, this.camera.up));
      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uProjection'), false,
        this._mat4.perspective(this.camera.fov*Math.PI/180, this.width/this.height,
          this.camera.near, this.camera.far));
      gl.uniform1f(gl.getUniformLocation(prog, 'uOutlineWidth'), 0.03);
      gl.uniform3fv(gl.getUniformLocation(prog, 'uOutlineColor'), [0.2, 0.7, 1.0]);

      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);

      if (this.version === 2 && mesh.vao) {
        gl.bindVertexArray(mesh.vao);
      } else {
        if (mesh.buffers.position) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.position);
          gl.enableVertexAttribArray(0);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.normal) {
          gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffers.normal);
          gl.enableVertexAttribArray(1);
          gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
        }
        if (mesh.buffers.index) {
          gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.buffers.index);
        }
      }

      if (mesh.buffers.index) {
        gl.drawElements(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_INT, 0);
      } else {
        gl.drawArrays(gl.TRIANGLES, 0, mesh.indexCount);
      }

      gl.disable(gl.CULL_FACE);
      if (this.version === 2 && mesh.vao) gl.bindVertexArray(null);
      this.stats.drawCalls++;
    }

    _renderGizmo(mesh, vp) {
      const gl = this.gl;
      const prog = this.programs.gizmo;
      if (!prog) return;

      gl.useProgram(prog);
      gl.disable(gl.DEPTH_TEST);

      const pos = mesh.transform ? mesh.transform.position || [0,0,0] : [0,0,0];
      const gizmoVP = vp;
      const model = this._mat4.identity();
      const mvp = this._multiply(gizmoVP, model);
      // Position gizmo at mesh center
      const mvpAtPos = this._translate(mvp, pos);

      gl.uniformMatrix4fv(gl.getUniformLocation(prog, 'uMVP'), false, mvpAtPos);
      gl.uniform1f(gl.getUniformLocation(prog, 'uAlpha'), 1.0);

      gl.lineWidth(2.0);

      const axisColors = { x: [1,0.3,0.3], y: [0.3,1,0.3], z: [0.3,0.3,1] };
      const modes = this.gizmoMode;

      if (modes === 'translate' || modes === 'scale') {
        // X axis
        gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.x);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoLineX);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gizmoLineXCount);
        this.stats.drawCalls++;

        // Y axis
        gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.y);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoLineY);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gizmoLineYCount);
        this.stats.drawCalls++;

        // Z axis
        gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.z);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoLineZ);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gizmoLineZCount);
        this.stats.drawCalls++;

        // Cones/Boxes at tips
        if (modes === 'translate') {
          gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.x);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoConeX);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, this.gizmoConeXCount);

          gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.y);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoConeY);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, this.gizmoConeYCount);

          gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.z);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoConeZ);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, this.gizmoConeZCount);
        } else {
          gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.x);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoBoxX);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, this.gizmoBoxXCount);

          gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.y);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoBoxY);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, this.gizmoBoxYCount);

          gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.z);
          gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoBoxZ);
          gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
          gl.drawArrays(gl.TRIANGLES, 0, this.gizmoBoxZCount);
        }
        this.stats.drawCalls += 3;
      }

      if (modes === 'rotate') {
        gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.x);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoRingX);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gizmoRingXCount);

        gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.y);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoRingY);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gizmoRingYCount);

        gl.uniform3fv(gl.getUniformLocation(prog, 'uGizmoColor'), axisColors.z);
        gl.bindBuffer(gl.ARRAY_BUFFER, this.buffers.gizmoRingZ);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
        gl.drawArrays(gl.LINES, 0, this.gizmoRingZCount);
        this.stats.drawCalls += 3;
      }

      gl.enable(gl.DEPTH_TEST);
    }

    _computeModelMatrix(transform) {
      let m = this._mat4.identity();
      m = this._translate(m, transform.position || [0,0,0]);
      m = this._rotateX(m, (transform.rotation || [0,0,0])[0] * Math.PI / 180);
      m = this._rotateY(m, (transform.rotation || [0,0,0])[1] * Math.PI / 180);
      m = this._rotateZ(m, (transform.rotation || [0,0,0])[2] * Math.PI / 180);
      m = this._scale(m, transform.scale || [1,1,1]);
      return m;
    }

    _selectLOD(mesh, distance) {
      if (!mesh.lodLevels) return mesh;
      let best = mesh;
      for (const lod of mesh.lodLevels) {
        if (distance >= lod.minDistance) best = lod;
      }
      return best;
    }

    // ---- Stats & Overlay ----
    _updateStats(dt) {
      this.fpsSamples.push(1 / dt);
      if (this.fpsSamples.length > MAX_FPS_SAMPLES) this.fpsSamples.shift();
      const sum = this.fpsSamples.reduce((a, b) => a + b, 0);
      this.stats.fps = Math.round(sum / this.fpsSamples.length);
      this.stats.frameTime = (dt * 1000).toFixed(1);
    }

    getOverlayHTML() {
      return \`<div id="vengiance-viewport-overlay" style="
        position:absolute;top:8px;left:8px;pointer-events:none;
        background:rgba(0,0,0,0.65);color:#0f0;font-family:'Consolas','Courier New',monospace;
        font-size:12px;padding:8px 12px;border-radius:4px;z-index:1000;line-height:1.6;
        border:1px solid rgba(0,255,0,0.15);">
        <div style="color:#0f0;font-weight:bold;margin-bottom:4px;">VENGIANCE Viewport</div>
        <div>FPS: <span id="vp-fps">0</span> | Frame: <span id="vp-frametime">0</span>ms</div>
        <div>Triangles: <span id="vp-tris">0</span> | Draw Calls: <span id="vp-draws">0</span></div>
        <div>Camera: <span id="vp-cam">0, 0, 0</span></div>
        <div>Render: <span id="vp-render">solid</span> | Gizmo: <span id="vp-gizmo">translate</span></div>
        <div>Meshes: <span id="vp-meshes">0</span> | Selected: <span id="vp-selected">none</span></div>
      </div>\`;
    }

    _updateOverlay() {
      if (!this.showStats) {
        const el = document.getElementById('vengiance-viewport-overlay');
        if (el) el.style.display = 'none';
        return;
      }
      const el = document.getElementById('vengiance-viewport-overlay');
      if (el) el.style.display = 'block';

      const set = (id, val) => {
        const e = document.getElementById(id);
        if (e) e.textContent = val;
      };
      set('vp-fps', this.stats.fps);
      set('vp-frametime', this.stats.frameTime);
      set('vp-tris', this.stats.triangles.toLocaleString());
      set('vp-draws', this.stats.drawCalls);
      set('vp-cam', this.camera.position.map(v => v.toFixed(1)).join(', '));
      set('vp-render', this.renderMode);
      set('vp-gizmo', this.gizmoMode);
      set('vp-meshes', this.scene.meshes.length);
      set('vp-selected', this.selectedMeshId || 'none');
    }

    // ---- Screenshot Export ----
    screenshot(format, quality) {
      const fmt = format || 'image/png';
      const q = quality || 1.0;
      this._render();
      this._updateOverlay();
      return this.canvas.toDataURL(fmt, q);
    }

    screenshotBlob(callback, format, quality) {
      const fmt = format || 'image/png';
      const q = quality || 1.0;
      this._render();
      this._updateOverlay();
      this.canvas.toBlob((blob) => callback(blob), fmt, q);
    }

    screenshotDownload(filename, format, quality) {
      const dataUrl = this.screenshot(format, quality);
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = filename || 'vengiance_screenshot_' + Date.now() + '.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    }

    // ---- Public API ----
    setRenderMode(mode) {
      if (['wireframe','solid','textured','material'].includes(mode)) {
        this.renderMode = mode;
      }
    }

    setGizmoMode(mode) {
      if (['translate','rotate','scale'].includes(mode)) {
        this.gizmoMode = mode;
      }
    }

    setGridConfig(config) {
      if (config.spacing !== undefined) this.grid.spacing = config.spacing;
      if (config.size !== undefined) this.grid.size = config.size;
      if (config.visible !== undefined) this.grid.visible = config.visible;
      if (config.center) this.grid.center = config.center;
      this._createGridGeometry();
    }

    addMesh(meshDef) {
      const mesh = {
        id: meshDef.id || 'mesh_' + Math.random().toString(36).substr(2, 6),
        name: meshDef.name || 'Unnamed',
        vertices: meshDef.vertices || [],
        normals: meshDef.normals || [],
        uvs: meshDef.uvs || [],
        tangents: meshDef.tangents || [],
        indices: meshDef.indices || [],
        material: meshDef.material || { albedo: [0.8,0.8,0.8], metallic: 0.0, roughness: 0.5 },
        transform: {
          position: meshDef.position || [0,0,0],
          rotation: meshDef.rotation || [0,0,0],
          scale: meshDef.scale || [1,1,1]
        },
        lodLevels: meshDef.lodLevels || null,
        visible: true,
        boundSphere: { center: [0,0,0], radius: 1 }
      };
      this._computeBounds(mesh);
      this._createMeshBuffers(mesh);
      this.scene.meshes.push(mesh);
      return mesh.id;
    }

    removeMesh(id) {
      const idx = this.scene.meshes.findIndex(m => m.id === id);
      if (idx >= 0) {
        const mesh = this.scene.meshes[idx];
        if (mesh.vao && this.version === 2) this.gl.deleteVertexArray(mesh.vao);
        for (const key in mesh.buffers) {
          this.gl.deleteBuffer(mesh.buffers[key]);
        }
        this.scene.meshes.splice(idx, 1);
        if (this.selectedMeshId === id) this.selectedMeshId = null;
      }
    }

    updateMeshTransform(id, transform) {
      const mesh = this.scene.meshes.find(m => m.id === id);
      if (mesh && mesh.transform) {
        if (transform.position) mesh.transform.position = transform.position;
        if (transform.rotation) mesh.transform.rotation = transform.rotation;
        if (transform.scale) mesh.transform.scale = transform.scale;
      }
    }

    updateMeshMaterial(id, material) {
      const mesh = this.scene.meshes.find(m => m.id === id);
      if (mesh) {
        mesh.material = Object.assign(mesh.material || {}, material);
      }
    }

    focusMesh(id) {
      const mesh = this.scene.meshes.find(m => m.id === id);
      if (mesh) {
        const center = mesh.transform.position || [0,0,0];
        this.camera.targetLerp = [...center];
        const radius = mesh.boundSphere.radius * 2;
        this.camera.orbit.distance = Math.max(radius, 3);
        this.selectedMeshId = id;
      }
    }

    getSceneState() {
      return {
        camera: {
          position: [...this.camera.position],
          target: [...this.camera.target]
        },
        grid: { ...this.grid },
        meshes: this.scene.meshes.map(m => ({
          id: m.id, name: m.name,
          transform: { ...m.transform },
          material: { ...m.material },
          vertexCount: m.vertices.length / 3,
          visible: m.visible
        })),
        renderMode: this.renderMode,
        gizmoMode: this.gizmoMode
      };
    }

    // ---- Shader Editor Bridge ----
    setSelectedObject(obj) {
      if (obj && obj.id) {
        this.selectedMeshId = obj.id;
      } else {
        this.selectedMeshId = null;
      }
    }

    updateMaterial(config) {
      if (this.selectedMeshId === null) return;
      const mesh = this.scene.meshes.find(m => m.id === this.selectedMeshId);
      if (!mesh || !mesh.material) return;
      if (config.color) {
        const hex = parseInt(config.color.replace('#',''), 16);
        mesh.material.albedo = [((hex>>16)&0xff)/255, ((hex>>8)&0xff)/255, (hex&0xff)/255];
      }
      if (config.roughness !== undefined) mesh.material.roughness = config.roughness;
      if (config.metalness !== undefined) mesh.material.metallic = config.metalness;
    }

    destroy() {
      this.running = false;
      if (this.rafId) cancelAnimationFrame(this.rafId);
      for (const mesh of this.scene.meshes) {
        if (mesh.vao && this.version === 2) this.gl.deleteVertexArray(mesh.vao);
        for (const key in mesh.buffers) this.gl.deleteBuffer(mesh.buffers[key]);
      }
      for (const key in this.buffers) this.gl.deleteBuffer(this.buffers[key]);
      for (const key in this.programs) this.gl.deleteProgram(this.programs[key]);
    }
  }

  // ---- VENGIANCE_ParticleSystem — Three.js-based 3D particle emitter ----
  window.VENGIANCE_ParticleSystem = class {
    constructor(scene, camera) {
      this.scene = scene;
      this.camera = camera;
      this.maxParticles = 10000;
      this.particles = [];
      this.config = null;
      this.time = 0;
      this.spawnAccum = 0;

      this.geometry = new THREE.BufferGeometry();
      this.positions = new Float32Array(this.maxParticles * 3);
      this.colors = new Float32Array(this.maxParticles * 3);
      this.sizes = new Float32Array(this.maxParticles);
      this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
      this.geometry.setAttribute('color', new THREE.BufferAttribute(this.colors, 3));
      this.geometry.setAttribute('size', new THREE.BufferAttribute(this.sizes, 1));

      this.material = new THREE.PointsMaterial({
        size: 1, vertexColors: true, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false,
        sizeAttenuation: true,
      });

      this.mesh = new THREE.Points(this.geometry, this.material);
      this.mesh.frustumCulled = false;
      this.scene.add(this.mesh);
    }

    setConfig(config) {
      this.config = config || {};
      if (config && config.renderMode === 'sprite') {
        this.material.blending = THREE.AdditiveBlending;
      }
    }

    update(dt) {
      if (!this.config) return;
      this.time += dt;
      this._spawn(dt);
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.age += dt;
        if (p.age >= p.lifetime) { this._removeParticle(i); continue; }
        this._updateParticle(p, dt);
      }
      this._updateBuffers();
    }

    _spawn(dt) {
      const cfg = this.config;
      const rate = cfg.rate || 0;
      this.spawnAccum += rate * dt;
      const count = Math.floor(this.spawnAccum);
      this.spawnAccum -= count;
      const available = this.maxParticles - this.particles.length;
      const toSpawn = Math.min(count, available);
      for (let i = 0; i < toSpawn; i++) this._spawnParticle();
      if (this.time < dt * 2) this.burst(50);
    }

    _spawnParticle() {
      const cfg = this.config;
      const pos = this._getEmitPosition();
      const lifetime = (cfg.lifeMin || 1) + Math.random() * ((cfg.lifeMax || 2) - (cfg.lifeMin || 1));
      const speed = (cfg.speedMin || 1) + Math.random() * ((cfg.speedMax || 5) - (cfg.speedMin || 1));
      const angleH = Math.random() * Math.PI * 2;
      const angleV = (Math.random() - 0.5) * Math.PI;
      this.particles.push({
        x: pos.x, y: pos.y, z: pos.z || 0,
        vx: Math.cos(angleH) * Math.cos(angleV) * speed,
        vy: Math.sin(angleV) * speed,
        vz: Math.sin(angleH) * Math.cos(angleV) * speed,
        age: 0, lifetime,
        size: (cfg.sizeMin || 1) + Math.random() * ((cfg.sizeMax || 5) - (cfg.sizeMin || 1)),
        r: 255, g: 255, b: 255,
      });
    }

    _getEmitPosition() {
      const shapes = this.config && this.config.shapes ? this.config.shapes : ['point'];
      const shape = shapes[0] || 'point';
      const r = 2 * Math.random();
      const a = Math.random() * Math.PI * 2;
      switch (shape) {
        case 'sphere': {
          const theta = Math.random() * Math.PI * 2;
          const phi = Math.acos(2 * Math.random() - 1);
          const rad = r;
          return { x: Math.sin(phi) * Math.cos(theta) * rad, y: Math.sin(phi) * Math.sin(theta) * rad, z: Math.cos(phi) * rad };
        }
        case 'box':
          return { x: (Math.random() - 0.5) * 4, y: (Math.random() - 0.5) * 4, z: (Math.random() - 0.5) * 4 };
        case 'circle':
          return { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r };
        case 'cone':
          return { x: Math.cos(a) * r, y: -Math.abs(Math.sin(a)) * r, z: 0 };
        default:
          return { x: 0, y: 0, z: 0 };
      }
    }

    _updateParticle(p, dt) {
      const cfg = this.config;
      const t = p.age / p.lifetime;
      if (cfg.gravity) { p.vy += (cfg.gravity.y || 0) * dt; p.vx += (cfg.gravity.x || 0) * dt; }
      if (cfg.wind) { p.vx += (cfg.wind.x || 0) * dt; p.vy += (cfg.wind.y || 0) * dt; }
      if (cfg.turbulence) {
        p.vx += Math.sin(this.time * 2 + p.y * 0.01) * cfg.turbulence * dt;
        p.vy += Math.cos(this.time * 2 + p.x * 0.01) * cfg.turbulence * dt;
        p.vz += Math.sin(this.time * 1.3 + p.z * 0.01) * cfg.turbulence * 0.5 * dt;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      p.size *= (1 - 0.02 * dt);
      if (cfg.colors) {
        const col = this._sampleGradient(cfg.colors, t);
        p.r = col.r; p.g = col.g; p.b = col.b;
      }
    }

    _sampleGradient(stops, t) {
      t = Math.max(0, Math.min(1, t));
      for (let i = 0; i < stops.length - 1; i++) {
        const a = stops[i], b = stops[i + 1];
        if (t >= a.pos && t <= b.pos) {
          const f = (t - a.pos) / (b.pos - a.pos);
          return { r: a.r + (b.r - a.r) * f, g: a.g + (b.g - a.g) * f, b: a.b + (b.b - a.b) * f };
        }
      }
      return stops[stops.length - 1] || { r: 255, g: 255, b: 255 };
    }

    _removeParticle(index) { this.particles.splice(index, 1); }

    _updateBuffers() {
      const count = this.particles.length;
      for (let i = 0; i < count; i++) {
        const p = this.particles[i];
        const i3 = i * 3;
        this.positions[i3] = p.x; this.positions[i3 + 1] = p.y; this.positions[i3 + 2] = p.z;
        this.colors[i3] = p.r / 255; this.colors[i3 + 1] = p.g / 255; this.colors[i3 + 2] = p.b / 255;
        this.sizes[i] = Math.max(0.05, p.size);
      }
      for (let i = count * 3; i < this.maxParticles * 3; i++) { this.positions[i] = 0; this.colors[i] = 0; }
      for (let i = count; i < this.maxParticles; i++) this.sizes[i] = 0;
      this.geometry.attributes.position.needsUpdate = true;
      this.geometry.attributes.color.needsUpdate = true;
      this.geometry.attributes.size.needsUpdate = true;
      this.geometry.setDrawRange(0, count);
    }

    burst(count) {
      count = count || 50;
      const available = this.maxParticles - this.particles.length;
      const toSpawn = Math.min(count, available);
      for (let i = 0; i < toSpawn; i++) {
        this._spawnParticle();
        if (this.config && this.particles.length > 0) {
          const p = this.particles[this.particles.length - 1];
          const speed = ((this.config.speedMin || 1) + (this.config.speedMax || 5)) / 2;
          const ah = Math.random() * Math.PI * 2;
          const av = (Math.random() - 0.5) * Math.PI;
          p.vx = Math.cos(ah) * Math.cos(av) * speed * (0.5 + Math.random());
          p.vy = Math.sin(av) * speed * (0.5 + Math.random());
          p.vz = Math.sin(ah) * Math.cos(av) * speed * (0.5 + Math.random());
        }
      }
    }

    dispose() {
      this.scene.remove(this.mesh);
      this.geometry.dispose();
      this.material.dispose();
      this.particles = [];
    }
  };

  // ---- Global polygon mode stub (WebGL2 only via extension) ----
  function glPolygonMode(gl, mode) {
    // WebGL2 doesn't support polygon mode; wireframe uses LINES draw mode instead
    // This is a no-op — actual wireframe rendering handled in _renderMesh
  }

  // ─── Shader Editor Bridge ──────────────────────────────────────────────
  // Listens for shader-editor events and updates both Three.js (VGUI) and
  // raw WebGL viewport scenes in real-time.
  function setupShaderEditorBridge() {
    const bus = window.VENGIANCE.EventBus;
    if (!bus) return;

    function updateThreeJSObject(config) {
      const vgui = window.VGUI;
      if (!vgui || !vgui.scene) return false;
      let target = window.__VENGIANCE_SELECTED_OBJECT;
      if (!target) {
        vgui.scene.traverse(function(child) {
          if (child.isMesh && !target) target = child;
        });
      }
      if (!target || !target.material) return false;
      if (config.color) target.material.color.set(config.color);
      if (config.roughness !== undefined) target.material.roughness = config.roughness;
      if (config.metalness !== undefined) target.material.metalness = config.metalness;
      if (config.emissive) target.material.emissive.set(config.emissive);
      target.material.needsUpdate = true;
      return true;
    }

    function updateWebGLViewport(config) {
      const vp = window.VENGIANCE_VIEWPORT;
      if (!vp) return false;
      vp.updateMaterial(config);
      return true;
    }

    bus.on('shader:materialChanged', function(data) {
      if (!data || !data.materialConfig) return;
      updateThreeJSObject(data.materialConfig) || updateWebGLViewport(data.materialConfig);
    });

    bus.on('shader:parameterChanged', function(data) {
      if (!data || !data.materialConfig) return;
      updateThreeJSObject(data.materialConfig) || updateWebGLViewport(data.materialConfig);
    });
  }

  // ---- Test (commented): emit a test event after 2s to verify bridge ----
  // setTimeout(function() {
  //   window.VENGIANCE.EventBus.emit('shader:materialChanged', {
  //     name: 'test',
  //     nodes: ['Principled BSDF', 'Material Output'],
  //     materialConfig: { color: '#ff6600', roughness: 0.3, metalness: 0.8 }
  //   });
  // }, 2000);

  // ---- Auto-Initialize ----
  function initViewport() {
    if (document.getElementById('vp') || document.getElementById('vng-body-viewport')) return null;
    const container = document.getElementById('vengiance-viewport') ||
                      document.getElementById('viewport') ||
                      document.querySelector('.viewport-panel');
    if (!container) {
      return null;
    }

    let canvas = container.querySelector('canvas');
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.style.width = '100%';
      canvas.style.height = '100%';
      canvas.style.display = 'block';
      container.appendChild(canvas);
    }

    // Don't steal WebGL context from Three.js — workspace uses THREE
    var has3 = typeof THREE !== 'undefined' && document.getElementById('viewportCanvas');
    if (has3) {
      console.log('VENGIANCE: Three.js viewport detected — skipping raw WebGL viewport init');
      return null;
    }
    const vp = new Viewport(canvas);
    if (vp.init()) {
      container.style.position = 'relative';
      container.insertAdjacentHTML('beforeend', vp.getOverlayHTML());
      vp._updateOverlayInterval = setInterval(() => vp._updateOverlay(), 100);

      // Expose globally for console access
      window.VENGIANCE_VIEWPORT = vp;

      return vp;
    }
    return null;
  }

  // Auto-init when DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      const vp = initViewport();
      if (vp) console.log('VENGIANCE: Viewport auto-initialized');
      setupShaderEditorBridge();
    });
  } else {
    const vp = initViewport();
    if (vp) console.log('VENGIANCE: Viewport auto-initialized');
    setupShaderEditorBridge();
  }

})();
`;
}

export { generateViewportJS };

export function generateJS() { return generateViewportJS(); }
