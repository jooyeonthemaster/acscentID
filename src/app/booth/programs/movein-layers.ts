// MOVE IN! 합성 층 보관 — composeMoveIn(movein-composite.ts)이 만든 「사람 층」을 인화(movein-print.ts)가 다시 쓴다(2026-12-08).
//   12-08 2차: ① 에디토리얼 홈 · ② 우리 집 문패 모두 사람 상자로 사진 자르기(잘린 가슴 끝이 보이지 않게), ② 문패는 얼굴 상자를 피해 놓는다.
//   합성 사진은 서버를 거쳐(한 줄 축하 · JPEG 다듬기) 돌아오므로, 돌아온 사진의 작은 밝기 지문이 맞을 때만 쓴다
//   (다른 손님 · 다시 만들기 · 오리기 실패면 null → 인화는 사진만으로 그린다).
// 공용 파일(PhotoFlow · print-designs)을 바꾸지 않으려고 모듈 안에 마지막 한 벌만 둔다 — 부스 한 대에 손님 한 명씩이다.

export interface MoveInLayers {
  /** 합성 원판과 같은 크기(1200×1800)의 투명 캔버스에 그린 사람(색 맞춤 · 아래 그늘까지 합성과 같게) */
  front: HTMLCanvasElement
  /** 사람이 있는 곳(알파 > 0.5)의 상자 — 합성 원판 좌표 */
  box: { x0: number; y0: number; x1: number; y1: number }
  /** 얼굴 상자들 — 합성 원판 좌표(2026-12-08 2차: ② 문패가 얼굴을 피하게). 못 읽었으면 빈 배열 */
  faces: { x0: number; y0: number; x1: number; y1: number }[]
  /** 합성 원판의 밝기 지문(GRID_W × GRID_H) */
  print: number[]
}

const GRID_W = 12, GRID_H = 18
let last: MoveInLayers | null = null

/** 그림의 작은 밝기 지문 — 12×18 칸 평균(0~255). 크게 줄여 그리기는 캔버스 · 이미지마다 거르는 방식이 달라서, 원래 크기로 그려 4px 간격으로 직접 평균 낸다 */
export function fingerprint(src: HTMLImageElement | HTMLCanvasElement): number[] {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.drawImage(src, 0, 0)
  const d = x.getImageData(0, 0, w, h).data
  const sum = new Array<number>(GRID_W * GRID_H).fill(0), cnt = new Array<number>(GRID_W * GRID_H).fill(0)
  for (let y = 0; y < h; y += 4) for (let i = 0; i < w; i += 4) {
    const k = Math.min(GRID_H - 1, Math.floor((y / h) * GRID_H)) * GRID_W + Math.min(GRID_W - 1, Math.floor((i / w) * GRID_W))
    const o = (y * w + i) * 4
    sum[k] += 0.299 * d[o] + 0.587 * d[o + 1] + 0.114 * d[o + 2]; cnt[k]++
  }
  return sum.map((v, k) => v / Math.max(1, cnt[k]))
}

export function setMoveInLayers(layers: MoveInLayers | null): void { last = layers }

/** 돌아온 합성 사진과 지문이 맞으면 사람 층을 준다(칸 평균 차이 6 미만 — JPEG 다듬기 차이는 1~2) */
export function moveInLayersFor(result: HTMLImageElement | HTMLCanvasElement): MoveInLayers | null {
  if (!last) return null
  const f = fingerprint(result)
  if (f.length !== last.print.length) return null
  const diff = f.reduce((sum, v, i) => sum + Math.abs(v - last!.print[i]), 0) / f.length
  return diff < 6 ? last : null
}
