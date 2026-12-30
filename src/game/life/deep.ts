import { Euler, Vector3 } from 'three'
import { lightTuning as L } from '../../config/tuning.ts'
import { gain } from '../light.ts'
import { attitude } from '../flight.ts'
import { discover, play, sim } from '../sim.ts'
import { canyonOpen, thermalsNear } from '../sky.ts'
import { chance, clamp, ease, eat, spark, wrapAngle } from './world.ts'

/** Lamps clean up what falls, and talk in light. Under them is the one nobody has seen whole. */
const tmp = new Vector3(), want = new Vector3(), e = new Euler()

let listening: typeof sim.beam | undefined, answer: number[] = [], quietUntil = 0
function matches(presses: number[]) {
  if (presses.length !== answer.length) return false
  for (let i = 1; i < answer.length; i++) {
    const gap = answer[i] - answer[i - 1]
    if (Math.abs(presses[i] - presses[i - 1] - gap) > gap * L.lampTolerance + 1e-8) return false
  }
  return true
}

function stepLamps(dt: number) {
  const { craft, time, day, beam, below, fall, flash } = sim
  const { heading } = attitude(craft.quat)
  const elder = sim.giants[sim.giants.length - 1]
  const feast = fall.on && elder.pos.y < -2200
  // They listen until you stop, then give the rhythm back with one beat more.
  beam.power = Math.max(0, beam.power - dt * 3)
  const { presses } = beam
  if (listening !== beam) { listening = beam; answer = []; quietUntil = 0 }
  if (beam.replay.length && time > beam.from + beam.replay[beam.replay.length - 1] + 1) {
    answer = beam.replay
    beam.replay = []
    discover('lamp.talk')
  }
  if (time < quietUntil) presses.length = 0
  if (presses.length && time - presses[presses.length - 1] > L.lampPause) {
    const lamp = sim.lamps.find(l => l.pos.distanceTo(craft.pos) < L.lampRange)
    if (lamp && matches(presses)) {
      quietUntil = time + L.lampWait
      gain(L.lampReward, craft.pos, 'lamps')
      for (const l of sim.lamps) {
        l.lit = 3.2
        spark('gold', l.pos, 90, { n: 48, life: 5, kick: 55, size: 10 })
      }
      play('lamp', lamp.pos)
    } else if (lamp) {
      const first = presses[0], last = presses[presses.length - 1] - first, gap = presses.length > 1 ? last / (presses.length - 1) : 0.7
      beam.replay = [...presses.map((p) => p - first), last + gap]
      beam.from = time + 0.8
    }
    answer = []
    presses.length = 0
  }
  let beside = false
  sim.lamps.forEach((l, i) => {
    const lead = sim.lamps[0]
    if (craft.pos.y < -3800 && Math.hypot(l.pos.x - craft.pos.x, l.pos.z - craft.pos.z) > 9000) {
      const a = heading - 0.35 + i * 0.1
      l.pos.set(craft.pos.x + Math.sin(a) * (2600 + i * 420), -6300 - (i % 3) * 180, craft.pos.z - Math.cos(a) * (2600 + i * 420))
      l.yaw = i ? lead.yaw : heading + 1.2
    }
    const fear = below.risen > 0.35 ? 1 : 0
    let speed = 42 + fear * 40, height = -6300 - (i % 3) * 170 + day.night * 1500 + fear * 900
    if (feast) {
      // A city gathers round her.
      const a = time * 0.03 + i * 0.9
      want.set(elder.pos.x + Math.cos(a) * (1300 + (i % 3) * 260), 0, elder.pos.z + Math.sin(a) * (1300 + (i % 3) * 260))
      height = Math.min(-3600, elder.pos.y - 250 + (i % 4) * 190)
      speed = l.pos.distanceTo(elder.pos) > 2500 ? 150 : 60
    } else if (i === 0) {
      want.set(l.pos.x - Math.sin(l.yaw + Math.sin(time * 0.03) * 0.5) * 1000, 0, l.pos.z - Math.cos(l.yaw + Math.sin(time * 0.03) * 0.5) * 1000)
    } else {
      // Nose to tail, a long slow line.
      const f = sim.lamps[i - 1]
      want.set(f.pos.x + Math.sin(f.yaw) * 620, 0, f.pos.z + Math.cos(f.yaw) * 620)
      const d = Math.hypot(want.x - l.pos.x, want.z - l.pos.z)
      speed = clamp(d * 0.12 + 30, 34, 120)
    }
    l.yaw += clamp(wrapAngle(Math.atan2(l.pos.x - want.x, l.pos.z - want.z) - l.yaw), -0.6, 0.6) * dt * 0.35
    l.vel.set(-Math.sin(l.yaw) * speed, clamp((height + Math.sin(time * 0.1 + i) * 60 - l.pos.y) * 0.05, -30, 45), -Math.cos(l.yaw) * speed)
    l.pos.addScaledVector(l.vel, dt)
    e.set(clamp(l.vel.y / 120, -0.4, 0.4) + Math.sin(time * 0.06 + i) * 0.06, l.yaw, 0, 'YXZ')
    l.quat.setFromEuler(e)
    // Lightning wakes their lights, head to tail and down the line. When the one below is near they go out.
    const strike = flash.power > 0.2 && Math.hypot(flash.x - l.pos.x, flash.z - l.pos.z) < 6000
    if (strike) l.lit = Math.max(l.lit, 1.6)
    if (beam.replay.length) for (const b of beam.replay) { const t = time - beam.from - b - i * 0.07; if (t > 0 && t < 0.16) { if (l.lit < 2 && i === 0) play('lamp', l.pos); l.lit = 3.2 } }
    l.lit = Math.max(0, l.lit - dt * (l.lit > 2 ? 6 : 0.35))
    l.dark = ease(l.dark, fear, fear ? 0.8 : 0.12, dt)
    if (l.dark > 0.8 && l.pos.distanceTo(craft.pos) < 3000) discover('lamp.dark')
    l.glow = (0.75 + l.lit) * (1 - 0.97 * l.dark)
    // Their spores go up, and are next week's Motes.
    if (craft.pos.y < -2500 && chance() < dt * 1.2) {
      spark('teal', tmp.copy(l.pos).add(want.set((chance() - 0.5) * 60, 40, (chance() - 0.5) * 120)), 14, { n: 3, life: 24, size: 5, vel: want.set(0, 26, 0) })
      if (chance() < 0.3) for (const t of thermalsNear(l.pos.x, l.pos.z, 1)) eat(t, time, -0.05)
    }
    if (l.pos.distanceTo(craft.pos) < 520) beside = true
    if (feast && l.pos.distanceTo(elder.pos) < 1900 && craft.pos.distanceTo(elder.pos) < 4500) discover('lamp.feast')
  })
  sim.timers.lamp = beside ? sim.timers.lamp + dt : 0
  if (sim.timers.lamp > 7) discover('lamp.follow')

  // Now and then every Lamp for miles lights at once.
  const { city } = sim
  if (craft.pos.y < -4300) city.next -= dt
  if (city.next <= 0) { city.next = 170 + chance() * 160; cityLights() }
  city.left = Math.max(0, city.left - dt)
  city.power = ease(city.power, city.left > 0 ? 1 : 0, 0.7, dt)
  if (city.power > 0.8 && craft.pos.y < -4300) discover('lamp.city')
}
export function cityLights() {
  const { city, craft } = sim, { heading } = attitude(craft.quat)
  city.left = 14
  city.x = craft.pos.x + Math.sin(heading) * 2600; city.z = craft.pos.z - Math.cos(heading) * 2600
}

function stepBelow(dt: number) {
  const { craft, below: b, day } = sim
  b.pos.x += (craft.pos.x + 1500 - b.pos.x) * dt * 0.02
  b.pos.z += (craft.pos.z - 2500 - b.pos.z) * dt * 0.02
  // It turns, so slowly that you may only see it afterward, until it faces you.
  const deep = craft.pos.y < -6500
  if (deep) b.yaw += wrapAngle(Math.atan2(b.pos.x - craft.pos.x, b.pos.z - craft.pos.z) - b.yaw) * dt * 0.02
  b.risen = Math.max(0, b.risen - dt / 45)
  b.pos.y = ease(b.pos.y, -13800 + 1500 * Math.min(1, b.risen * 2), 0.12, dt)
  b.domeLeft = Math.max(0, b.domeLeft - dt)
  b.dome = ease(b.dome, b.domeLeft > 0 ? 1 : 0, 0.09, dt)
  if (b.dome > 0.6 && Math.hypot(b.domeAt.x - craft.pos.x, b.domeAt.z - craft.pos.z) < 14000 && craft.pos.y > -1500) discover('below.dome')
  if (day.night > 0.7 && b.domeLeft <= 0 && b.dome < 0.02 && chance() < dt / 900) raiseDome()
}
/** It comes up far enough to lift the clouds. */
export function raiseDome() {
  const { craft, below: b } = sim, { heading } = attitude(craft.quat)
  b.domeAt.set(craft.pos.x + Math.sin(heading) * 6500, 0, craft.pos.z - Math.cos(heading) * 6500)
  b.domeLeft = 55; b.risen = 1
  play('deep')
}

function stepLightning(dt: number) {
  const { craft, flash } = sim, { heading } = attitude(craft.quat)
  // Lightning lives below; from the cloud tops it is a flicker far down, best at night.
  flash.next -= dt * (1 + 2.5 * sim.storm.power)
  // A long wait begun in the calm air above is cut short on the way down.
  if (craft.pos.y < -7300) flash.next = Math.min(flash.next, 5)
  if (flash.next <= 0) {
    const deep = craft.pos.y < -3000
    flash.next = deep ? 1.6 + chance() * 5 : 9 + chance() * 16
    const y0 = deep ? Math.min(-4200 + 1700 * sim.storm.power, craft.pos.y + 350 - chance() * 900) : -4200 - chance() * 1500
    // Strike where it can be seen: of a few directions, take the one with the longest open view.
    let far = -1
    for (let k = 0; k < (deep ? 14 : 1); k++) {
      const a = heading + (chance() - 0.5) * 1.5, want = 1000 + chance() * (deep ? 2600 : 9000)
      let d = deep ? 300 : want
      while (deep && d < want && canyonOpen(craft.pos.x + Math.sin(a) * d, craft.pos.y, craft.pos.z - Math.cos(a) * d)) d += 150
      if (d <= far) continue
      far = d
      flash.x = craft.pos.x + Math.sin(a) * Math.max(250, d - 380)
      flash.z = craft.pos.z - Math.cos(a) * Math.max(250, d - 380)
    }
    flash.y = y0
    flash.flicker = 0.75
    play('thunder', tmp.set(flash.x, flash.y, flash.z))
    if (craft.pos.y < -7300) { sim.below.seen = 1; discover('below.seen') }
  }
  flash.flicker = Math.max(0, flash.flicker - dt)
  const f = flash.flicker
  flash.power = f > 0 ? (0.35 + 0.65 * Math.abs(Math.sin(f * 41) * Math.sin(f * 17 + 1))) * Math.min(1, f * 3.5) : 0
  sim.below.seen = Math.max(0, sim.below.seen - dt * 0.6)
}

export function stepDeep(dt: number) {
  stepLamps(dt)
  stepBelow(dt)
  stepLightning(dt)
}
