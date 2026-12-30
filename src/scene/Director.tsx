import { useFrame, useThree } from '@react-three/fiber'
import { useEffect } from 'react'
import { Euler, PerspectiveCamera, Quaternion, Vector3 } from 'three'
import { audio } from '../audio/audio.ts'
import { attitude } from '../game/flight.ts'
import { goalPlace } from '../game/journey.ts'
import { listen, readInput, takePhotoRequest } from '../game/input.ts'
import { photographed, sim, stepSim } from '../game/sim.ts'
import { useGame } from '../state/store.ts'
import { setLight } from './air.ts'
import { followFree } from './chase.ts'

const heading = new Quaternion(), view = new Quaternion(), e = new Euler(), v = new Vector3(), back = new Vector3(), up = new Vector3()
let photoId = 0, slow = 0, markerAt = 0

/** Runs the game each frame, then puts the camera where it should be. Everything else draws from that. */
export function Director() {
  const { gl, camera } = useThree()
  useEffect(() => listen(gl.domElement), [gl])
  useEffect(() => {
    sim.craft.pos.set(0, 900, 0)
    heading.identity()
  }, [])

  useFrame((_, dt0) => {
    const cam = camera as PerspectiveCamera
    const dt = Math.min(dt0, 0.1)
    const g = useGame.getState()
    readInput(dt)
    stepSim(dt)
    const light = setLight(sim.tod, sim.time)
    const { craft } = sim

    // Chase camera: follows the turn of the aircraft, but only part of its bank.
    const a = attitude(craft.quat)
    const title = g.screen === 'title'
    if (sim.nose) {
      view.copy(craft.quat).multiply(heading.setFromEuler(e.set(sim.look.pitch, sim.look.yaw, 0, 'YXZ')))
      cam.quaternion.slerp(view, 1 - Math.exp(-dt * 14))
      cam.position.copy(v.set(0, 0.6, -4.8).applyQuaternion(craft.quat).add(craft.pos))
    } else {
      if (g.assist || title || sim.dock) {
        e.set(a.pitch * 0.86, -a.heading, -a.bank * 0.34, 'YXZ')
        chase.slerp(view.setFromEuler(e), 1 - Math.exp(-dt * 4.2))
        chaseRoll.speed = 0
      } else followFree(chase, craft.quat, dt, chaseRoll)
      const yaw = sim.look.yaw + (title ? 0.75 + Math.sin(sim.time * 0.07) * 0.5 : 0)
      view.copy(chase).multiply(heading.setFromEuler(e.set(sim.look.pitch - (title ? 0.02 : 0), yaw, 0, 'YXZ')))
      const far = (title ? 24 : sim.dock ? 34 : 21) + Math.min(8, sim.speed * 0.014) + (craft.boosting ? 3 : 0) - craft.slow * 2
      reach += (far - reach) * (1 - Math.exp(-dt * 3))
      back.set(0, 0.17, 1).multiplyScalar(reach).applyQuaternion(view)
      cam.position.copy(craft.pos).add(back)
      cam.quaternion.copy(view)
    }
    const portrait = cam.aspect < 1 ? 14 : 0
    const fov = 58 + portrait + Math.min(20, Math.max(0, sim.speed - 140) * 0.075) + (craft.boosting ? 4 : 0) - craft.slow * 4
    cam.fov += (fov - cam.fov) * (1 - Math.exp(-dt * 3))
    const rattle = sim.shake * 0.02 + (craft.load > 1.02 && !sim.dock ? 0.0035 : 0) + Math.max(0, sim.speed - 300) * 0.00002
    if (rattle > 0) {
      v.set(Math.sin(sim.time * 61), Math.sin(sim.time * 53 + 2), 0).multiplyScalar(rattle)
      cam.rotateX(v.x); cam.rotateY(v.y)
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld()

    // Give up some sharpness before giving up smoothness.
    slow += ((dt0 > 1 / 40 ? 1 : dt0 < 1 / 56 ? -0.35 : 0) - slow) * 0.03
    if (slow > 0.55) { sim.renderScale = Math.max(0.55, sim.renderScale - 0.08); slow = 0 }
    if (slow < -0.33 && sim.renderScale < 1) { sim.renderScale = Math.min(1, sim.renderScale + 0.04); slow = -0.1 }

    audio.update(dt, cam, light.day)

    if (takePhotoRequest() && g.screen === 'fly') {
      const caption = photographed(cam)
      sim.sounds.push({ kind: 'shutter' })
      sim.afterRender = (canvas) => {
        const w = 640, h = Math.round((w * canvas.height) / canvas.width)
        const c = document.createElement('canvas')
        c.width = w; c.height = h
        c.getContext('2d')?.drawImage(canvas, 0, 0, w, h)
        const src = c.toDataURL('image/jpeg', 0.85)
        useGame.setState((s) => ({ photos: [{ id: ++photoId, src, caption }, ...s.photos].slice(0, 24) }))
      }
    }

    // Goal marker on the screen, or at its edge.
    markerAt -= dt
    if (markerAt <= 0) {
      markerAt = 1 / 30
      const spot = g.screen === 'fly' ? goalPlace() : null
      if (!spot || sim.dock) { if (g.marker) g.set({ marker: null }) } else {
        const far = spot.distanceTo(craft.pos)
        up.copy(spot).project(cam)
        const behind = up.z > 1
        let x = up.x, y = up.y
        if (behind) { x = -x; y = -y }
        const m = Math.max(Math.abs(x) / 0.86, Math.abs(y) / 0.8)
        const off = behind || m > 1
        if (off) { x /= m; y /= m }
        // Keep clear of the goal text at the top.
        y = Math.min(y, 0.55)
        g.set({ marker: far > 500 ? { x, y, on: !off, far, behind } : null })
      }
    }
  }, -10)
  return null
}
const chase = new Quaternion(), chaseRoll = { speed: 0 }
let reach = 24
