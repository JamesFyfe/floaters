import { create } from 'zustand'
import type { Fitted } from '../game/upgrades.ts'
import type { Quality } from '../config/tuning.ts'

export type Device = 'pad' | 'keys' | 'touch'
export type Screen = 'title' | 'fly' | 'pause' | 'guide'
export type Hud = {
  speed: number; height: number; layer: string; heat: number; hull: number; overheated: boolean
  stall: boolean; mood: number | null; moodWord: string; who: string; canLand: boolean; crushing: boolean; docked: boolean; rising: number
}
export type Toast = { id: number; title: string; text?: string; insight?: number }
export type Photo = { id: number; src: string; caption: string }

const key = 'floaters'
type Saved = { quality: Quality; invert: boolean; volume: number; music: number; steady: boolean; sandbox: boolean; found: string[]; fitted: Fitted; goal: number; rumble: boolean; trust: Record<string, number>; friends: number }
function load(): Partial<Saved> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<Saved>
  } catch {
    return {}
  }
}
const saved = load()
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
  assist: saved.steady ?? touchFirst,
  sandbox: saved.sandbox ?? false,
  rumble: saved.rumble ?? true,
  found: saved.found ?? [],
  fitted: saved.fitted ?? {},
  goal: saved.goal ?? 0,
  trust: saved.trust ?? {},
  friends: saved.friends ?? 0,
  hud: { speed: 150, height: 700, layer: 'Cloud tops', heat: 0, hull: 1, overheated: false, stall: false, mood: null, moodWord: '', who: '', canLand: false, crushing: false, docked: false, rising: 0 },
  toasts: [],
  photos: [],
  marker: null,
  set,
  toast: (t) => {
    const id = ++toastId
    set((s) => ({ toasts: [...s.toasts.slice(-1), { ...t, id }] }))
    setTimeout(() => set((s) => ({ toasts: s.toasts.filter((x) => x.id !== id) })), t.text ? 7000 : 3800)
  },
}))

useGame.subscribe((s, was) => {
  if (s.quality === was.quality && s.invert === was.invert && s.volume === was.volume && s.music === was.music && s.assist === was.assist
    && s.sandbox === was.sandbox && s.rumble === was.rumble && s.found === was.found && s.fitted === was.fitted && s.goal === was.goal && s.trust === was.trust && s.friends === was.friends) return
  try {
    const { quality, invert, volume, music, assist, sandbox, found, fitted, goal, rumble, trust, friends } = s
    localStorage.setItem(key, JSON.stringify({ quality, invert, volume, music, steady: assist, sandbox, found, fitted, goal, rumble, trust, friends } satisfies Saved))
  } catch { /* private browsing: play without saving */ }
})
