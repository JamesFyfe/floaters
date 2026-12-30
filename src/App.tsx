import { Canvas } from '@react-three/fiber'
import { Component, useEffect, useState, type ReactNode } from 'react'
import { audio } from './audio/audio.ts'
import { qualityPresets } from './config/tuning.ts'
import { noisePixels, weatherPixels } from './game/sky.ts'
import { checkpoint, sim } from './game/sim.ts'
import { Aircraft } from './scene/Aircraft.tsx'
import { Creatures } from './scene/Creatures.tsx'
import { Director } from './scene/Director.tsx'
import { Motes } from './scene/Motes.tsx'
import { Pipeline } from './scene/Pipeline.tsx'
import { useGame } from './state/store.ts'
import { Dawn } from './ui/Dawn.tsx'
import { FieldGuide } from './ui/FieldGuide.tsx'
import { Hud } from './ui/Hud.tsx'
import { Pause } from './ui/Pause.tsx'
import { Title } from './ui/Title.tsx'
import { TouchControls } from './ui/TouchControls.tsx'

class Boundary extends Component<{ children: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) { return { error } }
  render() {
    if (!this.state.error) return this.props.children
    return <div className="failed"><h1>Couldn’t start the sky</h1><p>This needs a browser with WebGL 2. Try a current version of Chrome, Edge, Safari or Firefox with graphics acceleration on.</p><pre>{this.state.error.message}</pre></div>
  }
}

// For poking at the game from the browser console.
Object.assign(window, { sim, game: useGame })

export function App() {
  const [ready, setReady] = useState(false)
  const screen = useGame((s) => s.screen)
  const quality = useGame((s) => s.quality)
  useEffect(() => {
    // Let the first words paint before the clouds are made.
    const t = setTimeout(() => { noisePixels(); weatherPixels(); setReady(true) }, 60)
    return () => clearTimeout(t)
  }, [])
  useEffect(() => {
    const wake = () => { if (audio.ctx || useGame.getState().screen !== 'title') audio.start() }
    addEventListener('pointerdown', wake); addEventListener('keydown', wake)
    return () => { removeEventListener('pointerdown', wake); removeEventListener('keydown', wake) }
  }, [])
  useEffect(() => {
    const hide = () => {
      if (!document.hidden) return
      if (useGame.getState().screen === 'fly') useGame.getState().set({ screen: 'pause' })
      else checkpoint()
    }
    addEventListener('pagehide', checkpoint)
    document.addEventListener('visibilitychange', hide)
    return () => { document.removeEventListener('visibilitychange', hide); removeEventListener('pagehide', checkpoint) }
  }, [])
  return (
    <Boundary>
      {ready && (
        <Canvas className="view" dpr={[0.5, qualityPresets[quality].dpr]} camera={{ fov: 60, near: 1.5, far: 60000 }} gl={{ antialias: true, powerPreference: 'high-performance', stencil: false }}>
          <Director />
          <Creatures />
          <Motes />
          <Aircraft />
          <Pipeline />
        </Canvas>
      )}
      {screen === 'title' && <Title ready={ready} />}
      {screen === 'fly' && <><Hud /><TouchControls /></>}
      {screen === 'pause' && <Pause />}
      {(screen === 'dawn' || screen === 'end') && <Dawn end={screen === 'end'} />}
      {screen === 'guide' && <FieldGuide />}
    </Boundary>
  )
}
