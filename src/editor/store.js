// What stays in this browser between visits: the plan (through flats.js), the ones it replaced, and the picture being traced.
import { keepMine, mine } from '../flats.js'
import { check } from '../plan/plan.js'

const EARLIER = 'will-it-vacuum-plan-earlier',
  SPARE = 4

/** Returns false when the browser refuses to keep anything, for example in a private window. */
export function keep(plan) {
  try {
    keepMine(plan)
    return true
  } catch {
    return false
  }
}
export { mine }

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** A flat that is about to be replaced is put aside, so that opening a sample never costs anybody their own flat. */
export function setAside(plan) {
  try {
    const now = check(plan),
      rest = earlier().filter((p) => !same(p, now))
    localStorage.setItem(EARLIER, JSON.stringify([now, ...rest].slice(0, SPARE)))
  } catch {
    // no storage, or nothing drawn yet
  }
}
/** The last few flats that were put aside, newest first. */
export const earlier = () => {
  try {
    return JSON.parse(localStorage.getItem(EARLIER)).map(check)
  } catch {
    return []
  }
}

// ---------- the picture underneath ----------

const shelf = (mode, work) =>
  new Promise((done, fail) => {
    const open = indexedDB.open('will-it-vacuum', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('editor')
    open.onerror = () => fail(open.error)
    open.onsuccess = () => {
      const deal = open.result.transaction('editor', mode),
        ask = work(deal.objectStore('editor'))
      deal.oncomplete = () => done(ask.result)
      deal.onerror = () => fail(deal.error)
    }
  })

/** { blob, w, h, x, y, scale, strength }, or null to forget it. */
export const keepPicture = (picture) =>
  shelf('readwrite', (s) => {
    if (!picture) return s.delete('picture')
    const { url, ...rest } = picture
    return s.put(rest, 'picture')
  }).catch(() => {})

export const keptPicture = () =>
  shelf('readonly', (s) => s.get('picture')).then(
    (p) => (p ? { ...p, url: URL.createObjectURL(p.blob) } : null),
    () => null
  )

/** Reads a picture file and makes it small enough to drag around smoothly. */
export async function openPicture(file) {
  const image = await createImageBitmap(file),
    most = 2000,
    k = Math.min(1, most / Math.max(image.width, image.height)),
    canvas = document.createElement('canvas')
  canvas.width = Math.round(image.width * k)
  canvas.height = Math.round(image.height * k)
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  const blob = await new Promise((done) => canvas.toBlob(done, 'image/webp', 0.85))
  return { blob, url: URL.createObjectURL(blob), w: canvas.width, h: canvas.height }
}

// ---------- files ----------

function download(name, data, type = 'application/octet-stream') {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
export const fileName = (name) =>
  name
    .replace(/[łŁ]/g, 'l')
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9 _-]/g, '')
    .trim()
    .replace(/[ _]+/g, '-') || 'flat'

/** Hands over what an export format makes: the file itself if there is one, a zip if there are more. */
export async function exported(format, flat, spec, name, lang) {
  const files = await format.files(flat, spec, lang)
  if (files.length === 1) return download(`${name}.${files[0].path.split('.').at(-1)}`, files[0].data)
  const { zip } = await import('../plan/zip.js')
  download(`${name}-${format.id}.zip`, zip(files), 'application/zip')
}
