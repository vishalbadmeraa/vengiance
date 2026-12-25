// ─────────────────────────────────────────────────────────────
// VENGIANCE — Audio Synthesis Library
// Pure DSP math. Zero dependencies. ESM.
// ─────────────────────────────────────────────────────────────

// ─── FMOp ─────────────────────────────────────────────────────

class FMOp {
  constructor() {
    this.frequency = 440;
    this.amplitude = 0.5;
    this.ratio = 1;
    this.feedback = 0;
    this.waveform = 'sine';
    this.envelope = { attack: 0.01, decay: 0.1, sustain: 0.7, release: 0.3 };
    this.phase = 0;
    this.fbSample = 0;
    this.envLevel = 0;
    this.envStage = 'idle';
    this.envTime = 0;
    this.on = false;
  }
}

// ─── FMSynth ──────────────────────────────────────────────────

class FMSynth {
  constructor(sampleRate = 44100, algorithm = 1) {
    this.sampleRate = sampleRate;
    this.operators = [];
    this.algorithm = 1;
    this.frequency = 440;
    this.velocity = 1;
    this.noteOnTime = 0;
    this.rendering = false;
    this.currentSample = 0;

    for (let i = 0; i < 4; i++) this.operators.push(new FMOp());
    this.setAlgorithm(algorithm);
  }

  setAlgorithm(algo) {
    this.algorithm = Math.max(1, Math.min(16, algo));
    const ops = this.operators;
    for (const op of ops) { op.ratio = 1; op.feedback = 0; }

    switch (this.algorithm) {
      case 1:
        ops[0].ratio = 0.5; ops[1].ratio = 1; ops[2].ratio = 2; ops[3].ratio = 4;
        break;
      case 2:
        ops[0].ratio = 1; ops[1].ratio = 1.01; ops[2].ratio = 2; ops[3].ratio = 3;
        ops[2].feedback = 0.3;
        break;
      case 3:
        ops[0].ratio = 0.5; ops[1].ratio = 1; ops[2].ratio = 1.5; ops[3].ratio = 2;
        ops[0].feedback = 0.2; ops[2].feedback = 0.15;
        break;
      case 4:
        ops[0].ratio = 1; ops[1].ratio = 2; ops[2].ratio = 0.5; ops[3].ratio = 3;
        ops[0].amplitude = 0.4; ops[1].amplitude = 0.3;
        break;
      case 5:
        ops[0].ratio = 1; ops[1].ratio = 3; ops[2].ratio = 2; ops[3].ratio = 4;
        ops[0].feedback = 0.4; ops[3].feedback = 0.2;
        break;
      case 6:
        ops[0].ratio = 0.25; ops[1].ratio = 1; ops[2].ratio = 0.5; ops[3].ratio = 2;
        break;
      default:
        ops[0].ratio = 1; ops[1].ratio = 2; ops[2].ratio = 3; ops[3].ratio = 4;
    }
  }

  noteOn(freq, velocity = 1) {
    this.frequency = freq;
    this.velocity = velocity;
    this.currentSample = 0;
    for (const op of this.operators) {
      op.envLevel = 0;
      op.envStage = 'attack';
      op.envTime = 0;
      op.phase = 0;
      op.fbSample = 0;
      op.on = true;
    }
    this.rendering = true;
  }

  noteOff() {
    for (const op of this.operators) {
      if (op.envStage !== 'idle') {
        op.envStage = 'release';
        op.envTime = 0;
      }
    }
  }

  _computeEnvelope(op, dt) {
    const e = op.envelope;
    op.envTime += dt;
    switch (op.envStage) {
      case 'attack':
        op.envLevel = Math.min(1, op.envTime / e.attack);
        if (op.envTime >= e.attack) { op.envStage = 'decay'; op.envTime = 0; }
        break;
      case 'decay':
        op.envLevel = 1 - (1 - e.sustain) * Math.min(1, op.envTime / e.decay);
        if (op.envTime >= e.decay) { op.envStage = 'sustain'; op.envTime = 0; }
        break;
      case 'sustain':
        op.envLevel = e.sustain;
        break;
      case 'release':
        op.envLevel = e.sustain * (1 - Math.min(1, op.envTime / e.release));
        if (op.envTime >= e.release) { op.envStage = 'idle'; op.envLevel = 0; op.on = false; }
        break;
    }
  }

  _waveform(op, phase) {
    const p = phase % (2 * Math.PI);
    switch (op.waveform) {
      case 'sine': return Math.sin(p);
      case 'saw': return 2 * (p / (2 * Math.PI)) - 1;
      case 'square': return p < Math.PI ? 1 : -1;
      case 'triangle': return p < Math.PI ? 2 * p / Math.PI - 1 : 3 - 2 * p / Math.PI;
      default: return Math.sin(p);
    }
  }

  _modulate(carrier, modIndex) {
    return carrier + modIndex * this.velocity;
  }

  _nextSample() {
    const ops = this.operators;
    const dt = 1 / this.sampleRate;
    let allIdle = true;

    for (const op of ops) {
      if (op.on) { allIdle = false; break; }
    }
    if (allIdle) { this.rendering = false; return 0; }

    for (let i = 0; i < ops.length; i++) {
      this._computeEnvelope(ops[i], dt);
    }

    const freq = this.frequency;
    let out = 0;

    switch (this.algorithm) {
      case 1: {
        const op0 = this._waveform(ops[0], ops[0].phase) * ops[0].envLevel;
        ops[0].phase += 2 * Math.PI * freq * ops[0].ratio * dt;
        const mod1 = op0 * 5;
        const op1 = this._waveform(ops[1], ops[1].phase + mod1) * ops[1].envLevel;
        ops[1].phase += 2 * Math.PI * freq * ops[1].ratio * dt;
        const mod2 = op1 * 5;
        const op2 = this._waveform(ops[2], ops[2].phase + mod2) * ops[2].envLevel;
        ops[2].phase += 2 * Math.PI * freq * ops[2].ratio * dt;
        const mod3 = op2 * 5;
        out = this._waveform(ops[3], ops[3].phase + mod3) * ops[3].envLevel;
        ops[3].phase += 2 * Math.PI * freq * ops[3].ratio * dt;
        break;
      }
      case 2: {
        const fb = ops[2].fbSample * ops[2].feedback;
        const op2 = this._waveform(ops[2], ops[2].phase + fb) * ops[2].envLevel;
        ops[2].phase += 2 * Math.PI * freq * ops[2].ratio * dt;
        ops[2].fbSample = op2;
        const op3 = this._waveform(ops[3], ops[3].phase) * ops[3].envLevel;
        ops[3].phase += 2 * Math.PI * freq * ops[3].ratio * dt;
        const mod0 = (op2 + op3) * 3;
        const op0 = this._waveform(ops[0], ops[0].phase + mod0) * ops[0].envLevel;
        ops[0].phase += 2 * Math.PI * freq * ops[0].ratio * dt;
        const op1 = this._waveform(ops[1], ops[1].phase + mod0) * ops[1].envLevel;
        ops[1].phase += 2 * Math.PI * freq * ops[1].ratio * dt;
        out = (op0 + op1) * 0.5;
        break;
      }
      case 3: {
        const fb = ops[0].fbSample * ops[0].feedback;
        const op0 = this._waveform(ops[0], ops[0].phase + fb) * ops[0].envLevel;
        ops[0].phase += 2 * Math.PI * freq * ops[0].ratio * dt;
        ops[0].fbSample = op0;
        const mod1 = op0 * 4;
        const op1 = this._waveform(ops[1], ops[1].phase + mod1) * ops[1].envLevel;
        ops[1].phase += 2 * Math.PI * freq * ops[1].ratio * dt;
        const fb2 = ops[2].fbSample * ops[2].feedback;
        const op2 = this._waveform(ops[2], ops[2].phase + fb2) * ops[2].envLevel;
        ops[2].phase += 2 * Math.PI * freq * ops[2].ratio * dt;
        ops[2].fbSample = op2;
        const mod3 = op2 * 4;
        const op3 = this._waveform(ops[3], ops[3].phase + mod3) * ops[3].envLevel;
        ops[3].phase += 2 * Math.PI * freq * ops[3].ratio * dt;
        out = (op1 + op3) * 0.5;
        break;
      }
      case 4: {
        const op1 = this._waveform(ops[1], ops[1].phase) * ops[1].envLevel;
        ops[1].phase += 2 * Math.PI * freq * ops[1].ratio * dt;
        const mod0 = op1 * 3;
        const op0 = this._waveform(ops[0], ops[0].phase + mod0) * ops[0].envLevel;
        ops[0].phase += 2 * Math.PI * freq * ops[0].ratio * dt;
        const op3 = this._waveform(ops[3], ops[3].phase) * ops[3].envLevel;
        ops[3].phase += 2 * Math.PI * freq * ops[3].ratio * dt;
        const mod2 = op3 * 3;
        const op2 = this._waveform(ops[2], ops[2].phase + mod2) * ops[2].envLevel;
        ops[2].phase += 2 * Math.PI * freq * ops[2].ratio * dt;
        out = (op0 + op2) * 0.5;
        break;
      }
      case 5: {
        const fb = ops[0].fbSample * ops[0].feedback;
        const op0 = this._waveform(ops[0], ops[0].phase + fb) * ops[0].envLevel;
        ops[0].phase += 2 * Math.PI * freq * ops[0].ratio * dt;
        ops[0].fbSample = op0;
        const mod1 = op0 * 3;
        const op1 = this._waveform(ops[1], ops[1].phase + mod1) * ops[1].envLevel;
        ops[1].phase += 2 * Math.PI * freq * ops[1].ratio * dt;
        const mod2 = op1 * 3;
        const op2 = this._waveform(ops[2], ops[2].phase + mod2) * ops[2].envLevel;
        ops[2].phase += 2 * Math.PI * freq * ops[2].ratio * dt;
        const fb3 = ops[3].fbSample * ops[3].feedback;
        const op3 = this._waveform(ops[3], ops[3].phase + fb3) * ops[3].envLevel;
        ops[3].phase += 2 * Math.PI * freq * ops[3].ratio * dt;
        ops[3].fbSample = op3;
        const mod3 = op3 * 2;
        out = this._waveform(ops[2], ops[2].phase + mod2 + mod3) * ops[2].envLevel;
        break;
      }
      case 6: {
        const op0 = this._waveform(ops[0], ops[0].phase) * ops[0].envLevel;
        ops[0].phase += 2 * Math.PI * freq * ops[0].ratio * dt;
        const mod1 = op0 * 5;
        const op1 = this._waveform(ops[1], ops[1].phase + mod1) * ops[1].envLevel;
        ops[1].phase += 2 * Math.PI * freq * ops[1].ratio * dt;
        const mod2 = op1 * 4;
        const op2 = this._waveform(ops[2], ops[2].phase + mod2) * ops[2].envLevel;
        ops[2].phase += 2 * Math.PI * freq * ops[2].ratio * dt;
        const mod3 = op2 * 3;
        out = this._waveform(ops[3], ops[3].phase + mod3) * ops[3].envLevel;
        ops[3].phase += 2 * Math.PI * freq * ops[3].ratio * dt;
        break;
      }
      default: {
        let mod = 0;
        for (let i = 0; i < ops.length; i++) {
          const fb = ops[i].fbSample * ops[i].feedback;
          const sample = this._waveform(ops[i], ops[i].phase + mod + fb) * ops[i].envLevel;
          ops[i].phase += 2 * Math.PI * freq * ops[i].ratio * dt;
          ops[i].fbSample = sample;
          mod = sample * 2;
          if (i === ops.length - 1) out = sample;
        }
      }
    }

    return out;
  }

  generate(numSamples) {
    const buffer = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      buffer[i] = this._nextSample();
    }
    this.currentSample += numSamples;
    return buffer;
  }

  setParameter(opIndex, param, value) {
    const idx = Math.max(0, Math.min(this.operators.length - 1, opIndex));
    const op = this.operators[idx];
    switch (param) {
      case 'frequency': op.frequency = value; break;
      case 'amplitude': op.amplitude = Math.max(0, Math.min(1, value)); break;
      case 'ratio': op.ratio = Math.max(0.01, value); break;
      case 'feedback': op.feedback = Math.max(0, Math.min(1, value)); break;
      case 'waveform': op.waveform = value; break;
    }
  }

  setEnvelope(opIndex, attack, decay, sustain, release) {
    const idx = Math.max(0, Math.min(this.operators.length - 1, opIndex));
    const op = this.operators[idx];
    op.envelope.attack = Math.max(0.001, attack);
    op.envelope.decay = Math.max(0.001, decay);
    op.envelope.sustain = Math.max(0, Math.min(1, sustain));
    op.envelope.release = Math.max(0.001, release);
  }
}

class Grain {
  constructor() {
    this.position = 0;
    this.size = 0;
    this.currentSample = 0;
    this.active = false;
    this.pan = 0;
    this.pitchShift = 1;
    this.window = null;
  }
}

function _hannWindow(len) {
  const w = new Float32Array(len);
  for (let i = 0; i < len; i++) w[i] = 0.5 * (1 - Math.cos(2 * Math.PI * i / (len - 1)));
  return w;
}

function _hammingWindow(len) {
  const w = new Float32Array(len);
  for (let i = 0; i < len; i++) w[i] = 0.54 - 0.46 * Math.cos(2 * Math.PI * i / (len - 1));
  return w;
}

function _gaussianWindow(len) {
  const w = new Float32Array(len);
  const sigma = len / 6;
  const center = (len - 1) / 2;
  for (let i = 0; i < len; i++) w[i] = Math.exp(-0.5 * ((i - center) / sigma) ** 2);
  return w;
}

function _triangleWindow(len) {
  const w = new Float32Array(len);
  const half = (len - 1) / 2;
  for (let i = 0; i < len; i++) w[i] = 1 - Math.abs(i - half) / half;
  return w;
}

function _getWindow(type, len) {
  switch (type) {
    case 'hann': return _hannWindow(len);
    case 'hamming': return _hammingWindow(len);
    case 'gaussian': return _gaussianWindow(len);
    case 'triangle': return _triangleWindow(len);
    default: return _hannWindow(len);
  }
}

// ─── GranularSynth ────────────────────────────────────────────

class GranularSynth {
  constructor(options = {}) {
    this.grainSize = options.grainSize || 2000;
    this.grainSpacing = options.grainSpacing || 500;
    this.grainDensity = options.grainDensity || 20;
    this.pitch = options.pitch || 0;
    this.position = options.position || 0;
    this.spread = options.spread || 0;
    this.sampleBuffer = options.sampleBuffer || null;
    this.envelope = options.envelope || 'hann';
    this.sampleRate = options.sampleRate || 44100;
    this.playing = false;
    this.time = 0;
    this.nextGrainTime = 0;
    this.grains = [];
    this.outputBuffer = null;
    this.writeIndex = 0;
    this.rngState = options.seed || 42;
  }

  _rand() {
    this.rngState = (this.rngState * 1664525 + 1013904223) & 0xFFFFFFFF;
    return (this.rngState >>> 0) / 4294967296;
  }

  loadBuffer(buffer) {
    if (!buffer || buffer.length === 0) throw new Error('Invalid buffer');
    this.sampleBuffer = buffer;
  }

  async loadFromFile(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to load ${url}: ${response.status}`);
    const arrayBuffer = await response.arrayBuffer();
    const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    this.sampleBuffer = audioBuffer.getChannelData(0);
  }

  _scheduleGrains(numSamples) {
    const dt = 1 / this.sampleRate;
    const grainInterval = this.grainDensity > 0 ? 1 / this.grainDensity : 0;
    let scheduled = false;

    for (let s = 0; s < numSamples; s++) {
      const t = this.time + s * dt;
      if (grainInterval > 0 && this.nextGrainTime <= t) {
        this._spawnGrain();
        this.nextGrainTime = t + grainInterval + (this._rand() - 0.5) * grainInterval * 0.2;
        scheduled = true;
      }
    }
    return scheduled;
  }

  _spawnGrain() {
    if (!this.sampleBuffer) return;
    const size = Math.max(64, Math.floor(this.grainSize * (0.8 + this._rand() * 0.4)));
    const bufLen = this.sampleBuffer.length;
    const posOffset = (this._rand() - 0.5) * this.grainSize * 1.5;
    const pos = Math.max(0, Math.min(bufLen - 1, Math.floor(this.position * bufLen + posOffset)));
    const pitchRatio = Math.pow(2, this.pitch / 12);
    const panAngle = (this._rand() - 0.5) * this.spread * Math.PI / 2;

    const grain = new Grain();
    grain.position = pos;
    grain.size = size;
    grain.currentSample = 0;
    grain.active = true;
    grain.pan = panAngle;
    grain.pitchShift = pitchRatio;
    grain.window = _getWindow(this.envelope, size);
    this.grains.push(grain);
  }

  generate(numSamples) {
    if (!this.playing) return new Float32Array(numSamples);
    const output = new Float32Array(numSamples);

    if (!this.sampleBuffer) return output;

    this._scheduleGrains(numSamples);

    for (let i = 0; i < numSamples; i++) {
      let sample = 0;
      let activeCount = 0;

      for (let g = this.grains.length - 1; g >= 0; g--) {
        const grain = this.grains[g];
        if (!grain.active) { this.grains.splice(g, 1); continue; }

        const srcIdx = grain.position + Math.floor(grain.currentSample * grain.pitchShift);
        if (srcIdx >= this.sampleBuffer.length || grain.currentSample >= grain.size) {
          grain.active = false;
          this.grains.splice(g, 1);
          continue;
        }

        const srcSample = this.sampleBuffer[Math.min(srcIdx, this.sampleBuffer.length - 1)];
        const win = grain.window[Math.floor(grain.currentSample)];
        sample += srcSample * win;
        grain.currentSample++;
        activeCount++;
      }

      output[i] = activeCount > 0 ? sample / Math.max(1, Math.sqrt(activeCount)) : 0;
    }

    this.time += numSamples / this.sampleRate;
    return output;
  }

  setDensity(d) { this.grainDensity = Math.max(0.1, d); }
  setPitch(p) { this.pitch = p; }
  setPosition(p) { this.position = Math.max(0, Math.min(1, p)); }
  setGrainSize(s) { this.grainSize = Math.max(64, s); }
  setEnvelope(type) { this.envelope = type; }
  start() { this.playing = true; this.time = 0; this.nextGrainTime = 0; this.grains = []; }
  stop() { this.playing = false; this.grains = []; }
}

// ─── KarplusStrong ────────────────────────────────────────────

class KarplusStrong {
  constructor(freq = 220, duration = 1, options = {}) {
    this.frequency = freq;
    this.duration = duration;
    this.decay = options.decay !== undefined ? options.decay : 0.996;
    this.damping = options.damping !== undefined ? options.damping : 0.5;
    this.stringType = options.stringType || 'pluck';
    this.noiseType = options.noiseType || 'burst';
    this.sampleRate = options.sampleRate || 44100;
    this.delayLine = [];
    this.delayLength = 0;
    this.writeIdx = 0;
  }

  _initDelay(freq) {
    this.delayLength = Math.max(2, Math.round(this.sampleRate / freq));
    this.delayLine = new Float32Array(this.delayLength);
    this.writeIdx = 0;
  }

  _fillNoiseBurst() {
    for (let i = 0; i < this.delayLength; i++) {
      this.delayLine[i] = Math.random() * 2 - 1;
    }
  }

  _fillFilteredNoise() {
    let prev = 0;
    for (let i = 0; i < this.delayLength; i++) {
      const white = Math.random() * 2 - 1;
      prev = 0.5 * white + 0.5 * prev;
      this.delayLine[i] = prev;
    }
  }

  _readDelay(idx) {
    return this.delayLine[idx % this.delayLength];
  }

  _writeDelay(idx, val) {
    this.delayLine[idx % this.delayLength] = val;
  }

  _applyStringType(type, freq) {
    switch (type) {
      case 'bass':
        this.decay = 0.998;
        this.damping = 0.3;
        break;
      case 'harp':
        this.decay = 0.992;
        this.damping = 0.7;
        break;
      case 'guitar':
        this.decay = 0.994;
        this.damping = 0.6;
        break;
      case 'pluck':
      default:
        this.decay = 0.996;
        this.damping = 0.5;
    }
    this._initDelay(freq);
    if (this.noiseType === 'filtered' || type === 'bass') {
      this._fillFilteredNoise();
    } else {
      this._fillNoiseBurst();
    }
  }

  generate() {
    const numSamples = Math.floor(this.duration * this.sampleRate);
    const output = new Float32Array(numSamples);
    this._applyStringType(this.stringType, this.frequency);

    const stretch = Math.max(0.5, 1 - this.damping);

    for (let i = 0; i < numSamples; i++) {
      const readIdx = this.writeIdx;
      const curr = this._readDelay(readIdx);
      const next = this._readDelay(readIdx + 1);
      const avg = (curr + next) * 0.5;

      output[i] = curr;

      const filtered = curr * (1 - stretch * 0.5) + next * (stretch * 0.5);
      this._writeDelay(this.writeIdx, filtered * this.decay);

      this.writeIdx = (this.writeIdx + 1) % this.delayLength;
    }

    return output;
  }

  setFrequency(freq) {
    if (freq > 0) this.frequency = freq;
  }

  setDecay(d) { this.decay = Math.max(0, Math.min(1, d)); }
  setDamping(d) { this.damping = Math.max(0, Math.min(1, d)); }

  setType(type) {
    this.stringType = type;
  }

  trigger() {
    return this.generate();
  }
}

// ─── NoiseGen ─────────────────────────────────────────────────

class NoiseGen {
  static white(numSamples) {
    const buffer = new Float32Array(numSamples);
    for (let i = 0; i < numSamples; i++) {
      buffer[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  static pink(numSamples) {
    const buffer = new Float32Array(numSamples);
    const b = new Float32Array(7);
    let white = 0;
    for (let i = 0; i < numSamples; i++) {
      white = Math.random() * 2 - 1;
      b[0] = 0.99886 * b[0] + white * 0.0555179;
      b[1] = 0.99332 * b[1] + white * 0.0750759;
      b[2] = 0.96900 * b[2] + white * 0.1538520;
      b[3] = 0.86650 * b[3] + white * 0.3104856;
      b[4] = 0.55000 * b[4] + white * 0.5329522;
      b[5] = -0.7616 * b[5] - white * 0.0168980;
      buffer[i] = (b[0] + b[1] + b[2] + b[3] + b[4] + b[5] + b[6] + white * 0.5362) * 0.11;
      b[6] = white * 0.115926;
    }
    return buffer;
  }

  static brown(numSamples) {
    const buffer = new Float32Array(numSamples);
    let last = 0;
    for (let i = 0; i < numSamples; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      buffer[i] = last * 3.5;
    }
    return buffer;
  }

  static perlin(numSamples, seed = 0) {
    const buffer = new Float32Array(numSamples);
    let s = seed || 1;
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const lerp = (a, b, t) => a + t * (b - a);
    const grad = (hash, x) => {
      const h = hash & 15;
      const g = 1 + (h & 7);
      return ((h & 8) ? -g : g) * x;
    };

    const perm = new Uint8Array(512);
    for (let i = 0; i < 256; i++) {
      s = (s * 16807 + 0) % 2147483647;
      perm[i] = s % 256;
    }
    for (let i = 0; i < 256; i++) {
      perm[i + 256] = perm[i];
    }

    const freq = 8;
    for (let i = 0; i < numSamples; i++) {
      const x = (i / numSamples) * freq;
      const xi = Math.floor(x) & 255;
      const xf = x - Math.floor(x);
      const u = fade(xf);
      const a = perm[xi];
      const b = perm[xi + 1];
      buffer[i] = lerp(grad(a, xf), grad(b, xf - 1), u);
    }

    const maxVal = Math.max(...buffer.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) buffer[i] /= maxVal;

    return buffer;
  }

  static crackle(density, numSamples) {
    const buffer = new Float32Array(numSamples);
    density = Math.max(0, Math.min(1, density));
    const threshold = 1 - density;
    for (let i = 0; i < numSamples; i++) {
      if (Math.random() > threshold) {
        buffer[i] = (Math.random() * 2 - 1) * Math.random();
      }
    }
    return buffer;
  }

  static noiseBuffer(type, duration, sampleRate = 44100) {
    const numSamples = Math.floor(duration * sampleRate);
    switch (type) {
      case 'white': return NoiseGen.white(numSamples);
      case 'pink': return NoiseGen.pink(numSamples);
      case 'brown': return NoiseGen.brown(numSamples);
      case 'perlin': return NoiseGen.perlin(numSamples);
      case 'crackle': return NoiseGen.crackle(0.3, numSamples);
      default: return NoiseGen.white(numSamples);
    }
  }
}

// ─── ModalSynth ───────────────────────────────────────────────

class ModalSynth {
  constructor(options = {}) {
    this.modes = [];
    this.excitation = options.excitation || 'impulse';
    this.sampleRate = options.sampleRate || 44100;
    this._excitationBuffer = null;
  }

  addMode(freq, amp, decay, phase = 0) {
    this.modes.push({ freq, amp, decay: Math.max(0.001, decay), phase });
  }

  setFromMaterial(material) {
    this.modes = [];
    switch (material) {
      case 'metal': {
        const baseFreq = 200 + Math.random() * 100;
        for (let i = 0; i < 12; i++) {
          const partial = 1 + i * (1.0 + Math.random() * 0.3);
          this.addMode(
            baseFreq * partial,
            1 / (1 + i * 0.8),
            0.5 + Math.random() * 1.5,
            Math.random() * 2 * Math.PI
          );
        }
        break;
      }
      case 'glass': {
        const baseFreq = 400 + Math.random() * 200;
        for (let i = 0; i < 10; i++) {
          const partial = 1 + i * (1.2 + Math.random() * 0.5);
          this.addMode(
            baseFreq * partial,
            1 / (1 + i * 0.6),
            0.3 + Math.random() * 0.8,
            Math.random() * 2 * Math.PI
          );
        }
        break;
      }
      case 'wood': {
        for (let i = 0; i < 6; i++) {
          this.addMode(
            150 + i * 180 + Math.random() * 50,
            1 / (1 + i * 0.5),
            0.08 + Math.random() * 0.15,
            Math.random() * 2 * Math.PI
          );
        }
        break;
      }
      case 'stone': {
        for (let i = 0; i < 8; i++) {
          this.addMode(
            80 + i * 120 + Math.random() * 40,
            1 / (1 + i * 0.7),
            0.03 + Math.random() * 0.08,
            Math.random() * 2 * Math.PI
          );
        }
        break;
      }
      case 'skin': {
        for (let i = 0; i < 5; i++) {
          this.addMode(
            40 + i * 60 + Math.random() * 30,
            1 / (1 + i * 0.4),
            0.1 + Math.random() * 0.2,
            Math.random() * 2 * Math.PI
          );
        }
        break;
      }
    }
  }

  setExcitation(type) {
    this.excitation = type;
  }

  _generateExcitation(duration) {
    const numSamples = Math.floor(duration * this.sampleRate);
    let exc = new Float32Array(numSamples);

    switch (this.excitation) {
      case 'impulse': {
        exc[0] = 1;
        const d = Math.floor(0.001 * this.sampleRate);
        for (let i = 1; i < Math.min(d, numSamples); i++) {
          exc[i] = 1 - i / d;
        }
        break;
      }
      case 'noise': {
        for (let i = 0; i < numSamples; i++) {
          exc[i] = (Math.random() * 2 - 1) * Math.exp(-i / (this.sampleRate * 0.02));
        }
        break;
      }
      case 'sweep': {
        for (let i = 0; i < numSamples; i++) {
          const t = i / this.sampleRate;
          const sweepFreq = 200 + (8000 - 200) * (t / duration);
          const env = Math.exp(-t * 3);
          exc[i] = Math.sin(2 * Math.PI * sweepFreq * t) * env;
        }
        break;
      }
    }

    return exc;
  }

  trigger(strikeVelocity = 1) {
    return this.generate(1);
  }

  generate(duration) {
    if (this.modes.length === 0) return new Float32Array(0);
    const numSamples = Math.floor(duration * this.sampleRate);
    const output = new Float32Array(numSamples);
    const exc = this._generateExcitation(duration);

    for (let i = 0; i < numSamples; i++) {
      const t = i / this.sampleRate;
      let sample = 0;
      for (const mode of this.modes) {
        sample += mode.amp * Math.sin(2 * Math.PI * mode.freq * t + mode.phase) * Math.exp(-t * mode.decay);
      }
      output[i] = sample * 0.5;
    }

    for (let i = 0; i < numSamples; i++) {
      let conv = 0;
      const kernelLen = Math.min(i + 1, exc.length);
      for (let j = 0; j < kernelLen; j++) {
        conv += exc[j] * output[i - j];
      }
      output[i] = conv;
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }
}

// ─── FoleyGenerator ───────────────────────────────────────────

class FoleyGenerator {
  static footstep(surface = 'concrete', weight = 0.5, speed = 1) {
    const sampleRate = 44100;
    const dur = 0.15 + weight * 0.15;
    const numSamples = Math.floor(dur * sampleRate);
    const output = new Float32Array(numSamples);
    const impact = Math.floor(0.005 * sampleRate);

    let freqCutoff, resonance;
    switch (surface) {
      case 'concrete': freqCutoff = 0.3; resonance = 0.2; break;
      case 'wood': freqCutoff = 0.4; resonance = 0.35; break;
      case 'grass': freqCutoff = 0.15; resonance = 0.1; break;
      case 'gravel': freqCutoff = 0.35; resonance = 0.25; break;
      case 'metal': freqCutoff = 0.5; resonance = 0.6; break;
      case 'snow': freqCutoff = 0.08; resonance = 0.05; break;
      case 'water': freqCutoff = 0.12; resonance = 0.3; break;
      case 'carpet': freqCutoff = 0.1; resonance = 0.08; break;
      default: freqCutoff = 0.3; resonance = 0.2;
    }

    let prev = 0;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * (5 + weight * 10));
      let noise = Math.random() * 2 - 1;

      if (i < impact) {
        noise *= (i / impact);
      }

      prev = prev * (1 - freqCutoff) + noise * freqCutoff;
      output[i] = prev * env * (0.3 + weight * 0.5) * (1 + resonance * 0.5);
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static impact(material = 'metal', force = 0.5) {
    const sampleRate = 44100;
    const dur = 0.1 + force * 0.3;
    const numSamples = Math.floor(dur * sampleRate);
    const output = new Float32Array(numSamples);

    let modes;
    switch (material) {
      case 'metal':
        modes = [
          { f: 300 + force * 200, a: 1, d: 3 + force * 5 },
          { f: 600 + force * 400, a: 0.5, d: 2 + force * 3 },
          { f: 1200 + force * 600, a: 0.3, d: 1 + force * 2 },
          { f: 2400 + force * 800, a: 0.15, d: 0.5 + force * 1 },
        ];
        break;
      case 'wood':
        modes = [
          { f: 150 + force * 100, a: 1, d: 6 + force * 4 },
          { f: 400 + force * 200, a: 0.6, d: 4 + force * 3 },
          { f: 700 + force * 300, a: 0.3, d: 3 + force * 2 },
        ];
        break;
      case 'glass':
        modes = [
          { f: 800 + force * 400, a: 1, d: 2 + force * 2 },
          { f: 1600 + force * 800, a: 0.7, d: 1.5 + force * 1.5 },
          { f: 3200 + force * 1200, a: 0.4, d: 1 + force * 1 },
        ];
        break;
      case 'plastic':
        modes = [
          { f: 100 + force * 100, a: 1, d: 4 + force * 3 },
          { f: 300 + force * 200, a: 0.5, d: 3 + force * 2 },
          { f: 500 + force * 300, a: 0.2, d: 2 + force * 1 },
        ];
        break;
      default:
        modes = [{ f: 200, a: 1, d: 5 }];
    }

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      let sample = 0;
      for (const m of modes) {
        sample += m.a * Math.sin(2 * Math.PI * m.f * t) * Math.exp(-t * m.d);
      }
      output[i] = sample * (0.2 + force * 0.6);
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static cloth(speed = 0.5, fabricType = 'cotton') {
    const sampleRate = 44100;
    const dur = 0.5 + speed * 0.5;
    const numSamples = Math.floor(dur * sampleRate);
    const output = new Float32Array(numSamples);

    let density, freqRange;
    switch (fabricType) {
      case 'cotton': density = 0.3; freqRange = 0.15; break;
      case 'silk': density = 0.15; freqRange = 0.08; break;
      case 'denim': density = 0.5; freqRange = 0.25; break;
      case 'leather': density = 0.6; freqRange = 0.3; break;
      default: density = 0.3; freqRange = 0.15;
    }

    let prev = 0;
    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const env = Math.exp(-t * (1 + speed));

      const impulses = Math.random() < density * speed * 2 ? (Math.random() * 2 - 1) * 0.3 : 0;
      const noise = (Math.random() * 2 - 1) * 0.1;

      prev = prev * (1 - freqRange) + (noise + impulses) * freqRange;
      output[i] = prev * env * (0.2 + speed * 0.3);
    }

    return output;
  }

  static rain(intensity = 0.5, duration = 2, sampleRate = 44100) {
    const numSamples = Math.floor(duration * sampleRate);
    const output = new Float32Array(numSamples);
    const dropDensity = 10 + intensity * 90;
    const totalDrops = Math.floor(dropDensity * duration);
    const dropLen = Math.floor(0.003 * sampleRate);

    for (let d = 0; d < totalDrops; d++) {
      const startIdx = Math.floor(Math.random() * (numSamples - dropLen));
      const freq = 200 + Math.random() * 1800;
      const amp = 0.1 + Math.random() * 0.3 * intensity;

      for (let i = 0; i < dropLen; i++) {
        const idx = startIdx + i;
        if (idx >= numSamples) break;
        const t = i / sampleRate;
        const env = Math.exp(-t * 800);
        const phase = 2 * Math.PI * freq * t;
        output[idx] += amp * Math.sin(phase) * env * (1 + Math.random() * 0.3);
      }
    }

    const noise = new Float32Array(numSamples);
    let prev = 0;
    for (let i = 0; i < numSamples; i++) {
      prev = prev * 0.95 + (Math.random() * 2 - 1) * 0.05 * intensity;
      noise[i] = prev * 0.02;
    }

    for (let i = 0; i < numSamples; i++) output[i] += noise[i];

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static fire(intensity = 0.5, duration = 2, sampleRate = 44100) {
    const numSamples = Math.floor(duration * sampleRate);
    const output = new Float32Array(numSamples);

    let prev = 0;
    let cracklePhase = 0;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const crackleFreq = 30 + intensity * 100;

      cracklePhase += 2 * Math.PI * crackleFreq / sampleRate;
      const crackleMod = 0.5 + 0.5 * Math.sin(cracklePhase);

      const noise = (Math.random() * 2 - 1) * crackleMod * intensity;

      prev = prev * (1 - 0.02 - intensity * 0.03) + noise * (0.02 + intensity * 0.03);

      const pops = Math.random() < intensity * 0.005 ? (Math.random() * 2 - 1) * 0.5 : 0;

      output[i] = (prev * 2 + pops) * (0.3 + intensity * 0.3);
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static wind(speed = 0.5, turbulence = 0.3, duration = 2, sampleRate = 44100) {
    const numSamples = Math.floor(duration * sampleRate);
    const output = new Float32Array(numSamples);

    let lowFreq, highFreq;
    if (speed < 0.3) { lowFreq = 100; highFreq = 300; }
    else if (speed < 0.6) { lowFreq = 200; highFreq = 600; }
    else { lowFreq = 300; highFreq = 1200; }

    let prev1 = 0, prev2 = 0;
    let lfoPhase = 0;
    const lfoFreq = 0.1 + turbulence * 1.5;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      lfoPhase += 2 * Math.PI * lfoFreq / sampleRate;

      const currentFreq = lowFreq + (highFreq - lowFreq) * (0.5 + 0.5 * Math.sin(lfoPhase + turbulence * Math.sin(lfoPhase * 2)));
      const noise = (Math.random() * 2 - 1);
      const omega = 2 * Math.PI * currentFreq / sampleRate;

      prev1 = prev1 * (1 - 0.1) + noise * 0.1;
      prev2 = Math.sin(prev2 + omega + prev1 * turbulence * 2);

      const gust = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.3 * t + Math.sin(2 * Math.PI * 0.7 * t));
      output[i] = prev2 * 0.3 * speed * gust;
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static water(depth = 0.5, duration = 2, sampleRate = 44100) {
    const numSamples = Math.floor(duration * sampleRate);
    const output = new Float32Array(numSamples);

    const cutoffFreq = 80 + depth * 400;
    let prev = 0;
    let bubblePhase = 0;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;

      bubblePhase += 2 * Math.PI * (cutoffFreq + Math.sin(2 * Math.PI * 0.2 * t) * 100) / sampleRate;
      const bubble = Math.sin(bubblePhase) * 0.15;

      const noise = (Math.random() * 2 - 1);
      prev = prev * (1 - 0.05) + noise * 0.05;

      output[i] = (prev * 0.5 + bubble) * (0.2 + depth * 0.4);
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static explosion(size = 0.5, distance = 0.5, duration = 2, sampleRate = 44100) {
    const numSamples = Math.floor(duration * sampleRate);
    const output = new Float32Array(numSamples);

    const impactSamples = Math.floor(0.1 * sampleRate);
    const power = 0.2 + size * 1.5;
    const distAtten = Math.max(0.1, 1 - distance * 0.8);

    let lowPrev = 0, highPrev = 0;
    let subPhase = 0;
    const subFreq = 30 + (1 - size) * 20;

    for (let i = 0; i < numSamples; i++) {
      const t = i / sampleRate;
      const envelope = t < 0.1
        ? Math.pow(t / 0.1, 0.5)
        : Math.exp(-(t - 0.1) * (1 + size * 3));

      subPhase += 2 * Math.PI * subFreq / sampleRate;
      const sub = Math.sin(subPhase) * envelope * power;

      const noise = (Math.random() * 2 - 1);
      const noiseEnv = t < 0.05
        ? t / 0.05
        : Math.exp(-(t - 0.05) * (2 + size * 4));
      highPrev = highPrev * 0.7 + noise * 0.3;
      const trans = highPrev * noiseEnv * power * 0.5;

      const rumbleFreq = 2 + size * 3;
      const rumble = Math.sin(2 * Math.PI * rumbleFreq * t) * envelope * power * 0.3 * (1 + Math.sin(t * 50) * 0.3);

      output[i] = (sub + trans + rumble) * distAtten;
    }

    const maxVal = Math.max(...output.map(Math.abs)) || 1;
    for (let i = 0; i < numSamples; i++) output[i] /= maxVal;

    return output;
  }

  static catMeow(ctx) {
    const now = ctx.currentTime
    const dur = 0.5
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.25, now)
    masterGain.gain.linearRampToValueAtTime(0.25, now + 0.05)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const carrier = ctx.createOscillator()
    carrier.type = 'sine'
    carrier.frequency.setValueAtTime(500, now)
    carrier.frequency.linearRampToValueAtTime(800, now + 0.15)
    carrier.frequency.linearRampToValueAtTime(600, now + 0.3)
    carrier.frequency.exponentialRampToValueAtTime(400, now + dur)

    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 25
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 30
    lfo.connect(lfoGain)
    lfoGain.connect(carrier.frequency)

    const mod = ctx.createOscillator()
    mod.type = 'sine'
    mod.frequency.value = 220
    const modGain = ctx.createGain()
    modGain.gain.value = 150
    mod.connect(modGain)
    modGain.connect(carrier.frequency)

    carrier.connect(masterGain)
    lfo.start(now)
    mod.start(now)
    carrier.start(now)
    carrier.stop(now + dur)
    lfo.stop(now + dur)
    mod.stop(now + dur)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static birdChirp(ctx) {
    const now = ctx.currentTime
    const dur = 0.3
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.15, now)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const chirps = 4
    for (let i = 0; i < chirps; i++) {
      const t = now + i * (dur / chirps)
      const chirpDur = 0.04
      const carrier = ctx.createOscillator()
      carrier.type = 'sine'
      const baseFreq = 2500 + Math.random() * 1500
      carrier.frequency.setValueAtTime(baseFreq, t)
      carrier.frequency.exponentialRampToValueAtTime(baseFreq * 1.5, t + chirpDur)

      const g = ctx.createGain()
      g.gain.setValueAtTime(0, t)
      g.gain.linearRampToValueAtTime(1, t + 0.005)
      g.gain.exponentialRampToValueAtTime(0.001, t + chirpDur)
      carrier.connect(g)
      g.connect(masterGain)
      carrier.start(t)
      carrier.stop(t + chirpDur)
    }

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static explosion(ctx) {
    const now = ctx.currentTime
    const dur = 1.5
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.5, now)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const sub = ctx.createOscillator()
    sub.type = 'sine'
    sub.frequency.setValueAtTime(40, now)
    sub.frequency.exponentialRampToValueAtTime(15, now + dur)
    const subGain = ctx.createGain()
    subGain.gain.setValueAtTime(0.6, now)
    subGain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    sub.connect(subGain)
    subGain.connect(masterGain)
    sub.start(now)
    sub.stop(now + dur)

    const bufSize = Math.floor(0.5 * ctx.sampleRate)
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufSize; i++) {
      const t = i / ctx.sampleRate
      const env = Math.exp(-t * 8)
      data[i] = (Math.random() * 2 - 1) * env
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    const noiseGain = ctx.createGain()
    noiseGain.gain.setValueAtTime(0.4, now)
    noiseGain.gain.exponentialRampToValueAtTime(0.001, now + 0.5)
    noise.connect(noiseGain)
    noiseGain.connect(masterGain)
    noise.start(now)

    const rumble = ctx.createOscillator()
    rumble.type = 'sawtooth'
    rumble.frequency.setValueAtTime(60, now)
    rumble.frequency.exponentialRampToValueAtTime(10, now + dur)
    const rumbleGain = ctx.createGain()
    rumbleGain.gain.setValueAtTime(0.3, now)
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    rumble.connect(rumbleGain)
    rumbleGain.connect(masterGain)
    rumble.start(now)
    rumble.stop(now + dur)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static footsteps(ctx, surface = 'concrete') {
    const now = ctx.currentTime
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.3, now)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + 0.15)

    const filt = ctx.createBiquadFilter()
    let freq
    switch (surface) {
      case 'wood': freq = 800; break
      case 'metal': freq = 3000; break
      case 'grass': freq = 200; break
      case 'carpet': freq = 150; break
      case 'gravel': freq = 1200; break
      default: freq = 400
    }
    filt.type = 'bandpass'
    filt.frequency.value = freq
    filt.Q.value = 2

    const bufSize = Math.floor(0.05 * ctx.sampleRate)
    const buf = ctx.createBuffer(1, bufSize, ctx.sampleRate)
    const data = buf.getChannelData(0)
    for (let i = 0; i < bufSize; i++) {
      const t = i / ctx.sampleRate
      data[i] = (Math.random() * 2 - 1) * Math.exp(-t * 40)
    }
    const noise = ctx.createBufferSource()
    noise.buffer = buf
    noise.connect(filt)
    filt.connect(masterGain)
    noise.start(now)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static thunder(ctx) {
    const now = ctx.currentTime
    const dur = 2.5
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.01, now)
    masterGain.gain.linearRampToValueAtTime(0.6, now + 0.2)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const lowRumble = ctx.createOscillator()
    lowRumble.type = 'sine'
    lowRumble.frequency.setValueAtTime(35, now)
    lowRumble.frequency.exponentialRampToValueAtTime(15, now + dur)
    const lrGain = ctx.createGain()
    lrGain.gain.setValueAtTime(0.5, now + 0.1)
    lrGain.gain.exponentialRampToValueAtTime(0.001, now + dur)
    lowRumble.connect(lrGain)
    lrGain.connect(masterGain)
    lowRumble.start(now)
    lowRumble.stop(now + dur)

    const crackleDur = 0.3
    const buf = ctx.createBuffer(1, Math.floor(crackleDur * ctx.sampleRate), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) {
      const t = i / ctx.sampleRate
      const env = Math.exp(-t * 15)
      d[i] = (Math.random() * 2 - 1) * env
    }
    const crackle = ctx.createBufferSource()
    crackle.buffer = buf
    const crackleGain = ctx.createGain()
    crackleGain.gain.setValueAtTime(0, now)
    crackleGain.gain.linearRampToValueAtTime(0.5, now + 0.05)
    crackleGain.gain.exponentialRampToValueAtTime(0.001, now + crackleDur)
    crackle.connect(crackleGain)
    crackleGain.connect(masterGain)
    crackle.start(now)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static rain(ctx) {
    const now = ctx.currentTime
    const dur = 3
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.2, now)
    masterGain.gain.linearRampToValueAtTime(0.2, now + dur - 0.1)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const noise = ctx.createOscillator()
    noise.type = 'sawtooth'
    noise.frequency.value = 8000
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.value = 2500
    filt.Q.value = 0.5
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 6
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 1500
    lfo.connect(lfoGain)
    lfoGain.connect(filt.frequency)
    noise.connect(filt)
    filt.connect(masterGain)
    noise.start(now)
    lfo.start(now)
    noise.stop(now + dur)
    lfo.stop(now + dur)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static wind(ctx) {
    const now = ctx.currentTime
    const dur = 4
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0, now)
    masterGain.gain.linearRampToValueAtTime(0.15, now + 1)
    masterGain.gain.linearRampToValueAtTime(0.25, now + 2)
    masterGain.gain.linearRampToValueAtTime(0.1, now + 3)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const noise = ctx.createOscillator()
    noise.type = 'sawtooth'
    noise.frequency.value = 12000
    const filt = ctx.createBiquadFilter()
    filt.type = 'bandpass'
    filt.frequency.value = 400
    filt.Q.value = 2
    const lfo = ctx.createOscillator()
    lfo.type = 'sine'
    lfo.frequency.value = 0.2
    const lfoGain = ctx.createGain()
    lfoGain.gain.value = 300
    lfo.connect(lfoGain)
    lfoGain.connect(filt.frequency)
    noise.connect(filt)
    filt.connect(masterGain)
    noise.start(now)
    lfo.start(now)
    noise.stop(now + dur)
    lfo.stop(now + dur)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }

  static engineHum(ctx) {
    const now = ctx.currentTime
    const dur = 2
    const masterGain = ctx.createGain()
    masterGain.gain.setValueAtTime(0.2, now)
    masterGain.gain.exponentialRampToValueAtTime(0.001, now + dur)

    const saw = ctx.createOscillator()
    saw.type = 'sawtooth'
    saw.frequency.setValueAtTime(80, now)
    saw.frequency.linearRampToValueAtTime(120, now + 0.5)
    saw.frequency.linearRampToValueAtTime(100, now + 1)
    saw.frequency.linearRampToValueAtTime(130, now + 1.5)
    saw.frequency.linearRampToValueAtTime(110, now + dur)
    const sawGain = ctx.createGain()
    sawGain.gain.value = 0.15
    saw.connect(sawGain)
    sawGain.connect(masterGain)

    const sine = ctx.createOscillator()
    sine.type = 'sine'
    sine.frequency.value = 55
    const sineGain = ctx.createGain()
    sineGain.gain.value = 0.25
    sine.connect(sineGain)
    sineGain.connect(masterGain)

    const buzz = ctx.createOscillator()
    buzz.type = 'square'
    buzz.frequency.value = 200
    const buzzGain = ctx.createGain()
    buzzGain.gain.value = 0.05
    buzz.connect(buzzGain)
    buzzGain.connect(masterGain)

    saw.start(now); sine.start(now); buzz.start(now)
    saw.stop(now + dur); sine.stop(now + dur); buzz.stop(now + dur)

    return {
      connect(dest) { masterGain.connect(dest) },
      stop() { try { masterGain.disconnect() } catch {} }
    }
  }
}

// ─── WaveformUtils ────────────────────────────────────────────

class WaveformUtils {
  static normalize(buffer) {
    const maxVal = Math.max(...buffer.map(Math.abs)) || 1;
    const out = new Float32Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) out[i] = buffer[i] / maxVal;
    return out;
  }

  static resample(buffer, fromRate, toRate) {
    const ratio = toRate / fromRate;
    const newLen = Math.floor(buffer.length * ratio);
    const out = new Float32Array(newLen);
    for (let i = 0; i < newLen; i++) {
      const srcIdx = i / ratio;
      const i0 = Math.floor(srcIdx);
      const i1 = Math.min(i0 + 1, buffer.length - 1);
      const frac = srcIdx - i0;
      out[i] = buffer[i0] * (1 - frac) + buffer[i1] * frac;
    }
    return out;
  }

  static mix(buffers, gains) {
    if (buffers.length === 0) return new Float32Array(0);
    const maxLen = Math.max(...buffers.map(b => b.length));
    const out = new Float32Array(maxLen);
    for (let i = 0; i < buffers.length; i++) {
      const g = gains[i] !== undefined ? gains[i] : 1;
      for (let j = 0; j < buffers[i].length; j++) {
        out[j] += buffers[i][j] * g;
      }
    }
    return out;
  }

  static pan(input, angle) {
    const theta = Math.min(Math.PI / 2, Math.max(0, angle));
    const leftGain = Math.cos(theta);
    const rightGain = Math.sin(theta);
    const left = new Float32Array(input.length);
    const right = new Float32Array(input.length);
    for (let i = 0; i < input.length; i++) {
      left[i] = input[i] * leftGain;
      right[i] = input[i] * rightGain;
    }
    return { left, right };
  }

  static applyEnvelope(buffer, type = 'linear', attack = 0.1, release = 0.1) {
    const len = buffer.length;
    const out = new Float32Array(buffer);
    const attackSamples = Math.floor(attack * len);
    const releaseSamples = Math.floor(release * len);

    for (let i = 0; i < attackSamples && i < len; i++) {
      const t = i / attackSamples;
      out[i] *= type === 'log' ? Math.log(1 + t * 9) / Math.log(10) : t;
    }

    for (let i = 0; i < releaseSamples && i < len; i++) {
      const idx = len - 1 - i;
      const t = i / releaseSamples;
      out[idx] *= type === 'log' ? Math.log(1 + (1 - t) * 9) / Math.log(10) : (1 - t);
    }

    return out;
  }

  static convolve(a, b) {
    if (a.length === 0 || b.length === 0) return new Float32Array(0);
    const outLen = a.length + b.length - 1;
    const out = new Float32Array(outLen);
    for (let i = 0; i < a.length; i++) {
      for (let j = 0; j < b.length; j++) {
        out[i + j] += a[i] * b[j];
      }
    }
    return out;
  }

  static fadeIn(buffer, samples) {
    const out = new Float32Array(buffer);
    const n = Math.min(samples, buffer.length);
    for (let i = 0; i < n; i++) {
      out[i] *= i / n;
    }
    return out;
  }

  static fadeOut(buffer, samples) {
    const out = new Float32Array(buffer);
    const n = Math.min(samples, buffer.length);
    for (let i = 0; i < n; i++) {
      out[buffer.length - 1 - i] *= i / n;
    }
    return out;
  }

  static delay(buffer, delayTime, feedback = 0.3, mix = 0.5) {
    const delaySamples = Math.floor(delayTime);
    if (delaySamples <= 0) return new Float32Array(buffer);
    const outLen = buffer.length + delaySamples * 4;
    const out = new Float32Array(outLen);

    for (let i = 0; i < outLen; i++) {
      if (i < buffer.length) out[i] += buffer[i] * (1 - mix);
      if (i >= delaySamples) {
        let fb = 0;
        let power = 1;
        let idx = i - delaySamples;
        let iter = 0;
        while (idx >= 0 && iter < 8) {
          const src = idx < buffer.length ? buffer[idx] : 0;
          fb += src * power;
          power *= feedback;
          idx -= delaySamples;
          iter++;
        }
        out[i] += fb * mix;
      }
    }

    return out;
  }

  static reverb(buffer, ir, mix = 0.5) {
    const conv = WaveformUtils.convolve(buffer, ir);
    const outLen = Math.max(buffer.length, conv.length);
    const out = new Float32Array(outLen);
    for (let i = 0; i < buffer.length; i++) out[i] += buffer[i] * (1 - mix);
    for (let i = 0; i < conv.length; i++) out[i] += conv[i] * mix;
    return out;
  }

  static compress(buffer, threshold = 0.5, ratio = 4) {
    const out = new Float32Array(buffer.length);
    for (let i = 0; i < buffer.length; i++) {
      const absVal = Math.abs(buffer[i]);
      if (absVal > threshold) {
        const gainReduction = threshold + (absVal - threshold) / ratio;
        out[i] = Math.sign(buffer[i]) * gainReduction;
      } else {
        out[i] = buffer[i];
      }
    }
    return out;
  }

  static visualizeFFT(buffer, fftSize = 1024) {
    const N = Math.min(fftSize, buffer.length);
    const real = new Float64Array(N);
    const imag = new Float64Array(N);

    for (let i = 0; i < N; i++) real[i] = buffer[i];

    const halfN = N / 2;
    for (let i = 0; i < N; i++) {
      const angle = -2 * Math.PI * i / N;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      const re = real[i];
      const im = imag[i];
      real[i] = re * cosA - im * sinA;
      imag[i] = re * sinA + im * cosA;
    }

    const magnitude = new Float32Array(halfN);
    for (let i = 0; i < halfN; i++) {
      magnitude[i] = Math.sqrt(real[i] * real[i] + imag[i] * imag[i]) / halfN;
    }

    return magnitude;
  }
}

export { FMSynth, GranularSynth, KarplusStrong, NoiseGen, ModalSynth, FoleyGenerator, WaveformUtils };
