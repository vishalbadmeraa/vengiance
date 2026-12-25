#!/usr/bin/env node
const C = { R: '\x1b[31m', G: '\x1b[32m', Y: '\x1b[33m', B: '\x1b[34m', M: '\x1b[35m', C: '\x1b[36m', W: '\x1b[37m', U: '\x1b[4m', Z: '\x1b[0m' };
const E = s => { console.error(`${C.R}Error:${C.Z} ${s}`); process.exit(1); };
const LOG = s => { const d = new Date(); console.log(`${C.W}[${d.toISOString()}]${C.Z} ${s}`); };

function parseOpts(args) {
  const opts = {};
  for (let i = 0; i < args.length; i++) {
    if (args[i].startsWith('--')) {
      const k = args[i].slice(2);
      if (i + 1 < args.length && !args[i + 1].startsWith('--')) { opts[k] = args[i + 1]; i++; }
      else { opts[k] = true; }
    }
  }
  return opts;
}

async function loadSceneConfig(path) {
  const fs = await import('fs');
  const raw = fs.readFileSync(path, 'utf-8');
  return JSON.parse(raw);
}

const cmd = process.argv[2];
const args = process.argv.slice(3);
const opts = parseOpts(args);

(async () => {
try {

switch (cmd) {

case 'genre': {
  const prompt = args.filter(a => !a.startsWith('--')).join(' ');
  if (!prompt) E('Usage: vengiance genre "<film concept>" [--brief] [--image] [--audio]');
  const { composeGenre, detectGenreBlend } = await import('./genres/orchestrator.js');
  const { listGenres } = await import('./genres/genre-library.js');
  const { blendLabel } = await import('./genres/genre-detector.js');
  LOG(`${C.Y}Genre intelligence${C.Z}: ${C.C}${blendLabel(prompt)}${C.Z}`);
  const plan = composeGenre(prompt);
  console.log(C.G + 'Grade  ' + C.Z, JSON.stringify(plan.profile.grade));
  console.log(C.G + 'Palette' + C.Z, plan.profile.palette.bg, `fg=${plan.profile.palette.fg}`, `accents=${plan.profile.palette.accents.join(',')}`);
  console.log(C.G + 'Camera ' + C.Z, plan.video.camera.moves.slice(0, 3).join(', '), '|', plan.video.camera.shots.slice(0, 3).join(', '));
  console.log(C.G + 'Pace   ' + C.Z, `${plan.profile.pacing.shotSeconds[0]}-${plan.profile.pacing.shotSeconds[1]}s/shots, ${plan.profile.pacing.cutsPerMinute} cuts/min`);
  console.log(C.G + 'Music  ' + C.Z, plan.audio.musicPalette.join(', '));
  console.log(C.G + 'SFX    ' + C.Z, plan.audio.sfx.join(', '));
  console.log(C.G + 'Effects' + C.Z, plan.effects.stack.join(', '));
  console.log(C.G + 'Arche  ' + C.Z, `${plan.video.archetype.title} — ${plan.video.archetype.beats.join(' ')}`);
  if (plan.objects.packId) {
    const o = plan.objects;
    console.log('\n' + C.M + `── Set dressing: ${o.pack.title} (${o.coverage.coveragePct}% generatable today)` + C.Z);
    console.log(C.G + 'Env    ' + C.Z, `sky=${o.pack.sky}, light=${o.pack.light}, audioBed=${o.pack.audioBed.join(',')}`);
    console.log(C.G + 'Objects' + C.Z, o.objects.map(x => `${x.name} ×${x.count} [${x.gen}]`).join(', '));
    if (o.creatures.length) console.log(C.G + 'Creat  ' + C.Z, o.creatures.map(x => `${x.name} ×${x.count} [${x.gen}]`).join(', '));
    if (o.coverage.missing.length) console.log(C.Y + 'Missing' + C.Z, o.coverage.missing.join(', '), '(need new generators — the honest gap)');
  }
  if (opts.brief) {
    console.log('\n' + C.M + '── FILM BRIEF (6-block, model-ready) ──' + C.Z);
    console.log(plan.brief.filmBrief);
  }
  break;
}

case 'render': {
  const [configPath, outputPath, w, h] = args.filter(a => !a.startsWith('--'));
  if (!configPath) E('Usage: vengiance render <config.json> [output.png] [w] [h]');
  const width = parseInt(w) || 1920;
  const height = parseInt(h) || 1080;
  const output = outputPath || 'output.png';
  const time = parseFloat(opts.time) || 14;
  const seed = parseInt(opts.seed) || 42;
  const rendererName = String(opts.renderer || 'raymarch').toLowerCase();
  if (rendererName !== 'raymarch' && rendererName !== 'pathtracer') E(`Unknown --renderer "${opts.renderer}" (supported: raymarch, pathtracer)`);

  LOG(`${C.Y}Loading config${C.Z} ${configPath}`);
  const config = await loadSceneConfig(configPath);
  const { composeScene } = await import('./scene-composer.js');
  const { createRNG } = await import('./core/rng.js');
  const { savePNG } = await import('./output/image.js');
  const skyMod = await import('./assets/sky.js');
  const getSunDirection = skyMod.getSunDirection;
  const getSunColor = skyMod.getSunColor;

  LOG(`${C.Y}Composing scene${C.Z} (time=${time}, seed=${seed})`);
  const rng = createRNG(seed);
  const composed = composeScene(config, rng);

  const { RayMarchRenderer } = await import('./core/renderer.js');
  const { applyFullPipeline, createDefaultPipeline } = await import('./wrappers/full-pipeline.js');
  const renderer = new RayMarchRenderer(width, height);
  if (config.render) {
    if (config.render.maxSteps) renderer.maxSteps = config.render.maxSteps;
    if (config.render.surfaceDist) renderer.surfaceDist = config.render.surfaceDist;
  }

  const timeOfDay = (config.sky && config.sky.timeOfDay) || 14;
  if (getSunDirection) renderer.sunDir = getSunDirection(timeOfDay);
  if (getSunColor) renderer.sunColor = getSunColor(timeOfDay);
  if (config.sky && config.sky.color) renderer.skyColor = config.sky.color;
  if (config.fog) {
    if (config.fog.color) renderer.fogColor = config.fog.color;
    if (config.fog.density) renderer.fogDensity = config.fog.density;
  }
  if (config.lighting) {
    if (config.lighting.sunIntensity) renderer.sunIntensity = config.lighting.sunIntensity;
    if (config.lighting.ambientIntensity) renderer.ambientIntensity = config.lighting.ambientIntensity;
  }

  const camPos = config.camera ? config.camera.position : [0, 2, 8];
  const camTarget = config.camera ? config.camera.target : [0, 0, 0];
  const camFov = config.camera ? config.camera.fov : 50;
  LOG(`${C.Y}Rendering${C.Z} ${width}x${height} (PBR + shadows + AO)...`);
  let rawPixels;
  let depth;
  if (rendererName === 'pathtracer') {
    const { renderScene } = await import('./core/pathtracer.js');
    const spp = parseInt(opts.spp) || 16;
    LOG(`${C.Y}PathTracer${C.Z} spp=${spp}`);
    const out = renderScene(composed.getSDF, composed.getMaterial, camPos, camTarget, camFov, width, height, spp);
    rawPixels = out.pixels;
    depth = out.depth;
  } else {
    const out = renderer.render(composed.getSDF, composed.getMaterial, camPos, camTarget, camFov, composed.scene.lights || [], composed.getNormal);
    rawPixels = out.pixels;
    depth = out.depth;
  }

  const pipelineConfig = createDefaultPipeline();
  pipelineConfig.toneMap = 'aces';
  pipelineConfig.gamma = 2.2;
  pipelineConfig.bloom = { threshold: 0.6, intensity: 0.25, radius: 5 };
  pipelineConfig.colorGrade = { contrast: 1.15, saturation: 1.1, brightness: 1.0, temperature: 0.05, shadows: [0.95, 0.95, 1.0], highlights: [1.0, 0.98, 0.95] };
  pipelineConfig.vignette = { intensity: 0.25, radius: 0.85 };
  if (opts.postprocess === 'off') {
    LOG(`${C.Y}Postprocess${C.Z} disabled`);
  } else {
    LOG(`${C.Y}Postprocessing${C.Z} (bloom, color grade, tone map, vignette)...`);
  }
  const processed = opts.postprocess === 'off' ? renderer.toBuffer(rawPixels) : applyFullPipeline(rawPixels, width, height, pipelineConfig);
  await savePNG(processed, width, height, output);
  LOG(`${C.G}Done${C.Z} — ${output}`);
  break;
}

case 'preview': {
  const [configPath, portStr] = args.filter(a => !a.startsWith('--'));
  const fullscreen = opts.fullscreen !== 'false';
  if (!configPath) E('Usage: vengiance preview <config.json> [port]');
  const port = parseInt(portStr) || 3000;
  const http = await import('http');
  const pathM = await import('path');
  const fsM = await import('fs');
  const config = await loadSceneConfig(configPath);
  const { fileURLToPath } = await import('url');
  const __filename = fileURLToPath(import.meta.url);
  const __dirname = pathM.dirname(__filename);
  const assetsDir = pathM.join(__dirname, 'assets');

  const { generatePreviewHTML } = await import('./render/three-adapter.js');
  const html = generatePreviewHTML(config, { port, fullscreen });

  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    // Serve assets (GLTF models, textures, etc.)
    if (url.startsWith('/assets/')) {
      const filePath = pathM.join(assetsDir, url.replace('/assets/', ''));
      try {
        const data = fsM.readFileSync(filePath);
        const ext = pathM.extname(filePath).toLowerCase();
        const types = {'.gltf':'model/gltf+json','.bin':'application/octet-stream','.glb':'model/gltf+json','.jpg':'image/jpeg','.jpeg':'image/jpeg','.png':'image/png','.webp':'image/webp'};
        res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream' });
        res.end(data);
      } catch(e) { res.writeHead(404); res.end('Not found: ' + url); }
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'text/html',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
      'Pragma': 'no-cache',
      'Expires': '0'
    });
    res.end(html);
  });
  server.listen(port, () => {
    console.log(`\n  ${C.G}VENGIANCE Preview${C.Z}`);
    console.log(`  ${C.U}http://localhost:3000${C.Z}\n`);
    console.log(`  Config: ${C.Y}${configPath}${C.Z}`);
    console.log(`  Assets: ${C.Y}${assetsDir}${C.Z}`);
  });
  break;
}

case 'animate': {
  const [configPath, outputPath, durStr, fpsStr] = args.filter(a => !a.startsWith('--'));
  if (!configPath || !outputPath) E('Usage: vengiance animate <config.json> <output.mp4> [duration] [fps]');
  const duration = parseFloat(durStr) || 10;
  const fps = parseInt(fpsStr) || 30;
  const totalFrames = duration * fps;

  LOG(`${C.Y}Loading config${C.Z} ${configPath}`);
  const config = await loadSceneConfig(configPath);
  const { renderVideo } = await import('./output/video.js');

  const { RayMarchRenderer } = await import('./core/renderer.js');
  const { Camera, Timeline } = await import('./index.js');
  const { createRNG } = await import('./core/rng.js');
  const renderer = new RayMarchRenderer(1920, 1080);

  LOG(`${C.Y}Animating${C.Z} ${duration}s at ${fps}fps (${totalFrames} frames)`);
  const frames = [];
  for (let i = 0; i < totalFrames; i++) {
    const t = i / fps;
    const timeline = new Timeline();
    timeline.setTime(t);
    const cam = new Camera('main');
    cam.orbit(t * 0.2, 6, 1.5);
    const composed = await import('./scene-composer.js').then(m => m.composeScene(config, createRNG(42)));
    const pixels = renderer.render(composed.getSDF, composed.getMaterial, cam.position, cam.target, cam.fov);
    frames.push(pixels);
    if (i % Math.max(1, Math.floor(totalFrames / 20)) === 0) {
      const pct = ((i / totalFrames) * 100).toFixed(1);
      process.stdout.write(`\r  ${C.C}[${'='.repeat(Math.floor(i / totalFrames * 20))}${' '.repeat(20 - Math.floor(i / totalFrames * 20))}]${C.Z} ${pct}%`);
    }
  }
  process.stdout.write(`\r  ${C.C}[${'='.repeat(20)}]${C.Z} 100%\n`);
  await renderVideo(frames, 1920, 1080, fps, outputPath);
  LOG(`${C.G}Done${C.Z} — ${outputPath}`);
  break;
}

case 'list-assets': {
  const assets = {
    trees: ['pine', 'oak', 'birch', 'willow', 'palm', 'redwood', 'maple', 'cherry', 'cypress', 'baobab'],
    grasses: ['short', 'tall', 'wild', 'moss', 'fern', 'reed', 'bamboo'],
    rocks: ['granite', 'limestone', 'basalt', 'sandstone', 'marble', 'slate', 'quartz'],
    skyPresets: ['clear', 'cloudy', 'sunset', 'night', 'storm', 'foggy', 'aurora'],
    waterTypes: ['still', 'ripple', 'ocean', 'river', 'pond', 'waterfall'],
    animals: ['deer', 'rabbit', 'fox', 'bird', 'butterfly', 'fish', 'frog', 'owl', 'squirrel', 'hawk']
  };
  console.log(`\n  ${C.B}VENGIANCE — Available Assets${C.Z}\n`);
  for (const [cat, items] of Object.entries(assets)) {
    console.log(`  ${C.Y}${cat}${C.Z}: ${items.map(s => `${C.W}${s}${C.Z}`).join(', ')}`);
  }
  console.log();
  break;
}

case 'defaults': {
  const outputPath = args.filter(a => !a.startsWith('--'))[0] || 'scene-defaults.json';
  const defaults = {
    name: 'untitled-scene',
    sky: { preset: 'clear', color: [0.15, 0.25, 0.45], turbidity: 3 },
    ground: { color: [0.22, 0.38, 0.22], size: 50 },
    camera: { type: 'perspective', position: [0, 2, 8], target: [0, 0, 0], fov: 50 },
    lighting: { sunAngle: [0.6, 0.8, 0.3], ambient: 0.1, intensity: 1.2 },
    fog: { density: 0.008, color: [0.6, 0.65, 0.7] },
    trees: [],
    rocks: [],
    water: null,
    animals: [],
    wind: { speed: 0.5, direction: [1, 0, 0], turbulence: 0.2 },
    render: { width: 1920, height: 1080, maxSteps: 80, surfaceDist: 0.005 }
  };
  const fs = await import('fs');
  fs.writeFileSync(outputPath, JSON.stringify(defaults, null, 2));
  LOG(`${C.G}Defaults written${C.Z} — ${outputPath}`);
  break;
}

case 'serve': {
  const [dir, portStr] = args.filter(a => !a.startsWith('--'));
  if (!dir) E('Usage: vengiance serve <dir> [port]');
  const port = parseInt(portStr) || 4000;
  const http = await import('http');
  const path = await import('path');
  const fs = await import('fs');

  const gallery = `<html><head><title>VENGIANCE Gallery — ${dir}</title>
<style>*{margin:0;padding:0;box-sizing:border-box}body{background:#0a0a0f;color:#ccc;font-family:monospace;padding:40px}h1{color:#6cf;font-size:24px;margin-bottom:8px}.sub{color:#888;margin-bottom:24px}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(320px,1fr));gap:16px}.card{background:#151520;border-radius:8px;overflow:hidden;border:1px solid #222;transition:border-color .2s}.card:hover{border-color:#6cf}img{width:100%;display:block}.info{padding:12px}.name{color:#eee;font-size:14px}.meta{color:#666;font-size:12px;margin-top:4px}</style></head><body>
<h1>VENGIANCE Gallery</h1><div class=sub>Serving: ${dir}</div><div class=grid id=g></div>
<script>const files=[${fs.readdirSync(dir).filter(f => /\.(png|jpg|jpeg|webp|gif|exr|ppm)$/i.test(f)).map(f => `"${f}"`).join(',')}];
const g=document.getElementById('g');files.forEach(f=>{const c=document.createElement('div');c.className='card';c.innerHTML='<img src="'+f+'" loading=lazy><div class=info><div class=name>'+f+'</div></div>';g.appendChild(c);});</script></body></html>`;

  http.createServer((req, res) => {
    const p = path.join(dir, req.url === '/' ? '' : decodeURIComponent(req.url));
    if (req.url === '/' || req.url === '') {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(gallery);
    } else {
      try {
        const data = fs.readFileSync(p);
        const ext = path.extname(p).toLowerCase();
        const types = { '.html': 'text/html', '.htm': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.exr': 'image/x-exr', '.ppm': 'image/x-portable-pixmap', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.bin': 'application/octet-stream', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf' };
        const ct = types[ext] || 'application/octet-stream';
        const headers = { 'Content-Type': ct, 'Cache-Control': 'no-cache, no-store, must-revalidate' };
        if (ext === '.html') headers['Cache-Control'] = 'no-cache, no-store, must-revalidate, max-age=0';
        res.writeHead(200, headers);
        res.end(data);
      } catch { res.writeHead(404); res.end('Not found'); }
    }
  }).listen(port, () => {
    console.log(`\n  ${C.G}VENGIANCE Gallery${C.Z}`);
    console.log(`  Serving: ${C.Y}${dir}${C.Z}`);
    console.log(`  ${C.U}http://localhost:3000${C.Z}\n`);
  });
  break;
}

case 'workspace': {
  const portStr = args.filter(a => !a.startsWith('--'))[0] || opts.port || '4200';
  const port = parseInt(portStr) || 4200;
  const http = await import('http');
  const { generateWorkspaceHTML } = await import('./workspace/app.js');

  LOG(`${C.Y}Building workspace${C.Z}...`);
  const html = generateWorkspaceHTML({ port });

  const fs = await import('fs');
  const path = await import('path');

  const server = http.createServer((req, res) => {
    const urlPath = req.url.split('?')[0];
    if (urlPath === '/' || urlPath === '/index.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache, no-store, must-revalidate' });
      res.end(html);
    } else {
      const filePath = path.join(process.cwd(), urlPath);
      try {
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          const data = fs.readFileSync(filePath);
          const ext = path.extname(filePath).toLowerCase();
          const types = { 
            '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', 
            '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', 
            '.mp3': 'audio/mpeg' 
          };
          const ct = types[ext] || 'application/octet-stream';
          res.writeHead(200, { 'Content-Type': ct, 'Cache-Control': 'no-cache' });
          res.end(data);
          return;
        }
      } catch (e) { /* non-fatal */ }
      res.writeHead(404);
      res.end('Not found');
    }
  });
  server.listen(port, () => {
    console.log(`\n  ${C.B}VENGIANCE${C.Z} ${C.W}v0.3.0${C.Z} ${C.C}— Creator Workspace${C.Z}`);
    console.log(`  ${C.U}http://localhost:3000${C.Z}\n`);
    console.log(`  ${C.Y}26 Panels${C.Z}: Viewport, Properties, Node Editor, Timeline, Console, AI, Graph, Dope Sheet, Shader, Color, Audio Mixer, Piano Roll, Image, Video Seq, Geo Nodes, Particles, Sculpt, Spreadsheet, Code, UV, Game, Blueprint, File Browser, Script Console, Menu, Assets`);
    console.log(`  ${C.Y}12 Workspaces${C.Z}: Layout, Model, Sculpt, Shading, Animate, Audio, Video, Color, Script, Game, Nodes, Blueprint`);
    console.log(`  ${C.Y}Shortcuts${C.Z}: F1=help, F5=render, Ctrl+1-9=panels, Alt+1-9=panels, Shift+1-3=panels\n`);
  });
  break;
}

case 'help':
default: {
  console.log(`
  ${C.B}VENGIANCE${C.Z} ${C.W}v0.2.0${C.Z} ${C.C}— Deterministic Reality Generator${C.Z}

  ${C.Y}Commands${C.Z}

    ${C.G}render${C.Z} <config.json> [output.png] [w] [h]
      Render a single frame to PNG
      --time 14    time of day (0-24)
      --seed 42    rng seed
      --renderer raymarch|pathtracer (default: raymarch)
      --spp 16     path-tracer samples per pixel (pathtracer only)

    ${C.G}preview${C.Z} <config.json> [port]
      Start interactive 3D preview (Three.js)

    ${C.G}animate${C.Z} <config.json> <output.mp4> [duration] [fps]
      Render full video animation

    ${C.G}list-assets${C.Z}
      Show all available asset templates

    ${C.G}defaults${C.Z} [output.json]
      Generate default scene config

    ${C.G}serve${C.Z} <dir> [port]
      Serve rendered outputs as gallery

    ${C.G}workspace${C.Z} [port]
      Launch full creator workspace (26 panels, 12 workspaces, full engine)

    ${C.G}genre${C.Z} "<film concept>" [--brief]
      Zero-model genre intelligence: palette, grade, camera, pace, music, SFX,
      effects + 6-block film brief per the 9-genre library

    ${C.G}help${C.Z}
      Show this help

  ${C.Y}Examples${C.Z}
    vengiance render scene.json output.png 1920 1080
    vengiance preview scene.json 8080
    vengiance animate scene.json movie.mp4 30 60
    vengiance workspace 4200
    vengiance list-assets
    vengiance defaults my-scene.json
    vengiance serve ./renders 5000
  `);
  break;
}

}
} catch (e) {
  E(e.message);
}
})();
