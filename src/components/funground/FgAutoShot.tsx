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
import { useFgSettings } from '@/lib/funground/device-settings'
import { fgSay } from './fg-sound'
import './fg-auto-shot.css'
import './fg-cta.css'

/** look: 정면을 기다림 · ok: 정면(곧 찍힘) · many: 둘 이상이 섬(solo 일 때 — 안 찍음) */
export type FgAutoState = 'look' | 'ok' | 'many'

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

/** 얼굴 점(0~1 비율)과 자세 행렬로 「정면」인지 — 시험(__tests__/fg-auto-shot.test.ts)과 같이 쓴다 */
export function isFrontal(marks: Pt[], frame: { w: number; h: number }, matrix: ArrayLike<number> | null): boolean {
  const px = marks.map((q) => ({ x: q.x * frame.w, y: q.y * frame.h, z: (q.z ?? 0) * frame.w }))
  const faceW = Math.hypot(px[454].x - px[234].x, px[454].y - px[234].y)
  if (faceW < frame.w * MIN_FACE) return false
  const cx = (px[234].x + px[454].x) / 2 / frame.w
  if (cx < CENTER[0] || cx > CENTER[1]) return false
  const pose = poseOf(px, matrix)
  return Math.abs(pose.yaw) <= LIMIT.yaw && Math.abs(pose.pitch) <= LIMIT.pitch && Math.abs(pose.roll) <= LIMIT.roll
}

/** 같이 선 사람으로 치는 얼굴 — 가장 큰 얼굴 너비의 이만큼 이상(뒤로 지나가는 사람은 빼고) */
const PEER = 0.55

/** 얼굴 점 목록 → 화면 앞에 선 사람 수(MIN_FACE 보다 작은 얼굴 · 가장 큰 얼굴의 PEER 배보다 작은 얼굴은 빼고) */
function peopleOf(faces: { x: number }[][], w: number): number {
  const sizes = faces.map((f) => Math.abs(f[454].x - f[234].x) * w).filter((s) => s >= w * MIN_FACE)
  const big = Math.max(0, ...sizes)
  return sizes.filter((s) => s >= big * PEER).length
}

/**
 * 찍은 사진 속 사람 수(2026-12-23 어사이드 점검 D9 · B17 — SKIN! 은 서버에 보내기 전에, TONE! 은 첫 컷에서 얼굴이 없으면 바로 알리려고).
 * 얼굴 모델을 못 불러오면 null(그때는 막지 않는다)
 */
export async function countPeople(pic: HTMLCanvasElement): Promise<number | null> {
  try {
    const engine = await loadVision('faces')
    const work = document.createElement('canvas')
    const k = Math.min(1, 640 / Math.max(pic.width, pic.height))
    work.width = Math.round(pic.width * k); work.height = Math.round(pic.height * k)
    work.getContext('2d')!.drawImage(pic, 0, 0, work.width, work.height)
    return peopleOf(engine.detect(work).faceLandmarks, work.width)
  } catch (cause) {
    console.warn('[booth] 얼굴 확인을 못 했어요(그대로 진행):', cause)
    return null
  }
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
export function useFgAutoShot({ armed, source, onShoot, solo = false }: {
  /** 카메라가 켜져 있고, 세는 중 · 찍는 중이 아니고, 손님이 촬영 화면을 보고 있을 때 */
  armed: boolean
  /** 지금 미리보기 — 웹캠 video 또는 캐논 라이브뷰 canvas */
  source: () => HTMLVideoElement | HTMLCanvasElement | null
  onShoot: () => void
  /** 혼자 찍어야 정확한 프로그램(TONE! · SKIN!) — 둘 이상이 서 있으면 「한 명만」 안내만 하고 찍지 않는다(2026-12-23 사용자 결정 D8) */
  solo?: boolean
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
        try {
          // 긴 변 480 으로 줄여서 본다(관상 face-track 과 같음)
          const k = 480 / Math.max(w, h)
          work.width = Math.round(w * k); work.height = Math.round(h * k)
          work.getContext('2d')!.drawImage(src, 0, 0, work.width, work.height)
          const found = engine.detect(work)
          let pick = -1, best = 0
          found.faceLandmarks.forEach((f, i) => { const s = Math.abs(f[454].x - f[234].x); if (s > best) { best = s; pick = i } })
          many = solo && peopleOf(found.faceLandmarks, work.width) > 1
          if (pick >= 0 && !many) frontal = isFrontal(found.faceLandmarks[pick], { w: work.width, h: work.height }, found.facialTransformationMatrixes?.[pick]?.data ?? null)
        } catch { /* 한 번 놓쳐도 다음에 */ }
        const now = performance.now()
        // 손님이 카메라 칸을 못 보는 동안(길잡이 창이 덮음 · 장면 이동 중)은 안내도 숨긴다 — 덮인 채 「좋아요! 그대로 있으면 찍혀요」가
        // 떠서 가려진 채로 세는 것처럼 보였다(2026-12-20 별내 실기 NEXT!). 세기는 칸이 드러난 뒤부터라 그대로
        const visible = onScreen(src)
        setState(!visible ? null : many ? 'many' : frontal ? 'ok' : 'look')
        if (visible) shownAt ||= now
        else shownAt = 0
        if (!frontal || !shownAt || now - shownAt < WARMUP_MS) since = 0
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
  }, [live, solo])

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

/** 안내 줄과 길잡이 작은 창 사이 틈(px) */
const LIFT_GAP = 14

/**
 * 카메라 칸 아래쪽 가운데 안내 한 줄 — 정면이면 초록, 아니면 빨강(2026-12-20 사용자 지시: 아래로 옮기고 색으로 좋은 구도를 알려 주기).
 * 위쪽에 두면 얼굴 · 머리 자리를 가려서 아래로 옮겼다. 아래 왼쪽에는 길잡이 작은 창(.fgv-win)이 있어, 겹치면 그 창 바로 위까지 올린다(--fg-auto-lift)
 */
export function FgAutoHint({ state }: { state: FgAutoState | null }) {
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
      {state === 'ok' ? '좋아요! 그대로 있으면 찍혀요' : state === 'many' ? '한 명만 화면 앞에 서 주세요' : '화면을 똑바로 보면 자동으로 찍혀요'}
    </p>
  )
}
