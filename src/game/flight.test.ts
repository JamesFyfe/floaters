import { Vector3 } from 'three'
import { expect, test } from 'vitest'
import { flightTuning as T } from '../config/tuning.ts'
import { attitude, idleControls, makeCraft, stepFlight, type Controls } from './flight.ts'

const still = new Vector3()
function fly(seconds: number, u: Partial<Controls> = {}, c = makeCraft(), each?: () => void) {
  const controls = { ...idleControls(), ...u }
  for (let i = 0; i < seconds / T.step; i++) {
    stepFlight(c, controls, still, T.step)
    each?.()
  }
  return c
}

test('hands off, it cruises level for a minute', () => {
  const c = fly(60)
  expect(Math.abs(c.pos.y)).toBeLessThan(120)
  expect(c.vel.length()).toBeGreaterThan(135)
  expect(c.vel.length()).toBeLessThan(170)
  expect(c.heat).toBeLessThan(0.5)
})

test('a folded dive is far faster than a spread one', () => {
  const dive = (fold: boolean) => {
    const c = makeCraft()
    c.pos.y = 5000
    fly(1.3, { pitch: -1, fold }, c)
    return fly(12, { fold }, c).vel.length()
  }
  expect(dive(true)).toBeGreaterThan(330)
  expect(dive(false)).toBeLessThan(290)
})

test('dive speed turns back into height', () => {
  const c = makeCraft()
  c.pos.y = 5000
  fly(1.3, { pitch: -1, fold: true }, c)
  fly(10, { fold: true }, c)
  const bottom = c.pos.y
  fly(2.4, { pitch: 1 }, c)
  let top = c.pos.y
  fly(12, {}, c, () => (top = Math.max(top, c.pos.y)))
  expect(top - bottom).toBeGreaterThan(900)
})

test('banking turns, and letting go levels the wings', () => {
  const c = fly(6, { roll: 1 })
  expect(Math.abs(attitude(c.quat).heading)).toBeGreaterThan(1)
  expect(attitude(c.quat).bank).toBeGreaterThan(0.8)
  fly(3, {}, c)
  expect(Math.abs(attitude(c.quat).bank)).toBeLessThan(0.08)
})

test('boosting overheats the engine, which then recovers', () => {
  const c = makeCraft()
  c.pos.y = -5000
  fly(9, { boost: true }, c)
  expect(c.overheated).toBe(true)
  c.pos.y = 4000
  fly(12, {}, c)
  expect(c.overheated).toBe(false)
})

/** Turns gone through about one of the aircraft's own axes, and the least speed on the way. */
function tumble(axis: 'x' | 'z', seconds: number, u: Partial<Controls>) {
  const c = makeCraft()
  let turned = 0, slowest = 1e9
  fly(seconds, { assist: false, ...u }, c, () => { turned += c.rates[axis] * T.step; slowest = Math.min(slowest, c.vel.length()) })
  return { c, turns: Math.abs(turned) / (Math.PI * 2), slowest }
}
test('free flight: holding the stick over barrel rolls without losing much height', () => {
  const { c, turns } = tumble('z', 4, { roll: 1 })
  expect(turns).toBeGreaterThan(1.6)
  expect(Math.abs(c.pos.y)).toBeLessThan(150)
})
test('free flight: pulling back loops from cruising speed, both ways', () => {
  for (const pitch of [1, -1]) {
    const { turns, slowest } = tumble('x', 6.5, { pitch })
    expect(turns).toBeGreaterThan(1)
    expect(slowest).toBeGreaterThan(75)
  }
})
test('free flight: it comes back level when let go, even from upside down', () => {
  const { c } = tumble('z', 1, { roll: 1 })
  expect(attitude(c.quat).bank).not.toBeCloseTo(0, 0)
  fly(12, { assist: false }, c)
  expect(Math.abs(attitude(c.quat).bank)).toBeLessThan(0.15)
})
test('yaw turns the nose left and right in both kinds of flight', () => {
  for (const assist of [true, false]) {
    expect(attitude(fly(2, { yaw: 1, assist }).quat).heading).toBeGreaterThan(0.7)
    expect(attitude(fly(2, { yaw: -1, assist }).quat).heading).toBeLessThan(-0.7)
  }
})
