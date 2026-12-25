// properties.js — VENGIANCE Properties Inspector Panel
// Tabbed interface: Material | Scene | Camera | Render
// Two-way bound values, undo/redo, collapsible sections

class PropertyBinding {
  constructor(id, sceneObj, prop, opts = {}) {
    this.id = id;
    this.sceneObj = sceneObj;
    this.prop = prop;
    this.type = opts.type || 'float';
    this.min = opts.min ?? 0;
    this.max = opts.max ?? 1;
    this.step = opts.step ?? 0.01;
    this.undoStack = [];
    this.redoStack = [];
    this.locked = false;
    this.el = null;
    this.callbacks = [];
    this.init();
  }

  init() {
    this.el = document.getElementById(this.id);
    if (!this.el) return;
    this.el.addEventListener('input', () => this.onInput());
    this.el.addEventListener('change', () => this.onChange());
  }

  pushUndo(oldVal) {
    this.undoStack.push(oldVal);
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack.length = 0;
  }

  undo() {
    if (this.undoStack.length === 0) return;
    const current = this.getValue();
    this.redoStack.push(current);
    const prev = this.undoStack.pop();
    this.locked = true;
    this.setValue(prev);
    this.syncScene(prev);
    this.locked = false;
    this.emit('undo', prev);
  }

  redo() {
    if (this.redoStack.length === 0) return;
    const current = this.getValue();
    this.undoStack.push(current);
    const next = this.redoStack.pop();
    this.locked = true;
    this.setValue(next);
    this.syncScene(next);
    this.locked = false;
    this.emit('redo', next);
  }

  getValue() {
    if (!this.el) return 0;
    if (this.type === 'float' || this.type === 'int') return Number(this.el.value);
    if (this.type === 'bool') return this.el.checked;
    if (this.type === 'hex') return this.el.value;
    return this.el.value;
  }

  setValue(v) {
    if (!this.el) return;
    if (this.type === 'bool') {
      this.el.checked = !!v;
    } else {
      this.el.value = v;
    }
  }

  syncScene(v) {
    if (!this.sceneObj) return;
    const keys = this.prop.split('.');
    let obj = this.sceneObj;
    for (let i = 0; i < keys.length - 1; i++) {
      obj = obj[keys[i]];
    }
    const last = keys[keys.length - 1];
    const old = obj[last];
    obj[last] = v;
    this.emit('sceneChange', { prop: this.prop, value: v, old });
  }

  onInput() {
    if (this.locked) return;
    this.syncScene(this.getValue());
  }

  onChange() {
    if (this.locked) return;
    const v = this.getValue();
    if (this.undoStack.length === 0 || this.undoStack[this.undoStack.length - 1] !== v) {
      this.pushUndo(v);
    }
  }

  onSceneUpdate(newVal) {
    if (this.locked) return;
    this.locked = true;
    this.setValue(newVal);
    this.locked = false;
  }

  emit(event, data) {
    this.callbacks.forEach(cb => cb(event, data));
  }

  on(cb) {
    this.callbacks.push(cb);
    return () => { this.callbacks = this.callbacks.filter(c => c !== cb); };
  }

  destroy() {
    if (this.el) {
      this.el.removeEventListener('input', this.onInput);
      this.el.removeEventListener('change', this.onChange);
    }
    this.callbacks = [];
  }
}

class PropertyInspector {
  constructor(containerId, scene) {
    this.container = document.getElementById(containerId);
    this.scene = scene || {};
    this.bindings = {};
    this.activeTab = 'material';
    this.collapsed = {};
    this.undoHistory = [];
    this.redoHistory = [];
    this.maxHistory = 50;
    if (this.container) this.render();
  }

  track(id, sceneObj, prop, opts = {}) {
    const b = new PropertyBinding(id, sceneObj, prop, opts);
    this.bindings[id] = b;
    b.on((evt, data) => {
      if (evt === 'sceneChange') {
        this.undoHistory.push({ id, old: data.old, new: data.value });
        if (this.undoHistory.length > this.maxHistory) this.undoHistory.shift();
        this.redoHistory.length = 0;
      }
    });
    return b;
  }

  undo() {
    if (this.undoHistory.length === 0) return;
    const entry = this.undoHistory.pop();
    const b = this.bindings[entry.id];
    if (b) {
      this.redoHistory.push(entry);
      b.onSceneUpdate(entry.old);
      b.syncScene(entry.old);
    }
  }

  redo() {
    if (this.redoHistory.length === 0) return;
    const entry = this.redoHistory.pop();
    const b = this.bindings[entry.id];
    if (b) {
      this.undoHistory.push(entry);
      b.onSceneUpdate(entry.new);
      b.syncScene(entry.new);
    }
  }

  toggleSection(name) {
    this.collapsed[name] = !this.collapsed[name];
    const sec = this.container.querySelector(`[data-section="project"]`);
    if (sec) sec.classList.toggle('collapsed');
  }

  switchTab(tab) {
    this.activeTab = tab;
    this.container.querySelectorAll('.prop-tab').forEach(t => {
      t.classList.toggle('active', t.dataset.tab === tab);
    });
    this.container.querySelectorAll('.prop-panel').forEach(p => {
      p.classList.toggle('active', p.dataset.panel === tab);
    });
  }

  render() {
    this.container.innerHTML = '';
    this.container.className = 'property-inspector';

    const style = document.createElement('style');
    style.textContent = PI_CSS;
    this.container.appendChild(style);

    const header = this.makeEl('div', 'pi-header', 'Properties');
    const undoBtn = this.makeEl('button', 'pi-undo-btn', '\u21A9');
    undoBtn.title = 'Undo (Ctrl+Z)';
    undoBtn.onclick = () => this.undo();
    const redoBtn = this.makeEl('button', 'pi-redo-btn', '\u21AA');
    redoBtn.title = 'Redo (Ctrl+Shift+Z)';
    redoBtn.onclick = () => this.redo();
    header.appendChild(redoBtn);
    header.insertBefore(undoBtn, redoBtn);
    this.container.appendChild(header);

    const tabs = this.makeEl('div', 'pi-tabs');
    ['Material', 'Scene', 'Camera', 'Render'].forEach(label => {
      const key = label.toLowerCase();
      const tab = this.makeEl('div', 'prop-tab', label);
      tab.dataset.tab = key;
      tab.onclick = () => this.switchTab(key);
      if (key === this.activeTab) tab.classList.add('active');
      tabs.appendChild(tab);
    });
    this.container.appendChild(tabs);

    this.container.appendChild(this.buildMaterialPanel());
    this.container.appendChild(this.buildScenePanel());
    this.container.appendChild(this.buildCameraPanel());
    this.container.appendChild(this.buildRenderPanel());

    this.switchTab(this.activeTab);
  }

  // ── Element builders ──────────────────────────────────────────

  makeEl(tag, cls, text) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    return el;
  }

  section(name, title, children) {
    const sec = this.makeEl('div', 'pi-section');
    sec.dataset.section = name;
    if (this.collapsed[name]) sec.classList.add('collapsed');

    const bar = this.makeEl('div', 'pi-section-bar');
    const arrow = this.makeEl('span', 'pi-arrow-icon',
      this.collapsed[name] ? '\u25B6' : '\u25BC');
    const ttl = this.makeEl('span', 'pi-section-title', title);
    bar.appendChild(arrow);
    bar.appendChild(ttl);
    bar.onclick = () => this.toggleSection(name);
    sec.appendChild(bar);

    const body = this.makeEl('div', 'pi-section-body');
    children.forEach(c => body.appendChild(c));
    sec.appendChild(body);
    return sec;
  }

  row(labelEl, controlEl) {
    const r = this.makeEl('div', 'pi-row');
    r.appendChild(labelEl);
    r.appendChild(controlEl);
    return r;
  }

  lbl(text) {
    return this.makeEl('label', 'pi-label', text);
  }

  slider(id, label, min, max, val, step) {
    const wrap = this.makeEl('div', 'pi-slider-wrap');
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.id = id;
    inp.className = 'pi-slider';
    inp.min = min;
    inp.max = max;
    inp.step = step || 0.01;
    inp.value = val ?? min;
    const valSpan = this.makeEl('span', 'pi-val', String(inp.value));
    inp.oninput = () => { valSpan.textContent = inp.value; };
    wrap.appendChild(inp);
    wrap.appendChild(valSpan);
    return this.row(this.lbl(label), wrap);
  }

  colorPicker(id, label, hex) {
    const wrap = this.makeEl('div', 'pi-color-wrap');
    const inp = document.createElement('input');
    inp.type = 'color';
    inp.id = id;
    inp.className = 'pi-color';
    inp.value = hex || '#ffffff';
    wrap.appendChild(inp);
    return this.row(this.lbl(label), wrap);
  }

  vec3Inputs(id, label, x, y, z) {
    const wrap = this.makeEl('div', 'pi-vec3-wrap');
    ['x', 'y', 'z'].forEach((axis, i) => {
      const val = [x, y, z][i];
      const sub = this.makeEl('div', 'pi-vec3-input');
      const al = this.makeEl('span', 'pi-vec3-axis', axis.toUpperCase());
      const inp = document.createElement('input');
      inp.type = 'number';
      inp.id = `${id}_${axis}`;
      inp.className = 'pi-input pi-input-sm';
      inp.step = '0.1';
      inp.value = val ?? 0;
      sub.appendChild(al);
      sub.appendChild(inp);
      wrap.appendChild(sub);
    });
    return this.row(this.lbl(label), wrap);
  }

  dropdown(id, label, options, selected) {
    const sel = document.createElement('select');
    sel.id = id;
    sel.className = 'pi-select';
    options.forEach(opt => {
      const o = document.createElement('option');
      const v = (typeof opt === 'string') ? opt : (opt.value || opt.label);
      const t = (typeof opt === 'string') ? opt : (opt.label || opt.value);
      o.value = v;
      o.textContent = t;
      if (v === selected) o.selected = true;
      sel.appendChild(o);
    });
    return this.row(this.lbl(label), sel);
  }

  toggle(id, label, checked) {
    const wrap = this.makeEl('div', 'pi-toggle-wrap');
    const inp = document.createElement('input');
    inp.type = 'checkbox';
    inp.id = id;
    inp.className = 'pi-toggle';
    inp.checked = !!checked;
    wrap.appendChild(inp);
    return this.row(this.lbl(label), wrap);
  }

  numberInput(id, label, val, opts = {}) {
    const inp = document.createElement('input');
    inp.type = 'number';
    inp.id = id;
    inp.className = 'pi-input';
    inp.value = val ?? 0;
    if (opts.min !== undefined) inp.min = opts.min;
    if (opts.max !== undefined) inp.max = opts.max;
    if (opts.step !== undefined) inp.step = opts.step;
    return this.row(this.lbl(label), inp);
  }

  textureSlot(id, label) {
    const row = this.makeEl('div', 'pi-row pi-tex-row');
    const lbl = this.lbl(label);
    const wrap = this.makeEl('div', 'pi-tex-wrap');
    const preview = this.makeEl('div', 'pi-tex-preview');
    preview.id = `${id}_preview`;
    const drop = this.makeEl('div', 'pi-tex-drop', 'Drop / Click');
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.id = `${id}_input`;
    inp.className = 'pi-tex-file';
    inp.accept = 'image/*';
    drop.onclick = () => inp.click();
    inp.onchange = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        preview.style.backgroundImage = `url(${ev.target.result})`;
        drop.textContent = file.name;
      };
      reader.readAsDataURL(file);
    };
    wrap.appendChild(preview);
    wrap.appendChild(drop);
    wrap.appendChild(inp);
    row.appendChild(lbl);
    row.appendChild(wrap);
    return row;
  }

  // ── Panels ────────────────────────────────────────────────────

  buildMaterialPanel() {
    const p = this.makeEl('div', 'prop-panel');
    p.dataset.panel = 'material';
    const s = (n, t, c) => this.section(n, t, c);
    p.appendChild(s('mat-albedo', 'Albedo', [
      this.colorPicker('mat_albedo_color', 'Color', '#ffffff'),
      this.slider('mat_albedo_ior', 'IOR', 1.0, 2.5, 1.5, 0.01),
    ]));
    p.appendChild(s('mat-rough', 'Roughness', [
      this.slider('mat_roughness', 'Roughness', 0, 1, 0.5, 0.01),
      this.slider('mat_roughness_scale', 'Scale', 0.01, 10, 1, 0.01),
    ]));
    p.appendChild(s('mat-metal', 'Metallic', [
      this.slider('mat_metallic', 'Metallic', 0, 1, 0, 0.01),
      this.slider('mat_metallic_rough', 'Metallic Rough', 0, 1, 0.5, 0.01),
    ]));
    p.appendChild(s('mat-emission', 'Emission', [
      this.colorPicker('mat_emission_color', 'Color', '#ffffff'),
      this.slider('mat_emission_intensity', 'Intensity', 0, 50, 0, 0.1),
    ]));
    p.appendChild(s('mat-sss', 'Subsurface Scattering', [
      this.colorPicker('mat_sss_color', 'Color', '#ff6644'),
      this.slider('mat_sss_strength', 'Strength', 0, 1, 0, 0.01),
      this.slider('mat_sss_radius', 'Radius', 0, 5, 1, 0.01),
    ]));
    p.appendChild(s('mat-normal', 'Normal Map', [
      this.slider('mat_normal_strength', 'Strength', 0, 3, 1, 0.01),
    ]));
    p.appendChild(s('mat-tex', 'Texture Slots', [
      this.textureSlot('mat_tex_albedo', 'Albedo'),
      this.textureSlot('mat_tex_normal', 'Normal'),
      this.textureSlot('mat_tex_roughness', 'Roughness'),
      this.textureSlot('mat_tex_metallic', 'Metallic'),
      this.textureSlot('mat_tex_emission', 'Emission'),
      this.textureSlot('mat_tex_ao', 'AO'),
      this.textureSlot('mat_tex_height', 'Height'),
    ]));
    return p;
  }

  buildScenePanel() {
    const p = this.makeEl('div', 'prop-panel');
    p.dataset.panel = 'scene';
    const skyPresets = [
      'Clear Blue', 'Sunset', 'Overcast', 'Night', 'Dawn',
      'Studio', 'Forest', 'Desert', 'Arctic', 'Custom',
    ];
    p.appendChild(this.section('sc-sky', 'Sky', [
      this.dropdown('sc_sky_preset', 'Preset', skyPresets, 'Clear Blue'),
      this.slider('sc_sky_turbidity', 'Turbidity', 1, 10, 2, 0.1),
      this.slider('sc_sky_exposure', 'Exposure', 0, 5, 1, 0.05),
    ]));
    p.appendChild(this.section('sc-sun', 'Sun', [
      this.slider('sc_sun_angle', 'Azimuth', 0, 360, 45, 1),
      this.slider('sc_sun_elevation', 'Elevation', 0, 90, 30, 1),
      this.slider('sc_sun_intensity', 'Intensity', 0, 100, 30, 0.5),
      this.slider('sc_sun_softness', 'Softness', 0, 1, 0.1, 0.01),
    ]));
    p.appendChild(this.section('sc-ambient', 'Ambient', [
      this.colorPicker('sc_ambient_color', 'Color', '#8899bb'),
      this.slider('sc_ambient_intensity', 'Intensity', 0, 5, 0.5, 0.01),
    ]));
    p.appendChild(this.section('sc-fog', 'Fog', [
      this.toggle('sc_fog_enabled', 'Enabled', false),
      this.slider('sc_fog_density', 'Density', 0, 1, 0.05, 0.001),
      this.colorPicker('sc_fog_color', 'Color', '#cccccc'),
      this.slider('sc_fog_height', 'Height Falloff', 0, 50, 10, 0.5),
    ]));
    p.appendChild(this.section('sc-wind', 'Wind', [
      this.slider('sc_wind_speed', 'Speed', 0, 50, 5, 0.5),
      this.slider('sc_wind_direction', 'Direction', 0, 360, 0, 1),
      this.slider('sc_wind_turbulence', 'Turbulence', 0, 1, 0.3, 0.01),
    ]));
    return p;
  }

  buildCameraPanel() {
    const p = this.makeEl('div', 'prop-panel');
    p.dataset.panel = 'camera';
    p.appendChild(this.section('cam-pos', 'Position', [
      this.vec3Inputs('cam_pos', 'Position', 0, 3, -5),
    ]));
    p.appendChild(this.section('cam-target', 'Target', [
      this.vec3Inputs('cam_target', 'Target', 0, 1, 0),
    ]));
    p.appendChild(this.section('cam-fov', 'Field of View', [
      this.slider('cam_fov', 'FOV', 10, 120, 60, 1),
    ]));
    p.appendChild(this.section('cam-clip', 'Clipping', [
      this.numberInput('cam_clip_near', 'Near', 0.01, { min: 0.001, max: 100, step: 0.01 }),
      this.numberInput('cam_clip_far', 'Far', 1000, { min: 10, max: 100000, step: 10 }),
    ]));
    p.appendChild(this.section('cam-dof', 'Depth of Field', [
      this.toggle('cam_dof_enabled', 'Enabled', false),
      this.numberInput('cam_dof_focal', 'Focal Distance', 5, { min: 0.1, max: 1000, step: 0.1 }),
      this.slider('cam_dof_aperture', 'Aperture', 0.1, 32, 2.8, 0.1),
      this.slider('cam_dof_blades', 'Blades', 3, 12, 6, 1),
    ]));
    p.appendChild(this.section('cam-look', 'Look Controls', [
      this.slider('cam_exposure', 'Exposure', 0, 5, 1, 0.05),
      this.slider('cam_gamma', 'Gamma', 0.5, 3, 2.2, 0.05),
      this.toggle('cam_fisheye', 'Fisheye', false),
    ]));
    return p;
  }

  buildRenderPanel() {
    const p = this.makeEl('div', 'prop-panel');
    p.dataset.panel = 'render';
    const resPresets = [
      { value: '1920x1080', label: '1920x1080 (Full HD)' },
      { value: '2560x1440', label: '2560x1440 (2K)' },
      { value: '3840x2160', label: '3840x2160 (4K)' },
      { value: '1280x720', label: '1280x720 (HD)' },
      { value: '512x512', label: '512x512' },
      { value: '1024x1024', label: '1024x1024' },
      { value: 'custom', label: 'Custom' },
    ];
    const fmtOpts = [
      { value: 'png', label: 'PNG (lossless)' },
      { value: 'ppm', label: 'PPM (raw)' },
      { value: 'exr', label: 'EXR (HDR)' },
      { value: 'jpg', label: 'JPEG' },
    ];
    p.appendChild(this.section('rnd-res', 'Resolution', [
      this.dropdown('rnd_resolution', 'Preset', resPresets, '1920x1080'),
      this.numberInput('rnd_width', 'Width', 1920, { min: 64, max: 8192, step: 1 }),
      this.numberInput('rnd_height', 'Height', 1080, { min: 64, max: 8192, step: 1 }),
    ]));
    p.appendChild(this.section('rnd-quality', 'Quality', [
      this.slider('rnd_max_steps', 'Max Steps', 16, 512, 128, 1),
      this.slider('rnd_samples', 'Samples / Pixel', 1, 32, 4, 1),
      this.slider('rnd_bounce_limit', 'Bounce Limit', 1, 16, 4, 1),
      this.slider('rnd_step_size', 'Step Size', 0.01, 1, 0.1, 0.005),
    ]));
    p.appendChild(this.section('rnd-output', 'Output', [
      this.dropdown('rnd_format', 'Format', fmtOpts, 'png'),
      this.numberInput('rnd_scale', 'Scale', 1, { min: 0.25, max: 4, step: 0.25 }),
    ]));
    p.appendChild(this.section('rnd-post', 'Post Processing', [
      this.toggle('rnd_bloom', 'Bloom', false),
      this.slider('rnd_bloom_intensity', 'Bloom Intensity', 0, 2, 0.3, 0.01),
      this.toggle('rnd_tonemap', 'Tone Mapping', true),
      this.dropdown('rnd_tonemap_mode', 'Tonemap Mode',
        ['ACES', 'Reinhard', 'Filmic', 'Linear'], 'ACES'),
      this.toggle('rnd_vignette', 'Vignette', false),
      this.slider('rnd_vignette_strength', 'Vignette Strength', 0, 1, 0.3, 0.01),
      this.toggle('rnd_ca', 'Chromatic Aberration', false),
      this.slider('rnd_ca_strength', 'CA Strength', 0, 10, 2, 0.1),
      this.toggle('rnd_fxaa', 'FXAA Anti-Alias', false),
      this.toggle('rnd_dither', 'Dithering', true),
      this.toggle('rnd_grain', 'Film Grain', false),
      this.slider('rnd_grain_amount', 'Grain Amount', 0, 0.1, 0.02, 0.001),
    ]));
    p.appendChild(this.section('rnd-gi', 'Global Illumination', [
      this.toggle('rnd_gi', 'Enable GI', false),
      this.slider('rnd_gi_bounces', 'GI Bounces', 1, 8, 2, 1),
      this.slider('rnd_gi_intensity', 'GI Intensity', 0, 5, 1, 0.05),
    ]));
    p.appendChild(this.section('rnd-shadow', 'Shadows', [
      this.toggle('rnd_shadows', 'Enable Shadows', true),
      this.slider('rnd_shadow_bias', 'Shadow Bias', 0.0001, 0.01, 0.001, 0.0001),
      this.slider('rnd_shadow_soft', 'Softness', 0, 5, 1, 0.1),
    ]));
    return p;
  }
}

// ── Embedded CSS ────────────────────────────────────────────────
const PI_CSS = `
.property-inspector {
  font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
  background: #141414; color: #ccc; width: 100%; height: 100%;
  overflow: hidden; display: flex; flex-direction: column;
}
.pi-header {
  display: flex; align-items: center; gap: 6px;
  padding: 8px 12px; font-size: 12px; font-weight: 700;
  color: #e0e0e0; border-bottom: 1px solid #2a2a2a;
  flex-shrink: 0;
}
.pi-undo-btn, .pi-redo-btn {
  width: 26px; height: 22px; display: flex; align-items: center;
  justify-content: center; font-size: 13px;
  background: #222; border: 1px solid #444; color: #999;
  border-radius: 3px; cursor: pointer; transition: all 0.12s;
}
.pi-undo-btn:hover, .pi-redo-btn:hover { background: #333; color: #ddd; }
.pi-redo-btn { margin-left: 2px; }
.pi-tabs {
  display: flex; border-bottom: 1px solid #333; flex-shrink: 0;
}
.prop-tab {
  flex: 1; padding: 7px 4px; text-align: center; font-size: 10px;
  font-weight: 600; color: #777; cursor: pointer;
  border-bottom: 2px solid transparent; transition: all 0.15s;
  text-transform: uppercase; letter-spacing: 0.4px;
}
.prop-tab:hover { color: #bbb; background: #1a1a1a; }
.prop-tab.active { color: #fff; border-bottom-color: #4a9eff; }
.prop-panel {
  display: none; padding: 2px 0; overflow-y: auto; flex: 1;
}
.prop-panel.active { display: block; }
.pi-section { border-bottom: 1px solid #1e1e1e; }
.pi-section-bar {
  display: flex; align-items: center; gap: 6px;
  padding: 5px 12px; cursor: pointer; user-select: none;
  background: #181818; font-size: 10px; font-weight: 700;
  color: #999; text-transform: uppercase; letter-spacing: 0.6px;
  transition: background 0.12s;
}
.pi-section-bar:hover { background: #222; }
.pi-arrow-icon { font-size: 7px; transition: transform 0.15s; width: 10px; }
.pi-section.collapsed .pi-arrow-icon { transform: rotate(-90deg); }
.pi-section.collapsed .pi-section-body { display: none; }
.pi-section-body { padding: 2px 12px 6px; }
.pi-row {
  display: flex; align-items: center; justify-content: space-between;
  padding: 2px 0; gap: 8px; min-height: 24px;
}
.pi-label {
  font-size: 11px; color: #999; min-width: 72px;
  white-space: nowrap; flex-shrink: 0;
}
.pi-slider-wrap {
  display: flex; align-items: center; gap: 6px; flex: 1; max-width: 200px;
}
.pi-slider {
  flex: 1; height: 3px; -webkit-appearance: none; appearance: none;
  background: #333; border-radius: 2px; outline: none; cursor: pointer;
}
.pi-slider::-webkit-slider-thumb {
  -webkit-appearance: none; width: 12px; height: 12px;
  background: #4a9eff; border-radius: 50%; cursor: pointer;
  border: 2px solid #141414;
}
.pi-slider::-moz-range-thumb {
  width: 12px; height: 12px; background: #4a9eff;
  border-radius: 50%; cursor: pointer; border: 2px solid #141414;
}
.pi-val {
  font-size: 10px; color: #666; min-width: 32px;
  text-align: right; font-variant-numeric: tabular-nums;
}
.pi-color-wrap { flex: 1; max-width: 200px; }
.pi-color {
  width: 100%; height: 22px; border: 1px solid #333;
  border-radius: 3px; cursor: pointer; background: none;
  padding: 1px;
}
.pi-color::-webkit-color-swatch-wrapper { padding: 1px; }
.pi-color::-webkit-color-swatch { border: none; border-radius: 2px; }
.pi-input {
  background: #1a1a1a; border: 1px solid #333; color: #ddd;
  padding: 3px 6px; border-radius: 3px; font-size: 11px;
  width: 80px; font-variant-numeric: tabular-nums;
}
.pi-input:focus { border-color: #4a9eff; outline: none; }
.pi-input-sm { width: 54px; }
.pi-vec3-wrap { display: flex; gap: 4px; flex: 1; max-width: 200px; }
.pi-vec3-input { display: flex; align-items: center; gap: 2px; }
.pi-vec3-axis {
  font-size: 8px; color: #555; font-weight: 800;
  text-transform: uppercase; min-width: 10px;
}
.pi-select {
  background: #1a1a1a; border: 1px solid #333; color: #ddd;
  padding: 3px 6px; border-radius: 3px; font-size: 11px;
  flex: 1; max-width: 200px; cursor: pointer;
}
.pi-select:focus { border-color: #4a9eff; outline: none; }
.pi-toggle-wrap { flex: 1; max-width: 200px; }
.pi-toggle { accent-color: #4a9eff; cursor: pointer; width: 14px; height: 14px; }
.pi-tex-row { flex-direction: column; align-items: stretch; padding: 2px 0; }
.pi-tex-row .pi-label { min-width: 0; margin-bottom: 2px; }
.pi-tex-wrap {
  display: flex; align-items: center; gap: 8px; padding-left: 80px;
}
.pi-tex-preview {
  width: 36px; height: 36px; border: 1px solid #333; border-radius: 3px;
  background: #1e1e1e; background-size: cover; background-position: center;
  flex-shrink: 0;
}
.pi-tex-drop {
  font-size: 9px; color: #555; padding: 3px 8px;
  border: 1px dashed #333; border-radius: 3px; cursor: pointer;
  transition: all 0.12s;
}
.pi-tex-drop:hover { border-color: #4a9eff; color: #999; }
.pi-tex-file { display: none; }
`;

// ── generatePropertiesJS: returns the full JS source as a string ──
// Used by the VENGIANCE workspace builder to embed this module.
function generatePropertiesJS() {
  // Return the source of PropertyBinding + PropertyInspector + PI_CSS
  // so the workspace can inject it into the renderer's context.
  return `
class PropertyBinding {
  constructor(id, sceneObj, prop, opts = {}) {
    this.id = id; this.sceneObj = sceneObj; this.prop = prop;
    this.type = opts.type || 'float';
    this.undoStack = []; this.redoStack = []; this.locked = false;
    this.el = null; this.callbacks = [];
    this.init();
  }
  init() {
    this.el = document.getElementById(this.id);
    if (!this.el) return;
    this.el.addEventListener('input', () => this.onInput());
    this.el.addEventListener('change', () => this.onChange());
  }
  pushUndo(oldVal) {
    this.undoStack.push(oldVal);
    if (this.undoStack.length > 100) this.undoStack.shift();
    this.redoStack.length = 0;
  }
  undo() {
    if (!this.undoStack.length) return;
    const cur = this.getValue();
    this.redoStack.push(cur);
    const prev = this.undoStack.pop();
    this.locked = true; this.setValue(prev); this.syncScene(prev);
    this.locked = false; this.emit('undo', prev);
  }
  redo() {
    if (!this.redoStack.length) return;
    const cur = this.getValue();
    this.undoStack.push(cur);
    const next = this.redoStack.pop();
    this.locked = true; this.setValue(next); this.syncScene(next);
    this.locked = false; this.emit('redo', next);
  }
  getValue() {
    if (!this.el) return 0;
    if (this.type === 'bool') return this.el.checked;
    if (this.type === 'float' || this.type === 'int') return Number(this.el.value);
    return this.el.value;
  }
  setValue(v) {
    if (!this.el) return;
    if (this.type === 'bool') this.el.checked = !!v;
    else this.el.value = v;
  }
  syncScene(v) {
    if (!this.sceneObj) return;
    const keys = this.prop.split('.');
    let obj = this.sceneObj;
    for (let i = 0; i < keys.length - 1; i++) obj = obj[keys[i]];
    const last = keys[keys.length - 1];
    const old = obj[last]; obj[last] = v;
    this.emit('sceneChange', { prop: this.prop, value: v, old });
  }
  onInput() { if (!this.locked) this.syncScene(this.getValue()); }
  onChange() {
    if (this.locked) return;
    const v = this.getValue();
    if (!this.undoStack.length || this.undoStack[this.undoStack.length - 1] !== v)
      this.pushUndo(v);
  }
  onSceneUpdate(v) { if (this.locked) return; this.locked = true; this.setValue(v); this.locked = false; }
  emit(e, d) { this.callbacks.forEach(cb => cb(e, d)); }
  on(cb) { this.callbacks.push(cb); return () => { this.callbacks = this.callbacks.filter(c => c !== cb); }; }
  destroy() {
    if (this.el) { this.el.removeEventListener('input', this.onInput); this.el.removeEventListener('change', this.onChange); }
    this.callbacks = [];
  }
}

class PropertyInspector {
  constructor(containerId, scene) {
    this.container = document.getElementById(containerId);
    this.scene = scene || {};
    this.bindings = {};
    this.activeTab = 'material';
    this.collapsed = {};
    this.undoHistory = []; this.redoHistory = []; this.maxHistory = 50;
    if (this.container) this.render();
  }
  track(id, sceneObj, prop, opts = {}) {
    const b = new PropertyBinding(id, sceneObj, prop, opts);
    this.bindings[id] = b;
    b.on((evt, data) => {
      if (evt === 'sceneChange') {
        this.undoHistory.push({ id, old: data.old, new: data.value });
        if (this.undoHistory.length > this.maxHistory) this.undoHistory.shift();
        this.redoHistory.length = 0;
      }
    });
    return b;
  }
  undo() {
    if (!this.undoHistory.length) return;
    const e = this.undoHistory.pop();
    const b = this.bindings[e.id];
    if (b) { this.redoHistory.push(e); b.onSceneUpdate(e.old); b.syncScene(e.old); }
  }
  redo() {
    if (!this.redoHistory.length) return;
    const e = this.redoHistory.pop();
    const b = this.bindings[e.id];
    if (b) { this.undoHistory.push(e); b.onSceneUpdate(e.new); b.syncScene(e.new); }
  }
  toggleSection(name) {
    this.collapsed[name] = !this.collapsed[name];
    const s = this.container.querySelector('[data-section="' + name + '"]');
    if (s) s.classList.toggle('collapsed');
  }
  switchTab(tab) {
    this.activeTab = tab;
    this.container.querySelectorAll('.prop-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
    this.container.querySelectorAll('.prop-panel').forEach(p => p.classList.toggle('active', p.dataset.panel === tab));
  }
  render() {
    this.container.innerHTML = '';
    this.container.className = 'property-inspector';
    const st = document.createElement('style');
    st.textContent = PI_CSS;
    this.container.appendChild(st);
    const hdr = this.mk('div','pi-header','Properties');
    const ub = this.mk('button','pi-undo-btn','\\u21A9');
    ub.title='Undo'; ub.onclick=()=>this.undo();
    const rb = this.mk('button','pi-redo-btn','\\u21AA');
    rb.title='Redo'; rb.onclick=()=>this.redo();
    hdr.appendChild(ub); hdr.appendChild(rb);
    this.container.appendChild(hdr);
    const tabs = this.mk('div','pi-tabs');
    ['Material','Scene','Camera','Render'].forEach(l=>{
      const k=l.toLowerCase();
      const t=this.mk('div','prop-tab',l);
      t.dataset.tab=k; t.onclick=()=>this.switchTab(k);
      if(k===this.activeTab) t.classList.add('active');
      tabs.appendChild(t);
    });
    this.container.appendChild(tabs);
    this.container.appendChild(this.matPanel());
    this.container.appendChild(this.scnPanel());
    this.container.appendChild(this.camPanel());
    this.container.appendChild(this.rndPanel());
    this.switchTab(this.activeTab);
  }
  mk(t,c,tx){const e=document.createElement(t);if(c)e.className=c;if(tx)e.textContent=tx;return e;}
  sec(n,t,ch){
    const s=this.mk('div','pi-section');s.dataset.section=n;
    if(this.collapsed[n])s.classList.add('collapsed');
    const b=this.mk('div','pi-section-bar');
    const a=this.mk('span','pi-arrow-icon',this.collapsed[n]?'\\u25B6':'\\u25BC');
    const tt=this.mk('span','pi-section-title',t);
    b.appendChild(a);b.appendChild(tt);
    b.onclick=()=>this.toggleSection(n);s.appendChild(b);
    const bd=this.mk('div','pi-section-body');
    ch.forEach(c=>bd.appendChild(c));s.appendChild(bd);return s;
  }
  row(l,c){const r=this.mk('div','pi-row');r.appendChild(l);r.appendChild(c);return r;}
  lbl(t){return this.mk('label','pi-label',t);}
  slider(id,label,min,max,val,step){
    const w=this.mk('div','pi-slider-wrap');
    const i=document.createElement('input');
    i.type='range';i.id=id;i.className='pi-slider';
    i.min=min;i.max=max;i.step=step||0.01;i.value=val??min;
    const vs=this.mk('span','pi-val',String(i.value));
    i.oninput=()=>{vs.textContent=i.value;};
    w.appendChild(i);w.appendChild(vs);
    return this.row(this.lbl(label),w);
  }
  color(id,label,hex){
    const w=this.mk('div','pi-color-wrap');
    const i=document.createElement('input');
    i.type='color';i.id=id;i.className='pi-color';i.value=hex||'#fff';
    w.appendChild(i);return this.row(this.lbl(label),w);
  }
  vec3(id,label,x,y,z){
    const w=this.mk('div','pi-vec3-wrap');
    ['x','y','z'].forEach((a,i)=>{
      const v=[x,y,z][i];
      const s=this.mk('div','pi-vec3-input');
      const al=this.mk('span','pi-vec3-axis',a.toUpperCase());
      const inp=document.createElement('input');
      inp.type='number';inp.id=id+'_'+a;inp.className='pi-input pi-input-sm';
      inp.step='0.1';inp.value=v??0;
      s.appendChild(al);s.appendChild(inp);w.appendChild(s);
    });
    return this.row(this.lbl(label),w);
  }
  select(id,label,opts,sel){
    const s=document.createElement('select');s.id=id;s.className='pi-select';
    opts.forEach(o=>{
      const op=document.createElement('option');
      const v=typeof o==='string'?o:(o.value||o.label);
      const t=typeof o==='string'?o:(o.label||o.value);
      op.value=v;op.textContent=t;if(v===sel)op.selected=true;s.appendChild(op);
    });
    return this.row(this.lbl(label),s);
  }
  tog(id,label,ck){
    const w=this.mk('div','pi-toggle-wrap');
    const i=document.createElement('input');
    i.type='checkbox';i.id=id;i.className='pi-toggle';i.checked=!!ck;
    w.appendChild(i);return this.row(this.lbl(label),w);
  }
  num(id,label,val,o={}){
    const i=document.createElement('input');
    i.type='number';i.id=id;i.className='pi-input';i.value=val??0;
    if(o.min!==undefined)i.min=o.min;if(o.max!==undefined)i.max=o.max;
    if(o.step!==undefined)i.step=o.step;
    return this.row(this.lbl(label),i);
  }
  texSlot(id,label){
    const r=this.mk('div','pi-row pi-tex-row');
    const l=this.lbl(label);const w=this.mk('div','pi-tex-wrap');
    const pv=this.mk('div','pi-tex-preview');pv.id=id+'_preview';
    const dr=this.mk('div','pi-tex-drop','Drop / Click');
    const fi=document.createElement('input');
    fi.type='file';fi.id=id+'_input';fi.className='pi-tex-file';fi.accept='image/*';
    dr.onclick=()=>fi.click();
    fi.onchange=e=>{const f=e.target.files[0];if(!f)return;
      const rd=new FileReader();rd.onload=ev=>{
        pv.style.backgroundImage='url('+ev.target.result+')';dr.textContent=f.name;};
      rd.readAsDataURL(f);};
    w.appendChild(pv);w.appendChild(dr);w.appendChild(fi);
    r.appendChild(l);r.appendChild(w);return r;
  }
  matPanel(){
    const p=this.mk('div','prop-panel');p.dataset.panel='material';
    const s=(n,t,c)=>this.sec(n,t,c);
    p.appendChild(s('mat-albedo','Albedo',[
      this.color('mat_albedo_color','Color','#ffffff'),
      this.slider('mat_albedo_ior','IOR',1,2.5,1.5,0.01)]));
    p.appendChild(s('mat-rough','Roughness',[
      this.slider('mat_roughness','Roughness',0,1,0.5,0.01),
      this.slider('mat_roughness_scale','Scale',0.01,10,1,0.01)]));
    p.appendChild(s('mat-metal','Metallic',[
      this.slider('mat_metallic','Metallic',0,1,0,0.01),
      this.slider('mat_metallic_rough','Rough',0,1,0.5,0.01)]));
    p.appendChild(s('mat-emission','Emission',[
      this.color('mat_emission_color','Color','#ffffff'),
      this.slider('mat_emission_intensity','Intensity',0,50,0,0.1)]));
    p.appendChild(s('mat-sss','Subsurface Scattering',[
      this.color('mat_sss_color','Color','#ff6644'),
      this.slider('mat_sss_strength','Strength',0,1,0,0.01),
      this.slider('mat_sss_radius','Radius',0,5,1,0.01)]));
    p.appendChild(s('mat-normal','Normal Map',[
      this.slider('mat_normal_strength','Strength',0,3,1,0.01)]));
    p.appendChild(s('mat-tex','Texture Slots',[
      this.texSlot('mat_tex_albedo','Albedo'),
      this.texSlot('mat_tex_normal','Normal'),
      this.texSlot('mat_tex_roughness','Roughness'),
      this.texSlot('mat_tex_metallic','Metallic'),
      this.texSlot('mat_tex_emission','Emission'),
      this.texSlot('mat_tex_ao','AO'),
      this.texSlot('mat_tex_height','Height')]));
    return p;
  }
  scnPanel(){
    const p=this.mk('div','prop-panel');p.dataset.panel='scene';
    const sky=['Clear Blue','Sunset','Overcast','Night','Dawn','Studio','Forest','Desert','Arctic','Custom'];
    p.appendChild(this.sec('sc-sky','Sky',[
      this.select('sc_sky_preset','Preset',sky,'Clear Blue'),
      this.slider('sc_sky_turbidity','Turbidity',1,10,2,0.1),
      this.slider('sc_sky_exposure','Exposure',0,5,1,0.05)]));
    p.appendChild(this.sec('sc-sun','Sun',[
      this.slider('sc_sun_angle','Azimuth',0,360,45,1),
      this.slider('sc_sun_elevation','Elevation',0,90,30,1),
      this.slider('sc_sun_intensity','Intensity',0,100,30,0.5),
      this.slider('sc_sun_softness','Softness',0,1,0.1,0.01)]));
    p.appendChild(this.sec('sc-ambient','Ambient',[
      this.color('sc_ambient_color','Color','#8899bb'),
      this.slider('sc_ambient_intensity','Intensity',0,5,0.5,0.01)]));
    p.appendChild(this.sec('sc-fog','Fog',[
      this.tog('sc_fog_enabled','Enabled',false),
      this.slider('sc_fog_density','Density',0,1,0.05,0.001),
      this.color('sc_fog_color','Color','#cccccc'),
      this.slider('sc_fog_height','Height Falloff',0,50,10,0.5)]));
    p.appendChild(this.sec('sc-wind','Wind',[
      this.slider('sc_wind_speed','Speed',0,50,5,0.5),
      this.slider('sc_wind_direction','Direction',0,360,0,1),
      this.slider('sc_wind_turbulence','Turbulence',0,1,0.3,0.01)]));
    return p;
  }
  camPanel(){
    const p=this.mk('div','prop-panel');p.dataset.panel='camera';
    p.appendChild(this.sec('cam-pos','Position',[
      this.vec3('cam_pos','Position',0,3,-5)]));
    p.appendChild(this.sec('cam-target','Target',[
      this.vec3('cam_target','Target',0,1,0)]));
    p.appendChild(this.sec('cam-fov','Field of View',[
      this.slider('cam_fov','FOV',10,120,60,1)]));
    p.appendChild(this.sec('cam-clip','Clipping',[
      this.num('cam_clip_near','Near',0.01,{min:0.001,max:100,step:0.01}),
      this.num('cam_clip_far','Far',1000,{min:10,max:100000,step:10})]));
    p.appendChild(this.sec('cam-dof','Depth of Field',[
      this.tog('cam_dof_enabled','Enabled',false),
      this.num('cam_dof_focal','Focal Distance',5,{min:0.1,max:1000,step:0.1}),
      this.slider('cam_dof_aperture','Aperture',0.1,32,2.8,0.1),
      this.slider('cam_dof_blades','Blades',3,12,6,1)]));
    p.appendChild(this.sec('cam-look','Look Controls',[
      this.slider('cam_exposure','Exposure',0,5,1,0.05),
      this.slider('cam_gamma','Gamma',0.5,3,2.2,0.05),
      this.tog('cam_fisheye','Fisheye',false)]));
    return p;
  }
  rndPanel(){
    const p=this.mk('div','prop-panel');p.dataset.panel='render';
    const rp=[{v:'1920x1080',l:'1920x1080 (Full HD)'},{v:'2560x1440',l:'2560x1440 (2K)'},
      {v:'3840x2160',l:'3840x2160 (4K)'},{v:'1280x720',l:'1280x720 (HD)'},
      {v:'512x512',l:'512x512'},{v:'1024x1024',l:'1024x1024'},{v:'custom',l:'Custom'}];
    const fo=[{v:'png',l:'PNG'},{v:'ppm',l:'PPM'},{v:'exr',l:'EXR'},{v:'jpg',l:'JPEG'}];
    p.appendChild(this.sec('rnd-res','Resolution',[
      this.select('rnd_resolution','Preset',rp,'1920x1080'),
      this.num('rnd_width','Width',1920,{min:64,max:8192,step:1}),
      this.num('rnd_height','Height',1080,{min:64,max:8192,step:1})]));
    p.appendChild(this.sec('rnd-quality','Quality',[
      this.slider('rnd_max_steps','Max Steps',16,512,128,1),
      this.slider('rnd_samples','Samples/Pixel',1,32,4,1),
      this.slider('rnd_bounce_limit','Bounce Limit',1,16,4,1),
      this.slider('rnd_step_size','Step Size',0.01,1,0.1,0.005)]));
    p.appendChild(this.sec('rnd-output','Output',[
      this.select('rnd_format','Format',fo,'png'),
      this.num('rnd_scale','Scale',1,{min:0.25,max:4,step:0.25})]));
    p.appendChild(this.sec('rnd-post','Post Processing',[
      this.tog('rnd_bloom','Bloom',false),
      this.slider('rnd_bloom_intensity','Intensity',0,2,0.3,0.01),
      this.tog('rnd_tonemap','Tone Mapping',true),
      this.select('rnd_tonemap_mode','Mode',['ACES','Reinhard','Filmic','Linear'],'ACES'),
      this.tog('rnd_vignette','Vignette',false),
      this.slider('rnd_vignette_strength','Strength',0,1,0.3,0.01),
      this.tog('rnd_ca','Chromatic Aberration',false),
      this.slider('rnd_ca_strength','Strength',0,10,2,0.1),
      this.tog('rnd_fxaa','FXAA',false),
      this.tog('rnd_dither','Dithering',true),
      this.tog('rnd_grain','Film Grain',false),
      this.slider('rnd_grain_amount','Amount',0,0.1,0.02,0.001)]));
    p.appendChild(this.sec('rnd-gi','Global Illumination',[
      this.tog('rnd_gi','Enable GI',false),
      this.slider('rnd_gi_bounces','Bounces',1,8,2,1),
      this.slider('rnd_gi_intensity','Intensity',0,5,1,0.05)]));
    p.appendChild(this.sec('rnd-shadow','Shadows',[
      this.tog('rnd_shadows','Enable Shadows',true),
      this.slider('rnd_shadow_bias','Bias',0.0001,0.01,0.001,0.0001),
      this.slider('rnd_shadow_soft','Softness',0,5,1,0.1)]));
    return p;
  }
}

const PI_CSS = \`${PI_CSS.replace(/`/g, '\\`')}\`;
`;
}

export { PropertyBinding, PropertyInspector, generatePropertiesJS };

export function generateJS() { return generatePropertiesJS(); }
