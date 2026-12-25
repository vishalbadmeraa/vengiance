import { execSync } from 'child_process'
import { writeFileSync } from 'fs'
import { join } from 'path'

function hasFfmpeg() {
  try {
    execSync('ffmpeg -version', { stdio: 'ignore' })
    return true
  } catch { return false }
}

export function encodeWAV(samples, sampleRate = 44100, channels = 1, bitDepth = 16) {
  const numSamples = samples.length
  const bytesPerSample = bitDepth / 8
  const dataSize = numSamples * bytesPerSample
  const headerSize = 44
  const buf = Buffer.alloc(headerSize + dataSize)

  const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) buf[off + i] = str.charCodeAt(i) }
  writeStr(0, 'RIFF')
  buf.writeUInt32LE(36 + dataSize, 4)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(channels, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * channels * bytesPerSample, 28)
  buf.writeUInt16LE(channels * bytesPerSample, 32)
  buf.writeUInt16LE(bitDepth, 34)
  writeStr(36, 'data')
  buf.writeUInt32LE(dataSize, 40)

  if (bitDepth === 16) {
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767)))
      buf.writeInt16LE(s, headerSize + i * 2)
    }
  } else if (bitDepth === 32) {
    for (let i = 0; i < numSamples; i++) {
      buf.writeFloatLE(Math.max(-1, Math.min(1, samples[i])), headerSize + i * 4)
    }
  }
  return buf
}

export function encodeWAVStereo(left, right, sampleRate = 44100, bitDepth = 16) {
  const numFrames = Math.min(left.length, right.length)
  const interleaved = new Float32Array(numFrames * 2)
  for (let i = 0; i < numFrames; i++) {
    interleaved[i * 2] = left[i]
    interleaved[i * 2 + 1] = right[i]
  }
  return encodeWAV(interleaved, sampleRate, 2, bitDepth)
}

export function saveWAV(samples, filePath, sampleRate = 44100, channels = 1, bitDepth = 16) {
  const buf = channels === 2
    ? encodeWAVStereo(samples[0], samples[1], sampleRate, bitDepth)
    : encodeWAV(samples, sampleRate, channels, bitDepth)
  writeFileSync(filePath, buf)
  return filePath
}

export function generateTone(frequency, duration, sampleRate = 44100, amplitude = 0.5) {
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate
    const envelope = Math.min(1, t * 40) * Math.max(0, 1 - t / duration)
    samples[i] = Math.sin(2 * Math.PI * frequency * t) * amplitude * envelope
  }
  return samples
}

export function generateNoise(duration, sampleRate = 44100, amplitude = 0.3) {
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate
    const envelope = Math.max(0, 1 - t / duration)
    samples[i] = (Math.random() * 2 - 1) * amplitude * envelope
  }
  return samples
}

export function generateFMSynth(carrierFreq, modFreq, modIndex, duration, sampleRate = 44100, amplitude = 0.4) {
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate
    const env = Math.min(1, t * 50) * Math.max(0, 1 - t / duration)
    const mod = Math.sin(2 * Math.PI * modFreq * t) * modIndex
    samples[i] = Math.sin(2 * Math.PI * carrierFreq * t + mod) * amplitude * env
  }
  return samples
}

export function generateCatMeow(sampleRate = 44100) {
  const duration = 0.6
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate
    const env = Math.min(1, t * 80) * Math.max(0, 1 - t / duration)
    const freq = 500 + t * 500
    const vibrato = Math.sin(2 * Math.PI * 20 * t) * 15
    const mod = Math.sin(2 * Math.PI * freq * t + Math.sin(2 * Math.PI * 4 * t) * 3)
    samples[i] = (mod * 0.4 + Math.sin(2 * Math.PI * (freq * 1.5 + vibrato) * t) * 0.3) * env
  }
  return samples
}

export function generateExplosion(sampleRate = 44100) {
  const duration = 1.5
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  let state = 0
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate
    state = (state * 1664525 + 1013904223) & 0xFFFFFFFF
    const noise = (state / 0xFFFFFFFF) * 2 - 1
    const rumble = Math.sin(2 * Math.PI * 40 * t * Math.max(0, 1 - t * 0.5))
    const env = Math.exp(-t * 6) * (1 + 5 * Math.exp(-t * 20))
    samples[i] = (noise * 0.3 + rumble * 0.7) * Math.min(env, 1)
  }
  return samples
}

export function generateBirdChirp(sampleRate = 44100) {
  const duration = 0.3
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  for (let i = 0; i < len; i++) {
    const t = i / sampleRate
    const env = Math.min(1, t * 100) * Math.max(0, 1 - t / duration)
    const freq = 2000 + Math.sin(2 * Math.PI * 30 * t) * 800
    samples[i] = Math.sin(2 * Math.PI * freq * t) * 0.3 * env
  }
  return samples
}

export function generateRain(sampleRate = 44100) {
  const duration = 2
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  let state1 = 12345, state2 = 67890
  for (let i = 0; i < len; i++) {
    state1 = (state1 * 1103515245 + 12345) & 0xFFFFFFFF
    state2 = (state2 * 1103515245 + 54321) & 0xFFFFFFFF
    const n1 = (state1 / 0xFFFFFFFF) * 2 - 1
    const n2 = (state2 / 0xFFFFFFFF) * 2 - 1
    const mod = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * (i / sampleRate))
    const filtered = (n1 * 0.7 + n2 * 0.3) * 0.15
    samples[i] = filtered * mod
  }
  return samples
}

export function generateWind(sampleRate = 44100) {
  const duration = 3
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  let state = 98765
  for (let i = 0; i < len; i++) {
    state = (state * 1103515245 + 12345) & 0xFFFFFFFF
    const noise = (state / 0xFFFFFFFF) * 2 - 1
    const t = i / sampleRate
    const mod = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.5 * t))
    const loFreq = Math.sin(2 * Math.PI * 80 * t) * 0.5 + 0.5
    samples[i] = noise * loFreq * 0.2 * mod
  }
  return samples
}

export function generateFootsteps(sampleRate = 44100) {
  const duration = 0.15
  const len = Math.floor(sampleRate * duration)
  const samples = new Float32Array(len)
  let state = 11111
  for (let i = 0; i < len; i++) {
    state = (state * 1664525 + 1013904223) & 0xFFFFFFFF
    const noise = (state / 0xFFFFFFFF) * 2 - 1
    const t = i / sampleRate
    const env = Math.exp(-t * 30)
    samples[i] = noise * 0.3 * env
  }
  return samples
}

export async function encodeMP3(wavBuffer, outputPath) {
  if (!hasFfmpeg()) {
    const { writeFileSync } = await import('fs')
    writeFileSync(outputPath || 'output.wav', wavBuffer)
    return outputPath || 'output.wav'
  }
  const { writeFileSync, unlinkSync } = await import('fs')
  const { join } = await import('path')
  const tmp = join(require ? require('os').tmpdir() : '/tmp', '_vng_audio_' + Date.now() + '.wav')
  writeFileSync(tmp, wavBuffer)
  const out = outputPath || tmp.replace('.wav', '.mp3')
  execSync(`ffmpeg -y -i "${tmp}" -codec:a libmp3lame -q:a 2 "${out}"`, { stdio: 'ignore' })
  try { unlinkSync(tmp) } catch {}
  return out
}
