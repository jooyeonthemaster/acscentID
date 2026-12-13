// SBS 로봇 쇼(2026-12-12) — 잰 값 → 결과 한 장(부위 일곱 줄 + 종합 + 새해 바람). 계산만(DOM 없음, 시험 가능).
// 관상만은 원래 관상 풀이(face-reading.ts)를 그대로 쓴다 — 아래 「관상」.
// 관상 · 아이돌 · 시대여행(LATER)은 얼굴 478점 비율(face-measure.ts, 기준값 face-norms.ts), 손금은 손 21점 + 손금 선(palm-measure.ts · palm-scan.ts).
// 부위마다 유형 후보의 점수(기준값에서 얼마나 벗어났나, z)를 매겨 가장 큰 유형을 고른다 — 값이 없으면 그 부위는 보통 유형.
// 종합은 가장 두드러진(점수가 큰) 부위의 유형으로, 새해 바람은 그 종합에 맞춰.
import type { Measures, MeasureId } from '@/lib/booth/programs/face-measure'
import { FACE_NORMS } from '@/lib/booth/programs/face-norms'
import type { PalmMeasure } from '@/lib/booth/programs/palm-measure'
import { palmReportOf, type HandShape, type PalmVerdict } from '@/lib/booth/programs/palm-reading'
import { faceReportOf, PALACES, type FaceReport, type Verdict } from '@/lib/booth/programs/face-reading'
import { readOf, sayKey, sentencesOf } from '@/app/booth/programs/robot-say'
import {
  FACE_HERO, FACE_LOOK, PALM_HERO, IDOL_PART_NAME, IDOL_PARTS, IDOL_SUM, IDOL_WISH,
  FIRST, LATER_PART_NAME, LATER_PARTS, LATER_SUM, type PalmHeroKey, type PartLine,
} from './lines'

export type ShowKind = 'face' | 'palm' | 'idol' | 'later'
/** 아이돌 AI 사진 콘셉트 — idol-makeup 의 concept 선택지 id */
export const IDOL_PHOTO_CONCEPT = 'ending-fairy'
export const SHOW_KINDS: ShowKind[] = ['face', 'palm', 'idol', 'later']

export interface ShowRow {
  part: string; name: string; type: string; tag: string; text: string; key: string
  /** 관상 · 손금 — 화면 글(text)을 문장마다 녹음한 열쇠(원래 로봇판 녹음 r-…)와 그 문장. 없으면 key 하나 */
  say?: string[]
  sayText?: string[]
  /** 관상 — 아쉬운 점 한 문장(따로 칠한다) */
  minus?: { key: string; text: string }
  /** 관상 · 손금 근거(화면 「근거」 칸 · 인화) — 그 자리를 보는 법칙 문장(원래 풀이의 가운데 문장, 녹음 없음) · 잰 값 · 원전 구절 */
  law?: string
  why?: string[]
  classic?: { text: string; ko?: string; src: string }
}
/** 한 줄을 읽는 녹음 열쇠 차례 */
export const rowKeys = (r: ShowRow) => [...(r.say ?? [r.key]), ...(r.minus ? [r.minus.key] : [])]
export interface ShowResult {
  kind: ShowKind
  rows: ShowRow[]
  /** 종합 별명(「불도저형」) */
  title: string
  /** 첫인상 한 줄 — 맨 앞에 읽는다(관상은 없다 — 첫 줄이 얼굴형) */
  first?: { key: string; text: string }
  sum: { key: string; text: string }
  wish: { key: string; text: string }
  /** 아이돌 — AI 사진 선택지(catalog 의 groups) */
  choices?: Record<string, string>
}

/** 기준값에서 벗어난 정도 — P50 이 0, P20 · P80 이 대략 ∓1. 값이 없으면 0 */
function z(v: Measures, id: MeasureId): number {
  const x = v[id], n = FACE_NORMS[id]
  if (x == null || !Number.isFinite(x) || !n) return 0
  const half = (n[2] - n[0]) / 2 || 1e-6
  return Math.max(-3, Math.min(3, (x - n[1]) / half))
}
/** 후보 점수 중 가장 큰 것 — 모두 mid 문턱 아래면 보통(mid 가 있는 부위만) */
function best(scores: Record<string, number>, mid?: { key: string; under: number }): { type: string; score: number } {
  let type = '', score = -Infinity
  for (const [k, s] of Object.entries(scores)) if (s > score) { type = k; score = s }
  if (mid && score < mid.under) return { type: mid.key, score: 0 }
  return { type, score }
}
const firstOf = (prog: ShowKind, type: string) => ({ key: `${prog}-first-${type}`, text: FIRST[prog][type] })
const row = (prog: ShowKind, table: Record<string, Record<string, PartLine>>, names: Record<string, string>, part: string, type: string): ShowRow => ({
  part, name: names[part], type, tag: table[part][type].tag, text: table[part][type].text, key: `${prog}-${part}-${type}`,
})

// ───────── 얼굴 부위 유형(관상 · 아이돌 · 시대여행이 같이 쓴다) ─────────
function foreheadOf(v: Measures) {
  // 머리선을 못 찾으면 상정(upper)이 없다 — 이마 · 광대 너비로
  const s = v.upper != null ? z(v, 'upper') : z(v, 'foreheadCheek')
  return s > 0.7 ? { type: 'wide', score: s } : s < -0.7 ? { type: 'narrow', score: -s } : { type: 'mid', score: 0 }
}
const browOf = (v: Measures) => best({
  thick: (z(v, 'browDense') + z(v, 'browLen')) / 2, up: z(v, 'browTilt'), arch: z(v, 'browArch'), light: -(z(v, 'browDense') + z(v, 'browLen')) / 2,
})
const eyeOf = (v: Measures) => best({ round: z(v, 'eyeOpen'), cat: z(v, 'eyeTilt'), puppy: -z(v, 'eyeTilt'), long: (z(v, 'eyeW') - z(v, 'eyeOpen')) / 2 })
const noseOf = (v: Measures) => best({ wide: z(v, 'noseW'), long: z(v, 'noseLen'), short: -z(v, 'noseLen'), slim: -z(v, 'noseW') })
function cheekOf(v: Measures) {
  // 광대가 이마 · 턱보다 넓을수록(두 비가 작을수록) 광대가 도드라진다
  const s = -(z(v, 'foreheadCheek') + z(v, 'jawCheek')) / 2
  return s > 0.5 ? { type: 'high', score: s } : s < -0.5 ? { type: 'soft', score: -s } : { type: 'mid', score: 0 }
}
const mouthOf = (v: Measures) => best({ wide: z(v, 'mouthW'), full: z(v, 'lipFull'), up: z(v, 'mouthCorner'), small: -(z(v, 'mouthW') + z(v, 'lipFull')) / 2 })
const jawOf = (v: Measures) => best({ square: z(v, 'jawCheek'), v: z(v, 'taper'), long: z(v, 'lower'), round: -z(v, 'faceLW') })

// ───────── 관상 ─────────
// 2026-12-12 사용자 지시(「원래는 좀 신빙성이 있어 보였는데, 분석 근거가 달라졌나?」) — 원래 관상 풀이(face-reading.ts)를 그대로 쓴다:
// 잰 비율을 기준값의 세 칸(L · M · H)으로 나눠 『신상전편』 유형(鳳眼 · 劍眉 · 胡羊鼻 …)을 정하고, 그 유형의 풀이 문장을 읽는다.
// 한 줄 = 생김새 + 「그래서 …」(뜻) + 아쉬운 점(bookRow). 생김새 문장만 이 쇼의 말(lines.ts FACE_LOOK), 나머지는 원래 로봇판 결과 책과 같아 녹음(r-<열쇠>)도 같다.
// 종합은 원래처럼 가장 뚜렷한 관(주인공, 一官成十年之貴顯)으로.
const FACE_ROWS: [part: string, name: string][] = [['shape', '얼굴형'], ['brow', '눈썹'], ['eye', '눈'], ['nose', '코'], ['mouth', '입'], ['chin', '턱']]
/** 턱 너비를 못 재면(정면 메쉬의 턱선이 흐릴 때) 줄이 통째로 빠진다 — 이 쇼는 여섯 줄 틀이라 「둥글고 반듯한 지각」(가운데 칸)으로 채운다(검토 S1-26).
 *  잰 값이 없을 때 face-reading.ts 의 chinOf 가 가운데 칸을 고르는 것과 같은 풀이 · 같은 녹음 */
const CHIN_FALLBACK: Pick<Verdict, 'label' | 'reading' | 'minus'> & { type?: undefined; short?: undefined } = {
  label: '둥글고 반듯한 지각',
  reading: '턱이 둥글고 반듯해요. 턱은 말년의 터전과 집안을 보는 자리인데, 둥글고 반듯하면 그 터가 고르고 편안하다고 봐요. 그래서 나이 들수록 집안이 화목하고 마음 편한 날이 많아요.',
  minus: '편안함을 좋아해, 새로운 도전 앞에서 머뭇거리기 쉬워요.',
}
const tagOf = (v: Pick<Verdict, 'type' | 'label' | 'short'>) => (v.type ? `${v.type.hanja} ${v.type.ko}` : `${v.short ? `${v.short} ` : ''}${v.label}`)
/** 원래 풀이 문단 → 한 줄(생김새 「눈이 ~해요.」 + 「그래서 ~해요.」 + 아쉬운 점). 문장은 원래 로봇판 결과 책과 같아 녹음도 같다.
 *  2026-12-13 사용자: 「그래서」로 바로 시작하면 부자연스럽다 — 「눈이 ~해요. 그래서 ~해요.」 꼴로. 가운데 법칙 풀이 문장(「턱은 말년의 터전…」)은 뺀다 */
type Basis = { why?: string[]; classic?: { text: string; ko?: string; src: string } }
function bookRow(prog: 'face' | 'palm', part: string, name: string, tag: string, reading: string, minus?: string, basis: Basis = {}): ShowRow {
  const said = readOf(reading)
  const all = said.filter((t) => !t.startsWith('다만'))
  const so = all.filter((t) => t.startsWith('그래서'))
  const main = so.length && all[0] !== so[so.length - 1] ? [all[0], so[so.length - 1]] : all.slice(0, 2)
  const but = minus ?? said.find((t) => t.startsWith('다만'))
  // 2026-12-13 사용자: 「손금 보는 원리가 반영된 게 맞나 — 퀄이 떨어진 것 같다」 → 말로 읽지 않는 가운데 문장(「엄지는 뜻을 세우는 힘을 보는 자리인데 …」)과
  // 잰 값 · 원전 구절을 근거로 함께 보여 준다(녹음은 12/17 크레딧 뒤에 정한다)
  const law = sentencesOf(reading).filter((t) => !main.includes(t) && !t.startsWith('다만') && t !== but).join(' ') || undefined
  // 관상 첫 문장(생김새)은 눈에 그려지는 말로 바꿔 보여 주고 읽는다(FACE_LOOK, 2026-12-13 사용자)
  if (prog === 'face' && FACE_LOOK[main[0]]) main[0] = FACE_LOOK[main[0]]
  return {
    part, name, type: tag, tag, text: main.join(' '), key: `${prog}-${part}`, say: main.map(sayKey), sayText: main, minus: but ? { key: sayKey(but), text: but } : undefined,
    law, why: basis.why?.filter(Boolean), classic: basis.classic,
  }
}
const faceRow = (part: string, name: string, tag: string, reading: string, minus?: string, basis?: Basis) => bookRow('face', part, name, tag, reading, minus, basis)
export function faceRowsOf(r: FaceReport): ShowRow[] {
  const verdict: Record<string, (Pick<Verdict, 'type' | 'label' | 'short' | 'reading' | 'minus'> & Basis) | null> = { brow: r.offices.brow, yintang: r.yintang, eye: r.offices.eye, nose: r.offices.nose, mouth: r.offices.mouth, chin: r.chin }
  return FACE_ROWS.flatMap(([part, name]) => {
    if (part === 'shape') return [faceRow(part, name, `${r.shape.zi} ${r.shape.ko}`, r.shape.reading, r.shape.minus, r.shape)]
    const v = verdict[part] ?? (part === 'chin' ? CHIN_FALLBACK : null)
    return v ? [faceRow(part, name, tagOf(v), v.reading, v.minus, v as Basis)] : []
  })
}
export function faceShow(v: Measures, problems: string[] = []): ShowResult {
  // 궁(宮)은 손님이 고르는 것이라 이 쇼에서는 쓰지 않는다(아무거나 넣어 둔다)
  const r = faceReportOf({ measure: { values: v, problems } as Parameters<typeof faceReportOf>[0]['measure'], palace: PALACES[0].id })
  const hero = r.hero.office === 'ear' ? 'eye' : r.hero.office
  const h = FACE_HERO[hero]
  return { kind: 'face', rows: faceRowsOf(r), title: h.name, sum: { key: `face-sum-${hero}`, text: h.sum }, wish: { key: `face-wish-${hero}`, text: h.wish } }
}

// ───────── 손금 ─────────
// 2026-12-12 검토 S1-28(「전부 차분하게」) — 관상처럼 원래 손금 풀이(palm-reading.ts)를 그대로 쓴다. 한 줄 = 생김새 + 「그래서」 + 아쉬운 점.
// 줄 차례(사진 번호 자리 part 는 그대로): 손 모양 · 엄지 · 생명선 · 두뇌선 · 감정선 · 운명선 · 새끼손가락. 종합은 원래처럼 가장 뚜렷한 손금으로.
const PALM_ROWS: [part: string, name: string][] = [['shape', '손 모양'], ['thumb', '엄지'], ['life', '생명선'], ['head', '두뇌선'], ['heart', '감정선'], ['fate', '운명선'], ['pinky', '새끼손가락']]
export function palmShow(measure: Pick<PalmMeasure, 'values' | 'hand' | 'count'>, fatePresent: boolean): ShowResult {
  const r = palmReportOf(measure, fatePresent)
  const of: Record<string, PalmVerdict | HandShape> = { shape: r.shape, thumb: r.fingers.thumb, life: r.lines.life, head: r.lines.head, heart: r.lines.heart, fate: r.lines.fate, pinky: r.fingers.little }
  const rows = PALM_ROWS.map(([part, name]) => {
    const v = of[part]
    const tag = 'element' in v ? `${v.hanja} ${v.ko}` : v.type
    return bookRow('palm', part, name, tag, v.reading, v.minus, v)
  })
  // 주인공 줄의 유형이 「차분한 감정선」 · 「아끼는 생명선」이면 그 유형의 종합(검토 S2-02 — 줄 풀이와 반대로 들리지 않게)
  const hk: PalmHeroKey = r.hero.key === 'heart-saturn' || r.hero.key === 'life-close' ? r.hero.key : r.hero.line
  const h = PALM_HERO[hk]
  return { kind: 'palm', rows, title: h.name, sum: { key: `palm-sum-${hk}`, text: h.sum }, wish: { key: `palm-wish-${hk}`, text: h.wish } }
}

// ───────── 아이돌 ─────────
export function idolShow(v: Measures): ShowResult {
  const pos = best({
    center: z(v, 'eyeOpen'), vocal: z(v, 'mouthW'), dancer: z(v, 'taper'), rapper: z(v, 'browTilt'),
    visual: -z(v, 'noseW') * 0.9, leader: v.upper != null ? z(v, 'upper') : z(v, 'foreheadCheek') * 0.8,
  }).type
  const ending = best({ round: z(v, 'eyeOpen'), sharp: z(v, 'eyeTilt'), soft: -z(v, 'eyeTilt') }).type
  // 콘셉트 — 얼굴이 어느 쪽으로도 두드러지지 않으면 몽환(은은하게 조화로운)
  const concept = best({ cute: -z(v, 'faceLW'), chic: (z(v, 'faceLW') + z(v, 'taper')) / 2, crush: z(v, 'jawCheek'), dreamy: 0.45 }).type
  const hair = foreheadOf(v).type
  const brow = browOf(v).type
  const fancam = brow === 'thick' || brow === 'up' ? 'thick' : brow === 'arch' ? 'arch' : 'light'
  const fan = best({ smile: z(v, 'mouthCorner'), calm: -z(v, 'mouthCorner') * 0.8, pout: z(v, 'lipFull') }).type
  const variety = best({ wide: z(v, 'noseW'), long: z(v, 'noseLen'), short: -z(v, 'noseLen') }).type
  const types: [string, string][] = [['pos', pos], ['ending', ending], ['concept', concept], ['hair', hair], ['fancam', fancam], ['fan', fan], ['variety', variety]]
  const rows = types.map(([part, type]) => row('idol', IDOL_PARTS, IDOL_PART_NAME, part, type))
  const s = IDOL_SUM[pos]
  return {
    kind: 'idol', rows, title: s.name, first: firstOf('idol', pos), sum: { key: `idol-sum-${pos}`, text: s.sum }, wish: { key: `idol-wish-${concept}`, text: IDOL_WISH[concept] },
    // AI 사진은 늘 원래 IDOL! 의 「음방 엔딩요정」 합성(2026-12-13 사용자) — 얼굴로 고른 콘셉트는 풀이 글에만
    choices: { concept: IDOL_PHOTO_CONCEPT, intensity: 'sparkle' },
  }
}

// ───────── 시대여행(LATER! — 10 · 20 · 30년 뒤) ─────────
// 줄 차례: 10년 뒤(광대 · 볼) → 눈가 → 20년 뒤(입) → 이마 → 30년 뒤(턱) → 눈썹 → 코. 종합은 관상처럼 가장 두드러진 부위로
export function laterShow(v: Measures): ShowResult {
  const cheek = cheekOf(v), eye = eyeOf(v), mouth = mouthOf(v), forehead = foreheadOf(v), jaw = jawOf(v), brow = browOf(v), nose = noseOf(v)
  const types: [string, string][] = [['y10', cheek.type], ['eye', eye.type], ['y20', mouth.type], ['forehead', forehead.type], ['y30', jaw.type], ['brow', brow.type], ['nose', nose.type]]
  // 해가 있는 줄의 꼬리표 = 「10년 뒤 · 광대」처럼 그 유형의 부위(검토 S2-11 — 늘 「볼」이 아니게)
  const rows = types.map(([part, type]) => {
    const r = row('later', LATER_PARTS, LATER_PART_NAME, part, type)
    return part.startsWith('y') ? { ...r, name: `${r.name} · ${r.tag.split(' · ')[0].split(' ').pop()}` } : r
  })
  // 종합 · 첫인상은 부위마다 하나라, 그 부위가 반대쪽 유형(좁은 이마 · 옅은 눈썹 · 부드러운 광대 · 작은 입)으로 두드러지면 고르지 않는다(검토 S2-12)
  const picks: [string, number][] = [
    ['forehead', forehead.type === 'narrow' ? -1 : forehead.score], ['brow', brow.type === 'light' ? -1 : brow.score], ['eye', eye.score], ['nose', nose.score],
    ['cheek', cheek.type === 'soft' ? -1 : cheek.score], ['mouth', mouth.type === 'small' ? -1 : mouth.score], ['jaw', jaw.score],
  ]
  const top = picks.reduce((a, b) => (b[1] > a[1] ? b : a))[0]
  const s = LATER_SUM[top]
  return { kind: 'later', rows, title: s.name, first: firstOf('later', top), sum: { key: `later-sum-${top}`, text: s.sum }, wish: { key: `later-wish-${top}`, text: s.wish } }
}

/** 얼굴을 못 쟀을 때(정면이 아님 등) — 모든 부위 보통 유형으로라도 결과를 낸다 */
export const EMPTY_MEASURES: Measures = {}
