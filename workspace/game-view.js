// Game View — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateGameViewJS() {
  return `
/* VENGIANCE Game View — Canvas-based game play mode panel
 * Provides viewport, toolbar, overlays, camera controls, performance metrics,
 * device frames, touch/gamepad input display, and frame-level debugging.
 */

;(function () {
  'use strict';

  /* ================================================================== */
  /*  VENGIANCE_Physics2D — Deterministic 2D physics engine              */
  /* ================================================================== */

  window.VENGIANCE_Physics2D = class VENGIANCE_Physics2D {
    constructor (gravityX, gravityY) {
      this.gravityX = gravityX || 0
      this.gravityY = gravityY !== undefined ? gravityY : 980
      this.bodies = []
      this._nextId = 0
      this.collisions = []
      this.worldBounds = { x: 0, y: 0, w: 1920, h: 1080 }
      this.useWorldBounds = false
    }

    addBody (config) {
      var b = {
        id: this._nextId++,
        x: config.x || 0,
        y: config.y || 0,
        vx: config.vx || 0,
        vy: config.vy || 0,
        w: config.w || 32,
        h: config.h || 32,
        mass: config.mass || 1,
        restitution: config.restitution !== undefined ? config.restitution : 0.3,
        friction: config.friction !== undefined ? config.friction : 0.3,
        static: config.static || false,
        shape: config.shape || 'rect',
        radius: config.radius || 16,
        tags: config.tags || [],
        userData: config.userData || null,
        active: true,
      }
      if (b.static) b.mass = Infinity
      this.bodies.push(b)
      return b
    }

    removeBody (id) {
      for (var i = 0; i < this.bodies.length; i++) {
        if (this.bodies[i].id === id) { this.bodies.splice(i, 1); return }
      }
    }

    update (dt) {
      dt = Math.min(dt, 0.033)
      this.collisions = []

      for (var i = 0; i < this.bodies.length; i++) {
        var body = this.bodies[i]
        if (!body.active || body.static) continue
        body.vx += this.gravityX * dt
        body.vy += this.gravityY * dt
        body.x += body.vx * dt
        body.y += body.vy * dt

        if (this.useWorldBounds) {
          if (body.shape === 'rect') {
            if (body.x < this.worldBounds.x) { body.x = this.worldBounds.x; body.vx = -body.vx * body.restitution }
            if (body.y < this.worldBounds.y) { body.y = this.worldBounds.y; body.vy = -body.vy * body.restitution }
            if (body.x + body.w > this.worldBounds.x + this.worldBounds.w) { body.x = this.worldBounds.x + this.worldBounds.w - body.w; body.vx = -body.vx * body.restitution }
            if (body.y + body.h > this.worldBounds.y + this.worldBounds.h) { body.y = this.worldBounds.y + this.worldBounds.h - body.h; body.vy = -body.vy * body.restitution }
          } else {
            if (body.x - body.radius < this.worldBounds.x) { body.x = this.worldBounds.x + body.radius; body.vx = -body.vx * body.restitution }
            if (body.y - body.radius < this.worldBounds.y) { body.y = this.worldBounds.y + body.radius; body.vy = -body.vy * body.restitution }
            if (body.x + body.radius > this.worldBounds.x + this.worldBounds.w) { body.x = this.worldBounds.x + this.worldBounds.w - body.radius; body.vx = -body.vx * body.restitution }
            if (body.y + body.radius > this.worldBounds.y + this.worldBounds.h) { body.y = this.worldBounds.y + this.worldBounds.h - body.radius; body.vy = -body.vy * body.restitution }
          }
        }
      }

      for (var i = 0; i < this.bodies.length; i++) {
        for (var j = i + 1; j < this.bodies.length; j++) {
          var a = this.bodies[i], b = this.bodies[j]
          if (!a.active || !b.active) continue
          if (a.static && b.static) continue
          var col = this._detect(a, b)
          if (col) {
            this.collisions.push(col)
            this._resolve(a, b, col)
          }
        }
      }
    }

    step (dt) { this.update(dt) }

    _detect (a, b) {
      if (a.shape === 'rect' && b.shape === 'rect') return this._aabb(a, b)
      if (a.shape === 'circle' && b.shape === 'circle') return this._circle(a, b)
      if (a.shape === 'rect' && b.shape === 'circle') return this._rectCirc(a, b)
      if (a.shape === 'circle' && b.shape === 'rect') return this._rectCirc(b, a)
      return null
    }

    _aabb (a, b) {
      if (a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y) return null
      var ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
      var oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
      return { a: a, b: b, overlapX: ox, overlapY: oy, normal: { x: ox < oy ? (a.x < b.x ? -1 : 1) : 0, y: ox < oy ? 0 : (a.y < b.y ? -1 : 1) }, penetration: ox < oy ? ox : oy }
    }

    _circle (a, b) {
      var dx = b.x - a.x, dy = b.y - a.y
      var dist = Math.sqrt(dx * dx + dy * dy)
      var minDist = a.radius + b.radius
      if (dist >= minDist || dist === 0) return null
      return { a: a, b: b, overlapX: 0, overlapY: 0, normal: { x: dx / dist, y: dy / dist }, penetration: minDist - dist }
    }

    _rectCirc (rect, circle) {
      var cx = Math.max(rect.x, Math.min(circle.x, rect.x + rect.w))
      var cy = Math.max(rect.y, Math.min(circle.y, rect.y + rect.h))
      var dx = circle.x - cx, dy = circle.y - cy
      var dist = Math.sqrt(dx * dx + dy * dy)
      if (circle.x + circle.radius <= rect.x || rect.x + rect.w <= circle.x - circle.radius ||
          circle.y + circle.radius <= rect.y || rect.y + rect.h <= circle.y - circle.radius) return null
      if (dist >= circle.radius || dist === 0) return { a: rect, b: circle, overlapX: 0, overlapY: 0, normal: { x: 0, y: -1 }, penetration: 0 }
      return { a: rect, b: circle, overlapX: 0, overlapY: 0, normal: { x: dx / dist, y: dy / dist }, penetration: circle.radius - dist }
    }

    _resolve (a, b, col) {
      var imA = a.static ? 0 : 1 / a.mass
      var imB = b.static ? 0 : 1 / b.mass
      var tim = imA + imB
      if (tim === 0) return
      var rvx = a.vx - b.vx, rvy = a.vy - b.vy
      var rvn = rvx * col.normal.x + rvy * col.normal.y
      if (rvn > 0) return
      var e = Math.min(a.restitution, b.restitution)
      var j = -(1 + e) * rvn / tim
      a.vx += j * imA * col.normal.x; a.vy += j * imA * col.normal.y
      b.vx -= j * imB * col.normal.x; b.vy -= j * imB * col.normal.y
      var pen = col.penetration / tim * 0.8
      a.x += pen * imA * col.normal.x; a.y += pen * imA * col.normal.y
      b.x -= pen * imB * col.normal.x; b.y -= pen * imB * col.normal.y
    }

    raycast (x1, y1, x2, y2) {
      var closest = null, minD = Infinity
      var dx = x2 - x1, dy = y2 - y1, len = Math.sqrt(dx * dx + dy * dy)
      var nx = dx / len, ny = dy / len
      for (var i = 0; i < this.bodies.length; i++) {
        var b = this.bodies[i]
        if (!b.active) continue
        var t = b.shape === 'rect' ? this._rayRect(x1, y1, nx, ny, b) : this._rayCirc(x1, y1, nx, ny, b)
        if (t !== null && t < len && t < minD) { minD = t; closest = { body: b, t: t, x: x1 + nx * t, y: y1 + ny * t } }
      }
      return closest
    }

    _rayRect (ox, oy, dx, dy, r) {
      var t1 = (r.x - ox) / dx, t2 = (r.x + r.w - ox) / dx
      var t3 = (r.y - oy) / dy, t4 = (r.y + r.h - oy) / dy
      var tmin = Math.max(Math.min(t1, t2), Math.min(t3, t4))
      var tmax = Math.min(Math.max(t1, t2), Math.max(t3, t4))
      if (tmax < 0 || tmin > tmax) return null
      return tmin >= 0 ? tmin : tmax
    }

    _rayCirc (ox, oy, dx, dy, c) {
      var ex = ox - c.x, ey = oy - c.y
      var a = dx * dx + dy * dy
      var b = 2 * (ex * dx + ey * dy)
      var c2 = ex * ex + ey * ey - c.radius * c.radius
      var d = b * b - 4 * a * c2
      if (d < 0) return null
      var s = Math.sqrt(d)
      var t1 = (-b - s) / (2 * a), t2 = (-b + s) / (2 * a)
      if (t1 >= 0) return t1
      if (t2 >= 0) return t2
      return null
    }

    queryRect (x, y, w, h) {
      var result = []
      for (var i = 0; i < this.bodies.length; i++) {
        var b = this.bodies[i]
        if (!b.active) continue
        var bw = b.shape === 'circle' ? b.radius * 2 : b.w
        var bh = b.shape === 'circle' ? b.radius * 2 : b.h
        if (b.x < x + w && b.x + bw > x && b.y < y + h && b.y + bh > y) result.push(b)
      }
      return result
    }

    clear () { this.bodies = []; this._nextId = 0; this.collisions = [] }
  }

  /* ================================================================== */
  /*  VENGIANCE_Entity — Sprite/entity system with hierarchy             */
  /* ================================================================== */

  window.VENGIANCE_Entity = class VENGIANCE_Entity {
    constructor (config) {
      config = config || {}
      this.id = VENGIANCE_Entity._nextId++
      this.name = config.name || 'Entity'
      this.x = config.x || 0
      this.y = config.y || 0
      this.width = config.width || 32
      this.height = config.height || 32
      this.rotation = config.rotation || 0
      this.scaleX = config.scaleX || 1
      this.scaleY = config.scaleY || 1
      this.originX = config.originX || 0.5
      this.originY = config.originY || 0.5
      this.visible = config.visible !== undefined ? config.visible : true
      this.tags = config.tags || []
      this.children = []
      this.parent = null
      this.scripts = []
      this.physicsBody = null
      this.sprite = config.sprite || { type: 'rect', color: '#fff' }
      this.userData = {}
      this._alive = true
      this.depth = config.depth || 0
      if (config.scripts) this.scripts = config.scripts
    }

    addChild (entity) { this.children.push(entity); entity.parent = this }
    removeChild (entity) { var i = this.children.indexOf(entity); if (i !== -1) { this.children.splice(i, 1); entity.parent = null } }

    getWorldPosition () {
      if (!this.parent) return { x: this.x, y: this.y }
      var p = this.parent.getWorldPosition()
      return { x: p.x + this.x, y: p.y + this.y }
    }

    update (dt) {
      if (!this._alive) return
      for (var i = 0; i < this.scripts.length; i++) { if (typeof this.scripts[i] === 'function') this.scripts[i](this, dt) }
      if (this.physicsBody) { this.x = this.physicsBody.x; this.y = this.physicsBody.y }
      for (var i = 0; i < this.children.length; i++) this.children[i].update(dt)
    }

    draw (ctx) {
      if (!this._alive || !this.visible) return
      var sp = this.sprite || {}
      ctx.save()
      ctx.translate(this.x + this.width * this.originX, this.y + this.height * this.originY)
      ctx.rotate(this.rotation)
      ctx.scale(this.scaleX, this.scaleY)

      if (sp.type === 'image' && sp.image) {
        ctx.drawImage(sp.image, -this.width * this.originX, -this.height * this.originY, this.width, this.height)
      } else if (sp.type === 'circle') {
        ctx.fillStyle = sp.color || '#fff'
        ctx.beginPath(); ctx.arc(0, 0, Math.min(this.width, this.height) / 2, 0, Math.PI * 2); ctx.fill()
        if (sp.stroke) { ctx.strokeStyle = sp.stroke; ctx.lineWidth = sp.lineWidth || 1; ctx.stroke() }
      } else if (sp.type === 'triangle') {
        ctx.fillStyle = sp.color || '#fff'
        ctx.beginPath(); ctx.moveTo(0, -this.height / 2); ctx.lineTo(-this.width / 2, this.height / 2); ctx.lineTo(this.width / 2, this.height / 2); ctx.closePath(); ctx.fill()
        if (sp.stroke) { ctx.strokeStyle = sp.stroke; ctx.lineWidth = sp.lineWidth || 1; ctx.stroke() }
      } else if (sp.type === 'star') {
        ctx.fillStyle = sp.color || '#fff'
        var spikes = sp.spikes || 5, outerR = Math.min(this.width, this.height) / 2, innerR = outerR * 0.4
        ctx.beginPath()
        for (var i = 0; i < spikes * 2; i++) {
          var r = i % 2 === 0 ? outerR : innerR, ang = (i * Math.PI) / spikes - Math.PI / 2
          i === 0 ? ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r) : ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r)
        }
        ctx.closePath(); ctx.fill()
      } else if (sp.type === 'text') {
        ctx.fillStyle = sp.color || '#fff'
        ctx.font = (sp.fontSize || 14) + 'px ' + (sp.fontFamily || 'monospace')
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        ctx.fillText(sp.text || '', 0, 0)
      } else {
        ctx.fillStyle = sp.color || '#fff'
        ctx.fillRect(-this.width * this.originX, -this.height * this.originY, this.width, this.height)
        if (sp.stroke) { ctx.strokeStyle = sp.stroke; ctx.lineWidth = sp.lineWidth || 1; ctx.strokeRect(-this.width * this.originX, -this.height * this.originY, this.width, this.height) }
      }

      ctx.restore()
      for (var i = 0; i < this.children.length; i++) this.children[i].draw(ctx)
    }

    destroy () { this._alive = false; if (this.physicsBody) this.physicsBody.active = false; for (var i = 0; i < this.children.length; i++) this.children[i].destroy() }
  }
  VENGIANCE_Entity._nextId = 1

  /* ================================================================== */
  /*  VENGIANCE_InputMapper — Key bindings, actions, touch               */
  /* ================================================================== */

  window.VENGIANCE_InputMapper = class VENGIANCE_InputMapper {
    constructor () {
      this._bindings = {}
      this._actionState = {}
      this._actionJustPressed = {}
      this._keys = {}
      this._prevKeys = {}
      this.mouse = { x: 0, y: 0, gameX: 0, gameY: 0, buttons: {} }
      this._onKeyDown = this._onKeyDown.bind(this)
      this._onKeyUp = this._onKeyUp.bind(this)
      this._onMouseMove = this._onMouseMove.bind(this)
      this._onMouseDown = this._onMouseDown.bind(this)
      this._onMouseUp = this._onMouseUp.bind(this)
    }

    setKeyBinding (keyCode, actionName) { this._bindings[keyCode] = actionName }
    removeKeyBinding (keyCode) { delete this._bindings[keyCode] }

    isAction (actionName) { return this._actionState[actionName] || false }
    isActionPressed (actionName) { return this._actionJustPressed[actionName] || false }

    attach (canvas) {
      document.addEventListener('keydown', this._onKeyDown)
      document.addEventListener('keyup', this._onKeyUp)
      if (canvas) {
        canvas.addEventListener('mousemove', this._onMouseMove)
        canvas.addEventListener('mousedown', this._onMouseDown)
        canvas.addEventListener('mouseup', this._onMouseUp)
      }
    }

    detach () {
      document.removeEventListener('keydown', this._onKeyDown)
      document.removeEventListener('keyup', this._onKeyUp)
      window.removeEventListener('mousemove', this._onMouseMove)
      window.removeEventListener('mouseup', this._onMouseUp)
    }

    _onKeyDown (e) {
      this._keys[e.code] = true
      var action = this._bindings[e.code]
      if (action) { e.preventDefault(); this._actionState[action] = true; this._actionJustPressed[action] = true }
    }

    _onKeyUp (e) {
      this._keys[e.code] = false
      var action = this._bindings[e.code]
      if (action) this._actionState[action] = false
    }

    _onMouseMove (e) {
      this.mouse.x = e.clientX; this.mouse.y = e.clientY
    }

    _onMouseDown (e) { this.mouse.buttons[e.button] = true }
    _onMouseUp (e) { this.mouse.buttons[e.button] = false }

    setGameMouse (gameX, gameY) { this.mouse.gameX = gameX; this.mouse.gameY = gameY }

    update () {
      for (var key in this._actionJustPressed) this._actionJustPressed[key] = false
    }

    isKeyDown (code) { return this._keys[code] || false }
  }

  /* ================================================================== */
  /*  VENGIANCE_ParticleEmitter2D — Simple 2D particle system            */
  /* ================================================================== */

  window.VENGIANCE_ParticleEmitter2D = class VENGIANCE_ParticleEmitter2D {
    constructor (x, y, config) {
      this.x = x; this.y = y
      this.config = Object.assign({
        rate: 50, lifetime: 1, speed: 100, speedVar: 50,
        angle: -Math.PI / 2, angleSpread: Math.PI / 4,
        startSize: 4, endSize: 1,
        startColor: '#fff', endColor: 'rgba(255,255,255,0)',
        gravity: 200, emit: true, maxParticles: 500,
      }, config || {})
      this.particles = []
      this._accum = 0
    }

    update (dt) {
      if (this.config.emit) {
        this._accum += dt * this.config.rate
        while (this._accum >= 1 && this.particles.length < this.config.maxParticles) { this._emit(); this._accum-- }
      }
      for (var i = this.particles.length - 1; i >= 0; i--) {
        var p = this.particles[i]; p.life += dt
        if (p.life >= p.maxLife) { this.particles.splice(i, 1); continue }
        p.vy += this.config.gravity * dt; p.x += p.vx * dt; p.y += p.vy * dt
        var t = p.life / p.maxLife; p.size = this.config.startSize + (this.config.endSize - this.config.startSize) * t
        p.alpha = 1 - t
      }
    }

    _emit () {
      var ang = this.config.angle + (Math.random() - 0.5) * this.config.angleSpread
      var spd = this.config.speed + (Math.random() - 0.5) * this.config.speedVar
      this.particles.push({ x: this.x, y: this.y, vx: Math.cos(ang) * spd, vy: Math.sin(ang) * spd, size: this.config.startSize, life: 0, maxLife: this.config.lifetime * (0.5 + Math.random() * 0.5), alpha: 1 })
    }

    draw (ctx) {
      for (var i = 0; i < this.particles.length; i++) {
        var p = this.particles[i]; ctx.globalAlpha = p.alpha; ctx.fillStyle = p.startColor || '#fff'
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(p.size, 0.5), 0, Math.PI * 2); ctx.fill()
      }
      ctx.globalAlpha = 1
    }

    burst (count) {
      count = count || 20
      for (var i = 0; i < count && this.particles.length < this.config.maxParticles; i++) this._emit()
    }

    setPosition (x, y) { this.x = x; this.y = y }
  }

  /* ================================================================== */
  /*  VENGIANCE_TileMap — Grid-based tile renderer                       */
  /* ================================================================== */

  window.VENGIANCE_TileMap = class VENGIANCE_TileMap {
    constructor (tiles, tileSize, tileSet) {
      this.tiles = tiles || []
      this.tileSize = tileSize || 32
      this.tileSet = tileSet || {}
      this.x = 0; this.y = 0
      this.visible = true
    }

    draw (ctx) {
      if (!this.visible) return
      for (var row = 0; row < this.tiles.length; row++) {
        for (var col = 0; col < this.tiles[row].length; col++) {
          var tile = this.tiles[row][col]
          if (tile === 0 || tile === undefined) continue
          var tx = this.x + col * this.tileSize, ty = this.y + row * this.tileSize
          if (this.tileSet[tile]) {
            ctx.fillStyle = this.tileSet[tile]; ctx.fillRect(tx, ty, this.tileSize, this.tileSize)
            ctx.strokeStyle = 'rgba(0,0,0,0.1)'; ctx.lineWidth = 0.5; ctx.strokeRect(tx, ty, this.tileSize, this.tileSize)
          }
        }
      }
    }

    getTile (col, row) {
      if (row < 0 || row >= this.tiles.length || col < 0 || col >= this.tiles[row].length) return 0
      return this.tiles[row][col]
    }

    setTile (col, row, value) {
      if (row >= 0 && row < this.tiles.length && col >= 0 && col < this.tiles[row].length) this.tiles[row][col] = value
    }
  }

  /* ================================================================== */
  /*  VENGIANCE_GameTemplates — 5 scaffold-able games                    */
  /* ================================================================== */

  window.VENGIANCE_GameTemplates = {
    _templates: {},

    register: function (name, tmpl) { this._templates[name] = tmpl },

    get: function (name) { return this._templates[name] || null },

    list: function () {
      var names = []
      for (var key in this._templates) names.push(key)
      return names
    },

    getAllMeta: function () {
      var result = []
      for (var key in this._templates) {
        var t = this._templates[key]
        result.push({ name: key, description: t.description, difficulty: t.difficulty, canvasW: t.canvasW, canvasH: t.canvasH })
      }
      return result
    },

    scaffold: function (name, physics, entityList) {
      var tmpl = this._templates[name]
      if (!tmpl) return null
      entityList.length = 0
      physics.clear()
      return tmpl.scaffold(physics, entityList)
    },
  }

  /* ---------- Pong ---------- */
  ;(function () {
    var tmpl = {
      name: 'Pong',
      description: 'Classic 2-player paddle ball game with AI opponent',
      difficulty: 'Easy',
      canvasW: 800,
      canvasH: 500,

      scaffold: function (physics, entities) {
        physics.useWorldBounds = false
        physics.gravityX = 0; physics.gravityY = 0

        var state = { score1: 0, score2: 0, serving: true, serveDir: 1 }
        var pw = 10, ph = 80, bw = 16

        // Paddle 1 (player, left)
        var p1 = new window.VENGIANCE_Entity({ x: 30, y: 210, width: pw, height: ph, name: 'paddle1', sprite: { type: 'rect', color: '#6af', stroke: '#8cf' } })
        var pb1 = physics.addBody({ x: 30, y: 210, w: pw, h: ph, static: true })
        p1.physicsBody = pb1; pb1.userData = { entity: p1 }

        // Paddle 2 (AI, right)
        var p2 = new window.VENGIANCE_Entity({ x: 760, y: 210, width: pw, height: ph, name: 'paddle2', sprite: { type: 'rect', color: '#f66', stroke: '#f88' } })
        var pb2 = physics.addBody({ x: 760, y: 210, w: pw, h: ph, static: true })
        p2.physicsBody = pb2; pb2.userData = { entity: p2 }

        // Ball
        var ball = new window.VENGIANCE_Entity({ x: 400, y: 250, width: bw, height: bw, name: 'ball', sprite: { type: 'circle', color: '#fff' } })
        var ballB = physics.addBody({ x: 400, y: 250, w: bw, h: bw, shape: 'circle', radius: bw / 2, restitution: 1, friction: 0, mass: 1 })
        ball.physicsBody = ballB; ballB.userData = { entity: ball }

        entities.push(p1, p2, ball)

        function serve () {
          state.serving = true
          ballB.x = 400 - bw / 2; ballB.y = 250 - bw / 2
          ballB.vx = 0; ballB.vy = 0
        }

        serve()

        return {
          state: state,
          entities: entities,
          update: function (dt, input) {
            // Player input
            if (input.isAction('up')) pb1.y = Math.max(0, pb1.y - 350 * dt)
            if (input.isAction('down')) pb1.y = Math.min(420, pb1.y + 350 * dt)
            p1.x = pb1.x; p1.y = pb1.y

            // AI
            var targetY = ballB.y - ph / 2 + bw
            var diff = targetY - pb2.y
            if (Math.abs(diff) > 10) pb2.y += Math.sign(diff) * 250 * dt
            pb2.y = Math.max(0, Math.min(420, pb2.y))
            p2.x = pb2.x; p2.y = pb2.y

            // Serve
            if (state.serving) {
              if (input.isActionPressed('fire') || input.isActionPressed('up') || input.isActionPressed('down')) {
                state.serving = false
                ballB.vx = (state.serveDir === 1 ? 300 : -300); ballB.vy = (Math.random() - 0.5) * 200
                state.serveDir *= -1
                ballB.x = 400 - bw / 2; ballB.y = 250 - bw / 2
              }
              return
            }

            // Ball bounce off top/bottom
            if (ballB.y <= 0) { ballB.y = 0; ballB.vy = Math.abs(ballB.vy) }
            if (ballB.y + bw >= 500) { ballB.y = 500 - bw; ballB.vy = -Math.abs(ballB.vy) }

            // Scoring
            if (ballB.x < -bw) { state.score2++; serve() }
            if (ballB.x > 800) { state.score1++; serve() }
          },
          render: function (ctx, w, h) {
            // Center line
            ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 2; ctx.setLineDash([8, 8])
            ctx.beginPath(); ctx.moveTo(w / 2, 0); ctx.lineTo(w / 2, h); ctx.stroke()
            ctx.setLineDash([])
            // Score
            ctx.font = 'bold 48px monospace'; ctx.textAlign = 'center'; ctx.textBaseline = 'top'
            ctx.fillStyle = 'rgba(255,255,255,0.2)'; ctx.fillText(state.score1, w / 2 - 80, 20)
            ctx.fillText(state.score2, w / 2 + 80, 20)
          },
          reset: function () { state.score1 = 0; state.score2 = 0; serve() },
        }
      },
    }
    window.VENGIANCE_GameTemplates.register('Pong', tmpl)
  })()

  /* ---------- Breakout ---------- */
  ;(function () {
    var tmpl = {
      name: 'Breakout',
      description: 'Break bricks with a bouncing ball and paddle',
      difficulty: 'Medium',
      canvasW: 640,
      canvasH: 800,

      scaffold: function (physics, entities) {
        physics.useWorldBounds = false
        physics.gravityX = 0; physics.gravityY = 0

        var state = { score: 0, lives: 3, launched: false, bricksLeft: 0 }
        var pw = 100, ph = 14, bw = 14

        // Paddle
        var paddle = new window.VENGIANCE_Entity({ x: 270, y: 750, width: pw, height: ph, name: 'paddle', sprite: { type: 'rect', color: '#6af' } })
        var paddleB = physics.addBody({ x: 270, y: 750, w: pw, h: ph, static: true })
        paddle.physicsBody = paddleB; paddleB.userData = { entity: paddle }

        // Ball
        var ball = new window.VENGIANCE_Entity({ x: 320 - bw / 2, y: 730, width: bw, height: bw, name: 'ball', sprite: { type: 'circle', color: '#fff' } })
        var ballB = physics.addBody({ x: 320 - bw / 2, y: 730, w: bw, h: bw, shape: 'circle', radius: bw / 2, restitution: 1, friction: 0, mass: 1 })
        ball.physicsBody = ballB; ballB.userData = { entity: ball }

        entities.push(paddle, ball)

        // Bricks
        var brickW = 52, brickH = 20, cols = 12, rows = 7
        var brickColors = { 1: '#f66', 2: '#fa0', 3: '#ff0', 4: '#0f0', 5: '#0af', 6: '#66f', 7: '#f0f' }
        for (var r = 0; r < rows; r++) {
          for (var c = 0; c < cols; c++) {
            var bx = c * (brickW + 3) + 15, by = r * (brickH + 3) + 50
            var hp = rows - r // stronger at bottom
            var brick = new window.VENGIANCE_Entity({ x: bx, y: by, width: brickW, height: brickH, name: 'brick', sprite: { type: 'rect', color: brickColors[r + 1] || '#fff' }, userData: { hp: hp } })
            var brickB = physics.addBody({ x: bx, y: by, w: brickW, h: brickH, static: true, tags: ['brick'], userData: { entity: brick, hp: hp } })
            brick.physicsBody = brickB
            entities.push(brick)
            state.bricksLeft++
          }
        }

        return {
          state: state,
          entities: entities,
          update: function (dt, input) {
            // Paddle movement
            if (input.isAction('left')) { paddleB.x = Math.max(0, paddleB.x - 400 * dt) }
            if (input.isAction('right')) { paddleB.x = Math.min(540, paddleB.x + 400 * dt) }
            paddle.x = paddleB.x; paddle.y = paddleB.y

            if (!state.launched) {
              ballB.x = paddleB.x + pw / 2 - bw / 2; ballB.y = paddleB.y - bw
              ball.x = ballB.x; ball.y = ballB.y
              if (input.isActionPressed('fire')) {
                state.launched = true
                ballB.vx = (Math.random() - 0.5) * 200; ballB.vy = -350
              }
              return
            }

            // Ball bounds
            if (ballB.x < 0) { ballB.x = 0; ballB.vx = Math.abs(ballB.vx) }
            if (ballB.x + bw > 640) { ballB.x = 640 - bw; ballB.vx = -Math.abs(ballB.vx) }
            if (ballB.y < 0) { ballB.y = 0; ballB.vy = Math.abs(ballB.vy) }
            if (ballB.y > 800) {
              state.lives--
              state.launched = false
              if (state.lives <= 0) { state.launched = false }
            }

            // Brick collisions via physics collision callback
            for (var i = 0; i < physics.collisions.length; i++) {
              var col = physics.collisions[i]
              if (col.a.tags.indexOf('brick') !== -1 && col.b === ballB || col.b.tags.indexOf('brick') !== -1 && col.a === ballB) {
                var brickBody = col.a.tags.indexOf('brick') !== -1 ? col.a : col.b
                if (brickBody.active === false) continue
                brickBody.active = false
                var e = brickBody.userData.entity
                if (e) e.destroy()
                state.score += 10
                state.bricksLeft--
              }
            }
          },
          render: function (ctx, w, h) {
            ctx.font = 'bold 16px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'
            ctx.fillStyle = '#fff'; ctx.fillText('Score: ' + state.score, 10, 10)
            ctx.textAlign = 'right'; ctx.fillText('Lives: ' + state.lives, w - 10, 10)
            if (state.lives <= 0) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#f66'
              ctx.fillText('GAME OVER', w / 2, h / 2 - 20)
              ctx.font = '16px monospace'; ctx.fillStyle = '#aaa'
              ctx.fillText('Press Play to restart', w / 2, h / 2 + 20)
            }
            if (state.bricksLeft <= 0 && state.lives > 0) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#0f0'
              ctx.fillText('YOU WIN!', w / 2, h / 2 - 20)
            }
          },
          reset: function () { state.score = 0; state.lives = 3; state.launched = false; state.bricksLeft = 0 },
        }
      },
    }
    window.VENGIANCE_GameTemplates.register('Breakout', tmpl)
  })()

  /* ---------- Platformer ---------- */
  ;(function () {
    var tmpl = {
      name: 'Platformer',
      description: 'Jump and run across platforms, avoid enemies, collect coins',
      difficulty: 'Medium',
      canvasW: 800,
      canvasH: 500,

      scaffold: function (physics, entities) {
        physics.useWorldBounds = false
        physics.gravityX = 0; physics.gravityY = 1200

        var state = { score: 0, lives: 3, dead: false, won: false }

        // Player
        var player = new window.VENGIANCE_Entity({ x: 50, y: 350, width: 28, height: 36, name: 'player', sprite: { type: 'rect', color: '#6af' } })
        var playerB = physics.addBody({ x: 50, y: 350, w: 28, h: 36, mass: 1, restitution: 0, friction: 0.5 })
        player.physicsBody = playerB; playerB.userData = { entity: player };
        (function () { var canJump = true, jumpTimer = 0
          player.scripts.push(function (self, dt) {
            if (state.dead || state.won) return
            var onGround = false
            for (var i = 0; i < physics.collisions.length; i++) {
              if (physics.collisions[i].a === playerB || physics.collisions[i].b === playerB) {
                var other = physics.collisions[i].a === playerB ? physics.collisions[i].b : physics.collisions[i].a
                if (physics.collisions[i].normal.y < 0) onGround = true
                if (other.tags.indexOf('enemy') !== -1) { state.dead = true; state.lives-- }
                if (other.tags.indexOf('coin') !== -1 && other.active) { other.active = false; state.score += 10; var oe = other.userData.entity; if (oe) oe.destroy() }
                if (other.tags.indexOf('goal') !== -1) { state.won = true }
              }
            }
            if (onGround) { canJump = true; jumpTimer = 0 } else { jumpTimer += dt }
            if (input.isAction('left')) playerB.vx = -250
            else if (input.isAction('right')) playerB.vx = 250
            else playerB.vx *= 0.7
            if (input.isActionPressed('jump') && canJump) { playerB.vy = -500; canJump = false }
            if (jumpTimer > 0.2) canJump = false
          })
        })()

        var input = { _actions: {} }
        input.isAction = function (a) { return this._actions[a] || false }
        input.isActionPressed = function (a) { return false }

        entities.push(player)

        // Ground
        function addPlatform (x, y, w, h) {
          var plat = new window.VENGIANCE_Entity({ x: x, y: y, width: w, height: h, name: 'platform', sprite: { type: 'rect', color: '#4a4' } })
          var platB = physics.addBody({ x: x, y: y, w: w, h: h, static: true })
          plat.physicsBody = platB; entities.push(plat)
        }

        addPlatform(0, 470, 800, 30)
        addPlatform(100, 360, 120, 16)
        addPlatform(320, 300, 120, 16)
        addPlatform(550, 360, 120, 16)
        addPlatform(200, 220, 100, 16)
        addPlatform(450, 200, 100, 16)
        addPlatform(680, 280, 100, 16)

        // Enemies
        function addEnemy (x, y) {
          var e = new window.VENGIANCE_Entity({ x: x, y: y, width: 24, height: 24, name: 'enemy', sprite: { type: 'circle', color: '#f44' } })
          var eb = physics.addBody({ x: x, y: y, w: 24, h: 24, shape: 'circle', radius: 12, mass: 1, restitution: 0.3, tags: ['enemy'] })
          e.physicsBody = eb; eb.userData = { entity: e, dir: 1, speed: 60 + Math.random() * 40 }
          entities.push(e)
        }
        addEnemy(150, 348)
        addEnemy(380, 288)
        addEnemy(500, 348)

        // Coins
        function addCoin (x, y) {
          var c = new window.VENGIANCE_Entity({ x: x, y: y, width: 14, height: 14, name: 'coin', sprite: { type: 'circle', color: '#ff0' } })
          var cb = physics.addBody({ x: x, y: y, w: 14, h: 14, shape: 'circle', radius: 7, static: true, tags: ['coin'] })
          c.physicsBody = cb; cb.userData = { entity: c }; entities.push(c)
        }
        addCoin(130, 340); addCoin(160, 340); addCoin(350, 280); addCoin(370, 280)
        addCoin(230, 200); addCoin(260, 200); addCoin(480, 180); addCoin(510, 180)
        addCoin(600, 340); addCoin(700, 260)

        // Goal
        var goal = new window.VENGIANCE_Entity({ x: 750, y: 440, width: 30, height: 30, name: 'goal', sprite: { type: 'star', color: '#0f0' } })
        var goalB = physics.addBody({ x: 750, y: 440, w: 30, h: 30, static: true, tags: ['goal'] })
        goal.physicsBody = goalB; entities.push(goal)

        return {
          state: state,
          entities: entities,
          setInput: function (act) { input._actions = act },
          update: function (dt, inputMapper) {
            input._actions = {}
            if (inputMapper) {
              input._actions['left'] = inputMapper.isAction('left')
              input._actions['right'] = inputMapper.isAction('right')
              input._actions['jump'] = inputMapper.isAction('jump')
            }
            // Update enemy movement
            for (var i = 0; i < entities.length; i++) {
              var e = entities[i]; if (e.physicsBody && e.physicsBody.tags.indexOf('enemy') !== -1) {
                var ud = e.physicsBody.userData
                e.physicsBody.x += ud.dir * ud.speed * dt
                if (e.physicsBody.x < 50 || e.physicsBody.x > 700) ud.dir *= -1
                e.x = e.physicsBody.x
              }
            }
            // Camera follow
            if (player) { camera.x = Math.max(0, Math.min(800 - 800, player.x - 300)) }
          },
          render: function (ctx, w, h) {
            // Camera offset: c.x
            ctx.font = '14px monospace'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'
            ctx.fillText('Score: ' + state.score + '  Lives: ' + state.lives + '  Coins: ' + state.score / 10, 10, 10)
            // Shadow for platforms
            ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, h - 10, w, 10)
            if (state.dead) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#f66'
              ctx.fillText('GAME OVER', w / 2, h / 2 - 20)
            }
            if (state.won) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#0f0'
              ctx.fillText('YOU WIN!', w / 2, h / 2 - 20)
            }
          },
          reset: function () { state.score = 0; state.lives = 3; state.dead = false; state.won = false },
        }
      },
    }
    window.VENGIANCE_GameTemplates.register('Platformer', tmpl)
  })()

  /* ---------- Snake ---------- */
  ;(function () {
    var tmpl = {
      name: 'Snake',
      description: 'Classic snake: grow by eating food, avoid walls and self',
      difficulty: 'Easy',
      canvasW: 500,
      canvasH: 500,

      scaffold: function (physics, entities) {
        physics.useWorldBounds = false; physics.gravityX = 0; physics.gravityY = 0
        var state = { score: 0, gameOver: false, won: false }
        var gridSize = 20, cols = 25, rows = 25
        var snake = [{ x: 12, y: 12 }], dir = { x: 1, y: 0 }, nextDir = { x: 1, y: 0 }
        var growPending = 0, moveTimer = 0, moveInterval = 0.15
        var food = { x: 18, y: 10 }

        // Food entity (visual)
        var foodEnt = new window.VENGIANCE_Entity({ x: food.x * gridSize, y: food.y * gridSize, width: gridSize, height: gridSize, name: 'food', sprite: { type: 'circle', color: '#f44' } })
        entities.push(foodEnt)

        // Spawn food helper
        function spawnFood () {
          var occupied = {}
          for (var i = 0; i < snake.length; i++) occupied[snake[i].x + ',' + snake[i].y] = true
          var fx, fy, attempts = 0
          do { fx = Math.floor(Math.random() * cols); fy = Math.floor(Math.random() * rows); attempts++ }
          while (occupied[fx + ',' + fy] && attempts < 200)
          food.x = fx; food.y = fy; foodEnt.x = fx * gridSize; foodEnt.y = fy * gridSize
        }

        return {
          state: state,
          entities: entities,
          update: function (dt, input) {
            if (state.gameOver) return

            // Input
            if (input.isActionPressed('up') && dir.y === 0) { nextDir = { x: 0, y: -1 } }
            if (input.isActionPressed('down') && dir.y === 0) { nextDir = { x: 0, y: 1 } }
            if (input.isActionPressed('left') && dir.x === 0) { nextDir = { x: -1, y: 0 } }
            if (input.isActionPressed('right') && dir.x === 0) { nextDir = { x: 1, y: 0 } }

            moveTimer += dt
            if (moveTimer < moveInterval) return
            moveTimer = 0
            dir = nextDir

            var head = { x: snake[0].x + dir.x, y: snake[0].y + dir.y }
            if (head.x < 0 || head.x >= cols || head.y < 0 || head.y >= rows) { state.gameOver = true; return }
            for (var i = 0; i < snake.length; i++) {
              if (snake[i].x === head.x && snake[i].y === head.y) { state.gameOver = true; return }
            }

            snake.unshift(head)
            if (growPending > 0) { growPending-- }
            else { snake.pop() }

            if (head.x === food.x && head.y === food.y) { state.score += 10; growPending++; spawnFood() }
            if (state.score >= 100) state.won = true

            // Update visual positions (segments)
            for (var i = 0; i < entities.length; i++) {
              if (entities[i].name === 'snakeSeg') {
                var idx = entities[i].userData.segIndex
                if (idx < snake.length) { entities[i].x = snake[idx].x * gridSize; entities[i].y = snake[idx].y * gridSize; entities[i].visible = true }
                else entities[i].visible = false
              }
            }
          },
          render: function (ctx, w, h) {
            // Grid
            ctx.strokeStyle = 'rgba(255,255,255,0.03)'; ctx.lineWidth = 0.5
            for (var x = 0; x <= w; x += gridSize) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke() }
            for (var y = 0; y <= h; y += gridSize) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke() }
            // Snake segments
            for (var i = 0; i < snake.length; i++) {
              ctx.fillStyle = i === 0 ? '#4f4' : '#2a2'
              ctx.fillRect(snake[i].x * gridSize + 1, snake[i].y * gridSize + 1, gridSize - 2, gridSize - 2)
            }
            // Score
            ctx.font = 'bold 16px monospace'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'
            ctx.fillText('Score: ' + state.score, 10, 10)
            if (state.gameOver) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#f66'
              ctx.fillText('GAME OVER', w / 2, h / 2 - 20); ctx.font = '16px monospace'; ctx.fillStyle = '#aaa'
              ctx.fillText('Press Play to restart', w / 2, h / 2 + 20)
            }
            if (state.won) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#0f0'
              ctx.fillText('YOU WIN!', w / 2, h / 2 - 20)
            }
          },
          reset: function () {
            state.score = 0; state.gameOver = false; state.won = false
            snake.length = 0; snake.push({ x: 12, y: 12 })
            dir = { x: 1, y: 0 }; nextDir = { x: 1, y: 0 }; growPending = 0; moveTimer = 0
            spawnFood()
          },
        }
      },
    }
    window.VENGIANCE_GameTemplates.register('Snake', tmpl)
  })()

  /* ---------- Space Shooter ---------- */
  ;(function () {
    var tmpl = {
      name: 'Space Shooter',
      description: 'Blast alien ships, avoid enemies, survive as long as possible',
      difficulty: 'Medium',
      canvasW: 600,
      canvasH: 800,

      scaffold: function (physics, entities) {
        physics.useWorldBounds = true; physics.worldBounds = { x: 0, y: 0, w: 600, h: 800 }
        physics.gravityX = 0; physics.gravityY = 0

        var state = { score: 0, lives: 3, wave: 1, gameOver: false, won: false }
        var fireTimer = 0, fireInterval = 0.25, enemyTimer = 0, enemyInterval = 2, enemyBulletTimer = 0

        // Player
        var player = new window.VENGIANCE_Entity({ x: 280, y: 720, width: 36, height: 36, name: 'player', sprite: { type: 'triangle', color: '#6af' } })
        var playerB = physics.addBody({ x: 280, y: 720, w: 36, h: 36, static: true, tags: ['player'] })
        player.physicsBody = playerB; playerB.userData = { entity: player }
        entities.push(player)

        // Bullet system
        var bullets = []
        function fireBullet (x, y, vx, vy, isEnemy) {
          var bw = 6, bh = 12
          var b = new window.VENGIANCE_Entity({ x: x, y: y, width: bw, height: bh, name: 'bullet', sprite: { type: 'rect', color: isEnemy ? '#f44' : '#ff0' } })
          var bb = physics.addBody({ x: x, y: y, w: bw, h: bh, vx: vx, vy: vy, mass: 0.1, restitution: 0, friction: 0, tags: isEnemy ? ['enemyBullet'] : ['bullet'] })
          b.physicsBody = bb; bb.userData = { entity: b, isEnemy: isEnemy }
          entities.push(b); bullets.push(bb)
        }

        // Enemy management
        var enemies = []
        function spawnEnemy () {
          var ew = 32, eh = 32, ex = 10 + Math.random() * 540
          var e = new window.VENGIANCE_Entity({ x: ex, y: -eh, width: ew, height: eh, name: 'enemy', sprite: { type: 'rect', color: '#f44' } })
          var eb = physics.addBody({ x: ex, y: -eh, w: ew, h: eh, vx: (Math.random() - 0.5) * 50, vy: 60 + Math.random() * 40, mass: 1, restitution: 0.3, friction: 0, tags: ['enemy'] })
          e.physicsBody = eb; eb.userData = { entity: e }
          entities.push(e); enemies.push(eb)
        }

        return {
          state: state,
          entities: entities,
          update: function (dt, input) {
            if (state.gameOver) return

            // Player movement
            if (input.isAction('left')) { playerB.x = Math.max(0, playerB.x - 350 * dt) }
            if (input.isAction('right')) { playerB.x = Math.min(564, playerB.x + 350 * dt) }
            if (input.isAction('up')) { playerB.y = Math.max(0, playerB.y - 300 * dt) }
            if (input.isAction('down')) { playerB.y = Math.min(764, playerB.y + 300 * dt) }
            player.x = playerB.x; player.y = playerB.y

            // Fire
            fireTimer += dt
            if (input.isAction('fire') && fireTimer >= fireInterval) {
              fireTimer = 0; fireBullet(playerB.x + 15, playerB.y, 0, -600, false)
            }

            // Enemy spawning
            enemyTimer += dt
            if (enemyTimer >= enemyInterval) {
              enemyTimer = 0; var count = Math.min(state.wave + 1, 8)
              for (var i = 0; i < count; i++) spawnEnemy()
            }

            // Enemy bullets
            enemyBulletTimer += dt
            if (enemyBulletTimer >= 1.5) {
              enemyBulletTimer = 0
              for (var i = 0; i < enemies.length; i++) {
                var eb2 = enemies[i]; if (!eb2.active) continue
                fireBullet(eb2.x + 14, eb2.y + 32, 0, 300, true)
              }
            }

            // Cleanup off-screen bullets and enemies
            for (var i = entities.length - 1; i >= 0; i--) {
              var e = entities[i]
              if (e.name === 'bullet' && (e.y < -50 || e.y > 850 || e.x < -50 || e.x > 650)) { e.destroy(); entities.splice(i, 1) }
              if (e.name === 'enemy' && e.y > 850) { e.destroy(); entities.splice(i, 1) }
            }

            // Collision handling
            for (var ci = 0; ci < physics.collisions.length; ci++) {
              var col = physics.collisions[ci]
              // Bullet hits enemy
              if (col.a.tags.indexOf('bullet') !== -1 && col.b.tags.indexOf('enemy') !== -1 ||
                  col.b.tags.indexOf('bullet') !== -1 && col.a.tags.indexOf('enemy') !== -1) {
                var bulletBody = col.a.tags.indexOf('bullet') !== -1 ? col.a : col.b
                var enemyBody = col.a.tags.indexOf('enemy') !== -1 ? col.a : col.b
                if (bulletBody.active && enemyBody.active) {
                  bulletBody.active = false; var be = bulletBody.userData.entity; if (be) be.destroy()
                  enemyBody.active = false; var ee = enemyBody.userData.entity; if (ee) ee.destroy()
                  state.score += 100
                }
              }
              // Enemy hits player
              if (col.a.tags.indexOf('enemy') !== -1 && col.b.tags.indexOf('player') !== -1 ||
                  col.b.tags.indexOf('enemy') !== -1 && col.a.tags.indexOf('player') !== -1) {
                var enemyBody2 = col.a.tags.indexOf('enemy') !== -1 ? col.a : col.b
                if (enemyBody2.active) {
                  enemyBody2.active = false; var ee2 = enemyBody2.userData.entity; if (ee2) ee2.destroy()
                  state.lives--
                  if (state.lives <= 0) state.gameOver = true
                }
              }
              // Enemy bullet hits player
              if (col.a.tags.indexOf('enemyBullet') !== -1 && col.b.tags.indexOf('player') !== -1 ||
                  col.b.tags.indexOf('enemyBullet') !== -1 && col.a.tags.indexOf('player') !== -1) {
                var eb3 = col.a.tags.indexOf('enemyBullet') !== -1 ? col.a : col.b
                if (eb3.active) {
                  eb3.active = false; var be3 = eb3.userData.entity; if (be3) be3.destroy()
                  state.lives--
                  if (state.lives <= 0) state.gameOver = true
                }
              }
            }

            // Wave progression
            if (state.score > 0 && state.score % 1000 < 100 * dt) { state.wave++; enemyInterval = Math.max(0.5, 2 - state.wave * 0.15) }
          },
          render: function (ctx, w, h) {
            // Stars background
            ctx.fillStyle = '#0a0a1a'; ctx.fillRect(0, 0, w, h)
            // Score and lives
            ctx.font = 'bold 16px monospace'; ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'top'
            ctx.fillText('Score: ' + state.score + '  Wave: ' + state.wave, 10, 10)
            ctx.textAlign = 'right'; ctx.fillText('Lives: ' + state.lives, w - 10, 10)
            if (state.gameOver) {
              ctx.textAlign = 'center'; ctx.font = 'bold 36px monospace'; ctx.fillStyle = '#f66'
              ctx.fillText('GAME OVER', w / 2, h / 2 - 20); ctx.font = '16px monospace'; ctx.fillStyle = '#aaa'
              ctx.fillText('Final Score: ' + state.score, w / 2, h / 2 + 20)
              ctx.fillText('Press Play to restart', w / 2, h / 2 + 44)
            }
          },
          reset: function () { state.score = 0; state.lives = 3; state.wave = 1; state.gameOver = false; enemies.length = 0; bullets.length = 0; fireTimer = 0; enemyTimer = 0; enemyBulletTimer = 0; enemyInterval = 2 },
        }
      },
    }
    window.VENGIANCE_GameTemplates.register('Space Shooter', tmpl)
  })()

  const DEFAULT_WIDTH = 1920
  const DEFAULT_HEIGHT = 1080

  const RESOLUTIONS = {
    Quarter: 0.25,
    Half: 0.5,
    Full: 1.0,
    '2x': 2.0,
  }

  const DEVICE_FRAMES = {
    phone: { width: 375, height: 812, label: 'Phone' },
    tablet: { width: 768, height: 1024, label: 'Tablet' },
    desktop: { width: 1920, height: 1080, label: 'Desktop' },
    none: null,
  }

  /* ------------------------------------------------------------------ */
  /*  VENGIANCE_GameView                                                 */
  /* ------------------------------------------------------------------ */

  window.VENGIANCE_GameView = class VENGIANCE_GameView {
    constructor () {
      this._container = null
      this._canvas = null
      this._ctx = null
      this._toolbar = null
      this._overlayContainer = null

      /* playback */
      this._playing = false
      this._paused = false
      this._frameStepQueued = false
      this._slowMo = 1.0
      this._resolutionScale = 1.0
      this._aspectLocked = false
      this._pauseOnFocusLoss = true
      this._gridVisible = false
      this._safeAreaVisible = false
      this._deviceFrame = null
      this._fullscreen = false
      this._showPerf = false
      this._showTouch = false

      /* camera */
      this._camera = { x: 0, y: 1.6, z: 5, yaw: 0, pitch: 0 }
      this._keys = {}
      this._prevKeys = {}
      this._mouseDown = false
      this._mouseLocked = false

      /* fps */
      this._fps = 0
      this._frameCount = 0
      this._fpsTime = 0
      this._fpsHistory = []
      this._maxFpsHistory = 120

      /* perf */
      this._drawCalls = 0
      this._triangles = 0

      /* sparkline */
      this._sparklineData = []
      this._sparklineMax = 120

      /* gamepad */
      this._gamepadCheckInterval = null

      /* touch */
      this._touchStick = null
      this._touchButtons = {}
      this._touchContainer = null

      /* screenshot */
      this._screenshotCallback = null

      /* bind */
      this._onKeyDown = this._onKeyDown.bind(this)
      this._onKeyUp = this._onKeyUp.bind(this)
      this._onMouseMove = this._onMouseMove.bind(this)
      this._onMouseDown = this._onMouseDown.bind(this)
      this._onMouseUp = this._onMouseUp.bind(this)
      this._onContextMenu = (e) => e.preventDefault()
      this._onVisibility = this._onVisibility.bind(this)
      this._onGamepad = this._onGamepad.bind(this)
      this._onResize = this._onResize.bind(this)
      this._loop = this._loop.bind(this)
    }

    /* ============================================================== */
    /*  INIT                                                           */
    /* ============================================================== */

    init (container) {
      if (!container || typeof container.appendChild !== 'function') {
        throw new Error('VENGIANCE_GameView.init() requires a valid DOM container')
      }
      this._container = container
      container.style.position = 'relative'
      container.style.overflow = 'hidden'
      container.style.background = '#0a0a0f'

      this._buildStructure()
      this._buildToolbar()
      this._buildOverlays()
      this._setupEvents()
      this._resizeCanvas()
      this.loadGame('Space Shooter')
      this._loop(0)
    }

    /* ============================================================== */
    /*  STRUCTURE                                                      */
    /* ============================================================== */

    _buildStructure () {
      const c = this._container

      /* wrapper */
      this._wrapper = document.createElement('div')
      this._wrapper.className = 'vg-viewport-wrapper'
      Object.assign(this._wrapper.style, {
        position: 'relative',
        width: '100%',
        height: 'calc(100% - 44px)',
        overflow: 'hidden',
        background: '#0d0d14',
      })
      c.appendChild(this._wrapper)

      /* full-viewport canvas */
      this._canvas = document.createElement('canvas')
      this._canvas.className = 'vg-canvas'
      Object.assign(this._canvas.style, {
        display: 'block',
        width: '100%',
        height: '100%',
        cursor: 'crosshair',
        background: '#111118',
      })
      this._ctx = this._canvas.getContext('2d', { alpha: false, desynchronized: true })
      this._ctx.imageSmoothingEnabled = false
      this._wrapper.appendChild(this._canvas)

      /* FPS corner label */
      this._fpsLabel = document.createElement('div')
      this._fpsLabel.className = 'vg-fps'
      Object.assign(this._fpsLabel.style, {
        position: 'absolute',
        top: '6px',
        left: '10px',
        color: '#0f0',
        font: 'bold 13px monospace',
        pointerEvents: 'none',
        textShadow: '0 0 4px #000',
        zIndex: '10',
      })
      this._fpsLabel.textContent = '-- FPS'
      this._wrapper.appendChild(this._fpsLabel)

      /* device-frame overlay */
      this._frameOverlay = document.createElement('div')
      this._frameOverlay.className = 'vg-device-frame'
      Object.assign(this._frameOverlay.style, {
        position: 'absolute',
        top: '50%',
        left: '50%',
        transform: 'translate(-50%,-50%)',
        border: '2px solid rgba(255,255,255,0.12)',
        borderRadius: '4px',
        boxShadow: '0 0 0 9999px rgba(0,0,0,0.55)',
        pointerEvents: 'none',
        display: 'none',
        zIndex: '5',
        transition: 'width 0.25s, height 0.25s',
      })
      this._wrapper.appendChild(this._frameOverlay)

      /* safe-area overlay */
      this._safeCanvas = document.createElement('canvas')
      this._safeCanvas.className = 'vg-safe-canvas'
      Object.assign(this._safeCanvas.style, {
        position: 'absolute',
        top: '0',
        left: '0',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        display: 'none',
        zIndex: '6',
      })
      this._safeCanvas.width = 1920
      this._safeCanvas.height = 1080
      this._wrapper.appendChild(this._safeCanvas)
      this._safeCtx = this._safeCanvas.getContext('2d')
    }

    /* ============================================================== */
    /*  TOOLBAR                                                        */
    /* ============================================================== */

    _buildToolbar () {
      this._toolbar = document.createElement('div')
      this._toolbar.className = 'vg-toolbar'
      Object.assign(this._toolbar.style, {
        display: 'flex',
        alignItems: 'center',
        gap: '4px',
        height: '44px',
        padding: '0 10px',
        background: '#14141e',
        borderTop: '1px solid #2a2a3a',
        font: '13px/1 sans-serif',
        color: '#ccc',
        userSelect: 'none',
        flexWrap: 'wrap',
      })

      const btn = (label, title, cb) => {
        const b = document.createElement('button')
        b.textContent = label
        b.title = title
        Object.assign(b.style, {
          background: '#1e1e2e',
          border: '1px solid #333',
          color: '#ddd',
          padding: '4px 10px',
          borderRadius: '3px',
          cursor: 'pointer',
          font: '12px/1 monospace',
        })
        b.addEventListener('click', cb)
        b.addEventListener('mouseenter', () => { b.style.background = '#2a2a3e' })
        b.addEventListener('mouseleave', () => { b.style.background = '#1e1e2e' })
        this._toolbar.appendChild(b)
        return b
      }

      const sep = () => {
        const s = document.createElement('span')
        s.textContent = '|'
        Object.assign(s.style, { color: '#333', margin: '0 4px', fontSize: '14px' })
        this._toolbar.appendChild(s)
      }

      /* Play / Stop / Pause */
      this._playBtn = btn('\u25B6', 'Play', () => { this._playing = true; this._paused = false; this._updatePlayState() })
      this._stopBtn = btn('\u25A0', 'Stop', () => { this._playing = false; this._paused = false; this._updatePlayState() })
      this._pauseBtn = btn('\u23F8', 'Pause', () => { this._paused = !this._paused; this._updatePlayState() })
      this._stepBtn = btn('Step', 'Frame Step (advance 1 frame)', () => {
        if (this._paused) this._frameStepQueued = true
      })

      sep()

      /* Resolution dropdown */
      const resLabel = document.createElement('span')
      resLabel.textContent = 'Res:'
      Object.assign(resLabel.style, { color: '#888', marginRight: '4px' })
      this._toolbar.appendChild(resLabel)

      this._resSelect = document.createElement('select')
      Object.assign(this._resSelect.style, {
        background: '#1e1e2e',
        border: '1px solid #333',
        color: '#ddd',
        padding: '3px 4px',
        borderRadius: '3px',
        font: '12px/1 monospace',
      })
      Object.keys(RESOLUTIONS).forEach((k) => {
        const opt = document.createElement('option')
        opt.value = k
        opt.textContent = k
        this._resSelect.appendChild(opt)
      })
      this._resSelect.value = 'Full'
      this._resSelect.addEventListener('change', () => {
        this._resolutionScale = RESOLUTIONS[this._resSelect.value]
        this._resizeCanvas()
      })
      this._toolbar.appendChild(this._resSelect)

      sep()

      /* Slow-mo */
      const slowLabel = document.createElement('span')
      slowLabel.textContent = 'Speed:'
      Object.assign(slowLabel.style, { color: '#888', marginRight: '4px' })
      this._toolbar.appendChild(slowLabel)

      this._slowSelect = document.createElement('select')
      Object.assign(this._slowSelect.style, {
        background: '#1e1e2e',
        border: '1px solid #333',
        color: '#ddd',
        padding: '3px 4px',
        borderRadius: '3px',
        font: '12px/1 monospace',
      })
      ;['0.25x', '0.5x', '1x', '2x'].forEach((v) => {
        const opt = document.createElement('option')
        opt.value = v
        opt.textContent = v
        this._slowSelect.appendChild(opt)
      })
      this._slowSelect.value = '1x'
      this._slowSelect.addEventListener('change', () => {
        this._slowMo = parseFloat(this._slowSelect.value)
      })
      this._toolbar.appendChild(this._slowSelect)

      sep()

      /* Device frame */
      const devLabel = document.createElement('span')
      devLabel.textContent = 'Frame:'
      Object.assign(devLabel.style, { color: '#888', marginRight: '4px' })
      this._toolbar.appendChild(devLabel)

      this._devSelect = document.createElement('select')
      Object.assign(this._devSelect.style, {
        background: '#1e1e2e',
        border: '1px solid #333',
        color: '#ddd',
        padding: '3px 4px',
        borderRadius: '3px',
        font: '12px/1 monospace',
      })
      Object.entries(DEVICE_FRAMES).forEach(([k, v]) => {
        const opt = document.createElement('option')
        opt.value = k
        opt.textContent = v ? v.label : 'None'
        this._devSelect.appendChild(opt)
      })
      this._devSelect.addEventListener('change', () => this._updateDeviceFrame())
      this._toolbar.appendChild(this._devSelect)

      sep()

      /* Toggle buttons */
      this._gridBtn = btn('Grid', 'Toggle grid overlay', () => {
        this._gridVisible = !this._gridVisible
        this._gridBtn.style.borderColor = this._gridVisible ? '#6af' : '#333'
      })
      this._safeBtn = btn('Safe', 'Toggle safe-area guides', () => {
        this._safeAreaVisible = !this._safeAreaVisible
        this._safeBtn.style.borderColor = this._safeAreaVisible ? '#fa0' : '#333'
        this._safeCanvas.style.display = this._safeAreaVisible ? 'block' : 'none'
        if (this._safeAreaVisible) this._drawSafeAreas()
      })
      this._perfBtn = btn('Perf', 'Toggle performance overlay', () => {
        this._showPerf = !this._showPerf
        this._perfBtn.style.borderColor = this._showPerf ? '#0fa' : '#333'
        this._perfOverlay.style.display = this._showPerf ? 'block' : 'none'
      })
      this._touchBtn = btn('Touch', 'Toggle touch controls', () => {
        this._showTouch = !this._showTouch
        this._touchBtn.style.borderColor = this._showTouch ? '#f0a' : '#333'
        this._touchContainer.style.display = this._showTouch ? 'block' : 'none'
      })
      this._fullscreenBtn = btn('FS', 'Toggle fullscreen', () => {
        this._toggleFullscreen()
      })
      this._ssBtn = btn('SS', 'Capture screenshot', () => {
        this._captureScreenshot()
      })

      sep()

      /* Aspect lock */
      this._aspectBtn = btn('A:Lock', 'Lock aspect ratio', () => {
        this._aspectLocked = !this._aspectLocked
        this._aspectBtn.style.borderColor = this._aspectLocked ? '#fa0' : '#333'
        this._resizeCanvas()
      })
      this._focusBtn = btn('P:Focus', 'Pause on focus loss', () => {
        this._pauseOnFocusLoss = !this._pauseOnFocusLoss
        this._focusBtn.style.borderColor = this._pauseOnFocusLoss ? '#0af' : '#333'
      })

      sep()

      /* Game Template dropdown */
      const gameLabel = document.createElement('span')
      gameLabel.textContent = 'Game Template:'
      Object.assign(gameLabel.style, { color: '#00c8a0', marginRight: '4px', fontWeight: 'bold' })
      this._toolbar.appendChild(gameLabel)

      this._gameSelect = document.createElement('select')
      Object.assign(this._gameSelect.style, {
        background: '#1e1e2e',
        border: '1px solid #00c8a0',
        color: '#00c8a0',
        padding: '3px 4px',
        borderRadius: '3px',
        font: '12px/1 monospace',
        fontWeight: 'bold'
      })
      
      const templates = ['Space Shooter', 'Pong', 'Breakout', 'Platformer', 'Snake']
      templates.forEach(tName => {
        const opt = document.createElement('option')
        opt.value = tName
        opt.textContent = tName
        this._gameSelect.appendChild(opt)
      })
      this._gameSelect.value = 'Space Shooter'
      this._gameSelect.addEventListener('change', () => {
        this.loadGame(this._gameSelect.value)
      })
      this._toolbar.appendChild(this._gameSelect)

      sep()

      btn('Export Standalone', 'Compile and download game as a single-file HTML app', () => {
        this.exportGameBundle()
      })

      this._container.appendChild(this._toolbar)
    }

    /* ============================================================== */
    /*  OVERLAYS                                                       */
    /* ============================================================== */

    _buildOverlays () {
      /* perf overlay */
      this._perfOverlay = document.createElement('div')
      this._perfOverlay.className = 'vg-perf'
      Object.assign(this._perfOverlay.style, {
        position: 'absolute',
        top: '6px',
        right: '10px',
        color: '#0fa',
        font: '11px/1.4 monospace',
        pointerEvents: 'none',
        textShadow: '0 0 4px #000',
        display: 'none',
        zIndex: '12',
        textAlign: 'right',
      })
      this._perfOverlay.innerHTML = 'DC: 0<br>Tri: 0<br><canvas id="vg-spark" width="100" height="30"></canvas>'
      this._wrapper.appendChild(this._perfOverlay)
      this._sparkCanvas = this._perfOverlay.querySelector('canvas')

      /* touch overlay */
      this._touchContainer = document.createElement('div')
      this._touchContainer.className = 'vg-touch'
      Object.assign(this._touchContainer.style, {
        position: 'absolute',
        bottom: '10px',
        left: '0',
        right: '0',
        display: 'none',
        zIndex: '20',
        pointerEvents: 'auto',
      })
      this._touchContainer.innerHTML =
        '<div style="position:relative;height:170px;margin:0 auto;max-width:400px">' +
        '  <canvas id="vg-touch-stick" width="140" height="140" style="position:absolute;bottom:0;left:10px;background:rgba(255,255,255,0.05);border-radius:70px;border:1px solid rgba(255,255,255,0.15)"></canvas>' +
        '  <div style="position:absolute;bottom:10px;right:10px;display:flex;gap:8px">' +
        '    <button style="width:60px;height:60px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;font:bold 20px sans-serif;cursor:pointer">A</button>' +
        '    <button style="width:60px;height:60px;border-radius:8px;border:1px solid rgba(255,255,255,0.2);background:rgba(255,255,255,0.08);color:#fff;font:bold 20px sans-serif;cursor:pointer">B</button>' +
        '  </div>' +
        '</div>'
      this._wrapper.appendChild(this._touchContainer)
      this._touchStickCanvas = this._touchContainer.querySelector('#vg-touch-stick')

      /* gamepad status */
      this._gamepadLabel = document.createElement('div')
      this._gamepadLabel.className = 'vg-gamepad'
      Object.assign(this._gamepadLabel.style, {
        position: 'absolute',
        bottom: '6px',
        left: '50%',
        transform: 'translateX(-50%)',
        color: '#888',
        font: '11px/1 monospace',
        pointerEvents: 'none',
        textShadow: '0 0 4px #000',
        zIndex: '10',
        background: 'rgba(0,0,0,0.4)',
        padding: '2px 8px',
        borderRadius: '4px',
        display: 'none',
      })
      this._gamepadLabel.textContent = 'No gamepad connected'
      this._wrapper.appendChild(this._gamepadLabel)

      /* grid overlay canvas */
      this._gridCanvas = document.createElement('canvas')
      this._gridCanvas.className = 'vg-grid-canvas'
      Object.assign(this._gridCanvas.style, {
        position: 'absolute',
        top: '0',
        left: '0',
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        display: 'none',
        zIndex: '4',
        opacity: '0.2',
      })
      this._wrapper.appendChild(this._gridCanvas)
      this._gridCtx = this._gridCanvas.getContext('2d')
    }

    /* ============================================================== */
    /*  EVENTS                                                         */
    /* ============================================================== */

    _setupEvents () {
      document.addEventListener('keydown', this._onKeyDown)
      document.addEventListener('keyup', this._onKeyUp)
      this._canvas.addEventListener('mousedown', this._onMouseDown)
      window.addEventListener('mousemove', this._onMouseMove)
      window.addEventListener('mouseup', this._onMouseUp)
      this._canvas.addEventListener('contextmenu', this._onContextMenu)
      document.addEventListener('visibilitychange', this._onVisibility)
      window.addEventListener('resize', this._onResize)
      this._gamepadCheckInterval = setInterval(this._onGamepad, 500)
    }

    _onKeyDown (e) {
      this._keys[e.code] = true
      if (e.code === 'KeyW' || e.code === 'KeyA' || e.code === 'KeyS' || e.code === 'KeyD' || e.code === 'Space') {
        e.preventDefault()
      }
    }

    _onKeyUp (e) {
      this._keys[e.code] = false
    }

    _onMouseDown (e) {
      if (e.button === 0) {
        this._mouseDown = true
        if (!this._mouseLocked) {
          try {
            this._canvas.requestPointerLock()
            this._mouseLocked = true
          } catch (_) { /* non-fatal */ }
        }
      }
    }

    _onMouseUp (e) {
      if (e.button === 0) {
        this._mouseDown = false
      }
    }

    _onMouseMove (e) {
      if (this._mouseLocked && document.pointerLockElement === this._canvas) {
        this._camera.yaw -= e.movementX * 0.002
        this._camera.pitch -= e.movementY * 0.002
        this._camera.pitch = Math.max(-1.5, Math.min(1.5, this._camera.pitch))
      }
    }

    _onVisibility () {
      if (this._pauseOnFocusLoss && document.hidden && this._playing && !this._paused) {
        this._paused = true
        this._updatePlayState()
      }
    }

    _onResize () {
      this._resizeCanvas()
    }

    _onGamepad () {
      const gp = navigator.getGamepads && navigator.getGamepads()[0]
      if (gp) {
        this._gamepadLabel.style.display = 'block'
        let axes = ''
        for (let i = 0; i < Math.min(gp.axes.length, 4); i++) {
          axes += \`A\${i}:\${gp.axes[i].toFixed(2)} \`
        }
        let btns = ''
        for (let i = 0; i < Math.min(gp.buttons.length, 8); i++) {
          if (gp.buttons[i].pressed) btns += \`B\${i} \`
        }
        this._gamepadLabel.textContent = \`Gamepad: [\${axes.trim()}] \${btns ? '| '+btns : ''}\`
      } else {
        this._gamepadLabel.style.display = 'none'
      }
    }

    _toggleFullscreen () {
      if (!document.fullscreenElement) {
        this._container.requestFullscreen().catch(() => {})
      } else {
        document.exitFullscreen().catch(() => {})
      }
      this._fullscreen = !this._fullscreen
    }

    _captureScreenshot () {
      const c = document.createElement('canvas')
      c.width = this._canvas.width
      c.height = this._canvas.height
      c.getContext('2d').drawImage(this._canvas, 0, 0)
      const link = document.createElement('a')
      link.download = \`vengiance-screenshot-\${Date.now()}.png\`
      link.href = c.toDataURL('image/png')
      link.click()
    }

    /* ============================================================== */
    /*  RESIZE / DEVICE FRAME                                         */
    /* ============================================================== */

    _resizeCanvas () {
      if (!this._canvas || !this._wrapper) return

      const wr = this._wrapper
      let w = wr.clientWidth
      let h = wr.clientHeight

      if (this._aspectLocked) {
        const ratio = DEFAULT_WIDTH / DEFAULT_HEIGHT
        if (w / h > ratio) {
          w = h * ratio
        } else {
          h = w / ratio
        }
      }

      const scale = this._resolutionScale
      this._canvas.width = Math.round(w * scale * (window.devicePixelRatio || 1))
      this._canvas.height = Math.round(h * scale * (window.devicePixelRatio || 1))

      if (this._aspectLocked) {
        this._canvas.style.width = w + 'px'
        this._canvas.style.height = h + 'px'
      } else {
        this._canvas.style.width = '100%'
        this._canvas.style.height = '100%'
      }

      /* grid */
      if (this._gridCanvas) {
        this._gridCanvas.width = this._canvas.width
        this._gridCanvas.height = this._canvas.height
      }

      /* safe canvas */
      if (this._safeCanvas) {
        this._safeCanvas.width = this._canvas.width
        this._safeCanvas.height = this._canvas.height
        if (this._safeAreaVisible) this._drawSafeAreas()
      }

      if (this._gridVisible) this._drawGrid()
    }

    _updateDeviceFrame () {
      const key = this._devSelect.value
      const frame = DEVICE_FRAMES[key]
      const fo = this._frameOverlay

      if (!frame) {
        fo.style.display = 'none'
        this._deviceFrame = null
        return
      }

      this._deviceFrame = frame
      const vw = this._wrapper.clientWidth
      const vh = this._wrapper.clientHeight
      const scaleX = vw / frame.width
      const scaleY = vh / frame.height
      const fitScale = Math.min(scaleX, scaleY, 1) * 0.85

      const fw = Math.round(frame.width * fitScale)
      const fh = Math.round(frame.height * fitScale)

      fo.style.display = 'block'
      fo.style.width = fw + 'px'
      fo.style.height = fh + 'px'
      fo.style.borderRadius = key === 'phone' ? '28px' : key === 'tablet' ? '8px' : '4px'
    }

    _drawGrid () {
      if (!this._gridVisible || !this._gridCtx) return
      const ctx = this._gridCtx
      const w = this._gridCanvas.width
      const h = this._gridCanvas.height
      ctx.clearRect(0, 0, w, h)
      ctx.strokeStyle = '#6af'
      ctx.lineWidth = 1

      const step = 50
      for (let x = 0; x <= w; x += step) {
        ctx.beginPath()
        ctx.moveTo(x, 0)
        ctx.lineTo(x, h)
        ctx.stroke()
      }
      for (let y = 0; y <= h; y += step) {
        ctx.beginPath()
        ctx.moveTo(0, y)
        ctx.lineTo(w, y)
        ctx.stroke()
      }
    }

    _drawSafeAreas () {
      const ctx = this._safeCtx
      const w = this._safeCanvas.width
      const h = this._safeCanvas.height
      ctx.clearRect(0, 0, w, h)

      /* action safe 90% */
      ctx.strokeStyle = 'rgba(0,255,100,0.35)'
      ctx.lineWidth = 1
      ctx.setLineDash([6, 4])
      const ax = w * 0.05, ay = h * 0.05, aw = w * 0.9, ah = h * 0.9
      ctx.strokeRect(ax, ay, aw, ah)
      ctx.fillStyle = 'rgba(0,255,100,0.15)'
      ctx.fillText('Action Safe 90%', ax + 4, ay + 14)

      /* title safe 80% */
      ctx.strokeStyle = 'rgba(255,200,0,0.35)'
      const tx = w * 0.1, ty = h * 0.1, tw = w * 0.8, th = h * 0.8
      ctx.strokeRect(tx, ty, tw, th)
      ctx.fillStyle = 'rgba(255,200,0,0.15)'
      ctx.fillText('Title Safe 80%', tx + 4, ty + 14)

      ctx.setLineDash([])
    }

    /* ============================================================== */
    /*  PLAY STATE                                                     */
    /* ============================================================== */

    _updatePlayState () {
      if (this._playing && !this._paused) {
        this._playBtn.style.borderColor = '#4c4'
        this._pauseBtn.textContent = '\u23F8'
      } else if (this._paused) {
        this._playBtn.style.borderColor = '#333'
        this._pauseBtn.textContent = '\u25B6'
      } else {
        this._playBtn.style.borderColor = '#333'
        this._pauseBtn.textContent = '\u23F8'
      }
    }

    /* ============================================================== */
    /*  MAIN LOOP                                                      */
    /* ============================================================== */

    _loop (timestamp) {
      requestAnimationFrame(this._loop)

      /* frame-stepping */
      if (this._paused && !this._frameStepQueued) return
      this._frameStepQueued = false

      /* slow-mo skip */
      if (this._slowMo < 1 && this._lastFrameTime) {
        const dt = timestamp - this._lastFrameTime
        if (dt < 16.67 / this._slowMo) return
      }
      this._lastFrameTime = timestamp

      /* FPS */
      this._frameCount++
      if (timestamp - this._fpsTime >= 1000) {
        this._fps = this._frameCount
        this._frameCount = 0
        this._fpsTime = timestamp

        this._fpsHistory.push(this._fps)
        if (this._fpsHistory.length > this._maxFpsHistory) this._fpsHistory.shift()

        this._sparklineData.push(this._fps)
        if (this._sparklineData.length > this._sparklineMax) this._sparklineData.shift()
        this._drawSparkline()
      }

      this._fpsLabel.textContent = \`\${this._fps} FPS\`

      /* camera movement & game physics updates */
      if (this._playing && !this._paused) {
        this._updateCamera()
        
        if (this._physics) {
          const dt = Math.min((timestamp - (this._lastLoopTime || timestamp)) / 1000, 0.1)
          this._physics.step(dt)
        }
        
        if (this._entities) {
          const dt = 0.016
          const isDown = (c) => !!this._keys[c]
          const wasDown = (c) => !!(this._prevKeys && this._prevKeys[c])
          const actionKeys = { up: ['ArrowUp','KeyW'], down: ['ArrowDown','KeyS'], left: ['ArrowLeft','KeyA'], right: ['ArrowRight','KeyD'], fire: ['Space'], jump: ['Space'] }
          const checkAction = (act) => { const ks = actionKeys[act] || [act]; return ks.some(k => isDown(k)) }
          const checkPressed = (act) => { const ks = actionKeys[act] || [act]; return ks.some(k => isDown(k) && !wasDown(k)) }
          const gameKeys = {
            ArrowUp: isDown('ArrowUp') || isDown('KeyW'),
            ArrowDown: isDown('ArrowDown') || isDown('KeyS'),
            ArrowLeft: isDown('ArrowLeft') || isDown('KeyA'),
            ArrowRight: isDown('ArrowRight') || isDown('KeyD'),
            Space: isDown('Space'),
            isAction: checkAction,
            isActionPressed: checkPressed
          }
          
          this._entities.forEach(ent => {
            if (ent.active && typeof ent.update === 'function') {
              ent.update(dt, gameKeys, this._physics, this._entities, this._canvas.width, this._canvas.height)
            }
          })
          
          this._entities = this._entities.filter(ent => ent.active)
          
          if (this._gameState && typeof this._gameState.update === 'function') {
            this._gameState.update(dt, gameKeys, this._physics, this._entities, this._canvas.width, this._canvas.height)
          }
        }
      }
      this._lastLoopTime = timestamp
      this._prevKeys = Object.assign({}, this._keys)

      /* render */
      this._drawCalls = 0
      this._triangles = 0
      this._renderScene()

      /* perf overlay */
      if (this._showPerf) {
        this._perfOverlay.innerHTML =
          \`DC: \${this._drawCalls}<br>Tri: \${this._triangles}<br>\` +
          \`<canvas id="vg-spark" width="100" height="30"></canvas>\`
        this._sparkCanvas = this._perfOverlay.querySelector('canvas')
        this._drawSparkline()
      }

      /* touch stick */
      if (this._showTouch && this._touchStickCanvas) {
        this._drawTouchStick()
      }

      /* device frame (keeps responsive) */
      if (this._deviceFrame) this._updateDeviceFrame()
    }

    _updateCamera () {
      const speed = 0.06
      const sin = Math.sin(this._camera.yaw)
      const cos = Math.cos(this._camera.yaw)

      if (this._keys['KeyW']) {
        this._camera.x += sin * speed
        this._camera.z -= cos * speed
      }
      if (this._keys['KeyS']) {
        this._camera.x -= sin * speed
        this._camera.z += cos * speed
      }
      if (this._keys['KeyA']) {
        this._camera.x -= cos * speed
        this._camera.z -= sin * speed
      }
      if (this._keys['KeyD']) {
        this._camera.x += cos * speed
        this._camera.z += sin * speed
      }
      if (this._keys['Space']) {
        this._camera.y += speed
      }
      if (this._keys['ShiftLeft'] || this._keys['ShiftRight']) {
        this._camera.y -= speed
      }
    }

    /* ============================================================== */
    /*  SCENE RENDERER (demo scene — replace with game engine hook)    */
    /* ============================================================== */

    _renderScene () {
      const ctx = this._ctx
      const w = this._canvas.width
      const h = this._canvas.height

      if (this._activeTemplateName && this._entities) {
        ctx.fillStyle = '#0d0d14'
        ctx.fillRect(0, 0, w, h)
        this._drawCalls++

        ctx.save()
        this._entities.forEach(ent => {
          if (ent.active) {
            ctx.save()
            if (ent.sprite && ent.sprite.type === 'rect') {
              ctx.fillStyle = ent.sprite.color || '#fff'
              ctx.fillRect(ent.x, ent.y, ent.width, ent.height)
            } else if (ent.sprite && ent.sprite.type === 'circle') {
              ctx.fillStyle = ent.sprite.color || '#fff'
              ctx.beginPath()
              ctx.arc(ent.x + ent.width/2, ent.y + ent.height/2, ent.width/2, 0, Math.PI*2)
              ctx.fill()
            } else if (ent.sprite && ent.sprite.type === 'triangle') {
              ctx.fillStyle = ent.sprite.color || '#fff'
              ctx.beginPath()
              ctx.moveTo(ent.x + ent.width/2, ent.y)
              ctx.lineTo(ent.x, ent.y + ent.height)
              ctx.lineTo(ent.x + ent.width, ent.y + ent.height)
              ctx.closePath()
              ctx.fill()
            } else if (ent.sprite && ent.sprite.type === 'star') {
              ctx.fillStyle = ent.sprite.color || '#fff'
              ctx.beginPath()
              ctx.arc(ent.x + ent.width/2, ent.y + ent.height/2, ent.width/2, 0, Math.PI*2)
              ctx.fill()
            }
            ctx.restore()
            this._drawCalls++
            this._triangles += 2
          }
        })

        if (this._gameState && typeof this._gameState.render === 'function') {
          ctx.save()
          this._gameState.render(ctx, w, h)
          ctx.restore()
          this._drawCalls++
        }
        ctx.restore()
        return
      }

      /* sky */
      const grad = ctx.createLinearGradient(0, 0, 0, h)
      grad.addColorStop(0, '#0a0a1a')
      grad.addColorStop(0.5, '#1a1a2e')
      grad.addColorStop(1, '#0d0d14')
      ctx.fillStyle = grad
      ctx.fillRect(0, 0, w, h)
      this._drawCalls++

      /* ground grid (perspective-ish) */
      const cp = this._camera
      ctx.save()
      const cx = w / 2, cy = h / 2
      const fov = 300

      const project = (x, y, z) => {
        const dx = x - cp.x
        const dy = y - cp.y
        const dz = z - cp.z
        const rotX = dx * Math.cos(cp.yaw) - dz * Math.sin(cp.yaw)
        const rotZ = dx * Math.sin(cp.yaw) + dz * Math.cos(cp.yaw)
        const rotY = dy * Math.cos(cp.pitch) - rotZ * Math.sin(cp.pitch)
        const rotD = dy * Math.sin(cp.pitch) + rotZ * Math.cos(cp.pitch)
        if (rotD <= 0) return null
        return {
          x: cx + (rotX * fov) / rotD,
          y: cy - (rotY * fov) / rotD,
        }
      }

      ctx.strokeStyle = 'rgba(60,80,120,0.3)'
      ctx.lineWidth = 1
      const gridSize = 20
      const range = 40

      for (let i = -range; i <= range; i += gridSize) {
        const p1 = project(i, 0, -range)
        const p2 = project(i, 0, range)
        if (p1 && p2) {
          ctx.beginPath()
          ctx.moveTo(p1.x, p1.y)
          ctx.lineTo(p2.x, p2.y)
          ctx.stroke()
          this._drawCalls++
        }
        const p3 = project(-range, 0, i)
        const p4 = project(range, 0, i)
        if (p3 && p4) {
          ctx.beginPath()
          ctx.moveTo(p3.x, p3.y)
          ctx.lineTo(p4.x, p4.y)
          ctx.stroke()
          this._drawCalls++
        }
      }

      /* wireframe cube floating */
      const cubeSize = 0.8
      const cubePos = [Math.sin(Date.now() * 0.001) * 3, 0.8, Math.cos(Date.now() * 0.001) * 3]
      const verts = []
      for (let x = -1; x <= 1; x += 2) {
        for (let y = -1; y <= 1; y += 2) {
          for (let z = -1; z <= 1; z += 2) {
            verts.push([
              cubePos[0] + x * cubeSize / 2,
              cubePos[1] + y * cubeSize / 2,
              cubePos[2] + z * cubeSize / 2,
            ])
          }
        }
      }

      const edges = [
        [0,1],[1,3],[3,2],[2,0],[4,5],[5,7],[7,6],[6,4],[0,4],[1,5],[2,6],[3,7],
      ]

      const projected = verts.map((v) => project(v[0], v[1], v[2]))

      ctx.strokeStyle = 'rgba(100,180,255,0.6)'
      ctx.lineWidth = 2
      edges.forEach(([i, j]) => {
        const a = projected[i], b = projected[j]
        if (a && b) {
          ctx.beginPath()
          ctx.moveTo(a.x, a.y)
          ctx.lineTo(b.x, b.y)
          ctx.stroke()
          this._drawCalls++
          this._triangles += 2
        }
      })

      /* crosshair */
      if (this._mouseLocked) {
        ctx.strokeStyle = 'rgba(255,255,255,0.3)'
        ctx.lineWidth = 1
        ctx.beginPath()
        ctx.arc(cx, cy, 4, 0, Math.PI * 2)
        ctx.stroke()
      }

      ctx.restore()
    }

    /* ============================================================== */
    /*  SPARKLINE                                                      */
    /* ============================================================== */

    _drawSparkline () {
      if (!this._sparkCanvas) return
      const ctx = this._sparkCanvas.getContext('2d')
      const sw = this._sparkCanvas.width
      const sh = this._sparkCanvas.height
      ctx.clearRect(0, 0, sw, sh)

      const data = this._sparklineData
      if (data.length < 2) return

      const maxVal = Math.max(...data, 60)
      const stepX = sw / Math.max(data.length - 1, 1)

      ctx.strokeStyle = '#0fa'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      data.forEach((v, i) => {
        const x = i * stepX
        const y = sh - (v / maxVal) * (sh - 2) - 1
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)
      })
      ctx.stroke()

      /* fill */
      ctx.lineTo((data.length - 1) * stepX, sh)
      ctx.lineTo(0, sh)
      ctx.closePath()
      ctx.fillStyle = 'rgba(0,255,170,0.08)'
      ctx.fill()
    }

    /* ============================================================== */
    /*  TOUCH STICK                                                    */
    /* ============================================================== */

    _drawTouchStick () {
      const canvas = this._touchStickCanvas
      if (!canvas) return
      const ctx = canvas.getContext('2d')
      const s = canvas.width
      const r = s / 2

      ctx.clearRect(0, 0, s, s)

      /* outer ring */
      ctx.strokeStyle = 'rgba(255,255,255,0.15)'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.arc(r, r, r - 10, 0, Math.PI * 2)
      ctx.stroke()

      /* inner dot */
      ctx.fillStyle = 'rgba(255,255,255,0.25)'
      ctx.beginPath()
      ctx.arc(r, r, 12, 0, Math.PI * 2)
      ctx.fill()

      /* simulated thumb offset */
      const angle = Date.now() * 0.003
      const ox = Math.cos(angle) * 20
      const oy = Math.sin(angle * 0.7) * 15
      ctx.fillStyle = 'rgba(255,255,255,0.5)'
      ctx.beginPath()
      ctx.arc(r + ox, r + oy, 8, 0, Math.PI * 2)
      ctx.fill()
    }

    loadGame (name) {
      this._activeTemplateName = name
      this._physics = new window.VENGIANCE_Physics2D()
      this._entities = []
      this._gameState = window.VENGIANCE_GameTemplates.scaffold(name, this._physics, this._entities)
      this._playing = true
      this._paused = false
      this._updatePlayState()
    }

    exportGameBundle () {
      const activeName = this._activeTemplateName || 'Space Shooter'
      const tmpl = window.VENGIANCE_GameTemplates.get(activeName)
      if (!tmpl) return

      const html = \`<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>VENGIANCE - \${activeName} Standalone</title>
  <style>
    body { margin:0; padding:0; background:#0a0a0f; color:#fff; font-family:monospace; display:flex; flex-direction:column; align-items:center; justify-content:center; height:100vh; overflow:hidden; }
    #canvas { border: 2px solid #2a2a3a; border-radius: 4px; max-width: 95vw; max-height: 80vh; background:#111118; box-shadow: 0 10px 30px rgba(0,0,0,0.8); }
    #hud { margin-bottom:12px; font-size:16px; color:#00c8a0; font-weight:bold; letter-spacing:1px; text-shadow: 0 0 4px rgba(0,200,160,0.4); }
    #controls { margin-top:16px; font-size:12px; color:#888; text-align:center; max-width:600px; line-height:1.5; }
  </style>
</head>
<body>
  <div id="hud">VENGIANCE GAME COMPILER: \${activeName.toUpperCase()}</div>
  <canvas id="canvas" width="\${tmpl.canvasW || 800}" height="\${tmpl.canvasH || 500}"></canvas>
  <div id="controls">Use standard keys (WASD, Arrows, Space) to control. Compiled dynamically from the Vengiance Creator Suite.</div>

  <script>
    \${window.VENGIANCE_Physics2D.toString()}
    \${window.VENGIANCE_Entity.toString()}

    const physics = new VENGIANCE_Physics2D();
    const entities = [];
    const keys = {};

    window.addEventListener('keydown', e => { keys[e.code] = true; });
    window.addEventListener('keyup', e => { keys[e.code] = false; });

    const canvas = document.getElementById('canvas');
    const ctx = canvas.getContext('2d');

    const tmplScaffold = \${tmpl.scaffold.toString()};
    const state = tmplScaffold(physics, entities);

    let lastTime = 0;
    function loop(timestamp) {
      if (!lastTime) lastTime = timestamp;
      const dt = Math.min((timestamp - lastTime) / 1000, 0.1);
      lastTime = timestamp;

      physics.step(dt);

      const gameKeys = {
        ArrowUp: keys['ArrowUp'] || keys['KeyW'],
        ArrowDown: keys['ArrowDown'] || keys['KeyS'],
        ArrowLeft: keys['ArrowLeft'] || keys['KeyA'],
        ArrowRight: keys['ArrowRight'] || keys['KeyD'],
        Space: keys['Space']
      };

      for (let i = 0; i < entities.length; i++) {
        const ent = entities[i];
        if (ent.active && typeof ent.update === 'function') {
          ent.update(dt, gameKeys, physics, entities, canvas.width, canvas.height);
        }
      }

      for (let i = entities.length - 1; i >= 0; i--) {
        if (!entities[i].active) entities.splice(i, 1);
      }

      if (typeof state.update === 'function') {
        state.update(dt, gameKeys, physics, entities, canvas.width, canvas.height);
      }

      ctx.fillStyle = '#111118';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let i = 0; i < entities.length; i++) {
        const ent = entities[i];
        if (ent.active) {
          ctx.save();
          if (ent.sprite.type === 'rect') {
            ctx.fillStyle = ent.sprite.color || '#fff';
            ctx.fillRect(ent.x, ent.y, ent.width, ent.height);
          } else if (ent.sprite.type === 'circle') {
            ctx.fillStyle = ent.sprite.color || '#fff';
            ctx.beginPath();
            ctx.arc(ent.x + ent.width/2, ent.y + ent.height/2, ent.width/2, 0, Math.PI*2);
            ctx.fill();
          } else if (ent.sprite.type === 'triangle') {
            ctx.fillStyle = ent.sprite.color || '#fff';
            ctx.beginPath();
            ctx.moveTo(ent.x + ent.width/2, ent.y);
            ctx.lineTo(ent.x, ent.y + ent.height);
            ctx.lineTo(ent.x + ent.width, ent.y + ent.height);
            ctx.closePath();
            ctx.fill();
          } else if (ent.sprite.type === 'star') {
            ctx.fillStyle = ent.sprite.color || '#fff';
            ctx.beginPath();
            ctx.arc(ent.x + ent.width/2, ent.y + ent.height/2, ent.width/2, 0, Math.PI*2);
            ctx.fill();
          }
          ctx.restore();
        }
      }

      if (typeof state.render === 'function') {
        ctx.save();
        state.render(ctx, canvas.width, canvas.height);
        ctx.restore();
      }

      requestAnimationFrame(loop);
    }

    requestAnimationFrame(loop);
  <\\/script>
</body>
</html>\`

      const blob = new Blob([html], { type: 'text/html' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = activeName.toLowerCase().replace(/\\s+/g, '-') + '-standalone.html'
      link.click()
      URL.revokeObjectURL(url)
    }

    /* ============================================================== */
    /*  CLEANUP                                                        */
    /* ============================================================== */

    destroy () {
      clearInterval(this._gamepadCheckInterval)
      document.removeEventListener('keydown', this._onKeyDown)
      document.removeEventListener('keyup', this._onKeyUp)
      window.removeEventListener('mousemove', this._onMouseMove)
      window.removeEventListener('mouseup', this._onMouseUp)
      window.removeEventListener('resize', this._onResize)
      document.removeEventListener('visibilitychange', this._onVisibility)
      if (document.pointerLockElement === this._canvas) {
        document.exitPointerLock()
      }
      if (this._container) {
        this._container.innerHTML = ''
      }
    }
  }
})()
`;
}

export { generateGameViewJS };
export function generateJS() { return generateGameViewJS(); }
