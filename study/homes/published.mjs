// Takes from the deposit of Sokienah, Bouzir and Berkouk what our answers are compared with, house by house, and writes lists/published.json:
//
//   node study/homes/published.mjs wheelchair_reachability_audit_deposit_v1.0.zip     from https://doi.org/10.5281/zenodo.24377545
//
// The same archive holds their answers for the validation houses, which belong to the main run of the study. Only the three files named
// here are ever unpacked, all of them about the test houses. So leave the archive packed.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { inflateRawSync } from 'node:zlib'

// With the checksums the deposit gives for them in its MANIFEST_SHA256.txt.
const FILES = {
  'exact_vs_raster_test.csv': '8e2e41330c2ca2a206efec4db328a428e29d7bdccaca59900354fdd4d81995d7',
  'dstar02_test.csv': 'fa71630209e7f15771c44ba30dac954e437883d01b7e319b383f6414e0abebac',
  'full_repair_test_760.csv': '3b8a7dd1332bab796ce074b994af3c10c953415711d1b1ad15d28a796f102279'
}

/** One file out of a zip archive. */
function unpacked(zip, name) {
  const end = zip.lastIndexOf('PK\x05\x06', undefined, 'latin1')
  let at = zip.readUInt32LE(end + 16)
  while (at < end) {
    const [method, , , , size, , long, extra, note] = [10, 12, 14, 16, 20, 24, 28, 30, 32].map((o, k) =>
        k === 4 ? zip.readUInt32LE(at + o) : zip.readUInt16LE(at + o)
      ),
      file = zip.toString('utf8', at + 46, at + 46 + long),
      from = zip.readUInt32LE(at + 42)
    if (file === `outputs/revision/${name}`) {
      const data = from + 30 + zip.readUInt16LE(from + 26) + zip.readUInt16LE(from + 28),
        packed = zip.subarray(data, data + size)
      return method ? inflateRawSync(packed) : packed
    }
    at += 46 + long + extra + note
  }
  throw new Error(`The archive has no ${name}`)
}

/** Lines of a table with commas, none of them inside a value, as objects. */
const read = (text) => {
  const [head, ...lines] = text
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(','))
  return lines.map((l) => Object.fromEntries(head.map((h, k) => [h, l[k]])))
}

const file = process.argv[2]
if (!file) {
  console.error('node study/homes/published.mjs <the archive from https://doi.org/10.5281/zenodo.24377545>')
  process.exit(1)
}
const zip = await readFile(file),
  [exact, raster, repairs] = Object.entries(FILES).map(([name, sum]) => {
    const data = unpacked(zip, name)
    if (createHash('sha256').update(data).digest('hex') !== sum) throw new Error(`${name} is not the file it should be`)
    return read(data.toString('utf8'))
  }),
  // test_00012 is house 12 of the test split, counted from 0, as it is here.
  house = (r) => +r.house_id.replace(/^test_/, ''),
  not = (rows, open) => rows.filter((r) => !open(r)).map(house),
  widest = Object.fromEntries(raster.map((r) => [house(r), +r.dstar]))

const out = {
  about:
    'ProcTHOR test houses as Sokienah, Bouzir and Berkouk (Buildings 16(23), 4842, 2026) found them. Made by `node study/homes/published.mjs` from their deposit.',
  source: {
    name: 'Wheelchair-Scale Reachability in Synthetic and Digitized Homes: code, frozen analysis plan, per-layout results and Accessibility Data Card, version 1.0',
    license: 'CC-BY-4.0',
    url: 'https://doi.org/10.5281/zenodo.24377545',
    attribution: 'Sokienah, Y., Bouzir, T. A. K., Berkouk, D. (2026). Zenodo. doi:10.5281/zenodo.24377545.',
    changes: 'Three tables cut down to the columns used here, houses named by their number alone.',
    files: FILES
  },
  houses: Object.keys(widest).map(Number), // the ones with two rooms or more
  shut: {
    about:
      'Houses in which a disc of that width, in metres, does not get from the front door to a room of every kind: at 0.4 on their squares of 2 cm, else by their exact polygons.',
    0.4: not(raster, (r) => +r.dstar >= 0.4),
    0.76: not(exact, (r) => r.exact_760 === 'True'),
    0.915: not(exact, (r) => r.exact_915 === 'True')
  },
  // In the order of `houses`: the widest disc that gets to a room of every kind, in metres, on their squares of 2 cm.
  widest: Object.values(widest),
  repairs: {
    about:
      'Houses that a disc of 0.76 m could not go through and can once one thing stands elsewhere, both on their squares of 2 cm. `moved` is the way of its middle in metres, `widest` the widest disc before and after. Whether it was turned by 90 degrees as well is not recorded. Theirs is a search for any place that works, not for the nearest.',
    list: repairs
      .filter((r) => r.moved_m && widest[house(r)] < 0.76 && +r.dstar02_inroom >= 0.76)
      .map((r) => ({
        house: house(r),
        thing: r.obj,
        moved: +r.moved_m,
        widest: [widest[house(r)], +r.dstar02_inroom]
      }))
  }
}
const text = JSON.stringify(out, null, 2)
  .replace(/\[\s+([\d.,\s]+?)\s+\]/g, (_, l) => `[${l.replace(/\s+/g, ' ')}]`)
  .replace(/\{\s+("house"[^}]+?)\s+\}/g, (_, l) => `{ ${l.replace(/\s+/g, ' ')} }`)
await writeFile(path.join(import.meta.dirname, 'lists/published.json'), text + '\n')
console.log(
  `${out.houses.length} houses, ${[0.4, 0.76, 0.915].map((w) => `${out.shut[w].length} shut at ${w} m`).join(', ')}, ${out.repairs.list.length} repairs`
)
