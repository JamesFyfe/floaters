import { between, clamp, filterOf, gainOf, hz, panOf, pick, pluck, send, thump, whoosh, type Bus } from './synth.ts'

/** Where a voice is, kept up to date while it sounds. `near` is 1 beside you and falls toward 0. */
export type Place = { near: number; pan: number }
export type Live = { pan: StereoPannerNode; end: number }

let throat: PeriodicWave | undefined
function throatWave(c: BaseAudioContext) {
  if (throat) return throat
  const n = 26, re = new Float32Array(n), im = new Float32Array(n)
  for (let i = 1; i < n; i++) im[i] = 1 / i ** 1.25
  return (throat = c.createPeriodicWave(re, im))
}

/** One moment of a song: seconds in, note, and how open the mouth is. */
type Point = [number, number, number]
const songs: Point[][] = [
  // The call everyone knows: root, up a fifth, home by way of the third.
  [[0, -2, 0.1], [1.1, 0, 0.45], [2.3, 0, 0.3], [3.1, 7, 0.9], [4.7, 7, 0.6], [5.7, 4, 0.5], [7.6, 4, 0.15], [8.4, 2, 0]],
  [[0, 7, 0.2], [1.2, 12, 0.8], [2.6, 11.8, 0.5], [4.2, 7, 0.6], [5.6, 7, 0.2], [6.6, 4, 0]],
  [[0, 0, 0.1], [1.6, 0, 0.5], [3, 4, 0.7], [4.6, 7, 1], [6.4, 7, 0.4], [7.6, 5, 0]],
  [[0, 4, 0.2], [0.9, 7, 0.7], [2, 4, 0.4], [3.4, 0, 0.6], [5.4, 0, 0.15], [6.2, -3, 0]],
]
const groan: Point[] = [[0, -7, 0], [1.6, -5, 0.35], [3, -6, 0.15], [4.8, 0, 0.7], [6.2, 2, 0.4], [7.6, -5, 0]]

/**
 * A Giant singing: one long breath through a throat that opens and closes.
 * Size sets the pitch. Far away only the low part gets through, and mostly as echo.
 */
export function giantSong(c: BaseAudioContext, bus: Bus, noise: AudioBuffer, at: number, o: Place & { root: number; level: number; which?: number; minor?: boolean; groan?: boolean }): Live {
  const song = o.groan ? groan : songs[o.which ?? Math.floor(Math.random() * songs.length)]
  const stretch = between(0.94, 1.12), long = song[song.length - 1][0] * stretch
  const body = gainOf(c, 0), f1 = filterOf(c, 'bandpass', 260, 2.2), f2 = filterOf(c, 'bandpass', 700, 4), chest = filterOf(c, 'lowpass', 210, 0.6), f3 = filterOf(c, 'bandpass', 2300, 3)
  const wobble = c.createOscillator(), depth = gainOf(c, 0)
  wobble.frequency.value = between(2.6, 3.6)
  // The wobble only comes in once a note is held.
  depth.gain.setValueAtTime(0, at); depth.gain.linearRampToValueAtTime(o.groan ? 26 : 13, at + long * 0.6)
  wobble.connect(depth); wobble.start(at); wobble.stop(at + long + 2)
  const oscs = [-4, 5].map((d) => {
    const s = c.createOscillator()
    s.setPeriodicWave(throatWave(c)); s.detune.value = d
    depth.connect(s.detune)
    s.connect(f1); s.connect(f2); s.connect(f3); s.connect(chest)
    s.start(at); s.stop(at + long + 2)
    return s
  })
  const air = c.createBufferSource(), airy = gainOf(c, 0.5)
  air.buffer = noise; air.loop = true; air.connect(airy).connect(f2); airy.connect(f3); air.start(at, Math.random() * 5); air.stop(at + long + 2)
  song.forEach(([s, n, open], i) => {
    const t = at + s * stretch, f = hz(o.root + (o.minor && n === 4 ? 3 : n)), level = o.level * (i === 0 ? 0 : i === song.length - 1 ? 0.0001 : 0.45 + open * 0.55)
    const set = (p: AudioParam, v: number) => { if (i === 0) p.setValueAtTime(v, t); else p.linearRampToValueAtTime(v, t) }
    for (const x of oscs) { if (i === 0) x.frequency.setValueAtTime(f, t); else x.frequency.exponentialRampToValueAtTime(f, t) }
    set(f1.frequency, 230 + open * 330); set(f2.frequency, 560 + open * 620)
    set(body.gain, level)
  })
  f1.connect(gainOf(c, 1.1)).connect(body); f2.connect(gainOf(c, 0.8)).connect(body); f3.connect(gainOf(c, 0.35)).connect(body); chest.connect(gainOf(c, 0.55)).connect(body)
  const far = filterOf(c, 'lowpass', 480 + 4200 * o.near, 0.3), pan = panOf(c, o.pan)
  body.connect(far).connect(pan)
  send(c, pan, bus, 0.25 + 0.6 * o.near, 0.55)
  return { pan, end: at + long + 2 }
}

/** Small round creatures: soft, wet little bubbles of sound, in tune with the music. */
export function drifterChatter(c: BaseAudioContext, bus: Bus, at: number, tune: number[], o: Place & { level: number; count?: number }) {
  let t = at
  const count = o.count ?? 3 + Math.floor(Math.random() * 3)
  for (let i = 0; i < count; i++) {
    const f = hz(pick(tune)), long = between(0.16, 0.34), osc = c.createOscillator(), g = gainOf(c, 0), p = panOf(c, clamp(o.pan + between(-0.5, 0.5), -0.9, 0.9))
    osc.frequency.setValueAtTime(f * 0.8, t)
    osc.frequency.exponentialRampToValueAtTime(f, t + long * 0.35)
    osc.frequency.exponentialRampToValueAtTime(f * between(0.94, 1.07), t + long)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(o.level * between(0.6, 1), t + 0.035)
    g.gain.setTargetAtTime(0, t + long * 0.45, long * 0.3)
    osc.connect(g).connect(p)
    send(c, p, bus, 0.6, 0.7)
    osc.start(t); osc.stop(t + long * 2.6)
    t += between(0.11, 0.3)
  }
}

/** A hollow two-note call from something fast. */
export function hunterCry(c: BaseAudioContext, bus: Bus, noise: AudioBuffer, at: number, o: Place & { root: number }): Live {
  const pan = panOf(c, o.pan)
  ;[[0, 0, -1.5, 0.75], [0.62, 3, -5, 1.25]].forEach(([s, from, to, long], i) => {
    const t = at + s, g = gainOf(c, 0), osc = c.createOscillator(), low = filterOf(c, 'lowpass', 1100, 0.4)
    osc.type = 'triangle'
    osc.frequency.setValueAtTime(hz(o.root + from - 1), t)
    osc.frequency.exponentialRampToValueAtTime(hz(o.root + from), t + 0.12)
    osc.frequency.exponentialRampToValueAtTime(hz(o.root + to), t + long)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(0.09, t + 0.1)
    g.gain.setTargetAtTime(0, t + long * 0.5, long * 0.22)
    osc.connect(low).connect(g).connect(pan)
    osc.start(t); osc.stop(t + long * 2)
    whoosh(c, { dry: pan, wet: pan }, noise, t, { long: long * 0.9, level: 0.05, from: hz(o.root + from) * 2, to: hz(o.root + to) * 2, type: 'bandpass', q: 3, wet: 0, pan: i ? 0.1 : -0.1 })
  })
  send(c, pan, bus, 0.55, 0.8)
  return { pan, end: at + 3 }
}

/** Your own voice out here: the Giants' call, on a small soft horn. */
export function playerCall(c: BaseAudioContext, bus: Bus, minor: boolean) {
  const t = c.currentTime + 0.01
  const osc = c.createOscillator(), two = c.createOscillator(), low = filterOf(c, 'lowpass', 900, 0.4), g = gainOf(c, 0), vib = c.createOscillator(), depth = gainOf(c, 0)
  osc.type = 'triangle'; two.type = 'sawtooth'; two.detune.value = 5
  vib.frequency.value = 4.6; vib.connect(depth); depth.connect(osc.detune); depth.connect(two.detune)
  depth.gain.setValueAtTime(0, t + 0.7); depth.gain.linearRampToValueAtTime(12, t + 1.3)
  ;[[0, 62], [0.3, 69], [0.66, minor ? 65 : 66]].forEach(([s, n], i) => {
    for (const x of [osc, two]) { if (i === 0) x.frequency.setValueAtTime(hz(n), t); else { x.frequency.setValueAtTime(hz([62, 69][i - 1]), t + s - 0.05); x.frequency.exponentialRampToValueAtTime(hz(n), t + s + 0.02) } }
    g.gain.setTargetAtTime(0.13, t + s, 0.04)
    if (i < 2) g.gain.setTargetAtTime(0.07, t + s + 0.17, 0.05)
  })
  g.gain.setTargetAtTime(0, t + 1.05, 0.22)
  low.frequency.setValueAtTime(700, t); low.frequency.linearRampToValueAtTime(1500, t + 0.45); low.frequency.linearRampToValueAtTime(700, t + 1.6)
  osc.connect(low); two.connect(gainOf(c, 0.3)).connect(low); low.connect(g)
  send(c, g, bus, 0.7, 0.8)
  for (const x of [osc, two, vib]) { x.start(t); x.stop(t + 2.6) }
}

/** Thunder rolls: a few overlapping swells, later and duller the further off it is. */
export function thunder(c: BaseAudioContext, bus: Bus, noise: AudioBuffer, o: Place) {
  const at = c.currentTime + 0.15 + (1 - o.near) * 4.5, level = 0.03 + 0.42 * o.near ** 1.6
  if (o.near > 0.6) whoosh(c, bus, noise, at, { long: 0.9, level: level * 0.5, from: 1500 * o.near, to: 160, rise: 0.03, pan: o.pan, wet: 0.6 })
  let t = at
  for (let i = 0; i < 4; i++) {
    whoosh(c, bus, noise, t, { long: between(1.6, 3.4), level: level * [0.8, 1, 0.65, 0.4][i], from: 150 + 330 * o.near, to: 60, rise: between(0.12, 0.5), pan: clamp(o.pan + between(-0.35, 0.35), -0.9, 0.9), wet: 0.5 })
    t += between(0.35, 1)
  }
}

export function shutter(c: BaseAudioContext, bus: Bus, noise: AudioBuffer) {
  const t = c.currentTime + 0.005
  for (const [s, f, l] of [[0, 1900, 0.32], [0.085, 1300, 0.26]]) whoosh(c, bus, noise, t + s, { long: 0.05, level: l, from: f, to: f * 0.6, type: 'bandpass', q: 0.9, rise: 0.003, wet: 0.05 })
  thump(c, bus, t + 0.085, 0.07, 240, 130, 0.08, 0)
}

/** A new page in the field guide: a small run up the chord the music is on. */
export function found(c: BaseAudioContext, bus: Bus, tune: number[]) {
  const t = c.currentTime + 0.01, notes = [tune[0], tune[1], tune[2], tune[0] + 12]
  notes.forEach((n, i) => pluck(c, bus, t + i * 0.13, n, 0.085, { pan: -0.3 + i * 0.2, long: i === 3 ? 4.5 : 3, soft: 5, wet: 0.7 }))
}
export function settle(c: BaseAudioContext, bus: Bus, tune: number[], bass: number) {
  const t = c.currentTime + 0.01
  ;[bass + 12, tune[1] - 12, tune[2] - 12, tune[1]].forEach((n, i) => pluck(c, bus, t + i * 0.2, n, 0.085, { pan: 0.25 - i * 0.15, long: 4.5, soft: 3.5, wet: 0.7 }))
}

/** Hundreds of small wings opening at once: a soft patter of air that spreads out and is gone. */
export function flutter(c: BaseAudioContext, bus: Bus, noise: AudioBuffer, at: number, o: Place) {
  for (let i = 0; i < 9; i++) whoosh(c, bus, noise, at + i * 0.085 + between(0, 0.03), { long: 0.16, level: 0.075 * o.near ** 1.5 * (1 - i / 11), from: 900, to: 380, type: 'bandpass', q: 0.8, pan: clamp(o.pan + between(-0.4, 0.4), -0.9, 0.9), wet: 0.4 })
}

/** Something too big to see, answering from below. More felt than heard. */
export function deepAnswer(c: BaseAudioContext, bus: Bus, at: number, bass: number) {
  ;[[bass, 0.16], [bass + 12, 0.07], [bass + 19, 0.025]].forEach(([note, level], i) => {
    const osc = c.createOscillator(), g = gainOf(c, 0), t = at + i * 0.5
    osc.frequency.setValueAtTime(hz(note) * 0.97, t)
    osc.frequency.linearRampToValueAtTime(hz(note), t + 2.5)
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(level, t + 2)
    g.gain.setTargetAtTime(0, t + 3.4, 1.3)
    osc.connect(g)
    send(c, g, bus, 0.8, 0.9)
    osc.start(t); osc.stop(t + 11)
  })
}

/** The strands of a net, sounded one after another like a slow harp. */
export function netHarp(c: BaseAudioContext, bus: Bus, at: number, tune: number[], o: Place, power: number) {
  const notes = [...tune].sort((a, b) => a - b).slice(0, power > 0.6 ? 5 : 3)
  notes.forEach((n, i) => pluck(c, bus, at + i * 0.13, n - 12, 0.05 * o.near * (0.5 + 0.5 * power), { pan: clamp(o.pan + (i - 2) * 0.12, -0.9, 0.9), long: 2.4, soft: 3, wet: 0.8 }))
}

/** A great skin struck once: a round low note and its ring. */
export function drum(c: BaseAudioContext, bus: Bus, at: number, bass: number, o: Place, power: number) {
  const f = hz(bass)
  thump(c, bus, at, (0.2 + 0.25 * power) * o.near, f * 1.6, f, 1.3, 0.9)
  pluck(c, bus, at, bass + 12, 0.04 * o.near, { pan: o.pan, long: 4, soft: 2, wet: 1 })
}
