// VENGIANCE Timeline / Keyframe Editor
// Generates HTML/CSS/JS for a horizontal timeline panel with keyframe editing

class TimelineState {
  constructor() {
    this.tracks = [
      { id: 'position', label: 'Position', color: '#4FC3F7', visible: true, locked: false, keyframes: [] },
      { id: 'rotation', label: 'Rotation', color: '#81C784', visible: true, locked: false, keyframes: [] },
      { id: 'scale', label: 'Scale', color: '#FFB74D', visible: true, locked: false, keyframes: [] },
      { id: 'opacity', label: 'Opacity', color: '#CE93D8', visible: true, locked: false, keyframes: [] },
    ];
    this.playhead = 0;
    this.fps = 30;
    this.duration = 300;
    this.selectedKeyframes = [];
    this.clipboard = [];
    this.snapMode = 'frame';
    this.timeMode = 'frames';
    this.zoom = 1;
    this.isPlaying = false;
    this.loop = true;
    this.rangeStart = null;
    this.rangeEnd = null;
    this.showCurves = false;
  }

  addTrack(id, label, color) {
    if (!this.tracks.find(t => t.id === id)) {
      this.tracks.push({ id, label, color: color || '#90A4AE', visible: true, locked: false, keyframes: [] });
    }
  }

  removeTrack(id) {
    this.tracks = this.tracks.filter(t => t.id !== id);
  }

  addKeyframe(trackId, frame, value, interpolation = 'linear') {
    const track = this.tracks.find(t => t.id === trackId);
    if (!track) return null;
    const existing = track.keyframes.find(k => k.frame === frame);
    if (existing) {
      existing.value = value;
      existing.interpolation = interpolation;
      return existing;
    }
    const kf = { id: `${trackId}_${frame}_${Date.now()}`, frame, value, interpolation, selected: false, handles: { in: { x: 0, y: 0 }, out: { x: 0, y: 0 } } };
    track.keyframes.push(kf);
    track.keyframes.sort((a, b) => a.frame - b.frame);
    return kf;
  }

  removeKeyframe(trackId, kfId) {
    const track = this.tracks.find(t => t.id === trackId);
    if (!track) return;
    track.keyframes = track.keyframes.filter(k => k.id !== kfId);
  }

  getKeyframeAt(trackId, frame) {
    const track = this.tracks.find(t => t.id === trackId);
    if (!track) return null;
    return track.keyframes.find(k => k.frame === frame) || null;
  }

  selectKeyframe(kfId, multi = false) {
    if (!multi) this.deselectAll();
    this.tracks.forEach(t => {
      t.keyframes.forEach(k => {
        if (k.id === kfId) k.selected = true;
      });
    });
  }

  deselectAll() {
    this.tracks.forEach(t => t.keyframes.forEach(k => k.selected = false));
    this.selectedKeyframes = [];
  }

  getSelectedKeyframes() {
    const selected = [];
    this.tracks.forEach(t => t.keyframes.forEach(k => { if (k.selected) selected.push({ trackId: t.id, keyframe: k }); }));
    return selected;
  }

  copySelected() {
    this.clipboard = this.getSelectedKeyframes().map(s => ({
      trackId: s.trackId,
      frame: s.keyframe.frame,
      value: s.keyframe.value,
      interpolation: s.keyframe.interpolation,
      handles: JSON.parse(JSON.stringify(s.keyframe.handles)),
    }));
    return this.clipboard.length;
  }

  pasteKeyframes(offset = 0) {
    let count = 0;
    this.clipboard.forEach(c => {
      const track = this.tracks.find(t => t.id === c.trackId);
      if (track && !track.locked) {
        this.addKeyframe(c.trackId, c.frame + offset, c.value, c.interpolation);
        count++;
      }
    });
    return count;
  }

  interpolate(frame) {
    const result = {};
    this.tracks.forEach(track => {
      if (!track.visible || track.keyframes.length === 0) { result[track.id] = null; return; }
      const kfs = track.keyframes;
      if (frame <= kfs[0].frame) { result[track.id] = kfs[0].value; return; }
      if (frame >= kfs[kfs.length - 1].frame) { result[track.id] = kfs[kfs.length - 1].value; return; }
      let a = null, b = null;
      for (let i = 0; i < kfs.length - 1; i++) {
        if (frame >= kfs[i].frame && frame <= kfs[i + 1].frame) { a = kfs[i]; b = kfs[i + 1]; break; }
      }
      if (!a || !b) { result[track.id] = kfs[kfs.length - 1].value; return; }
      const t = (frame - a.frame) / (b.frame - a.frame);
      result[track.id] = this.interpValue(a, b, t);
    });
    return result;
  }

  interpValue(a, b, t) {
    switch (a.interpolation) {
      case 'step': return t < 1 ? a.value : b.value;
      case 'linear': return a.value + (b.value - a.value) * t;
      case 'ease-in': { const e = t * t; return a.value + (b.value - a.value) * e; }
      case 'ease-out': { const e = 1 - (1 - t) * (1 - t); return a.value + (b.value - a.value) * e; }
      case 'ease-in-out': { const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; return a.value + (b.value - a.value) * e; }
      case 'bezier': {
        const h1 = a.handles?.out || { x: 0, y: 0 };
        const h2 = b.handles?.in || { x: 0, y: 0 };
        const cx = 3 * h1.x, bx = 3 * (h2.x - h1.x) - cx, ax = 1 - cx - bx;
        const cy = 3 * h1.y, by = 3 * (h2.y - h1.y) - cy, ay = 1 - cy - by;
        const tt = t;
        const y = ((ay * tt + by) * tt + cy) * tt;
        return a.value + (b.value - a.value) * y;
      }
      default: return a.value + (b.value - a.value) * t;
    }
  }

  toJSON() {
    return { tracks: this.tracks.map(t => ({ ...t, keyframes: [...t.keyframes] })), playhead: this.playhead, fps: this.fps, duration: this.duration, zoom: this.zoom, timeMode: this.timeMode, loop: this.loop };
  }
}

function generateTimelineJS() {
  return `
(function() {
  'use strict';

  window.VENGIANCE = window.VENGIANCE || {};
  if (!window.VENGIANCE.EventBus) {
    window.VENGIANCE.EventBus = {
      _listeners: {},
      on(event, cb) { if (!this._listeners[event]) this._listeners[event] = []; this._listeners[event].push(cb); return this; },
      off(event, cb) { if (!this._listeners[event]) return; this._listeners[event] = this._listeners[event].filter(l => l !== cb); return this; },
      emit(event, data) { if (!this._listeners[event]) return; this._listeners[event].forEach(cb => cb(data)); return this; }
    };
  }
  window.VENGIANCE.getPlayhead = window.VENGIANCE.getPlayhead || function() { return 0; };
  window.VENGIANCE.setPlayhead = window.VENGIANCE.setPlayhead || function(f) {};

  const TRACK_HEIGHT = 36;
  const HEADER_WIDTH = 160;
  const FRAME_WIDTH_BASE = 12;
  const MIN_KEYFRAME_SIZE = 10;
  const PLAYHEAD_WIDTH = 2;

  let state = null;
  let container = null;
  let timelineBody = null;
  let trackList = null;
  let playInterval = null;

  function init(containerEl, initialState) {
    container = containerEl;
    state = initialState || new _TimelineState();
    container.innerHTML = '';
    container.classList.add('vg-timeline');
    _injectStyles();
    _buildLayout();
    _bindEvents();

    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.on('playheadMoved', function(data) {
        if (state.playhead !== data.frame) {
          state.playhead = data.frame;
          _updatePlayhead();
          _updateTimeDisplay();
        }
      });
      window.VENGIANCE.EventBus.on('keyframeAdded', function(data) {
        if (data.source !== 'timeline') _render();
      });
      window.VENGIANCE.EventBus.on('keyframeRemoved', function(data) {
        if (data.source !== 'timeline') _render();
      });
    }

    _render();
  }

  function _TimelineState() {
    this.tracks = [
      { id: 'position', label: 'Position', color: '#4FC3F7', visible: true, locked: false, keyframes: [] },
      { id: 'rotation', label: 'Rotation', color: '#81C784', visible: true, locked: false, keyframes: [] },
      { id: 'scale', label: 'Scale', color: '#FFB74D', visible: true, locked: false, keyframes: [] },
      { id: 'opacity', label: 'Opacity', color: '#CE93D8', visible: true, locked: false, keyframes: [] },
    ];
    this.playhead = 0;
    this.fps = 30;
    this.duration = 300;
    this.selectedKeyframes = [];
    this.clipboard = [];
    this.snapMode = 'frame';
    this.timeMode = 'frames';
    this.zoom = 1;
    this.isPlaying = false;
    this.loop = true;
    this.rangeStart = null;
    this.rangeEnd = null;
    this.showCurves = false;
  }

  function _injectStyles() {
    if (document.getElementById('vg-timeline-styles')) return;
    const style = document.createElement('style');
    style.id = 'vg-timeline-styles';
    style.textContent = \`
      .vg-timeline {
        --bg: #1a1a2e;
        --bg-darker: #111122;
        --bg-track: #222244;
        --bg-track-alt: #1e1e3a;
        --border: #333366;
        --text: #e0e0f0;
        --text-dim: #8888aa;
        --playhead: #ff4466;
        --selection: rgba(100, 180, 255, 0.15);
        --selection-border: rgba(100, 180, 255, 0.4);
        --kf-diamond: #ffffff;
        --kf-selected: #ffcc00;
        --scrollbar-bg: #1a1a2e;
        --scrollbar-thumb: #444466;
        font-family: 'Segoe UI', system-ui, sans-serif;
        background: var(--bg);
        color: var(--text);
        border: 1px solid var(--border);
        border-radius: 6px;
        overflow: hidden;
        user-select: none;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 260px;
      }
      .vg-tl-toolbar {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 6px 10px;
        background: var(--bg-darker);
        border-bottom: 1px solid var(--border);
        flex-shrink: 0;
        flex-wrap: wrap;
      }
      .vg-tl-toolbar button {
        background: transparent;
        border: 1px solid var(--border);
        color: var(--text);
        padding: 4px 10px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 13px;
        transition: background 0.15s, border-color 0.15s;
      }
      .vg-tl-toolbar button:hover { background: #333366; border-color: #6666aa; }
      .vg-tl-toolbar button.active { background: var(--playhead); border-color: var(--playhead); color: #fff; }
      .vg-tl-toolbar .separator { width: 1px; height: 20px; background: var(--border); margin: 0 4px; }
      .vg-tl-toolbar .time-display {
        font-size: 13px;
        font-family: 'Courier New', monospace;
        color: var(--text);
        background: var(--bg);
        padding: 4px 8px;
        border-radius: 4px;
        border: 1px solid var(--border);
        min-width: 80px;
        text-align: center;
      }
      .vg-tl-toolbar label { font-size: 12px; color: var(--text-dim); margin-right: 2px; }
      .vg-tl-toolbar select {
        background: var(--bg);
        color: var(--text);
        border: 1px solid var(--border);
        padding: 3px 6px;
        border-radius: 4px;
        font-size: 12px;
      }
      .vg-tl-main { display: flex; flex: 1; overflow: hidden; }
      .vg-tl-track-header {
        width: 160px;
        min-width: 160px;
        background: var(--bg-darker);
        border-right: 1px solid var(--border);
        overflow-y: auto;
        overflow-x: hidden;
      }
      .vg-tl-track-header::-webkit-scrollbar { width: 6px; }
      .vg-tl-track-header::-webkit-scrollbar-track { background: var(--scrollbar-bg); }
      .vg-tl-track-header::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); border-radius: 3px; }
      .vg-tl-track-label {
        height: 36px;
        display: flex;
        align-items: center;
        padding: 0 10px;
        border-bottom: 1px solid var(--border);
        gap: 8px;
        font-size: 12px;
        cursor: default;
      }
      .vg-tl-track-label .color-dot {
        width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
      }
      .vg-tl-track-label .track-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .vg-tl-track-label .track-btns { display: flex; gap: 2px; }
      .vg-tl-track-label .track-btns button {
        background: none; border: none; color: var(--text-dim); cursor: pointer;
        font-size: 11px; padding: 2px 4px; border-radius: 3px; line-height: 1;
      }
      .vg-tl-track-label .track-btns button:hover { color: var(--text); background: rgba(255,255,255,0.08); }
      .vg-tl-track-header .add-track-btn {
        height: 36px;
        display: flex;
        align-items: center;
        justify-content: center;
        border-bottom: 1px solid var(--border);
        color: var(--text-dim);
        cursor: pointer;
        font-size: 18px;
        transition: color 0.15s, background 0.15s;
      }
      .vg-tl-track-header .add-track-btn:hover { color: var(--text); background: rgba(255,255,255,0.04); }
      .vg-tl-body-wrapper {
        flex: 1;
        overflow: hidden;
        position: relative;
        display: flex;
        flex-direction: column;
      }
      .vg-tl-ruler {
        height: 28px;
        background: var(--bg-darker);
        border-bottom: 1px solid var(--border);
        position: relative;
        overflow: hidden;
        cursor: pointer;
        flex-shrink: 0;
      }
      .vg-tl-ruler canvas { position: absolute; top: 0; left: 0; }
      .vg-tl-body {
        flex: 1;
        overflow: auto;
        position: relative;
        cursor: crosshair;
      }
      .vg-tl-body::-webkit-scrollbar { width: 8px; height: 8px; }
      .vg-tl-body::-webkit-scrollbar-track { background: var(--scrollbar-bg); }
      .vg-tl-body::-webkit-scrollbar-thumb { background: var(--scrollbar-thumb); border-radius: 4px; }
      .vg-tl-body canvas { position: absolute; top: 0; left: 0; pointer-events: none; }
      .vg-tl-playhead {
        position: absolute;
        top: 0;
        width: 2px;
        background: var(--playhead);
        pointer-events: none;
        z-index: 20;
        box-shadow: 0 0 6px rgba(255,68,102,0.5);
      }
      .vg-tl-playhead::before {
        content: '';
        position: absolute;
        top: -28px;
        left: -5px;
        width: 0; height: 0;
        border-left: 6px solid transparent;
        border-right: 6px solid transparent;
        border-top: 8px solid var(--playhead);
      }
      .vg-tl-selection {
        position: absolute;
        top: 0;
        background: var(--selection);
        border-left: 1px solid var(--selection-border);
        border-right: 1px solid var(--selection-border);
        pointer-events: none;
        z-index: 5;
      }
      .vg-tl-tooltip {
        position: fixed;
        background: #222244;
        border: 1px solid #555588;
        border-radius: 4px;
        padding: 4px 8px;
        font-size: 11px;
        color: #ddd;
        pointer-events: none;
        z-index: 1000;
        display: none;
        white-space: nowrap;
      }
      .vg-tl-context-menu {
        position: fixed;
        background: #1e1e3a;
        border: 1px solid #444488;
        border-radius: 6px;
        padding: 4px 0;
        z-index: 999;
        min-width: 160px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.5);
      }
      .vg-tl-context-menu .ctx-item {
        padding: 6px 14px;
        font-size: 12px;
        cursor: pointer;
        color: var(--text);
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .vg-tl-context-menu .ctx-item:hover { background: rgba(100,180,255,0.12); }
      .vg-tl-context-menu .ctx-sep { height: 1px; background: var(--border); margin: 3px 0; }
      .vg-tl-context-menu .ctx-item .shortcut { color: var(--text-dim); font-size: 10px; margin-left: auto; }
    \`;
    document.head.appendChild(style);
  }

  function _buildLayout() {
    const toolbar = document.createElement('div');
    toolbar.className = 'vg-tl-toolbar';
    toolbar.innerHTML = \`
      <button id="tl-play" title="Play (Space)">▶</button>
      <button id="tl-pause" title="Pause (Space)">⏸</button>
      <button id="tl-stop" title="Stop (Home)">⏹</button>
      <button id="tl-step-back" title="Step Back (←)">◀◀</button>
      <button id="tl-step-fwd" title="Step Forward (→)">▶▶</button>
      <button id="tl-loop" title="Toggle Loop (L)">🔁</button>
      <span class="separator"></span>
      <span class="time-display" id="tl-time">00:00:00</span>
      <span class="separator"></span>
      <label>Zoom</label>
      <button id="tl-zoom-in" title="Zoom In">+</button>
      <button id="tl-zoom-out" title="Zoom Out">-</button>
      <button id="tl-zoom-fit" title="Fit All">Fit</button>
      <span class="separator"></span>
      <label>Snap</label>
      <select id="tl-snap">
        <option value="frame">Frame</option>
        <option value="keyframe">Keyframe</option>
        <option value="none">Off</option>
      </select>
      <span class="separator"></span>
      <label>Time</label>
      <select id="tl-timemode">
        <option value="frames">Frames</option>
        <option value="seconds">Seconds</option>
      </select>
      <span class="separator"></span>
      <button id="tl-curves" title="Curves Editor (C)">Curves</button>
      <button id="tl-copy" title="Copy (Ctrl+C)">Copy</button>
      <button id="tl-paste" title="Paste (Ctrl+V)">Paste</button>
      <button id="tl-delete" title="Delete (Del)">Delete</button>
    \`;
    container.appendChild(toolbar);

    const main = document.createElement('div');
    main.className = 'vg-tl-main';

    const header = document.createElement('div');
    header.className = 'vg-tl-track-header';
    header.id = 'tl-track-header';
    main.appendChild(header);

    const bodyWrapper = document.createElement('div');
    bodyWrapper.className = 'vg-tl-body-wrapper';

    const ruler = document.createElement('div');
    ruler.className = 'vg-tl-ruler';
    ruler.id = 'tl-ruler';
    const rulerCanvas = document.createElement('canvas');
    rulerCanvas.id = 'tl-ruler-canvas';
    ruler.appendChild(rulerCanvas);
    bodyWrapper.appendChild(ruler);

    const body = document.createElement('div');
    body.className = 'vg-tl-body';
    body.id = 'tl-body';
    const mainCanvas = document.createElement('canvas');
    mainCanvas.id = 'tl-main-canvas';
    body.appendChild(mainCanvas);

    const playhead = document.createElement('div');
    playhead.className = 'vg-tl-playhead';
    playhead.id = 'tl-playhead';
    body.appendChild(playhead);

    const selection = document.createElement('div');
    selection.className = 'vg-tl-selection';
    selection.id = 'tl-selection';
    selection.style.display = 'none';
    body.appendChild(selection);

    bodyWrapper.appendChild(body);
    main.appendChild(bodyWrapper);
    container.appendChild(main);

    const tooltip = document.createElement('div');
    tooltip.className = 'vg-tl-tooltip';
    tooltip.id = 'tl-tooltip';
    document.body.appendChild(tooltip);

    timelineBody = body;
    trackList = header;
  }

  function _getFrameWidth() {
    return FRAME_WIDTH_BASE * state.zoom;
  }

  function _frameToX(frame) {
    return frame * _getFrameWidth();
  }

  function _xToFrame(x) {
    return Math.round(x / _getFrameWidth());
  }

  function _snapFrame(frame) {
    if (state.snapMode === 'frame') return Math.max(0, Math.min(state.duration, frame));
    if (state.snapMode === 'keyframe') {
      let closest = frame;
      let minDist = Infinity;
      state.tracks.forEach(t => t.keyframes.forEach(k => {
        const d = Math.abs(k.frame - frame);
        if (d < minDist) { minDist = d; closest = k.frame; }
      }));
      return closest;
    }
    return Math.max(0, Math.min(state.duration, frame));
  }

  function _formatTime(frame) {
    if (state.timeMode === 'seconds') {
      const sec = frame / state.fps;
      const m = Math.floor(sec / 60);
      const s = Math.floor(sec % 60);
      const f = Math.floor((sec % 1) * state.fps);
      return \`\${String(m).padStart(2,'0')}:\${String(s).padStart(2,'0')}.\${String(f).padStart(2,'0')}\`;
    }
    return \`\${String(frame).padStart(4,'0')}f\`;
  }

  function _emitPlayheadMoved() {
    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.emit('playheadMoved', { frame: state.playhead });
    }
  }

  function _emitKeyframeAdded(trackId, frame, value, interpolation) {
    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.emit('keyframeAdded', { source: 'timeline', trackId, frame, value, interpolation });
    }
  }

  function _emitKeyframeRemoved(trackId, frame) {
    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.emit('keyframeRemoved', { source: 'timeline', trackId, frame });
    }
  }

  function _render() {
    _renderTrackHeaders();
    _renderRuler();
    _renderBody();
    _updatePlayhead();
    _updateTimeDisplay();
    _updateLoopButton();
    _updateCurvesButton();
  }

  function _renderTrackHeaders() {
    const header = document.getElementById('tl-track-header');
    header.innerHTML = '';
    state.tracks.forEach(track => {
      const label = document.createElement('div');
      label.className = 'vg-tl-track-label';
      label.dataset.trackId = track.id;
      label.style.opacity = track.visible ? 1 : 0.4;
      label.innerHTML = \`
        <span class="color-dot" style="background:\${track.color}"></span>
        <span class="track-name">\${track.label}</span>
        <span class="track-btns">
          <button data-action="visibility" title="\${track.visible ? 'Hide' : 'Show'}">\${track.visible ? '👁' : '—'}</button>
          <button data-action="lock" title="\${track.locked ? 'Unlock' : 'Lock'}">\${track.locked ? '🔒' : '🔓'}</button>
          <button data-action="remove" title="Remove track">×</button>
        </span>
      \`;
      label.querySelector('[data-action="visibility"]').addEventListener('click', (e) => {
        e.stopPropagation();
        track.visible = !track.visible;
        _render();
      });
      label.querySelector('[data-action="lock"]').addEventListener('click', (e) => {
        e.stopPropagation();
        track.locked = !track.locked;
        _render();
      });
      label.querySelector('[data-action="remove"]').addEventListener('click', (e) => {
        e.stopPropagation();
        state.tracks = state.tracks.filter(t => t.id !== track.id);
        _render();
      });
      header.appendChild(label);
    });

    const addBtn = document.createElement('div');
    addBtn.className = 'add-track-btn';
    addBtn.title = 'Add Track';
    addBtn.textContent = '+';
    addBtn.addEventListener('click', () => {
      const id = 'custom_' + Date.now();
      const colors = ['#F06292', '#4DD0E1', '#AED581', '#FFD54F', '#BA68C8', '#4DB6AC', '#FF8A65'];
      const color = colors[state.tracks.length % colors.length];
      state.tracks.push({ id, label: 'Custom ' + (state.tracks.length + 1), color, visible: true, locked: false, keyframes: [] });
      _render();
    });
    header.appendChild(addBtn);
  }

  function _renderRuler() {
    const ruler = document.getElementById('tl-ruler');
    const canvas = document.getElementById('tl-ruler-canvas');
    const totalWidth = Math.max(_frameToX(state.duration + 1), ruler.parentElement.clientWidth || 800);
    canvas.width = totalWidth;
    canvas.height = 28;
    canvas.style.width = totalWidth + 'px';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, totalWidth, 28);
    const fw = _getFrameWidth();
    const step = fw >= 20 ? 1 : fw >= 8 ? 5 : fw >= 3 ? 10 : 25;
    ctx.font = '10px monospace';
    ctx.fillStyle = '#8888aa';
    ctx.strokeStyle = '#444466';
    for (let f = 0; f <= state.duration; f++) {
      const x = _frameToX(f);
      if (f % step === 0) {
        ctx.beginPath();
        ctx.moveTo(x, 18);
        ctx.lineTo(x, 28);
        ctx.stroke();
        ctx.fillText(_formatTime(f), x + 2, 14);
      } else if (fw >= 6) {
        ctx.beginPath();
        ctx.moveTo(x, 22);
        ctx.lineTo(x, 28);
        ctx.stroke();
      }
    }
  }

  function _renderBody() {
    const canvas = document.getElementById('tl-main-canvas');
    const totalHeight = state.tracks.length * TRACK_HEIGHT;
    const totalWidth = Math.max(_frameToX(state.duration + 1), timelineBody?.parentElement?.clientWidth || 800);
    canvas.width = totalWidth;
    canvas.height = totalHeight;
    canvas.style.width = totalWidth + 'px';
    canvas.style.height = totalHeight + 'px';
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, totalWidth, totalHeight);

    state.tracks.forEach((track, i) => {
      const y = i * TRACK_HEIGHT;
      ctx.fillStyle = i % 2 === 0 ? '#1e1e3a' : '#222244';
      ctx.fillRect(0, y, totalWidth, TRACK_HEIGHT);
      ctx.strokeStyle = '#333366';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y + TRACK_HEIGHT);
      ctx.lineTo(totalWidth, y + TRACK_HEIGHT);
      ctx.stroke();

      if (!track.visible) {
        ctx.fillStyle = 'rgba(0,0,0,0.4)';
        ctx.fillRect(0, y, totalWidth, TRACK_HEIGHT);
        return;
      }

      track.keyframes.forEach(kf => {
        _drawKeyframeDiamond(ctx, _frameToX(kf.frame), y + TRACK_HEIGHT / 2, track.color, kf.selected);
      });

      if (track.keyframes.length > 1) {
        ctx.strokeStyle = track.color;
        ctx.globalAlpha = 0.3;
        ctx.lineWidth = 1;
        ctx.beginPath();
        track.keyframes.forEach((kf, ki) => {
          const kx = _frameToX(kf.frame);
          const ky = y + TRACK_HEIGHT / 2;
          if (ki === 0) ctx.moveTo(kx, ky);
          else ctx.lineTo(kx, ky);
        });
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    });
  }

  function _drawKeyframeDiamond(ctx, cx, cy, color, selected) {
    const size = 6;
    ctx.save();
    if (selected) {
      ctx.shadowColor = '#ffcc00';
      ctx.shadowBlur = 8;
    }
    ctx.fillStyle = selected ? '#ffcc00' : color;
    ctx.strokeStyle = selected ? '#ffffff' : '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy - size);
    ctx.lineTo(cx + size, cy);
    ctx.lineTo(cx, cy + size);
    ctx.lineTo(cx - size, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function _updatePlayhead() {
    const ph = document.getElementById('tl-playhead');
    const x = _frameToX(state.playhead);
    ph.style.left = x + 'px';
    ph.style.height = (state.tracks.length * TRACK_HEIGHT) + 'px';
  }

  function _updateTimeDisplay() {
    document.getElementById('tl-time').textContent = _formatTime(state.playhead);
  }

  function _updateLoopButton() {
    const btn = document.getElementById('tl-loop');
    if (btn) btn.classList.toggle('active', state.loop);
  }

  function _updateCurvesButton() {
    const btn = document.getElementById('tl-curves');
    if (btn) btn.classList.toggle('active', state.showCurves);
  }

  function _bindEvents() {
    document.getElementById('tl-play').addEventListener('click', _play);
    document.getElementById('tl-pause').addEventListener('click', _pause);
    document.getElementById('tl-stop').addEventListener('click', _stop);
    document.getElementById('tl-step-back').addEventListener('click', () => _stepFrame(-1));
    document.getElementById('tl-step-fwd').addEventListener('click', () => _stepFrame(1));
    document.getElementById('tl-loop').addEventListener('click', () => { state.loop = !state.loop; _updateLoopButton(); });

    document.getElementById('tl-zoom-in').addEventListener('click', () => { state.zoom = Math.min(8, state.zoom * 1.3); _render(); });
    document.getElementById('tl-zoom-out').addEventListener('click', () => { state.zoom = Math.max(0.1, state.zoom / 1.3); _render(); });
    document.getElementById('tl-zoom-fit').addEventListener('click', () => {
      const bodyWidth = timelineBody?.parentElement?.clientWidth || 800;
      state.zoom = Math.max(0.1, bodyWidth / ((state.duration + 1) * FRAME_WIDTH_BASE));
      _render();
    });

    document.getElementById('tl-snap').addEventListener('change', (e) => { state.snapMode = e.target.value; });
    document.getElementById('tl-timemode').addEventListener('change', (e) => { state.timeMode = e.target.value; _render(); });
    document.getElementById('tl-curves').addEventListener('click', () => { state.showCurves = !state.showCurves; _render(); });
    document.getElementById('tl-copy').addEventListener('click', () => { state.copySelected(); });
    document.getElementById('tl-paste').addEventListener('click', () => {
      state.pasteKeyframes(0);
      _render();
    });
    document.getElementById('tl-delete').addEventListener('click', _deleteSelected);

    timelineBody.addEventListener('mousedown', _onBodyMouseDown);
    timelineBody.addEventListener('dblclick', _onBodyDoubleClick);
    timelineBody.addEventListener('contextmenu', _onBodyContextMenu);
    timelineBody.addEventListener('wheel', _onBodyWheel, { passive: false });

    const ruler = document.getElementById('tl-ruler');
    ruler.addEventListener('mousedown', _onRulerMouseDown);

    document.addEventListener('keydown', _onKeyDown);
  }

  function _onRulerMouseDown(e) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left + e.currentTarget.parentElement.scrollLeft;
    const frame = _snapFrame(_xToFrame(x));
    state.playhead = Math.max(0, Math.min(state.duration, frame));
    _updatePlayhead();
    _updateTimeDisplay();
    _emitPlayheadMoved();

    const onMove = (ev) => {
      const mx = ev.clientX - rect.left + e.currentTarget.parentElement.scrollLeft;
      state.playhead = Math.max(0, Math.min(state.duration, _snapFrame(_xToFrame(mx))));
      _updatePlayhead();
      _updateTimeDisplay();
      _emitPlayheadMoved();
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  function _onBodyMouseDown(e) {
    if (e.button !== 0) return;
    const rect = timelineBody.getBoundingClientRect();
    const x = e.clientX - rect.left + timelineBody.scrollLeft;
    const y = e.clientY - rect.top + timelineBody.scrollTop;
    const frame = _xToFrame(x);
    const trackIdx = Math.floor(y / TRACK_HEIGHT);

    if (trackIdx >= 0 && trackIdx < state.tracks.length) {
      const track = state.tracks[trackIdx];
      const kf = track.keyframes.find(k => Math.abs(k.frame - frame) <= 1);
      if (kf) {
        if (!e.shiftKey) state.deselectAll();
        kf.selected = true;
        _render();
        _startDragKeyframe(e, track, kf);
        return;
      }
    }

    state.deselectAll();
    state.playhead = Math.max(0, Math.min(state.duration, _snapFrame(frame)));
    _updatePlayhead();
    _updateTimeDisplay();
    _emitPlayheadMoved();
    _render();

    if (e.shiftKey) {
      _startRangeSelect(e);
    }

    const onMove = (ev) => {
      const mx = ev.clientX - rect.left + timelineBody.scrollLeft;
      state.playhead = Math.max(0, Math.min(state.duration, _snapFrame(_xToFrame(mx))));
      _updatePlayhead();
      _updateTimeDisplay();
      _emitPlayheadMoved();
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  function _startDragKeyframe(e, track, kf) {
    if (track.locked) return;
    const startX = e.clientX;
    const startFrame = kf.frame;
    const rect = timelineBody.getBoundingClientRect();

    const onMove = (ev) => {
      const dx = ev.clientX - startX;
      const dFrame = Math.round(dx / _getFrameWidth());
      const newFrame = _snapFrame(Math.max(0, Math.min(state.duration, startFrame + dFrame)));
      kf.frame = newFrame;
      track.keyframes.sort((a, b) => a.frame - b.frame);
      _render();
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  function _startRangeSelect(e) {
    const rect = timelineBody.getBoundingClientRect();
    const selEl = document.getElementById('tl-selection');
    const startScrollLeft = timelineBody.scrollLeft;
    const startX = e.clientX - rect.left;
    let rangeStartFrame = _xToFrame(startX);

    const onMove = (ev) => {
      const curX = ev.clientX - rect.left;
      const endFrame = _xToFrame(curX);
      const minF = Math.max(0, Math.min(rangeStartFrame, endFrame));
      const maxF = Math.min(state.duration, Math.max(rangeStartFrame, endFrame));
      state.rangeStart = minF;
      state.rangeEnd = maxF;
      selEl.style.display = 'block';
      selEl.style.left = _frameToX(minF) + 'px';
      selEl.style.width = (_frameToX(maxF) - _frameToX(minF)) + 'px';
      selEl.style.height = (state.tracks.length * TRACK_HEIGHT) + 'px';

      state.tracks.forEach(track => {
        track.keyframes.forEach(kf => {
          kf.selected = kf.frame >= minF && kf.frame <= maxF;
        });
      });
      _renderBody();
    };
    const onUp = () => {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      if (state.rangeStart === state.rangeEnd) {
        selEl.style.display = 'none';
      }
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  function _onBodyDoubleClick(e) {
    const rect = timelineBody.getBoundingClientRect();
    const x = e.clientX - rect.left + timelineBody.scrollLeft;
    const y = e.clientY - rect.top + timelineBody.scrollTop;
    const frame = Math.max(0, Math.min(state.duration, _snapFrame(_xToFrame(x))));
    const trackIdx = Math.floor(y / TRACK_HEIGHT);

    if (trackIdx >= 0 && trackIdx < state.tracks.length) {
      const track = state.tracks[trackIdx];
      if (track.locked) return;
      const existing = track.keyframes.find(k => Math.abs(k.frame - frame) <= 1);
      if (existing) {
        existing.selected = true;
        _showInterpolationMenu(e, track, existing);
      } else {
        const values = { position: { x: 0, y: 0 }, rotation: 0, scale: 1, opacity: 1 };
        const value = values[track.id] !== undefined ? values[track.id] : 0;
        const kf = {
          id: track.id + '_' + frame + '_' + Date.now(),
          frame,
          value,
          interpolation: 'linear',
          selected: false,
          handles: { in: { x: 0, y: 0 }, out: { x: 0, y: 0 } }
        };
        track.keyframes.push(kf);
        track.keyframes.sort((a, b) => a.frame - b.frame);
        _emitKeyframeAdded(track.id, kf.frame, kf.value, kf.interpolation);
        _render();
      }
    }
  }

  function _showInterpolationMenu(e, track, kf) {
    _removeContextMenu();
    const menu = document.createElement('div');
    menu.className = 'vg-tl-context-menu';
    menu.style.left = e.clientX + 'px';
    menu.style.top = e.clientY + 'px';

    const modes = ['linear', 'bezier', 'step', 'ease-in', 'ease-out', 'ease-in-out'];
    modes.forEach(mode => {
      const item = document.createElement('div');
      item.className = 'ctx-item';
      item.innerHTML = \`\${kf.interpolation === mode ? '✓ ' : '  '}\${mode}\`;
      item.addEventListener('click', () => {
        kf.interpolation = mode;
        _removeContextMenu();
        _render();
      });
      menu.appendChild(item);
    });

    const sep = document.createElement('div');
    sep.className = 'ctx-sep';
    menu.appendChild(sep);

    const del = document.createElement('div');
    del.className = 'ctx-item';
    del.innerHTML = '  Delete Keyframe <span class="shortcut">Del</span>';
    del.addEventListener('click', () => {
      _emitKeyframeRemoved(track.id, kf.frame);
      state.removeKeyframe(track.id, kf.id);
      _removeContextMenu();
      _render();
    });
    menu.appendChild(del);

    document.body.appendChild(menu);
    setTimeout(() => {
      document.addEventListener('click', _removeContextMenu, { once: true });
    }, 0);
  }

  function _onBodyContextMenu(e) {
    e.preventDefault();
    _removeContextMenu();
    const rect = timelineBody.getBoundingClientRect();
    const x = e.clientX - rect.left + timelineBody.scrollLeft;
    const y = e.clientY - rect.top + timelineBody.scrollTop;
    const frame = _xToFrame(x);
    const trackIdx = Math.floor(y / TRACK_HEIGHT);

    const menu = document.createElement('div');
    menu.className = 'vg-tl-context-menu';
    menu.style.left = e.clientX + 'px';
    menu.style.top = e.clientY + 'px';

    if (trackIdx >= 0 && trackIdx < state.tracks.length) {
      const track = state.tracks[trackIdx];
      const kf = track.keyframes.find(k => Math.abs(k.frame - frame) <= 1);

      if (kf) {
        const addItem = (label, shortcut, action) => {
          const item = document.createElement('div');
          item.className = 'ctx-item';
          item.innerHTML = \`\${label} <span class="shortcut">\${shortcut}</span>\`;
          item.addEventListener('click', () => { action(); _removeContextMenu(); });
          menu.appendChild(item);
        };
        addItem('Copy', 'Ctrl+C', () => { state.selectKeyframe(kf.id); state.copySelected(); });
        addItem('Delete', 'Del', () => { state.removeKeyframe(track.id, kf.id); _render(); });
      } else if (!track.locked) {
        const item = document.createElement('div');
        item.className = 'ctx-item';
        item.textContent = 'Add Keyframe';
        item.addEventListener('click', () => {
          const values = { position: { x: 0, y: 0 }, rotation: 0, scale: 1, opacity: 1 };
          const value = values[track.id] !== undefined ? values[track.id] : 0;
          const added = state.addKeyframe(track.id, frame, value, 'linear');
          if (added) _emitKeyframeAdded(track.id, added.frame, added.value, added.interpolation);
          _removeContextMenu();
          _render();
        });
        menu.appendChild(item);
      }
    }

    document.body.appendChild(menu);
    setTimeout(() => {
      document.addEventListener('click', _removeContextMenu, { once: true });
    }, 0);
  }

  function _removeContextMenu() {
    document.querySelectorAll('.vg-tl-context-menu').forEach(m => m.remove());
  }

  function _onBodyWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      if (e.deltaY < 0) {
        state.zoom = Math.min(8, state.zoom * 1.15);
      } else {
        state.zoom = Math.max(0.1, state.zoom / 1.15);
      }
      _render();
    }
  }

  function _onKeyDown(e) {
    if (!container.contains(document.activeElement) && document.activeElement !== document.body) return;

    switch (e.key) {
      case ' ':
        e.preventDefault();
        state.isPlaying ? _pause() : _play();
        break;
      case 'ArrowLeft':
        e.preventDefault();
        _stepFrame(e.shiftKey ? -10 : -1);
        break;
      case 'ArrowRight':
        e.preventDefault();
        _stepFrame(e.shiftKey ? 10 : 1);
        break;
      case 'Home':
        e.preventDefault();
        state.playhead = 0;
        _updatePlayhead();
        _updateTimeDisplay();
        _emitPlayheadMoved();
        break;
      case 'End':
        e.preventDefault();
        state.playhead = state.duration;
        _updatePlayhead();
        _updateTimeDisplay();
        _emitPlayheadMoved();
        break;
      case 'l': case 'L':
        state.loop = !state.loop;
        _updateLoopButton();
        break;
      case 'c': case 'C':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          state.copySelected();
        }
        break;
      case 'v': case 'V':
        if (e.ctrlKey || e.metaKey) {
          e.preventDefault();
          state.pasteKeyframes(0);
          _render();
        }
        break;
      case 'Delete': case 'Backspace':
        _deleteSelected();
        break;
      case 'Escape':
        state.deselectAll();
        document.getElementById('tl-selection').style.display = 'none';
        _render();
        break;
    }
  }

  function _play() {
    if (state.isPlaying) return;
    state.isPlaying = true;
    _updatePlayhead();
    const interval = 1000 / state.fps;
    playInterval = setInterval(() => {
      state.playhead++;
      if (state.playhead > state.duration) {
        if (state.loop) {
          state.playhead = 0;
        } else {
          _pause();
          return;
        }
      }
      _updatePlayhead();
      _updateTimeDisplay();
      _emitPlayheadMoved();
      if (typeof window.__vengianceTimelineTick === 'function') {
        window.__vengianceTimelineTick(state.playhead, state.interpolate(state.playhead));
      }
    }, interval);
  }

  function _pause() {
    state.isPlaying = false;
    if (playInterval) { clearInterval(playInterval); playInterval = null; }
  }

  function _stop() {
    _pause();
    state.playhead = 0;
    _updatePlayhead();
    _updateTimeDisplay();
    _emitPlayheadMoved();
  }

  function _stepFrame(delta) {
    state.playhead = Math.max(0, Math.min(state.duration, state.playhead + delta));
    _updatePlayhead();
    _updateTimeDisplay();
    _emitPlayheadMoved();
    if (typeof window.__vengianceTimelineTick === 'function') {
      window.__vengianceTimelineTick(state.playhead, state.interpolate(state.playhead));
    }
  }

  function _deleteSelected() {
    state.tracks.forEach(track => {
      const removed = track.keyframes.filter(k => k.selected);
      removed.forEach(kf => _emitKeyframeRemoved(track.id, kf.frame));
      track.keyframes = track.keyframes.filter(k => !k.selected);
    });
    _render();
  }

  if (window.VENGIANCE) {
    window.VENGIANCE.getPlayhead = function() { return state ? state.playhead : 0; };
    window.VENGIANCE.setPlayhead = function(f) {
      if (state) {
        state.playhead = Math.max(0, Math.min(state.duration, f));
        _updatePlayhead();
        _updateTimeDisplay();
        _emitPlayheadMoved();
      }
    };
  }

  window.VENGIANCE_Timeline = {
    init,
    getState: () => state,
    setState: (s) => { state = s; _render(); },
    addTrack: (id, label, color) => { state.addTrack(id, label, color); _render(); },
    removeTrack: (id) => { state.removeTrack(id); _render(); },
    addKeyframe: (trackId, frame, value, interp) => { state.addKeyframe(trackId, frame, value, interp); _render(); },
    setPlayhead: (f) => { state.playhead = f; _updatePlayhead(); _updateTimeDisplay(); _emitPlayheadMoved(); },
    setFPS: (fps) => { state.fps = fps; },
    setDuration: (d) => { state.duration = d; _render(); },
    play: _play,
    pause: _pause,
    stop: _stop,
    destroy: () => {
      _pause();
      _removeContextMenu();
      document.getElementById('vg-timeline-styles')?.remove();
      document.getElementById('tl-tooltip')?.remove();
    }
  };
})();
`;
}

export { generateTimelineJS, TimelineState };

export function generateJS() { return generateTimelineJS(); }
