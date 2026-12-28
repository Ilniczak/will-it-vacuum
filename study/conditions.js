// How sure the robots of the study are about where they are. Every condition is compared with a robot that is told its place and has the
// same laser, in the same home, with the same brain and the same luck.
import { SENSES } from '../src/noise.js'

// The robot of `vacuum` with a laser that is as noisy, but whose distances are right on average. A laser that takes everything for a
// little longer or shorter than it is makes the absolute error bigger and leaves no floor behind.
SENSES['vacuum, even'] = { ...SENSES.vacuum, scale: 0 }

// The yardstick is told where it is, once per look like all the others. The robot of the pages never needs telling, and once its map has no
// way on it goes home at once. This one looks again like the others, and the study must not take that for an effect of the errors.
const told = ({ truth }) => truth

const white = { kind: 'white', sd: 0.03 }, // metres for x and y each
  offset = { kind: 'offset', sd: 0.03 }, // 4.2 cm in a direction that belongs to the home
  slow = { kind: 'ar', tau: 60, sd: 0.03 }

/**
 * `locate` says how the robot finds its place. Otherwise the error is put in from outside: `error` is made up, `replay` is what the robot
 * of `scan` got wrong in the same home a moment ago, see errors.js for both. `block` is the number of seconds that stay together when it is
 * shuffled, none for its own order, `begin` the share of the recording that is skipped at first. `split: 'steering'` leaves the map true.
 * `filter` weighs each new position against the wheels, and `known` tells the map how big the noise is. The laser is that of `vacuum`
 * unless `sense` names another.
 */
export const CONDITIONS = {
  // The chain. Each differs in one thing from the one before, or from the one the protocol names.
  perfect: { label: 'told its place', locate: told },
  scan: { label: 'finds its place itself', locate: 'scan' },
  'by place': { label: 'its errors, by place', replay: { place: true } },
  'own order': { label: 'its errors, own order', replay: {} },
  'own order, later': { label: 'own order, from the middle on', replay: { begin: 0.5 } },
  'blocks 20': { label: 'its errors, blocks of 20 s', replay: { block: 20 } },
  'blocks 5': { label: 'its errors, blocks of 5 s', replay: { block: 5 } },
  'blocks 5 soft': { label: 'the same, soft seams', replay: { block: 5, soft: true } },
  'blocks 1': { label: 'its errors, blocks of 1 s', replay: { block: 1 } },
  shuffled: { label: 'its errors, shuffled', replay: { block: 0.2 } },
  'own order, filter': { label: 'own order, with a filter', replay: {}, filter: true },
  'shuffled, filter': { label: 'shuffled, with a filter', replay: { block: 0.2 }, filter: true },
  'own order, known': { label: 'own order, and its map knows', replay: {}, known: true },
  'shuffled, known': { label: 'shuffled, and its map knows', replay: { block: 0.2 }, known: true },

  white: { label: 'white noise, 3 cm', error: white },
  'white, filter': { label: 'white noise, with a filter', error: white, filter: true },

  offset: { label: 'constant offset, its own map', error: offset },
  'offset steering': { label: 'constant offset, true map', error: offset, split: 'steering' },
  slow: { label: 'slow noise (60 s), its own map', error: slow },
  'slow steering': { label: 'slow noise (60 s), true map', error: slow, split: 'steering' },
  'white steering': { label: 'white noise, true map', error: white, split: 'steering' },

  // Noise in what the planner sees only, as Jonnarth et al. have it when they train and test theirs.
  'planner 1': { label: 'planner only, 1 cm', error: { ...white, sd: 0.01 }, split: 'steering', per: 0.5 },
  'planner 2': { label: 'planner only, 2 cm', error: { ...white, sd: 0.02 }, split: 'steering', per: 0.5 },
  'planner 5': { label: 'planner only, 5 cm', error: { ...white, sd: 0.05 }, split: 'steering', per: 0.5 },
  'white 0.5 s': { label: 'white noise, every 0.5 s', error: white, per: 0.5 },
  'white 1 s': { label: 'white noise, every second', error: white, per: 1 },
  'white metre': { label: 'white noise, every metre', error: white, per: 'metre' },

  'good perfect': { label: 'told its place, good laser', sense: 'good', locate: told },
  good: { label: 'finds its place, good sensors', sense: 'good', locate: 'scan', against: 'good perfect' },
  'stress perfect': { label: 'told its place, poor laser', sense: 'stress', locate: told },
  stress: { label: 'finds its place, poor sensors', sense: 'stress', locate: 'scan', against: 'stress perfect' },
  'scan even': { label: 'finds its place, even laser', sense: 'vacuum, even', locate: 'scan' },
  wheels: { label: 'wheels only', locate: 'wheels' },
  'white known': { label: 'white noise, and its map knows', error: white, known: true }
}
export const senseOf = (id) => CONDITIONS[id].sense ?? 'vacuum'

/** What a condition is compared with; null for one that is itself a yardstick. */
export const yardstick = (id) => (CONDITIONS[id].locate === told ? null : (CONDITIONS[id].against ?? 'perfect'))
