// Numbers as text: Markdown tables, and JSON in which equal results are equal to the last byte.

/** The first `words` columns to the left, as text is read, the others to the right, as numbers are. */
export function table(head, rows, words = 1) {
  const cells = [head, ...rows].map((r) => r.map(String)),
    width = head.map((_, k) => Math.max(3, ...cells.map((r) => r[k].length))),
    line = (r) => `| ${r.map((c, k) => (k < words ? c.padEnd(width[k]) : c.padStart(width[k]))).join(' | ')} |`
  return [
    line(cells[0]),
    `| ${width.map((w, k) => (k < words ? '-'.repeat(w) : `${'-'.repeat(w - 1)}:`)).join(' | ')} |`,
    ...cells.slice(1).map(line)
  ].join('\n')
}

export const fixed = (v, digits = 1) =>
  v === null || v === undefined || Number.isNaN(v)
    ? ''
    : Number.isFinite(v)
      ? v.toFixed(digits).replace(/^-(?=[0.]+$)/, '')
      : v < 0
        ? '-∞'
        : '∞'
export const between = ([lo, hi], digits = 1) => `${fixed(lo, digits)} to ${fixed(hi, digits)}`
export const homesOf = (n) => (n === 1 ? '1 home' : `${n} homes`)

/** Seven digits are more than anybody needs, and few enough that the last bit of a logarithm does not show. */
export const json = (data) =>
  JSON.stringify(data, (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(7) : v), 1).replace(
    /\[\n\s+((?:-?[\d.e+-]+|null)(?:,\n\s+(?:-?[\d.e+-]+|null))*)\n\s+\]/g,
    (_, list) => `[${list.replace(/\n\s+/g, ' ')}]`
  ) + '\n'
