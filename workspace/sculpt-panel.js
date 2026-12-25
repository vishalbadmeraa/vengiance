// Sculpt Panel — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateSculptPanelJS() {
  return `
/**
 * VENGIANCE_SculptPanel — Sculpting Controls Panel
 * 12 brush types, full stroke/symmetry/dyntopo/remesh/mask/face-sets/mirror/multires/undo
 */

class VENGIANCE_SculptPanel {
  constructor() {
    this.container = null;
    this.activeBrush = 'draw';
    this.settings = {
      radius: 50, strength: 0.5, autosmooth: 0.3, hardness: 0.8,
      brushTexture: 'perlin', strokeMethod: 'space',
      spacing: 25, airbrushRate: 0.1,
      symmetryX: true, symmetryY: false, symmetryZ: false,
      radialCount: 4, radialEnabled: false,
      dyntopo: false, detailSize: 10, detailMethod: 'relative',
      collapseEdges: true,
      voxelSize: 2, adaptive: false, preserveSharp: true,
      smoothNormals: true, flipQuad: false,
      jitter: 0.05,
      mirrorX: false, mirrorY: false, mirrorZ: false,
    };
    this.multiresLevels = 0;
    this.undoHistory = [];
    this.maskActive = false;
    this.faceSetsVisualize = true;
    this.falloffPoints = [
      { x: 0, y: 1 }, { x: 0.25, y: 0.75 },
      { x: 0.5, y: 0.4 }, { x: 0.75, y: 0.15 }, { x: 1, y: 0 }
    ];
  }

  init(container) {
    this.container = container;
    container.innerHTML = '';
    container.classList.add('vengiance-sculpt-panel');
    const style = document.createElement('style');
    style.textContent = VENGIANCE_SculptPanel.STYLES;
    document.head.appendChild(style);

    const sections = [
      this._renderBrushGrid(),
      this._renderBrushSettings(),
      this._renderBrushTexture(),
      this._renderStrokeMethod(),
      this._renderSymmetry(),
      this._renderDyntopo(),
      this._renderRemesh(),
      this._renderMaskMenu(),
      this._renderFaceSets(),
      this._renderStrokeOptions(),
      this._renderMirror(),
      this._renderMultiresolution(),
      this._renderUndoHistory(),
    ];

    const scroll = document.createElement('div');
    scroll.className = 'vsp-scroll';
    sections.forEach(s => scroll.appendChild(s));
    container.appendChild(scroll);

    this._updateAll();
    this._simulateUndoHistory();
  }

  /* ─── Brush Grid ─── */
  _renderBrushGrid() {
    const brushes = [
      ['draw', '✏️'], ['smooth', '🫳'], ['clay', '🧱'], ['flatten', '📏'],
      ['inflate', '🎈'], ['pinch', '🤏'], ['grab', '✊'], ['crease', '🔻'],
      ['scrape', '🗡️'], ['fill', '🪣'], ['snake-hook', '🐍'], ['rotate', '🔄'],
    ];
    const sec = this._section('Brushes');
    const grid = sec.appendChild(document.createElement('div'));
    grid.className = 'vsp-brush-grid';
    brushes.forEach(([id, icon]) => {
      const btn = document.createElement('button');
      btn.className = 'vsp-brush-btn' + (id === this.activeBrush ? ' active' : '');
      btn.dataset.brush = id;
      btn.innerHTML = \`<span class="vsp-brush-icon">\${icon}</span><span class="vsp-brush-name">\${id.charAt(0).toUpperCase() + id.slice(1).replace('-', ' ')}</span>\`;
      btn.addEventListener('click', () => {
        this.activeBrush = id;
        grid.querySelectorAll('.vsp-brush-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      });
      grid.appendChild(btn);
    });
    return sec;
  }

  /* ─── Brush Settings ─── */
  _renderBrushSettings() {
    const sec = this._section('Brush Settings');
    const items = [
      ['Radius', 'radius', 10, 200, 1, 'px'],
      ['Strength', 'strength', 0, 1, 0.01, ''],
      ['Autosmooth', 'autosmooth', 0, 1, 0.01, ''],
      ['Hardness', 'hardness', 0, 1, 0.01, ''],
    ];
    items.forEach(([label, key, min, max, step, unit]) => {
      const row = sec.appendChild(document.createElement('div'));
      row.className = 'vsp-row';
      const lbl = row.appendChild(document.createElement('label'));
      lbl.textContent = label;
      const val = row.appendChild(document.createElement('span'));
      val.className = 'vsp-val';
      const inp = row.appendChild(document.createElement('input'));
      inp.type = 'range';
      inp.min = min; inp.max = max; inp.step = step;
      inp.value = this.settings[key];
      inp.addEventListener('input', () => {
        this.settings[key] = parseFloat(inp.value);
        val.textContent = unit ? inp.value + unit : parseFloat(inp.value).toFixed(2);
      });
    });
    return sec;
  }

  /* ─── Brush Texture ─── */
  _renderBrushTexture() {
    const sec = this._section('Brush Texture');
    const row = sec.appendChild(document.createElement('div'));
    row.className = 'vsp-row';
    const sel = document.createElement('select');
    sel.className = 'vsp-select';
    ['perlin', 'voronoi', 'spots', 'none'].forEach(t => {
      const o = document.createElement('option');
      o.value = t; o.textContent = t.charAt(0).toUpperCase() + t.slice(1);
      if (t === this.settings.brushTexture) o.selected = true;
      sel.appendChild(o);
    });
    sel.addEventListener('change', () => { this.settings.brushTexture = sel.value; });
    const lbl = document.createElement('label');
    lbl.textContent = 'Noise Pattern';
    row.appendChild(lbl);
    row.appendChild(sel);
    return sec;
  }

  /* ─── Stroke Method ─── */
  _renderStrokeMethod() {
    const sec = this._section('Stroke Method');
    const methods = ['Space', 'Airbrush', 'Anchor', 'Drag Dot', 'Line', 'Curve'];
    const row = sec.appendChild(document.createElement('div'));
    row.className = 'vsp-row vsp-row-wrap';
    methods.forEach(m => {
      const id = m.toLowerCase().replace(/\s+/g, '-');
      const btn = document.createElement('button');
      btn.className = 'vsp-chip' + (id === this.settings.strokeMethod ? ' active' : '');
      btn.textContent = m;
      btn.dataset.method = id;
      btn.addEventListener('click', () => {
        this.settings.strokeMethod = id;
        row.querySelectorAll('.vsp-chip').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this._toggleStrokeExtras(id);
      });
      row.appendChild(btn);
    });

    const extraRow = sec.appendChild(document.createElement('div'));
    extraRow.className = 'vsp-row vsp-extra';
    extraRow.id = 'vsp-stroke-extra';
    const lbl1 = document.createElement('label');
    lbl1.textContent = 'Spacing %';
    const inp1 = document.createElement('input');
    inp1.type = 'range'; inp1.min = 1; inp1.max = 100; inp1.step = 1;
    inp1.value = this.settings.spacing;
    inp1.addEventListener('input', () => { this.settings.spacing = +inp1.value; });
    const lbl2 = document.createElement('label');
    lbl2.textContent = 'Rate';
    const inp2 = document.createElement('input');
    inp2.type = 'range'; inp2.min = 0.01; inp2.max = 1; inp2.step = 0.01; inp2.value = this.settings.airbrushRate;
    inp2.addEventListener('input', () => { this.settings.airbrushRate = +inp2.value; });
    extraRow.append(lbl1, inp1, lbl2, inp2);
    return sec;
  }

  _toggleStrokeExtras(id) {
    const extra = document.getElementById('vsp-stroke-extra');
    if (!extra) return;
    const isAirbrush = id === 'airbrush';
    extra.querySelectorAll('label, input').forEach((el, i) => {
      el.style.display = (i < 2 && !isAirbrush) || (i >= 2 && isAirbrush) ? '' : 'none';
    });
  }

  /* ─── Symmetry ─── */
  _renderSymmetry() {
    const sec = this._section('Symmetry');
    const axes = ['X', 'Y', 'Z'];
    const mainRow = sec.appendChild(document.createElement('div'));
    mainRow.className = 'vsp-row';
    axes.forEach(a => {
      const key = 'symmetry' + a;
      const lbl = document.createElement('label');
      lbl.textContent = a;
      const tog = document.createElement('input');
      tog.type = 'checkbox'; tog.className = 'vsp-toggle';
      tog.checked = this.settings[key];
      tog.addEventListener('change', () => { this.settings[key] = tog.checked; });
      mainRow.append(lbl, tog);
    });
    const radRow = sec.appendChild(document.createElement('div'));
    radRow.className = 'vsp-row';
    const rlbl = document.createElement('label');
    rlbl.textContent = 'Radial';
    const rtog = document.createElement('input');
    rtog.type = 'checkbox'; rtog.className = 'vsp-toggle';
    rtog.checked = this.settings.radialEnabled;
    rtog.addEventListener('change', () => { this.settings.radialEnabled = rtog.checked; });
    const rinp = document.createElement('input');
    rinp.type = 'range'; rinp.min = 2; rinp.max = 16; rinp.step = 1;
    rinp.value = this.settings.radialCount;
    rinp.addEventListener('input', () => { this.settings.radialCount = +rinp.value; });
    const rval = document.createElement('span');
    rval.className = 'vsp-val';
    rinp.addEventListener('input', () => { rval.textContent = rinp.value; });
    radRow.append(rlbl, rtog, rinp, rval);
    return sec;
  }

  /* ─── Dyntopo ─── */
  _renderDyntopo() {
    const sec = this._section('Dyntopo');
    const row1 = sec.appendChild(document.createElement('div'));
    row1.className = 'vsp-row';
    const tog = document.createElement('input');
    tog.type = 'checkbox'; tog.className = 'vsp-toggle'; tog.checked = this.settings.dyntopo;
    tog.addEventListener('change', () => {
      this.settings.dyntopo = tog.checked;
      document.querySelectorAll('.vsp-dyntopo-extra').forEach(e => e.style.display = tog.checked ? '' : 'none');
    });
    const lbl = document.createElement('label');
    lbl.textContent = 'Enable Dyntopo';
    row1.append(tog, lbl);

    const extras = [
      ['Detail Size', 'detailSize', 1, 100, 1, 'px'],
      ['Detail Method', 'detailMethod', null, null, null, null, ['relative', 'constant', 'brush']],
    ];
    extras.forEach(([label, key, min, max, step, unit, opts]) => {
      const row = sec.appendChild(document.createElement('div'));
      row.className = 'vsp-row vsp-dyntopo-extra';
      const l = document.createElement('label');
      l.textContent = label;
      row.appendChild(l);
      if (opts) {
        const sel = document.createElement('select');
        sel.className = 'vsp-select';
        opts.forEach(o => {
          const opt = document.createElement('option');
          opt.value = o; opt.textContent = o.charAt(0).toUpperCase() + o.slice(1);
          if (o === this.settings[key]) opt.selected = true;
          sel.appendChild(opt);
        });
        sel.addEventListener('change', () => { this.settings[key] = sel.value; });
        row.appendChild(sel);
      } else {
        const inp = document.createElement('input');
        inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step;
        inp.value = this.settings[key];
        inp.addEventListener('input', () => { this.settings[key] = +inp.value; });
        const val = document.createElement('span');
        val.className = 'vsp-val';
        inp.addEventListener('input', () => { val.textContent = inp.value + (unit || ''); });
        row.append(inp, val);
      }
    });

    const ceRow = sec.appendChild(document.createElement('div'));
    ceRow.className = 'vsp-row vsp-dyntopo-extra';
    const cetog = document.createElement('input');
    cetog.type = 'checkbox'; cetog.className = 'vsp-toggle'; cetog.checked = this.settings.collapseEdges;
    cetog.addEventListener('change', () => { this.settings.collapseEdges = cetog.checked; });
    const celbl = document.createElement('label');
    celbl.textContent = 'Collapse Edges';
    ceRow.append(cetog, celbl);
    return sec;
  }

  /* ─── Remesh ─── */
  _renderRemesh() {
    const sec = this._section('Remesh');
    const sliders = [
      ['Voxel Size', 'voxelSize', 0.5, 10, 0.1, ''],
    ];
    sliders.forEach(([label, key, min, max, step, unit]) => {
      const row = sec.appendChild(document.createElement('div'));
      row.className = 'vsp-row';
      const l = document.createElement('label');
      l.textContent = label;
      const inp = document.createElement('input');
      inp.type = 'range'; inp.min = min; inp.max = max; inp.step = step;
      inp.value = this.settings[key];
      inp.addEventListener('input', () => { this.settings[key] = +inp.value; });
      const val = document.createElement('span');
      val.className = 'vsp-val';
      inp.addEventListener('input', () => { val.textContent = parseFloat(inp.value).toFixed(1); });
      row.append(l, inp, val);
    });

    const toggles = [
      ['Adaptive', 'adaptive'], ['Preserve Sharp', 'preserveSharp'],
      ['Smooth Normals', 'smoothNormals'], ['Flip Quad', 'flipQuad'],
    ];
    const togRow = sec.appendChild(document.createElement('div'));
    togRow.className = 'vsp-row';
    toggles.forEach(([label, key]) => {
      const tog = document.createElement('input');
      tog.type = 'checkbox'; tog.className = 'vsp-toggle'; tog.checked = this.settings[key];
      tog.addEventListener('change', () => { this.settings[key] = tog.checked; });
      const lbl = document.createElement('label');
      lbl.textContent = label;
      togRow.append(tog, lbl);
    });

    const btnRow = sec.appendChild(document.createElement('div'));
    btnRow.className = 'vsp-row';
    const btn = document.createElement('button');
    btn.className = 'vsp-btn';
    btn.textContent = 'Remesh Now';
    btnRow.appendChild(btn);

    const btn2 = document.createElement('button');
    btn2.className = 'vsp-btn';
    btn2.textContent = 'Apply Voxel Size';
    btnRow.appendChild(btn2);
    return sec;
  }

  /* ─── Mask Menu ─── */
  _renderMaskMenu() {
    const sec = this._section('Mask');
    const actions = [
      ['Box Mask', 'box'], ['Lasso Mask', 'lasso'],
      ['Invert Mask', 'invert'], ['Clear Mask', 'clear'],
      ['Mask by Color', 'color'], ['Extract Mask', 'extract'],
      ['Smooth Mask', 'smooth'],
    ];
    const row = sec.appendChild(document.createElement('div'));
    row.className = 'vsp-row vsp-row-wrap';
    actions.forEach(([label, id]) => {
      const btn = document.createElement('button');
      btn.className = 'vsp-chip';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        this.container.dispatchEvent(new CustomEvent('vengiance:mask', { detail: { action: id } }));
      });
      row.appendChild(btn);
    });

    const visRow = sec.appendChild(document.createElement('div'));
    visRow.className = 'vsp-row';
    const vtog = document.createElement('input');
    vtog.type = 'checkbox'; vtog.className = 'vsp-toggle'; vtog.checked = this.maskActive;
    vtog.addEventListener('change', () => { this.maskActive = vtog.checked; });
    const vlbl = document.createElement('label');
    vlbl.textContent = 'Show Mask Overlay';
    visRow.append(vtog, vlbl);
    return sec;
  }

  /* ─── Face Sets ─── */
  _renderFaceSets() {
    const sec = this._section('Face Sets');
    const actions = [
      ['Face Set From Masked', 'from-masked'],
      ['Grow', 'grow'], ['Shrink', 'shrink'],
      ['Extract', 'extract'], ['Visualize', 'visualize'],
    ];
    const row = sec.appendChild(document.createElement('div'));
    row.className = 'vsp-row vsp-row-wrap';
    actions.forEach(([label, id]) => {
      const btn = document.createElement('button');
      btn.className = 'vsp-chip';
      btn.textContent = label;
      if (id === 'visualize') {
        btn.classList.add('active');
        const tog = document.createElement('input');
        tog.type = 'checkbox'; tog.className = 'vsp-toggle-inline'; tog.checked = this.faceSetsVisualize;
        tog.addEventListener('change', () => { this.faceSetsVisualize = tog.checked; });
        btn.prepend(tog);
      }
      btn.addEventListener('click', () => {
        this.container.dispatchEvent(new CustomEvent('vengiance:faceset', { detail: { action: id } }));
      });
      row.appendChild(btn);
    });
    return sec;
  }

  /* ─── Stroke Options ─── */
  _renderStrokeOptions() {
    const sec = this._section('Stroke Options');
    const row = sec.appendChild(document.createElement('div'));
    row.className = 'vsp-row';
    const lbl = document.createElement('label');
    lbl.textContent = 'Jitter';
    const inp = document.createElement('input');
    inp.type = 'range'; inp.min = 0; inp.max = 1; inp.step = 0.01;
    inp.value = this.settings.jitter;
    inp.addEventListener('input', () => { this.settings.jitter = +inp.value; });
    const val = document.createElement('span');
    val.className = 'vsp-val';
    inp.addEventListener('input', () => { val.textContent = parseFloat(inp.value).toFixed(2); });
    row.append(lbl, inp, val);

    const curveSec = sec.appendChild(document.createElement('div'));
    curveSec.className = 'vsp-curve-editor';
    const curveLabel = curveSec.appendChild(document.createElement('label'));
    curveLabel.textContent = 'Falloff Curve';
    const canvas = document.createElement('canvas');
    canvas.width = 160; canvas.height = 80;
    canvas.className = 'vsp-curve-canvas';
    this._falloffCanvas = canvas;
    this._drawFalloffCurve();
    canvas.addEventListener('click', (e) => {
      const r = canvas.getBoundingClientRect();
      const x = (e.clientX - r.left) / canvas.width;
      const y = 1 - (e.clientY - r.top) / canvas.height;
      this.falloffPoints.push({ x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100 });
      this.falloffPoints.sort((a, b) => a.x - b.x);
      if (this.falloffPoints.length > 8) this.falloffPoints = this.falloffPoints.slice(0, 8);
      this._drawFalloffCurve();
    });
    canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      if (this.falloffPoints.length > 2) {
        this.falloffPoints.pop();
        this._drawFalloffCurve();
      }
    });
    curveSec.appendChild(canvas);
    return sec;
  }

  _drawFalloffCurve() {
    const c = this._falloffCanvas;
    if (!c) return;
    const ctx = c.getContext('2d');
    const w = c.width, h = c.height;
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = '#8af';
    ctx.lineWidth = 2;
    ctx.beginPath();
    this.falloffPoints.forEach((p, i) => {
      const px = p.x * w, py = (1 - p.y) * h;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();
    ctx.fillStyle = '#8af';
    this.falloffPoints.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x * w, (1 - p.y) * h, 3, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = '#666';
    ctx.font = '9px monospace';
    ctx.fillText('click add | right-click remove', 4, h - 4);
  }

  /* ─── Mirror ─── */
  _renderMirror() {
    const sec = this._section('Mirror');
    const axes = ['X', 'Y', 'Z'];
    const row = sec.appendChild(document.createElement('div'));
    row.className = 'vsp-row';
    axes.forEach(a => {
      const key = 'mirror' + a;
      const tog = document.createElement('input');
      tog.type = 'checkbox'; tog.className = 'vsp-toggle'; tog.checked = this.settings[key];
      tog.addEventListener('change', () => { this.settings[key] = tog.checked; });
      const lbl = document.createElement('label');
      lbl.textContent = a;
      row.append(tog, lbl);
    });

    const pivotRow = sec.appendChild(document.createElement('div'));
    pivotRow.className = 'vsp-row';
    const plbl = document.createElement('label');
    plbl.textContent = 'Pivot';
    const psel = document.createElement('select');
    psel.className = 'vsp-select';
    ['Global', 'Local', 'Mesh'].forEach(p => {
      const o = document.createElement('option');
      o.value = p.toLowerCase(); o.textContent = p;
      psel.appendChild(o);
    });
    pivotRow.append(plbl, psel);
    return sec;
  }

  /* ─── Multiresolution ─── */
  _renderMultiresolution() {
    const sec = this._section('Multiresolution');
    const levelRow = sec.appendChild(document.createElement('div'));
    levelRow.className = 'vsp-row';
    const lbl = document.createElement('label');
    lbl.textContent = 'Levels';
    const levelDisplay = document.createElement('span');
    levelDisplay.className = 'vsp-val';
    levelDisplay.textContent = this.multiresLevels;
    levelRow.append(lbl, levelDisplay);

    const btnRow = sec.appendChild(document.createElement('div'));
    btnRow.className = 'vsp-row';
    ['Add Level', 'Remove Level', 'Rebuild'].forEach(label => {
      const btn = document.createElement('button');
      btn.className = 'vsp-btn';
      btn.textContent = label;
      btn.addEventListener('click', () => {
        if (label === 'Add Level') {
          this.multiresLevels++;
        } else if (label === 'Remove Level' && this.multiresLevels > 0) {
          this.multiresLevels--;
        }
        levelDisplay.textContent = this.multiresLevels;
      });
      btnRow.appendChild(btn);
    });

    const marks = sec.appendChild(document.createElement('div'));
    marks.className = 'vsp-multires-bars';
    for (let i = 0; i < 8; i++) {
      const bar = document.createElement('div');
      bar.className = 'vsp-multires-bar' + (i < this.multiresLevels ? ' active' : '');
      bar.style.height = (10 + i * 8) + 'px';
      marks.appendChild(bar);
    }
    return sec;
  }

  /* ─── Undo History ─── */
  _renderUndoHistory() {
    const sec = this._section('Undo History');
    const grid = sec.appendChild(document.createElement('div'));
    grid.className = 'vsp-undo-grid';
    for (let i = 0; i < 30; i++) {
      const thumb = document.createElement('div');
      thumb.className = 'vsp-undo-thumb';
      if (i < this.undoHistory.length) {
        thumb.classList.add('filled');
        thumb.title = this.undoHistory[i];
      }
      thumb.dataset.index = i;
      thumb.addEventListener('click', () => {
        this.container.dispatchEvent(new CustomEvent('vengiance:undo', { detail: { index: i } }));
        grid.querySelectorAll('.vsp-undo-thumb').forEach(t => t.classList.remove('selected'));
        thumb.classList.add('selected');
      });
      grid.appendChild(thumb);
    }
    return sec;
  }

  _simulateUndoHistory() {
    const strokes = [
      'Draw stroke', 'Clay add', 'Smooth pass', 'Pinch detail',
      'Grab pull', 'Inflate puff', 'Crease fold', 'Scrape flat',
      'Fill hole', 'Snake hook', 'Rotate twist', 'Clay build',
      'Smooth refine', 'Draw line', 'Clay carve', 'Pinch sharp',
      'Grab stretch', 'Flatten area', 'Crease deep', 'Scrape edge',
      'Fill cavity', 'Snake curl', 'Draw sketch', 'Clay blob',
      'Smooth blend', 'Inflate bulb', 'Grab move', 'Pinch tight',
      'Crease line', 'Flatten base',
    ];
    this.undoHistory = strokes.slice(0, 15);
  }

  _updateAll() {
    this._toggleStrokeExtras(this.settings.strokeMethod);
    document.querySelectorAll('.vsp-dyntopo-extra').forEach(e => {
      e.style.display = this.settings.dyntopo ? '' : 'none';
    });
  }

  /* ─── Helpers ─── */
  _section(title) {
    const sec = document.createElement('div');
    sec.className = 'vsp-section';
    const hdr = sec.appendChild(document.createElement('div'));
    hdr.className = 'vsp-section-header';
    hdr.textContent = title;
    hdr.addEventListener('click', () => {
      sec.classList.toggle('vsp-collapsed');
    });
    return sec;
  }

  static get STYLES() {
    return \`
.vengiance-sculpt-panel { font-family: 'Segoe UI',system-ui,sans-serif; color:#ddd; background:#1a1a2e; width:320px; border-radius:8px; overflow:hidden; font-size:12px; }
.vsp-scroll { overflow-y:auto; max-height:calc(100vh - 40px); padding:8px; }
.vsp-scroll::-webkit-scrollbar { width:4px; }
.vsp-scroll::-webkit-scrollbar-track { background:#111; }
.vsp-scroll::-webkit-scrollbar-thumb { background:#444; border-radius:2px; }
.vsp-section { background:#16213e; border-radius:6px; margin-bottom:6px; overflow:hidden; }
.vsp-section-header { padding:8px 10px; background:#0f3460; font-weight:600; font-size:11px; text-transform:uppercase; letter-spacing:0.5px; cursor:pointer; user-select:none; display:flex; align-items:center; gap:6px; }
.vsp-section-header:hover { background:#1a4a7a; }
.vsp-section-header::before { content:'▼'; font-size:8px; transition:transform .2s; }
.vsp-collapsed .vsp-section-header::before { transform:rotate(-90deg); }
.vsp-collapsed > .vsp-row,.vsp-collapsed > .vsp-row-wrap,.vsp-collapsed > .vsp-brush-grid,.vsp-collapsed > .vsp-select,.vsp-collapsed > .vsp-curve-editor,.vsp-collapsed > .vsp-undo-grid,.vsp-collapsed > .vsp-multires-bars,.vsp-collapsed > .vsp-extra { display:none; }
.vsp-row { display:flex; align-items:center; gap:6px; padding:4px 10px; }
.vsp-row-wrap { flex-wrap:wrap; }
.vsp-row label { min-width:55px; font-size:11px; color:#aaa; }
.vsp-row input[type=range] { flex:1; height:4px; accent-color:#e94560; background:#333; border-radius:2px; cursor:pointer; }
.vsp-row input[type=range]::-webkit-slider-thumb { -webkit-appearance:none; width:12px; height:12px; border-radius:50%; background:#e94560; cursor:pointer; }
.vsp-val { min-width:30px; text-align:right; font-size:10px; color:#8af; font-variant-numeric:tabular-nums; }
.vsp-select { background:#1a1a2e; color:#ddd; border:1px solid #333; border-radius:4px; padding:3px 6px; font-size:11px; flex:1; cursor:pointer; }
.vsp-select:focus { outline:none; border-color:#e94560; }
.vsp-toggle { -webkit-appearance:none; width:28px; height:14px; background:#333; border-radius:7px; position:relative; cursor:pointer; flex-shrink:0; transition:background .2s; }
.vsp-toggle::after { content:''; position:absolute; top:2px; left:2px; width:10px; height:10px; background:#666; border-radius:50%; transition:all .2s; }
.vsp-toggle:checked { background:#e94560; }
.vsp-toggle:checked::after { left:16px; background:#fff; }
.vsp-toggle-inline { -webkit-appearance:none; width:14px; height:14px; background:#333; border-radius:3px; cursor:pointer; vertical-align:middle; }
.vsp-toggle-inline:checked { background:#e94560; }
.vsp-btn { background:#0f3460; color:#ddd; border:none; border-radius:4px; padding:5px 10px; font-size:11px; cursor:pointer; flex:1; transition:background .2s; }
.vsp-btn:hover { background:#1a4a7a; }
.vsp-chip { background:#1a1a2e; color:#ccc; border:1px solid #333; border-radius:12px; padding:3px 10px; font-size:10px; cursor:pointer; transition:all .2s; white-space:nowrap; }
.vsp-chip:hover { border-color:#e94560; color:#fff; }
.vsp-chip.active { background:#e94560; color:#fff; border-color:#e94560; }
.vsp-extra label { min-width:auto; }
.vsp-extra input[type=range] { max-width:80px; }

/* Brush grid */
.vsp-brush-grid { display:grid; grid-template-columns:repeat(4,1fr); gap:4px; padding:6px 10px; }
.vsp-brush-btn { display:flex; flex-direction:column; align-items:center; gap:2px; background:#1a1a2e; border:1px solid #333; border-radius:6px; padding:6px 4px; cursor:pointer; transition:all .2s; }
.vsp-brush-btn:hover { border-color:#e94560; background:#222; }
.vsp-brush-btn.active { border-color:#e94560; background:#e9456022; box-shadow:0 0 6px #e9456044; }
.vsp-brush-icon { font-size:18px; line-height:1; }
.vsp-brush-name { font-size:9px; color:#aaa; text-align:center; line-height:1.2; white-space:nowrap; }

/* Curve editor */
.vsp-curve-editor { padding:6px 10px; }
.vsp-curve-editor label { display:block; font-size:11px; color:#aaa; margin-bottom:4px; }
.vsp-curve-canvas { background:#111; border:1px solid #333; border-radius:4px; cursor:crosshair; width:100%; height:auto; }

/* Undo grid */
.vsp-undo-grid { display:grid; grid-template-columns:repeat(6,1fr); gap:3px; padding:6px 10px; }
.vsp-undo-thumb { aspect-ratio:1; background:#1a1a2e; border:1px solid #333; border-radius:3px; cursor:pointer; transition:all .2s; position:relative; overflow:hidden; }
.vsp-undo-thumb.filled { background:#2a2a4e; }
.vsp-undo-thumb.filled::after { content:''; position:absolute; inset:2px; border-radius:2px; background:radial-gradient(circle at 40% 40%,#e9456033 0%,transparent 70%); }
.vsp-undo-thumb:hover { border-color:#e94560; }
.vsp-undo-thumb.selected { border-color:#8af; box-shadow:0 0 4px #8af; }

/* Multires bars */
.vsp-multires-bars { display:flex; align-items:flex-end; gap:3px; padding:6px 10px; height:80px; }
.vsp-multires-bar { width:16px; background:#333; border-radius:2px 2px 0 0; transition:all .3s; }
.vsp-multires-bar.active { background:#e94560; }
    \`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = VENGIANCE_SculptPanel;
}
`;
}

export { generateSculptPanelJS };
export function generateJS() { return generateSculptPanelJS(); }
