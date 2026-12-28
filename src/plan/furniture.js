// The furniture catalogue: the one place that knows how big a thing is, what a low robot meets of it, and what lies on top.
// Sizes are metres, [width, depth]. A thing's back is its -y side; `rot` in a plan turns it clockwise on the page, in degrees.
//
//   low    what stands on the floor: 'box' the whole outline, 'legs' four legs, 'round' one circle, 'flat' nothing (a rug)
//   leg    [radius, distance from the edge to the middle of the leg]
//   under  free height below the body. A robot lower than this drives underneath and meets only the legs.
//   h      height of the whole thing, `top` height of the surface things can lie on
//   group  where the editor lists it
export const FURNITURE = {
  sofa: {
    en: 'Sofa',
    pl: 'Kanapa',
    group: 'living',
    size: [2.1, 0.95],
    h: 0.8,
    top: 0.44,
    low: 'box',
    leg: [0.025, 0.07],
    under: 0.08
  },
  loveseat: {
    en: 'Small sofa',
    pl: 'Mała kanapa',
    group: 'living',
    size: [1.5, 0.82],
    h: 0.78,
    top: 0.44,
    low: 'box',
    leg: [0.025, 0.07],
    under: 0.08
  },
  armchair: {
    en: 'Armchair',
    pl: 'Fotel',
    group: 'living',
    size: [0.8, 0.8],
    h: 0.8,
    top: 0.42,
    low: 'box',
    leg: [0.02, 0.07],
    under: 0.08
  },
  coffeeTable: {
    en: 'Coffee table',
    pl: 'Stolik kawowy',
    group: 'living',
    size: [1.05, 0.6],
    h: 0.42,
    top: 0.42,
    low: 'legs',
    leg: [0.03, 0.05],
    under: 0.36
  },
  tv: {
    en: 'TV unit',
    pl: 'Szafka z telewizorem',
    group: 'living',
    size: [1.8, 0.38],
    h: 1.25,
    top: 0.45,
    low: 'box',
    leg: [0.02, 0.05],
    under: 0
  },
  bookshelf: { en: 'Bookshelf', pl: 'Regał', group: 'living', size: [1.8, 0.32], h: 2, low: 'box', under: 0 },
  rug: { en: 'Rug', pl: 'Dywan', group: 'living', size: [2.5, 1.7], h: 0.012, low: 'flat', color: '#b9664a' },
  floorLamp: {
    en: 'Floor lamp',
    pl: 'Lampa stojąca',
    group: 'living',
    size: [0.28, 0.28],
    h: 1.6,
    low: 'round',
    radius: 0.14
  },
  plant: { en: 'Plant', pl: 'Roślina', group: 'living', size: [0.36, 0.36], h: 1.2, low: 'round', radius: 0.17 },

  counter: {
    en: 'Kitchen counter',
    pl: 'Blat kuchenny',
    group: 'kitchen',
    size: [2.4, 0.62],
    h: 0.92,
    top: 0.92,
    low: 'box',
    under: 0
  },
  island: {
    en: 'Kitchen island',
    pl: 'Wyspa kuchenna',
    group: 'kitchen',
    size: [1.6, 0.8],
    h: 0.92,
    top: 0.92,
    low: 'box',
    under: 0
  },
  fridge: { en: 'Fridge', pl: 'Lodówka', group: 'kitchen', size: [0.6, 0.66], h: 1.9, low: 'box', under: 0 },
  diningTable: {
    en: 'Dining table',
    pl: 'Stół',
    group: 'kitchen',
    size: [1.5, 0.8],
    h: 0.75,
    top: 0.75,
    low: 'legs',
    leg: [0.035, 0.07],
    under: 0.7
  },
  chair: {
    en: 'Chair',
    pl: 'Krzesło',
    group: 'kitchen',
    size: [0.44, 0.46],
    h: 0.84,
    top: 0.45,
    low: 'legs',
    leg: [0.02, 0.03],
    under: 0.41
  },

  bed: {
    en: 'Double bed',
    pl: 'Łóżko',
    group: 'bedroom',
    size: [1.6, 2.06],
    h: 0.95,
    top: 0.5,
    low: 'box',
    leg: [0.035, 0.08],
    under: 0.08
  },
  singleBed: {
    en: 'Single bed',
    pl: 'Łóżko pojedyncze',
    group: 'bedroom',
    size: [0.9, 2.04],
    h: 0.9,
    top: 0.48,
    low: 'box',
    leg: [0.03, 0.07],
    under: 0.08
  },
  nightstand: {
    en: 'Bedside table',
    pl: 'Stolik nocny',
    group: 'bedroom',
    size: [0.42, 0.42],
    h: 0.5,
    top: 0.5,
    low: 'box',
    leg: [0.015, 0.04],
    under: 0
  },
  dresser: {
    en: 'Chest of drawers',
    pl: 'Komoda',
    group: 'bedroom',
    size: [1.4, 0.45],
    h: 0.85,
    top: 0.85,
    low: 'box',
    under: 0
  },
  wardrobe: { en: 'Wardrobe', pl: 'Szafa', group: 'bedroom', size: [2, 0.6], h: 2.3, low: 'box', under: 0 },

  desk: {
    en: 'Desk',
    pl: 'Biurko',
    group: 'work',
    size: [1.4, 0.7],
    h: 0.75,
    top: 0.75,
    low: 'legs',
    leg: [0.03, 0.04],
    under: 0.7
  },
  officeChair: {
    en: 'Office chair',
    pl: 'Fotel biurowy',
    group: 'work',
    size: [0.54, 0.54],
    h: 1,
    low: 'round',
    radius: 0.27
  },
  shoeCabinet: {
    en: 'Shoe cabinet',
    pl: 'Szafka na buty',
    group: 'work',
    size: [1.1, 0.3],
    h: 0.9,
    top: 0.9,
    low: 'box',
    under: 0
  },
  doormat: {
    en: 'Doormat',
    pl: 'Wycieraczka',
    group: 'work',
    size: [0.9, 0.52],
    h: 0.012,
    low: 'flat',
    color: '#4b4f4d'
  },

  bathtub: { en: 'Bathtub', pl: 'Wanna', group: 'bath', size: [1.7, 0.72], h: 0.56, low: 'box', under: 0 },
  shower: { en: 'Shower', pl: 'Prysznic', group: 'bath', size: [0.9, 0.9], h: 2, low: 'box', under: 0 },
  toilet: { en: 'Toilet', pl: 'Toaleta', group: 'bath', size: [0.38, 0.6], h: 0.8, low: 'box', under: 0 },
  washbasin: {
    en: 'Washbasin',
    pl: 'Umywalka',
    group: 'bath',
    size: [0.8, 0.46],
    h: 0.86,
    top: 0.86,
    low: 'box',
    under: 0
  },
  washer: {
    en: 'Washing machine',
    pl: 'Pralka',
    group: 'bath',
    size: [0.6, 0.6],
    h: 0.85,
    top: 0.85,
    low: 'box',
    under: 0
  }
}

export const GROUPS = {
  living: { en: 'Living room', pl: 'Salon' },
  kitchen: { en: 'Kitchen', pl: 'Kuchnia' },
  bedroom: { en: 'Bedroom', pl: 'Sypialnia' },
  work: { en: 'Study and hall', pl: 'Gabinet i hol' },
  bath: { en: 'Bathroom', pl: 'Łazienka' }
}

/** One piece from a plan with everything the catalogue knows about it. Values in the plan win. */
export function piece(item) {
  const kind = FURNITURE[item.type]
  if (!kind) throw new Error(`Unknown furniture: ${item.type}`)
  return { ...kind, ...item, size: item.size || kind.size, rot: item.rot || 0 }
}

/** Turn a point given in a piece's own axes into plan coordinates. */
export function place({ at, rot = 0 }, [x, y]) {
  const a = (rot * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a)
  return [at[0] + x * c - y * s, at[1] + x * s + y * c]
}

/** The four corners of a piece on the floor, clockwise on the page. */
export function outline(p) {
  const [w, d] = p.size
  return [
    [-w / 2, -d / 2],
    [w / 2, -d / 2],
    [w / 2, d / 2],
    [-w / 2, d / 2]
  ].map((q) => place(p, q))
}

/** What a robot of a given height meets on the floor: { polys, circles }. */
export function footprint(p, robotHeight) {
  if (p.low === 'flat') return { polys: [], circles: [] }
  if (p.low === 'round')
    return { polys: [], circles: [[...p.at, (p.radius * Math.min(...p.size)) / Math.min(...FURNITURE[p.type].size)]] }
  if (p.low === 'box' && !(p.under > robotHeight)) return { polys: [outline(p)], circles: [] }
  const [r, inset] = p.leg || [0.025, 0.05],
    [w, d] = p.size,
    circles = []
  for (const i of [-1, 1])
    for (const j of [-1, 1]) circles.push([...place(p, [i * (w / 2 - inset), j * (d / 2 - inset)]), r])
  return { polys: [], circles }
}
