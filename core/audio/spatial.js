// Spatial Audio System with HRTF, ITD, ILD, Doppler, Air Absorption, Occlusion
import { V } from '../math.js';

const SPEED_OF_SOUND = 343.3;
const EAR_SPACING = 0.175;
const AIR_ABSORPTION_COEFF = 0.005;

// ── HRTF Helpers ──────────────────────────────────────────────────────────────

// Azimuth/elevation from listener-relative vector
function getAzEl(from, forward, up) {
  const right = V.nrm(V.cross(forward, up));
  const fwd = V.nrm(forward);
  const d = V.nrm(from);
  const x = V.dot(d, right);
  const y = V.dot(d, fwd);
  const z = V.dot(d, up);
  const azimuth = Math.atan2(x, y);
  const horizontalDist = Math.sqrt(x * x + y * y);
  const elevation = Math.atan2(z, horizontalDist);
  return { azimuth, elevation };
}

// ITD via Woodworth formula (interaural time difference in seconds)
function computeITD(azimuth, listenerOrientation) {
  const a = EAR_SPACING;
  const c = SPEED_OF_SOUND;
  const sinA = Math.sin(azimuth);
  const theta = azimuth;
  const itd = (a / c) * (theta + Math.sin(theta));
  return Math.max(-0.0012, Math.min(0.0012, itd));
}

// ILD per frequency band (approximation: low freq ~0dB, high freq up to ~20dB at 90°)
function computeILD(azimuth, frequency) {
  const sinA = Math.abs(Math.sin(azimuth));
  const normalizedFreq = Math.min(frequency / 12000, 1);
  const headShadow = normalizedFreq * normalizedFreq * 20;
  const side = azimuth >= 0 ? 1 : -1;
  return side * headShadow * sinA;
}

// HRTF filter coefficients (simplified parametric model)
// Returns { leftGain, rightGain, leftDelay, rightDelay, lowpassL, lowpassR }
function computeHRTF(azimuth, elevation, frequency) {
  const itd = computeITD(azimuth, null);
  const ild = computeILD(azimuth, frequency);

  const itdSamples = Math.round(itd * 44100);
  const leftDelay = itdSamples > 0 ? itdSamples : 0;
  const rightDelay = itdSamples < 0 ? -itdSamples : 0;

  const baseGain = 1.0;
  const attenuation = Math.abs(ild) / 20;

  // Spectral tilt: high frequencies attenuated more on shadowed side
  const tiltFactor = 1.0 - attenuation * 0.3;

  const leftGain = azimuth < 0 ? baseGain * tiltFactor : baseGain * (1 + attenuation * 0.15);
  const rightGain = azimuth >= 0 ? baseGain * tiltFactor : baseGain * (1 + attenuation * 0.15);

  // Elevation-dependent high-frequency boost
  const elevBoost = 1.0 + Math.abs(elevation) * 0.2;
  const lowpassL = Math.min(0.99, 0.7 + attenuation * 0.25) * elevBoost;
  const lowpassR = Math.min(0.99, 0.7 + attenuation * 0.25) * elevBoost;

  return { leftGain, rightGain, leftDelay, rightDelay, lowpassL, lowpassR };
}

// ── SpatialAudioSource ────────────────────────────────────────────────────────

export class SpatialAudioSource {
  constructor(opts = {}) {
    this.position = opts.position || [0, 0, 0];
    this.velocity = opts.velocity || [0, 0, 0];
    this.gain = opts.gain ?? 1.0;
    this.rolloffFactor = opts.rolloffFactor ?? 1.0;
    this.minDistance = opts.minDistance ?? 1.0;
    this.maxDistance = opts.maxDistance ?? 100.0;
    this.loop = opts.loop ?? false;
    this.paused = opts.paused ?? false;

    this._prevPosition = [...this.position];
    this._prevDistance = 0;
    this._dopplerShift = 1.0;
    this._rawBuffer = null;
    this._playhead = 0;
    this._gainNode = this.gain;
    this._occlusion = 1.0;
    this._airAbsorption = 1.0;

    if (opts.buffer) this.setBuffer(opts.buffer);
  }

  setBuffer(buffer) {
    this._rawBuffer = buffer;
    this._playhead = 0;
  }

  updateDoppler(listenerPos, dt) {
    if (!listenerPos || dt <= 0) return;
    const relPos = V.sub(this.position, listenerPos);
    const dist = V.len(relPos);
    const relVel = V.sub(this.velocity, [0, 0, 0]);
    const radialSpeed = dist > 0.001
      ? V.dot(relVel, V.sc(relPos, 1 / dist))
      : 0;

    const observerSpeed = 0;
    const adjustedSpeed = radialSpeed - observerSpeed;
    this._dopplerShift = SPEED_OF_SOUND / (SPEED_OF_SOUND - adjustedSpeed);
    this._dopplerShift = Math.max(0.5, Math.min(2.0, this._dopplerShift));
    this._prevDistance = dist;
  }

  processOutput(sample) {
    if (this._rawBuffer === null) return 0;
    if (this.paused) return 0;

    const idx = this._playhead | 0;
    const frac = this._playhead - idx;
    const len = this._rawBuffer.length;

    if (idx >= len) {
      if (this.loop) {
        this._playhead %= len;
        return this.processOutput(sample);
      }
      return 0;
    }

    const s0 = this._rawBuffer[idx];
    const s1 = this._rawBuffer[(idx + 1) % len];
    const interpolated = s0 + frac * (s1 - s0);

    const dopplerSample = this._playhead + this._dopplerShift;
    this._playhead = dopplerSample;
    if (this.loop) this._playhead %= len;

    return interpolated * this._gainNode * this._occlusion * this._airAbsorption;
  }

  reset() {
    this._playhead = 0;
    this._prevPosition = [...this.position];
  }
}

// ── SpatialAudioListener ──────────────────────────────────────────────────────

export class SpatialAudioListener {
  constructor(opts = {}) {
    this.position = opts.position || [0, 0, 0];
    this.forward = opts.forward || [0, 0, -1];
    this.up = opts.up || [0, 1, 0];
    this.velocity = opts.velocity || [0, 0, 0];
  }

  lookAt(target) {
    this.forward = V.nrm(V.sub(target, this.position));
  }

  getRight() {
    return V.nrm(V.cross(this.forward, this.up));
  }

  getLeft() {
    return V.sc(this.getRight(), -1);
  }
}

// ── SpatialAudioScene ────────────────────────────────────────────────────────

export class SpatialAudioScene {
  constructor(opts = {}) {
    this.listener = opts.listener || new SpatialAudioListener();
    this.sources = [];
    this.sdfScene = opts.sdfScene || null;
    this.distanceModel = opts.distanceModel || 'inverse';
    this.speedOfSound = opts.speedOfSound || SPEED_OF_SOUND;
    this.earSpacing = opts.earSpacing || EAR_SPACING;
    this.dryMix = opts.dryMix ?? 1.0;
    this.wetMix = opts.wetMix ?? 0.3;
    this.reverbDecay = opts.reverbDecay ?? 0.5;

    this._prevListenerPos = [...this.listener.position];
    this._leftBuffer = null;
    this._rightBuffer = null;
    this._lastSampleRate = 0;
    this._reverbTaps = new Float32Array(64);
    this._reverbIdx = 0;
  }

  addSource(source) {
    if (!this.sources.includes(source)) this.sources.push(source);
    return this;
  }

  removeSource(source) {
    const idx = this.sources.indexOf(source);
    if (idx !== -1) this.sources.splice(idx, 1);
    return this;
  }

  setListener(listener) {
    this.listener = listener;
    return this;
  }

  // Distance attenuation models
  _distanceGain(dist) {
    const d = Math.max(dist, 0.01);
    const minD = 1.0;

    switch (this.distanceModel) {
      case 'linear': {
        const range = 100 - minD;
        return Math.max(0, 1 - (d - minD) / range);
      }
      case 'exponential': {
        return Math.pow(minD / d, 2);
      }
      case 'inverse':
      default: {
        const ref = minD;
        return ref / (ref + (d - ref) * this._getRolloff());
      }
    }
  }

  _getRolloff() {
    return 1.0;
  }

  // Simple ray-cast occlusion via SDF
  _computeOcclusion(sourcePos) {
    if (!this.sdfScene) return 1.0;

    const from = this.listener.position;
    const to = sourcePos;
    const dir = V.sub(to, from);
    const dist = V.len(dir);
    const steps = 32;
    const stepSize = dist / steps;
    const nrmDir = V.nrm(dir);

    let t = stepSize;
    for (let i = 0; i < steps; i++) {
      const p = V.add(from, V.sc(nrmDir, t));
      const d = this.sdfScene(p);
      if (d < 0.01) {
        const attenuation = 1.0 - (i / steps) * 0.8;
        return Math.max(0.1, attenuation);
      }
      t += stepSize;
    }
    return 1.0;
  }

  // Air absorption (high-frequency rolloff with distance)
  _airAbsorptionGain(dist, frequency) {
    const normFreq = Math.min(frequency / 8000, 1);
    const absorption = AIR_ABSORPTION_COEFF * dist * normFreq * normFreq;
    return Math.exp(-absorption);
  }

  // Process a mono input buffer → binaural stereo output
  process(buffer, sampleRate = 44100) {
    if (!buffer || buffer.length === 0) return null;

    const len = buffer.length;
    const left = new Float32Array(len);
    const right = new Float32Array(len);
    const halfLen = len / 2;

    this._lastSampleRate = sampleRate;

    for (const source of this.sources) {
      if (source.paused || !source._rawBuffer) continue;

      source.updateDoppler(this.listener.position, 1 / sampleRate);
      const dist = V.dist(source.position, this.listener.position);
      source._prevDistance = dist;

      const relPos = V.sub(source.position, this.listener.position);
      const { azimuth, elevation } = getAzEl(relPos, this.listener.forward, this.listener.up);

      // Compute HRTF parameters at multiple frequency bands and average
      const hrtfLow = computeHRTF(azimuth, elevation, 500);
      const hrtfMid = computeHRTF(azimuth, elevation, 2000);
      const hrtfHigh = computeHRTF(azimuth, elevation, 8000);

      const avgLeftGain = (hrtfLow.leftGain + hrtfMid.leftGain + hrtfHigh.leftGain) / 3;
      const avgRightGain = (hrtfLow.rightGain + hrtfMid.rightGain + hrtfHigh.rightGain) / 3;
      const avgLeftDelay = Math.round((hrtfLow.leftDelay + hrtfMid.leftDelay + hrtfHigh.leftDelay) / 3);
      const avgRightDelay = Math.round((hrtfLow.rightDelay + hrtfMid.rightDelay + hrtfHigh.rightDelay) / 3);
      const avgLeftLP = (hrtfLow.lowpassL + hrtfMid.lowpassL + hrtfHigh.lowpassL) / 3;
      const avgRightLP = (hrtfLow.lowpassR + hrtfMid.lowpassR + hrtfHigh.lowpassR) / 3;

      // Distance attenuation
      const distGain = this._distanceGain(dist) * source.gain;

      // Occlusion
      source._occlusion = this._computeOcclusion(source.position);

      // Air absorption (lowpass approximation)
      const airLow = this._airAbsorptionGain(dist, 500);
      const airMid = this._airAbsorptionGain(dist, 2000);
      const airHigh = this._airAbsorptionGain(dist, 8000);
      const airAvg = (airLow + airMid + airHigh) / 3;
      source._airAbsorption = airAvg;

      // Build HRIR delay lines (simplified)
      const maxDelay = Math.max(avgLeftDelay, avgRightDelay, 1);
      const leftIR = new Float32Array(maxDelay + 8);
      const rightIR = new Float32Array(maxDelay + 8);

      // Impulse response with ITD and spectral shaping
      leftIR[avgLeftDelay] = avgLeftGain;
      rightIR[avgRightDelay] = avgRightGain;

      // Add early reflections from HRTF spectral shape
      const reflectDecay = 0.5;
      if (avgLeftDelay + 1 < leftIR.length) leftIR[avgLeftDelay + 1] = avgLeftGain * avgLeftLP * reflectDecay;
      if (avgRightDelay + 1 < rightIR.length) rightIR[avgRightDelay + 1] = avgRightGain * avgRightLP * reflectDecay;
      if (avgLeftDelay + 2 < leftIR.length) leftIR[avgLeftDelay + 2] = avgLeftGain * avgLeftLP * reflectDecay * 0.5;
      if (avgRightDelay + 2 < rightIR.length) rightIR[avgRightDelay + 2] = avgRightGain * avgRightLP * reflectDecay * 0.5;

      // Reverb tail via simple comb filter taps
      const reverbGain = this.wetMix * distGain * 0.15;
      for (let r = 0; r < 6; r++) {
        const tapIdx = (this._reverbIdx + r * 7) % 64;
        const tapDelay = 4 + r * 5;
        if (tapDelay < leftIR.length) {
          leftIR[tapDelay] += reverbGain * this._reverbTaps[tapIdx];
          rightIR[tapDelay] += reverbGain * this._reverbTaps[(tapIdx + 3) % 64];
        }
      }

      // Convolve source buffer through HRIR and accumulate
      for (let i = 0; i < len; i++) {
        const srcSample = source.processOutput(buffer[i]);
        if (srcSample === 0) continue;

        for (let h = 0; h < leftIR.length; h++) {
          const outIdx = i + h;
          if (outIdx >= len) break;
          left[outIdx] += srcSample * leftIR[h] * distGain;
          right[outIdx] += srcSample * rightIR[h] * distGain;
        }
      }

      // Update reverb state
      const srcRMS = Math.sqrt(halfLen) || 1;
      this._reverbTaps[this._reverbIdx % 64] = left[len - 1] || 0;
      this._reverbTaps[(this._reverbIdx + 32) % 64] = right[len - 1] || 0;
      this._reverbIdx = (this._reverbIdx + 1) % 64;
    }

    this._prevListenerPos = [...this.listener.position];

    // Mix dry + wet reverb
    for (let i = 0; i < len; i++) {
      left[i] = left[i] * this.dryMix + left[i] * this.wetMix * this.reverbDecay;
      right[i] = right[i] * this.dryMix + right[i] * this.wetMix * this.reverbDecay;
    }

    return { left, right, sampleRate };
  }

  // Process with overlap-add for smoother convolution
  processOLA(buffer, sampleRate = 44100, blockSize = 512) {
    if (!buffer || buffer.length === 0) return null;

    const totalLen = buffer.length;
    const outLeft = new Float32Array(totalLen);
    const outRight = new Float32Array(totalLen);

    const hopSize = blockSize / 2;
    const windows = Math.ceil(totalLen / hopSize);

    for (let w = 0; w < windows; w++) {
      const start = w * hopSize;
      const end = Math.min(start + blockSize, totalLen);
      const block = buffer.slice(start, end);

      if (block.length === 0) continue;

      const result = this.process(block, sampleRate);
      if (!result) continue;

      // Hann window for overlap-add
      for (let i = 0; i < result.left.length; i++) {
        const win = 0.5 * (1 - Math.cos(2 * Math.PI * i / result.left.length));
        const outIdx = start + i;
        if (outIdx < totalLen) {
          outLeft[outIdx] += result.left[i] * win;
          outRight[outIdx] += result.right[i] * win;
        }
      }
    }

    return { left: outLeft, right: outRight, sampleRate };
  }
}
