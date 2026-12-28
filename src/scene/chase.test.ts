import { Quaternion, Vector3 } from 'three'
import { expect, test } from 'vitest'
import { flightTuning as T } from '../config/tuning.ts'
import { attitude, idleControls, makeCraft, stepFlight, type Controls } from '../game/flight.ts'
import { followFree } from './chase.ts'

const still = new Vector3(), dt = 1 / 60
const turned = (bank: number) => new Quaternion().setFromAxisAngle(new Vector3(0, 0, -1), bank)
/** Where the view settles behind an aircraft held at a bank, in degrees. */
function settle(degrees: number) {
  const view = new Quaternion(), roll = { speed: 0 }, craft = turned((degrees * Math.PI) / 180)
  for (let i = 0; i < 180; i++) followFree(view, craft, dt, roll)
  return (attitude(view).bank * 180) / Math.PI
}
test('the view stays flat in a gentle bank, then rolls with the aircraft', () => {
  expect(Math.abs(settle(12))).toBeLessThan(1)
  expect(settle(50)).toBeGreaterThan(8)
  expect(settle(50)).toBeLessThan(45)
  for (const bank of [95, 130, -100]) expect(settle(bank)).toBeCloseTo(bank, 0)
  expect(Math.abs(settle(179))).toBeGreaterThan(175)
})

/** Flies with the view behind, and gives the widest angles seen between the two and the sharpest turn of the view in one frame. */
function film(u: Partial<Controls>, seconds: number) {
  const craft = makeCraft(), view = new Quaternion(), was = new Quaternion(), roll = { speed: 0 }, controls = { ...idleControls(), assist: false, ...u }
  let apart = 0, jump = 0, jerk = 0, last = 0, lowest = 1
  for (let i = 0; i < seconds / dt; i++) {
    for (let k = 0; k < dt / T.step; k++) stepFlight(craft, controls, still, T.step)
    was.copy(view)
    followFree(view, craft.quat, dt, roll)
    apart = Math.max(apart, view.angleTo(craft.quat)); jump = Math.max(jump, view.angleTo(was))
    jerk = Math.max(jerk, Math.abs(view.angleTo(was) - last)); last = view.angleTo(was)
    lowest = Math.min(lowest, new Vector3(0, 1, 0).applyQuaternion(view).y)
  }
  return { apart, jump, jerk, lowest }
}
test('through rolls and loops it goes upside down too, without snapping', () => {
  for (const u of [{ roll: 1 }, { roll: -1 }, { pitch: 1 }, { pitch: -1 }, { roll: 0.6, pitch: 0.7 }]) {
    const { apart, jump, jerk, lowest } = film(u, 8)
    expect(lowest).toBeLessThan(-0.9)
    expect(apart).toBeLessThan(1.5)
    expect(jump).toBeLessThan(0.12)
    expect(jerk).toBeLessThan(0.008)
  }
})
