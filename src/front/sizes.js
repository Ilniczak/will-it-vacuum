// "What size fits here": the floor a robot reaches over its diameter, one line for every height that makes a difference. The robot is a
// dot on it: it can be dragged, or moved with the arrow keys.
import { $, make, write } from './dom.js'

const NS = 'http://www.w3.org/2000/svg',
  FINE = 0.005, // metres between two diameters or heights one can choose here
  TICKS = [1, 2, 5, 10, 20, 50, 100, 200],
  LOWEST = 0.04, // nobody builds a lower robot
  WORDS = 0.42 // of the width: how much a label takes

const round = (v) => Math.round(v / FINE) * FINE

/**
 * @param ui      what shell() returned
 * @param onTry   called with (diameter, height) in metres while the dot moves
 * @param onDone  called when it stays
 */
export function sizes({ ui, onTry, onDone }) {
  const box = $('sizes'),
    plot = $('plot'),
    svg = plot.querySelector('svg'),
    dot = $('sizeDot')
  let table = null, // what the worker sent: { least, step, levels: [{ from, to, open, area }] }
    at = { d: 0.34, h: 0.095 },
    own = 0.095, // the height to come back to after a look at the other line
    frame = [0, 1], // square metres at the bottom and at the top
    timer

  const most = () => table.least + (table.levels[0].area.length - 1) * table.step,
    levelOf = (h) =>
      Math.max(
        0,
        table.levels.findLastIndex((l) => h >= l.from - 1e-6)
      ),
    // A size between two known ones counts as the next larger one, never better than it is.
    area = (d, k) => table.levels[k].area[Math.ceil((d - table.least) / table.step - 1e-6)],
    across = (d) => (d - table.least) / (most() - table.least),
    down = (m2) => (frame[1] - m2) / (frame[1] - frame[0]),
    held = (d) => Math.min(most(), Math.max(table.least, d))

  function draw() {
    const { t, number } = ui,
      every = table.levels.flatMap((l) => l.area),
      [low, high] = [Math.min(...every), Math.max(...every)],
      step = TICKS.find((s) => Math.ceil(high / s) - Math.floor(low / s) <= 3) || 500
    frame = [Math.floor(low / step) * step, Math.ceil(high / step) * step]
    if (frame[0] === frame[1]) frame[1] += step
    const lines = table.levels.map(({ area }) => {
        const p = document.createElementNS(NS, 'path')
        p.setAttribute(
          'd',
          area
            .map(
              (m2, i) => `${i ? 'L' : 'M'}${((100 * i) / (area.length - 1)).toFixed(2)} ${(100 * down(m2)).toFixed(2)}`
            )
            .join('')
        )
        return p
      }),
      marks = []
    for (let v = frame[0]; v <= frame[1]; v += step) {
      const p = document.createElementNS(NS, 'path')
      p.setAttribute('class', 'grid')
      p.setAttribute('d', `M0 ${100 * down(v)}H100`)
      lines.unshift(p)
      const text = make('span', { className: 'tick' }, v === frame[1] ? `${number(v)}\u00a0m²` : number(v))
      text.style.top = `${100 * down(v)}%`
      marks.push(text)
    }
    // A label hangs under the start of its line, where the next line leaves room for it. The first one may also stand on its line.
    const tall = 20 / (plot.clientHeight || 104), // folded away it has no height, but it will be this high
      till = held(table.least + WORDS * (most() - table.least)),
      cm = (v) => number(v * 100, Math.round(v * 1000) % 10 ? 1 : 0)
    if (table.levels.length > 1)
      table.levels.forEach((l, k) => {
        const y = down(area(till, k)),
          next = k + 1 < table.levels.length ? down(area(table.least, k + 1)) : 1,
          fits = next - y > tall
        if (!fits && k) return
        const text = make('span', { className: 'line' }, l.to === Infinity ? t.from(cm(l.from)) : t.below(cm(l.to)))
        text.style.top = `${100 * (fits ? y : down(area(table.least, k)) - tall)}%`
        text.dataset.level = k
        marks.push(text)
      })
    svg.replaceChildren(...lines)
    for (const e of plot.querySelectorAll('.tick, .line')) e.remove()
    plot.prepend(...marks)
    $('sizeAxis').replaceChildren(
      ...[20, 30, 40, 50, 60].map((d) => make('span', {}, d === 60 ? `${d}\u00a0cm` : String(d)))
    )
  }

  function place() {
    if (!table) return
    const k = levelOf(at.h),
      d = held(at.d),
      m2 = area(d, k),
      cm = (v) => ui.number(v * 100, Math.round(v * 1000) % 10 ? 1 : 0)
    dot.style.left = `${100 * across(d)}%`
    dot.style.top = `${100 * down(m2)}%`
    dot.setAttribute('aria-valuenow', cm(at.d).replace(',', '.'))
    dot.setAttribute('aria-valuetext', ui.t.sizeValue(cm(at.d), cm(at.h), ui.number(m2, 1)))
    ;[...svg.querySelectorAll('path:not(.grid)')].forEach((p, i) => p.classList.toggle('on', i === k))
    for (const e of plot.querySelectorAll('.line')) e.classList.toggle('on', +e.dataset.level === k)
    read(d, m2)
  }
  const read = (d, m2) =>
    write($('sizeRead'), ui.t.sizeRead(ui.number(d * 100, Math.round(d * 1000) % 10 ? 1 : 0), ui.number(m2, 1)))

  /** The height nearest to the visitor's own that belongs to this line. */
  function heightOn(k) {
    const { from, to } = table.levels[k]
    if (own >= from - 1e-6 && own < to - 1e-6) return own
    return own < from
      ? round(Math.ceil(from / FINE - 1e-6) * FINE)
      : Math.max(LOWEST, round(Math.ceil(to / FINE - 1e-6) * FINE - FINE))
  }
  function go(d, h) {
    d = held(round(d))
    if (Math.abs(d - at.d) < 1e-6 && Math.abs(h - at.h) < 1e-6) return
    at = { d, h }
    place()
    onTry(d, h)
  }
  const settle = (ms) => {
    clearTimeout(timer)
    timer = setTimeout(onDone, ms)
  }

  // ---------- hands ----------
  const under = (e) => {
    const b = plot.getBoundingClientRect(),
      d = held(round(table.least + ((e.clientX - b.left) / b.width) * (most() - table.least))),
      y = (e.clientY - b.top) / b.height
    let best = 0
    table.levels.forEach((_, k) => {
      if (Math.abs(down(area(d, k)) - y) < Math.abs(down(area(d, best)) - y)) best = k
    })
    return { d, k: best }
  }
  plot.addEventListener('pointerdown', (e) => {
    if (!table || !e.isPrimary || e.button) return
    plot.setPointerCapture(e.pointerId)
    plot.classList.add('held')
    clearTimeout(timer)
    const { d, k } = under(e)
    go(d, heightOn(k))
    e.preventDefault()
    dot.focus({ preventScroll: true })
  })
  plot.addEventListener('pointermove', (e) => {
    if (!table) return
    const { d, k } = under(e)
    if (plot.classList.contains('held')) return go(d, heightOn(k))
    if (e.pointerType !== 'mouse') return
    plot.style.setProperty('--x', across(d))
    plot.classList.add('read')
    read(d, area(d, levelOf(at.h)))
  })
  const off = (e) => {
    plot.classList.remove('read')
    if (!table) return
    if (plot.classList.contains('held') && e.type !== 'pointerleave') {
      plot.classList.remove('held')
      settle(0)
    }
    place()
  }
  for (const end of ['pointerup', 'pointercancel', 'pointerleave']) plot.addEventListener(end, off)

  dot.addEventListener('keydown', (e) => {
    if (!table) return
    const far = e.shiftKey ? 0.05 : 0.01,
      k = levelOf(at.h),
      to = {
        ArrowLeft: () => go(at.d - far, at.h),
        ArrowRight: () => go(at.d + far, at.h),
        ArrowUp: () => k > 0 && go(at.d, heightOn(k - 1)),
        ArrowDown: () => k + 1 < table.levels.length && go(at.d, heightOn(k + 1)),
        Home: () => go(table.least, at.h),
        End: () => go(most(), at.h)
      }[e.key]
    if (!to) return
    e.preventDefault()
    to()
    settle(500) // somebody may be on the way to another size
  })

  return {
    /** Another plan is being measured; until then the old line is not worth much. */
    wait: () => box.classList.add('old'),
    show(news) {
      table = news
      box.classList.remove('old')
      box.hidden = !news
      if (!news) return
      draw()
      place()
    },
    /** The robot has this size now. */
    pick(d, h) {
      if (Math.abs(h - at.h) > 1e-6) own = h // not chosen here
      at = { d, h }
      place()
    },
    /** The square metres a robot reaches; undefined when nobody knows. */
    reach: (d, h) => (table ? area(held(d), levelOf(h)) : undefined),
    translate() {
      if (!table) return
      draw()
      place()
    }
  }
}
