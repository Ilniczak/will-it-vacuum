#!/usr/bin/env node
// Houses of ProcTHOR-10K (Allen Institute for AI, Apache License 2.0) for our robot. Fetches them on first use, 7 MB, checked by checksum.
//
//   node tools/procthor.mjs plan 4 33 --out houses     as plans: open them in the editor or export them for a simulator
//   node tools/procthor.mjs flat 4 --out houses        with the exact measures of the source, for worldOf() in study/homes/flat.js
//   node tools/procthor.mjs list --out study/homes/lists     which of the test houses can be used, and why the others cannot
//
// Numbers count the lines of the split from 0. `--split val --final` opens the validation houses: only for the main run of the study.
import { parseArgs } from 'node:util'
import { listOf, put } from '../study/homes/out.js'
import { planOf } from '../study/homes/plan.js'
import { ABOUT, houseAt, houses } from '../study/homes/procthor.js'

const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      split: { type: 'string', default: 'test' },
      final: { type: 'boolean', default: false }
    }
  }),
  [what, ...numbers] = positionals,
  { split, final, out } = values

if (what === 'list') {
  const list = await listOf(houses(split, { final }), {
    about: ABOUT,
    files: [`procthor-${split}.jsonl.gz`, 'procthor-assets.json'],
    command: `node tools/procthor.mjs list${split === 'test' ? '' : ` --split ${split} --final`}`,
    call: ({ id }) => +id.split('-').at(-1)
  })
  await put(list, `procthor-${split}.json`, out)
} else if ((what === 'plan' || what === 'flat') && numbers.length) {
  for (const n of numbers) {
    const home = await houseAt(n, split, { final })
    if (what === 'flat') await put({ source: { house: home.id, ...ABOUT }, ...home.flat }, `${home.id}.flat.json`, out)
    else {
      const { plan, moved, stuck, lost } = planOf(home, ABOUT)
      await put(plan, `${home.id}.json`, out)
      console.error(
        `${home.id}: furniture moved up to ${Math.round(100 * moved)} cm out of the walls` +
          (stuck.length ? `, not moved: ${stuck.join(', ')}` : '') +
          (lost ? `, ${lost} openings without a wall` : '')
      )
    }
  }
} else {
  console.error(
    'node tools/procthor.mjs plan|flat <number> ... [--out folder]\nnode tools/procthor.mjs list [--out folder]'
  )
  process.exitCode = 1
}
