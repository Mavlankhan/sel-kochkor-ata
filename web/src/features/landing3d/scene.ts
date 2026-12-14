// Landing illustration (three.js): a stylised relief of the three catchments from the
// Copernicus DEM, evening light, falling rain, a glow running down sai A's channel and village
// lights. It is an illustration: the glow follows where the terrain sends water (D8 channel), it
// is not an observation of the flow. Loaded in its own chunk.
import {
  AdditiveBlending,
  BackSide,
  BufferAttribute,
  BufferGeometry,
  Color,
  GLSL3,
  Mesh,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  SRGBColorSpace,
  Vector2,
  Vector3,
  WebGLRenderer,
} from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'

export interface ReliefMeta {
  width: number
  height: number
  bounds: [number, number, number, number] // west, south, east, north
  elev_min_m: number
  elev_max_m: number
}

export interface SceneInput {
  canvas: HTMLCanvasElement
  meta: ReliefMeta
  heights: Uint16Array
  channels: { sai: string; lonlat: [number, number][] }[]
  lights: [number, number][]
  still: boolean // reduced motion: one calm frame, no animation
  onFrame?: () => void // first frame drawn
}

export interface SceneHandle {
  dispose: () => void
  /** The dive into the analysis: the camera sinks towards Kochkor-Ata. */
  dive: (ms: number) => Promise<void>
}

export const CYCLE_S = 14 // rain and the glow loop in this long
const EXAG = 1.5
const RAIN_N = 6000
const RAIN_TOP = 7 // km

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const terrainVert = /* glsl */ `
in float aEdge;
out vec3 vWorld;
out float vH;
out float vEdge;
uniform float uMinM;
uniform float uExag;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vH = position.y / uExag * 1000.0 + uMinM;
  vEdge = aEdge;
  gl_Position = projectionMatrix * viewMatrix * w;
}`

const terrainFrag = /* glsl */ `
in vec3 vWorld;
in float vH;
in float vEdge;
out vec4 outColor;
uniform vec3 uSun;
uniform vec3 uFog;
uniform float uMaxM;
uniform float uMinM;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  float h = clamp((vH - uMinM) / (uMaxM - uMinM), 0.0, 1.0);
  vec3 valley = vec3(0.07, 0.09, 0.17);
  vec3 mid = vec3(0.20, 0.15, 0.30);
  vec3 ridge = vec3(0.42, 0.28, 0.40);
  vec3 base = mix(mix(valley, mid, smoothstep(0.0, 0.45, h)), ridge, smoothstep(0.45, 1.0, h));
  float d = max(dot(n, uSun), 0.0);
  vec3 col = base * (0.32 + 0.95 * d) + vec3(1.0, 0.55, 0.32) * pow(d, 4.0) * 0.30;
  // contour lines every 100 m, stronger every 500 m
  float c1 = vH / 100.0;
  float f1 = abs(fract(c1 - 0.5) - 0.5) / fwidth(c1);
  float c5 = vH / 500.0;
  float f5 = abs(fract(c5 - 0.5) - 0.5) / fwidth(c5);
  float e2 = vEdge * vEdge;
  col += vec3(0.62, 0.62, 0.85) * (1.0 - smoothstep(0.0, 1.2, f1)) * 0.10 * e2;
  col += vec3(0.85, 0.78, 1.0) * (1.0 - smoothstep(0.0, 1.4, f5)) * 0.22 * e2;
  float dist = length(vWorld - cameraPosition);
  float fog = 1.0 - exp(-dist * 0.028);
  col = mix(col, uFog, fog * 0.85);
  outColor = vec4(col, vEdge);
}`

const skyVert = /* glsl */ `
out vec3 vDir;
void main() {
  vDir = normalize(position);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const skyFrag = /* glsl */ `
in vec3 vDir;
out vec4 outColor;
uniform vec3 uSunDir;
void main() {
  float y = clamp(vDir.y, -0.2, 1.0);
  vec3 zenith = vec3(0.02, 0.03, 0.08);
  vec3 horizon = vec3(0.16, 0.08, 0.16);
  vec3 col = mix(horizon, zenith, smoothstep(0.0, 0.45, y));
  float glow = pow(max(dot(normalize(vec3(vDir.x, 0.0, vDir.z)), normalize(vec3(uSunDir.x, 0.0, uSunDir.z))), 0.0), 6.0);
  col += vec3(0.85, 0.36, 0.18) * glow * (1.0 - smoothstep(0.0, 0.3, y)) * 0.55;
  if (vDir.y < 0.0) col = mix(col, vec3(0.02, 0.025, 0.05), smoothstep(0.0, -0.15, vDir.y));
  outColor = vec4(col, 1.0);
}`

const rainVert = /* glsl */ `
in vec4 aSeed;
uniform float uTime;
uniform vec4 uBox; // half width, half depth, top, speed
uniform float uPx;
out float vA;
void main() {
  float y = mod(aSeed.z * uBox.z - uTime * uBox.w * (0.8 + 0.4 * aSeed.w), uBox.z);
  vec3 p = vec3((aSeed.x * 2.0 - 1.0) * uBox.x, y, (aSeed.y * 2.0 - 1.0) * uBox.y);
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPx * 0.09 / -mv.z, 1.0, 14.0);
  vA = smoothstep(0.0, 0.6, y) * (0.25 + 0.35 * aSeed.w);
}`

const rainFrag = /* glsl */ `
in float vA;
out vec4 outColor;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float a = (1.0 - smoothstep(0.03, 0.08, abs(p.x))) * (1.0 - smoothstep(0.2, 0.5, abs(p.y)));
  if (a < 0.01) discard;
  outColor = vec4(vec3(0.62, 0.75, 1.0) * a * vA, 1.0);
}`

const ribbonVert = /* glsl */ `
in float aT;
in float aSide;
out float vT;
out float vSide;
void main() {
  vT = aT;
  vSide = aSide;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`

const ribbonFrag = /* glsl */ `
in float vT;
in float vSide;
out vec4 outColor;
uniform float uHead; // where the glow's head is along the channel (0 top .. 1 bottom), <0: none
uniform float uBase;
uniform float uFade;
uniform vec3 uColor;
void main() {
  float across = exp(-vSide * vSide * 5.0);
  float tail = smoothstep(uHead - 0.32, uHead, vT) * (1.0 - smoothstep(uHead, uHead + 0.015, vT));
  float lit = vT < uHead ? 0.35 * uFade : 0.0; // the path already run stays faintly lit
  float k = (uBase + tail * 1.3 + lit) * across;
  outColor = vec4(uColor * k, 1.0);
}`

const lightVert = /* glsl */ `
in float aSeed;
uniform float uTime;
uniform float uPx;
out float vK;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(uPx * 0.05 / -mv.z, 1.5, 7.0);
  vK = 0.75 + 0.25 * sin(uTime * (0.8 + aSeed) + aSeed * 40.0);
}`

const lightFrag = /* glsl */ `
in float vK;
out vec4 outColor;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = 1.0 - smoothstep(0.15, 0.5, d);
  if (a < 0.01) discard;
  outColor = vec4(vec3(1.0, 0.78, 0.45) * a * vK * 1.4, 1.0);
}`

export function start(o: SceneInput): SceneHandle {
  const { meta, heights } = o
  const w = meta.width
  const h = meta.height
  const [west, south, east, north] = meta.bounds
  const latMid = (south + north) / 2
  const W = (east - west) * 111.32 * Math.cos((latMid * Math.PI) / 180) // km
  const D = (north - south) * 111.32
  const yOf = (m: number) => ((m - meta.elev_min_m) / 1000) * EXAG
  const xOf = (lon: number) => ((lon - west) / (east - west) - 0.5) * W
  const zOf = (lat: number) => ((north - lat) / (north - south) - 0.5) * D

  // ---- terrain grid ----
  const n = w * h
  const pos = new Float32Array(n * 3)
  const edge = new Float32Array(n)
  for (let r = 0; r < h; r++)
    for (let c = 0; c < w; c++) {
      const i = r * w + c
      const u = c / (w - 1)
      const v = r / (h - 1)
      const dEdge = Math.min(u, 1 - u, v, 1 - v)
      edge[i] = smooth(0.0, 0.1, dEdge)
      pos[i * 3] = (u - 0.5) * W
      pos[i * 3 + 1] = yOf(heights[i] ?? meta.elev_min_m) - (1 - edge[i]!) * 0.2
      pos[i * 3 + 2] = (v - 0.5) * D
    }
  const idx = new Uint32Array((w - 1) * (h - 1) * 6)
  let k = 0
  for (let r = 0; r < h - 1; r++)
    for (let c = 0; c < w - 1; c++) {
      const a = r * w + c
      idx.set([a, a + w, a + 1, a + 1, a + w, a + w + 1], k)
      k += 6
    }
  const tg = new BufferGeometry()
  tg.setAttribute('position', new BufferAttribute(pos, 3))
  tg.setAttribute('aEdge', new BufferAttribute(edge, 1))
  tg.setIndex(new BufferAttribute(idx, 1))
  const sampleY = (x: number, z: number) => {
    const c = Math.min(w - 1.001, Math.max(0, (x / W + 0.5) * (w - 1)))
    const r = Math.min(h - 1.001, Math.max(0, (z / D + 0.5) * (h - 1)))
    const c0 = Math.floor(c)
    const r0 = Math.floor(r)
    const fc = c - c0
    const fr = r - r0
    const y = (i: number) => pos[i * 3 + 1]!
    const i = r0 * w + c0
    return (y(i) * (1 - fc) + y(i + 1) * fc) * (1 - fr) + (y(i + w) * (1 - fc) + y(i + w + 1) * fc) * fr
  }

  // ---- renderer ----
  const renderer = new WebGLRenderer({ canvas: o.canvas, antialias: true, powerPreference: 'high-performance', stencil: false })
  renderer.outputColorSpace = SRGBColorSpace
  renderer.setClearColor(new Color(0x050713), 1)
  const scene = new Scene()
  const camera = new PerspectiveCamera(36, 1, 0.1, 400)
  const sun = new Vector3(-0.85, 0.32, 0.2).normalize()
  const fog = new Vector3(0.09, 0.06, 0.12)

  const sky = new Mesh(new SphereGeometry(200, 32, 16), new ShaderMaterial({ glslVersion: GLSL3, vertexShader: skyVert, fragmentShader: skyFrag, side: BackSide, depthWrite: false, uniforms: { uSunDir: { value: sun } } }))
  sky.renderOrder = -1
  sky.frustumCulled = false
  scene.add(sky)

  const terrainMat = new ShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: terrainVert,
    fragmentShader: terrainFrag,
    transparent: true,
    uniforms: { uSun: { value: sun }, uFog: { value: fog }, uMinM: { value: meta.elev_min_m }, uMaxM: { value: meta.elev_max_m }, uExag: { value: EXAG } },
  })
  scene.add(new Mesh(tg, terrainMat))

  // ---- channels as glowing ribbons; sai A carries the running glow ----
  const time = { value: 0 }
  const ribbons: { mat: ShaderMaterial; sai: string }[] = []
  for (const ch of o.channels) {
    // stop short of the grid's soft edge, where the ground fades out
    const margin = (north - south) * 0.06
    const pts = ch.lonlat.filter(([, lat]) => lat > south + margin && lat < north - margin).map(([lon, lat]) => new Vector3(xOf(lon), 0, zOf(lat)))
    const keep = pts.filter((_, i) => i % 3 === 0 || i === pts.length - 1)
    const len = [0]
    for (let i = 1; i < keep.length; i++) len.push(len[i - 1]! + keep[i]!.distanceTo(keep[i - 1]!))
    const total = len[len.length - 1] || 1
    const half = ch.sai === 'A' ? 0.11 : 0.06
    const p = new Float32Array(keep.length * 2 * 3)
    const t = new Float32Array(keep.length * 2)
    const side = new Float32Array(keep.length * 2)
    keep.forEach((q, i) => {
      const a = keep[Math.max(0, i - 1)]!
      const b = keep[Math.min(keep.length - 1, i + 1)]!
      const dx = b.x - a.x
      const dz = b.z - a.z
      const l = Math.hypot(dx, dz) || 1
      const nx = -dz / l
      const nz = dx / l
      for (const [j, s] of [[0, -1], [1, 1]] as const) {
        const x = q.x + nx * half * s
        const z = q.z + nz * half * s
        p.set([x, sampleY(x, z) + 0.035, z], (i * 2 + j) * 3)
        t[i * 2 + j] = len[i]! / total
        side[i * 2 + j] = s
      }
    })
    const ix: number[] = []
    for (let i = 0; i < keep.length - 1; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(p, 3))
    g.setAttribute('aT', new BufferAttribute(t, 1))
    g.setAttribute('aSide', new BufferAttribute(side, 1))
    g.setIndex(ix)
    const mat = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: ribbonVert,
      fragmentShader: ribbonFrag,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uHead: { value: -1 }, uBase: { value: ch.sai === 'A' ? 0.35 : 0.22 }, uFade: { value: 0 }, uColor: { value: new Vector3(0.55, 0.85, 1.0) } },
    })
    const m = new Mesh(g, mat)
    m.renderOrder = 2
    scene.add(m)
    ribbons.push({ mat, sai: ch.sai })
  }

  // ---- village lights ----
  const lp = new Float32Array(o.lights.length * 3)
  const ls = new Float32Array(o.lights.length)
  o.lights.forEach(([lon, lat], i) => {
    const x = xOf(lon)
    const z = zOf(lat)
    lp.set([x, sampleY(x, z) + 0.03, z], i * 3)
    ls[i] = (i * 0.618) % 1
  })
  const lg = new BufferGeometry()
  lg.setAttribute('position', new BufferAttribute(lp, 3))
  lg.setAttribute('aSeed', new BufferAttribute(ls, 1))
  const px = { value: 800 }
  const lights = new Points(lg, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: lightVert, fragmentShader: lightFrag, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: time, uPx: px } }))
  lights.renderOrder = 3
  scene.add(lights)

  // ---- rain ----
  const rs = new Float32Array(RAIN_N * 4)
  let s = 12345
  for (let i = 0; i < rs.length; i++) {
    s = (s * 1664525 + 1013904223) >>> 0
    rs[i] = s / 4294967296
  }
  const rg = new BufferGeometry()
  rg.setAttribute('position', new BufferAttribute(new Float32Array(RAIN_N * 3), 3))
  rg.setAttribute('aSeed', new BufferAttribute(rs, 4))
  const rain = new Points(rg, new ShaderMaterial({ glslVersion: GLSL3, vertexShader: rainVert, fragmentShader: rainFrag, transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { uTime: time, uPx: px, uBox: { value: [W * 0.45, D * 0.4, RAIN_TOP, 2.2] } } }))
  rain.frustumCulled = false
  rain.renderOrder = 4
  scene.add(rain)

  // ---- post ----
  const composer = new EffectComposer(renderer)
  composer.addPass(new RenderPass(scene, camera))
  const bloom = new UnrealBloomPass(new Vector2(256, 256), 0.6, 0.5, 0.6)
  composer.addPass(bloom)
  composer.addPass(new OutputPass())

  // ---- camera: from the fan (south) up the valley of sai A, slow sway ----
  const a = o.channels.find((c) => c.sai === 'A')?.lonlat ?? []
  const mid = a[Math.floor(a.length * 0.45)] ?? [(west + east) / 2, (south + north) / 2]
  const townLL = a[a.length - 1] ?? mid
  const town = new Vector3(xOf(townLL[0]), sampleY(xOf(townLL[0]), zOf(townLL[1])), zOf(townLL[1]))
  // look between the middle of the valley and the town, so the fan and the village lights show
  const target = new Vector3(xOf(mid[0]), 0.9, zOf(mid[1])).lerp(town, 0.55)
  const cam = { R: 25, el: 0.66, az: -0.3, tx: target.clone() }
  let diveP = 0
  const look = new Vector3()
  const place = (tSec: number) => {
    const e = smooth(0, 1, diveP)
    const az = cam.az + (o.still ? 0 : 0.09 * Math.sin((tSec * 2 * Math.PI) / (CYCLE_S * 2)))
    const el = cam.el + (1.05 - cam.el) * e
    const R = cam.R + (5 - cam.R) * e
    look.lerpVectors(cam.tx, town, e)
    camera.position.set(look.x + R * Math.cos(el) * Math.sin(az), look.y + R * Math.sin(el), look.z + R * Math.cos(el) * Math.cos(az))
    camera.lookAt(look)
  }
  let vw = 1
  let vh = 1
  const resize = () => {
    const pr = Math.min(window.devicePixelRatio || 1, 1.25)
    vw = o.canvas.clientWidth || window.innerWidth
    vh = o.canvas.clientHeight || window.innerHeight
    renderer.setPixelRatio(pr)
    renderer.setSize(vw, vh, false)
    composer.setPixelRatio(pr)
    composer.setSize(vw, vh)
    camera.aspect = vw / vh
    // wide screens: the valley sits right of the text column
    if (vw / vh > 1.2) camera.setViewOffset(vw * 1.25, vh, vw * 0.06, 0, vw, vh)
    else camera.clearViewOffset()
    camera.updateProjectionMatrix()
    px.value = (vh * pr) / (2 * Math.tan((camera.fov * Math.PI) / 360))
  }
  resize()
  const ro = new ResizeObserver(resize)
  ro.observe(o.canvas)

  // ---- loop ----
  const setGlow = (tSec: number) => {
    const c = (tSec % CYCLE_S) / CYCLE_S
    const head = smooth(0.05, 0.62, c) * 1.25 - 0.05 // runs down over ~8 s
    const fade = 1 - smooth(0.75, 0.98, c)
    for (const r of ribbons) {
      if (r.sai !== 'A') continue
      r.mat.uniforms['uHead']!.value = c < 0.75 ? head : 2
      r.mat.uniforms['uFade']!.value = fade
    }
  }
  let raf = 0
  let first = true
  let fpsT = performance.now()
  let frames = 0
  const t0 = performance.now()
  const frame = (now: number) => {
    const tSec = o.still ? CYCLE_S * 0.42 : (now - t0) / 1000
    time.value = tSec
    setGlow(tSec)
    place(tSec)
    composer.render()
    if (first) {
      first = false
      o.onFrame?.()
    }
    // integrated graphics: drop the bloom if it cannot keep up
    frames++
    if (now - fpsT > 2000) {
      if (frames / ((now - fpsT) / 1000) < 40 && bloom.enabled) bloom.enabled = false
      fpsT = now
      frames = 0
    }
    if (!o.still) raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  return {
    dispose: () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      composer.dispose()
      renderer.dispose()
      scene.traverse((m) => {
        const mesh = m as Mesh
        mesh.geometry?.dispose()
        const mat = mesh.material as ShaderMaterial | undefined
        mat?.dispose?.()
      })
    },
    dive: (ms) =>
      new Promise((resolve) => {
        const d0 = performance.now()
        const step = (now: number) => {
          diveP = Math.min(1, (now - d0) / ms)
          if (o.still) frame(now)
          if (diveP < 1) requestAnimationFrame(step)
          else resolve()
        }
        requestAnimationFrame(step)
      }),
  }
}
