import { spawnSync } from 'node:child_process'

const ffmpeg = process.env.FFMPEG_PATH || 'ffmpeg'

let _qsv = null

function encoderLineMatches(line) {
  return /\b(h264_qsv|hevc_qsv)\b/.test(line) && !/\bstub\b/i.test(line)
}

export function encoderName() {
  return _qsv === true ? 'h264_qsv' : 'libx264'
}

export async function detectQsv() {
  if (_qsv !== null) return _qsv

  const encoders = spawnSync(ffmpeg, ['-encoders'], { encoding: 'utf8', timeout: 15000 })
  const hasQsv = encoders.status === 0 &&
    encoders.stdout &&
    encoders.stdout.split(/\r?\n/).some(encoderLineMatches)

  if (!hasQsv) {
    _qsv = false
    return false
  }

  const probe = spawnSync(ffmpeg, [
    '-init_hw_device', 'qsv=qsv:MFX_IMPL_hw_any',
    '-f', 'lavfi',
    '-i', 'nullsrc=s=64x64:d=0.1',
    '-c:v', 'h264_qsv',
    '-f', 'null',
    '-'
  ], { encoding: 'utf8', timeout: 30000 })

  _qsv = probe.status === 0
  return _qsv
}

export function pickEncoderArgs(args) {
  if (!Array.isArray(args)) return []
  const out = args.slice()

  if (_qsv !== true || process.env.QSV_DISABLE) return out

  const codecIdx = out.indexOf('-c:v')
  if (codecIdx === -1) return out
  const codec = out[codecIdx + 1]
  if (codec === undefined) return out

  const isQsvTarget = /^(libx264|libx265|h264_qsv|hevc_qsv)$/.test(codec)
  if (!isQsvTarget) return out

  const target = codec === 'hevc_qsv' || codec === 'libx265' ? 'hevc_qsv' : 'h264_qsv'

  let inputEnd = out.length
  for (let i = 0; i < out.length; i++) {
    if (out[i] === '-i') { inputEnd = i; break }
  }

  const drop = new Set(['-crf', '-preset', '-tune', '-qp', '-b:v', '-maxrate', '-bufsize', '-profile:v', '-level'])
  const kept = []
  for (let i = 0; i < out.length; i++) {
    if (drop.has(out[i])) { i++; continue }
    if (out[i] === '-pix_fmt' && i > inputEnd && out[i + 1] === 'yuv420p') { i++; continue }
    kept.push(out[i])
  }

  const result = []
  let insertedHwInit = false
  for (let i = 0; i < kept.length; i++) {
    const a = kept[i]
    if (a === '-i' && kept[i + 1] === 'pipe:0' && !insertedHwInit) {
      result.push('-init_hw_device', 'qsv=qsv:MFX_IMPL_hw_any')
      result.push(a)
      insertedHwInit = true
      continue
    }
    if (a === '-c:v') {
      result.push('-c:v', target)
      result.push('-preset', 'veryfast')
      result.push('-global_quality', '23')
      i++
      continue
    }
    result.push(a)
  }

  return result
}