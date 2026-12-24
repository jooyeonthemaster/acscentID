// TONE! 퍼스널 컬러 — 찍은 컷 오리기(기기 안)와 인화물 원판. 인화물 디자인은 tone-sheet.ts(TONE!) · tone-card-print.ts(COLOR! 결과지).
// 사람은 오린 픽셀 그대로 손님 색 종이 앞에 세운다(chroma-key.ts onPaper). 오리지 못한 컷은 찍은 사진을 그대로 쓴다.

import { cutoutWebcamPerson } from '@/lib/funground/cutout'
import type { ToneStory } from '@/lib/booth/programs/tone'
import type { ToneScores } from '@/lib/booth/programs/tone-event'
import type { PersonalColorTypeId } from '@/types/analysis'
import { onPaper } from './chroma-key'
import type { StripQr } from './strip-print'
import { renderToneCard } from './tone-card-print'
import { toneSheet } from './tone-sheet'

export interface ToneCut {
  /** 찍은 사진(3:4 세로) */
  shot: HTMLCanvasElement
  shotUrl: string
  /** 같은 크기의 투명 배경 사람 — 셋 중 고르기 행사는 AI 스튜디오 사진에서(studio-retake.ts), 그 밖에는 찍은 사진에서. 오리지 못했으면 null */
  person: HTMLCanvasElement | null
}
export interface ToneLook {
  typeId: PersonalColorTypeId
  story: ToneStory
  /** 사진에서 잰 눈금(온도 · 명도 · 선명도 · 대비) — 유형 쪽과 맞을 때만(tone-event.ts cardScores) */
  scores?: ToneScores | null
  /** 행사판 — 이 사람에게서 잰 근거 한 줄(tone-judge.ts basisLine) */
  basis?: string | null
  /** 행사판 결과지 번호 */
  serial?: number
  /** COLOR! AI 「베스트 컬러 화보」(3:4) — 있으면 결과지 아치 사진은 이것(없으면 찍은 사진) */
  portrait?: HTMLCanvasElement | null
}
export type ToneDesign = 'card' | 'poster' | 'sheet-v' | 'sheet-h'
export const TONE_DESIGNS: { id: ToneDesign; name: string; note: string }[] = [
  { id: 'card', name: '진단 카드', note: '색 이름과 스타일 안내' },
  { id: 'poster', name: '컬러 포스터', note: '한 장에 크게' },
]
/** COLOR!(catalog 'color') — 결과지 세로 · 가로(tone-card-print.ts) */
export const TONE_EVENT_DESIGNS: { id: ToneDesign; name: string; note: string }[] = [
  { id: 'sheet-v', name: '결과지 세로', note: '4×6 세로 한 장' },
  { id: 'sheet-h', name: '결과지 가로', note: '4×6 가로 한 장' },
]
export const isLandscape = (d: ToneDesign) => d === 'sheet-h'

/** 카메라 원본 → 3:4 세로 가운데(긴 변 1440 까지) — 화면 카메라 칸에 보인 그대로 */
export function crop34(src: HTMLCanvasElement | HTMLImageElement): HTMLCanvasElement {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width, h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const cw = Math.min(w, h * 0.75), ch = cw / 0.75, s = Math.min(1, 1440 / ch)
  const c = document.createElement('canvas'); c.width = Math.round(cw * s); c.height = Math.round(ch * s)
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'
  g.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height)
  return c
}

/** 사람 오리기(사진 크기 그대로) — 실패 · 사람이 너무 작음 · 크기가 달라진 결과(예비 방식)는 null */
export async function cutTone(shot: HTMLCanvasElement): Promise<HTMLCanvasElement | null> {
  try {
    const { canvas, coverage } = await cutoutWebcamPerson(shot, { fullFrame: true })
    return coverage >= 0.06 && Math.abs(canvas.width / canvas.height - shot.width / shot.height) < 0.01 ? canvas : null
  } catch (error) {
    console.warn('[tone] 오리기 실패 — 찍은 사진 그대로 쓴다', error)
    return null
  }
}

/** 인화물 한 장 — qr: 받기 QR · null 미리보기(결과지는 QR 자리만 그린다) · 'none' QR 없이 인쇄(받기 주소를 못 받았을 때) */
export function renderTone(design: ToneDesign, look: ToneLook, cut: ToneCut, qr: StripQr | 'none' | null = null): HTMLCanvasElement {
  if (design === 'sheet-v' || design === 'sheet-h') {
    return renderToneCard(design === 'sheet-v' ? 'portrait' : 'landscape', { typeId: look.typeId, scores: look.scores ?? null, basis: look.basis ?? null, serial: look.serial ?? 1, shot: look.portrait ?? cut.shot, person: look.portrait ? null : cut.person, qr: qr === 'none' ? null : qr ?? 'slot' })
  }
  const { person, shot } = cut
  return toneSheet(design, {
    typeId: look.typeId, story: look.story, qr: qr === 'none' ? null : qr, person,
    on: (hex) => (person ? onPaper(person, hex) : shot),
  })
}
