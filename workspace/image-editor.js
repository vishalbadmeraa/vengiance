// Image Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateImageEditorJS() {
  return `
/* VENGIANCE Image/Texture Editor — Pure Vanilla JS, Canvas 2D, Dark Theme */
(function () {
  const VERSION = '1.0.0';
  const MAX_HISTORY = 50;
  const MIN_ZOOM = 0.1;
  const MAX_ZOOM = 32;
  const BLEND_MODES = [
    'normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
    'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
    'exclusion', 'hue', 'saturation', 'color', 'luminosity'
  ];

  let instance = null;

  class Layer {
    constructor(width, height, name, index) {
      this.canvas = document.createElement('canvas');
      this.canvas.width = width;
      this.canvas.height = height;
      this.ctx = this.canvas.getContext('2d');
      this.ctx.fillStyle = '#00000000';
      this.ctx.fillRect(0, 0, width, height);
      this.name = name || \`Layer \${index + 1}\`;
      this.index = index;
      this.opacity = 1;
      this.visible = true;
      this.locked = false;
      this.blendMode = 'normal';
      this.selected = false;
    }
    get width() { return this.canvas.width; }
    get height() { return this.canvas.height; }
    resize(w, h) {
      const tmp = document.createElement('canvas');
      tmp.width = w; tmp.height = h;
      const tc = tmp.getContext('2d');
      tc.drawImage(this.canvas, 0, 0);
      this.canvas.width = w; this.canvas.height = h;
      this.ctx.drawImage(tmp, 0, 0);
    }
    clone() {
      const l = new Layer(this.width, this.height, this.name + ' copy', this.index);
      l.canvas.width = this.canvas.width;
      l.canvas.height = this.canvas.height;
      l.ctx.drawImage(this.canvas, 0, 0);
      l.opacity = this.opacity;
      l.visible = this.visible;
      l.locked = this.locked;
      l.blendMode = this.blendMode;
      return l;
    }
  }

  class HistoryEntry {
    constructor(layers, thumbnail, label) {
      this.layers = layers.map(l => {
        const copy = new Layer(l.width, l.height, l.name, l.index);
        copy.ctx.drawImage(l.canvas, 0, 0);
        copy.opacity = l.opacity;
        copy.visible = l.visible;
        copy.locked = l.locked;
        copy.blendMode = l.blendMode;
        return copy;
      });
      this.thumbnail = thumbnail;
      this.label = label || 'Step';
    }
  }

  class VENGIANCE_ImageEditor {
    constructor() {
      if (instance) return instance;
      this.container = null;
      this.dom = {};
      this.imageData = null;
      this.width = 1024;
      this.height = 768;
      this.layers = [];
      this.activeLayerIndex = 0;
      this.history = [];
      this.historyIndex = -1;
      this.zoom = 1;
      this.panX = 0;
      this.panY = 0;
      this.activeTool = 'brush';
      this.activeFilter = null;
      this.activeAdjustment = null;
      this.brushSize = 20;
      this.brushHardness = 80;
      this.brushOpacity = 100;
      this.brushFlow = 100;
      this.brushRoundness = 100;
      this.brushAngle = 0;
      this.brushSpacing = 10;
      this.foreColor = '#ff0000';
      this.backColor = '#ffffff';
      this.recentColors = ['#ff0000', '#00ff00', '#0000ff', '#ffffff', '#000000', '#ffff00', '#ff00ff', '#00ffff'];
      this.isDrawing = false;
      this.lastX = 0;
      this.lastY = 0;
      this.selection = null;
      this.selectionType = null;
      this.transformMode = null;
      this.transformStart = null;
      this.cloneSource = null;
      this.guides = [];
      this.draggingGuide = null;
      this.exportQuality = 0.92;
      this.rulerSize = 24;
      this.pixelsPerUnit = 1;
      this.eyedropperActive = false;
      this.brushPreview = null;
      instance = this;
    }

    init(container) {
      if (typeof container === 'string') container = document.querySelector(container);
      if (!container) throw new Error('Container element required');
      this.container = container;
      container.style.position = 'relative';
      container.style.overflow = 'hidden';
      container.style.background = '#1a1a2e';
      container.style.color = '#e0e0e0';
      container.style.fontFamily = "'Segoe UI', system-ui, sans-serif";
      container.style.fontSize = '12px';
      this._buildUI();
      this._initCanvas();
      this._initEvents();
      this._createDefaultLayer();
      this._saveHistory('Initial state');
      this._updateUI();
      return this;
    }

    _updateUI() {
      if (this.dom.toolBtns) {
        this.dom.toolBtns.forEach(b => { b.style.background = b.dataset.tool === this.activeTool ? '#0f3460' : '#1a1a2e'; });
      }
      if (this.dom.foreColor) this.dom.foreColor.style.background = this.foreColor;
      if (this.dom.backColor) this.dom.backColor.style.background = this.backColor;
    }

    _buildUI() {
      const c = this.container;
      c.innerHTML = \`
        <div style="display:flex;flex-direction:column;height:100%;background:#1a1a2e;">
          <div style="display:flex;background:#16213e;border-bottom:1px solid #0f3460;padding:4px 8px;gap:4px;flex-wrap:wrap;min-height:32px;align-items:center;" class="ve-toolbar">
            <div class="ve-tool-group" style="display:flex;gap:2px;">
              \${['brush','eraser','fill','gradient','clone','blur','sharpen','smudge'].map(t =>
                \`<button class="ve-tool-btn" data-tool="\${t}" title="\${t.charAt(0).toUpperCase()+t.slice(1)}" style="width:28px;height:28px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;font-size:11px;">\${
                  {brush:'✏',eraser:'⌫',fill:'⬜',gradient:'▦',clone:'◎',blur:'🌫',sharpen:'△',smudge:'≈'}[t]
                }</button>\`
              ).join('')}
            </div>
            <div class="ve-tool-group" style="display:flex;gap:2px;margin-left:8px;">
              \${['rect-select','ellipse-select','lasso','magic-wand'].map(t =>
                \`<button class="ve-tool-btn ve-select-btn" data-tool="\${t}" title="\${t.replace('-',' ').replace(/(^\w|\s\w)/g,m=>m.toUpperCase())}" style="width:28px;height:28px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;font-size:11px;">\${
                  {rect:'▭',ellipse:'⬭',lasso:'⬡',magic:'✦'}[t.split('-')[0]]
                }</button>\`
              ).join('')}
            </div>
            <div class="ve-tool-group" style="display:flex;gap:2px;margin-left:8px;">
              \${['move','scale','rotate','flip-h','flip-v','distort'].map(t =>
                \`<button class="ve-tool-btn ve-transform-btn" data-tool="\${t}" title="\${t.replace(/-/g,' ').replace(/(^\w|\s\w)/g,m=>m.toUpperCase())}" style="width:28px;height:28px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;font-size:11px;">\${
                  {move:'✥',scale:'⤡',rotate:'⟳','flip-h':'⇔','flip-v':'⇕',distort:'⤐'}[t]
                }</button>\`
              ).join('')}
            </div>
            <div style="margin-left:8px;display:flex;gap:4px;align-items:center;">
              <button class="ve-filter-btn" style="padding:2px 8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Filters</button>
              <button class="ve-adjust-btn" style="padding:2px 8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Adjust</button>
            </div>
            <div style="margin-left:8px;display:flex;gap:4px;align-items:center;">
              <button class="ve-undo-btn" title="Undo" style="padding:2px 8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">↩</button>
              <button class="ve-redo-btn" title="Redo" style="padding:2px 8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">↪</button>
            </div>
            <div style="margin-left:8px;display:flex;gap:4px;align-items:center;">
              <button class="ve-export-btn" style="padding:2px 8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Export</button>
              <button class="ve-open-btn" style="padding:2px 8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Open</button>
            </div>
            <div style="margin-left:auto;display:flex;gap:4px;align-items:center;">
              <button class="ve-zoom-out" style="padding:2px 6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">−</button>
              <span class="ve-zoom-label" style="min-width:50px;text-align:center;">100%</span>
              <button class="ve-zoom-in" style="padding:2px 6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">+</button>
              <button class="ve-zoom-fit" style="padding:2px 6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;margin-left:4px;">Fit</button>
              <button class="ve-zoom-100" style="padding:2px 6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">1:1</button>
            </div>
          </div>
          <div style="display:flex;flex:1;overflow:hidden;">
            <!-- Layer panel left -->
            <div class="ve-layer-panel" style="width:200px;background:#16213e;border-right:1px solid #0f3460;display:flex;flex-direction:column;overflow:hidden;">
              <div style="padding:4px 8px;border-bottom:1px solid #0f3460;font-weight:bold;font-size:11px;display:flex;justify-content:space-between;">
                <span>Layers</span>
                <span>
                  <button class="ve-add-layer" style="background:none;border:none;color:#e0e0e0;cursor:pointer;font-size:13px;">+</button>
                  <button class="ve-del-layer" style="background:none;border:none;color:#e0e0e0;cursor:pointer;font-size:13px;">−</button>
                  <button class="ve-dup-layer" style="background:none;border:none;color:#e0e0e0;cursor:pointer;font-size:11px;">⧉</button>
                </span>
              </div>
              <div class="ve-layer-list" style="flex:1;overflow-y:auto;padding:4px;"></div>
              <div style="padding:4px 8px;border-top:1px solid #0f3460;display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
                <label style="font-size:10px;">Blend:</label>
                <select class="ve-blend-select" style="flex:1;background:#1a1a2e;color:#e0e0e0;border:1px solid #0f3460;border-radius:3px;font-size:10px;padding:1px;">
                  \${BLEND_MODES.map(m => \`<option value="\${m}">\${m}</option>\`).join('')}
                </select>
                <label style="font-size:10px;">Opacity:</label>
                <input type="range" class="ve-layer-opacity" min="0" max="100" value="100" style="width:60px;">
                <span class="ve-layer-opacity-label" style="font-size:10px;min-width:24px;">100</span>
              </div>
            </div>
            <!-- Canvas area with rulers -->
            <div style="flex:1;display:flex;flex-direction:column;overflow:hidden;position:relative;">
              <div class="ve-ruler-h" style="height:\${this.rulerSize}px;background:#16213e;border-bottom:1px solid #0f3460;position:relative;overflow:hidden;cursor:default;"></div>
              <div style="display:flex;flex:1;overflow:hidden;">
                <div class="ve-ruler-v" style="width:\${this.rulerSize}px;background:#16213e;border-right:1px solid #0f3460;position:relative;overflow:hidden;cursor:default;"></div>
                <div class="ve-canvas-wrap" style="flex:1;overflow:hidden;position:relative;background:#0d0d1a;cursor:crosshair;">
                  <canvas class="ve-main-canvas" style="position:absolute;image-rendering:auto;"></canvas>
                  <canvas class="ve-guide-canvas" style="position:absolute;pointer-events:none;"></canvas>
                  <div class="ve-brush-cursor" style="position:absolute;pointer-events:none;border:1px solid rgba(255,255,255,0.6);border-radius:50%;display:none;"></div>
                </div>
              </div>
            </div>
            <!-- Right panels -->
            <div style="width:220px;background:#16213e;border-left:1px solid #0f3460;display:flex;flex-direction:column;overflow:hidden;">
              <!-- Color picker -->
              <div class="ve-color-section" style="border-bottom:1px solid #0f3460;padding:6px;">
                <div style="font-size:10px;font-weight:bold;margin-bottom:4px;">Color</div>
                <div style="display:flex;gap:4px;">
                  <div style="display:flex;flex-direction:column;gap:2px;">
                    <div class="ve-color-swatch-fg" style="width:28px;height:28px;border:2px solid #555;border-radius:3px;cursor:pointer;background:#ff0000;"></div>
                    <div class="ve-color-swatch-bg" style="width:28px;height:28px;border:2px solid #555;border-radius:3px;cursor:pointer;background:#ffffff;"></div>
                  </div>
                  <div style="flex:1;display:flex;flex-direction:column;gap:4px;">
                    <canvas class="ve-hue-ring" width="120" height="16" style="width:100%;height:12px;border-radius:2px;cursor:pointer;"></canvas>
                    <canvas class="ve-sat-bright" width="120" height="80" style="width:100%;height:60px;border-radius:2px;cursor:crosshair;"></canvas>
                    <div style="display:flex;gap:2px;align-items:center;">
                      <span style="font-size:9px;">#</span>
                      <input class="ve-hex-input" value="ff0000" maxlength="6" style="flex:1;background:#1a1a2e;color:#e0e0e0;border:1px solid #0f3460;border-radius:2px;font-size:10px;padding:1px 3px;font-family:monospace;">
                      <button class="ve-eyedropper-btn" title="Eyedropper" style="padding:1px 6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;font-size:12px;">💉</button>
                    </div>
                  </div>
                </div>
                <div class="ve-recent-colors" style="display:flex;gap:2px;margin-top:4px;flex-wrap:wrap;"></div>
              </div>
              <!-- Brush settings -->
              <div class="ve-brush-section" style="border-bottom:1px solid #0f3460;padding:6px;">
                <div style="font-size:10px;font-weight:bold;margin-bottom:4px;">Brush</div>
                <div style="display:grid;grid-template-columns:1fr 1fr;gap:2px 6px;font-size:10px;">
                  \${['size','hardness','opacity','flow','roundness','angle','spacing'].map(p =>
                    \`<span>\${p.charAt(0).toUpperCase()+p.slice(1)}</span>
                     <div style="display:flex;gap:2px;align-items:center;">
                       <input type="range" class="ve-brush-\${p}" min="\${p==='angle'?0:p==='size'?1:p==='spacing'?0:0}" max="\${p==='hardness'||p==='opacity'||p==='flow'||p==='roundness'?100:p==='size'?500:p==='angle'?360:p==='spacing'?100:100}" value="\${this['brush'+p.charAt(0).toUpperCase()+p.slice(1)]||(p==='spacing'?10:100)}" style="flex:1;height:14px;">
                       <span class="ve-brush-\${p}-label" style="min-width:22px;text-align:right;">\${this['brush'+p.charAt(0).toUpperCase()+p.slice(1)]||(p==='spacing'?10:100)}</span>
                     </div>\`
                  ).join('')}
                </div>
              </div>
              <!-- History -->
              <div class="ve-history-section" style="flex:1;overflow:hidden;display:flex;flex-direction:column;">
                <div style="padding:4px 8px;border-bottom:1px solid #0f3460;font-weight:bold;font-size:10px;">History (\${MAX_HISTORY})</div>
                <div class="ve-history-list" style="flex:1;overflow-y:auto;padding:4px;"></div>
              </div>
            </div>
          </div>
          <!-- Status bar -->
          <div style="display:flex;justify-content:space-between;padding:2px 8px;background:#16213e;border-top:1px solid #0f3460;font-size:10px;">
            <span class="ve-status-info">Ready</span>
            <span class="ve-status-pos">X: 0 Y: 0</span>
            <span class="ve-status-size">\${this.width} × \${this.height}</span>
          </div>
        </div>
        <!-- Modal overlays -->
        <div class="ve-modal-overlay" style="display:none;position:absolute;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,0.7);z-index:100;align-items:center;justify-content:center;">
          <div class="ve-modal-box" style="background:#16213e;border:1px solid #0f3460;border-radius:6px;padding:16px;max-width:500px;width:90%;max-height:80vh;overflow-y:auto;"></div>
        </div>
      \`;
      // Assign DOM refs
      const sel = s => c.querySelector(s);
      this.dom.toolbar = c.querySelector('.ve-toolbar');
      this.dom.layerPanel = c.querySelector('.ve-layer-panel');
      this.dom.layerList = c.querySelector('.ve-layer-list');
      this.dom.blendSelect = c.querySelector('.ve-blend-select');
      this.dom.layerOpacity = c.querySelector('.ve-layer-opacity');
      this.dom.layerOpacityLabel = c.querySelector('.ve-layer-opacity-label');
      this.dom.mainCanvas = c.querySelector('.ve-main-canvas');
      this.dom.guideCanvas = c.querySelector('.ve-guide-canvas');
      this.dom.canvasWrap = c.querySelector('.ve-canvas-wrap');
      this.dom.rulerH = c.querySelector('.ve-ruler-h');
      this.dom.rulerV = c.querySelector('.ve-ruler-v');
      this.dom.zoomLabel = c.querySelector('.ve-zoom-label');
      this.dom.statusInfo = c.querySelector('.ve-status-info');
      this.dom.statusPos = c.querySelector('.ve-status-pos');
      this.dom.statusSize = c.querySelector('.ve-status-size');
      this.dom.colorSwatchFG = c.querySelector('.ve-color-swatch-fg');
      this.dom.colorSwatchBG = c.querySelector('.ve-color-swatch-bg');
      this.dom.hueRing = c.querySelector('.ve-hue-ring');
      this.dom.satBright = c.querySelector('.ve-sat-bright');
      this.dom.hexInput = c.querySelector('.ve-hex-input');
      this.dom.eyedropperBtn = c.querySelector('.ve-eyedropper-btn');
      this.dom.recentColors = c.querySelector('.ve-recent-colors');
      this.dom.historyList = c.querySelector('.ve-history-list');
      this.dom.brushCursor = c.querySelector('.ve-brush-cursor');
      this.dom.modalOverlay = c.querySelector('.ve-modal-overlay');
      this.dom.modalBox = c.querySelector('.ve-modal-box');
      this.dom.toolBtns = c.querySelectorAll('.ve-tool-btn');
      this.dom.selectBtns = c.querySelectorAll('.ve-select-btn');
      this.dom.transformBtns = c.querySelectorAll('.ve-transform-btn');
      this._renderRecentColors();
      this._renderHueRing();
      this._updateSatBrightCanvas();
    }

    _renderRecentColors() {
      this.dom.recentColors.innerHTML = this.recentColors.map(c =>
        \`<div style="width:14px;height:14px;border-radius:2px;border:1px solid #555;cursor:pointer;background:\${c};" data-color="\${c}"></div>\`
      ).join('');
      this.dom.recentColors.querySelectorAll('[data-color]').forEach(el => {
        el.addEventListener('click', () => { this._setForeColor(el.dataset.color); });
      });
    }

    _renderHueRing() {
      const c = this.dom.hueRing;
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      for (let i = 0; i <= 360; i += 10) {
        grad.addColorStop(i / 360, \`hsl(\${i}, 100%, 50%)\`);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
    }

    _updateSatBrightCanvas() {
      const c = this.dom.satBright;
      const ctx = c.getContext('2d');
      const w = c.width, h = c.height;
      const hue = this._hexToHSL(this.foreColor)[0];
      ctx.fillStyle = \`hsl(\${hue}, 100%, 50%)\`;
      ctx.fillRect(0, 0, w, h);
      const g1 = ctx.createLinearGradient(0, 0, w, 0);
      g1.addColorStop(0, '#fff');
      g1.addColorStop(1, 'transparent');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);
      const g2 = ctx.createLinearGradient(0, 0, 0, h);
      g2.addColorStop(0, 'transparent');
      g2.addColorStop(1, '#000');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);
    }

    _hexToHSL(hex) {
      let r = parseInt(hex.slice(1,3),16)/255;
      let g = parseInt(hex.slice(3,5),16)/255;
      let b = parseInt(hex.slice(5,7),16)/255;
      const mx = Math.max(r,g,b), mn = Math.min(r,g,b);
      let h = 0, s = 0, l = (mx+mn)/2;
      if (mx !== mn) {
        const d = mx-mn;
        s = l > 0.5 ? d/(2-mx-mn) : d/(mx+mn);
        switch(mx) {
          case r: h = ((g-b)/d+(g<b?6:0))*60; break;
          case g: h = ((b-r)/d+2)*60; break;
          case b: h = ((r-g)/d+4)*60; break;
        }
      }
      return [h, s*100, l*100];
    }

    _HSLToHex(h,s,l) {
      s/=100; l/=100;
      const a = s*Math.min(l,1-l);
      const f = n => {
        const k = (n+h/30)%12;
        const color = l - a*Math.max(Math.min(k-3,9-k,1),-1);
        return Math.round(255*color).toString(16).padStart(2,'0');
      };
      return \`#\${f(0)}\${f(8)}\${f(4)}\`;
    }

    _setForeColor(hex) {
      if (!hex.startsWith('#')) hex = '#' + hex;
      this.foreColor = hex;
      this.dom.colorSwatchFG.style.background = hex;
      this.dom.hexInput.value = hex.slice(1);
      this._addRecentColor(hex);
      this._updateSatBrightCanvas();
    }

    _setBackColor(hex) {
      if (!hex.startsWith('#')) hex = '#' + hex;
      this.backColor = hex;
      this.dom.colorSwatchBG.style.background = hex;
    }

    _addRecentColor(hex) {
      this.recentColors = this.recentColors.filter(c => c !== hex);
      this.recentColors.unshift(hex);
      if (this.recentColors.length > 8) this.recentColors.pop();
      this._renderRecentColors();
    }

    _initCanvas() {
      this.dom.mainCanvas.width = this.width;
      this.dom.mainCanvas.height = this.height;
      this.dom.guideCanvas.width = this.width;
      this.dom.guideCanvas.height = this.height;
      this._updateCanvasTransform();
    }

    _updateCanvasTransform() {
      const cw = this.dom.canvasWrap.clientWidth;
      const ch = this.dom.canvasWrap.clientHeight;
      const scaledW = this.width * this.zoom;
      const scaledH = this.height * this.zoom;
      const cx = (cw - scaledW) / 2 + this.panX;
      const cy = (ch - scaledH) / 2 + this.panY;
      this.dom.mainCanvas.style.width = scaledW + 'px';
      this.dom.mainCanvas.style.height = scaledH + 'px';
      this.dom.mainCanvas.style.left = cx + 'px';
      this.dom.mainCanvas.style.top = cy + 'px';
      this.dom.guideCanvas.style.width = scaledW + 'px';
      this.dom.guideCanvas.style.height = scaledH + 'px';
      this.dom.guideCanvas.style.left = cx + 'px';
      this.dom.guideCanvas.style.top = cy + 'px';
      this._drawRulers();
      this._drawGuides();
      this._render();
    }

    _drawRulers() {
      const rh = this.dom.rulerH;
      const rv = this.dom.rulerV;
      rh.innerHTML = ''; rv.innerHTML = '';
      const step = this._getRulerStep();
      const offset = this.panX;
      // Horizontal
      for (let x = 0; x < this.width * this.zoom; x += step) {
        const px = x + (this.dom.canvasWrap.clientWidth - this.width * this.zoom) / 2 + offset;
        if (px >= 0 && px < rh.clientWidth) {
          const d = document.createElement('div');
          d.style.cssText = \`position:absolute;left:\${px}px;top:0;width:1px;height:6px;background:#0f3460;\`;
          rh.appendChild(d);
          const lbl = Math.round(x / this.zoom);
          if (lbl % (step * 2) === 0) {
            const l = document.createElement('span');
            l.style.cssText = \`position:absolute;left:\${px+2}px;top:6px;font-size:8px;color:#888;\`;
            l.textContent = lbl;
            rh.appendChild(l);
          }
        }
      }
      // Vertical
      for (let y = 0; y < this.height * this.zoom; y += step) {
        const py = y + (this.dom.canvasWrap.clientHeight - this.height * this.zoom) / 2 + this.panY;
        if (py >= 0 && py < rv.clientHeight) {
          const d = document.createElement('div');
          d.style.cssText = \`position:absolute;left:0;top:\${py}px;width:6px;height:1px;background:#0f3460;\`;
          rv.appendChild(d);
          const lbl = Math.round(y / this.zoom);
          if (lbl % (step * 2) === 0) {
            const l = document.createElement('span');
            l.style.cssText = \`position:absolute;left:8px;top:\${py-4}px;font-size:8px;color:#888;white-space:nowrap;\`;
            l.textContent = lbl;
            rv.appendChild(l);
          }
        }
      }
    }

    _getRulerStep() {
      if (this.zoom > 8) return 10;
      if (this.zoom > 4) return 20;
      if (this.zoom > 2) return 50;
      if (this.zoom > 1) return 100;
      return Math.max(10, Math.round(100 / this.zoom / 10) * 10);
    }

    _drawGuides() {
      const c = this.dom.guideCanvas;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.strokeStyle = 'rgba(0, 150, 255, 0.7)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      for (const g of this.guides) {
        ctx.beginPath();
        if (g.orientation === 'h') {
          ctx.moveTo(0, g.position);
          ctx.lineTo(c.width, g.position);
        } else {
          ctx.moveTo(g.position, 0);
          ctx.lineTo(g.position, c.height);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    _createDefaultLayer() {
      this.layers = [];
      const layer = new Layer(this.width, this.height, 'Background', 0);
      layer.selected = true;
      this.layers.push(layer);
      this.activeLayerIndex = 0;
    }

    _getActiveLayer() {
      return this.layers[this.activeLayerIndex] || null;
    }

    _render() {
      const ctx = this.dom.mainCanvas.getContext('2d');
      ctx.clearRect(0, 0, this.width, this.height);
      ctx.globalCompositeOperation = 'source-over';
      // Checkerboard background
      this._drawCheckerboard(ctx);
      // Render visible layers
      for (const layer of this.layers) {
        if (!layer.visible) continue;
        ctx.globalAlpha = layer.opacity;
        ctx.globalCompositeOperation = layer.blendMode;
        ctx.drawImage(layer.canvas, 0, 0);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // Selection overlay
      if (this.selection) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255,255,255,0.8)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4,4]);
        ctx.strokeRect(this.selection.x, this.selection.y, this.selection.w, this.selection.h);
        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.fillRect(this.selection.x, this.selection.y, this.selection.w, this.selection.h);
        ctx.restore();
      }
      this._updateLayerList();
      this._updateHistoryList();
      this.dom.zoomLabel.textContent = Math.round(this.zoom * 100) + '%';
    }

    _drawCheckerboard(ctx) {
      const size = 8;
      for (let y = 0; y < this.height; y += size) {
        for (let x = 0; x < this.width; x += size) {
          ctx.fillStyle = ((x/size + y/size) % 2 === 0) ? '#3a3a3a' : '#2a2a2a';
          ctx.fillRect(x, y, size, size);
        }
      }
    }

    _updateLayerList() {
      const list = this.dom.layerList;
      list.innerHTML = '';
      for (let i = this.layers.length - 1; i >= 0; i--) {
        const l = this.layers[i];
        const el = document.createElement('div');
        el.style.cssText = \`display:flex;align-items:center;gap:4px;padding:3px 4px;border-radius:3px;cursor:pointer;margin-bottom:2px;\${l.selected ? 'background:#0f3460;' : 'background:transparent;'}\${l.visible ? '' : 'opacity:0.5;'}\`;
        el.dataset.index = i;
        // Thumbnail
        const thumb = document.createElement('canvas');
        thumb.width = 32; thumb.height = 24;
        const tc = thumb.getContext('2d');
        tc.drawImage(l.canvas, 0, 0, 32, 24);
        thumb.style.cssText = 'width:32px;height:24px;border:1px solid #555;border-radius:2px;';
        el.appendChild(thumb);
        // Name
        const name = document.createElement('span');
        name.style.cssText = 'flex:1;font-size:10px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        name.textContent = l.name;
        el.appendChild(name);
        // Visibility
        const vis = document.createElement('span');
        vis.style.cssText = 'cursor:pointer;font-size:11px;width:16px;text-align:center;';
        vis.textContent = l.visible ? '👁' : '○';
        vis.addEventListener('click', e => { e.stopPropagation(); l.visible = !l.visible; this._render(); });
        el.appendChild(vis);
        // Lock
        const lock = document.createElement('span');
        lock.style.cssText = 'cursor:pointer;font-size:11px;width:16px;text-align:center;';
        lock.textContent = l.locked ? '🔒' : '○';
        lock.addEventListener('click', e => { e.stopPropagation(); l.locked = !l.locked; this._render(); });
        el.appendChild(lock);
        el.addEventListener('click', () => this._setActiveLayer(i));
        // Drag reorder
        el.draggable = true;
        el.addEventListener('dragstart', e => e.dataTransfer.setData('text/plain', i));
        el.addEventListener('dragover', e => e.preventDefault());
        el.addEventListener('drop', e => {
          e.preventDefault();
          const from = parseInt(e.dataTransfer.getData('text/plain'));
          const to = i;
          if (from !== to) this._reorderLayers(from, to);
        });
        list.appendChild(el);
      }
    }

    _setActiveLayer(idx) {
      this.layers.forEach(l => l.selected = false);
      this.layers[idx].selected = true;
      this.activeLayerIndex = idx;
      this.dom.blendSelect.value = this.layers[idx].blendMode;
      this.dom.layerOpacity.value = Math.round(this.layers[idx].opacity * 100);
      this.dom.layerOpacityLabel.textContent = Math.round(this.layers[idx].opacity * 100);
      this._render();
    }

    _reorderLayers(from, to) {
      const [removed] = this.layers.splice(from, 1);
      this.layers.splice(to, 0, removed);
      this.layers.forEach((l, i) => l.index = i);
      this.activeLayerIndex = to;
      this._saveHistory('Reorder layers');
      this._render();
    }

    _saveHistory(label) {
      // Crop history to MAX_HISTORY
      while (this.historyIndex < this.history.length - 1) this.history.pop();
      // Create thumbnail
      const tc = document.createElement('canvas');
      tc.width = 60; tc.height = 45;
      const tctx = tc.getContext('2d');
      this._renderCompositeTo(tctx, 0, 0, 60, 45);
      const entry = new HistoryEntry(this.layers, tc.toDataURL(), label);
      this.history.push(entry);
      if (this.history.length > MAX_HISTORY) {
        this.history.shift();
      }
      this.historyIndex = this.history.length - 1;
    }

    _renderCompositeTo(ctx, dx, dy, dw, dh) {
      ctx.fillStyle = '#2a2a2a';
      ctx.fillRect(dx, dy, dw, dh);
      for (const l of this.layers) {
        if (!l.visible) continue;
        ctx.globalAlpha = l.opacity;
        ctx.globalCompositeOperation = l.blendMode;
        ctx.drawImage(l.canvas, dx, dy, dw, dh);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    _undo() {
      if (this.historyIndex <= 0) return;
      this.historyIndex--;
      this._restoreHistory(this.history[this.historyIndex]);
      this._render();
    }

    _redo() {
      if (this.historyIndex >= this.history.length - 1) return;
      this.historyIndex++;
      this._restoreHistory(this.history[this.historyIndex]);
      this._render();
    }

    _restoreHistory(entry) {
      this.layers = entry.layers.map(l => {
        const copy = new Layer(l.width, l.height, l.name, l.index);
        copy.ctx.drawImage(l.canvas, 0, 0);
        copy.opacity = l.opacity;
        copy.visible = l.visible;
        copy.locked = l.locked;
        copy.blendMode = l.blendMode;
        return copy;
      });
      this.layers.forEach((l, i) => { l.index = i; if (i === 0) l.selected = true; });
      this.activeLayerIndex = 0;
      if (this.layers[0]) this._setActiveLayer(0);
    }

    _updateHistoryList() {
      const list = this.dom.historyList;
      list.innerHTML = '';
      for (let i = 0; i < this.history.length; i++) {
        const entry = this.history[i];
        const el = document.createElement('div');
        el.style.cssText = \`display:flex;align-items:center;gap:4px;padding:3px 4px;border-radius:3px;cursor:pointer;margin-bottom:1px;font-size:10px;\${i === this.historyIndex ? 'background:#0f3460;' : 'background:transparent;'}\`;
        const img = document.createElement('img');
        img.src = entry.thumbnail;
        img.style.cssText = 'width:30px;height:22px;border:1px solid #555;border-radius:2px;object-fit:cover;';
        el.appendChild(img);
        const span = document.createElement('span');
        span.textContent = entry.label || \`Step \${i+1}\`;
        el.appendChild(span);
        el.addEventListener('click', () => {
          this.historyIndex = i;
          this._restoreHistory(entry);
          this._render();
        });
        list.appendChild(el);
      }
    }

    _initEvents() {
      const c = this.container;

      // Tool buttons
      this.dom.toolBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          this.dom.toolBtns.forEach(b => b.style.background = '#1a1a2e');
          btn.style.background = '#0f3460';
          this.activeTool = btn.dataset.tool;
          this.activeFilter = null;
          this.activeAdjustment = null;
          if (this.activeTool === 'eyedropper') this.eyedropperActive = true;
          else this.eyedropperActive = false;
          this._updateCursor();
        });
      });

      // Select buttons
      this.dom.selectBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          this.dom.selectBtns.forEach(b => b.style.background = '#1a1a2e');
          this.dom.transformBtns.forEach(b => b.style.background = '#1a1a2e');
          btn.style.background = '#0f3460';
          this.selectionType = btn.dataset.tool;
          this.activeTool = btn.dataset.tool;
          this._updateCursor();
        });
      });

      // Transform buttons
      this.dom.transformBtns.forEach(btn => {
        btn.addEventListener('click', () => {
          this.dom.transformBtns.forEach(b => b.style.background = '#1a1a2e');
          this.dom.selectBtns.forEach(b => b.style.background = '#1a1a2e');
          btn.style.background = '#0f3460';
          this.transformMode = btn.dataset.tool;
          this.activeTool = btn.dataset.tool;
          this._updateCursor();
        });
      });

      // Canvas events
      const canvas = this.dom.mainCanvas;
      const wrap = this.dom.canvasWrap;

      canvas.addEventListener('mousedown', e => this._onMouseDown(e));
      canvas.addEventListener('mousemove', e => this._onMouseMove(e));
      canvas.addEventListener('mouseup', e => this._onMouseUp(e));
      canvas.addEventListener('mouseleave', e => { if (this.isDrawing) { this.isDrawing = false; this._saveHistory(this.activeTool); } });
      wrap.addEventListener('wheel', e => {
        e.preventDefault();
        const rect = wrap.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        const delta = e.deltaY > 0 ? -0.1 : 0.1;
        const newZoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom + delta * this.zoom));
        if (newZoom !== this.zoom) {
          const ratio = newZoom / this.zoom;
          this.panX = mx - ratio * (mx - this.panX);
          this.panY = my - ratio * (my - this.panY);
          this.zoom = newZoom;
          this._updateCanvasTransform();
        }
      });

      // Pan with middle mouse or space+drag
      let isPanning = false, panStart = null;
      wrap.addEventListener('mousedown', e => {
        if (e.button === 1) { isPanning = true; panStart = {x: e.clientX - this.panX, y: e.clientY - this.panY}; e.preventDefault(); }
      });
      wrap.addEventListener('mousemove', e => {
        if (isPanning) {
          this.panX = e.clientX - panStart.x;
          this.panY = e.clientY - panStart.y;
          this._updateCanvasTransform();
        }
      });
      wrap.addEventListener('mouseup', () => { isPanning = false; });
      wrap.addEventListener('mouseleave', () => { isPanning = false; });

      // Zoom controls
      c.querySelector('.ve-zoom-in').addEventListener('click', () => { this.zoom = Math.min(MAX_ZOOM, this.zoom * 1.25); this._updateCanvasTransform(); });
      c.querySelector('.ve-zoom-out').addEventListener('click', () => { this.zoom = Math.max(MIN_ZOOM, this.zoom / 1.25); this._updateCanvasTransform(); });
      c.querySelector('.ve-zoom-fit').addEventListener('click', () => {
        const cw = wrap.clientWidth, ch = wrap.clientHeight;
        const zx = cw / this.width, zy = ch / this.height;
        this.zoom = Math.min(zx, zy) * 0.9;
        this.panX = 0; this.panY = 0;
        this._updateCanvasTransform();
      });
      c.querySelector('.ve-zoom-100').addEventListener('click', () => { this.zoom = 1; this.panX = 0; this.panY = 0; this._updateCanvasTransform(); });

      // Layer controls
      c.querySelector('.ve-add-layer').addEventListener('click', () => this._addLayer());
      c.querySelector('.ve-del-layer').addEventListener('click', () => {
        if (this.layers.length <= 1) return;
        const idx = this.activeLayerIndex;
        this.layers.splice(idx, 1);
        if (this.activeLayerIndex >= this.layers.length) this.activeLayerIndex = this.layers.length - 1;
        this.layers.forEach((l, i) => l.index = i);
        this.layers[this.activeLayerIndex].selected = true;
        this._saveHistory('Delete layer');
        this._render();
      });
      c.querySelector('.ve-dup-layer').addEventListener('click', () => {
        const l = this._getActiveLayer();
        if (!l) return;
        const copy = l.clone();
        copy.name = l.name + ' copy';
        this.layers.splice(this.activeLayerIndex + 1, 0, copy);
        this.layers.forEach((l, i) => l.index = i);
        this._setActiveLayer(this.activeLayerIndex + 1);
        this._saveHistory('Duplicate layer');
        this._render();
      });

      this.dom.blendSelect.addEventListener('change', () => {
        const l = this._getActiveLayer();
        if (l) { l.blendMode = this.dom.blendSelect.value; this._render(); }
      });
      this.dom.layerOpacity.addEventListener('input', () => {
        const l = this._getActiveLayer();
        if (l) {
          l.opacity = this.dom.layerOpacity.value / 100;
          this.dom.layerOpacityLabel.textContent = this.dom.layerOpacity.value;
          this._render();
        }
      });

      // Undo/Redo
      c.querySelector('.ve-undo-btn').addEventListener('click', () => this._undo());
      c.querySelector('.ve-redo-btn').addEventListener('click', () => this._redo());

      // Color picker
      this.dom.colorSwatchFG.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'color'; inp.value = this.foreColor;
        inp.addEventListener('input', () => this._setForeColor(inp.value));
        inp.click();
      });
      this.dom.colorSwatchBG.addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'color'; inp.value = this.backColor;
        inp.addEventListener('input', () => this._setBackColor(inp.value));
        inp.click();
      });

      this.dom.hueRing.addEventListener('click', e => {
        const rect = this.dom.hueRing.getBoundingClientRect();
        const x = (e.clientX - rect.left) / rect.width;
        const hue = Math.round(x * 360);
        const [h,s,l] = this._hexToHSL(this.foreColor);
        this._setForeColor(this._HSLToHex(hue, s || 100, l || 50));
        this._updateSatBrightCanvas();
      });
      this.dom.satBright.addEventListener('click', e => {
        const rect = this.dom.satBright.getBoundingClientRect();
        const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
        const [h] = this._hexToHSL(this.foreColor);
        const s = x * 100;
        const l = (1 - y) * 100;
        this._setForeColor(this._HSLToHex(h, s, l));
      });
      this.dom.hexInput.addEventListener('change', () => {
        let v = this.dom.hexInput.value.replace('#','');
        if (/^[0-9a-f]{6}$/i.test(v)) this._setForeColor('#' + v);
      });

      this.dom.eyedropperBtn.addEventListener('click', () => {
        this.eyedropperActive = !this.eyedropperActive;
        this._updateCursor();
      });

      // Brush settings
      ['size','hardness','opacity','flow','roundness','angle','spacing'].forEach(p => {
        const slider = c.querySelector(\`.ve-brush-\${p}\`);
        const label = c.querySelector(\`.ve-brush-\${p}-label\`);
        if (slider) {
          slider.addEventListener('input', () => {
            const val = parseFloat(slider.value);
            const key = 'brush' + p.charAt(0).toUpperCase() + p.slice(1);
            this[key] = val;
            if (label) label.textContent = val;
            this._updateBrushPreview();
          });
        }
      });

      // Export
      c.querySelector('.ve-export-btn').addEventListener('click', () => this._showExportDialog());

      // Open
      c.querySelector('.ve-open-btn').addEventListener('click', () => this._showOpenDialog());

      // Filter button
      c.querySelector('.ve-filter-btn').addEventListener('click', () => this._showFilterDialog());
      c.querySelector('.ve-adjust-btn').addEventListener('click', () => this._showAdjustDialog());

      // Guide creation on ruler click
      this.dom.rulerH.addEventListener('dblclick', e => {
        const rect = this.dom.rulerH.getBoundingClientRect();
        const x = (e.clientX - rect.left - (this.dom.canvasWrap.clientWidth - this.width * this.zoom) / 2 - this.panX) / this.zoom;
        if (x >= 0 && x <= this.width) { this.guides.push({ orientation: 'v', position: x }); this._drawGuides(); }
      });
      this.dom.rulerV.addEventListener('dblclick', e => {
        const rect = this.dom.rulerV.getBoundingClientRect();
        const y = (e.clientY - rect.top - (this.dom.canvasWrap.clientHeight - this.height * this.zoom) / 2 - this.panY) / this.zoom;
        if (y >= 0 && y <= this.height) { this.guides.push({ orientation: 'h', position: y }); this._drawGuides(); }
      });

      // Keyboard shortcuts
      document.addEventListener('keydown', e => {
        if (e.ctrlKey && e.key === 'z') { e.preventDefault(); this._undo(); }
        if (e.ctrlKey && e.key === 'y') { e.preventDefault(); this._redo(); }
        if (e.ctrlKey && e.key === '0') { e.preventDefault(); this.zoom = 1; this.panX = 0; this.panY = 0; this._updateCanvasTransform(); }
        if (e.ctrlKey && e.key === 's') { e.preventDefault(); this._showExportDialog(); }
        if (e.key === 'Delete' && this.selection) { this._deleteSelection(); }
        if (e.key === 'Escape') { this.selection = null; this._render(); }
      });

      this._render();
    }

    _updateCursor() {
      const wrap = this.dom.canvasWrap;
      if (this.eyedropperActive) {
        wrap.style.cursor = 'crosshair';
      } else if (this.activeTool === 'brush' || this.activeTool === 'eraser') {
        wrap.style.cursor = 'none';
        this.dom.brushCursor.style.display = 'block';
        this._updateBrushPreview();
      } else if (this.activeTool === 'fill') {
        wrap.style.cursor = 'cell';
      } else if (['rect-select','ellipse-select'].includes(this.activeTool)) {
        wrap.style.cursor = 'crosshair';
      } else if (['move','scale','rotate'].includes(this.activeTool)) {
        wrap.style.cursor = 'move';
      } else {
        wrap.style.cursor = 'crosshair';
        this.dom.brushCursor.style.display = 'none';
      }
    }

    _updateBrushPreview() {
      const el = this.dom.brushCursor;
      if (!el) return;
      const size = this.brushSize * this.zoom;
      el.style.width = size + 'px';
      el.style.height = size + 'px';
      el.style.borderRadius = this.brushRoundness < 100 ? \`\${size * (this.brushRoundness/100)}px\` : '50%';
      el.style.borderColor = this.activeTool === 'eraser' ? 'rgba(255,0,0,0.5)' : 'rgba(255,255,255,0.6)';
      el.style.display = (this.activeTool === 'brush' || this.activeTool === 'eraser') ? 'block' : 'none';
    }

    _screenToCanvas(clientX, clientY) {
      const wrap = this.dom.canvasWrap;
      const rect = wrap.getBoundingClientRect();
      const cw = this.dom.canvasWrap.clientWidth;
      const ch = this.dom.canvasWrap.clientHeight;
      const scaledW = this.width * this.zoom;
      const scaledH = this.height * this.zoom;
      const cx = (cw - scaledW) / 2 + this.panX;
      const cy = (ch - scaledH) / 2 + this.panY;
      const x = (clientX - rect.left - cx) / this.zoom;
      const y = (clientY - rect.top - cy) / this.zoom;
      return { x: Math.max(0, Math.min(this.width, x)), y: Math.max(0, Math.min(this.height, y)) };
    }

    _onMouseDown(e) {
      if (e.button !== 0) return;
      const pos = this._screenToCanvas(e.clientX, e.clientY);
      this.lastX = pos.x;
      this.lastY = pos.y;

      if (this.eyedropperActive) {
        const layer = this._getActiveLayer();
        if (layer) {
          const p = layer.ctx.getImageData(Math.round(pos.x), Math.round(pos.y), 1, 1).data;
          const hex = '#' + [p[0],p[1],p[2]].map(v => v.toString(16).padStart(2,'0')).join('');
          this._setForeColor(hex);
          this.eyedropperActive = false;
          this._updateCursor();
        }
        return;
      }

      if (this.activeTool === 'brush' || this.activeTool === 'eraser') {
        this.isDrawing = true;
        this._drawStroke(pos.x, pos.y, pos.x, pos.y);
      } else if (this.activeTool === 'fill') {
        this._floodFill(Math.round(pos.x), Math.round(pos.y), this.foreColor);
        this._saveHistory('Fill');
      } else if (this.activeTool === 'gradient') {
        this._doGradient(pos.x, pos.y);
      } else if (this.activeTool === 'clone') {
        if (!this.cloneSource) { this.cloneSource = { x: pos.x, y: pos.y }; return; }
        this.isDrawing = true;
      } else if (this.activeTool === 'blur' || this.activeTool === 'sharpen' || this.activeTool === 'smudge') {
        this.isDrawing = true;
        this._applySmudgeTool(pos.x, pos.y);
      } else if (['rect-select','ellipse-select'].includes(this.activeTool)) {
        this.selection = { x: pos.x, y: pos.y, w: 0, h: 0 };
      } else if (['move','scale','rotate','flip-h','flip-v','distort'].includes(this.activeTool)) {
        this._doTransform(this.activeTool);
      }
    }

    _onMouseMove(e) {
      const pos = this._screenToCanvas(e.clientX, e.clientY);
      this.dom.statusPos.textContent = \`X: \${Math.round(pos.x)} Y: \${Math.round(pos.y)}\`;

      // Update brush cursor position
      const wrap = this.dom.canvasWrap;
      const rect = wrap.getBoundingClientRect();
      const cw = wrap.clientWidth;
      const ch = wrap.clientHeight;
      const scaledW = this.width * this.zoom;
      const scaledH = this.height * this.zoom;
      const cx = (cw - scaledW) / 2 + this.panX;
      const cy = (ch - scaledH) / 2 + this.panY;
      if (this.dom.brushCursor) {
        this.dom.brushCursor.style.left = (e.clientX - rect.left - this.brushSize * this.zoom / 2) + 'px';
        this.dom.brushCursor.style.top = (e.clientY - rect.top - this.brushSize * this.zoom / 2) + 'px';
      }

      if (!this.isDrawing) {
        // Selection preview/resize
        if (this.selection && this.selection.w !== 0 && ['rect-select','ellipse-select'].includes(this.activeTool)) {
          this.selection.w = pos.x - this.selection.x;
          this.selection.h = pos.y - this.selection.y;
          this._render();
        }
        return;
      }

      if (this.activeTool === 'brush' || this.activeTool === 'eraser') {
        this._drawStroke(this.lastX, this.lastY, pos.x, pos.y);
        this.lastX = pos.x; this.lastY = pos.y;
      } else if (this.activeTool === 'clone' && this.cloneSource) {
        const layer = this._getActiveLayer();
        if (layer) {
          const srcX = this.cloneSource.x + (pos.x - this.lastX);
          const srcY = this.cloneSource.y + (pos.y - this.lastY);
          const p = layer.ctx.getImageData(Math.round(srcX), Math.round(srcY), 1, 1).data;
          if (p[3] > 0) {
            const hex = '#' + [p[0],p[1],p[2]].map(v => v.toString(16).padStart(2,'0')).join('');
            this._drawBrushStroke(pos.x, pos.y, hex, false);
          }
        }
      } else if (this.activeTool === 'blur' || this.activeTool === 'sharpen' || this.activeTool === 'smudge') {
        this._applySmudgeTool(pos.x, pos.y);
        this.lastX = pos.x; this.lastY = pos.y;
      }
    }

    _onMouseUp(e) {
      if (this.isDrawing) {
        this.isDrawing = false;
        this._saveHistory(this.activeTool);
        // Finalize selection
        if (this.selection && ['rect-select','ellipse-select'].includes(this.activeTool)) {
          if (Math.abs(this.selection.w) < 2 && Math.abs(this.selection.h) < 2) {
            this.selection = null;
          } else {
            if (this.selection.w < 0) { this.selection.x += this.selection.w; this.selection.w = -this.selection.w; }
            if (this.selection.h < 0) { this.selection.y += this.selection.h; this.selection.h = -this.selection.h; }
          }
          this._render();
        }
      }
    }

    _drawStroke(x1, y1, x2, y2) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const isEraser = this.activeTool === 'eraser';
      const color = isEraser ? null : this.foreColor;
      this._drawBrushStroke(x2, y2, color, isEraser);
    }

    _drawBrushStroke(x, y, color, isEraser) {
      const layer = this._getActiveLayer();
      if (!layer) return;
      const ctx = layer.ctx;
      ctx.save();
      const size = this.brushSize;
      const hardness = this.brushHardness / 100;
      const opacity = (this.brushOpacity / 100) * (this.brushFlow / 100);
      const roundness = this.brushRoundness / 100;
      const angle = this.brushAngle * Math.PI / 180;

      if (isEraser) {
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = opacity;
      } else {
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = opacity;
      }

      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.scale(1, roundness);

      if (hardness >= 1) {
        ctx.beginPath();
        ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
        ctx.fillStyle = isEraser ? '#000' : color;
        ctx.fill();
      } else {
        const softEdge = size * (1 - hardness) / 2;
        const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, size / 2);
        grad.addColorStop(0, isEraser ? 'rgba(0,0,0,1)' : color);
        grad.addColorStop(1 - hardness, isEraser ? 'rgba(0,0,0,1)' : color);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, size / 2, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    }

    _floodFill(sx, sy, fillColor) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const w = this.width, h = this.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      const idx = (sy * w + sx) * 4;
      const targetR = data[idx], targetG = data[idx+1], targetB = data[idx+2], targetA = data[idx+3];
      const fc = fillColor.replace('#','');
      const fillR = parseInt(fc.slice(0,2),16);
      const fillG = parseInt(fc.slice(2,4),16);
      const fillB = parseInt(fc.slice(4,6),16);

      if (targetR === fillR && targetG === fillG && targetB === fillB && targetA === 255) return;

      const visited = new Uint8Array(w * h);
      const stack = [sx, sy];
      const threshold = 10;

      while (stack.length > 0) {
        const cy = stack.pop();
        const cx = stack.pop();
        const pi = cy * w + cx;
        if (cx < 0 || cx >= w || cy < 0 || cy >= h || visited[pi]) continue;
        visited[pi] = 1;
        const di = pi * 4;
        const dr = Math.abs(data[di] - targetR);
        const dg = Math.abs(data[di+1] - targetG);
        const db = Math.abs(data[di+2] - targetB);
        const da = Math.abs(data[di+3] - targetA);
        if (dr > threshold || dg > threshold || db > threshold || da > threshold) continue;
        data[di] = fillR; data[di+1] = fillG; data[di+2] = fillB; data[di+3] = 255;
        stack.push(cx+1, cy, cx-1, cy, cx, cy+1, cx, cy-1);
      }
      ctx.putImageData(imgData, 0, 0);
      this._render();
    }

    _doGradient(x, y) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const w = this.width, h = this.height;
      const grad = ctx.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, this.foreColor);
      grad.addColorStop(1, this.backColor);
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      this._render();
      this._saveHistory('Gradient');
    }

    _applySmudgeTool(x, y) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const size = this.brushSize;
      const strength = 0.3;

      const srcData = ctx.getImageData(Math.round(x - size/2), Math.round(y - size/2), size, size);
      if (!this.smudgeBuffer) this.smudgeBuffer = srcData;
      const destData = ctx.getImageData(Math.round(x - size/2), Math.round(y - size/2), size, size);
      const src = this.smudgeBuffer.data;
      const dest = destData.data;

      if (this.activeTool === 'blur') {
        // Simple box blur
        ctx.save();
        ctx.filter = \`blur(\${size/4}px)\`;
        ctx.drawImage(layer.canvas, 0, 0);
        ctx.restore();
      } else if (this.activeTool === 'sharpen') {
        const k = [0,-1,0,-1,5,-1,0,-1,0];
        this._applyConvolution(ctx, Math.round(x - size/2), Math.round(y - size/2), size, size, k, 1, 0);
      } else if (this.activeTool === 'smudge') {
        for (let i = 0; i < src.length; i++) {
          dest[i] = Math.round(dest[i] * (1 - strength) + src[i] * strength);
        }
        ctx.putImageData(destData, Math.round(x - size/2), Math.round(y - size/2));
        this.smudgeBuffer = ctx.getImageData(Math.round(x - size/2), Math.round(y - size/2), size, size);
      }

      this._render();
    }

    _applyConvolution(ctx, sx, sy, w, h, kernel, scale, offset) {
      const imgData = ctx.getImageData(sx, sy, w, h);
      const data = imgData.data;
      const out = new Uint8ClampedArray(data.length);
      const kSize = Math.sqrt(kernel.length);
      const half = Math.floor(kSize / 2);
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          let r = 0, g = 0, b = 0;
          for (let ky = 0; ky < kSize; ky++) {
            for (let kx = 0; kx < kSize; kx++) {
              const px = Math.min(w - 1, Math.max(0, x + kx - half));
              const py = Math.min(h - 1, Math.max(0, y + ky - half));
              const idx = (py * w + px) * 4;
              const kVal = kernel[ky * kSize + kx];
              r += data[idx] * kVal;
              g += data[idx + 1] * kVal;
              b += data[idx + 2] * kVal;
            }
          }
          const oi = (y * w + x) * 4;
          out[oi] = Math.min(255, Math.max(0, r / scale + offset));
          out[oi + 1] = Math.min(255, Math.max(0, g / scale + offset));
          out[oi + 2] = Math.min(255, Math.max(0, b / scale + offset));
          out[oi + 3] = data[oi + 3];
        }
      }
      ctx.putImageData(new ImageData(out, w, h), sx, sy);
    }

    _doTransform(mode) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const imgData = ctx.getImageData(0, 0, this.width, this.height);
      const w = this.width, h = this.height;

      switch (mode) {
        case 'flip-h': {
          ctx.save();
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(layer.canvas, 0, 0);
          ctx.restore();
          break;
        }
        case 'flip-v': {
          ctx.save();
          ctx.translate(0, h);
          ctx.scale(1, -1);
          ctx.drawImage(layer.canvas, 0, 0);
          ctx.restore();
          break;
        }
        case 'move': {
          // Simple nudge by 10px
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.drawImage(layer.canvas, 10, 10);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'scale': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.scale(0.9, 0.9);
          tc.drawImage(layer.canvas, w * 0.05, h * 0.05);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'rotate': {
          ctx.save();
          ctx.translate(w / 2, h / 2);
          ctx.rotate(Math.PI / 4);
          ctx.drawImage(layer.canvas, -w / 2, -h / 2);
          ctx.restore();
          break;
        }
        case 'distort': {
          // Simple perspective-like skew
          ctx.save();
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.transform(1, 0.1, 0.1, 1, -w * 0.05, -h * 0.05);
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          ctx.restore();
          break;
        }
      }
      this._render();
      this._saveHistory(\`Transform: \${mode}\`);
    }

    _deleteSelection() {
      if (!this.selection) return;
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      layer.ctx.clearRect(this.selection.x, this.selection.y, this.selection.w, this.selection.h);
      this.selection = null;
      this._render();
      this._saveHistory('Delete selection');
    }

    _addLayer() {
      const idx = this.layers.length;
      const layer = new Layer(this.width, this.height, \`Layer \${idx + 1}\`, idx);
      this.layers.push(layer);
      this._setActiveLayer(idx);
      this._saveHistory('Add layer');
      this._render();
    }

    // --- Filters ---
    _showFilterDialog() {
      const modal = this.dom.modalOverlay;
      const box = this.dom.modalBox;
      box.innerHTML = \`
        <div style="font-weight:bold;margin-bottom:8px;font-size:13px;">Filters</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
          ${['gaussian-blur','motion-blur','sharpen','emboss','edge-detect','pixelate','noise','oil-paint','cartoon','vintage','cyberpunk','watercolor','sketch','pop-art','noir','dreamy'].map(f =>
            `<button class="ve-filter-item" data-filter="${f}" style="padding:6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;font-size:11px;">${f.replace(/-/g,' ').replace(/(^\w|\s\w)/g,m=>m.toUpperCase())}</button>`
          ).join('')}
        </div>
        <div style="margin-top:8px;text-align:right;">
          <button class="ve-modal-close" style="padding:4px 12px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Close</button>
        </div>
      \`;
      modal.style.display = 'flex';
      box.querySelectorAll('.ve-filter-item').forEach(btn => {
        btn.addEventListener('click', () => {
          this._applyFilter(btn.dataset.filter);
          modal.style.display = 'none';
        });
      });
      box.querySelector('.ve-modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
    }

    _applyFilter(type) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const w = this.width, h = this.height;

      switch (type) {
        case 'gaussian-blur': {
          ctx.save();
          ctx.filter = 'blur(5px)';
          ctx.drawImage(layer.canvas, 0, 0);
          ctx.restore();
          break;
        }
        case 'motion-blur': {
          const offset = 10;
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          for (let i = 0; i < 10; i++) {
            tc.globalAlpha = 0.1;
            tc.drawImage(layer.canvas, i * offset / 10, 0);
          }
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'sharpen': {
          const k = [0,-1,0,-1,5,-1,0,-1,0];
          this._applyConvolution(ctx, 0, 0, w, h, k, 1, 0);
          break;
        }
        case 'emboss': {
          const ke = [-2,-1,0,-1,1,1,0,1,2];
          this._applyConvolution(ctx, 0, 0, w, h, ke, 1, 128);
          break;
        }
        case 'edge-detect': {
          const ked = [-1,-1,-1,-1,8,-1,-1,-1,-1];
          this._applyConvolution(ctx, 0, 0, w, h, ked, 1, 0);
          break;
        }
        case 'pixelate': {
          const blockSize = 10;
          for (let y = 0; y < h; y += blockSize) {
            for (let x = 0; x < w; x += blockSize) {
              const p = ctx.getImageData(x, y, 1, 1).data;
              ctx.fillStyle = \`rgb(\${p[0]},\${p[1]},\${p[2]})\`;
              ctx.fillRect(x, y, blockSize, blockSize);
            }
          }
          break;
        }
        case 'noise': {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const noise = (Math.random() - 0.5) * 50;
            d[i] = Math.min(255, Math.max(0, d[i] + noise));
            d[i+1] = Math.min(255, Math.max(0, d[i+1] + noise));
            d[i+2] = Math.min(255, Math.max(0, d[i+2] + noise));
          }
          ctx.putImageData(imgData, 0, 0);
          break;
        }
        case 'oil-paint': {
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          const out = new Uint8ClampedArray(d.length);
          const rad = 3;
          const levels = 8;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              const buckets = Array.from({length: levels}, () => ({r:0,g:0,b:0,count:0}));
              for (let dy = -rad; dy <= rad; dy++) {
                for (let dx = -rad; dx <= rad; dx++) {
                  const px = Math.min(w-1, Math.max(0, x+dx));
                  const py = Math.min(h-1, Math.max(0, y+dy));
                  const idx = (py * w + px) * 4;
                  const intensity = Math.floor(((d[idx] + d[idx+1] + d[idx+2]) / 3) / (256/levels));
                  const b = buckets[Math.min(levels-1, intensity)];
                  b.r += d[idx]; b.g += d[idx+1]; b.b += d[idx+2]; b.count++;
                }
              }
              let maxCount = 0, maxIdx = 0;
              buckets.forEach((b, i) => { if (b.count > maxCount) { maxCount = b.count; maxIdx = i; } });
              const oi = (y * w + x) * 4;
              out[oi] = buckets[maxIdx].r / buckets[maxIdx].count;
              out[oi+1] = buckets[maxIdx].g / buckets[maxIdx].count;
              out[oi+2] = buckets[maxIdx].b / buckets[maxIdx].count;
              out[oi+3] = d[oi+3];
            }
          }
          ctx.putImageData(new ImageData(out, w, h), 0, 0);
          break;
        }
        case 'cartoon': {
          // Edge detect + median + color quantization
          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;
          const out = new Uint8ClampedArray(d.length);
          // Quantize colors
          for (let i = 0; i < d.length; i += 4) {
            out[i] = Math.round(d[i] / 64) * 64;
            out[i+1] = Math.round(d[i+1] / 64) * 64;
            out[i+2] = Math.round(d[i+2] / 64) * 64;
            out[i+3] = d[i+3];
          }
          ctx.putImageData(new ImageData(out, w, h), 0, 0);
          // Edge overlay
          const ked = [-1,-1,-1,-1,8,-1,-1,-1,-1];
          const edgeCanvas = document.createElement('canvas');
          edgeCanvas.width = w; edgeCanvas.height = h;
          const ec = edgeCanvas.getContext('2d');
          ec.drawImage(layer.canvas, 0, 0);
          this._applyConvolution(ec, 0, 0, w, h, ked, 1, 0);
          ctx.globalCompositeOperation = 'multiply';
          ctx.globalAlpha = 0.5;
          ctx.drawImage(edgeCanvas, 0, 0);
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 'vintage': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'sepia(0.4) contrast(0.9) brightness(1.05) saturate(0.8)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'cyberpunk': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'contrast(1.3) saturate(1.5) hue-rotate(180deg) brightness(0.9)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'watercolor': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'brightness(1.1) saturate(0.8) blur(1px)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'sketch': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'grayscale(1) contrast(1.5) brightness(1.1)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'pop-art': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'contrast(1.4) saturate(1.8) brightness(1.1)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'noir': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'grayscale(1) contrast(1.4) brightness(0.85)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
        case 'dreamy': {
          const temp = document.createElement('canvas');
          temp.width = w; temp.height = h;
          const tc = temp.getContext('2d');
          tc.filter = 'brightness(1.15) saturate(0.9) blur(0.8px) contrast(0.95)';
          tc.drawImage(layer.canvas, 0, 0);
          ctx.clearRect(0, 0, w, h);
          ctx.drawImage(temp, 0, 0);
          break;
        }
      }
      this._render();
      this._saveHistory(\`Filter: \${type}\`);
    }

    // --- Adjustment Layers ---
    _showAdjustDialog() {
      const modal = this.dom.modalOverlay;
      const box = this.dom.modalBox;
      box.innerHTML = \`
        <div style="font-weight:bold;margin-bottom:8px;font-size:13px;">Adjustments</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:4px;">
          \${['brightness-contrast','hue-saturation','levels','curves','color-balance','threshold','posterize'].map(a =>
            \`<button class="ve-adjust-item" data-adjust="\${a}" style="padding:6px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;font-size:11px;">\${a.replace(/-/g,' ').replace(/(^\w|\s\w)/g,m=>m.toUpperCase())}</button>\`
          ).join('')}
        </div>
        <div style="margin-top:8px;display:flex;gap:8px;align-items:center;flex-wrap:wrap;" class="ve-adjust-controls"></div>
        <div style="margin-top:8px;text-align:right;">
          <button class="ve-adjust-apply" style="padding:4px 12px;border:1px solid #0f3460;background:#0f3460;color:#e0e0e0;border-radius:3px;cursor:pointer;">Apply</button>
          <button class="ve-modal-close" style="padding:4px 12px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Close</button>
        </div>
      \`;
      modal.style.display = 'flex';
      let currentAdjust = null;
      let adjustParams = {};
      box.querySelectorAll('.ve-adjust-item').forEach(btn => {
        btn.addEventListener('click', () => {
          currentAdjust = btn.dataset.adjust;
          box.querySelectorAll('.ve-adjust-item').forEach(b => b.style.background = '#1a1a2e');
          btn.style.background = '#0f3460';
          this._buildAdjustControls(currentAdjust, box.querySelector('.ve-adjust-controls'), adjustParams);
        });
      });
      box.querySelector('.ve-adjust-apply').addEventListener('click', () => {
        if (currentAdjust) this._applyAdjustment(currentAdjust, adjustParams);
        modal.style.display = 'none';
      });
      box.querySelector('.ve-modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
    }

    _buildAdjustControls(type, container, params) {
      const controls = {
        'brightness-contrast': \`<label>Brightness: <input type="range" min="-100" max="100" value="0" class="ac-brightness" style="width:120px;"></label>
          <label>Contrast: <input type="range" min="-100" max="100" value="0" class="ac-contrast" style="width:120px;"></label>\`,
        'hue-saturation': \`<label>Hue: <input type="range" min="-180" max="180" value="0" class="ac-hue" style="width:120px;"></label>
          <label>Saturation: <input type="range" min="-100" max="100" value="0" class="ac-saturation" style="width:120px;"></label>
          <label>Lightness: <input type="range" min="-100" max="100" value="0" class="ac-lightness" style="width:120px;"></label>\`,
        'levels': \`<label>Shadows: <input type="range" min="0" max="255" value="0" class="ac-shadows" style="width:120px;"></label>
          <label>Midtones: <input type="range" min="0.1" max="9.9" step="0.1" value="1" class="ac-midtones" style="width:120px;"></label>
          <label>Highlights: <input type="range" min="0" max="255" value="255" class="ac-highlights" style="width:120px;"></label>\`,
        'curves': \`<div style="font-size:10px;">Click points on curve (simplified).</div>
          <label>Brightness: <input type="range" min="-100" max="100" value="0" class="ac-curve" style="width:120px;"></label>\`,
        'color-balance': \`<label>R: <input type="range" min="-100" max="100" value="0" class="ac-cb-r" style="width:120px;"></label>
          <label>G: <input type="range" min="-100" max="100" value="0" class="ac-cb-g" style="width:120px;"></label>
          <label>B: <input type="range" min="-100" max="100" value="0" class="ac-cb-b" style="width:120px;"></label>\`,
        'threshold': \`<label>Level: <input type="range" min="0" max="255" value="128" class="ac-threshold" style="width:120px;"></label>\`,
        'posterize': \`<label>Levels: <input type="range" min="2" max="32" value="4" class="ac-posterize" style="width:120px;"></label>\`
      };
      container.innerHTML = controls[type] || '';
      // Wire sliders to params
      container.querySelectorAll('input[type="range"]').forEach(inp => {
        const key = inp.className.replace('ac-', '');
        inp.addEventListener('input', () => { params[key] = parseFloat(inp.value); });
        params[key] = parseFloat(inp.value);
      });
    }

    _applyAdjustment(type, params) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const w = this.width, h = this.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      switch (type) {
        case 'brightness-contrast': {
          const b = params.brightness || 0;
          const c = params.contrast || 0;
          const factor = (259 * (c + 255)) / (255 * (259 - c));
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.min(255, Math.max(0, factor * (d[i] - 128) + 128 + b));
            d[i+1] = Math.min(255, Math.max(0, factor * (d[i+1] - 128) + 128 + b));
            d[i+2] = Math.min(255, Math.max(0, factor * (d[i+2] - 128) + 128 + b));
          }
          break;
        }
        case 'hue-saturation': {
          const hueShift = params.hue || 0;
          const satShift = params.saturation || 0;
          const lightShift = params.lightness || 0;
          for (let i = 0; i < d.length; i += 4) {
            let [h,s,l] = this._rgbToHSL(d[i], d[i+1], d[i+2]);
            h = (h + hueShift + 360) % 360;
            s = Math.min(100, Math.max(0, s + satShift));
            l = Math.min(100, Math.max(0, l + lightShift));
            const hex = this._HSLToHex(h,s,l);
            d[i] = parseInt(hex.slice(1,3),16);
            d[i+1] = parseInt(hex.slice(3,5),16);
            d[i+2] = parseInt(hex.slice(5,7),16);
          }
          break;
        }
        case 'levels': {
          const shadows = params.shadows || 0;
          const midtones = params.midtones || 1;
          const highlights = params.highlights || 255;
          for (let i = 0; i < d.length; i += 4) {
            for (let j = 0; j < 3; j++) {
              let v = d[i + j] / 255;
              v = Math.max(0, (v - shadows/255) / ((highlights - shadows)/255));
              v = Math.pow(v, 1 / midtones);
              d[i + j] = Math.min(255, Math.max(0, Math.round(v * 255)));
            }
          }
          break;
        }
        case 'curves': {
          const curve = params.curve || 0;
          for (let i = 0; i < d.length; i += 4) {
            for (let j = 0; j < 3; j++) {
              let v = d[i + j] / 255;
              v = v + curve / 255;
              d[i + j] = Math.min(255, Math.max(0, Math.round(v * 255)));
            }
          }
          break;
        }
        case 'color-balance': {
          const cr = params['cb-r'] || 0;
          const cg = params['cb-g'] || 0;
          const cb = params['cb-b'] || 0;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.min(255, Math.max(0, d[i] + cr));
            d[i+1] = Math.min(255, Math.max(0, d[i+1] + cg));
            d[i+2] = Math.min(255, Math.max(0, d[i+2] + cb));
          }
          break;
        }
        case 'threshold': {
          const level = params.threshold || 128;
          for (let i = 0; i < d.length; i += 4) {
            const gray = (d[i] + d[i+1] + d[i+2]) / 3;
            const val = gray > level ? 255 : 0;
            d[i] = d[i+1] = d[i+2] = val;
          }
          break;
        }
        case 'posterize': {
          const levels = params.posterize || 4;
          const step = 256 / levels;
          for (let i = 0; i < d.length; i += 4) {
            d[i] = Math.round(d[i] / step) * step;
            d[i+1] = Math.round(d[i+1] / step) * step;
            d[i+2] = Math.round(d[i+2] / step) * step;
          }
          break;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      this._render();
      this._saveHistory(\`Adjust: \${type}\`);
    }

    _rgbToHSL(r,g,b) {
      r /= 255; g /= 255; b /= 255;
      const mx = Math.max(r,g,b), mn = Math.min(r,g,b);
      let h = 0, s = 0, l = (mx+mn)/2;
      if (mx !== mn) {
        const d = mx-mn;
        s = l > 0.5 ? d/(2-mx-mn) : d/(mx+mn);
        switch(mx) {
          case r: h = ((g-b)/d+(g<b?6:0))*60; break;
          case g: h = ((b-r)/d+2)*60; break;
          case b: h = ((r-g)/d+4)*60; break;
        }
      }
      return [h, s*100, l*100];
    }

    // --- Export ---
    _showExportDialog() {
      const modal = this.dom.modalOverlay;
      const box = this.dom.modalBox;
      box.innerHTML = \`
        <div style="font-weight:bold;margin-bottom:8px;font-size:13px;">Export Image</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <label>Format:
            <select class="ve-export-format" style="background:#1a1a2e;color:#e0e0e0;border:1px solid #0f3460;border-radius:3px;padding:2px 8px;">
              <option value="png">PNG</option>
              <option value="jpeg">JPEG</option>
              <option value="webp">WebP</option>
            </select>
          </label>
          <label>Quality: <input type="range" class="ve-export-quality" min="0.1" max="1" step="0.02" value="\${this.exportQuality}" style="width:200px;"> <span class="ve-export-quality-label">\${Math.round(this.exportQuality*100)}%</span></label>
          <div style="display:flex;gap:4px;">
            <button class="ve-export-save" style="flex:1;padding:6px;border:1px solid #0f3460;background:#0f3460;color:#e0e0e0;border-radius:3px;cursor:pointer;">Save</button>
            <button class="ve-modal-close" style="padding:6px 12px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Cancel</button>
          </div>
        </div>
      \`;
      modal.style.display = 'flex';
      const qSlider = box.querySelector('.ve-export-quality');
      qSlider.addEventListener('input', () => {
        this.exportQuality = parseFloat(qSlider.value);
        box.querySelector('.ve-export-quality-label').textContent = Math.round(this.exportQuality * 100) + '%';
      });
      box.querySelector('.ve-export-save').addEventListener('click', () => {
        const fmt = box.querySelector('.ve-export-format').value;
        this._exportImage(fmt, this.exportQuality);
        modal.style.display = 'none';
      });
      box.querySelector('.ve-modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
    }

    _exportImage(format, quality) {
      // Composite all visible layers
      const out = document.createElement('canvas');
      out.width = this.width; out.height = this.height;
      const ctx = out.getContext('2d');
      this._drawCheckerboard(ctx);
      for (const l of this.layers) {
        if (!l.visible) continue;
        ctx.globalAlpha = l.opacity;
        ctx.globalCompositeOperation = l.blendMode;
        ctx.drawImage(l.canvas, 0, 0);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      let mimeType = 'image/png';
      if (format === 'jpeg') mimeType = 'image/jpeg';
      else if (format === 'webp') mimeType = 'image/webp';

      const dataUrl = out.toDataURL(mimeType, quality);
      const link = document.createElement('a');
      link.download = \`image.\${format}\`;
      link.href = dataUrl;
      link.click();
    }

    // --- Open ---
    _showOpenDialog() {
      const modal = this.dom.modalOverlay;
      const box = this.dom.modalBox;
      box.innerHTML = \`
        <div style="font-weight:bold;margin-bottom:8px;font-size:13px;">Open Image</div>
        <div style="display:flex;flex-direction:column;gap:8px;">
          <button class="ve-open-file" style="padding:8px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">From File...</button>
          <div style="display:flex;gap:4px;">
            <input type="text" class="ve-open-url" placeholder="Paste image URL..." style="flex:1;background:#1a1a2e;color:#e0e0e0;border:1px solid #0f3460;border-radius:3px;padding:4px 8px;">
            <button class="ve-open-url-btn" style="padding:4px 12px;border:1px solid #0f3460;background:#0f3460;color:#e0e0e0;border-radius:3px;cursor:pointer;">Load</button>
          </div>
          <button class="ve-modal-close" style="padding:4px 12px;border:1px solid #0f3460;background:#1a1a2e;color:#e0e0e0;border-radius:3px;cursor:pointer;">Cancel</button>
        </div>
      \`;
      modal.style.display = 'flex';

      box.querySelector('.ve-open-file').addEventListener('click', () => {
        const inp = document.createElement('input');
        inp.type = 'file'; inp.accept = 'image/*';
        inp.addEventListener('change', e => {
          if (e.target.files[0]) {
            const reader = new FileReader();
            reader.onload = (ev) => this._loadImage(ev.target.result);
            reader.readAsDataURL(e.target.files[0]);
            modal.style.display = 'none';
          }
        });
        inp.click();
      });

      box.querySelector('.ve-open-url-btn').addEventListener('click', () => {
        const url = box.querySelector('.ve-open-url').value.trim();
        if (url) { this._loadImage(url); modal.style.display = 'none'; }
      });

      box.querySelector('.ve-modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
    }

    _loadImage(src) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        this.width = img.width;
        this.height = img.height;
        this.dom.mainCanvas.width = this.width;
        this.dom.mainCanvas.height = this.height;
        this.dom.guideCanvas.width = this.width;
        this.dom.guideCanvas.height = this.height;
        this.dom.statusSize.textContent = \`\${this.width} × \${this.height}\`;
        this.layers = [];
        const layer = new Layer(this.width, this.height, 'Background', 0);
        layer.ctx.drawImage(img, 0, 0);
        layer.selected = true;
        this.layers.push(layer);
        this.activeLayerIndex = 0;
        this.history = [];
        this.historyIndex = -1;
        this.zoom = 1;
        this.panX = 0;
        this.panY = 0;
        this._updateCanvasTransform();
        this._saveHistory('Open image');
        this._render();
        this.dom.statusInfo.textContent = 'Opened: ' + (src.length > 50 ? src.slice(0, 50) + '...' : src);
      };
      img.onerror = () => {
        this.dom.statusInfo.textContent = 'Failed to load image';
      };
      img.src = src;
    }

    // --- Magic Wand ---
    _magicWand(sx, sy, tolerance) {
      const layer = this._getActiveLayer();
      if (!layer) return;
      tolerance = tolerance || 30;
      const ctx = layer.ctx;
      const w = this.width, h = this.height;
      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;
      const idx = (sy * w + sx) * 4;
      const tr = d[idx], tg = d[idx+1], tb = d[idx+2], ta = d[idx+3];

      const visited = new Uint8Array(w * h);
      const stack = [sx, sy];
      let minX = w, maxX = 0, minY = h, maxY = 0;

      while (stack.length > 0) {
        const cy = stack.pop();
        const cx = stack.pop();
        const pi = cy * w + cx;
        if (cx < 0 || cx >= w || cy < 0 || cy >= h || visited[pi]) continue;
        visited[pi] = 1;
        const di = pi * 4;
        if (Math.abs(d[di] - tr) > tolerance || Math.abs(d[di+1] - tg) > tolerance ||
            Math.abs(d[di+2] - tb) > tolerance || Math.abs(d[di+3] - ta) > tolerance) continue;
        minX = Math.min(minX, cx); maxX = Math.max(maxX, cx);
        minY = Math.min(minY, cy); maxY = Math.max(maxY, cy);
        stack.push(cx+1, cy, cx-1, cy, cx, cy+1, cx, cy-1);
      }

      this.selection = { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
      this._render();
    }

    // ─── Shape Drawing Tools ───────────────────────────────────
    drawRect(x, y, w, h, fillColor, strokeColor, strokeWidth) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      if (fillColor) { ctx.fillStyle = fillColor; ctx.fillRect(x, y, w, h); }
      if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = strokeWidth || 1; ctx.strokeRect(x, y, w, h); }
      ctx.restore();
      this._render();
    }

    drawCircle(cx, cy, r, fillColor, strokeColor, strokeWidth) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      if (fillColor) { ctx.fillStyle = fillColor; ctx.fill(); }
      if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = strokeWidth || 1; ctx.stroke(); }
      ctx.restore();
      this._render();
    }

    drawEllipse(cx, cy, rx, ry, fillColor, strokeColor, strokeWidth) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (fillColor) { ctx.fillStyle = fillColor; ctx.fill(); }
      if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = strokeWidth || 1; ctx.stroke(); }
      ctx.restore();
      this._render();
    }

    drawPolygon(cx, cy, sides, radius, fillColor, strokeColor, strokeWidth) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
        const px = cx + Math.cos(a) * radius;
        const py = cy + Math.sin(a) * radius;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      }
      ctx.closePath();
      if (fillColor) { ctx.fillStyle = fillColor; ctx.fill(); }
      if (strokeColor) { ctx.strokeStyle = strokeColor; ctx.lineWidth = strokeWidth || 1; ctx.stroke(); }
      ctx.restore();
      this._render();
    }

    drawLine(x1, y1, x2, y2, color, width) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.restore();
      this._render();
    }

    drawBezier(x1, y1, cx1, cy1, cx2, cy2, x2, y2, color, width) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.bezierCurveTo(cx1, cy1, cx2, cy2, x2, y2);
      ctx.stroke();
      ctx.restore();
      this._render();
    }

    drawArc(cx, cy, r, startAngle, endAngle, color, width) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = width || 1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(cx, cy, r, startAngle * Math.PI / 180, endAngle * Math.PI / 180);
      ctx.stroke();
      ctx.restore();
      this._render();
    }

    // ─── Text Tool ──────────────────────────────────────────────
    drawText(text, x, y, options) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const opts = options || {};
      ctx.save();
      if (opts.rotation) {
        ctx.translate(x, y);
        ctx.rotate(opts.rotation * Math.PI / 180);
        x = 0; y = 0;
      }
      const font = \`\${opts.style || ''} \${opts.weight || ''} \${opts.size || 16}px \${opts.font || 'Arial'}\`.trim();
      ctx.font = font;
      ctx.textAlign = opts.align || 'left';
      ctx.textBaseline = opts.baseline || 'top';
      if (opts.shadowColor) {
        ctx.shadowColor = opts.shadowColor;
        ctx.shadowBlur = opts.shadowBlur || 4;
        ctx.shadowOffsetX = opts.shadowOffsetX || 2;
        ctx.shadowOffsetY = opts.shadowOffsetY || 2;
      }
      ctx.globalAlpha = opts.opacity !== undefined ? opts.opacity : 1;
      const lines = text.split('\\n');
      const lineHeight = (opts.size || 16) * 1.2;
      if (opts.maxWidth) {
        const wrapped = [];
        for (const line of lines) {
          if (ctx.measureText(line).width <= opts.maxWidth) { wrapped.push(line); continue; }
          let cur = '';
          for (const ch of line) {
            const test = cur + ch;
            if (ctx.measureText(test).width > opts.maxWidth) { wrapped.push(cur); cur = ch; }
            else cur = test;
          }
          if (cur) wrapped.push(cur);
        }
        lines.splice(0, lines.length, ...wrapped);
      }
      for (let i = 0; i < lines.length; i++) {
        const ly = y + i * lineHeight;
        if (opts.stroke) {
          ctx.strokeStyle = opts.stroke;
          ctx.lineWidth = opts.strokeWidth || 1;
          ctx.strokeText(lines[i], x, ly);
        }
        if (opts.color) {
          ctx.fillStyle = opts.color;
          ctx.fillText(lines[i], x, ly);
        }
      }
      ctx.restore();
      this._render();
    }

    // ─── Procedural Pattern Generator ───────────────────────────
    fillGradient(type, x1, y1, x2, y2, colorStops) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      let grad;
      if (type === 'radial') {
        const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2;
        const r = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) / 2;
        grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      } else {
        grad = ctx.createLinearGradient(x1, y1, x2, y2);
      }
      for (const stop of colorStops) {
        grad.addColorStop(stop.pos, stop.color);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      this._render();
    }

    fillCheckerboard(size, color1, color2) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const s = size || 32;
      const c1 = color1 || '#ffffff';
      const c2 = color2 || '#cccccc';
      for (let y = 0; y < this.height; y += s) {
        for (let x = 0; x < this.width; x += s) {
          ctx.fillStyle = ((x / s + y / s) % 2 === 0) ? c1 : c2;
          ctx.fillRect(x, y, s, s);
        }
      }
      this._render();
    }

    fillNoise(scale, seed) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const s = scale || 32;
      const imgData = ctx.createImageData(this.width, this.height);
      const d = imgData.data;
      const hash = seed || 12345;
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          const gx = Math.floor(x / s);
          const gy = Math.floor(y / s);
          const fx = (x % s) / s;
          const fy = (y % s) / s;
          const v00 = this._hash11(gx + gy * 9973 + hash);
          const v10 = this._hash11(gx + 1 + gy * 9973 + hash);
          const v01 = this._hash11(gx + (gy + 1) * 9973 + hash);
          const v11 = this._hash11(gx + 1 + (gy + 1) * 9973 + hash);
          const ix = this._smoothstep(fx);
          const iy = this._smoothstep(fy);
          const v = this._lerp(this._lerp(v00, v10, ix), this._lerp(v01, v11, ix), iy);
          const c = Math.round(v * 255);
          const i = (y * this.width + x) * 4;
          d[i] = d[i + 1] = d[i + 2] = c;
          d[i + 3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      this._render();
    }

    _hash11(n) {
      n = ((n << 13) ^ n) & 0x7FFFFFFF;
      return ((n * (n * n * 15731 + 789221) + 1376312589) & 0x7FFFFFFF) / 0x7FFFFFFF;
    }

    _smoothstep(t) {
      return t * t * (3 - 2 * t);
    }

    _lerp(a, b, t) {
      return a + (b - a) * t;
    }

    fillVoronoi(points, colors) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const imgData = ctx.createImageData(this.width, this.height);
      const d = imgData.data;
      const pts = points || this._generateVoronoiPoints(20);
      const cols = colors || pts.map(() => {
        const hue = Math.random() * 360;
        return \`hsl(\${hue}, 70%, 60%)\`;
      });
      for (let y = 0; y < this.height; y++) {
        for (let x = 0; x < this.width; x++) {
          let minDist = Infinity, minIdx = 0;
          for (let i = 0; i < pts.length; i++) {
            const dx = x - pts[i][0], dy = y - pts[i][1];
            const dist = dx * dx + dy * dy;
            if (dist < minDist) { minDist = dist; minIdx = i; }
          }
          const col = cols[minIdx % cols.length];
          const r = parseInt(col.slice(1,3),16) || 100;
          const g = parseInt(col.slice(3,5),16) || 100;
          const b = parseInt(col.slice(5,7),16) || 100;
          const i = (y * this.width + x) * 4;
          d[i] = r; d[i+1] = g; d[i+2] = b; d[i+3] = 255;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      this._render();
    }

    _generateVoronoiPoints(count) {
      const pts = [];
      for (let i = 0; i < count; i++) {
        pts.push([Math.random() * this.width, Math.random() * this.height]);
      }
      return pts;
    }

    fillColorRamp(colors, direction) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      const ctx = layer.ctx;
      const isHorizontal = direction !== 'vertical';
      const grad = ctx.createLinearGradient(0, 0, isHorizontal ? this.width : 0, isHorizontal ? 0 : this.height);
      for (let i = 0; i < colors.length; i++) {
        grad.addColorStop(i / (colors.length - 1 || 1), colors[i]);
      }
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.width, this.height);
      this._render();
    }

    // ─── Primitive Compositor ───────────────────────────────────
    composePrimitives(instructions) {
      const layer = this._getActiveLayer();
      if (!layer || layer.locked) return;
      for (const inst of instructions) {
        const ctx = layer.ctx;
        ctx.save();
        if (inst.rotation) {
          const cx = inst.x + (inst.w || 0) / 2;
          const cy = inst.y + (inst.h || 0) / 2;
          ctx.translate(cx, cy);
          ctx.rotate(inst.rotation * Math.PI / 180);
          ctx.translate(-cx, -cy);
        }
        ctx.globalAlpha = inst.opacity !== undefined ? inst.opacity : 1;
        switch (inst.type) {
          case 'rect':
            if (inst.fill) { ctx.fillStyle = inst.fill; ctx.fillRect(inst.x, inst.y, inst.w, inst.h); }
            if (inst.stroke) { ctx.strokeStyle = inst.stroke; ctx.lineWidth = inst.strokeWidth || 1; ctx.strokeRect(inst.x, inst.y, inst.w, inst.h); }
            break;
          case 'circle':
            ctx.beginPath();
            ctx.arc(inst.x, inst.y, inst.r || 0, 0, Math.PI * 2);
            if (inst.fill) { ctx.fillStyle = inst.fill; ctx.fill(); }
            if (inst.stroke) { ctx.strokeStyle = inst.stroke; ctx.lineWidth = inst.strokeWidth || 1; ctx.stroke(); }
            break;
          case 'ellipse':
            ctx.beginPath();
            ctx.ellipse(inst.x, inst.y, inst.rx || 0, inst.ry || 0, 0, 0, Math.PI * 2);
            if (inst.fill) { ctx.fillStyle = inst.fill; ctx.fill(); }
            if (inst.stroke) { ctx.strokeStyle = inst.stroke; ctx.lineWidth = inst.strokeWidth || 1; ctx.stroke(); }
            break;
          case 'polygon':
            ctx.beginPath();
            const sides = inst.sides || 3;
            const rad = inst.radius || Math.min(inst.w || 50, inst.h || 50) / 2;
            for (let i = 0; i < sides; i++) {
              const a = (i / sides) * Math.PI * 2 - Math.PI / 2;
              const px = inst.x + Math.cos(a) * rad;
              const py = inst.y + Math.sin(a) * rad;
              i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
            }
            ctx.closePath();
            if (inst.fill) { ctx.fillStyle = inst.fill; ctx.fill(); }
            if (inst.stroke) { ctx.strokeStyle = inst.stroke; ctx.lineWidth = inst.strokeWidth || 1; ctx.stroke(); }
            break;
          case 'line':
            ctx.beginPath();
            ctx.moveTo(inst.x1 || inst.x, inst.y1 || inst.y);
            ctx.lineTo(inst.x2 || inst.x + (inst.w || 100), inst.y2 || inst.y + (inst.h || 0));
            ctx.strokeStyle = inst.stroke || inst.fill || '#000';
            ctx.lineWidth = inst.strokeWidth || 1;
            ctx.stroke();
            break;
          case 'text':
            if (inst.text) {
              ctx.font = \`\${inst.weight || ''} \${inst.size || 16}px \${inst.font || 'Arial'}\`.trim();
              ctx.textAlign = inst.align || 'left';
              ctx.textBaseline = inst.baseline || 'top';
              if (inst.fill) { ctx.fillStyle = inst.fill; ctx.fillText(inst.text, inst.x, inst.y); }
              if (inst.stroke) { ctx.strokeStyle = inst.stroke; ctx.lineWidth = inst.strokeWidth || 1; ctx.strokeText(inst.text, inst.x, inst.y); }
            }
            break;
        }
        ctx.restore();
      }
      this._render();
    }

    composePreset(name) {
      const presets = {
        elephant: [
          { type: 'ellipse', x: 200, y: 200, rx: 120, ry: 80, fill: '#888' },
          { type: 'circle', x: 340, y: 160, r: 50, fill: '#888' },
          { type: 'rect', x: 180, y: 270, w: 30, h: 70, fill: '#666' },
          { type: 'rect', x: 310, y: 270, w: 30, h: 70, fill: '#666' },
          { type: 'rect', x: 220, y: 280, w: 25, h: 60, fill: '#666' },
          { type: 'rect', x: 275, y: 280, w: 25, h: 60, fill: '#666' },
          { type: 'polygon', x: 350, y: 130, sides: 3, radius: 35, fill: '#888' },
          { type: 'polygon', x: 350, y: 210, sides: 3, radius: 35, fill: '#888' },
          { type: 'ellipse', x: 100, y: 200, rx: 80, ry: 20, fill: '#888' },
          { type: 'circle', x: 355, y: 150, r: 8, fill: '#fff' },
          { type: 'circle', x: 355, y: 150, r: 4, fill: '#000' },
        ],
        cat: [
          { type: 'circle', x: 200, y: 150, r: 60, fill: '#ff9933' },
          { type: 'ellipse', x: 200, y: 260, rx: 55, ry: 70, fill: '#ff9933' },
          { type: 'polygon', x: 155, y: 90, sides: 3, radius: 30, fill: '#ff9933' },
          { type: 'polygon', x: 245, y: 90, sides: 3, radius: 30, fill: '#ff9933' },
          { type: 'circle', x: 180, y: 140, r: 6, fill: '#fff' },
          { type: 'circle', x: 220, y: 140, r: 6, fill: '#fff' },
          { type: 'circle', x: 180, y: 140, r: 3, fill: '#000' },
          { type: 'circle', x: 220, y: 140, r: 3, fill: '#000' },
          { type: 'ellipse', x: 200, y: 165, rx: 5, ry: 3, fill: '#ff6699' },
          { type: 'line', x1: 200, y1: 170, x2: 200, y2: 185, stroke: '#000', strokeWidth: 2 },
          { type: 'line', x1: 160, y1: 200, x2: 140, y2: 210, stroke: '#000', strokeWidth: 1.5 },
          { type: 'line', x1: 240, y1: 200, x2: 260, y2: 210, stroke: '#000', strokeWidth: 1.5 },
          { type: 'ellipse', x: 200, y: 210, rx: 30, ry: 15, fill: '#ffcc66' },
        ],
        car: [
          { type: 'rect', x: 100, y: 180, w: 280, h: 70, fill: '#e33', stroke: '#900', strokeWidth: 2 },
          { type: 'rect', x: 130, y: 140, w: 200, h: 50, fill: '#f55', stroke: '#900', strokeWidth: 2 },
          { type: 'rect', x: 140, y: 150, w: 80, h: 30, fill: '#aaf' },
          { type: 'rect', x: 240, y: 150, w: 70, h: 30, fill: '#aaf' },
          { type: 'circle', x: 160, y: 260, r: 30, fill: '#333', stroke: '#111', strokeWidth: 2 },
          { type: 'circle', x: 330, y: 260, r: 30, fill: '#333', stroke: '#111', strokeWidth: 2 },
          { type: 'circle', x: 160, y: 260, r: 15, fill: '#888' },
          { type: 'circle', x: 330, y: 260, r: 15, fill: '#888' },
          { type: 'rect', x: 95, y: 195, w: 20, h: 40, fill: '#f44' },
          { type: 'rect', x: 365, y: 195, w: 20, h: 40, fill: '#f44' },
        ],
        house: [
          { type: 'rect', x: 150, y: 200, w: 200, h: 160, fill: '#d4a373', stroke: '#8b6914', strokeWidth: 2 },
          { type: 'polygon', x: 250, y: 100, sides: 3, radius: 130, fill: '#c75b39', stroke: '#8b2500', strokeWidth: 2 },
          { type: 'rect', x: 215, y: 280, w: 70, h: 80, fill: '#5c3a1e', stroke: '#3a220e', strokeWidth: 2 },
          { type: 'rect', x: 160, y: 220, w: 40, h: 40, fill: '#add8e6', stroke: '#555', strokeWidth: 1 },
          { type: 'rect', x: 300, y: 220, w: 40, h: 40, fill: '#add8e6', stroke: '#555', strokeWidth: 1 },
          { type: 'circle', x: 180, y: 240, r: 3, fill: '#fff' },
          { type: 'circle', x: 320, y: 240, r: 3, fill: '#fff' },
          { type: 'circle', x: 250, y: 170, r: 6, fill: '#fff' },
        ],
        tree: [
          { type: 'rect', x: 235, y: 280, w: 30, h: 80, fill: '#8b4513', stroke: '#5c2e0a', strokeWidth: 1 },
          { type: 'circle', x: 250, y: 220, r: 60, fill: '#228b22' },
          { type: 'circle', x: 250, y: 170, r: 50, fill: '#2ecc40' },
          { type: 'circle', x: 250, y: 130, r: 40, fill: '#33d655' },
          { type: 'circle', x: 210, y: 200, r: 35, fill: '#1e7e1e' },
          { type: 'circle', x: 290, y: 200, r: 35, fill: '#1e7e1e' },
        ],
        human: [
          { type: 'circle', x: 250, y: 80, r: 40, fill: '#f5cba7', stroke: '#d4a373', strokeWidth: 2 },
          { type: 'line', x1: 250, y1: 120, x2: 250, y2: 280, stroke: '#555', strokeWidth: 6 },
          { type: 'line', x1: 250, y1: 160, x2: 190, y2: 230, stroke: '#555', strokeWidth: 5 },
          { type: 'line', x1: 250, y1: 160, x2: 310, y2: 230, stroke: '#555', strokeWidth: 5 },
          { type: 'line', x1: 250, y1: 280, x2: 200, y2: 380, stroke: '#555', strokeWidth: 5 },
          { type: 'line', x1: 250, y1: 280, x2: 300, y2: 380, stroke: '#555', strokeWidth: 5 },
          { type: 'circle', x: 240, y: 70, r: 4, fill: '#333' },
          { type: 'circle', x: 260, y: 70, r: 4, fill: '#333' },
          { type: 'ellipse', x: 250, y: 85, rx: 6, ry: 3, fill: '#e74c3c' },
        ],
      };
      const instructions = presets[name];
      if (!instructions) { console.warn('Unknown preset: ' + name); return; }
      this.composePrimitives(instructions);
    }

    // ─── Public API ---
    setTool(tool) { this.activeTool = tool; this._updateCursor(); }
    setForeColor(color) { this._setForeColor(color); }
    setBackColor(color) { this._setBackColor(color); }
    getZoom() { return this.zoom; }
    setZoom(z) { this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, z)); this._updateCanvasTransform(); }
    getCompositeCanvas() {
      const c = document.createElement('canvas');
      c.width = this.width; c.height = this.height;
      const ctx = c.getContext('2d');
      this._drawCheckerboard(ctx);
      for (const l of this.layers) {
        if (!l.visible) continue;
        ctx.globalAlpha = l.opacity;
        ctx.globalCompositeOperation = l.blendMode;
        ctx.drawImage(l.canvas, 0, 0);
      }
      return c;
    }
    resize(w, h) {
      this.width = w; this.height = h;
      this.dom.mainCanvas.width = w; this.dom.mainCanvas.height = h;
      this.dom.guideCanvas.width = w; this.dom.guideCanvas.height = h;
      this.dom.statusSize.textContent = \`\${w} × \${h}\`;
      this.layers.forEach(l => l.resize(w, h));
      this._updateCanvasTransform();
    }
    exportImage(format, quality) {
      this._exportImage(format || 'png', quality || this.exportQuality);
    }
    exportPNG() {
      this.exportImage('png');
    }
    destroy() {
      this.container.innerHTML = '';
      instance = null;
    }
  }

  // Expose globally
  window.VENGIANCE_ImageEditor = VENGIANCE_ImageEditor;

  // ─── AI Panel Command Registration ──────────────────────────
  if (!window.VENGIANCE) window.VENGIANCE = {};
  window.VENGIANCE.drawShape = function(type, params) {
    const editor = instance;
    if (!editor) { console.warn('VENGIANCE Image Editor not initialized'); return; }
    switch (type) {
      case 'rect': editor.drawRect(params.x, params.y, params.w, params.h, params.fill, params.stroke, params.strokeWidth); break;
      case 'circle': editor.drawCircle(params.cx, params.cy, params.r, params.fill, params.stroke, params.strokeWidth); break;
      case 'ellipse': editor.drawEllipse(params.cx, params.cy, params.rx, params.ry, params.fill, params.stroke, params.strokeWidth); break;
      case 'polygon': editor.drawPolygon(params.cx, params.cy, params.sides, params.radius, params.fill, params.stroke, params.strokeWidth); break;
      case 'line': editor.drawLine(params.x1, params.y1, params.x2, params.y2, params.color, params.width); break;
      case 'bezier': editor.drawBezier(params.x1, params.y1, params.cx1, params.cy1, params.cx2, params.cy2, params.x2, params.y2, params.color, params.width); break;
      case 'arc': editor.drawArc(params.cx, params.cy, params.r, params.startAngle, params.endAngle, params.color, params.width); break;
    }
  };
  window.VENGIANCE.drawText = function(text, x, y, options) {
    const editor = instance;
    if (!editor) return;
    editor.drawText(text, x, y, options);
  };
  window.VENGIANCE.fillPattern = function(type, params) {
    const editor = instance;
    if (!editor) return;
    switch (type) {
      case 'gradient': editor.fillGradient(params.subtype, params.x1, params.y1, params.x2, params.y2, params.stops); break;
      case 'checkerboard': editor.fillCheckerboard(params.size, params.color1, params.color2); break;
      case 'noise': editor.fillNoise(params.scale, params.seed); break;
      case 'voronoi': editor.fillVoronoi(params.points, params.colors); break;
      case 'ramp': editor.fillColorRamp(params.colors, params.direction); break;
    }
  };
  window.VENGIANCE.composePreset = function(name) {
    const editor = instance;
    if (!editor) return;
    editor.composePreset(name);
  };
  window.VENGIANCE.exportImage = function() {
    const editor = instance;
    if (!editor) return;
    editor.exportPNG();
  };
  window.VENGIANCE.drawShapeList = function(instructions) {
    const editor = instance;
    if (!editor) return;
    editor.composePrimitives(instructions);
  };

  // Initialize if container exists
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
      const el = document.getElementById('vengiance-image-editor');
      if (el) new VENGIANCE_ImageEditor().init(el);
    });
  } else {
    const el = document.getElementById('vengiance-image-editor');
    if (el) new VENGIANCE_ImageEditor().init(el);
  }

  console.log(\`VENGIANCE Image Editor v\${VERSION} loaded\`);
})();
`;
}

export { generateImageEditorJS };
export function generateJS() { return generateImageEditorJS(); }
