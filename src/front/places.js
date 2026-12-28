// The places that are too tight for this robot, and under each the advice: what to move so that it gets there. Pressing it does it.
import { done, phrase } from '../advice.text.js'
import { shown } from '../fit.js'
import { $, icon, make, write } from './dom.js'

const FEW = 2, // places in the list, and
  LABELS = 4 // in the flat, until somebody asks for the rest; a cluttered flat can have a dozen

/** A line about one place: looking at it, by mouse or by keyboard, shows it in the flat. */
export function row({ name, small, value, title, mark }, { onShow, onVisit }) {
  const b = make(
    'button',
    { type: 'button', 'aria-label': title },
    make('span', {}, name, make('small', {}, small)),
    make('b', {}, value)
  )
  b.addEventListener('click', () => onVisit(mark))
  return make('li', {}, shows(b, mark, onShow))
}
function shows(b, mark, onShow) {
  for (const on of ['pointerenter', 'focus']) b.addEventListener(on, () => onShow(mark))
  for (const off of ['pointerleave', 'blur']) b.addEventListener(off, () => onShow(null))
  return b
}

/**
 * @param ui     what shell() returned
 * @param on     { onShow, onVisit, onMove, onUndo }: onShow and onVisit get { at: [x, y], text, title, move? }, onMove gets
 *               { piece, dx, dy } in metres
 */
export function places({ ui, on }) {
  let now = null, // { fit, flat, rooms }
    advice = [], // for every place, once it is known
    all = false, // somebody asked for the whole list
    steps = [], // what has been moved here so far
    busy = false, // the next answer is on its way, and this list is about the last one
    back = false, // somebody has just taken a move back, and their button is gone
    quarter = 0 // from which side the flat is seen: "to the left" depends on that

  const few = (most = FEW) => (now ? now.fit.blocked.slice(0, all ? undefined : most) : []),
    cm = (p) => ui.t.gap(shown(p.gap)),
    type = (piece) => now.flat.furniture[piece].type,
    mark = (p) => ({ at: p.at, text: cm(p), title: now.rooms[p.room]?.name[ui.lang] || '' })

  // What to do about a place. Its line is there from the start, so that nothing jumps when the answer comes.
  function hint(k) {
    const a = advice[k]
    if (!now.flat) return []
    if (!a) return [make('p', {}, ui.t.thinking)]
    const { text, gain, bound, angle } = phrase(a, {
      type: a.kind === 'move' && type(a.piece),
      lang: ui.lang,
      number: ui.number,
      quarter
    })
    if (a.kind !== 'move') return [make('p', {}, text)]
    const b = make(
      'button',
      { type: 'button', className: 'advice' },
      icon('shift'),
      make('span', {}, text, ...(bound ? [make('small', {}, bound)] : [])),
      make('b', {}, gain)
    )
    b.firstElementChild.style.rotate = `${angle}deg`
    b.addEventListener('click', () => {
      if (busy) return
      on.onShow(null)
      steps.push({ ...a, type: type(a.piece) })
      busy = true
      on.onMove(a)
      story()
      $('undo').focus({ preventScroll: true })
    })
    return [shows(b, { ...mark(now.fit.blocked[k]), move: a }, on.onShow)]
  }

  function list() {
    const { t, number } = ui,
      shownNow = few(),
      more = now.fit.blocked.length - shownNow.length
    $('places').replaceChildren(
      ...shownNow.map((p, k) => {
        const m = mark(p),
          m2 = number(p.area, 1),
          li = row(
            {
              name: m.title,
              small: t.behind(m2),
              value: m.text,
              title: t.gapLabel(m.title, shown(p.gap), m2),
              mark: m
            },
            on
          )
        li.append(...hint(k))
        return li
      }),
      ...(more ? [rest(t.more(more))] : [])
    )
  }

  function rest(text) {
    const b = make('button', { type: 'button', className: 'more' }, text)
    b.addEventListener('click', () => {
      all = true
      list()
      $('places').children[FEW].firstElementChild.focus()
      on.onShow(null)
    })
    return make('li', {}, b)
  }

  /** What has been moved, and the way back. */
  function story() {
    const last = steps.at(-1),
      { t, lang } = ui
    $('moved').hidden = !last
    if (!last) return
    if (!$('undo')) {
      const undo = make('button', { type: 'button', id: 'undo' }),
        open = make('a', { href: $('furnish').firstElementChild.href })
      open.dataset.to = 'draw.html' // see shell.js: it keeps the address of the flat we are in
      undo.addEventListener('click', () => {
        if (busy) return
        steps.pop()
        busy = back = true
        on.onUndo()
        story()
      })
      $('moved').append(make('p'), make('p', { className: 'ways-on' }, undo, open))
    }
    write($('moved').firstElementChild, done(last, { type: last.type, lang, quarter }))
    write($('undo'), t.undo)
    write($('undo').nextElementSibling, t.openEditor)
  }

  return {
    show(news) {
      now = news
      advice = []
      busy = false
      list()
      story()
      if (back) (steps.length ? $('undo') : $('places').querySelector('button'))?.focus({ preventScroll: true })
      back = false
    },
    /** The next answer is on its way. */
    wait: () => (busy = true),
    clear() {
      now = null
      $('places').replaceChildren()
      $('moved').hidden = true
    },
    /** Another flat: what was moved in the last one is history. */
    forget() {
      steps = []
      all = false
    },
    learn(k, a) {
      if (!now) return
      advice[k] = a
      const li = $('places').children[k]
      if (k < few().length) li.replaceChildren(li.firstElementChild, ...hint(k))
    },
    /** The flat has been turned: left may be right now. */
    turn(q) {
      if (q === quarter) return
      quarter = q
      if (!now) return
      const held = [...$('places').querySelectorAll('button')].indexOf(document.activeElement)
      list()
      story()
      if (held >= 0) $('places').querySelectorAll('button')[held]?.focus()
    },
    translate() {
      if (!now) return
      list()
      story()
    },
    /** The labels that stand in the flat all the time. */
    marks: () => few(LABELS).map((p) => ({ at: p.at, text: cm(p) })),
    /** What was done last, in words. */
    get story() {
      return steps.length ? $('moved').firstElementChild.textContent : ''
    }
  }
}
