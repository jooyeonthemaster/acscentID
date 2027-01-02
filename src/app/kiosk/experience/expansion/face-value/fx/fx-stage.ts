// 얼굴값 효과판의 무대 — 화면 전체 한 장(WebGL). 거울 · 3D 얼굴(점 · 그물 · 겉면) · 부위 칸 · 결과지가 한 장면 안에서 이어진다.
// 좌표: 화면 폭 = 1. 얼굴은 478점을 텍스처 하나에 담아 점 · 선 · 겉면이 같이 읽는다. 사진은 기기 안에서만 쓴다.

import * as THREE from 'three'
import { LM, type Pt } from '@/lib/booth/programs/face-measure'
import { KX_PHOTO_RATIO } from '../../../kx'
import { loadVision } from '../../../kx-vision'
import type { Crop, FaceShot } from '../fv-face'
import { bandCrop } from '../fv-face'
import { FACE_EDGES, FACE_FEATURES, FACE_TRIS, MEAN_FACE } from './fx-face-data'
import { BLUR_F, DOTS_F, DOTS_V, FULL_V, HALO_F, HALO_V, LINE_F, LINE_V, MIX_F, PAPER_F, PAPER_V, PLATE_F, PLATE_V, QUAD_F, QUAD_V, ROLL_F, ROLL_V, SKIN_F, SKIN_V } from './fx-shaders'
import { FACE_BANDS, type FaceBand } from '@/lib/kiosk/expansion/face-value'
import { defines, type Look } from './looks'
import type { Page } from '../fv-flow'

const N = 478, FAR = 2.4
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (v: number) => { const t = clamp(v); return t * t * (3 - 2 * t) }
const span = (t: number, a: number, b: number) => ease((t - a) / (b - a))
const mix = (a: number, b: number, k: number) => a + (b - a) * k
/** 화면을 꽉 채우는 확대 — 3:4 거울을 세로 화면에 */
const COVER = 1.334

/** 478점 한 벌 — 목표로 부드럽게 따라간다 */
class Marks {
  data = new Float32Array(N * 2 * 4)
  goal = new Float32Array(N * 3)
  tex: THREE.DataTexture
  c = new THREE.Vector3()
  w = 0.4
  rate = 14
  constructor() {
    this.tex = new THREE.DataTexture(this.data, N, 2, THREE.RGBAFormat, THREE.FloatType)
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter
    this.mean(); this.step(1, true)
  }
  /** 거울 좌표(0~1) → 화면 폭 = 1 좌표 */
  aim(f: Pt[]) { for (let i = 0; i < N; i++) { this.goal[i * 3] = f[i].x - 0.5; this.goal[i * 3 + 1] = (0.5 - f[i].y) / KX_PHOTO_RATIO; this.goal[i * 3 + 2] = -(f[i].z ?? 0) } }
  mean() { for (let i = 0; i < N; i++) { this.goal[i * 3] = MEAN_FACE[i * 3] * 0.00046; this.goal[i * 3 + 1] = -MEAN_FACE[i * 3 + 1] * 0.00046 + 0.04; this.goal[i * 3 + 2] = -MEAN_FACE[i * 3 + 2] * 0.00046 } }
  /** 카메라를 따라가는 중인가 — 화면의 그림과 점이 같은 순간의 것이라, 떨림만 누르고 움직이면 바로 붙인다 */
  live = false
  step(dt: number, snap = false) {
    const d = this.data, g = this.goal, off = N * 4, gap = this.live ? [1, 33, 263, 152].reduce((s, i) => s + Math.hypot(g[i * 3] - d[i * 4], g[i * 3 + 1] - d[i * 4 + 1]) / 4, 0) / this.w : 0
    const k = snap ? 1 : mix(1 - Math.exp(-dt * this.rate), 1, clamp((gap - 0.004) / 0.008))
    for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) d[i * 4 + j] += (g[i * 3 + j] - d[i * 4 + j]) * k
    d.fill(0, off)
    for (let t = 0; t < FACE_TRIS.length; t += 3) {
      const a = FACE_TRIS[t] * 4, b = FACE_TRIS[t + 1] * 4, c = FACE_TRIS[t + 2] * 4
      const ux = d[b] - d[a], uy = d[b + 1] - d[a + 1], uz = d[b + 2] - d[a + 2], vx = d[c] - d[a], vy = d[c + 1] - d[a + 1], vz = d[c + 2] - d[a + 2]
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz }
      for (const v of [a, b, c]) { d[off + v] += nx; d[off + v + 1] += ny; d[off + v + 2] += nz }
    }
    for (let i = 0; i < N; i++) { const o = off + i * 4, l = Math.hypot(d[o], d[o + 1], d[o + 2]) || 1; d[o] /= l; d[o + 1] /= l; d[o + 2] /= l }
    const p = (i: number, j: number) => d[i * 4 + j]
    this.c.set((p(LM.cheekR, 0) + p(LM.cheekL, 0)) / 2, (p(LM.foreheadTop, 1) + p(LM.chin, 1)) / 2, mix(p(LM.cheekR, 2) / 2 + p(LM.cheekL, 2) / 2, p(LM.noseTip, 2), 0.4))
    this.w = Math.max(0.05, Math.hypot(p(LM.cheekR, 0) - p(LM.cheekL, 0), p(LM.cheekR, 1) - p(LM.cheekL, 1), p(LM.cheekR, 2) - p(LM.cheekL, 2)))
    this.tex.needsUpdate = true
  }
  /** 얼굴 폭 = 1, 얼굴 가운데가 0 */
  head(i: number, out = new THREE.Vector3()) { return out.set(this.data[i * 4], this.data[i * 4 + 1], this.data[i * 4 + 2]).sub(this.c).divideScalar(this.w) }
}

/** 코 — 콧대 옆 · 콧방울 · 코밑 · 코끝 · 콧구멍. 만든 파일의 이목구비 선에는 코가 없다(MediaPipe 목록이 그렇다). 한쪽만 적고 반대쪽은 짝 번호로 */
const NOSE_HALF = [[193, 245, 188, 174, 236, 198, 209, 49, 102, 64, 98, 97, 2], [19, 125, 241, 238, 239, 79, 166, 59, 75, 60, 20, 238]]
const NOSE_PAIR: Record<number, number> = { 193: 417, 245: 465, 188: 412, 174: 399, 236: 456, 198: 420, 209: 429, 49: 279, 102: 331, 64: 294, 98: 327, 97: 326, 2: 2, 19: 19, 125: 354, 241: 461, 238: 458, 239: 459, 79: 309, 166: 392, 59: 289, 75: 305, 60: 290, 20: 250 }
const NOSE_LINES = [...NOSE_HALF, ...NOSE_HALF.map((l) => l.map((i) => NOSE_PAIR[i]))]
/** 눈썹은 위아래 선의 끝이 열려 있다 — 머리와 꼬리를 이어 닫는다 */
const BROW_ENDS = [70, 46, 107, 55, 300, 276, 336, 285]
/** 점 두 개씩 적힌 선을 이어진 줄로 — 곡선으로 그리려면 앞뒤 점을 알아야 한다 */
function chains(pairs: readonly number[]): number[][] {
  const next = new Map<number, number[]>(), link = (a: number, b: number) => next.set(a, [...(next.get(a) ?? []), b]), out: number[][] = []
  for (let i = 0; i < pairs.length; i += 2) { link(pairs[i], pairs[i + 1]); link(pairs[i + 1], pairs[i]) }
  const walk = (from: number) => { const line = [from]; for (let at = from; ;) { const to = next.get(at)?.pop(); if (to === undefined) break; const back = next.get(to)!; back.splice(back.indexOf(at), 1); line.push(to); at = to } if (line.length > 1) out.push(line) }
  for (const [p, l] of next) if (l.length === 1) walk(p)
  for (const p of next.keys()) while (next.get(p)!.length) walk(p)
  return out
}

/** 부드럽게 움직이는 값들 — 장면마다 목표만 정한다 */
const START = {
  vid: 0, vHeat: 0, vWipe: 9, vDot: 1, vPix: 0, vCut: 0, vGlitch: 0, vGain: 1, vFall: 0,
  skin: 0, photo: 0, heat: 1, contour: 0.8, fill: 0, burst: 0, scan: -2, scanOn: 0,
  dots: 0, body: 0, scatter: 1, wire: 0, feat: 0, draw: 0, drawFeat: 0,
  dock: 1, x: 0, y: 0, size: 0.6, yaw: 0, pitch: 0, cover: COVER, coverY: 0, deep: 0.4,
  ghost: 0, gYaw: 0, glow: 0.9, split: 0, shake: 0, flash: 0, paper: 0,
  ground: 0, wood: 0, halo: 0, hx: 0, hy: 0, hs: 0.5, bloom: 1, core: 1,
}
type Vals = typeof START
type Key = keyof Vals

export interface PanelBox { x: number; y: number; w: number; h: number; on: number }
interface Panel { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; box: PanelBox }

export const PARTS = ['forehead', 'brow', 'eye', 'nose', 'mouth', 'chin'] as const
/** 부위마다 이끄는 선이 시작하는 점 — 칸이 놓인 쪽(왼 · 오 번갈아)의 눈썹 · 눈 · 입꼬리 */
export const PART_AT = [LM.foreheadTop, 334, LM.eyeTopR, LM.noseTip, LM.mouthR, LM.chin] as const
const LOOK = [[-0.42, 0.3], [0.5, 0.12], [-0.3, 0.02], [0.78, -0.02], [-0.55, -0.12], [0.36, -0.3]] as const

/** 말린 결과지 — 읽는 빠르기(화면 폭/초. 한 바퀴 약 100초) · 빠른 감기가 잦아드는 정도 */
const ROLL_SPEED = 0.15, ROLL_EASE = 2.6

/** 이목구비 줄 — 곡선으로 그린다 */
const FEATURE_LINES = [...chains([...FACE_FEATURES, ...BROW_ENDS]), ...NOSE_LINES]

export class FxStage {
  v: Vals = { ...START }
  goal: Vals = { ...START }
  rate: Partial<Record<Key, number>> = {}
  page: Page = 'start'
  at = 0
  now = 0
  w = 560
  h = 996
  main = new Marks()
  ghost = new Marks()
  panels: Panel[] = []
  /** 재는 차례(0 = 아직, 1~6) · 그 차례가 시작된 때 */
  step = 0
  stepAt = 0
  near = false
  nearAt = 0
  side: 'right' | 'left' | 'ok' = 'right'
  sideAt = 0
  count: number | null = null
  shot: FaceShot | null = null
  shotAt = 0
  rollMs = 15000
  fps = 60
  /** 결과지가 붙었나 */
  stripAt = 0
  private video: HTMLVideoElement | null = null
  private live: Pt[] | null = null
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(40, 1, 0.1, 20)
  private full = new THREE.Scene()
  private flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad: THREE.Mesh
  private rt: THREE.WebGLRenderTarget
  private blurA: THREE.WebGLRenderTarget
  private blurB: THREE.WebGLRenderTarget
  private blur: THREE.ShaderMaterial
  private out: THREE.ShaderMaterial
  private pic: { uPic: { value: THREE.Texture }; uCrop: { value: THREE.Vector4 }; uLevels: { value: THREE.Vector2 }; uMask: { value: THREE.Texture } }
  private time = { value: 0 }
  private head: ReturnType<FxStage['headUniforms']>
  private back: THREE.Mesh
  private skin: THREE.Mesh
  private dots: THREE.Points
  private lines: THREE.Mesh
  private paper: THREE.Mesh
  private plate: THREE.Mesh
  private halo: THREE.Mesh
  /** 결과지 뒤에 어긋나게 찍힌 그림자(밝은 바탕) */
  private under: THREE.Mesh
  private defs: Record<string, string | number>
  private clear = new THREE.Color()
  private roll: THREE.Mesh
  private videoTex: THREE.VideoTexture | null = null
  private owned: { dispose: () => void }[] = []
  private blank: THREE.DataTexture
  private dpr = 1
  private slow = 0
  private meter = 0
  private probe = document.createElement('canvas')
  private ended = false

  constructor(readonly canvas: HTMLCanvasElement, readonly look: Look) {
    this.defs = defines(look)
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.setClearColor(this.clear.setRGB(...look.bg), 1)
    this.probe.width = 48; this.probe.height = 64
    this.blank = new THREE.DataTexture(new Uint8Array([20, 18, 22, 0]), 1, 1); this.blank.needsUpdate = true
    this.pic = { uPic: { value: this.blank }, uCrop: { value: new THREE.Vector4(0, 0, 1, 1) }, uLevels: { value: new THREE.Vector2(0.08, 0.85) }, uMask: { value: this.blank } }
    this.head = this.headUniforms(this.main)
    this.back = this.quadMesh(0); this.halo = this.makeHalo(); this.plate = this.makePlate(); this.skin = this.makeSkin(); this.dots = this.makeDots(); this.lines = this.makeLines(this.head, 4)
    this.paper = this.makePaper(); this.under = this.makeRoll(6, 1); this.roll = this.makeRoll(7, 0)
    for (let i = 0; i < 6; i++) { const mesh = this.quadMesh(6); this.panels.push({ mesh, mat: mesh.material as THREE.ShaderMaterial, box: { x: 0, y: 0, w: 0, h: 0, on: 0 } }) }
    const opt = { type: THREE.HalfFloatType, depthBuffer: false }
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType }); this.blurA = new THREE.WebGLRenderTarget(4, 4, opt); this.blurB = new THREE.WebGLRenderTarget(4, 4, opt)
    this.blur = new THREE.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: BLUR_F, depthTest: false, uniforms: { uSrc: { value: null }, uStep: { value: new THREE.Vector2() }, uCutoff: { value: 0.5 } } })
    this.out = new THREE.ShaderMaterial({ vertexShader: FULL_V, fragmentShader: MIX_F, depthTest: false, defines: this.defs, uniforms: { uSrc: { value: this.rt.texture }, uGlowTex: { value: this.blurA.texture }, uSplit: { value: 0 }, uFlash: { value: 0 }, uGlow: { value: 1 }, uShake: { value: 0 }, uTime: this.time, uFlashCol: { value: new THREE.Vector3(...look.flash) } } })
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.out); this.quad.frustumCulled = false; this.full.add(this.quad)
    this.resize()
  }

  // ───────── 만들기 ─────────
  private headUniforms(m: Marks) {
    return { uLm: { value: m.tex }, uC: { value: m.c }, uW: { value: m.w }, uDock: { value: 1 }, uSize: { value: 0.6 }, uCover: { value: COVER }, uCoverY: { value: 0 }, uDeep: { value: 0.4 }, uRot: { value: new THREE.Matrix3() }, uPos: { value: new THREE.Vector3() } }
  }
  private add<T extends THREE.Object3D>(o: T, order: number): T { o.renderOrder = order; o.frustumCulled = false; this.scene.add(o); return o }
  private quadMesh(order: number) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0]), 3))
    const u = (value: number) => ({ value })
    return this.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: QUAD_V, fragmentShader: QUAD_F, defines: this.defs, depthTest: false, depthWrite: false, transparent: true, uniforms: { ...this.pic, uTime: this.time, uRect: { value: new THREE.Vector4(-1, -1, 1, 1) }, uView: { value: new THREE.Vector4(0, 0, 1, 1) }, uFocus: { value: new THREE.Vector2(0.5, 0.45) }, uCells: { value: new THREE.Vector2(84, 112) }, uFill: { value: new THREE.Vector3(...this.look.paper) }, uLines: u(170), uHole: u(1), uAlpha: u(0), uHeat: u(0), uWipe: u(9), uDot: u(0), uPix: u(0), uCut: u(0), uGlitch: u(0), uGain: u(1), uFall: u(0) } })), order)
  }
  private makeSkin() {
    const n = FACE_TRIS.length, tri = new Float32Array(n * 3), at = new Float32Array(n), rnd = new Float32Array(n * 4)
    for (let t = 0; t < n; t += 3) {
      const r = [Math.random(), Math.random(), Math.random(), Math.random()]
      for (let k = 0; k < 3; k++) { at[t + k] = FACE_TRIS[t + k]; for (let j = 0; j < 3; j++) tri[(t + k) * 3 + j] = FACE_TRIS[t + j]; rnd.set(r, (t + k) * 4) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aTri', new THREE.BufferAttribute(tri, 3)); g.setAttribute('aAt', new THREE.BufferAttribute(at, 1)); g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4))
    const u = (value: number) => ({ value })
    return this.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: SKIN_V, fragmentShader: SKIN_F, defines: this.defs, transparent: true, side: THREE.DoubleSide, uniforms: { ...this.head, ...this.pic, uTime: this.time, uBurst: u(0), uAlpha: u(1), uPhoto: u(0), uHeat: u(1), uContour: u(1), uFill: u(0), uScan: u(-2), uScanOn: u(0), uWood: u(0), uLines: u(170), uBand: { value: new THREE.Vector2(-2, -2) } } })), 2)
  }
  private makeDots() {
    // 넓은 삼각형에 점을 더 많이
    const area: number[] = []; let sum = 0
    for (let t = 0; t < FACE_TRIS.length; t += 3) { const [a, b, c] = [0, 1, 2].map((k) => FACE_TRIS[t + k] * 3); const p = (i: number, j: number) => MEAN_FACE[i + j]; sum += Math.abs((p(b, 0) - p(a, 0)) * (p(c, 1) - p(a, 1)) - (p(c, 0) - p(a, 0)) * (p(b, 1) - p(a, 1))) + 300; area.push(sum) }
    const FACE = 24000, BW = 124, BH = 165, n = FACE + BW * BH
    const tri = new Float32Array(n * 3), bary = new Float32Array(n * 3), rnd = new Float32Array(n * 4), kind = new Float32Array(n)
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < 4; j++) rnd[i * 4 + j] = Math.random()
      if (i < FACE) {
        const r = Math.random() * sum; let lo = 0, hi = area.length - 1
        while (lo < hi) { const m = (lo + hi) >> 1; if (area[m] < r) lo = m + 1; else hi = m }
        for (let j = 0; j < 3; j++) tri[i * 3 + j] = FACE_TRIS[lo * 3 + j]
        const s = Math.sqrt(Math.random()), t = Math.random(); bary.set([1 - s, s * (1 - t), s * t], i * 3)
      } else { const k = i - FACE; kind[i] = 1; bary.set([((k % BW) + 0.5 + (Math.random() - 0.5) * 0.5) / BW, (Math.floor(k / BW) + 0.5 + (Math.random() - 0.5) * 0.5) / BH, 0], i * 3) }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aTri', new THREE.BufferAttribute(tri, 3)); g.setAttribute('aBary', new THREE.BufferAttribute(bary, 3)); g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 4)); g.setAttribute('aKind', new THREE.BufferAttribute(kind, 1))
    const u = (value: number) => ({ value })
    return this.add(new THREE.Points(g, new THREE.ShaderMaterial({ vertexShader: DOTS_V, fragmentShader: DOTS_F, defines: this.defs, transparent: true, depthWrite: false, blending: this.look.light ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { ...this.head, ...this.pic, uTime: this.time, uScatter: u(1), uPx: u(2), uPhoto: u(0), uHeat: u(1), uBody: u(0), uDots: u(0), uScan: u(-2), uScanOn: u(0) } })), 3)
  }
  private makeLines(head: FxStage['head'], order: number) {
    // [앞 점, 시작, 끝, 뒤 점, 곡선의 어디부터, 어디까지, 이목구비인가]
    const list: number[][] = []
    for (let i = 0; i < FACE_EDGES.length; i += 2) list.push([FACE_EDGES[i], FACE_EDGES[i], FACE_EDGES[i + 1], FACE_EDGES[i + 1], 0, 1, 0])
    for (const c of FEATURE_LINES) {
      const ring = c[0] === c[c.length - 1]
      for (let i = 0; i + 1 < c.length; i++) for (let s = 0; s < 4; s++) list.push([c[i - 1] ?? (ring ? c[c.length - 2] : c[i]), c[i], c[i + 1], c[i + 2] ?? (ring ? c[1] : c[i + 1]), s / 4, (s + 1) / 4, 1])
    }
    const n = list.length * 6, ends = new Float32Array(n * 4), part = new Float32Array(n * 2), corner = new Float32Array(n * 2), feat = new Float32Array(n), rnd = new Float32Array(n)
    list.forEach(([a0, a, b, b0, s0, s1, f], i) => { const r = Math.random(); [[0, -1], [1, -1], [1, 1], [0, -1], [1, 1], [0, 1]].forEach((c, k) => { const o = i * 6 + k; ends.set([a0, a, b, b0], o * 4); part.set([s0, s1], o * 2); corner.set(c, o * 2); feat[o] = f; rnd[o] = f ? ((i >> 2) % 16) / 16 : r }) })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('aEnds', new THREE.BufferAttribute(ends, 4)); g.setAttribute('aPart', new THREE.BufferAttribute(part, 2)); g.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2)); g.setAttribute('aFeat', new THREE.BufferAttribute(feat, 1)); g.setAttribute('aRnd', new THREE.BufferAttribute(rnd, 1))
    return this.add(new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: LINE_V, fragmentShader: LINE_F, defines: this.defs, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: this.look.light ? THREE.NormalBlending : THREE.AdditiveBlending, uniforms: { ...head, uTime: this.time, uView2: { value: new THREE.Vector2(560, 996) }, uDraw: { value: 0 }, uDrawFeat: { value: 0 }, uWide: { value: 1 }, uAlpha: { value: 1 }, uLine: { value: new THREE.Vector3(1, 0.35, 0.68) }, uLineFeat: { value: this.look.n ? new THREE.Vector3(...this.look.hit) : new THREE.Vector3(0.94, 1, 0.3) } } })), order)
  }
  private makePaper() {
    const u = (value: number) => ({ value })
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 4, 900), new THREE.ShaderMaterial({ vertexShader: PAPER_V, fragmentShader: PAPER_F, defines: this.defs, transparent: true, side: THREE.DoubleSide, uniforms: { uStrip: { value: this.blank }, uTime: this.time, uOut: u(0), uLen: u(10), uWide: u(0.62), uBase: u(-0.7), uTop: u(0.4), uAlpha: u(1) } })), 7)
    m.visible = false
    return m
  }

  private makeHalo() {
    const u = (value: number) => ({ value })
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ vertexShader: HALO_V, fragmentShader: HALO_F, defines: this.defs, depthTest: false, depthWrite: false, transparent: true, uniforms: { uAt: { value: new THREE.Vector4() }, uAspect: u(1), uAlpha: u(0), uBloom: u(1), uCore: u(1), uTime: this.time } })), 1)
    m.visible = false
    return m
  }
  private makePlate() {
    const u = (value: number) => ({ value })
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 36, 48), new THREE.ShaderMaterial({ vertexShader: PLATE_V, fragmentShader: PLATE_F, defines: this.defs, depthTest: false, depthWrite: false, transparent: true, side: THREE.DoubleSide, uniforms: { ...this.head, ...this.pic, uTime: this.time, uAlpha: u(0), uLines: u(170), uClip: { value: new THREE.Vector4(0, 0, 9999, 9999) } } })), 1.5)
    m.visible = false
    return m
  }
  private makeRoll(order: number, flat: number) {
    const u = (value: number) => ({ value })
    const m = this.add(new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 1, 640), new THREE.ShaderMaterial({ vertexShader: ROLL_V, fragmentShader: ROLL_F, defines: this.defs, transparent: true, side: THREE.DoubleSide, uniforms: { uFlat: u(flat), uStrip: { value: this.blank }, uOff: u(0), uLen: u(10), uWide: u(0.82), uR: u(0.54), uTurns: u(5), uShow: u(0), uAlpha: u(1), uRot: { value: new THREE.Matrix3() }, uPos: { value: new THREE.Vector3() } } })), order)
    m.visible = false
    return m
  }

  // ───────── 밖에서 알려 주는 것 ─────────
  /** 말린 결과지를 손가락으로 굴린다 — 화면에서 움직인 만큼(px) */
  private held = false
  hold(on: boolean) { this.held = on; if (on) this.spin = 0 }
  drag(px: number) { const d = -px / this.w; this.off += d; this.spin = clamp(d * 50, -6, 6) }
  private off = 0
  private spin = 0
  private rollAt = 0

  setVideo(el: HTMLVideoElement | null) {
    if (el === this.video) return
    this.video = el; this.videoTex?.dispose(); this.videoTex = null
    if (!el) return
    this.videoTex = new THREE.VideoTexture(el); this.videoTex.colorSpace = THREE.NoColorSpace; this.videoTex.generateMipmaps = false
    this.useVideo()
  }
  /** 카메라를 그대로 비춘다(얼굴이 없을 때) */
  private useVideo() { if (this.videoTex && !this.frozen) { this.pic.uPic.value = this.videoTex; this.pic.uMask.value = this.blank; this.cropVideo() } }
  private cropVideo() {
    const v = this.video; if (!v?.videoWidth) return
    const vw = v.videoWidth, vh = v.videoHeight, cw = Math.min(vw, vh * KX_PHOTO_RATIO), ch = cw / KX_PHOTO_RATIO
    // 거울이라 오른쪽 끝에서 거꾸로 읽는다
    this.pic.uCrop.value.set(((vw + cw) / 2) / vw, (vh - ch) / 2 / vh, -cw / vw, ch / vh)
  }
  /** 얼굴을 잰 바로 그 그림을 비춘다 — 선과 얼굴이 어긋날 수 없다 */
  private mirror: THREE.CanvasTexture | null = null
  private usePicture(c: HTMLCanvasElement) {
    const old = this.mirror?.image as HTMLCanvasElement | undefined
    // 카메라가 바뀌어 크기가 달라지면 새로 만든다
    if (!this.mirror || old?.width !== c.width || old.height !== c.height) { this.mirror?.dispose(); this.mirror = new THREE.CanvasTexture(c); this.mirror.colorSpace = THREE.NoColorSpace; this.mirror.generateMipmaps = false; this.mirror.minFilter = THREE.LinearFilter }
    this.mirror.image = c; this.mirror.needsUpdate = true
    this.pic.uPic.value = this.mirror; this.pic.uMask.value = this.blank; this.pic.uCrop.value.set(0, 0, 1, 1)
  }
  /** 셔터를 누른 뒤 — 찍은 사진을 카메라가 덮지 않게 */
  private frozen = false
  setLive(f: Pt[] | null | undefined, picture: HTMLCanvasElement | null) {
    const was = this.live
    if (f !== undefined) this.live = f
    if (this.frozen || (this.page !== 'start' && this.page !== 'aim' && this.page !== 'turn')) return
    if (picture && this.live) this.usePicture(picture); else this.useVideo()
    this.main.live = !!this.live
    if (f) { this.main.aim(f); if (!was && this.page !== 'start') this.main.step(1, true) } else if (!this.live && this.page === 'start') this.main.mean()
  }
  /** 셔터 — 화면이 그 순간에 멈춘다 */
  shoot(raw: HTMLCanvasElement) {
    const tex = this.keep(new THREE.CanvasTexture(raw)); tex.colorSpace = THREE.NoColorSpace
    this.pic.uPic.value = tex; this.pic.uCrop.value.set(0, 0, 1, 1); this.pic.uMask.value = this.blank
    this.frozen = true; this.main.live = false; this.shotTex = tex; this.shot = null; this.flash(1)
    void loadVision('faces').then((engine) => {
      const c = document.createElement('canvas'); c.width = 540; c.height = 720; c.getContext('2d', { willReadFrequently: true })!.drawImage(raw, 0, 0, 540, 720)
      const all = engine.detect(c).faceLandmarks; if (!all.length || this.ended) return
      const wide = (f: Pt[]) => Math.abs(f[LM.cheekR].x - f[LM.cheekL].x), best = all.reduce((a, b) => (wide(b) > wide(a) ? b : a))
      this.main.aim(best); this.ghost.aim(best); this.ghost.step(1, true)
    }).catch((error) => console.warn('[face-value] 셔터 얼굴', error instanceof Error ? error.message : error))
  }
  private shotTex: THREE.Texture | null = null
  setShot(shot: FaceShot | null) {
    if (this.shot === shot) return
    this.shot = shot; this.shotAt = this.now
    if (!shot) return
    if (shot.mask) this.pic.uMask.value = this.keep(new THREE.CanvasTexture(shot.mask))
    this.shotMask = this.pic.uMask.value
    const { width: w, height: h } = shot.photo
    PARTS.forEach((b, i) => { const c: Crop = bandCrop(shot, b), k = c.h / c.w, bw = Math.min(118, 92 / k); this.crops[i] = [c.x / w, c.y / h, c.w / w, c.h / h]; this.slots[i] = { w: bw, h: bw * k } })
    for (const b of FACE_BANDS) { const c = bandCrop(shot, b); this.bands[b] = [c.x / w, c.y / h, c.w / w, c.h / h] }
    // 조각이 끝나는 높이(얼굴 폭 = 1 좌표)
    const y = (i: number) => this.main.head(i).y, m = shot.scan.marks, k = Math.abs(m[LM.cheekL].x - m[LM.cheekR].x)
    const mid = (m[LM.foreheadTop].y + m[LM.chin].y) / 2, of = (py: number) => (mid - py) / k
    void y
    this.cuts = [0.9, of(m[105].y) + 0.03, (of(m[159].y) + of(m[52].y)) / 2, of(m[145].y) - 0.05, of(m[2].y) - 0.02, of(m[17].y) - 0.03, -0.85]
  }
  private shotMask: THREE.Texture | null = null
  private bands: Partial<Record<FaceBand, number[]>> = {}
  /** 마무리에서 지금 부르는 부위 */
  private slam: { band: FaceBand; at: number } | null = null
  setSlam(band: FaceBand) { this.slam = { band, at: this.now }; if (!this.look.light) this.kick(0.7) }
  /** 종이가 안 나온 화면 — 말린 결과지를 감춘다 */
  private broken = false
  setBroken(on: boolean) { this.broken = on }
  private crops: number[][] = []
  private slots: { w: number; h: number }[] = []
  private cuts: number[] = [0.9, 0.3, 0.2, 0.1, -0.1, -0.4, -0.85]
  setStrip(url: string, w: number, h: number) {
    const img = new Image()
    img.onload = () => {
      if (this.ended) return
      const cap = Math.min(this.renderer.capabilities.maxTextureSize, 10240), k = Math.min(1, cap / h), c = document.createElement('canvas')
      c.width = Math.round(w * k); c.height = Math.round(h * k); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, c.width, c.height)
      const t = this.keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.NoColorSpace; t.anisotropy = 8; t.wrapT = THREE.RepeatWrapping
      const u = (this.paper.material as THREE.ShaderMaterial).uniforms; u.uStrip.value = t; u.uLen.value = (u.uWide.value * h) / w; this.stripAt = this.now
      const r = (this.roll.material as THREE.ShaderMaterial).uniforms; r.uStrip.value = t; r.uLen.value = (r.uWide.value * h) / w
    }
    img.src = url
  }
  setPage(page: Page) {
    if (page === this.page) return
    const was = this.page
    this.page = page; this.at = this.now; this.main.rate = 14; this.slam = null
    if (page === 'start' || page === 'aim' || page === 'turn') { this.frozen = false; if (was !== 'start' && was !== 'aim') this.useVideo(); if (page === 'start' && !this.live) this.main.mean() }
    if (page === 'aim') this.kick(0.6)
    if (page === 'turn') { this.v.vid = 0; this.kick(1); this.sideAt = this.now }
    if (page === 'final') { if (this.shotTex) { this.pic.uPic.value = this.shotTex; this.pic.uCrop.value.set(0, 0, 1, 1); this.pic.uMask.value = this.shotMask ?? this.blank } this.main.live = false; this.main.goal.set(this.ghost.goal); this.main.step(1, true); this.v.burst = 1; this.v.dock = 1; this.v.yaw = -1.2; this.flash(0.7) }
    if (page === 'print' || page === 'done') { this.v.burst = 0; this.v.skin = 0; this.goal.burst = 0 }
    if (page === 'print') this.flash(0.9)
    // 빠르게 감기다가 첫머리에서 느려진다
    if (page === 'done') { this.rollAt = this.now; this.spin = 7; this.off = 0.42 - 7 / ROLL_EASE; this.kick(0.5) }
    if (page === 'taste') this.kick(0.8)
  }
  setStep(step: number) { if (step !== this.step) { this.step = step; this.stepAt = this.now; if (step) this.kick(0.35) } }
  setSide(side: FxStage['side']) { if (side !== this.side) { this.side = side; this.sideAt = this.now; if (side !== 'right') this.flash(0.75) } }
  setNear(near: boolean) { if (near !== this.near) { this.near = near; this.nearAt = this.now; this.kick(0.5) } }
  setCount(n: number | null) { if (n !== this.count) { this.count = n; if (n) this.kick(0.5) } }
  flash(v: number) { this.v.flash = Math.max(this.v.flash, v); this.kick(v) }
  kick(v: number) { this.v.split = 0.016 * v; this.v.shake = 0.05 * v }
  private keep<T extends { dispose: () => void }>(o: T): T { this.owned.push(o); return o }

  /** 화면 전체를 키우거나 줄인 비율(FaceValueSwitch) — 그만큼 더 곱게 그린다 */
  scale = 1
  setScale(k: number) { if (k !== this.scale) { this.scale = k; this.resize() } }
  /** 마지막 화면 — 말린 결과지를 둘 자리(위 · 아래, px). 글과 겹치지 않게 그 안에 들어가는 크기로 줄인다 */
  private room: [number, number] | null = null
  setRoom(top: number, bottom: number) { this.room = [top, bottom] }

  resize() {
    this.w = this.canvas.clientWidth || 560; this.h = this.canvas.clientHeight || 996
    this.dpr = Math.min(2, (window.devicePixelRatio || 1) * this.scale) * [1, 0.8, 0.62, 0.5][this.slow]
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(this.w, this.h, false)
    const W = Math.round(this.w * this.dpr), H = Math.round(this.h * this.dpr)
    this.rt.setSize(W, H); this.blurA.setSize(W >> 2, H >> 2); this.blurB.setSize(W >> 2, H >> 2)
    this.cam.aspect = this.w / this.h; this.cam.fov = (Math.atan(this.h / this.w / 2 / FAR) * 360) / Math.PI; this.cam.position.set(0, 0, FAR); this.cam.updateProjectionMatrix(); this.cam.updateMatrixWorld()
  }

  // ───────── 장면 ─────────
  private to(v: Partial<Vals>, rate = 5) { for (const k in v) { this.goal[k as Key] = v[k as Key]!; this.rate[k as Key] = rate } }
  private direct() {
    const t = this.now - this.at, now = this.now, sy = (px: number) => (this.h / 2 - px) / this.w
    const H = this.h
    switch (this.page) {
      case 'start': {
        if (this.near) {
          this.to({ vid: 1, vDot: 1, vHeat: 1, vWipe: 0.02 + 1.7 * span(now - this.nearAt, 0, 1.4), vGain: 0.95, vFall: 1, dots: 0.1, scatter: 0, skin: 0, dock: 0, wire: 0.55, feat: 1, draw: 1, drawFeat: 1, photo: 1, contour: 0, fill: 0 }, 6)
        } else {
          const breathe = Math.max(0, Math.sin(now * 0.7) - 0.72) * 1.7
          this.to({ vid: 0.32, vDot: 1, vHeat: 0, vWipe: 0, vGain: 0.5, vFall: 0.5, dots: 0.95, scatter: breathe, skin: 0.94, fill: 0.06, contour: 0.95, photo: 0, heat: 1, dock: 1, y: sy(456), size: 0.5, yaw: Math.sin(now * 0.55) * 0.62, pitch: Math.sin(now * 0.37) * 0.14, wire: 0.14, feat: 0.75, draw: 1, drawFeat: 1, scan: Math.sin(now * 0.9) * 0.75, scanOn: 0 }, 4)
        }
        this.to({ cover: COVER, coverY: 0, body: 0, burst: 0, vCut: 0, vPix: 0, paper: 0, ghost: 0, glow: 0.9 }, 6)
        // 얼굴이 안내 글 아래에 오게 거울을 밀어 준다
        if (!this.look.n && this.near) this.to({ cover: 1.12, coverY: clamp(sy(462) - this.main.c.y * 1.12, -0.3, 0.3) }, 6)
        break
      }
      case 'aim': {
        const c = this.count ? (4 - this.count) * 0.045 : 0
        this.to({ vid: 1, vDot: 0, vHeat: 0, vWipe: 0, vGain: 0.8, vFall: 0.8, skin: 0, dots: 0, scatter: 1, dock: 0, feat: 1, wire: this.count ? 0.9 : 0.4, draw: 1, drawFeat: 1, photo: 1, cover: COVER + c, coverY: 0, glow: 0.35, body: 0, vCut: 0, burst: 0, ghost: 0 }, 7)
        break
      }
      case 'scan': {
        // 멈춘 사진 → 열이 번진다 → 배경이 녹는다 → 조각으로 흩어졌다가 가운데에 3D 로 모인다
        const got = this.shot ? now - this.shotAt : -1, lift = Math.min(t - 0.75, got < 0 ? 0 : got + 0.6)
        this.v.vWipe = 0.02 + 1.7 * span(t, 0.2, 0.9)
        this.to({ vid: lift > 0.7 ? 0 : 1, vHeat: 1, vDot: lift > 0.25 ? 1 : 0, vCut: lift > 0 ? 1 : 0, vGain: 1, vFall: 0, vGlitch: t > 0.3 && t < 0.5 ? 0.12 : 0, cover: COVER + 0.12, photo: 1, heat: 1, dots: lift > 0.4 ? (this.step ? 0.9 : lift < 0.62 ? 0.12 : lift < 1.2 ? 0.55 : 0.12) : 0, scatter: lift > 0.4 ? 0 : 1, wire: lift > 0.2 ? 0.35 : 0, feat: lift > 0.2 && lift < 1.6 ? 1 : 0.35, draw: 1, drawFeat: 1, glow: 0.8 }, 6)
        if (lift > 0.35) {
          this.to({ skin: 1, fill: 1, dock: lift > 0.8 ? 1 : 0, burst: lift > 0.55 && lift < 1.15 ? 1 : 0, contour: 0.35, body: lift > 1.3 ? 0.95 : 0 }, 5)
          const i = this.step
          if (i) {
            const s = now - this.stepAt, [yaw, pitch] = LOOK[i - 1]
            this.to({ yaw, pitch, size: i === 6 && s > 1.3 ? 0.68 : 0.64, y: sy(H * 0.43), x: 0, contour: 0.85, scanOn: i === 6 && s > 1.25 ? 0 : 1 }, 3.2)
            this.v.scan = mix(this.cuts[i - 1], this.cuts[i], span(s, 0.08, 1))
            this.goal.scan = this.v.scan
            if (i === 6 && s > 1.3) this.to({ yaw: 0, pitch: 0, contour: 0.2, dots: 0.1 }, 6)
          } else { this.to({ yaw: Math.sin(t * 1.1) * 0.5, pitch: 0.05, size: 0.62, y: sy(H * 0.43), x: 0, scanOn: 0 }, 3.2); this.v.scan = 0.95 }
        }
        break
      }
      case 'taste': case 'pay': {
        const pay = this.page === 'pay'
        this.to({ vid: 0, skin: pay ? 0 : 1, fill: 1, photo: 1, heat: 1, contour: 0.25, scanOn: 0, dock: 1, burst: 0, dots: pay ? 0.5 : 0.1, body: pay ? 0.35 : 0.95, scatter: pay ? 1 : 0, wire: pay ? 0 : 0.12, feat: pay ? 0 : 0.25, size: 0.5, x: 0, y: sy(178), yaw: Math.sin(t * 0.6) * 0.55, pitch: 0.06, glow: 0.7 }, pay ? 3 : 4)
        break
      }
      case 'turn': {
        const s = now - this.sideAt, sign = this.side === 'left' ? -1 : 1, swing = ease(clamp((s % 1.9) / 1.1))
        this.to({ vid: this.side === 'ok' ? 0.3 : 0.9, vDot: 0, vHeat: 0, vWipe: 9, vCut: 0, vGain: 0.75, vFall: 0.8, skin: 0, dots: 0, scatter: 1, dock: 0, feat: 1, wire: 0.5, draw: 1, drawFeat: 1, photo: 1, body: 0, burst: 0, cover: COVER, coverY: 0, ghost: this.side === 'ok' ? 0 : 1 - span(s % 1.9, 1.55, 1.9), glow: 0.8 }, 8)
        this.v.gYaw = sign * 0.62 * swing; this.goal.gYaw = this.v.gYaw
        break
      }
      case 'final': {
        const end = t > this.look.finale / 1000 - 0.5, spinTo = end ? 0 : mix(-1.05, 1.05, 0.5 - 0.5 * Math.cos(t * 1.75))
        this.to({ vid: 0, skin: 1, fill: 1, photo: 1, heat: 1, contour: 0.3, scanOn: 0, burst: t < 0.15 || end ? 1 : 0, dock: 1, dots: end ? 0.8 : 0.1, body: t > 0.4 ? 1 : 0, scatter: end ? 1 : 0, wire: 0.2, feat: 0.35, size: 0.74, x: 0, y: sy(H * 0.4), yaw: spinTo, pitch: Math.sin(t * 1.3) * 0.12, ghost: 0, glow: 0.9 }, end ? 7 : 4.5)
        break
      }
      default: {
        this.to({ vid: 0, skin: 0, dots: 0.42, body: 0, scatter: 1, photo: 1, wire: 0, feat: 0, ghost: 0, dock: 1, size: 0.6, x: 0, y: 0, yaw: t * 0.03, pitch: 0, paper: this.page === 'print' ? 1 : 0, glow: 0.35, scanOn: 0 }, 5)
      }
    }
    if (this.look.n) this.restyle(t)
    // 얼굴이 없으면 선도 없다 — 놓친 자리에 남겨 두지 않는다
    if ((this.page === 'aim' || this.page === 'turn') && !this.live) this.to({ feat: 0, wire: 0 }, 11)
    this.to({ split: 0, shake: 0 }, 9); this.to({ flash: 0 }, this.page === 'scan' ? 5 : 7)
  }

  /** 부적 · 탈 · 목판 — 형광의 장면을 바탕으로 달라지는 것만 덮어쓴다 */
  private restyle(t: number) {
    const H = this.h, now = this.now, sy = (px: number) => (H / 2 - px) / this.w, { light, n } = this.look, slow = (v: Partial<Vals>, rate = 5) => this.to(v, rate)
    slow({ glow: light ? 0 : 0.55, ground: 0, wood: n === 2 ? 1 : 0, halo: 0, bloom: 1, core: 1, contour: 0, wire: 0, dots: 0, vDot: 1 })
    switch (this.page) {
      case 'start': {
        const disc = n === 1 ? [280, 456, 186] : [368, 394, 170], on = this.near ? 0 : 1
        slow({ vGain: 1, vFall: light ? 1.35 : 1, vHeat: n === 2 ? 1 : 0, vWipe: 9, feat: 0 }, 6)
        // 얼굴이 제목과 글 사이에 오게 거울을 밀어 준다
        if (light && this.near) slow({ cover: 1.04, coverY: clamp(sy(n === 1 ? 462 : 424) - this.main.c.y * 1.04, -0.3, 0.3) }, 6)
        if (n === 2) slow({ halo: 1, core: this.near ? 0 : 1, hx: this.near ? this.main.c.x * COVER : 0, hy: this.near ? this.main.c.y * COVER : sy(500), hs: this.near ? Math.max(0.5, this.main.w * 1.75) : 0.62, skin: this.near ? 1 : 0, photo: 1, fill: 1, dock: 0, vid: this.near ? 1 : 0, feat: 0, scanOn: 0 }, 6)
        else slow({ halo: on, hx: (disc[0] - 280) / 560, hy: sy(disc[1]), hs: (disc[2] / 560) * (this.near ? 1.5 : 1), vid: this.near ? 1 : 0, skin: on, fill: 1, scanOn: 0, contour: 0.5, x: (disc[0] - 280) / 560, y: sy(disc[1] + 4), size: (disc[2] / 560) * 1.34 }, 7)
        break
      }
      case 'aim': slow({ coverY: 0, vGain: 0.95, vHeat: 0, vFall: 0.75, feat: 0, glow: light ? 0 : 0.35 }, 7); if (n === 2) slow({ vDot: 0, vGain: 0.85 }); break
      case 'scan': {
        const lift = t - 1.1, i = this.step
        slow({ vDot: lift > 0 ? 1 : 0, vFall: 0, vGlitch: 0, vGain: 1, cover: COVER, wood: n === 2 && i ? 1 : 0, feat: n === 1 && lift > 0.6 ? 1 : 0, halo: n === 2 && lift > 0.9 ? 0.55 : 0, hx: 0, hy: sy(H * 0.43), hs: 0.58, bloom: i ? 0.3 + i * 0.12 : 0.2, glow: light ? 0 : 0.5 }, 6)
        // 조각나는 대신 그 자리에서 떼어 내 가운데로 세운다
        if (this.shot) slow({ burst: n === 2 && lift > 0.9 && lift < 1.3 ? 0.55 : 0, body: lift > 0.2 ? 1 : 0, size: n === 3 ? 0.5 : 0.6, y: sy(n === 3 ? H * 0.44 : H * 0.45), yaw: i ? LOOK[i - 1][0] * (light ? 0.42 : 0.7) : Math.sin(t * 1.3) * 0.25, pitch: i ? LOOK[i - 1][1] * (light ? 0.35 : 0.6) : 0, scanOn: i ? 1 : 0 }, 3.6)
        // 사진에서 판으로 — 같은 그림이라 겹치지 않고 한 번에 바꾼다
        if (this.shot && lift > 0.2) { this.v.body = 1; this.v.vid = 0; this.goal.vid = 0; if (light || i === 0) this.v.skin = Math.max(this.v.skin, 1) }
        if (i === 6 && now - this.stepAt > 1.3) slow({ scanOn: 0, yaw: 0, pitch: 0 }, 6)
        break
      }
      case 'taste': case 'pay': {
        const pay = this.page === 'pay'
        slow({ ground: 1, skin: pay ? 0 : 1, body: pay ? 0 : 1, burst: pay && !light ? 1 : 0, feat: 0, size: 0.46, y: sy(170), yaw: Math.sin(t * 0.6) * (light ? 0.3 : 0.45), halo: n === 2 ? (pay ? 0.3 : 0.8) : 0, hy: sy(pay ? H * 0.36 : 176), hx: 0, hs: pay ? 0.7 : 0.44, dots: pay && n === 2 ? 0.6 : 0, wood: 1 }, 5)
        break
      }
      case 'turn': slow({ vGain: 0.95, vFall: 0.7, vHeat: 0, feat: 0.9, glow: light ? 0 : 0.5 }, 8); if (n === 2) slow({ vDot: 0, vGain: 0.8 }); break
      case 'final': {
        const end = t > this.look.finale / 1000 - 0.5
        if (light) slow({ ground: 1, skin: 0, body: 0, burst: 0 }, 20)
        else slow({ size: 0.6, y: sy(H * 0.375), yaw: end ? 0 : Math.sin(t * 1.5) * 0.62, body: 0, burst: end ? 1 : 0, halo: 1, hx: 0, hy: sy(H * 0.375), hs: 0.6, bloom: 1 + 0.1 * Math.exp(-(now - (this.slam?.at ?? 0)) * 6), dots: end ? 0.9 : 0, feat: 0, wood: 1, contour: 0 }, 6)
        break
      }
      case 'print': slow({ ground: 1, halo: n === 2 ? 0.7 : 0, hx: 0, hy: sy(H * 0.4), hs: 0.72, dots: n === 2 ? 0.35 : 0 }, 5); break
      default: {
        if (n === 2) slow({ skin: 1, photo: 1, fill: 1, size: 0.27, x: 0.26, y: sy(150), yaw: Math.sin(t * 0.8) * 0.5, halo: 1, hx: 0.26, hy: sy(150), hs: 0.3, dots: 0.25 }, 5)
        if (n === 3) slow({ halo: 1, hx: 160 / 560, hy: sy(150), hs: 112 / 560 }, 6)
      }
    }
  }

  frame = (ms: number) => {
    const dt = clamp(ms / 1000 - this.now, 0.001, 0.1); this.now = ms / 1000; this.time.value = this.now % 1000
    this.fps += (1 / dt - this.fps) * 0.05
    // 느린 기기는 해상도를 낮춘다(세 번까지)
    this.meter = this.fps < 36 && !document.hidden ? this.meter + dt : 0
    if (this.meter > 2.5 && this.slow < 3) { this.slow++; this.meter = 0; this.fps = 50; this.resize() }
    if (this.canvas.clientWidth !== this.w || this.canvas.clientHeight !== this.h) this.resize()
    this.direct()
    const v = this.v
    for (const k in v) { const key = k as Key; v[key] += (this.goal[key] - v[key]) * (1 - Math.exp(-dt * (this.rate[key] ?? 5))) }
    this.main.step(dt); this.levels()
    if (this.page === 'done' && !this.held) { this.spin += (ROLL_SPEED - this.spin) * (1 - Math.exp(-dt * ROLL_EASE)); this.off += this.spin * dt }
    this.apply()
    const r = this.renderer, { bg, ground } = this.look
    r.setClearColor(this.clear.setRGB(mix(bg[0], ground[0], v.ground), mix(bg[1], ground[1], v.ground), mix(bg[2], ground[2], v.ground)), 1)
    r.setRenderTarget(this.rt); r.render(this.scene, this.cam)
    this.quad.material = this.blur; const b = this.blur.uniforms
    const tw = this.blurA.width, th = this.blurA.height
    for (let i = 0; i < 2; i++) {
      b.uSrc.value = i ? this.blurA.texture : this.rt.texture; b.uCutoff.value = i ? 0 : 0.6; b.uStep.value.set((1 + i * 1.4) / tw, 0); r.setRenderTarget(this.blurB); r.render(this.full, this.flat)
      b.uSrc.value = this.blurB.texture; b.uCutoff.value = 0; b.uStep.value.set(0, (1 + i * 1.4) / th); r.setRenderTarget(this.blurA); r.render(this.full, this.flat)
    }
    const o = this.out.uniforms; o.uSplit.value = v.split; o.uFlash.value = clamp(v.flash); o.uGlow.value = v.glow; o.uShake.value = v.shake
    this.quad.material = this.out; r.setRenderTarget(null); r.render(this.full, this.flat)
  }

  private levelAt = 0
  /** 조명이 달라도 얼굴 밝기가 같게 */
  private levels() {
    if (this.now - this.levelAt < 0.4) return
    this.levelAt = this.now
    const on = this.pic.uPic.value
    // 얼굴 없이 벽만 비칠 때는 맞추지 않는다 — 민무늬 벽은 전체가 「가장 어두운 곳」이 되어 새까매진다
    if (on === this.videoTex) { this.cropVideo(); return }
    const src = (on === this.mirror ? this.mirror?.image : this.shotTex?.image) as HTMLCanvasElement | undefined
    if (!src) return
    const g = this.probe.getContext('2d', { willReadFrequently: true })!
    g.drawImage(src, 0, 0, 48, 64)
    const d = g.getImageData(0, 0, 48, 64).data, l: number[] = []
    for (let y = 12; y < 48; y++) for (let x = 10; x < 38; x++) { const i = (y * 48 + x) * 4; l.push((0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]) / 255) }
    l.sort((a, b) => a - b)
    const lo = l[(l.length * 0.04) | 0], hi = Math.max(lo + 0.2, l[(l.length * 0.95) | 0]), u = this.pic.uLevels.value
    u.x += (lo - 0.02 - u.x) * 0.5; u.y += (hi + 0.03 - u.y) * 0.5
  }

  private euler = new THREE.Matrix4()
  private apply() {
    const v = this.v, set = (m: THREE.Object3D, o: Record<string, number>) => { const u = ((m as THREE.Mesh).material as THREE.ShaderMaterial).uniforms; for (const k in o) u[k].value = o[k] }
    const h = this.head
    h.uW.value = this.main.w; h.uDock.value = v.dock; h.uSize.value = v.size; h.uCover.value = v.cover; h.uCoverY.value = v.coverY; h.uDeep.value = v.deep
    h.uRot.value.setFromMatrix4(this.euler.makeRotationFromEuler(new THREE.Euler(v.pitch, v.yaw, 0, 'XYZ'))); h.uPos.value.set(v.x, v.y, 0)
    // 거울 자리 — 화면 폭 × cover, 3:4
    const bw = v.cover, bh = (v.cover / KX_PHOTO_RATIO) * (this.w / this.h), cy = v.coverY * 2 * (this.w / this.h), back = this.back.material as THREE.ShaderMaterial
    back.uniforms.uRect.value.set(-bw, cy - bh, bw, cy + bh)
    const face = this.main; back.uniforms.uFocus.value.set(face.c.x + 0.5, 0.5 - face.c.y * KX_PHOTO_RATIO)
    back.uniforms.uCells.value.set(84, 112)
    set(this.back, { uAlpha: v.vid, uHeat: v.vHeat, uWipe: v.vWipe, uDot: v.vDot, uPix: v.vPix, uCut: v.vCut, uGlitch: v.vGlitch, uGain: v.vGain, uFall: v.vFall })
    this.back.visible = v.vid > 0.01
    const band = this.page === 'scan' && this.step ? [this.cuts[this.step], this.cuts[this.step - 1]] : [-3, 3]
    ;(this.skin.material as THREE.ShaderMaterial).uniforms.uBand.value.set(band[0], band[1])
    set(this.skin, { uAlpha: v.skin, uPhoto: v.photo, uHeat: v.heat, uContour: v.contour, uWood: v.wood, uFill: v.fill, uBurst: v.burst, uScan: v.scan, uScanOn: v.scanOn }); this.skin.visible = v.skin > 0.02
    ;(this.skin.material as THREE.ShaderMaterial).depthWrite = v.skin > 0.5
    set(this.dots, { uScatter: v.scatter, uPx: 1.55 * this.dpr * (this.w / 560), uPhoto: v.photo, uHeat: v.heat, uBody: this.look.n ? 0 : v.body, uDots: v.dots, uScan: v.scan, uScanOn: v.scanOn }); this.dots.visible = v.dots > 0.01 || (!this.look.n && v.body > 0.01)
    set(this.lines, { uDraw: v.draw * clamp(v.wire * 4), uDrawFeat: v.drawFeat * clamp(v.feat * 3), uAlpha: Math.max(v.wire, v.feat), uWide: (this.w / 560) * (this.look.n === 1 ? 2.5 : 1) }); this.lines.visible = v.wire > 0.02 || v.feat > 0.02
    ;(this.lines.material as THREE.ShaderMaterial).uniforms.uLine.value.set(1, 0.35, 0.68).multiplyScalar(clamp(v.wire / Math.max(0.01, v.wire, v.feat)))
    const px = this.dpr, k = this.w / 560, H = this.h
    this.plate.visible = this.look.n > 0 && v.body > 0.01 && this.shot !== null && (this.page === 'scan' || this.page === 'taste')
    set(this.plate, { uAlpha: v.body })
    // 부적은 위 · 아래 띠를, 목판은 액자 안만 남긴다
    const c = this.page !== 'scan' ? [0, 0, 560, 320] : this.look.n === 1 ? [0, 134, 560, H / k - 178] : this.look.n === 3 ? [88, 134, 472, H / k - 206] : [0, 0, 560, H / k]
    ;(this.plate.material as THREE.ShaderMaterial).uniforms.uClip.value.set(c[0] * k * px, (H - c[3] * k) * px, c[2] * k * px, (H - c[1] * k) * px)
    this.halo.visible = this.look.n > 0 && v.halo > 0.01
    if (this.halo.visible) { const u = (this.halo.material as THREE.ShaderMaterial).uniforms; u.uAt.value.set(v.hx, v.hy, v.hs, 0); u.uAspect.value = this.w / this.h; u.uAlpha.value = v.halo; u.uBloom.value = v.bloom; u.uCore.value = v.core }
    this.placePanels()
    const p = (this.paper.material as THREE.ShaderMaterial).uniforms, out = this.page === 'print' && this.stripAt ? (this.now - Math.max(this.at, this.stripAt)) / (this.rollMs / 1000) : 0
    this.paper.visible = this.page === 'print' && this.stripAt > 0
    p.uOut.value = Math.max(0, out) * p.uLen.value; p.uBase.value = -(this.h / 2 - 180) / this.w; p.uTop.value = (this.h / 2 - 250) / this.w
    this.roll.visible = this.page === 'done' && this.stripAt > 0 && !this.broken
    if (this.roll.visible) {
      const r = (this.roll.material as THREE.ShaderMaterial).uniforms, t = this.now - this.rollAt
      r.uOff.value = this.off; const [top, bottom] = this.room ?? [this.h * 0.24, this.h * 0.7], fit = Math.min(1, (bottom - top) / (506 * k)); r.uShow.value = fit * mix(0.55, 1, span(t, 0, 0.9))
      r.uRot.value.setFromMatrix4(this.euler.makeRotationFromEuler(new THREE.Euler(0.06 + Math.sin(t * 0.5) * 0.02, -0.2 + Math.sin(t * 0.37) * 0.05, 0.035, 'XYZ')))
      r.uPos.value.set(0.012, ((this.h - top - bottom) / 2 / this.w) * ((FAR + 0.72) / FAR), -0.72)
      const d = (this.under.material as THREE.ShaderMaterial).uniforms
      for (const k of ['uOff', 'uShow', 'uLen', 'uStrip']) d[k].value = r[k].value
      d.uRot.value.copy(r.uRot.value); d.uPos.value.copy(r.uPos.value); d.uPos.value.x += 0.045; d.uPos.value.y -= 0.032; d.uPos.value.z -= 0.05
    }
    this.under.visible = this.roll.visible && this.look.light
  }

  /** 부위 칸 — 얼굴의 그 자리에서 튀어나와 옆자리로 날아간다 */
  private placePanels() {
    if (this.look.n) { this.placeSlam(); return }
    const scan = this.page === 'scan', H = this.h, W = this.w
    this.panels.forEach((p, i) => {
      const u = p.mat.uniforms, view = this.crops[i], slot = this.slots[i]
      const s = scan && this.step > i ? this.now - (this.step === i + 1 ? this.stepAt : -9) : -1
      const leave = this.page === 'taste' ? 1 - span(this.now - this.at, 0, 0.35) : 0
      const on = view && slot ? (scan ? span(s, 0.15, 0.4) : leave) : 0
      p.mesh.visible = on > 0.01; p.box.on = on
      if (!p.mesh.visible) return
      const left = i % 2 === 0, k = this.w / 560, w = slot.w * k, h = slot.h * k
      const tx = left ? 18 * k : W - 18 * k - w, ty = H * (0.2 + 0.155 * Math.floor(i / 2) + (left ? 0 : 0.045))
      if (s >= 0 && s < 1.2) {
        const from = this.project(PART_AT[i]), g = span(s, 0.3, 0.85), arc = Math.sin(g * Math.PI) * 30
        const fw = w * mix(1.9, 1, g), fh = h * mix(1.9, 1, g)
        p.box.x = mix(clamp(from.x - fw / 2, 8, W - fw - 8), tx, g); p.box.y = mix(from.y - fh / 2, ty, g) - arc; p.box.w = fw; p.box.h = fh
      } else { p.box.x = tx; p.box.y = ty; p.box.w = w; p.box.h = h }
      const b = p.box; u.uRect.value.set((b.x / W) * 2 - 1, 1 - ((b.y + b.h) / H) * 2, ((b.x + b.w) / W) * 2 - 1, 1 - (b.y / H) * 2)
      u.uView.value.set(...(view as [number, number, number, number])); u.uCells.value.set(b.w, b.h)
      const age = s < 0 ? 9 : s; u.uPix.value = age < 1.3 ? Math.round(mix(5, 40, span(age, 0.5, 1.3))) : 0
      u.uAlpha.value = on; u.uHeat.value = i % 3 === 1 ? 0 : 1; u.uWipe.value = 9; u.uGain.value = 1; u.uGlitch.value = age < 0.5 ? 0.12 : 0
    })
  }

  /** 부적 · 목판의 마무리 — 지금 부르는 부위를 화면 폭 가득 찍는다 */
  private placeSlam() {
    this.panels.forEach((q) => { q.mesh.visible = false })
    const p = this.panels[0], s = this.slam, view = s && this.bands[s.band]
    p.mesh.visible = this.look.light && this.page === 'final' && Boolean(view)
    if (!p.mesh.visible || !view || !s) return
    const W = this.w, H = this.h, k = W / 560, u = p.mat.uniforms, top = 96 * k, h = 236 * k, zoom = 1
    // 띠 비율에 맞춰 오려 낸 자리를 넓힌다(사진은 3:4)
    const ratio = (W / h) / KX_PHOTO_RATIO; let w = Math.max(view[2], view[3] * ratio)
    w = Math.min(w * 0.94, 1) * zoom; const vh = w / ratio
    u.uRect.value.set(-1, 1 - ((top + h) / H) * 2, 1, 1 - (top / H) * 2)
    u.uView.value.set(view[0] + view[2] / 2 - w / 2, view[1] + view[3] / 2 - vh / 2, w, vh)
    u.uLines.value = h / vh / (6.6 * k); u.uAlpha.value = 1; u.uDot.value = 1; u.uCut.value = 1; u.uHole.value = 0; u.uFall.value = 0
    u.uFill.value.set(...(this.look.n === 3 ? this.look.pen : this.look.paper))
  }

  private a = new THREE.Vector3()
  private b = new THREE.Vector3()
  /** 얼굴 폭 = 1 좌표를 화면(px)으로 — 셰이더의 place() 와 같은 셈 */
  projectHead(h: THREE.Vector3) {
    const v = this.v, m = this.main
    this.a.set(m.c.x * v.cover + h.x * m.w * v.cover, m.c.y * v.cover + v.coverY + h.y * m.w * v.cover, h.z * v.deep * m.w * v.cover)
    this.b.copy(h).applyMatrix3(this.head.uRot.value).multiplyScalar(v.size); this.b.x += v.x; this.b.y += v.y
    const flat = 1 - this.a.z / FAR; this.a.x *= flat; this.a.y *= flat
    this.a.lerp(this.b, v.dock).project(this.cam)
    return { x: ((this.a.x + 1) / 2) * this.w, y: ((1 - this.a.y) / 2) * this.h }
  }
  /** 고개 돌리기 시범 — 이 손님의 정면 얼굴을 지금 시범 각도로 돌린 줄들(얼굴 폭 = 1, 가운데 0, 아래가 +) */
  guide(): { x: number; y: number }[][] {
    const c = Math.cos(this.v.gYaw), s = Math.sin(this.v.gYaw)
    return FEATURE_LINES.map((l) => l.map((i) => { this.ghost.head(i, this.t); return { x: this.t.x * c + this.t.z * s, y: -this.t.y } }))
  }
  private t = new THREE.Vector3()
  project(i: number) { return this.projectHead(this.main.head(i, this.t)) }

  dispose() {
    this.ended = true
    this.scene.traverse((o) => { const m = o as THREE.Mesh; m.geometry?.dispose(); (m.material as THREE.Material | undefined)?.dispose() })
    this.owned.forEach((o) => o.dispose()); this.videoTex?.dispose(); this.mirror?.dispose(); this.blank.dispose(); this.main.tex.dispose(); this.ghost.tex.dispose()
    this.rt.dispose(); this.blurA.dispose(); this.blurB.dispose(); this.blur.dispose(); this.out.dispose(); this.quad.geometry.dispose(); this.renderer.dispose()
  }
}
