// ============================================================================
// VENGIANCE Reality Generation Engine — Core Math Library
// ============================================================================
// Pure JavaScript, zero dependencies, deterministic everywhere.
// ============================================================================

// ────────────────────────────────────────────────────────────────────────────
// Random (Seeded PRNG — mulberry32)
// ────────────────────────────────────────────────────────────────────────────

class Random {
  constructor(seed = Date.now()) {
    this._seed = typeof seed === 'string' ? Random._hashStr(seed) : seed >>> 0;
    this._state = this._seed;
  }

  static _hashStr(s) {
    let h = 0;
    for (let i = 0; i < s.length; i++) {
      h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
    }
    return h >>> 0;
  }

  get seed() { return this._seed; }

  next() {
    let t = (this._state += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  nextInt(min, max) {
    return Math.floor(this.next() * (max - min + 1)) + min;
  }

  nextFloat(min, max) {
    return this.next() * (max - min) + min;
  }

  nextVec3(min = 0, max = 1) {
    return new Vec3(this.nextFloat(min, max), this.nextFloat(min, max), this.nextFloat(min, max));
  }

  nextVec2(min = 0, max = 1) {
    return new Vec2(this.nextFloat(min, max), this.nextFloat(min, max));
  }

  nextGaussian(mean = 0, std = 1) {
    let u = 0, v = 0;
    while (u === 0) u = this.next();
    while (v === 0) v = this.next();
    return mean + std * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  nextOnSphere() {
    const theta = this.next() * 2 * Math.PI;
    const phi = Math.acos(2 * this.next() - 1);
    return new Vec3(
      Math.sin(phi) * Math.cos(theta),
      Math.sin(phi) * Math.sin(theta),
      Math.cos(phi)
    );
  }

  nextOnCircle() {
    const theta = this.next() * 2 * Math.PI;
    return new Vec2(Math.cos(theta), Math.sin(theta));
  }

  nextColor() {
    return { r: this.next(), g: this.next(), b: this.next() };
  }

  shuffle(array) {
    for (let i = array.length - 1; i > 0; i--) {
      const j = this.nextInt(0, i);
      const tmp = array[i];
      array[i] = array[j];
      array[j] = tmp;
    }
    return array;
  }
}

// ────────────────────────────────────────────────────────────────────────────
// Vec2
// ────────────────────────────────────────────────────────────────────────────

class Vec2 {
  constructor(x = 0, y = 0) {
    this.x = x;
    this.y = y;
  }

  static fromArray(a) { return new Vec2(a[0], a[1]); }

  clone() { return new Vec2(this.x, this.y); }

  copy(v) { this.x = v.x; this.y = v.y; return this; }

  add(v) { this.x += v.x; this.y += v.y; return this; }

  sub(v) { this.x -= v.x; this.y -= v.y; return this; }

  scale(s) { this.x *= s; this.y *= s; return this; }

  dot(v) { return this.x * v.x + this.y * v.y; }

  length() { return Math.sqrt(this.x * this.x + this.y * this.y); }

  lengthSq() { return this.x * this.x + this.y * this.y; }

  normalize() {
    const x = this.x, y = this.y;
    const len = Math.sqrt(x * x + y * y);
    if (len > 1e-8) {
      const inv = 1 / len;
      this.x = x * inv;
      this.y = y * inv;
    }
    return this;
  }

  lerp(v, t) {
    this.x += (v.x - this.x) * t;
    this.y += (v.y - this.y) * t;
    return this;
  }

  negate() { this.x = -this.x; this.y = -this.y; return this; }

  perpCCW() { const x = this.x; this.x = -this.y; this.y = x; return this; }

  perpCW() { const x = this.x; this.x = this.y; this.y = -x; return this; }

  distanceTo(v) {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  toArray() { return [this.x, this.y]; }
}

Vec2.ZERO = new Vec2(0, 0);
Vec2.ONE = new Vec2(1, 1);
Vec2.UP = new Vec2(0, 1);
Vec2.DOWN = new Vec2(0, -1);
Vec2.LEFT = new Vec2(-1, 0);
Vec2.RIGHT = new Vec2(1, 0);

// ────────────────────────────────────────────────────────────────────────────
// Vec3
// ────────────────────────────────────────────────────────────────────────────

class Vec3 {
  constructor(x = 0, y = 0, z = 0) {
    this.x = x;
    this.y = y;
    this.z = z;
  }

  static fromArray(a) { return new Vec3(a[0], a[1], a[2]); }

  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }

  clone() { return new Vec3(this.x, this.y, this.z); }

  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }

  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }

  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }

  scale(s) { this.x *= s; this.y *= s; this.z *= s; return this; }

  dot(v) { return this.x * v.x + this.y * v.y + this.z * v.z; }

  cross(v) {
    const ax = this.x, ay = this.y, az = this.z;
    const bx = v.x, by = v.y, bz = v.z;
    this.x = ay * bz - az * by;
    this.y = az * bx - ax * bz;
    this.z = ax * by - ay * bx;
    return this;
  }

  length() { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }

  lengthSq() { return this.x * this.x + this.y * this.y + this.z * this.z; }

  normalize() {
    const x = this.x, y = this.y, z = this.z;
    const len = Math.sqrt(x * x + y * y + z * z);
    if (len > 1e-8) {
      const inv = 1 / len;
      this.x = x * inv;
      this.y = y * inv;
      this.z = z * inv;
    }
    return this;
  }

  lerp(v, t) {
    this.x += (v.x - this.x) * t;
    this.y += (v.y - this.y) * t;
    this.z += (v.z - this.z) * t;
    return this;
  }

  distanceTo(v) {
    const dx = this.x - v.x;
    const dy = this.y - v.y;
    const dz = this.z - v.z;
    return Math.sqrt(dx * dx + dy * dy + dz * dz);
  }

  negate() { this.x = -this.x; this.y = -this.y; this.z = -this.z; return this; }

  applyMat4(m) {
    const e = m.elements;
    const x = this.x, y = this.y, z = this.z;
    this.x = e[0] * x + e[4] * y + e[8] * z + e[12];
    this.y = e[1] * x + e[5] * y + e[9] * z + e[13];
    this.z = e[2] * x + e[6] * y + e[10] * z + e[14];
    const w = e[3] * x + e[7] * y + e[11] * z + e[15];
    if (Math.abs(w) > 1e-8) {
      this.x /= w; this.y /= w; this.z /= w;
    }
    return this;
  }

  applyQuat(q) {
    const x = this.x, y = this.y, z = this.z;
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    this.x = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    this.y = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    this.z = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return this;
  }

  transformDirection(m) {
    const e = m.elements;
    const x = this.x, y = this.y, z = this.z;
    this.x = e[0] * x + e[4] * y + e[8] * z;
    this.y = e[1] * x + e[5] * y + e[9] * z;
    this.z = e[2] * x + e[6] * y + e[10] * z;
    return this.normalize();
  }

  toArray() { return [this.x, this.y, this.z]; }
}

Vec3.UP = new Vec3(0, 1, 0);
Vec3.DOWN = new Vec3(0, -1, 0);
Vec3.LEFT = new Vec3(-1, 0, 0);
Vec3.RIGHT = new Vec3(1, 0, 0);
Vec3.FORWARD = new Vec3(0, 0, -1);
Vec3.BACK = new Vec3(0, 0, 1);
Vec3.ZERO = new Vec3(0, 0, 0);
Vec3.ONE = new Vec3(1, 1, 1);

// ────────────────────────────────────────────────────────────────────────────
// Vec4
// ────────────────────────────────────────────────────────────────────────────

class Vec4 {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }

  clone() { return new Vec4(this.x, this.y, this.z, this.w); }

  toArray() { return [this.x, this.y, this.z, this.w]; }

  static fromArray(a) { return new Vec4(a[0], a[1], a[2], a[3]); }
}

// ────────────────────────────────────────────────────────────────────────────
// Mat3
// ────────────────────────────────────────────────────────────────────────────

class Mat3 {
  constructor() {
    this.elements = new Float64Array(9);
    this.identity();
  }

  identity() {
    const e = this.elements;
    e[0] = 1; e[1] = 0; e[2] = 0;
    e[3] = 0; e[4] = 1; e[5] = 0;
    e[6] = 0; e[7] = 0; e[8] = 1;
    return this;
  }

  clone() {
    const m = new Mat3();
    m.elements.set(this.elements);
    return m;
  }

  copy(m) {
    this.elements.set(m.elements);
    return this;
  }

  multiply(m) {
    const a = this.elements;
    const b = m.elements;
    const a00 = a[0], a01 = a[1], a02 = a[2];
    const a10 = a[3], a11 = a[4], a12 = a[5];
    const a20 = a[6], a21 = a[7], a22 = a[8];
    const b00 = b[0], b01 = b[1], b02 = b[2];
    const b10 = b[3], b11 = b[4], b12 = b[5];
    const b20 = b[6], b21 = b[7], b22 = b[8];
    a[0] = a00 * b00 + a01 * b10 + a02 * b20;
    a[1] = a00 * b01 + a01 * b11 + a02 * b21;
    a[2] = a00 * b02 + a01 * b12 + a02 * b22;
    a[3] = a10 * b00 + a11 * b10 + a12 * b20;
    a[4] = a10 * b01 + a11 * b11 + a12 * b21;
    a[5] = a10 * b02 + a11 * b12 + a12 * b22;
    a[6] = a20 * b00 + a21 * b10 + a22 * b20;
    a[7] = a20 * b01 + a21 * b11 + a22 * b21;
    a[8] = a20 * b02 + a21 * b12 + a22 * b22;
    return this;
  }

  premultiply(m) {
    const a = this.elements;
    const b = m.elements;
    const a00 = a[0], a01 = a[1], a02 = a[2];
    const a10 = a[3], a11 = a[4], a12 = a[5];
    const a20 = a[6], a21 = a[7], a22 = a[8];
    const b00 = b[0], b01 = b[1], b02 = b[2];
    const b10 = b[3], b11 = b[4], b12 = b[5];
    const b20 = b[6], b21 = b[7], b22 = b[8];
    a[0] = b00 * a00 + b01 * a10 + b02 * a20;
    a[1] = b00 * a01 + b01 * a11 + b02 * a21;
    a[2] = b00 * a02 + b01 * a12 + b02 * a22;
    a[3] = b10 * a00 + b11 * a10 + b12 * a20;
    a[4] = b10 * a01 + b11 * a11 + b12 * a21;
    a[5] = b10 * a02 + b11 * a12 + b12 * a22;
    a[6] = b20 * a00 + b21 * a10 + b22 * a20;
    a[7] = b20 * a01 + b21 * a11 + b22 * a21;
    a[8] = b20 * a02 + b21 * a12 + b22 * a22;
    return this;
  }

  transpose() {
    const e = this.elements;
    const e01 = e[1], e02 = e[2], e12 = e[5];
    e[1] = e[3]; e[2] = e[6];
    e[3] = e01; e[5] = e[7];
    e[6] = e02; e[7] = e12;
    return this;
  }

  getInverse(m) {
    const a = m.elements;
    const a00 = a[0], a01 = a[1], a02 = a[2];
    const a10 = a[3], a11 = a[4], a12 = a[5];
    const a20 = a[6], a21 = a[7], a22 = a[8];
    const det = a00 * (a11 * a22 - a12 * a21)
              - a01 * (a10 * a22 - a12 * a20)
              + a02 * (a10 * a21 - a11 * a20);
    if (Math.abs(det) < 1e-30) return false;
    const invDet = 1 / det;
    const e = this.elements;
    e[0] = (a11 * a22 - a12 * a21) * invDet;
    e[1] = (a02 * a21 - a01 * a22) * invDet;
    e[2] = (a01 * a12 - a02 * a11) * invDet;
    e[3] = (a12 * a20 - a10 * a22) * invDet;
    e[4] = (a00 * a22 - a02 * a20) * invDet;
    e[5] = (a02 * a10 - a00 * a12) * invDet;
    e[6] = (a10 * a21 - a11 * a20) * invDet;
    e[7] = (a01 * a20 - a00 * a21) * invDet;
    e[8] = (a00 * a11 - a01 * a10) * invDet;
    return true;
  }

  fromMat4(m) {
    const me = m.elements;
    const e = this.elements;
    e[0] = me[0]; e[1] = me[1]; e[2] = me[2];
    e[3] = me[4]; e[4] = me[5]; e[5] = me[6];
    e[6] = me[8]; e[7] = me[9]; e[8] = me[10];
    return this;
  }
}

Mat3.IDENTITY = new Mat3();

// ────────────────────────────────────────────────────────────────────────────
// Mat4
// ────────────────────────────────────────────────────────────────────────────

class Mat4 {
  constructor() {
    this.elements = new Float64Array(16);
    this.identity();
  }

  identity() {
    const e = this.elements;
    e[0] = 1; e[1] = 0; e[2] = 0; e[3] = 0;
    e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this;
  }

  clone() {
    const m = new Mat4();
    m.elements.set(this.elements);
    return m;
  }

  copy(m) {
    this.elements.set(m.elements);
    return this;
  }

  multiply(m) {
    const a = this.elements;
    const b = m.elements;
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = b[0], b01 = b[1], b02 = b[2], b03 = b[3];
    const b10 = b[4], b11 = b[5], b12 = b[6], b13 = b[7];
    const b20 = b[8], b21 = b[9], b22 = b[10], b23 = b[11];
    const b30 = b[12], b31 = b[13], b32 = b[14], b33 = b[15];
    a[0] = a00 * b00 + a01 * b10 + a02 * b20 + a03 * b30;
    a[1] = a00 * b01 + a01 * b11 + a02 * b21 + a03 * b31;
    a[2] = a00 * b02 + a01 * b12 + a02 * b22 + a03 * b32;
    a[3] = a00 * b03 + a01 * b13 + a02 * b23 + a03 * b33;
    a[4] = a10 * b00 + a11 * b10 + a12 * b20 + a13 * b30;
    a[5] = a10 * b01 + a11 * b11 + a12 * b21 + a13 * b31;
    a[6] = a10 * b02 + a11 * b12 + a12 * b22 + a13 * b32;
    a[7] = a10 * b03 + a11 * b13 + a12 * b23 + a13 * b33;
    a[8] = a20 * b00 + a21 * b10 + a22 * b20 + a23 * b30;
    a[9] = a20 * b01 + a21 * b11 + a22 * b21 + a23 * b31;
    a[10] = a20 * b02 + a21 * b12 + a22 * b22 + a23 * b32;
    a[11] = a20 * b03 + a21 * b13 + a22 * b23 + a23 * b33;
    a[12] = a30 * b00 + a31 * b10 + a32 * b20 + a33 * b30;
    a[13] = a30 * b01 + a31 * b11 + a32 * b21 + a33 * b31;
    a[14] = a30 * b02 + a31 * b12 + a32 * b22 + a33 * b32;
    a[15] = a30 * b03 + a31 * b13 + a32 * b23 + a33 * b33;
    return this;
  }

  multiplyMat4(m) { return this.multiply(m); }

  premultiply(m) {
    const a = this.elements;
    const b = m.elements;
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = b[0], b01 = b[1], b02 = b[2], b03 = b[3];
    const b10 = b[4], b11 = b[5], b12 = b[6], b13 = b[7];
    const b20 = b[8], b21 = b[9], b22 = b[10], b23 = b[11];
    const b30 = b[12], b31 = b[13], b32 = b[14], b33 = b[15];
    a[0] = b00 * a00 + b01 * a10 + b02 * a20 + b03 * a30;
    a[1] = b00 * a01 + b01 * a11 + b02 * a21 + b03 * a31;
    a[2] = b00 * a02 + b01 * a12 + b02 * a22 + b03 * a32;
    a[3] = b00 * a03 + b01 * a13 + b02 * a23 + b03 * a33;
    a[4] = b10 * a00 + b11 * a10 + b12 * a20 + b13 * a30;
    a[5] = b10 * a01 + b11 * a11 + b12 * a21 + b13 * a31;
    a[6] = b10 * a02 + b11 * a12 + b12 * a22 + b13 * a32;
    a[7] = b10 * a03 + b11 * a13 + b12 * a23 + b13 * a33;
    a[8] = b20 * a00 + b21 * a10 + b22 * a20 + b23 * a30;
    a[9] = b20 * a01 + b21 * a11 + b22 * a21 + b23 * a31;
    a[10] = b20 * a02 + b21 * a12 + b22 * a22 + b23 * a32;
    a[11] = b20 * a03 + b21 * a13 + b22 * a23 + b23 * a33;
    a[12] = b30 * a00 + b31 * a10 + b32 * a20 + b33 * a30;
    a[13] = b30 * a01 + b31 * a11 + b32 * a21 + b33 * a31;
    a[14] = b30 * a02 + b31 * a12 + b32 * a22 + b33 * a32;
    a[15] = b30 * a03 + b31 * a13 + b32 * a23 + b33 * a33;
    return this;
  }

  invert() { return this.getInverse(this); }

  transpose() {
    const e = this.elements;
    const e01 = e[1], e02 = e[2], e03 = e[3];
    const e12 = e[6], e13 = e[7], e23 = e[11];
    e[1] = e[4]; e[2] = e[8]; e[3] = e[12];
    e[4] = e01; e[6] = e[9]; e[7] = e[13];
    e[8] = e02; e[9] = e12; e[11] = e[14];
    e[12] = e03; e[13] = e13; e[14] = e23;
    return this;
  }

  getInverse(m) {
    const a = m.elements;
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (Math.abs(det) < 1e-30) return false;
    const invDet = 1 / det;
    const e = this.elements;
    e[0] = (a11 * b11 - a12 * b10 + a13 * b09) * invDet;
    e[1] = (a02 * b10 - a01 * b11 - a03 * b09) * invDet;
    e[2] = (a31 * b05 - a32 * b04 + a33 * b03) * invDet;
    e[3] = (a22 * b04 - a21 * b05 - a23 * b03) * invDet;
    e[4] = (a12 * b08 - a10 * b11 - a13 * b07) * invDet;
    e[5] = (a00 * b11 - a02 * b08 + a03 * b07) * invDet;
    e[6] = (a32 * b02 - a30 * b05 - a33 * b01) * invDet;
    e[7] = (a20 * b05 - a22 * b02 + a23 * b01) * invDet;
    e[8] = (a10 * b10 - a11 * b08 + a13 * b06) * invDet;
    e[9] = (a01 * b08 - a00 * b10 - a03 * b06) * invDet;
    e[10] = (a30 * b04 - a31 * b02 + a33 * b00) * invDet;
    e[11] = (a21 * b02 - a20 * b04 - a23 * b00) * invDet;
    e[12] = (a11 * b07 - a10 * b09 - a12 * b06) * invDet;
    e[13] = (a00 * b09 - a01 * b07 + a02 * b06) * invDet;
    e[14] = (a31 * b01 - a30 * b03 - a32 * b00) * invDet;
    e[15] = (a20 * b03 - a21 * b01 + a22 * b00) * invDet;
    return true;
  }

  getTranspose(m) {
    const e = this.elements;
    const a = m.elements;
    e[0] = a[0]; e[1] = a[4]; e[2] = a[8]; e[3] = a[12];
    e[4] = a[1]; e[5] = a[5]; e[6] = a[9]; e[7] = a[13];
    e[8] = a[2]; e[9] = a[6]; e[10] = a[10]; e[11] = a[14];
    e[12] = a[3]; e[13] = a[7]; e[14] = a[11]; e[15] = a[15];
    return this;
  }

  compose(pos, quat, scale) {
    const e = this.elements;
    const x = quat.x, y = quat.y, z = quat.z, w = quat.w;
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const sx = scale.x, sy = scale.y, sz = scale.z;
    e[0] = (1 - (yy + zz)) * sx;
    e[1] = (xy + wz) * sx;
    e[2] = (xz - wy) * sx;
    e[3] = 0;
    e[4] = (xy - wz) * sy;
    e[5] = (1 - (xx + zz)) * sy;
    e[6] = (yz + wx) * sy;
    e[7] = 0;
    e[8] = (xz + wy) * sz;
    e[9] = (yz - wx) * sz;
    e[10] = (1 - (xx + yy)) * sz;
    e[11] = 0;
    e[12] = pos.x;
    e[13] = pos.y;
    e[14] = pos.z;
    e[15] = 1;
    return this;
  }

  decompose(pos, quat, scale) {
    const e = this.elements;
    const sx = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
    const sy = Math.sqrt(e[4] * e[4] + e[5] * e[5] + e[6] * e[6]);
    const sz = Math.sqrt(e[8] * e[8] + e[9] * e[9] + e[10] * e[10]);
    const det = this.determinant();
    const sxSign = det < 0 ? -1 : 1;
    if (pos) { pos.x = e[12]; pos.y = e[13]; pos.z = e[14]; }
    if (scale) { scale.x = sx * sxSign; scale.y = sy; scale.z = sz; }
    if (quat) {
      const invSx = 1 / sx, invSy = 1 / sy, invSz = 1 / sz;
      const m00 = e[0] * invSx * sxSign;
      const m01 = e[1] * invSx * sxSign;
      const m02 = e[2] * invSx * sxSign;
      const m10 = e[4] * invSy;
      const m11 = e[5] * invSy;
      const m12 = e[6] * invSy;
      const m20 = e[8] * invSz;
      const m21 = e[9] * invSz;
      const m22 = e[10] * invSz;
      const trace = m00 + m11 + m22;
      if (trace > 0) {
        const s = 0.5 / Math.sqrt(trace + 1);
        quat.w = 0.25 / s;
        quat.x = (m12 - m21) * s;
        quat.y = (m20 - m02) * s;
        quat.z = (m01 - m10) * s;
      } else if (m00 > m11 && m00 > m22) {
        const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
        quat.w = (m12 - m21) / s;
        quat.x = 0.25 * s;
        quat.y = (m01 + m10) / s;
        quat.z = (m02 + m20) / s;
      } else if (m11 > m22) {
        const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
        quat.w = (m20 - m02) / s;
        quat.x = (m01 + m10) / s;
        quat.y = 0.25 * s;
        quat.z = (m12 + m21) / s;
      } else {
        const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
        quat.w = (m01 - m10) / s;
        quat.x = (m02 + m20) / s;
        quat.y = (m12 + m21) / s;
        quat.z = 0.25 * s;
      }
    }
    return this;
  }

  determinant() {
    const e = this.elements;
    const a00 = e[0], a01 = e[1], a02 = e[2], a03 = e[3];
    const a10 = e[4], a11 = e[5], a12 = e[6], a13 = e[7];
    const a20 = e[8], a21 = e[9], a22 = e[10], a23 = e[11];
    const a30 = e[12], a31 = e[13], a32 = e[14], a33 = e[15];
    const b00 = a00 * a11 - a01 * a10;
    const b01 = a00 * a12 - a02 * a10;
    const b02 = a00 * a13 - a03 * a10;
    const b03 = a01 * a12 - a02 * a11;
    const b04 = a01 * a13 - a03 * a11;
    const b05 = a02 * a13 - a03 * a12;
    const b06 = a20 * a31 - a21 * a30;
    const b07 = a20 * a32 - a22 * a30;
    const b08 = a20 * a33 - a23 * a30;
    const b09 = a21 * a32 - a22 * a31;
    const b10 = a21 * a33 - a23 * a31;
    const b11 = a22 * a33 - a23 * a32;
    return b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  }

  makeTranslation(x, y, z) {
    const e = this.elements;
    e[0] = 1; e[1] = 0; e[2] = 0; e[3] = 0;
    e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0;
    e[12] = x; e[13] = y; e[14] = z; e[15] = 1;
    return this;
  }

  makeRotationX(angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const e = this.elements;
    e[0] = 1; e[1] = 0; e[2] = 0; e[3] = 0;
    e[4] = 0; e[5] = c; e[6] = s; e[7] = 0;
    e[8] = 0; e[9] = -s; e[10] = c; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this;
  }

  makeRotationY(angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const e = this.elements;
    e[0] = c; e[1] = 0; e[2] = -s; e[3] = 0;
    e[4] = 0; e[5] = 1; e[6] = 0; e[7] = 0;
    e[8] = s; e[9] = 0; e[10] = c; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this;
  }

  makeRotationZ(angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const e = this.elements;
    e[0] = c; e[1] = s; e[2] = 0; e[3] = 0;
    e[4] = -s; e[5] = c; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = 1; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this;
  }

  makeScale(x, y, z) {
    const e = this.elements;
    e[0] = x; e[1] = 0; e[2] = 0; e[3] = 0;
    e[4] = 0; e[5] = y; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = z; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this;
  }

  makePerspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    const nf = 1 / (near - far);
    const e = this.elements;
    e[0] = f / aspect; e[1] = 0; e[2] = 0; e[3] = 0;
    e[4] = 0; e[5] = f; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = (far + near) * nf; e[11] = -1;
    e[12] = 0; e[13] = 0; e[14] = 2 * far * near * nf; e[15] = 0;
    return this;
  }

  makeOrtho(left, right, bottom, top, near, far) {
    const lr = 1 / (left - right);
    const bt = 1 / (bottom - top);
    const nf = 1 / (near - far);
    const e = this.elements;
    e[0] = -2 * lr; e[1] = 0; e[2] = 0; e[3] = 0;
    e[4] = 0; e[5] = -2 * bt; e[6] = 0; e[7] = 0;
    e[8] = 0; e[9] = 0; e[10] = 2 * nf; e[11] = 0;
    e[12] = (left + right) * lr; e[13] = (top + bottom) * bt; e[14] = (far + near) * nf; e[15] = 1;
    return this;
  }

  lookAt(eye, target, up) {
    const zAxis = new Vec3().copy(eye).sub(target).normalize();
    const xAxis = new Vec3().copy(up).cross(zAxis).normalize();
    const yAxis = new Vec3().copy(zAxis).cross(xAxis);
    const e = this.elements;
    e[0] = xAxis.x; e[1] = yAxis.x; e[2] = zAxis.x; e[3] = 0;
    e[4] = xAxis.y; e[5] = yAxis.y; e[6] = zAxis.y; e[7] = 0;
    e[8] = xAxis.z; e[9] = yAxis.z; e[10] = zAxis.z; e[11] = 0;
    e[12] = -xAxis.dot(eye); e[13] = -yAxis.dot(eye); e[14] = -zAxis.dot(eye); e[15] = 1;
    return this;
  }

  makeBasis(xAxis, yAxis, zAxis) {
    const e = this.elements;
    e[0] = xAxis.x; e[1] = yAxis.x; e[2] = zAxis.x; e[3] = 0;
    e[4] = xAxis.y; e[5] = yAxis.y; e[6] = zAxis.y; e[7] = 0;
    e[8] = xAxis.z; e[9] = yAxis.z; e[10] = zAxis.z; e[11] = 0;
    e[12] = 0; e[13] = 0; e[14] = 0; e[15] = 1;
    return this;
  }
}

Mat4.IDENTITY = new Mat4();

// ────────────────────────────────────────────────────────────────────────────
// Quat
// ────────────────────────────────────────────────────────────────────────────

class Quat {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }

  identity() {
    this.x = 0; this.y = 0; this.z = 0; this.w = 1;
    return this;
  }

  clone() { return new Quat(this.x, this.y, this.z, this.w); }

  copy(q) { this.x = q.x; this.y = q.y; this.z = q.z; this.w = q.w; return this; }

  setFromAxisAngle(axis, angle) {
    const halfAngle = angle * 0.5;
    const s = Math.sin(halfAngle);
    this.x = axis.x * s;
    this.y = axis.y * s;
    this.z = axis.z * s;
    this.w = Math.cos(halfAngle);
    return this;
  }

  setFromRotationMatrix(m) {
    const e = m.elements;
    const m00 = e[0], m01 = e[4], m02 = e[8];
    const m10 = e[1], m11 = e[5], m12 = e[9];
    const m20 = e[2], m21 = e[6], m22 = e[10];
    const trace = m00 + m11 + m22;
    if (trace > 0) {
      const s = 0.5 / Math.sqrt(trace + 1);
      this.w = 0.25 / s;
      this.x = (m12 - m21) * s;
      this.y = (m20 - m02) * s;
      this.z = (m01 - m10) * s;
    } else if (m00 > m11 && m00 > m22) {
      const s = 2 * Math.sqrt(1 + m00 - m11 - m22);
      this.w = (m12 - m21) / s;
      this.x = 0.25 * s;
      this.y = (m01 + m10) / s;
      this.z = (m02 + m20) / s;
    } else if (m11 > m22) {
      const s = 2 * Math.sqrt(1 + m11 - m00 - m22);
      this.w = (m20 - m02) / s;
      this.x = (m01 + m10) / s;
      this.y = 0.25 * s;
      this.z = (m12 + m21) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m22 - m00 - m11);
      this.w = (m01 - m10) / s;
      this.x = (m02 + m20) / s;
      this.y = (m12 + m21) / s;
      this.z = 0.25 * s;
    }
    return this;
  }

  multiply(q) {
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    const bx = q.x, by = q.y, bz = q.z, bw = q.w;
    this.x = ax * bw + aw * bx + ay * bz - az * by;
    this.y = ay * bw + aw * by + az * bx - ax * bz;
    this.z = az * bw + aw * bz + ax * by - ay * bx;
    this.w = aw * bw - ax * bx - ay * by - az * bz;
    return this;
  }

  premultiply(q) {
    const ax = q.x, ay = q.y, az = q.z, aw = q.w;
    const bx = this.x, by = this.y, bz = this.z, bw = this.w;
    this.x = ax * bw + aw * bx + ay * bz - az * by;
    this.y = ay * bw + aw * by + az * bx - ax * bz;
    this.z = az * bw + aw * bz + ax * by - ay * bx;
    this.w = aw * bw - ax * bx - ay * by - az * bz;
    return this;
  }

  invert() {
    const l = this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
    if (l > 1e-8) {
      const invL = 1 / l;
      this.x *= -invL;
      this.y *= -invL;
      this.z *= -invL;
      this.w *= invL;
    }
    return this;
  }

  conjugate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    return this;
  }

  normalize() {
    const l = Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
    if (l > 1e-8) {
      const invL = 1 / l;
      this.x *= invL; this.y *= invL; this.z *= invL; this.w *= invL;
    }
    return this;
  }

  slerp(q, t) {
    if (t === 0) return this;
    if (t === 1) return this.copy(q);
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    let bx = q.x, by = q.y, bz = q.z, bw = q.w;
    let cosHalfTheta = ax * bx + ay * by + az * bz + aw * bw;
    if (cosHalfTheta < 0) {
      bx = -bx; by = -by; bz = -bz; bw = -bw;
      cosHalfTheta = -cosHalfTheta;
    }
    if (cosHalfTheta >= 1) return this;
    const sinHalfTheta = Math.sqrt(1 - cosHalfTheta * cosHalfTheta);
    if (Math.abs(sinHalfTheta) < 1e-6) {
      this.x = (ax + bx) * 0.5;
      this.y = (ay + by) * 0.5;
      this.z = (az + bz) * 0.5;
      this.w = (aw + bw) * 0.5;
      return this.normalize();
    }
    const halfTheta = Math.atan2(sinHalfTheta, cosHalfTheta);
    const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta;
    const ratioB = Math.sin(t * halfTheta) / sinHalfTheta;
    this.x = ax * ratioA + bx * ratioB;
    this.y = ay * ratioA + by * ratioB;
    this.z = az * ratioA + bz * ratioB;
    this.w = aw * ratioA + bw * ratioB;
    return this;
  }

  rotateX(angle) {
    const halfAngle = angle * 0.5;
    const bx = Math.sin(halfAngle), bw = Math.cos(halfAngle);
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    this.x = ax * bw + aw * bx;
    this.y = ay * bw + az * bx;
    this.z = az * bw - ay * bx;
    this.w = aw * bw - ax * bx;
    return this;
  }

  rotateY(angle) {
    const halfAngle = angle * 0.5;
    const by = Math.sin(halfAngle), bw = Math.cos(halfAngle);
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    this.x = ax * bw - az * by;
    this.y = ay * bw + aw * by;
    this.z = az * bw + ax * by;
    this.w = aw * bw - ay * by;
    return this;
  }

  rotateZ(angle) {
    const halfAngle = angle * 0.5;
    const bz = Math.sin(halfAngle), bw = Math.cos(halfAngle);
    const ax = this.x, ay = this.y, az = this.z, aw = this.w;
    this.x = ax * bw + ay * bz;
    this.y = ay * bw - ax * bz;
    this.z = az * bw + aw * bz;
    this.w = aw * bw - az * bz;
    return this;
  }

  toEuler() {
    const x = this.x, y = this.y, z = this.z, w = this.w;
    const sinr_cosp = 2 * (w * x + y * z);
    const cosr_cosp = 1 - 2 * (x * x + y * y);
    const roll = Math.atan2(sinr_cosp, cosr_cosp);
    const sinp = 2 * (w * y - z * x);
    const pitch = Math.abs(sinp) >= 1 ? Math.sign(sinp) * Math.PI / 2 : Math.asin(sinp);
    const siny_cosp = 2 * (w * z + x * y);
    const cosy_cosp = 1 - 2 * (y * y + z * z);
    const yaw = Math.atan2(siny_cosp, cosy_cosp);
    return { x: roll, y: pitch, z: yaw };
  }

  fromEuler(x, y, z, order = 'XYZ') {
    const c1 = Math.cos(x / 2), s1 = Math.sin(x / 2);
    const c2 = Math.cos(y / 2), s2 = Math.sin(y / 2);
    const c3 = Math.cos(z / 2), s3 = Math.sin(z / 2);
    switch (order) {
      case 'XYZ':
        this.x = s1 * c2 * c3 + c1 * s2 * s3;
        this.y = c1 * s2 * c3 - s1 * c2 * s3;
        this.z = c1 * c2 * s3 + s1 * s2 * c3;
        this.w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case 'YXZ':
        this.x = s1 * c2 * c3 + c1 * s2 * s3;
        this.y = c1 * s2 * c3 - s1 * c2 * s3;
        this.z = c1 * c2 * s3 - s1 * s2 * c3;
        this.w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      case 'ZXY':
        this.x = s1 * c2 * c3 - c1 * s2 * s3;
        this.y = c1 * s2 * c3 + s1 * c2 * s3;
        this.z = c1 * c2 * s3 + s1 * s2 * c3;
        this.w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case 'ZYX':
        this.x = s1 * c2 * c3 - c1 * s2 * s3;
        this.y = c1 * s2 * c3 + s1 * c2 * s3;
        this.z = c1 * c2 * s3 - s1 * s2 * c3;
        this.w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      case 'YZX':
        this.x = s1 * c2 * c3 + c1 * s2 * s3;
        this.y = c1 * s2 * c3 + s1 * c2 * s3;
        this.z = c1 * c2 * s3 - s1 * s2 * c3;
        this.w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case 'XZY':
        this.x = s1 * c2 * c3 - c1 * s2 * s3;
        this.y = c1 * s2 * c3 - s1 * c2 * s3;
        this.z = c1 * c2 * s3 + s1 * s2 * c3;
        this.w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      default:
        this.x = s1 * c2 * c3 + c1 * s2 * s3;
        this.y = c1 * s2 * c3 - s1 * c2 * s3;
        this.z = c1 * c2 * s3 + s1 * s2 * c3;
        this.w = c1 * c2 * c3 - s1 * s2 * s3;
    }
    return this;
  }

  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
  }

  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
  }
}

Quat.IDENTITY = new Quat();

// ────────────────────────────────────────────────────────────────────────────
// Noise — Perlin, Simplex, FBM, Domain Warp, Voronoi
// All seeded via Random for determinism
// ────────────────────────────────────────────────────────────────────────────

class Noise {
  constructor(seed = 42) {
    this._rng = new Random(seed);
    this._perm = new Uint8Array(512);
    this._perm12 = new Uint8Array(512);
    this._initTables();
  }

  _initTables() {
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    this._rng.shuffle(p);
    for (let i = 0; i < 256; i++) {
      this._perm[i] = this._perm[i + 256] = p[i];
      this._perm12[i] = this._perm12[i + 256] = p[i] % 12;
    }
  }

  setSeed(seed) {
    this._rng = new Random(seed);
    this._initTables();
  }

  // --- Fade & Lerp helpers ---
  _fade(t) { return t * t * t * (t * (t * 6 - 15) + 10); }
  _lerp(a, b, t) { return a + t * (b - a); }
  _grad3(hash, x, y, z) {
    const h = hash & 15;
    const u = h < 8 ? x : y;
    const v = h < 4 ? y : (h === 12 || h === 14 ? x : z);
    return ((h & 1) === 0 ? u : -u) + ((h & 2) === 0 ? v : -v);
  }
  _grad2(hash, x, y) {
    const h = hash & 3;
    const u = h < 2 ? x : y;
    const v = h < 2 ? y : x;
    return ((h & 1) === 0 ? u : -u) + ((h & 1) === 0 ? v : -v);
  }

  // --- Perlin Noise ---
  noise2D(x, y) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const u = this._fade(xf);
    const v = this._fade(yf);
    const p = this._perm;
    const aa = p[p[X] + Y];
    const ab = p[p[X] + Y + 1];
    const ba = p[p[X + 1] + Y];
    const bb = p[p[X + 1] + Y + 1];
    const x1 = this._lerp(this._grad2(aa, xf, yf), this._grad2(ba, xf - 1, yf), u);
    const x2 = this._lerp(this._grad2(ab, xf, yf - 1), this._grad2(bb, xf - 1, yf - 1), u);
    return this._lerp(x1, x2, v);
  }

  noise3D(x, y, z) {
    const X = Math.floor(x) & 255;
    const Y = Math.floor(y) & 255;
    const Z = Math.floor(z) & 255;
    const xf = x - Math.floor(x);
    const yf = y - Math.floor(y);
    const zf = z - Math.floor(z);
    const u = this._fade(xf);
    const v = this._fade(yf);
    const w = this._fade(zf);
    const p = this._perm;
    const A = p[X] + Y;
    const AA = p[A] + Z;
    const AB = p[A + 1] + Z;
    const B = p[X + 1] + Y;
    const BA = p[B] + Z;
    const BB = p[B + 1] + Z;
    const x1 = this._lerp(this._grad3(p[AA], xf, yf, zf), this._grad3(p[BA], xf - 1, yf, zf), u);
    const x2 = this._lerp(this._grad3(p[AB], xf, yf - 1, zf), this._grad3(p[BB], xf - 1, yf - 1, zf), u);
    const y1 = this._lerp(x1, x2, v);
    const x3 = this._lerp(this._grad3(p[AA + 1], xf, yf, zf - 1), this._grad3(p[BA + 1], xf - 1, yf, zf - 1), u);
    const x4 = this._lerp(this._grad3(p[AB + 1], xf, yf - 1, zf - 1), this._grad3(p[BB + 1], xf - 1, yf - 1, zf - 1), u);
    const y2 = this._lerp(x3, x4, v);
    return this._lerp(y1, y2, w);
  }

  // --- Simplex Noise ---
  simplex2(x, y) {
    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;
    const s = (x + y) * F2;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const t = (i + j) * G2;
    const X0 = i - t;
    const Y0 = j - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    let i1, j1;
    if (x0 > y0) { i1 = 1; j1 = 0; } else { i1 = 0; j1 = 1; }
    const x1 = x0 - i1 + G2;
    const y1 = y0 - j1 + G2;
    const x2 = x0 - 1 + 2 * G2;
    const y2 = y0 - 1 + 2 * G2;
    const ii = i & 255, jj = j & 255;
    const p = this._perm;
    let n0 = 0, n1 = 0, n2 = 0;
    let t0 = 0.5 - x0 * x0 - y0 * y0;
    if (t0 >= 0) { t0 *= t0; n0 = t0 * t0 * this._grad2(p[p[ii] + jj], x0, y0); }
    let t1 = 0.5 - x1 * x1 - y1 * y1;
    if (t1 >= 0) { t1 *= t1; n1 = t1 * t1 * this._grad2(p[p[ii + i1] + jj + j1], x1, y1); }
    let t2 = 0.5 - x2 * x2 - y2 * y2;
    if (t2 >= 0) { t2 *= t2; n2 = t2 * t2 * this._grad2(p[p[ii + 1] + jj + 1], x2, y2); }
    return 70 * (n0 + n1 + n2);
  }

  simplex3(x, y, z) {
    const F3 = 1 / 3;
    const G3 = 1 / 6;
    const s = (x + y + z) * F3;
    const i = Math.floor(x + s);
    const j = Math.floor(y + s);
    const k = Math.floor(z + s);
    const t = (i + j + k) * G3;
    const X0 = i - t;
    const Y0 = j - t;
    const Z0 = k - t;
    const x0 = x - X0;
    const y0 = y - Y0;
    const z0 = z - Z0;
    let i1, j1, k1, i2, j2, k2;
    if (x0 >= y0) {
      if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
      else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
      else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
    } else {
      if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
      else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
      else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    }
    const x1 = x0 - i1 + G3;
    const y1 = y0 - j1 + G3;
    const z1 = z0 - k1 + G3;
    const x2 = x0 - i2 + 2 * G3;
    const y2 = y0 - j2 + 2 * G3;
    const z2 = z0 - k2 + 2 * G3;
    const x3 = x0 - 1 + 3 * G3;
    const y3 = y0 - 1 + 3 * G3;
    const z3 = z0 - 1 + 3 * G3;
    const ii = i & 255, jj = j & 255, kk = k & 255;
    const p = this._perm;
    let n0 = 0, n1 = 0, n2 = 0, n3 = 0;
    let t0 = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
    if (t0 >= 0) { t0 *= t0; n0 = t0 * t0 * this._grad3(p[p[ii] + jj] + kk, x0, y0, z0); }
    let t1 = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
    if (t1 >= 0) { t1 *= t1; n1 = t1 * t1 * this._grad3(p[p[ii + i1] + jj + j1] + kk + k1, x1, y1, z1); }
    let t2 = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
    if (t2 >= 0) { t2 *= t2; n2 = t2 * t2 * this._grad3(p[p[ii + i2] + jj + j2] + kk + k2, x2, y2, z2); }
    let t3 = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
    if (t3 >= 0) { t3 *= t3; n3 = t3 * t3 * this._grad3(p[p[ii + 1] + jj + 1] + kk + 1, x3, y3, z3); }
    return 32 * (n0 + n1 + n2 + n3);
  }

  // --- FBM: Fractal Brownian Motion ---
  fbm(x, y, octaves = 4, lacunarity = 2, gain = 0.5) {
    let value = 0;
    let amplitude = 1;
    let frequency = 1;
    let maxVal = 0;
    for (let i = 0; i < octaves; i++) {
      value += amplitude * this.simplex2(x * frequency, y * frequency);
      maxVal += amplitude;
      amplitude *= gain;
      frequency *= lacunarity;
    }
    return value / maxVal;
  }

  // --- Domain Warp ---
  domainWarp2D(x, y, strength = 10) {
    const warpX = this.simplex2(x, y) * strength;
    const warpY = this.simplex2(x + 100, y + 100) * strength;
    return this.fbm(x + warpX, y + warpY);
  }

  // --- Voronoi ---
  voronoi2D(x, y) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    let minDist = Infinity;
    let cellX = 0, cellY = 0;
    const p = this._perm;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        const cx = ix + dx, cy = iy + dy;
        const h = p[p[cx & 255] + (cy & 255)];
        const rx = dx + (h & 127) / 128 - fx;
        const ry = dy + ((h >> 7) & 127) / 128 - fy;
        const d = rx * rx + ry * ry;
        if (d < minDist) {
          minDist = d;
          cellX = cx + (h & 127) / 128;
          cellY = cy + ((h >> 7) & 127) / 128;
        }
      }
    }
    return { dist: Math.sqrt(minDist), cellX, cellY };
  }

  voronoi3D(x, y, z) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fx = x - ix;
    const fy = y - iy;
    const fz = z - iz;
    let minDist = Infinity;
    let cellX = 0, cellY = 0, cellZ = 0;
    const p = this._perm;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cx = ix + dx, cy = iy + dy, cz = iz + dz;
          const h = p[p[p[cx & 255] + (cy & 255)] + (cz & 255)];
          const rx = dx + (h & 63) / 64 - fx;
          const ry = dy + ((h >> 6) & 63) / 64 - fy;
          const rz = dz + ((h >> 12) & 63) / 64 - fz;
          const d = rx * rx + ry * ry + rz * rz;
          if (d < minDist) {
            minDist = d;
            cellX = cx + (h & 63) / 64;
            cellY = cy + ((h >> 6) & 63) / 64;
            cellZ = cz + ((h >> 12) & 63) / 64;
          }
        }
      }
    }
    return { dist: Math.sqrt(minDist), cellX, cellY, cellZ };
  }
}

// ────────────────────────────────────────────────────────────────────────────
// SDF — Signed Distance Functions
// ────────────────────────────────────────────────────────────────────────────

const SDF = {
  sphere(p, r) {
    return p.length() - r;
  },

  box(p, b) {
    const qx = Math.abs(p.x) - b.x;
    const qy = Math.abs(p.y) - b.y;
    const qz = Math.abs(p.z) - b.z;
    const outside = Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2);
    const inside = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
    return outside + inside;
  },

  roundBox(p, b, r) {
    const qx = Math.abs(p.x) - b.x + r;
    const qy = Math.abs(p.y) - b.y + r;
    const qz = Math.abs(p.z) - b.z + r;
    const outside = Math.sqrt(Math.max(qx, 0) ** 2 + Math.max(qy, 0) ** 2 + Math.max(qz, 0) ** 2);
    const inside = Math.min(Math.max(qx, Math.max(qy, qz)), 0);
    return outside + inside - r;
  },

  torus(p, rx, ry) {
    const qx = Math.sqrt(p.x * p.x + p.z * p.z) - rx;
    return Math.sqrt(qx * qx + p.y * p.y) - ry;
  },

  capsule(p, a, b, r) {
    const pa = new Vec3(p.x - a.x, p.y - a.y, p.z - a.z);
    const ba = new Vec3(b.x - a.x, b.y - a.y, b.z - a.z);
    const h = Math.max(0, Math.min(1, pa.dot(ba) / ba.dot(ba)));
    const dx = pa.x - ba.x * h;
    const dy = pa.y - ba.y * h;
    const dz = pa.z - ba.z * h;
    return Math.sqrt(dx * dx + dy * dy + dz * dz) - r;
  },

  cylinder(p, r, h) {
    const dx = Math.abs(p.x);
    const dz = Math.abs(p.z);
    const d = Math.sqrt(dx * dx + dz * dz) - r;
    const dy = Math.abs(p.y) - h;
    const outside = Math.sqrt(Math.max(d, 0) ** 2 + Math.max(dy, 0) ** 2);
    const inside = Math.min(Math.max(d, dy), 0);
    return outside + inside;
  },

  cone(p, r, h) {
    const qx = Math.sqrt(p.x * p.x + p.z * p.z);
    const qy = p.y;
    const c = r / h;
    const d = Math.sqrt(qx * qx + qy * qy);
    const s = d * (1 + c) - c * Math.abs(qy);
    const t = qy - h;
    const outside = Math.sqrt(Math.max(s, 0) ** 2 + Math.max(t, 0) ** 2);
    const inside = Math.min(Math.max(s, t), 0);
    return outside + inside;
  },

  plane(p, n, d) {
    return p.dot(n) - d;
  },

  // --- Boolean operations ---
  sdfUnion(a, b) { return Math.min(a, b); },
  sdfIntersect(a, b) { return Math.max(a, b); },
  sdfSubtract(a, b) { return Math.max(a, -b); },

  // --- Smooth operations ---
  sdfSmoothUnion(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  },

  sdfSmoothIntersect(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    return Math.max(a, b) + h * h * k * 0.25;
  },

  sdfSmoothSubtract(a, b, k) {
    const h = Math.max(k - Math.abs(a + b), 0) / k;
    return Math.max(a, -b) + h * h * k * 0.25;
  },

  // --- Modifiers ---
  sdfRound(a, r) { return a - r; },
  sdfOnion(a, t) { return Math.abs(a) - t; },

  sdfExtrude(sdfFunc, h) {
    return function(p) {
      const d = sdfFunc(p);
      const w = Math.abs(p.y) - h;
      return Math.sqrt(Math.max(d, 0) ** 2 + Math.max(w, 0) ** 2) + Math.min(Math.max(d, w), 0);
    };
  },

  sdfRepeat(p, c) {
    const qx = p.x - c.x * Math.round(p.x / c.x);
    const qy = p.y - c.y * Math.round(p.y / c.y);
    const qz = p.z - c.z * Math.round(p.z / c.z);
    return new Vec3(qx, qy, qz);
  }
};

// ────────────────────────────────────────────────────────────────────────────
// Standalone utility functions
// ────────────────────────────────────────────────────────────────────────────

function clamp(val, min, max) { return Math.max(min, Math.min(max, val)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function mix(a, b, t) { return a + (b - a) * t; }
function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

// ────────────────────────────────────────────────────────────────────────────
// Perlin — default Noise instance + convenience aliases
// ────────────────────────────────────────────────────────────────────────────

const Perlin = new Noise(42);

function noise2D(x, y) { return Perlin.noise2D(x, y); }
function noise3D(x, y, z) { return Perlin.noise3D(x, y, z); }
function fbm(x, y, octaves, lacunarity, gain) { return Perlin.fbm(x, y, octaves, lacunarity, gain); }

// ────────────────────────────────────────────────────────────────────────────
// V — flat vector math library (array-of-3 primitives, polymorphic with Vec3)
//
// All helpers accept either plain [x, y, z] arrays OR Vec3 instances and
// return the same shape as their primary input: array in → array out,
// Vec3 in → Vec3 out. This keeps both the asset/SDF layer (arrays) and the
// physics layer (Vec3) usable from a single import.
// ────────────────────────────────────────────────────────────────────────────

function _isVec3(v) { return v instanceof Vec3; }

const V = {
  // construction / access
  copy(v) { return _isVec3(v) ? new Vec3(v.x, v.y, v.z) : [v[0], v[1], v[2]]; },
  toArray(v) { return _isVec3(v) ? [v.x, v.y, v.z] : [v[0], v[1], v[2]]; },
  fromArray(a) { return [a[0], a[1], a[2]]; },
  vec3(src) { return _isVec3(src) ? new Vec3(src.x, src.y, src.z) : new Vec3(src[0], src[1], src[2]); },
  zero() { return [0, 0, 0]; },
  up() { return [0, 1, 0]; },
  right() { return [1, 0, 0]; },
  forward() { return [0, 0, 1]; },
  mid(a, b) { return V.lerp(a, b, 0.5); },

  // arithmetic
  add(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return new Vec3(a.x + b.x, a.y + b.y, a.z + b.z);
      return new Vec3(a.x + b[0], a.y + b[1], a.z + b[2]);
    }
    if (b instanceof Vec3) return [a[0] + b.x, a[1] + b.y, a[2] + b.z];
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  },
  sub(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return new Vec3(a.x - b.x, a.y - b.y, a.z - b.z);
      return new Vec3(a.x - b[0], a.y - b[1], a.z - b[2]);
    }
    if (b instanceof Vec3) return [a[0] - b.x, a[1] - b.y, a[2] - b.z];
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  },
  mul(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return new Vec3(a.x * b.x, a.y * b.y, a.z * b.z);
      return new Vec3(a.x * b[0], a.y * b[1], a.z * b[2]);
    }
    if (b instanceof Vec3) return [a[0] * b.x, a[1] * b.y, a[2] * b.z];
    return [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
  },
  sc(v, s) { return V.scale(v, s); },
  scale(v, s) {
    if (v instanceof Vec3) return new Vec3(v.x * s, v.y * s, v.z * s);
    return [v[0] * s, v[1] * s, v[2] * s];
  },
  neg(v) {
    if (v instanceof Vec3) return new Vec3(-v.x, -v.y, -v.z);
    return [-v[0], -v[1], -v[2]];
  },
  abs(v) {
    if (v instanceof Vec3) return new Vec3(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z));
    return [Math.abs(v[0]), Math.abs(v[1]), Math.abs(v[2])];
  },
  oneMinus(v) {
    if (typeof v === 'number') return 1 - v;
    if (v instanceof Vec3) return new Vec3(1 - v.x, 1 - v.y, 1 - v.z);
    return [1 - v[0], 1 - v[1], 1 - v[2]];
  },
  min(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return new Vec3(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.min(a.z, b.z));
      return new Vec3(Math.min(a.x, b[0]), Math.min(a.y, b[1]), Math.min(a.z, b[2]));
    }
    if (b instanceof Vec3) return [Math.min(a[0], b.x), Math.min(a[1], b.y), Math.min(a[2], b.z)];
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
  },
  max(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return new Vec3(Math.max(a.x, b.x), Math.max(a.y, b.y), Math.max(a.z, b.z));
      return new Vec3(Math.max(a.x, b[0]), Math.max(a.y, b[1]), Math.max(a.z, b[2]));
    }
    if (b instanceof Vec3) return [Math.max(a[0], b.x), Math.max(a[1], b.y), Math.max(a[2], b.z)];
    return [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
  },
  maxComp(v) {
    if (v instanceof Vec3) {
      const x = Math.abs(v.x), y = Math.abs(v.y), z = Math.abs(v.z);
      return Math.max(x, Math.max(y, z));
    }
    const x = Math.abs(v[0]), y = Math.abs(v[1]), z = Math.abs(v[2]);
    return Math.max(x, Math.max(y, z));
  },
  sum(v) {
    if (v instanceof Vec3) return v.x + v.y + v.z;
    return v[0] + v[1] + v[2];
  },

  // dot / cross / normalize
  dot(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return a.x * b.x + a.y * b.y + a.z * b.z;
      return a.x * b[0] + a.y * b[1] + a.z * b[2];
    }
    if (b instanceof Vec3) return a[0] * b.x + a[1] * b.y + a[2] * b.z;
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  },
  cross(a, b) {
    if (a instanceof Vec3) {
      const ax = a.x, ay = a.y, az = a.z;
      if (b instanceof Vec3) {
        const bx = b.x, by = b.y, bz = b.z;
        return new Vec3(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
      }
      const bx = b[0], by = b[1], bz = b[2];
      return new Vec3(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx);
    }
    const ax = a[0], ay = a[1], az = a[2];
    if (b instanceof Vec3) {
      const bx = b.x, by = b.y, bz = b.z;
      return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
    }
    const bx = b[0], by = b[1], bz = b[2];
    return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
  },
  nrm(v) {
    if (v instanceof Vec3) {
      const x = v.x, y = v.y, z = v.z;
      const l = Math.sqrt(x * x + y * y + z * z);
      if (l < 1e-10) return new Vec3(0, 0, 0);
      return new Vec3(x / l, y / l, z / l);
    }
    const x = v[0], y = v[1], z = v[2];
    const l = Math.sqrt(x * x + y * y + z * z);
    if (l < 1e-10) return [0, 0, 0];
    return [x / l, y / l, z / l];
  },
  norm(v) { return V.nrm(v); },
  normalize(v) { return V.nrm(v); },
  len(v) {
    if (v instanceof Vec3) return Math.sqrt(v.x * v.x + v.y * v.y + v.z * v.z);
    const x = v[0], y = v[1], z = v[2];
    return Math.sqrt(x * x + y * y + z * z);
  },
  lenSq(v) {
    if (v instanceof Vec3) return v.x * v.x + v.y * v.y + v.z * v.z;
    const x = v[0], y = v[1], z = v[2];
    return x * x + y * y + z * z;
  },
  mag(v) { return V.len(v); },
  dist(a, b) { return Math.sqrt(V.distSq(a, b)); },
  distSq(a, b) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) {
        const dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z;
        return dx * dx + dy * dy + dz * dz;
      }
      const dx = a.x - b[0], dy = a.y - b[1], dz = a.z - b[2];
      return dx * dx + dy * dy + dz * dz;
    }
    if (b instanceof Vec3) {
      const dx = a[0] - b.x, dy = a[1] - b.y, dz = a[2] - b.z;
      return dx * dx + dy * dy + dz * dz;
    }
    const dx = a[0] - b[0], dy = a[1] - b[1], dz = a[2] - b[2];
    return dx * dx + dy * dy + dz * dz;
  },
  lerp(a, b, t) {
    if (a instanceof Vec3) {
      if (b instanceof Vec3) return new Vec3(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t);
      return new Vec3(a.x + (b[0] - a.x) * t, a.y + (b[1] - a.y) * t, a.z + (b[2] - a.z) * t);
    }
    if (b instanceof Vec3) return [a[0] + (b.x - a[0]) * t, a[1] + (b.y - a[1]) * t, a[2] + (b.z - a[2]) * t];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  },

  // rotations (order: yaw, pitch, roll around fixed axes, applied on arrays)
  rotX(p, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    if (p instanceof Vec3) {
      const y = p.y, z = p.z;
      return new Vec3(p.x, y * c - z * s, y * s + z * c);
    }
    const y = p[1], z = p[2];
    return [p[0], y * c - z * s, y * s + z * c];
  },
  rotY(p, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    if (p instanceof Vec3) {
      const x = p.x, z = p.z;
      return new Vec3(x * c + z * s, p.y, -x * s + z * c);
    }
    const x = p[0], z = p[2];
    return [x * c + z * s, p[1], -x * s + z * c];
  },
  rotZ(p, ang) {
    const c = Math.cos(ang), s = Math.sin(ang);
    if (p instanceof Vec3) {
      const x = p.x, y = p.y;
      return new Vec3(x * c - y * s, x * s + y * c, p.z);
    }
    const x = p[0], y = p[1];
    return [x * c - y * s, x * s + y * c, p[2]];
  },

  // quaternion * vector rotation (quat as {x,y,z,w} or [x,y,z,w])
  mulQV(q, v) {
    let qx, qy, qz, qw;
    if (q == null) { qx = 0; qy = 0; qz = 0; qw = 1; }
    else if (typeof q.w === 'number') { qx = q.x; qy = q.y; qz = q.z; qw = q.w; }
    else { qx = q[0]; qy = q[1]; qz = q[2]; qw = q[3]; }
    const vv = v instanceof Vec3;
    const x = vv ? v.x : v[0], y = vv ? v.y : v[1], z = vv ? v.z : v[2];
    const ix = qw * x + qy * z - qz * y;
    const iy = qw * y + qz * x - qx * z;
    const iz = qw * z + qx * y - qy * x;
    const iw = -qx * x - qy * y - qz * z;
    const rx = ix * qw + iw * -qx + iy * -qz - iz * -qy;
    const ry = iy * qw + iw * -qy + iz * -qx - ix * -qz;
    const rz = iz * qw + iw * -qz + ix * -qy - iy * -qx;
    return vv ? new Vec3(rx, ry, rz) : [rx, ry, rz];
  },
};

// ────────────────────────────────────────────────────────────────────────────
// Exports
// ────────────────────────────────────────────────────────────────────────────

export { Vec2, Vec3, V, Vec4, Mat3, Mat4, Quat, Noise, SDF, Random, Perlin, clamp, lerp, mix, smoothstep, noise2D, noise3D, fbm };
