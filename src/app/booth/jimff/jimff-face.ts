'use client'

// 「JIMFFLEX」 레드카펫 사진의 얼굴 지키기(기기 안, 외부 호출 없음) — 2026-12-13 사용자 지시: 「얼굴이 원본과 달라지면 절대 안돼」
//   1. 찍은 사진과 AI 사진에서 얼굴을 찾는다. AI 사진은 전신이라 얼굴이 작아(높이 약 6%) 찾은 얼굴을 확대해 특징점을 다시 잡는다
//   2. 얼굴 특징값(SFace)으로 같은 사람끼리 짝짓는다(AI 가 자리를 바꿔 그려도)
//   3. 찍은 얼굴의 눈코입 세부를 AI 얼굴 자리에 다시 덮는다(빛 · 색은 AI 사진 — programs/family-faceblend.ts pasteFaceDetail).
//      고개 각도가 너무 다르면 눈이 겹쳐 보이므로 그 얼굴은 덮지 않고 검사만 한다. 덮어서 오히려 덜 닮으면 되돌린다
//   4. 한 사람이라도 같은 사람 점수가 모자라거나 얼굴 수가 다르면 ok=false — 부르는 쪽이 다시 만들고, 그래도 안 되면 찍은 사진 그대로 쓴다

import { faceLandmarks, faceLandmarksOnce, preloadFaceDetect } from '@/lib/booth/face-detect'
import { bestPairing, dot, embed, getSface, pasteFaceDetail } from '../programs/family-faceblend'
import { getSegmenter } from '@/lib/photobooth/segmentation'

type P = { x: number; y: number }

/**
 * 통과 점수(SFace 코사인, 덮은 뒤) — 2026-12-13 시험(가상 인물 4건 · 얼굴 10개): FLUX.3 0.91~0.99 · GPT 0.86~0.98 · Nano Banana 3 0.85~0.98.
 * 따로 잰 ArcFace 로는 FLUX.3 가 덮기 전 0.81 → 뒤 0.94(최저 0.89)
 */
export const FACE_OK = 0.8
/**
 * 덮기 전 최소 점수 — 덮은 뒤 점수만 보면 아예 다른 사람(0.2)도 눈코입 덕에 0.83 으로 통과해, 얼굴형 · 머리가 남인 사진이 나간다.
 * 같은 시험에서 FLUX.3 0.78 이상 · GPT 0.77 이상 · Nano Banana 3 0.76 이상 · Seedream(빠름) 0.61~0.82(모자라면 중간으로 다시 만든다)
 * 2026-12-25 0.7 → 0.75: 바꿔 붙인 남의 얼굴 · 다른 사진이 0.71 · 0.73 으로 통과했다. 진짜 손님 얼굴 296개(실제 60팀 · 가상 100장면)는 최저 0.79
 */
export const SAME_BEFORE = 0.75
/** 5점(눈 바깥 끝 · 코끝 · 입꼬리)을 맞춘 뒤 남는 어긋남 ÷ 얼굴 폭 — 이보다 크면 각도가 달라 덮지 않는다 */
export const MAX_MISFIT = 0.07
const KEY = [33, 263, 1, 61, 291]

export interface FaceCheck {
  ok: boolean
  image: HTMLCanvasElement
  why: string
  /** 다시 만들면 나아질 수 있는가 — 찍은 사진에 얼굴이 없거나 확인 모델이 없으면 다시 만들어도 같다 */
  again: boolean
  faces: { before: number; after: number; misfit: number; pasted: boolean; pix?: number; fake?: boolean }[]
  /** 걸린 시간(ms, 단계별) — 기록 · 시험용 */
  ms?: Record<string, number>
  /** 빠른 길로 통과(무거운 검사를 건너뜀) */
  fast?: boolean
  /** 빠른 길을 못 탄 까닭(옷만 바꾼 컷) — 현장 기록용(2026-12-23 「빠른 길 2/4컷」 원인 찾기) */
  slow?: string
}

/**
 * 옷만 바꾸는 합성(2026-12-22 715bc7bb)은 얼굴 · 배경을 거의 픽셀 그대로 둔다(2026-12-23 100번 시험: 배경 밝기 차 중앙값 1.0).
 * 그래서 같은 자리 얼굴 상자를 바로 견준다 — AI 사진에서 얼굴을 다시 찾는 길은 옆얼굴 · 팔에 가린 얼굴 · 풍선 뒤 얼굴을 놓쳐
 * 멀쩡한 컷 6개가 「손님이 빠짐」 · 「원본과 다른 얼굴」로 원본이 됐다(같은 시험, AI 채점은 모두 5점).
 * 얼굴 상자(10% 넓힘) 밝기를 40칸으로 줄여 정규 상관을 재고, 가로세로 ±6% 밀어 보며 가장 큰 값. 1 = 같다
 */
function samePixels(shot: HTMLCanvasElement, made: HTMLCanvasElement, f: P[]): number { return samePixelsAt(shot, made, f).score }
/** samePixels + 가장 잘 맞은 밀림(px) — 원본 얼굴을 그 자리에 덮을 때 쓴다 */
function samePixelsAt(shot: HTMLCanvasElement, made: HTMLCanvasElement, f: P[]): { score: number; dx: number; dy: number } {
  const xs = f.map((p) => p.x), ys = f.map((p) => p.y)
  const w = (Math.max(...xs) - Math.min(...xs)) * 1.1, h = (Math.max(...ys) - Math.min(...ys)) * 1.1
  const x0 = (Math.min(...xs) + Math.max(...xs)) / 2 - w / 2, y0 = (Math.min(...ys) + Math.max(...ys)) / 2 - h / 2
  if (w < 6 || h < 6) return { score: 0, dx: 0, dy: 0 }
  const N = 40
  const grab = (src: HTMLCanvasElement, dx: number, dy: number): Float32Array => {
    const c = document.createElement('canvas'); c.width = c.height = N
    const ctx = c.getContext('2d', { willReadFrequently: true })!
    ctx.drawImage(src, x0 + dx, y0 + dy, w, h, 0, 0, N, N)
    const d = ctx.getImageData(0, 0, N, N).data, out = new Float32Array(N * N)
    for (let i = 0; i < out.length; i++) out[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]
    return out
  }
  const ncc = (a: Float32Array, b: Float32Array): number => {
    let ma = 0, mb = 0
    for (let i = 0; i < a.length; i++) { ma += a[i]; mb += b[i] }
    ma /= a.length; mb /= b.length
    let ab = 0, aa = 0, bb = 0
    for (let i = 0; i < a.length; i++) { const u = a[i] - ma, v = b[i] - mb; ab += u * v; aa += u * u; bb += v * v }
    return aa > 1 && bb > 1 ? ab / Math.sqrt(aa * bb) : 0
  }
  const a = grab(shot, 0, 0)
  let best = { score: -1, dx: 0, dy: 0 }
  for (const dy of [-0.06, -0.03, 0, 0.03, 0.06]) for (const dx of [-0.06, -0.03, 0, 0.03, 0.06]) {
    const v = ncc(a, grab(made, dx * w, dy * h))
    if (v > best.score) best = { score: v, dx: dx * w, dy: dy * h }
  }
  return best
}
/** 이만큼 같으면 같은 사람(픽셀 그대로) — 2026-12-23 100번 시험으로 잼 */
export const PIX_SAME = 0.9

/** 사람 자리(배경이 아닌 칸) · 머리카락 자리 — 다중 클래스 사람 모델(0 배경 · 1 머리카락). 가로 320 으로 줄여서 */
async function personMap(src: HTMLCanvasElement): Promise<{ person: Uint8Array; hair: Uint8Array | null; w: number; h: number }> {
  const seg = await getSegmenter()
  const w = 320, h = Math.round(320 * src.height / src.width)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  c.getContext('2d')!.drawImage(src, 0, 0, w, h)
  await bgTurn()
  const r = seg.segment(c)
  try {
    const m = r.confidenceMasks!
    const mw = m[0].width, mh = m[0].height
    if (mw !== w || mh !== h) throw new Error(`사람 자리 크기 ${mw}x${mh}`)
    const bg = m[0].getAsFloat32Array(), person = new Uint8Array(w * h)
    for (let i = 0; i < person.length; i++) person[i] = (m.length === 1 ? bg[i] > 0.5 : bg[i] < 0.5) ? 1 : 0
    let hair: Uint8Array | null = null
    if (m.length > 1) { const hm = m[1].getAsFloat32Array(); hair = new Uint8Array(w * h); for (let i = 0; i < hair.length; i++) hair[i] = hm[i] > 0.5 ? 1 : 0 }
    return { person, hair, w, h }
  } finally { r.close?.() }
}

/**
 * 얼굴이 안 보이는 컷(뒤돈 손님 · 고개 숙인 손님) — 사람 자리로 확인한다(2026-12-23 100번 시험: 뒤돈 손님은 AI 를 아예 안 불러 원본이 됐다).
 *   사람: 찍은 사진의 사람 자리가 AI 사진에서도 사람이어야(손님을 지우지 않았다)
 *   머리: 찍은 사진의 머리카락 자리가 AI 사진에서도 머리카락이어야(머리 모양 · 사람을 바꾸지 않았다)
 *   배경: 두 사진 모두 사람이 아닌 자리의 밝기 차 중앙값이 작아야(새 장면을 그리지 않았다)
 */
export async function keepBody(shot: HTMLCanvasElement, made: HTMLCanvasElement): Promise<{ ok: boolean; why: string; cover: number; hair: number; bg: number; extra: number }> {
  const [a, b] = [await personMap(shot), await personMap(made)]
  const { w, h } = a
  const sm = document.createElement('canvas'); sm.width = w; sm.height = h
  const lum = (src: HTMLCanvasElement) => { const ctx = sm.getContext('2d', { willReadFrequently: true })!; ctx.drawImage(src, 0, 0, w, h); const d = ctx.getImageData(0, 0, w, h).data; const o = new Float32Array(w * h); for (let i = 0; i < o.length; i++) o[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; return o }
  const la = lum(shot), lb = lum(made)
  // 사람 둘레 넓히기(옷 모양이 바뀌는 만큼) — 배경 차는 그 바깥만
  const near = new Uint8Array(w * h), R = Math.round(w * 0.04)
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (a.person[y * w + x] || b.person[y * w + x]) {
    for (let yy = Math.max(0, y - R); yy <= Math.min(h - 1, y + R); yy += 2) for (let xx = Math.max(0, x - R); xx <= Math.min(w - 1, x + R); xx += 2) near[yy * w + xx] = 1
  }
  let pa = 0, both = 0, ha = 0, hb = 0, extra = 0
  const diffs: number[] = []
  for (let i = 0; i < w * h; i++) {
    if (a.person[i]) { pa++; if (b.person[i]) both++ }
    else if (b.person[i] && !near[i]) extra++
    if (a.hair?.[i]) { ha++; if (b.hair?.[i]) hb++ }
    if (!near[i]) diffs.push(Math.abs(la[i] - lb[i]))
  }
  diffs.sort((x, y) => x - y)
  const bg = diffs.length ? diffs[diffs.length >> 1] : 99
  const cover = pa ? both / pa : 0, hair = ha >= 30 ? hb / ha : 1
  const r = { cover: +cover.toFixed(3), hair: +hair.toFixed(3), bg: +bg.toFixed(1), extra: +(pa ? extra / pa : 0).toFixed(3) }
  const why = pa < w * h * 0.01 ? '찍은 사진에 사람이 없음' : cover < BODY_COVER ? `손님이 빠짐(몸 ${Math.round(cover * 100)}%)` : hair < BODY_HAIR ? `머리 모양이 바뀜(${Math.round(hair * 100)}%)` : bg > BODY_BG ? `배경이 바뀜(${bg.toFixed(0)})` : ''
  return { ok: !why, why, ...r }
}
/** keepBody 기준 — 2026-12-23 100번 시험으로 잼 */
export const BODY_COVER = 0.85
export const BODY_HAIR = 0.6
export const BODY_BG = 8
/** 빠른 길: 찍은 사람 자리 둘레 밖에 새로 생긴 사람 자리(찍은 사람 넓이 대비) — 이보다 크면 사람이 더해졌을 수 있어 원래 검사로 */
export /** 빠른 길(사람 자리 · 배경이 그대로면 손님 얼굴을 그 자리에서만 확인) — 2026-12-23 100번 시험 통과 100/100 · 망친 사진 실제 통과 0, 사용자 「빠른 길 이제 키자」로 켬 */
const FAST_PATH = true
const BODY_EXTRA = 0.15
/** 빠른 길 사람 자리 기준 — 2026-12-23 현장 손님 사진 8팀: 사람 자리 0.83 으로 빠른 길을 못 탔다. 얼굴은 같은 사람 점수로 따로 본다 */
const FAST_COVER = 0.8
/** 찍은 사진의 얼굴 · 특징값 — AI 를 기다리는 동안 미리 읽어 둔다 */
/** marks: null 이면 아직 안 셌다 — keepFaces 가 원래 검사로 갈 때만 센다(빠른 길은 쓰지 않는다, 2026-12-23) */
export interface ShotFaces { faces: P[][]; marks: Float32Array[] | null }

// ───── 뒤 작업 차례(2026-12-20 사용자: 「합성 중에 다음 손님이 올라오면 프로그램이 잘 작동하지 않는다」) ─────
// 내려보낸 팀의 얼굴 검사가 다음 팀 촬영과 같은 화면 스레드에서 돌아, 부스 PC 속도(CPU 4배 느리게)로 재 보니 다음 팀 촬영 22초 중 19초가 멈춰 있었다.
// 무대에서 찍는 동안(holdBackground(true))은 검사를 멈추고, 그 밖에는 얼굴 하나 · 조각 하나마다 화면에 차례를 넘긴다
let held = false, heldSince = 0, heldTotal = 0
const waiting: (() => void)[] = []
export function holdBackground(on: boolean): void {
  if (on === held) return
  held = on
  if (on) heldSince = performance.now()
  else { heldTotal += performance.now() - heldSince; waiting.splice(0).forEach((go) => go()) }
}
/** 지금까지 멈춰 있던 시간(ms) — 「다시 만들 시간」에서 뺀다 */
export const heldMs = (): number => heldTotal + (held ? performance.now() - heldSince : 0)
/** 화면에 한 번 차례를 넘기고, 무대에서 찍는 중이면 끝날 때까지 기다린다 */
export async function bgTurn(): Promise<void> {
  await new Promise<void>((r) => setTimeout(r, 0))
  while (held) await new Promise<void>((r) => waiting.push(r))
}

/** 촬영 중에 미리 — 첫 손님이 기다리지 않게 */
export function preloadFaceKeep(): void { preloadFaceDetect(); void getSface() }
/** 얼굴 찾기 · 사람 자리 엔진을 빈 그림으로 한 번 돌려 둔다(첫 손님이 엔진 만드는 몇 초를 기다리지 않게) */
export async function warmFaceKeep(): Promise<void> {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!; g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64)
  try { await faceLandmarks(c) } catch { /* 처음 찾을 때 다시 */ }
  try { (await getSegmenter()).segment(c).close?.() } catch { /* 처음 잴 때 다시 */ }
}

const faceW = (f: P[]) => Math.hypot(f[234].x - f[454].x, f[234].y - f[454].y)

function copy(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  c.getContext('2d', { willReadFrequently: true })!.drawImage(src, 0, 0)
  return c
}

/**
 * 얼굴 찾기(왼쪽부터) — 공용 얼굴 찾기(조각으로 나눠 본다)로 찾고, 얼굴마다 둘레를 확대해 특징점을 다시 잡는다(전신 사진은 얼굴이 작아 가끔 눌려 잡힌다).
 * 확대해서 새로 나타난 얼굴은 쓰지 않는다 — 포토월의 필름 릴 무늬가 얼굴로 잡혔다(2026-12-13 시험)
 */
/** 잘게 찾기(fine) 결과는 같은 캔버스면 한 번만 — 사주 · 관상 결과지(guestsIn)와 합성 검사(readShotFaces)가 같은 컷을 두 번 찾았다(2026-12-23) */
const fineDone = new WeakMap<HTMLCanvasElement, Promise<P[][]>>()
export async function findFaces(src: HTMLCanvasElement, expect = 0, fine = false): Promise<P[][]> {
  if (!fine) return findFacesNow(src, expect, false)
  let job = fineDone.get(src)
  if (!job) { job = findFacesNow(src, 0, true); fineDone.set(src, job); job.catch(() => fineDone.delete(src)) }
  return (await job).map((f) => [...f])
}

async function findFacesNow(src: HTMLCanvasElement, expect: number, fine: boolean): Promise<P[][]> {
  await bgTurn()
  let rough = await faceLandmarks(src)
  // 전신 레드카펫 사진은 얼굴이 작아(높이 5~7%) 공용 찾기가 놓친다(2026-12-20 실측: 1명 사진에서 0명) — 모자라면 잘게 나눠 다시 본다.
  // fine: 찍은 사진은 늘 잘게도 본다 — 가족 손님의 아이 얼굴을 놓치면 아이 얼굴은 검사 없이 지나간다(4차 점검 A-3). 뒤에 작게 지나가는 사람은 아래 0.4배 거르기로 빠진다
  const fromScan = new Set<P[]>()
  if (fine) { const more = await fineScan(src, rough); more.forEach((f) => fromScan.add(f)); rough = [...rough, ...more] }
  else if (rough.length < expect) { const more = (await fineScan(src, rough)).slice(0, expect - rough.length); more.forEach((f) => fromScan.add(f)); rough = [...rough, ...more] }
  // 잘게 찾기로만 나온 얼굴은 크게 다시 봐서 또 잡혀야 얼굴 — 백월의 「제천국제음악영화제」 붓글씨 · 바닥 종이 상자 · 손이 손님 얼굴만 하게(더 크게) 잡혀
  //   「손님이 빠짐」으로 멀쩡한 AI 컷이 원본이 됐다(2026-12-22 전신 시험 14건 중 5건). 공용 찾기로 나온 얼굴은 다시 못 잡아도 그대로 둔다
  const seen: P[][] = []
  for (const f of rough) {
    const near = await lookAgain(src, f)
    if (fromScan.has(f)) {
      if (!near) continue
      // 큰데(폭의 6.5% 넘게) 공용 찾기가 못 본 것은 여러 배율에서 다 또 잡혀야 — 공용 찾기는 이만한 얼굴을 늘 잡는다(2026-12-22 실측 84~142px 모두).
      //   백월 글씨(162px) · 종이 상자(105px)는 2.6배에서 다시 잡혀도 어느 배율에선 빠졌고, 멀리 선 진짜 얼굴(43px)은 다섯 배율 모두 잡혔다
      if (faceW(f) > src.width * 0.065 && !(await everyScale(src, f))) continue
    }
    seen.push(near ?? f)
  }
  const big = Math.max(0, ...seen.map(faceW))
  const out: P[][] = []
  for (const face of seen.filter((r) => faceW(r) >= big * 0.4)) {
    // 같은 얼굴이 두 번 잡혀 있었으면 하나만
    if (!out.some((o) => Math.hypot(o[1].x - face[1].x, o[1].y - face[1].y) < faceW(o) * 0.4)) out.push(face)
  }
  return out.sort((a, b) => a[1].x - b[1].x)
}

/** 얼굴 둘레를 크게 잘라(얼굴 폭의 2.6배, 눌려 잡혔으면 4.5배) 다시 찾는다 — 같은 자리 · 비슷한 크기로 또 잡히면 그 얼굴(더 정확한 점), 아니면 null */
async function lookAgain(src: HTMLCanvasElement, f: P[], scale = 2.6): Promise<P[] | null> {
  const xs = f.map((p) => p.x), ys = f.map((p) => p.y)
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
  // 눌려 잡힌 얼굴(높이가 폭보다 많이 작다)은 실제보다 작게 나온다 — 더 넓게 본다
  const squashed = Math.max(...ys) - Math.min(...ys) < (Math.max(...xs) - Math.min(...xs)) * 0.85
  const side = faceW(f) * (squashed ? Math.max(4.5, scale) : scale), k = side / 512
  const c = document.createElement('canvas'); c.width = c.height = 512
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 512, 512)
  ctx.drawImage(src, cx - side / 2, cy - side / 2, side, side, 0, 0, 512, 512)
  await bgTurn()
  // 512 조각을 한 번만 본다 — faceLandmarks 는 이 조각을 다시 열 조각으로 나눠 봐 얼굴마다 검출 10번이었다(2026-12-25 속도 연구: 결과 같고 빠름)
  return (await faceLandmarksOnce(c))
    .map((m) => m.map((p) => ({ x: cx - side / 2 + p.x * k, y: cy - side / 2 + p.y * k })))
    .filter((m) => Math.hypot(m[1].x - f[1].x, m[1].y - f[1].y) < faceW(f) * (squashed ? 1 : 0.4) && faceW(m) > faceW(f) * 0.6)
    .sort((a, b) => Math.hypot(a[1].x - f[1].x, a[1].y - f[1].y) - Math.hypot(b[1].x - f[1].x, b[1].y - f[1].y))[0] ?? null
}

/** 여러 배율(얼굴 폭의 1.6 ~ 6배로 잘라)에서 모두 다시 잡히나 */
async function everyScale(src: HTMLCanvasElement, f: P[]): Promise<boolean> {
  for (const z of [1.6, 2, 3.4, 4.5, 6]) if (!(await lookAgain(src, f, z))) return false
  return true
}

/**
 * 작은 얼굴 찾기 — 사진 위쪽 80%를 높이 12.4% 정사각 조각(반씩 겹침)으로 나눠 512px 로 키워 한 번씩 본다. 이미 찾은 얼굴과 겹치면 뺀다.
 * 큰 얼굴부터 돌려준다(포토월 무늬 같은 작은 헛것은 뒤로)
 * 2026-12-22: 예전엔 높이 20% 조각을 공용 찾기(faceLandmarks)로 봐서 조각마다 열 번(전체 + 62% 조각 아홉)씩, 한 장에 420번 검출했다 —
 *   그 안쪽 조각(20% × 62% = 12.4%)과 같은 배율로 한 번씩만 본다(110번쯤). 부스 PC 에서 AI 그림을 받은 뒤 확인이 2분 넘던 원인
 */
async function fineScan(src: HTMLCanvasElement, have: P[][]): Promise<P[][]> {
  const side = Math.round(src.height * 0.124), stepPx = Math.round(side / 2)
  const c = document.createElement('canvas'); c.width = c.height = 512
  const ctx = c.getContext('2d', { willReadFrequently: false })!
  ctx.imageSmoothingQuality = 'high'
  const k = side / 512, found: P[][] = []
  for (let y = 0; y <= src.height * 0.8 - side; y += stepPx) {
    for (let x = 0; x <= src.width - side / 2; x += stepPx) {
      await bgTurn()
      ctx.fillStyle = '#000'; ctx.fillRect(0, 0, 512, 512)
      ctx.drawImage(src, x, y, side, side, 0, 0, 512, 512)
      for (const m of await faceLandmarksOnce(c)) {
        if (!m.every((p) => p.x > 3 && p.x < 509 && p.y > 3 && p.y < 509)) continue
        const f = m.map((p) => ({ x: x + p.x * k, y: y + p.y * k }))
        if ([...have, ...found].some((o) => Math.hypot(o[1].x - f[1].x, o[1].y - f[1].y) < faceW(o) * 0.5)) continue
        found.push(f)
      }
    }
  }
  return found.sort((a, b) => faceW(b) - faceW(a))
}

/**
 * 얼굴 확대 참고 사진 — 찍은 사진(원본 해상도)에서 모든 얼굴이 들어가게 머리부터 턱 아래까지 잘라 긴 변 768px 로.
 * AI 에 보내는 사진은 폭 1024px 로 줄여서 3m 거리 전신 컷이면 얼굴이 몇십 px 뿐이다 — 이것을 함께 보내 얼굴을 지키게 한다(2026-12-20)
 */
export function faceCloseUp(shot: HTMLCanvasElement, faces: P[][]): string | null {
  if (!faces.length) return null
  const fw = Math.max(...faces.map(faceW))
  const xs = faces.flat().map((p) => p.x), ys = faces.flat().map((p) => p.y)
  let x0 = Math.min(...xs) - fw * 0.6, x1 = Math.max(...xs) + fw * 0.6
  let y0 = Math.min(...ys) - fw * 0.8, y1 = Math.max(...ys) + fw * 0.45
  // 너무 길쭉하지 않게(한 사람이면 거의 정사각)
  if (x1 - x0 < (y1 - y0) * 0.8) { const cx = (x0 + x1) / 2, h = (y1 - y0) * 0.4; x0 = cx - h; x1 = cx + h }
  x0 = Math.max(0, x0); y0 = Math.max(0, y0); x1 = Math.min(shot.width, x1); y1 = Math.min(shot.height, y1)
  const w = x1 - x0, h = y1 - y0
  if (w < 16 || h < 16) return null
  const k = 768 / Math.max(w, h)
  const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k)
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(shot, x0, y0, w, h, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.9)
}

/**
 * 무대 위 손님 얼굴만 — 전신 컷은 뒤로 지나가는 사람도 손님과 얼굴 크기가 비슷해, 다 세면 AI 가 행인을 지운 컷이 「얼굴 수가 다름(6 → 2)」으로
 * 모두 원본이 됐다(2026-12-20 전신 시험, 사용자 「전신으로 했을 때 잘 안 된다」).
 * 가장 큰 얼굴의 60% 넘는 얼굴 중 가장 큰 얼굴이 든 무리 — 나란히 선 사람 사이(얼굴 중심 간격)가 두 얼굴 폭 평균의 4배를 넘으면 무리를 끊는다
 */
export function pickGuests(faces: P[][]): P[][] {
  if (faces.length <= 1) return faces
  const big = Math.max(...faces.map(faceW))
  const near = faces.filter((f) => faceW(f) >= big * 0.6).sort((a, b) => a[1].x - b[1].x)
  const at = near.findIndex((f) => faceW(f) === big)
  let lo = at, hi = at
  const close = (a: P[], b: P[]) => Math.abs(a[1].x - b[1].x) <= ((faceW(a) + faceW(b)) / 2) * 4
  while (lo > 0 && close(near[lo - 1], near[lo])) lo--
  while (hi < near.length - 1 && close(near[hi], near[hi + 1])) hi++
  return near.slice(lo, hi + 1)
}

/** 닮음 변환으로 다섯 점을 맞춘 뒤 남는 평균 어긋남 ÷ 얼굴 폭 */
export function misfit(o: P[], g: P[]): number {
  const s = KEY.map((k) => o[k]), d = KEY.map((k) => g[k]), n = KEY.length
  const ms = { x: s.reduce((t, p) => t + p.x, 0) / n, y: s.reduce((t, p) => t + p.y, 0) / n }
  const md = { x: d.reduce((t, p) => t + p.x, 0) / n, y: d.reduce((t, p) => t + p.y, 0) / n }
  let re = 0, im = 0, ss = 0
  for (let i = 0; i < n; i++) {
    const ax = s[i].x - ms.x, ay = s[i].y - ms.y, bx = d[i].x - md.x, by = d[i].y - md.y
    re += ax * bx + ay * by; im += ax * by - ay * bx; ss += ax * ax + ay * ay
  }
  const a = re / ss, b = im / ss
  let sum = 0
  for (let i = 0; i < n; i++) {
    const ax = s[i].x - ms.x, ay = s[i].y - ms.y
    sum += Math.hypot(a * ax - b * ay - (d[i].x - md.x), b * ax + a * ay - (d[i].y - md.y))
  }
  return sum / n / faceW(g)
}

/**
 * AI 사진에만 있는 얼굴이 벽의 필름 릴 엠블럼인가 — 엠블럼은 늘 가운데 위(폭 45~60% · 높이 30~43%)이고 사람 얼굴보다 작거나 위에 있다.
 * 그 밖의 자리에 얼굴이 더 있으면 사람이 늘어난 것이다
 */
function isEmblem(f: P[], people: P[][], w: number, h: number): boolean {
  const x = f[1].x / w, y = f[1].y / h
  return x > 0.45 && x < 0.6 && y > 0.3 && y < 0.43 && people.every((p) => f[1].y < p[1].y)
}

/**
 * 잘게 찾기로 더 나온 얼굴이 정말 사람인가 — 전신 컷은 손님 얼굴이 작아(폭 100px 안팎) 512px 로 키워 보면 헛것이 잡힌다(2026-12-21 실패 원본 재시험):
 * 백월의 금빛 불꽃 무늬(손님 얼굴의 1.5배) · 손님이 든 엄지 · 손. 그래서 ① 크기가 손님 얼굴의 0.25~1.3배 ② 손님 몸 자리(턱 아래 · 어깨 폭 안)가 아님
 * (머리 위로 든 주먹도 몸 자리로 본다) ③ 눈 · 코 · 입 자리 색이 살색(YCbCr)인 칸이 35% 넘음 ④ 눈이 볼보다 어둡다(0.9배 아래) — 넷 다일 때만 「배경에 남은 사람」으로 본다
 */
function strayPerson(made: HTMLCanvasElement, f: P[], people: P[][], big: number): boolean {
  const w = faceW(f)
  if (w < big * 0.25 || w > big * 1.3) return false
  for (const p of people) {
    const pw = faceW(p)
    // 손님 팔이 닿는 폭 안에서 얼굴 높이가 아닌 것 — 아래는 몸 · 든 손, 위는 머리 위로 든 주먹(2026-12-22 점프 컷)
    if (Math.abs(f[1].x - p[1].x) < pw * 2.6 && Math.abs(f[1].y - p[1].y) > pw * 0.8) return false
  }
  return skinShare(made, f) >= 0.35 && eyeDark(made, f) < 0.9
}

/**
 * 헛것 얼굴 빼기 — 전신 컷을 잘게 보면 비계 파이프 · 검은 패딩 주름 · 무릎이 손님 얼굴만 한 크기로 잡힌다(2026-12-21 실패 원본 B · D 재시험:
 * 살색 0%, 폭 손님의 0.9~1.1배). 그것이 「손님이 빠짐」 · 「원본과 다른 얼굴」로 세어져 멀쩡한 AI 컷이 원본으로 돌아갔다.
 * 눈 · 코 · 입 자리 살색이 35% 안 되는 얼굴을 뺀다(몸 자리 규칙은 쓰지 않는다 — 어른 앞에 선 아이 얼굴이 빠진다).
 * 조명 때문에 살색이 하나도 안 잡히면(남는 얼굴 0) 빼지 않고 그대로 — 얼굴을 못 찾아 검사 없이 지나가는 일은 없게
 */
function realFaces(src: HTMLCanvasElement, faces: P[][]): P[][] {
  const skin = faces.filter((f) => skinShare(src, f) >= 0.35)
  return skin.length ? skin : faces
}

/** 눈/볼 밝기가 이 이상이면 사람 얼굴이 아니다(진짜 얼굴은 0.79 아래 — 2026-12-25 손님 얼굴 299개, 백월 무늬 1.42~1.45 · 겹친 볼 1.51) */
const FAKE_EYE = 0.9

/**
 * 찍은 사진의 손님 얼굴 — 살색 · 눈 거르기를 한 뒤 손님 무리를 고른다.
 * 2026-12-25: 백월 오른쪽(x≈1100 · y≈580)의 무늬가 손님 얼굴보다 크게(폭 165px) 잡혀, 손님 무리 고르기(가장 큰 얼굴의 0.6배 이상)가
 *   그 무늬만 고르고 진짜 손님(폭 90px 안팎)을 뺐다 — 그 컷은 손님 얼굴 확인 없이 지나갔다(12/23 · 12/24 실제 손님 3팀). 눈 거르기를 고르기 전에 한다
 */
export function guestFaces(src: HTMLCanvasElement, faces: P[][]): P[][] {
  const skin = realFaces(src, faces)
  const eyes = skin.filter((f) => eyeDark(src, f) < FAKE_EYE)
  return pickGuests(eyes.length ? eyes : skin)
}

/**
 * 눈(홍채 468 · 473) 밝기 ÷ 볼(50 · 280) 밝기 — 사람 눈은 볼보다 어둡다(2026-12-22 실측: 진짜 행인 0.48~0.70, 백월 「&」 글자 1.03).
 * 「배경에 남은 사람」을 셀 때만 쓴다. 특징점이 468 개뿐이면 눈꼬리(33 · 263)로
 */
export function eyeDark(made: HTMLCanvasElement, f: P[]): number {
  const ctx = made.getContext('2d', { willReadFrequently: true })!
  const lum = (p: P) => {
    const d = ctx.getImageData(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3).data
    let t = 0
    for (let i = 0; i < d.length; i += 4) t += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
    return t / (d.length / 4)
  }
  const eye = (lum(f[468] ?? f[33]) + lum(f[473] ?? f[263])) / 2, cheek = (lum(f[50]) + lum(f[280])) / 2
  return eye / Math.max(1, cheek)
}

/** 눈꼬리 · 코 · 입꼬리로 두른 상자 안 살색 칸 비율(YCbCr 살색 범위, 따뜻한 조명까지 Cr 180) */
function skinShare(made: HTMLCanvasElement, f: P[]): number {
  const pts = KEY.map((i) => f[i])
  const x0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x)))), x1 = Math.min(made.width, Math.ceil(Math.max(...pts.map((p) => p.x))))
  const y0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y)))), y1 = Math.min(made.height, Math.ceil(Math.max(...pts.map((p) => p.y))))
  if (x1 - x0 < 3 || y1 - y0 < 3) return 0
  const d = made.getContext('2d', { willReadFrequently: true })!.getImageData(x0, y0, x1 - x0, y1 - y0).data
  let skin = 0, all = 0
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2]
    const cb = 128 - 0.1687 * r - 0.3313 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.4187 * g - 0.0813 * b
    all++
    if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 180) skin++
  }
  return all ? skin / all : 0
}

/** withMarks=false: 얼굴 자리만 — 얼굴 특징값은 원래 검사로 갈 때 keepFaces 가 센다(느린 부스 PC 에서 4명 × 4컷이면 몇 초) */
export async function readShotFaces(shot: HTMLCanvasElement, withMarks = true): Promise<ShotFaces | null> {
  const model = await getSface()
  if (!model) return null
  const faces = guestFaces(shot, await findFaces(shot, 0, true))
  return { faces, marks: withMarks ? await shotMarks(shot, faces) : null }
}
async function shotMarks(shot: HTMLCanvasElement, faces: P[][]): Promise<Float32Array[]> {
  const model = await getSface()
  if (!model) throw new Error('얼굴 확인 모델 없음')
  const marks: Float32Array[] = []
  for (const f of faces) { await bgTurn(); marks.push(await embed(model.ort, model.session, shot, f)) }
  return marks
}

/** 찍은 사진(shot)의 얼굴을 AI 사진(made)에 지킨다. 검사를 못 하면(모델을 못 받음 · 오류) ok=false — 확인 못 한 얼굴은 내보내지 않는다 */
/** want: 터치에서 고른 인원(0 = 모름) — AI 사진의 손님 얼굴이 이보다 적으면(찍은 사진에서 찾은 수까지만 따진다) 손님을 지운 것으로 본다(5차 점검 A-10) */
/** outfit: 옷만 바꾼 컷(레드카펫) — 같은 자리 얼굴은 픽셀로 견주고, 얼굴이 안 보이는 컷은 사람 자리로 확인한다(사주 · 관상 초상은 새로 그린 그림이라 쓰지 않는다) */
export async function keepFaces(shot: HTMLCanvasElement, made: HTMLCanvasElement, read: Promise<ShotFaces | null> = readShotFaces(shot), want = 0, outfit = false): Promise<FaceCheck> {
  const ms: Record<string, number> = {}
  let tick = performance.now()
  const lap = (k: string) => { const n = performance.now(); ms[k] = Math.round(n - tick); tick = n }
  let slow = ''
  const no = (why: string, again: boolean): FaceCheck => ({ ok: false, image: made, why, again, faces: [], ms, slow })
  try {
    const [model, orig] = await Promise.all([getSface(), read])
    if (!model || !orig) return no('얼굴 확인 모델을 불러오지 못함', false)
    const fo = orig.faces
    if (!fo.length) {
      if (!outfit) return no('찍은 사진에서 얼굴을 못 찾음', false)
      slow = '얼굴 없는 컷(몸만 확인)'
      const body = await keepBody(shot, made)
      lap('body')
      console.log('[jimff-face] 얼굴 없는 컷 — 사람 자리', body.ok ? '통과' : body.why, `몸 ${body.cover} · 머리 ${body.hair} · 배경 ${body.bg} · 바깥 ${body.extra}`)
      return body.ok ? { ok: true, image: made, why: '', again: true, faces: [], ms, slow } : no(body.why, body.why !== '찍은 사진에 사람이 없음')
    }
    // 같은 자리 얼굴이 픽셀 그대로인 손님 — AI 사진에서 다시 못 찾아도 그 자리 얼굴로 짝짓는다
    tick = performance.now()
    const at = outfit ? fo.map((f) => samePixelsAt(shot, made, f)) : fo.map(() => ({ score: 0, dx: 0, dy: 0 }))
    const pix = at.map((a) => a.score)
    lap('pix')
    // 옷만 바꾼 컷: 눈이 볼보다 어둡지 않은 「얼굴」은 손님이 아니다 — 두 사람이 겹친 볼 · 머리카락이 얼굴로 잡혔다(t062: 눈/볼 1.51, 진짜 얼굴 0.15~0.34)
    const notFace = (f: P[]) => outfit && eyeDark(shot, f) >= FAKE_EYE
    // 빠른 길(2026-12-23 사용자 「여럿일 때 더 빠르게」 · 2026-12-25 「가운데 길」로 넓힘) — 사람 자리 · 배경이 그대로면 손님 얼굴마다 **그 자리**에서만
    //   다시 찾아 같은 사람인지(SFace) 확인하고 덮는다. AI 사진 전체 얼굴 찾기 · 배경 사람 찾기(컷마다 3~20초)를 건너뛴다.
    //   예전 빠른 길은 얼굴 픽셀이 0.85 넘어야 탔는데, 현장(12/24) 절반이 0.85 아래로 원래 검사에 가서 거의 다 통과했다(컷당 9.7초 · 겹치면 1분).
    //   픽셀만 보면 바꿔 붙인 남의 얼굴도 0.85~0.9 가 나와(시험) 이제 픽셀과 상관없이 모든 손님 얼굴을 같은 사람 점수로 본다.
    //   머리 모양은 얼굴로 확인하므로 보지 않는다(원래 검사도 안 본다). 그 자리에서 얼굴을 못 찾거나 덮은 뒤 점수가 모자라면 원래 검사로,
    //   그 자리 얼굴이 남이면 바로 다시 만든다 — 시험(design-review/jimff-two-review/speed-1224): 실제 60팀 · 가상 100장면 모두 통과, 망친 사진은 지금과 같거나 더 막음
    const real = fo.map((f, o) => ({ o, fake: notFace(f) })).filter((x) => !x.fake)
    const pixNote = `얼굴 픽셀 ${fo.map((f, o) => (notFace(f) ? '가짜' : pix[o].toFixed(2))).join(' ')}`
    if (outfit && FAST_PATH) slow = !real.length ? `진짜 얼굴 없음(${pixNote})` : ''
    if (FAST_PATH && outfit && real.length) {
      const body = await keepBody(shot, made)
      lap('body')
      const bodyOk = body.why !== '찍은 사진에 사람이 없음' && body.cover >= FAST_COVER && body.bg <= BODY_BG && body.extra <= BODY_EXTRA
      if (bodyOk) {
        let image = copy(made), missed = ''
        const faces: FaceCheck['faces'] = []
        for (const [o, f] of fo.entries()) {
          if (notFace(f)) continue
          await bgTurn()
          // 그 자리(가장 잘 맞은 밀림)에서 다시 찾는다
          const g = await lookAgain(made, f.map((p) => ({ x: p.x + at[o].dx, y: p.y + at[o].dy })))
          if (!g) { missed = `${o + 1}번 얼굴을 그 자리에서 못 찾음`; break }
          const mark = orig.marks?.[o] ?? await embed(model.ort, model.session, shot, f)
          const before = dot(mark, await embed(model.ort, model.session, made, g))
          if (before < SAME_BEFORE) return no(`원본과 다른 얼굴(그 자리 ${before.toFixed(2)})`, true)
          // 찍은 얼굴의 눈코입을 덮는다 — 더 닮을 때만
          let after = before, pasted = false
          const off = misfit(f, g)
          if (off <= MAX_MISFIT) {
            const next = copy(image)
            if (pasteFaceDetail(next.getContext('2d', { willReadFrequently: true })!, made, shot, f, g, 1)) {
              const score = dot(mark, await embed(model.ort, model.session, next, g))
              if (score > before) { image = next; after = score; pasted = true }
            }
          }
          if (after < FACE_OK) { missed = `${o + 1}번 덮은 뒤 ${after.toFixed(2)}`; break }
          faces.push({ before, after, misfit: off, pasted, pix: pix[o] })
        }
        lap('paste')
        if (!missed) {
          console.log('[jimff-face] 빠른 길 통과', `몸 ${body.cover} · 머리 ${body.hair} · 배경 ${body.bg} · 바깥 ${body.extra}`)
          return { ok: true, image, why: '', again: true, faces, ms, fast: true }
        }
        slow = `빠른 길 못 감(${missed} · ${pixNote})`
        console.log('[jimff-face] 빠른 길 못 감 — 원래 검사', missed)
      } else {
        slow = `몸 확인 ${body.cover < FAST_COVER ? `손님이 빠짐(몸 ${Math.round(body.cover * 100)}%)` : body.why && !body.why.startsWith('머리') ? body.why : '바깥이 넓음'}(몸 ${body.cover} · 머리 ${body.hair} · 배경 ${body.bg} · 바깥 ${body.extra})`
        console.log('[jimff-face] 빠른 길 못 감 — 원래 검사', slow)
      }
    }
    const eo = orig.marks ?? await shotMarks(shot, fo)
    lap('marks')
    const fg = realFaces(made, await findFaces(made, fo.length))
    lap('find')
    if (fg.length > fo.length + 2) return no(`얼굴 수가 다름(${fo.length} → ${fg.length})`, true)
    const fixed = new Map<number, number>()
    for (const [o, f] of fo.entries()) {
      if (pix[o] < PIX_SAME) continue
      // 그 자리에서 AI 사진이 잡은 얼굴(조금 어긋나 잡혀도)은 찍은 사진의 점으로 바꾼다 — 따로 두면 한 사람이 둘로 세어진다(t057)
      const near = fg.map((x, k) => ({ k, d: Math.hypot(x[1].x - f[1].x, x[1].y - f[1].y) })).filter((x) => x.d < faceW(f) * 0.8 && ![...fixed.values()].includes(x.k)).sort((a, b) => a.d - b.d)
      let g: number
      if (near.length) { g = near[0].k; fg[g] = f } else { fg.push(f); g = fg.length - 1 }
      fixed.set(o, g)
    }
    if (outfit) console.log('[jimff-face] 같은 자리 얼굴', pix.map((v) => v.toFixed(2)).join(' '))
    // 찍은 사진에도 같은 자리에 그대로 있는 것(배경 상자 글씨 · 벽 무늬)은 AI 가 그린 사람이 아니다 — 옷만 바꾼 컷에서만(t057: 「VENDING MACHINE」 상자)
    if (outfit) {
      const held = new Set(fixed.values())
      for (let k = fg.length - 1; k >= 0; k--) {
        if (held.has(k) || fo.some((f) => Math.hypot(f[1].x - fg[k][1].x, f[1].y - fg[k][1].y) < faceW(f) * 0.8)) continue
        if (samePixels(shot, made, fg[k]) >= PIX_SAME) {
          fg.splice(k, 1)
          for (const [o, g] of fixed) if (g > k) fixed.set(o, g - 1)
        }
      }
    }
    if (!fg.length) return no(`얼굴 수가 다름(${fo.length} → 0)`, true)
    const eg: Float32Array[] = []
    lap('match0')
    for (const f of fg) { await bgTurn(); eg.push(await embed(model.ort, model.session, made, f)) }
    const sim = eo.map((a) => eg.map((b) => dot(a, b)))
    const sim0 = sim.map((r) => [...r])
    // 픽셀 그대로인 얼굴은 그 자리 짝을 꼭 고르게
    for (const [o, g] of fixed) { for (let k = 0; k < fg.length; k++) sim[o][k] = k === g ? 2 : Math.min(sim[o][k], -1); for (let q = 0; q < fo.length; q++) if (q !== o) sim[q][g] = -1 }
    /** 찍은 얼굴 o ↔ AI 얼굴 g 짝 */
    let pairs: { o: number; g: number }[]
    if (fg.length <= fo.length) {
      // AI 얼굴이 같거나 적다 — AI 얼굴마다 찍은 얼굴 중 누구인지. 남는 찍은 얼굴은 AI 가 지운 사람(뒤로 지나가던 사람이면 맞게 지운 것)
      const pickT = bestPairing(fg.map((_, g) => fo.map((__, o) => sim[o][g])))
      pairs = pickT.map((o, g) => ({ o, g }))
      // 짝이 안 맞는(남인) AI 얼굴이 벽 엠블럼이면 사람에서 뺀다
      pairs = pairs.filter((p) => sim[p.o][p.g] >= SAME_BEFORE || !isEmblem(fg[p.g], pairs.filter((q) => q !== p).map((q) => fg[q.g]), made.width, made.height))
    } else {
      // AI 얼굴이 더 많다 — 찍은 얼굴마다 짝, 남는 AI 얼굴은 벽 엠블럼이어야 한다
      const pick = bestPairing(sim)
      pairs = pick.map((g, o) => ({ o, g }))
      const people = pairs.map((p) => fg[p.g])
      // 남는 얼굴 중 손님이 든 손 · 리모컨(2026-12-21 D0: 살색 손이 얼굴로 잡힘)은 「배경에 남은 사람」과 같은 기준(크기 · 몸 자리 · 살색)으로 거른다
      const bigP = Math.max(...people.map(faceW))
      //   고른 인원까지는 봐준다 — 찍은 사진 가장자리에 얼굴이 잘려 못 찾은 일행을 AI 가 화면 안으로 들인다(2026-12-22 전신 시험: 4명 고름 · 찍은 3 → AI 4)
      const more = fg.filter((f, g) => !pick.includes(g) && !isEmblem(f, people, made.width, made.height) && strayPerson(made, f, people, bigP)).length
      if (more > Math.max(0, want - fo.length)) return no(`얼굴 수가 다름(${fo.length} → ${fg.length})`, true)
    }
    if (!pairs.length) return no('AI 사진에 손님 얼굴이 없음', true)
    // 빠진 사람 — 가장 큰 얼굴의 90% 이상(무대 맨 앞 손님 크기)이 빠졌으면 손님을 지운 것. 그보다 작은 얼굴(뒤로 지나가던 사람)은 지워도 된다
    //   2026-12-20 전신 시험: 행인 얼굴이 손님의 0.82배 · 바로 옆이라 찍은 사진만으로는 손님과 못 가른다 — AI 가 지운 것을 보고 가른다
    const bigO = Math.max(...fo.map(faceW))
    const lost = fo.filter((f, o) => !pairs.some((p) => p.o === o) && faceW(f) >= bigO * 0.9 && !notFace(f)).length
    if (lost) return no(`손님이 빠짐(${lost}명)`, true)
    // 고른 인원보다 적다 — 아이 · 한 발 뒤 일행처럼 작은 얼굴을 지운 것(90% 규칙은 행인을 놓아주느라 이들도 놓아준다)
    const need = Math.min(want, fo.filter((f) => !notFace(f)).length)
    if (need && pairs.length < need) return no(`손님이 빠짐(고른 ${want}명 · 찍은 ${fo.length} → AI ${pairs.length})`, true)
    const people = pairs.map((p) => fg[p.g])
    // 배경에 사람이 남았나 — 뒤에 지나가던 사람을 AI 가 정장 하객으로 바꿔 남겼다(4차 점검 A-1, 가로 컷). 손님 얼굴의 8% 넘는 작은 얼굴까지 본다
    const big = Math.max(...people.map(faceW))
    //   잘게 찾아 나온 것은 여러 배율에서 다 또 잡혀야 사람 — 새 배경의 금빛 장식 · 백월의 「&」 글자가 걸렸다(2026-12-22 전신 시험)
    lap('embed')
    const strays: P[][] = []
    for (const f of await fineScan(made, fg)) {
      if (faceW(f) >= Math.max(10, big * 0.08) && !isEmblem(f, people, made.width, made.height) && strayPerson(made, f, people, big) && !(outfit && samePixels(shot, made, f) >= PIX_SAME) && (await everyScale(made, f))) strays.push(f)
    }
    if (strays.length > Math.max(0, want - Math.max(fo.length, fg.length))) return no(`배경에 사람이 남음(${strays.length}명)`, true)
    lap('strays')
    let image = copy(made)
    const faces: FaceCheck['faces'] = []
    for (const { o: i, g: j } of pairs) {
      const g = fg[j], before = sim0[i][j], off = misfit(fo[i], g)
      let after = before, pasted = false
      if (off <= MAX_MISFIT) {
        await bgTurn()
        const next = copy(image)
        if (pasteFaceDetail(next.getContext('2d', { willReadFrequently: true })!, made, shot, fo[i], g, 1)) {
          const score = dot(eo[i], await embed(model.ort, model.session, next, g))
          if (score > before) { image = next; after = score; pasted = true }
        }
      }
      faces.push({ before, after, misfit: off, pasted, pix: pix[i], fake: notFace(fo[i]) })
    }
    lap('paste')
    // 손님 얼굴이 아닌 것(눈/볼 0.9 이상)은 남과 짝지어져도 세지 않는다(t062 다시 검사: 겹친 볼이 「다른 얼굴」 0.45)
    const bad = faces.filter((f) => !f.fake && (f.pix ?? 0) < PIX_SAME && (f.before < SAME_BEFORE || f.after < FACE_OK)).length
    return { ok: !bad, image, why: bad ? `원본과 다른 얼굴 ${bad}명` : '', again: true, faces, ms, slow }
  } catch (cause) {
    console.warn('[jimff-face] 얼굴 확인 실패:', cause)
    return no('얼굴 확인 중 오류', false)
  }
}
