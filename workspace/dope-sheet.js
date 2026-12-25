// Dope Sheet — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateDopeSheetJS() {
  return `
// VENGIANCE Dope Sheet — Hierarchical keyframe editor
// Pure vanilla JS, zero dependencies, dark theme

(function () {
  'use strict';

  const TRACK_HEIGHT = 22;
  const SUB_TRACK_HEIGHT = 18;
  const HEADER_WIDTH = 180;
  const FRAME_WIDTH_BASE = 10;
  const DIAMOND_SIZE = 7;
  const PLAYHEAD_COLOR = '#ff3355';
  const COLORS = {
    position: '#44dd66',
    rotation: '#ee4444',
    scale: '#4488ff',
    other: '#eedd44',
  };
  const BG = {
    main: '#0d0d18',
    panel: '#13131f',
    border: '#252540',
    header: '#0f0f1c',
    trackEven: '#16162a',
    trackOdd: '#131325',
    hover: '#1c1c34',
    scrollThumb: '#3a3a55',
    selection: 'rgba(80,160,255,0.12)',
    selectionBorder: 'rgba(80,160,255,0.4)',
  };

  let container = null;
  let state = null;
  let dom = {};

  // ===================== STATE =====================

  function createDefaultState() {
    return {
      objects: [
        {
          name: 'Scene',
          expanded: true,
          children: [
            {
              name: 'Camera',
              expanded: true,
              tracks: [
                { id: 'cam_pos', label: 'Position', type: 'position', keyframes: [
                  { frame: 0, value: { x: 0, y: 5, z: 15 } },
                  { frame: 50, value: { x: -5, y: 4, z: 12 } },
                  { frame: 100, value: { x: 5, y: 6, z: 18 } },
                ]},
                { id: 'cam_rot', label: 'Rotation', type: 'rotation', keyframes: [
                  { frame: 0, value: { x: 0, y: 0, z: 0 } },
                  { frame: 100, value: { x: 0, y: 360, z: 0 } },
                ]},
              ],
            },
            {
              name: 'Cube',
              expanded: true,
              tracks: [
                { id: 'cube_pos', label: 'Position', type: 'position', keyframes: [
                  { frame: 0, value: { x: -3, y: 0, z: 0 } },
                  { frame: 30, value: { x: 0, y: 2, z: 0 } },
                  { frame: 60, value: { x: 3, y: 0, z: 0 } },
                  { frame: 100, value: { x: 0, y: 1, z: 0 } },
                ]},
                { id: 'cube_rot', label: 'Rotation', type: 'rotation', keyframes: [
                  { frame: 0, value: { x: 0, y: 0, z: 0 } },
                  { frame: 25, value: { x: 45, y: 90, z: 0 } },
                  { frame: 50, value: { x: 90, y: 180, z: 0 } },
                  { frame: 75, value: { x: 135, y: 270, z: 0 } },
                  { frame: 100, value: { x: 180, y: 360, z: 0 } },
                ]},
                { id: 'cube_scl', label: 'Scale', type: 'scale', keyframes: [
                  { frame: 0, value: { x: 1, y: 1, z: 1 } },
                  { frame: 50, value: { x: 1.5, y: 1.5, z: 1.5 } },
                  { frame: 100, value: { x: 1, y: 1, z: 1 } },
                ]},
              ],
            },
            {
              name: 'Light',
              expanded: false,
              tracks: [
                { id: 'light_int', label: 'Intensity', type: 'other', keyframes: [
                  { frame: 0, value: 1.0 },
                  { frame: 50, value: 0.5 },
                  { frame: 100, value: 1.2 },
                ]},
              ],
            },
          ],
        },
        {
          name: 'Particles',
          expanded: false,
          children: [
            {
              name: 'Emitter',
              expanded: false,
              tracks: [
                { id: 'emit_rate', label: 'Rate', type: 'other', keyframes: [
                  { frame: 20, value: 50 },
                  { frame: 80, value: 200 },
                ]},
              ],
            },
          ],
        },
      ],
      playhead: 0,
      duration: 120,
      fps: 60,
      zoom: 1,
      scrollX: 0,
      selectedKeyframes: [],
      clipboard: [],
    };
  }

  function getFlatTracks() {
    const out = [];
    function walk(children, depth) {
      for (const obj of children || []) {
        out.push({ type: 'object', obj, depth });
        if (obj.expanded && obj.tracks) {
          for (const track of obj.tracks) {
            out.push({ type: 'track', track, obj, depth: depth + 1 });
          }
        }
        if (obj.expanded && obj.children) {
          walk(obj.children, depth + 1);
        }
      }
    }
    walk(state.objects, 0);
    return out;
  }

  function getTrackCount() {
    let n = 0;
    function walk(children) {
      for (const obj of children || []) {
        n++;
        if (obj.expanded && obj.tracks) n += obj.tracks.length;
        if (obj.expanded && obj.children) walk(obj.children);
      }
    }
    walk(state.objects);
    return n;
  }

  function getTrackY(index) {
    let y = 0;
    let count = 0;
    function walk(children) {
      for (const obj of children || []) {
        if (count === index) return;
        y += TRACK_HEIGHT; count++;
        if (count === index) return;
        if (obj.expanded && obj.tracks) {
          for (const track of obj.tracks) {
            if (count === index) return;
            y += SUB_TRACK_HEIGHT; count++;
            if (count === index) return;
          }
        }
        if (obj.expanded && obj.children) walk(obj.children);
      }
    }
    walk(state.objects);
    return y;
  }

  function getTrackIndexFromY(clientY) {
    let y = 0;
    let index = 0;
    function walk(children) {
      for (const obj of children || []) {
        if (clientY >= y && clientY < y + TRACK_HEIGHT) return { index, type: 'object', obj, depth: index };
        y += TRACK_HEIGHT; index++;
        if (obj.expanded && obj.tracks) {
          for (const track of obj.tracks) {
            if (clientY >= y && clientY < y + SUB_TRACK_HEIGHT) return { index, type: 'track', track, obj, depth: index };
            y += SUB_TRACK_HEIGHT; index++;
          }
        }
        if (obj.expanded && obj.children) {
          const result = walk(obj.children);
          if (result) return result;
        }
      }
      return null;
    }
    return walk(state.objects);
  }

  function getKeyframeAt(frameX, clientY) {
    const hit = getTrackIndexFromY(clientY);
    if (!hit || hit.type !== 'track') return null;
    const track = hit.track;
    const fw = getFrameWidth();
    const tolerance = fw * 0.5;
    for (const kf of track.keyframes) {
      const kx = kf.frame * fw;
      if (Math.abs(kx - frameX) <= tolerance + DIAMOND_SIZE) return { track, keyframe: kf, trackId: track.id };
    }
    return null;
  }

  function findKeyframeById(id) {
    for (const obj of iterateObjects()) {
      if (obj.tracks) {
        for (const track of obj.tracks) {
          for (const kf of track.keyframes) {
            if (kf._id === id) return { track, keyframe: kf, obj };
          }
        }
      }
    }
    return null;
  }

  function iterateObjects() {
    const out = [];
    function walk(children) {
      for (const obj of children || []) {
        out.push(obj);
        if (obj.children) walk(obj.children);
      }
    }
    walk(state.objects);
    return out;
  }

  function iterateAllTracks() {
    const out = [];
    for (const obj of iterateObjects()) {
      if (obj.tracks) {
        for (const track of obj.tracks) {
          out.push({ track, obj });
        }
      }
    }
    return out;
  }

  let kfIdCounter = 0;
  function assignId(kf) {
    if (!kf._id) kf._id = 'kf_' + (++kfIdCounter);
    return kf._id;
  }

  function isSelected(kf) {
    return state.selectedKeyframes.indexOf(kf._id) !== -1;
  }

  function selectKeyframe(kf, add) {
    assignId(kf);
    if (!add) state.selectedKeyframes = [];
    const idx = state.selectedKeyframes.indexOf(kf._id);
    if (idx === -1) state.selectedKeyframes.push(kf._id);
  }

  function deselectAll() {
    state.selectedKeyframes = [];
  }

  // ===================== GEOM =====================

  function getFrameWidth() {
    return FRAME_WIDTH_BASE * state.zoom;
  }

  function frameToX(frame) {
    return frame * getFrameWidth();
  }

  function xToFrame(x) {
    return Math.round(x / getFrameWidth());
  }

  function getTotalWidth() {
    return Math.max(frameToX(state.duration + 1), dom.bodyWrapper ? dom.bodyWrapper.clientWidth : 800);
  }

  function getTotalHeight() {
    return getTrackCount() * SUB_TRACK_HEIGHT + iterateObjects().length * (TRACK_HEIGHT - SUB_TRACK_HEIGHT);
  }

  function getHeaderHeight() {
    let h = 0;
    function walk(children) {
      for (const obj of children || []) {
        h += TRACK_HEIGHT;
        if (obj.expanded && obj.tracks) h += obj.tracks.length * SUB_TRACK_HEIGHT;
        if (obj.expanded && obj.children) walk(obj.children);
      }
    }
    walk(state.objects);
    return h;
  }

  function formatTime(frame) {
    const sec = frame / state.fps;
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    const f = Math.floor(frame % state.fps);
    return String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') + '.' + String(f).padStart(2, '0');
  }

  function formatFrame(frame) {
    return String(frame);
  }

  // ===================== INJECT STYLES =====================

  function injectStyles() {
    if (document.getElementById('vg-dopesheet-styles')) return;
    const style = document.createElement('style');
    style.id = 'vg-dopesheet-styles';
    style.textContent = \`
      .vg-dopesheet {
        font-family: 'Segoe UI', system-ui, sans-serif;
        background: \${BG.main};
        color: #ccc;
        border: 1px solid \${BG.border};
        overflow: hidden;
        user-select: none;
        display: flex;
        flex-direction: column;
        height: 100%;
        min-height: 200px;
        font-size: 12px;
      }
      .vg-ds-toolbar {
        display: flex;
        align-items: center;
        gap: 3px;
        padding: 4px 8px;
        background: \${BG.header};
        border-bottom: 1px solid \${BG.border};
        flex-shrink: 0;
      }
      .vg-ds-toolbar button {
        background: transparent;
        border: 1px solid \${BG.border};
        color: #aaa;
        padding: 3px 9px;
        border-radius: 4px;
        cursor: pointer;
        font-size: 12px;
        transition: background 0.12s, border-color 0.12s;
      }
      .vg-ds-toolbar button:hover { background: \${BG.hover}; border-color: #5555aa; color: #ddd; }
      .vg-ds-toolbar .sep { width: 1px; height: 18px; background: \${BG.border}; margin: 0 4px; }
      .vg-ds-toolbar .ds-label { font-size: 11px; color: #666; margin-right: 4px; }
      .vg-ds-toolbar .ds-time {
        font-family: 'Courier New', monospace;
        font-size: 13px;
        color: #88ccff;
        background: \${BG.main};
        padding: 2px 8px;
        border-radius: 3px;
        border: 1px solid \${BG.border};
        min-width: 72px;
        text-align: center;
      }
      .vg-ds-main {
        display: flex;
        flex: 1;
        overflow: hidden;
      }
      .vg-ds-track-header {
        width: \${HEADER_WIDTH}px;
        min-width: \${HEADER_WIDTH}px;
        background: \${BG.header};
        border-right: 1px solid \${BG.border};
        overflow: hidden;
        flex-shrink: 0;
      }
      .vg-ds-track-header-inner {
        overflow-y: auto;
        overflow-x: hidden;
        height: 100%;
      }
      .vg-ds-track-header-inner::-webkit-scrollbar { width: 5px; }
      .vg-ds-track-header-inner::-webkit-scrollbar-track { background: \${BG.main}; }
      .vg-ds-track-header-inner::-webkit-scrollbar-thumb { background: \${BG.scrollThumb}; border-radius: 3px; }
      .vg-ds-body-wrapper {
        flex: 1;
        overflow: hidden;
        position: relative;
        display: flex;
        flex-direction: column;
      }
      .vg-ds-ruler {
        height: 26px;
        background: \${BG.header};
        border-bottom: 1px solid \${BG.border};
        position: relative;
        overflow: hidden;
        flex-shrink: 0;
        cursor: pointer;
      }
      .vg-ds-ruler canvas { position: absolute; top: 0; left: 0; }
      .vg-ds-body {
        flex: 1;
        overflow: auto;
        position: relative;
        cursor: crosshair;
      }
      .vg-ds-body::-webkit-scrollbar { width: 8px; height: 8px; }
      .vg-ds-body::-webkit-scrollbar-track { background: \${BG.main}; }
      .vg-ds-body::-webkit-scrollbar-thumb { background: \${BG.scrollThumb}; border-radius: 4px; }
      .vg-ds-body canvas { position: absolute; top: 0; left: 0; pointer-events: none; }
      .vg-ds-playhead {
        position: absolute;
        top: 0;
        width: 2px;
        background: \${PLAYHEAD_COLOR};
        pointer-events: none;
        z-index: 20;
        box-shadow: 0 0 8px rgba(255,51,85,0.5);
      }
      .vg-ds-playhead::before {
        content: '';
        position: absolute;
        top: -26px;
        left: -5px;
        width: 0; height: 0;
        border-left: 6px solid transparent;
        border-right: 6px solid transparent;
        border-top: 8px solid \${PLAYHEAD_COLOR};
      }
      .vg-ds-selection-rect {
        position: absolute;
        background: \${BG.selection};
        border: 1px solid \${BG.selectionBorder};
        pointer-events: none;
        z-index: 10;
        display: none;
      }
      .vg-ds-context-menu {
        position: fixed;
        background: #181830;
        border: 1px solid #444488;
        border-radius: 6px;
        padding: 4px 0;
        z-index: 999;
        min-width: 170px;
        box-shadow: 0 4px 20px rgba(0,0,0,0.6);
      }
      .vg-ds-context-menu .ctx-item {
        padding: 5px 14px;
        font-size: 12px;
        cursor: pointer;
        color: #ccc;
        display: flex;
        align-items: center;
        gap: 8px;
      }
      .vg-ds-context-menu .ctx-item:hover { background: rgba(80,160,255,0.12); color: #fff; }
      .vg-ds-context-menu .ctx-sep { height: 1px; background: \${BG.border}; margin: 3px 8px; }
      .vg-ds-context-menu .ctx-item .shortcut { color: #666; font-size: 10px; margin-left: auto; }
      .vg-ds-track-label {
        display: flex;
        align-items: center;
        padding: 0 8px;
        border-bottom: 1px solid \${BG.border};
        cursor: default;
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
        gap: 4px;
      }
      .vg-ds-track-label.obj-label { height: \${TRACK_HEIGHT}px; background: \${BG.header}; }
      .vg-ds-track-label.sub-label { height: \${SUB_TRACK_HEIGHT}px; background: transparent; padding-left: 16px; }
      .vg-ds-track-label.sub-label:hover { background: \${BG.hover}; }
      .vg-ds-track-label .collapse-icon {
        width: 14px; height: 14px; display: flex; align-items: center; justify-content: center;
        font-size: 8px; color: #888; cursor: pointer; flex-shrink: 0;
      }
      .vg-ds-track-label .collapse-icon:hover { color: #ccc; }
      .vg-ds-track-label .color-dot {
        width: 8px; height: 8px; border-radius: 50%; flex-shrink: 0;
      }
      .vg-ds-track-label .label-text {
        flex: 1; overflow: hidden; text-overflow: ellipsis; font-size: 11px;
      }
      .vg-ds-bottom-bar {
        display: flex;
        align-items: center;
        gap: 3px;
        padding: 3px 8px;
        background: \${BG.header};
        border-top: 1px solid \${BG.border};
        flex-shrink: 0;
        min-height: 26px;
      }
      .vg-ds-bottom-bar button {
        background: transparent;
        border: 1px solid \${BG.border};
        color: #999;
        padding: 2px 8px;
        border-radius: 3px;
        cursor: pointer;
        font-size: 11px;
        transition: background 0.12s;
      }
      .vg-ds-bottom-bar button:hover { background: \${BG.hover}; color: #ddd; }
      .vg-ds-bottom-bar .spacer { flex: 1; }
      .vg-ds-bottom-bar .zoom-info { font-size: 10px; color: #555; font-family: monospace; }
    \`;
    document.head.appendChild(style);
  }

  // ===================== BUILD LAYOUT =====================

  function buildLayout() {
    container.innerHTML = '';
    container.classList.add('vg-dopesheet');

    // Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'vg-ds-toolbar';
    toolbar.innerHTML = \`
      <span class="ds-label">Frame</span>
      <span class="ds-time" id="ds-time">00:00.00</span>
      <span class="sep"></span>
      <button id="ds-zoom-in" title="Zoom In (Ctrl++)">+</button>
      <button id="ds-zoom-out" title="Zoom Out (Ctrl+-)">−</button>
      <button id="ds-zoom-fit" title="Fit All">Fit</button>
      <span class="sep"></span>
      <button id="ds-add-kf" title="Add Keyframe (I)">+Key</button>
      <button id="ds-del-kf" title="Delete Keyframe (Delete)">−Key</button>
      <span class="sep"></span>
      <button id="ds-frame-all" title="Frame All">Frame All</button>
    \`;
    container.appendChild(toolbar);

    // Main area
    const main = document.createElement('div');
    main.className = 'vg-ds-main';

    const trackHeader = document.createElement('div');
    trackHeader.className = 'vg-ds-track-header';
    const trackHeaderInner = document.createElement('div');
    trackHeaderInner.className = 'vg-ds-track-header-inner';
    trackHeaderInner.id = 'ds-track-header';
    trackHeader.appendChild(trackHeaderInner);
    main.appendChild(trackHeader);

    const bodyWrapper = document.createElement('div');
    bodyWrapper.className = 'vg-ds-body-wrapper';
    bodyWrapper.id = 'ds-body-wrapper';

    const ruler = document.createElement('div');
    ruler.className = 'vg-ds-ruler';
    ruler.id = 'ds-ruler';
    const rulerCanvas = document.createElement('canvas');
    rulerCanvas.id = 'ds-ruler-canvas';
    ruler.appendChild(rulerCanvas);
    bodyWrapper.appendChild(ruler);

    const body = document.createElement('div');
    body.className = 'vg-ds-body';
    body.id = 'ds-body';
    const mainCanvas = document.createElement('canvas');
    mainCanvas.id = 'ds-main-canvas';
    body.appendChild(mainCanvas);

    const playhead = document.createElement('div');
    playhead.className = 'vg-ds-playhead';
    playhead.id = 'ds-playhead';
    body.appendChild(playhead);

    const selRect = document.createElement('div');
    selRect.className = 'vg-ds-selection-rect';
    selRect.id = 'ds-sel-rect';
    body.appendChild(selRect);

    bodyWrapper.appendChild(body);
    main.appendChild(bodyWrapper);
    container.appendChild(main);

    // Bottom bar
    const bottom = document.createElement('div');
    bottom.className = 'vg-ds-bottom-bar';
    bottom.id = 'ds-bottom';
    bottom.innerHTML = \`
      <button id="ds-bottom-add">Add Keyframe</button>
      <button id="ds-bottom-del">Delete Keyframe</button>
      <div class="spacer"></div>
      <button id="ds-bottom-frame-all">Frame All</button>
      <button id="ds-bottom-zoom-in">Zoom In</button>
      <button id="ds-bottom-zoom-out">Zoom Out</button>
      <span class="zoom-info" id="ds-zoom-info">100%</span>
    \`;
    container.appendChild(bottom);

    dom.toolbar = toolbar;
    dom.trackHeader = trackHeader;
    dom.trackHeaderInner = trackHeaderInner;
    dom.bodyWrapper = bodyWrapper;
    dom.ruler = ruler;
    dom.rulerCanvas = rulerCanvas;
    dom.body = body;
    dom.mainCanvas = mainCanvas;
    dom.playhead = playhead;
    dom.selRect = selRect;
    dom.bottom = bottom;
  }

  // ===================== RENDER =====================

  function render() {
    renderTrackHeaders();
    renderRuler();
    renderBody();
    updatePlayhead();
    updateTimeDisplay();
  }

  function renderTrackHeaders() {
    const el = dom.trackHeaderInner;
    let html = '';
    function walk(children, depth) {
      for (const obj of children || []) {
        const pad = depth * 12;
        html += \`<div class="vg-ds-track-label obj-label" data-obj-name="\${obj.name}" style="padding-left:\${4 + pad}px">
          <span class="collapse-icon" data-action="toggle">\${obj.expanded ? '▼' : '▶'}</span>
          <span class="label-text" style="color:#88aacc;font-weight:600">\${obj.name}</span>
        </div>\`;
        if (obj.expanded && obj.tracks) {
          for (const track of obj.tracks) {
            const color = COLORS[track.type] || COLORS.other;
            html += \`<div class="vg-ds-track-label sub-label" data-track-id="\${track.id}">
              <span class="color-dot" style="background:\${color}"></span>
              <span class="label-text">\${track.label}</span>
            </div>\`;
          }
        }
        if (obj.expanded && obj.children) {
          walk(obj.children, depth + 1);
        }
      }
    }
    walk(state.objects, 0);
    el.innerHTML = html;
    el.style.height = getHeaderHeight() + 'px';

    // Bind collapse toggles
    el.querySelectorAll('[data-action="toggle"]').forEach((icon, idx) => {
      icon.addEventListener('click', function (e) {
        e.stopPropagation();
        // Find which object this corresponds to by nth matching obj-label
        const labels = el.querySelectorAll('.obj-label');
        let objIdx = 0;
        let found = false;
        function walkFind(children) {
          for (const obj of children || []) {
            if (labels[objIdx] === this.closest('.obj-label')) { toggleExpand(obj); found = true; return; }
            objIdx++;
            if (obj.children) walkFind(obj.children);
            if (found) return;
          }
        }
        const self = this;
        let oi = 0;
        (function walk2(children) {
          for (const obj of children || []) {
            if (labels[oi] === self.closest('.obj-label')) { toggleExpand(obj); return; }
            oi++;
            if (obj.children) walk2(obj.children);
          }
        })(state.objects);
      });
    });
  }

  function toggleExpand(obj) {
    obj.expanded = !obj.expanded;
    render();
  }

  function renderRuler() {
    const canvas = dom.rulerCanvas;
    const totalW = getTotalWidth();
    const parentW = dom.bodyWrapper.clientWidth || 800;
    const w = Math.max(totalW, parentW);
    canvas.width = w * devicePixelRatio;
    canvas.height = 26 * devicePixelRatio;
    canvas.style.width = w + 'px';
    canvas.style.height = '26px';
    const ctx = canvas.getContext('2d');
    ctx.scale(devicePixelRatio, devicePixelRatio);
    ctx.clearRect(0, 0, w, 26);

    const fw = getFrameWidth();
    const step = fw >= 20 ? 1 : fw >= 8 ? 5 : fw >= 3 ? 10 : fw >= 1 ? 25 : 50;

    ctx.font = '10px monospace';
    ctx.fillStyle = '#8888aa';

    for (let f = 0; f <= state.duration; f++) {
      const x = frameToX(f);
      if (f % step === 0) {
        ctx.fillStyle = '#555577';
        ctx.fillRect(x, 18, 1, 8);
        ctx.fillStyle = '#8888aa';
        ctx.fillText(formatFrame(f), x + 3, 13);
      } else if (fw >= 6) {
        ctx.fillStyle = '#444466';
        ctx.fillRect(x, 22, 1, 4);
      }
    }
  }

  function renderBody() {
    const canvas = dom.mainCanvas;
    const totalW = getTotalWidth();
    const totalH = getTotalHeight();
    const parentW = dom.bodyWrapper ? dom.bodyWrapper.clientWidth : 800;

    canvas.width = Math.max(totalW, parentW) * devicePixelRatio;
    canvas.height = Math.max(totalH, 1) * devicePixelRatio;
    canvas.style.width = Math.max(totalW, parentW) + 'px';
    canvas.style.height = Math.max(totalH, 1) + 'px';

    const ctx = canvas.getContext('2d');
    ctx.scale(devicePixelRatio, devicePixelRatio);
    const w = Math.max(totalW, parentW);
    const h = Math.max(totalH, 1);
    ctx.clearRect(0, 0, w, h);

    let y = 0;
    let row = 0;

    function walk(children) {
      for (const obj of children || []) {
        // Object header row
        const bgColor = row % 2 === 0 ? BG.trackEven : BG.trackOdd;
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, y, w, TRACK_HEIGHT);
        ctx.fillStyle = BG.border;
        ctx.fillRect(0, y + TRACK_HEIGHT - 1, w, 1);
        y += TRACK_HEIGHT;
        row++;

        if (obj.expanded && obj.tracks) {
          for (const track of obj.tracks) {
            const tBg = row % 2 === 0 ? BG.trackEven : BG.trackOdd;
            ctx.fillStyle = tBg;
            ctx.fillRect(0, y, w, SUB_TRACK_HEIGHT);
            ctx.fillStyle = BG.border;
            ctx.fillRect(0, y + SUB_TRACK_HEIGHT - 1, w, 1);
            // Grid lines
            ctx.fillStyle = 'rgba(255,255,255,0.02)';
            const fw = getFrameWidth();
            const gStep = fw >= 10 ? 5 : fw >= 3 ? 10 : 25;
            for (let f = 0; f <= state.duration; f += gStep) {
              const gx = frameToX(f);
              ctx.fillRect(gx, y, 1, SUB_TRACK_HEIGHT);
            }
            // Draw keyframes
            const color = COLORS[track.type] || COLORS.other;
            for (const kf of track.keyframes) {
              const kx = frameToX(kf.frame);
              const sel = isSelected(kf);
              drawDiamond(ctx, kx, y + SUB_TRACK_HEIGHT / 2, color, sel);
            }
            y += SUB_TRACK_HEIGHT;
            row++;
          }
        }

        if (obj.expanded && obj.children) {
          walk(obj.children);
        }
      }
    }
    walk(state.objects);

    // Fill remaining
    if (y < h) {
      ctx.fillStyle = BG.main;
      ctx.fillRect(0, y, w, h - y);
    }
  }

  function drawDiamond(ctx, cx, cy, color, selected) {
    const s = DIAMOND_SIZE;
    ctx.save();
    if (selected) {
      ctx.shadowColor = '#88ccff';
      ctx.shadowBlur = 10;
    }
    ctx.fillStyle = selected ? '#88ccff' : color;
    ctx.strokeStyle = selected ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = selected ? 1.5 : 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy);
    ctx.lineTo(cx, cy + s);
    ctx.lineTo(cx - s, cy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function updatePlayhead() {
    const x = frameToX(state.playhead);
    dom.playhead.style.left = x + 'px';
    dom.playhead.style.height = Math.max(getTotalHeight(), 1) + 'px';
  }

  function updateTimeDisplay() {
    const el = document.getElementById('ds-time');
    if (el) el.textContent = formatTime(state.playhead);
    const zi = document.getElementById('ds-zoom-info');
    if (zi) zi.textContent = Math.round(state.zoom * 100) + '%';
  }

  // ===================== EVENTS =====================

  function bindEvents() {
    // Toolbar
    document.getElementById('ds-zoom-in').addEventListener('click', function () { state.zoom = Math.min(8, state.zoom * 1.4); render(); syncScroll(); });
    document.getElementById('ds-zoom-out').addEventListener('click', function () { state.zoom = Math.max(0.1, state.zoom / 1.4); render(); syncScroll(); });
    document.getElementById('ds-zoom-fit').addEventListener('click', zoomFit);
    document.getElementById('ds-add-kf').addEventListener('click', function () { insertKeyframeAtPlayhead(); });
    document.getElementById('ds-del-kf').addEventListener('click', deleteSelected);
    document.getElementById('ds-frame-all').addEventListener('click', zoomFit);

    // Bottom bar
    document.getElementById('ds-bottom-add').addEventListener('click', function () { insertKeyframeAtPlayhead(); });
    document.getElementById('ds-bottom-del').addEventListener('click', deleteSelected);
    document.getElementById('ds-bottom-frame-all').addEventListener('click', zoomFit);
    document.getElementById('ds-bottom-zoom-in').addEventListener('click', function () { state.zoom = Math.min(8, state.zoom * 1.4); render(); syncScroll(); });
    document.getElementById('ds-bottom-zoom-out').addEventListener('click', function () { state.zoom = Math.max(0.1, state.zoom / 1.4); render(); syncScroll(); });

    // Ruler — click/drag playhead
    dom.ruler.addEventListener('mousedown', onRulerMouseDown);

    // Body — keyframe interaction
    dom.body.addEventListener('mousedown', onBodyMouseDown);
    dom.body.addEventListener('dblclick', onBodyDoubleClick);
    dom.body.addEventListener('contextmenu', onBodyContextMenu);
    dom.body.addEventListener('wheel', onBodyWheel, { passive: false });

    // Middle mouse pan on body wrapper
    dom.bodyWrapper.addEventListener('mousedown', function (e) {
      if (e.button === 1) { e.preventDefault(); startPan(e); }
    });

    // Global keyboard
    document.addEventListener('keydown', onKeyDown);

    // Sync scroll between header and body
    dom.body.addEventListener('scroll', syncScroll);

    // Window resize
    window.addEventListener('resize', function () { render(); });
  }

  function syncScroll() {
    dom.trackHeaderInner.scrollTop = dom.body.scrollTop;
  }

  // ===================== RULER =====================

  function onRulerMouseDown(e) {
    if (e.button !== 0) return;
    const rect = dom.ruler.getBoundingClientRect();
    const scrollLeft = dom.body.scrollLeft;
    const x = e.clientX - rect.left + scrollLeft;
    const frame = Math.max(0, Math.min(state.duration, xToFrame(x)));
    state.playhead = frame;
    updatePlayhead();
    updateTimeDisplay();

    const onMove = function (ev) {
      const mx = ev.clientX - rect.left + dom.body.scrollLeft;
      state.playhead = Math.max(0, Math.min(state.duration, xToFrame(mx)));
      updatePlayhead();
      updateTimeDisplay();
    };
    const onUp = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  // ===================== BODY MOUSE =====================

  function onBodyMouseDown(e) {
    if (e.button !== 0) return;

    const rect = dom.body.getBoundingClientRect();
    const x = e.clientX - rect.left + dom.body.scrollLeft;
    const y = e.clientY - rect.top + dom.body.scrollTop;
    const frame = xToFrame(x);
    const hit = getKeyframeAt(x, y);

    if (hit) {
      // Clicked a keyframe
      if (e.ctrlKey || e.metaKey) {
        // Ctrl+drag = copy
        selectKeyframe(hit.keyframe, true);
        render();
        startDragKeyframes(e, true);
        return;
      }
      if (e.shiftKey) {
        selectKeyframe(hit.keyframe, true);
        render();
        return;
      }
      if (!isSelected(hit.keyframe)) {
        deselectAll();
        selectKeyframe(hit.keyframe, false);
        render();
      }
      startDragKeyframes(e, false);
      return;
    }

    // Clicked empty space
    deselectAll();
    state.playhead = Math.max(0, Math.min(state.duration, frame));
    updatePlayhead();
    updateTimeDisplay();
    render();

    // Start box selection
    startBoxSelect(e);
  }

  function onBodyDoubleClick(e) {
    const rect = dom.body.getBoundingClientRect();
    const x = e.clientX - rect.left + dom.body.scrollLeft;
    const y = e.clientY - rect.top + dom.body.scrollTop;
    const frame = Math.max(0, Math.min(state.duration, xToFrame(x)));
    const hit = getTrackIndexFromY(y);

    if (hit && hit.type === 'track') {
      const track = hit.track;
      // Check if we clicked near an existing keyframe
      const fw = getFrameWidth();
      const existing = track.keyframes.find(function (k) { return Math.abs(k.frame - frame) <= 1; });
      if (!existing) {
        track.keyframes.push({ frame: frame, value: 0, _id: 'kf_' + (++kfIdCounter) });
        track.keyframes.sort(function (a, b) { return a.frame - b.frame; });
        render();
      }
    }
  }

  function onBodyContextMenu(e) {
    e.preventDefault();
    removeContextMenu();

    const rect = dom.body.getBoundingClientRect();
    const x = e.clientX - rect.left + dom.body.scrollLeft;
    const y = e.clientY - rect.top + dom.body.scrollTop;
    const frame = xToFrame(x);
    const hit = getKeyframeAt(x, y);

    const menu = document.createElement('div');
    menu.className = 'vg-ds-context-menu';
    menu.style.left = e.clientX + 'px';
    menu.style.top = e.clientY + 'px';

    if (hit) {
      addCtxItem(menu, 'Copy Keyframe', 'Ctrl+C', function () {
        selectKeyframe(hit.keyframe, false);
        copySelected();
        removeContextMenu();
      });
      addCtxItem(menu, 'Delete Keyframe', 'Del', function () {
        hit.track.keyframes = hit.track.keyframes.filter(function (k) { return k._id !== hit.keyframe._id; });
        state.selectedKeyframes = [];
        removeContextMenu();
        render();
      });
      addCtxItem(menu, 'Select All in Track', '', function () {
        for (const kf of hit.track.keyframes) { selectKeyframe(kf, true); }
        removeContextMenu();
        render();
      });
    } else {
      const trackHit = getTrackIndexFromY(y);
      if (trackHit && trackHit.type === 'track') {
        addCtxItem(menu, 'Insert Keyframe', 'I', function () {
          trackHit.track.keyframes.push({ frame: Math.max(0, Math.min(state.duration, frame)), value: 0, _id: 'kf_' + (++kfIdCounter) });
          trackHit.track.keyframes.sort(function (a, b) { return a.frame - b.frame; });
          removeContextMenu();
          render();
        });
      }
      addCtxItem(menu, 'Paste Keyframes', 'Ctrl+V', function () {
        pasteKeyframes(frame);
        removeContextMenu();
        render();
      });
    }

    const sep = document.createElement('div');
    sep.className = 'ctx-sep';
    menu.appendChild(sep);

    addCtxItem(menu, 'Frame All', '', function () { zoomFit(); removeContextMenu(); });

    document.body.appendChild(menu);
    setTimeout(function () {
      document.addEventListener('click', removeContextMenu, { once: true });
    }, 0);
  }

  function addCtxItem(menu, label, shortcut, action) {
    const item = document.createElement('div');
    item.className = 'ctx-item';
    item.innerHTML = label + (shortcut ? ' <span class="shortcut">' + shortcut + '</span>' : '');
    item.addEventListener('click', action);
    menu.appendChild(item);
  }

  function removeContextMenu() {
    document.querySelectorAll('.vg-ds-context-menu').forEach(function (m) { m.remove(); });
  }

  // ===================== DRAG KEYFRAMES =====================

  function startDragKeyframes(e, copyMode) {
    const startMouseX = e.clientX;
    const startScrollLeft = dom.body.scrollLeft;
    const rect = dom.body.getBoundingClientRect();
    // Store original frames
    const dragOrigins = [];
    for (const id of state.selectedKeyframes) {
      const found = findKeyframeById(id);
      if (found) dragOrigins.push({ track: found.track, keyframe: found.keyframe, origFrame: found.keyframe.frame });
    }
    if (dragOrigins.length === 0) return;

    let moved = false;

    const onMove = function (ev) {
      const dx = ev.clientX - startMouseX;
      const dFrame = Math.round(dx / getFrameWidth());
      for (const item of dragOrigins) {
        item.keyframe.frame = Math.max(0, Math.min(state.duration, item.origFrame + dFrame));
      }
      // Sort affected tracks
      const sortedTracks = {};
      for (const item of dragOrigins) {
        if (!sortedTracks[item.track.id]) sortedTracks[item.track.id] = item.track;
      }
      for (const tid in sortedTracks) {
        sortedTracks[tid].keyframes.sort(function (a, b) { return a.frame - b.frame; });
      }
      moved = true;
      renderBody();
      updatePlayhead();
    };

    const onUp = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      if (!moved) {
        // Just a click — deselect others if no modifier
      }
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  // ===================== BOX SELECT =====================

  function startBoxSelect(e) {
    const rect = dom.body.getBoundingClientRect();
    const startX = e.clientX - rect.left + dom.body.scrollLeft;
    const startY = e.clientY - rect.top + dom.body.scrollTop;
    const selEl = dom.selRect;

    const onMove = function (ev) {
      const curX = ev.clientX - rect.left + dom.body.scrollLeft;
      const curY = ev.clientY - rect.top + dom.body.scrollTop;
      const left = Math.min(startX, curX);
      const top = Math.min(startY, curY);
      const w = Math.abs(curX - startX);
      const h = Math.abs(curY - startY);
      selEl.style.display = 'block';
      selEl.style.left = left + 'px';
      selEl.style.top = top + 'px';
      selEl.style.width = w + 'px';
      selEl.style.height = h + 'px';

      // Select keyframes in rect
      deselectAll();
      const fw = getFrameWidth();
      const allTracks = iterateAllTracks();
      for (const { track } of allTracks) {
        for (const kf of track.keyframes) {
          const kx = kf.frame * fw;
          const ky = getTrackYForTrackId(track.id);
          if (ky !== null) {
            assignId(kf);
            if (kx + DIAMOND_SIZE >= left && kx - DIAMOND_SIZE <= left + w &&
                ky + DIAMOND_SIZE >= top && ky - DIAMOND_SIZE <= top + h) {
              state.selectedKeyframes.push(kf._id);
            }
          }
        }
      }
      renderBody();
    };

    const onUp = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
      selEl.style.display = 'none';
    };

    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  function getTrackYForTrackId(trackId) {
    let y = 0;
    let found = false;
    function walk(children) {
      for (const obj of children || []) {
        y += TRACK_HEIGHT;
        if (obj.expanded && obj.tracks) {
          for (const track of obj.tracks) {
            if (track.id === trackId) { found = true; return; }
            y += SUB_TRACK_HEIGHT;
          }
        }
        if (found) return;
        if (obj.expanded && obj.children) walk(obj.children);
        if (found) return;
      }
    }
    walk(state.objects);
    return found ? y - SUB_TRACK_HEIGHT : null;
  }

  // ===================== PANNING =====================

  function startPan(e) {
    const startX = e.clientX;
    const startY = e.clientY;
    const startScrollLeft = dom.body.scrollLeft;
    const startScrollTop = dom.body.scrollTop;

    const onMove = function (ev) {
      dom.body.scrollLeft = startScrollLeft - (ev.clientX - startX);
      dom.body.scrollTop = startScrollTop - (ev.clientY - startY);
      syncScroll();
    };
    const onUp = function () {
      document.removeEventListener('mousemove', onMove);
      document.removeEventListener('mouseup', onUp);
    };
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
  }

  // ===================== WHEEL ZOOM =====================

  function onBodyWheel(e) {
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
      state.zoom = Math.max(0.1, Math.min(8, state.zoom * zoomFactor));
      render();
      syncScroll();
    }
  }

  // ===================== KEYBOARD =====================

  function onKeyDown(e) {
    if (!container || !container.contains(document.activeElement) && document.activeElement !== document.body) return;

    switch (e.key) {
      case 'Delete':
      case 'Backspace':
        e.preventDefault();
        deleteSelected();
        break;
      case 'i':
      case 'I':
        if (!e.ctrlKey && !e.metaKey) {
          e.preventDefault();
          insertKeyframeAtPlayhead();
        }
        break;
      case 'c':
      case 'C':
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); copySelected(); }
        break;
      case 'v':
      case 'V':
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); pasteKeyframes(state.playhead); render(); }
        break;
      case 'a':
      case 'A':
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); selectAllKeyframes(); render(); }
        break;
      case 'ArrowLeft':
        e.preventDefault();
        state.playhead = Math.max(0, state.playhead - 1);
        updatePlayhead();
        updateTimeDisplay();
        break;
      case 'ArrowRight':
        e.preventDefault();
        state.playhead = Math.min(state.duration, state.playhead + 1);
        updatePlayhead();
        updateTimeDisplay();
        break;
      case 'Home':
        e.preventDefault();
        state.playhead = 0;
        updatePlayhead();
        updateTimeDisplay();
        break;
      case 'End':
        e.preventDefault();
        state.playhead = state.duration;
        updatePlayhead();
        updateTimeDisplay();
        break;
      case 'Escape':
        deselectAll();
        render();
        break;
    }
  }

  // ===================== OPERATIONS =====================

  function deleteSelected() {
    const ids = state.selectedKeyframes.slice();
    for (const id of ids) {
      const found = findKeyframeById(id);
      if (found) {
        found.track.keyframes = found.track.keyframes.filter(function (k) { return k._id !== id; });
      }
    }
    state.selectedKeyframes = [];
    render();
  }

  function insertKeyframeAtPlayhead() {
    const frame = state.playhead;
    // Add to all expanded tracks
    let added = 0;
    for (const obj of iterateObjects()) {
      if (obj.expanded && obj.tracks) {
        for (const track of obj.tracks) {
          const exists = track.keyframes.some(function (k) { return k.frame === frame; });
          if (!exists) {
            track.keyframes.push({ frame: frame, value: 0, _id: 'kf_' + (++kfIdCounter) });
            track.keyframes.sort(function (a, b) { return a.frame - b.frame; });
            added++;
          }
        }
      }
    }
    if (added > 0) render();
  }

  function copySelected() {
    state.clipboard = [];
    for (const id of state.selectedKeyframes) {
      const found = findKeyframeById(id);
      if (found) {
        state.clipboard.push({
          trackId: found.track.id,
          frame: found.keyframe.frame,
          value: JSON.parse(JSON.stringify(found.keyframe.value)),
        });
      }
    }
  }

  function pasteKeyframes(targetFrame) {
    const offset = targetFrame || state.playhead;
    for (const item of state.clipboard) {
      const allTracks = iterateAllTracks();
      for (const { track } of allTracks) {
        if (track.id === item.trackId) {
          const newKf = { frame: offset, value: JSON.parse(JSON.stringify(item.value)), _id: 'kf_' + (++kfIdCounter) };
          track.keyframes.push(newKf);
          track.keyframes.sort(function (a, b) { return a.frame - b.frame; });
        }
      }
    }
    render();
  }

  function selectAllKeyframes() {
    for (const obj of iterateObjects()) {
      if (obj.tracks) {
        for (const track of obj.tracks) {
          for (const kf of track.keyframes) {
            selectKeyframe(kf, true);
          }
        }
      }
    }
  }

  function zoomFit() {
    const bodyW = dom.bodyWrapper ? dom.bodyWrapper.clientWidth : 800;
    state.zoom = Math.max(0.1, bodyW / ((state.duration + 1) * FRAME_WIDTH_BASE));
    render();
    syncScroll();
  }

  // ===================== EXPORT / IMPORT =====================

  function exportData() {
    return JSON.stringify({
      version: 1,
      objects: state.objects,
      playhead: state.playhead,
      duration: state.duration,
      fps: state.fps,
      zoom: state.zoom,
    }, null, 2);
  }

  function importData(jsonStr) {
    try {
      const data = JSON.parse(jsonStr);
      if (data.objects) state.objects = data.objects;
      if (typeof data.playhead === 'number') state.playhead = data.playhead;
      if (typeof data.duration === 'number') state.duration = data.duration;
      if (typeof data.fps === 'number') state.fps = data.fps;
      if (typeof data.zoom === 'number') state.zoom = data.zoom;
      // Re-assign IDs
      kfIdCounter = 0;
      state.selectedKeyframes = [];
      for (const obj of iterateObjects()) {
        if (obj.tracks) {
          for (const track of obj.tracks) {
            for (const kf of track.keyframes) {
              assignId(kf);
            }
          }
        }
      }
      render();
      return true;
    } catch (e) {
      return false;
    }
  }

  // ===================== INIT =====================

  function init(containerEl) {
    container = containerEl;
    state = createDefaultState();

    // Assign initial IDs
    kfIdCounter = 0;
    for (const obj of iterateObjects()) {
      if (obj.tracks) {
        for (const track of obj.tracks) {
          for (const kf of track.keyframes) {
            assignId(kf);
          }
        }
      }
    }

    injectStyles();
    buildLayout();
    bindEvents();
    render();
    syncScroll();

    // Allow tabindex for keyboard
    container.tabIndex = -1;
    container.focus();
  }

  function destroy() {
    removeContextMenu();
    const style = document.getElementById('vg-dopesheet-styles');
    if (style) style.remove();
    if (container) container.innerHTML = '';
  }

  // ===================== PUBLIC API =====================

  window.VENGIANCE_DopeSheet = {
    init: init,
    destroy: destroy,
    getState: function () { return state; },
    setState: function (s) { state = s; render(); },
    setPlayhead: function (f) { state.playhead = Math.max(0, Math.min(state.duration, f)); updatePlayhead(); updateTimeDisplay(); },
    setDuration: function (d) { state.duration = Math.max(1, d); render(); },
    setZoom: function (z) { state.zoom = Math.max(0.1, Math.min(8, z)); render(); },
    addObject: function (parentName, objDef) {
      if (!parentName) { state.objects.push(objDef); render(); return; }
      for (const obj of iterateObjects()) {
        if (obj.name === parentName) {
          if (!obj.children) obj.children = [];
          obj.children.push(objDef);
          render();
          return;
        }
      }
    },
    addTrack: function (objName, trackDef) {
      for (const obj of iterateObjects()) {
        if (obj.name === objName) {
          if (!obj.tracks) obj.tracks = [];
          obj.tracks.push(trackDef);
          render();
          return;
        }
      }
    },
    addKeyframe: function (trackId, frame, value) {
      for (const { track } of iterateAllTracks()) {
        if (track.id === trackId) {
          track.keyframes.push({ frame: frame, value: value !== undefined ? value : 0, _id: 'kf_' + (++kfIdCounter) });
          track.keyframes.sort(function (a, b) { return a.frame - b.frame; });
          render();
          return;
        }
      }
    },
    removeKeyframe: function (trackId, frame) {
      for (const { track } of iterateAllTracks()) {
        if (track.id === trackId) {
          track.keyframes = track.keyframes.filter(function (k) { return k.frame !== frame; });
          render();
          return;
        }
      }
    },
    exportData: exportData,
    importData: importData,
    render: render,
  };

})();
`;
}

export { generateDopeSheetJS };
export function generateJS() { return generateDopeSheetJS(); }
