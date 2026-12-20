'use client'

// JIMFFLEX 사주 · 관상 결과지(2026-12-20) — 인화본 아래 QR(?v=s 사주 · ?v=f 관상)로 열면 사람마다 한 장씩 차례로(「각인의 결과가 쭈르륵」), 맨 아래 네 컷 사진.
// 그림마다 [저장] — 아이폰은 공유 시트(이미지 저장), 그 밖은 바로 내려받기(PhotoSaver 와 같은 방법).

import { useEffect, useRef, useState } from 'react'
import { Check, Download, Loader2 } from 'lucide-react'

interface Item { src: string; download: string; fileName: string; label: string }

function isIOS() {
  const ua = navigator.userAgent
  return /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
}

function Saveable({ item, tall }: { item: Item; tall: boolean }) {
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
  return (
    <section className="w-full max-w-md">
      {item.label && <h2 className="mb-3 text-left text-base font-bold text-[#efc163] break-keep">{item.label}</h2>}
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
      <button type="button" onClick={save} disabled={!loaded || state === 'saving'}
        className="mt-3 flex w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-base font-bold text-neutral-950 disabled:opacity-50">
        {state === 'saving' ? <Loader2 className="w-5 h-5 animate-spin" /> : state === 'saved' ? <Check className="w-5 h-5" /> : <Download className="w-5 h-5" />}
        {state === 'saved' ? '저장했어요' : state === 'failed' ? '다시 눌러 저장' : '이 장 저장하기'}
      </button>
    </section>
  )
}

export default function ReportList({ title, items, photo, until }: { title: string; items: Item[]; photo: Item; until: string }) {
  return (
    <div lang="ko" className="min-h-svh bg-[#3a0509] text-white flex flex-col items-center gap-10 px-5 pt-8 pb-12 text-center"
      style={{ backgroundImage: "url('/assets/booth-programs/jimff/redfilm/grain.png'), radial-gradient(circle at 50% 30%, #a3141f 0%, #6a0a14 55%, #3a0509 100%)" }}>
      <header>
        <p className="text-xs font-semibold tracking-[0.35em] text-[#efc163]">JIMFFLEX AI PHOTOBOOTH</p>
        <h1 className="mt-2 text-3xl font-black text-[#f8efdd] break-keep">{title}</h1>
        <p className="mt-2 text-sm text-white/75 break-keep">{items.length > 1 ? `${items.length}명의 풀이가 차례로 있어요 · 아래로 내려 보세요` : '아래로 내려 보세요'}</p>
      </header>
      {items.length ? items.map((item) => <Saveable key={item.src} item={item} tall />) : (
        <p className="max-w-sm text-white/80 break-keep">풀이를 아직 올리는 중이에요. 잠시 뒤 이 페이지를 새로고침해 주세요.</p>
      )}
      <Saveable item={photo} tall={false} />
      <p className="max-w-sm text-sm text-white/70 leading-relaxed break-keep">재미로 보는 풀이예요 · 링크를 가진 분만 볼 수 있고 {until}까지 보관해요</p>
    </div>
  )
}
