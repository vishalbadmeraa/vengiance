// Blueprint Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateBlueprintEditorJS() {
  return `
/* ============================================================
 *  VENGIANCE Blueprint/Logic Graph Editor
 *  SVG-based visual scripting node graph system
 *  Dark theme · Pure Vanilla JS · ~650 lines
 * ============================================================ */

;(function (global) {
  'use strict';

  window.VENGIANCE = window.VENGIANCE || {}
  window.VENGIANCE.EventBus = window.VENGIANCE.EventBus || {
    _listeners: {},
    on (event, cb) { if (!this._listeners[event]) this._listeners[event] = []; this._listeners[event].push(cb); return this },
    off (event, cb) { if (!this._listeners[event]) return; this._listeners[event] = this._listeners[event].filter(l => l !== cb); return this },
    emit (event, data) { if (!this._listeners[event]) return; this._listeners[event].forEach(cb => cb(data)); return this }
  }
  window.VENGIANCE.SceneObjects = window.VENGIANCE.SceneObjects || {}

  // ─── helpers ────────────────────────────────────────────────
  const uid = () => 'n' + Math.random().toString(36).slice(2, 8) + Date.now().toString(36).slice(-4)

  function clamp (v, mn, mx) { return Math.min(mx, Math.max(mn, v)) }

  function dist (ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay) }

  const COLORS = {
    bg:           '#1a1a2e',
    grid:         '#252545',
    wireExec:     '#e0e0e0',
    wireBool:     '#4caf50',
    wireInt:      '#f44336',
    wireFloat:    '#ffeb3b',
    wireString:   '#e040fb',
    wireObject:   '#9c27b0',
    wireVector:   '#ff9800',
    wireColor:    '#ff66b2',
    nodeBg:       '#262640',
    nodeHeader:   '#3a3a5c',
    nodeBorder:   '#5a5a8a',
    selected:     '#ffcc00',
    pin:          '#8888bb',
    pinExec:      '#e0e0e0',
    pinHover:     '#ffcc00',
    error:        '#ff4444',
    errorBg:      '#441c1c',
    commentBg:    'rgba(255,220,80,0.12)',
    commentBorder:'rgba(255,220,80,0.5)',
    varBool:      '#4caf50',
    varInt:       '#f44336',
    varFloat:     '#ffeb3b',
    varString:    '#e040fb',
    varVector:    '#ff9800',
    varColor:     '#ff66b2',
    varObject:    '#9c27b0',
  }

  // ─── socket / wire helpers ──────────────────────────────────
  function pinColor (type) {
    if (type === 'exec')   return COLORS.wireExec
    if (type === 'bool')   return COLORS.wireBool
    if (type === 'int')    return COLORS.wireInt
    if (type === 'float')  return COLORS.wireFloat
    if (type === 'string') return COLORS.wireString
    if (type === 'object') return COLORS.wireObject
    if (type === 'Vector3') return COLORS.wireVector
    if (type === 'Color')  return COLORS.wireColor
    return COLORS.pin
  }

  function typeColor (t) {
    const map = { Boolean: '#4caf50', Integer: '#f44336', Float: '#ffeb3b',
      String: '#e040fb', Vector3: '#ff9800', Color: '#ff66b2', Object: '#9c27b0' }
    return map[t] || '#aaa'
  }

  // ─── node definitions ──────────────────────────────────────
  const NODE_DEFS = [
    { type: 'EventBeginPlay',     category: 'Events',   color: '#2d6a4f', ins: [], outs: ['exec'] },
    { type: 'EventTick',          category: 'Events',   color: '#2d6a4f', ins: [], outs: ['exec'], params: [{name:'DeltaTime',type:'float',dir:'out'}] },
    { type: 'EventOnClick',       category: 'Events',   color: '#2d6a4f', ins: [], outs: ['exec'] },
    { type: 'EventOnKeyPress',    category: 'Events',   color: '#2d6a4f', ins: [], outs: ['exec'], params:[{name:'Key',type:'string',dir:'out'}] },
    { type: 'Print String',       category: 'Debug',    color: '#5c3d2e', ins: ['exec'], outs: ['exec'], params:[{name:'In String',type:'string',dir:'in'}] },
    { type: 'Delay',              category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['exec','Completed'], params:[{name:'Duration',type:'float',dir:'in'}] },
    { type: 'Branch',             category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['True','False'], params:[{name:'Condition',type:'bool',dir:'in'}] },
    { type: 'For Loop',           category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['LoopBody','Completed'], params:[{name:'First',type:'int',dir:'in'},{name:'Last',type:'int',dir:'in'}] },
    { type: 'While Loop',         category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['LoopBody','Completed'], params:[{name:'Condition',type:'bool',dir:'in'}] },
    { type: 'Sequence',           category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['Then0','Then1','Then2'] },
    { type: 'FlipFlop',           category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['A','B'], params:[{name:'IsA',type:'bool',dir:'out'}] },
    { type: 'Gate',               category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['exec'], params:[{name:'Open',type:'bool',dir:'in'}] },
    { type: 'Select',             category: 'Flow',     color: '#3a5a8c', ins: [], outs: ['exec'], params:[{name:'Pick A',type:'bool',dir:'in'},{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'ReturnValue',type:'int',dir:'out'}] },
    { type: 'Switch on Int',      category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['exec'], params:[{name:'Selection',type:'int',dir:'in'}], dynamicOuts: true },
    { type: 'Switch on String',   category: 'Flow',     color: '#3a5a8c', ins: ['exec'], outs: ['exec'], params:[{name:'Selection',type:'string',dir:'in'}], dynamicOuts: true },
    { type: 'Boolean AND',        category: 'Math|Bool',color: '#6a1b9a', ins: [], outs: [], params:[{name:'A',type:'bool',dir:'in'},{name:'B',type:'bool',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Boolean OR',         category: 'Math|Bool',color: '#6a1b9a', ins: [], outs: [], params:[{name:'A',type:'bool',dir:'in'},{name:'B',type:'bool',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Boolean NOT',        category: 'Math|Bool',color: '#6a1b9a', ins: [], outs: [], params:[{name:'Value',type:'bool',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Integer Add',        category: 'Math|Int', color: '#e65100', ins: [], outs: [], params:[{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'Result',type:'int',dir:'out'}] },
    { type: 'Integer Subtract',   category: 'Math|Int', color: '#e65100', ins: [], outs: [], params:[{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'Result',type:'int',dir:'out'}] },
    { type: 'Integer Multiply',   category: 'Math|Int', color: '#e65100', ins: [], outs: [], params:[{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'Result',type:'int',dir:'out'}] },
    { type: 'Integer Divide',     category: 'Math|Int', color: '#e65100', ins: [], outs: [], params:[{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'Result',type:'float',dir:'out'}] },
    { type: 'Float Add',          category: 'Math|Float',color: '#f9a825', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'float',dir:'out'}] },
    { type: 'Float Subtract',     category: 'Math|Float',color: '#f9a825', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'float',dir:'out'}] },
    { type: 'Float Multiply',     category: 'Math|Float',color: '#f9a825', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'float',dir:'out'}] },
    { type: 'Float Divide',       category: 'Math|Float',color: '#f9a825', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'float',dir:'out'}] },
    { type: 'Equal',              category: 'Comparison',color: '#00838f', ins: [], outs: [], params:[{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Not Equal',          category: 'Comparison',color: '#00838f', ins: [], outs: [], params:[{name:'A',type:'int',dir:'in'},{name:'B',type:'int',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Greater Than',       category: 'Comparison',color: '#00838f', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Less Than',          category: 'Comparison',color: '#00838f', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Greater Equal',      category: 'Comparison',color: '#00838f', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Less Equal',         category: 'Comparison',color: '#00838f', ins: [], outs: [], params:[{name:'A',type:'float',dir:'in'},{name:'B',type:'float',dir:'in'},{name:'Result',type:'bool',dir:'out'}] },
    { type: 'Get Actor Location', category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Location',type:'Vector3',dir:'out'}] },
    { type: 'Set Actor Location', category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Location',type:'Vector3',dir:'in'}] },
    { type: 'Get Actor Rotation', category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Rotation',type:'Vector3',dir:'out'}] },
    { type: 'Set Actor Rotation', category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Rotation',type:'Vector3',dir:'in'}] },
    { type: 'Destroy Actor',      category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'}] },
    { type: 'Spawn Actor',        category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Class',type:'object',dir:'in'},{name:'Location',type:'Vector3',dir:'in'},{name:'Rotation',type:'Vector3',dir:'in'},{name:'Spawned',type:'object',dir:'out'}] },
    { type: 'Set Actor Scale',    category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Scale',type:'Vector3',dir:'in'}] },
    { type: 'Set Actor Color',    category: 'Actor',    color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Color',type:'Color',dir:'in'}] },
    { type: 'Set Actor Visibility',category: 'Actor',   color: '#4e342e', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'},{name:'Visible',type:'bool',dir:'in'}] },
    { type: 'Cast To',            category: 'Object',   color: '#5d4037', ins: ['exec'], outs: ['exec','CastFailed'], params:[{name:'Object',type:'object',dir:'in'},{name:'AsType',type:'object',dir:'out'}] },
    { type: 'Create Object',      category: 'Object',   color: '#5d4037', ins: ['exec'], outs: ['exec'], params:[{name:'Class',type:'object',dir:'in'},{name:'Out',type:'object',dir:'out'}] },
    { type: 'Destroy Object',     category: 'Object',   color: '#5d4037', ins: ['exec'], outs: ['exec'], params:[{name:'Target',type:'object',dir:'in'}] },
    { type: 'Get Variable',       category: 'Variables',color: '#4a148c', ins: ['exec'], outs: ['exec'], params:[{name:'Variable',type:'string',dir:'in'},{name:'Value',type:'string',dir:'out'}], variable: true },
    { type: 'Set Variable',       category: 'Variables',color: '#4a148c', ins: ['exec'], outs: ['exec'], params:[{name:'Variable',type:'string',dir:'in'},{name:'Value',type:'string',dir:'in'}], variable: true },
    { type: 'Comment',            category: 'Utility',  color: '#827717', ins: [], outs: [], comment: true },
    { type: 'Reroute',            category: 'Utility',  color: '#555577', ins: [], outs: [], reroute: true },
  ]

  const NODE_MAP = {}
  NODE_DEFS.forEach(d => { NODE_MAP[d.type] = d })

  // ─── main class ─────────────────────────────────────────────
  function VENGIANCE_BlueprintEditor () {
    this.nodes = []
    this.wires = []
    this.comments = []
    this.variables = []
    this.history = []
    this.historyIdx = -1
    this.selected = null
    this.nextZ = 1
    this.dragging = null
    this.dragOff = { x: 0, y: 0 }
    this.wireDrag = null
    this.connMode = false
    this.clipboard = null
    this.minimapVisible = true
    this.consoleLines = []
    this.errors = {}
    this.zoom = 1
    this.pan = { x: 0, y: 0 }
    this.searchOpen = false
    this.searchFilter = ''
    this.variablePanelOpen = true
    this.rerouteMode = false

    this._mousedown = this._mousedown.bind(this)
    this._mousemove = this._mousemove.bind(this)
    this._mouseup = this._mouseup.bind(this)
    this._keydown = this._keydown.bind(this)
    this._wheel = this._wheel.bind(this)
  }

  // ─── init ───────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype.init = function (container) {
    this.container = typeof container === 'string' ? document.querySelector(container) : container
    if (!this.container) throw new Error('BlueprintEditor: container not found')

    this.container.style.position = 'relative'
    this.container.style.overflow = 'hidden'
    this.container.style.background = COLORS.bg
    this.container.style.fontFamily = "'Segoe UI','Consolas',sans-serif"
    this.container.style.color = '#ddd'
    this.container.style.userSelect = 'none'

    this._buildLayout()
    this._buildSVG()
    this._buildMinimap()
    this._buildSearch()
    this._buildConsole()
    this._buildVariablePanel()
    this._buildToolbar()

    this._addEvents()
    this._render()
    this._clog('Blueprint Editor initialized.')
  }

  // ─── layout ─────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._buildLayout = function () {
    const c = this.container
    c.innerHTML = ''

    this.toolbar = doc('div', { className:'be-toolbar' })
    this.mainArea = doc('div', { className:'be-main' })
    this.varPanel = doc('div', { className:'be-varpanel' })
    this.graphArea = doc('div', { className:'be-grapharea' })
    this.consoleArea = doc('div', { className:'be-console' })

    this.toolbar.style.cssText = 'display:flex;align-items:center;gap:8px;padding:6px 12px;background:#12122a;border-bottom:1px solid #333;flex-shrink:0;'
    this.mainArea.style.cssText = 'display:flex;flex:1;overflow:hidden;'
    this.varPanel.style.cssText = 'width:220px;background:#16163a;border-right:1px solid #333;overflow-y:auto;flex-shrink:0;display:none;'
    this.graphArea.style.cssText = 'flex:1;position:relative;overflow:hidden;cursor:grab;'
    this.consoleArea.style.cssText = 'height:120px;background:#0d0d1a;border-top:1px solid #333;overflow-y:auto;flex-shrink:0;padding:4px 10px;font:12px/1.4 Consolas,monospace;'

    c.appendChild(this.toolbar)
    c.appendChild(this.mainArea)
    this.mainArea.appendChild(this.varPanel)
    this.mainArea.appendChild(this.graphArea)
    c.appendChild(this.consoleArea)

    function doc (tag, attrs) {
      const el = document.createElement(tag)
      if (attrs) Object.keys(attrs).forEach(k => { el[k] = attrs[k] })
      return el
    }
  }

  VENGIANCE_BlueprintEditor.prototype._buildToolbar = function () {
    const tb = this.toolbar
    const btn = (label, cb) => {
      const b = document.createElement('button')
      b.textContent = label
      b.style.cssText = 'background:#3a3a5c;border:1px solid #5a5a8a;color:#ddd;padding:4px 12px;border-radius:4px;cursor:pointer;font-size:12px;'
      b.onmouseenter = () => { b.style.background = '#5a5a7c' }
      b.onmouseleave = () => { b.style.background = '#3a3a5c' }
      b.onclick = cb
      tb.appendChild(b)
      return b
    }
    btn('Compile', () => this._compile())
    const playBtn = document.createElement('button')
    playBtn.textContent = '\u25B6 Play'
    playBtn.style.cssText = 'background:#2a6a3a;border:1px solid #4a9a5a;color:#8f8;padding:4px 12px;border-radius:4px;cursor:pointer;font-size:12px;font-weight:700;'
    playBtn.onmouseenter = () => { playBtn.style.background = '#3a8a4a' }
    playBtn.onmouseleave = () => { playBtn.style.background = '#2a6a3a' }
    playBtn.onclick = () => this._executeBlueprint()
    tb.appendChild(playBtn)
    btn('Auto-Route', () => { this._autoRouteAll(); this._render() })
    const sp = document.createElement('span')
    sp.style.cssText = 'flex:1;'
    tb.appendChild(sp)
    const lbl = document.createElement('span')
    lbl.id = 'be-zoom-label'
    lbl.textContent = '100%'
    lbl.style.cssText = 'font-size:11px;color:#888;margin-right:6px;'
    tb.appendChild(lbl)
    btn('+', () => { this._setZoom(this.zoom + 0.1) })
    btn('-', () => { this._setZoom(this.zoom - 0.1) })
    btn('Reset', () => { this._setZoom(1); this.pan = { x: 0, y: 0 }; this._render() })
    btn('Minimap', () => { this.minimapVisible = !this.minimapVisible; this._renderMinimap() })
    btn('Variables', () => { this.variablePanelOpen = !this.variablePanelOpen; this.varPanel.style.display = this.variablePanelOpen ? '' : 'none' })
    btn('Clear Console', () => { this.consoleLines = []; this._renderConsole() })
  }

  // ─── SVG graph ──────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._buildSVG = function () {
    const g = this.graphArea
    this.svg = g._svgns
      ? g.querySelector('svg')
      : document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    this.svg.setAttribute('width', '100%')
    this.svg.setAttribute('height', '100%')
    this.svg.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;'
    this.svg._svgns = true

    this.gridDefs = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
    const pat = document.createElementNS('http://www.w3.org/2000/svg', 'pattern')
    pat.id = 'gridPat'
    pat.setAttribute('width', '30')
    pat.setAttribute('height', '30')
    pat.setAttribute('patternUnits', 'userSpaceOnUse')
    const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    r.setAttribute('width', '30')
    r.setAttribute('height', '30')
    r.setAttribute('fill', COLORS.bg)
    pat.appendChild(r)
    const c = document.createElementNS('http://www.w3.org/2000/svg', 'circle')
    c.setAttribute('cx', '0')
    c.setAttribute('cy', '0')
    c.setAttribute('r', '1')
    c.setAttribute('fill', COLORS.grid)
    pat.appendChild(c)
    this.gridDefs.appendChild(pat)

    this.wiresGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g')
    this.wiresGroup.setAttribute('id', 'wiresG')
    this.selGroup = document.createElementNS('http://www.w3.org/2000/svg', 'g')

    this.svg.appendChild(this.gridDefs)
    this.svg.appendChild(this.wiresGroup)
    this.svg.appendChild(this.selGroup)
    g.appendChild(this.svg)

    // canvas for nodes
    this.canvas = document.createElement('div')
    this.canvas.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;overflow:hidden;'
    g.insertBefore(this.canvas, this.svg)

    // grid rect
    this.gridRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect')
    this.gridRect.setAttribute('width', '100%')
    this.gridRect.setAttribute('height', '100%')
    this.gridRect.setAttribute('fill', 'url(#gridPat)')
    this.svg.insertBefore(this.gridRect, this.wiresGroup)
  }

  // ─── minimap ────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._buildMinimap = function () {
    this.mmCanvas = document.createElement('canvas')
    this.mmCanvas.width = 180
    this.mmCanvas.height = 120
    this.mmCanvas.style.cssText = 'position:absolute;bottom:8px;right:8px;border:1px solid #444;border-radius:4px;background:#0a0a1a;z-index:100;cursor:pointer;'
    this.graphArea.appendChild(this.mmCanvas)
    this.mmCanvas.onclick = (e) => {
      const r = this.mmCanvas.getBoundingClientRect()
      const rx = (e.clientX - r.left) / r.width
      const ry = (e.clientY - r.top) / r.height
      if (this._mmBounds) {
        const b = this._mmBounds
        this.pan.x = -(rx * b.w - this.graphArea.clientWidth / 2)
        this.pan.y = -(ry * b.h - this.graphArea.clientHeight / 2)
        this._render()
      }
    }
  }

  // ─── search palette ─────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._buildSearch = function () {
    this.searchOverlay = document.createElement('div')
    this.searchOverlay.style.cssText = 'display:none;position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.5);z-index:200;align-items:flex-start;justify-content:center;padding-top:60px;'
    const panel = document.createElement('div')
    panel.style.cssText = 'background:#1e1e3a;border:1px solid #5a5a8a;border-radius:8px;width:380px;max-height:400px;display:flex;flex-direction:column;box-shadow:0 8px 32px rgba(0,0,0,0.6);'
    this.searchInput = document.createElement('input')
    this.searchInput.type = 'text'
    this.searchInput.placeholder = 'Search nodes (Ctrl+Space)...'
    this.searchInput.style.cssText = 'width:100%;padding:10px 14px;background:#12122a;border:none;border-bottom:1px solid #444;color:#ddd;font-size:14px;outline:none;box-sizing:border-box;'
    this.searchList = document.createElement('div')
    this.searchList.style.cssText = 'overflow-y:auto;max-height:350px;padding:4px 0;'
    panel.appendChild(this.searchInput)
    panel.appendChild(this.searchList)
    this.searchOverlay.appendChild(panel)
    this.graphArea.appendChild(this.searchOverlay)

    this.searchInput.oninput = () => { this._filterSearch() }
    this.searchInput.onkeydown = (e) => {
      if (e.key === 'Escape') this._closeSearch()
      if (e.key === 'Enter') {
        const sel = this.searchList.querySelector('.be-search-sel')
        if (sel) { sel.click(); return }
        const first = this.searchList.querySelector('div')
        if (first) first.click()
      }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        const items = this.searchList.querySelectorAll('div')
        let idx = -1
        items.forEach((it, i) => { if (it.classList.contains('be-search-sel')) idx = i })
        idx = e.key === 'ArrowDown' ? Math.min(idx + 1, items.length - 1) : Math.max(idx - 1, 0)
        items.forEach(it => it.classList.remove('be-search-sel'))
        if (items[idx]) {
          items[idx].classList.add('be-search-sel')
          items[idx].scrollIntoView({ block: 'nearest' })
        }
        e.preventDefault()
      }
    }
  }

  VENGIANCE_BlueprintEditor.prototype._openSearch = function () {
    this.searchOpen = true
    this.searchOverlay.style.display = 'flex'
    this.searchFilter = ''
    this.searchInput.value = ''
    this._filterSearch()
    this.searchInput.focus()
  }

  VENGIANCE_BlueprintEditor.prototype._closeSearch = function () {
    this.searchOpen = false
    this.searchOverlay.style.display = 'none'
  }

  VENGIANCE_BlueprintEditor.prototype._filterSearch = function () {
    const f = this.searchInput.value.toLowerCase()
    this.searchFilter = f
    this.searchList.innerHTML = ''
    const cats = {}
    NODE_DEFS.forEach(d => {
      if (!f || d.type.toLowerCase().includes(f) || d.category.toLowerCase().includes(f)) {
        (cats[d.category] = cats[d.category] || []).push(d)
      }
    })
    const sortedCats = Object.keys(cats).sort()
    sortedCats.forEach(cat => {
      if (!f || cat.toLowerCase().includes(f)) {
        const h = document.createElement('div')
        h.textContent = cat
        h.style.cssText = 'padding:4px 14px;font-size:11px;color:#888;text-transform:uppercase;letter-spacing:1px;'
        this.searchList.appendChild(h)
      }
      cats[cat].forEach(d => {
        const el = document.createElement('div')
        el.textContent = d.type
        el.style.cssText = 'padding:6px 18px;cursor:pointer;font-size:13px;border-left:3px solid ' + d.color + ';margin:1px 0;'
        el.onmouseenter = () => { el.style.background = '#2a2a4a' }
        el.onmouseleave = () => { el.style.background = '' }
        el.onclick = () => {
          this._addNodeAtCenter(d.type)
          this._closeSearch()
        }
        this.searchList.appendChild(el)
      })
    })
  }

  VENGIANCE_BlueprintEditor.prototype._addNodeAtCenter = function (type) {
    const g = this.graphArea
    const cx = g.clientWidth / 2 - this.pan.x
    const cy = g.clientHeight / 2 - this.pan.y
    this._addNode(type, cx / this.zoom, cy / this.zoom)
  }

  // ─── variable panel ─────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._buildVariablePanel = function () {
    this.varPanel.style.display = this.variablePanelOpen ? '' : 'none'
    this._renderVariablePanel()
  }

  VENGIANCE_BlueprintEditor.prototype._renderVariablePanel = function () {
    const vp = this.varPanel
    vp.innerHTML = ''
    const h = document.createElement('div')
    h.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:8px 10px;border-bottom:1px solid #333;font-size:13px;font-weight:600;'
    h.innerHTML = '<span>Variables</span>'
    const addBtn = document.createElement('button')
    addBtn.textContent = '+'
    addBtn.style.cssText = 'background:#3a5a8c;border:none;color:#fff;border-radius:50%;width:22px;height:22px;cursor:pointer;font-size:16px;line-height:1;'
    addBtn.onclick = () => this._addVariable()
    h.appendChild(addBtn)
    vp.appendChild(h)

    if (this.variables.length === 0) {
      const e = document.createElement('div')
      e.textContent = 'No variables yet.'
      e.style.cssText = 'padding:12px 10px;font-size:11px;color:#666;font-style:italic;'
      vp.appendChild(e)
    } else {
      this.variables.forEach((v, i) => {
        const row = document.createElement('div')
        row.style.cssText = 'display:flex;align-items:center;padding:5px 8px;font-size:12px;border-bottom:1px solid #222;cursor:pointer;gap:6px;'
        row.onmouseenter = () => { row.style.background = '#1e1e3e' }
        row.onmouseleave = () => { row.style.background = '' }
        const dot = document.createElement('span')
        dot.style.cssText = \`display:inline-block;width:8px;height:8px;border-radius:50%;background:\${typeColor(v.type)};flex-shrink:0;\`
        const name = document.createElement('span')
        name.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;'
        name.textContent = v.name
        const delBtn = document.createElement('button')
        delBtn.textContent = '✕'
        delBtn.style.cssText = 'background:none;border:none;color:#f44;cursor:pointer;font-size:10px;padding:2px;'
        delBtn.onclick = (e) => { e.stopPropagation(); this._deleteVariable(i) }
        row.appendChild(dot)
        row.appendChild(name)
        row.appendChild(delBtn)
        row.onclick = () => this._editVariable(i)
        vp.appendChild(row)
      })
    }
  }

  VENGIANCE_BlueprintEditor.prototype._addVariable = function () {
    const name = prompt('Variable name:', 'NewVar')
    if (!name) return
    const types = ['Boolean','Integer','Float','String','Vector3','Color','Object']
    const type = prompt('Variable type (' + types.join(', ') + '):', 'Integer')
    if (!types.includes(type)) { this._clog('Invalid variable type.', 'error'); return }
    const defVal = prompt('Default value:', type === 'Boolean' ? 'false' : type === 'Integer' ? '0' : type === 'Float' ? '0.0' : type === 'String' ? '""' : type === 'Vector3' ? '(0,0,0)' : type === 'Color' ? '(1,1,1,1)' : 'None')
    this.variables.push({ name, type, default: defVal || '' })
    this._clog('Variable "' + name + '" created.')
    this._renderVariablePanel()
  }

  VENGIANCE_BlueprintEditor.prototype._editVariable = function (i) {
    const v = this.variables[i]
    const name = prompt('Variable name:', v.name)
    if (!name) return
    const types = ['Boolean','Integer','Float','String','Vector3','Color','Object']
    const type = prompt('Variable type (' + types.join(', ') + '):', v.type)
    if (!types.includes(type)) { this._clog('Invalid type.', 'error'); return }
    const defVal = prompt('Default value:', v.default)
    this.variables[i] = { name, type, default: defVal || '' }
    this._clog('Variable "' + name + '" updated.')
    this._renderVariablePanel()
  }

  VENGIANCE_BlueprintEditor.prototype._deleteVariable = function (i) {
    const v = this.variables[i]
    if (!confirm('Delete variable "' + v.name + '"?')) return
    this.variables.splice(i, 1)
    this._clog('Variable "' + v.name + '" deleted.')
    this._renderVariablePanel()
  }

  // ─── console ────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._buildConsole = function () {
    this.consoleEl = this.consoleArea
  }

  VENGIANCE_BlueprintEditor.prototype._clog = function (msg, level) {
    level = level || 'info'
    this.consoleLines.push({ msg, level, time: new Date().toLocaleTimeString() })
    this._renderConsole()
  }

  VENGIANCE_BlueprintEditor.prototype._renderConsole = function () {
    this.consoleEl.innerHTML = ''
    this.consoleLines.forEach(l => {
      const d = document.createElement('div')
      d.style.cssText = 'color:' + (l.level === 'error' ? '#ff6666' : l.level === 'warn' ? '#ffaa33' : '#88cc88') + ';'
      d.textContent = '[' + l.time + '] ' + l.msg
      this.consoleEl.appendChild(d)
    })
    this.consoleEl.scrollTop = this.consoleEl.scrollHeight
  }

  // ─── events ─────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._addEvents = function () {
    this.graphArea.addEventListener('mousedown', this._mousedown)
    window.addEventListener('mousemove', this._mousemove)
    window.addEventListener('mouseup', this._mouseup)
    window.addEventListener('keydown', this._keydown)
    this.graphArea.addEventListener('wheel', this._wheel, { passive: false })
  }

  VENGIANCE_BlueprintEditor.prototype._mousedown = function (e) {
    const el = e.target
    if (this.searchOpen) return

    // wiring from pin
    if (el.classList.contains('be-pin')) {
      const nid = el.dataset.node
      const pid = el.dataset.pin
      const dir = el.dataset.dir
      this.connMode = true
      this.wireDrag = { nodeId: nid, pinId: pid, dir: dir, type: el.dataset.type }
      const rect = el.getBoundingClientRect()
      const gRect = this.graphArea.getBoundingClientRect()
      this.wireDrag.x = (rect.left + rect.width / 2 - gRect.left - this.pan.x) / this.zoom
      this.wireDrag.y = (rect.top + rect.height / 2 - gRect.top - this.pan.y) / this.zoom
      this.svg.style.pointerEvents = 'auto'
      e.stopPropagation()
      return
    }

    // node drag
    const nodeEl = el.closest('.be-node')
    if (nodeEl && !el.classList.contains('be-pin')) {
      const nid = nodeEl.dataset.id
      const node = this._getNode(nid)
      if (!node) return
      this.selected = nid
      this.dragging = nid
      const gRect = this.graphArea.getBoundingClientRect()
      this.dragOff.x = (e.clientX - gRect.left - this.pan.x) / this.zoom - node.x
      this.dragOff.y = (e.clientY - gRect.top - this.pan.y) / this.zoom - node.y
      this._focusNode(nid)
      this._render()
      e.stopPropagation()
      return
    }

    // comment resize/drag
    const cEl = el.closest('.be-comment')
    if (cEl) {
      this.dragging = 'comment_' + cEl.dataset.id
      const gRect = this.graphArea.getBoundingClientRect()
      this.dragOff.x = (e.clientX - gRect.left - this.pan.x) / this.zoom
      this.dragOff.y = (e.clientY - gRect.top - this.pan.y) / this.zoom
      e.stopPropagation()
      return
    }

    // deselect
    if (el === this.graphArea || el === this.canvas || el.classList.contains('be-grid')) {
      this.selected = null
      this._render()
    }

    // pan
    if (el === this.graphArea || el === this.canvas || el.classList.contains('be-grid')) {
      this.dragging = 'pan'
      this.dragOff.x = e.clientX - this.pan.x
      this.dragOff.y = e.clientY - this.pan.y
      this.graphArea.style.cursor = 'grabbing'
    }
  }

  VENGIANCE_BlueprintEditor.prototype._mousemove = function (e) {
    const gRect = this.graphArea.getBoundingClientRect()
    const mx = (e.clientX - gRect.left - this.pan.x) / this.zoom
    const my = (e.clientY - gRect.top - this.pan.y) / this.zoom

    if (this.connMode && this.wireDrag) {
      this.wireDrag.mx = mx
      this.wireDrag.my = my
      this._renderWires()
      return
    }

    if (this.dragging && this.dragging !== 'pan') {
      const gRect2 = this.graphArea.getBoundingClientRect()
      const mx2 = (e.clientX - gRect2.left - this.pan.x) / this.zoom
      const my2 = (e.clientY - gRect2.top - this.pan.y) / this.zoom

      if (this.dragging.startsWith('comment_')) {
        const id = this.dragging.replace('comment_', '')
        const c = this.comments.find(x => x.id === id)
        if (c) {
          c.x = mx2 - this.dragOff.x + (this._commentOffX || 0)
          c.y = my2 - this.dragOff.y + (this._commentOffY || 0)
        }
        this._render()
        return
      }

      const node = this._getNode(this.dragging)
      if (node) {
        node.x = mx2 - this.dragOff.x
        node.y = my2 - this.dragOff.y
        this._render()
      }
      return
    }

    if (this.dragging === 'pan') {
      this.pan.x = e.clientX - this.dragOff.x
      this.pan.y = e.clientY - this.dragOff.y
      this._render()
    }
  }

  VENGIANCE_BlueprintEditor.prototype._mouseup = function (e) {
    if (this.connMode && this.wireDrag) {
      this.svg.style.pointerEvents = 'none'
      const el = document.elementFromPoint(e.clientX, e.clientY)
      if (el && el.classList.contains('be-pin') && el.dataset.dir !== this.wireDrag.dir) {
        const src = this.wireDrag
        const tgt = { nodeId: el.dataset.node, pinId: el.dataset.pin, type: el.dataset.type }
        // check compatible types
        if (src.type === 'exec' && tgt.type === 'exec') {
          this._addWire(src, tgt)
        } else if (src.type !== 'exec' && tgt.type !== 'exec' && src.type === tgt.type) {
          this._addWire(src, tgt)
        } else if (src.type !== 'exec' && tgt.type !== 'exec') {
          this._clog('Type mismatch: ' + src.type + ' → ' + tgt.type, 'error')
        } else {
          this._clog('Cannot connect exec to data pin.', 'error')
        }
      }
      this.connMode = false
      this.wireDrag = null
      this._render()
      return
    }

    if (this.dragging) {
      this.dragging = null
      this.graphArea.style.cursor = 'grab'
      this._renderMinimap()
    }
  }

  VENGIANCE_BlueprintEditor.prototype._keydown = function (e) {
    if (this.searchOpen) {
      if (e.key === 'Escape') this._closeSearch()
      return
    }

    if (e.ctrlKey && e.code === 'Space') {
      e.preventDefault()
      this._openSearch()
      return
    }

    if (e.ctrlKey && e.key === 'c' && this.selected) {
      const n = this._getNode(this.selected)
      if (n) this.clipboard = JSON.parse(JSON.stringify(n))
      return
    }
    if (e.ctrlKey && e.key === 'v' && this.clipboard) {
      const n = JSON.parse(JSON.stringify(this.clipboard))
      n.id = uid()
      n.x += 30
      n.y += 30
      this.nodes.push(n)
      this.selected = n.id
      this._render()
      return
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (this.selected) {
        const idx = this.nodes.findIndex(n => n.id === this.selected)
        if (idx >= 0) {
          this._removeNodeWires(this.selected)
          this.nodes.splice(idx, 1)
          this.selected = null
          this._render()
        }
      }
      return
    }
  }

  VENGIANCE_BlueprintEditor.prototype._wheel = function (e) {
    if (e.ctrlKey) {
      e.preventDefault()
      this._setZoom(this.zoom - e.deltaY * 0.001)
    } else {
      this.pan.x -= e.deltaX
      this.pan.y -= e.deltaY
      this._render()
    }
  }

  // ─── node management ────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._getNode = function (id) {
    return this.nodes.find(n => n.id === id)
  }

  VENGIANCE_BlueprintEditor.prototype._addNode = function (type, x, y) {
    const def = NODE_MAP[type]
    if (!def) { this._clog('Unknown node type: ' + type, 'error'); return }
    if (def.comment) {
      const c = { id: uid(), x: x || 100, y: y || 100, w: 240, h: 160, text: 'Comment' }
      this.comments.push(c)
      this._clog('Comment node added.')
      this._render()
      return
    }
    if (def.reroute) {
      this.nodes.push({
        id: uid(), type: 'Reroute', x: x || 100, y: y || 100,
        w: 20, h: 20, color: '#555577', pins: [], reroute: true
      })
      this._clog('Reroute node added.')
      this._render()
      return
    }

    const pins = []
    // exec ins
    def.ins.forEach((label, i) => {
      pins.push({ id: 'in_' + i, label: label, dir: 'in', type: 'exec', x: 0, y: 0 })
    })
    // exec outs
    def.outs.forEach((label, i) => {
      pins.push({ id: 'out_' + i, label: label, dir: 'out', type: 'exec', x: 0, y: 0 })
    })
    // data params
    if (def.params) {
      def.params.forEach((p, i) => {
        pins.push({
          id: p.dir === 'in' ? 'pin_' + i : 'pout_' + i,
          label: p.name,
          dir: p.dir === 'in' ? 'in' : 'out',
          type: p.type,
          x: 0, y: 0
        })
      })
    }

    const w = Math.max(140, pins.length * 18 + 40)
    const h = Math.max(50, pins.length * 20 + 36)

    this.nodes.push({
      id: uid(), type: type, x: x || 100, y: y || 100,
      w: w, h: h, color: def.color,
      pins: pins, z: this.nextZ++
    })
    if (def.variable) this.nodes[this.nodes.length - 1].variable = true
    this._clog('Node "' + type + '" added.')
    this.selected = this.nodes[this.nodes.length - 1].id
    this._render()
  }

  VENGIANCE_BlueprintEditor.prototype._removeNodeWires = function (nid) {
    this.wires = this.wires.filter(w => w.fromNode !== nid && w.toNode !== nid)
  }

  VENGIANCE_BlueprintEditor.prototype._focusNode = function (nid) {
    const n = this._getNode(nid)
    if (n) n.z = this.nextZ++
  }

  // ─── wires ──────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._addWire = function (src, tgt) {
    // avoid duplicates
    const dup = this.wires.find(w =>
      w.fromNode === src.nodeId && w.fromPin === src.pinId &&
      w.toNode === tgt.nodeId && w.toPin === tgt.pinId)
    if (dup) return

    this.wires.push({
      id: uid(),
      fromNode: src.nodeId, fromPin: src.pinId,
      toNode: tgt.nodeId, toPin: tgt.pinId,
      type: src.type
    })
    this._clog('Wire connected.')
    this._render()
  }

  VENGIANCE_BlueprintEditor.prototype._getPinPos = function (nodeId, pinId) {
    const n = this._getNode(nodeId)
    if (!n) return { x: 0, y: 0 }
    if (n.reroute) return { x: n.x + n.w / 2, y: n.y + n.h / 2 }
    const p = n.pins.find(p => p.id === pinId)
    if (!p) return { x: n.x, y: n.y }
    const idx = n.pins.indexOf(p)
    const isIn = p.dir === 'in'
    const px = isIn ? n.x : n.x + n.w
    const pinH = n.h / (n.pins.length + 1)
    const py = n.y + 30 + (idx + 1) * (n.h - 30) / (n.pins.length + 1)
    return { x: px, y: py }
  }

  // ─── auto routing ──────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._autoRouteAll = function () {
    this.wires.forEach(w => {
      const fromPos = this._getPinPos(w.fromNode, w.fromPin)
      const toPos = this._getPinPos(w.toNode, w.toPin)
      w.points = this._calcRoute(fromPos, toPos)
    })
    this._clog('Auto-routed ' + this.wires.length + ' wires.')
  }

  VENGIANCE_BlueprintEditor.prototype._calcRoute = function (from, to) {
    const pad = 30
    const dx = Math.abs(to.x - from.x)
    const dy = Math.abs(to.y - from.y)
    const cx1 = from.x < to.x ? from.x + Math.max(pad, dx * 0.5) : from.x + pad
    const cx2 = from.x < to.x ? to.x - Math.max(pad, dx * 0.5) : to.x - pad
    return [
      { x: from.x, y: from.y },
      { x: cx1, y: from.y },
      { x: cx2, y: to.y },
      { x: to.x, y: to.y }
    ]
  }

  // ─── compile ────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._compile = function () {
    this.errors = {}
    let errCount = 0

    this.nodes.forEach(n => {
      const errs = []
      // check unconnected exec inputs
      n.pins.forEach(p => {
        if (p.dir === 'in' && p.type === 'exec') {
          const hasWire = this.wires.some(w => w.toNode === n.id && w.toPin === p.id)
          if (!hasWire && n.type !== 'EventBeginPlay' && n.type !== 'EventTick' && n.type !== 'EventOnClick' && n.type !== 'EventOnKeyPress') {
            errs.push('Unconnected exec input: ' + p.label)
          }
        }
      })
      if (errs.length) {
        this.errors[n.id] = errs
        errCount += errs.length
      }
    })

    // orphan wires
    this.wires.forEach(w => {
      if (!this._getNode(w.fromNode) || !this._getNode(w.toNode)) {
        this._clog('Orphan wire: ' + w.id, 'warn')
      }
    })

    if (errCount === 0) {
      this._clog('✓ Compilation successful — no errors.')
    } else {
      this._clog('✗ Compilation finished with ' + errCount + ' error(s).', 'error')
    }
    this._render()
  }

  // ─── compile to JS (executable blueprint) ──────────────────
  VENGIANCE_BlueprintEditor.prototype.compileToJS = function () {
    this.errors = {}
    let errCount = 0

    // Validate unconnected exec inputs
    this.nodes.forEach(n => {
      const errs = []
      n.pins.forEach(p => {
        if (p.dir === 'in' && p.type === 'exec') {
          const hasWire = this.wires.some(w => w.toNode === n.id && w.toPin === p.id)
          if (!hasWire && n.type !== 'EventBeginPlay' && n.type !== 'EventTick' && n.type !== 'EventOnClick' && n.type !== 'EventOnKeyPress') {
            errs.push('Unconnected exec input: ' + p.label)
          }
        }
      })
      if (errs.length) {
        this.errors[n.id] = errs
        errCount += errs.length
      }
    })

    // Find event nodes as entry points
    const events = this.nodes.filter(n =>
      n.type === 'EventBeginPlay' || n.type === 'EventTick' ||
      n.type === 'EventOnClick' || n.type === 'EventOnKeyPress'
    )
    if (events.length === 0) {
      return { error: 'No event node found. Add an EventBeginPlay node to start execution.' }
    }

    // Build wire maps
    const execOut = {}
    const execIn = {}
    const dataTo = {}
    this.wires.forEach(w => {
      if (w.type === 'exec') {
        ;(execOut[w.fromNode] = execOut[w.fromNode] || []).push({ toNode: w.toNode, toPin: w.toPin })
        ;(execIn[w.toNode] = execIn[w.toNode] || []).push({ fromNode: w.fromNode, fromPin: w.fromPin })
      } else {
        dataTo[w.toNode + ':' + w.toPin] = { fromNode: w.fromNode, fromPin: w.fromPin }
      }
    })

    const nodeMap = {}
    this.nodes.forEach(n => { nodeMap[n.id] = n })
    const defMap = {}
    NODE_DEFS.forEach(d => { defMap[d.type] = d })

    let varIdx = 0
    const varCache = {}

    function varName (pinKey) {
      if (!varCache[pinKey]) varCache[pinKey] = '_b' + (varIdx++)
      return varCache[pinKey]
    }

    // Resolve a data pin's value — returns JS expression string
    const self = this
    function resolvePin (nodeId, pinId) {
      const wire = dataTo[nodeId + ':' + pinId]
      if (!wire) {
        const n = nodeMap[nodeId]
        if (!n) return 'null'
        const p = n.pins.find(x => x.id === pinId)
        if (!p) return 'null'
        switch (p.type) {
          case 'float': case 'int': return '0'
          case 'bool': return 'false'
          case 'string': return '""'
          case 'Vector3': return '[0,0,0]'
          case 'Color': return '[1,1,1]'
          case 'object': return '""'
          default: return 'null'
        }
      }
      const src = nodeMap[wire.fromNode]
      if (!src) return 'null'
      return genValueNode(src, wire.fromPin)
    }

    function genValueNode (node, pinId) {
      const key = node.id + '|' + pinId
      if (varCache[key]) return varCache[key]

      const outVar = varName(key)
      varCache[key] = outVar

      switch (node.type) {
        // ── Math: Float ──
        case 'Float Add': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') + (' + b + ');')
          return outVar
        }
        case 'Float Subtract': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') - (' + b + ');')
          return outVar
        }
        case 'Float Multiply': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') * (' + b + ');')
          return outVar
        }
        case 'Float Divide': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') / (' + b + ');')
          return outVar
        }
        // ── Math: Int ──
        case 'Integer Add': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') + (' + b + ') | 0;')
          return outVar
        }
        case 'Integer Subtract': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') - (' + b + ') | 0;')
          return outVar
        }
        case 'Integer Multiply': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') * (' + b + ') | 0;')
          return outVar
        }
        case 'Integer Divide': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') / (' + b + ');')
          return outVar
        }
        // ── Boolean ──
        case 'Boolean AND': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = !!(' + a + ') && !!(' + b + ');')
          return outVar
        }
        case 'Boolean OR': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = !!(' + a + ') || !!(' + b + ');')
          return outVar
        }
        case 'Boolean NOT': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'Value').id)
          lines.push('  var ' + outVar + ' = !(' + a + ');')
          return outVar
        }
        // ── Comparison ──
        case 'Equal': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') === (' + b + ');')
          return outVar
        }
        case 'Not Equal': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') !== (' + b + ');')
          return outVar
        }
        case 'Greater Than': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') > (' + b + ');')
          return outVar
        }
        case 'Less Than': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') < (' + b + ');')
          return outVar
        }
        case 'Greater Equal': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') >= (' + b + ');')
          return outVar
        }
        case 'Less Equal': {
          const a = resolvePin(node.id, node.pins.find(p => p.label === 'A').id)
          const b = resolvePin(node.id, node.pins.find(p => p.label === 'B').id)
          lines.push('  var ' + outVar + ' = (' + a + ') <= (' + b + ');')
          return outVar
        }
        // ── Get Actor Location / Rotation ──
        case 'Get Actor Location': {
          const target = resolvePin(node.id, node.pins.find(p => p.label === 'Target').id)
          const outLoc = node.pins.find(p => p.label === 'Location')
          lines.push('  var ' + outVar + ' = window.VENGIANCE.blueprintAPI.getPosition(' + target + ');')
          return outVar
        }
        case 'Get Actor Rotation': {
          const target = resolvePin(node.id, node.pins.find(p => p.label === 'Target').id)
          lines.push('  var ' + outVar + ' = window.VENGIANCE.blueprintAPI.getRotation(' + target + ');')
          return outVar
        }
        default: {
          // Unknown data source — return 0
          lines.push('  var ' + outVar + ' = 0;')
          return outVar
        }
      }
    }

    // Node-to-JS compiler dispatch
    function compileNode (node) {
      const target = resolvePin(node.id, node.pins.find(p => p.label === 'Target') ? node.pins.find(p => p.label === 'Target').id : '')
      switch (node.type) {
        case 'EventBeginPlay':
        case 'EventTick':
        case 'EventOnClick':
        case 'EventOnKeyPress':
          return '' // events just trigger flow
        case 'Set Actor Location': {
          const loc = resolvePin(node.id, node.pins.find(p => p.label === 'Location').id)
          return '  window.VENGIANCE.blueprintAPI.setPosition(' + target + ', ' + loc + '[0], ' + loc + '[1], ' + loc + '[2]);'
        }
        case 'Set Actor Rotation': {
          const rot = resolvePin(node.id, node.pins.find(p => p.label === 'Rotation').id)
          return '  window.VENGIANCE.blueprintAPI.setRotation(' + target + ', ' + rot + '[0], ' + rot + '[1], ' + rot + '[2]);'
        }
        case 'Set Actor Scale': {
          const scale = resolvePin(node.id, node.pins.find(p => p.label === 'Scale').id)
          return '  window.VENGIANCE.blueprintAPI.setScale(' + target + ', ' + scale + '[0], ' + scale + '[1], ' + scale + '[2]);'
        }
        case 'Set Actor Color': {
          const color = resolvePin(node.id, node.pins.find(p => p.label === 'Color').id)
          return '  window.VENGIANCE.blueprintAPI.setColor(' + target + ', ' + color + '[0], ' + color + '[1], ' + color + '[2]);'
        }
        case 'Set Actor Visibility': {
          const vis = resolvePin(node.id, node.pins.find(p => p.label === 'Visible').id)
          return '  window.VENGIANCE.blueprintAPI.setVisible(' + target + ', ' + vis + ');'
        }
        case 'Destroy Actor':
          return '  window.VENGIANCE.blueprintAPI.removeObject(' + target + ');'
        case 'Print String': {
          const str = resolvePin(node.id, node.pins.find(p => p.label === 'In String').id)
          return '  window.VENGIANCE.blueprintAPI.log(' + str + ');'
        }
        case 'Branch': {
          const cond = resolvePin(node.id, node.pins.find(p => p.label === 'Condition').id)
          return '  if (!(' + cond + ')) { blueprintAPI.log("Branch: condition false"); }'
        }
        // Flow nodes — pass-through for now (exec flow handled by traversal)
        case 'Sequence':
        case 'Delay':
        case 'Gate':
        case 'For Loop':
        case 'While Loop':
        case 'FlipFlop':
        case 'Select':
        case 'Switch on Int':
        case 'Switch on String':
        case 'Get Variable':
        case 'Set Variable':
        case 'Create Object':
        case 'Destroy Object':
        case 'Cast To':
        case 'Spawn Actor':
        case 'Comment':
        case 'Reroute':
          return '  // ' + node.type + ' (passthrough)'
        default:
          return '  // ' + node.type + ' (unhandled)'
      }
    }

    // Topological traversal from event nodes
    const visited = new Set()
    const lines = []
    const traversal = []

    function traverse (nodeId) {
      if (visited.has(nodeId)) return
      visited.add(nodeId)
      const node = nodeMap[nodeId]
      if (!node) return
      traversal.push(node)
      const outs = execOut[nodeId] || []
      outs.forEach(w => traverse(w.toNode))
    }

    events.forEach(e => traverse(e.id))

    // Generate code
    traversal.forEach(node => {
      const code = compileNode(node)
      if (code) lines.push(code)
    })

    if (lines.length === 0) {
      return { error: 'No executable nodes found. Connect nodes to an event node.' }
    }

    return { body: lines.join('\\n'), error: null }
  }

  // ─── execute blueprint ─────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._executeBlueprint = function () {
    const eventBus = window.VENGIANCE.EventBus
    eventBus.emit('blueprint:execStart', { graph: { nodes: this.nodes.length, wires: this.wires.length } })

    const t0 = performance.now()
    const result = this.compileToJS()

    if (result.error) {
      this._clog('Execution error: ' + result.error, 'error')
      eventBus.emit('blueprint:log', { message: result.error, type: 'error' })
      eventBus.emit('blueprint:execEnd', { graph: { nodes: this.nodes.length, wires: this.wires.length }, duration: performance.now() - t0 })
      return
    }

    try {
      const fn = new Function('blueprintAPI', result.body)
      fn(window.VENGIANCE.blueprintAPI)
      this._clog('✓ Blueprint executed successfully (' + this.nodes.length + ' nodes, ' + this.wires.length + ' wires).', 'success')
      eventBus.emit('blueprint:log', { message: 'Blueprint executed successfully (' + this.nodes.length + ' nodes, ' + this.wires.length + ' wires).', type: 'success' })
    } catch (e) {
      this._clog('Execution error: ' + e.message, 'error')
      eventBus.emit('blueprint:log', { message: 'Execution error: ' + e.message, type: 'error' })
    }

    eventBus.emit('blueprint:execEnd', { graph: { nodes: this.nodes.length, wires: this.wires.length }, duration: performance.now() - t0 })
  }

  // ─── zoom ───────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._setZoom = function (z) {
    this.zoom = clamp(z, 0.2, 3)
    const lbl = document.getElementById('be-zoom-label')
    if (lbl) lbl.textContent = Math.round(this.zoom * 100) + '%'
    this._render()
  }

  // ─── render ─────────────────────────────────────────────────
  VENGIANCE_BlueprintEditor.prototype._render = function () {
    this._renderNodes()
    this._renderWires()
    this._renderMinimap()
  }

  VENGIANCE_BlueprintEditor.prototype._renderNodes = function () {
    this.canvas.innerHTML = ''
    const z = this.zoom
    const px = this.pan.x
    const py = this.pan.y
    this.canvas.style.transform = 'translate(' + px + 'px,' + py + 'px) scale(' + z + ')'
    this.canvas.style.transformOrigin = '0 0'

    // comments (behind nodes)
    this.comments.forEach(c => {
      const el = document.createElement('div')
      el.className = 'be-comment'
      el.dataset.id = c.id
      el.style.cssText = \`position:absolute;left:\${c.x}px;top:\${c.y}px;width:\${c.w}px;height:\${c.h}px;background:\${COLORS.commentBg};border:2px solid \${COLORS.commentBorder};border-radius:8px;cursor:move;z-index:0;\`
      const text = document.createElement('div')
      text.contentEditable = true
      text.textContent = c.text || 'Comment'
      text.style.cssText = 'padding:8px;font-size:13px;color:#ddd;outline:none;width:100%;height:100%;box-sizing:border-box;overflow:hidden;'
      el.appendChild(text)
      // resize handle
      const rh = document.createElement('div')
      rh.style.cssText = 'position:absolute;bottom:0;right:0;width:12px;height:12px;cursor:nwse-resize;background:rgba(255,220,80,0.3);border-radius:0 0 6px 0;'
      rh.onmousedown = (e) => {
        e.stopPropagation()
        const startX = e.clientX, startY = e.clientY
        const startW = c.w, startH = c.h
        const onMove = (ev) => {
          c.w = Math.max(80, startW + (ev.clientX - startX) / this.zoom)
          c.h = Math.max(40, startH + (ev.clientY - startY) / this.zoom)
          this._render()
        }
        const onUp = () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
        window.addEventListener('mousemove', onMove)
        window.addEventListener('mouseup', onUp)
      }
      el.appendChild(rh)
      this.canvas.appendChild(el)
    })

    // nodes sorted by z
    const sorted = [...this.nodes].sort((a, b) => a.z - b.z)
    sorted.forEach(n => {
      if (n.reroute) {
        const el = document.createElement('div')
        el.className = 'be-node'
        el.dataset.id = n.id
        const border = this.selected === n.id ? '2px solid ' + COLORS.selected : '1px solid ' + COLORS.nodeBorder
        el.style.cssText = \`position:absolute;left:\${n.x}px;top:\${n.y}px;width:\${n.w}px;height:\${n.h}px;background:#2a2a4a;border:\${border};border-radius:50%;cursor:pointer;z-index:\${n.z || 1};display:flex;align-items:center;justify-content:center;font-size:9px;color:#aaa;\`
        el.textContent = '•'
        this.canvas.appendChild(el)
        return
      }

      const el = document.createElement('div')
      el.className = 'be-node'
      el.dataset.id = n.id
      const border = this.selected === n.id ? '2px solid ' + COLORS.selected : '1px solid ' + COLORS.nodeBorder
      const errs = this.errors[n.id]
      const errBorder = errs ? '2px solid ' + COLORS.error : ''
      el.style.cssText = \`position:absolute;left:\${n.x}px;top:\${n.y}px;width:\${n.w}px;background:\${COLORS.nodeBg};border:\${errBorder || border};border-radius:6px;cursor:move;z-index:\${n.z || 1};overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.4);\`

      // header
      const hdr = document.createElement('div')
      hdr.style.cssText = \`background:\${n.color};padding:4px 8px;font-size:11px;font-weight:600;color:#fff;display:flex;justify-content:space-between;\`
      hdr.innerHTML = \`<span>\${n.type}</span>\`
      if (errs) {
        const errBadge = document.createElement('span')
        errBadge.textContent = '⚠'
        errBadge.title = errs.join('; ')
        errBadge.style.cssText = 'color:#ff6666;cursor:help;'
        hdr.appendChild(errBadge)
      }
      el.appendChild(hdr)

      // pins
      const body = document.createElement('div')
      body.style.cssText = 'padding:2px 0;'
      n.pins.forEach(p => {
        const row = document.createElement('div')
        row.style.cssText = \`display:flex;align-items:center;padding:2px 6px;font-size:10px;color:#bbb;\${p.dir === 'out' ? 'justify-content:flex-end;' : ''}\`
        const pin = document.createElement('span')
        pin.className = 'be-pin'
        pin.dataset.node = n.id
        pin.dataset.pin = p.id
        pin.dataset.dir = p.dir
        pin.dataset.type = p.type
        const pc = pinColor(p.type)
        const isData = p.type !== 'exec'
        const size = p.type === 'exec' ? 8 : 6
        pin.style.cssText = \`display:inline-block;width:\${size}px;height:\${size}px;background:\${pc};border-radius:\${p.type === 'exec' ? '2px' : '50%'};border:1px solid rgba(255,255,255,0.2);cursor:crosshair;flex-shrink:0;\${p.dir === 'in' ? 'margin-right:6px;' : 'margin-left:6px;order:1;'}\`
        pin.title = p.label + ' (' + p.type + ')'

        const label = document.createElement('span')
        label.textContent = p.label
        label.style.cssText = \`font-size:10px;color:#aaa;\${p.dir === 'out' ? 'order:0;' : ''}\`

        if (p.dir === 'in') { row.appendChild(pin); row.appendChild(label) }
        else { row.appendChild(label); row.appendChild(pin) }
        body.appendChild(row)
      })

      el.appendChild(body)

      // error tooltip
      if (errs) {
        const et = document.createElement('div')
        et.style.cssText = \`background:\${COLORS.errorBg};color:#ff8888;padding:3px 8px;font-size:9px;border-top:1px solid \${COLORS.error};\`
        et.textContent = errs.join('; ')
        el.appendChild(et)
      }

      this.canvas.appendChild(el)
    })
  }

  VENGIANCE_BlueprintEditor.prototype._renderWires = function () {
    this.wiresGroup.innerHTML = ''
    const ns = 'http://www.w3.org/2000/svg'

    this.wires.forEach(w => {
      const fromPos = this._getPinPos(w.fromNode, w.fromPin)
      const toPos = this._getPinPos(w.toNode, w.toPin)
      const pts = w.points || this._calcRoute(fromPos, toPos)

      let d
      if (pts.length === 4) {
        d = \`M \${pts[0].x} \${pts[0].y} C \${pts[1].x} \${pts[1].y}, \${pts[2].x} \${pts[2].y}, \${pts[3].x} \${pts[3].y}\`
      } else {
        d = \`M \${fromPos.x} \${fromPos.y} C \${fromPos.x + 60} \${fromPos.y}, \${toPos.x - 60} \${toPos.y}, \${toPos.x} \${toPos.y}\`
      }

      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', d)
      const color = pinColor(w.type) || COLORS.wireExec
      path.setAttribute('stroke', color)
      path.setAttribute('stroke-width', '2')
      path.setAttribute('fill', 'none')
      path.setAttribute('opacity', '0.85')
      if (w.type === 'exec') {
        path.setAttribute('stroke-dasharray', '')
      } else {
        path.setAttribute('stroke-dasharray', '4,3')
      }
      // thicker invisible hit area
      const hit = document.createElementNS(ns, 'path')
      hit.setAttribute('d', d)
      hit.setAttribute('stroke', 'transparent')
      hit.setAttribute('stroke-width', '12')
      hit.setAttribute('fill', 'none')
      hit.style.cursor = 'pointer'
      hit.onclick = (e) => {
        e.stopPropagation()
        if (confirm('Delete this wire?')) {
          this.wires = this.wires.filter(x => x.id !== w.id)
          this._render()
        }
      }
      this.wiresGroup.appendChild(hit)
      this.wiresGroup.appendChild(path)
    })

    // dragging preview
    if (this.connMode && this.wireDrag) {
      const fromPos = this._getPinPos(this.wireDrag.nodeId, this.wireDrag.pinId)
      const toX = this.wireDrag.mx || fromPos.x + 60
      const toY = this.wireDrag.my || fromPos.y
      const d = \`M \${fromPos.x} \${fromPos.y} C \${fromPos.x + 60} \${fromPos.y}, \${toX - 60} \${toY}, \${toX} \${toY}\`
      const path = document.createElementNS(ns, 'path')
      path.setAttribute('d', d)
      path.setAttribute('stroke', 'rgba(255,255,255,0.4)')
      path.setAttribute('stroke-width', '2')
      path.setAttribute('fill', 'none')
      path.setAttribute('stroke-dasharray', '6,4')
      this.wiresGroup.appendChild(path)
    }
  }

  VENGIANCE_BlueprintEditor.prototype._renderMinimap = function () {
    const c = this.mmCanvas
    if (!c) return
    const ctx = c.getContext('2d')
    ctx.clearRect(0, 0, 180, 120)

    if (!this.minimapVisible) {
      ctx.fillStyle = '#0a0a1a'
      ctx.fillRect(0, 0, 180, 120)
      return
    }

    const allNodes = [...this.nodes, ...this.comments.map(c => ({ x: c.x, y: c.y, w: c.w, h: c.h }))]
    if (allNodes.length === 0) {
      ctx.fillStyle = '#0a0a1a'
      ctx.fillRect(0, 0, 180, 120)
      return
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    allNodes.forEach(n => {
      minX = Math.min(minX, n.x)
      minY = Math.min(minY, n.y)
      maxX = Math.max(maxX, n.x + (n.w || 140) + 100)
      maxY = Math.max(maxY, n.y + (n.h || 50) + 100)
    })
    if (maxX - minX < 400) { const cx2 = (minX + maxX) / 2; minX = cx2 - 200; maxX = cx2 + 200 }
    if (maxY - minY < 300) { const cy2 = (minY + maxY) / 2; minY = cy2 - 150; maxY = cy2 + 150 }

    this._mmBounds = { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
    const sx = 170 / (maxX - minX), sy = 110 / (maxY - minY)
    const sc = Math.min(sx, sy)

    ctx.fillStyle = '#0a0a1a'
    ctx.fillRect(0, 0, 180, 120)

    // viewport
    const vx = (-this.pan.x - minX) * sc + 5
    const vy = (-this.pan.y - minY) * sc + 5
    const vw = (this.graphArea.clientWidth / this.zoom) * sc
    const vh = (this.graphArea.clientHeight / this.zoom) * sc
    ctx.strokeStyle = 'rgba(255,204,0,0.5)'
    ctx.lineWidth = 1
    ctx.strokeRect(vx, vy, vw, vh)

    // nodes
    this.nodes.forEach(n => {
      ctx.fillStyle = n.color || '#555'
      ctx.fillRect((n.x - minX) * sc + 5, (n.y - minY) * sc + 5, Math.max(3, n.w * sc), Math.max(3, n.h * sc))
    })
    // comments
    this.comments.forEach(c => {
      ctx.strokeStyle = 'rgba(255,220,80,0.4)'
      ctx.lineWidth = 1
      ctx.strokeRect((c.x - minX) * sc + 5, (c.y - minY) * sc + 5, Math.max(3, c.w * sc), Math.max(3, c.h * sc))
    })
  }

  // ─── expose ─────────────────────────────────────────────────
  global.VENGIANCE_BlueprintEditor = VENGIANCE_BlueprintEditor

})(typeof window !== 'undefined' ? window : globalThis)
`;
}

export { generateBlueprintEditorJS };
export function generateJS() { return generateBlueprintEditorJS(); }
