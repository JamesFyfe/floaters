import { stickTuning } from '../config/tuning.ts'
import { useGame, type Device } from '../state/store.ts'
import { call, landOrLaunch, sim } from './sim.ts'

/**
 * One place that turns a controller, keyboard, mouse or touch into the same controls.
 * The PS5 controller comes first: browsers give it the standard layout below.
 */
const Pad = { cross: 0, circle: 1, square: 2, triangle: 3, l1: 4, r1: 5, l2: 6, r2: 7, create: 8, options: 9, l3: 10, r3: 11, up: 12, down: 13, left: 14, right: 15 } as const

export const prompts: Record<Device, Record<string, string>> = {
  pad: { fold: 'R2', slow: 'L2', boost: '○', photo: '✕', call: '△', land: 'D-pad ↓', camera: 'R3', yaw: 'L1 and R1', guide: '□', pause: 'Options', accept: '✕' },
  keys: { fold: 'Space', slow: 'X', boost: 'Shift', photo: 'P', call: 'F', land: 'R', camera: 'C', yaw: 'Q and E', guide: 'G', pause: 'Esc', accept: 'Enter' },
  touch: { fold: 'Fold', slow: 'Slow', boost: 'Boost', photo: 'Photo', call: 'Call', land: 'Land', camera: 'View', guide: 'Guide', pause: 'Menu', accept: 'Tap' },
}
export const fillPrompts = (text: string, device: Device) => text.replace(/\{(\w+)\}/g, (_, k: string) => prompts[device][k] ?? k)

const keys = new Set<string>()
/** Set by the on-screen stick and buttons. */
export const touch = { x: 0, y: 0, fold: false, slow: false, boost: false }
const mouse = { dragging: false, idle: 9 }
let photoAsked = false
export const takePhotoRequest = () => { const v = photoAsked; photoAsked = false; return v }

const using = (device: Device) => { if (useGame.getState().device !== device) useGame.getState().set({ device }) }
export const actions = {
  photo: () => { photoAsked = true },
  call, land: landOrLaunch,
  camera: () => { sim.nose = !sim.nose; sim.look.yaw = sim.look.pitch = 0 },
  guide: () => { const g = useGame.getState(); g.set({ screen: g.screen === 'guide' ? 'fly' : 'guide' }) },
  pause: () => { const g = useGame.getState(); if (g.screen !== 'title') g.set({ screen: g.screen === 'fly' ? 'pause' : 'fly' }) },
}
const keyActions: Record<string, keyof typeof actions> = { KeyP: 'photo', KeyF: 'call', KeyR: 'land', KeyC: 'camera', KeyG: 'guide', Tab: 'guide', Escape: 'pause' }

export function listen(target: HTMLElement) {
  const typing = (e: Event) => e.target instanceof HTMLInputElement && e.target.type !== 'range' && e.target.type !== 'checkbox'
  const down = (e: KeyboardEvent) => {
    if (typing(e) || e.metaKey || e.ctrlKey) return
    using('keys')
    const g = useGame.getState()
    const a = keyActions[e.code]
    if (a && !e.repeat) {
      if (g.screen === 'fly' || ((a === 'pause' || a === 'guide') && (g.screen === 'pause' || g.screen === 'guide'))) { e.preventDefault(); actions[a]() }
      return
    }
    if (g.screen === 'fly') {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault()
      keys.add(e.code)
      if (e.code === 'KeyH' && !e.repeat) toggleAssist()
    }
  }
  const up = (e: KeyboardEvent) => keys.delete(e.code)
  const clear = () => { keys.clear(); mouse.dragging = false }
  const press = (e: PointerEvent) => { if (e.pointerType === 'mouse') { mouse.dragging = true; using('keys') } else using('touch') }
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !mouse.dragging) return
    mouse.idle = 0
    sim.look.yaw = Math.max(-3.1, Math.min(3.1, sim.look.yaw - e.movementX * 0.0045))
    sim.look.pitch = Math.max(-1.2, Math.min(1.2, sim.look.pitch - e.movementY * 0.004))
  }
  const release = () => { mouse.dragging = false }
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', clear)
  target.addEventListener('pointerdown', press); addEventListener('pointermove', move); addEventListener('pointerup', release)
  return () => {
    removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', clear)
    target.removeEventListener('pointerdown', press); removeEventListener('pointermove', move); removeEventListener('pointerup', release)
  }
}
export function toggleAssist() {
  const g = useGame.getState()
  g.set({ assist: !g.assist })
  g.toast({ title: g.assist ? 'Free flight' : 'Steady flight' })
}

/** Dead zone, then a curve that is gentle near the middle. */
function curve(v: number, gentle: number, power: number) {
  const { dead, full } = stickTuning, a = Math.abs(v)
  if (a < dead) return 0
  const t = Math.min(1, (a - dead) / (full - dead))
  return Math.sign(v) * (t * gentle + t ** power * (1 - gentle))
}
/** For looking round and moving through menus. */
export const stick = (v: number) => curve(v, 0.45, 3)
/** For roll and pitch: gentler still, for small corrections. */
export const flightStick = (v: number) => curve(v, stickTuning.gentle, stickTuning.power)

let was: boolean[] = []
let smoothX = 0, smoothY = 0, smoothYaw = 0, boosting = false, buzzed = 0, repeat = 0
const pads = () => {
  try { return navigator.getGamepads?.() ?? [] } catch { return [] }
}

export function readInput(dt: number) {
  const g = useGame.getState(), u = sim.controls
  const pad = [...pads()].find((p) => p && p.connected && p.axes.length >= 4)
  const now = pad ? pad.buttons.map((b) => b.pressed || b.value > 0.5) : []
  const hit = (b: number) => now[b] && !was[b]
  const lx = pad ? stick(pad.axes[0]) : 0, ly = pad ? stick(pad.axes[1]) : 0
  const rx = pad ? stick(pad.axes[2]) : 0, ry = pad ? stick(pad.axes[3]) : 0
  if (pad && (now.some(Boolean) || lx || ly || rx || ry)) using('pad')

  if (pad && g.screen !== 'fly') menuPad(hit, ly, lx, ry, dt)
  else if (pad) {
    if (hit(Pad.cross)) actions.photo()
    if (hit(Pad.triangle)) actions.call()
    if (hit(Pad.down)) actions.land()
    if (hit(Pad.square) || hit(Pad.create)) actions.guide()
    if (hit(Pad.options)) actions.pause()
    if (hit(Pad.l3)) toggleAssist()
    if (hit(Pad.r3)) actions.camera()
  }
  // Circle also closes menus, so only a press that began in flight boosts.
  boosting = !!now[Pad.circle] && (boosting || (g.screen === 'fly' && !was[Pad.circle]))
  was = now

  const k = (...c: string[]) => (c.some((x) => keys.has(x)) ? 1 : 0)
  const kx = k('KeyD', 'ArrowRight') - k('KeyA', 'ArrowLeft'), ky = k('KeyS', 'ArrowDown') - k('KeyW', 'ArrowUp')
  // Keys are all or nothing, so ease them in like a thumb on a stick.
  smoothX += (kx - smoothX) * (1 - Math.exp(-dt * 7)); smoothY += (ky - smoothY) * (1 - Math.exp(-dt * 7))
  const flip = g.invert ? -1 : 1
  const clamp = (v: number) => Math.max(-1, Math.min(1, v))
  // Pulling the stick back lifts the nose, as in an aircraft. Invert swaps it.
  u.pitch = clamp((pad ? flightStick(pad.axes[1]) : 0) + smoothY + flightStick(touch.y)) * flip
  u.roll = clamp((pad ? flightStick(pad.axes[0]) : 0) + smoothX + flightStick(touch.x))
  // The shoulder buttons are all or nothing too.
  const yaw = clamp(k('KeyE') - k('KeyQ') + (now[Pad.r1] ? 1 : 0) - (now[Pad.l1] ? 1 : 0))
  smoothYaw += (yaw - smoothYaw) * (1 - Math.exp(-dt * 6))
  u.yaw = smoothYaw
  u.fold = keys.has('Space') || touch.fold || (pad?.buttons[Pad.r2]?.value ?? 0) > 0.25
  u.slow = keys.has('KeyX') || touch.slow || (pad?.buttons[Pad.l2]?.value ?? 0) > 0.25
  u.boost = keys.has('ShiftLeft') || keys.has('ShiftRight') || touch.boost || boosting

  // The right stick looks where you point it, and lets go when you do.
  mouse.idle += dt
  if (rx || ry) {
    const t = 1 - Math.exp(-dt * 7)
    sim.look.yaw += (-rx * 2.7 - sim.look.yaw) * t
    sim.look.pitch += (-ry * 1.1 - sim.look.pitch) * t
  } else if (!mouse.dragging && mouse.idle > (g.device === 'pad' ? 0 : 1.6) && !sim.dock) {
    const t = Math.exp(-dt * 3.5)
    sim.look.yaw *= t; sim.look.pitch *= t
  }

  // Rumble, in short overlapping pulses.
  const { rumble } = sim
  buzzed -= dt
  const motor = (pad as unknown as { vibrationActuator?: { playEffect?: (t: string, o: object) => Promise<unknown> } } | undefined)?.vibrationActuator
  if (g.rumble && motor?.playEffect && buzzed <= 0 && (rumble.low > 0.03 || rumble.high > 0.03) && g.screen === 'fly') {
    buzzed = 0.08
    motor.playEffect('dual-rumble', { duration: 110, strongMagnitude: Math.min(1, rumble.low), weakMagnitude: Math.min(1, rumble.high) }).catch(() => {})
  }
  rumble.low *= Math.exp(-dt * 2.2); rumble.high *= Math.exp(-dt * 6)
}

/** What can be picked out on the open pages of the field guide, in reading order. */
const stops = (book: Element) => [...book.querySelectorAll<HTMLElement>('button, [data-stop]')]
function pick(e?: HTMLElement) {
  e?.focus()
  e?.scrollIntoView({ block: 'nearest' })
}
/** A tick box is small, so its whole line counts. */
const place = (e: HTMLElement) => (e.closest('label') ?? e).getBoundingClientRect()

/** Up or down a page of the field guide: from line to line, or scrolling if there is nothing on it to pick. */
export function stepPage(way: number) {
  const book = document.querySelector('[data-menu] .pages')
  if (!book) return
  const lines = stops(book), i = lines.indexOf(document.activeElement as HTMLElement)
  if (!lines.length) book.scrollTop += way * book.clientHeight * 0.4
  pick(lines[i < 0 ? (way > 0 ? 0 : lines.length - 1) : (i + way + lines.length) % lines.length])
}

/** The stick goes to whatever is nearest that way on the screen, so pushing sideways changes column. */
function moveTo(items: HTMLElement[], dx: number, dy: number, book: Element | null) {
  const at = items.indexOf(document.activeElement as HTMLElement)
  const edge = book ? book.getBoundingClientRect() : null, spine = edge ? (edge.left + edge.right) / 2 : 0
  const onRight = (e: HTMLElement) => { const r = place(e); return (r.left + r.right) / 2 > spine }
  if (at < 0) return pick((dx > 0 && book && items.find(onRight)) || items[dy < 0 ? items.length - 1 : 0])
  const a = place(items[at])
  let best: HTMLElement | undefined, least = Infinity
  for (const e of items) {
    if (e === items[at]) continue
    const b = place(e), across = Math.max(b.left - a.right, a.left - b.right), down = Math.max(b.top - a.bottom, a.top - b.bottom)
    const ahead = dx ? (dx > 0 ? b.left - a.right : a.left - b.right) : dy > 0 ? b.top - a.bottom : a.top - b.bottom
    // Taped photos sit at an angle, so their corners may overlap a little.
    if (ahead < -8 || (book && dy && across > -8)) continue
    const middle = dx ? Math.abs(a.top + a.bottom - b.top - b.bottom) : Math.abs(a.left + a.right - b.left - b.right)
    const far = Math.max(0, ahead) + 2 * Math.max(0, dx ? down : across) + middle * 0.1
    if (far < least) { least = far; best = e }
  }
  if (!best && dy) {
    // Off the end of a column: on to the other page, or round again.
    const other = book ? items.filter((e) => onRight(e) !== onRight(items[at])) : [], rest = other.length ? other : items
    best = rest[dy > 0 ? 0 : rest.length - 1]
  }
  pick(best)
}

/** The left stick moves around the screen; the D-pad goes through the buttons in order; cross presses; circle goes back. */
function menuPad(hit: (b: number) => boolean, ly: number, lx: number, ry: number, dt: number) {
  repeat -= dt
  if (!lx && !ly) repeat = 0
  const dy = hit(Pad.down) ? 1 : hit(Pad.up) ? -1 : 0, dx = hit(Pad.right) ? 1 : hit(Pad.left) ? -1 : 0
  // The stick goes one way at a time, whichever it leans to most.
  const lean = repeat <= 0 && Math.max(Math.abs(lx), Math.abs(ly)) > 0.45, flat = Math.abs(lx) > Math.abs(ly)
  const sx = lean && flat ? Math.sign(lx) : 0, sy = lean && !flat ? Math.sign(ly) : 0
  const items = [...document.querySelectorAll<HTMLElement>('[data-menu] button:not(:disabled, [inert] *), [data-menu] input')]
  let i = items.indexOf(document.activeElement as HTMLElement)
  const at = items[i], g = useGame.getState(), book = document.querySelector('[data-menu] .pages')
  if (sx || sy) repeat = 0.22
  if (book) {
    // The field guide: shoulder buttons change section, only the D-pad turns the page, and the stick moves around on it.
    const tabs = [...document.querySelectorAll<HTMLElement>('[data-menu] [data-section]')]
    const way = hit(Pad.r1) ? 1 : hit(Pad.l1) ? -1 : 0
    if (way) tabs[(tabs.findIndex((t) => t.ariaPressed === 'true') + way + tabs.length) % tabs.length]?.click()
    else if (dx) document.querySelector<HTMLElement>(`[data-turn="${dx}"]`)?.click()
    else if (dy) stepPage(dy)
    else if (sx || sy) {
      const lines = stops(book)
      if (lines.length) moveTo(lines, sx, sy, book); else stepPage(sy)
    }
    book.scrollTop += ry * 900 * dt
  }
  else if ((dx || sx) && at instanceof HTMLInputElement && at.type === 'range') {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(at, String(Number(at.value) + (dx || sx) * Number(at.step || 1) * 5))
    at.dispatchEvent(new Event('input', { bubbles: true }))
  } else if (sx || sy) moveTo(items, sx, sy, null)
  else if (dy || dx) {
    i = (i + (dy || dx) + items.length) % Math.max(1, items.length)
    pick(items[i])
  }
  // A note or a photo has nothing to press, so cross reads on.
  if (hit(Pad.cross)) (book && document.activeElement?.matches('[data-stop]') ? document.querySelector<HTMLElement>('[data-turn="1"]') : at ?? items[0])?.click()
  if ((g.screen === 'pause' || g.screen === 'guide') && (hit(Pad.circle) || hit(Pad.options) || (g.screen === 'guide' && hit(Pad.square)))) g.set({ screen: 'fly' })
}
