import { Quaternion, Vector3 } from 'three'
import { cameraTuning as T } from '../config/tuning.ts'

const ahead = new Vector3(), level = new Vector3(), over = new Vector3(), up = new Vector3(), side = new Vector3()
const bring = new Quaternion(), part = new Quaternion()
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Angle from one direction to another about an axis square to both. */
const angleAbout = (axis: Vector3, from: Vector3, to: Vector3) => Math.atan2(side.crossVectors(from, to).dot(axis), from.dot(to))

/**
 * The view in free flight. It swings after the nose the shortest way, so it goes right over the top of a loop.
 * In a gentle bank it stays flat; past that it catches up and rolls with the aircraft, upside down and all.
 * `roll.speed` carries the view's own rolling from frame to frame, so it never starts or stops with a jerk.
 */
export function followFree(view: Quaternion, craft: Quaternion, dt: number, roll: { speed: number }) {
  ahead.set(0, 0, -1).applyQuaternion(craft)
  bring.setFromUnitVectors(up.set(0, 0, -1).applyQuaternion(view), ahead)
  view.premultiply(part.identity().slerp(bring, 1 - Math.exp(-dt * T.follow))).normalize()

  ahead.set(0, 0, -1).applyQuaternion(view)
  up.set(0, 1, 0).applyQuaternion(view)
  over.set(0, 1, 0).applyQuaternion(craft)
  over.addScaledVector(ahead, -over.dot(ahead)).normalize()
  level.set(0, 1, 0).addScaledVector(ahead, -ahead.y)
  // Pointing straight up or down there is no flat to keep to, so the view goes with the aircraft.
  const flat = level.length()
  if (flat > 0.05) {
    level.normalize()
    const bank = angleAbout(ahead, level, over)
    const along = Math.max(smooth(T.flatBank, T.fullBank, Math.abs(bank)), 1 - smooth(0.15, 0.45, flat))
    over.copy(level).applyQuaternion(bring.setFromAxisAngle(ahead, bank * along))
  }
  const turn = angleAbout(ahead, up, over)
  // A spring with just enough drag not to swing past, solved exactly so any frame rate feels the same.
  const w = T.rollEase, fade = Math.exp(-w * dt), push = roll.speed - w * turn
  view.premultiply(bring.setFromAxisAngle(ahead, turn - (turn - push * dt) * fade)).normalize()
  roll.speed = (roll.speed - w * push * dt) * fade
}
