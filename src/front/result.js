// What stays when the robot is back in its dock: a few numbers, what it could not reach, why it is not cleaner, and what to do next.
import { address, toShare } from '../flats.js'
import { percent } from '../shell.js'
import { causes } from './causes.js'
import { $, write } from './dom.js'
import { picture } from './picture.js'

/**
 * @param ui      what shell() returned
 * @param tell    says something to people who listen to the page
 * @param onClose called when somebody closes the card
 * @param onAsk   called with a picture for the floor when somebody asks why some of it is still dirty, and with null after that
 */
export function result({ ui, tell, onClose, onAsk }) {
  const reasons = causes({ ui, onAsk })
  let now = null, // { choice, name, state, fit, gap, scene, why }
    timer

  function fill() {
    const { t, lang, number } = ui,
      { state, fit, choice } = now,
      minutes = Math.max(1, Math.round(state.time / 60)),
      place = fit?.blocked[0]
    write($('resultTitle'), state.home ? t.resultTitle(minutes) : t.lostTitle)
    write(
      $('resultText'),
      [
        t.resultLine(percent(state.progress), number(state.travelled), state.bumps),
        place && t.missed(choice.data.rooms[place.room]?.name[lang], now.gap)
      ]
        .filter(Boolean)
        .join(' ')
    )
    write($('copy'), t.copy)
    write($('save'), t.save)
    // Somebody's own flat can be changed; after a flat of ours it is time to draw one.
    const own = choice.id === 'mine' || choice.id === 'link'
    write($('own'), own ? t.furnish : t.drawOwn)
    $('own').href = 'draw.html' + (own ? address(choice) : '')
  }

  const say = (button, text, back) => {
    clearTimeout(timer)
    button.textContent = text
    timer = setTimeout(() => (button.textContent = back), 2400)
  }

  $('copy').addEventListener('click', async () => {
    const link = new URL(location.pathname + (await toShare(now.choice)), location.href).href
    try {
      await navigator.clipboard.writeText(link)
      say($('copy'), ui.t.copied, ui.t.copy)
      tell(ui.t.copied)
    } catch {
      prompt(ui.t.copyByHand, link) // no clipboard here: at least it can be copied by hand
    }
  })
  $('save').addEventListener('click', async () => {
    const { t } = ui,
      button = $('save')
    button.disabled = true
    button.textContent = t.saving
    try {
      const blob = await picture({ ...now, t, number: ui.number }),
        file = new File([blob], `will-it-vacuum-${now.choice.id}${now.choice.seed || ''}.png`, { type: 'image/png' })
      await keep(file)
    } catch (e) {
      console.error(e)
      ui.note(t.noPicture)
    }
    button.textContent = ui.t.save
    button.disabled = false
  })
  $('closeResult').addEventListener('click', () => {
    hide()
    onClose()
    $('scene').focus({ preventScroll: true })
  })

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !$('result').hidden && !document.querySelector(':popover-open')) $('closeResult').click()
  })

  function hide() {
    if ($('result').hidden) return
    $('result').hidden = true
    reasons.shut()
  }
  return {
    hide,
    show(news) {
      now = news
      fill()
      reasons.show(now.why)
      $('result').hidden = false
    },
    /** It has been out again since, and some floor may be clean now that was not. */
    learn: (why) => !$('result').hidden && reasons.show(why),
    translate() {
      if (now) fill()
      reasons.translate()
    }
  }
}

// A phone gets its share sheet, where "Save image" lives; a computer gets a file.
async function keep(file) {
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      return await navigator.share({ files: [file] })
    } catch (e) {
      if (e.name === 'AbortError') return
    }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = file.name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}
