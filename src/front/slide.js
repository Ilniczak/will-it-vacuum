// Shows where a piece of furniture would stand, and slides it there in the finished model, which then gets its daylight once more.
import * as THREE from 'three'
import { moved, outlineOf } from '../moves.js'

const TIME = 650, // milliseconds
  still = matchMedia('(prefers-reduced-motion: reduce)'),
  ease = (k) => (k < 0.5 ? 4 * k ** 3 : 1 - (2 - 2 * k) ** 3 / 2)

/** @param view { scene, solid } from view.js */
export function mover({ scene, solid }) {
  let shade = null

  /** Shows where a piece would stand: `move` is { piece, dx, dy }, or null for nothing. */
  function ghost(flat, move) {
    const poly = move && moved(outlineOf(flat.furniture[move.piece]), move.dx, move.dy)
    if (!solid) return scene.ghost(poly)
    if (shade) {
      scene.scene.remove(shade)
      shade.traverse((o) => {
        o.geometry.dispose()
        o.material.dispose()
      })
      shade = null
    }
    if (!poly) return
    // Drawn over the thing itself, or a short way would not be seen.
    const look = (Material, opacity) =>
        new Material({ transparent: true, opacity, depthTest: false, side: THREE.DoubleSide }),
      points = poly.map((p) => new THREE.Vector2(...p))
    shade = new THREE.Mesh(
      new THREE.ShapeGeometry(new THREE.Shape(points)).rotateX(Math.PI / 2),
      look(THREE.MeshBasicMaterial, 0.4)
    )
    shade.add(
      new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(points).rotateX(Math.PI / 2),
        look(THREE.LineBasicMaterial, 1)
      )
    )
    shade.position.y = 0.03
    shade.traverse((o) => (o.renderOrder = 8))
    scene.scene.add(shade)
  }

  /** Slides a piece from where it stands now, and is done when it has arrived. */
  async function slide({ piece, dx, dy }) {
    ghost(null, null)
    if (!solid || !scene.flat) return
    const since = performance.now()
    let gone = 0
    const to = (k) => {
      scene.built.shift(piece, dx * (k - gone), dy * (k - gone))
      gone = k
    }
    if (!still.matches && !document.hidden)
      await new Promise((ready) => {
        const next = (t) => {
          const k = Math.min(1, Math.max(0, (t - since) / TIME))
          to(ease(k))
          k < 1 ? requestAnimationFrame(next) : ready()
        }
        requestAnimationFrame(next)
      })
    to(1)
    if (!scene.light) return
    scene.light.again()
    for (let i = 0; i < 8; i++) scene.light.step() // enough for shadows without steps; the rest comes while one looks
  }

  return { ghost, slide }
}
