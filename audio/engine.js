// Audio engine — DSP/synthesis with Web Audio bridge
// No external dependencies — pure ESM module

export { AudioEngine, SynthVoice, SoundSource, AudioBus, SpatialAudio, Reverb, Compressor, Analyzer, AmbientLayer, AmbientMixer };

class AudioBus {
  constructor(name, context) {
    this.name = name;
    this.context = context;
    this.gain = context.createGain();
    this.pan = context.createStereoPanner();
    this.effects = [];
    this._input = context.createGain();
    this._output = context.createGain();

    this._input.connect(this.pan);
    this.pan.connect(this.gain);
    this.gain.connect(this._output);
  }

  get input() { return this._input; }
  get output() { return this._output; }

  connect(destination) {
    this._output.disconnect();
    this._output.connect(destination);
  }

  disconnect() {
    this._output.disconnect();
  }

  setVolume(v) {
    const val = Math.max(0, Math.min(1, v));
    this.gain.gain.setValueAtTime(val, this.context.currentTime);
  }

  setPan(v) {
    const val = Math.max(-1, Math.min(1, v));
    this.pan.pan.setValueAtTime(val, this.context.currentTime);
  }

  addEffect(node) {
    this.effects.push(node);
    this._rebuildChain();
  }

  removeEffect(node) {
    const idx = this.effects.indexOf(node);
    if (idx !== -1) {
      this.effects.splice(idx, 1);
      this._rebuildChain();
    }
  }

  _rebuildChain() {
    this._input.disconnect();
    this._input.connect(this.pan);
    this.pan.disconnect();
    this.pan.connect(this.gain);
    this.gain.disconnect();

    if (this.effects.length === 0) {
      this.gain.connect(this._output);
      return;
    }

    let prev = this.gain;
    for (const fx of this.effects) {
      prev.connect(fx);
      prev = fx;
    }
    prev.connect(this._output);
  }
}

class SynthVoice {
  constructor(context, options = {}) {
    this.context = context;
    this.frequency = options.frequency ?? 440;
    this.gain = options.gain ?? 0.3;
    this.type = options.type ?? 'sine';
    this.attack = options.attack ?? 0.01;
    this.decay = options.decay ?? 0.1;
    this.sustain = options.sustain ?? 0.7;
    this.release = options.release ?? 0.3;
    this.vibrato = { depth: options.vibratoDepth ?? 0, speed: options.vibratoSpeed ?? 5 };
    this.filter = {
      type: options.filterType ?? 'lowpass',
      frequency: options.filterFreq ?? 12000,
      resonance: options.filterResonance ?? 1
    };

    this._osc = null;
    this._gainNode = null;
    this._filterNode = null;
    this._lfo = null;
    this._outputNode = context.createGain();
    this._outputNode.gain.value = 1;

    this._running = false;
  }

  noteOn(freq, velocity = 1, time) {
    if (this._running) this.noteOff();
    const ctx = this.context;
    const t = time ?? ctx.currentTime;
    const freqVal = freq ?? this.frequency;
    const vel = Math.max(0, Math.min(1, velocity));

    this._gainNode = ctx.createGain();
    this._gainNode.gain.setValueAtTime(0, t);

    const totalGain = this.gain * vel;
    this._gainNode.gain.linearRampToValueAtTime(totalGain, t + this.attack);
    this._gainNode.gain.linearRampToValueAtTime(totalGain * this.sustain, t + this.attack + this.decay);

    this._filterNode = ctx.createBiquadFilter();
    this._filterNode.type = this.filter.type;
    this._filterNode.frequency.setValueAtTime(this.filter.frequency, t);
    this._filterNode.Q.setValueAtTime(this.filter.resonance, t);

    if (this.type === 'noise') {
      this._noiseSource(ctx, t, totalGain);
    } else if (this.type === 'fm') {
      this._fmSource(ctx, freqVal, t, totalGain);
    } else {
      this._osc = ctx.createOscillator();
      this._osc.type = this.type;
      this._osc.frequency.setValueAtTime(freqVal, t);

      if (this.vibrato.depth > 0) {
        this._lfo = ctx.createOscillator();
        this._lfo.type = 'sine';
        this._lfo.frequency.value = this.vibrato.speed;
        const lfoGain = ctx.createGain();
        lfoGain.gain.value = this.vibrato.depth;
        this._lfo.connect(lfoGain);
        lfoGain.connect(this._osc.frequency);
        this._lfo.start(t);
      }

      this._osc.connect(this._filterNode);
      this._filterNode.connect(this._gainNode);
      this._gainNode.connect(this._outputNode);
      this._osc.start(t);
    }

    this._running = true;
    this._noteOnTime = t;
  }

  _noiseSource(ctx, t, totalGain) {
    const bufferSize = ctx.sampleRate * 0.1;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    this._osc = source;

    source.connect(this._filterNode);
    this._filterNode.connect(this._gainNode);
    this._gainNode.connect(this._outputNode);
    source.start(t);
  }

  _fmSource(ctx, freq, t, totalGain) {
    const mod = ctx.createOscillator();
    mod.type = 'sine';
    mod.frequency.value = freq * 2;
    const modGain = ctx.createGain();
    modGain.gain.value = freq * 1.5;

    const carrier = ctx.createOscillator();
    carrier.type = 'sine';
    carrier.frequency.value = freq;

    mod.connect(modGain);
    modGain.connect(carrier.frequency);

    this._osc = carrier;
    this._lfo = mod;

    carrier.connect(this._filterNode);
    this._filterNode.connect(this._gainNode);
    this._gainNode.connect(this._outputNode);

    mod.start(t);
    carrier.start(t);
  }

  noteOff(time) {
    if (!this._running) return;
    const ctx = this.context;
    const t = time ?? ctx.currentTime;

    if (this._gainNode) {
      const currentGain = this._gainNode.gain.value;
      this._gainNode.gain.cancelScheduledValues(t);
      this._gainNode.gain.setValueAtTime(currentGain, t);
      this._gainNode.gain.linearRampToValueAtTime(0, t + this.release);
    }

    const stopT = t + this.release + 0.01;
    if (this._osc && this._osc.stop) {
      this._osc.stop(stopT);
    }
    if (this._lfo && this._lfo.stop) {
      this._lfo.stop(stopT);
    }

    if (this._osc) {
      this._osc.onended = () => {
        this._cleanup();
      };
    }

    this._running = false;
  }

  _cleanup() {
    try {
      if (this._osc) { this._osc.disconnect(); this._osc = null; }
      if (this._lfo) { this._lfo.disconnect(); this._lfo = null; }
      if (this._filterNode) { this._filterNode.disconnect(); this._filterNode = null; }
      if (this._gainNode) { this._gainNode.disconnect(); this._gainNode = null; }
    } catch (_) { /* already disposed */ }
  }

  setFrequency(freq) {
    this.frequency = freq;
    if (this._osc && this._osc.frequency) {
      this._osc.frequency.setValueAtTime(freq, this.context.currentTime);
    }
  }

  setParameter(param, value) {
    switch (param) {
      case 'type': this.type = value; break;
      case 'gain': this.gain = value; break;
      case 'vibratoDepth': this.vibrato.depth = value; break;
      case 'vibratoSpeed': this.vibrato.speed = value; break;
      case 'filterType': this.filter.type = value; if (this._filterNode) this._filterNode.type = value; break;
      case 'filterFreq': this.filter.frequency = value; if (this._filterNode) this._filterNode.frequency.setValueAtTime(value, this.context.currentTime); break;
      case 'filterResonance': this.filter.resonance = value; if (this._filterNode) this._filterNode.Q.setValueAtTime(value, this.context.currentTime); break;
    }
  }

  setEnvelope(attack, decay, sustain, release) {
    this.attack = attack;
    this.decay = decay;
    this.sustain = sustain;
    this.release = release;
  }

  connect(destination) {
    this._outputNode.disconnect();
    this._outputNode.connect(destination);
  }

  disconnect() {
    this._outputNode.disconnect();
  }

  dispose() {
    if (this._running) {
      try { this.noteOff(this.context.currentTime); } catch (_) { /* non-fatal */ }
    }
    this._cleanup();
    this._outputNode.disconnect();
  }
}

class SoundSource {
  constructor(context, options = {}) {
    this.context = context;
    this.buffer = null;
    this.loop = options.loop ?? false;
    this.loopStart = options.loopStart ?? 0;
    this.loopEnd = options.loopEnd ?? 0;
    this.playbackRate = options.playbackRate ?? 1;
    this._source = null;
    this._outputNode = context.createGain();
    this._outputNode.gain.value = 1;
  }

  async load(url) {
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Failed to load ${url}: ${resp.status}`);
    const arrayBuffer = await resp.arrayBuffer();
    return this.loadBuffer(arrayBuffer);
  }

  async loadBuffer(arrayBuffer) {
    this.buffer = await this.context.decodeAudioData(arrayBuffer.slice(0));
  }

  createFromGenerated(samples, sampleRate) {
    const buffer = this.context.createBuffer(1, samples.length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      data[i] = samples[i];
    }
    this.buffer = buffer;
  }

  play(time, offset, duration) {
    if (!this.buffer) return null;
    const ctx = this.context;
    const t = time ?? ctx.currentTime;
    const off = offset ?? 0;
    const dur = duration ?? this.buffer.duration - off;

    this.stop();

    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    source.loop = this.loop;
    source.loopStart = this.loopStart;
    source.loopEnd = this.loopEnd;
    source.playbackRate.setValueAtTime(this.playbackRate, t);

    source.connect(this._outputNode);
    source.start(t, off, dur);

    this._source = source;
    return source;
  }

  stop() {
    if (this._source) {
      try { this._source.stop(); } catch (_) { /* non-fatal */ }
      try { this._source.disconnect(); } catch (_) { /* non-fatal */ }
      this._source = null;
    }
  }

  setPlaybackRate(rate) {
    this.playbackRate = rate;
    if (this._source) {
      this._source.playbackRate.setValueAtTime(rate, this.context.currentTime);
    }
  }

  setLoop(loop, start, end) {
    this.loop = loop;
    if (start !== undefined) this.loopStart = start;
    if (end !== undefined) this.loopEnd = end;
  }

  connect(destination) {
    this._outputNode.disconnect();
    this._outputNode.connect(destination);
  }

  dispose() {
    this.stop();
    this.buffer = null;
    this._outputNode.disconnect();
  }
}

class SpatialAudio {
  constructor(context, options = {}) {
    this.context = context;
    this.panner = context.createPanner();
    this.position = { x: options.x ?? 0, y: options.y ?? 0, z: options.z ?? 0 };
    this.orientation = { x: options.ox ?? 0, y: options.oy ?? 0, z: options.oz ?? -1 };
    this.coneInnerAngle = options.coneInnerAngle ?? 360;
    this.coneOuterAngle = options.coneOuterAngle ?? 360;
    this.coneOuterGain = options.coneOuterGain ?? 0;
    this.distanceModel = options.distanceModel ?? 'inverse';
    this.maxDistance = options.maxDistance ?? 10000;
    this.refDistance = options.refDistance ?? 1;
    this.rolloffFactor = options.rolloffFactor ?? 1;

    this._input = context.createGain();

    this._applySettings();
    this._input.connect(this.panner);
  }

  _applySettings() {
    const p = this.panner;
    p.positionX.value = this.position.x;
    p.positionY.value = this.position.y;
    p.positionZ.value = this.position.z;
    p.orientationX.value = this.orientation.x;
    p.orientationY.value = this.orientation.y;
    p.orientationZ.value = this.orientation.z;
    p.coneInnerAngle = this.coneInnerAngle;
    p.coneOuterAngle = this.coneOuterAngle;
    p.coneOuterGain = this.coneOuterGain;
    p.distanceModel = this.distanceModel;
    p.maxDistance = this.maxDistance;
    p.refDistance = this.refDistance;
    p.rolloffFactor = this.rolloffFactor;
  }

  setPosition(x, y, z) {
    this.position.x = x; this.position.y = y; this.position.z = z;
    this.panner.positionX.setValueAtTime(x, this.context.currentTime);
    this.panner.positionY.setValueAtTime(y, this.context.currentTime);
    this.panner.positionZ.setValueAtTime(z, this.context.currentTime);
  }

  setOrientation(x, y, z) {
    this.orientation.x = x; this.orientation.y = y; this.orientation.z = z;
    this.panner.orientationX.setValueAtTime(x, this.context.currentTime);
    this.panner.orientationY.setValueAtTime(y, this.context.currentTime);
    this.panner.orientationZ.setValueAtTime(z, this.context.currentTime);
  }

  setCone(innerAngle, outerAngle, outerGain) {
    this.coneInnerAngle = innerAngle;
    this.coneOuterAngle = outerAngle;
    this.coneOuterGain = outerGain;
    this.panner.coneInnerAngle = innerAngle;
    this.panner.coneOuterAngle = outerAngle;
    this.panner.coneOuterGain = outerGain;
  }

  setDistanceModel(model) {
    this.distanceModel = model;
    this.panner.distanceModel = model;
  }

  setMaxDistance(d) {
    this.maxDistance = d;
    this.panner.maxDistance = d;
  }

  setRolloff(factor) {
    this.rolloffFactor = factor;
    this.panner.rolloffFactor = factor;
  }

  connect(destination) {
    this.panner.disconnect();
    this.panner.connect(destination);
  }

  disconnect() {
    this.panner.disconnect();
  }

  positionSource(x, y, z, audioData) {
    const distance = Math.sqrt(x * x + y * y + z * z);
    const refDist = this.refDistance;
    const rolloff = this.rolloffFactor;
    let attenuation;
    switch (this.distanceModel) {
      case 'linear':
        attenuation = Math.max(0, 1 - rolloff * (distance - refDist) / (this.maxDistance - refDist));
        break;
      case 'exponential':
        attenuation = distance <= refDist ? 1 : Math.pow(refDist / distance, rolloff);
        break;
      default:
        attenuation = refDist / (refDist + rolloff * (distance - refDist));
    }
    const azimuth = Math.atan2(x, -z);
    const pan = Math.max(-1, Math.min(1, Math.sin(azimuth)));
    const elevation = Math.atan2(y, Math.sqrt(x * x + z * z));
    const out = new Float32Array(audioData.length);
    for (let i = 0; i < audioData.length; i++) {
      const elevationBoost = 1 + 0.2 * Math.sin(elevation);
      out[i] = audioData[i] * attenuation * elevationBoost;
    }
    return { samples: out, pan, attenuation };
  }

  applyHRTF(audioData, azimuth, elevation) {
    const speedOfSound = 343;
    const headRadius = 0.087;
    const itdSeconds = (headRadius * 2 / speedOfSound) * Math.sin(azimuth);
    const itdSamples = Math.round(itdSeconds * this.context.sampleRate);
    const headShadow = 0.5 + 0.5 * Math.cos(elevation);
    const lowFreqGain = 1 + 0.3 * Math.abs(Math.sin(azimuth));
    const highFreqAtten = 1 - 0.4 * Math.max(0, Math.sin(azimuth));
    const out = new Float32Array(audioData.length);
    const delayL = Math.max(0, itdSamples);
    const delayR = Math.max(0, -itdSamples);
    for (let i = 0; i < audioData.length; i++) {
      const delayedIdx = i - (itdSamples > 0 ? delayL : delayR);
      if (delayedIdx < 0 || delayedIdx >= audioData.length) continue;
      const sample = audioData[delayedIdx];
      const leftGain = lowFreqGain * (1 + 0.2 * Math.cos(azimuth)) * headShadow;
      const rightGain = highFreqAtten * (1 + 0.2 * Math.cos(azimuth + Math.PI)) * headShadow;
      out[i] = sample * (leftGain + rightGain) * 0.5;
    }
    return out;
  }

  createReverbRoom(size = 10, damping = 0.5) {
    const rt60 = Math.max(0.1, size * damping * 0.5);
    const length = Math.ceil(rt60 * this.context.sampleRate);
    const irLength = Math.min(length, this.context.sampleRate * 4);
    const ir = new Float32Array(irLength);
    const earlyReflections = [
      size * 0.001, size * 0.003, size * 0.007, size * 0.012, size * 0.02
    ];
    for (let i = 0; i < irLength; i++) {
      const t = i / this.context.sampleRate;
      const env = Math.exp(-6.91 * t / rt60);
      const noise = Math.random() * 2 - 1;
      const density = 1 - Math.exp(-t * 50);
      let sample = noise * density * env;
      for (const delay of earlyReflections) {
        const idx = Math.round(delay * this.context.sampleRate);
        if (i === idx) sample += env * 0.3 * (Math.random() * 2 - 1);
      }
      ir[i] = sample * 0.5;
    }
    return ir;
  }

  dispose() {
    this._input.disconnect();
    this.panner.disconnect();
  }
}

class Reverb {
  constructor(context, options = {}) {
    this.context = context;
    this.decay = options.decay ?? 1.5;
    this.preDelay = options.preDelay ?? 20;
    this.diffusion = options.diffusion ?? 0.5;
    this.mix = options.mix ?? 0.3;
    this.type = options.type ?? 'algorithmic';
    this._dryGain = context.createGain();
    this._wetGain = context.createGain();
    this._convolver = null;
    this._input = context.createGain();

    this._dryGain.gain.value = 1 - this.mix;
    this._wetGain.gain.value = this.mix;

    this._buildConvolver();
  }

  _buildConvolver() {
    if (this._convolver) {
      try { this._convolver.disconnect(); } catch (_) { /* non-fatal */ }
    }
    this._convolver = this.context.createConvolver();
    this._convolver.buffer = this.generateIR(this.decay, this.context.sampleRate);
    this._route();
  }

  generateIR(decay, sampleRate) {
    const rt60 = Math.max(0.1, decay);
    const length = Math.ceil(rt60 * sampleRate);
    const buffer = this.context.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const env = Math.exp(-6.91 * t / rt60);
        const noise = Math.random() * 2 - 1;

        // Schroeder-style diffused noise — add some early reflection density
        const density = 1 - Math.exp(-t * 50);
        const sample = noise * density + (Math.random() * 2 - 1) * (1 - density) * 0.3;
        data[i] = sample * env * 0.5 + (ch === 0 ? 1 : -1) * sample * env * 0.1 * (1 - t / rt60);
      }
    }
    return buffer;
  }

  _route() {
    this._input.disconnect();
    this._dryGain.disconnect();
    this._wetGain.disconnect();
    this._convolver.disconnect();

    this._input.connect(this._dryGain);
    this._input.connect(this._convolver);
    this._convolver.connect(this._wetGain);
  }

  setDecay(t) {
    this.decay = t;
    this._buildConvolver();
  }

  setMix(m) {
    this.mix = Math.max(0, Math.min(1, m));
    this._dryGain.gain.setValueAtTime(1 - this.mix, this.context.currentTime);
    this._wetGain.gain.setValueAtTime(this.mix, this.context.currentTime);
  }

  setType(type) {
    this.type = type;
    this._buildConvolver();
  }

  connect(source, destination) {
    source.connect(this._input);
    this._dryGain.connect(destination);
    this._wetGain.connect(destination);
  }

  dispose() {
    try { this._input.disconnect(); } catch (_) { /* non-fatal */ }
    try { this._dryGain.disconnect(); } catch (_) { /* non-fatal */ }
    try { this._wetGain.disconnect(); } catch (_) { /* non-fatal */ }
    try { if (this._convolver) this._convolver.disconnect(); } catch (_) { /* non-fatal */ }
  }
}

class Compressor {
  constructor(context, options = {}) {
    this.context = context;
    this.threshold = options.threshold ?? -24;
    this.ratio = options.ratio ?? 4;
    this.attack = options.attack ?? 0.003;
    this.release = options.release ?? 0.25;
    this.knee = options.knee ?? 30;
    this.makeupGain = options.makeupGain ?? 0;

    this._node = context.createDynamicsCompressor();
    this._applyParams();
  }

  _applyParams() {
    this._node.threshold.setValueAtTime(this.threshold, this.context.currentTime);
    this._node.ratio.setValueAtTime(this.ratio, this.context.currentTime);
    this._node.attack.setValueAtTime(this.attack, this.context.currentTime);
    this._node.release.setValueAtTime(this.release, this.context.currentTime);
    this._node.knee.setValueAtTime(this.knee, this.context.currentTime);
  }

  connect(source, destination) {
    source.connect(this._node);
    this._node.connect(destination);
  }

  setThreshold(db) { this.threshold = db; this._node.threshold.setValueAtTime(db, this.context.currentTime); }
  setRatio(r) { this.ratio = r; this._node.ratio.setValueAtTime(r, this.context.currentTime); }
  setAttack(a) { this.attack = a; this._node.attack.setValueAtTime(a, this.context.currentTime); }
  setRelease(r) { this.release = r; this._node.release.setValueAtTime(r, this.context.currentTime); }

  dispose() {
    this._node.disconnect();
  }
}

class Analyzer {
  constructor(context, options = {}) {
    this.context = context;
    this.fftSize = options.fftSize ?? 2048;
    this.smoothingTimeConstant = options.smoothingTimeConstant ?? 0.8;
    this._node = context.createAnalyser();
    this._node.fftSize = this.fftSize;
    this._node.smoothingTimeConstant = this.smoothingTimeConstant;
    this._bufferLength = this._node.frequencyBinCount;
    this._data = new Uint8Array(this._bufferLength);
    this._timeData = new Uint8Array(this._bufferLength);
  }

  get data() { return this._data; }

  getFrequencyData() {
    this._node.getByteFrequencyData(this._data);
    return this._data;
  }

  getTimeDomainData() {
    this._node.getByteTimeDomainData(this._timeData);
    return this._timeData;
  }

  getAverageFrequency() {
    this._node.getByteFrequencyData(this._data);
    let sum = 0;
    for (let i = 0; i < this._data.length; i++) sum += this._data[i];
    return sum / this._data.length;
  }

  getPeakFrequency() {
    this._node.getByteFrequencyData(this._data);
    let maxVal = 0;
    let maxIdx = 0;
    for (let i = 0; i < this._data.length; i++) {
      if (this._data[i] > maxVal) {
        maxVal = this._data[i];
        maxIdx = i;
      }
    }
    const sampleRate = this.context.sampleRate;
    return (maxIdx / this._bufferLength) * (sampleRate / 2);
  }

  getRMS() {
    this._node.getByteTimeDomainData(this._timeData);
    let sumSq = 0;
    const len = this._timeData.length;
    for (let i = 0; i < len; i++) {
      const normalized = (this._timeData[i] - 128) / 128;
      sumSq += normalized * normalized;
    }
    return Math.sqrt(sumSq / len);
  }

  connect(source) {
    source.connect(this._node);
  }

  disconnect() {
    this._node.disconnect();
  }

  dispose() {
    this._node.disconnect();
    this._data = null;
    this._timeData = null;
  }
}

class AmbientLayer {
  constructor(name, options = {}) {
    this.name = name;
    this.frequency = options.frequency ?? 440;
    this.q = options.q ?? 1;
    this.gain = options.gain ?? 0.5;
    this.modRate = options.modRate ?? 0.5;
    this.modDepth = options.modDepth ?? 0.3;
  }

  generate(duration, sampleRate = 44100) {
    const length = Math.ceil(duration * sampleRate);
    const out = new Float32Array(length);
    const detuneSpread = 0.003;
    const partials = 5;

    for (let i = 0; i < length; i++) {
      const t = i / sampleRate;
      const modEnv = 1 - this.modDepth + this.modDepth * Math.sin(2 * Math.PI * this.modRate * t);
      let sample = 0;
      for (let p = 0; p < partials; p++) {
        const detune = 1 + (p - Math.floor(partials / 2)) * detuneSpread;
        const partialGain = this.gain / (p + 1);
        sample += partialGain * Math.sin(2 * Math.PI * this.frequency * detune * t);
      }
      out[i] = sample * modEnv;
    }
    return out;
  }
}

class AmbientMixer {
  constructor() {
    this.layers = new Map();
  }

  addLayer(layer, volume = 0.5) {
    if (!(layer instanceof AmbientLayer)) {
      throw new Error('layer must be an AmbientLayer instance');
    }
    this.layers.set(layer.name, { layer, volume, _currentVol: volume, _fadeTarget: volume });
  }

  removeLayer(name) {
    this.layers.delete(name);
  }

  setVolume(name, vol) {
    const entry = this.layers.get(name);
    if (!entry) throw new Error(`Layer 'project' not found`);
    entry.volume = Math.max(0, Math.min(1, vol));
    entry._currentVol = entry.volume;
    entry._fadeTarget = entry.volume;
  }

  fadeIn(name, duration, sampleRate = 44100) {
    const entry = this.layers.get(name);
    if (!entry) throw new Error(`Layer 'project' not found`);
    entry._fadeTarget = entry.volume;
    entry._currentVol = 0;
    entry._fadeDuration = duration;
    entry._fadeStart = 0;
    entry._fadingIn = true;
  }

  fadeOut(name, duration, sampleRate = 44100) {
    const entry = this.layers.get(name);
    if (!entry) throw new Error(`Layer 'project' not found`);
    entry._fadeTarget = 0;
    entry._fadeDuration = duration;
    entry._fadeStart = 0;
    entry._fadingIn = false;
  }

  mix(duration, sampleRate = 44100) {
    const length = Math.ceil(duration * sampleRate);
    const mixed = new Float32Array(length);

    for (const [, entry] of this.layers) {
      const layerSamples = entry.layer.generate(duration, sampleRate);
      const fadeSamples = Math.ceil((entry._fadeDuration || 0) * sampleRate);

      for (let i = 0; i < length; i++) {
        let vol = entry._currentVol;
        if (entry._fadingIn && i < fadeSamples && fadeSamples > 0) {
          const target = entry._fadeTarget;
          vol = target * (i / fadeSamples);
        } else if (!entry._fadingIn && i < fadeSamples && fadeSamples > 0) {
          const startVol = entry._currentVol;
          vol = startVol * (1 - i / fadeSamples);
          if (i === fadeSamples - 1) entry._currentVol = 0;
        }
        mixed[i] += layerSamples[i] * vol;
      }
    }

    let peak = 0;
    for (let i = 0; i < length; i++) {
      const abs = Math.abs(mixed[i]);
      if (abs > peak) peak = abs;
    }
    if (peak > 1) {
      const scale = 0.95 / peak;
      for (let i = 0; i < length; i++) mixed[i] *= scale;
    }

    return mixed;
  }
}

class AudioEngine {
  constructor(sampleRate = 44100) {
    this.sampleRate = sampleRate;
    this.masterVolume = 0.8;
    this.buses = [];
    this.context = null;
    this._masterGain = null;
    this._initialized = false;
  }

  init() {
    if (this._initialized && this.context) return this.context;

    const ctx = new AudioContext({ sampleRate: this.sampleRate });
    this.context = ctx;
    this.sampleRate = ctx.sampleRate;
    this._masterGain = ctx.createGain();
    this._masterGain.gain.value = this.masterVolume;
    this._masterGain.connect(ctx.destination);
    this._initialized = true;

    return ctx;
  }

  createBus(name) {
    if (!this.context) this.init();
    const existing = this.getBus(name);
    if (existing) return existing;

    const bus = new AudioBus(name, this.context);
    bus.connect(this._masterGain);
    this.buses.push(bus);
    return bus;
  }

  getBus(name) {
    return this.buses.find(b => b.name === name) ?? null;
  }

  masterOutput() {
    if (!this.context) this.init();
    return this._masterGain;
  }

  playTone(freq, duration, type = 'sine', volume = 0.3) {
    if (!this.context) this.init();
    const voice = new SynthVoice(this.context, { type, gain: volume });
    voice.connect(this._masterGain);
    voice.noteOn(freq);
    setTimeout(() => {
      voice.noteOff(this.context.currentTime);
      setTimeout(() => voice.dispose(), 500);
    }, duration * 1000);
  }

  setMasterVolume(v) {
    this.masterVolume = Math.max(0, Math.min(1, v));
    if (this._masterGain) {
      this._masterGain.gain.setValueAtTime(this.masterVolume, this.context.currentTime);
    }
  }

  resume() {
    if (this.context && this.context.state === 'suspended') {
      return this.context.resume();
    }
    return Promise.resolve();
  }

  suspend() {
    if (this.context) return this.context.suspend();
  }

  _seededRandom(seed) {
    let s = seed;
    return function() {
      s = (s * 1664525 + 1013904223) & 0xFFFFFFFF;
      return (s >>> 0) / 0xFFFFFFFF;
    };
  }

  _applyLowPass(samples, cutoff, sampleRate) {
    const rc = 1 / (2 * Math.PI * cutoff);
    const dt = 1 / sampleRate;
    const alpha = dt / (rc + dt);
    const out = new Float32Array(samples.length);
    out[0] = samples[0];
    for (let i = 1; i < samples.length; i++) {
      out[i] = out[i - 1] + alpha * (samples[i] - out[i - 1]);
    }
    return out;
  }

  _applyBandPass(samples, center, q, sampleRate) {
    const w0 = 2 * Math.PI * center / sampleRate;
    const alpha = Math.sin(w0) / (2 * q);
    const b0 = alpha;
    const b1 = 0;
    const b2 = -alpha;
    const a0 = 1 + alpha;
    const a1 = -2 * Math.cos(w0);
    const a2 = 1 - alpha;
    const out = new Float32Array(samples.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < samples.length; i++) {
      const x = samples[i];
      out[i] = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x; y2 = y1; y1 = out[i];
    }
    return out;
  }

  generateWind(duration) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const noise = new Float32Array(length);
    let last = 0;
    for (let i = 0; i < length; i++) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
      noise[i] = last;
    }
    const sweepLen = Math.floor(sr * 0.5);
    const sweep = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const phase = (i % sweepLen) / sweepLen;
      const cutoff = 200 + 600 * (0.5 + 0.5 * Math.sin(2 * Math.PI * phase));
      sweep[i] = noise[i] * (0.3 + 0.2 * Math.sin(2 * Math.PI * 0.1 * i / sr));
    }
    for (let i = 1; i < length; i++) {
      const t = i / sr;
      const mod = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.15 * t));
      sweep[i] *= mod;
    }
    return this._applyLowPass(sweep, 800, sr);
  }

  generateBirds(duration, seed = 42) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const out = new Float32Array(length);
    const rand = this._seededRandom(seed);
    const numChirps = Math.floor(duration * 3 + rand() * 10);
    for (let c = 0; c < numChirps; c++) {
      const startSample = Math.floor(rand() * length);
      const chirpDuration = 0.05 + rand() * 0.15;
      const chirpSamples = Math.floor(chirpDuration * sr);
      const startFreq = 2000 + rand() * 4000;
      const endFreq = startFreq + (rand() > 0.5 ? 1 : -1) * (500 + rand() * 2000);
      const amp = 0.1 + rand() * 0.2;
      for (let i = 0; i < chirpSamples && (startSample + i) < length; i++) {
        const t = i / sr;
        const frac = i / chirpSamples;
        const freq = startFreq + (endFreq - startFreq) * frac;
        const env = Math.sin(Math.PI * frac);
        const vibrato = 1 + 0.02 * Math.sin(2 * Math.PI * 30 * t);
        out[startSample + i] += amp * env * Math.sin(2 * Math.PI * freq * vibrato * t);
      }
    }
    return this._applyBandPass(out, 3500, 2, sr);
  }

  generateWater(duration) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const noise = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      noise[i] = Math.random() * 2 - 1;
    }
    const filtered = this._applyBandPass(noise, 800, 1.5, sr);
    const out = new Float32Array(length);
    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const am1 = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.7 * t);
      const am2 = 0.3 + 0.7 * Math.sin(2 * Math.PI * 1.3 * t + 1.2);
      out[i] = filtered[i] * am1 * am2 * 0.5;
    }
    const rand = this._seededRandom(7);
    const numBubbles = Math.floor(duration * 8);
    for (let b = 0; b < numBubbles; b++) {
      const pos = Math.floor(rand() * length);
      const clickLen = Math.floor(0.002 * sr);
      const clickFreq = 600 + rand() * 2000;
      for (let i = 0; i < clickLen && (pos + i) < length; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 2000);
        out[pos + i] += 0.15 * env * Math.sin(2 * Math.PI * clickFreq * t);
      }
    }
    return out;
  }

  generateCrickets(duration, seed = 99) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const out = new Float32Array(length);
    const rand = this._seededRandom(seed);
    const numTrains = 3 + Math.floor(rand() * 5);
    for (let tr = 0; tr < numTrains; tr++) {
      const freq = 4000 + rand() * 4000;
      const trainStart = Math.floor(rand() * length * 0.8);
      const trainDuration = 0.5 + rand() * 2;
      const trainSamples = Math.floor(trainDuration * sr);
      const pulseRate = 8 + rand() * 20;
      const amp = 0.05 + rand() * 0.1;
      for (let i = 0; i < trainSamples && (trainStart + i) < length; i++) {
        const t = i / sr;
        const pulsePhase = (i / sr) * pulseRate;
        const pulseEnv = Math.exp(-((pulsePhase % 1) * 8));
        const trainEnv = Math.sin(Math.PI * i / trainSamples);
        out[trainStart + i] += amp * pulseEnv * trainEnv * Math.sin(2 * Math.PI * freq * t);
      }
    }
    return out;
  }

  generateRain(duration) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const out = new Float32Array(length);
    const density = 0.3;
    for (let i = 0; i < length; i++) {
      if (Math.random() < density) {
        const burstLen = Math.floor((0.005 + Math.random() * 0.02) * sr);
        const burstAmp = 0.05 + Math.random() * 0.15;
        for (let j = 0; j < burstLen && (i + j) < length; j++) {
          const env = Math.exp(-j / (burstLen * 0.3));
          out[i + j] += burstAmp * env * (Math.random() * 2 - 1);
        }
      }
    }
    for (let i = 0; i < length; i++) {
      out[i] += (Math.random() * 2 - 1) * 0.02;
    }
    return this._applyLowPass(out, 4000, sr);
  }

  generateThunder(duration, seed = 123) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const out = new Float32Array(length);
    const rand = this._seededRandom(seed);
    const numStrikes = 1 + Math.floor(rand() * 3);
    for (let s = 0; s < numStrikes; s++) {
      const strikePos = Math.floor(rand() * length * 0.7);
      const attackLen = Math.floor((0.01 + rand() * 0.03) * sr);
      const decayLen = Math.floor((1 + rand() * 3) * sr);
      const amp = 0.3 + rand() * 0.5;
      for (let i = 0; i < attackLen && (strikePos + i) < length; i++) {
        const frac = i / attackLen;
        out[strikePos + i] += amp * frac * (Math.random() * 2 - 1);
      }
      for (let i = 0; i < decayLen && (strikePos + attackLen + i) < length; i++) {
        const t = i / sr;
        const env = Math.exp(-t * 1.5);
        const rumble = Math.sin(2 * Math.PI * (30 + 20 * Math.sin(2 * Math.PI * 0.3 * t)) * t);
        out[strikePos + attackLen + i] += amp * env * (rumble * 0.7 + (Math.random() * 2 - 1) * 0.3);
      }
    }
    return this._applyLowPass(out, 200, sr);
  }

  generateForestAmbient(duration, seed = 256) {
    const sr = this.sampleRate;
    const length = Math.ceil(duration * sr);
    const rand = this._seededRandom(seed);
    const wind = this.generateWind(duration);
    const birds = this.generateBirds(duration, Math.floor(rand() * 10000));
    const crickets = this.generateCrickets(duration, Math.floor(rand() * 10000));
    const out = new Float32Array(length);
    const windVol = 0.4;
    const birdsVol = 0.15;
    const cricketsVol = 0.08;
    for (let i = 0; i < length; i++) {
      const t = i / sr;
      const windMod = 0.6 + 0.4 * Math.sin(2 * Math.PI * 0.05 * t);
      out[i] = wind[i] * windVol * windMod + birds[i] * birdsVol + crickets[i] * cricketsVol;
    }
    let peak = 0;
    for (let i = 0; i < length; i++) {
      const abs = Math.abs(out[i]);
      if (abs > peak) peak = abs;
    }
    if (peak > 0.95) {
      const scale = 0.9 / peak;
      for (let i = 0; i < length; i++) out[i] *= scale;
    }
    return out;
  }

  dispose() {
    for (const bus of this.buses) {
      bus.disconnect();
    }
    this.buses = [];

    if (this._masterGain) {
      this._masterGain.disconnect();
      this._masterGain = null;
    }

    if (this.context) {
      this.context.close().catch(() => {});
      this.context = null;
    }

    this._initialized = false;
  }
}
