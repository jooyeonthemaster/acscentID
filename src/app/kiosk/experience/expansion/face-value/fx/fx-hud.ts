// 얼굴값 효과판의 선과 숫자 — 무대 위에 겹친 2D 한 장. 적힌 숫자는 모두 이 손님의 얼굴에서 잰 값이다(꾸며 낸 숫자 없음).

import { LM } from '@/lib/booth/programs/face-measure'
import { PART_AT, type FxStage } from './fx-stage'
import type { LiveFace } from '../fv-face'
import { TURN_AT } from '../fv-flow'

/** 부위의 한자 — 목판 디자인의 이름표. 재는 차례마다 새로 붙는 이름 */
const HANJA: [string, string, number, boolean][][] = [[['額', '이마', 108, false]], [['眉', '눈썹', 334, true]], [['眼', '눈', 33, false], ['印堂', '미간', 9, true]], [['鼻', '코', 129, false]], [['人中', '인중', 164, true], ['口', '입', 61, false]], [['頦', '턱', 152, true]]]
/** 부적 디자인의 이름표 — 부위마다 이끄는 점과 화면 높이 */
const TAGS: [number, boolean, number][] = [[108, false, 196], [334, true, 250], [33, false, 372], [358, true, 436], [61, false, 560], [152, true, 620]]
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v))
const ease = (v: number) => { const t = clamp(v); return 1 - (1 - t) ** 3 }

export interface HudState {
  face: React.RefObject<LiveFace | null>
  /** 가만히 있기 시작한 때(performance.now) — 없으면 0 */
  readyAt: number
  turnedAt: number
  turnHold: number
  parts: string[]
  sides: Partial<Record<'right' | 'left', HTMLCanvasElement>>
  /** 부위 하나를 재는 시간(초) */
  each: number
}

export class Hud {
  private g: CanvasRenderingContext2D
  private box = { x: 280, y: 420, w: 300, h: 400, tilt: 0, on: 0 }
  private turn = 0
  private dt = 1 / 60
  private was = 0
  /** 초당 rate 만큼 다가간다 — 느린 기기에서도 같은 시간에 따라온다 */
  private near(rate: number) { return 1 - Math.exp(-this.dt * rate) }
  private c: FxStage['look']['hud']
  constructor(private canvas: HTMLCanvasElement, private look: FxStage['look']) { this.g = canvas.getContext('2d')!; this.c = look.hud }
  private pix(px: number, bold = true) { return `${bold ? 700 : 400} ${px}px ${this.c.font}` }

  private line(x0: number, y0: number, x1: number, y1: number, color: string, w = 1.5, dash?: number[]) {
    const g = this.g; g.strokeStyle = color; g.lineWidth = w; g.setLineDash(dash ?? []); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); g.setLineDash([])
  }
  private corners(x: number, y: number, w: number, h: number, len: number, color: string, lw = 3) {
    const g = this.g; g.strokeStyle = color; g.lineWidth = lw; g.beginPath()
    for (const [cx, cy, dx, dy] of [[x, y, 1, 1], [x + w, y, -1, 1], [x + w, y + h, -1, -1], [x, y + h, 1, -1]]) { g.moveTo(cx + dx * len, cy); g.lineTo(cx, cy); g.lineTo(cx, cy + dy * len) }
    g.stroke()
  }
  private text(s: string, x: number, y: number, px: number, color = this.c.text, align: CanvasTextAlign = 'left', bold = true) {
    const g = this.g; g.font = this.pix(px, bold); g.textAlign = align; g.lineJoin = 'round'; g.lineWidth = Math.max(4, px * 0.22); g.strokeStyle = this.c.edge; g.strokeText(s, x, y); g.fillStyle = color; g.fillText(s, x, y)
  }

  draw(st: FxStage, s: HudState, ms: number) {
    const dpr = Math.min(2, (window.devicePixelRatio || 1) * st.scale), W = st.w, H = st.h, g = this.g
    if (this.canvas.width !== Math.round(W * dpr) || this.canvas.height !== Math.round(H * dpr)) { this.canvas.width = Math.round(W * dpr); this.canvas.height = Math.round(H * dpr) }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H); g.globalAlpha = 1; g.lineCap = 'butt'; g.textBaseline = 'alphabetic'
    const t = st.now - st.at; this.dt = clamp(st.now - this.was, 0.001, 0.1); this.was = st.now
    if (st.page === 'aim') this.target(st, s, ms)
    if (this.look.n && (st.page === 'start' || st.page === 'aim' || st.page === 'scan' || st.page === 'final')) { if (st.page === 'aim') this.ring(st, s, ms); else if (st.page === 'scan') this.carve(st, s, t) }
    else if (st.page === 'start') this.follow(st, s, st.near ? 1 : 0, false, ms)
    else if (st.page === 'aim') this.follow(st, s, s.face.current ? 1 : 0, true, ms)
    else if (st.page === 'scan') this.scan(st, s, t)
    else if (st.page === 'turn') this.turning(st, s, ms)
    else if (st.page === 'final') this.final(st, t)
  }

  /** 얼굴을 따라다니는 틀 · 십자선 */
  private follow(st: FxStage, s: HudState, on: number, aim: boolean, ms: number) {
    const b = this.box, W = st.w, H = st.h, g = this.g
    if (s.face.current) {
      const top = st.project(LM.foreheadTop), chin = st.project(LM.chin), l = st.project(LM.cheekR), r = st.project(LM.cheekL)
      const w = Math.abs(r.x - l.x), pad = aim && s.readyAt ? 0.12 : 0.24, x = (l.x + r.x) / 2, h = chin.y - top.y
      const k = this.near(34); b.x += (x - b.x) * k; b.y += ((top.y + chin.y) / 2 - h * 0.04 - b.y) * k; b.w += (w * (1 + pad * 2) - b.w) * k; b.h += (h * (1.12 + pad * 1.4) - b.h) * k
    }
    b.on += (on - b.on) * this.near(9)
    if (b.on < 0.02) return
    g.globalAlpha = b.on
    const x0 = b.x - b.w / 2, y0 = b.y - b.h / 2, color = aim && s.readyAt ? this.c.hit : this.c.text, bottom = aim ? H : 620
    const dash = [2, 7]
    this.line(0, b.y, x0, b.y, color, 1.5, dash); this.line(x0 + b.w, b.y, W, b.y, color, 1.5, dash)
    this.line(b.x, aim ? 176 : 214, b.x, y0, color, 1.5, dash); this.line(b.x, y0 + b.h, b.x, bottom, color, 1.5, dash)
    this.corners(x0, y0, b.w, b.h, 30, color, 4)
    // 가장자리 눈금 — 얼굴 자리를 따라 짧은 자가 움직인다
    for (let i = -6; i <= 6; i++) { const y = b.y + i * 12, l = i % 3 ? 7 : 14; this.line(0, y, l, y, color); this.line(W, y, W - l, y, color) }
    if (!aim) { g.globalAlpha = 1; return }
    if (s.readyAt) {
      const p = clamp((ms - s.readyAt) / 1000), r = Math.max(b.w, b.h) * 0.6
      g.strokeStyle = this.c.hit; g.lineWidth = 6; g.beginPath(); g.arc(b.x, b.y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.stroke()
      for (let i = 0; i < 72; i++) { const a = (i / 72) * Math.PI * 2 - Math.PI / 2 + ms / 9000, r1 = r + 12, r2 = r1 + (i % 6 ? 6 : 14); this.line(b.x + Math.cos(a) * r1, b.y + Math.sin(a) * r1, b.x + Math.cos(a) * r2, b.y + Math.sin(a) * r2, i / 72 < p ? this.c.hit : 'rgba(246,246,242,.35)', 2) }
      this.lookUp(W, ms, b.on)
    }
    g.globalAlpha = 1
  }

  /** 카메라는 화면 위 가운데 — 거기로 흐르는 꺾쇠 */
  private lookUp(W: number, ms: number, on: number) {
    const g = this.g, x = W / 2
    g.strokeStyle = this.c.pen; g.lineWidth = 10; g.lineJoin = 'miter'
    for (let i = 0; i < 3; i++) { const k = (ms / 900 + i / 3) % 1, y = 196 - k * 66; g.globalAlpha = on * Math.sin(k * Math.PI); g.beginPath(); g.moveTo(x - 34, y + 22); g.lineTo(x, y); g.lineTo(x + 34, y + 22); g.stroke() }
    g.globalAlpha = 1
  }

  /** 얼굴이 없거나 멀 때 — 얼굴을 채울 자리 */
  private target(st: FxStage, s: HudState, ms: number) {
    const f = s.face.current, far = !f || f.box.x1 - f.box.x0 < 0.3, g = this.g, W = st.w
    this.want += ((far ? 1 : 0) - this.want) * this.near(8)
    if (this.want < 0.02) return
    const pulse = 1 + 0.02 * Math.sin(ms / 260)
    g.globalAlpha = this.want; g.strokeStyle = this.c.hit; g.lineWidth = 7; g.setLineDash([26, 16]); g.lineDashOffset = -ms / 40
    g.beginPath(); g.ellipse(W / 2, st.h * 0.46, W * 0.33 * pulse, W * 0.44 * pulse, 0, 0, Math.PI * 2); g.stroke(); g.setLineDash([]); g.globalAlpha = 1
  }
  private want = 0

  private scan(st: FxStage, s: HudState, t: number) {
    const g = this.g, W = st.w, H = st.h, k = W / 560
    // 조준 — 바깥에서 얼굴로 모인다
    if (t < 1.6) {
      const e = ease((t - 0.1) / 0.8), c = st.project(LM.noseTip), r = 560 * (1 - e) + 150, a = clamp(t * 4) * clamp((1.6 - t) * 3)
      g.globalAlpha = a; g.strokeStyle = this.c.hit; g.lineWidth = 2.5
      g.beginPath(); g.arc(c.x, c.y, r * k, 0, 7); g.stroke()
      g.setLineDash([26, 14]); g.beginPath(); g.arc(c.x, c.y, (r + 22) * k, t * 2, t * 2 + 6.28); g.stroke(); g.setLineDash([])
      this.line(0, c.y, c.x - r * k * 0.8, c.y, this.c.hit); this.line(c.x + r * k * 0.8, c.y, W, c.y, this.c.hit); this.line(c.x, 0, c.x, c.y - r * k * 0.8, this.c.hit); this.line(c.x, c.y + r * k * 0.8, c.x, H, this.c.hit)
      g.globalAlpha = 1
    }
    st.panels.forEach((p, i) => {
      const b = p.box; if (b.on < 0.01) return
      const now = st.step === i + 1, age = now ? st.now - st.stepAt : 9, color = now ? this.c.hit : this.c.text
      g.globalAlpha = b.on
      this.corners(b.x - 4, b.y - 4, b.w + 8, b.h + 8, 12, color, 2.5)
      if (age < 0.75) { g.globalAlpha = 1; return }
      const left = i % 2 === 0, from = st.project(PART_AT[i]), ex = left ? b.x + b.w + 6 : b.x - 6, ey = b.y + b.h / 2, grow = ease((age - 0.75) / 0.35)
      const bend = left ? Math.min(from.x - 8, ex + 22) : Math.max(from.x + 8, ex - 22)
      g.globalAlpha = now ? 1 : 0.34; g.strokeStyle = color; g.lineWidth = now ? 2 : 1.2; g.beginPath(); g.moveTo(ex, ey); g.lineTo(bend, ey); g.lineTo(bend + (from.x - bend) * grow, ey + (from.y - ey) * grow); g.stroke()
      if (grow > 0.98) { g.fillStyle = color; g.fillRect(from.x - 4, from.y - 4, 8, 8) }
      g.globalAlpha = 1
      const x = left ? b.x - 4 : b.x + b.w + 4, al = left ? 'left' : 'right'
      this.text(s.parts[i] ?? '', x, b.y + b.h + 36, 28, color, al)
    })
    if (!st.shot) return
    // 아래 — 진행
    const part = st.step ? clamp((st.now - st.stepAt) / s.each) : 0, pct = st.step ? ((st.step - 1 + part) / 6) * 100 : 0
    g.globalAlpha = st.step ? 1 : clamp((t - 1.9) * 2)
    this.text(String(Math.floor(pct)), 24, H - 54, 104, this.c.text); g.font = this.pix(104); const pw = g.measureText(String(Math.floor(pct))).width
    this.text('%', 32 + pw, H - 54, 38, this.c.pen)
    g.fillStyle = 'rgba(246,246,242,.22)'; g.fillRect(24, H - 34, W - 48, 8); g.fillStyle = this.c.pen; g.fillRect(24, H - 34, ((W - 48) * pct) / 100, 8)
    g.globalAlpha = 1
  }

  // ───── 부적 · 탈 · 목판 ─────
  /** 자리 맞추기 — 얼굴 둘레. 부적은 붉은 먹 한 바퀴, 목판은 겹줄에 분홍, 탈은 단청 꽃잎이 하나씩 핀다 */
  private ring(st: FxStage, s: HudState, ms: number) {
    const b = this.box, g = this.g, W = st.w, live = s.face.current
    if (live) { const top = st.project(LM.foreheadTop), chin = st.project(LM.chin), l = st.project(LM.cheekR), r = st.project(LM.cheekL), k = this.near(34), h = Math.hypot(chin.x - top.x, chin.y - top.y), lx = l.x < r.x ? l : r, rx = l.x < r.x ? r : l; const tilt = Math.atan2(rx.y - lx.y, rx.x - lx.x)
      // 점은 이마 위까지만 있다 — 머리카락까지 들어오게 위로 올려 잡는다
      b.x += ((l.x + r.x) / 2 + Math.sin(tilt) * h * 0.13 - b.x) * k; b.y += ((top.y + chin.y) / 2 - h * 0.13 - b.y) * k; b.w += (Math.abs(r.x - l.x) - b.w) * k; b.h += (h - b.h) * k; b.tilt += (tilt - b.tilt) * k }
    b.on += ((live ? 1 : 0) - b.on) * this.near(9)
    if (b.on < 0.02) return
    const p = s.readyAt ? clamp((ms - s.readyAt) / 1000) : 0, R = Math.max(b.w * 1.1, b.h) * 0.84, { n } = this.look, q = Math.PI * 2
    g.globalAlpha = b.on
    if (n === 2) {
      for (let i = 0; i < 16; i++) {
        const open = clamp(p * 16 - i), a = (i / 16) * q - Math.PI / 2, len = 30 + 52 * ease(open)
        g.save(); g.translate(b.x + Math.cos(a) * Math.min(R * 0.84, W / 2 - 66), b.y + Math.sin(a) * R); g.rotate(a + Math.PI / 2)
        const leaf = (l: number, w: number, fill: string) => { g.fillStyle = fill; g.beginPath(); g.moveTo(0, 0); g.bezierCurveTo(w, -l * 0.25, w, -l * 0.8, 0, -l); g.bezierCurveTo(-w, -l * 0.8, -w, -l * 0.25, 0, 0); g.fill() }
        if (open > 0) { const odd = i % 2; leaf(len, 28, odd ? '#ff3a20' : '#2b4bff'); leaf(len * 0.74, 18, '#0c0b0e'); leaf(len * 0.58, 12, odd ? '#f6f6f2' : '#ffe13a') } else { g.globalAlpha = b.on * 0.55; leaf(len, 11, '#f6f6f2'); g.globalAlpha = b.on }
        g.restore()
      }
    } else {
      const rx = Math.min(R * 0.86, W / 2 - (n === 1 ? 46 : 34)), oval = (dx: number, dy: number, from = 0, to = q) => { g.beginPath(); g.ellipse(b.x, b.y, rx + dx, R + dy, b.tilt, from, to); g.stroke() }
      g.lineCap = 'round'; g.strokeStyle = n === 1 ? this.c.pen : this.c.text; g.lineWidth = n === 1 ? 4 : 2.5
      oval(0, 0)
      if (n === 3) oval(17, 17)
      if (p > 0) { g.strokeStyle = this.c.pen; g.lineWidth = n === 1 ? 20 : 12; const d = n === 3 ? 8.5 : 0; oval(d, d, -Math.PI / 2, -Math.PI / 2 + q * p) }
      g.lineCap = 'butt'
    }
    if (s.readyAt) this.lookUp(W, ms, b.on)
    g.globalAlpha = 1
  }

  /** 글자를 아래로 쌓는다. 돌려주는 값은 끝 높이 */
  private stack(s: string, x: number, y: number, px: number, font: string, color: string, lead = 1.02) {
    const g = this.g; g.font = font; g.textAlign = 'center'; g.fillStyle = color
    for (const ch of s) { y += px * lead; g.fillText(ch, x, y - px * 0.14) }
    return y
  }

  private chips: { x: number; y: number; vx: number; vy: number; a: number; w: number; z: number; at: number; c: string }[] = []
  private chipAt = 0
  private carve(st: FxStage, s: HudState, t: number) {
    const g = this.g, W = st.w, H = st.h, { n } = this.look, k = W / 560, c = this.c
    const part = st.step ? clamp((st.now - st.stepAt) / s.each) : 0, pct = st.step ? ((st.step - 1 + part) / 6) * 100 : 0
    const age = (i: number) => (st.step > i ? (st.step === i + 1 ? st.now - st.stepAt : 9) : -1), up = clamp((t - 0.9) * 3)
    if (n === 3 && st.shot) {
      // 액자 — 위에서 아래로 그어진다
      const x = 88 * k, y = 134 * k, w = 384 * k, h = H - 340 * k, all = (w + h) * 2
      g.strokeStyle = c.text; g.lineWidth = 4 * k; g.setLineDash([all * ease(up), all]); g.strokeRect(x, y, w, h); g.setLineDash([])
    }
    const lead = (i: number, ex: number, ey: number, bend: number, grow: number, halo: string) => {
      const from = st.project(i), x1 = ex + bend
      const draw = (col: string, w: number) => { g.strokeStyle = col; g.lineWidth = w * k; g.beginPath(); g.moveTo(ex, ey); g.lineTo(x1, ey); g.lineTo(x1 + (from.x - x1) * grow, ey + (from.y - ey) * grow); g.stroke() }
      draw(halo, 7); draw(c.text, 2.6)
      if (grow > 0.97) { g.beginPath(); g.arc(from.x, from.y, 6.5 * k, 0, 7); g.fillStyle = c.pen; g.fill(); g.strokeStyle = c.text; g.lineWidth = 2.4 * k; g.stroke() }
    }
    if (n === 1) TAGS.forEach(([at, right, y0], i) => {
      const a = age(i); if (a < 0.1) return
      const name = s.parts[i] ?? '', now = st.step === i + 1, w = 46 * k, h = ([...name].length * 38 + 16) * k, x = right ? W - 30 * k - w : 30 * k, y = (y0 / 996) * H
      lead(at, right ? x : x + w, y + h / 2, (right ? -16 : 16) * k, ease((a - 0.15) / 0.3), this.look.hud.edge)
      g.fillStyle = now ? c.pen : c.text; g.fillRect(x, y, w, h); this.stack(name, x + w / 2, y + 6 * k, 36 * k, this.pix(34 * k), this.look.hud.edge, 1.05)
    })
    if (n === 3) {
      const Y = [0.176, 0.235, 0.335, 0.375, 0.47, 0.515, 0.6, 0.655]
      const order: Record<string, number> = { 額: 0, 眉: 1, 眼: 2, 印堂: 3, 鼻: 4, 人中: 5, 口: 6, 頦: 7 }
      HANJA.forEach((list, i) => { const a = age(i); if (a < 0.1) return
        for (const [han, ko, at, right] of list) {
          const y = Y[order[han]] * H, x = right ? W - 50 * k : 50 * k, tx = right ? W - 14 * k : 14 * k
          lead(at, right ? x - 24 * k : x + 24 * k, y + 22 * k, (right ? -24 : 24) * k, ease((a - 0.15) / 0.35), '#fbf5e6')
          const ph = 40 * k * 1.04
          if (st.step === i + 1) { g.fillStyle = c.pen; g.fillRect(x - 24 * k, y - 4 * k, 48 * k, [...ko].length * ph + 10 * k) }
          this.stack(ko, x, y, 40 * k, this.pix(40 * k), c.text, 1.04)
          this.stack(han, tx, y + 4 * k, 19 * k, `700 ${19 * k}px 'fv-hanja', serif`, c.text, 1.04)
        } })
    }
    if (n === 2) {
      // 깎여 나오는 나무 조각 — 재는 줄에서 튄다
      const dt = clamp(st.now - this.chipAt, 0, 0.05); this.chipAt = st.now
      if (st.step && st.v.scanOn > 0.6) { const w = st.main.w ? 0.44 : 0.4, h = st.main.head(LM.noseTip); for (let i = 0; i < 2; i++) { const sx = (Math.random() - 0.5) * 2 * w; h.set(sx, st.v.scan, 0.3 * Math.sqrt(Math.max(0, 1 - (sx / w) ** 2))); const p = st.projectHead(h); this.chips.push({ x: p.x, y: p.y, vx: sx * 420 + (Math.random() - 0.5) * 260, vy: -160 - Math.random() * 360, a: Math.random() * 6, w: (Math.random() - 0.5) * 14, z: 3 + Math.random() ** 2 * 15, at: st.now, c: ['#ff6a2a', '#ffb36a', '#ffe13a', '#c93a12'][(Math.random() * 4) | 0] }) } }
      this.chips = this.chips.filter((q) => st.now - q.at < 1.3)
      for (const q of this.chips) { q.vy += 1150 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.a += q.w * dt; const z = q.z * k; g.globalAlpha = clamp((1.3 - (st.now - q.at)) * 2.4); g.fillStyle = q.c; g.beginPath(); g.moveTo(q.x + z * Math.cos(q.a), q.y + z * Math.sin(q.a)); g.lineTo(q.x + z * 0.6 * Math.cos(q.a + 2.2), q.y + z * 0.6 * Math.sin(q.a + 2.2)); g.lineTo(q.x + z * 0.8 * Math.cos(q.a + 4), q.y + z * 0.8 * Math.sin(q.a + 4)); g.fill() }
      g.globalAlpha = 1
    }
    if (!st.shot || !st.step) return
    // 아래 — 큰 숫자와 진행
    const num = String(Math.floor(pct)), big = (n === 2 ? 112 : 138) * k, x0 = (n === 1 ? 44 : 28) * k, y0 = H - (n === 2 ? 56 : n === 1 ? 48 : 44) * k
    g.textAlign = 'left'; g.font = this.pix(big); g.fillStyle = n === 1 ? '#b81405' : c.text; g.fillText(num, x0, y0); const w = g.measureText(num).width
    g.font = this.pix(big * 0.42); g.fillStyle = n === 2 ? c.pen : g.fillStyle; g.fillText('%', x0 + w + 6 * k, y0)
    if (n === 2) {
      g.textAlign = 'right'; g.font = this.pix(54 * k); g.fillStyle = c.hit; g.fillText(s.parts[st.step - 1] ?? '', W - 28 * k, y0)
      g.fillStyle = '#3a3640'; g.fillRect(28 * k, H - 38 * k, W - 56 * k, 8 * k); g.fillStyle = c.pen; g.fillRect(28 * k, H - 38 * k, ((W - 56 * k) * pct) / 100, 8 * k)
    } else {
      const bx = 372 * k, bw = W - bx - (n === 1 ? 44 : 34) * k, h = (n === 1 ? 26 : 14) * k, y = y0 - h
      if (n === 1) { g.strokeStyle = c.text; g.lineWidth = 5 * k; g.strokeRect(bx, y, bw, h - 2) } else { g.fillStyle = 'rgba(21,17,14,.13)'; g.fillRect(bx, y, bw, h) }
      g.fillStyle = n === 1 ? c.text : c.pen; g.fillRect(bx, y, (bw * pct) / 100, h - (n === 1 ? 2 : 0))
    }
  }

  private turning(st: FxStage, s: HudState, ms: number) {
    const g = this.g, W = st.w, H = st.h, live = s.face.current?.turn ?? 0
    this.turn += (live - this.turn) * this.near(17)
    // 자 · 시범 · 찍힌 옆얼굴은 화면 아래에 한 판으로 모은다 — 얼굴을 따라다니면 입과 턱 위에 줄이 그어진다
    const cx = W / 2, top = H - 234, high = 130, cy = top - 83, R = 196, sq = 0.3, at = (a: number, r = R) => ({ x: cx + Math.sin(a) * r, y: cy + Math.cos(a) * r * sq })
    const floor = g.createLinearGradient(0, cy - 74, 0, cy + 26); floor.addColorStop(0, `${this.c.plate}00`); floor.addColorStop(1, `${this.c.plate}e6`); g.fillStyle = floor; g.fillRect(0, cy - 74, W, H - cy + 74)
    const goal = st.side === 'left' ? -1 : 1, max = 1.15, A = clamp(this.turn / 0.5, -1, 1) * max, need = (TURN_AT / 0.5) * max
    for (let i = -46; i <= 46; i++) {
      const a = (i / 46) * max * 1.12, big = i % 6 === 0, p = at(a), q = at(a, R + (big ? 26 : 13)), inGoal = st.side !== 'ok' && a * goal >= need
      const lit = this.turn * goal > 0 && a * goal > 0 && Math.abs(a) <= Math.abs(A)
      this.line(p.x, p.y, q.x, q.y, lit ? this.c.hit : inGoal ? this.c.pen : this.c.faint, big || inGoal ? 4 : 2)
    }
    const n0 = at(A, R - 34), n1 = at(A, R + 40); this.line(n0.x, n0.y, n1.x, n1.y, this.c.hit, 7)
    // 가운데 — 이렇게 돌리라는 시범. 밝은 종이에서는 먹색으로 그려 손님 얼굴의 선과 가른다
    if (st.side !== 'ok') {
      const a = clamp(st.v.ghost), size = 92
      g.globalAlpha = a; g.lineWidth = 2.4; g.lineJoin = 'round'; g.strokeStyle = this.look.light ? this.c.text : this.c.pen
      for (const l of st.guide()) { g.beginPath(); l.forEach((p, i) => { const px = cx + p.x * size, py = top + high / 2 + p.y * size; if (!i) { g.moveTo(px, py); return } const q = l[i - 1], mx = cx + ((p.x + q.x) / 2) * size, my = top + high / 2 + ((p.y + q.y) / 2) * size; g.quadraticCurveTo(cx + q.x * size, top + high / 2 + q.y * size, mx, my); if (i === l.length - 1) g.lineTo(px, py) }); g.stroke() }
      g.globalAlpha = 1
    }
    // 양옆 — 찍힌 옆얼굴이 놓일 자리. 돌릴 쪽 칸으로 꺾쇠가 흐르고, 맞게 돌리면 칸의 테두리가 차오른다
    const w = 100, edge = this.look.n === 1 ? 46 : 28
    for (const [k, x] of [['left', edge], ['right', W - edge - w]] as const) {
      const img = s.sides[k], now = st.side === k
      if (img) { const ih = img.width * 0.72 * (high / w); g.save(); g.filter = 'grayscale(1) contrast(1.25)'; g.drawImage(img, img.width * 0.14, img.height * 0.08, img.width * 0.72, ih, x, top, w, high); g.restore(); g.globalCompositeOperation = 'multiply'; g.fillStyle = this.c.side; g.fillRect(x, top, w, high); g.globalCompositeOperation = 'source-over' }
      this.corners(x - 4, top - 4, w + 8, high + 8, 16, img ? this.c.hit : now ? this.c.pen : this.c.faint, now ? 4 : 3)
      if (!now || img) continue
      for (let i = 0; i < 3; i++) { const q = (ms / 1000 + i / 3) % 1, px = x + w / 2 + goal * (q * 100 - 64), py = top + high / 2; g.globalAlpha = Math.sin(q * Math.PI); g.strokeStyle = this.c.pen; g.lineWidth = 9; g.beginPath(); g.moveTo(px - goal * 10, py - 20); g.lineTo(px + goal * 10, py); g.lineTo(px - goal * 10, py + 20); g.stroke() }
      g.globalAlpha = 1
      if (s.turnedAt) { const all = (w + high + 16) * 2; g.strokeStyle = this.c.hit; g.lineWidth = 9; g.setLineDash([all * clamp((ms - s.turnedAt) / s.turnHold), all]); g.strokeRect(x - 4, top - 4, w + 8, high + 8); g.setLineDash([]) }
    }
  }

  private final(st: FxStage, t: number) {
    const g = this.g, W = st.w, c = st.projectHead(st.main.head(LM.nasion).setX(0).setY(0)), a = clamp(t * 2) * clamp((st.look.finale / 1000 - 0.6 - t) * 4)
    g.globalAlpha = a
    for (let r = 0; r < 3; r++) { const R = (250 + r * 26) * (W / 560), n = [60, 90, 24][r], sp = [0.5, -0.32, 0.9][r]; for (let i = 0; i < n; i++) { const q = (i / n) * 6.2832 + t * sp, p1 = R, p2 = R + (r === 2 ? 20 : 8); this.line(c.x + Math.cos(q) * p1, c.y + Math.sin(q) * p1, c.x + Math.cos(q) * p2, c.y + Math.sin(q) * p2, r === 2 ? this.c.hit : i / n < t / 4.2 ? this.c.pen : 'rgba(246,246,242,.3)', r === 2 ? 4 : 2) } }
    g.globalAlpha = 1
  }
}
