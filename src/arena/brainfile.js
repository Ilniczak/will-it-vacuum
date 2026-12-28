// A brain as text: checking that it can be read at all, and packing it into a link and back.
const MOST = 60_000 // characters; nobody writes a longer brain by hand, and a small link must not unpack into a huge one

/**
 * Reads the code without running any of it. Returns null when it is fine, or { error, line } or { reason, line }.
 * Only the browser's own reader knows the line of a syntax error, and it tells it only when a whole classic script fails to load. So the
 * code goes to a throwaway worker, behind a `throw` that stops it before its first line. Then `export` has to go; the line numbers stay.
 */
export function problemIn(code) {
  if (code.length > MOST) return Promise.resolve({ reason: 'tooLong' })
  const line = importIn(code)
  if (line) return Promise.resolve({ reason: 'noImport', line })
  const plain = code
      .replace(/^([ \t]*)export[ \t]+default\b/gm, (_, indent) => `${indent}0,`)
      .replace(/^([ \t]*)export(?=[ \t]+(const|let|var|function|class)\b)/gm, '$1'),
    url = URL.createObjectURL(new Blob(["'use strict';throw 0;" + plain], { type: 'text/javascript' })),
    worker = new Worker(url)
  return new Promise((resolve) => {
    const done = (answer) => {
      clearTimeout(timer)
      worker.terminate()
      URL.revokeObjectURL(url)
      resolve(answer)
    }
    const timer = setTimeout(done, 3000, null)
    worker.onerror = (e) => {
      e.preventDefault()
      const [, error] = /SyntaxError:?\s*(.*)/.exec(e.message || '') || [],
        line = e.lineno || null,
        [word] = /\b(yield|await)\b/.exec(code.split('\n')[line - 1]) || []
      if (!error) done(null)
      // Browsers know what these two mean elsewhere, and their advice would lead astray.
      else if (word && /reserved|await|yield/.test(error)) done({ reason: word === 'await' ? 'await' : 'noStar', line })
      else done({ error, line })
    }
  })
}

/**
 * The line with the word `import`, or null. There is nothing a brain could need, and the simulator's own files would tell it where the
 * robot really is. No matter where the word stands: whoever wants to get past a cleverer test than this one will find a way.
 */
export function importIn(code) {
  const k = code.split('\n').findIndex((text) => /\bimport\b/.test(text))
  return k < 0 ? null : k + 1
}

const FORGOTTEN =
  /(?:^|[;{})=!]|\belse|\b(?:if|while)\s*\()\s*\w+\.(forward|back|turn|face|goTo|follow|sweep|untilBump|dock|wait)\(/

/** A move without yield* in front: the one slip nothing else tells you about. Returns { reason, line, move } or null. */
export function forgotten(code) {
  const lines = code.split('\n').map((text) => FORGOTTEN.exec(text.replace(/\/\/.*/, ''))),
    k = lines.findIndex(Boolean)
  return k < 0 ? null : { reason: 'forgotten', line: k + 1, move: lines[k][1] }
}

const through = (bytes, stream) => new Blob([bytes]).stream().pipeThrough(stream)

/** Code as text for a link. */
export async function pack(code) {
  const bytes = await new Response(
    through(new TextEncoder().encode(code), new CompressionStream('deflate-raw'))
  ).arrayBuffer()
  let s = ''
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b)
  return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '')
}

/** The code in a link, or null when the link is damaged. */
export async function unpack(text) {
  try {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0)),
      reader = through(bytes, new DecompressionStream('deflate-raw')).getReader(),
      parts = []
    for (let size = 0; ;) {
      const { done, value } = await reader.read()
      if (done) return await new Blob(parts).text()
      if ((size += value.length) > MOST * 2) return null
      parts.push(value)
    }
  } catch {
    return null
  }
}
