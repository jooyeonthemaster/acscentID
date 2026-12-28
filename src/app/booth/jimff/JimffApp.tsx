'use client'

// 제천국제음악영화제(JIMFF) 겨울 홍보부스 「JIMFFLEX」 포토부스(2026-12-12 초안, 행사 2026-12-23 ~ 2027-01-30 · 제천 빈 상가).
// 빨간 벨벳 백월 앞 30cm 무대에 손님이 서고, 3m 앞 빈티지 나무 카메라 외관 안의 Canon 200D(세로)가 찍는다.
// 이 화면은 무대 쪽 43″ 가로 모니터(1920×1080)에 뜬다 — 손님은 화면을 만지지 않고, 무선 리모컨 버튼 하나로 움직인다.
//   1 대기 — 세로 라이브뷰 · 「리모컨을 누르면 촬영이 시작됩니다」
//   2 촬영 — 카운트다운 · n / 컷 수 · 점 · 다음 포즈 · 남은 시간 빨간 줄 · 셔터 순간 하얀 번쩍임. 누르면 일시정지 / 계속
//   3 결과 — 4×6 인화본 미리보기 · 「TICKET BOX에서 받아 가세요」 · 폰 저장 QR. 인화는 저절로 보내고 정한 시간 뒤(또는 누르면) 대기로
//   4 운영자 — 터치 화면 오른쪽 끝 2초(앱이면 그동안 터치 모니터로 옴) · F2 · 관리자 창의 칸. 상태 · 오늘 촬영 · 인화 남음 · 다시 찍기 · 인화 · 대기 화면 · 설정
// 두 화면판(2026-12-18 사용자 지시): 입구의 터치 화면(JimffTouch.tsx, 주소 &screen=touch)에서 레드카펫 · 사주 · 관상 중 하나를 고르고, 무대에 올라와
//   리모컨을 누르면 고른 것이 시작된다. 이 화면은 큰 TV — 찍히는 모습 · 과정 · 결과만. 두 창은 src/lib/booth/jimff/link.ts 로 잇고, 예약은 이 화면이 들고 있다.
//   터치 화면이 없으면(한 화면) 예전처럼 리모컨을 누르면 바로 레드카펫. 사주 · 관상은 한 컷을 크게 찍어 이 컴퓨터 안에서 푼다(jimff-reading.ts).
// 디자인: B2B 화면초안(PJ-2612-16 …/포토부스_프로그램_화면초안_1212). 거의 검정 바탕 · 흰 글씨 · 깊은 빨강 하나 · 1px 선 · Pretendard 한 가지.
// 리모컨 입력은 src/lib/booth/jimff/remote.ts 한 곳, 설정은 src/lib/booth/jimff/settings.ts(이 기기), 인화본은 ./jimff-print.ts.
// 2026-12-18 저녁(사용자 현장 시험 뒤): 대기 · 촬영 화면은 카메라가 화면 높이를 꽉 채운다(세로 카메라면 가운데 세로 판 + 양옆에 흐린 같은 화면,
//   가로 카메라면 거의 화면 전체 — 설정 orientation). 안내는 양옆 칸(가로면 모서리 상자). 리모컨 누르기는 몸짓 그림(Cues.tsx), 안내 목소리 · 삑 소리(jimff-sound.ts).
//   찍기 흐름 단순화: 촬영 중 리모컨 = 아무 일 없음(예전엔 일시정지), 찍은 사진 확인 화면은 기본 끔(settings reviewSec 0), 결과 연출 7초.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useBoothAdminRequest } from '@/lib/booth/admin-bus'
import { requestDemoTicket } from '@/lib/booth/demo'
import { requestFreeIdolTicket } from '@/lib/booth/pass-policy'
import { fallbackAward, seasonOn, SEASONS, type JimffAiModel, type JimffAward, type JimffSeason } from '@/lib/booth/jimff/awards'
import { useOps } from './use-ops'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { deskAdd, deskMakingUrl, deskReserve } from '@/lib/booth/jimff/desk'
import type { JimffTimes } from '@/lib/booth/jimff/times'
import { countBoothStat, setStatsMode } from '@/lib/booth/stats'
import { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { addTodayShot, effectiveFrame, FRAME_LABELS, JIMFF_MODE, patchJimffSettings, poseAt, readJimffSettings, useJimffSettings, useTodayShots, writeJimffSettings, type JimffSettings } from '@/lib/booth/jimff/settings'
import { learnRemoteKey, useRemoteInput } from '@/lib/booth/jimff/remote'
import { acceptTicket, BEAT_MS, LOST_MS, newerStage, newTicketId, openJimffLink, PROGRAM_INFO, RESERVE_IDLE_MS, ticketPeople, type JimffLink, type JimffProgram, type JimffTicket, type StageId, type StagePhase } from '@/lib/booth/jimff/link'
import { preloadFaceScan, warmFaceScan } from '../programs/face-scan'
import { logProgramShot, makeScreenQr, markProgramShot, savePart, savePhoto } from '../programs/save'
import { makeStripQr } from '../programs/strip-print'
import { BoothAdminDialog } from '../BoothAdminDialog'
import { loadJimffFonts, photoSlot, renderJimffPrint, type JimffQrPair } from './jimff-print'
import { readGuestFaces, readGuestSaju } from './jimff-guests'
import { renderFacePhone, renderSajuPhone } from './jimff-phone'
import { useStageCamera, type StageCamera } from './use-stage-camera'
import { FlapBoard, FlapTile, LOGO_ROWS, RedFilm } from './Flap'
import { bgTurn, heldMs, holdBackground, keepFaces, preloadFaceKeep, readShotFaces, warmFaceKeep } from './jimff-face'
import { JimffPanel, type JimffJob } from './JimffOperator'
import { JimffAppAdmin } from './JimffAppAdmin'
import { cropFace, makeFaceReading, makeReadingPortrait, makeSajuReading, readFace, type FaceRead, type PillarCell, type ReadingPortrait, type ReadingResult } from './jimff-reading'
import type { ChartGeometry } from '../programs/face-chart'
import { RemoteCue } from './Cues'
import { hush, poseVoice, say, sayAfter, sayLeaveNumber, saySeq, sfx, speaking, wakeJimffSound } from './jimff-sound'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import './jimff.css'
import './jimff-touch.css'

/** 데스크 원격으로 바꿀 수 있는 설정 — 나머지(운영자 번호 · 리모컨 키 · 카메라 방향)는 부스에서만 */

const BASE_W = 1920
const BASE_H = 1080
/** 큰 전광판 한 칸 높이(4칸 × 2줄이 오른쪽 칸 1064px 에 꽉 찬다) */
const BOARD_TILE = 260
/** 폰 저장 주소를 이만큼 못 받으면 QR 없이 인화한다 */
/** 폰 저장 주소 — 한 번에 이만큼 기다리고, 못 받으면 한 번 더(5차 점검 G-13: 12초에 끊겨 QR 없는 인화본이 나갔는데 서버엔 늦게 저장됐다) */
const UPLOAD_WAIT_MS = 20_000
/** 합성이 끝난 뒤 사주 · 관상 먼저 올리기를 더 기다리는 시간 — 넘으면 사진과 결과지를 따로 올린다 */
const EARLY_WAIT_MS = 30_000
/** 결과지 그리기를 더 기다리는 시간 — 넘으면 결과지 없이(사진 받기 QR) */
const SHEETS_WAIT_MS = 20_000
/** 결과 연출 — 다 만든 컷들이 오른쪽에서 왼쪽으로 갤러리처럼 지나간 뒤(jimff.css jc-pan 과 같은 길이) 인화본 · QR 이 떠오른다 */
const REVEAL_MS = 7_000
/** 갤러리에 띄울 컷 크기(화면 높이 820px 칸) */
const REVEAL_W = 720

/** leave: AI 레드카펫을 다 찍었다 — 「무대에서 내려와 TICKET BOX 에서 받으세요」를 잠깐 보이고 대기로(합성은 뒤에서, 4차 점검 G-1) */
type Phase = 'idle' | 'shoot' | 'review' | 'result' | 'leave'

/**
 * 찍은 사진 확인(2026-12-13 사용자 지시) — 가만히 있으면 넘어가고, 리모컨을 누르면 다시 찍는다.
 * 「넘어가려고」 누른 손님이 사진을 잃지 않게 두 번에 나눈다: 첫 번째 누름은 묻기만 하고(asking), 한 번 더 눌러야 다시 찍는다.
 */
interface Review { src: string; span: number; endsAt: number; opensAt: number; asking: boolean }
/** 확인 화면이 뜬 직후의 누름은 받지 않는다 — 마지막 셔터에 맞춰 누른 손이 다시 찍기로 이어지지 않게 */
const REVIEW_GUARD_MS = 1500
/** 「컷마다 리모컨」 — 기다리기 시작하고 이만큼은 누름을 안 받는다(시작 누름이 한 번 더 들어가는 것 막기) */
/** 셔터 몇 ms 전부터 뒤 작업(앞 팀 얼굴 검사)을 멈추나 — 초읽기 숫자 · 셔터가 밀리지 않게 */
const HOLD_BEFORE_MS = 3500
const PRESS_GUARD_MS = 900
/** 「컷마다 리모컨」 — 안 누르면 이때 「준비되면 리모컨을」 다시, 마지막 때는 저절로 센다(무대가 멈춰 있지 않게) */
const PRESS_NUDGE_MS = [15_000, 30_000]
const PRESS_AUTO_MS = 45_000
/** 「다시 찍을까요?」를 묻는 시간 — 지나면 이 사진으로 넘어간다 */
const RETAKE_ASK_MS = 6000

interface Shoot {
  /** 지금 세는 컷(0부터) */
  index: number
  /** 이 카운트다운의 전체 길이(ms) */
  span: number
  /** 셔터 시각(performance.now) — 멈춰 있으면 의미 없음 */
  endsAt: number
  /** 멈춘 동안 남은 시간(ms) — null 이면 도는 중 */
  paused: number | null
  /** 셔터를 누르고 사진을 받는 중 */
  capturing: boolean
  /** 셔터 「컷마다 리모컨」 — 손님 누름을 기다리기 시작한 때(performance.now). 있으면 숫자를 세지 않는다 */
  waiting?: number
  /** 사주 · 관상 — 받은 사진에서 얼굴을 찾는 중 */
  checking?: boolean
}

function useStageScale() {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return scale
}

/** 화면을 다시 그리게 하는 시계(100ms) — on 일 때만 */
function useTicker(on: boolean) {
  const [now, setNow] = useState(() => (typeof performance === 'undefined' ? 0 : performance.now()))
  useEffect(() => {
    if (!on) return
    let raf = 0
    let last = 0
    const loop = (t: number) => {
      if (t - last >= 100) { last = t; setNow(t) }
      raf = window.requestAnimationFrame(loop)
    }
    raf = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(raf)
  }, [on])
  return now
}

const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('시간 초과')), ms))])

/** 무대에서 찍느라 멈춘 시간은 빼고 ms 가 지나면 실패 — 내려보낸 팀의 뒤 작업(얼굴 확인)이 끝나지 않고 멈춰 팀이 사라지던 것(2026-12-25 20:11)을 막는다 */
function withActiveTimeout<T>(p: Promise<T>, ms: number, why: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t0 = performance.now(), h0 = heldMs()
    let over = false
    const tick = window.setInterval(() => {
      if (performance.now() - t0 - (heldMs() - h0) < ms) return
      over = true; window.clearInterval(tick); reject(new Error(why))
    }, 500)
    p.then((v) => { window.clearInterval(tick); if (!over) resolve(v) }, (e) => { window.clearInterval(tick); if (!over) reject(e) })
  })
}

/**
 * AI 레드카펫 사진 — 서버가 네 컷을 동시에 만들어 끝나는 대로 흘려보낸다(stream). 한 번 요청의 상한 — 넘으면 받은 컷만 쓰고 나머지는 다시 만들기 · 원본.
 * 2026-12-25 이틀 375건: 서버 안 중앙 13초 · 최장 38초. 예전 110초는 응답을 못 받는 경우(연결 막힘)만 길게 기다렸다
 */
const AI_WAIT_MS = 100_000
/** 서버가 받았다는 첫 줄({t:'start'})을 이 안에 못 받으면 — 요청이 브라우저 대기열 · 망에 막혔다. 끊고 저장된 결과를 찾거나 다시 보낸다 */
const AI_START_MS = 20_000
/** 받다 끊기면 저장된 결과를 이 간격으로 다시 받아 본다(다시 만들지 않는다) */
const AI_POLL_MS = 2_500
/** 끊긴 뒤 서버가 요청을 받은 흔적(저장된 결과)이 이만큼 없으면 — 서버에 닿지 않은 것. 시간이 남으면 다시 보낸다 */
const AI_LOST_MS = 15_000
/** 한 컷 확인(그림 풀기 → 얼굴 확인) 상한 — 무대 촬영으로 멈춘 시간은 빼고. 넘으면 그 컷은 실패(현장 느린 길 99% 약 60초 → 가운데 길 뒤로는 몇 초) */
const CUT_CHECK_MS = 45_000
/** 다시 만들기까지 합친 한 팀의 AI 상한 — 넘으면 원본으로(4차 점검 A-4: 최악 6분이던 것). 다시 만들기는 이만큼 남았을 때만 */
const AI_TOTAL_MS = 150_000
const AI_RETRY_MIN_MS = 45_000
/** 만드는 화면의 막대가 이만큼에 가득 찬다(그 뒤로는 끝에서 기다린다) */
const AI_EXPECT_MS: Record<JimffAiModel, number> = { best: 80_000, mid: 55_000, fast: 20_000 }
const AI_WAIT_NOTE: Record<JimffAiModel, string> = { best: '1분쯤 걸려요', mid: '1분 안에 끝나요', fast: '잠깐이면 돼요' }
/** 서버로 보내는 컷 크기 · JPEG 품질 — 세로 2:3, 한 장 1.5MB 안(품질 시험: design-review/jimff-two-review/speed-1225) */
const AI_SEND_W = 1024
const AI_SEND_Q = 0.88

type Award = { title: string; review: string; band: string; ai: boolean }

/**
 * 빈 컷 막기 — 12/25 20:04 1명 팀 인화본이 사진 없이 빨간 틀만 나왔다(찍고 10초 뒤 올린 첫 컷은 멀쩡, 110초 뒤엔 빈 캔버스 —
 * GPU 캔버스가 지워진 것으로 본다). 다 찍으면 컷마다 JPEG 사본을 떠 두고, 인화본 그리기 전에 비었으면 사본으로 되살린다
 */
function backupShots(shots: HTMLCanvasElement[]): Promise<(Blob | null)[]> {
  return Promise.all(shots.map((c) => new Promise<Blob | null>((ok) => { try { c.toBlob((b) => ok(b), 'image/jpeg', 0.92) } catch { ok(null) } })))
}
/** 9×9 점을 작게 뽑아 모두 투명(또는 크기 0)이면 빈 컷 */
function isBlank(c: HTMLCanvasElement): boolean {
  if (!c.width || !c.height) return true
  try {
    const t = document.createElement('canvas'); t.width = t.height = 9
    const ctx = t.getContext('2d', { willReadFrequently: true })
    if (!ctx) return false
    ctx.drawImage(c, 0, 0, 9, 9)
    const d = ctx.getImageData(0, 0, 9, 9).data
    t.width = t.height = 0
    for (let i = 3; i < d.length; i += 4) if (d[i] !== 0) return false
    return true
  } catch { return false }
}
async function fromBlob(b: Blob): Promise<HTMLCanvasElement> {
  const bmp = await createImageBitmap(b)
  const c = document.createElement('canvas'); c.width = bmp.width; c.height = bmp.height
  c.getContext('2d')?.drawImage(bmp, 0, 0); bmp.close()
  return c
}
/** 빈 컷을 사본으로 바꾼다 — AI 컷이 비었으면 그 자리 찍은 컷(사본)으로. 되살린 수를 돌려준다 */
async function unblank(pics: HTMLCanvasElement[], backups: Promise<(Blob | null)[]>): Promise<{ pics: HTMLCanvasElement[]; fixed: number; lost: number }> {
  const bad = pics.map((p, i) => (isBlank(p) ? i : -1)).filter((i) => i >= 0)
  if (!bad.length) return { pics, fixed: 0, lost: 0 }
  const saved = await withTimeout(backups, 5_000).catch(() => [] as (Blob | null)[])
  const out = pics.slice()
  let fixed = 0
  for (const i of bad) {
    const b = saved[i]
    if (!b) continue
    try { out[i] = await fromBlob(b); fixed++ } catch (cause) { console.error('[jimff] 빈 컷 되살리기 실패', cause) }
  }
  return { pics: out, fixed, lost: bad.length - fixed }
}

function shrink(shot: HTMLCanvasElement, width: number, quality = 0.88): string {
  if (shot.width <= width) return shot.toDataURL('image/jpeg', quality)
  const c = document.createElement('canvas')
  c.width = width; c.height = Math.round(shot.height * (width / shot.width))
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('캔버스를 만들지 못했어요(메모리)')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(shot, 0, 0, c.width, c.height)
  const out = c.toDataURL('image/jpeg', quality)
  c.width = c.height = 0
  return out
}

/**
 * 받은 AI 그림이 찍은 컷보다 작으면 찍은 컷 크기로 키운다 — 서버는 여러 컷이면 긴 변 1200 으로 보내(응답 0.9MB, generate.ts sendEdge)
 * 얼굴 확인 기준(크기 · 배율)은 찍은 컷 크기(1200×1800)에서 맞춘 것이라 같은 크기에서 본다. 얼굴은 원본에서 덮어 선명하다
 */
function fitShot(pic: HTMLCanvasElement, shot: HTMLCanvasElement): HTMLCanvasElement {
  if (pic.width >= shot.width) return pic
  const k = shot.width / pic.width
  const c = document.createElement('canvas')
  c.width = shot.width; c.height = Math.round(pic.height * k)
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('캔버스를 만들지 못했어요(메모리)')
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pic, 0, 0, c.width, c.height)
  pic.width = pic.height = 0
  return c
}

function toCanvas(src: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    // onload 안에서 오류가 나면(캔버스를 못 만듦 등) 이 약속이 끝나지 않아 팀이 통째로 멈췄다 — 실패로 돌린다(2026-12-25 점검)
    img.onload = () => {
      try {
        const c = document.createElement('canvas')
        c.width = img.naturalWidth; c.height = img.naturalHeight
        const ctx = c.getContext('2d')
        if (!ctx) throw new Error('캔버스를 만들지 못했어요(메모리)')
        ctx.drawImage(img, 0, 0)
        resolve(c)
      } catch (cause) { reject(cause instanceof Error ? cause : new Error(String(cause))) }
    }
    img.onerror = () => reject(new Error('AI 사진을 열지 못했어요.'))
    img.src = src
  })
}

/** 사주 · 관상을 푸는 화면이 떠 있는 시간 — 계산은 3~4초라 과정을 보여 줄 만큼은 기다린다 */
const READING_MS = 7_500
/** AI 초상을 그릴 때 — 보통 15~25초, 이보다 늦으면 찍은 사진으로 */
const READING_AI_MS = 22_000
const PORTRAIT_WAIT_MS = 45_000
/** 결과가 뜬 뒤 이만큼은 리모컨으로 닫지 않는다 — 먼저 올라온 다음 팀이 눌러 앞 팀이 QR · 사진 번호를 놓치지 않게(1차 점검 G-1) */
const RESULT_GUARD_MS = 15_000
/** 「내려와 주세요」 화면 시간 · 다음 팀 리모컨을 받기 전 멈춤 */
/** 「촬영 끝 · 내려와 주세요」 — 사진 번호를 외울 만큼(5차 점검 G-9) */
const LEAVE_MS = 12_000
/** 내려가기 화면에서 이만큼은 다음 팀 리모컨도 받지 않는다(앞 팀이 안내를 끝까지 듣게, 5차 점검 G-10) */
const LEAVE_GUARD_MS = 4_500
/** 「내려와 주세요 · 어디서 받는지」 목소리 길이(7.2~7.4초) + 여유 — 터치 화면이 다음 팀 안내를 이 뒤로 */
const LEAVE_VOICE_MS = 7_600
/** 「촬영 끝! 티켓 박스로 가서 ○ 번으로 사진을 찾아가 주세요」(최대 약 4.3초) + 번호 기다림 + 여유 */
const LEAVE_NUMBER_VOICE_MS = 6_000
/** 터치 화면에서 연 운영자 화면 — 이만큼 손대지 않으면 닫고 두 창을 제자리로(점검 S-1) */
const OPERATOR_TOUCH_IDLE_MS = 60_000
/** 무대 위 키 안내 — 손님 손에는 리모컨뿐이다(키 이름은 운영자 화면에만, 점검 G-3) */
const STAGE_KEY = '리모컨'
/** 예약을 이 창 세션에 적어 둔다 — 무대 창을 새로 불러와도 예약이 남게(점검 C-8) */
const NEXT_KEY = 'jimff-stage-next'

/** 만드는 중 막대 — 예상 시간까지 90%, 그 뒤로는 천천히 99% 쪽으로(꽉 찬 채 멈춰 고장처럼 보이지 않게, 점검 G-5) */
function makingProgress(elapsed: number, expect: number): number {
  if (elapsed <= expect) return 0.9 * (elapsed / expect)
  return 0.9 + 0.09 * (1 - Math.exp(-(elapsed - expect) / expect))
}
/** 사주 · 관상은 한 컷 · 한 장 — 레드카펫 설정에서 이것만 바꿔 같은 흐름을 탄다 */
const readingRun = (s: JimffSettings): JimffSettings => ({ ...s, cuts: 1, ai: false, copies: s.readingCopies, resultSec: s.readingSec })
const READING_POSE: Record<'saju' | 'face', string> = { saju: '정면', face: '무표정' }

/** 폰에서 열 주소의 앞부분 — 행사 전용 주소(2026-12-21 사용자 「QR 찍으면 acscent 주소로 연결되는데 jimfflex.vercel.app 으로」).
 *  그 주소는 ~/Developer/jimfflex 의 Vercel 프로젝트가 우리 사이트로 넘긴다. 전용 앱은 화면을 이 컴퓨터(127.0.0.1)에서 열기도 해 늘 이 주소로. 개발(localhost)만 그대로 */
const PUBLIC_ORIGIN = 'https://jimfflex.vercel.app'
const phoneOrigin = () => (window.location.hostname === 'localhost' ? window.location.origin : PUBLIC_ORIGIN)

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

/** missing: 상한까지 받지 못한 컷 번호(요청 안 차례) */
type Dressed = { images?: (string | null)[]; award?: JimffAward; awardAi?: boolean; error?: string; missing?: number[] }

/** 서버가 「만들 수 없다」고 답한 것(표 · 키 · 형식) — 다시 받아 봐도 같다 */
class AiRefused extends Error {}

/**
 * AI 사진 요청 한 번(표 하나) — 서버가 컷마다 끝나는 대로 보내면 onCut(k, 그림 | null)을 바로 부른다(먼저 온 컷부터 얼굴 확인).
 * 받다 끊기면(망 · 연결 칸 막힘) 서버가 저장해 둔 결과를 요청 번호(rid)로 다시 받는다 — 다시 만들지 않아 비용 · 시간이 들지 않는다(2026-12-25 20:04: 서버는 14초에 끝냈는데 부스가 110초 동안 못 받아 원본 인화).
 * 상한(limit)이 지나면 받은 컷만 돌려준다(못 받은 컷은 null). 한 컷도 못 받았으면 이유를 던진다
 */
async function requestDress(shots: HTMLCanvasElement[], season: JimffSeason, model: JimffAiModel, demo: boolean, opt: { faces?: (string | null)[]; limit?: number; people?: number; onCut?: (k: number, image: string | null) => void } = {}): Promise<Dressed> {
  const limit = opt.limit ?? AI_WAIT_MS
  /** 가로 카메라 컷(설정 orientation 'landscape') — 서버가 가로 그림으로 만든다 */
  const wide = shots[0] ? shots[0].width > shots[0].height : false
  const ticket = demo ? await requestDemoTicket() : await requestFreeIdolTicket()
  if (!ticket) throw new AiRefused('AI 표를 받지 못했어요(데모 상한 · 이용권 모드).')
  const t0 = performance.now()
  const rid = crypto.randomUUID()
  const images: (string | null | undefined)[] = shots.map(() => undefined)
  const got = (k: number, image: string | null) => {
    if (k < 0 || k >= images.length || images[k] !== undefined) return
    images[k] = image
    try { opt.onCut?.(k, image) } catch (cause) { console.warn('[jimff] 컷 받기 처리 실패:', cause) }
  }
  const all = () => images.map((x) => x ?? null)
  const forget = () => { void fetch(`/api/photobooth/jimff?rid=${rid}`, { method: 'DELETE', keepalive: true }).catch(() => undefined) }
  const ctrl = new AbortController()
  let started = false
  let cut = null as 'start' | 'limit' | null
  const startTimer = window.setTimeout(() => { if (!started) { cut = 'start'; ctrl.abort() } }, Math.min(AI_START_MS, limit))
  const endTimer = window.setTimeout(() => { cut ??= 'limit'; ctrl.abort() }, limit)
  let finished: Dressed | null = null
  let broke = ''
  try {
    const res = await fetch('/api/photobooth/jimff', {
      method: 'POST', cache: 'no-store', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, season, model, wide, rid, stream: true, people: opt.people || undefined, faces: opt.faces ?? [], photos: shots.map((s) => shrink(s, wide ? Math.round(AI_SEND_W * 1.5) : AI_SEND_W, AI_SEND_Q)) }),
    })
    if (!res.ok || !res.body) {
      const data = (await res.json().catch(() => null)) as Dressed | null
      // 4xx 는 표 · 형식 · 키 — 다시 받아 봐도 같다. 5xx 는 서버가 못 받은 것(만들지 않았다)
      throw res.status < 500 ? new AiRefused(data?.error ?? `AI 서버 응답 ${res.status}`) : new Error(data?.error ?? `AI 서버 응답 ${res.status}`)
    }
    const reader = res.body.getReader()
    const dec = new TextDecoder()
    let buf = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += dec.decode(value, { stream: true })
      for (let nl = buf.indexOf('\n'); nl >= 0; nl = buf.indexOf('\n')) {
        const line = buf.slice(0, nl).trim()
        buf = buf.slice(nl + 1)
        if (!line) continue
        const msg = JSON.parse(line) as { t: string; k?: number; image?: string | null; award?: JimffAward; awardAi?: boolean; error?: string }
        if (msg.t === 'start') started = true
        else if (msg.t === 'cut' && typeof msg.k === 'number') got(msg.k, typeof msg.image === 'string' ? msg.image : null)
        else if (msg.t === 'done') finished = { images: all(), award: msg.award, awardAi: msg.awardAi }
        else if (msg.t === 'error') throw new AiRefused(msg.error ?? 'AI 시상식 사진을 만들지 못했어요.')
      }
    }
    if (!finished) broke = 'AI 응답을 끝까지 받지 못했어요(연결 끊김)'
  } catch (cause) {
    if (cause instanceof AiRefused) throw cause
    broke = cut === 'limit' ? `AI 가 ${Math.round(limit / 1000)}초 안에 끝나지 않았어요.` : cut === 'start' ? '서버가 AI 요청을 받았다는 답이 없어요(연결 막힘)' : cause instanceof Error ? cause.message : String(cause)
  } finally {
    window.clearTimeout(startTimer); window.clearTimeout(endTimer)
  }
  if (finished) { forget(); return finished }
  // 끊겼다 — 서버가 저장해 둔 결과를 다시 받는다(상한까지). 서버가 요청을 받은 흔적이 끝내 없으면 이유를 던져 부르는 쪽이 다시 보낸다
  console.warn('[jimff] AI 응답이 끊김 — 저장된 결과를 다시 받아요:', broke)
  if (cut !== 'limit') {
    const since = performance.now()
    while (performance.now() - t0 < limit) {
      await wait(AI_POLL_MS)
      const res = await fetch(`/api/photobooth/jimff?rid=${rid}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) }).catch(() => null)
      if (res?.ok) {
        const data = (await res.json().catch(() => null)) as Dressed | null
        if (data?.images) {
          data.images.forEach((image, k) => got(k, image))
          forget()
          reportAi(`AI 응답이 끊겨 저장된 결과로 받음(${broke})`, data.images.filter(Boolean).length, shots.length)
          return { images: all(), award: data.award, awardAi: data.awardAi }
        }
      }
      // 서버가 받았다는 줄(start)도, 받은 컷도 없고 저장된 결과도 한참 없다 — 서버에 닿지 않았다
      if (!started && images.every((x) => x === undefined) && res?.status === 404 && performance.now() - since > AI_LOST_MS) break
    }
  }
  // 상한까지 못 받았다 — 받은 컷만(없으면 실패)
  if (images.some((x) => x !== undefined)) return { images: all(), error: broke, missing: images.flatMap((x, k) => (x === undefined ? [k] : [])) }
  throw new Error(broke)
}

/**
 * AI 시상식(운영계획(안) 07) — 컷마다 시즌 시상식 의상을 입히고 수상 부문 · 심사평을 받는다.
 * 컷마다 원본 얼굴을 다시 덮고 같은 사람인지 확인한다(jimff-face.ts). 얼굴이 다르면 그 컷만 한 번 더 만들고, 그래도 다르면 찍은 사진 그대로 —
 * 원본과 다른 얼굴은 인화하지 않는다(2026-12-13 사용자 지시).
 * 못 만든 컷은 합성된 다른 컷 하나로 채운다(2026-12-23 사용자 「실패한 컷에 원본 말고 합성된 것 중 아무거나」) — 한 컷도 못 만들었을 때만 평상복 원본.
 * 수상은 미리 쓴 문장 — 손님은 어떤 경우에도 인화본을 받는다.
 */
/** 레드카펫 — AI 의상을 몇 컷 못 입혔나를 손님 말로. 다 입혔으면 null */
function missNote(made: number, total: number): string | null {
  if (made >= total) return null
  if (made === 0) return 'AI 의상을 입히지 못해 찍은 사진 그대로 뽑았어요'
  return `${total - made}컷은 AI 의상 없이 찍은 사진 그대로 넣었어요`
}

/** 무대에서 찍느라 멈춘 시간은 빼고 ms 만큼 기다린다(내려보낸 팀의 뒤 작업) */
async function activeWait(ms: number): Promise<void> {
  const t0 = performance.now(), h0 = heldMs()
  while (performance.now() - t0 - (heldMs() - h0) < ms) await wait(200)
}

/** 합성 단계별 걸린 시간(ms) — sent: 찍고 AI 를 보내기까지 · ai: AI 응답(다시 만들기 포함) · check: 얼굴 확인 합 · fast: 빠른 길로 통과한 컷 · again: 다시 만든 컷 */
interface DressTimes { sent: number; ai: number; check: number; fast: number; again: number; cuts: string[] }

/** 손님 한 팀의 단계별 시간을 서버 기록에(2026-12-23 사용자 「최종 결과물이 나오기까지 얼마나 걸렸는지 기록」) — 사진 · 개인 정보 없이 숫자만 */
function reportTimes(token: string, ms: JimffTimes, note: string) {
  void fetch('/api/photobooth/jimff/note', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'time', token, ms, note }) }).catch(() => undefined)
}

/** AI 가 원본으로 넘어간 이유를 서버 기록에 남긴다(사진 · 개인 정보 없이 이유 글만) — 실패해도 손님 흐름과 상관없다 */
function reportAi(note: string, made: number, cuts: number) {
  void fetch('/api/photobooth/jimff/note', { method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ note, made, cuts }) }).catch(() => undefined)
}

/** gate.sent: AI 요청을 보냈다(사주 · 관상 결과지를 그 뒤 바로 시작) · gate.readsAfter: 검사용 잘게 찾기는 이것(결과지) 뒤에 — 결과지가 먼저 나와 데스크 QR 이 빨리 뜨게(2026-12-23) */
export async function dressShots(shots: HTMLCanvasElement[], season: JimffSeason, model: JimffAiModel, demo: boolean, want = 0, gate: { sent?: () => void; readsAfter?: Promise<unknown> } = {}): Promise<{ pics: HTMLCanvasElement[]; award: Award; made: number; real: number; error: string | null; t?: DressTimes }> {
  const band = SEASONS[season].band
  try {
    // 찍은 얼굴은 AI 를 기다리는 동안 읽어 둔다 — 한 컷 읽을 때마다 화면에 차례를 넘긴다(한꺼번에 읽으면 그동안 화면이 멈춘다)
    const started = performance.now(), held0 = heldMs()
    let turn: Promise<unknown> = wait(400)
    // 잘게 찾기(AI 사진이 오는 18초 뒤에야 쓴다)는 결과지를 다 그린 뒤 — 같은 얼굴 찾기를 나눠 쓰느라 결과지가 13초 늦었다(2026-12-23 흐름 시험). 최대 12초만 기다린다
    if (gate.readsAfter) turn = turn.then(() => Promise.race([gate.readsAfter, activeWait(12_000)]))
    const reads = shots.map((shot) => {
      const read = turn.then(() => wait(60)).then(() => readShotFaces(shot, false)).catch(() => null)
      turn = read
      return read
    })
    // 얼굴 확대 참고 사진은 보내지 않는다(2026-12-25) — 네 컷 얼굴을 찾느라 8초를 기다렸는데 부스 PC 에서는 95% 팀이 8초 안에 못 만들어
    //   어차피 없이 보냈다(현장 154팀 「AI 보내기 전」 중앙 8.0초). 기다림만 없애 AI 를 바로 부른다 — 결과는 그동안과 같다
    const closeUps: (string | null)[] = shots.map(() => null)
    // 얼굴이 안 보이는 컷(뒤돈 손님)도 AI 를 부른다 — 옷만 바꾸므로 사람 자리 · 머리카락 · 배경으로 확인할 수 있다(keepBody).
    //   전에는 「결과는 어차피 원본」이라 부르지 않았는데(4차 점검 A-6), 2026-12-23 100번 시험에서 뒤돈 손님 컷이 모두 평상복으로 나갔다
    const send = shots.map((_, i) => i)
    const tm: DressTimes = { sent: 0, ai: 0, check: 0, fast: 0, again: 0, cuts: [] }
    const pics = [...shots]
    /** 컷마다 마지막 실패 이유(다시 만들기에서 통과하면 지운다) */
    const notes = new Map<number, string>()
    /** 다시 만들 컷 — 얼굴이 다름 · 손님이 빠짐, 그리고 서버가 못 만든 컷(2026-12-25: 전에는 null 컷을 다시 만들지 않고 바로 원본) */
    let again: number[] = []
    /**
     * 컷 확인 — 받은 차례대로 하나씩(계산은 이 PC 한 대). 서버가 컷마다 끝나는 대로 보내 먼저 온 컷부터 확인한다(2026-12-25 속도 연구 C-1).
     * 한 컷 확인에 상한(무대 촬영으로 멈춘 시간 빼고) — 끝나지 않는 확인으로 팀이 사라지지 않게
     */
    let chain: Promise<void> = Promise.resolve()
    const checkCut = async (i: number, src: string | null) => {
      if (!src) { notes.set(i, `${i + 1}컷 AI 가 못 만듦`); again.push(i); return }
      const c0 = performance.now()
      try {
        await bgTurn()
        const kept = await withActiveTimeout((async () => {
          const pic = fitShot(await toCanvas(src), shots[i])
          await bgTurn()
          return keepFaces(shots[i], pic, reads[i], want, true)
        })(), CUT_CHECK_MS, '확인 시간 초과')
        const took = performance.now() - c0
        tm.check += took
        if (kept.fast) tm.fast++
        // 컷마다 한 줄 — 빠른 길인지, 못 탔으면 까닭, 오래 걸린 단계 셋(현장 PC 기록, 2026-12-23 「빠른 길 2/4컷」 원인 찾기)
        const top = Object.entries(kept.ms ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, v]) => `${k} ${(v / 1000).toFixed(1)}`).join(' ')
        tm.cuts.push(`${i + 1}컷${tm.cuts.some((c) => c.startsWith(`${i + 1}컷`)) ? '(다시)' : ''} ${kept.fast ? '빠름' : '느림'} ${(took / 1000).toFixed(1)}s${kept.slow ? ` · ${kept.slow}` : ''}${top ? ` · ${top}` : ''}${kept.ok ? '' : ` · 실패 ${kept.why}`}`.slice(0, 200))
        console.log(`[jimff-face] ${i + 1}컷`, kept.ok ? '통과' : kept.why, kept.faces.map((f) => `${f.before.toFixed(2)}→${f.after.toFixed(2)}`).join(' '))
        if (kept.ok) { pics[i] = kept.image; notes.delete(i) }
        else { notes.set(i, `${i + 1}컷 ${kept.why}`); if (kept.again) again.push(i) }
      } catch (cause) {
        const why = cause instanceof Error ? cause.message : String(cause)
        tm.check += performance.now() - c0
        tm.cuts.push(`${i + 1}컷 실패 ${why}`.slice(0, 120))
        notes.set(i, `${i + 1}컷 ${why}`)
        console.warn(`[jimff-face] ${i + 1}컷 확인 실패:`, why)
      }
    }
    const queue = (order: number[]) => (k: number, src: string | null) => {
      const i = order[k]
      if (i === undefined) return
      chain = chain.then(() => checkCut(i, src))
    }
    gate.sent?.()
    tm.sent = performance.now() - started
    const aiFrom = performance.now()
    let data: Dressed
    try {
      data = await requestDress(send.map((i) => shots[i]), season, model, demo, { faces: send.map((i) => closeUps[i]), people: want, onCut: queue(send) })
    } catch (cause) {
      // 서버에 닿지 않음 · 서버 오류(만들지 않음) — 시간이 남으면 한 번 더(2026-12-22 15:44). 표 · 형식 · 키 문제는 다시 해도 같다
      const why = cause instanceof Error ? cause.message : String(cause)
      const left = AI_TOTAL_MS - (performance.now() - started - (heldMs() - held0))
      if (demo || left < AI_RETRY_MIN_MS || cause instanceof AiRefused) throw cause
      reportAi(`첫 요청 실패 → 한 번 더: ${why}`, 0, shots.length)
      data = await requestDress(send.map((i) => shots[i]), season, model, demo, { faces: send.map((i) => closeUps[i]), people: want, onCut: queue(send), limit: Math.min(AI_WAIT_MS, left) })
    }
    tm.ai = performance.now() - aiFrom
    // 상한까지 못 받은 컷 — 다시 만들 컷으로
    for (const k of data.missing ?? []) { const i = send[k]; notes.set(i, `${i + 1}컷 ${data.error ?? '받지 못함'}`); again.push(i) }
    await chain
    const left = AI_TOTAL_MS - (performance.now() - started - (heldMs() - held0))
    if (again.length && left >= AI_RETRY_MIN_MS) {
      const redo = [...new Set(again)]
      again = []
      tm.again = redo.length
      try {
        await requestDress(redo.map((i) => shots[i]), season, 'mid', demo, { faces: redo.map((i) => closeUps[i] ?? null), people: want, onCut: queue(redo), limit: Math.min(AI_WAIT_MS, left) })
      } catch (cause) { console.warn('[jimff] 다시 만들기 실패:', cause) }
      await chain
    } else if (again.length) console.warn(`[jimff] 다시 만들 시간이 모자라 원본으로(${Math.round(left / 1000)}초 남음)`)
    // 못 만든 컷은 원본 대신 합성된 컷 하나로 — 합성된 컷이 여럿이면 돌아가며(같은 컷만 겹치지 않게), 시작은 아무거나
    const okAt = shots.flatMap((s, i) => (pics[i] !== s ? [i] : []))
    const missAt = shots.flatMap((s, i) => (pics[i] === s ? [i] : []))
    const real = okAt.length
    if (real && missAt.length) {
      const from = Math.floor(Math.random() * real)
      missAt.forEach((i, k) => { pics[i] = pics[okAt[(from + k) % real]] })
    }
    const made = real ? shots.length : 0
    console.log('[jimff] 컷 기록', tm.cuts.join(' | '))
    const award = data.award?.title ? { title: data.award.title, review: data.award.review, band, ai: data.awardAi === true } : { ...fallbackAward(), band, ai: false }
    const why = notes.size ? ` (${[...notes.values()].join(', ')})` : ''
    const error = !missAt.length ? null : real ? `${missAt.length}컷은 합성된 다른 컷으로 채웠어요${why}.` : `${missAt.length}컷은 원본 사진으로 넣었어요${why}.`
    return { pics, award, made, real, error, t: tm }
  } catch (cause) {
    return { pics: shots, award: { ...fallbackAward(), band, ai: false }, made: 0, real: 0, error: cause instanceof Error ? cause.message : 'AI 요청 실패' }
  }
}

/**
 * 폰 저장본을 올려 주소 · 화면 QR 을 받는다 — 다른 프로그램처럼 생성 표로 올린다.
 * 촬영 기록(통계)은 따로 남기고 실패해도 QR 은 나온다 — 운영 DB 가 mode 'program' 기록을 거절해(20261015 SQL 미적용) QR 까지 빠지던 것(2026-12-18)
 */
async function uploadPhone(jpeg: string, demo: boolean): Promise<{ url: string; qr: string; shotId: string | null; ticket: string; token: string }> {
  const [ticket, shotId] = await Promise.all([demo ? requestDemoTicket() : requestFreeIdolTicket(), demo ? null : logProgramShot(JIMFF_MODE)])
  if (!ticket) throw new Error('올리기 표를 받지 못했어요.')
  const saved = await savePhoto(ticket, jpeg, 'jimff', UPLOAD_WAIT_MS)
  const url = `${phoneOrigin()}${new URL(saved.url).pathname}?plain=1`
  return { url, qr: await makeScreenQr(url), shotId, ticket, token: saved.token }
}

/** 사주 · 관상 결과지(사람마다 JPEG) — 레드카펫 네 컷과 같이(2026-12-20 사용자 「무대 · 사주 · 관상을 하나로」) */
interface GuestSheets { saju: string[]; face: string[] }
/** 결과지 올리기를 이만큼 기다린다 — 늦으면 그쪽 QR 은 빼고 인화(사진 QR 로) */
const PARTS_WAIT_MS = 25_000
/** 결과지 한 장은 세 번까지(1초 · 3초 쉬고) — 12/25 20:17 저장소 500 한 번에 사주지 하나가 빠졌다. 사주 · 관상 두 줄로만 같이 올려 연결을 아낀다 */
const PART_TRIES = 3
const PART_RETRY_MS = [1_000, 3_000]
/** 찍은 얼굴로 관상 · 생년월일로 사주 — 결과지를 그린다. 앞 팀 AI 요청이 먼저 나가게 잠깐 뒤에, 무대에서 찍는 동안은 멈추며 */
async function makeGuestSheets(shots: HTMLCanvasElement[], hi: HTMLCanvasElement | null, ticket: JimffTicket | null, at: number, start?: Promise<unknown>): Promise<GuestSheets> {
  try {
    // AI 요청이 나가면 바로(보통 찍고 2~3초) — 못 들으면 2.5초 뒤
    await Promise.race([start ?? activeWait(2500), activeWait(start ? 5000 : 2500)])
    const t0 = performance.now()
    const faces = await readGuestFaces(shots, hi, ticketPeople(ticket))
    const t1 = performance.now()
    const saju = readGuestSaju(ticket?.births)
    await loadJimffFonts()
    const jpeg = async (draw: () => HTMLCanvasElement) => {
      await bgTurn()
      const c = draw()
      const out = c.toDataURL('image/jpeg', 0.86)
      c.width = c.height = 0
      return out
    }
    const out: GuestSheets = { saju: [], face: [] }
    for (const s of saju) out.saju.push(await jpeg(() => renderSajuPhone(s, at)))
    for (const f of faces) { out.face.push(await jpeg(() => renderFacePhone(f, at))); f.photo.width = f.photo.height = 0 }
    console.log(`[jimff-guests] 사주 ${out.saju.length} · 관상 ${out.face.length}${ticketPeople(ticket) ? ` / ${ticketPeople(ticket)}명` : ''} — 얼굴 ${Math.round(t1 - t0)}ms · 그리기 ${Math.round(performance.now() - t1)}ms`)
    return out
  } catch (cause) {
    console.error('[jimff-guests] 결과지 실패:', cause)
    return { saju: [], face: [] }
  } finally {
    if (hi) hi.width = hi.height = 0
  }
}

/** 결과지를 사진(group 토큰)에 덧붙여 올리고, 다 올라간 쪽만 QR 을 단다 */
/**
 * 사주 · 관상 먼저(2026-12-23 사용자 「합성하는 동안 데스크 화면 QR 로 사주 · 관상을 먼저」) — 결과지가 되면(찍고 몇 초) 찍은 첫 컷과 같이 올려
 * 휴대폰 주소(?v=b)를 받는다. 레드카펫 사진은 합성이 끝나면 같은 주소에 r 로 덧붙는다(그 전엔 휴대폰 페이지가 「만들고 있어요」).
 * 결과지가 없거나 못 올리면 null — 예전 차례(합성 → 사진 → 결과지)
 */
async function uploadEarly(sheets: Promise<GuestSheets>, shot: HTMLCanvasElement, demo: boolean): Promise<{ link: Awaited<ReturnType<typeof uploadPhone>>; qrs: JimffQrPair; url: string } | null> {
  const got = await sheets
  if (!got.saju.length && !got.face.length) return null
  await bgTurn()
  const link = await withTimeout(uploadPhone(shrink(shot, 1200), demo), UPLOAD_WAIT_MS)
  const qrs = await uploadSheets(got, link, 'b')
  if (!qrs.right || qrs.right.label === '사진 받기') return null
  console.log('[jimff-guests] 사주 · 관상 먼저 올림', link.url)
  return { link, qrs, url: `${link.url}&v=b` }
}

async function uploadSheets(sheets: GuestSheets, link: { ticket: string; token: string; url: string }, view: 'a' | 'b' = 'a'): Promise<JimffQrPair> {
  const side = async (list: string[], kind: 's' | 'f') => {
    if (!list.length) return false
    const fails: unknown[] = []
    for (let i = 0; i < list.length; i++) {
      let last: unknown = null
      for (let attempt = 0; attempt < PART_TRIES; attempt++) {
        if (attempt) await wait(PART_RETRY_MS[attempt - 1])
        try { await savePart(link.ticket, list[i], link.token, `${kind}${i + 1}`, PARTS_WAIT_MS); last = null; break } catch (cause) { last = cause; console.warn(`[jimff-guests] ${kind}${i + 1} 결과지 올리기 실패(${attempt + 1}/${PART_TRIES})`, cause) }
      }
      if (last) fails.push(last)
    }
    if (fails.length) console.warn(`[jimff-guests] ${kind} 결과지 ${fails.length}/${list.length}장 못 올림`, fails[0])
    return fails.length < list.length
  }
  const [saju, face] = await Promise.all([side(sheets.saju, 's'), side(sheets.face, 'f')])
  // QR 하나(오른쪽 아래) — 사주 · 관상 · 레드카펫 사진이 한 페이지에(2026-12-22 사용자 「사주 풀이랑 관상 풀이가 한 개의 QR 로」). 풀이가 하나도 없으면 사진 받기
  const what = saju && face ? '사주 · 관상 풀이' : saju ? '사주 풀이' : face ? '관상 풀이' : null
  return { pair: true, left: null, right: what ? { qr: makeStripQr(`${link.url}&v=${view}`), label: what } : { qr: makeStripQr(link.url), label: '사진 받기' } }
}

/**
 * 인화 — 부스 앱(윈도우 tools/booth-app)이면 프린터로 바로. 브라우저면 미리보기만(인쇄 창을 띄우면 손님 화면이 멈춘다) —
 * 그때 「인화 남음」은 시험 삼아 줄이지만 통계 · 촬영 기록의 인화 표시는 남기지 않는다
 */
async function printSheet(sheet: string, copies: number): Promise<'sent' | 'preview'> {
  const shell = getBoothShell()
  if (shell) {
    const result = await shell.print(sheet, copies > 1 ? { copies } : undefined)
    if (!result.ok) throw new Error(result.error || '프린터가 응답하지 않아요.')
    countBoothStat('print', copies)
  }
  writeJimffSettings((s) => ({ ...s, paperLeft: Math.max(0, s.paperLeft - copies) }))
  return shell ? 'sent' : 'preview'
}

/** own: 짐플렉스 전용 앱(tools/booth-app/build-jimff.mjs) — 부스의 운영 모드와 상관없이 늘 이 화면 */
export function JimffApp({ demo, own = false }: { demo: boolean; own?: boolean }) {
  const settings = useJimffSettings()
  const scale = useStageScale()
  const [phase, setPhase] = useState<Phase>('idle')
  const [operator, setOperator] = useState(false)
  const [admin, setAdmin] = useState(false)
  /** 터치 화면에서 연 운영자 화면 — 연 동안(거기서 연 부스 관리자 창까지) 무대 창이 터치 모니터로 간다(앱), 닫으면 제자리(점검 S-5) */
  const operatorOnTouch = useRef(false)
  const [onTouch, setOnTouch] = useState(false)
  const staffOpen = operator || admin
  // 결과지 글꼴 · 종이는 켜자마자 받아 둔다 — 첫 손님 결과지가 글꼴을 기다리지 않게(2026-12-23 영화 티켓 결과지)
  useEffect(() => { void loadJimffFonts() }, [])
  useEffect(() => {
    if (!operatorOnTouch.current) return
    void getBoothShell()?.stageOnTouch?.(staffOpen)
    if (!staffOpen) { operatorOnTouch.current = false; setOnTouch(false) }
  }, [staffOpen])
  // 터치에서 연 운영자 화면은 1분 동안 손대지 않으면 닫는다 — 직원이 닫지 않고 자리를 뜨면 손님이 그대로 누를 수 있었다(점검 S-1)
  useEffect(() => {
    if (!operator || !onTouch) return
    let last = performance.now()
    const bump = () => { last = performance.now() }
    window.addEventListener('pointerdown', bump, true)
    window.addEventListener('keydown', bump, true)
    const timer = window.setInterval(() => { if (performance.now() - last > OPERATOR_TOUCH_IDLE_MS) setOperator(false) }, 2000)
    return () => { window.clearInterval(timer); window.removeEventListener('pointerdown', bump, true); window.removeEventListener('keydown', bump, true) }
  }, [operator, onTouch])
  /** 다음 팀(터치 화면에서 고른 것) · 지금 무대에서 하는 것 · 터치 화면이 켜져 있나 */
  const [next, setNext] = useState<JimffTicket | null>(null)
  const [current, setCurrent] = useState<JimffTicket | null>(null)
  const [touchOn, setTouchOn] = useState(false)
  /** 이 무대 화면의 이름표 · 더 늦게 연 무대 화면이 있어 쉬는 중인지 */
  const [me] = useState<StageId>(() => ({ id: newTicketId(), since: Date.now() }))
  const [benched, setBenched] = useState(false)
  const benchedRef = useRef(false)
  const newerAtRef = useRef(0)
  const program: JimffProgram = current?.program ?? 'photo'
  const reading = program !== 'photo'
  // 사주 · 관상을 고른 팀이면 무대에 올라올 때부터 크게 보인다
  const closeUp = !operator && (phase === 'idle' || phase === 'leave' ? Boolean(next && next.program !== 'photo') : reading)
  const camera = useStageCamera({ rotation: settings.rotation, mirror: settings.mirror, orientation: settings.orientation, track: closeUp ? settings.readingZoom / 10 : null })
  /** 사주 · 관상 — 찍은 얼굴(관상은 잰 점까지) · 풀이 결과 */
  const readingRef = useRef<{ photo: HTMLCanvasElement; found: boolean; face: FaceRead | null; shown?: HTMLCanvasElement } | null>(null)
  /** 촬영 직후 그리기 시작한 AI 초상(사주 · 관상) */
  const portraitRef = useRef<Promise<ReadingPortrait | null> | null>(null)
  const [makingSpan, setMakingSpan] = useState(READING_MS)
  const [chart, setChart] = useState<{ geo: ChartGeometry; w: number; h: number } | null>(null)
  const [told, setTold] = useState<ReadingResult | null>(null)
  /** AI 를 못 써서 찍은 사진으로 대신 넣었을 때 손님에게 보이는 한 줄(2026-12-18 사용자: 「실패하면 손님에게 알려」) */
  const [aiMiss, setAiMiss] = useState<string | null>(null)
  /** 얼굴을 못 찾아 다시 찍은 횟수(이번 손님) */
  const missRef = useRef(0)
  const [shoot, setShoot] = useState<Shoot | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [flash, setFlash] = useState(0)
  const [resultAt, setResultAt] = useState(0)
  /** 「내려와 주세요」를 띄운 때 · 뒤에서 만드는 중인 레드카펫 수(앱이 이때는 업데이트하지 않는다) · 마지막으로 시작한 결과 번호(뒤 작업이 다음 손님 결과를 덮지 않게) */
  const [leaveAt, setLeaveAt] = useState(0)
  const [bgJobs, setBgJobs] = useState(0)
  /** 무대가 「내려와 주세요」를 말하는 동안(Date.now) — 터치 화면이 다음 팀 안내를 그 뒤로 미룬다(두 창 목소리가 겹치지 않게) */
  const [quietUntil, setQuietUntil] = useState(0)
  const latestJobRef = useRef(0)
  const [job, setJob] = useState<JimffJob | null>(null)
  /** 데스크 PC 로 보낸 것 · 받은 번호 — 부스 앱 안(own)이나 주소에 desk 가 있을 때만(브라우저 시험) */
  const deskSent = useRef<{ id: number; url: string | null } | null>(null)
  const deskBusy = useRef('')
  const [deskNo, setDeskNo] = useState<{ id: number; no: number } | null>(null)
  /** 내려보낸 손님의 사진 번호 — 다 찍은 순간 부스 갤러리에서 미리 받아 「촬영 끝」 화면에 크게(5차 점검 G-9) */
  const [leaveNo, setLeaveNo] = useState<{ id: number; no: number } | null>(null)
  /** 데스크 갤러리에 넣지 못한 장수 — 운영자 화면에 보인다(점검 C-1) */
  const [deskFails, setDeskFails] = useState(0)
  const deskOn = useCallback(() => own || new URLSearchParams(window.location.search).has('desk'), [own])
  /** 데스크 갤러리에 넣기 — 성공한 뒤에만 「보냄」으로 적고, 실패하면 3초 · 6초 · 12초 뒤 다시(원판을 늘 같이 보낸다) */
  const sendDesk = useCallback(async (entry: { id: number; program: JimffProgram; label: string; image: string; url: string | null; ask?: number }, onNo?: (no: number) => void): Promise<boolean> => {
    const key = `${entry.id}|${entry.url ?? ''}`
    if (deskBusy.current === key) return true // 같은 것을 이미 보내는 중
    deskBusy.current = key
    for (let attempt = 0; attempt < 4; attempt++) {
      if (attempt) await wait(3000 * 2 ** (attempt - 1))
      const r = await deskAdd({ id: String(entry.id), program: entry.program, label: entry.label, image: entry.image, url: entry.url, ask: entry.ask })
      if (r === 'none') break // 갤러리가 없는 화면(브라우저 · 예전 앱)
      if (r !== 'failed') {
        deskSent.current = { id: entry.id, url: entry.url }
        onNo?.(r.no)
        if (deskBusy.current === key) deskBusy.current = ''
        return true
      }
    }
    if (deskBusy.current === key) deskBusy.current = ''
    setDeskFails((n) => n + 1)
    console.warn('[jimff-desk] 데스크 갤러리에 넣지 못함', entry.id)
    return false
  }, [])
  /**
   * 인화 — 인화하는 곳이 안내데스크면 데스크 갤러리에 장수와 함께 맡긴다(데스크가 받자마자 뽑는다).
   * 못 맡기면(데스크 앱 아님 · 갤러리 오류) 이 부스 프린터로. 'desk' = 맡김
   */
  const deliver = useCallback(async (entry: { id: number; program: JimffProgram; label: string; image: string; url: string | null }, copies: number, run: JimffSettings, onNo?: (no: number) => void): Promise<'sent' | 'preview' | 'desk'> => {
    if (run.printAt === 'desk' && deskOn()) {
      // 프린터는 안내데스크에만 있다 — 맡기기를 세 번까지 다시 해 보고, 그래도 안 되면 이 부스 프린터로
      for (let i = 0; i < 3; i += 1) {
        if (i) await new Promise((r) => window.setTimeout(r, 1500))
        if (await sendDesk({ ...entry, ask: copies }, onNo)) return 'desk'
      }
      console.warn('[jimff] 안내데스크에 맡기지 못해 이 부스에서 인화', entry.id)
    }
    return printSheet(entry.image, copies)
  }, [deskOn, sendDesk])
  useEffect(() => {
    if (!job?.sheet || !deskOn()) return
    // 안내데스크 인화면 첫 넣기는 deliver 가 장수와 함께 — 그 전에 장수 없이 먼저 넣지 않게
    if (settings.printAt === 'desk' && (job.print === 'preparing' || job.print === 'sending')) return
    const prev = deskSent.current
    if (prev?.id === job.id && prev.url === job.url) return
    const jobId = job.id
    void sendDesk({ id: jobId, program: job.program ?? 'photo', label: job.label, image: job.sheet, url: job.url }, (no) => setDeskNo((d) => (d?.id === jobId ? d : { id: jobId, no })))
  }, [job, deskOn, sendDesk, settings.printAt])
  const shownNo = deskNo && job && deskNo.id === job.id ? deskNo.no : null
  const [notice, setNotice] = useState<string | null>(null)
  /** AI 시상식 사진을 만드는 중 — 시작 시각(performance.now), 아니면 0. 이동안 리모컨 · 결과 타이머는 기다린다 */
  const [making, setMaking] = useState(0)
  /** 만드는 동안 흐리게 보여 줄 평상복 인화본 · 이번 시즌 */
  const [draft, setDraft] = useState<{ src: string; season: JimffSeason } | null>(null)
  /** 결과 연출 중인 컷들(data URL) — 끝나면 null 이 되고 인화본 · QR 화면, 결과 시간은 그때부터 센다 */
  const [reveal, setReveal] = useState<string[] | null>(null)
  const shotsRef = useRef<HTMLCanvasElement[]>([])
  /** 첫 컷의 두 배 원본(DSLR) — 관상을 잰다(jimff-guests.ts) */
  const hiRef = useRef<HTMLCanvasElement | null>(null)
  /** 이번 촬영의 설정(촬영 중 설정을 바꿔도 이번 손님은 그대로) — 콜백은 ref, 화면은 state */
  const runRef = useRef<JimffSettings>(settings)
  const [runShown, setRunShown] = useState<JimffSettings>(settings)
  const sessionRef = useRef(0)
  /** 마지막 손님이 한 것 — 운영자 [다시 찍기] */
  const lastRef = useRef<JimffTicket | null>(null)
  const reviewHoldRef = useRef(0)
  const now = useTicker(phase !== 'idle')
  // 셔터 앞 HOLD_BEFORE_MS · 셔터 · 사주 · 관상 얼굴 찾기 동안만 내려보낸 팀의 얼굴 검사 · 인화본 그리기를 멈춘다(초읽기 · 셔터가 밀리지 않게) — 끝나면 이어서.
  //   전에는 촬영 · 확인 화면 내내 멈춰, 앞 팀 사진이 다음 팀 촬영이 끝날 때까지 기다렸다(2026-12-24 현장: 겹친 팀 셋이면 사진까지 중앙 158초 ·
  //   「컷마다 리모컨」은 손님이 누를 때까지 촬영 단계가 길다). 검사는 얼굴 하나 · 조각 하나마다 화면에 차례를 넘긴다
  const holdNow = !!shoot && phase === 'shoot' && (shoot.capturing || !!shoot.checking || (shoot.waiting == null && shoot.paused == null && shoot.endsAt - now <= HOLD_BEFORE_MS))
  useEffect(() => { holdBackground(holdNow) }, [holdNow])
  useEffect(() => () => holdBackground(false), [])

  const screenSettings = useScreenBackgrounds('booth')
  const { baseSettings, synced } = screenSettings

  useEffect(() => { document.title = 'JIMFFLEX' }, [])
  useEffect(() => wakeJimffSound(), [])
  // 얼굴 지키기 모델을 대기 화면에서 미리 받아 둔다
  useEffect(() => { if (settings.ai) preloadFaceKeep() }, [settings.ai])
  // 켜고 10초 뒤(첫 손님 전) 얼굴 엔진을 한 번 돌려 둔다 — 첫 팀의 사주 · 관상 결과지 · 합성 검사가 엔진 만드는 몇 초를 기다리지 않게(2026-12-23)
  const warmed = useRef(false)
  useEffect(() => {
    if (warmed.current || phase !== 'idle') return
    const t = window.setTimeout(() => { warmed.current = true; void warmFaceScan().then(() => (settings.ai ? warmFaceKeep() : undefined)) }, 10_000)
    return () => window.clearTimeout(t)
  }, [phase, settings.ai])
  // 관상 · 사주의 얼굴 찾기 모델도
  const wantsFace = settings.programs.some((p) => p !== 'photo')
  // 레드카펫도 찍은 얼굴로 관상을 본다(2026-12-20) — 늘 미리 받아 둔다
  useEffect(() => (wantsFace || settings.programs.includes('photo') ? preloadFaceScan() : undefined), [wantsFace, settings.programs])
  // 이 부스 통계(관리자 창 「통계」) — 데모는 세지 않는다
  useEffect(() => { setStatsMode(demo ? null : JIMFF_MODE); return () => setStatsMode(null) }, [demo])
  // 관리자 창에서 운영 모드를 바꾸면 손님이 없을 때 새로고침 — BoothScreen 이 다시 고른다
  useEffect(() => {
    if (demo || own || !synced || phase !== 'idle' || operator || admin) return
    if ((baseSettings.mode ?? null) !== JIMFF_MODE) window.location.reload()
  }, [demo, own, synced, phase, operator, admin, baseSettings.mode])
  // 오른쪽 아래 길게 누르기(BoothAdminLayer) → 운영자 화면
  // 오른쪽 아래 길게 누르기는 어느 프로그램이든 같은 관리자 창(2026-12-17). 운영자 화면은 F2 나 관리자 홈의 칸으로 연다
  useBoothAdminRequest(() => { if (!demo) { setOperator(false); setAdmin(true) } })

  const goIdle = useCallback(() => {
    sessionRef.current += 1
    setPhase('idle'); setShoot(null); setReview(null); setMaking(0); setDraft(null); setReveal(null); shotsRef.current = []
    setCurrent(null); setChart(null); setTold(null); setAiMiss(null); readingRef.current = null; portraitRef.current = null
  }, [])

  /** 데스크 · 통합 관리자가 보낸 운영 동작(act) — 아래에서 startShoot · reprint 가 생긴 뒤 채운다 */
  const actRef = useRef<(what: string) => boolean>(() => false)
  const remoteLearnRef = useRef<{ cancel: () => void } | null>(null)
  /** 데스크 「부스 원격」 · 통합 관리자 명령 — 처음 화면 · 운영자 화면 · 설정 바꾸기. 모르는 명령이면 false */
  const applyRemote = useCallback((cmd: string, arg: unknown): boolean => {
    if (cmd === 'idle') { setOperator(false); goIdle(); return true }
    if (cmd === 'operator') { setOperator(true); return true }
    // 설정 — 운영자 화면 설정 장의 모든 칸(2026-12-23 사용자 「데스크에서도 기기의 모든 것을」). 컷 수 ↔ 틀 · 가로 ↔ 회전은 patchJimffSettings 가 맞춘다
    if (cmd === 'set' && arg && typeof arg === 'object') { patchJimffSettings(arg as Record<string, unknown>); return true }
    // 운영 동작 — 운영자 화면 「운영」 · 「두 화면」 장의 단추들
    if (cmd === 'act' && arg && typeof arg === 'object') return actRef.current(String((arg as { do?: unknown }).do ?? ''))
    return false
  }, [goIdle])

  // ───── 데스크 원격 조종(2026-12-18 사용자 「관리자용 프로그램에서 포토부스를 원격으로 조정」) ─────
  // 3초마다 앱(main.js)에 지금 상태를 알리고(데스크 「부스 원격」 창이 본다), 데스크가 보낸 명령을 받는다. 앱 밖(브라우저 · 데모)에서는 하지 않는다.
  const todayShots = useTodayShots()
  const remoteRef = useRef({ phase, program, todayShots, making: false, operator, lastNo: null as number | null, camera: '', settings, reserved: false, can: {} as Record<string, boolean> })
  remoteRef.current = {
    phase, program, todayShots, making: Boolean(making) || bgJobs > 0, operator: operator || admin, lastNo: shownNo, camera: camera.state, settings, reserved: Boolean(next),
    can: { retake: Boolean(lastRef.current), reprint: Boolean(job?.sheet) && job?.print !== 'sending', cancelNext: Boolean(next), learning: remoteLearnRef.current !== null, swap: Boolean(getBoothShell()?.swapScreens) },
  }
  useEffect(() => {
    const j = getBoothShell()?.jimff
    if (!j || demo) return
    const send = () => {
      const r = remoteRef.current, st = r.settings
      j.status({
        // reserved: 터치 화면에서 고른 팀이 있다 — 앱이 이때는 저절로 업데이트하지 않는다
        phase: r.phase, program: r.program, todayShots: r.todayShots, making: r.making, operator: r.operator, lastNo: r.lastNo, camera: r.camera, reserved: r.reserved,
        // 설정은 전부(데스크 「설정」 팝업이 이 값을 그대로 띄운다) · 데스크 단추를 켜고 끌 상태
        settings: st, can: r.can,
      })
    }
    send()
    const timer = window.setInterval(send, 3000)
    const off = j.onRemote((m) => { applyRemote(m.cmd, m.arg); window.setTimeout(send, 300) })
    return () => { window.clearInterval(timer); off() }
  }, [demo, applyRemote])

  // ───── 통합 관리자(jimfflex.vercel.app/admin, 2026-12-21) — 같은 명령을 인터넷으로도. 앱 밖 브라우저에서 연 무대도 보인다(데모 제외) ─────
  useOps('stage', !demo, () => {
    const r = remoteRef.current, st = r.settings
    return {
      phase: r.phase, program: r.program, todayShots: r.todayShots, making: r.making, operator: r.operator, camera: r.camera,
      settings: { ...st },
    }
  }, (c) => (applyRemote(c.cmd, c.arg) ? { ok: true } : { ok: false, note: '무대 TV 에서 지원하지 않는 명령' }))

  // ───── 터치 화면과 잇기 ─────
  /** 받은 표(다시 보내온 것을 거른다) · 지금 값(채널 콜백이 읽는다) */
  const seenRef = useRef(new Set<string>())
  const linkRef = useRef<JimffLink | null>(null)
  const touchAtRef = useRef(0)
  const stateRef = useRef<{ next: JimffTicket | null; programs: JimffProgram[] }>({ next: null, programs: settings.programs })
  // leave: 앞 팀은 내려가는 중 — 터치 화면은 다음 팀에게 「무대로 올라가세요」
  const stagePhase: StagePhase = phase === 'idle' || phase === 'leave' ? 'idle' : phase === 'shoot' || phase === 'review' ? 'shoot' : making ? 'making' : 'result'
  const currentId = current?.id ?? null, currentProgram = current?.program ?? null
  const beat = useCallback(() => {
    if (benchedRef.current) return
    linkRef.current?.send({
      t: 'stage', from: me.id, since: me.since, phase: stagePhase, programs: settings.programs, quiet: phase === 'leave' ? quietUntil : 0,
      current: currentId && currentProgram ? { id: currentId, program: currentProgram } : null,
      next: next ? { id: next.id, program: next.program } : null,
    })
  }, [me, stagePhase, settings.programs, currentId, currentProgram, next, phase, quietUntil])
  const beatRef = useRef(beat)
  const reprintRef = useRef<() => void>(() => undefined)
  useEffect(() => { stateRef.current = { next, programs: settings.programs }; beatRef.current = beat; beat() }, [beat, next, settings.programs])
  useEffect(() => {
    const link = openJimffLink(demo, (message) => {
      // 다른 무대 화면 — 더 늦게 연 것이 있으면 이 화면은 쉰다(알리지도 받지도 않는다)
      if (message.t === 'stage') {
        if (message.from !== me.id && newerStage(message, me)) {
          newerAtRef.current = performance.now()
          if (!benchedRef.current) { benchedRef.current = true; setBenched(true) }
        }
        return
      }
      if (benchedRef.current) return
      if (message.t === 'touch') { touchAtRef.current = performance.now(); setTouchOn(true) }
      else if (message.t === 'bye') { touchAtRef.current = 0; setTouchOn(false) }
      else if (message.t === 'reserve') {
        const accepted = acceptTicket(message.ticket, { ...stateRef.current, seen: seenRef.current })
        if (accepted && accepted.id !== stateRef.current.next?.id) setNotice(null) // 「먼저 골라 주세요」가 남지 않게
        stateRef.current.next = accepted
        setNext(accepted)
        beatRef.current()
      } else if (message.t === 'cancel') setNext((n) => (n?.id === message.id ? null : n))
      // 리모컨이 터치 창으로 들어가도 이 화면이 받은 것처럼(remote.ts 의 keydown 이 그대로 처리한다)
      else if (message.t === 'key') window.dispatchEvent(new KeyboardEvent('keydown', { code: message.code, key: message.key, bubbles: true, cancelable: true }))
      else if (message.t === 'command') {
        if (message.name === 'idle') goIdle()
        else if (message.name === 'operator') { operatorOnTouch.current = true; setOnTouch(true); setOperator(true) }
        else reprintRef.current()
      }
    })
    linkRef.current = link
    beatRef.current()
    // 무대 창이 닫히거나 새로 열릴 때 — 터치 화면이 바로 알게(점검 C-8)
    const bye = () => link.send({ t: 'stage-bye', from: me.id })
    window.addEventListener('pagehide', bye)
    const timer = window.setInterval(() => {
      if (benchedRef.current && performance.now() - newerAtRef.current > LOST_MS) { benchedRef.current = false; setBenched(false) }
      beatRef.current()
      if (touchAtRef.current && performance.now() - touchAtRef.current > LOST_MS) { touchAtRef.current = 0; setTouchOn(false) }
    }, BEAT_MS)
    return () => { window.clearInterval(timer); window.removeEventListener('pagehide', bye); link.close(); linkRef.current = null }
  }, [demo, goIdle, me])
  // 예약을 세션에 적어 두고, 새로 열리면 되살린다(3분 안의 것만)
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(NEXT_KEY) ?? 'null') as { ticket: JimffTicket; at: number } | null
      if (saved?.ticket?.id && Date.now() - saved.at < RESERVE_IDLE_MS) { stateRef.current.next = saved.ticket; setNext(saved.ticket) }
    } catch { /* */ }
  }, [])
  useEffect(() => {
    try {
      if (next) sessionStorage.setItem(NEXT_KEY, JSON.stringify({ ticket: next, at: Date.now() }))
      else sessionStorage.removeItem(NEXT_KEY)
    } catch { /* */ }
  }, [next])
  // 예약하고 무대가 비었는데 오래 시작하지 않으면 지운다(그냥 간 손님)
  useEffect(() => {
    if (phase !== 'idle' || !next || operator || admin) return
    const timer = window.setTimeout(() => setNext((n) => (n?.id === next.id ? null : n)), RESERVE_IDLE_MS)
    return () => window.clearTimeout(timer)
  }, [phase, next, operator, admin])

  /** retake: 같은 손님이 다시 찍는다 — 시작 통계를 또 세지 않는다. ticket 이 없으면 레드카펫 */
  const startShoot = useCallback((ticket: JimffTicket | null = null, retake = false) => {
    if (camera.state !== 'ready') { setNotice(camera.error ?? '카메라를 준비하는 중이에요.'); if (retake) goIdle(); return }
    const saved = readJimffSettings()
    const run = ticket && ticket.program !== 'photo' ? readingRun(saved) : saved
    if (!retake) missRef.current = 0
    if (ticket) { seenRef.current.add(ticket.id); setNext((n) => (n?.id === ticket.id ? null : n)) }
    lastRef.current = ticket
    setCurrent(ticket); setChart(null); setTold(null); readingRef.current = null; portraitRef.current = null
    runRef.current = run
    setRunShown(run)
    sessionRef.current += 1
    shotsRef.current = []
    if (hiRef.current) { hiRef.current.width = hiRef.current.height = 0; hiRef.current = null }
    setNotice(null); setReview(null)
    const photo = !ticket || ticket.program === 'photo'
    if (photo && run.shootBy === 'press') {
      // 컷마다 리모컨 — 첫 컷도 손님이 누를 때까지 기다린다. 「촬영 시작 → 첫 포즈는 V → 준비되면 리모컨을 눌러 주세요」
      const span = run.gapSec * 1000
      setShoot({ index: 0, span, endsAt: performance.now() + 1e9, paused: null, capturing: false, waiting: performance.now() })
      setPhase('shoot')
      saySeq(['s-start', poseVoice(poseAt(run.poses, 0), true), 's-ready-first'])
    } else {
      const span = run.firstSec * 1000
      setShoot({ index: 0, span, endsAt: performance.now() + span, paused: null, capturing: false })
      setPhase('shoot')
      say(ticket?.program === 'face' ? 's-read-face' : ticket?.program === 'saju' ? 's-read-saju' : 's-start')
      if (photo) sayAfter(poseVoice(poseAt(run.poses, 0), true), performance.now() + span)
    }
    if (!demo && !retake) countBoothStat('start')
  }, [camera.state, camera.error, demo, goIdle])

  /** 다 찍었다 — 결과 화면, 인화본 만들기 · 올리기 · 인화(화면이 대기로 돌아가도 끝까지 간다) */
  const finish = useCallback(async (shots: HTMLCanvasElement[], run: JimffSettings) => {
    const id = Date.now()
    const at = Date.now()
    const session = sessionRef.current
    /** 다 찍으면 내려보내고 합성은 뒤에서 — 이 손님의 화면(만드는 중 · 연출 · 결과)은 띄우지 않는다 */
    const leave = run.ai && run.aiLeave
    latestJobRef.current = id
    const backups = backupShots(shots)
    /** 인화가 데스크 · 프린터로 넘어갔나 — 중간에 터지면(catch) 원본 인화본을 대신 보낸다 */
    let delivered = false
    let gaveUpEarly = false
    // 앞 손님의 사진 · QR 이 결과 화면에 비치지 않게 바로 비운다(운영자 [인화]는 그 전까지 앞 손님 것을 다시 뽑는다)
    setJob(null); setAiMiss(null)
    if (leave) {
      setPhase('leave'); setLeaveAt(performance.now()); setShoot(null); setReview(null); setCurrent(null); setMaking(0)
      setBgJobs((n) => n + 1)
    } else {
      setPhase('result'); setResultAt(performance.now()); setShoot(null); setReview(null)
      setMaking(run.ai ? performance.now() : 0)
    }
    // 내려보내면 「무대에서 내려와 주세요 · 어디서 받는지」, 무대에서 기다리면 「만들고 있어요 · 잠시만」
    // 데스크에서 받는다 · 번호가 나온다 → 「촬영 끝! 티켓 박스로 가서 ○ 번으로 사진을 찾아가 주세요」 한 문장(2026-12-22 사용자).
    //   번호는 이 PC 에서 바로 오지만, 1.5초 안에 안 오면 번호 없는 같은 말. 부스에서 인화하거나 데스크가 없으면 예전 말
    const numbered = leave && run.printAt === 'desk' && deskOn()
    if (leave && !numbered) { say(run.printAt === 'desk' ? 's-leave' : 's-leave-booth'); setQuietUntil(Date.now() + LEAVE_VOICE_MS) }
    if (numbered) setQuietUntil(Date.now() + LEAVE_NUMBER_VOICE_MS)
    let spoke = false
    const fallback = numbered ? window.setTimeout(() => { if (!spoke && latestJobRef.current === id) { spoke = true; say('s-leave-ticket') } }, 1_500) : 0
    // 내려보내면 사진 번호를 지금 정해 둔다 — 합성이 끝나 데스크에 넣을 때 같은 번호가 붙는다(5차 점검 G-9)
    setLeaveNo(null)
    if (leave && deskOn()) void deskReserve(String(id), { program: 'photo', label: `${PROGRAM_INFO.photo.name} · ${FRAME_LABELS[effectiveFrame(run)]}` }).then((no) => {
      if (latestJobRef.current !== id) return
      if (no !== null) setLeaveNo({ id, no })
      if (!numbered || spoke) return
      spoke = true; window.clearTimeout(fallback)
      if (no === null || !sayLeaveNumber(no)) say('s-leave-ticket')
    })
    if (!leave) say('s-done')
    setDraft(null)
    setReveal(null)
    /** 이 손님 화면이 아직 떠 있나 — 내려보낸 손님은 늘 아니다 */
    const shown = () => !leave && session === sessionRef.current
    // 사주 · 관상 결과지는 AI 의상과 같이 뒤에서 그린다
    const hi = hiRef.current
    hiRef.current = null
    let aiSent = (): void => undefined
    const sentOnce = new Promise<void>((ok) => { aiSent = ok })
    const sheets = makeGuestSheets(shots, hi, lastRef.current, at, run.ai ? sentOnce : undefined)
    /** 고른 인원 — 뒤에서 합성하는 사이 다음 팀 표로 바뀌지 않게 지금 잡아 둔다 */
    const want = ticketPeople(lastRef.current) ?? 0
    // 사주 · 관상을 먼저 올리고 데스크 「AI 합성 중」 카드에 QR 로(합성은 그동안 아래에서)
    const t0 = performance.now()
    const sec = (ms: number) => (ms / 1000).toFixed(1)
    let qrAt = 0
    const early = run.ai ? uploadEarly(sheets, shots[0], demo).then((e) => { if (e) qrAt = performance.now() - t0; return e }).catch((cause) => { console.warn('[jimff-guests] 먼저 올리기 실패 — 합성 뒤에 올려요:', cause); return null }) : null
    if (early && leave && deskOn()) void early.then(async (e) => {
      if (!e || gaveUpEarly) return
      // 번호 받기(deskReserve)가 아직이면 한 번 더
      if (!(await deskMakingUrl(String(id), e.url))) { await wait(1500); await deskMakingUrl(String(id), e.url) }
    })
    try {
    addTodayShot()
    if (!demo) countBoothStat('done')
    const frame = effectiveFrame(run), label = `${PROGRAM_INFO.photo.name} · ${FRAME_LABELS[frame]}`
    let pics = shots
    let award: Award | null = null
    let aiNote: string | null = null
    let dressT: DressTimes | null = null
    let dressEnd = 0
    let dressMade = 0
    if (run.ai) {
      const season = seasonOn(at, run.season)
      await loadJimffFonts()
      if (shown()) setDraft({ src: renderJimffPrint({ frame, shots, at, pair: true }).toDataURL('image/jpeg', 0.8), season })
      const dressed = await dressShots(shots, season, run.aiModel, demo, want, { sent: aiSent, readsAfter: sheets })
      pics = dressed.pics; award = dressed.award; aiNote = dressed.error; dressT = dressed.t ?? null; dressMade = dressed.real; dressEnd = performance.now() - t0
      if (aiNote) { console.warn('[jimff] AI 시상식:', aiNote); if (!demo) reportAi(aiNote, dressed.real, shots.length) }
      if (shown()) setAiMiss(missNote(dressed.made, shots.length))
    }
    // 결과 연출 — 만든 컷들이 갤러리처럼 지나간다(AI 를 껐어도 찍은 컷으로). 결과 화면의 남은 시간은 연출이 끝난 뒤부터
    if (shown()) { setMaking(0); setDraft(null); setReveal(pics.map((p) => shrink(p, REVEAL_W))) }
    await loadJimffFonts()
    if (leave) await bgTurn() // 인화본 그리기도 무대 촬영이 끝난 뒤에
    const r0 = performance.now()
    const checked = await unblank(pics, backups)
    pics = checked.pics
    if (checked.fixed || checked.lost) {
      const note = `빈 컷 ${checked.fixed + checked.lost}장${checked.fixed ? ` — ${checked.fixed}장 찍은 사본으로 되살림` : ''}${checked.lost ? ` · ${checked.lost}장 못 되살림` : ''}`
      console.error('[jimff]', note); if (!demo) reportAi(note, dressMade, shots.length)
    }
    const plain = renderJimffPrint({ frame, shots: pics, at, award, pair: true }).toDataURL('image/jpeg', 0.92)
    const renderMs = performance.now() - r0
    const base: JimffJob = { id, label, program: 'photo', copies: run.copies, preview: plain, sheet: null, qr: null, url: null, print: 'preparing', error: aiNote, shotId: null }
    // 내려보낸 손님 것이 뒤에 끝났을 때 — 그새 다음 손님이 시작했으면 운영자 화면의 「마지막 손님」을 덮지 않는다
    if (latestJobRef.current === id) setJob(base)
    let link: Awaited<ReturnType<typeof uploadPhone>> | null = null
    let qrs: JimffQrPair | null = null
    /** 휴대폰 주소(인화본 QR · 데스크 · 무대 결과 화면 QR) */
    let phoneUrl: string | null = null
    const first = early ? await withTimeout(early, EARLY_WAIT_MS).catch((cause) => { gaveUpEarly = true; console.warn('[jimff-guests] 먼저 올리기를 더 못 기다려요 — 따로 올려요:', cause); return null }) : null
    const u0 = performance.now()
    let upMs = 0
    if (first) {
      // 사주 · 관상을 먼저 올렸다 — 합성본을 같은 주소에 r 로 덧붙인다(두 번까지). 끝내 못 붙이면 휴대폰 페이지가 5분 뒤 찍은 사진을 보인다
      link = first.link; qrs = first.qrs; phoneUrl = first.url
      for (let attempt = 0; attempt < 2; attempt++) {
        try { await savePart(first.link.ticket, plain, first.link.token, 'r', PARTS_WAIT_MS); break } catch (cause) { console.error(`[jimff] 레드카펫 사진 덧붙이기 실패(${attempt + 1}/2):`, cause) }
      }
      upMs = performance.now() - u0
    } else {
      for (let attempt = 0; attempt < 2 && !link; attempt++) {
        try { link = await withTimeout(uploadPhone(plain, demo), UPLOAD_WAIT_MS) } catch (cause) { console.error(`[jimff] 폰 저장 주소 실패(${attempt + 1}/2)${attempt ? ' — QR 없이 인화' : ' — 한 번 더'}:`, cause) }
      }
      // 사주 · 관상 결과지를 사진에 덧붙여 올리고 QR 하나(사주 · 관상 · 사진 한 페이지) — 결과지를 못 올리면 사진 받기
      qrs = link ? await uploadSheets(await withTimeout(sheets, SHEETS_WAIT_MS).catch(() => ({ saju: [], face: [] } as GuestSheets)), link) : null
      phoneUrl = link?.url ?? null
      upMs = performance.now() - u0
    }
    if (leave) await bgTurn()
    const sheet = link && qrs ? renderJimffPrint({ frame, shots: pics, at, award }, qrs).toDataURL('image/jpeg', 0.93) : plain
    const screenQr = first ? await makeScreenQr(first.url).catch(() => link?.qr ?? null) : link?.qr ?? null
    setJob((j) => (j?.id === id ? { ...j, sheet, preview: sheet, qr: screenQr, url: phoneUrl, shotId: link?.shotId ?? null, print: 'sending', error: link ? aiNote : '폰 저장 주소를 받지 못해 QR 없이 인화해요.' } : j))
    // 최종 인화본이 데스크로 가는 때 — 촬영 끝부터 단계별 시간을 서버 기록에(관리자 「최근 결과」에 팀마다)
    if (!demo && run.ai && link?.token) {
      const ms: JimffTimes = {
        total: performance.now() - t0, qr: qrAt || null,
        sent: dressT?.sent ?? null, ai: dressT?.ai ?? null, check: dressT?.check ?? null,
        dressed: dressEnd || null, render: renderMs, upload: upMs,
        people: want, cuts: shots.length, made: dressMade, again: dressT?.again ?? 0,
        detail: dressT?.cuts ?? [],
      }
      reportTimes(link.token, ms, `${want || '?'}명 ${shots.length}컷 · 사진까지 ${sec(ms.total)}s · QR ${qrAt ? sec(qrAt) : '-'}s · AI 보내기 전 ${dressT ? sec(dressT.sent) : '-'}s · AI ${dressT ? sec(dressT.ai) : '-'}s · 얼굴 확인 ${dressT ? sec(dressT.check) : '-'}s(빠른 길 ${dressT?.fast ?? 0}/${shots.length}${dressT?.again ? ` · 다시 ${dressT.again}` : ''}) · 합성 끝 ${sec(dressEnd)}s · 인화본 ${sec(renderMs)}s · 사진 올리기 ${sec(upMs)}s${dressT?.cuts.length ? ` || ${dressT.cuts.join(' | ')}` : ''}`)
    }
    try {
      delivered = true
      const done = await deliver({ id, program: 'photo', label, image: sheet, url: phoneUrl }, run.copies, run, (no) => setDeskNo({ id, no }))
      if (link?.shotId && done !== 'preview') markProgramShot(link.shotId, { printed: true })
      setJob((j) => (j?.id === id ? { ...j, print: done } : j))
      // 이 부스에서 뽑았어도 데스크 갤러리에는 꼭 넣는다 — 다음 팀이 먼저 끝나 이 job 이 화면에서 밀려나면 넣는 effect 가 안 돌아,
      // 「촬영 끝」에 띄운 번호가 데스크에 없었다(5차 다시 점검)
      if (done !== 'desk' && deskOn()) void sendDesk({ id, program: 'photo', label, image: sheet, url: phoneUrl })
    } catch (cause) {
      setJob((j) => (j?.id === id ? { ...j, print: 'failed', error: cause instanceof Error ? cause.message : '인화하지 못했어요.' } : j))
    }
    } catch (cause) {
      // 12/25 20:11 3명 팀이 인화본 · 기록 · 데스크 카드 모두 없이 사라졌다 — 어디서 터져도 찍은 컷 인화본은 데스크 · 프린터로 간다
      console.error('[jimff] 인화본 만들기 중 오류 — 찍은 사진으로 인화해요:', cause)
      if (!demo) reportAi(`인화본 만들기 오류 — 찍은 사진으로 대신: ${cause instanceof Error ? cause.message : String(cause)}`.slice(0, 200), 0, shots.length)
      if (!delivered) {
        delivered = true
        try {
          const raw = (await unblank(shots, backups)).pics
          await loadJimffFonts().catch(() => undefined)
          const frame = effectiveFrame(run), label = `${PROGRAM_INFO.photo.name} · ${FRAME_LABELS[frame]}`
          const image = renderJimffPrint({ frame, shots: raw, at, pair: true }).toDataURL('image/jpeg', 0.92)
          if (latestJobRef.current === id) setJob({ id, label, program: 'photo', copies: run.copies, preview: image, sheet: image, qr: null, url: null, print: 'sending', error: '오류로 찍은 사진만 인화해요.', shotId: null })
          const done = await deliver({ id, program: 'photo', label, image, url: null }, run.copies, run, (no) => setDeskNo({ id, no }))
          setJob((j) => (j?.id === id ? { ...j, print: done } : j))
          if (done !== 'desk' && deskOn()) void sendDesk({ id, program: 'photo', label, image, url: null })
        } catch (again) {
          console.error('[jimff] 대신 인화도 실패:', again)
          setJob((j) => (j?.id === id ? { ...j, print: 'failed', error: '인화본을 만들지 못했어요.' } : j))
        }
      }
    } finally {
      if (leave) setBgJobs((n) => Math.max(0, n - 1))
    }
  }, [demo, deliver, deskOn, sendDesk])

  /** 사주 · 관상을 풀고 인화한다 — AI 를 부르지 않는다. 폰 저장 주소가 늦어도 인화는 바로 보낸다(인화본에 QR 이 없다) */
  const finishReading = useCallback(async (ticket: JimffTicket, run: JimffSettings) => {
    const shot = readingRef.current
    if (!shot) { goIdle(); return }
    const id = Date.now(), session = sessionRef.current, started = performance.now()
    latestJobRef.current = id
    setJob(null); setTold(null); setAiMiss(null)
    setPhase('result'); setShoot(null); setReview(null); setDraft(null); setReveal(null)
    setMaking(started)
    say('s-reading')
    const painting = portraitRef.current
    portraitRef.current = null
    setMakingSpan(painting ? READING_AI_MS : READING_MS)
    if (shot.face) setChart({ geo: shot.face.chart, w: shot.face.scan.width, h: shot.face.scan.height })
    addTodayShot()
    if (!demo) countBoothStat('done')
    let made: ReadingResult
    /** 운영자가 그 사이 대기 화면으로 넘겼다 — 화면은 두고 풀이 · 인화 · 데스크 넣기는 끝까지(레드카펫과 같게, 점검 S-2) */
    const live = () => session === sessionRef.current
    try {
      await wait(600) // 화면이 먼저 바뀌게(인화본 그리기가 화면을 잠깐 멈춘다)
      const portrait = painting ? await withTimeout(painting, PORTRAIT_WAIT_MS).catch((cause) => { console.warn('[jimff-portrait]', cause); return null }) : null
      if (portrait && live() && readingRef.current === shot) readingRef.current = { ...shot, shown: portrait.image }
      // AI 초상을 켰는데 못 그렸다(얼굴을 못 찾았거나 · 늦었거나 · 실패) — 찍은 사진으로 넣었다고 알린다
      if (run.readingAi && !portrait && live()) setAiMiss('AI 초상을 그리지 못해 찍은 사진으로 넣었어요')
      made = ticket.program === 'face' && shot.face ? await makeFaceReading(ticket, shot.photo, shot.face, portrait) : await makeSajuReading(ticket, shot.photo, shot.found, portrait)
    } catch (cause) {
      console.error('[jimff] 풀이 실패:', cause)
      if (!live()) return
      setNotice('풀이를 만들지 못했어요. 다시 골라 주세요.')
      goIdle()
      return
    }
    if (!live()) {
      const label = PROGRAM_INFO[ticket.program].name
      const entry = { id, program: ticket.program, label, image: made.sheet, url: null }
      void deliver(entry, run.copies, run).then((done) => { if (done !== 'desk' && deskOn()) void sendDesk(entry) }, (cause) => console.error('[jimff] 넘긴 손님 인화 실패:', cause))
      return
    }
    const job: JimffJob = { id, label: PROGRAM_INFO[ticket.program].name, program: ticket.program, copies: run.copies, preview: made.sheet, sheet: made.sheet, qr: null, url: null, print: 'sending', error: null, shotId: null }
    setJob(job)
    const patch = (value: Partial<JimffJob>) => setJob((j) => (j?.id === id ? { ...j, ...value } : j))
    const upload = withTimeout(uploadPhone(made.sheet, demo), UPLOAD_WAIT_MS)
      .then((link) => { patch({ qr: link.qr, url: link.url, shotId: link.shotId }); return link })
      .catch((cause) => { console.error('[jimff] 폰 저장 주소 실패:', cause); patch({ error: '폰 저장 주소를 받지 못했어요(인화는 됨).' }); return null })
    void deliver({ id, program: ticket.program, label: job.label, image: made.sheet, url: null }, run.copies, run, (no) => setDeskNo({ id, no })).then(async (done) => {
      patch({ print: done })
      const link = await upload
      if (link?.shotId && done !== 'preview') markProgramShot(link.shotId, { printed: true })
    }, (cause) => patch({ print: 'failed', error: cause instanceof Error ? cause.message : '인화하지 못했어요.' }))
    await wait(Math.max(0, READING_MS - (performance.now() - started)))
    if (session !== sessionRef.current) return
    setTold(made); setMaking(0); setResultAt(performance.now())
  }, [demo, goIdle, deskOn, sendDesk, deliver])

  /** 이번에 찍은 것으로 넘어간다 */
  const proceed = useCallback((ticket: JimffTicket | null, run: JimffSettings) => {
    if (ticket && ticket.program !== 'photo') void finishReading(ticket, run)
    else void finish(shotsRef.current, run)
  }, [finish, finishReading])

  /** 사주 · 관상의 셔터 — 장면 전체를 받아 얼굴 둘레만 크게. 관상은 얼굴을 재야 해서 못 찾으면 한 번 저절로 다시 찍는다 */
  const fireReading = useCallback(async (ticket: JimffTicket, run: JimffSettings) => {
    const session = sessionRef.current
    const wide = await camera.wide()
    if (session !== sessionRef.current) return
    setShoot((s) => (s ? { ...s, checking: true } : s))
    // 라이브뷰가 보던 자리부터 — 라이브뷰는 거울일 수 있고 찍은 사진은 아니다
    const v = camera.view()
    const shot = await cropFace(wide, { ...v, x: run.mirror ? 1 - v.x : v.x })
    wide.width = wide.height = 0
    const face = ticket.program === 'face' && shot.found ? await readFace(shot.photo) : null
    if (session !== sessionRef.current) return
    if (ticket.program === 'face' && !face) {
      if (missRef.current >= 1) {
        // 두 번 못 찾음 — 예약을 되살려 대기로(손님이 자리를 고쳐 서고 리모컨을 다시 누른다)
        const taken = stateRef.current.next
        setNotice(taken ? '얼굴을 찾지 못했어요. 다음 팀이 끝나면 터치 화면에서 다시 골라 주세요' : '얼굴을 찾지 못했어요. 관상 예약을 그대로 두었어요 · 가운데로 와서 리모컨을 다시 눌러 주세요')
        noticeLongRef.current = true
        goIdle()
        setNext((n) => n ?? { ...ticket, id: `${ticket.id}r` })
        return
      }
      missRef.current += 1
      startShoot(ticket, true)
      say('s-again')
      setNotice('얼굴이 잘 안 보여 한 번 더 찍을게요')
      return
    }
    readingRef.current = { photo: shot.photo, found: shot.found, face }
    // AI 초상은 지금 그리기 시작한다(풀이 화면이 도는 동안). 얼굴을 못 찾은 사진은 그리지 않는다
    portraitRef.current = run.readingAi && shot.found
      ? (demo ? requestDemoTicket() : requestFreeIdolTicket())
        .then((t) => (t ? makeReadingPortrait(ticket.program === 'face' ? 'face' : 'saju', shot.photo, t, face?.scan ?? null) : null))
        .catch((cause) => { console.warn('[jimff-portrait]', cause); return null })
      : null
    if (run.reviewSec <= 0) { proceed(ticket, run); return }
    const src = shrink(shot.photo, REVEAL_W)
    const at = performance.now(), span = run.reviewSec * 1000
    setShoot(null)
    setReview({ src, span, endsAt: at + span, opensAt: at + REVIEW_GUARD_MS, asking: false })
    setPhase('review')
  }, [camera, demo, goIdle, startShoot, proceed])

  /** 셔터 — 하얗게 번쩍이고 한 컷을 받는다 */
  const fire = useCallback(async (index: number) => {
    const session = sessionRef.current
    const run = runRef.current
    setShoot((s) => (s ? { ...s, capturing: true } : s))
    setFlash((n) => n + 1)
    sfx('shutter')
    let shot: HTMLCanvasElement
    try {
      if (current && current.program !== 'photo') { await fireReading(current, run); return }
      if (index === 0) { const got = await camera.stillHi(); shot = got.shot; hiRef.current = got.hi }
      else shot = await camera.still()
    } catch (cause) {
      if (session !== sessionRef.current) return
      console.error('[jimff] 촬영 실패:', cause)
      setNotice(cause instanceof Error ? cause.message : '촬영하지 못했어요.')
      goIdle()
      return
    }
    if (session !== sessionRef.current) return
    shotsRef.current = [...shotsRef.current, shot]
    if (index + 1 < run.cuts) {
      const span = run.gapSec * 1000
      if (run.shootBy === 'press') {
        // 컷마다 리모컨 — 다음 포즈를 알려 주고 누름을 기다린다
        setShoot({ index: index + 1, span, endsAt: performance.now() + 1e9, paused: null, capturing: false, waiting: performance.now() })
        saySeq([poseVoice(poseAt(run.poses, index + 1)), 's-ready'])
      } else {
        setShoot({ index: index + 1, span, endsAt: performance.now() + span, paused: null, capturing: false })
        say(poseVoice(poseAt(run.poses, index + 1)))
      }
    } else if (run.reviewSec > 0) {
      // 찍은 그대로 인화 틀에 넣어 보여 준다
      const shots = shotsRef.current
      await loadJimffFonts()
      const src = renderJimffPrint({ frame: effectiveFrame(run), shots, at: Date.now(), pair: true }).toDataURL('image/jpeg', 0.85)
      if (session !== sessionRef.current) return
      const at = performance.now(), span = run.reviewSec * 1000
      setShoot(null)
      setReview({ src, span, endsAt: at + span, opensAt: at + REVIEW_GUARD_MS, asking: false })
      setPhase('review')
    } else {
      void finish(shotsRef.current, run)
    }
  }, [camera, current, finish, fireReading, goIdle])

  /** 확인 화면에서 누름 — 첫 번째는 묻고, 두 번째에 다시 찍는다 */
  const pressReview = useCallback(() => {
    const at = performance.now()
    if (!review || at < review.opensAt) return
    if (review.asking) startShoot(current, true)
    else setReview({ ...review, asking: true, span: RETAKE_ASK_MS, endsAt: at + RETAKE_ASK_MS })
  }, [review, current, startShoot])

  // 확인 시간이 지나면 이 사진으로(운영자 · 관리자 창이 떠 있으면 기다린다)
  useEffect(() => {
    if (phase !== 'review' || !review || operator || admin || performance.now() < reviewHoldRef.current) return
    if (now >= review.endsAt) proceed(current, runRef.current)
  }, [phase, review, now, operator, admin, current, proceed])
  // 창을 닫으면 확인 시간을 처음부터 다시 센다
  const covered = operator || admin
  useEffect(() => {
    if (!covered) return
    return () => {
      const at = performance.now(), span = runRef.current.reviewSec * 1000
      reviewHoldRef.current = at + 500 // 새 시간이 화면에 반영되기 전에 옛 시간으로 넘어가지 않게
      setReview((r) => (r ? { ...r, asking: false, span, endsAt: at + span } : r))
    }
  }, [covered])

  // 카운트다운 끝 → 셔터
  useEffect(() => {
    if (phase !== 'shoot' || !shoot || shoot.capturing || shoot.paused !== null || shoot.waiting !== undefined) return
    if (now >= shoot.endsAt) void fire(shoot.index)
  }, [phase, shoot, now, fire])
  /** 컷마다 리모컨 — 누름(또는 오래 안 누름)으로 숫자 세기 시작 */
  const countFromPress = useCallback(() => {
    setShoot((s) => (s && s.waiting !== undefined && !s.capturing ? { ...s, waiting: undefined, endsAt: performance.now() + s.span } : s))
    hush() // 「준비되면 리모컨을」이 남아 있으면 끊고 삑 소리로
  }, [])
  // 안 누르고 있으면 15초 · 30초에 다시 알려 주고, 45초면 저절로 센다(손님이 떠나도 무대가 멈춰 있지 않게)
  const waitingAt = phase === 'shoot' ? shoot?.waiting : undefined
  useEffect(() => {
    if (waitingAt === undefined || operator || admin) return
    const timers = PRESS_NUDGE_MS.map((ms) => window.setTimeout(() => say('s-ready'), ms))
    timers.push(window.setTimeout(countFromPress, PRESS_AUTO_MS))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [waitingAt, operator, admin, countFromPress])
  // 마지막 3 · 2 · 1 초에 삑(1 은 높은 삑) — 안내 목소리가 나오는 중이면 건너뛴다
  const tickRef = useRef('')
  useEffect(() => {
    if (phase !== 'shoot' || !shoot || shoot.capturing || shoot.paused !== null || shoot.waiting !== undefined) return
    const sec = Math.ceil((shoot.endsAt - now) / 1000)
    const key = `${sessionRef.current}|${shoot.index}|${sec}`
    if (sec < 1 || sec > 3 || tickRef.current === key) return
    tickRef.current = key
    if (!speaking()) sfx(sec === 1 ? 'go' : 'tick')
  }, [phase, shoot, now])

  // 「내려와 주세요」 — 잠깐 뒤 대기로(다음 팀이 리모컨을 누르면 바로 촬영)
  useEffect(() => {
    if (phase !== 'leave' || operator) return
    if (now - leaveAt >= LEAVE_MS) goIdle()
  }, [phase, now, leaveAt, operator, goIdle])
  // 결과 화면 — 정한 시간이 지나면 대기로(운영자 화면이 떠 있으면 기다린다)
  useEffect(() => {
    if (phase !== 'result' || operator || making || reveal) return
    if (now - resultAt >= runShown.resultSec * 1000) goIdle()
  }, [phase, now, resultAt, operator, making, reveal, goIdle, runShown])

  const togglePause = useCallback((force?: boolean) => {
    setShoot((s) => {
      if (!s || s.capturing || s.waiting !== undefined) return s
      const pause = force ?? s.paused === null
      if (pause && s.paused === null) return { ...s, paused: Math.max(0, s.endsAt - performance.now()) }
      if (!pause && s.paused !== null) return { ...s, endsAt: performance.now() + s.paused, paused: null }
      return s
    })
  }, [])

  // 결과가 뜨면 차임 + 「티켓 박스에서 받아 가세요」 — 손님 한 팀에 한 번
  const resultReady = phase === 'result' && !making && !reveal && (!reading || Boolean(told))
  const saidRef = useRef(-1)
  useEffect(() => {
    if (!resultReady || saidRef.current === sessionRef.current) return
    saidRef.current = sessionRef.current
    sfx('chime')
    const desk = runRef.current.printAt === 'desk'
    const t = window.setTimeout(() => say(reading ? (desk ? 's-result-read' : 's-result-read-booth') : desk ? 's-result' : 's-result-booth'), 500)
    return () => window.clearTimeout(t)
  }, [resultReady, reading])
  // 예약하고 무대가 비었는데 아직 안 눌렀다 — 15초 · 30초에 「리모컨 버튼을 눌러 주세요」(표는 45초에 지운다, 5차 점검 G-8)
  useEffect(() => {
    if (phase !== 'idle' || !next || operator || admin) return
    let n = 0, timer = 0
    const nudge = (ms: number) => { timer = window.setTimeout(() => { say('s-press'); if (++n < 2) nudge(15_000) }, ms) }
    nudge(15_000)
    return () => window.clearTimeout(timer)
  }, [phase, next, operator, admin])
  // 대기 화면으로 돌아오면 말하던 것을 멈춘다
  useEffect(() => { if (phase === 'idle') hush() }, [phase])

  /** 연출 끝 — 인화본 · QR 화면으로, 결과 시간은 지금부터 */
  const endReveal = useCallback(() => { setReveal(null); setResultAt(performance.now()) }, [])
  useEffect(() => {
    if (!reveal) return
    const t = window.setTimeout(endReveal, REVEAL_MS)
    return () => window.clearTimeout(t)
  }, [reveal, endReveal])

  const onPress = useCallback(() => {
    if (phase === 'idle') {
      if (next) startShoot(next)
      // 터치 화면이 켜져 있으면 먼저 고르고 올라와야 한다
      else if (touchOn) { setNotice('터치 화면에서 먼저 골라 주세요'); say('s-pick-first') }
      else startShoot()
    }
    // 촬영 중 누름은 받지 않는다(2026-12-18 단순화 — 예전엔 일시정지라 손님이 헷갈렸다). 운영자 화면을 열면 멈춘다.
    // 셔터 「컷마다 리모컨」이면 누름을 기다리는 동안만 받아 숫자를 세기 시작한다
    else if (phase === 'shoot') {
      if (shoot?.waiting !== undefined && !shoot.capturing && performance.now() - shoot.waiting >= PRESS_GUARD_MS) { sfx('tap'); countFromPress() }
      return
    }
    // 앞 팀이 내려가는 중 — 잠깐 뒤부터 다음 팀 리모컨으로 바로 시작(앞 팀이 눌러 버리는 것은 막는다)
    else if (phase === 'leave') {
      // 다음 팀이 없으면 누름을 받지 않는다 — 앞 팀이 한 번 더 눌러 안내 · 목소리가 끊겼다(5차 점검 G-10)
      if (next && performance.now() - leaveAt >= LEAVE_GUARD_MS) startShoot(next)
    }
    else if (phase === 'review') pressReview()
    else if (reveal) endReveal() // 연출 중에 누르면 바로 결과로
    else if (!making && performance.now() - resultAt >= RESULT_GUARD_MS) goIdle()
  }, [phase, next, touchOn, making, reveal, resultAt, leaveAt, shoot, startShoot, pressReview, goIdle, endReveal, countFromPress])
  useRemoteInput({ remote: settings.remote, enabled: !operator && !admin, onPress })

  // 운영자 화면 — F2(배운 리모컨 키가 아니면) · Esc 로 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2' && !readJimffSettings().remote.learned.includes(e.code || e.key)) { e.preventDefault(); setOperator((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // 운영자 화면을 열면 촬영은 멈추고, 닫으면 그 때문에 멈춘 것만 다시 이어 간다(손님이 다시 누르지 않아도, 점검 S-1)
  const pausedByOperator = useRef(false)
  const shootRef = useRef(shoot)
  shootRef.current = shoot
  useEffect(() => {
    if (operator) {
      const s = shootRef.current
      pausedByOperator.current = Boolean(s && s.paused === null && !s.capturing)
      togglePause(true)
    } else if (pausedByOperator.current) {
      pausedByOperator.current = false
      togglePause(false)
    }
  }, [operator, togglePause])

  // 대기 화면의 안내(카메라 오류 등)는 잠깐 보이고 사라진다 — 관상 얼굴 못 찾음은 길게(점검 G-11)
  const noticeLongRef = useRef(false)
  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), noticeLongRef.current ? 20_000 : 6000)
    noticeLongRef.current = false
    return () => window.clearTimeout(t)
  }, [notice])

  const reprint = useCallback(async () => {
    const last = job
    if (!last?.sheet) return
    if (settings.printAt === 'desk' && deskOn()) {
      setNotice(`안내데스크 PC 에서 ${shownNo ? `${shownNo} 번` : '이번'} 사진을 골라 [인화] 를 눌러 주세요`)
      return
    }
    setJob((j) => (j?.id === last.id ? { ...j, print: 'sending', error: null } : j))
    try {
      const done = await printSheet(last.sheet, 1)
      setJob((j) => (j?.id === last.id ? { ...j, print: done } : j))
    } catch (cause) {
      setJob((j) => (j?.id === last.id ? { ...j, print: 'failed', error: cause instanceof Error ? cause.message : '인화하지 못했어요.' } : j))
    }
  }, [job, settings.printAt, deskOn, shownNo])

  useEffect(() => { reprintRef.current = () => void reprint() }, [reprint])

  // ───── 데스크 「부스 원격」 · 통합 관리자의 운영 동작(2026-12-23 사용자 「데스크에서도 기기의 모든 것을」) — 운영자 화면 단추와 같은 일 ─────
  useEffect(() => {
    actRef.current = (what: string) => {
      switch (what) {
        case 'retake': setOperator(false); startShoot(lastRef.current, true); return true
        case 'redcarpet': setOperator(false); startShoot(); return true
        case 'reprint': void reprint(); return true
        case 'camera': camera.retry(); return true
        case 'cancel-next': setNext(null); return true
        case 'sound-test': say('s-press'); return true
        case 'swap': { const shell = getBoothShell(); if (!shell?.swapScreens) return false; void shell.swapScreens(); return true }
        case 'learn': {
          // 리모컨 키 배우기 — 부스에서 리모컨을 한 번 누르면 저장(30초 안). 다시 보내면 그만둔다
          if (remoteLearnRef.current) { remoteLearnRef.current.cancel(); remoteLearnRef.current = null; return true }
          const handle = learnRemoteKey()
          remoteLearnRef.current = handle
          const stop = window.setTimeout(() => handle.cancel(), 30_000)
          void handle.promise.then((id) => {
            window.clearTimeout(stop)
            if (remoteLearnRef.current === handle) remoteLearnRef.current = null
            if (id) writeJimffSettings((s) => ({ ...s, remote: { ...s.remote, learned: [...new Set([...s.remote.learned, id])] } }))
          })
          return true
        }
        default: return false
      }
    }
  }, [startShoot, reprint, camera])

  const keyLabel = STAGE_KEY
  const run = phase === 'idle' ? settings : runShown
  const remaining = shoot ? (shoot.paused ?? Math.max(0, shoot.endsAt - now)) : 0
  const reviewLeft = review ? Math.min(review.span, Math.max(0, review.endsAt - now)) : 0
  const resultLeft = phase === 'result' ? Math.max(0, run.resultSec * 1000 - (now - resultAt)) : 0
  const makingExpect = reading ? makingSpan : AI_EXPECT_MS[run.aiModel]
  const makingRatio = making ? makingProgress(Math.max(0, now - making), makingExpect) : 0
  /** 예상 시간이 지났다 — 「거의 다 됐어요」 */
  const makingLate = making > 0 && now - making > makingExpect
  /** 결과 화면 — 다음 팀이 리모컨으로 닫을 수 있는가 */
  const resultOpen = phase === 'result' && now - resultAt >= RESULT_GUARD_MS
  /** 카메라가 얼굴 자리를 알려 준다 — 사주 · 관상을 찍을 때 */
  const guide = closeUp && (phase === 'shoot' || phase === 'idle')
  /** 대기 · 촬영 — 카메라가 화면을 채운다 */
  const liveOn = phase === 'idle' || phase === 'shoot' || phase === 'leave'
  /** 카메라 칸 모양 — 인화본에 들어갈 칸과 같은 비율 · 자르기(2026-12-20 사용자 「카메라 화면을 실제 인쇄될 이미지 비율로」).
   *  대기는 다음에 할 것, 촬영은 지금 컷, 그 뒤는 방금 한 것 기준. 사주 · 관상은 얼굴 사진 칸(세로 3:4 · 가로 4:3) */
  const ahead = phase === 'idle' || phase === 'leave'
  const boxProgram = ahead ? (next?.program ?? 'photo') : program
  const boxRun = ahead ? settings : run
  const boxWide = boxRun.orientation === 'landscape'
  const slot = boxProgram === 'photo'
    ? photoSlot(effectiveFrame(boxRun), boxRun.cuts, true, boxWide, phase === 'shoot' && shoot ? shoot.index : 0)
    : { aspect: boxWide ? 4 / 3 : 3 / 4, focusY: 0.4 }
  const camW = camColumnW(slot.aspect)
  const camBox = liveBoxStyle(camW, slot.focusY)
  /** 오른쪽 거울 칸 — 카메라가 화면을 채우지 않는 동안 늘 */
  const mirrorOn = !liveOn && !benched
  /** 레드카펫을 가로 카메라로 찍었다 — 인화본 · 갤러리가 가로 */
  const wideShot = !reading && run.orientation === 'landscape'

  return (
    <div className="jc" data-phase={phase} data-shape={settings.orientation} data-mirror={mirrorOn || undefined} style={{ '--jc-cam': `${camW}px`, '--jc-left-k': leftScale(camW) } as CSSProperties}>
      <div className="jc-stage" style={{ '--jc-scale': scale } as CSSProperties}>
        {/* 레드필름 통일세트(2026-12-18 사용자 지시 — 행사 디자인물 v3 반영). 커튼 · 장식 띠 · 불꽃은 틀(RedFilm), 내용은 그 안쪽(.jc-body)에 줄여 앉힌다.
            대기 · 촬영 화면은 틀 없이 카메라가 화면 높이를 꽉 채운다(2026-12-18 저녁 사용자 「거의 전체화면」) */}
        {!liveOn && <RedFilm />}
        {benched && <div className="jc-benched" role="status"><p>다른 무대 화면이 열려 있어요</p><small>터치 화면은 그 화면과 연결돼 있어요. 이 창은 닫아 주세요.</small></div>}

        {liveOn && (
          <div className="jc-full" data-shape={settings.orientation}>
            <LiveBackdrop liveRef={camera.liveRef} />
            {/* 아직 아무도 시작하지 않았으면(대기 · 예약 없음) 카메라 칸에 벨벳 커튼을 닫아 두고, 터치 화면에서 고르면 양옆으로 연다(2026-12-20 사용자) */}
            <LiveFrame liveRef={camera.liveRef} state={camera.state} error={camera.error} phase={phase} guide={guide} box={camBox} closed={phase === 'idle' && !next} />
            <BrandFlap />

            {/* 왼쪽 2/3 은 가운데 한 줄 — 꼭 필요한 안내만(2026-12-20 사용자 「쓸데없는 작은 글씨는 없애고」). 동의 안내는 터치 화면 「무대로 올라가세요」로 옮김 */}
            {phase === 'idle' && touchOn && !next && (
              <section className="jc-col jc-pick" aria-live="polite">
                {/* 화살표 · 문구는 터치 화면이 있는 쪽(운영자 설정 touchSide, 4차 점검 M-2) */}
                <Arrows side={settings.touchSide} />
                <h2>{settings.touchSide === 'left' ? '왼쪽' : '오른쪽'} 터치스크린에서<br />먼저 골라 주세요</h2>
                {notice && <p>{notice}</p>}
              </section>
            )}
            {phase === 'idle' && !(touchOn && !next) && (
              <section className="jc-col jc-ready" aria-live="polite">
                <RemoteCue size={260} />
                <h2>리모컨 버튼을 눌러 주세요</h2>
                <p>{notice ?? <><b>{PROGRAM_INFO[next?.program ?? 'photo'].name}</b> 시작</>}</p>
              </section>
            )}

            {/* AI 레드카펫을 다 찍었다 — 내려보내고 다음 팀이 바로(합성은 뒤에서, 2026-12-20 사용자 · 4차 점검 G-1) */}
            {phase === 'leave' && (
              <>
                <section className="jc-col jc-leave" aria-live="polite">
                  <p className="jc-leave-done">촬영 끝!</p>
                  <h2>무대에서 내려와 주세요</h2>
                  {leaveNo && <DeskNo no={leaveNo.no} leave atDesk={settings.printAt === 'desk'} />}
                  <div className="jc-leave-where">
                    {settings.deskSide === 'left' && <Arrows side="left" />}
                    <p>{settings.printAt === 'desk'
                      ? <>사진은 약 2분 뒤<br /><b>TICKET BOX</b>(안내데스크)에서 받아 가세요</>
                      : <>사진은 약 2분 뒤<br /><b>이 부스 프린터</b>에서 나와요</>}</p>
                    {settings.deskSide === 'right' && <Arrows side="right" />}
                  </div>
                </section>
                <Bar ratio={Math.max(0, 1 - (now - leaveAt) / LEAVE_MS)} />
              </>
            )}

            {phase === 'shoot' && shoot && (
              <>
                <section className="jc-col jc-shooting" aria-live="polite">
                  <p className="jc-cut">{reading ? PROGRAM_INFO[program].name : `${shoot.index + 1} / ${run.cuts}`}</p>
                  {!reading && <ol className="jc-dots" aria-hidden="true">
                    {Array.from({ length: run.cuts }, (_, i) => <li key={i} data-state={i < shoot.index ? 'done' : i === shoot.index ? 'now' : 'todo'} />)}
                  </ol>}
                  <PoseName pose={program === 'photo' ? poseAt(run.poses, shoot.index) : READING_POSE[program]} max={1000} />
                  <div className="jc-count">
                    {shoot.waiting !== undefined
                      ? <p className="jc-press-now">리모컨을<br />눌러 주세요</p>
                      : shoot.paused !== null
                      ? <p className="jc-paused">잠깐 멈춤</p>
                      : shoot.capturing
                        ? <p className="jc-snap">찰칵!</p>
                        : <p className="jc-big-num" key={`${shoot.index}-${Math.ceil(remaining / 1000)}`}>{Math.max(1, Math.ceil(remaining / 1000))}</p>}
                  </div>
                  <p className="jc-count-note">{shoot.capturing ? '' : reading ? (notice ?? (shoot.checking ? '얼굴을 확인하고 있어요' : program === 'face' ? '앞머리는 넘기고, 안경은 잠시 벗어 주세요' : '얼굴이 타원 안에 오게 서 주세요')) : shoot.waiting !== undefined ? `포즈를 잡고 준비되면 누르세요 · ${Math.round(shoot.span / 1000)}초 뒤 찰칵` : '카메라를 봐 주세요'}</p>
                </section>
                <Bar ratio={shoot.capturing || shoot.waiting !== undefined ? 0 : remaining / shoot.span} />
              </>
            )}
          </div>
        )}

        <div className="jc-body">
        {!liveOn && <BrandFlap />}

        {phase === 'review' && review && (
          <>
            <figure className="jc-print" data-wide={wideShot || undefined}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={review.src} alt="방금 찍은 사진" />
            </figure>
            {/* 버튼 안내는 「다시 찍기」 하나뿐 — 넘어가는 데는 아무것도 누르지 않는다는 말을 먼저, 크게 */}
            <section className="jc-take jc-review" data-asking={review.asking || undefined} aria-live="polite">
              <h1>{review.asking ? '다시 찍을까요?' : <>이 사진으로<br />{reading ? '봐 드릴게요' : run.ai ? '만들어요' : '인화해요'}</>}</h1>
              <p className="jc-review-auto">
                {review.asking ? '누르지 않으면 ' : '누르지 않아도 '}<FlapTile className="jc-flap-inline" value={String(Math.max(1, Math.ceil(reviewLeft / 1000)))} tone="red" /><b>초</b>{review.asking ? ' 뒤 이대로 넘어가요' : ' 뒤 넘어가요'}
              </p>
              <p className="jc-review-retake"><kbd className="jc-key">{keyLabel}</kbd><span>{review.asking ? '한 번 더 누르면 처음부터 다시 찍어요' : '다시 찍고 싶을 때만 누르세요'}</span></p>
            </section>
            <Bar ratio={reviewLeft / review.span} />
          </>
        )}

        {phase === 'result' && reading && making > 0 && (
          <>
            <figure className="jc-print" data-reading={program}>
              <ReadingPhoto source={readingRef} />
              {chart ? <ChartLines {...chart} /> : <i className="jc-scan" aria-hidden="true" />}
            </figure>
            <section className="jc-take jc-making" role="status">
              <MakingBoard percent={Math.min(99, Math.floor(makingRatio * 100))} words={program === 'face' ? ['FACE', 'READ'] : ['SAJU', '2027']} turnMs={3600} />
              <p className="jc-making-tag">{program === 'face' ? '얼굴을 재고 있어요' : '여덟 글자를 세우고 있어요'}</p>
              <p className="jc-making-sub">{makingSpan > READING_MS ? (program === 'face' ? '옛 관상서와 맞춰 보고, 옛 초상화로 그리고 있어요' : '정미년을 풀고, 새해 소원 카드 초상을 그리고 있어요') : program === 'face' ? '눈썹 · 눈 · 코 · 입 · 턱을 옛 관상서와 맞춰 봐요' : '태어난 날의 기운으로 2027 정미년을 풀어요'}</p>
            </section>
            <Bar ratio={makingRatio} />
            <p className="jc-hint"><span>{makingLate ? '거의 다 됐어요 · 조금만 더 기다려 주세요' : '잠시만 기다려 주세요'}</span></p>
          </>
        )}

        {phase === 'result' && reading && !making && told && (
          <>
            <figure className="jc-print jc-rise" data-landscape={told.landscape || undefined}>
              {told.landscape ? <ReadingPhoto source={readingRef} /> : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={told.sheet} alt="인화될 관상 감정서" />
              )}
              {aiMiss && <p className="jc-ai-miss" role="status">{aiMiss}</p>}
            </figure>
            <section className="jc-told jc-rise jc-rise-late" data-program={program}>
              <p className="jc-told-tag">{told.tag}</p>
              <h1>{told.keyword}{told.hanja && <small>{told.hanja}</small>}</h1>
              <h2>{told.title}</h2>
              {told.pillars && <Pillars cells={told.pillars} />}
              {told.lines.map((line) => <p className="jc-told-line" key={line}>{line}</p>)}
              <p className="jc-told-lucky"><span>행운의 색 <b>{told.lucky.color}</b></span><span>행운의 물건 <b>{told.lucky.item}</b></span></p>
              <div className="jc-told-take">
                <div className="jc-qr" data-state={job?.qr ? 'ready' : job?.error ? 'none' : 'wait'}>
                  {job?.qr
                    // eslint-disable-next-line @next/next/no-img-element
                    ? <img src={job.qr} alt="사진 내려받기 QR" />
                    : <span>QR 준비 중</span>}
                </div>
                <div>
                  <p>{settings.printAt === 'desk' ? <><b>TICKET BOX</b>(안내데스크)에서 받아 가세요</> : <>사진은 <b>이 부스</b>에서 나와요</>}</p>
                  <small>자세한 풀이는 4×6 {told.landscape ? '접는 카드' : '감정서'}에 있어요{job?.qr ? ' · QR 은 휴대폰 저장' : ''}</small>
                  {shownNo !== null && <DeskNo no={shownNo} compact atDesk={job?.print === 'desk'} />}
                </div>
              </div>
            </section>
            <Bar ratio={resultLeft / (run.resultSec * 1000)} />
            <ResultHint open={resultOpen} keyLabel={keyLabel} />
          </>
        )}

        {phase === 'result' && !reading && making > 0 && (
          <>
            <figure className="jc-print" data-making="" data-wide={wideShot || undefined}>
              {draft
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={draft.src} alt="" />
                : <span className="jc-print-wait">사진을 모으는 중</span>}
              {/* 합성 중 — 사진 위를 훑는 빛 한 줄. 진행 % 는 오른쪽 전광판(예상 시간 기준, 끝나기 전엔 99 에서 멈춤) */}
              <i className="jc-scan" aria-hidden="true" />
            </figure>
            <section className="jc-take jc-making" role="status">
              <MakingBoard percent={Math.min(99, Math.floor(makingRatio * 100))} />
              <p className="jc-making-tag">레드카펫 사진을 만들고 있어요</p>
              <p className="jc-making-sub">{AI_WAIT_NOTE[run.aiModel]}. 끝나면 TICKET BOX에서 인화돼요.</p>
            </section>
            <Bar ratio={makingRatio} />
            <p className="jc-hint"><span>{makingLate ? '거의 다 됐어요 · 조금만 더 기다려 주세요' : '잠시만 기다려 주세요'}</span></p>
          </>
        )}

        {phase === 'result' && !making && reveal && (
          <>
            {/* 결과 연출 — 컷들이 오른쪽에서 들어와 왼쪽으로 천천히 지나간다 */}
            <div className="jc-gallery" aria-hidden="true" data-wide={wideShot || undefined}>
              {reveal.map((src, i) => (
                <figure key={i}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                  <figcaption>scene {String(i + 1).padStart(2, '0')}</figcaption>
                </figure>
              ))}
            </div>

          </>
        )}

        {phase === 'result' && !reading && !making && !reveal && (
          <>
            <figure className="jc-print jc-rise" data-wide={wideShot || undefined}>
              {job?.preview
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={job.preview} alt="완성될 4×6 사진" />
                : <span className="jc-print-wait">사진을 만드는 중</span>}
              {aiMiss && <p className="jc-ai-miss" role="status">{aiMiss}</p>}
            </figure>
            <section className="jc-take jc-rise jc-rise-late">
              <div className="jc-ticket">
                {/* 한 줄 글자판 — 두 판으로 나누면 가운데 맞춤 여백이 낱말 사이를 벌린다(2026-12-18 사용자 지적). BOX 만 금색 */}
                <FlapBoard rows={['TICKET BOX']} tile={144} red={[7, 8, 9]} label="TICKET BOX" />
              </div>
              <h1>에서 받아 가세요</h1>
              {/* TICKET BOX = 안내데스크 — 어디인지 · 어느 쪽인지(4차 점검 G-4) */}
              <p className="jc-take-where">{settings.deskSide !== 'none' && <Arrows side={settings.deskSide} small />}<span>안내데스크</span></p>
              <div className="jc-qr" data-state={job?.qr ? 'ready' : job && job.print !== 'preparing' ? 'none' : 'wait'}>
                {job?.qr
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={job.qr} alt="사진 내려받기 QR" />
                  : <span>{job && job.print !== 'preparing' ? '' : 'QR 준비 중'}</span>}
              </div>
              {(job?.qr || !job || job.print === 'preparing') && <p className="jc-qr-label">사진 내려받기</p>}
              {shownNo !== null && <DeskNo no={shownNo} compact atDesk={job?.print === 'desk'} />}
            </section>
            <Bar ratio={resultLeft / (run.resultSec * 1000)} />
            <ResultHint open={resultOpen} keyLabel={keyLabel} />
          </>
        )}

        </div>

        {/* 오른쪽 거울 칸 — 확인 · 합성 · 결과 화면에서도 지금 카메라에 비친 내 모습(2026-12-20 사용자 「카메라 옆 모니터 오른쪽에 내 모습이 늘 보이게」).
            대기 · 촬영은 카메라가 화면을 채우므로 따로 띄우지 않는다. 같은 라이브뷰 캔버스(camera.liveRef)를 이 칸이 이어받는다 */}
        {mirrorOn && <div className="jc-camcol" aria-hidden="true" />}
        {mirrorOn && <MirrorPip liveRef={camera.liveRef} state={camera.state} box={camBox} />}

        {operator && (
          <JimffPanel
            label={onTouch ? '터치 화면에서 엶' : '무대 화면'}
            onClose={() => setOperator(false)}
            onAdmin={demo ? undefined : () => { setOperator(false); setAdmin(true) }}
            live={{
              camera, job, demo, touchOn, next, onTouch, deskFails,
              retakeLabel: lastRef.current ? PROGRAM_INFO[lastRef.current.program].name : PROGRAM_INFO.photo.name,
              onRetake: () => { setOperator(false); startShoot(lastRef.current, true) },
              onRedCarpet: () => { setOperator(false); startShoot() },
              onCancelNext: () => setNext(null),
              onReprint: () => void reprint(),
              onIdle: () => {
                // 만드는 중 · 결과 화면이면 한 번 묻는다(점검 S-2) — 넘겨도 인화 · 데스크 넣기는 끝까지 간다
                if (phase !== 'idle' && !window.confirm(making ? '손님 결과를 만드는 중이에요. 시작 화면으로 갈까요?\n인화는 끝까지 진행돼요.' : '지금 무대의 손님 화면을 닫고 시작 화면으로 갈까요?')) return
                setOperator(false); goIdle()
              },
            }}
          />
        )}
      </div>
      {/* 셔터 번쩍임은 무대(확대) 밖 — 모니터 전체가 하얘지게 */}
      {flash > 0 && <div className="jc-flash" key={flash} aria-hidden="true" />}
      {/* 브라우저 인쇄용 원판(@media print 에서만) */}
      {job?.sheet && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="jc-print-area" src={job.sheet} alt="" />
      )}
      {admin && (
        <BoothAdminDialog
          screen={screenSettings} onClose={() => setAdmin(false)}
          extra={{ title: 'JIMFFLEX 부스 관리', sub: '운영 · 설정 · 두 화면 · 앱 업데이트. 화면 오른쪽 아래 모서리를 2초 누르고 운영자 번호를 넣거나 F2 로 열어요.', open: () => { setAdmin(false); setOperator(true) } }}
        />
      )}
      {/* 오른쪽 아래 모서리 2초 + 운영자 번호 — 부스 관리 창(2026-12-24 사용자 「오른쪽 위 운영자 화면 기능을 오른쪽 아래로 다 옮기라」). 데모 주소는 F2 만 */}
      {!demo && !staffOpen && <JimffAppAdmin pin={() => readJimffSettings().operatorPin} label="무대 화면" onOpen={() => { setOperator(true); return true }} />}
    </div>
  )
}

/** 가운데 세로 라이브뷰(얇은 흰 선) — 대기 · 촬영 화면에서 자리만 다르다 */
/**
 * 오른쪽 카메라 칸 폭 — 화면 높이(1080)를 꽉 채우는 인화 칸 비율 폭(2×2 칸이면 약 820px). 2026-12-20 사용자 「검정 여백 없이 카메라 화면으로 가득,
 * 왼쪽을 줄여서라도」 → 예전 오른쪽 1/3(640) 안 가운데 작은 칸(위아래 · 양옆 빈 곳)을 없앰. 너무 넓은 칸(가로 카메라 · 3컷 아래 칸)은 960 까지만 — 그때는 칸을 채우게 자른다
 */
const CAM_MIN = 560
const CAM_MAX = 960
function camColumnW(aspect: number): number {
  return Math.round(Math.max(CAM_MIN, Math.min(CAM_MAX, 1080 * aspect)))
}
/** 확인 · 합성 · 결과 화면(.jc-body 1920 폭)을 왼쪽 남은 폭에 맞추는 배율 */
const leftScale = (camW: number) => Math.min(0.64, (1920 - camW - 40) / 1920).toFixed(3)
/** 오른쪽 카메라 칸 — 위아래 끝까지, 라이브뷰는 인화와 같은 자리(focusY)로 자른다 */
function liveBoxStyle(camW: number, focusY: number): CSSProperties {
  return { left: 1920 - camW, top: 0, width: camW, height: 1080, '--jc-focus': `${Math.round(focusY * 100)}%` } as CSSProperties
}

function LiveFrame({ liveRef, state, error, phase, guide, box, closed = false }: { liveRef: StageCamera['liveRef']; state: StageCamera['state']; error: string | null; phase: Phase; guide: boolean; box: CSSProperties; closed?: boolean }) {
  return (
    <div className="jc-live" data-phase={phase} data-closed={closed || undefined} style={box}>
      <canvas ref={liveRef} width={720} height={1080} aria-label="라이브뷰" />
      {guide && state === 'ready' && <i className="jc-live-guide" aria-hidden="true" />}
      {state !== 'ready' && (
        <p className="jc-live-msg">{state === 'starting' ? '카메라 준비 중' : (error ?? '카메라를 켜지 못했어요')}</p>
      )}
      {/* 벨벳 커튼 — 닫혀 있으면 내 모습을 가리고, 고르면 양옆으로 걷힌다 */}
      <i className="jc-curtain" data-side="l" aria-hidden="true" />
      <i className="jc-curtain" data-side="r" aria-hidden="true" />
      <i className="jc-curtain-top" aria-hidden="true" />
      <span className="jc-curtain-tag" aria-hidden="true">STAND BY</span>
    </div>
  )
}

/** 오른쪽 거울 칸 — 라이브뷰 캔버스를 작게. 카메라가 안 되면 그 말만 */
function MirrorPip({ liveRef, state, box }: { liveRef: StageCamera['liveRef']; state: StageCamera['state']; box: CSSProperties }) {
  return (
    <figure className="jc-mirror" style={box} aria-label="지금 내 모습">
      <canvas ref={liveRef} width={720} height={1080} />
      {state !== 'ready' && <p className="jc-mirror-msg">{state === 'starting' ? '카메라 준비 중' : '카메라를 켜지 못했어요'}</p>}
    </figure>
  )
}

/** 라이브뷰 뒤를 채우는 흐린 같은 화면 — 세로 카메라면 양옆 빈자리가 무대 빛으로 찬다(작게 그려 CSS 로 흐리게, 초당 열 번) */
function LiveBackdrop({ liveRef }: { liveRef: StageCamera['liveRef'] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const from = liveRef.current, to = ref.current
      if (!from || !to || !from.width) return
      const ctx = to.getContext('2d')
      if (!ctx) return
      const scale = Math.max(to.width / from.width, to.height / from.height)
      const w = from.width * scale, h = from.height * scale
      ctx.drawImage(from, (to.width - w) / 2, (to.height - h) / 2, w, h)
    }, 100)
    return () => window.clearInterval(timer)
  }, [liveRef])
  return <canvas ref={ref} className="jc-backdrop" width={160} height={90} aria-hidden="true" />
}

/** 사주 · 관상에 찍은 얼굴 — 캔버스를 그대로 붙인다(다시 압축하지 않는다) */
function ReadingPhoto({ source }: { source: React.RefObject<{ photo: HTMLCanvasElement; shown?: HTMLCanvasElement } | null> }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const photo = source.current?.shown ?? source.current?.photo, canvas = ref.current
    if (!photo || !canvas) return
    canvas.width = photo.width; canvas.height = photo.height
    canvas.getContext('2d')!.drawImage(photo, 0, 0)
  }, [source])
  return <canvas ref={ref} className="jc-reading-photo" />
}

/** 관상 — 잰 얼굴선이 사진 위에 차례로 그어진다 */
function ChartLines({ geo, w, h }: { geo: ChartGeometry; w: number; h: number }) {
  const d = (pts: { x: number; y: number }[], closed?: boolean) => pts.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join('') + (closed ? 'Z' : '')
  return (
    <svg className="jc-chart" viewBox={`0 0 ${w} ${h}`} aria-hidden="true">
      {geo.lines.map((line, i) => <path key={line.id} d={d(line.pts, line.closed)} pathLength={1} style={{ animationDelay: `${0.5 + i * 0.28}s` }} />)}
      {geo.ting.map((t, i) => <line key={i} x1={t.a.x} y1={t.a.y} x2={t.b.x} y2={t.b.y} pathLength={1} data-ting="" style={{ animationDelay: `${3.8 + i * 0.4}s` }} />)}
    </svg>
  )
}

/** 사주 여덟 글자 — 시 · 일 · 월 · 년, 오행 색 */
function Pillars({ cells }: { cells: PillarCell[] }) {
  return (
    <ol className="jc-pillars">
      {cells.map((c) => (
        <li key={c.label}>
          <span>{c.label}</span>
          {[c.gan, c.ji].map((g, i) => <b key={i} data-el={g?.element ?? 'none'}>{g?.hanja ?? '모름'}</b>)}
        </li>
      ))}
    </ol>
  )
}

/** 포즈 이름 — 넓은 글자판 한 장이 통째로 넘어간다. 길면 글자를 줄여 한 줄에 */
function PoseName({ pose, max = 1000 }: { pose: string; max?: number }) {
  const size = Math.min(184, Math.floor(max / Math.max(1, [...pose].length)))
  return <div className="jc-pose" aria-label={pose}><FlapTile value={pose} wide glyph={size / 266} settle={480} /></div>
}

/** 왼쪽 위 작은 로고 — 10초마다 촤라락 한 번 돌고 다시 JIMFFLEX 로 선다(2026-12-13 사용자 지시) */
function BrandFlap() {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTurn((n) => n + 1), 10_000)
    return () => window.clearInterval(t)
  }, [])
  return <FlapBoard className="jc-brand-flap" rows={[LOGO_ROWS.join('')]} tile={50} spin={9} turn={turn} />
}

/** 합성 중 전광판 — 윗줄 진행 %, 아랫줄은 영화 낱말이 바뀐다 */
const MAKING_WORDS = ['FILM', 'STAR', 'SHOW', 'GOLD']
function MakingBoard({ percent, words = MAKING_WORDS, turnMs = 6000 }: { percent: number; words?: string[]; turnMs?: number }) {
  const [word, setWord] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setWord((n) => n + 1), turnMs)
    return () => window.clearInterval(t)
  }, [turnMs])
  return (
    <div className="jc-making-board">
      <FlapBoard rows={[`${String(percent).padStart(3)}%`]} tile={BOARD_TILE} spin={0} red={[]} label={`합성 중 ${percent}%`} />
      <FlapBoard rows={[words[word % words.length]]} tile={BOARD_TILE} label="" />
    </div>
  )
}

/** 가리키는 쪽으로 흐르는 화살표 셋 */
function Arrows({ side, small = false }: { side: 'left' | 'right'; small?: boolean }) {
  const Icon = side === 'left' ? ChevronLeft : ChevronRight
  return (
    <div className="jc-pick-arrows" data-side={side} data-small={small || undefined} aria-hidden="true">
      {[0, 1, 2].map((i) => <Icon key={i} strokeWidth={3} style={{ '--i': side === 'left' ? i : 2 - i } as CSSProperties} />)}
    </div>
  )
}

/** 결과 화면의 사진 번호 — 데스크에서 이 번호로 다시 보여 주고 뽑는다(점검 G-2: 크게, 쓰임 한 줄) */
/** atDesk: 인화를 안내데스크에 맡겼다 — 손님은 번호를 말하고 받아 간다 */
/** leave: 「촬영 끝」 화면 — 가장 크게, 데스크에 말할 번호 */
function DeskNo({ no, compact = false, atDesk = false, leave = false }: { no: number; compact?: boolean; atDesk?: boolean; leave?: boolean }) {
  if (leave) {
    return (
      <div className="jc-desk-no jc-leave-no">
        <span>사진 번호</span>
        <FlapBoard className="jc-desk-no-board" rows={[String(no)]} tile={132} spin={2} red={[...String(no)].map((_, i) => i)} label={`사진 번호 ${no}`} />
        <small>{atDesk ? <>받을 때<br />이 번호를 말해 주세요</> : <>더 뽑을 때<br />이 번호를 말해 주세요</>}</small>
      </div>
    )
  }
  return (
    <div className="jc-desk-no" data-compact={compact || undefined}>
      <span>사진 번호</span>
      <FlapBoard className="jc-desk-no-board" rows={[String(no)]} tile={compact ? 84 : 92} spin={2} red={[...String(no)].map((_, i) => i)} label={`사진 번호 ${no}`} />
      <small>{atDesk ? '안내데스크에서 이 번호로 받아 가세요' : compact ? '데스크에 말하면 다시 보여 드려요' : <>데스크에 이 번호를 말하면<br />다시 보여 드리고 더 뽑아 드려요</>}</small>
    </div>
  )
}

/** 결과 화면 맨 아래 — 처음 15초는 리모컨으로 닫히지 않는다(먼저 올라온 다음 팀이 눌러도) */
function ResultHint({ open, keyLabel }: { open: boolean; keyLabel: string }) {
  return open
    ? <p className="jc-hint"><kbd className="jc-key">{keyLabel}</kbd><span>다음 팀 시작</span></p>
    : <p className="jc-hint"><span>사진 번호 · QR 을 챙겨 주세요</span></p>
}

/** 맨 아래 빨간 줄 — 남은 시간 */
function Bar({ ratio }: { ratio: number }) {
  return <div className="jc-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, ratio))})` }} /></div>
}
