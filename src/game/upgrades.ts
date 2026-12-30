import { heatTuning, lightTuning } from '../config/tuning.ts'
const { prices } = lightTuning

export type UpgradeId = 'hull' | 'cooling' | 'engine' | 'wings' | 'voice' | 'lantern'
export type Upgrade = { id: UpgradeId; name: string; levels: { cost: number; text: string }[] }

/** Fitted while parked on a Giant. She pays with her own light. */
export const upgrades: Upgrade[] = [
  { id: 'hull', name: 'Pressure hull', levels: [{ cost: prices.hull[0], text: 'Dive 2 km deeper: far enough to meet what lives in the storm.' }, { cost: prices.hull[1], text: 'Another 2 km, into the hot dark.' }] },
  { id: 'cooling', name: 'Engine cooling', levels: [{ cost: prices.cooling[0], text: 'Shed heat half as fast again.' }, { cost: prices.cooling[1], text: 'Shed heat twice as fast, even in warm air.' }] },
  { id: 'engine', name: 'Boost', levels: [{ cost: prices.engine[0], text: 'A third more push.' }, { cost: prices.engine[1], text: 'Two thirds more. Hold on.' }] },
  { id: 'wings', name: 'Long wings', levels: [{ cost: prices.wings[0], text: 'More lift: tighter turns and slower flight without falling.' }] },
  { id: 'voice', name: 'Deep voice', levels: [{ cost: prices.voice[0], text: 'Your call carries twice as far and calms a herd faster.' }] },
  { id: 'lantern', name: 'Lantern', levels: [{ cost: prices.lantern[0], text: 'Carry up to 90 light.' }, { cost: prices.lantern[1], text: 'Carry up to 130 light.' }] },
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
export const nextLevel = (u: Upgrade, fitted: Fitted) => u.levels[fitted[u.id] ?? 0]
