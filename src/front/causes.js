// After the run: why some of the floor is still dirty. Every reason has a colour, in the list and on the floor itself.
import { CAUSE } from '../score.js'
import { REPO } from '../shell.js'
import { $, make } from './dom.js'

// Told apart by colour-blind eyes too, on the dark floor and on the card. Orange means "too tight" on the whole page.
const INK = { out: [255, 125, 51], edge: [106, 165, 255], lanes: [242, 220, 107], never: [215, 127, 189] },
  LARGE = 2048, // squares: a texture larger than that is more than some graphics cards take
  LITTLE = 0.05 // square metres: less than that is a zero in the list

/** The reasons as a picture to lay on the floor, { data, nx, ny }: RGBA, the colour already multiplied by how much of the square is dirty. */
function coloured({ mask, nx, ny }) {
  const k = Math.ceil(Math.max(nx, ny) / LARGE),
    w = Math.ceil(nx / k),
    h = Math.ceil(ny / k),
    data = new Uint8Array(4 * w * h),
    sum = new Float32Array(4 * w * h),
    ink = Object.entries(INK).reduce((list, [why, c]) => ((list[CAUSE[why]] = [...c, 255]), list), [])
  for (let c = 0; c < mask.length; c++) {
    const colour = ink[mask[c]]
    if (!colour) continue
    const to = 4 * (((c / nx / k) | 0) * w + (((c % nx) / k) | 0))
    for (let q = 0; q < 4; q++) sum[to + q] += colour[q]
  }
  for (let c = 0; c < sum.length; c++) data[c] = sum[c] / (k * k)
  return { data, nx: w, ny: h }
}

/**
 * The question on the card, and the answer under it.
 * @param onAsk  called with the picture above when somebody wants to know, and with null when it is enough
 */
export function causes({ ui, onAsk }) {
  const button = $('ask'),
    answer = $('causes')
  let why = null, // what Floor.causes() has found
    picture = null

  function fill() {
    const { t, number } = ui
    $('causeList').replaceChildren(
      ...Object.keys(INK).flatMap((id) => {
        const m2 = why.missed[id]
        if (m2 < LITTLE) return []
        const key = make('i')
        key.style.background = `rgb(${INK[id].join(' ')})`
        return [make('li', {}, key, make('span', {}, t.causes[id]), make('b', {}, `${number(m2, 1)}\u00a0m²`))]
      })
    )
    $('study').href = `${REPO}/blob/main/docs/study.md`
  }
  function open(on) {
    button.setAttribute('aria-expanded', String(on))
    answer.hidden = !on
    onAsk(on ? (picture ??= coloured(why)) : null)
  }
  button.addEventListener('click', () => open(answer.hidden))

  return {
    /** The robot is done, perhaps for the second time in this run. */
    show(news) {
      why = news
      picture = null
      fill()
      open(!answer.hidden)
    },
    shut: () => open(false),
    translate: () => why && fill()
  }
}
