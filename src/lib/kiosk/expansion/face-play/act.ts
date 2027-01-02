// 「발연기」 — 3초 연기 세 번 → 심사 셋 → 배역. 표정이 얼마나 컸나 · 얼마나 빨랐나 · 장면에 맞았나를 잰다.
import { clamp, mean, pickSome, smileRoom, tier, type Mood } from './common'

export type ActSceneId = 'wedding' | 'atm' | 'lotto' | 'spicy' | 'pudding' | 'train'
export interface ActScene { id: ActSceneId; title: string; cue: string; say: string; /** 평소 얼굴과 얼마나 달라져야 하나(1 = 충분) */ want: Partial<Record<keyof Mood, number>>; /** 나오면 안 되는 것 */ avoid?: Partial<Record<keyof Mood, number>> }
export const ACT_SCENES: ActScene[] = [
  { id: 'wedding', title: '전 애인의 결혼식', cue: '활짝 웃으면서 눈썹 올리기', say: 'wedding', want: { smile: 0.5, browUp: 0.1 } },
  { id: 'atm', title: '월급날, 잔액 0원', cue: '입 크게 벌리고 놀라기', say: 'atm', want: { jaw: 0.4, browUp: 0.35, wide: 0.15 } },
  { id: 'lotto', title: '로또 1등, 뒤에 팀장님', cue: '웃지 말고 입 꾹 다물기', say: 'lotto', want: { press: 0.14 }, avoid: { smile: 0.3, jaw: 0.2 } },
  { id: 'spicy', title: '매운 떡볶이, 물이 없다', cue: '입술 쭉 내밀고 후 불기', say: 'spicy', want: { pucker: 0.5 } },
  { id: 'pudding', title: '내 푸딩, 누가 먹었다', cue: '눈썹 모으고 노려보기', say: 'pudding', want: { knit: 0.28 } },
  { id: 'train', title: '막차, 방금 떠났다', cue: '입꼬리 내리고 울상 짓기', say: 'train', want: { droop: 0.33 } },
]
export const ACT_COUNT = 3
/** 한 판에 셋 — 바로 앞 판에 나온 장면은 뒤로 미룬다(이어서 하면 새 장면 셋) */
export function actDeal(last: readonly ActSceneId[] = [], random?: () => number): ActScene[] {
  const mixed = pickSome(ACT_SCENES, ACT_SCENES.length, random), seen = (s: ActScene) => last.includes(s.id)
  return [...mixed.filter((s) => !seen(s)), ...mixed.filter(seen)].slice(0, ACT_COUNT)
}

/** 시킨 표정 하나가 얼마나 나왔나(0~1). 활짝 웃으면 눈썹 값이 저절로 내려가므로 그만큼 돌려준다 */
function reach(k: keyof Mood, full: number, now: Mood, calm: Mood) {
  const up = now[k] - calm[k] + (k === 'browUp' ? 0.1 * clamp(now.smile - calm.smile) : 0)
  return clamp(up / (k === 'smile' ? smileRoom(calm.smile, full) : full))
}
/** 한순간의 연기 점수(0~1) — 평소 얼굴에서 달라진 만큼 */
export function actNow(scene: ActScene, now: Mood, calm: Mood): number {
  const keys = Object.entries(scene.want) as [keyof Mood, number][]
  const hit = mean(keys.map(([k, full]) => reach(k, full, now, calm)))
  const leak = Math.max(0, ...(Object.entries(scene.avoid ?? {}) as [keyof Mood, number][]).map(([k, full]) => clamp((now[k] - calm[k]) / full)))
  // 참는 장면은 안 들킨 것만으로도 합격
  return scene.avoid ? clamp((0.64 + hit * 0.36) * (1 - leak)) : hit
}
/** 표정이 움직인 크기(0~1) */
export const moved = (now: Mood, calm: Mood) => clamp((['smile', 'jaw', 'browUp', 'browDown', 'press', 'frown', 'pucker', 'wide'] as const).reduce((s, k) => s + Math.abs(now[k] - calm[k]), Math.max(0, now.knit - calm.knit) + Math.max(0, now.droop - calm.droop)) / 1.1)

export interface Take { scene: ActSceneId; /** 가장 잘한 순간 0~100 */ best: number; /** 3초 평균 0~100 */ hold: number; /** 표정이 나오기까지(초) — 안 나왔으면 null */ onset: number | null; size: number; /** 가장 잘한 순간에도 모자랐던 것 — NG 까닭 */ why: string }
/** NG 까닭 — 시킨 것이 모자랄 때와, 나오면 안 되는 것이 나왔을 때 */
const LACK: Partial<Record<keyof Mood, string>> = { smile: '더 활짝 웃어야 해', browUp: '눈썹이 안 올라갔어', jaw: '입이 덜 벌어졌어', wide: '눈이 덜 커졌어', press: '입을 더 꾹 다물어야 해', pucker: '입술을 더 내밀어야 해', knit: '눈썹이 덜 모였어', droop: '입꼬리가 덜 내려갔어' }, LEAK: Partial<Record<keyof Mood, string>> = { smile: '웃다가 들켰어', jaw: '입이 벌어졌어' }
export function takeOf(scene: ActScene, log: { t: number; mood: Mood }[], calm: Mood): Take {
  const s = log.map((l) => actNow(scene, l.mood, calm)), best = Math.max(0, ...s)
  const need = Math.max(0.25, best * 0.6), first = s.findIndex((v) => v >= need)
  return { scene: scene.id, best: Math.round(best * 100), hold: Math.round(mean(s) * 100), onset: first < 0 || best < 0.2 ? null : Math.round(log[first].t * 10) / 10, size: Math.round(Math.max(0, ...log.map((l) => moved(l.mood, calm))) * 100), why: whyOf(scene, log[Math.max(0, s.indexOf(best))]?.mood ?? calm, calm) }
}

function whyOf(scene: ActScene, now: Mood, calm: Mood): string {
  const worst = (o: Partial<Record<keyof Mood, number>>, f: (k: keyof Mood, full: number) => number) => (Object.entries(o) as [keyof Mood, number][]).map(([k, full]) => [f(k, full), k] as const).sort((a, b) => a[0] - b[0])[0]
  const leak = scene.avoid && worst(scene.avoid, (k, full) => -clamp((now[k] - calm[k]) / full))
  return leak && leak[0] < -0.2 ? LEAK[leak[1]]! : LACK[worst(scene.want, (k, full) => reach(k, full, now, calm))[1]]!
}

/** 컷 소리 뒤에 감독이 던지는 말 — 목소리 줄 이름과 글 */
export function cutOf(t: Take): { line: 'cut-none' | 'cut-late' | 'cut-good' | 'cut-mid'; ok: boolean } {
  if (t.best < 28) return { line: 'cut-none', ok: false }
  if (t.onset !== null && t.onset > 1.7) return { line: 'cut-late', ok: false }
  return t.best >= 62 ? { line: 'cut-good', ok: true } : { line: 'cut-mid', ok: false }
}

export interface Judge { name: string; about: string; score: number; say: string }
export interface Casting { role: string; line: string; lead: boolean; fee: string }
export interface ActResult { takes: Take[]; judges: Judge[]; total: number; cast: Casting }

const DIRECTOR = [[80, '얼굴 근육은 다 썼네. 내일 못 일어나.'], [55, '표정은 있는데, 반은 어디 두고 왔어?'], [30, '카메라가 꺼진 줄 알았지?'], [0, '정지 화면인 줄 알고 케이블 확인했다.']] as const
const IDOL = [[80, '엔딩 요정 바로 가능하세요.'], [55, '살짝 밀렸는데, 그게 또 매력이에요.'], [30, '음악 방송이었으면 벌써 다음 팀이에요.'], [0, '혹시 지금 시작하신 거예요?']] as const
const WRITER = [[80, '이 장면, 대사 지울게요. 얼굴로 됐어요.'], [55, '제가 쓴 장면이랑 비슷하긴 해요.'], [30, '제가 쓴 건 이런 내용이 아닌데요.'], [0, '대본 안 읽으셨죠?']] as const
const ROLES = [
  [82, { role: '주연', line: '단, 1화에서 죽는다', lead: true, fee: '박수 세 번' }],
  [68, { role: '주인공의 절친', line: '고민 상담 전문. 본인 사연은 안 나온다', lead: true, fee: '식권 두 장' }],
  [54, { role: '카페 손님 2', line: '대사 한 마디. “저기요”', lead: false, fee: '아메리카노 한 잔' }],
  [40, { role: '지나가는 행인 3', line: '대파를 들고 지나간다', lead: false, fee: '대파 한 단' }],
  [24, { role: '줄 서 있는 사람 7', line: '대사 없음. 줄은 길다', lead: false, fee: '버스비' }],
  [0, { role: '그냥 서 있는 사람', line: '움직이지 말 것. 자신 있는 분야', lead: false, fee: '다리 주무르기' }],
] as const satisfies readonly (readonly [number, Casting])[]

export function actResult(takes: Take[]): ActResult {
  const size = mean(takes.map((t) => t.size)), fast = mean(takes.map((t) => (t.onset === null ? 0 : clamp(1.15 - t.onset / 2.6) * 100))), fit = mean(takes.map((t) => t.best * 0.7 + t.hold * 0.3))
  const ten = (v: number) => Math.max(1, Math.min(10, Math.round(v / 10)))
  const judges: Judge[] = [
    { name: '감독', about: '표정 크기', score: ten(size), say: tier(size, DIRECTOR) },
    { name: '아이돌 선배', about: '타이밍', score: ten(fast), say: tier(fast, IDOL) },
    { name: '드라마 작가', about: '장면에 맞나', score: ten(fit), say: tier(fit, WRITER) },
  ]
  const total = Math.round(size * 0.25 + fast * 0.25 + fit * 0.5)
  return { takes, judges, total, cast: tier<Casting>(total, ROLES) }
}
