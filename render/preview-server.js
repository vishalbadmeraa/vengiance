// preview-server.js — live canvas preview for the vengiance render pipeline.
//
// Two modes:
//   * Embedded (imported by prompt-video.js): server polls preview PNGs from a
//     watched dir and serves a self-refreshing canvas page at http://localhost:PORT.
//   * Standalone: node preview-server.js --dir <frame-dir> [--port 7890] [--total N]
//
// The renderer writes a small preview PNG per finished frame (frame_NNNN.png)
// AND tiny progressive partials while each frame is still marching
// (prog_frame_NNNN.png). The browser page shows the in-progress frame growing
// scanline-by-scanline — the "making of" view — then snaps to the finished
// frame, plus a filmstrip of completed frames, like watching a renderer build
// an image up block by block.

import { createServer } from 'node:http';
import { readdirSync, readFileSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const __dirname = dirname(fileURLToPath(import.meta.url));

const HTML = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VENGIANCE ENGINE — Live Render</title>
<style>
  :root { --accent:#ffd89a; --dim:#8a8f9a; --bg:#0d0f14; --panel:#14171f; --line:#232936; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { background:var(--bg); color:#e8eaf0; font:13px/1.5 "Segoe UI",system-ui,sans-serif;
         min-height:100vh; display:flex; flex-direction:column; }
  header { display:flex; align-items:center; gap:14px; padding:10px 18px; border-bottom:1px solid var(--line);
           background:linear-gradient(90deg,#0e1118,#161b25); }
  .logo { font-size:15px; font-weight:700; letter-spacing:.18em; color:var(--accent); text-transform:uppercase; white-space:nowrap; }
  .sub { color:var(--dim); font-size:11px; letter-spacing:.08em; }
  nav { margin-left:auto; display:flex; gap:6px; }
  .tab { padding:5px 14px; border-radius:6px; color:var(--dim); cursor:pointer; font-size:12px; letter-spacing:.06em; }
  .tab.on { color:#15121a; background:var(--accent); font-weight:600; }
  main { flex:1; display:flex; gap:16px; padding:16px 18px; }
  .left { flex:1; display:flex; flex-direction:column; gap:12px; min-width:0; }
  #stage { position:relative; border:1px solid var(--line); border-radius:10px; overflow:hidden;
           background:#0a0c10; box-shadow:0 10px 50px rgba(0,0,0,.6); }
  canvas { display:block; width:100%; height:auto; image-rendering:pixelated; background:#0a0c10; }
  #veil { position:absolute; inset:0; display:flex; align-items:center; justify-content:center;
          color:var(--dim); letter-spacing:.15em; font-size:12px; background:rgba(10,12,16,.55); }
  #progress { height:6px; background:#1c212b; border-radius:4px; overflow:hidden; }
  #bar { height:100%; width:0%; background:linear-gradient(90deg,#7af2b4,#ffd89a,#ff9d8a); transition:width .25s ease; }
  .gone { display:none !important; }
  #strip { display:flex; gap:6px; overflow-x:auto; padding:8px 2px; max-height:120px; }
  #strip img { height:66px; width:auto; border-radius:4px; border:1px solid var(--line); cursor:pointer; opacity:.85; }
  #strip img:hover { opacity:1; border-color:var(--accent); }
  aside { width:280px; border-left:1px solid var(--line); padding-left:16px; display:flex; flex-direction:column; gap:12px; }
  .card { background:var(--panel); border:1px solid var(--line); border-radius:10px; padding:12px 14px; }
  .card h3 { font-size:11px; letter-spacing:.14em; color:var(--dim); text-transform:uppercase; margin-bottom:8px; }
  .row { display:flex; justify-content:space-between; font-size:12px; padding:3px 0; color:#cfd4de; }
  .row b { color:#fff; font-weight:600; }
  .live { color:#7af2b4; font-weight:600; }
  code { background:#0a0c10; padding:1px 5px; border-radius:4px; font-size:11px; color:#9ee6ff; }
  @media (max-width:900px){ main{flex-direction:column} aside{width:auto;border-left:0;border-top:1px solid var(--line);padding-left:0;padding-top:14px} }
</style></head><body>
<header>
  <span class="logo">vengiance&nbsp;engine</span>
  <span class="sub">deterministic raymarch &middot; 0 models &middot; live render</span>
  <nav>
    <span class="tab on" data-t="live">Live</span>
    <span class="tab" data-t="frames">Frames</span>
    <span class="tab" data-t="engine">Engine</span>
  </nav>
</header>
<main>
  <section class="left">
    <div id="stage">
      <canvas id="c" width="640" height="360"></canvas>
      <div id="veil">waiting for first pixels&hellip;</div>
    </div>
    <div id="progress"><div id="bar"></div></div>
    <div id="strip"></div>
  </section>
  <aside>
    <div class="card" id="statsCard">
      <h3>Render</h3>
      <div id="stats">connecting&hellip;</div>
    </div>
    <div class="card" id="engineCard">
      <h3>Engine</h3>
      <div id="engine">
        <div class="row"><span>accel</span><b id="eAccel">—</b></div>
        <div class="row"><span>codec</span><b id="eCodec">h264_qsv</b></div>
        <div class="row"><span>mode</span><b id="eMode">pipe → ffmpeg</b></div>
        <div class="row"><span>workers</span><b>8 threads</b></div>
        <div class="row"><span>ss</span><b>1.5x supersample</b></div>
        <div class="row"><span>post</span><b>LUT-graded</b></div>
      </div>
    </div>
  </aside>
</main>
<script>
(function () {
  var c = document.getElementById('c'), ctx = c.getContext('2d');
  var veil = document.getElementById('veil');
  var stats = document.getElementById('stats');
  var strip = document.getElementById('strip');
  var bar = document.getElementById('bar');
  var last = 0, shownProg = 0, total = 0, started = Date.now();
  var stripShown = {};

  document.querySelectorAll('.tab').forEach(function (t) {
    t.addEventListener('click', function () {
      document.querySelectorAll('.tab').forEach(function (x) { x.classList.remove('on'); });
      t.classList.add('on');
      if (t.dataset.t === 'frames') strip.style.display = 'flex';
      else strip.style.display = 'none';
    });
  });

  function fmt(ms) {
    if (!isFinite(ms) || ms <= 0) return '-';
    var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
    return (m > 0 ? m + 'm ' : '') + (s % 60) + 's';
  }
  function show(src) {
    var img = new Image();
    img.onload = function () { veil.classList.add('gone'); ctx.drawImage(img, 0, 0, c.width, c.height); };
    img.onerror = function () { /* keep last painted pixels; never flash the veil */ };
    img.src = src;
  }
  function addThumb(idx) {
    if (stripShown[idx]) return;
    stripShown[idx] = 1;
    var im = document.createElement('img');
    im.src = '/frame/' + idx + '.png';
    im.title = 'frame ' + idx;
    im.onclick = function () { c.width = 1920; c.height = 1080; ctx.drawImage(im, 0, 0, 1920, 1080); veil.classList.add('gone'); };
    strip.insertBefore(im, strip.firstChild);
    while (strip.children.length > 12) strip.removeChild(strip.lastChild);
  }
  async function poll() {
    try {
      var r = await fetch('/state.json?t=' + Date.now());
      var st = await r.json();
      total = st.total || total;
      if (st.width) { c.width = st.width; c.height = st.height; }
      // Prefer the frame currently being marched over the last finished one.
      // Re-fetch on every tick so box-by-box tile updates show up; the server
      // returns last-good bytes on a torn read, so no blink.
      if (st.prog >= st.latest && st.prog >= 1) {
        if (st.prog !== shownProg) { shownProg = st.prog; last = st.prog; }
        show('/prog/' + st.prog + '.png?t=' + Date.now());
      } else if (st.latest && st.latest !== last) {
        last = st.latest; shownProg = 0;
        show('/frame/' + st.latest + '.png?t=' + Date.now());
        addThumb(st.latest);
      }
      reload(st);
    } catch (e) { setTimeout(poll, 400); }
  }
  function reload(st) {
    var pct = total > 0 ? Math.min(100, (last / total) * 100) : 0;
    bar.style.width = pct.toFixed(1) + '%';
    var since = (Date.now() - started) / 1000;
    var spf = since > 0 && last > 0 ? since / last : 0;
    var marching = st.prog > st.latest;
    stats.innerHTML =
      '<div class="row"><span>frame</span><b>' + last + ' / ' + (total || '?') + '</b></div>' +
      '<div class="row"><span>progress</span><b>' + Math.round(pct) + '%</b></div>' +
      '<div class="row"><span>status</span><b class="' + (marching ? 'live' : '') + '">' + (marching ? 'marching frame ' + st.prog : 'encoding') + '</b></div>' +
      '<div class="row"><span>resolution</span><b>' + st.width + 'x' + st.height + '</b></div>' +
      '<div class="row"><span>elapsed</span><b>' + fmt(Date.now() - started) + '</b></div>' +
      '<div class="row"><span>avg / frame</span><b>' + (last === 0 ? '-' : fmt(spf * 1000)) + '</b></div>' +
      '<div class="row"><span>ETA</span><b>' + fmt((last > 0 && total > last ? (total - last) * spf * 1000 : 0)) + '</b></div>';
    document.getElementById('eAccel').textContent = marching ? 'iGPU + CPU' : 'iGPU QSV';
    setTimeout(poll, 400);
  }
  setTimeout(poll, 10);
})();
</script></body></html>`;

export class PreviewServer {
  constructor(dir, port = 7890) {
    this.dir = dir;
    this.port = port;
    this.total = 0;
    this.width = 640;
    this.height = 360;
    this.server = null;
    this._progCache = {};
    this._frameCache = {};
  }

  start() {
    if (!existsSync(this.dir)) mkdirSync(this.dir, { recursive: true });
    this.server = createServer((req, res) => this._route(req, res));
    this.server.listen(this.port, () => {
      process.stderr.write(`[preview] live canvas → http://localhost:${this.port}\n`);
    });
    this.server.on('error', (e) => {
      if (e && e.code === 'EADDRINUSE') {
        process.stderr.write(`[preview] port ${this.port} busy — preview skipped\n`);
      } else {
        process.stderr.write(`[preview] ${e.message}\n`);
      }
    });
    return this;
  }

  // Numeric-tolerant: files are zero-padded (frame_0008.png) but URLs use the
  // bare number (frame/8). Scan and match by parsed integer.
  _latest(prefix) {
    try {
      const files = readdirSync(this.dir).filter((f) => new RegExp(`^${prefix}\\d+\\.png$`).test(f));
      let max = 0;
      for (const f of files) {
        const m = new RegExp(`^${prefix}(\\d+)\\.png$`).exec(f);
        if (m) max = Math.max(max, parseInt(m[1], 10));
      }
      return max;
    } catch { return 0; }
  }

  _find(prefix, index) {
    try {
      const files = readdirSync(this.dir).filter((f) => new RegExp(`^${prefix}\\d+\\.png$`).test(f));
      for (const f of files) {
        const m = new RegExp(`^${prefix}(\\d+)\\.png$`).exec(f);
        if (m && parseInt(m[1], 10) === index) return join(this.dir, f);
      }
    } catch { /* fallthrough */ }
    return null;
  }

  _serveFrame(res, path, cache) {
    if (path && existsSync(path)) {
      const buf = readFileSync(path);
      // PNG sanity: signature + IEND trailer present. A half-written (torn)
      // file from a non-atomic writer would otherwise flash on decode.
      const isPng = buf.length > 12 &&
        buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
        buf.subarray(buf.length - 8, buf.length - 4).readUInt32BE(0) === 0 &&
        buf[buf.length - 4] === 0x49 && buf[buf.length - 3] === 0x45 &&
        buf[buf.length - 2] === 0x4e && buf[buf.length - 1] === 0x44;
      if (isPng) {
        if (cache) cache.buffer = buf;
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
        res.end(buf);
        return;
      }
      // torn read → serve last known good bytes (or 404 if never valid)
      if (cache && cache.buffer) {
        res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'no-cache' });
        res.end(cache.buffer);
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('frame not ready yet');
  }

  _route(req, res) {
    const url = req.url || '/';
    if (url === '/' || url === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(HTML);
    } else if (url.startsWith('/state.json')) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        latest: this._latest('frame_'),
        prog: this._latest('prog_frame_'),
        total: this.total,
        width: this.width,
        height: this.height,
      }));
    } else {
      const m = /^\/prog\/(\d+)\.png/.exec(url);
      if (m) {
        this._serveFrame(res, this._find('prog_frame_', parseInt(m[1], 10)), this._progCache);
        return;
      }
      const mm = /^\/frame\/(\d+)\.png/.exec(url);
      if (mm) {
        this._serveFrame(res, this._find('frame_', parseInt(mm[1], 10)), this._frameCache);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('not found');
    }
  }

  stop() {
    if (this.server) {
      try { this.server.close(); } catch { /* ignore */ }
      this.server = null;
    }
  }
}

export function startPreview(opts = {}) {
  const dir = opts.dir || join(__dirname, '_preview');
  const port = opts.port ?? 7890;
  const srv = new PreviewServer(dir, port);
  if (opts.total) srv.total = opts.total;
  if (opts.width) srv.width = opts.width;
  if (opts.height) srv.height = opts.height;
  return srv.start();
}

async function standaloneMain() {
  const args = process.argv.slice(2);
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--dir') opts.dir = args[++i];
    else if (args[i] === '--port') opts.port = parseInt(args[++i], 10);
    else if (args[i] === '--total') opts.total = parseInt(args[++i], 10);
    else if (args[i] === '--w') opts.width = parseInt(args[++i], 10);
    else if (args[i] === '--h') opts.height = parseInt(args[++i], 10);
  }
  const srv = startPreview(opts);
  const { spawn } = await import('node:child_process');
  if (process.env.PREVIEW_OPEN === '1' && process.platform === 'win32') {
    spawn('cmd', ['/c', 'start', `http://localhost:${srv.port}`], { stdio: 'ignore', detached: true }).unref();
  }
  process.stderr.write(`[preview] watching ${srv.dir} on http://localhost:${srv.port}\n`);
  await sleep(1000);
  process.stdin.resume();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  standaloneMain();
}