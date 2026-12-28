// What all pages share: language, links between pages that keep the flat, short messages, and failing in plain words.
import { address } from './flats.js'

export const REPO = 'https://github.com/ilniczak/will-it-vacuum'
const PAGES = [
  ['vacuum', './'],
  ['arena', 'arena.html'],
  ['humanoid', 'humanoid.html'],
  ['draw', 'draw.html']
]
const NAMES = {
  en: {
    vacuum: 'Vacuum',
    arena: 'Arena',
    humanoid: 'Humanoid',
    draw: 'Draw a flat',
    pages: 'Pages',
    source: 'Source on GitHub',
    other: 'Przełącz na polski',
    sample: 'Open the sample flat',
    editor: 'Open it in the editor'
  },
  pl: {
    vacuum: 'Odkurzacz',
    arena: 'Arena',
    humanoid: 'Humanoid',
    draw: 'Narysuj mieszkanie',
    pages: 'Strony',
    source: 'Kod na GitHubie',
    other: 'Switch to English',
    sample: 'Otwórz przykładowe mieszkanie',
    editor: 'Otwórz w edytorze'
  }
}
const $ = (id) => document.getElementById(id)

/** A share as every page writes it: nothing is 100% before it is. */
export const percent = (share) => `${Math.floor(share * 100 + 1e-6)}%`
/** Seconds as minutes and seconds. The little more is for sums of many steps that end just short of a full second. */
export const clock = (s) => {
  const whole = Math.floor(s + 1e-3)
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`
}

/** What this browser remembers. Some refuse, for example in a private window: then nothing is kept, and nothing breaks. */
export const kept = {
  get(key) {
    try {
      return localStorage.getItem(key)
    } catch {
      return null
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value)
    } catch {
      // it lasts as long as the page
    }
  }
}

const preferred = () => {
  const here = new URLSearchParams(location.search).get('lang'),
    known = (lang) => ['en', 'pl'].includes(lang),
    asked = known(here) ? here : kept.get('will-it-vacuum-lang')
  if (known(here)) kept.set('will-it-vacuum-lang', here) // the next page is opened without it
  return known(asked) ? asked : (navigator.languages || []).some((l) => l.startsWith('pl')) ? 'pl' : 'en'
}

/**
 * Starts a page. It needs <nav id="pages">, <button id="lang"> and <p id="note">.
 *   data-t="key"      gets the text TEXT[lang].key
 *   data-label="key"  gets it as aria-label
 *   data-to="page"    a link to another page that opens the flat we are in
 * @param page      its name in PAGES
 * @param text      { en: {...}, pl: {...} }; `page` is the title
 * @param onChange  called with nothing when the language changes; read ui.t again
 */
export function shell({ page, text, onChange = () => {} }) {
  let lang = preferred(),
    timer,
    choice = null,
    failure = null, // says in the current language what has gone wrong
    ways = []
  const nav = $('pages'),
    links = PAGES.map(([id, href]) => {
      const a = document.createElement('a')
      if (id === page) a.setAttribute('aria-current', 'page')
      a.dataset.page = id
      a.href = href
      return a
    }),
    source = document.createElement('a')
  // On a narrow phone the names may not all fit: then the row can be pushed, and shows that it can.
  const edge = () => nav.classList.toggle('cut', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 2)
  nav.addEventListener('scroll', edge, { passive: true })
  new ResizeObserver(edge).observe(nav)
  source.href = REPO
  source.className = 'source'
  source.textContent = 'GitHub'
  nav.replaceChildren(...links, source)

  const ui = {
    get lang() {
      return lang
    },
    get t() {
      return text[lang]
    },
    number: (v, digits = 0) =>
      v.toLocaleString(lang === 'pl' ? 'pl-PL' : 'en-GB', {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits
      }),
    /** A short message over the picture. */
    note(message, ms = 5000) {
      clearTimeout(timer)
      $('note').textContent = message
      $('note').classList.add('on')
      timer = setTimeout(() => ui.quiet(), ms)
    },
    quiet: () => $('note').classList.remove('on'),
    /**
     * The page cannot go on. `key` is a text key; other words are shown as they are.
     * `out` says how to go on: [['sample', './'], ['editor', 'draw.html']], a name from NAMES or a text key and an address.
     * `why` is for a text that has a place for the reason.
     */
    fail(key, out = [], why = '') {
      const said = () => text[lang][key] ?? key
      failure = () => (typeof said() === 'function' ? said()(why) : said())
      ways = out
      $('stage').classList.add('failed', 'waiting')
      explain()
    },
    /** Something else has loaded after a failure. */
    mend() {
      failure = null
      ways = []
      $('stage').classList.remove('failed', 'waiting')
      explain()
    },
    /** Tell the links which flat they should open. */
    keep(flat) {
      choice = flat
      point()
    },
    get choice() {
      return choice
    },
    translate
  }
  function point() {
    if (!choice) return
    // Only a race needs to be told how robots know where they are.
    const to = (page) => page + address(page === 'arena.html' ? choice : { ...choice, position: null })
    links.forEach((a, i) => (a.href = to(PAGES[i][1])))
    for (const a of document.querySelectorAll('[data-to]')) a.href = to(a.dataset.to)
  }
  function explain() {
    $('loadingText').textContent = failure ? failure() : text[lang].loading
    $('stage').querySelector('.ways')?.remove()
    if (!ways.length) return
    const p = document.createElement('p')
    p.className = 'ways'
    p.append(
      ...ways.map(([name, href]) => {
        const a = document.createElement('a')
        a.href = href
        a.textContent = NAMES[lang][name] || text[lang][name]
        return a
      })
    )
    $('loadingText').after(p)
  }
  function translate() {
    const t = text[lang],
      names = NAMES[lang]
    document.documentElement.lang = lang
    document.title = t.page
    for (const e of document.querySelectorAll('[data-t]')) e.textContent = t[e.dataset.t]
    for (const e of document.querySelectorAll('[data-label]')) e.setAttribute('aria-label', t[e.dataset.label])
    for (const a of links) {
      const [word, ...rest] = names[a.dataset.page].split(' '),
        more = document.createElement('span')
      more.className = 'wide'
      more.textContent = rest.map((w) => '\u00a0' + w).join('')
      a.replaceChildren(word, more) // a phone has room for the first word only
    }
    const here = nav.querySelector('[aria-current]')
    if (here) nav.scrollLeft = here.offsetLeft + here.offsetWidth + 3 - nav.clientWidth
    edge()
    nav.setAttribute('aria-label', names.pages)
    source.setAttribute('aria-label', names.source)
    $('lang').textContent = lang === 'pl' ? 'EN' : 'PL'
    $('lang').setAttribute('aria-label', names.other)
    if (failure) explain()
    onChange()
  }
  function write() {
    const here = new URL(location.href)
    here.searchParams.set('lang', lang)
    history.replaceState(history.state, '', here)
  }
  $('lang').addEventListener('click', () => {
    lang = lang === 'pl' ? 'en' : 'pl'
    kept.set('will-it-vacuum-lang', lang)
    write()
    point()
    translate()
  })
  // Going back is about the flat: the language stays as chosen last, whatever that address says.
  addEventListener('popstate', () => new URLSearchParams(location.search).has('lang') && write())
  queueMicrotask(translate)
  return ui
}
