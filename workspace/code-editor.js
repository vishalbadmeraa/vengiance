// Code Editor — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateCodeEditorJS() {
  return `
(function () {
  const VENGIANCE_CodeEditor = class VENGIANCE_CodeEditor {
    constructor() {
      this.container = null;
      this.files = new Map();
      this.currentFile = null;
      this.fileTabs = [];
      this.tabSize = 2;
      this.useTabs = false;
      this.theme = 'dark';
      this.fontSize = 14;
      this.lineWrap = false;
      this.encoding = 'UTF-8';
      this.findOpen = false;
      this.replaceOpen = false;
      this.minimapEnabled = true;
      this.history = [];
      this.historyIndex = -1;
      this.maxHistory = 100;
      this.treeState = {};
      this._currentLine = 1;

      this._SYNTAXERS = {
        javascript: { pattern: /(\b(?:const|let|var|function|return|if|else|for|while|do|switch|case|break|continue|new|this|class|extends|import|export|default|from|async|await|try|catch|throw|typeof|instanceof|in|of|true|false|null|undefined)\b)/g, colors: ['#569CD6'] },
        python: { pattern: /(\b(?:def|class|return|if|elif|else|for|while|import|from|as|try|except|finally|with|yield|lambda|pass|break|continue|raise|and|or|not|is|in|True|False|None)\b)/g, colors: ['#569CD6'] },
        html: { pattern: /(&lt;!--[\s\S]*?--&gt;)/g, colors: ['#6A9955'] },
        css: { pattern: /(#[0-9a-fA-F]{3,8})/g, colors: ['#CE9178'] },
        glsl: { pattern: /(\b(?:void|float|int|vec[234]|mat[234]|sampler2D|uniform)\b)/g, colors: ['#569CD6'] },
        json: { pattern: /("(?:[^"\\]|\\.)*")\s*:|("(?:[^"\\]|\\.)*")/g, colors: ['#9CDCFE', '#CE9178'] },
        markdown: { pattern: /(^#{1,6}\s.*)/gm, colors: ['#569CD6'] }
      };
    }

    init(container) {
      this.container = typeof container === 'string' ? document.querySelector(container) : container;
      if (!this.container) throw new Error('VENGIANCE_CodeEditor: container not found');
      this.container.innerHTML = '';
      this.container.style.cssText = 'display:flex;flex-direction:column;height:100%;background:#1e1e1e;color:#d4d4d4;font-family:"Consolas","Courier New",monospace;font-size:14px;overflow:hidden;position:relative;';

      this._buildUI();
      this._initEvents();
      this._newFile('untitled');
    }

    _buildUI() {
      const wrap = this.container;

      this.toolbar = document.createElement('div');
      this.toolbar.className = 've-editor-toolbar';
      this.toolbar.style.cssText = 'display:flex;align-items:center;gap:4px;padding:4px 8px;background:#252526;border-bottom:1px solid #3c3c3c;flex-shrink:0;flex-wrap:wrap;';

      const actions = [
        { label: 'New', icon: '\u{1F4C4}', action: () => this._newFile() },
        { label: 'Save', icon: '\u{1F4BE}', action: () => this._saveFile() },
        { label: 'Open', icon: '\u{1F4C2}', action: () => this._openFile() },
        { label: 'Find', icon: '\u{1F50D}', action: () => this._toggleFind() },
        { label: 'Replace', icon: '\u{21C4}', action: () => this._toggleReplace() },
        { label: 'Goto', icon: '\u{2195}', action: () => this._goToLine() },
        { label: 'Font-', icon: 'A-', action: () => this._zoom(-1) },
        { label: 'Font+', icon: 'A+', action: () => this._zoom(1) },
        { label: 'Theme', icon: '\u{1F319}', action: () => this._toggleTheme() },
        { label: 'Wrap', icon: '\u{21A9}', action: () => this._toggleWrap() },
        { label: 'Minimap', icon: '\u{1F5FA}', action: () => this._toggleMinimap() }
      ];

      actions.forEach(a => {
        const btn = document.createElement('button');
        btn.textContent = a.icon;
        btn.title = a.label;
        btn.style.cssText = 'background:none;border:none;color:#ccc;cursor:pointer;padding:2px 6px;border-radius:3px;font-size:13px;';
        btn.onmouseenter = () => { btn.style.background = '#2a2d2e'; };
        btn.onmouseleave = () => { btn.style.background = 'none'; };
        btn.onclick = a.action;
        this.toolbar.appendChild(btn);
      });

      this.encodingLabel = document.createElement('span');
      this.encodingLabel.style.cssText = 'margin-left:auto;font-size:11px;color:#888;';
      this.encodingLabel.textContent = 'UTF-8';
      this.toolbar.appendChild(this.encodingLabel);

      wrap.appendChild(this.toolbar);

      this.mainArea = document.createElement('div');
      this.mainArea.style.cssText = 'display:flex;flex:1;overflow:hidden;';

      this._buildTree(this.mainArea);

      this.editorArea = document.createElement('div');
      this.editorArea.style.cssText = 'display:flex;flex-direction:column;flex:1;overflow:hidden;';

      this._buildTabs(this.editorArea);

      this.editorBody = document.createElement('div');
      this.editorBody.style.cssText = 'display:flex;flex:1;overflow:hidden;position:relative;';

      this.gutter = document.createElement('div');
      this.gutter.className = 've-gutter';
      this.gutter.style.cssText = 'user-select:none;text-align:right;padding:0 8px 0 4px;background:#252526;color:#858585;overflow:hidden;min-width:40px;font-family:"Consolas","Courier New",monospace;line-height:1.5;padding-top:8px;border-right:1px solid #3c3c3c;flex-shrink:0;';

      this.codeWrap = document.createElement('div');
      this.codeWrap.style.cssText = 'flex:1;overflow:auto;position:relative;background:#1e1e1e;';

      this.codePre = document.createElement('pre');
      this.codePre.className = 've-highlight';
      this.codePre.style.cssText = 'position:absolute;top:0;left:0;right:0;margin:0;padding:8px;font-family:"Consolas","Courier New",monospace;line-height:1.5;pointer-events:none;white-space:pre-wrap;word-wrap:break-word;color:transparent;overflow:visible;';

      this.textarea = document.createElement('textarea');
      this.textarea.className = 've-textarea';
      this.textarea.style.cssText = 'position:absolute;top:0;left:0;width:100%;height:100%;margin:0;padding:8px;font-family:"Consolas","Courier New",monospace;line-height:1.5;border:none;outline:none;resize:none;background:transparent;color:transparent;caret-color:#fff;overflow:visible;white-space:pre-wrap;word-wrap:break-word;tab-size:2;-moz-tab-size:2;';

      this.codeWrap.appendChild(this.codePre);
      this.codeWrap.appendChild(this.textarea);
      this.editorBody.appendChild(this.gutter);
      this.editorBody.appendChild(this.codeWrap);

      this._buildMinimap(this.editorBody);

      this.editorArea.appendChild(this.editorBody);
      this.mainArea.appendChild(this.editorArea);
      wrap.appendChild(this.mainArea);

      this._buildFindBar(wrap);

      this.statusBar = document.createElement('div');
      this.statusBar.style.cssText = 'display:flex;align-items:center;gap:12px;padding:2px 12px;background:#007acc;color:#fff;font-size:12px;flex-shrink:0;';
      this.lineCol = document.createElement('span');
      this.lineCol.textContent = 'Ln 1, Col 1';
      this.fileTypeSpan = document.createElement('span');
      this.fileTypeSpan.textContent = 'Plain Text';
      this.tabSizeSpan = document.createElement('span');
      this.tabSizeSpan.textContent = \`Spaces: \${this.tabSize}\`;
      this.statusBar.appendChild(this.lineCol);
      this.statusBar.appendChild(this.fileTypeSpan);
      this.statusBar.appendChild(this.tabSizeSpan);
      wrap.appendChild(this.statusBar);
    }

    _buildTree(parent) {
      this.treeContainer = document.createElement('div');
      this.treeContainer.className = 've-tree';
      this.treeContainer.style.cssText = 'width:220px;background:#252526;border-right:1px solid #3c3c3c;overflow:auto;flex-shrink:0;display:flex;flex-direction:column;';

      const header = document.createElement('div');
      header.style.cssText = 'padding:6px 12px;font-size:11px;text-transform:uppercase;color:#888;border-bottom:1px solid #3c3c3c;font-weight:600;letter-spacing:1px;cursor:pointer;';
      header.textContent = 'EXPLORER';
      header.onclick = () => { this.treeContainer.style.display = this.treeContainer.style.display === 'none' ? 'flex' : 'none'; };
      this.treeContainer.appendChild(header);

      const treeBody = document.createElement('div');
      treeBody.style.cssText = 'flex:1;overflow:auto;padding:4px 0;';
      treeBody.id = 've-tree-body';

      const root = document.createElement('div');
      root.className = 've-tree-item';
      root.style.cssText = 'padding:3px 12px;cursor:pointer;color:#ccc;font-size:13px;display:flex;align-items:center;gap:6px;';
      root.innerHTML = '<span style="color:#d4d4d4;">\u{1F4C1}</span> workspace';
      root.onclick = () => this._toggleTreeNode(root);
      treeBody.appendChild(root);

      this.treeContainer.appendChild(treeBody);
      parent.appendChild(this.treeContainer);
    }

    _buildTabs(parent) {
      this.tabBar = document.createElement('div');
      this.tabBar.className = 've-tabbar';
      this.tabBar.style.cssText = 'display:flex;background:#252526;border-bottom:1px solid #3c3c3c;overflow-x:auto;flex-shrink:0;height:35px;';
      this.tabBar.addEventListener('wheel', e => { if (e.deltaY) { this.tabBar.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
      parent.appendChild(this.tabBar);
    }

    _buildMinimap(parent) {
      this.minimapWrap = document.createElement('div');
      this.minimapWrap.className = 've-minimap';
      this.minimapWrap.style.cssText = 'width:80px;background:#1a1a1a;border-left:1px solid #3c3c3c;overflow:hidden;position:relative;flex-shrink:0;';

      this.minimapCanvas = document.createElement('canvas');
      this.minimapCanvas.style.cssText = 'width:100%;height:100%;display:block;';
      this.minimapWrap.appendChild(this.minimapCanvas);

      this.minimapIndicator = document.createElement('div');
      this.minimapIndicator.style.cssText = 'position:absolute;right:0;left:0;background:rgba(255,255,255,0.08);border-left:2px solid #007acc;pointer-events:none;';
      this.minimapWrap.appendChild(this.minimapIndicator);

      parent.appendChild(this.minimapWrap);
    }

    _buildFindBar(parent) {
      this.findBar = document.createElement('div');
      this.findBar.className = 've-findbar';
      this.findBar.style.cssText = 'display:none;align-items:center;gap:6px;padding:6px 12px;background:#333;border-bottom:1px solid #3c3c3c;flex-shrink:0;flex-wrap:wrap;';

      this.findInput = document.createElement('input');
      this.findInput.type = 'text';
      this.findInput.placeholder = 'Find...';
      this.findInput.style.cssText = 'flex:1;min-width:120px;background:#3c3c3c;border:1px solid #555;color:#ddd;padding:4px 8px;border-radius:3px;font-family:inherit;font-size:13px;outline:none;';
      this.findInput.addEventListener('input', () => this._find());

      const findCount = document.createElement('span');
      findCount.style.cssText = 'font-size:11px;color:#888;min-width:40px;';
      findCount.textContent = '';
      this.findCount = findCount;

      const regexBtn = this._btn('.*', 'Regex', () => { this.regexMode = !this.regexMode; regexBtn.style.color = this.regexMode ? '#007acc' : '#ccc'; this._find(); });
      this.regexMode = false;
      const caseBtn = this._btn('Aa', 'Match Case', () => { this.caseSensitive = !this.caseSensitive; caseBtn.style.color = this.caseSensitive ? '#007acc' : '#ccc'; this._find(); });
      this.caseSensitive = false;

      const prevBtn = this._btn('\u25B2', 'Previous', () => this._findPrev());
      const nextBtn = this._btn('\u25BC', 'Next', () => this._findNext());
      const closeBtn = this._btn('\u2715', 'Close', () => { this._closeFind(); });
      closeBtn.style.marginLeft = 'auto';

      this.findBar.appendChild(this.findInput);
      this.findBar.appendChild(regexBtn);
      this.findBar.appendChild(caseBtn);
      this.findBar.appendChild(findCount);
      this.findBar.appendChild(prevBtn);
      this.findBar.appendChild(nextBtn);
      this.findBar.appendChild(closeBtn);

      this.replaceBar = document.createElement('div');
      this.replaceBar.className = 've-replacebar';
      this.replaceBar.style.cssText = 'display:none;align-items:center;gap:6px;padding:2px 12px 6px;background:#333;border-bottom:1px solid #3c3c3c;flex-shrink:0;';

      this.replaceInput = document.createElement('input');
      this.replaceInput.type = 'text';
      this.replaceInput.placeholder = 'Replace...';
      this.replaceInput.style.cssText = 'flex:1;min-width:120px;background:#3c3c3c;border:1px solid #555;color:#ddd;padding:4px 8px;border-radius:3px;font-family:inherit;font-size:13px;outline:none;';

      const repBtn = this._btn('Replace', '', () => this._replace());
      const repAllBtn = this._btn('Replace All', '', () => this._replaceAll());

      this.replaceBar.appendChild(this.replaceInput);
      this.replaceBar.appendChild(repBtn);
      this.replaceBar.appendChild(repAllBtn);

      parent.appendChild(this.findBar);
      parent.appendChild(this.replaceBar);
    }

    _btn(label, title, action) {
      const b = document.createElement('button');
      b.textContent = label;
      b.title = title;
      b.style.cssText = 'background:none;border:none;color:#ccc;cursor:pointer;padding:2px 6px;border-radius:3px;font-size:12px;';
      b.onmouseenter = () => { b.style.background = '#4a4a4a'; };
      b.onmouseleave = () => { b.style.background = 'none'; };
      b.onclick = action;
      return b;
    }

    _initEvents() {
      this.textarea.addEventListener('input', () => this._onInput());
      this.textarea.addEventListener('scroll', () => this._onScroll());
      this.textarea.addEventListener('keydown', e => this._onKeyDown(e));
      this.textarea.addEventListener('click', () => this._updateCursorInfo());
      this.textarea.addEventListener('keyup', () => this._updateCursorInfo());
      this.codeWrap.addEventListener('scroll', () => { this.textarea.scrollTop = this.codeWrap.scrollTop; this.textarea.scrollLeft = this.codeWrap.scrollLeft; this._updateGutter(); this._updateMinimap(); });

      document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); this._toggleFind(); }
        if ((e.ctrlKey || e.metaKey) && e.key === 'h') { e.preventDefault(); this._toggleReplace(); }
        if ((e.ctrlKey || e.metaKey) && e.key === 'g') { e.preventDefault(); this._goToLine(); }
        if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); this._saveFile(); }
        if ((e.ctrlKey || e.metaKey) && e.key === 'o') { e.preventDefault(); this._openFile(); }
      });
    }

    _newFile(name) {
      name = name || \`untitled-\${this.files.size + 1}\`;
      if (this.files.has(name)) return;
      this.files.set(name, { name, content: '', language: this._detectLang(name), dirty: false });
      this._addTab(name);
      this._switchFile(name);
    }

    _addTab(name) {
      const tab = document.createElement('div');
      tab.className = 've-tab';
      tab.dataset.file = name;
      tab.style.cssText = 'display:flex;align-items:center;gap:6px;padding:6px 12px;cursor:pointer;font-size:13px;color:#888;border-right:1px solid #252526;white-space:nowrap;user-select:none;';
      tab.innerHTML = \`<span>\${this._getIcon(name)}</span><span>project</span>\`;

      const closeBtn = document.createElement('span');
      closeBtn.textContent = '\u2715';
      closeBtn.style.cssText = 'font-size:10px;cursor:pointer;opacity:0.6;margin-left:4px;';
      closeBtn.onclick = e => { e.stopPropagation(); this._closeTab(name); };
      closeBtn.onmouseenter = () => { closeBtn.style.opacity = '1'; };
      closeBtn.onmouseleave = () => { closeBtn.style.opacity = '0.6'; };
      tab.appendChild(closeBtn);

      tab.onclick = () => this._switchFile(name);
      this.tabBar.appendChild(tab);
      this.fileTabs.push(tab);
    }

    _closeTab(name) {
      const idx = this.fileTabs.findIndex(t => t.dataset.file === name);
      if (idx === -1) return;
      this.tabBar.removeChild(this.fileTabs[idx]);
      this.fileTabs.splice(idx, 1);
      this.files.delete(name);
      if (this.currentFile === name) {
        const next = this.fileTabs.length > 0 ? this.fileTabs[Math.min(idx, this.fileTabs.length - 1)].dataset.file : null;
        next ? this._switchFile(next) : this._newFile();
      }
    }

    _switchFile(name) {
      if (!this.files.has(name)) return;
      this.currentFile = name;
      this.fileTabs.forEach(t => {
        t.style.background = t.dataset.file === name ? '#1e1e1e' : '#2d2d2d';
        t.style.color = t.dataset.file === name ? '#fff' : '#888';
        t.style.borderTop = t.dataset.file === name ? '1px solid #007acc' : '1px solid transparent';
      });
      const file = this.files.get(name);
      this.textarea.value = file.content;
      this._highlight();
      this._updateGutter();
      this._updateMinimap();
      this._updateEncoding();
      this._updateCursorInfo();
      this.fileTypeSpan.textContent = this._langLabel(file.language);
    }

    _getIcon(name) {
      const ext = name.split('.').pop();
      const icons = { js: '\u{1F7E8}', ts: '\u{1F7E6}', py: '\u{1F7E9}', html: '\u{1F310}', css: '\u{1F3A8}', json: '\u{2699}', md: '\u{1F4DD}', glsl: '\u{1F3AD}', txt: '\u{1F4C4}' };
      return icons[ext] || '\u{1F4C4}';
    }

    _detectLang(name) {
      const ext = name.split('.').pop().toLowerCase();
      const map = { js: 'javascript', ts: 'javascript', jsx: 'javascript', tsx: 'javascript', py: 'python', html: 'html', htm: 'html', css: 'css', glsl: 'glsl', frag: 'glsl', vert: 'glsl', json: 'json', md: 'markdown' };
      return map[ext] || 'javascript';
    }

    _langLabel(lang) {
      const map = { javascript: 'JavaScript', python: 'Python', html: 'HTML', css: 'CSS', glsl: 'GLSL', json: 'JSON', markdown: 'Markdown' };
      return map[lang] || 'Plain Text';
    }

    _onInput() {
      const file = this.files.get(this.currentFile);
      if (!file) return;
      file.content = this.textarea.value;
      file.dirty = true;
      this._highlight();
      this._updateGutter();
      this._updateMinimap();
      this._updateEncoding();
      this._pushHistory(file.content);
    }

    _onScroll() {
      this.codeWrap.scrollTop = this.textarea.scrollTop;
      this.codeWrap.scrollLeft = this.textarea.scrollLeft;
      this._updateGutter();
      this._updateMinimap();
    }

    _updateGutter() {
      const lines = this.textarea.value.split('\\n');
      const scrollTop = this.textarea.scrollTop;
      const lineHeight = 1.5 * parseFloat(getComputedStyle(this.textarea).fontSize) || 21;
      const visibleLines = Math.ceil(this.codeWrap.clientHeight / lineHeight);
      const startLine = Math.floor(scrollTop / lineHeight);

      let html = '';
      for (let i = startLine; i < Math.min(lines.length, startLine + visibleLines + 2); i++) {
        const cls = (i + 1) === this._currentLine ? ' style="background:#2a2d2e;color:#fff;"' : '';
        html += \`<div\${cls}>\${i + 1}</div>\`;
      }
      this.gutter.innerHTML = html;
      this.gutter.style.paddingTop = \`\${startLine * lineHeight + 8}px\`;
    }

    _updateCursorInfo() {
      const val = this.textarea.value;
      const pos = this.textarea.selectionStart;
      const before = val.substring(0, pos);
      const line = (before.match(/\\n/g) || []).length + 1;
      this._currentLine = line;
      const col = pos - before.lastIndexOf('\\n');
      this.lineCol.textContent = \`Ln \${line}, Col \${col}\`;
      this._updateGutter();
    }

    _highlight() {
      const code = this.textarea.value;
      const lang = this.files.get(this.currentFile)?.language || 'javascript';
      const escaped = code.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      const syn = this._SYNTAXERS[lang];
      let highlighted = escaped;

      if (syn) {
        highlighted = this._applySyntax(escaped, syn);
      }

      highlighted = highlighted.replace(/\\n$/, '\\n\\n').replace(/\\n/g, '<br>');

      this.codePre.innerHTML = highlighted;

      const selStart = this.textarea.selectionStart;
      const before = code.substring(0, selStart);
      const line = (before.match(/\n/g) || []).length + 1;
      const colStart = before.length - before.lastIndexOf('\\n');
      const lineStart = selStart;
      const lineEnd = code.indexOf('\\n', selStart);
      const selEnd = this.textarea.selectionEnd;
      const beforeEnd = code.substring(0, selEnd);
      const endLine = (beforeEnd.match(/\n/g) || []).length + 1;

      this._currentLine = line;
      this._updateBracketHighlight();

      this.codePre.querySelectorAll('.ve-current-line').forEach(el => el.remove());

      const cursorDecorator = document.createElement('div');
      cursorDecorator.className = 've-current-line';
      cursorDecorator.style.cssText = \`position:absolute;top:\${(line - 1) * 1.5 * this.fontSize + 8}px;left:0;right:0;height:\${1.5 * this.fontSize}px;background:rgba(255,255,255,0.03);pointer-events:none;z-index:0;\`;
      this.codePre.appendChild(cursorDecorator);
    }

    _applySyntax(text, syn) {
      const parts = [];
      let lastIndex = 0;

      const re = new RegExp(syn.pattern.source, syn.pattern.flags.replace(/g$/, '') + 'g');
      let m;

      while ((m = re.exec(text)) !== null) {
        if (m.index > lastIndex) {
          parts.push(this._escHtml(text.substring(lastIndex, m.index)));
        }
        for (let i = 1; i < m.length; i++) {
          if (m[i] !== undefined) {
            const color = syn.colors[i - 1] || '#d4d4d4';
            parts.push(\`<span style="color:\${color}">\${this._escHtml(m[i])}</span>\`);
            break;
          }
        }
        lastIndex = m.index + m[0].length;
      }

      if (lastIndex < text.length) {
        parts.push(this._escHtml(text.substring(lastIndex)));
      }

      return parts.join('');
    }

    _escHtml(s) {
      return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    _updateMinimap() {
      if (!this.minimapEnabled) { this.minimapWrap.style.display = 'none'; return; }
      this.minimapWrap.style.display = 'block';
      const canvas = this.minimapCanvas;
      const lines = this.textarea.value.split('\\n');
      const lineCount = lines.length;
      const h = this.minimapWrap.clientHeight || 200;
      const w = 80;

      canvas.width = w * 2;
      canvas.height = h * 2;
      const ctx = canvas.getContext('2d');
      ctx.scale(2, 2);
      ctx.fillStyle = '#1a1a1a';
      ctx.fillRect(0, 0, w, h);

      const scale = Math.min(1, h / (lineCount * 3));
      const lineH = Math.max(1, scale * 2);
      const fontSize = Math.max(1, scale * 2);

      ctx.font = \`\${fontSize}px monospace\`;
      const maxLines = Math.floor(h / Math.max(1, lineH));
      const startLine = 0;

      for (let i = 0; i < Math.min(lineCount, maxLines); i++) {
        const y = i * lineH;
        if (y > h) break;
        const line = lines[i].trim();
        if (!line) continue;
        ctx.fillStyle = '#666';
        ctx.fillText(line.substring(0, Math.floor(w / fontSize * 0.5)), 1, y + lineH * 0.8);
      }

      const scrollTop = this.textarea.scrollTop;
      const scrollHeight = this.textarea.scrollHeight;
      const clientHeight = this.codeWrap.clientHeight;
      const ratio = scrollHeight > 0 ? clientHeight / scrollHeight : 1;
      const indicatorH = Math.max(20, h * ratio);
      const indicatorTop = (scrollTop / scrollHeight) * h;

      this.minimapIndicator.style.top = \`\${indicatorTop}px\`;
      this.minimapIndicator.style.height = \`\${indicatorH}px\`;
    }

    _updateEncoding() {
      const text = this.textarea.value;
      let isASCII = true;
      for (let i = 0; i < text.length; i++) {
        if (text.charCodeAt(i) > 127) { isASCII = false; break; }
      }
      this.encoding = isASCII ? 'ASCII' : 'UTF-8';
      this.encodingLabel.textContent = this.encoding;
    }

    _matchBracket(pos) {
      const val = this.textarea.value;
      if (pos < 0 || pos >= val.length) return -1;
      const char = val[pos];
      const pairs = { '(': ')', ')': '(', '[': ']', ']': '[', '{': '}', '}': '{' };
      const match = pairs[char];
      if (!match) return -1;
      const isOpen = char === '(' || char === '[' || char === '{';
      let depth = 0;
      if (isOpen) {
        for (let i = pos + 1; i < val.length; i++) {
          if (val[i] === char) depth++;
          if (val[i] === match) { if (depth === 0) return i; depth--; }
        }
      } else {
        for (let i = pos - 1; i >= 0; i--) {
          if (val[i] === match) depth++;
          if (val[i] === char) { if (depth === 0) return i; depth--; }
        }
      }
      return -1;
    }

    _updateBracketHighlight() {
      this.codePre.querySelectorAll('.ve-bracket-match').forEach(el => el.remove());
      const pos = this.textarea.selectionStart;
      const matchPos = this._matchBracket(pos);
      const prevPos = pos > 0 ? this._matchBracket(pos - 1) : -1;
      const positions = [];
      if (matchPos >= 0) positions.push(pos, matchPos);
      if (prevPos >= 0 && prevPos !== pos) positions.push(pos - 1, prevPos);
      positions.forEach(idx => {
        const val = this.textarea.value;
        const before = val.substring(0, idx);
        const line = before.split('\\n').length;
        const col = before.length - before.lastIndexOf('\\n');
        const top = (line - 1) * 1.5 * this.fontSize + 8;
        const left = (col - 1) * this.fontSize * 0.6;
        const el = document.createElement('div');
        el.className = 've-bracket-match';
        el.style.cssText = \`position:absolute;top:\${top}px;left:\${left}px;width:\${this.fontSize * 0.6}px;height:\${1.5 * this.fontSize}px;border:1px solid #6fc;border-radius:2px;pointer-events:none;z-index:2;\`;
        this.codePre.appendChild(el);
      });
    }

    _onKeyDown(e) {
      const file = this.files.get(this.currentFile);
      if (!file) return;

      const ta = this.textarea;
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;

      if (e.key === 'Tab') {
        e.preventDefault();
        if (e.shiftKey) this._outdentSelection(); else this._indentSelection();
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        const beforeLine = val.lastIndexOf('\\n', start - 1);
        const from = beforeLine >= 0 ? beforeLine + 1 : 0;
        const currentLine = val.substring(from, start);
        const indent = currentLine.match(/^(\s*)/)[1];
        ta.setRangeText('\\n' + indent, start, end, 'end');
        this._onInput();
        this._updateCursorInfo();
        return;
      }

      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case '/':
            e.preventDefault();
            this._toggleComment();
            break;
          case 'd':
            if (!e.shiftKey) { e.preventDefault(); this._duplicateLine(); }
            break;
        }
      }

      if (e.altKey) {
        if (e.key === 'ArrowUp') { e.preventDefault(); this._moveLine(-1); }
        if (e.key === 'ArrowDown') { e.preventDefault(); this._moveLine(1); }
      }
    }

    _indentSelection() {
      const ta = this.textarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const indent = this.useTabs ? '\t' : ' '.repeat(this.tabSize);

      const selectStart = val.lastIndexOf('\\n', start - 1) + 1;
      if (start === end) {
        ta.setRangeText(indent, start, end, 'end');
        this._onInput();
        return;
      }

      const lines = val.substring(selectStart, end).split('\\n');
      const indented = lines.map(l => indent + l).join('\\n');
      const newStart = selectStart;
      const newEnd = selectStart + indented.length;
      ta.setRangeText(indented, selectStart, end, 'select');
      this._onInput();
    }

    _outdentSelection() {
      const ta = this.textarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const indent = this.useTabs ? '\t' : ' '.repeat(this.tabSize);

      const selectStart = val.lastIndexOf('\\n', start - 1) + 1;
      if (start === end) {
        const before = val.substring(0, start);
        const after = val.substring(start);
        if (before.endsWith(indent)) {
          ta.value = before.slice(0, -indent.length) + after;
          ta.selectionStart = ta.selectionEnd = start - indent.length;
          this._onInput();
        }
        return;
      }

      const lines = val.substring(selectStart, end).split('\\n');
      const outdented = lines.map(l => l.startsWith(indent) ? l.substring(indent.length) : l).join('\\n');
      ta.setRangeText(outdented, selectStart, end, 'select');
      this._onInput();
    }

    _toggleComment() {
      const ta = this.textarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;

      const lineStart = val.lastIndexOf('\\n', start - 1) + 1;
      const lineEnd = val.indexOf('\\n', end);
      const endPos = lineEnd === -1 ? val.length : lineEnd;

      const lang = this.files.get(this.currentFile)?.language || 'javascript';
      const comment = this._commentStr(lang);
      if (!comment) return;

      const lines = val.substring(lineStart, endPos).split('\\n');
      const allCommented = lines.every(l => l.trim().startsWith(comment[0]));

      const newLines = allCommented
        ? lines.map(l => {
            const idx = l.indexOf(comment[0]);
            return idx >= 0 ? l.substring(0, idx) + l.substring(idx + comment[0].length) : l;
          })
        : lines.map(l => comment[0] + l);

      const newText = newLines.join('\\n');
      ta.setRangeText(newText, lineStart, endPos, 'select');
      this._onInput();
    }

    _commentStr(lang) {
      const map = { javascript: ['// ', '/* ', ' */'], python: ['# '], html: ['<!-- ', ' -->'], css: ['/* ', ' */'], glsl: ['// ', '/* ', ' */'], json: ['// '], markdown: ['<!-- ', ' -->'] };
      return map[lang] || ['// '];
    }

    _duplicateLine() {
      const ta = this.textarea;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const val = ta.value;
      const lineStart = val.lastIndexOf('\\n', start - 1) + 1;
      const lineEnd = val.indexOf('\\n', end);
      const endPos = lineEnd === -1 ? val.length : lineEnd;
      const line = val.substring(lineStart, endPos);
      ta.setRangeText(line + '\\n' + line, lineStart, endPos, 'end');
      this._onInput();
    }

    _moveLine(dir) {
      const ta = this.textarea;
      const val = ta.value;
      const start = ta.selectionStart;
      const end = ta.selectionEnd;
      const lines = val.split('\\n');
      const lineStart = val.substring(0, start).split('\\n').length - 1;
      const lineEnd = val.substring(0, end).split('\\n').length - 1;

      if (dir === -1 && lineStart <= 0) return;
      if (dir === 1 && lineEnd >= lines.length - 1) return;

      const target = dir === -1 ? lineStart - 1 : lineEnd + 1;
      const movedLines = lines.splice(lineStart, lineEnd - lineStart + 1);
      lines.splice(target, 0, ...movedLines);

      ta.value = lines.join('\\n');
      const offset = movedLines.join('\\n').length;
      const newStart = val.indexOf('\\n', 0) >= 0 ? lines.slice(0, target).join('\\n').length + (target > 0 ? 1 : 0) : 0;
      ta.selectionStart = newStart;
      ta.selectionEnd = newStart + offset;
      this._onInput();
    }

    _toggleFind() {
      this.findOpen = !this.findOpen;
      this.findBar.style.display = this.findOpen ? 'flex' : 'none';
      if (this.findOpen) { this.findInput.focus(); this.findInput.select(); }
    }

    _toggleReplace() {
      this.replaceOpen = !this.replaceOpen;
      this.replaceBar.style.display = this.replaceOpen ? 'flex' : 'none';
      this.findOpen = true;
      this.findBar.style.display = 'flex';
      if (this.replaceOpen) this.replaceInput.focus();
    }

    _closeFind() {
      this.findOpen = false;
      this.replaceOpen = false;
      this.findBar.style.display = 'none';
      this.replaceBar.style.display = 'none';
      this._clearHighlights();
    }

    _find() {
      this._clearHighlights();
      const query = this.findInput.value;
      if (!query) { this.findCount.textContent = ''; return; }

      const val = this.textarea.value;
      let flags = 'g';
      if (!this.caseSensitive) flags += 'i';
      let re;
      try { re = this.regexMode ? new RegExp(query, flags) : new RegExp(this._escapeRegex(query), flags); }
      catch (e) { this.findCount.textContent = 'Invalid regex'; return; }

      const matches = [...val.matchAll(re)];
      this._currentMatches = matches;
      this._matchIndex = 0;

      if (matches.length === 0) { this.findCount.textContent = 'No results'; return; }
      this.findCount.textContent = \`1/\${matches.length}\`;

      const pre = this.codePre;
      matches.forEach((m, i) => {
        if (i === 0) {
          const idx = m.index;
          const before = val.substring(0, idx);
          const line = before.split('\\n').length;
          const top = (line - 1) * 1.5 * this.fontSize + 8;
          const left = (before.length - before.lastIndexOf('\\n') - 1) * this.fontSize * 0.6;
          const el = document.createElement('div');
          el.className = 've-find-highlight ve-find-active';
          el.style.cssText = \`position:absolute;top:\${top}px;left:\${left}px;height:\${1.5 * this.fontSize}px;background:rgba(255,200,0,0.3);pointer-events:none;z-index:1;border:1px solid rgba(255,200,0,0.6);border-radius:2px;\`;
          el.dataset.matchIdx = '0';
          pre.appendChild(el);
        } else {
          const idx = m.index;
          const before = val.substring(0, idx);
          const line = before.split('\\n').length;
          const top = (line - 1) * 1.5 * this.fontSize + 8;
          const left = (before.length - before.lastIndexOf('\\n') - 1) * this.fontSize * 0.6;
          const el = document.createElement('div');
          el.className = 've-find-highlight';
          el.style.cssText = \`position:absolute;top:\${top}px;left:\${left}px;height:\${1.5 * this.fontSize}px;background:rgba(255,200,0,0.15);pointer-events:none;z-index:1;border-radius:2px;\`;
          el.dataset.matchIdx = String(i);
          pre.appendChild(el);
        }
      });
    }

    _findNext() {
      if (!this._currentMatches || this._currentMatches.length === 0) return;
      this._matchIndex = (this._matchIndex + 1) % this._currentMatches.length;
      this._updateFindHighlight();
    }

    _findPrev() {
      if (!this._currentMatches || this._currentMatches.length === 0) return;
      this._matchIndex = (this._matchIndex - 1 + this._currentMatches.length) % this._currentMatches.length;
      this._updateFindHighlight();
    }

    _updateFindHighlight() {
      const highlights = this.codePre.querySelectorAll('.ve-find-highlight, .ve-find-active');
      highlights.forEach((el, i) => {
        const idx = parseInt(el.dataset.matchIdx);
        el.className = idx === this._matchIndex ? 've-find-active' : 've-find-highlight';
        el.style.background = idx === this._matchIndex ? 'rgba(255,200,0,0.3)' : 'rgba(255,200,0,0.15)';
        el.style.border = idx === this._matchIndex ? '1px solid rgba(255,200,0,0.6)' : 'none';
      });

      const match = this._currentMatches[this._matchIndex];
      if (match) {
        const idx = match.index;
        const val = this.textarea.value;
        this.textarea.focus();
        this.textarea.selectionStart = idx;
        this.textarea.selectionEnd = idx + match[0].length;

        const before = val.substring(0, idx);
        const line = before.split('\\n').length;
        const lineHeight = 1.5 * this.fontSize;
        this.codeWrap.scrollTop = Math.max(0, (line - 1) * lineHeight - this.codeWrap.clientHeight / 3);
      }
      this.findCount.textContent = \`\${this._matchIndex + 1}/\${this._currentMatches.length}\`;
    }

    _replace() {
      if (!this._currentMatches || this._currentMatches.length === 0) return;
      const match = this._currentMatches[this._matchIndex];
      if (!match) return;
      const val = this.textarea.value;
      const idx = match.index;
      const replacement = this.replaceInput.value;
      this.textarea.value = val.substring(0, idx) + replacement + val.substring(idx + match[0].length);
      this.textarea.selectionStart = this.textarea.selectionEnd = idx + replacement.length;
      this._onInput();
      this._find();
    }

    _replaceAll() {
      const query = this.findInput.value;
      if (!query) return;
      const val = this.textarea.value;
      let flags = 'g';
      if (!this.caseSensitive) flags += 'i';
      let re;
      try { re = this.regexMode ? new RegExp(query, flags) : new RegExp(this._escapeRegex(query), flags); }
      catch (e) { return; }
      const replacement = this.replaceInput.value;
      this.textarea.value = val.replace(re, replacement);
      this._onInput();
      this._clearHighlights();
      this.findCount.textContent = 'All replaced';
    }

    _clearHighlights() {
      this.codePre.querySelectorAll('.ve-find-highlight, .ve-find-active').forEach(el => el.remove());
      this._currentMatches = null;
    }

    _escapeRegex(str) {
      return str.replace(/[.*+?^\${}()|[\]\\]/g, '\$&');
    }

    _goToLine() {
      const line = prompt(\`Go to line (1-\${this.textarea.value.split('\\n').length}):\`);
      if (line === null) return;
      const ln = parseInt(line);
      if (isNaN(ln) || ln < 1) return;
      const val = this.textarea.value;
      const lines = val.split('\\n');
      if (ln > lines.length) return;
      let pos = 0;
      for (let i = 0; i < ln - 1; i++) pos += lines[i].length + 1;
      this.textarea.focus();
      this.textarea.selectionStart = this.textarea.selectionEnd = pos;
      this._updateCursorInfo();
      this._highlight();

      const lineH = 1.5 * this.fontSize;
      this.codeWrap.scrollTop = Math.max(0, (ln - 1) * lineH - this.codeWrap.clientHeight / 3);
    }

    _saveFile() {
      const file = this.files.get(this.currentFile);
      if (!file) return;
      try {
        localStorage.setItem(\`ve-file-\${file.name}\`, file.content);
        file.dirty = false;
      } catch (e) { /* non-fatal */ }

      const blob = new Blob([file.content], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(url);
    }

    _openFile() {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = '.js,.ts,.jsx,.tsx,.py,.html,.htm,.css,.glsl,.frag,.vert,.json,.md,.txt,*';
      input.onchange = e => {
        const file = e.target.files[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = ev => {
          const name = file.name;
          if (this.files.has(name)) { this._switchFile(name); return; }
          this.files.set(name, { name, content: ev.target.result, language: this._detectLang(name), dirty: false });
          this._addTab(name);
          this._switchFile(name);
        };
        reader.readAsText(file);
      };
      input.click();
    }

    _toggleTheme() {
      this.theme = this.theme === 'dark' ? 'light' : 'dark';
      const isDark = this.theme === 'dark';
      const bg = isDark ? '#1e1e1e' : '#fff';
      const fg = isDark ? '#d4d4d4' : '#333';
      const gutterBg = isDark ? '#252526' : '#f5f5f5';
      const gutterFg = isDark ? '#858585' : '#999';
      const border = isDark ? '#3c3c3c' : '#e0e0e0';
      const toolbarBg = isDark ? '#252526' : '#f0f0f0';
      const tabBg = isDark ? '#2d2d2d' : '#e8e8e8';
      const treeBg = isDark ? '#252526' : '#f5f5f5';

      this.container.style.background = bg;
      this.container.style.color = fg;
      this.gutter.style.background = gutterBg;
      this.gutter.style.color = gutterFg;
      this.gutter.style.borderColor = border;
      this.codeWrap.style.background = bg;
      this.textarea.style.caretColor = isDark ? '#fff' : '#000';
      this.toolbar.style.background = toolbarBg;
      this.toolbar.style.borderColor = border;
      this.tabBar.style.background = toolbarBg;
      this.tabBar.style.borderColor = border;
      this.treeContainer.style.background = treeBg;
      this.treeContainer.style.borderColor = border;
      this.findBar.style.background = toolbarBg;
      this.findBar.style.borderColor = border;
      this.replaceBar.style.background = toolbarBg;
      this.replaceBar.style.borderColor = border;
      this.minimapWrap.style.background = isDark ? '#1a1a1a' : '#f0f0f0';
      this.minimapWrap.style.borderColor = border;

      this.findInput.style.background = isDark ? '#3c3c3c' : '#fff';
      this.findInput.style.color = isDark ? '#ddd' : '#333';
      this.findInput.style.borderColor = isDark ? '#555' : '#ccc';
      this.replaceInput.style.background = isDark ? '#3c3c3c' : '#fff';
      this.replaceInput.style.color = isDark ? '#ddd' : '#333';
      this.replaceInput.style.borderColor = isDark ? '#555' : '#ccc';
    }

    _toggleWrap() {
      this.lineWrap = !this.lineWrap;
      this.codePre.style.whiteSpace = this.lineWrap ? 'pre-wrap' : 'pre';
      this.codePre.style.wordWrap = this.lineWrap ? 'break-word' : 'normal';
      this.textarea.style.whiteSpace = this.lineWrap ? 'pre-wrap' : 'pre';
      this.textarea.style.wordWrap = this.lineWrap ? 'break-word' : 'normal';
    }

    _toggleMinimap() {
      this.minimapEnabled = !this.minimapEnabled;
      this.minimapWrap.style.display = this.minimapEnabled ? 'block' : 'none';
      if (this.minimapEnabled) this._updateMinimap();
    }

    _zoom(dir) {
      this.fontSize = Math.max(10, Math.min(40, this.fontSize + dir * 2));
      this.textarea.style.fontSize = this.fontSize + 'px';
      this.codePre.style.fontSize = this.fontSize + 'px';
      this._updateGutter();
      this._updateMinimap();
      this._highlight();
    }

    _pushHistory(content) {
      if (this.historyIndex < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIndex + 1);
      }
      this.history.push(content);
      if (this.history.length > this.maxHistory) this.history.shift();
      this.historyIndex = this.history.length - 1;
    }

    _toggleTreeNode(el) {
      const children = el.nextElementSibling;
      if (children && children.classList.contains('ve-tree-children')) {
        children.style.display = children.style.display === 'none' ? 'block' : 'none';
        el.innerHTML = children.style.display === 'none'
          ? '<span style="color:#d4d4d4;">\u{25B6}</span> workspace'
          : '<span style="color:#d4d4d4;">\u{25BC}</span> workspace';
        return;
      }

      const container = document.createElement('div');
      container.className = 've-tree-children';
      container.style.cssText = 'display:block;';

      const files = [...this.files.keys()];
      if (files.length === 0) {
        const empty = document.createElement('div');
        empty.style.cssText = 'padding:3px 12px 3px 30px;color:#666;font-size:12px;font-style:italic;';
        empty.textContent = '(empty)';
        container.appendChild(empty);
      } else {
        files.forEach(f => {
          const item = document.createElement('div');
          item.className = 've-tree-item';
          item.style.cssText = \`padding:3px 12px 3px 30px;cursor:pointer;color:\${f === this.currentFile ? '#fff' : '#aaa'};font-size:13px;display:flex;align-items:center;gap:6px;background:\${f === this.currentFile ? 'rgba(255,255,255,0.05)' : 'transparent'};\`;
          item.innerHTML = \`<span>\${this._getIcon(f)}</span><span>\${f}</span>\`;
          item.onclick = () => this._switchFile(f);
          item.ondblclick = () => {
            const newName = prompt('Rename:', f);
            if (newName && newName !== f && !this.files.has(newName)) {
              const data = this.files.get(f);
              data.name = newName;
              this.files.delete(f);
              this.files.set(newName, data);
              const tab = this.fileTabs.find(t => t.dataset.file === f);
              if (tab) {
                tab.dataset.file = newName;
                tab.querySelector('span:last-child').textContent = newName;
                tab.querySelector('span:first-child').innerHTML = this._getIcon(newName);
              }
              if (this.currentFile === f) this.currentFile = newName;
              this._switchFile(newName);
              container.innerHTML = '';
              this._toggleTreeNode(el);
            }
          };
          container.appendChild(item);
        });
      }

      el.after(container);
      el.innerHTML = '<span style="color:#d4d4d4;">\u{25BC}</span> workspace';
    }
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { VENGIANCE_CodeEditor };
  } else {
    window.VENGIANCE_CodeEditor = VENGIANCE_CodeEditor;
  }
})();
`;
}

export { generateCodeEditorJS };
export function generateJS() { return generateCodeEditorJS(); }
