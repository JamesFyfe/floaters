import { journeyTuning as J } from '../config/tuning.ts'
import { goals } from '../game/guide.ts'
import { sim } from '../game/sim.ts'
import { prompts } from '../game/input.ts'
import { currentGoal } from '../game/journey.ts'
import { useGame, type Device } from '../state/store.ts'

const gather = goals.findIndex((g) => g.id === 'gather')
/** Goal text with its buttons drawn as keys. */
const withKeys = (text: string, device: Device) => text.split(/\{(\w+)\}/).map((s, i) => (i % 2 ? <kbd key={i}>{prompts[device][s]}</kbd> : s))

/** Says as little as it can: gauges appear when they matter, and words go once they have been read. */
export function Hud() {
  const { hud, device, journey, goal, found, toasts, marker } = useGame()
  const p = prompts[device], touch = device === 'touch'
  const { text } = currentGoal()
  const home = journey.giants[hud.who], carrying = goal >= gather
  const { pulse, rate } = sim.light
  const light = rate > 0 ? sim.light.carried : hud.light
  // The one in the den has no name yet, but you can see how far along she is.
  const { ember } = sim, young = !!ember.still && !ember.absent && sim.craft.pos.distanceTo(ember.pos) < J.giftRange * 2
  // Until you have got away once, the warning also says how.
  const escaped = found.includes('hunter.outrun') || found.includes('hunter.face')
  return (
    <div className="hud">
      {/* The first goals teach, so they stay. After that the marker and the bars are enough. */}
      {text && <p className={goal > gather + 1 ? 'goal brief' : 'goal'} key={text}>{withKeys(text, device)}</p>}

      <div className="toasts" aria-live="polite">
        {toasts.map((t) => <p key={t.id}>{t.page && <span>New page</span>} {t.title}</p>)}
      </div>

      {marker && (
        <div className={marker.on ? 'marker' : 'marker edge'} style={{ left: `${50 + marker.x * 50}%`, top: `${50 - marker.y * 50}%` }}>
          <i style={marker.on ? undefined : { transform: `rotate(${Math.atan2(marker.x, marker.y)}rad)` }} />
          <span>{(marker.far / 1000).toFixed(1)} km</span>
        </div>
      )}

      <div className="centre">
        {hud.canGift ? <p><kbd>{p.call}</kbd> Give light</p>
          : hud.canRest ? <p><kbd>{p.call}</kbd> Rest {!touch && <><kbd>{p.land}</kbd> Launch</>}</p>
          : hud.overheated ? <p className="warn">Engine too hot</p>
          : hud.stall ? <p className="warn">Too slow, dive</p>
          : hud.crushing ? <p className="warn">Too deep, climb</p>
          : hud.hunted ? <p className="warn">{escaped ? 'Hunters' : 'Hunters. Hide in cloud or face them'}</p>
          : hud.canLand && !touch ? <p><kbd>{p.land}</kbd> Land</p>
          : hud.docked ? <p>{!touch && <><kbd>{p.land}</kbd> Launch </>}<kbd>{p.guide}</kbd> Upgrades</p> : null}
      </div>

      <footer>
        {!hud.docked && <><strong className="speed">{hud.speed}</strong>
        <div className="height">
          <span className="layer" key={hud.layer}>{hud.layer}</span>
          <span>{hud.height > 0 ? '+' : ''}{(hud.height / 1000).toFixed(1)} km{hud.rising > 14 ? ' ↑' : ''}</span>
        </div></>}
        {hud.hull < 0.995 && <div className="bar hot"><span>Hull</span><i><b style={{ transform: `scaleX(${hud.hull})` }} /></i></div>}
        {hud.heat > 0.3 && <div className={hud.heat > 0.75 ? 'bar hot' : 'bar'}><span>Heat</span><i><b style={{ transform: `scaleX(${hud.heat})` }} /></i></div>}
        {young && <div className="bar gold"><span>Her light</span><i><b style={{ transform: `scaleX(${Math.min(1, journey.changing.given / J.ember)})` }} /></i></div>}
        {hud.mood !== null && !young && (
          <div className="bar gold">
            <span>{hud.who}{hud.moodWord !== 'Calm' && `, ${hud.moodWord.toLowerCase()}`}</span>
            {home && carrying && <i><b style={{ transform: `scaleX(${home.light / J.maxLight})` }} />{!journey.done && journey.day < J.days && <u style={{ left: `${(100 * J.nightCost) / J.maxLight}%` }} />}</i>}
          </div>
        )}
        {carrying && (
          <div className="bar gold" style={pulse < 0 ? { color: '#ff946b' } : undefined}>
            <span>Light {light}</span>
            <i style={{ boxShadow: `0 0 ${Math.abs(pulse) * 16}px ${Math.abs(pulse) * 4}px currentColor` }}><b style={{ transform: `scaleX(${light / hud.capacity})` }} /></i>
          </div>
        )}
      </footer>
    </div>
  )
}
