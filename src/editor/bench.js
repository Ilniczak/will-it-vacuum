// The strip under the plan: what can be done with the chosen thing, or a hint about what to do next.
import { FURNITURE, piece } from '../plan/furniture.js'
import { FLOORS, INNER, OPENINGS } from '../plan/plan.js'
import { neighbours } from './rooms.js'
import { clamp, insideLength, mm, outlineOf } from './shape.js'
import { ROOMS, unnamed } from './text.js'
import { LISTS, aim, legged, put, sizable, sized } from './things.js'

const BIN = 'M4 6h12M8 6V4h4v2M5.5 6l.8 10h7.4l.8-10M8.5 9v4.5M11.5 9v4.5',
  TURN = 'M15.5 10a5.5 5.5 0 1 1-1.6-3.9M14.5 2.8v3.7h-3.7',
  COPY = 'M7 7h9v9H7zM4 13V4h9',
  FLIP = 'M10 3v14M7 6L3 10l4 4M13 6l4 4-4 4',
  SWING = 'M3 10h14M6 7l4-4 4 4M6 13l4 4 4-4'

/** h('button', { onclick }, 'text', child): an element without the ceremony. */
export function h(tag, props = {}, ...children) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === false) continue
    if (k in e && k !== 'list') e[k] = v
    else e.setAttribute(k, v)
  }
  e.append(...children.filter((c) => c !== null && c !== undefined))
  return e
}

// People type 3,5 as well as 3.5, whatever language their browser speaks.
const typed = (input) => parseFloat(input.value.replace(',', '.'))

/**
 * Makes a text field take a number, with the arrow keys for small steps. `get` gives the number as it
 * is shown, `set` gets it back once it is typed in. Returns what brings the field up to date.
 */
export function numeric(input, [min, max, step], get, set) {
  let typing = false
  const show = () => typing || (input.value = get()),
    done = (v) => {
      typing = false
      if (Number.isFinite(v)) set(clamp(v, min, max))
      show()
    }
  input.inputMode = 'decimal'
  input.autocomplete = 'off'
  input.onfocus = () => input.select()
  input.oninput = () => (typing = true)
  input.onchange = () => done(typed(input))
  input.onkeydown = (e) => {
    const way = { ArrowUp: 1, ArrowDown: -1 }[e.key]
    if (e.key === 'Escape') done() // as it was
    if (!way) return
    e.preventDefault()
    done(mm(typed(input) + way * step))
  }
  return show
}

export function bench(root, desk) {
  let shown = '',
    fields = [] // each brings one field up to date

  // ---------- parts ----------
  const button = (key, onclick, icon) => {
    const name = desk.t[key],
      b = h('button', { type: 'button', className: 'act', title: name, ariaLabel: name, onclick })
    b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${icon}"/></svg>`
    return b
  }
  const number = (key, unit, range, get, set, title) => {
    const name = desk.t[key],
      input = h('input', { type: 'text', className: 'number', ariaLabel: name })
    fields.push(numeric(input, range, get, set))
    return h(
      'label',
      { title: name },
      title ? h('span', {}, name) : null,
      h('span', { className: 'with' }, input, h('i', {}, unit))
    )
  }
  const pair = (a, b) => h('span', { className: 'pair' }, a, '×', b)
  const choice = (key, options, get, set) => {
    const name = desk.t[key],
      input = h(
        'select',
        { name: key, ariaLabel: name, title: name, onchange: () => set(input.value) },
        ...options.map(([value, text]) => h('option', { value }, text))
      )
    fields.push(() => (input.value = get()))
    return input
  }
  const change = (kind, i, next) => desk.commit(put(desk.plan, kind, i, next(desk.plan[LISTS[kind]][i])))

  // ---------- one strip for each kind of thing ----------
  const make = {
    room(i) {
      const { t } = desk,
        room = () => desk.plan.rooms[i],
        name = h('input', {
          type: 'text',
          maxLength: 80,
          className: 'text',
          list: 'roomNames',
          id: 'roomName',
          ariaLabel: t.name
        }),
        inside = (axis) => {
          const { rects } = room(),
            side = outlineOf(rects).find((e) => e.axis !== axis)
          return desk.number(insideLength(rects, side), 2)
        },
        beside = neighbours(desk.plan, i)
      name.oninput = () => desk.name(i, name.value, true)
      name.onchange = () => desk.name(i, name.value.trim())
      // "Room 2" is a name nobody chose. As a placeholder it leaves the field empty, and then the browser offers all the usual names.
      fields.push(() => {
        const text = desk.roomName(i)
        name.placeholder = text
        if (document.activeElement !== name) name.value = unnamed(text) ? '' : text
      })
      const size = (key, axis) =>
        number(
          key,
          'm',
          [0.3, 59, 0.05],
          () => inside(axis),
          (v) => desk.resize(i, axis, v)
        )
      return [
        name,
        h('datalist', { id: 'roomNames' }, ...ROOMS[desk.lang].map((value) => h('option', { value }))),
        choice(
          'floor',
          FLOORS.map((f) => [f, t.floors[f]]),
          () => room().floor,
          (floor) => desk.floor(i, floor)
        ),
        room().rects.length === 1 ? pair(size('width', 0), size('depth', 1)) : null,
        beside.length
          ? choice(
              'join',
              [['', t.join + '…'], ...beside.map((k) => [k, desk.roomName(k)])],
              () => '',
              (k) => k && desk.join(i, +k)
            )
          : null,
        button('remove', desk.remove, BIN)
      ]
    },

    opening(i) {
      const o = () => desk.plan.openings[i],
        width = () => o().w || OPENINGS[o().kind].w
      const reseat = (next) => {
        const to = aim(desk.plan, next, next.at, { index: i, snap: 0 })
        if (to) change('opening', i, () => to.opening)
        else desk.note(next.kind === 'passage' ? 'noWallPassage' : 'noWall')
        desk.refresh()
      }
      return [
        choice(
          'kind',
          Object.keys(OPENINGS).map((k) => [k, desk.t[k]]),
          () => o().kind,
          (kind) => {
            const { sill, head, ...rest } = o()
            reseat({ ...rest, kind, w: Math.min(width(), OPENINGS[kind].w) })
          }
        ),
        number(
          'width',
          'cm',
          [40, 600, 5],
          () => Math.round(width() * 100),
          (v) => reseat({ ...o(), w: v / 100 }),
          true
        ),
        o().kind === 'door' || o().kind === 'entry'
          ? button('flip', () => change('opening', i, ({ hinge, ...r }) => (hinge ? r : { ...r, hinge: 'end' })), FLIP)
          : null,
        o().kind === 'door'
          ? button('swing', () => change('opening', i, ({ side, ...r }) => (side ? r : { ...r, side: -1 })), SWING)
          : null,
        button('remove', desk.remove, BIN)
      ]
    },

    furniture(i) {
      const f = () => desk.plan.furniture[i],
        { type } = f(),
        kind = FURNITURE[type],
        colour = kind.color && h('input', { type: 'color', ariaLabel: desk.t.colour, title: desk.t.colour })
      if (colour) {
        colour.oninput = () => desk.tint(i, colour.value)
        fields.push(() => (colour.value = piece(f()).color))
      }
      const size = (key, k) =>
        number(
          key,
          'cm',
          [20, 600, 5],
          () => Math.round(piece(f()).size[k] * 100),
          (v) =>
            change('furniture', i, (item) =>
              sized(
                item,
                piece(item).size.map((s, n) => (n === k ? v / 100 : s))
              )
            )
        )
      return [
        h('strong', {}, kind[desk.lang]),
        sizable(type) ? pair(size('width', 0), size('depth', 1)) : null,
        legged(type)
          ? number(
              'under',
              'cm',
              [0, 100, 0.5],
              () => desk.short(mm(piece(f()).under * 100)),
              (v) =>
                change('furniture', i, ({ under, ...r }) =>
                  v / 100 === kind.under ? r : { ...r, under: mm(v / 100) }
                ),
              true
            )
          : null,
        colour || null,
        kind.low === 'round' ? null : button('turn', () => desk.turn(90), TURN),
        button('copy', desk.copy, COPY),
        button('remove', desk.remove, BIN)
      ]
    },

    wall(i) {
      const w = () => desk.plan.walls[i],
        long = ({ from, to }) => Math.hypot(to[0] - from[0], to[1] - from[1]),
        stretch = (v) =>
          change('wall', i, (o) => ({ ...o, to: o.from.map((p, k) => mm(p + ((o.to[k] - p) * v) / long(o))) }))
      return [
        h('strong', {}, desk.t.wall),
        number('length', 'm', [0.1, 40, 0.05], () => desk.number(long(w()), 2), stretch, true),
        number(
          'thick',
          'cm',
          [2, 150, 1],
          () => Math.round((w().t || INNER) * 100),
          (v) => change('wall', i, (o) => ({ ...o, t: v / 100 })),
          true
        ),
        button('remove', desk.remove, BIN)
      ]
    },

    dock() {
      const byHand = !!desk.plan.dock
      return [
        h('strong', {}, desk.t.dock),
        h('p', {}, byHand ? desk.t.dockHand : desk.t.dockAuto),
        byHand ? h('button', { type: 'button', className: 'act', onclick: desk.freeDock }, desk.t.dockFree) : null
      ]
    }
  }

  function picture() {
    const { t, tool } = desk
    if (desk.line) {
      const input = h('input', {
          type: 'text',
          inputMode: 'decimal',
          autocomplete: 'off',
          className: 'number',
          id: 'known'
        }),
        set = () => (typed(input) > 0 ? desk.scale(typed(input)) : input.focus())
      input.onkeydown = (e) => e.key === 'Enter' && set()
      return [
        h('label', {}, h('span', {}, t.scaleAsk), h('span', { className: 'with' }, input, h('i', {}, 'm'))),
        h('button', { type: 'button', className: 'act main', onclick: set }, t.scaleSet)
      ]
    }
    const range = h('input', {
        type: 'range',
        min: 10,
        max: 100,
        step: 5,
        value: desk.picture.strength * 100,
        ariaLabel: t.strength
      }),
      mode = (kind) =>
        h(
          'button',
          {
            type: 'button',
            className: 'act',
            ariaPressed: String(tool.kind === kind),
            onclick: () => desk.take({ kind })
          },
          t[kind === 'scale' ? 'scale' : 'move']
        )
    range.oninput = () => desk.fade(range.value / 100)
    return [
      hint(),
      mode('scale'),
      mode('picture'),
      h('label', {}, h('span', {}, t.strength), range),
      button('remove', desk.dropPicture, BIN)
    ]
  }
  const hint = () => h('p', { className: 'hint' }, desk.hint())

  /** Shows what belongs to the chosen thing or to the tool in hand. Fields stay as they are while the same thing stays chosen. */
  return function show(force) {
    const { sel, tool, plan, line, busy } = desk,
      tracing = desk.picture && (tool?.kind === 'scale' || tool?.kind === 'picture'),
      thing = tool || !sel ? null : sel.kind === 'dock' ? {} : plan[LISTS[sel.kind]]?.[sel.i],
      key = JSON.stringify([
        desk.lang,
        tool,
        tracing && !!line && !busy,
        thing && [sel, thing.kind, thing.type, thing.rects?.length, !!plan.dock],
        thing?.rects && neighbours(plan, sel.i).map(desk.roomName),
        !plan.rooms.length
      ])
    if (key !== shown || force) {
      shown = key
      fields = []
      const parts = tracing ? picture() : thing ? make[sel.kind](sel.i) : [hint()]
      root.classList.toggle('full', !!tool || !!thing)
      if (tool || thing)
        parts.push(
          h(
            'button',
            {
              type: 'button',
              className: 'away',
              ariaLabel: desk.t.close,
              onclick: () => (tool ? desk.take(null) : desk.select(null))
            },
            '×'
          )
        )
      root.replaceChildren(...parts.filter(Boolean))
      if (tracing && line && !busy) root.querySelector('#known').focus()
    }
    fields.forEach((f) => f())
  }
}
