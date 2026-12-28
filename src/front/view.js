// The big picture and what hands can do to it.
import { Front } from './front3d.js'
import { inset, stacked } from './layout.js'
import { Plain } from './plain.js'

/**
 * @param map    the robot's own map, drawn large in a browser without WebGL
 * @param onPick called with [x, y] when somebody clicks the floor
 * @param onAim  called with [x, y] while a mouse is over the picture, and with null when it leaves or drags
 * @returns { scene, solid }: `solid` is false when there is no 3D here
 */
export function mount(views, { map, onPick, onAim }) {
  let canvas = views.querySelector('canvas'),
    scene,
    solid = true
  try {
    scene = new Front(canvas, views, inset)
  } catch {
    const spoilt = canvas // by the attempt: it cannot be drawn on in any other way now
    canvas = spoilt.cloneNode()
    spoilt.replaceWith(canvas)
    scene = new Plain(canvas, map, inset)
    solid = false
  }
  // One finger up or down scrolls the page, sideways it turns the flat; two fingers zoom. Where nothing scrolls, one finger does it all.
  const touch = () => (canvas.style.touchAction = stacked.matches ? 'pan-y' : 'none')
  touch()
  stacked.addEventListener('change', touch)
  // In that layout the wheel belongs to the page as well; with Ctrl, or by pinching, it zooms.
  views.addEventListener('wheel', (e) => stacked.matches && !e.ctrlKey && e.stopPropagation(), {
    capture: true,
    passive: true
  })
  listen(canvas, scene, onPick, onAim)
  return { scene, solid }
}

function listen(canvas, scene, onPick, onAim) {
  let down = null
  canvas.addEventListener('pointerdown', (e) => {
    down = e.isPrimary ? [e.clientX, e.clientY] : null
  })
  canvas.addEventListener('pointercancel', () => {
    down = null
  })
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') onAim(e.buttons ? null : scene.pick(e.clientX, e.clientY))
  })
  canvas.addEventListener('pointerleave', () => onAim(null))
  canvas.addEventListener('pointerup', (e) => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 6) {
      const p = scene.pick(e.clientX, e.clientY)
      if (p) onPick(p)
    }
    down = null
  })
  canvas.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, -0.08], ArrowDown: [0, 0.08] }[e.key]
    if (!d || scene.view === 'eye') return
    e.preventDefault()
    scene.turn(...d)
  })
}
