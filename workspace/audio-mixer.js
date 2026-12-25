// Audio Mixer — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateAudioMixerJS() {
  return `
/* ==========================================================================
 * VENGIANCE Audio Mixer Panel
 * ==========================================================================
 * Pure vanilla JS, zero dependencies, dark theme, canvas-based VU meters.
 * Track types: Audio, MIDI, Bus, FX, VCA, Master
 * Per-track: volume fader, pan, mute/solo/arm, EQ (4-band), dynamics,
 * FX inserts (4 slots), sends (3 with pre/post), automation mode.
 * Undo/redo, save/load preset, scrollable channel strip layout.
 * ========================================================================== */

;(function (global) {
  'use strict';

  // ─── Inject Dark Theme CSS ──────────────────────────────────────────────
  (function injectStyles () {
    if (document.getElementById('vng-mixer-styles')) return
    const style = document.createElement('style')
    style.id = 'vng-mixer-styles'
    style.textContent = \`
/* VENGIANCE Audio Mixer — Dark Theme */
.vng-audio-mixer {
  display:flex; flex-direction:column; height:100%; min-height:400px;
  background:#16181b; color:#c8ccd0; font-family:'Segoe UI','Helvetica Neue',monospace;
  font-size:11px; user-select:none; overflow:hidden;
}
.vng-toolbar {
  display:flex; align-items:center; gap:6px; padding:6px 10px;
  background:#1e2126; border-bottom:1px solid #2a2e35; flex-shrink:0;
}
.vng-mixer-title {
  font-size:13px; font-weight:700; color:#00c8a0; letter-spacing:1px;
  margin-right:12px;
}
.vng-tb-btn {
  background:#2a2e35; border:1px solid #383d45; color:#c8ccd0;
  padding:3px 10px; border-radius:3px; cursor:pointer; font:inherit;
}
.vng-tb-btn:hover { background:#383d45; border-color:#00c8a0; }
.vng-strips-wrap {
  display:flex; flex:1; overflow-x:auto; overflow-y:hidden; gap:1px;
  padding:4px 0;
}
.vng-strips-inner {
  display:flex; gap:2px;
}
.vng-track-strip {
  display:flex; flex-direction:column; gap:3px; width:110px; min-width:110px;
  background:#1e2126; border:1px solid #2a2e35; border-radius:4px;
  padding:4px; flex-shrink:0;
}
.vng-master-strip {
  display:flex; flex-direction:column; gap:4px; width:90px; min-width:90px;
  background:#1a1d22; border:1px solid #c8c840; border-radius:4px;
  padding:6px 4px; flex-shrink:0;
}
.vng-trk-hdr { display:flex; align-items:center; gap:4px; }
.vng-trk-type {
  font-size:8px; font-weight:700; letter-spacing:0.5px;
  background:#0a0c0e; padding:1px 4px; border-radius:2px; border-left:3px solid #3a7bd5;
}
.vng-master-hdr {
  font-size:11px; font-weight:700; color:#c8c840; justify-content:center;
}
.vng-trk-name {
  flex:1; background:transparent; border:none; border-bottom:1px solid #2a2e35;
  color:#c8ccd0; font:inherit; font-size:10px; padding:1px 2px; outline:none;
}
.vng-trk-name:focus { border-color:#00c8a0; }
.vng-auto-sel {
  background:#0a0c0e; border:1px solid #2a2e35; color:#c8ccd0;
  font:inherit; font-size:9px; padding:1px 2px; border-radius:2px;
}
.vng-btn-row { display:flex; gap:3px; justify-content:center; }
.vng-btn {
  width:24px; height:18px; background:#2a2e35; border:1px solid #383d45;
  color:#6a6e74; font-size:9px; font-weight:700; border-radius:2px;
  cursor:pointer; padding:0;
}
.vng-btn:hover { border-color:#5a5e65; }
.vng-btn-active { background:#e84040; color:#fff; border-color:#e84040; }
.vng-btn-solo  { background:#e8c840; color:#000; border-color:#e8c840; }
.vng-btn-arm   { background:#e84040; color:#fff; border-color:#e84040; }
.vng-vu { display:block; margin:0 auto; border-radius:2px; }
.vng-fader { display:block; margin:0 auto; cursor:ns-resize; }
.vng-knob  { display:block; margin:0 auto; cursor:grab; }
.vng-knob:active { cursor:grabbing; }
.vng-route-row { display:flex; gap:2px; }
.vng-route-sel {
  flex:1; background:#0a0c0e; border:1px solid #2a2e35; color:#c8ccd0;
  font:inherit; font-size:8px; padding:1px; border-radius:2px;
}
.vng-section-title {
  font-size:8px; font-weight:700; color:#6a6e74; text-transform:uppercase;
  letter-spacing:0.5px; border-bottom:1px solid #2a2e35; margin-bottom:2px;
}
.vng-eq-section { border-top:1px solid #2a2e35; padding-top:2px; }
.vng-eq-grid { display:grid; grid-template-columns:1fr 1fr; gap:2px; }
.vng-eq-band { display:flex; flex-direction:column; align-items:center; gap:1px; }
.vng-eq-lbl { font-size:7px; color:#6a6e74; font-weight:700; }
.vng-dyn-section { border-top:1px solid #2a2e35; padding-top:2px; }
.vng-dyn-row { display:flex; gap:2px; flex-wrap:wrap; justify-content:center; }
.vng-dyn-on { font-size:7px; width:20px; height:16px; align-self:center; }
.vng-ins-section { border-top:1px solid #2a2e35; padding-top:2px; }
.vng-ins-row { display:flex; gap:2px; }
.vng-ins-sel {
  flex:1; background:#0a0c0e; border:1px solid #2a2e35; color:#c8ccd0;
  font:inherit; font-size:8px; padding:1px 0; border-radius:2px; min-width:0;
}
.vng-send-section { border-top:1px solid #2a2e35; padding-top:2px; }
.vng-send-row { display:flex; gap:3px; justify-content:center; }
.vng-send-unit { display:flex; flex-direction:column; align-items:center; gap:1px; }
.vng-send-pre { font-size:7px; width:28px; height:14px; }
.vng-lim-ind {
  font-size:8px; font-weight:700; text-align:center; padding:1px 0;
  border-radius:2px; transition:background 0.1s,color 0.1s;
}
\`
    document.head.appendChild(style)
  })()

  // ─── Constants ──────────────────────────────────────────────────────────
  const TRACK_TYPES = ['Audio', 'MIDI', 'Bus', 'FX', 'VCA', 'Master']
  const AUTO_MODES  = ['Read', 'Touch', 'Latch', 'Write']
  const FX_LIST     = ['Off','Reverb','Delay','Chorus','Flanger','Phaser',
                       'Distortion','Filter','Limiter','Gate']
  const EQ_BANDS    = ['Lo','LoMid','HiMid','Hi']
  const COLORS      = {
    bg:       '#16181b',
    surface:  '#1e2126',
    border:   '#2a2e35',
    text:     '#c8ccd0',
    textDim:  '#6a6e74',
    accent:   '#00c8a0',
    red:      '#e84040',
    yellow:   '#e8c840',
    green:    '#40c860',
    orange:   '#e88840',
    vuGreen:  '#40c860',
    vuYellow: '#e8c840',
    vuRed:    '#e84040',
    mute:     '#e84040',
    solo:     '#e8c840',
    arm:      '#e84040',
    knobBg:   '#2a2e35',
    knobInd:  '#00c8a0',
    faderBg:  '#1a1c20',
    faderTrack:'#2a2e35',
  }

  const DEFAULTS = {
    tracks: [
      { id:'trk0', name:'Audio 1', type:'Audio', vol:0.8, pan:0, mute:0,
        solo:0, arm:0, auto:'Read', color:'#3a7bd5',
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.7}],
        dyn:{threshold:-24,ratio:4,attack:3,release:150,gain:0,on:0},
        inserts:[0,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'', output:'', bus:'', vu:0, peakHold:0, clip:0 },
      { id:'trk1', name:'Audio 2', type:'Audio', vol:0.8, pan:0, mute:0,
        solo:0, arm:0, auto:'Read', color:'#d53a3a',
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.0}],
        dyn:{threshold:-24,ratio:4,attack:3,release:150,gain:0,on:0},
        inserts:[0,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'', output:'', bus:'', vu:0, peakHold:0, clip:0 },
      { id:'trk2', name:'MIDI 1',  type:'MIDI', vol:0.8, pan:0, mute:0,
        solo:0, arm:0, auto:'Read', color:'#7b3ad5',
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.7}],
        dyn:{threshold:-24,ratio:4,attack:3,release:150,gain:0,on:0},
        inserts:[0,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'', output:'', bus:'', vu:0, peakHold:0, clip:0 },
      { id:'trk3', name:'Bus 1',   type:'Bus',  vol:0.85,pan:0, mute:0,
        solo:0, arm:0, auto:'Read', color:'#3ad5a0',
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.7}],
        dyn:{threshold:-20,ratio:3,attack:5,release:200,gain:0,on:1},
        inserts:[0,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'', output:'', bus:'', vu:0, peakHold:0, clip:0 },
      { id:'trk4', name:'FX 1',    type:'FX',   vol:0.7, pan:0, mute:0,
        solo:0, arm:0, auto:'Read', color:'#d5a03a',
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.7}],
        dyn:{threshold:-24,ratio:4,attack:3,release:150,gain:0,on:0},
        inserts:[1,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'', output:'', bus:'', vu:0, peakHold:0, clip:0 },
      { id:'trk5', name:'VCA 1',   type:'VCA',  vol:1, pan:0, mute:0,
        solo:0, arm:0, auto:'Read', color:'#a03ad5',
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.7}],
        dyn:{threshold:-24,ratio:4,attack:3,release:150,gain:0,on:0},
        inserts:[0,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'', output:'', bus:'', vu:0, peakHold:0, clip:0 },
    ],
    master: { vol:0.9, vu:0, peakHold:0, clip:0, limiting:0 },
  }

  // ─── MixerEngine (Web Audio bridge) ─────────────────────────────────────
  class VENGIANCE_MixerEngine {
    constructor () {
      this.context = null
      this._masterGain = null
      this._compressor = null
      this._trackNodes = new Map()
      this._analysers = new Map()
      this._initialized = false
    }

    init () {
      if (this._initialized && this.context) return this.context
      const ctx = new (window.AudioContext || window.webkitAudioContext)()
      this.context = ctx
      this._compressor = ctx.createDynamicsCompressor()
      this._compressor.threshold.value = -20
      this._compressor.ratio.value = 4
      this._compressor.attack.value = 0.003
      this._compressor.release.value = 0.25
      this._masterGain = ctx.createGain()
      this._masterGain.gain.value = 0.8
      this._compressor.connect(this._masterGain)
      this._masterGain.connect(ctx.destination)
      this._initialized = true
      return ctx
    }

    getMasterBus () {
      if (!this._initialized) this.init()
      return this._compressor
    }

    createTrack (id) {
      if (!this._initialized) this.init()
      const ctx = this.context
      const gain = ctx.createGain()
      gain.gain.value = 0.8
      const pan = ctx.createStereoPanner()
      pan.pan.value = 0
      const analyser = ctx.createAnalyser()
      analyser.fftSize = 256
      gain.connect(pan)
      pan.connect(analyser)
      analyser.connect(this._compressor)
      this._trackNodes.set(id, { gain, pan, analyser, eq: [], sends: [] })
      this._analysers.set(id, analyser)
    }

    removeTrack (id) {
      const nodes = this._trackNodes.get(id)
      if (nodes) {
        try { nodes.gain.disconnect() } catch {}
        try { nodes.pan.disconnect() } catch {}
        try { nodes.analyser.disconnect() } catch {}
        for (const eq of nodes.eq) { try { eq.disconnect() } catch {} }
        for (const s of nodes.sends) { try { s.gain.disconnect() } catch {} }
      }
      this._trackNodes.delete(id)
      this._analysers.delete(id)
    }

    setTrackVolume (id, vol) {
      const nodes = this._trackNodes.get(id)
      if (nodes) nodes.gain.gain.setValueAtTime(Math.max(0, Math.min(1, vol)), this.context.currentTime)
    }

    setTrackPan (id, panVal) {
      const nodes = this._trackNodes.get(id)
      if (nodes) nodes.pan.pan.setValueAtTime(Math.max(-1, Math.min(1, panVal)), this.context.currentTime)
    }

    setTrackMute (id, muted) {
      const nodes = this._trackNodes.get(id)
      if (nodes) nodes.gain.gain.setValueAtTime(muted ? 0 : 0.8, this.context.currentTime)
    }

    setTrackEQ (id, bandIndex, freq, gainDb, q) {
      const nodes = this._trackNodes.get(id)
      if (!nodes) return
      const ctx = this.context
      if (nodes.eq[bandIndex]) {
        nodes.eq[bandIndex].frequency.setValueAtTime(freq, ctx.currentTime)
        nodes.eq[bandIndex].gain.setValueAtTime(gainDb, ctx.currentTime)
        nodes.eq[bandIndex].Q.setValueAtTime(q, ctx.currentTime)
      } else {
        const filt = ctx.createBiquadFilter()
        const types = ['lowshelf', 'peaking', 'peaking', 'highshelf']
        filt.type = types[bandIndex] || 'peaking'
        filt.frequency.value = freq
        filt.gain.value = gainDb
        filt.Q.value = q
        nodes.eq[bandIndex] = filt
        const lastNode = bandIndex > 0 ? nodes.eq[bandIndex - 1] : nodes.gain
        lastNode.disconnect()
        lastNode.connect(filt)
        filt.connect(nodes.pan)
      }
    }

    getVULevel (id) {
      const analyser = this._analysers.get(id)
      if (!analyser) return 0
      const data = new Uint8Array(analyser.frequencyBinCount)
      analyser.getByteTimeDomainData(data)
      let sum = 0
      for (let i = 0; i < data.length; i++) {
        const norm = (data[i] - 128) / 128
        sum += norm * norm
      }
      return Math.min(1, Math.sqrt(sum / data.length))
    }

    createReverbSend () {
      if (!this._initialized) this.init()
      const ctx = this.context
      const dryGain = ctx.createGain()
      dryGain.gain.value = 0.7
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.3
      const irLen = Math.floor(ctx.sampleRate * 1.5)
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate)
      for (let ch = 0; ch < 2; ch++) {
        const data = ir.getChannelData(ch)
        for (let i = 0; i < irLen; i++) {
          const t = i / ctx.sampleRate
          data[i] = (Math.random() * 2 - 1) * Math.exp(-6.91 * t / 1.5) * (ch === 0 ? 0.5 : 0.5)
        }
      }
      const convolver = ctx.createConvolver()
      convolver.buffer = ir
      wetGain.connect(convolver)
      convolver.connect(this._compressor)
      return { input: dryGain, output: wetGain, dryGain, wetGain, convolver }
    }

    createDelaySend () {
      if (!this._initialized) this.init()
      const ctx = this.context
      const delay = ctx.createDelay(1)
      delay.delayTime.value = 0.3
      const fbGain = ctx.createGain()
      fbGain.gain.value = 0.3
      const wetGain = ctx.createGain()
      wetGain.gain.value = 0.3
      delay.connect(fbGain)
      fbGain.connect(delay)
      delay.connect(wetGain)
      wetGain.connect(this._compressor)
      return { input: delay, output: wetGain, delay, fbGain, wetGain }
    }

    playBuffer (buffer, sampleRate) {
      if (!this._initialized) this.init()
      const ctx = this.context
      const src = ctx.createBufferSource()
      const ab = ctx.createBuffer(1, buffer.length, sampleRate || ctx.sampleRate)
      ab.getChannelData(0).set(buffer)
      src.buffer = ab
      const g = ctx.createGain()
      g.gain.value = 0.5
      src.connect(g)
      g.connect(this._masterGain || this._compressor)
      src.start()
      return { source: src, gain: g, stop () { try { src.stop(); src.disconnect(); g.disconnect() } catch {} } }
    }

    playTone (freq, duration) {
      if (!this._initialized) this.init()
      const ctx = this.context
      const osc = ctx.createOscillator()
      osc.type = 'triangle'
      osc.frequency.value = freq
      const g = ctx.createGain()
      g.gain.setValueAtTime(0.2, ctx.currentTime)
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + Math.max(duration, 0.05))
      osc.connect(g)
      g.connect(this._masterGain || this._compressor)
      osc.start()
      osc.stop(ctx.currentTime + Math.max(duration, 0.05))
      setTimeout(() => { try { osc.disconnect(); g.disconnect() } catch {} }, (duration + 0.5) * 1000)
    }

    playSound (name) {
      if (!this._initialized) this.init()
      const ctx = this.context
      let result = null
      switch (name) {
        case 'catMeow': result = FoleyGenerator.catMeow(ctx); break
        case 'birdChirp': result = FoleyGenerator.birdChirp(ctx); break
        case 'explosion': result = FoleyGenerator.explosion(ctx); break
        case 'thunder': result = FoleyGenerator.thunder(ctx); break
        case 'rain': result = FoleyGenerator.rain(ctx); break
        case 'wind': result = FoleyGenerator.wind(ctx); break
        case 'engineHum': result = FoleyGenerator.engineHum(ctx); break
        case 'footsteps': result = FoleyGenerator.footsteps(ctx); break
        default: return null
      }
      if (result && result.connect) {
        result.connect(this._masterGain || this._compressor)
        this._lastFoley = result
      }
      return result
    }

    generateSound (type, params) {
      const sampleRate = 44100
      let samples
      switch (type) {
        case 'sine': {
          const freq = params.freq || 440
          const dur = params.duration || 1
          const len = Math.floor(dur * sampleRate)
          samples = new Float32Array(len)
          for (let i = 0; i < len; i++) {
            const t = i / sampleRate
            const env = Math.exp(-t * 2)
            samples[i] = Math.sin(2 * Math.PI * freq * t) * env * 0.5
          }
          break
        }
        case 'noise': {
          const dur = params.duration || 1
          const len = Math.floor(dur * sampleRate)
          samples = new Float32Array(len)
          for (let i = 0; i < len; i++) {
            const t = i / sampleRate
            const env = Math.exp(-t * 3)
            samples[i] = (Math.random() * 2 - 1) * env * 0.3
          }
          break
        }
        case 'fm': {
          const freq = params.freq || 220
          const dur = params.duration || 1
          const modFreq = params.modFreq || freq * 2
          const modIndex = params.modIndex || 3
          const len = Math.floor(dur * sampleRate)
          samples = new Float32Array(len)
          for (let i = 0; i < len; i++) {
            const t = i / sampleRate
            const env = Math.exp(-t * 2)
            const mod = Math.sin(2 * Math.PI * modFreq * t) * modIndex
            samples[i] = Math.sin(2 * Math.PI * freq * t + mod) * env * 0.4
          }
          break
        }
        default: {
          samples = new Float32Array(0)
        }
      }
      return samples
    }

    dispose () {
      for (const [id] of this._trackNodes) {
        try { this.removeTrack(id) } catch {}
      }
      this._trackNodes.clear()
      this._analysers.clear()
      if (this._masterGain) { try { this._masterGain.disconnect() } catch {}; this._masterGain = null }
      if (this._compressor) { try { this._compressor.disconnect() } catch {}; this._compressor = null }
      if (this.context) { this.context.close().catch(() => {}); this.context = null }
      this._initialized = false
    }
  }

  function _encodeWAVBrowser (samples, sampleRate) {
    const numChannels = 1
    const bitDepth = 16
    const dataSize = samples.length * (bitDepth / 8)
    const buffer = new ArrayBuffer(44 + dataSize)
    const dv = new DataView(buffer)
    const writeStr = (off, str) => { for (let i = 0; i < str.length; i++) dv.setUint8(off + i, str.charCodeAt(i)) }
    writeStr(0, 'RIFF')
    dv.setUint32(4, 36 + dataSize, true)
    writeStr(8, 'WAVE')
    writeStr(12, 'fmt ')
    dv.setUint32(16, 16, true)
    dv.setUint16(20, 1, true)
    dv.setUint16(22, numChannels, true)
    dv.setUint32(24, sampleRate, true)
    dv.setUint32(28, sampleRate * numChannels * (bitDepth / 8), true)
    dv.setUint16(32, numChannels * (bitDepth / 8), true)
    dv.setUint16(34, bitDepth, true)
    writeStr(36, 'data')
    dv.setUint32(40, dataSize, true)
    for (let i = 0; i < samples.length; i++) {
      const clamped = Math.max(-1, Math.min(1, samples[i]))
      dv.setInt16(44 + i * 2, clamped < 0 ? Math.round(clamped * 0x8000) : Math.round(clamped * 0x7FFF), true)
    }
    return new Blob([buffer], { type: 'audio/wav' })
  }

  // ─── UndoManager ────────────────────────────────────────────────────────
  class UndoManager {
    constructor () { this.stack = []; this.idx = -1; this.max = 50 }
    push (state) {
      const snap = JSON.stringify(state)
      if (this.idx < this.stack.length - 1) this.stack.length = this.idx + 1
      this.stack.push(snap)
      if (this.stack.length > this.max) this.stack.shift()
      this.idx = this.stack.length - 1
    }
    undo () {
      if (this.idx <= 0) return null
      this.idx--
      return JSON.parse(this.stack[this.idx])
    }
    redo () {
      if (this.idx >= this.stack.length - 1) return null
      this.idx++
      return JSON.parse(this.stack[this.idx])
    }
    save () { return JSON.stringify(this.stack) }
    load (raw) { this.stack = JSON.parse(raw); this.idx = this.stack.length - 1 }
  }

  // ─── Knob Widget (SVG-based rotary) ─────────────────────────────────────
  function createKnob (opts) {
    const size = opts.size || 36
    const c = document.createElement('canvas')
    c.width = size; c.height = size
    const ctx = c.getContext('2d')
    const cx = size / 2, cy = size / 2, r = size / 2 - 4
    let val = opts.default || 0
    const min = opts.min || 0, max = opts.max || 1
    const step = opts.step || 0
    let dragging = false, startY = 0, startVal = 0
    function draw () {
      ctx.clearRect(0, 0, size, size)
      const aStart = 0.75 * Math.PI, aEnd = 2.25 * Math.PI
      const frac = (val - min) / (max - min)
      const angle = aStart + frac * (aEnd - aStart)
      // track
      ctx.strokeStyle = COLORS.knobBg
      ctx.lineWidth = 3; ctx.beginPath()
      ctx.arc(cx, cy, r, aStart, aEnd)
      ctx.stroke()
      // indicator
      ctx.strokeStyle = COLORS.knobInd
      ctx.lineWidth = 3; ctx.beginPath()
      ctx.arc(cx, cy, r, aStart, angle)
      ctx.stroke()
      // center dot
      ctx.fillStyle = COLORS.text
      ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, 2 * Math.PI); ctx.fill()
      // line
      const lx = cx + Math.cos(angle - Math.PI / 2) * (r - 4)
      const ly = cy + Math.sin(angle - Math.PI / 2) * (r - 4)
      ctx.strokeStyle = COLORS.textDim
      ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(lx, ly); ctx.stroke()
      // label
      if (opts.label) {
        ctx.fillStyle = COLORS.textDim
        ctx.font = '8px monospace'
        ctx.textAlign = 'center'
        ctx.fillText(opts.label, cx, size - 1)
      }
    }
    c.addEventListener('pointerdown', e => {
      dragging = true; startY = e.clientY; startVal = val; c.setPointerCapture(e.pointerId)
    })
    c.addEventListener('pointermove', e => {
      if (!dragging) return
      const delta = (startY - e.clientY) * 0.008 * (max - min)
      let nv = Math.min(max, Math.max(min, startVal + delta))
      if (step) nv = Math.round(nv / step) * step
      if (nv !== val) { val = nv; draw(); if (opts.onChange) opts.onChange(val) }
    })
    c.addEventListener('pointerup', () => { dragging = false })
    draw()
    c.setValue = v => { val = Math.min(max, Math.max(min, v)); draw() }
    c.getValue = () => val
    return c
  }

  // ─── VU Canvas ──────────────────────────────────────────────────────────
  function createVUMeter (width, height) {
    const c = document.createElement('canvas')
    c.width = width; c.height = height
    const ctx = c.getContext('2d')
    let level = 0, peak = 0
    const PEAK_HOLD = 400 // ms
    let peakTimer = 0
    function draw () {
      ctx.clearRect(0, 0, width, height)
      const barW = width - 4
      const dB = level > 0 ? 20 * Math.log10(level) : -60
      const frac = Math.min(1, Math.max(0, (dB + 60) / 60))
      const greenEnd = 0.55, yellowEnd = 0.8
      // bg
      ctx.fillStyle = '#0a0c0e'
      ctx.fillRect(2, 0, barW, height)
      // bar
      const fillW = barW * frac
      if (fillW > 0) {
        if (frac <= greenEnd) ctx.fillStyle = COLORS.vuGreen
        else if (frac <= yellowEnd) ctx.fillStyle = COLORS.vuYellow
        else ctx.fillStyle = COLORS.vuRed
        ctx.fillRect(2, 0, fillW, height)
      }
      // peak hold
      if (peak > 0) {
        const pFrac = Math.min(1, (20 * Math.log10(peak) + 60) / 60)
        const px = 2 + barW * Math.min(1, Math.max(0, pFrac))
        ctx.fillStyle = '#ffffff'
        ctx.fillRect(px - 1, 0, 2, height)
      }
    }
    c.setLevel = l => {
      level = Math.min(1, Math.max(0, l))
      if (level > peak) { peak = level; peakTimer = PEAK_HOLD }
      draw()
    }
    c.tick = dt => {
      peakTimer -= dt
      if (peakTimer <= 0 && peak > 0) { peak = 0; draw() }
    }
    return c
  }

  // ─── Fader Widget ───────────────────────────────────────────────────────
  function createFader (opts) {
    const w = opts.width || 32, h = opts.height || 140
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    const ctx = c.getContext('2d')
    let val = opts.default !== undefined ? opts.default : 0.75
    const trackX = w / 2 - 2, trackW = 4
    const thumbH = 14, pad = 10
    let dragging = false, startY = 0, startVal = 0
    function draw () {
      ctx.clearRect(0, 0, w, h)
      // track bg
      ctx.fillStyle = COLORS.faderBg
      ctx.fillRect(trackX, pad, trackW, h - pad * 2)
      // track fill
      const frac = Math.min(1, Math.max(0, val))
      const fillH = (h - pad * 2) * frac
      ctx.fillStyle = COLORS.accent
      ctx.fillRect(trackX, h - pad - fillH, trackW, fillH)
      // thumb
      const ty = h - pad - fillH - thumbH / 2
      ctx.fillStyle = '#e0e4e8'
      ctx.beginPath()
      ctx.roundRect(w / 2 - 8, ty, 16, thumbH, 3)
      ctx.fill()
      ctx.fillStyle = COLORS.textDim
      ctx.font = '8px monospace'
      ctx.textAlign = 'center'
      ctx.fillText(Math.round(val * 100) + '%', w / 2, h - 2)
    }
    c.addEventListener('pointerdown', e => {
      dragging = true; startY = e.clientY; startVal = val
      c.setPointerCapture(e.pointerId)
    })
    c.addEventListener('pointermove', e => {
      if (!dragging) return
      const delta = (startY - e.clientY) / (h - pad * 2)
      const nv = Math.min(1, Math.max(0, startVal + delta))
      if (nv !== val) { val = nv; draw(); if (opts.onChange) opts.onChange(val) }
    })
    c.addEventListener('pointerup', () => { dragging = false })
    draw()
    c.setValue = v => { val = Math.min(1, Math.max(0, v)); draw() }
    c.getValue = () => val
    return c
  }

  // ─── Track Strip Builder ────────────────────────────────────────────────
  function buildTrackStrip (track, idx, mixer) {
    const s = document.createElement('div')
    s.className = 'vng-track-strip'
    s.dataset.idx = idx

    // ─── Header: name + type badge ──────────────────────────────────────
    const hdr = document.createElement('div')
    hdr.className = 'vng-trk-hdr'
    const typeBadge = document.createElement('span')
    typeBadge.className = 'vng-trk-type'
    typeBadge.textContent = track.type
    typeBadge.style.borderLeftColor = track.color
    hdr.appendChild(typeBadge)
    const nameInput = document.createElement('input')
    nameInput.className = 'vng-trk-name'
    nameInput.value = track.name
    nameInput.spellcheck = false
    nameInput.addEventListener('change', () => {
      track.name = nameInput.value
      mixer._pushUndo()
    })
    hdr.appendChild(nameInput)
    s.appendChild(hdr)

    // ─── Automation selector ────────────────────────────────────────────
    const autoSel = document.createElement('select')
    autoSel.className = 'vng-auto-sel'
    AUTO_MODES.forEach(m => {
      const o = document.createElement('option'); o.value = m; o.textContent = m
      if (m === track.auto) o.selected = true
      autoSel.appendChild(o)
    })
    autoSel.addEventListener('change', () => {
      track.auto = autoSel.value
      mixer._pushUndo()
    })
    s.appendChild(autoSel)

    // ─── Mute / Solo / Arm ──────────────────────────────────────────────
    const btnRow = document.createElement('div')
    btnRow.className = 'vng-btn-row'

    const muteBtn = document.createElement('button')
    muteBtn.className = 'vng-btn' + (track.mute ? ' vng-btn-active' : '')
    muteBtn.textContent = 'M'
    muteBtn.title = 'Mute'
    muteBtn.addEventListener('click', () => {
      track.mute = track.mute ? 0 : 1
      muteBtn.classList.toggle('vng-btn-active')
      mixer._pushUndo()
    })
    btnRow.appendChild(muteBtn)

    const soloBtn = document.createElement('button')
    soloBtn.className = 'vng-btn' + (track.solo ? ' vng-btn-solo' : '')
    soloBtn.textContent = 'S'
    soloBtn.title = 'Solo'
    soloBtn.addEventListener('click', () => {
      track.solo = track.solo ? 0 : 1
      soloBtn.classList.toggle('vng-btn-solo')
      mixer._pushUndo()
    })
    btnRow.appendChild(soloBtn)

    const armBtn = document.createElement('button')
    armBtn.className = 'vng-btn' + (track.arm ? ' vng-btn-arm' : '')
    armBtn.textContent = 'R'
    armBtn.title = 'Record Arm'
    armBtn.addEventListener('click', () => {
      track.arm = track.arm ? 0 : 1
      armBtn.classList.toggle('vng-btn-arm')
      mixer._pushUndo()
    })
    btnRow.appendChild(armBtn)

    s.appendChild(btnRow)

    // ─── VU Meter ──────────────────────────────────────────────────────
    const vu = createVUMeter(36, 8)
    vu.className = 'vng-vu'
    track._vuWidget = vu
    s.appendChild(vu)

    // ─── Volume Fader ──────────────────────────────────────────────────
    const fader = createFader({ width:32, height:120, default:track.vol })
    fader.className = 'vng-fader'
    fader.addEventListener('change', () => {
      track.vol = fader.getValue()
      mixer._engine.setTrackVolume(track.id, track.vol)
      mixer._pushUndo()
    })
    track._faderWidget = fader
    s.appendChild(fader)

    // ─── Pan Knob ──────────────────────────────────────────────────────
    const panKnob = createKnob({ size:34, default:(track.pan + 1) / 2,
      min:0, max:1, label:'Pan' })
    panKnob.className = 'vng-knob'
    panKnob.addEventListener('change', v => {
      track.pan = v * 2 - 1
      mixer._pushUndo()
    })
    track._panWidget = panKnob
    s.appendChild(panKnob)

    // ─── Channel Routing ───────────────────────────────────────────────
    const routeRow = document.createElement('div')
    routeRow.className = 'vng-route-row'

    const inSel = document.createElement('select')
    inSel.className = 'vng-route-sel'
    ;['In 1','In 2','In 3','In 4','None'].forEach(n => {
      const o = document.createElement('option'); o.value = n; o.textContent = n
      if (n === track.input) o.selected = true
      inSel.appendChild(o)
    })
    inSel.addEventListener('change', () => { track.input = inSel.value; mixer._pushUndo() })
    routeRow.appendChild(inSel)

    const outSel = document.createElement('select')
    outSel.className = 'vng-route-sel'
    ;['Master','Bus 1','Bus 2','Bus 3','FX 1'].forEach(n => {
      const o = document.createElement('option'); o.value = n; o.textContent = n
      if (n === track.output) o.selected = true
      outSel.appendChild(o)
    })
    outSel.addEventListener('change', () => { track.output = outSel.value; mixer._pushUndo() })
    routeRow.appendChild(outSel)

    s.appendChild(routeRow)

    // ─── EQ Section ────────────────────────────────────────────────────
    const eqSec = document.createElement('div')
    eqSec.className = 'vng-eq-section'
    const eqTitle = document.createElement('div')
    eqTitle.className = 'vng-section-title'
    eqTitle.textContent = 'EQ'
    eqSec.appendChild(eqTitle)
    const eqGrid = document.createElement('div')
    eqGrid.className = 'vng-eq-grid'
    EQ_BANDS.forEach((bn, bi) => {
      const band = track.eq[bi] || { f: 1000, g: 0, q: 0.7 }
      const grp = document.createElement('div')
      grp.className = 'vng-eq-band'
      const lbl = document.createElement('div')
      lbl.className = 'vng-eq-lbl'
      lbl.textContent = bn
      grp.appendChild(lbl)
      // Frequency
      const fKnob = createKnob({ size:24, default:(band.f - 20) / 16000,
        min:0, max:1, step:0.01, label:'F' })
      fKnob.addEventListener('change', v => { band.f = 20 + v * 16000; mixer._pushUndo() })
      grp.appendChild(fKnob)
      // Gain
      const gKnob = createKnob({ size:24, default:(band.g + 24) / 48,
        min:0, max:1, step:0.01, label:'G' })
      gKnob.addEventListener('change', v => { band.g = v * 48 - 24; mixer._pushUndo() })
      grp.appendChild(gKnob)
      // Q
      const qKnob = createKnob({ size:24, default:(band.q - 0.1) / 9.9,
        min:0, max:1, step:0.01, label:'Q' })
      qKnob.addEventListener('change', v => { band.q = 0.1 + v * 9.9; mixer._pushUndo() })
      grp.appendChild(qKnob)
      eqGrid.appendChild(grp)
    })
    eqSec.appendChild(eqGrid)
    s.appendChild(eqSec)

    // ─── Dynamics Section ──────────────────────────────────────────────
    const dynSec = document.createElement('div')
    dynSec.className = 'vng-dyn-section'
    const dynTitle = document.createElement('div')
    dynTitle.className = 'vng-section-title'
    dynTitle.textContent = 'COMP'
    dynSec.appendChild(dynTitle)
    const dynRow = document.createElement('div')
    dynRow.className = 'vng-dyn-row'
    const d = track.dyn
    const dynParams = [
      { key:'threshold', label:'Thr', min:0, max:1, def:(d.threshold + 60) / 60 },
      { key:'ratio',    label:'Rat', min:0, max:1, def:(d.ratio - 1) / 19 },
      { key:'attack',   label:'Atk', min:0, max:1, def:d.attack / 50 },
      { key:'release',  label:'Rel', min:0, max:1, def:d.release / 500 },
      { key:'gain',     label:'Gain',min:0, max:1, def:(d.gain + 24) / 48 },
    ]
    dynParams.forEach(p => {
      const kn = createKnob({ size:24, default:p.def, min:0, max:1, step:0.01, label:p.label })
      kn.addEventListener('change', v => {
        switch (p.key) {
          case 'threshold': d.threshold = v * 60 - 60; break
          case 'ratio':     d.ratio = 1 + v * 19; break
          case 'attack':    d.attack = v * 50; break
          case 'release':   d.release = v * 500; break
          case 'gain':      d.gain = v * 48 - 24; break
        }
        mixer._pushUndo()
      })
      dynRow.appendChild(kn)
    })
    // Dyn on/off
    const dynOnBtn = document.createElement('button')
    dynOnBtn.className = 'vng-btn vng-dyn-on' + (d.on ? ' vng-btn-active' : '')
    dynOnBtn.textContent = 'ON'
    dynOnBtn.addEventListener('click', () => {
      d.on = d.on ? 0 : 1
      dynOnBtn.classList.toggle('vng-btn-active')
      mixer._pushUndo()
    })
    dynRow.appendChild(dynOnBtn)
    dynSec.appendChild(dynRow)
    s.appendChild(dynSec)

    // ─── FX Inserts ────────────────────────────────────────────────────
    const insSec = document.createElement('div')
    insSec.className = 'vng-ins-section'
    const insTitle = document.createElement('div')
    insTitle.className = 'vng-section-title'
    insTitle.textContent = 'INSERTS'
    insSec.appendChild(insTitle)
    const insRow = document.createElement('div')
    insRow.className = 'vng-ins-row'
    for (let i = 0; i < 4; i++) {
      const sel = document.createElement('select')
      sel.className = 'vng-ins-sel'
      FX_LIST.forEach((fx, fi) => {
        const o = document.createElement('option'); o.value = fi; o.textContent = fx
        if (fi === track.inserts[i]) o.selected = true
        sel.appendChild(o)
      })
      sel.addEventListener('change', () => {
        track.inserts[i] = parseInt(sel.value)
        mixer._pushUndo()
      })
      insRow.appendChild(sel)
    }
    insSec.appendChild(insRow)
    s.appendChild(insSec)

    // ─── Sends ─────────────────────────────────────────────────────────
    const sendSec = document.createElement('div')
    sendSec.className = 'vng-send-section'
    const sendTitle = document.createElement('div')
    sendTitle.className = 'vng-section-title'
    sendTitle.textContent = 'SENDS'
    sendSec.appendChild(sendTitle)
    const sendRow = document.createElement('div')
    sendRow.className = 'vng-send-row'
    for (let i = 0; i < 3; i++) {
      const grp = document.createElement('div')
      grp.className = 'vng-send-unit'
      const kn = createKnob({ size:22, default:track.sendLvl[i], label:'' + (i + 1) })
      kn.addEventListener('change', v => { track.sendLvl[i] = v; mixer._pushUndo() })
      grp.appendChild(kn)
      const preBtn = document.createElement('button')
      preBtn.className = 'vng-btn vng-send-pre' + (track.sendPre[i] ? ' vng-btn-solo' : '')
      preBtn.textContent = track.sendPre[i] ? 'Pre' : 'Post'
      preBtn.addEventListener('click', () => {
        track.sendPre[i] = track.sendPre[i] ? 0 : 1
        preBtn.textContent = track.sendPre[i] ? 'Pre' : 'Post'
        preBtn.classList.toggle('vng-btn-solo')
        mixer._pushUndo()
      })
      grp.appendChild(preBtn)
      sendRow.appendChild(grp)
    }
    sendSec.appendChild(sendRow)
    s.appendChild(sendSec)

    return s
  }

  // ─── Master Strip ───────────────────────────────────────────────────────
  function buildMasterStrip (mixer) {
    const ms = document.createElement('div')
    ms.className = 'vng-master-strip'

    const hdr = document.createElement('div')
    hdr.className = 'vng-trk-hdr vng-master-hdr'
    hdr.textContent = 'MASTER'
    ms.appendChild(hdr)

    // VU
    const vu = createVUMeter(40, 10)
    vu.className = 'vng-vu'
    mixer._masterVu = vu
    ms.appendChild(vu)

    // Limiting indicator
    const limInd = document.createElement('div')
    limInd.className = 'vng-lim-ind'
    limInd.textContent = 'LIMIT'
    mixer._limInd = limInd
    ms.appendChild(limInd)

    // Fader
    const fader = createFader({ width:34, height:140, default:mixer._state.master.vol })
    fader.addEventListener('change', v => {
      mixer._state.master.vol = v
      mixer._pushUndo()
    })
    ms.appendChild(fader)

    return ms
  }

  // ─── Main Mixer Class ───────────────────────────────────────────────────
  class VENGIANCE_AudioMixer {
    constructor () {
      this._state = JSON.parse(JSON.stringify(DEFAULTS))
      this._container = null
      this._undo = new UndoManager()
      this._undo.push(this._state)
      this._animId = null
      this._engine = new VENGIANCE_MixerEngine()
      this._lastTick = performance.now()
    }

    init (container) {
      if (typeof container === 'string')
        container = document.querySelector(container)
      if (!container) throw new Error('AudioMixer: container not found')
      this._container = container
      container.classList.add('vng-audio-mixer')
      this._engine.init()
      this._state.tracks.forEach((t, i) => {
        if (!this._engine._trackNodes.has(t.id)) {
          this._engine.createTrack(t.id)
          this._engine.setTrackVolume(t.id, t.vol)
          this._engine.setTrackPan(t.id, t.pan)
        }
      })
      this._render()
      this._startAnimation()
    }

    // ─── Render ────────────────────────────────────────────────────────
    _render () {
      const c = this._container
      c.innerHTML = ''

      // toolbar
      const tb = document.createElement('div')
      tb.className = 'vng-toolbar'
      const title = document.createElement('span')
      title.className = 'vng-mixer-title'
      title.textContent = 'MIXER'
      tb.appendChild(title)

      const addBtn = document.createElement('button')
      addBtn.className = 'vng-tb-btn'
      addBtn.textContent = '+ Track'
      addBtn.addEventListener('click', () => this._addTrack())
      tb.appendChild(addBtn)

      const undoBtn = document.createElement('button')
      undoBtn.className = 'vng-tb-btn'
      undoBtn.textContent = 'Undo'
      undoBtn.addEventListener('click', () => this._undoAction())
      tb.appendChild(undoBtn)

      const redoBtn = document.createElement('button')
      redoBtn.className = 'vng-tb-btn'
      redoBtn.textContent = 'Redo'
      redoBtn.addEventListener('click', () => this._redoAction())
      tb.appendChild(redoBtn)

      const saveBtn = document.createElement('button')
      saveBtn.className = 'vng-tb-btn'
      saveBtn.textContent = 'Save'
      saveBtn.addEventListener('click', () => this.savePreset())
      tb.appendChild(saveBtn)

      const loadBtn = document.createElement('button')
      loadBtn.className = 'vng-tb-btn'
      loadBtn.textContent = 'Load'
      loadBtn.addEventListener('click', () => this.loadPreset())
      tb.appendChild(loadBtn)

      c.appendChild(tb)

      // strips wrapper
      const wrap = document.createElement('div')
      wrap.className = 'vng-strips-wrap'

      const stripsInner = document.createElement('div')
      stripsInner.className = 'vng-strips-inner'
      this._stripsInner = stripsInner

      this._state.tracks.forEach((t, i) => {
        stripsInner.appendChild(buildTrackStrip(t, i, this))
      })

      wrap.appendChild(stripsInner)

      // Master
      wrap.appendChild(buildMasterStrip(this))
      c.appendChild(wrap)
    }

    // ─── Add Track ─────────────────────────────────────────────────────
    _addTrack () {
      const idx = this._state.tracks.length
      const t = {
        id:'trk' + idx, name:'Track ' + (idx + 1), type:'Audio',
        vol:0.8, pan:0, mute:0, solo:0, arm:0, auto:'Read',
        color:'#' + Math.floor(Math.random() * 0xffffff).toString(16).padStart(6,'0'),
        eq:[{f:80,g:0,q:0.7},{f:400,g:0,q:0.7},{f:2500,g:0,q:0.7},{f:8000,g:0,q:0.0}],
        dyn:{threshold:-24,ratio:4,attack:3,release:150,gain:0,on:0},
        inserts:[0,0,0,0], sendLvl:[0,0,0], sendPre:[1,1,1],
        input:'In 1', output:'Master', bus:'', vu:0, peakHold:0, clip:0,
      }
      this._engine.createTrack(t.id)
      this._engine.setTrackVolume(t.id, t.vol)
      this._engine.setTrackPan(t.id, t.pan)
      this._state.tracks.push(t)
      this._pushUndo()
      this._stripsInner.appendChild(buildTrackStrip(t, idx, this))
    }

    // ─── Undo / Redo ──────────────────────────────────────────────────
    _pushUndo () {
      this._undo.push(this._state)
    }

    _undoAction () {
      const s = this._undo.undo()
      if (!s) return
      this._state = s
      this._render()
    }

    _redoAction () {
      const s = this._undo.redo()
      if (!s) return
      this._state = s
      this._render()
    }

    // ─── Save / Load Preset ───────────────────────────────────────────
    savePreset () {
      const data = {
        version:1,
        state:this._state,
        undo:this._undo.save(),
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type:'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'vengiance-mixer-preset.json'
      a.click()
      URL.revokeObjectURL(url)
    }

    loadPreset () {
      const inp = document.createElement('input')
      inp.type = 'file'; inp.accept = '.json'
      inp.addEventListener('change', e => {
        const file = e.target.files[0]
        if (!file) return
        const reader = new FileReader()
        reader.onload = ev => {
          try {
            const data = JSON.parse(ev.target.result)
            if (data.version === 1 && data.state) {
              this._state = data.state
              if (data.undo) this._undo.load(data.undo)
              this._render()
            }
          } catch (err) { console.error('Invalid preset file', err) }
        }
        reader.readAsText(file)
      })
      inp.click()
    }

    // ─── Animation Loop ───────────────────────────────────────────────
    _startAnimation () {
      const loop = now => {
        const dt = Math.min(now - this._lastTick, 50)
        this._lastTick = now
        this._tick(dt)
        this._animId = requestAnimationFrame(loop)
      }
      this._animId = requestAnimationFrame(loop)
    }

    _tick (dt) {
      // Simulate VU levels with fading movement
      this._state.tracks.forEach((t, i) => {
        const base = 0.08 + Math.random() * 0.35
        const spike = Math.random() < 0.05 ? 0.5 + Math.random() * 0.45 : 0
        t.vu = Math.min(1, base + spike)
        if (t.vu > 0.92) t.clip = 1
        else t.clip = 0
        if (t._vuWidget) t._vuWidget.setLevel(t.vu)
        if (t._vuWidget._tick) t._vuWidget._tick(dt)
      })
      // Master
      const mv = this._state.tracks.reduce((s, t) => s + t.vu * t.vol * (t.mute ? 0 : 1), 0) * 0.3
      this._state.master.vu = Math.min(1, mv)
      if (this._masterVu) this._masterVu.setLevel(this._state.master.vu)
      if (this._masterVu && this._masterVu._tick) this._masterVu._tick(dt)
      const limiting = this._state.master.vu > 0.95
      this._state.master.limiting = limiting ? 1 : 0
      if (this._limInd) {
        this._limInd.style.background = limiting ? COLORS.red : 'transparent'
        this._limInd.style.color = limiting ? '#fff' : COLORS.textDim
      }
    }

    destroy () {
      if (this._animId) cancelAnimationFrame(this._animId)
      if (this._container) this._container.innerHTML = ''
    }
  }

  // ─── Audio Engine: Web Audio API Bridge ──────────────────────────────────
  function _encodeWAVBrowser(samples, sampleRate) {
    var numSamples = samples.length
    var dataSize = numSamples * 2
    var buf = new ArrayBuffer(44 + dataSize)
    var view = new DataView(buf)
    function writeStr(off, str) { for (var i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i)) }
    writeStr(0, 'RIFF')
    view.setUint32(4, 36 + dataSize, true)
    writeStr(8, 'WAVE')
    writeStr(12, 'fmt ')
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, sampleRate, true)
    view.setUint32(28, sampleRate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    writeStr(36, 'data')
    view.setUint32(40, dataSize, true)
    for (var i = 0; i < numSamples; i++) {
      var s = Math.max(-32768, Math.min(32767, Math.round(samples[i] * 32767)))
      view.setInt16(44 + i * 2, s, true)
    }
    return new Blob([buf], { type: 'audio/wav' })
  }

  function _generateTone(freq, dur, sr) {
    sr = sr || 44100
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr
      var env = Math.min(1, t * 40) * Math.max(0, 1 - t / dur)
      out[i] = Math.sin(2 * Math.PI * freq * t) * 0.4 * env
    }
    return out
  }

  function _generateNoise(dur, sr) {
    sr = sr || 44100
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    var state = 12345
    for (var i = 0; i < len; i++) {
      state = (state * 1103515245 + 12345) & 0x7FFFFFFF
      var t = i / sr
      var env = Math.max(0, 1 - t / dur)
      out[i] = ((state / 0x7FFFFFFF) * 2 - 1) * 0.3 * env
    }
    return out
  }

  function _generateFMSynth(cf, mf, mi, dur, sr) {
    sr = sr || 44100
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr
      var env = Math.min(1, t * 50) * Math.max(0, 1 - t / dur)
      var mod = Math.sin(2 * Math.PI * mf * t) * mi
      out[i] = Math.sin(2 * Math.PI * cf * t + mod) * 0.4 * env
    }
    return out
  }

  function _generateCatMeow(sr) {
    sr = sr || 44100
    var dur = 0.6
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr
      var env = Math.min(1, t * 80) * Math.max(0, 1 - t / dur)
      var freq = 500 + t * 500
      var mod = Math.sin(2 * Math.PI * freq * t + Math.sin(2 * Math.PI * 4 * t) * 3)
      out[i] = (mod * 0.4 + Math.sin(2 * Math.PI * (freq * 1.5) * t) * 0.3) * env
    }
    return out
  }

  function _generateExplosion(sr) {
    sr = sr || 44100
    var dur = 1.5
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    var state = 98765
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      var t = i / sr
      var noise = (state / 0x7FFFFFFF) * 2 - 1
      var rumble = Math.sin(2 * Math.PI * 40 * t * Math.max(0, 1 - t * 0.5))
      var env = Math.exp(-t * 6) * (1 + 5 * Math.exp(-t * 20))
      out[i] = (noise * 0.3 + rumble * 0.7) * Math.min(env, 1)
    }
    return out
  }

  function _generateRain(sr) {
    sr = sr || 44100
    var dur = 2
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    var s1 = 12345, s2 = 67890
    for (var i = 0; i < len; i++) {
      s1 = (s1 * 1103515245 + 12345) & 0x7FFFFFFF
      s2 = (s2 * 1103515245 + 54321) & 0x7FFFFFFF
      var n1 = (s1 / 0x7FFFFFFF) * 2 - 1
      var mod = 0.5 + 0.5 * Math.sin(2 * Math.PI * 3 * (i / sr))
      out[i] = (n1 * 0.7) * 0.15 * mod
    }
    return out
  }

  function _generateWind(sr) {
    sr = sr || 44100
    var dur = 3
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    var state = 98765
    for (var i = 0; i < len; i++) {
      state = (state * 1103515245 + 12345) & 0x7FFFFFFF
      var noise = (state / 0x7FFFFFFF) * 2 - 1
      var t = i / sr
      var mod = 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(2 * Math.PI * 0.5 * t))
      var loFreq = Math.sin(2 * Math.PI * 80 * t) * 0.5 + 0.5
      out[i] = noise * loFreq * 0.2 * mod
    }
    return out
  }

  function _generateBirdChirp(sr) {
    sr = sr || 44100
    var dur = 0.3
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    for (var i = 0; i < len; i++) {
      var t = i / sr
      var env = Math.min(1, t * 100) * Math.max(0, 1 - t / dur)
      var freq = 2000 + Math.sin(2 * Math.PI * 30 * t) * 800
      out[i] = Math.sin(2 * Math.PI * freq * t) * 0.3 * env
    }
    return out
  }

  function _generateFootsteps(sr) {
    sr = sr || 44100
    var dur = 0.15
    var len = Math.floor(sr * dur)
    var out = new Float32Array(len)
    var state = 11111
    for (var i = 0; i < len; i++) {
      state = (state * 1664525 + 1013904223) & 0x7FFFFFFF
      var noise = (state / 0x7FFFFFFF) * 2 - 1
      var t = i / sr
      var env = Math.exp(-t * 30)
      out[i] = noise * 0.3 * env
    }
    return out
  }

  var SOUND_GENERATORS = {
    catMeow: _generateCatMeow,
    explosion: _generateExplosion,
    birdChirp: _generateBirdChirp,
    rain: _generateRain,
    wind: _generateWind,
    footsteps: _generateFootsteps,
    tone: function(sr, p) { return _generateTone(p.freq || 440, p.dur || 0.5, sr) },
    noise: function(sr, p) { return _generateNoise(p.dur || 1, sr) },
    fm: function(sr, p) { return _generateFMSynth(p.cf || 440, p.mf || 220, p.mi || 2, p.dur || 1, sr) },
  }

  // ─── Global Export ──────────────────────────────────────────────────────
  global.VENGIANCE_AudioMixer = VENGIANCE_AudioMixer

  // ─── Singleton Engine + Window Commands ──────────────────────────────────
  const _singletonEngine = new VENGIANCE_MixerEngine()
  _singletonEngine.init()
  global.VENGIANCE = global.VENGIANCE || {}
  global.VENGIANCE.mixerEngine = _singletonEngine
  global.VENGIANCE.playSound = function (name) {
    if (!_singletonEngine._initialized) _singletonEngine.init()
    return _singletonEngine.playSound(name)
  }
  global.VENGIANCE.playNote = function (freq, duration) {
    if (!_singletonEngine._initialized) _singletonEngine.init()
    _singletonEngine.playTone(freq, duration)
  }
  global.VENGIANCE.generateSound = function (type, params) {
    if (!_singletonEngine._initialized) _singletonEngine.init()
    const samples = _singletonEngine.generateSound(type, params || {})
    return _encodeWAVBrowser(samples, 44100)
  }
  global.VENGIANCE.playBuffer = function (buffer, sampleRate) {
    if (!_singletonEngine._initialized) _singletonEngine.init()
    return _singletonEngine.playBuffer(buffer, sampleRate)
  }
  global.VENGIANCE.stopAll = function () {
    _singletonEngine.dispose()
  }

})(typeof window !== 'undefined' ? window : globalThis)
`;
}

export { generateAudioMixerJS };
export function generateJS() { return generateAudioMixerJS(); }
