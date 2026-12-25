// Script Console — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateScriptConsoleJS() {
  return `
/* ==========================================================================
 * VENGIANCE Script Console — JavaScript REPL with syntax highlighting,
 * object inspection, console interception, command history & tab completion.
 * Pure vanilla JS, dark theme, 400+ lines.
 * ========================================================================== */

;(function () {
  'use strict';

  const NS = 'VENGIANCE_ScriptConsole'
  if (window[NS]) return

  const STORAGE_KEY = 'vengiance_console_history'
  const MAX_HISTORY = 100

  // ─── Syntax highlighting tokenizer ──────────────────────────────────────

  const JS_KEYWORDS = new Set([
    'break','case','catch','class','const','continue','debugger','default',
    'delete','do','else','export','extends','finally','for','function','if',
    'import','in','instanceof','let','new','of','return','static','super',
    'switch','this','throw','try','typeof','var','void','while','with','yield',
    'async','await','from','as'
  ])

  function highlightLine (line) {
    const parts = []
    let i = 0
    const chars = [...line]

    while (i < chars.length) {
      // Single-line comment
      if (chars[i] === '/' && chars[i + 1] === '/') {
        const rest = chars.slice(i).join('')
        parts.push({ text: rest, type: 'comment' })
        break
      }

      // Multi-line comment start (not closed on this line)
      if (chars[i] === '/' && chars[i + 1] === '*') {
        const rest = chars.slice(i).join('')
        parts.push({ text: rest, type: 'comment' })
        break
      }

      // String literals
      if (chars[i] === '"' || chars[i] === "'" || chars[i] === '\`') {
        const quote = chars[i]
        let str = quote
        let j = i + 1
        while (j < chars.length) {
          str += chars[j]
          if (chars[j] === '\\\\') { j++; if (j < chars.length) { str += chars[j]; j++ } continue }
          if (chars[j] === quote) { j++; break }
          j++
        }
        parts.push({ text: str, type: 'string' })
        i = j
        continue
      }

      // Template literal continuation (already handled above with backtick)
      // Numbers
      if (/[\\d]/.test(chars[i]) && (i === 0 || /[\\s\\(\\)\\[\\]\\{\\}\\+\\-\\*\\/%=,;:!<>&|^~]/.test(chars[i - 1]))) {
        let num = ''
        let j = i
        let isHex = false
        if (chars[j] === '0' && (chars[j + 1] === 'x' || chars[j + 1] === 'X')) {
          num = chars.slice(j, j + 2).join('')
          j += 2
          isHex = true
        }
        while (j < chars.length && (isHex ? /[0-9a-fA-F.]/.test(chars[j]) : /[\d.eE+\-]/.test(chars[j]))) {
          // Only allow one sign
          if (chars[j] === '+' || chars[j] === '-') {
            const prev = chars[j - 1]
            if (prev !== 'e' && prev !== 'E') break
          }
          num += chars[j]
          j++
        }
        if (num.length > 0) {
          parts.push({ text: num, type: 'number' })
          i = j
          continue
        }
      }

      // Words (identifiers, keywords)
      if (/[a-zA-Z_$]/.test(chars[i])) {
        let word = ''
        let j = i
        while (j < chars.length && /[a-zA-Z0-9_$]/.test(chars[j])) { word += chars[j]; j++ }
        if (JS_KEYWORDS.has(word)) {
          parts.push({ text: word, type: 'keyword' })
        } else {
          parts.push({ text: word, type: 'plain' })
        }
        i = j
        continue
      }

      // Everything else
      parts.push({ text: chars[i], type: 'plain' })
      i++
    }

    return parts
  }

  // ─── Object tree rendering ─────────────────────────────────────────────

  function isExpandable (val) {
    if (val === null || val === undefined) return false
    const t = typeof val
    return t === 'object' || t === 'function' || Array.isArray(val)
  }

  function renderValue (val, inspectFn) {
    if (val === null) return '<span class="sc-null">null</span>'
    if (val === undefined) return '<span class="sc-undefined">undefined</span>'
    if (typeof val === 'boolean') return \`<span class="sc-boolean">\${val}</span>\`
    if (typeof val === 'number') return \`<span class="sc-number">\${val}</span>\`
    if (typeof val === 'string') return \`<span class="sc-string">"\${escapeHtml(val)}"</span>\`
    if (typeof val === 'function') {
      const name = val.name || '(anonymous)'
      return \`<span class="sc-function">ƒ \${escapeHtml(name)}()</span>\`
    }
    if (Array.isArray(val)) {
      if (val.length === 0) return '<span class="sc-meta">[]</span>'
      return inspectFn ? inspectFn(val) : \`<span class="sc-meta">Array(\${val.length})</span>\`
    }
    if (typeof val === 'object') {
      const keys = Object.keys(val)
      if (keys.length === 0) return '<span class="sc-meta">{}</span>'
      return inspectFn ? inspectFn(val) : \`<span class="sc-meta">{\${keys.length} keys}</span>\`
    }
    return escapeHtml(String(val))
  }

  function escapeHtml (s) {
    const d = document.createElement('div')
    d.textContent = s
    return d.innerHTML
  }

  function createObjectTree (obj, maxDepth) {
    maxDepth = maxDepth || 3
    const root = document.createElement('span')
    root.className = 'sc-tree-root'
    root.appendChild(buildTreeNode(obj, 0, maxDepth, new WeakMap()))
    return root
  }

  function buildTreeNode (val, depth, maxDepth, seen) {
    const container = document.createElement('span')
    container.className = 'sc-tree-node'

    if (val === null) { container.innerHTML = '<span class="sc-null">null</span>'; return container }
    if (val === undefined) { container.innerHTML = '<span class="sc-undefined">undefined</span>'; return container }
    if (typeof val !== 'object' && typeof val !== 'function') {
      container.innerHTML = renderValue(val)
      return container
    }

    if (seen.has(val)) { container.innerHTML = '<span class="sc-meta">[Circular]</span>'; return container }
    seen.set(val, true)

    const isArr = Array.isArray(val)
    const keys = isArr ? val.map((_, i) => i) : Object.keys(val)
    const isFunc = typeof val === 'function'
    const label = isArr ? \`Array(\${val.length})\` : isFunc ? \`ƒ \${val.name || '(anonymous)'}()\` : \`Object{\${keys.length}}\`

    const toggle = document.createElement('span')
    toggle.className = 'sc-toggle sc-collapsed'
    toggle.textContent = '\u25B6'
    toggle.style.cursor = 'pointer'
    toggle.style.userSelect = 'none'
    toggle.style.marginRight = '4px'

    const summary = document.createElement('span')
    summary.className = 'sc-tree-summary'
    summary.textContent = label

    const wrapper = document.createElement('span')
    wrapper.style.display = 'inline-flex'
    wrapper.style.alignItems = 'center'
    wrapper.appendChild(toggle)
    wrapper.appendChild(summary)

    const children = document.createElement('span')
    children.className = 'sc-tree-children'
    children.style.display = 'none'
    children.style.marginLeft = '20px'
    children.style.display = 'none'

    if (keys.length > 0 && depth < maxDepth) {
      for (const k of keys.slice(0, 50)) {
        const child = document.createElement('div')
        child.className = 'sc-tree-child'
        const keySpan = document.createElement('span')
        keySpan.className = 'sc-tree-key'
        keySpan.textContent = isArr ? k : k
        keySpan.style.color = '#c9a0ff'

        const colon = document.createElement('span')
        colon.textContent = ': '
        colon.style.color = '#888'

        const kv = isArr ? val[k] : val[k]
        const childNode = buildTreeNode(kv, depth + 1, maxDepth, seen)
        child.appendChild(keySpan)
        child.appendChild(colon)
        child.appendChild(childNode)
        children.appendChild(child)
      }
      if (keys.length > 50) {
        const more = document.createElement('div')
        more.className = 'sc-tree-more'
        more.textContent = \`... \${keys.length - 50} more items\`
        more.style.color = '#888'
        more.style.fontStyle = 'italic'
        children.appendChild(more)
      }
    } else if (keys.length > 0 && depth >= maxDepth) {
      const ellipsis = document.createElement('div')
      ellipsis.className = 'sc-tree-ellipsis'
      ellipsis.textContent = \`... \${keys.length} items\`
      ellipsis.style.color = '#888'
      ellipsis.style.fontStyle = 'italic'
      children.appendChild(ellipsis)
    }

    container.appendChild(wrapper)
    container.appendChild(children)

    toggle.addEventListener('click', function () {
      const isCollapsed = toggle.classList.contains('sc-collapsed')
      if (isCollapsed) {
        toggle.classList.remove('sc-collapsed')
        toggle.classList.add('sc-expanded')
        toggle.textContent = '\u25BC'
        children.style.display = 'block'
      } else {
        toggle.classList.remove('sc-expanded')
        toggle.classList.add('sc-collapsed')
        toggle.textContent = '\u25B6'
        children.style.display = 'none'
      }
    })

    return container
  }

  // ─── Console output entry ──────────────────────────────────────────────

  const OUTPUT_CLASSES = {
    result: 'sc-out-result',
    log: 'sc-out-log',
    info: 'sc-out-info',
    warn: 'sc-out-warn',
    error: 'sc-out-error',
    clear: 'sc-out-clear'
  }

  function createOutputEntry (type, args) {
    const div = document.createElement('div')
    div.className = \`sc-output \${OUTPUT_CLASSES[type] || 'sc-out-log'}\`

    if (type === 'clear') {
      return div
    }

    const formatted = args.map(a => formatArg(a)).join(' ')
    if (type === 'error') {
      // Show stack trace if available
      const errObj = args.find(a => a instanceof Error)
      if (errObj && errObj.stack) {
        const msgSpan = document.createElement('span')
        msgSpan.innerHTML = formatted
        div.appendChild(msgSpan)
        const stackDiv = document.createElement('div')
        stackDiv.className = 'sc-stack'
        stackDiv.textContent = errObj.stack
        div.appendChild(stackDiv)
        return div
      }
    }

    div.innerHTML = formatted
    return div
  }

  function formatArg (arg) {
    if (arg instanceof Error) {
      return \`<span class="sc-error-msg">\${escapeHtml(arg.message)}</span>\`
    }
    if (isExpandable(arg)) {
      const wrapper = document.createElement('span')
      const tree = createObjectTree(arg)
      wrapper.appendChild(tree)
      return wrapper.outerHTML
    }
    return renderValue(arg)
  }

  // ─── Console interception ──────────────────────────────────────────────

  function interceptConsole (emitFn) {
    const orig = {
      log: window.console.log,
      info: window.console.info,
      warn: window.console.warn,
      error: window.console.error,
      clear: window.console.clear
    }

    window.console.log = function () {
      const args = Array.prototype.slice.call(arguments)
      emitFn('log', args)
      orig.log.apply(window.console, args)
    }

    window.console.info = function () {
      const args = Array.prototype.slice.call(arguments)
      emitFn('info', args)
      orig.info.apply(window.console, args)
    }

    window.console.warn = function () {
      const args = Array.prototype.slice.call(arguments)
      emitFn('warn', args)
      orig.warn.apply(window.console, args)
    }

    window.console.error = function () {
      const args = Array.prototype.slice.call(arguments)
      emitFn('error', args)
      orig.error.apply(window.console, args)
    }

    window.console.clear = function () {
      emitFn('clear', [])
      orig.clear.apply(window.console)
    }

    return orig
  }

  // ─── Tab completion engine ─────────────────────────────────────────────

  function getCompletionCandidates (text, cursorPos) {
    const before = text.slice(0, cursorPos)
    const match = before.match(/([\w$]+(\.[\w$]+)*\.?)$/)
    if (!match) return null

    const expr = match[1]
    const parts = expr.split('.')

    let obj
    if (parts.length === 1) {
      obj = window
    } else {
      try {
        obj = parts.slice(0, -1).reduce((acc, key) => acc[key], window)
      } catch (e) {
        return null
      }
    }
    if (obj === null || obj === undefined) return null

    const prefix = parts[parts.length - 1].toLowerCase()
    const candidates = []
    const seen = new Set()

    try {
      // Own properties
      for (const key of Object.getOwnPropertyNames(obj)) {
        if (key.toLowerCase().startsWith(prefix) && !seen.has(key)) {
          seen.add(key)
          candidates.push(key)
        }
      }
      // Prototype chain
      let proto = Object.getPrototypeOf(obj)
      while (proto && proto !== Object.prototype) {
        for (const key of Object.getOwnPropertyNames(proto)) {
          if (key.toLowerCase().startsWith(prefix) && !seen.has(key)) {
            seen.add(key)
            candidates.push(key)
          }
        }
        proto = Object.getPrototypeOf(proto)
      }
    } catch (e) {
      // Ignore cross-origin or access errors
    }

    candidates.sort()
    return { candidates, expr, parts }
  }

  // ─── Main Console class ────────────────────────────────────────────────

  class VENGIANCE_ScriptConsole {
    constructor () {
      this.container = null
      this.outputEl = null
      this.inputEl = null
      this.history = []
      this.historyIndex = -1
      this.currentInput = ''
      this.commands = []
      this.compVisible = false
      this.compSelected = -1
      this.compCandidates = []
      this.origConsole = null
    }

    init (container) {
      if (typeof container === 'string') container = document.querySelector(container)
      if (!container) throw new Error('VENGIANCE_ScriptConsole: container element required')

      this.container = container
      this.loadHistory()

      // Build DOM
      container.classList.add('vengiance-console')
      container.innerHTML = \`
        <div class="sc-header">
          <span class="sc-title">\u25B8 Script Console</span>
          <div class="sc-header-actions">
            <button class="sc-btn sc-btn-clear" title="Clear output">Clear</button>
            <button class="sc-btn sc-btn-copy" title="Copy all output">Copy</button>
          </div>
        </div>
        <div class="sc-output-area"></div>
        <div class="sc-completions"></div>
        <div class="sc-input-line">
          <div class="sc-input-wrap">
            <div class="sc-input-highlight" aria-hidden="true"></div>
            <textarea class="sc-input" spellcheck="false" autocomplete="off"
              placeholder="\u25B8 Enter JavaScript..." rows="1"></textarea>
          </div>
          <button class="sc-btn sc-btn-run" title="Evaluate (Ctrl+Enter)">\u25B6 Run</button>
        </div>
      \`

      this.outputEl = container.querySelector('.sc-output-area')
      this.inputEl = container.querySelector('.sc-input')
      this.highlightEl = container.querySelector('.sc-input-highlight')
      this.completionsEl = container.querySelector('.sc-completions')

      // Inject styles
      this.injectStyles()

      // Wire events
      this.inputEl.addEventListener('input', () => this.onInput())
      this.inputEl.addEventListener('keydown', (e) => this.onKeyDown(e))
      this.inputEl.addEventListener('scroll', () => this.syncScroll())
      this.inputEl.addEventListener('blur', () => this.hideCompletions())

      container.querySelector('.sc-btn-run').addEventListener('click', () => this.evaluate())
      container.querySelector('.sc-btn-clear').addEventListener('click', () => this.clearOutput())
      container.querySelector('.sc-btn-copy').addEventListener('click', () => this.copyOutput())

      // Intercept console
      this.origConsole = interceptConsole((type, args) => {
        this.addOutput(type, args)
      })

      // Welcome
      this.addOutput('result', [
        '%cVENGIANCE Script Console v1.0',
        'color: #7c5cfc; font-weight: bold; font-size: 14px'
      ])
      this.addOutput('log', ['Type JavaScript expressions and press Enter. Use Shift+Enter for multi-line.'])

      // Focus input
      this.inputEl.focus()
    }

    // ── Styles ───────────────────────────────────────────────────────

    injectStyles () {
      const id = 'vengiance-console-styles'
      if (document.getElementById(id)) return

      const css = \`
        .vengiance-console {
          display: flex; flex-direction: column; height: 100%;
          background: #1a1a2e; color: #e0e0e0;
          font-family: 'Cascadia Code', 'Fira Code', 'JetBrains Mono', 'Consolas', monospace;
          font-size: 13px; line-height: 1.5; position: relative;
          border: 1px solid #2a2a4a; border-radius: 6px; overflow: hidden;
        }
        .sc-header {
          display: flex; align-items: center; justify-content: space-between;
          padding: 8px 14px; background: #16162a;
          border-bottom: 1px solid #2a2a4a; flex-shrink: 0;
        }
        .sc-title { color: #7c5cfc; font-weight: 600; font-size: 13px; }
        .sc-header-actions { display: flex; gap: 6px; }
        .sc-btn {
          background: #2a2a4a; color: #c0c0e0; border: 1px solid #3a3a5a;
          border-radius: 4px; padding: 3px 10px; cursor: pointer;
          font-family: inherit; font-size: 11px; transition: background 0.15s, border-color 0.15s;
        }
        .sc-btn:hover { background: #3a3a5a; border-color: #5a5a8a; }
        .sc-btn:active { background: #4a4a6a; }
        .sc-btn-run { background: #3a2a6a; border-color: #5c3caa; color: #d0b0ff; }
        .sc-btn-run:hover { background: #4c3a7c; border-color: #7c5cfc; }
        .sc-btn-clear { color: #f08080; }
        .sc-btn-clear:hover { border-color: #f08080; }
        .sc-btn-copy { color: #80d0f0; }
        .sc-btn-copy:hover { border-color: #80d0f0; }

        .sc-output-area {
          flex: 1; overflow-y: auto; padding: 8px 12px;
          background: #12121e; min-height: 0;
          scroll-behavior: smooth;
        }
        .sc-output-area::-webkit-scrollbar { width: 6px; }
        .sc-output-area::-webkit-scrollbar-track { background: transparent; }
        .sc-output-area::-webkit-scrollbar-thumb { background: #3a3a5a; border-radius: 3px; }

        .sc-output {
          padding: 2px 0; white-space: pre-wrap; word-break: break-word;
          line-height: 1.6;
        }
        .sc-output + .sc-output { border-top: 1px solid #1e1e32; }
        .sc-out-result { color: #ffffff; }
        .sc-out-log { color: #b0b0c0; }
        .sc-out-info { color: #80b0ff; }
        .sc-out-warn { color: #f0d060; }
        .sc-out-error { color: #f06060; }
        .sc-out-clear { background: transparent; }

        .sc-null { color: #888; font-style: italic; }
        .sc-undefined { color: #888; font-style: italic; }
        .sc-boolean { color: #ff8c5a; }
        .sc-number { color: #ff8c5a; }
        .sc-string { color: #7cda7c; }
        .sc-function { color: #80d0f0; font-style: italic; }
        .sc-meta { color: #888; }
        .sc-error-msg { color: #f06060; }
        .sc-stack { color: #888; font-size: 11px; white-space: pre; margin-top: 2px; padding-left: 12px; border-left: 2px solid #3a3a5a; }

        .sc-tree-summary { color: #c0c0e0; cursor: default; }
        .sc-tree-key { color: #c9a0ff; }
        .sc-tree-node { vertical-align: middle; }
        .sc-tree-children { display: block; }
        .sc-tree-child { padding: 1px 0; }
        .sc-tree-more { padding: 2px 0; }

        .sc-input-line {
          display: flex; align-items: flex-end; gap: 6px;
          padding: 6px 12px 8px; background: #16162a;
          border-top: 1px solid #2a2a4a; flex-shrink: 0;
        }
        .sc-input-wrap {
          position: relative; flex: 1;
        }
        .sc-input-highlight {
          position: absolute; top: 0; left: 0; right: 0; bottom: 0;
          pointer-events: none; white-space: pre-wrap; word-wrap: break-word;
          overflow: hidden; padding: 6px 10px;
          font-family: inherit; font-size: 13px; line-height: 1.5;
          color: transparent; border: 1px solid transparent;
        }
        .sc-input-highlight .sh-keyword { color: #569cd6; }
        .sc-input-highlight .sh-string { color: #6a9955; }
        .sc-input-highlight .sh-number { color: #b5cea8; }
        .sc-input-highlight .sh-comment { color: #6a737d; font-style: italic; }
        .sc-input-highlight .sh-plain { color: #d4d4d4; }
        .sc-input {
          width: 100%; resize: none; overflow: hidden;
          background: #1e1e32; color: #d4d4d4; border: 1px solid #2a2a4a;
          border-radius: 4px; padding: 6px 10px;
          font-family: inherit; font-size: 13px; line-height: 1.5;
          outline: none; transition: border-color 0.15s;
          min-height: 32px; box-sizing: border-box;
        }
        .sc-input:focus { border-color: #5c3caa; }
        .sc-input::placeholder { color: #555; }

        .sc-completions {
          display: none; max-height: 160px; overflow-y: auto;
          background: #1e1e32; border: 1px solid #3a3a5a;
          border-top: none; border-radius: 0 0 6px 6px;
          padding: 2px 0; position: absolute; bottom: 100%; left: 12px; right: 12px;
          z-index: 10;
        }
        .sc-completions.visible { display: block; }
        .sc-comp-item {
          padding: 3px 12px; cursor: pointer; color: #c0c0e0;
          font-family: inherit; font-size: 12px;
        }
        .sc-comp-item:hover, .sc-comp-item.selected { background: #2a2a4a; color: #7c5cfc; }
        .sc-comp-item .sc-comp-type {
          float: right; color: #666; font-size: 10px;
        }
      \`

      const style = document.createElement('style')
      style.id = id
      style.textContent = css
      document.head.appendChild(style)
    }

    // ── Input handling ──────────────────────────────────────────────

    onInput () {
      this.syncHighlight()
      this.autoResize()
      this.hideCompletions()
    }

    onKeyDown (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault()
        if (this.compVisible) {
          this.applyCompletion()
          return
        }
        this.executeCommand()
        return
      }

      if (e.key === 'Enter' && e.shiftKey) {
        // Multi-line — let default happen
        this.autoResize()
        return
      }

      // Ctrl+Enter evaluate
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        this.evaluate()
        return
      }

      // Up arrow — history back
      if (e.key === 'ArrowUp' && !e.shiftKey) {
        e.preventDefault()
        if (this.compVisible) {
          this.selectPrevCompletion()
          return
        }
        this.historyBack()
        return
      }

      // Down arrow — history forward
      if (e.key === 'ArrowDown' && !e.shiftKey) {
        e.preventDefault()
        if (this.compVisible) {
          this.selectNextCompletion()
          return
        }
        this.historyForward()
        return
      }

      // Tab for completion
      if (e.key === 'Tab') {
        e.preventDefault()
        this.showCompletions()
        return
      }
    }

    autoResize () {
      this.inputEl.style.height = 'auto'
      const nh = Math.min(Math.max(this.inputEl.scrollHeight, 32), 200)
      this.inputEl.style.height = nh + 'px'
    }

    syncScroll () {
      this.highlightEl.scrollTop = this.inputEl.scrollTop
      this.highlightEl.scrollLeft = this.inputEl.scrollLeft
    }

    syncHighlight () {
      const text = this.inputEl.value
      const lines = text.split('\\n')
      const html = lines.map(line => {
        const tokens = highlightLine(line)
        return tokens.map(t => {
          let cls
          switch (t.type) {
            case 'keyword': cls = 'sh-keyword'; break
            case 'string': cls = 'sh-string'; break
            case 'number': cls = 'sh-number'; break
            case 'comment': cls = 'sh-comment'; break
            default: cls = 'sh-plain'
          }
          return \`<span class="\${cls}">\${escapeHtml(t.text)}</span>\`
        }).join('')
      }).join('\\n')
      this.highlightEl.innerHTML = html + '\\n'
    }

    // ── Command execution ───────────────────────────────────────────

    executeCommand () {
      const code = this.inputEl.value.trim()
      if (!code) return

      this.commands.push(code)
      this.addToHistory(code)
      this.inputEl.value = ''
      this.highlightEl.innerHTML = ''
      this.inputEl.style.height = 'auto'

      // Show command in output
      const cmdDiv = document.createElement('div')
      cmdDiv.className = 'sc-output sc-out-log'
      cmdDiv.innerHTML = \`<span style="color:#7c5cfc">\u25B8</span> \${escapeHtml(code)}\`
      this.outputEl.appendChild(cmdDiv)

      this.evaluateCode(code)
      this.scrollToBottom()
      this.hideCompletions()
    }

    evaluate () {
      const code = this.inputEl.value.trim()
      if (!code) return
      this.commands.push(code)
      this.addToHistory(code)

      const cmdDiv = document.createElement('div')
      cmdDiv.className = 'sc-output sc-out-log'
      cmdDiv.innerHTML = \`<span style="color:#7c5cfc">\u25B8</span> \${escapeHtml(code)}\`
      this.outputEl.appendChild(cmdDiv)

      this.evaluateCode(code)
      this.inputEl.value = ''
      this.highlightEl.innerHTML = ''
      this.inputEl.style.height = 'auto'
      this.scrollToBottom()
      this.hideCompletions()
    }

    evaluateCode (code) {
      try {
        // Try as expression first
        const result = eval.call(null, code)
        if (result !== undefined) {
          this.addOutput('result', [result])
        }
      } catch (e) {
        // Try as statement
        try {
          const fn = new Function(code)
          const result = fn()
          if (result !== undefined) {
            this.addOutput('result', [result])
          }
        } catch (e2) {
          this.addOutput('error', [e2])
        }
      }
    }

    // ── Output ──────────────────────────────────────────────────────

    addOutput (type, args) {
      if (type === 'clear') {
        this.clearOutput()
        return
      }

      // Handle %c formatting (basic)
      let formattedArgs = args
      if (args.length > 1 && typeof args[0] === 'string' && args[0].includes('%c')) {
        const parts = args[0].split('%c')
        if (parts.length === 2 && args[1]) {
          const style = String(args[1])
          const colorMatch = style.match(/color:\s*(#[0-9a-fA-F]+|[a-zA-Z]+)/)
          const weightMatch = style.match(/font-weight:\s*([a-zA-Z]+)/)
          const sizeMatch = style.match(/font-size:\s*([0-9]+px)/)
          const span = document.createElement('span')
          span.textContent = parts.join('').replace(/%c/g, '')
          if (colorMatch) span.style.color = colorMatch[1]
          if (weightMatch) span.style.fontWeight = weightMatch[1]
          if (sizeMatch) span.style.fontSize = sizeMatch[1]
          const div = document.createElement('div')
          div.className = \`sc-output \${OUTPUT_CLASSES[type] || 'sc-out-log'}\`
          div.appendChild(span)
          this.outputEl.appendChild(div)
          this.scrollToBottom()
          return
        }
      }

      const entry = createOutputEntry(type, formattedArgs)
      this.outputEl.appendChild(entry)
      this.scrollToBottom()
    }

    clearOutput () {
      this.outputEl.innerHTML = ''
      // Re-add welcome
      this.addOutput('result', [
        '%cConsole cleared.',
        'color: #888; font-style: italic'
      ])
    }

    copyOutput () {
      const texts = []
      const children = this.outputEl.children
      for (let i = 0; i < children.length; i++) {
        texts.push(children[i].textContent)
      }
      const full = texts.join('\\n')
      if (navigator.clipboard) {
        navigator.clipboard.writeText(full).catch(() => {})
      } else {
        const ta = document.createElement('textarea')
        ta.value = full
        ta.style.position = 'fixed'
        ta.style.left = '-9999px'
        document.body.appendChild(ta)
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
      }
    }

    scrollToBottom () {
      requestAnimationFrame(() => {
        this.outputEl.scrollTop = this.outputEl.scrollHeight
      })
    }

    // ── History ─────────────────────────────────────────────────────

    loadHistory () {
      try {
        const raw = localStorage.getItem(STORAGE_KEY)
        if (raw) this.history = JSON.parse(raw)
        if (!Array.isArray(this.history)) this.history = []
      } catch (e) {
        this.history = []
      }
      this.historyIndex = this.history.length
    }

    saveHistory () {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(this.history.slice(-MAX_HISTORY)))
      } catch (e) {
        // Storage full — rotate
        try {
          this.history = this.history.slice(-50)
          localStorage.setItem(STORAGE_KEY, JSON.stringify(this.history))
        } catch (e2) { /* ignore */ }
      }
    }

    addToHistory (cmd) {
      const idx = this.history.indexOf(cmd)
      if (idx !== -1) this.history.splice(idx, 1)
      this.history.push(cmd)
      if (this.history.length > MAX_HISTORY) this.history.shift()
      this.historyIndex = this.history.length
      this.currentInput = ''
      this.saveHistory()
    }

    historyBack () {
      if (this.history.length === 0) return
      if (this.historyIndex === this.history.length) {
        this.currentInput = this.inputEl.value
      }
      if (this.historyIndex > 0) {
        this.historyIndex--
        this.inputEl.value = this.history[this.historyIndex]
        this.inputEl.setSelectionRange(this.inputEl.value.length, this.inputEl.value.length)
        this.syncHighlight()
        this.autoResize()
      }
    }

    historyForward () {
      if (this.historyIndex < this.history.length) {
        this.historyIndex++
        if (this.historyIndex === this.history.length) {
          this.inputEl.value = this.currentInput
        } else {
          this.inputEl.value = this.history[this.historyIndex]
        }
        this.inputEl.setSelectionRange(this.inputEl.value.length, this.inputEl.value.length)
        this.syncHighlight()
        this.autoResize()
      }
    }

    // ── Tab completion ──────────────────────────────────────────────

    showCompletions () {
      const cursor = this.inputEl.selectionStart
      const result = getCompletionCandidates(this.inputEl.value, cursor)
      if (!result || result.candidates.length === 0) {
        this.hideCompletions()
        return
      }

      this.compCandidates = result.candidates
      this.compSelected = -1
      this.compVisible = true

      this.completionsEl.innerHTML = ''
      this.completionsEl.classList.add('visible')

      result.candidates.slice(0, 50).forEach((name, i) => {
        const item = document.createElement('div')
        item.className = 'sc-comp-item'
        item.dataset.index = i
        const ty = document.createElement('span')
        ty.className = 'sc-comp-type'
        let val
        try {
          const parts = result.parts
          const obj = parts.slice(0, -1).reduce((acc, key) => acc[key], window)
          val = obj[name]
        } catch (e) { val = undefined }
        ty.textContent = val === null ? 'null' :
          val === undefined ? '' :
          typeof val === 'function' ? 'ƒ' :
          Array.isArray(val) ? '[]' :
          typeof val === 'object' ? '{}' :
          typeof val
        item.textContent = name
        item.appendChild(ty)

        item.addEventListener('mousedown', (e) => {
          e.preventDefault()
          this.applyCompletionName(name)
        })
        item.addEventListener('mouseenter', () => {
          this.compSelected = i
          this.highlightCompItem()
        })

        this.completionsEl.appendChild(item)
      })
    }

    hideCompletions () {
      this.compVisible = false
      this.completionsEl.classList.remove('visible')
      this.completionsEl.innerHTML = ''
      this.compCandidates = []
      this.compSelected = -1
    }

    selectNextCompletion () {
      if (this.compCandidates.length === 0) return
      this.compSelected = Math.min(this.compSelected + 1, this.compCandidates.length - 1)
      this.highlightCompItem()
      this.ensureCompVisible()
    }

    selectPrevCompletion () {
      if (this.compCandidates.length === 0) return
      this.compSelected = Math.max(this.compSelected - 1, 0)
      this.highlightCompItem()
      this.ensureCompVisible()
    }

    highlightCompItem () {
      const items = this.completionsEl.querySelectorAll('.sc-comp-item')
      items.forEach((el, i) => {
        el.classList.toggle('selected', i === this.compSelected)
      })
    }

    ensureCompVisible () {
      const items = this.completionsEl.querySelectorAll('.sc-comp-item')
      if (items[this.compSelected]) {
        items[this.compSelected].scrollIntoView({ block: 'nearest' })
      }
    }

    applyCompletionName (name) {
      const cursor = this.inputEl.selectionStart
      const text = this.inputEl.value
      const before = text.slice(0, cursor)
      const match = before.match(/([\w$]+(\.[\w$]+)*\.?)$/)
      if (!match) return

      const dot = match[1].endsWith('.') ? '' : ''
      const prefix = dot ? match[1] : match[1].substring(0, match[1].lastIndexOf('.') + 1)
      const replacement = prefix + name

      const start = cursor - match[1].length
      const newText = text.slice(0, start) + replacement + text.slice(cursor)
      this.inputEl.value = newText
      const newCursor = start + replacement.length
      this.inputEl.setSelectionRange(newCursor, newCursor)
      this.syncHighlight()
      this.autoResize()
      this.inputEl.focus()
      this.hideCompletions()
    }

    applyCompletion () {
      if (this.compSelected >= 0 && this.compCandidates[this.compSelected]) {
        this.applyCompletionName(this.compCandidates[this.compSelected])
      } else if (this.compCandidates.length > 0) {
        this.applyCompletionName(this.compCandidates[0])
      } else {
        this.hideCompletions()
      }
    }
  }

  // ─── Global export ──────────────────────────────────────────────────────

  window[NS] = VENGIANCE_ScriptConsole

  // Auto-init if [data-vengiance-console] exists
  document.addEventListener('DOMContentLoaded', function () {
    const el = document.querySelector('[data-vengiance-console]')
    if (el) {
      const instance = new VENGIANCE_ScriptConsole()
      instance.init(el)
    }
  })
})()
`;
}

export { generateScriptConsoleJS };
export function generateJS() { return generateScriptConsoleJS(); }
