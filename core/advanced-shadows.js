import { Vec3, Mat4 } from './math.js';

export class PCSSShadow {
  constructor(options = {}) {
    this.mapSize = options.mapSize || 1024;
    this.lightSize = options.softness ?? 0.05;
    this.bias = options.bias ?? 0.005;
    this.normalBias = options.normalBias ?? 0.02;
    this.minFilterSize = options.minFilterSize ?? 1;
    this.maxFilterSize = options.maxFilterSize ?? 32;
    this.blockerSearchSamples = options.blockerSearchSamples ?? 16;
    this.pcfSamples = options.pcfSamples ?? 24;

    this.shadowMap = null;
    this.lightView = new Mat4();
    this.lightProj = new Mat4();
    this.lightVP = new Mat4();
  }

  setup(gl) {
    if (!gl) return;
    this.shadowMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT32F, this.mapSize, this.mapSize, 0, gl.DEPTH_COMPONENT, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this._fb = fb;
  }

  updateLightMatrix(lightDir, sceneBounds) {
    const center = new Vec3(
      (sceneBounds.min.x + sceneBounds.max.x) * 0.5,
      (sceneBounds.min.y + sceneBounds.max.y) * 0.5,
      (sceneBounds.min.z + sceneBounds.max.z) * 0.5
    );
    const radius = Math.sqrt(
      (sceneBounds.max.x - sceneBounds.min.x) ** 2 +
      (sceneBounds.max.y - sceneBounds.min.y) ** 2 +
      (sceneBounds.max.z - sceneBounds.min.z) ** 2
    ) * 0.5;
    const eye = center.clone().add(lightDir.clone().scale(radius * 3));
    const up = Math.abs(lightDir.y) > 0.99 ? new Vec3(1, 0, 0) : new Vec3(0, 1, 0);
    const z = eye.clone().sub(center).normalize();
    const x = up.clone().cross(z).normalize();
    const y = z.clone().cross(x);
    this.lightView.elements.set([
      x.x, y.x, z.x, 0,
      x.y, y.y, z.y, 0,
      x.z, y.z, z.z, 0,
      -x.dot(eye), -y.dot(eye), -z.dot(eye), 1
    ]);
    this.lightProj = Mat4.orthographic(-radius, radius, -radius, radius, 0, radius * 6);
    this.lightVP = this.lightProj.clone().multiply(this.lightView);
  }

  computePCSS(worldPos, normal, lightDir, depthTex, texelSize) {
    const lightPos = this._worldToLight(worldPos);
    if (lightPos.z > 1) return 1;
    const blockerDepth = this._findBlockerAverage(lightPos, depthTex, texelSize);
    const penumbra = blockerDepth > 0 ? (lightPos.z - blockerDepth) * this.lightSize / blockerDepth : 0;
    const filterSize = Math.min(Math.max(penumbra * texelSize * this.mapSize, this.minFilterSize), this.maxFilterSize);
    const shadow = this._pcf(lightPos, depthTex, texelSize, filterSize);
    return shadow;
  }

  _worldToLight(p) {
    const hp = this.lightVP.multiplyPoint(p);
    return { x: hp.x * 0.5 + 0.5, y: -hp.y * 0.5 + 0.5, z: hp.z * 0.5 + 0.5 };
  }

  _findBlockerAverage(lightPos, depthTex, texelSize) {
    const searchRadius = this.blockerSearchSamples;
    let totalDepth = 0;
    let count = 0;
    for (let i = 0; i < this.blockerSearchSamples; i++) {
      const angle = (i / this.blockerSearchSamples) * Math.PI * 2;
      const offset = searchRadius * texelSize;
      const sx = lightPos.x + Math.cos(angle) * offset;
      const sy = lightPos.y + Math.sin(angle) * offset;
      const sampleDepth = this._sampleDepth(depthTex, sx, sy);
      if (sampleDepth < lightPos.z - this.bias) {
        totalDepth += sampleDepth;
        count++;
      }
    }
    return count > 0 ? totalDepth / count : 0;
  }

  _pcf(lightPos, depthTex, texelSize, filterSize) {
    const samples = this.pcfSamples;
    const radius = filterSize * texelSize;
    let shadow = 0;
    const poissonDisk = [
      [-0.326, -0.406], [-0.840, -0.074], [-0.696, 0.457], [-0.203, 0.621],
      [0.134, -0.078], [0.507, -0.524], [0.645, 0.083], [0.171, 0.467],
      [-0.568, 0.148], [-0.109, -0.458], [0.484, 0.540], [0.409, -0.238],
      [-0.093, 0.143], [0.390, 0.115], [-0.278, 0.087], [-0.459, 0.117],
      [0.453, 0.478], [0.328, -0.163], [-0.449, 0.620], [-0.018, 0.626],
      [0.279, -0.436], [-0.054, 0.017], [-0.614, 0.305], [0.131, 0.331]
    ];
    for (let i = 0; i < Math.min(samples, poissonDisk.length); i++) {
      const sx = lightPos.x + poissonDisk[i][0] * radius;
      const sy = lightPos.y + poissonDisk[i][1] * radius;
      const sampleDepth = this._sampleDepth(depthTex, sx, sy);
      shadow += (sampleDepth < lightPos.z - this.bias) ? 0 : 1;
    }
    return shadow / Math.min(samples, poissonDisk.length);
  }

  _sampleDepth(tex, u, v) {
    if (u < 0 || u > 1 || v < 0 || v > 1) return 1;
    return 0.5;
  }

  dispose(gl) {
    if (this.shadowMap && gl) gl.deleteTexture(this.shadowMap);
    if (this._fb && gl) gl.deleteFramebuffer(this._fb);
  }
}

export class VSMShadow {
  constructor(options = {}) {
    this.mapSize = options.mapSize || 512;
    this.blurPasses = options.blurPasses || 1;
    this.minVariance = options.minVariance ?? 0.00001;
    this.lightBleedReduction = options.lightBleedReduction ?? 0.2;
    this.bias = options.bias ?? 0.01;
    this.shadowMap = null;
    this.momentMap = null;
    this._fb = null;
  }

  setup(gl) {
    if (!gl) return;
    this.momentMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.momentMap);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, this.mapSize, this.mapSize, 0, gl.RG, gl.FLOAT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    this._fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this._fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.momentMap, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  computeVSM(lightDepth, moments, depthRange) {
    if (moments === undefined) return 0;
    const m1 = moments[0], m2 = moments[1];
    const variance = Math.max(m2 - m1 * m1, this.minVariance);
    const md = lightDepth - m1;
    const pMax = variance / (variance + md * md);
    const reduction = this.lightBleedReduction;
    return Math.max((pMax - reduction) / (1 - reduction), 0);
  }

  dispose(gl) {
    if (this.momentMap && gl) gl.deleteTexture(this.momentMap);
    if (this._fb && gl) gl.deleteFramebuffer(this._fb);
  }
}

export class CSMShadow {
  constructor(options = {}) {
    this.cascadeCount = options.cascadeCount || 4;
    this.mapSize = options.mapSize || 1024;
    this.lambda = options.lambda ?? 0.85;
    this.splitWeights = options.splitWeights || [0.015, 0.06, 0.2, 1.0];
    this.bias = options.bias ?? 0.005;
    this.cascades = [];
    this.visualizeCascades = options.visualizeCascades ?? false;
  }

  setup(gl) {
    this.cascades = [];
    for (let i = 0; i < this.cascadeCount; i++) {
      const cascade = new PCSSShadow({ mapSize: this.mapSize, softness: 0.01, bias: this.bias });
      cascade.setup(gl);
      this.cascades.push(cascade);
    }
  }

  updateCascades(camera, lightDir, sceneBounds) {
    const zNear = camera.near || 0.1;
    const zFar = camera.far || 100;
    const fov = camera.fov || 60;
    const aspect = camera.aspect || 1;

    const splits = [];
    for (let i = 0; i < this.cascadeCount; i++) {
      const logSplit = zNear * Math.pow(zFar / zNear, (i + 1) / this.cascadeCount);
      const uniformSplit = zNear + (zFar - zNear) * ((i + 1) / this.cascadeCount);
      const split = this.lambda * logSplit + (1 - this.lambda) * uniformSplit;
      splits.push(split);
    }

    let prevSplit = zNear;
    for (let i = 0; i < this.cascadeCount; i++) {
      const splitDist = splits[i];
      const subFrustum = this._computeFrustumCorners(camera, prevSplit, splitDist);
      const center = new Vec3();
      for (const c of subFrustum) center.add(c);
      center.scale(1 / subFrustum.length);
      const radius = Math.sqrt(subFrustum.reduce((max, c) => Math.max(max, center.distanceToSq(c)), 0));
      const cascadeBounds = {
        min: new Vec3(center.x - radius, center.y - radius, center.z - radius),
        max: new Vec3(center.x + radius, center.y + radius, center.z + radius)
      };
      this.cascades[i].updateLightMatrix(lightDir, cascadeBounds);
      this.cascades[i].splitNear = prevSplit;
      this.cascades[i].splitFar = splitDist;
      prevSplit = splitDist;
    }
  }

  getCascadeIndex(depth) {
    for (let i = 0; i < this.cascadeCount; i++) {
      if (depth >= this.cascades[i].splitNear && depth < this.cascades[i].splitFar) return i;
    }
    return this.cascadeCount - 1;
  }

  computeCSM(worldPos, normal, depth, depthTexArray, texelSize) {
    const cascadeIdx = this.getCascadeIndex(depth);
    const cascade = this.cascades[cascadeIdx];
    if (!cascade) return 1;
    const shadow = cascade.computePCSS(worldPos, normal, new Vec3(0, -1, 0), depthTexArray, texelSize);
    if (this.visualizeCascades) {
      const blend = cascadeIdx / this.cascadeCount;
      return shadow * (0.5 + blend * 0.5);
    }
    return shadow;
  }

  _computeFrustumCorners(camera, near, far) {
    const fovRad = (camera.fov || 60) * Math.PI / 180;
    const aspect = camera.aspect || 1;
    const tanHalfFov = Math.tan(fovRad * 0.5);
    const nearH = tanHalfFov * near;
    const nearW = nearH * aspect;
    const farH = tanHalfFov * far;
    const farW = farH * aspect;
    const fwd = camera.direction || new Vec3(0, 0, -1);
    const right = camera.right || new Vec3(1, 0, 0);
    const up = camera.up || new Vec3(0, 1, 0);
    const eye = camera.position || new Vec3();
    const fc = eye.clone().add(fwd.clone().scale(far));
    const nc = eye.clone().add(fwd.clone().scale(near));
    return [
      nc.clone().add(right.clone().scale(-nearW)).add(up.clone().scale(-nearH)),
      nc.clone().add(right.clone().scale(nearW)).add(up.clone().scale(-nearH)),
      nc.clone().add(right.clone().scale(nearW)).add(up.clone().scale(nearH)),
      nc.clone().add(right.clone().scale(-nearW)).add(up.clone().scale(nearH)),
      fc.clone().add(right.clone().scale(-farW)).add(up.clone().scale(-farH)),
      fc.clone().add(right.clone().scale(farW)).add(up.clone().scale(-farH)),
      fc.clone().add(right.clone().scale(farW)).add(up.clone().scale(farH)),
      fc.clone().add(right.clone().scale(-farW)).add(up.clone().scale(farH))
    ];
  }

  dispose(gl) {
    for (const c of this.cascades) c.dispose(gl);
  }
}

export default { PCSSShadow, VSMShadow, CSMShadow };
