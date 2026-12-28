// A flat that came as a 3D file has no plan to work its places out from, so it brings a list written by hand. The list is short;
// what it leaves out is filled in here, and the result looks like what src/plan/home.js makes.
import { KINDS } from '../plan/home.js'

const ROUND = { basket: 0.2, plant: 0.12, floor: 0.07 }, // how much floor these places take
  SPOUT = 0.2 // from the foot of the can up to the tap

/** @param home [the height map, { start, places, spots, homes, seats }] */
export function byHand([map, data]) {
  const { tap, pour, wipe } = data.spots,
    away = (s) => (p) =>
      Math.min(...p.slots.map(([x, y]) => Math.hypot(x - s.at[0], y - s.at[1]) + Math.abs(p.h - s.h) * 9)),
    nearest = (s) => data.places.reduce((a, b) => (away(s)(b) < away(s)(a) ? b : a)).id
  return [
    map,
    {
      ...data,
      places: data.places.map((p) => ({ kind: p.id, r: ROUND[p.id], soft: KINDS[p.id]?.soft, ...p })),
      spots: {
        tap: tap && { from: tap.h + SPOUT, ...tap },
        pour: [pour]
          .flat()
          .filter(Boolean)
          .map((s) => ({ near: 0.78, far: 0.92, ...s })),
        wipe: wipe.map((s) => ({ place: nearest(s), round: 0.14, ...s }))
      },
      seats: data.seats && { place: 'table', slots: data.seats }
    }
  ]
}
