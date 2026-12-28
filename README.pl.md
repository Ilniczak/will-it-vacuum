# Will it vacuum?

_Po polsku: czy to odkurzy?_

**Narysuj mieszkanie. Zobacz, jak poradzi sobie robot sprzątający.**

[<picture><source media="(prefers-reduced-motion: reduce)" srcset="docs/media/film.png"><img src="docs/media/film.webp" width="100%" alt="Z rysunku wyrasta papierowy model mieszkania. Robot wyjeżdża ze stacji, poznaje pokoje, sprząta podłogę i wraca."></picture>][demo]

[<img src="docs/media/try.pl.png" height="44" alt="Wypróbuj w przeglądarce">][demo]

- **Zaczyna z pustą mapą** i laserem. Sam poznaje mieszkanie, sprząta i wraca do stacji. Film pokazuje jeden taki przejazd w przyspieszeniu.
- **Strona mówi, czy Twój robot się zmieści**, a jeśli nie, to co przesunąć i o ile.
- **Bez konta i bez instalowania.** Wszystko to symulacja, a rysunek mieszkania zostaje w Twojej przeglądarce.

Reszta jest po angielsku: [README.md](README.md).

## Narysuj swoje mieszkanie

W [edytorze][draw] rysujesz pokoje, wstawiasz drzwi i meble. Masz plan mieszkania w pliku? Podłóż go pod spód i odrysuj. „Kopiuj link” pakuje całe mieszkanie do samego linku, więc możesz je komuś po prostu wysłać.

![Edytor z planem mieszkania rodzinnego. Przy regale jest 28 cm, między dwoma krzesłami 37, a robot potrzebuje 38. Rada: przesuń regał o 12 cm.](docs/media/editor.pl.png)

<!-- numbers in the picture and its description: node tools/film.mjs --stills editor.pl -->

Nie chce Ci się rysować? [Weź wylosowane mieszkanie][random].

## Czy Twój robot się zmieści?

Podaj wymiary robota, którego masz albo chcesz kupić, a strona zaznaczy przejścia, przez które robot się nie przeciśnie. Oto regał z planu powyżej:

![Przy regale jest tylko 28 cm. Po przesunięciu o 12 cm robot dostanie się do kolejnych 3,2 m² podłogi. Mniej niż 9 cm nie wystarczy.](docs/media/advice.pl.png)

<!-- numbers in the picture and its description: node tools/film.mjs --stills advice.pl -->

- **Co trzeba przesunąć?** Jeśli wystarczy ruszyć jedną rzecz, dowiesz się którą, w którą stronę i o ile. Zobaczysz też, jakie przesunięcie na pewno nie wystarczy. Na to mamy [dowód](docs/smallest-shift.md) (po angielsku).
- **A może inny robot?** Niższy wjedzie pod kanapę, węższy między krzesła.
- **Skąd ten brud?** Po sprzątaniu [kolor pokazuje](docs/media/why.png), dlaczego gdzieś jest jeszcze brudno: robot się tam nie mieści, ominął pasek przy ścianie albo między przejazdami, albo w ogóle tam nie dotarł.

## Napisz własny mózg

Na [arenie][arena] to samo mieszkanie sprzątają cztery roboty, każdy po swojemu. Odbijanie skręca na chybił trafił, Zachłanny jedzie zawsze do najbliższego brudu.

![Cztery roboty w tym samym mieszkaniu. Posprzątane: Odbijanie 26%, Spirala 35%, Zachłanny 62%, nasz robot 64%.](docs/media/arena.pl.png)

<!-- numbers in the picture and its description: node tools/film.mjs --stills arena.pl -->

_Jeden symulowany wyścig po dziesięciu minutach. Tutaj roboty dostają swoje położenie z góry._

Piąty może być Twój. Zacznij od [tego mózgu][brain]: te osiem linijek JavaScriptu to cały Zachłanny. Naciśnij „Uruchom”, a będzie remis. Potem zmień jedną linijkę.

## Robot na dwóch nogach

Napisz „nakryj do stołu”, a [drugi robot][humanoid] poszuka naczyń, przyniesie je i poustawia.

![Zielony robot stawia miskę na stole, a w drugiej ręce trzyma kubek. Dostał polecenie: nakryj do stołu.](docs/media/humanoid.pl.png)

Zna mieszkanie, ale nie wie, gdzie co leży. To eksperyment: sama geometria, bez fizyki. Robot wyłapuje z polecenia słowa kluczowe, nie stoi za nim żaden model językowy.

## Uruchom u siebie

Potrzebny jest git i Node 20.12<!-- number: package.json, "engines" --> albo nowszy, nic więcej. Zmieniasz plik, odświeżasz stronę i już.

```sh
git clone https://github.com/ilniczak/will-it-vacuum && cd will-it-vacuum && npm start
```

Potem otwórz http://localhost:4173. Gdy ten port jest zajęty: `PORT=4174 npm start`.

## Co jeszcze potrafi ten program

O tym opowiada [angielskie README](README.md):

- [porównuje mózgi z wiersza poleceń](README.md#on-your-own-computer) i daje się użyć jako biblioteka,
- [eksportuje mieszkanie](README.md#in-other-simulators) do Gazebo, ROS 2 i MuJoCo, a nasz robot umie tam też jeździć,
- służy do [badania](#badanie).

Jest tam też tabela: [co jest symulowane, a co uproszczone](README.md#what-is-simulated-and-what-is-simplified). Żaden prawdziwy robot jeszcze z tym mózgiem nie jeździł.

## Badanie

Robot, który sam ustala, gdzie jest, zawsze trochę się myli. Czy liczy się tylko wielkość tych błędów, czy także ich kolejność? **Kolejność też.** W 120 symulowanych mieszkaniach podaliśmy robotowi te same błędy dwa razy: raz w ich własnej kolejności, raz pomieszane.

| Robot                                                       | Pomieszane błędy kosztują więcej o | W środkowym mieszkaniu |
| ----------------------------------------------------------- | ---------------------------------: | ---------------------: |
| wierzy w każdą podaną pozycję                               |        8,4 punktu (od 7,0 do 10,4) |                    5,9 |
| rysuje mapę, wiedząc, jak duże bywają błędy                 |         5,4 punktu (od 3,8 do 7,4) |                    2,8 |
| porównuje każdą pozycję z ruchem swoich kół (filtr Kalmana) |      −1,5 punktu (od −3,1 do −1,1) |                   −1,1 |

_Punkt to jedna setna podłogi. Minus znaczy, że pomieszane błędy kosztują mniej. W nawiasie: gdzie wiarygodnie leży średnia z wielu takich mieszkań (przedział 95%). Od środkowego mieszkania tyle samo mieszkań ma wynik wyższy, ile niższy._

Sporą część tych średnich robią roboty, które się poddały: bez nich 8,4 zmienia się w 5,0, a w środkowym mieszkaniu w 4,0. Dwa z dziewięciu testów się nie powiodły, żaden z nich nie dotyczył kolejności. Wszystko to symulacja i nikt z zewnątrz jeszcze jej nie ocenił. Więcej po angielsku: [badanie](docs/study.md) i [artykuł](docs/paper/paper.pdf).

## Drugi robot

Robot sprzątający musi się tylko zmieścić. [Will it carry?](https://github.com/Ilniczak/will-it-carry/blob/main/README.pl.md) sprawdza, czy robot z dwoma ramionami przyniesie kubek ze stołu do kuchni, także w Twoim pokoju.

## Kto to zrobił

Projekt i badanie zaczął i prowadzi [Dominik Ilnicki](https://github.com/ilniczak), i to on za nie odpowiada. Kod, przejazdy i teksty powstały na jego polecenie za pomocą narzędzi AI: [kto co zrobił](docs/who-did-what.md) (po angielsku).

Kod jest na [licencji MIT](LICENSE).

<!-- The address follows REPO in src/shell.js. Only the lines below and the one with "git clone" name it. -->

[demo]: https://ilniczak.github.io/will-it-vacuum/?lang=pl
[random]: https://ilniczak.github.io/will-it-vacuum/?lang=pl&flat=random&seed=12
[draw]: https://ilniczak.github.io/will-it-vacuum/draw.html?lang=pl
[arena]: https://ilniczak.github.io/will-it-vacuum/arena.html?lang=pl
[brain]: https://ilniczak.github.io/will-it-vacuum/arena.html?lang=pl#brain=ZcpBDoJADEbhfU_xL1sW3sBbeAGlBSdO6GQowYnh7gZ0pcuX79mzeA2oDdclB4Zl6iP51GGsZtq4-s1D8CIgW2AuHgSs95QNzHvijGM6aarRWORzAy1Z1u6Lo1_82OXf5tWs8A4b_ZB6_2Chjd4
[humanoid]: https://ilniczak.github.io/will-it-vacuum/humanoid.html?lang=pl
