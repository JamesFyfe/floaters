import { Euler, Vector3 } from 'three'
import { herdTuning, journeyTuning, spotTuning } from '../../config/tuning.ts'
import { goals } from '../guide.ts'
import { useGame } from '../../state/store.ts'
import { backHeight, eyeSpot, giantHalf, skinDistance } from '../giantShape.ts'
import { discover, play, reach, sim, sing, toGiant, type Giant } from '../sim.ts'
import { chance, clamp, ease, eat, findFood, spark, wrapAngle } from './world.ts'

/**
 * Giants are the minds of the sky. Each decides for herself: travel, feed, close ranks, sleep or mourn.
 * The Skimmers on her back are moved by the numbers kept here.
 */
const asleepYaw = 1.2
const local = new Vector3(), tmp = new Vector3(), tmp2 = new Vector3(), e = new Euler(), out = { x: 0, y: 0, z: 0 }

export const present = (g: Giant) => g.awake && !g.absent && !g.still && g.doing !== 'fall'
/** The Giants close enough to count as one herd, and the middle of them. */
export function herdOf(g: Giant, reach = 9000) {
  const list = sim.giants.filter((o) => present(o) && o.pos.distanceTo(g.pos) < reach)
  const mid = new Vector3()
  for (const o of list) mid.add(o.pos)
  if (list.length) mid.divideScalar(list.length)
  return { list, mid }
}
/** Trust is saved with the game, but only when it has really changed. */
let savedAt = 0
function saveTrust() {
  if (sim.time < savedAt && savedAt - sim.time <= 10) return
  savedAt = sim.time + 10
  const { trust, set } = useGame.getState()
  if (sim.giants.some((g) => Math.abs((trust[g.name] ?? 0.35) - g.trust) > 0.04)) set({ trust: Object.fromEntries(sim.giants.map((g) => [g.name, Math.round(g.trust * 100) / 100])) })
}
export function scare(g: Giant, much: number) {
  g.mood = Math.max(0, g.mood - much)
  g.trust = Math.max(0, g.trust - much * 0.35)
}

/** Where one flock of Skimmers is, for photographs. The shader works out the same path. */
export function skimmerSpot(g: Giant, flock: number, to: Vector3) {
  const t = sim.time + g.phase * 9, turn = (flock % 2) * 2 - 1
  const a = t * (0.075 + 0.012 * (flock % 3)) * turn + flock * 2.4
  to.set(Math.cos(a) * (640 + 130 * (flock % 4)), 330 + 210 * Math.sin(a * 1.7 + flock) + 60 * (flock % 3), Math.sin(a) * (1050 + 150 * (flock % 5)) - 150)
  return to.multiplyScalar(g.scale).applyAxisAngle(up, g.yaw).add(g.pos)
}
const up = new Vector3(0, 1, 0)

function steer(g: Giant, dt: number) {
  const { time, day, hunt, fall } = sim
  const sx = g.pos.x - spotTuning.x, sz = g.pos.z - spotTuning.z, sd = Math.hypot(sx, sz)
  let aim = asleepYaw, speed = g.awake ? 1 : 0.15, turn = 0.035, height = g.base
  const circle = (x: number, z: number, r: number) => {
    const dx = g.pos.x - x, dz = g.pos.z - z, d = Math.hypot(dx, dz), pull = clamp((d - r) / 500, -1.2, 1.2)
    return Math.atan2(-(-dz - dx * pull), -(dx - dz * pull))
  }
  if (g.doing === 'fall') return { aim: g.yaw + 0.02, speed: 0.12, turn: 0.02, height: g.pos.y }
  if (!g.awake) return { aim, speed, turn, height }
  aim = Math.atan2(sx, sz) + Math.sin(time * 0.011 + g.phase) * 0.22
  const { goal, journey } = useGame.getState()
  const travelling = journey.giants[g.name] && journey.day < journeyTuning.days
  // An arriving Giant is still on the way through the wall until she reaches the eye.
  if (!travelling && !g.orbit && sd < spotTuning.eye) g.orbit = 1500 + g.scale * 1000

  const elder = sim.giants[sim.giants.length - 1]
  const { list, mid } = herdOf(g)
  const hunted = (hunt.mode === 'strike' || hunt.mode === 'stalk') && list.includes(sim.giants[hunt.herd]) && g.fear > 0.35
  if (fall.on && elder.pos.y > -2500 && elder.pos.distanceTo(g.pos) < 12000) {
    // They circle her as she sinks, for as long as they can bear the heat.
    g.doing = 'mourn'
    aim = circle(elder.pos.x, elder.pos.z, 2300 + g.scale * 500); speed = 1.5; turn = 0.12
    height = clamp(elder.pos.y + 500, -900, g.base + 500)
  } else if (hunted) {
    g.doing = 'guard'
    if (!g.orbit && list.length > 1) { aim = circle(mid.x, mid.z, 1500); turn = 0.11 }
    speed = 1.7
  } else if (day.night > 0.6) {
    g.doing = 'sleep'
    if (!g.orbit && list.length > 1) aim = g.pos.distanceTo(mid) > 2400 ? Math.atan2(g.pos.x - mid.x, g.pos.z - mid.z) : aim
    speed = 0.45
  } else {
    g.doing = 'travel'
    if (!g.orbit) {
      const food = findFood(g.pos.x, g.pos.z, time, 5200)
      if (food) {
        const dx = food.x - g.pos.x, dz = food.z - g.pos.z, d = Math.hypot(dx, dz), to = Math.atan2(-dx, -dz)
        // Only what lies roughly ahead is worth turning for.
        if (Math.abs(wrapAngle(to - g.yaw)) < 1.5) { aim = to; turn = 0.06; g.doing = 'feed' }
        if (d < 1500 * g.scale) { eat(food, time, dt * 0.02 * g.scale); g.doing = 'feed'; speed = 0.8 }
      }
    }
  }
  if (g.orbit && g.doing !== 'mourn') aim = circle(spotTuning.x, spotTuning.z, g.orbit)
  if (travelling && (goals[goal].id === 'journey' || sd < spotTuning.edge) && g.doing !== 'mourn') {
    const z = sim.stage.z - journeyTuning.roam + (journey.giants[g.name]?.faltering ? journeyTuning.lag : 0)
    if (g.doing !== 'feed' || Math.hypot(g.pos.x - sim.stage.x, g.pos.z - z) > journeyTuning.roam * 1.4) {
      aim = circle(sim.stage.x, z, journeyTuning.roam)
      turn = 0.09
    }
  }
  // She keeps what she has learned about you.
  const { craft } = sim, dx = craft.pos.x - g.pos.x, dz = craft.pos.z - g.pos.z, d = Math.hypot(dx, dz)
  if (g.trust > 0.65 && g.mood > 0.6 && d < 1300 && !hunted) speed *= 0.55
  else if (g.trust < 0.16 && d < 2600 && !g.orbit) { aim = Math.atan2(dx, dz); turn = 0.07; speed = Math.max(speed, 1.4) }
  return { aim, speed, turn: g.orbit ? 0.16 : turn, height }
}

export function stepGiants(dt: number) {
  const { craft, time, day, hunt } = sim
  sim.nearest.d = 1e9
  sim.nearest.giant = null
  for (const g of sim.giants) {
    if (g.absent || g.still) continue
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
    const falling = g.doing === 'fall'
    const { aim, speed, turn, height } = steer(g, dt)
    g.yaw += wrapAngle(aim - g.yaw) * Math.min(1, dt * turn)
    // Fear comes from the flock, a moment after they see it, and goes slowly.
    const near = hunt.mode === 'stalk' || hunt.mode === 'strike' ? Math.min(...sim.hunters.map((h) => h.pos.distanceTo(g.pos))) : 1e9
    const seen = near < 1300 + 1500 * g.scale && !falling
    if (seen && g.burst < 0.2) { play('flutter', g.pos); if (craft.pos.distanceTo(g.pos) < 3500) discover('skimmer.alarm') }
    g.burst = ease(g.burst, seen ? 1 : 0, seen ? 1.6 : 0.09, dt)
    g.fear = ease(g.fear, g.burst > 0.7 ? 1 : 0, g.burst > 0.7 ? 0.4 : 0.06, dt)
    g.settle = ease(g.settle, day.night > 0.5 && !seen && g.roll === 0 && g.spin === 0 ? 1 : 0, 0.12, dt)
    g.gather = ease(g.gather, day.dusk * (seen ? 0 : 1), 0.14, dt)
    const alarm = Math.max(0, 0.32 - g.mood) * 3
    // Turning over to scratch, when all is well and nobody is on her back.
    if (g.spin > 0) {
      g.spin = Math.max(0, g.spin - dt * (0.12 + 0.42 * Math.sin((g.spin / (Math.PI * 2)) * Math.PI)))
      if (chance() < dt * 40) {
        const z = (chance() - 0.5) * 2200
        tmp.set((chance() - 0.5) * 300, backHeight((z + giantHalf) / 3000) + 15, z).multiplyScalar(g.scale).applyQuaternion(g.quat).add(g.pos)
        spark('gold', tmp, 25, { n: 3, life: 26, size: 9, kick: 12, vel: tmp2.copy(g.vel).multiplyScalar(0.3) })
      }
      if (craft.pos.distanceTo(g.pos) < 4500 && g.spin < 4) discover('giant.scratch')
    }
    const sink = height + (falling ? 0 : Math.sin(t * 0.07) * 130 - alarm * 420 - day.night * 160)
    // Nose up as she climbs and down as she sinks, and a slow lean from side to side.
    const sag = falling ? Math.min(0.5, sim.fall.t * 0.003) : 0
    e.set(Math.cos(t * 0.07 - 0.5) * 0.075 * (g.awake ? 1 : 0.3) - sag * 0.7, g.yaw, g.roll + g.spin + Math.sin(t * 0.11) * 0.075 + sag, 'YXZ')
    g.quat.setFromEuler(e)
    g.vel.set(-Math.sin(g.yaw), 0, -Math.cos(g.yaw)).multiplyScalar(herdTuning.speed * speed * (1 + alarm * 0.6))
    g.vel.y = falling ? -Math.min(26, 6 + sim.fall.t * 0.25) : clamp((sink - g.pos.y) * 0.12, -45, 45)
    for (const o of sim.giants) {
      if (o === g || o.absent || o.still || !o.awake) continue
      // Room for each: they slide apart before their fins touch.
      const dx = g.pos.x - o.pos.x, dz = g.pos.z - o.pos.z, d = Math.hypot(dx, dz) || 1, room = 1150 * (g.scale + o.scale)
      if (d < room && Math.abs(g.pos.y - o.pos.y) < 420 * (g.scale + o.scale)) { const k = (1 - d / room) * 40; g.vel.x += (dx / d) * k; g.vel.z += (dz / d) * k }
    }
    g.pos.addScaledVector(g.vel, dt)
    // Those told to join in are counting up from below zero, and their voice comes with their light.
    if (g.sang < 0 && g.sang + dt >= 0 && craft.pos.distanceTo(g.pos) < 9000) sing(g, 0.5)
    g.sang += dt
    const home = useGame.getState().journey.giants[g.name]
    const glow = home ? home.light / journeyTuning.maxLight : 0.25 + g.mood * 0.75
    g.glow += ((falling ? 0.04 : g.awake ? glow : 0.02) - g.glow) * dt * 0.5
    if (falling) { g.eye = Math.max(0, g.eye - dt * 0.012); g.mood = 0.5 }

    toGiant(g, craft.pos, local)
    const d = skinDistance(local.x, local.y, local.z, t, out) * g.scale
    g.look.copy(local).normalize()
    if (d < sim.nearest.d && !falling) { sim.nearest.d = d; sim.nearest.giant = g }
    if (d < herdTuning.notice && g.awake && !sim.dock && !falling) {
      let m = 0
      if (craft.boosting && d < 900) { m -= herdTuning.scareBoost; g.trust = Math.max(0, g.trust - dt * 0.012) }
      else if (sim.speed > herdTuning.gentleSpeed + 60 && d < 500) m -= herdTuning.scareFast
      else if (sim.speed < herdTuning.gentleSpeed) {
        m += herdTuning.calmRate * (1.6 - d / herdTuning.notice) * (0.7 + g.trust)
        g.trust = Math.min(1, g.trust + dt * 0.0022)
      }
      if (g.trust > 0.75) discover('giant.trust')
      g.mood = clamp(g.mood + m * dt)
    } else g.mood += (0.3 + 0.45 * g.trust - g.mood) * herdTuning.drift * dt
    if (g.fear > 0.3) g.mood = Math.max(0.36, g.mood - dt * 0.03 * g.fear)
    // The flock takes you in if you match their pace.
    const beside = d < 620 && sim.speed < 190 && !craft.boosting && !sim.dock && g.settle < 0.3 && g.burst < 0.3 && g.awake && g.roll === 0
    g.join = ease(g.join, beside ? 1 : 0, beside ? 0.22 : 0.9, dt)
    if (g.join > 0.85) discover('skimmer.flock')
    if (g.gather > 0.8 && craft.pos.distanceTo(g.pos) < 3000) discover('skimmer.gather')
    if (g.doing === 'guard' && craft.pos.distanceTo(g.pos) < 3500 && g.fear > 0.7) discover('giant.ring')
    if (g.doing === 'mourn' && craft.pos.distanceTo(g.pos) < 5000) discover('giant.mourn')

    if (sim.dock) continue
    if (d < 9) {
      tmp.set(out.x, out.y, out.z).applyQuaternion(g.quat)
      craft.pos.addScaledVector(tmp, 9 - d)
      const into = -tmp2.copy(craft.vel).sub(g.vel).dot(tmp)
      if (into > 0) {
        craft.vel.addScaledVector(tmp, into * 1.25)
        if (into > 22) {
          const hit = Math.min(1, into / 180)
          scare(g, herdTuning.scareBump * hit)
          if (!useGame.getState().sandbox) craft.hull = Math.max(0, craft.hull - hit * 0.35)
          sim.shake = Math.max(sim.shake, hit)
          sim.rumble.low = sim.rumble.high = hit
          play('bump', undefined, hit)
        }
      }
    }
    // Close along the back: warm air, and a page in the guide.
    if (g.awake && g.roll === 0 && d < 170 && local.y > 0 && Math.abs(local.z) < giantHalf * 0.8 && !falling) {
      sim.wind.y += 24 * (1 - d / 170) * g.mood
      sim.timers.ride += dt
      if (sim.timers.ride > 9) discover('giant.ride')
    }
    if (g.eye > 0.8 && Math.hypot(Math.abs(local.x) - eyeSpot.x, local.y - eyeSpot.y, local.z - eyeSpot.z) * g.scale < 380) discover('giant.eye')
  }
  sing_(dt)
  saveTrust()
  if (sim.nearest.d > 170) sim.timers.ride = Math.max(0, sim.timers.ride - dt)
}

/** By day one sings now and then. By night the whole herd does, largest first, and something answers. */
function sing_(dt: number) {
  const { timers, craft, day, time } = sim
  timers.song -= dt
  if (timers.song <= 0) {
    const able = sim.giants.filter((g) => present(g) && g.roll === 0 && g.mood > 0.3 && g.sang > 15 && craft.pos.distanceTo(g.pos) < 10000).sort((a, b) => b.scale - a.scale)
    timers.song = (day.night > 0.6 ? 62 : 28) + chance() * 30
    if (day.night > 0.6 && able.length > 1) chorus(able)
    else if (able.length) { const g = able[Math.floor(chance() * able.length)]; g.sang = 0; sing(g, 0.6) }
  }
  timers.spin -= dt
  if (timers.spin <= 0) {
    timers.spin = 200 + chance() * 260
    const able = sim.giants.filter((g) => present(g) && g.roll === 0 && g.mood > 0.45 && g.doing === 'travel' && sim.dock?.giant !== g && craft.pos.distanceTo(g.pos) < 9000)
    // Only with clear air all round, and never with someone coming in to land.
    const g = able.find((o) => o !== sim.nearest.giant || sim.nearest.d > 700)
    if (g && !sim.dock) g.spin = Math.PI * 2
  }
  if (sim.below.answer > 0 && time > sim.below.answer) {
    sim.below.answer = 0; sim.below.risen = 1
    play('deep')
    sim.rumble.low = Math.max(sim.rumble.low, 0.6)
    discover('below.answer')
  }
}
export function chorus(able: Giant[]) {
  able.forEach((g, i) => { g.sang = i ? -2.3 * i : 0; if (!i) sing(g, 0.8) })
  sim.below.answer = sim.time + 9 + able.length * 2.3
}

