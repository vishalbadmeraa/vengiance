// vengiance/workspace/ai-panel.js
// AI Panel — MCP protocol integration, chat, tool calls, command palette
// Pure Node.js module — returns browser-side JS as a string

// ── MCP Tool Definitions ──────────────────────────────────────────
const MCP_TOOL_CATEGORIES = {
  scene: {
    label: 'Scene',
    color: '#60c0f0',
    icon: '\u25C6',
    tools: [
      { name: 'scene.add_object',    params: ['type','position','rotation','scale','material'] },
      { name: 'scene.remove_object', params: ['objectId'] },
      { name: 'scene.set_transform', params: ['objectId','position','rotation','scale'] },
      { name: 'scene.duplicate',     params: ['objectId','offset'] },
      { name: 'scene.group',         params: ['objectIds','name'] },
      { name: 'scene.reorder',       params: ['objectId','index'] },
      { name: 'scene.rename',        params: ['objectId','name'] },
    ],
  },
  material: {
    label: 'Material',
    color: '#f0c060',
    icon: '\u25CF',
    tools: [
      { name: 'material.create',     params: ['name','type','properties'] },
      { name: 'material.assign',     params: ['objectId','materialId'] },
      { name: 'material.set_property', params: ['materialId','property','value'] },
      { name: 'material.set_texture',  params: ['materialId','slot','texturePath'] },
      { name: 'material.preset',     params: ['materialId','preset'] },
      { name: 'material.node_graph', params: ['materialId','nodes','connections'] },
    ],
  },
  render: {
    label: 'Render',
    color: '#f06080',
    icon: '\u25B6',
    tools: [
      { name: 'render.start',        params: ['resolution','samples','format'] },
      { name: 'render.stop',         params: [] },
      { name: 'render.set_camera',   params: ['position','target','fov'] },
      { name: 'render.set_lighting', params: ['type','intensity','color','direction'] },
      { name: 'render.post_process', params: ['bloom','tonemap','vignette'] },
      { name: 'render.preview',      params: ['region','samples'] },
    ],
  },
  file: {
    label: 'File',
    color: '#80e080',
    icon: '\u2315',
    tools: [
      { name: 'file.import',         params: ['path','format','options'] },
      { name: 'file.export',         params: ['path','format','options'] },
      { name: 'file.save_snapshot',  params: ['label'] },
      { name: 'file.load_snapshot',  params: ['snapshotId'] },
      { name: 'file.asset_list',     params: ['folder'] },
    ],
  },
};

const AI_COMMAND_PALETTE = [
  { id: 'ai.gen_scene',    label: 'Generate Scene',        category: 'scene',     desc: 'Create a complete scene from description' },
  { id: 'ai.gen_material', label: 'Generate Material',     category: 'material',  desc: 'Generate a PBR material from description' },
  { id: 'ai.gen_lighting', label: 'Setup Lighting',        category: 'render',    desc: 'Configure lighting for a mood or time of day' },
  { id: 'ai.gen_shader',   label: 'Generate Shader',       category: 'material',  desc: 'Write a custom shader for selected material' },
  { id: 'ai.optimize',    label: 'Optimize Scene',        category: 'scene',     desc: 'Reduce draw calls, merge meshes, LOD setup' },
  { id: 'ai.analyze',     label: 'Analyze Performance',   category: 'render',    desc: 'Profile render performance and suggest fixes' },
  { id: 'ai.auto_uv',     label: 'Auto UV Unwrap',        category: 'material',  desc: 'Generate UV layout for selected mesh' },
  { id: 'ai.rig_model',   label: 'Rig Model',             category: 'scene',     desc: 'Add skeleton and weight painting' },
  { id: 'ai.animate',     label: 'Generate Animation',    category: 'scene',     desc: 'Create keyframe animation from description' },
  { id: 'ai.postfx',      label: 'Apply Post Effects',    category: 'render',    desc: 'Add bloom, DOF, color grading' },
  { id: 'ai.export_all',  label: 'Export All Assets',     category: 'file',      desc: 'Batch export selected or all assets' },
  { id: 'ai.scene_check', label: 'Scene Health Check',    category: 'scene',     desc: 'Find missing textures, orphan nodes, issues' },
];

const AI_SUGGESTIONS = [
  { trigger: 'scene.empty',   text: 'Scene is empty. Add a primitive or import a model to begin.', action: 'ai.gen_scene' },
  { trigger: 'no_material',   text: 'Selected object has no material. Create one?', action: 'ai.gen_material' },
  { trigger: 'dark_scene',    text: 'Scene appears dark. Add a light source?', action: 'ai.gen_lighting' },
  { trigger: 'no_uvs',        text: 'Mesh has no UV coordinates. Generate UV layout?', action: 'ai.auto_uv' },
  { trigger: 'high_tris',     text: 'High triangle count detected. Consider adding LOD levels.', action: 'ai.optimize' },
  { trigger: 'single_sample', text: 'Render sample count is low (1). Increase for quality?', action: 'ai.gen_lighting' },
];

// ── Module-level AIPanelState (for Node.js import) ──
class AIPanelState {
  constructor() {
    this.messages = [];
    this.toolCalls = [];
    this.history = [];
    this.sessions = [];
    this.activeSessionId = null;
    this.totalTokens = 0;
    this.totalCost = 0;
    this._streamQueue = [];
    this._streaming = false;
    this._attachedFiles = [];
  }
  newSession(title) {
    const session = { id: 'sess_' + Date.now().toString(36), title: title || 'New Session', messages: [], created: Date.now(), updated: Date.now() };
    this.sessions.push(session);
    this.activeSessionId = session.id;
    this.messages = session.messages;
    return session;
  }
  loadSession(id) {
    const s = this.sessions.find(x => x.id === id);
    if (!s) return null;
    this.activeSessionId = id;
    this.messages = s.messages;
    return s;
  }
  addMessage(role, content, meta) {
    const msg = { id: 'msg_' + Date.now().toString(36), role, content, timestamp: Date.now(), tokens: Math.ceil((content || '').length / 4), attachments: meta?.attachments || [], toolCalls: meta?.toolCalls || [] };
    this.messages.push(msg);
    this.totalTokens += msg.tokens;
    this.totalCost += msg.tokens * 0.002 / 1000;
    return msg;
  }
  addToolCall(toolName, args, result) {
    const tc = { id: 'tc_' + Date.now().toString(36), tool: toolName, args: args || {}, result: result || null, status: result ? (result.error ? 'error' : 'success') : 'pending', timestamp: Date.now() };
    this.toolCalls.push(tc);
    return tc;
  }
  getTokenSummary() { return { total: this.totalTokens, cost: this.totalCost, messages: this.messages.length, avgPerMessage: this.messages.length ? Math.round(this.totalTokens / this.messages.length) : 0 }; }
  attachFile(name, path, type) { const f = { id: 'att_' + Date.now().toString(36), name, path, type }; this._attachedFiles.push(f); return f; }
  detachFile(id) { this._attachedFiles = this._attachedFiles.filter(f => f.id !== id); }
  getAttachedFiles() { return [...this._attachedFiles]; }
  clearAttached() { this._attachedFiles = []; }
}

function generateAIPanelJS() {
  return `
(function() {
  'use strict';

  // ── Constants ────────────────────────────────────────────────────
  const MAX_MESSAGES      = 500;
  const MAX_HISTORY       = 50;
  const TOKEN_COST_PER_1K = 0.002;
  const TYPING_SPEED_MS   = 18;
  const SUGGESTION_DELAY  = 2000;

  const MCP_TOOL_CATEGORIES = ${JSON.stringify(MCP_TOOL_CATEGORIES)};

  // ── Embedded CSS ─────────────────────────────────────────────────
  const AI_CSS = \`
    .ai-panel{font-family:'Segoe UI',system-ui,-apple-system,sans-serif;background:#0a0a0f;color:#ccc;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;position:relative}
    .ai-panel *{box-sizing:border-box}

    /* ── Tabs ── */
    .ai-tabs{display:flex;border-bottom:1px solid #222;flex-shrink:0}
    .ai-tab{flex:1;padding:6px 4px;text-align:center;font-size:10px;font-weight:700;color:#666;cursor:pointer;border-bottom:2px solid transparent;text-transform:uppercase;letter-spacing:.5px;transition:all .15s}
    .ai-tab:hover{color:#aaa;background:#111}
    .ai-tab.active{color:#66ccff;border-bottom-color:#66ccff;background:#0e0e16}

    /* ── Chat Area ── */
    .ai-chat-wrap{flex:1;display:flex;flex-direction:column;overflow:hidden;min-height:0}
    .ai-messages{flex:1;overflow-y:auto;padding:8px;display:flex;flex-direction:column;gap:6px}
    .ai-messages::-webkit-scrollbar{width:5px}
    .ai-messages::-webkit-scrollbar-track{background:transparent}
    .ai-messages::-webkit-scrollbar-thumb{background:#333;border-radius:3px}

    /* ── Message Bubbles ── */
    .ai-msg{max-width:92%;padding:8px 12px;border-radius:8px;font-size:12px;line-height:1.55;word-wrap:break-word;position:relative;animation:aiFadeIn .2s ease}
    .ai-msg.user{align-self:flex-end;background:#1a2a3a;border:1px solid #264060;color:#c8dff0;border-bottom-right-radius:2px}
    .ai-msg.assistant{align-self:flex-start;background:#151520;border:1px solid #2a2a30;color:#ccc;border-bottom-left-radius:2px}
    .ai-msg.system{align-self:center;background:#111;border:1px solid #222;color:#777;font-size:11px;border-radius:4px;text-align:center;max-width:80%}
    .ai-msg.error{align-self:center;background:#1a1010;border:1px solid #402020;color:#f06060;font-size:11px;border-radius:4px}
    .ai-msg-header{display:flex;align-items:center;gap:6px;margin-bottom:4px;font-size:10px;font-weight:600;color:#555}
    .ai-msg-header .ai-role{color:#66ccff;text-transform:uppercase;letter-spacing:.4px}
    .ai-msg-header .ai-time{color:#444;margin-left:auto}
    .ai-msg-body{white-space:pre-wrap}
    .ai-msg.user .ai-msg-header .ai-role{color:#60a0d0}
    .ai-msg.assistant .ai-msg-header .ai-role{color:#66ccff}

    /* ── Code Blocks ── */
    .ai-code-block{margin:6px 0;border:1px solid #222;border-radius:6px;overflow:hidden;background:#0c0c12}
    .ai-code-header{display:flex;align-items:center;justify-content:space-between;padding:4px 10px;background:#111;border-bottom:1px solid #222;font-size:10px;color:#666}
    .ai-code-lang{font-weight:700;color:#66ccff}
    .ai-code-copy{background:none;border:1px solid #333;color:#777;padding:2px 8px;border-radius:3px;cursor:pointer;font-size:10px}
    .ai-code-copy:hover{border-color:#66ccff;color:#66ccff}
    .ai-code-body{padding:8px 12px;font-family:'Cascadia Code','Fira Code','JetBrains Mono',monospace;font-size:11px;line-height:1.6;overflow-x:auto;white-space:pre;color:#ddd}
    .ai-code-body .kw{color:#c792ea}
    .ai-code-body .fn{color:#82aaff}
    .ai-code-body .str{color:#c3e88d}
    .ai-code-body .num{color:#f78c6c}
    .ai-code-body .cm{color:#546e7a}
    .ai-code-body .op{color:#89ddff}
    .ai-code-body .type{color:#ffcb6b}
    .ai-code-body .prop{color:#f07178}

    /* ── Tool Call Blocks ── */
    .ai-tool-call{margin:4px 0;border:1px solid #222;border-radius:6px;overflow:hidden;transition:border-color .15s}
    .ai-tool-call:hover{border-color:#333}
    .ai-tool-header{display:flex;align-items:center;gap:6px;padding:5px 10px;cursor:pointer;background:#111;user-select:none}
    .ai-tool-header:hover{background:#151520}
    .ai-tool-arrow{font-size:8px;color:#555;transition:transform .15s;width:10px;text-align:center}
    .ai-tool-call.open .ai-tool-arrow{transform:rotate(90deg)}
    .ai-tool-icon{width:18px;height:18px;display:flex;align-items:center;justify-content:center;border-radius:3px;font-size:10px;flex-shrink:0}
    .ai-tool-name{font-family:monospace;font-size:11px;color:#66ccff;flex:1}
    .ai-tool-status{font-size:10px;padding:1px 6px;border-radius:3px;font-weight:600}
    .ai-tool-status.pending{color:#f0c060;background:#2a2210}
    .ai-tool-status.success{color:#60f060;background:#102a10}
    .ai-tool-status.error{color:#f06060;background:#2a1010}
    .ai-tool-body{display:none;padding:8px 10px;background:#0c0c12;border-top:1px solid #1a1a1a}
    .ai-tool-call.open .ai-tool-body{display:block}
    .ai-tool-json{font-family:'Cascadia Code','Fira Code',monospace;font-size:10px;line-height:1.5;color:#aaa;white-space:pre;overflow-x:auto}
    .ai-tool-json .json-key{color:#66ccff}
    .ai-tool-json .json-str{color:#c3e88d}
    .ai-tool-json .json-num{color:#f78c6c}
    .ai-tool-json .json-bool{color:#c792ea}
    .ai-tool-json .json-null{color:#546e7a}

    /* ── Suggestions Panel ── */
    .ai-suggestions{display:flex;flex-wrap:wrap;gap:4px;padding:6px 8px;border-top:1px solid #1a1a1a;background:#0c0c12}
    .ai-suggestion{display:flex;align-items:center;gap:4px;padding:3px 8px;border:1px solid #222;border-radius:12px;font-size:10px;color:#888;cursor:pointer;transition:all .15s;white-space:nowrap}
    .ai-suggestion:hover{border-color:#66ccff;color:#66ccff;background:#0e1a24}
    .ai-suggestion .sug-icon{font-size:9px}

    /* ── Input Area ── */
    .ai-input-wrap{display:flex;align-items:flex-end;gap:6px;padding:6px 8px;border-top:1px solid #222;background:#0e0e14}
    .ai-input-attach{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:none;background:none;color:#666;cursor:pointer;border-radius:4px;font-size:14px;flex-shrink:0}
    .ai-input-attach:hover{background:#1a1a24;color:#66ccff}
    .ai-input-box{flex:1;display:flex;align-items:flex-end;border:1px solid #222;border-radius:8px;background:#0c0c12;padding:2px;transition:border-color .15s}
    .ai-input-box:focus-within{border-color:#66ccff}
    .ai-input{flex:1;background:transparent;border:none;color:#ccc;padding:6px 10px;font-size:12px;outline:none;resize:none;max-height:120px;min-height:28px;line-height:1.4;font-family:inherit}
    .ai-input::placeholder{color:#555}
    .ai-send{width:28px;height:28px;display:flex;align-items:center;justify-content:center;border:none;background:#66ccff;color:#0a0a0f;border-radius:6px;cursor:pointer;font-size:13px;flex-shrink:0;margin:2px;transition:opacity .15s}
    .ai-send:disabled{opacity:.3;cursor:default}
    .ai-send:hover:not(:disabled){opacity:.85}

    /* ── Token Counter ── */
    .ai-token-bar{display:flex;align-items:center;justify-content:space-between;padding:3px 10px;border-top:1px solid #1a1a1a;background:#0a0a0f;font-size:10px;color:#555}
    .ai-token-bar .tok-label{color:#444}
    .ai-token-bar .tok-value{color:#66ccff;font-family:monospace;font-weight:600}
    .ai-token-bar .tok-cost{color:#f0c060}

    /* ── History Sidebar ── */
    .ai-history-panel{display:none;flex-direction:column;width:100%;height:100%;position:absolute;top:0;left:0;background:#0a0a0f;z-index:5}
    .ai-history-panel.visible{display:flex}
    .ai-history-header{display:flex;align-items:center;padding:8px 10px;border-bottom:1px solid #222;gap:8px}
    .ai-history-header .ai-hdr-title{flex:1;font-size:11px;font-weight:700;color:#66ccff;text-transform:uppercase;letter-spacing:.4px}
    .ai-history-header .ai-hdr-close{width:20px;height:20px;display:flex;align-items:center;justify-content:center;border:none;background:none;color:#666;cursor:pointer;border-radius:3px;font-size:12px}
    .ai-history-header .ai-hdr-close:hover{background:#222;color:#ccc}
    .ai-history-list{flex:1;overflow-y:auto;padding:4px 0}
    .ai-history-item{padding:8px 12px;cursor:pointer;border-bottom:1px solid #111;transition:background .12s}
    .ai-history-item:hover{background:#111}
    .ai-history-item.active{background:#0e1a24;border-left:2px solid #66ccff}
    .ai-history-item .hi-title{font-size:12px;color:#ccc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ai-history-item .hi-meta{font-size:10px;color:#555;margin-top:2px}
    .ai-history-item .hi-meta .hi-date{margin-right:8px}
    .ai-history-item .hi-meta .hi-msgs{color:#66ccff}
    .ai-history-empty{padding:20px;text-align:center;color:#444;font-size:11px}

    /* ── Command Palette ── */
    .ai-palette-overlay{position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.7);display:none;align-items:flex-start;justify-content:center;z-index:9999;padding-top:15vh;backdrop-filter:blur(3px)}
    .ai-palette-overlay.visible{display:flex}
    .ai-palette{background:#151520;border:1px solid #333;border-radius:10px;box-shadow:0 12px 40px rgba(0,0,0,.6);width:480px;max-width:90vw;overflow:hidden}
    .ai-palette-input{width:100%;padding:12px 16px;background:#0c0c12;border:none;border-bottom:1px solid #222;color:#ccc;font-size:14px;outline:none}
    .ai-palette-input::placeholder{color:#444}
    .ai-palette-list{max-height:320px;overflow-y:auto;padding:4px 0}
    .ai-palette-item{display:flex;align-items:center;gap:10px;padding:8px 16px;cursor:pointer;transition:background .12s}
    .ai-palette-item:hover,.ai-palette-item.selected{background:#1a2a3a}
    .ai-palette-item .pi-icon{width:22px;height:22px;display:flex;align-items:center;justify-content:center;border-radius:4px;font-size:10px;flex-shrink:0}
    .ai-palette-item .pi-label{font-size:12px;color:#ccc;flex:1}
    .ai-palette-item .pi-desc{font-size:10px;color:#555}
    .ai-palette-item .pi-cat{font-size:9px;padding:1px 6px;border-radius:3px;color:#888;background:#1a1a20}

    /* ── Typing Indicator ── */
    .ai-typing{display:flex;align-items:center;gap:4px;padding:4px 12px;align-self:flex-start}
    .ai-typing-dot{width:5px;height:5px;border-radius:50%;background:#66ccff;animation:aiTyping 1.2s infinite}
    .ai-typing-dot:nth-child(2){animation-delay:.15s}
    .ai-typing-dot:nth-child(3){animation-delay:.3s}
    @keyframes aiTyping{0%,60%,100%{opacity:.2;transform:translateY(0)}30%{opacity:1;transform:translateY(-3px)}}
    @keyframes aiFadeIn{from{opacity:0;transform:translateY(4px)}to{opacity:1;transform:translateY(0)}}

    /* ── File Attachment Chip ── */
    .ai-attach-chip{display:flex;align-items:center;gap:4px;padding:3px 8px;background:#111;border:1px solid #222;border-radius:4px;font-size:10px;color:#888;margin:0 8px 4px}
    .ai-attach-chip .ac-icon{color:#66ccff}
    .ai-attach-chip .ac-name{color:#ccc}
    .ai-attach-chip .ac-remove{color:#666;cursor:pointer;margin-left:4px}
    .ai-attach-chip .ac-remove:hover{color:#f06060}
  \`;

  // ── AIPanelState Class ──────────────────────────────────────────
  class AIPanelState {
    constructor() {
      this.messages = [];
      this.toolCalls = [];
      this.history = [];
      this.sessions = this._loadSessions();
      this.activeSessionId = null;
      this.totalTokens = 0;
      this.totalCost = 0;
      this._streamQueue = [];
      this._streaming = false;
      this._attachedFiles = [];
    }

    // ── Session persistence ──
    _loadSessions() {
      try {
        const raw = localStorage.getItem('vengiance_ai_sessions');
        return raw ? JSON.parse(raw) : [];
      } catch (e) { return []; }
    }

    _saveSessions() {
      try {
        localStorage.setItem('vengiance_ai_sessions', JSON.stringify(this.sessions.slice(-MAX_HISTORY)));
      } catch (e) { /* non-fatal */ }
    }

    newSession(title) {
      const session = {
        id: 'sess_' + Date.now().toString(36),
        title: title || 'New Session',
        messages: [],
        created: Date.now(),
        updated: Date.now(),
      };
      this.sessions.push(session);
      this.activeSessionId = session.id;
      this.messages = session.messages;
      this._saveSessions();
      return session;
    }

    loadSession(id) {
      const s = this.sessions.find(x => x.id === id);
      if (!s) return null;
      this.activeSessionId = id;
      this.messages = s.messages;
      return s;
    }

    deleteSession(id) {
      this.sessions = this.sessions.filter(x => x.id !== id);
      if (this.activeSessionId === id) {
        this.activeSessionId = null;
        this.messages = [];
      }
      this._saveSessions();
    }

    // ── Messages ──
    addMessage(role, content, meta) {
      const msg = {
        id: 'msg_' + Date.now().toString(36) + Math.random().toString(36).substr(2, 4),
        role,
        content,
        timestamp: Date.now(),
        tokens: this._estimateTokens(content),
        attachments: meta?.attachments || [],
        toolCalls: meta?.toolCalls || [],
      };
      this.messages.push(msg);
      if (this.messages.length > MAX_MESSAGES) this.messages.shift();
      this.totalTokens += msg.tokens;
      this.totalCost += msg.tokens * TOKEN_COST_PER_1K / 1000;

      const session = this.sessions.find(x => x.id === this.activeSessionId);
      if (session) {
        session.updated = Date.now();
        if (session.messages.length === 1 && role === 'user') {
          session.title = content.slice(0, 60) + (content.length > 60 ? '...' : '');
        }
      }
      this._saveSessions();
      return msg;
    }

    addToolCall(toolName, args, result) {
      const tc = {
        id: 'tc_' + Date.now().toString(36),
        tool: toolName,
        args: args || {},
        result: result || null,
        status: result ? (result.error ? 'error' : 'success') : 'pending',
        timestamp: Date.now(),
      };
      this.toolCalls.push(tc);
      return tc;
    }

    updateToolCall(id, result) {
      const tc = this.toolCalls.find(x => x.id === id);
      if (tc) {
        tc.result = result;
        tc.status = result ? (result.error ? 'error' : 'success') : 'pending';
      }
      return tc;
    }

    // ── Streaming queue ──
    enqueueStream(text) {
      this._streamQueue.push(...text);
    }

    dequeueStream() {
      return this._streamQueue.shift();
    }

    get hasStream() { return this._streamQueue.length > 0; }

    // ── Token estimation ──
    _estimateTokens(text) {
      if (!text) return 0;
      return Math.ceil(text.length / 4);
    }

    getTokenSummary() {
      return {
        total: this.totalTokens,
        cost: this.totalCost,
        messages: this.messages.length,
        avgPerMessage: this.messages.length ? Math.round(this.totalTokens / this.messages.length) : 0,
      };
    }

    // ── Attachments ──
    attachFile(name, path, type) {
      const file = { id: 'att_' + Date.now().toString(36), name, path, type };
      this._attachedFiles.push(file);
      return file;
    }

    detachFile(id) {
      this._attachedFiles = this._attachedFiles.filter(f => f.id !== id);
    }

    getAttachedFiles() {
      return [...this._attachedFiles];
    }

    clearAttached() {
      this._attachedFiles = [];
    }
  }

  // ── AI Panel UI Generator ────────────────────────────────────────
  function createAIPanel(containerId) {
    const container = document.getElementById(containerId);
    if (!container) return null;

    const state = new AIPanelState();
    const catColors = ${JSON.stringify(Object.fromEntries(
      Object.entries(MCP_TOOL_CATEGORIES).map(([k, v]) => [k, v.color])
    ))};
    const paletteData = ${JSON.stringify(AI_COMMAND_PALETTE)};
    const suggestionsData = ${JSON.stringify(AI_SUGGESTIONS)};
    const toolCategoryMap = ${JSON.stringify(Object.fromEntries(
      Object.entries(MCP_TOOL_CATEGORIES).map(([k, v]) => [
        k,
        v.tools.map(t => ({ name: t.name, category: k, label: v.label, color: v.color, icon: v.icon }))
      ])
    ))};
    const allTools = Object.values(toolCategoryMap).flat();

    container.innerHTML = '';
    container.className = 'ai-panel';

    const styleEl = document.createElement('style');
    styleEl.textContent = AI_CSS;
    container.appendChild(styleEl);

    // ── Tab bar ──
    const tabs = document.createElement('div');
    tabs.className = 'ai-tabs';
    ['Chat', 'Tools', 'History'].forEach((label, i) => {
      const tab = document.createElement('div');
      tab.className = 'ai-tab' + (i === 0 ? ' active' : '');
      tab.textContent = label;
      tab.dataset.tab = label.toLowerCase();
      tab.onclick = () => switchTab(label.toLowerCase());
      tabs.appendChild(tab);
    });
    container.appendChild(tabs);

    // ── Chat Panel ──
    const chatWrap = document.createElement('div');
    chatWrap.className = 'ai-chat-wrap';
    chatWrap.id = 'aiChatWrap';

    const messagesEl = document.createElement('div');
    messagesEl.className = 'ai-messages';
    messagesEl.id = 'aiMessages';
    chatWrap.appendChild(messagesEl);

    // Suggestions
    const sugEl = document.createElement('div');
    sugEl.className = 'ai-suggestions';
    sugEl.id = 'aiSuggestions';
    chatWrap.appendChild(sugEl);

    // Input
    const inputWrap = document.createElement('div');
    inputWrap.className = 'ai-input-wrap';

    const attachBtn = document.createElement('button');
    attachBtn.className = 'ai-input-attach';
    attachBtn.innerHTML = '&#128206;';
    attachBtn.title = 'Attach file';
    attachBtn.onclick = () => triggerFileAttach();
    inputWrap.appendChild(attachBtn);

    const attachInput = document.createElement('input');
    attachInput.type = 'file';
    attachInput.style.display = 'none';
    attachInput.id = 'aiFileInput';
    attachInput.multiple = true;
    attachInput.onchange = (e) => handleFileAttach(e.target.files);
    inputWrap.appendChild(attachInput);

    const inputBox = document.createElement('div');
    inputBox.className = 'ai-input-box';

    const textInput = document.createElement('textarea');
    textInput.className = 'ai-input';
    textInput.id = 'aiInput';
    textInput.placeholder = 'Ask AI anything about your scene...';
    textInput.rows = 1;
    textInput.addEventListener('input', autoResizeInput);
    textInput.addEventListener('keydown', handleInputKey);
    inputBox.appendChild(textInput);

    const sendBtn = document.createElement('button');
    sendBtn.className = 'ai-send';
    sendBtn.id = 'aiSend';
    sendBtn.innerHTML = '&#9654;';
    sendBtn.title = 'Send (Enter)';
    sendBtn.disabled = true;
    sendBtn.onclick = sendMessage;
    inputBox.appendChild(sendBtn);

    inputWrap.appendChild(inputBox);
    chatWrap.appendChild(inputWrap);

    // Token bar
    const tokenBar = document.createElement('div');
    tokenBar.className = 'ai-token-bar';
    tokenBar.id = 'aiTokenBar';
    tokenBar.innerHTML = '<span class="tok-label">Tokens:</span> <span class="tok-value" id="aiTokenCount">0</span> <span class="tok-cost" id="aiTokenCost">$0.00</span>';
    chatWrap.appendChild(tokenBar);

    container.appendChild(chatWrap);

    // ── Tools Panel (hidden) ──
    const toolsPanel = document.createElement('div');
    toolsPanel.className = 'ai-history-panel';
    toolsPanel.id = 'aiToolsPanel';
    toolsPanel.innerHTML = buildToolsPanelHTML();
    container.appendChild(toolsPanel);

    // ── History Panel (hidden) ──
    const historyPanel = document.createElement('div');
    historyPanel.className = 'ai-history-panel';
    historyPanel.id = 'aiHistoryPanel';
    container.appendChild(historyPanel);

    // ── Command Palette Overlay ──
    const paletteOverlay = document.createElement('div');
    paletteOverlay.className = 'ai-palette-overlay';
    paletteOverlay.id = 'aiPaletteOverlay';
    paletteOverlay.innerHTML = buildPaletteHTML();
    container.appendChild(paletteOverlay);

    // ── Event handlers ──
    let selectedPaletteIdx = 0;

    function switchTab(tab) {
      tabs.querySelectorAll('.ai-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
      chatWrap.style.display = tab === 'chat' ? '' : 'none';
      toolsPanel.classList.toggle('visible', tab === 'tools');
      historyPanel.classList.toggle('visible', tab === 'history');
      if (tab === 'history') renderHistory();
    }

    function autoResizeInput() {
      textInput.style.height = 'auto';
      textInput.style.height = Math.min(textInput.scrollHeight, 120) + 'px';
      sendBtn.disabled = !textInput.value.trim();
    }

    function handleInputKey(e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      }
    }

    // ── Send message ──
    function sendMessage() {
      const text = textInput.value.trim();
      if (!text) return;

      if (!state.activeSessionId) {
        state.newSession();
      }

      const attachments = state.getAttachedFiles();
      state.addMessage('user', text, { attachments });
      renderMessage(state.messages[state.messages.length - 1]);
      textInput.value = '';
      autoResizeInput();
      state.clearAttached();
      renderAttachChips();
      updateTokenBar();
      scrollToBottom();
      showTypingIndicator();

      setTimeout(() => {
        removeTypingIndicator();
        const response = generateMockResponse(text);
        state.addMessage('assistant', response.text, { toolCalls: response.toolCalls || [] });
        renderMessage(state.messages[state.messages.length - 1]);
        updateTokenBar();
        scrollToBottom();
        showSuggestions(text);
      }, 600 + Math.random() * 1200);
    }

    // ── Mock AI response ──
    function generateMockResponse(input) {
      const lower = input.toLowerCase();
      let text = '';
      let toolCalls = [];

      // Helper to execute viewport function and log success
      function runCmd(msg, fn) {
        try {
          fn();
          return { status: 'success', result: msg };
        } catch (e) {
          return { status: 'error', result: e.message };
        }
      }

      if (lower.includes('add a cube') || lower.includes('create a cube') || lower.includes('add cube')) {
        const res = runCmd('Cube added', () => { if (window.addMesh) window.addMesh('box'); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'box' }, status: res.status });
        text = 'I\\'ve added a cube to the scene at the default position. You can select it and change its color or roughness in the Properties panel.';
      } 
      else if (lower.includes('add a sphere') || lower.includes('create a sphere') || lower.includes('add sphere')) {
        const res = runCmd('Sphere added', () => { if (window.addMesh) window.addMesh('sphere'); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'sphere' }, status: res.status });
        text = 'I\\'ve added a sphere to the scene. Try modifying its metallic or roughness properties for different looks!';
      }
      else if (lower.includes('add a cylinder') || lower.includes('create a cylinder') || lower.includes('add cylinder')) {
        const res = runCmd('Cylinder added', () => { if (window.addMesh) window.addMesh('cylinder'); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'cylinder' }, status: res.status });
        text = 'Added a cylinder to the scene hierarchy.';
      }
      else if (lower.includes('add a plane') || lower.includes('create a plane') || lower.includes('add plane')) {
        const res = runCmd('Plane added', () => { if (window.addMesh) window.addMesh('plane'); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'plane' }, status: res.status });
        text = 'Added a ground plane to the scene.';
      }
      else if (lower.includes('add a light') || lower.includes('add light') || lower.includes('create light')) {
        const res = runCmd('Light added', () => { if (window.addLight) window.addLight(); });
        toolCalls.push({ tool: 'render.set_lighting', args: { type: 'point' }, status: res.status });
        text = 'Created a point light in the scene to illuminate your objects.';
      }
      else if (lower.includes('add a tree') || lower.includes('add tree') || lower.includes('create tree')) {
        const res = runCmd('Tree added', () => { if (window.addTree) window.addTree(); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'tree' }, status: res.status });
        text = 'Procedurally generated a tree in the 3D scene.';
      }
      else if (lower.includes('add grass') || lower.includes('create grass')) {
        const res = runCmd('Grass added', () => { if (window.addGrass) window.addGrass(); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'grass' }, status: res.status });
        text = 'Created a grass particle layer in the scene.';
      }
      else if (lower.includes('add rock') || lower.includes('create rock') || lower.includes('add a rock')) {
        const res = runCmd('Rock added', () => { if (window.addRock) window.addRock(); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'rock' }, status: res.status });
        text = 'Added a procedurally distorted rock to the scene.';
      }
      else if (lower.includes('create game') || lower.includes('setup game') || lower.includes('game scene')) {
        const res = runCmd('Game scene generated', () => { if (window.genGame) window.genGame(); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'game_arena' }, status: res.status });
        text = 'Successfully generated the Cat & Mouse game arena! Added enclosing walls, a player cat, and a target mouse. Switch to the **Game** workspace to play it!';
      }
      else if (lower.includes('create forest') || lower.includes('setup forest') || lower.includes('generate forest')) {
        const res = runCmd('Forest generated', () => { if (window.genForest) window.genForest(); });
        toolCalls.push({ tool: 'scene.add_object', args: { type: 'forest' }, status: res.status });
        text = 'Generated a procedural forest with trees, rocks, and a grass field!';
      }
      else if (lower.includes('create cinematic') || lower.includes('cinematic mode') || lower.includes('showcase')) {
        const res = runCmd('Cinematic scene generated', () => { if (window.genShowcase) window.genShowcase(); });
        toolCalls.push({ tool: 'render.post_process', args: { bloom: 0.6 }, status: res.status });
        text = 'Switched viewport to Cinematic Mode with high-intensity bloom and cinematic camera orbits!';
      }
      else if (lower.includes('play cat sound') || lower.includes('meow')) {
        const res = runCmd('Sound played', () => { if (window.genCatSound) window.genCatSound(); });
        toolCalls.push({ tool: 'audio.play', args: { clip: 'cat_meow' }, status: res.status });
        text = 'Synthesized a cat meow sound via Web Audio API oscillators and played it!';
      }
      else if (lower.includes('play footstep') || lower.includes('walk sound') || lower.includes('footstep')) {
        const res = runCmd('Footstep sound played', () => { if (window.playFoleySound) window.playFoleySound('footstep'); });
        toolCalls.push({ tool: 'audio.play', args: { clip: 'footstep' }, status: res.status });
        text = 'Synthesized a realistic wood-surface footstep sound using Foley physical modeling.';
      }
      else if (lower.includes('play wind') || lower.includes('wind sound')) {
        const res = runCmd('Wind sound played', () => { if (window.playFoleySound) window.playFoleySound('wind'); });
        toolCalls.push({ tool: 'audio.play', args: { clip: 'wind' }, status: res.status });
        text = 'Synthesized a spatial wind soundscape using resonant bandpass noise generators.';
      }
      else if (lower.includes('play explosion') || lower.includes('bang') || lower.includes('explosion')) {
        const res = runCmd('Explosion sound played', () => { if (window.playFoleySound) window.playFoleySound('explosion'); });
        toolCalls.push({ tool: 'audio.play', args: { clip: 'explosion' }, status: res.status });
        text = 'Synthesized a deep explosive impact sound via physical modal filtering.';
      }
      else if (lower.includes('change color to') || lower.includes('set color to')) {
        const match = input.match(/(?:color to\\s+)(#[0-9a-fA-F]{6}|[a-zA-Z]+)/i);
        const col = match ? match[1] : '#ffcc00';
        const res = runCmd(\`Color changed to \${col}\`, () => {
          if (window.updateMat && document.getElementById('p-color')) {
            document.getElementById('p-color').value = col.startsWith('#') ? col : '#ffa500';
            window.updateMat();
          }
        });
        toolCalls.push({ tool: 'material.set_property', args: { property: 'color', value: col }, status: res.status });
        text = \`Changed the color of the selected object to \${col}.\`;
      }
      else if (lower.includes('set roughness to') || lower.includes('change roughness to')) {
        const match = input.match(/(?:roughness to\\s+)([0-9.]+)/i);
        const val = match ? parseFloat(match[1]) : 0.5;
        const res = runCmd(\`Roughness set to \${val}\`, () => {
          if (window.updateMat && document.getElementById('p-rough')) {
            document.getElementById('p-rough').value = val;
            window.updateMat();
          }
        });
        toolCalls.push({ tool: 'material.set_property', args: { property: 'roughness', value: val }, status: res.status });
        text = \`Roughness adjusted to \${val} (glossy to diffuse scale).\`;
      }
      else if (lower.includes('play note') || lower.includes('play tone')) {
        const match = input.match(/(?:note|tone\\s+)([0-9.]+)/i);
        const freq = match ? parseFloat(match[1]) : 440;
        const res = runCmd(\`Note \${freq}Hz played\`, () => {
          if (window.VENGIANCE && window.VENGIANCE.playNote) {
            window.VENGIANCE.playNote(freq, 0.5);
          }
        });
        toolCalls.push({ tool: 'audio.play', args: { freq }, status: res.status });
        text = \`Played note at \${freq}Hz frequency using the Audio Mixer Synth engine.\`;
      }
      else if (lower.includes('help') || lower.includes('what can you do')) {
        text = 'I am your AI Creative Partner! I have chat control over the entire workspace. You can ask me to:\\n\\n- **Add primitives**: "Add a cube", "Add a sphere", "Add a plane"\\n- **Procedural elements**: "Add a tree", "Add grass", "Add rock"\\n- **Sound design**: "Play note 440", "Play cat sound meow"\\n- **Material editing**: "Change color to #ff00ff", "Set roughness to 0.1"\\n- **Automation**: "Create game scene", "Create forest", "Create cinematic"';
      }
      else {
        text = 'I understand you\\'re asking: \\"' + input + '\\"\\n\\nI can automate operations for you. Try asking:\\n- "Add a cube to the scene"\\n- "Create game scene"\\n- "Play cat sound meow"\\n- "Set color to #ff0000"';
      }

      return { text, toolCalls };
    }

    // ── Render single message ──
    function renderMessage(msg) {
      const div = document.createElement('div');
      div.className = 'ai-msg ' + msg.role;
      div.dataset.msgId = msg.id;

      if (msg.role !== 'system') {
        const header = document.createElement('div');
        header.className = 'ai-msg-header';
        header.innerHTML = '<span class="ai-role">' + (msg.role === 'user' ? 'You' : 'AI') + '</span>'
          + '<span class="ai-time">' + formatTime(msg.timestamp) + '</span>';
        div.appendChild(header);
      }

      // Attachments
      if (msg.attachments && msg.attachments.length) {
        msg.attachments.forEach(a => {
          const chip = document.createElement('div');
          chip.className = 'ai-attach-chip';
          chip.innerHTML = '<span class="ac-icon">&#128196;</span><span class="ac-name">' + escHtml(a.name) + '</span>';
          div.appendChild(chip);
        });
      }

      // Tool calls
      if (msg.toolCalls && msg.toolCalls.length) {
        msg.toolCalls.forEach(tc => {
          div.appendChild(renderToolCall(tc));
        });
      }

      // Body with syntax highlighting
      const body = document.createElement('div');
      body.className = 'ai-msg-body';
      body.innerHTML = renderMarkdown(msg.content);
      div.appendChild(body);

      messagesEl.appendChild(div);
    }

    // ── Render tool call block ──
    function renderToolCall(tc) {
      const cat = allTools.find(t => t.name === tc.tool);
      const color = cat?.color || '#666';
      const icon = cat?.icon || '?';

      const block = document.createElement('div');
      block.className = 'ai-tool-call';
      block.dataset.tcId = tc.id;

      const header = document.createElement('div');
      header.className = 'ai-tool-header';
      header.innerHTML = '<span class="ai-tool-arrow">&#9654;</span>'
        + '<span class="ai-tool-icon" style="background:' + color + '20;color:' + color + '">' + icon + '</span>'
        + '<span class="ai-tool-name">' + escHtml(tc.tool) + '</span>'
        + '<span class="ai-tool-status ' + tc.status + '">' + tc.status + '</span>';
      header.onclick = () => block.classList.toggle('open');
      block.appendChild(header);

      const body = document.createElement('div');
      body.className = 'ai-tool-body';
      body.innerHTML = '<div class="ai-tool-json">' + highlightJSON(JSON.stringify({ args: tc.args, result: tc.result }, null, 2)) + '</div>';
      block.appendChild(body);

      return block;
    }

    // ── Markdown-like rendering with code blocks ──
    function renderMarkdown(text) {
      if (!text) return '';
      let html = escHtml(text);

      // Code blocks: [lang]...[/lang] bracket-delimited (avoids template literal conflicts)
      html = html.replace(/\\[(\\w+)\\n([\\s\\S]*?)\\n\\[\\/\\1\\]/g, function(_, lang, code) {
        var highlighted = highlightCode(code.trim(), lang);
        var btnId = 'copy_' + Math.random().toString(36).slice(2,8);
        return '<div class="ai-code-block">'
          + '<div class="ai-code-header"><span class="ai-code-lang">' + lang + '</span>'
          + '<button class="ai-code-copy" id="' + btnId + '">Copy</button></div>'
          + '<div class="ai-code-body">' + highlighted + '</div></div>';
      });

      // Inline code
      html = html.replace(/\`([^\`]+)\`/g, '<code style="background:#1a1a24;padding:1px 5px;border-radius:3px;font-family:monospace;font-size:11px;color:#66ccff">$1</code>');

      // Bold
      html = html.replace(/\\*\\*([^*]+)\\*\\*/g, '<strong style="color:#ddd">$1</strong>');

      // Line breaks
      html = html.replace(/\\n/g, '<br>');

      return html;
    }

    // ── Syntax highlighting (basic) ──
    function highlightCode(code, lang) {
      let highlighted = code;
      if (lang === 'glsl' || lang === 'javascript' || lang === 'js' || lang === 'ts') {
        highlighted = highlighted
          .replace(/\\b(vec[234]|float|int|bool|mat[23]|sampler[2D3]|uniform|varying|attribute|in|out|void|const|if|else|for|while|return|class|function|var|let|const|new|this)\\b/g, '<span class="kw">$1</span>')
          .replace(/\\b([a-zA-Z_][\\w]*)\\s*(?=\\()/g, '<span class="fn">$1</span>')
          .replace(/(\\d+\\.?\\d*)/g, '<span class="num">$1</span>')
          .replace(/(\\/\\/[^\\n]*)/g, '<span class="cm">$1</span>')
          .replace(/('(?:[^'\\\\]|\\\\.)*'|"(?:[^"\\\\]|\\\\.)*")/g, '<span class="str">$1</span>');
      } else if (lang === 'json') {
        highlighted = highlightJSON(highlighted);
      }
      return highlighted;
    }

    function highlightJSON(json) {
      return json
        .replace(/"([^"]+)"(?=\\s*:)/g, '<span class="json-key">"$1"</span>')
        .replace(/:\\s*"([^"]*)"/g, ': <span class="json-str">"$1"</span>')
        .replace(/:\\s*(\\d+\\.?\\d*)/g, ': <span class="json-num">$1</span>')
        .replace(/:\\s*(true|false)/g, ': <span class="json-bool">$1</span>')
        .replace(/:\\s*(null)/g, ': <span class="json-null">$1</span>');
    }

    // ── Tools panel ──
    function buildToolsPanelHTML() {
      let html = '<div class="ai-history-header"><span class="ai-hdr-title">MCP Tools</span></div>';
      html += '<div class="ai-history-list" style="padding:8px">';
      for (const [catKey, cat] of Object.entries(MCP_TOOL_CATEGORIES)) {
        html += '<div style="padding:6px 12px;font-size:10px;font-weight:700;color:' + cat.color + ';text-transform:uppercase;letter-spacing:.5px;margin-top:8px">' + cat.icon + ' ' + cat.label + '</div>';
        cat.tools.forEach(tool => {
          html += '<div class="ai-history-item" style="padding:6px 20px" onclick="window.VGUI && window.VGUI.aiPanel && window.VGUI.aiPanel.insertToolPrompt(\\'' + tool.name + '\\')">';
          html += '<div class="hi-title" style="font-family:monospace;font-size:11px;color:#66ccff">' + tool.name + '</div>';
          html += '<div class="hi-meta" style="font-size:9px;color:#555">' + tool.params.join(', ') + '</div>';
          html += '</div>';
        });
      }
      html += '</div>';
      return html;
    }

    // ── Command Palette ──
    function buildPaletteHTML() {
      let html = '<div class="ai-palette"><input class="ai-palette-input" id="aiPaletteInput" placeholder="Type a command..." autocomplete="off"><div class="ai-palette-list" id="aiPaletteList">';
      paletteData.forEach((cmd, i) => {
        const cat = MCP_TOOL_CATEGORIES[cmd.category];
        html += '<div class="ai-palette-item' + (i === 0 ? ' selected' : '') + '" data-cmd="' + cmd.id + '">'
          + '<span class="pi-icon" style="background:' + (cat?.color || '#666') + '20;color:' + (cat?.color || '#666') + '">' + (cat?.icon || '?') + '</span>'
          + '<div style="flex:1"><div class="pi-label">' + cmd.label + '</div><div class="pi-desc">' + cmd.desc + '</div></div>'
          + '<span class="pi-cat">' + (cat?.label || cmd.category) + '</span>'
          + '</div>';
      });
      html += '</div></div>';
      return html;
    }

    // ── Palette filtering ──
    function initPalette() {
      const input = document.getElementById('aiPaletteInput');
      const list = document.getElementById('aiPaletteList');
      if (!input || !list) return;

      input.addEventListener('input', () => {
        const q = input.value.toLowerCase();
        let idx = 0;
        list.querySelectorAll('.ai-palette-item').forEach(item => {
          const label = item.querySelector('.pi-label')?.textContent.toLowerCase() || '';
          const desc = item.querySelector('.pi-desc')?.textContent.toLowerCase() || '';
          const match = !q || label.includes(q) || desc.includes(q);
          item.style.display = match ? '' : 'none';
          if (match) {
            item.classList.toggle('selected', idx === 0);
            idx++;
          }
        });
        selectedPaletteIdx = 0;
      });

      input.addEventListener('keydown', (e) => {
        const items = [...list.querySelectorAll('.ai-palette-item')].filter(x => x.style.display !== 'none');
        if (e.key === 'ArrowDown') { e.preventDefault(); selectedPaletteIdx = Math.min(selectedPaletteIdx + 1, items.length - 1); updatePaletteSelection(items); }
        if (e.key === 'ArrowUp') { e.preventDefault(); selectedPaletteIdx = Math.max(selectedPaletteIdx - 1, 0); updatePaletteSelection(items); }
        if (e.key === 'Enter') { e.preventDefault(); if (items[selectedPaletteIdx]) executePaletteCommand(items[selectedPaletteIdx].dataset.cmd); }
        if (e.key === 'Escape') { togglePalette(false); }
      });

      list.addEventListener('click', (e) => {
        const item = e.target.closest('.ai-palette-item');
        if (item) executePaletteCommand(item.dataset.cmd);
      });
    }

    function updatePaletteSelection(items) {
      items.forEach((item, i) => item.classList.toggle('selected', i === selectedPaletteIdx));
    }

    function togglePalette(show) {
      const overlay = document.getElementById('aiPaletteOverlay');
      if (!overlay) return;
      overlay.classList.toggle('visible', show);
      if (show) {
        const input = document.getElementById('aiPaletteInput');
        if (input) { input.value = ''; input.focus(); }
        selectedPaletteIdx = 0;
      }
    }

    function executePaletteCommand(cmdId) {
      togglePalette(false);
      const cmd = paletteData.find(c => c.id === cmdId);
      if (!cmd) return;
      textInput.value = cmd.label;
      autoResizeInput();
      sendMessage();
    }

    // ── Suggestions ──
    function showSuggestions(lastInput) {
      sugEl.innerHTML = '';
      const applicable = suggestionsData.filter(() => Math.random() > 0.5).slice(0, 3);
      applicable.forEach(sug => {
        const chip = document.createElement('div');
        chip.className = 'ai-suggestion';
        chip.innerHTML = '<span class="sug-icon">&#10024;</span>' + escHtml(sug.text.slice(0, 60));
        chip.title = sug.text;
        chip.onclick = () => {
          const cmd = paletteData.find(c => c.id === sug.action);
          if (cmd) {
            textInput.value = cmd.label;
            autoResizeInput();
            sendMessage();
          }
        };
        sugEl.appendChild(chip);
      });
    }

    // ── File attachment ──
    function triggerFileAttach() {
      document.getElementById('aiFileInput')?.click();
    }

    function handleFileAttach(files) {
      if (!files) return;
      for (const f of files) {
        state.attachFile(f.name, f.name, f.type);
      }
      renderAttachChips();
    }

    function renderAttachChips() {
      const existing = messagesEl.parentElement.querySelectorAll('.ai-attach-chip');
      existing.forEach(e => e.remove());
      const chips = document.createElement('div');
      chips.style.cssText = 'display:flex;flex-wrap:wrap;padding:0 8px';
      state.getAttachedFiles().forEach(f => {
        const chip = document.createElement('div');
        chip.className = 'ai-attach-chip';
        chip.innerHTML = '<span class="ac-icon">&#128196;</span><span class="ac-name">' + escHtml(f.name) + '</span><span class="ac-remove" data-id="' + f.id + '">&#10005;</span>';
        chip.querySelector('.ac-remove').onclick = () => { state.detachFile(f.id); renderAttachChips(); };
        chips.appendChild(chip);
      });
      const inputWrap = chatWrap.querySelector('.ai-input-wrap');
      if (chips.children.length) inputWrap.insertBefore(chips, inputWrap.firstChild);
    }

    // ── History ──
    function renderHistory() {
      const panel = document.getElementById('aiHistoryPanel');
      if (!panel) return;
      let html = '<div class="ai-history-header"><span class="ai-hdr-title">Sessions</span>'
        + '<button class="ai-hdr-close" onclick="window.VGUI && window.VGUI.aiPanel && window.VGUI.aiPanel.newSession()">+ New</button></div>';
      html += '<div class="ai-history-list">';
      if (state.sessions.length === 0) {
        html += '<div class="ai-history-empty">No previous sessions</div>';
      }
      [...state.sessions].reverse().forEach(s => {
        const isActive = s.id === state.activeSessionId;
        const msgCount = s.messages.length;
        html += '<div class="ai-history-item' + (isActive ? ' active' : '') + '" data-sid="' + s.id + '">'
          + '<div class="hi-title">' + escHtml(s.title) + '</div>'
          + '<div class="hi-meta"><span class="hi-date">' + formatDate(s.updated) + '</span><span class="hi-msgs">' + msgCount + ' messages</span></div>'
          + '</div>';
      });
      html += '</div>';
      panel.innerHTML = html;

      panel.querySelectorAll('.ai-history-item').forEach(item => {
        item.addEventListener('click', () => {
          const sid = item.dataset.sid;
          state.loadSession(sid);
          messagesEl.innerHTML = '';
          state.messages.forEach(m => renderMessage(m));
          scrollToBottom();
          switchTab('chat');
        });
      });
    }

    // ── Typing indicator ──
    function showTypingIndicator() {
      removeTypingIndicator();
      const el = document.createElement('div');
      el.className = 'ai-typing';
      el.id = 'aiTyping';
      el.innerHTML = '<div class="ai-typing-dot"></div><div class="ai-typing-dot"></div><div class="ai-typing-dot"></div>';
      messagesEl.appendChild(el);
      scrollToBottom();
    }

    function removeTypingIndicator() {
      document.getElementById('aiTyping')?.remove();
    }

    // ── Token bar ──
    function updateTokenBar() {
      const summary = state.getTokenSummary();
      const tokEl = document.getElementById('aiTokenCount');
      const costEl = document.getElementById('aiTokenCost');
      if (tokEl) tokEl.textContent = summary.total.toLocaleString();
      if (costEl) costEl.textContent = '$' + summary.cost.toFixed(4);
    }

    // ── Scroll ──
    function scrollToBottom() {
      requestAnimationFrame(() => { messagesEl.scrollTop = messagesEl.scrollHeight; });
    }

    // ── Utils ──
    function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
    function formatTime(ts) { const d = new Date(ts); return d.getHours().toString().padStart(2,'0') + ':' + d.getMinutes().toString().padStart(2,'0'); }
    function formatDate(ts) { const d = new Date(ts); return d.toLocaleDateString() + ' ' + formatTime(ts); }

    // ── Keyboard shortcuts ──
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        togglePalette(true);
      }
      if (e.key === 'Escape') {
        togglePalette(false);
      }
    });

    // ── Event delegation: copy buttons in code blocks ──
    messagesEl.addEventListener('click', function(e) {
      var btn = e.target.closest('.ai-code-copy');
      if (!btn) return;
      var block = btn.closest('.ai-code-block');
      if (!block) return;
      var codeBody = block.querySelector('.ai-code-body');
      if (codeBody && navigator.clipboard) {
        navigator.clipboard.writeText(codeBody.textContent);
        var orig = btn.textContent;
        btn.textContent = 'Copied!';
        setTimeout(function() { btn.textContent = orig; }, 1500);
      }
    });

    // ── Init ──
    initPalette();
    showSuggestions();

    // Welcome message
    if (!state.activeSessionId) {
      state.newSession('New Session');
      state.addMessage('system', 'AI Assistant ready. Ask about your scene, materials, rendering, or anything in the workspace.');
      renderMessage(state.messages[0]);
    }

    // ── Public API ──
    return {
      state,
      sendMessage,
      togglePalette,
      newSession: () => { state.newSession(); messagesEl.innerHTML = ''; },
      insertToolPrompt: (toolName) => { textInput.value = 'Use tool: ' + toolName; autoResizeInput(); textInput.focus(); },
      destroy: () => { container.innerHTML = ''; },
    };
  }

  // ── Exports ──
  window.AIPanelState = AIPanelState;
  window.createAIPanel = createAIPanel;
})();
  `;
}

export { AIPanelState, generateAIPanelJS, MCP_TOOL_CATEGORIES, AI_COMMAND_PALETTE, AI_SUGGESTIONS };

export function generateJS() { return generateAIPanelJS(); }
