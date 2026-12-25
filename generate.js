// vengiance/generate.js
// Unified deterministic content generation pipeline
// Zero AI/ML — pure math, canvas pixel ops, audio synthesis
// Works in Node.js (returns Buffer/Uint8Array) and Browser (returns Blob)

// ─── Environment Detection ─────────────────────────────────────────
const IS_NODE = typeof process !== 'undefined' && process.versions != null && process.versions.node != null
const IS_BROWSER = typeof window !== 'undefined' && typeof document !== 'undefined'

// ─── Seeded Determinism (finding C2: opts.seed threading) ───────────
// NOTE: lib/vengiance-connect/seed-system.ts is TypeScript (type annotations,
// `import ... from 'crypto'`) and is NOT trivially requireable from plain node,
// so a small self-contained FNV-1a + mulberry32 lives here. seed-system.ts
// is intentionally untouched.
// Contract: opts.seed present (not undefined/null) → seeded PRNG; absent →
// EXACT current Math.random behavior. All public signatures backward-compatible.
function _hashSeedToUint32(seed) {
  if (typeof seed === 'number' && isFinite(seed)) return seed >>> 0
  var s = String(seed)
  var h = 2166136261 >>> 0
  for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) }
  return h >>> 0
}
function _mulberry32(a) {
  var s = a >>> 0
  return function() {
    s |= 0; s = (s + 0x6D2B79F5) | 0
    var t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
function _resolveRandom(opts) {
  if (!opts || opts.seed === undefined || opts.seed === null) return Math.random
  return _mulberry32(_hashSeedToUint32(opts.seed))
}
function _seedState(base, seedVal) {
  if (seedVal === undefined || seedVal === null) return base
  var m = ((_hashSeedToUint32(seedVal) ^ (base >>> 0)) >>> 0)
  return m === 0 ? 1 : m
}

// ─── WAV Encoder (browser-compatible) ─────────────────────────────
function encodeWAV(samples, sampleRate) {
  sampleRate = sampleRate || 44100
  var numSamples = samples.length
  var bytesPerSample = 2
  var dataSize = numSamples * bytesPerSample
  var headerSize = 44
  var totalSize = headerSize + dataSize

  if (IS_NODE) {
    var buf = Buffer.alloc(totalSize)
    var writeStr = function(off, str) { for (var i = 0; i < str.length; i++) buf[off + i] = str.charCodeAt(i) }
    writeStr(0, 'RIFF')
    buf.writeUInt32LE(36 + dataSize, 4)
    writeStr(8, 'WAVE'); writeStr(12, 'fmt ')
    buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(1, 22)
    buf.writeUInt32LE(sampleRate, 24)
    buf.writeUInt32LE(sampleRate * bytesPerSample, 28)
    buf.writeUInt16LE(bytesPerSample, 32); buf.writeUInt16LE(16, 34)
    writeStr(36, 'data'); buf.writeUInt32LE(dataSize, 40)
    for (var i = 0; i < numSamples; i++) {
      buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), headerSize + i * 2)
    }
    return buf
  } else {
    var buf2 = new ArrayBuffer(totalSize)
    var view = new DataView(buf2)
    var ws2 = function(off, str) { for (var i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)) }
    ws2(0, 'RIFF')
    view.setUint32(4, 36 + dataSize, true)
    ws2(8, 'WAVE'); ws2(12, 'fmt ')
    view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true); view.setUint16(34, 16, true)
    ws2(36, 'data'); view.setUint32(40, dataSize, true)
    for (var i = 0; i < numSamples; i++) {
      view.setInt16(44 + i * 2, Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767))), true)
    }
    return new Blob([buf2], { type: 'audio/wav' })
  }
}

// ─── GIF Encoder (browser-compatible, no deps) ────────────────────
function encodeGIF(frames, width, height, fps) {
  if (!frames || frames.length === 0) return IS_NODE ? Buffer.alloc(0) : new Blob([])

  var dw = Math.round(100 / (fps || 15))
  var w = width, h = height

  // Build global color palette
  var colorMap = {}, palette = [], colorIdx = 0
  for (var fi = 0; fi < frames.length; fi++) {
    var f = frames[fi]
    for (var pi = 0; pi < f.length; pi += 4) {
      var key = f[pi] + ',' + f[pi + 1] + ',' + f[pi + 2]
      if (colorMap[key] === undefined && colorIdx < 256) {
        colorMap[key] = colorIdx++
        palette.push([f[pi], f[pi + 1], f[pi + 2]])
      }
    }
  }
  var numColors = palette.length
  var minCodeSize = numColors <= 2 ? 2 : Math.ceil(Math.log2(numColors))
  var actualSize = 1 << minCodeSize
  while (palette.length < actualSize) palette.push([0, 0, 0])

  function lzwEncode(data) {
    var clearCode = 1 << minCodeSize, eoiCode = clearCode + 1
    var bw = { buf: [], bits: 0, n: 0 }
    function writeCode(code, bits) {
      bw.bits |= (code << bw.n); bw.n += bits
      while (bw.n >= 8) { bw.buf.push(bw.bits & 0xFF); bw.bits >>>= 8; bw.n -= 8 }
    }
    writeCode(clearCode, minCodeSize + 1)
    var dict = {}, nextCode = eoiCode + 1, codeSize = minCodeSize + 1
    for (var i = 0; i < (1 << minCodeSize); i++) dict[String.fromCharCode(i)] = i
    var wc = String.fromCharCode(data[0])
    for (var i = 1; i < data.length; i++) {
      var c = String.fromCharCode(data[i]), wc2 = wc + c
      if (dict[wc2] !== undefined) { wc = wc2 }
      else {
        writeCode(dict[wc], codeSize)
        if (nextCode < 4096) { dict[wc2] = nextCode++; if (nextCode > (1 << codeSize) && codeSize < 12) codeSize++ }
        wc = c
      }
    }
    writeCode(dict[wc], codeSize)
    writeCode(eoiCode, codeSize)
    if (bw.n > 0) bw.buf.push(bw.bits & 0xFF)
    return bw.buf
  }

  var bytes = []
  bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)
  bytes.push(w & 0xFF, (w >> 8) & 0xFF, h & 0xFF, (h >> 8) & 0xFF)
  bytes.push(0xF0 | (minCodeSize - 1), 0, 0)
  for (var ci = 0; ci < palette.length; ci++) bytes.push(palette[ci][0], palette[ci][1], palette[ci][2])
  for (var ci = numColors; ci < actualSize; ci++) bytes.push(0, 0, 0)

  for (var fi = 0; fi < frames.length; fi++) {
    var f = frames[fi]
    bytes.push(0x21, 0xF9, 0x04, 0x00, dw & 0xFF, (dw >> 8) & 0xFF, 0x00)
    bytes.push(0x2C, 0, 0)
    bytes.push(w & 0xFF, (w >> 8) & 0xFF, h & 0xFF, (h >> 8) & 0xFF, 0x00)
    var indexed = []
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var o = (y * w + x) * 4, key = f[o] + ',' + f[o + 1] + ',' + f[o + 2]
        indexed.push(colorMap[key] || 0)
      }
    }
    var lzw = lzwEncode(indexed)
    bytes.push(minCodeSize)
    for (var i = 0; i < lzw.length; i += 255) {
      var chunk = lzw.slice(i, i + 255)
      bytes.push(chunk.length); for (var j = 0; j < chunk.length; j++) bytes.push(chunk[j])
    }
    bytes.push(0x00)
  }
  bytes.push(0x3B)

  if (IS_NODE) {
    return Buffer.from(bytes)
  } else {
    return new Blob([new Uint8Array(bytes)], { type: 'image/gif' })
  }
}

// ─── Pixel Buffer (canvas-free image operations) ─────────────────
function FrameBuffer(w, h) {
  this.width = w; this.height = h
  this.data = new Uint8ClampedArray(w * h * 4)
  this.clear = function(r, g, b, a) {
    var d = this.data, len = d.length
    for (var i = 0; i < len; i += 4) { d[i] = r || 0; d[i+1] = g || 0; d[i+2] = b || 0; d[i+3] = a !== undefined ? a : 255 }
  }
  this.setPixel = function(x, y, r, g, b, a) {
    if (x < 0 || x >= w || y < 0 || y >= h) return
    var o = (y * w + x) * 4; d[o] = r; d[o+1] = g; d[o+2] = b; d[o+3] = a !== undefined ? a : 255
  }
  this.getPixel = function(x, y) {
    if (x < 0 || x >= w || y < 0 || y >= h) return null
    var o = (y * w + x) * 4; return { r: d[o], g: d[o+1], b: d[o+2], a: d[o+3] }
  }
  this.fillRect = function(x, y, rw, rh, r, g, b, a) {
    for (var py = y; py < y + rh && py < h; py++) {
      for (var px = x; px < x + rw && px < w; px++) {
        this.setPixel(px, py, r, g, b, a)
      }
    }
  }
  this.fillCircle = function(cx, cy, radius, r, g, b, a) {
    var r2 = radius * radius
    for (var py = Math.max(0, cy - radius); py <= Math.min(h - 1, cy + radius); py++) {
      for (var px = Math.max(0, cx - radius); px <= Math.min(w - 1, cx + radius); px++) {
        if ((px - cx) * (px - cx) + (py - cy) * (py - cy) <= r2) this.setPixel(px, py, r, g, b, a)
      }
    }
  }
  this.fillTriangle = function(x1, y1, x2, y2, x3, y3, r, g, b, a) {
    var minX = Math.max(0, Math.floor(Math.min(x1, x2, x3)))
    var maxX = Math.min(w - 1, Math.ceil(Math.max(x1, x2, x3)))
    var minY = Math.max(0, Math.floor(Math.min(y1, y2, y3)))
    var maxY = Math.min(h - 1, Math.ceil(Math.max(y1, y2, y3)))
    function edge(ax, ay, bx, by, cx, cy) { return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) }
    for (var py = minY; py <= maxY; py++) {
      for (var px = minX; px <= maxX; px++) {
        var e1 = edge(x1, y1, x2, y2, px, py)
        var e2 = edge(x2, y2, x3, y3, px, py)
        var e3 = edge(x3, y3, x1, y1, px, py)
        if ((e1 >= 0 && e2 >= 0 && e3 >= 0) || (e1 <= 0 && e2 <= 0 && e3 <= 0)) this.setPixel(px, py, r, g, b, a)
      }
    }
  }
  this.drawLine = function(x1, y1, x2, y2, r, g, b, a) {
    // Round to integer pixels: callers pass fractional geometry (e.g. cat
    // whiskers), and the Bresenham loop below only terminates on exact
    // equality. Without rounding it can spin forever.
    x1 = Math.round(x1); y1 = Math.round(y1); x2 = Math.round(x2); y2 = Math.round(y2)
    var dx = Math.abs(x2 - x1), dy = Math.abs(y2 - y1)
    var sx = x1 < x2 ? 1 : -1, sy = y1 < y2 ? 1 : -1, err = dx - dy
    while (true) {
      this.setPixel(x1, y1, r, g, b, a)
      if (x1 === x2 && y1 === y2) break
      var e2 = err * 2
      if (e2 > -dy) { err -= dy; x1 += sx }
      if (e2 < dx) { err += dx; y1 += sy }
    }
  }
  this.fillGradientH = function(r1, g1, b1, r2, g2, b2) {
    for (var x = 0; x < w; x++) {
      var t = x / (w - 1)
      this.fillRect(x, 0, 1, h, r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t)
    }
  }
  this.fillGradientV = function(r1, g1, b1, r2, g2, b2) {
    for (var y = 0; y < h; y++) {
      var t = y / (h - 1)
      this.fillRect(0, y, w, 1, r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t)
    }
  }
  this.fillCheckerboard = function(cell, r1, g1, b1, r2, g2, b2) {
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var on = (Math.floor(x / cell) + Math.floor(y / cell)) % 2 === 0
        this.setPixel(x, y, on ? r1 : r2, on ? g1 : g2, on ? b1 : b2)
      }
    }
  }
  this.fillNoise = function(rand) {
    var r = (typeof rand === 'function') ? rand : Math.random
    for (var i = 0; i < this.data.length; i += 4) {
      this.data[i] = r() * 255; this.data[i+1] = r() * 255
      this.data[i+2] = r() * 255; this.data[i+3] = 255
    }
  }
  this.toPNG = function() {
    if (IS_NODE) {
      var raw = Buffer.alloc(w * h * 3 + h)
      for (var y = 0; y < h; y++) {
        raw[y * (w * 3 + 1)] = 0
        for (var x = 0; x < w; x++) {
          var si = (y * w + x) * 4, di = y * (w * 3 + 1) + 1 + x * 3
          raw[di] = this.data[si]; raw[di + 1] = this.data[si + 1]; raw[di + 2] = this.data[si + 2]
        }
      }
      // PNG with stored (uncompressed) deflate — no zlib dependency
      function adler32(buf) {
        var a = 1, b = 0
        for (var i = 0; i < buf.length; i++) { a = (a + buf[i]) % 65521; b = (b + a) % 65521 }
        return ((b << 16) | a) >>> 0
      }
      function crc32(buf) {
        var c = 0xFFFFFFFF
        for (var i = 0; i < buf.length; i++) {
          c ^= buf[i]
          for (var j = 0; j < 8; j++) c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0)
        }
        return (c ^ 0xFFFFFFFF) >>> 0
      }
      function chunk(type, data) {
        var len = data ? data.length : 0
        var hdr = Buffer.alloc(4)
        hdr.writeUInt32BE(len)
        var t = Buffer.from(type, 'ascii')
        var d = data || Buffer.alloc(0)
        var crc = Buffer.alloc(4)
        crc.writeUInt32BE(crc32(Buffer.concat([t, d])))
        return Buffer.concat([hdr, t, d, crc])
      }
      // Stored deflate block (no compression) — zlib wrapper
      var blockLen = raw.length
      var zlibHdr = Buffer.from([0x78, 0x01])
      var storedHdr = Buffer.alloc(5)
      storedHdr[0] = 0x01 // BFINAL=1, BTYPE=00
      storedHdr.writeUInt16LE(blockLen & 0xFFFF, 1)
      storedHdr.writeUInt16LE((~blockLen) & 0xFFFF, 3)
      var adler = Buffer.alloc(4)
      adler.writeUInt32BE(adler32(raw))
      var deflated = Buffer.concat([zlibHdr, storedHdr, raw, adler])

      var sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
      var ihdr = Buffer.alloc(13)
      ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4)
      ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0
      return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', deflated), chunk('IEND')])
    }
    return null
  }
  this.toDataURL = function() {
    if (IS_BROWSER) {
      var c = document.createElement('canvas')
      c.width = w; c.height = h
      var ctx = c.getContext('2d')
      var id = ctx.createImageData(w, h)
      for (var i = 0; i < this.data.length; i++) id.data[i] = this.data[i]
      ctx.putImageData(id, 0, 0)
      return c.toDataURL('image/png')
    }
    return null
  }
  this.toBlob = function() {
    var png = this.toPNG()
    if (png) return IS_NODE ? png : new Blob([png], { type: 'image/png' })
    var url = this.toDataURL()
    if (url) {
      var bin = atob(url.split(',')[1]), len = bin.length
      var buf = new Uint8Array(len)
      for (var i = 0; i < len; i++) buf[i] = bin.charCodeAt(i)
      return new Blob([buf], { type: 'image/png' })
    }
    return null
  }
  var d = this.data
}

// ─── Audio Generators ─────────────────────────────────────────────
var AUDIO_GENERATORS = {
  tone: function(sr, p) {
    var freq = p.freq || 440, dur = p.dur || 0.5, amp = p.amp || 0.4
    var len = Math.floor(sr * dur), out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr, env = Math.min(1, t * 40) * Math.max(0, 1 - t / dur)
      out[i] = Math.sin(2 * Math.PI * freq * t) * amp * env
    }
    return out
  },
  noise: function(sr, p) {
    var dur = p.dur || 1, amp = p.amp || 0.3
    var len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(12345, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1103515245 + 12345) & 0x7FFFFFFF
      out[i] = ((state / 0x7FFFFFFF) * 2 - 1) * amp * Math.max(0, 1 - i / len)
    }
    return out
  },
  fm: function(sr, p) {
    var cf = p.cf || 440, mf = p.mf || 220, mi = p.mi || 2, dur = p.dur || 1, amp = p.amp || 0.4
    var len = Math.floor(sr * dur), out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr, env = Math.min(1, t * 50) * Math.max(0, 1 - t / dur)
      out[i] = Math.sin(2 * Math.PI * cf * t + Math.sin(2 * Math.PI * mf * t) * mi) * amp * env
    }
    return out
  },
  catMeow: function(sr) {
    var dur = 0.6, len = Math.floor(sr * dur), out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr, env = Math.min(1, t * 80) * Math.max(0, 1 - t / dur)
      var freq = 500 + t * 500, mod = Math.sin(2 * Math.PI * freq * t + Math.sin(2 * Math.PI * 4 * t) * 3)
      out[i] = (mod * 0.4 + Math.sin(2 * Math.PI * (freq * 1.5) * t) * 0.3) * env
    }
    return out
  },
  explosion: function(sr, p) {
    var dur = 1.5, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(98765, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      var t = i / sr, noise = (state / 0x7FFFFFFF) * 2 - 1
      var rumble = Math.sin(2 * Math.PI * 40 * t * Math.max(0, 1 - t * 0.5))
      var env = Math.exp(-t * 6) * (1 + 5 * Math.exp(-t * 20))
      out[i] = (noise * 0.3 + rumble * 0.7) * Math.min(env, 1)
    }
    return out
  },
  birdChirp: function(sr) {
    var dur = 0.3, len = Math.floor(sr * dur), out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr, env = Math.min(1, t * 100) * Math.max(0, 1 - t / dur)
      out[i] = Math.sin(2 * Math.PI * (2000 + Math.sin(2 * Math.PI * 30 * t) * 800) * t) * 0.3 * env
    }
    return out
  },
  rain: function(sr, p) {
    var dur = 2, len = Math.floor(sr * dur), out = new Float32Array(len)
    var s1 = _seedState(12345, p && p._seed), s2 = _seedState(67890, p && p._seed)
    for (var i = 0; i < len; i++) {
      s1 = (s1 * 1103515245 + 12345) & 0x7FFFFFFF
      s2 = (s2 * 1103515245 + 54321) & 0x7FFFFFFF
      var mod = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * (i / sr))
      out[i] = ((s1 / 0x7FFFFFFF) * 2 - 1) * 0.7 * 0.15 * mod
    }
    return out
  },
  wind: function(sr, p) {
    var dur = 3, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(98765, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1103515245 + 12345) & 0x7FFFFFFF
      var t = i / sr, noise = (state / 0x7FFFFFFF) * 2 - 1
      var mod = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.5 * t))
      var loFreq = Math.sin(2 * Math.PI * 80 * t) * 0.5 + 0.5
      out[i] = noise * loFreq * 0.2 * mod
    }
    return out
  },
  footsteps: function(sr, p) {
    var dur = 0.15, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(11111, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      out[i] = ((state / 0x7FFFFFFF) * 2 - 1) * 0.3 * Math.exp(-(i / sr) * 30)
    }
    return out
  },
  laser: function(sr) {
    var dur = 0.3, len = Math.floor(sr * dur), out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr, env = Math.max(0, 1 - t / dur)
      var freq = 200 + (800 - 200) * (t / dur)
      out[i] = Math.sin(2 * Math.PI * freq * t) * 0.35 * env
    }
    return out
  },
  bell: function(sr) {
    var dur = 1.2, len = Math.floor(sr * dur), out = new Float32Array(len)
    var freqs = [440, 880, 1320, 1760], amps = [1, 0.6, 0.3, 0.15]
    for (var i = 0; i < len; i++) {
      var t = i / sr; out[i] = 0
      for (var h = 0; h < freqs.length; h++) {
        out[i] += amps[h] * Math.sin(2 * Math.PI * freqs[h] * t) * Math.exp(-t * (2 + h))
      }
      out[i] *= 0.3
    }
    return out
  },
  kick: function(sr, p) {
    var dur = 0.25, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(33333, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      var t = i / sr, env = Math.exp(-t * 15)
      var sub = Math.sin(2 * Math.PI * (60 - t * 100) * t)
      out[i] = (sub * 0.7 + ((state / 0x7FFFFFFF) * 2 - 1) * 0.3) * env * 0.5
    }
    return out
  },
  snare: function(sr, p) {
    var dur = 0.15, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(44444, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      var t = i / sr, env = Math.exp(-t * 20)
      var noise = (state / 0x7FFFFFFF) * 2 - 1
      var tone = Math.sin(2 * Math.PI * 200 * t)
      out[i] = (noise * 0.5 + tone * 0.5) * env * 0.45
    }
    return out
  },
  clap: function(sr, p) {
    var dur = 0.08, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(55555, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      out[i] = ((state / 0x7FFFFFFF) * 2 - 1) * 0.35 * Math.max(0, 1 - (i / sr) / dur)
    }
    return out
  },
  crash: function(sr, p) {
    var dur = 0.8, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(66666, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1103515245 + 12345) & 0x7FFFFFFF
      var t = i / sr, env = Math.exp(-t * 4) * Math.max(0, 1 - t / dur)
      out[i] = ((state / 0x7FFFFFFF) * 2 - 1) * 0.35 * env * (0.5 + 0.5 * Math.sin(2 * Math.PI * 300 * t))
    }
    return out
  },
  water: function(sr, p) {
    var dur = 1.0, len = Math.floor(sr * dur), out = new Float32Array(len)
    var state = _seedState(77777, p && p._seed)
    for (var i = 0; i < len; i++) {
      state = (state * 1103515245 + 12345) & 0x7FFFFFFF
      var t = i / sr, env = Math.max(0, 1 - t / dur)
      var bubble = Math.sin(2 * Math.PI * (200 + Math.sin(t * 20) * 100) * t)
      out[i] = (bubble * 0.3 + ((state / 0x7FFFFFFF) * 2 - 1) * 0.15) * env * 0.4
    }
    return out
  },
  click: function(sr) {
    var dur = 0.02, len = Math.floor(sr * dur), out = new Float32Array(len)
    for (var i = 0; i < len; i++) out[i] = Math.sin(2 * Math.PI * 1000 * (i / sr)) * 0.3 * (1 - i / len)
    return out
  }
}

// ─── Text → Image Parser (renders into FrameBuffer) ─────────────
function parseImagePrompt(text, fb, rand) {
  var rnd = (typeof rand === 'function') ? rand : Math.random
  var lower = text.toLowerCase()
  var w = fb.width, h = fb.height, cx = w/2, cy = h/2
  var colors = { red:[255,68,68], blue:[68,136,255], green:[68,255,136], yellow:[255,255,68],
    orange:[255,136,68], purple:[136,68,255], pink:[255,68,255], cyan:[68,255,255],
    white:[255,255,255], black:[0,0,0], gray:[136,136,136], brown:[136,68,34] }
  var fg = [102, 204, 255], bg = [10, 10, 16]
  for (var c in colors) {
    if (lower.indexOf(c) >= 0) {
      if (lower.indexOf('background') >= 0 || lower.indexOf('bg ') >= 0 || lower.indexOf('dark ') >= 0) bg = colors[c]
      else fg = colors[c]
    }
  }

  fb.clear(bg[0], bg[1], bg[2])
  var drawn = false

  if (/noise|static|snow/i.test(lower)) { fb.fillNoise(rnd); drawn = true }

  if (/checker|chess|grid|pixel/i.test(lower)) {
    fb.fillCheckerboard(32, fg[0], fg[1], fg[2], bg[0], bg[1], bg[2]); drawn = true
  }

  if (/gradient|fade|ombre/i.test(lower)) {
    if (/radial/i.test(lower)) {
      var rr = Math.min(w, h) * 0.5
      for (var py = 0; py < h; py++) for (var px = 0; px < w; px++) {
        var dist = Math.sqrt((px - cx) * (px - cx) + (py - cy) * (py - cy)) / rr
        if (dist <= 1) {
          fb.setPixel(px, py, fg[0] + (bg[0] - fg[0]) * dist, fg[1] + (bg[1] - fg[1]) * dist, fg[2] + (bg[2] - fg[2]) * dist)
        }
      }
    } else {
      fb.fillGradientH(fg[0], fg[1], fg[2], bg[0], bg[1], bg[2])
    }
    drawn = true
  }

  if (/circle|ball|orb|round|dotted|polka/i.test(lower)) {
    var r = Math.min(w, h) * 0.35
    fb.fillCircle(cx, cy, r, fg[0], fg[1], fg[2])
    if (/polka|dotted/i.test(lower)) {
      for (var pi = 0; pi < 40; pi++) {
        fb.fillCircle(rnd() * w, rnd() * h, 2 + rnd() * 5,
          [255,68,136][pi%3], [68,255,136][pi%3], [68,136,255][pi%3])
      }
    }
    drawn = true
  }

  if (/square|rect|box|block/i.test(lower) && !drawn) {
    fb.fillRect(w*0.2, h*0.2, w*0.6, h*0.6, fg[0], fg[1], fg[2])
    drawn = true
  }

  if (/triangle|pyramid|delta|cone/i.test(lower) && !drawn) {
    fb.fillTriangle(cx, h*0.15, w*0.85, h*0.85, w*0.15, h*0.85, fg[0], fg[1], fg[2])
    drawn = true
  }

  if (/line|stripe|striped|bar|barcode|rainbow/i.test(lower)) {
    var stripeColors = [[255,68,136],[68,255,136],[68,136,255],[255,136,68],[255,255,255],[255,68,255],[68,255,255]]
    var sw = w / 20
    for (var si = 0; si < 20; si++) {
      var sc = stripeColors[si % stripeColors.length]
      fb.fillRect(si * sw, 0, sw, h, sc[0], sc[1], sc[2])
    }
    drawn = true
  }

  if (/spiral|swirl/i.test(lower)) {
    for (var si2 = 0; si2 < 720; si2++) {
      var angle = si2 * 0.05, r2 = si2 * 0.4
      var px2 = Math.round(cx + Math.cos(angle) * r2), py2 = Math.round(cy + Math.sin(angle) * r2)
      fb.setPixel(px2, py2, fg[0], fg[1], fg[2])
    }
    drawn = true
  }

  if (/mandala|sunburst|sun|flower|radial/i.test(lower)) {
    for (var ri = 0; ri < 12; ri++) {
      var angle3 = (ri / 12) * Math.PI * 2
      var r3 = w * 0.15
      for (var aoff = -0.1; aoff <= 0.1; aoff += 0.005) {
        for (var roff = 0; roff < r3; roff++) {
          var ppx = Math.round(cx + Math.cos(angle3 + aoff) * roff)
          var ppy = Math.round(cy + Math.sin(angle3 + aoff) * roff)
          fb.setPixel(ppx, ppy, fg[0], fg[1], fg[2])
        }
      }
    }
    drawn = true
  }

  if (/star/i.test(lower) && !drawn && !/cat|house|car|face|tree|person|flower|mount|ocean|city|underwater/i.test(lower)) {
    var spikes = 5, outerR = Math.min(w, h) * 0.35, innerR = outerR * 0.4
    var points = []
    for (var si3 = 0; si3 < spikes * 2; si3++) {
      var r4 = si3 % 2 === 0 ? outerR : innerR
      var a4 = (si3 * Math.PI / spikes) - Math.PI / 2
      points.push({ x: Math.round(cx + Math.cos(a4) * r4), y: Math.round(cy + Math.sin(a4) * r4) })
    }
    var triGroups = [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 6], [0, 6, 7], [0, 7, 8], [0, 8, 9]]
    for (var ti = 0; ti < triGroups.length; ti++) {
      var g = triGroups[ti]
      fb.fillTriangle(points[g[0]].x, points[g[0]].y, points[g[1]].x, points[g[1]].y, points[g[2]].x, points[g[2]].y, fg[0], fg[1], fg[2])
    }
    drawn = true
  }

  // ─── Multi-Object Compositions ─────────────────────────────────
  if (/cat|kitten/i.test(lower)) {
    drawn = true
    var catX = cx, catY = cy, catS = Math.min(w, h) * 0.2
    fb.clear(30, 30, 50)
    fb.fillRect(0, h-40, w, 40, 34, 68, 34)
    var cFur = [200, 150, 100], cEar = [180, 120, 80], cEye = [68, 204, 255]
    // Body
    fb.fillCircle(catX, catY + catS * 0.3, catS * 0.7, cFur[0], cFur[1], cFur[2])
    // Head
    fb.fillCircle(catX, catY - catS * 0.1, catS * 0.5, cFur[0], cFur[1], cFur[2])
    // Ears (triangles)
    fb.fillTriangle(catX - catS * 0.3, catY - catS * 0.4, catX - catS * 0.1, catY - catS * 0.6, catX, catY - catS * 0.3, cEar[0], cEar[1], cEar[2])
    fb.fillTriangle(catX + catS * 0.3, catY - catS * 0.4, catX + catS * 0.1, catY - catS * 0.6, catX, catY - catS * 0.3, cEar[0], cEar[1], cEar[2])
    // Eyes
    fb.fillCircle(catX - catS * 0.15, catY - catS * 0.15, catS * 0.08, cEye[0], cEye[1], cEye[2])
    fb.fillCircle(catX + catS * 0.15, catY - catS * 0.15, catS * 0.08, cEye[0], cEye[1], cEye[2])
    // Nose
    fb.fillCircle(catX, catY - catS * 0.05, catS * 0.04, 255, 150, 150)
    // Whiskers
    for (var wi = -1; wi <= 1; wi += 2) {
      for (var wj = 0; wj < 3; wj++) {
        fb.drawLine(catX + wi * catS * 0.1, catY - catS * 0.05 + wj * catS * 0.06, catX + wi * catS * 0.4, catY + wj * catS * 0.04, 200, 200, 200)
      }
    }
    // Tail
    for (var ti = 0; ti < 40; ti++) {
      var tt = ti / 40
      fb.setPixel(Math.round(catX - catS * 0.7 + Math.cos(tt * Math.PI) * catS * 0.5), Math.round(catY + catS * 0.3 - tt * catS * 0.8), cFur[0], cFur[1], cFur[2])
    }
    // Balls
    if (/ball/i.test(lower)) {
      var ballColors = [[255, 68, 68], [68, 255, 68], [68, 68, 255], [255, 255, 68], [255, 68, 255]]
      for (var bi = 0; bi < 5; bi++) {
        var bx = cx + (bi - 2) * catS * 0.35, by = cy + catS * 0.6 + Math.sin(bi) * catS * 0.2
        fb.fillCircle(bx, by, catS * 0.1, ballColors[bi][0], ballColors[bi][1], ballColors[bi][2])
      }
    }
  }

  if (/house|home|cottage/i.test(lower) && !/cat/i.test(lower)) {
    drawn = true
    fb.clear(60, 80, 120)
    fb.fillRect(0, h-30, w, 30, 34, 68, 34)
    // Main body
    var hw = w * 0.35, hh = h * 0.3, hx = cx - hw/2, hy = cy + 10
    fb.fillRect(hx, hy, hw, hh, 180, 150, 100)
    // Roof
    fb.fillTriangle(cx - hw/2 - 15, hy, cx + hw/2 + 15, hy, cx, hy - hh * 0.6, 180, 80, 40)
    // Door
    fb.fillRect(cx - 10, hy + hh - 45, 20, 45, 100, 60, 30)
    // Windows
    fb.fillRect(hx + 10, hy + 15, 30, 25, 200, 220, 255)
    fb.fillRect(hx + hw - 40, hy + 15, 30, 25, 200, 220, 255)
    // Window crosses
    fb.drawLine(hx + 10 + 15, hy + 15, hx + 10 + 15, hy + 40, 100, 100, 120)
    fb.drawLine(hx + hw - 40 + 15, hy + 15, hx + hw - 40 + 15, hy + 40, 100, 100, 120)
    // Chimney
    fb.fillRect(cx + hw/2 - 10, hy - hh * 0.4, 15, hh * 0.25, 120, 80, 50)
  }

  if (/car|vehicle|auto/i.test(lower) && !/house|cat/i.test(lower)) {
    drawn = true
    fb.clear(50, 50, 70)
    fb.fillRect(0, h-20, w, 20, 60, 60, 60)
    var cw = w * 0.45, ch = h * 0.18, cy2 = cy + 20
    fb.fillRect(cx - cw/2, cy2, cw, ch, 200, 50, 50)
    fb.fillRect(cx - cw/2 + 8, cy2 - ch * 0.4, cw - 16, ch * 0.4, 150, 200, 255)
    fb.fillCircle(cx - cw/3, cy2 + ch, 12, 30, 30, 30)
    fb.fillCircle(cx + cw/3, cy2 + ch, 12, 30, 30, 30)
    fb.fillCircle(cx - cw/3, cy2 + ch, 6, 60, 60, 60)
    fb.fillCircle(cx + cw/3, cy2 + ch, 6, 60, 60, 60)
  }

  if (/face|portrait|person|human/i.test(lower) && !/cat|house|car/i.test(lower)) {
    drawn = true
    fb.clear(60, 40, 70)
    var fs = Math.min(w, h) * 0.3
    fb.fillCircle(cx, cy, fs, 220, 180, 150)
    fb.fillTriangle(cx - fs * 0.1, cy - fs * 0.2, cx + fs * 0.1, cy - fs * 0.2, cx, cy + fs * 0.3, 200, 150, 120)
    fb.fillCircle(cx - fs * 0.25, cy - fs * 0.1, fs * 0.06, 50, 50, 50)
    fb.fillCircle(cx + fs * 0.25, cy - fs * 0.1, fs * 0.06, 50, 50, 50)
    fb.fillCircle(cx - fs * 0.25, cy - fs * 0.1, fs * 0.03, 255, 255, 255)
    fb.fillCircle(cx + fs * 0.25, cy - fs * 0.1, fs * 0.03, 255, 255, 255)
    fb.fillCircle(cx, cy + fs * 0.1, fs * 0.04, 200, 100, 100)
    // Mouth
    for (var mi = -fs * 0.2; mi <= fs * 0.2; mi++) {
      fb.setPixel(cx + mi, cy + fs * 0.25 + Math.abs(mi) * 0.3, 100, 50, 50)
    }
    // Body
    fb.fillRect(cx - fs * 0.4, cy + fs * 0.4, fs * 0.8, fs * 0.6, 60, 60, 120)
    fb.drawLine(cx + fs * 0.4, cy + fs * 0.5, cx + fs * 0.8, cy + fs * 0.9, 60, 60, 120)
    fb.drawLine(cx - fs * 0.4, cy + fs * 0.5, cx - fs * 0.8, cy + fs * 0.9, 60, 60, 120)
    fb.drawLine(cx, cy + fs, cx - fs * 0.2, cy + fs * 1.3, 60, 60, 120)
    fb.drawLine(cx, cy + fs, cx + fs * 0.2, cy + fs * 1.3, 60, 60, 120)
  }

  if (/tree|forest|jungle|woods/i.test(lower) && !/cat|house|car|face/i.test(lower)) {
    drawn = true
    fb.clear(30, 60, 40)
    fb.fillRect(0, h-20, w, 20, 34, 68, 34)
    var treeCount = 3 + Math.floor(rnd() * 3)
    for (var tri = 0; tri < treeCount; tri++) {
      var tx = (tri + 1) * w / (treeCount + 1), ts = 20 + rnd() * 30
      fb.fillRect(tx - 4, cy + 10, 8, h * 0.4, 80, 50, 30)
      fb.fillTriangle(tx - ts, cy + 20, tx + ts, cy + 20, tx, cy - ts * 0.8, 30 + rnd()*30, 100 + rnd()*50, 30 + rnd()*30)
      fb.fillTriangle(tx - ts * 0.8, cy, tx + ts * 0.8, cy, tx, cy - ts * 1.2, 30 + rnd()*30, 120 + rnd()*50, 30 + rnd()*30)
    }
  }

  if (/flower|garden|rose|daisy|tulip/i.test(lower) && !/cat|house|car|face|tree/i.test(lower)) {
    drawn = true
    fb.clear(60, 80, 40)
    fb.fillRect(0, h-20, w, 20, 34, 68, 34)
    for (var fi = 0; fi < 7; fi++) {
      var fx = 30 + fi * (w - 60) / 6, fy = cy + 20 + Math.sin(fi) * 20
      // Stem
      fb.drawLine(fx, fy, fx, fy + 80, 50, 150, 50)
      // Petals
      var fc = fi % 3 === 0 ? [255, 50, 50] : fi % 3 === 1 ? [255, 150, 50] : [255, 255, 50]
      for (var p = 0; p < 5; p++) {
        var pa = (p / 5) * Math.PI * 2, pr = 10
        fb.fillCircle(fx + Math.cos(pa) * pr, fy + Math.sin(pa) * pr, 5, fc[0], fc[1], fc[2])
      }
      fb.fillCircle(fx, fy, 4, 255, 255, 100)
    }
  }

  if (/mount(ain)?|landscape|valley|hill|peak|sunset|horizon/i.test(lower) && !/cat|house|car|face|tree|flower|person/i.test(lower)) {
    drawn = true
    fb.clear(30, 50, 80)
    fb.fillGradientV(60, 100, 180, 200, 150, 100)
    // Sun
    fb.fillCircle(w * 0.7, h * 0.15, 30, 255, 200, 50)
    fb.fillCircle(w * 0.7, h * 0.15, 35, 255, 220, 100, 0.3)
    // Mountains
    var peaks = [[0.1, 0.5], [0.25, 0.35], [0.4, 0.2], [0.55, 0.4], [0.7, 0.25], [0.85, 0.45], [1.0, 0.5]]
    for (var mi = 0; mi < peaks.length - 1; mi++) {
      var x1 = peaks[mi][0] * w, y1 = peaks[mi][1] * h
      var x2 = peaks[mi + 1][0] * w, y2 = peaks[mi + 1][1] * h
      fb.fillTriangle(x1, h, x2, h, (x1 + x2) / 2, y1 < y2 ? y1 : y2, 60 + mi * 10, 40 + mi * 8, 80 + mi * 5)
    }
    // Snow caps
    for (var mi2 = 0; mi2 < peaks.length; mi2++) {
      if (peaks[mi2][1] < 0.35) {
        fb.fillCircle(peaks[mi2][0] * w, peaks[mi2][1] * h, 8, 255, 255, 255)
      }
    }
    // Ground
    fb.fillRect(0, h * 0.5, w, h * 0.5, 40, 80, 40)
  }

  if (/ocean|sea|underwater|marine|beach|coast|wave|water/i.test(lower) && !/cat|house|car|face|tree|flower|person|mount/i.test(lower)) {
    drawn = true
    fb.clear(20, 60, 120)
    fb.fillGradientV(20, 60, 120, 10, 40, 80)
    // Waves
    for (var wvi = 0; wvi < 5; wvi++) {
      for (var px = 0; px < w; px++) {
        var wy = h * 0.7 + wvi * 30 + Math.sin((px / w) * Math.PI * 6 + wvi) * 10
        fb.setPixel(px, Math.round(wy), 40, 100 + wvi * 20, 160)
      }
    }
    // Fish
    for (var fi2 = 0; fi2 < 4; fi2++) {
      var fx = w * (0.2 + fi2 * 0.2), fy = h * (0.3 + fi2 * 0.1)
      fb.fillCircle(fx, fy, 6, 255, 200 - fi2 * 30, 100)
      fb.fillTriangle(fx + 6, fy - 2, fx + 6, fy + 2, fx + 10, fy, 255, 200 - fi2 * 30, 100)
      fb.fillCircle(fx + 3, fy - 1, 1.5, 255, 255, 255)
    }
    // Bubbles
    for (var bi2 = 0; bi2 < 8; bi2++) {
      fb.fillCircle(w * rnd(), h * (0.2 + rnd() * 0.5), 2 + rnd() * 3, 150, 200, 255, 0.4)
    }
    // Sand
    fb.fillRect(0, h - 30, w, 30, 200, 180, 120)
  }

  if (/city|urban|skyline|building|downtown|street|neon|cyber/i.test(lower) && !/cat|house|car|face|tree|flower|person|mount|ocean/i.test(lower)) {
    drawn = true
    fb.clear(20, 15, 35)
    fb.fillGradientV(30, 20, 50, 80, 60, 120)
    // Stars
    for (var sti = 0; sti < 30; sti++) {
      var sx = rnd() * w, sy = rnd() * h * 0.3
      fb.setPixel(sx, sy, 255, 255, 200)
    }
    // Buildings
    for (var bi3 = 0; bi3 < 10; bi3++) {
      var bw = 20 + rnd() * 35, bh = 40 + rnd() * 120
      var bx = bi3 * (w / 10), by = h * 0.7 - bh
      fb.fillRect(bx, by, bw, bh, 30 + rnd() * 40, 30 + rnd() * 40, 50 + rnd() * 30)
      // Windows
      for (var wy2 = by + 5; wy2 < by + bh - 5; wy2 += 12) {
        for (var wx = bx + 4; wx < bx + bw - 4; wx += 10) {
          if (rnd() > 0.3) {
            fb.fillRect(wx, wy2, 5, 6, 255, 200 + rnd() * 55, 50 + rnd() * 50)
          }
        }
      }
    }
    // Moon
    fb.fillCircle(w * 0.8, h * 0.1, 15, 220, 220, 200)
  }

  if (/snow|winter|ice|frost|blizzard|frozen|snowman/i.test(lower) && !/cat|house|car|face|tree|flower|person|mount|ocean|city/i.test(lower)) {
    drawn = true
    fb.clear(180, 200, 220)
    // Snow ground
    fb.fillRect(0, h * 0.7, w, h * 0.3, 220, 230, 240)
    // Snowman
    fb.fillCircle(w * 0.3, h * 0.55, 25, 240, 245, 250)
    fb.fillCircle(w * 0.3, h * 0.42, 18, 245, 248, 252)
    fb.fillCircle(w * 0.3, h * 0.34, 13, 250, 250, 255)
    // Eyes
    fb.fillCircle(w * 0.27, h * 0.32, 2, 30, 30, 30)
    fb.fillCircle(w * 0.33, h * 0.32, 2, 30, 30, 30)
    // Carrot nose
    fb.fillTriangle(w * 0.3, h * 0.35, w * 0.33, h * 0.34, w * 0.3, h * 0.33, 255, 150, 50)
    // Scarf
    fb.fillRect(w * 0.28, h * 0.38, w * 0.05, 4, 200, 50, 50)
    // Snowflakes
    for (var sfi = 0; sfi < 25; sfi++) {
      var sfx = (sfi * 31 + 7) % w, sfy = (sfi * 17 + 13) % h
      fb.setPixel(sfx, sfy, 255, 255, 255)
    }
  }

  if (/\btext\b|hello|title|label|word|quote|message/i.test(lower) || !drawn) {
    fb.clear(10, 10, 26)
    fb.fillGradientH(10, 10, 42, 26, 26, 68)
    fb.fillRect(0, h-40, w, 40, fg[0], fg[1], fg[2])
  }

  return fb
}

// ─── Cinematic Audio Presets ──────────────────────────────────────
AUDIO_GENERATORS.suspense = function(sr) {
  var dur = 3, len = Math.floor(sr * dur), out = new Float32Array(len)
  for (var i = 0; i < len; i++) {
    var t = i / sr, env = Math.max(0, 1 - t / dur)
    var drone = Math.sin(2 * Math.PI * 55 * t) * 0.3
    var beat = Math.sin(2 * Math.PI * (110 + Math.sin(t * 2) * 20) * t) * 0.2
    var noise = (Math.sin(2 * Math.PI * 200 * t)) * Math.sin(t * 0.5) * 0.1
    out[i] = (drone + beat + noise) * env
  }
  return out
}
AUDIO_GENERATORS.happy = function(sr) {
  var dur = 2, len = Math.floor(sr * dur), out = new Float32Array(len)
  for (var i = 0; i < len; i++) {
    var t = i / sr, env = Math.max(0, 1 - t / dur)
    var mel = Math.sin(2 * Math.PI * 523 * t) * 0.25 + Math.sin(2 * Math.PI * 659 * t) * 0.2 + Math.sin(2 * Math.PI * 784 * t) * 0.2
    var rhythm = Math.sin(2 * Math.PI * 130 * t) * 0.15 * Math.max(0, Math.sin(2 * Math.PI * 4 * t))
    out[i] = (mel + rhythm) * env
  }
  return out
}
AUDIO_GENERATORS.sad = function(sr) {
  var dur = 3, len = Math.floor(sr * dur), out = new Float32Array(len)
  for (var i = 0; i < len; i++) {
    var t = i / sr, env = Math.max(0, 1 - t / dur)
    var cello = Math.sin(2 * Math.PI * 130 * t) * 0.3
    var vibrato = Math.sin(2 * Math.PI * (196 + Math.sin(t * 3) * 5) * t) * 0.2
    var pad = Math.sin(2 * Math.PI * 65 * t) * 0.15
    out[i] = (cello + vibrato + pad) * env
  }
  return out
}
AUDIO_GENERATORS.epic = function(sr) {
  var dur = 4, len = Math.floor(sr * dur), out = new Float32Array(len)
  for (var i = 0; i < len; i++) {
    var t = i / sr, env = Math.max(0, 1 - t / dur)
    var bass = Math.sin(2 * Math.PI * 55 * t) * 0.35
    var brass = Math.sin(2 * Math.PI * 220 * t) * 0.25 + Math.sin(2 * Math.PI * 330 * t) * 0.15
    var rise = Math.sin(2 * Math.PI * (100 + t * 200) * t) * 0.15
    var perc = Math.sin(2 * Math.PI * 80 * t) * 0.2 * Math.max(0, Math.sin(2 * Math.PI * 2 * t))
    out[i] = (bass + brass + rise + perc) * env
  }
  return out
}
AUDIO_GENERATORS.ambient = function(sr, p) {
  var dur = 4, len = Math.floor(sr * dur), out = new Float32Array(len)
  var state = _seedState(99999, p && p._seed)
  for (var i = 0; i < len; i++) {
    state = (state * 1103515245 + 12345) & 0x7FFFFFFF
    var t = i / sr, env = Math.max(0, 1 - t / dur)
    var pad = Math.sin(2 * Math.PI * 100 * t) * 0.2 + Math.sin(2 * Math.PI * 150 * t) * 0.15
    var noise = ((state / 0x7FFFFFFF) * 2 - 1) * 0.03
    var sweep = Math.sin(2 * Math.PI * (50 + t * 30) * t) * 0.1
    out[i] = (pad + noise + sweep) * env
  }
  return out
}

// ─── Text → Audio Parser ─────────────────────────────────────────
function parseAudioPrompt(text) {
  var lower = text.toLowerCase()
  if (/meow|cat|kitten/i.test(lower)) return { name: 'catMeow' }
  if (/explosion|boom|blast|bang|gun|shoot|bomb/i.test(lower)) return { name: 'explosion' }
  if (/bird|chirp|tweet|sing|sparrow/i.test(lower)) return { name: 'birdChirp' }
  if (/rain|storm|drizzle|pour|thunder|downpour/i.test(lower)) return { name: 'rain' }
  if (/wind|breeze|gust|blow|howl/i.test(lower)) return { name: 'wind' }
  if (/footstep|walk|step|stomp|run|march/i.test(lower)) return { name: 'footsteps' }
  if (/laser|zap|blaster|phaser/i.test(lower)) return { name: 'laser' }
  if (/bell|chime|ding|tinkle/i.test(lower)) return { name: 'bell' }
  if (/kick|drum|thud|bass|808/i.test(lower)) return { name: 'kick' }
  if (/snare|rim|tap|clicky/i.test(lower)) return { name: 'snare' }
  if (/clap|hands/i.test(lower)) return { name: 'clap' }
  if (/crash|splash|cymbal|hi.?hat/i.test(lower)) return { name: 'crash' }
  if (/water|bubble|drip|splash|underwater/i.test(lower)) return { name: 'water' }
  if (/click|pop|tick/i.test(lower)) return { name: 'click' }
  if (/tone|beep|alarm|buzz|siren/i.test(lower)) return { name: 'tone', params: { freq: parseFloat(text.match(/(\d+)\s*hz/i)?.[1]) || 440, dur: 0.5 } }
  if (/noise|static|hiss|white/i.test(lower)) return { name: 'noise', params: { dur: 1 } }
  if (/fm|synth|wobble|robot/i.test(lower)) return { name: 'fm', params: { cf: parseFloat(text.match(/(\d+)\s*hz/i)?.[1]) || 440, mf: 220, mi: 2, dur: 1 } }
  if (/hum|drone|engine|motor/i.test(lower)) return { name: 'tone', params: { freq: parseFloat(text.match(/(\d+)\s*hz/i)?.[1]) || 60, dur: 2 } }
  if (/suspense|tense|thriller|creepy/i.test(lower)) return { name: 'suspense' }
  if (/happy|upbeat|cheerful|joy|bright/i.test(lower)) return { name: 'happy' }
  if (/sad|melancholy|gloomy|dark|depress/i.test(lower)) return { name: 'sad' }
  if (/epic|heroic|triumph|grand|victory/i.test(lower)) return { name: 'epic' }
  if (/ambient|calm|peaceful|float|dream/i.test(lower)) return { name: 'ambient' }
  return { name: 'catMeow' }
}

// ─── Text → Video Parser — Multi-Scene Storyboard ────────────────
function parseVideoPrompt(text) {
  var lower = text.toLowerCase()
  var scenes = [], duration = 3, fps = 15

  // Ad / Sponsor commercial
  if (/ad|sponsor|commercial|promo|advert/i.test(lower)) {
    fps = 15; duration = 5
    var brand = text.match(/cartoon|site|app|fun|play/i) ? 'CartoonFun.com' : 'VENGIANCE'
    var tagline = text.match(/kids|family|fun|game/i) ? 'Unleash Your Imagination!' : 'Create Anything.'
    scenes.push({ type: 'textSlide', text: brand, bg: [20,30,60], fg: [102,204,255], dur: 1.5 })
    scenes.push({ type: 'textSlide', text: tagline, bg: [60,20,30], fg: [255,170,68], dur: 1.5 })
    scenes.push({ type: 'textSlide', text: '▶ Visit Now!', bg: [20,60,30], fg: [68,255,136], dur: 2.0 })
    return { scenes: scenes, duration: duration, fps: fps }
  }

  // UGC / Review / Testimonial
  if (/ugc|review|testimonial|unboxing|reaction/i.test(lower)) {
    fps = 15; duration = 4
    scenes.push({ type: 'textSlide', text: '★★★★★', bg: [40,20,20], fg: [255,200,50], dur: 1.0 })
    scenes.push({ type: 'textSlide', text: '"Amazing!"', bg: [20,30,20], fg: [100,255,100], dur: 1.5 })
    scenes.push({ type: 'textSlide', text: '10/10 Would Recommend', bg: [20,20,40], fg: [100,200,255], dur: 1.5 })
    return { scenes: scenes, duration: duration, fps: fps }
  }

  // Movie / Trailer / Short film
  if (/movie|trailer|short|film|cinematic|scene/i.test(lower)) {
    fps = 15; duration = 6
    scenes.push({ type: 'textSlide', text: '★ COMING SOON ★', bg: [10,10,20], fg: [255,200,50], dur: 1.5 })
    scenes.push({ type: 'typewriter', text: 'In a world...', bg: [20,10,10], fg: [200,200,200], dur: 2.0 })
    scenes.push({ type: 'particles', dur: 1.5 })
    scenes.push({ type: 'textSlide', text: 'VENGIANCE', bg: [10,10,30], fg: [102,204,255], dur: 1.5 })
    return { scenes: scenes, duration: duration, fps: fps }
  }

  if (/bounce|ball/i.test(lower)) {
    duration = 3; fps = 15
    var trail = /trail|motion/i.test(lower)
    scenes.push({ type: 'bouncingBall', trail: trail, duration: duration })
  } else if (/wave|sine|oscillate/i.test(lower)) {
    duration = 3; fps = 15
    scenes.push({ type: 'wave', duration: duration })
  } else if (/particle|fire|sparkle|magic|star/i.test(lower)) {
    duration = 3; fps = 15
    scenes.push({ type: 'particles', duration: duration })
  } else if (/rainbow|color|cycle/i.test(lower)) {
    duration = 3; fps = 15
    scenes.push({ type: 'colorCycle', duration: duration })
  } else {
    duration = 3; fps = 15
    scenes.push({ type: 'bouncingBall', trail: false, duration: duration })
  }
  return { scenes: scenes, duration: duration, fps: fps }
}

function renderVideoFrame(fb, t, scene, w, h, totalDuration) {
  var cx = w / 2, cy = h / 2

  if (scene.type === 'textSlide') {
    var fade = Math.min(1, t * 4) * Math.min(1, (scene.dur - t) * 4)
    fb.clear(scene.bg[0] * (1 - fade * 0.3), scene.bg[1] * (1 - fade * 0.3), scene.bg[2] * (1 - fade * 0.3))
    var charsPerLine = Math.min(scene.text.length, 20)
    var fontSize = Math.min(24, Math.floor(w / charsPerLine))
    var textStr = scene.text
    // Render text as pixels (blocky bitmap)
    for (var ci = 0; ci < textStr.length && ci < 30; ci++) {
      var charX = cx - (textStr.length * 8) / 2 + ci * 9
      var charY = cy - 4
      for (var bi = 0; bi < 64; bi++) {
        var bx2 = charX + (bi % 8), by2 = charY + Math.floor(bi / 8)
        if (bx2 >= 0 && bx2 < w && by2 >= 0 && by2 < h) {
          fb.setPixel(bx2, by2, scene.fg[0], scene.fg[1], scene.fg[2])
        }
      }
    }
  } else if (scene.type === 'typewriter') {
    var progress = Math.min(t / scene.dur, 1)
    var visibleChars = Math.floor(progress * scene.text.length)
    var textStr = scene.text.substring(0, visibleChars)
    fb.clear(scene.bg[0], scene.bg[1], scene.bg[2])
    for (var ci2 = 0; ci2 < textStr.length && ci2 < 30; ci2++) {
      var charX2 = cx - (textStr.length * 8) / 2 + ci2 * 9
      for (var bi2 = 0; bi2 < 64; bi2++) {
        var bx3 = charX2 + (bi2 % 8), by3 = cy - 4 + Math.floor(bi2 / 8)
        if (bx3 >= 0 && bx3 < w && by3 >= 0 && by3 < h) fb.setPixel(bx3, by3, scene.fg[0], scene.fg[1], scene.fg[2])
      }
    }
  } else if (scene.type === 'bouncingBall') {
    var modX = (50 + 100 * t) % (w - 30) + 15
    var modY = (50 + 80 * t + 50 * Math.sin(t * 3)) % (h - 30) + 15
    if (!scene.trail) fb.clear(10, 10, 16)
    else { for (var i = 0; i < fb.data.length; i += 4) { fb.data[i] *= 0.85; fb.data[i+1] *= 0.85; fb.data[i+2] *= 0.85 } }
    fb.fillCircle(Math.round(modX), Math.round(modY), 15, 255, 102, 68)
    fb.fillCircle(Math.round((modX + 50) % w), Math.round((modY + 30) % h), 10, 68, 136, 255)
  } else if (scene.type === 'wave') {
    fb.clear(10, 10, 16)
    for (var px = 0; px < w; px++) {
      var py = cy + Math.sin((px / w) * Math.PI * 4 + t * 3) * 60 + Math.sin(px * 0.05 + t * 2) * 20
      fb.setPixel(px, Math.round(py), 102, 204, 255)
    }
  } else if (scene.type === 'particles') {
    fb.clear(10, 10, 16)
    for (var pi = 0; pi < 80; pi++) {
      var phase = (pi / 80) * Math.PI * 2 + t * (0.5 + pi * 0.01)
      var px2 = Math.round(cx + Math.cos(phase * 1.3 + t) * (w * 0.35))
      var py2 = Math.round(cy + Math.sin(phase * 1.7 + t * 0.7) * (h * 0.3))
      var size = 1 + Math.sin(phase + t) * 1
      var cols = [[255,102,68],[255,170,68],[255,255,68],[68,255,170],[68,136,255],[136,68,255]]
      var c = cols[pi % 6]
      fb.fillCircle(px2, py2, size, c[0], c[1], c[2])
    }
  } else if (scene.type === 'colorCycle') {
    var hue = (t * 60) % 360
    fb.clear(Math.round(Math.sin(hue * Math.PI/180) * 127 + 128), Math.round(Math.sin((hue+120) * Math.PI/180) * 127 + 128), Math.round(Math.sin((hue+240) * Math.PI/180) * 127 + 128))
  }
}

// ─── Text → Game Parser ──────────────────────────────────────────
export var GAME_GENRE_TYPES = {
  arcade: 'shooter', platformer: 'platformer', rpg: 'snake', puzzle: 'breakout',
  racing: 'snake', shooter: 'shooter', adventure: 'platformer', simulation: 'pong'
}

var GAME_TYPE_NAMES = {
  pong: 'Pong', breakout: 'Breakout', shooter: 'Space Shooter',
  snake: 'Snake', platformer: 'Platformer'
}

/** `matched` is what lets a genre act as a fallback without ever overriding a written word. */
function parseGamePrompt(text) {
  var lower = text.toLowerCase()
  if (/pong/i.test(lower)) return { type: 'pong', name: 'Pong', matched: true }
  if (/breakout|brick/i.test(lower)) return { type: 'breakout', name: 'Breakout', matched: true }
  if (/shooter|space|invader/i.test(lower)) return { type: 'shooter', name: 'Space Shooter', matched: true }
  if (/snake/i.test(lower)) return { type: 'snake', name: 'Snake', matched: true }
  if (/platform|mario|runner/i.test(lower)) return { type: 'platformer', name: 'Platformer', matched: true }
  return { type: 'pong', name: 'Pong', matched: false }
}

function gameToHTML(gameType) {
  if (gameType === 'platformer') {
    return '<!DOCTYPE html><html><body style="margin:0;background:#0a0a10;overflow:hidden;"><canvas id="g"></canvas><script>\n' +
      'var c=document.getElementById("g"),ctx=c.getContext("2d");c.width=640;c.height=400;\n' +
      'var W=640,H=400,G=0.4,J=-8,P={x:50,y:300,w:20,h:30,vx:0,vy:0,onGround:false};\n' +
      'var platforms=[[0,380,640,20],[100,300,120,12],[250,250,120,12],[400,200,100,12],[500,150,80,12],[550,280,80,12]];\n' +
      'var coins=[[120,280],[280,230],[430,180],[520,130],[570,260]];var keys={},score=0,lives=3;\n' +
      'var enemies=[[550,365,20,15,-1],[300,365,20,15,1]];\n' +
      'document.onkeydown=function(e){keys[e.key]=true;if(e.key===" "||e.key==="ArrowUp"||e.key==="w"){if(P.onGround){P.vy=J;P.onGround=false}}e.preventDefault()};\n' +
      'document.onkeyup=function(e){keys[e.key]=false;e.preventDefault()};\n' +
      'function loop(){if(lives<=0){ctx.fillStyle="#0a0a10";ctx.fillRect(0,0,W,H);ctx.fillStyle="#f88";ctx.font="bold 30px sans-serif";ctx.textAlign="center";ctx.fillText("GAME OVER",W/2,H/2);return}\n' +
      'if(keys["ArrowLeft"]||keys["a"])P.vx=-3;else if(keys["ArrowRight"]||keys["d"])P.vx=3;else P.vx*=0.8;\n' +
      'P.vy+=G;P.x+=P.vx;P.y+=P.vy;P.onGround=false;\n' +
      'for(var i=0;i<platforms.length;i++){var pl=platforms[i];\n' +
      'if(P.x+P.w>pl[0]&&P.x<pl[0]+pl[2]&&P.y+P.h>pl[1]&&P.y<pl[1]+pl[3]){\n' +
      'if(P.vy>0){P.y=pl[1]-P.h;P.vy=0;P.onGround=true}}}if(P.y>H){lives--;P.x=50;P.y=300;P.vy=0}\n' +
      'for(var i=0;i<coins.length;i++){var co=coins[i];if(Math.abs(P.x+P.w/2-co[0])<15&&Math.abs(P.y+P.h/2-co[1])<15&&co[2]!==1){score+=10;co[2]=1}}\n' +
      'for(var i=0;i<enemies.length;i++){var e=enemies[i];e.x+=e[3];if(e.x<0||e.x>W-20)e[3]=-e[3];\n' +
      'if(Math.abs(P.x+P.w/2-e.x+10)<18&&Math.abs(P.y+P.h/2-e.y+8)<18){lives--;P.x=50;P.y=300;P.vy=0}}\n' +
      'ctx.fillStyle="#0a0a10";ctx.fillRect(0,0,W,H);\n' +
      'for(var i=0;i<platforms.length;i++){ctx.fillStyle="#333";ctx.fillRect(platforms[i][0],platforms[i][1],platforms[i][2],platforms[i][3])}\n' +
      'for(var i=0;i<coins.length;i++){if(coins[i][2]!==1){ctx.fillStyle="#ff4";ctx.beginPath();ctx.arc(coins[i][0],coins[i][1],5,0,Math.PI*2);ctx.fill()}}\n' +
      'for(var i=0;i<enemies.length;i++){ctx.fillStyle="#f44";ctx.fillRect(enemies[i][0],enemies[i][1],enemies[i][2],enemies[i][3])}\n' +
      'ctx.fillStyle="#66ccff";ctx.fillRect(P.x,P.y,P.w,P.h);\n' +
      'ctx.fillStyle="#888";ctx.font="12px monospace";ctx.textAlign="left";ctx.fillText("Score: "+score+" Lives: "+lives,6,14);\n' +
      '}setInterval(loop,1000/60);\n' +
      '</script></body></html>'
  }
  // Default: Pong (most compact)
  return '<!DOCTYPE html><html><body style="margin:0;background:#0a0a10;overflow:hidden;"><canvas id="g"></canvas><script>\n' +
    'var c=document.getElementById("g"),ctx=c.getContext("2d");c.width=600;c.height=400;\n' +
    'var W=600,H=400,ps=60,ph=10,pw=8,bx=W/2,by=H/2,bvx=3,bvy=2,spd=3,lScore=0,rScore=0,lp=H/2-ps/2,rp=H/2-ps/2;\n' +
    'var keys={};document.onkeydown=function(e){keys[e.key]=true;e.preventDefault()};\n' +
    'document.onkeyup=function(e){keys[e.key]=false;e.preventDefault()};\n' +
    'function loop(){\n' +
    'if(keys["w"])lp-=4;if(keys["s"])lp+=4;lp=Math.max(0,Math.min(H-ps,lp));\n' +
    'rp+=(by-rp-ps/2)*0.15;rp=Math.max(0,Math.min(H-ps,rp));\n' +
    'bx+=bvx;by+=bvy;if(by<0||by>H)bvy=-bvy;\n' +
    'if(bx<pw+5&&by>lp&&by<lp+ps){bvx=spd;bx=pw+6;bvy+=((by-lp-ps/2)/ps)*2}\n' +
    'if(bx>W-pw-5&&by>rp&&by<rp+ps){bvx=-spd;bx=W-pw-6;bvy+=((by-rp-ps/2)/ps)*2}\n' +
    'if(bx<-10){rScore++;bx=W/2;by=H/2;bvx=-spd;bvy=2}\n' +
    'if(bx>W+10){lScore++;bx=W/2;by=H/2;bvx=spd;bvy=2}\n' +
    'ctx.fillStyle="#0a0a10";ctx.fillRect(0,0,W,H);\n' +
    'ctx.strokeStyle="#333";ctx.setLineDash([4,4]);ctx.beginPath();ctx.moveTo(W/2,0);ctx.lineTo(W/2,H);ctx.stroke();ctx.setLineDash([]);\n' +
    'ctx.fillStyle="#fff";ctx.fillRect(5,lp,pw,ps);ctx.fillRect(W-pw-5,rp,pw,ps);\n' +
    'ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(bx,by,6,0,Math.PI*2);ctx.fill();\n' +
    'ctx.fillStyle="#888";ctx.font="14px monospace";ctx.textAlign="center";ctx.fillText(lScore+" : "+rScore,W/2,22);\n' +
    '}setInterval(loop,1000/60);\n' +
    '</script></body></html>'
}

// ─── Main Generation API ──────────────────────────────────────────
export function generate(type, prompt, opts) {
  opts = opts || {}
  switch (type) {
    case 'audio': return generateAudio(prompt, opts)
    case 'image': return generateImage(prompt, opts)
    case 'video': return generateVideo(prompt, opts)
    case 'game':  return generateGame(prompt, opts)
    default: throw new Error('Unknown generation type: ' + type + '. Must be audio/image/video/game')
  }
}

export var AUDIO_PRESET_TONES = {
  ambient: 'ambient', cinematic: 'epic', electronic: 'fm', nature: 'wind',
  urban: 'noise', synthwave: 'fm', 'lo-fi': 'tone', orchestral: 'epic'
}

var AUDIO_NAMED = /meow|cat|kitten|explosion|boom|blast|bird|chirp|rain|storm|wind|breeze|footstep|laser|bell|chime|kick|drum|snare|clap|crash|water|bubble|click|pop|tone|beep|noise|static|fm|synth|hum|drone|suspense|tense|happy|upbeat|sad|epic|heroic|ambient|calm|peaceful/i

export function generateAudio(prompt, opts) {
  opts = opts || {}
  var parsed = parseAudioPrompt(prompt)
  var name = parsed.name
  var params = parsed.params || {}

  // A preset decides the sound only when the prompt names nothing. If the prompt says "rain",
  // rain wins - a dropdown must never silently override a written word.
  if (opts.preset && AUDIO_PRESET_TONES[opts.preset] && !AUDIO_NAMED.test(String(prompt || ''))) {
    name = AUDIO_PRESET_TONES[opts.preset]
    params = {}
  }

  if (opts.seed !== undefined && opts.seed !== null) params._seed = _hashSeedToUint32(opts.seed)
  var sr = opts.sampleRate || 44100
  var gen = AUDIO_GENERATORS[name]
  if (!gen) { name = 'catMeow'; gen = AUDIO_GENERATORS.catMeow }
  var samples = gen(sr, params)

  // Duration is a real trim/loop, not a label: the clip comes back exactly `duration` seconds.
  if (opts.duration > 0) {
    var want = Math.max(1, Math.round(sr * opts.duration))
    if (samples.length !== want) {
      var fitted = new Float32Array(want)
      for (var wi = 0; wi < want; wi++) {
        fitted[wi] = samples[wi < samples.length ? wi : wi % samples.length] || 0
      }
      if (want < samples.length) {
        var fadeN = Math.min(want, Math.round(sr * 0.025))
        for (var fi2 = 0; fi2 < fadeN; fi2++) fitted[want - 1 - fi2] *= fi2 / fadeN
      }
      samples = fitted
    }
  }

  var wavData = encodeWAV(samples, sr)
  var audioOut = {
    data: wavData,
    format: 'wav',
    filename: 'vengiance-' + name + '.wav',
    mime: 'audio/wav',
    samples: samples,
    sampleRate: sr,
    soundName: name,
    duration: opts.duration > 0 ? opts.duration : (samples.length / sr)
  }
  if (opts.seed !== undefined && opts.seed !== null) audioOut.seed = opts.seed
  return audioOut
}

// --- Style presets (deterministic post-transforms) ---------------------------
// The UI has offered a Style per mode since it was written, and this file was handed that value
// and dropped it: every pick produced identical pixels. These transforms are pure functions of
// the frame buffer, so (seed, style) still reproduces byte-for-byte.
export var IMAGE_STYLES = ['cinematic', 'pixel-art', 'watercolor', 'sketch', 'low-poly', 'vibrant', 'monochrome', 'retro']

function _luma(r, g, b) { return 0.2126 * r + 0.7152 * g + 0.0722 * b }
function _clamp(v) { return v < 0 ? 0 : v > 255 ? 255 : v }

/** Apply a style in place. Unknown styles are a no-op, never an error. */
export function applyImageStyle(fb, style) {
  if (!style || style === 'none' || IMAGE_STYLES.indexOf(style) < 0) return fb
  var d = fb.data, w = fb.width, h = fb.height
  var i, len = d.length, x, y

  if (style === 'monochrome') {
    for (i = 0; i < len; i += 4) {
      var ym = _luma(d[i], d[i + 1], d[i + 2])
      d[i] = d[i + 1] = d[i + 2] = ym
    }
    return fb
  }

  if (style === 'vibrant') {
    for (i = 0; i < len; i += 4) {
      var lv = _luma(d[i], d[i + 1], d[i + 2])
      var rv = lv + (d[i] - lv) * 1.45
      var gv = lv + (d[i + 1] - lv) * 1.45
      var bv = lv + (d[i + 2] - lv) * 1.45
      d[i] = _clamp((rv - 128) * 1.12 + 128)
      d[i + 1] = _clamp((gv - 128) * 1.12 + 128)
      d[i + 2] = _clamp((bv - 128) * 1.12 + 128)
    }
    return fb
  }

  if (style === 'retro') {
    var step = 255 / 4
    for (i = 0; i < len; i += 4) {
      var sr = d[i] * 0.393 + d[i + 1] * 0.769 + d[i + 2] * 0.189
      var sg = d[i] * 0.349 + d[i + 1] * 0.686 + d[i + 2] * 0.168
      var sb = d[i] * 0.272 + d[i + 1] * 0.534 + d[i + 2] * 0.131
      d[i] = _clamp(Math.round(sr / step) * step)
      d[i + 1] = _clamp(Math.round(sg / step) * step)
      d[i + 2] = _clamp(Math.round(sb / step) * step)
    }
    return fb
  }

  if (style === 'low-poly') {
    var q = 255 / 5
    for (i = 0; i < len; i += 4) {
      d[i] = Math.round(d[i] / q) * q
      d[i + 1] = Math.round(d[i + 1] / q) * q
      d[i + 2] = Math.round(d[i + 2] / q) * q
    }
    return fb
  }

  if (style === 'pixel-art') {
    var bs = Math.max(2, Math.round(Math.min(w, h) / 90))
    var tmp = new Uint8ClampedArray(d)
    for (y = 0; y < h; y += bs) for (x = 0; x < w; x += bs) {
      var rs = 0, gs = 0, bs2 = 0, cnt = 0
      for (var yy = y; yy < Math.min(h, y + bs); yy++) for (var xx = x; xx < Math.min(w, x + bs); xx++) {
        var idx = (yy * w + xx) * 4
        rs += tmp[idx]; gs += tmp[idx + 1]; bs2 += tmp[idx + 2]; cnt++
      }
      if (!cnt) continue
      rs /= cnt; gs /= cnt; bs2 /= cnt
      for (var y2 = y; y2 < Math.min(h, y + bs); y2++) for (var x2 = x; x2 < Math.min(w, x + bs); x2++) {
        var j = (y2 * w + x2) * 4
        d[j] = rs; d[j + 1] = gs; d[j + 2] = bs2
      }
    }
    var q8 = 255 / 7
    for (i = 0; i < len; i += 4) {
      d[i] = Math.round(d[i] / q8) * q8
      d[i + 1] = Math.round(d[i + 1] / q8) * q8
      d[i + 2] = Math.round(d[i + 2] / q8) * q8
    }
    return fb
  }

  if (style === 'watercolor') {
    var srcw = new Uint8ClampedArray(d)
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var R = 0, G = 0, B = 0, c = 0
      for (var dy = -1; dy <= 1; dy++) for (var dx = -1; dx <= 1; dx++) {
        var nx = x + dx, ny = y + dy
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue
        var k = (ny * w + nx) * 4
        R += srcw[k]; G += srcw[k + 1]; B += srcw[k + 2]; c++
      }
      var o = (y * w + x) * 4
      var ml = _luma(R / c, G / c, B / c)
      d[o] = _clamp(ml + (R / c - ml) * 1.25)
      d[o + 1] = _clamp(ml + (G / c - ml) * 1.25)
      d[o + 2] = _clamp(ml + (B / c - ml) * 1.25)
    }
    return fb
  }

  if (style === 'sketch') {
    var srcs = new Uint8ClampedArray(d)
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var i0 = (y * w + x) * 4
      var l0 = _luma(srcs[i0], srcs[i0 + 1], srcs[i0 + 2])
      var lx = x + 1 < w ? _luma(srcs[i0 + 4], srcs[i0 + 5], srcs[i0 + 6]) : l0
      var ly = y + 1 < h ? _luma(srcs[i0 + w * 4], srcs[i0 + w * 4 + 1], srcs[i0 + w * 4 + 2]) : l0
      var edge = Math.min(255, Math.abs(l0 - lx) + Math.abs(l0 - ly))
      var v = edge > 24 ? 255 - Math.min(255, edge * 2) : 255
      d[i0] = d[i0 + 1] = d[i0 + 2] = v
    }
    return fb
  }

  if (style === 'cinematic') {
    var cx = w / 2, cy = h / 2
    var maxR = Math.sqrt(cx * cx + cy * cy) || 1
    for (y = 0; y < h; y++) for (x = 0; x < w; x++) {
      var i5 = (y * w + x) * 4
      var r0 = d[i5], g0 = d[i5 + 1], b0 = d[i5 + 2]
      var l1 = _luma(r0, g0, b0) / 255
      r0 = r0 + 26 * l1 - 16 * (1 - l1)
      g0 = g0 + 10 * l1 + 6 * (1 - l1)
      b0 = b0 - 18 * l1 + 30 * (1 - l1)
      var ddx = x - cx, ddy = y - cy
      var vig = 1 - 0.35 * Math.pow(Math.sqrt(ddx * ddx + ddy * ddy) / maxR, 2)
      d[i5] = _clamp(r0 * vig)
      d[i5 + 1] = _clamp(g0 * vig)
      d[i5 + 2] = _clamp(b0 * vig)
    }
    return fb
  }

  return fb
}

export function generateImage(prompt, opts) {
  opts = opts || {}
  var w = opts.width || 512, h = opts.height || 512
  var fb = new FrameBuffer(w, h)
  var rnd = _resolveRandom(opts)
  parseImagePrompt(prompt, fb, rnd)
  applyImageStyle(fb, opts.style)
  var blob = fb.toBlob()
  var url = fb.toDataURL()
  var imageOut = {
    data: blob,
    format: 'png',
    filename: 'vengiance-image.png',
    mime: 'image/png',
    width: w, height: h,
    dataUrl: url,
    frameBuffer: fb
  }
  if (opts.seed !== undefined && opts.seed !== null) imageOut.seed = opts.seed
  if (opts.style) imageOut.style = opts.style
  return imageOut
}

export function generateVideo(prompt, opts) {
  opts = opts || {}
  var w = opts.width || 320, h = opts.height || 240
  var parsed = parseVideoPrompt(prompt)
  // fps/duration are honoured when supplied; the prompt's own timing is the fallback, not the
  // override. Before this, both sliders in the UI changed the label and nothing else.
  var fps = (opts.fps > 0) ? Math.round(opts.fps) : parsed.fps
  var duration = (opts.duration > 0) ? opts.duration : parsed.duration
  var scenes = parsed.scenes
  var totalFrames = Math.ceil(fps * duration)
  var frames = []

  // Compute scene start times for multi-scene storyboard
  var sceneStart = []
  for (var si2 = 0; si2 < scenes.length; si2++) {
    sceneStart[si2] = si2 === 0 ? 0 : sceneStart[si2 - 1] + (scenes[si2 - 1].dur || scenes[si2 - 1].duration || 3)
  }
  var sceneTotal = scenes.length
    ? sceneStart[scenes.length - 1] + (scenes[scenes.length - 1].dur || scenes[scenes.length - 1].duration || 3)
    : 0

  for (var fi = 0; fi < totalFrames; fi++) {
    var globalT = fi / fps
    // A 30 s request over a 6 s storyboard repeats the storyboard rather than rendering black.
    if (sceneTotal > 0 && globalT >= sceneTotal) globalT = globalT % sceneTotal
    var fb = new FrameBuffer(w, h)
    fb.clear(10, 10, 16)

    // Find active scene for this time
    var activeScene = null, localT = 0
    for (var si = scenes.length - 1; si >= 0; si--) {
      var sDur = scenes[si].dur || scenes[si].duration || 3
      if (globalT >= sceneStart[si]) {
        activeScene = scenes[si]
        localT = globalT - sceneStart[si]
        break
      }
    }
    if (activeScene) {
      renderVideoFrame(fb, localT, activeScene, w, h)
    }
    frames.push(new Uint8Array(fb.data))
  }

  var gifBlob = encodeGIF(frames, w, h, fps)
  var videoOut = {
    data: gifBlob,
    format: 'gif',
    filename: 'vengiance-video.gif',
    mime: 'image/gif',
    width: w, height: h,
    fps: fps, duration: duration,
    totalFrames: totalFrames,
    frames: frames
  }
  if (opts.seed !== undefined && opts.seed !== null) videoOut.seed = opts.seed
  return videoOut
}

export function generateGame(prompt, opts) {
  opts = opts || {}
  var parsed = parseGamePrompt(prompt)
  // Genre decides only when the prompt names no game; a written word always wins.
  if (!parsed.matched && opts.genre && GAME_GENRE_TYPES[opts.genre]) {
    var gt = GAME_GENRE_TYPES[opts.genre]
    parsed = { type: gt, name: GAME_TYPE_NAMES[gt] || gt, matched: true }
  }
  var html = gameToHTML(parsed.type)
  var data
  if (IS_NODE) {
    data = Buffer.from(html, 'utf-8')
  } else {
    data = new Blob([html], { type: 'text/html' })
  }
  var gameOut = {
    data: data,
    format: 'html',
    filename: 'vengiance-' + parsed.name.toLowerCase() + '.html',
    mime: 'text/html',
    gameType: parsed.type,
    genre: opts.genre,
    html: html
  }
  if (opts.seed !== undefined && opts.seed !== null) gameOut.seed = opts.seed
  return gameOut
}

// ─── Seeded Wrapper (finding C2) ────────────────────────────────────
// Canonical: generateSeeded(type, prompt, seed, extraOpts) → generate(type, prompt, {...extraOpts, seed})
// Also accepts: generateSeeded(prompt, seed, type, extraOpts) and
// generateSeeded(prompt, seed, extraOpts?) (defaults type to 'image').
// Never mutates caller opts; explicit seed param wins. All additions only.
export function generateSeeded(a, b, c, d) {
  var VALID = { audio: 1, image: 1, video: 1, game: 1 }
  var type, prompt, seed, extraOpts
  if (VALID[a] && typeof b === 'string') {
    type = a; prompt = b; seed = c; extraOpts = d || {}
  } else if (typeof c === 'string' && VALID[c]) {
    prompt = a; seed = b; type = c; extraOpts = d || {}
  } else {
    prompt = a; seed = b
    if (c && typeof c === 'object') { extraOpts = c; type = extraOpts.type || 'image' }
    else { extraOpts = d || {}; type = 'image' }
    if (typeof type !== 'string' || !VALID[type]) type = 'image'
  }
  var opts = {}
  if (extraOpts && typeof extraOpts === 'object') {
    for (var k in extraOpts) { if (Object.prototype.hasOwnProperty.call(extraOpts, k) && k !== 'type') opts[k] = extraOpts[k] }
  }
  if (seed !== undefined && seed !== null) opts.seed = seed
  return generate(type, prompt, opts)
}
