import { beforeEach, afterEach, expect, test, vi } from 'vitest'
import { firstDay, migrate, useGame } from '../state/store.ts'
import { endNight, goalPlace, newJourney, rest, summary, wake } from './journey.ts'
import { gain, nearestString, stepLight } from './light.ts'
import { show } from './life/events.ts'
import { free } from './life/drifters.ts'
import { call, goTo, landOrLaunch, resetWorld, sim, stepSim } from './sim.ts'
import { attitude } from './flight.ts'

const state = useGame.getState
const writes: string[] = []
function park(i = 0) {
  sim.dock = { giant: sim.giants[i], t: 1, from: sim.craft.pos.clone(), fromQuat: sim.craft.quat.clone() }
}
function day() { endNight(); wake() }
function reload() {
  state().set(migrate(JSON.parse(writes.at(-1)!)))
  resetWorld()
}
beforeEach(() => {
  newJourney()
  state().set({ sandbox: false, goal: 9 })
  writes.length = 0
  vi.stubGlobal('localStorage', { setItem: (_: string, s: string) => writes.push(s) })
})
afterEach(() => { vi.unstubAllGlobals() })

test('rest finishes the gift before deciding who can travel', () => {
  day()
  park(2)
  sim.tod = 0.6
  gain(30, sim.craft.pos, 'drop')
  stepLight(0.08)
  rest()
  for (let i = 0; i < 12; i++) stepSim(0.1)
  expect(state().journey.giants.Tull).toEqual({ light: 0, left: false, faltering: false })
  expect(summary.brought).toBe(30)
  expect(sim.light.carried).toBe(0)
})

test('invalid journey fields cannot damage other preferences', () => {
  const j = firstDay()
  for (const journey of [{ day: 3 }, { ...j, day: 7 }, { ...j, young: -1 }, { ...j, carried: 999 }, { ...j, changing: null },
    { ...j, giants: Object.fromEntries(Object.keys(j.giants).map(k => [k, { light: 0, left: true, faltering: false }])) }]) {
    const s = migrate(JSON.parse(JSON.stringify({ journey, goal: 9, volume: 0.5, fitted: { hull: 1 }, found: ['hunter.help'] })))
    expect(s).toMatchObject({ journey: firstDay(), goal: 0, volume: 0.5, fitted: { hull: 1 }, found: ['hunter.help'] })
  }
  const s = migrate(JSON.parse('{"found":42,"fitted":{"engine":8},"trust":"bad","sandbox":"yes","volume":-1}'))
  expect(s.found ?? []).toEqual([])
  expect(s.fitted ?? {}).toEqual({})
  expect(s.trust ?? {}).toEqual({})
  expect(s.sandbox).toBeUndefined()
  expect(s.volume).toBeUndefined()
})

test('pause and reload preserve the climb, clock, daily flags, then a parked host', () => {
  day()
  sim.tod = 0.46
  sim.hunt.dusk = true
  sim.timers.birth = 1
  const start = nearestString(sim.craft.pos)!.clone()
  sim.craft.pos.copy(start)
  sim.craft.quat.setFromAxisAngle(sim.wind.set(0, 1, 0), 0.8)
  gain(40, sim.craft.pos, 'drop')
  state().set({ screen: 'pause' })
  reload()
  expect(sim.tod).toBe(0.46)
  expect(sim.hunt.dusk).toBe(true)
  expect(sim.timers.birth).toBe(1)
  expect(sim.craft.pos.toArray()).toEqual(start.toArray())
  expect(attitude(sim.craft.quat).heading).toBeCloseTo(-0.8)
  expect(sim.light.carried).toBe(40)
  wake(); park(1)
  state().set({ screen: 'pause' })
  reload()
  expect(sim.dock?.giant.name).toBe('Brim')
  wake(); sim.dock = null
  sim.craft.pos.y = -90000
  state().set({ screen: 'pause' })
  reload()
  expect(sim.light.carried).toBe(0)
  expect(sim.craft.pos.distanceTo(sim.giants[0].pos)).toBeLessThan(3000)
})

test('automatic checkpoints save daily events and progress between them', () => {
  day()
  stepSim(0.1)
  expect(JSON.parse(writes.at(-1)!).journey.resume.birth).toBe(true)
  sim.tod = 0.45
  stepSim(0.1)
  expect(JSON.parse(writes.at(-1)!).journey.resume.hunted).toBe(true)
  const count = writes.length
  for (let i = 0; i < 45; i++) stepSim(0.1)
  expect(writes.length).toBeGreaterThan(count)
  const last = sim.tod
  reload()
  expect(Math.abs(sim.tod - last)).toBeLessThan(0.001)
  expect(sim.hunt.dusk).toBe(true)
  expect(sim.timers.birth).toBe(1)
})

test('title births are discarded when starting the opening', () => {
  state().set({ screen: 'title', goal: 0 })
  for (let i = 0; i < 300; i++) stepSim(0.1)
  wake()
  expect(sim.drifters.filter(free)).toHaveLength(state().journey.young)
  expect(sim.time).toBe(0)
})

test.each([false, true])('a strike immediately before rest counts exactly once, sandbox %s', sandbox => {
  day(); park()
  state().set({ sandbox })
  sim.tod = 0.6
  Object.assign(sim.hunt, { mode: 'strike', prey: 0, lucky: true, timer: 6, lunges: 1 })
  sim.hunters[0].pos.copy(sim.drifters[0].pos)
  stepSim(0.01)
  expect(state().journey.young).toBe(sandbox ? 16 : 15)
  day()
  expect(summary.lost).toBe(sandbox ? 0 : 1)
  expect(sim.drifters.filter(free)).toHaveLength(summary.young)
})

test('an empty visit points to the storm even after leaving the den', () => {
  day(); day(); day()
  sim.craft.pos.copy(sim.ember.pos)
  stepSim(0.01)
  sim.craft.pos.x += 700
  expect(goalPlace()!.y).toBeLessThan(-4000)
  gain(30, sim.craft.pos, 'drop')
  expect(goalPlace()?.equals(sim.ember.pos)).toBe(true)
})

test('a spent neighbourhood has a cached marker outside it', () => {
  const p = sim.craft.pos
  nearestString(p)
  const ids = sim.light.drops.filter(d => d.band === 1).map(d => d.id)
  state().set({ journey: { ...state().journey, taken: ids } })
  sim.light.day = 0
  const marker = nearestString(p)
  expect(marker).not.toBeNull()
  expect(nearestString(p)).toBe(marker)
  expect(sim.light.drops.some(d => d.pos === marker)).toBe(false)
})

test('Ember left behind is absent from both arrival lines', () => {
  day(); day()
  for (const n of [60, 30]) {
    sim.craft.pos.copy(sim.ember.pos)
    sim.speed = 100
    gain(n, sim.craft.pos, 'drop')
    call()
  }
  day()
  const j = state().journey
  state().set({ journey: { ...j, giants: { ...j.giants, Sorrel: { ...j.giants.Sorrel, light: 60 }, Ember: { ...j.giants.Ember, light: 0 } } } })
  day(); day()
  expect(state().journey.giants.Ember.left).toBe(true)
  expect(summary.ember).not.toBe('joined')
  state().set({ goal: 12 })
  stepSim(0.1)
  expect(summary.ember).not.toBe('joined')
})

test('giving coalesces writes and flushes on completion, launch and settings changes', () => {
  park()
  state().set({ fitted: { lantern: 1 } })
  gain(90, sim.craft.pos, 'drop')
  writes.length = 0
  for (let i = 0; i < 120; i++) stepSim(1 / 60)
  expect(writes.length).toBeLessThanOrEqual(4)
  expect(JSON.parse(writes.at(-1)!).journey.carried).toBe(20)
  const count = writes.length
  landOrLaunch()
  expect(writes.length).toBeGreaterThan(count)
  state().set({ volume: 0.27 })
  expect(JSON.parse(writes.at(-1)!).volume).toBe(0.27)
})

test('menu jumps cost cargo outside sandbox and the staged fall leaves no drops', () => {
  gain(30, sim.craft.pos, 'drop')
  goTo('herd')
  expect(sim.light.carried).toBe(0)
  gain(30, sim.craft.pos, 'drop')
  show('fall')
  expect(sim.light.carried).toBe(0)
  stepLight(0.1)
  sim.fall.on = false
  sim.giants.at(-1)!.absent = true
  stepLight(0.1)
  expect(sim.light.drops.some(d => d.band < 0)).toBe(false)
  state().set({ sandbox: true })
  gain(30, sim.craft.pos, 'drop')
  show('song')
  expect(sim.light.carried).toBe(30)
})
