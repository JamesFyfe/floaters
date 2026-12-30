import { Quaternion, Vector3 } from 'three'
import { beforeEach, expect, test, vi } from 'vitest'
import { hunterTuning as H, lightTuning as L, spotTuning } from '../config/tuning.ts'
import { firstDay, migrate, useGame } from '../state/store.ts'
import { makeCraft } from './flight.ts'
import { goals } from './guide.ts'
import { currentGoal, fitUpgrade, newJourney } from './journey.ts'
import { stepDeep } from './life/deep.ts'
import { born, stepDrifters } from './life/drifters.ts'
import { stepEvents, startFall } from './life/events.ts'
import { stepNets, trap } from './life/nets.ts'
import { stepVeils } from './life/veils.ts'
import { dayParts } from './life/world.ts'
import { stepHunters } from './life/hunters.ts'
import { capacity, gain, glowOf, maxDrops, nearestString, spill, stepLight } from './light.ts'
import { call, sim, stepSim } from './sim.ts'
import { canyonOpen } from './sky.ts'
import { upgrades } from './upgrades.ts'

const state = useGame.getState
const goal = (id: string) => goals.findIndex(g => g.id === id)
function park() {
  sim.dock = { giant: sim.giants[0], t: 1, from: new Vector3(), fromQuat: new Quaternion() }
}

beforeEach(() => {
  newJourney()
  useGame.setState({ screen: 'fly', goal: goal('gather'), sandbox: false, found: [] })
  sim.veils[0].furl = 1
  sim.dock = null
  sim.dying = 0
  sim.craft = makeCraft()
  sim.craft.pos.set(0, -3000, 0)
  sim.time = 100
  sim.speed = 150
  Object.assign(sim.hunt, { mode: 'rest', timer: 10, since: 0, faced: 0, safeUntil: 0, stole: false, hidden: 0, sprint: 0 })
  sim.hunters.forEach((h, i) => {
    h.pos.copy(sim.craft.pos).x += 800 + i * 200
    h.vel.setScalar(0)
    h.carry = 0
  })
})

test('a line is open air, stable across cell crossings, and only renews with the day', () => {
  const { pos } = sim.craft
  const first = nearestString(pos)!.clone()
  const line = sim.light.drops.filter(d => d.pos.y === first.y)
  expect(line.length).toBeGreaterThanOrEqual(5)
  expect(line.length).toBeLessThanOrEqual(8)
  expect(line[0].pos.distanceTo(line[1].pos)).toBeCloseTo(90)
  for (const { pos: p } of sim.light.drops) expect(canyonOpen(p.x, p.y, p.z)).toBe(true)
  pos.copy(first).y += 44
  stepLight(0.1)
  expect(currentGoal().id).toBe('bring')
  expect(sim.light.carried).toBe(line[0].value)
  nearestString(new Vector3(40000, 0, 0))
  stepLight(0.1)
  expect(sim.light.drops.find(d => d.pos.equals(first))?.taken).toBe(true)
  expect(sim.light.carried).toBe(line[0].value)
  useGame.setState({ journey: { ...state().journey, day: 2 } })
  expect(nearestString(pos)!.equals(first)).toBe(false)
  expect(sim.light.drops.every(d => !d.taken)).toBe(true)
})

test('capacity, glow, minimum spill, sandbox and losing the aircraft', () => {
  const p = sim.craft.pos
  expect(gain(100, p, 'drop')).toBe(60)
  expect(glowOf()).toBe(1)
  expect(spill(0.35, p)).toBe(21)
  expect(spill(0.01, p)).toBe(5)
  useGame.setState({ sandbox: true, fitted: { lantern: 2 } })
  expect(capacity()).toBe(130)
  gain(120, p, 'drop')
  expect(glowOf()).toBe(1.5)
  expect(spill(1, p)).toBe(0)
  useGame.setState({ sandbox: false })
  sim.craft.pos.y = -9000
  sim.craft.hull = 0.0001
  stepSim(0.05)
  expect(sim.light.carried).toBe(0)
  expect(currentGoal().id).toBe('gather')
})

test('only a settled aircraft gives, and the surplus goes on to another Giant', () => {
  useGame.setState({ fitted: { lantern: 1 } })
  gain(90, sim.craft.pos, 'drop')
  park()
  sim.dock!.t = 0.99
  stepLight(1)
  expect(sim.light.carried).toBe(90)
  sim.dock!.t = 1
  stepLight(1)
  expect(state().journey.giants.Oona.light).toBe(65)
  stepLight(1)
  expect(state().journey.giants.Oona.light).toBe(100)
  expect(sim.light.carried).toBe(20)
  expect(state().journey.broughtToday).toBe(70)
  expect(currentGoal().id).toBe('journey')
})

test('only the host pays for fitting, with no overdraft', () => {
  const lantern = upgrades.find(u => u.id === 'lantern')!
  expect(fitUpgrade(lantern)).toBe(false)
  park()
  sim.dock!.giant = sim.giants[1]
  expect(fitUpgrade(lantern)).toBe(true)
  expect(capacity()).toBe(90)
  expect(state().journey.giants.Brim.light).toBe(10)
  expect(state().journey.giants.Oona.light).toBe(30)
  expect(fitUpgrade(lantern)).toBe(false)
})

test('old saves keep their field notes, upgrades, settings and opening progress', () => {
  const old = { found: ['giant.song'], fitted: { hull: 2 }, invert: true }
  for (let i = 0; i <= 9; i++) {
    expect(migrate({ ...old, goal: i })).toEqual({ ...old, goal: Math.min(i, goal('gather')), journey: firstDay() })
  }
  expect(migrate({ goal: goal('free'), journey: firstDay() }).goal).toBe(goal('journey'))
})

test('opening protection, ordinary trail and the raised pursuit ceiling', () => {
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('rest')
  gain(7, sim.craft.pos, 'drop')
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('trail')
  sim.hunt.timer = 6
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('trail')
  gain(1, sim.craft.pos, 'drop')
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('chase')
  gain(52, sim.craft.pos, 'drop')
  sim.craft.pos.y = 1790
  sim.hunters[0].pos.copy(sim.craft.pos).x += 500
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('chase')
  sim.craft.pos.y = 1810
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('leave')
})

test('one hit takes light, then they leave and return after 35 seconds', () => {
  gain(60, sim.craft.pos, 'drop')
  sim.hunt.mode = 'chase'
  sim.hunters[0].pos.copy(sim.craft.pos)
  stepHunters(0.01)
  expect(sim.light.carried).toBe(39)
  expect(sim.hunters[0].carry).toBe(1)
  expect(sim.hunt.mode).toBe('carry')
  sim.time += 34
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('carry')
  sim.time += 1
  stepHunters(0.1)
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe('trail')
})

test.each(['distance', 'speed', 'gaze', 'cloud', 'veil', 'tenders'])('escape by %s', way => {
  const p = sim.craft.pos
  gain(60, p, 'drop')
  sim.hunt.mode = 'chase'
  if (way === 'distance') p.x += 8000
  if (way === 'speed') { sim.speed = 300; sim.hunt.sprint = H.sprint - 0.05 }
  if (way === 'gaze') { sim.hunters[0].pos.copy(p).z -= 700; sim.hunt.faced = 1.79 }
  if (way === 'cloud') {
    p.set(spotTuning.x + spotTuning.crest, 0, spotTuning.z)
    sim.hunters[0].pos.copy(p).x += 700
    sim.hunt.hidden = H.hide
    stepHunters(0.1)
    expect(sim.hunt.mode).toBe('chase')
    sim.hunt.hidden = H.hide + H.extraHide - 0.05
  }
  if (way === 'veil') {
    const v = sim.veils[0]
    v.furl = 0
    v.pos.copy(p)
    v.yaw = 0
    v.pos.z += 210
  }
  if (way === 'tenders') sim.floaters[0].pos.copy(p)
  stepHunters(0.1)
  expect(sim.hunt.mode).toBe(way === 'gaze' ? 'lead' : 'leave')
  expect(sim.hunt.safeUntil - sim.time).toBe(way === 'gaze' ? 40 : 35)
  expect(sim.light.carried).toBe(60)
})

test('Motes keep fractions across passes, save whole units once a second and stop at twelve', () => {
  sim.craft.pos.y = 500
  sim.rising = 25
  let saves = 0
  vi.stubGlobal('localStorage', { setItem: () => saves++ })
  for (let i = 0; i < 30; i++) stepLight(1 / 60)
  sim.rising = 0
  stepLight(3)
  expect(saves).toBe(0)
  sim.rising = 25
  for (let i = 0; i < 150; i++) stepLight(1 / 60)
  vi.unstubAllGlobals()
  expect(saves).toBe(3)
  expect(state().journey.carried).toBe(3)
  expect(sim.light.source).toBe('motes')
  stepLight(20)
  stepLight(1)
  expect(sim.light.carried).toBe(12)
})

test('a wrong rhythm starts another conversation, a matching reply earns a burst and a wait', () => {
  sim.craft.pos.y = -5500
  sim.lamps[0].pos.copy(sim.craft.pos)
  function flash(...gaps: number[]) {
    call()
    for (const gap of gaps) { sim.time += gap; call() }
    sim.time += 1.8
    stepDeep(0.01)
  }
  function listen() {
    sim.time = sim.beam.from + sim.beam.replay.at(-1)! + 1.1
    stepDeep(0.01)
  }
  flash(0.5)
  expect(sim.beam.replay).toEqual([0, 0.5, 1])
  listen()
  expect(state().found).toContain('lamp.talk')
  flash(0.5)
  expect(sim.light.carried).toBe(0)
  listen()
  flash(0.5, 0.75)
  expect(sim.light.carried).toBe(0)
  expect(sim.beam.replay).toEqual([0, 0.5, 1.25, 1.875])
  listen()
  flash(0.35, 0.95, 0.6)
  expect(sim.light.carried).toBe(12)
  expect(sim.light.source).toBe('lamps')
  expect(sim.lamps.every(l => l.lit > 2)).toBe(true)
  const won = sim.time
  sim.time = won + 87
  flash()
  expect(sim.beam.replay).toHaveLength(0)
  sim.time = won + 90
  flash()
  expect(sim.beam.replay).toHaveLength(2)
})

test('only woven gaps give light, once per net each day, and a rescue is separate', () => {
  const n = sim.nets[0], p = sim.craft.pos
  p.y = 0
  n.pos.copy(p)
  n.gaps = [{ x: 100, y: 0, r: 30 }]
  n.side = 1
  p.z = -1
  stepNets(0)
  expect(n.tears).toHaveLength(1)
  p.z = 1
  stepNets(0)
  expect(sim.light.carried).toBe(0)
  p.x = 100
  for (const z of [-1, 1]) { p.z = z; stepNets(0) }
  expect(sim.light.carried).toBe(10)
  expect(sim.light.source).toBe('net')
  useGame.setState({ journey: { ...state().journey, day: 2 } })
  p.z = -1
  stepNets(0)
  expect(sim.light.carried).toBe(20)
  const young = state().journey.young
  trap(n)
  expect(state().journey.bornToday).toBe(0)
  p.copy(sim.drifters[n.captive].pos)
  n.side = 0
  stepNets(0)
  stepNets(0)
  expect(sim.light.carried).toBe(28)
  expect(sim.light.source).toBe('captive')
  expect(state().journey).toMatchObject({ young: young + 1, bornToday: 0 })
})

test('daylight ripples have separate cooldowns and stop at thirty', () => {
  const ripple = (i: number) => {
    const v = sim.veils[i]
    v.furl = 0
    v.touched = 6
    sim.craft.pos.copy(v.pos)
    stepVeils(0)
  }
  sim.day = dayParts(0.75)
  ripple(0)
  expect(sim.light.carried).toBe(0)
  sim.day = dayParts(0.25)
  ripple(0)
  ripple(1)
  sim.time += 59
  ripple(0)
  expect(sim.light.carried).toBe(8)
  sim.time++
  ripple(0)
  expect(sim.light.carried).toBe(12)
  gain(17, sim.craft.pos, 'drop')
  ripple(2)
  expect(sim.light.carried).toBe(30)
  expect(sim.light.source).toBe('veil')
})

test('the last fall leaves real lights that survive a cell crossing and cannot be taken twice', () => {
  startFall()
  const elder = sim.giants.at(-1)!
  elder.pos.set(0, -8201, 0)
  stepLight(0.01)
  stepEvents(0.01)
  stepLight(0.01)
  const scatter = sim.light.drops.filter(d => d.band < 0)
  expect(scatter.length).toBeGreaterThanOrEqual(24)
  expect(sim.light.drops.length).toBeLessThanOrEqual(maxDrops)
  for (const { pos } of scatter) expect(canyonOpen(pos.x, pos.y, pos.z)).toBe(true)
  sim.craft.pos.copy(scatter[0].pos)
  stepLight(0.01)
  expect(sim.light.source).toBe('fall')
  expect(sim.light.carried).toBe(15)
  nearestString(new Vector3(40000, 0, 0))
  stepLight(0.01)
  expect(sim.light.carried).toBe(15)
})

test('a bright craft draws Drifters farther, keeps them longer and protects them during a strike', () => {
  const d = sim.drifters[0]
  sim.day = dayParts(0.2)
  Object.assign(d, { act: 'home', bored: 0, friend: 0, until: 1000 })
  d.pos.copy(sim.craft.pos).x += 1700
  stepDrifters(0.01)
  expect(d.joined).toBe(0)
  gain(60, sim.craft.pos, 'drop')
  stepDrifters(0.01)
  expect(d.joined).toBeGreaterThan(0)
  d.joined = 80
  sim.giants[d.home].fear = 1
  Object.assign(sim.hunt, { mode: 'strike', prey: 0, lucky: true, lunges: 2 })
  sim.hunters[0].pos.copy(d.pos)
  stepDrifters(0.01)
  stepHunters(0.01)
  expect(d.joined).toBeGreaterThan(80)
  expect(d.act).toBe('join')
  spill(1, sim.craft.pos)
  stepDrifters(0.01)
  expect(d.joined).toBe(0)
})

test('births and catches count once, with no losses in sandbox or during the opening', () => {
  const young = state().journey.young
  const i = born(sim.craft.pos)
  expect(state().journey).toMatchObject({ young: young + 1, bornToday: 1 })
  const catchOne = (index: number) => {
    Object.assign(sim.drifters[index], { act: 'caught', until: sim.time + 60 })
    stepDrifters(0.1)
    stepDrifters(0.1)
  }
  catchOne(0)
  useGame.setState({ goal: goal('journey'), sandbox: true })
  catchOne(1)
  expect(state().journey.lostToday).toBe(0)
  useGame.setState({ sandbox: false })
  catchOne(i)
  expect(state().journey).toMatchObject({ young, bornToday: 1, lostToday: 1 })
})

test('each source explains itself once per journey, including across a save', () => {
  const titles = new Set<string>()
  for (const source of ['drop', 'motes', 'lamps', 'net', 'captive', 'veil', 'fall'] as const) {
    useGame.setState({ toasts: [] })
    gain(1, sim.craft.pos, source)
    useGame.setState({ journey: JSON.parse(JSON.stringify(state().journey)) })
    gain(1, sim.craft.pos, source)
    expect(state().toasts).toHaveLength(1)
    titles.add(state().toasts[0].title)
  }
  expect(titles.size).toBe(7)
  newJourney()
  useGame.setState({ goal: goal('gather') })
  gain(1, sim.craft.pos, 'drop')
  expect(state().toasts).toHaveLength(1)
})

test('the daily pickup list stays bounded during extended play', () => {
  const taken = Array.from({ length: L.maxTaken }, (_, i) => String(i))
  useGame.setState({ journey: { ...state().journey, taken } })
  sim.craft.pos.copy(nearestString(sim.craft.pos)!)
  stepLight(0.01)
  expect(state().journey.taken).toHaveLength(L.maxTaken)
  expect(state().journey.taken.at(-1)).toBe(sim.light.drops.find(d => d.taken)?.id)
})
