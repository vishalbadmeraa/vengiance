import zlib from 'zlib'
import fs from 'fs'
import { execSync } from 'child_process'
import { Vec3 } from '../core/math.js'

const CHILD_PROCESS = Symbol('ffmpeg')
const TEMP_PREFIX = '_vengiance_frames_'

// ────────────────────────────────────────────
// ColorUtils
// ────────────────────────────────────────────

class ColorUtils {
  static rgbToLinear(c) {
    c /= 255
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
  }

  static linearToRgb(c) {
    c = c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055
    return Math.round(Math.max(0, Math.min(255, c * 255)))
  }

  static rgbToHsv(r, g, b) {
    r /= 255; g /= 255; b /= 255
    const max = Math.max(r, g, b), min = Math.min(r, g, b)
    const d = max - min
    let h = 0
    if (d !== 0) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6
      else if (max === g) h = ((b - r) / d + 2) / 6
      else h = ((r - g) / d + 4) / 6
    }
    return { h, s: max === 0 ? 0 : d / max, v: max }
  }

  static hsvToRgb(h, s, v) {
    const i = Math.floor(h * 6)
    const f = h * 6 - i
    const p = v * (1 - s)
    const q = v * (1 - f * s)
    const t = v * (1 - (1 - f) * s)
    let r, g, b
    switch (i % 6) {
      case 0: r = v; g = t; b = p; break
      case 1: r = q; g = v; b = p; break
      case 2: r = p; g = v; b = t; break
      case 3: r = p; g = q; b = v; break
      case 4: r = t; g = p; b = v; break
      case 5: r = v; g = p; b = q; break
    }
    return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) }
  }

  static rgbToYCoCg(r, g, b) {
    const y  =  r * 0.25 + g * 0.5  + b * 0.25
    const co =  r * 0.5  + g * 0.0  - b * 0.5
    const cg = -r * 0.25 + g * 0.5  - b * 0.25
    return { y, co, cg }
  }

  static yCoCgToRgb(y, co, cg) {
    const tmp = y - cg
    const r = tmp + co
    const g = y + cg
    const b = tmp - co
    return { r, g, b }
  }

  static rgbToAces(r, g, b) {
    const lr = ColorUtils.rgbToLinear(r)
    const lg = ColorUtils.rgbToLinear(g)
    const lb = ColorUtils.rgbToLinear(b)
    return [
      lr * 0.852828 + lg * 0.048670 + lb * 0.098502,
      lr * 0.038418 + lg * 0.870555 + lb * 0.091027,
      lr * 0.015591 + lg * 0.074108 + lb * 0.910301
    ]
  }

  static acesToRgb(r, g, b) {
    const lr = r * 0.877318 + g * -0.049707 + b * -0.033844
    const lg = r * -0.038412 + g * 0.970791 + b * -0.010442
    const lb = r * -0.001422 + g * -0.025962 + b * 0.878556
    return [
      ColorUtils.linearToRgb(lr),
      ColorUtils.linearToRgb(lg),
      ColorUtils.linearToRgb(lb)
    ]
  }

  static luminance(r, g, b) {
    return 0.2126 * (r / 255) + 0.7152 * (g / 255) + 0.0722 * (b / 255)
  }

  static colorTemperature(temp) {
    temp = Math.max(1000, Math.min(40000, temp)) / 100
    let r, g, b
    if (temp <= 66) {
      r = 255
      g = Math.min(255, Math.max(0, 99.4708025861 * Math.log(temp) - 161.1195681661))
      b = temp <= 19 ? 0 : Math.min(255, Math.max(0, 138.5177312231 * Math.log(temp - 10) - 305.0447927307))
    } else {
      r = Math.min(255, Math.max(0, 329.698727446 * Math.pow(temp - 60, -0.1332047592)))
      g = Math.min(255, Math.max(0, 288.1221695283 * Math.pow(temp - 60, -0.0755148492)))
      b = 255
    }
    return [r, g, b]
  }

  static blend(mode, a, b, t) {
    const out = [0, 0, 0]
    for (let i = 0; i < 3; i++) {
      const ca = a[i], cb = b[i]
      switch (mode) {
        case 'normal':   out[i] = ca * (1 - t) + cb * t; break
        case 'multiply': out[i] = ca * cb; break
        case 'screen':   out[i] = 1 - (1 - ca) * (1 - cb); break
        case 'overlay':
          out[i] = ca < 0.5 ? 2 * ca * cb : 1 - 2 * (1 - ca) * (1 - cb)
          break
        case 'add':      out[i] = Math.min(1, ca + cb); break
        case 'subtract': out[i] = Math.max(0, ca - cb); break
        default:         out[i] = ca * (1 - t) + cb * t
      }
    }
    return out
  }
}

// ────────────────────────────────────────────
// Tonemap
// ────────────────────────────────────────────

class Tonemap {
  static reinhard(color, whitePoint = 1) {
    const wp2 = whitePoint * whitePoint
    return new Vec3(
      color.x * (1 + color.x / wp2) / (1 + color.x),
      color.y * (1 + color.y / wp2) / (1 + color.y),
      color.z * (1 + color.z / wp2) / (1 + color.z)
    )
  }

  static aces(color) {
    const a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14
    const fn = v => {
      const x = Math.max(0, v)
      return Math.min(1, (x * (a * x + b)) / (x * (c * x + d) + e))
    }
    return new Vec3(fn(color.x), fn(color.y), fn(color.z))
  }

  static uncharted2(color) {
    const A = 0.15, B = 0.50, C = 0.10, D = 0.20, E = 0.02, F = 0.30
    const fn = v => {
      const x = Math.max(0, v)
      return ((x * (A * x + C * B) + D * E) / (x * (A * x + B) + D * F)) - E / F
    }
    const W = 11.2
    const whiteScale = 1 / fn(W)
    return new Vec3(fn(color.x) * whiteScale, fn(color.y) * whiteScale, fn(color.z) * whiteScale)
  }

  static khronos(color) {
    const fn = v => {
      const x = Math.max(0, v)
      if (x >= 1) return 1
      const x2 = x * x, x3 = x2 * x
      return (x * (4.5 * x + 4.0)) / (x * (4.5 * x + 5.06) + 0.029)
    }
    return new Vec3(fn(color.x), fn(color.y), fn(color.z))
  }

  static filmic(color) {
    const fn = v => {
      const x = Math.max(0, v - 0.004)
      return (x * (6.2 * x + 0.5)) / (x * (6.2 * x + 1.7) + 0.06)
    }
    return new Vec3(fn(color.x), fn(color.y), fn(color.z))
  }

  static lottes(color) {
    const a = 1.6, d = 0.977
    const fn = v => {
      const x = Math.max(0, v)
      return (x * (a * x + 0.5)) / (x * (a * x + 1.32) + 0.018)
    }
    const whiteScale = 1 / fn(d)
    return new Vec3(fn(color.x) * whiteScale, fn(color.y) * whiteScale, fn(color.z) * whiteScale)
  }

  static exposure(color, ev) {
    const e = Math.pow(2, ev)
    return new Vec3(color.x * e, color.y * e, color.z * e)
  }

  static gamma(color, g = 2.2) {
    const inv = 1 / g
    return new Vec3(Math.pow(color.x, inv), Math.pow(color.y, inv), Math.pow(color.z, inv))
  }

  static apply(name, color) {
    const fn = Tonemap[name]
    if (!fn) throw new Error(`Unknown tonemap operator: project`)
    return fn(color)
  }
}

// ────────────────────────────────────────────
// FrameBuffer
// ────────────────────────────────────────────

class FrameBuffer {
  constructor(width, height) {
    this.width = width
    this.height = height
    this.data = new Uint8ClampedArray(width * height * 4)
  }

  setPixel(x, y, r, g, b, a = 255) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return
    const i = (y * this.width + x) * 4
    this.data[i] = r
    this.data[i + 1] = g
    this.data[i + 2] = b
    this.data[i + 3] = a
  }

  getPixel(x, y) {
    if (x < 0 || x >= this.width || y < 0 || y >= this.height) return null
    const i = (y * this.width + x) * 4
    return { r: this.data[i], g: this.data[i + 1], b: this.data[i + 2], a: this.data[i + 3] }
  }

  clear(r = 0, g = 0, b = 0, a = 255) {
    for (let i = 0; i < this.data.length; i += 4) {
      this.data[i] = r
      this.data[i + 1] = g
      this.data[i + 2] = b
      this.data[i + 3] = a
    }
  }

  fill(callback) {
    for (let y = 0; y < this.height; y++) {
      for (let x = 0; x < this.width; x++) {
        const c = callback(x, y)
        const i = (y * this.width + x) * 4
        this.data[i] = c.r
        this.data[i + 1] = c.g
        this.data[i + 2] = c.b
        this.data[i + 3] = c.a !== undefined ? c.a : 255
      }
    }
  }

  blit(source, dx, dy, sx = 0, sy = 0, sw = source.width, sh = source.height) {
    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const si = ((sy + y) * source.width + (sx + x)) * 4
        const di = ((dy + y) * this.width + (dx + x)) * 4
        if (si >= source.data.length || di >= this.data.length) continue
        this.data[di] = source.data[si]
        this.data[di + 1] = source.data[si + 1]
        this.data[di + 2] = source.data[si + 2]
        this.data[di + 3] = source.data[si + 3]
      }
    }
  }

  flipY() {
    const rowSize = this.width * 4
    const half = Math.floor(this.height / 2)
    for (let y = 0; y < half; y++) {
      const top = y * rowSize
      const bot = (this.height - 1 - y) * rowSize
      for (let x = 0; x < rowSize; x++) {
        const tmp = this.data[top + x]
        this.data[top + x] = this.data[bot + x]
        this.data[bot + x] = tmp
      }
    }
  }

  resize(w, h) {
    const old = this.data
    const oldW = this.width
    const oldH = this.height
    const newData = new Uint8ClampedArray(w * h * 4)
    for (let ny = 0; ny < h; ny++) {
      for (let nx = 0; nx < w; nx++) {
        const ox = Math.floor(nx * oldW / w)
        const oy = Math.floor(ny * oldH / h)
        const oi = (oy * oldW + ox) * 4
        const ni = (ny * w + nx) * 4
        newData[ni] = old[oi]
        newData[ni + 1] = old[oi + 1]
        newData[ni + 2] = old[oi + 2]
        newData[ni + 3] = old[oi + 3]
      }
    }
    this.width = w
    this.height = h
    this.data = newData
  }

  toImageData() {
    if (typeof ImageData === 'undefined') throw new Error('ImageData not available')
    return new ImageData(new Uint8ClampedArray(this.data), this.width, this.height)
  }

  toCanvas(canvas) {
    if (typeof document === 'undefined') throw new Error('document not available')
    const c = canvas || document.createElement('canvas')
    c.width = this.width
    c.height = this.height
    const ctx = c.getContext('2d')
    const imageData = ctx.createImageData(this.width, this.height)
    imageData.data.set(this.data)
    ctx.putImageData(imageData, 0, 0)
    return c
  }

  toDataURL(type = 'image/png', quality) {
    const canvas = this.toCanvas()
    return canvas.toDataURL(type, quality)
  }

  toBuffer() {
    return Buffer.from(this.data)
  }
}

// ────────────────────────────────────────────
// PNG helpers
// ────────────────────────────────────────────

function crc32(buf) {
  let c = 0xFFFFFFFF
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0)
  }
  return (c ^ 0xFFFFFFFF) >>> 0
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const t = Buffer.from(type, 'ascii')
  const crcVal = crc32(Buffer.concat([t, data]))
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crcVal)
  return Buffer.concat([len, t, data, crc])
}

// ────────────────────────────────────────────
// ImageExporter
// ────────────────────────────────────────────

class ImageExporter {
  static toPNG(width, height, data) {
    const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
    const ihdr = Buffer.alloc(13)
    ihdr.writeUInt32BE(width, 0)
    ihdr.writeUInt32BE(height, 4)
    ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
    const raw = Buffer.alloc(width * 4 + 1)
    const scanlines = []
    const src = data instanceof Uint8Array || data instanceof Uint8ClampedArray || data instanceof Float32Array ? Buffer.from(data) : data
    for (let y = 0; y < height; y++) {
      raw[0] = 0
      const row = Buffer.from(src.slice(y * width * 4, (y + 1) * width * 4))
      row.copy(raw, 1)
      scanlines.push(Buffer.from(raw))
    }
    const concat = Buffer.concat(scanlines)
    let idat
    try {
      idat = pngChunk('IDAT', zlib.deflateSync(concat, { level: 6 }))
    } catch {
      idat = pngChunk('IDAT', concat)
    }
    const iend = pngChunk('IEND', Buffer.alloc(0))
    return Buffer.concat([sig, pngChunk('IHDR', ihdr), idat, iend])
  }

  static toJPEG(width, height, data, quality = 90) {
    const src = data instanceof Uint8Array || data instanceof Uint8ClampedArray || data instanceof Float32Array ? Buffer.from(data) : data
    try {
      const encodeJPEG = ImageExporter.encodeJPEG
      if (encodeJPEG) return encodeJPEG(data, quality)
    } catch {}
    throw new Error('JPEG encoding requires external library')
  }

  static toEXR(width, height, data) {
    const h = height, w = width
    const channels = 3
    const header = Buffer.alloc(0)
    const magic = Buffer.from([0x76, 0x2F, 0x31, 0x01])
    const ver = Buffer.alloc(4); ver.writeUInt32BE(2)
    const parts = []

    const addAttr = (name, type, val) => {
      const n = Buffer.from(name + '\0', 'ascii')
      const t = Buffer.from(type + '\0', 'ascii')
      parts.push(n, t, val)
    }

    const chName = Buffer.from('B\0G\0R\0', 'ascii')
    const chAttr = Buffer.alloc(24)
    chAttr.writeUInt32BE(0, 0)
    chAttr.writeUInt32BE(0, 4)
    chAttr.writeUInt32BE(0, 8)
    chAttr.writeUInt32BE(0, 12)
    chAttr.writeUInt32BE(1, 16)
    chAttr.writeUInt32BE(1, 20)
    parts.push(chName, chAttr)

    addAttr('channels', 'chlist', Buffer.concat(parts.splice(0)))
    const comp = Buffer.alloc(4); comp.writeUInt32BE(0)
    parts.push(comp)

    const { writeUInt32BE } = Buffer.prototype
    const dims = Buffer.alloc(16)
    dims.writeUInt32BE(0, 0)
    dims.writeUInt32BE(0, 4)
    dims.writeUInt32BE(w - 1, 8)
    dims.writeUInt32BE(h - 1, 12)
    addAttr('dataWindow', 'box2i', dims)
    addAttr('displayWindow', 'box2i', dims)
    addAttr('lineOrder', 'lineOrder', Buffer.from([0, 0, 0, 0]))

    const pxType = Buffer.alloc(4); pxType.writeUInt32BE(2)
    addAttr('pixelType', 'pixelType', pxType)

    const headerEnd = Buffer.from([0])

    const scanlineData = []
    const src = data instanceof Float32Array ? data : new Float32Array(data.buffer || data)

    for (let y = 0; y < h; y++) {
      const offset = Buffer.alloc(8)
      offset.writeUInt32BE(y, 0)
      offset.writeUInt32BE(w * 3 * 2, 4)
      scanlineData.push(offset)
      const row = Buffer.alloc(w * 3 * 2)
      for (let x = 0; x < w; x++) {
        const si = (y * w + x) * 4
        const di = x * 6
        const r = src[si], g = src[si + 1], b = src[si + 2]
        row.writeUInt16LE(floatToHalf(r), di)
        row.writeUInt16LE(floatToHalf(g), di + 2)
        row.writeUInt16LE(floatToHalf(b), di + 4)
      }
      scanlineData.push(row)
    }

    return Buffer.concat([magic, ver, Buffer.concat(parts), headerEnd, Buffer.concat(scanlineData)])
  }

  static toBMP(width, height, data) {
    const src = data instanceof Uint8Array || data instanceof Uint8ClampedArray || data instanceof Float32Array ? Buffer.from(data) : data
    const rowSize = Math.ceil(width * 3 / 4) * 4
    const pixelDataSize = rowSize * height
    const fileSize = 54 + pixelDataSize
    const bf = Buffer.alloc(14)
    bf.write('BM', 0, 'ascii')
    bf.writeUInt32LE(fileSize, 2)
    bf.writeUInt32LE(54, 10)
    const bi = Buffer.alloc(40)
    bi.writeUInt32LE(40, 0)
    bi.writeInt32LE(width, 4)
    bi.writeInt32LE(-height, 8)
    bi.writeUInt16LE(1, 12)
    bi.writeUInt16LE(24, 14)
    bi.writeUInt32LE(0, 20)
    bi.writeUInt32LE(pixelDataSize, 24)
    const pixels = Buffer.alloc(pixelDataSize)
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const si = (y * width + x) * 4
        const di = y * rowSize + x * 3
        pixels[di] = src[si + 2]
        pixels[di + 1] = src[si + 1]
        pixels[di + 2] = src[si]
      }
    }
    return Buffer.concat([bf, bi, pixels])
  }

  static writeFile(filename, buffer) {
    fs.writeFileSync(filename, buffer)
  }

  static encodeJPEG(data, quality) {
    return null
  }
}

// ────────────────────────────────────────────
// Half-float helpers (for EXR)
// ────────────────────────────────────────────

function floatToHalf(v) {
  const f = new Float32Array(1)
  f[0] = v
  const u = new Uint32Array(f.buffer)[0]
  const sign = (u >> 16) & 0x8000
  let exp = (u >> 23) & 0xFF
  let mant = u & 0x7FFFFF
  if (exp === 255) {
    return sign | (mant ? 0x7C00 | (mant >> 13) : 0x7C00)
  }
  if (exp <= 112) return sign | (mant >> 13)
  if (exp >= 143) return sign | 0x7BFF
  exp = (exp - 127 + 15)
  if (exp <= 0) return sign | (mant >> 13)
  if (exp >= 31) return sign | 0x7C00
  return sign | (exp << 10) | (mant >> 13)
}

// ────────────────────────────────────────────
// VideoExporter
// ────────────────────────────────────────────

class VideoExporter {
  constructor(width, height, fps = 30, outputPath = 'output.mp4') {
    this.width = width
    this.height = height
    this.fps = fps
    this.frameCount = 0
    this.outputPath = outputPath
    this.encoder = 'libx264'
    this.crf = 23
    this.format = 'mp4'
    this._frames = []
    this._tempDir = null
    this._ffmpeg = null
    this._finished = false
  }

  addFrame(frameData) {
    if (this._finished) throw new Error('VideoExporter already finished')
    const data = frameData instanceof Buffer ? frameData : Buffer.from(frameData)
    this._frames.push(data)
    this.frameCount++
  }

  addFrameFromBuffer(fb) {
    this.addFrame(fb.data)
  }

  addFrames(callback, count) {
    for (let i = 0; i < count; i++) {
      const fb = callback(i)
      this.addFrame(fb.data)
    }
  }

  async finish() {
    if (this._finished) return
    this._finished = true
    if (this.frameCount === 0) return

    if (VideoExporter.available()) {
      await this._pipeFFmpeg()
    } else {
      await this._writePNGSequence()
    }
  }

  async _pipeFFmpeg() {
    const { spawn } = await import('child_process')
    const ext = this.format === 'webm' ? 'webm' : this.format === 'mkv' ? 'mkv' : 'mp4'
    const args = [
      '-y',
      '-f', 'rawvideo',
      '-pix_fmt', 'rgba',
      '-s', `${this.width}x${this.height}`,
      '-r', String(this.fps),
      '-i', '-',
      '-c:v', this.encoder,
      '-crf', String(this.crf),
      '-pix_fmt', 'yuv420p',
      this.outputPath
    ]

    if (this.format === 'gif') {
      args.splice(args.length - 1, 0, '-vf', `fps=${this.fps},scale=${this.width}:${this.height}:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`)
    }

    return new Promise((resolve, reject) => {
      const proc = spawn('ffmpeg', args, { stdio: ['pipe', 'inherit', 'inherit'] })
      this._ffmpeg = proc
      const writeNext = () => {
        let written = 0
        const writeBatch = () => {
          while (written < this._frames.length && proc.stdin.writable) {
            const ok = proc.stdin.write(this._frames[written])
            written++
            if (!ok) {
              proc.stdin.once('drain', writeBatch)
              return
            }
          }
          if (written >= this._frames.length) {
            proc.stdin.end()
          }
        }
        writeBatch()
      }
      proc.on('error', reject)
      proc.on('close', code => {
        if (code === 0) resolve()
        else reject(new Error(`ffmpeg exited with code ${code}`))
      })
      writeNext()
    })
  }

  async _writePNGSequence() {
    const { mkdtempSync } = await import('fs')
    const { join } = await import('path')
    const { tmpdir } = await import('os')
    this._tempDir = mkdtempSync(join(tmpdir(), TEMP_PREFIX))
    for (let i = 0; i < this._frames.length; i++) {
      const png = ImageExporter.toPNG(this.width, this.height, this._frames[i])
      const num = String(i + 1).padStart(4, '0')
      fs.writeFileSync(join(this._tempDir, `frame_${num}.png`), png)
    }
    if (VideoExporter.available()) {
      const { join: jn } = await import('path')
      const frameGlob = jn(this._tempDir, 'frame_%04d.png')
      const ext = this.format === 'webm' ? 'webm' : this.format === 'mkv' ? 'mkv' : 'mp4'
      execSync(
        `ffmpeg -y -framerate ${this.fps} -i "${frameGlob}" -c:v ${this.encoder} -crf ${this.crf} -pix_fmt yuv420p "${this.outputPath}"`,
        { stdio: 'ignore' }
      )
    }
  }

  setCodec(codec) {
    this.encoder = codec
  }

  setQuality(crf) {
    this.crf = Math.max(0, Math.min(51, crf))
  }

  setOutputFormat(format) {
    this.format = format
    if (format === 'webm' && this.encoder === 'libx264') this.encoder = 'libvpx-vp9'
    if (format === 'gif') this.encoder = 'gif'
  }

  toGIF(fps, delay) {
    if (this._frames.length === 0) return Buffer.alloc(0)
    const dw = delay !== undefined ? delay : Math.round(100 / fps)
    const w = this.width, h = this.height
    const colorMap = new Map()
    const palette = []
    for (const frame of this._frames) {
      for (let i = 0; i < frame.length; i += 4) {
        const k = `${frame[i]},${frame[i + 1]},${frame[i + 2]}`
        if (!colorMap.has(k) && colorMap.size < 256) {
          colorMap.set(k, colorMap.size)
          palette.push([frame[i], frame[i + 1], frame[i + 2]])
        }
      }
    }
    const numColors = palette.length
    const minCodeSize = numColors <= 2 ? 2 : Math.ceil(Math.log2(numColors))
    const actualSize = 1 << minCodeSize
    while (palette.length < actualSize) palette.push([0, 0, 0])

    const buf = []
    buf.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)
    buf.push(w & 0xFF, (w >> 8) & 0xFF)
    buf.push(h & 0xFF, (h >> 8) & 0xFF)
    buf.push(0xF0 | (minCodeSize - 1), 0, 0)
    for (const c of palette) buf.push(c[0], c[1], c[2])
    for (let i = numColors; i < actualSize; i++) buf.push(0, 0, 0)

    for (let fi = 0; fi < this._frames.length; fi++) {
      const frame = this._frames[fi]
      buf.push(0x21, 0xF9, 0x04, 0x00, dw & 0xFF, (dw >> 8) & 0xFF, 0x00)
      buf.push(0x2C, 0, 0)
      buf.push(w & 0xFF, (w >> 8) & 0xFF)
      buf.push(h & 0xFF, (h >> 8) & 0xFF, 0x00)
      const indexed = []
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const o = (y * w + x) * 4
          const k = `${frame[o]},${frame[o + 1]},${frame[o + 2]}`
          indexed.push(colorMap.get(k) || 0)
        }
      }
      const lzwData = lzwEncode(indexed, minCodeSize)
      buf.push(minCodeSize)
      for (let i = 0; i < lzwData.length; i += 255) {
        const chunk = lzwData.slice(i, i + 255)
        buf.push(chunk.length, ...chunk)
      }
      buf.push(0x00)
    }
    buf.push(0x3B)
    return Buffer.from(buf)
  }

  getFrameCount() { return this.frameCount }

  getDuration() { return this.frameCount / this.fps }

  cleanup() {
    this._frames = []
    if (this._tempDir) {
      try {
        const { readdirSync, rmSync } = fs
        for (const f of readdirSync(this._tempDir)) {
          rmSync(fs.path.join(this._tempDir, f))
        }
        rmSync(this._tempDir, { recursive: true })
      } catch {}
      this._tempDir = null
    }
  }

  static available() {
    try {
      execSync('ffmpeg -version', { stdio: 'ignore' })
      return true
    } catch {
      return false
    }
  }

  static async mergeAudio(videoPath, audioPath, outputPath) {
    const { execSync } = await import('child_process')
    execSync(
      `ffmpeg -i "${videoPath}" -i "${audioPath}" -c:v copy -c:a aac -map 0:v:0 -map 1:a:0 "${outputPath}"`,
      { stdio: 'ignore' }
    )
  }
}

// ────────────────────────────────────────────
// LZW encode (GIF)
// ────────────────────────────────────────────

function lzwEncode(data, minCodeSize) {
  const clearCode = 1 << minCodeSize
  const eoiCode = clearCode + 1
  const bw = { buf: [], bits: 0, n: 0 }
  function writeCode(code, bits) {
    bw.bits |= (code << bw.n)
    bw.n += bits
    while (bw.n >= 8) {
      bw.buf.push(bw.bits & 0xFF)
      bw.bits >>>= 8
      bw.n -= 8
    }
  }
  writeCode(clearCode, minCodeSize + 1)
  const dict = new Map()
  let nextCode = eoiCode + 1
  let codeSize = minCodeSize + 1
  for (let i = 0; i < (1 << minCodeSize); i++) dict.set(String.fromCharCode(i), i)
  let w = String.fromCharCode(data[0])
  for (let i = 1; i < data.length; i++) {
    const c = String.fromCharCode(data[i])
    const wc = w + c
    if (dict.has(wc)) {
      w = wc
    } else {
      writeCode(dict.get(w), codeSize)
      if (nextCode < 4096) {
        dict.set(wc, nextCode++)
        if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++
      }
      w = c
    }
  }
  writeCode(dict.get(w), codeSize)
  writeCode(eoiCode, codeSize)
  if (bw.n > 0) bw.buf.push(bw.bits & 0xFF)
  return bw.buf
}

export function savePNG(data, width, height, filePath) {
  const png = ImageExporter.toPNG(width, height, data)
  if (filePath) fs.writeFileSync(filePath, png)
  return png
}

export { ImageExporter, FrameBuffer, ColorUtils, Tonemap, VideoExporter }
