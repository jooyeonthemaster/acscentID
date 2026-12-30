'use client'

// 포토부스 프로그램 전용 화면(14종) — 운영 모드가 프로그램이면(매장) 또는 /booth?mode=<id>&demo=1(영업용 데모)이면 BoothScreen 이 싣는다.
// 1280×720 기준 화면을 모니터 크기에 맞춰 키운다(1280×720·1366×768·1920×1080 모두 같은 배치, 누르는 곳 56px 이상).
// 손님 한 명 = 한 세션: 처음으로 가면 흐름을 통째로 새로 싣는다(카메라·마이크·타이머·영상 주소·받은 사진 정리는 각 흐름의 정리 코드).
//
// 매장: 이용권 정책(src/lib/booth/pass-policy.ts)대로 이용권 번호를 받고, 촬영 통계를 남기고, 오른쪽 아래를 길게 누르면 STORE ADMIN(운영 모드).
// 데모: 이용권·통계·관리자 없이, 데모 표(1분 3장·하루 40장 — 모든 데모 생성이 함께 센다)로만 생성·저장한다. 기기 설정을 바꾸지 않는다.

import { CalendarDays, Camera, CircleHelp, Home, Image as ImageIcon, Loader2, Lock, Sparkles, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { findProgram, type ProgramDef, type ProgramId } from '@/lib/booth/programs/catalog'
import { boothPassRequired, requestFreeIdolTicket } from '@/lib/booth/pass-policy'
import { requestDemoTicket } from '@/lib/booth/demo'
import { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { BoothAdminDialog } from '../BoothAdminDialog'
import { useBoothAdminRequest } from '@/lib/booth/admin-bus'
import { noteAct } from '@/lib/ops-monitor/acts-client'
import { startBoothBeat } from '@/lib/ops-monitor/booth-beat'
import { BOOTH_TARGET_OF_MODE, BOOTH_TEST_TARGET } from '@/lib/ops-monitor/shared'
import { BoothWatermark } from '@/components/photobooth/BoothWatermark'
import { FONT_VARS } from './fonts'
import { logProgramShot, markProgramShot } from './save'
import type { FlowCtx } from './flow'
import { keepFiles, keepFirst, openKept } from './kept-files'
import { registerBoothOffline } from './booth-offline'
import { preloadVision } from '@/app/kiosk/experience/kx-vision'
import { loadReadingPrintAssets } from './reading-print'
import { loadSajuPalmPrintAssets } from './saju-palm-print'
import { lockedBoothMode } from '@/lib/booth/locked-app'
import { PhotoFlow } from './PhotoFlow'
import { FgVideo, useFgVideoOn } from '@/components/funground/FgVideo'
import { FG_COMMON_SAY, fgSfx, preloadFgVoice, resetFgCustomer, setFgVoiceProgram, useFgActive, useFgBgmLevel, useFgTapSound } from '@/components/funground/fg-sound'
import CHEESE_VOICE from '@/components/funground/fg-voice-cheese.json'
import { fgReturnToStart, useFgScale } from '@/components/funground/FgStage'
import { FG_IDLE_CAPTURE_MS, FG_IDLE_RESULT_MS, FG_IDLE_SILENT_MS, FgIdleDialog } from '@/components/funground/FgDialogs'
import { isFungroundSite } from '@/lib/funground/demo'
import { useFgSettings } from '@/lib/funground/device-settings'
import { MvFlow } from './MvFlow'
import { MovieFlow } from './MovieFlow'
import { StripFlow } from './StripFlow'
import { ReadingFlow } from './ReadingFlow'
import { SajuPalmFlow } from './SajuPalmFlow'
import { LotteAttract, LotteSample } from './LotteAttract'
import { CineConsent } from './CineConsent'
import { PolicyFlow } from './PolicyFlow'
import { FamilyFlow } from './FamilyFlow'
import { TojeongFlow } from './TojeongFlow'
import { HOUSING_SCREENS, HousingStart } from './HousingScreens'
import { Modal, PlainText, QuietText, Wordmark, BookCover } from './ui'
import { AsvStart, AsvTopBar } from './AsvParts'
import { FgeStart, FgeTopBar, useFgEditorial } from './funground-editorial'
import { bgmSrc, CHEESE_FG, planClips, planPics, preloadVideoPlan, useLab, VIDEO_PLANS, VideoStage, type StageArt } from './video-stage'
import { LaterFlow, LaterStart } from './LaterFlow'
import { RobotStandby } from './RobotStandby'
import { ROBOT_KIND, RobotStage } from './robot-stage'
import { passerbyParam, usePasserby } from './robot-passerby'
import { CheeseFlow, CheeseStart } from './CheeseFlow'
import { ToneFlow, ToneStart } from './ToneFlow'
import { SkinFlow, SkinStart } from './SkinFlow'
import { GUIDED_PHOTO, IdolSay } from './IdolSay'
import { useBoothVoice } from './booth-voice'
import './programs.css'
import './housing-fonts.css'
import './housing-theme.css' // 주거복지대전 4종 공통 A안 「에디토리얼」(2026-12-07) — 프로그램 파일보다 먼저
import './housing-tojeong.css'
import './housing-movein.css'
import './housing-2046.css'
import './housing-family.css'
import './asv.css'
import './funground-editorial.css'
import './sticker.css' // TONE! · SKIN! · IDOL! 영상판 공통 스티커 말투(수원 COLOR! 본, 2026-12-23) — 맨 끝에
import { readDevicePrefs, useDevicePrefs } from '@/lib/booth/device-prefs'
import { countBoothStat, setStatsMode } from '@/lib/booth/stats'

const BASE_W = 1280
const BASE_H = 720
/** 손님 손이 멈춘 뒤 확인 창까지 / 확인 창에서 처음으로까지 */
const IDLE_MS = 45_000
/** 사주 + 손금(롯데) — 장면 도착 뒤 자동 촬영을 기다리는 시간(길잡이 대사 약 4초 중 앞부분. 손이 「좋아요」로 1.5초 더 이어져야 센다) */
const COMBO_HOLD_MS = 2500
const IDLE_PROMPT_S = 30
/** 한복 로봇 대기화면(RobotStandby) — 사주 · 관상 · 손금 영상판만. 첫 화면에서 이만큼 손이 없으면 눈만 남은 얼굴로(2026-12-08 사용자 지시).
 *  시험할 때는 주소에 &standby=<초> */
const ROBOT_STANDBY = new Set<ProgramId>(['nh-saju', 'nh-face', 'nh-palm'])
const STANDBY_MS = 60_000
/** 대기화면이 곧 첫 화면인 프로그램 — 처음 켤 때 · 손님이 끝나 처음으로 갈 때 바로 로봇 눈 대기화면, 누르면 시작 화면을 건너뛰고 바로 체험(2026-12-15 사용자 지시 — 주거복지 AI 토정비결 로봇 부스).
 *  말 걸기(카메라 · 목소리)는 없이 눈만 둘러본다 */
const TOUCH_START = new Set<ProgramId>(['housing-tojeong'])
function standbyMs() {
  if (typeof window === 'undefined') return STANDBY_MS
  const s = Number(new URLSearchParams(window.location.search).get('standby')) || readDevicePrefs().standbySec // 「이 기기 설정」 대기화면 시간
  return s > 0 ? s * 1000 : STANDBY_MS
}

type Screen = 'start' | 'pass' | 'flow'

export function useStageScale() {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return scale
}

const subscribeNever = () => () => {}

/** 로봇판 도움말 — 프로그램마다 쓰는 법(마지막 「문제가 계속되면…」 줄은 공통) */
const ROBOT_HELP: Partial<Record<ProgramId, [typeof Camera, string][]>> = {
  'nh-saju': [
    [CalendarDays, '생년월일은 아래 숫자판을 위아래로 밀어서 맞춰요.'],
    [Camera, '로봇 이마 위 카메라를 보면 3초 뒤에 찍혀요.'],
    [Sparkles, '새해 이야기와 한복 초상은 보통 10~20초면 나와요. 책의 오른쪽 장을 누르면 넘어가고, 마지막 장의 「인쇄하기」로 카드를 받아요.'],
  ],
  'nh-face': [
    [Camera, '로봇 이마 위 카메라를 정면으로 보면 3초 뒤에 찍혀요.'],
    [ImageIcon, '궁금한 운 · 나이대 · 요즘 마음을 차례로 하나씩 골라요.'],
    [Sparkles, '초상과 풀이는 보통 10~20초면 나와요. 책의 오른쪽 장을 누르면 넘어가고, 마지막 장의 「인쇄하기」로 감정서를 받아요.'],
  ],
  'nh-palm': [
    [Camera, '손바닥을 활짝 펴서 로봇 이마 위 카메라 쪽으로 들어 주세요. 화면에는 손을 대지 않아요.'],
    [ImageIcon, '테두리가 초록빛이 되면 「촬영하기」를 눌러요.'],
    [Sparkles, '책의 오른쪽 장을 누르면 넘어가고, 마지막 장의 「인쇄하기」로 감정서를 받아요.'],
  ],
}

export function ProgramApp({ id, demo, robot = false, modeId, leave }: {
  id: ProgramId; demo: boolean; /** 사주 로봇 포토부스 로봇판(관리자 모드 nh-*-robot) */ robot?: boolean
  /** 이 화면을 띄운 운영 모드가 프로그램 id 와 다를 때(셋 중 고르기 PickApp) */ modeId?: string
  /** 처음으로 · 완료 · 무입력이면 시작 화면 대신 부른다(PickApp 고르는 화면으로) */ leave?: () => void
}) {
  const program = findProgram(id)!
  const scale = useStageScale()
  // 펀그라운드 데모(주소 site=funground)의 DREAM! — 「FUN GROUND Editorial」 테마(funground-editorial.tsx · .css). 그 밖에는 null 이라 예전 화면 그대로
  const fge = useFgEditorial(program)
  // 영상판(&lab=video) — 관상 등 영상 계획이 있는 프로그램만(video-stage.tsx). 아니면 undefined 라 예전 화면 그대로
  const lab = useLab()
  // LATER! 나중 박사의 타임캡슐은 늘 영상판(주소 &lab 없이도) — 화면 · CSS 는 따로(LaterFlow.tsx · later.css, 관상 · 사주의 옛 책 패널을 쓰지 않게 data-video 대신 data-later)
  const later = program.id === 'later'
  // CHEESE! 스튜디오도 늘 영상판 — 화면 · CSS 는 CheeseFlow.tsx · cheese.css(data-cheese, 밝은 스튜디오 톤)
  const cheese = program.kind === 'studio'
  // TONE! 퍼스널 컬러도 늘 영상판 — ToneFlow.tsx · tone.css(data-tone)
  const tone = program.kind === 'tone'
  // SKIN! 스킨케어 분석도 늘 영상판 — SkinFlow.tsx · skin.css(data-skin, 이슬의 식물 연구소)
  const skin = program.kind === 'skin'
  // 매장 · 행사 기기(데모 아님)는 영상 계획이 있으면 늘 영상판(2026-12-02 사용자 지시 — 기기 앱은 주소에 &lab 을 못 붙인다).
  // 데모 랜딩은 기본판 · 영상판 카드가 따로라 주소(&lab=video)를 따른다. 기기에서 기본판이 필요하면 주소에 &lab=basic
  // 펀그라운드 별내(주소 site=funground, 2026-12-05) — DREAM! 은 FgVideo(왼쪽 그림 칸 영상), CHEESE! 는 복도 장면을 붙인 계획(CHEESE_FG)
  const fgSite = useSyncExternalStore(subscribeNever, isFungroundSite, () => false)
  /** 펀그라운드 안내창(FgIdleDialog — 1920 기준 크기)을 화면에 맞춰 줄이는 값 */
  const fgScale = useFgScale()
  const fgVideo = useFgVideoOn() && fge !== null && program.id === 'dream'
  const [fgStep, setFgStep] = useState('capture')
  // 로봇판(사주 로봇 포토부스, 2026-12-09) — 관리자 모드 nh-*-robot 또는 데모 주소 &lab=robot. 영상 대신 로봇 얼굴(robot-stage.tsx), 흐름 화면은 영상판 것을 쓴다(report · 한지 책 · 족자)
  const robotOn = Boolean(ROBOT_KIND[program.id]) && (robot || lab === 'robot')
  const plan = robotOn ? undefined : later || cheese || tone || skin || leave || lab === 'video' || (!demo && lab !== 'basic') ? (cheese && fgSite ? CHEESE_FG : VIDEO_PLANS[program.id]) : undefined
  // IDOL! 영상판(2026-12-23) — 화면은 PhotoFlow 그대로, 모양만 idol.css(data-idol: 자줏빛 유리 패널 · 수아 자막). 관상 · 사주의 옛 책 패널(data-video)은 쓰지 않는다
  // ERA! 레트 · FAMILY! 다정(2026-12-31)도 같은 방식 — 창 색만 sticker.css, 말은 IdolSay 의 voice-lines
  const idolVideo = GUIDED_PHOTO.has(program.id) && Boolean(plan)
  /** 스티커 말투 · 길잡이 목소리를 쓰는 셋(TONE! · SKIN! · IDOL! 영상판, 2026-12-23) — COLOR!(행사)는 아니다 */
  const sticker = (program.kind === 'tone' && program.id === 'tone') || program.kind === 'skin' || idolVideo
  const [flowView, setFlowView] = useState<{ step: string; overlay: StageArt | null }>({ step: '', overlay: null })
  const report = useCallback((step: string, overlay: StageArt | null) => setFlowView((v) => (v.step === step && v.overlay?.art === overlay?.art && v.overlay?.title === overlay?.title && v.overlay?.decoKey === overlay?.decoKey ? v : { step, overlay })), [])
  /** 셋 중 고르기 부스 — 장면 파일은 고르는 화면이 기기에 두고 있다(kept-files.ts). 이 프로그램 것부터 받게만 한다 */
  const picked = Boolean(leave)
  /** 롯데 cine SALON 운영 부스(데모 아님) — 장면 파일을 고르기 부스처럼 기기에 둔다(kept-files.ts, 2026-12-30 사용자 「원격 기기 대비 전부」).
   *  인터넷이 느리거나 잠깐 끊겨도 영상 · 그림 · 음악 · 목소리를 기기에서 틀고, 영상이 늦으면 손님을 세우지 않는다(VideoStage nonstop) */
  const keepLotte = !demo && !picked && id === 'lotte-cine-saju-palm' && Boolean(plan)
  useEffect(() => {
    if (!plan) return
    if (picked && !demo) keepFirst(plan.base)
    else if (!keepLotte) preloadVideoPlan(plan)
  }, [plan, picked, demo, keepLotte])
  useEffect(() => {
    if (!keepLotte || !plan) return
    const files = [...planPics(plan), ...planClips(plan), ...(plan.bgm ? [bgmSrc(plan)] : []), `${plan.base}/one-at-a-time.mp3`]
    let stop = false, timer = 0
    const keep = async () => { if (!stop && !(await keepFiles(files)) && !stop) timer = window.setTimeout(() => void keep(), 60_000) }
    void openKept(files).then(keep)
    // 전용 앱이면 화면 사본(서비스 워커)도 — 끊긴 채 PC 를 켜거나 화면을 다시 불러도 부스가 뜬다(2026-12-30)
    if (lockedBoothMode() === id) registerBoothOffline()
    // 손 · 얼굴 읽기 엔진 · 인화 글꼴 · 그림도 첫 손님 전에 기기에 받아 둔다 — 켜자마자 인터넷이 끊겨도 자동 촬영 · 손금 재기 · 인화가 된다
    const stops = [preloadVision('faces'), preloadVision('hand')]
    void loadReadingPrintAssets(id).catch(() => undefined); void loadSajuPalmPrintAssets().catch(() => undefined)
    return () => { stop = true; window.clearTimeout(timer); stops.forEach((s) => s()) }
  }, [keepLotte, plan, id])
  /** 영상이 도착한 장면 — 결과 패널은 족자를 다 걸어 펼친 뒤(결과 장면 도착)에 나타난다(video-stage.css data-arrived) */
  const [arrived, setArrived] = useState<string | null>(null)
  /** 사주 + 손금(롯데) — 장면에 도착한 뒤 HOLD_MS 동안은 자동 촬영을 세지 않는다(길잡이 대사를 끝까지 듣게, 2026-12-26 어사이드 2차 V2). .pg[data-hold] */
  const [hold, setHold] = useState<string | null>(null)
  const holdOn = Boolean(program.reading?.combo)
  // 영상은 조각(대기 4초)마다 도착을 다시 알린다 — 새 장면에 왔을 때만 잰다
  const arrivedRef = useRef<string | null>(null)
  const onArrive = useCallback((at: string) => {
    setArrived(at)
    if (!holdOn || arrivedRef.current === at) return
    arrivedRef.current = at
    setHold(at)
    window.setTimeout(() => setHold((h) => (h === at ? null : h)), COMBO_HOLD_MS)
  }, [holdOn])
  const screenSettings = useScreenBackgrounds('booth')
  const { baseSettings, synced } = screenSettings
  const passRequired = !demo && boothPassRequired(baseSettings)
  const [screen, setScreen] = useState<Screen>('start')
  const [session, setSession] = useState(0)
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [confirmExit, setConfirmExit] = useState(false)
  const [idlePrompt, setIdlePrompt] = useState(false)
  const [help, setHelp] = useState(false)
  /** 시작 전 개인정보 동의 창(롯데시네마, CineConsent.tsx) */
  const [consent, setConsent] = useState(false)
  /** 이 기기 「자동 촬영」(관리자 창 · 기기 설정) — 스티커 프로그램 도움말 첫 줄을 이것으로(2026-12-23 어사이드 점검 B16) */
  const autoShot = useFgSettings().autoShot
  const [admin, setAdmin] = useState(false)
  const touchStart = TOUCH_START.has(program.id)
  const [standby, setStandby] = useState(touchStart)
  // 관리자 창 — 화면 맨 바깥의 오른쪽 아래 길게 누르기(BoothAdminLayer)가 어느 단계에서든 연다(2026-12-09, 예전엔 첫 화면에서만). 데모는 열지 않는다
  useBoothAdminRequest(() => { if (!demo) { setStandby(false); setAdmin(true) } })
  /** 대기화면에서 깨어난 횟수 — 영상판 길잡이가 첫 화면 인사를 한 번 더 한다(VideoStage wake) */
  const [wakes, setWakes] = useState(0)
  const standbyOn = ((Boolean(plan) || robotOn) && ROBOT_STANDBY.has(program.id)) || touchStart
  /** 로봇판 — 흐름이 알린 일(사주 띠). n 이 늘 때마다 로봇이 반응한다 */
  const [cue, setCue] = useState<{ key: string; n: number } | null>(null)
  const onCue = useCallback((key: string) => setCue((c) => ({ key, n: (c?.n ?? 0) + 1 })), [])
  const ticketRef = useRef<string | null>(null)
  const shotRef = useRef<string | null>(null)
  const lastInput = useRef(0)

  // 문서 언어·제목
  useEffect(() => {
    document.title = `${program.wordmark} ${program.name}`
  }, [program])

  // 사무실 상황판(/ops-monitor) 신호 — 프로그램 하나로 도는 운영 부스(롯데시네마 사주+손금 등, 2026-12-29 사용자 「롯데도 현장 기기 상황판에서」).
  //   상황판에 실린 모드(BOOTH_TARGET_OF_MODE)만, 데모 화면은 빼고. 고르기 부스(leave)는 PickApp 이 켠다
  const beatScreen = useRef<string>('pick')
  const beatSince = useRef(0)
  useEffect(() => {
    beatScreen.current = screen === 'start' ? 'pick' : id
    if (screen !== 'start') beatSince.current = Date.now()
  }, [screen, id])
  /** 지금 단계가 시작된 때 — 한 단계가 15분 넘게 이어지면 상황판 「화면 멈춤」(2026-12-30 롯데 원격 대비) */
  const stepSince = useRef(0)
  useEffect(() => { stepSince.current = Date.now() }, [screen, flowView.step])
  const beatMode = modeId ?? (robot ? `${id}-robot` : id)
  useEffect(() => {
    if (demo || picked || !BOOTH_TARGET_OF_MODE[beatMode]) return
    const target = process.env.NODE_ENV === 'production' ? BOOTH_TARGET_OF_MODE[beatMode] : BOOTH_TEST_TARGET
    return startBoothBeat({ target, screen: () => beatScreen.current, screenSince: () => stepSince.current })
  }, [demo, picked, beatMode])

  /** 다음 손님 — 흐름을 새로 싣고 표·기록을 버린다 */
  const leaveRef = useRef(leave)
  useEffect(() => { leaveRef.current = leave })
  const home = useCallback(() => {
    if (leaveRef.current) { leaveRef.current(); return }
    if (beatScreen.current !== 'pick') noteAct('end', true, `처음으로 돌아옴 · ${Math.max(1, Math.round((Date.now() - beatSince.current) / 1000))}초 머묾`, { program: id })
    setScreen('start'); setSession((n) => n + 1); setStep(1); setFlowView({ step: '', overlay: null })
    setBusy(false); setDirty(false); setConfirmExit(false); setIdlePrompt(false); setHelp(false); setConsent(false)
    ticketRef.current = null; shotRef.current = null
    if (touchStart) setStandby(true)
    // 펀그라운드 시작 화면(주소 from=start, iframe)에서 연 DREAM! · CHEESE! — 처음으로 · 무입력이면 시작 화면으로(2026-12-07)
    if (fgSite) fgReturnToStart()
  }, [fgSite, touchStart, id])
  const requestHome = useCallback(() => {
    // 펀그라운드는 6종 공통 — 첫 화면이 아니면 늘 확인 창(2026-12-07)
    if (dirty || busy || (fgSite && screen !== 'start')) setConfirmExit(true)
    else home()
  }, [dirty, busy, home, fgSite, screen])

  // 매장 운영 모드가 다른 것으로 바뀌면(STORE ADMIN) 손님이 없을 때 새로고침 — BoothScreen 이 다시 고른다
  useEffect(() => {
    if (demo || !synced || screen !== 'start' || admin) return
    // 로봇판은 모드 이름이 nh-*-robot(프로그램 id 와 다르다)
    if ((baseSettings.mode ?? null) !== (modeId ?? (robot ? `${id}-robot` : id))) window.location.reload()
  }, [demo, synced, screen, admin, baseSettings.mode, id, robot, modeId])

  /** 생성·저장 표 — 데모는 데모 표, 매장은 이용권 확인 때 받은 표, 이용권 없는 모드는 무료 표 */
  const getTicket = useCallback(async () => {
    if (ticketRef.current) return ticketRef.current
    const ticket = demo ? await requestDemoTicket() : passRequired ? null : await requestFreeIdolTicket()
    if (!ticket) throw new Error(demo ? '데모 이용이 잠시 몰려 있어요. 잠시 후 다시 해 주세요.' : passRequired ? '이용권을 먼저 확인해 주세요.' : '잠시 후 다시 시도해 주세요.')
    ticketRef.current = ticket
    return ticket
  }, [demo, passRequired])

  // 이 부스 통계(관리자 창 「통계」) — 데모는 세지 않는다. 결과는 손님(session)마다 한 번
  useEffect(() => { setStatsMode(demo ? null : id); return () => setStatsMode(null) }, [demo, id])
  const statDoneRef = useRef(-1)
  const onResult = useCallback(() => {
    if (!demo && statDoneRef.current !== session) { statDoneRef.current = session; countBoothStat('done') }
    if (demo || shotRef.current) return
    void logProgramShot(program.id).then((shot) => { shotRef.current = shot })
  }, [demo, program.id, session])
  const markShot = useCallback((patch: { printed?: boolean; downloaded?: boolean }) => { if (!demo) markProgramShot(shotRef.current, patch) }, [demo])

  const stay = useCallback(() => { lastInput.current = Date.now() }, [])
  const ctx = useMemo<FlowCtx>(() => ({
    program, demo, show: modeId, getTicket, home, requestHome, stay, setBusy, setDirty, setStep, onResult, markShot, report: plan || robotOn ? report : undefined,
    onStep: fgVideo ? setFgStep : undefined, robot: robotOn || undefined, cue: robotOn ? onCue : undefined,
  }), [program, demo, modeId, getTicket, home, requestHome, stay, onResult, markShot, plan, report, fgVideo, robotOn, onCue])
  const scene = !plan ? null : screen === 'flow' ? plan.steps[flowView.step] ?? plan.firstFlow : plan.start
  // 펀그라운드 CHEESE! 소리(2026-12-22, fg-sound.ts) — 배경음악은 손님이 있을 때만(CHEESE_FG.bgm), 온유 목소리(CheeseFlow Say) · 단추 · 결과 종소리.
  //   DREAM! 은 FgVideo 가 스스로 한다
  const cheeseFg = cheese && fgSite
  const fgActive = useFgActive(`${screen}:${flowView.step}`)
  useEffect(() => {
    if (!cheeseFg) return
    preloadFgVoice('cheese', [...Object.keys(CHEESE_VOICE), ...FG_COMMON_SAY])
    setFgVoiceProgram('cheese')
    return () => setFgVoiceProgram(null)
  }, [cheeseFg])
  useFgTapSound(cheeseFg)
  // TONE! · SKIN! · IDOL! 영상판 길잡이 목소리(2026-12-23, booth-voice.ts) — 배경음악은 VIDEO_PLANS 의 bgm. COLOR!(행사)는 아직 소리 없음.
  //   배경음악은 손님이 있을 때만 — 마지막 터치 · 단계 바뀜에서 2분(FG_ACTIVE_MS, 별내와 같음) 지나면 끈다(아래 VideoStage mute, 2026-12-23 사용자 결정)
  useBoothVoice(program.id, Boolean(plan) && sticker, screen === 'start')
  useFgBgmLevel(cheeseFg)
  useEffect(() => { if (cheeseFg && screen === 'start') resetFgCustomer() }, [cheeseFg, screen])
  const cheeseDone = cheeseFg && flowView.step === 'frame' && Boolean(scene) && arrived === scene
  useEffect(() => { if (cheeseDone) fgSfx('done') }, [cheeseDone])
  // 영상이 끝내 도착을 못 알리면(영상을 못 받음 등) 화면이 갇히지 않게 — 가장 긴 이동(8초 영상 + 마저 틀기)보다 넉넉히 기다린 뒤 연다
  useEffect(() => {
    if (!scene || arrived === scene) return
    // CHEESE! 는 이동 두 개를 이어 튼다(카메라 → 모니터석 → 화면 확대) — 그만큼 넉넉히
    const t = window.setTimeout(() => setArrived(scene), plan?.via ? 18000 : 12000)
    return () => window.clearTimeout(t)
  }, [scene, arrived, plan])

  // 무입력 — 진행 화면에서 45초 손이 없으면 확인 창(30초 뒤 처음으로). 생성·녹화·업로드 중에는 묻지 않는다
  useEffect(() => {
    const touch = () => { lastInput.current = Date.now() }
    window.addEventListener('pointerdown', touch)
    window.addEventListener('keydown', touch)
    return () => { window.removeEventListener('pointerdown', touch); window.removeEventListener('keydown', touch) }
  }, [])
  // 펀그라운드는 6종 공통 시간(src/components/funground/FgDialogs.tsx — 30초 조용 · 결과 80초 · 촬영 90초 → 10초 안내, 2026-12-07)
  const fgResult = fgSite && ['result', 'save'].includes(fgVideo ? fgStep : flowView.step)
  const fgCapture = fgSite && ['capture', 'shoot'].includes(fgVideo ? fgStep : flowView.step)
  const { idleSec } = useDevicePrefs()
  // 로봇판 — 결과 책은 읽는 시간이 길어 120초, 받기(QR · 인쇄)는 다음 손님에게 앞사람 QR 이 오래 남지 않게 30초(2026-12-09 검토 R1-13 · R1-14)
  const robotIdle = robotOn && screen === 'flow' ? (flowView.step === 'result' ? 120_000 : flowView.step === 'save' ? 30_000 : null) : null
  const idleMs = fgSite ? (fgCapture ? FG_IDLE_CAPTURE_MS : fgResult ? FG_IDLE_RESULT_MS : FG_IDLE_SILENT_MS) : robotIdle ?? (idleSec ? idleSec * 1000 : IDLE_MS)
  useEffect(() => {
    if (screen === 'start' || busy || idlePrompt || admin) return
    lastInput.current = Date.now()
    const timer = window.setInterval(() => {
      // 로봇판 — 안내창이 뜨면 로봇이 말로도 묻는다(2026-12-09 검토 R1-13)
      if (Date.now() - lastInput.current > idleMs) { setIdlePrompt(true); if (robotOn) onCue('idle') }
    }, 1000)
    return () => window.clearInterval(timer)
  }, [screen, busy, idlePrompt, admin, idleMs, robotOn, onCue])

  // 셋 중 고르기에서 들어왔는데 시작 화면에 두고 가면 — 묻지 않고 고르는 화면으로(다음 손님이 남이 고른 화면부터 보지 않게)
  const canLeave = Boolean(leave)
  useEffect(() => {
    if (!canLeave || screen !== 'start' || admin) return // 도움말을 열어 둔 채 가도 돌아간다
    lastInput.current = Date.now()
    const timer = window.setInterval(() => { if (Date.now() - lastInput.current > idleMs) home() }, 1000)
    return () => window.clearInterval(timer)
  }, [canLeave, screen, admin, idleMs, home])

  // 대기화면 — 첫 화면에서 손이 없으면(관리자 · 안내창이 떠 있으면 빼고)
  useEffect(() => {
    if (!standbyOn || screen !== 'start' || standby || admin || help || confirmExit) return
    lastInput.current = Date.now()
    const wait = standbyMs()
    const timer = window.setInterval(() => {
      if (Date.now() - lastInput.current > wait) setStandby(true)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [standbyOn, screen, standby, admin, help, confirmExit])
  /** 체험 중 손님이 떠나 확인 창 시간이 다 되면 — 처음으로 돌리고 바로 대기화면 */
  const idleTimeout = useCallback(() => { home(); if (standbyOn) setStandby(true) }, [home, standbyOn])
  const wakeUp = useCallback(() => { lastInput.current = Date.now(); setStandby(false); setWakes((n) => n + 1) }, [])
  // 로봇 기기 카메라 — 프로그램이 떠 있는 동안 늘 켜 두고, 첫 화면 · 대기화면에서 다가온 사람을 본다(robot-passerby.ts, 2026-12-09)
  const passer = usePasserby({ on: standbyOn && !touchStart && !admin, look: (standby || screen === 'start') && !help && !confirmExit, demo })

  const begin = (how: string) => {
    if (!demo) countBoothStat('start')
    if (!picked) noteAct('start', true, how, { program: id })
    if (passRequired) setScreen('pass')
    else setScreen('flow')
  }
  // 롯데시네마 사주 + 손금은 개인정보 동의 창부터(2026-12-30 사용자 「무조건 동의를 눌러야지 다음으로」) — 시작 단추 · 화면 누르기 모두 여기를 지난다
  const start = () => { if (program.reading?.combo) setConsent(true); else begin('시작 화면에서 시작') }

  return (
    <div className={`pg ${FONT_VARS}${program.kind === 'strip' && !later ? ' asv' : ''}`} data-program={program.id} data-kind={program.kind} data-quiet={program.quiet ? '' : undefined} data-site={fge ? 'funground' : undefined} data-fgv={fgVideo ? '' : undefined} data-video={(plan && !later && !cheese && !tone && !skin && !idolVideo) || robotOn ? '' : undefined} data-robot={robotOn ? '' : undefined} data-later={later ? '' : undefined} data-cheese={cheese ? '' : undefined} data-tone={tone ? '' : undefined} data-skin={skin ? '' : undefined} data-idol={idolVideo ? '' : undefined} data-sticker={sticker ? '' : undefined} data-scene={(cheese || tone || skin || idolVideo || (plan && program.reading?.combo)) && scene ? scene : undefined} data-arrived={(plan && scene && arrived === scene) || robotOn ? '' : undefined} data-hold={plan && hold && hold === arrived ? '' : undefined}>
      <div className="pg-stage" style={{ '--pg-scale': scale } as CSSProperties}>
        {robotOn && <RobotStage kind={ROBOT_KIND[program.id]!} step={screen === 'flow' ? flowView.step || 'start' : 'start'} mute={standby || admin} wakes={wakes} cue={cue} seen={passer.seen} />}
        {plan && scene && <VideoStage plan={plan} scene={scene} overlay={flowView.overlay} onArrive={onArrive} mute={standby || ((cheeseFg || sticker) && !fgActive)} wake={wakes} nonstop={picked || keepLotte} />}
        {fgVideo && <FgVideo mode="stage" program="dream" step={screen === 'flow' ? fgStep : 'start'} match=".pg-body :is(.pgf-split, .pg-split) > :first-child" />}
        {/* ANSAN(띠지 kind)은 축제 공식 웹사이트 디자인(AsvParts · asv.css) */}
        {program.kind === 'strip' && !later
          ? <AsvTopBar program={program} flow={screen === 'flow'} step={step} onHome={requestHome} onHelp={() => setHelp(true)} />
          : fge ? <FgeTopBar step={screen === 'start' ? 1 : screen === 'pass' ? 2 : step} onHome={requestHome} />
            : <TopBar program={program} screen={screen} step={step} onHome={requestHome} onHelp={() => setHelp(true)} />}
        <main className="pg-body"><PlainText.Provider value={Boolean(plan) || robotOn}><QuietText.Provider value={Boolean(program.quiet)}>
          {screen === 'start' && (later ? <LaterStart program={program} onStart={start} /> : cheese ? <CheeseStart program={program} onStart={start} /> : tone ? <ToneStart program={program} onStart={start} /> : skin ? <SkinStart program={program} onStart={start} /> : program.kind === 'strip' ? <AsvStart program={program} onStart={start} /> : fge ? <FgeStart program={program} art={fge} onStart={start} /> : HOUSING_SCREENS.has(program.id) ? <HousingStart program={program} onStart={start} onHelp={() => setHelp(true)} /> : <StartScreen program={program} onStart={start} plain={Boolean(plan) || robotOn} quiet={Boolean(program.quiet)} lead={idolVideo} steps={Boolean(program.reading?.combo)} event={program.reading?.combo ? <LotteAttract onStart={start} /> : undefined} sample={program.reading?.combo ? <LotteSample /> : undefined} />)}
          {screen === 'pass' && <PassScreen onBack={home} onTicket={(t) => { ticketRef.current = t; setScreen('flow') }} />}
          {screen === 'flow' && (
            cheese ? <CheeseFlow key={session} ctx={ctx} />
            : tone ? <ToneFlow key={session} ctx={ctx} place={arrived} />
            : skin ? <SkinFlow key={session} ctx={ctx} place={arrived} />
            : program.kind === 'photo' ? <PhotoFlow key={session} ctx={ctx} />
              : program.kind === 'mv' ? <MvFlow key={session} ctx={ctx} />
                : later ? <LaterFlow key={session} ctx={ctx} />
                : program.kind === 'strip' ? <StripFlow key={session} ctx={ctx} />
                  : program.kind === 'reading' ? (program.reading?.combo ? <SajuPalmFlow key={session} ctx={ctx} /> : <ReadingFlow key={session} ctx={ctx} />)
                  : program.kind === 'policy' ? <PolicyFlow key={session} ctx={ctx} />
                  : program.kind === 'family' ? <FamilyFlow key={session} ctx={ctx} />
                  : program.kind === 'tojeong' ? <TojeongFlow key={session} ctx={ctx} />
                  : <MovieFlow key={session} ctx={ctx} />
          )}
        </QuietText.Provider></PlainText.Provider></main>
        {idolVideo && (screen === 'start' || screen === 'flow') && <IdolSay program={program.id} step={screen === 'flow' ? flowView.step || 'capture' : 'start'} />}

        {confirmExit && (
          robotOn ? (
            // 로봇판 — 잘못 눌러도 결과를 잃지 않게 「계속하기」가 강조 단추(2026-12-09 검토 R1-15)
            <Modal label="처음으로 돌아갈까요?" onClose={() => setConfirmExit(false)}>
              <h3>처음으로 돌아갈까요?</h3>
              <p>{busy ? '지금 만드는 중이에요. 돌아가면 진행 중인 결과는 사라져요.' : flowView.step === 'result' || flowView.step === 'save' ? `지금 풀이는 다시 볼 수 없어요. ${program.id === 'nh-saju' ? '카드' : '감정서'}는 마지막 장의 「인쇄하기」로 받을 수 있어요.` : '지금까지 넣은 것은 지워져요.'}</p>
              <div className="pg-actions">
                <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setConfirmExit(false)}>계속하기</button>
                <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={home}>처음으로</button>
              </div>
            </Modal>
          ) : (
          <Modal label="체험을 마칠까요?" onClose={() => setConfirmExit(false)}>
            <h3>체험을 마칠까요?</h3>
            <p>{busy ? '지금 만드는 중이에요. 마치면 진행 중인 결과는 사라져요.' : '저장하지 않은 결과는 다시 볼 수 없어요.'}</p>
            <div className="pg-actions">
              {/* 스티커 셋은 「계속」이 진한 단추 — 계신가요? 창과 같은 규칙(2026-12-23 어사이드 점검 A4). 다른 프로그램은 예전 그대로 */}
              <button type="button" className={`pg-btn ${sticker ? 'pg-btn--accent' : 'pg-btn--line'} pg-btn--grow`} onClick={() => setConfirmExit(false)}>계속 체험하기</button>
              <button type="button" className={`pg-btn ${sticker ? 'pg-btn--line' : 'pg-btn--accent'} pg-btn--grow`} onClick={home}>체험 마치기</button>
            </div>
          </Modal>
          )
        )}
        {/* 펀그라운드는 다른 4종(전용 화면 · 노트북판)과 같은 안내창 — 같은 크기 두 단추(2026-12-08 UX 점검 #17) */}
        {idlePrompt && fgSite && createPortal(<FgIdleDialog fixed scale={fgScale} onStay={() => { lastInput.current = Date.now(); setIdlePrompt(false) }} onHome={home} />, document.body)}
        {idlePrompt && !fgSite && <IdlePrompt seconds={robotOn ? 20 : IDLE_PROMPT_S} word={sticker ? '체험' : '이용'} onStay={() => { lastInput.current = Date.now(); setIdlePrompt(false) }} onHome={home} onTimeout={idleTimeout} />}
        {standby && <RobotStandby program={program} kind={ROBOT_KIND[program.id]} seen={passer.seen} onWake={wakeUp} onLeave={touchStart ? start : undefined} />}
        {passerbyParam() === 'debug' && createPortal(<p className="rb-passer-debug">{passer.status}</p>, document.body)}
        {consent && screen === 'start' && (
          <CineConsent
            onClose={() => setConsent(false)}
            onAgree={(by) => { setConsent(false); begin(by === 'guardian' ? '보호자가 동의하고 시작(만 14세 미만)' : '동의하고 시작(만 14세 이상)') }}
          />
        )}
        {help && (
          <Modal label="도움말" onClose={() => setHelp(false)}>
            <h3>도움말</h3>
            {robotOn ? (
              // 로봇판 — 프로그램마다 쓰는 법(2026-12-09 검토 R1-16)
              <ul className="pg-help">
                {(ROBOT_HELP[program.id] ?? []).map(([Icon, text]) => <li key={text}><Icon size={22} />{text}</li>)}
                <li><CircleHelp size={22} />문제가 계속되면 부스 운영 스태프에게 말씀해 주세요.</li>
              </ul>
            ) : (
            <ul className="pg-help">
              {/* 롯데시네마 사주 + 손금 — 손바닥부터 · 자동 촬영(2026-12-26 어사이드 검토 E1). 휴대폰 사진은 카메라가 안 될 때만 나오니 줄을 뺀다 */}
              <li><Camera size={22} />{program.reading?.combo
                ? '손바닥, 얼굴 순서로 화면 앞에 서면 자동으로 찍혀요.'
                : sticker && autoShot && program.capture.shots === 1
                ? `화면을 똑바로 보면 자동으로 찍혀요(촬영하기 단추를 눌러도 돼요).${tone || skin ? ' 한 명씩 찍을 때 가장 정확해요.' : ''}`
                : '화면의 가이드 안에 얼굴이 들어오게 서 주세요. 타이머가 끝나면 찍혀요.'}</li>
              {!program.reading?.combo && <li><ImageIcon size={22} />카메라가 안 되면 휴대폰 사진으로도 할 수 있어요.</li>}
              <li><Sparkles size={22} />{program.kind === 'studio' ? '네 컷을 이어서 찍어요(컷마다 카운트다운). 다 찍으면 프레임을 고르고 4×6 사진으로 뽑아요.' : tone ? '안경 · 모자를 벗고 얼굴 앞에서 빛이 오게 서면 색을 더 정확히 재요. 진단은 보통 10~20초 걸려요.' : skin ? '앞머리를 넘기고 화장을 지운 맨 얼굴이면 더 정확해요. 분석은 보통 10~20초 걸리고, 의학적 진단이 아니에요.' : program.kind === 'strip' ? '미래 사진 세 장은 보통 30~40초 걸려요. 4명까지 함께 찍을 수 있고, 아기는 안고 찍어도 돼요.' : program.kind === 'photo' ? 'AI 사진은 보통 20~40초 걸려요. 실패해도 찍은 사진과 옵션은 그대로예요.' : program.kind === 'policy' ? '내 집 사진은 보통 20~40초 걸려요. 사진을 못 만들면 찍은 사진으로 처방전을 만들어 드려요.' : program.kind === 'tojeong' ? '명당 우리 집 사진은 보통 20~40초 걸려요. 사진을 못 만들면 찍은 사진으로 토정비결을 만들어 드려요.' : program.kind === 'family' ? '10년 뒤 가족사진은 보통 30~40초 걸려요. 4명까지 함께 찍을 수 있고, 아기는 안고 찍어도 돼요.' : program.kind === 'reading' ? (program.reading?.combo ? '결과를 보고 「사진 받기」를 누르면 1분쯤 뒤 필름 사진 두 줄이 나와요.' : program.id === 'nh-face' ? '초상과 새해 이야기는 보통 10~20초면 나와요. 초상을 못 그리면 찍은 사진을 옛 사진 빛깔로 넣어 드려요.' : '새해 이야기는 보통 5~10초면 나와요. 사진은 그대로 새해 카드에 들어가요(AI가 그림을 새로 그리지 않아요).') : '영상은 길이만큼 시간이 걸려요. 완성되면 QR로 휴대폰에 받아요.'}</li>
              <li><CircleHelp size={22} />{program.kind === 'strip' || program.kind === 'reading' || program.kind === 'policy' || program.kind === 'tojeong' || program.kind === 'family' ? '문제가 계속되면 부스 운영 스태프에게 말씀해 주세요.' : '문제가 계속되면 매장 직원에게 말씀해 주세요.'}</li>
            </ul>
            )}
            <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={() => setHelp(false)}>닫기</button>
          </Modal>
        )}
      </div>
      {/* STORE ADMIN — 매장 화면과 같은 창(BoothAdminDialog). 화면 기준 창이라 확대되는 무대(pg-stage) 밖에 둔다 */}
      {admin && (
        <BoothAdminDialog
          screen={screenSettings}
          onClose={() => setAdmin(false)}
        />
      )}
      {demo && <BoothWatermark />}
    </div>
  )
}

function TopBar({ program, screen, step, onHome, onHelp }: { program: ProgramDef; screen: Screen; step: 1 | 2 | 3; onHome: () => void; onHelp: () => void }) {
  return (
    <header className="pg-top">
      <button type="button" className="pg-icon-btn" onClick={onHome} aria-label="처음으로"><Home size={24} /><span>처음으로</span></button>
      <div className="pg-top-mid">
        <Wordmark program={program} size="sm" />
        <span className="pg-top-name">{program.name}</span>
      </div>
      {screen === 'flow' && (
        <ol className="pg-dots" aria-label={`${step} / 3 단계`}>
          {program.steps.map((label, i) => (
            <li key={label} data-state={i + 1 < step ? 'done' : i + 1 === step ? 'active' : 'todo'}><i>{i + 1}</i><span>{label}</span></li>
          ))}
        </ol>
      )}
      <button type="button" className="pg-icon-btn" onClick={onHelp} aria-label="도움말"><CircleHelp size={24} /><span>도움말</span></button>
    </header>
  )
}

/** plain — 영상판: 이름 · 워드마크 · 제목 · 시작 버튼만(소개 문장 · 단계 · 안내 없음, 2026-11-18 사용자 지시).
 *  quiet — HOME FIT!: 작은 설명 글(머리말 · 소개 문장 · 안내)만 빼고 단계는 둔다(책 표지 없음, 2026-12-02 사용자 지시) */
function StartScreen({ program, onStart, plain = false, quiet = false, lead = false, steps = false, event, sample }: { program: ProgramDef; onStart: () => void; plain?: boolean; quiet?: boolean; lead?: boolean; /** 영상판이어도 단계 세 칸(롯데시네마 사주 + 손금 — 2026-12-26 어사이드 검토 C2 「무엇을 하는 곳인지 3초 안에」) */ steps?: boolean; /** 행사 자리(롯데시네마 사주 + 손금 — LotteAttract: 화면 어디를 눌러도 시작) */ event?: ReactNode; /** 단계 세 칸 대신 받을 것 견본(롯데시네마 — 엽서 견본 · 시간, 2026-12-26 어사이드 2차 C1) */ sample?: ReactNode }) {
  return (
    <div className={`pg-split pg-start${event ? ' pg-start--event' : ''}`}>
      {event}
      <div className="pg-visual">
        <figure className="pg-intro">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={program.intro} alt={`${program.name} 예시`} />
          <figcaption>예시 이미지</figcaption>
        </figure>
        <p className="pg-script" aria-hidden="true">{program.script}</p>
      </div>
      <div className="pg-panel">
        {!plain && !quiet && <p className="pg-kicker">{program.name}</p>}
        <Wordmark program={program} size="xl" />
        <h1 className="pg-headline">{program.headline.split('\n').map((l, i) => <span key={i}>{l}</span>)}</h1>
        {/* IDOL! 영상판 — 영상판이어도 소개 한 줄은 둔다(2026-12-23 어사이드 점검 B8 — 「뭘 하는 곳인지」) */}
        {plain && lead && <p className="pg-lead">{program.lead}</p>}
        {sample}
        {plain && steps && !sample && <ol className="pg-flow-steps">{program.steps.map((s, i) => <li key={s}><i>{i + 1}</i><span>{s}</span></li>)}</ol>}
        {!plain && <>
          {!quiet && <p className="pg-lead">{program.lead}</p>}
          {!sample && <ol className="pg-flow-steps">
            {program.steps.map((s, i) => <li key={s}><i>{i + 1}</i><span>{s}</span></li>)}
          </ol>}
          {program.creative && !quiet && <p className="pg-creative">{program.creative}</p>}
        </>}
        <button type="button" className="pg-btn pg-btn--accent pg-btn--hero" onClick={onStart}>{program.startCta}<span aria-hidden="true">→</span></button>
      </div>
      {plain && <BookCover />}
    </div>
  )
}

/** 이용권 번호 6자리 — 매장 이용권 정책이 '입력해야 촬영'일 때. 확인되면 생성 표를 받는다 */
function PassScreen({ onBack, onTicket }: { onBack: () => void; onTicket: (ticket: string) => void }) {
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [checking, setChecking] = useState(false)
  // 연달아 빨리 눌러도 빠지지 않게 지금 값을 ref 로
  const codeRef = useRef('')
  const press = async (key: string) => {
    if (checking) return
    const next = key === 'back' ? codeRef.current.slice(0, -1) : (codeRef.current + key).slice(0, 6)
    codeRef.current = next
    setCode(next); setError(null)
    if (next.length !== 6) return
    setChecking(true)
    try {
      const res = await fetch('/api/photobooth/pass', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: next }) })
      const data = await res.json().catch(() => ({}))
      if (!res.ok || typeof data.idolTicket !== 'string') throw new Error(data.error || '이용권을 확인하지 못했어요.')
      onTicket(data.idolTicket)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '이용권을 확인하지 못했어요.')
      setCode(''); codeRef.current = ''
    } finally {
      setChecking(false)
    }
  }
  return (
    <div className="pg-split pg-pass">
      <div className="pg-visual pg-pass-visual"><Lock size={96} aria-hidden="true" /><p>카운터에서 받은 이용권 번호를 입력해 주세요</p></div>
      <div className="pg-panel">
        <header className="pg-head"><h2><span>이용권 번호 6자리</span></h2><p>번호를 넣으면 바로 시작해요</p></header>
        <div className="pg-pin" aria-label={`${code.length}자리 입력됨`}>{Array.from({ length: 6 }, (_, i) => <i key={i} data-filled={i < code.length || undefined} />)}</div>
        {error && <p className="pg-error-text" role="alert">{error}</p>}
        <div className="pg-keypad">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0'].map((k) => (
            <button key={k} type="button" onClick={() => void press(k)} disabled={checking} aria-label={k === 'back' ? '지우기' : k}>{k === 'back' ? '←' : k}</button>
          ))}
          <button type="button" onClick={onBack} aria-label="처음으로"><X size={24} /></button>
        </div>
        {checking && <p className="pg-muted"><Loader2 className="pg-spin" size={16} />확인 중…</p>}
      </div>
    </div>
  )
}

function IdlePrompt({ onStay, onHome, onTimeout, seconds, word = '이용' }: { onStay: () => void; onHome: () => void; /** 시간이 다 됐을 때(없으면 onHome) */ onTimeout?: () => void; seconds: number; /** 「계속 ○○하기」 — 스티커 셋은 「체험」(처음으로 확인 창과 같은 말) */ word?: '이용' | '체험' }) {
  const [left, setLeft] = useState(seconds)
  useEffect(() => {
    const started = Date.now()
    const timer = window.setInterval(() => {
      const next = seconds - Math.floor((Date.now() - started) / 1000)
      setLeft(next)
      if (next <= 0) { window.clearInterval(timer); (onTimeout ?? onHome)() }
    }, 250)
    return () => window.clearInterval(timer)
  }, [onHome, onTimeout, seconds])
  return (
    <Modal label={`계속 ${word}하고 계신가요?`}>
      <h3>계속 {word}하고 계신가요?</h3>
      <div className="pg-idle-ring" style={{ '--left': left / seconds } as CSSProperties}><b>{Math.max(0, left)}</b></div>
      <p>{Math.max(0, left)}초 뒤 처음 화면으로 돌아가요.</p>
      <div className="pg-stack">
        <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={onStay}>계속 {word}하기</button>
        <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={onHome}>처음으로</button>
      </div>
    </Modal>
  )
}

