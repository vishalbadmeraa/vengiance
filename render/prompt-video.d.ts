// Type declarations for prompt-video.js (plain ESM JS, no .ts source).
export function normalizeComposerConfig(composer: {
  terrain?: Record<string, unknown>
  sky?: { timeOfDay?: string | number; weather?: string; preset?: string }
  lighting?: Record<string, unknown>
  wind?: { strength?: number; direction?: number }
  trees?: string[]
  grass?: string[]
  rocks?: number
  water?: boolean
  animals?: string[]
  particles?: string | null
}): {
  terrain: Record<string, unknown>
  sky: Record<string, unknown>
  lighting: Record<string, unknown>
  wind: Record<string, unknown>
  trees: Array<{ species: string; count: number; area: { x: number[]; z: number[] }; params: Record<string, unknown> }>
  grass: Record<string, unknown> | null
  rocks: Record<string, unknown> | null
  water: Record<string, unknown> | null
  animals: Array<{ type: string; count: number; area: { x: number[]; z: number[] } }>
  particles: Record<string, unknown> | null
}

export function buildWorkPlan(plan: {
  duration?: number
  fps?: number
  width?: number
  height?: number
  video?: { duration?: number; fps?: number; width?: number; height?: number }
}): { dur: number; fps: number; w: number; h: number; total: number }

export function renderAudioBed(
  plan: unknown,
  sampleRate?: number,
  duration?: number
): Buffer

export function cameraForFrame(
  plan: unknown,
  calibration: unknown[],
  t: number,
  rng: { next(): number },
  camState: Record<string, number>
): { pos: number[]; target: number[]; fov: number }

export declare const SPECIES_LIST: string[]