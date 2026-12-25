import { V, Mat4 } from '../math.js';

// ── Quaternion helpers ──────────────────────────────────────────────
const Q = {
  identity: () => [0, 0, 0, 1],
  fromAxisAngle: (axis, angle) => {
    const h = angle * 0.5, s = Math.sin(h);
    return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(h)];
  },
  fromEuler: (x, y, z) => {
    const cx = Math.cos(x * 0.5), sx = Math.sin(x * 0.5);
    const cy = Math.cos(y * 0.5), sy = Math.sin(y * 0.5);
    const cz = Math.cos(z * 0.5), sz = Math.sin(z * 0.5);
    return [
      sx * cy * cz - cx * sy * sz,
      cx * sy * cz + sx * cy * sz,
      cx * cy * sz - sx * sy * cz,
      cx * cy * cz + sx * sy * sz
    ];
  },
  mul: (a, b) => [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] + a[1] * b[3] + a[2] * b[0] - a[0] * b[2],
    a[3] * b[2] + a[2] * b[3] + a[0] * b[1] - a[1] * b[0],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]
  ],
  nrm: q => {
    const l = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3]) || 1;
    return [q[0] / l, q[1] / l, q[2] / l, q[3] / l];
  },
  slerp: (a, b, t) => {
    let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    if (dot < 0) { b = [-b[0], -b[1], -b[2], -b[3]]; dot = -dot; }
    if (dot > 0.9995) {
      return [
        a[0] + t * (b[0] - a[0]),
        a[1] + t * (b[1] - a[1]),
        a[2] + t * (b[2] - a[2]),
        a[3] + t * (b[3] - a[3])
      ];
    }
    const theta = Math.acos(dot);
    const st = Math.sin(theta);
    const sa = Math.sin((1 - t) * theta) / st;
    const sb = Math.sin(t * theta) / st;
    return [
      sa * a[0] + sb * b[0],
      sa * a[1] + sb * b[1],
      sa * a[2] + sb * b[2],
      sa * a[3] + sb * b[3]
    ];
  },
  toMat4: q => {
    const [x, y, z, w] = q;
    const xx = x * x, yy = y * y, zz = z * z;
    const xy = x * y, xz = x * z, yz = y * z;
    const wx = w * x, wy = w * y, wz = w * z;
    return [
      1 - 2 * (yy + zz), 2 * (xy + wz), 2 * (xz - wy), 0,
      2 * (xy - wz), 1 - 2 * (xx + zz), 2 * (yz + wx), 0,
      2 * (xz + wy), 2 * (yz - wx), 1 - 2 * (xx + yy), 0,
      0, 0, 0, 1
    ];
  }
};

// ── Mat4 extensions ─────────────────────────────────────────────────
Mat4.invert = m => {
  const inv = new Array(16);
  const [a, b, c, d, e, f, g, h, i, j, k, l, n1, n2, n3, o] = m;
  inv[0] = f * k * o - f * l * n3 - g * j * o + g * l * n2 + h * j * n3 - h * k * n2;
  inv[4] = -e * k * o + e * l * n3 + g * i * o - g * l * n1 - h * i * n3 + h * k * n1;
  inv[8] = e * j * o - e * l * n2 - f * i * o + f * l * n1 + h * i * n2 - h * j * n1;
  inv[12] = -e * j * n3 + e * k * n2 + f * i * n3 - f * k * n1 - g * i * n2 + g * j * n1;
  inv[1] = -b * k * o + b * l * n3 + c * j * o - c * l * n2 - d * j * n3 + d * k * n2;
  inv[5] = a * k * o - a * l * n3 - c * i * o + c * l * n1 + d * i * n3 - d * k * n1;
  inv[9] = -a * j * o + a * l * n2 + b * i * o - b * l * n1 - d * i * n2 + d * j * n1;
  inv[13] = a * j * n3 - a * k * n2 - b * i * n3 + b * k * n1 + c * i * n2 - c * j * n1;
  inv[2] = b * g * o - b * h * n3 - c * f * o + c * h * n2 + d * f * n3 - d * g * n2;
  inv[6] = -a * g * o + a * h * n3 + c * e * o - c * h * n1 - d * e * n3 + d * g * n1;
  inv[10] = a * f * o - a * h * n2 - b * e * o + b * h * n1 + d * e * n2 - d * f * n1;
  inv[14] = -a * f * n3 + a * g * n2 + b * e * n3 - b * g * n1 - c * e * n2 + c * f * n1;
  inv[3] = -b * g * n3 + b * h * n2 + c * f * n3 - c * h * n1 - d * f * n2 + d * g * n1;
  inv[7] = a * g * n3 - a * h * n2 - c * e * n3 + c * h * n0 + d * e * n2 - d * g * n0;
  inv[11] = -a * f * n3 + a * h * n1 + b * e * n3 - b * h * n0 - d * e * n1 + d * f * n0;
  inv[15] = a * f * n2 - a * g * n1 - b * e * n2 + b * g * n0 + c * e * n1 - c * f * n0;
  let det = a * inv[0] + b * inv[4] + c * inv[8] + d * inv[12];
  if (!det) return Mat4.identity();
  det = 1 / det;
  for (let i = 0; i < 16; i++) inv[i] *= det;
  return inv;
};

Mat4.transpose = m => [
  m[0], m[4], m[8], m[12],
  m[1], m[5], m[9], m[13],
  m[2], m[6], m[10], m[14],
  m[3], m[7], m[11], m[15]
];

Mat4.fromTRS = (t, r, s) => {
  const q = Q.toMat4(Q.nrm(r));
  const sm = Mat4.scale(s);
  const rm = q;
  const tm = Mat4.translate(t);
  return Mat4.mul(tm, Mat4.mul(rm, sm));
};

Mat4.decompose = m => {
  const t = [m[12], m[13], m[14]];
  const s = [
    Math.sqrt(m[0] * m[0] + m[1] * m[1] + m[2] * m[2]),
    Math.sqrt(m[4] * m[4] + m[5] * m[5] + m[6] * m[6]),
    Math.sqrt(m[8] * m[8] + m[9] * m[9] + m[10] * m[10])
  ];
  const invS = [1 / (s[0] || 1), 1 / (s[1] || 1), 1 / (s[2] || 1)];
  const r0 = [m[0] * invS[0], m[1] * invS[0], m[2] * invS[0]];
  const r1 = [m[4] * invS[1], m[5] * invS[1], m[6] * invS[1]];
  const r2 = [m[8] * invS[2], m[9] * invS[2], m[10] * invS[2]];
  const trace = r0[0] + r1[1] + r2[2];
  let q;
  if (trace > 0) {
    const w = Math.sqrt(trace + 1) * 2;
    q = [(r2[1] - r1[2]) / w, (r0[2] - r2[0]) / w, (r1[0] - r0[1]) / w, w / 4];
  } else if (r0[0] > r1[1] && r0[0] > r2[2]) {
    const w = Math.sqrt(r0[0] - r1[1] - r2[2] + 1) * 2;
    q = [w / 4, (r0[1] + r1[0]) / w, (r0[2] + r2[0]) / w, (r2[1] - r1[2]) / w];
  } else if (r1[1] > r2[2]) {
    const w = Math.sqrt(r1[1] - r0[0] - r2[2] + 1) * 2;
    q = [(r0[1] + r1[0]) / w, w / 4, (r1[2] + r2[1]) / w, (r0[2] - r2[0]) / w];
  } else {
    const w = Math.sqrt(r2[2] - r0[0] - r1[1] + 1) * 2;
    q = [(r0[2] + r2[0]) / w, (r1[2] + r2[1]) / w, w / 4, (r1[0] - r0[1]) / w];
  }
  return { t, r: Q.nrm(q), s };
};

Mat4.rotateX = a => {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1];
};

Mat4.rotateZ = a => {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
};

// ── Bone ────────────────────────────────────────────────────────────
export class Bone {
  constructor(id, name, parentId = -1) {
    this.id = id;
    this.name = name;
    this.parent = parentId;
    this.localTransform = Mat4.identity();
    this.inverseBindPose = Mat4.identity();
    this.children = [];
    this.rotationLimit = null;
  }
}

// ── Skeleton ────────────────────────────────────────────────────────
export class Skeleton {
  constructor() {
    this.bones = [];
    this._boneIndex = {};
    this._globalCache = new Map();
    this._dirty = true;
  }

  addBone(name, parentId = -1) {
    const id = this.bones.length;
    const bone = new Bone(id, name, parentId);
    this.bones.push(bone);
    this._boneIndex[name] = id;
    if (parentId >= 0 && parentId < id) {
      this.bones[parentId].children.push(id);
    }
    this._dirty = true;
    return bone;
  }

  getBone(name) {
    const id = this._boneIndex[name];
    return id !== undefined ? this.bones[id] : null;
  }

  getBoneId(name) {
    const id = this._boneIndex[name];
    return id !== undefined ? id : -1;
  }

  computeInverseBindPose() {
    for (let i = 0; i < this.bones.length; i++) {
      this.bones[i].inverseBindPose = Mat4.invert(this.getGlobalTransform(i));
    }
    this._dirty = true;
  }

  getGlobalTransform(boneId) {
    if (this._dirty || !this._globalCache.has(boneId)) {
      this._rebuildGlobalCache();
    }
    return this._globalCache.get(boneId) || Mat4.identity();
  }

  _rebuildGlobalCache() {
    this._globalCache.clear();
    for (let i = 0; i < this.bones.length; i++) {
      this._computeGlobal(i);
    }
    this._dirty = false;
  }

  _computeGlobal(boneId) {
    if (this._globalCache.has(boneId)) return this._globalCache.get(boneId);
    const bone = this.bones[boneId];
    let m = bone.localTransform;
    if (bone.parent >= 0) {
      m = Mat4.mul(this._computeGlobal(bone.parent), m);
    }
    this._globalCache.set(boneId, m);
    return m;
  }

  setPose(boneId, transform) {
    this.bones[boneId].localTransform = transform;
    this._dirty = true;
  }

  setPoseByName(name, transform) {
    const id = this.getBoneId(name);
    if (id >= 0) this.setPose(id, transform);
  }

  getPose(boneId) {
    return this.bones[boneId].localTransform;
  }

  resetPose() {
    for (const bone of this.bones) {
      bone.localTransform = Mat4.identity();
    }
    this._dirty = true;
  }

  markDirty() {
    this._dirty = true;
  }

  getJointMatrix(boneId) {
    return Mat4.mul(this.getGlobalTransform(boneId), this.bones[boneId].inverseBindPose);
  }

  getJointMatrices() {
    return this.bones.map((_, i) => this.getJointMatrix(i));
  }

  applyJointLimits(constraints) {
    for (const [boneId, limits] of Object.entries(constraints)) {
      const bone = this.bones[boneId];
      if (!bone) continue;
      const { t, r, s } = Mat4.decompose(bone.localTransform);
      if (limits.minRot && limits.maxRot) {
        r[0] = Math.max(limits.minRot[0], Math.min(limits.maxRot[0], r[0]));
        r[1] = Math.max(limits.minRot[1], Math.min(limits.maxRot[1], r[1]));
        r[2] = Math.max(limits.minRot[2], Math.min(limits.maxRot[2], r[2]));
      }
      if (limits.minPos && limits.maxPos) {
        t[0] = Math.max(limits.minPos[0], Math.min(limits.maxPos[0], t[0]));
        t[1] = Math.max(limits.minPos[1], Math.min(limits.maxPos[1], t[1]));
        t[2] = Math.max(limits.minPos[2], Math.min(limits.maxPos[2], t[2]));
      }
      bone.localTransform = Mat4.fromTRS(t, r, s);
    }
    this._dirty = true;
  }

  traverse(fn, boneId = 0) {
    const bone = this.bones[boneId];
    if (!bone) return;
    fn(bone);
    for (const childId of bone.children) {
      this.traverse(fn, childId);
    }
  }
}

// ── Keyframe ────────────────────────────────────────────────────────
export class Keyframe {
  constructor(time, value, interpolation = 'linear') {
    this.time = time;
    this.value = value;
    this.interpolation = interpolation;
    this.tangentIn = null;
    this.tangentOut = null;
  }
}

// ── AnimationClip ───────────────────────────────────────────────────
export class AnimationClip {
  constructor(name, duration = 1, fps = 30) {
    this.name = name;
    this.duration = duration;
    this.fps = fps;
    this.channels = [];
  }

  addChannel(boneId, property, keyframes) {
    this.channels.push({ boneId, property, keyframes });
    return this;
  }

  addPositionChannel(boneId, keyframes) {
    return this.addChannel(boneId, 'position', keyframes);
  }

  addRotationChannel(boneId, keyframes) {
    return this.addChannel(boneId, 'rotation', keyframes);
  }

  addScaleChannel(boneId, keyframes) {
    return this.addChannel(boneId, 'scale', keyframes);
  }

  getChannel(boneId, property) {
    return this.channels.find(c => c.boneId === boneId && c.property === property) || null;
  }

  static interpolate(keyframes, time) {
    if (!keyframes.length) return null;
    if (keyframes.length === 1) return keyframes[0].value;
    if (time <= keyframes[0].time) return keyframes[0].value;
    if (time >= keyframes[keyframes.length - 1].time) return keyframes[keyframes.length - 1].value;
    let i = 0;
    while (i < keyframes.length - 1 && keyframes[i + 1].time <= time) i++;
    const a = keyframes[i];
    const b = keyframes[i + 1];
    const t = (time - a.time) / (b.time - a.time);
    return AnimationClip._lerpKeyframe(a, b, t);
  }

  static _lerpKeyframe(a, b, t) {
    if (a.interpolation === 'step') return a.value;
    if (Array.isArray(a.value)) {
      if (a.value.length === 4) return Q.slerp(a.value, b.value, t);
      return V.lerp(a.value, b.value, t);
    }
    return a.value + t * (b.value - a.value);
  }
}

// ── AnimationEvent ──────────────────────────────────────────────────
class AnimationEvent {
  constructor(time, callback, name = '') {
    this.time = time;
    this.callback = callback;
    this.name = name;
    this.fired = false;
  }
}

// ── AnimationPlayer ─────────────────────────────────────────────────
export class AnimationPlayer {
  constructor(skeleton) {
    this.skeleton = skeleton;
    this.clips = {};
    this._activeClips = [];
    this._events = [];
    this.time = 0;
    this.speed = 1;
    this.loop = false;
    this.pingpong = false;
    this._direction = 1;
    this._playing = false;
    this._blendPairs = [];
  }

  addClip(clip) {
    this.clips[clip.name] = clip;
    return this;
  }

  addEvent(clipName, time, callback, name = '') {
    if (!this._events[clipName]) this._events[clipName] = [];
    this._events[clipName].push(new AnimationEvent(time, callback, name));
    return this;
  }

  play(clipName, loop = null) {
    const clip = this.clips[clipName];
    if (!clip) return this;
    this._activeClips = [{ clip, weight: 1 }];
    this._playing = true;
    this.time = 0;
    this._direction = 1;
    if (loop !== null) this.loop = loop;
    this._resetEvents(clipName);
    return this;
  }

  blend(clip1Name, clip2Name, weight) {
    const c1 = this.clips[clip1Name];
    const c2 = this.clips[clip2Name];
    if (!c1 || !c2) return this;
    this._activeClips = [
      { clip: c1, weight: 1 - weight },
      { clip: c2, weight }
    ];
    this._playing = true;
    return this;
  }

  crossFade(fromClipName, toClipName, duration) {
    const from = this.clips[fromClipName];
    const to = this.clips[toClipName];
    if (!from || !to) return this;
    this._activeClips = [
      { clip: from, weight: 1, fadeOut: duration, fadeTime: 0 },
      { clip: to, weight: 0, fadeIn: duration, fadeTime: 0 }
    ];
    this._playing = true;
    return this;
  }

  pause() {
    this._playing = false;
    return this;
  }

  stop() {
    this._playing = false;
    this.time = 0;
    this._activeClips = [];
    this.skeleton.resetPose();
    return this;
  }

  setTime(t) {
    this.time = t;
    this._resetAllEvents();
    return this;
  }

  getTime() {
    return this.time;
  }

  get isPlaying() {
    return this._playing;
  }

  get currentClip() {
    return this._activeClips.length ? this._activeClips[0].clip : null;
  }

  update(dt) {
    if (!this._playing || !this._activeClips.length) return;
    const scaledDt = dt * this.speed * this._direction;
    this.time += scaledDt;
    for (const ac of this._activeClips) {
      if (ac.fadeOut !== undefined) {
        ac.fadeTime += dt;
        ac.weight = Math.max(0, 1 - ac.fadeTime / ac.fadeOut);
      }
      if (ac.fadeIn !== undefined) {
        ac.fadeTime += dt;
        ac.weight = Math.min(1, ac.fadeTime / ac.fadeIn);
      }
    }
    const clip = this._activeClips[0].clip;
    const dur = clip.duration;
    if (this.pingpong) {
      if (this.time >= dur) { this.time = dur - (this.time - dur); this._direction = -1; }
      else if (this.time < 0) { this.time = -this.time; this._direction = 1; }
    } else if (this.loop) {
      this.time = this.time % dur;
      if (this.time < 0) this.time += dur;
    } else {
      if (this.time >= dur) {
        this.time = dur;
        this._playing = false;
      } else if (this.time < 0) {
        this.time = 0;
      }
    }
    this._applyClips();
    this._fireEvents(clip.name);
    this.skeleton.markDirty();
  }

  _applyClips() {
    const boneTransforms = new Map();
    for (const ac of this._activeClips) {
      const { clip, weight } = ac;
      if (weight <= 0) continue;
      for (const ch of clip.channels) {
        const val = AnimationClip.interpolate(ch.keyframes, this.time);
        if (val === null) continue;
        if (!boneTransforms.has(ch.boneId)) {
          boneTransforms.set(ch.boneId, {});
        }
        const bt = boneTransforms.get(ch.boneId);
        if (weight >= 0.999) {
          bt[ch.property] = val;
        } else {
          bt[ch.property] = this._blendValue(bt[ch.property], val, ch.property, weight);
        }
      }
    }
    for (const [boneId, props] of boneTransforms) {
      const bone = this.skeleton.bones[boneId];
      if (!bone) continue;
      const pos = props.position || Mat4.decompose(bone.localTransform).t;
      const rot = props.rotation || Mat4.decompose(bone.localTransform).r;
      const scl = props.scale || Mat4.decompose(bone.localTransform).s;
      bone.localTransform = Mat4.fromTRS(
        pos.length === 3 ? pos : [0, 0, 0],
        rot.length === 4 ? rot : Q.identity(),
        scl.length === 3 ? scl : [1, 1, 1]
      );
    }
  }

  _blendValue(existing, incoming, property, weight) {
    if (property === 'rotation') {
      const ex = existing || Q.identity();
      return Q.slerp(ex, incoming, weight);
    }
    if (property === 'position' || property === 'scale') {
      const ex = existing || (property === 'position' ? [0, 0, 0] : [1, 1, 1]);
      return V.lerp(ex, incoming, weight);
    }
    return incoming;
  }

  _fireEvents(clipName) {
    const events = this._events[clipName];
    if (!events) return;
    for (const ev of events) {
      if (!ev.fired && this.time >= ev.time) {
        ev.fired = true;
        ev.callback({ time: this.time, name: ev.name, clip: clipName });
      }
    }
  }

  _resetEvents(clipName) {
    const events = this._events[clipName];
    if (events) for (const ev of events) ev.fired = false;
  }

  _resetAllEvents() {
    for (const key in this._events) {
      for (const ev of this._events[key]) ev.fired = false;
    }
  }
}

// ── SkinWeights ─────────────────────────────────────────────────────
export class SkinWeights {
  constructor(vertexCount) {
    this.vertexCount = vertexCount;
    this.boneIndices = new Uint8Array(vertexCount * 4);
    this.weights = new Float32Array(vertexCount * 4);
    this._normalized = false;
  }

  setWeight(vertex, boneSlot, boneId, weight) {
    const idx = vertex * 4 + boneSlot;
    this.boneIndices[idx] = boneId;
    this.weights[idx] = weight;
    this._normalized = false;
  }

  getWeights(vertex) {
    const idx = vertex * 4;
    return {
      indices: [this.boneIndices[idx], this.boneIndices[idx + 1], this.boneIndices[idx + 2], this.boneIndices[idx + 3]],
      weights: [this.weights[idx], this.weights[idx + 1], this.weights[idx + 2], this.weights[idx + 3]]
    };
  }

  normalize() {
    for (let v = 0; v < this.vertexCount; v++) {
      const idx = v * 4;
      let sum = this.weights[idx] + this.weights[idx + 1] + this.weights[idx + 2] + this.weights[idx + 3];
      if (sum > 0) {
        const inv = 1 / sum;
        this.weights[idx] *= inv;
        this.weights[idx + 1] *= inv;
        this.weights[idx + 2] *= inv;
        this.weights[idx + 3] *= inv;
      } else {
        this.weights[idx] = 1;
      }
    }
    this._normalized = true;
  }

  applySkinning(skeleton, vertices, normals = null, outputNormals = null) {
    if (!this._normalized) this.normalize();
    const out = new Float32Array(vertices.length);
    const nOut = outputNormals ? new Float32Array(outputNormals.length) : null;
    for (let v = 0; v < this.vertexCount; v++) {
      const idx = v * 4;
      const b0 = this.boneIndices[idx], b1 = this.boneIndices[idx + 1];
      const b2 = this.boneIndices[idx + 2], b3 = this.boneIndices[idx + 3];
      const w0 = this.weights[idx], w1 = this.weights[idx + 1];
      const w2 = this.weights[idx + 2], w3 = this.weights[idx + 3];
      const j0 = skeleton.getJointMatrix(b0);
      const j1 = b1 ? skeleton.getJointMatrix(b1) : j0;
      const j2 = b2 ? skeleton.getJointMatrix(b2) : j0;
      const j3 = b3 ? skeleton.getJointMatrix(b3) : j0;
      const vx = vertices[v * 3], vy = vertices[v * 3 + 1], vz = vertices[v * 3 + 2];
      let tx = 0, ty = 0, tz = 0;
      if (w0 > 0) { tx += w0 * (j0[0] * vx + j0[4] * vy + j0[8] * vz + j0[12]); ty += w0 * (j0[1] * vx + j0[5] * vy + j0[9] * vz + j0[13]); tz += w0 * (j0[2] * vx + j0[6] * vy + j0[10] * vz + j0[14]); }
      if (w1 > 0) { tx += w1 * (j1[0] * vx + j1[4] * vy + j1[8] * vz + j1[12]); ty += w1 * (j1[1] * vx + j1[5] * vy + j1[9] * vz + j1[13]); tz += w1 * (j1[2] * vx + j1[6] * vy + j1[10] * vz + j1[14]); }
      if (w2 > 0) { tx += w2 * (j2[0] * vx + j2[4] * vy + j2[8] * vz + j2[12]); ty += w2 * (j2[1] * vx + j2[5] * vy + j2[9] * vz + j2[13]); tz += w2 * (j2[2] * vx + j2[6] * vy + j2[10] * vz + j2[14]); }
      if (w3 > 0) { tx += w3 * (j3[0] * vx + j3[4] * vy + j3[8] * vz + j3[12]); ty += w3 * (j3[1] * vx + j3[5] * vy + j3[9] * vz + j3[13]); tz += w3 * (j3[2] * vx + j3[6] * vy + j3[10] * vz + j3[14]); }
      out[v * 3] = tx;
      out[v * 3 + 1] = ty;
      out[v * 3 + 2] = tz;
      if (nOut && normals) {
        let nx = 0, ny = 0, nz = 0;
        const nm0 = Mat4.transpose(j0);
        const nm1 = b1 ? Mat4.transpose(j1) : nm0;
        const nm2 = b2 ? Mat4.transpose(j2) : nm0;
        const nm3 = b3 ? Mat4.transpose(j3) : nm0;
        const nvx = normals[v * 3], nvy = normals[v * 3 + 1], nvz = normals[v * 3 + 2];
        if (w0 > 0) { nx += w0 * (nm0[0] * nvx + nm0[4] * nvy + nm0[8] * nvz); ny += w0 * (nm0[1] * nvx + nm0[5] * nvy + nm0[9] * nvz); nz += w0 * (nm0[2] * nvx + nm0[6] * nvy + nm0[10] * nvz); }
        if (w1 > 0) { nx += w1 * (nm1[0] * nvx + nm1[4] * nvy + nm1[8] * nvz); ny += w1 * (nm1[1] * nvx + nm1[5] * nvy + nm1[9] * nvz); nz += w1 * (nm1[2] * nvx + nm1[6] * nvy + nm1[10] * nvz); }
        if (w2 > 0) { nx += w2 * (nm2[0] * nvx + nm2[4] * nvy + nm2[8] * nvz); ny += w2 * (nm2[1] * nvx + nm2[5] * nvy + nm2[9] * nvz); nz += w2 * (nm2[2] * nvx + nm2[6] * nvy + nm2[10] * nvz); }
        if (w3 > 0) { nx += w3 * (nm3[0] * nvx + nm3[4] * nvy + nm3[8] * nvz); ny += w3 * (nm3[1] * nvx + nm3[5] * nvy + nm3[9] * nvz); nz += w3 * (nm3[2] * nvx + nm3[6] * nvy + nm3[10] * nvz); }
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nOut[v * 3] = nx / nl;
        nOut[v * 3 + 1] = ny / nl;
        nOut[v * 3 + 2] = nz / nl;
      }
    }
    return { vertices: out, normals: nOut };
  }

  static fromData(indices, weights, vertexCount) {
    const skin = new SkinWeights(vertexCount);
    skin.boneIndices.set(indices);
    skin.weights.set(weights);
    skin.normalize();
    return skin;
  }
}
