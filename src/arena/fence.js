// Locks what the language itself brings along, before a visitor's brain comes in. The simulator next to it uses the same Math and the same
// arrays: whoever put his own function in the place of Math.cos would hear with every look of the laser where the robot really is.
export const LANGUAGE =
  'Object Function Array Number parseFloat parseInt Boolean String Symbol Date Promise RegExp JSON Math Intl ArrayBuffer Uint8Array ' +
  'Int8Array Uint16Array Int16Array Uint32Array Int32Array Float16Array Float32Array Float64Array Uint8ClampedArray BigUint64Array ' +
  'BigInt64Array DataView Map BigInt Set WeakMap WeakSet WeakRef Proxy Reflect Iterator FinalizationRegistry decodeURI ' +
  'decodeURIComponent encodeURI encodeURIComponent escape unescape isFinite isNaN eval structuredClone'

/** Call it once everything of our own has been loaded. Afterwards nobody, we included, can change any of these. */
export function fence() {
  const seen = new Set()
  const lock = (thing) => {
    if (thing === null || (typeof thing !== 'object' && typeof thing !== 'function') || seen.has(thing)) return
    seen.add(thing)
    Object.freeze(thing)
    lock(Object.getPrototypeOf(thing))
    for (const key of Reflect.ownKeys(thing)) {
      const { value, get, set } = Object.getOwnPropertyDescriptor(thing, key)
      for (const part of [value, get, set]) lock(part)
    }
  }
  for (const name of LANGUAGE.split(' ')) {
    const value = globalThis[name]
    if (value === undefined) continue // not every browser has all of them
    lock(value)
    Object.defineProperty(globalThis, name, { value, writable: false, configurable: false })
  }
  // What for...of, [a, b] = ... and generators work with has no name of its own.
  for (const thing of [
    [].values(),
    new Map().entries(),
    new Set().values(),
    ''[Symbol.iterator](),
    (function* () {})()
  ])
    lock(Object.getPrototypeOf(thing))
}
