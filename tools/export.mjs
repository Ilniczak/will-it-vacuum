// From a plan to files for a simulator, without a browser. Run it with --help.
import fs from 'node:fs'
import path from 'node:path'
import { parseArgs } from 'node:util'
import { FORMATS } from '../src/formats.js'
import { check, expand, fromLink, label } from '../src/plan/plan.js'
import { english } from '../src/reasons.js'
import { robotOf } from '../src/spec.js'
import { zip } from '../src/plan/zip.js'

const HELP = `Turns a flat into files for other tools.

  node tools/export.mjs <flat> --format <format> [--out <folder or .zip>]

<flat> is one of
  plans/studio.json        a plan in a file
  random:12                a made-up flat; the same number always gives the same one
  "https://...#plan=..."   a link from the editor, or just the code after #plan=

--format, -f
${FORMATS.map((f) => `  ${f.id.padEnd(8)}  ${f.hint.en}`).join('\n')}
  all       every one of them, each in its own folder

--out, -o     where to put the files: a folder (made if needed) or a name ending in .zip. The default is out/
--robot       another robot, diameter x height in cm, as in 32x8. The default is 34x9.5
--lang        language of the names on the floor plan: en or pl. The default is en
`

class Mistake extends Error {} // the person's, not ours: shown without a stack

async function planFrom(text) {
  const random = /^random:(.*)$/.exec(text)
  if (random) {
    if (!/^\d{1,9}$/.test(random[1])) throw new Mistake(`After random: there should be a whole number, as in random:12`)
    const { generate } = await import('../src/plan/generate.js')
    return check(generate(+random[1]))
  }
  if (/[?&]flat=/.test(text)) {
    const q = new URL(text, 'http://localhost').searchParams,
      id = q.get('flat')
    if (id === 'random') return planFrom(`random:${q.get('seed') || 1}`)
    if (/^[a-z-]+$/.test(id) && fs.existsSync(new URL(`../plans/${id}.json`, import.meta.url)))
      return check(JSON.parse(fs.readFileSync(new URL(`../plans/${id}.json`, import.meta.url), 'utf8')))
  }
  const link = /#(?:.*&)?plan=([\w-]+)/.exec(text)
  if (link) return fromLink(link[1])
  if (fs.existsSync(text)) {
    if (fs.statSync(text).isDirectory()) throw new Mistake(`${text} is a folder, not a plan`)
    let raw
    try {
      raw = JSON.parse(fs.readFileSync(text, 'utf8'))
    } catch {
      throw new Mistake(`${text} is not a JSON file`)
    }
    return check(raw)
  }
  if (/^[\w-]{40,}$/.test(text)) return fromLink(text)
  throw new Mistake(`There is no file ${text}. A flat can be a file, random:12 or a link; see --help`)
}

async function main() {
  let args
  try {
    args = parseArgs({
      allowPositionals: true,
      options: {
        format: { type: 'string', short: 'f' },
        out: { type: 'string', short: 'o', default: 'out' },
        robot: { type: 'string', default: '34x9.5' },
        lang: { type: 'string', default: 'en' },
        help: { type: 'boolean', short: 'h' }
      }
    })
  } catch (e) {
    throw new Mistake(`${e.message.split('. ')[0]}. See --help`)
  }
  const { values: v, positionals } = args
  if (v.help || (!positionals.length && !v.format)) return process.stdout.write(HELP)
  if (positionals.length !== 1) throw new Mistake('Say which flat: a file, random:12 or a link. See --help')
  if (!v.format) throw new Mistake(`Say which format: ${FORMATS.map((f) => f.id).join(', ')} or all`)
  const all = v.format === 'all',
    formats = FORMATS.filter((f) => all || f.id === v.format)
  if (!formats.length)
    throw new Mistake(`There is no format ${v.format}. There are: ${FORMATS.map((f) => f.id).join(', ')} and all`)
  if (!['en', 'pl'].includes(v.lang)) throw new Mistake('--lang should be en or pl')
  const size = /^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$/.exec(v.robot)
  if (!size || size[1] < 20 || size[1] > 60 || size[2] < 4 || size[2] > 30)
    throw new Mistake('--robot should be diameter x height in cm, as in 32x8: 20 to 60 across, 4 to 30 high')

  const plan = await planFrom(positionals[0]),
    flat = expand(plan),
    spec = robotOf(+size[1], +size[2])
  for (const { kind, index } of flat.problems)
    console.error(
      `Left out: opening ${index + 1} (${plan.openings[index].kind}) ${kind === 'openings-overlap' ? 'overlaps another one' : 'is not in a wall'}`
    )
  const files = formats.flatMap((f) =>
    f.files(flat, spec, v.lang).map(({ path: p, data }) => ({ path: all ? `${f.id}/${p}` : p, data }))
  )
  if (v.out.endsWith('.zip')) {
    fs.mkdirSync(path.dirname(v.out), { recursive: true })
    fs.writeFileSync(v.out, zip(files))
    return console.log(
      `${label(plan.name) || 'The flat'}: ${files.length} ${files.length === 1 ? 'file' : 'files'} in ${v.out}`
    )
  }
  for (const f of files) {
    const to = path.join(v.out, f.path)
    fs.mkdirSync(path.dirname(to), { recursive: true })
    fs.writeFileSync(to, f.data)
    console.log(to)
  }
}

main().catch((e) => {
  // check() and fromLink() already speak plainly; anything with a system code is about the disk.
  const known = e instanceof Mistake || (e.constructor === Error && !e.code)
  console.error(e.code ? `Could not write the files: ${e.message}` : known ? english(e.message) : e.stack)
  process.exitCode = 1
})
