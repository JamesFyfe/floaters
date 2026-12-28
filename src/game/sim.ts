import { Euler, Quaternion, Vector3, type PerspectiveCamera } from 'three'
import { flightTuning, herdTuning, spotTuning, timeTuning } from '../config/tuning.ts'
import { useGame } from '../state/store.ts'
import { attitude, idleControls, makeCraft, stepFlight } from './flight.ts'
import { backHeight, eyeSpot, giantHalf, padU, padZ, skinDistance, swim } from './giantShape.ts'
import { entryById, goals } from './guide.ts'
import { rng } from './noise.ts'
import { modsFor } from './upgrades.ts'
import { advanceTime, canyonOpen, cloudAt, layerAt, liftAt, spotDistance, thermalsNear } from './sky.ts'

export type Giant = {
  pos: Vector3; quat: Quaternion; vel: Vector3; scale: number; roll: number; yaw: number
  /** 0 alarmed, 1 calm. */
  mood: number; eye: number; glow: number
  /** Seconds since she last began to sing. */
  sang: number; phase: number; awake: boolean; look: Vector3; base: number
  /** Circles the middle of the Red Spot this far out. 0 while still on the way there. */
  orbit: number
}
export type Drifter = { pos: Vector3; vel: Vector3; size: number; phase: number; slot: Vector3; bored: number; joined: number; home: number; glow: number
  /** Turning over to copy a trick: 0 to 1, below 0 while waiting for its go. */
  flip: number
}
export type Hunter = { pos: Vector3; vel: Vector3; quat: Quaternion; phase: number; slot: Vector3 }
/** The great balloons. `r` is half her width. */
export type Floater = { pos: Vector3; r: number; phase: number; yaw: number; base: number }
export type Lamp = { pos: Vector3; quat: Quaternion; phase: number; scale: number; glow: number }
export type Sound = 'call' | 'giant' | 'drifter' | 'thunder' | 'shutter' | 'bump' | 'found' | 'dock' | 'launch' | 'groan' | 'hunter' | 'fit'
/** `size` is a Giant's scale. `answer` is the song she gives back to a call. */
export type SoundEvent = { kind: Sound; at?: Vector3; power?: number; size?: number; answer?: boolean }

const r = rng(5)
const start = new Vector3(0, 900, 0)
const V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z)

function makeGiant(x: number, y: number, z: number, scale: number, phase: number): Giant {
  return {
    pos: V(x, y, z), quat: new Quaternion(), vel: V(0, 0, -herdTuning.speed), scale, roll: 0, yaw: 0,
    mood: 0.5, eye: 1, glow: 0.4, sang: 99, phase, awake: true, look: V(0, 0, -1), base: y, orbit: 0,
  }
}
const oldOne = makeGiant(-900, 700, -9000, 1, 0)
/** Those already gathered in the Red Spot. */
const gathered = [[0.4, 1700, 900, 1.35], [2.3, 2500, 1900, 0.8], [3.6, 1300, 2700, 0.6], [4.4, 2600, 300, 1.05], [5.6, 2100, 3400, 0.45]].map(([a, d, y, scale], i) => {
  const g = makeGiant(spotTuning.x + Math.cos(a) * d, y, spotTuning.z + Math.sin(a) * d, scale, 7 + i * 3)
  g.orbit = d
  g.yaw = -a
  return g
})

export const sim = {
  craft: makeCraft(),
  controls: idleControls(),
  /** Where the view is turned from straight ahead, radians. */
  look: { yaw: 0, pitch: 0 },
  nose: false,
  tod: timeTuning.start,
  timeSpeed: 1,
  time: 0,
  speed: 150,
  giants: [oldOne, makeGiant(2900, 1250, -11200, 0.72, 2), makeGiant(-4300, 300, -12300, 1.2, 4), makeGiant(900, 1500, -14800, 0.5, 1), ...gathered] as Giant[],
  drifters: [] as Drifter[],
  floaters: [] as Floater[],
  hunters: [] as Hunter[],
  hunt: { mode: 'away' as 'away' | 'chase' | 'lead', timer: 0 },
  lamps: [] as Lamp[],
  below: { pos: V(0, -13800, -4000), seen: 0 },
  flash: { x: 0, y: -6000, z: 0, power: 0, next: 4, flicker: 0 },
  fade: 0,
  dying: 0,
  /** Docked to a giant: 0 flying, else how far settled. */
  dock: null as null | { giant: Giant; t: number; from: Vector3; fromQuat: Quaternion },
  renderScale: 1,
  shake: 0,
  wind: V(),
  rising: 0,
  nearest: { d: 1e9, giant: null as Giant | null },
  mods: modsFor({}),
  /** How far round the present roll and loop have gone, radians. */
  tricks: { roll: 0, loop: 0, rolls: 0, loops: 0 },
  timers: { formation: 0, ride: 0, wake: 0, lamp: 0, climbFrom: 0, column: 0, soar: 0, answer: 0 },
  answer: null as null | { at: number; who: 'giant' | 'drifter'; giant?: Giant },
  sounds: [] as SoundEvent[],
  rumble: { low: 0, high: 0 },
  afterRender: undefined as undefined | ((c: HTMLCanvasElement) => void),
}
export type Sim = typeof sim

const asleepYaw = 1.2
oldOne.roll = Math.PI
oldOne.yaw = asleepYaw
oldOne.awake = false
oldOne.eye = 0
for (let i = 0; i < 16; i++) {
  sim.drifters.push({
    pos: V(400 + r() * 1200, 900 + r() * 500, -4500 - r() * 900), vel: V(0, 0, -60), size: 10 + r() * r() * 34, phase: r() * 10,
    slot: V((i % 2 ? 1 : -1) * (60 + (i % 8) * 18), -34 + r() * 30, -120 + r() * 130), bored: 0, joined: 0, home: i % 4, glow: 0.5, flip: 1,
  })
}
for (const [x, y, z, size] of [
  [-1650, 1050, -3900, 720], [1500, 420, -2700, 470], [-4300, 750, -6600, 430], [2300, 1450, -7000, 400], [4300, 800, -6400, 520], [5200, 1100, -11500, 560], [-6900, 1000, -10500, 600],
  [-3000, 1500, -15500, 480], [7600, 900, -16500, 700], [-9500, 800, -5200, 540], [9300, 1200, -3800, 620], [-3600, 900, 3300, 560], [3400, 1200, 4600, 480], [900, 1700, -19500, 640],
]) sim.floaters.push({ pos: V(x, y, z), r: size, phase: r() * 60, yaw: r() * 6.28, base: y })
for (let i = 0; i < 3; i++) sim.hunters.push({ pos: V(0, -30000, 0), vel: V(0, 0, -150), quat: new Quaternion(), phase: i * 2, slot: V((i - 1) * 90, i === 1 ? 14 : -8, i === 1 ? -150 : -90) })
for (let i = 0; i < 3; i++) sim.lamps.push({ pos: V(0, -30000, 0), quat: new Quaternion(), phase: i * 2.1, scale: 0.1 + i * 0.035, glow: 1 })

const play = (kind: Sound, at?: Vector3, power?: number) => sim.sounds.push({ kind, at: at?.clone(), power })
const sing = (g: Giant, power = 1, answer = false) => sim.sounds.push({ kind: 'giant', at: g.pos.clone(), size: g.scale, power, answer })
/** When one of them will next sing for no reason. */
let songAt = 25

export function discover(id: string) {
  const g = useGame.getState()
  if (g.found.includes(id)) return false
  const e = entryById(id)
  if (!e) return false
  g.set({ found: [...g.found, id] })
  g.toast({ title: e.title, text: e.text, insight: e.insight })
  play('found')
  return true
}
function reach(id: string) {
  const g = useGame.getState()
  if (goals[g.goal]?.id === id) g.set({ goal: Math.min(goals.length - 1, g.goal + 1) })
}

const local = V(), out = { x: 0, y: 0, z: 0 }, tmp = V(), tmp2 = V(), q = new Quaternion(), e = new Euler()
/** World place of a point in a giant's own frame. */
export const fromGiant = (g: Giant, x: number, y: number, z: number, to = V()) => to.set(x, y, z).multiplyScalar(g.scale).applyQuaternion(g.quat).add(g.pos)
const toGiant = (g: Giant, p: Vector3, to: Vector3) => to.copy(p).sub(g.pos).applyQuaternion(q.copy(g.quat).invert()).divideScalar(g.scale)
export const padSpot = (g: Giant, to = V()) => fromGiant(g, 0, backHeight(padU) + swim(padZ, sim.time + g.phase) + 5 / g.scale, padZ, to)

function stepGiants(dt: number) {
  const { craft, time } = sim
  sim.nearest.d = 1e9
  for (const g of sim.giants) {
    const t = time + g.phase
    if (!g.awake) {
      if (craft.pos.distanceTo(g.pos) < 2300) {
        g.awake = true
        play('groan', g.pos)
        sim.rumble.low = 1
      }
    } else if (g.roll > 0) {
      g.roll = Math.max(0, g.roll - dt * (0.05 + 0.32 * Math.sin((1 - g.roll / Math.PI) * Math.PI) ** 0.8))
      if (g.roll < 1.6) g.eye = Math.min(1, g.eye + dt * 0.35)
      if (g.roll === 0) {
        g.sang = 0
        sing(g, 1, true)
        reach('find')
      }
    }
    // She sleeps side on to the way you come, and turns to join the herd once awake.
    const sx = g.pos.x - spotTuning.x, sz = g.pos.z - spotTuning.z, sd = Math.hypot(sx, sz)
    let aim = asleepYaw
    if (g.orbit) {
      // Round and round, easing back to her own circle.
      const pull = Math.max(-1.2, Math.min(1.2, (sd - g.orbit) / 500))
      aim = Math.atan2(-(-sz - sx * pull), -(sx - sz * pull))
    } else if (g.awake) {
      aim = Math.atan2(sx, sz) + Math.sin(time * 0.011 + g.phase) * 0.22
      if (sd < 5000) g.orbit = 1500 + g.scale * 1000
    }
    g.yaw += Math.atan2(Math.sin(aim - g.yaw), Math.cos(aim - g.yaw)) * Math.min(1, dt * (g.orbit ? 0.16 : 0.035))
    const alarm = Math.max(0, 0.32 - g.mood) * 3
    const sink = g.base + Math.sin(t * 0.07) * 130 - alarm * 420
    // Nose up as she climbs and down as she sinks, and a slow lean from side to side.
    e.set(Math.cos(t * 0.07 - 0.5) * 0.075 * (g.awake ? 1 : 0.3), g.yaw, g.roll + Math.sin(t * 0.11) * 0.075, 'YXZ')
    g.quat.setFromEuler(e)
    g.vel.set(-Math.sin(g.yaw), 0, -Math.cos(g.yaw)).multiplyScalar(herdTuning.speed * (g.awake ? 1 + alarm * 0.6 : 0.15))
    g.vel.y = (sink - g.pos.y) * 0.12
    g.pos.addScaledVector(g.vel, dt)
    // Those told to join in are counting up from below zero, and their voice comes with their light.
    if (g.sang < 0 && g.sang + dt >= 0 && craft.pos.distanceTo(g.pos) < 9000) sing(g, 0.5)
    g.sang += dt
    g.glow += ((g.awake ? 0.25 + g.mood * 0.75 : 0.02) - g.glow) * dt * 0.5

    toGiant(g, craft.pos, local)
    const d = skinDistance(local.x, local.y, local.z, t, out) * g.scale
    g.look.copy(local).normalize()
    if (d < sim.nearest.d) { sim.nearest.d = d; sim.nearest.giant = g }
    if (d < herdTuning.notice && g.awake && !sim.dock) {
      let m = 0
      if (craft.boosting && d < 900) m -= herdTuning.scareBoost
      else if (sim.speed > herdTuning.gentleSpeed + 60 && d < 500) m -= herdTuning.scareFast
      else if (sim.speed < herdTuning.gentleSpeed) m += herdTuning.calmRate * (1.6 - d / herdTuning.notice)
      g.mood = Math.min(1, Math.max(0, g.mood + m * dt))
    } else g.mood += (0.5 - g.mood) * herdTuning.drift * dt

    if (sim.dock) continue
    if (d < 9) {
      tmp.set(out.x, out.y, out.z).applyQuaternion(g.quat)
      craft.pos.addScaledVector(tmp, 9 - d)
      const into = -tmp2.copy(craft.vel).sub(g.vel).dot(tmp)
      if (into > 0) {
        craft.vel.addScaledVector(tmp, into * 1.25)
        if (into > 22) {
          const hit = Math.min(1, into / 180)
          g.mood = Math.max(0, g.mood - herdTuning.scareBump * hit)
          if (!useGame.getState().sandbox) craft.hull = Math.max(0, craft.hull - hit * 0.35)
          sim.shake = Math.max(sim.shake, hit)
          sim.rumble.low = sim.rumble.high = hit
          play('bump', undefined, hit)
        }
      }
    }
    // Close along the back: warm air, and a page in the guide.
    if (g.awake && g.roll === 0 && d < 170 && local.y > 0 && Math.abs(local.z) < giantHalf * 0.8) {
      sim.wind.y += 24 * (1 - d / 170) * g.mood
      sim.timers.ride += dt
      if (sim.timers.ride > 9) discover('giant.ride')
    }
    if (g.eye > 0.8 && Math.hypot(Math.abs(local.x) - eyeSpot.x, local.y - eyeSpot.y, local.z - eyeSpot.z) * g.scale < 380) discover('giant.eye')
  }
  // Now and then one sings to the others.
  if (time > songAt) {
    songAt = time + 28 + r() * 30
    const able = sim.giants.filter((g) => g.awake && g.roll === 0 && g.mood > 0.3 && g.sang > 20 && craft.pos.distanceTo(g.pos) < 10000)
    if (able.length) { const g = able[Math.floor(r() * able.length)]; g.sang = 0; sing(g, 0.6) }
  }
  if (sim.nearest.d > 170) sim.timers.ride = Math.max(0, sim.timers.ride - dt)
}

/** How much flatter than round a Floater's top is. The mesh has the same number. */
const floaterFlat = 0.78
function stepFloaters(dt: number) {
  const { craft, time } = sim
  for (const f of sim.floaters) {
    f.pos.z -= 9 * dt
    f.pos.x += Math.sin(time * 0.02 + f.phase) * 3 * dt
    f.pos.y = f.base + Math.sin(time * 0.09 + f.phase) * 55
    for (const g of sim.giants) {
      // Giants have the right of way.
      const x = f.pos.x - g.pos.x, z = f.pos.z - g.pos.z, d = Math.hypot(x, z) || 1
      if (d < f.r + 1650 * g.scale) { f.pos.x += (x / d) * 45 * dt; f.pos.z += (z / d) * 45 * dt }
    }
    tmp.copy(craft.pos).sub(f.pos)
    const away = Math.hypot(tmp.x, tmp.z)
    if (away > 23000 || spotDistance(f.pos.x, f.pos.z) < spotTuning.edge + 900) {
      // Far behind now, so she turns up again somewhere ahead.
      const a = attitude(craft.quat).heading + (r() - 0.5) * 2.6, d = 14000 + r() * 6000
      f.pos.x = craft.pos.x + Math.sin(a) * d; f.pos.z = craft.pos.z - Math.cos(a) * d
      continue
    }
    if (sim.dock || away > f.r * 1.2) continue
    tmp.y /= floaterFlat
    const l = tmp.length()
    if (l > f.r + 7 || l < 1) continue
    // Taut and springy: you bounce.
    tmp.y /= floaterFlat
    tmp.normalize()
    craft.pos.addScaledVector(tmp, f.r + 7 - l)
    const into = -craft.vel.dot(tmp)
    if (into > 0) {
      craft.vel.addScaledVector(tmp, into * 1.5)
      if (into > 14) {
        sim.shake = Math.max(sim.shake, Math.min(0.6, into / 200)); sim.rumble.low = Math.max(sim.rumble.low, Math.min(1, into / 120))
        play('bump', undefined, Math.min(0.5, into / 250))
      }
      if (tmp.y > 0.6) discover('floater.bounce')
    }
  }
}

function stepDrifters(dt: number) {
  const { craft, time } = sim
  let close = 0
  const rude = craft.boosting || sim.speed > 285
  sim.drifters.forEach((d, i) => {
    const away = tmp.copy(d.pos).sub(craft.pos)
    const dist = away.length()
    d.bored = Math.max(0, d.bored - dt)
    if (rude && dist < 420 && d.bored <= 0) { d.bored = 14 + (i % 5); d.joined = 0; d.vel.addScaledVector(away.normalize(), 90) }
    const want = tmp2
    let top = 75
    if (d.bored <= 0 && dist < 1100 && !sim.dock) {
      d.joined += dt
      want.copy(d.slot).applyQuaternion(craft.quat).add(craft.pos)
      top = Math.max(120, sim.speed + 55)
      if (d.joined > 70) { d.bored = 40; d.joined = 0 }
      if (dist < 240) close++
    } else {
      d.joined = 0
      const g = sim.giants[d.home]
      const a = time * 0.05 + i * 1.7
      want.set(Math.cos(a) * (620 + i * 22), 480 + (i % 5) * 60 + Math.sin(time * 0.2 + i) * 40, Math.sin(a) * 1100).multiplyScalar(Math.max(0.7, g.scale)).add(g.pos)
      if (d.pos.distanceTo(want) > 5000) top = 260
    }
    want.sub(d.pos)
    const l = want.length()
    want.multiplyScalar(Math.min(top, l * 0.9) / Math.max(l, 1))
    const pulse = 0.75 + 0.5 * Math.max(0, Math.sin(time * 1.5 + d.phase))
    d.vel.lerp(want, 1 - Math.exp(-dt * 1.3 * pulse))
    for (const o of sim.drifters) {
      if (o === d) continue
      const gap = d.size + o.size + 6
      tmp.copy(d.pos).sub(o.pos)
      const s = tmp.lengthSq()
      if (s < gap * gap && s > 0.01) d.vel.addScaledVector(tmp, (gap / Math.sqrt(s) - 1) * dt * 2)
    }
    if (dist < d.size + 8) d.vel.addScaledVector(tmp.copy(d.pos).sub(craft.pos).normalize(), 60 * dt * 10)
    d.pos.addScaledVector(d.vel, dt)
    d.flip = Math.min(1, d.flip + dt * 0.7)
    d.glow += ((d.joined > 0 ? 1 : d.bored > 0 ? 0.1 : 0.45) - d.glow) * dt * 2
  })
  sim.timers.formation = close >= 3 ? sim.timers.formation + dt : Math.max(0, sim.timers.formation - dt)
  if (sim.timers.formation > 10) discover('drifter.formation')
}

/** Counts full rolls and loops. Drifters nearby copy them. */
function stepTricks(dt: number) {
  const { craft, tricks } = sim
  tricks.roll = Math.abs(craft.rates.z) > 1 ? tricks.roll + craft.rates.z * dt : 0
  tricks.loop = Math.abs(craft.rates.x) > 0.5 ? tricks.loop + craft.rates.x * dt : 0
  const rolled = Math.abs(tricks.roll) > Math.PI * 1.9, looped = Math.abs(tricks.loop) > Math.PI * 1.9
  if (!rolled && !looped) return
  if (rolled) { tricks.roll = 0; tricks.rolls++ } else { tricks.loop = 0; tricks.loops++ }
  if ((rolled ? tricks.rolls : tricks.loops) === 1) useGame.getState().toast({ title: rolled ? 'Barrel roll' : 'Loop' })
  sim.rumble.low = Math.max(sim.rumble.low, 0.5)
  let seen = 0
  for (const d of sim.drifters) if (d.flip >= 1 && d.pos.distanceTo(craft.pos) < 800) d.flip = -0.25 - 0.12 * seen++
  if (seen) { discover('drifter.trick'); sim.answer ??= { at: sim.time + 0.5, who: 'drifter' } }
}

function stepHunters(dt: number) {
  const { craft, hunt } = sim
  const y = craft.pos.y
  hunt.timer += dt
  if (hunt.mode === 'away') {
    if (y < -1700 && y > -6200 && hunt.timer > 5 && !sim.dock) {
      hunt.mode = 'chase'; hunt.timer = 0
      const { heading } = attitude(craft.quat)
      sim.hunters.forEach((h, i) => {
        const a = heading + 0.7 + i * 0.12
        h.pos.set(craft.pos.x + Math.sin(a) * 1900, Math.min(-1500, y + 350), craft.pos.z - Math.cos(a) * 1900)
        h.vel.copy(craft.pos).sub(h.pos).setLength(200)
      })
      play('hunter', sim.hunters[0].pos)
    }
  }
  let nearest = 1e9, behind = false
  sim.hunters.forEach((h) => {
    if (hunt.mode === 'away') { h.pos.addScaledVector(h.vel, dt); h.vel.y -= dt * 6 } else {
      tmp.copy(h.slot)
      if (hunt.mode === 'chase') tmp.set(h.slot.x * 0.25, h.slot.y * 0.4 + 6, 10)
      tmp.applyQuaternion(craft.quat).add(craft.pos).sub(h.pos)
      const l = tmp.length()
      const top = hunt.mode === 'chase' ? 262 : sim.speed + 70
      tmp.multiplyScalar(Math.min(top, hunt.mode === 'chase' ? 150 + l * 0.5 : l * 1.2) / Math.max(1, l))
      if (hunt.mode === 'lead') tmp.add(craft.vel).clampLength(0, top)
      h.vel.lerp(tmp, 1 - Math.exp(-dt * (hunt.mode === 'chase' ? 1.1 : 2)))
      h.pos.addScaledVector(h.vel, dt)
    }
    const d = h.pos.distanceTo(craft.pos)
    nearest = Math.min(nearest, d)
    if (hunt.mode === 'lead' && d < 260) behind = true
    if (hunt.mode === 'chase' && d < 22) {
      hunt.mode = 'lead'; hunt.timer = 0
      craft.vel.addScaledVector(tmp.copy(craft.pos).sub(h.pos).normalize(), 24)
      if (!useGame.getState().sandbox) craft.hull = Math.max(0, craft.hull - 0.12)
      sim.shake = 0.8; sim.rumble.high = 1; sim.rumble.low = 0.8
      play('bump', undefined, 0.6)
      play('hunter', h.pos)
    }
    const v = h.vel.length()
    if (v > 1) {
      tmp.copy(h.vel).divideScalar(v)
      e.set(Math.asin(tmp.y), Math.atan2(-tmp.x, -tmp.z), 0, 'YXZ')
      h.quat.slerp(q.setFromEuler(e), 1 - Math.exp(-dt * 4))
    }
  })
  if (hunt.mode === 'chase' && (nearest > 2600 || y > -500 || hunt.timer > 75)) {
    hunt.mode = 'away'; hunt.timer = -30
    if (nearest > 60) discover('hunter.outrun')
  }
  if (hunt.mode === 'lead') {
    if (behind) {
      craft.vel.addScaledVector(tmp.copy(craft.vel).normalize(), 5 * dt)
      sim.timers.wake += dt
      if (sim.timers.wake > 7) discover('hunter.wake')
    }
    if (hunt.timer > 32 || y > -300) { hunt.mode = 'away'; hunt.timer = -35 }
  }
}

function stepDeep(dt: number) {
  const { craft, time, flash } = sim
  const { heading } = attitude(craft.quat)
  let beside = false
  sim.lamps.forEach((l, i) => {
    if (craft.pos.y < -3800 && Math.hypot(l.pos.x - craft.pos.x, l.pos.z - craft.pos.z) > 8000) {
      const a = heading - 0.35 + i * 0.35
      l.pos.set(craft.pos.x + Math.sin(a) * (3000 + i * 900), -6300 - i * 420, craft.pos.z - Math.cos(a) * (3000 + i * 900))
      l.phase = Math.PI * 2 * r()
    }
    const yaw = l.phase + time * 0.018
    e.set(Math.sin(time * 0.06 + i) * 0.1, yaw, 0, 'YXZ')
    l.quat.setFromEuler(e)
    l.pos.x -= Math.sin(yaw) * 42 * dt
    l.pos.z -= Math.cos(yaw) * 42 * dt
    if (l.pos.distanceTo(craft.pos) < 520) beside = true
  })
  sim.timers.lamp = beside ? sim.timers.lamp + dt : 0
  if (sim.timers.lamp > 7) discover('lamp.follow')

  const b = sim.below
  b.pos.x += (craft.pos.x + 1500 - b.pos.x) * dt * 0.02
  b.pos.z += (craft.pos.z - 2500 - b.pos.z) * dt * 0.02

  // Lightning lives below; from the cloud tops it is a flicker far down, best at night.
  flash.next -= dt
  // A long wait begun in the calm air above is cut short on the way down.
  if (craft.pos.y < -7300) flash.next = Math.min(flash.next, 5)
  if (flash.next <= 0) {
    const deep = craft.pos.y < -3000
    flash.next = deep ? 1.6 + r() * 5 : 9 + r() * 16
    const y0 = deep ? Math.min(-4200, craft.pos.y + 350 - r() * 900) : -4200 - r() * 1500
    // Strike where it can be seen: of a few directions, take the one with the longest open view.
    let far = -1
    for (let k = 0; k < (deep ? 14 : 1); k++) {
      const a = heading + (r() - 0.5) * 1.5, want = 1000 + r() * (deep ? 2600 : 9000)
      let d = deep ? 300 : want
      while (deep && d < want && canyonOpen(craft.pos.x + Math.sin(a) * d, craft.pos.y, craft.pos.z - Math.cos(a) * d)) d += 150
      if (d <= far) continue
      far = d
      flash.x = craft.pos.x + Math.sin(a) * Math.max(250, d - 380)
      flash.z = craft.pos.z - Math.cos(a) * Math.max(250, d - 380)
    }
    flash.y = y0
    flash.flicker = 0.75
    play('thunder', V(flash.x, flash.y, flash.z))
    if (craft.pos.y < -7300) { b.seen = 1; discover('below.seen') }
  }
  flash.flicker = Math.max(0, flash.flicker - dt)
  const f = flash.flicker
  flash.power = f > 0 ? (0.35 + 0.65 * Math.abs(Math.sin(f * 41) * Math.sin(f * 17 + 1))) * Math.min(1, f * 3.5) : 0
  b.seen = Math.max(0, b.seen - dt * 0.6)
}

function moods() {
  const { giant, d } = sim.nearest
  if (!giant || d > 2200 || !giant.awake) return { mood: null, moodWord: '' }
  return { mood: giant.mood, moodWord: giant.mood > 0.62 ? 'Calm' : giant.mood > 0.3 ? 'Wary' : 'Alarmed' }
}

export function canLand() {
  const g = sim.nearest.giant
  if (sim.dock || !g || !g.awake || g.roll > 0 || g.mood < 0.35) return false
  return sim.craft.pos.distanceTo(padSpot(g, tmp2)) < 330 && sim.speed < 270
}
export function landOrLaunch() {
  const { craft } = sim
  if (sim.dock) {
    if (sim.dock.t < 1) return
    const g = sim.dock.giant
    sim.dock = null
    craft.quat.copy(g.quat)
    tmp.set(0, 0.32, -1).applyQuaternion(g.quat).normalize()
    craft.vel.copy(tmp).multiplyScalar(185)
    craft.pos.addScaledVector(tmp, 6)
    play('launch')
    sim.rumble.low = 0.7
    return
  }
  if (!canLand()) return
  sim.dock = { giant: sim.nearest.giant!, t: 0, from: craft.pos.clone(), fromQuat: craft.quat.clone() }
  play('dock')
}
export function call() {
  const { craft } = sim
  play('call')
  const g = sim.nearest.giant
  if (g && g.awake && sim.nearest.d < 1300 * sim.mods.voice) {
    sim.answer = { at: sim.time + 1.7, who: 'giant', giant: g }
  } else if (sim.drifters.some((d) => d.pos.distanceTo(craft.pos) < 900 * sim.mods.voice)) sim.answer = { at: sim.time + 0.9, who: 'drifter' }
}

const ndc = V()
/** What a picture taken now would show, best subject first. */
export function subjects(cam: PerspectiveCamera) {
  const list: { id: string; name: string; share: number }[] = []
  const look = (p: Vector3, size: number, id: string, name: string) => {
    const dist = p.distanceTo(cam.position)
    ndc.copy(p).project(cam)
    const share = size / (dist * Math.tan((cam.fov * Math.PI) / 360) * 2)
    const slack = Math.min(1.5, 0.75 + share * 0.5)
    if (ndc.z < 1 && Math.abs(ndc.x) < slack && Math.abs(ndc.y) < slack) list.push({ id, name, share: Math.min(1.5, share) })
  }
  for (const g of sim.giants) if (g.awake) for (const z of [-900, 0, 700]) look(fromGiant(g, 0, 0, z), 1100 * g.scale, 'giant', 'Giant')
  for (const f of sim.floaters) look(f.pos, f.r * 2, 'floater', 'Floater')
  for (const d of sim.drifters) look(d.pos, d.size * 2.4, 'drifter', 'Drifter')
  for (const h of sim.hunters) look(h.pos, 44, 'hunter', 'Hunter')
  for (const l of sim.lamps) look(l.pos, 1500 * l.scale, 'lamp', 'Lamp')
  return list.sort((a, b) => b.share - a.share)
}
export function photographed(cam: PerspectiveCamera) {
  const best = subjects(cam)
  const good = best.filter((s) => s.share > (s.id === 'giant' || s.id === 'floater' ? 0.22 : 0.07))
  for (const id of new Set(good.map((s) => s.id))) discover(`${id}.portrait`)
  if (good.some((s) => s.id === 'giant')) reach('photo')
  else if (best.length && !good.length) useGame.getState().toast({ title: `${best[0].name}, too far away`, text: 'Get closer so it fills more of the picture.' })
  return good[0]?.name ?? layerAt(sim.craft.pos.y).name
}

function recover() {
  const { craft } = sim
  const g = sim.giants[0]
  craft.hull = 1; craft.heat = 0; craft.overheated = false; craft.fold = 0
  craft.pos.copy(g.awake ? fromGiant(g, 700, 700, 900) : start)
  craft.quat.identity()
  craft.vel.set(0, 0, -170)
  useGame.getState().toast({ title: 'Aircraft lost', text: 'Back near the herd. Watch the heat and the hull when you go deep.' })
}

let left = 0, hudAt = 0
export function stepSim(frame: number) {
  const g = useGame.getState()
  const dt = Math.min(frame, 0.1)
  const flying = g.screen === 'fly'
  const { craft } = sim
  sim.fade += ((sim.dying > 0 ? 0 : 1) - sim.fade) * (1 - Math.exp(-dt * (sim.dying > 0 ? 4 : 1.6)))
  if (g.screen === 'pause' || g.screen === 'guide') return
  sim.time += dt
  sim.tod = advanceTime(sim.tod, dt * sim.timeSpeed)

  sim.wind.set(0, 0, 0)
  sim.rising = liftAt(craft.pos.x, craft.pos.y, craft.pos.z)
  sim.wind.y = sim.rising
  const rough = cloudAt(craft.pos.x, craft.pos.y, craft.pos.z) + (craft.pos.y < -5000 ? 0.7 : 0)
  const t = sim.time
  sim.wind.x += Math.sin(t * 1.7) * rough * 9
  sim.wind.y += Math.sin(t * 2.3 + 1) * rough * 11
  const sd = spotDistance(craft.pos.x, craft.pos.z)
  if (sd < spotTuning.edge && craft.pos.y < spotTuning.top + 900) {
    // The storm carries you round with it, and lifts you up the inside of its wall.
    const k = Math.exp(-(((sd - spotTuning.crest) / 1900) ** 2))
    sim.wind.x -= ((craft.pos.z - spotTuning.z) / sd) * k * spotTuning.wind
    sim.wind.z += ((craft.pos.x - spotTuning.x) / sd) * k * spotTuning.wind
    sim.wind.y += k * spotTuning.lift
    if (flying && sd < spotTuning.eye && craft.pos.y > -2500) { if (discover('spot.eye')) sim.giants.forEach((o, i) => { if (o.orbit) o.sang = -1 - (i % 5) * 0.8 }); reach('spot') }
  }
  stepGiants(dt)

  if (sim.dock) {
    const k = sim.dock
    k.t = Math.min(1, k.t + dt / 2.8)
    const s = k.t * k.t * (3 - 2 * k.t)
    padSpot(k.giant, tmp)
    k.from.addScaledVector(k.giant.vel, dt)
    craft.pos.lerpVectors(k.from, tmp, s)
    craft.pos.y += Math.sin(k.t * Math.PI) * 14
    craft.quat.slerpQuaternions(k.fromQuat, k.giant.quat, s)
    craft.vel.copy(k.giant.vel)
    craft.fold += (0 - craft.fold) * dt * 3
    craft.heat = Math.max(0, craft.heat - dt * 0.2)
    craft.hull = Math.min(1, craft.hull + dt * 0.15)
    craft.thrust = 0; craft.boosting = false; craft.overheated = false
    k.giant.mood = Math.min(1, k.giant.mood + dt * 0.02)
    if (k.t === 1) { discover('giant.land'); reach('land') }
    left = 0
  } else {
    sim.controls.assist = g.assist
    sim.mods = modsFor(g.fitted)
    left += dt
    const u = flying ? sim.controls : demo()
    while (left >= flightTuning.step) {
      stepFlight(craft, u, sim.wind, flightTuning.step, g.sandbox, sim.mods)
      left -= flightTuning.step
    }
  }
  sim.speed = craft.vel.length()
  if (flying && !sim.dock) stepTricks(dt)
  stepDrifters(dt)
  stepFloaters(dt)
  stepHunters(dt)
  stepDeep(dt)

  if (sim.answer && sim.time > sim.answer.at) {
    const a = sim.answer
    sim.answer = null
    if (a.who === 'giant' && a.giant) {
      a.giant.sang = 0
      a.giant.mood = Math.min(1, a.giant.mood + herdTuning.callCalm * sim.mods.voice)
      sing(a.giant, 1, true)
      sim.rumble.low = 0.8
      sim.giants.forEach((o, i) => { if (o !== a.giant && o.awake) o.sang = -1.5 - i })
      discover('giant.song')
      reach('call')
      if (a.giant.orbit && spotDistance(craft.pos.x, craft.pos.z) < spotTuning.eye + 600) { discover('spot.chorus'); reach('chorus') }
    } else { play('drifter'); discover('drifter.song') }
  }
  if (flying) {
    if (sim.rising > 18) {
      sim.timers.column += dt
      if (sim.timers.climbFrom === 0 || craft.boosting) sim.timers.climbFrom = craft.pos.y
      if (sim.timers.column > 1.5) discover('mote.sample')
      if (sim.timers.column > 3) reach('column')
      if (craft.pos.y - sim.timers.climbFrom > 1000) discover('mote.ride')
    } else if (sim.rising < 5) { sim.timers.column = Math.max(0, sim.timers.column - dt); sim.timers.climbFrom = 0 }
    if (craft.fold > 0.8 && sim.speed > 300) { reach('dive'); sim.timers.soar = craft.pos.y }
    if (craft.fold < 0.3 && craft.pos.y > sim.timers.soar + 260 && craft.vel.y > 5) reach('soar')
    if (goals[g.goal].id === 'find' && sim.giants[0].roll === 0) reach('find')
    if (craft.hull <= 0 && sim.dying === 0) { sim.dying = 1.6; play('bump', undefined, 1) }
  }
  if (sim.dying > 0) { sim.dying -= dt; if (sim.dying <= 0) { sim.dying = 0; recover() } }
  sim.shake = Math.max(0, sim.shake - dt * 1.4)
  if (craft.load > 1.02 && !sim.dock) sim.rumble.high = Math.max(sim.rumble.high, 0.25)
  if (craft.boosting) sim.rumble.low = Math.max(sim.rumble.low, 0.22)

  hudAt -= dt
  if (hudAt <= 0) {
    hudAt = 0.1
    g.set({
      hud: {
        speed: Math.round(sim.speed), height: Math.round(craft.pos.y / 10) * 10, layer: layerAt(craft.pos.y).name, heat: craft.heat, hull: craft.hull,
        overheated: craft.overheated, stall: craft.load > 1.05 && sim.speed < 105 && !sim.dock, ...moods(), canLand: canLand(), crushing: craft.pos.y < sim.mods.crush && !g.sandbox, docked: !!sim.dock && sim.dock.t === 1, rising: sim.rising,
      },
    })
  }
}

const easy = idleControls()
/** Behind the title screen the aircraft flies itself. */
function demo() {
  easy.roll = Math.sin(sim.time * 0.23) * 0.4
  easy.pitch = (900 - sim.craft.pos.y) * 0.0006 - attitude(sim.craft.quat).pitch * 0.6
  return easy
}

/** Where the current goal is, if it is a place. */
export function goalSpot(id: string): Vector3 | null {
  if (id === 'column') {
    const c = thermalsNear(sim.craft.pos.x, sim.craft.pos.z, 1)[0]
    return tmp2.set(c.x, Math.min(1800, Math.max(-800, sim.craft.pos.y)), c.z)
  }
  if (id === 'find' || id === 'photo' || id === 'call') return tmp2.copy(sim.giants[0].pos)
  if (id === 'land') return padSpot(sim.giants[0], tmp2)
  if (id === 'spot' || id === 'chorus') return tmp2.set(spotTuning.x, 1200, spotTuning.z)
  if (id === 'free' && sim.nearest.d > 9000) return tmp2.copy(sim.giants[0].pos)
  return null
}

export function goTo(place: 'herd' | 'spot' | 'haze' | 'brown' | 'storm' | 'dark') {
  const { craft } = sim
  sim.dock = null
  craft.heat = 0; craft.hull = 1; craft.quat.identity(); craft.vel.set(0, 0, -160)
  const g = sim.giants[0]
  if (place === 'herd') craft.pos.copy(g.pos).add(tmp.set(900, 450, 2300))
  else if (place === 'spot') craft.pos.set(spotTuning.x, 2600, spotTuning.z + 15000)
  else craft.pos.y = { haze: 4600, brown: -2700, storm: -5800, dark: -8300 }[place]
  sim.hunt.timer = 0
}
craftStart()
function craftStart() { sim.craft.pos.copy(start) }
