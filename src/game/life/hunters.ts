import { Euler, Quaternion, Vector3 } from 'three'
import { hunterTuning as H } from '../../config/tuning.ts'
import { goals } from '../guide.ts'
import { glowOf, spill } from '../light.ts'
import { useGame } from '../../state/store.ts'
import { attitude } from '../flight.ts'
import { discover, play, sim, type Drifter, type Hunter } from '../sim.ts'
import { cloudAt } from '../sky.ts'
import { capture, shelterOf } from './drifters.ts'
import { herdOf, present } from './giants.ts'
import { chance, clamp, ease, spark } from './world.ts'

/**
 * One pack of six. They rest in the canyons, climb at dusk, watch the herd, pick a straggler and try for it.
 * Most tries fail. If you wander into their canyon they turn to you instead: one follows, then all of them.
 */
const want = new Vector3(), tmp = new Vector3(), side = new Vector3(), q = new Quaternion(), e = new Euler()

function go(mode: typeof sim.hunt.mode) { sim.hunt.mode = mode; sim.hunt.timer = 0; sim.hunt.held = 0 }

/** The easiest to catch: far from a Giant, or lost, and not already flying with you. */
function pickPrey() {
  let best = -1, score = 260
  sim.drifters.forEach((d, i) => {
    if (!d.alive || d.act === 'caught' || d.act === 'stuck') return
    const g = sim.giants[d.home]
    if (!present(g) || !herdOf(g).list.includes(sim.giants[sim.hunt.herd])) return
    const s = d.pos.distanceTo(g.pos) - 700 * g.scale + (d.act === 'lost' ? 2500 : 0) - (d.joined > 0 ? 500 : 0)
    if (s > score) { score = s; best = i }
  })
  if (best < 0) best = sim.drifters.findIndex((d) => d.alive && d.home === sim.hunt.herd && d.act !== 'caught' && d.act !== 'stuck')
  return best
}

/** Sends the pack up to hunt a herd. Also called from the menu. */
export function startHunt(herd = sim.giants.findIndex((g) => present(g) && g.roll === 0 && g.pos.distanceTo(sim.craft.pos) < 14000)) {
  if (herd < 0 || !present(sim.giants[herd])) return false
  const g = sim.giants[herd]
  sim.hunt.herd = herd
  sim.hunters.forEach((h, i) => { if (h.pos.distanceTo(g.pos) > 9000) h.pos.set(g.pos.x - 2600 + i * 130, -2300, g.pos.z + 3400) })
  sim.hunt.since = 0
  go('climb')
  return true
}

const gather = goals.findIndex(g => g.id === 'gather')
function sheltered(p: Vector3) {
  for (const f of sim.floaters) if (f.home < 0.6 && f.pos.distanceTo(p) < f.r * H.tenders) return true
  for (const v of sim.veils) {
    if (v.furl >= 0.5) continue
    tmp.copy(p).sub(v.pos)
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw)
    const x = Math.max(0, Math.abs(tmp.x * c - tmp.z * s) - v.long / 2)
    const y = Math.max(0, Math.abs(tmp.y) - v.tall / 2)
    if (x * x + y * y + (tmp.x * s + tmp.z * c) ** 2 < H.veil ** 2) return true
  }
  return false
}

function decide(dt: number) {
  const { craft, hunt, time } = sim
  const { journey, screen } = useGame.getState()
  const { changing } = journey
  if (changing.state === 'gone' && hunt.mode === 'mourn') return
  if (!hunt.dusk && screen === 'fly' && journey.day >= H.huntDay && sim.tod >= H.dusk && sim.tod < 0.5
    && changing.state !== 'ember' && changing.state !== 'gone' && hunt.mode !== 'carry') {
    hunt.dusk = startHunt(sim.giants.findIndex(g => present(g) && journey.giants[g.name]))
  }
  const y = craft.pos.y, loaded = sim.light.carried >= H.threshold
  const glow = loaded ? glowOf() : 0, ceiling = H.ceiling + H.rise * glow
  let away = Infinity
  for (const h of sim.hunters) away = Math.min(away, h.pos.distanceTo(craft.pos))
  const opening = useGame.getState().goal <= gather && !sim.light.carried
  const friendly = changing.given > 0 || changing.state === 'gone' || changing.state === 'ember'
  // After a hit or an escape they let a climbing pilot go. Diving again draws them back.
  if (sim.dock || !loaded) hunt.breakHeight = -Infinity
  const climbing = hunt.breakHeight !== -Infinity && y > hunt.breakHeight + H.climbAway
  if (hunt.mode === 'trail' || hunt.mode === 'chase') {
    hunt.sprint = loaded && sim.speed > H.breakSpeed + glow * H.extraSpeed ? hunt.sprint + dt : 0
    if (hunt.sprint >= H.sprint) {
      discover('hunter.outrun')
      hunt.safeUntil = time + H.returnAfter
      hunt.breakHeight = y
      go('leave')
      return
    }
    hunt.hidden = loaded && cloudAt(craft.pos.x, y, craft.pos.z) >= H.cloud ? hunt.hidden + dt : 0
    if (sim.dock || friendly || opening || (loaded && (sheltered(craft.pos) || hunt.hidden >= H.hide + glow * H.extraHide))) {
      hunt.safeUntil = time + H.returnAfter
      hunt.breakHeight = y
      go('leave')
      return
    }
  } else hunt.hidden = hunt.sprint = 0
  hunt.timer += dt
  hunt.since += dt
  const prey = sim.drifters[hunt.prey] as Drifter | undefined
  const herd = sim.giants[hunt.herd]
  switch (hunt.mode) {
    case 'rest': case 'leave': {
      if (hunt.mode === 'leave' && hunt.timer > 45) go('rest')
      const seen = loaded ? y < Math.min(0, ceiling) && !sheltered(craft.pos) : y < H.notice && y > -6200
      if (!friendly && !climbing && !opening && time >= hunt.safeUntil && seen && hunt.timer > 5 && !sim.dock && sim.storm.power < 0.5 && !sim.fall.on) {
        const { heading } = attitude(craft.quat)
        // They are never far away in here, only out of sight.
        if (away > 3500) sim.hunters.forEach((h, i) => {
          const a = heading + 0.7 + i * 0.1
          h.pos.set(craft.pos.x + Math.sin(a) * 1900, Math.min(-1500, y + 350), craft.pos.z - Math.cos(a) * 1900)
          h.vel.copy(craft.pos).sub(h.pos).setLength(150)
        })
        go('trail')
        play('hunter', sim.hunters[0].pos)
        break
      }
      if (sim.fall.on && hunt.mode === 'rest') go('mourn')
      break
    }
    case 'climb':
      if (hunt.timer > 70 || sim.hunters[0].pos.distanceTo(herd.pos) < 3400 && sim.hunters[0].pos.y > herd.pos.y - 900) go('stalk')
      break
    case 'stalk':
      if (hunt.timer > 24) {
        hunt.prey = pickPrey()
        if (hunt.prey < 0) { go('leave'); break }
        hunt.lucky = chance() < 0.3
        hunt.lunges = 0
        go('strike')
        play('hunter', sim.hunters[0].pos)
      }
      break
    case 'strike': {
      if (!prey?.alive) { go('leave'); break }
      const g = sim.giants[prey.home], safe = prey.pos.distanceTo(shelterOf(g, prey, tmp)) < 260 * g.scale && g.fear > 0.4
      hunt.held = safe ? hunt.held + dt : 0
      // Fly in among them and they lose their nerve.
      const you = away
      if (you < 260 && !sim.dock && (you < 140 || craft.boosting || sim.speed > 210 || prey.pos.distanceTo(craft.pos) < 260)) {
        prey.friend = 1
        discover('hunter.spoil')
        sim.drifters.forEach((d) => { if (d.home === prey.home) d.friend = Math.min(1, d.friend + 0.35) })
        go('leave')
        play('hunter', sim.hunters[1].pos)
        break
      }
      if (hunt.held > 5 || hunt.timer > 75 || hunt.lunges > 3) {
        if (craft.pos.distanceTo(prey.pos) < 4000) discover('hunter.failed')
        go('leave')
      }
      break
    }
    case 'carry':
      if (hunt.stole ? time >= hunt.safeUntil : hunt.timer > 50) {
        hunt.stole = false
        go('rest')
        hunt.timer = 5
      }
      break
    case 'trail': {
      // One comes to see what you are.
      if (y > (loaded ? ceiling : -900) || away > 4200) { go('leave'); break }
      if (sim.speed > 235 || craft.boosting) hunt.timer += dt * 3
      if (hunt.timer > (loaded ? H.brightTrail : H.trail)) { go('chase'); hunt.faced = 0; play('hunter', sim.hunters[0].pos) }
      break
    }
    case 'chase': {
      if (away > H.escape || y > ceiling || hunt.timer > 75) {
        if (away > 60) discover('hunter.outrun')
        if (loaded) { hunt.safeUntil = time + H.returnAfter; hunt.breakHeight = y }
        go('leave')
        break
      }
      // Turn and look at them, and hold it.
      tmp.set(0, 0, -1).applyQuaternion(craft.quat)
      const facing = sim.hunters.some((h) => h.pos.distanceTo(craft.pos) < 1100 && side.copy(h.pos).sub(craft.pos).normalize().dot(tmp) > 0.93)
      hunt.faced = facing ? hunt.faced + dt : Math.max(0, hunt.faced - dt * 0.5)
      if (hunt.faced > 1.8) { if (loaded) { hunt.safeUntil = time + H.gaze; hunt.breakHeight = y } discover('hunter.face'); play('hunter', sim.hunters[0].pos); hunt.faced = 0; go('lead') }
      break
    }
    case 'lead':
      if (hunt.timer > 34 || y > -300) go('leave')
      break
    case 'mourn':
      if (!sim.fall.on) go('leave')
  }
  if (hunt.mode === 'rest' && time < 1) hunt.timer = 0
}

/** Where one of them wants to be, how fast it may go, and how sharply it turns. */
function aim(h: Hunter, i: number): [number, number] {
  const { craft, hunt, time } = sim
  const herd = sim.giants[hunt.herd], prey = sim.drifters[hunt.prey]
  const ring = (at: Vector3, r: number, y: number, rate: number, speed: number): [number, number] => {
    const a = time * rate + i * 1.047
    want.set(at.x + Math.cos(a) * r, y + Math.sin(a * 2 + i) * r * 0.08, at.z + Math.sin(a) * r)
    return [speed, 0.9]
  }
  switch (hunt.mode) {
    case 'rest': {
      const a = i * 1.047
      want.set(hunt.den.x + Math.cos(a) * 260, hunt.den.y + Math.sin(time * 0.3 + i) * 12 + (i % 3) * 60, hunt.den.z + Math.sin(a) * 260)
      return [h.pos.distanceTo(want) > 200 ? 130 : 14, 0.6]
    }
    case 'climb': want.set(herd.pos.x + h.slot.x * 2, herd.pos.y - 500 + h.slot.y * 3, herd.pos.z + 2600 + i * 90); return [175, 0.9]
    case 'stalk': {
      // Round the herd together, in a loose line, looking for one on its own.
      const a = Math.atan2(h.pos.z - herd.pos.z, h.pos.x - herd.pos.x) - 0.3, r = 2300 * Math.max(0.8, herd.scale) + 80 * i
      want.set(herd.pos.x + Math.cos(a) * r, herd.pos.y + 480 + Math.sin(time * 0.2 + i) * 60, herd.pos.z + Math.sin(a) * r)
      return [165, 0.9]
    }
    case 'strike': {
      if (!prey) return ring(herd.pos, 2500, herd.pos.y, 0.05, 160)
      // Two drive it from behind, two stay wide, and two try to get between it and the Giant.
      const g = sim.giants[prey.home]
      side.copy(prey.pos).sub(g.pos).normalize()
      const turn = hunt.timer % 11, lunging = i === Math.floor(hunt.timer / 11) % 6 && turn > 4
      if (lunging) { want.copy(prey.pos).addScaledVector(prey.vel, 0.4); return [205, 2] }
      if (i < 2) want.copy(prey.pos).addScaledVector(side, 330).add(tmp.set(0, i ? 120 : -60, 0))
      else if (i < 4) want.copy(prey.pos).add(tmp.set(-side.z, 0.1, side.x).multiplyScalar(i === 2 ? 420 : -420))
      else want.copy(prey.pos).addScaledVector(side, -380).add(tmp.set(-side.z, 0, side.x).multiplyScalar(i === 4 ? 170 : -170))
      return [185, 1.3]
    }
    case 'carry': case 'leave':
      want.set(hunt.den.x + h.slot.x, hunt.den.y + h.slot.y, hunt.den.z + h.slot.z)
      if (i === 5) return [105, 0.8]
      // One hangs back and pushes the tired one along.
      if (i === 4) { want.copy(sim.hunters[5].pos).addScaledVector(tmp.copy(sim.hunters[5].vel).normalize(), -70); return [140, 1.6] }
      return [155, 0.8]
    case 'mourn': { if (useGame.getState().journey.changing.state === 'gone') return ring(hunt.den, 550, hunt.den.y, 0.07, 90)
      const b = sim.giants[sim.giants.length - 1].pos; return ring(b, 1700, clamp(b.y + 300, -6000, -1700), 0.07, 170) }
    case 'trail':
      if (i === 0) want.set(60, 30, 330).applyQuaternion(craft.quat).add(craft.pos)
      else want.set(h.slot.x * 5, 160 + 80 * i, 1500 + i * 60).applyQuaternion(craft.quat).add(craft.pos)
      return [sim.speed + 90, 1.2]
    case 'chase':
      want.set(h.slot.x * 0.25, h.slot.y * 0.4 + 6, 10 + (i > 2 ? 160 : 0)).applyQuaternion(craft.quat).add(craft.pos)
      return [H.speed + (sim.light.carried >= H.threshold ? glowOf() * H.extraSpeed : 0), 1.1]
    case 'lead':
      want.copy(h.slot).applyQuaternion(craft.quat).add(craft.pos)
      return [sim.speed + 70, 2]
  }
}

export function stepHunters(dt: number) {
  const { craft, hunt, time } = sim
  decide(dt)
  let behind = false
  sim.hunters.forEach((h, i) => {
    const [top, sharp] = aim(h, i)
    want.sub(h.pos)
    const l = want.length() || 1, chase = hunt.mode === 'chase', lead = hunt.mode === 'lead' || (hunt.mode === 'trail' && i === 0)
    want.multiplyScalar(Math.min(top, chase ? Math.max(150, sim.speed + 14) + l * 0.4 : l * (lead ? 1.2 : 0.8) + (hunt.mode === 'strike' ? 90 : 0)) / l)
    if (lead) want.add(craft.vel).clampLength(0, top)
    h.vel.lerp(want, 1 - Math.exp(-dt * sharp))
    // Never through a Giant, and never through each other.
    for (const g of sim.giants) if (!g.absent && !g.still && h.pos.distanceTo(g.pos) < 900 * g.scale) h.vel.addScaledVector(tmp.copy(h.pos).sub(g.pos).normalize(), 260 * dt)
    for (const o of sim.hunters) if (o !== h) { const d = tmp.copy(h.pos).sub(o.pos).length(); if (d < 130 && d > 0.1) h.vel.addScaledVector(tmp, ((130 - d) / d) * dt * 1.6) }
    // Tenders drive them off their Floater.
    for (const f of sim.floaters) {
      const d = tmp.copy(h.pos).sub(f.pos).length()
      if (d < f.r * 2.3) { f.mob = Math.min(1, f.mob + dt); f.mobAt.lerp(h.pos, f.mob > 0.2 ? 1 - Math.exp(-dt * 3) : 1); if (f.mob > 0.6) h.vel.addScaledVector(tmp.normalize(), 70 * dt); if (d < f.r * 1.35) f.startled = 1 }
    }
    h.pos.addScaledVector(h.vel, dt)
    // Embers stream off their wingtips when they mean it.
    if ((hunt.mode === 'stalk' || hunt.mode === 'strike') && chance() < dt * 7) for (const s of [-54, 54]) spark('ember', tmp.set(s, 6, 14).applyQuaternion(h.quat).add(h.pos), 5, { life: 4.5, size: 5, kick: 4 })
    const d = h.pos.distanceTo(craft.pos), v = h.vel.length()
    if (hunt.mode === 'lead' && d < 420) behind = true
    if (hunt.mode === 'leave' && i === 4 && d < 700 && hunt.timer > 8 && h.pos.distanceTo(sim.hunters[5].pos) < 160) discover('hunter.help')
    if (chase && d < 40) {
      if (sim.light.carried >= H.threshold && spill(H.spill, craft.pos)) {
        h.carry = 1
        hunt.stole = true
        hunt.breakHeight = craft.pos.y
        hunt.safeUntil = time + H.returnAfter
        go('carry')
      } else go('lead')
      craft.vel.addScaledVector(tmp.copy(craft.pos).sub(h.pos).normalize(), 24)
      if (!useGame.getState().sandbox) craft.hull = Math.max(0, craft.hull - 0.12)
      sim.shake = 0.8; sim.rumble.high = 1; sim.rumble.low = 0.8
      play('bump', undefined, 0.6)
      play('hunter', h.pos)
    }
    const prey = sim.drifters[hunt.prey] as Drifter | undefined
    if (hunt.mode === 'strike' && prey?.alive && h.pos.distanceTo(prey.pos) < 55 + prey.size && hunt.timer > 5) {
      hunt.lunges++
      if (hunt.lucky && hunt.lunges > 1 && !prey.joined) {
        // It goes dim and sinks. Something bright goes with the pack.
        const taken = capture(prey)
        h.carry = 1
        spark('gold', prey.pos, 20, { n: 70, life: 6, kick: 30 })
        if (taken && craft.pos.distanceTo(prey.pos) < 3500) discover('hunter.kill')
        go('carry')
        play('drifter', prey.pos)
      } else {
        prey.vel.addScaledVector(tmp.copy(prey.pos).sub(h.pos).normalize(), 130)
        h.vel.multiplyScalar(0.35)
        spark('teal', prey.pos, 15, { n: 24, life: 3, kick: 25 })
      }
    }
    if (h.carry > 0) {
      h.carry = hunt.mode === 'carry' ? 1 : Math.max(0, h.carry - dt * 0.3)
      if (chance() < dt * 22) spark('gold', tmp.copy(h.pos).addScaledVector(h.vel, 0.12), 4, { life: 5, size: 6, vel: h.vel.clone().multiplyScalar(0.4) })
    }
    // At rest they hang on still wings.
    h.beat = ease(h.beat, hunt.mode === 'rest' && v < 30 ? 0.12 : clamp(v / 190, 0.45, 1.1), 1.5, dt)
    if (v > 6) {
      tmp.copy(h.vel).divideScalar(v)
      side.set(0, 0, -1).applyQuaternion(h.quat)
      const bank = clamp((side.x * tmp.z - side.z * tmp.x) * -5, -1.1, 1.1)
      e.set(Math.asin(clamp(tmp.y, -1, 1)), Math.atan2(-tmp.x, -tmp.z), bank, 'YXZ')
      h.quat.slerp(q.setFromEuler(e), 1 - Math.exp(-dt * 3.5))
    }
  })
  if (hunt.mode === 'lead' && behind) {
    craft.vel.addScaledVector(tmp.copy(craft.vel).normalize(), 5 * dt)
    sim.timers.wake += dt
    if (sim.timers.wake > 7) discover('hunter.wake')
  }
}
