// SBS 로봇 쇼 결과 한 장 — 어떤 얼굴 · 손이 와도 일곱 줄 + 종합 + 바람이 나오고, 모든 열쇠에 녹음 원고가 있는가, 읽는 시간이 2분 안팎인가
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { allShowLines, FLOW_LINES, spokenOf } from '../lines'
import { FACE_LOOK, LATER_YEAR_OF } from '../lines'
import { laterShow, faceShow, idolShow, palmShow, rowKeys, type ShowResult } from '../reading'
import NARRATION from '@/app/booth/programs/robot-narration.json'
import { FACE_NORMS } from '@/lib/booth/programs/face-norms'
import { PALM_NORMS } from '@/lib/booth/programs/palm-reading'
import type { Measures } from '@/lib/booth/programs/face-measure'
import type { PalmValues } from '@/lib/booth/programs/palm-measure'

// 관상 부위 문장은 원래 로봇판 결과 책 녹음(r-<열쇠>)
const LINES: Record<string, string> = { ...(NARRATION as Record<string, string>), ...allShowLines() }
const SHOW = allShowLines()
/** 녹음 빠르기 어림(Gemini TTS Puck 시험: 한글 4.5~4.7자/초) + 문장 사이 쉼 */
const CPS = 5.1 // 원래 로봇판 목소리(ElevenLabs v3) · 0.88배로 다듬은 뒤 잰 값(2026-12-12)
const hangul = (s: string) => (spokenOf(s).match(/[가-힣0-9]/g) ?? []).length
let seed = 7
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
const randomFace = (): Measures => Object.fromEntries(Object.entries(FACE_NORMS).map(([k, [lo, mid, hi]]) => [k, mid + (rnd() * 2 - 1) * (hi - lo) * 1.4]))
// 기준값 표에 없는 값 — 선이 진하게 이어진 몫(0~1, 운명선이 진하면 주인공이 될 수 있다)과 감정선 끝 자리 등(palm-scan.ts 가 재는 범위, 검토 2회차 gen.ts 와 같다).
// 감정선 끝이 없으면 늘 「검지 · 중지 사이」라 「중지 아래서 맺는 감정선」 종합을 시험하지 못한다(검토 S2-02)
const PALM_EXTRA: Record<string, [number, number]> = { indexMiddle: [0.85, 0.98], thumbLen: [0.55, 0.8], lifeReach: [0.4, 1], headCurve: [0, 0.2], heartEnd: [-1.1, 0.6], heartLen: [0.6, 1.1], joined: [0, 0.25], lifeClear: [0, 1], headClear: [0, 1], heartClear: [0, 1], fateClear: [0, 1] }
const randomPalm = (): PalmValues => ({
  ...Object.fromEntries(Object.entries(PALM_NORMS).map(([k, n]) => [k, n![1] + (rnd() * 2 - 1) * (n![2] - n![0]) * 1.4])),
  ...Object.fromEntries(Object.entries(PALM_EXTRA).filter(([k]) => !(k in PALM_NORMS)).map(([k, [lo, hi]]) => [k, lo + rnd() * (hi - lo)])),
})
const script = (r: ShowResult, kind: string) => [`${kind}-intro`, ...(r.first ? [r.first.key] : []), ...r.rows.flatMap(rowKeys), r.sum.key, r.wish.key]
// 쉼 — 줄 사이 0.9초, 관상 · 손금 한 줄 안의 문장 사이 0.35초(RobotShowApp ResultSheet, 검토 S2-15)
const readSecs = (r: ShowResult, kind: string) => {
  const keys = script(r, kind), inner = r.rows.reduce((n, x) => n + rowKeys(x).length - 1, 0)
  return keys.reduce((s, k) => s + hangul(LINES[k]), 0) / CPS + (keys.length - 1 - inner) * 0.7 + inner * 0.3
}

function check(r: ShowResult) {
  // 관상은 여섯 줄(얼굴형 · 눈썹 · 눈 · 코 · 입 · 턱 — 턱을 못 재도 가운데 칸으로 채운다), 나머지는 일곱 줄
  assert.equal(r.rows.length, r.kind === 'face' ? 6 : 7, r.kind)
  for (const x of r.rows) {
    if (x.say) {
      // 관상 · 손금 — 화면에 적힌 문장마다 원래 로봇판 녹음이 있다(없으면 그 문장을 건너뛰어 읽는 말과 화면이 어긋난다)
      for (const k of x.say) assert.ok(LINES[k], `${x.part} 녹음 없음: ${x.text}`)
      assert.ok(x.minus && LINES[x.minus.key], `${x.part} 아쉬운 점 녹음 없음`)
    } else assert.equal(SHOW[x.key], x.text, x.key)
  }
  assert.equal(SHOW[r.sum.key], r.sum.text, r.sum.key)
  assert.equal(SHOW[r.wish.key], r.wish.text, r.wish.key)
  // 첫인상 줄은 아이돌 · 시대여행만(관상 · 손금은 원래 풀이라 첫 줄이 손 · 얼굴 모양)
  if (r.first) assert.equal(SHOW[r.first.key], r.first.text, r.first.key)
  else assert.ok(r.kind === 'face' || r.kind === 'palm', r.kind)
}

test('어떤 얼굴 · 손이든 일곱 줄 + 종합 + 바람, 모든 열쇠에 원고', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 4000; i++) {
    for (const r of [faceShow(randomFace()), idolShow(randomFace()), laterShow(randomFace()), palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7)]) {
      check(r); r.rows.forEach((x) => { seen.add(x.key); x.say?.forEach((k) => seen.add(k)) }); seen.add(r.sum.key); seen.add(r.wish.key); if (r.first) seen.add(r.first.key)
    }
  }
  check(faceShow({})); check(idolShow({})); check(laterShow({})); check(palmShow({ values: {}, hand: null, count: 0 }, false))
  // 결과 원고가 하나도 안 쓰이고 남지 않는다(흐름 말 빼고)
  const unused = Object.keys(SHOW).filter((k) => !(k in FLOW_LINES) && !seen.has(k))
  assert.deepEqual(unused, [])
})

// 12/13: 관상 · 손금 줄 = 생김새 + 그래서 + 아쉬운 점, 들어가는 말은 짧게, 맺는 말은 읽지 않는다 — 실제 녹음으로 관상 약 106초 · 손금 약 112초(2분 안쪽)
test('결과를 읽는 데 2분 안쪽(80~125초 — 글자 수 어림)', () => {
  for (let i = 0; i < 500; i++) {
    for (const [kind, r] of [['face', faceShow(randomFace())], ['idol', idolShow(randomFace())], ['later', laterShow(randomFace())], ['palm', palmShow({ values: randomPalm(), hand: null, count: 21 }, true)]] as const) {
      const s = readSecs(r, kind)
      assert.ok(s > 80 && s < 125, `${kind} ${s.toFixed(0)}초`)
    }
  }
})

test('아이돌은 AI 사진 선택지를 주고, 시대여행은 줄마다 보여 줄 해가 정해져 있다', () => {
  const idol = idolShow(randomFace())
  assert.ok(['ending-fairy', 'album-jacket', 'stage-fancam', 'mv-still'].includes(idol.choices!.concept))
  for (const r of laterShow(randomFace()).rows) assert.ok(LATER_YEAR_OF[r.part] != null, r.part)
})

// 검토 S2-02 · S2-12 — 종합이 바로 위 줄 풀이와 반대로 말하지 않는다
test('손금 종합은 주인공 줄의 유형과, 시대여행 종합은 그 부위의 두드러진 쪽과 맞는다', () => {
  for (let i = 0; i < 3000; i++) {
    const p = palmShow({ values: randomPalm(), hand: null, count: 21 }, rnd() < 0.7)
    // 「차분한 감정선」 줄 + 「마음을 쓰고 사람을 아끼는 힘」 종합, 「아끼는 생명선」 줄 + 「지치지 않고 밀고 나가는」 종합이 함께 나오지 않는다
    const tags = p.rows.map((x) => x.tag).join(' ')
    if (p.sum.key === 'palm-sum-heart') assert.ok(!tags.includes('중지 아래서 맺는'), tags)
    if (p.sum.key === 'palm-sum-life') assert.ok(!tags.includes('엄지 곁을 도는'), tags)
    const l = laterShow(randomFace())
    const type = (part: string) => l.rows.find((x) => x.part === part)!.key.split('-').pop()
    if (l.sum.key === 'later-sum-forehead') assert.notEqual(type('forehead'), 'narrow')
    if (l.sum.key === 'later-sum-brow') assert.notEqual(type('brow'), 'light')
    if (l.sum.key === 'later-sum-cheek') assert.notEqual(type('y10'), 'soft')
    if (l.sum.key === 'later-sum-mouth') assert.notEqual(type('y20'), 'small')
    // 해가 있는 줄 꼬리표는 「10년 뒤 · 광대」처럼 그 유형의 부위
    for (const x of l.rows.filter((r) => r.part.startsWith('y'))) assert.match(x.name, /^\d0년 뒤 · \S+$/, x.name)
  }
})

test('관상 생김새 첫 문장은 모두 이 쇼의 말(FACE_LOOK)로 — 원래 풀이 글이 바뀌어 짝이 안 맞으면 걸린다', () => {
  // 웃어서 입 모양을 못 잰 줄(「웃는 얼굴이라 입 모양 대신 웃음을 봤어요」)만 원래 문장 그대로
  const looks = new Set([...Object.values(FACE_LOOK), '웃는 얼굴이라 입 모양 대신 웃음을 봤어요.'])
  for (let i = 0; i < 4000; i++) for (const x of faceShow(randomFace()).rows) assert.ok(looks.has(x.sayText![0]), `${x.part}: ${x.sayText![0]}`)
  for (const x of faceShow({}).rows) assert.ok(looks.has(x.sayText![0]), x.part)
})
