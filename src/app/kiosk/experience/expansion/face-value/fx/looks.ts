// 효과판의 네 디자인 — 색과 그리는 방식만 다르다. 셰이더는 defines(LOOK · C_*)로, 선은 hud 로, 화면 글자는 looks.css 로 받는다.

export type LookId = 'neon' | 'bujeok' | 'tal' | 'mokpan'
type RGB = [number, number, number]

export interface Look {
  id: LookId
  n: 0 | 1 | 2 | 3
  /** 밝은 종이 바탕 — 점 · 선을 더하지 않고 덮어 찍고, 번짐 · 가장자리 그늘을 끈다 */
  light: boolean
  bg: RGB
  /** 맛보기 · 마무리 · 인쇄에서 바닥이 바뀌는 색 */
  ground: RGB
  ink: RGB
  paper: RGB
  pen: RGB
  hit: RGB
  /** 결과지 종이색 · 말려 넘어가는 쪽의 그늘 · 번쩍 */
  sheet: RGB
  shade: RGB
  flash: RGB
  hud: { hit: string; pen: string; plate: string; text: string; edge: string; faint: string; side: string; font: string }
  /** 마무리에서 이름 하나가 머무는 시간 · 마무리 길이(ms) */
  slam: number
  finale: number
}

const hex = (s: string): RGB => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16) / 255) as RGB
const PIX = "'fv-pixel', monospace"

export const LOOKS: Record<LookId, Look> = {
  neon: {
    id: 'neon', n: 0, light: false, bg: [0.047, 0.043, 0.055], ground: [0.047, 0.043, 0.055], ink: [0.047, 0.043, 0.055], paper: [0.965, 0.965, 0.95], pen: [1, 0.27, 0.62], hit: [0.94, 1, 0.28],
    sheet: [1, 1, 1], shade: [0.62, 0.1, 0.34], flash: [1, 0.72, 0.88],
    hud: { hit: '#efff47', pen: '#ff4fa3', plate: '#0c0b0e', text: '#f6f6f2', edge: 'rgba(12,11,14,.85)', faint: 'rgba(246,246,242,.45)', side: '#ff7cc0', font: PIX }, slam: 640, finale: 6000,
  },
  bujeok: {
    id: 'bujeok', n: 1, light: true, bg: hex('#ffc61c'), ground: hex('#e22210'), ink: hex('#170d08'), paper: hex('#ffc61c'), pen: hex('#e22210'), hit: hex('#e22210'),
    sheet: [1, 0.79, 0.15], shade: [0.72, 0.2, 0.02], flash: hex('#e22210'),
    hud: { hit: '#e22210', pen: '#e22210', plate: '#ffc61c', text: '#170d08', edge: '#ffc61c', faint: 'rgba(23,13,8,.4)', side: '#ffc61c', font: "'fv-han', sans-serif" }, slam: 640, finale: 6000,
  },
  tal: {
    id: 'tal', n: 2, light: false, bg: [0.047, 0.043, 0.055], ground: [0.047, 0.043, 0.055], ink: [0.047, 0.043, 0.055], paper: [0.965, 0.965, 0.95], pen: hex('#ff4fa3'), hit: hex('#ffe13a'),
    sheet: [1, 1, 1], shade: [0.5, 0.06, 0.03], flash: [1, 0.9, 0.55],
    hud: { hit: '#ffe13a', pen: '#ff4fa3', plate: '#0c0b0e', text: '#f6f6f2', edge: 'rgba(12,11,14,.85)', faint: 'rgba(246,246,242,.45)', side: '#ffb36a', font: PIX }, slam: 640, finale: 6000,
  },
  mokpan: {
    id: 'mokpan', n: 3, light: true, bg: hex('#efe6d2'), ground: hex('#ff3f8e'), ink: hex('#15110e'), paper: hex('#fbf5e6'), pen: hex('#ff3f8e'), hit: hex('#ff3f8e'),
    sheet: [0.98, 0.945, 0.86], shade: [0.5, 0.4, 0.3], flash: hex('#ff3f8e'),
    hud: { hit: '#ff3f8e', pen: '#ff3f8e', plate: '#efe6d2', text: '#15110e', edge: '#efe6d2', faint: 'rgba(21,17,14,.4)', side: '#efe6d2', font: "'fv-myung', serif" }, slam: 640, finale: 6000,
  },
}

const v3 = (c: RGB) => `vec3(${c.map((x) => x.toFixed(4)).join(',')})`
export const defines = (l: Look) => ({ LOOK: l.n, LIGHT: l.light ? 1 : 0, C_BG: v3(l.bg), C_INK: v3(l.ink), C_PAPER: v3(l.paper), C_PINK: v3(l.pen), C_YEL: v3(l.hit), C_SHEET: v3(l.sheet), C_SHADE: v3(l.shade) })
