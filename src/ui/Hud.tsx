import { fillPrompts, prompts } from '../game/input.ts'
import { goals } from '../game/guide.ts'
import { useGame } from '../state/store.ts'

export function Hud() {
  const { hud, device, goal, toasts, marker } = useGame()
  const p = prompts[device]
  const g = goals[goal]
  const hot = hud.heat > 0.75
  return (
    <div className="hud">
      <section className="goal" key={g.id}>
        <h2>{g.title}</h2>
        <p>{fillPrompts(g.text, device)}</p>
      </section>

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <article key={t.id}>
            <h3>{t.title}{t.insight ? <b>+{t.insight} Insight</b> : null}</h3>
            {t.text && <p>{t.text}</p>}
          </article>
        ))}
      </div>

      {marker && (
        <div className={marker.on ? 'marker' : 'marker edge'} style={{ left: `${50 + marker.x * 50}%`, top: `${50 - marker.y * 50}%` }}>
          <i style={marker.on ? undefined : { transform: `rotate(${Math.atan2(marker.x, marker.y)}rad)` }} />
          <span>{(marker.far / 1000).toFixed(1)} km</span>
        </div>
      )}

      <div className="centre">
        {hud.overheated ? <p className="warn">Engine too hot. Climb to cool it.</p>
          : hud.stall ? <p className="warn">Too slow. Dive to get your wings back.</p>
          : hud.crushing ? <p className="warn">The hull can’t take this for long. Climb.</p>
          : hud.canLand ? <p className="ask"><kbd>{p.land}</kbd> Land on her back</p>
          : hud.docked ? <p className="ask"><kbd>{p.land}</kbd> Launch <kbd>{p.guide}</kbd> Guide and upgrades</p> : null}
      </div>

      <footer>
        <div className="dial"><strong>{hud.speed}</strong><span>m/s</span></div>
        <div className="mid">
          <span className="layer">{hud.layer}</span>
          <span>{hud.height > 0 ? '+' : ''}{(hud.height / 1000).toFixed(1)} km{hud.rising > 14 ? ', rising air' : ''}</span>
        </div>
        <div className={hot ? 'bar hot' : 'bar'}><span>Heat</span><i><b style={{ transform: `scaleX(${hud.heat})` }} /></i></div>
        {hud.hull < 0.995 && <div className="bar hull"><span>Hull</span><i><b style={{ transform: `scaleX(${hud.hull})` }} /></i></div>}
        {hud.mood !== null && <div className={`bar mood ${hud.moodWord.toLowerCase()}`}><span>{hud.who}, {hud.moodWord.toLowerCase()}</span><i><b style={{ transform: `scaleX(${hud.mood})` }} /></i></div>}
      </footer>
    </div>
  )
}
