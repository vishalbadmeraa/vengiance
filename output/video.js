import { Timeline } from '../core/timeline.js'
import { savePNG } from './image.js'

async function hasFfmpeg() {
  try {
    const { execSync } = await import('child_process')
    execSync('ffmpeg -version', { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
}

async function assembleVideo(fps, outputDir, totalFrames) {
  const { execSync } = await import('child_process')
  const { unlinkSync } = await import('fs')
  const { join } = await import('path')
  const framesGlob = join(outputDir, 'frame_%04d.png')
  const outputVideo = join(outputDir, '..', 'output.mp4')
  execSync(`ffmpeg -framerate ${fps} -i "${framesGlob}" -c:v libx264 -pix_fmt yuv420p "${outputVideo}"`, { stdio: 'ignore' })
  for (let f = 0; f < totalFrames; f++) {
    try { unlinkSync(join(outputDir, `frame_${String(f + 1).padStart(4, '0')}.png`)) } catch {}
  }
}

export async function renderVideo(sceneFn, params, progressFn) {
  const { width, height, fps, duration, outputDir, format } = params
  const totalFrames = Math.ceil(fps * duration)
  const { existsSync, mkdirSync } = await import('fs')
  const { join, resolve } = await import('path')
  const dir = resolve(outputDir)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps
    const frame = sceneFn(t)
    savePNG(frame.pixels, frame.width || width, frame.height || height, join(dir, `frame_${String(f + 1).padStart(4, '0')}.png`))
    if (progressFn) progressFn((f + 1) / totalFrames)
  }
  if (format === 'mp4' && (await hasFfmpeg())) {
    await assembleVideo(fps, dir, totalFrames)
  }
}

export async function renderTimeline(scene, timeline, params, progressFn) {
  const { width, height, fps, duration, outputDir, format } = params
  const totalFrames = Math.ceil(fps * duration)
  const { existsSync, mkdirSync } = await import('fs')
  const { join, resolve } = await import('path')
  const dir = resolve(outputDir)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps
    timeline.setTime(t)
    const camParams = {}
    for (const track of Object.keys(timeline.tracks)) {
      camParams[track] = timeline.getValue(track)
    }
    const frame = scene(t, camParams)
    savePNG(frame.pixels, frame.width || width, frame.height || height, join(dir, `frame_${String(f + 1).padStart(4, '0')}.png`))
    if (progressFn) progressFn((f + 1) / totalFrames)
  }
  if (format === 'mp4' && (await hasFfmpeg())) {
    await assembleVideo(fps, dir, totalFrames)
  }
}

export async function addAudioToVideo(videoPath, audioPath, outputPath) {
  const { execSync } = await import('child_process')
  execSync(`ffmpeg -i "${videoPath}" -i "${audioPath}" -c:v copy -c:a aac "${outputPath}"`, { stdio: 'ignore' })
}

export async function renderGIF(frames, params) {
  const { fps, width, height } = params
  const { writeFileSync } = await import('fs')
  try {
    const colorMap = new Map()
    for (const frame of frames) {
      const p = frame.pixels
      const len = (frame.width || width) * (frame.height || height)
      for (let i = 0; i < len; i++) {
        const o = i * 4
        const k = `${p[o]},${p[o+1]},${p[o+2]}`
        if (!colorMap.has(k) && colorMap.size < 256) colorMap.set(k, colorMap.size)
      }
    }
    const colors = [...colorMap.keys()].map(k => k.split(',').map(Number))
    const numColors = colors.length
    const codeSize = numColors <= 2 ? 2 : Math.ceil(Math.log2(numColors))
    const buf = []
    buf.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61)
    buf.push(width & 0xFF, (width >> 8) & 0xFF)
    buf.push(height & 0xFF, (height >> 8) & 0xFF)
    buf.push(0xF0 | (codeSize - 1), 0, 0)
    for (const c of colors) buf.push(c[0], c[1], c[2])
    const actualSize = 1 << codeSize
    for (let i = numColors; i < actualSize; i++) buf.push(0, 0, 0)
    for (let fi = 0; fi < frames.length; fi++) {
      const frame = frames[fi]
      const p = frame.pixels
      const fw = frame.width || width
      const fh = frame.height || height
      const delay = Math.round(100 / fps)
      buf.push(0x21, 0xF9, 0x04, 0x00, delay & 0xFF, (delay >> 8) & 0xFF, 0x00)
      buf.push(0x2C, 0, 0)
      buf.push(fw & 0xFF, (fw >> 8) & 0xFF)
      buf.push(fh & 0xFF, (fh >> 8) & 0xFF, 0x00)
      const indexed = []
      for (let y = 0; y < fh; y++) {
        for (let x = 0; x < fw; x++) {
          const o = (y * fw + x) * 4
          indexed.push(colorMap.get(`${p[o]},${p[o+1]},${p[o+2]}`) || 0)
        }
      }
      const lzwData = lzwEncode(indexed, codeSize)
      buf.push(codeSize)
      for (let i = 0; i < lzwData.length; i += 255) {
        const chunk = lzwData.slice(i, i + 255)
        buf.push(chunk.length, ...chunk)
      }
      buf.push(0x00)
    }
    buf.push(0x3B)
    writeFileSync('output.gif', Buffer.from(buf))
  } catch {
    for (let i = 0; i < frames.length; i++) {
      const f = frames[i]
      savePNG(f.pixels, f.width || width, f.height || height, `frame_${String(i + 1).padStart(4, '0')}.png`)
    }
  }
}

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
