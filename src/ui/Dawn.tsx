import { useEffect, useRef } from 'react'
import { journeyTuning as J } from '../config/tuning.ts'
import { summary, wake } from '../game/journey.ts'

const fates = { steady: '', faltering: 'Falling behind', left: 'Left behind', joined: 'Joined the herd' }

export function Dawn({ end }: { end: boolean }) {
  const go = useRef<HTMLButtonElement>(null)
  useEffect(() => go.current?.focus({ preventScroll: true }), [])
  const { day, giants, story, young, born, lost } = summary
  return (
    <div className={end ? 'sheet dawn ending' : 'sheet dawn'} data-menu>
      <main>
        <h1>{end ? 'The Great Red Spot' : `Day ${day}`}</h1>
        <p className="story">{story}</p>
        <ul>
          {giants.map(({ name, light, fate }) => (
            <li key={name} className={fate}>
              <b>{name}</b>
              <i><b style={{ width: `${100 * light / J.maxLight}%` }} />{!end && day < J.days && <u style={{ left: `${(100 * J.nightCost) / J.maxLight}%` }} />}</i>
              <span>{fates[fate]}</span>
            </li>
          ))}
        </ul>
        <p>{young} Drifters{born > 0 && `, ${born} born`}{lost > 0 && `, ${lost} lost`}</p>
        <button className="main" ref={go} onClick={wake}>{end ? 'Keep flying' : 'Begin'}</button>
      </main>
    </div>
  )
}
