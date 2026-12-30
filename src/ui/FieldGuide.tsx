import { useEffect, useRef } from 'react'
import { journeyTuning as J } from '../config/tuning.ts'
import { allEntries, guide } from '../game/guide.ts'
import { sim } from '../game/sim.ts'
import { fitUpgrade } from '../game/journey.ts'
import { nextLevel, upgrades } from '../game/upgrades.ts'
import { fillPrompts, prompts } from '../game/input.ts'
import { useGame } from '../state/store.ts'

export function FieldGuide() {
  const { found, fitted, journey, photos, device, set } = useGame()
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => back.current?.focus(), [])
  const name = sim.dock?.t === 1 ? sim.dock.giant.name : ''
  const parked = journey.giants[name]
  const night = !journey.done && journey.day < J.days
  return (
    <div className="sheet" data-menu>
      <header>
        <h1>Field guide</h1>
        <p>{found.length} of {allEntries.length} pages</p>
        <button ref={back} onClick={() => set({ screen: 'fly' })}>Back to flying <kbd>{prompts[device].guide}</kbd></button>
      </header>
      <section className="shop">
        <h2>Upgrades</h2>
        {parked ? <p>{name} pays for fittings. She has {parked.light} light.{night && ` She needs ${J.nightCost} tonight.`}</p> : <p>Land on a travelling Giant to fit these.</p>}
        <div>
          {upgrades.map((u) => {
            const next = nextLevel(u, fitted), level = fitted[u.id] ?? 0
            return (
              <button key={u.id} disabled={!parked || !next || next.cost > parked.light} onClick={() => fitUpgrade(u)}>
                <b>{u.name}<em>{next ? `${next.cost} light` : 'Fitted'}</em></b>
                <span>{next ? next.text : u.levels[u.levels.length - 1].text}</span>
                {night && parked && next && next.cost <= parked.light && parked.light - next.cost < J.nightCost &&
                  <small>{name} would be {J.nightCost - parked.light + next.cost} short tonight.</small>}
                <i>{u.levels.map((_, i) => <s key={i} className={i < level ? 'on' : ''} />)}</i>
              </button>
            )
          })}
        </div>
      </section>
      <div className="species">
        {guide.map((s) => {
          const known = s.entries.some((e) => found.includes(e.id))
          const shot = photos.find((p) => p.caption === s.name)
          return (
            <section key={s.id} className={known ? '' : 'unknown'}>
              {shot && <img src={shot.src} alt={`Your photo of a ${s.name}`} />}
              <h2>{known ? s.name : 'Not met yet'}</h2>
              {known && <p className="size">{s.size}</p>}
              <ul>
                {s.entries.map((e) => (
                  <li key={e.id} className={found.includes(e.id) ? 'got' : ''}>
                    <h3>{e.title}</h3>
                    <p>{found.includes(e.id) ? e.text : fillPrompts(e.hint, device)}</p>
                  </li>
                ))}
              </ul>
            </section>
          )
        })}
      </div>
      {photos.length > 0 && (
        <>
          <h2 className="album">Photos from this flight</h2>
          <div className="photos">{photos.map((p) => <figure key={p.id}><img src={p.src} alt={p.caption} /><figcaption>{p.caption}</figcaption></figure>)}</div>
        </>
      )}
    </div>
  )
}
