// Pictures and frame rates of set scenes, with no window. Needs `npm run dev` running.
//   node scripts/shots.mjs [name...]     software drawing, works anywhere
//   GPU=1 node scripts/shots.mjs         real graphics: also prints frames per second with no cap
// BARE=1 hides the instruments. SIZE=960x540, DPR=1, QUALITY=low|medium|high, URL and CHROME change the defaults.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'

const scenes = {
  drops: { sim: 1, run: `fly(7); sim.tod=.2
    const n=nearestString(sim.craft.pos.set(0,-5000,-3000)), line=sim.light.drops.filter(d=>d.pos.y===n.y)
    const a=line[0].pos, b=line.at(-1).pos, yaw=Math.atan2(a.z-b.z,b.x-a.x)
    hold((a.x+b.x)/2+Math.sin(yaw)*680,a.y+40,(a.z+b.z)/2+Math.cos(yaw)*680,yaw)` },
  loaded: { sim: .1, wait: 1200, run: `fly(8); wake(); sim.tod=.2; sim.light.carried=60; hold(0,-5300,-3000,0); window.pin(); sim.hunt.mode='trail'; sim.hunt.timer=0; sim.hunters.forEach(h=>h.pos.set(0,-5300,-2200))` },
  giving: { wait: 950, run: `fly(8); wake(); sim.tod=.46; const g=sim.giants[0]; g.mood=1; g.glow=.3; sim.light.carried=60
    sim.dock={giant:g,t:1,from:g.pos.clone(),fromQuat:g.quat.clone()}; setInterval(()=>{sim.look.pitch=-.28; sim.look.yaw=.5},5)` },
  dimherd: { sim: 1, run: `fly(9); wake(); sim.tod=.21; const {giants}=game.getState().journey
    sim.giants.slice(0,3).forEach((g,i)=>{ g.glow=[0,.3,1][i]; giants[g.name].light=g.glow*100; g.pos.set((i-1)*2250,1100,-9000); g.base=1100; g.scale=.62; g.yaw=1.57 })
    hold(0,1150,-5800,0); sim.nose=true` },
  changing: { sim: 1, run: `fly(9); const {journey,set}=game.getState(); set({journey:{...journey,day:4,changing:{given:38,state:'found'}}}); placeStage()
    sim.tod=.2; sim.light.carried=32; follow(()=>sim.ember.pos,300,4,100,1.25)` },
  dawn: { run: `fly(9); const {journey,set}=game.getState(); journey.giants.Oona.light=83; set({journey:{...journey,broughtToday:53,bornToday:2,lostToday:1,young:17}}); endNight()` },
  end: { run: `fly(12); const {journey,set}=game.getState(); journey.giants.Ember={light:50,left:false,faltering:false}
    set({journey:{...journey,day:6,changing:{state:'ember',given:90},broughtToday:126,bornToday:4,lostToday:2,young:18}}); stepJourney(0)` },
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
  asleep: { run: 'fly(3); sim.tod=.08; const g=sim.giants[0]; sim.craft.pos.copy(g.pos); sim.craft.pos.z+=3700; sim.craft.pos.y+=250; sim.craft.pos.x+=200' },
  canyon: { run: 'fly(9); sim.tod=.2; sim.craft.pos.set(5000,-3700,-9000)' },
  canyon2: { run: 'fly(9); sim.tod=.2; sim.craft.pos.set(-12000,-3200,7000)' },
  roll: { run: `fly(3); sim.tod=.12; const g=sim.giants[0]; g.awake=true; g.roll=1.5; g.eye=.4; sim.craft.pos.copy(g.pos); sim.craft.pos.x+=1500; sim.craft.pos.y+=300; sim.craft.pos.z+=1200; sim.look.yaw=.9; const id=setInterval(()=>{sim.look.yaw=.9},5)` },
  drifters: { run: `fly(9); wake(); sim.tod=.12; sim.craft.pos.copy(sim.drifters[0].pos); sim.craft.pos.z+=260; sim.drifters.forEach((d,i)=>{d.pos.copy(sim.craft.pos); d.pos.x+=(i%5-2)*70; d.pos.z-=120+i*22; d.pos.y+=(i%3)*35-10})` },
  dive: { run: `fly(); sim.tod=.1; sim.craft.pos.set(0,4000,0); sim.craft.quat.set(-.45,0,0,.89).normalize(); sim.craft.vel.set(0,-260,-200); window.dispatchEvent(new KeyboardEvent('keydown',{code:'Space'}))` },
  dock: { run: `fly(9); wake(); sim.tod=.46; const g=sim.giants[0]; g.mood=1; g.sang=1; sim.dock={giant:g,t:.9,from:g.pos.clone(),fromQuat:g.quat.clone()}; const id=setInterval(()=>{sim.look.yaw=.6; sim.look.pitch=-.12},5)` },
  hunters: { run: `fly(9); sim.tod=.2; sim.craft.pos.set(9000,-3100,4000); sim.hunt.mode='lead'; sim.hunt.timer=1; sim.hunters.forEach((h,i)=>{h.pos.copy(sim.craft.pos).add(h.slot); h.vel.copy(sim.craft.vel)})` },
  lamps: { run: `fly(9); sim.tod=.2; sim.craft.pos.set(0,-6300,0); sim.lamps.forEach((l,i)=>{l.pos.set((i-1)*500,-6300+i*80,-900-i*250); l.phase=1.2}); sim.flash.next=.3` },
  guide: { run: `fly(9); game.getState().set({screen:'guide',fitted:{hull:1},found:['giant.portrait','giant.song','giant.land','drifter.portrait']}); sim.dock={giant:sim.giants[0],t:1,from:sim.craft.pos.clone(),fromQuat:sim.craft.quat.clone()}; game.getState().set({})` },
  pause: { run: `fly(9); game.getState().set({screen:'pause'})` },
  still: { wait: 14000, run: `fly(); sim.tod=.15; const at=sim.craft.pos.clone(); setInterval(()=>sim.craft.pos.copy(at),5)` },
  storm2: { run: `fly(9); sim.tod=.2; game.getState().set({fitted:{hull:1}}); sim.craft.pos.set(5000,-5900,-9000)` },
  spotfar: { run: `fly(7); sim.tod=.1; sim.craft.pos.set(1500,1800,-15000)` },
  spotwall: { run: `fly(7); sim.tod=.1; sim.craft.pos.set(1500,2600,-24500)` },
  spoteye: { run: `fly(8); sim.tod=.12; sim.craft.pos.set(1500,1500,-33200)` },
  spotnight: { run: `fly(8); sim.tod=.7; sim.craft.pos.set(1500,1500,-33200); sim.giants.forEach((g,i)=>{g.sang=i*.6;g.mood=1})` },
  plane: { run: `fly(9); sim.tod=.1; setInterval(()=>{sim.look.yaw=.75; sim.look.pitch=-.3},5)` },
  roll2: { run: `fly(9); sim.tod=.12; game.getState().set({assist:false}); window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}))` },
  loop: { run: `fly(9); sim.tod=.12; game.getState().set({assist:false}); window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyS'}))` },
  face: { run: `fly(9); wake(); sim.tod=.12; const g=sim.giants[0]; g.mood=1; setInterval(()=>{ sim.craft.pos.copy(g.pos); sim.craft.pos.x+=520; sim.craft.pos.y+=60; sim.craft.pos.z-=1750; sim.craft.quat.set(0,.94,0,.34).normalize(); sim.nose=true },5)` },
  side: { run: `fly(9); wake(); sim.tod=.12; const g=sim.giants[0]; g.mood=1; setInterval(()=>{ sim.craft.pos.copy(g.pos); sim.craft.pos.x+=2600; sim.craft.pos.y+=250; sim.craft.pos.z-=300; sim.craft.quat.set(0,.707,0,.707); sim.nose=true },5)` },
  down: { run: `fly(9); sim.tod=.12; sim.craft.pos.set(6000,4600,4000); setInterval(()=>{sim.look.pitch=-.55; sim.look.yaw=.3},5)` },
  bolt: { run: `fly(9); sim.tod=.2; game.getState().set({fitted:{hull:1}}); sim.craft.pos.set(5000,-5400,-9000); setInterval(()=>{ const f=sim.flash; if(f.flicker<.3) f.next=0 },30)` },
  floater: { run: `fly(9); sim.tod=.07; const f=sim.floaters[0]; setInterval(()=>{ sim.craft.pos.copy(f.pos); sim.craft.pos.x+=750; sim.craft.pos.y+=150; sim.craft.pos.z+=2300 },5)` },
  high: { run: `fly(9); sim.tod=.1; const p=sim.craft.pos.clone().set(-14000,6600,9000); sim.nose=true; setInterval(()=>{sim.craft.pos.copy(p); sim.look.pitch=-.85},5)` },
  puff: { run: `fly(9); sim.tod=.1; const p=sim.craft.pos.clone().set(5200,900,-2500); setInterval(()=>sim.craft.pos.copy(p),5)` },
  'm-bloom': { sim: 9, run: `fly(9); show('bloom')` },
  'm-birth': { sim: 16, run: `fly(9); show('birth')` },
  'm-hunt': { sim: 3, run: `fly(9); show('hunt')` },
  'm-gather': { sim: 30, run: `fly(9); show('gather')` },
  'm-song': { sim: 8, run: `fly(9); show('song')` },
  'm-corridor': { sim: 9, run: `fly(9); show('corridor')` },
  'm-nets': { sim: 1, run: `fly(9); show('nets')` },
  'm-storm': { sim: 6, run: `fly(9); show('storm')` },
  'm-city': { sim: 5, run: `fly(9); show('city')` },
  'm-dome': { sim: 24, run: `fly(9); show('dome')` },
  'm-fall': { sim: 9, run: `fly(9); show('fall')` },
  veil: { sim: 5, run: `fly(9); show('corridor'); const v=sim.veils[0]; hold(v.pos.x+Math.sin(v.yaw)*650,v.pos.y+60,v.pos.z+Math.cos(v.yaw)*650,v.yaw+.5)` },
  net: { sim: 3, run: `fly(9); show('nets'); const n=sim.nets.reduce((a,b)=>a.pos.distanceTo(sim.craft.pos)<b.pos.distanceTo(sim.craft.pos)?a:b); hold(n.pos.x+Math.sin(n.yaw)*n.r*1.5,n.pos.y+20,n.pos.z+Math.cos(n.yaw)*n.r*1.5,n.yaw)` },
  sleep: { sim: 40, run: `fly(9); wake(); sim.tod=.72; const g=sim.giants[0]; follow(()=>g.pos,900,600,1500,.5)` },
  flock: { sim: 26, run: `fly(9); show('gather'); const g=sim.giants[0]; follow(()=>g.pos,100,1150,1300,0); sim.nose=true` },
  hunt: { sim: 14, run: `fly(9); show('hunt'); sim.nose=true; follow(()=>sim.hunters[2].pos,0,30,260,0)` },
  tentacles: { sim: 14, run: `fly(9); sim.tod=.07; const f=sim.floaters[0]; follow(()=>f.pos,430,-420,520,.6)` },
  haze: { run: `fly(4); sim.tod=.06; sim.craft.pos.set(0,5200,0); sim.look.pitch=-.25` },
}
if (process.env.WAIT) for (const s of Object.values(scenes)) s.wait = Number(process.env.WAIT)
const names = process.argv.slice(2).filter((a) => !a.startsWith('-'))
const [w, h] = (process.env.SIZE ?? '960x540').split('x').map(Number)
const gpu = !!process.env.GPU, quality = process.env.QUALITY ?? (gpu ? 'high' : 'medium')
mkdirSync('shots', { recursive: true })
const browser = await chromium.launch({ ...(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' }),
  args: gpu ? ['--enable-gpu', '--ignore-gpu-blocklist', '--disable-gpu-vsync', '--disable-frame-rate-limit', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])]
    : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
})
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: Number(process.env.DPR ?? 1) })
// Another edit during the shot must not reset the scene.
await page.routeWebSocket(/.*/, () => {})
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log(m.type(), m.text().slice(0, 900)) })
page.on('pageerror', (e) => console.log('pageerror', e.message))
for (const name of names.length ? names : Object.keys(scenes)) {
  await page.goto(process.env.URL ?? 'http://localhost:5173/')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
  await page.waitForSelector('canvas', { timeout: 15000 })
  await page.waitForTimeout(800)
  await page.evaluate(async ([run, quality, bare]) => {
    // Use the same module instances as the game, including Vite's update timestamps.
    window.moduleAt = (path) => import(performance.getEntriesByType('resource').find(e => new URL(e.name).pathname === path)?.name ?? path)
    const { thermalsNear } = await window.moduleAt('/src/game/sky.ts')
    const near = () => thermalsNear(0, -4000, 1)[0]
    const fly = (goal = 0) => window.game.getState().set({ screen: 'fly', goal, quality })
    const wake = () => { const g = window.sim.giants[0]; g.awake = true; g.roll = 0; g.eye = 1; g.glow = 1 }
    window.sim.fade = 1
    if (bare) document.head.append(Object.assign(document.createElement('style'), { textContent: '.hud { display: none !important }' }))
    const { nearestString } = await window.moduleAt('/src/game/light.ts')
    const { endNight, stepJourney } = await window.moduleAt('/src/game/journey.ts')
    const { placeStage } = await window.moduleAt('/src/game/sim.ts')
    void nearestString; void endNight; void stepJourney; void placeStage
    const { show } = await window.moduleAt('/src/game/life/events.ts')
    // Keep the aircraft still, looking along a heading, or beside something that moves.
    const hold = (x, y, z, yaw) => { window.pin = () => { const c = window.sim.craft; c.pos.set(x, y, z); c.quat.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)) } }
    const follow = (at, x, y, z, yaw) => { window.pin = () => { const p = at(), c = window.sim.craft; c.pos.set(p.x + x, p.y + y, p.z + z); c.quat.set(0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)) } }
    void show; void hold; void follow
    void near; void fly; void wake
    // eslint-disable-next-line no-eval
    eval(`(() => { const sim = window.sim; ${run} })()`)
  }, [scenes[name].run, quality, !!process.env.BARE])
  // Some things take a while to happen: run the world on without drawing it.
  if (scenes[name].sim) await page.evaluate(async (seconds) => {
    const { stepSim } = await window.moduleAt('/src/game/sim.ts')
    for (let i = 0; i < seconds * 30; i++) { window.pin?.(); stepSim(1 / 30) }
    if (window.pin) setInterval(window.pin, 5)
    window.sim.fade = 1
  }, scenes[name].sim)
  await page.waitForTimeout(scenes[name].wait ?? 3500)
  // Giving is over by the time the frame rate has been measured.
  const brief = name === 'giving' || name === 'loaded'
  if (brief) await page.screenshot({ path: `shots/${name}.png` })
  let fps = ''
  if (gpu) {
    fps = await page.evaluate(() => new Promise((done) => {
      const from = performance.now(); let n = 0, last = from, worst = 0
      const tick = (t) => { n++; worst = Math.max(worst, t - last); last = t; if (t - from > 3000) done(`${(n / (t - from) * 1000).toFixed(0)} fps, slowest frame ${worst.toFixed(0)} ms`); else requestAnimationFrame(tick) }
      requestAnimationFrame(tick)
    }))
  }
  if (!brief) await page.screenshot({ path: `shots/${name}.png` })
  console.log(name, fps, await page.evaluate(() => `${window.sim.time.toFixed(1)}s scale ${window.sim.renderScale.toFixed(2)}`))
}
if (gpu) console.log(await page.evaluate(() => { const gl = document.createElement('canvas').getContext('webgl2'); const e = gl.getExtension('WEBGL_debug_renderer_info'); return e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown GPU' }))
await browser.close()
