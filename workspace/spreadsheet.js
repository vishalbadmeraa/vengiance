// spreadsheet.js — VENGIANCE Spreadsheet / Data Viewer Panel
// Tabular geometry inspector with virtual scrolling, sorting, filtering, selection
// Displays Vertices, Edges, Faces, Object Data, Attributes from scene objects

function generateSpreadsheetJS() {
  return `
(function() {
  'use strict';

  var CSS = \`
  .ss-panel{display:flex;flex-direction:column;height:100%;background:#0e0e16;color:#ccc;font-family:'Cascadia Code','Fira Code','Consolas',monospace;font-size:11px;overflow:hidden;user-select:none}
  .ss-toolbar{display:flex;align-items:center;gap:6px;padding:4px 8px;border-bottom:1px solid #1e1e2a;background:#12121c;flex-shrink:0;flex-wrap:wrap}
  .ss-toolbar .ss-label{color:#888;font-size:10px;text-transform:uppercase;letter-spacing:.5px}
  .ss-obj-select{background:#0d0d14;border:1px solid #222;color:#ccc;border-radius:3px;padding:2px 6px;font-size:11px;font-family:inherit;outline:none;cursor:pointer}
  .ss-obj-select:focus{border-color:#66ccff}
  .ss-obj-select option{background:#12121c;color:#ccc}
  .ss-mode-tabs{display:flex;gap:2px;margin-left:8px}
  .ss-mode-tab{padding:2px 10px;border-radius:3px;border:1px solid #2a2a3a;background:#16161f;color:#888;font-size:10px;cursor:pointer;transition:all .12s;text-transform:uppercase;letter-spacing:.3px}
  .ss-mode-tab:hover{border-color:#555;color:#bbb}
  .ss-mode-tab.active{background:#1a2a3a;border-color:#66ccff;color:#66ccff}
  .ss-toolbar-sep{width:1px;height:18px;background:#2a2a3a;margin:0 4px}
  .ss-toolbar-spacer{flex:1}
  .ss-search{padding:3px 8px;background:#0d0d14;border:1px solid #222;color:#ccc;border-radius:3px;font-size:11px;font-family:inherit;outline:none;width:140px;transition:border-color .12s}
  .ss-search:focus{border-color:#66ccff}
  .ss-btn{padding:2px 10px;border:1px solid #2a2a3a;background:#16161f;color:#aaa;border-radius:3px;cursor:pointer;font-size:10px;transition:all .12s;white-space:nowrap;display:flex;align-items:center;gap:4px}
  .ss-btn:hover{background:#222233;color:#ddd;border-color:#444}
  .ss-btn svg{width:12px;height:12px;fill:currentColor}
  .ss-body{flex:1;display:flex;flex-direction:column;overflow:hidden;position:relative}
  .ss-table-wrap{flex:1;overflow:hidden;position:relative}
  .ss-table{width:100%;border-collapse:collapse;table-layout:fixed}
  .ss-thead{position:sticky;top:0;z-index:10}
  .ss-thead th{background:#16161f;border-bottom:1px solid #2a2a3a;border-right:1px solid #1e1e2a;padding:4px 6px;font-size:10px;font-weight:600;color:#888;text-align:left;white-space:nowrap;cursor:pointer;position:relative;transition:background .12s;text-transform:uppercase;letter-spacing:.3px}
  .ss-thead th:hover{background:#1e1e2e;color:#ccc}
  .ss-thead th .ss-sort-icon{display:inline-block;width:14px;text-align:center;color:#555;font-size:9px;margin-left:2px}
  .ss-thead th .ss-sort-icon.active{color:#66ccff}
  .ss-thead th .ss-col-vis-toggle{display:none;position:absolute;right:2px;top:2px;width:14px;height:14px;border-radius:2px;background:#2a2a3a;color:#888;border:none;cursor:pointer;font-size:8px;line-height:14px;text-align:center;padding:0}
  .ss-thead th:hover .ss-col-vis-toggle{display:block}
  .ss-thead th .ss-col-vis-toggle:hover{background:#444;color:#fff}
  .ss-col-hidden{display:none!important}
  .ss-tbody{overflow-y:auto;overflow-x:hidden;position:relative}
  .ss-tbody::-webkit-scrollbar{width:5px}
  .ss-tbody::-webkit-scrollbar-track{background:transparent}
  .ss-tbody::-webkit-scrollbar-thumb{background:#333;border-radius:3px}
  .ss-tbody::-webkit-scrollbar-thumb:hover{background:#555}
  .ss-row{display:flex;border-bottom:1px solid #1a1a28;transition:background .08s}
  .ss-row:hover{background:#161624}
  .ss-row.selected{background:#1a2a3a!important;border-bottom-color:#2a4a5a}
  .ss-row.selected-multi{background:#16202e!important;border-bottom-color:#243544}
  .ss-cell{padding:3px 6px;font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;border-right:1px solid #181826;height:20px;line-height:20px;box-sizing:border-box}
  .ss-cell:last-child{border-right:none}
  .ss-cell .ss-type-icon{display:inline-block;width:14px;text-align:center;margin-right:4px;font-size:9px;opacity:.6}
  .ss-cell .ss-type-vert{color:#66ccff}
  .ss-cell .ss-type-edge{color:#f0c060}
  .ss-cell .ss-type-face{color:#60f060}
  .ss-cell .ss-type-attr{color:#cc88ff}
  .ss-statusbar{display:flex;align-items:center;gap:12px;padding:3px 8px;border-top:1px solid #1e1e2a;background:#12121c;flex-shrink:0;font-size:10px;color:#777}
  .ss-statusbar .ss-stat{color:#999}
  .ss-statusbar .ss-stat strong{color:#ccc;font-weight:600}
  .ss-statusbar .ss-stat-selected{color:#66ccff}
  .ss-context-menu{position:fixed;background:#1a1a2a;border:1px solid #2a2a3a;border-radius:4px;padding:4px 0;min-width:140px;z-index:9999;box-shadow:0 4px 16px rgba(0,0,0,.6)}
  .ss-context-menu .ss-cm-item{padding:5px 14px;font-size:11px;color:#bbb;cursor:pointer;transition:background .1s}
  .ss-context-menu .ss-cm-item:hover{background:#252540;color:#fff}
  .ss-context-menu .ss-cm-sep{height:1px;background:#2a2a3a;margin:3px 8px}
  .ss-overlay-scrollbar{position:absolute;right:0;top:0;width:5px;height:100%;background:transparent;pointer-events:none;z-index:20}
  .ss-overlay-scrollbar .ss-scroll-thumb{position:absolute;right:1px;width:3px;border-radius:2px;background:rgba(100,100,120,.45);transition:background .15s;pointer-events:auto}
  .ss-overlay-scrollbar .ss-scroll-thumb:hover{background:rgba(130,130,160,.65)}
  .ss-overlay-scrollbar .ss-scroll-pos{position:absolute;right:8px;background:rgba(0,0,0,.7);color:#aaa;font-size:9px;padding:1px 4px;border-radius:2px;white-space:nowrap;pointer-events:none;opacity:0;transition:opacity .12s}
  .ss-overlay-scrollbar:hover .ss-scroll-pos{opacity:1}
  .ss-empty{display:flex;align-items:center;justify-content:center;height:100%;color:#555;font-size:12px;flex-direction:column;gap:8px}
  .ss-empty svg{width:32px;height:32px;fill:#333}
\`;

  var COLUMNS_BY_MODE = {
    vertices:    ['idx','px','py','pz','nx','ny','nz','uvx','uvy','cr','cg','cb','ca','vw'],
    edges:       ['idx','ea','eb','mi'],
    faces:       ['idx','fvc','mi'],
    objectdata:  ['idx','prop','type','val'],
    attributes:  ['idx','attr','type','size','val']
  };

  var COLUMN_DEFS = {
    idx:  {label:'Index',      w:50,  align:'right'},
    px:   {label:'Pos X',      w:64,  align:'right', icon:'vert'},
    py:   {label:'Pos Y',      w:64,  align:'right', icon:'vert'},
    pz:   {label:'Pos Z',      w:64,  align:'right', icon:'vert'},
    nx:   {label:'Norm X',     w:64,  align:'right'},
    ny:   {label:'Norm Y',     w:64,  align:'right'},
    nz:   {label:'Norm Z',     w:64,  align:'right'},
    uvx:  {label:'UV X',       w:56,  align:'right'},
    uvy:  {label:'UV Y',       w:56,  align:'right'},
    cr:   {label:'Color R',    w:56,  align:'right'},
    cg:   {label:'Color G',    w:56,  align:'right'},
    cb:   {label:'Color B',    w:56,  align:'right'},
    ca:   {label:'Color A',    w:56,  align:'right'},
    vw:   {label:'VGroups',    w:70,  align:'left', icon:'attr'},
    mi:   {label:'MatIdx',     w:52,  align:'right'},
    ea:   {label:'Edge V1',    w:60,  align:'right', icon:'edge'},
    eb:   {label:'Edge V2',    w:60,  align:'right', icon:'edge'},
    fvc:  {label:'VCount',     w:48,  align:'right', icon:'face'},
    prop: {label:'Property',   w:100, align:'left'},
    type: {label:'Type',       w:56,  align:'left'},
    val:  {label:'Value',      w:100, align:'left'},
    attr: {label:'Attribute',  w:80,  align:'left', icon:'attr'},
    size: {label:'Size',       w:40,  align:'right'}
  };

  var TYPE_ICONS = { vert:'\u25CF', edge:'\u2500', face:'\u25B2', attr:'\u25C8' };

  window.VENGIANCE_Spreadsheet = function() {
    this.container = null;
    this.el = null;
    this.mode = 'vertices';
    this.sceneData = null;
    this.objects = [];
    this.selectedObject = null;
    this.rawData = [];
    this.filteredData = [];
    this.sortedData = [];
    this.sortKey = 'idx';
    this.sortAsc = true;
    this.searchText = '';
    this.hiddenCols = new Set();
    this.selectedRows = new Set();
    this.selectionAnchor = null;
    this.rowHeight = 20;
    this.bufferRows = 10;
    this.scrollTop = 0;
    this.viewportHeight = 0;
    this.colWidths = {};

    var self = this;

    this.init = function(container) {
      self.container = typeof container === 'string' ? document.getElementById(container) : container;
      if (!self.container) return;
      self.container.innerHTML = '';
      self.el = document.createElement('div');
      self.el.className = 'ss-panel';
      self.container.appendChild(self.el);
      self.injectCSS();
      self.generateDemoData();
      self.buildUI();
      self.switchMode('vertices');
    };

    this.injectCSS = function() {
      if (document.getElementById('ss-style')) return;
      var style = document.createElement('style');
      style.id = 'ss-style';
      style.textContent = CSS;
      document.head.appendChild(style);
    };

    this.buildUI = function() {
      self.el.innerHTML = '';
      self.el.appendChild(buildToolbar());
      var body = document.createElement('div');
      body.className = 'ss-body';
      body.id = 'ss-body';
      self.el.appendChild(body);
      self.el.appendChild(buildStatusbar());
      self.bodyEl = body;
    };

    function buildToolbar() {
      var tb = document.createElement('div');
      tb.className = 'ss-toolbar';

      var label = document.createElement('span');
      label.className = 'ss-label';
      label.textContent = 'Object:';
      tb.appendChild(label);

      var sel = document.createElement('select');
      sel.className = 'ss-obj-select';
      sel.id = 'ss-obj-select';
      self.objects.forEach(function(o, i) {
        var opt = document.createElement('option');
        opt.value = i;
        opt.textContent = o.name + (o.type ? ' (' + o.type + ')' : '');
        sel.appendChild(opt);
      });
      sel.addEventListener('change', function() {
        self.selectedObject = self.objects[parseInt(this.value)];
        self.refreshData();
      });
      tb.appendChild(sel);

      var sep1 = document.createElement('div');
      sep1.className = 'ss-toolbar-sep';
      tb.appendChild(sep1);

      var modeLabel = document.createElement('span');
      modeLabel.className = 'ss-label';
      modeLabel.textContent = 'Mode:';
      tb.appendChild(modeLabel);

      var mt = document.createElement('div');
      mt.className = 'ss-mode-tabs';
      mt.id = 'ss-mode-tabs';
      ['vertices','edges','faces','objectdata','attributes'].forEach(function(m) {
        var tab = document.createElement('div');
        tab.className = 'ss-mode-tab';
        tab.dataset.mode = m;
        tab.textContent = m === 'objectdata' ? 'Obj Data' : m.charAt(0).toUpperCase() + m.slice(1);
        tab.addEventListener('click', function() { self.switchMode(m); });
        mt.appendChild(tab);
      });
      tb.appendChild(mt);

      var sp = document.createElement('div');
      sp.className = 'ss-toolbar-spacer';
      tb.appendChild(sp);

      var search = document.createElement('input');
      search.className = 'ss-search';
      search.id = 'ss-search';
      search.type = 'text';
      search.placeholder = 'Filter rows...';
      search.addEventListener('input', function() {
        self.searchText = this.value.toLowerCase();
        self.filterData();
        self.sortData();
        self.render();
      });
      tb.appendChild(search);

      var expBtn = document.createElement('div');
      expBtn.className = 'ss-btn';
      expBtn.innerHTML = '<svg viewBox="0 0 16 16"><path d="M2 2h12v2H2V2zm0 4h12v2H2V6zm0 4h8v2H2v-2zm10 0h2v4h-2v-4zm-10 2h6v2H2v-2z"/></svg> CSV';
      expBtn.title = 'Export to CSV';
      expBtn.addEventListener('click', function() { self.exportCSV(); });
      tb.appendChild(expBtn);

      return tb;
    }

    function buildStatusbar() {
      var sb = document.createElement('div');
      sb.className = 'ss-statusbar';
      sb.id = 'ss-statusbar';
      var total = document.createElement('span');
      total.className = 'ss-stat';
      total.id = 'ss-stat-total';
      total.innerHTML = 'Rows: <strong id="ss-total-count">0</strong>';
      var filtered = document.createElement('span');
      filtered.className = 'ss-stat';
      filtered.id = 'ss-stat-filtered';
      filtered.innerHTML = 'Filtered: <strong id="ss-filtered-count">0</strong>';
      var selSpan = document.createElement('span');
      selSpan.className = 'ss-stat-selected';
      selSpan.id = 'ss-stat-selected';
      selSpan.textContent = 'Selected: 0';
      var modeSpan = document.createElement('span');
      modeSpan.className = 'ss-stat';
      modeSpan.id = 'ss-stat-mode';
      modeSpan.style.marginLeft = 'auto';
      sb.appendChild(total);
      sb.appendChild(filtered);
      sb.appendChild(selSpan);
      sb.appendChild(modeSpan);
      return sb;
    }

    this.switchMode = function(mode) {
      self.mode = mode;
      var tabs = self.el.querySelectorAll('.ss-mode-tab');
      for (var i = 0; i < tabs.length; i++) {
        tabs[i].classList.toggle('active', tabs[i].dataset.mode === mode);
      }
      self.refreshData();
    };

    this.refreshData = function() {
      self.rawData = self.getModeData();
      self.filterData();
      self.sortData();
      self.render();
    };

    this.getModeData = function() {
      var obj = self.selectedObject;
      if (!obj) return [];
      var d = obj.data || {};
      switch (self.mode) {
        case 'vertices': return d.vertices || [];
        case 'edges':    return d.edges || [];
        case 'faces':    return d.faces || [];
        case 'objectdata': return d.objectdata || [];
        case 'attributes': return d.attributes || [];
      }
      return [];
    };

    this.filterData = function() {
      if (!self.searchText) {
        self.filteredData = self.rawData.slice();
        return;
      }
      var st = self.searchText;
      self.filteredData = self.rawData.filter(function(row) {
        var cols = COLUMNS_BY_MODE[self.mode] || ['idx'];
        for (var i = 0; i < cols.length; i++) {
          var v = row[cols[i]];
          if (v != null && String(v).toLowerCase().indexOf(st) !== -1) return true;
        }
        return false;
      });
    };

    this.sortData = function() {
      var key = self.sortKey;
      var asc = self.sortAsc;
      var cols = COLUMNS_BY_MODE[self.mode] || ['idx'];
      if (cols.indexOf(key) === -1) { key = 'idx'; asc = true; self.sortKey = 'idx'; self.sortAsc = true; }
      self.sortedData = self.filteredData.slice().sort(function(a, b) {
        var va = a[key], vb = b[key];
        if (va == null) va = '';
        if (vb == null) vb = '';
        if (typeof va === 'number' && typeof vb === 'number') return asc ? va - vb : vb - va;
        va = String(va).toLowerCase();
        vb = String(vb).toLowerCase();
        if (va < vb) return asc ? -1 : 1;
        if (va > vb) return asc ? 1 : -1;
        return 0;
      });
    };

    this.render = function() {
      var body = self.bodyEl;
      if (!body) return;
      body.innerHTML = '';

      var data = self.sortedData;
      if (!data || data.length === 0) {
        body.appendChild(buildEmptyState());
        updateStats();
        return;
      }

      var wrap = document.createElement('div');
      wrap.className = 'ss-table-wrap';
      wrap.id = 'ss-table-wrap';

      var cols = COLUMNS_BY_MODE[self.mode] || ['idx'];
      var visibleCols = cols.filter(function(c) { return !self.hiddenCols.has(c); });

      var table = document.createElement('div');
      table.className = 'ss-table';
      table.id = 'ss-table-main';

      // Build header row
      var thead = document.createElement('div');
      thead.className = 'ss-thead';
      var hrow = document.createElement('div');
      hrow.className = 'ss-row';
      hrow.style.display = 'flex';
      visibleCols.forEach(function(col) {
        var def = COLUMN_DEFS[col] || {label:col, w:60, align:'left'};
        var th = document.createElement('th');
        th.dataset.col = col;
        th.style.width = (self.colWidths[col] || def.w) + 'px';
        th.style.minWidth = '30px';
        th.style.textAlign = def.align || 'left';
        th.style.flexShrink = '0';
        th.innerHTML = def.label + '<span class="ss-sort-icon' + (self.sortKey === col ? ' active' : '') + '">' + (self.sortKey === col ? (self.sortAsc ? '\u25B2' : '\u25BC') : '\u25B4\u25BE') + '</span>';

        var visBtn = document.createElement('button');
        visBtn.className = 'ss-col-vis-toggle';
        visBtn.textContent = '\u2715';
        visBtn.title = 'Hide column';
        visBtn.addEventListener('click', function(e) {
          e.stopPropagation();
          self.hiddenCols.add(col);
          self.render();
        });
        th.appendChild(visBtn);

        th.addEventListener('click', function() {
          if (self.sortKey === col) { self.sortAsc = !self.sortAsc; }
          else { self.sortKey = col; self.sortAsc = true; }
          self.sortData();
          self.render();
        });

        th.addEventListener('contextmenu', function(e) {
          e.preventDefault();
          showColContextMenu(e.clientX, e.clientY, col);
        });

        hrow.appendChild(th);
      });
      thead.appendChild(hrow);
      table.appendChild(thead);

      // Virtual scroll container
      var tbodyWrap = document.createElement('div');
      tbodyWrap.className = 'ss-tbody';
      tbodyWrap.id = 'ss-tbody-wrap';
      tbodyWrap.style.overflowY = 'auto';
      tbodyWrap.style.overflowX = 'hidden';
      tbodyWrap.style.position = 'relative';
      tbodyWrap.style.height = '100%';

      var totalHeight = data.length * self.rowHeight;
      var spacer = document.createElement('div');
      spacer.style.height = totalHeight + 'px';
      spacer.style.position = 'relative';
      tbodyWrap.appendChild(spacer);

      var overlay = document.createElement('div');
      overlay.className = 'ss-overlay-scrollbar';
      overlay.id = 'ss-overlay-scrollbar';

      self.viewportHeight = tbodyWrap.clientHeight || 400;
      var thumbH = Math.max(12, (self.viewportHeight / totalHeight) * self.viewportHeight);
      var thumbTop = (self.scrollTop / totalHeight) * self.viewportHeight;

      var thumb = document.createElement('div');
      thumb.className = 'ss-scroll-thumb';
      thumb.style.height = Math.min(thumbH, self.viewportHeight - 4) + 'px';
      thumb.style.top = Math.min(thumbTop, self.viewportHeight - thumbH - 2) + 'px';
      overlay.appendChild(thumb);

      var posLabel = document.createElement('div');
      posLabel.className = 'ss-scroll-pos';
      posLabel.id = 'ss-scroll-pos';
      posLabel.textContent = '0%';
      overlay.appendChild(posLabel);

      tbodyWrap.appendChild(overlay);

      var visibleRows = [];
      var startIdx = Math.max(0, Math.floor(self.scrollTop / self.rowHeight) - self.bufferRows);
      var endIdx = Math.min(data.length, Math.ceil((self.scrollTop + self.viewportHeight) / self.rowHeight) + self.bufferRows);

      for (var i = startIdx; i < endIdx; i++) {
        visibleRows.push({ idx: i, row: data[i] });
      }

      var fragment = document.createDocumentFragment();
      for (var vi = 0; vi < visibleRows.length; vi++) {
        var ri = visibleRows[vi].idx;
        var rowData = visibleRows[vi].row;
        var rdiv = document.createElement('div');
        rdiv.className = 'ss-row';
        if (self.selectedRows.has(ri)) {
          rdiv.className += self.selectedRows.size > 1 && ri !== self.selectionAnchor ? ' selected-multi' : ' selected';
        }
        rdiv.dataset.idx = ri;
        rdiv.style.position = 'absolute';
        rdiv.style.top = (ri * self.rowHeight) + 'px';
        rdiv.style.left = '0';
        rdiv.style.right = '0';
        rdiv.style.height = self.rowHeight + 'px';
        rdiv.style.display = 'flex';

        visibleCols.forEach(function(col) {
          var def = COLUMN_DEFS[col] || {label:col, w:60, align:'left'};
          var cell = document.createElement('div');
          cell.className = 'ss-cell';
          cell.style.width = (self.colWidths[col] || def.w) + 'px';
          cell.style.minWidth = '30px';
          cell.style.textAlign = def.align || 'left';
          cell.style.flexShrink = '0';

          var val = rowData[col];
          var displayVal = val != null ? val : '';

          if (def.icon && TYPE_ICONS[def.icon]) {
            cell.innerHTML = '<span class="ss-type-icon ss-type-' + def.icon + '">' + TYPE_ICONS[def.icon] + '</span>' + escapeHTML(String(displayVal));
          } else {
            cell.textContent = displayVal;
          }

          // Color swatch for color columns
          if ((col === 'cr' || col === 'cg' || col === 'cb' || col === 'ca') && typeof val === 'number') {
            var v = Math.round(Math.min(1, Math.max(0, val)) * 255);
            cell.textContent = v;
          }

          // Format floats
          if (typeof val === 'number' && (col !== 'idx' && col !== 'mi' && col !== 'fvc')) {
            cell.textContent = val.toFixed(4);
          }

          rdiv.appendChild(cell);
        });

        rdiv.addEventListener('click', function(e) {
          var idx = parseInt(this.dataset.idx);
          if (e.ctrlKey || e.metaKey) {
            if (self.selectedRows.has(idx)) {
              self.selectedRows.delete(idx);
              if (self.selectionAnchor === idx) self.selectionAnchor = null;
            } else {
              self.selectedRows.add(idx);
              self.selectionAnchor = idx;
            }
          } else if (e.shiftKey && self.selectionAnchor != null) {
            var start = Math.min(self.selectionAnchor, idx);
            var end = Math.max(self.selectionAnchor, idx);
            self.selectedRows.clear();
            for (var s = start; s <= end; s++) {
              self.selectedRows.add(s);
            }
          } else {
            self.selectedRows.clear();
            self.selectedRows.add(idx);
            self.selectionAnchor = idx;
          }
          self.render();
          updateStats();
        });

        fragment.appendChild(rdiv);
      }

      spacer.appendChild(fragment);

      // Scroll handler
      tbodyWrap.addEventListener('scroll', function() {
        self.scrollTop = this.scrollTop;
        var st = this.scrollTop;
        var mx = this.scrollHeight - this.clientHeight;
        var pct = mx > 0 ? Math.round((st / mx) * 100) : 0;
        var th = Math.max(12, (self.viewportHeight / totalHeight) * self.viewportHeight);
        var tt = (st / totalHeight) * self.viewportHeight;

        thumb.style.top = Math.min(tt, self.viewportHeight - thumbH - 2) + 'px';
        self.viewportHeight = this.clientHeight;
        posLabel.textContent = pct + '%';

        // Debounced re-render
        if (self._scrollTimer) clearTimeout(self._scrollTimer);
        self._scrollTimer = setTimeout(function() {
          self.render();
        }, 80);
      });

      table.appendChild(tbodyWrap);
      wrap.appendChild(table);
      body.appendChild(wrap);

      updateStats();
      updateMode();
    };

    function buildEmptyState() {
      var div = document.createElement('div');
      div.className = 'ss-empty';
      div.innerHTML = '<svg viewBox="0 0 24 24"><path d="M3 3h18v18H3V3zm2 2v14h14V5H5zm3 3h8v2H8V8zm0 4h8v2H8v-2zm0 4h5v2H8v-2z"/></svg><span>No data available</span>';
      return div;
    }

    function updateStats() {
      var totalEl = document.getElementById('ss-total-count');
      var filtEl = document.getElementById('ss-filtered-count');
      var selEl = document.getElementById('ss-stat-selected');
      if (totalEl) totalEl.textContent = self.rawData.length;
      if (filtEl) filtEl.textContent = self.sortedData.length;
      if (selEl) selEl.textContent = 'Selected: ' + self.selectedRows.size;
    }

    function updateMode() {
      var modeEl = document.getElementById('ss-stat-mode');
      if (modeEl) {
        var names = { vertices:'Vertices', edges:'Edges', faces:'Faces', objectdata:'Object Data', attributes:'Attributes' };
        modeEl.textContent = 'Mode: ' + (names[self.mode] || self.mode) + ' | Cols: ' + (COLUMNS_BY_MODE[self.mode] || []).length;
      }
    }

    function escapeHTML(s) {
      return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
    }

    function showColContextMenu(x, y, col) {
      removeContextMenu();
      var menu = document.createElement('div');
      menu.className = 'ss-context-menu';
      menu.id = 'ss-context-menu';
      menu.style.left = x + 'px';
      menu.style.top = y + 'px';

      var def = COLUMN_DEFS[col] || {label:col};
      var header = document.createElement('div');
      header.className = 'ss-cm-item';
      header.style.fontWeight = '600';
      header.style.color = '#888';
      header.textContent = def.label;
      header.style.cursor = 'default';
      menu.appendChild(header);

      var sep = document.createElement('div');
      sep.className = 'ss-cm-sep';
      menu.appendChild(sep);

      var hide = document.createElement('div');
      hide.className = 'ss-cm-item';
      hide.textContent = 'Hide "' + def.label + '"';
      hide.addEventListener('click', function() {
        self.hiddenCols.add(col);
        removeContextMenu();
        self.render();
      });
      menu.appendChild(hide);

      var showAll = document.createElement('div');
      showAll.className = 'ss-cm-item';
      showAll.textContent = 'Show All Columns';
      showAll.addEventListener('click', function() {
        self.hiddenCols.clear();
        removeContextMenu();
        self.render();
      });
      menu.appendChild(showAll);

      document.body.appendChild(menu);
      document.addEventListener('click', removeContextMenu, { once: true });
    }

    function removeContextMenu() {
      var m = document.getElementById('ss-context-menu');
      if (m) m.remove();
    }

    this.exportCSV = function() {
      var data = self.sortedData;
      var cols = COLUMNS_BY_MODE[self.mode] || ['idx'];
      var visibleCols = cols.filter(function(c) { return !self.hiddenCols.has(c); });
      var lines = [];
      lines.push(visibleCols.map(function(c) { return '"' + (COLUMN_DEFS[c] || {label:c}).label + '"'; }).join(','));
      data.forEach(function(row) {
        lines.push(visibleCols.map(function(c) {
          var v = row[c];
          if (v == null) return '';
          var s = String(v);
          if (typeof v === 'number') s = v.toFixed(4);
          return '"' + s.replace(/"/g, '""') + '"';
        }).join(','));
      });
      var blob = new Blob([lines.join('\\n')], { type: 'text/csv;charset=utf-8;' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'vengiance-spreadsheet-' + self.mode + '-' + Date.now() + '.csv';
      a.click();
      URL.revokeObjectURL(a.href);
    };

    this.generateDemoData = function() {
      self.objects = [];
      var types = ['Cube','Sphere','Cylinder','Plane','Torus'];
      for (var oi = 0; oi < 5; oi++) {
        var obj = {
          name: types[oi],
          type: 'Mesh',
          data: {
            vertices: [],
            edges: [],
            faces: [],
            objectdata: [],
            attributes: []
          }
        };
        var vc = 8 + Math.floor(Math.random() * 100);

        // Vertices
        for (var vi = 0; vi < vc; vi++) {
          obj.data.vertices.push({
            idx: vi,
            px: (Math.random() - 0.5) * 10,
            py: (Math.random() - 0.5) * 10,
            pz: (Math.random() - 0.5) * 10,
            nx: (Math.random() - 0.5) * 2,
            ny: (Math.random() - 0.5) * 2,
            nz: (Math.random() - 0.5) * 2,
            uvx: Math.random(),
            uvy: Math.random(),
            cr: Math.random(),
            cg: Math.random(),
            cb: Math.random(),
            ca: 1,
            vw: 'Group' + (vi % 4 + 1),
            mi: Math.floor(Math.random() * 3)
          });
        }
        // Edges
        var ec = Math.min(vc * 2, 200);
        for (var ei = 0; ei < ec; ei++) {
          obj.data.edges.push({
            idx: ei,
            ea: Math.floor(Math.random() * vc),
            eb: Math.floor(Math.random() * vc),
            mi: Math.floor(Math.random() * 3)
          });
        }
        // Faces
        var fc = Math.min(vc - 2, 150);
        for (var fi = 0; fi < fc; fi++) {
          obj.data.faces.push({
            idx: fi,
            fvc: 3 + (fi % 2),
            mi: Math.floor(Math.random() * 3)
          });
        }
        // Object Data
        var props = ['transform.position.x','transform.position.y','transform.position.z','transform.scale','bounds.center.x','bounds.center.y','bounds.center.z','bounds.extents.x','bounds.extents.y','bounds.extents.z','renderer.material.name','renderer.material.shader','renderer.castShadows','renderer.receiveShadows','collider.type','collider.isTrigger','rigidbody.mass','rigidbody.drag','rigidbody.angularDrag','light.intensity','light.color','light.range','light.spotAngle','camera.fov','camera.nearClip','camera.farClip','audio.volume','audio.pitch','audio.loop','particle.duration'];
        props.forEach(function(p, pi) {
          obj.data.objectdata.push({
            idx: pi,
            prop: p,
            type: pi % 3 === 0 ? 'float' : pi % 3 === 1 ? 'Vector3' : 'string',
            val: pi % 3 === 0 ? (Math.random() * 10).toFixed(4) : pi % 3 === 1 ? (Math.random()*2-1).toFixed(2)+', '+(Math.random()*2-1).toFixed(2)+', '+(Math.random()*2-1).toFixed(2) : '"value_' + pi + '"'
          });
        });
        // Attributes
        var attrNames = ['position','normal','tangent','uv','color','boneWeights','boneIndices','texCoord1','texCoord2','texCoord3'];
        attrNames.forEach(function(a, ai) {
          obj.data.attributes.push({
            idx: ai,
            attr: a,
            type: ai < 3 ? 'Float3' : ai < 5 ? 'Float4' : ai < 7 ? 'Float2' : 'Float',
            size: [3,3,3,2,4,4,4,2,2,1][ai] || 1,
            val: vc + ' elements'
          });
        });
        self.objects.push(obj);
      }
      self.selectedObject = self.objects[0];
    };
  };
})();
`;
}

export { generateSpreadsheetJS };


export function generateJS() {
  return generateSpreadsheetJS();
}
