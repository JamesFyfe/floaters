import { Quaternion, Vector3 } from 'three'
import { modsFor, type Mods } from './upgrades.ts'
import { flightTuning as T, heatTuning as H, skyLimits } from '../config/tuning.ts'

export type Controls = {
  /** 1 pulls the nose up. */
  pitch: number
  /** 1 banks right. */
  roll: number
  yaw: number
  fold: boolean
  /** Spread the wings wide to fly slowly. Folding wins if both are held. */
  slow: boolean
  boost: boolean
  engine: boolean
  assist: boolean
}
export const idleControls = (): Controls => ({ pitch: 0, roll: 0, yaw: 0, fold: false, slow: false, boost: false, engine: true, assist: true })

export type Craft = {
  pos: Vector3
  vel: Vector3
  quat: Quaternion
  fold: number
  /** 0 to 1: how far the wings are spread for slow flight. */
  slow: number
  heat: number
  hull: number
  overheated: boolean
  /** 0 to 1: how hard the engine is working. */
  thrust: number
  boosting: boolean
  /** Share of the wings' greatest lift in use; 1 is a stall. */
  load: number
  rates: Vector3
}
export function makeCraft(): Craft {
  return {
    pos: new Vector3(), vel: new Vector3(0, 0, -T.cruiseSpeed), quat: new Quaternion(),
    fold: 0, slow: 0, heat: 0, hull: 1, overheated: false, thrust: 0, boosting: false, load: 0, rates: new Vector3(),
  }
}

export const airDensity = (y: number) => Math.exp(-y / T.scaleHeight)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
export function cooling(y: number) {
  const t = clamp((y + 8000) / 12000, 0, 1)
  return mix(H.coolDeep, H.coolHigh, t * t)
}

const f = new Vector3(), up = new Vector3(), right = new Vector3(), air = new Vector3(), want = new Vector3()
const acc = new Vector3(), dir = new Vector3(), inv = new Quaternion(), spin = new Vector3(), dq = new Quaternion()

/** Bank from level, right wing down positive, and pitch above the horizon. */
export function attitude(q: Quaternion) {
  f.set(0, 0, -1).applyQuaternion(q)
  right.set(1, 0, 0).applyQuaternion(q)
  up.set(0, 1, 0).applyQuaternion(q)
  return { bank: Math.atan2(-right.y, up.y), pitch: Math.asin(clamp(f.y, -1, 1)), heading: Math.atan2(f.x, -f.z) }
}

const stock = modsFor({})
/** One fixed step. `wind` is the moving air, m/s. */
export function stepFlight(c: Craft, u: Controls, wind: Vector3, dt: number, sandbox = false, mods: Mods = stock) {
  c.fold = clamp(c.fold + (u.fold ? 1 : -1) * T.foldRate * dt, 0, 1)
  c.slow = clamp(c.slow + (u.slow && !u.fold ? 1 : -1) * T.slowRate * dt, 0, 1)
  const rho = airDensity(c.pos.y)

  air.copy(c.vel).sub(wind)
  const v = Math.max(1, air.length())
  dir.copy(air).divideScalar(v)

  // Turning. Assisted flight banks and pulls round by itself; manual gives the raw rates.
  const { bank, pitch } = attitude(c.quat)
  // Spread wide, the wings still answer well at half the speed, and turn in half the room.
  const slowest = mix(90, 60, c.slow)
  const bite = clamp(v / mix(110, 65, c.slow), 0.25, 1) * mix(1, 0.7, c.fold)
  if (u.assist) {
    const level = Math.cos(pitch)
    const target = u.roll * T.maxBank
    spin.z = -clamp((target - bank) * T.bankRate, -T.rollRate, T.rollRate) * clamp(level * 1.6, 0, 1)
    let q = u.pitch * T.pitchRate
    if (q > 0) q *= clamp((T.maxPitch - pitch) * 3, 0, 1)
    else q *= clamp((T.maxPitch + pitch) * 3, 0, 1)
    // The nose follows the pilot's idea of up, not the banked wing's.
    const turn = (T.gravity * Math.tan(clamp(bank, -1.25, 1.25)) * T.turnBoost) / Math.max(v, slowest) + u.yaw * T.yawRate
    inv.copy(c.quat).invert()
    want.set(0, -turn * clamp(level * 1.4, 0, 1), 0).applyQuaternion(inv)
    spin.x = q * Math.cos(bank) + want.x
    spin.y = q * Math.sin(bank) + want.y
    spin.z += want.z
  } else {
    // Free: nothing stops a loop or a roll. A bank still turns the aircraft, and with
    // the stick let go it drifts back to level. Any real touch of the stick stops that drift.
    const flat = Math.cos(pitch), idle = Math.max(0, 1 - Math.hypot(u.pitch, u.roll) * 12)
    const turn = T.gravity * Math.sin(bank) * Math.max(0, Math.cos(bank)) * 2 * T.turnBoost / Math.max(v, slowest)
    inv.copy(c.quat).invert()
    want.set(0, -turn * flat * flat, 0).applyQuaternion(inv)
    spin.set(u.pitch * T.freePitch + want.x, -u.yaw * T.yawRate + want.y, -u.roll * T.freeRoll + want.z + clamp(bank, -1, 1) * T.freeLevel * idle * flat)
  }
  spin.multiplyScalar(bite)
  c.rates.lerp(spin, 1 - Math.exp(-dt * 5.5))
  const angle = c.rates.length() * dt
  if (angle > 1e-7) {
    dq.setFromAxisAngle(want.copy(c.rates).normalize(), angle)
    c.quat.multiply(dq).normalize()
  }

  // The wings bend the flight path toward the nose, as hard as they are able to.
  f.set(0, 0, -1).applyQuaternion(c.quat)
  const grip = mix(T.gripSpread, T.gripFolded, c.fold)
  acc.copy(f).multiplyScalar(v).sub(air).multiplyScalar(grip)
  acc.y += T.gravity
  acc.addScaledVector(dir, -acc.dot(dir))
  const need = acc.length()
  const pull = u.assist ? 1 : mix(1, T.freeLift, Math.abs(u.pitch))
  const most = pull * rho * v * v * mix(mix(T.liftSpread, T.liftSlow, c.slow) * mods.lift, T.liftFolded, c.fold)
  c.load = need / Math.max(1, most)
  if (need > most) acc.multiplyScalar(most / need)
  const lift = Math.min(need, most)

  const wall = mix(T.wallSpread, T.wallFolded, c.fold)
  const over = Math.max(0, v - wall)
  const drag = rho * v * v * mix(mix(T.dragSpread, T.dragSlow, c.slow), T.dragFolded, c.fold)
    + (lift * lift * T.dragInduced) / Math.max(24, rho * v * v * 0.0011 * 20)
    + over * over * mix(T.wallDragSpread, T.wallDragFolded, c.fold)
  acc.addScaledVector(dir, -drag)
  acc.y -= T.gravity

  // Engine: holds cruising or slow speed on its own, eased off with the wings folded.
  if (c.overheated && c.heat < H.restart) c.overheated = false
  c.boosting = u.boost && !c.overheated
  let thrust = 0
  if (c.boosting) thrust = T.boostThrust * mods.boost
  else if (u.engine && !c.overheated && c.fold < 0.5) thrust = clamp((mix(T.cruiseSpeed, T.slowSpeed, c.slow) - v) * 0.5 + 2, 0, T.cruiseThrust)
  c.thrust = thrust / T.boostThrust
  acc.addScaledVector(f, thrust)

  // Soft limits at the top and bottom of the world.
  if (c.pos.y > skyLimits.ceiling) acc.y -= (c.pos.y - skyLimits.ceiling) * 0.08
  if (c.pos.y < skyLimits.floor) acc.y += (skyLimits.floor - c.pos.y) * 0.2

  c.vel.addScaledVector(acc, dt)
  c.pos.addScaledVector(c.vel, dt)

  const heating = c.boosting ? H.boost : (thrust / T.cruiseThrust) * H.cruise
  c.heat = clamp(c.heat + (heating - (cooling(c.pos.y) * mods.cool + mods.coolDeep) * (0.25 + c.heat)) * dt, 0, 1)
  if (sandbox) {
    c.heat = Math.min(c.heat, 0.5)
    c.hull = 1
    return
  }
  if (c.heat >= 1) c.overheated = true
  let hurt = 0
  if (c.heat > 0.97) hurt += H.overheatDamage
  if (c.pos.y < mods.crush) hurt += H.crushRate * (1 + (mods.crush - c.pos.y) / 1500)
  c.hull = clamp(c.hull + (hurt > 0 ? -hurt : H.repair) * dt, 0, 1)
}
