'use client'
/* eslint-disable @next/next/no-img-element -- 길잡이 장면 그림(영상판과 같은 파일) */
// 셋 중 고르기(2026-12-24 사용자: 「부스는 한 대고 손님이 처음에 원하는 프로그램으로 선택을 한다」) — 재능대 상상플랫폼 팝업(PJ-2612-23).
// 운영 모드 PICK_MODE. 고르면 그 프로그램 화면(ProgramApp)이 그대로 뜨고, 처음으로 · 완료 · 무입력이면 여기로 돌아온다(leave).

import { ArrowRight, Printer } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { useBoothAdminRequest } from '@/lib/booth/admin-bus'
import { PICK_MODE, PICK_PROGRAMS } from '@/lib/booth/modes'
import { findProgram, type ProgramId } from '@/lib/booth/programs/catalog'
import { preloadGarmentModel, setGarmentDownloadFast, warmGarmentEngine } from '@/lib/kiosk/garment-recolor'
import { warmupWebcamCutout } from '@/lib/funground/cutout'
import { printerTrouble } from '@/lib/photobooth/printer-check'
import { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { noteAct } from '@/lib/ops-monitor/acts-client'
import { startBoothBeat } from '@/lib/ops-monitor/booth-beat'
import { BOOTH_TARGET_OF_MODE, BOOTH_TEST_TARGET } from '@/lib/ops-monitor/shared'
import { BoothWatermark } from '@/components/photobooth/BoothWatermark'
import { BoothAdminDialog } from '../BoothAdminDialog'
import { FONT_VARS, loadCanvasFonts } from './fonts'
import { loadSheetFonts } from './sheet-kit'
import { ProgramApp, useStageScale } from './ProgramApp'
import { preloadVideoPlan, VIDEO_PLANS } from './video-stage'
import './pick.css'

/** 고르는 화면에서 프린터를 다시 보는 간격 */
const PRINTER_MS = 90_000
let preloaded = false

export function PickApp({ demo }: { demo: boolean }) {
  const [picked, setPicked] = useState<ProgramId | null>(null)
  // 사무실 상황판(/ops-monitor) 신호 — 운영 화면에서만 1분마다 지금 화면 · 카메라 · 프린터 · 오늘 손님 · 기기가 한 일(2026-12-25)
  const screenRef = useRef<{ id: ProgramId | null; since: number }>({ id: null, since: 0 })
  useEffect(() => {
    const target = process.env.NODE_ENV === 'production' ? BOOTH_TARGET_OF_MODE[PICK_MODE] : BOOTH_TEST_TARGET
    if (demo || !target) return
    return startBoothBeat({ target, screen: () => screenRef.current.id ?? 'pick' })
  }, [demo])
  const open = (id: ProgramId) => {
    screenRef.current = { id, since: Date.now() }
    noteAct('start', true, '고르는 화면에서 고름', { program: id })
    setPicked(id)
  }
  const leave = () => {
    const { id, since } = screenRef.current
    if (id) noteAct('end', true, `고르는 화면으로 돌아옴 · ${Math.max(1, Math.round((Date.now() - since) / 1000))}초 머묾`, { program: id })
    screenRef.current = { id: null, since: 0 }
    setPicked(null)
  }
  if (picked) return <ProgramApp key={picked} id={picked} demo={demo} modeId={PICK_MODE} leave={leave} />
  return <PickScreen demo={demo} onPick={open} />
}

function PickScreen({ demo, onPick }: { demo: boolean; onPick: (id: ProgramId) => void }) {
  const scale = useStageScale()
  const screenSettings = useScreenBackgrounds('booth')
  const { baseSettings, synced } = screenSettings
  const [admin, setAdmin] = useState(false)
  useBoothAdminRequest(() => { if (!demo) setAdmin(true) })
  useEffect(() => { document.title = PICK_PROGRAMS.map((id) => findProgram(id)!.wordmark).join(' ') }, [])
  // 운영 모드가 바뀌면 새로고침 — BoothScreen 이 다시 고른다(ProgramApp 과 같은 규칙)
  useEffect(() => {
    if (!demo && synced && !admin && (baseSettings.mode ?? null) !== PICK_MODE) window.location.reload()
  }, [demo, synced, admin, baseSettings.mode])
  // 고르자마자 영상이 바로 나오게 — 세 프로그램 조각을 뒤에서 차례로 받아 둔다(켤 때 한 번)
  useEffect(() => {
    if (preloaded) return
    preloaded = true
    // 자동 촬영(얼굴) · TONE!(머리카락 · 피부) 모델 — 여기서 받아 두지 않으면 첫 손님이 카메라 앞에서 30MB 를 기다린다
    void loadVision('faces').catch(() => undefined)
    setGarmentDownloadFast(true)
    preloadGarmentModel()
    void (async () => {
      for (const id of PICK_PROGRAMS) { const plan = VIDEO_PLANS[id]; if (plan) await preloadVideoPlan(plan) }
      // 인터넷이 끊겨도 TONE! · SKIN! 은 인화까지 간다 — 사람 오리기 모델과 인화물 글꼴도 받아 둔다(2026-12-25 연결을 끊고 시험)
      await Promise.all([warmupWebcamCutout(), loadCanvasFonts(), loadSheetFonts()])
    })()
  }, [])
  // TONE! 색 재는 엔진도 여기서 켜 둔다 — 첫 TONE! 손님이 찍은 뒤에야 받던 것이라, 그 전에 인터넷이 끊기면 「얼굴을 찾지 못했어요」로 끝났다
  useEffect(() => {
    const warm = () => { preloadGarmentModel(); warmGarmentEngine() }
    warm()
    const timer = window.setInterval(warm, 3_000)
    return () => window.clearInterval(timer)
  }, [])
  const [trouble, setTrouble] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    const look = () => void printerTrouble(20_000).then((t) => { if (alive) setTrouble(t) })
    look()
    const timer = window.setInterval(look, PRINTER_MS)
    return () => { alive = false; window.clearInterval(timer) }
  }, [])

  return (
    <div className={`pk ${FONT_VARS}`}>
      <main className="pk-stage" style={{ '--pk-scale': scale } as CSSProperties}>
        <header className="pk-head">
          <h1>오늘은 뭐 해 볼까요?</h1>
          <p>하고 싶은 것을 눌러 주세요</p>
        </header>
        <div className="pk-cards">
          {PICK_PROGRAMS.map((id) => {
            const p = findProgram(id)!
            return (
              <button key={id} type="button" className="pk-card" data-program={id} onClick={() => onPick(id)}>
                <span className="pk-pic"><img src={PICTURE[id]} alt="" draggable={false} /></span>
                <b className="pk-mark">{p.wordmark}</b>
                <strong>{p.name}</strong>
                <span className="pk-line">{LINE[id] ?? p.headline}</span>
                <span className="pk-go">시작하기<ArrowRight size={24} aria-hidden="true" /></span>
              </button>
            )
          })}
        </div>
        {trouble && <p className="pk-trouble" role="status"><Printer size={22} aria-hidden="true" />{trouble}. 지금은 사진을 QR로만 받을 수 있어요.</p>}
      </main>
      {admin && <BoothAdminDialog screen={screenSettings} onClose={() => setAdmin(false)} />}
      {demo && <BoothWatermark />}
    </div>
  )
}

const PICTURE: Partial<Record<ProgramId, string>> = {
  tone: '/assets/booth-programs/tone-video/hall.webp',
  skin: '/assets/booth-programs/skin-video/lab.webp',
  'idol-makeup': '/assets/booth-programs/idol-video/lobby.webp',
}
/** 카드 한 줄 — 무엇을 하고 무엇을 받는지 */
const LINE: Partial<Record<ProgramId, string>> = {
  tone: '사진 한 장으로 나에게 어울리는 색을 찾아요',
  skin: '얼굴 한 장으로 피부 결과지를 받아요',
  'idol-makeup': '아이돌 메이크업을 한 내 사진을 받아요',
}
