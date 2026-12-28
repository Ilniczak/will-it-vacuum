// Every racer there is, by name, ready to be put into a flat. All of them move with step(), so nobody else needs to care which is which.
import { Robot } from '../robot.js'
import { Known } from './known.js'
import { Contestant } from './pilot.js'
import * as ba from './ba.js'
import * as bounce from './bounce.js'
import * as first from './first.js'
import * as greedy from './greedy.js'
import * as snake from './snake.js'
import * as spiral from './spiral.js'
import * as stc from './stc.js'

export const BRAINS = { bounce, spiral, greedy, snake, ba, stc, first }
/** All of them. flatbot is not a brain but a robot with its own, older and bigger, way of thinking, and `known` has seen the flat before. */
export const RACERS = [...Object.keys(BRAINS), 'flatbot', 'known']

/**
 * A brain file as a robot in a flat.
 * @param senses  { sense, locate }: how good its wheels and its laser are and how it knows where it is, see vacuum.js
 */
export const contestant = (world, file, seed, senses) =>
  new Contestant(world, file.default, { ...senses, seed, laser: file.laser !== false })

/**
 * One of ours. `known` is a yardstick: whatever the senses of the others, it always knows where it is.
 * @param senses  { sense, locate }, as above
 */
export function racer(world, name, seed, senses) {
  if (name === 'known') return new Known(world, { seed })
  if (name === 'flatbot') return new Robot(world, { ...senses, seed })
  return contestant(world, BRAINS[name], seed, senses)
}
