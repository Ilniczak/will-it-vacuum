// The picture people save and send: the flat on the right, the numbers on the left. 1200 x 630 is what chats and social pages show.
import { REPO, percent } from '../shell.js'

const W = 1200,
  H = 630,
  SIDE = 420,
  PAD = 48

/** @returns a Promise of a PNG Blob */
export async function picture({ choice, name, state, scene, t, number }) {
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    { spec } = choice
  c.width = W
  c.height = H
  const [flat] = await Promise.all([
    snapshot(scene, W - SIDE, H),
    document.fonts.load("600 40px 'Barlow Semi Condensed'", name + 'Aą'),
    document.fonts.load('500 24px Barlow', 'Aą')
  ])
  x.drawImage(flat, SIDE, 0, W - SIDE, H)
  x.fillStyle = '#0f3429'
  x.fillRect(0, 0, SIDE, H)

  const heading = (size) => (x.font = `600 ${size}px 'Barlow Semi Condensed', sans-serif`),
    text = (size) => (x.font = `500 ${size}px Barlow, sans-serif`),
    room = SIDE - 2 * PAD
  mark(x, PAD, PAD, 44)
  x.fillStyle = '#eef4ee'
  heading(32)
  x.fillText('Will it vacuum?', PAD + 58, PAD + 33)

  let y = 208
  heading(38)
  for (const line of wrap(x, name, room, 3)) {
    x.fillText(line, PAD, y)
    y += 44
  }
  y = Math.max(y, 296) + 76
  heading(112)
  x.fillText(percent(state.progress), PAD - 4, y)
  text(24)
  x.fillStyle = '#b4d0c3'
  for (const line of wrap(x, t.pictureCleaned, room, 2)) x.fillText(line, PAD, (y += 36))
  y = H - PAD - 74
  const minutes = Math.max(1, Math.round(state.time / 60)),
    size = number(spec.radius * 200, (spec.radius * 200) % 1 ? 1 : 0)
  x.fillStyle = '#eef4ee'
  for (const line of t.pictureLine(minutes, number(state.travelled), size)) {
    x.fillText(line, PAD, y)
    y += 34
  }
  text(20)
  x.fillStyle = '#b4d0c3'
  x.fillText(REPO.replace('https://', ''), PAD, H - PAD)
  return new Promise((done, failed) =>
    c.toBlob((blob) => (blob ? done(blob) : failed(new Error('No picture'))), 'image/png')
  )
}

async function snapshot(scene, w, h) {
  return createImageBitmap(await scene.snapshot(w, h))
}

function wrap(x, text, width, most) {
  const lines = ['']
  for (const word of text.split(' ')) {
    const longer = (lines.at(-1) + ' ' + word).trim()
    if (x.measureText(longer).width <= width || !lines.at(-1)) lines[lines.length - 1] = longer
    else lines.push(word)
  }
  if (lines.length <= most) return lines
  return [...lines.slice(0, most - 1), lines[most - 1] + '…']
}

// The robot from icon.svg.
function mark(x, left, top, size) {
  const k = size / 20,
    cx = left + size / 2,
    cy = top + size / 2
  x.beginPath()
  x.arc(cx, cy, 10 * k, 0, 7)
  x.fillStyle = '#1b1f1d'
  x.fill()
  x.beginPath()
  x.arc(cx, cy, 3.4 * k, 0, 7)
  x.fillStyle = '#ff7d33'
  x.fill()
  x.beginPath()
  x.arc(cx, cy + 0.7 * k, 8.9 * k, Math.PI * 1.15, Math.PI * 1.85)
  x.strokeStyle = '#eef4ee'
  x.lineWidth = 1.8 * k
  x.lineCap = 'round'
  x.stroke()
}
