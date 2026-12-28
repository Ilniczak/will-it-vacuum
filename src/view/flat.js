// The flat in 3D, built from a plan: an architect's model of paper and wood, standing in daylight.
import * as THREE from 'three'
import { Daylight } from './daylight.js'
import { floorOf } from './floors.js'
import { BASE, drawHouse } from './house.js'
import { Kit } from './kit.js'
import { papers } from './paper.js'
import { LOW } from './scene.js'
import { drawPiece } from './shapes.js'

const AROUND = 3 // metres of the mat around the flat that catch its shadow
const pause = () => new Promise((r) => setTimeout(r))

/** @param flat a plan after expand(); returns the function Scene.load wants */
export const buildFlat =
  (flat) =>
  async ({ gl, uniforms, onProgress }) => {
    const [x0, z0, x1, z1] = flat.bounds,
      sharp = Math.min(8, gl.capabilities.getMaxAnisotropy()),
      small = matchMedia('(pointer: coarse)').matches,
      size = small ? 1536 : 2048,
      k = new Kit()
    drawHouse(k, flat, LOW.wall)
    flat.furniture.forEach((p, i) => k.thing(() => drawPiece(k, flat, p, i, LOW.thing)))
    const ground = [x0 - AROUND, z0 - AROUND, x1 + AROUND, z1 + AROUND],
      chart = k.layer('mat').flat(...ground, -BASE, [0xffffff], 0.25)
    onProgress(0.3)
    await pause()

    const { things } = k,
      { layers, glass, spots, tall } = k.finish(size),
      { mat, ...seen } = layers,
      light = new Daylight(gl, {
        casters: ['sinks', 'things', 'thin'].flatMap((n) => layers[n] || []),
        receivers: Object.values(layers),
        box: [x0 - 0.1, -BASE, z0 - 0.1, x1 + 0.1, flat.height, z1 + 0.1],
        size: [size, tall]
      }),
      paper = papers(uniforms, light.map.texture, sharp),
      group = new THREE.Group(),
      maps = [],
      add = (geometry, material, order = 0) => {
        const o = new THREE.Mesh(geometry, material)
        o.renderOrder = order
        o.matrixAutoUpdate = false
        group.add(o)
      }
    for (const [name, geometry] of Object.entries(seen)) {
      const [kind, type] = name.split(':')
      if (kind === 'floor') {
        const { map, size: metres } = floorOf(type, sharp)
        maps.push(map)
        add(geometry, paper.floor(map, metres))
      } else if (kind === 'rugs') add(geometry, paper.floor(null, 1))
      else add(geometry, paper.solid(kind === 'sinks', kind === 'thin'))
    }
    add(glass, paper.glass, 5)
    onProgress(0.6)
    for (let i = 0; i < 8; i++) {
      await pause()
      light.step()
      onProgress(0.6 + i * 0.05)
    }
    const spot = spots[chart]
    return {
      group,
      height: flat.height,
      base: BASE,
      light,
      // where on the mat the baked shadow lies, and where in the light map it is
      shadow: {
        map: light.map.texture,
        on: ground,
        at: [(spot.x + 0.5) / size, (spot.y + 0.5) / tall, (spot.w - 1) / size, (spot.h - 1) / tall]
      },
      /** Moves the piece with this number, as the model stands now. The light on it stays the old one until it has been worked out again. */
      shift(i, dx, dy) {
        for (const { layer, from, to } of things[i]) {
          const geometry = layer === 'glass' ? glass : layers[layer],
            { position, stand } = geometry.attributes
          for (let v = from; v < to; v++) {
            position.setX(v, position.getX(v) + dx)
            position.setZ(v, position.getZ(v) + dy)
            stand?.setXY(v, stand.getX(v) + dx, stand.getY(v) + dy) // what stands high also knows where, to sink out of the way
          }
          position.needsUpdate = true
          if (stand) stand.needsUpdate = true
          geometry.boundingSphere = null
        }
      },
      dispose() {
        light.dispose()
        mat.dispose()
        paper.grain.dispose()
        for (const m of maps) m.dispose()
      }
    }
  }
