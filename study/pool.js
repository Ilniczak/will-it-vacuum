// Shares the work among threads. A job goes to work(job) of a step file and comes back with its result; the order of the results is that
// of the jobs, whoever was faster.
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads'

/**
 * A job that crashes is done once more in a new thread. If it crashes again, its result is { crashed: what it said }.
 * @param step    a file beside this one that exports work(job)
 * @param onDone  called with (index, result) as soon as a job is done
 */
export function pool(step, jobs, threads, onDone = () => {}) {
  const results = new Array(jobs.length),
    waiting = jobs.map((_, i) => i),
    twice = new Set(),
    lane = () =>
      new Promise((resolve, reject) => {
        if (!waiting.length) return resolve()
        const worker = new Worker(new URL(import.meta.url), { workerData: { step } })
        let at
        const go = () => {
            if (!waiting.length) return worker.terminate().then(resolve)
            worker.postMessage(jobs[(at = waiting.shift())])
          },
          keep = async (result) => {
            results[at] = result
            await onDone(at, result)
          },
          crash = async (e) => {
            if (twice.has(at)) return keep({ crashed: e.stack ?? String(e) })
            twice.add(at)
            waiting.unshift(at)
          }
        worker.on('error', (e) => crash(e).then(lane).then(resolve, reject))
        worker.on('message', (result) => keep(result).then(go, reject))
        go()
      })
  return Promise.all(Array.from({ length: Math.min(threads, jobs.length) }, lane)).then(() => results)
}

if (!isMainThread && workerData?.step) {
  await import('../src/steady.js') // before anything calculates
  const { work } = await import(`./${workerData.step}.js`)
  parentPort.on('message', async (job) => parentPort.postMessage(await work(job)))
}
