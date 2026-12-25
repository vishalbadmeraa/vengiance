// Color Grading — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateColorGradingJS() {
  return `
// ============================================================================
// VENGIANCE Color Grading — Canvas-based color correction panel
// ============================================================================

const VENGIANCE_ColorGrading = (() => {
  const TH = {
    bg: '#0a0a0f', panel: '#151520', border: '#222',
    text: '#ccc', accent: '#66ccff', accentDim: '#334',
    hover: '#1c1c2c', inputBg: '#0d0d14', btnBg: '#1a1a28',
    green: '#60f060', yellow: '#f0c060', red: '#f06060',
  };

  const PRESETS = [
    { name: 'Neutral', contrast:0,brightness:0,saturation:100,hue:0,temp:0,tint:0,exposure:0,gamma:100,shadows:0,highlights:0,whites:0,blacks:0,lift:[0,0,0],gammaC:[.5,.5,.5],gain:[1,1,1],curves:{rgb:[[0,0],[.25,.25],[.5,.5],[.75,.75],[1,1]],r:[[0,0],[.5,.5],[1,1]],g:[[0,0],[.5,.5],[1,1]],b:[[0,0],[.5,.5],[1,1]]},lut:null },
    { name: 'Cinematic', contrast:25,brightness:-5,saturation:85,hue:0,temp:-10,tint:5,exposure:-2,gamma:95,shadows:-15,highlights:10,whites:5,blacks:-10,lift:[.05,.02,0],gammaC:[.45,.48,.55],gain:[1.1,.95,.85],curves:{rgb:[[0,0],[.15,.2],[.4,.45],[.7,.7],[1,.95]],r:[[0,0],[.5,.5],[1,.95]],g:[[0,0],[.5,.5],[1,.95]],b:[[0,.05],[.5,.5],[1,.95]]},lut:null },
    { name: 'Teal-Orange', contrast:30,brightness:0,saturation:90,hue:0,temp:-5,tint:8,exposure:0,gamma:90,shadows:-10,highlights:15,whites:10,blacks:-5,lift:[0,.02,.08],gammaC:[.48,.5,.45],gain:[1.05,1,.85],curves:{rgb:[[0,0],[.2,.25],[.5,.5],[.8,.75],[1,.98]],r:[[0,0],[.5,.55],[1,1]],g:[[0,0],[.5,.5],[1,.95]],b:[[0,.08],[.5,.45],[1,.85]]},lut:null },
    { name: 'Vintage', contrast:-10,brightness:5,saturation:70,hue:0,temp:15,tint:-5,exposure:3,gamma:105,shadows:10,highlights:-5,whites:-5,blacks:10,lift:[.04,.02,.01],gammaC:[.52,.48,.42],gain:[.9,.85,.75],curves:{rgb:[[0,.05],[.2,.25],[.5,.48],[.8,.72],[1,.9]],r:[[0,.03],[.5,.48],[1,.92]],g:[[0,.02],[.5,.48],[1,.9]],b:[[0,.06],[.5,.45],[1,.85]]},lut:null },
    { name: 'B&W (Luminance)', contrast:20,brightness:0,saturation:0,hue:0,temp:0,tint:0,exposure:0,gamma:100,shadows:0,highlights:0,whites:0,blacks:0,lift:[0,0,0],gammaC:[.5,.5,.5],gain:[1,1,1],curves:{rgb:[[0,0],[.5,.5],[1,1]],r:[[0,0],[.5,.5],[1,1]],g:[[0,0],[.5,.5],[1,1]],b:[[0,0],[.5,.5],[1,1]]},lut:null },
    { name: 'Bleach Bypass', contrast:40,brightness:-5,saturation:60,hue:0,temp:-5,tint:0,exposure:-5,gamma:85,shadows:-20,highlights:20,whites:15,blacks:-15,lift:[0,0,0],gammaC:[.42,.45,.48],gain:[1.2,1.1,.95],curves:{rgb:[[0,-.02],[.2,.3],[.5,.55],[.8,.8],[1,1.02]],r:[[0,0],[.5,.55],[1,1.05]],g:[[0,0],[.5,.5],[1,1]],b:[[0,0],[.5,.45],[1,.95]]},lut:null },
    { name: 'Warm Summer', contrast:10,brightness:5,saturation:110,hue:5,temp:20,tint:-3,exposure:5,gamma:105,shadows:5,highlights:5,whites:10,blacks:5,lift:[.03,.01,0],gammaC:[.52,.5,.46],gain:[1.05,1,.9],curves:{rgb:[[0,0],[.2,.22],[.5,.52],[.8,.78],[1,1]],r:[[0,0],[.5,.52],[1,1.02]],g:[[0,0],[.5,.5],[1,1]],b:[[0,.02],[.5,.46],[1,.92]]},lut:null },
    { name: 'Cool Moonlight', contrast:20,brightness:-3,saturation:80,hue:0,temp:-20,tint:5,exposure:-3,gamma:95,shadows:-5,highlights:0,whites:0,blacks:-5,lift:[0,.02,.06],gammaC:[.46,.48,.54],gain:[.9,.95,1.05],curves:{rgb:[[0,.02],[.2,.22],[.5,.48],[.8,.72],[1,.98]],r:[[0,0],[.5,.47],[1,.92]],g:[[0,.01],[.5,.48],[1,.95]],b:[[0,.06],[.5,.52],[1,1.02]]},lut:null },
    { name: 'Muted Film', contrast:15,brightness:0,saturation:65,hue:-3,temp:5,tint:2,exposure:0,gamma:100,shadows:0,highlights:0,whites:0,blacks:0,lift:[.02,.015,.01],gammaC:[.48,.48,.48],gain:[.95,.95,.95],curves:{rgb:[[0,.03],[.2,.23],[.5,.48],[.8,.73],[1,.97]],r:[[0,.02],[.5,.48],[1,.97]],g:[[0,.01],[.5,.48],[1,.96]],b:[[0,.03],[.5,.47],[1,.95]]},lut:null },
    { name: 'High Contrast Noir', contrast:50,brightness:-8,saturation:20,hue:0,temp:0,tint:0,exposure:-8,gamma:80,shadows:-25,highlights:25,whites:20,blacks:-20,lift:[0,0,0],gammaC:[.4,.4,.4],gain:[1.3,1.3,1.3],curves:{rgb:[[0,-.03],[.25,.35],[.5,.55],[.75,.75],[1,1.03]],r:[[0,0],[.5,.55],[1,1.05]],g:[[0,0],[.5,.5],[1,1]],b:[[0,-.02],[.5,.48],[1,.98]]},lut:null },
    { name: 'Dreamy Pastel', contrast:-15,brightness:8,saturation:130,hue:5,temp:10,tint:-5,exposure:8,gamma:115,shadows:15,highlights:-10,whites:-8,blacks:12,lift:[.06,.04,.03],gammaC:[.55,.53,.5],gain:[.85,.88,.92],curves:{rgb:[[0,.06],[.2,.28],[.5,.55],[.8,.78],[1,.94]],r:[[0,.04],[.5,.52],[1,.93]],g:[[0,.03],[.5,.5],[1,.94]],b:[[0,.05],[.5,.48],[1,.95]]},lut:null },
    { name: 'Horror / Sickly', contrast:35,brightness:-10,saturation:40,hue:-10,temp:-5,tint:10,exposure:-10,gamma:85,shadows:-20,highlights:5,whites:0,blacks:-15,lift:[.02,.04,0],gammaC:[.42,.48,.4],gain:[1.1,.85,.75],curves:{rgb:[[0,-.02],[.2,.28],[.5,.48],[.8,.68],[1,.98]],r:[[0,0],[.5,.48],[1,1.02]],g:[[0,.02],[.5,.5],[1,.9]],b:[[0,-.02],[.5,.42],[1,.82]]},lut:null },
  ];

  const BUILTIN_LUTS = [
    'Neutral.cube', 'FilmStandard.cube', 'FilmVibrant.cube', 'Kodak2383.cube',
    'Fuji3510.cube', 'ACES.cube', 'Rec709.cube', 'SLog2toRec709.cube',
    'VLogtoRec709.cube', 'LUTtoLog.cube', 'FlatToCinematic.cube', 'WarmGolden.cube',
    'CoolTeal.cube', 'BleachBypassLUT.cube', 'PastelSoft.cube'
  ];

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

  function lerp(a, b, t) { return a + (b - a) * t; }

  function hsvToRgb(h, s, v) {
    h = ((h % 360) + 360) % 360;
    const c = v * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = v - c;
    let r, g, b;
    if (h < 60) { r = c; g = x; b = 0; }
    else if (h < 120) { r = x; g = c; b = 0; }
    else if (h < 180) { r = 0; g = c; b = x; }
    else if (h < 240) { r = 0; g = x; b = c; }
    else if (h < 300) { r = x; g = 0; b = c; }
    else { r = c; g = 0; b = x; }
    return [r + m, g + m, b + m];
  }

  function rgbToHsv(r, g, b) {
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    const d = mx - mn;
    let h = 0;
    const s = mx === 0 ? 0 : d / mx;
    const v = mx;
    if (d !== 0) {
      if (mx === r) h = ((g - b) / d + (g < b ? 6 : 0)) * 60;
      else if (mx === g) h = ((b - r) / d + 2) * 60;
      else h = ((r - g) / d + 4) * 60;
    }
    return [h, s, v];
  }

  function rgbToY(r, g, b) {
    return 0.299 * r + 0.587 * g + 0.114 * b;
  }

  function interpolateCurve(value, points) {
    if (!points || points.length < 2) return value;
    if (value <= points[0][0]) return points[0][1];
    if (value >= points[points.length - 1][0]) return points[points.length - 1][1];
    for (let i = 0; i < points.length - 1; i++) {
      if (value >= points[i][0] && value <= points[i + 1][0]) {
        const t = (value - points[i][0]) / (points[i + 1][0] - points[i][0]);
        return lerp(points[i][1], points[i + 1][1], t);
      }
    }
    return value;
  }

  function applyColorGrade(pixels, grade, imgW, imgH) {
    const d = pixels.data;
    const lut = grade._lutData;
    const lutSize = lut ? Math.cbrt(lut.length / 4) : 0;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i] / 255, g = d[i + 1] / 255, b = d[i + 2] / 255;

      if (lut && lutSize >= 2) {
        const idxR = clamp(r, 0, 0.9999) * (lutSize - 1);
        const idxG = clamp(g, 0, 0.9999) * (lutSize - 1);
        const idxB = clamp(b, 0, 0.9999) * (lutSize - 1);
        const ir = Math.floor(idxR), ig = Math.floor(idxG), ib = Math.floor(idxB);
        const fr = idxR - ir, fg = idxG - ig, fb = idxB - ib;
        const g1 = (ir * lutSize * lutSize + ig * lutSize + ib) * 4;
        const g2 = (Math.min(ir + 1, lutSize - 1) * lutSize * lutSize + ig * lutSize + ib) * 4;
        const g3 = (ir * lutSize * lutSize + Math.min(ig + 1, lutSize - 1) * lutSize + ib) * 4;
        const g4 = (Math.min(ir + 1, lutSize - 1) * lutSize * lutSize + Math.min(ig + 1, lutSize - 1) * lutSize + ib) * 4;
        const g5 = (ir * lutSize * lutSize + ig * lutSize + Math.min(ib + 1, lutSize - 1)) * 4;
        const g6 = (Math.min(ir + 1, lutSize - 1) * lutSize * lutSize + ig * lutSize + Math.min(ib + 1, lutSize - 1)) * 4;
        const g7 = (ir * lutSize * lutSize + Math.min(ig + 1, lutSize - 1) * lutSize + Math.min(ib + 1, lutSize - 1)) * 4;
        const g8 = (Math.min(ir + 1, lutSize - 1) * lutSize * lutSize + Math.min(ig + 1, lutSize - 1) * lutSize + Math.min(ib + 1, lutSize - 1)) * 4;
        const lerp3 = (a, b, c, d, e, f, g, h, t1, t2, t3) => {
          const l1 = lerp(a, b, t1), l2 = lerp(c, d, t1), l3 = lerp(e, f, t1), l4 = lerp(g, h, t1);
          return lerp(lerp(l1, l2, t2), lerp(l3, l4, t2), t3);
        };
        r = lerp3(lut[g1], lut[g2], lut[g3], lut[g4], lut[g5], lut[g6], lut[g7], lut[g8], fr, fg, fb) / 255;
        g = lerp3(lut[g1 + 1], lut[g2 + 1], lut[g3 + 1], lut[g4 + 1], lut[g5 + 1], lut[g6 + 1], lut[g7 + 1], lut[g8 + 1], fr, fg, fb) / 255;
        b = lerp3(lut[g1 + 2], lut[g2 + 2], lut[g3 + 2], lut[g4 + 2], lut[g5 + 2], lut[g6 + 2], lut[g7 + 2], lut[g8 + 2], fr, fg, fb) / 255;
      }

      r = clamp(interpolateCurve(r, grade.curves.r), 0, 1);
      g = clamp(interpolateCurve(g, grade.curves.g), 0, 1);
      b = clamp(interpolateCurve(b, grade.curves.b), 0, 1);
      const luma = rgbToY(r, g, b);
      const gradedLuma = clamp(interpolateCurve(luma, grade.curves.rgb), 0, 1);
      const ratio = luma > 0.001 ? gradedLuma / luma : 1;
      r *= ratio; g *= ratio; b *= ratio;

      const exp = Math.pow(2, grade.exposure / 20);
      r *= exp; g *= exp; b *= exp;

      const tempVal = grade.temperature / 50;
      r *= (1 + tempVal * 0.1); b *= (1 - tempVal * 0.1);
      const tintVal = grade.tint / 50;
      g *= (1 + tintVal * 0.06);

      const liftR = grade.lift[0], liftG = grade.lift[1], liftB = grade.lift[2];
      const gR = grade.gammaC[0], gG = grade.gammaC[1], gB = grade.gammaC[2];
      const gaR = grade.gain[0], gaG = grade.gain[1], gaB = grade.gain[2];

      r = clamp(Math.pow(r * gaR + liftR, 1 / (gR * 2)), 0, 1);
      g = clamp(Math.pow(g * gaG + liftG, 1 / (gG * 2)), 0, 1);
      b = clamp(Math.pow(b * gaB + liftB, 1 / (gB * 2)), 0, 1);

      const contrast = (grade.contrast + 100) / 100;
      r = clamp(Math.pow(r, 1 / contrast), 0, 1);
      g = clamp(Math.pow(g, 1 / contrast), 0, 1);
      b = clamp(Math.pow(b, 1 / contrast), 0, 1);

      r += grade.brightness / 200;
      g += grade.brightness / 200;
      b += grade.brightness / 200;

      const sat = grade.saturation / 100;
      const gray = rgbToY(r, g, b);
      r = lerp(gray, r, sat);
      g = lerp(gray, g, sat);
      b = lerp(gray, b, sat);

      if (grade.hue) {
        const hsv = rgbToHsv(r, g, b);
        hsv[0] = ((hsv[0] + grade.hue) % 360 + 360) % 360;
        const rgb2 = hsvToRgb(hsv[0], hsv[1], hsv[2]);
        r = rgb2[0]; g = rgb2[1]; b = rgb2[2];
      }

      const gammaShift = grade.gamma / 100;
      r = clamp(Math.pow(r, 1 / gammaShift), 0, 1);
      g = clamp(Math.pow(g, 1 / gammaShift), 0, 1);
      b = clamp(Math.pow(b, 1 / gammaShift), 0, 1);

      r = clamp(r + (grade.shadows / 200) * (1 - luma), 0, 1);
      g = clamp(g + (grade.shadows / 200) * (1 - luma), 0, 1);
      b = clamp(b + (grade.shadows / 200) * (1 - luma), 0, 1);
      r = clamp(r + (grade.highlights / 200) * luma, 0, 1);
      g = clamp(g + (grade.highlights / 200) * luma, 0, 1);
      b = clamp(b + (grade.highlights / 200) * luma, 0, 1);
      r = clamp(r + grade.whites / 200, 0, 1);
      g = clamp(g + grade.whites / 200, 0, 1);
      b = clamp(b + grade.whites / 200, 0, 1);
      r = clamp(r - grade.blacks / 200, 0, 1);
      g = clamp(g - grade.blacks / 200, 0, 1);
      b = clamp(b - grade.blacks / 200, 0, 1);

      d[i] = clamp(r * 255, 0, 255);
      d[i + 1] = clamp(g * 255, 0, 255);
      d[i + 2] = clamp(b * 255, 0, 255);
    }
    return pixels;
  }

  function parseCubeLUT(text) {
    const lines = text.split('\\n');
    let size = 0;
    const data = [];
    let reading = false;
    for (const line of lines) {
      const s = line.trim();
      if (s.startsWith('LUT_3D_SIZE')) { size = parseInt(s.split(/\s+/)[1]); reading = true; }
      else if (s.startsWith('LUT_1D_SIZE')) { size = parseInt(s.split(/\s+/)[1]); reading = true; }
      else if (reading && s.length > 0 && !s.startsWith('#')) {
        const parts = s.split(/\s+/).map(Number);
        if (parts.length >= 3 && !isNaN(parts[0])) {
          data.push(clamp(parts[0], 0, 1) * 255, clamp(parts[1], 0, 1) * 255, clamp(parts[2], 0, 1) * 255, 255);
        }
      }
    }
    if (size > 0 && data.length >= size * size * size * 4) {
      return { data: new Uint8ClampedArray(data), size };
    }
    return { data: new Uint8ClampedArray(64 * 64 * 64 * 4), size: 64 };
  }

  class ColorGrading {
    constructor() {
      this.grade = JSON.parse(JSON.stringify(PRESETS[0]));
      this.grade._lutData = null;
      this.grade.temperature = 0;
      this.grade.preserveLuma = true;
      this.currentPreset = 0;
      this.lutIndex = -1;
      this.beforeAfter = false;
      this.activeCurve = 'rgb';
      this.dragging = { active: false, type: null, index: -1, channel: null };
      this._imageCache = null;
      this._scopesDirty = true;
    }

    init(container) {
      this.container = container;
      container.innerHTML = this._buildHTML();
      container.style.cssText = 'background:' + TH.bg + ';color:' + TH.text + ';font-size:12px;overflow-y:auto;height:100%;display:flex;flex-direction:column;';

      const wrap = container.querySelector('.cg-wrap');
      this._els = {
        wrap,
        wheels: wrap.querySelector('.cg-wheels'),
        curves: wrap.querySelector('.cg-curves-wrap'),
        scopes: wrap.querySelector('.cg-scopes-wrap'),
        lgg: wrap.querySelector('.cg-lgg'),
        sliders: wrap.querySelector('.cg-sliders'),
        presets: wrap.querySelector('.cg-presets'),
        luts: wrap.querySelector('.cg-luts'),
        tools: wrap.querySelector('.cg-tools'),
      };

      this._initWheels();
      this._initScopes();
      this._initCurves();
      this._initLGG();
      this._initSliders();
      this._initPresets();
      this._initLUTs();
      this._initTools();
      this._loadTestImage();
      this._renderAll();
    }

    _buildHTML() {
      return \`<div class="cg-wrap" style="padding:8px;display:flex;flex-direction:column;gap:8px;overflow-y:auto;height:100%;">
        <style>
          .cg-section{border:1px solid \${TH.border};border-radius:4px;background:\${TH.panel};overflow:hidden}
          .cg-section-title{background:\${TH.btnBg};padding:4px 8px;font-size:10px;font-weight:700;text-transform:uppercase;color:#888;display:flex;justify-content:space-between;align-items:center;cursor:pointer;letter-spacing:.3px}
          .cg-section-title:hover{color:\${TH.accent}}
          .cg-section-body{padding:6px}
          .cg-row{display:flex;gap:6px;align-items:center;margin-bottom:3px}
          .cg-label{font-size:10px;color:#888;width:52px;flex-shrink:0;text-align:right}
          .cg-slider{-webkit-appearance:none;flex:1;height:3px;background:\${TH.border};border-radius:2px;outline:none}
          .cg-slider::-webkit-slider-thumb{-webkit-appearance:none;width:10px;height:10px;border-radius:50%;background:\${TH.accent};cursor:pointer;border:none}
          .cg-val{font-size:9px;color:\${TH.accent};width:30px;text-align:right;font-family:monospace}
          .cg-btn{background:\${TH.btnBg};border:1px solid \${TH.border};color:\${TH.text};padding:3px 8px;border-radius:3px;cursor:pointer;font-size:10px}
          .cg-btn:hover{background:\${TH.hover};border-color:\${TH.accent}}
          .cg-btn-sm{padding:2px 5px;font-size:9px}
          .cg-btn-primary{background:\${TH.accent}22;border-color:\${TH.accent}66;color:\${TH.accent}}
          .cg-btn-primary:hover{background:\${TH.accent}44}
          .cg-btn-danger{background:\${TH.red}22;border-color:\${TH.red}66;color:\${TH.red}}
          .cg-btn-danger:hover{background:\${TH.red}44}
          .cg-preset-btn{padding:4px 8px;background:\${TH.inputBg};border:1px solid \${TH.border};color:\${TH.text};border-radius:3px;cursor:pointer;font-size:10px;text-align:left;width:100%}
          .cg-preset-btn:hover{background:\${TH.hover};border-color:\${TH.accent}}
          .cg-preset-btn.active{background:\${TH.accent}22;border-color:\${TH.accent};color:\${TH.accent}}
          .cg-scroll{overflow-y:auto;max-height:200px}
          .cg-toolbar{display:flex;gap:4px;flex-wrap:wrap;padding:4px 0}
          .cg-chip{display:inline-block;padding:2px 6px;background:\${TH.inputBg};border:1px solid \${TH.border};border-radius:10px;font-size:9px;color:#aaa;cursor:pointer;margin:1px}
          .cg-chip:hover{border-color:\${TH.accent};color:\${TH.accent}}
          .cg-chip.active{background:\${TH.accent}22;border-color:\${TH.accent};color:\${TH.accent}}
          .cg-wheel-canvas{width:100%;height:100px;cursor:crosshair;border-radius:3px;display:block}
          .cg-scope-canvas{width:100%;height:120px;display:block;background:\${TH.bg};border-radius:3px}
          .cg-top-row{display:grid;grid-template-columns:1fr 1fr;gap:6px}
          .cg-color-swatch{width:16px;height:16px;border-radius:3px;border:1px solid \${TH.border};display:inline-block;vertical-align:middle}
        </style>

        <div class="cg-toolbar">
          <button class="cg-btn cg-btn-primary cg-btn-sm" onclick="VENGIANCE_ColorGrading._instance.exportGrade()">Export JSON</button>
          <button class="cg-btn cg-btn-sm" onclick="VENGIANCE_ColorGrading._instance.resetAll()">Reset All</button>
          <button class="cg-btn cg-btn-sm" onclick="VENGIANCE_ColorGrading._instance.toggleBeforeAfter()">Before/After</button>
        </div>

        <div class="cg-top-row">
          <div class="cg-section cg-wheels">
            <div class="cg-section-title">Color Wheels</div>
            <div class="cg-section-body" style="padding:4px">
              <canvas class="cg-wheel-canvas" data-wheel="shadows"></canvas>
              <canvas class="cg-wheel-canvas" data-wheel="midtones"></canvas>
              <canvas class="cg-wheel-canvas" data-wheel="highlights"></canvas>
            </div>
          </div>
          <div class="cg-section cg-lgg">
            <div class="cg-section-title">Lift / Gamma / Gain</div>
            <div class="cg-section-body" id="cg-lgg-body"></div>
          </div>
        </div>

        <div class="cg-section cg-curves-wrap">
          <div class="cg-section-title">Curves <span style="font-weight:400;text-transform:none">
            <select id="cg-curve-channel" style="background:\${TH.inputBg};border:1px solid \${TH.border};color:\${TH.text};border-radius:2px;font-size:9px;padding:1px 4px">
              <option value="rgb">RGB</option><option value="r">Red</option><option value="g">Green</option><option value="b">Blue</option>
            </select>
            <button class="cg-btn cg-btn-sm" onclick="VENGIANCE_ColorGrading._instance.resetCurve()">Reset</button>
          </span></div>
          <div class="cg-section-body" style="padding:2px">
            <canvas id="cg-curve-canvas" style="width:100%;height:180px;display:block;background:\${TH.bg};border-radius:3px;cursor:crosshair"></canvas>
          </div>
        </div>

        <div class="cg-section cg-scopes-wrap">
          <div class="cg-section-title">Scopes</div>
          <div class="cg-section-body" style="padding:2px">
            <canvas class="cg-scope-canvas" data-scope="waveform"></canvas>
            <canvas class="cg-scope-canvas" data-scope="vectorscope"></canvas>
            <canvas class="cg-scope-canvas" data-scope="histogram"></canvas>
          </div>
        </div>

        <div class="cg-section cg-sliders">
          <div class="cg-section-title">Adjustments <button class="cg-btn cg-btn-sm" onclick="VENGIANCE_ColorGrading._instance.resetSliders()" style="float:right">Reset</button></div>
          <div class="cg-section-body" id="cg-sliders-body"></div>
        </div>

        <div class="cg-section cg-presets">
          <div class="cg-section-title">Presets</div>
          <div class="cg-section-body cg-scroll" id="cg-presets-body"></div>
        </div>

        <div class="cg-section cg-luts">
          <div class="cg-section-title">LUTs <button class="cg-btn cg-btn-sm" onclick="VENGIANCE_ColorGrading._instance.loadLUTFile()" style="float:right">Load .cube</button></div>
          <div class="cg-section-body" id="cg-luts-body"></div>
        </div>
      </div>\`;
    }

    _wheelSize(w) {
      const r = w || this._els.wheels;
      if (!r) return 90;
      return Math.min(r.clientWidth - 8, 200) || 90;
    }

    _initWheels() {
      const canvases = this._els.wheels.querySelectorAll('.cg-wheel-canvas');
      this._wheels = {};
      ['shadows', 'midtones', 'highlights'].forEach((key, i) => {
        const cv = canvases[i];
        const sz = this._wheelSize();
        const dpr = window.devicePixelRatio || 1;
        cv.width = sz * dpr;
        cv.height = sz * 0.65 * dpr;
        cv.style.width = sz + 'px';
        cv.style.height = Math.round(sz * 0.65) + 'px';
        const ctx = cv.getContext('2d');
        this._wheels[key] = { canvas: cv, ctx, size: sz, dpr };

        cv.addEventListener('mousedown', (e) => {
          const r = cv.getBoundingClientRect();
          const rx = (e.clientX - r.left) / r.width, ry = (e.clientY - r.top) / r.height;
          const cx = 0.3, cy = 0.5, rad = 0.28;
          const dx = (rx - cx) / rad, dy = (ry - cy) / rad;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist <= 1 && ry > 0.1) {
            this.dragging = { active: true, type: 'wheel', channel: key, cx, cy, rad };
            this._onWheelDrag(key, dx, dy);
          }
        });

        cv.addEventListener('mousemove', (e) => {
          if (!this.dragging.active || this.dragging.type !== 'wheel' || this.dragging.channel !== key) return;
          const r = cv.getBoundingClientRect();
          const rx = (e.clientX - r.left) / r.width, ry = (e.clientY - r.top) / r.height;
          const d = this.dragging;
          const dx = (rx - d.cx) / d.rad, dy = (ry - d.cy) / d.rad;
          this._onWheelDrag(key, dx, dy);
        });

        const upFn = () => { if (this.dragging.active && this.dragging.type === 'wheel') this.dragging.active = false; this._renderAll(); };
        document.addEventListener('mouseup', upFn);
        cv.addEventListener('mouseleave', upFn);
      });
    }

    _onWheelDrag(key, dx, dy) {
      const h = Math.atan2(-dx, -dy) * 180 / Math.PI;
      const s = clamp(Math.sqrt(dx * dx + dy * dy), 0, 1);
      const rgb = hsvToRgb(h, s, 0.5);
      if (key === 'shadows') { this.grade.lift = [rgb[0] * 0.3, rgb[1] * 0.3, rgb[2] * 0.3]; }
      else if (key === 'midtones') { this.grade.gammaC = [0.5 + rgb[0] * 0.3, 0.5 + rgb[1] * 0.3, 0.5 + rgb[2] * 0.3]; }
      else { this.grade.gain = [0.7 + rgb[0] * 0.3, 0.7 + rgb[1] * 0.3, 0.7 + rgb[2] * 0.3]; }
      this._renderWheels();
      this._renderLGG();
      this._renderAll();
    }

    _renderWheels() {
      for (const [key, w] of Object.entries(this._wheels)) {
        const ctx = w.ctx;
        const s = w.size;
        const dpr = w.dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, s, s * 0.65);
        const cx = s * 0.3, cy = s * 0.5, rad = s * 0.28;
        const innerRad = rad * 0.35;

        for (let a = 0; a < 360; a += 2) {
          for (let rr = innerRad; rr < rad; rr += 1) {
            const h = a;
            const sat = (rr - innerRad) / (rad - innerRad);
            const [r, g, b] = hsvToRgb(h, sat, 0.5);
            ctx.fillStyle = \`rgb(\${r*255|0},\${g*255|0},\${b*255|0})\`;
            ctx.fillRect(cx + rr * Math.cos(a * Math.PI / 180), cy + rr * Math.sin(a * Math.PI / 180), 2, 2);
          }
        }

        ctx.beginPath();
        ctx.arc(cx, cy, rad, 0, Math.PI * 2);
        ctx.strokeStyle = TH.border;
        ctx.lineWidth = 1;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cx, cy, innerRad, 0, Math.PI * 2);
        ctx.strokeStyle = TH.border;
        ctx.stroke();

        let vals = { shadows: this.grade.lift, midtones: this.grade.gammaC, highlights: this.grade.gain }[key];
        if (!vals) vals = [0, 0, 0];
        const hue = Math.atan2(vals[2] - vals[1], vals[0] - 0.5 * (vals[1] + vals[2])) * 180 / Math.PI + 180;
        const satVal = Math.sqrt(vals[0] * vals[0] + vals[1] * vals[1] + vals[2] * vals[2]) * 1.5;
        const dx = satVal * Math.cos((hue - 90) * Math.PI / 180) * (rad - innerRad) * 0.8;
        const dy = satVal * Math.sin((hue - 90) * Math.PI / 180) * (rad - innerRad) * 0.8;
        const px = cx + dx, py = cy + dy;

        ctx.beginPath();
        ctx.arc(px, py, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.stroke();

        const sliderY = s * 0.65 - 8;
        ctx.fillStyle = TH.text;
        ctx.font = '8px sans-serif';
        ctx.fillText(key.charAt(0).toUpperCase() + key.slice(1), 4, s * 0.65 - 2);
      }
    }

    _initScopes() {
      const canvases = this._els.scopes.querySelectorAll('.cg-scope-canvas');
      this._scopeCanvases = {};
      canvases.forEach((cv) => {
        const type = cv.getAttribute('data-scope');
        this._scopeCanvases[type] = cv;
      });
      this._resizeScopes();
    }

    _resizeScopes() {
      const wrap = this._els.scopes;
      if (!wrap) return;
      const w = wrap.clientWidth - 8;
      ['waveform', 'vectorscope', 'histogram'].forEach((type) => {
        const cv = this._scopeCanvases[type];
        if (!cv) return;
        const dpr = window.devicePixelRatio || 1;
        cv.width = w * dpr;
        cv.height = 120 * dpr;
        cv.style.width = w + 'px';
        cv.style.height = '120px';
      });
    }

    _renderWaveform(ctx, w, h) {
      const iw = 4, ih = 4;
      const imgData = ctx.createImageData(iw, ih);
      for (let y = 0; y < ih; y++) {
        for (let x = 0; x < iw; x++) {
          const p = (y * iw + x) * 4;
          const t = (x / iw + y / ih) / 2;
          imgData.data[p] = Math.sin(t * 10) * 0.5 + 0.5;
          imgData.data[p + 1] = Math.cos(t * 7) * 0.5 + 0.5;
          imgData.data[p + 2] = Math.sin(t * 13 + 1) * 0.5 + 0.5;
          imgData.data[p + 3] = 255;
        }
      }
      const graded = applyColorGrade(imgData, this.grade, iw, ih);
      const d = graded.data;
      const yVals = [];
      const rVals = [], gVals = [], bVals = [];
      for (let i = 0; i < d.length; i += 4) {
        const ry = rgbToY(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255);
        yVals.push(ry);
        rVals.push(d[i] / 255);
        gVals.push(d[i + 1] / 255);
        bVals.push(d[i + 2] / 255);
      }

      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, w, h);

      for (let i = 0; i < 10; i++) {
        const iy = (i / 10) * h;
        ctx.strokeStyle = '#1a1a2a';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(0, iy);
        ctx.lineTo(w, iy);
        ctx.stroke();
        ctx.fillStyle = '#444';
        ctx.font = '7px monospace';
        ctx.fillText((1 - i / 10).toFixed(1), 2, iy + 7);
      }

      const points = 64;
      for (let ch = 0; ch < 4; ch++) {
        const arr = ch === 0 ? yVals : ch === 1 ? rVals : ch === 2 ? gVals : bVals;
        ctx.strokeStyle = ch === 0 ? '#66cc66' : ch === 1 ? '#ff4444' : ch === 2 ? '#44ff44' : '#4444ff';
        ctx.lineWidth = ch === 0 ? 1.5 : 0.6;
        ctx.globalAlpha = ch === 0 ? 1 : 0.4;
        ctx.beginPath();
        for (let i = 0; i < points; i++) {
          const idx = Math.floor((i / points) * arr.length);
          const x = (i / points) * w;
          const yPos = h - arr[idx] * h;
          i === 0 ? ctx.moveTo(x, yPos) : ctx.lineTo(x, yPos);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }

    _renderVectorscope(ctx, w, h) {
      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2, rad = Math.min(w, h) * 0.4;

      for (let a = 0; a < 360; a += 30) {
        const ang = (a - 90) * Math.PI / 180;
        ctx.strokeStyle = '#1a1a2a';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + rad * Math.cos(ang), cy + rad * Math.sin(ang));
        ctx.stroke();
      }

      for (let r = rad * 0.25; r <= rad; r += rad * 0.25) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = '#1a1a2a';
        ctx.lineWidth = 0.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.strokeStyle = '#333';
      ctx.lineWidth = 1;
      ctx.stroke();

      const targets = {
        'R': [1, 0.25], 'Y': [0.9, 0.9], 'G': [0.25, 1],
        'C': [0.25, 0.6], 'B': [0.4, 0.25], 'M': [0.8, 0.5]
      };
      for (const [label, [tx, ty]] of Object.entries(targets)) {
        const ang = Math.atan2(ty - 0.5, tx - 0.5);
        const dist = Math.sqrt((tx - 0.5) ** 2 + (ty - 0.5) ** 2) * 2 * rad * 0.7;
        const px = cx + dist * Math.cos(ang);
        const py = cy + dist * Math.sin(ang);
        ctx.fillStyle = '#444';
        ctx.font = '8px monospace';
        ctx.fillText(label, px - 3, py + 3);
      }

      const skinLineAngle = 16 * Math.PI / 180;
      ctx.strokeStyle = '#f0c06066';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(cx + rad * 0.1 * Math.cos(skinLineAngle), cy + rad * 0.1 * Math.sin(skinLineAngle));
      ctx.lineTo(cx + rad * 0.9 * Math.cos(skinLineAngle), cy + rad * 0.9 * Math.sin(skinLineAngle));
      ctx.stroke();
      ctx.setLineDash([]);

      const iw = 4, ih = 4;
      const imgData = ctx.createImageData(iw, ih);
      for (let y = 0; y < ih; y++) {
        for (let x = 0; x < iw; x++) {
          const p = (y * iw + x) * 4;
          const t = (x / iw + y / ih) / 2;
          imgData.data[p] = Math.sin(t * 10) * 0.5 + 0.5;
          imgData.data[p + 1] = Math.cos(t * 7) * 0.5 + 0.5;
          imgData.data[p + 2] = Math.sin(t * 13 + 1) * 0.5 + 0.5;
          imgData.data[p + 3] = 255;
        }
      }
      const graded = applyColorGrade(imgData, this.grade, iw, ih);
      const d = graded.data;
      for (let i = 0; i < d.length; i += 4) {
        const rr = d[i] / 255, gg = d[i + 1] / 255, bb = d[i + 2] / 255;
        const yVal = rgbToY(rr, gg, bb);
        if (yVal < 0.05) continue;
        const u = (bb - yVal) * 0.5 + 0.5, v = (rr - yVal) * 0.5 + 0.5;
        const uu = (u - 0.5) * 2, vv = (v - 0.5) * 2;
        const dist2 = Math.sqrt(uu * uu + vv * vv);
        const px = cx + uu * rad * dist2 * 0.8;
        const py = cy + vv * rad * dist2 * 0.8;
        ctx.fillStyle = \`rgb(\${rr*255|0},\${gg*255|0},\${bb*255|0})\`;
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }

    _renderHistogram(ctx, w, h) {
      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, w, h);

      const buckets = 64;
      const rHist = new Array(buckets).fill(0);
      const gHist = new Array(buckets).fill(0);
      const bHist = new Array(buckets).fill(0);
      const lumaHist = new Array(buckets).fill(0);
      const total = 256 * 256;

      const iw = 16, ih = 16;
      const imgData = ctx.createImageData(iw, ih);
      for (let y = 0; y < ih; y++) {
        for (let x = 0; x < iw; x++) {
          const p = (y * iw + x) * 4;
          const t = (x / iw + y / ih) / 2;
          imgData.data[p] = (Math.sin(t * 10) * 0.5 + 0.5) * 255;
          imgData.data[p + 1] = (Math.cos(t * 7) * 0.5 + 0.5) * 255;
          imgData.data[p + 2] = (Math.sin(t * 13 + 1) * 0.5 + 0.5) * 255;
          imgData.data[p + 3] = 255;
        }
      }
      const graded = applyColorGrade(imgData, this.grade, iw, ih);
      const d = graded.data;
      for (let i = 0; i < d.length; i += 4) {
        const rb = Math.floor((d[i] / 255) * (buckets - 1));
        const gb = Math.floor((d[i + 1] / 255) * (buckets - 1));
        const bb = Math.floor((d[i + 2] / 255) * (buckets - 1));
        const ly = Math.floor(rgbToY(d[i] / 255, d[i + 1] / 255, d[i + 2] / 255) * (buckets - 1));
        rHist[rb]++; gHist[gb]++; bHist[bb]++; lumaHist[ly]++;
      }

      const maxVal = Math.max(...rHist, ...gHist, ...bHist, ...lumaHist, 1);
      const barW = w / buckets;

      [
        { data: rHist, color: '#ff444466' },
        { data: gHist, color: '#44ff4466' },
        { data: bHist, color: '#4444ff66' },
      ].forEach(({ data, color }) => {
        for (let i = 0; i < buckets; i++) {
          const bh = (data[i] / maxVal) * (h - 4);
          ctx.fillStyle = color;
          ctx.fillRect(i * barW, h - bh - 2, barW + 0.5, bh);
        }
      });

      ctx.strokeStyle = '#ffffff33';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < buckets; i++) {
        const bh = (lumaHist[i] / maxVal) * (h - 4);
        const x = i * barW + barW / 2;
        i === 0 ? ctx.moveTo(x, h - bh - 2) : ctx.lineTo(x, h - bh - 2);
      }
      ctx.stroke();
    }

    _renderScopes() {
      const t0 = performance.now();
      for (const [type, cv] of Object.entries(this._scopeCanvases)) {
        if (!cv) continue;
        const dpr = window.devicePixelRatio || 1;
        const ctx = cv.getContext('2d');
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const w = cv.width / dpr, h = cv.height / dpr;
        if (type === 'waveform') this._renderWaveform(ctx, w, h);
        else if (type === 'vectorscope') this._renderVectorscope(ctx, w, h);
        else if (type === 'histogram') this._renderHistogram(ctx, w, h);
      }
    }

    _initCurves() {
      this._curveCanvas = document.getElementById('cg-curve-canvas');
      this._curveCtx = this._curveCanvas.getContext('2d');
      this._curveSelect = document.getElementById('cg-curve-channel');

      this._curveSelect.addEventListener('change', () => {
        this.activeCurve = this._curveSelect.value;
        this._renderCurve();
      });

      const cv = this._curveCanvas;
      const getPoints = () => this.grade.curves[this.activeCurve] || [[0,0],[1,1]];

      cv.addEventListener('mousedown', (e) => {
        const r = cv.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;
        const mx = (e.clientX - r.left) / r.width, my = 1 - (e.clientY - r.top) / r.height;
        const pts = getPoints();

        for (let i = 0; i < pts.length; i++) {
          const dx = mx - pts[i][0], dy = my - pts[i][1];
          if (Math.sqrt(dx * dx + dy * dy) < 0.04) {
            this.dragging = { active: true, type: 'curve', index: i, channel: this.activeCurve };
            return;
          }
        }

        if (mx > 0.02 && mx < 0.98 && my > 0.02 && my < 0.98) {
          pts.push([mx, my]);
          pts.sort((a, b) => a[0] - b[0]);
          this.grade.curves[this.activeCurve] = pts;
          this._renderCurve();
          this._renderAll();
        }
      });

      cv.addEventListener('mousemove', (e) => {
        if (!this.dragging.active || this.dragging.type !== 'curve') return;
        const r = cv.getBoundingClientRect();
        const mx = (e.clientX - r.left) / r.width, my = 1 - (e.clientY - r.top) / r.height;
        const pts = this.grade.curves[this.dragging.channel];
        if (!pts) return;
        const idx = this.dragging.index;
        if (idx === 0 || idx === pts.length - 1) {
          pts[idx] = [mx, idx === 0 ? 0 : 1];
        } else {
          pts[idx] = [clamp(mx, 0, 1), clamp(my, 0, 1)];
        }
        this._renderCurve();
        this._renderAll();
      });

      cv.addEventListener('mouseup', () => {
        if (this.dragging.active && this.dragging.type === 'curve') this.dragging.active = false;
      });

      cv.addEventListener('dblclick', (e) => {
        const r = cv.getBoundingClientRect();
        const mx = (e.clientX - r.left) / r.width, my = 1 - (e.clientY - r.top) / r.height;
        const pts = getPoints();
        for (let i = 1; i < pts.length - 1; i++) {
          if (Math.abs(mx - pts[i][0]) < 0.025 && Math.abs(my - pts[i][1]) < 0.025) {
            pts.splice(i, 1);
            this.grade.curves[this.activeCurve] = pts;
            this._renderCurve();
            this._renderAll();
            return;
          }
        }
      });
    }

    _renderCurve() {
      const cv = this._curveCanvas;
      const dpr = window.devicePixelRatio || 1;
      const w = cv.clientWidth || 200, h = cv.clientHeight || 180;
      cv.width = w * dpr;
      cv.height = h * dpr;
      const ctx = this._curveCtx;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0a0a0f';
      ctx.fillRect(0, 0, w, h);

      const pad = 20;
      const gw = w - pad * 2, gh = h - pad * 2;
      ctx.translate(pad, pad);

      for (let i = 0; i <= 10; i++) {
        const x = (i / 10) * gw;
        ctx.strokeStyle = '#1a1a2a';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(x, 0); ctx.lineTo(x, gh);
        ctx.stroke();
        ctx.fillStyle = '#444';
        ctx.font = '7px monospace';
        ctx.fillText((i / 10).toFixed(1), x - 5, gh + 10);
      }
      for (let i = 0; i <= 10; i++) {
        const y = (1 - i / 10) * gh;
        ctx.strokeStyle = '#1a1a2a';
        ctx.lineWidth = 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y); ctx.lineTo(gw, y);
        ctx.stroke();
      }

      ctx.strokeStyle = '#333';
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, gh); ctx.lineTo(gw, 0);
      ctx.stroke();

      const pts = this.grade.curves[this.activeCurve] || [[0,0],[1,1]];
      const color = this.activeCurve === 'r' ? '#ff4444' : this.activeCurve === 'g' ? '#44ff44' : this.activeCurve === 'b' ? '#4444ff' : '#66ccff';

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const x = pts[i][0] * gw, y = gh - pts[i][1] * gh;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();

      pts.forEach((p) => {
        const x = p[0] * gw, y = gh - p[1] * gh;
        ctx.beginPath();
        ctx.arc(x, y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#fff';
        ctx.fill();
        ctx.strokeStyle = '#000';
        ctx.lineWidth = 1;
        ctx.stroke();
      });

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    _initLGG() {
      const body = document.getElementById('cg-lgg-body');
      if (!body) return;
      body.innerHTML = ['Lift', 'Gamma', 'Gain'].map((name, gi) => {
        const key = name.toLowerCase() === 'lift' ? 'lift' : name.toLowerCase() === 'gamma' ? 'gammaC' : 'gain';
        const val = this.grade[key] || [0, 0.5, 1];
        return \`<div style="margin-bottom:4px">
          <div style="font-size:9px;color:#888;margin-bottom:2px">project</div>
          <div class="cg-row" style="margin:1px 0">\${['R','G','B'].map((ch, ci) => {
            const v = val[ci];
            return \`<span class="cg-label" style="width:auto;margin-right:2px;color:\${['#ff6666','#66ff66','#6666ff'][ci]}">\${ch}</span>
            <input type="color" class="cg-color-picker" data-lgg="\${gi}" data-ch="\${ci}" value="\${this._rgbToHex(val[ci]*255|0,0,0)}" style="width:18px;height:18px;border:1px solid \${TH.border};border-radius:3px;padding:0;background:none;cursor:pointer">\`;
          }).join('')}</div>
        </div>\`;
      }).join('');

      body.querySelectorAll('.cg-color-picker').forEach((el) => {
        el.addEventListener('input', () => {
          const gi = parseInt(el.getAttribute('data-lgg'));
          const ci = parseInt(el.getAttribute('data-ch'));
          const hex = el.value;
          const r = parseInt(hex.slice(1,3), 16) / 255;
          const key = gi === 0 ? 'lift' : gi === 1 ? 'gammaC' : 'gain';
          const arr = this.grade[key];
          if (arr) { arr[ci] = r; }
          this._renderAll();
        });
      });
    }

    _renderLGG() {
      const body = document.getElementById('cg-lgg-body');
      if (!body) return;
      body.querySelectorAll('.cg-color-picker').forEach((el) => {
        const gi = parseInt(el.getAttribute('data-lgg'));
        const ci = parseInt(el.getAttribute('data-ch'));
        const key = gi === 0 ? 'lift' : gi === 1 ? 'gammaC' : 'gain';
        const val = this.grade[key] || [0, 0.5, 1];
        const hex = this._rgbToHex(val[ci] * 255 | 0, 0, 0);
        if (el.value !== hex) el.value = hex;
      });
    }

    _initSliders() {
      const body = document.getElementById('cg-sliders-body');
      if (!body) return;
      const sliders = [
        ['contrast', 'Contrast', -100, 100, 0],
        ['brightness', 'Brightness', -100, 100, 0],
        ['saturation', 'Saturation', 0, 200, 100],
        ['hue', 'Hue', -180, 180, 0],
        ['temperature', 'Temperature', -100, 100, 0],
        ['tint', 'Tint', -100, 100, 0],
        ['exposure', 'Exposure', -50, 50, 0],
        ['gamma', 'Gamma', 10, 200, 100],
        ['shadows', 'Shadows', -100, 100, 0],
        ['highlights', 'Highlights', -100, 100, 0],
        ['whites', 'Whites', -100, 100, 0],
        ['blacks', 'Blacks', -100, 100, 0],
      ];
      body.innerHTML = sliders.map(([key, label, min, max, def]) => {
        const val = this.grade[key] !== undefined ? this.grade[key] : def;
        return \`<div class="cg-row">
          <span class="cg-label">\${label}</span>
          <input type="range" class="cg-slider" min="\${min}" max="\${max}" value="\${val}" data-slider="\${key}">
          <span class="cg-val" data-sval="\${key}">\${val|0}</span>
        </div>\`;
      }).join('');

      body.querySelectorAll('.cg-slider').forEach((el) => {
        el.addEventListener('input', () => {
          const key = el.getAttribute('data-slider');
          const val = parseFloat(el.value);
          this.grade[key] = val;
          const valEl = body.querySelector(\`[data-sval="\${key}"]\`);
          if (valEl) valEl.textContent = val | 0;
          this._renderAll();
        });
      });
    }

    _initPresets() {
      const body = document.getElementById('cg-presets-body');
      if (!body) return;
      body.innerHTML = PRESETS.map((p, i) =>
        \`<button class="cg-preset-btn \${i === this.currentPreset ? 'active' : ''}" data-preset="\${i}">\${p.name}</button>\`
      ).join('');
      body.querySelectorAll('.cg-preset-btn').forEach((el) => {
        el.addEventListener('click', () => {
          const i = parseInt(el.getAttribute('data-preset'));
          this.loadPreset(i);
        });
      });
    }

    _initLUTs() {
      const body = document.getElementById('cg-luts-body');
      if (!body) return;
      body.innerHTML = \`<div style="display:flex;flex-wrap:wrap;gap:2px">
        \${BUILTIN_LUTS.map((name, i) =>
          \`<span class="cg-chip \${i === this.lutIndex ? 'active' : ''}" data-lut="\${i}">\${name.replace('.cube','')}</span>\`
        ).join('')}
        <span class="cg-chip">Clear LUT</span>
      </div>\`;
      body.querySelectorAll('.cg-chip').forEach((el) => {
        el.addEventListener('click', () => {
          const i = el.getAttribute('data-lut');
          if (i === null) {
            this.lutIndex = -1;
            this.grade._lutData = null;
          } else {
            const idx = parseInt(i);
            this.lutIndex = this.lutIndex === idx ? -1 : idx;
            if (this.lutIndex >= 0) {
              this.grade._lutData = this._generateSimulatedLUT(this.lutIndex);
            } else {
              this.grade._lutData = null;
            }
          }
          body.querySelectorAll('.cg-chip').forEach((c) => c.classList.remove('active'));
          if (this.lutIndex >= 0) body.querySelector(\`[data-lut="\${this.lutIndex}"]\`)?.classList.add('active');
          this._renderAll();
        });
      });
    }

    _generateSimulatedLUT(idx) {
      const size = 16;
      const data = new Uint8ClampedArray(size * size * size * 4);
      const presets = [
        (r,g,b) => [r,g,b],
        (r,g,b) => [Math.pow(r,0.9),Math.pow(g,0.95),Math.pow(b,1.05)],
        (r,g,b) => [Math.pow(r,0.85),Math.pow(g,0.9),Math.pow(b,1.1)],
        (r,g,b) => [r*0.9,g*0.95,b*1.15],
        (r,g,b) => [r*1.1,g*0.95,b*0.85],
        (r,g,b) => [Math.pow(r,0.88),Math.pow(g,0.92),Math.pow(b,1.08)],
        (r,g,b) => [Math.pow(r,0.95),Math.pow(g,0.97),b],
        (r,g,b) => [Math.pow(r,0.7),Math.pow(g,0.75),b],
        (r,g,b) => [r*1.2,g*1.05,b*0.8],
        (r,g,b) => [r,g*0.9,b*0.8],
        (r,g,b) => [Math.pow(r,1.2),Math.pow(g,1.1),Math.pow(b,0.8)],
        (r,g,b) => [Math.pow(r,0.8),g,Math.pow(b,0.9)],
        (r,g,b) => [r*0.9,g*0.95,b*1.2],
        (r,g,b) => [Math.pow(r,1.3),Math.pow(g,1.15),Math.pow(b,0.85)],
        (r,g,b) => [r*1.15,g*1.05,b*0.9],
      ];
      const fn = presets[Math.min(idx, presets.length - 1)];
      let i = 0;
      for (let ir = 0; ir < size; ir++) {
        for (let ig = 0; ig < size; ig++) {
          for (let ib = 0; ib < size; ib++) {
            const r = ir / (size - 1), g = ig / (size - 1), b = ib / (size - 1);
            const out = fn(r, g, b);
            data[i] = clamp(out[0], 0, 1) * 255 | 0;
            data[i + 1] = clamp(out[1], 0, 1) * 255 | 0;
            data[i + 2] = clamp(out[2], 0, 1) * 255 | 0;
            data[i + 3] = 255;
            i += 4;
          }
        }
      }
      return data;
    }

    _initTools() {
      const exportBtn = this._els.tools?.querySelector('.cg-btn-primary');
    }

    loadPreset(index) {
      if (index < 0 || index >= PRESETS.length) return;
      this.currentPreset = index;
      const p = PRESETS[index];
      this.grade.contrast = p.contrast;
      this.grade.brightness = p.brightness;
      this.grade.saturation = p.saturation;
      this.grade.hue = p.hue;
      this.grade.temperature = p.temp;
      this.grade.tint = p.tint;
      this.grade.exposure = p.exposure;
      this.grade.gamma = p.gamma;
      this.grade.shadows = p.shadows;
      this.grade.highlights = p.highlights;
      this.grade.whites = p.whites;
      this.grade.blacks = p.blacks;
      this.grade.lift = [...p.lift];
      this.grade.gammaC = [...p.gammaC];
      this.grade.gain = [...p.gain];
      this.grade.curves = JSON.parse(JSON.stringify(p.curves));
      document.getElementById('cg-presets-body')?.querySelectorAll('.cg-preset-btn').forEach((el, i) => {
        el.classList.toggle('active', i === index);
      });
      this._renderAll();
    }

    resetSliders() {
      const def = PRESETS[this.currentPreset];
      if (def) {
        this.grade.contrast = def.contrast;
        this.grade.brightness = def.brightness;
        this.grade.saturation = def.saturation;
        this.grade.hue = def.hue;
        this.grade.temperature = def.temp;
        this.grade.tint = def.tint;
        this.grade.exposure = def.exposure;
        this.grade.gamma = def.gamma;
        this.grade.shadows = def.shadows;
        this.grade.highlights = def.highlights;
        this.grade.whites = def.whites;
        this.grade.blacks = def.blacks;
      }
      this._syncSliderUI();
      this._renderAll();
    }

    resetCurve() {
      this.grade.curves[this.activeCurve] = [[0,0],[0.25,0.25],[0.5,0.5],[0.75,0.75],[1,1]];
      this._renderCurve();
      this._renderAll();
    }

    resetAll() {
      this.loadPreset(0);
    }

    toggleBeforeAfter() {
      this.beforeAfter = !this.beforeAfter;
      this._renderAll();
    }

    _syncSliderUI() {
      const body = document.getElementById('cg-sliders-body');
      if (!body) return;
      body.querySelectorAll('.cg-slider').forEach((el) => {
        const key = el.getAttribute('data-slider');
        if (this.grade[key] !== undefined) {
          el.value = this.grade[key];
          const valEl = body.querySelector(\`[data-sval="\${key}"]\`);
          if (valEl) valEl.textContent = this.grade[key] | 0;
        }
      });
    }

    loadLUTFile() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.cube';
      input.onchange = (e) => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
          const text = ev.target.result;
          const parsed = parseCubeLUT(text);
          this.grade._lutData = parsed.data;
          this.lutIndex = -2;
          this._renderAll();
        };
        reader.readAsText(file);
      };
      input.click();
    }

    exportGrade() {
      const json = JSON.stringify({
        preset: PRESETS[this.currentPreset].name,
        contrast: this.grade.contrast,
        brightness: this.grade.brightness,
        saturation: this.grade.saturation,
        hue: this.grade.hue,
        temperature: this.grade.temperature,
        tint: this.grade.tint,
        exposure: this.grade.exposure,
        gamma: this.grade.gamma,
        shadows: this.grade.shadows,
        highlights: this.grade.highlights,
        whites: this.grade.whites,
        blacks: this.grade.blacks,
        lift: this.grade.lift,
        gammaC: this.grade.gammaC,
        gain: this.grade.gain,
        curves: this.grade.curves,
        lut: this.lutIndex >= 0 ? BUILTIN_LUTS[this.lutIndex] : null,
      }, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'color-grade.json';
      a.click();
      URL.revokeObjectURL(url);
    }

    _loadTestImage() {
      const cv = document.createElement('canvas');
      cv.width = 64;
      cv.height = 64;
      const ctx = cv.getContext('2d');
      const d = ctx.createImageData(64, 64);
      for (let y = 0; y < 64; y++) {
        for (let x = 0; x < 64; x++) {
          const i = (y * 64 + x) * 4;
          const t = (x / 64 + y / 64) / 2;
          d.data[i] = (Math.sin(t * 10) * 0.5 + 0.5) * 255;
          d.data[i + 1] = (Math.cos(t * 7) * 0.5 + 0.5) * 255;
          d.data[i + 2] = (Math.sin(t * 13 + 1) * 0.5 + 0.5) * 255;
          d.data[i + 3] = 255;
        }
      }
      ctx.putImageData(d, 0, 0);
      this._testImageData = d;
      this._testImage = cv;
    }

    _renderAll() {
      this._renderCurve();
      this._renderWheels();
      this._renderLGG();
      this._renderScopes();
    }

    _rgbToHex(r, g, b) {
      return '#' + [r, g, b].map(c => clamp(c | 0, 0, 255).toString(16).padStart(2, '0')).join('');
    }
  }

  return ColorGrading;
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VENGIANCE_ColorGrading };
}
`;
}

export { generateColorGradingJS };
export function generateJS() { return generateColorGradingJS(); }
