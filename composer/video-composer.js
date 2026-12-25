import { PipelineGraph } from './pipeline-graph.js';

let sceneCounter = 0, elementCounter = 0, keyframeCounter = 0;

const EASING_FNS = {
  linear: t => t,
  easeIn: t => t * t,
  easeOut: t => t * (2 - t),
  easeInOut: t => t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t,
  bounce: t => t < 1 / 2.75 ? 7.5625 * t * t : t < 2 / 2.75 ? 7.5625 * (t -= 1.5 / 2.75) * t + 0.75 : t < 2.5 / 2.75 ? 7.5625 * (t -= 2.25 / 2.75) * t + 0.9375 : (t -= 2.625 / 2.75) * 7.5625 * t + 0.984375,
  elastic: t => Math.pow(2, -10 * t) * Math.sin((t - 0.075) * (2 * Math.PI) / 0.3) + 1,
};

const TRANSITION_SHADERS = {
  fade: (p, ctx) => ctx.globalAlpha = 1 - p,
  dissolve: (p, ctx, w, h) => { const d = ctx.getImageData(0, 0, w, h), t = p * 255; for (let i = 3; i < d.data.length; i += 4) if (Math.random() * 255 < t) d.data[i] = 0; ctx.putImageData(d, 0, 0); },
  slide: (p, ctx, w, h, dir = 'left') => ctx.translate(dir === 'left' ? -p * w : p * w, 0),
  wipe: (p, ctx, w, h, dir = 'left') => { ctx.beginPath(); ctx.rect(0, 0, dir === 'left' ? (1 - p) * w : p * w, h); ctx.clip(); },
  zoom: (p, ctx, w, h) => { const s = 1 + p * 2; ctx.translate(w / 2, h / 2); ctx.scale(s, s); ctx.translate(-w / 2, -h / 2); },
};

const DEFAULT_FPS = 30, DEFAULT_WIDTH = 1920, DEFAULT_HEIGHT = 1080;

function uid(prefix) {
  const n = prefix === 'scene' ? ++sceneCounter : prefix === 'elem' ? ++elementCounter : ++keyframeCounter;
  return `${prefix}_${n}_${Date.now().toString(36)}`;
}

function interpolateValue(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((v, i) => v + (b[i] ?? v - v) * t);
  return t < 0.5 ? a : b;
}

function resolveKeyframes(keyframes, time) {
  if (!keyframes?.length) return null;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (keyframes.length === 1 || time <= sorted[0].time) return sorted[0].value;
  if (time >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].value;
  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i], b = sorted[i + 1];
    if (time >= a.time && time <= b.time) {
      const fn = EASING_FNS[a.easing || 'linear'] || EASING_FNS.linear;
      return interpolateValue(a.value, b.value, fn((time - a.time) / (b.time - a.time)));
    }
  }
  return sorted[sorted.length - 1].value;
}

export function frameToTime(frame, fps = DEFAULT_FPS) { return frame / fps; }
export function timeToFrame(time, fps = DEFAULT_FPS) { return Math.round(time * fps); }

export class VideoComposer {
  constructor(fps = DEFAULT_FPS, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT) {
    this.fps = fps; this.width = width; this.height = height;
    this.scenes = new Map(); this.elements = new Map();
    this.keyframes = new Map(); this.transitions = new Map();
    this.sceneOrder = [];
  }

  addScene(duration, name = '') {
    const id = uid('scene');
    this.scenes.set(id, { id, name, duration, elements: [] });
    this.sceneOrder.push(id);
    return id;
  }

  addElement(sceneId, type, props = {}, startTime = 0, duration = Infinity) {
    if (!this.scenes.has(sceneId)) throw new Error(`Scene ${sceneId} not found`);
    const id = uid('elem'), el = { id, sceneId, type, props, startTime, duration };
    this.elements.set(id, el); this.keyframes.set(id, {});
    this.scenes.get(sceneId).elements.push(id);
    return id;
  }

  addLayer(sceneId, type, props, startTime, duration) {
    return this.addElement(sceneId, type, props, startTime, duration);
  }

  removeElement(elementId) {
    const el = this.elements.get(elementId);
    if (!el) return false;
    const scene = this.scenes.get(el.sceneId);
    if (scene) scene.elements = scene.elements.filter(e => e !== elementId);
    this.elements.delete(elementId); this.keyframes.delete(elementId);
    return true;
  }

  addKeyframe(elementId, property, time, value, easing = 'linear') {
    if (!this.elements.has(elementId)) throw new Error(`Element ${elementId} not found`);
    const kfs = this.keyframes.get(elementId);
    if (!kfs[property]) kfs[property] = [];
    const kf = { id: uid('kf'), property, time, value, easing };
    kfs[property].push(kf);
    return kf.id;
  }

  addTransition(fromSceneId, toSceneId, type = 'fade', duration = 0.5, params = {}) {
    const id = `trans_${fromSceneId}_${toSceneId}`;
    this.transitions.set(id, { id, fromSceneId, toSceneId, type, duration, params });
    return id;
  }

  addText(sceneId, text, props = {}, startTime = 0, duration = Infinity) {
    return this.addElement(sceneId, 'text', { text, fontFamily: 'Helvetica', fontSize: 48, fontWeight: '400', color: '#ffffff', textAlign: 'center', letterSpacing: 0, lineHeight: 1.2, ...props }, startTime, duration);
  }

  addRect(sceneId, props = {}, startTime = 0, duration = Infinity) {
    return this.addElement(sceneId, 'rect', props, startTime, duration);
  }

  addCircle(sceneId, props = {}, startTime = 0, duration = Infinity) {
    return this.addElement(sceneId, 'circle', props, startTime, duration);
  }

  addImage(sceneId, src, props = {}, startTime = 0, duration = Infinity) {
    return this.addElement(sceneId, 'image', { src, ...props }, startTime, duration);
  }

  addVideo(sceneId, src, props = {}, startTime = 0, duration = Infinity) {
    return this.addElement(sceneId, 'video', { src, ...props }, startTime, duration);
  }

  addGradient(sceneId, colors, props = {}, startTime = 0, duration = Infinity) {
    return this.addElement(sceneId, 'gradient', { colors, ...props }, startTime, duration);
  }

  getTimeline() {
    const scenes = this.sceneOrder.map(id => {
      const scene = this.scenes.get(id);
      const elements = scene.elements.map(eid => {
        const el = this.elements.get(eid);
        const kfs = this.keyframes.get(eid) || {};
        return { ...el, keyframes: Object.fromEntries(Object.entries(kfs).map(([p, kl]) => [p, [...kl].sort((a, b) => a.time - b.time)])) };
      });
      return { ...scene, elements };
    });
    const transitions = Array.from(this.transitions.values());
    let currentTime = 0;
    const timeline = [];
    for (const scene of scenes) {
      timeline.push({ type: 'scene', sceneId: scene.id, name: scene.name, duration: scene.duration, startTime: currentTime });
      currentTime += scene.duration;
      const trans = transitions.find(t => t.fromSceneId === scene.id);
      if (trans) timeline.push({ type: 'transition', from: scene.id, to: trans.toSceneId, transitionType: trans.type, duration: trans.duration, params: trans.params, startTime: currentTime - trans.duration });
    }
    return { fps: this.fps, width: this.width, height: this.height, scenes, transitions, timeline, duration: currentTime };
  }

  renderTimeline() { return this.getTimeline(); }

  toJSON() {
    const d = this.getTimeline();
    return JSON.stringify({ fps: d.fps, width: d.width, height: d.height, scenes: d.scenes, transitions: d.transitions, sceneOrder: this.sceneOrder, elements: Array.from(this.elements.values()), keyframes: Array.from(this.keyframes.entries()).map(([eid, kfs]) => [eid, kfs]) }, null, 2);
  }

  exportAsJSON() { return this.toJSON(); }

  static fromJSON(json) {
    const data = typeof json === 'string' ? JSON.parse(json) : json;
    const c = new VideoComposer(data.fps || DEFAULT_FPS, data.width || DEFAULT_WIDTH, data.height || DEFAULT_HEIGHT);
    c.sceneOrder = data.sceneOrder || [];
    for (const raw of data.scenes || []) c.scenes.set(raw.id, { ...raw, elements: [] });
    for (const el of data.elements || []) { c.elements.set(el.id, { ...el }); const s = c.scenes.get(el.sceneId); if (s && !s.elements.includes(el.id)) s.elements.push(el.id); }
    for (const [eid, kfs] of data.keyframes || []) c.keyframes.set(eid, kfs || {});
    for (const trans of data.transitions || []) c.transitions.set(trans.id, { ...trans });
    return c;
  }

  static importFromJSON(json) { return VideoComposer.fromJSON(json); }

  resolveElementProps(el, sceneTime) {
    const relativeTime = sceneTime - el.startTime;
    const kfs = this.keyframes.get(el.id) || {};
    const resolved = { ...el.props };
    for (const [prop, kfList] of Object.entries(kfs)) {
      const val = resolveKeyframes(kfList, relativeTime);
      if (val !== null) resolved[prop] = val;
    }
    const transform = {};
    for (const prop of ['x', 'y', 'position', 'rotation', 'scale', 'scaleX', 'scaleY', 'opacity']) {
      if (resolved[prop] !== undefined) transform[prop] = resolved[prop];
    }
    if (Object.keys(transform).length > 0) resolved.transform = transform;
    return { ...el, props: resolved };
  }

  getElementAtTime(time) {
    const timeline = this.getTimeline();
    let accumulated = 0;
    for (const scene of timeline.scenes) {
      const sceneStart = accumulated, sceneEnd = accumulated + scene.duration;
      if (time >= sceneStart && time < sceneEnd) {
        const sceneTime = time - sceneStart;
        return { scene, sceneTime, elements: scene.elements.map(el => this.resolveElementProps(el, sceneTime)).filter(Boolean) };
      }
      accumulated += scene.duration;
    }
    return null;
  }
}

export function composeVideo(operations, context = {}) {
  const graph = new PipelineGraph();
  const composer = new VideoComposer(context.fps || DEFAULT_FPS, context.width || DEFAULT_WIDTH, context.height || DEFAULT_HEIGHT);

  const handlers = {
    scene: op => composer.addScene(op.duration, op.name),
    text: op => { const s = op.sceneId || composer.sceneOrder.at(-1); composer.addText(s, op.text, op.props, op.startTime || 0, op.duration); },
    image: op => { const s = op.sceneId || composer.sceneOrder.at(-1); composer.addImage(s, op.src, op.props, op.startTime || 0, op.duration); },
    video: op => { const s = op.sceneId || composer.sceneOrder.at(-1); composer.addVideo(s, op.src, op.props, op.startTime || 0, op.duration); },
    rect: op => { const s = op.sceneId || composer.sceneOrder.at(-1); composer.addRect(s, op.props, op.startTime || 0, op.duration); },
    circle: op => { const s = op.sceneId || composer.sceneOrder.at(-1); composer.addCircle(s, op.props, op.startTime || 0, op.duration); },
    gradient: op => { const s = op.sceneId || composer.sceneOrder.at(-1); composer.addGradient(s, op.colors || [], op.props, op.startTime || 0, op.duration); },
    keyframe: op => composer.addKeyframe(op.elementId, op.property, op.time, op.value, op.easing || 'linear'),
    transition: op => composer.addTransition(op.fromSceneId, op.toSceneId, op.type || 'fade', op.duration || 0.5, op.params || {}),
  };

  for (const op of operations) {
    if (handlers[op.type]) handlers[op.type](op);
    else graph.addNode(op.type, op);
  }

  const result = { composer, timeline: composer.getTimeline() };
  return context.renderTarget === 'graph' ? graph.execute(result) : result;
}

function makeIntroOutro(config, mode) {
  const composer = new VideoComposer(config.fps, config.width, config.height);
  const isIntro = mode === 'intro';
  const duration = config.duration || (isIntro ? 4 : 5);
  const title = config.title || (isIntro ? 'VENGIANCE' : 'Thank You');
  const subtitle = config.subtitle || '';
  const bg = config.backgroundColor || '#0a0a0f';
  const scene = composer.addScene(duration, isIntro ? 'intro' : 'outro');

  composer.addRect(scene, { fill: bg, x: 0, y: 0, width: composer.width, height: composer.height });

  const titleEl = composer.addText(scene, title, { fontFamily: config.fontFamily || 'Helvetica', fontSize: isIntro ? 72 : 64, fontWeight: '700', color: config.color || '#ffffff', textAlign: 'center', x: composer.width / 2, y: composer.height / 2 - (isIntro ? 40 : 30) });
  composer.addKeyframe(titleEl, 'opacity', 0, 0, 'easeIn');
  composer.addKeyframe(titleEl, 'opacity', isIntro ? 0.5 : 0.8, 1, 'easeOut');
  composer.addKeyframe(titleEl, 'scale', 0, isIntro ? 0.8 : 1.2, 'easeIn');
  composer.addKeyframe(titleEl, 'scale', isIntro ? 0.5 : 0.8, 1, 'easeOut');
  if (!isIntro) { composer.addKeyframe(titleEl, 'opacity', duration - 1, 1); composer.addKeyframe(titleEl, 'opacity', duration, 0, 'easeIn'); }

  if (subtitle) {
    const subEl = composer.addText(scene, subtitle, { fontFamily: config.fontFamily || 'Helvetica', fontSize: isIntro ? 28 : 24, fontWeight: '300', color: config.subtitleColor || '#aaaaaa', textAlign: 'center', x: composer.width / 2, y: composer.height / 2 + 30 });
    const fadeInStart = isIntro ? 0.5 : 0.5;
    const fadeInEnd = isIntro ? 1.2 : 1.5;
    composer.addKeyframe(subEl, 'opacity', fadeInStart, 0);
    composer.addKeyframe(subEl, 'opacity', fadeInEnd, 1, 'easeOut');
    if (!isIntro) { composer.addKeyframe(subEl, 'opacity', duration - 1, 1); composer.addKeyframe(subEl, 'opacity', duration, 0, 'easeIn'); }
  }

  if (isIntro && config.showBranding !== false) {
    const brandEl = composer.addGradient(scene, [config.accentColor || '#ff3366', config.secondaryColor || '#33ccff'], { x: composer.width / 2 - 80, y: composer.height - 60, width: 160, height: 4 });
    composer.addKeyframe(brandEl, 'opacity', 0, 0); composer.addKeyframe(brandEl, 'opacity', 0.3, 1, 'easeOut');
    composer.addKeyframe(brandEl, 'scaleX', 0, 0, 'easeOut'); composer.addKeyframe(brandEl, 'scaleX', 0.3, 1, 'easeIn');
  }

  if (!isIntro) {
    if (config.cta) {
      const ctaEl = composer.addRect(scene, { fill: config.accentColor || '#ff3366', x: composer.width / 2 - 100, y: composer.height / 2 + 80, width: 200, height: 50, rx: 8 });
      composer.addKeyframe(ctaEl, 'opacity', 1, 0); composer.addKeyframe(ctaEl, 'opacity', 2, 1, 'easeOut');
      composer.addKeyframe(ctaEl, 'scale', 1, 0.9, 'easeOut'); composer.addKeyframe(ctaEl, 'scale', 2, 1, 'easeIn');
      const ctaTextEl = composer.addText(scene, config.cta, { fontFamily: config.fontFamily || 'Helvetica', fontSize: 18, fontWeight: '600', color: '#ffffff', textAlign: 'center', x: composer.width / 2, y: composer.height / 2 + 108 });
      composer.addKeyframe(ctaTextEl, 'opacity', 1, 0); composer.addKeyframe(ctaTextEl, 'opacity', 2, 1, 'easeOut');
    }
    if (config.links) config.links.forEach((link, i) => {
      const linkEl = composer.addText(scene, link.text || link.url, { fontFamily: config.fontFamily || 'Helvetica', fontSize: 16, fontWeight: '300', color: config.linkColor || '#66aaff', textAlign: 'center', x: composer.width / 2, y: composer.height - 60 - (config.links.length - 1 - i) * 30 });
      composer.addKeyframe(linkEl, 'opacity', 2 + i * 0.3, 0); composer.addKeyframe(linkEl, 'opacity', 3 + i * 0.3, 1, 'easeOut');
    });
  }

  return composer;
}

export function generateIntro(config = {}) { return makeIntroOutro(config, 'intro'); }
export function generateOutro(config = {}) { return makeIntroOutro(config, 'outro'); }
