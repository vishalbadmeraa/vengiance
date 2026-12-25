const NODE_TYPES = ['entity', 'behavior', 'trigger', 'condition', 'action', 'variable', 'event', 'rule']

const BEHAVIOR_TYPES = {
  patrol: { params: { waypoints: [], speed: 1, loop: true } },
  chase: { params: { target: null, range: 100, speed: 1.5, stopDistance: 10 } },
  flee: { params: { threat: null, range: 50, speed: 2, safeDistance: 200 } },
  wander: { params: { radius: 50, speed: 0.5, interval: 3 } },
  idle: { params: { duration: 2, animation: 'stand' } },
  follow: { params: { target: null, offset: { x: 0, y: 0 }, speed: 1 } },
  attack: { params: { target: null, damage: 10, cooldown: 1, range: 30 } },
  guard: { params: { origin: { x: 0, y: 0 }, radius: 40, alertDistance: 80 } }
}

const COMPARATORS = ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'in', 'not_in']

const DEFAULT_ENTITY_PROPS = {
  health: 100, maxHealth: 100, speed: 1, position: { x: 0, y: 0 },
  rotation: 0, scale: { x: 1, y: 1 }, visible: true, active: true,
  tags: [], faction: 'neutral', layer: 0, mass: 1
}

export class GameGraph {
  constructor() {
    this.nodes = []; this.edges = []
    this.entities = {}; this.behaviors = {}
    this.triggers = []; this.rules = []
    this.stateMachines = {}; this.variables = {}; this.events = {}
    this._nextId = 1
    this.metadata = { name: 'Untitled Graph', created: Date.now(), version: '1.0.0' }
  }

  _uid(prefix) { return `${prefix}_${this._nextId++}` }

  addEntity(name, props = {}) {
    const id = `ent_${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}_${this._nextId++}`
    const entity = { id, type: 'entity', name, properties: { ...DEFAULT_ENTITY_PROPS, ...props }, behaviors: [], state: 'idle' }
    this.entities[id] = entity; this.nodes.push(entity); return id
  }

  addBehavior(entityId, type, params = {}) {
    if (!BEHAVIOR_TYPES[type]) throw new Error(`Unknown behavior: ${type}`)
    const id = this._uid('beh')
    const behavior = { id, type: 'behavior', entityId, behaviorType: type, params: { ...BEHAVIOR_TYPES[type].params, ...params }, active: true }
    this.behaviors[id] = behavior
    if (this.entities[entityId]) this.entities[entityId].behaviors.push(id)
    this.nodes.push(behavior); return id
  }

  addTrigger(event, condition, action) {
    const id = this._uid('trg')
    const trigger = { id, type: 'trigger', event: typeof event === 'string' ? { type: event } : event, condition: condition || null, action: action || null, fireOnce: false, fired: false }
    this.triggers.push(trigger); this.nodes.push(trigger); return id
  }

  addCondition(name, expr) {
    const c = { id: this._uid('cond'), type: 'condition', name, expression: expr || { comparator: 'eq', lhs: null, rhs: null }, negate: false }
    this.nodes.push(c); return c.id
  }

  addAction(name, type, params) {
    const a = { id: this._uid('act'), type: 'action', name, actionType: type || 'custom', params: params || {} }
    this.nodes.push(a); return a.id
  }

  addVariable(name, defaultValue, scope = 'global') {
    const v = { id: this._uid('var'), type: 'variable', name, value: defaultValue ?? 0, scope, min: null, max: null }
    this.variables[v.id] = v; this.nodes.push(v); return v.id
  }

  addEvent(name, data = {}) {
    const e = { id: this._uid('evt'), type: 'event', name, data, propagation: 'broadcast', bubbles: true }
    this.events[e.id] = e; this.nodes.push(e); return e.id
  }

  addRule(name, conditions, actions) {
    const r = { id: this._uid('rule'), type: 'rule', name, conditions: conditions || [], actions: actions || [], priority: 0, enabled: true, fireOnce: false }
    this.rules.push(r); this.nodes.push(r); return r.id
  }

  addStateMachine(name, states, transitions) {
    const id = `sm_${name.toLowerCase().replace(/[^a-z0-9_]/g, '_')}`
    const sm = { id, type: 'stateMachine', name, states: states || [], transitions: transitions || [], initialState: states?.[0]?.name || 'idle', currentState: states?.[0]?.name || 'idle', history: [] }
    this.stateMachines[id] = sm; this.nodes.push(sm); return id
  }

  addState(smId, name, entry = [], exit = [], update = []) {
    const sm = this.stateMachines[smId]
    if (!sm) throw new Error(`StateMachine not found: ${smId}`)
    const s = { name, entry, exit, update }; sm.states.push(s); return s
  }

  addTransition(smId, from, to, condition) {
    const sm = this.stateMachines[smId]
    if (!sm) throw new Error(`StateMachine not found: ${smId}`)
    const t = { from, to, condition: condition || null }; sm.transitions.push(t); return t
  }

  connect(fromId, toId, label) {
    const e = { id: this._uid('edge'), from: fromId, to: toId, label: label || '' }
    this.edges.push(e); return e
  }

  removeNode(id) {
    this.nodes = this.nodes.filter(n => n.id !== id)
    this.edges = this.edges.filter(e => e.from !== id && e.to !== id)
    delete this.entities[id]; delete this.behaviors[id]; delete this.variables[id]; delete this.events[id]
    this.triggers = this.triggers.filter(t => t.id !== id)
    this.rules = this.rules.filter(r => r.id !== id)
  }

  getNode(id) { return this.nodes.find(n => n.id === id) || null }
  getEntity(id) { return this.entities[id] || null }

  getEntitiesByTag(tag) { return Object.values(this.entities).filter(e => e.properties.tags?.includes(tag)) }

  toJSON() {
    return {
      metadata: this.metadata,
      nodes: this.nodes, edges: this.edges,
      entities: Object.values(this.entities).map(e => ({ ...e, behaviors: [...e.behaviors] })),
      behaviors: Object.values(this.behaviors),
      triggers: this.triggers.map(t => ({ ...t })),
      rules: this.rules.map(r => ({ ...r })),
      stateMachines: Object.fromEntries(
        Object.entries(this.stateMachines).map(([k, sm]) => [k, { ...sm, states: sm.states.map(s => ({ ...s })), transitions: sm.transitions.map(t => ({ ...t })) }])
      ),
      variables: Object.values(this.variables),
      events: Object.values(this.events)
    }
  }

  static fromJSON(json) {
    const g = new GameGraph()
    g.metadata = json.metadata || g.metadata
    json.nodes?.forEach(n => {
      switch (n.type) {
        case 'entity': g.entities[n.id] = { ...n }; g.nodes.push(g.entities[n.id]); break
        case 'behavior': g.behaviors[n.id] = { ...n }; g.nodes.push(g.behaviors[n.id]); break
        case 'trigger': g.triggers.push({ ...n }); g.nodes.push(g.triggers[g.triggers.length - 1]); break
        case 'rule': g.rules.push({ ...n }); g.nodes.push(g.rules[g.rules.length - 1]); break
        default: g.nodes.push({ ...n })
      }
    })
    json.edges?.forEach(e => g.edges.push({ ...e }))
    json.variables?.forEach(v => { g.variables[v.id] = v; g.nodes.push(v) })
    json.events?.forEach(e => { g.events[e.id] = e; g.nodes.push(e) })
    if (json.stateMachines) Object.entries(json.stateMachines).forEach(([k, sm]) => { g.stateMachines[k] = { ...sm }; g.nodes.push({ ...sm }) })
    json.behaviors?.forEach(b => g.behaviors[b.id] = b)
    return g
  }
}

export function generateGameCode(graph) {
  const lines = [], I = '  '
  lines.push('// Generated by VENGIANCE Game Graph')
  lines.push(`// ${graph.metadata.name} — ${new Date(graph.metadata.created).toISOString()}\n`)
  lines.push('const game = { entities: {}, state: {}, time: 0, events: [], triggers: [], rules: [], stateMachines: {} }\n')

  Object.values(graph.entities).forEach(ent => {
    const p = ent.properties
    lines.push(`game.entities['${ent.name}'] = { ${Object.entries(p).map(([k, v]) => `${k}: ${typeof v === 'string' ? `'${v}'` : JSON.stringify(v)}`).join(', ')}, behaviors: [], state: '${ent.state}' }`)
  })

  Object.values(graph.behaviors).forEach(b => {
    const e = graph.entities[b.entityId]
    if (!e) return
    lines.push(`game.entities['${e.name}'].behaviors.push({ type: '${b.behaviorType}', params: ${JSON.stringify(b.params)}, active: true })`)
  })

  graph.triggers.forEach(t => {
    lines.push(`game.triggers.push({ event: '${t.event.type}', condition: ${JSON.stringify(t.condition)}, action: ${JSON.stringify(t.action)}, fired: false })`)
  })

  graph.rules.forEach(r => {
    lines.push(`game.rules.push({ name: '${r.name}', conditions: ${JSON.stringify(r.conditions)}, actions: ${JSON.stringify(r.actions)}, enabled: true })`)
  })

  Object.values(graph.stateMachines).forEach(sm => {
    lines.push(`game.stateMachines['${sm.name}'] = { current: '${sm.initialState}', states: ${JSON.stringify(sm.states.map(s => s.name))} }`)
  })

  lines.push('\nexport default game')
  return lines.join('\n')
}

export function simulateStep(graph, state) {
  if (!state) {
    state = { entities: {}, variables: {}, time: 0, eventQueue: [], history: [] }
    Object.values(graph.entities).forEach(e => { state.entities[e.id] = { ...e.properties, state: e.state, active: true } })
    Object.values(graph.variables).forEach(v => { state.variables[v.id] = v.value })
  }
  const s = JSON.parse(JSON.stringify(state))
  s.time += 1

  Object.values(graph.behaviors).forEach(b => {
    const es = s.entities[b.entityId]
    if (!es || !es.active) return
    switch (b.behaviorType) {
      case 'wander': {
        const r = b.params.radius || 50
        if (!es._wt || Math.random() < 0.01) { const a = Math.random() * Math.PI * 2; es._wt = { x: es.position.x + Math.cos(a) * r, y: es.position.y + Math.sin(a) * r } }
        const dx = es._wt.x - es.position.x, dy = es._wt.y - es.position.y, d = Math.sqrt(dx * dx + dy * dy)
        if (d > 2) { es.position.x += (dx / d) * b.params.speed; es.position.y += (dy / d) * b.params.speed } else delete es._wt
        break
      }
      case 'chase': {
        const ts = s.entities[b.params.target]
        if (!ts) break
        const dx = ts.position.x - es.position.x, dy = ts.position.y - es.position.y, d = Math.sqrt(dx * dx + dy * dy)
        if (d > (b.params.stopDistance || 10)) { es.position.x += (dx / (d || 1)) * b.params.speed; es.position.y += (dy / (d || 1)) * b.params.speed }
        break
      }
      case 'flee': {
        const ts = s.entities[b.params.threat]
        if (!ts) break
        const dx = es.position.x - ts.position.x, dy = es.position.y - ts.position.y, d = Math.sqrt(dx * dx + dy * dy)
        if (d < (b.params.safeDistance || 200)) { es.position.x += (dx / (d || 1)) * b.params.speed; es.position.y += (dy / (d || 1)) * b.params.speed }
        break
      }
      case 'patrol': {
        const wps = b.params.waypoints || []
        if (!wps.length) break
        if (es._wi == null) es._wi = 0
        const wp = wps[es._wi], dx = wp.x - es.position.x, dy = wp.y - es.position.y, d = Math.sqrt(dx * dx + dy * dy)
        if (d < 5) es._wi = (es._wi + 1) % wps.length
        else { es.position.x += (dx / d) * b.params.speed; es.position.y += (dy / d) * b.params.speed }
        break
      }
    }
  })

  const eq = s.eventQueue || []
  graph.triggers.forEach(t => {
    if (t.fireOnce && t.fired) return
    const ev = t.event || {}
    const fire = ev.type === 'always' || ev.type === 'onStep' || eq.some(e => e.type === ev.type)
    if (fire && t.action) { s.history.push({ tick: s.time, trigger: t.id, action: t.action }); if (t.fireOnce) t.fired = true }
  })

  graph.rules.forEach(r => {
    if (!r.enabled) return
    const ok = (r.conditions || []).every(c => {
      const l = c.lhs?.startsWith('var:') ? s.variables[c.lhs.slice(4)] : c.lhs
      const rv = c.rhs?.startsWith('var:') ? s.variables[c.rhs.slice(4)] : c.rhs
      switch (c.comparator) { case 'eq': return l === rv; case 'neq': return l !== rv; case 'gt': return l > rv; case 'gte': return l >= rv; case 'lt': return l < rv; case 'lte': return l <= rv; default: return false }
    })
    if (ok) {
      (r.actions || []).forEach(a => {
        s.history.push({ tick: s.time, rule: r.id, action: a })
        if (a.type === 'setVariable') s.variables[a.target] = a.value
        if (a.type === 'setState' && s.entities[a.entityId]) s.entities[a.entityId].state = a.value
        if (a.type === 'damage' && s.entities[a.target]) s.entities[a.target].health = Math.max(0, (s.entities[a.target].health || 100) - (a.amount || 0))
      })
      if (r.fireOnce) r.enabled = false
    }
  })

  Object.values(graph.stateMachines).forEach(sm => {
    sm.transitions.forEach(t => {
      if (t.from !== sm.currentState && t.from !== '*') return
      let met = true
      if (t.condition) {
        const l = t.condition.lhs?.startsWith('var:') ? s.variables[t.condition.lhs.slice(4)] : t.condition.lhs
        const r = t.condition.rhs
        switch (t.condition.comparator) { case 'eq': met = l === r; break; case 'gt': met = l > r; break; case 'lt': met = l < r; break; default: met = false }
      }
      if (met) { const old = sm.currentState; sm.currentState = t.to; s.history.push({ tick: s.time, sm: sm.id, from: old, to: t.to }) }
    })
  })

  s.eventQueue = []; return s
}

export function createGameFromPlan(operations) {
  const graph = new GameGraph()
  if (!Array.isArray(operations)) return graph
  const dispatch = {
    addEntity: (o) => graph.addEntity(o.name, o.properties),
    addBehavior: (o) => graph.addBehavior(o.entityId, o.behaviorType, o.params),
    addTrigger: (o) => graph.addTrigger(o.event, o.condition, o.action),
    addRule: (o) => graph.addRule(o.name, o.conditions, o.actions),
    addStateMachine: (o) => graph.addStateMachine(o.name, o.states, o.transitions),
    addVariable: (o) => graph.addVariable(o.name, o.defaultValue, o.scope),
    addEvent: (o) => graph.addEvent(o.name, o.data),
    addCondition: (o) => graph.addCondition(o.name, o.expression),
    addAction: (o) => graph.addAction(o.name, o.actionType, o.params),
    connect: (o) => graph.connect(o.from, o.to, o.label),
    setMetadata: (o) => Object.assign(graph.metadata, o.data)
  }
  operations.forEach(op => { if (dispatch[op.type]) dispatch[op.type](op) })
  return graph
}

export { NODE_TYPES, BEHAVIOR_TYPES, COMPARATORS, DEFAULT_ENTITY_PROPS }
