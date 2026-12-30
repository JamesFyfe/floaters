import { Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { useGame } from '../state/store.ts'
import { attitude } from './flight.ts'
import { spotTuning } from '../config/tuning.ts'
import { currentGoal, endNight, goalPlace, newJourney, wake } from './journey.ts'
import { goals } from './guide.ts'
import { call, canLand, landOrLaunch, padSpot, photographed, sim, stepSim } from './sim.ts'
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

test('the opening can be flown through landing, gathering and giving light', () => {
  useGame.getState().set({ screen: 'fly', goal: 0, found: [], assist: true })
  const { craft, controls } = sim
  const cam = new PerspectiveCamera(60, 16 / 9, 1.5, 60000)
  const log: string[] = []
  let goal = -1, calledAt = -9, t = 0
  const dt = 1 / 60
  for (; t < 900; t += dt) {
    const g = useGame.getState()
    if (g.goal !== goal) { goal = g.goal; log.push(`${t.toFixed(0)}s ${currentGoal().id} hull ${craft.hull.toFixed(2)}`) }
    const id = currentGoal().id
    controls.fold = controls.boost = false
    if (id === 'dive') { controls.fold = true; controls.roll = 0; controls.pitch = attitude(craft.quat).pitch > -0.9 ? -1 : 0 }
    else if (id === 'soar') { controls.roll = 0; controls.pitch = attitude(craft.quat).pitch < 0.6 ? 1 : 0 }
    else if (id === 'column') steer(goalPlace()!)
    else if (id === 'land') { steer(padSpot(sim.giants[0], new Vector3()).add(new Vector3(0, 60, 0))); if (canLand()) landOrLaunch() }
    else if (id === 'gather') break
    else {
      const p = goalPlace()!.clone().add(new Vector3(700, 520, 300))
      steer(p)
      if (id === 'photo') { cam.position.copy(craft.pos); cam.lookAt(sim.giants[0].pos); cam.updateMatrixWorld(); photographed(cam) }
      if (id === 'call' && t - calledAt > 4) { calledAt = t; call() }
    }
    stepSim(dt)
  }
  console.log(log.join('\n'), '\nfound', useGame.getState().found.join(' '))
  expect(currentGoal().id).toBe('gather')
  expect(craft.hull).toBeGreaterThan(0.5)
  const { light } = sim
  const first = goalPlace()!
  const line = light.drops.filter(d => d.pos.y === first.y)
  if (line[line.length - 1].pos.distanceTo(craft.pos) < line[0].pos.distanceTo(craft.pos)) line.reverse()
  const dir = line[line.length - 1].pos.clone().sub(line[0].pos).normalize()
  const approach = line[0].pos.clone().addScaledVector(dir, -2400)
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  const before = useGame.getState().journey.giants.Oona.light
  let stage = 'dive', loaded = 0, trip = 0
  landOrLaunch()
  for (; trip < 420; trip += dt) {
    const p = craft.pos, a = attitude(craft.quat), home = padSpot(sim.giants[0]).add(new Vector3(0, 60, 0))
    controls.boost = controls.fold = false
    controls.yaw = 0
    if (stage === 'dive') {
      // Circle down to the end of the line. Leave room to line up before the first light.
      steer(approach)
      controls.pitch = clamp((-Math.min(0.8, Math.max(0, (p.y - approach.y) / 1300)) - a.pitch) * 3)
      controls.yaw = controls.roll * 0.45
      if (p.y < approach.y + 300 && approach.distanceTo(p) < 500) stage = 'gather'
    } else if (stage === 'gather') {
      const along = to.copy(p).sub(line[0].pos).dot(dir)
      steer(line[0].pos.clone().addScaledVector(dir, along + 350))
      controls.yaw = controls.roll * 0.65
      if (light.carried >= 12) controls.boost = controls.fold = true
      if (along > line.length * 90) { loaded = light.carried; stage = 'climb' }
    } else if (stage === 'climb') {
      // Outrun the first rush, then climb in a spiral. Face them if they come back.
      controls.boost = craft.heat < 0.72 && sim.hunt.mode === 'trail'
      controls.pitch = clamp((0.23 - a.pitch) * 3)
      controls.roll = 0
      controls.yaw = 0.13
      if (!useGame.getState().found.includes('hunter.outrun') && craft.heat < 0.94 && trip < 80) {
        controls.boost = controls.fold = true
        controls.pitch = clamp(-a.pitch * 3)
        controls.yaw = 0
      } else if (sim.hunt.mode === 'chase') { steer(sim.hunters[0].pos); controls.yaw = controls.roll }
      if (p.y > home.y - 250) stage = 'land'
    } else {
      steer(home)
      if (sim.hunt.mode === 'chase') { steer(sim.hunters[0].pos); controls.yaw = controls.roll }
      if (canLand()) landOrLaunch()
      if (sim.dock?.t === 1 && !light.carried) break
    }
    stepSim(dt)
  }
  console.log(`Trip ${trip.toFixed(1)}s, gathered ${loaded}, gave ${light.given}`)
  expect(sim.dock?.giant.name).toBe('Oona')
  expect(currentGoal().id).toBe('journey')
  expect(loaded).toBeGreaterThanOrEqual(35)
  expect(light.given).toBeGreaterThanOrEqual(35)
  expect(useGame.getState().journey.giants.Oona.light).toBe(before + light.given)
  expect(light.carried).toBe(0)
  // And off again.
  for (let i = 0; i < 300; i++) stepSim(dt)
  landOrLaunch()
  controls.pitch = 0.2; controls.roll = 0
  for (let i = 0; i < 300; i++) stepSim(dt)
  expect(sim.dock).toBeNull()
  expect(craft.vel.length()).toBeGreaterThan(110)
}, 30000)

test('the Red Spot can be reached, and the Giants there answer', () => {
  newJourney()
  useGame.setState({ goal: goals.findIndex(g => g.id === 'journey'), assist: true })
  for (let day = 2; day <= 6; day++) {
    endNight()
    expect(useGame.getState().journey.day).toBe(day)
    wake()
  }
  expect(currentGoal().id).toBe('spot')
  const { craft, controls } = sim
  const cx = spotTuning.x, cz = spotTuning.z
  let calledAt = -9, t = 0
  for (; t < 400 && currentGoal().id !== 'free'; t += 1 / 60) {
    const inside = Math.hypot(craft.pos.x - cx, craft.pos.z - cz) < spotTuning.eye
    steer(inside ? sim.giants[4].pos.clone().add(new Vector3(0, 450, 0)) : new Vector3(cx, 2500, cz))
    controls.fold = false
    controls.boost = !inside && craft.heat < 0.6
    if (inside && t - calledAt > 4) { calledAt = t; call() }
    stepSim(1 / 60)
  }
  console.log(`Red Spot after ${t.toFixed(0)}s, hull ${craft.hull.toFixed(2)}`)
  expect(currentGoal().id).toBe('free')
  expect(useGame.getState().screen).toBe('end')
  expect(useGame.getState().journey.done).toBe(true)
  wake()
  for (let i = 0; i < 60 * 240; i++) stepSim(1 / 60)
  for (const g of sim.giants.filter((g) => g.orbit)) expect(Math.hypot(g.pos.x - cx, g.pos.z - cz)).toBeLessThan(3600)
  controls.boost = false
}, 30000)

test('the deep can be reached, and holds hunters, lamps and something else', () => {
  newJourney()
  const { craft, controls } = sim
  useGame.getState().set({ sandbox: true, assist: true, goal: goals.findIndex(g => g.id === 'journey') })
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
