// 원격 조종(2026-12-14 사용자: 「방송 중에 노트북에 띄워 놓고 조작」) — 부스 화면과 노트북이 주고받는 말.
//   부스 = /booth 화면(로봇 쇼), 노트북 = /booth/remote (전용 주소에서는 /remote). 둘은 여덟 글자 코드로 짝을 맞춘다.
//   통신은 link.ts, 화면 복제는 mirror-send.ts · mirror-view.ts, 원격 누르기는 input.ts, 쇼 단추는 show-bus.ts

/** 헷갈리는 글자(0 · O · 1 · I · L)를 뺀 코드 글자 */
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LEN = 8
export function newCode(): string {
  const bytes = crypto.getRandomValues(new Uint32Array(CODE_LEN))
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('')
}
/** 사람이 친 코드 → 규칙에 맞으면 여덟 글자, 아니면 null(소문자 · 줄표 · 빈칸은 봐 준다) */
export function cleanCode(text: string | null | undefined): string | null {
  const s = (text ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
  return s.length === CODE_LEN && [...s].every((c) => ALPHABET.includes(c)) ? s : null
}
export const showCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

/** 노트북이 이만큼 조용하면 떠난 것으로 본다 — 잠금 · 가림이 풀린다(신호 기다림은 show-bus 의 CUE_MS) */
export const DESK_GONE_MS = 20_000

/** 화면 복제 — 마디 [번호, 태그, 속성, 자식, svg 인가] · 글 [번호, 글] · 이미 보낸 마디는 번호만 */
export type VNode = number | [number, string] | [number, string, Record<string, string>, VNode[], 0 | 1]
export type MirrorOp = ['k', number, VNode[]] | ['a', number, string, string | null] | ['t', number, string] | ['s', number, number, number] | ['v', number, string]
export interface Snapshot { k: 'snap'; epoch: number; w: number; h: number; root: { html: string; body: string; bodyStyle: string }; sheets: SheetRef[]; kids: VNode[] }
export type SheetRef = { href: string } | { css: string }

/** 원격 누르기 — 좌표는 부스 화면 픽셀 */
export type InputMsg =
  | { k: 'ptr'; type: 'down' | 'move' | 'up' | 'cancel'; x: number; y: number }
  | { k: 'wheel'; x: number; y: number; dx: number; dy: number }
  | { k: 'key'; key: string; code: string; shift?: boolean }

export type BoothMsg =
  | Snapshot
  | { k: 'ops'; epoch: number; n: number; ops: MirrorOp[] }
  | { k: 'size'; w: number; h: number }
  | { k: 'sheets'; sheets: SheetRef[] }
  | { k: 'img'; id: string; data: string }
  /** 카메라 한 장(직접 연결이 안 될 때) · 얼굴 · 손 안내선 캔버스 */
  | { k: 'cam'; data: string }
  | { k: 'cv'; id: number; data: string }
  | { k: 'state'; s: unknown }
  /** 지난 결과의 작은 사진 */
  | { k: 'thumb'; id: number; data: string }
  | { k: 'log'; at: number; text: string; tone?: 'warn' }
  | { k: 'ack'; id: string; ok: boolean; note?: string }
  | { k: 'pong'; t: number; desks: number }

export type DeskMsg =
  | InputMsg
  | { k: 'ping'; t: number }
  | { k: 'snap?' }
  | { k: 'css?' }
  | { k: 'cmd'; id: string; name: string; arg?: unknown; at: number }
