// The vacuum's body, in metres. `brush` is how far from its middle it cleans.
export const ROBOT = { radius: 0.17, brush: 0.15, height: 0.095, lidarHeight: 0.08 }

/** Another size of robot, from what a shop page says: diameter and height in centimetres. */
export const robotOf = (diameter, height) => ({
  radius: diameter / 200,
  brush: Math.max(0.08, diameter / 200 - 0.02),
  height: height / 100,
  lidarHeight: Math.max(0.03, height / 100 - 0.015)
})
/** What the shops have, from their pages in 2026: diameter and height in centimetres. Most robots are as wide and as high as the usual one. */
export const SIZES = [
  { id: 'mini', size: [25, 9], name: { en: 'Mini', pl: 'Mały' } },
  { id: 'low', size: [35, 7.5], name: { en: 'Low', pl: 'Niski' } },
  { id: 'usual', size: [34, 9.5], name: { en: 'Usual', pl: 'Typowy' } },
  { id: 'tall', size: [36, 10.5], name: { en: 'Tall', pl: 'Wysoki' } }
]
/** "34x9.5": the robot's size as it stands in an address. */
export const sizeOf = ({ radius, height }) => [radius * 200, height * 100].map((v) => +v.toFixed(1)).join('x')
