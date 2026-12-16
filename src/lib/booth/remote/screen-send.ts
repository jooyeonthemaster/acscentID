'use client'

// 원격 조종 — 부스 실제 화면 영상 · 소리를 노트북으로(보내는 쪽). 2026-12-16 사용자: 「윈도우 포토부스 앱 화면을 맥의 관리자 페이지에서 녹화를 켜고 끄고, 녹화 파일도 거기서 보게」.
//   화면 복제(mirror-send)는 화면 마디를 다시 짓는 것이라 녹화용으로는 실제 화면과 다르고 소리가 없다 — 녹화할 때만 진짜 화면을 영상으로 보낸다.
//   노트북이 「화면 받기」를 보내면 켠다. 포토부스 앱(일렉트론 1.2.5~)은 묻지 않고 이 창 화면 · 소리를 준다(main.js setDisplayMediaRequestHandler).
//   크롬에서 연 부스는 손으로 누르지 않으면 브라우저가 막는다 — 그때는 오류를 노트북에 알린다.
//   보내기는 원격 연결(link.ts)이 새로 걸 때 이 흐름을 같이 싣는다.

export interface ScreenSendState {
  on: boolean
  /** 보내는 흐름 번호(MediaStream id) — 노트북이 카메라 흐름과 가른다 */
  id: string | null
  w: number
  h: number
  audio: boolean
  error: string
  starting: boolean
}

let stream: MediaStream | null = null
let state: ScreenSendState = { on: false, id: null, w: 0, h: 0, audio: false, error: '', starting: false }
const subs = new Set<() => void>()
const set = (patch: Partial<ScreenSendState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }

export const screenState = () => state
export const screenStream = () => stream
export const onScreen = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

const grab = () => navigator.mediaDevices.getDisplayMedia({
  video: { width: { max: 1920 }, height: { max: 1080 }, frameRate: { max: 30 } },
  // 부스 스피커는 그대로 울리게(녹화 때문에 부스 소리가 꺼지면 안 된다)
  audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints,
  preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude',
} as DisplayMediaStreamOptions)

export async function startScreen(): Promise<void> {
  if (stream || state.starting) return
  if (!navigator.mediaDevices?.getDisplayMedia) { set({ error: '이 부스 화면은 화면 보내기를 못 해요(포토부스 앱 1.2.5 이상에서 돼요).' }); return }
  set({ starting: true, error: '' })
  try {
    // 포토부스 앱은 처음엔 시스템 소리(스피커를 끄지 않음)로 준다 — 그게 안 되면 한 번 더 청해 창 소리로 받는다(main.js)
    const s = await grab().catch((cause) => { if ((cause as { name?: string })?.name === 'NotSupportedError') throw cause; return grab() })
    const v = s.getVideoTracks()[0]
    // 크기를 지키는 쪽(detail) — 'motion' 이면 망이 좁을 때 크기를 줄여 노트북 녹화가 깨진다(link.ts maintain-resolution 과 같은 뜻)
    if (v) { try { v.contentHint = 'detail' } catch { /* 옛 브라우저 */ } }
    v?.addEventListener('ended', () => stopScreen())
    stream = s
    const st = v?.getSettings() ?? {}
    set({ on: true, id: s.id, w: st.width ?? 0, h: st.height ?? 0, audio: s.getAudioTracks().length > 0, starting: false })
  } catch (cause) {
    const name = (cause as { name?: string })?.name
    set({
      starting: false,
      error: name === 'NotSupportedError' ? '부스의 포토부스 앱이 옛 버전이에요 — 부스 관리자 창 「업데이트 확인」으로 1.2.5 이상으로 올려 주세요.'
        : name === 'NotAllowedError' || name === 'InvalidStateError' ? '부스 브라우저가 화면 보내기를 막았어요 — 부스를 포토부스 앱(1.2.5 이상)으로 열어야 해요.'
          : `부스 화면을 잡지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.`,
    })
  }
}

export function stopScreen() {
  if (!stream) return
  const s = stream
  stream = null
  s.getTracks().forEach((t) => t.stop())
  set({ on: false, id: null, w: 0, h: 0, audio: false })
}
