// What the two import tools share: the list of homes that can be used, and files that say whose homes they are.
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { FILES } from './fetch.js'
import { unfit } from './index.js'

/** Which homes of a file can be used, by `call(home)`, and which not and why. `left` counts what was left out of the homes in use. */
export async function listOf(homes, { about, files, command, call }) {
  const use = [],
    excluded = {},
    left = {}
  for await (const home of homes) {
    const why = unfit(home)
    if (why) {
      ;(excluded[why] ??= []).push(call(home))
      continue
    }
    use.push(call(home))
    for (const { what, why } of home.left) left[`${what}: ${why}`] = (left[`${what}: ${why}`] || 0) + 1
  }
  return {
    about: `Made by \`${command}\` from the files below. ${use.length} homes can be used.`,
    source: { ...about, files: Object.fromEntries(files.map((f) => [f, FILES[f].sha256])) },
    use,
    excluded,
    left: Object.fromEntries(Object.entries(left).sort((a, b) => b[1] - a[1]))
  }
}

/** Writes a home, or a list of them, to a file in `folder`, or to the terminal without one. */
export async function put(what, name, folder) {
  const text = JSON.stringify(what, null, 1) + '\n'
  if (!folder) return process.stdout.write(text)
  await mkdir(folder, { recursive: true })
  await writeFile(path.join(folder, name), text)
  console.log(`${path.join(folder, name)}  ${(text.length / 1024).toFixed(0)} kB`)
}
