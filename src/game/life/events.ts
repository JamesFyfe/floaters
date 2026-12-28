import { Vector3 } from 'three'
import { useGame } from '../../state/store.ts'
import { discover, goTo, play, sim, sing } from '../sim.ts'
import { cityLights, raiseDome } from './deep.ts'
import { giveBirth } from './floaters.ts'
import { chorus, loadTrust, present } from './giants.ts'
import { startHunt } from './hunters.ts'
import { faceNet, hangNear } from './nets.ts'
import { lineUp } from './veils.ts'
import { chance, ease, spark } from './world.ts'

/** Weather and the rare great events, which everything else reacts to. */
const tmp = new Vector3()
let loaded = false

export function stepEvents(dt: number) {
  if (!loaded) { loaded = true; loadTrust() }
  const { storm, fall, craft } = sim
  const elder = sim.giants[sim.giants.length - 1]
  if (useGame.getState().screen === 'fly') { if (storm.left <= 0) storm.next -= dt; if (!fall.on) fall.next -= dt }
  if (storm.next <= 0) { storm.next = 560 + chance() * 300; storm.left = 110 }
  storm.left = Math.max(0, storm.left - dt)
  storm.power = ease(storm.power, storm.left > 0 ? 1 : 0, 0.12, dt)

  if (!fall.on && fall.next <= 0) startFall()
  if (!fall.on) return
  fall.t += dt
  if (fall.t > 4 && fall.t - dt <= 4) sing(elder, 0.9)
  if (chance() < dt * 9) spark('gold', tmp.copy(elder.pos).add(new Vector3((chance() - 0.5) * 900, 200, (chance() - 0.5) * 2600)), 40, { life: 22, size: 7, vel: new Vector3(0, 12, 0) })
  if (fall.t > 25 && craft.pos.distanceTo(elder.pos) < 5000) discover('giant.fall')
  if (elder.pos.y < -8200) {
    // All she was goes back up as light.
    for (let i = 0; i < 60; i++) spark('gold', tmp.copy(elder.pos).add(new Vector3((chance() - 0.5) * 1200, chance() * 900, (chance() - 0.5) * 3600)), 200, { n: 26, life: 45, size: 11, kick: 25, vel: new Vector3(0, 90, 0) })
    if (craft.pos.distanceTo(elder.pos) < 6000) discover('giant.motes')
    fall.on = false; fall.next = 3600
    elder.absent = true; elder.pos.y = -60000; elder.doing = 'travel'
  }
}

export function startFall() {
  const { fall, craft } = sim
  const elder = sim.giants[sim.giants.length - 1]
  const g = sim.giants.filter(present).sort((a, b) => a.pos.distanceTo(craft.pos) - b.pos.distanceTo(craft.pos))[0]
  if (!g) { fall.next = 120; return }
  fall.on = true; fall.t = 0
  elder.absent = false; elder.awake = true; elder.doing = 'fall'; elder.roll = 0; elder.eye = 0.7; elder.sang = 99; elder.glow = 0.7
  elder.yaw = g.yaw + 0.5
  elder.pos.set(g.pos.x + 5200, 2300, g.pos.z - 4200)
}

export const moments = [
  ['bloom', 'Morning bloom'], ['birth', 'A Floater gives birth'], ['hunt', 'The hunt'], ['gather', 'Sunset flock'], ['song', 'The night song'],
  ['corridor', 'Corridor of Veils'], ['nets', 'Weavers’ nets'], ['storm', 'Before the storm'], ['city', 'City of Lamps'], ['dome', 'Something rises'], ['fall', 'The long fall'],
] as const
export type Moment = (typeof moments)[number][0]
/** Takes you to one of the great moments without waiting for it to happen. */
export function show(id: Moment) {
  const { craft } = sim
  const g0 = sim.giants[0]
  if (!g0.awake) { g0.awake = true; g0.roll = 0; g0.eye = 1 }
  const beside = (at: Vector3, x: number, y: number, z: number) => { goTo('herd'); craft.pos.set(at.x + x, at.y + y, at.z + z) }
  const floater = () => sim.floaters.reduce((b, o) => (o.pos.distanceTo(g0.pos) < b.pos.distanceTo(g0.pos) ? o : b))
  switch (id) {
    case 'bloom': sim.tod = 0.01; beside(floater().pos, 300, 300, 2600); break
    case 'birth': { sim.tod = 0.03; const f = floater(); f.birth = -1; sim.timers.birth = 1; giveBirth(f); beside(f.pos, 200, 500, 2300); break }
    case 'hunt': sim.tod = 0.44; beside(g0.pos, 1100, 500, 3000); startHunt(0); sim.hunters.forEach((h, i) => { h.pos.set(g0.pos.x + 1000 - i * 90, g0.pos.y + 560 + (i % 2) * 60, g0.pos.z + 2500 + i * 40); h.vel.set(60, 10, -140) }); break
    case 'gather': sim.tod = 0.44; beside(g0.pos, 900, 700, 3400); break
    case 'song': { sim.tod = 0.66; beside(g0.pos, 1100, 420, 2500); chorus(sim.giants.filter((g) => present(g) && g.pos.distanceTo(g0.pos) < 10000).sort((a, b) => b.scale - a.scale)); break }
    case 'corridor': sim.tod = 0.17; goTo('haze'); for (const v of sim.veils) v.furl = 0; lineUp(true); break
    case 'nets': sim.tod = 0.2; goTo('brown'); sim.hunt.timer = -90; hangNear(); faceNet(); break
    case 'storm': sim.tod = 0.3; goTo('brown'); hangNear(); faceNet(); sim.storm.left = 110; break
    case 'city': goTo('storm'); cityLights(); break
    case 'dome': sim.tod = 0.12; goTo('haze'); craft.pos.y = 2700; raiseDome(); break
    case 'fall': { sim.tod = 0.4; sim.fall.on = false; startFall(); const e = sim.giants[sim.giants.length - 1]; beside(e.pos, 1500, 500, 3200); play('groan', e.pos); break }
  }
}
