// 「JIMFFLEX」 사주 · 관상 결과지 — 같은 팀 · 이어 온 손님끼리 같은 문장이 겹치지 않게(2026-12-21 사용자 「사주 관상도 결과가 서로 겹치게 나오지는 않는지」).
//
// 2026-12-21 잰 것(가상 팀 2,000개, 같은 팀 두 사람 사이): 관상 맺음말 100% 같음 · 궁 셋(재물 · 인연 · 도전)은 세 갈래뿐이라 37% 같음,
//   사주 소원 문장 100% 같음 · 일간이 같으면 결과지 전체가 같음(2.5%).
// 그래서 —
//   관상: 부위 풀이 · 별명 · 종합 · 새해 바람 · 보완법은 SBS 로봇 쇼의 여러 벌(robot-show reading.ts faceShow · readings-more.ts)을 쓰고,
//         궁 풀이는 아래 PALACE_MORE 로 갈래마다 네 벌. 유형마다 이 기기에서 몇 번 말했나를 세어(Told) 다음 사람은 다음 벌을 받는다 — 같은 팀도 한 사람씩 차례로 센다.
//   사주: 일간(10갈래)만으로 정해지던 글에 사람마다 실제로 다른 것을 더한다 — 띠의 2027 정미년 한 줄(12) · 태어난 계절(4) · 많은 오행 · 없는 오행(5 · 5).
//         소원 문장은 여러 벌을 돌린다.
// 무슨 유형 · 기운인가(잰 값 · 만세력)는 원래 풀이가 정하고, 여기는 말하는 문장만 여러 벌이다. 겁주는 말 · 결과 약속은 쓰지 않는다(reading.ts READING_FORBIDDEN).

import type { Told } from '@/lib/booth/robot-show/reading'
import type { PalaceReading } from '@/lib/booth/programs/face-reading'

// ───────── 이 기기에서 센 차례(로봇 쇼와 같은 틀, 열쇠만 따로) ─────────
const TOLD_KEY = 'jimff-told'
const PICK_KEY = 'jimff-picked'
let told: Record<string, number> | null = null
let picked: Record<string, number[]> | null = null
const load = <T,>(key: string): T | null => { try { return JSON.parse(window.localStorage.getItem(key) ?? 'null') as T } catch { return null } }
function counts(): Record<string, number> { return (told ??= load<Record<string, number>>(TOLD_KEY) ?? {}) }
function picks(): Record<string, number[]> { return (picked ??= load<Record<string, number[]>>(PICK_KEY) ?? {}) }

/** 유형마다 몇 번 말했나 — 처음 쓰는 유형은 아무 벌에서나 시작(기기 여러 대여도 첫 손님 글이 서로 다르게) */
export const jimffTold: Told = Object.assign((id: string): number => {
  const c = counts(), n = c[id]
  return Number.isInteger(n) && n >= 0 ? n : (c[id] = Math.floor(Math.random() * 840))
}, { recent: (id: string) => { const l = picks()[id]; return Array.isArray(l) ? l.filter((x) => Number.isInteger(x)) : [] } })

/** 한 사람 결과를 만들었다 — 쓴 유형마다 하나씩 올리고, 실제로 고른 벌은 최근 아홉까지 */
export function markJimffTold(ids: string[], at: Record<string, number> = {}): void {
  const c = counts(), p = picks()
  for (const id of ids) c[id] = jimffTold(id) + 1
  for (const [id, k] of Object.entries(at)) p[id] = [...(jimffTold.recent?.(id) ?? []), k].slice(-9)
  try { window.localStorage.setItem(TOLD_KEY, JSON.stringify(c)); window.localStorage.setItem(PICK_KEY, JSON.stringify(p)) } catch { /* 저장 못 하는 브라우저 — 이번 실행 안에서만 센다 */ }
}

/** 차례대로 하나 — 쓰고 나면 그 열쇠를 올린다 */
export function nextOf<T>(id: string, list: readonly T[]): T {
  const n = jimffTold(id)
  markJimffTold([id])
  return list[n % list.length]
}

// ───────── 관상 — 궁(宮) 풀이 여러 벌 ─────────
type PalaceLine = { reading: string; advice: string }
/** `<궁>-<갈래>` → 둘째 벌부터(첫째는 face-reading.ts 원래 풀이). 일과 자리(work)의 L · hidden 은 주인공 관 이름이 들어가 이미 갈린다 */
const PALACE_MORE: Record<string, PalaceLine[]> = {
  'work-H': [
    { reading: '일복 자리인 이마가 시원하게 트였어요. 맡은 자리에서 눈에 띄고, 윗사람이 먼저 알아보는 얼굴이에요.', advice: '새해에는 하고 싶은 일을 먼저 손들어 맡아 보세요.' },
    { reading: '일복 자리인 이마가 넓고 반듯해요. 큰 판을 맡을수록 힘이 나는 얼굴이에요.', advice: '올해 가장 큰 목표 하나를 첫 주에 적어 두세요.' },
    { reading: '일복 자리인 이마가 높고 환해요. 이름이 쌓일수록 일이 일을 부르는 얼굴이에요.', advice: '해 온 일을 한 번쯤 사람들 앞에 보여 주세요.' },
  ],
  'work-M': [
    { reading: '일복 자리인 이마가 고르게 둥글어요. 서두르지 않아도 한 계단씩 올라가는 얼굴이에요.', advice: '매달 끝에 한 일을 세 줄로 적어 보세요.' },
    { reading: '일복 자리인 이마가 모난 데 없이 고와요. 함께 일하는 사람들이 믿고 맡기는 얼굴이에요.', advice: '맡은 일 하나를 끝까지 마무리해 이름을 남겨 보세요.' },
    { reading: '일복 자리인 이마가 반듯하고 매끄러워요. 꾸준함이 곧 실력으로 보이는 얼굴이에요.', advice: '새해 첫 달에 배우고 싶은 것 하나를 시작해 보세요.' },
  ],
  'money-H': [
    { reading: '재물 자리인 콧방울이 두툼하게 받쳐 줘요. 모은 것을 쉽게 흘리지 않는 얼굴이에요.', advice: '새해 첫 월급날, 먼저 떼어 두는 몫을 정해 보세요.' },
    { reading: '재물 자리인 콧방울(재물 창고)이 넓고 단단해요. 쓸 때와 모을 때를 아는 얼굴이에요.', advice: '자주 새는 지출 하나를 골라 이번 달부터 줄여 보세요.' },
    { reading: '재물 자리인 콧방울이 넉넉하게 감싸요. 작은 돈이 모여 큰 곳간이 되는 얼굴이에요.', advice: '동전 저금통 하나를 다시 시작해 보세요.' },
  ],
  'money-L': [
    { reading: '재물 자리인 콧방울이 아담해요. 돈이 머물기보다 돌기 쉬운 얼굴이라, 들어올 때 바로 나눠 두면 남아요.', advice: '들어오는 날 바로 옮겨 두는 자동 이체를 걸어 보세요.' },
    { reading: '재물 자리인 콧방울(재물 창고)이 작은 편이에요. 크게 버는 것보다 지키는 습관이 재물을 만드는 얼굴이에요.', advice: '한 달에 한 번 지출을 정리하는 날을 정해 보세요.' },
    { reading: '재물 자리인 콧방울이 가지런하고 작아요. 꼼꼼히 챙길수록 차곡차곡 늘어나는 얼굴이에요.', advice: '꼭 사고 싶은 것 하나를 정해 두고 모아 보세요.' },
  ],
  'money-M': [
    { reading: '재물 자리인 코끝과 콧방울이 알맞게 짝을 이뤘어요. 들어오고 나가는 흐름이 고른 얼굴이에요.', advice: '새해에는 작은 목표 금액 하나를 정해 보세요.' },
    { reading: '재물 자리인 콧방울이 고르게 자리 잡았어요. 큰 욕심 없이도 살림이 늘어 가는 얼굴이에요.', advice: '통장 이름을 목표대로 바꿔 불러 보세요.' },
    { reading: '재물 자리인 코끝이 둥글고 콧방울이 반듯해요. 벌고 쓰는 균형이 좋은 얼굴이에요.', advice: '올해 산 것 가운데 가장 잘 산 것을 떠올려 보세요. 거기에 답이 있어요.' },
  ],
  'people-H': [
    { reading: '사람 운 자리인 눈썹이 길고 고르게 뻗었어요. 한번 맺은 인연이 오래가는 얼굴이에요.', advice: '오래 못 본 친구에게 새해 인사를 먼저 건네 보세요.' },
    { reading: '사람 운 자리인 눈썹이 눈꼬리를 넘어 길게 흘러요. 도와주는 손이 곳곳에 있는 얼굴이에요.', advice: '받은 도움을 올해는 한 번 더 갚아 보세요.' },
    { reading: '사람 운 자리인 눈썹이 넉넉하게 뻗었어요. 모임마다 다시 찾는 사람이 되는 얼굴이에요.', advice: '새해에는 작은 모임 하나를 먼저 열어 보세요.' },
  ],
  'people-L': [
    { reading: '사람 운 자리인 눈썹이 짧고 단정해요. 넓게 사귀기보다 몇 사람과 깊게 가는 얼굴이에요.', advice: '가장 가까운 한 사람과 보내는 시간을 늘려 보세요.' },
    { reading: '사람 운 자리인 눈썹이 짧은 편이에요. 혼자 해내는 힘이 큰 대신, 도움을 청하는 데 서툰 얼굴이에요.', advice: '이번 달에는 한 번, 먼저 부탁해 보세요.' },
    { reading: '사람 운 자리인 눈썹이 아담해요. 사람을 고르는 눈이 까다로워 곁에 남는 이가 진국인 얼굴이에요.', advice: '곁에 남은 사람에게 고맙다는 말을 해 보세요.' },
  ],
  'people-M': [
    { reading: '사람 운 자리인 눈썹이 알맞게 뻗었어요. 처음 만난 자리에서도 금방 편해지는 얼굴이에요.', advice: '새해 첫 모임에서 먼저 말을 걸어 보세요.' },
    { reading: '사람 운 자리인 눈썹이 고르고 순해요. 다툼을 풀어 주는 자리에 자주 서는 얼굴이에요.', advice: '서먹해진 사이 하나를 올해 풀어 보세요.' },
    { reading: '사람 운 자리인 눈썹 결이 가지런해요. 오래 알수록 더 믿음이 가는 얼굴이에요.', advice: '생일을 챙겨 주고 싶은 사람을 달력에 적어 두세요.' },
  ],
  'challenge-H': [
    { reading: '도전 운 자리인 이마 양옆(天倉)이 넉넉해요. 낯선 곳에서 오히려 기회를 잡는 얼굴이에요.', advice: '올해는 한 번도 안 가 본 도시를 다녀와 보세요.' },
    { reading: '도전 운 자리인 이마 양옆이 시원하게 열렸어요. 판을 바꿀수록 운이 커지는 얼굴이에요.', advice: '미뤄 둔 새 일 하나를 상반기 안에 시작해 보세요.' },
    { reading: '도전 운 자리인 이마 양옆이 넓고 환해요. 이동과 변화가 복이 되는 얼굴이에요.', advice: '익숙한 길 대신 새 길로 출근해 보는 것부터 해 보세요.' },
  ],
  'challenge-L': [
    { reading: '도전 운 자리인 이마 양옆이 아담해요. 멀리 뛰기보다 지금 자리를 넓혀 갈 때 힘이 나는 얼굴이에요.', advice: '하던 일에 새 방법 하나를 더해 보세요.' },
    { reading: '도전 운 자리인 이마 양옆이 좁은 편이에요. 준비를 단단히 하고 움직이면 실수가 없는 얼굴이에요.', advice: '새로 하고 싶은 일은 석 달 계획부터 세워 보세요.' },
    { reading: '도전 운 자리인 이마 양옆이 단정하게 모였어요. 한 우물을 깊게 팔수록 길이 나는 얼굴이에요.', advice: '올해는 잘하는 것 하나를 더 깊이 배워 보세요.' },
  ],
  'challenge-M': [
    { reading: '도전 운 자리인 이마 양옆이 고르게 트였어요. 때를 보고 움직이면 잘 풀리는 얼굴이에요.', advice: '봄이 오기 전에 해 볼 일 하나를 정해 두세요.' },
    { reading: '도전 운 자리인 이마 양옆이 알맞게 열렸어요. 작게 시작해 크게 키우는 얼굴이에요.', advice: '이번 달 안에 새 도전의 첫 단계만 해 보세요.' },
    { reading: '도전 운 자리인 이마 양옆이 반듯해요. 계획한 만큼 차근차근 넓혀 가는 얼굴이에요.', advice: '새해 계획 가운데 하나만 골라 날짜를 박아 두세요.' },
  ],
}

/** 궁 풀이 한 벌 — 갈래(tone)가 같은 사람이 이어 와도 다음 벌을 받는다 */
export function palaceVariety(p: PalaceReading): PalaceReading {
  const key = `${p.id}-${p.tone ?? 'M'}`
  const more = PALACE_MORE[key]
  if (!more) return p
  const pick = nextOf(`palace-${key}`, [{ reading: p.reading, advice: p.advice }, ...more])
  return { ...p, reading: pick.reading, advice: pick.advice }
}

// ───────── 사주 — 사람마다 다른 것 ─────────
type Element = '목' | '화' | '토' | '금' | '수'

/** 띠의 2027 정미년(양띠 해) 한 줄 — 띠끼리의 어울림(삼합 · 육합)과 같은 띠의 해를 옛 풀이대로, 겁주는 말 없이 */
const ZODIAC_2027: Record<string, string> = {
  쥐: '쥐띠에게 양의 해는 서로 결이 다른 해라, 서두르기보다 한 박자 늦게 움직일수록 일이 매끄러워요.',
  소: '소띠에게 양의 해는 마주 보는 해라, 익숙한 자리를 한 번 바꿔 보면 새 바람이 들어와요.',
  호랑이: '호랑이띠에게 양의 해는 차분히 힘을 고르는 해라, 크게 뛰기 전에 발판을 다지기 좋아요.',
  토끼: '토끼띠에게 양의 해는 짝이 맞는 해(삼합)라, 함께하는 일에서 손발이 척척 맞아요.',
  용: '용띠에게 양의 해는 숨을 고르는 해라, 벌여 둔 일을 하나씩 정리하면 다음 해가 가벼워져요.',
  뱀: '뱀띠에게 양의 해는 기운이 따뜻하게 이어지는 해라, 미뤄 둔 계획을 꺼내기 좋아요.',
  말: '말띠에게 양의 해는 가장 잘 맞는 짝(육합)의 해라, 좋은 사람과 좋은 기회가 함께 와요.',
  양: '양띠에게 정미년은 내 띠의 해(본명년)라, 나를 돌아보고 새 판을 짜기 좋은 해예요.',
  원숭이: '원숭이띠에게 양의 해는 재주가 빛나는 해라, 손에 익은 기술로 새 기회를 열어요.',
  닭: '닭띠에게 양의 해는 꼼꼼함이 힘이 되는 해라, 작은 약속을 지킬수록 믿음이 쌓여요.',
  개: '개띠에게 양의 해는 마음을 가다듬는 해라, 말보다 행동으로 보여 줄 때 길이 열려요.',
  돼지: '돼지띠에게 양의 해는 짝이 맞는 해(삼합)라, 사람 덕에 일이 술술 풀려요.',
}
/** 태어난 달의 계절(월지) */
const SEASON_OF: Record<string, { name: string; line: string }> = {
  寅: { name: '이른 봄', line: '이른 봄에 태어나 새로 시작하는 힘이 세요.' }, 卯: { name: '봄', line: '한창 봄에 태어나 사람과 일을 키워 내는 힘이 있어요.' }, 辰: { name: '늦봄', line: '늦봄에 태어나 벌인 일을 거두어 갈무리하는 힘이 있어요.' },
  巳: { name: '이른 여름', line: '이른 여름에 태어나 생각을 곧장 행동으로 옮기는 힘이 있어요.' }, 午: { name: '한여름', line: '한여름에 태어나 사람을 끌어당기는 열기가 있어요.' }, 未: { name: '늦여름', line: '늦여름에 태어나 무르익을 때까지 기다리는 힘이 있어요.' },
  申: { name: '이른 가을', line: '이른 가을에 태어나 맺고 끊는 결단이 빨라요.' }, 酉: { name: '가을', line: '한가을에 태어나 다듬고 마무리하는 솜씨가 좋아요.' }, 戌: { name: '늦가을', line: '늦가을에 태어나 지킬 것을 끝까지 지키는 힘이 있어요.' },
  亥: { name: '초겨울', line: '초겨울에 태어나 깊이 생각하고 넓게 보는 힘이 있어요.' }, 子: { name: '한겨울', line: '한겨울에 태어나 속이 깊고 지혜가 맑아요.' }, 丑: { name: '늦겨울', line: '늦겨울에 태어나 묵묵히 준비해 봄을 맞는 힘이 있어요.' },
}
const RICH: Record<Element, string> = {
  목: '여덟 글자에 나무(木) 기운이 가장 많아, 자라고 뻗어 가려는 마음이 커요.',
  화: '여덟 글자에 불(火) 기운이 가장 많아, 밝고 뜨겁게 앞장서는 힘이 있어요.',
  토: '여덟 글자에 흙(土) 기운이 가장 많아, 사람과 일을 품어 주는 넉넉함이 있어요.',
  금: '여덟 글자에 쇠(金) 기운이 가장 많아, 옳고 그름을 또렷하게 가르는 힘이 있어요.',
  수: '여덟 글자에 물(水) 기운이 가장 많아, 생각이 깊고 흐름을 잘 읽어요.',
}
const LACK: Record<Element, string> = {
  목: '나무(木) 기운이 드물어, 새로 시작하는 일은 작게 쪼개어 하면 편해요.',
  화: '불(火) 기운이 드물어, 하고 싶은 말을 한 번 더 꺼내 보면 좋아요.',
  토: '흙(土) 기운이 드물어, 하루의 리듬(먹고 자는 시간)을 지키면 든든해져요.',
  금: '쇠(金) 기운이 드물어, 끝맺음을 미리 정해 두면 일이 깔끔해져요.',
  수: '물(水) 기운이 드물어, 쉬어 가는 시간을 일부러 챙기면 좋아요.',
}
const WISHES = [
  '정미년 한 해, 하시는 일마다 술술 풀리길 바라요.',
  '새해에는 웃을 일이 더 자주 찾아오길 바라요.',
  '정미년, 바라던 일 하나가 꼭 이루어지길 바라요.',
  '따뜻한 사람들과 함께하는 한 해가 되길 바라요.',
  '새해에는 몸도 마음도 가볍게, 좋은 날이 많길 바라요.',
  '올해 애쓴 만큼 새해에 넉넉히 돌려받길 바라요.',
  '정미년, 반가운 소식이 차곡차곡 쌓이길 바라요.',
  '새해의 첫걸음부터 든든하게 응원해요.',
  '정미년 한 해, 마음먹은 일을 끝까지 해내길 바라요.',
  '새해에는 나를 위한 시간이 더 많아지길 바라요.',
] as const

const GAN_EL: Record<string, Element> = { 甲: '목', 乙: '목', 丙: '화', 丁: '화', 戊: '토', 己: '토', 庚: '금', 辛: '금', 壬: '수', 癸: '수' }
const JI_EL: Record<string, Element> = { 寅: '목', 卯: '목', 巳: '화', 午: '화', 辰: '토', 戌: '토', 丑: '토', 未: '토', 申: '금', 酉: '금', 亥: '수', 子: '수' }

export interface SajuExtra {
  zodiac: string
  season: string | null
  rich: string | null
  lack: string | null
  wish: string
}

/** 사주 한 사람의 덧붙임 — pillars 는 SajuView.pillars(시 · 일 · 월 · 년, 「甲子」 꼴). 소원은 이 기기에서 차례로 돌린다 */
export function sajuExtraOf(zodiac: string, pillars: { label: string; hanja: string | null }[]): SajuExtra {
  const glyphs = pillars.flatMap((p) => (p.hanja ? [p.hanja[0], p.hanja[1]] : []))
  const count: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 }
  glyphs.forEach((g, i) => { const el = i % 2 === 0 ? GAN_EL[g] : JI_EL[g]; if (el) count[el]++ })
  const order = (Object.keys(count) as Element[]).sort((a, b) => count[b] - count[a])
  const top = count[order[0]] >= 3 && count[order[0]] > count[order[1]] ? order[0] : null
  const none = (Object.keys(count) as Element[]).filter((e) => count[e] === 0)
  const month = pillars.find((p) => p.label === '월주')?.hanja?.[1]
  return {
    zodiac: ZODIAC_2027[zodiac] ?? '',
    season: month ? SEASON_OF[month]?.line ?? null : null,
    rich: top ? RICH[top] : null,
    // 없는 기운이 여럿이면 차례로 하나 — 같은 원국이 이어 와도 다른 말
    lack: none.length ? LACK[nextOf(`saju-lack-${none.join('')}`, none)] : null,
    wish: nextOf('saju-wish', WISHES),
  }
}
