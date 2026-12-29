'use client'

// 관리자 창 「이 기기 설정」 — 프로그램과 상관없이 이 부스에만 쓰는 공통 설정(2026-12-09 사용자 지시).
//   부스 이름 · 카메라 · 배경음악 · 목소리 크기(밀대) · 돌아가는 시간 · 대기화면 시간 · 화면 크기 · 기기 점검 · 부스 앱 · 다시 불러오기.
//   값은 이 기기 localStorage(src/lib/booth/device-prefs.ts). 화면 크기만 부스 앱(config.json)에 저장된다.

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Camera, Mic, Music, RefreshCw, Stethoscope, Volume2 } from 'lucide-react'
import {
  BOOTH_NAME_MAX, IDLE_CHOICES, STANDBY_CHOICES, VOLUME_CHOICES, level, useDevicePrefs, writeDevicePrefs,
} from '@/lib/booth/device-prefs'
import { playTestTone } from '@/lib/booth/device-audio'
import { UpdateCheckButton } from '@/components/screen/UpdateCheck'
import { needsReinstall } from '@/lib/device-update'
import { saveFgSettings, useFgSettings } from '@/lib/funground/device-settings'

/** 부스 앱 화면 배율 선택지 — 큰 모니터일수록 키운다 (매장 1920x1080 모니터는 150%) */
const SCREEN_ZOOM_OPTIONS = [1, 1.25, 1.5, 1.75] as const

interface Cam { id: string; label: string }

async function listCameras(): Promise<Cam[]> {
  const read = async () => (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
  let cams = await read()
  // 카메라 권한 전에는 이름이 비어 있다 — 한 번 열었다 닫고 다시 읽는다
  if (cams.some((c) => !c.label)) {
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      s.getTracks().forEach((t) => t.stop())
      cams = await read()
    } catch { /* 권한 없음 — 번호로 보인다 */ }
  }
  return cams.map((c, i) => ({ id: c.deviceId, label: c.label || `카메라 ${i + 1}` }))
}

/**
 * 배경음악 · 목소리 크기 밀대 두 개(2026-12-29 사용자 지시 「이 기기 설정에서 배경음악과 목소리 음량을 슬라이드바로」).
 * 보이는 값 = 실제로 나는 크기(예전 「소리 크기」 × 각 밀대). 밀대를 움직이면 소리 크기는 100% 로 접고 두 값만 남긴다.
 * 배경음악 = 영상판 배경음악(stage-bgm.ts), 목소리 = 길잡이 대사 · 안내 목소리 · 효과음(device-audio.ts). 움직이는 대로 바로 들린다.
 */
function MixRow() {
  const prefs = useDevicePrefs()
  const music = level(prefs.volume * prefs.musicVolume, 1)
  const voice = level(prefs.volume * prefs.voiceVolume, 1)
  const save = (next: { music?: number; voice?: number }) => {
    try { writeDevicePrefs({ volume: 1, musicVolume: next.music ?? music, voiceVolume: next.voice ?? voice }) } catch { /* 저장 공간 없음 */ }
  }
  const slider = (label: string, icon: ReactNode, value: number, onChange: (v: number) => void, extra?: ReactNode) => (
    <div className="bad-mix">
      <span className="bad-mix-name">{icon} {label}</span>
      <input
        type="range" className="rt-range bad-mix-range" min={0} max={100} step={5} value={Math.round(value * 100)}
        aria-label={`${label} 크기`} aria-valuetext={value === 0 ? '끔' : `${Math.round(value * 100)}%`}
        onChange={(e) => onChange(Number(e.currentTarget.value) / 100)}
      />
      <output className="bad-mix-value">{value === 0 ? '끔' : `${Math.round(value * 100)}%`}</output>
      {extra ?? <span aria-hidden="true" />}
    </div>
  )
  return (
    <section className="bad-common-row bad-common-row--wide">
      <b><Volume2 size={20} aria-hidden="true" /> 소리 크기</b>
      {slider('배경음악', <Music size={18} aria-hidden="true" />, music, (v) => save({ music: v }))}
      {slider('목소리', <Mic size={18} aria-hidden="true" />, voice, (v) => save({ voice: v }),
        <button type="button" className="rt-btn bad-mix-test" onClick={playTestTone}>소리 시험</button>)}
      <span className="bad-note">움직이는 대로 바로 들려요. 목소리 밀대는 길잡이 대사 · 안내 목소리 · 효과음에, 배경음악 밀대는 화면에 깔린 음악에만 적용돼요. 이 기기에만 저장돼요.</span>
    </section>
  )
}

function CameraRow() {
  const prefs = useDevicePrefs()
  const [cams, setCams] = useState<Cam[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const load = useCallback(() => {
    setError(null)
    listCameras().then(setCams).catch(() => { setCams([]); setError('카메라 목록을 불러오지 못했어요.') })
  }, [])
  useEffect(() => { const t = window.setTimeout(load, 0); return () => window.clearTimeout(t) }, [load])

  // 고른 카메라 미리보기 — 어느 카메라인지 눈으로 확인(창을 닫거나 끄면 놓는다)
  useEffect(() => {
    if (!preview) return
    let stream: MediaStream | null = null
    let alive = true
    navigator.mediaDevices.getUserMedia({ video: prefs.cameraId ? { deviceId: { exact: prefs.cameraId } } : true, audio: false })
      .then((s) => {
        if (!alive) { s.getTracks().forEach((t) => t.stop()); return }
        stream = s
        if (videoRef.current) { videoRef.current.srcObject = s; void videoRef.current.play().catch(() => undefined) }
      })
      .catch(() => setError('이 카메라를 열지 못했어요. 다른 프로그램이 쓰고 있지 않은지, 케이블이 빠지지 않았는지 확인해 주세요.'))
    return () => { alive = false; stream?.getTracks().forEach((t) => t.stop()) }
  }, [preview, prefs.cameraId])

  const choose = (cam: Cam | null) => {
    try { writeDevicePrefs({ cameraId: cam?.id ?? '', cameraLabel: cam?.label ?? '' }); setError(null) } catch (e) { setError((e as Error).message) }
  }
  const missing = prefs.cameraId && cams !== null && !cams.some((c) => c.id === prefs.cameraId)

  return (
    <section className="bad-common-row bad-common-row--wide">
      <b><Camera size={20} aria-hidden="true" /> 카메라</b>
      <div className="bad-common-opts bad-common-opts--wrap">
        <button type="button" className="rt-choice" aria-pressed={!prefs.cameraId} onClick={() => choose(null)}>기본 카메라</button>
        {(cams ?? []).map((cam) => (
          <button key={cam.id} type="button" className="rt-choice" aria-pressed={prefs.cameraId === cam.id} onClick={() => choose(cam)}>{cam.label}</button>
        ))}
        {missing && <button type="button" className="rt-choice" aria-pressed="true" disabled>{prefs.cameraLabel || '고른 카메라'} (연결 끊김)</button>}
      </div>
      <div className="bad-common-tools">
        <button type="button" className="rt-btn" onClick={load}><RefreshCw size={18} aria-hidden="true" /> 목록 새로고침</button>
        <button type="button" className="rt-btn" aria-pressed={preview} onClick={() => setPreview((v) => !v)}>{preview ? '미리보기 끄기' : '미리보기'}</button>
      </div>
      {preview && <video ref={videoRef} className="bad-cam-preview" muted playsInline />}
      <span className="bad-note">
        {cams === null ? '카메라를 찾는 중…' : `카메라 ${cams.length}대가 연결돼 있어요. 다음 촬영부터 적용되고, 캐논 DSLR 이 연결돼 있으면 DSLR 을 먼저 써요.`}
        {missing ? ' 고른 카메라가 연결돼 있지 않아 다른 카메라로 찍어요.' : ''}
      </span>
      {error && <span className="bad-note bad-note--err" role="alert">{error}</span>}
    </section>
  )
}

function NameRow() {
  const prefs = useDevicePrefs()
  const [draft, setDraft] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const value = draft ?? prefs.name
  const save = () => {
    if (draft === null) return
    try { writeDevicePrefs({ name: draft }); setSaved(true); window.setTimeout(() => setSaved(false), 1500) } catch { /* 저장 공간 없음 */ }
    setDraft(null)
  }
  return (
    <section className="bad-common-row">
      <b>부스 이름</b>
      <div className="bad-common-tools">
        <input
          className="rt-field bad-common-name" value={value} maxLength={BOOTH_NAME_MAX} placeholder="예: 1번 부스 · 상암 왼쪽"
          onChange={(e) => setDraft(e.target.value)} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur() }}
        />
        {draft !== null && draft !== prefs.name && <button type="button" className="rt-btn rt-btn--primary" onClick={save}>저장</button>}
        {saved && <span className="bad-note">저장했어요</span>}
      </div>
      <span className="bad-note">관리자 창 제목과 통계에 보여요. 이 부스에만 저장돼요.</span>
    </section>
  )
}

/** 「이 기기 설정」의 줄 — 펀그라운드 별내 체험기처럼 일부만 쓰는 기기가 고른다(2026-12-18) */
export type DeviceRow = 'name' | 'volume' | 'mix' | 'camera' | 'auto' | 'idle' | 'standby' | 'zoom' | 'diag' | 'update' | 'reload'

export function DeviceCommon({ screenZoom, onZoom, appVersion, offline = false, rows, diagBack, children }: {
  screenZoom: number | null
  onZoom: (factor: number) => void
  appVersion: string | null
  /** 인터넷이 끊겨 있다 — 새로 받아 와야 하는 것(점검 화면 · 업데이트 · 다시 불러오기)은 끈다 */
  offline?: boolean
  /** 보일 줄(없으면 모두) */
  rows?: readonly DeviceRow[]
  /** 기기 점검 화면의 「돌아가기」 주소(없으면 /booth) */
  diagBack?: string
  /** 맨 아래에 더 붙일 줄(별내 체험기 「관리자 비밀번호」 등) */
  children?: ReactNode
}) {
  const prefs = useDevicePrefs()
  const set = (patch: Parameters<typeof writeDevicePrefs>[0]) => { try { writeDevicePrefs(patch) } catch { /* 저장 공간 없음 */ } }
  // 줄을 정하지 않은 포토부스 관리자 창은 「소리 크기」 단추 대신 밀대 두 개(mix). 별내 체험기는 rows 로 'volume' 을 고른다
  const show = (row: DeviceRow) => (rows ? rows.includes(row) : row !== 'volume')
  const fg = useFgSettings()
  return (
    <div className="bad-common rt-scroll">
      {show('name') && <NameRow />}
      {show('volume') && <section className="bad-common-row">
        <b><Volume2 size={20} aria-hidden="true" /> 소리 크기</b>
        <div className="bad-common-opts">
          {VOLUME_CHOICES.map((v) => (
            <button key={v} type="button" className="rt-choice" aria-pressed={prefs.volume === v} onClick={() => set({ volume: v })}>
              {v === 0 ? '음소거' : `${Math.round(v * 100)}%`}
            </button>
          ))}
          <button type="button" className="rt-btn" onClick={playTestTone}>소리 시험</button>
        </div>
        <span className="bad-note">길잡이 목소리 · 배경음악 · 효과음에 모두 바로 적용돼요.</span>
      </section>}
      {show('mix') && <MixRow />}
      {show('camera') && <CameraRow />}
      {/* 자동 촬영 — 별내 체험기와 같은 값(acscent-fg-device-settings-v1). TONE! · SKIN! · IDOL! · CHEESE! 등이 따른다(2026-12-23 사용자 결정 D4) */}
      {show('auto') && <section className="bad-common-row">
        <b><Camera size={20} aria-hidden="true" /> 자동 촬영</b>
        <div className="bad-common-opts">
          <button type="button" className="rt-choice" aria-pressed={fg.autoShot} onClick={() => saveFgSettings({ autoShot: true })}>켬</button>
          <button type="button" className="rt-choice" aria-pressed={!fg.autoShot} onClick={() => saveFgSettings({ autoShot: false })}>끔</button>
        </div>
        <span className="bad-note">켜면 손님이 화면을 똑바로 볼 때 셋을 세고 자동으로 찍어요(TONE! · SKIN! 은 혼자 섰을 때만). 끄면 「촬영하기」 단추로만 찍고, 바꾸면 바로 적용돼요.</span>
      </section>}
      {show('idle') && <section className="bad-common-row">
        <b>자동 복귀 시간</b>
        <div className="bad-common-opts">
          {IDLE_CHOICES.map((s) => (
            <button key={s} type="button" className="rt-choice" aria-pressed={prefs.idleSec === s} onClick={() => set({ idleSec: s })}>
              {s === 0 ? '기본' : `${s}초`}
            </button>
          ))}
        </div>
        <span className="bad-note">손님이 이 시간 동안 화면을 누르지 않으면 「계속할까요?」가 뜨고, 그래도 응답이 없으면 시작 화면으로 돌아가요. 기본은 프로그램 45초, 매장 화면 30초예요(편집 · QR 화면은 더 길게).</span>
      </section>}
      {show('standby') && <section className="bad-common-row">
        <b>대기화면 전환 시간</b>
        <div className="bad-common-opts">
          {STANDBY_CHOICES.map((s) => (
            <button key={s} type="button" className="rt-choice" aria-pressed={prefs.standbySec === s} onClick={() => set({ standbySec: s })}>
              {s === 0 ? '기본(1분)' : s < 60 ? `${s}초` : `${s / 60}분`}
            </button>
          ))}
        </div>
        <span className="bad-note">시작 화면에 손님이 없으면 이 시간 뒤 대기화면(한복 로봇 등)으로 바뀌어요. 대기화면이 있는 프로그램에만 적용돼요.</span>
      </section>}
      {show('zoom') && <section className="bad-common-row">
        <b>화면 크기</b>
        {screenZoom !== null ? (
          <div className="bad-common-opts">
            {SCREEN_ZOOM_OPTIONS.map((factor) => (
              <button key={factor} type="button" onClick={() => onZoom(factor)} aria-pressed={Math.abs(screenZoom - factor) < 0.01} className="rt-choice">
                {Math.round(factor * 100)}%
              </button>
            ))}
          </div>
        ) : <span className="bad-note">부스 앱에서만 바꿀 수 있어요. 지금은 브라우저에서 보고 있어요.</span>}
      </section>}
      {show('diag') && <section className="bad-common-row">
        <b><Stethoscope size={20} aria-hidden="true" /> 기기 점검</b>
        <button type="button" className="rt-btn" disabled={offline} onClick={() => window.location.assign(diagBack ? `/booth/diag?back=${encodeURIComponent(diagBack)}` : '/booth/diag')}>카메라 · 프린터 · 인터넷 점검 열기</button>
        <span className="bad-note">점검 화면 맨 위 「{diagBack ? '돌아가기' : '부스 화면으로'}」를 누르면 돌아와요.</span>
      </section>}
      {show('update') && <section className="bad-common-row">
        <b>앱 버전 · 업데이트</b>
        {offline ? <button type="button" className="rt-btn" disabled>인터넷이 연결되면 쓸 수 있어요</button> : <UpdateCheckButton />}
        <span className="bad-note">{appVersion && needsReinstall(appVersion) ? `앱 버전 ${appVersion} 은 자동 업데이트가 없는 예전 버전이에요. 위 단추를 누르면 다시 설치하는 방법이 나와요.` : appVersion ? `지금 앱 버전은 ${appVersion} 이에요. 실행할 때와 손님이 없을 때 자동으로 업데이트되고, 바로 하려면 위 단추를 눌러 주세요.` : '브라우저에서 보는 중'}</span>
      </section>}
      {show('reload') && <section className="bad-common-row">
        <b>화면 새로고침</b>
        <button type="button" className="rt-btn" disabled={offline} onClick={() => window.location.reload()}>새로고침</button>
        <span className="bad-note">화면이 멈추거나 이상할 때 눌러 주세요. 고른 프로그램과 설정은 그대로예요.</span>
      </section>}
      {children}
    </div>
  )
}
