import { Vector3 } from 'three'
import { lightTuning as L } from '../../config/tuning.ts'
import { gain } from '../light.ts'
import { attitude } from '../flight.ts'
import { discover, play, sim } from '../sim.ts'
import { chance, ease, spark, wrapAngle } from './world.ts'

/** Veils hang in the high haze and turn to the sun. They notice nothing but the air you move. */
const tmp = new Vector3()
const ready = new WeakMap<typeof sim.veils[number], number>()

export function stepVeils(dt: number) {
  const { craft, day, time } = sim
  const { heading } = attitude(craft.quat)
  const sun = Math.atan2(Math.cos(sim.tod * Math.PI * 2) * 0.8, -0.55)
  sim.corridor = Math.max(0, sim.corridor - dt / 110)
  let left = 0, right = 0
  sim.veils.forEach((v) => {
    v.furl = ease(v.furl, day.night > 0.45 ? 1 : 0, 0.16, dt)
    v.touched += dt
    const lined = sim.corridor > 0 && v.side !== 0
    if (!lined) {
      v.side = 0
      v.yaw += wrapAngle(sun + Math.sin(time * 0.02 + v.phase) * 0.35 - v.yaw) * dt * 0.05
      v.pos.x += Math.sin(v.phase) * 5 * dt; v.pos.z += Math.cos(v.phase) * 5 * dt
      v.pos.y += Math.sin(time * 0.05 + v.phase) * 2.2 * dt
      if (Math.hypot(v.pos.x - craft.pos.x, v.pos.z - craft.pos.z) > 17000) {
        const a = heading + (chance() - 0.5) * 2.4, d = 10000 + chance() * 6000
        v.pos.set(craft.pos.x + Math.sin(a) * d, 3700 + chance() * 2300, craft.pos.z - Math.cos(a) * d)
      }
    } else if (v.side > 0) right++; else left++
    // Across, up, and how far through her you are.
    tmp.copy(craft.pos).sub(v.pos)
    const x = tmp.x * Math.cos(v.yaw) - tmp.z * Math.sin(v.yaw), off = tmp.x * Math.sin(v.yaw) + tmp.z * Math.cos(v.yaw)
    const beside = Math.abs(x) < v.long * 0.5 + 40 && Math.abs(tmp.y) < v.tall * 0.62 + 40 && v.furl < 0.5
    if (beside && Math.abs(off) < 150 && !sim.dock) {
      if (v.touched > 5) {
        v.touched = 0
        v.touchAt.copy(craft.pos)
        play('veil', craft.pos, 0.5 + 0.5 * chance())
        discover('veil.ripple')
        if (day.height > 0 && time >= (ready.get(v) ?? 0) && gain(L.veilReward, craft.pos, 'veil')) {
          ready.set(v, time + L.veilWait)
        }
      }
      if (Math.abs(off) < 30) { sim.wind.y += 6; if (chance() < dt * 30) spark('teal', craft.pos, 10, { life: 4, size: 4 }) }
    }
    if (v.furl > 0.85 && tmp.length() < 1800) discover('veil.furl')
  })
  if (left + right > 5 && sim.veils.some((v) => v.side && v.pos.distanceTo(craft.pos) < 700)) discover('veil.corridor')
  if (sim.corridor <= 0 && craft.pos.y > 3000 && day.height > 0.2 && chance() < dt / 260) lineUp()
}

/** They come edge to edge on both sides of the way you are going. */
export function lineUp(now = false) {
  const { craft } = sim, { heading } = attitude(craft.quat)
  const fx = Math.sin(heading), fz = -Math.cos(heading), y = Math.max(3900, Math.min(6200, craft.pos.y))
  const long = 1500
  sim.corridor = 1
  sim.veils.forEach((v, i) => {
    const side = i % 2 ? 1 : -1, along = (now ? 1500 : 5200) + (i >> 1) * long * 0.98
    v.side = side; v.long = long; v.tall = 620; v.yaw = Math.atan2(-fz, fx)
    v.pos.set(craft.pos.x + fx * along - fz * side * 210, y, craft.pos.z + fz * along + fx * side * 210)
  })
}
