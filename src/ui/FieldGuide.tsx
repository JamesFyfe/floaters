import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { journeyTuning as J } from '../config/tuning.ts'
import { allEntries, guide, type Species } from '../game/guide.ts'
import { sim } from '../game/sim.ts'
import { fitUpgrade } from '../game/journey.ts'
import { nextLevel, upgrades } from '../game/upgrades.ts'
import { fillPrompts, prompts, stepPage } from '../game/input.ts'
import { useGame, type Photo } from '../state/store.ts'

const plates = import.meta.glob<string>('./plates/*.webp', { eager: true, import: 'default', query: '?url' })
const plateOf = (s: Species) => plates[`./plates/${s.id}.webp`]

/** Two facing pages: the contents, one for each animal, the upgrades, then as many as the photos need. */
const perSpread = 8, upgradesAt = guide.length + 1, photosAt = guide.length + 2
const folio = (spread: number) => spread * 2 + 1
/** Where the book was last left open, and how much was in it then. */
let leftAt = 0, animal = 1, notes = -1

function opening() {
  const { found } = useGame.getState()
  // A new journey starts with a new book.
  if (found.length < notes) { leftAt = 0; animal = 1; notes = -1 }
  if (sim.dock?.t === 1) return upgradesAt
  // Something new since last time: open at that animal.
  if (notes >= 0 && found.length > notes) {
    const at = guide.findIndex((s) => s.entries.some((e) => e.id === found[found.length - 1]))
    if (at >= 0) return at + 1
  }
  return leftAt
}

function Contents({ go }: { go: (n: number) => void }) {
  const { found, photos } = useGame()
  const line = (n: number, name: string, count: string, known = true) => (
    <li key={n}><button data-line={n} className={known ? '' : 'unmet'} onClick={() => go(n)}><span>{name}</span><i /><small>{count}</small><b>{folio(n)}</b></button></li>
  )
  return (
    <>
      <div className="front">
        <h1>Field guide</h1>
        <p>The living things of Jupiter’s clouds, as seen from a small aircraft</p>
        <img className="plate" src={plates['./plates/floater.webp']} alt="Floaters over the cloud tops" />
        <p>{found.length} of {allEntries.length} notes written</p>
      </div>
      <ol className="contents">
        {guide.map((s, i) => {
          const got = s.entries.filter((e) => found.includes(e.id)).length
          return line(i + 1, got ? s.name : 'Not met yet', `${got} of ${s.entries.length}`, got > 0)
        })}
        {line(upgradesAt, 'Upgrades', '')}
        {line(photosAt, 'Photos', photos.length ? String(photos.length) : '')}
      </ol>
    </>
  )
}

function Animal({ s }: { s: Species }) {
  const { found, photos, device } = useGame()
  const known = s.entries.some((e) => found.includes(e.id)), mine = photos.find((p) => p.caption === s.name)
  return (
    <>
      <h1>{known ? s.name : 'Not met yet'}</h1>
      <p className="size">{known ? s.size : 'Nothing written here so far'}</p>
      {mine ? <figure className="taped"><img src={mine.src} alt={`Your photo of a ${s.name}`} /></figure>
        : known ? <img className="plate" src={plateOf(s)} alt={s.name} />
        : <div className="plate blank" />}
      <ul className="notes">
        {s.entries.map((e) => {
          const got = found.includes(e.id)
          return <li key={e.id} data-stop tabIndex={-1} className={got ? 'got' : ''}><h3>{e.title}</h3> <p>{got ? e.text : fillPrompts(e.hint, device)}</p></li>
        })}
      </ul>
    </>
  )
}

function Upgrades() {
  const { fitted, journey } = useGame()
  const name = sim.dock?.t === 1 ? sim.dock.giant.name : ''
  const parked = journey.giants[name]
  const night = !journey.done && journey.day < J.days
  return (
    <>
      <h1>Upgrades</h1>
      <p className="size">{parked ? `${name} pays for fittings. She has ${parked.light} light.${night ? ` She needs ${J.nightCost} tonight.` : ''}` : 'Land on a travelling Giant to fit these.'}</p>
      <div className="shop">
        {upgrades.map((u) => {
          const next = nextLevel(u, fitted), level = fitted[u.id] ?? 0
          return (
            <button key={u.id} aria-disabled={!parked || !next || next.cost > parked.light} onClick={() => fitUpgrade(u)}>
              <b>{u.name}<em>{next ? `${next.cost} light` : 'Fitted'}</em></b>
              <span>{next ? next.text : u.levels[u.levels.length - 1].text}</span>
              {night && parked && next && next.cost <= parked.light && parked.light - next.cost < J.nightCost &&
                <small>{name} would be {J.nightCost - parked.light + next.cost} short tonight.</small>}
              <i role="img" aria-label={`${level} of ${u.levels.length} fitted`}>{u.levels.map((_, i) => <s key={i} className={i < level ? 'on' : ''} />)}</i>
            </button>
          )
        })}
      </div>
    </>
  )
}

function Photos({ photos }: { photos: Photo[] }) {
  const { device } = useGame()
  if (!photos.length) return <><h1>Photos</h1><p className="size">Pictures you take on this flight go here. Press {prompts[device].photo} while flying.</p></>
  return (
    <div className="album">
      {photos.map((p) => <figure data-stop tabIndex={-1} className="taped" key={p.id}><img src={p.src} alt={p.caption} /><figcaption>{p.caption}</figcaption></figure>)}
    </div>
  )
}

/** Text runs from the left page to the right. It is set as large as will fit. */
function Spread({ at, children }: { at: number; children: ReactNode }) {
  const flow = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = flow.current!
    const fit = () => {
      for (let size = 1.18; size >= 0.7; size -= 0.03) {
        el.style.setProperty('--fit', String(size))
        if (el.scrollWidth <= el.clientWidth + 1 && el.scrollHeight <= el.clientHeight + 1) break
      }
    }
    fit()
    const seen = new ResizeObserver(fit)
    seen.observe(el)
    document.fonts?.ready.then(fit)
    return () => seen.disconnect()
  })
  return (
    <div className="spread">
      <div className="flow" ref={flow}>{children}</div>
      <span className="folio">{folio(at)}</span><span className="folio right">{folio(at) + 1}</span>
    </div>
  )
}

export function FieldGuide() {
  const { photos, device, set } = useGame()
  const last = photosAt + Math.max(0, Math.ceil(photos.length / perSpread) - 1)
  const [at, setAt] = useState(() => Math.min(opening(), last))
  const [from, setFrom] = useState<number | null>(null)
  const book = useRef<HTMLDivElement>(null), swipe = useRef<{ x: number; y: number } | null>(null)
  const go = (n: number) => {
    if (n < 0 || n > last || n === at) return
    setFrom(matchMedia('(prefers-reduced-motion: reduce)').matches ? null : at)
    setAt(n)
  }
  useEffect(() => {
    leftAt = at
    if (at > 0 && at < upgradesAt) animal = at
    notes = useGame.getState().found.length
    book.current?.scrollTo(0, 0)
    // The line you pressed may have gone with its page. Go on to the next one, so pressing again never closes the book.
    const on = document.activeElement
    // On the contents page, start from the animal you were last reading about.
    if (at === 0) book.current?.querySelector<HTMLElement>(`[data-line="${animal}"]`)?.focus({ preventScroll: useGame.getState().device === 'touch' })
    else if (on === document.body || on?.matches(':disabled')) document.querySelector<HTMLElement>(`[data-turn="${at < last ? 1 : -1}"]`)?.focus()
  }, [at, last])
  useEffect(() => {
    if (from === null) return
    const t = setTimeout(() => setFrom(null), 560)
    return () => clearTimeout(t)
  }, [from, at])
  // One listener for as long as the book is open: the first key after using the controller redraws the prompts.
  const turnTo = useRef(go), here = useRef(at)
  useLayoutEffect(() => { turnTo.current = go; here.current = at })
  useEffect(() => {
    const turn = (e: KeyboardEvent) => {
      const way = e.code === 'ArrowRight' || e.code === 'PageDown' ? 1 : e.code === 'ArrowLeft' || e.code === 'PageUp' ? -1 : 0
      const line = e.code === 'ArrowDown' ? 1 : e.code === 'ArrowUp' ? -1 : 0
      if ((!way && !line) || e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      if (way) turnTo.current(here.current + way); else stepPage(line)
    }
    addEventListener('keydown', turn)
    return () => removeEventListener('keydown', turn)
  }, [])
  const page = (n: number) => (
    <Spread at={n} key={n}>
      {n === 0 ? <Contents go={go} /> : n < upgradesAt ? <Animal s={guide[n - 1]} /> : n === upgradesAt ? <Upgrades />
        : <Photos photos={photos.slice((n - photosAt) * perSpread, (n - photosAt + 1) * perSpread)} />}
    </Spread>
  )
  const on = from !== null && at > from
  const mark = (n: number, name: string, here: boolean) => <button data-section aria-pressed={here} onClick={() => go(n)}>{name}</button>
  return (
    <div className="sheet guide" data-menu data-device={device} onTouchStart={(e) => { swipe.current = { x: e.touches[0].clientX, y: e.touches[0].clientY } }} onTouchEnd={(e) => {
      const s = swipe.current, t = e.changedTouches[0]
      swipe.current = null
      if (!s) return
      const x = t.clientX - s.x
      if (Math.abs(x) > 60 && Math.abs(x) > Math.abs(t.clientY - s.y) * 2) go(at + (x < 0 ? 1 : -1))
    }}>
      <nav>
        {device === 'pad' && <kbd>L1</kbd>}
        {mark(0, 'Contents', at === 0)}{mark(animal, 'Animals', at > 0 && at < upgradesAt)}{mark(upgradesAt, 'Upgrades', at === upgradesAt)}{mark(photosAt, 'Photos', at >= photosAt)}
        {device === 'pad' && <kbd>R1</kbd>}
        <button className="back" aria-label="Back to flying" onClick={() => set({ screen: 'fly' })}><span>Back to flying</span> <kbd>{prompts[device].guide}</kbd></button>
      </nav>
      <div className="book">
        <div className="pages" ref={book}>{page(at)}</div>
        {from !== null && (
          // The leaf in the air: the page you were reading on one side, the page you are turning to on the other.
          <div className={`turning ${on ? 'on' : 'off'}`} key={`${from}-${at}`} inert aria-hidden>
            <div className={`half ${on ? 'l' : 'r'}`}>{page(from)}</div>
            <div className="leaf">
              <div className={`half ${on ? 'r' : 'l'}`}>{page(from)}</div>
              <div className={`half under ${on ? 'l' : 'r'}`}>{page(at)}</div>
            </div>
          </div>
        )}
      </div>
      <div className="turns">
        <button data-turn="-1" disabled={at === 0} onClick={() => go(at - 1)}>{device !== 'touch' && <kbd>←</kbd>} Previous page</button>
        <button data-turn="1" disabled={at === last} onClick={() => go(at + 1)}>Next page {device !== 'touch' && <kbd>→</kbd>}</button>
      </div>
    </div>
  )
}
