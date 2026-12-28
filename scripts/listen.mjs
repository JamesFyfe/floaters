// Records set scenes to WAV files faster than real time, for checking the sound without playing.
//   node scripts/listen.mjs [name...]
// MUSIC=0 leaves the music out. OUT and CHROME change the defaults.
import { mkdirSync, writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

// Each scene sets things up, then `at` runs moments at a given second.
const scenes = {
  cruise: { long: 110, run: 'fly()' },
  dive: { long: 32, run: 'fly(); sim.craft.pos.y=4500', at: { 6: 'c.fold=true; c.pitch=-1', 8: 'c.pitch=0', 16: 'c.fold=false; c.pitch=1', 19: 'c.pitch=0', 22: 'c.boost=true', 27: 'c.boost=false' } },
  giant: { long: 60, run: 'fly(); wake(); beside(500)', at: { 4: 'S.call()', 24: 'beside(260)', 30: 'S.call()', 50: 'beside(900)' } },
  waking: { long: 40, run: 'fly(); beside(1500)' },
  spot: { long: 60, run: 'fly(); wake(); sim.craft.pos.set(1500,1500,-33200)', at: { 12: 'S.call()' } },
  storm: { long: 60, run: 'fly(); sim.craft.pos.set(0,-5600,0)' },
  hunters: { long: 40, run: 'fly(); sim.craft.pos.set(9000,-2300,4000); sim.hunt.timer=2' },
  effects: { long: 30, run: 'fly()', at: { 3: "p('shutter')", 6: "p('found')", 10: "p('dock')", 15: "p('launch')", 19: "p('drifter')", 23: "p('bump',.6)", 26: "p('hunter')" } },
}
const names = process.argv.slice(2), out = process.env.OUT ?? 'sounds'
mkdirSync(out, { recursive: true })
// Its own server: one that has seen edits hands out second copies of the game's modules.
const server = await createServer({ server: { port: 5290, hmr: false, watch: null }, logLevel: 'error' })
await server.listen()
const url = server.resolvedUrls.local[0]
const browser = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : { channel: 'chrome' })
const queue = names.length ? names : Object.keys(scenes)
async function record(name) {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.log(name, 'error', e.message))
  // The game's own modules, without the picture.
  await page.route('**/listen', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html>' }))
  await page.goto(new URL('listen', url).href)
  const wav = await page.evaluate(async ({ long, run, at = {}, music }) => {
    const rate = 44100, ctx = new OfflineAudioContext(2, long * rate, rate)
    window.AudioContext = function () { return ctx }
    const [S, { useGame }, { audio }, three] = await Promise.all([import('/src/game/sim.ts'), import('/src/state/store.ts'), import('/src/audio/audio.ts'), import('/node_modules/.vite/deps/three.js')])
    const { sim } = S, cam = new three.PerspectiveCamera(60, 1.7, 1, 60000), c = sim.controls
    const fly = () => useGame.getState().set({ screen: 'fly', goal: 4, assist: true, sandbox: true, volume: 0.8, music })
    const wake = () => { const g = sim.giants[0]; g.awake = true; g.roll = 0; g.eye = 1; g.mood = 0.9 }
    const beside = (d) => { const g = sim.giants[0]; sim.craft.pos.copy(g.pos); sim.craft.pos.x += 420 + d; sim.craft.pos.y += 100; sim.craft.pos.z += 700; sim.craft.quat.identity(); sim.craft.vel.set(0, 0, -140) }
    const p = (kind, power) => sim.sounds.push({ kind, power })
    const go = (code) => new Function('S', 'sim', 'c', 'fly', 'wake', 'beside', 'p', code)(S, sim, c, fly, wake, beside, p)
    go(run)
    audio.start()
    const dt = 1 / 30, todo = Object.entries(at).map(([t, code]) => ({ t: Number(t), code }))
    const tick = () => {
      while (todo.length && todo[0].t <= ctx.currentTime) go(todo.shift().code)
      S.stepSim(dt)
      cam.position.copy(sim.craft.pos); cam.position.z += 20; cam.quaternion.copy(sim.craft.quat); cam.updateMatrixWorld()
      audio.update(dt, cam, 1)
    }
    tick()
    for (let t = dt; t < long; t += dt) void ctx.suspend(t).then(() => { tick(); void ctx.resume() })
    const buf = await ctx.startRendering(), l = buf.getChannelData(0), r = buf.getChannelData(1)
    const pcm = new Float32Array(l.length * 2)
    for (let i = 0; i < l.length; i++) { pcm[i * 2] = l[i]; pcm[i * 2 + 1] = r[i] }
    const bytes = new Uint8Array(pcm.buffer)
    let s = ''
    for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(s)
  }, { ...scenes[name], music: Number(process.env.MUSIC ?? 0.8) })
  const data = Buffer.from(wav, 'base64'), head = Buffer.alloc(44)
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16)
  head.writeUInt16LE(3, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(44100, 24); head.writeUInt32LE(44100 * 8, 28)
  head.writeUInt16LE(8, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(data.length, 40)
  writeFileSync(`${out}/${name}.wav`, Buffer.concat([head, data]))
  console.log(`${out}/${name}.wav`)
  await page.close()
}
// A few at a time.
await Promise.all([0, 1, 2].map(async () => { while (queue.length) await record(queue.shift()) }))
await browser.close()
await server.close()
