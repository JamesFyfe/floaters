import { between, clamp, filterOf, gainOf, hz, panOf, pick, pluck, send, thump, type Bus } from './synth.ts'

/** What the music listens to. All 0 to 1 except `chase` and `deep`. */
export type Mood = {
  /** A calm Giant close by. */
  calm: number
  /** The Red Spot's eye, where they all sing. */
  chorus: number
  /** Height and daylight: opens the sound up. */
  bright: number
  deep: boolean
  chase: boolean
}

// Notes are MIDI numbers. Everything sits around D, and so do the creatures' songs.
type Chord = { bass: number; pad: number[]; tune: number[] }
const sky: Chord[][] = [
  [
    { bass: 38, pad: [57, 62, 66, 69, 76], tune: [69, 74, 76, 78, 81] },
    { bass: 43, pad: [59, 62, 66, 69, 74], tune: [71, 74, 78, 79, 81] },
    { bass: 35, pad: [57, 62, 66, 69, 73], tune: [69, 73, 74, 78, 81] },
    { bass: 45, pad: [57, 61, 64, 69, 71], tune: [69, 71, 73, 76, 81] },
    { bass: 43, pad: [55, 62, 66, 71, 74], tune: [71, 74, 76, 78, 83] },
  ],
  [
    { bass: 38, pad: [54, 57, 64, 69, 74], tune: [69, 74, 76, 78, 81] },
    { bass: 40, pad: [55, 59, 66, 71, 74], tune: [71, 74, 76, 78, 79] },
    { bass: 42, pad: [57, 61, 64, 69, 73], tune: [69, 73, 76, 78, 81] },
    { bass: 43, pad: [59, 62, 66, 69, 74], tune: [71, 74, 78, 81, 83] },
  ],
]
const depths: Chord[][] = [
  [
    { bass: 38, pad: [53, 57, 60, 64], tune: [62, 65, 69, 72] },
    { bass: 34, pad: [53, 57, 62, 65], tune: [62, 65, 69, 70] },
    { bass: 43, pad: [53, 58, 62, 69], tune: [62, 65, 67, 70] },
    { bass: 41, pad: [52, 57, 60, 67], tune: [60, 64, 65, 69] },
  ],
]
/** Shapes for the little tunes, as steps through the chord's notes. The first is the Giants' own call: root, fifth, third. */
const shapes = [[0, 2, 1], [1, 2, 3, 1], [3, 2, 0], [0, 1, 3, 4, 2], [4, 3, 1], [2, 3], [1, 0, 2, 4]]

/**
 * Slow music that comes and goes. It plays a few chords, then leaves you with the wind for a while,
 * and it never plays the same way twice.
 */
export class Music {
  /** How much the Giants' choir is heard. */
  private choir: GainNode
  private pads: GainNode
  private tone: BiquadFilterNode
  private bus: Bus
  private nextChord = 0
  private nextTune = 0
  private nextBeat = 0
  private left = 0
  private song: Chord[] = sky[0]
  private step = 0
  deep = false
  chord: Chord = sky[0][0]

  constructor(private c: AudioContext, out: Bus) {
    this.pads = gainOf(c, 1)
    this.tone = filterOf(c, 'lowpass', 900, 0.3)
    this.pads.connect(this.tone)
    send(c, this.tone, out, 0.75, 0.5)
    // The same notes through two mouth shapes: the herd humming along.
    this.choir = gainOf(c, 0)
    for (const [f, q, g] of [[420, 3.5, 1], [860, 5, 0.5], [2500, 7, 0.1]]) this.pads.connect(filterOf(c, 'bandpass', f, q)).connect(gainOf(c, g)).connect(this.choir)
    send(c, this.choir, out, 0.5, 0.9)
    // Struck notes echo away from side to side.
    const into = gainOf(c, 1), a = c.createDelay(2), b = c.createDelay(2), back = gainOf(c, 0.34), dull = filterOf(c, 'lowpass', 1700, 0.3)
    a.delayTime.value = 0.54; b.delayTime.value = 0.54
    into.connect(out.dry)
    into.connect(gainOf(c, 0.3)).connect(dull).connect(a)
    a.connect(panOf(c, -0.6)).connect(out.dry); a.connect(b)
    b.connect(panOf(c, 0.6)).connect(out.dry); b.connect(back).connect(dull)
    this.bus = { dry: into, wet: out.wet }
  }

  /** Bring the music in soon, if it is resting. */
  wake() { if (this.left <= 0) { this.nextChord = Math.min(this.nextChord, this.c.currentTime + 0.5) } }

  private hold(at: number, long: number, chord: Chord) {
    const { c } = this
    const rise = Math.min(5, long * 0.35), fall = 6.5
    chord.pad.forEach((note, i) => {
      const g = gainOf(c, 0), level = 0.024 * (i === 0 ? 1.15 : 1 - i * 0.09)
      // Voices enter one after another, so a chord unfolds.
      const from = at + i * 0.55
      g.gain.setValueAtTime(0, from)
      g.gain.linearRampToValueAtTime(level, from + rise)
      g.gain.setValueAtTime(level, at + long)
      g.gain.setTargetAtTime(0, at + long, fall * 0.3)
      // A steady middle with a slightly different voice each side: wide, without the two throbbing against each other.
      for (const side of [-1, 0, 1]) {
        const o = c.createOscillator(), p = panOf(c, side * (0.4 + i * 0.12))
        o.type = side ? 'sawtooth' : 'triangle'
        o.frequency.value = hz(note)
        o.detune.setValueAtTime(side * between(1.5, 3.5), from)
        o.detune.linearRampToValueAtTime(side * between(1.5, 3.5), at + long)
        o.connect(p).connect(gainOf(c, side ? 0.7 : 1.3)).connect(g)
        o.start(from); o.stop(at + long + fall * 1.6)
      }
      g.connect(this.pads)
    })
    const o = c.createOscillator(), o2 = c.createOscillator(), g = gainOf(c, 0)
    o.frequency.value = hz(chord.bass); o2.frequency.value = hz(chord.bass + 12)
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(0.032, at + rise)
    g.gain.setValueAtTime(0.032, at + long)
    g.gain.setTargetAtTime(0, at + long, 1.6)
    o.connect(g); o2.connect(gainOf(c, 0.7)).connect(g)
    send(c, g, this.bus, 1, 0)
    o.start(at); o2.start(at); o.stop(at + long + 9); o2.stop(at + long + 9)
  }

  private tune(at: number, m: Mood) {
    const { tune } = this.chord
    const shape = Math.random() < 0.35 ? shapes[0] : pick(shapes), beat = between(0.5, 0.72) * (this.deep ? 1.5 : 1)
    const pan = between(-0.4, 0.4)
    let t = at
    shape.forEach((i, k) => {
      const last = k === shape.length - 1
      const level = (0.058 + Math.random() * 0.02) * (last ? 1 : 0.88) * (this.deep ? 0.8 : 1)
      pluck(this.c, this.bus, t + Math.random() * 0.03, tune[Math.min(i, tune.length - 1)], level, { pan: pan + k * 0.06, long: last ? 5 : 3.6, soft: 5 + m.bright * 4 })
      // Now and then a low note under the last one.
      if (last && Math.random() < 0.5) pluck(this.c, this.bus, t + 0.05, this.chord.bass + 12, level * 0.8, { long: 5, soft: 4 })
      t += beat * (Math.random() < 0.25 ? 2 : 1)
    })
    return t - at
  }

  update(m: Mood) {
    const { c } = this, t = c.currentTime
    // Coming back from another tab: start again from now.
    if (this.nextChord < t - 1) this.nextChord = t + 0.1
    if (m.deep !== this.deep) { this.deep = m.deep; this.left = 0; this.nextChord = Math.min(this.nextChord, t + 3) }
    if (t > this.nextChord - 0.2) {
      if (this.left <= 0) { this.song = pick(this.deep ? depths : sky); this.left = this.song.length + (Math.random() < 0.5 ? this.song.length : 0); this.step = 0 }
      const at = Math.max(t + 0.02, this.nextChord), long = between(11, 15)
      this.chord = this.song[this.step++ % this.song.length]
      this.hold(at, long, this.chord)
      this.nextTune = Math.max(this.nextTune, at + between(2, 4))
      this.left--
      // After the last chord, room to hear the sky. With the herd close it hardly stops.
      this.nextChord = at + long + (this.left <= 0 ? between(18, 34) * (1 - 0.8 * Math.max(m.calm, m.chorus)) : 0)
    }
    if (t > this.nextTune && !m.chase) {
      const playing = t < this.nextChord - 3 && this.left >= 0
      const took = playing ? this.tune(t + 0.05, m) : 0
      this.nextTune = t + took + between(4.5, 10)
    }
    // Hunters behind you: a heartbeat, nothing more.
    if (m.chase) {
      if (this.nextBeat < t - 1) this.nextBeat = t + 0.1
      if (t > this.nextBeat - 0.1) {
        thump(c, this.bus, this.nextBeat, 0.24, 120, 58, 0.45)
        thump(c, this.bus, this.nextBeat + 0.24, 0.14, 110, 55, 0.4)
        this.nextBeat += 0.96
      }
    }
    this.tone.frequency.setTargetAtTime(850 + 1500 * m.bright + 300 * Math.sin(t * 0.13), t, 1.5)
    this.pads.gain.setTargetAtTime(m.chase ? 0.75 : 1, t, 1.5)
    this.choir.gain.setTargetAtTime(clamp(m.calm * 0.9 + m.chorus * 1.2, 0, 1.4), t, 2)
  }
}
