// The homes of others come from where their makers put them: fetched once, checked against a checksum, kept in study/homes/raw/ (or in
// the folder named by FLATBOT_HOMES) and never committed. Addresses name a commit, so what they point to cannot change.
import { createHash } from 'node:crypto'
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import path from 'node:path'

const PROCTHOR =
    'https://media.githubusercontent.com/media/allenai/procthor-10k/439193522244720b86d8c81cde2e51e3a4d150cf/',
  RAW = 'https://raw.githubusercontent.com/'

// The checksums of the ProcTHOR houses are the ones its own repository gives for them (Git LFS).
export const FILES = {
  'procthor-test.jsonl.gz': {
    url: PROCTHOR + 'test.jsonl.gz',
    bytes: 5022093,
    sha256: '9a9fa6f134e76fe87f3fd92c00883651cf9fadf4e9ad4072d6d73be229f001dc'
  },
  'procthor-val.jsonl.gz': {
    url: PROCTHOR + 'val.jsonl.gz',
    bytes: 5094681,
    sha256: 'd808540514e26b6726cd2790490e669b572eeb94febb5188a2f403591dd21721'
  },
  'procthor-assets.json': {
    url: RAW + 'allenai/procthor/53d5bd4c8c96a699e6a615dc390abb670cc9d353/procthor/databases/asset-database.json',
    bytes: 1497002,
    sha256: 'a292c54a227e16b27db81e6bc105c863e674cd6c1ec892d231886ea7604395d4'
  },
  'swiss-dwellings.json': {
    url: RAW + 'alexnieves-cs/frontier-fly/6fd7944b9eca531cb481f64b37cff2ae571fcd16/public/plans/swiss-dwellings.json',
    bytes: 198202,
    sha256: '57a28771f7006abcee60faeedecd7b5037a5d16e1c44e103e8df82a5e8bbcab6'
  }
}

export const folder = () => process.env.FLATBOT_HOMES || path.join(import.meta.dirname, 'raw')

const sum = (data) => createHash('sha256').update(data).digest('hex')

/** One of FILES as a Buffer, from the disk if it is there, and only if it is what it should be. */
export async function fetched(name) {
  const { url, bytes, sha256 } = FILES[name],
    file = path.join(folder(), name),
    kept = await readFile(file).catch(() => null)
  if (kept && sum(kept) === sha256) return kept
  const answer = await fetch(url).catch((e) => {
    throw new Error(`${url} cannot be reached: ${e.cause?.message || e.message}`)
  })
  if (!answer.ok) throw new Error(`${url} answers ${answer.status}`)
  const data = Buffer.from(await answer.arrayBuffer())
  if (sum(data) !== sha256)
    throw new Error(`${url} is not the file it should be: ${data.length} bytes instead of ${bytes}, or changed inside`)
  await mkdir(folder(), { recursive: true })
  await writeFile(file + '.part', data)
  await rename(file + '.part', file)
  return data
}
