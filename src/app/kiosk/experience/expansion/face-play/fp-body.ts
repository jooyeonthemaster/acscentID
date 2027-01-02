// 취조실 의자에 앉히는 손님 — 얼굴만 끼우면 남의 머리 · 어깨와 어긋나 가면처럼 보인다(2027-01-02 사용자). 머리카락 · 목 · 어깨 · 옷까지 손님 그대로 오려, 전등 빛만 새로 비춘다.
// 사람 오리기는 기기 안에서만(selfie_multiclass). 256 칸 마스크를 원본 밝기에 맞춰 다시 펴(가이드 필터) 머리카락 경계를 살린다.

import * as THREE from 'three'
import { LM, type Pt } from '@/lib/booth/programs/face-measure'
import type { ImageSegmenter } from '@mediapipe/tasks-vision'
import { getCachedAsset } from '../../kx-assets'
import type { FaceCut } from './fp-faces'

/** 오린 그림의 한 변(px) · 얼굴 폭의 몇 배를 담나 · 얼굴 가운데에서 아래로 얼마나 내려 담나(얼굴 폭) */
export const PLATE = 860, REACH = 4.8, DROP = 0.85
const M = 256
/** 자리는 모두 「그림 높이 = 1」, 거울처럼 뒤집힌 쪽 */
export interface Body { canvas: HTMLCanvasElement; /** 칸마다 [a, b, 사람 정도, 0] — 불투명도 = a·밝기 + b */ mask: Float32Array; /** 담은 네모의 가운데와 한 변 */ x: number; y: number; side: number; /** 얼굴 가운데와 폭 */ fx: number; fy: number; fw: number; /** 담은 네모 안에서 카메라에 실제로 찍힌 곳 [왼, 위, 오른, 아래] 0~1 */ seen: [number, number, number, number] }

const small = typeof document === 'undefined' ? null : document.createElement('canvas')
const sum = new Float64Array((M + 1) * (M + 1))
/** 둘레 r 칸 평균 */
function box(src: Float32Array, r: number, out: Float32Array) {
  const W = M + 1; for (let y = 0; y < M; y++) { let row = 0; for (let x = 0; x < M; x++) { row += src[y * M + x]; sum[(y + 1) * W + x + 1] = sum[y * W + x + 1] + row } }
  for (let y = 0; y < M; y++) { const a = Math.max(0, y - r), b = Math.min(M, y + r + 1); for (let x = 0; x < M; x++) { const c = Math.max(0, x - r), d = Math.min(M, x + r + 1); out[y * M + x] = (sum[b * W + d] - sum[a * W + d] - sum[b * W + c] + sum[a * W + c]) / ((b - a) * (d - c)) } }
  return out
}
const F = () => new Float32Array(M * M), tmp = Array.from({ length: 9 }, F)

/** 사람 오리는 엔진 — 그래픽으로 돌리면 한 장 12ms, CPU 로는 140ms 라 화면이 끊긴다. 그래픽이 안 되거나 느린 기기는 가벼운 모델(CPU 5ms)로.
 *  파일은 kx-vision 과 같은 것 · 같은 보관함. kx-vision 은 포토부스도 같이 쓰는 파일이라 고치지 않고 여기서 따로 켠다 */
type Cutter = { engine: ImageSegmenter; light: boolean }
const WASM = '/mediapipe/wasm', FULL = '/models/selfie_multiclass_256x256.tflite', LIGHT = '/models/selfie_segmenter.tflite'
async function open(path: string, delegate: 'GPU' | 'CPU') {
  const signal = new AbortController().signal, vision = await import('@mediapipe/tasks-vision'), name = (await vision.FilesetResolver.isSimdSupported()) ? 'vision_wasm_internal' : 'vision_wasm_nosimd_internal'
  const loader = await getCachedAsset(`${WASM}/${name}.js`, signal, 'now'), model = await getCachedAsset(path, signal, 'now'), binary = await getCachedAsset(`${WASM}/${name}.wasm`, signal, 'now')
  return vision.ImageSegmenter.createFromOptions({ wasmLoaderPath: URL.createObjectURL(loader), wasmBinaryPath: URL.createObjectURL(binary) }, { baseOptions: { modelAssetBuffer: new Uint8Array(await model.arrayBuffer()), delegate }, runningMode: 'IMAGE', outputCategoryMask: false, outputConfidenceMasks: true })
}
let cutter: Promise<Cutter> | null = null
export const loadCutter = () => (cutter ??= (async (): Promise<Cutter> => {
  try {
    const engine = await open(FULL, 'GPU'), c = document.createElement('canvas'); c.width = c.height = M; c.getContext('2d', { willReadFrequently: true })!.fillRect(0, 0, M, M); let ms = 999
    for (let i = 0; i < 6; i++) { const t = performance.now(), r = engine.segment(c); r.confidenceMasks?.[0]?.getAsFloat32Array(); r.close(); if (i > 1) ms = Math.min(ms, performance.now() - t) }
    if (ms < 40) return { engine, light: false }
    engine.close(); console.info('[face-play] 사람 오리기가 느려 가벼운 모델로', Math.round(ms))
  } catch (e) { console.warn('[face-play] 그래픽으로 사람 오리기를 못 켭니다:', e instanceof Error ? e.message : e) }
  return { engine: await open(LIGHT, 'CPU'), light: true }
})().catch((e) => { cutter = null; throw e }))

/** 그림(영상 한 장)에서 얼굴 둘레 상반신을 오린다. face 는 거울 좌표(높이 = 1) */
export async function bodyOf(src: CanvasImageSource, vw: number, vh: number, mirror: boolean, face: { x: number; y: number; w: number }, pad: { canvas: HTMLCanvasElement; x: number; y: number; side: number } | null, was: Body | null, into: HTMLCanvasElement): Promise<Body | null> {
  const { engine, light } = await loadCutter(), began = performance.now(), side = face.w * REACH, x = face.x, y = face.y + face.w * DROP, wide = vw / vh
  const draw = (c: HTMLCanvasElement, n: number, read: boolean) => {
    if (c.width !== n) { c.width = n; c.height = n } const g = c.getContext('2d', { willReadFrequently: read })!, k = n / side; g.fillStyle = '#777'; g.fillRect(0, 0, n, n)
    g.save(); if (mirror) { g.translate(n, 0); g.scale(-1, 1) } const left = mirror ? wide - (x + side / 2) : x - side / 2; g.drawImage(src, -left * k, -(y - side / 2) * k, wide * k, k); g.restore(); return g
  }
  const g = draw(small!, M, true), px = g.getImageData(0, 0, M, M).data
  const r = engine.segment(small!), bg = r.confidenceMasks?.[0]?.getAsFloat32Array(); if (!bg || bg.length !== M * M) { r.close(); return null }
  const [I, P, mi, mp, ii, ip, A, B, t] = tmp, same = was && Math.abs(was.side / side - 1) < 0.15 ? was.mask : null
  // 한 장마다 가장자리가 떨리지 않게 앞 장과 섞는다
  for (let i = 0; i < M * M; i++) { I[i] = (px[i * 4] * 0.3 + px[i * 4 + 1] * 0.59 + px[i * 4 + 2] * 0.11) / 255; const v = light ? bg[i] : 1 - bg[i]; P[i] = same ? v * 0.72 + same[i * 4 + 2] * 0.28 : v }
  r.close()
  const R = 4; box(I, R, mi); box(P, R, mp); for (let i = 0; i < M * M; i++) t[i] = I[i] * I[i]; box(t, R, ii); for (let i = 0; i < M * M; i++) t[i] = I[i] * P[i]; box(t, R, ip)
  for (let i = 0; i < M * M; i++) { const a = (ip[i] - mi[i] * mp[i]) / (ii[i] - mi[i] * mi[i] + 0.0012); A[i] = a; B[i] = mp[i] - a * mi[i] }
  const ma = box(A, R, mi), mb = box(B, R, mp), mask = new Float32Array(M * M * 4); for (let i = 0; i < M * M; i++) { mask[i * 4] = ma[i]; mask[i * 4 + 1] = mb[i]; mask[i * 4 + 2] = P[i] }
  const big = draw(into, PLATE, false)
  // 얼굴 쪽은 안경 반사를 걷어 낸 그림으로 덮는다(같은 장 · 같은 자리)
  if (pad) { const k = PLATE / side, s = pad.side * 0.7, n = pad.canvas.width; big.drawImage(pad.canvas, n * 0.15, n * 0.15, n * 0.7, n * 0.7, (pad.x - s / 2 - (x - side / 2)) * k, (pad.y - s / 2 - (y - side / 2)) * k, s * k, s * k) }
  if (process.env.NODE_ENV !== 'production') (window as unknown as { __bodyMs?: number }).__bodyMs = Math.round(performance.now() - began)
  const l = (x - side / 2), top = y - side / 2
  return { canvas: into, mask, x, y, side, fx: face.x, fy: face.y, fw: face.w, seen: [Math.max(0, -l / side), Math.max(0, -top / side), Math.min(1, (wide - l) / side), Math.min(1, (1 - top) / side)] }
}
export function keepBody(b: Body): Body { const c = document.createElement('canvas'); c.width = b.canvas.width; c.height = b.canvas.height; c.getContext('2d')!.drawImage(b.canvas, 0, 0); return { ...b, canvas: c } }

const V = /* glsl */ `uniform vec3 uPlace; varying vec2 vUv; varying vec2 vAt; void main(){ vUv = vec2(uv.x, 1.-uv.y); vAt = position.xy*uPlace.z+uPlace.xy; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`
const S = /* glsl */ `precision highp float; varying vec2 vUv, vAt;
uniform sampler2D uPic, uMask; uniform float uAlpha, uDim, uTime, uSwing, uLum, uRatio, uChin, uEyeY, uNoseY, uMouthY, uEyeX, uTable; uniform vec3 uLamp; uniform vec4 uSeen; uniform vec2 uLight, uFace; uniform float uUnit;
float lum(vec3 c){ return dot(c, vec3(.3,.59,.11)); }
float hash(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
float blob(vec2 q, vec2 c, vec2 r){ vec2 d = (q-c)/r; return exp(-dot(d,d)); }
void main(){
  /* 카메라가 가슴 위에서 잘려도 책상까지 이어지게 — 맨 아랫줄을 어둠 속으로 늘인다 */
  vec2 s = vec2(vUv.x, min(vUv.y, uSeen.w-.02)); vec3 rgb = texture2D(uPic, s).rgb; float l = lum(rgb); vec4 k = texture2D(uMask, s);
  float a = smoothstep(.42,.88, clamp(k.x*l+k.y, 0., 1.))*smoothstep(.12,.4,k.z);
  /* 카메라 밖으로 잘린 팔 · 가슴은 어둠 속으로 사라지게 */
  vec4 e = vec4(vUv.x-uSeen.x, vUv.y-uSeen.y, uSeen.z-vUv.x, uSeen.w-vUv.y)*uUnit; float cut = smoothstep(.0,.42,e.x)*smoothstep(.0,.42,e.z)*smoothstep(.0,.5,e.w);
  a *= smoothstep(.0,.06,min(min(e.x,e.z),e.y));
  a *= smoothstep(-.002,.003, vAt.y-uTable);
  if (a < .004) discard;
  /* q — 얼굴 가운데가 0, 얼굴 폭이 1, 위가 + */
  vec2 q = (vUv-uFace)*vec2(1.,-1.)*uUnit;
  /* 원래 방의 옆빛을 펴고 피부 밝기를 하나로 */
  float r = l*exp(clamp(-dot(uLight, vUv-uFace), -.5,.6))/max(.07,uLum); r = r < 1.1 ? r : 1.1+.22*(1.-exp(-(r-1.1)/.22));
  vec3 L = normalize(uLamp); float sx = -L.x*.1;
  /* 머리 — 둥근 모양에 위에서 떨어지는 빛 */
  vec2 d = vec2(q.x/.78, (q.y-.12)/1.08); float rr = min(.97,dot(d,d)); vec3 n = vec3(d*sqrt(rr/max(.0001,dot(d,d))), sqrt(1.-rr));
  float head = .16+1.0*pow(clamp((dot(n,L)+.28)/1.28,0.,1.),1.55);
  /* 눈두덩 · 코 밑 · 입술 밑에 지는 부드러운 그늘 */
  float eyes = max(blob(q, vec2(-uEyeX+sx,uEyeY+.03), vec2(.17,.085)), blob(q, vec2(uEyeX+sx,uEyeY+.03), vec2(.17,.085)));
  head *= (1.-.34*eyes)*(1.-.3*blob(q, vec2(sx,uNoseY-.1), vec2(.15,.06)))*(1.-.2*blob(q, vec2(sx,uMouthY-.11), vec2(.15,.045)));
  /* 몸 — 어깨 위는 밝고 아래로 갈수록 어둡다. 턱 밑 목에는 머리 그림자 */
  float jaw = uChin+1.15*q.x*q.x, low = smoothstep(.05,-.1, q.y-jaw), down = uChin-q.y;
  float body = (.1+.62*exp(-pow(max(0.,down-.25)/.72,2.)))*exp(-q.x*q.x/3.4);
  float neck = smoothstep(.62,.3,abs(q.x-sx*2.)+.12*down)*smoothstep(.95,.3,down); body *= 1.-.8*neck;
  /* 얼굴 옆으로 내려온 머리카락은 머리 빛에서 몸 빛으로 천천히 */
  float lit = mix(head, body, mix(smoothstep(.1,-.5,q.y-uChin*.6), low, smoothstep(.62,.4,abs(q.x))));
  float o = pow(clamp(r,0.,1.4),1.18)*lit;
  /* 위쪽 가장자리에 걸리는 전등 빛 — 정수리 · 어깨 */
  float up = texture2D(uMask, s-vec2(L.x*.012,.02)).z, rim = clamp(k.z-up,0.,1.); o += rim*(.2+.5*r)*.34*(q.y > uChin ? 1. : .6);
  /* 오린 가장자리에 묻은 원래 방의 빛을 죽인다 */
  o *= mix(.3,1.,smoothstep(.5,.97,k.z+rim*.5));
  o *= mix(.0,1.,cut);
  vec2 c = vec2(vAt.x, .5-vAt.y/uRatio); vec2 w = (c-vec2(.01,.2))*vec2(1.,uRatio); float ang = atan(w.x, w.y)-uSwing, cone = exp(-ang*ang*3.2);
  o *= .42+.62*cone;
  o = .97*(1.-exp(-pow(o*1.95,1.28))) + .012*cone;
  gl_FragColor = vec4(vec3(o)*uDim + (hash(gl_FragCoord.xy+fract(uTime)*77.)-.5)*.07, a*uAlpha);
}`
const u = <T,>(value: T) => ({ value })

/** 의자에 앉은 사람 한 장 — Board 가 방 그림 위에 얹는다 */
export class Seat {
  readonly mesh: THREE.Mesh
  readonly mat: THREE.ShaderMaterial
  private pic: THREE.CanvasTexture | null = null
  private mask = new THREE.DataTexture(new Float32Array(M * M * 4), M, M, THREE.RGBAFormat, THREE.FloatType)
  private at: { x: number; y: number; w: number } | null = null
  private atTime = 0
  constructor(private hole: readonly [number, number, number, number], private ratio: number, table: number, time: { value: number }, lamp: THREE.Vector3) {
    this.mask.minFilter = this.mask.magFilter = THREE.LinearFilter; this.mask.needsUpdate = true
    this.mat = new THREE.ShaderMaterial({ vertexShader: V, fragmentShader: S, transparent: true, depthTest: false, depthWrite: false, uniforms: { uPic: u(null), uMask: u(this.mask), uAlpha: u(1), uDim: u(1), uTime: time, uSwing: u(0), uLum: u(0.5), uRatio: u(ratio), uChin: u(-0.7), uEyeY: u(0.2), uEyeX: u(0.23), uNoseY: u(-0.05), uMouthY: u(-0.33), uLamp: u(lamp), uSeen: u(new THREE.Vector4(0, 0, 1, 1)), uLight: u(new THREE.Vector2()), uFace: u(new THREE.Vector2(0.5, 0.5)), uUnit: u(REACH), uTable: u((0.5 - table) * ratio), /* 그림 안에서의 자리와 크기 */ uPlace: u(new THREE.Vector3()) } })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.mat); this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  put(cut: FaceCut, again: boolean) {
    const b = cut.body; if (!b) return false
    if (!this.pic || this.pic.image !== b.canvas) { this.pic?.dispose(); this.pic = new THREE.CanvasTexture(b.canvas); this.pic.colorSpace = THREE.NoColorSpace; this.pic.flipY = false; this.pic.generateMipmaps = false; this.pic.minFilter = THREE.LinearFilter; this.mat.uniforms.uPic.value = this.pic }
    this.pic.needsUpdate = true; (this.mask.image.data as Float32Array).set(b.mask); this.mask.needsUpdate = true
    // 자리는 천천히 따라간다 — 얼굴에 못 박으면 고개를 움직일 때 몸이 흔들린다
    const now = performance.now(), dt = (now - this.atTime) / 1000, near = again && this.at && dt < 1; this.atTime = now
    const k = near ? 1 - Math.exp(-dt * 1.6) : 1, p = (this.at ??= { x: b.fx, y: b.fy, w: b.fw }); p.x += (b.fx - p.x) * k; p.y += (b.fy - p.y) * k; p.w += (b.fw - p.w) * k
    // 너무 벗어나면 바로 따라간다(몸을 확 옮김)
    const far = Math.hypot(b.fx - p.x, b.fy - p.y) / p.w; if (far > 0.45) { const j = 1 - 0.45 / far; p.x += (b.fx - p.x) * j; p.y += (b.fy - p.y) * j }
    const s = this.hole[2] / p.w, size = b.side * s; this.mesh.scale.set(size, size, 1); this.mesh.position.set(this.hole[0] - 0.5 + (b.x - p.x) * s, (0.5 - this.hole[1]) * this.ratio - (b.y - p.y) * s, 0); this.mat.uniforms.uPlace.value.set(this.mesh.position.x, this.mesh.position.y, size)
    const f = this.mat.uniforms, m = cut.marks, kk = near ? 0.25 : 1, lerp = (n: string, v: number) => { f[n].value += (v - f[n].value) * kk }
    const wide = Math.hypot(m[LM.cheekL].x - m[LM.cheekR].x, m[LM.cheekL].y - m[LM.cheekR].y) || 1, cy = (m[10].y + m[LM.chin].y) / 2, y = (p: Pt) => (cy - p.y) / wide
    lerp('uLum', cut.lum); lerp('uChin', y(m[LM.chin])); lerp('uEyeY', (y(m[33]) + y(m[263])) / 2); lerp('uNoseY', y(m[LM.noseTip])); lerp('uMouthY', y(m[14])); lerp('uEyeX', Math.abs(m[33].x - m[263].x) / 2 / wide * 0.72)
    const g = (b.side / b.fw) * wide * 0.85; f.uLight.value.lerp(new THREE.Vector2(cut.light[0] * g, cut.light[1] * g), kk)
    f.uSeen.value.set(...b.seen); f.uFace.value.set(0.5 + (b.fx - b.x) / b.side, 0.5 + (b.fy - b.y) / b.side); f.uUnit.value = b.side / b.fw; this.mesh.visible = true
    return true
  }
  dispose() { this.pic?.dispose(); this.mask.dispose(); this.mat.dispose(); this.mesh.geometry.dispose() }
}
