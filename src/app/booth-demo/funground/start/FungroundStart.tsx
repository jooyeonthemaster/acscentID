'use client'

// 펀그라운드 체험기 시작 화면(프로그램 고르기) — 설치 기기(32인치 가로 터치스크린 1대, 2026-11-14 가로로 바뀜)의 첫 화면.
// 고른 프로그램은 이 화면 위, 같은 16:9 화면 칸에 띄워 연다(iframe — 부스 프로그램 · 노트북판 진단 · 펀그라운드 전용 화면 모두 가로).
// 위 왼쪽 「프로그램 고르기」로 돌아온다. 펀그라운드 전용 화면은 제 「처음으로」를 누르면 이 화면으로 돌아온다(postMessage 'fg:home').

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { FG_ACCENT, FG_H, FG_W, FgStage, fgAccentVars, useFgScale, useSearch, type FgProgramKey } from '@/components/funground/FgStage'
import { DEMO_CLEAN_KEY_PARAM, DEMO_CLEAN_VALUE } from '@/lib/demo-clean'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import {
  fungroundPlanPrograms, fungroundTargetHref,
  type FungroundPlan, type FungroundProgram, type FungroundTarget,
} from '@/lib/funground/demo'
import { useFgHiddenPrograms, visibleFgPrograms } from '@/lib/funground/device-programs'
import { countFgStat } from '@/lib/funground/stats'
import { startFgBeat, watchFgFrame } from '@/lib/funground/device-beat'
import { useFgSettings } from '@/lib/funground/device-settings'
import { useStageBgm } from '@/app/booth/programs/stage-bgm'
import { useFgBgmLevel } from '@/components/funground/fg-sound'
import { FgDeviceAdmin } from './FgDeviceAdmin'
import './start.css'

const subscribeNever = () => () => {}

interface Opened { program: FungroundProgram; target: FungroundTarget; src: string }

function readQuery(search: string) {
  const q = new URLSearchParams(search)
  // A안만(2026-12-07 — B안을 뺐다). 옛 주소 plan=b 도 A안으로
  const plan: FungroundPlan = 'a'
  const key = q.get('demo') === DEMO_CLEAN_VALUE ? q.get(DEMO_CLEAN_KEY_PARAM) ?? undefined : undefined
  // 설치 기기(부스 앱 · 캐논 카메라) — 여는 프로그램마다 camera=dslr 을 붙인다. 부스 앱 안이면 주소에 없어도 붙고, 카메라 브리지가 없으면 프로그램이 웹캠으로 넘어간다
  const camera = q.get('camera') ?? (getBoothShell() ? 'dslr' : null)
  // 별내 설치 기기(별내 전용 앱 — 2026-12-18): 관리자 창(오른쪽 아래 길게) · 프로그램 켜고 끄기. 브라우저 시험은 &device=1
  const device = Boolean(getBoothShell()) || q.get('device') === '1'
  return { plan, cleanKey: key, dslr: camera === 'dslr', device }
}

/** 시작 화면 배경음악(2026-12-23 사용자 지시) — ElevenLabs Music 한 곡을 이음매 없이 반복(원본 · 도구 design-review/funground-video/sound · tools/bgm-loop.sh).
 *  체험을 열면 1.5초에 걸쳐 꺼지고 그 체험 음악이 이어받는다. 관리자 창 「시작 화면 음악」 · 원격 관리에서 끄고 켠다(lib/funground/device-settings), 주소 &bgm=0 도 끈다 */
const LOBBY_BGM = '/assets/funground-video/lobby/bgm.m4a'

/** 프로그램 → 에디토리얼 강조색 키(a-color → color …) */
const fgKeyOf = (p: FungroundProgram): FgProgramKey => {
  const k = p.key.split('-')[1]
  // LATER! · CHEESE!(2026-12-05 추가 — 강조색 없는 네 컷)은 검정
  return k in FG_ACCENT ? (k as FgProgramKey) : 'start'
}

/** 타일 그림 — 영상판 길잡이가 그 프로그램 스튜디오 문 앞에 선 복도 장면(2026-12-07, 같은 복도 · 같은 구도). 영상 첫 장면 그림을 타일 비율로 뜬 것 */
const tilePhoto = (p: FungroundProgram) => `/assets/funground-video/tiles/${p.key.split('-')[1]}.webp`

/** 시작 화면 타일 아래 한 줄 — 무엇을 하는지(2026-12-17 UX 점검 2차 #23: 「AI 분석」 · 「AI 생성」은 아이가 알기 어려운 말). AI 표기는 프로그램마다 첫 화면 · 촬영 화면에 있다 */
const KIND_LINE: Record<string, string> = {
  color: '나에게 어울리는 색 찾기', next: '미래 직업 알아보기', fortune: '생일로 보는 나의 이야기', news: '20년 뒤 신문에 나오기', dream: '꿈의 직업 옷 입어 보기', cheese: '네 컷 사진 찍기',
}
const kindLine = (p: FungroundProgram) => KIND_LINE[p.key.split('-')[1]] ?? p.badges[0]

export function FungroundStart() {
  const search = useSearch()
  // 브라우저에서 그려졌는지 — 쿼리 없는 주소(/booth-demo/funground/start)는 search 가 '' 라 「아직 못 읽음」과 구별이 안 돼 빈 화면이었다(2026-12-08)
  const mounted = useSyncExternalStore(subscribeNever, () => true, () => false)
  const state = useMemo(() => (mounted ? readQuery(search) : null), [mounted, search])
  const [opened, setOpened] = useState<Opened | null>(null)
  const scale = useFgScale()
  const { lobbyBgm } = useFgSettings()
  useStageBgm(state && lobbyBgm && !opened ? LOBBY_BGM : null, false)
  useFgBgmLevel(true)

  const close = useCallback(() => setOpened(null), [])
  // 띄운 화면에도 제 DEMO 워터마크가 있다 — 이 화면 것은 그동안 숨겨 두 겹으로 깔리지 않게(start.css body.fgs-open)
  useEffect(() => {
    document.body.classList.toggle('fgs-open', Boolean(opened))
    return () => document.body.classList.remove('fgs-open')
  }, [opened])
  // 펀그라운드 전용 화면의 「처음으로」 → 이 시작 화면으로
  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data === 'fg:home') close()
    }
    window.addEventListener('message', onMessage)
    return () => window.removeEventListener('message', onMessage)
  }, [close])

  const allPrograms = useMemo(() => (state ? fungroundPlanPrograms(state.plan) : []), [state])
  // 원격 관리 신호(2026-12-21) — 설치 기기 키를 단 별내 기기에서만. 1분마다 상태 · 통계 · 문제를 보내고 원격 명령을 받는다(lib/funground/device-beat)
  const openedRef = useRef<Opened | null>(null)
  useEffect(() => { openedRef.current = opened }, [opened])
  const deviceKey = state?.device && state.cleanKey?.startsWith('dv-') ? state.cleanKey : undefined
  useEffect(() => {
    if (!deviceKey) return
    return startFgBeat({
      deviceKey,
      programs: fungroundPlanPrograms('a').map((p) => p.key),
      screen: () => openedRef.current?.program.key.split('-')[1] ?? 'start',
    })
  }, [deviceKey])
  const hidden = useFgHiddenPrograms()
  // 관리자 창에서 끈 체험은 설치 기기 시작 화면에서만 뺀다(데모 링크는 늘 모두)
  const programs = useMemo(() => (state?.device ? visibleFgPrograms(allPrograms, hidden) : allPrograms), [state, allPrograms, hidden])
  if (!state) return null
  const open = (program: FungroundProgram, target: FungroundTarget) => {
    // 별내 체험기 통계 — 시작(설치 기기에서만 센다, lib/funground/stats)
    countFgStat('start', program.key.split('-')[1])
    const src = fungroundTargetHref(target, state.cleanKey)
    // 모든 프로그램에 시작 화면에서 열렸음을 알린다(처음으로 · 무입력 → 시작 화면) — 전용 화면(FgStage) · 노트북판(FgPcFrame) · 부스(ProgramApp) 모두(2026-12-07)
    setOpened({ program, target, src: `${src}&from=start${state.dslr ? '&camera=dslr' : ''}` })
  }

  // 모든 프로그램을 시작 화면과 같은 자리 · 크기(16:9 화면 칸)에
  const frame: CSSProperties = { width: FG_W * scale, height: FG_H * scale, left: '50%', top: '50%', transform: 'translate(-50%, -50%)' }


  return (
    <>
      {/* 고를 단계가 없는 첫 화면 — 위 막대 01 02 03 은 숨긴다(UX 점검 #18) */}
      <FgStage className="fgs" program="start">
        <section className="fgs-hero">
          <div className="fge-labelrow"><span className="fge-label">사진으로 노는 체험 {programs.length}가지</span></div>
          <h1 className="fge-head fge-head--xl">오늘은 뭐 하고<br /><u>놀아 볼까?</u></h1>
          <p className="fge-lead">하고 싶은 체험을 눌러 주세요</p>
        </section>
        <ul className="fgs-grid" data-count={programs.length}>
          {programs.map((p) => {
            const fg = fgKeyOf(p)
            return (
              <li key={p.key} style={fgAccentVars(fg)}>
                <button type="button" className="fgs-tile" onClick={() => open(p, p.targets[0])}>
                  <span className="fgs-photo fge-grain">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={tilePhoto(p)} alt="" onError={(e) => { e.currentTarget.style.visibility = 'hidden' }} />
                  </span>
                  <span className="fgs-text">
                    <span className="fgs-tag">{p.tag}</span>
                    <b>{p.name}</b>
                    <span className="fgs-kind">{kindLine(p)}</span>
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </FgStage>

      {opened && (
        <div className="fgs-overlay">
          <iframe
            key={opened.src}
            src={opened.src}
            title={opened.program.name}
            style={frame}
            allow="camera; microphone; fullscreen; clipboard-write"
            onLoad={deviceKey ? (e) => watchFgFrame(e.currentTarget, opened.program.key.split('-')[1]) : undefined}
          />
          {/* 「프로그램 고르기」 겹침 단추는 뺐다(2026-12-07 — 영상 칸 · 대사판 · 작은 창을 가렸다). 6종 모두 제 「처음으로」 · 무입력이 이 화면으로 돌아온다(fg:home) */}
        </div>
      )}
      {state.device && <FgDeviceAdmin programs={allPrograms} deviceKey={deviceKey} onOpen={close} />}
    </>
  )
}
