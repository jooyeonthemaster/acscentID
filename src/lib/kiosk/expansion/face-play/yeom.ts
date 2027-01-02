// 「염라」 — 고개를 끄덕이거나 저어 대답하는 업보 심사. 사소한 버릇만 묻는다(종교 · 죽음 · 범죄 · 외모를 묻지 않는다).
import { pickSome, tier } from './common'

export interface YeomAsk { id: string; ask: string; sin: string; weight: number; penalty: string }
export const YEOM_ASKS: YeomAsk[] = [
  { id: 'read', ask: '읽고 답장 안\u00a0한\u00a0적 있느냐?', sin: '읽씹죄', weight: 12, penalty: '답장 밀린 사람에게 이모티콘 하나' },
  { id: 'eta', ask: '“다 왔어” 하고 집이었느냐?', sin: '거짓 도착죄', weight: 10, penalty: '다음 약속 10분 먼저 도착' },
  { id: 'diet', ask: '다이어트는 내일부터라 하였느냐?', sin: '내일 미룸죄', weight: 7, penalty: '오늘 디저트는 반만' },
  { id: 'alarm', ask: '알람을 다섯 번 넘게 껐느냐?', sin: '기상 거역죄', weight: 6, penalty: '내일 첫 알람에 기상' },
  { id: 'lol', ask: '안 웃고 ㅋㅋㅋ 쳤느냐?', sin: '가짜 웃음죄', weight: 8, penalty: '진짜 웃긴 사진 한 장 보내기' },
  { id: 'fries', ask: '한 입만 달라 하고 다 먹었느냐?', sin: '한입 사기죄', weight: 11, penalty: '감자튀김 큰 것 하나 사기' },
  { id: 'meal', ask: '“밥 한번 먹자” 하고 안 먹었느냐?', sin: '빈말죄', weight: 10, penalty: '이번 주 안에 날짜 잡기' },
  { id: 'gym', ask: '헬스장을 끊고 세 번 갔느냐?', sin: '헬스장 기부죄', weight: 13, penalty: '계단으로 한 층 오르기' },
  { id: 'tv', ask: '한 편만 보고 잔다 하였느냐?', sin: '밤샘 시청죄', weight: 8, penalty: '오늘은 한 편 남기고 자기' },
  { id: 'cart', ask: '장바구니에 담고 안 샀느냐?', sin: '희망 고문죄', weight: 6, penalty: '하나만 사고 나머지는 비우기' },
  { id: 'umbrella', ask: '빌린 우산을 안 돌려줬느냐?', sin: '우산 억류죄', weight: 11, penalty: '이번 주에 우산 돌려주기' },
  { id: 'photo', ask: '단체 사진에서 네 얼굴만 보았느냐?', sin: '나만 보기죄', weight: 7, penalty: '다음 사진은 친구 얼굴부터 보기' },
  { id: 'laundry', ask: '빨래를 의자에 쌓아 두었느냐?', sin: '의자 학대죄', weight: 9, penalty: '오늘 안에 의자 구출하기' },
  { id: 'fridge', ask: '가족이 남긴 간식을 먹었느냐?', sin: '냉장고 습격죄', weight: 12, penalty: '같은 것으로 두 개 채워 넣기' },
  { id: 'name', ask: '이름이 기억 안 나 웃기만 했느냐?', sin: '이름 분실죄', weight: 9, penalty: '다음에 만나면 이름부터 부르기' },
]
export const YEOM_COUNT = 5
export const yeomDeal = (random?: () => number) => pickSome(YEOM_ASKS, YEOM_COUNT, random)

export interface YeomAnswer { id: string; yes: boolean; /** 대답까지 걸린 시간(초) — 질문을 다 읽기 전에 눌렀으면 0 */ sec: number }
/** 아니라고 했지만 이만큼 망설였으면 덧붙는다 */
export const SLOW_SEC = 3.2
export interface YeomRow { ask: string; sin: string; yes: boolean; slow: boolean; weight: number; penalty: string | null; sec: number }
export type YeomFate = 'heaven' | 'wait' | 'hell'
export interface YeomResult { rows: YeomRow[]; total: number; fate: YeomFate; title: string; line: string; read: string }
const FATES: readonly (readonly [number, { fate: YeomFate; title: string; line: string; read: string }])[] = [
  [30, { fate: 'hell', title: '불가마행', line: '양머리 쓰고 땀 좀 빼거라', read: '업보가 묵직하다. 다행히 때처럼 밀리는 것들이다. 식혜 한 잔 마시며 하나씩 갚거라.' }],
  [14, { fate: 'wait', title: '재심', line: '번호표 뽑고 기다리거라', read: '착한 것도 아니고 나쁜 것도 아니다. 제일 흔한 얼굴이다. 아래 벌을 치르면 서류를 다시 봐 주마.' }],
  [0, { fate: 'heaven', title: '극락 직행', line: '커피는 공짜다', read: '장부가 깨끗하구나. 너무 깨끗해서 한 번 더 봤다. 그대로만 살아라.' }],
]
export function yeomResult(answers: YeomAnswer[]): YeomResult {
  const rows = answers.map((a): YeomRow => {
    const q = YEOM_ASKS.find((x) => x.id === a.id)!, slow = !a.yes && a.sec >= SLOW_SEC
    return { ask: q.ask, sin: slow ? '머뭇거린 죄' : q.sin, yes: a.yes, slow, weight: a.yes ? q.weight : slow ? 4 : 0, penalty: a.yes ? q.penalty : slow ? '다음엔 바로 대답하기' : null, sec: a.sec }
  })
  const total = rows.reduce((s, r) => s + r.weight, 0)
  return { rows, total, ...tier(total, FATES) }
}
