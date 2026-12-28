// Text for XML files. Names come from plans that strangers send, so nothing goes into a file without passing through here.

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }

/** Safe in text and in attributes. Characters that XML 1.0 does not allow at all, and line breaks, become spaces. */
export const esc = (s) =>
  String(s)
    .toWellFormed()
    .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\ufffe\uffff]/g, ' ')
    .replace(/[&<>"']/g, (c) => ENTITIES[c])

/** Numbers without noise: 0.30000000000000004 is 0.3, and never -0 or 1e-7. */
export const num = (v) => String(+v.toFixed(4) || 0)
export const nums = (...v) => v.flat().map(num).join(' ')

const parts = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

/** "#rrggbb" as "r g b a", 0 to 1. */
export const rgba = (hex, alpha = 1) => nums(parts(hex), alpha)

/** The same for a renderer that counts in light and not in screen values, as Gazebo does. */
export const light = (hex) =>
  nums(
    parts(hex).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)),
    1
  )
