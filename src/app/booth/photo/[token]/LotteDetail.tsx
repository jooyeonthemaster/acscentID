// 롯데시네마 cine SALON 「자세한 결과지」(?v=l, 2026-12-30 사용자 — 인화지 QR 아래 「자세히 보기」로 들어오면 사주 · 손금 보고서).
// 부스가 올린 풀이 데이터(사진 토큰-r1, src/lib/booth/programs/lotte-report.ts)를 펼친다.
// 2026-12-30 2판(사용자 「줄글뿐이라 읽기 불편 — 시각 자료로」): 내 얼굴 · 손바닥 사진, 오행 색 기둥 · 오행 막대 · 오행 순환도(나 ↔ 2027 丁火),
//   손 그림(네 선 · 가장 뚜렷한 선), 선 또렷함 막대, 손 모양 2×2 표, 행운 색 견본. 긴 풀이는 한 줄만 보이고 「풀이 더 보기」로 접는다.
// 크림 엽서 바탕 · 브랜드 빨강(#992B2F) · 금줄(#BD9B6A) — ReportList look 'salon' 과 같은 결. 서버에서 그린다(접기는 <details>, 자바스크립트 없음).
import { FG_ELEMENT_HANJA, FG_ELEMENT_WORD } from '@/lib/funground/saju-reading'
import { LINE_NAMES, type Classic, type LineKey, type PalmVerdict } from '@/lib/booth/programs/palm-reading'
import { DAY_MASTER } from '@/lib/booth/programs/reading'
import { LOTTE_YEAR, lotteLuckyOf } from '@/lib/booth/programs/lotte-saju-lines'
import { ELEMENT_PLAIN, PALM_LINE_ORDER, PALM_LINE_PLAIN, SIPSEONG_PLAIN, YONGSIN_PLAIN, type LotteReport } from '@/lib/booth/programs/lotte-report'
import type { Element, Sipseong } from '@/lib/saju'

const RED = '#992b2f', GOLD = '#bd9b6a', INK = '#3b2622', SOFT = '#6b4f44'

// ── 오행
const ELEMENTS: Element[] = ['목', '화', '토', '금', '수']
const EL_COLOR: Record<Element, string> = { 목: '#4f7d4c', 화: '#c4473a', 토: '#b8873a', 금: '#6b7076', 수: '#2f4f7f' }
const EL_TINT: Record<Element, string> = { 목: '#e3eedf', 화: '#f6dfd9', 토: '#f3e7cf', 금: '#e9eaec', 수: '#dde5f0' }
const HANJA_EL: Record<string, Element> = {
  甲: '목', 乙: '목', 丙: '화', 丁: '화', 戊: '토', 己: '토', 庚: '금', 辛: '금', 壬: '수', 癸: '수',
  寅: '목', 卯: '목', 巳: '화', 午: '화', 辰: '토', 戌: '토', 丑: '토', 未: '토', 申: '금', 酉: '금', 亥: '수', 子: '수',
}
const LUCKY_HEX: Record<string, string> = { 초록: '#4f7d4c', 빨강: '#c4473a', 다홍: '#d9573f', 황토색: '#b8873a', 은색: '#b8bcc2', 흰색: '#f4f1ea', 남색: '#2f4f7f' }

/** 2027 丁(火)이 내 일간과 어떤 관계인지 — 오행 순환도 화살표 방향 */
type Flow = 'same' | 'out-gen' | 'out-ctl' | 'in-ctl' | 'in-gen'
const SIP_FLOW: Record<Sipseong, Flow> = { 비견: 'same', 겁재: 'same', 식신: 'out-gen', 상관: 'out-gen', 편재: 'out-ctl', 정재: 'out-ctl', 편관: 'in-ctl', 정관: 'in-ctl', 편인: 'in-gen', 정인: 'in-gen' }
const FLOW_SHORT: Record<Flow, string> = { same: '나와 같은 기운', 'out-gen': '내가 만들어 내는 기운', 'out-ctl': '내가 다스리는 기운', 'in-ctl': '나를 다스리는 기운', 'in-gen': '나를 돕는 기운' }

// ── 작은 부품
function Section({ id, kicker, title, children }: { id: string; kicker: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="w-full max-w-md scroll-mt-6 text-left">
      <p className="text-xs font-bold tracking-[0.3em]" style={{ color: GOLD }}>{kicker}</p>
      <h2 className="mt-1 text-2xl font-black break-keep" style={{ color: RED }}>{title}</h2>
      <div className="mt-2 h-px w-16" style={{ background: GOLD }} />
      <div className="mt-5 flex flex-col gap-4">{children}</div>
    </section>
  )
}

function Card({ label, children, hot = false }: { label: string; children: React.ReactNode; hot?: boolean }) {
  return (
    <article className={`rounded-2xl border px-5 py-5 shadow-[0_2px_10px_rgba(80,40,30,0.06)] ${hot ? 'border-[#992b2f]/35 bg-[#fff8ef]' : 'border-[#e6d6bd] bg-[#fffaf3]'}`}>
      <p className="text-sm font-bold" style={{ color: GOLD }}>{label}</p>
      <div className="mt-3 flex flex-col gap-3 text-[16px] leading-relaxed break-keep" style={{ color: '#4a332c' }}>{children}</div>
    </article>
  )
}

/** 인화지에 쓴 한 줄 — 크게, 금빛 왼쪽 선 */
function Printed({ text }: { text: string }) {
  return <p className="border-l-4 pl-3 text-[18px] font-bold leading-snug" style={{ borderColor: GOLD, color: INK }}>{text}</p>
}

/** 긴 풀이는 접어 둔다 */
function More({ children, label = '풀이 더 보기' }: { children: React.ReactNode; label?: string }) {
  return (
    <details className="group rounded-xl bg-[#f6ead7]/70 px-4 py-2">
      <summary className="cursor-pointer list-none py-1 text-sm font-bold [&::-webkit-details-marker]:hidden" style={{ color: RED }}>
        <span className="group-open:hidden">▸ {label}</span><span className="hidden group-open:inline">▾ 접기</span>
      </summary>
      <div className="flex flex-col gap-2 pb-2 pt-1 text-[15px] leading-relaxed" style={{ color: '#4a332c' }}>{children}</div>
    </details>
  )
}

function Quote({ c }: { c?: Classic }) {
  if (!c) return null
  return (
    <figure className="rounded-lg border-l-2 bg-[#fffaf3] px-3 py-2" style={{ borderColor: GOLD }}>
      <blockquote className="text-base tracking-wide" style={{ color: INK }} lang="zh-Hant">{c.text}</blockquote>
      <figcaption className="mt-0.5 text-xs" style={{ color: SOFT }}>「{c.ko}」 — {c.src}</figcaption>
    </figure>
  )
}

/** 두 칸 알약 — 강점 · 약점처럼 */
function Pair({ items }: { items: { tag: string; text: string; color: string }[] }) {
  return (
    <div className="grid grid-cols-1 gap-2">
      {items.map((x) => (
        <div key={x.tag} className="flex items-start gap-3 rounded-xl px-3 py-2.5" style={{ background: `${x.color}14` }}>
          <span className="mt-0.5 shrink-0 rounded-full px-2.5 py-0.5 text-xs font-black text-white" style={{ background: x.color }}>{x.tag}</span>
          <span className="text-[15px] leading-snug" style={{ color: INK }}>{x.text}</span>
        </div>
      ))}
    </div>
  )
}

/** 인화 원판(1800×600)의 첫 칸(사진 · 손바닥, x60~420 · y100~535)만 보이게 */
function StripPhoto({ src, alt }: { src: string; alt: string }) {
  return (
    <div role="img" aria-label={alt} className="w-full overflow-hidden rounded-xl bg-[#2a1c18] bg-no-repeat shadow-lg"
      style={{ aspectRatio: '360 / 435', backgroundImage: `url('${src}')`, backgroundSize: `${(1800 / 360) * 100}% auto`, backgroundPosition: `${(60 / 1440) * 100}% ${(100 / 165) * 100}%` }} />
  )
}

// ── 사주 그림
function PillarTiles({ pillars }: { pillars: LotteReport['saju']['pillars'] }) {
  const shown = pillars.filter((p) => p.hanja)
  return (
    <div className="flex justify-center gap-2.5">
      {shown.map((p) => {
        const me = p.label === '일주'
        return (
          <div key={p.label} className="flex flex-col items-center gap-1">
            {[0, 1].map((i) => {
              const ch = p.hanja![i], el = HANJA_EL[ch]
              const isMe = me && i === 0
              return (
                <div key={i} className="relative flex h-[60px] w-[60px] flex-col items-center justify-center rounded-xl" style={{ background: el ? EL_TINT[el] : '#efe2cc', boxShadow: isMe ? `0 0 0 3px ${RED}` : undefined }}>
                  <span className="text-[30px] leading-none" style={{ color: el ? EL_COLOR[el] : INK, fontFamily: 'serif' }}>{ch}</span>
                  {el && <span className="mt-0.5 text-[11px] font-bold" style={{ color: EL_COLOR[el] }}>{FG_ELEMENT_WORD[el]}</span>}
                  {isMe && <span className="absolute -top-2.5 rounded-full px-1.5 text-[11px] font-black text-white" style={{ background: RED }}>나</span>}
                </div>
              )
            })}
            <span className="text-xs font-semibold" style={{ color: SOFT }}>{p.label}</span>
          </div>
        )
      })}
    </div>
  )
}

function ElementBars({ pillars, yongsin }: { pillars: LotteReport['saju']['pillars']; yongsin: Element }) {
  const count: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 }
  for (const p of pillars) for (const ch of p.hanja ?? '') { const el = HANJA_EL[ch]; if (el) count[el]++ }
  const max = Math.max(1, ...Object.values(count))
  return (
    <div className="flex items-end justify-between gap-2 px-1" aria-label="오행 개수">
      {ELEMENTS.map((el) => (
        <div key={el} className="flex flex-1 flex-col items-center gap-1">
          <span className="text-xs font-bold" style={{ color: EL_COLOR[el] }}>{count[el]}</span>
          <div className="flex h-24 w-full items-end justify-center rounded-md bg-[#f3e9d8]">
            <div className="w-full rounded-md" style={{ height: `${Math.max(6, (count[el] / max) * 100)}%`, background: count[el] ? EL_COLOR[el] : '#e2d3bb' }} />
          </div>
          <span className="text-sm font-bold" style={{ color: EL_COLOR[el] }}>{FG_ELEMENT_HANJA[el]}</span>
          <span className="text-[11px]" style={{ color: SOFT }}>{FG_ELEMENT_WORD[el]}</span>
          {el === yongsin && <span className="rounded-full px-1.5 text-[10px] font-black text-white" style={{ background: GOLD }}>힘</span>}
        </div>
      ))}
    </div>
  )
}

/** 오행 순환도 — 다섯 기운 오각형, 나(일간)와 2027 丁火 사이 화살표 */
function ElementWheel({ me, flow }: { me: Element; flow: Flow }) {
  const pos: Record<Element, [number, number]> = { 목: [150, 38], 화: [252, 112], 토: [214, 232], 금: [86, 232], 수: [48, 112] }
  const year: Element = '화'
  const [ax, ay] = pos[year], [bx, by] = pos[me]
  // 화살표: in-* 은 丁火 → 나, out-* 은 나 → 丁火(내가 만드는 · 다스리는 쪽이 丁火)
  const from = flow.startsWith('in') ? [ax, ay] : [bx, by], to = flow.startsWith('in') ? [bx, by] : [ax, ay]
  const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy) || 1
  const r = 30
  const s = [from[0] + (dx / len) * r, from[1] + (dy / len) * r], e = [to[0] - (dx / len) * (r + 6), to[1] - (dy / len) * (r + 6)]
  return (
    <svg viewBox="0 0 300 270" className="mx-auto w-full max-w-[300px]" role="img" aria-label={`오행 순환도 — 2027 丁火는 ${FLOW_SHORT[flow]}`}>
      <defs>
        <marker id="lc-arrow" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill={RED} /></marker>
      </defs>
      {/* 서로 낳는 순서(목 → 화 → 토 → 금 → 수) — 옅은 원 */}
      <circle cx="150" cy="140" r="104" fill="none" stroke="#e6d6bd" strokeWidth="2" strokeDasharray="4 6" />
      {ELEMENTS.map((el) => {
        const [x, y] = pos[el]
        const isMe = el === me, isYear = el === year
        return (
          <g key={el}>
            <circle cx={x} cy={y} r="30" fill={isMe || isYear ? EL_COLOR[el] : EL_TINT[el]} stroke={isMe ? RED : 'none'} strokeWidth="3" />
            <text x={x} y={y + 2} textAnchor="middle" dominantBaseline="middle" fontSize="24" fontFamily="serif" fill={isMe || isYear ? '#fff' : EL_COLOR[el]}>{FG_ELEMENT_HANJA[el]}</text>
            {isMe && <text x={x} y={y + 48} textAnchor="middle" fontSize="13" fontWeight="800" fill={RED}>나</text>}
            {isYear && <text x={x} y={y + (isMe ? 64 : 48)} textAnchor="middle" fontSize="12" fontWeight="800" fill={EL_COLOR.화}>2027 丁火</text>}
          </g>
        )
      })}
      {flow === 'same'
        ? <text x="150" y="146" textAnchor="middle" fontSize="13" fontWeight="800" fill={RED}>같은 기운이 들어와요</text>
        : <line x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} stroke={RED} strokeWidth="4" strokeLinecap="round" markerEnd="url(#lc-arrow)" />}
    </svg>
  )
}

// ── 손금 그림
const LINE_COLOR: Record<LineKey, string> = { life: '#b8873a', head: '#2f4f7f', heart: '#c4473a', fate: '#4f7d4c' }

/** 손바닥 그림 — 네 선, 가장 뚜렷한 선은 굵게 */
function HandMap({ hero, fate }: { hero: LineKey; fate: boolean }) {
  const lines: Record<LineKey, string> = {
    heart: 'M158 118 C140 110 112 106 84 110',
    head: 'M62 136 C92 140 122 150 150 166',
    life: 'M64 132 C40 160 46 200 82 232',
    fate: 'M112 234 C110 200 110 160 108 124',
  }
  const tag: Record<LineKey, [number, number]> = { heart: [176, 108], head: [176, 172], life: [10, 210], fate: [118, 252] }
  return (
    <svg viewBox="0 0 220 270" className="mx-auto w-full max-w-[240px]" role="img" aria-label="손금 네 선 그림">
      <g fill="#f3dfc6" stroke="#d9bf9c" strokeWidth="2">
        <rect x="56" y="22" width="24" height="96" rx="12" />
        <rect x="84" y="8" width="25" height="108" rx="12" />
        <rect x="113" y="18" width="24" height="100" rx="12" />
        <rect x="141" y="44" width="21" height="80" rx="10" />
        <rect x="14" y="128" width="28" height="78" rx="14" transform="rotate(-32 28 167)" />
        <rect x="46" y="96" width="120" height="146" rx="34" />
      </g>
      {PALM_LINE_ORDER.map((id) => (
        <path key={id} d={lines[id]} fill="none" stroke={LINE_COLOR[id]} strokeLinecap="round"
          strokeWidth={id === hero ? 7 : 4} strokeDasharray={id === 'fate' && !fate ? '6 7' : undefined} opacity={id === hero ? 1 : 0.85} />
      ))}
      {PALM_LINE_ORDER.map((id) => (
        <text key={id} x={tag[id][0]} y={tag[id][1]} fontSize="12" fontWeight="800" fill={LINE_COLOR[id]} textAnchor={id === 'life' ? 'start' : id === 'fate' ? 'middle' : 'start'}>
          {LINE_NAMES[id].ko}{id === hero ? ' ★' : ''}
        </text>
      ))}
    </svg>
  )
}

const pctOf = (why: string[], re: RegExp) => { for (const w of why) { const m = re.exec(w); if (m) return Number(m[1]) } return null }

function ClarityBars({ lines, hero }: { lines: Record<LineKey, PalmVerdict>; hero: LineKey }) {
  return (
    <div className="flex flex-col gap-2.5" aria-label="선이 또렷한 정도">
      {PALM_LINE_ORDER.map((id) => {
        const p = pctOf(lines[id].why, /또렷하게 이어진 곳 (\d+)%/)
        return (
          <div key={id} className="flex items-center gap-3">
            <span className="w-14 shrink-0 text-sm font-bold" style={{ color: LINE_COLOR[id] }}>{LINE_NAMES[id].ko}</span>
            <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[#efe2cc]">
              <div className="h-full rounded-full" style={{ width: `${p ?? 0}%`, background: LINE_COLOR[id], opacity: p === null ? 0.25 : 1 }} />
            </div>
            <span className="w-14 shrink-0 text-right text-xs font-bold" style={{ color: SOFT }}>{p === null ? '—' : `${p}%`}{id === hero ? ' ★' : ''}</span>
          </div>
        )
      })}
    </div>
  )
}

/** 잰 것 — 퍼센트가 든 것은 작은 막대, 나머지는 칩 */
function Measures({ why }: { why: string[] }) {
  const bars = why.filter((w) => /\d+%/.test(w) && !/또렷하게 이어진 곳/.test(w))
  const chips = why.filter((w) => !/\d+%/.test(w))
  return (
    <div className="flex flex-col gap-2">
      {bars.map((w) => {
        const p = Number(/(\d+)%/.exec(w)![1])
        return (
          <div key={w} className="flex flex-col gap-1">
            <span className="text-xs" style={{ color: SOFT }}>{w}</span>
            <div className="h-2 overflow-hidden rounded-full bg-[#efe2cc]"><div className="h-full rounded-full" style={{ width: `${Math.min(100, p)}%`, background: GOLD }} /></div>
          </div>
        )
      })}
      {chips.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {chips.map((t) => <li key={t} className="rounded-full bg-[#f1e3cc] px-2.5 py-1 text-xs font-semibold" style={{ color: SOFT }}>{t}</li>)}
        </ul>
      )}
    </div>
  )
}

/** 손 모양 2×2 — 손바닥(네모 · 긴) × 손가락(짧은 · 긴), 내 칸을 칠한다 */
function ShapeGrid({ shape }: { shape: string }) {
  const cells = [
    { key: 'shape-earth', name: '땅형', palm: [40, 40], finger: 14 },
    { key: 'shape-air', name: '바람형', palm: [40, 40], finger: 26 },
    { key: 'shape-fire', name: '불형', palm: [34, 52], finger: 14 },
    { key: 'shape-water', name: '물형', palm: [34, 52], finger: 26 },
  ]
  return (
    <div>
      <div className="grid grid-cols-[auto_1fr_1fr] items-center gap-2 text-center">
        <span />
        <span className="text-xs font-bold" style={{ color: SOFT }}>손가락 짧음</span>
        <span className="text-xs font-bold" style={{ color: SOFT }}>손가락 긺</span>
        {[0, 1].map((row) => (
          <div key={row} className="contents">
            <span className="text-xs font-bold [writing-mode:vertical-rl]" style={{ color: SOFT }}>{row ? '긴 손바닥' : '네모 손바닥'}</span>
            {cells.slice(row * 2, row * 2 + 2).map((c) => {
              const on = c.key === shape
              const [pw, ph] = c.palm
              return (
                <div key={c.key} className="flex flex-col items-center rounded-xl py-2" style={{ background: on ? '#fff3e6' : '#f7efe2', boxShadow: on ? `0 0 0 2.5px ${RED}` : undefined }}>
                  <svg viewBox="0 0 60 90" className="h-20 w-14" aria-hidden="true">
                    {[0, 1, 2, 3].map((i) => <rect key={i} x={30 - pw / 2 + i * (pw / 4) + 1} y={88 - ph - c.finger - (i === 1 || i === 2 ? 3 : 0)} width={pw / 4 - 2} height={c.finger + 4} rx="3" fill={on ? '#e8b48a' : '#e5d3bb'} />)}
                    <rect x={30 - pw / 2} y={88 - ph} width={pw} height={ph} rx="7" fill={on ? '#e8b48a' : '#e5d3bb'} />
                  </svg>
                  <span className="text-sm font-black" style={{ color: on ? RED : SOFT }}>{c.name}</span>
                </div>
              )
            })}
          </div>
        ))}
      </div>
      {shape === 'shape-even' && <p className="mt-2 text-center text-sm font-bold" style={{ color: RED }}>네 가지 사이 — 고르게 어울린 손이에요</p>}
    </div>
  )
}

/** 굵은 한 줄 — 인화지에 쓴 「생김새 — 뜻」 줄이 있으면 그것, 없으면 풀이(생김새 → 뜻 → 그래서)의 마지막 문장 */
function keyLine(said: { label: string; text: string }[] | undefined, label: string, reading: string): string {
  const hit = said?.find((x) => x.label === label)
  if (hit) return hit.text
  const parts = (reading.match(/[^.!?。]+[.!?。]?/g) ?? [reading]).map((x) => x.trim()).filter(Boolean)
  return (parts[2] ?? parts[1] ?? parts[0] ?? reading).replace(/^(그래서|그러니|그만큼)\s*/, '')
}

export default function LotteDetail({ report, photos }: { report: LotteReport; /** 인화 원판 그림 주소 — 맨 위 내 얼굴 · 손바닥 */ photos?: { saju: string; palm: string | null } }) {
  const s = report.saju
  const dm = DAY_MASTER[s.dayMaster.gan]
  const year = LOTTE_YEAR[s.sipseong]
  const el = s.dayMaster.element
  const lucky = lotteLuckyOf(s.yongsin)
  const flow = SIP_FLOW[s.sipseong]
  const [nature, yearLine, caution] = s.story.lines
  const palm = report.palm
  const r = palm?.report
  return (
    <div className="flex w-full flex-col items-center gap-12">
      {/* 한눈에 — 내 얼굴 · 내 손바닥 + 큰 글씨 두 개 */}
      <div className="w-full max-w-md rounded-2xl bg-[#81292b] p-4 text-left text-[#f8efe4] shadow-xl">
        <p className="px-1 text-xs font-bold tracking-[0.3em] text-[#e3cb9c]">한눈에 보기</p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <a href="#saju" className="flex flex-col gap-2">
            {photos?.saju && <StripPhoto src={photos.saju} alt="사주 결과지에 들어간 내 사진" />}
            <span className="text-xs text-[#e3cb9c]">2027 사주</span>
            <span className="text-lg font-black leading-tight break-keep">{s.story.keyword}</span>
          </a>
          {palm && (
            <a href="#palm" className="flex flex-col gap-2">
              {photos?.palm && <StripPhoto src={photos.palm} alt="손금 결과지에 들어간 내 손바닥" />}
              <span className="text-xs text-[#e3cb9c]">손금</span>
              <span className="text-lg font-black leading-tight break-keep">{palm.keyword}</span>
            </a>
          )}
        </div>
      </div>

      <Section id="saju" kicker="SAJU · 2027 丁未年" title="사주 풀이">
        <Card label="나의 사주 기둥">
          <PillarTiles pillars={s.pillars} />
          <p className="text-center text-sm" style={{ color: SOFT }}>
            태어난 날의 위 글자가 「나」예요{s.isThreePillar ? ' · 시간을 몰라 세 기둥' : ''} · {s.zodiac}띠
          </p>
          <div className="mt-1 border-t border-dashed pt-4" style={{ borderColor: '#e6d6bd' }}>
            <p className="mb-3 text-sm font-bold" style={{ color: INK }}>내 사주에 든 다섯 기운</p>
            <ElementBars pillars={s.pillars} yongsin={s.yongsin} />
          </div>
        </Card>

        <Card label="나의 기운 · 성향" hot>
          <div className="flex items-center gap-4">
            <div className="flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-full text-4xl text-white shadow-md" style={{ background: EL_COLOR[el], fontFamily: 'serif' }}>{s.dayMaster.hanja}</div>
            <div>
              <p className="text-xl font-black leading-tight" style={{ color: INK }}>{dm.image}</p>
              <p className="text-sm font-bold" style={{ color: EL_COLOR[el] }}>{FG_ELEMENT_WORD[el]}({FG_ELEMENT_HANJA[el]})의 기운</p>
            </div>
          </div>
          {nature && <Printed text={nature} />}
          <Pair items={[{ tag: '강점', text: dm.good, color: '#4f7d4c' }, { tag: '약점', text: dm.weak, color: RED }]} />
          <More label="이 기운이란"><p>{ELEMENT_PLAIN[el]}</p></More>
        </Card>

        <Card label={`2027년 흐름 · ${s.sipseong}(${year.hanja})`} hot>
          <ElementWheel me={el} flow={flow} />
          <p className="text-center text-sm font-bold" style={{ color: RED }}>2027년의 丁火 = {FLOW_SHORT[flow]}</p>
          <p className="text-center text-2xl font-black leading-tight break-keep" style={{ color: INK }}>{s.story.keyword}</p>
          <ul className="flex flex-wrap justify-center gap-1.5">
            {year.title.split('·').map((t) => <li key={t} className="rounded-full px-3 py-1 text-sm font-bold text-white" style={{ background: GOLD }}>{t.trim()}</li>)}
          </ul>
          {yearLine && <Printed text={yearLine} />}
          <More>
            <p>{SIPSEONG_PLAIN[s.sipseong]}</p>
            <ul className="list-disc pl-5">{year.year.filter((t) => t !== yearLine).map((t) => <li key={t}>{t}</li>)}</ul>
          </More>
        </Card>

        <Card label="조심할 점">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-lg font-black text-white" style={{ background: RED }}>!</span>
            {caution && <p className="text-[17px] font-bold leading-snug" style={{ color: INK }}>{caution}</p>}
          </div>
          <ul className="flex flex-col gap-1.5">
            {year.caution.filter((t) => t !== caution).map((t) => <li key={t} className="rounded-lg bg-[#f6ead7]/70 px-3 py-2 text-[15px]">{t}</li>)}
          </ul>
        </Card>

        <Card label="힘이 되는 기운 · 행운">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="flex flex-col items-center gap-1.5 rounded-xl bg-[#f6ead7]/60 py-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full text-2xl text-white" style={{ background: EL_COLOR[s.yongsin], fontFamily: 'serif' }}>{FG_ELEMENT_HANJA[s.yongsin]}</span>
              <span className="text-xs" style={{ color: SOFT }}>기운</span><span className="text-sm font-black" style={{ color: INK }}>{FG_ELEMENT_WORD[s.yongsin]}</span>
            </div>
            <div className="flex flex-col items-center gap-1.5 rounded-xl bg-[#f6ead7]/60 py-3">
              <span className="h-12 w-12 rounded-full border border-black/10 shadow-inner" style={{ background: LUCKY_HEX[lucky.color] ?? GOLD }} />
              <span className="text-xs" style={{ color: SOFT }}>색</span><span className="text-sm font-black" style={{ color: INK }}>{lucky.color}</span>
            </div>
            <div className="flex flex-col items-center gap-1.5 rounded-xl bg-[#f6ead7]/60 py-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#fffaf3] text-2xl" aria-hidden="true">🎁</span>
              <span className="text-xs" style={{ color: SOFT }}>물건</span><span className="text-sm font-black leading-tight" style={{ color: INK }}>{lucky.item}</span>
            </div>
          </div>
          <p className="text-[15px]">{YONGSIN_PLAIN[s.yongsin]}</p>
        </Card>
      </Section>

      <Section id="palm" kicker="PALMISTRY" title="손금 풀이">
        {!palm || !r ? (
          <Card label="손금"><p>이번에는 손금을 읽지 못했어요. 인화한 결과지에 손바닥 사진이 들어 있어요.</p></Card>
        ) : <>
          <Card label="내 손의 네 선" hot>
            <HandMap hero={r.hero.line} fate={palm.fate} />
            <p className="text-center text-xl font-black leading-tight break-keep" style={{ color: INK }}>{palm.keyword}</p>
            <p className="-mt-2 text-center text-sm font-bold" style={{ color: SOFT }}>{palm.title}</p>
            <div className="mt-1 border-t border-dashed pt-4" style={{ borderColor: '#e6d6bd' }}>
              <p className="mb-3 text-sm font-bold" style={{ color: INK }}>선이 또렷하게 이어진 정도</p>
              <ClarityBars lines={r.lines} hero={r.hero.line} />
            </div>
            {palm.random && <p className="text-sm" style={{ color: SOFT }}>손바닥 선을 다 재지 못해, 손 모양에 맞는 일반 풀이로 채웠어요.</p>}
          </Card>

          {PALM_LINE_ORDER.map((id) => {
            const v = r.lines[id]
            const hero = r.hero.line === id
            return (
              <Card key={id} label={`${LINE_NAMES[id].ko} ${LINE_NAMES[id].hanja}${hero ? ' · 가장 뚜렷 ★' : ''}`} hot={hero}>
                <div className="flex items-center gap-3">
                  <span className="h-3 w-10 shrink-0 rounded-full" style={{ background: LINE_COLOR[id] }} />
                  <p className="text-lg font-black leading-tight" style={{ color: INK }}>{v.type}</p>
                </div>
                <Measures why={v.why} />
                <Printed text={keyLine(palm.said, LINE_NAMES[id].ko, v.reading)} />
                {(v.plus || v.tip) && <Pair items={[...(v.plus ? [{ tag: '잘 맞는 일', text: v.plus, color: '#2f4f7f' }] : []), ...(v.tip ? [{ tag: '새해', text: v.tip, color: GOLD }] : [])]} />}
                <More>
                  <p style={{ color: SOFT }}>{PALM_LINE_PLAIN[id]}</p>
                  <p>{v.reading}</p>
                  <Quote c={v.classic} />
                </More>
              </Card>
            )
          })}

          <Card label={`손 모양 · ${r.shape.hanja}`}>
            <ShapeGrid shape={r.shape.key} />
            <p className="text-lg font-black" style={{ color: INK }}>{r.shape.ko}</p>
            <Measures why={r.shape.why} />
            <Printed text={keyLine(palm.said, '손 모양', r.shape.reading)} />
            {r.shape.plus && <Pair items={[{ tag: '잘 맞는 일', text: r.shape.plus, color: '#2f4f7f' }]} />}
            <More><p>{r.shape.reading}</p><Quote c={r.shape.classic} /></More>
          </Card>

          <Card label="손가락">
            <div className="grid grid-cols-3 gap-2">
              {([['엄지', r.fingers.thumb], ['검지 · 약지', r.fingers.indexRing], ['새끼', r.fingers.little]] as const).map(([name, v]) => (
                <div key={name} className="flex flex-col items-center gap-1 rounded-xl bg-[#f6ead7]/60 px-2 py-3 text-center">
                  <span className="text-xs font-bold" style={{ color: GOLD }}>{name}</span>
                  <span className="text-sm font-black leading-tight break-keep" style={{ color: INK }}>{v.type}</span>
                </div>
              ))}
            </div>
            <More>
              {([['엄지', r.fingers.thumb], ['검지 · 약지', r.fingers.indexRing], ['새끼손가락', r.fingers.little]] as const).map(([name, v]) => (
                <p key={name}><b style={{ color: RED }}>{name}</b> {v.reading}</p>
              ))}
            </More>
          </Card>

          <Card label="아쉬운 자리 · 맺음">
            <Pair items={[{ tag: r.weak.part, text: r.weak.minus, color: RED }, { tag: '행운', text: `${r.lucky.color} · ${r.lucky.item}`, color: GOLD }]} />
            <p className="text-[15px]">{r.closing}</p>
            <Quote c={r.closingClassic} />
          </Card>
        </>}
      </Section>

      <p className="max-w-md px-2 text-sm leading-relaxed break-keep" style={{ color: '#8a6d5f' }}>
        사주 · 손금 풀이는 전통 명리 · 수상학의 일반적인 해석을 쉬운 말로 옮긴 것이에요. 새해를 즐겁게 시작하는 재미로 봐 주세요.
      </p>
    </div>
  )
}
