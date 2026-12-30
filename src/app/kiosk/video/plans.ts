// 키오스크 영상판 — COLOR! 서하 · DRAW! 모루 · MAKEUP! 이안(2026-11-18) · NEXT! 나래 · TAROT! 루나(2026-12-31, 원본 design-review/four-video). 영상 계획(KxVideoPlan)과 미리보기 흐름(단계 · 대사 · 버튼).
// 영상 · 그림: public/assets/kiosk-video/<프로그램>/(원본 design-review/kiosk-cast, 만든 도구 tools/make-specs.mjs · kiosk-video-flow 스킬).
// 이동 영상 out · in 은 0.5초 간격 밀착 인화로 잰 값. 걷지 않는 이동(같은 자리에서 자세만 바꿈)은 out = in = len.

import type { KxRect, KxVideoPlan } from './stage'

export type KxVideoProgram = 'color' | 'draw' | 'makeup' | 'next' | 'tarot'

export interface FlowStep {
  scene: string
  /** 대사 — 도착한 뒤 단어씩 떠오른다 */
  line: string
  note?: string
  choices?: { label: string; go: string; main?: boolean; pick?: string }[]
  cols?: 2 | 3
  /** AI 기다림 — 대사 아래 점 세 개, ms 뒤 go 로 */
  wait?: { ms: number; go: string }
}

export interface VideoProgram {
  id: KxVideoProgram
  tag: string
  name: string
  guide: string
  /** 대사판 이름 줄 — 이름 · 영문 역할(SIP! 의 「해나 SOMMELIER」처럼) */
  guideName: string
  guideRole: string
  /** 장소 한글 이름 — 위 띠 · 도착 제목(영문은 places) */
  placesKo: Record<string, string>
  tone: string
  toneLight: string
  plan: KxVideoPlan
  places: Record<string, string>
  first: string
  steps: Record<string, FlowStep>
  /** 영상 속 다른 자리(거울 등) */
  mirror?: KxRect
  /** 결과 면에 얹을 견본 — pick(고른 것)별로 다를 수 있다 */
  art: (pick: string | null) => string
}

const base = (p: KxVideoProgram) => `/assets/kiosk-video/${p}`
const walk = (src: string, out: number, inn: number) => ({ src, out, in: inn, len: 8 })
const pose = (src: string) => ({ src, out: 4, in: 4, len: 4 })

export const VIDEO_PROGRAMS: Record<KxVideoProgram, VideoProgram> = {
  color: {
    id: 'color', tag: 'COLOR!', name: 'AI 퍼스널 컬러', guide: '컬러리스트 서하', guideName: '서하', guideRole: 'COLORIST',
    placesKo: { door: '색의 아틀리에', desk: '상담 탁자', window: '북쪽 창가', drape: '드레이프', mirror: '거울 앞' }, tone: '#26307a', toneLight: '#c9d1ff',
    plan: {
      base: base('color'), scenes: ['door', 'desk', 'window', 'drape', 'mirror'], idles: 2,
      moves: {
        'door>desk': walk('move-desk', 2.5, 5), 'desk>window': walk('move-window', 3, 5), 'window>drape': walk('move-drape', 3, 5),
        'drape>mirror': walk('move-mirror', 4, 5), 'mirror>door': walk('move-mirror-door', 3, 4.5),
      },
      surface: { scene: 'mirror', x: 338, y: 361, w: 260, h: 873 },
    },
    places: { door: 'COLOR ATELIER', desk: 'CONSULTATION', window: 'NORTH WINDOW', drape: 'DRAPING', mirror: 'THE MIRROR' },
    first: 'door',
    steps: {
      door: { scene: 'door', line: '어서 오세요! 오늘 당신한테 어울리는 색을 찾아 드릴게요.', choices: [{ label: '시작하기', go: 'desk', main: true }] },
      desk: { scene: 'desk', line: '먼저 하나만 여쭤볼게요. 어떻게 불러 드릴까요?', note: '실제 화면에서는 이름도 입력해요', cols: 3, choices: [{ label: '여성', go: 'window' }, { label: '남성', go: 'window' }, { label: '밝히지 않음', go: 'window' }] },
      window: { scene: 'window', line: '빛이 고른 창가예요. 여기 보세요 — 하나, 둘, 셋!', note: '미리보기라 카메라는 켜지 않아요', choices: [{ label: '촬영하기', go: 'drape', main: true }] },
      drape: { scene: 'drape', line: '천을 대 보면서 얼굴빛을 읽고 있어요…', wait: { ms: 6000, go: 'mirror' } },
      mirror: { scene: 'mirror', line: '이 색이에요. 봄 웜 브라이트 — 코럴이 얼굴을 환하게 밝혀 줘요.', note: '거울 속 사진은 가상 인물 견본이에요', choices: [{ label: '다음 손님', go: 'door', main: true }] },
    },
    art: () => '/assets/kiosk-video/color/sample.webp',
  },
  draw: {
    id: 'draw', tag: 'DRAW!', name: '캐리커처', guide: '거리 화가 모루', guideName: '모루', guideRole: 'STREET PAINTER',
    placesKo: { steps: '화가의 골목', frame: '언덕 위 화실', measure: '언덕 위 화실', tools: '그림 도구', paint: '그리는 중', reveal: '짜잔!' }, tone: '#d9472e', toneLight: '#ffd2c4',
    plan: {
      base: base('draw'), scenes: ['steps', 'frame', 'measure', 'tools', 'paint', 'reveal'], idles: 2,
      moves: {
        'steps>frame': walk('move-frame', 3, 4.5), 'frame>measure': pose('move-measure'), 'measure>tools': pose('move-tools'),
        'tools>paint': pose('move-paint'), 'paint>reveal': pose('move-reveal'),
        'measure>frame': pose('move-measure-frame'), 'reveal>tools': pose('move-reveal-tools'), 'reveal>steps': walk('move-reveal-steps', 2.5, 5),
        'paint>tools': pose('move-paint-tools'),
      },
      // 이젤 캔버스 — 비스듬해서 네 모서리(reveal.webp 실측: 변마다 직선을 맞춰 만난 점)로 원근대로 얹는다
      surface: { scene: 'reveal', x: 36, y: 250, w: 322, h: 394, quad: [[41, 277], [310, 255], [352, 584], [104, 639]] },
    },
    places: { steps: 'ARTIST ALLEY', frame: 'HILLTOP STUDIO', measure: 'HILLTOP STUDIO', tools: 'PICK A STYLE', paint: 'DRAWING…', reveal: 'TA-DA!' },
    first: 'steps',
    steps: {
      steps: { scene: 'steps', line: '올라와요! 한 장 그려 줄게요.', choices: [{ label: '시작하기', go: 'frame', main: true }] },
      frame: { scene: 'frame', line: '혼자예요, 여럿이에요? 거기 서 봐요 — 좋아요!', note: '미리보기라 카메라는 켜지 않아요', cols: 2, choices: [{ label: '혼자 찍기', go: 'measure', main: true }, { label: '여럿이 찍기', go: 'measure' }] },
      measure: { scene: 'measure', line: '이 얼굴이면 그릴 맛 나겠는데요!', cols: 2, choices: [{ label: '다시 찍기', go: 'frame' }, { label: '이 사진으로', go: 'tools', main: true }] },
      tools: { scene: 'tools', line: '어떤 걸로 그릴까요?', cols: 3, choices: [{ label: '펜 선화', go: 'paint', pick: 'line' }, { label: '수채화', go: 'paint', pick: 'water' }, { label: '코믹', go: 'paint', pick: 'comic' }] },
      paint: { scene: 'paint', line: '잠깐만요, 슥슥… 거의 다 됐어요!', wait: { ms: 12000, go: 'reveal' } },
      reveal: { scene: 'reveal', line: '짜잔! 어때요, 닮았죠?', note: '캔버스 그림은 기존 화풍 견본이에요', cols: 2, choices: [{ label: '한 장 더', go: 'tools' }, { label: '다음 손님', go: 'steps', main: true }] },
    },
    art: (pick) => `/assets/kiosk-experiences/draw-style-${pick ?? 'comic'}.webp`,
  },
  makeup: {
    id: 'makeup', tag: 'MAKEUP!', name: '버추얼 메이크업', guide: '메이크업 아티스트 이안', guideName: '이안', guideRole: 'MAKEUP ARTIST',
    placesKo: { curtain: '백스테이지', vanity: '화장대', palette: '팔레트', hair: '헤어 스테이션', runway: '런웨이 입구' }, tone: '#754f70', toneLight: '#f0cfe9',
    plan: {
      base: base('makeup'), scenes: ['curtain', 'vanity', 'palette', 'hair', 'runway'], idles: 2,
      moves: {
        'curtain>vanity': walk('move-vanity', 2.5, 5), 'vanity>palette': pose('move-palette'), 'palette>hair': walk('move-hair', 2, 4.5),
        'hair>runway': walk('move-runway', 3, 5), 'palette>runway': walk('move-palette-runway', 3, 5), 'runway>curtain': walk('move-runway-curtain', 3, 5),
        'hair>vanity': walk('move-hair-vanity', 3, 5), 'runway>vanity': walk('move-runway-vanity', 2.5, 4.8),
      },
      surface: { scene: 'runway', x: 362, y: 460, w: 273, h: 254 },
      // 화장대 조각은 이안 마스크를 붙인 영상(위 영상 · 아래 마스크) — 거울 속 카메라 앞에 이안을 마스크대로(stage.tsx FrontOf, 만든 곳 design-review/kiosk-cast/tools/matte-clips.py)
      matte: ['hi-vanity', 'idle-vanity-1', 'idle-vanity-2'],
    },
    /** 화장대 거울 유리(이안 앞쪽) — 촬영 카메라 · 편집 화면이 이 자리에 든다 */
    // 화장대 거울 유리 전체(전구 테 안쪽, vanity.webp 실측 x 128~580 · y 297~767) — 이안은 그 앞에(stage.tsx FrontOf)
    mirror: { x: 128, y: 297, w: 452, h: 470 },
    places: { curtain: 'BACKSTAGE', vanity: 'THE VANITY', palette: 'MAKEUP', hair: 'HAIR STATION', runway: 'RUNWAY' },
    first: 'curtain',
    steps: {
      curtain: { scene: 'curtain', line: '쇼 30분 전이에요, 빨리 들어와요!', choices: [{ label: '시작하기', go: 'vanity', main: true }] },
      vanity: { scene: 'vanity', line: '여기 앉아요. 거울 보고 — 찰칵!', note: '실제 화면에서는 이 거울이 카메라가 돼요', choices: [{ label: '촬영하기', go: 'palette', main: true }] },
      palette: { scene: 'palette', line: '뭐부터 해 볼까요? 립 · 블러셔 · 섀도 · 라인 · 눈썹까지 다 해 줄게요.', note: '실제 화면에서는 여기서 얼굴 위에 직접 발라 봐요', cols: 2, choices: [{ label: '머리 모양도 바꾸기', go: 'hair' }, { label: '완성!', go: 'runway', main: true }] },
      hair: { scene: 'hair', line: '머리 모양 바꾸는 중… 고데기 데우는 중이에요!', wait: { ms: 9000, go: 'runway' } },
      runway: { scene: 'runway', line: '무대 나갈 준비 끝! 진짜 예쁘다.', note: '사진은 가상 인물 견본이에요', choices: [{ label: '다음 손님', go: 'curtain', main: true }] },
    },
    art: () => '/assets/kiosk-video/makeup/sample.webp',
  },
  next: {
    id: 'next', tag: 'NEXT!', name: '미래 직업 탐색', guide: '진로 탐험가 나래', guideName: '나래', guideRole: 'CAREER EXPLORER',
    placesKo: { gate: '가능성 탐험소', map: '관심사 지도', photo: '촬영실', scope: '전망대', badge: '첫 도전의 문' }, tone: '#1946cd', toneLight: '#ffd9a8',
    plan: {
      base: base('next'), scenes: ['gate', 'map', 'photo', 'scope', 'badge'], idles: 2,
      moves: {
        'gate>map': walk('move-gate-map', 2.5, 5.4), 'map>photo': walk('move-map-photo', 3.2, 5.8), 'photo>map': walk('move-photo-map', 2.5, 4.9),
        'photo>scope': walk('move-photo-scope', 2.5, 5.9), 'scope>badge': walk('move-scope-badge', 2.5, 5.9), 'badge>gate': walk('move-badge-gate', 2.5, 5.3),
      },
    },
    places: { gate: 'EXPLORERS CLUB', map: 'INTEREST MAP', photo: 'PHOTO ROOM', scope: 'LOOKOUT', badge: 'FIRST STEP' },
    first: 'gate',
    steps: {
      gate: { scene: 'gate', line: '반가워요! 어떤 내일이 어울릴지 같이 찾아볼까요?', choices: [{ label: '시작하기', go: 'map', main: true }] },
      map: { scene: 'map', line: '지도에서 마음이 가는 곳을 골라 봐요.', note: '실제 화면에서는 질문 일곱 개를 물어봐요', choices: [{ label: '다음', go: 'photo', main: true }] },
      photo: { scene: 'photo', line: '여기 보고 웃어 볼까요? 하나, 둘, 셋!', note: '미리보기라 카메라는 켜지 않아요', choices: [{ label: '촬영하기', go: 'scope', main: true }] },
      scope: { scene: 'scope', line: '멀리 보이는 길을 살펴보고 있어요…', wait: { ms: 6000, go: 'badge' } },
      badge: { scene: 'badge', line: '이 문부터 열어 보면 어때요?', choices: [{ label: '다음 손님', go: 'gate', main: true }] },
    },
    art: () => '/assets/kiosk-experiences/career-hero.webp',
  },
  tarot: {
    id: 'tarot', tag: 'TAROT!', name: 'AI 타로', guide: '타로 리더 루나', guideName: '루나', guideRole: 'TAROT READER',
    placesKo: { gate: '등나무 찻집', table: '달빛 테이블', spread: '카드 펼치기', moon: '달빛 아래', reveal: '카드의 이야기' }, tone: '#59436e', toneLight: '#e3cdf5',
    plan: {
      base: base('tarot'), scenes: ['gate', 'table', 'spread', 'moon', 'reveal'], idles: 2,
      moves: {
        'gate>table': walk('move-gate-table', 3, 5), 'table>spread': walk('move-table-spread', 3, 4.9), 'spread>table': walk('move-spread-table', 3, 4.9),
        'spread>moon': walk('move-spread-moon', 3, 4.6), 'moon>reveal': walk('move-moon-reveal', 2.9, 5.1), 'reveal>gate': walk('move-reveal-gate', 3, 5.4),
      },
    },
    places: { gate: 'WISTERIA HOUSE', table: 'MOONLIT TABLE', spread: 'THE SPREAD', moon: 'UNDER THE MOON', reveal: 'THE READING' },
    first: 'gate',
    steps: {
      gate: { scene: 'gate', line: '어서 와요. 오늘은 어떤 이야기가 궁금해요?', choices: [{ label: '시작하기', go: 'table', main: true }] },
      table: { scene: 'table', line: '카드에게 물어볼 주제를 골라 주세요.', cols: 2, choices: [{ label: '오늘의 흐름', go: 'spread' }, { label: '연애', go: 'spread' }] },
      spread: { scene: 'spread', line: '마음이 가는 카드 세 장을 골라 주세요.', choices: [{ label: '카드 펼치기', go: 'moon', main: true }] },
      moon: { scene: 'moon', line: '세 장의 흐름을 읽고 있어요…', wait: { ms: 6000, go: 'reveal' } },
      reveal: { scene: 'reveal', line: '카드가 이렇게 말하고 있어요.', choices: [{ label: '다음 손님', go: 'gate', main: true }] },
    },
    art: () => '/assets/kiosk-programs/tarot-major/m18.webp',
  },
}
