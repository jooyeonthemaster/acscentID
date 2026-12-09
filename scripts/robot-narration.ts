// 로봇판 결과 책 읽어 주기 — 녹음 원고(src/app/booth/programs/robot-narration.json) 만들기.
// 책이 읽을 수 있는 문장을 빠짐없이 모으려고, 실제 풀이 함수(관상 faceReportOf · 손금 palmReportOf)를 잰 값을 무작위로 바꿔 가며 수만 번 돌리고
// 그 결과에서 robot-narration.ts(faceSay · palmSay · sajuSay)가 고른 문장을 모은다 — 화면 문장과 녹음 원고가 같은 함수에서 나온다.
// 실행: npx esbuild scripts/robot-narration.ts --bundle --platform=node --format=cjs --outfile=.test-build/robot-narration.cjs --log-level=warning && node .test-build/robot-narration.cjs
//   → JSON 을 고쳐 쓰고, 새로 생긴 열쇠 · 없어진 열쇠 · 한자가 남아 녹음하지 않는 문장을 알린다.
// 녹음: design-review/robot-booth-mockup 에서 node voice/make.mjs tts <열쇠…> → fix <열쇠…> → 다듬어 public/assets/booth-programs/robot/voice/<열쇠>.mp3
import { readFileSync, writeFileSync } from 'node:fs'
import { faceReportOf, PALACES, AGE_BANDS, MOODS, type EarTraits } from '../src/lib/booth/programs/face-reading'
import { FACE_NORMS } from '../src/lib/booth/programs/face-norms'
import { palmReportOf, PALM_NORMS } from '../src/lib/booth/programs/palm-reading'
import { sajuNatureOf, sajuYearOf } from '../src/lib/booth/programs/reading'
import { faceSay, palmSay, sajuSay } from '../src/app/booth/programs/robot-narration'
import { sayKey, spokenOf } from '../src/app/booth/programs/robot-say'

const OUT = 'src/app/booth/programs/robot-narration.json'
let seed = 20261209
const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
const pickOf = <T,>(list: readonly T[]) => list[Math.floor(rnd() * list.length)]
/** 기준값 [아래 20%, 가운데, 위 20%] 둘레로 넓게 — 세 칸(L · M · H)이 고루 나오게 */
const around = ([lo, , hi]: readonly number[]) => { const half = (hi - lo) / 2; return lo - half * 1.6 + rnd() * (hi - lo + half * 3.2) }

const texts = new Map<string, { text: string; group: string }>()
const add = (group: string, list: string[] | undefined) => { for (const t of list ?? []) if (!texts.has(sayKey(t))) texts.set(sayKey(t), { text: t, group }) }

// 사주 — 일간 10 × 새해 십성 10
const GAN = ['갑', '을', '병', '정', '무', '기', '경', '신', '임', '계'] as const
const SIPSEONG = ['비견', '겁재', '식신', '상관', '편재', '정재', '편관', '정관', '편인', '정인'] as const
for (const gan of GAN) for (const sipseong of SIPSEONG) {
  const say = sajuSay({ dayMaster: { gan }, sipseong } as unknown as Parameters<typeof sajuSay>[0])
  add('saju', say.nature); add('saju', say.story)
  void sajuNatureOf; void sajuYearOf
}

// 관상
const FACE_IDS = Object.keys(FACE_NORMS) as (keyof typeof FACE_NORMS)[]
const EARS: (EarTraits | null)[] = [null, { visible: 'hidden' }]
for (const visible of ['clear', 'partly'] as const) for (const height of ['above', 'level', 'below', 'unknown'] as const) for (const lobe of ['full', 'small', 'unknown'] as const) EARS.push({ visible, height, lobe })
for (let i = 0; i < 60000; i++) {
  const values: Record<string, number | undefined> = {}
  for (const id of FACE_IDS) values[id] = rnd() < 0.12 ? undefined : around(FACE_NORMS[id])
  const problems = rnd() < 0.3 ? ['smile'] : []
  const r = faceReportOf({ measure: { values, problems } as never, palace: pickOf(PALACES).id, age: pickOf(AGE_BANDS).id, ear: pickOf(EARS), mood: pickOf(MOODS).id })
  for (const list of Object.values(faceSay(r))) add('face', list)
}

// 손금
const PALM_EXTRA: Record<string, [number, number]> = {
  indexMiddle: [0.78, 1.0], thumbLen: [0.45, 0.95], lifeReach: [0, 1], headCurve: [0, 0.25], heartEnd: [-1.3, 1.3], heartLen: [0.4, 1.2], joined: [0, 0.35],
  lifeClear: [0, 1], headClear: [0, 1], heartClear: [0, 1], fateClear: [0, 1],
}
for (let i = 0; i < 60000; i++) {
  const values: Record<string, number | undefined> = {}
  for (const [id, n] of Object.entries(PALM_NORMS)) values[id] = rnd() < 0.08 ? undefined : around(n!)
  for (const [id, [a, b]] of Object.entries(PALM_EXTRA)) values[id] = rnd() < 0.08 ? undefined : id === 'joined' && rnd() < 0.4 ? 0 : a + rnd() * (b - a)
  const r = palmReportOf({ values, hand: pickOf(['left', 'right', null] as const), count: 21 } as never, rnd() < 0.6)
  for (const list of Object.values(palmSay(r))) add('palm', list)
}

// 카드 안내(ReadingFlow card)
for (const title of ['사주 카드', '관상 감정서', '손금 감정서']) add('card', [`「인쇄하기」를 누르면 이 ${title}가 나와요`])

const before: Record<string, string> = JSON.parse(readFileSync(OUT, 'utf8'))
const out: Record<string, string> = {}
const skipped: string[] = []
for (const group of ['saju', 'face', 'palm', 'card']) for (const [key, v] of texts) {
  if (v.group !== group) continue
  const spoken = spokenOf(v.text)
  // 한자가 남거나(가장 뚜렷한 「눈썹」 같은 이름이 끼는 틀 문장) 너무 짧으면 녹음하지 않는다 — 화면에만
  if (/[㐀-鿿$]/.test(spoken) || spoken.length < 6) { skipped.push(v.text); continue }
  out[key] = spoken
}
writeFileSync(OUT, JSON.stringify(out, null, 2) + '\n')
const added = Object.keys(out).filter((k) => before[k] !== out[k])
const gone = Object.keys(before).filter((k) => !(k in out))
console.log(`문장 ${Object.keys(out).length}개 (사주 ${[...texts.values()].filter((v) => v.group === 'saju').length} · 관상 ${[...texts.values()].filter((v) => v.group === 'face').length} · 손금 ${[...texts.values()].filter((v) => v.group === 'palm').length} · 카드 3)`)
console.log(`새로 녹음할 열쇠 ${added.length}개 · 없어진 열쇠 ${gone.length}개 · 녹음 안 하는 문장 ${skipped.length}개`)
if (skipped.length) console.log(skipped.map((t) => `  - ${t}`).join('\n'))
writeFileSync('.test-build/robot-narration-new.txt', added.join(' ') + '\n')
writeFileSync('.test-build/robot-narration-gone.txt', gone.join(' ') + '\n')
