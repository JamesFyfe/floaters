import { useEffect, useRef } from 'react'
import { allEntries, guide } from '../game/guide.ts'
import { prompts } from '../game/input.ts'
import { useGame } from '../state/store.ts'

export function FieldGuide() {
  const { found, photos, device, set } = useGame()
  const back = useRef<HTMLButtonElement>(null)
  useEffect(() => back.current?.focus(), [])
  const insight = allEntries.filter((e) => found.includes(e.id)).reduce((n, e) => n + e.insight, 0)
  return (
    <div className="sheet" data-menu>
      <header>
        <h1>Field guide</h1>
        <p>{found.length} of {allEntries.length} pages, {insight} Insight</p>
        <button ref={back} onClick={() => set({ screen: 'fly' })}>Back to flying <kbd>{prompts[device].guide}</kbd></button>
      </header>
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
                    <p>{found.includes(e.id) ? e.text : e.hint}</p>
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
