// Builds the paper from the results of the study, in one go: numbers, tables, figures, PDF.
//
//   node docs/paper/build.mjs study/out/full                            the paper, from the frozen main run and nothing else
//   node docs/paper/build.mjs study/out/full --added study/out/added    the same with the runs of study/added.json, those that are there
//   ... --recheck recheck.txt                                           and with what study/recheck.py has printed about the main run
//   node docs/paper/build.mjs study/out/quick --exploratory             a try with the development homes; every page says so
import { spawnSync } from 'node:child_process'
import { copyFile, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { draw } from './figures.mjs'
import { BUILD, asked, write } from './numbers.mjs'

const HERE = import.meta.dirname,
  [folder, options] = asked()

/** Runs a program and stops with what it says if it fails. */
function run(program, args, cwd = HERE) {
  const { error, status, stdout } = spawnSync(program, args, { cwd, encoding: 'utf8', maxBuffer: 1 << 26 })
  if (error) throw new Error(`${program} is missing. See docs/paper/README.md`)
  if (status) throw new Error(`${program} ${args.join(' ')}\n${stdout.split('\n').slice(-40).join('\n')}`)
}

const { figures } = await write(folder, options)
for (const [name, svg] of Object.entries(draw(figures))) {
  const file = path.join(BUILD, name)
  await writeFile(`${file}.svg`, svg)
  run('rsvg-convert', ['-f', 'pdf', '-o', `${file}.pdf`, `${file}.svg`])
}
const latex = () =>
  run('pdflatex', ['-interaction=nonstopmode', '-halt-on-error', '-output-directory=build', 'paper.tex'])
latex()
run('bibtex', ['build/paper'])
latex()
latex()
const lost = (await readFile(path.join(BUILD, 'paper.log'), 'latin1')).match(/(Citation|Reference) .* undefined/g)
if (lost) throw new Error(lost.join('\n'))

const pdf = path.join(HERE, options.exploratory ? 'paper-exploratory.pdf' : 'paper.pdf')
await copyFile(path.join(BUILD, 'paper.pdf'), pdf)
console.log(pdf)
