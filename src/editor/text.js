// Every word on the page, in both languages, and the sentences that say what a robot would run into.
import { FURNITURE } from '../plan/furniture.js'
import { polish } from '../reasons.js'

/** Names people give to rooms. The editor offers them, and knows how to put them into a sentence. */
export const ROOMS = {
  en: [
    'Living room',
    'Kitchen',
    'Bedroom',
    'Bathroom',
    'Hall',
    'Study',
    'Children’s room',
    'Dining room',
    'Toilet',
    'Pantry',
    'Laundry',
    'Walk-in wardrobe'
  ],
  pl: [
    'Salon',
    'Kuchnia',
    'Sypialnia',
    'Łazienka',
    'Hol',
    'Gabinet',
    'Pokój dziecka',
    'Jadalnia',
    'Toaleta',
    'Spiżarnia',
    'Pralnia',
    'Garderoba'
  ]
}
/** Rooms that get tiles by themselves. */
export const TILED = new Set([
  'Kitchen',
  'Bathroom',
  'Hall',
  'Toilet',
  'Laundry',
  'Kuchnia',
  'Łazienka',
  'Hol',
  'Toaleta',
  'Pralnia'
])

/** Is this the number a room gets until somebody names it? See `newRoom` below. */
export const unnamed = (name) => /^(Room|Pokój) \d+$/.test(name)

// "między kanapą a szafą"
const BETWEEN = {
  sofa: 'kanapą',
  loveseat: 'małą kanapą',
  armchair: 'fotelem',
  coffeeTable: 'stolikiem kawowym',
  tv: 'szafką z telewizorem',
  bookshelf: 'regałem',
  floorLamp: 'lampą',
  plant: 'rośliną',
  counter: 'blatem kuchennym',
  island: 'wyspą kuchenną',
  fridge: 'lodówką',
  diningTable: 'stołem',
  chair: 'krzesłem',
  bed: 'łóżkiem',
  singleBed: 'łóżkiem',
  nightstand: 'stolikiem nocnym',
  dresser: 'komodą',
  wardrobe: 'szafą',
  desk: 'biurkiem',
  officeChair: 'fotelem biurowym',
  shoeCabinet: 'szafką na buty',
  bathtub: 'wanną',
  shower: 'prysznicem',
  toilet: 'toaletą',
  washbasin: 'umywalką',
  washer: 'pralką',
  wall: 'ścianą',
  dock: 'bazą robota'
}
const small = (s) => (/^\p{Lu}{2}/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1)),
  known = (name) => ROOMS.en.includes(name),
  the = (name) => (known(name) ? `the ${small(name)}` : name),
  and = (list, word) => (list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} ${word} ${list.at(-1)}`)
const thing = {
  en: (type) => (type === 'wall' ? 'the wall' : type === 'dock' ? 'the dock' : `the ${small(FURNITURE[type].en)}`),
  pl: (type) => BETWEEN[type] || small(FURNITURE[type].pl)
}
// "Między dwoma ...": what stands in pairs often enough to have a word of its own.
const PAIR = {
  sofa: 'kanapami',
  loveseat: 'małymi kanapami',
  armchair: 'fotelami',
  coffeeTable: 'stolikami kawowymi',
  bookshelf: 'regałami',
  floorLamp: 'lampami',
  plant: 'roślinami',
  counter: 'blatami',
  diningTable: 'stołami',
  chair: 'krzesłami',
  bed: 'łóżkami',
  singleBed: 'łóżkami',
  nightstand: 'stolikami nocnymi',
  dresser: 'komodami',
  wardrobe: 'szafami',
  desk: 'biurkami',
  officeChair: 'fotelami biurowymi',
  shoeCabinet: 'szafkami na buty',
  washbasin: 'umywalkami'
}
const DOORS = {
  en: { door: 'the door', passage: 'the passage', entry: 'the front door', window: 'the window' },
  pl: { door: 'drzwi zostawiają', passage: 'przejście ma', entry: 'drzwi zostawiają', window: 'okno zostawia' }
}

export const TEXT = {
  en: {
    page: 'Draw your flat: will a robot vacuum fit?',
    title: 'Draw your flat',
    loading: 'Opening the flat',
    board: 'Plan of the flat. Tab goes from one thing to the next, arrow keys move it.',
    skip: 'Skip the plan',

    tools: 'Things to draw',
    room: 'Room',
    wall: 'Wall',
    door: 'Door',
    passage: 'Passage',
    window: 'Window',
    entry: 'Front door',
    furniture: 'Furniture',
    close: 'Close',
    undo: 'Undo',
    redo: 'Redo',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    whole: 'Whole plan',
    keys: 'Keyboard shortcuts',

    hintEmpty: 'Drag across the mat to draw your first room.',
    hintSelect: 'Drag a wall or a thing to move it. Click a room to name it or to change its size.',
    hintSelectTouch: 'Tap a room or a thing to change it. Two fingers zoom.',
    hintPlace: (name) => `Click where the ${small(name)} should stand. R turns it.`,
    hintPlaceTouch: (name) => `Tap where the ${small(name)} should stand.`,
    hints: {
      room: 'Drag across the mat to draw a room. Start inside a room to cut a new one out of it.',
      wall: 'Rooms bring their own walls. Drag a line for a half wall or a pillar.',
      door: 'Pick a wall between two rooms.',
      passage: 'Pick a wall between two rooms. A passage has no door.',
      window: 'Pick a wall.',
      entry: 'Pick an outside wall.',
      scale: 'Drag along something you know the length of, for example one wall.',
      picture: 'Drag the picture to where it should be.'
    },

    name: 'Name',
    unnamed: 'My flat',
    floor: 'Floor',
    floors: { oak: 'Oak', walnut: 'Walnut', tile: 'Tiles', stone: 'Stone', concrete: 'Concrete', carpet: 'Carpet' },
    width: 'Width',
    depth: 'Depth',
    length: 'Length',
    thick: 'Thickness',
    under: 'Free below',
    colour: 'Colour',
    join: 'Join with',
    turn: 'Turn',
    flip: 'Hinge',
    swing: 'Opens',
    copy: 'Duplicate',
    remove: 'Delete',
    kind: 'Kind',
    dock: 'Robot’s dock',
    dockAuto: 'It picks its own place. Drag it to a wall if you know better.',
    dockHand: 'It stays where you put it.',
    dockFree: 'Let it choose',
    newRoom: (n) => `Room ${n}`,
    total: (n, area) => `${n} ${n === 1 ? 'room' : 'rooms'}, ${area}`,
    item: (name, w, d) => `${name}, ${w} by ${d} m`,
    opening: (name, w) => `${name}, ${w} cm wide`,

    fits: 'Will this robot fit?',
    robot: 'Robot',
    diameter: 'Across',
    height: 'Height',
    nothing: 'Draw a room and the check starts by itself.',
    all: 'It gets everywhere',
    some: (n) => (n === 1 ? 'One thing is in its way' : `${n} things are in its way`),
    cleans: (a, b) => `It cleans ${a} of ${b} m² of bare floor.`,
    rest: 'The rest is corners, edges and spots narrower than the robot.',
    show: 'Show on the plan',
    addDoor: 'Put in a door',
    doIt: 'Do it',

    watch: 'Watch the robot',
    arena: 'Race in the arena',
    link: 'Copy link',
    export: 'Export',
    importing: 'Open a file',
    fresh: 'New flat',
    saved: 'Saved in this browser',
    unsaved: 'This browser does not keep data. Copy the link to save the flat.',
    copied: 'Link copied. The whole flat is inside it.',
    linkTitle: 'Link to this flat',
    linkText: 'The whole flat is inside the link. Nothing is stored anywhere else.',

    start: 'How do you want to start?',
    startLead: 'Draw the rooms, put in the doors and furniture, and see where a robot vacuum would get stuck.',
    one: 'One empty room',
    oneHint: 'Stretch it and add more',
    photo: 'A picture of your plan',
    photoHint: 'Trace it. It stays in this browser',
    random: 'A made-up flat',
    randomHint: 'A different one every time',
    sample: 'Sample, ready to change',
    earlier: 'Your earlier flat',
    current: 'Your flat',

    picture: 'Picture underneath',
    scale: 'Set the scale',
    scaleAsk: 'This line is',
    scaleSet: 'Set',
    move: 'Move it',
    strength: 'Strength',
    badPicture: 'This picture cannot be opened.',
    badFile: (why) => `This file did not open. ${why}`,
    notJson: 'It is not a plan of a flat.',
    wrongPlan: (why) => `${why.replace('a flatbot plan', 'a plan of a flat')}.`,
    badLink: 'This link is damaged, so the flat in it cannot be read.',
    badPlan: (why) => `The flat in this link cannot be used. ${why}.`,
    exportFailed: 'The export did not work out.',

    tooSmall: 'A room needs at least 30 cm between its walls.',
    tooFar: 'A flat can be 60 m long at most.',
    tooMany: 'One plan cannot hold more than that.',
    noWall: 'There is no free wall there.',
    noWallPassage: 'A passage joins two rooms. Point at a wall between them.',
    noRoom: 'That is outside the flat.',
    noRoomWall: 'That is outside the flat. Draw a room first: it brings its own walls.',
    removed: (name) => `${name} deleted. Undo brings it back.`,
    joined: 'Two rooms are now one.',

    shortcuts: [
      ['Tab', 'Next thing on the plan'],
      ['Arrows', 'Move it by 5 cm, with Shift by 25 cm'],
      ['R', 'Turn furniture, with Shift by 15°'],
      ['Shift', 'Hold to put in several, one after another'],
      ['Delete', 'Delete'],
      ['Ctrl D', 'Duplicate'],
      ['N', 'New room'],
      ['Esc', 'Put the tool away, let go'],
      ['Ctrl Z', 'Undo'],
      ['Ctrl Shift Z', 'Redo'],
      ['+  −  0', 'Zoom in, zoom out, whole plan'],
      ['Space', 'Hold and drag to move the plan'],
      ['Alt', 'Hold to place without snapping']
    ],

    findings: {
      gap: ({ rooms, whole, area, cause, gap, wide, need }) => {
        const where = and(rooms.map(the), 'and'),
          what = whole ? where : `${area} m² of ${where}`,
          way = cause.door
            ? `${DOORS.en[cause.door]} leaves ${gap} cm`
            : cause.things[0] === cause.things[1]
              ? `two ${small(plural(cause.things[0]))} leave ${gap} cm`
              : cause.legs
                ? `the legs of ${thing.en(cause.things[0])} leave ${gap} cm`
                : `${thing.en(cause.things[0])} and ${thing.en(cause.things[1])} leave ${gap} cm`
        return `The robot cannot reach ${what}: ${way}, and a robot ${wide} cm across needs ${need} cm.`
      },
      sealed: ({ room, area }) => `Furniture closes off ${area} m² of ${the(room)}: there is no way in at all.`,
      closed: ({ rooms }) => `The robot cannot reach ${and(rooms.map(the), 'and')}: no door leads there.`,
      shut: ({ room, things }) =>
        `The robot cannot reach ${the(room)}: ${things.length ? `${and(things.map(thing.en), 'and')} ${things.length > 1 ? 'stand' : 'stands'} in the doorway` : 'the way in is blocked'}.`,
      low: ({ list, need }) =>
        `It is ${need} cm tall, so it will not drive under: ${list.map(([n, c]) => `${small(n)} (${c} cm)`).join(', ')}.`,
      'no-wall': ({ name }) => `${name}: there is no wall here any more. Drag it to one or delete it.`,
      crowded: ({ name }) => `${name}: it sits on top of another opening.`,
      outside: ({ name }) => `${name}: it leads outside, and the robot would drive out. Use a front door here.`,
      'in-wall': ({ name }) => `${name}: it is stuck in a wall. Move it or make it smaller.`,
      lost: ({ name }) => `${name}: it stands outside the flat.`,
      'no-dock': () => 'There is no place for the dock. It needs a free stretch of wall and some floor in front of it.',
      stuck: () => 'The robot cannot leave its dock: something stands right in front of it.'
    }
  },

  pl: {
    page: 'Narysuj mieszkanie: czy zmieści się robot?',
    title: 'Narysuj swoje mieszkanie',
    loading: 'Otwieram mieszkanie',
    board: 'Plan mieszkania. Tab przechodzi do następnej rzeczy, strzałki ją przesuwają.',
    skip: 'Pomiń plan',

    tools: 'Co narysować',
    room: 'Pokój',
    wall: 'Ścianka',
    door: 'Drzwi',
    passage: 'Przejście',
    window: 'Okno',
    entry: 'Wejście',
    furniture: 'Meble',
    close: 'Zamknij',
    undo: 'Cofnij',
    redo: 'Ponów',
    zoomIn: 'Przybliż',
    zoomOut: 'Oddal',
    whole: 'Cały plan',
    keys: 'Skróty klawiszowe',

    hintEmpty: 'Przeciągnij po macie, żeby narysować pierwszy pokój.',
    hintSelect: 'Ściany i meble przesuwasz myszą. Kliknij pokój, żeby zmienić jego nazwę albo wymiary.',
    hintSelectTouch: 'Dotknij pokoju albo mebla, żeby go zmienić. Dwa palce przybliżają.',
    hintPlace: (name) => `${name}: kliknij miejsce na planie. R obraca.`,
    hintPlaceTouch: (name) => `${name}: dotknij miejsca na planie.`,
    hints: {
      room: 'Przeciągnij po macie, żeby narysować pokój. Zacznij w środku pokoju, żeby wydzielić z niego nowy.',
      wall: 'Pokoje mają już swoje ściany. Tu przeciągnij linię, a powstanie ścianka albo słup.',
      door: 'Wskaż ścianę między dwoma pokojami.',
      passage: 'Wskaż ścianę między dwoma pokojami. Przejście nie ma drzwi.',
      window: 'Wskaż ścianę.',
      entry: 'Wskaż ścianę zewnętrzną.',
      scale: 'Przeciągnij wzdłuż czegoś, czego długość znasz, na przykład jednej ściany.',
      picture: 'Przeciągnij obraz na miejsce.'
    },

    name: 'Nazwa',
    unnamed: 'Moje mieszkanie',
    floor: 'Podłoga',
    floors: { oak: 'Dąb', walnut: 'Orzech', tile: 'Płytki', stone: 'Kamień', concrete: 'Beton', carpet: 'Wykładzina' },
    width: 'Szerokość',
    depth: 'Głębokość',
    length: 'Długość',
    thick: 'Grubość',
    under: 'Prześwit pod spodem',
    colour: 'Kolor',
    join: 'Połącz z',
    turn: 'Obróć',
    flip: 'Zawiasy',
    swing: 'Otwieranie',
    copy: 'Powiel',
    remove: 'Usuń',
    kind: 'Rodzaj',
    dock: 'Baza robota',
    dockAuto: 'Sama znajduje sobie miejsce. Możesz ją przeciągnąć do wybranej ściany.',
    dockHand: 'Stoi tam, gdzie ją stawiasz.',
    dockFree: 'Niech wybierze sama',
    newRoom: (n) => `Pokój ${n}`,
    total: (n, area) => {
      const few = n % 10 > 1 && n % 10 < 5 && (n < 10 || n > 20)
      return `${n} ${n === 1 ? 'pomieszczenie' : few ? 'pomieszczenia' : 'pomieszczeń'}, ${area}`
    },
    item: (name, w, d) => `${name}, ${w} na ${d} m`,
    opening: (name, w) => `${name}, szerokość ${w} cm`,

    fits: 'Czy ten robot się zmieści?',
    robot: 'Robot',
    diameter: 'Średnica',
    height: 'Wysokość',
    nothing: 'Narysuj pokój, a sprawdzanie ruszy samo.',
    all: 'Dojedzie wszędzie',
    some: (n) => (n === 1 ? 'Jedna rzecz mu przeszkadza' : `Przeszkody na drodze: ${n}`),
    cleans: (a, b) => `Posprząta ${a} z ${b} m² wolnej podłogi.`,
    rest: 'Reszta to rogi, krawędzie i miejsca węższe od robota.',
    show: 'Pokaż na planie',
    addDoor: 'Wstaw drzwi',
    doIt: 'Przesuń',

    watch: 'Zobacz robota przy pracy',
    arena: 'Wyścig na arenie',
    link: 'Kopiuj link',
    export: 'Eksport',
    importing: 'Otwórz plik',
    fresh: 'Od nowa',
    saved: 'Zapisane w tej przeglądarce',
    unsaved: 'Ta przeglądarka nie zapisuje danych. Skopiuj link, żeby zachować mieszkanie.',
    copied: 'Link skopiowany. Jest w nim całe mieszkanie.',
    linkTitle: 'Link do tego mieszkania',
    linkText: 'Całe mieszkanie jest w linku. Nic nie trafia na żaden serwer.',

    start: 'Od czego zaczynasz?',
    startLead: 'Narysuj pokoje, wstaw drzwi i meble, a zobaczysz, gdzie robot sprzątający by utknął.',
    one: 'Jeden pusty pokój',
    oneHint: 'Rozciągnij go i dodaj następne',
    photo: 'Obraz twojego planu',
    photoHint: 'Odrysuj go. Zostaje w tej przeglądarce',
    random: 'Zmyślone mieszkanie',
    randomHint: 'Za każdym razem inne',
    sample: 'Przykład do przeróbki',
    earlier: 'Twoje poprzednie mieszkanie',
    current: 'Twoje mieszkanie',

    picture: 'Obraz pod spodem',
    scale: 'Ustaw skalę',
    scaleAsk: 'Ta linia ma',
    scaleSet: 'Ustaw',
    move: 'Przesuń',
    strength: 'Widoczność',
    badPicture: 'Nie da się otworzyć tego obrazu.',
    badFile: (why) => `Nie udało się otworzyć pliku. ${why}`,
    notJson: 'To nie jest plan mieszkania.',
    wrongPlan: (why) => `${polish(why)}.`,
    badLink: 'Ten link jest uszkodzony i nie da się z niego odczytać mieszkania.',
    badPlan: (why) => `Mieszkania z tego linku nie da się użyć. ${polish(why)}.`,
    exportFailed: 'Eksport się nie udał.',

    tooSmall: 'Pokój musi mieć co najmniej 30 cm między ścianami.',
    tooFar: 'Mieszkanie może mieć najwyżej 60 m długości.',
    tooMany: 'Więcej się w jednym planie nie zmieści.',
    noWall: 'Nie ma tu wolnej ściany.',
    noWallPassage: 'Przejście łączy dwa pokoje. Wskaż ścianę między nimi.',
    noRoom: 'To miejsce jest poza mieszkaniem.',
    noRoomWall: 'To miejsce jest poza mieszkaniem. Narysuj najpierw pokój: ma już swoje ściany.',
    removed: (name) => `Usunięte: ${small(name)}. „Cofnij” to przywróci.`,
    joined: 'Z dwóch pokoi powstał jeden.',

    shortcuts: [
      ['Tab', 'Następna rzecz na planie'],
      ['Strzałki', 'Przesuń o 5 cm, z Shiftem o 25 cm'],
      ['R', 'Obróć mebel, z Shiftem o 15°'],
      ['Shift', 'Przytrzymaj, żeby wstawić kilka po kolei'],
      ['Delete', 'Usuń'],
      ['Ctrl D', 'Powiel'],
      ['N', 'Nowy pokój'],
      ['Esc', 'Odłóż narzędzie, puść'],
      ['Ctrl Z', 'Cofnij'],
      ['Ctrl Shift Z', 'Ponów'],
      ['+  −  0', 'Przybliż, oddal, cały plan'],
      ['Spacja', 'Przytrzymaj i przeciągnij, żeby przesunąć plan'],
      ['Alt', 'Przytrzymaj, żeby nic się nie przyciągało']
    ],

    findings: {
      gap: ({ rooms, whole, area, cause, gap, wide, need }) => {
        const way = cause.door
          ? `${DOORS.pl[cause.door]} ${gap} cm`
          : cause.things[0] === cause.things[1]
            ? cause.things[0] === 'wall'
              ? `między ścianami jest ${gap} cm`
              : `między dwoma ${PAIR[cause.things[0]] || 'takimi samymi meblami'} jest ${gap} cm`
            : cause.legs
              ? `nogi mebla (${small(FURNITURE[cause.things[0]].pl)}) zostawiają ${gap} cm`
              : `między ${thing.pl(cause.things[0])} a ${thing.pl(cause.things[1])} jest ${gap} cm`
        return `${rooms.join(', ')}: ${whole ? 'robot tam nie wjedzie' : `do ${area} m² robot nie dojedzie`}, bo ${way}, a robot o średnicy ${wide} cm potrzebuje ${need} cm.`
      },
      sealed: ({ room, area }) => `${room}: meble całkiem odcinają ${area} m² i nie ma tam żadnego dojazdu.`,
      closed: ({ rooms }) => `${rooms.join(', ')}: robot tam nie wjedzie, bo nie prowadzą tam żadne drzwi.`,
      shut: ({ room, things }) =>
        `${room}: robot tam nie wjedzie, bo ${
          things.length
            ? `w przejściu stoi ${and(
                things.map((k) => small(FURNITURE[k].pl)),
                'i'
              )}`
            : 'droga jest zastawiona'
        }.`,
      low: ({ list, need }) =>
        `Robot ma ${need} cm wysokości, więc nie wjedzie pod: ${list.map(([n, c]) => `${small(n)} (${c} cm)`).join(', ')}.`,
      'no-wall': ({ name }) => `${name}: nie ma tu już ściany. Przeciągnij na inną albo usuń.`,
      crowded: ({ name }) => `${name}: w tym miejscu jest już inny otwór.`,
      outside: ({ name }) => `${name}: prowadzi na zewnątrz i robot by wyjechał. Wstaw tu „Wejście”.`,
      'in-wall': ({ name }) => `${name}: wchodzi w ścianę. Przesuń albo zmniejsz.`,
      lost: ({ name }) => `${name}: stoi poza mieszkaniem.`,
      'no-dock': () => 'Nie ma miejsca na bazę. Potrzebny jest wolny kawałek ściany i trochę podłogi przed nim.',
      stuck: () => 'Robot nie wyjedzie ze stacji: coś stoi tuż przed nią.'
    }
  }
}

const PLURAL = { wall: 'Walls', bookshelf: 'Bookshelves', bed: 'Double beds', singleBed: 'Single beds' }
function plural(type) {
  return PLURAL[type] || FURNITURE[type].en + 's'
}
