/** Every number worth tuning. Metres, seconds, radians, unless a name says otherwise. */

export const flightTuning = {
  gravity: 24.8,
  /** Height over which the air thins by a factor of e. The real sky squeezed about four times. */
  scaleHeight: 11000,
  /** Lift the wings can make, m/s² per (m/s)², in air of density 1. */
  liftSpread: 0.0027,
  liftFolded: 0.0006,
  /** How quickly the flight path swings round to the nose, per second. */
  gripSpread: 2.6,
  gripFolded: 1.1,
  dragSpread: 4.5e-5,
  dragFolded: 3.6e-5,
  /** Drag that comes from lifting: hard turns and slow flight cost speed. */
  dragInduced: 0.035,
  /** Speeds past which drag climbs steeply, so folding is the way to go fast. */
  wallSpread: 205,
  wallFolded: 350,
  wallDragSpread: 0.006,
  wallDragFolded: 0.0045,
  cruiseSpeed: 150,
  cruiseThrust: 7,
  boostThrust: 24,
  foldRate: 3.2,
  /** Wings spread wide: much more lift and drag, so it settles at a slow speed without falling. */
  liftSlow: 0.02,
  dragSlow: 9e-4,
  slowSpeed: 80,
  slowRate: 2.4,
  maxBank: 1.15,
  bankRate: 3.4,
  pitchRate: 0.85,
  maxPitch: 1.35,
  rollRate: 2.6,
  /** Extra turn beyond what the bank alone would give, so turning feels lively. */
  turnBoost: 1.5,
  yawRate: 0.75,
  /** Free flight: the stick turns the aircraft directly, all the way round. */
  freeRoll: 3.6,
  freePitch: 1.35,
  /** How gently it comes back to level with the stick let go, per second. */
  freeLevel: 0.55,
  /** Extra lift while pulling hard, so loops are tight. */
  freeLift: 3.4,
  step: 1 / 120,
} as const

/**
 * How stick travel becomes roll and pitch. `gentle` is the share that answers in step with the stick; the rest
 * grows with `power`, so it builds late. Half deflection gives about a seventh of full rate.
 */
export const stickTuning = { dead: 0.1, full: 0.97, gentle: 0.12, power: 3 } as const

/** The view behind the aircraft in free flight. Rates are per second. */
export const cameraTuning = {
  follow: 6,
  /** Below this bank the view stays flat; by `fullBank` it rolls all the way with the aircraft. Radians. */
  flatBank: 0.24,
  fullBank: 1.6,
  /** How tightly the roll follows. It is eased in as well as out: lower is softer and trails further behind. */
  rollEase: 7,
} as const

export const heatTuning = {
  cruise: 0.022,
  boost: 0.17,
  /** Overheated engines stay shut down until they cool to this. */
  restart: 0.55,
  /** Heat shed per second in cold high air and in deep air. */
  coolHigh: 0.13,
  coolDeep: 0.012,
  /** As built. Each hull upgrade adds 2 km. */
  crushDepth: -5800,
  crushRate: 0.035,
  overheatDamage: 0.03,
  repair: 0.02,
} as const

export type LayerId = 'haze' | 'tops' | 'brown' | 'storm' | 'dark'
export const layers: { id: LayerId; name: string; floor: number }[] = [
  { id: 'haze', name: 'High haze', floor: 3200 },
  { id: 'tops', name: 'Cloud tops', floor: -1200 },
  { id: 'brown', name: 'Brown canyons', floor: -4600 },
  { id: 'storm', name: 'Storm layer', floor: -8000 },
  { id: 'dark', name: 'The hot dark', floor: -Infinity },
]
export const skyLimits = { ceiling: 7000, floor: -11500 }

export const timeTuning = {
  /** Real seconds in a game day. */
  dayLength: 1200,
  /** 0 sunrise, 0.25 noon, 0.5 sunset, 0.75 midnight. */
  start: 0.05,
}

export const herdTuning = {
  speed: 38,
  /** The herd notices you inside this distance from a creature's skin. */
  notice: 1500,
  calmRate: 0.022,
  scareBoost: 0.16,
  scareFast: 0.07,
  scareBump: 0.25,
  drift: 0.004,
  gentleSpeed: 215,
  callCalm: 0.16,
}

export const thermalTuning = {
  cell: 4200,
  radius: 420,
  strength: 62,
  floor: -3500,
  top: 3400,
}

/** The Great Red Spot, far smaller than life: a wall of cloud round a calm eye, where the Giants gather. */
export const spotTuning = { x: 1500, z: -36000, eye: 3500, crest: 5400, edge: 10500, top: 5000, wind: 70, lift: 26 }

export type Quality = 'low' | 'medium' | 'high'
/** `cloudScale` is how much of the screen's sharpness the clouds are worked out at each frame, `cloudSharp` what they build up to. */
export const qualityPresets: Record<Quality, { label: string; dpr: number; cloudScale: number; cloudSharp: number; steps: number; grow: number; msaa: number; motes: number }> = {
  low: { label: 'Low', dpr: 1, cloudScale: 0.3, cloudSharp: 0.6, steps: 96, grow: 0.045, msaa: 0, motes: 900 },
  medium: { label: 'Medium', dpr: 1.25, cloudScale: 0.36, cloudSharp: 0.75, steps: 130, grow: 0.034, msaa: 2, motes: 1600 },
  high: { label: 'High', dpr: 1.75, cloudScale: 0.42, cloudSharp: 0.8, steps: 176, grow: 0.026, msaa: 4, motes: 2600 },
}

export const lightTuning = {
  capacities: [60, 90, 130], maxGlow: 1.5, pickup: 45, cell: 3300, radius: 1,
  minDrops: 5, upperMin: 7, maxDrops: 8, spacing: 90, bend: 0.055, attempts: 12,
  brownChance: 0.35, brown: 2, stormTop: -4600, stormBase: -8000, stormMin: 5, stormMax: 9, dark: 15,
  bands: [[-4000, -2000], [-5650, -5000], [-8000, -5900], [-10800, -8300]],
  maxTaken: 2048, moteLift: 18, moteRate: 1, moteLimit: 12,
  lampReward: 12, lampWait: 90, lampTolerance: 0.35, lampRange: 3800, lampPause: 1.7,
  netReward: 10, captiveReward: 8, veilReward: 4, veilWait: 60, veilLimit: 30,
  fallLines: 6, fallSpacing: 75, fallSpread: 2400, fallRise: 900, fallAttempts: 48,
  joinRange: 1400, joinSeconds: 90,
  giveSeconds: 2, trust: 0.002, pulseDecay: 2, minimumLoss: 5,
  prices: { hull: [25, 45], cooling: [20, 40], engine: [25, 40], wings: [25], voice: [15], lantern: [25, 45] },
} as const

export const journeyTuning = {
  start: { Oona: 30, Brim: 35, Tull: 25, Sorrel: 40 }, maxLight: 100, nightCost: 30,
  days: 6, dusk: 0.5, night: 0.985, young: 16, ember: 90,
  dawn: 0.025, warning: 0.42, fade: 0.9, startZ: -9000, outside: 12000, lag: 4000, roam: 3000,
  changingDay: 3, revealDay: 4, sight: 3500, giftRange: 650, giftSpeed: 200, stillScale: 0.15, emberScale: 0.4, emberLight: 50,
}

export const hunterTuning = {
  huntDay: 2, dusk: 0.415, climbAway: 650, threshold: 8, ceiling: -500, rise: 2300, notice: -1700, trail: 13, brightTrail: 5,
  speed: 262, extraSpeed: 14, spill: 0.35, returnAfter: 35, gaze: 40,
  cloud: 0.45, hide: 3, extraHide: 1.5, veil: 220, tenders: 2.3, escape: 2600, breakSpeed: 215, sprint: 1.25,
}
