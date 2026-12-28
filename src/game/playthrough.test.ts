import { Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { useGame } from '../state/store.ts'
import { attitude } from './flight.ts'
import { spotTuning } from '../config/tuning.ts'
import { goals } from './guide.ts'
import { call, canLand, goalSpot, landOrLaunch, padSpot, photographed, sim, stepSim } from './sim.ts'
import { PerspectiveCamera } from 'three'

/** A simple pilot flies the opening the way the on-screen goals ask, using only the stick and buttons. */
const to = new Vector3(), inv = new Quaternion()
function steer(at: Vector3) {
  const { craft, controls } = sim
  to.copy(at).sub(craft.pos).applyQuaternion(inv.copy(craft.quat).invert()).normalize()
  const a = attitude(craft.quat)
  const world = at.clone().sub(craft.pos)
  let turn = Math.atan2(world.x, -world.z) - a.heading
  turn = Math.atan2(Math.sin(turn), Math.cos(turn))
  const climb = Math.atan2(world.y, Math.hypot(world.x, world.z)) - a.pitch
  controls.roll = Math.max(-1, Math.min(1, turn * 1.8))
  controls.pitch = Math.max(-1, Math.min(1, climb * 2.5))
}

test('the opening can be flown from the first dive to landing on the Giant', () => {
  useGame.getState().set({ screen: 'fly', goal: 0, found: [], assist: true })
  const { craft, controls } = sim
  const cam = new PerspectiveCamera(60, 16 / 9, 1.5, 60000)
  const log: string[] = []
  let goal = -1, calledAt = -9, t = 0
  const dt = 1 / 60
  for (; t < 900; t += dt) {
    const g = useGame.getState()
    if (g.goal !== goal) { goal = g.goal; log.push(`${t.toFixed(0)}s ${goals[goal].id} hull ${craft.hull.toFixed(2)}`) }
    const id = goals[goal].id
    controls.fold = controls.boost = false
    if (id === 'dive') { controls.fold = true; controls.roll = 0; controls.pitch = attitude(craft.quat).pitch > -0.9 ? -1 : 0 }
    else if (id === 'soar') { controls.roll = 0; controls.pitch = attitude(craft.quat).pitch < 0.6 ? 1 : 0 }
    else if (id === 'column') steer(goalSpot('column')!)
    else if (id === 'land') { steer(padSpot(sim.giants[0], new Vector3()).add(new Vector3(0, 60, 0))); if (canLand()) landOrLaunch() }
    else if (id === 'spot') break
    else {
      const p = goalSpot(id)!.clone().add(new Vector3(700, 520, 300))
      steer(p)
      if (id === 'photo') { cam.position.copy(craft.pos); cam.lookAt(sim.giants[0].pos); cam.updateMatrixWorld(); photographed(cam) }
      if (id === 'call' && t - calledAt > 4) { calledAt = t; call() }
    }
    stepSim(dt)
  }
  console.log(log.join('\n'), '\nfound', useGame.getState().found.join(' '))
  expect(goals[goal].id).toBe('spot')
  expect(craft.hull).toBeGreaterThan(0.5)
  // And off again.
  for (let i = 0; i < 300; i++) stepSim(dt)
  landOrLaunch()
  controls.pitch = 0.2; controls.roll = 0
  for (let i = 0; i < 300; i++) stepSim(dt)
  expect(sim.dock).toBeNull()
  expect(craft.vel.length()).toBeGreaterThan(110)
})

test('the Red Spot can be reached, and the Giants there answer', () => {
  const { craft, controls } = sim
  const cx = spotTuning.x, cz = spotTuning.z
  let calledAt = -9, t = 0
  for (; t < 400 && goals[useGame.getState().goal].id !== 'free'; t += 1 / 60) {
    const inside = Math.hypot(craft.pos.x - cx, craft.pos.z - cz) < spotTuning.eye
    steer(inside ? sim.giants[4].pos.clone().add(new Vector3(0, 450, 0)) : new Vector3(cx, 2500, cz))
    controls.fold = false
    controls.boost = !inside && craft.heat < 0.6
    if (inside && t - calledAt > 4) { calledAt = t; call() }
    stepSim(1 / 60)
  }
  console.log(`Red Spot after ${t.toFixed(0)}s, hull ${craft.hull.toFixed(2)}`)
  expect(goals[useGame.getState().goal].id).toBe('free')
  for (let i = 0; i < 60 * 240; i++) stepSim(1 / 60)
  for (const g of sim.giants.filter((g) => g.orbit)) expect(Math.hypot(g.pos.x - cx, g.pos.z - cz)).toBeLessThan(3600)
  controls.boost = false
}, 30000)

test('the deep can be reached, and holds hunters, lamps and something else', () => {
  const { craft, controls } = sim
  useGame.getState().set({ sandbox: true })
  craft.pos.y = -2600
  Object.assign(sim.hunt, { mode: 'rest', timer: 9 })
  controls.pitch = controls.roll = 0
  let caught = 0
  for (let i = 0; i < 60 * 60; i++) { stepSim(1 / 60); if (sim.hunt.mode === 'lead') caught++ }
  expect(caught).toBeGreaterThan(60)
  expect(useGame.getState().found).toContain('hunter.wake')
  craft.pos.y = -7600
  for (let i = 0; i < 60 * 30; i++) stepSim(1 / 60)
  console.log('depth', craft.pos.y, craft.vel.length(), attitude(craft.quat).pitch, 'flash', sim.flash.next)
  expect(Math.min(...sim.lamps.map((l) => l.pos.distanceTo(craft.pos)))).toBeLessThan(9000)
  expect(useGame.getState().found).toContain('below.seen')
  for (const v of [craft.pos, craft.vel, ...sim.drifters.map((d) => d.pos)]) expect(Number.isFinite(v.x + v.y + v.z)).toBe(true)
})
