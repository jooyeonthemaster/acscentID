'use client'

// 펀그라운드 별내 체험기(앱)의 시작 화면이 iframe 으로 연 프로그램도 이 기기 소리 크기(관리자 창 「이 기기 설정」)를 따른다(2026-12-18).
// 프로그램 화면은 데모 주소라 BoothAdminLayer 가 소리 크기를 걸지 않는다 — 시작 화면에서 열렸고(from=start) 바깥 창이 앱일 때만 여기서 건다.
// 길잡이 영상(FgVideo)이 모듈을 불러올 때 한 번 — 소리를 만들기 전이다.

import { installDeviceAudio } from '@/lib/booth/device-audio'
import { getBoothShell } from '@/lib/photobooth/booth-shell'

if (typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(window.location.search).get('from') === 'start' && getBoothShell()) {
  installDeviceAudio()
}
