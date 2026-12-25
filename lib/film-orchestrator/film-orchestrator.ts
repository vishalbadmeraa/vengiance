/**
 * FILM ORCHESTRATOR — Vengiance Multi-Engine Film Production System
 *
 * Mirrors STTICLAW's agent orchestration:
 *   User input → Intent classify → Team route → Engine dispatch → Parallel execution → Quality check → Output
 *
 * Film pipeline:
 *   Story text → Script parser → Shot list → Character lock → Continuity check
 *     → [Parallel: Env render + Char render + Audio synth]
 *     → AI video gen (with start-image chaining)
 *     → Composite (video + audio layers)
 *     → Color grade + VFX
 *     → Quality score
 *     → Final encode
 *
 * Each step triggers the right engine, passes state, and handles failures.
 * The orchestrator owns the production state — engines are stateless.
 */

import type { FilmContext, FilmEngine, FilmEngineConfig, FilmEngineResult, ProductionState, ClipResult, CharacterSheet } from './film-engine-registry'
import { FilmEngineRegistry } from './film-engine-registry'
import type { Film, Shot } from '../../../lib/film/story-engine'

// ─── Prompt Templates (from FILM-MAKING-SKILL.md §5.1, §7.6H) ────────────────

export const STYLE_LOCK_V1 = `Modern 2D digital anime, cel-shaded, hard-edged cel shadows, flat color fills, clean bold ink outlines, large expressive eyes with highlight glints, purple-gold signature palette with teal night shadows, subtle film grain, animated on twos with snappy key poses and speed lines, 24fps feel. NOT 3D render, NOT CGI.`

export const STYLE_LOCK_INDIA = `Modern 2D Indian-shonen TV anime, hand-drawn cel-shaded, flat color fills, hard-edged cel shadows, two-tone shading, clean bold ink outlines, large expressive eyes with highlight glints, painted background (hand-painted watercolor texture), animated on twos with held frames and snappy key poses, 24fps anime timing, subtle film grain. NOT 3D render, NOT CGI.`

export const NEGATIVE_BLOCK = `no 3D render, no CGI, no photorealistic skin, no volumetric lighting, no smooth gradient shading, no subsurface scattering, no realistic hair strands, no motion blur, no floating, no levitating, no text artifacts, no narration, no voice-over, no spoken words, no subtitles`

// ─── 6-Block Prompt Builder (FILM-MAKING-SKILL.md §5.1) ──────────────────────

export interface PromptBlocks {
  style: string
  scene: string
  character: string
  beats: string
  camera: string
  lightAudio: string
}

/**
 * Build the 6-block prompt from a Shot definition.
 * Order: STYLE → SCENE → CHARACTER → BEATS → CAMERA → LIGHT/AUDIO
 * Length target: 100-140 words.
 */
export function build6BlockPrompt(
  shot: Shot,
  styleLock: string = STYLE_LOCK_INDIA,
  characterBibles?: Record<string, string>
): string {
  const blocks: string[] = []

  // Block 1: STYLE (always first — models weight front hardest)
  blocks.push(styleLock)

  // Block 2: SCENE
  const setting = shot.breakdown?.setting ?? 'unknown'
  const timeOfDay = shot.breakdown?.composition ? 'day' : 'night'
  blocks.push(`[SCENE] ${shot.breakdown?.visualDescription ?? setting}, ${timeOfDay}.`)

  // Block 3: CHARACTER (verbatim bible text — never rephrase)
  if (shot.characters?.length && characterBibles) {
    const chars = shot.characters
      .map((c: any) => characterBibles[c] ?? c)
      .join(' ')
    blocks.push(`[CHARACTER] ${chars}`)
  }

  // Block 4: BEATS (point-to-point time marks)
  if (shot.beats?.length) {
    const totalSec = shot.durationFrames / 24
    const beatStrs = shot.beats.map((b: any, i: any) => {
      const t = Math.round((i / Math.max(1, shot.beats.length - 1)) * totalSec)
      return `[${t}s] ${b.label}`
    })
    blocks.push(`[BEATS] ${beatStrs.join('; ')}`)
  }

  // Block 5: CAMERA (ONE dominant move)
  blocks.push(`[CAMERA] ${shot.movement}, ${shot.size} shot.`)

  // Block 6: LIGHT/AUDIO
  const mood = shot.breakdown?.lighting?.key ?? 'neutral'
  blocks.push(`[LIGHT/AUDIO] ${mood} palette / ${shot.breakdown?.audio?.sfxTags?.join(', ') ?? 'ambience'}.`)

  return blocks.join(' ')
}

// ─── Short-Form Prompt Builder (FILM-MAKING-SKILL.md §7.6F) ───────────────────

/**
 * 3-line short-form prompt (for LTX-2.5 / Kaggle pipeline).
 * Format: ID·len | SUBJECT(action, obstacle) | one camera move
 *         Palette + key sound
 *         0s beat · mid beat · end beat
 */
export function buildShortPrompt(
  shot: Shot,
  styleLock: string = STYLE_LOCK_INDIA
): string {
  const totalSec = Math.round(shot.durationFrames / 24)
  const subject = shot.characters?.[0] ?? 'figure'
  const action = shot.breakdown?.action ?? shot.description
  const camera = `${shot.movement}, ${shot.size}`
  const mood = shot.breakdown?.lighting?.key ?? 'neutral'

  const beats = shot.beats?.length
    ? shot.beats.map((b: any, i: any) => {
        const t = Math.round((i / Math.max(1, shot.beats.length - 1)) * totalSec)
        return `${t}s ${b.label}`
      }).join(' · ')
    : `0s setup · ${Math.round(totalSec/2)}s change · ${totalSec}s end`

  return `${styleLock}\n${shot.id}·${totalSec}s ${subject}(${action}) | ${camera}\n${mood} palette\n${beats}`
}

// ─── Self-Contained Prompt Builder (FILM-MAKING-SKILL.md §7.6G) ───────────────

/**
 * Self-contained prompt with REF + LOCK + STATE + SHOT.
 * Every prompt must work independently — the model has NO memory.
 */
export function buildSelfContainedPrompt(
  shot: Shot,
  prevShotLastBeat: string | null,
  characterSheets: Map<string, CharacterSheet>,
  _styleLock: string = STYLE_LOCK_INDIA
): string {
  const parts: string[] = []

  // REF — attach character sheet image (if available)
  const mainChar = shot.characters?.[0]
  if (mainChar) {
    const sheet = characterSheets.get(mainChar)
    if (sheet?.referenceImagePath) {
      parts.push(`[REF: ${sheet.referenceImagePath}]`)
    }
  }

  // LOCK — identity lines, WORD-FOR-WORD identical in every prompt
  if (shot.characters?.length) {
    for (const charId of shot.characters) {
      const sheet = characterSheets.get(charId)
      if (sheet) {
        parts.push(`LOCK: ${sheet.lockLine}`)
      }
    }
  }

  // STATE — previous clip's last beat + where we are in the episode
  if (prevShotLastBeat) {
    parts.push(`STATE: Previous — ${prevShotLastBeat}`)
  }
  parts.push(`STATE: Scene ${shot.sceneId}, Shot ${shot.id}`)

  // SHOT — action | one camera move | light/audio + 3 beats
  const totalSec = Math.round(shot.durationFrames / 24)
  const beats = shot.beats?.length
    ? shot.beats.slice(0, 3).map((b: any, i: any) => {
        const t = Math.round((i / Math.max(1, 2)) * totalSec)
        return `[${t}s] ${b.label}`
      }).join('; ')
    : `[0s] setup; [${Math.round(totalSec/2)}s] change; [${totalSec}s] end`

  parts.push(`SHOT: ${shot.breakdown?.visualDescription ?? shot.description} | ${shot.movement}, ${shot.size} | ${shot.breakdown?.lighting?.key ?? 'neutral'} / ${shot.breakdown?.audio?.sfxTags?.join(', ') ?? 'ambience'} | ${beats}`)

  return parts.join('\n')
}

// ─── Model Router (FILM-MAKING-SKILL.md §7.6H) ────────────────────────────────

export interface ModelRoute {
  model: string
  reason: string
  maxDuration: number
  supportsDialogue: boolean
  supportsStartImage: boolean
}

const MODEL_ROUTES: Record<string, ModelRoute> = {
  'kling-3': {
    model: 'Kling 3.0 Omni',
    reason: 'Action, 2D cel, consistency, dialogue (native lip-sync)',
    maxDuration: 15,
    supportsDialogue: true,
    supportsStartImage: true,
  },
  'veo-3': {
    model: 'Veo 3.1',
    reason: 'Establishing/B-roll/painted scenery',
    maxDuration: 8,
    supportsDialogue: false,
    supportsStartImage: true,
  },
  'ltx-2.5': {
    model: 'LTX-2.5 22B Distilled',
    reason: 'Free backbone, no content-policy walls, 480p',
    maxDuration: 10,
    supportsDialogue: false,
    supportsStartImage: true,
  },
  'wan21': {
    model: 'Wan 2.1 1.3B GGUF',
    reason: 'Small video, 4-step distilled, 3.5-6GB VRAM',
    maxDuration: 6,
    supportsDialogue: false,
    supportsStartImage: false,
  },
  'tiny-sd': {
    model: 'Segmind Tiny-SD + anime LoRA',
    reason: 'Smallest image gen, <2GB VRAM',
    maxDuration: 1,
    supportsDialogue: false,
    supportsStartImage: false,
  },
  'deterministic': {
    model: 'Vengiance procedural (generate.js)',
    reason: 'No GPU, deterministic, zero VRAM',
    maxDuration: 30,
    supportsDialogue: false,
    supportsStartImage: false,
  },
}

/**
 * Route a shot to the best model based on content characteristics.
 * Mirrors STTICLAW's provider-router pattern.
 */
export function routeModel(
  shot: Shot,
  config: FilmEngineConfig
): ModelRoute {
  const hasDialogue = (shot.breakdown?.audio?.narration?.length ?? 0) > 0
  const isAction = shot.breakdown?.setting === 'storm' || shot.breakdown?.setting === 'battlefield'
  const isEstablishing = shot.size === 'ews' || shot.size === 'ws'
  

  // Priority: config override > content-based > fallback
  if (config.venvModel !== 'deterministic') {
    return MODEL_ROUTES[config.venvModel] ?? MODEL_ROUTES['deterministic']
  }

  if (hasDialogue && config.videoTier !== 'none') {
    return MODEL_ROUTES['kling-3'] // Only Kling handles dialogue
  }

  if (isAction && config.videoTier !== 'none') {
    return MODEL_ROUTES['kling-3']
  }

  if (isEstablishing) {
    return MODEL_ROUTES['veo-3']
  }

  if (config.videoTier === 'tiny') {
    return MODEL_ROUTES['tiny-sd']
  }

  if (config.videoTier === 'small') {
    return MODEL_ROUTES['wan21']
  }

  return MODEL_ROUTES['deterministic']
}

// ─── Production Orchestrator ──────────────────────────────────────────────────

export interface OrchestratorConfig {
  film: Film
  config: FilmEngineConfig
  onProgress?: (phase: string, engine: string, progress: number) => void
  onClipComplete?: (clip: ClipResult) => void
  onError?: (error: string, recoverable: boolean) => void
}

export class FilmOrchestrator {
  private registry: FilmEngineRegistry
  private state: ProductionState
  private config: FilmEngineConfig
  private film: Film

  constructor(film: Film, config: Partial<FilmEngineConfig> = {}) {
    this.film = film
    this.config = {
      width: 640,
      height: 360,
      fps: 24,
      durationSec: 20,
      outputDir: 'vengiance/_render_tmp',
      venvModel: 'deterministic',
      ttsModel: 'edge-tts',
      audioTier: 'none',
      videoTier: 'none',
      enableVFX: true,
      enableColorGrade: true,
      continuityMode: 'strict',
      ...config,
    }
    this.registry = new FilmEngineRegistry()
    this.state = {
      generatedClips: new Map(),
      characterSheets: new Map(),
      continuity: {
        lastClipId: null,
        lastFramePath: null,
        characterPositions: new Map(),
        timeOfDay: 'day',
        weatherState: 'clear',
        sceneHistory: [],
      },
      audioLayers: new Map(),
      qualityScores: new Map(),
      errors: [],
      startTime: Date.now(),
      phase: 'pre-production',
    }
  }

  /**
   * Register a film engine.
   */
  registerEngine(engine: FilmEngine): void {
    this.registry.register(engine)
  }

  /**
   * Build the context for engine execution.
   */
  private buildContext(sceneId?: string, shotId?: string): FilmContext {
    return {
      film: this.film,
      phase: this.state.phase,
      sceneId,
      shotId,
      config: this.config,
      state: this.state,
    }
  }

  /**
   * Run the full film production pipeline.
   * Mirrors STTICLAW's runFlowCmd — full end-to-end.
   */
  async produce(options: {
    sceneIds?: string[]
    skipPreProduction?: boolean
    skipPostProduction?: boolean
    maxClips?: number
  } = {}): Promise<ProductionReport> {
    const startTime = Date.now()
    const report: ProductionReport = {
      filmId: this.film.id,
      totalClips: 0,
      generatedClips: 0,
      failedClips: 0,
      phases: [],
      totalDurationMs: 0,
      qualityScore: 0,
    }

    // ── Phase 1: Pre-Production ──────────────────────────────────────────
    if (!options.skipPreProduction) {
      this.state.phase = 'pre-production'
      const preResults = await this.registry.runPhase('pre-production', this.buildContext())
      report.phases.push({ phase: 'pre-production', results: preResults })
    }

    // ── Phase 2: Generation ──────────────────────────────────────────────
    this.state.phase = 'generation'
    const scenes = options.sceneIds
      ? this.film.scenes.filter((s: any) => options.sceneIds!.includes(s.id))
      : this.film.scenes

    let clipCount = 0
    for (const scene of scenes) {
      for (const sequence of scene.sequences) {
        for (const shot of sequence.shots) {
          if (options.maxClips && clipCount >= options.maxClips) break

          const ctx = this.buildContext(scene.id, shot.id)
          const genResults = await this.registry.runPhase('generation', ctx)
          report.phases.push({ phase: `generation:${shot.id}`, results: genResults })
          clipCount++

          // Chain start-image: last frame of previous clip → start image of next
          const clips = Array.from(this.state.generatedClips.values())
          if (clips.length >= 2) {
            const prev = clips[clips.length - 2]
            const curr = clips[clips.length - 1]
            if (prev.lastFramePath) {
              curr.startFramePath = prev.lastFramePath
            }
          }
        }
      }
    }
    report.totalClips = clipCount

    // ── Phase 3: Post-Production ─────────────────────────────────────────
    if (!options.skipPostProduction) {
      this.state.phase = 'post-production'
      const postResults = await this.registry.runPhase('post-production', this.buildContext())
      report.phases.push({ phase: 'post-production', results: postResults })
    }

    // ── Phase 4: Assembly ────────────────────────────────────────────────
    this.state.phase = 'assembly'
    const assemblyResults = await this.registry.runPhase('assembly', this.buildContext())
    report.phases.push({ phase: 'assembly', results: assemblyResults })

    // ── Summary ──────────────────────────────────────────────────────────
    report.generatedClips = this.state.generatedClips.size
    report.failedClips = this.state.errors.length
    report.totalDurationMs = Date.now() - startTime
    report.qualityScore = this.calculateOverallQuality()

    return report
  }

  /**
   * Run a single scene through the pipeline (for testing).
   */
  async produceScene(sceneId: string): Promise<ProductionReport> {
    return this.produce({ sceneIds: [sceneId], maxClips: 10 })
  }

  /**
   * Generate prompts for all shots in a scene (dry run — no rendering).
   */
  generatePrompts(sceneId: string, style: 'full' | 'short' | 'self-contained' = 'full'): PromptPlan[] {
    const scene = this.film.scenes.find((s: any) => s.id === sceneId)
    if (!scene) return []

    const plans: PromptPlan[] = []
    let prevLastBeat: string | null = null

    for (const sequence of scene.sequences) {
      for (const shot of sequence.shots) {
        let prompt: string
        switch (style) {
          case 'short':
            prompt = buildShortPrompt(shot)
            break
          case 'self-contained':
            prompt = buildSelfContainedPrompt(shot, prevLastBeat, this.state.characterSheets)
            break
          default:
            prompt = build6BlockPrompt(shot)
        }

        const model = routeModel(shot, this.config)
        plans.push({
          shotId: shot.id,
          sceneId,
          prompt,
          model: model.model,
          duration: Math.round(shot.durationFrames / 24),
          camera: `${shot.movement}, ${shot.size}`,
          characters: shot.characters ?? [],
        })

        // STATE sandwich: last beat of this shot = first beat of next shot
        if (shot.beats?.length) {
          prevLastBeat = shot.beats[shot.beats.length - 1].label
        }
      }
    }

    return plans
  }

  private calculateOverallQuality(): number {
    const scores = Array.from(this.state.qualityScores.values())
    if (scores.length === 0) return 0
    return Math.round(scores.reduce((a, b) => a + b, 0) / scores.length)
  }
}

export function simulateDeepPrompt(raw: string, seed=42) {
  const { parseDeepPrompt } = require('./deep-trigger') as typeof import('./deep-trigger')
  const { simulatePrompt } = require('../../../lib/prompt-simulator') as typeof import('../../../lib/prompt-simulator')
  const parsed = parseDeepPrompt(raw)
  const sim = simulatePrompt(raw, { seed, width: 640, height: 360, fps: parsed.fps || 24 })
  return { parsed, sim, engines: parsed.engines, channels: parsed.channels, depth: parsed.depth }
}

export function variationPipeline(raw: string, n=4, seed?: number) {
  const { varyPrompt } = require('./deep-trigger') as typeof import('./deep-trigger')
  return varyPrompt(raw, n, seed)
}

// ─── Report Types ─────────────────────────────────────────────────────────────

export interface PromptPlan {
  shotId: string
  sceneId: string
  prompt: string
  model: string
  duration: number
  camera: string
  characters: string[]
}

export interface PhaseReport {
  phase: string
  results: FilmEngineResult[]
}

export interface ProductionReport {
  filmId: string
  totalClips: number
  generatedClips: number
  failedClips: number
  phases: PhaseReport[]
  totalDurationMs: number
  qualityScore: number
}
