// SBS 로봇 쇼(2026-12-12) — 잰 값 → 결과 한 장(부위 일곱 줄 + 종합 + 새해 바람). 계산만(DOM 없음, 시험 가능).
// 관상만은 원래 관상 풀이(face-reading.ts)를 그대로 쓴다 — 아래 「관상」.
// 관상 · 아이돌 · 시대여행(LATER)은 얼굴 478점 비율(face-measure.ts, 기준값 face-norms.ts), 손금은 손 21점 + 손금 선(palm-measure.ts · palm-scan.ts).
// 부위마다 유형 후보의 점수(기준값에서 얼마나 벗어났나, z)를 매겨 가장 큰 유형을 고른다 — 값이 없으면 그 부위는 보통 유형.
// 종합은 가장 두드러진(점수가 큰) 부위의 유형으로, 새해 바람은 그 종합에 맞춰.
import type { Measures, MeasureId } from '@/lib/booth/programs/face-measure'
import { FACE_NORMS } from '@/lib/booth/programs/face-norms'
import type { PalmMeasure } from '@/lib/booth/programs/palm-measure'
import { palmReportOf, type HandShape, type PalmVerdict } from '@/lib/booth/programs/palm-reading'
import { binOf, faceReportOf, PALACES, type FaceReport, type Verdict } from '@/lib/booth/programs/face-reading'
import { readOf, sayKey, sentencesOf } from '@/app/booth/programs/robot-say'
import {
  FACE_FIX, FACE_HERO, FACE_LOOK, type FaceFixKey, PALM_HERO, IDOL_PART_NAME, LATER_PART_NAME, PALM_LOOK, type PalmHeroKey,
} from './lines'
import { MENT_ROUNDS, MENTS } from './ments'
import { CLOSINGS, PALM_TITLE, TELLINGS } from './readings-more'
import { THEME_OF } from './themes'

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
  /** 종합 별명(「불도저형」) — 시대여행은 없다(해마다 한 줄뿐) */
  title?: string
  /** 첫인상 한 줄 — 맨 앞에 읽는다(관상은 없다 — 첫 줄이 얼굴형) */
  first?: { key: string; text: string }
  /** 종합 · 새해 바람 — 시대여행은 없다 */
  sum?: { key: string; text: string }
  wish?: { key: string; text: string }
  /** 관상 — 풀이에 맞춘 보완법 한 문장(새해 바람 다음, 2026-12-13 발주처) */
  fix?: { key: string; text: string }
  /** 관상 · 손금 — 이 결과가 쓴 유형 열쇠들. 결과를 보여 주면 이것마다 한 번씩 센다(Told) */
  told?: string[]
  /** 관상 · 손금 — 유형마다 실제로 고른 벌 차례(같은 뜻을 피하느라 Told 보다 앞으로 건너뛰었을 수 있다). 기기는 최근 아홉까지 모아 Told.recent 로 돌려준다 */
  toldAt?: Record<string, number>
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
/** 멘트 고르기 — turn = 이 기기에서 그 체험(아이돌 · 시대여행)의 결과를 지금까지 몇 번 보여 줬나.
 *  자리(포지션 · 눈 · 얼굴형 … )마다 멘트가 열 벌이고, 자리마다 걸음(step — 10과 서로소)과 시작(from)이 달라 열 번 이어서 해도 같은 글이 없고
 *  짝도 판마다 바뀐다(2026-12-13 발주처 「적어도 세 번까지는 중복 없이」 → 사용자 「경우의 수를 확 늘려버려」).
 *  주제가 둘인 자리(눈 = 엔딩 요정 · 공항 패션)는 앞 다섯이 첫 주제, 뒤 다섯이 둘째 주제다 */
const SPIN: Record<string, [step: number, from: number]> = {
  pos: [1, 0], first: [3, 4], sum: [7, 2], wish: [9, 7],
  eye: [3, 0], shape: [7, 5], forehead: [1, 2], brow: [9, 8], mouth: [3, 6], nose: [7, 1],
  y10: [3, 0], y20: [7, 5], y30: [1, 7],
}
const at = (slot: string, turn: number) => (turn * SPIN[slot][0] + SPIN[slot][1]) % MENT_ROUNDS
/** 자리 하나의 멘트 — keys 는 주제마다의 유형 열쇠(한 개면 열 벌, 두 개면 다섯 벌씩) */
function mentOf(slot: string, turn: number, ...keys: string[]) {
  const i = at(slot, turn), per = MENT_ROUNDS / keys.length
  return MENTS[keys[Math.floor(i / per)]][i % per]
}
// ───────── 관상 · 손금 풀이 고르기 ─────────
/** 이 기기에서 그 유형을 지금까지 몇 번 말했나 — 같은 유형의 손님이 이어서 와도 앞사람과 다른 벌을 듣는다(2026-12-14 사용자: 「여러 명이 했을 때 중복으로 나온다」).
 *  판마다 세는 아이돌과 달리 유형마다 센다 — 유형이 같을 때만 겹치므로, 같은 유형이 벌 수만큼 이어서 와야 처음 것이 다시 나온다 */
export type Told = ((id: string) => number) & {
  /** 그 유형에서 최근에 실제로 고른 벌 차례들(ShowResult.toldAt 을 기기가 최근 아홉까지 모아 둔 것) — 같은 뜻을 피하느라 건너뛰어도 최근 벌은 다시 고르지 않게 */
  recent?: (id: string) => number[]
}
const NEVER: Told = () => 0
/** 풀이 한 벌 — 한 바퀴 돌 때마다 생김새 문장만 한 칸씩 밀려 짝이 바뀐다(생김새는 유형이 같으면 어느 벌과도 맞다) */
export function tellingOf(id: string, first: { look: string; so: string; minus: string } | null, n: number, at = n, lookAt?: number) {
  const list = [...(first ? [first] : []), ...(TELLINGS[id] ?? [])], k = list.length
  const i = n % k, lap = Math.floor(n / k), j = at % k
  // 생김새는 차례(n)대로(lookAt 이 있으면 그 자리 — 최근 생김새를 피해 고른 것), 「그래서」 · 아쉬운 점은 고른 벌(at — 같은 뜻을 피해 건너뛴 자리)
  return { look: list[(lookAt ?? i + lap) % k].look, so: list[j].so, minus: list[j].minus }
}
/** 생김새 자리 — 차례 자리(한 바퀴마다 한 칸씩 밀린다)에서 시작해, 그 유형에서 최근 k-1 번 안에 쓴 생김새는 건너뛴다(기기가 <유형>~look 으로 모은다) */
function lookAtOf(id: string, k: number, n: number, recent?: Told['recent']) {
  const want = (n % k + Math.floor(n / k)) % k
  const r = (recent?.(`${id}~look`) ?? []).map((x) => x % k).slice(-(k - 1))
  for (let d = 0; d < k; d++) if (!r.includes((want + d) % k)) return (want + d) % k
  return want
}
/** 한 결과의 벌 고르기 — 1차로 줄마다 후보(벌마다 뜻 갈래)를 모으고(plan 없음), 풀어서(solvePicks) 2차에 그 벌로 줄을 만든다 */
export interface Picked { plan?: Record<string, number>; recent?: Told['recent']; cands: { id: string; k: number; opts: { so?: string; minus?: string; age?: number }[] }[]; at: Record<string, number> }
export const newPicked = (plan?: Record<string, number>, recent?: Told['recent']): Picked => ({ plan, recent, cands: [], at: {} })
/** 풀이 한 벌 고르기 — 차례(n)에서 d 칸 앞으로. 2026-12-15 SBS 작가: 「관상에서 약간 서로 비슷한 말이 있더라구요」 — 글자는 달라도
 *  같은 뜻(「속마음을 말 못 해요」 · 「믿음을 얻어요」 …)이 한 장에 두세 번 나왔다. 그래서 한 장 안에서 뜻 갈래(themes.ts)가 겹치지 않게 d 를 고른다 */
export function pickTelling(id: string, first: { look: string; so: string; minus: string } | null, n: number, used?: Picked) {
  if (used && !used.plan) {
    const k = Math.max(1, (first ? 1 : 0) + (TELLINGS[id]?.length ?? 0))
    // 그 벌을 몇 손님 전에 썼나(1 = 바로 앞) — 기기가 유형마다 최근 고른 벌을 모아 둔다
    const recent = (used.recent?.(id) ?? []).map((x) => x % k)
    const ageOf = (j: number) => { const i = recent.lastIndexOf(j); return i < 0 ? undefined : recent.length - i }
    used.cands.push({ id, k, opts: Array.from({ length: k }, (_, d) => { const t = tellingOf(id, first, n, n + d); return { so: THEME_OF[sayKey(t.so)], minus: THEME_OF[sayKey(t.minus)], age: ageOf((n + d) % k) } }) })
  }
  const d = used?.plan?.[id] ?? 0
  const k = Math.max(1, (first ? 1 : 0) + (TELLINGS[id]?.length ?? 0)), look = used ? lookAtOf(id, k, n, used.recent) : undefined
  if (used) { used.at[id] = n + d; used.at[`${id}~look`] = look! }
  return tellingOf(id, first, n, n + d, look)
}
/** 줄마다 d 고르기 — ① 이 기기에서 그 유형의 벌을 한 바퀴 다 쓰기 전에는 쓴 벌을 다시 고르지 않고(써야 하면 가장 오래전 것),
 *  ② 그다음 한 장 안에서 겹치는 뜻이 가장 적게(아쉬운 점 겹침은 귀에 더 걸려 두 배로 친다), ③ 같으면 덜 건너뛰게.
 *  2026-12-15 열 명 시험 — 최근 셋만 피할 때는 흔한 유형(둥근 턱 · 범의 코 · 손금 가운데 유형)에서 같은 문장이 돌아왔다 */
export function solvePicks(cands: Picked['cands']): Record<string, number> {
  let best = Infinity, bestPlan: number[] = []
  const pick: number[] = [], so = new Map<string, number>(), mi = new Map<string, number>()
  const add = (m: Map<string, number>, x: string | undefined, v: number) => { if (x) m.set(x, (m.get(x) ?? 0) + v) }
  let steps = 0
  const go = (i: number, cost: number) => {
    if (cost >= best || ++steps > 200000) return
    if (i === cands.length) { best = cost; bestPlan = [...pick]; return }
    cands[i].opts.forEach((o, d) => {
      const c = cost + d + (o.age !== undefined && o.age < cands[i].k ? 500 + (cands[i].k - o.age) * 10 : 0) + (o.so && so.get(o.so) ? 100 : 0) + (o.minus && mi.get(o.minus) ? 200 : 0)
      pick.push(d); add(so, o.so, 1); add(mi, o.minus, 1)
      go(i + 1, c)
      pick.pop(); add(so, o.so, -1); add(mi, o.minus, -1)
    })
  }
  go(0, 0)
  return Object.fromEntries(cands.map((c, i) => [c.id, bestPlan[i] ?? 0]))
}
/** 종합 · 새해 바람 · 보완법 고르기 — 그 열쇠의 벌을 한 바퀴 다 쓰기 전엔 쓴 벌을 다시 고르지 않고(써야 하면 가장 오래전 것),
 *  openId 가 있으면 첫마디(종합의 「종합하면 …」 · 「모두 더해 보면 …」 — 주인공이 달라도 벌 차례가 같다)도 앞 손님들과 다르게. 고른 차례는 at 에 적는다(기기가 최근 아홉을 모은다).
 *  2026-12-15 열 명 시험 — 차례만 돌릴 때는 다른 주인공끼리 같은 첫마디, 한 주인공이 여섯 번 넘게 오면 같은 문장이 나왔다 */
function closingPick(key: string, first: string | undefined, told: Told, at: Record<string, number>, openId?: string) {
  const list = [...(first ? [{ key, text: first }] : []), ...(CLOSINGS[key] ?? []).map((text, i) => ({ key: `${key}-${i + 2}`, text }))], k = list.length
  const ageIn = (id: string, j: number, mod: number) => { const r = (told.recent?.(id) ?? []).map((x) => x % mod); const i = r.lastIndexOf(j); return i < 0 ? Infinity : r.length - i }
  const n = told(key) % k
  let best = 0, bestCost = Infinity
  for (let d = 0; d < k; d++) {
    const j = (n + d) % k, a = ageIn(key, j, k), o = openId ? ageIn(openId, j, 1000) : Infinity
    const cost = d + (a < k ? 1000 - a : 0) + (o < 6 ? 100 - o : 0)
    if (cost < bestCost) { bestCost = cost; best = j }
  }
  at[key] = best
  if (openId) at[openId] = best
  return list[best]
}
/** 종합 · 새해 바람 · 보완법 한 벌 — 첫째 벌 열쇠는 그대로, 둘째부터 <열쇠>-2 … */
export function closingOf(key: string, first: string | undefined, n: number, shift = 0) {
  const list = [...(first ? [{ key, text: first }] : []), ...(CLOSINGS[key] ?? []).map((text, i) => ({ key: `${key}-${i + 2}`, text }))]
  return list[(n + Math.floor(n / list.length) * shift) % list.length]
}
/** 관상 별명 꼴 — 2026-12-15 열 명 시험: 별명이 유형 이름 하나뿐이라 열 명이면 21% 손님이 앞사람과 같은 별명 */
const josa = (w: string, a: string, b: string) => ((w.charCodeAt(w.length - 1) - 0xac00) % 28 ? a : b)
const FACE_TITLES: ((ko: string) => string)[] = [
  (k) => `${k}${josa(k, '을', '를')} 지닌 상`, (k) => `${k}${josa(k, '이', '가')} 빛나는 상`, (k) => `${k}${josa(k, '을', '를')} 타고난 상`, (k) => `${k}${josa(k, '이', '가')} 이끄는 상`,
  (k) => `${k}${josa(k, '을', '를')} 품은 상`, (k) => `${k}${josa(k, '이', '가')} 돋보이는 상`, (k) => `${k}${josa(k, '이', '가')} 복을 여는 상`, (k) => `${k}${josa(k, '이', '가')} 앞서는 상`,
]
const row = (part: string, name: string, type: string, m: { key: string; text: string; tag?: string }): ShowRow => ({ part, name, type, tag: m.tag!, text: m.text, key: m.key })

// ───────── 얼굴 부위 유형(관상 · 아이돌 · 시대여행이 같이 쓴다) ─────────
function foreheadOf(v: Measures) {
  // 머리선을 못 찾으면 상정(upper)이 없다 — 이마 · 광대 너비로
  const s = v.upper != null ? z(v, 'upper') : z(v, 'foreheadCheek')
  return s > 0.7 ? { type: 'wide', score: s } : s < -0.7 ? { type: 'narrow', score: -s } : { type: 'mid', score: 0 }
}
const browOf = (v: Measures) => best({
  thick: (z(v, 'browDense') + z(v, 'browLen')) / 2, up: z(v, 'browTilt'), arch: z(v, 'browArch'), light: -(z(v, 'browDense') + z(v, 'browLen')) / 2,
})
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
/** 원래 벌을 쓰지 않는 유형 — 떨어져 시작하는 완만한 두뇌선(원래 아쉬운 점 「결정이 늦어질 때가 있어요」가 근거 칸의 「결정을 빨리 내리는 편」과 어긋난다) */
const NO_FIRST = new Set(['head-gentle-apart'])
type Basis = { why?: string[]; classic?: { text: string; ko?: string; src: string } }
function bookRow(prog: 'face' | 'palm', id: string, n: number, part: string, name: string, tag: string, reading: string, minus?: string, basis: Basis = {}, used?: Picked): ShowRow {
  const said = readOf(reading)
  const all = said.filter((t) => !t.startsWith('다만'))
  const so = all.filter((t) => t.startsWith('그래서'))
  const main = so.length && all[0] !== so[so.length - 1] ? [all[0], so[so.length - 1]] : all.slice(0, 2)
  const but = minus ?? said.find((t) => t.startsWith('다만'))
  // 2026-12-13 사용자: 「손금 보는 원리가 반영된 게 맞나 — 퀄이 떨어진 것 같다」 → 말로 읽지 않는 가운데 문장(「엄지는 뜻을 세우는 힘을 보는 자리인데 …」)과
  // 잰 값 · 원전 구절을 근거로 함께 보여 준다(녹음은 12/17 크레딧 뒤에 정한다)
  const law = sentencesOf(reading).filter((t) => !main.includes(t) && !t.startsWith('다만') && t !== but).join(' ') || undefined
  // 첫 문장(생김새)은 눈에 그려지는 말로 바꿔 보여 주고 읽는다(FACE_LOOK · PALM_LOOK, 2026-12-13 사용자 · 발주처)
  main[0] = (prog === 'face' ? FACE_LOOK : PALM_LOOK)[main[0]] ?? main[0]
  // 유형(법칙 · 잰 값 · 옛 책)은 그대로 두고, 말하는 문장만 여러 벌 가운데 하나로(readings-more.ts)
  const t = pickTelling(id, NO_FIRST.has(id) ? null : { look: main[0], so: main[1], minus: but! }, n, used)
  main.splice(0, 2, t.look, t.so)
  return {
    part, name, type: tag, tag, text: main.join(' '), key: `${prog}-${part}`, say: main.map(sayKey), sayText: main, minus: { key: sayKey(t.minus), text: t.minus },
    law, why: basis.why?.filter(Boolean), classic: basis.classic,
  }
}
type FaceVerdict = Pick<Verdict, 'type' | 'label' | 'short' | 'reading' | 'minus'> & Basis
/** 관상 유형 열쇠(readings-more.ts TELLINGS) — 얼굴형은 글자, 턱은 이름, 나머지는 한자 유형(없으면 짧은 한자) */
const faceId = (part: string, v: Pick<FaceVerdict, 'type' | 'label' | 'short'>) => `${part}-${part === 'chin' ? v.label : v.type?.hanja ?? v.short}`
/** 1차로 후보를 모으고 풀어서, 2차에 고른 벌로 만든다(같은 뜻이 한 장에 두 번 나오지 않게, pickTelling) */
function twoPass<T>(build: (used: Picked) => T, recent?: Told['recent']): [T, Record<string, number>] {
  const probe = newPicked(undefined, recent)
  build(probe)
  const used = newPicked(solvePicks(probe.cands), recent)
  return [build(used), used.at]
}
/** 두 번 지어도 같은 차례가 나오게 — 유형마다 처음 물은 값을 쓴다 */
const once = (told: Told): Told => { const seen = new Map<string, number>(); return Object.assign((id: string) => { if (!seen.has(id)) seen.set(id, told(id)); return seen.get(id)! }, { recent: told.recent }) }
export function faceRowsOf(r: FaceReport, told0: Told = NEVER): { rows: ShowRow[]; ids: string[]; at: Record<string, number> } {
  const told = once(told0)
  const [out, at] = twoPass((used) => faceRowsWith(r, told, used), told.recent)
  return { ...out, at }
}
function faceRowsWith(r: FaceReport, told: Told, used: Picked): { rows: ShowRow[]; ids: string[] } {
  const verdict: Record<string, FaceVerdict | null> = { brow: r.offices.brow, eye: r.offices.eye, nose: r.offices.nose, mouth: r.offices.mouth, chin: r.chin ?? CHIN_FALLBACK }
  const ids: string[] = []
  const rows = FACE_ROWS.flatMap(([part, name]) => {
    const v = verdict[part]
    if (part !== 'shape' && !v) return []
    const id = part === 'shape' ? `shape-${r.shape.zi}` : faceId(part, v!)
    ids.push(id)
    return [part === 'shape' ? bookRow('face', id, told(id), part, name, `${r.shape.zi} ${r.shape.ko}`, r.shape.reading, r.shape.minus, r.shape, used) : bookRow('face', id, told(id), part, name, tagOf(v!), v!.reading, v!.minus, v!, used)]
  })
  return { rows, ids }
}
/** 이마 · 머리 — 사진의 머리카락 분할로(face-scan.ts). bangs 앞머리가 이마를 덮었다 · seen 이마가 드러났다 · none 머리털 선을 못 찾았다(민머리 · 모자) */
export type FaceHair = 'bangs' | 'seen' | 'none'
/** 보완법 하나 — 주인공 관은 빼고(종합이 「눈썹이 가장 뚜렷한 상」이라고 칭찬한 바로 뒤에 「눈썹이 짤막한 편이니」로 깎지 않게, 검토 S4-01) 약하게 본 부위 가운데 값이 분포 끝에 가장 가까운 것. 이마를 덮은 앞머리는 누구 눈에나 보이는 것이라 먼저다. 없으면 주인공 관의 것 */
function faceFixOf(r: FaceReport, v: Measures, hero: keyof typeof FACE_HERO, hair: FaceHair): FaceFixKey {
  const far = (id: MeasureId) => (v[id] == null ? 0 : binOf(id, v[id]!).extreme)
  const cands: [FaceFixKey, number][] = []
  if (hair === 'bangs') return 'forehead'
  if (r.offices.brow.weak && hero !== 'brow') cands.push(['brow-short', far('browLen')])
  // 머리털 선이 없으면(민머리 · 모자) 머리 모양 이야기를 하지 않는다
  if (r.yintang.weak) cands.push([hair === 'none' ? 'hero-brow' : 'yintang', far('yintang')])
  if (r.offices.nose.weak && hero !== 'nose') cands.push(['nose-small', far('noseW')])
  if (r.offices.mouth.weak && hero !== 'mouth') cands.push(r.offices.mouth.label === '곧게 다문 입' ? ['mouth-down', far('mouthCorner')] : ['mouth-small', far('mouthW')])
  if (r.chin?.weak) cands.push(['chin-slim', far('jawCheek')])
  return cands.length ? cands.reduce((a, c) => (c[1] > a[1] ? c : a))[0] : `hero-${hero}`
}
export function faceShow(v: Measures, problems: string[] = [], hair: FaceHair = v.upper != null ? 'seen' : 'none', told: Told = NEVER): ShowResult {
  // 궁(宮)은 손님이 고르는 것이라 이 쇼에서는 쓰지 않는다(아무거나 넣어 둔다)
  const r = faceReportOf({ measure: { values: v, problems } as Parameters<typeof faceReportOf>[0]['measure'], palace: PALACES[0].id })
  const hero = r.hero.office === 'ear' ? 'eye' : r.hero.office
  const h = FACE_HERO[hero]
  const fix = faceFixOf(r, v, hero, hair)
  const { rows, ids, at } = faceRowsOf(r, told)
  const sumId = `face-sum-${hero}`, wishId = `face-wish-${hero}`, fixId = `face-fix-${fix}`
  // 별명은 주인공 관의 유형으로(「봉황의 눈을 지닌 상」) — 관 이름 넷(감찰관이 맑은 상 …)만으로는 여럿이 볼 때 금방 겹친다.
  // 같은 유형이 이어 오면 꼴을 바꾼다(FACE_TITLES — 화면 · 인쇄 글만이라 녹음 없음)
  const ko = r.offices[hero].type?.ko, titleId = `face-title-${ko ?? hero}`
  const title = ko ? FACE_TITLES[told(titleId) % FACE_TITLES.length](ko) : h.name
  // 종합 첫마디(「종합하면 …」 · 「모두 더해 보면 …」 …)는 주인공 관이 달라도 같은 차례라, 앞 손님들과 다른 첫마디로(closingPick)
  return {
    kind: 'face', rows, title, sum: closingPick(sumId, h.sum, told, at, 'face-sum-open'), wish: closingPick(wishId, h.wish, told, at), fix: closingPick(fixId, FACE_FIX[fix], told, at),
    told: [...ids, sumId, wishId, fixId, titleId], toldAt: at,
  }
}

// ───────── 손금 ─────────
// 2026-12-12 검토 S1-28(「전부 차분하게」) — 관상처럼 원래 손금 풀이(palm-reading.ts)를 그대로 쓴다. 한 줄 = 생김새 + 「그래서」 + 아쉬운 점.
// 줄 차례(사진 번호 자리 part 는 그대로): 손 모양 · 엄지 · 생명선 · 두뇌선 · 감정선 · 운명선 · 새끼손가락. 종합은 원래처럼 가장 뚜렷한 손금으로.
const PALM_ROWS: [part: string, name: string][] = [['shape', '손 모양'], ['thumb', '엄지'], ['life', '생명선'], ['head', '두뇌선'], ['heart', '감정선'], ['fate', '운명선'], ['pinky', '새끼손가락']]
export function palmShow(measure: Pick<PalmMeasure, 'values' | 'hand' | 'count'>, fatePresent: boolean, told0: Told = NEVER): ShowResult {
  const told = once(told0)
  const r = palmReportOf(measure, fatePresent)
  const of: Record<string, PalmVerdict | HandShape> = { shape: r.shape, thumb: r.fingers.thumb, life: r.lines.life, head: r.lines.head, heart: r.lines.heart, fate: r.lines.fate, pinky: r.fingers.little }
  const ids: string[] = []
  const [rows, at] = twoPass((used) => { ids.length = 0; return PALM_ROWS.map(([part, name]) => {
    const v = of[part]
    const tag = 'element' in v ? `${v.hanja} ${v.ko}` : v.type
    // 완만한 두뇌선은 생명선과 붙어 시작하나로 한 번 더 나눈다(palm-reading.ts headOf 와 같은 문턱)
    const id = v.key === 'head-gentle' ? `head-gentle-${(measure.values.joined ?? 0) >= 0.06 ? 'joined' : 'apart'}` : v.key
    ids.push(id)
    return bookRow('palm', id, told(id), part, name, tag, v.reading, v.minus, v, used)
  }) }, told.recent)
  // 주인공 줄의 유형이 「차분한 감정선」 · 「아끼는 생명선」이면 그 유형의 종합(검토 S2-02 — 줄 풀이와 반대로 들리지 않게)
  // 두뇌선은 곧은 선(셈) · 기운 선(상상)도 따로 말한다 — 종합의 절반이 두뇌선이다
  const own = ['heart-saturn', 'life-close', 'head-straight', 'head-moon'].includes(r.hero.key) ? r.hero.key : r.hero.line
  const h = PALM_HERO[own as PalmHeroKey] as (typeof PALM_HERO)[PalmHeroKey] | undefined
  const sumId = `palm-sum-${own}`, wishId = `palm-wish-${own}`
  // 별명은 주인공 손금마다 네 벌(PALM_TITLE — 화면 · 인쇄 글만), 종합 첫마디는 관상처럼 앞 손님들과 다르게
  const titles = PALM_TITLE[r.hero.key], titleId = `palm-title-${r.hero.key}`
  const title = titles ? titles[told(titleId) % titles.length] : PALM_HERO[r.hero.line].name
  return { kind: 'palm', rows, title, sum: closingPick(sumId, h?.sum, told, at, 'palm-sum-open'), wish: closingPick(wishId, h?.wish, told, at), told: [...ids, sumId, wishId, ...(titles ? [titleId] : [])], toldAt: at }
}

// ───────── 아이돌 ─────────
/** 얼굴 자리마다 주제 둘 — 같은 부위를 다른 이야기로(2026-12-13) */
const IDOL_TOPICS: Record<string, [string, string]> = { eye: ['ending', 'air'], shape: ['concept', 'goods'], forehead: ['hair', 'train'], brow: ['fancam', 'ad'], mouth: ['fan', 'live'], nose: ['variety', 'dorm'] }
const eyeOf = (v: Measures) => best({ round: z(v, 'eyeOpen'), sharp: z(v, 'eyeTilt'), soft: -z(v, 'eyeTilt') }).type
/** 눈썹 세 유형 — 짙다(치켜 올라간 것도) · 둥글다 · 옅다 */
const browThree = (v: Measures) => { const b = browOf(v).type; return b === 'thick' || b === 'up' ? 'thick' : b === 'arch' ? 'arch' : 'light' }
export function idolShow(v: Measures, turn = 0): ShowResult {
  const pos = best({
    center: z(v, 'eyeOpen'), vocal: z(v, 'mouthW'), dancer: z(v, 'taper'), rapper: z(v, 'browTilt'),
    visual: -z(v, 'noseW') * 0.9, leader: v.upper != null ? z(v, 'upper') : z(v, 'foreheadCheek') * 0.8,
  }).type
  // 콘셉트 — 얼굴이 어느 쪽으로도 두드러지지 않으면 몽환(은은하게 조화로운)
  const concept = best({ cute: -z(v, 'faceLW'), chic: (z(v, 'faceLW') + z(v, 'taper')) / 2, crush: z(v, 'jawCheek'), dreamy: 0.45 }).type
  const types: Record<string, string> = {
    eye: eyeOf(v), shape: concept, forehead: foreheadOf(v).type, brow: browThree(v),
    mouth: best({ smile: z(v, 'mouthCorner'), calm: -z(v, 'mouthCorner') * 0.8, pout: z(v, 'lipFull') }).type,
    nose: best({ wide: z(v, 'noseW'), long: z(v, 'noseLen'), short: -z(v, 'noseLen') }).type,
  }
  const rows = [row('pos', IDOL_PART_NAME.pos, pos, mentOf('pos', turn, `idol-pos-${pos}`))]
  for (const [slot, topics] of Object.entries(IDOL_TOPICS)) {
    const m = mentOf(slot, turn, ...topics.map((t) => `idol-${t}-${types[slot]}`))
    const part = m.key.split('-')[1]
    rows.push(row(part, IDOL_PART_NAME[part], types[slot], m))
  }
  const first = mentOf('first', turn, `idol-first-${pos}`), sum = mentOf('sum', turn, `idol-sum-${pos}`), wish = mentOf('wish', turn, `idol-wish-${concept}`)
  return {
    kind: 'idol', rows, title: sum.name!, first: { key: first.key, text: first.text }, sum: { key: sum.key, text: sum.text }, wish: { key: wish.key, text: wish.text },
    // AI 사진은 늘 원래 IDOL! 의 「음방 엔딩요정」 합성(2026-12-13 사용자) — 얼굴로 고른 콘셉트는 풀이 글에만
    choices: { concept: IDOL_PHOTO_CONCEPT, intensity: 'sparkle' },
  }
}

// ───────── 시대여행(LATER! — 10 · 20 · 30년 뒤) ─────────
// 해마다 한 줄 — 10년 뒤(광대 · 볼 / 눈), 20년 뒤(입 / 이마), 30년 뒤(턱 / 눈썹). 2026-12-13 사용자: 「그냥 10년 20년 30년 뒤 설명만 나오게 해」
export function laterShow(v: Measures, turn = 0): ShowResult {
  const keys: Record<string, [string, string]> = {
    y10: [cheekOf(v).type, `eye-${eyeOf(v)}`], y20: [mouthOf(v).type, `fore-${foreheadOf(v).type}`], y30: [jawOf(v).type, `brow-${browThree(v)}`],
  }
  return { kind: 'later', rows: Object.entries(keys).map(([y, types]) => { const m = mentOf(y, turn, ...types.map((t) => `later-${y}-${t}`)); return row(y, LATER_PART_NAME[y], types[MENTS[`later-${y}-${types[0]}`].includes(m) ? 0 : 1], m) }) }
}

/** 얼굴을 못 쟀을 때(정면이 아님 등) — 모든 부위 보통 유형으로라도 결과를 낸다 */
export const EMPTY_MEASURES: Measures = {}
