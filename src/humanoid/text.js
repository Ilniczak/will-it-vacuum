// Every word on the humanoid's page. Places and things bring their own names (src/plan/home.js, items.js), and what this page
// shares with the front page (views, speeds, choosing a flat, damaged links) comes from there.
import { KINDS } from '../plan/home.js'
import { TEXT as FRONT } from '../text.js'
import { ITEMS } from './items.js'

const up = (s) => s[0].toUpperCase() + s.slice(1),
  en = (k) => ITEMS[k].en,
  pl = (k) => ITEMS[k].pl[0], // nominative
  co = (k) => ITEMS[k].pl[1], // accusative
  the = (p) => p.en.at.replace(/^\S+ /, ''), // "on the table": the table
  acc = (p) => p.pl.to.replace(/^\S+ /, ''), // "na stół": stół
  list = (lang, words) => new Intl.ListFormat(lang === 'en' ? 'en-GB' : lang).format(words), // "a, b and c"
  few = (n, one, more, many) =>
    n === 1 ? one : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? more : many

const OWN = {
  en: {
    page: 'Will it vacuum? A robot tidies the flat',
    title1: 'Things are all over the place.',
    title2: 'Tell the robot to tidy up.',
    lead: 'It knows the flat, but not where you left things. An experiment: geometry, not physics.',
    noWebgl:
      'This page needs 3D, and WebGL is off in this browser. Turn on hardware acceleration or open the page in another browser.',
    bare1: 'Nothing to tidy here.',
    bare2: 'Click the floor and the robot walks there.',
    bare: 'It needs a table, a counter or a sofa within its reach.',
    noFloor: 'There is no room in this flat where the robot could stand. It needs about 60 cm of free floor.',
    mess: 'Make a mess',
    stop: 'Stop',
    send: 'Go',
    panel: 'The robot and its job',
    ask: 'Tell it something else',
    examples: 'You can also type',
    todo: 'To do',
    knows: 'Where things are',
    knowsNote: 'as far as the robot knows',
    hint: 'Orange dots are things it has seen. Click the map or the floor and it walks there.',
    unseen: 'not seen yet',
    inHand: 'in its hand',
    scene: '3D model of the flat with a walking robot. Arrow keys turn the view.',
    map: 'The robot’s map with the things it has seen',
    fine: 'This is an experiment: geometry, not physics. Steps, reach and hands are worked out exactly, but the robot always knows where it is, never drops anything and cannot fall over. It listens for keywords; there is no language model behind it.',
    tidy: 'Tidy up',
    set: 'Set the table',
    wipe: (p) => `Wipe ${the(p)}`,
    water: (n) => (n > 1 ? 'Water the plants' : 'Water the plant'),
    say: { tidy: 'tidy up', set: 'set the table', wipe: (p) => `wipe ${the(p)}`, water: 'water the plant' },
    bring: (k, p) => `${en(k)} ${p.en.to}`,
    whereIs: (k) => `where is the ${en(k)}?`,
    chain: (p, k) => `wipe ${the(p)} and put the ${en(k)} away`,
    idle: 'Waiting for a job',
    walk: 'Walking there',
    rest: 'Going back to its place',
    looking: 'Checking that nothing was missed',
    item: en,
    place: (p, how) => p.en[how],
    now: {
      pick: (i, p) => `Taking the ${en(i)} ${p.en.from}`,
      place: (i, p) => `Putting the ${en(i)} ${p.en.at}`,
      fill: () => 'Filling the watering can',
      pour: () => 'Watering the plant',
      wipe: (i, p) => `Wiping ${the(p)}`,
      search: (l) => `Looking for the ${l.map(en).join(', ')}`
    },
    going: {
      pick: (i) => `Going for the ${en(i)}`,
      place: (i, p) => `Carrying the ${en(i)} ${p.en.to}`,
      fill: () => 'Going to get water',
      pour: () => 'Carrying water to the plant',
      wipe: (i, p) => `Going to wipe ${the(p)}`
    },
    errand: {
      wipe: (l) => `Wipe ${list('en', l.map(the))}`,
      water: (n) => (n > 1 ? 'Water the plants' : 'Water the plant'),
      find: (k) => `Find the ${en(k)}`,
      go: 'Walk there',
      way: (from, to) => (from === to ? `to its place ${to.en.at}` : from ? `${from.en.from} ${to.en.to}` : to.en.to),
      lost: (to) => `not found yet, goes ${to.en.to}`,
      needs: { wipe: 'needs the cloth first', water: 'needs the watering can first' }
    },
    done: { current: 'now', carried: 'in its hand', ready: 'done' },
    unknown: 'Not understood. Name a thing and a place, or ask it to tidy up, set the table, wipe or water.',
    unclear: (k, p) => `Where should the ${en(k)} go? For example: “${p.en.to}”.`,
    unfit: (k, p) => `${up(the(p))} is no place for the ${en(k)}.`,
    absent: (k) => `There is no ${en(k)} in this flat.`,
    nowhere: (kind) =>
      kind === 'closed'
        ? 'It cannot open cupboards or reach between books. Name an open surface, for example the table.'
        : kind in KINDS
          ? `There is no ${KINDS[kind].en} within its reach in this flat.`
          : 'It can do nothing with that. It carries small things, wipes tables and waters plants.',
    unwiped: (p, other) => `It cannot wipe ${the(p)}: too much stands there, or it is out of reach. Try ${the(other)}.`,
    cannot: {
      not: 'Say what it should do. It does not understand what to leave alone.',
      floor:
        'Floors are a job for the other robot, on the Vacuum page. This one carries, wipes tables and waters plants.',
      set: 'There is no table to set here, or no dishes to set it with.',
      wipe: 'It cannot wipe that: there is no free surface within reach, or no cloth.',
      water: 'It cannot water anything here: that takes a plant and a tap within reach.'
    },
    full: (k, p) => `No room left ${p.en.at} for the ${en(k)}.`,
    lost: (k) => `It looked everywhere and did not find the ${en(k)}.`,
    gone: (k, p) => `The ${en(k)} is no longer ${p.en.at}. It changes its plan.`,
    found: (k, p) => `The ${en(k)} is ${p.en.at}.`,
    stuck: 'It found no way to do that. Try one thing at a time.',
    finished: (n) => (n ? `Done: ${n} ${n === 1 ? 'errand' : 'errands'}.` : 'Done.'),
    messed: 'Things have moved. The robot does not know yet.',
    noWay: 'It does not fit there, or there is no way through.',
    stopped: 'Stopping. It only puts down what it holds.'
  },
  pl: {
    page: 'Will it vacuum? Robot sprząta mieszkanie',
    title1: 'Rzeczy leżą byle gdzie.',
    title2: 'Każ robotowi posprzątać.',
    lead: 'Zna mieszkanie, ale nie wie, gdzie co zostało. To eksperyment: geometria, nie fizyka.',
    noWebgl:
      'Ta strona potrzebuje 3D, a WebGL jest w tej przeglądarce wyłączony. Włącz akcelerację sprzętową albo użyj innej przeglądarki.',
    bare1: 'Tu nie ma czego sprzątać.',
    bare2: 'Kliknij podłogę, a robot tam podejdzie.',
    bare: 'Potrzebuje stołu, blatu albo kanapy w swoim zasięgu.',
    noFloor: 'W tym mieszkaniu robot nie ma gdzie stanąć. Potrzebuje około 60 cm wolnej podłogi.',
    mess: 'Zrób bałagan',
    stop: 'Przerwij',
    send: 'Zrób to',
    panel: 'Robot i jego zadanie',
    ask: 'Poproś o coś innego',
    examples: 'Możesz też wpisać',
    todo: 'Do zrobienia',
    knows: 'Gdzie co leży',
    knowsNote: 'o ile robot wie',
    hint: 'Pomarańczowe punkty to rzeczy, które już widział. Kliknij mapę albo podłogę, a tam podejdzie.',
    unseen: 'jeszcze nie widział',
    inHand: 'w ręce',
    scene: 'Model 3D mieszkania z chodzącym robotem. Strzałki obracają widok.',
    map: 'Mapa robota z rzeczami, które widział',
    fine: 'To eksperyment: geometria, nie fizyka. Kroki, zasięg i dłonie są policzone dokładnie, ale robot zawsze wie, gdzie jest, nic mu nie wypadnie i nie może się przewrócić. Szuka w poleceniach słów kluczowych, nie stoi za nim model językowy.',
    tidy: 'Posprzątaj',
    set: 'Nakryj do stołu',
    wipe: (p) => `Wytrzyj ${acc(p)}`,
    water: (n) => (n > 1 ? 'Podlej rośliny' : 'Podlej roślinę'),
    say: { tidy: 'posprzątaj', set: 'nakryj do stołu', wipe: (p) => `wytrzyj ${acc(p)}`, water: 'podlej roślinę' },
    bring: (k, p) => `${co(k)} ${p.pl.to}`,
    whereIs: (k) => `gdzie jest ${pl(k)}?`,
    chain: (p, k) => `wytrzyj ${acc(p)} i odłóż ${co(k)}`,
    idle: 'Czeka na zadanie',
    walk: 'Idzie tam',
    rest: 'Wraca na swoje miejsce',
    looking: 'Sprawdza, czy nic nie zostało',
    item: pl,
    place: (p, how) => p.pl[how],
    now: {
      pick: (i, p) => `Bierze ${co(i)} ${p.pl.from}`,
      place: (i, p) => `Odkłada ${co(i)} ${p.pl.to}`,
      fill: () => 'Nalewa wodę do konewki',
      pour: () => 'Podlewa roślinę',
      wipe: (i, p) => `Wyciera ${acc(p)}`,
      search: (l) => `Szuka: ${l.map(pl).join(', ')}`
    },
    going: {
      pick: (i) => `Idzie po ${co(i)}`,
      place: (i, p) => `Niesie ${co(i)} ${p.pl.to}`,
      fill: () => 'Idzie po wodę',
      pour: () => 'Niesie wodę do rośliny',
      wipe: (i, p) => `Idzie wytrzeć ${acc(p)}`
    },
    errand: {
      wipe: (l) => `Wytrzyj ${list('pl', l.map(acc))}`,
      water: (n) => (n > 1 ? 'Podlej rośliny' : 'Podlej roślinę'),
      find: (k) => `Znajdź ${co(k)}`,
      go: 'Podejdź tam',
      way: (from, to) =>
        from === to ? `na swoje miejsce ${to.pl.at}` : from ? `${from.pl.from} ${to.pl.to}` : to.pl.to,
      lost: (to) => `jeszcze nieznalezione, trafi ${to.pl.to}`,
      needs: { wipe: 'najpierw potrzebna ściereczka', water: 'najpierw potrzebna konewka' }
    },
    done: { current: 'teraz', carried: 'w ręce', ready: 'gotowe' },
    unknown:
      'Nie rozumiem. Podaj rzecz i miejsce albo poproś o sprzątanie, nakrycie do stołu, wycieranie lub podlewanie.',
    unclear: (k, p) => `Dokąd zanieść ${co(k)}? Napisz na przykład „${p.pl.to}”.`,
    unfit: (k, p) => `${up(p.pl.name)} to nie miejsce na ${co(k)}.`,
    absent: (k) => `W tym mieszkaniu nie ma takiej rzeczy: ${pl(k)}.`,
    nowhere: (kind) =>
      kind === 'closed'
        ? 'Robot nie otwiera szaf i nie sięga między książki. Podaj odkryte miejsce, na przykład stół.'
        : kind in KINDS
          ? `W tym mieszkaniu nie ma ${KINDS[kind].pl[3]} w zasięgu robota.`
          : 'Z tym nic nie zrobi. Nosi małe rzeczy, wyciera stoły i podlewa rośliny.',
    unwiped: (p, other) =>
      `Nie wytrze ${p.pl.from.replace(/^\S+ /, '')}: za dużo tam stoi albo nie sięga. Może wytrzeć ${acc(other)}.`,
    cannot: {
      not: 'Powiedz, co ma zrobić. Zakazów nie rozumie.',
      floor:
        'Podłogi to zadanie dla drugiego robota, na stronie Odkurzacz. Ten nosi rzeczy, wyciera stoły i podlewa rośliny.',
      set: 'Nie ma tu stołu, który dałoby się nakryć, albo brakuje naczyń.',
      wipe: 'Tego nie wytrze: brakuje wolnego blatu w zasięgu albo ściereczki.',
      water: 'Nie ma tu czego podlać: potrzebna jest roślina i kran w zasięgu robota.'
    },
    full: (k, p) => `Brakuje miejsca ${p.pl.at}, żeby położyć ${co(k)}.`,
    lost: (k) => `Zajrzał wszędzie i nie znalazł. Brakuje: ${pl(k)}.`,
    gone: (k, p) => `${up(pl(k))}: już nie leży ${p.pl.at}. Robot zmienia plan.`,
    found: (k, p) => `${up(pl(k))}: leży ${p.pl.at}.`,
    stuck: 'Nie znalazł sposobu, żeby to zrobić. Spróbuj po jednej rzeczy.',
    finished: (n) => (n ? `Gotowe: ${n} ${few(n, 'sprawa', 'sprawy', 'spraw')}.` : 'Gotowe.'),
    messed: 'Rzeczy leżą gdzie indziej. Robot jeszcze o tym nie wie.',
    noWay: 'Tam się nie zmieści albo nie ma dojścia.',
    stopped: 'Przerywa. Odkłada tylko to, co trzyma.'
  }
}

export const TEXT = Object.fromEntries(Object.entries(OWN).map(([lang, t]) => [lang, { ...FRONT[lang], ...t }]))
