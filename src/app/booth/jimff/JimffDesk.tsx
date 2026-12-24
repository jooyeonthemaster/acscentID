'use client'

// 「JIMFFLEX 데스크」(2026-12-18) — 부스 PC 와 다른 PC. 모니터 두 대: 직원 화면(고르기 · 인화)과 손님 화면(크게 보여 주기).
//   /booth?app=jimff-desk               손님 화면(TV · 큰 모니터) — 데스크 앱의 첫 창
//   /booth?app=jimff-desk&screen=staff  직원 화면(주 모니터)
// 부스 PC 의 결과는 매장망으로 받는다(src/lib/booth/jimff/desk.ts · tools/booth-app/app/gallery-server.js). 인터넷이 없어도 된다.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ArrowLeftRight, Ban, Expand, Eye, Gamepad2, House, Monitor, Printer, ShieldCheck, Trash2, Wifi, WifiOff, X } from 'lucide-react'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { PROGRAM_INFO, type JimffProgram } from '@/lib/booth/jimff/link'
import { kstToday } from '@/lib/booth/jimff/settings'
import {
  DEMO_BOOTH, DESK_PIN, DeskError, deskFileData, deskFileUrl, deskList, findBoothByCode, openDeskChannel, readDeskBooth, writeDeskBooth,
  type DeskBooth, type DeskItem, type DeskListing, type DeskMaking, type DeskMessage, type GuestView, deskDelete
} from '@/lib/booth/jimff/desk'
import { makeScreenQr } from '../programs/save'
import { FlapBoard, HostMark, RedFilm, type Burst } from './Flap'
import { AdminPin, JimffAppAdmin } from './JimffAppAdmin'
import { useOps } from './use-ops'
import { PAPER_LOW, usePrinterPaper } from './use-printer-media'
import { sfx } from './jimff-sound'
import { JimffRemote } from './JimffRemote'
import './jimff.css'
import './jimff-desk.css'

const POLL_MS = 3000
/** 합성에 드는 어림 시간 — 「만드는 중」 막대가 이만큼에 거의 찬다(퇴장 화면 「약 2분 뒤」와 같게) */
const MAKING_EST_MS = 120_000
const mmss = (ms: number) => { const t = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` }
/** 손님 화면에 한 장을 띄워 두고 아무것도 안 하면 대기로 */
const GUEST_IDLE_MS = 4 * 60_000
const PRINTED_KEY = 'jimff-desk-printed'
/** 부스가 맡긴 인화를 받자마자 뽑기(인화하는 곳 = 안내데스크) — 기본 켬. 이 데스크에 프린터가 없으면 끈다 */
const AUTO_PRINT_KEY = 'jimff-desk-autoprint'
/** 인화 승인(2026-12-18 밤 사용자 「관리자가 승인해야 프린트 · 켜고 끌 수 있게」) — 켜면 부스가 맡긴 인화를 바로 뽑지 않고
 *  「승인 기다림」에 올려 두고, 직원이 「승인 · 인화」를 눌러야 뽑는다. 「안 뽑기」는 그 장을 목록에서 내린다. 기본 켬 */
const APPROVE_KEY = 'jimff-desk-approve'
const DECLINED_KEY = 'jimff-desk-declined'
/** 데스크 한 번 인화 상한 — 부스 운영자 화면 인화 매수(4장)와 맞춘다(점검 S-4) */
const DESK_MAX_COPIES = 4
/** 승인 없이 바로 뽑는 것은 맡긴 지 30분 안의 것만 — 데스크가 꺼져 있던 사이 쌓인 것을 한꺼번에 뽑지 않게. 승인 카드는 3시간 남는다(4차 점검 D-7) */
const AUTO_MAX_AGE_MS = 30 * 60_000
/** 인화 대기 카드가 이만큼 기다리면 「n분째 대기」 */
const OLD_WAIT_MS = 10 * 60_000
/** 프린터로 보낸 뒤 같은 사진 「인화」를 잠깐 막는다 — 용지 · 리본이 없을 때 여러 번 눌러 나중에 몇 장씩 나오지 않게(4차 점검 D-6) */
const PRINT_COOL_MS = 20_000
/** 화면 한 대(solo) — 썸네일은 흐리게, 누른 사진만 잠깐 또렷하게(4차 점검 D-1) */
const PEEK_MS = 8_000
/** 크게 보기(화면 한 대) — 이만큼 손대지 않으면 닫는다(5차 점검 D-17: 4분은 길었다) */
const BIG_IDLE_MS = 2 * 60_000
/** 번호 칸에 친 번호 — 이만큼 그대로면 비운다(5차 점검 D-12) */
const QUERY_IDLE_MS = 60_000
/** 다른 날을 고른 채 두면 이만큼 뒤 오늘로(4차 점검 D-9) */
const OTHER_DAY_MS = 10 * 60_000
const askOf = (n?: number) => Math.min(DESK_MAX_COPIES, Math.max(1, n ?? 1))

/** 「Failed to fetch」 · 「signal timed out」 같은 영어 오류를 손님 · 직원이 읽을 말로(점검 S-12) */
function koreanError(e: unknown): string {
  const m = e instanceof Error ? e.message : ''
  if (!m || /fetch|network|timed? ?out|abort|signal/i.test(m)) return '부스 PC 나 프린터가 응답하지 않아요. 연결을 확인하고 다시 눌러 주세요.'
  if (!/[가-힣]/.test(m)) return `프린터가 받지 않았어요(${m}).`
  return m
}

function useFit() {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const measure = () => setScale(Math.min(window.innerWidth / 1920, window.innerHeight / 1080))
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  return scale
}

// 시각 · 날짜는 늘 한국 시간 — PC 시간대 설정과 상관없이(2026-12-22 부스 PC 시간대가 한국이 아니었다)
const hhmm = (t: number) => new Date(t + 9 * 3600_000).toISOString().slice(11, 16)
const dayLabel = (day: string, today: string) => {
  if (day === today) return '오늘'
  const [, m, d] = day.split('-').map(Number)
  return `${m}/${d}`
}
const todayOf = () => kstToday()
const programName = (p: DeskItem['program']) => (p ? PROGRAM_INFO[p as JimffProgram]?.name ?? p : '사진')

function readDeclined(): Record<string, number> {
  try {
    const all = JSON.parse(localStorage.getItem(DECLINED_KEY) ?? '{}') as Record<string, number>
    // 부스 쪽 맡김은 30분만 보이므로 하루 지난 것은 버린다
    return Object.fromEntries(Object.entries(all).filter(([, at]) => Date.now() - at < 86_400_000))
  } catch { return {} }
}

function readPrinted(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(PRINTED_KEY) ?? '{}') as Record<string, number> } catch { return {} }
}

// ── 직원 화면

type PrintState = { id: string; copies: number; state: 'sending' | 'sent' | 'preview' | 'failed'; error?: string } | null

export function JimffDeskStaff({ demo = false, solo: soloProp = false }: { demo?: boolean; solo?: boolean }) {
  const scale = useFit()
  /** 터치 모니터 한 대로 쓰는 데스크(2026-12-18 사용자) — 손님 화면 없이, 번호를 넣으면 이 화면에 크게(앱은 solo=1 을 붙여 연다) */
  const [solo] = useState(() => soloProp || (typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('solo')))
  /** 크게 보기(solo) — 손님에게 이 화면을 돌려 보여 준다 · QR */
  const [big, setBig] = useState<{ item: DeskItem; qr: string | null } | null>(null)
  /** 합성 중 카드의 사주 · 관상 QR(주소 → 그림) · 크게 본 합성 중 카드 */
  const [makingQr, setMakingQr] = useState<Record<string, string>>({})
  const [bigMaking, setBigMaking] = useState<string | null>(null)
  const [pad, setPad] = useState(false)
  const [remote, setRemote] = useState<'none' | 'pin' | 'open'>('none')
  const [booth, setBooth] = useState<DeskBooth | null>(null)
  const [setup, setSetup] = useState(false)
  const [items, setItems] = useState<DeskItem[]>([])
  const [boothName, setBoothName] = useState('')
  const [error, setError] = useState<DeskError | null>(null)
  const [filter, setFilter] = useState<'all' | JimffProgram>('all')
  /** 직원이 고른 날 — 없으면 부스 PC 의 오늘을 따라간다(밤새 켜 두어도 다음 날로, 점검 S-9) */
  const [pickedDay, setPickedDay] = useState<string | null>(null)
  const [boothToday, setBoothToday] = useState<string>(todayOf())
  const [days, setDays] = useState<DeskListing['days']>([])
  const [query, setQuery] = useState('')
  /** 번호 칸 — 엔터 · 「보이기」를 눌러야 손님 화면에(한 자리만 쳐도 남의 사진이 뜨지 않게, 점검 S-6) */
  const [setupNote, setSetupNote] = useState<string | null>(null)
  const [selected, setSelected] = useState<string | null>(null)
  const [shown, setShown] = useState<string | null>(null)
  const [copies, setCopies] = useState(1)
  const [print, setPrint] = useState<PrintState>(null)
  const [printed, setPrinted] = useState<Record<string, number>>({})
  /** 부스가 맡긴 인화(최근 30분) · 받자마자 뽑기 켬 · 이미 뽑아 본 것(실패해도 다시 저절로 뽑지 않는다 — 직원이 「인화」로) */
  const [queue, setQueue] = useState<DeskItem[]>([])
  /** 부스가 합성하는 중인 번호 — 목록 맨 앞에 「만드는 중」 카드로(2026-12-22 사용자) */
  const [making, setMaking] = useState<DeskMaking[]>([])
  const [autoPrint, setAutoPrint] = useState(true)
  const [approve, setApprove] = useState(true)
  const [declined, setDeclined] = useState<Record<string, number>>({})
  const autoTried = useRef(new Set<string>())
  /** 방금 프린터로 보낸 사진(잠깐 다시 못 누름) · 화면 한 대에서 잠깐 또렷하게 보이는 사진 */
  const [cool, setCool] = useState<string | null>(null)
  const [peek, setPeek] = useState<string | null>(null)
  /** 목록을 받은 때 — 「NEW」(5분 안) 를 가린다 */
  const [now, setNow] = useState(0)
  const channel = useRef<ReturnType<typeof openDeskChannel> | null>(null)
  const refindAt = useRef(0)
  const viewRef = useRef<GuestView>({ t: 'idle' })
  /** 손님 화면 보이기 차례 — 늦게 끝난 앞 요청(QR 만들기)이 덮어쓰지 않게 */
  const showSeq = useRef(0)
  const shell = getBoothShell()
  const paper = usePrinterPaper(!demo)
  const paperLeft = paper.left
  /** 장수 칸을 누르면 이유 · 설명을 잠깐 띄운다(2026-12-24 「— 만 나오는데 왜?」) */
  const [paperInfo, setPaperInfo] = useState(false)
  useEffect(() => {
    if (!paperInfo) return
    const t = window.setTimeout(() => setPaperInfo(false), 10_000)
    return () => window.clearTimeout(t)
  }, [paperInfo])
  const day = pickedDay ?? boothToday

  useEffect(() => {
    // 데모는 저장한 부스 · 인화 기록을 쓰지 않는다(이 브라우저가 실제 데스크여도 섞이지 않게)
    const saved = demo ? DEMO_BOOTH : readDeskBooth()
    setBooth(saved)
    setSetup(!saved)
    if (demo) return
    setPrinted(readPrinted())
    try { setAutoPrint(localStorage.getItem(AUTO_PRINT_KEY) !== 'off'); setApprove(localStorage.getItem(APPROVE_KEY) !== 'off') } catch { /* */ }
    setDeclined(readDeclined())
  }, [demo])

  // 손님 창에 지금 보일 것. 대기 화면에는 다른 손님 사진을 돌리지 않는다(점검 「결정 3」 — 동의 문구에 공개 이야기가 없다)
  const sendView = useCallback((view: GuestView) => {
    viewRef.current = view
    channel.current?.post({ t: 'view', view, recent: [] })
  }, [])
  useEffect(() => {
    const ch = openDeskChannel((m: DeskMessage) => { if (m.t === 'hello') sendView(viewRef.current) })
    channel.current = ch
    return () => ch.close()
  }, [sendView])

  // 목록 — 3초마다 그날 것을 통째로(폰 주소가 늦게 붙는 것도 같이 받는다)
  useEffect(() => {
    if (!booth) return
    let alive = true, timer = 0
    const pull = async () => {
      try {
        const got = await deskList(booth, pickedDay ?? undefined)
        if (!alive) return
        setItems(got.items); setBoothName(got.name); setError(null)
        setBoothToday(got.today); setDays(got.days); setQueue(got.queue); setMaking(got.making)
        setNow(got.now)
      } catch (e) {
        if (!alive) return
        const err = e instanceof DeskError ? e : new DeskError('부스 PC 에 연결되지 않아요.', 'net')
        setError(err)
        // 번호가 다르거나 잠겼으면 더 묻지 않는다 — 3초마다 틀린 번호로 물어 스스로 잠기던 것(점검 S-7). 번호 창을 연다
        if (err.kind !== 'net') { setSetupNote(err.message); setSetup(true); return }
        // 닿지 않으면(부스 PC 주소가 바뀜 · 잠깐 꺼짐) 30초에 한 번 같은 번호로 다시 찾아 붙는다
        if (err.kind === 'net' && Date.now() - refindAt.current > 30_000) {
          refindAt.current = Date.now()
          const again = await findBoothByCode(booth.code).catch(() => null)
          if (alive && again && again.origin !== booth.origin) { const b = { origin: again.origin, code: again.code, name: again.name }; writeDeskBooth(b); setBooth(b); return }
        }
      }
      if (alive) timer = window.setTimeout(pull, POLL_MS)
    }
    void pull()
    return () => { alive = false; window.clearTimeout(timer) }
  }, [booth, pickedDay])

  /** 보관이 행사 끝나고 30일이라 날짜가 마흔 날 넘게 쌓인다 — 칩은 최근 넷(+ 고른 날), 나머지는 「다른 날」 목록에서 */
  const allDays = useMemo(() => {
    const set = new Set(days.map((d) => d.day))
    if (boothToday) set.add(boothToday)
    return [...set].sort().reverse()
  }, [days, boothToday])
  const dayChips = useMemo(() => {
    const recent = allDays.slice(0, 4)
    return pickedDay && !recent.includes(pickedDay) ? [...recent, pickedDay] : recent
  }, [allDays, pickedDay])
  const pickDay = (d: string) => { setPickedDay(d === boothToday ? null : d); setItems([]); setQuery('') }
  // 다른 날을 고른 채 잊으면 손님 번호가 그날 같은 번호 사진으로 뜬다 — 10분 뒤 오늘로(4차 점검 D-9)
  useEffect(() => {
    if (!pickedDay) return
    const timer = window.setTimeout(() => { setPickedDay(null); setItems([]); setQuery('') }, OTHER_DAY_MS)
    return () => window.clearTimeout(timer)
  }, [pickedDay])
  const offline = Boolean(error)
  const dayItems = useMemo(() => items.filter((i) => i.day === day), [items, day])
  const wanted = query.replace(/^0+/, '')
  const list = useMemo(() => dayItems.filter((i) => (filter === 'all' || i.program === filter) && (!wanted || String(i.no) === wanted)), [dayItems, filter, wanted])
  /** 만드는 중 — 고른 날 · 갈래 · 번호에 맞는 것만, 이미 들어온 것은 빼고 */
  const makingList = useMemo(() => making.filter((m) => m.day === day && (filter === 'all' || !m.program || m.program === filter) && (!wanted || String(m.no) === wanted) && !items.some((i) => i.id === m.id)), [making, day, filter, wanted, items])
  // 사주 · 관상을 먼저 올린 주소가 오면 QR 그림을 만들어 둔다
  useEffect(() => {
    const need = makingList.map((m) => m.url).filter((u): u is string => Boolean(u) && !makingQr[u!])
    if (!need.length) return
    let stop = false
    void Promise.all(need.map(async (u) => [u, await makeScreenQr(u).catch(() => '')] as const)).then((got) => {
      if (!stop) setMakingQr((cur) => ({ ...cur, ...Object.fromEntries(got.filter(([, q]) => q)) }))
    })
    return () => { stop = true }
  }, [makingList, makingQr])
  // 크게 본 합성 중 카드는 사진이 들어오면(목록에서 빠지면) 닫는다
  const bigMakingItem = bigMaking ? makingList.find((m) => m.id === bigMaking) ?? null : null
  useEffect(() => { if (bigMaking && !bigMakingItem) setBigMaking(null) }, [bigMaking, bigMakingItem])
  const pick = items.find((i) => i.id === selected) ?? null
  const counts = useMemo(() => ({
    all: dayItems.length,
    photo: dayItems.filter((i) => i.program === 'photo').length,
    saju: dayItems.filter((i) => i.program === 'saju').length,
    face: dayItems.filter((i) => i.program === 'face').length,
  }), [dayItems])

  /** ask: 부스가 맡긴 장수 — 손님이 바뀌면 인화 장수는 그 장수부터(맡긴 것이 없으면 1장, 점검 S-11 · 4차 D-5) */
  const choose = useCallback((id: string | null, ask?: number) => {
    setSelected((cur) => {
      if (cur !== id) setCopies(askOf(ask))
      return id
    })
  }, [])
  /** 화면 한 대 — 누른 사진만 잠깐 또렷하게 */
  // 흐린 사진(한 번이라도 인화한 것)을 누르면 잠깐 또렷하게 — 2026-12-24 사용자 「흐림은 인화 끝난 것만」(예전: 한 화면이면 모두 흐림)
  const peekAt = useCallback((id: string | null) => { setPeek(id) }, [])
  useEffect(() => {
    if (!peek) return
    const timer = window.setTimeout(() => setPeek((p) => (p === peek ? null : p)), PEEK_MS)
    return () => window.clearTimeout(timer)
  }, [peek])
  const pickOne = useCallback((item: DeskItem) => { choose(item.id, item.ask); peekAt(item.id) }, [choose, peekAt])
  const show = useCallback(async (item: DeskItem) => {
    if (!booth) return
    if (solo) {
      choose(item.id, item.ask); setPad(false)
      setBig({ item, qr: null })
      const qr = item.url ? await makeScreenQr(item.url).catch(() => null) : null
      setBig((cur) => (cur?.item.id === item.id ? { item, qr } : cur))
      return
    }
    const seq = ++showSeq.current
    choose(item.id, item.ask); setShown(item.id)
    const qr = item.url ? await makeScreenQr(item.url).catch(() => null) : null
    if (seq !== showSeq.current) return
    sendView({ t: 'show', item, src: deskFileUrl(booth, item.id), qr, printing: 0 })
  }, [booth, sendView, choose, solo])
  const clearGuest = useCallback(() => { showSeq.current++; setShown(null); sendView({ t: 'idle' }) }, [sendView])

  /** 크게 보기 닫기(solo) — 번호 칸을 비우고 고른 사진은 다시 흐리게(다음 손님이 앞 손님 사진을 보지 않게, 4차 점검 D-1).
   *  고른 것은 남겨 직원이 오른쪽에서 「인화」를 누를 수 있고, 1분 손대지 않으면 그것도 비운다 */
  const closeBig = useCallback(() => { setBig(null); setQuery(''); setPeek(null); setPad(false) }, [])
  useEffect(() => {
    if (!solo || big || !selected) return
    const timer = window.setTimeout(() => choose(null), 60_000)
    return () => window.clearTimeout(timer)
  }, [solo, big, selected, print, choose])
  // 크게 보기도 오래 두면 닫는다(solo)
  useEffect(() => {
    if (!big) return
    const timer = window.setTimeout(closeBig, BIG_IDLE_MS)
    return () => window.clearTimeout(timer)
  }, [big, print, closeBig])
  // 번호만 쳐 두고 떠나면 비운다(5차 점검 D-12)
  useEffect(() => {
    if (!query || big) return
    const timer = window.setTimeout(() => { setQuery(''); setPad(false) }, QUERY_IDLE_MS)
    return () => window.clearTimeout(timer)
  }, [query, big])
  // 손님 화면에 오래 띄워 두면 대기로
  useEffect(() => {
    if (!shown) return
    const timer = window.setTimeout(clearGuest, GUEST_IDLE_MS)
    return () => window.clearTimeout(timer)
  }, [shown, print, clearGuest])

  // 번호에 맞는 한 장은 직원 화면에서만 골라 둔다 — 손님 화면에는 엔터 · 「손님 화면에 보이기」로.
  // 화면 한 대(solo)는 그 화면이 곧 손님 쪽이라 미리 고르지 않는다 — 엔터 · 「크게 보기」를 눌러야(4차 점검 D-1)
  const hit = wanted ? dayItems.filter((i) => String(i.no) === wanted) : []
  const hitOne = hit.length === 1 ? hit[0] : null
  useEffect(() => { if (hitOne && !solo) choose(hitOne.id, hitOne.ask) }, [hitOne, solo, choose])

  const doPrint = useCallback(async (item: DeskItem, n?: number) => {
    if (!booth || print?.state === 'sending') return
    const count = n ?? copies
    setPrint({ id: item.id, copies: count, state: 'sending' })
    if (shown === item.id && viewRef.current.t === 'show') sendView({ ...viewRef.current, printing: count })
    try {
      const data = await deskFileData(booth, item.id)
      let state: 'sent' | 'preview' = 'preview'
      if (shell) {
        const r = await shell.print(data, count > 1 ? { copies: count } : undefined)
        if (!r.ok) throw new Error(r.error || '프린터가 응답하지 않아요.')
        state = 'sent'
      } else {
        const w = window.open('', '_blank', 'width=640,height=900')
        w?.document.write(`<title>인화 미리보기</title><img src="${data}" style="max-width:100%">`)
      }
      setPrint({ id: item.id, copies: count, state })
      if (state === 'sent') {
        setCool(item.id)
        window.setTimeout(() => setCool((c) => (c === item.id ? null : c)), PRINT_COOL_MS)
      }
      setPrinted((p) => {
        const next = { ...p, [item.id]: (p[item.id] ?? 0) + count }
        try { localStorage.setItem(PRINTED_KEY, JSON.stringify(next)) } catch { /* */ }
        return next
      })
    } catch (e) {
      setPrint({ id: item.id, copies: count, state: 'failed', error: koreanError(e) })
    } finally {
      window.setTimeout(() => { if (viewRef.current.t === 'show') sendView({ ...viewRef.current, printing: 0 }) }, 6000)
    }
  }, [booth, print, shown, copies, shell, sendView])

  // 부스가 맡긴 인화 — 오래된 것부터 하나씩. 이 데스크에서 이미 뽑은 것(printed) · 안 뽑기 한 것은 건너뛴다
  const waiting = queue.filter((q) => !printed[q.id] && !declined[q.id]).sort((a, b) => a.at - b.at)
  /** 바로 인화 — 한 번 뽑아 본 것(실패해도)은 다시 저절로 뽑지 않고(직원이 「인화」로), 30분 넘은 것은 뽑지 않는다 */
  const autoWaiting = waiting.filter((q) => !autoTried.current.has(q.id) && now - q.at < AUTO_MAX_AGE_MS)
  const nextAuto = autoPrint && !approve && booth && !error && print?.state !== 'sending' ? autoWaiting[0] ?? null : null
  /** 승인 기다림 — 인화 승인이 켜져 있을 때만. 인화에 실패한 카드도 남는다(다시 승인, 4차 점검 D-7) */
  const pending = autoPrint && approve ? waiting : []
  /** 목록에서 노랗게 빛나는 카드 — 부스가 맡겼는데 아직 안 뽑은 것(2026-12-24 사용자 「승인 대기 노란 창 대신 아래 목록에서 하이라이트」) */
  const waitIds = new Map(autoPrint ? waiting.map((q) => [q.id, q] as const) : [])
  // 통합 관리자(jimfflex.vercel.app/admin) — 오늘 결과 · 인화 기다리는 수(이미 뽑은 · 안 뽑기 한 것은 빼고, 5차 점검 K-10) · 부스와 이어졌나
  useOps('desk', !demo, () => ({ items: items.length, waiting: waiting.length, linked: Boolean(booth), paper: { left: paperLeft, why: paper.why } }), () => ({ ok: false, note: '데스크에서 지원하지 않는 명령' }))
  // 새 승인 요청이 오면 「띵」 — 직원이 다른 일을 하다가도 알게
  const pendingCount = useRef(0)
  useEffect(() => {
    if (pending.length > pendingCount.current) sfx('chime')
    pendingCount.current = pending.length
  }, [pending.length])
  /** 사진 삭제 — 부스 PC 목록에서 뺀다(파일은 부스 PC 휴지통, 번호는 다시 안 씀 · 휴대폰 QR 사진은 그대로). 2026-12-24 사용자 「데스크에서 이미지 삭제」 */
  const removeOne = async (item: DeskItem) => {
    if (!booth) return
    if (!window.confirm(`${item.no}번 사진을 지울까요?\n데스크 목록에서 사라지고 다시 볼 수 없어요.\n(손님 휴대폰 QR 사진은 그대로예요)`)) return
    try {
      await deskDelete(booth, item.id)
      setItems((list) => list.filter((i) => i.id !== item.id))
      setSelected((cur) => (cur === item.id ? null : cur))
      if (shown === item.id) clearGuest()
      setBig((b) => (b?.item.id === item.id ? null : b))
    } catch (e) {
      window.alert(`지우지 못했어요.\n${koreanError(e)}`)
    }
  }
  const declineOne = (item: DeskItem) => {
    // 한 번 묻는다 — 잘못 눌러 손님 사진이 안 나오지 않게(4차 점검 D-10)
    if (!window.confirm(`${item.no}번을 인화하지 않을까요?\n사진은 목록에 남아 있어서 나중에 골라 「인화」할 수 있어요.`)) return
    setDeclined((d) => {
      const next = { ...d, [item.id]: Date.now() }
      try { localStorage.setItem(DECLINED_KEY, JSON.stringify(next)) } catch { /* */ }
      return next
    })
  }
  /** 부스가 맡긴 인화를 어떻게 — 한 칸 세 갈래(4차 점검 D-8: 예전엔 「부스 인화 받기」 · 「인화 승인」 스위치 두 개) */
  const mode: 'approve' | 'direct' | 'off' = !autoPrint ? 'off' : approve ? 'approve' : 'direct'
  const setMode = (m: 'approve' | 'direct' | 'off') => {
    if (m === mode) return
    // 바로 인화로 바꾸면 기다리던 장이 한꺼번에 나간다 — 한 번 묻는다
    if (m === 'direct' && pending.length > 0 && !window.confirm(`승인 대기 중인 ${pending.length}장이 바로 인화돼요(30분 안에 맡긴 것). 바로 인화로 바꿀까요?`)) return
    if (m === 'off' && pending.length > 0 && !window.confirm(`승인 대기 중인 ${pending.length}장이 이 화면에서 사라져요. 사진은 목록에 남아요. 받지 않음으로 바꿀까요?`)) return
    const auto = m !== 'off', appr = m === 'off' ? approve : m === 'approve'
    setAutoPrint(auto); setApprove(appr)
    if (!demo) try { localStorage.setItem(AUTO_PRINT_KEY, auto ? 'on' : 'off'); localStorage.setItem(APPROVE_KEY, appr ? 'on' : 'off') } catch { /* */ }
  }
  useEffect(() => {
    if (!nextAuto) return
    autoTried.current.add(nextAuto.id)
    void doPrint(nextAuto, askOf(nextAuto.ask))
  }, [nextAuto, doPrint])

  const today = boothToday
  return (
    <div className="jc jd jd-staff" data-solo={solo || undefined} style={{ '--jc-scale': scale } as CSSProperties}>
      <div className="jd-stage">
        <header className="jd-top">
          <h1>JIMFFLEX <em>DESK</em>{demo && <small className="jd-demo-tag">DEMO</small>}</h1>
          <button type="button" className="jd-link" data-state={error ? 'bad' : booth ? 'ok' : 'none'} onClick={() => { if (!demo) setSetup(true) }}>
            {booth && !error ? <Wifi aria-hidden="true" /> : <WifiOff aria-hidden="true" />}
            <span className="jd-link-text">{!booth ? '부스 연결 끊김' : error ? (error.kind === 'code' ? '부스 번호가 달라요' : error.kind === 'lock' ? '번호 잠김(1분)' : '부스에 다시 연결하는 중') : `부스 연결됨 · ${boothName || booth.name || booth.origin.replace('http://', '')}`}</span>
          </button>
          <span className="jd-top-gap" />
          <div className="jd-mode" role="radiogroup" aria-label="부스가 맡긴 인화">
            <span className="jd-mode-label"><Printer aria-hidden="true" />부스 인화</span>
            <button type="button" role="radio" aria-checked={mode === 'approve'} data-on={mode === 'approve' || undefined} onClick={() => setMode('approve')} title="부스가 맡긴 인화를 직원이 「승인 · 인화」를 눌러야 뽑아요">
              <ShieldCheck aria-hidden="true" />승인 뒤 인화{pending.length > 0 && <em className="jd-badge">{pending.length}</em>}
            </button>
            <button type="button" role="radio" aria-checked={mode === 'direct'} data-on={mode === 'direct' || undefined} onClick={() => setMode('direct')} title="부스가 맡긴 인화를 받자마자 뽑아요(30분 안에 맡긴 것)">
              바로 인화{mode === 'direct' && autoWaiting.length > 0 ? ` (${autoWaiting.length})` : ''}
            </button>
            <button type="button" role="radio" aria-checked={mode === 'off'} data-on={mode === 'off' || undefined} onClick={() => setMode('off')} title="이 데스크에 프린터가 없을 때 골라요. 부스가 맡긴 인화를 받지 않아요.">받지 않음</button>
          </div>
          {!demo && <button type="button" className="jd-btn" onClick={() => setRemote('pin')} disabled={!booth}><Gamepad2 aria-hidden="true" />부스 원격</button>}
          {!solo && shell?.swapScreens && <button type="button" className="jd-btn" onClick={() => void shell.swapScreens?.()}><ArrowLeftRight aria-hidden="true" />두 화면 서로 바꾸기</button>}
          {!solo && <button type="button" className="jd-btn" onClick={clearGuest} disabled={!shown}><House aria-hidden="true" />손님 화면 대기로</button>}
          {/* 오른쪽 위 끝 — 프린터가 알려 준 남은 인화 장수, 늘 이 자리(2026-12-24 사용자 「앱 끄기 대신 항상 남은 장수」). 앱 끄기는 오른쪽 아래 앱 관리 창에 있다 */}
          <span className="jd-paper-wrap">
            <button type="button" className="jd-paper" data-low={(paperLeft !== null && paperLeft <= PAPER_LOW) || undefined} data-none={paperLeft === null || undefined} aria-expanded={paperInfo} onClick={() => { paper.recheck(); setPaperInfo((v) => !v) }}>
              <Printer aria-hidden="true" />인화 가능 {paperLeft === null ? <b>—</b> : <><b>{paperLeft}</b>장</>}
            </button>
            {paperInfo && (
              <span className="jd-paper-info" role="status">
                {paperLeft !== null ? '4x6 사진으로 더 뽑을 수 있는 장수예요. 6x8 롤 한 칸에 두 장씩 나와요. 1분마다 다시 확인해요.' : <><b>장수를 확인하지 못했어요</b>{paper.why ?? '확인 중'}</>}
              </span>
            )}
          </span>
        </header>

        <section className="jd-list" data-offline={offline || undefined}>
          <div className="jd-filters">
            <div className="jd-chips">
              {dayChips.map((d) => <button type="button" key={d} data-on={d === day || undefined} onClick={() => pickDay(d)}>{dayLabel(d, today)}</button>)}
              {allDays.length > dayChips.length && (
                <select className="jd-day-more" value="" onChange={(e) => { if (e.target.value) pickDay(e.target.value) }} aria-label="다른 날 고르기">
                  <option value="">다른 날 ▾</option>
                  {allDays.filter((d) => !dayChips.includes(d)).map((d) => <option key={d} value={d}>{dayLabel(d, today)} · {days.find((x) => x.day === d)?.count ?? 0}장</option>)}
                </select>
              )}
            </div>
            <div className="jd-chips">
              {(['all', 'photo', 'saju', 'face'] as const).map((f) => (
                <button type="button" key={f} data-on={f === filter || undefined} onClick={() => setFilter(f)}>
                  {f === 'all' ? '전체' : PROGRAM_INFO[f].name}<small>{counts[f]}</small>
                </button>
              ))}
            </div>
            {pickedDay && <button type="button" className="jd-day-warn" onClick={() => pickDay(boothToday)}>{dayLabel(pickedDay, today)} 사진을 보는 중 · 오늘로 ↩</button>}
            <form className="jd-search" onSubmit={(e) => { e.preventDefault(); if (hitOne) void show(hitOne) }}>
              <span>번호</span>
              <input inputMode="numeric" value={query} placeholder="—" maxLength={4} readOnly={solo} onPointerDown={() => { if (solo) setPad(true) }} onChange={(e) => setQuery(e.target.value.replace(/\D/g, ''))} aria-label="사진 번호" />
              {query && <button type="button" onClick={() => setQuery('')} aria-label="번호 지우기">×</button>}
              <button type="submit" className="jd-search-go" disabled={hit.length !== 1}>{solo ? '크게 보기' : '손님 화면에 ↵'}</button>
              {solo && pad && (
                <NumPad
                  onKey={(k) => setQuery((q) => (k === 'back' ? q.slice(0, -1) : k === 'clear' ? '' : (q + k).slice(0, 4)))}
                  onGo={() => { setPad(false); if (hitOne) void show(hitOne) }}
                  canGo={hit.length === 1}
                  onClose={() => setPad(false)}
                />
              )}
            </form>
          </div>
          {offline && items.length > 0 && <p className="jd-offline">{error?.message} 다시 연결되면 자동으로 이어져요.</p>}
          {print?.state === 'failed' && mode === 'direct' && autoTried.current.has(print.id) && print.id !== pick?.id && (
            <p className="jd-offline">부스가 맡긴 {queue.find((q) => q.id === print.id)?.no ?? ''}번 인화에 실패했어요({print.error}). 사진을 골라 「인화」를 다시 눌러 주세요.</p>
          )}
          {!booth || (error && !items.length)
            ? <p className="jd-empty">{error?.message ?? '위 「부스 연결 끊김」을 누르고 부스 번호 네 자리를 넣어 주세요.'}</p>
            : list.length === 0 && makingList.length === 0
              ? <p className="jd-empty">{query ? `${dayLabel(day, today)} ${query}번 사진이 없어요` : `${dayLabel(day, today)} 찍은 사진이 아직 없어요`}</p>
              : (
                <ul className="jd-grid">
                  {makingList.map((m) => (
                    <li key={m.id}>
                      <div className="jd-making" role="status" aria-label={`${m.no}번 사진 AI 합성 중`} data-qr={(m.url && makingQr[m.url]) ? '' : undefined} onClick={m.url && makingQr[m.url] ? () => setBigMaking(m.id) : undefined}>
                        <span className="jd-thumb">
                          {m.url && makingQr[m.url] ? (
                            // 사주 · 관상은 먼저 — 합성하는 동안 손님이 찍어 본다(2026-12-23 사용자). 사진은 다 되면 같은 페이지에
                            <>
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img className="jd-making-qr" src={makingQr[m.url]} alt="사주 · 관상 먼저 보기 QR" draggable={false} />
                              <span className="jd-making-qr-note">사주 · 관상 먼저 보기</span>
                            </>
                          ) : <i className="jd-spin" aria-hidden="true" />}
                          <span className="jd-making-text"><i className="jd-spin jd-spin--sm" aria-hidden="true" />AI 합성 중</span>
                          <span className="jd-making-time">{mmss(now - m.at)}</span>
                          <i className="jd-making-bar" aria-hidden="true" style={{ '--p': Math.min(0.95, Math.max(0.04, (now - m.at) / MAKING_EST_MS)) } as CSSProperties} />
                        </span>
                        <b>{m.no}</b>
                        <span className="jd-meta">AI 합성 중 · {hhmm(m.at)}</span>
                      </div>
                    </li>
                  ))}
                  {list.map((i) => (
                    <li key={i.id}>
                      <button type="button" onClick={() => pickOne(waitIds.get(i.id) ?? i)} onDoubleClick={() => void show(i)} data-wait={waitIds.has(i.id) || undefined} data-on={i.id === selected || undefined} data-shown={i.id === shown || undefined} data-peek={peek === i.id || undefined} data-printed={printed[i.id] ? true : undefined}>
                        <span className="jd-thumb">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={deskFileUrl(booth, i.id, 'thumb')} alt="" loading="lazy" draggable={false} />
                        </span>
                        <b>{i.no}</b>
                        <span className="jd-meta">{programName(i.program)} · {hhmm(i.at)}</span>
                        {now - i.at < 5 * 60_000 && <em className="jd-new">NEW</em>}
                        {printed[i.id] ? <em className="jd-printed">인화 {printed[i.id]}</em> : waitIds.has(i.id) ? <em className="jd-wait" data-old={now - i.at > OLD_WAIT_MS || undefined}>{now - i.at > OLD_WAIT_MS ? `${Math.round((now - i.at) / 60_000)}분째 대기` : '인화 대기'} · {askOf(waitIds.get(i.id)?.ask)}장</em> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
        </section>

        <aside className="jd-pick">
          {pick && booth ? (
            <>
              <figure className="jd-preview" data-wide={pick.program === 'saju' || undefined} data-peek={peek === pick.id || undefined} data-printed={printed[pick.id] ? true : undefined} onClick={() => peekAt(pick.id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={deskFileUrl(booth, pick.id)} alt={`${pick.no}번 결과`} />
                {printed[pick.id] && peek !== pick.id && <figcaption className="jd-peek-hint"><Eye aria-hidden="true" />인화한 사진 · 눌러서 보기</figcaption>}
                <button type="button" className="jd-del" onClick={(e) => { e.stopPropagation(); void removeOne(pick) }} aria-label={`${pick.no}번 사진 삭제`}><Trash2 aria-hidden="true" />삭제</button>
              </figure>
              <p className="jd-pick-title"><b>{pick.no}</b>번 · {pick.label} <small>{dayLabel(pick.day, today)} {hhmm(pick.at)}</small></p>
              <p className="jd-pick-state">{solo ? (pick.url ? '휴대폰 QR 있음 · 「크게 보기」에서 손님이 찍어요' : 'QR 없음(부스 인터넷이 끊겼던 사진)') : `${shown === pick.id ? '● 손님 화면에 보이는 중' : '손님 화면에는 안 보여요'}${pick.url ? ' · 휴대폰 QR 있음' : ' · QR 없음'}`}</p>
              <div className="jd-actions">
                {solo ? <button type="button" className="jd-btn" onClick={() => void show(pick)}><Expand aria-hidden="true" />크게 보기</button> : shown !== pick.id && <button type="button" className="jd-btn" onClick={() => void show(pick)}><Monitor aria-hidden="true" />손님 화면에 보이기</button>}
                <div className="jd-copies">
                  <button type="button" onClick={() => setCopies((c) => Math.max(1, c - 1))} aria-label="한 장 덜">−</button>
                  <span>{copies}장</span>
                  <button type="button" onClick={() => setCopies((c) => Math.min(DESK_MAX_COPIES, c + 1))} aria-label="한 장 더">+</button>
                </div>
                <button type="button" className="jd-btn jd-btn--gold" onClick={() => { autoTried.current.add(pick.id); void doPrint(pick) }} disabled={print?.state === 'sending' || offline || cool === pick.id}>
                  <Printer aria-hidden="true" />{print?.id === pick.id && print.state === 'sending' ? '보내는 중…' : offline ? '연결 끊김' : cool === pick.id ? '보냈어요' : '인화'}
                </button>
              </div>
              {waitIds.has(pick.id) && (
                <div className="jd-pick-wait">
                  <span>부스에서 인화를 맡긴 사진 · <b>{askOf(waitIds.get(pick.id)?.ask)}장 요청</b></span>
                  <button type="button" className="jd-btn jd-btn--quiet" onClick={() => declineOne(pick)}><Ban aria-hidden="true" />인화 안 함</button>
                </div>
              )}
              {print?.id === pick.id && print.state !== 'sending' && (
                <p className="jd-print-note" data-state={print.state}>
                  {print.state === 'sent' ? `프린터로 보냈어요(${print.copies}장). 1분 안에 안 나오면 용지와 리본을 확인해 주세요. 다시 누르면 한 번 더 인화돼요.` : print.state === 'preview' ? '브라우저라 미리보기 창만 열었어요. 데스크 앱에서는 바로 인화돼요.' : `인화 실패: ${print.error}`}
                </p>
              )}
            </>
          ) : (
            <div className="jd-pick-empty">
              <p>왼쪽에서 사진을 누르면<br />여기에 먼저 보여요</p>
              <small>{solo ? '손님이 말한 번호를 위 「번호」 칸에 넣고 「크게 보기」를 누른 뒤 이 화면을 손님에게 보여 주세요' : '손님이 말한 번호를 위 「번호」 칸에 넣고 엔터를 누르면 손님 화면에 떠요'}</small>
            </div>
          )}
        </aside>

        {big && booth && (
          // 바깥을 눌러도 닫히지 않는다 — 닫기 단추 한 번(2026-12-24 사용자 「2초 눌러 닫기 없애」, 예전 5차 점검 D-2 는 2초 누르기)
          <div className="jd-big" role="dialog" aria-label={`${big.item.no}번 크게 보기`}>
            <figure data-wide={big.item.program === 'saju' || undefined} onClick={(e) => e.stopPropagation()}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={deskFileUrl(booth, big.item.id)} alt={`${big.item.no}번 결과`} draggable={false} />
            </figure>
            <div className="jd-big-side" onClick={(e) => e.stopPropagation()}>
              <p className="jd-big-no"><b>{big.item.no}</b>번</p>
              <p className="jd-big-label">{big.item.label}</p>
              {big.qr ? (
                <div className="jd-big-qr">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={big.qr} alt="휴대폰으로 받기 QR" />
                  <span>휴대폰 카메라로 찍으면<br />사진을 받을 수 있어요</span>
                </div>
              ) : <p className="jd-big-noqr">{big.item.url ? 'QR 만드는 중…' : '이 사진은 휴대폰 QR 이 없어요'}</p>}
              {/* 크게 보기에서도 바로 인화(2026-12-24 사용자 「크게 보기에서도 인쇄 단추」 — 예전 4차 점검 D-2 는 손님이 못 뽑게 뺐다) */}
              <div className="jd-big-print">
                <div className="jd-copies">
                  <button type="button" onClick={() => setCopies((c) => Math.max(1, c - 1))} aria-label="한 장 덜">−</button>
                  <span>{copies}장</span>
                  <button type="button" onClick={() => setCopies((c) => Math.min(DESK_MAX_COPIES, c + 1))} aria-label="한 장 더">+</button>
                </div>
                <button type="button" className="jd-btn jd-btn--gold" onClick={() => { autoTried.current.add(big.item.id); void doPrint(big.item) }} disabled={print?.state === 'sending' || offline || cool === big.item.id}>
                  <Printer aria-hidden="true" />{print?.id === big.item.id && print.state === 'sending' ? '보내는 중…' : offline ? '연결 끊김' : cool === big.item.id ? '보냈어요' : printed[big.item.id] ? `인화 (${printed[big.item.id]}장 뽑음)` : '인화'}
                </button>
              </div>
              {print?.id === big.item.id && print.state !== 'sending' && (
                <p className="jd-print-note" data-state={print.state}>
                  {print.state === 'sent' ? `프린터로 보냈어요(${print.copies}장).` : print.state === 'preview' ? '브라우저라 미리보기 창만 열었어요.' : `인화 실패: ${print.error}`}
                </p>
              )}
              <CloseBig onDone={closeBig} />
            </div>
          </div>
        )}
        {bigMakingItem && bigMakingItem.url && makingQr[bigMakingItem.url] && (
          // 합성 중 카드 크게 — 사주 · 관상 QR 을 손님에게(사진은 다 되면 같은 페이지 아래에 저절로)
          <div className="jd-big jd-big--making" role="dialog" aria-label={`${bigMakingItem.no}번 사주 · 관상 QR`}>
            <div className="jd-big-making-qr">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={makingQr[bigMakingItem.url]} alt="사주 · 관상 먼저 보기 QR" draggable={false} />
            </div>
            <div className="jd-big-side">
              <p className="jd-big-no"><b>{bigMakingItem.no}</b>번</p>
              <p className="jd-big-making-title">사주 · 관상 먼저 보기</p>
              <p className="jd-big-making-note">휴대폰 카메라로 QR 을 찍어 주세요.<br />레드카펫 사진은 지금 만드는 중이에요 · <b>{mmss(now - bigMakingItem.at)}</b><br />다 되면 같은 페이지 아래에 저절로 나와요.</p>
              <CloseBig onDone={() => setBigMaking(null)} />
            </div>
          </div>
        )}
        {/* 부스 원격은 번호를 넣어야 연다 — AI 끄기 · 앱 다시 시작 · 무대 화면 보기를 손님이 못 누르게(5차 점검 D-11) */}
        {remote === 'pin' && booth && <AdminPin title="부스 원격 번호" pin={() => DESK_PIN} onClose={() => setRemote('none')} onOk={() => setRemote('open')} />}
        {remote === 'open' && booth && <JimffRemote booth={booth} onClose={() => setRemote('none')} />}
        {!demo && <JimffAppAdmin pin={() => DESK_PIN} label="데스크" />}
        {setup && <BoothSetup current={booth} note={setupNote} onClose={booth && !setupNote ? () => setSetup(false) : undefined} onDone={(b) => { writeDeskBooth(b); setBooth(b); setItems([]); setError(null); setSetupNote(null); setSetup(false) }} />}
      </div>
    </div>
  )
}

/** 크게 보기 닫기 — 한 번 누르면 닫힌다(2026-12-24 사용자 「2초 눌러 닫기 없애」) */
function CloseBig({ onDone }: { onDone: () => void }) {
  return (
    <button type="button" className="jd-btn jd-btn--quiet" onClick={onDone}>
      <X aria-hidden="true" />닫기
    </button>
  )
}

const PAD_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const
/** 터치 숫자판(키보드 없는 터치 모니터 한 대 데스크) */
function NumPad({ onKey, onGo, canGo, onClose, goLabel = '크게 보기' }: { onKey: (k: (typeof PAD_KEYS)[number]) => void; onGo?: () => void; canGo?: boolean; onClose?: () => void; goLabel?: string }) {
  return (
    <div className="jd-pad" onClick={(e) => e.stopPropagation()}>
      <div className="jd-pad-keys">
        {PAD_KEYS.map((k) => <button type="button" key={k} data-key={k} onClick={() => onKey(k)} aria-label={k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k}>{k === 'back' ? '←' : k === 'clear' ? '지움' : k}</button>)}
      </div>
      {(onGo || onClose) && (
        <div className="jd-pad-foot">
          {onClose && <button type="button" className="jd-btn jd-btn--quiet" onClick={onClose}>닫기</button>}
          {onGo && <button type="button" className="jd-btn jd-btn--gold" onClick={onGo} disabled={!canGo}>{goLabel}</button>}
        </div>
      )}
    </div>
  )
}

/** 부스 PC 와 잇기 — 부스 화면(F2)에 보이는 숫자 네 자리만 넣는다. 네 자리가 되면 바로 매장망에서 그 번호의 부스를 찾는다 */
function BoothSetup({ current, note, onClose, onDone }: { current: DeskBooth | null; note?: string | null; onClose?: () => void; onDone: (b: DeskBooth) => void }) {
  const [code, setCode] = useState(note ? '' : current?.code ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(note ?? null)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => { input.current?.focus() }, [])
  const connect = useCallback(async (value: string) => {
    setBusy(true); setError(null)
    try {
      const b = await findBoothByCode(value)
      onDone({ origin: b.origin, code: b.code, name: b.name })
    } catch (e) {
      setError(e instanceof Error ? e.message : '연결하지 못했어요.')
      setCode('')
      input.current?.focus()
    } finally { setBusy(false) }
  }, [onDone])
  const type = (value: string) => {
    const v = value.replace(/\D/g, '').slice(0, 4)
    setCode(v)
    if (v.length === 4 && !busy) void connect(v)
  }
  return (
    <div className="jd-setup" role="dialog" aria-label="부스 PC 연결">
      <div className="jd-setup-box">
        <h2>부스 번호 네 자리</h2>
        <ol className="jd-setup-how">
          <li>부스 <b>터치 화면 오른쪽 아래 모서리</b>를 2초 누르고 운영자 번호를 넣어요</li>
          <li>부스 관리 창 「<b>두 화면 · 데스크</b>」</li>
          <li>「<b>데스크 PC 연결</b>」의 <b className="jd-gold">부스 번호 네 자리</b>를 여기에</li>
        </ol>
        <label className="jd-code" data-busy={busy || undefined} onClick={() => input.current?.focus()}>
          {[0, 1, 2, 3].map((i) => <span key={i} data-on={i === code.length || undefined}>{code[i] ?? ''}</span>)}
          <input ref={input} value={code} inputMode="numeric" autoComplete="off" maxLength={4} onChange={(e) => type(e.target.value)} aria-label="부스 번호 네 자리" disabled={busy} />
        </label>
        {/* 키보드 없는 터치 모니터에서도 — 화면 숫자판 */}
        <NumPad onKey={(k) => { if (busy) return; type(k === 'back' ? code.slice(0, -1) : k === 'clear' ? '' : code + k) }} />
        <p className="jd-setup-state" data-error={error ? '' : undefined}>{busy ? '부스를 찾는 중… (몇 초 걸려요)' : error ?? ' '}</p>
        {onClose && <div className="jd-setup-actions"><button type="button" className="jd-btn jd-btn--quiet" onClick={onClose}>닫기</button></div>}
      </div>
    </div>
  )
}

// ── 손님 화면

const GUEST_BURSTS: Burst[] = [['a', 300, 230, 220, 0], ['b', 1640, 240, 190, 1.6], ['d', 230, 980, 90, 2.4], ['c', 1700, 970, 100, 3.2]]

export function JimffDeskGuest() {
  const scale = useFit()
  const [view, setView] = useState<GuestView>({ t: 'idle' })
  const [recent, setRecent] = useState<string[]>([])
  const [seenAt, setSeenAt] = useState(0)
  useEffect(() => {
    const ch = openDeskChannel((m) => { if (m.t === 'view') { setView(m.view); setRecent(m.recent); setSeenAt(Date.now()) } })
    ch.post({ t: 'hello' })
    return () => ch.close()
  }, [])
  // 직원 화면이 없어져도(모니터 한 대 · 꺼짐) 한 사람 사진이 계속 떠 있지 않게 — 손님 창 스스로 대기로(점검 S-8)
  useEffect(() => {
    if (view.t !== 'show') return
    const timer = window.setTimeout(() => setView({ t: 'idle' }), GUEST_IDLE_MS + 30_000)
    return () => window.clearTimeout(timer)
  }, [view, seenAt])
  const showItem = view.t === 'show' ? view : null
  return (
    <div className="jc jd jd-guest" data-view={view.t} style={{ '--jc-scale': scale } as CSSProperties}>
      <div className="jd-stage">
        <RedFilm bursts={showItem ? [] : GUEST_BURSTS} />
        <div className="jd-body">
        {showItem ? (
          <div className="jd-show" key={showItem.item.id}>
            <figure className="jd-show-print" data-wide={showItem.item.program === 'saju' || undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={showItem.src} alt={`${showItem.item.no}번 결과`} />
            </figure>
            <section className="jd-show-side">
              <p className="rf-latin">Your JIMFFLEX moment</p>
              <FlapBoard rows={[`NO.${showItem.item.no}`]} tile={150} red={[3, 4, 5, 6]} spin={4} label={`${showItem.item.no}번`} />
              <h1>{programName(showItem.item.program)}</h1>
              {showItem.printing > 0
                ? <p className="jd-show-printing">인화하고 있어요 · {showItem.printing}장</p>
                : showItem.qr ? (
                  <div className="jd-show-qr">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={showItem.qr} alt="휴대폰으로 받기 QR" />
                    <p>휴대폰 카메라로 찍으면<br /><b>사진을 받을 수 있어요</b></p>
                  </div>
                ) : <p className="jd-show-noqr">인화본은 직원이<br /><b>바로 뽑아 드려요</b></p>}
            </section>
          </div>
        ) : (
          <div className="jd-idle">
            <FlapBoard rows={['JIMFFLEX']} tile={170} spin={5} />
            <p className="rf-latin">AI Photobooth · Gallery</p>
            <h1>찍은 사진을 다시 보고, 뽑아 드려요</h1>
            <p className="jd-idle-sub">결과 화면에 나온 <b>사진 번호</b>를 직원에게 알려 주세요</p>
            <ol className="jd-idle-steps">
              <li><b>1</b><span>무대 결과 화면의<br /><em>사진 번호</em> 확인</span></li>
              <li><b>2</b><span>직원에게<br />번호 말하기</span></li>
              <li><b>3</b><span>이 화면에서 크게 보고<br /><em>더 뽑아 가기</em></span></li>
            </ol>
            {recent.length > 0 && (
              <div className="jd-reel" aria-hidden="true">
                <div className="jd-reel-track" style={{ '--n': recent.length } as CSSProperties}>
                  {[...recent, ...recent].map((src, i) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={i} src={src} alt="" draggable={false} />
                  ))}
                </div>
              </div>
            )}
            <HostMark className="jd-idle-host" />
          </div>
        )}
        </div>
      </div>
      <JimffAppAdmin pin={() => DESK_PIN} label="데스크 · 손님 화면" />
    </div>
  )
}
