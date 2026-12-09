'use client'

// MOVE IN! — 서버가 AI 로 다시 찍은 사진(blend, src/lib/booth/programs/movein-blend.ts)에 원본 얼굴 세부를 다시 덮어 인화 원판으로(기기 안).
// 2026-12-09 사용자 지시(배경에 녹아들게 · 얼굴은 그대로) · 연구 design-review/movein-blend-test-20261209:
//   되덮기(100%, 주파수 나누기)로 ArcFace 0.847 → 0.913, 자연스러움은 6.6 → 6.4. 다시 찍기는 자세 · 얼굴 크기를 그대로 두어 원본 얼굴이 어긋나지 않는다
//   (FAMILY! 에서 끈 이유 — 각도 · 크기 차이 — 가 여기는 없다).
// 덮을 원본은 오려 붙인 합성(같은 1200×1800 자리에 찍은 얼굴 픽셀 그대로)이다.
// 검사 — 하나라도 어긋나면 합성 그대로(손님을 막지 않는다):
//   얼굴 수가 같다 · 얼굴 폭이 0.5~1.5배 · 코끝이 얼굴 폭의 3배 안에서 움직였다 · (특징값을 구하면) 같은 사람 유사도 0.35 이상
//   12-09 2차(D: 배경 흐림 + 역광)는 구도를 조금 바꿀 때가 있다 — 시험 얼굴 0.67~1.03배, 한 사람이면 몸을 더 보이게 뒤로 물린다.
//   그래서 짝은 자리보다 특징값(같은 사람끼리)으로 짓고(특징값 모델이 없으면 자리로), 0.5배 아래(사람을 작게 전신으로 — 인화에서 얼굴이 안 보인다)는 거른다.
// 인화 자르기 상자도 새 사진 얼굴로 다시 잡는다 — 다시 찍은 사진은 몸이 아래까지 이어져 「잘린 가슴 끝」이 없다.

import { faceLandmarks } from '@/lib/booth/face-detect'
import { bestPairing, dot, embed, getSface, pasteFaceDetail } from './family-faceblend'
import { MOVEIN_H, MOVEIN_W } from './movein-composite'
import { fingerprint, moveInLayersFor, setMoveInLayers } from './movein-layers'

type P = { x: number; y: number }

const RATIO = 1
const MIN_SCALE = 0.5, MAX_SCALE = 1.5
const MAX_SHIFT = 3
const SAME_PERSON = 0.35

const load = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => {
  const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('그림을 불러오지 못했어요')); img.src = src
})
const width = (f: P[]) => Math.hypot(f[234].x - f[454].x, f[234].y - f[454].y)
/** 주인공 얼굴만 — 가장 큰 얼굴 폭의 40% 이상(뒤에 비친 사람 · 그림 속 얼굴 빼기), 왼쪽부터 */
const mainFaces = (faces: P[][]) => {
  const big = Math.max(0, ...faces.map(width))
  return faces.filter((f) => width(f) >= big * 0.4).sort((a, b) => a[1].x - b[1].x)
}

/** 짝(특징값 모델이 없을 때) — 합성 얼굴마다 코끝이 가장 가까운 다시 찍은 얼굴. 겹치면 null */
function pairByPosition(fo: P[][], fg: P[][]): number[] | null {
  const used = new Set<number>()
  const pick: number[] = []
  for (const o of fo) {
    let best = -1, bestD = Infinity
    fg.forEach((g, j) => { const d = Math.hypot(g[1].x - o[1].x, g[1].y - o[1].y); if (!used.has(j) && d < bestD) { bestD = d; best = j } })
    if (best < 0) return null
    used.add(best); pick.push(best)
  }
  return pick
}

/**
 * 합성(compositeUrl) · 다시 찍은 사진(blendUrl) → 인화 원판 JPEG data URL(1200×1800).
 * 검사를 넘으면 다시 찍은 사진 + 원본 얼굴 세부, 아니면 합성 그대로. 인화가 쓰는 사람 층(movein-layers)도 새 사진에 맞춘다
 */
export async function finishMoveIn(compositeUrl: string, blendUrl: string): Promise<string> {
  try {
    const [comp, blendImg] = await Promise.all([load(compositeUrl), load(blendUrl)])
    const W = MOVEIN_W, H = MOVEIN_H
    if (comp.naturalWidth !== W || comp.naturalHeight !== H) return compositeUrl
    // 다시 찍은 사진을 합성과 같은 크기로(2:3 — GPT Image 2.6 은 1024×1536)
    const gen = document.createElement('canvas'); gen.width = W; gen.height = H
    gen.getContext('2d')!.drawImage(blendImg, 0, 0, W, H)
    const [fo, fg] = await Promise.all([faceLandmarks(comp).then(mainFaces), faceLandmarks(gen).then(mainFaces)])
    if (!fo.length || fo.length !== fg.length) { console.warn('[movein-blend] 얼굴 수가 달라 합성 그대로', fo.length, fg.length); return compositeUrl }
    // 짝 · 같은 사람 — 특징값 모델을 못 받으면 자리로 짝짓고 같은 사람 검사는 건너뛴다(구도 검사는 한다)
    const model = await getSface()
    let pick: number[] | null
    let sims: number[] = []
    if (model) {
      const eo = await Promise.all(fo.map((f) => embed(model.ort, model.session, comp, f)))
      const eg = await Promise.all(fg.map((f) => embed(model.ort, model.session, gen, f)))
      const m = eo.map((a) => eg.map((b) => dot(a, b)))
      pick = bestPairing(m)
      sims = pick.map((j, i) => m[i][j])
    } else pick = pairByPosition(fo, fg)
    if (!pick || pick.length !== fo.length) return compositeUrl
    const pair = pick
    for (let i = 0; i < fo.length; i++) {
      const o = fo[i], g = fg[pick[i]], wo = width(o)
      const scale = width(g) / wo, shift = Math.hypot(g[1].x - o[1].x, g[1].y - o[1].y) / wo
      if (scale < MIN_SCALE || scale > MAX_SCALE || shift > MAX_SHIFT) {
        console.warn('[movein-blend] 구도가 너무 바뀌어 합성 그대로', i, scale.toFixed(2), shift.toFixed(2)); return compositeUrl
      }
      if (sims.length && sims[i] < SAME_PERSON) { console.warn('[movein-blend] 다른 사람처럼 그려 합성 그대로', i, sims[i].toFixed(2)); return compositeUrl }
    }
    const out = document.createElement('canvas'); out.width = W; out.height = H
    const octx = out.getContext('2d', { willReadFrequently: true })!
    octx.drawImage(gen, 0, 0)
    let done = 0
    fo.forEach((o, i) => { if (pasteFaceDetail(octx, gen, comp, o, fg[pair[i]], RATIO)) done++ })
    if (done !== fo.length) return compositeUrl
    const url = out.toDataURL('image/jpeg', 0.92)
    // 인화 사람 층 — 얼굴 상자 · 사람 상자 모두 다시 찍은 사진에서(구도가 조금 바뀔 수 있다), 지문은 새 사진으로.
    //   사람 상자 위 = 가장 높은 얼굴 위끝에서 얼굴 높이 0.45 위(머리카락), 아래 = 사진 끝(몸이 아래까지 이어진다)
    const layers = moveInLayersFor(comp)
    if (layers) {
      const faces = fg.map((f) => ({ x0: Math.min(...f.map((p) => p.x)), y0: Math.min(...f.map((p) => p.y)), x1: Math.max(...f.map((p) => p.x)), y1: Math.max(...f.map((p) => p.y)) }))
      const top = Math.min(...faces.map((f) => f.y0 - (f.y1 - f.y0) * 0.45))
      const box = { x0: Math.min(...faces.map((f) => f.x0)), y0: Math.max(0, top), x1: Math.max(...faces.map((f) => f.x1)), y1: H }
      setMoveInLayers({ ...layers, box, faces, print: fingerprint(await load(url)) })
    }
    return url
  } catch (error) {
    console.warn('[movein-blend] 실패 — 합성 그대로', error)
    return compositeUrl
  }
}
