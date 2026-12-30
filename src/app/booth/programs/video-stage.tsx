'use client'
/* eslint-disable @next/next/no-img-element -- 장면 그림(조각 영상의 첫 · 끝 프레임, 최적화할 원격 그림이 아니다) */
// 부스 영상판(주소 &lab=video) — 화면 뒤에 길잡이 인물이 나오는 영상을 깐다(2026-11-18 사용자 지시: 관상 · 사주를 영상을 만들어 넣는 형식으로).
// 짜임은 .claude/skills/kiosk-video-flow(키오스크 SIP! 영상판 SipMotion.tsx 와 같은 재생기):
//   장면마다 조각 영상 — hi-<장면>(도착 인사 4초, 한 번) · idle-<장면>-N(대기 4초 × idles 가지, 무작위로 이어 틀기).
//   장면 사이는 이동 영상(첫 프레임 = 떠나는 장면 그림, 끝 = 도착 장면 그림) — 인물은 사라지지 않고 화면 밖으로 걸어 나가고 걸어 들어온다.
//   모든 조각의 첫 · 끝 프레임이 그 장면 그림이라 어느 조각 끝에서든 다음 조각으로 이음매 없이 붙는다.
//   버튼을 누르면 지금 조각을 끝까지 튼다(남은 몫이 길면 조금 빨리 — 4초 조각이면 길어도 2초) → 이동 영상 → 도착 장면 인사.
//   [앞 · 지금 · 다음] 세 겹 — 다음 조각을 미리 받아 두고 첫 프레임이 실제로 그려진 뒤에야 보인다. 넘김은 영상이 끝날 때(ended), 타이머는 안전장치만.
//   결과 장면에는 손님 초상을 영상 속 빈 족자 비단에 '그린다'(frame — 1920×1080 기준 px, SilkArt): 프레임마다 지금 보이는 영상의 비단 부분만 골라
//   (크림색 비단 = 그림, 손가락 · 소매 = 영상 그대로) 초상에 비단의 빛 · 그림자를 곱한다 — 스티커처럼 떠 보이지 않게(2026-11-18 사용자 지시).
// 프로그램별 영상 계획은 VIDEO_PLANS, 화면 덧칠은 video-stage.css. 그림 · 영상은 public/assets/booth-programs/<프로그램>-video.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import type { ProgramId } from '@/lib/booth/programs/catalog'
import { keptUrl } from './kept-files'
import { useMirrorUnder } from './mirror-under'
import { useStageBgm } from './stage-bgm'
import './video-stage.css'

/** 이동 영상 — out: 인물이 화면 밖으로 다 나간 초, in: 들어오기 시작하는 초(둘 다 len 이면 걷는 빠르기로 내내), walk: 걷는 앞뒤 빠르기 */
export type Move = { src: string; out: number; in: number; len: number; walk?: number
  /** 붉은 막으로 넘기기(초) — 이동 영상 위로 양옆 막(curtain-left · right.webp)이 이만큼에 걸쳐 닫히면 영상을 끝까지 틀지 않고 도착 장면으로,
   *  막 뒤에서 도착 조각이 그려지면 막이 열린다. 이동 영상 끝이 도착 그림과 안 맞을 때(롯데 거울 → 영사기, 2026-12-29 「그전 영상과 잘 안 붙어」) */
  curtain?: number }

export interface VideoPlan {
  /** 그림 · 영상 폴더 */
  base: string
  /** 처음 화면 장면 · 흐름을 막 시작했을 때 장면 */
  start: string
  firstFlow: string
  /** 흐름 단계(ReadingFlow step) → 장면 */
  steps: Record<string, string>
  /** 장면 → 장면 그림(조각 영상의 첫 · 끝 프레임, 영상이 안 될 때 보인다) */
  pics: Record<string, string>
  /** 장면마다 대기 영상 가짓수(idle-<장면>-1 …) */
  idles: number
  /** `떠나는>도착` → 이동 영상. 짝이 없으면 도착 장면 인사로 바로(컷) */
  moves: Record<string, Move>
  /** `떠나는>도착` → 거쳐 가는 장면 — 그 장면까지 이동 영상을 틀고 인사 없이 바로 다음 이동으로(CHEESE! 카메라 → 모니터석 → 화면 확대) */
  via?: Record<string, string>
  /** 말하는 인사 — 이 장면들은 이동해 도착하면 hi 대신 talk-<장면>(인사 영상에 대사 립싱크, 소리 있음 4초)을 튼다(2026-12-08 나레이션).
   *  처음 켰을 때는 조용한 hi(빈 방에 말하지 않게), 대기화면에서 깨면(wake) 첫 장면 talk 를 한 번 */
  talks?: string[]
  /** 대사 소리 크기(0~1) — 프로그램마다 목소리 녹음 크기가 달라 약 -18 LUFS 로 맞춘다(2026-12-09 실측: 사주 -11 · 관상 -18 · 손금 -14) */
  voice?: number
  /** 은은한 배경음악 — base 안의 반복 파일 이름(확장자 포함). 말할 때 작게 · 대기화면이면 끔(stage-bgm.ts, 2026-12-09) */
  bgm?: string
  /** 다른 프로그램 폴더의 그림 · 영상을 그대로 쓴다(이름 → 폴더) — COLOR! 가 TONE! 의 홀 · 네 계절 조각을 복사하지 않고 쓴다 */
  shared?: Record<string, string>
  /** 결과 장면에서 손님 초상을 그릴 빈 비단 — 1920×1080 기준(금색 테 안쪽) */
  frame?: { scene: string; x: number; y: number; w: number; h: number }
  /** 장면마다 대사 소리 크기(없으면 voice) — 두 길잡이를 이어 쓰는 계획(롯데시네마 사주 + 손금: 하율 · 소담 녹음 크기가 다르다) */
  voices?: Record<string, number>
  /** 이동 영상 없이 넘어가는 장면(다른 곳 · 다른 길잡이)으로는 이만큼(ms) 천천히 겹쳐 넘긴다 — 없으면 예전 그대로(FADE_MS) */
  dissolve?: number
  /** 버튼을 누른 뒤 지금 조각 마저 틀기의 가장 빠른 배속 — 없으면 FINISH_MAX_RATE(2). 롯데 사주 + 손금은 3(2026-12-29 어사이드 3차 2-3) */
  finishRate?: number
  /** 대사 앞 소리 올리는 시간(초) — 없으면 VOICE_IN_S(0.7). 롯데 사주 + 손금은 말소리가 0.2초에 시작해 0.7초 올리면 첫 음절이 작게 들려 0.12(2026-12-29 「앞부분 음량이 작다」) */
  voiceIn?: number
  /** 영상 밑 겹(mirror-under.ts) — 이 조각들은 유리 · 전구 자리만 뚫린 알파 영상(webm)이고, 밑에 서아 없는 장면 그림 · 카메라(찍은 사진) · 전구 빛을 깐다.
   *  롯데 분장 거울(2026-12-30 「손이 카메라 화면 뒤에 있다 · 초록 불이 일부 안 들어온다」). 1920×1080 기준 px */
  under?: MirrorPlan
}

export interface MirrorPlan {
  /** 알파 영상 조각 이름(확장자 없이 — .webm) */
  clips: string[]
  /** 서아 없는 장면 그림(base 안 .webp) */
  clean: string
  /** 카메라 원 가운데 · 지름 */
  round: { x: number; y: number; d: number }
  /** 전구 가운데 */
  bulbs: { x: number; y: number }[]
}

/** 족자에 그릴 것 — AI 초상(painted) · 없으면 인화물, 그리고 화제(붓글씨 한 줄) */
export interface StageArt {
  art: string; painted: boolean; title?: string
  /** 비단 위에 덧그릴 것(관상 — 풀이 쪽마다 잰 부위) · 비단 크기(1920 기준 px)를 받는다. decoKey 가 바뀔 때만 다시 그린다 */
  deco?: (silk: { w: number; h: number }) => ReactNode
  decoKey?: string
}

/** 초상(iw×ih)을 비단(w×h)에 놓는 자리 — 비단을 꽉 채우고 얼굴이 위쪽 1/3 에 오게(paintArt 와 같은 값, 덧그림도 이것으로 맞춘다) */
export function silkCover(iw: number, ih: number, w: number, h: number): { s: number; dx: number; dy: number } {
  const s = Math.max(w / iw, h / ih)
  return { s, dx: (w - iw * s) / 2, dy: (h - ih * s) * 0.3 }
}

/** FACE! 관상 — 도화서 화원 「선」: 화실 마당 → 화실(구도 재기) → 그리기 → 족자 → 건네고 다시 마당 */
const FACE: VideoPlan = {
  base: '/assets/booth-programs/nh-face-video',
  start: 'courtyard', firstFlow: 'studio',
  steps: { capture: 'studio', topic: 'painting', generating: 'painting', result: 'scroll', save: 'scroll' },
  pics: { courtyard: 'courtyard', studio: 'studio', painting: 'painting', scroll: 'scroll' },
  idles: 2,
  moves: {
    // 0.25초 간격 프레임으로 잰 out · in(2026-11-18)
    'courtyard>studio': { src: 'move-studio', out: 2.25, in: 4.6, len: 8 },
    'studio>painting': { src: 'move-painting', out: 5, in: 5, len: 5, walk: 1.3 },
    'painting>scroll': { src: 'move-scroll', out: 8, in: 8, len: 8, walk: 1.4 },
    'scroll>courtyard': { src: 'move-courtyard', out: 4.45, in: 5.9, len: 8 },
  },
  // 빈 비단(금색 테 안쪽 x 700~1067 · y 214~871). 화원의 손끝(x 760 까지)은 SilkArt 가 비단 색이 아닌 곳으로 알아보고 남긴다
  frame: { scene: 'scroll', x: 703, y: 218, w: 361, h: 650 },
  // 선(Taek 목소리) — 대사는 docs/nh-awards-demo.md 「나레이션」
  talks: ['courtyard', 'studio', 'painting', 'scroll'],
  voice: 1,
  // 거문고 · 가야금 · 대금, 먹이 번지는 화실(design-review/nh-booth-bgm face)
  bgm: 'bgm.m4a',
}

/** SAJU! 사주 — 관상감 천문 관원 「하율」: 밤의 관상감 마당 → 만세력 서고(생년월일) → 구리거울(촬영) → 관측대 별밤(사주 세우기) → 정미년 첫 해돋이(사주 카드 — 이젤 없이, 결과는 족자 UI) → 합장해 배웅하고 다시 마당 */
const SAJU: VideoPlan = {
  base: '/assets/booth-programs/nh-saju-video',
  start: 'gate', firstFlow: 'library',
  steps: { birth: 'library', capture: 'mirror', generating: 'sky', result: 'card', save: 'card' },
  pics: { gate: 'gate', library: 'library', mirror: 'mirror', sky: 'sky', card: 'card' },
  idles: 2,
  moves: {
    // 0.25초 간격 프레임으로 잰 out · in(2026-11-18)
    'gate>library': { src: 'move-library', out: 2.25, in: 5.2, len: 8 },
    'library>mirror': { src: 'move-mirror', out: 3.6, in: 5.2, len: 8 },
    'mirror>sky': { src: 'move-sky', out: 2, in: 5.4, len: 8 },
    'sky>card': { src: 'move-card', out: 8, in: 8, len: 8, walk: 1.4 },
    // 결과 장면 이젤 없이 다시 만든 판(2026-11-18) — 합장해 인사 → 오른쪽으로 걸어 나감(4.4) → 마당으로 → 왼쪽에서 걸어 들어옴(4.9)
    'card>gate': { src: 'move-gate', out: 4.4, in: 4.9, len: 8 },
  },
  // 결과 장면에는 이젤 · 종이가 없다(2026-11-18 사용자 지시) — 하율이 왼쪽에서 오른쪽을 가리키고, 결과는 그 자리에 위에서 펼쳐지는 족자(saju-scroll.tsx)가 크게 보여 준다.
  //   장소 그림 card.webp = design-review/nh-saju-art/s5-dawn(s5-card 에서 받침대만 지움), 영상 hi · idle · move-card · move-gate 다시(clips-dawn)
  // 하율(Yooni 목소리)
  talks: ['gate', 'library', 'mirror', 'sky', 'card'],
  voice: 0.45,
  // 가야금 · 대금 · 별빛 방울, 겨울밤 관상감(design-review/nh-booth-bgm saju)
  bgm: 'bgm.m4a',
}

/**
 * PALM! 손금 — 상의원 수방 자수 나인 「소담」(2026-12-08): 눈 내리는 수방 뜰 → 수방 안 둥근 자수틀(촬영 — 카메라가 빈 비단 안에)
 * → 오색 실타래 옆에서 수놓기(생성 3~6초 — 제자리 짧은 이동) → 새해 아침빛(결과 — 소담이 오른쪽을 가리키고, 결과는 족자 UI) → 두 손 모아 배웅하고 다시 뜰.
 * 손금은 기기에서 재어 규칙표로 풀고(palm-reading.ts), 결과 족자에는 손만 오린 손금 감정서가 걸린다. 원본 design-review/nh-palm-art(시트 · 그림 · spec palm-clips.json · clips)
 */
const PALM: VideoPlan = {
  base: '/assets/booth-programs/nh-palm-video',
  start: 'yard', firstFlow: 'hoop',
  steps: { capture: 'hoop', generating: 'thread', result: 'gift', save: 'gift' },
  pics: { yard: 'yard', hoop: 'hoop', thread: 'thread', gift: 'gift' },
  idles: 2,
  moves: {
    // 0.25초 간격 프레임으로 잰 out · in(2026-12-08)
    'yard>hoop': { src: 'move-hoop', out: 2.25, in: 5.25, len: 8 },
    // 같은 수방 옆자리로 — 인물이 화면에 남는 짧은 이동(생성이 3~6초라 짧게, 2~3초 옆자리로 번지는 구간만 빨리 — 약 3.4초)
    'hoop>thread': { src: 'move-thread', out: 2, in: 3, len: 5, walk: 1.3 },
    // 수를 마치자 촛불빛 → 새해 아침빛(저속촬영), 일어나 왼쪽에 선다 — 2~4.25초는 촛불빛이 아침빛으로 번지는 구간이라 빨리(인물은 그 자리)
    'thread>gift': { src: 'move-gift', out: 2, in: 4.25, len: 8, walk: 1.4 },
    // 합장해 배웅 → 오른쪽으로 걸어 나감(3.25) → 뜰로 → 왼쪽에서 걸어 들어옴(4.25)
    'gift>yard': { src: 'move-yard', out: 4, in: 5.25, len: 8 },
  },
  // 결과 장면에는 받침대 · 종이가 없다 — 소담이 왼쪽에서 오른쪽을 가리키고, 결과는 오른쪽에 펼쳐지는 족자(saju-scroll.tsx palm)
  // 소담(디자인한 목소리 「소담 Sodam」 Y4b3dnWwVtwfppismYyb — 2026-12-09 Chaemong 이 모범생 같다고 바꿈)
  talks: ['yard', 'hoop', 'thread', 'gift'],
  voice: 0.65,
  // 해금 · 가야금 · 눈 같은 풍경 소리, 새해 아침 수방(design-review/nh-booth-bgm palm)
  bgm: 'bgm.m4a',
}

/**
 * LATER! 나중 박사의 타임캡슐(일반 프로그램, 늘 영상판 — LaterFlow.tsx) — 실험실 하나: 박사의 창고 → 손님이 캡슐에 타면 일인칭 조종석 → 레버가 덜컥 · 시간 터널
 * → 창밖 2036 · 2046 · 2056(손님이 버튼으로 넘긴다) → 착륙 · 연기 속에 그을린 박사(네 컷 · 프레임 · 인화) → 그을음 닦고 처음으로.
 * 박사는 캡슐에서 내릴 때까지 안 나온다(사용자 지시). 이동 영상은 걷기 구간이 없어 out = in = len, walk 는 영상 전체 빠르기.
 * 원본 design-review/later-art(시트 · 그림 · spec later-clips.json · clips)
 */
const LATER: VideoPlan = {
  base: '/assets/booth-programs/later-video',
  start: 'garage', firstFlow: 'cockpit',
  steps: { capture: 'cockpit', generating: 'warp', y10: 'w2036', y20: 'w2046', y30: 'w2056', result: 'back', frame: 'back', save: 'back' },
  pics: { garage: 'garage', cockpit: 'cockpit', warp: 'warp', w2036: 'w2036', w2046: 'w2046', w2056: 'w2056', back: 'back' },
  idles: 2,
  moves: {
    'garage>cockpit': { src: 'move-cockpit', out: 8, in: 8, len: 8, walk: 1.4 },
    'cockpit>warp': { src: 'move-warp', out: 5, in: 5, len: 5, walk: 1.1 },
    'warp>w2036': { src: 'move-w2036', out: 5, in: 5, len: 5, walk: 1.2 },
    'w2036>w2046': { src: 'move-w2046', out: 5, in: 5, len: 5, walk: 1.2 },
    'w2046>w2056': { src: 'move-w2056', out: 5, in: 5, len: 5, walk: 1.2 },
    'w2056>back': { src: 'move-back', out: 8, in: 8, len: 8, walk: 1.3 },
    'back>garage': { src: 'move-garage', out: 8, in: 8, len: 8, walk: 1.5 },
  },
}

/**
 * CHEESE! 스튜디오(늘 영상판 — CheeseFlow.tsx) — 포토그래퍼 「온유」의 현대 사진 스튜디오: 입구 라운지(시작) → 카메라 뒤(네 컷 촬영)
 * → 모니터석(프레임 고르기) → 인화 데스크(인화 · QR) → 봉투를 건네고 배웅, 다시 라운지. 원본 design-review/cheese-art(시트 · 그림 · spec cheese-clips.json · clips)
 */
const CHEESE: VideoPlan = {
  base: '/assets/booth-programs/cheese-video',
  start: 'lounge', firstFlow: 'camera',
  // 프레임 고르기는 모니터 화면 속(screen — 모니터 정면으로 다가가 화면이 거의 꽉 찬 장면, 2026-11-25 사용자 지시). 모니터석(monitor)은 거쳐 가는 곳
  steps: { shoot: 'camera', frame: 'screen', save: 'print' },
  pics: { lounge: 'lounge', camera: 'camera', monitor: 'monitor', screen: 'screen', print: 'print' },
  idles: 2,
  moves: {
    // 0.5초 간격 프레임으로 잰 out · in(2026-11-25) — 손짓하고 오른쪽으로 걸어 나감 → 일인칭으로 다음 자리 → 왼쪽에서 걸어 들어옴
    'lounge>camera': { src: 'move-camera', out: 3.5, in: 5, len: 8 },
    // 다시 만든 판(11/25 — 옛 판은 가는 길의 두 번째 책상이 끝에 녹아 사라졌다): 책상 하나가 멀리서 다가와 그대로 왼쪽 책상
    'camera>monitor': { src: 'move-monitor', out: 3.7, in: 5.1, len: 8 },
    'monitor>print': { src: 'move-print', out: 2.5, in: 3.8, len: 8 },
    // 모니터를 가리키고 화면 정면으로 다가감(온유는 왼쪽으로 빠짐) / 화면에서 물러나며 책상 옆 온유
    'monitor>screen': { src: 'move-screen', out: 5, in: 5, len: 5, walk: 1.2 },
    'screen>monitor': { src: 'move-unscreen', out: 5, in: 5, len: 5, walk: 1.3 },
    // 봉투에 넣어 건네고 인사 → 걸어 나감 → 라운지로 → 걸어 들어와 다시 인사 자세
    'print>lounge': { src: 'move-lounge', out: 4, in: 4.8, len: 8 },
  },
  via: { 'camera>screen': 'monitor', 'screen>print': 'monitor', 'screen>camera': 'monitor', 'screen>lounge': 'monitor' },
}

/**
 * TONE! 퍼스널 컬러(늘 영상판 — ToneFlow.tsx) — 컬러 디렉터 「유채」의 색 미술관: 네 계절 문이 있는 홀(시작) → 색 비단 세트(네 컷) → 비단이 떠도는 방(진단)
 * → 손님의 계절(봄 · 여름 · 가을 · 겨울 중 하나: 결과 · 인화 · 저장) → 다시 홀. 흐름이 report 로 계절 이름을 알린다. 원본 design-review/tone-art(시트 · 그림 · spec tone-clips.json · clips)
 */
const TONE: VideoPlan = {
  base: '/assets/booth-programs/tone-video',
  // 실내악 팝 — 일렉 피아노 · 피치카토 · 하프(2026-12-23, design-review/booth-sound tone). 동결된 tone-video 폴더 대신 tone-sound
  bgm: '/assets/booth-programs/tone-sound/bgm.m4a',
  start: 'hall', firstFlow: 'set',
  steps: { shoot: 'set', analyze: 'silk', spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' },
  pics: { hall: 'hall', set: 'set', silk: 'silk', spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' },
  idles: 2,
  moves: {
    'hall>set': { src: 'move-set', out: 2.5, in: 4.9, len: 8 },
    // 비단이 감싸며 장면이 바뀐다 — 걸어 나가고 들어오는 구간이 없어 같은 빠르기로 내내
    'set>silk': { src: 'move-silk', out: 5, in: 5, len: 5, walk: 1.2 },
    'silk>spring': { src: 'move-spring', out: 5, in: 5, len: 5, walk: 1.1 },
    'silk>summer': { src: 'move-summer', out: 5, in: 5, len: 5, walk: 1.1 },
    'silk>autumn': { src: 'move-autumn', out: 5, in: 5, len: 5, walk: 1.1 },
    'silk>winter': { src: 'move-winter', out: 5, in: 5, len: 5, walk: 1.1 },
    'spring>hall': { src: 'move-spring-hall', out: 5, in: 5, len: 5, walk: 1.3 },
    'summer>hall': { src: 'move-summer-hall', out: 5, in: 5, len: 5, walk: 1.3 },
    'autumn>hall': { src: 'move-autumn-hall', out: 5, in: 5, len: 5, walk: 1.3 },
    'winter>hall': { src: 'move-winter-hall', out: 5, in: 5, len: 5, walk: 1.3 },
  },
}

/**
 * COLOR! 메이크업숍(2026-12-16 사용자) 장면 거울 유리 — 1920×1080 기준. 촬영 · 진단 때 이 자리에 카메라 화면 · 찍은 사진(+ 천)이 들어간다(color-mirror.tsx).
 * 유리는 살짝 원근이 진 사다리꼴(잰 값: 왼 1001 · 오른 1546, 위 143→128, 아래 830→844) — 칸은 그 둘레 상자, 모양은 clip(칸 비율 %, 왼위 · 오른위 · 오른아래 · 왼아래).
 * 금색 테 쪽으로 2~3px 겹쳐 흰 유리가 안 보이게(사용자 「뒤에 하얀 부분 안 보이게」)
 */
export const COLOR_MIRROR = { x: 998, y: 125, w: 551, h: 722, clip: [[0, 2.2], [100, 0], [100, 100], [0, 98.1]] as [number, number][] }

const TONE_BASE = '/assets/booth-programs/tone-video'
const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const
/**
 * COLOR!(행사판) — TONE! 의 홀 · 네 계절은 그대로 두고, 촬영 · 진단만 메이크업숍(일인칭으로 의자에 앉아 거울을 본다, 2026-12-16 사용자):
 * 홀 → 걸어 들어가 의자에 앉음(move-vanity) → 거울 옆 유채(vanity, 거울 = 카메라 화면) → 천을 대 보는 유채(drape, 같은 그림 · 거울 = 찍은 사진 + 천)
 * → 천이 휘몰아치며 손님의 계절로(move-drape-<계절>) → 계절에서 홀로는 TONE! 그대로. 원본 design-review/tone-event-art/video(그림 · spec color-clips.json · clips)
 */
const COLOR: VideoPlan = {
  base: '/assets/booth-programs/color-video',
  start: 'hall', firstFlow: 'vanity',
  steps: { shoot: 'vanity', analyze: 'drape', spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' },
  pics: { hall: 'hall', vanity: 'vanity', drape: 'vanity', spring: 'spring', summer: 'summer', autumn: 'autumn', winter: 'winter' },
  idles: 2,
  moves: {
    'hall>vanity': { src: 'move-vanity', out: 3, in: 5, len: 8 },
    'vanity>drape': { src: 'move-drape', out: 4, in: 4, len: 4, walk: 1.2 },
    ...Object.fromEntries(SEASONS.map((s) => [`drape>${s}`, { src: `move-drape-${s}`, out: 5, in: 5, len: 5, walk: 1.1 }])),
    ...Object.fromEntries(SEASONS.map((s) => [`${s}>hall`, TONE.moves[`${s}>hall`]])),
  },
  shared: Object.fromEntries(['hall', 'hi-hall', 'idle-hall-1', 'idle-hall-2', ...SEASONS.flatMap((s) => [s, `hi-${s}`, `idle-${s}-1`, `idle-${s}-2`, `move-${s}-hall`])].map((n) => [n, TONE_BASE])),
}

/**
 * SKIN! AI 스킨케어 분석(2026-12-23) — 스킨케어 연구원 이슬의 밝은 식물 연구소. 원본 design-review/skin-art(그림 · spec skin-clips.json · clips).
 * 연구소 입구(lab) → 상담 테이블(consult · 질문) → 둥근 조명 거울(mirror · 촬영) → 분석 책상(scan · 분석) → 제품 카운터(routine · 결과 · 받기)
 */
const SKIN: VideoPlan = {
  base: '/assets/booth-programs/skin-video',
  // 맑은 로파이 — 펠트 피아노 · 하프 · 나일론 기타 · 물방울 마림바(2026-12-23, design-review/booth-sound skin)
  bgm: 'bgm.m4a',
  start: 'lab', firstFlow: 'consult',
  steps: { ask: 'consult', shoot: 'mirror', analyze: 'scan', result: 'routine', save: 'routine' },
  pics: { lab: 'lab', consult: 'consult', mirror: 'mirror', scan: 'scan', routine: 'routine' },
  idles: 2,
  moves: {
    'lab>consult': { src: 'move-lab-consult', out: 3, in: 5, len: 8 },
    'consult>mirror': { src: 'move-consult-mirror', out: 4, in: 5.5, len: 8 },
    'mirror>scan': { src: 'move-mirror-scan', out: 3, in: 5, len: 8 },
    'scan>mirror': { src: 'move-scan-mirror', out: 3.5, in: 5.5, len: 8 },
    'scan>routine': { src: 'move-scan-routine', out: 4, in: 5, len: 8 },
    'routine>mirror': { src: 'move-routine-mirror', out: 3, in: 5.5, len: 8 },
    'routine>lab': { src: 'move-routine-lab', out: 2.5, in: 5.5, len: 8 },
  },
}

/**
 * IDOL! 아이돌 메이크업 영상판(2026-12-23) — 메이크업 디렉터 수아의 무대 뒤. 화면은 PhotoFlow 그대로(단계 capture · options · generating · result · save).
 * 백스테이지 복도(lobby) → 조명 거울 화장대(vanity · 촬영) → 의상 · 콘셉트 보드(board · 고르기) → 무대 옆 날개(wing · 만드는 중) → 무대(stage · 결과 · 받기).
 * 결과에서 다시 찍기는 보드를 거쳐 화장대로. 원본 design-review/idol-art(그림 · spec idol-clips.json · clips)
 */
const IDOL: VideoPlan = {
  base: '/assets/booth-programs/idol-video',
  // 반짝이는 K팝풍 댄스 팝(드럼 없이) — 신스 코드 · 아르페지오 · 종소리(2026-12-23, design-review/booth-sound idol)
  bgm: 'bgm.m4a',
  start: 'lobby', firstFlow: 'vanity',
  steps: { capture: 'vanity', options: 'board', generating: 'wing', result: 'stage', save: 'stage' },
  pics: { lobby: 'lobby', vanity: 'vanity', board: 'board', wing: 'wing', stage: 'stage' },
  idles: 2,
  moves: {
    'lobby>vanity': { src: 'move-lobby-vanity', out: 2, in: 5, len: 8 },
    'vanity>board': { src: 'move-vanity-board', out: 3, in: 5.5, len: 8 },
    'board>vanity': { src: 'move-board-vanity', out: 3, in: 5, len: 8 },
    'board>wing': { src: 'move-board-wing', out: 3.5, in: 5, len: 8 },
    'wing>board': { src: 'move-wing-board', out: 3, in: 5.5, len: 8 },
    'wing>stage': { src: 'move-wing-stage', out: 2.5, in: 5.5, len: 8 },
    'stage>board': { src: 'move-stage-board', out: 2.5, in: 4.5, len: 8 },
    'stage>lobby': { src: 'move-stage-lobby', out: 3.5, in: 5, len: 8 },
  },
  via: { 'stage>vanity': 'board' },
}

/**
 * 사주 + 손금(롯데시네마 월드타워 cine SALON 오픈 이벤트 「살롱 데스티니」, 2026-12-26 새 영상) — 살롱 안내원 「서아」(와인빛 벨벳 재킷 · 웨이브 머리)의 옛 영화관 살롱.
 * 행사 부스 공간(크림 벽 · 다운라이트 · 붉은 카펫 · 금색 차단봉 · 붉은 아치 문 · 벨벳 의자)의 결:
 * 전구 아치 문 앞(시작) → 사진 벽 매표 데스크(생년월일) → 벨벳 의자 옆 금테 큰 렌즈(손바닥 — 카메라가 렌즈 안에) → 전구 두른 둥근 분장 거울(얼굴)
 * → 영사실(만드는 중) → 막이 열린 작은 상영관(결과 · 인화) → 인사하고 다시 아치 문. 원본 design-review/lotte-cine-art(시트 · 그림 · spec lotte-clips.json · clips · talk)
 * 이동이 없는 짝(뒤로 가기 · 다시 찍기)은 천천히 겹쳐 넘긴다(dissolve).
 */
/** 롯데 이동 영상 걷는 빠르기 — 보통(1.5)의 1.4배. 장면 사이 카드 없는 시간 4.6~6.8초를 줄인다(2026-12-26 어사이드 2차 V1 · 사용자 결정).
 *  2026-12-29 어사이드 3차 2-3: 이동 다섯 번이 처음부터 인쇄까지의 1/3(26.6초) → 2.1 → 2.5, 마저 틀기 최대 3배(finishRate) */
const LOTTE_WALK = 2.5
/** 분장 거울 — 거울 조각 넷을 MODNet 매트로 서아만 남기고 유리 · 전구 자리를 뚫었다(design-review/lotte-cine-review/matte/tools/compose.py, 2026-12-30).
 *  밑 겹은 서아 없는 그림(mirror-clean) · 카메라 원(유리 안쪽보다 조금 크게 — 테 비탈은 영상이 덮는다) · 전구 열여섯(깨끗한 그림에서 잰 가운데, 247°는 늘 서아 뒤라 맞은편에서 옮김) */
const LOTTE_MIRROR: MirrorPlan = {
  clips: ['hi-mirror', 'idle-mirror-1', 'idle-mirror-2', 'talk-mirror'],
  clean: 'mirror-clean',
  round: { x: 754.6, y: 571.3, d: 784 },
  bulbs: [
    [743.9, 120], [916.7, 155.2], [1062.2, 255], [1157.9, 404.2], [1191.7, 579.4], [1158.6, 755.7], [1063.9, 908.6], [917.9, 1012.9],
    [745.5, 1049.5], [572.7, 1012.9], [430, 905], [332, 757], [295.5, 589.1], [332.2, 406.2], [426.4, 257.2], [572.4, 156.3],
  ].map(([x, y]) => ({ x, y })),
}
const LOTTE_CINE: VideoPlan = {
  base: '/assets/booth-programs/lotte-cine-video',
  start: 'door', firstFlow: 'ticket',
  finishRate: 3,
  steps: { birth: 'ticket', palm: 'lens', face: 'mirror', generating: 'projector', result: 'screen', save: 'screen' },
  pics: { door: 'door', ticket: 'ticket', lens: 'lens', mirror: 'mirror', projector: 'projector', screen: 'screen' },
  idles: 2,
  moves: {
    // 0.5초 간격 프레임으로 잰 out · in(2026-12-26) — 손짓하고 걸어 나감 → 일인칭으로 살롱 복도 → 왼쪽에서 걸어 들어옴
    'door>ticket': { src: 'move-door-ticket', out: 3, in: 5, len: 8, walk: LOTTE_WALK },
    // 2026-12-28 렌즈 · 거울을 키워 다시 만든 이동(0.5초 간격으로 잰 out · in)
    'ticket>lens': { src: 'move-ticket-lens', out: 2.5, in: 5.5, len: 8, walk: LOTTE_WALK },
    'lens>mirror': { src: 'move-lens-mirror', out: 2, in: 5, len: 8, walk: LOTTE_WALK },
    // 벨벳 막을 지나 어두운 영사실로 — 영상 끝(어두운 방)이 영사기 장면(밝은 방)과 안 붙어(2026-12-29 사용자) 붉은 막이 1.4초에 걸쳐 닫히고, 막 뒤에서 영사기 장면이 열린다
    'mirror>projector': { src: 'move-mirror-projector', out: 2.5, in: 5.5, len: 8, walk: LOTTE_WALK, curtain: 1.4 },
    // 2026-12-27 결과는 일인칭 상영관 — 서아가 「이쪽으로」 손짓하고 걸어 나감(~2.5초) → 벨벳 막을 지나 통로를 걸어 내려감 → 자리에 앉고 불이 낮아짐(5.5초~)
    'projector>screen': { src: 'move-projector-screen', out: 2.5, in: 5.5, len: 8, walk: 1.6 }, // 앉고 불이 꺼지는 끝은 서두르지 않게(다른 이동보다 느리게 — 1.2 → 1.6, 3차 2-3)
    // 불이 다시 켜지고 일어나(~1.5초) 통로 · 복도를 지나 → 아치 문 앞에 서아가 걸어 들어와 손 흔듦(5.5초~)
    'screen>door': { src: 'move-screen-door', out: 1.5, in: 5.5, len: 8, walk: LOTTE_WALK },
  },
  // 서아(2026-12-27 Gemini 3.8 Flash TTS · Aoede 목소리 · 「20대 중반 안내원 · 맑고 상냥 · 차분」 말투 지시, 오픈라우터 롯데 키) — 대사는 docs/lotte-cine-saju-palm.md 「영상판」
  talks: ['door', 'ticket', 'lens', 'mirror', 'projector', 'screen'],
  // 대사 녹음 6개 · 촬영 안내 4개 모두 -16 LUFS · 첨두 -1.5 dBTP 로 맞춤(2026-12-29 「음량이 들쑥날쑥」 — 전엔 -14 ~ -20) → 0.45.
  //   촬영 안내(SajuPalmFlow burst-*.mp3)도 같은 0.45 로 튼다
  voice: 0.45,
  voiceIn: 0.12,
  // 옛 영화관 라운지 재즈 — 숨 섞인 부드러운 테너 색소폰 · 피아노 · 업라이트 베이스(2026-12-26 「관악기 소리가 깨진다」 → 트럼펫 곡에서 바꿈, design-review/nh-booth-bgm lotte-sax-a, 76초 반복)
  bgm: 'bgm.m4a',
  dissolve: 900,
  under: LOTTE_MIRROR,
}

/**
 * ERA! 패션 타임머신 영상판(2026-12-31) — 패션 타임 스타일리스트 「레트」의 시간 의상실. 화면은 PhotoFlow 그대로(IDOL! 과 같은 방식).
 * 의상실 입구(lobby) → 옛 사진기(camera · 촬영) → 시대 옷걸이(rack · 고르기) → 시간의 문(portal · 만드는 중) → 추억 갤러리(gallery · 결과 · 받기).
 * 다시 찍기는 옷걸이를 거쳐 사진기로. 원본 design-review/four-video/era(그림 · spec.json · clips)
 */
const ERA: VideoPlan = {
  base: '/assets/booth-programs/era-video',
  start: 'lobby', firstFlow: 'camera',
  steps: { capture: 'camera', options: 'rack', generating: 'portal', result: 'gallery', save: 'gallery' },
  pics: { lobby: 'lobby', camera: 'camera', rack: 'rack', portal: 'portal', gallery: 'gallery' },
  idles: 2,
  moves: {
    'lobby>camera': { src: 'move-lobby-camera', out: 3, in: 5.3, len: 8 },
    'camera>rack': { src: 'move-camera-rack', out: 2.5, in: 5.3, len: 8 },
    'rack>camera': { src: 'move-rack-camera', out: 3, in: 5.4, len: 8 },
    'rack>portal': { src: 'move-rack-portal', out: 2.7, in: 4.9, len: 8 },
    'portal>rack': { src: 'move-portal-rack', out: 2.5, in: 4.8, len: 8 },
    'portal>gallery': { src: 'move-portal-gallery', out: 2.9, in: 4.5, len: 8 },
    'gallery>rack': { src: 'move-gallery-rack', out: 3, in: 4.9, len: 8 },
    'gallery>lobby': { src: 'move-gallery-lobby', out: 3.4, in: 5, len: 8 },
  },
  via: { 'gallery>camera': 'rack' },
}

/**
 * FAMILY! 미래 가족 상상 영상판(2026-12-31) — 가족 사진관 주인 「다정」. 성인 두 사람을 한 명씩 찍는 PhotoFlow 그대로(촬영 동의 · 창작 이미지 안내도 그대로).
 * 사진관 문 앞(door) → 촬영실(studio · 촬영) → 앨범 탁자(album · 장면 고르기) → 암실(darkroom · 만드는 중) → 거실(living · 결과 · 받기).
 * 원본 design-review/four-video/family(그림 · spec.json · clips)
 */
const FAMILY: VideoPlan = {
  base: '/assets/booth-programs/family-video',
  start: 'door', firstFlow: 'studio',
  steps: { capture: 'studio', options: 'album', generating: 'darkroom', result: 'living', save: 'living' },
  pics: { door: 'door', studio: 'studio', album: 'album', darkroom: 'darkroom', living: 'living' },
  idles: 2,
  moves: {
    'door>studio': { src: 'move-door-studio', out: 2.7, in: 4.9, len: 8 },
    'studio>album': { src: 'move-studio-album', out: 2.9, in: 4.9, len: 8 },
    'album>studio': { src: 'move-album-studio', out: 2.9, in: 5.3, len: 8 },
    'album>darkroom': { src: 'move-album-darkroom', out: 2.9, in: 4.9, len: 8 },
    'darkroom>album': { src: 'move-darkroom-album', out: 2.5, in: 5.4, len: 8 },
    'darkroom>living': { src: 'move-darkroom-living', out: 2.9, in: 4.4, len: 8 },
    'living>album': { src: 'move-living-album', out: 3.3, in: 5.4, len: 8 },
    'living>door': { src: 'move-living-door', out: 3.3, in: 4.9, len: 8 },
  },
  via: { 'living>studio': 'album' },
}

export const VIDEO_PLANS: Partial<Record<ProgramId, VideoPlan>> = { 'fashion-time': ERA, 'future-family': FAMILY, 'nh-face': FACE, 'nh-saju': SAJU, 'nh-palm': PALM, later: LATER, cheese: CHEESE, tone: TONE, color: COLOR, skin: SKIN, 'idol-makeup': IDOL, 'lotte-cine-saju-palm': LOTTE_CINE }

/**
 * CHEESE! 펀그라운드 별내판(주소 site=funground, 2026-12-05) — 온유 조각은 그대로, 처음 장면만 펀그라운드 건물 복도의 스튜디오 문 앞(hall)으로.
 * 복도 → 카메라(move-hall-camera) · 인화 데스크 → 복도(move-print-hall). 라운지(lounge)는 쓰지 않는다. 원본 design-review/funground-video/cheese
 */
export const CHEESE_FG: VideoPlan = {
  ...CHEESE,
  start: 'hall',
  // 별내만 배경음악(2026-12-22) — 시티팝 일렉 피아노(design-review/funground-video/sound/bgm cheese). '/' 로 시작하면 base 밖 주소
  bgm: '/assets/funground-video/cheese/bgm.m4a',
  pics: { ...CHEESE.pics, hall: 'hall' },
  moves: {
    ...CHEESE.moves,
    'hall>camera': { src: 'move-hall-camera', out: 2.5, in: 5, len: 8 },
    'print>hall': { src: 'move-print-hall', out: 3.5, in: 5.5, len: 8 },
  },
  via: { ...CHEESE.via, 'screen>hall': 'monitor' },
}

/** 주소의 &lab= 값(서버 렌더에서는 null) */
export function useLab(): string | null {
  return useSyncExternalStore(() => () => undefined, () => new URLSearchParams(window.location.search).get('lab'), () => null)
}

/** 이동 영상 빠르기 — 걷는 앞뒤 / 길 */
const WALK_RATE = 1.5
const FAST_RATE = 3.5
/** 버튼을 누른 뒤 지금 조각 마저 틀기 — 누른 순간 남은 몫을 FINISH_S 초 안에 끝낼 빠르기로 고정(FINISH_MAX_RATE 까지) */
const FINISH_MAX_RATE = 2
const FINISH_S = 1.8
/** 다음 조각이 첫 프레임을 그린 뒤 겹쳐 오는 시간 */
const FADE_MS = 150
/** 넘김을 미리 — 앞 조각이 이만큼(실제 초) 남았을 때 다음 조각을 틀기 시작한다. 끝난 뒤에 틀면 시작 지연 동안 마지막 그림이 66~100ms 머물러 '뚝' 끊겨 보였다(2026-11-18 실측) */
const LEAD_S = 0.12
/** 다음 조각의 첫 그림은 앞 조각의 마지막 그림과 같다(이음매) — 같은 그림이 두 번 이어지지 않게 한 장 건너뛰고 시작한다 */
const SKIP_S = 0.04
const BEAT_S = 4
/** 대사 소리 들어오고 나가는 시간(초) — 말은 0.25초에 시작해 3.4~3.9초에 끝난다 */
const VOICE_IN_S = 0.7
const VOICE_OUT_S = 0.7
const moveMs = (m: Move) => { if (m.curtain) return Math.round(m.curtain * 1000); const w = m.walk ?? WALK_RATE; return Math.round(1000 * (m.out / w + (m.in - m.out) / FAST_RATE + (m.len - m.in) / w)) }
/** 막이 열리는 시간(ms) — .vs-curtain 의 열림과 같게 */
const CURTAIN_OPEN_MS = 1100

/** 조각 하나 — at: 이 조각이 끝나는 장면(이동 영상이면 도착) · from: 이동 영상이 떠난 장면 · id: 틀어 온 차례(겹의 key) · sound: 소리 있는 대사 조각 */
type Clip = { src: string; at: string; from?: string; move?: Move; id: number; sound?: boolean; /** 이동 영상 없이 다른 장면으로 넘어온 조각(VideoPlan.dissolve) */ cut?: boolean }
const hi = (s: string, id: number): Clip => ({ src: `hi-${s}`, at: s, id })
const idle = (s: string, pick: number, id: number): Clip => ({ src: `idle-${s}-${pick + 1}`, at: s, id })
/** 도착 인사 — 말하는 장면이면 대사 조각(talk), 아니면 hi */
const greet = (plan: VideoPlan, s: string, id: number): Clip => (plan.talks?.includes(s) ? { src: `talk-${s}`, at: s, id, sound: true } : hi(s, id))
function after(plan: VideoPlan, cur: Clip, target: string, pick: number, talk = false): Clip {
  const id = cur.id + 1
  if (cur.at !== target) {
    const to = plan.via?.[`${cur.at}>${target}`] ?? target
    const m = plan.moves[`${cur.at}>${to}`]
    return m ? { src: m.src, at: to, from: cur.at, move: m, id } : { ...greet(plan, target, id), cut: true }
  }
  if (cur.move) return greet(plan, cur.at, id)
  // 깨어남 등으로 한 번 더 말하게 했으면(talk) 대기 대신 대사 — 대사 조각도 첫 · 끝이 장면 그림이라 대기 사이에 끼워도 이어진다
  return talk && plan.talks?.includes(cur.at) ? greet(plan, cur.at, id) : idle(cur.at, pick, id)
}

/** 배경음악 주소 — '/' 로 시작하면 그대로, 아니면 base 안 */
export const bgmSrc = (plan: VideoPlan) => (plan.bgm!.startsWith('/') ? plan.bgm! : `${plan.base}/${plan.bgm}`)

/** 그림 · 영상 이름(확장자 없이)이 있는 폴더 */
const baseOf = (plan: VideoPlan, name: string) => plan.shared?.[name] ?? plan.base
const picUrl = (plan: VideoPlan, name: string) => `${baseOf(plan, name)}/${name}.webp`
const clipExt = (plan: VideoPlan, name: string) => (plan.under?.clips.includes(name) ? 'webm' : 'mp4')
const clipUrl = (plan: VideoPlan, name: string) => `${baseOf(plan, name)}/${name}.${clipExt(plan, name)}`
/** 이 계획이 쓰는 장소 그림 / 영상 주소 */
export const planPics = (plan: VideoPlan) => [...[...new Set(Object.values(plan.pics))].map((p) => picUrl(plan, p)), ...(Object.values(plan.moves).some((m) => m.curtain) ? [`${plan.base}/curtain-left.webp`, `${plan.base}/curtain-right.webp`] : []), ...(plan.under ? [picUrl(plan, plan.under.clean)] : [])]
export const planClips = (plan: VideoPlan) => [...Object.values(plan.moves).map((m) => m.src), ...(plan.talks ?? []).map((s) => `talk-${s}`), ...Object.keys(plan.pics).flatMap((s) => [`hi-${s}`, ...Array.from({ length: plan.idles }, (_, i) => `idle-${s}-${i + 1}`)])].map((v) => clipUrl(plan, v))

/** 한 번에 미리 받는 영상 수 */
const PRELOAD_LANES = 2
/** 이미 받아 둔(받는 중인) 계획 — 손님마다 다시 받지 않는다. 받다가 하나라도 실패하면 빼서 다음에 다시 받는다 */
const loadedPlans = new Map<VideoPlan, Promise<void>>()
/** 첫 손님이 기다리지 않게 그림 · 영상을 미리 받아 둔다. 다 받으면 끝난다(셋을 차례로 받는 PickApp 이 기다린다) */
export function preloadVideoPlan(plan: VideoPlan): Promise<void> {
  const before = loadedPlans.get(plan)
  if (before) return before
  let missed = false
  for (const p of planPics(plan)) { const i = new Image(); i.src = p }
  const clips = planClips(plan)
  // 한 번에 PRELOAD_LANES 개씩만 — 다 같이 받으면 바로 틀 다음 조각이 브라우저 연결 한도(주소마다 6개)에 밀려 멈췄다(2026-12-14 TONE! 조각 31개에서 실측).
  // 몸통까지 다 받고 나서 다음 것으로(머리만 받고 넘어가면 결국 다 같이 받는다)
  const lane = async () => { for (let v = clips.shift(); v; v = clips.shift()) await fetch(v, { priority: 'low' }).then((r) => { if (!r.ok) missed = true; return r.blob() }).catch(() => { missed = true }) }
  if (plan.bgm) void fetch(bgmSrc(plan)).catch(() => undefined)
  const all = Promise.all(Array.from({ length: PRELOAD_LANES }, lane)).then(() => { if (missed) loadedPlans.delete(plan) })
  loadedPlans.set(plan, all)
  return all
}

/** nonstop — 영상이 이만큼 안 나오면 더 기다리지 않는다 */
const PATIENCE_MS = 2000

export function VideoStage({ plan, scene, overlay, onArrive, mute = false, wake = 0, nonstop = false }: {
  plan: VideoPlan; scene: string; /** 결과 장면에 그릴 손님 초상 */ overlay: StageArt | null
  /** 도착 — 가야 할 장면의 첫 조각(인사)이 화면에 그려진 때. 이동 영상(족자를 걸어 펼치기 등)이 다 끝난 뒤다 */
  onArrive?: (scene: string) => void
  /** 대사 소리 끄기(대기화면이 덮고 있을 때) */
  mute?: boolean
  /** 대기화면에서 깨어난 횟수 — 바뀌면 지금 장면 대사를 한 번 더(첫 화면 「어서 오세요」) */
  wake?: number
  /** 영상이 안 나와도 손님을 세우지 않는다(고르기 부스, 2026-12-25) — 이동은 건너뛰고, 장소 그림(없으면 마지막 화면) 위에 바로 도착을 알린다. 끄면 예전 그대로 */
  nonstop?: boolean
}) {
  /** prev: 지금 조각이 그려질 때까지 마지막 프레임을 붙드는 앞 조각 · cur: 트는 조각 · pick: 다음 대기 · on: cur 가 그려졌다 · talk: 다음에 대사를 한 번 더 · stuck: cur 가 안 나온다(nonstop) */
  /** curtain: 막 뒤에서 그려지면 막을 열 조각(id) */
  const [st, setSt] = useState<{ prev: Clip | null; cur: Clip; pick: number; on: boolean; talk: boolean; stuck?: boolean; curtain?: number }>(() => ({ prev: null, cur: hi(scene, 0), pick: 0, on: false, talk: false }))
  const { prev, cur } = st
  // 배경음악 — 길잡이가 말하는 조각 동안 작게, 대기화면이 덮으면 끔
  useStageBgm(plan.bgm && !mute ? bgmSrc(plan) : null, Boolean(cur.sound))
  const next = after(plan, cur, scene, st.pick, st.talk)
  // nonstop: 그려진 적 없는 조각을 prev 로 두면 마지막으로 보이던 그림까지 사라져 까매진다
  const ended = (id: number, n: Clip) => setSt((x) => (x.cur.id === id ? { prev: nonstop && !x.on ? x.prev : x.cur, cur: n, pick: Math.floor(Math.random() * plan.idles), on: false, talk: x.talk && !n.sound, curtain: x.cur.move?.curtain ? n.id : x.curtain === n.id ? x.curtain : undefined } : x))
  // 깨어남 — 다음 조각을 대사로(이미 말하는 중이면 그대로)
  const [lastWake, setLastWake] = useState(wake)
  if (wake !== lastWake) { setLastWake(wake); if (!cur.sound) setSt((x) => ({ ...x, talk: true })) }
  const shown = (id: number) => setSt((x) => (x.cur.id === id ? { ...x, prev: null, on: true } : x))
  const endRef = useRef(ended)
  useEffect(() => { endRef.current = ended })
  // 막이 열리는 동안은 도착이 아니다 — 다 열린 뒤에 화면 글이 뜬다
  const opening = st.curtain === cur.id
  useEffect(() => { if (st.on && !cur.move && !opening) onArrive?.(cur.at) }, [st.on, cur, onArrive, opening])
  useEffect(() => {
    if (!opening || !st.on) return
    const t = window.setTimeout(() => setSt((x) => (x.curtain === cur.id ? { ...x, curtain: undefined } : x)), CURTAIN_OPEN_MS)
    return () => window.clearTimeout(t)
  }, [opening, st.on, cur.id])
  // 안전장치 — 영상이 멈추거나 안 받아지면 다음 조각으로
  useEffect(() => {
    const ms = (cur.move ? moveMs(cur.move) : BEAT_S * 1000) + 3000
    const t = window.setTimeout(() => endRef.current(cur.id, after(plan, cur, scene, 0)), ms)
    return () => window.clearTimeout(t)
  }, [cur, scene, plan])

  // nonstop — 영상이 안 나오면(못 받음 · 인터넷이 대답하지 않음) 이동은 건너뛰고, 와야 할 장면이면 바로 도착을 알린다
  const stuck = (id: number) => setSt((x) => (x.cur.id === id && !x.on ? { ...x, stuck: true } : x))
  useEffect(() => {
    if (!nonstop || st.on) return
    const t = window.setTimeout(() => stuck(cur.id), PATIENCE_MS)
    return () => window.clearTimeout(t)
  }, [nonstop, cur, st.on])
  const plate = plan.pics[cur.move ? cur.from ?? cur.at : cur.at]
  const plateUrl = useMemo(() => keptUrl(picUrl(plan, plate)), [plan, plate])
  /** 다 받은 장소 그림(nonstop) — 새 그림이 올 때까지 앞 그림을 붙든다 */
  const [plateOn, setPlateOn] = useState<string | null>(null)
  const missing = Boolean(st.stuck) && !st.on
  const here = !cur.move && cur.at === scene
  useEffect(() => {
    if (!missing) return
    if (here) onArrive?.(cur.at)
    else endRef.current(cur.id, after(plan, cur, scene, 0))
  }, [missing, here, cur, scene, plan, onArrive])
  // 새 장소 그림이 있으면 앞 장면의 마지막 화면은 치운다
  if (missing && here && prev && plateOn === plateUrl) setSt((x) => ({ ...x, prev: null }))

  // 마지막으로 그린 초상 — 처음으로 가면 overlay 는 바로 비지만, 화원이 족자를 걷을 때까지는 남겨 두고 서서히 지운다
  const [last, setLast] = useState(overlay)
  if (overlay && overlay !== last) setLast(overlay)
  const frame = plan.frame
  const leaving = Boolean(frame && cur.move && cur.from === frame.scene)
  const staying = Boolean(frame && !cur.move && cur.at === frame.scene) || Boolean(frame && cur.move && cur.at === frame.scene && prev && !st.on)
  const art = overlay ?? (leaving ? last : null)
  const rootRef = useRef<HTMLDivElement>(null)
  /** 지금 화면 맨 위에 보이는 영상 — 족자 비단을 읽는 곳 */
  const topVideo = () => { const list = rootRef.current?.querySelectorAll<HTMLVideoElement>('video.vs-film[data-on]'); return list?.length ? list[list.length - 1] : null }

  const key = (c: Clip) => `${c.src}#${c.id}`
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  return (
    <div className="vs" aria-hidden="true" ref={rootRef} data-nonstop={nonstop || undefined}>
      {(!nonstop || plateOn) && <img className="vs-v vs-plate" src={nonstop ? plateOn! : plateUrl} alt="" draggable={false} />}
      {nonstop && plateOn !== plateUrl && <img key={plateUrl} hidden src={plateUrl} alt="" onLoad={() => setPlateOn(plateUrl)} />}
      {plan.under && [cur.src, prev?.src].some((c) => c && plan.under!.clips.includes(c)) && <MirrorUnderLayer plan={plan} under={plan.under} />}
      {prev && <Film key={key(prev)} base={baseOf(plan, prev.src)} src={prev.src} ext={clipExt(plan, prev.src)} play move={prev.move} sound={false} />}
      <Film key={key(cur)} base={baseOf(plan, cur.src)} src={cur.src} ext={clipExt(plan, cur.src)} play move={cur.move} finish={!cur.move && cur.at !== scene} finishRate={plan.finishRate} voiceIn={plan.voiceIn} sound={Boolean(cur.sound) && !mute} gain={plan.voices?.[cur.at] ?? plan.voice ?? 1}
        fade={cur.cut ? plan.dissolve : undefined}
        onShown={() => shown(cur.id)} onEnd={() => ended(cur.id, next)} onFail={nonstop ? () => (st.on ? ended(cur.id, next) : stuck(cur.id)) : undefined} />
      <Film key={key(next)} base={baseOf(plan, next.src)} src={next.src} ext={clipExt(plan, next.src)} play={false} sound={false} />
      {(cur.move?.curtain || opening) && (
        <div key="curtain" className="vs-curtain" data-phase={cur.move?.curtain ? 'close' : st.on ? 'open' : 'shut'}
          style={{ ['--close' as string]: `${moveMs(cur.move ?? { src: '', out: 0, in: 0, len: 0, curtain: 1 })}ms`, ['--open' as string]: `${CURTAIN_OPEN_MS}ms` } as CSSProperties}>
          <i style={{ backgroundImage: `url(${keptUrl(`${plan.base}/curtain-left.webp`)})` }} />
          <i style={{ backgroundImage: `url(${keptUrl(`${plan.base}/curtain-right.webp`)})` }} />
        </div>
      )}
      {frame && art && (staying || leaving) && (
        <SilkArt key={art.art} frame={frame} art={art} video={topVideo} leaving={leaving}
          style={{ left: pct(frame.x, 1920), top: pct(frame.y, 1080), width: pct(frame.w, 1920), height: pct(frame.h, 1080) } as CSSProperties} />
      )}
      {frame && art?.deco && staying && !leaving && (
        <div key={art.decoKey} className="vs-deco" style={{ left: pct(frame.x, 1920), top: pct(frame.y, 1080), width: pct(frame.w, 1920), height: pct(frame.h, 1080) }}>
          {art.deco({ w: frame.w, h: frame.h })}
        </div>
      )}
    </div>
  )
}

/** 거울 밑 겹 — 서아 없는 장면 그림 위에 카메라(찍은 사진) 원 · 전구 빛. 영상과 같은 1920×1080 판을 화면에 꽉 채워(cover) 그린다 */
function MirrorUnderLayer({ plan, under }: { plan: VideoPlan; under: MirrorPlan }) {
  const m = useMirrorUnder()
  const camRef = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = camRef.current
    if (!v) return
    if (v.srcObject !== m.stream) v.srcObject = m.stream
    if (m.stream) void v.play().catch(() => undefined)
  }, [m.stream, m.photo])
  const pct = (v: number, of: number) => `${(v / of) * 100}%`
  const { round } = under
  return (
    <div className="vs-under">
      <div className="vs-under-box">
        <img className="vs-under-clean" src={keptUrl(picUrl(plan, under.clean))} alt="" draggable={false} />
        <div className="vs-under-cam" style={{ left: pct(round.x - round.d / 2, 1920), top: pct(round.y - round.d / 2, 1080), width: pct(round.d, 1920), height: pct(round.d, 1080) }}>
          {m.photo
            ? <img src={m.photo} alt="" draggable={false} />
            : m.stream && <video ref={camRef} muted playsInline autoPlay data-mirrored={m.mirrored || undefined} />}
        </div>
        {m.bulbs && (
          <div className="vs-under-bulbs" data-state={m.bulbs}>
            {under.bulbs.map((b, k) => <i key={k} style={{ left: pct(b.x, 1920), top: pct(b.y, 1080) }} />)}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * 영상 한 겹 — 미리 받아 첫 프레임에 멈춰 있다가 play 가 되면 한 번 튼다. 첫 프레임이 실제로 그려진 뒤에야 보인다(그 전엔 아래 겹이 보인다).
 * finish: 남은 몫이 길면 조금 빨리 · move: 걷는 앞뒤는 walk, 길은 FAST_RATE
 */
function Film({ base, src, ext = 'mp4', play, finish = false, finishRate = FINISH_MAX_RATE, move, sound = false, gain = 1, voiceIn = VOICE_IN_S, fade, onShown, onEnd, onFail }: {
  base: string; src: string; play: boolean; finish?: boolean; move?: Move
  /** 파일 종류 — 알파 영상(거울 밑 겹)은 webm */
  ext?: string
  /** 마저 틀기 가장 빠른 배속(VideoPlan.finishRate) */
  finishRate?: number
  /** 겹쳐 오는 시간(ms) — 없으면 FADE_MS(.vs-film 의 transition) */
  fade?: number
  /** 소리 내기(대사 조각) — 브라우저가 소리 있는 자동재생을 막으면 소리 없이 튼다(화면이 멈추지 않게) */
  sound?: boolean
  /** 대사 소리 크기(VideoPlan.voice) */
  gain?: number
  /** 앞 소리 올리는 시간(초, VideoPlan.voiceIn) */
  voiceIn?: number
  onShown?: () => void; onEnd?: () => void
  /** 영상을 못 틀었다 — 없으면 onEnd(예전 그대로) */
  onFail?: () => void
}) {
  const ref = useRef<HTMLVideoElement>(null)
  // 기기에 둔 파일이면 그것으로(고르기 부스, kept-files.ts) — 트는 도중 파일이 들어와도 주소를 바꾸지 않는다(처음부터 다시 돈다)
  const url = useMemo(() => keptUrl(`${base}/${src}.${ext}`), [base, src, ext])
  const [seen, setSeen] = useState(false)
  /** 브라우저가 소리 있는 자동재생을 막아 소리 없이 틀었다 — 다시 켜지 않는다 */
  const blocked = useRef(false)
  const cb = useRef({ onShown, onEnd, onFail })
  useEffect(() => { cb.current = { onShown, onEnd, onFail } })
  // 소리 — 대사가 「빡」 들어오지 않게 앞 VOICE_IN_S 동안 올리고 끝 VOICE_OUT_S 동안 내린다(2026-12-09 사용자 지시).
  //   트는 동안 켜고 끌 수 있고(대기화면이 덮으면 끈다), 대사 도중 떠나면(finish) 0.25초에 걸쳐 줄여 빨라진 목소리가 나지 않게 한다
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (!sound) { v.muted = true; return }
    let raf = 0
    const from = performance.now()
    const ease = (x: number) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k) }
    const tick = () => {
      const t = v.currentTime, d = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : BEAT_S
      const leave = finish ? 1 - (performance.now() - from) / 250 : 1
      const vol = gain * ease(t / voiceIn) * ease((d - t) / VOICE_OUT_S) * Math.max(0, leave)
      v.volume = Math.max(0, Math.min(1, vol))
      if (leave <= 0) { v.muted = true; return }
      if (v.muted && !blocked.current) v.muted = false
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [sound, finish, gain, voiceIn])

  useEffect(() => {
    const v = ref.current
    // 다 튼 앞 조각은 다시 틀지 않는다(끝난 영상에 play() 를 부르면 처음부터 다시 돈다)
    if (!v || !play || v.ended) return
    // 차례를 기다리는 동안 이미 실패했다
    if (v.error && cb.current.onFail) { cb.current.onFail(); return }
    let off = false, timer = 0
    const painted = () => { if (off) return; setSeen(true); timer = window.setTimeout(() => cb.current.onShown?.(), (fade ?? FADE_MS) + 40) }
    if (typeof v.requestVideoFrameCallback === 'function') v.requestVideoFrameCallback(painted)
    else (v as HTMLVideoElement).addEventListener('playing', () => requestAnimationFrame(() => requestAnimationFrame(painted)), { once: true })
    if (move) v.playbackRate = move.walk ?? WALK_RATE
    v.play().catch(() => { if (!v.muted) { blocked.current = true; v.muted = true; v.play().catch(() => undefined) } })
    return () => { off = true; window.clearTimeout(timer) }
  }, [play, move, fade])

  // 넘김을 미리 — 남은 몫(빠르기로 나눈 실제 초)이 LEAD_S 아래로 내려가면 한 번만 끝났다고 알린다(앞 조각은 마저 돌며 다음 조각이 그려질 때까지 화면을 잇는다)
  //   틀다가 도중에 멈추면(다 받기 전에 인터넷이 끊김 — 오류도 안 난다) onFail 로 알린다. onFail 이 없으면(고르기 부스가 아니면) 예전 그대로
  useEffect(() => {
    const v = ref.current
    if (!v || !play) return
    let raf = 0, told = false, at = -1, since = 0
    const start = performance.now()
    const tick = () => {
      const now = performance.now()
      if (v.currentTime !== at) { at = v.currentTime; since = now }
      else if (now - since > PATIENCE_MS) { since = now; cb.current.onFail?.() }
      // 막으로 넘기는 이동 — 막이 다 닫힌 때(move.curtain 초) 끝났다고 알린다(영상 뒷부분은 막 뒤라 보이지 않는다)
      if (!told && move?.curtain && v.currentTime > 0 && now - start >= move.curtain * 1000) { told = true; cb.current.onEnd?.() }
      if (!told && !move?.curtain && Number.isFinite(v.duration) && v.duration > 0 && !v.paused && (v.duration - v.currentTime) / (v.playbackRate || 1) <= LEAD_S) { told = true; cb.current.onEnd?.() }
      if (!told) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [play, move])

  // 마저 틀기 — 누른 순간 남은 몫으로 빠르기를 정하고 끝까지 유지, 0.2초쯤에 걸쳐 올린다(대사 소리는 위에서 줄인다)
  useEffect(() => {
    const v = ref.current
    if (!v || !finish) return
    let raf = 0, want = 0
    const tick = () => {
      if (!want && Number.isFinite(v.duration)) want = Math.min(finishRate, Math.max(1, (v.duration - v.currentTime) / FINISH_S))
      if (want && Math.abs(want - v.playbackRate) > 0.02) v.playbackRate = Math.abs(want - v.playbackRate) < 0.1 ? want : v.playbackRate + (want - v.playbackRate) * 0.25
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [finish, finishRate])

  // 이동 영상 빠르기 — 걷는 앞뒤 / 길
  useEffect(() => {
    const v = ref.current
    if (!v || !move || !play) return
    let raf = 0
    const tick = () => {
      const rate = v.currentTime >= move.out && v.currentTime < move.in ? FAST_RATE : move.walk ?? WALK_RATE
      if (v.playbackRate !== rate) v.playbackRate = rate
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [move, play])

  return <video ref={ref} className="vs-v vs-film" data-on={seen || undefined} src={url} muted={!sound} playsInline preload="auto" disablePictureInPicture
    style={fade ? { transitionDuration: `${fade}ms` } : undefined}
    onLoadedData={(e) => { const v = e.currentTarget; if (!play && v.currentTime === 0) v.currentTime = SKIP_S }}
    onEnded={() => cb.current.onEnd?.()} onError={() => (cb.current.onFail ?? cb.current.onEnd)?.()} />
}

const BRUSH = "'nh-brush', 'nh-myeongjo', 'Noto Serif KR', 'AppleMyungjo', serif"
const loadImg = (src: string) => new Promise<HTMLImageElement>((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src })

/** 비단에 올릴 그림 한 장(w×h) — 초상은 비단을 꽉 채우고 가장자리는 비단에 스미듯, 오른쪽 위에 세로 화제 · 붉은 낙관 */
async function paintArt(art: StageArt, w: number, h: number): Promise<ImageData> {
  const img = await loadImg(art.art)
  const c = document.createElement('canvas'); c.width = w; c.height = h
  const g = c.getContext('2d', { willReadFrequently: true })!
  if (art.painted) {
    // 얼굴이 위쪽 1/3 에 오게(초상 화면 비율이 비단보다 넓으면 양옆을 자른다)
    const { s, dx, dy } = silkCover(img.naturalWidth, img.naturalHeight, w, h)
    g.drawImage(img, dx, dy, img.naturalWidth * s, img.naturalHeight * s)
    // 가장자리를 비단 쪽으로 스미게 — destination-out 은 칠한 곳만 지운다(destination-in 은 칠하지 않은 안쪽까지 지워 버린다)
    g.globalCompositeOperation = 'destination-out'
    const edge = (x0: number, y0: number, x1: number, y1: number) => { const lg = g.createLinearGradient(x0, y0, x1, y1); lg.addColorStop(0, 'rgba(0,0,0,1)'); lg.addColorStop(1, 'rgba(0,0,0,0)'); return lg }
    const f = Math.round(Math.min(w, h) * 0.05)
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of [[0, 0, f, 0, 0, 0, f, h], [w, 0, w - f, 0, w - f, 0, f, h], [0, 0, 0, f, 0, 0, w, f], [0, h, 0, h - f, 0, h - f, w, f]] as const) {
      g.fillStyle = edge(x0, y0, x1, y1); g.fillRect(rx, ry, rw, rh)
    }
    g.globalCompositeOperation = 'source-over'
    // 화제 — 오른쪽 위 세로 붓글씨, 그 아래 붉은 낙관(丁未)
    const title = (art.title ?? '').replace(/\s+/g, '').slice(0, 7)
    if (title) {
      const size = Math.round(w * 0.075), x = w * 0.885
      g.font = `${size}px ${BRUSH}`; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillStyle = 'rgba(28, 20, 14, 0.86)'
      let y = h * 0.05
      for (const ch of title) { g.fillText(ch, x, y); y += size * 1.08 }
      const seal = Math.round(size * 1.15)
      g.fillStyle = 'rgba(168, 30, 24, 0.86)'; g.fillRect(x - seal / 2, y + size * 0.3, seal, seal)
      g.fillStyle = 'rgba(250, 236, 220, 0.92)'; g.font = `${Math.round(seal * 0.42)}px 'nh-hanja', 'Noto Serif KR', serif`
      g.fillText('丁', x, y + size * 0.3 + seal * 0.06); g.fillText('未', x, y + size * 0.3 + seal * 0.5)
    }
  } else {
    // AI 초상을 못 받았으면 인화물을 비단 가운데에
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight) * 0.92
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s
    g.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh)
  }
  return g.getImageData(0, 0, w, h)
}

/**
 * 영상 속 빈 비단에 초상을 '그린다' — 프레임마다 영상의 그 자리를 읽어, 비단 색(크림)인 곳만 그림 × 비단 밝기(빛 · 그림자)로 바꾼다.
 * 비단 색이 아닌 곳(화원의 손끝 · 소매, 족자를 걷을 때 비단 밖)은 영상 그대로라 그림이 손 앞에 뜨지 않는다.
 */
function SilkArt({ frame, art, video, leaving, style }: {
  frame: NonNullable<VideoPlan['frame']>; art: StageArt; /** 지금 화면 맨 위에 보이는 영상 */ video: () => HTMLVideoElement | null; leaving: boolean; style: CSSProperties
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    let stop = false, raf = 0
    const { w, h } = frame
    const work = document.createElement('canvas'); work.width = w; work.height = h
    const wg = work.getContext('2d', { willReadFrequently: true })!
    void paintArt(art, w, h).then((paint) => {
      const out = ref.current?.getContext('2d')
      if (stop || !out) return
      let ref0: [number, number, number] | null = null, frames = 0
      const tick = () => {
        if (stop) return
        const v = video()
        // 프레임이 아직 없는 영상(막 시작한 연결 영상)은 읽지 않는다 — 읽으면 검은 화면이 비단 자리에 찍힌다
        if (v && v.videoWidth && v.readyState >= 2) {
          const k = v.videoWidth / 1920
          wg.drawImage(v, frame.x * k, frame.y * k, w * k, h * k, 0, 0, w, h)
          const px = wg.getImageData(0, 0, w, h), d = px.data, p = paint.data
          // 비단 기준색 — 가운데 줄의 밝은 곳 평균. 밝은 프레임에서만 정하고(막 시작한 영상의 첫 프레임이 검게 읽히면 기준이 0 이 되어
          // 모든 칸이 NaN → 그림이 통째로 투명해졌다 — 사파리에서 족자가 빈 채로 보인 까닭, 2026-11-19), 2초마다 다시 잰다
          if (!ref0 || frames % 120 === 0) {
            let r = 0, gg = 0, b = 0, n = 0
            for (let y = Math.round(h * 0.2); y < h * 0.8; y += 4) for (let x = Math.round(w * 0.4); x < w * 0.95; x += 4) { const i = (y * w + x) * 4; r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++ }
            if ((r + gg + b) / n > 360) ref0 = [r / n, gg / n, b / n]
          }
          frames++
          if (!ref0) { raf = requestAnimationFrame(tick); return }
          const [R, G, B] = ref0, S = R + G + B, cr = R / S, cg = G / S
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i], g = d[i + 1], b = d[i + 2], s = r + g + b + 1
            const dr = r / s - cr, dg = g / s - cg
            const dist = Math.sqrt(dr * dr + dg * dg)
            // 비단 색에 가까울수록 1(크림 · 그늘진 크림), 손 · 소매 · 금테는 0
            let silk = dist < 0.014 ? 1 : dist > 0.03 ? 0 : 1 - (dist - 0.014) / 0.016
            if (s < 150) silk = 0
            const a = silk * (p[i + 3] / 255)
            // 그림이 없는 곳은 투명 — 영상을 캔버스로 다시 그리면 색 처리가 달라 네모 경계가 보인다(아래 영상이 그대로 보이게)
            if (a <= 0) { d[i + 3] = 0; continue }
            // 그림 × 비단 밝기(기준색에 대한 비) — 빛 · 그림자 · 결이 그림에 그대로. 섞는 정도는 알파로(아래 영상 위에 겹친다)
            d[i] = Math.min(255, p[i] * r / R)
            d[i + 1] = Math.min(255, p[i + 1] * g / G)
            d[i + 2] = Math.min(255, p[i + 2] * b / B)
            d[i + 3] = Math.round(a * 255)
          }
          out.putImageData(px, 0, 0)
        }
        raf = requestAnimationFrame(tick)
      }
      tick()
    }).catch(() => undefined)
    return () => { stop = true; cancelAnimationFrame(raf) }
  // video 는 렌더마다 새 함수지만 같은 일을 한다 — 다시 시작하지 않게 처음 것을 쓴다
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [art, frame])
  return <canvas ref={ref} className="vs-frame" width={frame.w} height={frame.h} data-leaving={leaving || undefined} style={style} />
}
