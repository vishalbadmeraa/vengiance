// vengiance/workspace/mode-switcher.js — VOID · VOD · VYAN panel
// Calls /api/engine/tree (plan + render) so the workspace uses the unified tree.

export function generateModeSwitcherJS() {
  return `
window.VENGIANCE_ModeSwitcher = class {
  constructor() { this.mode = 'VOID'; }

  status(el, msg) {
    const s = el.querySelector('#vms-status');
    if (s) s.textContent = msg;
  }

  async plan(el) {
    try {
      const r = await fetch('/api/engine/tree?mode=' + this.mode);
      const j = await r.json();
      if (!r.ok) { this.status(el, 'plan error: ' + (j.error || r.status)); return; }
      this.status(el,
        'mode ' + j.mode + '  →  ' + j.output + '\\n' +
        'level ' + j.level + '\\n' +
        'grammar ' + j.counts.grammar + ' · scene ' + j.counts.scene + ' · exec ' + j.counts.exec + '\\n' +
        'keys: ' + (j.keys || []).join(', ') + '\\n' +
        'valid: ' + (j.valid && j.valid.ok ? 'yes' : 'no'));
    } catch (e) {
      this.status(el, 'plan failed: ' + e.message);
    }
  }

  async render(el) {
    const out = el.querySelector('#vms-out');
    out.textContent = 'rendering ' + this.mode + '…';
    try {
      const r = await fetch('/api/engine/tree', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ mode: this.mode, demo: true, render: true, width: 480, height: 270 })
      });
      if (!r.ok) { out.textContent = 'render error ' + r.status; return; }
      const blob = await r.blob();
      const url = URL.createObjectURL(blob);
      out.innerHTML = '<img src="' + url + '" style="max-width:100%;max-height:100%;object-fit:contain;border-radius:4px">';
      const manifest = r.headers.get('x-engine-manifest') || '';
      this.status(el, 'rendered ' + this.mode + '\\n' + manifest);
    } catch (e) {
      out.textContent = 'render failed: ' + e.message;
    }
  }

  init(el) {
    const modes = ['VOID', 'VOD', 'VYAN'];
    el.innerHTML =
      '<div style="padding:8px;display:flex;flex-direction:column;gap:8px;height:100%;overflow:auto">' +
        '<div style="display:flex;gap:6px">' +
          modes.map(function (m) {
            return '<button data-mode="' + m + '" style="flex:1;padding:6px;background:#1b1b26;color:#ccc;border:1px solid #333;border-radius:4px;cursor:pointer">' + m + '</button>';
          }).join('') +
        '</div>' +
        '<div id="vms-status" style="font:12px monospace;color:#8ab4ff;white-space:pre-wrap;min-height:64px"></div>' +
        '<button id="vms-render" style="padding:6px;background:#2a6df4;color:#fff;border:none;border-radius:4px;cursor:pointer">Render</button>' +
        '<div id="vms-out" style="flex:1;min-height:120px;background:#0d0d14;border:1px solid #222;border-radius:4px;display:flex;align-items:center;justify-content:center;color:#555;font:12px monospace">no frame yet</div>' +
      '</div>';

    const self = this;
    el.querySelectorAll('button[data-mode]').forEach(function (b) {
      b.onclick = function () { self.mode = b.getAttribute('data-mode'); self.plan(el); };
    });
    el.querySelector('#vms-render').onclick = function () { self.render(el); };
    this.plan(el);
  }
};
`;
}
