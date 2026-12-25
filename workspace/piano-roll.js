// Piano Roll — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generatePianoRollJS() {
  return `
class VENGIANCE_PianoRoll {
  constructor() {
    this.container = null;
    this.canvas = null;
    this.ctx = null;
    this.keys = [];
    this.notes = [];
    this.ccPoints = [];
    this.velocityData = [];
    this.selectedNoteIds = new Set();
    this.clipboardNotes = [];

    this.state = {
      scrollX: 0,
      scrollY: 0,
      zoomX: 1,
      zoomY: 1,
      snapEnabled: true,
      snapValue: 16,
      tool: 'pointer',
      isPlaying: false,
      isPaused: false,
      isLooping: false,
      ctiPosition: 0,
      ctiDirection: 1,
      lastFrame: 0,
      bpm: 120,
      timeSig: [4, 4],
      totalBeats: 64,
      lowestNote: 24,
      highestNote: 107,
      noteHeight: 14,
      beatWidth: 120,
      keyWidth: 60,
      velocityHeight: 60,
      ccHeight: 50,
      ccLaneOpen: true,
      velocityLaneOpen: true,
      quantizeStrength: 100,
      arpPattern: 'up',
      arpRate: 16,
      arpGate: 80,
      arpOctave: 2,
      arpEnabled: false,
      activeDrag: null,
      activeResize: null,
      isPanning: false,
      panStart: null,
      scrollStart: null,
      lastPointerNote: null,
      lastPointerTime: null,
      cutLineX: null,
      lineRampStart: null,
      lineRampEnd: null,
      propertiesNote: null,
      midiOutput: null,
      scheduledEvents: [],
      nextEventIndex: 0,
      audioCtx: null,
    };

    this.gridSnaps = [1, 2, 4, 8, 16, 32];
    this.snapLabels = ['1', '1/2', '1/4', '1/8', '1/16', '1/32'];
    this.toolNames = ['pointer', 'pencil', 'eraser', 'cut', 'line'];
    this.toolLabels = ['\u2190 Pointer', '\u270E Pencil', '\u2718 Eraser', '\u2702 Cut', '\u2248 Line'];
    this.arpPatterns = ['up', 'down', 'updown', 'random', 'chord'];
    this.patternLabels = ['Up', 'Down', 'Up/Down', 'Random', 'Chord'];

    this.colors = {
      bg: '#1a1a2e',
      gridBg: '#1e1e36',
      sidebarBg: '#16162a',
      keyWhite: '#f0f0f0',
      keyBlack: '#1a1a1a',
      keyWhiteBorder: '#333355',
      keyBlackBorder: '#000',
      gridLine: '#2a2a4a',
      gridLineBeat: '#3a3a5a',
      gridLineBar: '#4a4a6a',
      keyLineWhite: '#2a2a4a',
      keyLineBlack: '#222238',
      noteBlue: '#4a88e8',
      noteSelected: '#ffcc00',
      noteBorder: '#3a78d8',
      noteHover: '#5a98f8',
      velocityBar: '#4a88e8',
      velocitySelected: '#ffcc00',
      ccLine: '#66dd88',
      ccPoint: '#88ffaa',
      cti: '#ff4466',
      ctiHandle: '#ff6688',
      loopStart: '#44ff8866',
      loopEnd: '#ff446666',
      selectionBox: '#4a88e840',
      selectionBorder: '#4a88e8',
      gridArea: '#1e1e36',
      toolbarBg: '#12122a',
      toolbarBorder: '#2a2a4a',
      panelBg: '#16162a',
      panelBorder: '#2a2a4a',
      text: '#ccccdd',
      textDim: '#666688',
      textBright: '#eeeeff',
      buttonBg: '#2a2a4a',
      buttonHover: '#3a3a5a',
      buttonActive: '#4a4a6a',
      accent: '#4a88e8',
      accentHover: '#5a98f8',
      danger: '#e84848',
      dangerHover: '#f85858',
      success: '#44cc66',
      sliderTrack: '#2a2a4a',
      sliderFill: '#4a88e8',
      inputBg: '#1e1e36',
      inputBorder: '#3a3a5a',
    };
  }

  init(container) {
    this.container = typeof container === 'string' ? document.querySelector(container) : container;
    if (!this.container) throw new Error('Container not found');

    this.container.style.position = 'relative';
    this.container.style.overflow = 'hidden';
    this.container.style.background = this.colors.bg;
    this.container.style.color = this.colors.text;
    this.container.style.fontFamily = "'Segoe UI', 'Inter', system-ui, sans-serif";
    this.container.style.fontSize = '12px';
    this.container.style.userSelect = 'none';

    this._buildDOM();
    this._setupCanvas();
    this._setupAudio();
    this._bindEvents();
    this._initKeys();
    this._addSampleNotes();
    this._render();
  }

  _buildDOM() {
    const c = this.container;
    c.innerHTML = '';

    this.toolbar = document.createElement('div');
    this.toolbar.className = 'vpr-toolbar';
    Object.assign(this.toolbar.style, {
      display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px',
      background: this.colors.toolbarBg, borderBottom: \`1px solid \${this.colors.toolbarBorder}\`,
      flexWrap: 'wrap', minHeight: '36px',
    });

    this.toolsContainer = document.createElement('div');
    Object.assign(this.toolsContainer.style, { display: 'flex', gap: '2px', alignItems: 'center' });
    this.toolButtons = {};
    this.toolNames.forEach((t, i) => {
      const btn = this._makeBtn(this.toolLabels[i], () => this._setTool(t), t === this.state.tool);
      btn.dataset.tool = t;
      this.toolsContainer.appendChild(btn);
      this.toolButtons[t] = btn;
    });
    this.toolbar.appendChild(this.toolsContainer);

    this.toolbar.appendChild(this._sep());

    this.snapContainer = document.createElement('div');
    Object.assign(this.snapContainer.style, { display: 'flex', gap: '4px', alignItems: 'center' });
    const snapLabel = this._makeLabel('Snap:');
    this.snapToggle = document.createElement('input');
    this.snapToggle.type = 'checkbox';
    this.snapToggle.checked = this.state.snapEnabled;
    this.snapToggle.title = 'Toggle Snap';
    Object.assign(this.snapToggle.style, { accentColor: this.colors.accent, cursor: 'pointer' });
    this.snapToggle.addEventListener('change', () => { this.state.snapEnabled = this.snapToggle.checked; this._render(); });
    this.snapSelect = document.createElement('select');
    this.snapLabels.forEach((l, i) => {
      const opt = document.createElement('option');
      opt.value = this.gridSnaps[i];
      opt.textContent = l;
      if (this.gridSnaps[i] === this.state.snapValue) opt.selected = true;
      this.snapSelect.appendChild(opt);
    });
    Object.assign(this.snapSelect.style, {
      background: this.colors.inputBg, color: this.colors.text, border: \`1px solid \${this.colors.inputBorder}\`,
      borderRadius: '3px', padding: '2px 4px', fontSize: '11px', cursor: 'pointer',
    });
    this.snapSelect.addEventListener('change', () => { this.state.snapValue = +this.snapSelect.value; this._render(); });
    this.snapContainer.appendChild(snapLabel);
    this.snapContainer.appendChild(this.snapToggle);
    this.snapContainer.appendChild(this.snapSelect);
    this.toolbar.appendChild(this.snapContainer);
    this.toolbar.appendChild(this._sep());

    this.transportContainer = document.createElement('div');
    Object.assign(this.transportContainer.style, { display: 'flex', gap: '3px', alignItems: 'center' });

    this.playBtn = this._makeBtn('\u25B6 Play', () => this._togglePlay(), false, { padding: '2px 10px' });
    this.stopBtn = this._makeBtn('\u25A0 Stop', () => this._stopPlayback(), false, { padding: '2px 10px' });
    this.loopBtn = this._makeBtn('\u21BA Loop', () => { this.state.isLooping = !this.state.isLooping; this._updateLoopBtn(); this._render(); }, false, { padding: '2px 10px' });
    this.transportContainer.append(this.playBtn, this.stopBtn, this.loopBtn);
    this.toolbar.appendChild(this.transportContainer);
    this.toolbar.appendChild(this._sep());

    this.bpmInput = this._makeNumberInput('BPM', this.state.bpm, 20, 300, v => { this.state.bpm = v; }, 50);
    this.toolbar.appendChild(this.bpmInput);

    c.appendChild(this.toolbar);

    this.mainArea = document.createElement('div');
    Object.assign(this.mainArea.style, {
      display: 'flex', position: 'absolute', top: '48px', left: '0', right: '0', bottom: '0',
    });
    c.appendChild(this.mainArea);

    this.sidePanel = document.createElement('div');
    Object.assign(this.sidePanel.style, {
      width: '220px', background: this.colors.panelBg, borderRight: \`1px solid \${this.colors.panelBorder}\`,
      overflow: 'hidden', display: 'flex', flexDirection: 'column', flexShrink: 0,
    });
    this.mainArea.appendChild(this.sidePanel);
    this._buildSidePanel();

    this.canvasWrap = document.createElement('div');
    Object.assign(this.canvasWrap.style, { flex: '1', position: 'relative', overflow: 'hidden' });
    this.mainArea.appendChild(this.canvasWrap);

    this.hScrollbar = document.createElement('div');
    Object.assign(this.hScrollbar.style, {
      position: 'absolute', bottom: '0', left: this.state.keyWidth + 'px', right: '0', height: '14px',
      background: this.colors.sidebarBg, overflowX: 'auto', overflowY: 'hidden',
    });
    this.hScrollInner = document.createElement('div');
    this.hScrollInner.style.height = '1px';
    this.hScrollbar.appendChild(this.hScrollInner);
    this.canvasWrap.appendChild(this.hScrollbar);

    this.vScrollbar = document.createElement('div');
    Object.assign(this.vScrollbar.style, {
      position: 'absolute', top: '0', right: '0', width: '14px', height: '100%',
      background: this.colors.sidebarBg, overflowX: 'hidden', overflowY: 'auto',
    });
    this.vScrollInner = document.createElement('div');
    this.vScrollInner.style.width = '1px';
    this.vScrollbar.appendChild(this.vScrollInner);
    this.canvasWrap.appendChild(this.vScrollbar);

    this.canvas = document.createElement('canvas');
    Object.assign(this.canvas.style, {
      position: 'absolute', top: '0', left: '0', width: '100%', height: '100%', display: 'block',
    });
    this.canvasWrap.appendChild(this.canvas);
  }

  _buildSidePanel() {
    const sp = this.sidePanel;
    sp.innerHTML = '';

    const sections = [
      { title: 'Note Properties', fn: () => this._buildNoteProps(sp) },
      { title: 'Quantize', fn: () => this._buildQuantize(sp) },
      { title: 'Arpeggiator', fn: () => this._buildArp(sp) },
      { title: 'Zoom', fn: () => this._buildZoom(sp) },
      { title: 'MIDI', fn: () => this._buildMIDI(sp) },
    ];

    sections.forEach(s => {
      const header = document.createElement('div');
      Object.assign(header.style, {
        padding: '8px 10px', background: this.colors.toolbarBg,
        borderBottom: \`1px solid \${this.colors.panelBorder}\`,
        fontWeight: '600', fontSize: '11px', textTransform: 'uppercase',
        letterSpacing: '0.5px', color: this.colors.textBright, cursor: 'pointer',
        display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      });
      header.innerHTML = s.title + ' <span style="font-size:8px">\u25BC</span>';
      const body = document.createElement('div');
      Object.assign(body.style, {
        padding: '6px 10px', borderBottom: \`1px solid \${this.colors.panelBorder}\`,
        fontSize: '11px',
      });
      header.addEventListener('click', () => {
        body.style.display = body.style.display === 'none' ? 'block' : 'none';
      });
      sp.appendChild(header);
      sp.appendChild(body);
      s.fn(body);
    });
  }

  _buildNoteProps(body) {
    const fields = [
      { label: 'Note', key: 'pitch', type: 'text', getter: n => this._pitchName(n.pitch) },
      { label: 'Start', key: 'start', type: 'number', getter: n => n.start, min: 0, step: 0.01 },
      { label: 'Length', key: 'length', type: 'number', getter: n => n.length, min: 0.01, step: 0.01 },
      { label: 'Velocity', key: 'velocity', type: 'number', getter: n => n.velocity, min: 1, max: 127, step: 1 },
      { label: 'Channel', key: 'channel', type: 'number', getter: n => n.channel, min: 1, max: 16, step: 1 },
    ];

    this.propFields = {};
    fields.forEach(f => {
      const row = document.createElement('div');
      Object.assign(row.style, { display: 'flex', justifyContent: 'space-between', padding: '2px 0', alignItems: 'center' });
      const lbl = document.createElement('span');
      lbl.textContent = f.label;
      lbl.style.color = this.colors.textDim;
      const inp = document.createElement('input');
      Object.assign(inp.style, {
        background: this.colors.inputBg, color: this.colors.text, border: \`1px solid \${this.colors.inputBorder}\`,
        borderRadius: '3px', padding: '2px 4px', width: '70px', fontSize: '11px', textAlign: 'right',
      });
      inp.type = f.type;
      if (f.min !== undefined) inp.min = f.min;
      if (f.max !== undefined) inp.max = f.max;
      if (f.step !== undefined) inp.step = f.step;
      inp.dataset.key = f.key;
      inp.addEventListener('change', () => this._updateProp(f.key, +inp.value));
      row.appendChild(lbl);
      row.appendChild(inp);
      body.appendChild(row);
      this.propFields[f.key] = inp;
    });

    const info = document.createElement('div');
    info.style.padding = '4px 0';
    info.style.color = this.colors.textDim;
    info.style.fontSize = '10px';
    info.style.fontStyle = 'italic';
    info.textContent = 'Select a note to edit';
    this.propInfo = info;
    body.appendChild(info);

    const delBtn = this._makeBtn('\u2718 Delete Note', () => this._deleteSelected(), false, { width: '100%', marginTop: '6px', background: this.colors.danger, ':hover': { background: this.colors.dangerHover } });
    body.appendChild(delBtn);
  }

  _buildQuantize(body) {
    const row1 = document.createElement('div');
    Object.assign(row1.style, { display: 'flex', gap: '4px', alignItems: 'center', marginBottom: '6px' });
    row1.appendChild(this._makeLabel('Grid:'));
    const qs = document.createElement('select');
    [1, 2, 4, 8, 16, 32].forEach((v, i) => {
      const o = document.createElement('option');
      o.value = v; o.textContent = ['1', '1/2', '1/4', '1/8', '1/16', '1/32'][i];
      if (v === 16) o.selected = true;
      qs.appendChild(o);
    });
    Object.assign(qs.style, { ...this.snapSelect.style, flex: '1' });
    row1.appendChild(qs);
    body.appendChild(row1);

    const row2 = document.createElement('div');
    Object.assign(row2.style, { display: 'flex', gap: '4px', alignItems: 'center', marginBottom: '6px' });
    row2.appendChild(this._makeLabel('Strength:'));
    const ss = document.createElement('input');
    ss.type = 'range';
    ss.min = 0; ss.max = 100; ss.value = this.state.quantizeStrength;
    Object.assign(ss.style, { flex: '1', accentColor: this.colors.accent, height: '4px' });
    const sv = document.createElement('span');
    sv.textContent = this.state.quantizeStrength + '%';
    sv.style.width = '36px';
    sv.style.textAlign = 'right';
    sv.style.color = this.colors.textDim;
    ss.addEventListener('input', () => { this.state.quantizeStrength = +ss.value; sv.textContent = ss.value + '%'; });
    row2.appendChild(ss);
    row2.appendChild(sv);
    body.appendChild(row2);

    const qBtn = this._makeBtn('\u2699 Quantize', () => { this._quantizeSelected(+qs.value); }, false, { width: '100%' });
    body.appendChild(qBtn);
  }

  _buildArp(body) {
    const row1 = document.createElement('div');
    Object.assign(row1.style, { display: 'flex', gap: '4px', alignItems: 'center', marginBottom: '4px' });
    const arpToggle = document.createElement('input');
    arpToggle.type = 'checkbox';
    arpToggle.checked = this.state.arpEnabled;
    Object.assign(arpToggle.style, { accentColor: this.colors.accent, cursor: 'pointer' });
    arpToggle.addEventListener('change', () => { this.state.arpEnabled = arpToggle.checked; });
    row1.appendChild(arpToggle);
    row1.appendChild(this._makeLabel('Arp On'));
    body.appendChild(row1);

    const addRow = (label, itemsFn) => {
      const r = document.createElement('div');
      Object.assign(r.style, { display: 'flex', gap: '4px', alignItems: 'center', marginBottom: '3px' });
      r.appendChild(this._makeLabel(label));
      itemsFn(r);
      body.appendChild(r);
    };

    addRow('Pattern:', r => {
      const sel = document.createElement('select');
      this.arpPatterns.forEach((p, i) => {
        const o = document.createElement('option');
        o.value = p; o.textContent = this.patternLabels[i];
        if (p === this.state.arpPattern) o.selected = true;
        sel.appendChild(o);
      });
      Object.assign(sel.style, { ...this.snapSelect.style, flex: '1' });
      sel.addEventListener('change', () => { this.state.arpPattern = sel.value; });
      r.appendChild(sel);
    });

    addRow('Rate:', r => {
      const sel = document.createElement('select');
      [4, 8, 16, 32, 64].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = '1/' + v;
        if (v === this.state.arpRate) o.selected = true;
        sel.appendChild(o);
      });
      Object.assign(sel.style, { ...this.snapSelect.style, flex: '1' });
      sel.addEventListener('change', () => { this.state.arpRate = +sel.value; });
      r.appendChild(sel);
    });

    addRow('Gate:', r => {
      const inp = document.createElement('input');
      inp.type = 'number'; inp.min = 1; inp.max = 200; inp.value = this.state.arpGate;
      Object.assign(inp.style, { ...this.propFields?.start?.style, flex: '1', width: 'auto' });
      inp.addEventListener('change', () => { this.state.arpGate = +inp.value; });
      r.appendChild(inp);
      r.appendChild(this._makeLabel('%'));
    });

    addRow('Octaves:', r => {
      const sel = document.createElement('select');
      [1, 2, 3, 4].forEach(v => {
        const o = document.createElement('option');
        o.value = v; o.textContent = v;
        if (v === this.state.arpOctave) o.selected = true;
        sel.appendChild(o);
      });
      Object.assign(sel.style, { ...this.snapSelect.style, flex: '1' });
      sel.addEventListener('change', () => { this.state.arpOctave = +sel.value; });
      r.appendChild(sel);
    });

    const genBtn = this._makeBtn('\u2699 Generate Arp', () => this._generateArp(), false, { width: '100%', marginTop: '4px' });
    body.appendChild(genBtn);
  }

  _buildZoom(body) {
    const addSlider = (label, key, min, max, step) => {
      const r = document.createElement('div');
      Object.assign(r.style, { display: 'flex', gap: '4px', alignItems: 'center', marginBottom: '3px' });
      r.appendChild(this._makeLabel(label));
      const s = document.createElement('input');
      s.type = 'range';
      s.min = min; s.max = max; s.step = step;
      s.value = this.state[key];
      Object.assign(s.style, { flex: '1', accentColor: this.colors.accent, height: '4px' });
      const v = document.createElement('span');
      v.textContent = this.state[key].toFixed(step < 1 ? 1 : 0) + 'x';
      v.style.width = '36px'; v.style.textAlign = 'right'; v.style.color = this.colors.textDim;
      s.addEventListener('input', () => {
        this.state[key] = +s.value;
        v.textContent = (+s.value).toFixed(step < 1 ? 1 : 0) + 'x';
        this._updateScrollSizes();
        this._render();
      });
      r.appendChild(s);
      r.appendChild(v);
      body.appendChild(r);
    };
    addSlider('H:', 'zoomX', 0.25, 4, 0.05);
    addSlider('V:', 'zoomY', 0.25, 4, 0.05);

    const resetBtn = this._makeBtn('Reset Zoom', () => {
      this.state.zoomX = 1; this.state.zoomY = 1;
      this._updateScrollSizes(); this._render();
      const sliders = body.querySelectorAll('input[type="range"]');
      if (sliders.length >= 2) { sliders[0].value = 1; sliders[1].value = 1; }
      body.querySelectorAll('input[type="range"] + span').forEach(s => s.textContent = '1.0x');
    }, false, { width: '100%', marginTop: '2px' });
    body.appendChild(resetBtn);
  }

  _buildMIDI(body) {
    const importBtn = this._makeBtn('\u2B07 Import MIDI', () => this._importMIDI(), false, { width: '100%', marginBottom: '4px' });
    const exportBtn = this._makeBtn('\u2B06 Export MIDI', () => this._exportMIDI(), false, { width: '100%', marginBottom: '4px' });
    const clearBtn = this._makeBtn('\u2718 Clear All', () => { this.notes = []; this._render(); }, false, { width: '100%', background: this.colors.danger, ':hover': { background: this.colors.dangerHover } });
    body.append(importBtn, exportBtn, clearBtn);
  }

  _makeBtn(text, cb, active = false, extra = {}) {
    const btn = document.createElement('button');
    btn.textContent = text;
    Object.assign(btn.style, {
      background: active ? this.colors.buttonActive : this.colors.buttonBg,
      color: this.colors.text, border: \`1px solid \${this.colors.panelBorder}\`,
      borderRadius: '4px', padding: '3px 8px', cursor: 'pointer', fontSize: '11px',
      whiteSpace: 'nowrap', transition: 'background 0.15s',
    });
    if (extra) Object.assign(btn.style, extra);
    btn.addEventListener('mouseenter', () => { if (!active) btn.style.background = this.colors.buttonHover; });
    btn.addEventListener('mouseleave', () => { btn.style.background = active ? this.colors.buttonActive : this.colors.buttonBg; });
    btn.addEventListener('click', e => { e.stopPropagation(); cb(); });
    return btn;
  }

  _makeLabel(text) {
    const l = document.createElement('span');
    l.textContent = text;
    l.style.color = this.colors.textDim;
    l.style.fontSize = '11px';
    return l;
  }

  _makeNumberInput(label, value, min, max, cb, width = 50) {
    const c = document.createElement('div');
    Object.assign(c.style, { display: 'flex', gap: '3px', alignItems: 'center' });
    if (label) c.appendChild(this._makeLabel(label));
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.value = value;
    inp.min = min; inp.max = max;
    Object.assign(inp.style, {
      background: this.colors.inputBg, color: this.colors.text, border: \`1px solid \${this.colors.inputBorder}\`,
      borderRadius: '3px', padding: '2px 4px', width: width + 'px', fontSize: '11px', textAlign: 'center',
    });
    let timeout;
    inp.addEventListener('input', () => {
      clearTimeout(timeout);
      timeout = setTimeout(() => { const v = +inp.value; if (v >= min && v <= max) cb(v); }, 300);
    });
    c.appendChild(inp);
    return c;
  }

  _sep() {
    const d = document.createElement('div');
    Object.assign(d.style, {
      width: '1px', height: '20px', background: this.colors.panelBorder, margin: '0 4px',
    });
    return d;
  }

  _setupCanvas() {
    const rect = this.canvasWrap.getBoundingClientRect();
    this.canvas.width = rect.width * devicePixelRatio;
    this.canvas.height = rect.height * devicePixelRatio;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.scale(devicePixelRatio, devicePixelRatio);
    this.canvas.style.width = rect.width + 'px';
    this.canvas.style.height = rect.height + 'px';
  }

  _setupAudio() {
    if (window.VENGIANCE && window.VENGIANCE.mixerEngine && window.VENGIANCE.mixerEngine.context) {
      this.audioCtx = window.VENGIANCE.mixerEngine.context;
      this._useMixerEngine = true;
      return;
    }
    try { this.audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { this.audioCtx = null; }
    this._useMixerEngine = false;
  }

  _bindEvents() {
    window.addEventListener('resize', () => { this._setupCanvas(); this._updateScrollSizes(); this._render(); });

    this.hScrollbar.addEventListener('scroll', () => {
      this.state.scrollX = this.hScrollbar.scrollLeft;
      this._render();
    });

    this.vScrollbar.addEventListener('scroll', () => {
      this.state.scrollY = this.vScrollbar.scrollTop;
      this._render();
    });

    this.canvas.addEventListener('mousedown', e => this._onMouseDown(e));
    this.canvas.addEventListener('mousemove', e => this._onMouseMove(e));
    this.canvas.addEventListener('mouseup', e => this._onMouseUp(e));
    this.canvas.addEventListener('mouseleave', e => this._onMouseUp(e));
    this.canvas.addEventListener('dblclick', e => this._onDblClick(e));
    this.canvas.addEventListener('wheel', e => this._onWheel(e), { passive: false });
    this.canvas.addEventListener('contextmenu', e => e.preventDefault());

    document.addEventListener('keydown', e => this._onKeyDown(e));
  }

  _onKeyDown(e) {
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (document.activeElement?.tagName !== 'INPUT') {
        this._deleteSelected();
      }
    }
    if (e.ctrlKey || e.metaKey) {
      switch (e.key) {
        case 'z': e.preventDefault(); this._undo?.(); break;
        case 'c': e.preventDefault(); this._copyNotes(); break;
        case 'v': e.preventDefault(); this._pasteNotes(); break;
        case 'a': e.preventDefault(); this._selectAllNotes(); break;
        case 'd': e.preventDefault(); this._duplicateNotes(); break;
      }
    }
    if (e.key === ' ') { e.preventDefault(); this._togglePlay(); }
    if (e.key === '1') this._setTool('pointer');
    if (e.key === '2') this._setTool('pencil');
    if (e.key === '3') this._setTool('eraser');
    if (e.key === '4') this._setTool('cut');
    if (e.key === '5') this._setTool('line');
  }

  _initKeys() {
    this.keys = [];
    for (let n = this.state.lowestNote; n <= this.state.highestNote; n++) {
      const oct = Math.floor(n / 12) - 1;
      const semitone = n % 12;
      const isBlack = [1, 3, 6, 8, 10].includes(semitone);
      const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
      this.keys.push({ note: n, name: names[semitone] + oct, isBlack, octave: oct });
    }
  }

  _addSampleNotes() {
    const beats = this.state.totalBeats;
    const basePitch = 48;
    const melody = [
      [0, 1, 0], [1, 0.5, 2], [1.5, 0.5, 4], [2, 1, 5], [3, 0.5, 7],
      [3.5, 0.5, 5], [4, 1, 4], [5, 0.5, 2], [5.5, 0.5, 0], [6, 1, -1],
      [7, 1, 0], [8, 2, 0], [10, 1, -3], [11, 1, -2], [12, 1, 0],
    ];
    this.notes = melody.map(([start, len, offset]) => ({
      id: Math.random().toString(36).substr(2, 8),
      pitch: basePitch + offset,
      start,
      length: len,
      velocity: 80 + Math.round(Math.random() * 40),
      channel: 1,
      selected: false,
    }));
    this.velocityData = this.notes.map(n => n.velocity);
    this._updateScrollSizes();
  }

  _pitchName(n) {
    const names = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
    return names[n % 12] + Math.floor(n / 12 - 1);
  }

  _snap(val) {
    if (!this.state.snapEnabled) return val;
    const snapBeat = 1 / this.state.snapValue;
    return Math.round(val / snapBeat) * snapBeat;
  }

  _setTool(tool) {
    this.state.tool = tool;
    Object.entries(this.toolButtons).forEach(([name, btn]) => {
      btn.style.background = name === tool ? this.colors.buttonActive : this.colors.buttonBg;
    });
    this.canvas.style.cursor = tool === 'pencil' ? 'crosshair' : tool === 'eraser' ? 'not-allowed' : 'default';
    if (tool !== 'cut') this.state.cutLineX = null;
    if (tool !== 'line') { this.state.lineRampStart = null; this.state.lineRampEnd = null; }
  }

  _togglePlay() {
    if (this.state.isPlaying && !this.state.isPaused) {
      this.state.isPaused = true;
      this.playBtn.textContent = '\u25B6 Resume';
      cancelAnimationFrame(this._raf);
      return;
    }
    if (this.state.isPaused) {
      this.state.isPaused = false;
      this.playBtn.textContent = '\u23F8 Pause';
      this.state.lastFrame = performance.now();
      this._playLoop();
      return;
    }
    if (this.state.ctiPosition >= this.state.totalBeats) {
      this.state.ctiPosition = 0;
    }
    this.state.isPlaying = true;
    this.state.isPaused = false;
    this.playBtn.textContent = '\u23F8 Pause';
    this.state.nextEventIndex = 0;
    this.state.lastFrame = performance.now();
    this._buildPlaybackSchedule();
    this._playLoop();
  }

  _stopPlayback() {
    this.state.isPlaying = false;
    this.state.isPaused = false;
    this.playBtn.textContent = '\u25B6 Play';
    cancelAnimationFrame(this._raf);
    this.state.ctiPosition = 0;
    this.state.nextEventIndex = 0;
    this._render();
  }

  _updateLoopBtn() {
    this.loopBtn.style.background = this.state.isLooping ? this.colors.accent : this.colors.buttonBg;
    this.loopBtn.textContent = this.state.isLooping ? '\u21BA Loop ON' : '\u21BA Loop';
  }

  _buildPlaybackSchedule() {
    const bpms = this.state.bpm / 60;
    this.scheduledEvents = this.notes.map(n => ({
      time: n.start / bpms,
      duration: n.length / bpms,
      pitch: n.pitch,
      velocity: n.velocity,
      startBeat: n.start,
      lengthBeat: n.length,
    })).sort((a, b) => a.time - b.time);
  }

  _playLoop() {
    if (!this.state.isPlaying || this.state.isPaused) return;
    const now = performance.now();
    const dt = (now - this.state.lastFrame) / 1000;
    this.state.lastFrame = now;

    const bpms = this.state.bpm / 60;
    const beatsPerMs = bpms / 1000;
    this.state.ctiPosition += dt * bpms;

    if (this.state.ctiPosition >= this.state.totalBeats) {
      if (this.state.isLooping) {
        this.state.ctiPosition = 0;
        this.state.nextEventIndex = 0;
      } else {
        this._stopPlayback();
        return;
      }
    }

    this._playNotesAtCTI();
    this._render();
    this._raf = requestAnimationFrame(() => this._playLoop());
  }

  _playNotesAtCTI() {
    if (!this.audioCtx) return;
    const bpms = this.state.bpm / 60;
    const now = this.audioCtx.currentTime;
    while (this.state.nextEventIndex < this.scheduledEvents.length) {
      const evt = this.scheduledEvents[this.state.nextEventIndex];
      if (evt.startBeat <= this.state.ctiPosition) {
        this._playNote(evt.pitch, evt.velocity, evt.duration);
        this.state.nextEventIndex++;
      } else break;
    }
  }

  _playNote(pitch, velocity, duration) {
    if (!this.audioCtx) return;
    try {
      const freq = 440 * Math.pow(2, (pitch - 69) / 12);
      if (this._useMixerEngine && window.VENGIANCE && window.VENGIANCE.mixerEngine) {
        window.VENGIANCE.mixerEngine.playTone(freq, duration);
        return;
      }
      const osc = this.audioCtx.createOscillator();
      const gain = this.audioCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = freq;
      const vol = velocity / 127 * 0.15;
      gain.gain.setValueAtTime(vol, this.audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, this.audioCtx.currentTime + Math.max(duration, 0.05));
      osc.connect(gain);
      gain.connect(this.audioCtx.destination);
      osc.start();
      osc.stop(this.audioCtx.currentTime + Math.max(duration, 0.05));
    } catch (e) { /* non-fatal */ }
  }

  playNote(pitch, velocity, duration) {
    this._playNote(pitch, velocity || 100, duration || 0.5);
  }

  _getNoteRect(note) {
    const x = this._timeToX(note.start);
    const y = this._pitchToY(note.pitch);
    const w = this._timeToX(note.start + note.length) - x;
    const h = this.state.noteHeight * this.state.zoomY;
    return { x, y, w, h };
  }

  _timeToX(beat) {
    return beat * this.state.beatWidth * this.state.zoomX + this.state.keyWidth - this.state.scrollX;
  }

  _xToTime(x) {
    return (x - this.state.keyWidth + this.state.scrollX) / (this.state.beatWidth * this.state.zoomX);
  }

  _pitchToY(pitch) {
    const totalNotes = this.state.highestNote - this.state.lowestNote + 1;
    const index = this.state.highestNote - pitch;
    return index * this.state.noteHeight * this.state.zoomY - this.state.scrollY;
  }

  _yToPitch(y) {
    const index = (y + this.state.scrollY) / (this.state.noteHeight * this.state.zoomY);
    return Math.round(this.state.highestNote - index);
  }

  _findNoteAt(x, y) {
    for (let i = this.notes.length - 1; i >= 0; i--) {
      const r = this._getNoteRect(this.notes[i]);
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return this.notes[i];
    }
    return null;
  }

  _getGridSnapWidth() {
    return this.state.beatWidth * this.state.zoomX / this.state.snapValue;
  }

  _onMouseDown(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    this._mouseDownX = x;
    this._mouseDownY = y;

    if (e.button === 1 || (e.shiftKey && e.button === 0)) {
      this.state.isPanning = true;
      this.state.panStart = { x, y };
      this.state.scrollStart = { x: this.state.scrollX, y: this.state.scrollY };
      this.canvas.style.cursor = 'grabbing';
      return;
    }

    const canvasH = rect.height;
    const vLaneY = canvasH - this.state.velocityHeight - 2;
    const ccLaneY = this.state.ccLaneOpen ? canvasH - this.state.velocityHeight - this.state.ccHeight - 4 : canvasH;

    if (this.state.tool === 'cut') {
      this.state.cutLineX = x;
      this._render();
      return;
    }

    if (this.state.tool === 'line' && y > vLaneY) {
      const vIndex = Math.round((x - this.state.keyWidth + this.state.scrollX) / this._getGridSnapWidth());
      this.state.lineRampStart = { x, y, index: vIndex };
      this.state.lineRampEnd = null;
      return;
    }

    if (y > vLaneY && y < ccLaneY) {
      return;
    }

    const note = this._findNoteAt(x, y);

    if (this.state.tool === 'eraser') {
      if (note) { this._deleteNote(note.id); this._render(); }
      return;
    }

    if (this.state.tool === 'pencil') {
      const pitch = this._yToPitch(y);
      const time = this._snap(this._xToTime(x));
      if (pitch < this.state.lowestNote || pitch > this.state.highestNote) return;
      const newNote = {
        id: Math.random().toString(36).substr(2, 8),
        pitch, start: time, length: this._snap(0.5) || 0.5,
        velocity: 100, channel: 1, selected: false,
      };
      this.notes.push(newNote);
      this.selectedNoteIds.clear();
      this.selectedNoteIds.add(newNote.id);
      this.state.activeDrag = { type: 'move', noteId: newNote.id, offsetX: x - this._getNoteRect(newNote).x, offsetY: y - this._getNoteRect(newNote).y, startX: x, startY: y };
      this._updateProperties();
      this._render();
      return;
    }

    if (note) {
      if (!e.ctrlKey && !e.metaKey) {
        if (!this.selectedNoteIds.has(note.id)) {
          this.selectedNoteIds.clear();
          this.selectedNoteIds.add(note.id);
          this._updateProperties();
        }
      } else {
        if (this.selectedNoteIds.has(note.id)) this.selectedNoteIds.delete(note.id);
        else this.selectedNoteIds.add(note.id);
        this._updateProperties();
      }

      const r = this._getNoteRect(note);
      const edgeSize = 6;
      if (x >= r.x + r.w - edgeSize && x <= r.x + r.w) {
        this.state.activeResize = { noteId: note.id, startX: x, originalLength: note.length };
        return;
      }

      this.state.activeDrag = {
        type: 'move', noteId: note.id,
        offsetX: x - r.x, offsetY: y - r.y,
        startX: x, startY: y,
        originalPositions: this.notes.filter(n => this.selectedNoteIds.has(n.id)).map(n => ({ id: n.id, start: n.start, pitch: n.pitch })),
      };
    } else {
      this.selectedNoteIds.clear();
      this._updateProperties();
      this.state.dragSelect = { x1: x, y1: y, x2: x, y2: y };
    }
    this._render();
  }

  _onMouseMove(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (this.state.isPanning) {
      const dx = this.state.panStart.x - x;
      const dy = this.state.panStart.y - y;
      this.state.scrollX = Math.max(0, this.state.scrollStart.x + dx);
      this.state.scrollY = Math.max(0, this.state.scrollStart.y + dy);
      this._syncScrollbars();
      this._render();
      return;
    }

    if (this.state.activeDrag) {
      const note = this.notes.find(n => n.id === this.state.activeDrag.noteId);
      if (!note) return;
      const snap = this.state.snapEnabled ? this.state.snapValue : 0;
      const orig = this.state.activeDrag.originalPositions;
      const dx = (x - this.state.activeDrag.startX) / (this.state.beatWidth * this.state.zoomX);
      const dy = (y - this.state.activeDrag.startY) / (this.state.noteHeight * this.state.zoomY);

      if (orig) {
        orig.forEach(o => {
          const n = this.notes.find(nn => nn.id === o.id);
          if (!n) return;
          let newStart = o.start + dx;
          let newPitch = o.pitch - Math.round(dy);
          if (this.state.snapEnabled) {
            const snapBeat = 1 / this.state.snapValue;
            newStart = Math.round(newStart / snapBeat) * snapBeat;
          }
          n.start = Math.max(0, newStart);
          n.pitch = Math.max(this.state.lowestNote, Math.min(this.state.highestNote, newPitch));
        });
      }
      this._render();
      return;
    }

    if (this.state.activeResize) {
      const note = this.notes.find(n => n.id === this.state.activeResize.noteId);
      if (!note) return;
      const dx = (x - this.state.activeResize.startX) / (this.state.beatWidth * this.state.zoomX);
      let newLen = this.state.activeResize.originalLength + dx;
      if (this.state.snapEnabled) {
        const snapBeat = 1 / this.state.snapValue;
        newLen = Math.round(newLen / snapBeat) * snapBeat;
      }
      note.length = Math.max(1 / this.state.snapValue, newLen);
      this._render();
      return;
    }

    if (this.state.dragSelect) {
      this.state.dragSelect.x2 = x;
      this.state.dragSelect.y2 = y;
      this._render();
      return;
    }

    const canvasH = rect.height;
    if (this.state.tool === 'line' && this.state.lineRampStart && y > canvasH - this.state.velocityHeight - 2) {
      this.state.lineRampEnd = { x, y, index: Math.round((x - this.state.keyWidth + this.state.scrollX) / this._getGridSnapWidth()) };
      this._render();
      return;
    }

    if (this.state.tool === 'cut' && this.state.cutLineX !== null) {
      this.state.cutLineX = x;
      this._render();
      return;
    }

    if (y > canvasH - this.state.velocityHeight - 2) {
      this.canvas.style.cursor = 'pointer';
      return;
    }

    const note = this._findNoteAt(x, y);
    if (note) {
      const r = this._getNoteRect(note);
      const edgeSize = 6;
      if (x >= r.x + r.w - edgeSize && x <= r.x + r.w) {
        this.canvas.style.cursor = 'ew-resize';
      } else {
        this.canvas.style.cursor = 'grab';
      }
    } else {
      this.canvas.style.cursor = this.state.tool === 'pencil' ? 'crosshair' : this.state.tool === 'eraser' ? 'not-allowed' : 'default';
    }
  }

  _onMouseUp(e) {
    if (this.state.isPanning) {
      this.state.isPanning = false;
      this.canvas.style.cursor = this.state.tool === 'pencil' ? 'crosshair' : 'default';
      return;
    }

    if (this.state.activeDrag) {
      this.state.activeDrag = null;
      this._render();
      return;
    }

    if (this.state.activeResize) {
      this.state.activeResize = null;
      this._render();
      return;
    }

    if (this.state.dragSelect) {
      const ds = this.state.dragSelect;
      const x1 = Math.min(ds.x1, ds.x2);
      const x2 = Math.max(ds.x1, ds.x2);
      const y1 = Math.min(ds.y1, ds.y2);
      const y2 = Math.max(ds.y1, ds.y2);
      if (Math.abs(x2 - x1) > 3 || Math.abs(y2 - y1) > 3) {
        this.selectedNoteIds.clear();
        this.notes.forEach(n => {
          const r = this._getNoteRect(n);
          if (r.x + r.w >= x1 && r.x <= x2 && r.y + r.h >= y1 && r.y <= y2) {
            this.selectedNoteIds.add(n.id);
          }
        });
        this._updateProperties();
      }
      this.state.dragSelect = null;
      this._render();
      return;
    }

    if (this.state.tool === 'cut' && this.state.cutLineX !== null) {
      const cutTime = this._xToTime(this.state.cutLineX);
      const toCut = this.notes.filter(n => n.start < cutTime && n.start + n.length > cutTime);
      toCut.forEach(n => {
        const oldLen = n.length;
        n.length = cutTime - n.start;
        const newNote = {
          id: Math.random().toString(36).substr(2, 8),
          pitch: n.pitch, start: cutTime, length: oldLen - (cutTime - n.start),
          velocity: n.velocity, channel: n.channel, selected: false,
        };
        if (newNote.length > 0.01) this.notes.push(newNote);
      });
      this.state.cutLineX = null;
      this._render();
      return;
    }

    if (this.state.tool === 'line' && this.state.lineRampStart && this.state.lineRampEnd) {
      this._applyVelocityRamp();
      this.state.lineRampStart = null;
      this.state.lineRampEnd = null;
      this._render();
      return;
    }
    this.state.lineRampStart = null;
    this.state.lineRampEnd = null;
  }

  _onDblClick(e) {
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const note = this._findNoteAt(x, y);
    if (note) {
      this.selectedNoteIds.clear();
      this.selectedNoteIds.add(note.id);
      this.state.propertiesNote = note;
      this._updateProperties();
      this._render();
    }
  }

  _onWheel(e) {
    e.preventDefault();
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    if (e.shiftKey) {
      this.state.scrollX = Math.max(0, this.state.scrollX + e.deltaY * 2);
    } else if (e.ctrlKey || e.metaKey) {
      const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
      this.state.zoomX = Math.max(0.25, Math.min(4, this.state.zoomX * zoomFactor));
      this._updateScrollSizes();
    } else {
      this.state.scrollY = Math.max(0, this.state.scrollY + e.deltaY * 2);
    }
    this._syncScrollbars();
    this._render();
  }

  _syncScrollbars() {
    this.hScrollbar.scrollLeft = this.state.scrollX;
    this.vScrollbar.scrollTop = this.state.scrollY;
  }

  _updateScrollSizes() {
    const totalWidth = this.state.totalBeats * this.state.beatWidth * this.state.zoomX + this.state.keyWidth + 200;
    const totalHeight = (this.state.highestNote - this.state.lowestNote + 1) * this.state.noteHeight * this.state.zoomY + 200;
    const wrapW = this.canvasWrap?.clientWidth || 800;
    const wrapH = this.canvasWrap?.clientHeight || 600;

    if (this.hScrollInner) {
      this.hScrollInner.style.width = totalWidth + 'px';
    }
    if (this.vScrollInner) {
      this.vScrollInner.style.height = totalHeight + 'px';
    }
  }

  _deleteNote(id) {
    this.notes = this.notes.filter(n => n.id !== id);
    this.selectedNoteIds.delete(id);
    this._updateProperties();
    this._render();
  }

  _deleteSelected() {
    this.notes = this.notes.filter(n => !this.selectedNoteIds.has(n.id));
    this.selectedNoteIds.clear();
    this._updateProperties();
    this._render();
  }

  _copyNotes() {
    this.clipboardNotes = this.notes.filter(n => this.selectedNoteIds.has(n.id)).map(n => ({ ...n }));
  }

  _pasteNotes() {
    if (!this.clipboardNotes.length) return;
    const maxStart = Math.max(...this.clipboardNotes.map(n => n.start));
    const newNotes = this.clipboardNotes.map(n => ({
      ...n,
      id: Math.random().toString(36).substr(2, 8),
      start: n.start + maxStart + 1,
      selected: false,
    }));
    this.selectedNoteIds.clear();
    newNotes.forEach(n => { this.notes.push(n); this.selectedNoteIds.add(n.id); });
    this._updateProperties();
    this._render();
  }

  _selectAllNotes() {
    this.selectedNoteIds = new Set(this.notes.map(n => n.id));
    this._updateProperties();
    this._render();
  }

  _duplicateNotes() {
    this._copyNotes();
    this._pasteNotes();
  }

  _updateProperties() {
    if (this.selectedNoteIds.size === 1) {
      const note = this.notes.find(n => this.selectedNoteIds.has(n.id));
      if (note && this.propFields) {
        this.propFields.pitch.value = this._pitchName(note.pitch);
        this.propFields.start.value = note.start.toFixed(3);
        this.propFields.length.value = note.length.toFixed(3);
        this.propFields.velocity.value = note.velocity;
        this.propFields.channel.value = note.channel;
        if (this.propInfo) this.propInfo.textContent = '';
        this.state.propertiesNote = note;
      }
    } else if (this.selectedNoteIds.size > 1) {
      if (this.propInfo) this.propInfo.textContent = this.selectedNoteIds.size + ' notes selected';
      if (this.propFields) {
        Object.values(this.propFields).forEach(f => f.value = '');
      }
    } else {
      if (this.propInfo) this.propInfo.textContent = 'Select a note to edit';
      if (this.propFields) {
        Object.values(this.propFields).forEach(f => f.value = '');
      }
      this.state.propertiesNote = null;
    }
  }

  _updateProp(key, value) {
    this.notes.forEach(n => {
      if (!this.selectedNoteIds.has(n.id)) return;
      if (key === 'pitch') {
        const names = { 'C': 0, 'C#': 1, 'Db': 1, 'D': 2, 'D#': 3, 'Eb': 3, 'E': 4, 'F': 5, 'F#': 6, 'Gb': 6, 'G': 7, 'G#': 8, 'Ab': 8, 'A': 9, 'A#': 10, 'Bb': 10, 'B': 11 };
        return;
      }
      if (key === 'start') n.start = Math.max(0, value);
      if (key === 'length') n.length = Math.max(0.01, value);
      if (key === 'velocity') n.velocity = Math.max(1, Math.min(127, Math.round(value)));
      if (key === 'channel') n.channel = Math.max(1, Math.min(16, Math.round(value)));
    });
    this._render();
  }

  _quantizeSelected(gridSize) {
    const snapBeat = 1 / gridSize;
    this.notes.forEach(n => {
      if (!this.selectedNoteIds.has(n.id)) return;
      const targetStart = Math.round(n.start / snapBeat) * snapBeat;
      const targetLen = Math.max(snapBeat, Math.round(n.length / snapBeat) * snapBeat);
      const strength = this.state.quantizeStrength / 100;
      n.start = n.start + (targetStart - n.start) * strength;
      n.length = n.length + (targetLen - n.length) * strength;
    });
    this._render();
  }

  _generateArp() {
    if (!this.selectedNoteIds.size) {
      const baseNote = this.notes[0] || { pitch: 60, start: 0, length: 1, velocity: 100 };
      this.selectedNoteIds.add(baseNote.id);
    }

    const selected = this.notes.filter(n => this.selectedNoteIds.has(n.id));
    if (!selected.length) return;

    const pitches = selected.map(n => n.pitch).sort((a, b) => a - b);
    const uniquePitches = [...new Set(pitches)];
    const minStart = Math.min(...selected.map(n => n.start));
    const baseVelocity = Math.round(selected.reduce((s, n) => s + n.velocity, 0) / selected.length);

    this.notes = this.notes.filter(n => !this.selectedNoteIds.has(n.id));
    this.selectedNoteIds.clear();

    const rate = 1 / this.state.arpRate;
    const gate = this.state.arpGate / 100;
    const octaves = this.state.arpOctave;
    const pattern = this.state.arpPattern;
    const totalNotes = 32;

    const getNote = (step) => {
      const oct = Math.floor(step / uniquePitches.length) % octaves;
      const idx = step % uniquePitches.length;
      let pitchIdx;
      switch (pattern) {
        case 'up': pitchIdx = idx; break;
        case 'down': pitchIdx = uniquePitches.length - 1 - idx; break;
        case 'updown': {
          const period = uniquePitches.length * 2 - 2 || 1;
          const pos = step % period;
          pitchIdx = pos < uniquePitches.length ? pos : period - pos;
          break;
        }
        case 'random': pitchIdx = Math.floor(Math.random() * uniquePitches.length); break;
        case 'chord': pitchIdx = idx; break;
        default: pitchIdx = idx;
      }
      return uniquePitches[pitchIdx] + (pattern === 'chord' ? 0 : oct * 12);
    };

    for (let i = 0; i < totalNotes; i++) {
      const start = minStart + i * rate;
      const len = rate * gate;
      const pitch = getNote(i);
      if (pitch < this.state.lowestNote || pitch > this.state.highestNote) continue;
      const n = {
        id: Math.random().toString(36).substr(2, 8),
        pitch, start, length: Math.max(rate / 4, len),
        velocity: baseVelocity + Math.round((Math.random() - 0.5) * 20),
        channel: 1, selected: false,
      };
      this.notes.push(n);
      this.selectedNoteIds.add(n.id);
    }
    this._updateProperties();
    this._render();
  }

  _applyVelocityRamp() {
    if (!this.state.lineRampStart || !this.state.lineRampEnd) return;
    const snaps = this._getGridSnapWidth();
    const idx1 = Math.round((this.state.lineRampStart.x - this.state.keyWidth + this.state.scrollX) / snaps);
    const idx2 = Math.round((this.state.lineRampEnd.x - this.state.keyWidth + this.state.scrollX) / snaps);
    const y1 = this.state.lineRampStart.y;
    const y2 = this.state.lineRampEnd.y;
    const velH = this.state.velocityHeight;

    this.notes.forEach(n => {
      const nIdx = Math.round(n.start * this.state.snapValue);
      if (nIdx < Math.min(idx1, idx2) || nIdx > Math.max(idx1, idx2)) return;
      const t = idx2 === idx1 ? 1 : (nIdx - idx1) / (idx2 - idx1);
      const interpY = y1 + (y2 - y1) * t;
      const maxVel = 127;
      const minVel = 1;
      const vel = Math.round(maxVel - ((interpY) / velH) * maxVel);
      n.velocity = Math.max(minVel, Math.min(maxVel, vel));
    });
    this._render();
  }

  _importMIDI() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.mid,.midi';
    input.addEventListener('change', e => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          this._parseMIDI(reader.result);
        } catch (err) {
          console.error('MIDI import error:', err);
          alert('Failed to import MIDI file: ' + err.message);
        }
      };
      reader.readAsArrayBuffer(file);
    });
    input.click();
  }

  _parseMIDI(buffer) {
    const bytes = new Uint8Array(buffer);
    let pos = 0;
    const readU32 = () => { const v = (bytes[pos] << 24) | (bytes[pos+1] << 16) | (bytes[pos+2] << 8) | bytes[pos+3]; pos += 4; return v; };
    const readU16 = () => { const v = (bytes[pos] << 8) | bytes[pos+1]; pos += 2; return v; };
    const readVar = () => { let v = 0, b; do { b = bytes[pos++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };

    if (readU32() !== 0x4D546864) throw new Error('Invalid MIDI header');
    const headerLen = readU32();
    const format = readU16();
    const numTracks = readU16();
    const division = readU16();
    const ticksPerBeat = division & 0x8000 ? 480 : division;
    pos = 14;

    const tracks = [];
    for (let t = 0; t < numTracks; t++) {
      if (readU32() !== 0x4D54726B) continue;
      const trackLen = readU32();
      const trackEnd = pos + trackLen;
      const events = [];
      let absTicks = 0;
      while (pos < trackEnd) {
        absTicks += readVar();
        let status = bytes[pos];
        if (status & 0x80) { pos++; }
        else { status = events.length ? events[events.length-1].status : 0x90; }
        const type = status & 0xf0;
        const channel = status & 0x0f;
        switch (type) {
          case 0x80: {
            const note = bytes[pos++];
            const vel = bytes[pos++];
            events.push({ ticks: absTicks, type: 'noteOff', channel, note, velocity: vel });
            break;
          }
          case 0x90: {
            const note = bytes[pos++];
            const vel = bytes[pos++];
            if (vel > 0) events.push({ ticks: absTicks, type: 'noteOn', channel, note, velocity: vel });
            else events.push({ ticks: absTicks, type: 'noteOff', channel, note, velocity: vel });
            break;
          }
          case 0xB0: case 0xC0: case 0xD0: case 0xE0: {
            pos += type === 0xC0 || type === 0xD0 ? 1 : 2;
            break;
          }
          default: pos++;
        }
      }
      tracks.push(events);
    }

    const noteEvents = [];
    const ticksPerBeatNum = ticksPerBeat;
    tracks.forEach(events => {
      const activeNotes = {};
      events.forEach(evt => {
        if (evt.type === 'noteOn' && evt.velocity > 0) {
          activeNotes[evt.note] = { start: evt.ticks, channel: evt.channel, velocity: evt.velocity };
        }
        if (evt.type === 'noteOff' || (evt.type === 'noteOn' && evt.velocity === 0)) {
          if (activeNotes[evt.note]) {
            noteEvents.push({
              ...activeNotes[evt.note],
              end: evt.ticks,
              pitch: evt.note,
            });
            delete activeNotes[evt.note];
          }
        }
      });
    });

    this.notes = noteEvents.map(e => ({
      id: Math.random().toString(36).substr(2, 8),
      pitch: e.pitch,
      start: e.start / ticksPerBeatNum,
      length: Math.max(0.01, (e.end - e.start) / ticksPerBeatNum),
      velocity: e.velocity,
      channel: e.channel || 1,
      selected: false,
    }));

    this.selectedNoteIds.clear();
    this._updateScrollSizes();
    this._updateProperties();
    this._render();
  }

  _exportMIDI() {
    const ticksPerBeat = 480;
    const notes = this.notes.sort((a, b) => a.start - b.start);
    const events = [];
    notes.forEach(n => {
      const s = Math.round(n.start * ticksPerBeat);
      const e = Math.round((n.start + n.length) * ticksPerBeat);
      events.push({ ticks: s, type: 'noteOn', channel: n.channel || 1, note: n.pitch, velocity: n.velocity });
      events.push({ ticks: e, type: 'noteOff', channel: n.channel || 1, note: n.pitch, velocity: 0 });
    });
    events.sort((a, b) => a.ticks - b.ticks || (a.type === 'noteOn' ? -1 : 1));

    const writeU32 = (v) => {
      data.push((v >> 24) & 0xff, (v >> 16) & 0xff, (v >> 8) & 0xff, v & 0xff);
    };
    const writeU16 = (v) => {
      data.push((v >> 8) & 0xff, v & 0xff);
    };
    const writeVar = (v) => {
      const buf = [];
      buf.push(v & 0x7f);
      while (v > 0x7f) { v >>= 7; buf.push((v & 0x7f) | 0x80); }
      buf.reverse();
      buf.forEach(b => data.push(b));
    };

    const data = [];
    data.push(0x4D, 0x54, 0x68, 0x64);
    writeU32(6);
    writeU16(1);
    writeU16(1);
    writeU16(ticksPerBeat);

    data.push(0x4D, 0x54, 0x72, 0x6B);
    const trackSizePos = data.length;
    data.push(0, 0, 0, 0);

    let lastTicks = 0;
    events.forEach(evt => {
      const delta = evt.ticks - lastTicks;
      writeVar(delta);
      const status = evt.type === 'noteOn' ? 0x90 : 0x80;
      data.push(status | ((evt.channel - 1) & 0x0f));
      data.push(evt.note);
      data.push(evt.type === 'noteOn' ? evt.velocity : 0);
      lastTicks = evt.ticks;
    });

    writeVar(0);
    data.push(0xFF, 0x2F, 0x00);

    const trackSize = data.length - trackSizePos - 4;
    data[trackSizePos] = (trackSize >> 24) & 0xff;
    data[trackSizePos+1] = (trackSize >> 16) & 0xff;
    data[trackSizePos+2] = (trackSize >> 8) & 0xff;
    data[trackSizePos+3] = trackSize & 0xff;

    const blob = new Blob([new Uint8Array(data)], { type: 'audio/midi' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'piano-roll-export.mid';
    a.click();
    URL.revokeObjectURL(url);
  }

  _render() {
    const ctx = this.ctx;
    const rect = this.canvasWrap?.getBoundingClientRect() || { width: 800, height: 600 };
    const w = rect.width;
    const h = rect.height;

    ctx.clearRect(0, 0, w, h);

    const vLaneY = h - this.state.velocityHeight - 2;
    const ccLaneY = this.state.ccLaneOpen ? h - this.state.velocityHeight - this.state.ccHeight - 4 : h;

    this._drawGrid(ctx, w, vLaneY);
    this._drawKeys(ctx, vLaneY);
    this._drawNotes(ctx);
    this._drawSelection(ctx);
    this._drawCTI(ctx, vLaneY);
    this._drawVelocityLane(ctx, w, h, vLaneY);
    if (this.state.ccLaneOpen) this._drawCCLane(ctx, w, ccLaneY, vLaneY);
    this._drawCutLine(ctx, h);
    this._drawLineRamp(ctx, h);
    this._drawDragSelect(ctx);
  }

  _drawGrid(ctx, w, vLaneY) {
    ctx.fillStyle = this.colors.gridBg;
    ctx.fillRect(this.state.keyWidth, 0, w - this.state.keyWidth, vLaneY);

    const noteH = this.state.noteHeight * this.state.zoomY;
    const beatW = this.state.beatWidth * this.state.zoomX;

    const halfScrollY = this.state.scrollY / noteH;
    const startNote = Math.floor(halfScrollY);
    const endNote = Math.ceil((vLaneY + this.state.scrollY) / noteH) + 1;

    for (let i = startNote; i <= Math.min(endNote, this.state.highestNote - this.state.lowestNote); i++) {
      const y = i * noteH - this.state.scrollY;
      const noteNum = this.state.highestNote - i;
      const semitone = noteNum % 12;
      const isBlack = [1, 3, 6, 8, 10].includes(semitone);
      ctx.strokeStyle = isBlack ? this.colors.keyLineBlack : this.colors.keyLineWhite;
      ctx.lineWidth = isBlack ? 0.5 : 1;
      ctx.beginPath();
      ctx.moveTo(this.state.keyWidth, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    const totalBeats = this.state.totalBeats;
    const startBeat = Math.max(0, Math.floor((this.state.scrollX - this.state.keyWidth) / beatW));
    const endBeat = Math.min(totalBeats, Math.ceil((w - this.state.keyWidth + this.state.scrollX) / beatW) + 1);

    if (this.state.snapEnabled) {
      const snapW = beatW / this.state.snapValue;
      const snapStart = Math.max(0, Math.floor((this.state.scrollX - this.state.keyWidth) / snapW));
      const snapEnd = Math.ceil((w - this.state.keyWidth + this.state.scrollX) / snapW);
      ctx.strokeStyle = 'rgba(60, 60, 100, 0.3)';
      ctx.lineWidth = 0.5;
      for (let i = snapStart; i <= snapEnd; i++) {
        const x = i * snapW + this.state.keyWidth - this.state.scrollX;
        if (x < this.state.keyWidth || x > w) continue;
        if (i % this.state.snapValue !== 0) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, vLaneY);
          ctx.stroke();
        }
      }
    }

    for (let b = startBeat; b <= endBeat; b++) {
      const x = b * beatW + this.state.keyWidth - this.state.scrollX;
      const isBar = b % this.state.timeSig[0] === 0;

      if (isBar) {
        ctx.strokeStyle = this.colors.gridLineBar;
        ctx.lineWidth = 1.5;
      } else {
        ctx.strokeStyle = this.colors.gridLineBeat;
        ctx.lineWidth = 1;
      }

      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, vLaneY);
      ctx.stroke();

      if (isBar) {
        ctx.fillStyle = this.colors.textDim;
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText((b / this.state.timeSig[0] + 1).toFixed(0), x + 12, 12);
      }
    }

    ctx.strokeStyle = this.colors.gridLineBar;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.state.keyWidth, 0);
    ctx.lineTo(this.state.keyWidth, vLaneY);
    ctx.stroke();
  }

  _drawKeys(ctx, vLaneY) {
    const noteH = this.state.noteHeight * this.state.zoomY;
    const halfScrollY = this.state.scrollY / noteH;
    const startNote = Math.floor(halfScrollY);
    const endNote = Math.ceil((vLaneY + this.state.scrollY) / noteH) + 1;

    ctx.fillStyle = this.colors.sidebarBg;
    ctx.fillRect(0, 0, this.state.keyWidth, vLaneY);

    for (let i = startNote; i <= Math.min(endNote, this.state.highestNote - this.state.lowestNote); i++) {
      const noteNum = this.state.highestNote - i;
      const key = this.keys[noteNum - this.state.lowestNote];
      if (!key) continue;
      const y = i * noteH - this.state.scrollY;

      if (key.isBlack) {
        ctx.fillStyle = this.colors.keyBlack;
        ctx.fillRect(0, y, this.state.keyWidth * 0.6, noteH);
        ctx.strokeStyle = this.colors.keyBlackBorder;
        ctx.lineWidth = 0.5;
        ctx.strokeRect(0, y, this.state.keyWidth * 0.6, noteH);
      } else {
        ctx.fillStyle = this.colors.keyWhite;
        ctx.fillRect(0, y, this.state.keyWidth, noteH);
        ctx.strokeStyle = this.colors.keyWhiteBorder;
        ctx.lineWidth = 0.5;
        ctx.strokeRect(0, y, this.state.keyWidth, noteH);
        const name = key.name;
        ctx.fillStyle = this.colors.textDim;
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'right';
        ctx.fillText(name, this.state.keyWidth - 4, y + noteH / 2 + 3);
      }
    }

    ctx.strokeStyle = this.colors.panelBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(this.state.keyWidth, 0);
    ctx.lineTo(this.state.keyWidth, vLaneY);
    ctx.stroke();
  }

  _drawNotes(ctx) {
    this.notes.forEach(n => {
      const r = this._getNoteRect(n);
      if (r.x + r.w < this.state.keyWidth || r.x > this.canvasWrap?.clientWidth) return;
      if (r.y + r.h < 0 || r.y > (this.canvasWrap?.clientHeight || 600)) return;

      const isSelected = this.selectedNoteIds.has(n.id);
      const vel = n.velocity / 127;

      ctx.fillStyle = isSelected ? this.colors.noteSelected : this._lerpColor(this.colors.noteBlue, '#88bbff', 0.3 + vel * 0.7);
      ctx.fillRect(r.x, r.y, r.w, r.h);

      ctx.strokeStyle = isSelected ? '#ffaa00' : this._lerpColor(this.colors.noteBorder, '#5a98f8', vel);
      ctx.lineWidth = isSelected ? 2 : 1;
      ctx.strokeRect(r.x, r.y, r.w, r.h);

      if (r.w > 20) {
        ctx.fillStyle = isSelected ? '#333' : '#fff';
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'left';
        const name = this.keys[n.pitch - this.state.lowestNote]?.name || '?';
        ctx.fillText(name, r.x + 4, r.y + r.h / 2 + 3);
      }

      if (isSelected) {
        ctx.fillStyle = 'rgba(255, 204, 0, 0.15)';
        ctx.fillRect(r.x + r.w - 6, r.y, 6, r.h);
      }
    });
  }

  _drawSelection(ctx) {
    this.selectedNoteIds.forEach(id => {
      const n = this.notes.find(nn => nn.id === id);
      if (!n) return;
      const r = this._getNoteRect(n);
      ctx.strokeStyle = '#ffcc00';
      ctx.lineWidth = 2;
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(r.x - 1, r.y - 1, r.w + 2, r.h + 2);
      ctx.setLineDash([]);
    });
  }

  _drawCTI(ctx, vLaneY) {
    const x = this.state.ctiPosition * this.state.beatWidth * this.state.zoomX + this.state.keyWidth - this.state.scrollX;
    if (x < this.state.keyWidth || x > (this.canvasWrap?.clientWidth || 800)) return;

    ctx.strokeStyle = this.colors.cti;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, vLaneY + this.state.velocityHeight + this.state.ccHeight + 20);
    ctx.stroke();

    ctx.fillStyle = this.colors.cti;
    ctx.beginPath();
    ctx.moveTo(x - 5, 0);
    ctx.lineTo(x + 5, 0);
    ctx.lineTo(x, 8);
    ctx.closePath();
    ctx.fill();

    if (this.state.isLooping) {
      const loopEndBeat = this.state.totalBeats;
      ctx.fillStyle = this.colors.loopStart;
      ctx.fillRect(this.state.keyWidth, vLaneY - 4, x - this.state.keyWidth, 4);
      ctx.fillStyle = this.colors.loopEnd;
      const loopX = loopEndBeat * this.state.beatWidth * this.state.zoomX + this.state.keyWidth - this.state.scrollX;
      ctx.fillRect(loopX, vLaneY - 4, (this.canvasWrap?.clientWidth || 800) - loopX, 4);
    }
  }

  _drawVelocityLane(ctx, w, h, vLaneY) {
    ctx.fillStyle = this.colors.sidebarBg;
    ctx.fillRect(0, vLaneY + 2, w, this.state.velocityHeight);

    ctx.strokeStyle = this.colors.panelBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, vLaneY + 2);
    ctx.lineTo(w, vLaneY + 2);
    ctx.stroke();

    ctx.fillStyle = this.colors.textDim;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('Velocity', 4, vLaneY + 14);

    const beatW = this.state.beatWidth * this.state.zoomX;
    const barW = beatW / this.state.snapValue;

    if (this.state.lineRampStart && this.state.lineRampEnd) {
      ctx.strokeStyle = '#66dd88';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(this.state.lineRampStart.x, this.state.lineRampStart.y);
      ctx.lineTo(this.state.lineRampEnd.x, this.state.lineRampEnd.y);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#88ffaa';
      [this.state.lineRampStart, this.state.lineRampEnd].forEach(p => {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    }

    this.notes.forEach(n => {
      const x = n.start * beatW + this.state.keyWidth - this.state.scrollX;
      const velH = (n.velocity / 127) * (this.state.velocityHeight - 10);

      if (x < this.state.keyWidth || x > w) return;
      const isSelected = this.selectedNoteIds.has(n.id);

      ctx.fillStyle = isSelected ? this.colors.velocitySelected : this.colors.velocityBar;
      ctx.fillRect(x, vLaneY + 2 + this.state.velocityHeight - 5 - velH, Math.max(2, barW - 2), velH);

      if (isSelected) {
        ctx.strokeStyle = '#ffcc00';
        ctx.lineWidth = 1;
        ctx.strokeRect(x, vLaneY + 2 + this.state.velocityHeight - 5 - velH, Math.max(2, barW - 2), velH);
      }

      ctx.fillStyle = this.colors.textDim;
      ctx.font = '8px sans-serif';
      ctx.textAlign = 'center';
      if (barW > 8) ctx.fillText(n.velocity, x + barW / 2, vLaneY + this.state.velocityHeight - 7);
    });
  }

  _drawCCLane(ctx, w, ccLaneY, vLaneY) {
    ctx.fillStyle = this.colors.gridBg;
    ctx.fillRect(0, ccLaneY, w, this.state.ccHeight + 2);

    ctx.strokeStyle = this.colors.panelBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, ccLaneY);
    ctx.lineTo(w, ccLaneY);
    ctx.stroke();

    ctx.fillStyle = this.colors.textDim;
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('CC (Modulation)', 4, ccLaneY + 14);

    const beatW = this.state.beatWidth * this.state.zoomX;
    const ccSnap = 16;
    const snapW = beatW / ccSnap;
    const numPoints = Math.round(this.state.totalBeats * ccSnap);

    if (!this._ccCache || this._ccCache.length !== numPoints + 1) {
      this._ccCache = [];
      for (let i = 0; i <= numPoints; i++) {
        const t = i / ccSnap;
        const val = 32 + Math.sin(t * 0.5) * 20 + Math.sin(t * 1.3) * 15;
        this._ccCache.push(Math.round(Math.max(0, Math.min(127, val))));
      }
    }

    const ccVals = this._ccCache;

    ctx.strokeStyle = this.colors.ccLine;
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    let first = true;
    ccVals.forEach((val, i) => {
      const x = (i / ccSnap) * beatW + this.state.keyWidth - this.state.scrollX;
      const y = ccLaneY + this.state.ccHeight - (val / 127) * (this.state.ccHeight - 10);
      if (x < this.state.keyWidth - 10 || x > w + 10) return;
      if (first) { ctx.moveTo(x, y); first = false; }
      else ctx.lineTo(x, y);
    });
    ctx.stroke();

    ccVals.forEach((val, i) => {
      const x = (i / ccSnap) * beatW + this.state.keyWidth - this.state.scrollX;
      if (x < this.state.keyWidth || x > w) return;
      const y = ccLaneY + this.state.ccHeight - (val / 127) * (this.state.ccHeight - 10);
      ctx.fillStyle = this.colors.ccPoint;
      ctx.beginPath();
      ctx.arc(x, y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    });

    for (let i = 0; i <= 4; i++) {
      const y = ccLaneY + 5 + (this.state.ccHeight - 10) * (i / 4);
      ctx.strokeStyle = 'rgba(100, 100, 140, 0.3)';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(this.state.keyWidth, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.fillStyle = this.colors.textDim;
      ctx.font = '8px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(Math.round(127 - (i / 4) * 127), 4, y + 8);
    }
  }

  _drawCutLine(ctx, h) {
    if (this.state.cutLineX === null) return;
    ctx.strokeStyle = '#ff4466';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(this.state.cutLineX, 0);
    ctx.lineTo(this.state.cutLineX, h);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  _drawLineRamp(ctx, h) {
    if (!this.state.lineRampStart) return;
    const end = this.state.lineRampEnd || { x: this.state.lineRampStart.x, y: this.state.lineRampStart.y };
    const vLaneY = h - this.state.velocityHeight - 2;

    ctx.strokeStyle = '#66dd88';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(this.state.lineRampStart.x, this.state.lineRampStart.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#88ffaa';
    [this.state.lineRampStart, end].forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    if (this.state.lineRampEnd) {
      ctx.fillStyle = '#88ffaa';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'left';
      const val1 = Math.round(127 - (this.state.lineRampStart.y - vLaneY) / this.state.velocityHeight * 127);
      const val2 = Math.round(127 - (this.state.lineRampEnd.y - vLaneY) / this.state.velocityHeight * 127);
      ctx.fillText(val1 + '%', this.state.lineRampStart.x + 6, this.state.lineRampStart.y + 4);
      ctx.fillText(val2 + '%', this.state.lineRampEnd.x + 6, this.state.lineRampEnd.y + 4);
    }
  }

  _drawDragSelect(ctx) {
    if (!this.state.dragSelect) return;
    const ds = this.state.dragSelect;
    const x = Math.min(ds.x1, ds.x2);
    const y = Math.min(ds.y1, ds.y2);
    const w = Math.abs(ds.x2 - ds.x1);
    const h = Math.abs(ds.y2 - ds.y1);

    ctx.fillStyle = this.colors.selectionBox;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = this.colors.selectionBorder;
    ctx.lineWidth = 1;
    ctx.strokeRect(x, y, w, h);
  }

  _lerpColor(c1, c2, t) {
    const r1 = parseInt(c1.slice(1, 3), 16);
    const g1 = parseInt(c1.slice(3, 5), 16);
    const b1 = parseInt(c1.slice(5, 7), 16);
    const r2 = parseInt(c2.slice(1, 3), 16);
    const g2 = parseInt(c2.slice(3, 5), 16);
    const b2 = parseInt(c2.slice(5, 7), 16);
    const r = Math.round(r1 + (r2 - r1) * t);
    const g = Math.round(g1 + (g2 - g1) * t);
    const b = Math.round(b1 + (b2 - b1) * t);
    return \`rgb(\${r}, \${g}, \${b})\`;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VENGIANCE_PianoRoll };
}
`;
}

export { generatePianoRollJS };
export function generateJS() { return generatePianoRollJS(); }
