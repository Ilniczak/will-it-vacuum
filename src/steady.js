// The same numbers in every browser. Browsers do not agree about the last digits of a sine, and a robot that feels its way along a wall
// turns that into another run within minutes. So these take the place of the built-in ones: nothing but + - * / and square roots, which
// are the same everywhere. It has to be Math itself, not a set of functions of our own, or a brain somebody has written would still use
// the browser's. grid.js brings this in, and everything that calculates a flat or a robot needs grid.js, so nobody else has to think of it.
// The numbers in the long lists are those of the C library fdlibm.
const { PI, abs, round, sqrt } = Math,
  HALF = PI / 2,
  QUARTER = 1.5707963267341256, // a quarter turn in two parts, the first short enough to be multiplied without an error
  REST = 6.077100506506192e-11

const sine = (x, z) =>
  x +
  x *
    z *
    (-0.16666666666666632 +
      z *
        (0.00833333333332249 +
          z *
            (-0.0001984126982985795 +
              z * (2.7557313707070068e-6 + z * (-2.5050760253406863e-8 + z * 1.58969099521155e-10)))))
const cosine = (z) =>
  1 -
  z / 2 +
  z *
    z *
    (0.0416666666666666 +
      z *
        (-0.001388888888887411 +
          z *
            (2.480158728947673e-5 +
              z * (-2.7557314351390663e-7 + z * (2.087572321298175e-9 + z * -1.1359647557788195e-11)))))

/** The sine of an angle that is `more` quarter turns further on. */
function turned(angle, more) {
  const n = round(angle / HALF),
    x = angle - n * QUARTER - n * REST,
    q = (n + more) & 3,
    v = q & 1 ? cosine(x * x) : sine(x, x * x)
  return q & 2 ? -v : v
}

const ATAN = [
  0.3333333333333293, -0.19999999999876483, 0.14285714272503466, -0.11111110405462356, 0.09090887133436507,
  -0.0769187620504483, 0.06661073137387531, -0.058335701337905735, 0.049768779946159324, -0.036531572744216916,
  0.016285820115365782
]
function atan(x) {
  if (x < 0) return -atan(-x)
  if (x > 1) return HALF - atan(1 / x)
  if (x > 0.42) return HALF / 2 + atan((x - 1) / (x + 1))
  const z = x * x
  let s = 0
  for (let k = ATAN.length - 1; k >= 0; k--) s = ATAN[k] + z * s
  return x - x * z * s
}
function atan2(y, x) {
  if (!x && !y) return 0
  const a = atan(abs(y / x)),
    b = x < 0 ? PI - a : a
  return y < 0 ? -b : b
}

Object.assign(Math, {
  sin: (a) => turned(a, 0),
  cos: (a) => turned(a, 1),
  tan: (a) => turned(a, 0) / turned(a, 1),
  atan,
  atan2,
  asin: (x) => atan2(x, sqrt(1 - x * x)),
  acos: (x) => atan2(sqrt(1 - x * x), x),
  hypot: (...sides) => {
    let sum = 0
    for (const s of sides) sum += s * s
    return sqrt(sum)
  }
})

/** Luck that can be repeated: numbers from 0 to 1, the same ones for the same seed (mulberry32). */
export const random = (seed) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
/** An angle as one from -180 to 180 degrees, in radians. */
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a))
