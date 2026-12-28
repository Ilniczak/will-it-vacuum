// Homes of others by name, for the study and for whoever wants to drive in one:
//
//   procthor:12        house 12 of the ProcTHOR-10K test split, counted from 0
//   procthor-val:12    the same of the validation split, which stays shut unless `final` says that this is the main run
//   swiss:3            a flat that was built, by its place in the extract or by its id: swiss:sd-8e52f9f6f8
import { docked, gridOf } from './flat.js'
import * as procthor from './procthor.js'
import * as swiss from './swiss.js'

/** @returns { id, flat, left, about, ... }: the home, what was left out of it, and whose it is */
export async function homeBy(name, { final = false } = {}) {
  const [, kind, what] = /^(procthor|procthor-val|swiss):(.+)$/.exec(name) || []
  if (!kind) throw new Error(`There is no home called ${name}`)
  return kind === 'swiss'
    ? { ...(await swiss.flatAt(what)), about: swiss.ABOUT }
    : { ...(await procthor.houseAt(what, kind === 'procthor' ? 'test' : 'val', { final })), about: procthor.ABOUT }
}

/** Why a home is no use for a study of robot vacuums, or null when it is. The rules were fixed before the validation split was opened. */
export function unfit({ flat }) {
  if (flat.rooms.length < 2) return 'it has a single room'
  if (gridOf(flat).leaks) return 'a piece of its outer wall is missing'
  if (!docked(flat)) return 'there is no place for a dock'
  return null
}
