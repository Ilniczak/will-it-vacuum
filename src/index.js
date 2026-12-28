// Will it vacuum? as a library: flats, a robot vacuum and the files for simulators, in Node or in a browser, with nothing to install.
//
//   import { Robot, check, worldFrom } from './src/index.js'
//   const robot = new Robot(worldFrom(check(plan)))
//   while (robot.phase !== 'done') robot.step()
//
//   const judge = new Judge(robot)      before the first step, to know what is really clean: judge.look() after every step, then judge.share
//
// Plans are in metres, x to the right, y down the page; docs/plan-format.md has the whole format.

// ---------- plans: what a person draws ----------

/** check(raw): a plan somebody else made, cleaned and safe to use. Throws an Error that says in plain words what is wrong. */
export { check } from './plan/plan.js'
/** expand(plan): the flat as it would be built: walls with their openings, furniture with sizes, `problems` with what was left out. */
export { expand } from './plan/plan.js'
/** await toLink(plan): the plan as a text short enough for an address, the part after #plan= */
export { toLink } from './plan/plan.js'
/** await fromLink(code): and back. The plan has been checked. */
export { fromLink } from './plan/plan.js'
/**
 * generate(seed, { rooms }): a furnished flat nobody has drawn. The same seed gives the same flat everywhere. It looks after robots a little:
 * hardly any gap in it is a hair too narrow. generate(seed, { study: true }) does not, so measure with those: only what people need counts
 * there, and chairs stand about. { chairs, off, doors, person } change how much, see STUDY in plan/generate.js.
 */
export { generate } from './plan/generate.js'
/** The furniture catalogue: names, sizes, heights and how much room there is underneath. */
export { FURNITURE } from './plan/furniture.js'

// ---------- worlds: what a robot meets ----------

/** The usual robot in metres: { radius, brush, height, lidarHeight }. */
export { ROBOT } from './spec.js'
/** robotOf(34, 9.5): another one, from its diameter and height in centimetres. */
export { robotOf } from './spec.js'
/** worldFrom(plan, spec): a GridWorld for a robot to drive in. Throws when there is no place for its dock. */
export { worldFrom } from './world.js'
/** The flat as 2 cm squares, with ray(x, y, angle, max), clearance(x, y) and roomAt(x, y). */
export { GridWorld } from './world.js'
/** compile(plan, spec): the step before that, { flat, world, dock }; `dock` is null when there is no place for one. */
export { compile } from './plan/compile.js'
/** fit(world, robot.home, world.flat): where this robot will not get to, and how wide the gap is that keeps it out. */
export { fit } from './fit.js'
/** profile(plan): the same for all robots at once: how much floor one of any diameter and height reaches, and where the next size stops. */
export { profile } from './profile.js'
/**
 * consult(plan, spec): somebody to ask about the gaps that fit() finds. consult(plan, spec)(blocked[0]) says which one thing to move, which way
 * and how far, and how many centimetres cannot be enough whatever is moved. The plan has to say where its dock stands.
 */
export { consult } from './advice.js'

// ---------- robots: step() is a twentieth of a second ----------

/**
 * new Robot(world, { seed, sense, locate }): our own robot. It maps, cleans and comes home; then `phase` is 'done' and `outcome` says how
 * that went. `x`, `y`, `th` are where it believes it is, `believed` is how much it believes to have cleaned.
 *
 * sense   how good its wheels and its laser are: 'ideal' (as they come: exact wheels), 'good', 'vacuum' (a cheap robot) or 'stress'
 * locate  how it knows where it is: 'perfect' (as it comes: it is told), 'scan' (it finds out itself, by laying what it sees over its own
 *         map), 'wheels' (it counts their turns and is lost before long), or a function of yours: ({ time, truth, wheels }) => ({ x, y, th })
 */
export { Robot } from './robot.js'
/** new Contestant(world, brain, { seed, sense, locate }): the same body with your brain in it, a generator that is given a Pilot. */
export { Contestant } from './brains/pilot.js'
/** The brains that come with it: { bounce, spiral, ... }, each a module whose default export is the brain. */
export { BRAINS } from './brains/index.js'
/** racer(world, name, seed, { sense, locate }): any of RACERS ready to go: one of the brains, 'flatbot', which is our own robot, or 'known', which has the map already. */
export { RACERS, racer } from './brains/index.js'
/** truthOf(robot): { x, y, th }, where it really is. No robot can ask this about itself. */
export { truthOf } from './vacuum.js'
/** new Judge(robot): what is really clean, in squares of 1 cm. Every number of ours about clean floor comes from here. */
export { Judge } from './judge.js'

// ---------- files for other tools ----------

/** Gazebo, ROS 2, MuJoCo, SVG and JSON: [{ id, name, hint, files }], where files(expand(plan), spec) gives [{ path, data }]. */
export { FORMATS } from './formats.js'
/** zip([{ path, data }]): all of them in one Uint8Array. */
export { zip } from './plan/zip.js'
