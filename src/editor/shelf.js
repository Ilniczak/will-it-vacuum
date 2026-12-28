// The shelf with everything that can be drawn or put into the flat.
import { FURNITURE, GROUPS } from '../plan/furniture.js'
import { h } from './bench.js'
import { icon } from './symbols.js'

const $ = (id) => document.getElementById(id)
const TOOLS = {
  room: [{ kind: 'room' }, 'M3 5h18v14H3zM13 5v6h8'],
  wall: [{ kind: 'wall' }, 'M4 10.5h16v3H4z'],
  door: [{ kind: 'opening', type: 'door' }, 'M2 18h4M18 18h4M6 18V6M6 6a12 12 0 0 1 12 12'],
  passage: [{ kind: 'opening', type: 'passage' }, 'M2 9.5h5v5H2zM22 9.5h-5v5h5M9.5 12h1M13.5 12h1'],
  window: [{ kind: 'opening', type: 'window' }, 'M2 12h3M19 12h3M5 8.5h14v7H5zM5 12h14'],
  entry: [{ kind: 'opening', type: 'entry' }, 'M2 14h4M18 14h4M6 14V3M6 3a11 11 0 0 1 12 11M12 17l-3 4.5h6z']
}

/**
 * @param lift    a tool was taken with the mouse button still down: the thing is being dragged to the plan
 * @param byKeys  Enter was pressed on a tool, so there is no pointer to say where
 */
export function shelf(desk, { lift, byKeys }) {
  const holding = () => desk.tool && (desk.tool.type || desk.tool.kind)

  function button(key, tool, picture, name) {
    const b = h('button', { type: 'button', className: 'tool' })
    b.innerHTML = picture
    b.append(h('span', {}, name))
    b.dataset.tool = key
    let held = false
    b.onpointerdown = (e) => {
      held = holding() === key
      if (e.pointerType !== 'mouse' || e.button || held) return
      desk.take(tool)
      if (tool.kind === 'opening' || tool.kind === 'furniture') lift()
    }
    b.onclick = (e) => {
      $('stage').classList.remove('open')
      if (e.detail === 0) byKeys(tool)
      else if (held) desk.take(null)
      else if (holding() !== key) desk.take(tool)
    }
    return b
  }

  function fill() {
    $('drawing').replaceChildren(
      ...Object.entries(TOOLS).map(([key, [tool, d]]) =>
        button(key, tool, `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, desk.t[key])
      )
    )
    $('things').replaceChildren(
      ...Object.entries(GROUPS).map(([id, group]) => {
        const pieces = Object.entries(FURNITURE).filter(([, f]) => f.group === id)
        return h(
          'section',
          {},
          h('h3', {}, group[desk.lang]),
          h(
            'div',
            { className: 'pieces' },
            ...pieces.map(([type, f]) =>
              button(type, { kind: 'furniture', type, item: { type } }, icon(type), f[desk.lang])
            )
          )
        )
      })
    )
    press()
  }
  /** Shows which tool is in hand. */
  function press() {
    for (const b of document.querySelectorAll('[data-tool]')) b.ariaPressed = String(b.dataset.tool === holding())
    $('trace').ariaPressed = String(!!desk.picture)
    $('board').classList.toggle('placing', !!desk.tool)
  }
  return { fill, press }
}
