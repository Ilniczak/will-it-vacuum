// The shapes of the page, the same as in front.css, and how much of the picture words and buttons take in each.
export const stacked = matchMedia('(max-width: 820px) and (min-height: 501px), (max-width: 599px)') // a phone held upright
const low = matchMedia('(max-height: 500px) and (min-width: 600px)') // a phone on its side

/** @param cover 'first' while the headline is there, 'card' while the result is, 'why' while that explains itself, 'later' in between. Returns pixels. */
export function inset(cover) {
  const first = cover === 'first'
  if (stacked.matches) return { left: 16, right: 16, top: first ? 134 : 96, bottom: 18 }
  if (low.matches) return { left: 8, right: 8, top: 62, bottom: first ? 128 : 62 }
  // Beside the panel only a narrow strip is left: the flat goes above the button and the card, not next to them.
  if (innerWidth <= 960 && !first)
    return { left: 24, right: 24, top: 84, bottom: { card: 396, why: Math.min(580, innerHeight / 2) }[cover] || 152 }
  if (first) return { left: 88, right: 24, top: 78, bottom: innerWidth > 1240 ? 236 : 290 }
  // Up and to the right of the card.
  if (cover !== 'later') return { left: innerWidth > 1240 ? 448 : 372, right: 24, top: 84, bottom: 200 }
  return { left: 56, right: 56, top: 84, bottom: 96 }
}

export const DRAWN = 0.78 // the plan seen from above is a little smaller than the model, to keep clear of the headline

/** A long flat stands upright in an upright picture, `w` by `h` pixels. */
export function upright([x0, y0, x1, y1], w, h) {
  const { left, right, top, bottom } = inset('later')
  return h - top - bottom > w - left - right && x1 - x0 > y1 - y0
}
