// Checks a plan away from the page, so that dragging a wall stays smooth.
import { judge } from './judge.js'

onmessage = ({ data: { id, plan, robot } }) => {
  const verdict = judge(plan, robot)
  postMessage({ id, ...verdict }, verdict.mask ? [verdict.mask.buffer] : [])
}
