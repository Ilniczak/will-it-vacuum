// Packs files into a zip without squeezing them. The same files always give the same bytes: no clock, no system in it.

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1
  return n
})
export function crc32(bytes) {
  let c = 0xffffffff
  for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

const UTF8 = 0x0800,
  DAY = (1 << 5) | 1 // 1 January 1980, the first day zip knows

/** @param files [{ path, data }], `data` a string or a Uint8Array; returns a Uint8Array */
export function zip(files) {
  const text = new TextEncoder(),
    parts = [],
    index = [],
    seen = new Set()
  let at = 0
  const add = (list, bytes) => {
    list.push(bytes)
    return bytes.length
  }
  const record = (size, fields) => {
    const bytes = new Uint8Array(size),
      view = new DataView(bytes.buffer)
    let p = 0
    for (const [width, value] of fields) {
      if (width === 4) view.setUint32(p, value, true)
      else view.setUint16(p, value, true)
      p += width
    }
    return bytes
  }
  for (const file of files) {
    const path = file.path
    if (!path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..') || seen.has(path))
      throw new Error(`Not a usable name in a zip: ${path}`)
    seen.add(path)
    const name = text.encode(path),
      data = typeof file.data === 'string' ? text.encode(file.data) : file.data,
      // Shared by the header in front of a file and its line in the index: version, flags, method, time, day, crc, sizes, name, extra.
      common = [
        [2, 20],
        [2, UTF8],
        [2, 0],
        [2, 0],
        [2, DAY],
        [4, crc32(data)],
        [4, data.length],
        [4, data.length],
        [2, name.length],
        [2, 0]
      ],
      start = at
    at += add(parts, record(30, [[4, 0x04034b50], ...common]))
    at += add(parts, name)
    at += add(parts, data)
    add(index, record(46, [[4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, start]]))
    add(index, name)
  }
  const size = index.reduce((s, b) => s + b.length, 0),
    end = record(22, [
      [4, 0x06054b50],
      [2, 0],
      [2, 0],
      [2, files.length],
      [2, files.length],
      [4, size],
      [4, at],
      [2, 0]
    ]),
    out = new Uint8Array(at + size + end.length)
  let p = 0
  for (const b of [...parts, ...index, end]) {
    out.set(b, p)
    p += b.length
  }
  return out
}
