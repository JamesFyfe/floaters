/** The shared pieces every sound is built from: noise, the big room, and a few voices. */

export const hz = (note: number) => 440 * 2 ** ((note - 69) / 12)
export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
export const pick = <T,>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)]
export const between = (a: number, b: number) => a + Math.random() * (b - a)

export function gainOf(c: BaseAudioContext, value: number) {
  const g = c.createGain()
  g.gain.value = value
  return g
}
export function filterOf(c: BaseAudioContext, type: BiquadFilterType, f: number, q = 0.5) {
  const b = c.createBiquadFilter()
  b.type = type; b.frequency.value = f; b.Q.value = q
  return b
}
export function panOf(c: BaseAudioContext, value: number) {
  const p = c.createStereoPanner()
  p.pan.value = value
  return p
}

/** Soft noise that falls off toward the treble like real air. The sides differ, so it sounds wide, and the ends are blended so the loop has no seam. */
export function makeNoise(c: BaseAudioContext, seconds = 11) {
  const rate = c.sampleRate, n = Math.floor(rate * seconds), blend = Math.floor(rate * 1.5)
  const buf = c.createBuffer(2, n, rate)
  for (let ch = 0; ch < 2; ch++) {
    const raw = new Float32Array(n + blend)
    let a = 0, b = 0, d = 0
    for (let i = 0; i < raw.length; i++) {
      const w = Math.random() * 2 - 1
      a = 0.99765 * a + w * 0.099; b = 0.963 * b + w * 0.2965; d = 0.57 * d + w * 1.0527
      raw[i] = (a + b + d + w * 0.1848) * 0.13
    }
    const out = buf.getChannelData(ch)
    out.set(raw.subarray(0, n))
    for (let i = 0; i < blend; i++) {
      const k = (i / blend) * Math.PI * 0.5
      out[i] = raw[i] * Math.sin(k) + raw[n + i] * Math.cos(k)
    }
  }
  return buf
}

/** An open sky rather than a tiled hall: a slow start, and treble that dies away first. */
export function makeRoom(c: BaseAudioContext, seconds = 5.5) {
  const rate = c.sampleRate, n = Math.floor(rate * seconds), buf = c.createBuffer(2, n, rate)
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch)
    let low = 0, lower = 0
    for (let i = 0; i < n; i++) {
      const t = i / rate
      const cut = 0.13 + 0.6 * Math.exp(-t * 1.8)
      low += (Math.random() * 2 - 1 - low) * cut
      lower += (low - lower) * cut
      d[i] = lower * (1 - Math.exp(-t * 28)) * Math.exp(-t * 1.25) * (1 - t / seconds) / Math.sqrt(cut)
    }
  }
  const room = c.createConvolver()
  room.buffer = buf
  return room
}

/** Where a sound goes: straight to the ear, and into the room. */
export type Bus = { dry: AudioNode; wet: AudioNode }
export function send(c: BaseAudioContext, from: AudioNode, bus: Bus, dry: number, wet: number) {
  if (dry > 0) from.connect(gainOf(c, dry)).connect(bus.dry)
  if (wet > 0) from.connect(gainOf(c, wet)).connect(bus.wet)
}

/** A soft struck note, between a felt piano and a music box. */
export function pluck(c: BaseAudioContext, bus: Bus, at: number, note: number, level: number, o: { pan?: number; long?: number; soft?: number; wet?: number } = {}) {
  const f = hz(note), long = (o.long ?? 3.2) * clamp(1.3 - (note - 60) / 60, 0.6, 1.5)
  const top = filterOf(c, 'lowpass', Math.min(5200, f * (o.soft ?? 5)), 0.3), pan = panOf(c, o.pan ?? 0)
  // Each overtone rings a little sharp and dies sooner than the one below.
  ;[[1, 1, 1], [2.001, 0.34, 0.6], [3.006, 0.13, 0.36], [4.02, 0.05, 0.22]].forEach(([m, share, life]) => {
    if (f * m > 6000) return
    const osc = c.createOscillator(), g = gainOf(c, 0), end = at + long * life
    osc.frequency.value = f * m
    g.gain.setValueAtTime(0, at)
    g.gain.linearRampToValueAtTime(level * share, at + 0.012)
    g.gain.setTargetAtTime(0, at + 0.012, long * life * 0.22)
    osc.connect(g).connect(top)
    osc.start(at); osc.stop(end + 0.4)
  })
  top.connect(pan)
  send(c, pan, bus, 1, o.wet ?? 0.5)
}

/** A breath of air: noise swept through a filter, with a rounded start and end. */
export function whoosh(c: BaseAudioContext, bus: Bus, noise: AudioBuffer, at: number, o: { long: number; level: number; from: number; to: number; type?: BiquadFilterType; q?: number; rise?: number; pan?: number; wet?: number }) {
  const s = c.createBufferSource(), f = filterOf(c, o.type ?? 'lowpass', o.from, o.q ?? 0.4), g = gainOf(c, 0), p = panOf(c, o.pan ?? 0)
  s.buffer = noise; s.loop = true
  const rise = o.rise ?? o.long * 0.35
  f.frequency.setValueAtTime(o.from, at)
  f.frequency.exponentialRampToValueAtTime(o.to, at + o.long)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(o.level, at + rise)
  g.gain.setTargetAtTime(0, at + rise, (o.long - rise) * 0.3)
  s.connect(f).connect(g).connect(p)
  send(c, p, bus, 1, o.wet ?? 0.3)
  s.start(at, Math.random() * (noise.duration - 1)); s.stop(at + o.long * 1.5)
}

/** A low soft thump. */
export function thump(c: BaseAudioContext, bus: Bus, at: number, level: number, from = 95, to = 44, long = 0.5, wet = 0.2) {
  const osc = c.createOscillator(), g = gainOf(c, 0)
  osc.frequency.setValueAtTime(from, at)
  osc.frequency.exponentialRampToValueAtTime(to, at + long * 0.4)
  g.gain.setValueAtTime(0, at)
  g.gain.linearRampToValueAtTime(level, at + 0.012)
  g.gain.setTargetAtTime(0, at + 0.012, long * 0.25)
  osc.connect(g)
  send(c, g, bus, 1, wet)
  osc.start(at); osc.stop(at + long * 1.6)
}
