// Pictures and frame rates of set scenes, with no window. Needs `npm run dev` running.
//   node scripts/shots.mjs [name...]     software drawing, works anywhere
//   GPU=1 node scripts/shots.mjs         real graphics: also prints frames per second with no cap
// SIZE=960x540, DPR=1, QUALITY=low|medium|high, URL and CHROME change the defaults.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const scenes = {
  title: { wait: 1500, run: '' },
  start: { run: 'fly(); sim.tod=.05' },
  noon: { run: 'fly(); sim.tod=.2; sim.craft.pos.set(3000,1800,2000)' },
  giant: { run: `fly(4); wake(); sim.tod=.13; const g=sim.giants[0]; sim.craft.pos.copy(g.pos); sim.craft.pos.x+=1500; sim.craft.pos.y+=500; sim.craft.pos.z+=2300; sim.look.yaw=.35` },
  eye: { run: `fly(4); wake(); sim.tod=.16; const g=sim.giants[0]; sim.craft.pos.copy(g.pos); sim.craft.pos.x+=560; sim.craft.pos.y+=30; sim.craft.pos.z-=1100; sim.nose=true; const id=setInterval(()=>{sim.look.yaw=.95},5)` },
  back: { run: `fly(4); wake(); sim.tod=.1; const g=sim.giants[0]; g.mood=1; sim.craft.pos.copy(g.pos); sim.craft.pos.y+=380; sim.craft.pos.z+=300; sim.craft.pos.x+=20` },
  column: { run: `fly(); sim.tod=.15; const t=near(); sim.craft.pos.set(t.x+300,600,t.z+1500)` },
  night: { run: `fly(4); wake(); sim.tod=.7; const g=sim.giants[0]; g.sang=2; g.mood=1; sim.craft.pos.copy(g.pos); sim.craft.pos.x+=1300; sim.craft.pos.y+=350; sim.craft.pos.z+=1900; sim.look.yaw=.4` },
  sunset: { run: `fly(4); wake(); sim.tod=.47; sim.craft.pos.set(0,1500,-3000); sim.look.yaw=1.2` },
  brown: { run: `fly(4); sim.tod=.2; sim.craft.pos.set(9000,-2700,4000); sim.hunt.timer=9` },
  storm: { run: `fly(4); sim.tod=.2; sim.craft.pos.set(0,-6100,0)` },
  haze: { run: `fly(4); sim.tod=.06; sim.craft.pos.set(0,5200,0); sim.look.pitch=-.25` },
}
const names = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const [w, h] = (process.env.SIZE ?? '960x540').split('x').map(Number)
const gpu = !!process.env.GPU, quality = process.env.QUALITY ?? (gpu ? 'high' : 'medium')
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR ?? 1) })
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 900)) })
page.on('pageerror', (e) => console.log('pageerror', e.message))
for (const name of names.length ? names : Object.keys(scenes)) {
  await page.goto(process.env.URL ?? 'http://localhost:5173/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForSelector('canvas', { timeout: 15000 })
  await page.waitForTimeout(800)
  await page.evaluate(async ([run, quality]) => {
    const { thermalsNear } = await import('/src/game/sky.ts')
    const near = () => thermalsNear(0, -4000, 1)[0]
    const fly = (goal = 0) => window.game.getState().set({ screen: 'fly', goal, quality })
    const wake = () => { const g = window.sim.giants[0]; g.awake = true; g.roll = 0; g.eye = 1; g.glow = 1 }
    window.sim.fade = 1
    void near; void fly; void wake
    // eslint-disable-next-line no-eval
    eval(`(() => { const sim = window.sim; ${run} })()`)
  }, [scenes[name].run, quality])
  await page.waitForTimeout(scenes[name].wait ?? 3500)
  let fps = ''
  if (gpu) {
    fps = await page.evaluate(() => new Promise((done) => {
      const from = performance.now(); let n = 0, last = from, worst = 0
      const tick = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - from > 3000) done(`${(n / (t - from) * 1000).toFixed(0)} fps, slowest frame ${worst.toFixed(0)} ms`); else requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    }))
  }
  await page.screenshot({ path: `shots/${name}.png` })
  console.log(name, fps, await page.evaluate(() => `${window.sim.time.toFixed(1)}s scale ${window.sim.renderScale.toFixed(2)}`))
}
if (gpu) console.log(await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown GPU' }))
await browser.close()
