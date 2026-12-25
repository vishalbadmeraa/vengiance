import { Vec3, Quat } from './math.js';

const { PI, cos, sin, pow, sqrt, acos, asin, atan2, abs } = Math;

export const Easing = {
  names: [
    'linear',
    'easeInQuad', 'easeOutQuad', 'easeInOutQuad',
    'easeInCubic', 'easeOutCubic', 'easeInOutCubic',
    'easeInQuart', 'easeOutQuart', 'easeInOutQuart',
    'easeInQuint', 'easeOutQuint', 'easeInOutQuint',
    'easeInSine', 'easeOutSine', 'easeInOutSine',
    'easeInExpo', 'easeOutExpo', 'easeInOutExpo',
    'easeInCirc', 'easeOutCirc', 'easeInOutCirc',
    'easeInElastic', 'easeOutElastic', 'easeInOutElastic',
    'easeInBack', 'easeOutBack', 'easeInOutBack',
    'easeInBounce', 'easeOutBounce', 'easeInOutBounce'
  ],

  linear(t) { return t; },

  easeInQuad(t) { return t * t; },
  easeOutQuad(t) { return t * (2 - t); },
  easeInOutQuad(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; },

  easeInCubic(t) { return t * t * t; },
  easeOutCubic(t) { return (--t) * t * t + 1; },
  easeInOutCubic(t) { return t < 0.5 ? 4 * t * t * t : (--t) * t * t * 4 + 1; },

  easeInQuart(t) { return t * t * t * t; },
  easeOutQuart(t) { return 1 - (--t) * t * t * t; },
  easeInOutQuart(t) { return t < 0.5 ? 8 * t * t * t * t : 1 - 8 * (--t) * t * t * t; },

  easeInQuint(t) { return t * t * t * t * t; },
  easeOutQuint(t) { return 1 + (--t) * t * t * t * t; },
  easeInOutQuint(t) { return t < 0.5 ? 16 * t * t * t * t * t : 1 + 16 * (--t) * t * t * t * t; },

  easeInSine(t) { return 1 - cos((t * PI) / 2); },
  easeOutSine(t) { return sin((t * PI) / 2); },
  easeInOutSine(t) { return -(cos(PI * t) - 1) / 2; },

  easeInExpo(t) { return t === 0 ? 0 : pow(2, 10 * (t - 1)); },
  easeOutExpo(t) { return t === 1 ? 1 : 1 - pow(2, -10 * t); },
  easeInOutExpo(t) {
    if (t === 0) return 0;
    if (t === 1) return 1;
    return t < 0.5 ? pow(2, 20 * t - 10) / 2 : (2 - pow(2, -20 * t + 10)) / 2;
  },

  easeInCirc(t) { return 1 - sqrt(1 - t * t); },
  easeOutCirc(t) { return sqrt(1 - (--t) * t); },
  easeInOutCirc(t) {
    return t < 0.5
      ? (1 - sqrt(1 - 4 * t * t)) / 2
      : (sqrt(1 - 4 * (t - 1) * t) + 1) / 2;
  },

  easeInElastic(t, amplitude = 1, period = 0.3) {
    if (t === 0 || t === 1) return t;
    const s = period / (2 * PI) * asin(1 / amplitude);
    return -(amplitude * pow(2, 10 * (t - 1)) * sin(((t - 1 - s) * 2 * PI) / period));
  },
  easeOutElastic(t, amplitude = 1, period = 0.3) {
    if (t === 0 || t === 1) return t;
    const s = period / (2 * PI) * asin(1 / amplitude);
    return amplitude * pow(2, -10 * t) * sin(((t - s) * 2 * PI) / period) + 1;
  },
  easeInOutElastic(t, amplitude = 1, period = 0.3) {
    if (t === 0 || t === 1) return t;
    const s = period / (2 * PI) * asin(1 / amplitude);
    if (t < 0.5) {
      return -(amplitude * pow(2, 20 * t - 10) * sin(((20 * t - 11.125) * 2 * PI) / period)) / 2;
    }
    return amplitude * pow(2, -20 * t + 10) * sin(((20 * t - 11.125) * 2 * PI) / period) / 2 + 1;
  },

  easeInBack(t, overshoot = 1.70158) {
    return t * t * ((overshoot + 1) * t - overshoot);
  },
  easeOutBack(t, overshoot = 1.70158) {
    return (--t) * t * ((overshoot + 1) * t + overshoot) + 1;
  },
  easeInOutBack(t, overshoot = 1.70158) {
    const s = overshoot * 1.525;
    return t < 0.5
      ? (t * t * ((s + 1) * t - s)) / 2
      : ((--t) * t * ((s + 1) * t + s) + 2) / 2;
  },

  easeInBounce(t) { return 1 - Easing.easeOutBounce(1 - t); },
  easeOutBounce(t) {
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) return 7.5625 * (t -= 1.5 / 2.75) * t + 0.75;
    if (t < 2.5 / 2.75) return 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375;
    return 7.5625 * (t -= 2.625 / 2.75) * t + 0.984375;
  },
  easeInOutBounce(t) {
    return t < 0.5
      ? (1 - Easing.easeOutBounce(1 - 2 * t)) / 2
      : (1 + Easing.easeOutBounce(2 * t - 1)) / 2;
  }
};

const _applyEasing = (t, name) => {
  const fn = Easing[name];
  return fn ? fn(t) : t;
};

export class Keyframe {
  constructor(time, value, easing = 'linear') {
    this.time = time;
    this.value = value;
    this.easing = easing;
    this.inTangent = undefined;
    this.outTangent = undefined;
  }

  clone() {
    const k = new Keyframe(this.time, this.value, this.easing);
    k.inTangent = this.inTangent;
    k.outTangent = this.outTangent;
    return k;
  }

  copy(k) {
    this.time = k.time;
    this.value = k.value;
    this.easing = k.easing;
    this.inTangent = k.inTangent;
    this.outTangent = k.outTangent;
    return this;
  }
}

export class Track {
  constructor(target, property, interpolation = 'linear') {
    this.target = target;
    this.property = property;
    this.keyframes = [];
    this.interpolation = interpolation;
  }

  addKeyframe(keyframe) {
    this.keyframes.push(keyframe);
    return this;
  }

  removeKeyframe(time) {
    const idx = this.keyframes.findIndex(k => k.time === time);
    if (idx === -1) return false;
    this.keyframes.splice(idx, 1);
    return true;
  }

  getKeyframe(time) {
    return this.keyframes.find(k => k.time === time) || null;
  }

  sortKeyframes() {
    this.keyframes.sort((a, b) => a.time - b.time);
  }

  getDuration() {
    if (this.keyframes.length === 0) return 0;
    return this.keyframes[this.keyframes.length - 1].time;
  }

  getValue(time) {
    const kfs = this.keyframes;
    const len = kfs.length;
    if (len === 0) return null;
    if (len === 1) return kfs[0].value;
    if (time <= kfs[0].time) return kfs[0].value;
    if (time >= kfs[len - 1].time) return kfs[len - 1].value;

    let i = 0;
    for (; i < len - 1; i++) {
      if (time >= kfs[i].time && time < kfs[i + 1].time) break;
    }

    const a = kfs[i];
    const b = kfs[i + 1];
    const dt = b.time - a.time;
    if (dt === 0) return a.value;

    let t = (time - a.time) / dt;
    t = _applyEasing(t, a.easing);

    if (this.interpolation === 'step') return a.value;
    if (this.interpolation === 'cubic') {
      const m0 = a.outTangent !== undefined ? a.outTangent : 0;
      const m1 = b.inTangent !== undefined ? b.inTangent : 0;
      if (typeof a.value === 'number' && typeof b.value === 'number') {
        return Interpolator.cubic(a.value, b.value, m0 * dt, m1 * dt, t);
      }
    }
    if (this.interpolation === 'slerp') {
      return Interpolator.quat(a.value, b.value, t);
    }
    return Interpolator.any(a.value, b.value, t);
  }

  clone() {
    const t = new Track(this.target, this.property, this.interpolation);
    t.keyframes = this.keyframes.map(k => k.clone());
    return t;
  }

  copy(track) {
    this.target = track.target;
    this.property = track.property;
    this.interpolation = track.interpolation;
    this.keyframes = track.keyframes.map(k => k.clone());
    return this;
  }

  clear() {
    this.keyframes.length = 0;
  }
}

export class AnimationClip {
  constructor(name, tracks = [], loop = false) {
    this.name = name;
    this.tracks = tracks;
    this.loop = loop;
    this._duration = -1;
  }

  addTrack(track) {
    this.tracks.push(track);
    this._duration = -1;
    return this;
  }

  getDuration() {
    if (this._duration >= 0) return this._duration;
    let d = 0;
    for (const t of this.tracks) {
      const td = t.getDuration();
      if (td > d) d = td;
    }
    this._duration = d;
    return d;
  }

  getValue(time, target, property) {
    for (const t of this.tracks) {
      if (t.target === target && t.property === property) {
        return t.getValue(time);
      }
    }
    return null;
  }

  sample(time) {
    const dur = this.getDuration();
    if (dur > 0 && this.loop) {
      time = time % dur;
    } else if (dur > 0) {
      time = Math.min(time, dur);
    }
    const map = new Map();
    for (const t of this.tracks) {
      map.set(t.target + '.' + t.property, t.getValue(time));
    }
    return map;
  }

  clone() {
    const c = new AnimationClip(this.name, [], this.loop);
    c.tracks = this.tracks.map(t => t.clone());
    c._duration = this._duration;
    return c;
  }
}

export class Timeline {
  constructor() {
    this.clips = [];
    this.time = 0;
    this.speed = 1;
    this.playing = false;
    this.paused = false;
    this.currentClip = null;
    this.onSample = null;
  }

  addClip(clip) {
    this.clips.push(clip);
    return this;
  }

  removeClip(name) {
    const idx = this.clips.findIndex(c => c.name === name);
    if (idx === -1) return false;
    if (this.currentClip && this.currentClip.name === name) {
      this.currentClip = null;
    }
    this.clips.splice(idx, 1);
    return true;
  }

  play(name) {
    if (name !== undefined) {
      const clip = this.clips.find(c => c.name === name);
      if (!clip) return;
      this.currentClip = clip;
    }
    if (!this.currentClip && this.clips.length > 0) {
      this.currentClip = this.clips[0];
    }
    this.playing = true;
    this.paused = false;
  }

  pause() {
    this.paused = true;
  }

  resume() {
    if (this.playing) this.paused = false;
  }

  stop() {
    this.playing = false;
    this.paused = false;
    this.time = 0;
  }

  seek(time) {
    this.time = time;
  }

  update(dt) {
    if (!this.playing || this.paused || !this.currentClip) return;
    this.time += dt * this.speed;
    const dur = this.currentClip.getDuration();
    if (dur > 0 && !this.currentClip.loop && this.time >= dur) {
      this.time = dur;
      this.playing = false;
    }
    const values = this.currentClip.sample(this.time);
    if (this.onSample) {
      this.onSample(this.time, values);
    }
  }

  getDuration() {
    let d = 0;
    for (const c of this.clips) {
      const cd = c.getDuration();
      if (cd > d) d = cd;
    }
    return d;
  }

  setSpeed(speed) {
    this.speed = speed;
  }

  dispose() {
    this.clips.length = 0;
    this.currentClip = null;
    this.onSample = null;
    this.playing = false;
    this.paused = false;
    this.time = 0;
    this.speed = 1;
  }
}

export const Interpolator = {
  number(a, b, t) {
    return a + (b - a) * t;
  },

  vec3(a, b, t) {
    return new Vec3(
      a.x + (b.x - a.x) * t,
      a.y + (b.y - a.y) * t,
      a.z + (b.z - a.z) * t
    );
  },

  quat(a, b, t) {
    if (t === 0) return a.clone();
    if (t === 1) return b.clone();
    let cosHalfTheta = a.x * b.x + a.y * b.y + a.z * b.z + a.w * b.w;
    let bx = b.x, by = b.y, bz = b.z, bw = b.w;
    if (cosHalfTheta < 0) {
      bx = -bx; by = -by; bz = -bz; bw = -bw;
      cosHalfTheta = -cosHalfTheta;
    }
    if (cosHalfTheta >= 1) return a.clone();
    const sinHalfTheta = sqrt(1 - cosHalfTheta * cosHalfTheta);
    if (abs(sinHalfTheta) < 1e-6) {
      return new Quat(
        a.x * 0.5 + bx * 0.5,
        a.y * 0.5 + by * 0.5,
        a.z * 0.5 + bz * 0.5,
        a.w * 0.5 + bw * 0.5
      ).normalize();
    }
    const halfTheta = atan2(sinHalfTheta, cosHalfTheta);
    const ratioA = sin((1 - t) * halfTheta) / sinHalfTheta;
    const ratioB = sin(t * halfTheta) / sinHalfTheta;
    return new Quat(
      a.x * ratioA + bx * ratioB,
      a.y * ratioA + by * ratioB,
      a.z * ratioA + bz * ratioB,
      a.w * ratioA + bw * ratioB
    ).normalize();
  },

  color(a, b, t) {
    return [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
      a.length > 3 && b.length > 3
        ? a[3] + (b[3] - a[3]) * t
        : 1
    ];
  },

  any(a, b, t) {
    if (typeof a === 'number' && typeof b === 'number') {
      return a + (b - a) * t;
    }
    if (a instanceof Vec3 && b instanceof Vec3) {
      return Interpolator.vec3(a, b, t);
    }
    if (a instanceof Quat && b instanceof Quat) {
      return Interpolator.quat(a, b, t);
    }
    if (Array.isArray(a) && Array.isArray(b)) {
      return Interpolator.color(a, b, t);
    }
    return t < 0.5 ? a : b;
  },

  cubic(p0, p1, m0, m1, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * p0
         + (t3 - 2 * t2 + t) * m0
         + (-2 * t3 + 3 * t2) * p1
         + (t3 - t2) * m1;
  }
};
