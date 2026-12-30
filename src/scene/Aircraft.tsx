import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, DirectionalLight, DoubleSide, Group, HemisphereLight, LatheGeometry, Mesh, MeshBasicMaterial, MeshStandardMaterial, Quaternion, ShapeGeometry, Shape, ExtrudeGeometry, Vector2, Vector3 } from 'three'
import { glowOf } from '../game/light.ts'
import { sim } from '../game/sim.ts'
import { air, givingLight, craftUniform } from './air.ts'
import { nearLayer } from './Pipeline.tsx'

const wingLong = 7.4
function wing(side: 1 | -1) {
  const s = new Shape()
  s.moveTo(0, -1.35)
  s.quadraticCurveTo(3.4, -0.5, wingLong, 1.15)
  s.lineTo(wingLong + 0.35, 1.75)
  s.quadraticCurveTo(4.2, 1.15, 2.4, 1.3)
  s.lineTo(0, 1.75)
  s.closePath()
  const g = new ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 14 })
  g.rotateX(Math.PI / 2)
  g.scale(side, 1, 1)
  // Thinner and curved up toward the tip.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const t = Math.abs(p.getX(i)) / wingLong
    p.setY(i, p.getY(i) * (1 - t * 0.6) + t ** 3 * 0.75)
  }
  g.computeVertexNormals()
  return g
}
function flat(points: [number, number][]) {
  return new ShapeGeometry(new Shape(points.map(([x, y]) => new Vector2(x, y))))
}

/** How far the wings swing forward and lengthen when spread for slow flight. */
const reachForward = 0.2, reachOut = 0.14

/** Paint, panel lines and a reflection of the sky, drawn from where each point sits on the part. */
function painted(paint: string) {
  const m = new MeshStandardMaterial({ color: '#efeae0', roughness: 0.38, metalness: 0.12, side: DoubleSide })
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uZenith: air.uZenith, uHorizon: air.uHorizon, uSkyLit: skyLit, uGold: gold })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;')
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec3 vAt;
uniform vec3 uZenith; uniform vec3 uHorizon; uniform float uSkyLit; uniform float uGold;
float line(float v, float at, float w) { float f = fwidth(v); return (1. - smoothstep(w, w + f, abs(v - at))) * min(1., w * 2. / f); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{ vec3 orange = vec3(.80, .17, .05), ink = vec3(.035, .035, .05); float seam = 0.; vec3 c = diffuseColor.rgb;
${paint}
diffuseColor.rgb = mix(c, c * .45, clamp(seam, 0., 1.) * .8); }`)
      .replace('#include <opaque_fragment>', `{
  vec3 up = (viewMatrix * vec4(0., 1., 0., 0.)).xyz, r = reflect(-normalize(vViewPosition), normal);
  float e = dot(r, up), f = .05 + .55 * pow(1. - abs(dot(normal, normalize(vViewPosition))), 4.);
  vec3 seen = e > 0. ? mix(uHorizon, uZenith, 1. - exp(-e * 3.5)) : uHorizon * vec3(.85, .66, .48);
  outgoingLight = mix(outgoingLight, seen * uSkyLit, f);
  float lit = ${paint === wingPaint ? 'smoothstep(.45, 1.28, vAt.z) + .12' : 'smoothstep(.3, -.6, vAt.y) * smoothstep(3.6, 1., abs(vAt.z))'};
  outgoingLight += vec3(1.85, .63, .055) * lit * uGold;
}
#include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => paint
  return m
}
const gold = { value: 0 }
const skyLit = { value: 1 }
const bodyPaint = `float z = vAt.z;
c = mix(c, ink, 1. - smoothstep(-4.02, -4., z));
c = mix(c, orange, smoothstep(.98, 1., z) * (1. - smoothstep(1.7, 1.72, z)));
c = mix(c, orange, smoothstep(1.86, 1.88, z) * (1. - smoothstep(1.98, 2., z)));
c = mix(c, ink, smoothstep(3.02, 3.04, z));
seam = line(z, -2.9, .008) + line(z, -.5, .008) + line(z, 2.5, .008) + line(abs(vAt.x), .52, .006) * step(-2.9, z) * step(z, 2.5);`
const wingPaint = `float x = abs(vAt.x), z = vAt.z, lead = -1.35 + x * .30 + x * x * .006;
c = mix(c, orange, smoothstep(5.0, 5.02, x - (z - .5) * .5));
c = mix(c, vec3(.9, .86, .8), smoothstep(6.3, 6.32, x - (z - .5) * .5) * (1. - smoothstep(6.55, 6.57, x - (z - .5) * .5)));
c = mix(c, ink, smoothstep(.16, .14, z - lead));
seam = line(x, 1.5, .008) + line(x, 3.1, .008) + line(z - x * .11, .86, .008) * step(1.5, x) * step(x, 5.);`

const trailPoints = 70
function makeTrail() {
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(trailPoints * 6), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(trailPoints * 8), 4))
  const index: number[] = []
  for (let i = 0; i < trailPoints - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
  g.setIndex(index)
  return g
}

const tip = new Vector3(), side = new Vector3(), lastSide = new Vector3(), q = new Quaternion(), c = new Color()

export function Aircraft() {
  const root = useRef<Group>(null), left = useRef<Group>(null), right = useRef<Group>(null), flaps = useRef<Group[]>([]), brakes = useRef<Group[]>([]), flame = useRef<Mesh>(null)
  const sun = useRef<DirectionalLight>(null), sky = useRef<HemisphereLight>(null)
  const parts = useMemo(() => {
    const body = new LatheGeometry([[0, -4.6], [0.16, -4.35], [0.42, -3.5], [0.62, -2.2], [0.72, -0.6], [0.7, 1], [0.58, 2.4], [0.44, 3.4], [0.4, 3.7], [0.3, 3.7]].map(([x, y]) => new Vector2(x, y)), 26)
    body.rotateX(Math.PI / 2); body.scale(1.12, 0.92, 1)
    const glass = new LatheGeometry([[0, -1.5], [0.24, -1.2], [0.4, -0.4], [0.38, 0.5], [0.2, 1.3], [0, 1.6]].map(([x, y]) => new Vector2(x, y)), 18)
    glass.rotateX(Math.PI / 2)
    const fin = flat([[0, 0], [1.6, 0], [2.3, 1.5], [1.75, 1.55]])
    const tail = flat([[0, 0], [1.9, 0.75], [1.95, 1.25], [0, 1.15]])
    const pod = new LatheGeometry([[0.17, -1.55], [0.25, -1.5], [0.3, -0.9], [0.28, 0.6], [0.2, 1.5], [0.13, 1.52]].map(([x, y]) => new Vector2(x, y)), 18)
    pod.rotateX(Math.PI / 2)
    const nozzle = new LatheGeometry([[0.34, 0], [0.42, 0.25], [0.36, 0.7]].map(([x, y]) => new Vector2(x, y)), 20)
    nozzle.rotateX(Math.PI / 2)
    const jet = new LatheGeometry([[0, 0], [0.26, 0.02], [0.24, 0.6], [0.14, 2], [0, 4]].map(([x, y]) => new Vector2(x, y)), 14)
    jet.rotateX(Math.PI / 2)
    // Flaps slide out from under the wings, and two plates stand up on the back.
    const flap = flat([[0.35, 0], [4.3, 0], [4.15, 0.62], [0.35, 0.95]])
    flap.rotateX(Math.PI / 2)
    const brake = flat([[-0.3, 0], [0.3, 0], [0.24, 1.15], [-0.24, 1.15]])
    brake.rotateX(Math.PI / 2)
    return { flap, brake, body, glass, fin, tail, pod, nozzle, jet, wingR: wing(1), wingL: wing(-1) }
  }, [])
  const mats = useMemo(() => ({
    white: new MeshStandardMaterial({ color: '#efeae0', roughness: 0.42, metalness: 0.1, side: DoubleSide }),
    skin: painted(bodyPaint), wing: painted(wingPaint),
    red: new MeshStandardMaterial({ color: '#d4482a', roughness: 0.5, side: DoubleSide }),
    dark: new MeshStandardMaterial({ color: '#2c2b2e', roughness: 0.5, metalness: 0.5, side: DoubleSide }),
    glass: new MeshStandardMaterial({ color: '#20323f', roughness: 0.08, metalness: 0.7 }),
    jet: new MeshBasicMaterial({ color: '#ffb46b', transparent: true, opacity: 0.6, blending: AdditiveBlending, depthWrite: false }),
    core: new MeshBasicMaterial({ color: '#241812' }),
    port: new MeshBasicMaterial({ color: '#ff4a38' }),
    starboard: new MeshBasicMaterial({ color: '#4dffa0' }),
    trail: new MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: DoubleSide }),
  }), [])
  const trails = useMemo(() => [makeTrail(), makeTrail()], [])
  const history = useMemo(() => [0, 1].map(() => [] as { p: Vector3; a: number }[]), [])
  useLayoutEffect(() => {
    root.current?.traverse((o) => o.layers.set(nearLayer))
    sun.current?.layers.enableAll(); sky.current?.layers.enableAll()
  }, [])

  useFrame(({ camera }, dt) => {
    const { craft } = sim
    gold.value = glowOf() ** 2 + Math.max(0, sim.light.pulse) ** 3 + (givingLight() ? 0.55 : 0)
    craftUniform.value.copy(craft.pos)
    if (!root.current || !left.current || !right.current) return
    root.current.visible = !sim.nose
    root.current.position.copy(craft.pos)
    root.current.quaternion.copy(craft.quat)
    const f = craft.fold, s = f * f * (3 - 2 * f)
    const flex = Math.min(0.16, craft.load * 0.07) * (1 - s)
    const roll = craft.rates.z * 0.05
    // Slow: wings forward, long and lifted, everything open to the air.
    const w = craft.slow * craft.slow * (3 - 2 * craft.slow) * (1 - s), sweep = s * 1.12 - w * reachForward, lift = flex + w * 0.13
    right.current.rotation.set(0, -sweep, lift - roll); left.current.rotation.set(0, sweep, -lift - roll)
    right.current.scale.x = left.current.scale.x = 1 + w * reachOut
    for (const o of flaps.current) { o.visible = w > 0.01; o.position.z = 0.55 + w * 0.72; o.rotation.x = w * 0.62 }
    for (const o of brakes.current) { o.visible = w > 0.01; o.rotation.x = -w * 0.95 }
    if (flame.current) {
      const t = craft.thrust
      flame.current.scale.set(0.6 + t * 0.7, 0.6 + t * 0.7, 0.15 + t * 1.6 + Math.random() * 0.12)
      mats.jet.opacity = 0.15 + t * 0.8
      mats.core.color.setRGB(0.1 + t * 1.6 + craft.heat * 0.9, 0.05 + t * 0.9 + craft.heat * 0.2, 0.03 + t * 0.5)
      mats.jet.color.set(craft.overheated ? '#ff3a14' : '#ffb46b')
    }
    // Light matched to the sky at this height.
    const depth = Math.exp(Math.min(0, craft.pos.y + 500) / 1500)
    if (sun.current) {
      const k = air.uKeyColor.value
      sun.current.position.copy(craft.pos).addScaledVector(air.uKey.value, 50)
      sun.current.target.position.copy(craft.pos); sun.current.target.updateMatrixWorld()
      sun.current.color.setRGB(k.x, k.y, k.z); sun.current.intensity = 0.55 * depth
    }
    if (sky.current) {
      const a = air.uAmbient.value, h = air.uHorizon.value, lit = Math.exp(Math.min(0, craft.pos.y + 500) / 2100)
      sky.current.color.setRGB(a.x, a.y, a.z)
      sky.current.groundColor.copy(c.setRGB(h.x * 0.7, h.y * 0.55, h.z * 0.42))
      sky.current.intensity = 1.5 * lit + 0.12
      skyLit.value = lit
    }

    // Vapour from the wing tips when the wings work hard, streaks when folded and fast.
    history.forEach((list, i) => {
      const sgn = i ? -1 : 1
      const a = -sgn * sweep
      tip.set(wingLong * (1 + w * reachOut), 0.7 + w * 0.9, 1.5)
      const x = tip.x * Math.cos(a * sgn) + tip.z * Math.sin(a * sgn), z = -tip.x * Math.sin(a * sgn) + tip.z * Math.cos(a * sgn)
      tip.set(sgn * (0.5 + x), tip.y, z).applyQuaternion(craft.quat).add(craft.pos)
      const strength = sim.dock ? 0 : Math.min(1, Math.max(0, craft.load - 0.42) * 1.3 + Math.max(0, sim.speed - 230) / 190 + (craft.boosting ? 0.35 : 0) + Math.max(0, craft.rates.length() - 1) * 0.4)
      if (dt > 0) {
        list.unshift({ p: tip.clone(), a: strength })
        if (list.length > trailPoints) list.pop()
      }
      const pos = trails[i].attributes.position as BufferAttribute, col = trails[i].attributes.color as BufferAttribute
      const bright = 0.25 + 0.75 * air.uDay.value * depth
      lastSide.set(0, 0, 0)
      for (let k = 0; k < trailPoints; k++) {
        const h = list[Math.min(k, list.length - 1)], n = list[Math.min(k + 1, list.length - 1)]
        side.copy(h.p).sub(n.p).cross(tip.copy(camera.position).sub(h.p)).normalize()
        // Keep to one side all along, or the ribbon crosses itself where it passes the camera.
        if (side.dot(lastSide) < 0) side.negate()
        lastSide.copy(side)
        side.multiplyScalar(0.05 + k * 0.006)
        pos.setXYZ(k * 2, h.p.x - craft.pos.x + side.x, h.p.y - craft.pos.y + side.y, h.p.z - craft.pos.z + side.z)
        pos.setXYZ(k * 2 + 1, h.p.x - craft.pos.x - side.x, h.p.y - craft.pos.y - side.y, h.p.z - craft.pos.z - side.z)
        const al = h.a * (1 - k / trailPoints) ** 1.5 * 0.55
        col.setXYZW(k * 2, bright, bright, bright, al); col.setXYZW(k * 2 + 1, bright, bright, bright, al)
      }
      pos.needsUpdate = col.needsUpdate = true
    })
    trailRoot.current?.position.copy(craft.pos)
    if (trailRoot.current) trailRoot.current.visible = !sim.nose
    q.identity()
  })
  const trailRoot = useRef<Group>(null)

  return (
    <>
      <directionalLight ref={sun} />
      <hemisphereLight ref={sky} />
      <group ref={trailRoot}>
        {trails.map((g, i) => <mesh key={i} geometry={g} material={mats.trail} frustumCulled={false} layers={nearLayer} />)}
      </group>
      <group ref={root}>
        <mesh geometry={parts.body} material={mats.skin} />
        <mesh geometry={parts.glass} material={mats.glass} position={[0, 0.52, -1.7]} scale={[0.92, 0.8, 1]} />
        <mesh geometry={parts.nozzle} material={mats.dark} position={[0, 0, 3.5]} />
        <mesh ref={flame} geometry={parts.jet} material={mats.jet} position={[0, 0, 4]} />
        <mesh position={[0, 0, 3.66]}><circleGeometry args={[0.31, 20]} /><primitive object={mats.core} attach="material" /></mesh>
        {[1, -1].map((s) => (
          <group key={s}>
            <group position={[s * 0.36, 0.3, 1.8]} rotation={[0, 0, -s * 0.42]}><mesh geometry={parts.fin} material={mats.red} rotation={[0, -Math.PI / 2, 0]} /></group>
            <group ref={(o) => { if (o) brakes.current[s > 0 ? 0 : 1] = o }} position={[s * 0.36, 0.56, 0.5]} rotation={[0, 0, -s * 0.5]}><mesh geometry={parts.brake} material={mats.red} /></group>
            <mesh geometry={parts.pod} material={mats.dark} position={[s * 1.75, -0.16, 0.35]} />
            <mesh position={[s * 1.75, -0.16, 1.88]}><circleGeometry args={[0.13, 14]} /><primitive object={mats.core} attach="material" /></mesh>
          </group>
        ))}
        <mesh geometry={parts.tail} material={mats.white} position={[0.35, 0.1, 2.3]} rotation={[Math.PI / 2, 0, 0]} />
        <mesh geometry={parts.tail} material={mats.white} position={[-0.35, 0.1, 2.3]} rotation={[Math.PI / 2, 0, 0]} scale={[-1, 1, 1]} />
        <group ref={right} position={[0.5, 0.08, -0.3]}>
          <mesh geometry={parts.wingR} material={mats.wing} />
          <group ref={(o) => { if (o) flaps.current[0] = o }} position={[0, -0.06, 0.55]} scale={[1, 1, 1]}><mesh geometry={parts.flap} material={mats.red} /></group>
          <mesh material={mats.starboard} position={[7.5, 0.72, 1.4]}><sphereGeometry args={[0.09, 8, 8]} /></mesh>
        </group>
        <group ref={left} position={[-0.5, 0.08, -0.3]}>
          <mesh geometry={parts.wingL} material={mats.wing} />
          <group ref={(o) => { if (o) flaps.current[1] = o }} position={[0, -0.06, 0.55]} scale={[-1, 1, 1]}><mesh geometry={parts.flap} material={mats.red} /></group>
          <mesh material={mats.port} position={[-7.5, 0.72, 1.4]}><sphereGeometry args={[0.09, 8, 8]} /></mesh>
        </group>
      </group>
    </>
  )
}
