/**
 * FILM ORCHESTRATOR — Multi-Engine Film Production System
 *
 * The Vengiance equivalent of STTICLAW's agent orchestration.
 * Triggers multiple engines in sequence/parallel to produce real anime video.
 *
 * Architecture:
 *   Story text → Script Parser → Shot Lister → Character Locker → Continuity Check
 *     → [Parallel: Env Render + Char Render + Audio Synth]
 *     → AI Video Gen (with start-image chaining)
 *     → Composite (video + audio layers)
 *     → Color Grade + VFX
 *     → Quality Score
 *     → Final Encode
 *
 * Usage:
 *   import { FilmOrchestrator, createFilmRegistry } from './film-orchestrator'
 *   const orch = new FilmOrchestrator(film, { videoTier: 'small', ttsModel: 'edge-tts' })
 *   orch.registerEngine(createFilmRegistry())
 *   const report = await orch.produce()
 */

export { FilmOrchestrator, build6BlockPrompt, buildShortPrompt, buildSelfContainedPrompt, routeModel, STYLE_LOCK_V1, STYLE_LOCK_INDIA, NEGATIVE_BLOCK } from './film-orchestrator'
export type { PromptBlocks, PromptPlan, OrchestratorConfig, ProductionReport, PhaseReport, ModelRoute } from './film-orchestrator'

export { FilmEngineRegistry, buildFilmDAG, topologicalLevels } from './film-engine-registry'
export type { FilmEngine, FilmContext, FilmEngineResult, FilmEngineConfig, ProductionState, ClipResult, CharacterSheet, ContinuityState, AudioLayer, MediaTier, ProductionPhase, EngineCapability } from './film-engine-registry'

export { createFilmRegistry, scriptParserEngine, shotListerEngine, characterLockerEngine, continuityCheckerEngine, envRendererEngine, charRendererEngine, aiVideoGenEngine, audioDialogueEngine, audioAmbienceEngine, audioMusicEngine, compositorEngine, colorGraderEngine, vfxEngine, qualityScorerEngine, encoderEngine } from './film-engines'

// AI Model Bridges (hot-swap: deterministic fallback when models not downloaded)
export { MODEL_REGISTRY, getModel, setModelPath, getModelsByRole, getModelsByTier, getPlugReadyStatus, MODEL_PATHS } from '../../../lib/film/model-registry'
export type { ModelEntry } from '../../../lib/film/model-registry'
export { pickVLM, vlmDescribe, detectTier, VLM_ROUTER_INFO } from '../../../lib/film/vlm-router'
export type { DeviceTier, VLMTask } from '../../../lib/film/vlm-router'
export { fluxGenerate, fluxControlNet, fluxWithLora, FLUX_BRIDGE_INFO } from '../../../lib/film/flux-bridge'
export type { FluxConfig, FluxResult } from '../../../lib/film/flux-bridge'
export { runComfyWorkflow, getWorkflowList, COMFY_WORKFLOWS, COMFY_BRIDGE_INFO } from '../../../lib/film/comfy-bridge'
export type { ComfyWorkflow } from '../../../lib/film/comfy-bridge'
