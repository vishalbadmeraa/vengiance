// VENGIANCE Console / Log Panel
// Generates HTML/CSS/JS for a full-featured dev console with filtering,
// command history, performance timers, memory display, and log export.

// ---------------------------------------------------------------------------
// ConsoleLogger — the public class used by other VENGIANCE modules
// ---------------------------------------------------------------------------
class ConsoleLogger {
  constructor(opts = {}) {
    this.containerId = opts.containerId || 'consoleLines';
    this.inputId = opts.inputId || 'consoleInput';
    this.maxEntries = opts.maxEntries || 2000;
    this.entries = [];
    this.commandHistory = [];
    this.historyIndex = -1;
    this.activeFilters = new Set(['info', 'warn', 'error', 'success', 'debug']);
    this.searchText = '';
    this.autoScroll = true;
    this.timers = {};
    this._id = 0;
  }

  _timestamp() {
    const d = new Date();
    const h = String(d.getHours()).padStart(2, '0');
    const m = String(d.getMinutes()).padStart(2, '0');
    const s = String(d.getSeconds()).padStart(2, '0');
    const ms = String(d.getMilliseconds()).padStart(3, '0');
    return `${h}:${m}:${s}.${ms}`;
  }

  _memoryMB() {
    if (performance.memory) {
      return (performance.memory.usedJSHeapSize / 1048576).toFixed(1);
    }
    return null;
  }

  _addEntry(level, args) {
    const id = ++this._id;
    const ts = this._timestamp();
    const msg = args.map(a => (typeof a === 'object' ? JSON.stringify(a) : String(a))).join(' ');
    const entry = { id, level, ts, msg, stack: null, mem: this._memoryMB() };
    if (level === 'error') {
      entry.stack = new Error().stack || null;
    }
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) this.entries.shift();
    this._renderEntry(entry);
    this._updatePerfBar();
  }

  log(...args) { this._addEntry('info', args); }
  info(...args) { this._addEntry('info', args); }
  warn(...args) { this._addEntry('warn', args); }
  error(...args) { this._addEntry('error', args); }
  success(...args) { this._addEntry('success', args); }
  debug(...args) { this._addEntry('debug', args); }

  clear() {
    this.entries = [];
    const el = document.getElementById(this.containerId);
    if (el) el.innerHTML = '';
    this._updatePerfBar();
  }

  // ---- Performance timers ----
  time(name) { this.timers[name] = performance.now(); }
  timeEnd(name) {
    if (this.timers[name] != null) {
      const elapsed = performance.now() - this.timers[name];
      delete this.timers[name];
      this.log(`[Timer] project: ${elapsed.toFixed(2)}ms`);
      return elapsed;
    }
    return null;
  }

  // ---- Export ----
  exportLogs() {
    const lines = this.entries.map(e => `[${e.ts}] [${e.level.toUpperCase()}] ${e.msg}`);
    const blob = new Blob([lines.join('\n')], { type: 'text/plain' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `vengiance-console-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
    this.success('Logs exported');
  }

  // ---- Internal render helpers ----
  _renderEntry(entry) {
    const el = document.getElementById(this.containerId);
    if (!el) return;
    if (!this.activeFilters.has(entry.level)) return;
    if (this.searchText && !entry.msg.toLowerCase().includes(this.searchText)) return;

    const div = document.createElement('div');
    div.className = 'con-line con-' + entry.level;
    div.dataset.id = entry.id;
    div.dataset.level = entry.level;

    const ts = document.createElement('span');
    ts.className = 'con-ts';
    ts.textContent = entry.ts;

    const badge = document.createElement('span');
    badge.className = 'con-badge con-badge-' + entry.level;
    badge.textContent = entry.level.toUpperCase();

    const msg = document.createElement('span');
    msg.className = 'con-msg';
    msg.textContent = entry.msg;

    div.appendChild(ts);
    div.appendChild(badge);
    div.appendChild(msg);

    if (entry.stack) {
      const expander = document.createElement('span');
      expander.className = 'con-expand-hint';
      expander.textContent = ' \u25B6';
      div.appendChild(expander);

      const stackPre = document.createElement('pre');
      stackPre.className = 'con-stack hidden';
      const raw = entry.stack.split('\n').slice(1).join('\n').trim();
      stackPre.textContent = raw || '(no stack trace)';
      div.appendChild(stackPre);

      div.style.cursor = 'pointer';
      div.addEventListener('click', () => {
        stackPre.classList.toggle('hidden');
        expander.textContent = stackPre.classList.contains('hidden') ? ' \u25B6' : ' \u25BC';
      });
    }

    el.appendChild(div);
    if (this.autoScroll) el.scrollTop = el.scrollHeight;
  }

  _reapplyFilters() {
    const el = document.getElementById(this.containerId);
    if (!el) return;
    el.innerHTML = '';
    this.entries.forEach(e => this._renderEntry(e));
  }

  _updatePerfBar() {
    const bar = document.getElementById('conPerfBar');
    if (!bar) return;
    const mem = this._memoryMB();
    const elapsed = performance.now();
    bar.innerHTML =
      '<span class="con-perf-item">Entries: ' + this.entries.length + '</span>' +
      (mem ? '<span class="con-perf-item">Heap: ' + mem + ' MB</span>' : '') +
      '<span class="con-perf-item">Filters: ' + this.activeFilters.size + '/5</span>';
  }
}

// ---------------------------------------------------------------------------
// generateConsoleJS — returns the full browser-side script as a string
// ---------------------------------------------------------------------------
function generateConsoleJS() {
  return `
(function() {
  'use strict';

  // ---- Embedded CSS --------------------------------------------------------
  var CSS = \`
  .con-panel{display:flex;flex-direction:column;height:100%;background:#0e0e16;color:#ccc;font-family:'Cascadia Code','Fira Code','Consolas',monospace;font-size:11px;overflow:hidden}
  .con-toolbar{display:flex;align-items:center;gap:4px;padding:4px 8px;border-bottom:1px solid #1e1e2a;background:#12121c;flex-shrink:0;flex-wrap:wrap}
  .con-filter-btn{
    padding:2px 8px;border-radius:3px;border:1px solid #333;background:#181824;color:#888;
    font-size:10px;font-weight:700;text-transform:uppercase;cursor:pointer;transition:all .12s;letter-spacing:.3px
  }
  .con-filter-btn:hover{border-color:#555;color:#bbb}
  .con-filter-btn.active{border-color:var(--fc);color:var(--fc);background:var(--fc-bg,#181824)}
  .con-f-info{--fc:#66ccff;--fc-bg:#0d1a28}
  .con-f-warn{--fc:#f0c060;--fc-bg:#1e1a0d}
  .con-f-error{--fc:#f06060;--fc-bg:#1e0d0d}
  .con-f-success{--fc:#60f060;--fc-bg:#0d1e0d}
  .con-f-debug{--fc:#888;--fc-bg:#181818}
  .con-toolbar-sep{width:1px;height:16px;background:#2a2a3a;margin:0 4px}
  .con-toolbar-spacer{flex:1}
  .con-search{
    padding:3px 8px;background:#0d0d14;border:1px solid #222;color:#ccc;border-radius:3px;
    font-size:11px;font-family:inherit;outline:none;width:160px;transition:border-color .12s
  }
  .con-search:focus{border-color:#66ccff}
  .con-action-btn{
    width:22px;height:22px;display:flex;align-items:center;justify-content:center;
    border:1px solid #2a2a3a;background:#16161f;color:#888;border-radius:3px;cursor:pointer;
    font-size:12px;transition:all .12s
  }
  .con-action-btn:hover{background:#222233;color:#ddd;border-color:#444}
  .con-body{flex:1;overflow-y:auto;overflow-x:hidden;position:relative}
  .con-body::-webkit-scrollbar{width:5px}
  .con-body::-webkit-scrollbar-track{background:transparent}
  .con-body::-webkit-scrollbar-thumb{background:#333;border-radius:3px}
  .con-lines{padding:2px 0}
  .con-line{
    display:flex;align-items:flex-start;gap:6px;padding:2px 10px;line-height:1.55;
    border-bottom:1px solid transparent;transition:background .08s
  }
  .con-line:hover{background:#1a1a28}
  .con-ts{color:#555;flex-shrink:0;font-size:10px;min-width:90px}
  .con-badge{
    flex-shrink:0;font-size:9px;font-weight:800;letter-spacing:.4px;
    padding:0 4px;border-radius:2px;min-width:48px;text-align:center;line-height:1.6
  }
  .con-badge-info{background:#66ccff18;color:#66ccff}
  .con-badge-warn{background:#f0c06018;color:#f0c060}
  .con-badge-error{background:#f0606018;color:#f06060}
  .con-badge-success{background:#60f06018;color:#60f060}
  .con-badge-debug{background:#88888818;color:#888}
  .con-msg{flex:1;word-break:break-all;white-space:pre-wrap}
  .con-expand-hint{color:#555;font-size:9px;cursor:pointer;flex-shrink:0}
  .con-stack{
    margin:2px 0 4px 96px;padding:6px 10px;background:#0a0a10;border:1px solid #1e1e2a;
    border-radius:4px;font-size:10px;line-height:1.4;color:#999;white-space:pre-wrap;
    overflow-x:auto;max-height:180px;overflow-y:auto
  }
  .con-stack.hidden{display:none}
  .con-input-row{
    display:flex;align-items:center;border-top:1px solid #1e1e2a;padding:4px 8px;
    gap:6px;background:#10101a;flex-shrink:0
  }
  .con-input-row .con-prompt{color:#66ccff;font-weight:700;font-size:12px;flex-shrink:0}
  .con-cmd-input{
    flex:1;background:#0a0a10;border:1px solid #222;color:#ccc;padding:4px 8px;
    border-radius:3px;font-size:12px;font-family:inherit;outline:none
  }
  .con-cmd-input:focus{border-color:#66ccff}
  .con-cmd-input::placeholder{color:#444}
  .con-perf-bar{
    display:flex;gap:12px;padding:2px 10px;border-top:1px solid #1a1a26;
    background:#0c0c14;font-size:10px;color:#555;flex-shrink:0
  }
  .con-perf-item{display:flex;align-items:center;gap:3px}
  .con-perf-val{color:#66ccff;font-weight:600}
  .con-empty{
    display:flex;align-items:center;justify-content:center;height:100%;
    color:#333;font-size:12px;font-style:italic;pointer-events:none
  }
  \`;

  // ---- Inject style --------------------------------------------------------
  var styleEl = document.createElement('style');
  styleEl.textContent = CSS;
  document.head.appendChild(styleEl);

  // ---- ConsoleLogger class (embedded for browser use) ----------------------
  function ConsoleLogger(opts) {
    opts = opts || {};
    this.containerId = opts.containerId || 'consoleLines';
    this.inputId = opts.inputId || 'consoleInput';
    this.maxEntries = opts.maxEntries || 2000;
    this.entries = [];
    this.commandHistory = [];
    this.historyIndex = -1;
    this.activeFilters = { info:true, warn:true, error:true, success:true, debug:true };
    this.searchText = '';
    this.autoScroll = true;
    this.timers = {};
    this._id = 0;
  }
  ConsoleLogger.prototype._timestamp = function() {
    var d = new Date();
    return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0') + ':' + String(d.getSeconds()).padStart(2,'0') + '.' + String(d.getMilliseconds()).padStart(3,'0');
  };
  ConsoleLogger.prototype._memoryMB = function() {
    return (typeof performance !== 'undefined' && performance.memory) ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null;
  };
  ConsoleLogger.prototype._addEntry = function(level, args) {
    var id = ++this._id;
    var ts = this._timestamp();
    var msg = Array.prototype.map.call(args, function(a){ return typeof a === 'object' ? JSON.stringify(a) : String(a); }).join(' ');
    var entry = { id:id, level:level, ts:ts, msg:msg, stack:null, mem:this._memoryMB() };
    if (level === 'error') { try { throw new Error(); } catch(e) { entry.stack = e.stack || null; } }
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) this.entries.shift();
    this._renderEntry(entry);
  };
  ConsoleLogger.prototype.log = function()   { this._addEntry('info',    arguments); };
  ConsoleLogger.prototype.info = function()  { this._addEntry('info',    arguments); };
  ConsoleLogger.prototype.warn = function()  { this._addEntry('warn',    arguments); };
  ConsoleLogger.prototype.error = function() { this._addEntry('error',   arguments); };
  ConsoleLogger.prototype.success = function(){ this._addEntry('success',arguments); };
  ConsoleLogger.prototype.debug = function() { this._addEntry('debug',   arguments); };
  ConsoleLogger.prototype.clear = function() {
    this.entries = [];
    var el = document.getElementById(this.containerId);
    if (el) el.innerHTML = '';
  };
  ConsoleLogger.prototype.time = function(name) { this.timers[name] = performance.now(); };
  ConsoleLogger.prototype.timeEnd = function(name) {
    if (this.timers[name] != null) {
      var elapsed = performance.now() - this.timers[name];
      delete this.timers[name];
      this.log('[Timer] ' + name + ': ' + elapsed.toFixed(2) + 'ms');
      return elapsed;
    }
    return null;
  };
  ConsoleLogger.prototype.exportLogs = function() {
    var text = this.entries.map(function(e){ return '[' + e.ts + '] [' + e.level.toUpperCase() + '] ' + e.msg; }).join('\\n');
    var blob = new Blob([text], { type: 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vengiance-console-' + Date.now() + '.txt';
    a.click();
    URL.revokeObjectURL(a.href);
    this.success('Logs exported');
  };
  ConsoleLogger.prototype._renderEntry = function(entry) {
    var el = document.getElementById(this.containerId);
    if (!el) return;
    if (!this.activeFilters[entry.level]) return;
    if (this.searchText && entry.msg.toLowerCase().indexOf(this.searchText) === -1) return;
    var div = document.createElement('div');
    div.className = 'con-line con-' + entry.level;
    div.dataset.id = entry.id;
    div.dataset.level = entry.level;
    var ts = document.createElement('span');
    ts.className = 'con-ts';
    ts.textContent = entry.ts;
    var badge = document.createElement('span');
    badge.className = 'con-badge con-badge-' + entry.level;
    badge.textContent = entry.level.toUpperCase();
    var msg = document.createElement('span');
    msg.className = 'con-msg';
    msg.textContent = entry.msg;
    div.appendChild(ts);
    div.appendChild(badge);
    div.appendChild(msg);
    if (entry.stack) {
      var expander = document.createElement('span');
      expander.className = 'con-expand-hint';
      expander.textContent = ' \\u25B6';
      div.appendChild(expander);
      var stackPre = document.createElement('pre');
      stackPre.className = 'con-stack hidden';
      var raw = entry.stack.split('\\n').slice(1).join('\\n').trim() || '(no stack trace)';
      stackPre.textContent = raw;
      div.appendChild(stackPre);
      div.style.cursor = 'pointer';
      div.addEventListener('click', function(){
        stackPre.classList.toggle('hidden');
        expander.textContent = stackPre.classList.contains('hidden') ? ' \\u25B6' : ' \\u25BC';
      });
    }
    el.appendChild(div);
    if (this.autoScroll) el.scrollTop = el.scrollHeight;
  };
  ConsoleLogger.prototype._reapplyFilters = function() {
    var el = document.getElementById(this.containerId);
    if (!el) return;
    el.innerHTML = '';
    var self = this;
    this.entries.forEach(function(e){ self._renderEntry(e); });
  };
  ConsoleLogger.prototype._updatePerfBar = function() {
    var self = this;
    var bar = document.getElementById('conPerfBar');
    if (!bar) return;
    var mem = this._memoryMB();
    bar.innerHTML =
      '<span class="con-perf-item">Entries: ' + this.entries.length + '</span>' +
      (mem ? '<span class="con-perf-item">Heap: ' + mem + ' MB</span>' : '') +
      '<span class="con-perf-item">Filters: ' + Object.keys(this.activeFilters).filter(function(k){return self.activeFilters[k];}).length + '/5</span>';
  };

  // ---- Build DOM -----------------------------------------------------------
  var consoleEl = document.getElementById('console');
  if (!consoleEl) return;

  var panelBody = consoleEl.querySelector('.panel-body');
  if (panelBody) {
    panelBody.style.display = 'flex';
    panelBody.style.flexDirection = 'column';
    panelBody.style.padding = '0';
  }

  var wrapper = document.createElement('div');
  wrapper.className = 'con-panel';
  wrapper.id = 'conPanel';

  // Toolbar
  var toolbar = document.createElement('div');
  toolbar.className = 'con-toolbar';

  var filterLevels = ['info','warn','error','success','debug'];
  filterLevels.forEach(function(level) {
    var btn = document.createElement('button');
    btn.className = 'con-filter-btn con-f-' + level + ' active';
    btn.dataset.level = level;
    btn.textContent = level.toUpperCase();
    btn.title = 'Toggle ' + level + ' logs';
    btn.addEventListener('click', function() {
      btn.classList.toggle('active');
      var logger = window._vengianceConsole;
      if (logger) {
        logger.activeFilters[level] = btn.classList.contains('active');
        logger._reapplyFilters();
        logger._updatePerfBar();
      }
    });
    toolbar.appendChild(btn);
  });

  var sep1 = document.createElement('span');
  sep1.className = 'con-toolbar-sep';
  toolbar.appendChild(sep1);

  var searchInput = document.createElement('input');
  searchInput.type = 'text';
  searchInput.className = 'con-search';
  searchInput.placeholder = 'Search logs...';
  searchInput.id = 'conSearch';
  searchInput.addEventListener('input', function() {
    var logger = window._vengianceConsole;
    if (logger) {
      logger.searchText = this.value.toLowerCase();
      logger._reapplyFilters();
    }
  });
  toolbar.appendChild(searchInput);

  var spacer = document.createElement('span');
  spacer.className = 'con-toolbar-spacer';
  toolbar.appendChild(spacer);

  // Copy button
  var copyBtn = document.createElement('button');
  copyBtn.className = 'con-action-btn';
  copyBtn.title = 'Copy selected / all logs';
  copyBtn.innerHTML = '\uD83D\uDCCB';
  copyBtn.addEventListener('click', function() {
    var sel = window.getSelection();
    var text = '';
    if (sel && sel.toString().trim()) {
      text = sel.toString();
    } else {
      var logger = window._vengianceConsole;
      if (logger) {
        text = logger.entries
          .filter(function(e) { return logger.activeFilters[e.level]; })
          .map(function(e) { return '[' + e.ts + '] [' + e.level.toUpperCase() + '] ' + e.msg; })
          .join('\\n');
      }
    }
    if (text) {
      navigator.clipboard.writeText(text).then(function() {
        var logger = window._vengianceConsole;
        if (logger) logger.success('Copied to clipboard');
      });
    }
  });
  toolbar.appendChild(copyBtn);

  // Clear button
  var clearBtn = document.createElement('button');
  clearBtn.className = 'con-action-btn';
  clearBtn.title = 'Clear console (Ctrl+L)';
  clearBtn.innerHTML = '\u2715';
  clearBtn.addEventListener('click', function() {
    var logger = window._vengianceConsole;
    if (logger) logger.clear();
  });
  toolbar.appendChild(clearBtn);

  // Export button
  var exportBtn = document.createElement('button');
  exportBtn.className = 'con-action-btn';
  exportBtn.title = 'Export logs as text';
  exportBtn.innerHTML = '\u2B07';
  exportBtn.addEventListener('click', function() {
    var logger = window._vengianceConsole;
    if (logger) logger.exportLogs();
  });
  toolbar.appendChild(exportBtn);

  // Log lines container
  var body = document.createElement('div');
  body.className = 'con-body';
  body.id = 'conBody';

  var lines = document.createElement('div');
  lines.className = 'con-lines';
  lines.id = 'consoleLines';
  body.appendChild(lines);

  // Empty state
  var empty = document.createElement('div');
  empty.className = 'con-empty';
  empty.id = 'conEmpty';
  empty.textContent = 'Console output will appear here';
  body.appendChild(empty);

  // Auto-scroll detection
  body.addEventListener('scroll', function() {
    var logger = window._vengianceConsole;
    if (!logger) return;
    var atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 30;
    logger.autoScroll = atBottom;
  });

  // Input row
  var inputRow = document.createElement('div');
  inputRow.className = 'con-input-row';

  var prompt = document.createElement('span');
  prompt.className = 'con-prompt';
  prompt.textContent = '\u276F';
  inputRow.appendChild(prompt);

  var cmdInput = document.createElement('input');
  cmdInput.type = 'text';
  cmdInput.className = 'con-cmd-input';
  cmdInput.id = 'consoleInput';
  cmdInput.placeholder = 'Type a command...';
  cmdInput.spellcheck = false;
  cmdInput.autocomplete = 'off';
  inputRow.appendChild(cmdInput);

  // Perf bar
  var perfBar = document.createElement('div');
  perfBar.className = 'con-perf-bar';
  perfBar.id = 'conPerfBar';
  perfBar.innerHTML = '<span class="con-perf-item">Entries: 0</span>';

  // Assemble
  wrapper.appendChild(toolbar);
  wrapper.appendChild(body);
  wrapper.appendChild(inputRow);
  wrapper.appendChild(perfBar);

  if (panelBody) {
    panelBody.innerHTML = '';
    panelBody.appendChild(wrapper);
  } else {
    consoleEl.appendChild(wrapper);
  }

  // ---- Logger instance -----------------------------------------------------
  var logger = new ConsoleLogger({
    containerId: 'consoleLines',
    inputId: 'consoleInput',
    maxEntries: 2000
  });
  window._vengianceConsole = logger;
  window.ConsoleLogger = ConsoleLogger;

  // ---- Command history + execution -----------------------------------------
  var CUSTOM_COMMANDS = {
    help: function() {
      logger.info('Commands: help, clear, export, perf, mem, history, filters, timers');
    },
    clear: function() { logger.clear(); },
    export: function() { logger.exportLogs(); },
    perf: function() {
      logger.info('Performance: ' + performance.now().toFixed(1) + 'ms since page load');
      if (performance.memory) {
        var mb = (performance.memory.usedJSHeapSize / 1048576).toFixed(1);
        var total = (performance.memory.totalJSHeapSize / 1048576).toFixed(1);
        logger.info('Heap: ' + mb + ' / ' + total + ' MB');
      } else {
        logger.warn('performance.memory not available');
      }
    },
    mem: function() {
      if (performance.memory) {
        var used = (performance.memory.usedJSHeapSize / 1048576).toFixed(1);
        var total = (performance.memory.totalJSHeapSize / 1048576).toFixed(1);
        var limit = (performance.memory.jsHeapSizeLimit / 1048576).toFixed(1);
        logger.info('Used: ' + used + ' MB | Total: ' + total + ' MB | Limit: ' + limit + ' MB');
      } else {
        logger.warn('performance.memory not available in this browser');
      }
    },
    history: function() {
      if (logger.commandHistory.length === 0) {
        logger.info('No command history');
      } else {
        logger.commandHistory.forEach(function(cmd, i) {
          logger.info((i + 1) + ': ' + cmd);
        });
      }
    },
    filters: function() {
      var active = Object.keys(logger.activeFilters).filter(function(k){ return logger.activeFilters[k]; });
      logger.info('Active filters: [' + active.join(', ') + ']');
    },
    timers: function() {
      var keys = Object.keys(logger.timers);
      if (keys.length === 0) {
        logger.info('No active timers');
      } else {
        keys.forEach(function(k) {
          var elapsed = performance.now() - logger.timers[k];
          logger.info('Timer "' + k + '": ' + elapsed.toFixed(2) + 'ms (running)');
        });
      }
    }
  };

  cmdInput.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
      var cmd = this.value.trim();
      if (!cmd) return;
      logger.commandHistory.push(cmd);
      logger.historyIndex = logger.commandHistory.length;
      logger.log('> ' + cmd);

      // Check built-in commands
      if (CUSTOM_COMMANDS[cmd.toLowerCase()]) {
        CUSTOM_COMMANDS[cmd.toLowerCase()]();
      } else {
        // Try eval in global scope for user-defined commands
        try {
          var result = eval(cmd);
          if (result !== undefined) {
            logger.log(String(result));
          }
        } catch (err) {
          logger.error(err.message || String(err));
        }
      }
      this.value = '';
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (logger.historyIndex > 0) {
        logger.historyIndex--;
        this.value = logger.commandHistory[logger.historyIndex] || '';
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (logger.historyIndex < logger.commandHistory.length - 1) {
        logger.historyIndex++;
        this.value = logger.commandHistory[logger.historyIndex] || '';
      } else {
        logger.historyIndex = logger.commandHistory.length;
        this.value = '';
      }
    }
  });

  // ---- Keyboard shortcuts --------------------------------------------------
  document.addEventListener('keydown', function(e) {
    // Ctrl+L — clear
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      logger.clear();
    }
    // Ctrl+Shift+C — copy all visible
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'c') {
      e.preventDefault();
      copyBtn.click();
    }
    // Ctrl+E — export
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'e') {
      e.preventDefault();
      logger.exportLogs();
    }
  });

  // ---- Expose on window for other modules ----------------------------------
  window.VGUI = window.VGUI || {};
  window.VGUI.console = logger;
  window.VGUI.log = function(level, msg) { logger._addEntry(level, [msg]); };

  // ---- Listen for blueprint log events -------------------------------------
  (function() {
    var eb = window.VENGIANCE && window.VENGIANCE.EventBus;
    if (eb) {
      eb.on('blueprint:log', function(data) {
        var level = data.type || 'info';
        if (level === 'success') level = 'info';
        if (level === 'warn') logger.warn(data.message);
        else if (level === 'error') logger.error(data.message);
        else logger.info(data.message);
      });
    }
  })();

  // ---- Initial message -----------------------------------------------------
  logger.success('Console initialized');
})();
`;
}

// ---------------------------------------------------------------------------
// Also embed ConsoleLogger class source so workspace builder can inject it
// ---------------------------------------------------------------------------
function generateConsoleLoggerSource() {
  return `
class ConsoleLogger {
  constructor(opts = {}) {
    this.containerId = opts.containerId || 'consoleLines';
    this.inputId = opts.inputId || 'consoleInput';
    this.maxEntries = opts.maxEntries || 2000;
    this.entries = [];
    this.commandHistory = [];
    this.historyIndex = -1;
    this.activeFilters = new Set(['info', 'warn', 'error', 'success', 'debug']);
    this.searchText = '';
    this.autoScroll = true;
    this.timers = {};
    this._id = 0;
  }
  _timestamp() {
    var d = new Date();
    return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0') + ':' + String(d.getSeconds()).padStart(2,'0') + '.' + String(d.getMilliseconds()).padStart(3,'0');
  }
  _memoryMB() { return performance.memory ? (performance.memory.usedJSHeapSize / 1048576).toFixed(1) : null; }
  _addEntry(level, args) {
    var id = ++this._id;
    var ts = this._timestamp();
    var msg = args.map(function(a){ return typeof a === 'object' ? JSON.stringify(a) : String(a); }).join(' ');
    var entry = { id:id, level:level, ts:ts, msg:msg, stack:null, mem:this._memoryMB() };
    if (level === 'error') entry.stack = new Error().stack || null;
    this.entries.push(entry);
    if (this.entries.length > this.maxEntries) this.entries.shift();
    this._renderEntry(entry);
  }
  log()   { this._addEntry('info',    Array.prototype.slice.call(arguments)); }
  info()  { this._addEntry('info',    Array.prototype.slice.call(arguments)); }
  warn()  { this._addEntry('warn',    Array.prototype.slice.call(arguments)); }
  error() { this._addEntry('error',   Array.prototype.slice.call(arguments)); }
  success(){ this._addEntry('success',Array.prototype.slice.call(arguments)); }
  debug() { this._addEntry('debug',   Array.prototype.slice.call(arguments)); }
  clear() {
    this.entries = [];
    var el = document.getElementById(this.containerId);
    if (el) el.innerHTML = '';
  }
  time(name) { this.timers[name] = performance.now(); }
  timeEnd(name) {
    if (this.timers[name] != null) {
      var elapsed = performance.now() - this.timers[name];
      delete this.timers[name];
      this.log('[Timer] ' + name + ': ' + elapsed.toFixed(2) + 'ms');
      return elapsed;
    }
    return null;
  }
  exportLogs() {
    var text = this.entries.map(function(e){ return '[' + e.ts + '] [' + e.level.toUpperCase() + '] ' + e.msg; }).join('\\n');
    var blob = new Blob([text], { type: 'text/plain' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'vengiance-console-' + Date.now() + '.txt';
    a.click();
    URL.revokeObjectURL(a.href);
  }
  _renderEntry(entry) {
    var el = document.getElementById(this.containerId);
    if (!el) return;
    if (!this.activeFilters.has(entry.level)) return;
    if (this.searchText && entry.msg.toLowerCase().indexOf(this.searchText) === -1) return;
    var div = document.createElement('div');
    div.className = 'con-line con-' + entry.level;
    div.dataset.level = entry.level;
    div.innerHTML = '<span class="con-ts">' + entry.ts + '</span>' +
      '<span class="con-badge con-badge-' + entry.level + '">' + entry.level.toUpperCase() + '</span>' +
      '<span class="con-msg">' + entry.msg.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;') + '</span>';
    if (entry.stack) {
      div.style.cursor = 'pointer';
      var raw = entry.stack.split('\\n').slice(1).join('\\n').trim() || '(no stack trace)';
      var stackPre = document.createElement('pre');
      stackPre.className = 'con-stack hidden';
      stackPre.textContent = raw;
      div.appendChild(stackPre);
      div.addEventListener('click', function(){ stackPre.classList.toggle('hidden'); });
    }
    el.appendChild(div);
    if (this.autoScroll) el.scrollTop = el.scrollHeight;
  }
  _reapplyFilters() {
    var el = document.getElementById(this.containerId);
    if (!el) return;
    el.innerHTML = '';
    var self = this;
    this.entries.forEach(function(e){ self._renderEntry(e); });
  }
}`;
}

export { generateConsoleJS, ConsoleLogger, generateConsoleLoggerSource };

export function generateJS() { return generateConsoleJS(); }
