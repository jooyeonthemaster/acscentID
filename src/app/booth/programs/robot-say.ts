// 로봇판 결과 책 읽어 주기 — 「화면에 적힌 문장을 그대로」 읽는다(2026-12-09 사용자 지시: 읽어 주는 말과 화면 글이 달라 이상하다).
// 문장 하나 = 녹음 하나. 녹음 이름은 문장에서 셈한 열쇠(r-xxxx)라, 글을 고치면 열쇠가 바뀌어 옛 녹음이 엉뚱하게 나오지 않는다(녹음이 없으면 그 문장은 건너뛴다).
// 책은 문장마다 data-say=<열쇠>를 달아 두고, 로봇이 그 문장을 말하는 동안 금빛으로 칠한다(robot-stage.tsx).
// 녹음 원고 만들기: node scripts/robot-narration.mjs(풀이 표에서 읽을 수 있는 문장을 모두 뽑아 robot-narration.json 에 쓴다).

/** 문장 나누기 — 책(FaceResultPages Lines · PalmResultPages Sentences)과 같은 규칙 */
export const sentencesOf = (text: string | undefined | null) => (text ?? '').split(/(?<=[.?!])\s+/).map((s) => s.trim()).filter(Boolean)

/** 문장 → 녹음 열쇠(FNV-1a 32비트) */
export function sayKey(text: string): string {
  const t = text.replace(/\s+/g, ' ').trim()
  let h = 0x811c9dc5
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return `r-${(h >>> 0).toString(36)}`
}

/** 풀이 문단에서 읽을 문장 — 첫 문장(생김새), 「그래서 …」(뜻), 「다만 …」(아쉬운 점). 「그래서」가 없으면 끝 문장. 가운데(옛 책 설명)는 눈으로 */
export function readOf(reading: string | undefined | null): string[] {
  const s = sentencesOf(reading)
  if (!s.length) return []
  const so = s.find((x) => x.startsWith('그래서')) ?? s[s.length - 1]
  return sayList(s[0], so, s.filter((x) => x.startsWith('다만')))
}

/** 말로 읽을 꼴 — 괄호 속 덧말(「이마(얼굴 위쪽)」 · 한자 이름)은 소리 내지 않는다. 녹음 원고에만 쓰고, 열쇠는 화면 문장으로 셈한다 */
export const spokenOf = (text: string) => text.replace(/[㐀-鿿]+\(([^)]*)\)/g, '$1').replace(/\s*\([^)]*\)/g, '').replace(/[「」]/g, '').replace(/\s*·\s*/g, ', ').replace(/\s+/g, ' ').trim()

/** 읽을 문장이 여럿이면 차례대로, 빈 것 · 겹친 것은 뺀다 */
export const sayList = (...texts: (string | string[] | undefined | null | false)[]) => [...new Set(texts.flat().filter((t): t is string => Boolean(t)).map((t) => t.trim()))]
