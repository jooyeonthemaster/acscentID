'use client'

// 「JIMFFLEX」 레드카펫 사진의 얼굴 지키기(기기 안, 외부 호출 없음) — 2026-12-13 사용자 지시: 「얼굴이 원본과 달라지면 절대 안돼」
//   1. 찍은 사진과 AI 사진에서 얼굴을 찾는다. AI 사진은 전신이라 얼굴이 작아(높이 약 6%) 찾은 얼굴을 확대해 특징점을 다시 잡는다
//   2. 얼굴 특징값(SFace)으로 같은 사람끼리 짝짓는다(AI 가 자리를 바꿔 그려도)
//   3. 찍은 얼굴의 눈코입 세부를 AI 얼굴 자리에 다시 덮는다(빛 · 색은 AI 사진 — programs/family-faceblend.ts pasteFaceDetail).
//      고개 각도가 너무 다르면 눈이 겹쳐 보이므로 그 얼굴은 덮지 않고 검사만 한다. 덮어서 오히려 덜 닮으면 되돌린다
//   4. 한 사람이라도 같은 사람 점수가 모자라거나 얼굴 수가 다르면 ok=false — 부르는 쪽이 다시 만들고, 그래도 안 되면 찍은 사진 그대로 쓴다

import { faceLandmarks, preloadFaceDetect } from '@/lib/booth/face-detect'
import { bestPairing, dot, embed, getSface, pasteFaceDetail } from '../programs/family-faceblend'

type P = { x: number; y: number }

/**
 * 통과 점수(SFace 코사인, 덮은 뒤) — 2026-12-13 시험(가상 인물 4건 · 얼굴 10개): FLUX.3 0.91~0.99 · GPT 0.86~0.98 · Nano Banana 3 0.85~0.98.
 * 따로 잰 ArcFace 로는 FLUX.3 가 덮기 전 0.81 → 뒤 0.94(최저 0.89)
 */
export const FACE_OK = 0.8
/**
 * 덮기 전 최소 점수 — 덮은 뒤 점수만 보면 아예 다른 사람(0.2)도 눈코입 덕에 0.83 으로 통과해, 얼굴형 · 머리가 남인 사진이 나간다.
 * 같은 시험에서 FLUX.3 0.78 이상 · GPT 0.77 이상 · Nano Banana 3 0.76 이상 · Seedream(빠름) 0.61~0.82(모자라면 중간으로 다시 만든다)
 */
export const SAME_BEFORE = 0.7
/** 5점(눈 바깥 끝 · 코끝 · 입꼬리)을 맞춘 뒤 남는 어긋남 ÷ 얼굴 폭 — 이보다 크면 각도가 달라 덮지 않는다 */
export const MAX_MISFIT = 0.07
const KEY = [33, 263, 1, 61, 291]

export interface FaceCheck {
  ok: boolean
  image: HTMLCanvasElement
  why: string
  /** 다시 만들면 나아질 수 있는가 — 찍은 사진에 얼굴이 없거나 확인 모델이 없으면 다시 만들어도 같다 */
  again: boolean
  faces: { before: number; after: number; misfit: number; pasted: boolean }[]
}
/** 찍은 사진의 얼굴 · 특징값 — AI 를 기다리는 동안 미리 읽어 둔다 */
export interface ShotFaces { faces: P[][]; marks: Float32Array[] }

/** 촬영 중에 미리 — 첫 손님이 기다리지 않게 */
export function preloadFaceKeep(): void { preloadFaceDetect(); void getSface() }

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
export async function findFaces(src: HTMLCanvasElement): Promise<P[][]> {
  const rough = await faceLandmarks(src)
  const big = Math.max(0, ...rough.map(faceW))
  const out: P[][] = []
  for (const f of rough.filter((r) => faceW(r) >= big * 0.4)) {
    const xs = f.map((p) => p.x), ys = f.map((p) => p.y)
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2
    // 눌려 잡힌 얼굴(높이가 폭보다 많이 작다)은 실제보다 작게 나온다 — 더 넓게 본다
    const squashed = Math.max(...ys) - Math.min(...ys) < (Math.max(...xs) - Math.min(...xs)) * 0.85
    const side = faceW(f) * (squashed ? 4.5 : 2.6), k = side / 512
    const c = document.createElement('canvas'); c.width = c.height = 512
    const ctx = c.getContext('2d')!
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(src, cx - side / 2, cy - side / 2, side, side, 0, 0, 512, 512)
    const near = (await faceLandmarks(c))
      .map((m) => m.map((p) => ({ x: cx - side / 2 + p.x * k, y: cy - side / 2 + p.y * k })))
      .filter((m) => Math.hypot(m[1].x - f[1].x, m[1].y - f[1].y) < faceW(f) * (squashed ? 1 : 0.4) && faceW(m) > faceW(f) * 0.6)
      .sort((a, b) => Math.hypot(a[1].x - f[1].x, a[1].y - f[1].y) - Math.hypot(b[1].x - f[1].x, b[1].y - f[1].y))[0]
    const face = near ?? f
    // 같은 얼굴이 두 번 잡혀 있었으면 하나만
    if (!out.some((o) => Math.hypot(o[1].x - face[1].x, o[1].y - face[1].y) < faceW(o) * 0.4)) out.push(face)
  }
  return out.sort((a, b) => a[1].x - b[1].x)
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

export async function readShotFaces(shot: HTMLCanvasElement): Promise<ShotFaces | null> {
  const model = await getSface()
  if (!model) return null
  const faces = await findFaces(shot)
  const marks: Float32Array[] = []
  for (const f of faces) marks.push(await embed(model.ort, model.session, shot, f))
  return { faces, marks }
}

/** 찍은 사진(shot)의 얼굴을 AI 사진(made)에 지킨다. 검사를 못 하면(모델을 못 받음 · 오류) ok=false — 확인 못 한 얼굴은 내보내지 않는다 */
export async function keepFaces(shot: HTMLCanvasElement, made: HTMLCanvasElement, read: Promise<ShotFaces | null> = readShotFaces(shot)): Promise<FaceCheck> {
  const no = (why: string, again: boolean): FaceCheck => ({ ok: false, image: made, why, again, faces: [] })
  try {
    const [model, orig] = await Promise.all([getSface(), read])
    if (!model || !orig) return no('얼굴 확인 모델을 불러오지 못함', false)
    const { faces: fo, marks: eo } = orig
    if (!fo.length) return no('찍은 사진에서 얼굴을 못 찾음', false)
    const fg = await findFaces(made)
    if (fg.length < fo.length || fg.length > fo.length + 2) return no(`얼굴 수가 다름(${fo.length} → ${fg.length})`, true)
    const eg: Float32Array[] = []
    for (const f of fg) eg.push(await embed(model.ort, model.session, made, f))
    const sim = eo.map((a) => eg.map((b) => dot(a, b)))
    const pick = bestPairing(sim)
    const people = pick.map((j) => fg[j])
    const extra = fg.filter((_, j) => !pick.includes(j))
    if (extra.some((f) => !isEmblem(f, people, made.width, made.height))) return no(`얼굴 수가 다름(${fo.length} → ${fg.length})`, true)
    let image = copy(made)
    const faces: FaceCheck['faces'] = []
    for (let i = 0; i < fo.length; i++) {
      const g = people[i], before = sim[i][pick[i]], off = misfit(fo[i], g)
      let after = before, pasted = false
      if (off <= MAX_MISFIT) {
        const next = copy(image)
        if (pasteFaceDetail(next.getContext('2d', { willReadFrequently: true })!, made, shot, fo[i], g, 1)) {
          const score = dot(eo[i], await embed(model.ort, model.session, next, g))
          if (score > before) { image = next; after = score; pasted = true }
        }
      }
      faces.push({ before, after, misfit: off, pasted })
    }
    const bad = faces.filter((f) => f.before < SAME_BEFORE || f.after < FACE_OK).length
    return { ok: !bad, image, why: bad ? `원본과 다른 얼굴 ${bad}명` : '', again: true, faces }
  } catch (cause) {
    console.warn('[jimff-face] 얼굴 확인 실패:', cause)
    return no('얼굴 확인 중 오류', false)
  }
}
