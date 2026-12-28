// Two small helpers for making and changing the page.
export const $ = (id) => document.getElementById(id)

/** make('li', { className: 'x' }, 'text', child) */
export function make(tag, props = {}, ...children) {
  const e = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) k.includes('-') ? e.setAttribute(k, v) : (e[k] = v)
  e.append(...children)
  return e
}

/** An icon from the sheet at the top of index.html. */
export function icon(name) {
  const NS = 'http://www.w3.org/2000/svg',
    e = document.createElementNS(NS, 'svg'),
    use = document.createElementNS(NS, 'use')
  e.setAttribute('class', 'icon')
  e.setAttribute('aria-hidden', 'true')
  use.setAttribute('href', '#i-' + name)
  e.append(use)
  return e
}

/** Writes a text only when it is news, so that nothing repaints for nothing. */
export const write = (e, text) => {
  if (e.textContent !== text) e.textContent = text
}
