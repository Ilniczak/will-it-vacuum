// What floors are made of, drawn at real scale onto small sheets that repeat without a seam.
import * as THREE from 'three'
import { dice } from './kit.js'

const PX = 1024

/** Each floor: how many metres one sheet covers, and how to draw it. */
const KINDS = {
  oak: { size: 2.16, draw: herringbone },
  walnut: { size: 2.24, draw: planks },
  tile: { size: 1.8, draw: tiles },
  stone: { size: 2.4, draw: slabs },
  concrete: { size: 4, draw: concrete },
  carpet: { size: 1.2, draw: carpet }
}
const sheets = new Map() // drawn once, however many flats are opened

/** { map, size } for a floor type, ready for the graphics card. */
export function floorOf(type, sharp) {
  const { size, draw } = KINDS[type] || KINDS.oak
  if (!sheets.has(type)) {
    const c = document.createElement('canvas')
    c.width = c.height = PX
    draw(c.getContext('2d'), PX / size, dice(type.length * 7 + type.charCodeAt(0)))
    sheets.set(type, c)
  }
  const map = new THREE.CanvasTexture(sheets.get(type))
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = sharp
  return { map, size }
}

const rgb = ([r, g, b], k = 1, a = 1) => `rgb(${r * k} ${g * k} ${b * k} / ${a})`

// Draws the same thing on every side it sticks out of the sheet, so the sheet repeats.
function around(x, y, w, h, draw) {
  for (const dx of [-PX, 0, PX])
    for (const dy of [-PX, 0, PX])
      if (x + dx < PX && x + dx + w > 0 && y + dy < PX && y + dy + h > 0) draw(x + dx, y + dy)
}

// One board with its own shade, its grain along the longer side and a fine dark joint.
function board(c, x, y, w, h, tone, rnd) {
  const k = 0.93 + rnd() * 0.13,
    warm = (rnd() - 0.5) * 7,
    own = [tone[0] + warm, tone[1], tone[2] - warm],
    upright = h > w,
    [len, wide] = upright ? [h, w] : [w, h],
    veins = Array.from({ length: Math.round(wide / 3.2) }, () => [rnd() * wide, rnd() * 6 - 3, rnd(), rnd()])
  around(x, y, w, h, (px, py) => {
    c.save()
    c.beginPath()
    c.rect(px, py, w, h)
    c.clip()
    c.fillStyle = rgb(own, k)
    c.fillRect(px, py, w, h)
    if (upright) c.transform(0, 1, 1, 0, px, py)
    else c.translate(px, py)
    for (const [at, bend, dark, thick] of veins) {
      c.beginPath()
      c.moveTo(-4, at)
      c.bezierCurveTo(len * 0.3, at + bend, len * 0.6, at - bend, len + 4, at + bend * 0.5)
      c.strokeStyle = rgb(own, k * (dark > 0.72 ? 0.74 : 0.88), 0.16 + dark * 0.2)
      c.lineWidth = 0.7 + thick * 1.6
      c.stroke()
    }
    c.restore()
    c.strokeStyle = rgb(tone, 0.45, 0.55)
    c.lineWidth = 1.1
    c.strokeRect(px, py, w, h)
  })
}

function herringbone(c, m, rnd) {
  const W = 0.09 * m,
    n = 6,
    cells = Math.round(PX / W)
  for (let row = 0; row < cells; row++)
    for (let k = 0; k < cells / (2 * n); k++) {
      board(c, ((row + k * 2 * n) % cells) * W, row * W, n * W, W, [222, 185, 138], rnd)
      board(c, row * W, ((row + k * 2 * n + cells - 2 * n + 1) % cells) * W, W, n * W, [214, 176, 129], rnd)
    }
}

function planks(c, m, rnd) {
  const W = 0.14 * m
  let shift = 0
  for (let y = 0; y < PX - 1; y += W) {
    shift = (shift + PX * (0.28 + rnd() * 0.3)) % PX
    const cut = PX * (0.42 + rnd() * 0.2)
    board(c, shift, y, cut, W, [146, 107, 78], rnd)
    board(c, (shift + cut) % PX, y, PX - cut, W, [138, 100, 72], rnd)
  }
}

// Soft clouds that repeat with the sheet: a few numbers on a ring-shaped grid, blown up smoothly.
function clouds(c, cells, strength, rnd, tone = [0, 0, 0]) {
  const small = document.createElement('canvas'),
    n = cells + 4
  small.width = small.height = n
  const x = small.getContext('2d'),
    img = x.createImageData(n, n),
    v = Array.from({ length: cells * cells }, () => rnd())
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++)
      img.data.set([...tone, v[(j % cells) * cells + (i % cells)] * strength * 255], (j * n + i) * 4)
  x.putImageData(img, 0, 0)
  c.imageSmoothingQuality = 'high'
  const k = PX / cells
  c.drawImage(small, -2 * k, -2 * k, n * k, n * k)
}

function specks(c, count, tones, rnd, size = 2.4) {
  for (let i = 0; i < count; i++) {
    const s = 0.8 + rnd() * size
    c.fillStyle = tones[Math.floor(rnd() * tones.length)]
    c.fillRect(rnd() * PX, rnd() * PX, s, s * (0.6 + rnd() * 0.8))
  }
}

function tiles(c, m, rnd) {
  const W = 0.3 * m,
    gap = 0.004 * m,
    n = Math.round(PX / W)
  c.fillStyle = 'rgb(168 164 154)'
  c.fillRect(0, 0, PX, PX)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      c.fillStyle = rgb([224, 219, 208], 0.965 + rnd() * 0.05)
      c.fillRect(i * W + gap / 2, j * W + gap / 2, W - gap, W - gap)
    }
  specks(
    c,
    2600,
    ['rgb(150 138 122 / .3)', 'rgb(188 150 120 / .32)', 'rgb(120 128 122 / .24)', 'rgb(255 255 255 / .4)'],
    rnd
  )
}

function slabs(c, m, rnd) {
  const W = 0.8 * m,
    H = 0.4 * m,
    gap = 0.004 * m
  c.fillStyle = 'rgb(138 132 120)'
  c.fillRect(0, 0, PX, PX)
  for (let j = 0; j * H < PX - 1; j++)
    for (let i = 0; i * W < PX - 1; i++) {
      const tone = rgb([197, 187, 169], 0.94 + rnd() * 0.1)
      around((i + (j % 3) / 3) * W, j * H, W, H, (x, y) => {
        c.fillStyle = tone
        c.fillRect(x + gap / 2, y + gap / 2, W - gap, H - gap)
      })
    }
  clouds(c, 9, 0.1, rnd, [90, 74, 52])
  clouds(c, 31, 0.1, rnd, [255, 250, 238])
  specks(c, 1500, ['rgb(120 104 82 / .22)', 'rgb(236 230 216 / .3)'], rnd, 3)
}

function concrete(c, m, rnd) {
  c.fillStyle = 'rgb(184 182 175)'
  c.fillRect(0, 0, PX, PX)
  clouds(c, 5, 0.16, rnd, [70, 72, 70])
  clouds(c, 13, 0.14, rnd, [240, 238, 230])
  clouds(c, 41, 0.1, rnd, [80, 80, 76])
  specks(c, 900, ['rgb(90 90 86 / .2)', 'rgb(240 240 234 / .22)'], rnd)
}

function carpet(c, m, rnd) {
  c.fillStyle = 'rgb(188 178 160)'
  c.fillRect(0, 0, PX, PX)
  clouds(c, 7, 0.08, rnd, [90, 78, 60])
  for (let i = 0; i < 15000; i++) {
    const x = rnd() * PX,
      y = rnd() * PX,
      a = rnd() * Math.PI
    c.strokeStyle = rnd() > 0.5 ? 'rgb(120 106 86 / .3)' : 'rgb(232 224 208 / .34)'
    c.lineWidth = 1.6
    c.beginPath()
    c.moveTo(x, y)
    c.lineTo(x + Math.cos(a) * 7, y + Math.sin(a) * 7)
    c.stroke()
  }
}
