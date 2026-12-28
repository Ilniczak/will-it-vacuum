// The words for a piece of advice, the same on the front page and in the editor.
import { FURNITURE } from './plan/furniture.js'

// Whom to move: in Polish these change their endings, all others stay as they are.
const WHOM = {
  sofa: 'kanapę',
  loveseat: 'małą kanapę',
  tv: 'szafkę z telewizorem',
  floorLamp: 'lampę stojącą',
  plant: 'roślinę',
  fridge: 'lodówkę',
  dresser: 'komodę',
  wardrobe: 'szafę',
  shoeCabinet: 'szafkę na buty',
  doormat: 'wycieraczkę',
  washer: 'pralkę'
}
const small = (s) => (/^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1)),
  thing = { en: (type) => small(FURNITURE[type].en), pl: (type) => WHOM[type] || small(FURNITURE[type].pl) }

// `plan`: seen from straight above, as in the editor. In the model somebody stands in front of it.
const WAY = {
  en: {
    left: 'to the left',
    right: 'to the right',
    far: 'away from you',
    near: 'towards you',
    plan: { far: 'up the plan', near: 'down the plan' }
  },
  pl: {
    left: 'w lewo',
    right: 'w prawo',
    far: 'od siebie',
    near: 'do siebie',
    plan: { far: 'w górę planu', near: 'w dół planu' }
  }
}
const SAY = {
  en: {
    and: 'and',
    move: (what, way) => `Move the ${what} ${way}`,
    moved: (what, way) => `You moved the ${what} ${way}.`,
    bound: (cm) => `Less than ${cm} cm cannot work`,
    own: 'This gap is between the legs of one thing. Moving it does not help, lifting it up does.',
    dock: 'The dock itself is in the way here. Put it somewhere else.',
    walls: 'Walls or built-in furniture leave this gap, so there is nothing to move.',
    none: 'We found no sensible move of a single thing that opens this gap.'
  },
  pl: {
    and: 'i',
    move: (what, way) => `Przesuń ${what} o ${way}`,
    moved: (what, way) => `Przesunięto ${what} o ${way}.`,
    bound: (cm) => `Mniej niż ${cm} cm nie wystarczy`,
    own: 'To miejsce między nogami jednego mebla. Przesunięcie nic nie da, trzeba go podnieść.',
    dock: 'Zawadza tu sama baza robota. Postaw ją gdzie indziej.',
    walls: 'Za ciasno jest między ścianami albo zabudową, więc nie ma czego przesunąć.',
    none: 'Nie znaleźliśmy sensownego przesunięcia jednego mebla, które by tu pomogło.'
  }
}
const tidy = (s) => s.replace(/(\d) (?=cm|m²)/g, '$1\u00a0') // a number stays with its unit

/** A move as somebody sees it from where they stand: [centimetres to the right, centimetres towards them]. */
function seen({ dx, dy }, quarter) {
  const a = ((quarter || 0) * Math.PI) / 2
  return [dx * Math.cos(a) - dy * Math.sin(a), dx * Math.sin(a) + dy * Math.cos(a)].map((v) => Math.round(v * 100))
}

/**
 * "12 cm to the left and 5 cm towards you"
 * @param quarter  how the viewer stands: 0 in front of the plan's lower edge, 1 at its right edge, and so on. null: above it
 */
function way(move, lang, quarter) {
  const words = quarter === null ? { ...WAY[lang], ...WAY[lang].plan } : WAY[lang],
    [side, deep] = seen(move, quarter)
  return [
    side && `${Math.abs(side)} cm ${words[side < 0 ? 'left' : 'right']}`,
    deep && `${Math.abs(deep)} cm ${words[deep < 0 ? 'far' : 'near']}`
  ]
    .filter(Boolean)
    .join(` ${SAY[lang].and} `)
}

/**
 * @param advice   what consult() found
 * @param type     of the piece it wants to move
 * @param number   how this page writes numbers: (value, digits)
 * @returns { text, gain, bound, angle }: `bound` is '' where nothing is proven, or where it says next to nothing. `angle` is the way to
 *   go in degrees, clockwise from the right. For anything but a move there is only the text.
 */
export function phrase(advice, { type, lang, number, quarter }) {
  const say = SAY[lang]
  if (advice.kind !== 'move') return { text: say[advice.kind] }
  const cm = Math.floor(advice.atLeast + 1e-3), // down, so that it stays true
    [side, deep] = seen(advice, quarter)
  return {
    text: tidy(say.move(thing[lang](type), way(advice, lang, quarter))),
    gain: tidy(`+${number(advice.gained - advice.lost, 1)} m²`),
    bound: advice.sure && cm > 0 ? tidy(say.bound(cm)) : '',
    angle: Math.round((Math.atan2(deep, side) * 180) / Math.PI)
  }
}

/** The same when it is done. */
export const done = (advice, { type, lang, quarter }) =>
  tidy(SAY[lang].moved(thing[lang](type), way(advice, lang, quarter)))
