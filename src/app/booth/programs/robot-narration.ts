// 로봇판 결과 책 읽어 주기(2026-12-09 사용자 지시: 결과를 펼쳐 볼 때 음성으로 간략히 설명) — 펼침마다 왼쪽 쪽 한 줄 → 오른쪽 쪽 한 줄.
// 말은 미리 녹음한 줄(robot-narration.json = 녹음 원고, public/assets/booth-programs/robot/voice/<키>.mp3)을 결과에 맞게 고른다 — 매번 생성하지 않는다
// (발음을 받아쓰기로 미리 확인 · 넘기자마자 바로 · 현장 인터넷과 무관). 원고 · 녹음 도구: design-review/robot-booth-mockup/voice(narration.md · make.mjs).
// 말하는 이는 로봇, 듣는 이는 손님 — 손님은 「손님」, 높임말.

import type { FaceReport } from '@/lib/booth/programs/face-reading'
import type { PalmReport } from '@/lib/booth/programs/palm-reading'
import type { SajuView } from '@/lib/booth/programs/reading'
import NARRATION from './robot-narration.json'

/** 녹음 키 → 말(자막 · 소리 길이 어림에 쓴다) */
export const NARRATION_LINES: Record<string, string> = NARRATION

const pick = (table: Record<string, string>, label: string | undefined, prefix: string) => {
  const k = label != null ? table[label] : undefined
  return k ? `${prefix}${k}` : null
}

const GAN: Record<string, string> = { 갑: 'gap', 을: 'eul', 병: 'byeong', 정: 'jeong', 무: 'mu', 기: 'gi', 경: 'gyeong', 신: 'sin', 임: 'im', 계: 'gye' }
const ELEMENT: Record<string, string> = { 목: 'wood', 화: 'fire', 토: 'earth', 금: 'metal', 수: 'water' }
const SIPSEONG: Record<string, string> = {
  비견: 'bigyeon', 겁재: 'geopjae', 식신: 'siksin', 상관: 'sanggwan', 편재: 'pyeonjae', 정재: 'jeongjae', 편관: 'pyeongwan', 정관: 'jeonggwan', 편인: 'pyeonin', 정인: 'jeongin',
}
const SHAPE: Record<string, string> = { 申: 'shen', 甲: 'jia', 由: 'you', 田: 'tian', 圓: 'yuan', 目: 'mu', 同: 'tong' }
const TING: Record<string, string> = { 上停: 'upper', 中停: 'middle', 下停: 'lower', 均: 'even' }
// 생김새 갈래 — 이름 붙은 유형은 원전 한자(type.hanja), 유형이 없는 것은 label 로 찾는다(label 은 유형이 있으면 「짧고 빼어난 눈썹」 같은 우리말 이름이 된다)
const BROW: Record<string, string> = { 劍眉: 'sword', 新月眉: 'moon', 一字眉: 'line', 清秀眉: 'long', 臥蠶眉: 'silk', 短促秀眉: 'short', 輕清眉: 'light' }
const YINTANG: Record<string, string> = { '넉넉히 열린 인당': 'wide', '단정히 모인 인당': 'narrow', '고르게 열린 인당': 'even' }
const EYE: Record<string, string> = { 鳳眼: 'phoenix', 睡鳳眼: 'sleepy', 龍眼: 'dragon', 牛眼: 'ox', 瑞鳳眼: 'lucky', 象眼: 'elephant', 鵲眼: 'magpie', 鶴眼: 'crane' }
const EAR: Record<string, string> = { 귀: 'none', 貼腦耳: 'hidden', '감춰진 귀': 'hidden', '높이 솟은 귀': 'high', '구슬 드리운 귀': 'lobe', '제자리에 앉은 귀': 'even' }
const NOSE: Record<string, string> = { 胡羊鼻: 'ram', 牛鼻: 'ox', 截筒鼻: 'tube', 鹿鼻: 'deer', 虎鼻: 'tiger' }
const MOUTH: Record<string, string> = { 仰月口: 'moon', 虎口: 'tiger', 牛口: 'ox', 方口: 'square', '작고 단정한 입': 'small', '곧게 다문 입': 'closed', 四字口: 'four', '웃는 입': 'smile' }
/** 이름 붙은 유형이면 원전 한자, 아니면 label */
const idOf = (v: { type?: { hanja: string }; label: string }) => v.type?.hanja ?? v.label

const clean = (spreads: (string | null)[][]) => spreads.map((keys) => keys.filter((k): k is string => k != null && k in NARRATION_LINES))

/** 사주 책(표지 + 一 원국 / 二 새해 이야기 + 카드) */
export function sajuNarration(v: SajuView): string[][] {
  return clean([
    [pick(GAN, v.dayMaster.gan, 'n-saju-dm-'), pick(ELEMENT, v.yongsin, 'n-saju-ys-')],
    [pick(SIPSEONG, v.sipseong, 'n-saju-yr-'), 'n-saju-card'],
  ])
}

/** 관상 책 — 펼침 차례는 ReadingFlow bookPages(표지 · 一 바탕 / 一 삼정 · 二 눈썹 / 二 미간 · 三 눈 / 三 귀 · 四 코 / 五 입 · 六 종합 / 七 감정서) */
export function faceNarration(r: FaceReport): string[][] {
  return clean([
    [`n-face-hero-${r.hero.office}`, pick(SHAPE, r.shape.zi, 'n-face-shape-')],
    [pick(TING, r.sanTing.strongest, 'n-face-ting-'), pick(BROW, idOf(r.offices.brow), 'n-face-brow-')],
    [pick(YINTANG, r.yintang.label, 'n-face-yintang-'), pick(EYE, idOf(r.offices.eye), 'n-face-eye-')],
    [pick(EAR, idOf(r.offices.ear), 'n-face-ear-'), pick(NOSE, idOf(r.offices.nose), 'n-face-nose-')],
    [pick(MOUTH, idOf(r.offices.mouth), 'n-face-mouth-'), r.palace ? `n-face-palace-${r.palace.id}-${r.palace.tone ?? 'M'}` : null],
    ['n-face-card'],
  ])
}

/** 손금 책 — 표지 · 一 손 모양 / 二 엄지 · 三 검지와 약지 / 四 새끼 · 五 생명선 / 六 두뇌선 · 七 감정선 / 八 운명선 · 九 종합 / 十 감정서 */
export function palmNarration(r: PalmReport): string[][] {
  const n = (key: string | undefined) => (key ? `n-palm-${key}` : null)
  return clean([
    [`n-palm-hero-${r.hero.line}`, n(r.shape.key)],
    [n(r.fingers.thumb.key), n(r.fingers.indexRing.key)],
    [n(r.fingers.little.key), n(r.lines.life.key)],
    [n(r.lines.head.key), n(r.lines.heart.key)],
    [n(r.lines.fate.key), r.closing.startsWith('세 큰 줄') ? 'n-palm-sum-clear' : 'n-palm-sum'],
    ['n-palm-card'],
  ])
}
