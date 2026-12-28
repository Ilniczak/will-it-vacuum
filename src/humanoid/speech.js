// A small ear for commands in Polish and English. It knows the things, the places of this flat and a handful of verbs, nothing
// more: no language model, so it always says when it did not understand.
import { KINDS, plain } from '../plan/home.js'
import { ITEMS } from './items.js'

const VERBS = [
  ['stop', /^(stop|halt|wait|enough|przestan|stoj|dosc|zatrzym|czekaj|poczekaj|anuluj|cancel)/],
  ['water', /^(podle|podlac|podlew|water$)/],
  ['wipe', /^(wytrz|wycier|zetrz|przetrz|wipe)/],
  ['wash', /^(umyj|przemyj|pozmyw|wash$|scrub)/], // only what it can wipe: it knows nothing about cars and dogs
  ['clean', /^(wyczysc|clean$)/], // a table is wiped, a flat is tidied
  ['vacuum', /^(odkurz|zamiec|zamiat|vacuum|hoover|mop$|sweep)/],
  ['set', /^(nakry|zastaw|set$|lay$)/],
  ['tidy', /^(posprzat|sprzat|uporzadk|ogarn|tidy|declutter)/],
  ['clear', /^(oprozn|clear$|empty$)/], // like tidying, but only when it says what
  ['find', /^(znajd|znalez|poszuk|szuk|gdzie|find|where|look$)/],
  ['home', /^(odloz|odklad|odnies|schow|away)/],
  ['back', /^back$/], // "back" is home, "back on the table" is not
  ['go', /^(idz|podejdz|chodz|przejdz|wroc|go$|walk|come)/]
]
const ALL = /^(wszystk|everything|all$|every$|rzecz|things|naczyni|dishes|surfaces|powierzchni)/,
  PLURAL = /^(kubki|kubkow|miski|misek|mugs|cups|bowls|naczyni|dishes|tables|stoly|stoliki|blaty|counters)/,
  FROM = /^(z|ze|spod|from|off)$/,
  // Furniture its hands do not fit into, and what it can do nothing with.
  CLOSED =
    /^(book(shel|cas)|shel[fv]|cupboard|wardrobe|closet|fridge|dishwasher|regal|polk|szaf[aeiy]|garderob|lodow|zmywark)/,
  OTHER =
    /^(window|okn|okien|mirror|lustr|bathtub|wann|shower|prysznic|oven|piekarnik|wall|scian|car$|samochod|dog$|cat$|pies|psa$|kot)/,
  THE = /^(the|a|an|my|moj|moje|moja)$/,
  WITHIN = /^(in|w|we|przy|pod|by|at|of|the|my|room|pokoj|pokoju)$/, // joins two place words into one: "desk in the study"
  // Said with "clean" or "wipe", these name nothing in particular; any other word it does not know does.
  VAGUE =
    /^(please|robot|flat|home|house|place|apartment|room|mess|crumbs|down|again|then|with|this|that|prosze|mieszkani|dom$|pokoj|balagan|okruszk|potem|jeszcze|teraz|sobie|tutaj)|ly$|^.{1,3}$/,
  MESS = /\b(make|zrob|narob)( \S+){0,2} (mess|balagan)\b|^mess\b|\bnabalagan\S*/, // but not "tidy up this mess"
  NOT = /\b(dont|do not|never|nie) (?!know|see|remember|find|you|mind|wiem|widz|pamiet|mog|moz)/

/** Everything a word may point at: the places of this flat and, after them, the kinds of furniture it does not have. */
const targets = (home) => [
  ...home.places.map((p) => ({ id: p.id, match: p.match, area: p.area, room: home.rooms[p.room]?.match })),
  ...Object.keys(KINDS)
    .filter((k) => !home.places.some((p) => p.kind === k))
    .map((k) => ({ id: 'no ' + k, match: KINDS[k].match, missing: k }))
]

/** How well a word names each target: 10 and more for the thing itself, 3 for the room it is in, 2 for one it suits. */
function pointsAt(word, all) {
  const fit = (stems) => Math.max(0, ...(stems || []).map((m) => (word.startsWith(m) ? m.length : 0))),
    found = all.map((t) => [t.id, fit(t.match), fit(t.area), fit(t.room)]),
    // The longest beginning wins, so "stolik" is not a "stół" and "bedroom" is not a bed.
    most = Math.max(0, ...found.flatMap(([, ...n]) => n))
  if (!most) return null
  return {
    points: Object.fromEntries(
      found.map(([id, own, area, room]) => [id, own === most ? 10 + own : room ? 3 : area ? 2 : 0])
    ),
    room: !found.some(([, own]) => own === most)
  }
}

/** Consecutive words that name one place, as { places, kind, from, room, many }: put together, "kitchen table" is a table. */
function phrases(words, hits, home) {
  const out = [],
    all = targets(home)
  let open = null
  words.forEach((w, i) => {
    if (hits[i]) {
      if (open && hits[i].place && WITHIN.test(words[i - 1]))
        hits[i] = null // "the table by the window"
      else open = null
      return
    }
    const p = pointsAt(w, all)
    if (/^\d+$/.test(w) && !open) return // "bedroom 2", but not any 2
    if (!p) {
      if (!WITHIN.test(w) && !(w === 'na' && words[i + 1]?.startsWith('but'))) open = null // "szafka na buty"
      return
    }
    if (!open) {
      let k = i - 1
      while (THE.test(words[k] || '')) k--
      open = { points: {}, from: FROM.test(words[k] || ''), room: true, at: i }
      out.push(open)
    }
    for (const [id, n] of Object.entries(p.points)) open.points[id] = (open.points[id] || 0) + n
    open.room &&= p.room
    open.many ||= PLURAL.test(w)
  })
  for (const p of out) {
    const top = Math.max(...Object.values(p.points)),
      best = all.filter((t) => p.points[t.id] === top)
    /** The places these words fit best, the most useful first; or the kind of furniture this flat lacks. */
    p.places = best.flatMap((t) => home.place(t.id) || [])
    p.kind = p.places.length ? null : best[0].missing
    hits[p.at] = { place: p }
  }
}

/**
 * What a sentence asks for, as goals for the planner; those it cannot serve say why: unclear, nowhere, cannot. A `mess` is for
 * whoever scatters the things, not for the robot.
 */
export function understand(text, home) {
  const all = plain(text)
      .replace(/['\u2019]/g, '')
      .replace(/\bclean(ing)? up\b/g, 'tidy'),
    goals = []
  if (NOT.test(all)) return [{ kind: 'cannot', what: 'not' }]
  if (MESS.test(all)) goals.push({ kind: 'mess' })
  const words = all
      .replace(MESS, ' ')
      .split(/[^a-z0-9]+/)
      .filter(Boolean),
    hits = words.map((w, i) => hear(w, i, words, home))
  phrases(words, hits, home)
  words.forEach((w, i) => {
    if (!VAGUE.test(w)) hits[i] ??= { odd: true }
  })
  return listen(hits, home, goals)
}

/** What one word means by itself, or null: { verb }, { all }, { place }, { items, loose } or { odd }. */
function hear(w, i, words, home) {
  const before = words[i - 1] || '',
    after = words[i + 1] || '',
    verb = VERBS.find(([, r]) => r.test(w))?.[0]
  // "bring me water" is not about plants.
  if (verb === 'water' && /^(me|some|of|with|hot|cold)$/.test(before) && !words.some((q) => /^(plant|flower)/.test(q)))
    return { odd: true }
  if (verb) return { verb }
  if (ALL.test(w)) return { all: true }
  const room = home.rooms.some((r) => r.match.some((m) => w.startsWith(m)))
  if (CLOSED.test(w) && !room) return { place: { places: [], kind: 'closed' } }
  if (OTHER.test(w) && !room) return { place: { places: [], kind: 'other' } }
  // "the can to the desk", but not "can you" and not once more in "watering can".
  const can = w === 'can' && before !== 'watering' && !/^(you|the|it|i|we)$/.test(after),
    kinds = can ? ['can'] : Object.keys(ITEMS).filter((k) => ITEMS[k].match.some((m) => w.startsWith(m)))
  if (!kinds.length) return null
  const exact = kinds.filter((k) => ITEMS[k].colour?.some((c) => before.startsWith(c) || after.startsWith(c)))
  return {
    items: exact.length ? exact : PLURAL.test(w) ? kinds : [kinds[0]],
    loose: !exact.length && kinds.length > 1 && !PLURAL.test(w) ? kinds : null
  }
}

/** Goes through a sentence word by word: a verb closes what was said before it, a place completes it. */
function listen(hits, home, goals) {
  let verb = null,
    things = [],
    all = false,
    odd = false,
    source = null,
    last = null // the place named before: "clear the table and wipe it"
  const wipeable = home.places.filter((p) => home.wiping(p.id).left.length),
    nowhere = (what) => goals.push({ kind: 'nowhere', what }),
    /** Things to a place, or each to where it belongs. */
    put = (p) => {
      for (const { items, loose } of things)
        for (const item of items) {
          const any = loose ? { any: loose } : {},
            slot = home.homeOf[item]
          if (p?.kind) nowhere(p.kind)
          else if (p) {
            const place = p.places.find((q) => home.accepts(q, item)) || p.places[0]
            goals.push({ kind: 'at', item, place: place.id, ...any })
          } else goals.push({ kind: 'at', item, place: slot?.split(':')[0], slot })
        }
      things = []
    },
    wipe = (p) => {
      const some = (p?.places || wipeable).filter((q) => wipeable.includes(q))
      if ((p?.kind || p?.places[0].kind) === 'floor') goals.push({ kind: 'cannot', what: 'floor' })
      else if (p?.kind) nowhere(p.kind)
      else if (some.length && (all || p?.many)) for (const q of some) goals.push({ kind: 'wipe', place: q.id })
      else goals.push({ kind: 'wipe', ...(p && { place: p.places[0].id }) })
    },
    find = () => {
      for (const { items, loose } of things)
        goals.push({ kind: 'find', item: items[0], ...(loose ? { any: loose } : {}) })
    },
    close = () => {
      if (things.length) {
        if (verb === 'find') find()
        else if (['home', 'back'].includes(verb) || (source && !verb))
          put(null) // "take the book off the table"
        else goals.push({ kind: 'unclear', items: things.flatMap((t) => t.items) })
      } else if (all && verb === 'find') for (const item of home.items) goals.push({ kind: 'find', item })
      else if (source && (all || ['tidy', 'clear'].includes(verb))) {
        if (source.kind) nowhere(source.kind)
        else
          for (const q of source.room ? source.places : source.places.slice(0, 1))
            goals.push({ kind: 'clear', place: q.id })
      } else if (odd && ['clean', 'wipe'].includes(verb)) nowhere('other')
      else if (verb === 'wipe') wipe(last)
      else if (all || verb === 'tidy' || verb === 'clean') goals.push({ kind: 'tidy' })
      things = []
      all = odd = false
      source = verb = null
    }
  for (const h of hits) {
    if (!h) continue
    if (h.odd) odd = true
    else if (h.verb === 'home' && things.length && verb !== 'find') {
      put(null) // "put the book away"
      verb = null
    } else if (h.verb === 'back') {
      if (things.length) verb = 'back'
      else if (verb !== 'go') verb = 'home' // "bring back the book"
    } else if (h.verb) {
      close()
      verb = h.verb
      if (verb === 'stop') return [{ kind: 'stop' }]
      if (verb === 'water') goals.push({ kind: 'water' })
      if (verb === 'vacuum') goals.push({ kind: 'cannot', what: 'floor' })
      if (verb === 'set') {
        const { place, slots } = home.seats || {}
        if (!slots) goals.push({ kind: 'cannot', what: 'set' })
        else
          for (const [item, i] of Object.entries(slots)) goals.push({ kind: 'at', item, place, slot: `${place}:${i}` })
      }
      if (['water', 'set', 'vacuum'].includes(verb)) verb = 'done'
    } else if (h.all)
      all = !['wiped', 'wash', 'done'].includes(verb) // "water all plants" is not about things
    else if (h.items) {
      if (['done', 'wiped'].includes(verb)) verb = null
      if (verb === 'back') {
        put(null) // "put the book back and the mug on the table"
        verb = null
      }
      if (verb !== 'wipe') things.push(h) // "wipe the table with the cloth"
    } else if (h.place) {
      const p = h.place
      if (verb === 'done')
        verb = null // "water the plant", "set the table": the place belongs to the verb
      else if (['wipe', 'wash', 'clean', 'wiped'].includes(verb)) {
        if (verb === 'clean' && p.room) source = p
        else wipe(p)
        all = false
        verb = source ? 'tidy' : 'wiped' // "wipe the table and the desk"
      } else if (p.from) source = p
      else if (things.length && verb !== 'find') {
        put(p)
        verb = null
      } else if (['tidy', 'clear'].includes(verb)) source = p
      else if (verb === 'go') {
        if (p.kind) nowhere(p.kind)
        else goals.push({ kind: 'go', place: p.places[0].id })
        verb = null
      }
      if (!p.kind) last = p
    }
  }
  close()
  return goals
}
