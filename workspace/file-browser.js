// File Browser — VENGIANCE Panel
// Auto-generated dual-format: Node.js generateXxxJS + browser IIFE

function generateFileBrowserJS() {
  return `
;(function () {
  'use strict';

  const FILE_TYPES = {
    folder: { icon: '📁', color: '#e6c03a' },
    image: { icon: '🖼️', color: '#6bb8f0', exts: ['.jpg','.jpeg','.png','.gif','.bmp','.webp','.svg','.ico'] },
    video: { icon: '🎬', color: '#c084fc', exts: ['.mp4','.webm','.avi','.mov','.mkv','.flv','.wmv'] },
    audio: { icon: '🎵', color: '#6ee7b7', exts: ['.mp3','.wav','.ogg','.flac','.aac','.m4a','.wma'] },
    code: { icon: '📄', color: '#f59e0b', exts: ['.js','.ts','.py','.java','.cpp','.c','.h','.cs','.rb','.go','.rs','.php','.swift','.kt','.scala','.html','.css','.scss','.json','.xml','.yaml','.toml','.md','.sql','.sh','.bat','.ps1'] },
    model3d: { icon: '🧊', color: '#fb923c', exts: ['.glb','.gltf','.obj','.fbx','.stl','.3ds','.blend','.dae'] },
    archive: { icon: '📦', color: '#f472b6', exts: ['.zip','.tar','.gz','.bz2','.7z','.rar','.xz'] },
    other: { icon: '📄', color: '#94a3b8' }
  }

  function getFileType (name, isDir) {
    if (isDir) return 'folder'
    const ext = name.slice(name.lastIndexOf('.')).toLowerCase()
    for (const [type, info] of Object.entries(FILE_TYPES)) {
      if (type === 'folder') continue
      if (info.exts && info.exts.includes(ext)) return type
    }
    return 'other'
  }

  function formatSize (bytes) {
    if (bytes === 0) return '0 B'
    const k = 1024, sizes = ['B','KB','MB','GB','TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i]
  }

  function formatDate (d) {
    const dt = new Date(d)
    return dt.toLocaleDateString('en-US', { month:'short', day:'numeric', year:'numeric' }) + ' ' +
           dt.toLocaleTimeString('en-US', { hour:'2-digit', minute:'2-digit' })
  }

  function escapeHtml (s) {
    const div = document.createElement('div')
    div.textContent = s
    return div.innerHTML
  }

  function clamp (v, min, max) { return Math.min(max, Math.max(min, v)) }

  const DEFAULT_FAVORITES = [
    { name: 'Desktop', path: '/Desktop' },
    { name: 'Documents', path: '/Documents' },
    { name: 'Downloads', path: '/Downloads' },
    { name: 'Project', path: '/project' }
  ]

  class VNode {
    constructor (name, parent) {
      this.name = name
      this.parent = parent || null
      this.children = null
      this.size = 0
      this.modified = Date.now()
      this.created = Date.now()
      this.isDir = true
      this.isOpen = false
      this.content = null
    }

    get path () {
      const parts = []
      let cur = this
      while (cur) { parts.unshift(cur.name); cur = cur.parent }
      return parts.join('/') || '/'
    }

    get fullPath () { return this.path }

    child (name) {
      if (!this.children) return null
      return this.children.find(c => c.name === name) || null
    }

    ensureChildren () {
      if (!this.children) this.children = []
      return this.children
    }

    addChild (name, isDir) {
      const exist = this.child(name)
      if (exist) return exist
      const node = new VNode(name, this)
      node.isDir = isDir
      node.modified = Date.now()
      node.created = Date.now()
      this.ensureChildren().push(node)
      this.modified = Date.now()
      return node
    }

    removeChild (name) {
      if (!this.children) return false
      const idx = this.children.findIndex(c => c.name === name)
      if (idx === -1) return false
      this.children.splice(idx, 1)
      this.modified = Date.now()
      return true
    }

    rename (newName) {
      this.name = newName
      this.modified = Date.now()
    }

    walk (fn) {
      fn(this)
      if (this.children) this.children.forEach(c => c.walk(fn))
    }

    countItems () {
      if (!this.children) return 0
      return this.children.length
    }

    flatten (depth) {
      depth = depth || 0
      const items = [{ node: this, depth }]
      if (this.isOpen && this.children) {
        this.children.forEach(c => { items.push.apply(items, c.flatten(depth + 1)) })
      }
      return items
    }

    findByPath (p) {
      if (p === '/') return this
      const parts = p.replace(/^\\/+|\\/+$/g, '').split('/').filter(Boolean)
      let cur = this
      for (const part of parts) {
        if (!cur.children) return null
        cur = cur.children.find(c => c.name === part)
        if (!cur) return null
      }
      return cur
    }

    toJSON () {
      return {
        name: this.name,
        isDir: this.isDir,
        size: this.size,
        content: this.isDir ? undefined : this.content,
        modified: this.modified,
        created: this.created,
        children: this.children ? this.children.map(c => c.toJSON()) : null
      }
    }

    static fromJSON (data, parent) {
      const n = new VNode(data.name, parent)
      n.isDir = data.isDir
      n.size = data.size || 0
      n.content = data.content || null
      n.modified = data.modified || Date.now()
      n.created = data.created || Date.now()
      if (data.children) {
        n.children = data.children.map(c => VNode.fromJSON(c, n))
      }
      return n
    }
  }

  function buildSampleTree () {
    const root = new VNode('', null)
    root.name = ''
    const home = root.addChild('Home', true)
    home.addChild('Desktop', true)
    home.addChild('Documents', true)
    home.addChild('Downloads', true)
    home.addChild('Pictures', true).addChild('Screenshots', true)
    home.addChild('Music', true)
    home.addChild('Videos', true)
    const project = root.addChild('project', true)
    project.addChild('src', true).ensureChildren().push(
      Object.assign(new VNode('index.js', project.child('src')), { isDir:false, size:2842, modified:Date.now()-3600000 }),
      Object.assign(new VNode('app.js', project.child('src')), { isDir:false, size:15230, modified:Date.now()-7200000 }),
      Object.assign(new VNode('utils.js', project.child('src')), { isDir:false, size:980, modified:Date.now()-86400000 })
    )
    project.addChild('assets', true).ensureChildren().push(
      Object.assign(new VNode('logo.png', project.child('assets')), { isDir:false, size:45678, modified:Date.now()-172800000 }),
      Object.assign(new VNode('bg.jpg', project.child('assets')), { isDir:false, size:123456, modified:Date.now()-259200000 }),
      Object.assign(new VNode('icon.svg', project.child('assets')), { isDir:false, size:2048, modified:Date.now()-345600000 })
    )
    project.addChild('package.json', false, true)
    project.child('package.json').isDir = false
    project.child('package.json').size = 520
    project.child('package.json').modified = Date.now() - 60000
    project.addChild('README.md', false, true)
    project.child('README.md').isDir = false
    project.child('README.md').size = 3400
    project.child('README.md').modified = Date.now() - 120000

    const docs = root.addChild('Documents', true)
    docs.addChild('Work', true).ensureChildren().push(
      Object.assign(new VNode('report.pdf', docs.child('Work')), { isDir:false, size:284000, modified:Date.now()-43200000 }),
      Object.assign(new VNode('budget.xlsx', docs.child('Work')), { isDir:false, size:92000, modified:Date.now()-86400000 }),
      Object.assign(new VNode('notes.txt', docs.child('Work')), { isDir:false, size:4500, modified:Date.now()-172800000 })
    )
    docs.addChild('Personal', true).ensureChildren().push(
      Object.assign(new VNode('resume.pdf', docs.child('Personal')), { isDir:false, size:180000, modified:Date.now()-259200000 }),
      Object.assign(new VNode('photo.jpg', docs.child('Personal')), { isDir:false, size:3450000, modified:Date.now()-345600000 })
    )
    docs.addChild('budget.xlsx', false, true)
    docs.child('budget.xlsx').isDir = false
    docs.child('budget.xlsx').size = 62000
    docs.child('budget.xlsx').modified = Date.now() - 600000

    const dl = root.addChild('Downloads', true)
    dl.ensureChildren().push(
      Object.assign(new VNode('installer.zip', dl), { isDir:false, size:2450000, modified:Date.now()-1800000 }),
      Object.assign(new VNode('song.mp3', dl), { isDir:false, size:5800000, modified:Date.now()-3600000 }),
      Object.assign(new VNode('video.mp4', dl), { isDir:false, size:32000000, modified:Date.now()-7200000 }),
      Object.assign(new VNode('ebook.pdf', dl), { isDir:false, size:1200000, modified:Date.now()-86400000 }),
      Object.assign(new VNode('model.glb', dl), { isDir:false, size:8900000, modified:Date.now()-43200000 })
    )

    return root
  }

  class VENGIANCE_FileBrowser {
    constructor () {
      this.container = null
      this.root = null
      this.currentNode = null
      this.history = []
      this.historyIdx = -1
      this.favorites = DEFAULT_FAVORITES.map(f => ({ ...f }))
      this.sortField = 'name'
      this.sortAsc = true
      this.viewMode = 'list'
      this.selected = new Map()
      this.clipboard = null
      this.clipboardCut = false
      this.breadcrumbs = []
      this._bound = {}
    }

    init (container) {
      if (!container) throw new Error('VENGIANCE_FileBrowser: container element required')
      this.container = typeof container === 'string' ? document.querySelector(container) : container
      if (!this.container) throw new Error('VENGIANCE_FileBrowser: container not found')

      this.container.style.overflow = 'hidden'
      this.container.style.position = 'relative'
      this._buildLayout()
      this._bindEvents()
      this._setupDragDrop()
      this._navigateTo(this.root)
    }

    _buildLayout () {
      const self = this
      const el = this.container
      el.innerHTML = ''
      el.classList.add('vfb-root')

      const style = document.createElement('style')
      style.textContent = \`
        .vfb-root { display:flex; flex-direction:column; background:#0f1117; color:#c9d1d9; font-family:'Segoe UI',system-ui,sans-serif; font-size:13px; height:100%; width:100%; user-select:none; }
        .vfb-toolbar { display:flex; align-items:center; gap:4px; padding:6px 8px; background:#161b22; border-bottom:1px solid #21262d; flex-shrink:0; flex-wrap:wrap; }
        .vfb-nav-btn { background:none; border:none; color:#8b949e; padding:4px 8px; border-radius:4px; cursor:pointer; font-size:14px; line-height:1; }
        .vfb-nav-btn:hover { background:#21262d; color:#c9d1d9; }
        .vfb-nav-btn:disabled { opacity:0.35; cursor:default; }
        .vfb-addr-bar { display:flex; align-items:center; flex:1; min-width:0; margin:0 4px; padding:4px 8px; background:#0d1117; border:1px solid #30363d; border-radius:6px; gap:4px; }
        .vfb-addr-bar:hover { border-color:#58a6ff; }
        .vfb-breadcrumb { display:flex; align-items:center; gap:2px; overflow:hidden; flex:1; }
        .vfb-breadcrumb-item { padding:2px 6px; border-radius:3px; cursor:pointer; color:#58a6ff; white-space:nowrap; font-size:12px; }
        .vfb-breadcrumb-item:hover { background:#1f2937; text-decoration:underline; }
        .vfb-breadcrumb-sep { color:#484f58; margin:0 2px; font-size:10px; }
        .vfb-view-btns { display:flex; gap:2px; margin-left:auto; }
        .vfb-view-btn { background:none; border:none; color:#8b949e; padding:4px 6px; border-radius:4px; cursor:pointer; font-size:13px; line-height:1; }
        .vfb-view-btn:hover { background:#21262d; color:#c9d1d9; }
        .vfb-view-btn.active { color:#58a6ff; background:#1f2937; }
        .vfb-body { display:flex; flex:1; min-height:0; }
        .vfb-sidebar { width:200px; min-width:150px; background:#0d1117; border-right:1px solid #21262d; display:flex; flex-direction:column; overflow:hidden; }
        .vfb-tree-header { padding:8px 12px; font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px; color:#8b949e; border-bottom:1px solid #21262d; }
        .vfb-tree { flex:1; overflow-y:auto; padding:4px 0; }
        .vfb-tree::-webkit-scrollbar { width:6px; }
        .vfb-tree::-webkit-scrollbar-thumb { background:#30363d; border-radius:3px; }
        .vfb-fav-header { padding:8px 12px; font-size:11px; font-weight:600; text-transform:uppercase; letter-spacing:0.5px; color:#8b949e; border-top:1px solid #21262d; border-bottom:1px solid #21262d; }
        .vfb-fav-list { overflow-y:auto; max-height:140px; padding:4px 0; }
        .vfb-fav-item { display:flex; align-items:center; gap:6px; padding:4px 12px; cursor:pointer; color:#8b949e; font-size:12px; }
        .vfb-fav-item:hover { background:#161b22; color:#c9d1d9; }
        .vfb-fav-icon { font-size:14px; }
        .vfb-tree-item { display:flex; align-items:center; gap:4px; padding:3px 8px; cursor:pointer; white-space:nowrap; font-size:12px; color:#8b949e; border-radius:0; }
        .vfb-tree-item:hover { background:#161b22; color:#c9d1d9; }
        .vfb-tree-item.active { background:#1f2937; color:#c9d1d9; }
        .vfb-tree-arrow { display:inline-block; width:14px; text-align:center; font-size:10px; color:#484f58; flex-shrink:0; transition:transform 0.15s; cursor:pointer; }
        .vfb-tree-arrow.expanded { transform:rotate(90deg); }
        .vfb-tree-arrow.leaf { visibility:hidden; }
        .vfb-tree-icon { font-size:14px; flex-shrink:0; }
        .vfb-tree-name { overflow:hidden; text-overflow:ellipsis; }
        .vfb-tree-indent { flex-shrink:0; }
        .vfb-main { flex:1; display:flex; flex-direction:column; min-width:0; }
        .vfb-status { display:flex; align-items:center; justify-content:space-between; padding:4px 12px; background:#161b22; border-top:1px solid #21262d; font-size:11px; color:#8b949e; flex-shrink:0; }
        .vfb-content { flex:1; overflow:auto; background:#0d1117; }
        .vfb-content::-webkit-scrollbar { width:8px; height:8px; }
        .vfb-content::-webkit-scrollbar-thumb { background:#30363d; border-radius:4px; }
        .vfb-content::-webkit-scrollbar-corner { background:#0d1117; }
        .vfb-list { display:flex; flex-direction:column; width:100%; }
        .vfb-list-header { display:flex; align-items:center; padding:0; border-bottom:1px solid #21262d; background:#161b22; position:sticky; top:0; z-index:2; font-size:11px; text-transform:uppercase; letter-spacing:0.5px; color:#8b949e; font-weight:600; }
        .vfb-list-header-cell { display:flex; align-items:center; gap:4px; padding:8px 12px; cursor:pointer; white-space:nowrap; }
        .vfb-list-header-cell:hover { color:#c9d1d9; }
        .vfb-list-header-cell .sort-ind { font-size:10px; margin-left:2px; }
        .vfb-col-icon { width:32px; flex-shrink:0; justify-content:center; }
        .vfb-col-name { flex:1; min-width:120px; }
        .vfb-col-size { width:100px; flex-shrink:0; justify-content:flex-end; }
        .vfb-col-date { width:170px; flex-shrink:0; }
        .vfb-col-type { width:100px; flex-shrink:0; }
        .vfb-row { display:flex; align-items:center; padding:0; border-bottom:1px solid #161b22; cursor:pointer; transition:background 0.1s; }
        .vfb-row:hover { background:#161b22; }
        .vfb-row.selected { background:#1f2937; }
        .vfb-row .vfb-cell { padding:6px 12px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:flex; align-items:center; gap:6px; }
        .vfb-grid { display:grid; grid-template-columns:repeat(auto-fill,minmax(140px,1fr)); gap:8px; padding:12px; }
        .vfb-grid-item { display:flex; flex-direction:column; align-items:center; padding:12px 8px; border-radius:8px; cursor:pointer; background:#161b22; border:1px solid transparent; transition:all 0.15s; text-align:center; }
        .vfb-grid-item:hover { background:#1c2333; border-color:#30363d; }
        .vfb-grid-item.selected { background:#1f2937; border-color:#58a6ff; }
        .vfb-grid-thumb { width:64px; height:64px; display:flex; align-items:center; justify-content:center; font-size:32px; margin-bottom:6px; border-radius:4px; overflow:hidden; }
        .vfb-grid-thumb img { width:100%; height:100%; object-fit:cover; }
        .vfb-grid-name { font-size:11px; color:#c9d1d9; overflow:hidden; text-overflow:ellipsis; max-width:100%; word-break:break-all; line-height:1.3; }
        .vfb-grid-size { font-size:10px; color:#8b949e; margin-top:2px; }
        .vfb-icons { display:flex; flex-wrap:wrap; gap:4px; padding:8px; align-content:flex-start; }
        .vfb-icon-item { display:flex; flex-direction:column; align-items:center; width:80px; padding:8px 4px; border-radius:6px; cursor:pointer; text-align:center; transition:background 0.1s; }
        .vfb-icon-item:hover { background:#161b22; }
        .vfb-icon-item.selected { background:#1f2937; }
        .vfb-icon-thumb { width:40px; height:40px; display:flex; align-items:center; justify-content:center; font-size:24px; margin-bottom:4px; }
        .vfb-icon-thumb img { width:100%; height:100%; object-fit:cover; border-radius:3px; }
        .vfb-icon-name { font-size:10px; color:#c9d1d9; overflow:hidden; text-overflow:ellipsis; max-width:100%; word-break:break-all; line-height:1.2; }
        .vfb-cell-icon { font-size:16px; flex-shrink:0; width:20px; text-align:center; }
        .vfb-context-menu { position:fixed; z-index:9999; background:#161b22; border:1px solid #30363d; border-radius:8px; padding:4px 0; min-width:180px; box-shadow:0 8px 24px rgba(0,0,0,0.6); }
        .vfb-cm-item { display:flex; align-items:center; gap:10px; padding:6px 16px; cursor:pointer; color:#c9d1d9; font-size:12px; }
        .vfb-cm-item:hover { background:#1f2937; }
        .vfb-cm-item.danger { color:#f85149; }
        .vfb-cm-sep { height:1px; background:#21262d; margin:4px 8px; }
        .vfb-cm-icon { width:16px; text-align:center; font-size:13px; }
        .vfb-dialog-overlay { position:fixed; inset:0; background:rgba(0,0,0,0.6); z-index:9998; display:flex; align-items:center; justify-content:center; }
        .vfb-dialog { background:#161b22; border:1px solid #30363d; border-radius:12px; padding:20px; min-width:320px; box-shadow:0 16px 48px rgba(0,0,0,0.5); }
        .vfb-dialog-title { font-size:15px; font-weight:600; margin-bottom:12px; }
        .vfb-dialog-input { width:100%; padding:8px 12px; background:#0d1117; border:1px solid #30363d; border-radius:6px; color:#c9d1d9; font-size:13px; outline:none; box-sizing:border-box; }
        .vfb-dialog-input:focus { border-color:#58a6ff; }
        .vfb-dialog-btns { display:flex; justify-content:flex-end; gap:8px; margin-top:16px; }
        .vfb-dialog-btn { padding:6px 16px; border-radius:6px; border:none; cursor:pointer; font-size:12px; font-weight:500; }
        .vfb-dialog-btn.primary { background:#238636; color:#fff; }
        .vfb-dialog-btn.primary:hover { background:#2ea043; }
        .vfb-dialog-btn.secondary { background:#21262d; color:#c9d1d9; }
        .vfb-dialog-btn.secondary:hover { background:#30363d; }
        .vfb-dialog-btn.danger { background:#da3633; color:#fff; }
        .vfb-dialog-btn.danger:hover { background:#f85149; }
        .vfb-drop-indicator { position:absolute; pointer-events:none; border:2px dashed #58a6ff; border-radius:4px; z-index:100; display:none; }
        .vfb-drop-active { background:rgba(88,166,255,0.08); }
        .vfb-thumb-img { max-width:100%; max-height:100%; object-fit:contain; }
      \`
      el.appendChild(style)

      this._toolbar = el.appendChild(document.createElement('div'))
      this._toolbar.className = 'vfb-toolbar'

      this.btnBack = this._toolbar.appendChild(this._makeBtn('◀', 'Back', 'vfb-nav-btn'))
      this.btnForward = this._toolbar.appendChild(this._makeBtn('▶', 'Forward', 'vfb-nav-btn'))
      this.btnUp = this._toolbar.appendChild(this._makeBtn('⬆', 'Up', 'vfb-nav-btn'))
      this.btnRefresh = this._toolbar.appendChild(this._makeBtn('⟳', 'Refresh', 'vfb-nav-btn'))
      this.btnHome = this._toolbar.appendChild(this._makeBtn('🏠', 'Home', 'vfb-nav-btn'))

      this._addrBar = this._toolbar.appendChild(document.createElement('div'))
      this._addrBar.className = 'vfb-addr-bar'
      this._breadcrumbEl = this._addrBar.appendChild(document.createElement('div'))
      this._breadcrumbEl.className = 'vfb-breadcrumb'

      this._viewBtns = this._toolbar.appendChild(document.createElement('div'))
      this._viewBtns.className = 'vfb-view-btns'
      const views = [
        { mode:'list', label:'☰' },
        { mode:'grid', label:'⊞' },
        { mode:'icons', label:'⊟' }
      ]
      this._viewBtnEls = {}
      views.forEach(v => {
        const b = this._viewBtns.appendChild(this._makeBtn(v.label, v.mode, 'vfb-view-btn'))
        b.dataset.mode = v.mode
        this._viewBtnEls[v.mode] = b
      })

      const body = el.appendChild(document.createElement('div'))
      body.className = 'vfb-body'

      this._sidebar = body.appendChild(document.createElement('div'))
      this._sidebar.className = 'vfb-sidebar'
      this._sidebar.appendChild(this._makeHeader('Explorer', 'vfb-tree-header'))
      this._treeEl = this._sidebar.appendChild(document.createElement('div'))
      this._treeEl.className = 'vfb-tree'
      this._sidebar.appendChild(this._makeHeader('Favorites', 'vfb-fav-header'))
      this._favEl = this._sidebar.appendChild(document.createElement('div'))
      this._favEl.className = 'vfb-fav-list'

      const mainArea = body.appendChild(document.createElement('div'))
      mainArea.className = 'vfb-main'

      this._contentEl = mainArea.appendChild(document.createElement('div'))
      this._contentEl.className = 'vfb-content'

      this._statusEl = mainArea.appendChild(document.createElement('div'))
      this._statusEl.className = 'vfb-status'
      this._statusLeft = this._statusEl.appendChild(document.createElement('span'))
      this._statusRight = this._statusEl.appendChild(document.createElement('span'))

      this._dropIndicator = el.appendChild(document.createElement('div'))
      this._dropIndicator.className = 'vfb-drop-indicator'

      this._renderFavorites()
    }

    _makeBtn (label, title, cls) {
      const b = document.createElement('button')
      b.className = cls
      b.innerHTML = label
      b.title = title
      return b
    }

    _makeHeader (text, cls) {
      const h = document.createElement('div')
      h.className = cls
      h.textContent = text
      return h
    }

    _bindEvents () {
      const self = this
      this.btnBack.addEventListener('click', () => this._goBack())
      this.btnForward.addEventListener('click', () => this._goForward())
      this.btnUp.addEventListener('click', () => this._goUp())
      this.btnRefresh.addEventListener('click', () => this._refresh())
      this.btnHome.addEventListener('click', () => this._navigateTo(this.root))

      Object.values(this._viewBtnEls).forEach(b => {
        b.addEventListener('click', () => {
          this.viewMode = b.dataset.mode
          this._updateViewBtns()
          this._renderContent()
        })
      })

      this._contentEl.addEventListener('dblclick', e => {
        const row = e.target.closest('[data-path]')
        if (!row) return
        const node = this._findNodeByPath(row.dataset.path)
        if (!node) return
        if (node.isDir) { this._navigateTo(node); return }
        this._openFile(node)
      })

      this._contentEl.addEventListener('click', e => {
        if (e.ctrlKey || e.metaKey) return
        if (!e.target.closest('[data-path]')) {
          this.selected.clear()
          this._renderContent()
          this._updateStatus()
        }
      })

      this._contentEl.addEventListener('contextmenu', e => {
        e.preventDefault()
        const row = e.target.closest('[data-path]')
        let nodes = []
        if (row && row.dataset.path) {
          const node = this._findNodeByPath(row.dataset.path)
          if (node) {
            if (!this.selected.has(node.fullPath)) {
              this.selected.clear()
              this.selected.set(node.fullPath, node)
            }
            nodes = Array.from(this.selected.values())
          }
        } else {
          this.selected.clear()
        }
        this._renderContent()
        this._updateStatus()
        this._showContextMenu(e.clientX, e.clientY, nodes)
      })

      document.addEventListener('click', e => {
        if (!e.target.closest('.vfb-context-menu') && !e.target.closest('[data-context]')) {
          this._hideContextMenu()
        }
      })

      document.addEventListener('keydown', e => {
        if (e.key === 'Escape') this._hideContextMenu()
        if (e.key === 'F5') { e.preventDefault(); this._refresh() }
        if ((e.ctrlKey || e.metaKey) && e.key === 'c') { this._copySelected(); e.preventDefault() }
        if ((e.ctrlKey || e.metaKey) && e.key === 'x') { this._cutSelected(); e.preventDefault() }
        if ((e.ctrlKey || e.metaKey) && e.key === 'v') { this._paste(); e.preventDefault() }
        if ((e.ctrlKey || e.metaKey) && e.key === 'a') { this._selectAll(); e.preventDefault() }
      })

      this.btnBack.disabled = true
      this.btnForward.disabled = true
    }

    _setupDragDrop () {
      const self = this
      this._contentEl.addEventListener('dragover', e => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; this._contentEl.classList.add('vfb-drop-active') })
      this._contentEl.addEventListener('dragleave', e => { this._contentEl.classList.remove('vfb-drop-active') })
      this._contentEl.addEventListener('drop', e => {
        e.preventDefault()
        this._contentEl.classList.remove('vfb-drop-active')
        const files = e.dataTransfer.files
        if (!files || files.length === 0) return
        for (const file of files) {
          const node = this.currentNode.addChild(file.name, false)
          node.size = file.size || 0
          node.modified = Date.now()
        }
        this._renderContent()
        this._renderTree()
        this._updateStatus()
      })
    }

    _updateViewBtns () {
      Object.entries(this._viewBtnEls).forEach(([mode, el]) => {
        el.classList.toggle('active', mode === this.viewMode)
      })
    }

    _navigateTo (node) {
      if (!node) return
      if (this.historyIdx < this.history.length - 1) {
        this.history = this.history.slice(0, this.historyIdx + 1)
      }
      this.history.push(node)
      this.historyIdx = this.history.length - 1
      this.currentNode = node
      this.selected.clear()
      this._renderAll()
    }

    _goBack () {
      if (this.historyIdx <= 0) return
      this.historyIdx--
      this.currentNode = this.history[this.historyIdx]
      this.selected.clear()
      this._renderAll()
      this._updateNavBtns()
    }

    _goForward () {
      if (this.historyIdx >= this.history.length - 1) return
      this.historyIdx++
      this.currentNode = this.history[this.historyIdx]
      this.selected.clear()
      this._renderAll()
      this._updateNavBtns()
    }

    _goUp () {
      if (this.currentNode.parent) this._navigateTo(this.currentNode.parent)
    }

    _refresh () { this._renderAll() }

    _updateNavBtns () {
      this.btnBack.disabled = this.historyIdx <= 0
      this.btnForward.disabled = this.historyIdx >= this.history.length - 1
    }

    _renderAll () {
      this._updateNavBtns()
      this._renderBreadcrumbs()
      this._renderTree()
      this._renderContent()
      this._renderFavorites()
      this._updateStatus()
    }

    _renderBreadcrumbs () {
      this._breadcrumbEl.innerHTML = ''
      const parts = this.currentNode.path.split('/').filter(Boolean)
      let cur = this.root
      const crumbs = [{ node: cur, name: 'Root' }]
      for (const p of parts) {
        if (cur) cur = cur.child(p)
        if (cur) crumbs.push({ node: cur, name: cur.name })
      }
      crumbs.forEach((c, i) => {
        const sep = this._breadcrumbEl.appendChild(document.createElement('span'))
        sep.className = 'vfb-breadcrumb-sep'
        sep.textContent = i === 0 ? '' : '›'
        const item = this._breadcrumbEl.appendChild(document.createElement('span'))
        item.className = 'vfb-breadcrumb-item'
        item.textContent = i === 0 ? '~' : c.name
        item.addEventListener('click', () => this._navigateTo(c.node))
      })
    }

    _renderTree () {
      this._treeEl.innerHTML = ''
      const flat = this.root.flatten()
      flat.forEach(({ node, depth }) => {
        if (node === this.root) return
        const row = this._treeEl.appendChild(document.createElement('div'))
        row.className = 'vfb-tree-item' + (node === this.currentNode ? ' active' : '')
        row.dataset.path = node.fullPath

        const indent = row.appendChild(document.createElement('span'))
        indent.className = 'vfb-tree-indent'
        indent.style.width = (depth - 1) * 16 + 'px'
        if (depth === 0) indent.style.display = 'none'

        const arrow = row.appendChild(document.createElement('span'))
        arrow.className = 'vfb-tree-arrow' + (node.isDir ? '' : ' leaf')
        if (node.isDir) {
          arrow.textContent = '▶'
          if (node.isOpen) arrow.classList.add('expanded')
        }

        const icon = row.appendChild(document.createElement('span'))
        icon.className = 'vfb-tree-icon'
        icon.textContent = node.isDir ? (node.isOpen ? '📂' : '📁') : FILE_TYPES[getFileType(node.name, false)].icon

        const name = row.appendChild(document.createElement('span'))
        name.className = 'vfb-tree-name'
        name.textContent = node.name

        if (node.isDir) {
          row.addEventListener('click', e => {
            if (e.target === arrow || arrow.contains(e.target)) {
              node.isOpen = !node.isOpen
              this._renderTree()
              return
            }
            this._navigateTo(node)
          })
        } else {
          row.addEventListener('click', () => { this._navigateTo(node.parent); this._selectNode(node) })
        }
      })
    }

    _renderContent () {
      const el = this._contentEl
      el.innerHTML = ''
      this._updateViewBtns()

      let items = this.currentNode.children || []
      items = items.slice()
      this._sortItems(items)

      if (items.length === 0) {
        el.innerHTML = '<div style="display:flex;align-items:center;justify-content:center;height:100%;color:#484f58;font-size:14px;">Empty folder</div>'
        return
      }

      if (this.viewMode === 'list') {
        this._renderListView(el, items)
      } else if (this.viewMode === 'grid') {
        this._renderGridView(el, items)
      } else {
        this._renderIconsView(el, items)
      }
    }

    _renderListView (el, items) {
      const table = el.appendChild(document.createElement('div'))
      table.className = 'vfb-list'

      const header = table.appendChild(document.createElement('div'))
      header.className = 'vfb-list-header'
      const cols = [
        { field:'', cls:'vfb-col-icon vfb-list-header-cell', label:'' },
        { field:'name', cls:'vfb-col-name vfb-list-header-cell', label:'Name' },
        { field:'size', cls:'vfb-col-size vfb-list-header-cell', label:'Size' },
        { field:'modified', cls:'vfb-col-date vfb-list-header-cell', label:'Date modified' },
        { field:'type', cls:'vfb-col-type vfb-list-header-cell', label:'Type' }
      ]
      cols.forEach(c => {
        const cell = header.appendChild(document.createElement('div'))
        cell.className = c.cls
        if (c.field) {
          cell.textContent = c.label
          if (this.sortField === c.field) {
            const ind = cell.appendChild(document.createElement('span'))
            ind.className = 'sort-ind'
            ind.textContent = this.sortAsc ? ' ▲' : ' ▼'
          }
          cell.addEventListener('click', () => {
            if (this.sortField === c.field) this.sortAsc = !this.sortAsc
            else { this.sortField = c.field; this.sortAsc = c.field === 'modified' ? false : true }
            this._renderContent()
          })
        }
      })

      items.forEach(item => {
        const row = table.appendChild(document.createElement('div'))
        row.className = 'vfb-row' + (this.selected.has(item.fullPath) ? ' selected' : '')
        row.dataset.path = item.fullPath
        row.addEventListener('click', e => {
          if (e.ctrlKey || e.metaKey) {
            if (this.selected.has(item.fullPath)) this.selected.delete(item.fullPath)
            else this.selected.set(item.fullPath, item)
          } else {
            this.selected.clear()
            this.selected.set(item.fullPath, item)
          }
          this._renderContent()
          this._updateStatus()
        })

        const type = getFileType(item.name, item.isDir)
        const ti = FILE_TYPES[type]

        const cells = [
          { cls:'vfb-col-icon vfb-cell', html:item.isDir ? '<span class="vfb-cell-icon">📁</span>' : '<span class="vfb-cell-icon" style="color:'+ti.color+'">'+ti.icon+'</span>' },
          { cls:'vfb-col-name vfb-cell', text:item.name },
          { cls:'vfb-col-size vfb-cell', text:item.isDir ? '—' : formatSize(item.size), style:'justify-content:flex-end' },
          { cls:'vfb-col-date vfb-cell', text:formatDate(item.modified) },
          { cls:'vfb-col-type vfb-cell', text:item.isDir ? 'Folder' : type.charAt(0).toUpperCase()+type.slice(1) }
        ]
        cells.forEach((c, i) => {
          const cell = row.appendChild(document.createElement('div'))
          cell.className = c.cls
          if (c.html) cell.innerHTML = c.html
          if (c.text) cell.textContent = c.text
          if (c.style) cell.style.cssText = c.style
        })
      })
    }

    _renderGridView (el, items) {
      const grid = el.appendChild(document.createElement('div'))
      grid.className = 'vfb-grid'

      items.forEach(item => {
        const card = grid.appendChild(document.createElement('div'))
        card.className = 'vfb-grid-item' + (this.selected.has(item.fullPath) ? ' selected' : '')
        card.dataset.path = item.fullPath
        card.addEventListener('click', e => {
          if (e.ctrlKey || e.metaKey) {
            if (this.selected.has(item.fullPath)) this.selected.delete(item.fullPath)
            else this.selected.set(item.fullPath, item)
          } else {
            this.selected.clear()
            this.selected.set(item.fullPath, item)
          }
          this._renderContent()
          this._updateStatus()
        })

        const thumb = card.appendChild(document.createElement('div'))
        thumb.className = 'vfb-grid-thumb'
        const type = getFileType(item.name, item.isDir)
        if (!item.isDir && type === 'image') {
          const img = new Image()
          img.onload = () => { thumb.innerHTML = ''; thumb.appendChild(img) }
          img.onerror = () => { thumb.textContent = FILE_TYPES[type].icon }
          img.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#1f2937" rx="4"/><text x="32" y="40" text-anchor="middle" font-size="28">' + FILE_TYPES[type].icon + '</text></svg>')
        } else {
          const ti = FILE_TYPES[type]
          thumb.innerHTML = '<span style="font-size:28px;color:' + ti.color + '">' + ti.icon + '</span>'
        }

        const name = card.appendChild(document.createElement('div'))
        name.className = 'vfb-grid-name'
        name.textContent = item.name

        const size = card.appendChild(document.createElement('div'))
        size.className = 'vfb-grid-size'
        size.textContent = item.isDir ? 'Folder' : formatSize(item.size)
      })
    }

    _renderIconsView (el, items) {
      const icons = el.appendChild(document.createElement('div'))
      icons.className = 'vfb-icons'

      items.forEach(item => {
        const card = icons.appendChild(document.createElement('div'))
        card.className = 'vfb-icon-item' + (this.selected.has(item.fullPath) ? ' selected' : '')
        card.dataset.path = item.fullPath
        card.addEventListener('click', e => {
          if (e.ctrlKey || e.metaKey) {
            if (this.selected.has(item.fullPath)) this.selected.delete(item.fullPath)
            else this.selected.set(item.fullPath, item)
          } else {
            this.selected.clear()
            this.selected.set(item.fullPath, item)
          }
          this._renderContent()
          this._updateStatus()
        })

        const thumb = card.appendChild(document.createElement('div'))
        thumb.className = 'vfb-icon-thumb'
        const type = getFileType(item.name, item.isDir)
        const ti = FILE_TYPES[type]
        thumb.innerHTML = item.isDir ? '📁' : '<span style="color:'+ti.color+'">'+ti.icon+'</span>'

        const name = card.appendChild(document.createElement('div'))
        name.className = 'vfb-icon-name'
        name.textContent = item.name
      })
    }

    _sortItems (items) {
      const field = this.sortField
      const asc = this.sortAsc
      items.sort((a, b) => {
        if (a.isDir !== b.isDir) return a.isDir ? -1 : 1
        let cmp = 0
        if (field === 'name') cmp = a.name.localeCompare(b.name)
        else if (field === 'size') cmp = a.size - b.size
        else if (field === 'modified') cmp = a.modified - b.modified
        else if (field === 'type') {
          const ta = getFileType(a.name, a.isDir)
          const tb = getFileType(b.name, b.isDir)
          cmp = ta.localeCompare(tb)
        }
        return asc ? cmp : -cmp
      })
    }

    _renderFavorites () {
      this._favEl.innerHTML = ''
      this.favorites.forEach(fav => {
        const item = this._favEl.appendChild(document.createElement('div'))
        item.className = 'vfb-fav-item'
        item.innerHTML = '<span class="vfb-fav-icon">📌</span>' + escapeHtml(fav.name)
        item.addEventListener('click', () => {
          const node = this.root.findByPath(fav.path)
          if (node) this._navigateTo(node)
        })
      })
    }

    _updateStatus () {
      const total = (this.currentNode.children || []).length
      const sel = this.selected.size
      let left = total + ' item' + (total !== 1 ? 's' : '')
      if (sel > 0) left += ' (' + sel + ' selected)'
      this._statusLeft.textContent = left
      this._statusRight.textContent = 'Path: ' + this.currentNode.path || '/'
    }

    _selectNode (node) {
      this.selected.clear()
      if (node) this.selected.set(node.fullPath, node)
      this._renderContent()
      this._updateStatus()
    }

    _selectAll () {
      const items = this.currentNode.children || []
      items.forEach(item => this.selected.set(item.fullPath, item))
      this._renderContent()
      this._updateStatus()
    }

    _copySelected () {
      if (this.selected.size === 0) return
      this.clipboard = new Map(this.selected)
      this.clipboardCut = false
    }

    _cutSelected () {
      if (this.selected.size === 0) return
      this.clipboard = new Map(this.selected)
      this.clipboardCut = true
    }

    _paste () {
      if (!this.clipboard || this.clipboard.size === 0) return
      const target = this.currentNode
      this.clipboard.forEach((node) => {
        const copy = target.addChild(node.name, node.isDir)
        if (!node.isDir) {
          copy.size = node.size
        }
        copy.modified = Date.now()
      })
      if (this.clipboardCut) {
        this.clipboard.forEach((node) => {
          if (node.parent) node.parent.removeChild(node.name)
        })
        this.clipboardCut = false
      }
      this.clipboard = null
      this._renderAll()
    }

    _showContextMenu (x, y, nodes) {
      this._hideContextMenu()
      const menu = document.createElement('div')
      menu.className = 'vfb-context-menu'
      menu.style.left = x + 'px'
      menu.style.top = y + 'px'

      const items = []
      const single = nodes.length === 1 ? nodes[0] : null

      if (single) {
        items.push({ label:'Open', icon:'▶', fn:() => single.isDir ? this._navigateTo(single) : this._openFile(single) })
        items.push({ label:'Open With...', icon:'⚙', fn:() => this._openFile(single) })
        items.push({ sep:true })
        items.push({ label:'Copy', icon:'📋', fn:() => { this.selected.set(single.fullPath, single); this._copySelected() } })
        items.push({ label:'Cut', icon:'✂', fn:() => { this.selected.set(single.fullPath, single); this._cutSelected() } })
      } else if (nodes.length > 1) {
        items.push({ label:'Copy ' + nodes.length + ' items', icon:'📋', fn:() => this._copySelected() })
        items.push({ label:'Cut ' + nodes.length + ' items', icon:'✂', fn:() => this._cutSelected() })
      }

      if (single) {
        items.push({ sep:true })
        items.push({ label:'Rename', icon:'✏', fn:() => this._promptRename(single) })
        items.push({ label:'Delete', icon:'🗑', cls:'danger', fn:() => this._promptDelete(nodes) })
      } else if (nodes.length > 1) {
        items.push({ sep:true })
        items.push({ label:'Delete ' + nodes.length + ' items', icon:'🗑', cls:'danger', fn:() => this._promptDelete(nodes) })
      }

      items.push({ sep:true })
      items.push({ label:'New Folder', icon:'📁', fn:() => this._promptNewFolder() })
      items.push({ label:'Paste', icon:'📋', fn:() => this._paste(), disabled:!this.clipboard })

      items.forEach(it => {
        if (it.sep) {
          menu.appendChild(document.createElement('div')).className = 'vfb-cm-sep'
          return
        }
        const item = menu.appendChild(document.createElement('div'))
        item.className = 'vfb-cm-item' + (it.cls ? ' ' + it.cls : '') + (it.disabled ? ' disabled' : '')
        item.innerHTML = '<span class="vfb-cm-icon">' + it.icon + '</span>' + it.label
        if (!it.disabled) {
          item.addEventListener('click', e => { e.stopPropagation(); this._hideContextMenu(); it.fn() })
        }
      })

      document.body.appendChild(menu)

      const rect = menu.getBoundingClientRect()
      if (rect.right > window.innerWidth) menu.style.left = (window.innerWidth - rect.width - 8) + 'px'
      if (rect.bottom > window.innerHeight) menu.style.top = (window.innerHeight - rect.height - 8) + 'px'

      this._contextMenu = menu
    }

    _hideContextMenu () {
      if (this._contextMenu) { this._contextMenu.remove(); this._contextMenu = null }
    }

    _promptNewFolder () {
      this._dialog('New Folder', 'Enter folder name:', 'New Folder', name => {
        if (!name) return
        const node = this.currentNode.addChild(name, true)
        node.modified = Date.now()
        this._renderAll()
      })
    }

    _promptRename (node) {
      this._dialog('Rename', 'Enter new name:', node.name, name => {
        if (!name || name === node.name) return
        if (node.parent) {
          node.rename(name)
          this._renderAll()
        }
      })
    }

    _promptDelete (nodes) {
      const msg = nodes.length === 1 ? 'Delete "' + nodes[0].name + '"? This cannot be undone.' : 'Delete ' + nodes.length + ' items? This cannot be undone.'
      this._dialog('Delete', msg, null, ok => {
        if (!ok) return
        nodes.forEach(node => {
          if (node.parent) node.parent.removeChild(node.name)
        })
        this.selected.clear()
        this._renderAll()
      }, true)
    }

    _dialog (title, msg, defaultValue, callback, isConfirm) {
      const overlay = document.createElement('div')
      overlay.className = 'vfb-dialog-overlay'
      const box = overlay.appendChild(document.createElement('div'))
      box.className = 'vfb-dialog'
      box.innerHTML = '<div class="vfb-dialog-title">' + escapeHtml(title) + '</div>'

      if (isConfirm) {
        box.innerHTML += '<div style="margin-bottom:12px;color:#8b949e;font-size:13px;">' + escapeHtml(msg) + '</div>'
        const btns = box.appendChild(document.createElement('div'))
        btns.className = 'vfb-dialog-btns'
        const cancel = btns.appendChild(document.createElement('button'))
        cancel.className = 'vfb-dialog-btn secondary'
        cancel.textContent = 'Cancel'
        cancel.addEventListener('click', () => { overlay.remove(); callback(false) })
        const confirm = btns.appendChild(document.createElement('button'))
        confirm.className = 'vfb-dialog-btn danger'
        confirm.textContent = 'Delete'
        confirm.addEventListener('click', () => { overlay.remove(); callback(true) })
      } else {
        if (msg) {
          box.innerHTML += '<div style="margin-bottom:8px;color:#8b949e;font-size:12px;">' + escapeHtml(msg) + '</div>'
        }
        const input = box.appendChild(document.createElement('input'))
        input.className = 'vfb-dialog-input'
        input.type = 'text'
        input.value = defaultValue || ''
        input.select()
        const btns = box.appendChild(document.createElement('div'))
        btns.className = 'vfb-dialog-btns'
        const cancel = btns.appendChild(document.createElement('button'))
        cancel.className = 'vfb-dialog-btn secondary'
        cancel.textContent = 'Cancel'
        cancel.addEventListener('click', () => overlay.remove())
        const ok = btns.appendChild(document.createElement('button'))
        ok.className = 'vfb-dialog-btn primary'
        ok.textContent = 'OK'
        ok.addEventListener('click', () => { overlay.remove(); callback(input.value) })
        input.addEventListener('keydown', e => { if (e.key === 'Enter') ok.click(); if (e.key === 'Escape') cancel.click() })
        setTimeout(() => input.focus(), 50)
      }

      overlay.addEventListener('click', e => { if (e.target === overlay) overlay.remove() })
      document.body.appendChild(overlay)
    }

    _openFile (node) {
      const type = getFileType(node.name, node.isDir)
      const ext = node.name.slice(node.name.lastIndexOf('.')).toLowerCase()
      this.container.dispatchEvent(new CustomEvent('vengiance-file-open', {
        detail: {
          name: node.name,
          path: node.fullPath,
          size: node.size,
          modified: node.modified,
          type: type,
          extension: ext
        },
        bubbles: true
      }))
    }

    _findNodeByPath (p) {
      return this.root.findByPath(p)
    }

    _findNodesByPaths (paths) {
      return paths.map(p => this._findNodeByPath(p)).filter(Boolean)
    }

    navigateTo (path) {
      const node = this.root.findByPath(path)
      if (node) this._navigateTo(node)
    }

    addFavorite (name, path) {
      this.favorites.push({ name, path })
      this._renderFavorites()
    }

    refreshTree () {
      this._renderAll()
    }

    getCurrentPath () { return this.currentNode.path }
    getCurrentNode () { return this.currentNode }
    getSelected () { return Array.from(this.selected.values()) }

    exportJSON () {
      return JSON.stringify(this.root.toJSON(), null, 2)
    }

    importJSON (json) {
      try {
        const data = typeof json === 'string' ? JSON.parse(json) : json
        this.root = VNode.fromJSON(data, null)
        this.currentNode = this.root
        this.history = [this.root]
        this.historyIdx = 0
        this.selected.clear()
        this._renderAll()
      } catch (e) {
        console.error('VENGIANCE_FileBrowser: import failed', e)
      }
    }
  }

  window.VENGIANCE_FileBrowser = VENGIANCE_FileBrowser
})()
`;
}

export { generateFileBrowserJS };
export function generateJS() { return generateFileBrowserJS(); }
