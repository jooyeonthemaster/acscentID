'use client'

// JIMFFLEX 사주 · 관상 결과지(2026-12-20) — 인화본 아래 QR(?v=a 사주 + 관상 한 페이지, 2026-12-22 사용자 「QR 하나로」 · 예전 인화본 ?v=s · ?v=f)로 열면 사람마다 한 장씩 차례로(「각인의 결과가 쭈르륵」), 맨 아래 네 컷 사진.
// 그림마다 [저장] — 아이폰은 공유 시트(이미지 저장), 그 밖은 바로 내려받기(PhotoSaver 와 같은 방법).

import { useEffect, useRef, useState } from 'react'
import { Check, Download, Loader2 } from 'lucide-react'

interface Item { src: string; download: string; fileName: string; label: string; anchor?: string }

function isIOS() {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function Saveable({ item, tall, salon = false, quiet = false, film = false }: { item: Item; tall: boolean; /** 롯데시네마 cine SALON — 크림 엽서 바탕이라 제목 · 단추를 브랜드 빨강(#992B2F)으로 */ salon?: boolean; /** salon 의 둘째 장부터 — 저장 단추를 금테 선으로(빨강 칸은 맨 위 엽서 하나만, 검토 T5) */ quiet?: boolean;
  /** 롯데 2×6 필름 두 줄 원판 — 저장 단추를 그림 위로(첫 화면 안에), 그림 아래에 운세 줄을 가로로 돌려 한 번 더(저장 파일은 원판 그대로, 2026-12-29 어사이드 3차 8) */ film?: boolean }) {
  const [loaded, setLoaded] = useState(false)
  const [missing, setMissing] = useState(false)
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'failed'>('idle')
  const fileRef = useRef<File | null>(null)
  useEffect(() => {
    let cancelled = false
    fetch(item.src)
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((blob) => { if (!cancelled) fileRef.current = new File([blob], item.fileName, { type: 'image/jpeg' }) })
      .catch(() => undefined)
    return () => { cancelled = true }
  }, [item.src, item.fileName])
  const save = async () => {
    setState('saving')
    const file = fileRef.current
    if (isIOS() && file && navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); setState('saved') } catch (error) { setState((error as Error)?.name === 'AbortError' ? 'idle' : 'failed') }
      return
    }
    const link = document.createElement('a')
    link.href = item.download; link.download = item.fileName
    document.body.appendChild(link); link.click(); link.remove()
    setState('saved')
  }
  if (missing) return null
  const button = (
    <button type="button" onClick={save} disabled={!loaded || state === 'saving'}
      className={`${film ? 'mb-3' : 'mt-3'} flex w-full items-center justify-center gap-2 rounded-full px-6 py-4 text-lg font-bold disabled:opacity-50 ${salon ? (quiet ? 'border-2 border-[#bd9b6a] text-[#992b2f]' : 'bg-[#992b2f] text-[#f8efe4]') : 'bg-white text-neutral-950'}`}>
      {state === 'saving' ? <Loader2 className="w-5 h-5 animate-spin" /> : state === 'saved' ? <Check className="w-5 h-5" /> : <Download className="w-5 h-5" />}
      {state === 'saved' ? '저장했어요' : state === 'failed' ? '다시 눌러 저장' : '이 장 저장하기'}
    </button>
  )
  return (
    <section id={item.anchor} className="w-full max-w-md scroll-mt-6">
      {item.label && <h2 className={`mb-3 text-left text-lg font-bold break-keep ${salon ? 'text-[#992b2f]' : 'text-[#efc163]'}`}>{item.label}</h2>}
      {film && button}
      <div className="relative w-full">
        {!loaded && <div className={`${tall ? 'aspect-[1/3]' : 'aspect-[2/3]'} w-full rounded-2xl bg-white/5 flex items-center justify-center`}><Loader2 className="w-8 h-8 animate-spin text-white/40" /></div>}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          ref={(node) => { if (node?.complete) { if (node.naturalWidth) setLoaded(true); else setMissing(true) } }}
          src={item.src} alt={item.label}
          onLoad={() => setLoaded(true)} onError={() => setMissing(true)}
          className={`w-full h-auto rounded-2xl shadow-2xl ${loaded ? '' : 'absolute inset-0 opacity-0'}`}
        />
      </div>
      {/* 운세 줄(원판 오른쪽 반, 눕혀 그렸다)을 바로 세워 — 휴대폰을 돌리지 않고 읽게 */}
      {film && loaded && (
        <div className="relative mt-3 w-full aspect-[3/1] overflow-hidden rounded-xl shadow-xl" aria-label="운세 줄">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={item.src} alt="" className="absolute left-0 top-0 h-auto max-w-none" style={{ width: '66.667%', transformOrigin: '0 0', transform: 'translateY(66.667%) rotate(-90deg)' }} />
        </div>
      )}
      {!film && button}
    </section>
  )
}

/**
 * 관상 결과지(1080px 폭)에서 얼굴 자리 — 바로가기는 결과지 그림을 이 자리만 보이게 오린다(따로 올린 그림 없이).
 * 2026-12-23 영화 티켓 결과지(jimff-phone.ts FACE_PHOTO: 880×900 사진, 얼굴은 가운데 위쪽)부터 자리가 바뀌었다.
 * 예전 결과지(붉은 벨벳, 가운데 440×587 사진)도 남아 있어 왼쪽 가장자리 색으로 가른다 — 티켓은 검정, 예전은 빨강
 */
const FACE_BOX = { sheetW: 1080, x: 290, y: 278, w: 500, h: 667 }
const FACE_BOX_OLD = { sheetW: 1080, x: 320, y: 386, w: 440, h: 587 }
const THUMB_W = 88

function useFaceBox(src: string) {
  const [box, setBox] = useState<typeof FACE_BOX | null>(null)
  useEffect(() => {
    let stop = false
    const img = new Image()
    img.onload = () => {
      if (stop) return
      try {
        const c = document.createElement('canvas'); c.width = c.height = 1
        const ctx = c.getContext('2d')!
        ctx.drawImage(img, 8 * img.width / 1080, 120 * img.width / 1080, 1, 1, 0, 0, 1, 1)
        setBox(ctx.getImageData(0, 0, 1, 1).data[0] < 40 ? FACE_BOX : FACE_BOX_OLD)
      } catch { setBox(FACE_BOX) }
    }
    img.onerror = () => { if (!stop) setBox(FACE_BOX) }
    img.src = src
    return () => { stop = true }
  }, [src])
  return box
}

/** 얼굴 바로가기 하나 */
function FaceJump({ src, anchor, no }: { src: string; anchor: string; no: number }) {
  const box = useFaceBox(src) ?? FACE_BOX
  const k = THUMB_W / box.w
  return (
    <a href={`#${anchor}`} className="flex flex-col items-center gap-1" aria-label={`관상 ${no}번째 분`}>
      <span className="block rounded-xl border-2 border-[#efc163] bg-white/10 bg-no-repeat shadow-lg"
        style={{ width: THUMB_W, height: Math.round(box.h * k), backgroundImage: `url('${src}')`, backgroundSize: `${box.sheetW * k}px auto`, backgroundPosition: `${-box.x * k}px ${-box.y * k}px` }} />
      <span className="text-sm font-bold text-[#efc163]">{no}</span>
    </a>
  )
}

/**
 * 레드카펫 사진이 아직 합성 중(?v=b) — 4초마다 확인해 생기면 보인다. until 이 지나도 없으면 fallback(찍은 사진)
 * 손님은 데스크 「AI 합성 중」 카드의 QR 로 들어와 사주 · 관상을 먼저 보고, 사진은 이 자리에 저절로 나온다(2026-12-23 사용자)
 */
function WaitPhoto({ item, until, fallback }: { item: Item; until: number; fallback: Item }) {
  const [state, setState] = useState<'wait' | 'ready' | 'late'>('wait')
  useEffect(() => {
    let stop = false, timer = 0
    const look = async () => {
      const ok = await fetch(`${item.src}&t=${Date.now()}`, { cache: 'no-store' }).then((r) => r.ok, () => false)
      if (stop) return
      if (ok) { setState('ready'); return }
      if (Date.now() > until) { setState('late'); return }
      timer = window.setTimeout(look, 4000)
    }
    void look()
    return () => { stop = true; window.clearTimeout(timer) }
  }, [item.src, until])
  if (state === 'ready') return <Saveable item={item} tall={false} />
  if (state === 'late') return <Saveable item={fallback} tall={false} />
  return (
    <section id={item.anchor} className="w-full max-w-md scroll-mt-6">
      <h2 className="mb-3 text-left text-lg font-bold text-[#efc163] break-keep">{item.label}</h2>
      <div className="aspect-[2/3] w-full rounded-2xl border-2 border-dashed border-[#efc163]/50 bg-black/20 flex flex-col items-center justify-center gap-4 px-6">
        <Loader2 className="w-12 h-12 animate-spin text-[#efc163]" />
        <p className="text-2xl font-bold text-[#f8efdd] break-keep">레드카펫 사진을<br />만들고 있어요</p>
        <p className="text-lg text-white/80 break-keep">다 되면 여기에 저절로 나와요</p>
      </div>
    </section>
  )
}

/** sub: 제목 아래 한 줄(없으면 「n명의 풀이가 차례로」) · jumps: 바로가기(사주 · 관상 · 사진 — 결과지가 길어서) */
/** look 'salon' — 롯데시네마 cine SALON 「살롱 데스티니」 AI 신년운세(?v=l, 2026-12-25): 크림 엽서 바탕 · 붉은 새틴 띠 · 금줄, 인화 엽서를 맨 위에(photoFirst), kicker 는 맨 위 작은 줄 */
/** detail — 롯데 「자세한 결과지」(LotteDetail, 2026-12-30): 있으면 보고서를 먼저, 그 아래 「인화한 결과지」 저장 두 장 */
export default function ReportList({ title, items, photo, photoWait, sub, jumps, faces, look, kicker, photoFirst = false, detail }: { title: string; items: Item[]; photo: Item; photoWait?: { until: number; fallback: Item }; sub?: string; jumps?: { id: string; label: string }[]; faces?: { src: string; anchor: string }[]; look?: 'salon'; kicker?: string; photoFirst?: boolean; detail?: React.ReactNode }) {
  if (look === 'salon') {
    // 2026-12-29 밤 — 결과지 두 장이 모두 세운 가로 줄(1800×600)이라 돌려 보여 줄 것 없이 그대로(film 판은 안 씀)
    const card = <Saveable item={photo} tall={false} salon />
    return (
      <div lang="ko" className="min-h-svh bg-[#f8efe4] text-[#3b2622] flex flex-col items-center gap-10 pb-12 text-center">
        <header className="w-full px-3 pt-7 pb-8 bg-[#81292b] text-[#f8efe4] shadow-[inset_0_-3px_0_#bd9b6a,inset_0_-8px_0_#81292b,inset_0_-9px_0_rgba(189,155,106,0.6)]"
          style={{ backgroundImage: "linear-gradient(rgba(79,18,22,0.55), rgba(129,41,43,0.75)), url('/assets/booth-programs/lotte-cine/satin.jpg')", backgroundSize: 'cover', backgroundPosition: 'center' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/booth-programs/lotte-cine/logo-cream.png" alt="cine SALON" width={180} height={39} className="mx-auto h-auto w-[180px]" />
          {kicker && <p className="mt-3 text-sm italic tracking-[0.08em] text-[#e3cb9c]" style={{ fontFamily: "'Times New Roman', serif" }}>{kicker}</p>}
          <h1 className="mt-2 text-3xl font-black break-keep">{title}</h1>
          {sub && <p className="mt-2 text-base text-[#f8efe4]/85 break-keep">{sub}</p>}
          {jumps && jumps.length > 1 && (
            <nav className="mt-5 flex justify-center gap-2" aria-label="바로 가기">
              {jumps.map((j) => <a key={j.id} href={`#${j.id}`} className="rounded-full border border-[#bd9b6a] px-5 py-2.5 text-base font-bold text-[#f8efe4]">{j.label}</a>)}
            </nav>
          )}
        </header>
        <div className="flex w-full flex-col items-center gap-10 px-3">
          {detail}
          {detail && (
            <div id="save" className="w-full max-w-md scroll-mt-6 text-left">
              <p className="text-xs font-bold tracking-[0.3em] text-[#bd9b6a]">PRINT</p>
              <h2 className="mt-1 text-2xl font-black text-[#992b2f] break-keep">인화한 결과지 저장</h2>
              <div className="mt-2 h-px w-16 bg-[#bd9b6a]" />
              <p className="mt-3 text-base text-[#6b4f44] break-keep">부스에서 받은 두 장을 휴대폰에 그대로 저장할 수 있어요.</p>
            </div>
          )}
          {photoFirst && card}
          {items.length ? items.map((item, i) => <Saveable key={item.src} item={item} tall={false} salon quiet={photoFirst || i > 0} />) : (
            <p className="max-w-sm text-[#6b4f44] break-keep">풀이를 아직 올리는 중이에요. 잠시 뒤 이 페이지를 새로고침해 주세요.</p>
          )}
          {!photoFirst && card}
          <footer className="flex flex-col items-center gap-2 pt-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/assets/booth-programs/lotte-cine/logo-lotte-dark.png" alt="LOTTE CINEMA" width={168} height={28} className="h-auto w-[168px] opacity-80" />
            <p className="text-xs tracking-[0.2em] text-[#bd9b6a]">WORLD TOWER · cine SALON</p>
          </footer>
        </div>
      </div>
    )
  }
  return (
    <div lang="ko" className="min-h-svh bg-[#3a0509] text-white flex flex-col items-center gap-10 px-3 pt-8 pb-12 text-center"
      style={{ backgroundImage: "url('/assets/booth-programs/jimff/redfilm/grain.png'), radial-gradient(circle at 50% 30%, #a3141f 0%, #6a0a14 55%, #3a0509 100%)" }}>
      <header>
        <p className="text-xs font-semibold tracking-[0.35em] text-[#efc163]">JIMFFLEX AI PHOTOBOOTH</p>
        <h1 className="mt-2 text-3xl font-black text-[#f8efdd] break-keep">{title}</h1>
        <p className="mt-2 text-base text-white/80 break-keep">{sub ?? (items.length > 1 ? `${items.length}명의 풀이가 차례로 있어요 · 아래로 내려 보세요` : '아래로 내려 보세요')}</p>
        {jumps && jumps.length > 1 && (
          <nav className="mt-5 flex justify-center gap-2" aria-label="바로 가기">
            {jumps.map((j) => <a key={j.id} href={`#${j.id}`} className="rounded-full border border-[#efc163]/60 px-5 py-2.5 text-base font-bold text-[#efc163]">{j.label}</a>)}
          </nav>
        )}
        {faces && (
          <nav className="mt-5 flex flex-wrap justify-center gap-3" aria-label="내 관상 찾기">
            {faces.map((f, i) => <FaceJump key={f.anchor} src={f.src} anchor={f.anchor} no={i + 1} />)}
          </nav>
        )}
      </header>
      {items.length ? items.map((item) => <Saveable key={item.src} item={item} tall />) : (
        <p className="max-w-sm text-white/80 break-keep">풀이를 아직 올리는 중이에요. 잠시 뒤 이 페이지를 새로고침해 주세요.</p>
      )}
      {photoWait ? <WaitPhoto item={photo} until={photoWait.until} fallback={photoWait.fallback} /> : <Saveable item={photo} tall={false} />}
      {/* 보관 안내 줄은 없앰(2026-12-22 사용자 「휴대폰도 없애」) */}
    </div>
  )
}
