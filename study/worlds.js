// The homes of the study, by name. The same name gives the same home on every computer.
//
//   gen:12         a flat made up by src/plan/generate.js
//   plan:studio    one of the drawn flats in plans/
//   room:4x5       an empty room of that many metres inside, with the dock let into the wall
//   procthor:12    a house that others made up, and swiss:3 a flat that was built: see homes/index.js
import { readFile } from 'node:fs/promises'
import { generate } from '../src/plan/generate.js'
import { check } from '../src/plan/plan.js'
import { ROBOT } from '../src/spec.js'
import { GridWorld, worldFrom } from '../src/world.js'

/** An empty room with nothing in it, not even a dock that stands out from the wall: for comparing with arithmetic. */
export function emptyRoom(width, depth, spec = ROBOT) {
  const cell = 0.02,
    wall = 5, // squares
    nx = Math.round(width / cell) + 2 * wall,
    ny = Math.round(depth / cell) + 2 * wall,
    solid = new Uint8Array(nx * ny).fill(1),
    roomOf = new Int8Array(nx * ny).fill(-1)
  for (let j = wall; j < ny - wall; j++)
    for (let i = wall; i < nx - wall; i++) {
      solid[j * nx + i] = 0
      roomOf[j * nx + i] = 0
    }
  const rooms = [{ name: { en: 'Room', pl: 'Pokój' }, m2: width * depth, open: width * depth }]
  return new GridWorld(
    { cell, x0: -wall * cell, y0: -wall * cell, nx, ny, rooms, solid, roomOf },
    { at: [-0.05, depth / 2], heading: 0, size: [0.24, 0.1] },
    spec
  )
}

/** A home as a world to drive in. `final` opens the houses set aside for the main run; whether that may be is decided in run.mjs. */
export async function worldOf(name, spec = ROBOT, final = false) {
  const [kind, what] = name.split(':')
  if (/^room:[\d.]+x[\d.]+$/.test(name)) return emptyRoom(...what.split('x').map(Number), spec)
  if (kind === 'plan')
    return worldFrom(check(JSON.parse(await readFile(new URL(`../plans/${what}.json`, import.meta.url)))), spec)
  if (kind === 'gen') {
    // One name for one flat: under gen:01001 a home of the main run would get past the guard in protocol.js.
    if (!/^[1-9]\d{0,8}$/.test(what)) throw new Error(`There is no flat called ${name}`)
    return worldFrom(check(generate(+what, { study: true })), spec)
  }
  const { homeBy } = await import('./homes/index.js'),
    { worldOf } = await import('./homes/flat.js')
  return worldOf((await homeBy(name, { final })).flat, spec)
}

/** "gen:1-3,plan:studio" becomes gen:1, gen:2, gen:3 and plan:studio. */
export const each = (list) =>
  list.split(',').flatMap((name) => {
    const [, kind, from, to] = /^(\w+:)(\d+)-(\d+)$/.exec(name) || []
    return to ? Array.from({ length: Math.max(0, to - from + 1) }, (_, k) => `${kind}${+from + k}`) : [name]
  })

/** The names of the first houses of a list that are any use for a robot vacuum, in the order of the file. */
export async function usable(set, count) {
  const { homeBy, unfit } = await import('./homes/index.js'),
    names = []
  for (let i = 0; names.length < count; i++)
    if (!unfit(await homeBy(`${set}:${i}`, { final: true }))) names.push(`${set}:${i}`)
  return names
}

/** Fetches the files of a list of houses before the threads need them, or they would all fetch them at once. */
export async function bring(set) {
  const { fetched } = await import('./homes/fetch.js')
  for (const file of [
    set === 'procthor-val' ? 'procthor-val.jsonl.gz' : 'procthor-test.jsonl.gz',
    'procthor-assets.json'
  ])
    await fetched(file)
}
