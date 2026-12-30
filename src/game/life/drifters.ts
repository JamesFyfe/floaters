import { Vector3 } from 'three'
import { lightTuning as L } from '../../config/tuning.ts'
import { useGame } from '../../state/store.ts'
import { goals } from '../guide.ts'
import { glowOf } from '../light.ts'
import { bellyDepth, halfWidth } from '../giantShape.ts'
import { discover, fromGiant, play, sim, type Drifter, type Giant } from '../sim.ts'
import { present } from './giants.ts'
import { chance, clamp, ease, eat, findFood, spark } from './world.ts'

/**
 * Drifters are the children: they play, steal, sleep in a heap, and hide behind the nearest Giant.
 * Each picks something to do for a while, then something else.
 */
const want = new Vector3(), tmp = new Vector3(), fly = new Vector3()

/** Under a Giant's great fins, tucked in against her belly. */
export function shelterOf(g: Giant, d: Drifter, to: Vector3) {
  const side = d.slot.x > 0 ? 1 : -1, u = 0.42 + (d.phase % 1) * 0.16
  return fromGiant(g, side * (halfWidth(u) * 0.75 + 70 + (d.phase * 37) % 110), -bellyDepth(u) * 0.8 - 40 - (d.phase * 53) % 90, -1500 + u * 3000, to)
}
export function free(d: Drifter) { return d.alive && d.act !== 'caught' && d.act !== 'stuck' }

// A captive belongs to the herd only once it is free. It is already grown.
export function joinHerd(newborn: boolean) {
  const { journey, set, screen } = useGame.getState()
  if (screen === 'fly') set({ journey: { ...journey, young: journey.young + 1, bornToday: journey.bornToday + Number(newborn) } })
}

/** Brings a new one into the world. Returns its place in the list, or -1 if the sky is full. */
export function born(at: Vector3, captive = false) {
  const i = sim.drifters.findIndex((d) => !d.alive)
  if (i < 0) return -1
  const d = sim.drifters[i]
  d.alive = true; d.pos.copy(at); d.vel.set((chance() - 0.5) * 40, 10 + chance() * 25, (chance() - 0.5) * 40)
  d.act = 'home'; d.until = sim.time + 20; d.joined = 0; d.bored = 30; d.knows = false; d.friend = useGame.getState().friends; d.flip = 1; d.glow = 1
  d.size = (captive ? 14 : 9) + chance() * 6; d.grown = 0.25
  counted.delete(d)
  if (!captive) joinHerd(true)
  // The nearest Giant is as good a mother as any.
  let best = 1e9
  sim.giants.forEach((g, k) => { if (!g.absent && !g.still && g.doing !== 'fall' && g.pos.distanceTo(at) < best) { best = g.pos.distanceTo(at); d.home = k } })
  return i
}

function choose(d: Drifter, i: number) {
  const { time, day, craft } = sim
  const g = sim.giants[d.home]
  const roll = chance()
  d.buddy = -1
  d.until = time + 14 + chance() * 22
  if (day.night > 0.55) { d.act = 'sleep'; d.until = time + 30; return }
  if (roll < 0.3) {
    const mate = sim.drifters.findIndex((o, k) => k !== i && free(o) && o.act === 'home' && o.home === d.home && o.pos.distanceTo(d.pos) < 1500)
    if (mate >= 0) { d.act = 'tag'; d.buddy = mate; const o = sim.drifters[mate]; o.act = 'tag'; o.buddy = i; o.until = d.until; d.phase += 0.001; return }
  }
  if (roll < 0.55 && sim.floaters.some((f) => f.pos.distanceTo(d.pos) < 5200)) { d.act = 'steal'; d.until = time + 40; return }
  if (roll < 0.75) { d.act = 'surf'; return }
  if (sim.timers.lost <= 0 && g.pos.distanceTo(craft.pos) < 9000 && !sim.drifters.some((o) => o.alive && o.act === 'lost')) {
    sim.timers.lost = 260
    d.act = 'lost'; d.until = time + 400
    return
  }
  d.act = 'home'
}

const counted = new WeakSet<Drifter>()
const journeyGoal = goals.findIndex(g => g.id === 'journey')
// A catch is final before the pilot can rest, even while the bell is still sinking.
export function capture(d: Drifter) {
  if (counted.has(d)) return true
  const { journey, set, sandbox, goal, screen } = useGame.getState()
  if (screen !== 'fly' || sandbox || goal < journeyGoal || !journey.young) {
    d.act = 'home'
    return false
  }
  counted.add(d)
  d.act = 'caught'
  d.until = sim.time + 60
  set({ journey: { ...journey, young: journey.young - 1, lostToday: journey.lostToday + 1 } })
  return true
}

export function stepDrifters(dt: number) {
  const { craft, time, day, hunt } = sim
  sim.timers.lost -= dt
  const glow = glowOf()
  let close = 0
  const rude = craft.boosting || sim.speed > 285
  sim.drifters.forEach((d, i) => {
    if (!d.alive) return
    const away = tmp.copy(d.pos).sub(craft.pos), dist = away.length()
    const g = sim.giants[d.home], prey = hunt.mode === 'strike' && hunt.prey === i
    d.bored = Math.max(0, d.bored - dt)
    d.grown = Math.min(1, d.grown + dt * 0.006)
    d.flip = Math.min(1, d.flip + dt * 0.7)
    if (d.act === 'stuck') { d.glow = ease(d.glow, 0.25 + 0.5 * Math.max(0, Math.sin(time * 3 + d.phase)), 3, dt); d.vel.set(0, 0, 0); return }
    if (d.act === 'caught') {
      if (!capture(d)) return
      d.vel.lerp(want.set(0, -34, 0), 1 - Math.exp(-dt * 0.6))
      d.pos.addScaledVector(d.vel, dt)
      d.glow = ease(d.glow, 0, 0.8, dt)
      if (d.pos.y < -7000 || time > d.until + 120) { d.alive = false; d.pos.y = -30000 }
      return
    }
    if (rude && dist < 420 && d.bored <= 0 && !prey) { d.bored = (14 + (i % 5)) * (1.3 - d.friend); d.joined = 0; d.vel.addScaledVector(away.normalize(), 90); if (d.act === 'join' || d.act === 'dare') d.act = 'home' }
    // Those already flying with you stay in formation when the herd scatters.
    if (!d.joined && g.fear > 0.45 && d.act !== 'flee' && d.act !== 'hide' && present(g)) {
      d.act = 'flee'; d.joined = 0; d.until = time + 20
      const veil = sim.veils.find((v) => v.furl < 0.5 && v.pos.distanceTo(d.pos) < 4500)
      if (veil && i % 4 === 0 && !prey) d.act = 'hide'
    } else if ((d.act === 'flee' || d.act === 'hide') && g.fear < 0.25 && !prey && time > d.until) { d.act = 'home'; d.until = time + 6 }
    const scared = d.act === 'flee' || d.act === 'hide'
    const joins = d.bored <= 0 && dist < (d.act === 'lost' ? 1600 : 900 + 500 * d.friend) + glow * L.joinRange && !sim.dock && !scared && sim.speed < 285 && day.night < 0.55 + 0.4 * d.friend + (d.act === 'lost' ? 1 : 0)
    let top = 75, sharp = 1.3
    if (joins) {
      d.joined += dt
      const was = d.act
      if (was !== 'dare' && was !== 'lost') d.act = 'join'
      if (was === 'lost' && present(g) && d.pos.distanceTo(g.pos) < 1500 * g.scale + 500) {
        d.act = 'home'; d.until = time + 20; d.friend = 1; d.bored = 20
        discover('drifter.home')
        play('drifter', d.pos)
        g.trust = Math.min(1, g.trust + 0.12); g.mood = Math.min(1, g.mood + 0.2)
        spark('gold', d.pos, 30, { n: 40, life: 5, kick: 20 })
      }
      want.copy(d.slot).applyQuaternion(craft.quat).add(craft.pos)
      top = Math.max(120, sim.speed + 55)
      // Now and then one darts off, looks back, and waits for you to catch it.
      if (d.act === 'join' && d.joined > 12 && chance() < dt * 0.05 * (0.4 + d.friend) && !sim.drifters.some((o) => o.act === 'dare')) { d.act = 'dare'; d.until = time + 24; d.buddy = 0; play('drifter', d.pos) }
      if (d.act === 'dare') {
        fly.copy(craft.vel).normalize()
        const s = Math.sin(time * 0.8 + d.phase)
        want.copy(craft.pos).addScaledVector(fly, 330).add(tmp.set(-fly.z, 0, fly.x).multiplyScalar(s * 150)).add(tmp.set(0, Math.cos(time * 1.1 + d.phase) * 60, 0))
        // It gives you a chance: quick at first, then slower and slower.
        top = sim.speed + clamp((d.until - time - 10) * 4, -28, 60); sharp = 2
        if (dist < 34 + d.size) {
          d.act = 'join'; d.friend = Math.min(1, d.friend + 0.3); d.flip = -0.1
          spark('teal', d.pos, 12, { n: 40, life: 3, kick: 22 })
          discover('drifter.game'); play('drifter', d.pos)
        } else if (time > d.until) d.act = 'join'
      }
      if (d.joined > 70 + 60 * d.friend + glow * L.joinSeconds) { d.bored = 40; d.joined = 0; if (d.act !== 'lost') d.act = 'home' }
      d.friend = Math.min(1, d.friend + dt * 0.004)
      if (dist < 240) close++
    } else {
      d.joined = 0
      if (d.act === 'join' || d.act === 'dare') { d.act = 'home'; d.until = time + 8 }
      if (!scared && time > d.until) choose(d, i)
      const a = time * 0.05 + i * 1.7
      switch (d.act) {
        case 'flee':
          shelterOf(g, d, want)
          top = prey ? 118 : 135; sharp = 1.6
          // The one they have picked dodges as it runs.
          if (prey && hunt.lucky) top = 84
          if (prey) want.add(tmp.set(Math.sin(time * 1.3) * 160, Math.cos(time * 1.7) * 110, 0))
          break
        case 'hide': {
          const v = sim.veils.reduce((b, o) => (o.pos.distanceTo(d.pos) < b.pos.distanceTo(d.pos) ? o : b))
          want.set(v.pos.x + Math.cos(v.yaw) * (i % 5 - 2) * 120, v.pos.y - 40, v.pos.z - Math.sin(v.yaw) * (i % 5 - 2) * 120); top = 130
          if (dist < 900 && d.pos.distanceTo(want) < 300) discover('veil.hide')
          break
        }
        case 'sleep':
          // One warm heap below the fins, breathing together.
          fromGiant(g, 470 + Math.cos(i * 2.4) * (30 + i * 5), -170 + Math.sin(i * 1.9) * 60, 60 + Math.sin(i * 2.4) * (30 + i * 5), want)
          if (d.joined === 0 && dist < 700 && d.pos.distanceTo(want) < 120) discover('drifter.sleep')
          top = 90
          break
        case 'tag': {
          const o = sim.drifters[d.buddy]
          if (!o || !free(o) || o.act !== 'tag') { d.act = 'home'; break }
          const chases = Math.floor(time / 7 + (Math.min(i, d.buddy) % 5)) % 2 === (i < d.buddy ? 0 : 1)
          if (chases) { want.copy(o.pos); top = 104; sharp = 1.8 }
          else { want.copy(o.pos).sub(d.pos).multiplyScalar(-1).setLength(260).add(d.pos).lerp(fromGiant(g, Math.cos(a * 4) * 800, 420 + Math.sin(a * 5) * 160, Math.sin(a * 4) * 900, tmp), 0.45); top = 96; sharp = 1.6 }
          if (chases && d.pos.distanceTo(o.pos) < d.size + o.size + 18) { d.glow = o.glow = 1.8; if (o.flip >= 1) o.flip = 0 }
          break
        }
        case 'steal': {
          let f = sim.floaters[0]
          for (const o of sim.floaters) if (o.pos.distanceTo(g.pos) < f.pos.distanceTo(g.pos)) f = o
          const b = time * 0.06 + i * 2.1
          want.set(f.pos.x + Math.cos(b) * f.r * 1.15, f.pos.y - f.r * (0.9 + 0.35 * Math.sin(time * 0.31 + i)), f.pos.z + Math.sin(b) * f.r * 1.15)
          top = d.pos.distanceTo(want) > 900 ? 190 : 85
          if (d.pos.distanceTo(want) < 160 && chance() < dt * 0.6) spark('gold', d.pos, 10, { n: 3, life: 3 })
          if (dist < 900 && d.pos.distanceTo(want) < 200) discover('drifter.steal')
          break
        }
        case 'surf':
          // The air rolls off her tail in long waves.
          fromGiant(g, Math.sin(time * 0.35 + i) * 420, 60 + Math.sin(time * 0.9 + i * 1.3) * 130, 1750 + (i % 4) * 190, want); top = 105
          break
        case 'lost': {
          // It wanders far from the herd and calls. At night it will follow the light you leave.
          const b = d.phase * 9
          want.set(g.pos.x + Math.cos(b) * 5200, g.base + 250 + Math.sin(time * 0.2) * 100, g.pos.z + Math.sin(b) * 5200); top = 120
          if (day.night > 0.5) { const p = sim.trail.find((t) => t.distanceTo(d.pos) < 900); if (p) want.copy(sim.trail[Math.min(sim.trail.length - 1, sim.trail.indexOf(p) + 6)]) }
          if (dist < 5000 && chance() < dt * 0.12) { play('drifter', d.pos); d.glow = 2 }
          break
        }
        default: {
          want.set(Math.cos(a) * (620 + i * 22), 480 + (i % 5) * 60 + Math.sin(time * 0.2 + i) * 40, Math.sin(a) * 1100).multiplyScalar(Math.max(0.7, g.scale)).add(g.pos)
          // Breakfast, if there is some about.
          const food = day.dawn > 0.3 || i % 3 === 0 ? findFood(g.pos.x, g.pos.z, time, 3600) : null
          if (food && !g.orbit) { want.set(food.x + Math.cos(a * 3) * 190, 300 + (i % 6) * 210, food.z + Math.sin(a * 3) * 190); top = 95; if (d.pos.distanceTo(want) < 300) eat(food, time, dt * 0.0012) }
        }
      }
      if (d.pos.distanceTo(want) > 5000) top = 260
    }
    want.sub(d.pos)
    const l = want.length()
    want.multiplyScalar(Math.min(top, l * 0.9) / Math.max(l, 1))
    const pulse = 0.75 + 0.5 * Math.max(0, Math.sin(time * 1.5 + d.phase))
    d.vel.lerp(want, 1 - Math.exp(-dt * sharp * pulse))
    for (const o of sim.drifters) {
      if (o === d || !o.alive) continue
      const gap = d.size + o.size + 6
      tmp.copy(d.pos).sub(o.pos)
      const s = tmp.lengthSq()
      if (s < gap * gap && s > 0.01) d.vel.addScaledVector(tmp, (gap / Math.sqrt(s) - 1) * dt * 2)
    }
    if (dist < d.size + 8) d.vel.addScaledVector(tmp.copy(d.pos).sub(craft.pos).normalize(), 60 * dt * 10)
    d.pos.addScaledVector(d.vel, dt)
    d.glow += ((d.act === 'dare' ? 1.5 : d.act === 'lost' ? 0.8 : d.joined > 0 ? 1 : scared ? 0.08 : d.act === 'sleep' ? 0.16 + 0.1 * Math.sin(time * 0.8) : d.bored > 0 ? 0.1 : 0.45) - d.glow) * dt * 2
  })
  sim.timers.formation = close >= 3 ? sim.timers.formation + dt : Math.max(0, sim.timers.formation - dt)
  if (sim.timers.formation > 10) discover('drifter.formation')
  teach(dt)
}

/** One who has your trick shows it to one who hasn't, with or without you there. */
function teach(dt: number) {
  const { timers, craft } = sim
  timers.teach -= dt
  if (timers.teach > 0) return
  timers.teach = 9 + chance() * 8
  for (const d of sim.drifters) {
    if (!free(d) || !d.knows || d.joined > 0 || d.flip < 1 || d.act === 'sleep' || d.act === 'flee') continue
    const o = sim.drifters.find((x) => free(x) && !x.knows && x.joined === 0 && x.act !== 'sleep' && x.pos.distanceTo(d.pos) < 600)
    if (!o) continue
    d.flip = 0; o.flip = -0.7; o.knows = true
    if (d.pos.distanceTo(craft.pos) < 1600) discover('drifter.teach')
    break
  }
  const best = Math.round(Math.max(...sim.drifters.map((d) => (d.alive ? d.friend : 0))) * 5) / 10
  if (best > useGame.getState().friends) useGame.getState().set({ friends: best })
}
