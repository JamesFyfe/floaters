import { useEffect, useRef } from 'react'
import { audio } from '../audio/audio.ts'
import { prompts } from '../game/input.ts'
import { sim } from '../game/sim.ts'
import { useGame } from '../state/store.ts'

export function Title({ ready }: { ready: boolean }) {
  const { device, goal, found, set, toast } = useGame()
  const go = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (ready) go.current?.focus() }, [ready])
  const begin = (fresh: boolean) => {
    audio.start()
    if (fresh) set({ goal: 0, found: [], fitted: {} })
    // Past the first meeting, she has already turned over.
    const old = sim.giants[0]
    if (!fresh && goal > 3) { old.awake = true; old.roll = 0; old.eye = 1 }
    set({ screen: 'fly' })
    setTimeout(() => { if (audio.muted) toast({ title: 'Click once for sound', text: 'Browsers keep pages silent until a click or a key press.' }) }, 900)
    if (device === 'touch') document.documentElement.requestFullscreen?.().catch(() => {})
  }
  const p = prompts[device]
  const going = goal > 0 || found.length > 0
  return (
    <div className="title" data-menu>
      <h1>Floaters</h1>
      <p className="lead">Fold your wings to dive. Spread them to soar. Something out here is alive.</p>
      <div className="row">
        <button ref={go} className="main" disabled={!ready} onClick={() => begin(!going)}>{ready ? (going ? 'Continue' : 'Fly') : 'Making clouds…'}</button>
        {going && <button onClick={() => begin(true)}>Start over</button>}
      </div>
      <dl className="controls">
        <div><dt>{device === 'pad' ? 'Left stick' : device === 'keys' ? 'W A S D' : 'Left thumb'}</dt><dd>Roll and pitch</dd></div>
        {p.yaw && <div><dt>{p.yaw}</dt><dd>Yaw</dd></div>}
        <div><dt>{p.fold}</dt><dd>Fold wings and dive</dd></div>
        <div><dt>{p.boost}</dt><dd>Boost</dd></div>
        <div><dt>{device === 'pad' ? 'Right stick' : device === 'keys' ? 'Drag' : p.camera}</dt><dd>Look around</dd></div>
      </dl>
      {device === 'keys' && <p className="hint">Best with a PS5 controller. Connect it and press any button.</p>}
    </div>
  )
}
