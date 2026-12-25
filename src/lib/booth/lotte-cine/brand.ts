// 롯데시네마 월드타워 신규관 오픈 행사(2026-12-31 ~ 2027-01-10 · 롯데월드몰 · 포토부스 1대 무인) — 「사주 + 손금」 프로그램의 행사 디자인 자리.
// ★ 고객 PSD 가 오면 이 파일 하나만 바꾼다 ★ (docs/lotte-cine-saju-palm.md 「PSD 가 오면」)
//   - 글자만 바꿀 때: 아래 ATTRACT · PRINT_BAND 의 문구
//   - 그림으로 바꿀 때: PSD 에서 뽑은 PNG 를 public/assets/booth-programs/lotte-cine/ 에 넣고 image 에 주소를 쓴다(있으면 글자 대신 그림)
// 2026-12-25 고객 드라이브 자료(cine SALON 오픈 이벤트 PSD · 로고 제안서 · 살롱 포스트카드)로 문구 · 색을 맞췄다 —
//   이 부스는 「cine SALON」 오픈 이벤트 03 「살롱 데스티니」(씨네살롱 앞 팝업존)의 「27년의 염원을 담은, AI 신년운세존」.
//   로고 · 인장 · 리본 · 새틴 그림은 public/assets/booth-programs/lotte-cine/(README), 화면 모양은 src/app/booth/programs/lotte-cine.css.
// 화면 · 인화 코드는 이 값만 읽는다.

/** 프로그램 · 운영 모드 id(catalog.ts · modes.ts 가 같이 쓴다) */
export const LOTTE_CINE_ID = 'lotte-cine-saju-palm' as const

export interface LotteBand {
  /** 큰 줄 · 작은 줄 */
  line1: string
  line2: string
  /** 띠 바탕 · 글자 색 */
  bg: string
  ink: string
  /** PSD 띠 그림(투명 · 불투명 PNG) — 있으면 글자 대신 이 그림을 띠 자리에 꽉 채운다 */
  image: string | null
}

/** 대기(시작) 화면 위 행사 띠 · 제목 */
export const LOTTE_ATTRACT = {
  /** 맨 위 작은 줄 */
  kicker: 'Lotte Cinema Special Theater',
  /** 행사 제목 */
  title: '오픈 이벤트 · 살롱 데스티니',
  /** 기간 · 장소 */
  sub: '2026.12.31 – 2027.1.10 · 롯데시네마 월드타워 씨네살롱 앞',
  /** 대기 화면 행사 그림(가로 1280×120 기준 PNG) — 있으면 위 글자 대신 */
  image: null as string | null,
}

/** 4×6 인화지 맨 아래 띠(1200 × PRINT_BAND_H) */
export const LOTTE_PRINT_BAND: LotteBand = {
  line1: 'LOTTE CINEMA WORLD TOWER',
  line2: '씨네살롱 오픈 이벤트 · 살롱 데스티니 · 2026.12.31 – 2027.1.10',
  bg: '#81292b',
  ink: '#f8efe4',
  image: null,
}
/** 인화지 띠 높이(px, 1200×1800 원판 기준) — PSD 띠 그림도 이 높이로 맞춘다 */
export const PRINT_BAND_H = 150
