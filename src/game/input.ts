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

/** Up or down a page of the field guide: from line to line, or scrolling if there is nothing on it to press. */
export function stepPage(way: number) {
  const book = document.querySelector('[data-menu] .pages')
  if (!book) return
  const lines = [...book.querySelectorAll<HTMLElement>('button:not(:disabled)')], i = lines.indexOf(document.activeElement as HTMLElement)
  if (!lines.length) book.scrollTop += way * book.clientHeight * 0.4
  const next = lines[i < 0 ? (way > 0 ? 0 : lines.length - 1) : (i + way + lines.length) % lines.length]
  next?.focus()
  next?.scrollIntoView({ block: 'nearest' })
}

/** D-pad or left stick moves between buttons; cross presses; circle goes back. */
function menuPad(hit: (b: number) => boolean, ly: number, lx: number, ry: number, dt: number) {
  repeat -= dt
  if (!lx && !ly) repeat = 0
  const step = (v: number) => (Math.abs(v) > 0.45 && repeat <= 0 ? Math.sign(v) : 0)
  const dy = (hit(Pad.down) ? 1 : hit(Pad.up) ? -1 : 0) || step(ly)
  const dx = (hit(Pad.right) ? 1 : hit(Pad.left) ? -1 : 0) || (dy ? 0 : step(lx))
  const items = [...document.querySelectorAll<HTMLElement>('[data-menu] button:not(:disabled, [inert] *), [data-menu] input')]
  let i = items.indexOf(document.activeElement as HTMLElement)
  const at = items[i], g = useGame.getState(), book = document.querySelector('[data-menu] .pages')
  if (dy || dx) repeat = book && dx ? 0.6 : 0.22
  if (book) {
    // The field guide: shoulder buttons change section, left and right turn the page, and up and down stay on it.
    const tabs = [...document.querySelectorAll<HTMLElement>('[data-menu] [data-section]')]
    const way = hit(Pad.r1) ? 1 : hit(Pad.l1) ? -1 : 0
    if (way) tabs[(tabs.findIndex((t) => t.ariaPressed === 'true') + way + tabs.length) % tabs.length]?.click()
    else if (dx) document.querySelector<HTMLElement>(`[data-turn="${dx}"]`)?.click()
    else if (dy) stepPage(dy)
    book.scrollTop += ry * 900 * dt
  }
  else if (dx && at instanceof HTMLInputElement && at.type === 'range') {
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!
    set.call(at, String(Number(at.value) + dx * Number(at.step || 1) * 5))
    at.dispatchEvent(new Event('input', { bubbles: true }))
  } else if (dy || dx) {
    i = (i + (dy || dx) + items.length) % Math.max(1, items.length)
    items[i]?.focus()
    items[i]?.scrollIntoView({ block: 'nearest' })
  }
  if (hit(Pad.cross)) (at ?? items[0])?.click()
  if ((g.screen === 'pause' || g.screen === 'guide') && (hit(Pad.circle) || hit(Pad.options) || (g.screen === 'guide' && hit(Pad.square)))) g.set({ screen: 'fly' })
}
