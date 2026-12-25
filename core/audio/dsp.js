export class DSPNode {
  constructor(id, type, params = {}) {
    this.id = id;
    this.type = type;
    this.params = { ...defaultParams(type), ...params };
    this.inputs = [];
    this.outputs = [];
    this.outputBuffer = null;
    this.outputCount = 0;
    this.automations = {};
    this._internalState = {};
  }

  process(inputBuffers, sampleRate) {
    applyAutomations(this, sampleRate);
    switch (this.type) {
      case 'oscillator':
        return processOscillator(this, sampleRate);
      case 'gain':
        return processGain(this, inputBuffers);
      case 'filter':
        return processFilter(this, inputBuffers, sampleRate);
      case 'delay':
        return processDelay(this, inputBuffers, sampleRate);
      case 'reverb':
        return processReverb(this, inputBuffers, sampleRate);
      case 'compressor':
        return processCompressor(this, inputBuffers, sampleRate);
      case 'eq':
        return processEQ(this, inputBuffers, sampleRate);
      case 'analyzer':
        return processAnalyzer(this, inputBuffers);
      case 'audiobuffer':
        return processAudioBuffer(this, sampleRate);
      case 'output':
        return processOutput(this, inputBuffers);
      default:
        return inputBuffers;
    }
  }
}

function defaultParams(type) {
  switch (type) {
    case 'oscillator':
      return { waveform: 'sine', frequency: 440, detune: 0, phase: 0 };
    case 'gain':
      return { gain: 1.0 };
    case 'filter':
      return { filterType: 'lowpass', frequency: 1000, Q: 1.0, gain: 0 };
    case 'delay':
      return { time: 0.5, feedback: 0.3, mix: 0.5 };
    case 'reverb':
      return { roomSize: 0.5, dampening: 0.5, mix: 0.5 };
    case 'compressor':
      return { threshold: -24, ratio: 4, attack: 0.003, release: 0.25, knee: 6 };
    case 'eq':
      return {
        lowFreq: 320, lowGain: 0,
        midFreq: 1000, midGain: 0, midQ: 1.0,
        highFreq: 3200, highGain: 0,
      };
    case 'analyzer':
      return { fftSize: 2048, smoothing: 0.8 };
    case 'audiobuffer':
      return { buffer: null, loop: false, playbackRate: 1.0 };
    case 'output':
      return { volume: 1.0 };
    default:
      return {};
  }
}

export function createDSPNode(id, type, params) {
  return new DSPNode(id, type, params);
}

export class DSPGraph {
  constructor(sampleRate = 44100) {
    this.sampleRate = sampleRate;
    this.nodes = new Map();
    this.edges = [];
    this._nodeOrder = null;
    this._orderDirty = true;
  }

  addNode(type, params = {}) {
    const id = `${type}_${this.nodes.size}`;
    const node = new DSPNode(id, type, params);
    this.nodes.set(id, node);
    this._orderDirty = true;
    return id;
  }

  connect(fromId, toId) {
    const from = this.nodes.get(fromId);
    const to = this.nodes.get(toId);
    if (!from || !to) throw new Error(`Node not found: ${!from ? fromId : toId}`);
    this.edges.push({ from: fromId, to: toId });
    to.inputs.push(fromId);
    from.outputs.push(toId);
    this._orderDirty = true;
  }

  disconnect(fromId, toId) {
    this.edges = this.edges.filter(e => !(e.from === fromId && e.to === toId));
    const from = this.nodes.get(fromId);
    const to = this.nodes.get(toId);
    if (from) from.outputs = from.outputs.filter(id => id !== toId);
    if (to) to.inputs = to.inputs.filter(id => id !== fromId);
    this._orderDirty = true;
  }

  process(inputBuffer = null, sampleRate = null) {
    const sr = sampleRate || this.sampleRate;
    if (this._orderDirty) {
      this._nodeOrder = this._topologicalSort();
      this._orderDirty = false;
    }

    const nodeOutputs = new Map();

    for (const nodeId of this._nodeOrder) {
      const node = this.nodes.get(nodeId);
      const inputBuffers = [];

      for (const inputId of node.inputs) {
        if (nodeOutputs.has(inputId)) {
          inputBuffers.push(nodeOutputs.get(inputId));
        } else {
          inputBuffers.push(null);
        }
      }

      if (node.type === 'audiobuffer' && inputBuffer) {
        node.params.buffer = inputBuffer;
      }

      let output;
      if (node.type === 'audiobuffer' && node.params.buffer) {
        output = [node.params.buffer[0] || new Float32Array(0), node.params.buffer[1] || new Float32Array(0)];
      } else if (node.type === 'output') {
        output = node.process(inputBuffers.length > 0 ? inputBuffers : [inputBuffer], sr);
      } else {
        output = node.process(inputBuffers, sr);
      }

      nodeOutputs.set(nodeId, output);
      node.outputBuffer = output;
    }

    const outputNode = this._findOutputNode();
    const raw = outputNode && nodeOutputs.has(outputNode.id)
      ? nodeOutputs.get(outputNode.id)
      : nodeOutputs.get(this._nodeOrder[this._nodeOrder.length - 1]) || [new Float32Array(0), new Float32Array(0)];

    return [raw];
  }

  automate(nodeId, param, keyframes) {
    const node = this.nodes.get(nodeId);
    if (!node) throw new Error(`Node not found: ${nodeId}`);
    node.automations[param] = keyframes.sort((a, b) => a.time - b.time);
  }

  removeNode(nodeId) {
    this.edges = this.edges.filter(e => e.from !== nodeId && e.to !== nodeId);
    this.nodes.delete(nodeId);
    this._orderDirty = true;
  }

  _findOutputNode() {
    for (const [, node] of this.nodes) {
      if (node.type === 'output') return node;
    }
    return null;
  }

  _topologicalSort() {
    const visited = new Set();
    const order = [];
    const visiting = new Set();

    const visit = (nodeId) => {
      if (visited.has(nodeId)) return;
      if (visiting.has(nodeId)) return;
      visiting.add(nodeId);

      const node = this.nodes.get(nodeId);
      if (node) {
        for (const inputId of node.inputs) {
          visit(inputId);
        }
      }

      visiting.delete(nodeId);
      visited.add(nodeId);
      order.push(nodeId);
    };

    for (const nodeId of this.nodes.keys()) {
      visit(nodeId);
    }

    return order;
  }
}

function applyAutomations(node, sampleRate) {
  const currentTime = node.outputCount / sampleRate;
  for (const [param, keyframes] of Object.entries(node.automations)) {
    if (keyframes.length === 0) continue;
    node.params[param] = interpolateKeyframes(keyframes, currentTime);
  }
}

function interpolateKeyframes(keyframes, time) {
  if (keyframes.length === 0) return 0;
  if (time <= keyframes[0].time) return keyframes[0].value;
  if (time >= keyframes[keyframes.length - 1].time) return keyframes[keyframes.length - 1].value;

  for (let i = 0; i < keyframes.length - 1; i++) {
    const kf0 = keyframes[i];
    const kf1 = keyframes[i + 1];
    if (time >= kf0.time && time <= kf1.time) {
      const t = (time - kf0.time) / (kf1.time - kf0.time);
      const ease = t * t * (3 - 2 * t);
      return kf0.value + (kf1.value - kf0.value) * ease;
    }
  }
  return keyframes[keyframes.length - 1].value;
}

function processOscillator(node, sampleRate) {
  const { frequency, detune, waveform, phase } = node.params;
  const len = Math.floor(sampleRate * 0.02);
  const freq = frequency * Math.pow(2, detune / 1200);
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  let p = (node._internalState.phase || phase / 360) % 1;
  const inc = freq / sampleRate;

  for (let i = 0; i < len; i++) {
    let sample;
    switch (waveform) {
      case 'square':
        sample = p < 0.5 ? 1 : -1;
        break;
      case 'saw':
        sample = 2 * p - 1;
        break;
      case 'triangle':
        sample = 4 * Math.abs(p - 0.5) - 1;
        break;
      case 'noise':
        sample = Math.random() * 2 - 1;
        break;
      default:
        sample = Math.sin(2 * Math.PI * p);
    }
    outL[i] = sample;
    outR[i] = sample;
    p = (p + inc) % 1;
  }

  node._internalState.phase = p;
  node.outputCount += len;
  return [outL, outR];
}

function processGain(node, inputBuffers) {
  const { gain } = node.params;
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const outL = new Float32Array(input[0].length);
  const outR = new Float32Array((input[1] || input[0]).length);
  for (let i = 0; i < outL.length; i++) outL[i] = input[0][i] * gain;
  for (let i = 0; i < outR.length; i++) outR[i] = (input[1] || input[0])[i] * gain;
  return [outL, outR];
}

function processFilter(node, inputBuffers, sampleRate) {
  const { filterType, frequency, Q } = node.params;
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const w0 = (2 * Math.PI * frequency) / sampleRate;
  const alpha = Math.sin(w0) / (2 * Q);
  let b0, b1, b2, a0, a1, a2;

  switch (filterType) {
    case 'lowpass':
      b0 = (1 - Math.cos(w0)) / 2;
      b1 = 1 - Math.cos(w0);
      b2 = (1 - Math.cos(w0)) / 2;
      a0 = 1 + alpha;
      a1 = -2 * Math.cos(w0);
      a2 = 1 - alpha;
      break;
    case 'highpass':
      b0 = (1 + Math.cos(w0)) / 2;
      b1 = -(1 + Math.cos(w0));
      b2 = (1 + Math.cos(w0)) / 2;
      a0 = 1 + alpha;
      a1 = -2 * Math.cos(w0);
      a2 = 1 - alpha;
      break;
    case 'bandpass':
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
      a0 = 1 + alpha;
      a1 = -2 * Math.cos(w0);
      a2 = 1 - alpha;
      break;
    case 'notch':
      b0 = 1;
      b1 = -2 * Math.cos(w0);
      b2 = 1;
      a0 = 1 + alpha;
      a1 = -2 * Math.cos(w0);
      a2 = 1 - alpha;
      break;
    default:
      return [input[0] ? new Float32Array(input[0]) : new Float32Array(0), (input[1] || input[0]) ? new Float32Array(input[1] || input[0]) : new Float32Array(0)];
  }

  b0 /= a0; b1 /= a0; b2 /= a0; a1 /= a0; a2 /= a0;

  const state = node._internalState;
  if (!state.L) {
    state.L = { x1: 0, x2: 0, y1: 0, y2: 0 };
    state.R = { x1: 0, x2: 0, y1: 0, y2: 0 };
  }

  const processChannel = (ch, s) => {
    if (!ch) return new Float32Array(0);
    const out = new Float32Array(ch.length);
    let { x1, x2, y1, y2 } = s;
    for (let i = 0; i < ch.length; i++) {
      const x0 = ch[i];
      const y0 = b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
      out[i] = y0;
    }
    s.x1 = x1; s.x2 = x2;
    s.y1 = y1; s.y2 = y2;
    return out;
  };

  const outL = processChannel(input[0], state.L);
  const outR = processChannel(input[1] || input[0], state.R);

  return [outL, outR];
}

function processDelay(node, inputBuffers, sampleRate) {
  const { time, feedback, mix } = node.params;
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const state = node._internalState;
  if (!state.buffer) {
    const bufLen = Math.ceil(sampleRate * 5);
    state.buffer = [new Float32Array(bufLen), new Float32Array(bufLen)];
    state.writePos = 0;
  }

  const maxDelay = Math.ceil(sampleRate * 5);
  const delaySamples = Math.min(Math.floor(time * sampleRate), maxDelay);
  const bufLen = state.buffer[0].length;
  const len = input[0].length;

  const outL = new Float32Array(len);
  const outR = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const readPos = (state.writePos - delaySamples + bufLen) % bufLen;
    const dryL = input[0][i];
    const dryR = (input[1] || input[0])[i];

    const wetL = state.buffer[0][readPos];
    const wetR = state.buffer[1][readPos];

    state.buffer[0][state.writePos] = dryL + wetL * feedback;
    state.buffer[1][state.writePos] = dryR + wetR * feedback;

    outL[i] = dryL * (1 - mix) + wetL * mix;
    outR[i] = dryR * (1 - mix) + wetR * mix;

    state.writePos = (state.writePos + 1) % bufLen;
  }

  return [outL, outR];
}

function processReverb(node, inputBuffers, sampleRate) {
  const { roomSize, dampening, mix } = node.params;
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const state = node._internalState;
  if (!state.delays) {
    state.delays = [
      Math.floor(sampleRate * 0.0297), Math.floor(sampleRate * 0.0371),
      Math.floor(sampleRate * 0.0411), Math.floor(sampleRate * 0.0437),
    ];
    state.buffers = state.delays.map(d => ({
      L: new Float32Array(d), R: new Float32Array(d),
      pos: 0,
    }));
    state.allpass = [
      { L: new Float32Array(1657), R: new Float32Array(1657), pos: 0 },
      { L: new Float32Array(1601), R: new Float32Array(1601), pos: 0 },
    ];
  }

  const len = input[0].length;
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    let wetL = 0, wetR = 0;

    for (let j = 0; j < state.delays.length; j++) {
      const buf = state.buffers[j];
      const dampedL = buf.L[buf.pos] * dampening;
      const dampedR = buf.R[buf.pos] * dampening;

      buf.L[buf.pos] = input[0][i] + dampedL * roomSize;
      buf.R[buf.pos] = (input[1] || input[0])[i] + dampedR * roomSize;
      buf.pos = (buf.pos + 1) % state.delays[j];

      wetL += dampedL;
      wetR += dampedR;
    }

    for (let j = 0; j < state.allpass.length; j++) {
      const ap = state.allpass[j];
      const inL = wetL * 0.3;
      const inR = wetR * 0.3;
      const apOutL = ap.L[ap.pos] - inL + inL * 0.5;
      const apOutR = ap.R[ap.pos] - inR + inR * 0.5;
      ap.L[ap.pos] = inL;
      ap.R[ap.pos] = inR;
      ap.pos = (ap.pos + 1) % ap.L.length;
      wetL = apOutL;
      wetR = apOutR;
    }

    outL[i] = input[0][i] * (1 - mix) + wetL * mix;
    outR[i] = (input[1] || input[0])[i] * (1 - mix) + wetR * mix;
  }

  return [outL, outR];
}

function processCompressor(node, inputBuffers, sampleRate) {
  const { threshold, ratio, attack, release } = node.params;
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const state = node._internalState;
  if (!state.env) state.env = 0;

  const attackCoeff = Math.exp(-1 / (attack * sampleRate));
  const releaseCoeff = Math.exp(-1 / (release * sampleRate));
  const thresholdLinear = Math.pow(10, threshold / 20);
  const len = input[0].length;
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);

  for (let i = 0; i < len; i++) {
    const absInput = Math.max(Math.abs(input[0][i]), Math.abs((input[1] || input[0])[i]));

    const coeff = absInput > state.env ? attackCoeff : releaseCoeff;
    state.env = state.env * coeff + absInput * (1 - coeff);

    let gain = 1;
    if (state.env > thresholdLinear) {
      const over = state.env / thresholdLinear;
      gain = Math.pow(over, 1 / ratio - 1);
    }

    outL[i] = input[0][i] * gain;
    outR[i] = (input[1] || input[0])[i] * gain;
  }

  return [outL, outR];
}

function processEQ(node, inputBuffers, sampleRate) {
  const { lowFreq, lowGain, midFreq, midGain, midQ, highFreq, highGain } = node.params;
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const applyPeak = (ch, freq, gain, Q) => {
    if (!ch || gain === 0) return ch;
    const w0 = (2 * Math.PI * freq) / sampleRate;
    const alpha = Math.sin(w0) / (2 * Q);
    const A = Math.pow(10, gain / 40);
    const b0 = 1 + alpha * A;
    const b1 = -2 * Math.cos(w0);
    const b2 = 1 - alpha * A;
    const a0 = 1 + alpha / A;
    const a1 = -2 * Math.cos(w0);
    const a2 = 1 - alpha / A;

    const out = new Float32Array(ch.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;

    for (let i = 0; i < ch.length; i++) {
      const x0 = ch[i];
      const y0 = (b0 * x0 + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1; x1 = x0;
      y2 = y1; y1 = y0;
      out[i] = y0;
    }
    return out;
  };

  let l = input[0] ? new Float32Array(input[0]) : new Float32Array(0);
  let r = (input[1] || input[0]) ? new Float32Array(input[1] || input[0]) : new Float32Array(0);

  if (lowGain !== 0) {
    l = applyPeak(l, lowFreq, lowGain, 0.707);
    r = applyPeak(r, lowFreq, lowGain, 0.707);
  }
  if (midGain !== 0) {
    l = applyPeak(l, midFreq, midGain, midQ);
    r = applyPeak(r, midFreq, midGain, midQ);
  }
  if (highGain !== 0) {
    l = applyPeak(l, highFreq, highGain, 0.707);
    r = applyPeak(r, highFreq, highGain, 0.707);
  }

  return [l, r];
}

function processAnalyzer(node, inputBuffers) {
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];

  const { fftSize, smoothing } = node.params;
  const ch = input[0] || new Float32Array(0);
  const binCount = fftSize / 2;
  const state = node._internalState;

  if (!state.frequencyData) {
    state.frequencyData = new Float32Array(binCount);
    state.tempBuffer = new Float32Array(fftSize);
  }

  state.tempBuffer.fill(0);
  for (let i = 0; i < Math.min(ch.length, fftSize); i++) {
    state.tempBuffer[i] = ch[i];
  }

  for (let i = 0; i < binCount; i++) {
    let sum = 0;
    for (let j = 0; j < fftSize; j++) {
      sum += state.tempBuffer[j] * Math.cos(2 * Math.PI * i * j / fftSize);
    }
    const magnitude = Math.abs(sum) / binCount;
    state.frequencyData[i] = state.frequencyData[i] * smoothing + magnitude * (1 - smoothing);
  }

  node.params.frequencyData = state.frequencyData;
  return input;
}

function processAudioBuffer(node, sampleRate) {
  const { buffer, loop, playbackRate } = node.params;
  if (!buffer) return [new Float32Array(0), new Float32Array(0)];

  const state = node._internalState;
  if (state.pos === undefined) state.pos = 0;

  const len = Math.floor(sampleRate * 0.02);
  const outL = new Float32Array(len);
  const outR = new Float32Array(len);
  const ch0 = buffer[0] || new Float32Array(0);
  const ch1 = buffer[1] || ch0;
  const totalLen = ch0.length;

  for (let i = 0; i < len; i++) {
    const idx = Math.floor(state.pos);
    if (idx >= totalLen) {
      if (loop) {
        state.pos = 0;
        continue;
      }
      break;
    }
    const frac = state.pos - idx;
    const nextIdx = Math.min(idx + 1, totalLen - 1);
    outL[i] = ch0[idx] + (ch0[nextIdx] - ch0[idx]) * frac;
    outR[i] = ch1[idx] + (ch1[nextIdx] - ch1[idx]) * frac;
    state.pos += playbackRate;
  }

  if (loop && state.pos >= totalLen) state.pos = state.pos % totalLen;
  node.outputCount += len;
  return [outL, outR];
}

function processOutput(node, inputBuffers) {
  const input = inputBuffers[0];
  if (!input) return [new Float32Array(0), new Float32Array(0)];
  const { volume } = node.params;
  const outL = new Float32Array(input[0].length);
  const outR = new Float32Array((input[1] || input[0]).length);
  for (let i = 0; i < outL.length; i++) {
    outL[i] = Math.max(-1, Math.min(1, input[0][i] * volume));
  }
  for (let i = 0; i < outR.length; i++) {
    outR[i] = Math.max(-1, Math.min(1, (input[1] || input[0])[i] * volume));
  }
  return [outL, outR];
}

export function processBuffer(graph, inputBuffer, sampleRate) {
  return graph.process(inputBuffer, sampleRate);
}
