import { Worker } from 'worker_threads'
import path from 'path'
import { fileURLToPath } from 'url'

export class RenderQueue {
  constructor(maxWorkers = 4) {
    this.maxWorkers = maxWorkers
    this.jobs = []
    this.active = new Map()
    this.listeners = new Map()
    this.nextId = 1
  }

  addJob(scene, options = {}) {
    const id = `job-${this.nextId++}`
    const job = { id, scene, options, status: 'queued', progress: 0, result: null, error: null }
    this.jobs.push(job)
    this.emit('queued', job)
    this.processQueue()
    return id
  }

  getJob(id) { return this.jobs.find((j) => j.id === id) ?? this.active.get(id) ?? null }
  getAllJobs() { return [...this.jobs, ...Array.from(this.active.values())] }

  cancel(id) {
    const idx = this.jobs.findIndex((j) => j.id === id)
    if (idx !== -1) { const [job] = this.jobs.splice(idx, 1); job.status = 'cancelled'; this.emit('cancelled', job); return true }
    const active = this.active.get(id)
    if (active?.worker) { try { active.worker.terminate() } catch {} active.status = 'cancelled'; this.active.delete(id); this.emit('cancelled', active) }
    return false
  }

  on(event, handler) {
    if (!this.listeners.has(event)) this.listeners.set(event, [])
    this.listeners.get(event).push(handler)
    return () => { const arr = this.listeners.get(event) ?? []; const idx = arr.indexOf(handler); if (idx !== -1) arr.splice(idx, 1) }
  }

  emit(event, data) { for (const h of this.listeners.get(event) ?? []) try { h(data) } catch {} }

  async processQueue() {
    while (this.jobs.length > 0 && this.active.size < this.maxWorkers) {
      const job = this.jobs.shift()
      job.status = 'rendering'
      this.active.set(job.id, job)
      this.emit('started', job)
      this.renderJob(job).then((result) => {
        job.status = 'completed'; job.result = result; job.progress = 1
        this.active.delete(job.id); this.emit('completed', job); this.processQueue()
      }).catch((err) => {
        job.status = 'failed'; job.error = String(err?.message ?? err)
        this.active.delete(job.id); this.emit('failed', job); this.processQueue()
      })
    }
  }

  async renderJob(job) {
    const workerPath = fileURLToPath(new URL('./frame-worker.js', import.meta.url))
    return new Promise((resolve, reject) => {
      try {
        const worker = new Worker(workerPath, { workerData: { scene: job.scene, options: job.options } })
        job.worker = worker
        worker.on('message', (msg) => {
          if (msg.type === 'progress') { job.progress = msg.progress ?? 0; this.emit('progress', { id: job.id, progress: job.progress }) }
          if (msg.type === 'done') resolve(msg.result)
        })
        worker.on('error', reject)
        worker.on('exit', (code) => { if (code !== 0 && job.status === 'rendering') reject(new Error(`Worker exited with code ${code}`)) })
        const timeout = setTimeout(() => { try { worker.terminate() } catch {}; reject(new Error('Render timeout')) }, (job.options.timeout ?? 120) * 1000)
        const origResolve = resolve as unknown as (v: unknown) => void
        const wrappedResolve = (v: unknown) => { clearTimeout(timeout); origResolve(v as never) }
        worker.on('message', (msg) => { if (msg.type === 'done') wrappedResolve(msg.result) })
      } catch {
        const { RayMarchRenderer } = require('../core/renderer.js')
        const renderer = new RayMarchRenderer(job.options.width ?? 640, job.options.height ?? 360)
        const result = renderer.render(job.scene)
        resolve(result)
      }
    })
  }
}

export default RenderQueue
