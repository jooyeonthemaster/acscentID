// 「JIMFFLEX」 레드카펫 + 사주 · 관상(2026-12-20 사용자 「무대 · 사주 · 관상을 하나의 체험으로」).
// 무대 네 컷을 찍으면 — 찍은 얼굴로 사람마다 관상, 터치 화면에서 받은 생년월일로 사람마다 사주를 푼다. 결과는 4×6 네 컷 인화본 하나이고,
// 풀이는 폰용 세로 결과지(jimff-phone.ts)로 올려 인화본 아래 왼쪽(사주) · 오른쪽(관상) QR 로 받는다.
//   관상 — 첫 컷(DSLR 이면 두 배 크기 원본, camera.stillHi)에서 손님 무리 얼굴(pickGuests)을 사람 수만큼, 왼쪽부터. 첫 컷에서 모자라면 얼굴이 가장 많이 잡힌 컷으로.
//          얼굴마다 둘레를 크게 잘라(다른 얼굴은 가려) face-scan.ts 로 재고 face-reading.ts(옛 관상서 규칙)로 푼다. 궁 넷을 모두 본다(터치 화면에서 궁을 고르지 않는다).
//   사주 — 생년월일마다 reading.ts(만세력 · 2027 정미년). 건너뛴 사람은 없다.
// 모두 이 컴퓨터 안에서(AI 호출 없음). 무대에서 다음 팀이 찍는 동안은 bgTurn 으로 멈춘다(jimff-face.ts).

import { faceReportOf, PALACES, type FaceReport, type PalaceReading } from '@/lib/booth/programs/face-reading'
import { localSajuStory, sajuNatureOf, sajuViewOf, sajuYearOf, type SajuView } from '@/lib/booth/programs/reading'
import type { FgBirth } from '@/lib/funground/saju-reading'
import { scanFace } from '../programs/face-scan'
import { bgTurn, findFaces, guestFaces } from './jimff-face'
import { faceShow, type ShowResult } from '@/lib/booth/robot-show/reading'
import { jimffTold, markJimffTold, palaceVariety, sajuExtraOf, type SajuExtra } from './jimff-variety'

type P = { x: number; y: number }

export interface GuestFace {
  /** 몇 번째(왼쪽부터 1) · 모두 몇 명 */
  no: number
  total: number
  /** 얼굴 둘레(세로 2:3, 800×1200) — 결과지 사진 */
  photo: HTMLCanvasElement
  report: FaceReport
  /** 궁 넷 — 일과 자리 · 재물 · 사람과 인연 · 새로운 도전(같은 갈래가 이어 오면 다음 벌, jimff-variety.ts) */
  palaces: PalaceReading[]
  /** 부위 풀이 · 별명 · 종합 · 새해 바람 · 보완법 여러 벌(SBS 로봇 쇼 faceShow) — 같은 유형이 이어 오면 다음 벌 */
  show: ShowResult
}

export interface GuestSaju {
  /** 터치 화면에서 넣은 차례(1부터) · 모두 몇 명 */
  no: number
  total: number
  birth: FgBirth
  view: SajuView
  story: ReturnType<typeof localSajuStory>
  nature: ReturnType<typeof sajuNatureOf>
  year: ReturnType<typeof sajuYearOf>
  /** 띠의 2027 한 줄 · 태어난 계절 · 많은 · 없는 오행 · 소원(돌려 씀) — 일간이 같아도 사람마다 다르게 */
  extra: SajuExtra
}

const CROP_W = 800
const CROP_H = 1200
/** 자른 사진에서 얼굴 폭이 차지하는 몫 — 1 / FACE_SPAN(사주 · 관상 프로그램 jimff-reading.ts 와 같다) */
const FACE_SPAN = 2.8

const faceW = (f: P[]) => Math.max(...f.map((p) => p.x)) - Math.min(...f.map((p) => p.x))
const boxOf = (f: P[]) => ({ x0: Math.min(...f.map((p) => p.x)), x1: Math.max(...f.map((p) => p.x)), y0: Math.min(...f.map((p) => p.y)), y1: Math.max(...f.map((p) => p.y)) })

/** 사주 — 넣은 생년월일마다(건너뛴 사람은 빼고, 번호는 넣은 차례 그대로) */
export function readGuestSaju(births: (FgBirth | null)[] | undefined): GuestSaju[] {
  const list = births ?? []
  const out: GuestSaju[] = []
  list.forEach((birth, i) => {
    if (!birth) return
    try {
      const view = sajuViewOf(birth)
      out.push({ no: i + 1, total: list.length, birth, view, story: localSajuStory(view), nature: sajuNatureOf(view.dayMaster.gan), year: sajuYearOf(view.sipseong), extra: sajuExtraOf(view.zodiac, view.pillars) })
    } catch (cause) { console.warn('[jimff-guests] 사주', i + 1, cause) }
  })
  return out
}

/** 한 컷의 손님 얼굴 — 사람 수를 알면 그만큼(큰 것부터), 왼쪽부터 */
async function guestsIn(shot: HTMLCanvasElement, people: number | null): Promise<P[][]> {
  const found = guestFaces(shot, await findFaces(shot, people ?? 0, true))
  const kept = people ? [...found].sort((a, b) => faceW(b) - faceW(a)).slice(0, people) : found.slice(0, 4)
  return kept.sort((a, b) => a[1].x - b[1].x)
}

/**
 * 관상 — 사람마다 한 장씩. people: 터치 화면에서 고른 사람 수(모르면 찍힌 손님 무리 모두, 넷까지).
 * hi: 첫 컷의 두 배 원본(없으면 컷 그대로). 얼굴을 하나도 못 재면 빈 배열
 */
export async function readGuestFaces(shots: HTMLCanvasElement[], hi: HTMLCanvasElement | null, people: number | null): Promise<GuestFace[]> {
  if (!shots.length) return []
  let at = 0
  let faces = await guestsIn(shots[0], people).catch(() => [] as P[][])
  // 첫 컷에서 사람 수만큼 못 찾았다 — 다른 컷 가운데 가장 많이 잡힌 것(같으면 얼굴이 큰 것)
  if (!people || faces.length < people) {
    for (let i = 1; i < shots.length; i++) {
      const more = await guestsIn(shots[i], people).catch(() => [] as P[][])
      const size = (fs: P[][]) => fs.reduce((s, f) => s + faceW(f), 0) / Math.max(1, fs.length)
      if (more.length > faces.length || (more.length === faces.length && more.length && size(more) > size(faces) * 1.15)) { faces = more; at = i }
      if (people && faces.length >= people) break
    }
  }
  if (!faces.length) return []
  const src = at === 0 && hi ? hi : shots[at]
  const k = src.width / shots[at].width
  const out: GuestFace[] = []
  for (const [i, face] of faces.entries()) {
    await bgTurn()
    const b = boxOf(face)
    const fw = (b.x1 - b.x0) * k
    const w = Math.min(src.width, src.height / 1.5, fw * FACE_SPAN), h = w * 1.5
    const cx = ((b.x0 + b.x1) / 2) * k, cy = ((b.y0 + b.y1) / 2) * k
    const r = { x: Math.max(0, Math.min(src.width - w, cx - w / 2)), y: Math.max(0, Math.min(src.height - h, cy - h * 0.42)), w, h }
    const photo = document.createElement('canvas')
    photo.width = CROP_W; photo.height = CROP_H
    const g = photo.getContext('2d')!
    g.imageSmoothingQuality = 'high'
    g.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, CROP_W, CROP_H)
    // 잴 사진 — 옆 사람 얼굴은 회색으로 가린다(가장 큰 얼굴을 재는 scanFace 가 옆 사람을 고르지 않게)
    const probe = document.createElement('canvas')
    probe.width = CROP_W; probe.height = CROP_H
    const pg = probe.getContext('2d')!
    pg.drawImage(photo, 0, 0)
    pg.fillStyle = '#808080'
    for (const [j, other] of faces.entries()) {
      if (j === i) continue
      const o = boxOf(other)
      const s = CROP_W / r.w
      const ox = ((o.x0 + o.x1) / 2) * k, oy = ((o.y0 + o.y1) / 2) * k, ow = (o.x1 - o.x0) * k, oh = (o.y1 - o.y0) * k
      pg.beginPath()
      pg.ellipse((ox - r.x) * s, (oy - r.y) * s, ow * s * 0.75, oh * s * 0.85, 0, 0, Math.PI * 2)
      pg.fill()
    }
    await bgTurn()
    const scan = await scanFace(probe).catch((cause) => { console.warn('[jimff-guests] 관상 재기', cause); return null })
    probe.width = probe.height = 0
    if (!scan) { console.warn(`[jimff-guests] ${i + 1}번째 얼굴을 재지 못함`); photo.width = photo.height = 0; continue }
    const reports = PALACES.map((p) => faceReportOf({ measure: scan.measure, palace: p.id }))
    // 한 사람씩 차례로 센다 — 같은 팀에 같은 유형이 둘이어도 둘째는 다음 벌을 받는다
    const show = faceShow(scan.measure.values, scan.measure.problems, scan.hair, jimffTold)
    markJimffTold(show.told ?? [], show.toldAt)
    out.push({ no: i + 1, total: faces.length, photo, report: reports[0], palaces: reports.map((rep) => palaceVariety(rep.palace)), show })
  }
  // 못 잰 얼굴이 빠졌으면 번호를 다시(왼쪽부터 1)
  return out.map((f, i) => ({ ...f, no: i + 1, total: out.length }))
}
