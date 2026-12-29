'use client'

// 별내 촬영 자동 셔터(2026-12-18 사용자 지시: 화면 정면을 바라보면 자동으로 찍히게) — 6종(COLOR! · NEXT! · FORTUNE! · NEWS! · DREAM! · CHEESE!) 공통.
// 카메라가 켜진 촬영 화면에서 미리보기를 초당 몇 번 MediaPipe 얼굴 모델(kx-vision 'faces', 기기 안)에 넣어, 가장 큰 얼굴이
// 화면 가운데쯤에서 카메라를 정면으로 보고(고개 돌림 · 숙임 · 기울임이 작다) 1초 이어지면 촬영하기를 누른 것과 같이 5초(FG_SHOT_COUNT_S)를 세고 찍는다. 이 기기 설정 「자동 촬영」을 끄면 단추로만 찍는다(2026-12-21).
// 카메라 칸이 보이기 시작한 뒤 4.2초는 기다린다(손님이 화면을 볼 틈 — 영상판은 길잡이가 도착해 카메라 칸이 드러난 뒤부터). 촬영하기 단추는 그대로 둔다 — 얼굴 모델을 못 불러와도 단추로 찍는다.
// 관상(face-track.tsx)처럼 타원 · 표정까지 따지지 않는다 — 웃어도 · 여럿이어도 찍힌다.

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FaceLandmarker } from '@mediapipe/tasks-vision'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { poseOf, type Pt } from '@/lib/booth/programs/face-measure'
import { faceShare, frameHead, FULL, headFit, visibleBox, type Frame } from '@/lib/booth/programs/face-fit'
import { useFgSettings } from '@/lib/funground/device-settings'
import { fgSay } from './fg-sound'
import './fg-auto-shot.css'
import './fg-cta.css'

/** look: 정면을 기다림 · ok: 정면(곧 찍힘) · many: 둘 이상이 섬(solo 일 때 — 안 찍음) · back: 뒤로 · side: 가운데로 · none: 얼굴이 안 보임(뒤 셋은 cell 일 때만 — 안 찍음) */
export type FgAutoState = 'look' | 'ok' | 'many' | 'back' | 'side' | 'none'

/** 카메라 칸이 보이기 시작한 뒤 이만큼은 찍지 않는다(손님이 화면을 볼 틈) — 1.2초 → 4.2초(2026-12-23 사용자 지시 「시작이 너무 빠르다, 3초쯤 뒤에」) */
const WARMUP_MS = 4200
/** 정면이 이만큼 이어지면 찍는다 */
const HOLD_MS = 1000
/** 정면으로 보는 각도(도) — 찍은 뒤 다시 찍기를 권하는 기준(face-measure GATE 12 · 15 · 12)보다 조금 넉넉히 */
const LIMIT = { yaw: 15, pitch: 18, roll: 15 }
/** 얼굴 너비 ÷ 화면 너비 — 이보다 작으면 뒤로 지나가는 사람으로 본다 */
const MIN_FACE = 0.06
/** 얼굴 가운데가 화면 가로 이 안에 — 미리보기 칸은 가운데를 잘라 보여 준다 */
const CENTER = [0.18, 0.82] as const

interface Rule { pitch: number; minFace: number; center: readonly [number, number] }
const WHOLE: Rule = { pitch: LIMIT.pitch, minFace: MIN_FACE, center: CENTER }
/** 보이는 칸 안에서만 볼 때(cell) — 화면이 카메라 바로 아래라 고개 숙임은 넉넉히. 칸에서 이보다 작은 얼굴(2m 쯤 뒤)은 지나가는 사람. 좌우는 headFit 이 본다 */
const CELL: Rule = { pitch: 24, minFace: 0.11, center: [0, 1] }
/** 칸 높이에서 얼굴이 이보다 크면 화면을 누르던 자리에 붙어 서 있는 것(약 80cm 안) — 찍기 전 기다리는 동안 「한 걸음 뒤로」 */
const CLOSE = 0.28

/** 얼굴 점(0~1 비율)과 자세 행렬로 「정면」인지 — 시험(__tests__/fg-auto-shot.test.ts)과 같이 쓴다 */
export function isFrontal(marks: Pt[], frame: { w: number; h: number }, matrix: ArrayLike<number> | null, rule: Rule = WHOLE): boolean {
  const px = marks.map((q) => ({ x: q.x * frame.w, y: q.y * frame.h, z: (q.z ?? 0) * frame.w }))
  const faceW = Math.hypot(px[454].x - px[234].x, px[454].y - px[234].y)
  if (faceW < frame.w * rule.minFace) return false
  const cx = (px[234].x + px[454].x) / 2 / frame.w
  if (cx < rule.center[0] || cx > rule.center[1]) return false
  const pose = poseOf(px, matrix)
  return Math.abs(pose.yaw) <= LIMIT.yaw && Math.abs(pose.pitch) <= rule.pitch && Math.abs(pose.roll) <= LIMIT.roll
}

/** 같이 선 사람으로 치는 얼굴 — 가장 큰 얼굴 너비의 이만큼 이상(뒤로 지나가는 사람은 빼고) */
const PEER = 0.55

/** 얼굴 점 목록 → 화면 앞에 선 사람 수(MIN_FACE 보다 작은 얼굴 · 가장 큰 얼굴의 PEER 배보다 작은 얼굴은 빼고) */
function peopleOf(faces: { x: number }[][], w: number): number {
  const sizes = faces.map((f) => Math.abs(f[454].x - f[234].x) * w).filter((s) => s >= w * MIN_FACE)
  const big = Math.max(0, ...sizes)
  return sizes.filter((s) => s >= big * PEER).length
}

/** framePerson 이 돌려주는 가장 큰 높이 — 화면 · 인화 · AI 에 넉넉하다(tone-print crop34 와 같음) */
const FRAME_H = 1440
/** 얼굴 모델을 이만큼까지만 기다린다 — 첫 손님 때 내려받기가 멈추면 「찰칵! 사진을 받고 있어요」에서 못 나왔다 */
const MODEL_WAIT_MS = 6000
/** 잘라 낸 사진의 높이가 이보다 작아지게는 당기지 않는다 · 가장 크게 2배 */
const FRAME_MIN_H = 640

/**
 * 찍은 사진에서 가장 큰 얼굴 한 명을 찾아 알맞은 크기로 자른다(2026-12-23 사용자 지시 「한 명을 따라가게」) — TONE! · SKIN! · IDOL!.
 * 손님은 한 걸음 뒤(약 1m)에 서서 얼굴이 작게 찍히고, 키에 따라 위아래로 치우친다. 캐논은 셔터가 늦어서 미리보기가 아니라 찍은 사진에서 다시 찾는다.
 * aspect: 손님이 본 칸의 너비 ÷ 높이(그 밖은 버린다) · head: 머리가 차지할 높이 · last: 얼굴을 못 찾으면(손으로 가림) 쓸 앞 컷의 자리.
 * people 은 칸 안에 선 사람 수(2026-12-23 어사이드 점검 D9 · B17) — 얼굴 모델을 못 불러오면 null(그때는 막지 않고 칸 그대로)
 */
export async function framePerson(still: HTMLCanvasElement, { aspect, head, last = FULL }: { aspect: number; head: number; last?: Frame }): Promise<{ pic: HTMLCanvasElement; people: number | null; frame: Frame }> {
  const seen = visibleBox(still.width, still.height, aspect)
  const cut = (f: Frame, maxH: number) => {
    const w = seen.w * f.s, h = seen.h * f.s, k = Math.min(1, maxH / h)
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k)
    const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'
    g.drawImage(still, seen.x + seen.w * f.x, seen.y + seen.h * f.y, w, h, 0, 0, c.width, c.height)
    return c
  }
  let frame = last, people: number | null = null
  try {
    const engine = await Promise.race([loadVision('faces'), new Promise<never>((_, reject) => { window.setTimeout(() => reject(new Error('얼굴 모델을 아직 못 받았어요')), MODEL_WAIT_MS) })])
    const work = cut(FULL, 640)
    const faces = engine.detect(work).faceLandmarks
    people = peopleOf(faces, work.width)
    const width = (m: Pt[]) => Math.abs(m[454].x - m[234].x)
    const main = faces.reduce<Pt[] | null>((best, m) => (!best || width(m) > width(best) ? m : best), null)
    if (main && people) frame = frameHead(main, head, Math.max(1, Math.min(2, seen.h / FRAME_MIN_H)))
  } catch (cause) {
    console.warn('[booth] 얼굴 확인을 못 했어요(그대로 진행):', cause)
  }
  return { pic: cut(frame, FRAME_H), people, frame }
}

/**
 * 손님이 카메라 칸을 지금 볼 수 있나 — 영상판은 길잡이 영상이 촬영 장면에 도착해 카메라 칸이 뜬 뒤부터 잰다.
 * - 별내 화면 · DREAM! · NEXT! · COLOR!(FgVideo): 장면을 옮기는 동안 html[data-fgv-moving], 그리고 길잡이 창(.fgv-win)이 카메라 칸을 덮고 있으면
 *   (NEXT! 은 도착한 뒤 1.8초 지나 작은 창으로 줄어야 카메라가 보인다) 아직 아니다. 작은 창이 칸 모서리를 조금 덮는 것은 괜찮다
 * - CHEESE!(.pg[data-cheese]) · TONE!(data-tone) · SKIN!(data-skin) · IDOL! 영상판(data-idol) · 그 밖의 부스 영상판(.pg[data-video]): 도착(data-arrived) 뒤에 패널이 뜬다
 */
function onScreen(src: HTMLElement): boolean {
  if (document.hidden || document.documentElement.hasAttribute('data-fgv-moving')) return false
  if (document.querySelector('.pg:is([data-video], [data-cheese], [data-tone], [data-skin], [data-idol]):not([data-arrived])')) return false
  // 롯데 사주 + 손금 — 도착 뒤 길잡이 대사 동안(ProgramApp data-hold, 2026-12-26). 다른 화면에는 이 표시가 없다
  if (document.querySelector('.pg[data-hold]')) return false
  const cam = src.getBoundingClientRect()
  const area = cam.width * cam.height
  if (!area) return false
  for (const win of document.querySelectorAll<HTMLElement>('.fgv:not([data-gone]) .fgv-win')) {
    const r = win.getBoundingClientRect()
    const overlap = Math.max(0, Math.min(r.right, cam.right) - Math.max(r.left, cam.left)) * Math.max(0, Math.min(r.bottom, cam.bottom) - Math.max(r.top, cam.top))
    if (overlap > area * 0.3 && getComputedStyle(win).visibility !== 'hidden') return false
  }
  return true
}

/**
 * armed 인 동안 얼굴을 보다가 정면이 이어지면 onShoot 을 한 번 부른다. 다시 부르려면 armed 가 꺼졌다 켜져야 한다
 * (셋을 세는 동안 · 찍은 사진을 보는 동안 꺼진다). 돌려주는 값은 안내 글(FgAutoHint)용 — 꺼져 있으면 null
 */
export function useFgAutoShot({ armed, source, onShoot, solo = false, cell = false, warmupMs = WARMUP_MS }: {
  /** 카메라가 켜져 있고, 세는 중 · 찍는 중이 아니고, 손님이 촬영 화면을 보고 있을 때 */
  armed: boolean
  /** 지금 미리보기 — 웹캠 video 또는 캐논 라이브뷰 canvas */
  source: () => HTMLVideoElement | HTMLCanvasElement | null
  onShoot: () => void
  /** 혼자 찍어야 정확한 프로그램(TONE! · SKIN!) — 둘 이상이 서 있으면 「한 명만」 안내만 하고 찍지 않는다(2026-12-23 사용자 결정 D8) */
  solo?: boolean
  /** TONE! · SKIN! · IDOL!(2026-12-23 사용자 지시) — 손님에게 보이는 칸 안에서만 얼굴을 찾는다(칸 밖 일행은 무시 · 멀리서도 찾음).
   *  처음에는 「한 걸음 뒤로」를 띄우고, 머리나 턱이 잘리면 찍지 않는다. 끄면 예전 그대로(별내) */
  cell?: boolean
  /** 칸이 보인 뒤 찍지 않는 시간(ms, 기본 WARMUP_MS) — 롯데 사주 + 손금은 도착 뒤 2.5초(data-hold)를 이미 기다리니 1초(2026-12-29 어사이드 3차 2-2) */
  warmupMs?: number
}): FgAutoState | null {
  // 이 기기 설정 「자동 촬영」이 꺼져 있으면 얼굴을 보지 않는다 — 안내 줄도 없다(촬영하기 단추로만)
  const on = useFgSettings().autoShot
  const live = armed && on
  const [state, setState] = useState<FgAutoState | null>(null)
  const shootRef = useRef(onShoot)
  const sourceRef = useRef(source)
  useEffect(() => { shootRef.current = onShoot; sourceRef.current = source })

  useEffect(() => {
    if (!live) return
    let alive = true, timer = 0, since = 0, shownAt = 0
    let engine: FaceLandmarker | null = null
    const work = document.createElement('canvas')
    loadVision('faces').then((made) => { if (alive) engine = made }).catch((cause) => console.warn('[funground] 자동 촬영 — 얼굴 모델을 불러오지 못했어요(촬영하기 단추로 찍어요):', cause))

    const tick = () => {
      if (!alive) return
      let delay = 150
      const src = sourceRef.current()
      const w = !src ? 0 : src instanceof HTMLVideoElement ? src.videoWidth : src.width
      const h = !src ? 0 : src instanceof HTMLVideoElement ? src.videoHeight : src.height
      if (engine && src && w && h && !(src instanceof HTMLVideoElement && src.readyState < 2)) {
        const t0 = performance.now()
        let frontal = false, many = false
        let marks: Pt[] | null = null
        try {
          // 긴 변 480 으로 줄여서 본다(관상 face-track 과 같음)
          const box = src.getBoundingClientRect()
          const part = cell ? visibleBox(w, h, box.width / box.height) : { x: 0, y: 0, w, h }
          const k = 480 / Math.max(part.w, part.h)
          work.width = Math.round(part.w * k); work.height = Math.round(part.h * k)
          work.getContext('2d')!.drawImage(src, part.x, part.y, part.w, part.h, 0, 0, work.width, work.height)
          const found = engine.detect(work)
          let pick = -1, best = 0
          found.faceLandmarks.forEach((f, i) => { const s = Math.abs(f[454].x - f[234].x); if (s > best) { best = s; pick = i } })
          many = solo && peopleOf(found.faceLandmarks, work.width) > 1
          if (pick >= 0 && !many) frontal = isFrontal(found.faceLandmarks[pick], { w: work.width, h: work.height }, found.facialTransformationMatrixes?.[pick]?.data ?? null, cell ? CELL : WHOLE)
          if (pick >= 0) marks = found.faceLandmarks[pick]
        } catch { /* 한 번 놓쳐도 다음에 */ }
        const now = performance.now()
        // 손님이 카메라 칸을 못 보는 동안(길잡이 창이 덮음 · 장면 이동 중)은 안내도 숨긴다 — 덮인 채 「좋아요! 그대로 있으면 찍혀요」가
        // 떠서 가려진 채로 세는 것처럼 보였다(2026-12-20 별내 실기 NEXT!). 세기는 칸이 드러난 뒤부터라 그대로
        const visible = onScreen(src)
        let next: FgAutoState = many ? 'many' : frontal ? 'ok' : 'look'
        if (cell && !many) {
          const fit = marks ? headFit(marks) : 'ok'
          if (fit !== 'ok') { next = fit; frontal = false }
          // 방금 화면을 누른 손님은 붙어 서 있다 — 찍기 전 기다리는 동안 물러나게
          else if ((!shownAt || now - shownAt < warmupMs) && (!marks || faceShare(marks) > CLOSE)) next = 'back'
          else if (!marks) next = 'none'
        }
        setState(!visible ? null : next)
        if (visible) shownAt ||= now
        else shownAt = 0
        if (!frontal || !shownAt || now - shownAt < warmupMs) since = 0
        else since ||= now
        if (since && now - since >= HOLD_MS) {
          alive = false
          shootRef.current()
          return
        }
        // 느린 기기는 덜 자주 — 한 번 보는 데 걸린 시간의 두 배는 쉰다
        delay = Math.max(120, (performance.now() - t0) * 2)
      }
      timer = window.setTimeout(tick, delay)
    }
    timer = window.setTimeout(tick, 0)
    return () => { alive = false; window.clearTimeout(timer); setState(null) }
  }, [live, solo, cell, warmupMs])

  // 카메라 칸이 처음 드러나면 길잡이가 「정면을 바라보면 자동으로 찍혀요.」(2026-12-22 사용자 지시) — 자동 촬영이 켜져 있을 때만 · 한 손님에게 한 번 ·
  // 하던 말(창가 안내 등)은 끊지 않고 끝난 뒤에. 소리를 켠 프로그램만(fg-sound)
  const seen = live && state !== null
  //   0.7초 뒤에 — 같은 때 도착 대사(CHEESE! 온유 자막 등)가 시작되면 그 말이 먼저 나오고 이 말은 줄을 서게
  useEffect(() => {
    if (!seen) return
    const t = window.setTimeout(() => fgSay('auto-shot', { once: true, after: true }), 700)
    return () => window.clearTimeout(t)
  }, [seen])

  return live ? state : null
}

/** wait: 셋을 다 세고 사진을 기다리는 동안 — 캐논은 셔터를 누르고 사진이 오기까지 4초쯤이라 숫자 1 이 멈춘 듯 보였다(2026-12-23) */
const HINT: Record<FgAutoState | 'wait', string> = {
  look: '화면을 똑바로 보면 자동으로 찍혀요',
  ok: '좋아요! 그대로 있으면 찍혀요',
  many: '한 명만 화면 앞에 서 주세요',
  back: '한 걸음 뒤로 서 주세요',
  side: '화면 가운데로 와 주세요',
  none: '화면에 얼굴이 다 보이게 서 주세요',
  wait: '찰칵! 사진을 받고 있어요',
}

/** 안내 줄과 길잡이 작은 창 사이 틈(px) */
const LIFT_GAP = 14

/**
 * 카메라 칸 아래쪽 가운데 안내 한 줄 — 정면이면 초록, 아니면 빨강(2026-12-20 사용자 지시: 아래로 옮기고 색으로 좋은 구도를 알려 주기).
 * 위쪽에 두면 얼굴 · 머리 자리를 가려서 아래로 옮겼다. 아래 왼쪽에는 길잡이 작은 창(.fgv-win)이 있어, 겹치면 그 창 바로 위까지 올린다(--fg-auto-lift)
 */
export function FgAutoHint({ state }: { state: FgAutoState | 'wait' | null }) {
  const ref = useRef<HTMLParagraphElement>(null)
  const shown = Boolean(state)
  useLayoutEffect(() => {
    const el = ref.current
    if (!shown || !el) return
    let lift = 0
    const fit = () => {
      const r = el.getBoundingClientRect()
      // 올리기 전 아래 끝 — 지금 올라가 있는 만큼(움직이는 중이면 그 순간 값)을 transform 에서 읽어 되돌린다. 화면 배율(노트북판)도 맞춘다
      const ty = new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform).m42
      const zoom = el.offsetHeight ? r.height / el.offsetHeight : 1
      const base = r.bottom - ty * zoom
      let need = 0
      for (const win of document.querySelectorAll<HTMLElement>('.fgv:not([data-gone]) .fgv-win')) {
        const w = win.getBoundingClientRect()
        if (!w.width || getComputedStyle(win).visibility === 'hidden') continue
        if (r.left < w.right + LIFT_GAP * zoom && r.right > w.left - LIFT_GAP * zoom && base > w.top - LIFT_GAP && base - r.height < w.bottom) need = Math.max(need, (base - (w.top - LIFT_GAP)) / zoom)
      }
      if (Math.abs(need - lift) < 1) return
      lift = need
      el.style.setProperty('--fg-auto-lift', `${Math.round(lift)}px`)
    }
    fit()
    // 작은 창은 장면을 옮길 때 움직이고 화면 크기도 바뀐다 — 가볍게 자주 다시 잰다
    const timer = window.setInterval(fit, 250)
    window.addEventListener('resize', fit)
    return () => { window.clearInterval(timer); window.removeEventListener('resize', fit) }
  }, [shown])
  if (!state) return null
  return (
    <p ref={ref} className="fg-auto" data-state={state} aria-live="polite">
      <i aria-hidden="true" />
      {HINT[state]}
    </p>
  )
}
