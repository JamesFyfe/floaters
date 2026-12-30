import { useEffect, useRef, useState } from 'react'
import { Restart } from './Pause.tsx'
import { audio } from '../audio/audio.ts'
import { prompts } from '../game/input.ts'
import { newJourney } from '../game/journey.ts'
import { useGame } from '../state/store.ts'

export function Title({ ready }: { ready: boolean }) {
  const { device, goal, journey, found, set, toast } = useGame()
  const [confirm, ask] = useState(false)
  const go = useRef<HTMLButtonElement>(null)
  useEffect(() => { if (ready) go.current?.focus() }, [ready, confirm])
  const begin = (fresh: boolean) => {
    audio.start()
    if (fresh) newJourney()
    set({ screen: 'fly' })
    setTimeout(() => { if (audio.muted) toast({ title: 'Click for sound' }) }, 900)
    if (device === 'touch') document.documentElement.requestFullscreen?.().catch(() => {})
  }
  const p = prompts[device]
  const going = goal > 0 || found.length > 0 || journey.day > 1 || journey.carried > 0
  if (confirm) return <Restart cancel={() => ask(false)} start={() => begin(true)} />
  return (
    <div className="title" data-menu>
      <h1>Floaters</h1>
      <p className="lead">Bring light home to the herd.</p>
      <div className="row">
        <button ref={go} className="main" disabled={!ready} onClick={() => begin(!going)}>{ready ? (going ? `Continue · Day ${journey.day}` : 'Fly') : 'Making clouds…'}</button>
        {going && <button disabled={!ready} onClick={() => ask(true)}>Start over</button>}
      </div>
      <dl className="controls">
        <div><dt>{device === 'pad' ? 'Left stick' : device === 'keys' ? 'W A S D' : 'Left thumb'}</dt><dd>Roll and pitch</dd></div>
        {p.yaw && <div><dt>{p.yaw}</dt><dd>Yaw</dd></div>}
        <div><dt>{p.fold}</dt><dd>Fold wings and dive</dd></div>
        <div><dt>{p.slow}</dt><dd>Spread wings and slow down</dd></div>
        <div><dt>{p.boost}</dt><dd>Boost</dd></div>
        <div><dt>{device === 'pad' ? 'Right stick' : device === 'keys' ? 'Drag' : p.camera}</dt><dd>Look around</dd></div>
      </dl>
      {device === 'keys' && <p className="hint">Best with a PS5 controller. Connect it and press any button.</p>}
    </div>
  )
}
