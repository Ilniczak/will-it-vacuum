// Why a plan cannot be used, in Polish. check() in plan/plan.js says it in plain English, for every page and every program; here are its
// sentences and what they become. Names of fields stay as they stand in the file: that is what its owner has to look for.
import { FURNITURE } from './plan/furniture.js'

const WHO = { Room: 'Pokój', Opening: 'Otwór', Furniture: 'Mebel', 'Extra wall': 'Dodatkowa ściana' },
  THE = {
    'The dock': 'Baza',
    'The heading of the dock': 'Kierunek bazy',
    'The height of the ceiling': 'Wysokość sufitu',
    'The name of the flat': 'Nazwa mieszkania',
    'The source': 'Źródło'
  },
  OPENING = { door: 'drzwi', passage: 'przejście', window: 'okno', entry: 'drzwi wejściowe' },
  PART = {
    'its name': 'nazwa',
    'a corner': 'róg prostokąta',
    'its x': 'x',
    'its y': 'y',
    'its width': 'szerokość (w)',
    'its depth': 'głębokość',
    'its sill': 'wysokość parapetu (sill)',
    'its height': 'wysokość górnej krawędzi (head)',
    'its rot': 'obrót (rot)',
    'the height under it': 'prześwit (under)',
    'its thickness t': 'grubość (t)'
  },
  LISTS = {
    rooms: ['pokoje (rooms)', 'pokoi'],
    openings: ['otwory (openings)', 'otworów'],
    'pieces of furniture': ['meble (furniture)', 'mebli'],
    'extra walls': ['dodatkowe ściany (walls)', 'dodatkowych ścian']
  }

// "Room 3 (Kitchen): its name"
function who(text) {
  const [, kind, number, name = '', of] =
    /^(Room|Opening|Furniture|Extra wall) (\d+)(?: \((.*)\))?(?:: (.*))?$/.exec(text) || []
  if (kind) {
    const said =
      (kind === 'Opening' && OPENING[name]) || (kind === 'Furniture' && FURNITURE[name]?.pl.toLowerCase()) || name
    return `${WHO[kind]} ${number}${said && ` (${said})`}${of ? `: ${PART[of] || of}` : ''}`
  }
  const [one, part] = text.split(': ')
  return (THE[one] || one) + (part ? `: ${PART[part] || part.replace(/^its /, '')}` : '')
}
const list = (text, form) => {
  const [, room] = /^rectangles of (.*)$/.exec(text) || []
  if (room) return `${form ? 'prostokątów' : 'prostokąty (rects)'}, ${who(room)}`
  return LISTS[text]?.[form] || text
}
const given = (text = '') =>
  text &&
  `, a nie ${text
    .slice(6)
    .replace(/^a list$/, 'lista')
    .replace(/^an object$/, 'obiekt')}`

const RULES = [
  [/^This is not a plan$/, () => 'To nie jest plan'],
  [/^This is not a flatbot plan/, () => 'To nie jest plan mieszkania (jego pole „flatbot” powinno mieć wartość 1)'],
  [/^This link is damaged/, () => 'Ten link jest uszkodzony i nie da się z niego odczytać planu'],
  [/^A plan needs at least one room$/, () => 'Plan musi mieć co najmniej jeden pokój'],
  [
    /^Too many rectangles in all rooms: (\d+)\. The most is (\d+)$/,
    (n, most) => `Za dużo prostokątów we wszystkich pokojach: ${n}. Może ich być najwyżej ${most}`
  ],
  [
    /^Too many (.*): (\d+)\. The most is (\d+)$/,
    (what, n, most) => `Za dużo ${list(what, 1)}: ${n}. Może ich być najwyżej ${most}`
  ],
  [
    /^The flat is (\d+) m long\. It cannot be more than (\d+) m$/,
    (n, most) => `Mieszkanie ma ${n} m długości, a może mieć najwyżej ${most} m`
  ],
  [
    /^(.*) should be an object with a name and rects$/,
    (w) => `${who(w)}: to powinien być obiekt z polami name i rects`
  ],
  [/^(.*): a rectangle should be four numbers, (.*)$/, (w, form) => `${who(w)}: prostokąt to cztery liczby, ${form}`],
  [/^(.*) is thinner than 30 cm$/, (w) => `${who(w)}: ma mniej niż 30 cm szerokości`],
  [/^(.*) has no floor: /, (w) => `${who(w)}: nie ma podłogi, w rects potrzebny jest co najmniej jeden prostokąt`],
  [
    /^(.*) should be a door, a passage, a window or an entry(, not .*)?$/,
    (w, g) => `${who(w)}: kind to door, passage, window albo entry${given(g)}`
  ],
  [
    /^(.*) should have a type, such as sofa or bed$/,
    (w) => `${who(w)}: brakuje typu (type), na przykład sofa albo bed`
  ],
  [/^(.*): there is no such type as (.*)$/, (w, type) => `${who(w)}: nie ma takiego typu jak ${type}`],
  [/^(.*): its size should be \[width, depth\]$/, (w) => `${who(w)}: size to [szerokość, głębokość]`],
  [
    /^(.*): its color should look like (#\w+)(, not .*)?$/,
    (w, c, g) => `${who(w)}: color zapisuje się jak ${c}${given(g)}`
  ],
  [/^(.*) is shorter than 5 cm$/, (w) => `${who(w)}: ma mniej niż 5 cm długości`],
  [
    /^The source should be an object with texts such as name and license(, not .*)?$/,
    (g) => `Źródło: source to obiekt z tekstami, na przykład name i license${given(g)}`
  ],
  [
    /^The source: its url should begin with (https:\/\/)(, not .*)?$/,
    (s, g) => `Źródło: url powinien zaczynać się od ${s}${given(g)}`
  ],
  [/^The (.*) should be a list$/, (what) => `To powinna być lista: ${list(what, 0)}`],
  [
    /^(.*) should say where it (is|begins|ends)(?: \((?:from|to)\))?: \[x, y\] in metres$/,
    (w, how) =>
      `${who(w)}: brakuje ${{ is: 'miejsca (at)', begins: 'początku (from)', ends: 'końca (to)' }[how]}, [x, y] w metrach`
  ],
  [
    /^(.*) should be a number from (\S+) to (\S+?)(, not .*)?$/,
    (w, a, b, g) => `${who(w)}: to liczba od ${a} do ${b}${given(g)}`
  ],
  [/^(.*) should be text(, not .*)?$/, (w, g) => `${who(w)}: to powinien być tekst${given(g)}`]
]

/** @param why  the message of an Error from check() or fromLink(). A sentence nobody has translated comes back as it is. */
export function polish(why) {
  for (const [form, say] of RULES) {
    const m = form.exec(why)
    if (m) return say(...m.slice(1))
  }
  return why
}

/** And in English: src/plan/ is sealed for the study and still calls a plan of a flat by the project's former name. */
export const english = (text) => text.replace(/^This is not a flatbot plan/, 'This is not a plan of a flat')
