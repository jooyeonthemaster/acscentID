'use client'

// 얼굴 놀이 다섯이 같이 쓰는 것 — 카메라 · 얼굴 · 무대 · 소리를 묶은 훅과, 차례대로 흘러가는 대본(Script), 결과지가 나오는 화면.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PLAY_VOICE } from '@/lib/kiosk/expansion/face-play/voice-lines'
import type { FacePlayId } from '@/lib/kiosk/expansion/face-play/common'
import { getKioskBridge } from '@/lib/kiosk/kiosk-bridge'
import { canvasBlob, loadImage } from '../../kx-canvas'
import { useKx, useKxCamera, useKxScreen } from '../../kx'
import { preloadVision } from '../../kx-vision'
import type { Fit } from '../face-value/fv-fit'
import { cutImage, FaceWatch, type FaceCut, type Seen } from './fp-faces'
import { Stage } from './fp-stage'
import { hush, loadVoices, play, sfx, speak, stopAll, unlock } from './fp-sound'
import { loadFonts, type Qr } from './fp-strip'

class Stop extends Error {}
/** 차례대로 흘러가는 한 판 — 화면을 떠나면 기다리던 곳에서 그대로 멈춘다 */
export class Script {
  dead = false
  constructor(private id: FacePlayId) {}
  private check() { if (this.dead) throw new Stop() }
  async wait(ms: number) { await new Promise((r) => setTimeout(r, ms)); this.check() }
  async until(ok: () => boolean, max = Infinity) { const end = performance.now() + max; while (!ok()) { if (performance.now() > end) return false; await this.wait(40) } this.check(); return true }
  /** 말하고, 다 말할 때까지 기다린다 */
  async say(line: string, tail = 120) { const ms = await speak(this.id, line); this.check(); await this.wait(ms + tail) }
  /** 말만 걸어 두고 바로 넘어간다 */
  shout(line: string) { void speak(this.id, line) }
  async of<T>(p: Promise<T>) { const v = await p; this.check(); return v }
}

/** 끊기면 네 번까지 다시 받는다 */
async function pull(src: string) { for (let n = 0; ; n++) try { return await loadImage(src) } catch (e) { if (n >= 4) throw e; await new Promise((r) => setTimeout(r, 500 * 2 ** n)) } }
let samples: Promise<(FaceCut | null)[]> | null = null
/** 손님이 없을 때 그림에 끼워 둘 얼굴 — AI 로 만든 가상 얼굴 둘 */
export const loadSamples = () => (samples ??= Promise.all(['a', 'b'].map(async (n) => cutImage(await pull(`/assets/kiosk-expansion/face-play/art/sample-${n}.webp`)))).catch((e) => { console.error('[face-play] 견본 얼굴', e); samples = null; return [null, null] }))

let sitter: Promise<(FaceCut | null)[]> | null = null
/** 취조실 의자에 앉혀 둘 사람 — AI 로 만든 가상 인물, 어깨까지 */
export const loadSitter = () => (sitter ??= pull('/assets/kiosk-expansion/face-play/art/lie-sitter.webp').then((i) => cutImage(i, true)).then((c) => [c]).catch((e) => { console.error('[face-play] 견본 사람', e); sitter = null; return [null] }))

/** 가상 짝의 표정 — 웃음 · 상대 쪽으로 돌아봄 · 눈 감음 */
export const loadActing = (slot: 0 | 1) => Promise.all(['smile', slot ? 'left' : 'right', 'shut'].map(async (n) => cutImage(await pull(`/assets/kiosk-expansion/face-play/art/sample-${'ab'[slot]}-${n}.webp`)).catch(() => null)))

export interface Strip { url: string; w: number; h: number; qr: string | null; printed: boolean | null }

export function usePlay(id: FacePlayId, { people, bg, fit, volume = 0.5, dress, whole = false, span = 2 }: { /** 얼굴 폭의 몇 배를 잘라 내나(거울은 머리까지 보여야 한다) */ span?: number; people: 1 | 2; /** 얼굴만이 아니라 머리 · 어깨까지 오린다 */ whole?: boolean; bg: string; fit: Fit; volume?: number; /** 무대를 차린다(첫 화면의 그림) */ dress: (s: Stage) => void }) {
  const { home, share } = useKx()
  const canvas = useRef<HTMLCanvasElement>(null), stage = useRef<Stage | null>(null), watch = useRef<FaceWatch | null>(null), faces = useRef<Seen[]>([]), script = useRef<Script | null>(null)
  const [page, setPage] = useState<string>('start')
  const [count, setCount] = useState(0)
  const [lost, setLost] = useState(false)
  const [glare, setGlare] = useState(false)
  /** 얼굴 재기가 한 번이라도 돌았나 — 그 전에는 「얼굴이 안 보인다」고 하지 않는다 */
  const awake = useRef(false), [waking, setWaking] = useState(false)
  const [strip, setStrip] = useState<Strip | null>(null)
  const { state: camera, attach, element } = useKxCamera(true, { sharp: true })
  const [hooks] = useState(() => ({ dress, seen: null as ((f: Seen[]) => void) | null, frame: null as ((dt: number, t: number) => void) | null }))

  useEffect(() => {
    const s = new Stage(canvas.current!, bg); stage.current = s; hooks.dress(s); s.onFrame = (dt, t) => hooks.frame?.(dt, t)
    const look = new ResizeObserver(() => s.resize()); look.observe(canvas.current!)
    return () => { look.disconnect(); s.dispose(); stage.current = null }
  }, [bg, hooks])
  useEffect(() => { stage.current?.setScale(fit.scale) }, [fit.scale])
  useEffect(() => { void loadFonts(); loadVoices(id, Object.keys(PLAY_VOICE[id].lines)); const stop = preloadVision('faces'), stop2 = whole ? preloadVision('hair') : null; return () => { stop(); stop2?.(); stopAll() } }, [id, whole])

  useEffect(() => {
    if (camera !== 'ready') return
    const w = new FaceWatch(element, people, whole, span); watch.current = w; let was = -1, seenAt = performance.now(), dull = 0
    w.onSeen = (f) => { if (!awake.current) { awake.current = true; seenAt = performance.now() } faces.current = f; if (process.env.NODE_ENV !== 'production') (window as unknown as { __seen?: Seen[] }).__seen = f; stage.current?.feed(f); if (f.length) { seenAt = performance.now(); dull += (Math.max(...f.map((x) => x.glare)) - dull) * 0.06 } if (f.length !== was) { was = f.length; setCount(f.length) } hooks.seen?.(f) }
    w.start()
    const t = window.setInterval(() => { const gone = awake.current && performance.now() - seenAt > 1600; if (gone) dull = 0; setLost(gone); setGlare(dull > 0.5) }, 400)
    return () => { w.stop(); window.clearInterval(t); awake.current = false; faces.current = []; setCount(0) }
  }, [camera, element, people, hooks, whole, span])

  // 놀던 손님이 자리를 뜨면 처음으로
  const busy = page !== 'start' && page !== 'print' && page !== 'done'
  useEffect(() => { if (!busy || !lost) return; const t = window.setTimeout(home, 9000); return () => window.clearTimeout(t) }, [busy, lost, home])
  useKxScreen(page === 'start' ? 'start' : page === 'done' ? 45 : 'busy')

  const run = useCallback((fn: (s: Script) => Promise<void>) => {
    if (script.current) script.current.dead = true
    unlock(); sfx.tap(); void play(id, volume, 1)
    const s = new Script(id); script.current = s
    void (async () => { await s.of(stage.current?.ready(6000) ?? Promise.resolve())
      // 기기를 막 켰을 때는 얼굴 재기가 늦게 준비된다 — 손님 탓을 하지 않고 기다린다
      if (!awake.current) { setWaking(true); const ok = await s.until(() => awake.current, 60000); setWaking(false); if (!ok) { home(); return } }
      await fn(s) })().catch((e) => { if (e instanceof Stop) return; console.error('[face-play] 진행이 멈췄습니다:', e); home() })
  }, [id, volume, home])
  useEffect(() => () => { if (script.current) script.current.dead = true; hush() }, [])

  /** 결과지 — 그리고, 올리고(QR), 찍는다. 올리지 못하면 QR 없이 */
  const finish = useCallback(async (s: Script, name: string, draw: (qr: Qr | null) => Promise<HTMLCanvasElement>) => {
    const plain = await s.of(draw(null))
    const shared = await s.of(share('strip', async () => [{ name: `face-play-${id}.png`, type: 'image/png', label: name, blob: await canvasBlob(plain, 'image/png') }]).catch((e) => { console.error('[face-play] 결과를 올리지 못했습니다:', e); return null }))
    const until = shared ? `${new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(shared.expiresAt)}까지` : ''
    const c = shared ? await s.of(draw({ dataUrl: shared.qr, until })) : plain, url = c.toDataURL('image/png'), bridge = getKioskBridge()
    setStrip({ url, w: c.width, h: c.height, qr: shared?.qr ?? null, printed: null }); setPage('print')
    if (bridge?.hasPrinter) void bridge.printReceipt({ receiptImageBase64: url.split(',')[1], waitResult: true }).then((r) => r.success, () => false).then((ok) => setStrip((x) => x && { ...x, printed: ok }))
    s.shout('print'); void play(id, volume * 0.5, 0.45, 1)
    const stop = sfx.print(); try { await s.wait(6400) } finally { stop() }
    setPage('done')
  }, [id, share, volume])

  return { home, canvas, stage, faces, page, setPage, count, lost: busy && lost, busy, glare, waking, strip, camera, attach, run, finish, hooks, script }
}
export type Play = ReturnType<typeof usePlay>

/** 화면 틀 — 무대 위에 글을 얹는다 */
export function PlayFrame({ play, id, fit, children }: { play: Play; id: FacePlayId; fit: Fit; children: ReactNode }) {
  const { attach, canvas, page, lost, busy, glare, waking, camera, strip, home } = play
  return (
    <div className={`fp fp-${id}`} data-page={page} style={fit.style}>
      <video ref={attach} className="fp-source" playsInline muted />
      <canvas ref={canvas} className="fp-stage" />
      {children}
      {busy && <Quit home={home} />}
      {page === 'start' && glare && <p className="fp-tip" role="status">안경이 반짝여요. 살짝 내려 쓰면 눈이 보여요</p>}
      {lost && !(id === 'smile' && page === 'fight') && <p className="fp-lost" role="status">얼굴이 안 보여요. 화면 앞에 서 주세요</p>}
      {page === 'start' && waking && camera !== 'error' && <p className="fp-lost" role="status">준비하고 있어요. 잠시만요</p>}
      {page === 'start' && camera === 'error' && <p className="fp-lost" role="status">카메라를 찾고 있어요</p>}
      {(page === 'print' || page === 'done') && strip && <StripView strip={strip} done={page === 'done'} home={home} />}
    </div>
  )
}

/** 도중에 그만두기 — 잘못 눌러 끝나지 않게 두 번 눌러야 나간다 */
function Quit({ home }: { home: () => void }) {
  const [sure, setSure] = useState(false)
  useEffect(() => { if (!sure) return; const t = window.setTimeout(() => setSure(false), 3000); return () => window.clearTimeout(t) }, [sure])
  return <button type="button" className="fp-quit" data-sure={sure || undefined} onClick={() => { sfx.tap(); if (sure) home(); else setSure(true) }}>{sure ? '한 번 더 누르면 끝나요' : '그만하기'}</button>
}

/** 결과지 — 아래에서 올라왔다가, 다 나오면 천천히 흐른다. 손가락으로 넘겨 볼 수 있다 */
function StripView({ strip: s, done, home }: { strip: Strip; done: boolean; home: () => void }) {
  const roll = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!done) return
    const el = roll.current!; let raf = 0, last = performance.now(), y = el.scrollTop, held = 0
    const touch = () => { held = performance.now() }
    const step = (t: number) => { raf = requestAnimationFrame(step); const dt = t - last; last = t; if (t - held < 2500) { y = el.scrollTop; return } y += dt * 0.045; if (y > el.scrollHeight - el.clientHeight) y = 0; el.scrollTop = y }
    el.addEventListener('pointerdown', touch); el.addEventListener('touchmove', touch); el.addEventListener('wheel', touch); raf = requestAnimationFrame(step)
    return () => { cancelAnimationFrame(raf); el.removeEventListener('pointerdown', touch); el.removeEventListener('touchmove', touch); el.removeEventListener('wheel', touch) }
  }, [done])
  return (
    <section className="fp-out" data-done={done || undefined}>
      <div className="fp-roll" ref={roll} style={{ '--len': `${(300 * s.h) / s.w}px` } as CSSProperties}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={s.url} alt="결과지" />
      </div>
      <div className="fp-tray">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {s.qr && <img src={s.qr} alt="휴대폰으로 받는 QR" />}
        <div><b>{s.printed === false ? '종이가 안 나왔어요. 직원을 불러 주세요' : done ? '결과지를 가져가세요' : '결과지가 나와요'}</b><p>{s.qr ? '휴대폰으로 받기 · 24시간' : '휴대폰 저장은 지금 안 돼요'}</p></div>
      </div>
      {done && <button type="button" className="fp-btn fp-end" onClick={() => { sfx.tap(); home() }}>끝내기</button>}
    </section>
  )
}

/** 처음부터 견본 얼굴을 끼워 두고, 손님이 오면 손님 얼굴로 바뀐다 */
export function useSampleFace(play: Play, slots: number[] = [0], load = loadSamples) {
  const { stage, page, count } = play
  useEffect(() => {
    let on = true
    if (page === 'start' && count < slots.length) void load().then((two) => { if (on) for (const b of stage.current?.boards ?? []) if (b.live && !play.faces.current.some((f) => f.slot === b.slot)) b.put(two[b.slot] ?? two[0]) })
    return () => { on = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, count, stage])
}
