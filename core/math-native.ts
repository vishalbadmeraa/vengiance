export function vec3AddSIMD(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(3)
  out[0] = a[0] + b[0]
  out[1] = a[1] + b[1]
  out[2] = a[2] + b[2]
  return out
}

export function vec3SubSIMD(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(3)
  out[0] = a[0] - b[0]
  out[1] = a[1] - b[1]
  out[2] = a[2] - b[2]
  return out
}

export function vec3ScaleSIMD(v: Float32Array, s: number): Float32Array {
  const out = new Float32Array(3)
  out[0] = v[0] * s
  out[1] = v[1] * s
  out[2] = v[2] * s
  return out
}

export function vec3DotSIMD(a: Float32Array, b: Float32Array): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
}

export function vec3CrossSIMD(a: Float32Array, b: Float32Array): Float32Array {
  const out = new Float32Array(3)
  out[0] = a[1] * b[2] - a[2] * b[1]
  out[1] = a[2] * b[0] - a[0] * b[2]
  out[2] = a[0] * b[1] - a[1] * b[0]
  return out
}

export function vec3NormalizeSIMD(v: Float32Array): Float32Array {
  const len = Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
  if (len < 1e-10) return new Float32Array(3)
  const invLen = 1 / len
  return new Float32Array([v[0] * invLen, v[1] * invLen, v[2] * invLen])
}

export function vec3LengthSIMD(v: Float32Array): number {
  return Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2])
}

export function vec3LengthSqSIMD(v: Float32Array): number {
  return v[0] * v[0] + v[1] * v[1] + v[2] * v[2]
}

export function mat4MulSIMD(a: Float32Array, b: Float32Array): Float32Array {
  const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3]
  const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7]
  const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11]
  const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15]
  const b00 = b[0], b01 = b[1], b02 = b[2], b03 = b[3]
  const b10 = b[4], b11 = b[5], b12 = b[6], b13 = b[7]
  const b20 = b[8], b21 = b[9], b22 = b[10], b23 = b[11]
  const b30 = b[12], b31 = b[13], b32 = b[14], b33 = b[15]
  const out = new Float32Array(16)
  out[0] = a00 * b00 + a01 * b10 + a02 * b20 + a03 * b30
  out[1] = a00 * b01 + a01 * b11 + a02 * b21 + a03 * b31
  out[2] = a00 * b02 + a01 * b12 + a02 * b22 + a03 * b32
  out[3] = a00 * b03 + a01 * b13 + a02 * b23 + a03 * b33
  out[4] = a10 * b00 + a11 * b10 + a12 * b20 + a13 * b30
  out[5] = a10 * b01 + a11 * b11 + a12 * b21 + a13 * b31
  out[6] = a10 * b02 + a11 * b12 + a12 * b22 + a13 * b32
  out[7] = a10 * b03 + a11 * b13 + a12 * b23 + a13 * b33
  out[8] = a20 * b00 + a21 * b10 + a22 * b20 + a23 * b30
  out[9] = a20 * b01 + a21 * b11 + a22 * b21 + a23 * b31
  out[10] = a20 * b02 + a21 * b12 + a22 * b22 + a23 * b32
  out[11] = a20 * b03 + a21 * b13 + a22 * b23 + a23 * b33
  out[12] = a30 * b00 + a31 * b10 + a32 * b20 + a33 * b30
  out[13] = a30 * b01 + a31 * b11 + a32 * b21 + a33 * b31
  out[14] = a30 * b02 + a31 * b12 + a32 * b22 + a33 * b32
  out[15] = a30 * b03 + a31 * b13 + a32 * b23 + a33 * b33
  return out
}

export function mat4TransposeSIMD(m: Float32Array): Float32Array {
  const out = new Float32Array(16)
  out[0] = m[0]; out[1] = m[4]; out[2] = m[8]; out[3] = m[12]
  out[4] = m[1]; out[5] = m[5]; out[6] = m[9]; out[7] = m[13]
  out[8] = m[2]; out[9] = m[6]; out[10] = m[10]; out[11] = m[14]
  out[12] = m[3]; out[13] = m[7]; out[14] = m[11]; out[15] = m[15]
  return out
}

export function quatMulSIMD(a: Float32Array, b: Float32Array): Float32Array {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3]
  const bx = b[0], by = b[1], bz = b[2], bw = b[3]
  const out = new Float32Array(4)
  out[0] = ax * bw + aw * bx + ay * bz - az * by
  out[1] = ay * bw + aw * by + az * bx - ax * bz
  out[2] = az * bw + aw * bz + ax * by - ay * bx
  out[3] = aw * bw - ax * bx - ay * by - az * bz
  return out
}

export function quatNormalizeSIMD(q: Float32Array): Float32Array {
  const len = Math.sqrt(q[0] * q[0] + q[1] * q[1] + q[2] * q[2] + q[3] * q[3])
  if (len < 1e-10) return new Float32Array([0, 0, 0, 1])
  const invLen = 1 / len
  return new Float32Array([q[0] * invLen, q[1] * invLen, q[2] * invLen, q[3] * invLen])
}

export function quatConjugateSIMD(q: Float32Array): Float32Array {
  return new Float32Array([-q[0], -q[1], -q[2], q[3]])
}

export function quatRotateVecSIMD(q: Float32Array, v: Float32Array): Float32Array {
  const qx = q[0], qy = q[1], qz = q[2], qw = q[3]
  const vx = v[0], vy = v[1], vz = v[2]
  const ix = qw * vx + qy * vz - qz * vy
  const iy = qw * vy + qz * vx - qx * vz
  const iz = qw * vz + qx * vy - qy * vx
  const iw = -qx * vx - qy * vy - qz * vz
  return new Float32Array([
    ix * qw + iw * -qx + iy * -qz - iz * -qy,
    iy * qw + iw * -qy + iz * -qx - ix * -qz,
    iz * qw + iw * -qz + ix * -qy - iy * -qx,
  ])
}
