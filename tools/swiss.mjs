#!/usr/bin/env node
// 80 flats that were built, from Swiss Dwellings (Archilyse AG, CC BY 4.0), for our robot. They have no furniture. Fetches them on first
// use, 200 kB, checked by checksum.
//
//   node tools/swiss.mjs flat 3 sd-8e52f9f6f8 --out flats    walls, doors, windows and rooms, for worldOf() in study/homes/flat.js
//   node tools/swiss.mjs list --out study/homes/lists              which of them can be used, and why the others cannot
//
// There is no `plan` here. A plan has inner walls of 12 cm and outer ones of 30 cm; these walls are what they are.
import { parseArgs } from 'node:util'
import { listOf, put } from '../study/homes/out.js'
import { ABOUT, flatAt, flats } from '../study/homes/swiss.js'

const { values, positionals } = parseArgs({ allowPositionals: true, options: { out: { type: 'string' } } }),
  [what, ...names] = positionals

if (what === 'list') {
  const list = await listOf(flats(), {
    about: ABOUT,
    files: ['swiss-dwellings.json'],
    command: 'node tools/swiss.mjs list',
    call: ({ id, split }) => `${split} ${id}`
  })
  await put(list, 'swiss.json', values.out)
} else if (what === 'flat' && names.length) {
  for (const name of names) {
    const { id, source, flat } = await flatAt(name)
    await put({ source: { flat: id, ...source, ...ABOUT }, ...flat }, `${id}.flat.json`, values.out)
  }
} else {
  console.error('node tools/swiss.mjs flat <number or id> ... [--out folder]\nnode tools/swiss.mjs list [--out folder]')
  process.exitCode = 1
}
