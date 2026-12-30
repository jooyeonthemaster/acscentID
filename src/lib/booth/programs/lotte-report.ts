// 롯데시네마 cine SALON 사주 + 손금 — 휴대폰 「자세한 결과지」(2026-12-30 사용자: 인화지 QR 아래 「자세히 보기」, 들어가면 사주 · 손금 보고서).
// 부스가 결과를 만들 때 이 모양(LotteReport)으로 묶어 사진 토큰-r1 에 올리고(/api/photobooth/result part r1),
// 휴대폰 페이지(/booth/photo/[token]?v=l)가 읽어 보고서로 펼친다. 생년월일 · 사진은 넣지 않는다 — 네 기둥 · 풀이 글 · 손금 판정만.
import type { Element, Gan, Sipseong } from '@/lib/saju'
import type { PalmReport, LineKey } from '@/lib/booth/programs/palm-reading'
import type { ReadingStory, SajuView } from '@/lib/booth/programs/reading'

/** 인화지에 쓴 한 줄(머리말 + 글) */
export interface ReportSaid { label: string; text: string }

export interface LotteReport {
  v: 1
  saju: {
    pillars: { label: string; hanja: string | null }[]
    dayMaster: { gan: Gan; hanja: string; element: Element; image: string }
    zodiac: string
    sipseong: Sipseong
    yongsin: Element
    isThreePillar: boolean
    story: ReadingStory
    /** 인화지 사주 줄에 쓴 네 줄 */
    said: ReportSaid[]
    ai: boolean
  }
  palm: null | {
    keyword: string
    title: string
    /** 인화지 손금 줄에 쓴 네 줄 */
    said: ReportSaid[]
    /** 운명선이 보였나 */
    fate: boolean
    /** 손 엔진을 못 띄워 섞은 풀이로 했나(인터넷 끊김 등) */
    random: boolean
    report: PalmReport
  }
}

export function buildLotteReport(input: {
  saju: SajuView; story: ReadingStory; sajuSaid: ReportSaid[]; ai: boolean
  palm: null | { report: PalmReport; fate: boolean; random: boolean; keyword: string; title: string; said: ReportSaid[] }
}): LotteReport {
  const { saju: s } = input
  return {
    v: 1,
    saju: {
      pillars: s.pillars, dayMaster: s.dayMaster, zodiac: s.zodiac, sipseong: s.sipseong, yongsin: s.yongsin, isThreePillar: s.isThreePillar,
      story: input.story, said: input.sajuSaid, ai: input.ai,
    },
    palm: input.palm ? { keyword: input.palm.keyword, title: input.palm.title, said: input.palm.said, fate: input.palm.fate, random: input.palm.random, report: input.palm.report } : null,
  }
}

/** 휴대폰에서 읽은 JSON 이 이 모양인지 — 모자라면 보고서 없이 결과지 두 장만 */
export function readLotteReport(value: unknown): LotteReport | null {
  if (!value || typeof value !== 'object') return null
  const r = value as Partial<LotteReport>
  if (r.v !== 1 || !r.saju || !Array.isArray(r.saju.pillars) || !r.saju.dayMaster || !r.saju.story || !Array.isArray(r.saju.story.lines)) return null
  if (r.palm && (!r.palm.report || !r.palm.report.lines || !r.palm.report.shape)) return { ...r, palm: null } as LotteReport
  return r as LotteReport
}

// ── 보고서 글(쉬운 말) — 사주 상담이 설명하는 차례: 사주란 → 나(일간) → 올해(십성) → 조심 → 힘이 되는 기운(용신)

/** 오행 다섯 — 일간이 이 기운일 때의 결 */
export const ELEMENT_PLAIN: Record<Element, string> = {
  목: '나무(木)는 위로 자라고 옆으로 뻗는 기운이에요. 새로 시작하고 키워 가는 힘, 곧은 뜻과 성장이 강점이에요.',
  화: '불(火)은 밝게 타오르고 퍼지는 기운이에요. 열정 · 표현 · 따뜻함이 강점이고, 사람을 모으는 힘이 있어요.',
  토: '흙(土)은 받아 주고 길러 내는 기운이에요. 믿음직함 · 꾸준함 · 중재가 강점이고, 주변이 기대어 쉬어 가요.',
  금: '쇠(金)는 단단하고 맺고 끊는 기운이에요. 판단 · 결단 · 마무리가 강점이고, 원칙을 지키는 힘이 있어요.',
  수: '물(水)은 흐르고 스며드는 기운이에요. 생각 · 지혜 · 유연함이 강점이고, 사람과 상황을 잘 읽어요.',
}

/** 2027 정미년(丁未年)의 해 천간 丁(불)이 나에게 무엇인가 — 십성 열 */
export const SIPSEONG_PLAIN: Record<Sipseong, string> = {
  비견: '올해 들어오는 기운이 나와 같은 결이에요. 내 힘 · 내 방식이 서는 해로 보고, 비슷한 사람과 어울리거나 혼자 해내는 일이 늘어요.',
  겁재: '나와 같은 오행이지만 음양이 다른 기운이 들어와요. 함께 힘을 모으는 일이 많고, 그만큼 경쟁과 나눔(돈)도 함께 와요.',
  식신: '내가 만들어 내는 기운(표현 · 재능)이 차분히 들어와요. 하고 싶은 일을 즐기며 꾸준히 결과를 내는 해로 봐요.',
  상관: '내가 만들어 내는 기운이 세게 들어와요. 말 · 표현 · 아이디어가 늘고, 틀을 바꾸고 싶은 마음이 커지는 해예요.',
  편재: '내가 다스리는 기운(재물 · 기회)이 크게 움직여요. 새 기회와 활동 범위가 넓어지고, 들어오는 만큼 나가기도 해요.',
  정재: '내가 다스리는 기운이 바르게 들어와요. 노력한 만큼 쌓이는 안정된 재물 · 살림 · 성과의 해로 봐요.',
  편관: '나를 다스리는 기운이 세게 들어와요. 책임과 도전이 커지는 해로, 버거운 만큼 실력이 자라요.',
  정관: '나를 다스리는 기운이 바르게 들어와요. 자리 · 질서 · 평판이 서는 해로, 인정받을 일이 늘어요.',
  편인: '나를 돕는 기운이 색다르게 들어와요. 새 관심 · 공부 · 직감이 살아나는 해로, 혼자 깊이 파고들기 좋아요.',
  정인: '나를 돕는 기운이 바르게 들어와요. 배움 · 문서 · 윗사람의 도움이 따르는 해로, 차분히 실력을 쌓기 좋아요.',
}

/** 힘이 되는 기운(용신) — 일상에서 가까이 둘 것 */
export const YONGSIN_PLAIN: Record<Element, string> = {
  목: '초록 식물 · 산책 · 아침 시간처럼 자라는 것을 가까이 두면 힘이 돼요.',
  화: '밝은 조명 · 햇볕 · 사람 많은 자리처럼 따뜻하고 환한 것을 가까이 두면 힘이 돼요.',
  토: '도자기 · 흙길 · 규칙적인 생활처럼 묵직하고 안정된 것을 가까이 두면 힘이 돼요.',
  금: '은빛 소품 · 정리 정돈 · 마감 날짜처럼 또렷하고 단단한 것을 가까이 두면 힘이 돼요.',
  수: '물 한 잔 · 음악 · 밤의 조용한 시간처럼 흐르고 맑은 것을 가까이 두면 힘이 돼요.',
}

export const PALM_LINE_ORDER: LineKey[] = ['life', 'head', 'heart', 'fate']

/** 손금 선마다 「무엇을 보는 줄인지」 — 수상학에서 보통 말하는 뜻 */
export const PALM_LINE_PLAIN: Record<LineKey, string> = {
  life: '엄지 둘레를 감싸는 줄이에요. 수명을 말하는 줄이 아니라, 기운을 쓰는 방식과 활력을 봐요.',
  head: '손바닥 가운데를 가로지르는 줄이에요. 생각하는 방식 · 판단의 결을 봐요.',
  heart: '손가락 아래를 가로지르는 줄이에요. 마음을 주고받는 방식 · 감정의 결을 봐요.',
  fate: '손목에서 가운뎃손가락 쪽으로 오르는 세로 줄이에요. 일과 진로를 꾸려 가는 방식을 봐요. 없거나 옅은 사람도 많아요.',
}
