// The things the robot can handle. Metres. `grip` says where the palm goes, measured from the middle of the base: `back` behind the
// thing, `out` to the side of the hand that takes it, `up` above its base; `roll` -90 is palm down. `fist` holds the joint angles of
// the fingers (three) and the thumb (two) at which they touch the thing without cutting into it. `flat` things may lie on a cushion.
export const ITEMS = {
  mug: {
    round: true,
    grip: { back: -0.008, out: 0.06, up: 0.05, roll: 0, fist: [0.96, 0.41, 0.49, 1.77, -0.35] },
    match: ['kub', 'mug', 'cup'],
    colour: ['pomarancz', 'orange'],
    pl: ['pomarańczowy kubek', 'pomarańczowy kubek'],
    en: 'orange mug'
  },
  cup: {
    round: true,
    grip: { back: -0.008, out: 0.06, up: 0.05, roll: 0, fist: [0.96, 0.41, 0.49, 1.77, -0.35] },
    match: ['kub', 'mug', 'cup'],
    colour: ['bial', 'white'],
    pl: ['biały kubek', 'biały kubek'],
    en: 'white mug'
  },
  bowl: {
    round: true,
    grip: { back: 0.002, out: 0.088, up: 0.045, roll: 0, fist: [0.64, 0.19, 0.34, 0.9, 0.3] },
    match: ['misk', 'misecz', 'bowl'],
    colour: ['zielon', 'green'],
    pl: ['zielona miska', 'zieloną miskę'],
    en: 'green bowl'
  },
  dish: {
    round: true,
    grip: { back: 0.002, out: 0.088, up: 0.045, roll: 0, fist: [0.64, 0.19, 0.34, 0.9, 0.3] },
    match: ['misk', 'misecz', 'bowl'],
    colour: ['bial', 'white'],
    pl: ['biała miska', 'białą miskę'],
    en: 'white bowl'
  },
  book: {
    flat: true,
    grip: { back: 0.02, out: 0, up: 0.052, roll: -90, fist: [0.21, 0.03, 1.3, 0.21, -0.21] },
    match: ['ksiazk', 'book'],
    pl: ['książka', 'książkę'],
    en: 'book'
  },
  remote: {
    flat: true,
    grip: { back: 0.025, out: 0, up: 0.039, roll: -90, fist: [-0.1, 0.84, 1.3, 0.14, -0.15] },
    match: ['pilot', 'remote'],
    pl: ['pilot', 'pilota'],
    en: 'remote'
  },
  cloth: {
    flat: true,
    grip: { back: 0.02, out: 0, up: 0.04, roll: -90, fist: [0.14, 0, 0.05, 0.17, -0.17] },
    match: ['scier', 'szmat', 'cloth', 'rag'],
    pl: ['ściereczka', 'ściereczkę'],
    en: 'cloth'
  },
  ball: {
    flat: true,
    round: true,
    grip: { back: 0.018, out: 0, up: 0.138, roll: -90, fist: [0.41, 0.33, 0.37, 0.5, 0.3] },
    match: ['pilk', 'ball'],
    pl: ['piłka', 'piłkę'],
    en: 'ball'
  },
  can: {
    tip: [0.217, 0.185, 0], // where the water leaves the spout
    grip: {
      back: 0.182,
      out: 0.03,
      up: 0.11,
      roll: 0,
      side: true,
      open: [0.3, 0.75, 0.5, 0.2, -0.3],
      fist: [0.36, 1.27, 1.17, 0.29, -0.43]
    },
    match: ['konew', 'watering'],
    pl: ['konewka', 'konewkę'],
    en: 'watering can'
  }
}
export const OPEN = [0, 0.08, 0.08, 0.1, -0.05],
  LOOSE = [0.32, 0.45, 0.35, 0.35, 0.1]
