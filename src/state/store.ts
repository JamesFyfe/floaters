import { create } from 'zustand'
import type { Fitted } from '../game/upgrades.ts'
import { goals } from '../game/guide.ts'
import { journeyTuning as J, lightTuning, type Quality } from '../config/tuning.ts'

export type Device = 'pad' | 'keys' | 'touch'
export type Screen = 'title' | 'fly' | 'pause' | 'guide' | 'dawn' | 'end'
export type Hud = {
  light: number; capacity: number; day: number; canRest: boolean; canGift: boolean; hunted: boolean
  speed: number; height: number; layer: string; heat: number; hull: number; overheated: boolean
  mood: number | null; moodWord: string; who: string; canLand: boolean; crushing: boolean; docked: boolean; rising: number
}
/** `page` marks a new page in the field guide, which holds the rest of the words. */
export type Toast = { id: number; title: string; page?: boolean }
export type Photo = { id: number; src: string; caption: string }

const key = 'floaters'
export type GiantLight = { light: number; faltering: boolean; left: boolean }
export type Journey = {
  day: number; giants: Record<string, GiantLight>; young: number
  resume?: { tod: number; hunted: boolean; birth: boolean; parked?: string; x: number; y: number; z: number; heading: number }
  sources?: string[]
  changing: { visited?: boolean; given: number; state: 'hidden' | 'found' | 'ember' | 'gone' }
  broughtToday: number; bornToday: number; lostToday: number; done: boolean
  carried: number; taken: string[]
}
export function firstDay(): Journey {
  const giants: Journey['giants'] = {}
  for (const [name, light] of Object.entries(J.start)) giants[name] = { light, faltering: false, left: false }
  return { day: 1, giants, young: J.young, changing: { given: 0, state: 'hidden' }, broughtToday: 0, bornToday: 0, lostToday: 0, done: false, carried: 0, taken: [] }
}

type Saved = { journey: Journey; quality: Quality; invert: boolean; volume: number; music: number; level: boolean; sandbox: boolean; found: string[]; fitted: Fitted; goal: number; rumble: boolean; trust: Record<string, number>; friends: number }
function load(): Partial<Saved> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Saved>
  } catch {
    return {}
  }
}
const unit = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
const count = (n: number, max = Number.MAX_SAFE_INTEGER) => Number.isInteger(n) && n >= 0 && n <= max
const strings = (a: unknown): a is string[] => Array.isArray(a) && a.every(v => typeof v === 'string')
const index = (id: string) => goals.findIndex(g => g.id === id)

function validJourney(j: Journey, capacity: number) {
  if (!j || !count(j.day, J.days) || !j.day || !count(j.young, 30) || !count(j.carried, capacity)
    || !count(j.broughtToday) || !count(j.bornToday) || !count(j.lostToday) || typeof j.done !== 'boolean'
    || !strings(j.taken) || !j.giants || typeof j.giants !== 'object' || !j.changing) return false
  const { state, given, visited } = j.changing
  if (!['hidden', 'found', 'ember', 'gone'].includes(state) || !count(given, J.ember + lightTuning.capacities[2])
    || (visited !== undefined && typeof visited !== 'boolean') || (state === 'hidden' && given !== 0)
    || (j.day < J.changingDay && state !== 'hidden') || (j.day >= J.revealDay && state === 'hidden')
    || (state === 'ember' && (j.day < J.revealDay || given < J.ember))
    || (state === 'gone' && j.day !== J.days) || (j.day === J.days && state !== 'ember' && state !== 'gone')
    || (j.done && j.day !== J.days)) return false
  const names = Object.keys(J.start)
  if (state === 'ember') names.push('Ember')
  if (Object.keys(j.giants).length !== names.length) return false
  let living = 0
  for (const name of names) {
    const home = j.giants[name]
    if (!home || !count(home.light, J.maxLight) || typeof home.left !== 'boolean' || typeof home.faltering !== 'boolean') return false
    if (!home.left) living++
  }
  return living > 0
}

export function migrate(save: Partial<Saved>) {
  const clean: Partial<Saved> = {}
  if (!save || typeof save !== 'object') save = {}
  for (const k of ['level', 'sandbox', 'invert', 'rumble'] as const) if (typeof save[k] === 'boolean') clean[k] = save[k]
  for (const k of ['volume', 'music', 'friends'] as const) if (unit(save[k]!)) clean[k] = save[k]
  if (save.quality && ['low', 'medium', 'high'].includes(save.quality)) clean.quality = save.quality
  if (Array.isArray(save.found)) clean.found = save.found.filter(v => typeof v === 'string')
  if (save.trust && typeof save.trust === 'object') clean.trust = Object.fromEntries(Object.entries(save.trust).filter(([, v]) => unit(v)))
  if (save.fitted && typeof save.fitted === 'object') {
    const fitted: Fitted = {}
    for (const id of Object.keys(lightTuning.prices) as (keyof Fitted)[]) {
      const level = save.fitted[id]
      if (level !== undefined && count(level, lightTuning.prices[id].length)) fitted[id] = level
    }
    clean.fitted = fitted
  }
  let goal = count(save.goal!) ? save.goal! : 0
  const j = save.journey
  if (!j || !validJourney(j, lightTuning.capacities[clean.fitted?.lantern ?? 0])) {
    // The old route went straight from landing to the Spot.
    return { ...clean, goal: j === undefined ? Math.min(goal, index('gather')) : 0, journey: firstDay() }
  }
  const journey = { ...j, taken: j.taken.slice(-lightTuning.maxTaken) }
  if (!strings(j.sources)) delete journey.sources
  if (j.done) goal = index('free')
  else if (j.day === J.days) goal = goal === index('chorus') ? goal : index('spot')
  else if (j.day > 1 || goal > index('journey')) goal = index('journey')
  else if (goal === index('bring') && !j.carried) goal = index('gather')
  else if (goal <= index('gather') && j.carried) goal = index('bring')
  return { ...clean, goal, journey }
}
const saved = migrate(load() ?? {})
const touchFirst = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches

export type Game = {
  screen: Screen
  device: Device
  quality: Quality
  invert: boolean
  volume: number
  /** Music on its own, under the main volume. */
  music: number
  /** Steady flight: banks and levels itself, no loops or rolls. */
  assist: boolean
  sandbox: boolean
  rumble: boolean
  found: string[]
  fitted: Fitted
  goal: number
  journey: Journey
  /** What each Giant makes of you, by name, and how well the Drifters know you. */
  trust: Record<string, number>
  friends: number
  hud: Hud
  toasts: Toast[]
  photos: Photo[]
  marker: { x: number; y: number; on: boolean; far: number; behind: boolean } | null
  set: (part: Partial<Game>) => void
  toast: (t: Omit<Toast, 'id'>) => void
}
let toastId = 0
export const useGame = create<Game>((set) => ({
  screen: 'title',
  device: touchFirst ? 'touch' : 'keys',
  quality: saved.quality ?? (touchFirst ? 'low' : 'high'),
  invert: saved.invert ?? false,
  volume: saved.volume ?? 0.8,
  music: saved.music ?? 0.8,
  // Saved as `level`: the older `steady` was too easily switched on by a click of the stick.
  assist: saved.level ?? touchFirst,
  sandbox: saved.sandbox ?? false,
  rumble: saved.rumble ?? true,
  found: saved.found ?? [],
  fitted: saved.fitted ?? {},
  goal: saved.goal, journey: saved.journey,
  trust: saved.trust ?? {},
  friends: saved.friends ?? 0,
  hud: { light: saved.journey.carried, capacity: lightTuning.capacities[saved.fitted?.lantern ?? 0], day: saved.journey.day, canRest: false, canGift: false, hunted: false, speed: 150, height: 700, layer: 'Cloud tops', heat: 0, hull: 1, overheated: false, mood: null, moodWord: '', who: '', canLand: false, crushing: false, docked: false, rising: 0 },
  toasts: [],
  photos: [],
  marker: null,
  set,
  toast: (t) => {
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts.slice(-1), { ...t, id }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), 3800)
  },
}))

export function saveGame(s: Game) {
  try {
    const { quality, invert, volume, music, assist, sandbox, found, fitted, goal, journey, rumble, trust, friends } = s
    localStorage.setItem(key, JSON.stringify({ quality, invert, volume, music, level: assist, sandbox, found, fitted, goal, journey, rumble, trust, friends } satisfies Saved))
  } catch { /* private browsing: play without saving */ }
}
