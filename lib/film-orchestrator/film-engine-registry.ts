/**
 * FILM ENGINE REGISTRY — Vengiance Film Production System
 *
 * Maps STTICLAW's engine-registry pattern to film production.
 * Each engine handles one production task (script parsing, rendering, audio, etc.).
 * Engines are registered, discovered, and executed via DAG-based parallel pipeline.
 *
 * Architecture parallel:
 *   STTICLAW EngineRegistry  →  FilmEngineRegistry
 *   Engine<Context, Result>  →  FilmEngine<FilmContext, FilmResult>
 *   canHandle(context)      →  canHandle(filmContext)
 *   execute(context)        →  execute(filmContext)
 */

import type { Film } from '../../../lib/film/story-engine'

// ─── Core Types ───────────────────────────────────────────────────────────────

export type MediaTier = 'none' | 'tiny' | 'small' | 'full'
export type ProductionPhase = 'pre-production' | 'generation' | 'post-production' | 'assembly'
export type EngineCapability =
  | 'script-parse' | 'shot-list' | 'character-lock' | 'continuity'
  | 'env-render' | 'char-render' | 'vfx-render' | 'ai-video' | 'ai-image'
  | 'audio-synth' | 'audio-ambience' | 'audio-dialogue' | 'audio-music'
  | 'composite' | 'color-grade' | 'encode' | 'quality-check'

export interface FilmContext {
  film: Film
  phase: ProductionPhase
  sceneId?: string
  shotId?: string
  frame?: number
  config: FilmEngineConfig
  state: ProductionState
}

export interface FilmEngineConfig {
  width: number
  height: number
  fps: number
  durationSec: number
  outputDir: string
  venvModel: 'ltx-2.5' | 'kling-3' | 'veo-3' | 'wan21' | 'tiny-sd' | 'deterministic'
  ttsModel: 'edge-tts' | 'omnivoice' | 'indextts2' | 'acestep'
  audioTier: MediaTier
  videoTier: MediaTier
  enableVFX: boolean
  enableColorGrade: boolean
  continuityMode: 'strict' | 'relaxed'
}

export interface ProductionState {
  generatedClips: Map<string, ClipResult>
  characterSheets: Map<string, CharacterSheet>
  continuity: ContinuityState
  audioLayers: Map<string, AudioLayer[]>
  qualityScores: Map<string, number>
  errors: ProductionError[]
  startTime: number
  phase: ProductionPhase
}

export interface ClipResult {
  clipId: string
  shotId: string
  framePath: string
  duration: number
  prompt: string
  model: string
  seed: number
  startFramePath?: string
  lastFramePath?: string
  characterConsistent: boolean
  qualityScore: number
}

export interface CharacterSheet {
  id: string
  name: string
  lockLine: string
  referenceImagePath?: string
  voiceId: string
  height: number
  bodyParams: Record<string, any>
  faceRig: Record<string, any>
  clothing: Record<string, any>
}

export interface ContinuityState {
  lastClipId: string | null
  lastFramePath: string | null
  characterPositions: Map<string, { x: number; y: number; side: string }>
  timeOfDay: string
  weatherState: string
  sceneHistory: string[]
}

export interface AudioLayer {
  type: 'dialogue' | 'ambience' | 'music' | 'sfx'
  path: string
  startTime: number
  duration: number
  volume: number
  character?: string
  line?: string
}

export interface ProductionError {
  engine: string
  clipId: string
  error: string
  recoverable: boolean
  retryCount: number
}

export interface FilmEngineResult {
  engine: string
  status: 'success' | 'failed' | 'skipped'
  output?: any
  files?: string[]
  durationMs: number
  error?: string
}

export interface FilmEngine<I = FilmContext, O = FilmEngineResult> {
  name: string
  phase: ProductionPhase
  capabilities: EngineCapability[]
  timeout: number
  canHandle(context: I): boolean
  execute(context: I): Promise<O>
}

// ─── Engine Registry ──────────────────────────────────────────────────────────

export class FilmEngineRegistry {
  private engines = new Map<string, FilmEngine>()
  private phaseOrder: ProductionPhase[] = ['pre-production', 'generation', 'post-production', 'assembly']

  register(engine: FilmEngine): void {
    if (this.engines.has(engine.name)) {
      throw new Error(`Film engine "${engine.name}" already registered`)
    }
    this.engines.set(engine.name, engine)
  }

  get(name: string): FilmEngine | undefined {
    return this.engines.get(name)
  }

  list(): FilmEngine[] {
    return [...this.engines.values()]
  }

  byPhase(phase: ProductionPhase): FilmEngine[] {
    return this.list().filter(e => e.phase === phase)
  }

  byCapability(cap: EngineCapability): FilmEngine[] {
    return this.list().filter(e => e.capabilities.includes(cap))
  }

  available(context: FilmContext): FilmEngine[] {
    return this.list().filter(e => e.canHandle(context))
  }

  async runOne(name: string, context: FilmContext): Promise<FilmEngineResult> {
    const engine = this.engines.get(name)
    if (!engine) return { engine: name, status: 'failed', durationMs: 0, error: `Engine "${name}" not registered` }
    if (!engine.canHandle(context)) return { engine: name, status: 'skipped', durationMs: 0, error: 'Cannot handle context' }

    const start = Date.now()
    try {
      const result = await Promise.race([
        engine.execute(context),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error(`Engine "${name}" timed out after ${engine.timeout}ms`)), engine.timeout)
        ),
      ])
      return { ...result, durationMs: Date.now() - start }
    } catch (err) {
      return { engine: name, status: 'failed', durationMs: Date.now() - start, error: String(err) }
    }
  }

  /**
   * Run all engines in a phase sequentially (dependencies matter).
   * Returns results in execution order.
   */
  async runPhase(phase: ProductionPhase, context: FilmContext): Promise<FilmEngineResult[]> {
    const engines = this.byPhase(phase)
    const results: FilmEngineResult[] = []
    for (const engine of engines) {
      const result = await this.runOne(engine.name, context)
      results.push(result)
      if (result.status === 'failed' && !result.error?.includes('skipped')) {
        // Log but continue — some engines are optional
      }
    }
    return results
  }

  /**
   * Run multiple phases sequentially (pre-production → generation → post → assembly).
   * This is the full pipeline.
   */
  async runPipeline(context: FilmContext): Promise<Map<ProductionPhase, FilmEngineResult[]>> {
    const allResults = new Map<ProductionPhase, FilmEngineResult[]>()
    for (const phase of this.phaseOrder) {
      const results = await this.runPhase(phase, context)
      allResults.set(phase, results)
    }
    return allResults
  }
}

// ─── DAG-based Parallel Execution (mirrors STTICLAW's parallel-pipeline) ──────

export interface FilmDAGNode {
  engine: string
  dependsOn: string[]
  phase: ProductionPhase
}

/**
 * Build a DAG of film engines based on dependencies.
 * Level 0 = no deps, Level 1 = depends on L0, etc.
 * Engines within the same level run in parallel.
 */
export function buildFilmDAG(_registry: FilmEngineRegistry): FilmDAGNode[] {
  const nodes: FilmDAGNode[] = []

  // Pre-production (sequential — each depends on previous)
  nodes.push({ engine: 'script-parser', dependsOn: [], phase: 'pre-production' })
  nodes.push({ engine: 'shot-lister', dependsOn: ['script-parser'], phase: 'pre-production' })
  nodes.push({ engine: 'character-locker', dependsOn: ['script-parser'], phase: 'pre-production' })
  nodes.push({ engine: 'continuity-checker', dependsOn: ['shot-lister', 'character-locker'], phase: 'pre-production' })

  // Generation (parallel — env + char + audio can run together)
  nodes.push({ engine: 'env-renderer', dependsOn: ['shot-lister'], phase: 'generation' })
  nodes.push({ engine: 'char-renderer', dependsOn: ['character-locker', 'shot-lister'], phase: 'generation' })
  nodes.push({ engine: 'ai-video-gen', dependsOn: ['env-renderer', 'char-renderer'], phase: 'generation' })
  nodes.push({ engine: 'audio-dialogue', dependsOn: ['shot-lister', 'character-locker'], phase: 'generation' })
  nodes.push({ engine: 'audio-ambience', dependsOn: ['shot-lister'], phase: 'generation' })
  nodes.push({ engine: 'audio-music', dependsOn: ['script-parser'], phase: 'generation' })

  // Post-production (sequential — composite depends on generation)
  nodes.push({ engine: 'compositor', dependsOn: ['ai-video-gen', 'audio-dialogue', 'audio-ambience'], phase: 'post-production' })
  nodes.push({ engine: 'color-grader', dependsOn: ['compositor'], phase: 'post-production' })
  nodes.push({ engine: 'vfx-engine', dependsOn: ['compositor'], phase: 'post-production' })
  nodes.push({ engine: 'quality-scorer', dependsOn: ['color-grader', 'vfx-engine'], phase: 'post-production' })

  // Assembly
  nodes.push({ engine: 'encoder', dependsOn: ['quality-scorer'], phase: 'assembly' })

  return nodes
}

/**
 * Topological sort of DAG nodes into execution levels.
 * Level N runs after all levels 0..N-1 complete.
 */
export function topologicalLevels(nodes: FilmDAGNode[]): FilmDAGNode[][] {
  new Map(nodes.map(n => [n.engine, n]));
  const resolved = new Set<string>()
  const levels: FilmDAGNode[][] = []

  let remaining = [...nodes]
  while (remaining.length > 0) {
    const ready = remaining.filter(n => n.dependsOn.every(d => resolved.has(d)))
    if (ready.length === 0) {
      // Circular dependency — break it by taking first remaining
      ready.push(remaining[0])
    }
    levels.push(ready)
    for (const n of ready) {
      resolved.add(n.engine)
    }
    remaining = remaining.filter(n => !resolved.has(n.engine))
  }

  return levels
}
