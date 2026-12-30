import { Vector3 } from 'three'
import { lightTuning as L } from '../../config/tuning.ts'
import { useGame } from '../../state/store.ts'
import { gain } from '../light.ts'
import { attitude } from '../flight.ts'
import { discover, play, sim, type Net } from '../sim.ts'
import { canyonOpen } from '../sky.ts'
import { born, joinHerd } from './drifters.ts'
import { chance, ease, spark } from './world.ts'

/** Weavers hang nets of light across the canyons. You can find the gaps, or tear your way through. */
const tmp = new Vector3()
export const mostHoles = 8

/** Finds a narrow place somewhere ahead and strings a net from wall to wall. */
function hang(n: Net, near = 3000, far = 7500) {
  const { craft } = sim, { heading } = attitude(craft.quat)
  for (let k = 0; k < 40; k++) {
    const a = heading + (chance() - 0.5) * 2, d = near + chance() * (far - near)
    const x = craft.pos.x + Math.sin(a) * d, z = craft.pos.z - Math.cos(a) * d, y = -2200 - chance() * 2000
    if (!canyonOpen(x, y, z) || sim.nets.some((o) => o !== n && Math.hypot(o.pos.x - x, o.pos.z - z) < 1500)) continue
    let best = 1e9, yaw = 0, shift = 0
    for (let j = 0; j < 8; j++) {
      const b = (j / 8) * Math.PI, ux = Math.cos(b), uz = -Math.sin(b)
      const wall = (s: number) => { let w = 60; while (w < 1100 && canyonOpen(x + ux * w * s, y, z + uz * w * s)) w += 60; return w }
      const r = wall(1), l = wall(-1)
      if (r < 1100 && l < 1100 && r + l < best) { best = r + l; yaw = b; shift = (r - l) / 2 }
    }
    if (best > 1300 || best < 260) continue
    n.r = Math.max(170, Math.min(400, best * 0.42))
    n.yaw = yaw
    n.pos.set(x + Math.cos(yaw) * shift, y, z - Math.sin(yaw) * shift)
    n.gaps = [0, 1, 2].map((i) => { const t = chance() * 6.28, q = n.r * (0.25 + 0.4 * chance()); return { x: Math.cos(t) * q, y: Math.sin(t) * q, r: 34 + 10 * i } })
    n.tears = []; n.side = 0; n.woven = 0; n.path = []; n.passes = 0
    if (n.captive >= 0) { const c = sim.drifters[n.captive]; if (c.act === 'stuck') { c.alive = false; c.pos.y = -30000 } n.captive = -1 }
    if (chance() < 0.45) trap(n)
    return true
  }
  return false
}
export function trap(n: Net) {
  const a = chance() * 6.28, q = n.r * 0.45
  onNet(n, Math.cos(a) * q, Math.sin(a) * q, tmp)
  const i = born(tmp, true)
  if (i < 0) return
  const d = sim.drifters[i]
  d.act = 'stuck'; d.grown = 1; n.captive = i
}
export const onNet = (n: Net, x: number, y: number, to: Vector3) => to.set(n.pos.x + Math.cos(n.yaw) * x, n.pos.y + y, n.pos.z - Math.sin(n.yaw) * x)

/** Puts the aircraft in open air in front of a net, facing it. */
export function faceNet() {
  const { craft } = sim
  let far = 0, best = sim.nets[0], from = 1
  for (const n of sim.nets) for (const side of [1, -1]) {
    let d = 0
    while (d < 1500 && canyonOpen(n.pos.x + Math.sin(n.yaw) * d * side, n.pos.y, n.pos.z + Math.cos(n.yaw) * d * side)) d += 60
    if (d > far) { far = d; best = n; from = side }
  }
  const out = Math.max(200, far - 120), yaw = best.yaw + (from < 0 ? Math.PI : 0)
  craft.pos.set(best.pos.x + Math.sin(yaw) * out, best.pos.y + 30, best.pos.z + Math.cos(yaw) * out)
  craft.quat.setFromAxisAngle(tmp.set(0, 1, 0), yaw)
  craft.vel.set(-Math.sin(yaw) * 110, 0, -Math.cos(yaw) * 110)
  best.side = 0
}

export function hangNear() { sim.nets.forEach((n, i) => hang(n, 900 + i * 700, 2600 + i * 900)); if (!sim.nets.some((n) => n.captive >= 0)) trap(sim.nets[0]) }

export function stepNets(dt: number) {
  const { craft, storm } = sim
  const down = craft.pos.y < -700 && craft.pos.y > -6500
  for (const n of sim.nets) {
    const away = n.pos.distanceTo(craft.pos)
    if (down && away > 8500) hang(n, n.pos.y < -20000 ? 1300 : 4000)
    if (away > 12000) continue
    n.furl = ease(n.furl, storm.power > 0.25 ? 1 : 0, 0.2, dt)
    if (n.furl > 0.7 && away < 3000) discover('weaver.furl')
    // They mend what is torn, a little at a time.
    for (const t of n.tears) t.r -= dt * 0.35
    n.tears = n.tears.filter((t) => t.r > 6)
    n.woven = ease(n.woven, n.path.length ? 1 : 0, 0.05, dt)
    if (n.woven > 0.6 && away < 1500) discover('weaver.copy')
    const c = n.captive >= 0 ? sim.drifters[n.captive] : null
    if (c && c.act !== 'stuck') n.captive = -1
    else if (c) {
      if (away < 2500 && chance() < dt * 0.15) play('drifter', c.pos)
      if (c.pos.distanceTo(craft.pos) < 75) release(n)
    }
    tmp.copy(craft.pos).sub(n.pos)
    const x = tmp.x * Math.cos(n.yaw) - tmp.z * Math.sin(n.yaw), off = tmp.x * Math.sin(n.yaw) + tmp.z * Math.cos(n.yaw), y = tmp.y
    const side = Math.sign(off) || 1
    if (n.side && side !== n.side && Math.hypot(x, y) < n.r && away < n.r + 200 && n.furl < 0.5 && !sim.dock) pass(n, x, y)
    n.side = side
    // Hanging lights drip from the strands.
    if (away < 3000 && chance() < dt * 2) { const a = chance() * 6.28; spark('teal', onNet(n, Math.cos(a) * n.r * 0.8, Math.sin(a) * n.r * 0.8, tmp), 6, { life: 6, size: 3, kick: 2 }) }
  }
}

function release(n: Net) {
  const c = sim.drifters[n.captive]
  n.captive = -1
  c.act = 'home'; c.friend = 1; c.bored = 0; c.until = sim.time + 60; c.flip = 0
  joinHerd(false)
  // Word gets round.
  for (const d of sim.drifters) if (d.alive) d.friend = Math.min(1, d.friend + 0.4)
  spark('gold', c.pos, 15, { n: 70, life: 5, kick: 35 })
  play('drifter', c.pos)
  discover('weaver.free')
  gain(L.captiveReward, c.pos, 'captive')
}

function pass(n: Net, x: number, y: number) {
  const { craft } = sim
  const inside = (g: Net['gaps'][number]) => Math.hypot(x - g.x, y - g.y) < g.r
  const gap = n.gaps.some(inside)
  if (gap || n.tears.some(inside)) {
    n.passes++
    discover('weaver.gap')
    const { journey } = useGame.getState()
    const id = `${journey.day}/net/${sim.nets.indexOf(n)}`
    if (gap && !journey.taken.includes(id)) gain(L.netReward, craft.pos, 'net', id)
    play('net', craft.pos, 0.35)
    // They watched you do that. Twice, and they weave it.
    if (n.passes === 2 && sim.trail.length > 12) {
      const pts = sim.trail.slice(-24), mx = pts.reduce((s, p) => s + p.x, 0) / pts.length, mz = pts.reduce((s, p) => s + p.z, 0) / pts.length
      const wide = Math.max(...pts.map((p) => Math.hypot(p.x - mx, p.z - mz)), 1) * 1.25
      n.path = pts.flatMap((p) => [(p.x - mx) / wide, (p.z - mz) / wide])
    }
    return
  }
  if (n.captive >= 0 && sim.drifters[n.captive].pos.distanceTo(craft.pos) < 130) release(n)
  n.tears.push({ x, y, r: 42 })
  if (n.tears.length > mostHoles - 3) n.tears.shift()
  craft.vel.multiplyScalar(0.8)
  sim.shake = Math.max(sim.shake, 0.45); sim.rumble.high = 0.8
  if (!useGame.getState().sandbox) craft.hull = Math.max(0, craft.hull - 0.04)
  spark('teal', craft.pos, 12, { n: 60, life: 4, kick: 30, vel: craft.vel.clone().multiplyScalar(0.3) })
  play('net', craft.pos, 1)
  discover('weaver.tear')
}
