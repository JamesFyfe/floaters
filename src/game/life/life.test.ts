import { Vector3 } from 'three'
import { beforeEach, expect, test } from 'vitest'
import { useGame } from '../../state/store.ts'
import { goals } from '../guide.ts'
import { call, goTo, sim, stepSim } from '../sim.ts'
import { giveBirth } from './floaters.ts'
import { show, startFall } from './events.ts'
import { startHunt } from './hunters.ts'
import { onNet, trap } from './nets.ts'
import { dayParts } from './world.ts'

const dt = 1 / 30
/** Runs the sky. The aircraft is held where `at` says, or left alone far above. */
function run(seconds: number, each?: (t: number) => void, at?: () => Vector3) {
  for (let t = 0; t < seconds; t += dt) {
    if (at) { sim.craft.pos.copy(at()); sim.craft.vel.set(0, 0, -150); sim.craft.quat.identity() }
    stepSim(dt)
    each?.(t)
  }
}
const found = () => useGame.getState().found
const sound = () => { for (const v of [...sim.drifters, ...sim.hunters, ...sim.giants, ...sim.floaters, ...sim.lamps, ...sim.veils, ...sim.nets].map((x) => x.pos)) expect(Number.isFinite(v.x + v.y + v.z)).toBe(true) }

const homes = sim.giants.map((g) => g.pos.clone())
beforeEach(() => {
  sim.giants.forEach((o, i) => { if (!o.absent) { o.pos.copy(homes[i]); if (i < 4) o.orbit = 0 } })
  useGame.getState().set({ screen: 'fly', found: [], sandbox: true, assist: true, goal: goals.findIndex(g => g.id === 'free') })
  const g = sim.giants[0]
  g.awake = true; g.roll = 0; g.eye = 1
  sim.fall.next = 1e9; sim.storm.next = 1e9; sim.storm.left = 0; sim.timers.spin = 1e9
})

test('the day has a dawn, a dusk and a night', () => {
  expect(dayParts(0.04).dawn).toBe(1)
  expect(dayParts(0.99).dawn).toBeGreaterThan(0)
  expect(dayParts(0.47).dusk).toBe(1)
  expect(dayParts(0.25).night).toBe(0)
  expect(dayParts(0.75).night).toBe(1)
})

test('hunts play out by themselves: the flock warns, the herd closes up, and most tries fail', () => {
  const g = sim.giants[0], ends: string[] = []
  sim.tod = 0.2
  const watch = () => g.pos.clone().add(new Vector3(0, 3200, 0))
  let rang = 0, feared = 0, order = true
  for (let k = 0; k < 14; k++) {
    sim.tod = 0.2
    for (const o of sim.giants) { o.fear = 0; o.burst = 0 }
    sim.drifters.forEach((d, i) => { if (i < 16) { d.alive = true; if (d.act === 'caught' || d.pos.y < -5000) { d.act = 'home'; d.pos.copy(g.pos).add(new Vector3(900, 600, 400)) } } })
    expect(startHunt(0)).toBe(true)
    let was = sim.hunt.mode
    run(170, () => {
      if (sim.hunt.mode !== was) { was = sim.hunt.mode; if (was === 'carry' || was === 'leave') ends.push(was) }
      if (g.fear > 0.5) { feared++; if (g.burst < 0.3 && sim.hunt.mode === 'stalk') order = false }
      if (g.doing === 'guard') rang++
    }, watch)
  }
  console.log('hunts', ends.join(' '), 'found', found().join(' '))
  expect(ends.length).toBeGreaterThanOrEqual(12)
  const caught = ends.filter((x) => x === 'carry').length
  expect(caught).toBeGreaterThan(0)
  expect(caught).toBeLessThan(ends.length / 2)
  expect(feared).toBeGreaterThan(100); expect(rang).toBeGreaterThan(100); expect(order).toBe(true)
  sound()
}, 60000)

test('flying into a hunt breaks it up, and the Drifters remember', () => {
  const g = sim.giants[0]
  sim.tod = 0.2
  startHunt(0)
  run(200, undefined, () => (sim.hunt.mode === 'strike' ? sim.hunters[1].pos.clone().add(new Vector3(60, 60, 60)) : g.pos.clone().add(new Vector3(0, 3000, 0))))
  expect(found()).toContain('hunter.spoil')
  expect(Math.max(...sim.drifters.map((d) => d.friend))).toBe(1)
})

test('Drifters keep themselves busy by day and sleep at night', () => {
  const g = sim.giants[0]
  for (const d of sim.drifters) if (d.alive) { d.act = 'home'; d.until = 0; d.pos.copy(g.pos).add(new Vector3(800, 600, d.phase * 40)) }
  // Earlier tests leave the herd anywhere, and there has to be a Floater to steal from.
  sim.floaters[0].pos.copy(g.pos).add(new Vector3(2600, 300, 0))
  const acts = new Set<string>()
  sim.hunt.mode = 'rest'; sim.hunt.since = -1e9
  sim.timers.lost = 0
  run(150, () => { sim.tod = 0.2; for (const d of sim.drifters) if (d.alive) acts.add(d.act) }, () => g.pos.clone().add(new Vector3(0, 2600, 0)))
  console.log([...acts].join(' '))
  for (const a of ['tag', 'steal', 'surf', 'home']) expect(acts).toContain(a)
  run(60, () => { sim.tod = 0.7 }, () => g.pos.clone().add(new Vector3(0, 2600, 0)))
  const alive = sim.drifters.filter((d) => d.alive && d.act !== 'lost' && d.act !== 'caught')
  expect(alive.filter((d) => d.act === 'sleep').length).toBeGreaterThan(alive.length * 0.8)
  expect(g.settle).toBeGreaterThan(0.9)
})

test('a lost Drifter can be led home', () => {
  const g = sim.giants[0], d = sim.drifters[0]
  sim.tod = 0.2
  d.alive = true; d.home = 0; d.act = 'lost'; d.until = 1e9; d.bored = 0; d.pos.copy(g.pos).add(new Vector3(5000, 200, 0))
  const me = d.pos.clone()
  run(90, () => { sim.tod = 0.2; if (d.pos.distanceTo(me) < 600) me.lerp(g.pos, dt * 0.05) }, () => me)
  expect(found()).toContain('drifter.home')
})

test('a Floater opens at dawn and lets the young out', () => {
  const f = sim.floaters[0]
  for (const d of sim.drifters.slice(12)) { d.alive = false; d.pos.y = -30000 }
  const before = sim.drifters.filter((d) => d.alive).length
  const { young, bornToday } = useGame.getState().journey
  giveBirth(f, 5)
  run(36, undefined, () => f.pos.clone().add(new Vector3(0, 1800, 0)))
  expect(sim.drifters.filter((d) => d.alive).length).toBe(before + 5)
  expect(useGame.getState().journey).toMatchObject({ young: young + 5, bornToday: bornToday + 5 })
  expect(found()).toContain('floater.birth')
})

test('tentacles feel for a slow visitor', () => {
  const f = sim.floaters[2]
  run(8, () => { sim.tod = 0.15 }, () => f.pos.clone().add(new Vector3(f.r * 0.6, -f.r * 1.3, 0)))
  expect(f.pull).toBeGreaterThan(0.8)
  expect(found()).toContain('floater.reach')
  expect(found()).toContain('tender.escort')
})

test('Lamps give back the rhythm you flash, and go dark when something rises', () => {
  goTo('storm')
  const me = new Vector3(0, -6000, 0)
  run(3, undefined, () => me)
  sim.lamps.forEach((l, i) => l.pos.set(300 + i * 500, -6200, -800))
  let lit = 0
  run(9, (t) => { if (Math.abs(t - 1) < dt / 2 || Math.abs(t - 1.6) < dt / 2) call(); lit = Math.max(lit, sim.lamps[0].lit) }, () => me)
  expect(lit).toBeGreaterThan(2)
  expect(found()).toContain('lamp.talk')
  sim.below.risen = 1
  run(6, undefined, () => me)
  expect(sim.lamps[0].glow).toBeLessThan(0.2)
  expect(found()).toContain('lamp.dark')
})

test('nets hang in the canyons, hold a Drifter, and tear', () => {
  show('nets')
  const n = sim.nets.find((x) => x.pos.y > -20000)!
  expect(n).toBeTruthy()
  if (n.captive < 0) trap(n)
  const c = sim.drifters[n.captive]
  const at = new Vector3()
  let z = 200
  run(4, () => { z -= 100 * dt }, () => onNet(n, 20, -20, at).add(new Vector3(Math.sin(n.yaw) * z, 0, Math.cos(n.yaw) * z)))
  expect(found().some((x) => x === 'weaver.tear' || x === 'weaver.gap')).toBe(true)
  run(1, undefined, () => c.pos.clone().add(new Vector3(0, 30, 0)))
  expect(found()).toContain('weaver.free')
  expect(c.act).not.toBe('stuck')
})

test('Veils ripple, line up and roll up at night', () => {
  show('corridor')
  const v = sim.veils[0]
  run(2, undefined, () => v.pos.clone().add(new Vector3(Math.sin(v.yaw) * 20, 0, Math.cos(v.yaw) * 20)))
  expect(found()).toContain('veil.ripple'); expect(found()).toContain('veil.corridor')
  run(30, () => { sim.tod = 0.7 }, () => v.pos.clone().add(new Vector3(0, 700, 0)))
  expect(v.furl).toBeGreaterThan(0.9)
})

test('the old one falls through every layer and comes apart into light', () => {
  startFall()
  const e = sim.giants[sim.giants.length - 1]
  let mourned = 0
  run(620, () => { sim.tod = 0.3; if (sim.giants.some((g) => g.doing === 'mourn')) mourned++ }, () => e.absent ? new Vector3(0, -6000, 0) : e.pos.clone().add(new Vector3(1500, 600, 1500)))
  console.log(found().join(' '))
  expect(sim.fall.on).toBe(false)
  expect(sim.light.drops.filter(d => d.band < 0).length).toBeGreaterThanOrEqual(24)
  expect(mourned).toBeGreaterThan(600)
  for (const id of ['giant.fall', 'giant.mourn', 'lamp.feast', 'giant.motes']) expect(found()).toContain(id)
  sound()
}, 60000)

test('two whole days pass with nobody there and everything stays in the sky', () => {
  goTo('herd')
  for (const id of ['gather', 'song', 'storm', 'dome', 'city'] as const) { show(id); run(20) }
  run(2400, undefined, () => sim.giants[1].pos.clone().add(new Vector3(2000, 1500, 0)))
  sound()
  for (const g of sim.giants) if (!g.absent) { expect(g.pos.y).toBeGreaterThan(-1500); expect(g.pos.y).toBeLessThan(5000) }
  for (const f of sim.floaters) { expect(f.pos.y).toBeGreaterThan(-600); expect(f.pos.y).toBeLessThan(4000) }
  console.log(sim.drifters.filter((d) => d.alive).length, 'Drifters', found().length, 'pages')
  expect(sim.drifters.filter((d) => d.alive).length).toBeGreaterThan(6)
}, 120000)
