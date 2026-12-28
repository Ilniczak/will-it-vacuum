// A small code editor: a plain textarea on top of a coloured copy of its text. Tab indents, Enter keeps the indent,
// Escape and then Tab leaves the field, so nobody gets caught in it with a keyboard.
const TOKENS = new RegExp(
  [
    /(?<comment>\/\/.*|\/\*[^]*?(?:\*\/|$))/,
    /(?<string>'(?:\\.|[^'\\\n])*'?|"(?:\\.|[^"\\\n])*"?|`(?:\\.|[^`\\])*`?)/,
    /(?<number>\b\d+(?:\.\d+)?\b)/,
    /(?<word>\b(?:async|await|break|case|class|const|continue|default|do|else|export|false|for|function|if|in|let|new|null|of|return|switch|this|throw|true|try|catch|typeof|undefined|var|while|yield)\b)/,
    /(?<robot>\brobot\b(?:\.\w+)?)/
  ]
    .map((r) => r.source)
    .join('|'),
  'g'
)

/** The code as spans, one per word that has a colour. */
export function paint(code) {
  const out = document.createDocumentFragment()
  let from = 0
  for (const m of code.matchAll(TOKENS)) {
    const [kind] = Object.entries(m.groups).find(([, v]) => v !== undefined),
      span = document.createElement('span')
    span.className = kind
    span.textContent = m[0]
    out.append(code.slice(from, m.index), span)
    from = m.index + m[0].length
  }
  out.append(code.slice(from))
  return out
}

export class Editor {
  /** @param on { change(code), run() } */
  constructor(box, on) {
    this.box = box
    this.on = on
    this.text = box.querySelector('textarea')
    this.copy = box.querySelector('pre')
    this.lines = box.querySelector('.lines')
    this.wrong = null
    let leaving = false
    this.text.addEventListener('input', () => {
      this.mark(null)
      this._show()
      on.change(this.code)
    })
    this.text.addEventListener('scroll', () => this._scroll())
    this.text.addEventListener('blur', () => (leaving = false))
    this.text.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        on.run()
      } else if (e.key === 'Escape') leaving = true
      else if (e.key === 'Tab' && !leaving) {
        e.preventDefault()
        this._indent(e.shiftKey)
      } else if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        this._newLine()
      } else if (e.key !== 'Shift' && e.key !== 'Tab') leaving = false
    })
  }

  get code() {
    return this.text.value
  }
  set code(v) {
    this.text.value = v
    this.mark(null)
    this._show()
    this.text.scrollTop = this.text.scrollLeft = 0
    this._scroll()
  }

  /** Other code in its place, in a way that undo can take back. */
  replace(v) {
    this.text.focus({ preventScroll: true })
    this.text.select()
    this._insert(v)
    this.text.setSelectionRange(0, 0)
    this.text.scrollTop = 0
  }

  /** Point at the line where something went wrong, or at none. */
  mark(line) {
    if (line === this.wrong) return
    this.wrong = line
    this._show()
    if (line) this.text.scrollTop = Math.max(0, (line - 4) * parseFloat(getComputedStyle(this.text).lineHeight))
  }

  _show() {
    this.copy.replaceChildren(paint(this.code), '\n')
    this.lines.textContent = Array.from(this.code.split('\n'), (_, i) => i + 1).join('\n')
    this.box.style.setProperty('--wrong', this.wrong ? this.wrong - 1 : -10)
    this._scroll()
  }

  _scroll() {
    this.box.style.setProperty('--x', `${-this.text.scrollLeft}px`)
    this.box.style.setProperty('--y', `${-this.text.scrollTop}px`)
  }

  // Goes through the browser's own editing command, because that keeps undo working.
  _insert(text) {
    this.text.focus()
    if (!document.execCommand(text ? 'insertText' : 'delete', false, text)) {
      const { selectionStart: a, selectionEnd: b } = this.text
      this.text.setRangeText(text, a, b, 'end')
      this.text.dispatchEvent(new Event('input'))
    }
  }

  _newLine() {
    const before = this.code.slice(0, this.text.selectionStart),
      line = before.slice(before.lastIndexOf('\n') + 1)
    this._insert('\n' + line.match(/^ */)[0] + (/[{([]\s*$/.test(line) ? '  ' : ''))
  }

  _indent(less) {
    const { selectionStart: a, selectionEnd: b } = this.text,
      first = this.code.lastIndexOf('\n', a - 1) + 1
    if (!less && a === b) return this._insert('  ')
    const part = this.code.slice(first, b),
      changed = part.replace(/^/gm, less ? '' : '  ').replace(less ? /^ {1,2}/gm : /$^/, '')
    if (changed === part) return
    this.text.setSelectionRange(first, b)
    this._insert(changed)
    if (a === b)
      this.text.setSelectionRange(Math.max(first, b + changed.length - part.length), b + changed.length - part.length)
    else this.text.setSelectionRange(first, first + changed.length)
  }
}
