// Keeps the study honest. What will be tested, on which homes and by which code is written down in protocol.json and frozen before the
// main run. Until then nobody gets to see the homes set aside for it, and whatever is calculated carries the word "exploratory".
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { each } from './worlds.js'

const HERE = import.meta.dirname,
  ROOT = path.dirname(HERE),
  FILE = path.join(HERE, 'protocol.json')
const sum = (data) => createHash('sha256').update(data).digest('hex')

export const readProtocol = async () => JSON.parse(await readFile(FILE, 'utf8'))

/** Every file the numbers depend on: the study, the simulator and all that they import. Found by following the imports. */
export async function files() {
  const found = new Set([path.join(ROOT, 'bridge/mujoco/body.py')]), // started by the bridge, not imported
    steps = ['run.mjs', 'e0.js', 'e1.js', 'e2.js', 'e3.js', 'e4.js', 'e5.js'].map((f) => path.join(HERE, f)),
    visit = async (file) => {
      if (found.has(file)) return
      found.add(file)
      const code = await readFile(file, 'utf8')
      for (const [, name] of code.matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g))
        await visit(path.resolve(path.dirname(file), name))
      // Data that is read and not imported.
      for (const [, name] of code.matchAll(/new URL\('([^']+\.json)'/g))
        found.add(path.resolve(path.dirname(file), name))
    }
  for (const f of steps) await visit(f)
  return [...found].map((f) => path.relative(ROOT, f)).sort()
}

/** The checksum of every one of them, and of the protocol without its own seal. */
export async function checksums() {
  const { frozen, ...rest } = await readProtocol(),
    out = { 'study/protocol.json': sum(JSON.stringify(rest)) }
  for (const f of await files()) out[f] = sum(await readFile(path.join(ROOT, f)))
  return out
}

/** Is everything still as it was when the protocol was frozen? Returns { frozen, changed, code }: `code` is one checksum of all code. */
export async function state() {
  const { frozen } = await readProtocol(),
    now = await checksums(),
    names = [...new Set([...Object.keys(now), ...Object.keys(frozen ?? {})])],
    changed = frozen ? names.filter((f) => now[f] !== frozen[f]) : [],
    code = Object.entries(now).filter(([f]) => f !== 'study/protocol.json')
  return { frozen: !!frozen && !changed.length, changed, code: sum(JSON.stringify(code)).slice(0, 16) }
}

export async function freeze() {
  const { frozen, ...rest } = await readProtocol()
  if (frozen)
    throw new Error(
      'The protocol is frozen already. To start over, set "frozen" to null in study/protocol.json and say why'
    )
  await writeFile(FILE, JSON.stringify({ ...rest, frozen: await checksums() }, null, 2) + '\n')
}

/**
 * Throws if a list holds homes of the main run and the protocol is not frozen, or not what was frozen any more.
 * @param homes    names as in worlds.js; houses of ProcTHOR are called procthor:12, those set aside procthor-val:12
 * @param aside    `homes` of the protocol
 */
export function guard(homes, { generator, procthor }, { frozen, changed }) {
  if (frozen) return
  const apart = new Set([...each(`${generator.main},${generator.reserve}`), procthor.main]),
    first = homes.find((h) => apart.has(h) || apart.has(h.split(':')[0]))
  if (!first) return
  throw new Error(
    changed.length
      ? `${first} belongs to the main run, and these files have changed since the protocol was frozen: ${changed.join(', ')}`
      : `${first} belongs to the main run. Nobody may look at it before the protocol is frozen: node study/run.mjs --freeze`
  )
}
