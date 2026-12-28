// "Will it fit?": the verdict before the robot has moved, what is too tight for it and what helps, and its size.
import { shown } from '../fit.js'
import { roomAt } from '../plan/plan.js'
import { SIZES, robotOf, sizeOf } from '../spec.js'
import { $, make, write } from './dom.js'
import { places, row } from './places.js'
import { sizes } from './sizes.js'

const LIMITS = { diameter: [20, 60], height: [4, 30] }

/**
 * @param ui     what shell() returned
 * @param onSize called with a new { radius, brush, height, lidarHeight }
 * @param onShow called with { at: [x, y], text, title, move? } while somebody looks at a place in the list, and with null after that.
 *               `move` is the advice they are looking at: { piece, dx, dy }
 * @param onVisit called with the same when they click a place
 * @param onMove called with { piece, dx, dy } when they take the advice, and `onUndo` when they take that back
 */
export function fitting({ ui, onSize, onShow, onVisit, onMove, onUndo }) {
  const fields = Object.keys(LIMITS).map($),
    on = { onShow, onVisit, onMove, onUndo },
    list = places({ ui, on }),
    chart = sizes({
      ui,
      onTry: (d, h) => fill(sizeOf({ radius: d / 2, height: h })),
      onDone: () => sizeOf(spec()) !== now?.size && onSize(spec())
    }),
    worker = new Worker(new URL('../advice.worker.js', import.meta.url), { type: 'module' })
  const presets = SIZES.map(({ size, name }) => {
    const b = make('button', { type: 'button' }, make('span', {}, name.en), make('small', {}, '\u00a0'))
    b.addEventListener('click', () => {
      fill(size.join('x'))
      onSize(spec())
    })
    return { b, name, size, key: size.join('x') }
  })
  $('presets').replaceChildren(...presets.map(({ b }) => b))
  let now = null, // { fit, flat, spec, rooms, size }
    plan = null, // with its dock
    asked = 0, // the number of the last question to the worker about places, and
    measured = 0, // about sizes
    questions = 0,
    timer

  worker.onmessage = ({ data: m }) => {
    if (m.id === measured && 'sizes' in m) {
      chart.show(m.sizes)
      compare()
    }
    if (m.id === asked && m.advice) list.learn(m.k, m.advice)
  }
  worker.onerror = (e) => console.error(e.message)

  const spec = () => robotOf(...fields.map((f) => +f.value)),
    good = () => fields.every((f) => f.value && +f.value >= LIMITS[f.id][0] && +f.value <= LIMITS[f.id][1])
  function fill(size) {
    const [d, h] = size.split('x')
    fields[0].value = d
    fields[1].value = h
    for (const { b, key } of presets) b.setAttribute('aria-pressed', String(key === size))
  }
  for (const f of fields)
    f.addEventListener('change', () => {
      clearTimeout(timer)
      timer = setTimeout(() => {
        if (!good()) return now && fill(now.size)
        fill(sizeOf(spec()))
        onSize(spec())
      }, 300) // somebody may be pressing the little arrows
    })

  /** The answer in a word or two beside the question, and the sentences under it. */
  function verdict(answer, ...lines) {
    write($('answer'), answer)
    $('answer').classList.toggle('bad', answer !== ui.t.yes)
    $('verdict').replaceChildren(...lines.filter(Boolean).map((l) => make('span', {}, l + ' ')))
  }

  /** How much of the floor each of the ready sizes reaches. */
  function compare() {
    for (const { b, size, key } of presets) {
      const m2 = key === now?.size ? now.fit.reached : chart.reach(...size.map((v) => v / 100))
      write(b.lastElementChild, m2 === undefined ? '\u00a0' : `${ui.number(m2, 1)}\u00a0m²`)
    }
  }

  const cm = (m) => ui.number(m * 100, Math.round(m * 1000) % 10 ? 1 : 0)

  function answer() {
    const { fit, flat, spec, rooms } = now,
      { t, lang } = ui,
      shut = fit.shut.map((i) => rooms[i].name[lang]),
      tight = fit.blocked.length,
      everywhere = !tight && !shut.length,
      sealed = fit.sealed.reduce((sum, p) => sum + p.area, 0),
      reaches = t.reaches(cm(2 * spec.radius), ui.number(fit.reached), ui.number(fit.open))
    if (fit.stuck) verdict(t.no, reaches, t.stuck)
    else
      verdict(
        everywhere ? t.yes : t.notAll,
        reaches,
        sealed > 0 && t.sealed(ui.number(sealed, 1)),
        (everywhere || tight > 0) && t.tight(tight, cm(fit.need)),
        shut.length && t.shut(shut)
      )
    $('under').hidden = !fit.under.length
    $('under').style.visibility = ''
    write($('underTitle'), t.under(fit.under.length))
    write($('underNote'), t.underNote(cm(spec.height)))
    $('underList').replaceChildren(
      ...fit.under.map(({ index, clearance }) => {
        const f = flat.furniture[index],
          small = rooms[roomAt(flat.rooms, ...f.at)]?.name[lang] || '',
          free = cm(clearance),
          value = t.gap(free)
        return row(
          {
            name: f[lang],
            small,
            value,
            title: t.underLabel(f[lang], small, free),
            mark: { at: f.at, text: value, title: f[lang] }
          },
          on
        )
      })
    )
  }

  return {
    /** A new flat or a new robot: the answer is on its way. `again`: the same flat with something moved in it. */
    wait(made, again) {
      now = null
      list.wait()
      if (made.plan !== plan?.of && !again) list.forget()
      const { plan: next, dock } = made
      if (next !== plan?.of) {
        plan = next && { of: next, whole: { ...next, dock } }
        chart.wait()
        if (next && dock) worker.postMessage({ id: (measured = ++questions), plan: plan.whole })
        else chart.show(null)
      }
      fill(sizeOf(made.spec))
      chart.pick(2 * made.spec.radius, made.spec.height)
      verdict('', ui.t.measuring)
      compare()
      if (!again) $('under').style.visibility = 'hidden' // most flats have such furniture, so its place is kept
    },
    /** This robot cannot even start here. */
    none() {
      verdict(ui.t.no)
      list.clear()
      $('under').hidden = true
    },
    show(news) {
      now = { ...news, size: sizeOf(news.spec) }
      answer()
      compare()
      list.show(news)
      if (plan)
        worker.postMessage({ id: (asked = ++questions), plan: plan.whole, robot: news.spec, places: news.fit.blocked })
    },
    translate() {
      for (const { b, name, size } of presets) {
        write(b.firstElementChild, name[ui.lang])
        b.title = ui.t.preset(name[ui.lang], ...size.map((v) => ui.number(v, v % 1 ? 1 : 0)))
      }
      compare()
      chart.translate()
      list.translate()
      if (now) answer()
      else if ($('verdict').firstChild) verdict('', ui.t.measuring)
      else if ($('answer').textContent) verdict(ui.t.no)
    },
    turn: list.turn,
    marks: list.marks,
    get verdict() {
      return `${list.story} ${$('answer').textContent}. ${$('verdict').textContent.trim()}`.trim()
    },
    /** The narrowest of the largest places, as the page shows it. */
    get gap() {
      return now?.fit.blocked.length ? shown(now.fit.blocked[0].gap) : 0
    },
    get fit() {
      return now?.fit
    }
  }
}
