// VENGIANCE Graph / Curve Editor
// Generates HTML/CSS/JS for a function-curve (F-curve) editor panel

class GraphEditorState {
  constructor() {
    this.channels = [
      { id: 'pos_x', label: 'X Position', color: '#ff4466', path: 'transform.position.x', visible: true, keyframes: [] },
      { id: 'pos_y', label: 'Y Position', color: '#44ff66', path: 'transform.position.y', visible: true, keyframes: [] },
      { id: 'pos_z', label: 'Z Position', color: '#4466ff', path: 'transform.position.z', visible: true, keyframes: [] },
      { id: 'rot_x', label: 'X Rotation', color: '#ffaa44', path: 'transform.rotation.x', visible: true, keyframes: [] },
      { id: 'rot_y', label: 'Y Rotation', color: '#ff44ff', path: 'transform.rotation.y', visible: true, keyframes: [] },
      { id: 'rot_z', label: 'Z Rotation', color: '#44ffaa', path: 'transform.rotation.z', visible: true, keyframes: [] },
      { id: 'scale', label: 'Scale', color: '#aaccff', path: 'transform.scale', visible: true, keyframes: [] },
    ];
    this.playhead = 0;
    this.fps = 30;
    this.duration = 300;
    this.zoom = 1;
    this.scrollX = 0;
    this.scrollY = 0;
    this.selectedKeys = [];
    this.isPlaying = false;
    this.loop = true;
    this.snapMode = 'frame';
    this.timeMode = 'frames';
    this.autoTangent = true;
    this._seedDemo();
  }

  _seedDemo() {
    const data = {
      pos_x: [[0,0],[30,2],[60,-1],[90,3],[120,0],[150,-2],[180,1],[210,-1],[240,2],[270,0],[300,-1]],
      pos_y: [[0,0],[20,3],[50,1],[80,4],[110,2],[140,0],[170,3],[200,1],[230,2],[260,0],[300,1]],
      pos_z: [[0,0],[25,-1],[55,2],[85,0],[115,-2],[145,1],[175,-1],[205,2],[235,0],[265,-2],[300,0]],
      rot_x: [[0,0],[40,45],[80,-30],[120,60],[160,0],[200,-45],[240,30],[280,-60],[300,0]],
      rot_y: [[0,0],[35,90],[70,-45],[105,135],[140,0],[175,-90],[210,45],[245,-135],[280,0],[300,0]],
      rot_z: [[0,0],[50,15],[100,-20],[150,10],[200,-15],[250,20],[300,0]],
      scale: [[0,1],[15,1.5],[30,0.8],[60,1.2],[90,1],[120,0.9],[150,1.1],[180,1],[210,1.3],[240,0.7],[270,1.1],[300,1]],
    };
    this.channels.forEach(ch => {
      const pts = data[ch.id] || [[0,0],[300,0]];
      pts.forEach((p,i) => {
        ch.keyframes.push({
          id: `${ch.id}_${p[0]}_${Date.now()}_${i}`,
          frame: p[0],
          value: p[1],
          interpolation: 'bezier',
          selected: false,
          tangentMode: 'auto',
          leftTan: { x: -8, y: 0 },
          rightTan: { x: 8, y: 0 },
        });
      });
    });
  }

  addKeyframe(channelId, frame, value, interpolation) {
    const ch = this.channels.find(c => c.id === channelId);
    if (!ch) return null;
    const existing = ch.keyframes.find(k => Math.abs(k.frame - frame) <= 1);
    if (existing) { existing.value = value; return existing; }
    const kf = {
      id: `${channelId}_${frame}_${Date.now()}`,
      frame, value,
      interpolation: interpolation || 'bezier',
      selected: false,
      tangentMode: 'auto',
      leftTan: { x: -8, y: 0 },
      rightTan: { x: 8, y: 0 },
    };
    ch.keyframes.push(kf);
    ch.keyframes.sort((a, b) => a.frame - b.frame);
    this._recomputeTangents(ch);
    return kf;
  }

  removeKeyframe(channelId, kfId) {
    const ch = this.channels.find(c => c.id === channelId);
    if (!ch) return;
    ch.keyframes = ch.keyframes.filter(k => k.id !== kfId);
    this.selectedKeys = this.selectedKeys.filter(s => s.kfId !== kfId);
    this._recomputeTangents(ch);
  }

  removeSelected() {
    this.channels.forEach(ch => {
      const removeIds = new Set();
      this.selectedKeys.forEach(sk => {
        if (sk.channelId === ch.id) removeIds.add(sk.kfId);
      });
      ch.keyframes = ch.keyframes.filter(k => !removeIds.has(k.id));
    });
    this.selectedKeys = [];
    this.channels.forEach(ch => this._recomputeTangents(ch));
  }

  _recomputeTangents(ch) {
    if (ch.keyframes.length < 2) {
      ch.keyframes.forEach(k => k.tangentMode = 'auto');
      return;
    }
    ch.keyframes.forEach((k, i) => {
      if (k.tangentMode !== 'auto') return;
      if (i === 0) {
        const n = ch.keyframes[i + 1];
        k.rightTan.x = (n.frame - k.frame) / 3;
        k.rightTan.y = (n.value - k.value) / 3;
        k.leftTan.x = -k.rightTan.x;
        k.leftTan.y = -k.rightTan.y;
      } else if (i === ch.keyframes.length - 1) {
        const p = ch.keyframes[i - 1];
        k.leftTan.x = -(k.frame - p.frame) / 3;
        k.leftTan.y = -(k.value - p.value) / 3;
        k.rightTan.x = -k.leftTan.x;
        k.rightTan.y = -k.leftTan.y;
      } else {
        const p = ch.keyframes[i - 1];
        const n = ch.keyframes[i + 1];
        const dx = n.frame - p.frame;
        const dy = n.value - p.value;
        const dt = k.frame - p.frame;
        const t = dt / dx;
        k.leftTan.x = -(k.frame - p.frame) / 3;
        k.leftTan.y = -(dy / dx) * (k.frame - p.frame) / 3;
        k.rightTan.x = (n.frame - k.frame) / 3;
        k.rightTan.y = (dy / dx) * (n.frame - k.frame) / 3;
      }
      if (k.tangentMode === 'linear') {
        k.leftTan.x = 0; k.leftTan.y = 0;
        k.rightTan.x = 0; k.rightTan.y = 0;
      }
    });
  }

  selectKeyframe(channelId, kfId, multi) {
    if (!multi) this.deselectAll();
    if (!this.selectedKeys.find(s => s.channelId === channelId && s.kfId === kfId)) {
      this.selectedKeys.push({ channelId, kfId });
    }
    this.channels.forEach(ch => {
      ch.keyframes.forEach(k => {
        k.selected = this.selectedKeys.some(s => s.channelId === ch.id && s.kfId === k.id);
      });
    });
  }

  deselectAll() {
    this.selectedKeys = [];
    this.channels.forEach(ch => ch.keyframes.forEach(k => k.selected = false));
  }

  evaluate(frame) {
    const result = {};
    this.channels.forEach(ch => {
      if (!ch.visible || ch.keyframes.length === 0) { result[ch.id] = 0; return; }
      const kfs = ch.keyframes;
      if (frame <= kfs[0].frame) { result[ch.id] = kfs[0].value; return; }
      if (frame >= kfs[kfs.length - 1].frame) { result[ch.id] = kfs[kfs.length - 1].value; return; }
      for (let i = 0; i < kfs.length - 1; i++) {
        if (frame >= kfs[i].frame && frame <= kfs[i + 1].frame) {
          result[ch.id] = this._interpolate(kfs[i], kfs[i + 1], frame);
          return;
        }
      }
      result[ch.id] = 0;
    });
    return result;
  }

  _interpolate(a, b, frame) {
    const t = (b.frame === a.frame) ? 0 : (frame - a.frame) / (b.frame - a.frame);
    switch (a.interpolation) {
      case 'step': return a.value;
      case 'linear': return a.value + (b.value - a.value) * t;
      case 'quadratic': {
        const q = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        return a.value + (b.value - a.value) * q;
      }
      case 'cubic': {
        const c = t * t * (3 - 2 * t);
        return a.value + (b.value - a.value) * c;
      }
      case 'bezier':
      default: {
        const cx1 = a.frame + a.rightTan.x;
        const cy1 = a.value + a.rightTan.y;
        const cx2 = b.frame + b.leftTan.x;
        const cy2 = b.value + b.leftTan.y;
        const bezT = this._cubicBezierT(t, a.frame, cx1, cx2, b.frame);
        const oneMinusT = 1 - bezT;
        const y = oneMinusT * oneMinusT * oneMinusT * a.value
          + 3 * oneMinusT * oneMinusT * bezT * cy1
          + 3 * oneMinusT * bezT * bezT * cy2
          + bezT * bezT * bezT * b.value;
        return y;
      }
    }
  }

  _cubicBezierT(t, p0, p1, p2, p3) {
    let low = 0, high = 1, mid;
    const target = t * (p3 - p0) + p0;
    for (let i = 0; i < 12; i++) {
      mid = (low + high) / 2;
      const oneMinusMid = 1 - mid;
      const x = oneMinusMid * oneMinusMid * oneMinusMid * p0
        + 3 * oneMinusMid * oneMinusMid * mid * p1
        + 3 * oneMinusMid * mid * mid * p2
        + mid * mid * mid * p3;
      if (x < target) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  }

  getData() {
    return {
      channels: this.channels.map(ch => ({
        id: ch.id, label: ch.label, color: ch.color, path: ch.path, visible: ch.visible,
        keyframes: ch.keyframes.map(k => ({
          frame: k.frame, value: k.value, interpolation: k.interpolation,
          tangentMode: k.tangentMode, leftTan: { ...k.leftTan }, rightTan: { ...k.rightTan },
        })),
      })),
      playhead: this.playhead, fps: this.fps, duration: this.duration, zoom: this.zoom,
      loop: this.loop, snapMode: this.snapMode, timeMode: this.timeMode,
    };
  }

  setData(data) {
    this.channels.forEach(ch => ch.keyframes = []);
    data.channels.forEach(dc => {
      let ch = this.channels.find(c => c.id === dc.id);
      if (!ch) {
        ch = { id: dc.id, label: dc.label, color: dc.color, path: dc.path, visible: true, keyframes: [] };
        this.channels.push(ch);
      }
      ch.label = dc.label; ch.color = dc.color; ch.path = dc.path; ch.visible = dc.visible !== false;
      ch.keyframes = dc.keyframes.map(k => ({
        id: `${dc.id}_${k.frame}_${Date.now()}_${Math.random()}`,
        frame: k.frame, value: k.value, interpolation: k.interpolation || 'bezier',
        selected: false, tangentMode: k.tangentMode || 'auto',
        leftTan: k.leftTan || { x: -8, y: 0 }, rightTan: k.rightTan || { x: 8, y: 0 },
      }));
    });
    this.playhead = data.playhead || 0;
    this.fps = data.fps || 30;
    this.duration = data.duration || 300;
    this.zoom = data.zoom || 1;
    this.loop = data.loop !== false;
    this.snapMode = data.snapMode || 'frame';
    this.timeMode = data.timeMode || 'frames';
    this.channels.forEach(ch => this._recomputeTangents(ch));
  }
}

function generateGraphEditorJS() {
  return `
(function() {
  'use strict';

  window.VENGIANCE = window.VENGIANCE || {};
  if (!window.VENGIANCE.EventBus) {
    window.VENGIANCE.EventBus = {
      _listeners: {},
      on: function(event, cb) { if (!this._listeners[event]) this._listeners[event] = []; this._listeners[event].push(cb); return this; },
      off: function(event, cb) { if (!this._listeners[event]) return; this._listeners[event] = this._listeners[event].filter(function(l) { return l !== cb; }); return this; },
      emit: function(event, data) { if (!this._listeners[event]) return; this._listeners[event].forEach(function(cb) { cb(data); }); return this; }
    };
  }
  window.VENGIANCE.getPlayhead = window.VENGIANCE.getPlayhead || function() { return 0; };
  window.VENGIANCE.setPlayhead = window.VENGIANCE.setPlayhead || function(f) {};

  const CHANNEL_HEIGHT = 48;
  const TRACK_LIST_WIDTH = 150;
  const VALUE_RULER_WIDTH = 48;
  const TIME_RULER_HEIGHT = 28;
  const TOOLBAR_HEIGHT = 34;
  const HANDLE_SIZE = 7;
  const KEYFRAME_HIT_RADIUS = 6;
  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 20;

  let state = null;
  let container = null;
  let graphBody = null;
  let trackListEl = null;
  let graphCanvas = null;
  let rulerCanvas = null;
  let valueRulerCanvas = null;
  let playheadEl = null;
  let playInterval = null;

  let dragState = null;
  let dragStartMouse = null;
  let dragStartValues = null;
  let dragStartTan = null;
  let dragTangentHandle = null;
  let rubberBand = null;

  function init(containerEl, initialState) {
    container = containerEl;
    state = initialState || new _GraphState();
    container.innerHTML = '';
    container.classList.add('vg-curve');
    _injectStyles();
    _buildLayout();
    _bindEvents();
    _bindGlobalKeys();

    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.on('playheadMoved', function(data) {
        if (state.playhead !== data.frame) {
          state.playhead = data.frame;
          _updatePlayhead();
          _updateTimeDisplay();
        }
      });
      window.VENGIANCE.EventBus.on('keyframeAdded', function(data) {
        if (data.source !== 'graph') _render();
      });
      window.VENGIANCE.EventBus.on('keyframeRemoved', function(data) {
        if (data.source !== 'graph') _render();
      });
    }

    _render();
  }

  function _GraphState() {
    this.channels = [
      { id: 'pos_x', label: 'X Position', color: '#ff4466', path: 'transform.position.x', visible: true, keyframes: [] },
      { id: 'pos_y', label: 'Y Position', color: '#44ff66', path: 'transform.position.y', visible: true, keyframes: [] },
      { id: 'pos_z', label: 'Z Position', color: '#4466ff', path: 'transform.position.z', visible: true, keyframes: [] },
      { id: 'rot_x', label: 'X Rotation', color: '#ffaa44', path: 'transform.rotation.x', visible: true, keyframes: [] },
      { id: 'rot_y', label: 'Y Rotation', color: '#ff44ff', path: 'transform.rotation.y', visible: true, keyframes: [] },
      { id: 'rot_z', label: 'Z Rotation', color: '#44ffaa', path: 'transform.rotation.z', visible: true, keyframes: [] },
      { id: 'scale', label: 'Scale', color: '#aaccff', path: 'transform.scale', visible: true, keyframes: [] },
    ];
    this.playhead = 0;
    this.fps = 30;
    this.duration = 300;
    this.zoom = 1;
    this.scrollX = 0;
    this.scrollY = 0;
    this.selectedKeys = [];
    this.isPlaying = false;
    this.loop = true;
    this.snapMode = 'frame';
    this.timeMode = 'frames';
    this.autoTangent = true;
    this._seedDemo();
  }

  _GraphState.prototype._seedDemo = function() {
    var data = {
      pos_x: [[0,0],[30,2],[60,-1],[90,3],[120,0],[150,-2],[180,1],[210,-1],[240,2],[270,0],[300,-1]],
      pos_y: [[0,0],[20,3],[50,1],[80,4],[110,2],[140,0],[170,3],[200,1],[230,2],[260,0],[300,1]],
      pos_z: [[0,0],[25,-1],[55,2],[85,0],[115,-2],[145,1],[175,-1],[205,2],[235,0],[265,-2],[300,0]],
      rot_x: [[0,0],[40,45],[80,-30],[120,60],[160,0],[200,-45],[240,30],[280,-60],[300,0]],
      rot_y: [[0,0],[35,90],[70,-45],[105,135],[140,0],[175,-90],[210,45],[245,-135],[280,0],[300,0]],
      rot_z: [[0,0],[50,15],[100,-20],[150,10],[200,-15],[250,20],[300,0]],
      scale: [[0,1],[15,1.5],[30,0.8],[60,1.2],[90,1],[120,0.9],[150,1.1],[180,1],[210,1.3],[240,0.7],[270,1.1],[300,1]],
    };
    var self = this;
    this.channels.forEach(function(ch) {
      var pts = data[ch.id] || [[0,0],[300,0]];
      pts.forEach(function(p,i) {
        ch.keyframes.push({
          id: ch.id + '_' + p[0] + '_' + Date.now() + '_' + i,
          frame: p[0],
          value: p[1],
          interpolation: 'bezier',
          selected: false,
          tangentMode: 'auto',
          leftTan: { x: -8, y: 0 },
          rightTan: { x: 8, y: 0 },
        });
      });
      self._recomputeTangents(ch);
    });
  };

  _GraphState.prototype.addKeyframe = function(channelId, frame, value) {
    var ch = this._findChannel(channelId);
    if (!ch) return null;
    var existing = null;
    for (var i = 0; i < ch.keyframes.length; i++) {
      if (Math.abs(ch.keyframes[i].frame - frame) <= 1) { existing = ch.keyframes[i]; break; }
    }
    if (existing) { existing.value = value; return existing; }
    var kf = {
      id: channelId + '_' + frame + '_' + Date.now(),
      frame: frame, value: value,
      interpolation: 'bezier',
      selected: false,
      tangentMode: 'auto',
      leftTan: { x: -8, y: 0 },
      rightTan: { x: 8, y: 0 },
    };
    ch.keyframes.push(kf);
    ch.keyframes.sort(function(a,b) { return a.frame - b.frame; });
    this._recomputeTangents(ch);
    return kf;
  };

  _GraphState.prototype.removeKeyframe = function(channelId, kfId) {
    var ch = this._findChannel(channelId);
    if (!ch) return;
    ch.keyframes = ch.keyframes.filter(function(k) { return k.id !== kfId; });
    this.selectedKeys = this.selectedKeys.filter(function(s) { return s.kfId !== kfId; });
    this._recomputeTangents(ch);
  };

  _GraphState.prototype._findChannel = function(id) {
    for (var i = 0; i < this.channels.length; i++) {
      if (this.channels[i].id === id) return this.channels[i];
    }
    return null;
  };

  _GraphState.prototype._recomputeTangents = function(ch) {
    if (ch.keyframes.length < 2) { ch.keyframes.forEach(function(k) { k.tangentMode = 'auto'; }); return; }
    var kfs = ch.keyframes;
    for (var i = 0; i < kfs.length; i++) {
      if (kfs[i].tangentMode !== 'auto' && kfs[i].tangentMode !== 'aligned') continue;
      if (i === 0) {
        var n = kfs[i + 1];
        kfs[i].rightTan.x = (n.frame - kfs[i].frame) / 3;
        kfs[i].rightTan.y = (n.value - kfs[i].value) / 3;
        kfs[i].leftTan.x = -kfs[i].rightTan.x;
        kfs[i].leftTan.y = -kfs[i].rightTan.y;
      } else if (i === kfs.length - 1) {
        var p = kfs[i - 1];
        kfs[i].leftTan.x = -(kfs[i].frame - p.frame) / 3;
        kfs[i].leftTan.y = -(kfs[i].value - p.value) / 3;
        kfs[i].rightTan.x = -kfs[i].leftTan.x;
        kfs[i].rightTan.y = -kfs[i].leftTan.y;
      } else {
        var p = kfs[i - 1];
        var n = kfs[i + 1];
        var dx = n.frame - p.frame;
        var dy = n.value - p.value;
        var slope = dy / dx;
        kfs[i].leftTan.x = -(kfs[i].frame - p.frame) / 3;
        kfs[i].leftTan.y = -slope * (kfs[i].frame - p.frame) / 3;
        if (kfs[i].tangentMode === 'aligned') {
          var len = Math.sqrt(kfs[i].leftTan.x * kfs[i].leftTan.x + kfs[i].leftTan.y * kfs[i].leftTan.y);
          kfs[i].rightTan.x = kfs[i].leftTan.x === 0 ? 0 : -kfs[i].leftTan.x;
          kfs[i].rightTan.y = kfs[i].leftTan.y === 0 ? 0 : -kfs[i].leftTan.y;
        } else {
          kfs[i].rightTan.x = (n.frame - kfs[i].frame) / 3;
          kfs[i].rightTan.y = slope * (n.frame - kfs[i].frame) / 3;
        }
      }
    }
  };

  _GraphState.prototype.setInterpolation = function(channelId, kfId, mode) {
    var ch = this._findChannel(channelId);
    if (!ch) return;
    for (var i = 0; i < ch.keyframes.length; i++) {
      if (ch.keyframes[i].id === kfId) {
        ch.keyframes[i].interpolation = mode;
        if (mode === 'linear' || mode === 'step') {
          ch.keyframes[i].tangentMode = 'linear';
          ch.keyframes[i].leftTan = { x: 0, y: 0 };
          ch.keyframes[i].rightTan = { x: 0, y: 0 };
        }
        break;
      }
    }
  };

  _GraphState.prototype.setTangentMode = function(channelId, kfId, mode) {
    var ch = this._findChannel(channelId);
    if (!ch) return;
    for (var i = 0; i < ch.keyframes.length; i++) {
      if (ch.keyframes[i].id === kfId) {
        ch.keyframes[i].tangentMode = mode;
        this._recomputeTangents(ch);
        break;
      }
    }
  };

  _GraphState.prototype.evaluate = function(frame) {
    var result = {};
    for (var ci = 0; ci < this.channels.length; ci++) {
      var ch = this.channels[ci];
      if (!ch.visible || ch.keyframes.length === 0) { result[ch.id] = 0; continue; }
      var kfs = ch.keyframes;
      if (frame <= kfs[0].frame) { result[ch.id] = kfs[0].value; continue; }
      if (frame >= kfs[kfs.length - 1].frame) { result[ch.id] = kfs[kfs.length - 1].value; continue; }
      for (var i = 0; i < kfs.length - 1; i++) {
        if (frame >= kfs[i].frame && frame <= kfs[i + 1].frame) {
          result[ch.id] = _interpValue(kfs[i], kfs[i + 1], frame);
          break;
        }
      }
    }
    return result;
  };

  _GraphState.prototype.getData = function() {
    var data = {
      channels: [], playhead: this.playhead, fps: this.fps, duration: this.duration,
      zoom: this.zoom, loop: this.loop, snapMode: this.snapMode, timeMode: this.timeMode,
    };
    for (var ci = 0; ci < this.channels.length; ci++) {
      var ch = this.channels[ci];
      var dc = { id: ch.id, label: ch.label, color: ch.color, path: ch.path, visible: ch.visible, keyframes: [] };
      for (var ki = 0; ki < ch.keyframes.length; ki++) {
        var k = ch.keyframes[ki];
        dc.keyframes.push({
          frame: k.frame, value: k.value, interpolation: k.interpolation,
          tangentMode: k.tangentMode,
          leftTan: { x: k.leftTan.x, y: k.leftTan.y },
          rightTan: { x: k.rightTan.x, y: k.rightTan.y },
        });
      }
      data.channels.push(dc);
    }
    return data;
  };

  _GraphState.prototype.setData = function(data) {
    for (var ci = 0; ci < this.channels.length; ci++) this.channels[ci].keyframes = [];
    var self = this;
    (data.channels || []).forEach(function(dc) {
      var ch = self._findChannel(dc.id);
      if (!ch) {
        ch = { id: dc.id, label: dc.label, color: dc.color, path: dc.path, visible: true, keyframes: [] };
        self.channels.push(ch);
      }
      ch.label = dc.label; ch.color = dc.color; ch.path = dc.path; ch.visible = dc.visible !== false;
      (dc.keyframes || []).forEach(function(k) {
        ch.keyframes.push({
          id: dc.id + '_' + k.frame + '_' + Date.now() + '_' + Math.random(),
          frame: k.frame, value: k.value, interpolation: k.interpolation || 'bezier',
          selected: false, tangentMode: k.tangentMode || 'auto',
          leftTan: k.leftTan ? { x: k.leftTan.x, y: k.leftTan.y } : { x: -8, y: 0 },
          rightTan: k.rightTan ? { x: k.rightTan.x, y: k.rightTan.y } : { x: 8, y: 0 },
        });
      });
      self._recomputeTangents(ch);
    });
    this.playhead = data.playhead || 0;
    this.fps = data.fps || 30;
    this.duration = data.duration || 300;
    this.zoom = data.zoom || 1;
    this.loop = data.loop !== false;
    this.snapMode = data.snapMode || 'frame';
    this.timeMode = data.timeMode || 'frames';
  };

  _GraphState.prototype.selectKeyframe = function(channelId, kfId, multi) {
    if (!multi) this.deselectAll();
    var found = false;
    for (var i = 0; i < this.selectedKeys.length; i++) {
      if (this.selectedKeys[i].channelId === channelId && this.selectedKeys[i].kfId === kfId) {
        found = true; break;
      }
    }
    if (!found) this.selectedKeys.push({ channelId: channelId, kfId: kfId });
    for (var ci = 0; ci < this.channels.length; ci++) {
      var ch = this.channels[ci];
      for (var ki = 0; ki < ch.keyframes.length; ki++) {
        ch.keyframes[ki].selected = false;
        for (var si = 0; si < this.selectedKeys.length; si++) {
          if (this.selectedKeys[si].channelId === ch.id && this.selectedKeys[si].kfId === ch.keyframes[ki].id) {
            ch.keyframes[ki].selected = true;
            break;
          }
        }
      }
    }
  };

  _GraphState.prototype.deselectAll = function() {
    this.selectedKeys = [];
    for (var ci = 0; ci < this.channels.length; ci++) {
      var ch = this.channels[ci];
      for (var ki = 0; ki < ch.keyframes.length; ki++) ch.keyframes[ki].selected = false;
    }
  };

  function _interpValue(a, b, frame) {
    var t = (b.frame === a.frame) ? 0 : (frame - a.frame) / (b.frame - a.frame);
    switch (a.interpolation) {
      case 'step': return a.value;
      case 'linear': return a.value + (b.value - a.value) * t;
      case 'quadratic': {
        var q = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
        return a.value + (b.value - a.value) * q;
      }
      case 'cubic': {
        var c = t * t * (3 - 2 * t);
        return a.value + (b.value - a.value) * c;
      }
      case 'bezier': default: {
        var cx1 = a.frame + a.rightTan.x;
        var cy1 = a.value + a.rightTan.y;
        var cx2 = b.frame + b.leftTan.x;
        var cy2 = b.value + b.leftTan.y;
        var bezT = _cubicBezierT(t, a.frame, cx1, cx2, b.frame);
        var omt = 1 - bezT;
        return omt * omt * omt * a.value + 3 * omt * omt * bezT * cy1 + 3 * omt * bezT * bezT * cy2 + bezT * bezT * bezT * b.value;
      }
    }
  }

  function _cubicBezierT(t, p0, p1, p2, p3) {
    var low = 0, high = 1, mid;
    var target = t * (p3 - p0) + p0;
    for (var i = 0; i < 12; i++) {
      mid = (low + high) / 2;
      var om = 1 - mid;
      var x = om * om * om * p0 + 3 * om * om * mid * p1 + 3 * om * mid * mid * p2 + mid * mid * mid * p3;
      if (x < target) low = mid;
      else high = mid;
    }
    return (low + high) / 2;
  }

  function _formatTime(frame) {
    if (state.timeMode === 'seconds') {
      var sec = frame / state.fps;
      var m = Math.floor(sec / 60);
      var s = Math.floor(sec % 60);
      var f = Math.floor((sec % 1) * state.fps);
      return (m < 10 ? '0' + m : m) + ':' + (s < 10 ? '0' + s : s) + '.' + (f < 10 ? '0' + f : f);
    }
    return (frame < 10 ? '000' : frame < 100 ? '00' : frame < 1000 ? '0' : '') + frame + 'f';
  }

  function _emitPlayheadMoved() {
    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.emit('playheadMoved', { frame: state.playhead });
    }
  }

  function _emitKeyframeAdded(channelId, frame, value) {
    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.emit('keyframeAdded', { source: 'graph', channelId: channelId, frame: frame, value: value });
    }
  }

  function _emitKeyframeRemoved(channelId, frame) {
    if (window.VENGIANCE && window.VENGIANCE.EventBus) {
      window.VENGIANCE.EventBus.emit('keyframeRemoved', { source: 'graph', channelId: channelId, frame: frame });
    }
  }

  function _frameToX(frame) { return (frame - state.scrollX) * state.zoom; }
  function _xToFrame(x) { return x / state.zoom + state.scrollX; }
  function _valueToY(value) {
    var range = _getValueRange();
    var midY = (state.channels.length * CHANNEL_HEIGHT) / 2;
    var h = state.channels.length * CHANNEL_HEIGHT;
    var scale = h / (range.max - range.min || 1);
    return midY - (value - (range.min + range.max) / 2) * scale * 0.4;
  }

  function _getValueRange() {
    var min = Infinity, max = -Infinity;
    state.channels.forEach(function(ch) {
      if (!ch.visible) return;
      ch.keyframes.forEach(function(k) {
        if (k.value < min) min = k.value;
        if (k.value > max) max = k.value;
      });
    });
    if (!isFinite(min)) { min = -1; max = 1; }
    var pad = (max - min) * 0.2 || 1;
    return { min: min - pad, max: max + pad };
  }

  function _injectStyles() {
    if (document.getElementById('vg-curve-styles')) return;
    var style = document.createElement('style');
    style.id = 'vg-curve-styles';
    style.textContent =
      '.vg-curve{--bg:#0a0a0f;--bg2:#151520;--bg3:#1a1a28;--border:#2a2a3a;--text:#ccd;--text-dim:#666a88;--accent:#66ccff;--playhead:#ff3355;font-family:\\'Segoe UI\\',system-ui,sans-serif;background:var(--bg);color:var(--text);border:1px solid var(--border);border-radius:6px;overflow:hidden;user-select:none;display:flex;flex-direction:column;height:100%;min-height:280px}' +
      '.vg-curve-toolbar{display:flex;align-items:center;gap:4px;padding:4px 8px;background:var(--bg2);border-bottom:1px solid var(--border);flex-shrink:0;flex-wrap:wrap}' +
      '.vg-curve-toolbar button{background:transparent;border:1px solid var(--border);color:var(--text);padding:3px 8px;border-radius:4px;cursor:pointer;font-size:12px;transition:all .12s}' +
      '.vg-curve-toolbar button:hover{background:#1e1e3a;border-color:#555}' +
      '.vg-curve-toolbar button.active{background:var(--playhead);border-color:var(--playhead);color:#fff}' +
      '.vg-curve-toolbar .sep{width:1px;height:18px;background:var(--border);margin:0 4px}' +
      '.vg-curve-toolbar .time-display{font-size:13px;font-family:\\'Courier New\\',monospace;color:var(--text);background:var(--bg);padding:2px 8px;border-radius:4px;border:1px solid var(--border);min-width:80px;text-align:center}' +
      '.vg-curve-toolbar label{font-size:11px;color:var(--text-dim)}' +
      '.vg-curve-toolbar select{background:var(--bg);color:var(--text);border:1px solid var(--border);padding:2px 6px;border-radius:4px;font-size:11px}' +
      '.vg-curve-main{display:flex;flex:1;overflow:hidden}' +
      '.vg-curve-tracklist{width:' + TRACK_LIST_WIDTH + 'px;min-width:' + TRACK_LIST_WIDTH + 'px;background:var(--bg2);border-right:1px solid var(--border);overflow-y:auto;overflow-x:hidden}' +
      '.vg-curve-graph-wrap{flex:1;overflow:hidden;position:relative;display:flex;flex-direction:column}' +
      '.vg-curve-ruler{height:' + TIME_RULER_HEIGHT + 'px;background:var(--bg2);border-bottom:1px solid var(--border);position:relative;overflow:hidden;cursor:pointer;flex-shrink:0}' +
      '.vg-curve-ruler canvas{position:absolute;top:0;left:0}' +
      '.vg-curve-body{flex:1;position:relative;overflow:hidden;cursor:crosshair}' +
      '.vg-curve-body canvas{position:absolute;top:0;left:0}' +
      '.vg-curve-playhead{position:absolute;top:0;width:2px;background:var(--playhead);pointer-events:none;z-index:30;box-shadow:0 0 8px rgba(255,51,85,0.5)}' +
      '.vg-curve-playhead::before{content:\\'\\';position:absolute;top:-' + TIME_RULER_HEIGHT + 'px;left:-5px;width:0;height:0;border-left:6px solid transparent;border-right:6px solid transparent;border-top:8px solid var(--playhead)}' +
      '.vg-curve-cti-line{position:absolute;top:0;width:1px;background:rgba(255,51,85,0.3);pointer-events:none;z-index:20}' +
      '.vg-curve-context-menu{position:fixed;background:#1a1a2e;border:1px solid #444;border-radius:6px;padding:4px 0;z-index:999;min-width:180px;box-shadow:0 4px 20px rgba(0,0,0,0.6)}' +
      '.vg-curve-context-menu .ctx-item{padding:6px 14px;font-size:12px;cursor:pointer;color:var(--text);display:flex;align-items:center;gap:8px}' +
      '.vg-curve-context-menu .ctx-item:hover{background:rgba(102,204,255,0.1)}' +
      '.vg-curve-context-menu .ctx-sep{height:1px;background:var(--border);margin:4px 8px}' +
      '.vg-curve-context-menu .ctx-item .sc{color:var(--text-dim);font-size:10px;margin-left:auto}' +
      '.vg-curve-context-menu .ctx-item .check{color:var(--accent);width:16px}' +
      '.vg-curve-track-item{display:flex;align-items:center;height:' + CHANNEL_HEIGHT + 'px;padding:0 8px;border-bottom:1px solid var(--border);gap:6px;font-size:11px;cursor:pointer}' +
      '.vg-curve-track-item:hover{background:rgba(255,255,255,0.03)}' +
      '.vg-curve-track-item .dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}' +
      '.vg-curve-track-item .name{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}' +
      '.vg-curve-track-item .vis-btn{border:none;background:none;color:var(--text-dim);cursor:pointer;font-size:12px;padding:2px;border-radius:3px}' +
      '.vg-curve-track-item .vis-btn:hover{color:var(--text);background:rgba(255,255,255,0.06)}' +
      '.vg-curve-value-ruler{position:absolute;left:0;top:' + TIME_RULER_HEIGHT + 'px;width:' + VALUE_RULER_WIDTH + 'px;bottom:0;pointer-events:none;z-index:10}';
    document.head.appendChild(style);
  }

  function _buildLayout() {
    var toolbar = document.createElement('div');
    toolbar.className = 'vg-curve-toolbar';
    toolbar.innerHTML =
      '<button id="ge-play" title="Play (Space)">▶</button>' +
      '<button id="ge-pause" title="Pause">⏸</button>' +
      '<button id="ge-stop" title="Stop">⏹</button>' +
      '<button id="ge-loop" title="Loop">🔁</button>' +
      '<span class="sep"></span>' +
      '<span class="time-display" id="ge-time">0000f</span>' +
      '<span class="sep"></span>' +
      '<label>Zoom</label>' +
      '<button id="ge-zoom-in">+</button>' +
      '<button id="ge-zoom-out">–</button>' +
      '<button id="ge-zoom-fit">Fit</button>' +
      '<span class="sep"></span>' +
      '<button id="ge-interp-bezier" title="Bezier (smooth)">Smooth</button>' +
      '<button id="ge-interp-linear" title="Linear">Linear</button>' +
      '<button id="ge-interp-step" title="Step (constant)">Step</button>' +
      '<button id="ge-interp-quad" title="Quadratic">Quad</button>' +
      '<button id="ge-interp-cubic" title="Cubic">Cubic</button>' +
      '<span class="sep"></span>' +
      '<label>Tan</label>' +
      '<button id="ge-tan-auto" title="Auto tangents">Auto</button>' +
      '<button id="ge-tan-aligned" title="Aligned tangents">Aligned</button>' +
      '<button id="ge-tan-free" title="Free tangents">Free</button>' +
      '<button id="ge-tan-vector" title="Vector tangents">Vector</button>' +
      '<button id="ge-tan-broken" title="Broken tangents">Broken</button>' +
      '<span class="sep"></span>' +
      '<button id="ge-add-kf" title="Add keyframe">+K</button>' +
      '<button id="ge-del-kf" title="Delete selected">–K</button>';
    container.appendChild(toolbar);

    var main = document.createElement('div');
    main.className = 'vg-curve-main';

    var trackList = document.createElement('div');
    trackList.className = 'vg-curve-tracklist';
    trackList.id = 'ge-tracklist';
    main.appendChild(trackList);

    var graphWrap = document.createElement('div');
    graphWrap.className = 'vg-curve-graph-wrap';

    var ruler = document.createElement('div');
    ruler.className = 'vg-curve-ruler';
    ruler.id = 'ge-ruler';
    rulerCanvas = document.createElement('canvas');
    rulerCanvas.id = 'ge-ruler-canvas';
    ruler.appendChild(rulerCanvas);
    graphWrap.appendChild(ruler);

    var body = document.createElement('div');
    body.className = 'vg-curve-body';
    body.id = 'ge-body';

    var valueRuler = document.createElement('div');
    valueRuler.className = 'vg-curve-value-ruler';
    valueRuler.id = 'ge-value-ruler';
    var vrCanvas = document.createElement('canvas');
    vrCanvas.id = 'ge-vr-canvas';
    valueRuler.appendChild(vrCanvas);
    body.appendChild(valueRuler);

    var mainCanvas = document.createElement('canvas');
    mainCanvas.id = 'ge-main-canvas';
    body.appendChild(mainCanvas);

    var overlayCanvas = document.createElement('canvas');
    overlayCanvas.id = 'ge-overlay-canvas';
    overlayCanvas.style.position = 'absolute';
    overlayCanvas.style.top = '0';
    overlayCanvas.style.left = '0';
    overlayCanvas.style.pointerEvents = 'none';
    body.appendChild(overlayCanvas);

    var playhead = document.createElement('div');
    playhead.className = 'vg-curve-playhead';
    playhead.id = 'ge-playhead';
    body.appendChild(playhead);

    graphWrap.appendChild(body);
    main.appendChild(graphWrap);
    container.appendChild(main);

    graphBody = body;
    trackListEl = trackList;
    graphCanvas = mainCanvas;
    rulerCanvas = rulerCanvas;
    valueRulerCanvas = vrCanvas;
    playheadEl = playhead;
  }

  function _render() {
    _renderTrackList();
    _renderRuler();
    _renderGraph();
    _renderOverlay();
    _renderValueRuler();
    _updatePlayhead();
    _updateTimeDisplay();
    _updateLoopButton();
  }

  function _renderTrackList() {
    trackListEl.innerHTML = '';
    state.channels.forEach(function(ch) {
      var item = document.createElement('div');
      item.className = 'vg-curve-track-item';
      item.dataset.channelId = ch.id;
      item.innerHTML =
        '<span class="dot" style="background:' + ch.color + '"></span>' +
        '<span class="name">' + ch.label + '</span>' +
        '<button class="vis-btn" data-action="vis">' + (ch.visible ? '👁' : '—') + '</button>';
      item.addEventListener('click', function(e) {
        if (e.target.dataset.action === 'vis') {
          ch.visible = !ch.visible;
          _render();
          return;
        }
        var rect = graphBody.getBoundingClientRect();
        var x = rect.width / 2 / state.zoom + state.scrollX;
        state.playhead = Math.max(0, Math.min(state.duration, Math.round(x)));
        _updatePlayhead();
        _updateTimeDisplay();
        if (typeof window.__vengianceGraphTick === 'function') {
          window.__vengianceGraphTick(state.playhead, state.evaluate(state.playhead));
        }
      });
      trackListEl.appendChild(item);
    });
  }

  function _renderRuler() {
    var parent = document.getElementById('ge-ruler');
    var canvas = rulerCanvas;
    var pw = parent.clientWidth || 800;
    canvas.width = pw;
    canvas.height = TIME_RULER_HEIGHT;
    canvas.style.width = pw + 'px';
    var ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, pw, TIME_RULER_HEIGHT);
    var fw = state.zoom;
    var step = fw >= 20 ? 1 : fw >= 8 ? 5 : fw >= 3 ? 10 : 25;
    ctx.font = '10px monospace';
    ctx.fillStyle = '#8888aa';
    ctx.strokeStyle = '#3a3a5a';
    for (var f = 0; f <= state.duration; f += step) {
      var x = _frameToX(f);
      if (x < -100 || x > pw + 100) continue;
      ctx.beginPath();
      ctx.moveTo(x, 14);
      ctx.lineTo(x, TIME_RULER_HEIGHT);
      ctx.stroke();
      ctx.fillText(_formatTime(f), x + 3, 12);
    }
    for (var f = 0; f <= state.duration; f++) {
      if (f % step === 0) continue;
      if (fw < 6) break;
      var x = _frameToX(f);
      if (x < -100 || x > pw + 100) continue;
      ctx.beginPath();
      ctx.moveTo(x, 20);
      ctx.lineTo(x, TIME_RULER_HEIGHT);
      ctx.stroke();
    }
  }

  function _renderValueRuler() {
    var canvas = valueRulerCanvas;
    var range = _getValueRange();
    var bodyRect = graphBody.getBoundingClientRect();
    var h = bodyRect.height - TIME_RULER_HEIGHT;
    var w = VALUE_RULER_WIDTH;
    canvas.width = w * 2;
    canvas.height = h * 2;
    canvas.style.width = w + 'px';
    canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(2, 2);
    ctx.clearRect(0, 0, w, h);
    ctx.font = '9px monospace';
    ctx.fillStyle = '#555';
    ctx.textAlign = 'right';
    var steps = 6;
    for (var i = 0; i <= steps; i++) {
      var val = range.min + (range.max - range.min) * (i / steps);
      var y = h - (h * i / steps);
      ctx.fillText(val.toFixed(1), w - 4, y + 3);
      ctx.strokeStyle = '#2a2a3a';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(w - 8, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  function _renderGraph() {
    var canvas = graphCanvas;
    var container = graphBody;
    var pw = container.clientWidth || 800;
    var ph = container.clientHeight || 400;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = pw * dpr;
    canvas.height = ph * dpr;
    canvas.style.width = pw + 'px';
    canvas.style.height = ph + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, pw, ph);

    _drawGrid(ctx, pw, ph);

    state.channels.forEach(function(ch) {
      if (!ch.visible || ch.keyframes.length === 0) return;
      _drawCurve(ctx, ch, pw, ph);
      _drawKeyframes(ctx, ch, pw, ph);
      if (ch.keyframes.some(function(k) { return k.selected; })) {
        _drawTangentHandles(ctx, ch, pw, ph);
      }
    });
  }

  function _drawGrid(ctx, pw, ph) {
    var range = _getValueRange();
    var fw = state.zoom;
    var step = Math.max(1, fw >= 20 ? 1 : fw >= 8 ? 5 : fw >= 3 ? 10 : 25);
    ctx.strokeStyle = '#1c1c2a';
    ctx.lineWidth = 0.5;
    for (var f = 0; f <= state.duration; f += step) {
      var x = _frameToX(f);
      if (x < 0 || x > pw) continue;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ph);
      ctx.stroke();
    }
    var subStep = Math.max(1, step / 5);
    ctx.strokeStyle = '#161622';
    for (var f = 0; f <= state.duration; f += subStep) {
      var x = _frameToX(f);
      if (x < 0 || x > pw) continue;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ph);
      ctx.stroke();
    }
    var vSteps = 6;
    ctx.strokeStyle = '#1c1c2a';
    for (var i = 0; i <= vSteps; i++) {
      var val = range.min + (range.max - range.min) * (i / vSteps);
      var y = _valueToCanvasY(val, ph, range);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(pw, y);
      ctx.stroke();
    }
    var zeroY = _valueToCanvasY(0, ph, range);
    ctx.strokeStyle = '#2a2a3e';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, zeroY);
    ctx.lineTo(pw, zeroY);
    ctx.stroke();
  }

  function _valueToCanvasY(value, ph, range) {
    var r = range || _getValueRange();
    var h = ph;
    return h - ((value - r.min) / (r.max - r.min || 1)) * h;
  }

  function _drawCurve(ctx, ch, pw, ph) {
    var range = _getValueRange();
    ctx.strokeStyle = ch.color;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    var kfs = ch.keyframes;
    if (kfs.length === 1) {
      var x = _frameToX(kfs[0].frame);
      var y = _valueToCanvasY(kfs[0].value, ph, range);
      ctx.arc(x, y, 3, 0, Math.PI * 2);
      ctx.fillStyle = ch.color;
      ctx.fill();
      ctx.globalAlpha = 1;
      return;
    }
    var sampleRate = Math.max(1, Math.floor(1 / state.zoom));
    var first = true;
    var startFrame = Math.max(kfs[0].frame, _xToFrame(0));
    var endFrame = Math.min(kfs[kfs.length - 1].frame, _xToFrame(pw));
    for (var f = startFrame; f <= endFrame; f += sampleRate) {
      var val = _interpValue(kfs[0], kfs[kfs.length - 1], f);
      for (var i = 0; i < kfs.length - 1; i++) {
        if (f >= kfs[i].frame && f <= kfs[i + 1].frame) {
          val = _interpValue(kfs[i], kfs[i + 1], f);
          break;
        }
      }
      var x = _frameToX(f);
      var y = _valueToCanvasY(val, ph, range);
      if (first) { ctx.moveTo(x, y); first = false; }
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function _drawKeyframes(ctx, ch, pw, ph) {
    var range = _getValueRange();
    for (var i = 0; i < ch.keyframes.length; i++) {
      var kf = ch.keyframes[i];
      var x = _frameToX(kf.frame);
      var y = _valueToCanvasY(kf.value, ph, range);
      if (x < -10 || x > pw + 10) continue;
      var size = kf.selected ? 6 : 4;
      ctx.fillStyle = kf.selected ? '#ffcc00' : ch.color;
      ctx.strokeStyle = kf.selected ? '#fff' : '#fff';
      ctx.lineWidth = kf.selected ? 2 : 1.2;
      ctx.beginPath();
      ctx.arc(x, y, size, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (kf.selected) {
        ctx.shadowColor = '#ffcc00';
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(x, y, size + 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,204,0,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.shadowBlur = 0;
      }
    }
  }

  function _drawTangentHandles(ctx, ch, pw, ph) {
    var range = _getValueRange();
    for (var i = 0; i < ch.keyframes.length; i++) {
      var kf = ch.keyframes[i];
      if (!kf.selected) continue;
      if (kf.tangentMode === 'linear' || kf.interpolation === 'step' || kf.interpolation === 'linear') continue;

      var kx = _frameToX(kf.frame);
      var ky = _valueToCanvasY(kf.value, ph, range);

      var ltx = _frameToX(kf.frame + kf.leftTan.x);
      var lty = _valueToCanvasY(kf.value + kf.leftTan.y, ph, range);
      var rtx = _frameToX(kf.frame + kf.rightTan.x);
      var rty = _valueToCanvasY(kf.value + kf.rightTan.y, ph, range);

      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);

      if (ltx !== kx || lty !== ky) {
        ctx.beginPath();
        ctx.moveTo(kx, ky);
        ctx.lineTo(ltx, lty);
        ctx.stroke();
        ctx.fillStyle = '#ffaa44';
        ctx.beginPath();
        ctx.arc(ltx, lty, HANDLE_SIZE * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '6px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('◄', ltx, lty + 2);
      }

      if (rtx !== kx || rty !== ky) {
        ctx.beginPath();
        ctx.moveTo(kx, ky);
        ctx.lineTo(rtx, rty);
        ctx.stroke();
        ctx.fillStyle = '#66ffaa';
        ctx.beginPath();
        ctx.arc(rtx, rty, HANDLE_SIZE * 0.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = '6px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('►', rtx, rty + 2);
      }

      ctx.setLineDash([]);
      if (ch.keyframes.length > 1 && i > 0) {
        var prev = ch.keyframes[i - 1];
        var ppx = _frameToX(prev.frame);
        var ppy = _valueToCanvasY(prev.value, ph, range);
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ppx, ppy);
        ctx.lineTo(kx, ky);
        ctx.stroke();
      }
    }
  }

  function _renderOverlay() {
    var canvas = document.getElementById('ge-overlay-canvas');
    var container = graphBody;
    var pw = container.clientWidth || 800;
    var ph = container.clientHeight || 400;
    var dpr = window.devicePixelRatio || 1;
    canvas.width = pw * dpr;
    canvas.height = ph * dpr;
    canvas.style.width = pw + 'px';
    canvas.style.height = ph + 'px';
    var ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, pw, ph);
    var range = _getValueRange();

    if (state.selectedKeys.length > 0) {
      state.selectedKeys.forEach(function(sk) {
        var ch = null;
        for (var ci = 0; ci < state.channels.length; ci++) {
          if (state.channels[ci].id === sk.channelId) { ch = state.channels[ci]; break; }
        }
        if (!ch) return;
        var kf = null;
        for (var ki = 0; ki < ch.keyframes.length; ki++) {
          if (ch.keyframes[ki].id === sk.kfId) { kf = ch.keyframes[ki]; break; }
        }
        if (!kf) return;
        var x = _frameToX(kf.frame);
        var y = _valueToCanvasY(kf.value, ph, range);
        ctx.strokeStyle = '#ffcc00';
        ctx.lineWidth = 0.5;
        ctx.setLineDash([2, 4]);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, ph);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(pw, y);
        ctx.stroke();
        ctx.setLineDash([]);
      });
    }
  }

  function _updatePlayhead() {
    var x = _frameToX(state.playhead);
    playheadEl.style.left = (x + VALUE_RULER_WIDTH) + 'px';
    var bodyH = graphBody ? graphBody.clientHeight : 400;
    playheadEl.style.height = bodyH + 'px';
  }

  function _updateTimeDisplay() {
    document.getElementById('ge-time').textContent = _formatTime(state.playhead);
  }

  function _updateLoopButton() {
    document.getElementById('ge-loop').classList.toggle('active', !!state.loop);
  }

  function _getKeyframeAt(mx, my) {
    var pw = graphBody.clientWidth || 800;
    var ph = graphBody.clientHeight || 400;
    var range = _getValueRange();
    var best = null, bestDist = Infinity;
    state.channels.forEach(function(ch) {
      if (!ch.visible) return;
      ch.keyframes.forEach(function(kf) {
        var kx = _frameToX(kf.frame);
        var ky = _valueToCanvasY(kf.value, ph, range);
        var dx = kx - mx;
        var dy = ky - my;
        var dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < bestDist && dist < KEYFRAME_HIT_RADIUS * 2) {
          bestDist = dist;
          best = { channel: ch, keyframe: kf };
        }
      });
    });
    return best;
  }

  function _getTangentHandleAt(mx, my) {
    var pw = graphBody.clientWidth || 800;
    var ph = graphBody.clientHeight || 400;
    var range = _getValueRange();
    var best = null, bestDist = Infinity;
    state.channels.forEach(function(ch) {
      if (!ch.visible) return;
      ch.keyframes.forEach(function(kf) {
        if (!kf.selected) return;
        var kx = _frameToX(kf.frame);
        var ky = _valueToCanvasY(kf.value, ph, range);
        var ltx = _frameToX(kf.frame + kf.leftTan.x);
        var lty = _valueToCanvasY(kf.value + kf.leftTan.y, ph, range);
        var rtx = _frameToX(kf.frame + kf.rightTan.x);
        var rty = _valueToCanvasY(kf.value + kf.rightTan.y, ph, range);
        var dlx = mx - ltx, dly = my - lty;
        var dL = Math.sqrt(dlx * dlx + dly * dly);
        if (dL < bestDist && dL < HANDLE_SIZE) {
          bestDist = dL;
          best = { channel: ch, keyframe: kf, side: 'left' };
        }
        var drx = mx - rtx, dry = my - rty;
        var dR = Math.sqrt(drx * drx + dry * dry);
        if (dR < bestDist && dR < HANDLE_SIZE) {
          bestDist = dR;
          best = { channel: ch, keyframe: kf, side: 'right' };
        }
      });
    });
    return best;
  }

  function _enablePlayback(playing) {
    state.isPlaying = playing;
    if (playing) {
      var interval = 1000 / state.fps;
      if (playInterval) clearInterval(playInterval);
      playInterval = setInterval(function() {
        state.playhead++;
        if (state.playhead > state.duration) {
          if (state.loop) { state.playhead = 0; }
          else { _pausePlayback(); return; }
        }
        _updatePlayhead();
        _updateTimeDisplay();
        _emitPlayheadMoved();
        if (typeof window.__vengianceGraphTick === 'function') {
          window.__vengianceGraphTick(state.playhead, state.evaluate(state.playhead));
        }
      }, interval);
    } else {
      if (playInterval) { clearInterval(playInterval); playInterval = null; }
    }
  }

  function _pausePlayback() { _enablePlayback(false); }
  function _stopPlayback() { _enablePlayback(false); state.playhead = 0; _updatePlayhead(); _updateTimeDisplay(); _emitPlayheadMoved(); }

  function _addKeyframeAtFrame(frame, value) {
    var ch = null;
    for (var ci = 0; ci < state.channels.length; ci++) {
      if (state.channels[ci].visible) { ch = state.channels[ci]; break; }
    }
    if (!ch) return;
    var kf = state.addKeyframe(ch.id, Math.round(frame), value || 0);
    if (kf) { _emitKeyframeAdded(ch.id, Math.round(frame), value || 0); _render(); }
  }

  function _applyInterpToSelected(mode) {
    state.selectedKeys.forEach(function(sk) {
      state.setInterpolation(sk.channelId, sk.kfId, mode);
    });
    _render();
  }

  function _applyTangentToSelected(mode) {
    state.selectedKeys.forEach(function(sk) {
      state.setTangentMode(sk.channelId, sk.kfId, mode);
    });
    _render();
  }

  function _showContextMenu(e, hit) {
    _removeContextMenu();
    var menu = document.createElement('div');
    menu.className = 'vg-curve-context-menu';
    menu.style.left = e.clientX + 'px';
    menu.style.top = e.clientY + 'px';

    function addItem(label, shortcut, action) {
      var item = document.createElement('div');
      item.className = 'ctx-item';
      item.innerHTML = '<span>' + label + '</span>' + (shortcut ? '<span class="sc">' + shortcut + '</span>' : '');
      item.addEventListener('click', function() { action(); _removeContextMenu(); _render(); });
      menu.appendChild(item);
      return item;
    }

    function addSep() {
      var sep = document.createElement('div');
      sep.className = 'ctx-sep';
      menu.appendChild(sep);
    }

    if (hit && hit.keyframe) {
      addItem('Delete Keyframe', 'Del', function() {
        _emitKeyframeRemoved(hit.channel.id, hit.keyframe.frame);
        state.removeKeyframe(hit.channel.id, hit.keyframe.id);
      });
      addSep();
      var modes = [
        { label: 'Bezier (smooth)', key: 'bezier' },
        { label: 'Linear', key: 'linear' },
        { label: 'Step (constant)', key: 'step' },
        { label: 'Quadratic', key: 'quadratic' },
        { label: 'Cubic', key: 'cubic' },
      ];
      modes.forEach(function(m) {
        var item = document.createElement('div');
        item.className = 'ctx-item';
        var check = hit.keyframe.interpolation === m.key ? '✓ ' : '  ';
        item.innerHTML = '<span class="check">' + check + '</span><span>' + m.label + '</span>';
        item.addEventListener('click', function() {
          state.setInterpolation(hit.channel.id, hit.keyframe.id, m.key);
          state._recomputeTangents(hit.channel);
          _removeContextMenu();
          _render();
        });
        menu.appendChild(item);
      });
      addSep();
      var tans = ['auto', 'aligned', 'free', 'vector', 'broken'];
      tans.forEach(function(t) {
        var item = document.createElement('div');
        item.className = 'ctx-item';
        var check = hit.keyframe.tangentMode === t ? '✓ ' : '  ';
        item.innerHTML = '<span class="check">' + check + '</span><span>Tangent: ' + t + '</span>';
        item.addEventListener('click', function() {
          state.setTangentMode(hit.channel.id, hit.keyframe.id, t);
          _removeContextMenu();
          _render();
        });
        menu.appendChild(item);
      });
    } else {
      addItem('Add Keyframe Here', null, function() {
        var rect = graphBody.getBoundingClientRect();
        var mx = e.clientX - rect.left;
        var my = e.clientY - rect.top;
        var range = _getValueRange();
        var ph = graphBody.clientHeight || 400;
        var frame = Math.round(_xToFrame(mx));
        var val = range.min + (range.max - range.min) * (1 - my / ph);
        _addKeyframeAtFrame(frame, val);
      });
      addSep();
      addItem('Fit All', null, function() {
        _fitAll();
      });
      addItem('Reset View', null, function() {
        state.scrollX = 0;
        state.scrollY = 0;
        state.zoom = 1;
        _render();
      });
    }

    document.body.appendChild(menu);
    setTimeout(function() { document.addEventListener('click', _removeContextMenu, { once: true }); }, 0);
  }

  function _removeContextMenu() {
    document.querySelectorAll('.vg-curve-context-menu').forEach(function(m) { m.remove(); });
  }

  function _fitAll() {
    var pw = graphBody.clientWidth || 800;
    var ph = graphBody.clientHeight || 400;
    state.scrollX = 0;
    state.zoom = pw / (state.duration + 1);
    if (state.zoom > MAX_ZOOM) state.zoom = MAX_ZOOM;
    if (state.zoom < MIN_ZOOM) state.zoom = MIN_ZOOM;
    _render();
  }

  function _bindEvents() {
    document.getElementById('ge-play').addEventListener('click', function() { _enablePlayback(true); });
    document.getElementById('ge-pause').addEventListener('click', _pausePlayback);
    document.getElementById('ge-stop').addEventListener('click', _stopPlayback);
    document.getElementById('ge-loop').addEventListener('click', function() { state.loop = !state.loop; _updateLoopButton(); });
    document.getElementById('ge-zoom-in').addEventListener('click', function() { state.zoom = Math.min(MAX_ZOOM, state.zoom * 1.3); _render(); });
    document.getElementById('ge-zoom-out').addEventListener('click', function() { state.zoom = Math.max(MIN_ZOOM, state.zoom / 1.3); _render(); });
    document.getElementById('ge-zoom-fit').addEventListener('click', _fitAll);

    document.getElementById('ge-interp-bezier').addEventListener('click', function() { _applyInterpToSelected('bezier'); });
    document.getElementById('ge-interp-linear').addEventListener('click', function() { _applyInterpToSelected('linear'); });
    document.getElementById('ge-interp-step').addEventListener('click', function() { _applyInterpToSelected('step'); });
    document.getElementById('ge-interp-quad').addEventListener('click', function() { _applyInterpToSelected('quadratic'); });
    document.getElementById('ge-interp-cubic').addEventListener('click', function() { _applyInterpToSelected('cubic'); });

    document.getElementById('ge-tan-auto').addEventListener('click', function() { _applyTangentToSelected('auto'); });
    document.getElementById('ge-tan-aligned').addEventListener('click', function() { _applyTangentToSelected('aligned'); });
    document.getElementById('ge-tan-free').addEventListener('click', function() { _applyTangentToSelected('free'); });
    document.getElementById('ge-tan-vector').addEventListener('click', function() { _applyTangentToSelected('vector'); });
    document.getElementById('ge-tan-broken').addEventListener('click', function() { _applyTangentToSelected('broken'); });

    document.getElementById('ge-add-kf').addEventListener('click', function() {
      var range = _getValueRange();
      _addKeyframeAtFrame(state.playhead, (range.min + range.max) / 2);
    });
    document.getElementById('ge-del-kf').addEventListener('click', function() {
      state.selectedKeys.forEach(function(sk) {
        _emitKeyframeRemoved(sk.channelId, sk.kfId);
      });
      state.removeSelected();
      _render();
    });

    graphBody.addEventListener('mousedown', _onBodyMouseDown);
    graphBody.addEventListener('dblclick', _onBodyDoubleClick);
    graphBody.addEventListener('contextmenu', _onBodyContextMenu);
    graphBody.addEventListener('wheel', _onBodyWheel, { passive: false });

    var ruler = document.getElementById('ge-ruler');
    ruler.addEventListener('mousedown', _onRulerMouseDown);
  }

  function _onRulerMouseDown(e) {
    var rect = e.currentTarget.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var frame = Math.round(Math.max(0, Math.min(state.duration, _xToFrame(x))));
    state.playhead = frame;
    _updatePlayhead();
    _updateTimeDisplay();
    _emitPlayheadMoved();
    if (typeof window.__vengianceGraphTick === 'function') {
      window.__vengianceGraphTick(state.playhead, state.evaluate(state.playhead));
    }
    var onMove = function(ev) {
      var mx = ev.clientX - rect.left;
      state.playhead = Math.max(0, Math.min(state.duration, Math.round(_xToFrame(mx))));
      _updatePlayhead();
      _updateTimeDisplay();
      _emitPlayheadMoved();
    };
    var onUp = function() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  function _onBodyMouseDown(e) {
    if (e.button !== 0) return;
    var rect = graphBody.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;

    var tanHit = _getTangentHandleAt(mx, my);
    if (tanHit) {
      dragTangentHandle = tanHit;
      dragStartMouse = { x: e.clientX, y: e.clientY };
      dragStartTan = {
        left: { x: tanHit.keyframe.leftTan.x, y: tanHit.keyframe.leftTan.y },
        right: { x: tanHit.keyframe.rightTan.x, y: tanHit.keyframe.rightTan.y },
      };
      document.addEventListener('mousemove', _onTanDragMove);
      document.addEventListener('mouseup', _onTanDragUp);
      return;
    }

    var hit = _getKeyframeAt(mx, my);
    if (hit) {
      if (!hit.keyframe.selected) {
        if (!e.shiftKey) state.deselectAll();
        state.selectKeyframe(hit.channel.id, hit.keyframe.id, e.shiftKey);
        _render();
      }
      dragState = { type: 'keyframe', initial: true };
      dragStartMouse = { x: mx, y: my };
      dragStartValues = [];
      state.selectedKeys.forEach(function(sk) {
        var ch = null;
        for (var ci = 0; ci < state.channels.length; ci++) {
          if (state.channels[ci].id === sk.channelId) { ch = state.channels[ci]; break; }
        }
        if (!ch) return;
        for (var ki = 0; ki < ch.keyframes.length; ki++) {
          if (ch.keyframes[ki].id === sk.kfId) {
            dragStartValues.push({ channel: ch, keyframe: ch.keyframes[ki], startFrame: ch.keyframes[ki].frame, startValue: ch.keyframes[ki].value, chId: ch.id });
          }
        }
      });
      document.addEventListener('mousemove', _onKeyframeDragMove);
      document.addEventListener('mouseup', _onDragUp);
      return;
    }

    state.deselectAll();
    state.playhead = Math.max(0, Math.min(state.duration, Math.round(_xToFrame(mx))));
    _updatePlayhead();
    _updateTimeDisplay();
    _emitPlayheadMoved();
    _render();
    if (typeof window.__vengianceGraphTick === 'function') {
      window.__vengianceGraphTick(state.playhead, state.evaluate(state.playhead));
    }

    rubberBand = { x1: mx, y1: my, x2: mx, y2: my };
    var onMove = function(ev) {
      var rmx = ev.clientX - rect.left;
      var rmy = ev.clientY - rect.top;
      rubberBand.x2 = rmx;
      rubberBand.y2 = rmy;
      _drawRubberBand(rubberBand);
    };
    var onUp = function() {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      if (rubberBand) {
        var bx = Math.min(rubberBand.x1, rubberBand.x2);
        var by = Math.min(rubberBand.y1, rubberBand.y2);
        var bw = Math.abs(rubberBand.x2 - rubberBand.x1);
        var bh = Math.abs(rubberBand.y2 - rubberBand.y1);
        if (bw > 4 || bh > 4) {
          var range = _getValueRange();
          var ph = graphBody.clientHeight || 400;
          state.channels.forEach(function(ch) {
            if (!ch.visible) return;
            ch.keyframes.forEach(function(kf) {
              var kx = _frameToX(kf.frame);
              var ky = _valueToCanvasY(kf.value, ph, range);
              if (kx >= bx && kx <= bx + bw && ky >= by && ky <= by + bh) {
                state.selectKeyframe(ch.id, kf.id, true);
              }
            });
          });
        }
        rubberBand = null;
        _clearRubberBand();
        _render();
      }
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  var rubberBandEl = null;

  function _drawRubberBand(rb) {
    if (!rubberBandEl) {
      rubberBandEl = document.createElement('div');
      rubberBandEl.style.cssText = 'position:absolute;border:1px solid #66ccff;background:rgba(102,204,255,0.08);pointer-events:none;z-index:25;';
      graphBody.appendChild(rubberBandEl);
    }
    var bx = Math.min(rb.x1, rb.x2);
    var by = Math.min(rb.y1, rb.y2);
    var bw = Math.abs(rb.x2 - rb.x1);
    var bh = Math.abs(rb.y2 - rb.y1);
    rubberBandEl.style.left = bx + 'px';
    rubberBandEl.style.top = by + 'px';
    rubberBandEl.style.width = bw + 'px';
    rubberBandEl.style.height = bh + 'px';
  }

  function _clearRubberBand() {
    if (rubberBandEl) { rubberBandEl.remove(); rubberBandEl = null; }
  }

  function _onKeyframeDragMove(e) {
    var rect = graphBody.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;
    var dFrame = (mx - dragStartMouse.x) / state.zoom;
    var pw = graphBody.clientWidth || 800;
    var ph = graphBody.clientHeight || 400;
    var range = _getValueRange();
    dragStartValues.forEach(function(dv) {
      var newFrame = Math.round(Math.max(0, Math.min(state.duration, dv.startFrame + dFrame)));
      dv.keyframe.frame = newFrame;
      var vRange = range.max - range.min || 1;
      var dValue = -(my - dragStartMouse.y) / ph * vRange;
      dv.keyframe.value = dv.startValue + dValue;
    });
    var processedChannels = {};
    dragStartValues.forEach(function(dv) {
      if (!processedChannels[dv.chId]) {
        dv.channel.keyframes.sort(function(a, b) { return a.frame - b.frame; });
        state._recomputeTangents(dv.channel);
        processedChannels[dv.chId] = true;
      }
    });
    _render();
  }

  function _onTanDragMove(e) {
    if (!dragTangentHandle) return;
    var rect = graphBody.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;
    var kf = dragTangentHandle.keyframe;
    var ch = dragTangentHandle.channel;
    var pw = graphBody.clientWidth || 800;
    var ph = graphBody.clientHeight || 400;
    var range = _getValueRange();
    var kx = _frameToX(kf.frame);
    var ky = _valueToCanvasY(kf.value, ph, range);
    var ddx = (mx - kx) / state.zoom;
    var ddy = -(my - ky) / ph * (range.max - range.min || 1);
    if (dragTangentHandle.side === 'left') {
      kf.leftTan.x = ddx;
      kf.leftTan.y = ddy;
      if (kf.tangentMode === 'aligned') {
        var len = Math.sqrt(ddx * ddx + ddy * ddy);
        var angle = Math.atan2(ddy, ddx);
        kf.rightTan.x = -ddx;
        kf.rightTan.y = -ddy;
      }
    } else {
      kf.rightTan.x = ddx;
      kf.rightTan.y = ddy;
      if (kf.tangentMode === 'aligned') {
        kf.leftTan.x = -ddx;
        kf.leftTan.y = -ddy;
      }
    }
    _render();
  }

  function _onTanDragUp(e) {
    document.removeEventListener('mousemove', _onTanDragMove);
    document.removeEventListener('mouseup', _onTanDragUp);
    dragTangentHandle = null;
  }

  function _onDragUp(e) {
    document.removeEventListener('mousemove', _onKeyframeDragMove);
    document.removeEventListener('mouseup', _onDragUp);
    if (dragState) {
      state.channels.forEach(function(ch) { state._recomputeTangents(ch); });
      _render();
    }
    dragState = null;
  }

  function _onBodyDoubleClick(e) {
    var rect = graphBody.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;
    var hit = _getKeyframeAt(mx, my);
    if (hit) {
      hit.keyframe.selected = true;
      _showContextMenu(e, hit);
      _render();
    } else {
      var range = _getValueRange();
      var ph = graphBody.clientHeight || 400;
      var frame = Math.max(0, Math.min(state.duration, Math.round(_xToFrame(mx))));
      var val = range.min + (range.max - range.min) * (1 - my / ph);
      var ch = null;
      for (var ci = 0; ci < state.channels.length; ci++) {
        if (state.channels[ci].visible) { ch = state.channels[ci]; break; }
      }
      if (ch) {
        state.addKeyframe(ch.id, frame, val);
        _emitKeyframeAdded(ch.id, frame, val);
        _render();
      }
    }
  }

  function _onBodyContextMenu(e) {
    e.preventDefault();
    var rect = graphBody.getBoundingClientRect();
    var mx = e.clientX - rect.left;
    var my = e.clientY - rect.top;
    var hit = _getKeyframeAt(mx, my);
    _showContextMenu(e, hit);
  }

  function _onBodyWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      var rect = graphBody.getBoundingClientRect();
      var mx = e.clientX - rect.left;
      var oldZoom = state.zoom;
      var factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      state.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, state.zoom * factor));
      var zoomCenter = mx / oldZoom + state.scrollX;
      state.scrollX = zoomCenter - mx / state.zoom;
      _render();
    } else {
      state.scrollX += e.deltaX * 0.5 / state.zoom;
      state.scrollX = Math.max(0, state.scrollX);
      _render();
    }
  }

  function _bindGlobalKeys() {
    document.addEventListener('keydown', function(e) {
      if (!container || !container.isConnected) return;
      var tag = document.activeElement ? document.activeElement.tagName : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      switch (e.key) {
        case ' ':
          e.preventDefault();
          if (state.isPlaying) _pausePlayback();
          else _enablePlayback(true);
          break;
        case 'Delete':
        case 'Backspace':
          state.selectedKeys.forEach(function(sk) {
            _emitKeyframeRemoved(sk.channelId, sk.kfId);
          });
          state.removeSelected();
          _render();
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
        case 'ArrowLeft':
          e.preventDefault();
          state.playhead = Math.max(0, state.playhead - (e.shiftKey ? 10 : 1));
          _updatePlayhead();
          _updateTimeDisplay();
          _emitPlayheadMoved();
          break;
        case 'ArrowRight':
          e.preventDefault();
          state.playhead = Math.min(state.duration, state.playhead + (e.shiftKey ? 10 : 1));
          _updatePlayhead();
          _updateTimeDisplay();
          _emitPlayheadMoved();
          break;
        case 'l': case 'L':
          state.loop = !state.loop;
          _updateLoopButton();
          break;
        case 'f': case 'F':
          if (!e.ctrlKey) { _fitAll(); }
          break;
        case 'Escape':
          state.deselectAll();
          _removeContextMenu();
          _render();
          break;
      }

      if ((e.ctrlKey || e.metaKey) && e.key === 'c') {
        e.preventDefault();
        state.selectedKeys.forEach(function(sk) {
          state.deselectAll();
          state.selectKeyframe(sk.channelId, sk.kfId, false);
        });
      }
      if ((e.ctrlKey || e.metaKey) && e.key === 'v') {
        e.preventDefault();
      }
    });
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

  window.VENGIANCE_GraphEditor = {
    init: init,
    getState: function() { return state; },
    setState: function(s) { state = s; _render(); },
    addChannel: function(id, label, color, path) {
      if (!state._findChannel(id)) {
        state.channels.push({ id: id, label: label || id, color: color || '#90A4AE', path: path || '', visible: true, keyframes: [] });
        _render();
      }
    },
    removeChannel: function(id) {
      state.channels = state.channels.filter(function(c) { return c.id !== id; });
      _render();
    },
    addKeyframe: function(channelId, frame, value, interp) {
      var kf = state.addKeyframe(channelId, frame, value, interp);
      _render();
      return kf;
    },
    removeKeyframe: function(channelId, kfId) {
      state.removeKeyframe(channelId, kfId);
      _render();
    },
    setPlayhead: function(f) { state.playhead = f; _updatePlayhead(); _updateTimeDisplay(); _emitPlayheadMoved(); },
    setDuration: function(d) { state.duration = d; _render(); },
    setFPS: function(fps) { state.fps = fps; },
    play: function() { _enablePlayback(true); },
    pause: function() { _pausePlayback(); },
    stop: function() { _stopPlayback(); },
    getData: function() { return state.getData(); },
    setData: function(data) { state.setData(data); _render(); },
    fitAll: _fitAll,
    destroy: function() {
      _pausePlayback();
      _removeContextMenu();
      _clearRubberBand();
      document.getElementById('vg-curve-styles')?.remove();
    },
  };
})();
`;
}

export { generateGraphEditorJS, GraphEditorState };


export function generateJS() {
  return generateGraphEditorJS();
}
