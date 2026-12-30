import type { PerspectiveCamera } from 'three'
import { Quaternion, Vector3 } from 'three'
import { hunterTuning, spotTuning } from '../config/tuning.ts'
import { sim, type SoundEvent } from '../game/sim.ts'
import { cloudAt, spotDistance } from '../game/sky.ts'
import { useGame } from '../state/store.ts'
import { Music } from './music.ts'
import { between, clamp, filterOf, gainOf, hz, makeNoise, makeRoom, panOf, pluck, send, thump, whoosh, type Bus } from './synth.ts'
import { deepAnswer, drifterChatter, drum, flutter, found, giantSong, hunterCry, netHarp, playerCall, settle, shutter, thunder, type Live, type Place } from './voices.ts'

const v = new Vector3(), inv = new Quaternion()

/** Everything you hear is made here from oscillators and noise. No files. Quiet flight is meant to be close to silent. */
class GameAudio {
  ctx?: AudioContext
  private noise!: AudioBuffer
  private out!: GainNode
  /** The aircraft and the air; the living things and events; the music. */
  private airOut!: GainNode
  private life!: Bus & { level: GainNode; room: GainNode }
  private musicOut!: GainNode
  private musicRoom!: GainNode
  private music!: Music
  private wind!: { body: GainNode; low: BiquadFilterNode; rush: GainNode; top: BiquadFilterNode; pan: StereoPannerNode; storm: GainNode; giant: GainNode }
  private engine!: { gain: GainNode; hum: GainNode; filter: BiquadFilterNode; pitch: AudioParam[] }
  private live: (Live & { at: Vector3 })[] = []
  private was = { fold: 0, slow: 0, folding: false, boosting: false, giantAt: -99, chatterAt: 6 }
  private light = { carried: 0, giving: false, hunted: false, gift: 0, last: -10, step: 0, tune: [] as number[] }
  private cloud = 0
  private cloudAt = 0

  /** A controller press does not count as permission to play sound, so ask for one click or key. */
  get muted() { return !!this.ctx && this.ctx.state === 'suspended' }

  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const c = (this.ctx = new Ctx())
    this.light.gift = useGame.getState().journey.changing.given
    this.noise = makeNoise(c)
    this.out = gainOf(c, 0)
    // Only catches the rare peak. Set lower it would pump the wind up and down.
    const limit = c.createDynamicsCompressor()
    limit.threshold.value = -8; limit.knee.value = 6; limit.ratio.value = 12; limit.attack.value = 0.004; limit.release.value = 0.25
    this.out.connect(limit).connect(c.destination)

    const room = makeRoom(c), back = gainOf(c, 0.9)
    // Keep the echo out of the lowest notes, where it turns to mud.
    const clean = filterOf(c, 'highpass', 130, 0.5)
    clean.connect(room).connect(back).connect(this.out)
    const lifeOut = gainOf(c, 1), lifeRoom = gainOf(c, 1)
    lifeOut.connect(this.out); lifeRoom.connect(clean)
    this.life = { dry: lifeOut, wet: lifeRoom, level: lifeOut, room: lifeRoom }
    this.musicOut = gainOf(c, 0); this.musicRoom = gainOf(c, 0)
    this.musicOut.connect(this.out); this.musicRoom.connect(clean)
    this.music = new Music(c, { dry: this.musicOut, wet: this.musicRoom })

    this.airOut = gainOf(c, 1); this.airOut.connect(this.out)
    const air = (from: number, ...chain: AudioNode[]) => {
      const s = c.createBufferSource(), g = gainOf(c, 0)
      s.buffer = this.noise; s.loop = true; s.playbackRate.value = between(0.94, 1.06)
      let n: AudioNode = s
      for (const x of chain) n = n.connect(x)
      n.connect(g); s.start(0, from)
      return g
    }
    const pan = panOf(c, 0); pan.connect(this.airOut)
    const low = filterOf(c, 'lowpass', 260, 0.3), top = filterOf(c, 'lowpass', 700, 0.3)
    const body = air(0, filterOf(c, 'highpass', 55, 0.5), low); body.connect(pan)
    const rush = air(3, filterOf(c, 'highpass', 260, 0.4), top); rush.connect(pan)
    const storm = air(6, filterOf(c, 'lowpass', 130, 0.5)); storm.connect(this.airOut)
    const giant = air(8, filterOf(c, 'bandpass', 230, 0.6)); giant.connect(this.airOut)
    this.wind = { body, low, rush, top, pan, storm, giant }

    // The engine is a breath of warm air with a low hum inside it, and only speaks up when asked for more.
    const filter = filterOf(c, 'lowpass', 260, 0.5), gain = air(2, filter), hum = gainOf(c, 0), soft = filterOf(c, 'lowpass', 330, 0.4)
    gain.connect(this.airOut)
    const pitch = [73.4, 73.9, 110.1].map((f, i) => {
      const o = c.createOscillator()
      o.type = 'triangle'; o.frequency.value = f
      o.connect(gainOf(c, [0.5, 0.5, 0.35][i])).connect(soft); o.start()
      return o.detune
    })
    soft.connect(hum).connect(this.airOut)
    this.engine = { gain, hum, filter, pitch }
  }

  private place(at: Vector3 | undefined, cam: PerspectiveCamera, reach: number): Place {
    if (!at) return { near: 1, pan: 0 }
    v.copy(at).sub(cam.position)
    const d = v.length()
    return { near: clamp(1 - d / reach), pan: clamp((v.applyQuaternion(inv.copy(cam.quaternion).invert()).x / Math.max(1, d)) * 0.8, -0.8, 0.8) }
  }

  private play(x: SoundEvent, cam: PerspectiveCamera) {
    const c = this.ctx!, t = c.currentTime + 0.02, { life, noise } = this, { chord } = this.music
    const track = (l: Live) => { if (x.at) this.live.push({ ...l, at: x.at }) }
    switch (x.kind) {
      case 'call': playerCall(c, life, this.music.deep); break
      case 'giant': {
        const p = this.place(x.at, cam, 11000), size = x.size ?? 1
        // A little one sings an octave above the old ones. All of them agree on D.
        const root = size < 0.65 ? 62 : size < 0.9 ? 57 : 50
        const level = 0.16 * (0.12 + 0.88 * p.near ** 2.2) * (x.power ?? 1) * (root > 60 ? 0.6 : 1)
        track(giantSong(c, life, noise, t, { ...p, root, level, minor: this.music.deep, which: x.answer ? 0 : undefined }))
        if ((x.power ?? 1) > 0.6) this.was.giantAt = t
        break
      }
      case 'groan': track(giantSong(c, life, noise, t, { ...this.place(x.at, cam, 11000), root: 45, level: 0.15, groan: true })); this.was.giantAt = t; this.music.wake(); break
      case 'drifter': drifterChatter(c, life, t, chord.tune.map((n) => n + 12), { near: 1, pan: 0, level: 0.055 }); break
      case 'hunter': track(hunterCry(c, life, noise, t, { ...this.place(x.at, cam, 6000), root: 62 })); break
      case 'thunder': thunder(c, life, noise, this.place(x.at, cam, 8000)); break
      case 'shutter': shutter(c, life, noise); break
      case 'found': found(c, life, chord.tune); break
      case 'dock': settle(c, life, chord.tune, chord.bass); this.music.wake(); break
      case 'flutter': flutter(c, life, noise, t, this.place(x.at, cam, 5000)); break
      case 'deep': deepAnswer(c, life, t, chord.bass); this.music.wake(); break
      case 'net': netHarp(c, life, t, chord.tune, this.place(x.at, cam, 3000), x.power ?? 1); break
      case 'veil': [0, 1, 2].forEach((i) => pluck(c, life, t + i * 0.22, chord.tune[(i * 2) % chord.tune.length] + 12, 0.022 * (x.power ?? 1), { pan: (i - 1) * 0.5, long: 4, soft: 2, wet: 1 })); break
      case 'lamp': pluck(c, life, t, chord.tune[0] - 12, 0.04 * this.place(x.at, cam, 5000).near, { pan: this.place(x.at, cam, 5000).pan, long: 4, soft: 2, wet: 1 }); break
      case 'drum': drum(c, life, t, chord.bass, this.place(x.at, cam, 5000), x.power ?? 1); break
      case 'fit': pluck(c, life, t, chord.tune[0], 0.08); pluck(c, life, t + 0.12, chord.tune[2], 0.08); break
      case 'launch': whoosh(c, life, noise, t, { long: 2, level: 0.42, from: 240, to: 950, rise: 0.5 }); break
      case 'bump': {
        const p = x.power ?? 1
        thump(c, life, t, 0.3 + 0.35 * p, 130, 48, 0.55)
        whoosh(c, life, noise, t, { long: 0.6, level: 0.5 * p, from: 650, to: 90, rise: 0.012 })
      }
    }
  }

  private lightSounds(c: AudioContext, t: number) {
    const { light, hunt } = sim, was = this.light, { life, music } = this
    const gift = useGame.getState().journey.changing.given
    const hunted = (hunt.mode === 'trail' || hunt.mode === 'chase') && light.carried >= hunterTuning.threshold
    if (light.carried > was.carried && light.pulse > 0) {
      // Keep the chord the string began on, even when the music moves on.
      if (sim.time - was.last > 1.65 || sim.time < was.last || light.source !== 'drop') {
        was.step = 0
        was.tune = music.chord.tune
      }
      const i = was.step % 8
      pluck(c, life, t, was.tune[i % 4] + (i >= 4 ? 12 : 0), .072, { long: 1.9, soft: 2.6, wet: .7 })
      was.step++
      was.last = light.source === 'drop' ? sim.time : -10
    }
    if (light.carried < was.carried && light.pulse < 0) {
      thump(c, life, t + .08, .24, 165, 52, .85)
      whoosh(c, life, this.noise, t, { long: .85, level: .24, from: 1100, to: 105, rise: .06 })
    }
    if (hunted && !was.hunted) {
      thump(c, life, t, .17, 110, 73, 1.1, .5)
      thump(c, life, t + .36, .14, 98, 55, 1.3, .5)
    }
    if ((light.rate > 0 && !was.giving) || gift > was.gift) {
      const swell = gainOf(c, 0)
      swell.gain.setValueAtTime(0, t)
      swell.gain.linearRampToValueAtTime(.052, t + 1.25)
      swell.gain.setTargetAtTime(0, t + 1.25, .48)
      send(c, swell, life, 1, .8)
      for (const note of music.chord.pad) {
        const o = c.createOscillator()
        o.frequency.value = hz(note)
        o.connect(swell)
        o.start(t); o.stop(t + 4.8)
      }
    }
    was.carried = light.carried
    was.giving = light.rate > 0
    was.hunted = hunted
    was.gift = gift
  }

  update(dt: number, cam: PerspectiveCamera, day: number) {
    if (!this.ctx) { sim.sounds.length = 0; return }
    const c = this.ctx, g = useGame.getState(), t = c.currentTime, { craft } = sim, { was, wind, engine } = this
    const flying = g.screen === 'fly', still = g.screen === 'pause' || g.screen === 'guide' || g.screen === 'dawn' || g.screen === 'end'
    if (flying) this.lightSounds(c, t)
    const to = (p: AudioParam, value: number, k = 0.15) => p.setTargetAtTime(value, t, k)
    to(this.out.gain, g.volume * 1.5, 0.08)
    to(this.airOut.gain, still ? 0 : flying ? 1 : 0.6, 0.3)
    to(this.life.level.gain, still ? 0.3 : 1, 0.3); to(this.life.room.gain, still ? 0.3 : 1, 0.3)
    // The music makes room while a Giant sings.
    const singing = t > was.giantAt && t < was.giantAt + 8 ? 0.6 : 1
    const music = g.music * (still ? 0.6 : 1) * singing
    to(this.musicOut.gain, music, 0.8); to(this.musicRoom.gain, music, 0.8)

    this.cloudAt -= dt
    if (this.cloudAt <= 0) { this.cloudAt = 0.12; this.cloud = clamp(cloudAt(craft.pos.x, craft.pos.y, craft.pos.z)) }

    // Wind. Next to nothing at a glide, and it opens up as you dive. Gusts keep it from ever being a flat hiss.
    const s = clamp((sim.speed - 95) / 330), dive = s ** 1.7
    const gust = 1 + 0.22 * Math.sin(t * 0.61) * Math.sin(t * 0.37 + 1) + 0.14 * Math.sin(t * 1.43 + 2) * Math.sin(t * 0.83)
    const hush = sim.dock ? 0.45 : 1, thin = clamp(1 - (craft.pos.y - 1500) / 11000, 0.5, 1.1)
    to(wind.body.gain, (0.1 + 0.42 * dive + craft.slow * 0.05) * gust * hush * thin, 0.25)
    to(wind.low.frequency, 210 + 420 * dive + craft.fold * 90 - craft.slow * 60, 0.25)
    to(wind.rush.gain, ((0.03 + 0.5 * dive) * gust + this.cloud * 0.05) * hush * thin, 0.25)
    to(wind.top.frequency, (750 + 3600 * dive + craft.fold * 500) * (1 - this.cloud * 0.35) * (0.9 + 0.1 * gust), 0.25)
    // Rolling leans the air to one side.
    to(wind.pan.pan, clamp(craft.rates.z * -0.16 - craft.rates.y * 0.3, -0.45, 0.45), 0.2)
    const spot = spotDistance(craft.pos.x, craft.pos.z), wall = Math.exp(-(((spot - spotTuning.crest) / 2200) ** 2)) * (craft.pos.y < spotTuning.top + 900 ? 1 : 0)
    to(wind.storm.gain, 0.2 * clamp((-craft.pos.y - 3200) / 3500) + 0.42 * wall * gust + (craft.load > 1.02 && !sim.dock ? 0.2 : 0), 0.4)

    // Close enough to a Giant, you hear her breathe.
    const { giant, d } = sim.nearest
    const by = giant?.awake ? clamp(1 - d / 700) : 0, breath = Math.max(0, Math.sin(t * 0.62)) ** 1.5
    to(wind.giant.gain, by * by * breath * 0.5, 0.3)

    const push = sim.dock ? 0 : craft.boosting ? 1 : craft.thrust * 0.16
    to(engine.gain.gain, push * 0.19, 0.22); to(engine.filter.frequency, 200 + push * 420, 0.3)
    to(engine.hum.gain, push * 0.055, 0.22)
    for (const p of engine.pitch) to(p, push * 260 + s * 120, 0.35)
    if (craft.boosting && !was.boosting) { whoosh(c, this.life, this.noise, t, { long: 1.3, level: 0.26, from: 160, to: 620, rise: 0.22, wet: 0.15 }) }
    was.boosting = craft.boosting
    // Wings: one soft sweep of cloth and air each way.
    if (flying && !sim.dock) {
      const folding = craft.fold > was.fold + 0.001, opening = craft.fold < was.fold - 0.001
      if (folding && !was.folding && craft.fold < 0.4) { was.folding = true; whoosh(c, this.life, this.noise, t, { long: 0.45, level: 0.2, from: 900, to: 280, type: 'bandpass', q: 0.6, rise: 0.12, wet: 0.1 }) }
      if (opening && was.folding && craft.fold > 0.5) { was.folding = false; whoosh(c, this.life, this.noise, t, { long: 0.75, level: 0.26 + 0.16 * s, from: 260, to: 780, type: 'bandpass', q: 0.5, rise: 0.2, wet: 0.15 }) }
      if (craft.fold === 0) was.folding = false
    }
    // Spreading wide catches the air like a sail: lower and softer than folding.
    if (flying && !sim.dock && craft.slow > 0 && was.slow === 0) whoosh(c, this.life, this.noise, t, { long: 0.9, level: 0.2 + 0.14 * s, from: 420, to: 190, type: 'bandpass', q: 0.5, rise: 0.25, wet: 0.15 })
    was.fold = craft.fold; was.slow = craft.slow

    // Drifters that have joined you talk among themselves, not too often.
    if (!still) was.chatterAt -= dt
    if (was.chatterAt <= 0) {
      was.chatterAt = between(7, 16)
      const near = sim.drifters.filter((x) => x.pos.distanceTo(cam.position) < 500)
      if (near.length) {
        const p = this.place(near[Math.floor(Math.random() * near.length)].pos, cam, 700)
        drifterChatter(c, this.life, t + 0.05, this.music.chord.tune.map((n) => n + 12), { ...p, level: 0.012 + 0.024 * p.near })
      }
    }

    this.music.update({
      calm: giant?.awake && giant.roll === 0 && d < 2500 ? giant.mood * (1 - d / 2500) : 0,
      chorus: spot < spotTuning.eye + 600 ? 1 : 0,
      bright: clamp(0.25 + day * 0.35 + (craft.pos.y + 1000) / 12000),
      deep: craft.pos.y < (this.music.deep ? -3600 : -4200),
      chase: sim.hunt.mode === 'chase',
    })

    this.live = this.live.filter((l) => l.end > t)
    for (const l of this.live) to(l.pan.pan, this.place(l.at, cam, 1).pan, 0.1)
    for (const x of sim.sounds.splice(0)) this.play(x, cam)
  }
}
export const audio = new GameAudio()
