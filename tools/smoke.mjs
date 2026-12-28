// Opens every page in a real browser, does the first things a visitor would do, and fails if one of them does not work or writes an error
// to the console.
//   npm install --no-save playwright && npx playwright install chromium
//   node tools/smoke.mjs [--out folder-for-screenshots] [--only draw]
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'

const { chromium } = createRequire(import.meta.url)('playwright')
const option = (name) => process.argv[process.argv.indexOf(name) + 1 || Infinity],
  out = option('--out'),
  only = option('--only') || '',
  port = 4199,
  root = path.join(import.meta.dirname, '..')
const DESK = { width: 1280, height: 800 },
  PHONE = { width: 390, height: 844 },
  WIDE = { width: 844, height: 390 }

// When a page is really there: not only drawn, but alive. All of this runs in the browser.
const READY = {
  vacuum: () => document.querySelector('#stage.ready') && document.querySelector('#time').textContent !== '0:00',
  arena: () => document.querySelector('#stage.ready') && document.querySelector('#clock').textContent !== '0:00',
  draw: () => document.querySelector('#stage.ready') && document.querySelector('#formats li'),
  humanoid: () => document.querySelector('#stage.ready') && document.querySelector('#things li')
}

const text = (page, id) => page.locator(id).innerText(),
  must = (ok, what) => {
    if (!ok) throw new Error(what)
  }

/** Skips to the end, reads the card and asks why some floor is still dirty. */
async function toTheEnd(page) {
  await page.click('#skip')
  await page.waitForSelector('#result:not([hidden])', { timeout: 150_000 })
  const [said, share] = [await text(page, '#resultText'), await text(page, '#cleaned')]
  must(said.includes(share), `the card says "${said}", the panel ${share}`)
  await page.click('#ask')
  must((await page.locator('#causeList li').count()) > 0, 'no reason why some floor is still dirty')
}
/** In the browser, before the page's own code: somebody tells the robot where it is while its flat is still being measured. */
function hasty() {
  const { postMessage } = Worker.prototype
  Worker.prototype.postMessage = function (m, ...rest) {
    postMessage.call(this, m, ...rest)
    if (!m.world) return
    Worker.prototype.postMessage = postMessage
    queueMicrotask(() => document.querySelector('[data-position="perfect"]').click())
  }
}
/** Then it starts again, the address says so, and the answer to "Will it fit?" comes all the same. And back again. */
async function told(page) {
  must(page.url().includes('position=perfect'), 'the address does not say that the robot knows where it is')
  must(await text(page, '#answer'), 'nobody has said whether the robot fits')
  await page.click('[data-position="own"]')
  await page.waitForFunction(READY.vacuum)
  must(!page.url().includes('position='), 'the address still says that the robot knows where it is')
}
async function exports(page) {
  if (await page.locator('#start').isVisible()) await page.keyboard.press('Escape')
  await page.click('#export')
  await page.waitForSelector('#formats:not([hidden])')
  const names = await page.locator('#formats b').allInnerTexts()
  must(names.length > 3 && new Set(names).size === names.length, `the export menu lists ${names.join(', ')}`)
}
async function race(page) {
  const at = () => page.locator('.racer .bar b').allInnerTexts(),
    before = await at()
  await page.waitForFunction(
    (before) => [...document.querySelectorAll('.racer .bar b')].every((b, i) => b.innerText !== before[i]),
    before,
    { timeout: 60_000 }
  )
}

// Name, address, window, what to do there, and what to do before it opens.
const VISITS = [
  ['vacuum', './', DESK, toTheEnd],
  ['vacuum-studio-pl', './?flat=studio&lang=pl', DESK, told, hasty],
  ['vacuum-random', './?flat=random&seed=3', DESK],
  ['vacuum-phone', './?flat=studio', PHONE, toTheEnd],
  ['vacuum-landscape', './', WIDE],
  ['arena', 'arena.html', DESK, race],
  ['arena-own-guess', 'arena.html?position=own', DESK, race],
  ['arena-phone', 'arena.html?flat=studio', PHONE],
  ['draw', 'draw.html?flat=studio', DESK, exports],
  ['draw-phone', 'draw.html', PHONE],
  ['humanoid', 'humanoid.html', DESK],
  ['humanoid-phone', 'humanoid.html?flat=studio', PHONE]
].filter(([name]) => name.includes(only))

const server = spawn(process.execPath, ['serve.mjs'], { cwd: root, env: { ...process.env, PORT: port } })
await new Promise((ready, fail) => {
  server.stdout.once('data', ready)
  server.once('exit', () => fail(new Error('the server did not start')))
})
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] })
if (out) fs.mkdirSync(out, { recursive: true })
let bad = 0
for (const [name, where, viewport, then, before] of VISITS) {
  const page = await browser.newPage({ viewport }),
    said = []
  page.on('console', (m) => m.type() === 'error' && said.push(m.text()))
  page.on('pageerror', (e) => said.push(e.message))
  page.on('response', (r) => r.status() >= 400 && said.push(`${r.status()} ${r.url()}`))
  try {
    if (before) await page.addInitScript(before)
    await page.goto(`http://localhost:${port}/${where}`)
    await page.waitForFunction(READY[name.split('-')[0]], null, { timeout: 60_000 })
    await then?.(page)
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (wide > 1) said.push(`the page is ${wide} px wider than the window`)
  } catch (e) {
    said.push(e.message.split('\n')[0])
  }
  if (out) await page.screenshot({ path: path.join(out, name + '.png') })
  await page.close()
  console.log(said.length ? 'FAIL' : 'ok  ', name, ...said.map((s) => '\n       ' + s))
  bad += said.length ? 1 : 0
}
await browser.close()
server.kill()
process.exitCode = bad ? 1 : 0
