// 데모 모음집의 분류(2026-12-31 사용자 지시: 영상판이 있고 없고 · 행사별로 너무 섞여 난잡하다 → 쉽게 묶기).
//
// 규칙
//   · 카드는 「손님이 하는 체험」 하나당 한 장. 기본판 · 영상판 · 로봇판 · 포토부스/키오스크는 그 카드 안의 단추(OPEN).
//   · 대표(FEATURED) = 영상판까지 완성된 체험. 나머지는 MORE 에 작게. 「영상판 준비 중」 카드는 싣지 않는다.
//   · 아직 만드는 중인 것은 DEV(개발중 탭)에만. 대표 · MORE 와 섞지 않는다(2027-01-02 사용자 지시). 완성되면 그때 옮긴다.
//   · 행사 하나를 위해 만든 것은 CASES(행사 사례)에 행사별로. 새 행사는 새 프로그램이 아니라 여기에 더한다.
//   · 데모 주소 · 견본 그림은 원래 목록(landing-demos.ts · lib/kiosk/demo.ts) 그대로 — 여기서는 카드 이름(b:… · k:…)으로 고르기만 한다.
//   · 원래 목록의 카드가 여기에 한 번도 없거나 두 번 있으면 빌드가 멈춘다(맨 아래) — 새로 만든 데모를 빠뜨리지 않게.

import { LANDING_DEMOS } from '@/app/booth-demo/landing-demos'
import { boothDemoCardHref } from '@/lib/booth/demo'
import { KIOSK_DEMOS, kioskDemoCardHref } from '@/lib/kiosk/demo'
import stamps from '@/lib/demo-stamps.json'

export type DemoDevice = 'booth' | 'kiosk'
export type DemoGroup = 'fortune' | 'beauty' | 'photo' | 'taste' | 'cut' | 'play'

export const DEMO_GROUPS: { id: DemoGroup; label: string }[] = [
  { id: 'fortune', label: '운세' },
  { id: 'beauty', label: '뷰티 · 스타일' },
  { id: 'photo', label: 'AI 변신 사진' },
  { id: 'taste', label: '향 · 취향' },
  { id: 'cut', label: '네 컷 · 영상' },
  { id: 'play', label: '진로 · 기업 · 전시' },
]

export interface DemoCard {
  ref: string
  device: DemoDevice
  tag: string
  name: string
  desc: string
  color: string
  screen: string
  href: (cleanKey?: string) => string
}

const CARDS = new Map<string, DemoCard>([
  ...LANDING_DEMOS.filter((d) => !d.soon).map((d): [string, DemoCard] => [`b:${d.id}`, {
    ref: `b:${d.id}`, device: 'booth', tag: d.tag, name: d.name, desc: d.desc, color: d.color, screen: d.screen, href: (key) => boothDemoCardHref(d, key),
  }]),
  ...KIOSK_DEMOS.filter((d) => !d.soon).map((d): [string, DemoCard] => [`k:${d.id ?? d.mode}`, {
    ref: `k:${d.id ?? d.mode}`, device: 'kiosk', tag: d.tag, name: d.name, desc: d.desc, color: d.color,
    screen: d.screen ?? `/assets/kiosk-demo/screen-${d.mode}.webp`, href: (key) => kioskDemoCardHref(d, key),
  }]),
])

const used = new Map<string, number>()
const card = (ref: string): DemoCard => {
  const found = CARDS.get(ref)
  if (!found) throw new Error(`데모 모음집: 없는 카드 ${ref}`)
  used.set(ref, (used.get(ref) ?? 0) + 1)
  return found
}

/** 카드 안의 단추 하나 — 여는 판 */
export interface DemoOpen extends DemoCard { label: string }
const opens = (list: [ref: string, label: string][]): DemoOpen[] => list.map(([ref, label]) => ({ ...card(ref), label }))

export interface DemoProgram {
  id: string
  group: DemoGroup
  name: string
  desc: string
  /** 첫 번째가 큰 단추이자 카드 그림 */
  opens: DemoOpen[]
}

const program = (id: string, group: DemoGroup, name: string, desc: string, list: [string, string][]): DemoProgram => ({ id, group, name, desc, opens: opens(list) })
/** 판이 하나뿐인 체험 — 이름 · 설명은 원래 카드에서 */
const single = (group: DemoGroup, ref: string, name?: string): DemoProgram => {
  const c = card(ref)
  return { id: ref, group, name: name ?? c.name, desc: c.desc, opens: [{ ...c, label: '열기' }] }
}

/** 대표 — 영상판까지 완성된 체험 */
export const FEATURED: DemoProgram[] = [
  program('saju', 'fortune', '사주', '생년월일과 사진 한 컷으로 새해 사주를 풀어 사주 카드로 뽑아 줘요.', [['b:event-nh-saju-video', '영상판'], ['b:event-nh-saju', '기본판'], ['b:event-nh-saju-robot', '로봇판'], ['k:kwave-2026', '사주 향 처방']]),
  program('face', 'fortune', '관상', '얼굴을 부위별로 재고, 옛 관상 법칙으로 하나씩 풀어 줘요.', [['b:event-nh-face-video', '영상판'], ['b:event-nh-face', '기본판'], ['b:event-nh-face-robot', '로봇판'], ['k:studio-face', '기본판']]),
  program('palm', 'fortune', '손금', '손바닥을 찍으면 손금을 따라 그리고, 선마다 뜻을 들려줘요.', [['b:event-nh-palm-video', '영상판'], ['b:event-nh-palm', '기본판'], ['b:event-nh-palm-robot', '로봇판'], ['k:studio-palm', '기본판']]),
  program('tarot', 'fortune', '타로', '직접 고른 카드 세 장으로 과거 · 현재 · 미래를 이어 읽어 줘요.', [['k:ai-tarot-video', '영상판'], ['k:ai-tarot', '기본판']]),
  program('color', 'beauty', '퍼스널 컬러', '사진 한 장으로 피부색과 머리색을 재서 어울리는 색을 찾아 줘요.', [['b:program-tone', '영상판'], ['k:ai-color-video', '영상판'], ['k:ai-color', '기본판']]),
  program('skin', 'beauty', '피부 분석', '얼굴 한 장으로 피부 상태를 살펴 결과지와 관리 방법을 줘요.', [['b:program-skin', '영상판'], ['k:studio-skin', '기본판']]),
  program('makeup', 'beauty', '메이크업', '거울처럼 비추는 화면에서 립 · 아이 · 헤어 색을 바로 올려 봐요.', [['k:studio-makeup-video', '영상판'], ['k:studio-makeup', '기본판']]),
  program('idol', 'photo', 'AI 아이돌', '내 얼굴 그대로 무대 메이크업과 의상을 입은 아이돌 사진을 만들어요.', [['b:program-idol-makeup-video', '영상판'], ['b:program-idol-makeup', '기본판'], ['b:idol-ending-fairy', '엔딩요정'], ['b:idol-album-jacket', '앨범 재킷'], ['b:idol-stage-fancam', '무대 직캠'], ['b:idol-mv-still', '뮤비 스틸']]),
  program('era', 'photo', '패션 타임머신', '내 얼굴 그대로 다른 시대의 옷을 입은 사진을 만들어요.', [['b:program-fashion-time-video', '영상판'], ['b:program-fashion-time', '기본판']]),
  program('family', 'photo', '미래 가족', '성인 두 사람을 찍으면 상상 속 미래 가족사진을 만들어요.', [['b:program-future-family-video', '영상판'], ['b:program-future-family', '기본판']]),
  program('later', 'photo', '타임캡슐', '한 컷을 찍으면 10년 · 20년 · 30년 뒤의 내 모습을 보여 줘요.', [['b:program-later', '영상판'], ['b:program-timecapsule', '기본판']]),
  program('draw', 'photo', '캐리커처', '사진을 거리 화가가 그린 듯한 캐리커처로 바꿔 줘요.', [['k:studio-draw-video', '영상판'], ['k:studio-draw', '기본판'], ['b:program-caricature', '기본판']]),
  program('scent', 'taste', 'AI 조향사', '사진과 답변으로 어울리는 향을 찾아 향수 레시피를 뽑아 줘요.', [['k:ai-perfumer-video', '영상판'], ['k:ai-perfumer', '기본판'], ['k:ai-perfumer-harin', '이야기판']]),
  program('sommelier', 'taste', '소믈리에', '포도밭에서 시음실까지 걸으며 취향에 맞는 와인 한 병을 골라요.', [['k:sommelier-nh-video', '영상판'], ['k:studio-sommelier', '기본판']]),
  program('cheese', 'cut', '네 컷 사진', 'AI를 기다리지 않는 네 컷 포토부스. 프레임을 골라 바로 인화해요.', [['b:program-cheese', '영상판']]),
  program('career', 'play', '미래 직업', '질문 여덟 개와 사진으로 탐색해 볼 직업을 찾아 영수증으로 뽑아 줘요.', [['k:studio-career-video', '영상판'], ['k:studio-career', '기본판']]),
]

/** 기본 프로그램 — 영상판이 아직 없는 체험 */
export const MORE: DemoProgram[] = [
  program('lucky', 'fortune', '운세 뽑기', '통을 흔들어 막대를 뽑으면 운세지가 영수증으로 나와요.', [['k:studio-fortune', '기본판'], ['k:studio-fortune-sangtong', '산통판']]),
  single('beauty', 'k:studio-nail'),
  single('beauty', 'k:studio-style-profiler'),
  single('beauty', 'k:studio-coord'),
  single('beauty', 'k:studio-lookalike'),
  single('beauty', 'k:studio-aura'),
  single('photo', 'b:program-hanbok'),
  single('photo', 'b:program-wedding'),
  single('photo', 'b:program-graduation'),
  single('photo', 'b:program-runway'),
  single('photo', 'b:program-history'),
  single('photo', 'b:program-traditional'),
  single('photo', 'b:program-brand-avatar'),
  single('photo', 'b:program-fan-card'),
  single('photo', 'b:program-housing-cover'),
  single('taste', 'k:studio-cocktail'),
  single('taste', 'k:studio-barista'),
  single('taste', 'k:studio-taste-dna'),
  single('taste', 'k:studio-travel'),
  single('cut', 'b:program-music-video'),
  single('cut', 'b:program-memory-movie'),
  single('play', 'k:studio-team'),
  single('play', 'k:studio-couple'),
  single('play', 'k:studio-card'),
  single('play', 'k:studio-voice'),
  single('play', 'k:studio-science'),
  single('play', 'k:studio-heritage'),
  single('play', 'k:studio-product'),
  single('play', 'k:studio-vision-wall'),
]

/** 개발중 — 기존 프로그램과 섞지 않고 따로 보인다. 최근 것부터 */
export const DEV: DemoProgram[] = [
  // 얼굴값은 디자인마다 카드 하나(2027-01-02 사용자 지시) — 관상 풀이 · 결과지는 다섯 모두 같다
  program('face-value', 'fortune', '얼굴값 · 탈', '나무 탈 셋 가운데 봐 줄 사람을 고르면, 내 얼굴도 나무 탈로 깎여요.', [['k:studio-face-value', '열기']]),
  program('face-value-ink', 'fortune', '얼굴값 · 흑백', '흑백 점으로 찍은 얼굴에 분홍 표시. 목소리 없이 글로만 봐요.', [['k:studio-face-value-ink', '열기']]),
  program('face-value-neon', 'fortune', '얼굴값 · 형광', '어두운 무대에서 분홍 · 노랑 형광으로 얼굴을 재요.', [['k:studio-face-value-neon', '열기']]),
  program('face-value-bujeok', 'fortune', '얼굴값 · 부적', '노란 부적 종이에 붉은 글씨와 먹선으로 얼굴을 그려요.', [['k:studio-face-value-bujeok', '열기']]),
  program('face-value-mokpan', 'fortune', '얼굴값 · 목판', '한지에 찍은 목판화. 호랑이가 옆에서 같이 봐요.', [['k:studio-face-value-mokpan', '열기']]),
  program('face-play-act', 'play', '발연기', '장면 세 개를 3초씩 연기하면 심사평을 듣고 배역을 받아요.', [['k:studio-face-play', '열기']]),
  single('play', 'k:studio-face-play-duo'),
  single('play', 'k:studio-face-play-yeom'),
  single('play', 'k:studio-face-play-smile'),
  single('play', 'k:studio-face-play-lie'),
]

export interface DemoCase {
  id: string
  name: string
  meta: string
  desc: string
  /** 첫 번째가 큰 그림 */
  opens: DemoOpen[]
}
const event = (id: string, name: string, meta: string, desc: string, list: [string, string][]): DemoCase => ({ id, name, meta, desc, opens: opens(list) })

/** 행사 사례 — 최근 것부터 */
export const CASES: DemoCase[] = [
  event('lotte', '롯데시네마 cine SALON', '2026.12 – 2027.1 · 포토부스', '사주와 손금을 이어서 보고 필름 모양 사진으로 뽑는 신년운세. 화면 · 길잡이 · 인화물을 영화관 분위기로 맞췄어요.', [['b:event-lotte-cine-video', '신년운세 영상판'], ['b:event-lotte-cine', '신년운세 기본판']]),
  event('jimff', '제천국제음악영화제 JIMFFLEX', '2026.12 · 포토부스 + 안내데스크', '리모컨으로 찍고 시상식 의상을 입혀 주는 레드카펫 부스. 고르는 화면과 직원용 인화 화면까지 함께 돌아가요.', [['b:event-jimff', '무대 화면'], ['b:event-jimff-touch', '고르기 화면'], ['b:event-jimff-desk', '안내데스크']]),
  event('funground', '펀그라운드 별내', '상설 · 가로 터치 체험기', '청소년 시설에 늘 놓여 있는 체험기. 첫 화면에서 여섯 가지 중 하나를 고르면 길잡이가 안내해요.', [['b:funground-start', '첫 화면'], ['b:funground-a-color', '퍼스널 컬러'], ['b:funground-a-next', '미래 직업'], ['b:funground-a-fortune', '포춘'], ['b:funground-a-news', '미래 신문'], ['b:funground-a-dream', '꿈의 직업'], ['b:funground-a-cheese', '네 컷'], ['b:funground-quest', '판타지 모험'], ['b:funground-mvp', '스포츠 스타'], ['b:funground-theme', '테마 포토'], ['b:funground-later', '타임캡슐']]),
  event('housing', '대한민국 주거복지대전', '2026.12 · 로봇 부스 + 포토부스 + 키오스크', '집을 주제로 토정비결 · 가족사진 · 향 처방을 새로 만들었어요. 정책 안내와 집 이야기를 체험에 녹였어요.', [['b:event-housing-tojeong', '토정비결'], ['b:program-housing-movein', '입주 기념사진'], ['b:event-housing-family', '미래가족'], ['k:studio-housing-scent-video', '집 향 처방 영상판'], ['k:studio-housing-scent', '집 향 처방'], ['b:event-housing-policy', '주거 처방전'], ['b:program-housing-2046', '2046 주민'], ['k:studio-housing-home', '10년 뒤 집의 향'], ['k:studio-housing-mate', '집 성향 향수']]),
  event('1999', '19.99 퍼스널 컬러', '2026.12 · 포토부스', '퍼스널 컬러에 행사 이름과 색을 입히고, 결과지에 AI 화보를 더했어요.', [['b:program-color', '컬러 진단']]),
  event('robot-show', '로봇 관상가', '2026.12 · 방송 시연 · 로봇 부스', '로봇이 관상 · 손금 · 아이돌 · 시대여행을 목소리로 들려줘요.', [['b:event-robot-show', '로봇 쇼']]),
  event('beauty', '팝업 AI 뷰티존', '2026.12 · 포토부스', '부스 한 대에서 손님이 퍼스널 컬러 · 피부 분석 · 아이돌 중 하나를 골라요.', [['b:event-pick-beauty', '셋 중 고르기']]),
  event('ansan', '안산사이언스밸리 과학축제', '2026.11 · 포토부스', '1~4명이 함께 찍고 30년 뒤까지의 모습을 네 컷 띠 사진으로 받아 가요.', [['b:event-ansan-2026', '미래 네 컷']]),
]

/** 그 카드의 판들 가운데 마지막으로 고친 날(한국 시간, 2026.12.25) — scripts/demo-stamps.ts 가 git 기록에서 뽑은 값 */
export function updatedOn(list: DemoOpen[]): string | null {
  const table = stamps as Record<string, string>
  const last = Math.max(...list.map((o) => Date.parse(table[o.ref.replace(/^b:/, 'booth:').replace(/^k:/, 'kiosk:')] ?? '') || 0))
  return last ? new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(last).replaceAll('-', '.') : null
}

const missing = [...CARDS.keys()].filter((ref) => !used.has(ref))
const twice = [...used].filter(([, n]) => n > 1).map(([ref]) => ref)
if (missing.length || twice.length) throw new Error(`데모 모음집 분류(src/components/demo/catalog.ts) — 빠진 카드: ${missing.join(', ') || '없음'} · 두 번 든 카드: ${twice.join(', ') || '없음'}`)
