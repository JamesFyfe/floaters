import { heatTuning } from '../config/tuning.ts'
import { allEntries } from './guide.ts'

export type UpgradeId = 'hull' | 'cooling' | 'engine' | 'wings' | 'voice'
export type Upgrade = { id: UpgradeId; name: string; levels: { cost: number; text: string }[] }

/** Fitted while parked on a Giant. Insight from the field guide pays for them. */
export const upgrades: Upgrade[] = [
  { id: 'hull', name: 'Pressure hull', levels: [{ cost: 40, text: 'Dive 2 km deeper: far enough to meet what lives in the storm.' }, { cost: 70, text: 'Another 2 km, into the hot dark.' }] },
  { id: 'cooling', name: 'Engine cooling', levels: [{ cost: 30, text: 'Shed heat half as fast again.' }, { cost: 60, text: 'Shed heat twice as fast, even in warm air.' }] },
  { id: 'engine', name: 'Boost', levels: [{ cost: 35, text: 'A third more push.' }, { cost: 60, text: 'Two thirds more. Hold on.' }] },
  { id: 'wings', name: 'Long wings', levels: [{ cost: 35, text: 'More lift: tighter turns and slower flight without falling.' }] },
  { id: 'voice', name: 'Deep voice', levels: [{ cost: 25, text: 'Your call carries twice as far and calms a herd faster.' }] },
]
export type Fitted = Partial<Record<UpgradeId, number>>

export type Mods = { crush: number; cool: number; coolDeep: number; boost: number; lift: number; voice: number }
export function modsFor(f: Fitted): Mods {
  const l = (id: UpgradeId) => f[id] ?? 0
  return {
    crush: heatTuning.crushDepth - 2000 * l('hull'),
    cool: [1, 1.5, 2][l('cooling')], coolDeep: [0, 0.008, 0.03][l('cooling')],
    boost: [1, 1.33, 1.66][l('engine')], lift: l('wings') ? 1.3 : 1, voice: l('voice') ? 2 : 1,
  }
}
export function insightLeft(found: string[], fitted: Fitted) {
  const earned = allEntries.reduce((n, e) => n + (found.includes(e.id) ? e.insight : 0), 0)
  const spent = upgrades.reduce((n, u) => n + u.levels.slice(0, fitted[u.id] ?? 0).reduce((m, l) => m + l.cost, 0), 0)
  return earned - spent
}
export const nextLevel = (u: Upgrade, fitted: Fitted) => u.levels[fitted[u.id] ?? 0]
