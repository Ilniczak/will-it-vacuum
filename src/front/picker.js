// Choosing a flat: small plans in a sheet that stays out of the way, and a dice that can be thrown again and again.
import { FLATS, drawn, mine, nameOf } from '../flats.js'
import { $, icon, make, write } from './dom.js'
import { thumbnail } from './drawing.js'

const throwDice = () => 1 + Math.floor(Math.random() * 9999)

/**
 * @param ui     what shell() returned
 * @param onPick called with { id, seed? }
 */
export function picker({ ui, onPick }) {
  const sheet = $('flats'),
    plans = new Map()
  let now = null,
    nothing = false, // the address led nowhere
    asked = false

  const tile = (id, picture, name, hint, seed) => {
    const b = make(
      'button',
      { type: 'button', className: 'tile' },
      make('span', { className: 'picture' }, picture),
      make('span', { className: 'name' }, name),
      make('small', {}, hint)
    )
    if (now?.id === id) b.setAttribute('aria-current', 'true')
    b.dataset.flat = id
    b.addEventListener('click', () => {
      onPick({ id, seed: seed?.() })
      if (id !== 'random') sheet.hidePopover()
    })
    return make('li', {}, b)
  }

  function list() {
    const { t, lang } = ui,
      own = mine(),
      last = document.activeElement?.closest('.tile')?.dataset.flat,
      draw = make(
        'a',
        { className: 'tile', href: 'draw.html' },
        make('span', { className: 'picture' }, icon('draw')),
        make('span', { className: 'name' }, t.drawOwn),
        make('small', {}, t.drawHint)
      )
    draw.dataset.flat = 'draw'
    $('tiles').replaceChildren(
      ...FLATS.filter((id) => plans.has(id)).map((id) => {
        const p = plans.get(id)
        return tile(id, thumbnail(p), nameOf(p, lang), t.rooms(p.rooms.length))
      }),
      tile('random', now?.id === 'random' ? thumbnail(now.plan) : icon('dice'), t.random, t.randomHint, throwDice),
      ...(own ? [tile('mine', thumbnail(own), t.mine, t.mineHint)] : []),
      make('li', {}, draw)
    )
    if (last) $('tiles').querySelector(`[data-flat="${last}"]`)?.focus()
  }

  // The plans of the other flats are small, but nobody needs them before the sheet opens.
  async function gather() {
    if (asked) return
    asked = true
    await Promise.all(
      FLATS.filter((id) => !plans.has(id)).map((id) =>
        drawn(id).then(
          (p) => plans.set(id, p),
          () => {} // a flat that is not there is not offered
        )
      )
    )
    list()
  }

  sheet.addEventListener('beforetoggle', (e) => {
    if (e.newState !== 'open') return
    list()
    gather()
  })
  $('dice').addEventListener('click', () => onPick({ id: 'random', seed: throwDice() }))

  function head() {
    const { t, lang, number } = ui,
      full = now && (nameOf(now.plan, lang) || (now.id === 'mine' ? t.mine : t.linked)),
      // Made-up flats have their size in the name; here it goes below.
      name = full?.replace(/, \d+ m²$/, '') || (nothing ? t.choose : t.loading),
      rooms = now?.data?.rooms || [],
      floor = rooms.reduce((sum, r) => sum + r.m2, 0),
      m2 = number(floor, floor < 2 ? 1 : 0) + '\u00a0m²'
    write($('flatName'), name)
    write($('flatHint'), !now ? ' ' : now.seed ? `${t.randomNo(now.seed)}, ${m2}` : `${m2}, ${t.rooms(rooms.length)}`)
    $('which').setAttribute('aria-label', t.chooseNow(name))
  }

  return {
    /** Tells the picker what is on the screen. */
    set(choice) {
      now = choice
      if (choice.plan && FLATS.includes(choice.id)) plans.set(choice.id, choice.plan)
      $('thumb').replaceChildren(choice.plan ? thumbnail(choice.plan) : '')
      head()
      if (sheet.matches(':popover-open')) list()
    },
    /** There is no flat to show, only a choice of others. */
    none() {
      nothing = true
      head()
    },
    gather,
    translate() {
      head()
      if (sheet.matches(':popover-open')) list()
    },
    get name() {
      return $('flatName').textContent
    }
  }
}
