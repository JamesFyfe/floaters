import { useEffect, useRef, useState } from 'react'
import { qualityPresets, type Quality } from '../config/tuning.ts'
import { currentGoal, newJourney } from '../game/journey.ts'
import { fillPrompts, prompts } from '../game/input.ts'
import { moments, show } from '../game/life/events.ts'
import { goTo, sim } from '../game/sim.ts'
import { setLight } from '../scene/air.ts'
import { useGame } from '../state/store.ts'

const places = [['herd', 'The herd'], ['spot', 'The Red Spot'], ['haze', 'High haze'], ['brown', 'Brown canyons'], ['storm', 'Storm layer'], ['dark', 'The hot dark']] as const
const times = [['Dawn', 0.03], ['Noon', 0.22], ['Sunset', 0.455], ['Night', 0.7]] as const

export function Restart({ cancel, start }: { cancel: () => void; start: () => void }) {
  const first = useRef<HTMLButtonElement>(null)
  useEffect(() => first.current?.focus(), [])
  return (
    <div className="sheet pause" data-menu>
      <header><h1>Start a new journey?</h1></header>
      <p>The whole game starts again from the first flight. This erases your light, upgrades, photos and everything in the field guide. Only your settings are kept.</p>
      <div className="row restart">
        <button ref={first} className="main" onClick={cancel}>Cancel</button>
        <button onClick={start}>Start a new journey</button>
      </div>
    </div>
  )
}

export function Pause() {
  const s = useGame()
  const first = useRef<HTMLButtonElement>(null)
  const [confirm, ask] = useState(false)
  const [, redraw] = useState(0)
  useEffect(() => first.current?.focus(), [confirm])
  const p = prompts[s.device]
  const back = () => s.set({ screen: 'fly' })
  const Check = ({ k, label }: { k: 'invert' | 'assist' | 'rumble' | 'sandbox'; label: string }) => (
    <label className="check"><input type="checkbox" checked={s[k]} onChange={(e) => s.set({ [k]: e.target.checked })} />{label}</label>
  )
  if (confirm) return <Restart cancel={() => ask(false)} start={newJourney} />
  return (
    <div className="sheet pause" data-menu>
      <header>
        <h1>Paused</h1>
        <button ref={first} className="main" onClick={back}>Back to flying</button>
        <button onClick={() => s.set({ screen: 'guide' })}>Field guide</button>
        <button onClick={() => ask(true)}>New journey</button>
      </header>
      <p className="now">Day {s.journey.day}. {fillPrompts(currentGoal().text, s.device)}</p>
      <div className="cols">
        <section>
          <h2>Settings</h2>
          <div className="pick" role="group" aria-label="Graphics">
            <span>Graphics</span>
            {(Object.keys(qualityPresets) as Quality[]).map((q) => <button key={q} aria-pressed={s.quality === q} onClick={() => { sim.renderScale = 1; s.set({ quality: q }) }}>{qualityPresets[q].label}</button>)}
          </div>
          <label className="slide"><span>Volume</span><input type="range" min={0} max={1} step={0.01} value={s.volume} onChange={(e) => s.set({ volume: Number(e.target.value) })} /></label>
          <label className="slide"><span>Music</span><input type="range" min={0} max={1} step={0.01} value={s.music} onChange={(e) => s.set({ music: Number(e.target.value) })} /></label>
          <Check k="invert" label="Invert pitch: push forward to climb" />
          <Check k="assist" label="Steady flight: levels itself, no loops or rolls" />
          <Check k="rumble" label="Controller rumble" />
          <h2>Time of day</h2>
          <div className="pick">{times.map(([n, t]) => <button key={n} onClick={() => { sim.tod = t; setLight(t, sim.time); redraw((x) => x + 1) }}>{n}</button>)}</div>
          <h2>Go to</h2>
          {!s.sandbox && s.journey.carried > 0 && <p>Go to and Moments leave your carried light behind.</p>}
          <div className="pick">{places.map(([id, n]) => <button key={id} onClick={() => { goTo(id); back() }}>{n}</button>)}</div>
          <h2>Moments</h2>
          <div className="pick">{moments.map(([id, n]) => <button key={id} onClick={() => { show(id); setLight(sim.tod, sim.time); back() }}>{n}</button>)}</div>
          <Check k="sandbox" label="Sandbox protects you, your light and the herd" />
        </section>
        <section>
          <h2>Controls</h2>
          <table>
            <tbody>
              {([
                [s.device === 'pad' ? 'Left stick' : s.device === 'keys' ? 'W A S D or arrows' : 'Left thumb', 'Roll and pitch. Hold it over to roll or loop'],
                ...(p.yaw ? [[p.yaw, 'Yaw left and right']] : []),
                [p.fold, 'Fold wings: hold to dive'], [p.slow, 'Spread wings: hold to fly slowly'], [p.boost, 'Boost: hold'], [s.device === 'pad' ? 'Right stick' : s.device === 'keys' ? 'Drag the mouse' : p.camera, 'Look around'],
                [p.photo, 'Take a photo'], [p.call, 'Call, give light or rest'], [p.land, 'Land and launch'], [p.camera, 'Switch camera'], [p.guide, 'Field guide'],
                [s.device === 'pad' ? 'L3' : s.device === 'keys' ? 'H' : 'Settings', 'Free or steady flight'],
              ] as [string, string][]).map(([k, t], i) => <tr key={i}><td><kbd>{k}</kbd></td><td>{t}</td></tr>)}
            </tbody>
          </table>
        </section>
      </div>
    </div>
  )
}
