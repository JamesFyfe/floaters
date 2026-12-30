// Plays a few moves with a pretend PS5 controller and checks the game answers. Needs a page at URL.
//   URL=http://localhost:5173/ node scripts/pad.mjs
// GPU=1 uses real graphics. Without it a busy machine can draw too slowly to notice a press.
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), 
  args: process.env.GPU ? ['--enable-gpu', '--ignore-gpu-blocklist', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
const page = await browser.newPage({ viewport: { width: 480, height: 270 } })
let failed = 0
page.on('pageerror', (e) => { failed++; console.log('pageerror', e.message) })
page.on('console', (m) => { if (m.type() === 'error') { failed++; console.log('error', m.text().slice(0, 500)) } })
await page.addInitScript(() => {
  const pad = { id: 'DualSense Wireless Controller', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 18 }, () => ({ pressed: false, touched: false, value: 0 })) }
  window.pad = pad
  navigator.getGamepads = () => [pad, null, null, null]
})
const hold = (i, on) => page.evaluate(([i, on]) => { window.pad.buttons[i] = { pressed: !!on, touched: !!on, value: on } }, [i, on])
const press = async (i) => { await hold(i, 1); await page.waitForTimeout(400); await hold(i, 0); await page.waitForTimeout(400) }
const axis = (i, v) => page.evaluate(([i, v]) => { window.pad.axes[i] = v }, [i, v])
const read = (fn) => page.evaluate(fn)
const check = (what, ok) => { if (!ok) failed++; console.log(ok ? 'ok  ' : 'FAIL', what) }

await page.goto(process.env.URL ?? 'http://localhost:5173/')
await page.waitForSelector('canvas')
await page.waitForTimeout(1000)
await press(0)
check('cross starts the flight', await read(() => window.game.getState().screen) === 'fly')
check('prompts show PS5 buttons', await read(() => window.game.getState().device) === 'pad')
await axis(0, 0.5); await page.waitForTimeout(700)
const half = await read(() => window.sim.controls.roll)
check('half stick rolls far less than half', half > 0.05 && half < 0.2)
await axis(0, 1); await page.waitForTimeout(1200)
check('left stick banks', Math.abs(await read(() => window.sim.controls.roll)) > 0.9)
await axis(0, 0); await hold(7, 1); await page.waitForTimeout(1200)
check('R2 folds the wings', await read(() => window.sim.craft.fold) > 0.5)
await hold(7, 0); await hold(6, 1); await page.waitForTimeout(1500)
check('L2 spreads them to fly slowly', await read(() => window.sim.craft.slow > 0.9 && window.sim.craft.fold === 0))
await hold(6, 0); await hold(1, 1); await page.waitForTimeout(900)
check('circle boosts', await read(() => window.sim.craft.boosting))
await hold(1, 0)
for (const [b, name, sign] of [[4, 'L1', -1], [5, 'R1', 1]]) {
  await hold(b, 1); await page.waitForTimeout(900)
  check(`${name} yaws`, await read(() => window.sim.controls.yaw) * sign > 0.6)
  await hold(b, 0); await page.waitForTimeout(500)
}
await press(0)
await page.waitForTimeout(500)
check('cross takes a photo', await read(() => window.game.getState().photos.length) === 1)
await press(9)
check('Options pauses', await read(() => window.game.getState().screen) === 'pause')
await hold(1, 1); await page.waitForTimeout(500)
check('circle goes back, without boosting', await read(() => window.game.getState().screen === 'fly' && !window.sim.craft.boosting))
await hold(1, 0); await page.waitForTimeout(300)
await press(2)
check('square opens the field guide', await read(() => window.game.getState().screen) === 'guide')
// The field guide, start to finish.
const folio = () => read(() => Number(document.querySelector('.pages .folio').textContent))
const focus = () => read(() => document.activeElement.textContent)
const tab = () => read(() => document.querySelector('[data-section][aria-pressed=true]').textContent)
check('the contents open with the first animal selected', (await focus()).endsWith('3'))
await press(13); check('down selects the next', (await focus()).endsWith('5'))
await axis(1, 1); await page.waitForTimeout(120); await axis(1, 0); await page.waitForTimeout(300)
check('so does the left stick', (await focus()).endsWith('7'))
await press(12); await press(12); await press(12)
check('up goes round to the last line', (await focus()).startsWith('Photos'))
await press(13)
for (const name of ['Animals', 'Upgrades', 'Photos', 'Contents']) { await press(5); check(`R1 goes to ${name}`, await tab() === name) }
await press(4); check('L1 goes back', await tab() === 'Photos')
await press(5); await press(13); await press(0); await page.waitForTimeout(500)
check('cross opens that animal', await folio() === 5)
await press(0)
check('cross again goes on, and does not close the book', await folio() === 7)
await press(15); check('right turns the page', await folio() === 9)
await press(14); check('left turns it back', await folio() === 7)
await axis(0, 1); await page.waitForTimeout(250); await axis(0, 0); await page.waitForTimeout(500)
check('the left stick turns one page', await folio() === 9)
await press(4); check('the contents remember your place', (await focus()).endsWith('9'))
await press(13); await press(12); await press(12); await press(12); await press(0); await page.waitForTimeout(500)
check('stick and cross reach any animal', await folio() === 5)
await read(() => document.querySelector('.pages').scrollTo(0, 0))
await axis(3, 1); await page.waitForTimeout(400); await axis(3, 0)
check('the right stick scrolls a long page', await read(() => document.querySelector('.pages').scrollTop) > 40)
await read(() => document.querySelector('.pages').scrollTo(0, 0))
await press(13)
check('down scrolls a page with nothing to press', await read(() => document.querySelector('.pages').scrollTop) > 20)
// Fitting an upgrade.
await press(2)
await read(() => { const { sim, game } = window, g = sim.giants[0], s = game.getState(); s.set({ fitted: {}, journey: { ...s.journey, giants: { ...s.journey.giants, [g.name]: { ...s.journey.giants[g.name], light: 90 } } } }); sim.dock = { giant: g, t: 1, from: sim.craft.pos.clone(), fromQuat: sim.craft.quat.clone() } })
await press(2)
check('landed, the guide opens at the upgrades', await read(() => document.querySelector('.pages h1').textContent) === 'Upgrades')
await press(13); await press(0)
check('down and cross fit an upgrade', await read(() => Object.keys(window.game.getState().fitted).length) === 1)
await press(1); check('circle closes the book', await read(() => window.game.getState().screen) === 'fly')
await press(13); check('D-pad down launches', await read(() => !window.sim.dock))
// Starting again.
await press(9)
await read(() => [...document.querySelectorAll('button')].find((b) => b.textContent === 'New journey').click()); await page.waitForTimeout(200)
await press(13); await press(0)
check('a new journey erases the guide and upgrades', await read(() => { const s = window.game.getState(), k = JSON.parse(Object.values(localStorage)[0]); return s.screen === 'fly' && s.goal === 0 && !s.found.length && !Object.keys(s.fitted).length && !k.found.length && !Object.keys(k.fitted).length }))
await press(2); check('and the book opens at its first page', await folio() === 1)
await press(1)
await browser.close()
process.exit(failed ? 1 : 0)
