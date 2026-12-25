import { splitSections, extractTimeline, extractAudioEvents, parseIntent } from '../../../lib/prompt-simulator/parser'
import { expandIntent, mulberry32, hashString } from '../../../lib/prompt-simulator/expansion'
import { calibrate } from '../../../lib/prompt-simulator/calibrator'
import { planAll } from '../../../lib/prompt-simulator/planners'
import type { SceneIntent } from '../../../lib/prompt-simulator/types'

export type BlockKey = 'REF'|'GENRE'|'STYLE'|'LOCK'|'STATE'|'SHOT'|'ACTION'|'AUDIO'|'LIGHT'|'NEG'|'EDIT'
export type VengianceChannel = 'video'|'image'|'audio'|'game'|'scene3d'
export interface BlockTrigger {
  block: BlockKey
  engines: string[]
  channels: VengianceChannel[]
  lexiconKeys: string[]
  fallback: string
  variationAxes: string[]
}
export const BLOCK_TRIGGERS: Record<BlockKey, BlockTrigger> = {
  REF:   { block:'REF',   engines:['character-bible','character-locker','image-generation'], channels:['image','video'], lexiconKeys:['character','sheet','ref'], fallback:'character-sheets/*.png', variationAxes:['cloth','palette','height'] },
  GENRE: { block:'GENRE', engines:['story-engine','mood-router'], channels:['video','audio'], lexiconKeys:['PG','fantasy','anime','horror','suspense'], fallback:'PG-rated', variationAxes:['genre','mood'] },
  STYLE: { block:'STYLE', engines:['lighting-engine','vfx-engine','rust-image'], channels:['video','image'], lexiconKeys:['cel-shaded','hard-edged','film grain','24fps','twos'], fallback:'STYLE_LOCK_INDIA', variationAxes:['kelvin','saturation','grain'] },
  LOCK:  { block:'LOCK',  engines:['character-bible','height-matrix','physics-engine','world-continuity'], channels:['video','scene3d','game'], lexiconKeys:['KAVI','SINGER','BHOLA','MAA','HEIGHT MATRIX','170cm','firmly seated'], fallback:'LOCK verbatim', variationAxes:['height','build','grounding','placement'] },
  STATE: { block:'STATE', engines:['world-continuity','scene-composer','continuity-checker'], channels:['video','scene3d'], lexiconKeys:['CONTINUES','E1-','predawn','dawn','night','lane','ghat'], fallback:'carry-over sandwich', variationAxes:['timeOfDay','weather','location'] },
  SHOT:  { block:'SHOT',  engines:['camera-director','remotion-bridge'], channels:['video','scene3d'], lexiconKeys:['static','push-in','tracking','orbit','crane','whip pan','wide','medium'], fallback:'static medium', variationAxes:['size','angle','movement'] },
  ACTION:{ block:'ACTION',engines:['performance-rig','physics-engine','vfx-engine'], channels:['video','game'], lexiconKeys:['feet planted','palm flat','THUMP','steps','shadow','cart wheels'], fallback:'one clear action per [0s][mid][end]', variationAxes:['contact','force','timing'] },
  AUDIO: { block:'AUDIO', engines:['audio-director','edge-tts','vengiance-audio'], channels:['audio','video'], lexiconKeys:['HINDI','tanpura','humming','[0s]','NO SPOKEN WORDS','whisper','Jaago'], fallback:'bed + 0-2 accents + optional Hindi TTS', variationAxes:['voice','sfx','music','silence'] },
  LIGHT: { block:'LIGHT', engines:['lighting-engine','post-processing'], channels:['video','image','scene3d'], lexiconKeys:['gold','indigo','hard cel shadows','morning sun','neel','amber'], fallback:'gold dawn / hard cel shadows', variationAxes:['kelvin','exposure','haze','vignette'] },
  NEG:   { block:'NEG',   engines:['quality-scorer','post-processing','rust-image'], channels:['video','image'], lexiconKeys:['no 3D','no CGI','no floating','no levitating','heights as specified','no English text'], fallback:'anime NEG block', variationAxes:['constraint','grounding','proportions'] },
  EDIT:  { block:'EDIT',  engines:['remotion-bridge','ffmpeg-mux'], channels:['video'], lexiconKeys:['hold','2 frames','cut','post'], fallback:'hold 2 frames', variationAxes:['timing','transition'] },
}

export interface DeepPrompt {
  id: string
  raw: string
  duration: number
  fps: number
  sections: Partial<Record<BlockKey,string>>
  intent: SceneIntent
  timeline: ReturnType<typeof extractTimeline>
  audio: ReturnType<typeof extractAudioEvents>
  triggers: BlockTrigger[]
  missing: BlockKey[]
  depth: number
  channels: VengianceChannel[]
  engines: string[]
}

const REQ: BlockKey[] = ['STYLE','LOCK','STATE','SHOT','ACTION','AUDIO','LIGHT','NEG']

export function parseDeepPrompt(raw: string): DeepPrompt {
  const id = (raw.match(/\[E\d+[-\d]*\s*·\s*\d+(?:\.\d+)?s\]/)?.[0] ?? raw.slice(0,24)).trim()
  const { sections, preamble } = splitSections(raw)
  const norm: Partial<Record<BlockKey,string>> = {}
  for (const [k,v] of Object.entries(sections)) norm[k as BlockKey]=v as string
  if (!norm.REF) {
    const refM = raw.match(/\[REF:[^\]]+\]/i)
    if (refM) norm.REF = refM[0]
  }
  if (!norm.GENRE && /GENRE FRAME/i.test(raw)) {
    const gM = raw.match(/GENRE FRAME:[^\n]+(?:\n[^\n]+)?/i)
    if (gM) norm.GENRE = gM[0]
  }
  if (preamble && !norm.GENRE && /PG-rated|fantasy anime/i.test(preamble)) norm.GENRE = preamble.slice(0,200)
  const intent = parseIntent(raw)
  const actionText = norm.ACTION ?? norm.SHOT ?? ''
  const audioText = norm.AUDIO ?? ''
  const timeline = extractTimeline(actionText)
  const audio = extractAudioEvents(audioText)
  const present = Object.keys(norm) as BlockKey[]
  const triggers = present.map(k=>BLOCK_TRIGGERS[k]).filter(Boolean)
  const missing = REQ.filter(k=>!present.includes(k))
  const depth = present.length / 11
  const channels = [...new Set(triggers.flatMap(t=>t.channels))] as VengianceChannel[]
  const engines = [...new Set(triggers.flatMap(t=>t.engines))]
  return { id, raw, duration: intent.duration, fps: intent.fps, sections: norm, intent, timeline, audio, triggers, missing, depth, channels, engines }
}

export interface VengianceVariation {
  seed: number
  prompt: string
  blocks: Partial<Record<BlockKey,string>>
  intent: SceneIntent
  calibration: ReturnType<typeof calibrate>
  plans: ReturnType<typeof planAll>
  triggers: BlockTrigger[]
}

export function varyPrompt(raw: string, n=4, baseSeed?: number): VengianceVariation[] {
  const seed0 = baseSeed ?? hashString(raw)
  const intent = parseIntent(raw)
  const out: VengianceVariation[] = []
  for (let i=0;i<n;i++) {
    const seed = (seed0 + i * 1009) >>>0
    const rnd = mulberry32(seed)
    const expanded = expandIntent(intent, seed)
    const calibration = calibrate(intent, expanded)
    const plans = planAll(intent, expanded, { mode:'all', width:640, height:360, fps:intent.fps, sampleRate:44100 })
    const jitter = (s: string)=> {
      const axes = ['warm','cool','dawn','dusk','rain','clear'] as const
      if (!/STYLE|LIGHT/.test(s)) return s
      const a = axes[Math.floor(rnd()*axes.length)]
      return s + ` // var:${a}:${Math.floor(rnd()*100)}`
    }
    const parsed = splitSections(raw)
    const blocks: Partial<Record<BlockKey,string>> = {}
    for (const [k,v] of Object.entries(parsed.sections)) blocks[k as BlockKey]= jitter(v as string)
    out.push({ seed, prompt: raw, blocks, intent, calibration, plans, triggers: Object.keys(blocks).map(k=>BLOCK_TRIGGERS[k as BlockKey]).filter(Boolean) })
  }
  return out
}

export function scorePromptDepth(raw: string): { depth:number; missing:BlockKey[]; present:BlockKey[]; report:string } {
  const p = parseDeepPrompt(raw)
  const present = Object.keys(p.sections) as BlockKey[]
  return {
    depth: p.depth,
    missing: p.missing,
    present,
    report: `depth ${(p.depth*100).toFixed(0)}% — ${present.join('+')} | missing: ${p.missing.join(',')||'none'} | triggers: ${p.engines.slice(0,6).join(',')} | channels: ${p.channels.join(',')}`
  }
}

export function promptToVengianceConfig(raw: string, seed=42) {
  const p = parseDeepPrompt(raw)
  const expanded = expandIntent(p.intent, seed)
  const calibration = calibrate(p.intent, expanded)
  const plans = planAll(p.intent, expanded, { mode:'all', width:640, height:360, fps:p.fps, sampleRate:44100 })
  const mid = calibration[Math.floor(calibration.length/2)] ?? calibration[0]
  return {
    id: p.id,
    duration: p.duration,
    fps: p.fps,
    depth: p.depth,
    present: Object.keys(p.sections),
    missing: p.missing,
    engines: p.engines,
    channels: p.channels,
    calibration: { vibe: mid?.vibe, resonance: mid?.resonance, feel: mid?.feel, light: mid?.light, camera: mid?.camera },
    plans: { videoOps: plans.video.ops.map(o=>o.type), imageLayers: plans.image.layers.map(l=>l.kind), audioRecipes: plans.audio.recipes.map(r=>r.gen), composer: plans.composer },
    triggers: p.triggers.map(t=>({ block:t.block, engines:t.engines.slice(0,2), channels:t.channels }))
  }
}
