// 롯데시네마 cine SALON 「자세한 결과지」(?v=l, 2026-12-30 사용자 — 인화지 QR 아래 「자세히 보기」로 들어오면 사주 · 손금 보고서).
// 부스가 올린 풀이 데이터(사진 토큰-r1, src/lib/booth/programs/lotte-report.ts)를 펼친다.
// 3판(2026-12-30 사용자 「클로드가 만든 티가 난다」 → 목업 넷 가운데 C안 「상영관」을 고름, design-review/lotte-cine-review/phone-mock-1230):
//   어두운 극장 · 붉은 벨벳 커튼 · 금줄. 맨 위 무대 스크린에 내 얼굴 + 올해 열쇠말, 그 아래 REEL 1 사주 · REEL 2 2027 · REEL 3 손금.
//   둥근 카드 · 색 알약 · 이모지 · 오행 다섯 색은 쓰지 않는다(빨강 · 금 · 크림만). 「선 또렷함 %」 막대는 뺐다 — ★(판정 세기)과 숫자가 어긋나 보여서.
//   서버에서 그린다(접기는 <details>, 자바스크립트 없음). 모양은 salon.css(lcs-).
import './salon.css'
import { FG_ELEMENT_HANJA, FG_ELEMENT_WORD } from '@/lib/funground/saju-reading'
import { LINE_NAMES, type Classic, type LineKey } from '@/lib/booth/programs/palm-reading'
import { DAY_MASTER } from '@/lib/booth/programs/reading'
import { LOTTE_YEAR, lotteLuckyOf } from '@/lib/booth/programs/lotte-saju-lines'
import { ELEMENT_PLAIN, PALM_LINE_PLAIN, SIPSEONG_PLAIN, YONGSIN_PLAIN, type LotteReport } from '@/lib/booth/programs/lotte-report'
import type { Element, Sipseong } from '@/lib/saju'

const GOLD = '#d2b07a', HOT = '#e0524d', ON = '#c23a3f', SOFT = '#b49a86'

const ELEMENTS: Element[] = ['목', '화', '토', '금', '수']
const HANJA_EL: Record<string, Element> = {
  甲: '목', 乙: '목', 丙: '화', 丁: '화', 戊: '토', 己: '토', 庚: '금', 辛: '금', 壬: '수', 癸: '수',
  寅: '목', 卯: '목', 巳: '화', 午: '화', 辰: '토', 戌: '토', 丑: '토', 未: '토', 申: '금', 酉: '금', 亥: '수', 子: '수',
}

/** 2027 丁(火)이 내 일간과 어떤 관계인지 — 순환도 화살표 방향 */
type Flow = 'same' | 'out-gen' | 'out-ctl' | 'in-ctl' | 'in-gen'
const SIP_FLOW: Record<Sipseong, Flow> = { 비견: 'same', 겁재: 'same', 식신: 'out-gen', 상관: 'out-gen', 편재: 'out-ctl', 정재: 'out-ctl', 편관: 'in-ctl', 정관: 'in-ctl', 편인: 'in-gen', 정인: 'in-gen' }
const FLOW_SHORT: Record<Flow, string> = { same: '나와 같은 기운', 'out-gen': '내가 만들어 내는 기운', 'out-ctl': '내가 다스리는 기운', 'in-ctl': '나를 다스리는 기운', 'in-gen': '나를 돕는 기운' }

/** 화면에 보이는 손금 차례 — 가장 먼저 눈에 드는 감정선부터 */
const LINE_SHOW: LineKey[] = ['heart', 'head', 'life', 'fate']

// ── 작은 부품
function Reel({ id, reel, title, lead, children }: { id?: string; reel: string; title: string; lead?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section id={id} className="lcs-sec">
      <p className="lcs-reel">{reel}</p>
      <h2 className="lcs-h2">{title}</h2>
      {lead && <p className="lcs-lead">{lead}</p>}
      {children}
    </section>
  )
}

/** 접은 풀이 — 「풀이 전부 보기」 */
function More({ children }: { children: React.ReactNode }) {
  return (
    <details className="lcs-more">
      <summary><span className="o">풀이 전부 보기 ▾</span><span className="c">접기 ▴</span></summary>
      <div className="body">{children}</div>
    </details>
  )
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="item"><b>{label}</b>{children}</div>
}

function Quote({ c }: { c?: Classic }) {
  if (!c) return null
  return (
    <figure className="lcs-q">
      <blockquote lang="zh-Hant">{c.text}</blockquote>
      <figcaption>「{c.ko}」 — {c.src}</figcaption>
    </figure>
  )
}

/** 인화 원판(1800×600)의 첫 칸(사진, x60~420 · y100~535)만 보이게 */
function stripCrop(src: string): React.CSSProperties {
  return { backgroundImage: `url('${src}')`, backgroundSize: `${(1800 / 360) * 100}% auto`, backgroundPosition: `${(60 / 1440) * 100}% ${(100 / 165) * 100}%` }
}

// ── 사주 그림
function count(pillars: LotteReport['saju']['pillars']) {
  const c: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 }
  for (const p of pillars) for (const ch of p.hanja ?? '') { const el = HANJA_EL[ch]; if (el) c[el]++ }
  return c
}

function Pillars({ pillars }: { pillars: LotteReport['saju']['pillars'] }) {
  return (
    <div className="lcs-marq">
      {pillars.filter((p) => p.hanja).map((p) => {
        const me = p.label === '일주'
        const [a, b] = [p.hanja![0], p.hanja![1]]
        return (
          <div key={p.label} className={me ? 'me' : undefined}>
            {me && <span className="tag">나</span>}
            <small>{p.label}</small>
            <strong>{a}<br />{b}</strong>
            <em>{[a, b].map((ch) => FG_ELEMENT_HANJA[HANJA_EL[ch]] ?? '').join(' · ')}</em>
          </div>
        )
      })}
    </div>
  )
}

function ElementBars({ pillars, yongsin }: { pillars: LotteReport['saju']['pillars']; yongsin: Element }) {
  const c = count(pillars)
  const max = Math.max(1, ...Object.values(c))
  return (
    <div className="lcs-els" aria-label="내 사주에 든 다섯 기운">
      {ELEMENTS.map((el) => (
        <div key={el} className={el === yongsin ? 'on' : undefined}>
          {FG_ELEMENT_HANJA[el]}
          <i><b style={{ width: `${(c[el] / max) * 100}%` }} /></i>
          <small>{el === yongsin ? '채우면 좋아요' : `${FG_ELEMENT_WORD[el]} ${c[el]}`}</small>
        </div>
      ))}
    </div>
  )
}

/** 오행 순환도 — 다섯 기운, 나(일간)와 2027 丁火 사이 화살표 */
function ElementWheel({ me, flow }: { me: Element; flow: Flow }) {
  const pos: Record<Element, [number, number]> = { 목: [130, 34], 화: [222, 100], 토: [188, 208], 금: [72, 208], 수: [38, 100] }
  const year: Element = '화'
  const [ax, ay] = pos[year], [bx, by] = pos[me]
  const inward = flow.startsWith('in')
  const from = inward ? [ax, ay] : [bx, by], to = inward ? [bx, by] : [ax, ay]
  const dx = to[0] - from[0], dy = to[1] - from[1], len = Math.hypot(dx, dy) || 1
  const s = [from[0] + (dx / len) * 26, from[1] + (dy / len) * 26], e = [to[0] - (dx / len) * 32, to[1] - (dy / len) * 32]
  const same = me === year
  return (
    <svg viewBox="0 0 260 262" width="230" role="img" aria-label={`오행 순환도 — 2027 丁火는 ${FLOW_SHORT[flow]}`}>
      <defs><marker id="lcs-ar" viewBox="0 0 10 10" refX="6" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M0 0L10 5L0 10z" fill={ON} /></marker></defs>
      <circle cx="130" cy="128" r="94" fill="none" stroke={GOLD} strokeWidth=".8" strokeDasharray="2 4" />
      {ELEMENTS.map((el) => {
        const [x, y] = pos[el], hot = el === me || el === year
        return (
          <g key={el}>
            <circle cx={x} cy={y} r="24" fill={hot ? ON : 'transparent'} stroke={hot ? ON : GOLD} strokeWidth="1" />
            <text x={x} y={y + 1} textAnchor="middle" dominantBaseline="middle" fontFamily="lcs-song, serif" fontSize="20" fill={hot ? '#fbf3e6' : GOLD}>{FG_ELEMENT_HANJA[el]}</text>
          </g>
        )
      })}
      {flow === 'same'
        ? <text x="130" y="132" textAnchor="middle" fontFamily="lcs-pre, sans-serif" fontSize="12" fontWeight="700" fill={HOT}>같은 기운이 들어와요</text>
        : <line x1={s[0]} y1={s[1]} x2={e[0]} y2={e[1]} stroke={ON} strokeWidth="2" markerEnd="url(#lcs-ar)" />}
      <text x={bx} y={by + 42} textAnchor="middle" fontFamily="lcs-pre, sans-serif" fontSize="11" fontWeight="700" fill={HOT}>{same ? '나 · 2027 丁火' : '나'}</text>
      {!same && <text x={ax} y={ay + 42} textAnchor="middle" fontFamily="lcs-pre, sans-serif" fontSize="11" fontWeight="700" fill={HOT}>2027 丁火</text>}
    </svg>
  )
}

// ── 손금 그림
/** 손 선화 — 금줄 손 윤곽 + 네 선, 가장 뚜렷한 선은 붉고 굵게. 운명선이 안 보였으면 점선 */
function HandMap({ hero, fate }: { hero: LineKey; fate: boolean }) {
  const d: Record<LineKey, string> = {
    heart: 'M150 158 C132 150 110 148 84 154',
    head: 'M66 178 C92 182 118 192 142 206',
    life: 'M68 172 C54 195 60 225 84 250',
    fate: 'M108 250 C107 220 106 195 104 165',
  }
  const tag: Record<LineKey, [number, number, 'start' | 'end' | 'middle']> = { heart: [160, 150, 'start'], head: [150, 214, 'start'], life: [40, 236, 'end'], fate: [112, 272, 'middle'] }
  return (
    <svg viewBox="-10 30 220 252" width="210" style={{ overflow: 'visible' }} role="img" aria-label="손금 네 선 그림">
      <path d="M62 255 C60 225 52 205 38 188 C26 172 16 156 22 146 C28 138 40 142 50 154 L62 168 L60 98 C60 88 74 88 75 98 L77 140 L78 58 C78 47 93 47 94 58 L96 136 L98 44 C98 33 114 33 114 44 L115 136 L119 60 C119 50 134 50 134 60 L134 142 L140 96 C141 86 154 87 154 97 L150 170 C148 205 140 228 138 255"
        fill="none" stroke={GOLD} strokeWidth="1.2" strokeLinejoin="round" />
      {LINE_SHOW.map((k) => (
        <path key={k} d={d[k]} fill="none" stroke={k === hero ? HOT : GOLD} strokeWidth={k === hero ? 3.2 : 1.6} strokeLinecap="round" strokeDasharray={k === 'fate' && !fate ? '3 5' : undefined} />
      ))}
      {LINE_SHOW.map((k) => (
        <text key={k} x={tag[k][0]} y={tag[k][1]} textAnchor={tag[k][2]} fontFamily="lcs-gowun, serif" fontSize="11" fontWeight={k === hero ? 700 : 400} fill={k === hero ? HOT : SOFT}>
          {LINE_NAMES[k].ko}{k === 'fate' && !fate ? ' (옅음)' : ''}
        </text>
      ))}
    </svg>
  )
}

/** 손 모양 2×2 — 손바닥(네모 · 긴) × 손가락(짧은 · 긴), 선으로만. 내 칸만 붉게 */
function ShapeGrid({ shape }: { shape: string }) {
  const cells: [string, string, number, number][] = [['shape-earth', '땅형', 0, 0], ['shape-air', '바람형', 1, 0], ['shape-fire', '불형', 0, 1], ['shape-water', '물형', 1, 1]]
  const t = { fontFamily: 'lcs-pre, sans-serif', fontSize: 10, fill: SOFT }
  return (
    <svg viewBox="0 0 300 210" width="290" role="img" aria-label="손 모양 네 가지">
      <text x="120" y="16" textAnchor="middle" {...t}>손가락 짧음</text>
      <text x="235" y="16" textAnchor="middle" {...t}>손가락 긺</text>
      <text x="50" y="72" textAnchor="end" {...t}>네모 손바닥</text>
      <text x="50" y="164" textAnchor="end" {...t}>긴 손바닥</text>
      {cells.map(([k, n, cx, cy]) => {
        const x0 = 70 + cx * 115, y0 = 26 + cy * 92, hot = k === shape
        const pw = cy ? 30 : 38, ph = cy ? 40 : 32, fl = cx ? 24 : 12
        const px = x0 + 50 - pw / 2, py = y0 + 70 - ph
        const c = hot ? HOT : GOLD
        return (
          <g key={k}>
            {hot && <rect x={x0} y={y0} width="100" height="84" fill="none" stroke={HOT} strokeWidth="1.2" />}
            {[0, 1, 2, 3].map((i) => <rect key={i} x={px + (i * pw) / 4 + 1} y={py - fl - (i === 1 || i === 2 ? 3 : 0)} width={pw / 4 - 2} height={fl + 3} rx="3" fill="none" stroke={c} strokeWidth="1" />)}
            <rect x={px} y={py} width={pw} height={ph} rx="6" fill={hot ? HOT : 'none'} fillOpacity={hot ? 0.14 : 0} stroke={c} strokeWidth="1" />
            <text x={x0 + 50} y={y0 + 80} textAnchor="middle" fontFamily="lcs-pre, sans-serif" fontSize="11" fontWeight={hot ? 800 : 500} fill={hot ? HOT : SOFT}>{n}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** 「생김새 — 뜻」 줄을 둘로 — 위 작은 글(생김새), 아래 본문(뜻) */
function Said({ text }: { text: string }) {
  const [a, b] = text.split(/\s+—\s+/)
  return <p>{b ? <><em>{a}</em>{b}</> : text}</p>
}

/** 한 줄 — 인화지에 쓴 「생김새 — 뜻」 줄이 있으면 그것, 없으면 풀이(생김새 → 뜻 → 그래서)의 마지막 문장 */
function keyLine(said: { label: string; text: string }[] | undefined, label: string, reading: string): string {
  const hit = said?.find((x) => x.label === label)
  if (hit) return hit.text
  const parts = (reading.match(/[^.!?。]+[.!?。]?/g) ?? [reading]).map((x) => x.trim()).filter(Boolean)
  return (parts[2] ?? parts[1] ?? parts[0] ?? reading).replace(/^(그래서|그러니|그만큼)\s*/, '')
}

export default function LotteDetail({ report, photos, jumps, note }: {
  report: LotteReport
  /** 인화 원판 그림 주소 — 무대 스크린의 내 얼굴 */
  photos?: { saju: string; palm: string | null }
  /** 무대 아래 바로 가기(사주 · 손금 · 저장) */
  jumps?: { id: string; label: string }[]
  /** 무대 맨 아래 작은 줄(보관 기간 등) */
  note?: string
}) {
  const s = report.saju
  const dm = DAY_MASTER[s.dayMaster.gan]
  const year = LOTTE_YEAR[s.sipseong]
  const el = s.dayMaster.element
  const lucky = lotteLuckyOf(s.yongsin)
  const flow = SIP_FLOW[s.sipseong]
  const [nature, yearLine, caution] = s.story.lines
  const palm = report.palm
  const r = palm?.report
  const pillarCount = s.pillars.filter((p) => p.hanja).length
  return (
    <>
      {/* 무대 — 커튼 · 스크린에 내 얼굴 · 올해 열쇠말 */}
      <header className="lcs-stage">
        <div className="lcs-valance" aria-hidden="true" />
        <div className="lcs-curtain l" aria-hidden="true" /><div className="lcs-curtain r" aria-hidden="true" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="lcs-logo" src="/assets/booth-programs/lotte-cine/logo-gold.png" alt="cine SALON" width={124} height={27} />
        <p className="lcs-now">NOW SHOWING</p>
        {photos?.saju && <div className="lcs-screen"><div role="img" aria-label="결과지에 들어간 내 사진" style={stripCrop(photos.saju)} /></div>}
        <h1 className="lcs-title">{s.story.keyword}</h1>
        <p className="lcs-sub"><i>a 2027</i> 丁未年 <i>picture</i> · {year.title}</p>
        <div className="lcs-bulbs" aria-hidden="true">{Array.from({ length: 11 }, (_, i) => <i key={i} />)}</div>
        {jumps && jumps.length > 1 && (
          <nav className="lcs-jumps" aria-label="바로 가기">{jumps.map((j) => <a key={j.id} href={`#${j.id}`}>{j.label}</a>)}</nav>
        )}
        {note && <p className="lcs-note">{note}</p>}
      </header>

      <div className="lcs-col">
        <Reel id="saju" reel="REEL 1 · SAJU" title={`나의 ${pillarCount === 4 ? '네' : '세'} 기둥`}
          lead={<>가운데 날 기둥의 위 글자 <em>{s.dayMaster.hanja}</em>가 「나」예요 — {dm.image}.{s.isThreePillar ? ' 태어난 시는 넣지 않았어요.' : ''} {s.zodiac}띠예요.</>}>
          <Pillars pillars={s.pillars} />
          <ElementBars pillars={s.pillars} yongsin={s.yongsin} />
          {nature && <p className="lcs-line">{nature}</p>}
          <div className="lcs-duo"><div><b>강점</b>{dm.good}</div><div><b>약점</b>{dm.weak}</div></div>
          <More>
            <Item label={`${FG_ELEMENT_WORD[el]}(${FG_ELEMENT_HANJA[el]})의 기운`}>{ELEMENT_PLAIN[el]}</Item>
            <Item label={`채우면 좋은 기운 · ${FG_ELEMENT_WORD[s.yongsin]}(${FG_ELEMENT_HANJA[s.yongsin]})`}>{YONGSIN_PLAIN[s.yongsin]}</Item>
          </More>
        </Reel>

        <Reel reel="REEL 2 · 2027" title="정미년의 흐름">
          <div className="lcs-panel"><ElementWheel me={el} flow={flow} /></div>
          <p className="lcs-cap">2027년의 丁火는 <b>{FLOW_SHORT[flow]}</b> · {s.sipseong}({year.hanja})</p>
          <p className="lcs-big">{s.story.keyword}</p>
          {yearLine && <p className="lcs-line">{yearLine}</p>}
          <div className="lcs-duo">
            <div><b>조심</b>{caution}</div>
            <div><b>행운</b>{lucky.color} · {lucky.item}<br /><span>{FG_ELEMENT_WORD[s.yongsin]}({FG_ELEMENT_HANJA[s.yongsin]}) 기운</span></div>
          </div>
          <More>
            <Item label={`${s.sipseong} · ${year.title}`}>{SIPSEONG_PLAIN[s.sipseong]}</Item>
            <Item label="올해는"><ul>{year.year.filter((t) => t !== yearLine).map((t) => <li key={t}>{t}</li>)}</ul></Item>
            <Item label="이런 때 조심"><ul>{year.caution.filter((t) => t !== caution).map((t) => <li key={t}>{t}</li>)}</ul></Item>
            {s.story.wish && <Item label="새해 한마디">{s.story.wish}</Item>}
          </More>
        </Reel>

        {!palm || !r ? (
          <Reel id="palm" reel="REEL 3 · PALM" title="손금" lead="이번에는 손금을 읽지 못했어요. 인화한 결과지에 손바닥 사진이 들어 있어요.">{null}</Reel>
        ) : (
          <Reel id="palm" reel="REEL 3 · PALM" title={palm.keyword} lead={`${palm.title} · ${LINE_NAMES[r.hero.line].ko}이 가장 뚜렷해요.`}>
            <div className="lcs-panel"><HandMap hero={r.hero.line} fate={palm.fate} /></div>
            <div className="lcs-rows">
              {LINE_SHOW.map((id) => {
                const v = r.lines[id]
                return (
                  <div key={id} className={`lcs-row${r.hero.line === id ? ' hero' : ''}`}>
                    <b>{LINE_NAMES[id].ko}</b>
                    <Said text={keyLine(palm.said, LINE_NAMES[id].ko, v.reading)} />
                  </div>
                )
              })}
            </div>
            <More>
              {LINE_SHOW.map((id) => {
                const v = r.lines[id]
                return (
                  <Item key={id} label={`${LINE_NAMES[id].ko} ${LINE_NAMES[id].hanja} · ${v.type}`}>
                    <span className="soft">{PALM_LINE_PLAIN[id]}</span><br />{v.reading}
                    {v.plus && <><br /><span className="soft">잘 맞는 일 —</span> {v.plus}</>}
                    <Quote c={v.classic} />
                  </Item>
                )
              })}
            </More>

            <div className="lcs-panel" style={{ padding: '14px 0' }}><ShapeGrid shape={r.shape.key} /></div>
            <p className="lcs-big" style={{ fontSize: 24 }}>{r.shape.ko}</p>
            {r.shape.key === 'shape-even' && <p className="lcs-cap">네 가지 사이 — 고르게 어울린 손이에요</p>}
            <div className="lcs-rows">
              <div className="lcs-row"><b>손 모양</b><Said text={keyLine(palm.said, '손 모양', r.shape.reading)} /></div>
              {palm.said.filter((x) => x.label === '새해').map((x) => <div key={x.label} className="lcs-row"><b>새해</b><p>{x.text}</p></div>)}
            </div>
            <div className="lcs-fingers">
              {([['엄지', r.fingers.thumb], ['검지 · 약지', r.fingers.indexRing], ['새끼', r.fingers.little]] as const).map(([name, v]) => (
                <div key={name}><b>{name}</b><span>{v.type}</span></div>
              ))}
            </div>
            <div className="lcs-duo">
              <div><b>아쉬운 자리 · {r.weak.part}</b>{r.weak.minus}</div>
              <div><b>손금 행운</b>{r.lucky.color} · {r.lucky.item}</div>
            </div>
            {palm.random && <p className="lcs-cap" style={{ marginTop: 14 }}>손바닥 선을 다 재지 못해, 손 모양에 맞는 일반 풀이로 채웠어요.</p>}
            <More>
              <Item label={`손 모양 ${r.shape.hanja} · ${r.shape.ko}`}>{r.shape.reading}{r.shape.plus && <><br /><span className="soft">잘 맞는 일 —</span> {r.shape.plus}</>}<Quote c={r.shape.classic} /></Item>
              {([['엄지', r.fingers.thumb], ['검지 · 약지', r.fingers.indexRing], ['새끼손가락', r.fingers.little]] as const).map(([name, v]) => (
                <Item key={name} label={`${name} · ${v.type}`}>{v.reading}</Item>
              ))}
              <Item label="맺음">{r.closing}<Quote c={r.closingClassic} /></Item>
            </More>
          </Reel>
        )}
      </div>
    </>
  )
}
