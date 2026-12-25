// VENGIANCE — Menu & Toolbar System
// Generates HTML/CSS/JS for top toolbar, dropdown menus, context menus, and breadcrumb bar

const MenuRegistry = (() => {
  const items = new Map();
  const listeners = [];

  function register(id, opts = {}) {
    items.set(id, {
      id,
      label: opts.label || id,
      icon: opts.icon || '',
      shortcut: opts.shortcut || '',
      disabled: opts.disabled || false,
      hidden: opts.hidden || false,
      action: opts.action || null,
      submenu: opts.submenu || null,
      category: opts.category || 'general',
      ...opts
    });
    notify();
  }

  function remove(id) {
    items.delete(id);
    notify();
  }

  function enable(id) {
    const item = items.get(id);
    if (item) { item.disabled = false; notify(); }
  }

  function disable(id) {
    const item = items.get(id);
    if (item) { item.disabled = true; notify(); }
  }

  function get(id) {
    return items.get(id) || null;
  }

  function getAll() {
    return Array.from(items.values());
  }

  function getByCategory(cat) {
    return getAll().filter(i => i.category === cat);
  }

  function setAction(id, fn) {
    const item = items.get(id);
    if (item) { item.action = fn; }
  }

  function onChange(fn) {
    listeners.push(fn);
    return () => {
      const idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  }

  function notify() {
    for (const fn of listeners) try { fn(); } catch (_) { /* non-fatal */ }
  }

  return { register, remove, enable, disable, get, getAll, getByCategory, setAction, onChange };
})();

function generateMenuJS() {
  // ── Default Menu Structure ──────────────────────────────────────────
  const MENUS = [
    {
      id: 'file', label: 'File', items: [
        { id: 'file-new',          label: 'New',           icon: '📄', shortcut: 'Ctrl+N',           category: 'file' },
        { id: 'file-open',         label: 'Open',          icon: '📂', shortcut: 'Ctrl+O',           category: 'file' },
        { id: 'file-save',         label: 'Save',          icon: '💾', shortcut: 'Ctrl+S',           category: 'file' },
        { id: 'file-save-as',      label: 'Save As',       icon: '💾', shortcut: 'Ctrl+Shift+S',     category: 'file' },
        { id: 'file-sep1',         separator: true },
        { id: 'file-import',       label: 'Import',        icon: '📥', shortcut: 'Ctrl+I',
          submenu: [
            { id: 'import-gltf',   label: 'glTF (.glb/.gltf)', icon: '📦' },
            { id: 'import-obj',    label: 'OBJ (.obj)',        icon: '🧊' },
            { id: 'import-fbx',    label: 'FBX (.fbx)',        icon: '🎞️' },
            { id: 'import-png',    label: 'Image (.png)',      icon: '🖼️' },
          ]
        },
        { id: 'file-export',       label: 'Export',        icon: '📤', shortcut: 'Ctrl+E',
          submenu: [
            { id: 'export-gltf',   label: 'glTF (.glb)',   icon: '📦' },
            { id: 'export-obj',    label: 'OBJ (.obj)',    icon: '🧊' },
            { id: 'export-png',    label: 'PNG Image',     icon: '🖼️' },
          ]
        },
        { id: 'file-sep2',         separator: true },
        { id: 'file-recent',       label: 'Recent Files',  icon: '🕐', shortcut: '',
          submenu: [
            { id: 'recent-1',      label: '(no recent files)', disabled: true },
          ]
        },
        { id: 'file-sep3',         separator: true },
        { id: 'file-quit',         label: 'Quit',          icon: '❌', shortcut: 'Ctrl+Q',           category: 'file' },
      ]
    },
    {
      id: 'edit', label: 'Edit', items: [
        { id: 'edit-undo',         label: 'Undo',          icon: '↩️', shortcut: 'Ctrl+Z',           category: 'edit' },
        { id: 'edit-redo',         label: 'Redo',          icon: '↪️', shortcut: 'Ctrl+Shift+Z',     category: 'edit' },
        { id: 'edit-sep1',         separator: true },
        { id: 'edit-cut',          label: 'Cut',           icon: '✂️', shortcut: 'Ctrl+X',           category: 'edit' },
        { id: 'edit-copy',         label: 'Copy',          icon: '📋', shortcut: 'Ctrl+C',           category: 'edit' },
        { id: 'edit-paste',        label: 'Paste',         icon: '📌', shortcut: 'Ctrl+V',           category: 'edit' },
        { id: 'edit-delete',       label: 'Delete',        icon: '🗑️', shortcut: 'Del',              category: 'edit' },
        { id: 'edit-sep2',         separator: true },
        { id: 'edit-select-all',   label: 'Select All',    icon: '🔲', shortcut: 'Ctrl+A',           category: 'edit' },
        { id: 'edit-sep3',         separator: true },
        { id: 'edit-prefs',        label: 'Preferences',   icon: '⚙️', shortcut: 'Ctrl+,',           category: 'edit' },
      ]
    },
    {
      id: 'view', label: 'View', items: [
        { id: 'view-viewport',     label: 'Viewport Layout', icon: '👁️',
          submenu: [
            { id: 'vp-single',     label: 'Single',          icon: '⬜' },
            { id: 'vp-split-h',    label: 'Split Horizontal', icon: '⬛' },
            { id: 'vp-split-v',    label: 'Split Vertical',  icon: '⬛' },
            { id: 'vp-quad',       label: 'Quad View',       icon: '🔳' },
          ]
        },
        { id: 'view-sep1',         separator: true },
        { id: 'view-panels',       label: 'Panel Visibility', icon: '📋',
          submenu: [
            { id: 'panel-outliner',  label: 'Outliner',      icon: '🌳', checkable: true, checked: true },
            { id: 'panel-properties',label: 'Properties',    icon: '🔧', checkable: true, checked: true },
            { id: 'panel-console',   label: 'Console',       icon: '💻', checkable: true, checked: false },
            { id: 'panel-assets',    label: 'Asset Browser', icon: '📦', checkable: true, checked: true },
            { id: 'panel-timeline',  label: 'Timeline',      icon: '📊', checkable: true, checked: false },
          ]
        },
        { id: 'view-sep2',         separator: true },
        { id: 'view-render-mode',  label: 'Render Mode',   icon: '🎨',
          submenu: [
            { id: 'rm-solid',       label: 'Solid',         icon: '⬜' },
            { id: 'rm-material',    label: 'Material',      icon: '🎨' },
            { id: 'rm-rendered',    label: 'Rendered',      icon: '🖼️' },
            { id: 'rm-wireframe',   label: 'Wireframe',     icon: '🔲' },
          ]
        },
        { id: 'view-grid',         label: 'Toggle Grid',   icon: '📐', shortcut: 'G',    checkable: true, checked: true },
        { id: 'view-wireframe',    label: 'Wireframe',     icon: '🔲', shortcut: 'Z',    checkable: true, checked: false },
      ]
    },
    {
      id: 'render', label: 'Render', items: [
        { id: 'render-image',      label: 'Render Image',     icon: '🖼️', shortcut: 'F12',            category: 'render' },
        { id: 'render-animation',  label: 'Render Animation',  icon: '🎬', shortcut: 'Ctrl+F12',      category: 'render' },
        { id: 'render-preview',    label: 'Preview Render',    icon: '👁️', shortcut: 'F11',            category: 'render' },
        { id: 'render-sep1',       separator: true },
        { id: 'render-settings',   label: 'Render Settings',   icon: '⚙️', shortcut: 'Ctrl+F10',      category: 'render' },
        { id: 'render-denoise',    label: 'Denoise',           icon: '✨', checkable: true, checked: true, category: 'render' },
      ]
    },
    {
      id: 'help', label: 'Help', items: [
        { id: 'help-shortcuts',    label: 'Keyboard Shortcuts', icon: '⌨️', shortcut: 'Ctrl+Shift+?', category: 'help' },
        { id: 'help-about',        label: 'About VENGIANCE',    icon: 'ℹ️', shortcut: '',              category: 'help' },
        { id: 'help-docs',         label: 'Documentation',      icon: '📚', shortcut: 'F1',             category: 'help' },
        { id: 'help-sep1',         separator: true },
        { id: 'help-report',       label: 'Report Bug',         icon: '🐛', shortcut: '',              category: 'help' },
      ]
    }
  ];

  // ── Register all menu items with MenuRegistry ────────────────────────
  for (const menu of MENUS) {
    for (const item of menu.items) {
      if (item.separator) continue;
      MenuRegistry.register(item.id, {
        label: item.label,
        icon: item.icon || '',
        shortcut: item.shortcut || '',
        disabled: item.disabled || false,
        category: item.category || menu.id,
        submenu: item.submenu || null,
        checkable: item.checkable || false,
        checked: item.checked || false
      });
      if (item.submenu) {
        for (const sub of item.submenu) {
          if (sub.separator) continue;
          MenuRegistry.register(sub.id, {
            label: sub.label,
            icon: sub.icon || '',
            shortcut: sub.shortcut || '',
            disabled: sub.disabled || false,
            category: item.category || menu.id,
            checkable: sub.checkable || false,
            checked: sub.checked || false
          });
        }
      }
    }
  }

  // ── CSS ──────────────────────────────────────────────────────────────
  const CSS = `
  :root {
    --vg-bg: #1e1e2e;
    --vg-bg-surface: #252536;
    --vg-bg-hover: #313148;
    --vg-bg-active: #3b3b58;
    --vg-bg-toolbar: #1a1a2a;
    --vg-border: #3a3a52;
    --vg-text: #d4d4e8;
    --vg-text-dim: #8888a8;
    --vg-text-accent: #7c6ff7;
    --vg-accent: #6c5ce7;
    --vg-accent-hover: #7c6ff7;
    --vg-danger: #e74c3c;
    --vg-success: #2ecc71;
    --vg-shadow: 0 4px 24px rgba(0,0,0,0.5);
    --vg-radius: 4px;
    --vg-font: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    --vg-font-mono: 'JetBrains Mono', 'Fira Code', monospace;
  }

  * { margin: 0; padding: 0; box-sizing: border-box; }

  body.vg-app {
    font-family: var(--vg-font);
    background: var(--vg-bg);
    color: var(--vg-text);
    overflow: hidden;
    height: 100vh;
    display: flex;
    flex-direction: column;
  }

  /* ── Top Toolbar ──────────────────────────────────────────────── */
  .vg-toolbar {
    display: flex;
    align-items: center;
    height: 28px;
    min-height: 28px;
    background: var(--vg-bg-toolbar);
    border-bottom: 1px solid var(--vg-border);
    padding: 0 6px;
    gap: 2px;
    user-select: none;
    z-index: 1000;
    -webkit-app-region: drag;
  }

  .vg-toolbar-brand {
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 1.5px;
    color: var(--vg-accent);
    padding: 0 10px 0 4px;
    white-space: nowrap;
    -webkit-app-region: no-drag;
  }

  .vg-toolbar-separator {
    width: 1px;
    height: 16px;
    background: var(--vg-border);
    margin: 0 4px;
    flex-shrink: 0;
  }

  .vg-menu-trigger {
    font-size: 11.5px;
    color: var(--vg-text);
    padding: 3px 8px;
    border-radius: var(--vg-radius);
    cursor: pointer;
    position: relative;
    white-space: nowrap;
    -webkit-app-region: no-drag;
  }

  .vg-menu-trigger:hover,
  .vg-menu-trigger.active {
    background: var(--vg-bg-hover);
    color: #fff;
  }

  /* ── Dropdown Menu ────────────────────────────────────────────── */
  .vg-dropdown {
    display: none;
    position: absolute;
    top: 100%;
    left: 0;
    min-width: 220px;
    background: var(--vg-bg-surface);
    border: 1px solid var(--vg-border);
    border-radius: var(--vg-radius);
    box-shadow: var(--vg-shadow);
    padding: 4px 0;
    z-index: 2000;
    animation: vg-menu-in 0.12s ease-out;
  }

  @keyframes vg-menu-in {
    from { opacity: 0; transform: translateY(-4px); }
    to   { opacity: 1; transform: translateY(0); }
  }

  .vg-dropdown.open { display: block; }

  .vg-menu-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px 24px 5px 12px;
    font-size: 12px;
    color: var(--vg-text);
    cursor: pointer;
    white-space: nowrap;
    position: relative;
  }

  .vg-menu-item:hover:not(.disabled) {
    background: var(--vg-accent);
    color: #fff;
  }

  .vg-menu-item.disabled {
    color: var(--vg-text-dim);
    cursor: default;
    opacity: 0.5;
  }

  .vg-menu-item .icon {
    width: 18px;
    text-align: center;
    font-size: 12px;
    flex-shrink: 0;
  }

  .vg-menu-item .label {
    flex: 1;
  }

  .vg-menu-item .shortcut {
    color: var(--vg-text-dim);
    font-size: 10.5px;
    font-family: var(--vg-font-mono);
    margin-left: 24px;
  }

  .vg-menu-item:hover:not(.disabled) .shortcut {
    color: rgba(255,255,255,0.7);
  }

  .vg-menu-item .check {
    width: 18px;
    text-align: center;
    font-size: 11px;
    flex-shrink: 0;
  }

  .vg-menu-item .submenu-arrow {
    margin-left: 12px;
    font-size: 9px;
    color: var(--vg-text-dim);
  }

  .vg-menu-separator {
    height: 1px;
    background: var(--vg-border);
    margin: 4px 8px;
  }

  /* ── Submenu ──────────────────────────────────────────────────── */
  .vg-submenu-wrap {
    position: relative;
  }

  .vg-submenu {
    display: none;
    position: absolute;
    top: -4px;
    left: 100%;
    min-width: 200px;
    background: var(--vg-bg-surface);
    border: 1px solid var(--vg-border);
    border-radius: var(--vg-radius);
    box-shadow: var(--vg-shadow);
    padding: 4px 0;
    z-index: 3000;
  }

  .vg-submenu-wrap:hover > .vg-submenu {
    display: block;
    animation: vg-menu-in 0.1s ease-out;
  }

  /* ── Quick Actions Bar ────────────────────────────────────────── */
  .vg-quick-actions {
    display: flex;
    align-items: center;
    gap: 2px;
    margin-left: auto;
    -webkit-app-region: no-drag;
  }

  .vg-quick-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 22px;
    padding: 0 7px;
    border: none;
    background: transparent;
    color: var(--vg-text-dim);
    font-size: 11px;
    font-family: var(--vg-font);
    border-radius: 3px;
    cursor: pointer;
    white-space: nowrap;
    transition: background 0.1s, color 0.1s;
  }

  .vg-quick-btn:hover {
    background: var(--vg-bg-hover);
    color: var(--vg-text);
  }

  .vg-quick-btn.accent {
    color: var(--vg-accent);
  }

  .vg-quick-btn.accent:hover {
    background: var(--vg-accent);
    color: #fff;
  }

  .vg-quick-btn.danger:hover {
    background: var(--vg-danger);
    color: #fff;
  }

  .vg-quick-btn .qa-icon {
    font-size: 12px;
  }

  /* ── Breadcrumb Bar ───────────────────────────────────────────── */
  .vg-breadcrumb-bar {
    display: flex;
    align-items: center;
    height: 22px;
    min-height: 22px;
    background: var(--vg-bg-toolbar);
    border-bottom: 1px solid var(--vg-border);
    padding: 0 10px;
    gap: 2px;
    font-size: 11px;
    color: var(--vg-text-dim);
    user-select: none;
  }

  .vg-bc-item {
    padding: 2px 5px;
    border-radius: 3px;
    cursor: pointer;
    white-space: nowrap;
  }

  .vg-bc-item:hover {
    background: var(--vg-bg-hover);
    color: var(--vg-text);
  }

  .vg-bc-sep {
    color: var(--vg-text-dim);
    opacity: 0.4;
    margin: 0 1px;
    font-size: 9px;
  }

  /* ── Context Menu ─────────────────────────────────────────────── */
  .vg-context-menu {
    display: none;
    position: fixed;
    min-width: 200px;
    background: var(--vg-bg-surface);
    border: 1px solid var(--vg-border);
    border-radius: var(--vg-radius);
    box-shadow: var(--vg-shadow);
    padding: 4px 0;
    z-index: 5000;
    animation: vg-menu-in 0.1s ease-out;
  }

  .vg-context-menu.open { display: block; }

  .vg-context-menu .vg-menu-item .icon { width: 16px; font-size: 11px; }
  .vg-context-menu .vg-menu-item .shortcut { font-size: 10px; }

  /* ── Shortcut Dialog ──────────────────────────────────────────── */
  .vg-dialog-overlay {
    display: none;
    position: fixed;
    inset: 0;
    background: rgba(0,0,0,0.6);
    z-index: 10000;
    align-items: center;
    justify-content: center;
  }

  .vg-dialog-overlay.open { display: flex; }

  .vg-dialog {
    background: var(--vg-bg-surface);
    border: 1px solid var(--vg-border);
    border-radius: 8px;
    box-shadow: var(--vg-shadow);
    width: 500px;
    max-height: 70vh;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }

  .vg-dialog-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 12px 16px;
    border-bottom: 1px solid var(--vg-border);
  }

  .vg-dialog-header h3 {
    font-size: 13px;
    font-weight: 600;
  }

  .vg-dialog-close {
    background: none;
    border: none;
    color: var(--vg-text-dim);
    font-size: 16px;
    cursor: pointer;
    padding: 2px 6px;
    border-radius: 3px;
  }

  .vg-dialog-close:hover { background: var(--vg-danger); color: #fff; }

  .vg-dialog-body {
    padding: 12px 16px;
    overflow-y: auto;
    flex: 1;
  }

  .vg-shortcut-table {
    width: 100%;
    border-collapse: collapse;
  }

  .vg-shortcut-table td {
    padding: 4px 8px;
    font-size: 12px;
    border-bottom: 1px solid var(--vg-border);
  }

  .vg-shortcut-table td:last-child {
    text-align: right;
    font-family: var(--vg-font-mono);
    font-size: 11px;
    color: var(--vg-accent);
  }

  /* ── Layout Slot ──────────────────────────────────────────────── */
  .vg-workspace {
    flex: 1;
    display: flex;
    overflow: hidden;
  }

  .vg-viewport {
    flex: 1;
    background: #111122;
    display: flex;
    align-items: center;
    justify-content: center;
    color: var(--vg-text-dim);
    font-size: 14px;
    position: relative;
  }

  .vg-viewport canvas {
    width: 100%;
    height: 100%;
    display: block;
  }

  `;

  // ── JS ───────────────────────────────────────────────────────────────
  const JS = `
(function() {
  'use strict';

  /* ── MenuRegistry (browser-side copy) ─────────────────────────── */
  var MenuRegistry = (function() {
    var items = new Map();
    var listeners = [];
    function register(id, opts) {
      opts = opts || {};
      items.set(id, Object.assign({ id: id, label: opts.label || id, icon: opts.icon || '', shortcut: opts.shortcut || '', disabled: opts.disabled || false, hidden: opts.hidden || false, action: opts.action || null, submenu: opts.submenu || null, category: opts.category || 'general' }, opts));
      for (var i = 0; i < listeners.length; i++) try { listeners[i](); } catch (_) { /* non-fatal */ }
    }
    function remove(id) { items.delete(id); for (var i = 0; i < listeners.length; i++) try { listeners[i](); } catch (_) { /* non-fatal */ } }
    function enable(id) { var it = items.get(id); if (it) { it.disabled = false; for (var i = 0; i < listeners.length; i++) try { listeners[i](); } catch (_) { /* non-fatal */ } } }
    function disable(id) { var it = items.get(id); if (it) { it.disabled = true; } }
    function get(id) { return items.get(id) || null; }
    function getAll() { return Array.from(items.values()); }
    function getByCategory(cat) { return getAll().filter(function(i){ return i.category === cat; }); }
    function setAction(id, fn) { var it = items.get(id); if (it) { it.action = fn; } }
    function onChange(fn) { listeners.push(fn); return function() { var idx = listeners.indexOf(fn); if (idx >= 0) listeners.splice(idx, 1); }; }
    return { register: register, remove: remove, enable: enable, disable: disable, get: get, getAll: getAll, getByCategory: getByCategory, setAction: setAction, onChange: onChange };
  })();

  /* Inject CSS */
  var _styleEl = document.createElement('style');
  _styleEl.id = 'vengiance-menu-styles';
  _styleEl.textContent = ${JSON.stringify(CSS)};
  document.head.appendChild(_styleEl);

  /* ── Menu Data ──────────────────────────────────────────────────── */
  var MENUS = ${JSON.stringify(MENUS, null, 2)};

  /* ── Register menu items into browser MenuRegistry ──────────────── */
  MENUS.forEach(function(menu) {
    menu.items.forEach(function(item) {
      if (item.separator) return;
      MenuRegistry.register(item.id, { label: item.label, icon: item.icon || '', shortcut: item.shortcut || '', disabled: item.disabled || false, category: item.category || menu.id, submenu: item.submenu || null, checkable: item.checkable || false, checked: item.checked || false });
      if (item.submenu) {
        item.submenu.forEach(function(sub) {
          if (sub.separator) return;
          MenuRegistry.register(sub.id, { label: sub.label, icon: sub.icon || '', shortcut: sub.shortcut || '', disabled: sub.disabled || false, category: item.category || menu.id, checkable: sub.checkable || false, checked: sub.checked || false });
        });
      }
    });
  });

  const QUICK_ACTIONS = [
    { id: 'qa-save',   icon: '💾', label: 'Save',   action: 'file-save',    cls: '' },
    { id: 'qa-undo',   icon: '↩️', label: 'Undo',   action: 'edit-undo',    cls: '' },
    { id: 'qa-redo',   icon: '↪️', label: 'Redo',   action: 'edit-redo',    cls: '' },
    { id: 'qa-render', icon: '🖼️', label: 'Render', action: 'render-image', cls: 'accent' },
    { id: 'qa-play',   icon: '▶️', label: 'Play',   action: 'anim-play',    cls: '' },
  ];

  /* ── State ──────────────────────────────────────────────────────── */
  let openMenu = null;
  let contextMenu = null;
  let breadcrumb = ['Project', 'Scene', ''];

  /* ── Helpers ────────────────────────────────────────────────────── */
  function el(tag, cls, attrs) {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (attrs) Object.entries(attrs).forEach(([k, v]) => e.setAttribute(k, v));
    return e;
  }

  function renderMenuItem(def) {
    if (def.separator) {
      return el('div', 'vg-menu-separator');
    }

    const item = MenuRegistry.get(def.id);
    const disabled = item ? item.disabled : (def.disabled || false);
    const checked = item ? item.checked : (def.checked || false);

    const wrap = el('div', 'vg-submenu-wrap');

    const row = el('div', 'vg-menu-item' + (disabled ? ' disabled' : ''));
    row.dataset.menuId = def.id;

    if (def.checkable) {
      const ck = el('span', 'icon');
      ck.textContent = checked ? '✓' : '';
      row.appendChild(ck);
    } else if (def.icon) {
      const ic = el('span', 'icon');
      ic.textContent = def.icon;
      row.appendChild(ic);
    }

    const lb = el('span', 'label');
    lb.textContent = def.label;
    row.appendChild(lb);

    if (def.shortcut) {
      const sc = el('span', 'shortcut');
      sc.textContent = def.shortcut;
      row.appendChild(sc);
    }

    if (def.submenu) {
      const ar = el('span', 'submenu-arrow');
      ar.textContent = '▶';
      row.appendChild(ar);

      const sub = el('div', 'vg-submenu');
      for (const child of def.submenu) {
        sub.appendChild(renderMenuItem(child));
      }
      wrap.appendChild(row);
      wrap.appendChild(sub);
    } else {
      wrap.appendChild(row);
    }

    if (!disabled && !def.submenu) {
      row.addEventListener('click', (e) => {
        e.stopPropagation();
        closeAllMenus();
        handleAction(def.id);
      });
    }

    return wrap;
  }

  function renderDropdown(menuDef) {
    const dd = el('div', 'vg-dropdown');
    dd.id = 'vg-dd-' + menuDef.id;
    for (const item of menuDef.items) {
      dd.appendChild(renderMenuItem(item));
    }
    return dd;
  }

  /* ── Build Toolbar ──────────────────────────────────────────────── */
  function buildToolbar() {
    const toolbar = el('div', 'vg-toolbar');

    const brand = el('span', 'vg-toolbar-brand');
    brand.textContent = 'VENGIANCE';
    toolbar.appendChild(brand);

    toolbar.appendChild(el('div', 'vg-toolbar-separator'));

    for (const menu of MENUS) {
      const trig = el('span', 'vg-menu-trigger');
      trig.textContent = menu.label;
      trig.dataset.menu = menu.id;

      const dd = renderDropdown(menu);
      trig.appendChild(dd);

      trig.addEventListener('click', (e) => {
        e.stopPropagation();
        const wasOpen = dd.classList.contains('open');
        closeAllMenus();
        if (!wasOpen) {
          dd.classList.add('open');
          trig.classList.add('active');
          openMenu = { trigger: trig, dropdown: dd };
        }
      });

      trig.addEventListener('mouseenter', () => {
        if (openMenu && openMenu.trigger !== trig) {
          closeAllMenus();
          dd.classList.add('open');
          trig.classList.add('active');
          openMenu = { trigger: trig, dropdown: dd };
        }
      });

      toolbar.appendChild(trig);
    }

    toolbar.appendChild(el('div', 'vg-toolbar-separator'));

    // Quick actions
    const qa = el('div', 'vg-quick-actions');
    for (const act of QUICK_ACTIONS) {
      const btn = el('button', 'vg-quick-btn' + (act.cls ? ' ' + act.cls : ''));
      btn.title = act.label;
      btn.innerHTML = '<span class="qa-icon">' + act.icon + '</span>' + act.label;
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        handleAction(act.action);
      });
      qa.appendChild(btn);
    }
    toolbar.appendChild(qa);

    return toolbar;
  }

  /* ── Build Breadcrumb ───────────────────────────────────────────── */
  function buildBreadcrumb() {
    const bar = el('div', 'vg-breadcrumb-bar');
    bar.id = 'vg-breadcrumb';
    renderBreadcrumb(bar);
    return bar;
  }

  function renderBreadcrumb(container) {
    container.innerHTML = '';
    breadcrumb.forEach((seg, i) => {
      if (i > 0) {
        const sep = el('span', 'vg-bc-sep');
        sep.textContent = '›';
        container.appendChild(sep);
      }
      const item = el('span', 'vg-bc-item');
      item.textContent = seg || '(none)';
      item.addEventListener('click', () => handleAction('bc-click-' + i));
      container.appendChild(item);
    });
  }

  function setBreadcrumb(segments) {
    breadcrumb = segments;
    const bar = document.getElementById('vg-breadcrumb');
    if (bar) renderBreadcrumb(bar);
  }

  /* ── Context Menu ───────────────────────────────────────────────── */
  function showContextMenu(x, y, items) {
    hideContextMenu();

    const cm = el('div', 'vg-context-menu open');
    cm.id = 'vg-ctx-menu';

    for (const def of items) {
      cm.appendChild(renderMenuItem(def));
    }

    document.body.appendChild(cm);

    // Clamp to viewport
    const rect = cm.getBoundingClientRect();
    if (x + rect.width > window.innerWidth)  x = window.innerWidth - rect.width - 4;
    if (y + rect.height > window.innerHeight) y = window.innerHeight - rect.height - 4;
    cm.style.left = x + 'px';
    cm.style.top = y + 'px';

    contextMenu = cm;
  }

  function hideContextMenu() {
    if (contextMenu) {
      contextMenu.remove();
      contextMenu = null;
    }
  }

  /* ── Default Context Menu Items ─────────────────────────────────── */
  function getDefaultContextItems(hasSelection) {
    return [
      { id: 'ctx-sep1', separator: true },
      { id: 'ctx-paste',     label: 'Paste',       icon: '📌', shortcut: 'Ctrl+V' },
      { id: 'ctx-sep2',      separator: true },
      { id: 'ctx-focus',     label: 'Focus',       icon: '🎯', shortcut: 'Numpad .' },
      { id: 'ctx-frame',     label: 'Frame All',   icon: '🔲', shortcut: 'Home' },
      { id: 'ctx-sep3',      separator: true },
      { id: 'ctx-duplicate', label: 'Duplicate',   icon: '📋', shortcut: 'Shift+D' },
      { id: 'ctx-delete',    label: 'Delete',      icon: '🗑️', shortcut: 'Del', disabled: !hasSelection },
      { id: 'ctx-sep4',      separator: true },
      { id: 'ctx-hide',      label: 'Hide',        icon: '👁️', shortcut: 'H', disabled: !hasSelection },
      { id: 'ctx-isolate',   label: 'Isolate',     icon: '🔍', shortcut: '/', disabled: !hasSelection },
    ];
  }

  /* ── Keyboard Shortcuts Dialog ──────────────────────────────────── */
  function showShortcutsDialog() {
    const overlay = el('div', 'vg-dialog-overlay open');
    overlay.id = 'vg-shortcuts-dialog';

    const dlg = el('div', 'vg-dialog');
    const header = el('div', 'vg-dialog-header');
    header.innerHTML = '<h3>Keyboard Shortcuts</h3>';
    const closeBtn = el('button', 'vg-dialog-close');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => overlay.remove());
    header.appendChild(closeBtn);
    dlg.appendChild(header);

    const body = el('div', 'vg-dialog-body');
    const table = el('table', 'vg-shortcut-table');

    const allItems = MenuRegistry.getAll();
    const grouped = {};
    for (const item of allItems) {
      if (item.shortcut) {
        const cat = item.category || 'general';
        if (!grouped[cat]) grouped[cat] = [];
        grouped[cat].push(item);
      }
    }

    const catLabels = { file: 'File', edit: 'Edit', view: 'View', render: 'Render', help: 'Help', general: 'General' };

    for (const [cat, items] of Object.entries(grouped)) {
      const hdr = el('tr');
      hdr.innerHTML = '<td colspan="2" style="font-weight:600;color:var(--vg-accent);padding:8px 8px 4px;text-transform:uppercase;font-size:10px;letter-spacing:1px">' + (catLabels[cat] || cat) + '</td>';
      table.appendChild(hdr);
      for (const item of items) {
        const tr = el('tr');
        tr.innerHTML = '<td>' + (item.icon ? item.icon + '  ' : '') + item.label + '</td><td>' + item.shortcut + '</td>';
        table.appendChild(tr);
      }
    }

    body.appendChild(table);
    dlg.appendChild(body);
    overlay.appendChild(dlg);

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });

    document.body.appendChild(overlay);
  }

  /* ── Action Dispatcher ──────────────────────────────────────────── */
  function handleAction(actionId) {
    const item = MenuRegistry.get(actionId);
    if (item && item.disabled) return;

    if (item && typeof item.action === 'function') {
      item.action();
      return;
    }

    // Built-in actions
    switch (actionId) {
      case 'help-shortcuts':
        showShortcutsDialog();
        break;
      case 'help-about':
        showAboutDialog();
        break;
      case 'edit-prefs':
        showPreferencesDialog();
        break;
      case 'panel-outliner':
      case 'panel-properties':
      case 'panel-console':
      case 'panel-assets':
      case 'panel-timeline':
        togglePanel(actionId);
        break;
      default:
        if (window.VENGIANCE_ACTIONS && window.VENGIANCE_ACTIONS[actionId]) {
          window.VENGIANCE_ACTIONS[actionId]();
        } else {
          window.dispatchEvent(new CustomEvent('vengiance:action', { detail: { actionId } }));
        }
        break;
    }
  }

  function togglePanel(panelId) {
    const item = MenuRegistry.get(panelId);
    if (item) {
      item.checked = !item.checked;
      const checkEl = document.querySelector('[data-menu-id="' + panelId + '"] .check');
      if (checkEl) checkEl.textContent = item.checked ? '✓' : '';
      window.dispatchEvent(new CustomEvent('vengiance:panel-toggle', { detail: { panelId, visible: item.checked } }));
    }
  }

  function showAboutDialog() {
    const overlay = el('div', 'vg-dialog-overlay open');
    const dlg = el('div', 'vg-dialog');
    dlg.style.width = '380px';
    const header = el('div', 'vg-dialog-header');
    header.innerHTML = '<h3>About VENGIANCE</h3>';
    const closeBtn = el('button', 'vg-dialog-close');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => overlay.remove());
    header.appendChild(closeBtn);
    dlg.appendChild(header);

    const body = el('div', 'vg-dialog-body');
    body.style.textAlign = 'center';
    body.style.padding = '24px 16px';
    body.innerHTML =
      '<div style="font-size:20px;font-weight:700;color:var(--vg-accent);margin-bottom:8px">VENGIANCE</div>' +
      '<div style="font-size:12px;color:var(--vg-text-dim);margin-bottom:16px">3D Creation Suite</div>' +
      '<div style="font-size:11px;color:var(--vg-text-dim);line-height:1.6">' +
      'Version 1.0.0<br>' +
      'Built with Three.js<br><br>' +
      '© 2026 VENGIANCE Project' +
      '</div>';
    dlg.appendChild(body);
    overlay.appendChild(dlg);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
  }

  function showPreferencesDialog() {
    const overlay = el('div', 'vg-dialog-overlay open');
    const dlg = el('div', 'vg-dialog');
    dlg.style.width = '420px';
    const header = el('div', 'vg-dialog-header');
    header.innerHTML = '<h3>Preferences</h3>';
    const closeBtn = el('button', 'vg-dialog-close');
    closeBtn.textContent = '✕';
    closeBtn.addEventListener('click', () => overlay.remove());
    header.appendChild(closeBtn);
    dlg.appendChild(header);

    const body = el('div', 'vg-dialog-body');
    body.innerHTML =
      '<div style="display:flex;flex-direction:column;gap:12px">' +
      prefRow('Viewport', 'Background Color', '#1e1e2e') +
      prefRow('Viewport', 'Show Grid', 'On') +
      prefRow('Render', 'Default Engine', 'WebGL') +
      prefRow('Render', 'Output Format', 'PNG') +
      prefRow('Input', 'Snap to Grid', 'On') +
      prefRow('Input', 'Camera Speed', '1.0x') +
      '</div>';
    dlg.appendChild(body);
    overlay.appendChild(dlg);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.remove(); });
    document.body.appendChild(overlay);
  }

  function prefRow(section, label, value) {
    return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--vg-border)">' +
      '<span style="font-size:12px">' + label + '</span>' +
      '<span style="font-size:11px;color:var(--vg-accent);font-family:var(--vg-font-mono)">' + value + '</span>' +
      '</div>';
  }

  /* ── Close All ──────────────────────────────────────────────────── */
  function closeAllMenus() {
    document.querySelectorAll('.vg-dropdown.open').forEach(d => d.classList.remove('open'));
    document.querySelectorAll('.vg-menu-trigger.active').forEach(t => t.classList.remove('active'));
    openMenu = null;
  }

  /* ── Global Event Listeners ─────────────────────────────────────── */
  document.addEventListener('click', () => {
    closeAllMenus();
    hideContextMenu();
  });

  document.addEventListener('contextmenu', (e) => {
    // Only show context menu in viewport area
    const vp = e.target.closest('.vg-viewport');
    if (!vp) return;

    // Skip if clicking on own context menu
    if (e.target.closest('.vg-context-menu')) return;

    e.preventDefault();
    const hasSelection = !!window.__vengiance_selected;
    showContextMenu(e.clientX, e.clientY, getDefaultContextItems(hasSelection));
  });

  document.addEventListener('keydown', (e) => {
    // Global shortcuts
    if (e.ctrlKey || e.metaKey) {
      const key = e.key.toLowerCase();
      const shortcuts = {
        'n': 'file-new', 'o': 'file-open', 's': e.shiftKey ? 'file-save-as' : 'file-save',
        'z': e.shiftKey ? 'edit-redo' : 'edit-undo',
        'x': 'edit-cut', 'c': 'edit-copy', 'v': 'edit-paste',
        'a': 'edit-select-all', 'i': 'file-import', 'e': 'file-export',
        'q': 'file-quit', ',': 'edit-prefs',
      };
      if (shortcuts[key]) {
        e.preventDefault();
        handleAction(shortcuts[key]);
      }
    } else if (e.key === 'F12') {
      e.preventDefault();
      handleAction('render-image');
    } else if (e.key === 'F11') {
      e.preventDefault();
      handleAction('render-preview');
    } else if (e.key === 'F1') {
      e.preventDefault();
      handleAction('help-docs');
    } else if (e.key === 'Delete') {
      handleAction('edit-delete');
    } else if (e.key === 'g' || e.key === 'G') {
      handleAction('view-grid');
    } else if (e.key === 'z' || e.key === 'Z') {
      if (!e.ctrlKey && !e.metaKey) handleAction('view-wireframe');
    } else if (e.key === 'h' || e.key === 'H') {
      handleAction('ctx-hide');
    }
  });

  /* ── Init ───────────────────────────────────────────────────────── */
  function init() {
    // If VGUI workspace already exists, integrate into it instead of creating new DOM
    var existingWorkspace = document.getElementById('workspace');
    if (existingWorkspace) {
      existingWorkspace.classList.add('vg-app');
      // Wire dropdown menus into existing .menu-item elements
      document.querySelectorAll('#toolbar .menu-item[data-menu]').forEach(function(item) {
        var menuId = item.dataset.menu;
        var menuDef = MENUS.find(function(m) { return m.id === menuId; });
        if (!menuDef) return;
        var dd = renderDropdown(menuDef);
        dd.style.display = 'none';
        item.style.position = 'relative';
        item.appendChild(dd);
        item.addEventListener('click', function(e) {
          e.stopPropagation();
          var wasOpen = dd.classList.contains('open');
          closeAllMenus();
          if (!wasOpen) {
            dd.classList.add('open');
            dd.style.display = '';
            item.classList.add('active');
            openMenu = { trigger: item, dropdown: dd };
          }
        });
        item.addEventListener('mouseenter', function() {
          if (openMenu && openMenu.trigger !== item) {
            closeAllMenus();
            dd.classList.add('open');
            dd.style.display = '';
            item.classList.add('active');
            openMenu = { trigger: item, dropdown: dd };
          }
        });
      });
      // Add breadcrumb bar into workspace grid
      var existingBreadcrumb = buildBreadcrumb();
      existingBreadcrumb.style.gridColumn = '1 / -1';
      existingWorkspace.appendChild(existingBreadcrumb);
      // Expose API
      window.VengianceMenu = {
        setBreadcrumb: setBreadcrumb,
        showContextMenu: showContextMenu,
        hideContextMenu: hideContextMenu,
        closeAllMenus: closeAllMenus,
        handleAction: handleAction,
        registry: MenuRegistry
      };
      return;
    }
    document.body.classList.add('vg-app');

    // Build and insert toolbar
    const toolbar = buildToolbar();
    document.body.appendChild(toolbar);

    // Build and insert breadcrumb
    const breadcrumbBar = buildBreadcrumb();
    document.body.appendChild(breadcrumbBar);

    // Viewport placeholder
    const workspace = el('div', 'vg-workspace');
    const viewport = el('div', 'vg-viewport');
    viewport.id = 'vg-viewport';
    viewport.innerHTML = '<span style="opacity:0.3">VENGIANCE Viewport — Three.js Canvas</span>';
    workspace.appendChild(viewport);
    document.body.appendChild(workspace);

    // Expose API
    window.VengianceMenu = {
      setBreadcrumb,
      showContextMenu,
      hideContextMenu,
      closeAllMenus,
      handleAction,
      registry: MenuRegistry
    };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
`;

  return JS;
}

export { generateMenuJS, MenuRegistry };
export function generateJS() { return generateMenuJS(); }
