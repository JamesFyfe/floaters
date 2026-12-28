import type { PerspectiveCamera } from 'three'
import { Vector3 } from 'three'
import { sim, type Sound } from '../game/sim.ts'
import { useGame } from '../state/store.ts'

/** Everything you hear is made here from oscillators and noise. No files. */
class GameAudio {
  ctx?: AudioContext
  private out!: GainNode
  private room!: ConvolverNode
  private wind!: { gain: GainNode; filter: BiquadFilterNode }
  private hiss!: GainNode
  private engine!: { gain: GainNode; osc: OscillatorNode; filter: BiquadFilterNode }
  private rain!: GainNode
  private pads: { gain: GainNode; osc: OscillatorNode[]; pan: StereoPannerNode }[] = []
  private chordAt = 0
  private chord = 0

  /** A controller press does not count as permission to play sound, so ask for one click or key. */
  get muted() { return !!this.ctx && this.ctx.state === 'suspended' }

  start() {
    if (this.ctx) { void this.ctx.resume(); return }
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
    if (!Ctx) return
    const c = (this.ctx = new Ctx())
    this.out = c.createGain()
    const squash = c.createDynamicsCompressor()
    this.out.connect(squash).connect(c.destination)
    this.room = c.createConvolver()
    const len = c.sampleRate * 5, ir = c.createBuffer(2, len, c.sampleRate)
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch)
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6)
    }
    this.room.buffer = ir
    const wet = c.createGain(); wet.gain.value = 0.55
    this.room.connect(wet).connect(this.out)

    const noise = c.createBuffer(1, c.sampleRate * 4, c.sampleRate), nd = noise.getChannelData(0)
    let b = 0
    for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b = b * 0.97 + w * 0.03; nd[i] = b * 6 + w * 0.12 }
    const loop = (type: BiquadFilterType, f: number, q = 0.7) => {
      const s = c.createBufferSource(); s.buffer = noise; s.loop = true
      const filter = c.createBiquadFilter(); filter.type = type; filter.frequency.value = f; filter.Q.value = q
      const gain = c.createGain(); gain.gain.value = 0
      s.connect(filter).connect(gain).connect(this.out); s.start(0, Math.random() * 3)
      return { gain, filter }
    }
    this.wind = loop('bandpass', 400, 0.6)
    this.hiss = loop('highpass', 2600).gain
    this.rain = loop('lowpass', 150).gain
    const osc = c.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = 62
    const filter = c.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 220
    const gain = c.createGain(); gain.gain.value = 0
    osc.connect(filter).connect(gain).connect(this.out); osc.start()
    this.engine = { gain, osc, filter }

    // Four held voices: the herd's slow chord.
    for (let i = 0; i < 4; i++) {
      const g = c.createGain(); g.gain.value = 0
      const pan = c.createStereoPanner(); pan.pan.value = [-0.5, 0.45, -0.2, 0.25][i]
      const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900
      const voices = [0, 1, 2].map((k) => {
        const o = c.createOscillator(); o.type = k === 2 ? 'triangle' : 'sine'
        o.detune.value = [-5, 4, 0][k]; o.connect(lp); o.start()
        return o
      })
      lp.connect(g).connect(pan); pan.connect(this.out); pan.connect(this.room)
      this.pads.push({ gain: g, osc: voices, pan })
    }
  }

  private tone(f: number, at: number, long: number, level: number, o: { type?: OscillatorType; slide?: number; pan?: number; vib?: number; attack?: number } = {}) {
    const c = this.ctx!, osc = c.createOscillator(), g = c.createGain(), p = c.createStereoPanner(), t = c.currentTime + at
    osc.type = o.type ?? 'sine'
    osc.frequency.setValueAtTime(f, t)
    if (o.slide) osc.frequency.exponentialRampToValueAtTime(f * o.slide, t + long)
    if (o.vib) {
      const l = c.createOscillator(), lg = c.createGain()
      l.frequency.value = 4.2; lg.gain.value = f * o.vib; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(t + long)
    }
    const a = o.attack ?? long * 0.25
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(level, t + a); g.gain.exponentialRampToValueAtTime(0.0004, t + long)
    p.pan.value = o.pan ?? 0
    osc.connect(g).connect(p); p.connect(this.out); p.connect(this.room)
    osc.start(t); osc.stop(t + long + 0.05)
  }
  private burst(at: number, long: number, level: number, from: number, to: number, type: BiquadFilterType = 'lowpass') {
    const c = this.ctx!, n = Math.floor(c.sampleRate * long), buf = c.createBuffer(1, n, c.sampleRate), d = buf.getChannelData(0)
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at
    s.buffer = buf; f.type = type; f.frequency.setValueAtTime(from, t); f.frequency.exponentialRampToValueAtTime(to, t + long); g.gain.value = level
    s.connect(f).connect(g); g.connect(this.out); g.connect(this.room); s.start(t)
  }

  private play(kind: Sound, near: number, pan: number, power: number) {
    const root = 55
    switch (kind) {
      case 'call': [4, 6, 5].forEach((m, i) => this.tone(root * m, i * 0.24, 0.5, 0.13, { type: 'triangle', vib: 0.006, attack: 0.05 })); break
      case 'giant': {
        const l = 0.12 + 0.36 * near
        ;[1, 1.5, 1.25].forEach((m, i) => {
          this.tone(root * m, i * 1.7, 4.2, l, { pan, vib: 0.008, attack: 1 })
          this.tone(root * m * 2.005, i * 1.7, 3.8, l * 0.5, { pan, vib: 0.01, attack: 1 })
          this.tone(root * m * 3, i * 1.7 + 0.2, 3, l * 0.16, { pan, type: 'triangle', attack: 1.2 })
        })
        break
      }
      case 'groan': this.tone(38, 0, 7, 0.5, { slide: 1.5, vib: 0.02, attack: 2.4, pan }); this.tone(76, 0.5, 6, 0.22, { slide: 1.3, vib: 0.02, attack: 2, type: 'triangle', pan }); break
      case 'drifter': [8, 10, 9, 12, 10].forEach((m, i) => this.tone(root * m, i * 0.13 + (i % 2) * 0.05, 0.4, 0.06, { slide: 1.06, pan: (i - 2) * 0.3, attack: 0.04 })); break
      case 'hunter': [0, 0.35].forEach((d) => this.tone(210, d, 0.9, 0.11, { type: 'sawtooth', slide: 0.45, pan, attack: 0.1 })); break
      case 'thunder': { const l = 0.15 + near * 0.85; this.burst((1 - near) * 5 + 0.1, 3.5, l, 700 * near + 160, 45); break }
      case 'shutter': this.burst(0, 0.05, 0.5, 5200, 2600, 'highpass'); this.burst(0.09, 0.06, 0.4, 3800, 2000, 'highpass'); break
      case 'bump': this.burst(0, 0.7, 0.9 * power, 500, 50); this.tone(70, 0, 0.6, 0.5 * power, { slide: 0.5, attack: 0.01 }); break
      case 'found': [8, 10, 12, 16].forEach((m, i) => this.tone(root * m, i * 0.11, 1.6, 0.07, { attack: 0.02 })); break
      case 'dock': [4, 5, 6].forEach((m, i) => this.tone(root * m, i * 0.3, 2.4, 0.1, { attack: 0.3 })); break
      case 'launch': this.burst(0, 1.6, 0.5, 300, 1800, 'bandpass'); break
    }
  }

  update(dt: number, cam: PerspectiveCamera, day: number) {
    if (!this.ctx) { sim.sounds.length = 0; return }
    const c = this.ctx, g = useGame.getState(), t = c.currentTime
    const quiet = g.screen === 'pause' || g.screen === 'guide'
    const to = (p: AudioParam, v: number, k = 0.12) => p.setTargetAtTime(v, t, k)
    to(this.out.gain, g.volume * (quiet ? 0.25 : 1))
    const s = Math.min(1, sim.speed / 420), { craft } = sim
    const still = sim.dock ? 0.25 : 1
    to(this.wind.gain.gain, (0.05 + s * s * 0.85) * still); to(this.wind.filter.frequency, 240 + s * 1500 + craft.fold * 260)
    to(this.hiss.gain, s ** 3 * 0.35 * still + Math.max(0, craft.load - 0.8) * 0.05)
    to(this.rain.gain, Math.max(0, Math.min(1, (-craft.pos.y - 3200) / 3500)) * 0.7)
    to(this.engine.gain.gain, sim.dock ? 0 : 0.02 + craft.thrust * 0.13); to(this.engine.osc.frequency, 52 + craft.thrust * 64 + s * 22); to(this.engine.filter.frequency, 160 + craft.thrust * 900)

    // The chord moves every so often. A calm herd nearby fills it out; the deep takes it down.
    this.chordAt -= dt
    if (this.chordAt <= 0) { this.chordAt = 13; this.chord = (this.chord + 1) % 4 }
    const deep = craft.pos.y < -4200
    const chords = deep ? [[1, 1.5, 2.25, 2.4], [0.89, 1.33, 2, 2.4], [1, 1.5, 1.8, 2.67], [0.8, 1.2, 2, 2.25]] : [[1, 1.5, 2.5, 3], [0.833, 1.667, 2.5, 3.333], [0.667, 1.333, 2, 3], [0.75, 1.5, 2.25, 3]]
    const calm = sim.nearest.giant && sim.nearest.d < 2500 ? sim.nearest.giant.mood * (1 - sim.nearest.d / 2500) : 0
    this.pads.forEach((p, i) => {
      const f = 110 * chords[this.chord][i]
      p.osc.forEach((o, k) => to(o.frequency, f * (k === 2 ? 2 : 1), 1.4))
      const breathe = 0.7 + 0.3 * Math.sin(sim.time * (0.21 + i * 0.05) + i * 2)
      to(p.gain.gain, (0.016 + 0.05 * calm + (g.screen === 'title' ? 0.03 : 0) + (1 - day) * 0.008) * breathe * (i < 2 ? 1 : 0.7), 1)
    })
    for (const x of sim.sounds.splice(0)) {
      let near = 1, pan = 0
      if (x.at) {
        const v = new Vector3().copy(x.at).sub(cam.position), d = v.length()
        near = Math.max(0, 1 - d / 6000)
        pan = Math.max(-0.8, Math.min(0.8, v.applyQuaternion(cam.quaternion.clone().invert()).x / Math.max(1, d)))
      }
      this.play(x.kind, near, pan, x.power ?? 1)
    }
  }
}
export const audio = new GameAudio()
