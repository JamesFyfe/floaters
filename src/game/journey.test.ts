import { beforeEach, expect, test, vi } from 'vitest'
import { journeyTuning as J } from '../config/tuning.ts'
import { useGame } from '../state/store.ts'
import { goals } from './guide.ts'
import { canGift, canRest, currentGoal, endNight, goalPlace, newJourney, rest, summary, wake } from './journey.ts'
import { show } from './life/events.ts'
import { present } from './life/giants.ts'
import { gain } from './light.ts'
import { call, canLand, goTo, leadGiant, padSpot, sim, stepSim } from './sim.ts'
import { canyonOpen } from './sky.ts'

const state = useGame.getState
const goal = (id: string) => goals.findIndex(g => g.id === id)
function dawn() { endNight(); expect(state().screen).toBe('dawn'); wake() }
function fade() { for (let i = 0; i < 12; i++) stepSim(0.1) }
function park(giant = leadGiant()) {
  sim.dock = { giant, t: 1, from: sim.craft.pos.clone(), fromQuat: sim.craft.quat.clone() }
}
function give(n: number) {
  sim.craft.pos.copy(sim.ember.pos)
  gain(n, sim.craft.pos, 'drop')
  sim.speed = J.giftSpeed + 1
  expect(canGift()).toBe(false)
  sim.speed = J.giftSpeed - 1
  expect(canGift()).toBe(true)
  call()
  expect(sim.light.carried).toBe(0)
}

beforeEach(() => {
  newJourney()
  state().set({ goal: goal('journey'), sandbox: false })
})

test('rest moves the herd together, costs light once and wakes on the same back', () => {
  park()
  const f = sim.floaters[0].pos.clone(), d = sim.drifters[0].pos.clone(), stage = sim.stage.clone()
  expect(canRest()).toBe(false)
  sim.tod = J.dusk
  expect(canRest()).toBe(true)
  call()
  expect(sim.resting).toBeGreaterThan(0)
  fade()
  expect(state().screen).toBe('dawn')
  expect(summary.day).toBe(2)
  expect(state().journey.giants.Oona.light).toBe(J.start.Oona - J.nightCost)
  expect(state().journey.giants.Tull.faltering).toBe(true)
  const offset = sim.stage.clone().sub(stage)
  expect(sim.floaters[0].pos.distanceTo(f.add(offset))).toBeLessThan(0.01)
  expect(sim.drifters[0].pos.distanceTo(d.add(offset))).toBeLessThan(0.01)
  expect(sim.craft.pos.equals(padSpot(sim.giants[0]))).toBe(true)
  const t = sim.time
  fade()
  expect(sim.time).toBe(t)
  wake()
  expect(state().screen).toBe('fly')
  rest()
  expect(sim.resting).toBe(0)
})

test('two short nights leave a Giant behind, never the last one', () => {
  dawn()
  park(sim.giants[2])
  dawn()
  expect(sim.giants[2].absent).toBe(true)
  expect(sim.dock?.giant.absent).toBe(false)
  expect(summary.giants.find(g => g.name === 'Tull')?.fate).toBe('left')
  dawn()
  dawn()
  expect(Object.values(state().journey.giants).filter(g => !g.left)).toHaveLength(1)
  expect(sim.drifters.every(d => !d.alive || !sim.giants[d.home].absent)).toBe(true)
})

test('only the running clock crosses night, and the opening can wait', () => {
  state().set({ goal: goal('gather') })
  sim.tod = J.dusk - 0.00001
  fade()
  expect(sim.tod).toBe(J.dusk)
  park()
  expect(canRest()).toBe(false)
  state().set({ goal: goal('journey') })
  show('song')
  goTo('herd')
  sim.tod = J.night + 0.001
  fade()
  expect(state().journey.day).toBe(1)
  gain(25, sim.craft.pos, 'drop')
  sim.tod = J.night - 0.00001
  fade()
  expect(state().screen).toBe('dawn')
  expect(sim.dock).toBeNull()
  expect(sim.craft.pos.distanceTo(leadGiant().pos)).toBeLessThan(3000)
  expect(sim.light.carried).toBe(25)
})

test('the pack hunts once at dusk from day two and a catch stays lost', () => {
  sim.tod = 0.45
  stepSim(0.1)
  expect(sim.hunt.mode).toBe('rest')
  dawn()
  sim.tod = 0.45
  stepSim(0.1)
  expect(sim.hunt.mode).toBe('climb')
  sim.hunt.mode = 'rest'
  sim.drifters[0].act = 'caught'
  stepSim(0.1)
  expect(sim.hunt.mode).toBe('rest')
  expect(state().journey.young).toBe(J.young - 1)
  dawn()
  expect(summary.lost).toBe(1)
  expect(sim.drifters[0].alive).toBe(false)
})

test('a gift changes the pack, and Ember joins at dawn', () => {
  dawn()
  dawn()
  const e = sim.ember
  expect(e.still && !e.absent).toBe(true)
  expect(present(e)).toBe(false)
  expect(canyonOpen(e.pos.x, e.pos.y, e.pos.z)).toBe(true)
  sim.nearest.giant = e
  sim.craft.pos.copy(padSpot(e))
  expect(canLand()).toBe(false)
  sim.hunt.mode = 'chase'
  give(50)
  expect(sim.hunt.mode).toBe('leave')
  sim.hunt.timer = 50
  gain(40, sim.craft.pos, 'drop')
  stepSim(0.05)
  expect(sim.hunt.mode).toBe('rest')
  expect(goalPlace()?.equals(e.pos)).toBe(true)
  call()
  expect(state().journey.changing.given).toBe(90)
  dawn()
  expect(summary.ember).toBe('joined')
  expect(present(e)).toBe(true)
  expect(state().journey.giants.Ember.light).toBe(50)
  sim.tod = 0.45
  stepSim(0.1)
  expect(sim.hunt.mode).toBe('rest')
})

test('the den is marked by day four, then goes quiet if the light goes out', () => {
  dawn(); dawn(); dawn()
  expect(goalPlace()?.equals(sim.hunt.den)).toBe(true)
  give(15)
  dawn(); dawn()
  expect(summary.ember).toBe('gone')
  expect(sim.ember.absent).toBe(true)
  expect(sim.hunt.mode).toBe('mourn')
  expect(currentGoal().id).toBe('spot')
  state().set({ goal: goal('free') })
  stepSim(0.1)
  expect(state().screen).toBe('end')
  expect(summary.story).toContain(leadGiant().name)
  wake()
  sim.tod = J.night - 0.00001
  fade()
  expect(state().screen).toBe('fly')
  expect(state().journey.done).toBe(true)
})

test('sandbox nights are free and starting over keeps only settings', () => {
  state().set({ sandbox: true, fitted: { hull: 2 }, found: ['hunter.help'], photos: [{ id: 1, src: '', caption: 'Hunter' }], trust: { Oona: 1 }, friends: 1 })
  dawn(); dawn(); dawn()
  expect(state().journey.giants.Oona.light).toBe(J.start.Oona)
  expect(sim.giants.slice(0, 4).every(g => !g.absent)).toBe(true)
  park()
  sim.time = 99
  sim.fall.on = true
  sim.craft.hull = 0
  newJourney()
  expect(state().sandbox).toBe(true)
  expect(state()).toMatchObject({ found: [], photos: [], trust: {}, friends: 0, goal: 0 })
  expect(state().journey.day).toBe(1)
  expect(state().fitted).toEqual({})
  expect(sim.time).toBe(0)
  expect(sim.dock).toBeNull()
  expect(sim.craft.hull).toBe(1)
  expect(sim.fall.on).toBe(false)
  expect(sim.giants[0]).toMatchObject({ awake: false, roll: Math.PI })
  expect(sim.ember.absent).toBe(true)
})

test('a saved journey loads at its stage with the travelling herd, Ember and the living young', async () => {
  let saved = ''
  vi.stubGlobal('localStorage', { setItem: (_: string, s: string) => { saved = s }, getItem: () => saved })
  try {
    dawn(); dawn()
    give(60); give(30)
    dawn()
    state().set({ journey: { ...state().journey, young: 12 } })
    vi.resetModules()
    const { sim: loaded } = await import('./sim.ts')
    expect(loaded.stage.equals(sim.stage)).toBe(true)
    expect(loaded.giants[2].absent).toBe(true)
    expect(loaded.ember).toMatchObject({ still: false, absent: false })
    expect(loaded.drifters.filter(d => d.alive)).toHaveLength(12)
    expect(loaded.giants.at(-1)?.name).toBe('Asha')
  } finally { vi.unstubAllGlobals() }
})
