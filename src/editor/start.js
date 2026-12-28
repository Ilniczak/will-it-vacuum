// The first question: an empty room, a picture to trace, a made-up flat, a sample, or the flat from last time.
import { FLATS, drawn } from '../flats.js'
import { check, label } from '../plan/plan.js'
import { h } from './bench.js'
import { miniature } from './drawing.js'
import { ROOMS } from './text.js'
import * as store from './store.js'

const $ = (id) => document.getElementById(id)
const PHOTO =
  '<svg class="drawing photo" viewBox="0 0 64 48" aria-hidden="true"><rect x="6" y="4" width="52" height="40" rx="2"/><path d="M14 12h22v14H14zM36 12h14v24H28V26"/></svg>'

const lone = (desk) => ({
  flatbot: 1,
  name: desk.t.unnamed,
  height: 2.6,
  rooms: [{ name: ROOMS[desk.lang][0], floor: 'oak', rects: [[0, 0, 5.12, 3.92]] }],
  openings: [],
  furniture: []
})

/**
 * @param lay   puts a flat on the board: (choice, { fresh }), fresh when it is the visitor's own from the first moment
 * @param pick  asks for a 'file' or a 'photo'
 */
export function starter(desk, { lay, pick }) {
  let samples = null

  const card = (picture, title, hint, onclick) => {
    const art = h('span', { className: 'art' })
    art.innerHTML = picture
    return h('button', { type: 'button', className: 'card', onclick }, art, h('b', {}, title), h('small', {}, hint))
  }
  const go =
    (choice, options = {}) =>
    () => {
      $('start').close()
      lay(choice, options)
    }

  return async function start() {
    const { t, lang } = desk,
      name = (plan) => label(plan.name, lang)
    if (!$('start').open) $('start').showModal()
    $('startLead').textContent = t.startLead
    $('startLead').classList.remove('bad')
    $('startFile').onclick = () => pick('file')
    const mine = !desk.own && store.mine(),
      first = [
        ...(mine ? [card(miniature(mine), t.current, name(mine), go({ id: 'mine', plan: mine }))] : []),
        card(miniature(lone(desk)), t.one, t.oneHint, go({ id: 'mine', plan: lone(desk) }, { fresh: true })),
        card(PHOTO, t.photo, t.photoHint, () => pick('photo')),
        ...store
          .earlier()
          .map((plan) => card(miniature(plan), t.earlier, name(plan), go({ id: 'mine', plan }, { fresh: true })))
      ]
    $('cards').replaceChildren(...first)

    // The rest has to be fetched or made up. What does not arrive is simply not offered.
    const seed = 1 + Math.floor(Math.random() * 9999)
    samples ||= Promise.all(
      FLATS.map((id) =>
        drawn(id).then(
          (plan) => ({ id, plan }),
          () => null
        )
      )
    )
    const made = await import('../plan/generate.js').then(
        ({ generate }) => ({ id: 'random', seed, plan: check(generate(seed)) }),
        () => null
      ),
      ready = (await samples).filter(Boolean)
    if (!$('start').open || lang !== desk.lang) return
    $('cards').replaceChildren(
      ...first,
      ...(made ? [card(miniature(made.plan), t.random, t.randomHint, go(made))] : []),
      ...ready.map((s) => card(miniature(s.plan), name(s.plan), t.sample, go(s)))
    )
  }
}
