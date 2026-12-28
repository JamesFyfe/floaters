// Plays a few moves with a pretend PS5 controller and checks the game answers. Needs a page at URL.
//   URL=http://localhost:5173/ node scripts/pad.mjs
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })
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
await axis(0, 0); await hold(6, 1); await page.waitForTimeout(1200)
check('L2 folds the wings', await read(() => window.sim.craft.fold) > 0.5)
await hold(6, 0); await hold(7, 1); await page.waitForTimeout(900)
check('R2 boosts', await read(() => window.sim.craft.boosting))
await hold(7, 0)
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
await press(1)
check('circle goes back', await read(() => window.game.getState().screen) === 'fly')
await press(2)
check('square opens the field guide', await read(() => window.game.getState().screen) === 'guide')
await browser.close()
process.exit(failed ? 1 : 0)
