// 「염라」 — 고개를 끄덕이거나 저어 대답하는 업보 심사. 사소한 버릇만 묻는다(종교 · 죽음 · 범죄 · 외모를 묻지 않는다).
import { pickSome, tier } from './common'

export interface YeomAsk { id: string; ask: string; sin: string; weight: number; penalty: string }
export const YEOM_ASKS: YeomAsk[] = [
  { id: 'read', ask: '카톡을 읽고도 답장을 안 한 적 있느냐?', sin: '읽씹죄', weight: 12, penalty: '답장 밀린 사람에게 이모티콘 하나' },
  { id: 'eta', ask: '아직 집인데 “거의 다 왔어”라고 한 적 있느냐?', sin: '거짓 도착죄', weight: 10, penalty: '다음 약속 10분 먼저 도착' },
  { id: 'diet', ask: '“다이어트는 내일부터”라며 야식을 먹은 적 있느냐?', sin: '내일 미룸죄', weight: 7, penalty: '오늘 디저트는 반만' },
  { id: 'alarm', ask: '아침에 알람을 끄고 다시 잔 적 있느냐?', sin: '기상 거역죄', weight: 6, penalty: '내일 첫 알람에 기상' },
  { id: 'lol', ask: '하나도 안 웃긴데 “ㅋㅋㅋ”를 보낸 적 있느냐?', sin: '가짜 웃음죄', weight: 8, penalty: '진짜 웃긴 사진 한 장 보내기' },
  { id: 'fries', ask: '“한 입만” 하고 친구 음식을 반이나 먹은 적 있느냐?', sin: '한입 사기죄', weight: 11, penalty: '다음에 만나면 한 입 먼저 주기' },
  { id: 'meal', ask: '만날 생각 없이 “언제 밥 한번 먹자”고 한 적 있느냐?', sin: '빈말죄', weight: 10, penalty: '이번 주 안에 날짜 잡기' },
  { id: 'gym', ask: '헬스장에 돈만 내고 안 간 적 있느냐?', sin: '헬스장 기부죄', weight: 13, penalty: '계단으로 한 층 오르기' },
  { id: 'tv', ask: '드라마를 한 편만 더 보다가 밤을 새운 적 있느냐?', sin: '밤샘 시청죄', weight: 8, penalty: '오늘은 한 편 남기고 자기' },
  { id: 'cart', ask: '장바구니에 가득 담아 놓고 하나도 안 산 적 있느냐?', sin: '희망 고문죄', weight: 6, penalty: '하나만 사고 나머지는 비우기' },
  { id: 'umbrella', ask: '친구에게 빌린 우산을 안 돌려준 적 있느냐?', sin: '우산 억류죄', weight: 11, penalty: '이번 주에 우산 돌려주기' },
  { id: 'photo', ask: '단체 사진을 네 얼굴만 보고 고른 적 있느냐?', sin: '나만 보기죄', weight: 7, penalty: '다음 사진은 친구 얼굴부터 보기' },
  { id: 'laundry', ask: '벗은 옷을 의자에 산처럼 쌓아 둔 적 있느냐?', sin: '의자 학대죄', weight: 9, penalty: '오늘 안에 의자 구출하기' },
  { id: 'fridge', ask: '냉장고에 있던 가족 간식을 몰래 먹은 적 있느냐?', sin: '냉장고 습격죄', weight: 12, penalty: '같은 것으로 두 개 채워 넣기' },
  { id: 'name', ask: '아는 사람인데 이름이 생각 안 나 얼버무린 적 있느냐?', sin: '이름 분실죄', weight: 9, penalty: '다음에 만나면 이름부터 부르기' },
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
