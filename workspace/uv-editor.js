// Uv Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateUVEditorJS() {
  return `
/* VENGIANCE UV Editor — Professional UV Unwrapping Panel
 * v1.0 — Pure Vanilla JS, Dark Theme, Canvas-Based
 * Exposes: window.VENGIANCE_UVEditor
 */

;(function () {
  const DEG = Math.PI / 180
  const TAU = Math.PI * 2

  /* ─── helpers ─── */
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)) }
  function lerp(a, b, t) { return a + (b - a) * t }
  function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay) }
  function angle(ax, ay, bx, by) { return Math.atan2(by - ay, bx - ax) }

  /* ─── hash color from string ─── */
  function hashColor(seed, i) {
    let h = 0
    const s = seed + '|' + i
    for (let c of s) h = ((h << 5) - h) + c.charCodeAt(0) | 0
    const r = ((h & 0xff) + 80) % 220 + 20
    const g = ((h >> 4 & 0xff) + 80) % 220 + 20
    const b = ((h >> 8 & 0xff) + 80) % 220 + 20
    return \`rgb(\${r},\${g},\${b})\`
  }

  /* ─── default test mesh (quad-based UV islands) ─── */
  function defaultMesh () {
    const islands = []
    const colors = ['#e06c75','#61afef','#98c379','#d19a66','#c678dd','#56b6c2']
    for (let i = 0; i < 6; i++) {
      const ox = 0.05 + Math.random() * 0.7
      const oy = 0.05 + Math.random() * 0.7
      const size = 0.06 + Math.random() * 0.12
      const verts = []
      const tris = []
      const segs = []
      const cx = ox + size / 2, cy = oy + size / 2
      const sides = 4 + Math.floor(Math.random() * 3) // 4-6 sides
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * TAU - Math.PI / 2
        const r = size / 2 * (0.7 + Math.random() * 0.3)
        verts.push({ x: cx + Math.cos(a) * r, y: cy + Math.sin(a) * r })
      }
      for (let s = 1; s < sides - 1; s++) {
        tris.push([0, s, s + 1])
      }
      for (let s = 0; s < sides; s++) {
        segs.push([s, (s + 1) % sides])
      }
      islands.push({
        id: 'island_' + i,
        color: colors[i % colors.length],
        verts, tris, segs, cx, cy
      })
    }
    return islands
  }

  /* ─── main class ─── */
  class VENGIANCE_UVEditor {
    constructor () {
      this._container = null
      this._canvas = null
      this._ctx = null
      this._w = 800
      this._h = 600
      this._dpr = 1

      /* view transform */
      this._panX = 40
      this._panY = 40
      this._zoom = 1
      this._minZoom = 0.05
      this._maxZoom = 64

      /* data */
      this._mesh = null
      this._islands = []
      this._selectedVerts = new Set()
      this._selectedEdges = new Set()
      this._selectedIslands = new Set()
      this._hoveredVertex = null
      this._hoveredEdge = null

      /* cursor */
      this._uvCursor = { u: 0, v: 0 }

      /* tool state */
      this._activeTool = 'select'
      this._tools = ['select','move','rotate','scale','relax','pinch','stitch']
      this._isDragging = false
      this._dragStart = { x: 0, y: 0 }
      this._dragState = null
      this._selectionMode = 'point' // point | box | lasso

      /* transform state */
      this._transformMode = null // 'translate' | 'rotate' | 'scale'
      this._transformCenter = { x: 0, y: 0 }
      this._angleSnap = 15
      this._rotating = false
      this._scaling = false
      this._scaleCenter = { x: 0, y: 0 }

      /* snapping */
      this._snapToGrid = false
      this._snapToPixel = false
      this._snapIncrement = 0.1
      const incOpts = [0.001,0.005,0.01,0.025,0.05,0.1,0.25]

      /* mirror */
      this._mirrorU = false
      this._mirrorV = false

      /* pack */
      this._packPadding = 0.02

      /* display toggles */
      this._showChecker = false
      this._showGrid = true
      this._showPixelGrid = false

      /* lasso */
      this._lassoPoints = []

      /* relax */
      this._relaxIterations = 10

      /* toolbars */
      this._toolbarEl = null
      this._statusEl = null
      this._optionsEl = null

      /* export */
      this._exportFormat = 'svg'

      /* bind */
      this._onMouseDown = this._onMouseDown.bind(this)
      this._onMouseMove = this._onMouseMove.bind(this)
      this._onMouseUp = this._onMouseUp.bind(this)
      this._onWheel = this._onWheel.bind(this)
      this._onKeyDown = this._onKeyDown.bind(this)
      this._onResize = this._onResize.bind(this)
    }

    /* ─── public init ─── */
    init (container) {
      if (typeof container === 'string') container = document.querySelector(container)
      if (!container) throw new Error('VENGIANCE_UVEditor: container not found')
      this._container = container
      container.style.position = 'relative'
      container.style.overflow = 'hidden'
      container.style.background = '#1e1e1e'
      container.style.color = '#d4d4d4'
      container.style.fontFamily = "'Segoe UI','Helvetica Neue',Arial,sans-serif"
      container.style.fontSize = '13px'

      this._dpr = window.devicePixelRatio || 1
      const rect = container.getBoundingClientRect()
      this._w = rect.width || 800
      this._h = rect.height || 600

      /* build UI */
      this._buildUI()

      /* canvas */
      this._canvas = document.createElement('canvas')
      this._canvas.style.display = 'block'
      this._canvas.style.width = '100%'
      this._canvas.style.height = '100%'
      this._canvas.width = this._w * this._dpr
      this._canvas.height = this._h * this._dpr
      this._ctx = this._canvas.getContext('2d')
      this._viewport.appendChild(this._canvas)

      /* events */
      this._canvas.addEventListener('mousedown', this._onMouseDown)
      this._canvas.addEventListener('mousemove', this._onMouseMove)
      this._canvas.addEventListener('mouseup', this._onMouseUp)
      this._canvas.addEventListener('wheel', this._onWheel, { passive: false })
      this._canvas.addEventListener('contextmenu', e => e.preventDefault())
      window.addEventListener('keydown', this._onKeyDown)
      window.addEventListener('resize', this._onResize)

      /* init mesh */
      this._mesh = defaultMesh()
      this._islands = this._mesh

      this._render()
    }

    /* ─── build UI ─── */
    _buildUI () {
      const c = this._container
      /* top toolbar */
      const tb = document.createElement('div')
      tb.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;padding:6px 8px;background:#252526;border-bottom:1px solid #333;align-items:center;user-select:none'
      this._toolbarEl = tb

      /* tool buttons */
      const toolIcons = { select:'⬚','move':'✥','rotate':'⟲','scale':'⇔','relax':'♨','pinch':'⊘','stitch':'⨥' }
      this._tools.forEach(t => {
        const btn = document.createElement('button')
        btn.textContent = toolIcons[t] || t[0].toUpperCase()
        btn.title = t.charAt(0).toUpperCase() + t.slice(1) + ' (W)'
        btn.dataset.tool = t
        btn.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:4px 10px;border-radius:3px;cursor:pointer;font-size:14px'
        if (t === this._activeTool) btn.style.background = '#264f78'
        btn.addEventListener('click', () => this._setTool(t))
        tb.appendChild(btn)
      })

      /* separator */
      tb.appendChild(document.createTextNode(' '))

      /* selection mode */
      const selModes = ['point','box','lasso']
      selModes.forEach(m => {
        const btn = document.createElement('button')
        btn.textContent = m === 'point' ? '⛶ Pt' : m === 'box' ? '▭ Box' : '✎ Lasso'
        btn.title = m + ' select'
        btn.dataset.selmode = m
        btn.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
        if (m === this._selectionMode) btn.style.background = '#264f78'
        btn.addEventListener('click', () => { this._selectionMode = m; this._updateToolbar() })
        tb.appendChild(btn)
      })

      /* separator */
      const sep = () => { const s = document.createElement('span'); s.textContent = '│'; s.style.cssText = 'color:#555;margin:0 4px'; tb.appendChild(s) }
      sep()

      /* snap toggle */
      const snapGridBtn = document.createElement('button')
      snapGridBtn.textContent = '⧉ Grid'
      snapGridBtn.title = 'Snap to grid (Shift+G)'
      snapGridBtn.style.cssText = 'background:#333;border:1px solid #555;color:#aaa;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      if (this._snapToGrid) snapGridBtn.style.background = '#264f78'
      snapGridBtn.addEventListener('click', () => { this._snapToGrid = !this._snapToGrid; this._updateToolbar(); this._render() })
      tb.appendChild(snapGridBtn)

      const snapPxBtn = document.createElement('button')
      snapPxBtn.textContent = '◻ Pixel'
      snapPxBtn.title = 'Snap to pixel (Shift+P)'
      snapPxBtn.style.cssText = 'background:#333;border:1px solid #555;color:#aaa;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      if (this._snapToPixel) snapPxBtn.style.background = '#264f78'
      snapPxBtn.addEventListener('click', () => { this._snapToPixel = !this._snapToPixel; this._updateToolbar(); this._render() })
      tb.appendChild(snapPxBtn)

      /* snap increment dropdown */
      const snapLabel = document.createElement('span')
      snapLabel.textContent = 'Snap:'
      snapLabel.style.cssText = 'color:#888;margin:0 4px;font-size:11px'
      tb.appendChild(snapLabel)
      const snapSel = document.createElement('select')
      const incOpts = [0.001,0.005,0.01,0.025,0.05,0.1,0.25]
      incOpts.forEach(v => {
        const opt = document.createElement('option')
        opt.value = v
        opt.textContent = v
        if (v === this._snapIncrement) opt.selected = true
        snapSel.appendChild(opt)
      })
      snapSel.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:2px 4px;border-radius:2px;font-size:11px'
      snapSel.addEventListener('change', () => { this._snapIncrement = parseFloat(snapSel.value) })
      tb.appendChild(snapSel)

      sep()

      /* mirror buttons */
      const mirU = document.createElement('button')
      mirU.textContent = 'Mirror U'
      mirU.style.cssText = 'background:#333;border:1px solid #555;color:#aaa;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      if (this._mirrorU) mirU.style.background = '#264f78'
      mirU.addEventListener('click', () => { this._mirrorU = !this._mirrorU; this._applyMirror(); this._updateToolbar() })
      tb.appendChild(mirU)

      const mirV = document.createElement('button')
      mirV.textContent = 'Mirror V'
      mirV.style.cssText = 'background:#333;border:1px solid #555;color:#aaa;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      if (this._mirrorV) mirV.style.background = '#264f78'
      mirV.addEventListener('click', () => { this._mirrorV = !this._mirrorV; this._applyMirror(); this._updateToolbar() })
      tb.appendChild(mirV)

      sep()

      /* unwrap dropdown */
      const uwLabel = document.createElement('span')
      uwLabel.textContent = 'Unwrap:'
      uwLabel.style.cssText = 'color:#888;margin:0 4px;font-size:11px'
      tb.appendChild(uwLabel)
      const uwSel = document.createElement('select')
      const uwMethods = ['Angle-Based','Smart UV Project','Lightmap Pack','Follow Active Quads','Cylinder Projection','Sphere Projection','Cube Projection']
      uwMethods.forEach(m => {
        const opt = document.createElement('option')
        opt.value = m
        opt.textContent = m
        uwSel.appendChild(opt)
      })
      uwSel.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:2px 4px;border-radius:2px;font-size:11px'
      uwSel.addEventListener('change', () => { this._unwrap(uwSel.value) })
      tb.appendChild(uwSel)

      const uwBtn = document.createElement('button')
      uwBtn.textContent = '▶ Apply'
      uwBtn.style.cssText = 'background:#0e639c;border:none;color:#fff;padding:4px 10px;border-radius:3px;cursor:pointer;font-size:11px;margin-left:4px'
      uwBtn.addEventListener('click', () => this._unwrap(uwSel.value))
      tb.appendChild(uwBtn)

      sep()

      /* pack islands */
      const pkBtn = document.createElement('button')
      pkBtn.textContent = 'Pack Islands'
      pkBtn.style.cssText = 'background:#0e639c;border:none;color:#fff;padding:4px 10px;border-radius:3px;cursor:pointer;font-size:11px'
      pkBtn.addEventListener('click', () => this._packIslands())
      tb.appendChild(pkBtn)

      /* padding slider */
      const padLabel = document.createElement('span')
      padLabel.textContent = 'Pad:'
      padLabel.style.cssText = 'color:#888;margin:0 4px;font-size:11px'
      tb.appendChild(padLabel)
      const padSlider = document.createElement('input')
      padSlider.type = 'range'
      padSlider.min = 0
      padSlider.max = 0.1
      padSlider.step = 0.001
      padSlider.value = this._packPadding
      padSlider.style.cssText = 'width:60px;vertical-align:middle'
      padSlider.addEventListener('input', () => { this._packPadding = parseFloat(padSlider.value) })
      tb.appendChild(padSlider)

      sep()

      /* avg island scale */
      const avgBtn = document.createElement('button')
      avgBtn.textContent = 'Avg Scale'
      avgBtn.title = 'Average Island Scale'
      avgBtn.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      avgBtn.addEventListener('click', () => this._averageScale())
      tb.appendChild(avgBtn)

      /* minimize stretch */
      const minBtn = document.createElement('button')
      minBtn.textContent = 'Min Stretch'
      minBtn.title = 'Minimize Stretch'
      minBtn.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      minBtn.addEventListener('click', () => this._minimizeStretch())
      tb.appendChild(minBtn)

      sep()

      /* checker */
      const chkBtn = document.createElement('button')
      chkBtn.textContent = '☐ Checker'
      chkBtn.title = 'Toggle checker texture'
      chkBtn.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:4px 8px;border-radius:3px;cursor:pointer;font-size:11px'
      chkBtn.addEventListener('click', () => { this._showChecker = !this._showChecker; this._render() })
      tb.appendChild(chkBtn)

      /* export dropdown */
      const expLabel = document.createElement('span')
      expLabel.textContent = 'Export:'
      expLabel.style.cssText = 'color:#888;margin:0 4px;font-size:11px'
      tb.appendChild(expLabel)
      const expSel = document.createElement('select')
      ;['svg','png'].forEach(f => {
        const opt = document.createElement('option')
        opt.value = f
        opt.textContent = f.toUpperCase()
        expSel.appendChild(opt)
      })
      expSel.style.cssText = 'background:#333;border:1px solid #555;color:#ccc;padding:2px 4px;border-radius:2px;font-size:11px'
      tb.appendChild(expSel)
      const expBtn = document.createElement('button')
      expBtn.textContent = 'Export'
      expBtn.style.cssText = 'background:#0e639c;border:none;color:#fff;padding:4px 10px;border-radius:3px;cursor:pointer;font-size:11px;margin-left:4px'
      expBtn.addEventListener('click', () => this._exportUV(expSel.value))
      tb.appendChild(expBtn)

      c.appendChild(tb)

      /* viewport wrapper */
      const vp = document.createElement('div')
      vp.style.cssText = 'position:absolute;top:44px;left:0;right:0;bottom:24px;overflow:hidden;background:#1e1e1e'
      this._viewport = vp
      c.appendChild(vp)

      /* status bar */
      const sb = document.createElement('div')
      sb.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:24px;background:#007acc;color:#fff;display:flex;align-items:center;padding:0 10px;font-size:12px;gap:16px;user-select:none'
      this._statusEl = sb
      const uvSpan = document.createElement('span')
      uvSpan.id = 'uv-coord'
      uvSpan.textContent = 'UV: (0.000, 0.000)'
      sb.appendChild(uvSpan)
      const zoomSpan = document.createElement('span')
      zoomSpan.id = 'uv-zoom'
      zoomSpan.textContent = 'Zoom: 100%'
      sb.appendChild(zoomSpan)
      const infoSpan = document.createElement('span')
      infoSpan.id = 'uv-info'
      infoSpan.textContent = 'Verts: 0 | Edges: 0'
      sb.appendChild(infoSpan)
      c.appendChild(sb)

      this._toolbarEl = tb
    }

    _updateToolbar () {
      const btns = this._toolbarEl.querySelectorAll('button[data-tool]')
      btns.forEach(b => {
        b.style.background = b.dataset.tool === this._activeTool ? '#264f78' : '#333'
      })
      const selBtns = this._toolbarEl.querySelectorAll('button[data-selmode]')
      selBtns.forEach(b => {
        b.style.background = b.dataset.selmode === this._selectionMode ? '#264f78' : '#333'
      })
    }

    _setTool (tool) {
      this._activeTool = tool
      this._transformMode = null
      this._isDragging = false
      this._updateToolbar()
      this._canvas.style.cursor = tool === 'select' ? 'default' : tool === 'move' ? 'move' : 'crosshair'
    }

    /* ─── coordinate transforms ─── */
    _uvToScreen (u, v) {
      const s = this._zoom
      const x = (u * s + this._panX) * this._dpr
      const y = ((1 - v) * s + this._panY) * this._dpr
      return { x, y }
    }

    _screenToUV (sx, sy) {
      const s = this._zoom
      const u = (sx / this._dpr - this._panX) / s
      const v = 1 - (sy / this._dpr - this._panY) / s
      return { u: clamp(u, -10, 10), v: clamp(v, -10, 10) }
    }

    _snapVal (val) {
      if (this._snapToGrid) {
        const inc = this._snapIncrement
        return Math.round(val / inc) * inc
      }
      if (this._snapToPixel) {
        const pixelUV = 1 / (this._w * this._zoom)
        return Math.round(val / pixelUV) * pixelUV
      }
      return val
    }

    /* ─── rendering ─── */
    _render () {
      const ctx = this._ctx
      const w = this._w * this._dpr
      const h = this._h * this._dpr

      ctx.clearRect(0, 0, w, h)

      /* background */
      ctx.fillStyle = '#1e1e1e'
      ctx.fillRect(0, 0, w, h)

      if (!this._islands.length) return

      this._drawGrid(ctx, w, h)
      this._drawChecker(ctx, w, h)
      this._drawUVBounds(ctx, w, h)
      this._drawIslands(ctx, w, h)
      this._drawSelections(ctx, w, h)
      this._drawPixelGrid(ctx, w, h)
      this._drawCursor(ctx, w, h)

      this._updateStatusBar()
    }

    _drawGrid (ctx, w, h) {
      if (!this._showGrid) return
      const s = this._zoom
      const step = 0.1

      /* major grid 0.0-1.0 */
      for (let i = 0; i <= 10; i++) {
        const uv = i * step
        const p1 = this._uvToScreen(uv, 0)
        const p2 = this._uvToScreen(uv, 1)
        const p3 = this._uvToScreen(0, uv)
        const p4 = this._uvToScreen(1, uv)

        const isEdge = i === 0 || i === 10
        ctx.strokeStyle = isEdge ? 'rgba(255,255,255,0.5)' : 'rgba(255,255,255,0.12)'
        ctx.lineWidth = isEdge ? 2 * this._dpr : 1 * this._dpr
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(p3.x, p3.y); ctx.lineTo(p4.x, p4.y)
        ctx.stroke()
      }

      /* checkerboard behind UV space */
      if (s > 4) {
        const checkerSize = Math.max(4, Math.floor(10 * s)) * this._dpr
        for (let u = 0; u <= 10; u++) {
          for (let v = 0; v <= 10; v++) {
            const p = this._uvToScreen(u * 0.1, v * 0.1)
            const p2 = this._uvToScreen((u + 1) * 0.1, (v + 1) * 0.1)
            const cw = p2.x - p.x
            const ch = p2.y - p.y
            if (cw < 1 || ch < 1) continue
            ctx.fillStyle = (u + v) % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.04)'
            ctx.fillRect(p.x, p.y, cw, ch)
          }
        }
      }
    }

    _drawChecker (ctx, w, h) {
      if (!this._showChecker) return
      const size = 0.125
      const cols = Math.ceil(1 / size)
      for (let u = 0; u < cols; u++) {
        for (let v = 0; v < cols; v++) {
          const p1 = this._uvToScreen(u * size, v * size)
          const p2 = this._uvToScreen((u + 1) * size, (v + 1) * size)
          ctx.fillStyle = (u + v) % 2 === 0 ? '#444' : '#888'
          ctx.fillRect(p1.x, p1.y, p2.x - p1.x, p2.y - p1.y)
        }
      }
    }

    _drawUVBounds (ctx, w, h) {
      const p00 = this._uvToScreen(0, 0)
      const p10 = this._uvToScreen(1, 0)
      const p01 = this._uvToScreen(0, 1)
      const p11 = this._uvToScreen(1, 1)

      ctx.strokeStyle = 'rgba(255,255,255,0.3)'
      ctx.lineWidth = 1.5 * this._dpr
      ctx.strokeRect(p00.x, p00.y, p10.x - p00.x, p01.y - p00.y)
    }

    _drawIslands (ctx, w, h) {
      const islands = this._islands
      for (let i = 0; i < islands.length; i++) {
        const isl = islands[i]
        const verts = isl.verts
        const tris = isl.tris
        const color = isl.color

        /* fill triangles */
        ctx.globalAlpha = 0.12
        ctx.fillStyle = color
        for (const t of tris) {
          if (t.length < 3) continue
          const p0 = this._uvToScreen(verts[t[0]].x, verts[t[0]].y)
          const p1 = this._uvToScreen(verts[t[1]].x, verts[t[1]].y)
          const p2 = this._uvToScreen(verts[t[2]].x, verts[t[2]].y)
          ctx.beginPath()
          ctx.moveTo(p0.x, p0.y)
          ctx.lineTo(p1.x, p1.y)
          ctx.lineTo(p2.x, p2.y)
          ctx.closePath()
          ctx.fill()
        }
        ctx.globalAlpha = 1

        /* edges */
        ctx.strokeStyle = color
        ctx.lineWidth = 1.5 * this._dpr
        for (const seg of isl.segs) {
          const p1 = this._uvToScreen(verts[seg[0]].x, verts[seg[0]].y)
          const p2 = this._uvToScreen(verts[seg[1]].x, verts[seg[1]].y)
          ctx.beginPath()
          ctx.moveTo(p1.x, p1.y)
          ctx.lineTo(p2.x, p2.y)
          ctx.stroke()
        }

        /* vertices */
        for (let vi = 0; vi < verts.length; vi++) {
          const p = this._uvToScreen(verts[vi].x, verts[vi].y)
          const key = \`\${isl.id}_v\${vi}\`
          ctx.fillStyle = this._selectedVerts.has(key) ? '#ff0' : color
          ctx.beginPath()
          ctx.arc(p.x, p.y, 3 * this._dpr, 0, TAU)
          ctx.fill()
        }
      }
    }

    _drawSelections (ctx, w, h) {
      /* highlight selected islands */
      ctx.strokeStyle = '#ffd700'
      ctx.lineWidth = 2 * this._dpr
      ctx.setLineDash([4, 4])
      for (const id of this._selectedIslands) {
        const isl = this._islands.find(i => i.id === id)
        if (!isl) continue
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (const v of isl.verts) {
          const p = this._uvToScreen(v.x, v.y)
          if (p.x < minX) minX = p.x
          if (p.y < minY) minY = p.y
          if (p.x > maxX) maxX = p.x
          if (p.y > maxY) maxY = p.y
        }
        ctx.strokeRect(minX - 4, minY - 4, maxX - minX + 8, maxY - minY + 8)
      }
      ctx.setLineDash([])

      /* box select preview */
      if (this._selectionMode === 'box' && this._isDragging && this._dragState === 'box') {
        ctx.strokeStyle = '#ffd700'
        ctx.lineWidth = 1 * this._dpr
        ctx.setLineDash([3, 3])
        const dx = this._dragEndX - this._dragStartX
        const dy = this._dragEndY - this._dragStartY
        ctx.strokeRect(this._dragStartX, this._dragStartY, dx, dy)
        ctx.setLineDash([])
      }

      /* lasso preview */
      if (this._selectionMode === 'lasso' && this._lassoPoints.length > 1) {
        ctx.strokeStyle = '#ffd700'
        ctx.lineWidth = 1.5 * this._dpr
        ctx.beginPath()
        ctx.moveTo(this._lassoPoints[0].x, this._lassoPoints[0].y)
        for (let i = 1; i < this._lassoPoints.length; i++) {
          ctx.lineTo(this._lassoPoints[i].x, this._lassoPoints[i].y)
        }
        ctx.stroke()
      }

      /* highlight hover */
      if (this._hoveredVertex) {
        const p = this._uvToScreen(this._hoveredVertex.x, this._hoveredVertex.y)
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2 * this._dpr
        ctx.beginPath()
        ctx.arc(p.x, p.y, 5 * this._dpr, 0, TAU)
        ctx.stroke()
      }
    }

    _drawPixelGrid (ctx, w, h) {
      if (this._zoom < 10) return
      const step = 1 / (this._w * this._zoom)
      const startU = Math.floor(-this._panX / this._zoom / step) * step
      const startV = Math.floor(-this._panY / this._zoom / step) * step

      ctx.strokeStyle = 'rgba(255,255,255,0.06)'
      ctx.lineWidth = 0.5 * this._dpr

      for (let u = startU; u < startU + 2; u += step) {
        const p1 = this._uvToScreen(u, 0)
        const p2 = this._uvToScreen(u, 1)
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y)
        ctx.stroke()
      }
      for (let v = startV; v < startV + 2; v += step) {
        const p1 = this._uvToScreen(0, v)
        const p2 = this._uvToScreen(1, v)
        ctx.beginPath()
        ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y)
        ctx.stroke()
      }
    }

    _drawCursor (ctx, w, h) {
      const cu = this._uvCursor.u
      const cv = this._uvCursor.v
      const p = this._uvToScreen(cu, cv)
      const size = 8 * this._dpr

      ctx.strokeStyle = 'rgba(255,255,255,0.5)'
      ctx.lineWidth = 1 * this._dpr
      ctx.beginPath()
      ctx.moveTo(p.x - size, p.y); ctx.lineTo(p.x + size, p.y)
      ctx.moveTo(p.x, p.y - size); ctx.lineTo(p.x, p.y + size)
      ctx.stroke()
    }

    _updateStatusBar () {
      const uvEl = document.getElementById('uv-coord')
      const zoomEl = document.getElementById('uv-zoom')
      const infoEl = document.getElementById('uv-info')
      if (uvEl) uvEl.textContent = \`UV: (\${this._uvCursor.u.toFixed(3)}, \${this._uvCursor.v.toFixed(3)})\`
      if (zoomEl) zoomEl.textContent = \`Zoom: \${Math.round(this._zoom * 100)}%\`
      if (infoEl) infoEl.textContent = \`Verts: \${this._selectedVerts.size} | Edges: \${this._selectedEdges.size} | Islands: \${this._islands.length}\`
    }

    /* ─── mouse events ─── */
    _onMouseDown (e) {
      const rect = this._canvas.getBoundingClientRect()
      const sx = (e.clientX - rect.left)
      const sy = (e.clientY - rect.top)
      const uv = this._screenToUV(sx, sy)

      this._uvCursor = uv
      this._dragStart = { x: sx, y: sy }
      this._isDragging = true

      if (e.button === 1 || e.button === 2) {
        /* middle-mouse or right-click pan */
        this._dragState = 'pan'
        this._canvas.style.cursor = 'grabbing'
        e.preventDefault()
        return
      }

      if (e.button === 0) {
        switch (this._activeTool) {
          case 'select':
            if (this._selectionMode === 'point') {
              this._handlePointSelect(uv)
              this._dragState = null
              this._isDragging = false
            } else if (this._selectionMode === 'box') {
              this._dragState = 'box'
            } else if (this._selectionMode === 'lasso') {
              this._lassoPoints = [{ x: sx, y: sy }]
              this._dragState = 'lasso'
            }
            break
          case 'move':
            this._dragState = 'translate'
            this._transformMode = 'translate'
            break
          case 'rotate':
            this._dragState = 'rotate'
            this._transformMode = 'rotate'
            this._rotating = true
            this._calcTransformCenter()
            break
          case 'scale':
            this._dragState = 'scale'
            this._transformMode = 'scale'
            this._scaling = true
            this._calcTransformCenter()
            break
          case 'relax':
            this._relaxUVs()
            break
          case 'pinch':
            this._dragState = 'pinch'
            break
          case 'stitch':
            this._stitchUVs()
            break
        }
      }
      this._render()
    }

    _onMouseMove (e) {
      const rect = this._canvas.getBoundingClientRect()
      const sx = (e.clientX - rect.left)
      const sy = (e.clientY - rect.top)
      const uv = this._screenToUV(sx, sy)

      this._uvCursor = uv

      /* edge hover */
      this._hoveredVertex = null
      this._hoveredEdge = null
      const threshold = 6
      for (const isl of this._islands) {
        for (let vi = 0; vi < isl.verts.length; vi++) {
          const p = this._uvToScreen(isl.verts[vi].x, isl.verts[vi].y)
          if (dist(sx, sy, p.x / this._dpr, p.y / this._dpr) < threshold) {
            this._hoveredVertex = isl.verts[vi]
          }
        }
      }

      if (this._isDragging) {
        const dx = sx - this._dragStart.x
        const dy = sy - this._dragStart.y

        if (this._dragState === 'pan') {
          this._panX += dx / this._dpr
          this._panY += dy / this._dpr
          this._dragStart = { x: sx, y: sy }
          this._render()
          return
        }

        if (this._dragState === 'box') {
          this._dragEndX = sx; this._dragEndY = sy
          this._render()
          return
        }

        if (this._dragState === 'lasso') {
          this._lassoPoints.push({ x: sx, y: sy })
          this._render()
          return
        }

        if (this._dragState === 'translate') {
          const du = (dx / this._dpr) / this._zoom
          const dv = -(dy / this._dpr) / this._zoom
          this._translateSelected(du, dv)
          this._dragStart = { x: sx, y: sy }
          this._render()
          return
        }

        if (this._dragState === 'rotate') {
          const center = this._transformCenter
          const a1 = angle(center.x, center.y, uv.u, uv.v)
          const a0 = angle(center.x, center.y, this._dragStartUV ? this._dragStartUV.u : uv.u, this._dragStartUV ? this._dragStartUV.v : uv.v)
          let da = a1 - a0
          if (this._angleSnap) {
            da = Math.round(da / (this._angleSnap * DEG)) * (this._angleSnap * DEG)
          }
          this._rotateSelected(da)
          this._dragStartUV = uv
          this._dragStart = { x: sx, y: sy }
          this._render()
          return
        }

        if (this._dragState === 'scale') {
          const center = this._transformCenter
          const d0 = dist(center.x, center.y, this._dragStartUV ? this._dragStartUV.u : uv.u, this._dragStartUV ? this._dragStartUV.v : uv.v) || 0.001
          const d1 = dist(center.x, center.y, uv.u, uv.v) || 0.001
          const sf = d1 / d0
          this._scaleSelected(sf)
          this._dragStartUV = uv
          this._dragStart = { x: sx, y: sy }
          this._render()
          return
        }

        if (this._dragState === 'pinch') {
          const du = (dx / this._dpr) / this._zoom
          const dv = -(dy / this._dpr) / this._zoom
          this._pinchUVs(du, dv)
          this._dragStart = { x: sx, y: sy }
          this._render()
          return
        }
      } else {
        this._render()
      }
    }

    _onMouseUp (e) {
      if (this._dragState === 'box') {
        this._handleBoxSelect()
      }
      if (this._dragState === 'lasso') {
        this._handleLassoSelect()
      }
      this._isDragging = false
      this._dragState = null
      this._rotating = false
      this._scaling = false
      this._dragStartUV = null
      this._canvas.style.cursor = this._activeTool === 'select' ? 'default' : 'crosshair'
      this._render()
    }

    _onWheel (e) {
      e.preventDefault()
      const rect = this._canvas.getBoundingClientRect()
      const mx = (e.clientX - rect.left) / this._dpr
      const my = (e.clientY - rect.top) / this._dpr
      const uv = this._screenToUV(mx, my)

      const delta = -e.deltaY * 0.001
      const factor = Math.exp(clamp(delta, -1, 1))
      const newZoom = clamp(this._zoom * factor, this._minZoom, this._maxZoom)

      /* zoom toward cursor */
      this._panX = mx - (mx - this._panX) * (newZoom / this._zoom)
      this._panY = my - (my - this._panY) * (newZoom / this._zoom)
      this._zoom = newZoom

      if (this._zoom > 10) this._showPixelGrid = true
      else this._showPixelGrid = false

      this._render()
    }

    _onKeyDown (e) {
      const key = e.key.toLowerCase()
      const ctrl = e.ctrlKey || e.metaKey

      /* tool shortcuts */
      if (key === 'w') {
        const idx = (this._tools.indexOf(this._activeTool) + 1) % this._tools.length
        this._setTool(this._tools[idx])
        this._render()
        return
      }

      if (key === 'r' && !ctrl) {
        this._setTool('rotate')
        this._render()
        return
      }
      if (key === 's' && !ctrl) {
        this._setTool('scale')
        this._render()
        return
      }
      if (key === 'g' && !ctrl) {
        this._setTool('move')
        this._render()
        return
      }

      /* snap toggles */
      if (e.shiftKey && key === 'g') {
        this._snapToGrid = !this._snapToGrid
        this._updateToolbar()
        this._render()
        e.preventDefault()
        return
      }
      if (e.shiftKey && key === 'p') {
        this._snapToPixel = !this._snapToPixel
        this._updateToolbar()
        this._render()
        e.preventDefault()
        return
      }

      /* delete */
      if (key === 'delete' || key === 'backspace') {
        this._deleteSelected()
        this._render()
        return
      }

      /* escape */
      if (key === 'escape') {
        this._selectedVerts.clear()
        this._selectedEdges.clear()
        this._selectedIslands.clear()
        this._render()
        return
      }

      /* select all */
      if (ctrl && key === 'a') {
        this._selectAll()
        this._render()
        e.preventDefault()
        return
      }
    }

    _onResize () {
      if (!this._container || !this._canvas) return
      const rect = this._container.getBoundingClientRect()
      const vpRect = this._viewport.getBoundingClientRect()
      this._w = vpRect.width
      this._h = vpRect.height
      this._canvas.width = this._w * this._dpr
      this._canvas.height = this._h * this._dpr
      this._render()
    }

    /* ─── selection ─── */
    _handlePointSelect (uv) {
      const threshold = 0.02 / this._zoom
      let found = false
      for (const isl of this._islands) {
        for (let vi = 0; vi < isl.verts.length; vi++) {
          const v = isl.verts[vi]
          if (dist(uv.u, uv.v, v.x, v.y) < threshold) {
            const key = \`\${isl.id}_v\${vi}\`
            if (this._selectedVerts.has(key)) this._selectedVerts.delete(key)
            else this._selectedVerts.add(key)
            this._selectedIslands.add(isl.id)
            found = true
            break
          }
        }
        if (found) break
      }
      if (!found) {
        /* deselect all */
        this._selectedVerts.clear()
        this._selectedEdges.clear()
        this._selectedIslands.clear()
      }
    }

    _handleBoxSelect () {
      const startUV = this._screenToUV(this._dragStart.x, this._dragStart.y)
      const endUV = this._screenToUV(this._dragEndX || this._dragStart.x, this._dragEndY || this._dragStart.y)
      const uMin = Math.min(startUV.u, endUV.u)
      const uMax = Math.max(startUV.u, endUV.u)
      const vMin = Math.min(startUV.v, endUV.v)
      const vMax = Math.max(startUV.v, endUV.v)

      this._selectedVerts.clear()
      this._selectedEdges.clear()
      this._selectedIslands.clear()

      for (const isl of this._islands) {
        let hasSelected = false
        for (let vi = 0; vi < isl.verts.length; vi++) {
          const v = isl.verts[vi]
          if (v.x >= uMin && v.x <= uMax && v.y >= vMin && v.y <= vMax) {
            const key = \`\${isl.id}_v\${vi}\`
            this._selectedVerts.add(key)
            hasSelected = true
          }
        }
        if (hasSelected) this._selectedIslands.add(isl.id)
      }
    }

    _handleLassoSelect () {
      if (this._lassoPoints.length < 3) { this._lassoPoints = []; return }
      this._selectedVerts.clear()
      this._selectedEdges.clear()
      this._selectedIslands.clear()

      for (const isl of this._islands) {
        let hasSelected = false
        for (let vi = 0; vi < isl.verts.length; vi++) {
          const v = isl.verts[vi]
          const p = this._uvToScreen(v.x, v.y)
          if (this._pointInPolygon(p.x, p.y, this._lassoPoints)) {
            const key = \`\${isl.id}_v\${vi}\`
            this._selectedVerts.add(key)
            hasSelected = true
          }
        }
        if (hasSelected) this._selectedIslands.add(isl.id)
      }
      this._lassoPoints = []
    }

    _pointInPolygon (px, py, poly) {
      let inside = false
      for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const xi = poly[i].x, yi = poly[i].y
        const xj = poly[j].x, yj = poly[j].y
        if ((yi > py) !== (yj > py) && px < (xj - xi) * (py - yi) / (yj - yi) + xi) {
          inside = !inside
        }
      }
      return inside
    }

    _selectAll () {
      this._selectedVerts.clear()
      this._selectedEdges.clear()
      this._selectedIslands.clear()
      for (const isl of this._islands) {
        this._selectedIslands.add(isl.id)
        for (let vi = 0; vi < isl.verts.length; vi++) {
          this._selectedVerts.add(\`\${isl.id}_v\${vi}\`)
        }
      }
    }

    _deleteSelected () {
      /* move selected to origin (simulate delete) */
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          isl.verts[vi].x = 0
          isl.verts[vi].y = 0
        }
      }
      this._selectedVerts.clear()
      this._selectedEdges.clear()
    }

    /* ─── transforms ─── */
    _calcTransformCenter () {
      let cx = 0, cy = 0, count = 0
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          cx += isl.verts[vi].x
          cy += isl.verts[vi].y
          count++
        }
      }
      if (count > 0) {
        this._transformCenter = { x: cx / count, y: cy / count }
      } else {
        this._transformCenter = { x: 0.5, y: 0.5 }
      }
    }

    _translateSelected (du, dv) {
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          isl.verts[vi].x = this._snapVal(isl.verts[vi].x + du)
          isl.verts[vi].y = this._snapVal(isl.verts[vi].y + dv)
        }
      }
      /* recalc island centers */
      for (const isl of this._islands) {
        let cx = 0, cy = 0
        for (const v of isl.verts) { cx += v.x; cy += v.y }
        isl.cx = cx / isl.verts.length
        isl.cy = cy / isl.verts.length
      }
    }

    _rotateSelected (angleRad) {
      const cx = this._transformCenter.x
      const cy = this._transformCenter.y
      const cosA = Math.cos(angleRad)
      const sinA = Math.sin(angleRad)
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          const dx = isl.verts[vi].x - cx
          const dy = isl.verts[vi].y - cy
          isl.verts[vi].x = this._snapVal(cx + dx * cosA - dy * sinA)
          isl.verts[vi].y = this._snapVal(cy + dx * sinA + dy * cosA)
        }
      }
    }

    _scaleSelected (factor) {
      const cx = this._scaleCenter.x || this._transformCenter.x
      const cy = this._scaleCenter.y || this._transformCenter.y
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          const dx = isl.verts[vi].x - cx
          const dy = isl.verts[vi].y - cy
          isl.verts[vi].x = this._snapVal(cx + dx * factor)
          isl.verts[vi].y = this._snapVal(cy + dy * factor)
        }
      }
    }

    /* ─── relax ─── */
    _relaxUVs () {
      const iters = this._relaxIterations
      for (let iter = 0; iter < iters; iter++) {
        for (const isl of this._islands) {
          const verts = isl.verts
          const movable = new Set()
          for (let vi = 0; vi < verts.length; vi++) {
            movable.add(vi)
          }
          const newPos = verts.map(() => ({ x: 0, y: 0, count: 0 }))
          for (const seg of isl.segs) {
            const a = seg[0], b = seg[1]
            const midX = (verts[a].x + verts[b].x) / 2
            const midY = (verts[a].y + verts[b].y) / 2
            newPos[a].x += midX; newPos[a].y += midY; newPos[a].count++
            newPos[b].x += midX; newPos[b].y += midY; newPos[b].count++
          }
          for (let vi = 0; vi < verts.length; vi++) {
            if (movable.has(vi) && newPos[vi].count > 0) {
              verts[vi].x = lerp(verts[vi].x, newPos[vi].x / newPos[vi].count, 0.5)
              verts[vi].y = lerp(verts[vi].y, newPos[vi].y / newPos[vi].count, 0.5)
            }
          }
          /* recompute centroid */
          let cx = 0, cy = 0
          for (const v of verts) { cx += v.x; cy += v.y }
          isl.cx = cx / verts.length; isl.cy = cy / verts.length
        }
      }
      this._render()
    }

    /* ─── pinch ─── */
    _pinchUVs (du, dv) {
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          const dx = isl.verts[vi].x - (isl.cx || 0.5)
          const dy = isl.verts[vi].y - (isl.cy || 0.5)
          const d = Math.hypot(dx, dy) || 0.001
          const strength = 0.05
          isl.verts[vi].x += (dx / d) * du * strength
          isl.verts[vi].y += (dy / d) * dv * strength
        }
      }
      this._render()
    }

    /* ─── stitch ─── */
    _stitchUVs () {
      /* snap selected verts to average position */
      let ax = 0, ay = 0, count = 0
      for (const key of this._selectedVerts) {
        const [islId, viStr] = key.split('_v')
        const vi = parseInt(viStr)
        const isl = this._islands.find(i => i.id === islId)
        if (isl && isl.verts[vi]) {
          ax += isl.verts[vi].x
          ay += isl.verts[vi].y
          count++
        }
      }
      if (count > 0) {
        ax /= count; ay /= count
        for (const key of this._selectedVerts) {
          const [islId, viStr] = key.split('_v')
          const vi = parseInt(viStr)
          const isl = this._islands.find(i => i.id === islId)
          if (isl && isl.verts[vi]) {
            isl.verts[vi].x = ax
            isl.verts[vi].y = ay
          }
        }
      }
      this._render()
    }

    /* ─── mirror ─── */
    _applyMirror () {
      for (const isl of this._islands) {
        for (const v of isl.verts) {
          if (this._mirrorU) v.x = 1 - v.x
          if (this._mirrorV) v.y = 1 - v.y
        }
      }
      this._render()
    }

    /* ─── unwrap methods ─── */
    _unwrap (method) {
      const W = 1, H = 1
      switch (method) {
        case 'Angle-Based':
          this._unwrapAngleBased()
          break
        case 'Smart UV Project':
          this._unwrapSmartProject()
          break
        case 'Lightmap Pack':
          this._unwrapLightmapPack()
          break
        case 'Follow Active Quads':
          this._unwrapFollowQuads()
          break
        case 'Cylinder Projection':
          this._unwrapCylinder()
          break
        case 'Sphere Projection':
          this._unwrapSphere()
          break
        case 'Cube Projection':
          this._unwrapCube()
          break
      }
      this._render()
    }

    _unwrapAngleBased () {
      for (const isl of this._islands) {
        const n = isl.verts.length
        const angleOff = Math.random() * TAU
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU + angleOff
          const r = 0.08 + Math.random() * 0.12
          isl.verts[i].x = isl.cx + Math.cos(a) * r
          isl.verts[i].y = isl.cy + Math.sin(a) * r
        }
      }
    }

    _unwrapSmartProject () {
      for (const isl of this._islands) {
        let minX = Infinity, minY = Infinity
        for (const v of isl.verts) { if (v.x < minX) minX = v.x; if (v.y < minY) minY = v.y }
        const offX = (Math.random() - 0.5) * 0.3
        const offY = (Math.random() - 0.5) * 0.3
        for (const v of isl.verts) {
          v.x = (v.x - minX) * 0.5 + 0.1 + offX
          v.y = (v.y - minY) * 0.5 + 0.1 + offY
        }
      }
      this._packIslands()
    }

    _unwrapLightmapPack () {
      const total = this._islands.length
      const cols = Math.ceil(Math.sqrt(total))
      const rows = Math.ceil(total / cols)
      for (let i = 0; i < total; i++) {
        const isl = this._islands[i]
        const col = i % cols
        const row = Math.floor(i / cols)
        const cx = (col + 0.5) / cols
        const cy = (row + 0.5) / rows
        for (let vi = 0; vi < isl.verts.length; vi++) {
          const v = isl.verts[vi]
          const dx = v.x - isl.cx
          const dy = v.y - isl.cy
          const scale = 0.8 / Math.max(cols, rows)
          v.x = cx + dx * scale
          v.y = cy + dy * scale
        }
        isl.cx = cx; isl.cy = cy
      }
    }

    _unwrapFollowQuads () {
      for (const isl of this._islands) {
        const n = isl.verts.length
        for (let i = 0; i < n; i++) {
          const fi = i / n
          isl.verts[i].x = isl.cx + (fi - 0.5) * 0.2
          isl.verts[i].y = isl.cy + ((i % 2) - 0.5) * 0.1
        }
      }
    }

    _unwrapCylinder () {
      for (const isl of this._islands) {
        const n = isl.verts.length
        const offX = (Math.random() - 0.5) * 0.6 + 0.5
        const offY = (Math.random() - 0.5) * 0.6 + 0.5
        for (let i = 0; i < n; i++) {
          const a = (i / n) * TAU
          isl.verts[i].x = offX + Math.cos(a) * 0.08
          isl.verts[i].y = offY + Math.sin(a) * 0.12
        }
        isl.cx = offX; isl.cy = offY
      }
    }

    _unwrapSphere () {
      for (const isl of this._islands) {
        const n = isl.verts.length
        const offX = (Math.random() - 0.5) * 0.6 + 0.5
        const offY = (Math.random() - 0.5) * 0.6 + 0.5
        for (let i = 0; i < n; i++) {
          const theta = (i / n) * Math.PI
          const phi = Math.random() * TAU
          const r = 0.08
          isl.verts[i].x = offX + Math.sin(theta) * Math.cos(phi) * r
          isl.verts[i].y = offY + Math.cos(theta) * r
        }
        isl.cx = offX; isl.cy = offY
      }
    }

    _unwrapCube () {
      const total = this._islands.length
      const faces = Math.min(total, 6)
      const perFace = Math.ceil(total / faces)
      const faceOffsets = [
        [0.25, 0.5], [0.75, 0.5], [0.5, 0.75],
        [0.5, 0.25], [0, 0.5], [1, 0.5]
      ]
      for (let i = 0; i < total; i++) {
        const isl = this._islands[i]
        const fi = Math.min(Math.floor(i / perFace), faces - 1)
        const [ox, oy] = faceOffsets[fi % faceOffsets.length]
        const offX = ox + (Math.random() - 0.5) * 0.3
        const offY = oy + (Math.random() - 0.5) * 0.3
        for (const v of isl.verts) {
          v.x = offX + (v.x - isl.cx) * 0.3
          v.y = offY + (v.y - isl.cy) * 0.3
        }
        isl.cx = offX; isl.cy = offY
      }
    }

    /* ─── pack islands ─── */
    _packIslands () {
      const padding = this._packPadding
      const islands = this._islands
      const bounds = islands.map(isl => {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (const v of isl.verts) {
          if (v.x < minX) minX = v.x; if (v.y < minY) minY = v.y
          if (v.x > maxX) maxX = v.x; if (v.y > maxY) maxY = v.y
        }
        return { isl, w: maxX - minX, h: maxY - minY, minX, minY }
      })

      bounds.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h))

      const cols = Math.ceil(Math.sqrt(islands.length))
      const rows = Math.ceil(islands.length / cols)
      const cellW = (1 - padding * (cols + 1)) / cols
      const cellH = (1 - padding * (rows + 1)) / rows

      for (let i = 0; i < bounds.length; i++) {
        const { isl, w, h, minX, minY } = bounds[i]
        const col = i % cols
        const row = Math.floor(i / cols)
        const cx = padding + col * (cellW + padding) + cellW / 2
        const cy = padding + row * (cellH + padding) + cellH / 2
        const scale = Math.min(cellW / (w || 0.01), cellH / (h || 0.01)) * 0.9
        for (const v of isl.verts) {
          v.x = cx + (v.x - minX - w / 2) * scale
          v.y = cy + (v.y - minY - h / 2) * scale
        }
        isl.cx = cx; isl.cy = cy
      }
      this._render()
    }

    /* ─── average island scale ─── */
    _averageScale () {
      const islands = this._islands
      let totalArea = 0
      for (const isl of islands) {
        let area = 0
        for (const tri of isl.tris) {
          if (tri.length < 3) continue
          const v0 = isl.verts[tri[0]], v1 = isl.verts[tri[1]], v2 = isl.verts[tri[2]]
          area += Math.abs((v1.x - v0.x) * (v2.y - v0.y) - (v2.x - v0.x) * (v1.y - v0.y)) / 2
        }
        isl._area = area
        totalArea += area
      }
      const avgArea = totalArea / islands.length
      const targetArea = 1 / (islands.length * 4)
      const globalScale = Math.sqrt(targetArea / (avgArea || 0.001))

      for (const isl of islands) {
        for (const v of isl.verts) {
          v.x = isl.cx + (v.x - isl.cx) * globalScale
          v.y = isl.cy + (v.y - isl.cy) * globalScale
        }
      }
      this._render()
    }

    /* ─── minimize stretch ─── */
    _minimizeStretch () {
      for (const isl of this._islands) {
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
        for (const v of isl.verts) {
          if (v.x < minX) minX = v.x; if (v.y < minY) minY = v.y
          if (v.x > maxX) maxX = v.x; if (v.y > maxY) maxY = v.y
        }
        const cw = maxX - minX || 0.001
        const ch = maxY - minY || 0.001
        const scale = Math.min(1 / cw, 1 / ch) * 0.45
        for (const v of isl.verts) {
          v.x = isl.cx + (v.x - isl.cx) * scale
          v.y = isl.cy + (v.y - isl.cy) * scale
        }
      }
      this._packIslands()
    }

    /* ─── export ─── */
    _exportUV (format) {
      if (format === 'svg') this._exportSVG()
      else if (format === 'png') this._exportPNG()
    }

    _exportSVG () {
      const islands = this._islands
      let svg = \`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 1000" width="1000" height="1000">\n\`
      svg += \`<rect width="1000" height="1000" fill="#000"/>\n\`
      const scale = 1000
      for (const isl of islands) {
        for (const seg of isl.segs) {
          const p1 = isl.verts[seg[0]], p2 = isl.verts[seg[1]]
          svg += \`<line x1="\${p1.x * scale}" y1="\${(1 - p1.y) * scale}" x2="\${p2.x * scale}" y2="\${(1 - p2.y) * scale}" stroke="white" stroke-width="2"/>\n\`
        }
        for (let vi = 0; vi < isl.verts.length; vi++) {
          const v = isl.verts[vi]
          svg += \`<circle cx="\${v.x * scale}" cy="\${(1 - v.y) * scale}" r="3" fill="\${isl.color}"/>\n\`
        }
      }
      svg += \`</svg>\`

      const blob = new Blob([svg], { type: 'image/svg+xml' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url; a.download = 'uv-layout.svg'
      a.click()
      URL.revokeObjectURL(url)
    }

    _exportPNG () {
      const c = document.createElement('canvas')
      c.width = 1024; c.height = 1024
      const ctx = c.getContext('2d')
      ctx.fillStyle = '#000'
      ctx.fillRect(0, 0, 1024, 1024)

      const scale = 1024
      const islands = this._islands
      for (const isl of islands) {
        for (const seg of isl.segs) {
          const p1 = isl.verts[seg[0]], p2 = isl.verts[seg[1]]
          ctx.strokeStyle = '#fff'
          ctx.lineWidth = 2
          ctx.beginPath()
          ctx.moveTo(p1.x * scale, (1 - p1.y) * scale)
          ctx.lineTo(p2.x * scale, (1 - p2.y) * scale)
          ctx.stroke()
        }
      }
      c.toBlob(blob => {
        const url = URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url; a.download = 'uv-layout.png'
        a.click()
        URL.revokeObjectURL(url)
      }, 'image/png')
    }

    /* ─── public API ─── */
    loadMesh (islands) {
      this._islands = islands
      this._selectedVerts.clear()
      this._selectedEdges.clear()
      this._selectedIslands.clear()
      this._render()
    }

    getIslands () { return this._islands }
    getZoom () { return this._zoom }
    setZoom (z) { this._zoom = clamp(z, this._minZoom, this._maxZoom); this._render() }
    getPan () { return { x: this._panX, y: this._panY } }
    setPan (x, y) { this._panX = x; this._panY = y; this._render() }
    getActiveTool () { return this._activeTool }
    setActiveTool (t) { if (this._tools.includes(t)) this._setTool(t); this._render() }
    getSelection () {
      return {
        verts: [...this._selectedVerts],
        edges: [...this._selectedEdges],
        islands: [...this._selectedIslands]
      }
    }
    destroy () {
      if (this._canvas) {
        this._canvas.removeEventListener('mousedown', this._onMouseDown)
        this._canvas.removeEventListener('mousemove', this._onMouseMove)
        this._canvas.removeEventListener('mouseup', this._onMouseUp)
        this._canvas.removeEventListener('wheel', this._onWheel)
      }
      window.removeEventListener('keydown', this._onKeyDown)
      window.removeEventListener('resize', this._onResize)
      if (this._container) this._container.innerHTML = ''
    }
  }

  window.VENGIANCE_UVEditor = VENGIANCE_UVEditor
})();
`;
}

export { generateUVEditorJS };
export function generateJS() { return generateUVEditorJS(); }
