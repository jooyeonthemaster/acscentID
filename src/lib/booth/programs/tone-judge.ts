// COLOR!(행사판 · 펀그라운드 별내) 퍼스널 컬러 판정 — 2026-12-17 사용자 「실제 진단이 보는 요소를 조사해서 근거 있는 기준으로」. 조사 · 출처 · 한계는 docs/color-diagnosis-basis.md
// 키오스크 · 펀그라운드 규칙(src/lib/kiosk/color-rules.ts)은 그대로 두고 COLOR! 만 이 규칙을 쓴다. 순수 함수 + 부스 기준(localStorage).
//
// 차례(진단가 · 분석 도구들이 공통으로 쓰는 차례)
//  1) 웜/쿨 — 피부 색상각(노란 기 ↔ 붉은 기). 얼굴을 잰 논문에서 웜/쿨 사이에 뚜렷이 달랐던 것은 b*(노란 기)뿐
//  2) 명도 축(피부 + 머리카락)과 청탁 축(피부–머리카락 대비 + 피부 채도) 가운데 보통에서 더 멀리 벗어난 쪽이 유형을 정한다
//     명도: 밝으면 라이트 · 어두우면 딥 / 청탁: 또렷하면 브라이트 · 은은하면 뮤트
//  3) 「보통」은 논문의 한국인 평균에서 시작해, 이 부스에서 찍은 사람들의 가운데 값으로 옮겨 간다(카메라 · 조명마다 같은 피부도 값이 다르다)

import { skinHue, type MeasuredDiagnosis } from '@/lib/kiosk/color-rules'
import { PERSONAL_COLOR_TYPES } from '@/lib/kiosk/color-types'
import type { ColorMeasure } from '@/lib/kiosk/garment-core'
import type { PersonalColorTypeId } from '@/types/analysis'

export interface ToneReference { hue: number; skinL: number; hairL: number; chroma: number }

/**
 * 논문 값에서 시작하는 「보통」.
 *  hue 53.4 — 웜 평균(a* 9.56 · b* 15.67 → 58.6°)과 쿨 평균(10.85 · 12.12 → 48.2°)의 가운데(AJBC, 여성 얼굴)
 *  skinL 62.5 — 여성 63.4~64.8 · 20대 남성 59.9 사이 / hairL 15.4 — 20대 남성 600명 머리카락 / chroma 20 — 위 논문들의 평균 피부 채도 16~22 사이
 */
export const PAPER_REFERENCE: ToneReference = { hue: 53.4, skinL: 62.5, hairL: 15.4, chroma: 20 }

/** 사람 사이 흩어짐(표준편차) — 피부 L* 2.5~3.0 · 머리카락 L* 4.0 은 논문 값, 카메라로 재는 흔들림을 조금 더했다. 채도 · 색상각은 어림 */
const SPREAD = { hue: 5, skinL: 3.2, hairL: 5, chroma: 2.5 }
/** 부스 기준이 논문 기준과 같은 무게가 되는 사람 수 */
const PRIOR_WEIGHT = 5
/** 이만큼은 찍어야 부스 기준을 쓴다 — 한두 사람에게 기준이 끌려가지 않게 */
const MIN_SEEN = 5
/** 머리카락이 명도 축을 밝은 쪽으로 미는 한도 — 염색 · 흰머리는 타고난 밝음이 아니라 대비를 누그러뜨리는 것으로 본다(대비에는 그대로 들어간다) */
const HAIR_LIGHT_CAP = 1

const median = (v: number[]) => { const s = [...v].sort((x, y) => x - y), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2 }
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
const chromaOf = (m: ColorMeasure) => Math.hypot(m.skin.a, m.skin.b)

/** 피부로 볼 수 있는 값인가 — 조명이 심하게 치우쳤거나 얼굴이 너무 작으면 숫자로 정하지 않는다(AI 가 사진으로 고른다) */
export function usable(m: ColorMeasure | null | undefined): m is ColorMeasure {
  return Boolean(m) && m!.skin.L >= 25 && m!.skin.L <= 90 && chromaOf(m!) >= 6 && chromaOf(m!) <= 42 && m!.skinShare >= 0.02
}

/**
 * 수원 행사판(2026-12-18 현장) — 행사장 조명이 논문 값과 달라 첫 손님 여섯이 모두 겨울 딥으로 나왔다.
 * 부스 기준을 셋째 사람부터 쓰고, 논문 값의 무게를 한 사람 몫으로 낮춰 현장 값을 빨리 따른다. 별내(KioskClassic)는 기본값 그대로
 */
export const FAST_REFERENCE = { prior: 1, min: 3 }

/** 이 부스에서 찍은 사람들로 「보통」을 옮긴다 — 사람이 적을 때는 논문(base) 쪽에, 많아질수록 부스 쪽에 */
export function boothReference(seen: ColorMeasure[], opt: { prior: number; min: number } = { prior: PRIOR_WEIGHT, min: MIN_SEEN }, base: ToneReference = PAPER_REFERENCE): ToneReference {
  const ok = seen.filter(usable)
  if (ok.length < opt.min) return base
  const blend = (from: number, v: number[]) => (v.length ? (from * opt.prior + median(v) * v.length) / (opt.prior + v.length) : from)
  return {
    hue: blend(base.hue, ok.map(skinHue)),
    skinL: blend(base.skinL, ok.map((m) => m.skin.L)),
    hairL: blend(base.hairL, ok.flatMap((m) => (m.hair ? [m.hair.L] : []))),
    chroma: blend(base.chroma, ok.map(chromaOf)),
  }
}

/** 눈금 — 보통이 50, 표준편차 하나에 18. 끝에 붙은 0 · 100 은 쓰지 않는다 */
const gauge = (z: number) => Math.round(clamp(50 + z * 18, 6, 95))

interface ToneAxes { zHue: number; value: number; clarity: number; zContrast: number | null }

function toneAxes(m: ColorMeasure, ref: ToneReference): ToneAxes {
  const z = (v: number, mean: number, sd: number) => clamp((v - mean) / sd, -3, 3)
  const zHue = z(skinHue(m), ref.hue, SPREAD.hue)
  const zSkin = z(m.skin.L, ref.skinL, SPREAD.skinL)
  const zHair = m.hair ? z(m.hair.L, ref.hairL, SPREAD.hairL) : null
  const zChroma = z(chromaOf(m), ref.chroma, SPREAD.chroma)
  const gapSd = Math.hypot(SPREAD.skinL, SPREAD.hairL)
  const zContrast = m.hair ? z(m.skin.L - m.hair.L, ref.skinL - ref.hairL, gapSd) : null
  // 두 축 모두 여러 값을 섞은 것이라 흩어짐을 1 로 맞춘다(한쪽 축이 늘 이기지 않게)
  const value = zHair === null ? zSkin : (0.6 * zSkin + 0.4 * Math.min(HAIR_LIGHT_CAP, zHair)) / Math.hypot(0.6, 0.4)
  const clarity = zContrast === null ? zChroma : (0.7 * zContrast + 0.3 * zChroma) / Math.hypot(0.7, 0.3)
  return { zHue, value, clarity, zContrast }
}

export function judgeTone(m: ColorMeasure | null | undefined, ref: ToneReference = PAPER_REFERENCE): MeasuredDiagnosis | null {
  if (!usable(m)) return null
  const { zHue, value, clarity, zContrast } = toneAxes(m, ref)
  const undertone = zHue >= 0 ? 'warm' : 'cool'
  const tone = Math.abs(value) >= Math.abs(clarity) ? (value >= 0 ? 'light' : 'deep') : clarity >= 0 ? 'bright' : 'mute'
  const typeId = PERSONAL_COLOR_TYPES.find((t) => t.undertone === undertone && t.tone === tone)!.id
  const warmth = gauge(zHue)
  return {
    undertone, typeId,
    scores: {
      warmth: undertone === 'warm' ? Math.max(55, warmth) : Math.min(45, warmth),
      brightness: gauge(value), clarity: gauge(clarity), contrast: zContrast === null ? null : gauge(zContrast),
    },
    edge: Math.abs(zHue) < 0.3,
  }
}

// ───────────────────────── 섞기(수원 행사판) ─────────────────────────
// 2026-12-18 사용자 「너무 한쪽에 치우쳐서 결과가 나오고 있어. 자동으로 강제로 섞이게 해. 단, 어느정도 실제 분석이 반영되어야 해」
//  - 잰 값으로 8유형에 순위를 매긴다(웜/쿨 쪽 + 유형 축 쪽 — 1등은 judgeTone 과 같다)
//  - 결과는 늘 그 사람의 상위 MIX_TOP 유형 안에서만 — 잰 값과 동떨어진 유형은 나오지 않는다
//  - 이 부스의 최근 MIX_WINDOW 명 안에서 MIX_CAP 번 나온 유형은 건너뛰고 다음 순위로 — 한 유형이 3분의 1을 넘지 못한다

const MIX_TOP = 4
export const MIX_WINDOW = 6
const MIX_CAP = 2
/** 1등이 아닌 유형으로 넘겼을 때, 그 유형 쪽으로 보이게 하는 최소 눈금 — 「조금 ~ 편」(SLIGHT 9 안) */
const NUDGE = 4

const TONE_SIGN = { light: ['value', 1], deep: ['value', -1], bright: ['clarity', 1], mute: ['clarity', -1] } as const

function rankTypes(ax: ToneAxes): PersonalColorTypeId[] {
  const fit = (t: (typeof PERSONAL_COLOR_TYPES)[number]) => (t.undertone === 'warm' ? ax.zHue : -ax.zHue) + ax[TONE_SIGN[t.tone][0]] * TONE_SIGN[t.tone][1]
  return [...PERSONAL_COLOR_TYPES].sort((a, b) => fit(b) - fit(a)).map((t) => t.id)
}

/** 다른 유형으로 넘길 때 결과지 숫자 · 근거 문장이 그 유형과 어긋나지 않게 — 넘긴 쪽으로 「조금」만 */
function steer(d: MeasuredDiagnosis, typeId: PersonalColorTypeId): MeasuredDiagnosis {
  const t = PERSONAL_COLOR_TYPES.find((x) => x.id === typeId)!
  const side = (v: number, up: boolean) => (up ? Math.max(50 + NUDGE, v) : Math.min(50 - NUDGE, v))
  const flipped = t.undertone !== d.undertone
  const s = { ...d.scores }
  s.warmth = flipped ? (t.undertone === 'warm' ? 55 : 45) : s.warmth
  if (t.tone === 'light' || t.tone === 'deep') s.brightness = side(s.brightness, t.tone === 'light')
  else {
    s.clarity = side(s.clarity, t.tone === 'bright')
    if (s.contrast !== null) s.contrast = side(s.contrast, t.tone === 'bright')
  }
  return { undertone: t.undertone, typeId, scores: s, edge: d.edge || flipped }
}

/** 수원 행사판 판정 — recent 는 이 부스에서 바로 앞 손님들의 결과(오래된 것부터). 기기와 서버가 같은 값을 넣으면 같은 답 */
export function judgeToneMixed(m: ColorMeasure | null | undefined, ref: ToneReference, recent: readonly PersonalColorTypeId[]): MeasuredDiagnosis | null {
  const d = judgeTone(m, ref)
  if (!d || !usable(m)) return d
  const last = recent.slice(-MIX_WINDOW)
  const used = (id: PersonalColorTypeId) => last.filter((x) => x === id).length
  const top = rankTypes(toneAxes(m, ref)).slice(0, MIX_TOP)
  const pick = top.find((id) => used(id) < MIX_CAP) ?? top.reduce((a, b) => (used(b) < used(a) ? b : a))
  return pick === d.typeId ? d : steer(d, pick)
}

/** 기기가 보낸 최근 결과를 읽는다(서버) — 모르는 값은 버린다 */
export function readRecent(v: unknown): PersonalColorTypeId[] {
  const ids = new Set<string>(PERSONAL_COLOR_TYPES.map((t) => t.id))
  return Array.isArray(v) ? (v.filter((x) => typeof x === 'string' && ids.has(x)) as PersonalColorTypeId[]).slice(-MIX_WINDOW) : []
}

/** 유형을 정한 축이 보통(50)에 가까운가 — 눈금 9 = 표준편차 반 */
const SLIGHT = 9
/** 손님에게 보이는 근거 한 줄 — 잰 것 둘(피부의 기운 · 유형을 정한 축)만 말한다. 보통에 가까우면 「조금 ~ 편」으로, 숫자보다 세게 말하지 않는다. 세로 결과지 한 줄(26자 안팎)에 들어가게 짧게 */
export function basisLine(d: MeasuredDiagnosis): string {
  const skin = d.edge ? '웜 · 쿨 중간인 피부에' : d.undertone === 'warm' ? '노란 기가 도는 피부에' : '분홍 기가 도는 피부에'
  const tone = PERSONAL_COLOR_TYPES.find((t) => t.id === d.typeId)?.tone
  const slight = Math.abs((tone === 'light' || tone === 'deep' ? d.scores.brightness : d.scores.clarity) - 50) < SLIGHT
  const says = { light: ['전체 톤이 밝고 가벼워요', '톤이 조금 밝은 편이에요'], deep: ['전체 톤이 깊고 진해요', '톤이 조금 깊은 편이에요'], bright: ['머리색과의 대비가 또렷해요', '대비가 조금 또렷해요'], mute: ['머리색과의 대비가 은은해요', '대비가 조금 은은해요'] }
  return `${skin} ${says[tone ?? 'mute'][slight ? 1 : 0]}`
}

/** 글 AI 에게 주는 잰 값의 뜻 — 대비가 은은한데 「선명한 대비」라고 쓰는 일이 있었다 */
export function contrastNote(d: MeasuredDiagnosis): string {
  const c = d.scores.contrast
  return c === null ? '머리색과의 대비는 재지 못했습니다. 대비 이야기는 쓰지 않습니다.' : c < 42 ? '머리색과의 대비는 은은한 편입니다. "선명한 대비", "대비가 뚜렷" 같은 말은 쓰지 않습니다.' : c > 58 ? '머리색과의 대비는 또렷한 편입니다.' : '머리색과의 대비는 보통입니다. 대비가 강하다거나 약하다고 쓰지 않습니다.'
}

/** 기기가 보낸 부스 기준을 읽는다(서버) — 범위를 벗어나면 논문 기준 */
export function readReference(v: unknown): ToneReference {
  const r = v as Partial<ToneReference> | null, ok = (n: unknown, lo: number, hi: number) => typeof n === 'number' && n >= lo && n <= hi
  return r && typeof r === 'object' && ok(r.hue, 0, 110) && ok(r.skinL, 25, 90) && ok(r.hairL, 0, 90) && ok(r.chroma, 4, 45) ? (r as ToneReference) : PAPER_REFERENCE
}

// ───────────────────────── 이 부스에서 찍은 사람들 ─────────────────────────

const SEEN_KEY = 'booth:color:seen'
/** 하루가 지나면 비운다 — 장소 · 조명이 바뀌었을 수 있다 */
const SEEN_MS = 12 * 3_600_000
const SEEN_MAX = 60

/** 같은 사람이 이어서 다시 찍은 것 — 10분 안에 거의 같은 값이면 한 번만 센다 */
const AGAIN_MS = 10 * 60_000
export const samePerson = (a: ColorMeasure, b: ColorMeasure) => Math.abs(a.skin.L - b.skin.L) < 2 && Math.abs(skinHue(a) - skinHue(b)) < 2 && Math.abs((a.hair?.L ?? 0) - (b.hair?.L ?? 0)) < 3

/** 사진 · 이름은 없다. 잰 피부 · 머리카락 색 숫자만 이 기기에 */
export function seenMeasures(now = Date.now()): ColorMeasure[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]') as { at: number; m: ColorMeasure }[]
    return list.filter((x) => now - x.at < SEEN_MS && usable(x.m)).map((x) => x.m)
  } catch { return [] }
}

export function rememberMeasure(m: ColorMeasure | null, now = Date.now()): void {
  if (!usable(m)) return
  try {
    const list = (JSON.parse(window.localStorage.getItem(SEEN_KEY) ?? '[]') as { at: number; m: ColorMeasure }[]).filter((x) => now - x.at < SEEN_MS)
    if (list.some((x) => now - x.at < AGAIN_MS && samePerson(x.m, m))) return
    window.localStorage.setItem(SEEN_KEY, JSON.stringify([...list, { at: now, m }].slice(-SEEN_MAX)))
  } catch { /* 저장소를 못 쓰면 논문 기준으로만 */ }
}

// ───────────────────────── 이 부스에서 낸 결과(섞기용) ─────────────────────────

const TYPES_KEY = 'booth:color:types'

/** 이 기기에서 최근에 낸 유형 — 오래된 것부터. 12시간 지나면 버린다(부스 기준과 같이) */
export function recentTypes(now = Date.now()): PersonalColorTypeId[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(TYPES_KEY) ?? '[]') as { at: number; id: PersonalColorTypeId }[]
    return readRecent(list.filter((x) => now - x.at < SEEN_MS).map((x) => x.id))
  } catch { return [] }
}

export function rememberType(id: PersonalColorTypeId, now = Date.now()): void {
  try {
    const list = (JSON.parse(window.localStorage.getItem(TYPES_KEY) ?? '[]') as { at: number; id: PersonalColorTypeId }[]).filter((x) => now - x.at < SEEN_MS)
    window.localStorage.setItem(TYPES_KEY, JSON.stringify([...list, { at: now, id }].slice(-MIX_WINDOW * 2)))
  } catch { /* 저장소를 못 쓰면 섞지 않고 잰 대로 */ }
}

// ───────────────────────── 가까운 유형 안에서 나누기(TONE! — 셋 중 고르기 행사) ─────────────────────────
// 2026-12-24 사용자 「정확도도 중요한데, 너무 편향된 결과도 매우 나쁨. 심하게 벗어나지 않는 수준에서 좀 분산」
//  - TONE! 은 예전 규칙(color-rules.ts)이라 손님 대부분이 딥 · 뮤트였다 → 이 행사에서는 위 judgeTone + 이 부스 기준으로 잰다
//  - 처음 NEAR_AFTER 명은 부스 조명을 아직 몰라 한쪽으로 몰린다 → 수원 COLOR! 섞기 그대로(상위 4유형)
//  - 그 뒤로는 잰 값과 거의 같은 거리인 유형끼리만 나눈다 — 뚜렷하게 밝은 사람이 딥으로, 뚜렷한 웜이 쿨로 가지 않는다
//  - 같은 사람이 10분 안에 다시 찍으면 같은 유형. 계산 · 숫자는 docs/color-diagnosis-basis.md

const NEAR_AFTER = 6
/** 유형을 정한 축과 이만큼(표준편차)까지 차이 나는 축은 「거의 같은 거리」 */
const NEAR_GAP = 0.8
/** 반대쪽으로 이만큼까지는 보통으로 본다 */
const NEAR_FLOOR = -0.2
/** 웜 · 쿨 가운데에서 이만큼 안일 때만 반대쪽 유형도 고를 수 있다 */
const NEAR_HUE = 0.3

/** 가까운 유형 안에서만 나눈 판정 — recent 는 바로 앞 손님들의 결과(오래된 것부터), seen 은 오늘 이 부스에서 잰 사람 수 */
export function judgeToneNear(m: ColorMeasure | null | undefined, ref: ToneReference, recent: readonly PersonalColorTypeId[], seen: number): MeasuredDiagnosis | null {
  if (seen < NEAR_AFTER) return judgeToneMixed(m, ref, recent)
  const d = judgeTone(m, ref)
  if (!d || !usable(m)) return d
  const ax = toneAxes(m, ref), best = Math.max(Math.abs(ax.value), Math.abs(ax.clarity))
  const near = rankTypes(ax).filter((id) => {
    const t = PERSONAL_COLOR_TYPES.find((x) => x.id === id)!, [axis, sign] = TONE_SIGN[t.tone], side = ax[axis] * sign
    return side >= best - NEAR_GAP && side >= NEAR_FLOOR && (t.undertone === d.undertone || Math.abs(ax.zHue) <= NEAR_HUE)
  })
  const last = recent.slice(-MIX_WINDOW), used = (id: PersonalColorTypeId) => last.filter((x) => x === id).length
  const pick = near.find((id) => used(id) < MIX_CAP) ?? near.reduce((a, b) => (used(b) < used(a) ? b : a), d.typeId!)
  return pick === d.typeId ? d : steer(d, pick)
}

/** 이 부스에서 잰 손님 한 명 — 사진 · 이름 없이 색 숫자와 낸 유형만 이 기기에 */
export interface ToneGuest { at: number; m: ColorMeasure; id: PersonalColorTypeId }

const GUESTS_KEY = 'booth:tone:guests'
/** 행사 사흘 동안 둔다 — 이튿날 첫 손님은 논문 값 대신 어제 이 부스의 가운데 값에서 시작한다 */
const GUESTS_MS = 4 * 24 * 3_600_000
const GUESTS_MAX = 200

/** 손님 한 명의 판정과 그때 쓴 기준. 오늘(12시간 안) 손님이 셋이 되면 오늘 값이 기준을 이끈다 */
export function judgeToneGuest(m: ColorMeasure | null | undefined, guests: readonly ToneGuest[], now = Date.now()): { measured: MeasuredDiagnosis | null; reference: ToneReference; again: boolean } {
  const today = guests.filter((g) => now - g.at < SEEN_MS), before = guests.filter((g) => now - g.at >= SEEN_MS)
  const base = boothReference(before.map((g) => g.m), { prior: 0, min: MIN_SEEN })
  const reference = boothReference(today.map((g) => g.m), FAST_REFERENCE, base)
  const same = usable(m) ? [...today].reverse().find((g) => now - g.at < AGAIN_MS && samePerson(g.m, m)) : undefined
  return { measured: same ? judgeToneAs(m, reference, same.id) : judgeToneNear(m, reference, today.map((g) => g.id), today.length), reference, again: Boolean(same) }
}

/** 정해진 유형으로 읽은 판정 — 같은 사람이 다시 찍었을 때 · 서버가 기기의 결정대로 글을 쓸 때. 모르는 유형이면 잰 그대로 */
export function judgeToneAs(m: ColorMeasure | null | undefined, ref: ToneReference, typeId: unknown): MeasuredDiagnosis | null {
  const d = judgeTone(m, ref), t = PERSONAL_COLOR_TYPES.find((x) => x.id === typeId)
  return !d || !t || t.id === d.typeId ? d : steer(d, t.id)
}

export function toneGuests(now = Date.now()): ToneGuest[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(GUESTS_KEY) ?? '[]') as ToneGuest[]
    return list.filter((g) => now - g.at < GUESTS_MS && usable(g.m) && PERSONAL_COLOR_TYPES.some((t) => t.id === g.id))
  } catch { return [] }
}

export function rememberToneGuest(guests: readonly ToneGuest[], m: ColorMeasure, id: PersonalColorTypeId, now = Date.now()): void {
  try { window.localStorage.setItem(GUESTS_KEY, JSON.stringify([...guests, { at: now, m, id }].slice(-GUESTS_MAX))) } catch { /* 저장소를 못 쓰면 논문 기준으로만 */ }
}
