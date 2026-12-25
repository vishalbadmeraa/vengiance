// Video Sequencer — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateVideoSequencerJS() {
  return `
/* ===========================================================
   VENGIANCE_VideoSequencer — Multi-track Timeline Editor
   Pure Vanilla JS · Dark Theme · 700+ lines
   =========================================================== */

const VENGIANCE_VideoSequencer = (() => {
  'use strict';

  // ── Helpers ──────────────────────────────────────────────
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const uid = () => Math.random().toString(36).slice(2, 10);

  const COLORS = [
    '#e74c3c','#3498db','#2ecc71','#f1c40f','#9b59b6',
    '#e67e22','#1abc9c','#e84393','#00cec9','#6c5ce7',
    '#fd79a8','#fab1a0','#81ecec','#a29bfe','#ff7675'
  ];

  // ── Default state ────────────────────────────────────────
  const DEFAULTS = {
    tracks: [],
    clips: [],
    keyframes: [],
    effects: [],
    duration: 30,
    fps: 30,
    zoom: 10,
    snapMode: 'frame',
    snapEnabled: true,
    rippleEdit: false,
    loop: false,
    playing: false,
    currentTime: 0,
    selectedClipIds: [],
    previewUrl: null,
    transitionTypes: ['cross-dissolve','fade-in','fade-out','wipe','slide','push','zoom']
  };

  // ── Track factory ────────────────────────────────────────
  function createTrack(type = 'video', name = '') {
    const types = ['video','audio','effect','transition','text','image','color'];
    if (!types.includes(type)) type = 'video';
    return {
      id: uid(),
      type,
      name: name || \`\${type}-\${uid().slice(0,4)}\`,
      muted: false,
      solo: false,
      locked: false,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      height: 48,
      index: 0
    };
  }

  // ── Clip factory ─────────────────────────────────────────
  function createClip(trackId, start, duration, label = 'clip', type = 'video') {
    return {
      id: uid(),
      trackId,
      start,
      duration,
      label,
      type,
      color: COLORS[Math.floor(Math.random() * COLORS.length)],
      src: null,
      imageData: null,
      audioData: null,
      text: null,
      textOptions: { fontFamily: 'Arial', fontSize: 40, fontWeight: 'bold', color: '#ffffff', strokeColor: null, strokeWidth: 0, shadow: null, alignment: 'center', lineHeight: 1.2 },
      waveform: null,
      effects: [],
      transitions: { in: null, out: null },
      transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 },
      keyframes: []
    };
  }

  // ── Keyframe factory ─────────────────────────────────────
  function createKeyframe(clipId, time, props = {}) {
    return {
      id: uid(),
      clipId,
      time,
      props: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1, ...props }
    };
  }

  // ── Effect factory ───────────────────────────────────────
  function createEffect(name = 'custom', duration = 1, params = {}) {
    const known = {
      brightness: { amount: 0 },
      contrast: { amount: 0 },
      saturation: { amount: 0 },
      blur: { radius: 4 },
      hue: { shift: 0 },
      colorize: { r: 255, g: 0, b: 0, amount: 0.5 },
      invert: {},
      grayscale: {},
      sepia: {}
    };
    return { id: uid(), name, duration, params: { ...(known[name] || {}), ...params } };
  }

  // ── Waveform helper ──────────────────────────────────────
  function generateWaveform(len) {
    const w = new Float32Array(len || 128);
    for (let i = 0; i < w.length; i++) {
      w[i] = (Math.random() * 2 - 1) *
        Math.exp(-((i - w.length / 2) ** 2) / ((w.length / 3) ** 2));
    }
    return w;
  }

  // ── Easing functions ──────────────────────────────────────
  function lerp(a, b, t) { return a + (b - a) * t; }
  function easeLinear(t) { return t; }
  function easeIn(t) { return t * t; }
  function easeOut(t) { return t * (2 - t); }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; }
  function easeBounce(t) {
    if (t < 1 / 2.75) return 7.5625 * t * t;
    if (t < 2 / 2.75) { t -= 1.5 / 2.75; return 7.5625 * t * t + 0.75; }
    if (t < 2.5 / 2.75) { t -= 2.25 / 2.75; return 7.5625 * t * t + 0.9375; }
    t -= 2.625 / 2.75; return 7.5625 * t * t + 0.984375;
  }
  function easeElastic(t) {
    if (t === 0 || t === 1) return t;
    return Math.pow(2, -10 * t) * Math.sin((t - 0.075) * (2 * Math.PI) / 0.3) + 1;
  }
  function applyEasing(t, type) {
    switch (type) {
      case 'easeIn': return easeIn(t);
      case 'easeOut': return easeOut(t);
      case 'easeInOut': return easeInOut(t);
      case 'bounce': return easeBounce(t);
      case 'elastic': return easeElastic(t);
      default: return easeLinear(t);
    }
  }

  // ── Snap logic ───────────────────────────────────────────
  function snapTo(value, fps) {
    const divs = { frame: 1, half: 2, quarter: 4 };
    const div = divs[DEFAULTS.snapMode] || 1;
    const quantum = 1 / (fps * div);
    return Math.round(value / quantum) * quantum;
  }

  // ══════════════════════════════════════════════════════════
  //  MAIN CLASS
  // ══════════════════════════════════════════════════════════

  class VideoSequencer {
    constructor() {
      this._state = JSON.parse(JSON.stringify(DEFAULTS));
      this._clipboard = { clips: [], keyframes: [] };
      this._drag = null;
      this._trim = null;
      this._splitAt = null;
      this._selectionBox = null;
      this._zoomTarget = 10;
      this._waveformCache = new Map();
      this._onFrame = null;

      this._el = { root: null, tracks: null, ruler: null, cti: null,
        preview: null, playback: null, zoomSlider: null, snapBtn: null,
        rippleBtn: null, loopBtn: null, infoBar: null, effectsPanel: null,
        transitionPanel: null, keyframePanel: null };
    }

    // ── Public API ──────────────────────────────────────────
    init(container) {
      if (typeof container === 'string')
        container = document.querySelector(container);
      if (!container) throw new Error('VENGIANCE_VideoSequencer: container not found');

      this._buildDOM(container);
      this._bindEvents();
      this._addSampleData();
      this._render();
      return this;
    }

    getState() { return this._state; }
    getCurrentTime() { return this._state.currentTime; }
    setCurrentTime(t) { this._state.currentTime = clamp(t, 0, this._state.duration); this._render(); }
    getDuration() { return this._state.duration; }
    setDuration(d) { this._state.duration = Math.max(1, d); this._render(); }
    getFps() { return this._state.fps; }
    setFps(f) { this._state.fps = clamp(Math.round(f), 1, 120); this._render(); }

    addTrack(type, name) {
      const t = createTrack(type, name);
      t.index = this._state.tracks.length;
      this._state.tracks.push(t);
      this._render();
      return t;
    }

    removeTrack(id) {
      this._state.clips = this._state.clips.filter(c => c.trackId !== id);
      this._state.tracks = this._state.tracks.filter(t => t.id !== id);
      this._state.tracks.forEach((t, i) => t.index = i);
      this._render();
    }

    addClip(trackId, start, duration, label, type) {
      const c = createClip(trackId, start, duration, label, type);
      this._state.clips.push(c);
      this._render();
      return c;
    }

    createTextClip(text, start, duration, options = {}) {
      const trackId = options.trackId || (this._state.tracks.find(t => t.type === 'text')?.id) || this.addTrack('text', 'Text').id;
      const c = createClip(trackId, start, duration, options.label || 'Text', 'text');
      c.text = text;
      c.textOptions = {
        fontFamily: options.fontFamily || 'Arial',
        fontSize: options.fontSize || 40,
        fontWeight: options.fontWeight || 'bold',
        color: options.color || '#ffffff',
        strokeColor: options.strokeColor || null,
        strokeWidth: options.strokeWidth || 0,
        shadow: options.shadow || null,
        alignment: options.alignment || 'center',
        lineHeight: options.lineHeight || 1.2,
        x: options.x || 0,
        y: options.y || 0
      };
      this._state.clips.push(c);
      this._render();
      return c;
    }

    removeClip(id) {
      this._state.clips = this._state.clips.filter(c => c.id !== id);
      this._state.keyframes = this._state.keyframes.filter(k => k.clipId !== id);
      this._render();
    }

    splitClip(clipId, time) {
      const clip = this._state.clips.find(c => c.id === clipId);
      if (!clip || time <= clip.start || time >= clip.start + clip.duration) return;
      const d1 = time - clip.start;
      const d2 = clip.duration - d1;
      const c2 = createClip(clip.trackId, time, d2, clip.label, clip.type);
      c2.color = clip.color;
      c2.effects = [...clip.effects];
      c2.transform = { ...clip.transform };
      clip.duration = d1;
      this._state.clips.push(c2);
      this._render();
    }

    rippleDelete(clipId) {
      const clip = this._state.clips.find(c => c.id === clipId);
      if (!clip) return;
      const gap = clip.duration;
      this._state.clips = this._state.clips.filter(c => c.id !== clipId);
      if (this._state.rippleEdit) {
        const trackClips = this._state.clips.filter(c => c.trackId === clip.trackId && c.start > clip.start);
        trackClips.forEach(c => c.start -= gap);
      }
      this._render();
    }

    createTransition(clipAId, clipBId, type, duration) {
      const clipA = this._state.clips.find(c => c.id === clipAId);
      const clipB = this._state.clips.find(c => c.id === clipBId);
      if (!clipA || !clipB) return null;
      const transition = { id: uid(), clipAId, clipBId, type, duration };
      if (!this._state.transitions) this._state.transitions = [];
      this._state.transitions.push(transition);
      return transition;
    }

    addKeyframe(clipId, time, props) {
      const k = createKeyframe(clipId, time, props);
      this._state.keyframes.push(k);
      this._renderKeyframePanel();
      return k;
    }

    createKeyframeForProperty(clipId, property, time, value, easing = 'linear') {
      const clip = this._state.clips.find(c => c.id === clipId);
      if (!clip) return null;
      const props = {};
      props[property] = value;
      const k = createKeyframe(clipId, time, props);
      k.easing = easing;
      k.property = property;
      this._state.keyframes.push(k);
      this._renderKeyframePanel();
      return k;
    }

    removeKeyframe(id) {
      this._state.keyframes = this._state.keyframes.filter(k => k.id !== id);
      this._renderKeyframePanel();
    }

    addEffectToClip(clipId, name, params) {
      const e = createEffect(name, 1, params);
      const clip = this._state.clips.find(c => c.id === clipId);
      if (clip) clip.effects.push(e);
      this._renderEffectsPanel();
      return e;
    }

    removeEffectFromClip(clipId, effectId) {
      const clip = this._state.clips.find(c => c.id === clipId);
      if (clip) clip.effects = clip.effects.filter(e => e.id !== effectId);
      this._renderEffectsPanel();
    }

    exportTiming() {
      const data = {
        fps: this._state.fps,
        duration: this._state.duration,
        tracks: this._state.tracks.map(t => ({
          id: t.id, name: t.name, type: t.type, color: t.color, muted: t.muted
        })),
        clips: this._state.clips.map(c => ({
          id: c.id, trackId: c.trackId, start: c.start,
          duration: c.duration, label: c.label, type: c.type, color: c.color,
          transform: c.transform, effects: c.effects,
          transitions: c.transitions
        })),
        keyframes: this._state.keyframes.map(k => ({
          clipId: k.clipId, time: k.time, props: k.props
        }))
      };
      return JSON.stringify(data, null, 2);
    }

    // ── Playback ────────────────────────────────────────────
    play() {
      if (this._state.playing) return;
      this._state.playing = true;
      this._el.playback.classList.add('active');
      this._updatePlaybackBtn();
      const fps = this._state.fps;
      const step = 1 / fps;
      let last = performance.now();
      const loop = () => {
        if (!this._state.playing) return;
        const now = performance.now();
        const delta = (now - last) / 1000;
        last = now;
        let next = this._state.currentTime + delta;
        if (next >= this._state.duration) {
          if (this._state.loop) next = 0;
          else { next = this._state.duration; this.stop(); return; }
        }
        this._state.currentTime = next;
        this._updateCTIPosition();
        this._updatePreviewFrame();
        this._compositeFrame(this._state.currentTime);
        if (this._onFrame) this._onFrame(this._state.currentTime);
        requestAnimationFrame(loop);
      };
      this._animFrame = requestAnimationFrame(loop);
    }

    stop() {
      this._state.playing = false;
      this._el.playback.classList.remove('active');
      this._updatePlaybackBtn();
      if (this._animFrame) { cancelAnimationFrame(this._animFrame); this._animFrame = null; }
    }

    pause() { this.stop(); }
    frameStep(dir) {
      const fps = this._state.fps;
      const step = 1 / fps;
      this._state.currentTime = clamp(this._state.currentTime + dir * step, 0, this._state.duration);
      this._updateCTIPosition();
      this._updatePreviewFrame();
    }
    goToStart() { this._state.currentTime = 0; this._updateCTIPosition(); this._updatePreviewFrame(); }
    goToEnd() { this._state.currentTime = this._state.duration; this._updateCTIPosition(); this._updatePreviewFrame(); }

    onFrame(cb) { this._onFrame = cb; }

    // ── DOM Construction ────────────────────────────────────
    _buildDOM(container) {
      const root = container.appendChild(document.createElement('div'));
      root.className = 'vengiance-sequencer';
      root.style.cssText = \`
        all:initial;display:flex;flex-direction:column;height:100%;
        background:#1a1a2e;color:#e0e0e0;font:13px/1.5 'Segoe UI',sans-serif;
        overflow:hidden;user-select:none;--bg:#1a1a2e;--bg2:#16213e;
        --bg3:#0f3460;--accent:#e94560;--text:#e0e0e0;--text2:#8892b0;
        --border:#2a2a4a;--handle:#e94560;
      \`;
      root.innerHTML = this._getHTML();
      this._el.root = root;
      this._cacheElements(root);
    }

    _getHTML() {
      return \`
        <div class="vs-topbar" style="display:flex;align-items:center;gap:6px;padding:6px 10px;background:var(--bg2);border-bottom:1px solid var(--border);flex-wrap:wrap;min-height:40px;">
          <button class="vs-btn vs-play" data-action="play" title="Play/Space">▶</button>
          <button class="vs-btn" data-action="stop" title="Stop">■</button>
          <button class="vs-btn" data-action="frame-back" title="← Frame">◀</button>
          <button class="vs-btn" data-action="frame-fwd" title="Frame →">▶</button>
          <button class="vs-btn" data-action="start" title="Go to Start">⏮</button>
          <button class="vs-btn" data-action="end" title="Go to End">⏭</button>
          <span style="color:var(--text2);margin:0 4px;">|</span>
          <button class="vs-btn vs-snap" data-action="snap" title="Snap Toggle">⊞</button>
          <button class="vs-btn vs-ripple" data-action="ripple" title="Ripple Edit">↗</button>
          <button class="vs-btn vs-loop" data-action="loop" title="Loop">↺</button>
          <span style="color:var(--text2);margin:0 4px;">|</span>
          <button class="vs-btn" data-action="add-track" title="Add Track">+Track</button>
          <select class="vs-select" data-action="track-type" style="padding:2px 4px;background:var(--bg3);color:var(--text);border:1px solid var(--border);border-radius:3px;">
            <option value="video">Video</option><option value="audio">Audio</option>
            <option value="effect">Effect</option><option value="transition">Transition</option>
            <option value="text">Text</option><option value="image">Image</option><option value="color">Color</option>
          </select>
          <span style="margin-left:auto;display:flex;align-items:center;gap:6px;color:var(--text2);font-size:12px;">
            <span class="vs-time-display">00:00:00</span>
            <span style="color:var(--text2);">/</span>
            <span class="vs-duration-display">00:30:00</span>
            <input type="range" class="vs-zoom" min="2" max="50" value="10" style="width:80px;height:4px;accent-color:var(--accent);">
            <span class="vs-zoom-label">10x</span>
          </span>
        </div>
        <div class="vs-main" style="display:flex;flex:1;overflow:hidden;">
          <div class="vs-tracks-panel" style="flex:1;display:flex;flex-direction:column;overflow:hidden;border-right:1px solid var(--border);">
            <div class="vs-ruler-area" style="height:28px;background:var(--bg2);border-bottom:1px solid var(--border);position:relative;overflow:hidden;">
              <canvas class="vs-ruler-canvas" style="width:100%;height:100%;display:block;"></canvas>
              <div class="vs-cti" style="position:absolute;top:0;width:2px;height:100%;background:var(--accent);pointer-events:none;left:0;z-index:10;"></div>
            </div>
            <div class="vs-timeline-body" style="flex:1;overflow:auto;position:relative;">
              <div class="vs-tracks-container" style="position:relative;min-height:100%;"></div>
              <div class="vs-cti-track" style="position:absolute;top:0;width:2px;height:100%;background:var(--accent);pointer-events:none;left:0;z-index:10;"></div>
              <div class="vs-selection-box" style="position:absolute;border:1px solid var(--accent);background:rgba(233,69,96,0.08);pointer-events:none;display:none;z-index:5;"></div>
            </div>
          </div>
          <div class="vs-sidebar" style="width:280px;display:flex;flex-direction:column;background:var(--bg2);border-left:1px solid var(--border);flex-shrink:0;">
            <div class="vs-preview-area" style="height:180px;background:#000;display:flex;align-items:center;justify-content:center;border-bottom:1px solid var(--border);position:relative;overflow:hidden;">
              <canvas class="vs-preview-canvas" width="320" height="180" style="width:100%;height:100%;display:block;image-rendering:pixelated;"></canvas>
              <video class="vs-preview-video" style="max-width:100%;max-height:100%;object-fit:contain;display:none;" muted></video>
              <div class="vs-preview-placeholder" style="color:var(--text2);font-size:12px;display:none;">Preview</div>
            </div>
            <div class="vs-tab-bar" style="display:flex;border-bottom:1px solid var(--border);">
              <button class="vs-tab active" data-tab="effects" style="flex:1;padding:6px;background:transparent;color:var(--text2);border:none;cursor:pointer;font-size:11px;border-bottom:2px solid transparent;">Effects</button>
              <button class="vs-tab" data-tab="transitions" style="flex:1;padding:6px;background:transparent;color:var(--text2);border:none;cursor:pointer;font-size:11px;border-bottom:2px solid transparent;">Transitions</button>
              <button class="vs-tab" data-tab="keyframes" style="flex:1;padding:6px;background:transparent;color:var(--text2);border:none;cursor:pointer;font-size:11px;border-bottom:2px solid transparent;">Keyframes</button>
            </div>
            <div class="vs-panel-content" style="flex:1;overflow-y:auto;padding:4px;"></div>
          </div>
        </div>
      \`;
    }

    _cacheElements(root) {
      const $ = (s) => root.querySelector(s);
      const $$ = (s) => root.querySelectorAll(s);
      this._el.preview = $('.vs-preview-video');
      this._el.previewCanvas = $('.vs-preview-canvas');
      this._el.previewPlaceholder = $('.vs-preview-placeholder');
      this._el.rulerCanvas = $('.vs-ruler-canvas');
      this._el.cti = $('.vs-cti');
      this._el.ctiTrack = $('.vs-cti-track');
      this._el.tracksContainer = $('.vs-tracks-container');
      this._el.selectionBox = $('.vs-selection-box');
      this._el.timelineBody = $('.vs-timeline-body');
      this._el.rulerArea = $('.vs-ruler-area');
      this._el.playback = $('.vs-play');
      this._el.timeDisplay = $('.vs-time-display');
      this._el.durationDisplay = $('.vs-duration-display');
      this._el.zoomSlider = $('.vs-zoom');
      this._el.zoomLabel = $('.vs-zoom-label');
      this._el.snapBtn = $('.vs-snap');
      this._el.rippleBtn = $('.vs-ripple');
      this._el.loopBtn = $('.vs-loop');
      this._el.panelContent = $('.vs-panel-content');
      this._el.btns = $$('.vs-btn');
      this._el.tabs = $$('.vs-tab');
      this._el.trackTypeSelect = $('[data-action="track-type"]');
      this._el.infoBar = $('.vs-info-bar');
    }

    // ── Events ──────────────────────────────────────────────
    _bindEvents() {
      const r = this._el.root;
      const self = this;

      // Toolbar buttons
      r.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        switch (action) {
          case 'play': self._state.playing ? self.pause() : self.play(); break;
          case 'stop': self.stop(); break;
          case 'frame-back': self.frameStep(-1); break;
          case 'frame-fwd': self.frameStep(1); break;
          case 'start': self.goToStart(); break;
          case 'end': self.goToEnd(); break;
          case 'snap': self._toggleSnap(); break;
          case 'ripple': self._toggleRipple(); break;
          case 'loop': self._toggleLoop(); break;
          case 'add-track': self._addTrackFromUI(); break;
          case 'delete-track': {
            const id = btn.dataset.trackId;
            if (id) self.removeTrack(id);
            break;
          }
          case 'delete-clip': {
            const id = btn.dataset.clipId;
            if (id) self.removeClip(id);
            break;
          }
          case 'split-clip': {
            const id = btn.dataset.clipId;
            if (id) self.splitClip(id, self._state.currentTime);
            break;
          }
          case 'ripple-del': {
            const id = btn.dataset.clipId;
            if (id) self.rippleDelete(id);
            break;
          }
          case 'copy-clip': {
            const id = btn.dataset.clipId;
            const clip = self._state.clips.find(c => c.id === id);
            if (clip) {
              self._clipboard.clips = [{ ...clip, id: uid() }];
              self._clipboard.keyframes = self._state.keyframes
                .filter(k => k.clipId === id)
                .map(k => ({ ...k, id: uid(), clipId: self._clipboard.clips[0].id }));
            }
            break;
          }
          case 'paste-clip': {
            const trackId = btn.dataset.trackId;
            if (self._clipboard.clips.length && trackId) {
              const ref = self._clipboard.clips[0];
              const c = createClip(trackId, self._state.currentTime, ref.duration, ref.label, ref.type);
              c.color = ref.color; c.effects = ref.effects.map(e => ({ ...e, id: uid() }));
              c.transform = { ...ref.transform };
              self._state.clips.push(c);
              self._clipboard.keyframes
                .filter(k => k.clipId === ref.id)
                .forEach(k => {
                  const nk = createKeyframe(c.id, k.time, k.props);
                  self._state.keyframes.push(nk);
                });
              self._render();
            }
            break;
          }
          case 'mute': {
            const id = btn.dataset.trackId;
            const t = self._state.tracks.find(t => t.id === id);
            if (t) { t.muted = !t.muted; self._render(); }
            break;
          }
          case 'solo': {
            const id = btn.dataset.trackId;
            const t = self._state.tracks.find(t => t.id === id);
            if (t) { t.solo = !t.solo; self._render(); }
            break;
          }
          case 'lock': {
            const id = btn.dataset.trackId;
            const t = self._state.tracks.find(t => t.id === id);
            if (t) { t.locked = !t.locked; self._render(); }
            break;
          }
          case 'add-effect': {
            const clipId = btn.dataset.clipId;
            const name = btn.dataset.effectName;
            if (clipId && name) self.addEffectToClip(clipId, name);
            break;
          }
          case 'remove-effect': {
            const clipId = btn.dataset.clipId;
            const effectId = btn.dataset.effectId;
            if (clipId && effectId) self.removeEffectFromClip(clipId, effectId);
            break;
          }
        }
      });

      // Tab switching
      r.addEventListener('click', (e) => {
        const tab = e.target.closest('.vs-tab');
        if (!tab) return;
        this._el.tabs.forEach(t => { t.classList.remove('active'); t.style.color = 'var(--text2)'; t.style.borderBottomColor = 'transparent'; });
        tab.classList.add('active');
        tab.style.color = 'var(--accent)';
        tab.style.borderBottomColor = 'var(--accent)';
        this._switchTab(tab.dataset.tab);
      });

      // Zoom slider
      this._el.zoomSlider.addEventListener('input', () => {
        const v = parseInt(this._el.zoomSlider.value);
        this._zoomTarget = v;
        this._state.zoom = v;
        this._el.zoomLabel.textContent = v + 'x';
        this._render();
      });

      // Ruler click → seek
      this._el.rulerArea.addEventListener('click', (e) => {
        const rect = this._el.rulerArea.getBoundingClientRect();
        const x = e.clientX - rect.left;
        this._seekFromX(x);
      });

      // Timeline body click (CTI drag + clip click/drag)
      this._el.timelineBody.addEventListener('mousedown', (e) => {
        const rect = this._el.timelineBody.getBoundingClientRect();
        const x = e.clientX - rect.left + this._el.timelineBody.scrollLeft;
        const y = e.clientY - rect.top + this._el.timelineBody.scrollTop;

        // Check CTI drag
        const ctiX = this._timeToX(this._state.currentTime);
        if (Math.abs(x - ctiX) < 6) {
          this._startCTIDrag(e);
          return;
        }

        // Check clip edges for trim
        const clip = this._findClipAt(x, y);
        if (clip) {
          const cx = this._timeToX(clip.start);
          const cw = this._timeToX(clip.duration);
          const edgeThreshold = 5;
          if (Math.abs(x - cx) < edgeThreshold) {
            this._startTrim(clip, 'in', e);
            return;
          }
          if (Math.abs(x - (cx + cw)) < edgeThreshold) {
            this._startTrim(clip, 'out', e);
            return;
          }
          // Selection
          if (!e.ctrlKey) this._state.selectedClipIds = [];
          const idx = this._state.selectedClipIds.indexOf(clip.id);
          if (idx === -1) this._state.selectedClipIds.push(clip.id);
          this._startClipDrag(clip, e);
          this._render();
          return;
        }

        // Selection box
        this._startSelectionBox(e);
      });

      // Global mousemove / mouseup
      document.addEventListener('mousemove', (e) => this._onMouseMove(e));
      document.addEventListener('mouseup', (e) => this._onMouseUp(e));

      // Keyboard shortcuts
      document.addEventListener('keydown', (e) => {
        if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT' || e.target.tagName === 'TEXTAREA') return;
        const key = e.key;
        if (key === ' ') { e.preventDefault(); this._state.playing ? this.pause() : this.play(); }
        if (key === 'ArrowLeft' && e.shiftKey) { e.preventDefault(); this.frameStep(-1); }
        if (key === 'ArrowRight' && e.shiftKey) { e.preventDefault(); this.frameStep(1); }
        if (key === 'Home') { e.preventDefault(); this.goToStart(); }
        if (key === 'End') { e.preventDefault(); this.goToEnd(); }
        if (key === 's' || key === 'S') {
          if (this._state.selectedClipIds.length === 1) {
            e.preventDefault();
            this.splitClip(this._state.selectedClipIds[0], this._state.currentTime);
          }
        }
        if (key === 'Delete' || key === 'Backspace') {
          this._state.selectedClipIds.forEach(id => this.removeClip(id));
          this._state.selectedClipIds = [];
        }
        if (key === 'c' && e.ctrlKey) {
          if (this._state.selectedClipIds.length === 1) {
            const clip = this._state.clips.find(c => c.id === this._state.selectedClipIds[0]);
            if (clip) {
              this._clipboard.clips = [{ ...clip, id: uid() }];
              this._clipboard.keyframes = this._state.keyframes
                .filter(k => k.clipId === clip.id)
                .map(k => ({ ...k, id: uid(), clipId: this._clipboard.clips[0].id }));
            }
          }
        }
        if (key === 'v' && e.ctrlKey) {
          const firstTrack = this._state.tracks[0];
          if (this._clipboard.clips.length && firstTrack) {
            const ref = this._clipboard.clips[0];
            const c = createClip(firstTrack.id, this._state.currentTime, ref.duration, ref.label, ref.type);
            c.color = ref.color; c.effects = ref.effects.map(e => ({ ...e, id: uid() }));
            c.transform = { ...ref.transform };
            this._state.clips.push(c);
            this._clipboard.keyframes
              .filter(k => k.clipId === ref.id)
              .forEach(k => {
                const nk = createKeyframe(c.id, k.time, k.props);
                this._state.keyframes.push(nk);
              });
            this._render();
          }
        }
      });

      // Scroll sync ruler
      this._el.timelineBody.addEventListener('scroll', () => {
        this._renderRuler();
      });

      // Wheel zoom
      this._el.timelineBody.addEventListener('wheel', (e) => {
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          const delta = e.deltaY > 0 ? -1 : 1;
          const v = clamp(this._zoomTarget + delta, 2, 50);
          this._zoomTarget = v;
          this._state.zoom = v;
          this._el.zoomSlider.value = v;
          this._el.zoomLabel.textContent = v + 'x';
          this._render();
        }
      }, { passive: false });
    }

    // ── Drag / Trim / Selection ────────────────────────────
    _startClipDrag(clip, e) {
      if (this._getTrack(clip.trackId)?.locked) return;
      this._drag = { clip, startX: e.clientX, origStart: clip.start, origTrack: clip.trackId };
    }

    _startTrim(clip, edge, e) {
      if (this._getTrack(clip.trackId)?.locked) return;
      this._trim = { clip, edge, startX: e.clientX, origStart: clip.start, origDuration: clip.duration };
    }

    _startCTIDrag(e) {
      this._drag = { cti: true, startX: e.clientX, origTime: this._state.currentTime };
    }

    _startSelectionBox(e) {
      const body = this._el.timelineBody;
      const rect = body.getBoundingClientRect();
      this._selectionBox = {
        startX: e.clientX - rect.left + body.scrollLeft,
        startY: e.pageY - body.getBoundingClientRect().top + body.scrollTop,
        el: this._el.selectionBox
      };
      this._el.selectionBox.style.display = 'block';
    }

    _onMouseMove(e) {
      if (this._drag) {
        if (this._drag.cti) {
          const rect = this._el.timelineBody.getBoundingClientRect();
          const x = e.clientX - rect.left + this._el.timelineBody.scrollLeft;
          const t = this._xToTime(x);
          this._state.currentTime = clamp(t, 0, this._state.duration);
          if (this._state.snapEnabled) this._state.currentTime = snapTo(this._state.currentTime, this._state.fps);
          this._updateCTIPosition();
          this._updatePreviewFrame();
        } else if (this._drag.clip) {
          const clip = this._drag.clip;
          const track = this._getTrack(clip.trackId);
          if (track?.locked) return;
          const dx = (e.clientX - this._drag.startX) / this._state.zoom;
          let newStart = this._drag.origStart + dx;
          if (this._state.snapEnabled) newStart = snapTo(newStart, this._state.fps);
          clip.start = Math.max(0, newStart);
          // ripple mode: push subsequent clips
          if (this._state.rippleEdit) {
            const siblings = this._state.clips.filter(c => c.trackId === clip.trackId && c.id !== clip.id)
              .sort((a, b) => a.start - b.start);
            let cursor = clip.start + clip.duration;
            siblings.forEach(c => {
              if (c.start >= cursor) { c.start = cursor; cursor = c.start + c.duration; }
              else cursor = Math.max(cursor, c.start + c.duration);
            });
          }
          this._render();
        }
      }
      if (this._trim) {
        const clip = this._trim.clip;
        const track = this._getTrack(clip.trackId);
        if (track?.locked) return;
        const dx = (e.clientX - this._trim.startX) / this._state.zoom;
        if (this._trim.edge === 'in') {
          let newStart = this._trim.origStart + dx;
          if (this._state.snapEnabled) newStart = snapTo(newStart, this._state.fps);
          const maxStart = this._trim.origStart + this._trim.origDuration - 0.1;
          clip.start = clamp(newStart, 0, maxStart);
          clip.duration = this._trim.origDuration - (clip.start - this._trim.origStart);
        } else {
          let newDur = this._trim.origDuration + dx;
          if (this._state.snapEnabled) {
            const endTime = snapTo(this._trim.origStart + newDur, this._state.fps);
            newDur = endTime - this._trim.origStart;
          }
          clip.duration = Math.max(0.1, newDur);
        }
        this._render();
      }
      if (this._selectionBox) {
        const body = this._el.timelineBody;
        const rect = body.getBoundingClientRect();
        const curX = e.clientX - rect.left + body.scrollLeft;
        const curY = e.pageY - rect.top + body.scrollTop;
        const x1 = Math.min(this._selectionBox.startX, curX);
        const y1 = Math.min(this._selectionBox.startY, curY);
        const x2 = Math.max(this._selectionBox.startX, curX);
        const y2 = Math.max(this._selectionBox.startY, curY);
        this._el.selectionBox.style.left = x1 + 'px';
        this._el.selectionBox.style.top = y1 + 'px';
        this._el.selectionBox.style.width = (x2 - x1) + 'px';
        this._el.selectionBox.style.height = (y2 - y1) + 'px';
        // select clips within box
        this._state.selectedClipIds = [];
        this._state.clips.forEach(c => {
          const cx = this._timeToX(c.start);
          const cy = this._getTrackY(c.trackId);
          const cw = this._timeToX(c.duration);
          const ch = 40;
          if (cx + cw > x1 && cx < x2 && cy + ch > y1 && cy < y2) {
            this._state.selectedClipIds.push(c.id);
          }
        });
        this._render();
      }
    }

    _onMouseUp(e) {
      if (this._selectionBox) {
        this._el.selectionBox.style.display = 'none';
        this._selectionBox = null;
        this._render();
      }
      this._drag = null;
      this._trim = null;
    }

    // ── Coordinate helpers ──────────────────────────────────
    _timeToX(t) { return t * this._state.zoom; }
    _xToTime(x) { return x / this._state.zoom; }
    _getTrack(id) { return this._state.tracks.find(t => t.id === id); }
    _getTrackIndex(id) { return this._state.tracks.findIndex(t => t.id === id); }
    _getTrackY(trackId) {
      let y = 0;
      for (const t of this._state.tracks) {
        if (t.id === trackId) return y;
        y += t.height + 2;
      }
      return y;
    }

    _findClipAt(x, y) {
      for (const t of this._state.tracks) {
        const ty = this._getTrackY(t.id);
        if (y >= ty && y < ty + t.height) {
          const clips = this._state.clips.filter(c => c.trackId === t.id);
          for (const c of clips) {
            const cx = this._timeToX(c.start);
            const cw = this._timeToX(c.duration);
            if (x >= cx && x <= cx + cw) return c;
          }
        }
      }
      return null;
    }

    _seekFromX(x) {
      const t = this._xToTime(x + this._el.timelineBody.scrollLeft);
      this._state.currentTime = clamp(t, 0, this._state.duration);
      if (this._state.snapEnabled) this._state.currentTime = snapTo(this._state.currentTime, this._state.fps);
      this._updateCTIPosition();
      this._updatePreviewFrame();
    }

    // ── Toggles ─────────────────────────────────────────────
    _toggleSnap() {
      this._state.snapEnabled = !this._state.snapEnabled;
      this._el.snapBtn.style.color = this._state.snapEnabled ? 'var(--accent)' : 'var(--text2)';
    }
    _toggleRipple() {
      this._state.rippleEdit = !this._state.rippleEdit;
      this._el.rippleBtn.style.color = this._state.rippleEdit ? 'var(--accent)' : 'var(--text2)';
    }
    _toggleLoop() {
      this._state.loop = !this._state.loop;
      this._el.loopBtn.style.color = this._state.loop ? 'var(--accent)' : 'var(--text2)';
    }

    // ── Add track from UI ───────────────────────────────────
    _addTrackFromUI() {
      const type = this._el.trackTypeSelect.value;
      this.addTrack(type);
    }

    // ── Tab switching ───────────────────────────────────────
    _switchTab(tab) {
      switch (tab) {
        case 'effects': this._renderEffectsPanel(); break;
        case 'transitions': this._renderTransitionPanel(); break;
        case 'keyframes': this._renderKeyframePanel(); break;
      }
    }

    // ── Preview ─────────────────────────────────────────────
    _updatePreviewFrame() {
      const t = this._state.currentTime;
      this._el.timeDisplay.textContent = this._formatTime(t);
      if (this._el.preview.readyState >= 2) {
        try { this._el.preview.currentTime = t; } catch (e) { /* non-fatal */ }
      }
      this._compositeFrame(t);
    }

    _updateCTIPosition() {
      const x = this._timeToX(this._state.currentTime);
      this._el.cti.style.left = x + 'px';
      this._el.ctiTrack.style.left = (x - this._el.timelineBody.scrollLeft) + 'px';
    }

    _updatePlaybackBtn() {
      this._el.playback.textContent = this._state.playing ? '⏸' : '▶';
    }

    _formatTime(seconds) {
      const s = Math.floor(seconds);
      const f = Math.round((seconds - s) * this._state.fps);
      const m = Math.floor(s / 60);
      const h = Math.floor(m / 60);
      return \`\${String(h).padStart(2,'0')}:\${String(m % 60).padStart(2,'0')}:\${String(s % 60).padStart(2,'0')}.\${String(f).padStart(2,'0')}\`;
    }

    // ── Render ──────────────────────────────────────────────
    _render() {
      this._renderTracks();
      this._renderRuler();
      this._updateCTIPosition();
      this._updatePlaybackBtn();
      this._el.timeDisplay.textContent = this._formatTime(this._state.currentTime);
      this._el.durationDisplay.textContent = this._formatTime(this._state.duration);
      this._el.snapBtn.style.color = this._state.snapEnabled ? 'var(--accent)' : 'var(--text2)';
      this._el.rippleBtn.style.color = this._state.rippleEdit ? 'var(--accent)' : 'var(--text2)';
      this._el.loopBtn.style.color = this._state.loop ? 'var(--accent)' : 'var(--text2)';
      this._compositeFrame(this._state.currentTime);
    }

    _renderTracks() {
      const container = this._el.tracksContainer;
      const scrollLeft = this._el.timelineBody.scrollLeft;
      let html = '';

      this._state.tracks.forEach((track) => {
        const ty = this._getTrackY(track.id);
        const clips = this._state.clips.filter(c => c.trackId === track.id);
        const hasSolo = this._state.tracks.some(t => t.solo);
        const effectiveMute = track.muted || (hasSolo && !track.solo);

        // Track header
        html += \`
          <div class="vs-track-row" data-track-id="\${track.id}" style="
            position:absolute;top:\${ty}px;left:0;right:0;height:\${track.height}px;
            border-bottom:1px solid var(--border);background:var(--bg3);overflow:hidden;
          ">
            <div class="vs-track-header" style="
              position:absolute;left:0;top:0;bottom:0;width:160px;
              background:var(--bg2);border-right:1px solid var(--border);
              padding:2px 4px;z-index:2;display:flex;flex-direction:column;
              justify-content:center;font-size:11px;
            ">
              <div style="display:flex;align-items:center;gap:3px;flex-wrap:wrap;">
                <span style="
                  display:inline-block;width:8px;height:8px;border-radius:2px;
                  background:\${track.color};flex-shrink:0;
                "></span>
                <span style="color:var(--text);font-weight:600;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:70px;">\${track.name}</span>
                <span style="color:var(--text2);font-size:9px;text-transform:uppercase;">\${track.type}</span>
              </div>
              <div style="display:flex;gap:2px;margin-top:2px;">
                <button class="vs-btn-icon \${track.muted?'active':''}" data-action="mute"
                  data-track-id="\${track.id}" title="Mute" style="
                  font-size:9px;padding:1px 4px;background:\${track.muted?'var(--accent)':'transparent'};
                  color:\${track.muted?'#fff':'var(--text2)'};border:1px solid var(--border);
                  border-radius:2px;cursor:pointer;
                ">M</button>
                <button class="vs-btn-icon \${track.solo?'active':''}" data-action="solo"
                  data-track-id="\${track.id}" title="Solo" style="
                  font-size:9px;padding:1px 4px;background:\${track.solo?'#f1c40f':'transparent'};
                  color:\${track.solo?'#000':'var(--text2)'};border:1px solid var(--border);
                  border-radius:2px;cursor:pointer;
                ">S</button>
                <button class="vs-btn-icon \${track.locked?'active':''}" data-action="lock"
                  data-track-id="\${track.id}" title="Lock" style="
                  font-size:9px;padding:1px 4px;background:\${track.locked?'#888':'transparent'};
                  color:\${track.locked?'#fff':'var(--text2)'};border:1px solid var(--border);
                  border-radius:2px;cursor:pointer;
                ">L</button>
                <button class="vs-btn-icon" data-action="delete-track"
                  data-track-id="\${track.id}" title="Delete Track" style="
                  font-size:9px;padding:1px 4px;background:transparent;
                  color:var(--accent);border:1px solid var(--border);
                  border-radius:2px;cursor:pointer;
                ">✕</button>
                <button class="vs-btn-icon" data-action="paste-clip"
                  data-track-id="\${track.id}" title="Paste" style="
                  font-size:9px;padding:1px 4px;background:transparent;
                  color:var(--text2);border:1px solid var(--border);
                  border-radius:2px;cursor:pointer;
                ">📋</button>
              </div>
            </div>
            <div class="vs-track-clips" style="
              position:absolute;left:160px;top:0;right:0;bottom:0;overflow:visible;
            ">
          \${clips.map(c => this._renderClipHTML(c, effectiveMute, scrollLeft)).join('')}
          \${track.type === 'audio' && clips.length === 0 ? \`
            <div style="position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);color:var(--text2);font-size:10px;opacity:0.4;">Audio Track</div>
          \` : ''}
            </div>
          </div>
        \`;
      });

      // Background for empty area
      if (this._state.tracks.length === 0) {
        html += \`
          <div style="position:absolute;top:0;left:0;right:0;bottom:0;display:flex;
            align-items:center;justify-content:center;color:var(--text2);font-size:13px;
            opacity:0.5;pointer-events:none;">
            No tracks — click +Track to add one
          </div>
        \`;
      }

      // Set container height
      const totalHeight = this._state.tracks.reduce((sum, t) => sum + t.height + 2, 0) + 200;
      container.style.height = Math.max(totalHeight, 300) + 'px';
      container.style.width = Math.max(this._timeToX(this._state.duration) + 200, this._el.timelineBody.clientWidth) + 'px';
      container.innerHTML = html;
    }

    _renderClipHTML(clip, muted, scrollLeft) {
      const x = this._timeToX(clip.start);
      const w = Math.max(this._timeToX(clip.duration), 8);
      const isSelected = this._state.selectedClipIds.includes(clip.id);
      const isAudio = clip.type === 'audio';

      // Generate waveform for audio clips
      let waveformHtml = '';
      if (isAudio) {
        if (!clip.waveform) {
          clip.waveform = generateWaveform(64);
        }
        const wf = clip.waveform;
        const barW = Math.max(1, w / wf.length);
        const halfH = 18;
        const bars = Array.from(wf).map((v, i) => {
          const h = clamp(Math.abs(v) * halfH, 1, halfH);
          const y = halfH - h / 2;
          return \`<rect x="\${i * barW}" y="\${y}" width="\${Math.max(1, barW - 1)}" height="\${h}" fill="\${clip.color}" opacity="0.6"/>\`;
        }).join('');
        waveformHtml = \`<svg style="position:absolute;top:5px;left:2px;width:\${w}px;height:36px;pointer-events:none;" viewBox="0 0 \${w} 36">\${bars}</svg>\`;
      }

      return \`
        <div class="vs-clip \${isSelected?'selected':''}" data-clip-id="\${clip.id}"
          style="
            position:absolute;left:\${x}px;top:4px;width:\${w}px;height:40px;
            background:\${isSelected ? clip.color : clip.color + 'cc'};
            border:\${isSelected ? '2px solid #fff' : '1px solid rgba(255,255,255,0.15)'};
            border-radius:4px;cursor:pointer;overflow:hidden;
            box-shadow:\${isSelected ? '0 0 8px rgba(255,255,255,0.2)' : 'none'};
            opacity:\${muted ? 0.4 : 1};
            transition:box-shadow 0.15s;
            z-index:\${isSelected ? 3 : 1};
          "
          title="\${clip.label} (\${clip.start.toFixed(2)}s - \${(clip.start + clip.duration).toFixed(2)}s)"
        >
          \${waveformHtml}
          <div style="
            position:absolute;left:4px;top:50%;transform:translateY(-50%);
            font-size:10px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,0.8);
            white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:90%;
            pointer-events:none;
          ">\${clip.label}</div>
          <div style="
            position:absolute;right:4px;bottom:2px;font-size:8px;color:rgba(255,255,255,0.7);
            pointer-events:none;
          ">\${clip.duration.toFixed(1)}s</div>
          <!-- Trim handles -->
          <div style="
            position:absolute;left:0;top:0;bottom:0;width:4px;
            cursor:col-resize;background:rgba(0,0,0,0.2);border-radius:4px 0 0 4px;
          "></div>
          <div style="
            position:absolute;right:0;top:0;bottom:0;width:4px;
            cursor:col-resize;background:rgba(0,0,0,0.2);border-radius:0 4px 4px 0;
          "></div>
          <!-- Context buttons on hover -->
          <div class="vs-clip-actions" style="
            position:absolute;top:2px;right:2px;display:none;gap:2px;z-index:5;
          ">
            <button class="vs-btn-icon" data-action="split-clip" data-clip-id="\${clip.id}"
              style="font-size:8px;padding:0 3px;background:rgba(0,0,0,0.6);color:#fff;border:none;border-radius:2px;cursor:pointer;">✂</button>
            <button class="vs-btn-icon" data-action="delete-clip" data-clip-id="\${clip.id}"
              style="font-size:8px;padding:0 3px;background:rgba(0,0,0,0.6);color:var(--accent);border:none;border-radius:2px;cursor:pointer;">✕</button>
            <button class="vs-btn-icon" data-action="ripple-del" data-clip-id="\${clip.id}"
              style="font-size:8px;padding:0 3px;background:rgba(0,0,0,0.6);color:#f1c40f;border:none;border-radius:2px;cursor:pointer;">↗</button>
            <button class="vs-btn-icon" data-action="copy-clip" data-clip-id="\${clip.id}"
              style="font-size:8px;padding:0 3px;background:rgba(0,0,0,0.6);color:#fff;border:none;border-radius:2px;cursor:pointer;">📋</button>
          </div>
        </div>
      \`;
    }

    _renderRuler() {
      const canvas = this._el.rulerCanvas;
      const rect = this._el.rulerArea.getBoundingClientRect();
      canvas.width = rect.width * 2;
      canvas.height = rect.height * 2;
      canvas.style.width = rect.width + 'px';
      canvas.style.height = rect.height + 'px';
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      ctx.clearRect(0, 0, rect.width, rect.height);

      const scrollLeft = this._el.timelineBody.scrollLeft;
      const fps = this._state.fps;
      const zoom = this._state.zoom;

      ctx.fillStyle = '#16213e';
      ctx.fillRect(0, 0, rect.width, rect.height);

      // Determine tick interval
      const pxPerSec = zoom;
      let majorInterval, minorInterval;
      if (pxPerSec < 20) { majorInterval = 5; minorInterval = 1; }
      else if (pxPerSec < 50) { majorInterval = 2; minorInterval = 1; }
      else if (pxPerSec < 100) { majorInterval = 1; minorInterval = 0.5; }
      else { majorInterval = 0.5; minorInterval = 0.25; }

      const visibleStart = scrollLeft / zoom;
      const visibleEnd = (scrollLeft + rect.width) / zoom;

      // Minor ticks
      ctx.strokeStyle = '#2a2a4a';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      for (let t = Math.floor(visibleStart / minorInterval) * minorInterval; t <= visibleEnd; t += minorInterval) {
        const x = t * zoom - scrollLeft;
        if (x < 0 || x > rect.width) continue;
        ctx.moveTo(x, 16);
        ctx.lineTo(x, 24);
      }
      ctx.stroke();

      // Major ticks + labels
      ctx.strokeStyle = '#4a4a6a';
      ctx.lineWidth = 1;
      ctx.fillStyle = '#8892b0';
      ctx.font = '9px "Segoe UI",sans-serif';
      ctx.textAlign = 'center';
      ctx.beginPath();
      for (let t = Math.floor(visibleStart / majorInterval) * majorInterval; t <= visibleEnd; t += majorInterval) {
        const x = t * zoom - scrollLeft;
        if (x < 0 || x > rect.width) continue;
        ctx.moveTo(x, 10);
        ctx.lineTo(x, 24);
        // Label
        const s = Math.floor(t);
        const m = Math.floor(s / 60);
        const sec = s % 60;
        ctx.fillText(\`\${m}:\${String(sec).padStart(2, '0')}\`, x, 8);
      }
      ctx.stroke();

      // Frame ticks (fine)
      ctx.strokeStyle = '#1f1f3a';
      ctx.lineWidth = 0.3;
      ctx.beginPath();
      for (let f = 0; f <= this._state.duration * fps; f++) {
        const t = f / fps;
        const x = t * zoom - scrollLeft;
        if (x < 0 || x > rect.width) continue;
        if (f % (fps / 2) === 0) continue; // skip if already a minor
        ctx.moveTo(x, 20);
        ctx.lineTo(x, 24);
      }
      ctx.stroke();
    }

    // ── Sidebar panels ─────────────────────────────────────
    _renderEffectsPanel() {
      const el = this._el.panelContent;
      const effectNames = ['brightness','contrast','saturation','blur','hue','colorize','invert','grayscale','sepia'];
      const selectedIds = this._state.selectedClipIds;
      const clip = selectedIds.length === 1 ? this._state.clips.find(c => c.id === selectedIds[0]) : null;

      let html = \`<div style="padding:4px;font-size:11px;color:var(--text2);margin-bottom:4px;">Drag effects onto clips</div>\`;
      html += \`<div style="display:flex;flex-wrap:wrap;gap:4px;margin-bottom:8px;padding:4px;">\`;
      effectNames.forEach(n => {
        html += \`<button class="vs-btn-effect" data-action="add-effect" data-effect-name="\${n}"
          style="padding:4px 8px;background:var(--bg3);color:var(--text);border:1px solid var(--border);
          border-radius:12px;cursor:pointer;font-size:10px;text-transform:capitalize;">\${n}</button>\`;
      });
      html += \`</div>\`;

      if (clip && clip.effects.length) {
        html += \`<div style="padding:4px;font-size:11px;color:var(--accent);">Effects on "\${clip.label}"</div>\`;
        clip.effects.forEach((e, i) => {
          html += \`<div style="display:flex;align-items:center;gap:4px;padding:3px 6px;margin:2px 4px;
            background:var(--bg3);border-radius:4px;font-size:10px;">
            <span style="flex:1;color:var(--text);text-transform:capitalize;">\${e.name}</span>
            <button data-action="remove-effect" data-clip-id="\${clip.id}" data-effect-id="\${e.id}"
              style="background:none;border:none;color:var(--accent);cursor:pointer;font-size:10px;">✕</button>
          </div>\`;
        });
      } else if (clip) {
        html += \`<div style="padding:8px 4px;font-size:10px;color:var(--text2);">No effects on selected clip</div>\`;
      } else {
        html += \`<div style="padding:8px 4px;font-size:10px;color:var(--text2);">Select a clip to manage effects</div>\`;
      }

      el.innerHTML = html;
    }

    _renderTransitionPanel() {
      const el = this._el.panelContent;
      let html = \`<div style="padding:4px;font-size:11px;color:var(--text2);margin-bottom:8px;">Transitions</div>\`;
      this._state.transitionTypes.forEach(t => {
        html += \`<div style="display:flex;align-items:center;gap:6px;padding:6px 8px;margin:2px 4px;
          background:var(--bg3);border-radius:4px;cursor:pointer;font-size:11px;
          border:1px solid var(--border);transition:border-color 0.15s;"
          onmouseover="this.style.borderColor='var(--accent)'" onmouseout="this.style.borderColor='var(--border)'">
          <span style="color:var(--accent);font-size:14px;">◈</span>
          <span style="color:var(--text);text-transform:capitalize;">\${t}</span>
          <span style="margin-left:auto;color:var(--text2);font-size:9px;">1.0s</span>
        </div>\`;
      });
      el.innerHTML = html;
    }

    _renderKeyframePanel() {
      const el = this._el.panelContent;
      const selectedIds = this._state.selectedClipIds;
      const clip = selectedIds.length === 1 ? this._state.clips.find(c => c.id === selectedIds[0]) : null;

      let html = \`<div style="padding:4px;font-size:11px;color:var(--text2);margin-bottom:4px;">Keyframe Animation</div>\`;

      if (clip) {
        const kfs = this._state.keyframes.filter(k => k.clipId === clip.id);
        html += \`<div style="padding:4px;display:flex;flex-wrap:wrap;gap:4px;">\`;
        ['x','y','scaleX','scaleY','rotation','opacity'].forEach(prop => {
          const val = clip.transform[prop] ?? 0;
          const isPct = prop.startsWith('scale');
          const isRot = prop === 'rotation';
          const isOp = prop === 'opacity';
          html += \`<label style="display:flex;align-items:center;gap:4px;font-size:10px;color:var(--text2);">
            <span style="width:50px;">\${prop}</span>
            <input type="range" min="\${isPct?0:isRot?-180:isOp?0:-500}" max="\${isPct?3:isRot?180:isOp?1:500}"
              step="0.01" value="\${val}" data-clip-prop="\${prop}"
              style="width:60px;height:3px;accent-color:var(--accent);">
            <span class="vs-prop-val" style="width:30px;text-align:right;color:var(--text);font-size:9px;">\${typeof val === 'number' ? val.toFixed(2) : val}</span>
          </label>\`;
        });
        html += \`</div>\`;
        html += \`<div style="margin-top:6px;padding:4px;">
          <button class="vs-btn" data-action="add-keyframe-at-cti"
            style="padding:4px 8px;background:var(--accent);color:#fff;border:none;border-radius:4px;cursor:pointer;font-size:10px;">
            + Keyframe at CTI
          </button>
        </div>\`;

        if (kfs.length) {
          html += \`<div style="margin-top:4px;font-size:10px;color:var(--text2);">Keyframes (\${kfs.length})</div>\`;
          kfs.sort((a, b) => a.time - b.time).forEach(k => {
            html += \`<div style="display:flex;align-items:center;gap:4px;padding:3px 6px;margin:2px 4px;
              background:var(--bg3);border-radius:4px;font-size:9px;">
              <span style="color:var(--accent);">◆</span>
              <span>\${k.time.toFixed(2)}s</span>
              <span style="color:var(--text2);font-size:8px;">\${Object.entries(k.props).filter(([_,v]) => v !== 0 && v !== 1).map(([p,v]) => \`\${p}:\${typeof v==='number'?v.toFixed(2):v}\`).join(', ')}</span>
              <button data-action="remove-keyframe" data-keyframe-id="\${k.id}"
                style="margin-left:auto;background:none;border:none;color:var(--accent);cursor:pointer;font-size:9px;">✕</button>
            </div>\`;
          });
        }
      } else {
        html += \`<div style="padding:8px 4px;font-size:10px;color:var(--text2);">Select a clip to animate</div>\`;
      }

      el.innerHTML = html;

      // Bind range sliders
      el.querySelectorAll('input[type="range"]').forEach(inp => {
        inp.addEventListener('input', () => {
          const prop = inp.dataset.clipProp;
          const val = parseFloat(inp.value);
          const clip = this._state.clips.find(c => c.id === this._state.selectedClipIds[0]);
          if (clip) {
            clip.transform[prop] = val;
            inp.nextElementSibling.textContent = val.toFixed(2);
          }
        });
      });

      // Add keyframe button
      const addBtn = el.querySelector('[data-action="add-keyframe-at-cti"]');
      if (addBtn) {
        addBtn.addEventListener('click', () => {
          const clip = this._state.clips.find(c => c.id === this._state.selectedClipIds[0]);
          if (clip) {
            const t = this._state.currentTime;
            const existing = this._state.keyframes.find(k => k.clipId === clip.id && Math.abs(k.time - t) < 0.01);
            if (!existing) {
              this.addKeyframe(clip.id, t, { ...clip.transform });
            }
          }
        });
      }

      // Remove keyframe
      el.querySelectorAll('[data-action="remove-keyframe"]').forEach(btn => {
        btn.addEventListener('click', () => {
          this.removeKeyframe(btn.dataset.keyframeId);
        });
      });
    }

    // ── Canvas Compositor ────────────────────────────────────
    _compositeFrame(currentTime) {
      const canvas = this._el.previewCanvas;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;   // 320
      const h = canvas.height;  // 180

      // Clear
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#0a0a1a';
      ctx.fillRect(0, 0, w, h);

      // Get active clips sorted by track index (bottom-to-top compositing)
      const activeClips = this._state.clips
        .filter(clip => clip.start <= currentTime && clip.start + clip.duration > currentTime)
        .sort((a, b) => {
          const ta = this._state.tracks.find(t => t.id === a.trackId);
          const tb = this._state.tracks.find(t => t.id === b.trackId);
          return (ta ? ta.index : 0) - (tb ? tb.index : 0);
        });

      activeClips.forEach(clip => {
        const track = this._state.tracks.find(t => t.id === clip.trackId);
        // Skip muted tracks (solo logic)
        const hasSolo = this._state.tracks.some(t => t.solo);
        if (track && (track.muted || (hasSolo && !track.solo))) return;
        // Skip audio-only tracks
        if (track && track.type === 'audio') return;

        const localTime = currentTime - clip.start;
        const progress = localTime / clip.duration;

        // Interpolate transform from keyframes if any
        const kfs = this._state.keyframes.filter(k => k.clipId === clip.id).sort((a, b) => a.time - b.time);
        let transform = { ...clip.transform };
        if (kfs.length >= 2) {
          const before = kfs.filter(k => k.time <= localTime);
          const after  = kfs.filter(k => k.time >  localTime);
          if (before.length && after.length) {
            const kA = before[before.length - 1];
            const kB = after[0];
            const span = kB.time - kA.time;
            const t2 = span > 0 ? (localTime - kA.time) / span : 1;
            ['x','y','scaleX','scaleY','rotation','opacity'].forEach(p => {
              if (kA.props[p] !== undefined && kB.props[p] !== undefined)
                transform[p] = lerp(kA.props[p], kB.props[p], t2);
            });
          } else if (before.length) {
            transform = { ...transform, ...before[before.length - 1].props };
          } else if (after.length) {
            transform = { ...transform, ...after[0].props };
          }
        } else if (kfs.length === 1) {
          transform = { ...transform, ...kfs[0].props };
        }

        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, transform.opacity));
        ctx.translate(transform.x + w / 2, transform.y + h / 2);
        ctx.rotate((transform.rotation || 0) * Math.PI / 180);
        ctx.scale(transform.scaleX || 1, transform.scaleY || 1);

        if (clip.type === 'color') {
          // Solid color fill
          ctx.fillStyle = clip.color || '#000';
          ctx.fillRect(-w / 2, -h / 2, w, h);

        } else if (clip.type === 'text' && clip.text) {
          // Text overlay
          const to = clip.textOptions || {};
          ctx.font = \`\${to.fontWeight || 'bold'} \${to.fontSize || 40}px \${to.fontFamily || 'Arial'}\`;
          ctx.fillStyle = to.color || '#fff';
          ctx.textAlign = to.alignment || 'center';
          ctx.textBaseline = 'middle';
          if (to.shadow) {
            ctx.shadowColor = to.shadow.color || 'rgba(0,0,0,0.7)';
            ctx.shadowBlur  = to.shadow.blur  || 6;
            ctx.shadowOffsetX = to.shadow.x || 0;
            ctx.shadowOffsetY = to.shadow.y || 2;
          }
          if (to.strokeWidth && to.strokeColor) {
            ctx.strokeStyle = to.strokeColor;
            ctx.lineWidth   = to.strokeWidth;
            ctx.strokeText(clip.text, to.x || 0, to.y || 0);
          }
          ctx.fillText(clip.text, to.x || 0, to.y || 0);
          ctx.shadowColor = 'transparent';
          ctx.shadowBlur  = 0;

        } else if (clip.type === 'image' && clip.src) {
          // Draw image
          if (clip._imgEl && clip._imgEl.complete) {
            ctx.drawImage(clip._imgEl, -w / 2, -h / 2, w, h);
          } else if (!clip._imgEl) {
            clip._imgEl = new Image();
            clip._imgEl.src = clip.src;
            clip._imgEl.onload = () => this._compositeFrame(this._state.currentTime);
          }

        } else {
          // Default: colored rectangle with label (video/effect/transition clips)
          ctx.fillStyle = clip.color || '#3498db';
          ctx.globalAlpha *= 0.72;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.globalAlpha /= 0.72;
          ctx.fillStyle = '#fff';
          ctx.font = 'bold 14px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(clip.label || 'Clip', 0, 0);
          // Type badge
          ctx.font = '9px monospace';
          ctx.fillStyle = 'rgba(255,255,255,0.5)';
          ctx.fillText(clip.type.toUpperCase(), 0, 16);
        }

        // ── Transitions ──────────────────────────────────────
        const transDur = 0.5; // 0.5s default transition duration
        if (clip.transitions && clip.transitions.in) {
          const tp = Math.min(localTime / transDur, 1);
          this._applyTransitionIn(ctx, clip.transitions.in, tp, w, h);
        }
        if (clip.transitions && clip.transitions.out) {
          const timeLeft = clip.duration - localTime;
          const tp = 1 - Math.min(timeLeft / transDur, 1);
          this._applyTransitionOut(ctx, clip.transitions.out, tp, w, h);
        }

        ctx.restore();
      });

      // ── Timecode overlay ─────────────────────────────────
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(4, 4, 128, 18);
      ctx.fillStyle = '#00ffaa';
      ctx.font = '11px monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(this._formatTime(currentTime), 8, 17);
      // Active clip count badge
      if (activeClips.length > 0) {
        ctx.fillStyle = 'rgba(233,69,96,0.8)';
        ctx.fillRect(w - 28, 4, 24, 16);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.font = 'bold 9px monospace';
        ctx.fillText(activeClips.length + (activeClips.length === 1 ? ' clip' : ' clips'), w - 16, 15);
      }
      ctx.restore();
    }

    // ── Transition helpers ───────────────────────────────────
    _applyTransitionIn(ctx, type, progress, w, h) {
      // progress 0=fully invisible → 1=fully visible
      switch (type) {
        case 'cross-dissolve':
          // Already handled via globalAlpha before drawing; overlay a fade mask
          ctx.globalAlpha = Math.max(0, 1 - progress);
          ctx.fillStyle = '#000';
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.globalAlpha = 1;
          break;
        case 'fade-in':
          ctx.fillStyle = \`rgba(0,0,0,\${1 - progress})\`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          break;
        case 'wipe': {
          // Mask: reveal left-to-right
          const revealX = -w / 2 + w * progress;
          ctx.save();
          ctx.fillStyle = '#000';
          ctx.fillRect(revealX, -h / 2, w / 2 - revealX, h);
          ctx.restore();
          break;
        }
        case 'slide':
          // Already applied before draw via translate; mask remaining area
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(-w / 2, -h / 2, w * (1 - progress), h);
          break;
        case 'zoom':
          // Scale effect already handled in transform; darken edge
          ctx.fillStyle = \`rgba(0,0,0,\${0.5 * (1 - progress)})\`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          break;
        default:
          ctx.fillStyle = \`rgba(0,0,0,\${1 - progress})\`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
      }
    }

    _applyTransitionOut(ctx, type, progress, w, h) {
      // progress 0=fully visible → 1=fully invisible
      switch (type) {
        case 'cross-dissolve':
          ctx.globalAlpha = Math.max(0, progress);
          ctx.fillStyle = '#000';
          ctx.fillRect(-w / 2, -h / 2, w, h);
          ctx.globalAlpha = 1;
          break;
        case 'fade-out':
          ctx.fillStyle = \`rgba(0,0,0,\${progress})\`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          break;
        case 'wipe': {
          const hideX = -w / 2 + w * (1 - progress);
          ctx.save();
          ctx.fillStyle = '#000';
          ctx.fillRect(hideX, -h / 2, w, h);
          ctx.restore();
          break;
        }
        case 'slide':
          ctx.fillStyle = 'rgba(0,0,0,0.3)';
          ctx.fillRect(-w / 2 + w * (1 - progress), -h / 2, w * progress, h);
          break;
        case 'zoom':
          ctx.fillStyle = \`rgba(0,0,0,\${0.5 * progress})\`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
          break;
        default:
          ctx.fillStyle = \`rgba(0,0,0,\${progress})\`;
          ctx.fillRect(-w / 2, -h / 2, w, h);
      }
    }

    // ── Sample data ─────────────────────────────────────────
    _addSampleData() {
      // Video tracks
      const vTrack = this.addTrack('video', 'Video 1');
      const aTrack = this.addTrack('audio', 'Audio 1');
      const tTrack = this.addTrack('text', 'Text 1');
      const eTrack = this.addTrack('effect', 'FX 1');

      // Sample clips
      this.addClip(vTrack.id, 0, 5, 'Intro', 'video');
      this.addClip(vTrack.id, 5, 4, 'Scene A', 'video');
      this.addClip(vTrack.id, 9, 6, 'Scene B', 'video');
      this.addClip(vTrack.id, 15, 3, 'Scene C', 'video');
      this.addClip(vTrack.id, 18, 5, 'Outro', 'video');
      this.addClip(aTrack.id, 0, 8, 'Background', 'audio');
      this.addClip(aTrack.id, 8, 6, 'Voiceover', 'audio');
      this.addClip(aTrack.id, 14, 7, 'Music', 'audio');
      this.addClip(tTrack.id, 2, 4, 'Title', 'text');
      this.addClip(tTrack.id, 10, 5, 'Caption', 'text');
      this.addClip(eTrack.id, 3, 3, 'Glow FX', 'effect');
      this.addClip(eTrack.id, 12, 4, 'Blur FX', 'effect');

      // Sample keyframes
      const firstClip = this._state.clips[0];
      if (firstClip) {
        this.addKeyframe(firstClip.id, 0, { x: 0, y: 0, scaleX: 0.8, scaleY: 0.8, rotation: 0, opacity: 0 });
        this.addKeyframe(firstClip.id, 2.5, { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0, opacity: 1 });
      }

      // Effects on clip
      const sceneA = this._state.clips.find(c => c.label === 'Scene A');
      if (sceneA) {
        this.addEffectToClip(sceneA.id, 'brightness', { amount: 0.2 });
        this.addEffectToClip(sceneA.id, 'contrast', { amount: 0.15 });
      }
    }
  }

  // ── Return class ──────────────────────────────────────────
  return VideoSequencer;
})();

// ── Auto-init if global set ─────────────────────────────────
if (typeof VENGIANCE_SEQUENCER_AUTO !== 'undefined' && VENGIANCE_SEQUENCER_AUTO) {
  document.addEventListener('DOMContentLoaded', () => {
    const container = document.querySelector('#vengiance-sequencer-root') ||
      document.querySelector('.vengiance-sequencer-container') ||
      document.body.appendChild(document.createElement('div'));
    new VENGIANCE_VideoSequencer().init(container);
  });
}
`;
}

export { generateVideoSequencerJS };
export function generateJS() { return generateVideoSequencerJS(); }
