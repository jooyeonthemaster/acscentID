// 얼굴값(studio-face-value) 규칙 — 잰 비율(face-measure.ts) → 관상 풀이(face-reading.ts) → 이마에서 턱까지 여덟 칸의 결과지. DOM · 네트워크 없음(시험 가능).
// AI 를 부르지 않는다: 같은 얼굴이면 같은 풀이이고, 인터넷이 끊겨도 끝까지 된다(휴대폰 QR 만 빠진다). docs/kiosk-face-value.md

import { faceReportOf, type FaceReport, type Verdict } from '@/lib/booth/programs/face-reading'
import type { FaceMeasure } from '@/lib/booth/programs/face-measure'
import { FACE_LINES, type FaceVoiceId } from './face-value-lines'

/** 얼굴 띠 — 위에서 아래로. 결과지 칸 차례이자 사진을 자르는 차례 */
export const FACE_BANDS = ['forehead', 'brow', 'glabella', 'eye', 'nose', 'philtrum', 'mouth', 'chin'] as const
export type FaceBand = (typeof FACE_BANDS)[number]
export const BAND_NAME: Record<FaceBand, string> = { forehead: '이마', brow: '눈썹', glabella: '미간', eye: '눈', nose: '코', philtrum: '인중', mouth: '입', chin: '턱' }

export interface FaceItem {
  band: FaceBand
  name: string
  /** 유형 이름(「봉황의 눈」) */
  type: string
  hanja?: string
  /** 잰 값 줄 */
  observe: string[]
  /** 읽어 주는 사람의 말 */
  say: string
  /** 풀이 — 생김새 · 뜻 · 그래서 */
  reading: string
  plus?: string
  tip?: string
}

export interface FaceValue {
  voice: FaceVoiceId
  /** 맛보기 큰 글씨 — 「말 안 해도 다 아는 얼굴」 */
  title: string
  /** 가장 뚜렷한 부위(맛보기로 여는 칸) */
  hero: FaceBand
  items: FaceItem[]
  /** 끝의 「합계」 — 얼굴형 */
  shape: { name: string; say: string; reading: string }
  measured: number
}

/**
 * 풀이(face-reading.ts)는 FACE! · JIMFFLEX 와 함께 쓰는 글이라 거기서 고치지 않고, 얼굴값에 맞지 않는 말만 여기서 바꾼다.
 * 일 년 내내 쓰는 기계라 「새해」를 빼고, 「가장 길다」는 남과 견준 말로(적힌 숫자는 자기 얼굴 안의 비율이라 서로 어긋나 보인다), 어려운 관상 말은 부위 이름으로.
 */
const PLAIN: [RegExp, string][] = [
  [/새해 인사를/g, '안부 인사를'], [/새해 첫 달에/g, '다음 달에'], [/새해엔 한 번/g, '이번엔 한 번'], [/새해에 배/g, '배'], [/새해에 돌아/g, '이제 돌아'],
  [/새해의 기회/g, '다음 기회'], [/새해의/g, '앞으로의'], [/새해에는/g, '앞으로는'], [/새해에도/g, '앞으로도'], [/새해엔/g, '앞으로'], [/새해에/g, '앞으로'],
  [/가장 길어요/g, '남들보다 긴 편이에요'], [/하정의/g, '얼굴 아래쪽의'],
]
const plain = (s: string) => PLAIN.reduce((t, [from, to]) => t.replace(from, to), s)
/** 보이는 유형 이름 — 「지각」은 늦었다는 말로, 「인당」은 한 사람당으로 읽힌다. 문장 열쇠(FACE_LINES)는 본디 이름을 쓴다 */
const shown = (label: string) => label.replace(/지각$/, '턱').replace(/인당$/, '미간').replace('같을 동 자 얼굴', '위아래가 고른 얼굴')

const keyOf = (v: Verdict) => (v.type ? v.type.hanja : v.label)
const splitObserve = (s: string) => s.split(' · ').filter(Boolean)

export function faceValueOf(measure: Pick<FaceMeasure, 'values' | 'problems'>, voice: FaceVoiceId): FaceValue {
  const report: FaceReport = faceReportOf({ measure, palace: 'work' })
  const say = (key: string) => {
    const line = FACE_LINES[key]
    // 규칙표에 새 유형이 생겼는데 문장을 안 쓴 경우 — 시험이 먼저 잡지만, 현장에서는 빈칸 대신 풀이가 말을 대신한다
    return line?.[voice] ?? ''
  }
  const item = (band: FaceBand, v: Verdict): FaceItem => ({
    band, name: BAND_NAME[band], type: shown(v.label), hanja: v.type?.hanja, observe: splitObserve(plain(v.observe)), say: say(keyOf(v)), reading: plain(v.reading), plus: v.plus && plain(v.plus), tip: v.tip && plain(v.tip),
  })
  const ting = report.sanTing
  const items: FaceItem[] = [
    { band: 'forehead', name: BAND_NAME.forehead, type: ting.strongest === '均' ? '셋이 고른 얼굴' : ting.strongest === '上停' ? '이마가 긴 얼굴' : ting.strongest === '中停' ? '가운데가 긴 얼굴' : '아래가 긴 얼굴',
      observe: ting.upper != null ? [`위 ${ting.upper}%`, `가운데 ${ting.middle}%`, `아래 ${ting.lower}%`] : [`가운데 ${ting.middle}%`, `아래 ${ting.lower}%`, '이마는 가려 재지 않음'],
      say: say(`ting:${ting.strongest}`), reading: plain(ting.reading) },
    item('brow', report.offices.brow),
    item('glabella', report.yintang),
    item('eye', report.offices.eye),
    item('nose', report.offices.nose),
    ...(report.philtrum ? [item('philtrum', report.philtrum)] : []),
    item('mouth', report.offices.mouth),
    ...(report.chin ? [item('chin', report.chin)] : []),
  ]
  const hero = report.hero.office as Extract<FaceBand, 'brow' | 'eye' | 'nose' | 'mouth'>
  return {
    voice,
    title: `${FACE_LINES[keyOf(report.offices[hero])]?.title ?? '할 말이 많은'} 얼굴`,
    hero, items,
    shape: { name: shown(report.shape.ko), say: say(`zi:${report.shape.zi}`), reading: plain(report.shape.reading) },
    measured: report.measured,
  }
}

/** 결과지 번호 — 날짜 + 그날 몇 번째(기기 저장) */
export const faceTicket = (d: Date, n: number) => `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(n).padStart(3, '0')}`
