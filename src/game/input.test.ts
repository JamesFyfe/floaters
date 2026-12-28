import { expect, test } from 'vitest'
import { flightStick } from './input.ts'

test('the stick is gentle near the middle and still reaches full', () => {
  expect(flightStick(0.05)).toBe(0)
  expect(flightStick(0.25)).toBeLessThan(0.05)
  expect(flightStick(0.5)).toBeGreaterThan(0.08)
  expect(flightStick(0.5)).toBeLessThan(0.2)
  expect(flightStick(-0.5)).toBe(-flightStick(0.5))
  expect(flightStick(1)).toBeCloseTo(1)
  for (let v = 0.12; v < 0.97; v += 0.01) expect(flightStick(v + 0.01)).toBeGreaterThan(flightStick(v))
})
