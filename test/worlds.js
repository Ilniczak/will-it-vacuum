import fs from 'node:fs'
import { check } from '../src/plan/plan.js'
import { GridWorld, World, worldFrom } from '../src/world.js'

const at = (p) => new URL('../' + p, import.meta.url),
  read = (p) => JSON.parse(fs.readFileSync(at(p)))
export const plan = (id) => check(read(`plans/${id}.json`))
export const plans = fs
  .readdirSync(at('plans'))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
export const flat = (id = 'two-bedroom', spec) => worldFrom(plan(id), spec)
export const exact = (id = 'two-bedroom', spec) => new World(plan(id), spec)
export const noModel = fs.existsSync(at('model/world.json')) ? false : 'no 3D model in model/'
export const model = () => new GridWorld(read('model/world.json'), read('model/dock.json'))
