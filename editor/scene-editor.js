/**
 * VENGIANCE Scene Editor — Unity/Blender-style direct manipulation layer.
 *
 * Drop-in for any demo that exposes { scene, camera, renderer, domElement, orbit }:
 *
 *   <script src="editor/scene-editor.js"></script>
 *   ...after scene build...
 *   VengianceEditor.attach({ scene, camera: cam, renderer: ren, dom: ren.domElement, orbit: ctrl });
 *
 * Features
 *  - Tap/click object to select (BoxHelper highlight)
 *  - Drag selected object on the ground plane to move it (X/Z)
 *  - Right-drag (or two-finger drag) orbits camera — untouched Orbit controls
 *  - Pinch zooms, two-finger rotate orbits (touch)
 *  - Inspector panel: sliders + numeric fields for position XYZ, yaw, scale,
 *    material color/roughness/metalness/emissive where present
 *  - Buttons: duplicate, delete, nudge, reset-all, export/import JSON layout
 *  - Layout persists to localStorage and survives reloads
 *
 * No dependencies — plain Three.js r128 globals (THREE.*).
 */
(function () {
  'use strict';

  var LS_KEY = 'vengiance-editor-layout-v1';
  var EDITABLE_TAG = 'vengianceEditable';

  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function $(id) { return document.getElementById(id); }

  /* ---------- styles ---------- */
  var css =
    '#ve-btn{position:fixed;top:12px;right:12px;z-index:60;background:rgba(20,26,38,.85);' +
    'border:1px solid rgba(120,170,255,.35);color:#bcd2ff;padding:8px 14px;border-radius:8px;' +
    'font:12px/1 "Segoe UI",sans-serif;cursor:pointer;backdrop-filter:blur(8px)}' +
    '#ve-btn:hover{background:rgba(60,90,150,.85)}' +
    '#ve-btn.on{background:rgba(90,140,255,.9);color:#fff}' +
    '#ve-panel{position:fixed;top:52px;right:12px;width:264px;z-index:60;display:none;' +
    'background:rgba(14,18,28,.92);border:1px solid rgba(120,170,255,.25);border-radius:10px;' +
    'padding:12px;color:#cdd8ee;font:11px/1.5 "Segoe UI",sans-serif;backdrop-filter:blur(10px);' +
    'max-height:calc(100vh - 80px);overflow-y:auto;user-select:none}' +
    '#ve-panel.open{display:block}' +
    '#ve-panel h3{font-size:11px;letter-spacing:.12em;color:#8fb4ff;margin:0 0 8px;text-transform:uppercase}' +
    '#ve-panel .row{display:flex;align-items:center;gap:6px;margin:5px 0}' +
    '#ve-panel .row label{width:52px;color:#9fb0d0;flex:none}' +
    '#ve-panel .row input[type=range]{flex:1;min-width:0;accent-color:#6af;height:14px}' +
    '#ve-panel .row input[type=number]{width:56px;background:#0c1018;border:1px solid #33405e;color:#dce6ff;' +
    'border-radius:4px;padding:2px 4px;font:11px monospace}' +
    '#ve-panel .sw{width:22px;height:18px;border:none;border-radius:4px;cursor:pointer;padding:0}' +
    '#ve-panel .btns{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}' +
    '#ve-panel .btns button{flex:1;background:rgba(100,160,255,.14);border:1px solid rgba(100,160,255,.3);' +
    'color:#bcd2ff;padding:5px 4px;border-radius:5px;cursor:pointer;font:10px "Segoe UI",sans-serif;min-width:52px}' +
    '#ve-panel .btns button:hover{background:rgba(100,160,255,.3)}' +
    '#ve-panel .btns button.danger{border-color:rgba(255,110,110,.4);color:#ffb0b0}' +
    '#ve-panel .hint{color:#66789e;font-size:10px;margin-top:8px;line-height:1.5}' +
    '#ve-sel{position:fixed;bottom:14px;left:50%;transform:translateX(-50%);z-index:60;display:none;' +
    'background:rgba(14,18,28,.85);border:1px solid rgba(120,170,255,.25);color:#bcd2ff;' +
    'padding:5px 14px;border-radius:20px;font:11px "Segoe UI",sans-serif;pointer-events:none}' +
    '@media (pointer:coarse){#ve-panel{width:300px}#ve-panel .row input[type=range]{height:22px}}';

  /* ---------- editor ---------- */
  function createEditor(opts) {
    // THREE may be an ES-module import (no window.THREE) — accept it via opts.
    var THREE = opts.THREE || window.THREE;
    if (!THREE) throw new Error('VengianceEditor: pass opts.THREE (module build) or load three.js globally');
    var scene = opts.scene, camera = opts.camera, renderer = opts.renderer;
    var dom = opts.dom || renderer.domElement;
    var orbit = opts.orbit || null;
    var raycaster = new THREE.Raycaster();
    var pointer = new THREE.Vector2();
    var selected = null;          // top-level editable Object3D
    var helper = null;            // THREE.BoxHelper
    var dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    var dragOffset = new THREE.Vector3();
    var dragging = false, downInfo = null, moved = false;
    var pointers = new Map();     // touch tracking
    var pinchDist = 0, pinchCenter = null;
    var editMode = false;

    /* ---------- editable registry ---------- */
    var roots = [];
    function isEditable(o) {
      if (!o || !o.isObject3D) return false;
      if (o === scene) return false;
      // skip lights, sky dome, camera helpers
      if (o.isLight || o.isCamera) return false;
      if (o.userData && o.userData.noEdit) return false;
      if (o.name === 'sky' || /sky|dome|starfield/i.test(o.name || '')) return false;
      return true;
    }
    function collectRoots() {
      roots = [];
      scene.traverse(function (o) {
        if (!o.parent || o.parent === scene) {
          if (isEditable(o)) {
            o.userData[EDITABLE_TAG] = true;
            roots.push(o);
          }
        }
      });
    }
    function topEditable(obj) {
      var cur = obj;
      while (cur && cur.parent && cur.parent !== scene) cur = cur.parent;
      return (cur && cur.userData && cur.userData[EDITABLE_TAG]) ? cur : null;
    }

    /* ---------- DOM ---------- */
    var styleEl = document.createElement('style');
    styleEl.textContent = css;
    document.head.appendChild(styleEl);

    var btn = document.createElement('button');
    btn.id = 've-btn'; btn.textContent = '✎ EDIT'; btn.title = 'Toggle scene editor';
    var panel = document.createElement('div');
    panel.id = 've-panel';
    panel.innerHTML =
      '<h3>Inspector</h3>' +
      '<div class="row"><label>Name</label><span id="ve-name" style="color:#8fb4ff">—</span></div>' +
      row('Pos X', 'px', -60, 60, 0.01) + row('Pos Y', 'py', -20, 20, 0.01) + row('Pos Z', 'pz', -60, 60, 0.01) +
      row('Yaw °', 'ry', -180, 180, 1) + row('Scale', 'sc', 0.05, 8, 0.01) +
      '<div class="row"><label>Color</label><input type="color" id="ve-color" class="sw" value="#ffffff"></div>' +
      row('Rough', 'rg', 0, 1, 0.01) + row('Metal', 'mt', 0, 1, 0.01) +
      '<div class="btns">' +
      '<button id="ve-dup">⧉ Dup</button><button id="ve-del" class="danger">✕ Del</button>' +
      '<button id="ve-nudgeL">←</button><button id="ve-nudgeR">→</button>' +
      '<button id="ve-rotL">⟲</button><button id="ve-rotR">⟳</button>' +
      '<button id="ve-scaleU">＋</button><button id="ve-scaleD">－</button>' +
      '</div>' +
      '<div class="btns">' +
      '<button id="ve-export">⇩ Export</button><button id="ve-import">⇧ Import</button>' +
      '<button id="ve-reset">Reset All</button><button id="ve-close">Close</button>' +
      '</div>' +
      '<div class="hint">Drag object = move on ground · drag empty = orbit · ' +
      'pinch = zoom · sliders = fine control · layout auto-saves</div>';
    var selTag = document.createElement('div');
    selTag.id = 've-sel';
    document.body.appendChild(btn); document.body.appendChild(panel); document.body.appendChild(selTag);

    function row(label, id, min, max, step) {
      return '<div class="row"><label>' + label + '</label>' +
        '<input type="range" id="ve-' + id + '" min="' + min + '" max="' + max + '" step="' + step + '">' +
        '<input type="number" id="ve-' + id + 'n" step="' + step + '"></div>';
    }

    /* ---------- helpers ---------- */
    function eachMat(obj, fn) {
      obj.traverse(function (o) {
        if (!o.isMesh) return;
        var mats = Array.isArray(o.material) ? o.material : [o.material];
        mats.forEach(fn);
      });
    }
    function getMat(obj) {
      var found = null;
      eachMat(obj, function (m) { if (m && !found) found = m; });
      return found;
    }
    function setColor(obj, hex) {
      eachMat(obj, function (m) {
        if (!m) return;
        if (m.color) m.color.set(hex);
        if (m.emissive && m.emissiveIntensity > 0) m.emissive.set(hex);
      });
    }
    function refreshPanel() {
      if (!selected) { $('ve-name').textContent = '—'; return; }
      $('ve-name').textContent = selected.name || selected.type || 'object';
      var p = selected.position, s = selected.scale;
      var yaw = Math.round((selected.rotation.y * 180 / Math.PI) * 10) / 10;
      var sc = Math.round(Math.max(s.x, s.y, s.z) * 100) / 100;
      setRow('px', p.x); setRow('py', p.y); setRow('pz', p.z);
      setRow('ry', yaw); setRow('sc', sc);
      var m = getMat(selected);
      if (m && m.color) $('ve-color').value = '#' + m.color.getHexString();
      if (m) {
        setRow('rg', m.roughness != null ? m.roughness : 0.8);
        setRow('mt', m.metalness != null ? m.metalness : 0);
      }
      selTag.style.display = 'block';
      selTag.textContent = '● ' + ($('ve-name').textContent);
    }
    function setRow(id, v) {
      var r = $('ve-' + id), n = $('ve-' + id + 'n');
      if (r) r.value = v;
      if (n) n.value = Math.round(v * 100) / 100;
    }
    function bindRow(id, apply) {
      var r = $('ve-' + id), n = $('ve-' + id + 'n');
      function h() { if (selected) apply(parseFloat(r.value), true); }
      function hn() { if (selected) apply(parseFloat(n.value) || 0, false); }
      if (r) r.addEventListener('input', h);
      if (n) n.addEventListener('change', hn);
    }

    bindRow('px', function (v) { selected.position.x = v; });
    bindRow('py', function (v) { selected.position.y = v; });
    bindRow('pz', function (v) { selected.position.z = v; });
    bindRow('ry', function (v) { selected.rotation.y = v * Math.PI / 180; });
    bindRow('sc', function (v) {
      var cur = Math.max(selected.scale.x, selected.scale.y, selected.scale.z) || 1;
      var k = v / cur;
      selected.scale.multiplyScalar(k);
    });
    bindRow('rg', function (v) { eachMat(selected, function (m) { if (m.roughness != null) m.roughness = v; }); });
    bindRow('mt', function (v) { eachMat(selected, function (m) { if (m.metalness != null) m.metalness = v; }); });
    $('ve-color').addEventListener('input', function () {
      if (selected) setColor(selected, this.value);
    });

    /* ---------- selection ---------- */
    function pick(cx, cy) {
      var rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      var hits = raycaster.intersectObjects(roots, true);
      for (var i = 0; i < hits.length; i++) {
        var top = topEditable(hits[i].object);
        if (top) return top;
      }
      return null;
    }
    function select(obj) {
      selected = obj;
      if (helper) { scene.remove(helper); helper.dispose && helper.dispose(); helper = null; }
      if (obj) {
        helper = new THREE.BoxHelper(obj, 0x6af);
        helper.material.depthTest = false;
        helper.material.transparent = true;
        helper.material.opacity = 0.9;
        scene.add(helper);
        selTag.style.display = 'block';
      } else {
        selTag.style.display = 'none';
      }
      refreshPanel();
    }

    /* ---------- layout persistence ---------- */
    function snapshot() {
      var data = {};
      roots.forEach(function (o) {
        var p = o.position, s = o.scale;
        data[o.uuid] = {
          p: [+p.x.toFixed(3), +p.y.toFixed(3), +p.z.toFixed(3)],
          r: [+o.rotation.x.toFixed(3), +o.rotation.y.toFixed(3), +o.rotation.z.toFixed(3)],
          s: [+s.x.toFixed(3), +s.y.toFixed(3), +s.z.toFixed(3)]
        };
      });
      return data;
    }
    function save() {
      try { localStorage.setItem(LS_KEY, JSON.stringify(snapshot())); } catch (e) {}
    }
    function applyLayout(data) {
      if (!data) return;
      roots.forEach(function (o) {
        var d = data[o.uuid];
        if (!d) return;
        o.position.set(d.p[0], d.p[1], d.p[2]);
        o.rotation.set(d.r[0], d.r[1], d.r[2]);
        o.scale.set(d.s[0], d.s[1], d.s[2]);
      });
    }
    function loadSaved() {
      try { return JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { return null; }
    }

    /* ---------- pointer handling ---------- */
    function setPointer(e) {
      var rect = renderer.domElement.getBoundingClientRect();
      return { x: e.clientX - rect.left + rect.left, y: e.clientY - rect.top + rect.top,
               cx: e.clientX, cy: e.clientY };
    }
    function groundPoint(cx, cy, out) {
      var rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((cx - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((cy - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      // drag on horizontal plane through object's current height
      var planeY = selected ? selected.position.y : 0;
      dragPlane.constant = -planeY;
      return raycaster.ray.intersectPlane(dragPlane, out);
    }

    dom.addEventListener('pointerdown', function (e) {
      if (!editMode) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        var pts = Array.from(pointers.values());
        pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        pinchCenter = { x: (pts[0].x + pts[1].x) / 2, y: (pts[0].y + pts[1].y) / 2 };
        dragging = false; downInfo = null;
        return;
      }
      downInfo = { x: e.clientX, y: e.clientY, obj: selected, hit: pick(e.clientX, e.clientY) };
      moved = false;
      if (orbit && orbit.on !== undefined) orbit.on = false;
    });

    dom.addEventListener('pointermove', function (e) {
      if (!editMode) return;
      if (pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      // pinch zoom + two-finger orbit (works in edit mode too)
      if (pointers.size === 2 && orbit) {
        var pts = Array.from(pointers.values());
        var d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
        var cx = (pts[0].x + pts[1].x) / 2, cy = (pts[0].y + pts[1].y) / 2;
        if (pinchDist > 0 && orbit.radius != null) {
          orbit.radius = clamp(orbit.radius * (pinchDist / d), 1, 60);
        }
        if (pinchCenter && orbit.theta != null) {
          orbit.theta -= (cx - pinchCenter.x) * 0.006;
          orbit.phi = clamp(orbit.phi - (cy - pinchCenter.y) * 0.006, 0.15, 1.45);
        }
        pinchDist = d;
        pinchCenter = { x: cx, y: cy };
        return;
      }
      if (!downInfo) return;
      var dx = e.clientX - downInfo.x, dy = e.clientY - downInfo.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) moved = true;
      // drag selected object on ground plane
      if (moved && selected && downInfo.obj === selected) {
        var hit = new THREE.Vector3();
        if (groundPoint(e.clientX, e.clientY, hit)) {
          // keep grab offset so object doesn't jump to cursor
          var grab = downInfo.grab;
          if (!grab) {
            grab = hit.clone().sub(selected.position);
            downInfo.grab = grab;
          }
          selected.position.x = hit.x - grab.x;
          selected.position.z = hit.z - grab.z;
          if (helper) helper.update();
        }
      }
    });

    function endPointer(e) {
      if (!editMode) return;
      pointers.delete(e.pointerId);
      if (pointers.size < 2) { pinchDist = 0; pinchCenter = null; }
      if (!downInfo) { if (orbit) orbit.on = true; return; }
      if (!moved) {
        // tap = select
        var hit = downInfo.hit || pick(e.clientX, e.clientY);
        select(hit);
      } else if (selected) {
        save();
      }
      downInfo = null;
      if (orbit) orbit.on = true;
    }
    dom.addEventListener('pointerup', endPointer);
    dom.addEventListener('pointercancel', endPointer);
    // middle/right-drag orbit stays native Orbit (mouse). Touch orbit: when not
    // editMode the Orbit control only binds mouse — add basic 1-finger orbit.
    var orbitDrag = null;
    dom.addEventListener('pointerdown', function (e) {
      if (editMode || e.pointerType === 'mouse') return;
      orbitDrag = { id: e.pointerId, x: e.clientX, y: e.clientY };
      if (orbit) orbit.on = false;
    });
    dom.addEventListener('pointermove', function (e) {
      if (!orbitDrag || e.pointerId !== orbitDrag.id || !orbit) return;
      var dx = e.clientX - orbitDrag.x, dy = e.clientY - orbitDrag.y;
      orbitDrag.x = e.clientX; orbitDrag.y = e.clientY;
      if (orbit.theta != null) orbit.theta -= dx * 0.005;
      if (orbit.phi != null) orbit.phi = clamp(orbit.phi - dy * 0.005, 0.15, 1.45);
    });
    function endOrbitDrag(e) {
      if (orbitDrag && e.pointerId === orbitDrag.id) {
        orbitDrag = null;
        if (orbit) orbit.on = true;
      }
    }
    dom.addEventListener('pointerup', endOrbitDrag);
    dom.addEventListener('pointercancel', endOrbitDrag);

    // wheel already handled by Orbit; add ctrl+wheel = dolly for precision
    dom.addEventListener('wheel', function (e) {
      if (editMode && orbit && orbit.radius != null && e.ctrlKey) {
        orbit.radius = clamp(orbit.radius + e.deltaY * 0.01, 1, 60);
        e.preventDefault();
      }
    }, { passive: false });

    /* ---------- buttons ---------- */
    btn.addEventListener('click', function () {
      editMode = !editMode;
      btn.classList.toggle('on', editMode);
      panel.classList.toggle('open', editMode);
      btn.textContent = editMode ? '✎ DONE' : '✎ EDIT';
      if (!editMode) select(null);
      if (orbit) orbit.on = !editMode;
    });
    $('ve-close').addEventListener('click', function () { btn.click(); });
    $('ve-del').addEventListener('click', function () {
      if (!selected) return;
      scene.remove(selected);
      roots = roots.filter(function (r) { return r !== selected; });
      select(null); save();
    });
    $('ve-dup').addEventListener('click', function () {
      if (!selected) return;
      var clone = selected.clone(true);
      clone.position.x += 0.6; clone.position.z += 0.6;
      scene.add(clone);
      clone.userData[EDITABLE_TAG] = true;
      roots.push(clone);
      select(clone); save();
    });
    function nudge(dx, dz) {
      if (!selected) return;
      selected.position.x += dx; selected.position.z += dz;
      if (helper) helper.update(); refreshPanel(); save();
    }
    $('ve-nudgeL').addEventListener('click', function () { nudge(-0.25, 0); });
    $('ve-nudgeR').addEventListener('click', function () { nudge(0.25, 0); });
    function rot(deg) {
      if (!selected) return;
      selected.rotation.y += deg * Math.PI / 180;
      if (helper) helper.update(); refreshPanel(); save();
    }
    $('ve-rotL').addEventListener('click', function () { rot(-15); });
    $('ve-rotR').addEventListener('click', function () { rot(15); });
    function scaleBy(k) {
      if (!selected) return;
      selected.scale.multiplyScalar(k);
      if (helper) helper.update(); refreshPanel(); save();
    }
    $('ve-scaleU').addEventListener('click', function () { scaleBy(1.1); });
    $('ve-scaleD').addEventListener('click', function () { scaleBy(0.9); });
    $('ve-reset').addEventListener('click', function () {
      if (!confirm('Reset ALL object positions/scales to defaults?')) return;
      try { localStorage.removeItem(LS_KEY); } catch (e) {}
      location.reload();
    });
    $('ve-export').addEventListener('click', function () {
      var blob = new Blob([JSON.stringify(snapshot(), null, 1)], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'vengiance-layout.json';
      a.click();
      URL.revokeObjectURL(a.href);
    });
    $('ve-import').addEventListener('click', function () {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = '.json';
      inp.onchange = function () {
        var f = inp.files[0]; if (!f) return;
        var rd = new FileReader();
        rd.onload = function () { try { applyLayout(JSON.parse(rd.result)); save(); refreshPanel(); } catch (e) { alert('Bad layout file'); } };
        rd.readAsText(f);
      };
      inp.click();
    });

    /* ---------- boot ---------- */
    collectRoots();
    var saved = loadSaved();
    if (saved) applyLayout(saved);

    // keep helper glued to animated objects (trees sway? static — cheap anyway)
    setInterval(function () { if (helper && selected) helper.update(); }, 500);

    return {
      select: select,
      snapshot: snapshot,
      save: save,
      roots: roots,
      get selected() { return selected; },
      set editMode(v) { editMode = !!v; btn.classList.toggle('on', editMode); panel.classList.toggle('open', editMode); btn.textContent = editMode ? '✎ DONE' : '✎ EDIT'; },
      get editMode() { return editMode; }
    };
  }

  window.VengianceEditor = { attach: createEditor };
})();
