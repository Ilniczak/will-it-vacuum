// Takes a flat out of the browser: worlds for robot simulators, a map for ROS 2, a drawing to print, the plan itself.
//
//   for (const { id, files } of FORMATS) files(expand(plan), spec)   ->   [{ path, data }], data is a string or a Uint8Array
//
// The world, the map and the scene made from one flat share one frame, described in export/build.js.
import { ROBOT } from '../spec.js'
import { build } from './export/build.js'
import { pgm, raster, yaml } from './export/map.js'
import { scene } from './export/mjcf.js'
import { planOf, planText } from './export/plan.js'
import { drive, gazebo, mujoco, ros2 } from './export/readme.js'
import { robot, world } from './export/sdf.js'
import { svg } from './export/svg.js'
import { body } from './export/vacuum.js'
import { num } from './export/xml.js'

export const FORMATS = [
  {
    id: 'gazebo',
    name: { en: 'Gazebo', pl: 'Gazebo' },
    hint: {
      en: 'A world for gz sim, with furniture and a small robot to try',
      pl: 'Świat dla gz sim, z meblami i małym robotem na próbę'
    },
    files(flat, spec = ROBOT) {
      const b = build(flat, spec)
      return [
        { path: 'flat.sdf', data: world(b) },
        { path: 'vacuum.sdf', data: robot(spec) },
        { path: 'README.txt', data: gazebo(b, spec) }
      ]
    }
  },
  {
    id: 'ros2',
    name: { en: 'ROS 2 map', pl: 'Mapa ROS 2' },
    hint: {
      en: 'Occupancy grid for nav2 and AMCL, 5 cm squares',
      pl: 'Siatka zajętości dla nav2 i AMCL, kratki 5 cm'
    },
    files(flat, spec = ROBOT) {
      const b = build(flat, spec),
        map = raster(flat, b.dock, spec.lidarHeight),
        low = b.things.filter((_, i) => tooLow(flat.furniture[i - 1], spec)).map((t) => t.name)
      return [
        { path: 'flat.yaml', data: yaml(map) },
        { path: 'flat.pgm', data: pgm(map) },
        { path: 'README.txt', data: ros2(b, spec, low) }
      ]
    }
  },
  {
    id: 'mujoco',
    name: { en: 'MuJoCo', pl: 'MuJoCo' },
    hint: {
      en: 'A scene with a two-wheeled vacuum, ready to run',
      pl: 'Scena z odkurzaczem na dwóch kołach, gotowa do uruchomienia'
    },
    files(flat, spec = ROBOT) {
      const b = build(flat, spec),
        { wheel } = body(spec)
      return [
        { path: 'flat.xml', data: scene(b, spec) },
        {
          path: 'drive.py',
          data: drive
            .replace('%RADIUS%', num(spec.radius))
            .replace('%WHEEL%', num(wheel.r))
            .replace('%TRACK%', num(wheel.y))
        },
        { path: 'README.txt', data: mujoco(b, spec) }
      ]
    }
  },
  {
    id: 'svg',
    name: { en: 'Floor plan', pl: 'Rzut mieszkania' },
    hint: {
      en: 'SVG with dimensions, true to scale on A4',
      pl: 'SVG z wymiarami, w skali na kartce A4'
    },
    files(flat, spec = ROBOT, lang = 'en') {
      const b = build(flat, spec)
      return [{ path: 'flat.svg', data: svg(flat, b.grid, b.dock, lang, spec) }]
    }
  },
  {
    id: 'json',
    name: { en: 'flatbot plan', pl: 'Plan flatbota' },
    hint: {
      en: 'JSON you can open here again or edit by hand',
      pl: 'JSON do ponownego otwarcia tutaj albo do ręcznych zmian'
    },
    files: (flat) => [{ path: 'flat.json', data: planText(planOf(flat)) }]
  }
]

/** The laser goes under it, the robot does not. */
const tooLow = (p, { height, lidarHeight }) => p?.low === 'box' && p.under > lidarHeight && p.under <= height
