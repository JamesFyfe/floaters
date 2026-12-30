import { useRef, useState, type PointerEvent } from 'react'
import { actions, touch } from '../game/input.ts'
import { useGame } from '../state/store.ts'

export function TouchControls() {
  const device = useGame((s) => s.device)
  const canLand = useGame((s) => s.hud.canLand || s.hud.docked)
  const docked = useGame((s) => s.hud.docked)
  const [at, setAt] = useState<{ x: number; y: number } | null>(null)
  const nub = useRef<HTMLElement>(null)
  const from = useRef({ x: 0, y: 0 })
  if (device !== 'touch') return null
  const move = (e: PointerEvent) => {
    if (!at) return
    const dx = (e.clientX - from.current.x) / 62, dy = (e.clientY - from.current.y) / 62, l = Math.max(1, Math.hypot(dx, dy))
    touch.x = dx / l; touch.y = dy / l
    if (nub.current) nub.current.style.transform = `translate(${touch.x * 44}px, ${touch.y * 44}px)`
  }
  const end = () => { touch.x = touch.y = 0; setAt(null) }
  const hold = (k: 'fold' | 'slow' | 'boost') => ({
    onPointerDown: (e: PointerEvent) => { (e.target as Element).setPointerCapture(e.pointerId); touch[k] = true },
    onPointerUp: () => { touch[k] = false }, onPointerCancel: () => { touch[k] = false },
  })
  return (
    <div className="touch">
      <div
        className="pad"
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); from.current = { x: e.clientX, y: e.clientY }; const b = e.currentTarget.getBoundingClientRect(); setAt({ x: e.clientX - b.left, y: e.clientY - b.top }) }}
        onPointerMove={move} onPointerUp={end} onPointerCancel={end}
      >
        <div className="ring" style={at ? { left: at.x, top: at.y, bottom: 'auto' } : undefined}><i ref={nub} style={at ? undefined : { transform: 'none' }} /></div>
      </div>
      <div className="small">
        <button onClick={actions.pause}>Menu</button><button onClick={actions.guide}>Guide</button><button onClick={actions.camera}>View</button><button onClick={actions.call}>Call</button><button onClick={actions.photo}>Photo</button>
      </div>
      <div className="big">
        {canLand && <button className="land" onClick={actions.land}>{docked ? 'Launch' : 'Land'}</button>}
        {!docked && <><button {...hold('boost')}>Boost</button><button {...hold('slow')}>Slow</button><button className="fold" {...hold('fold')}>Fold</button></>}
      </div>
    </div>
  )
}
