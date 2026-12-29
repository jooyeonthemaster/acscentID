// 포토부스 프로그램 14종(2026-10-15 목업 design-review/photobooth-program-flows-20261015) — 운영 모드 하나가 프로그램 하나다.
// 화면(src/app/booth/programs)·생성 서버(src/lib/booth/programs/prompts.ts)·데모 랜딩(/booth-demo)·운영 모드(modes.ts)가 이 목록을 같이 읽는다.
// 흐름은 공통: 시작 → 촬영/업로드 → 옵션 → 생성 → 결과 → 저장. 영상 둘(뮤직비디오·추억 무비)만 흐름이 다르다(kind).
// 옵션의 prompt 는 생성 서버가 id 로 다시 찾아 쓴다 — 화면에서 보낸 문장은 쓰지 않는다.

export const PROGRAM_IDS = [
  'runway', 'fashion-time', 'idol-makeup', 'fan-card', 'graduation', 'history', 'timecapsule',
  'brand-avatar', 'hanbok', 'traditional', 'wedding', 'future-family', 'music-video', 'memory-movie',
  // 키오스크 캐리커처(DRAW!)를 가로 부스 · 4×6 인화로(2026-11-11) — docs/photobooth-programs.md 'DRAW! 캐리커처'
  'caricature',
  // 2026 대한민국 주거복지대전(2026-12-16) 특화 — docs/photobooth-programs.md '주거복지대전 3종'
  'housing-movein', 'housing-cover', 'housing-2046',
  // 2026 안산사이언스밸리 과학축제(11-07~08) AI 포토존 — 운영 모드 'ANSAN'(modes.ts), docs/photobooth-programs.md 'ANSAN 타임캡슐'
  'ansan-2026',
  // ANSAN 타임캡슐을 일반 프로그램으로(2026-11-18) — 오리지널 괴짜 발명가 「나중 박사」의 타임캡슐 영상판(흐름 LaterFlow.tsx, 영상 video-stage.tsx LATER)
  'later',
  // CHEESE! 스튜디오(2026-11-25) — 일반 포토부스를 영상판으로: 포토그래퍼 「온유」의 현대 사진 스튜디오에서 네 컷을 찍고 프레임 8종 중 하나로 4×6 세로 2×2 인화(AI 없음, CheeseFlow.tsx)
  'cheese',
  // TONE! 퍼스널 컬러(2026-12-14) — 컬러 디렉터 「유채」의 색 미술관: 한 장(2026-12-24 부터) → 기기가 피부 · 머리카락 색을 재서 8유형 진단 → 손님의 계절에서 결과 → 4×6 두 가지(ToneFlow.tsx, 늘 영상판)
  'tone',
  // COLOR!(2026-12-16) — 「스무살까지 0.01, 가능성은 무한대 · 1999」(경기도) AI 퍼스널 컬러 진단: TONE! 흐름 그대로, 인화는 행사 결과지 세로 · 가로(tone-event.ts · tone-card-print.ts)
  'color',
  // SKIN! AI 스킨케어 분석(2026-12-23) — 스킨케어 연구원 「이슬」의 식물 연구소: 질문 둘 → 얼굴 한 장 → AI 가 다섯 항목 · 아침 / 저녁 루틴 → 4×6 결과지(SkinFlow.tsx, 늘 영상판)
  'skin',
  // 펀그라운드 별내(9~19세 공공시설) 상설 체험기 견적 A안의 새 프로그램(2026-11-14) — 펀그라운드 데모(/booth-demo/funground)에서만 연다(site)
  'quest', 'mvp',
  // 펀그라운드 A안 DREAM! 꿈의 직업 포토(2026-11-14) — 옷 · 배경만 바꾸는 사진형이라 Seedream($0.018)
  'dream',
  // 연말 시상식(2026-12-15) 「2027 정미년 새해 이야기」 — 관상 · 사주 · 손금. AI 는 글만, 4×6 은 기기 안 합성(kind 'reading', docs/nh-awards-demo.md)
  'nh-face', 'nh-saju', 'nh-palm',
  // 주거복지대전(2026-12-16) 로봇 부스 — 사주(nh-saju) 대신 「주거 성향 · 주거복지 정책 처방」(발주처 요청 2026-12-01, kind 'policy', docs/housing-policy-booth.md)
  'housing-policy',
  // 주거복지대전 「미래가족 상상」(운영계획(안) 2026-11-27) — 가족이 한 컷 → 나이 들기 엔진(ANSAN · LATER!)으로 10년 뒤 우리 집 가족사진 한 장 → 4×6 · QR(kind 'family')
  'housing-family',
  // 주거복지대전 로봇 부스(2026-12-03 새 안, 12-07 16판) 「주거복지 AI 토정비결」 — 띠 · 명당 터로 올해 우리 집 괘 · 집 운 · 띠 그림 · 새해 덕담, 정책 없음(kind 'tojeong', docs/housing-tojeong-booth.md)
  'housing-tojeong',
  // 롯데시네마 월드타워 신규관 오픈(2026-12-31 ~ 2027-01-10 · 롯데월드몰) — SAJU! · PALM! 을 한 번에 이어 하는 「사주 + 손금」(kind 'reading', reading.combo · 흐름 SajuPalmFlow.tsx, docs/lotte-cine-saju-palm.md)
  'lotte-cine-saju-palm',
] as const
export type ProgramId = (typeof PROGRAM_IDS)[number]

/**
 * photo: AI 사진 한 장 → 4×6 인화·QR / mv: 15초 촬영 영상 편집 / movie: 휴대폰 사진 5~20장 → 슬라이드 영상
 * strip: 한 컷 → 지금 + AI 세 장 = 2×6 사진 네 컷(4×6 한 장에 사진 둘, 프린터 2인치 자르기) — ANSAN 타임캡슐
 * reading: 한 컷(+ 생년월일) → AI 가 새해 이야기 글 → 찍은 사진 + 글을 기기 안에서 4×6 으로 합성(그림 생성 없음) — 연말 시상식 관상 · 사주 · 손금
 * studio: 네 컷 연속 촬영 → 프레임 고르기 → 4×6 세로 한 장에 2×2(AI 없음, 기기 안 합성) — CHEESE! 스튜디오
 * tone: 한 장 촬영 → 퍼스널 컬러 8유형 진단(색은 기기가 재고 AI 는 풀이 글만) → 베스트 컬러 배경 4×6 두 가지 중 하나 — TONE!
 * skin: 질문 둘(세안 뒤 느낌 · 고민) → 얼굴 한 컷 → AI 가 사진 · 답으로 피부 다섯 항목 점수 · 아침 / 저녁 루틴 → 4×6 결과지 · QR(기기 안 합성) — SKIN!
 * policy: 문항 4개 → 한 컷 → 「미래의 내 집」 합성 사진 + 규칙이 고른 주거복지 정책 처방전(AI 는 글 두 줄) → 4×6 · QR(정책별 공식 안내) — 주거복지대전 HOME FIT!
 * family: 1~4명 한 컷 → 10년 뒤 우리 집 가족사진 한 장(나이 들기 엔진 /api/photobooth/timecapsule years [10]) → 4×6 · QR — 주거복지대전 미래가족 상상
 * tojeong: 문항 5개(띠 · 나이대 · 가구 · 고민 · 명당 터) → 한 컷 → 「명당 우리 집」 합성 사진 + 괘사 · 집 운 · 새해 덕담(AI 글) + 띠 그림 → 4×6 · QR(사진 저장) — 주거복지대전 주거복지 AI 토정비결(정책 없음, 2026-12-07)
 */
export type ProgramKind = 'photo' | 'mv' | 'movie' | 'strip' | 'reading' | 'studio' | 'tone' | 'skin' | 'policy' | 'family' | 'tojeong'

export interface ProgramOption {
  id: string
  label: string
  sub?: string
  /** 타일 바탕(CSS background) — 사진 대신 색·무늬로 보여 준다 */
  swatch?: string
  /** 생성 프롬프트 조각(영어) */
  prompt?: string
  /** 타일·칩 그림(글자 없는 사진·아이콘) — 있으면 색 대신 그림을 보여 준다(주거복지대전 3종, public/assets/booth-programs/housing/) */
  image?: string
  /** 영상판(&lab=video)에서만 타일에 얹는 그림 — 기본 화면은 그대로(FACE! 주제, 수묵담채) */
  art?: string
}

export interface ProgramOptionGroup {
  id: string
  label: string
  /** tiles: 큰 타일 / chips: 한 줄 버튼 / swatches: 둥근 색 */
  look: 'tiles' | 'chips' | 'swatches'
  options: ProgramOption[]
}

export interface ProgramDef {
  id: ProgramId
  kind: ProgramKind
  /** 화면 위 서비스 이름(작은 글씨) */
  name: string
  /** 서비스 워드마크 — 목업의 컨셉 로고(AC'SCENT 표기는 넣지 않는다) */
  wordmark: string
  /** 시작 화면 큰 문구(줄바꿈 \n) */
  headline: string
  lead: string
  /** 시작 화면 3단계 */
  steps: [string, string, string]
  startCta: string
  capture: {
    title: string
    hint: string
    /** 생성에 넣는 사람 수 */
    people: 1 | 2
    /** 2: 두 사람을 따로 한 장씩(미래 가족) — 없으면 한 장에 모두 */
    shots: 1 | 2
    /** 혼자도 여럿(최대 4명)도 한 컷에 — 찍힌 사람 수 그대로 생성한다(입주 기념사진) */
    group?: boolean
  }
  options: { title: string; sub: string; cta: string; groups: ProgramOptionGroup[] }
  generating: { title: string; sub: string; stages: [string, string, string] }
  result: { title: string; sub: string }
  save: { title: string; sub: string }
  /** 창작(상상) 이미지 안내 — 화면에 늘 보인다 */
  creative?: string
  /** 시작 화면 소개 그림(목업 예시 인물 — 소개에만 쓴다) */
  intro: string
  /** 화면 아래 손글씨 한 줄 */
  script: string
  /** 인화 디자인 2종 이름 */
  designs: [string, string]
  /** 데모 카드 */
  card: { tag: string; desc: string; color: string; badges: string[] }
  /** 행사 전용 — 운영 모드는 modes.ts 의 행사 항목(이름·기간)으로 따로 두고, 프로그램 모드 목록·영업용 데모 랜딩에는 넣지 않는다 */
  event?: boolean
  /**
   * 특정 고객 전용 — 그 고객의 데모(펀그라운드: /booth-demo/funground, src/lib/funground/demo.ts)에서만 연다.
   * 프로그램 모드 목록 · 영업용 데모 랜딩(/booth-demo)에는 넣지 않고, 생성은 그 고객의 모델 표(src/lib/booth/image-models.ts)를 쓴다
   */
  site?: 'funground'
  /** reading 흐름 — subject: 무엇을 찍나(손금은 얼굴 옆에 손바닥), birth: 촬영 전에 생년월일(사주),
   *  combo: 사주 + 손금을 이어서(생년월일 → 손 촬영 → 얼굴 촬영, SajuPalmFlow.tsx — 롯데시네마). 글은 사주(nh-saju)와 같은 엔진 */
  reading?: { subject: 'face' | 'palm'; birth?: boolean; combo?: boolean }
  /** 작은 설명 글(머리말 · 소개 문장 · 안내 · 도움말)을 그리지 않는다 — 주거복지대전 프로그램(2026-12-02 사용자 지시: 작은 글씨 설명은 다 빼고 한 화면에) */
  quiet?: boolean
  /** 촬영 전 동의 데이터(받는 곳 · 쓰는 곳 · 보관) — 있으면 체크 상자 · 타이머 없이 바로 촬영. 2026-12-07부터 화면에는 내지 않는다(사용자 지시). HOME FIT! 은 housing-policy.ts POLICY_CONSENT */
  consent?: [label: string, text: string][]
}

const intro = (id: ProgramId) => `/assets/booth-programs/${id}.webp`
/** 주거복지대전 3종의 선택지 그림 — 파일 이름은 booth-housing-<프로그램>-<그룹>-<선택지> (목업 design-review/housing-mockups) */
const housingArt = (program: 'movein' | 'cover' | '2046', group: string, option: string) => `/assets/booth-programs/housing/booth-housing-${program}-${group}-${option}.webp`

/** 키오스크 캐리커처(DRAW!)와 같은 그림 — 워드마크 · 시작 그림 · 스타일 예시(src/app/kiosk/experience/draw) */
const DRAW_ART = '/assets/kiosk-experiences'

/**
 * 부스 AI 사진(generateBoothImage — Gemini 3 Pro Image → 2.5 Flash Image, AI 코멘트도 Gemini)으로 사진을 보내는 프로그램의 동의 문구.
 * 나라는 회사 나라(OpenRouter 엔드포인트 Google Vertex). 모델을 바꾸면 같이 바꾼다
 */
const geminiConsent = (use: string): [string, string][] => [
  ['받는 곳', 'OpenRouter(미국)를 거쳐 Google Gemini(미국)'],
  ['쓰는 곳', use],
  ['보관', '휴대폰으로 받을 결과 사진만 7일, 그 뒤 지워져요'],
]

/** 사진 프로그램의 기본 시간 */
const PHOTO_STAGES: [string, string, string] = ['사진 확인', '스타일 생성 중', '마무리']

export const PROGRAMS: ProgramDef[] = [
  {
    id: 'runway', kind: 'photo', name: '런웨이 포토부스', wordmark: 'WALK!',
    headline: '오늘, 런웨이의\n주인공은 나', lead: '단 3단계로 나만의 런웨이 포스터를 만들어 보세요',
    steps: ['촬영', '스타일', '완성'], startCta: '런웨이 시작하기',
    capture: { title: '카메라를 바라봐 주세요', hint: '얼굴과 어깨가 가이드 안에 들어오게 서 주세요', people: 1, shots: 1 },
    options: {
      title: '어떤 룩으로 걸을까요?', sub: '원하는 스타일을 선택해 주세요', cta: '이 룩으로 만들기',
      groups: [
        { id: 'look', label: '룩', look: 'tiles', options: [
          { id: 'minimal', label: '미니멀', sub: '블랙 수트', swatch: 'linear-gradient(160deg,#2b2b2b,#0c0c0c)', prompt: 'a sharp minimal black tailored suit with clean lines, monochrome high-fashion styling' },
          { id: 'glam', label: '글램', sub: '시퀸·새틴', swatch: 'linear-gradient(160deg,#5a2440,#140910 70%), radial-gradient(circle at 30% 30%,#ff7aa8,transparent 40%)', prompt: 'a glamorous sequined evening look with satin and subtle sparkle, couture runway styling' },
          { id: 'street', label: '스트리트', sub: '레더·오버핏', swatch: 'linear-gradient(160deg,#3a3a3a,#111 60%,#e8336d)', prompt: 'an edgy streetwear runway look: oversized leather jacket, layered pieces, chunky boots' },
        ] },
        { id: 'stage', label: '어떤 배경에서 촬영할까요?', look: 'chips', options: [
          { id: 'runway', label: '런웨이', prompt: 'walking on a glossy fashion-week runway with a dark audience and dramatic spotlights, photographers flashing along the sides' },
          { id: 'studio', label: '스튜디오', prompt: 'a high-fashion studio with a seamless dark backdrop and dramatic rim light' },
        ] },
      ],
    },
    generating: { title: '나의 런웨이를 만드는 중', sub: '조금만 기다려 주세요. 멋진 포스터로 완성하고 있어요.', stages: PHOTO_STAGES },
    result: { title: '나의 런웨이 포스터', sub: '가장 마음에 드는 디자인을 선택하세요' },
    save: { title: '나의 런웨이를 가져가세요', sub: '지금, 이 특별한 순간을 간직하세요' },
    intro: intro('runway'), script: 'My Runway', designs: ['MY RUNWAY 포스터', '런웨이 프레임'],
    card: { tag: 'WALK!', desc: '한 컷을 찍으면 패션위크 런웨이 위의 나를 포스터로 만들어 줘요.', color: '#e8336d', badges: ['AI 생성', '4×6 인화', 'QR 저장'] },
  },
  {
    id: 'fashion-time', kind: 'photo', name: '패션 타임머신', wordmark: 'ERA!',
    headline: '시대를 바꾸면,\n새로운 내가 보여요', lead: '지금의 나를 찍고, 다른 시대의 스타일로 만나 보세요',
    steps: ['촬영', '시대 선택', '완성'], startCta: '시간 여행 시작하기',
    capture: { title: '지금의 나를\n담아 주세요', hint: '지금 이 순간, 가장 멋진 당신을 촬영합니다', people: 1, shots: 1 },
    options: {
      title: '어느 시대로 가볼까요?', sub: '같은 나, 다른 시대의 스타일을 만나 보세요', cta: '이 시대로 떠나기',
      groups: [
        { id: 'era', label: '시대', look: 'tiles', options: [
          { id: '1970s', label: '1970s', sub: '코듀로이·보헤미안', swatch: 'linear-gradient(160deg,#a0612e,#5a3218)', prompt: 'authentic 1970s fashion: corduroy suit, wide collars, flared trousers, a printed silk scarf, warm vintage interior' },
          { id: '1990s', label: '1990s', sub: '데님·캐주얼', swatch: 'linear-gradient(160deg,#4f6f95,#23364f)', prompt: 'authentic 1990s fashion: double denim, oversized jacket, minimalist 90s styling, plain studio backdrop' },
          { id: '2000s', label: '2000s', sub: '트랙·Y2K', swatch: 'linear-gradient(160deg,#28457a,#121c33 60%,#e9e9e9)', prompt: 'authentic early 2000s Y2K fashion: track jacket with stripes, low-rise styling, playful accessories' },
        ] },
        { id: 'tone', label: '필름 톤', look: 'chips', options: [
          { id: 'warm', label: '따뜻한 필름', prompt: 'warm faded analog film color grade with soft grain' },
          { id: 'vivid', label: '선명한 컬러', prompt: 'vivid saturated color film look, crisp and bright' },
        ] },
      ],
    },
    generating: { title: '시간을\n건너는 중이에요', sub: '그 시절의 분위기로, 새로운 나를 만들고 있어요', stages: ['사진 확인', '룩 생성 중', '마무리'] },
    result: { title: '그 시절의 나를 만났어요', sub: '다른 시대의 나도 만나 보세요' },
    save: { title: '이 순간을 간직하세요', sub: 'QR 코드를 스캔하거나, 바로 인쇄할 수 있어요' },
    intro: intro('fashion-time'), script: 'Same me, Different time', designs: ['폴라로이드', '빈티지 매거진'],
    card: { tag: 'ERA!', desc: '1970년대·1990년대·2000년대 — 같은 얼굴로 그 시절 패션을 입어 봐요.', color: '#1e4fbf', badges: ['AI 생성', '4×6 인화', 'QR 저장'] },
  },
  {
    id: 'idol-makeup', kind: 'photo', name: '아이돌 메이크업 포토부스', wordmark: 'IDOL!',
    headline: '오늘은 내가 주인공', lead: '사진 한 장으로 만나는 또 다른 나',
    steps: ['촬영', '콘셉트', '완성'], startCta: '나의 무대 시작하기',
    capture: { title: '나의 얼굴을 담아 주세요', hint: '정면을 보고 미소 지어 주세요', people: 1, shots: 1 },
    options: {
      title: '어떤 무대에 설까요?', sub: '원하는 콘셉트를 선택해 보세요', cta: '이 콘셉트로 만들기',
      groups: [
        // 기존 AI 아이돌 컨셉(src/lib/booth/idol-concepts.ts)을 그대로 쓴다 — id 가 같다
        { id: 'concept', label: '콘셉트', look: 'tiles', options: [
          { id: 'ending-fairy', label: '엔딩 요정', swatch: 'linear-gradient(160deg,#f6a6d8,#8a5cf0)' },
          { id: 'album-jacket', label: '앨범 재킷', swatch: 'linear-gradient(160deg,#d8d2c8,#8b7d6b)' },
          { id: 'stage-fancam', label: '무대 직캠', swatch: 'linear-gradient(160deg,#ff3d6e,#2a0b2e)' },
          { id: 'mv-still', label: '뮤비 스틸', swatch: 'linear-gradient(160deg,#18c4d8,#4a1a8a)' },
        ] },
        { id: 'intensity', label: '메이크업 강도', look: 'chips', options: [
          { id: 'soft', label: '은은하게', prompt: 'Keep the stage makeup soft and subtle — sheer color, natural glow.' },
          { id: 'sparkle', label: '반짝이게', prompt: 'Make the stage makeup bold and sparkling — glitter accents and stronger color, still never reshaping features.' },
        ] },
      ],
    },
    generating: { title: '나의 무대를 만드는 중', sub: '가장 빛나는 순간을 준비하고 있어요', stages: PHOTO_STAGES },
    result: { title: '나만의 무대가 완성됐어요', sub: '마음에 드는 디자인을 선택하세요' },
    save: { title: '반짝이는 순간을 가져가세요', sub: '지금 이 사진을 저장하거나 인쇄할 수 있어요' },
    intro: intro('idol-makeup'), script: 'More than a Photo', designs: ['MY STAGE', '포토카드'],
    card: { tag: 'IDOL!', desc: '엔딩요정·앨범 재킷·직캠·뮤비 — 메이크업 강도까지 골라 내 얼굴 그대로 아이돌 무대에.', color: '#d63fa8', badges: ['AI 생성', '4×6 인화', 'QR 저장'] },
  },
  {
    id: 'fan-card', kind: 'photo', name: '팬 포토카드 메이커', wordmark: 'WITH!',
    headline: '내가 주인공인 한 장', lead: '작은 순간도, 특별한 추억이 돼요',
    steps: ['촬영', '꾸미기', '완성'], startCta: '포토카드 만들기',
    capture: { title: '나만의 포즈를\n보여 주세요', hint: '얼굴을 가이드에 맞춰 주세요', people: 1, shots: 1 },
    options: {
      title: '나만의 카드를 꾸며요', sub: '작은 디테일이 더 특별한 추억이 돼요', cta: '이 디자인으로 만들기',
      groups: [
        { id: 'frame', label: '프레임 선택', look: 'tiles', options: [
          { id: 'lavender', label: '라벤더', swatch: 'linear-gradient(140deg,#e9e1ff,#c8b8f5)' },
          { id: 'cream', label: '크림', swatch: 'linear-gradient(140deg,#fff7ea,#f1dfc0)' },
          { id: 'black', label: '블랙', swatch: 'linear-gradient(140deg,#2a2a2e,#0d0d10)' },
        ] },
        { id: 'sticker', label: '스티커 추가', look: 'chips', options: [
          { id: 'star', label: '별' }, { id: 'heart', label: '하트' }, { id: 'crown', label: '왕관' },
        ] },
        { id: 'caption', label: '카드 문구', look: 'chips', options: [
          { id: 'shine', label: '오늘도 빛나는 나' }, { id: 'good-day', label: 'Good Day ♡' }, { id: 'keep-going', label: 'Keep Going' },
        ] },
      ],
    },
    generating: { title: '나만의 카드를 만드는 중', sub: '특별한 한 장이 곧 완성될 거예요', stages: ['사진 확인', '카드 생성 중', '마무리'] },
    result: { title: '나만의 포토카드 완성', sub: '다양한 프레임으로, 더 특별한 한 장을 만들어 보세요' },
    save: { title: '나의 한 장을 가져가세요', sub: '소중한 오늘의 기록, 지금 바로 저장하고 인쇄해 보세요' },
    intro: intro('fan-card'), script: '오늘도 빛나는 나', designs: ['포토카드 2장', '카드 한 장 크게'],
    card: { tag: 'WITH!', desc: '내 사진을 포토카드 화보처럼 다듬고, 프레임·스티커·문구로 꾸며 카드로 뽑아요.', color: '#3f5bd8', badges: ['AI 보정', '4×6 인화', 'QR 저장'] },
  },
  {
    id: 'graduation', kind: 'photo', name: '졸업 포토부스', wordmark: 'GRAD!',
    headline: '빛나는 오늘을\n졸업 사진으로', lead: '가운과 배경을 나답게',
    steps: ['가운 선택', '배경 선택', '나만의 스타일'], startCta: '졸업 사진 만들기',
    capture: { title: '카메라를 바라봐요', hint: '얼굴을 가이드 안에 맞춰 주세요', people: 1, shots: 1 },
    options: {
      title: '나만의 졸업 스타일', sub: '가운, 배경, 학사모를 선택하고 특별한 졸업 사진을 만들어 보세요', cta: '이 스타일로 만들기',
      groups: [
        { id: 'gown', label: '가운', look: 'tiles', options: [
          { id: 'green', label: '그린', swatch: 'linear-gradient(160deg,#2d6a4a,#163a28)', prompt: 'a deep forest-green graduation gown with a white collar' },
          { id: 'black', label: '블랙', swatch: 'linear-gradient(160deg,#333,#0b0b0b)', prompt: 'a classic black graduation gown with a white collar' },
          { id: 'navy', label: '네이비', swatch: 'linear-gradient(160deg,#2c4b8c,#13234a)', prompt: 'a navy-blue graduation gown with a white collar' },
        ] },
        { id: 'cap', label: '학사모', look: 'chips', options: [
          { id: 'on', label: '학사모 ON', prompt: 'wearing a matching square academic cap with a gold tassel' },
          { id: 'off', label: '학사모 OFF', prompt: 'no cap, hair neatly styled' },
        ] },
        { id: 'place', label: '배경', look: 'tiles', options: [
          { id: 'campus', label: '캠퍼스', swatch: 'linear-gradient(160deg,#a9c7a0,#6b8f6a 60%,#c9b79a)', prompt: 'a sunny university campus with stone buildings and green trees, softly blurred' },
          { id: 'studio', label: '스튜디오', swatch: 'linear-gradient(160deg,#f3eee6,#d8cfc2)', prompt: 'a clean warm-cream photo studio backdrop with soft light' },
          { id: 'garden', label: '정원', swatch: 'linear-gradient(160deg,#d7e8c5,#8db07a 60%,#f2d7e3)', prompt: 'a blooming garden with white flowers and soft spring light' },
        ] },
      ],
    },
    generating: { title: '빛나는 순간을 만들어요', sub: '잠시만 기다려 주세요. 소중한 추억을 정성스럽게 만들고 있어요.', stages: ['사진 확인', '스타일 적용', '사진 완성'] },
    result: { title: '오늘의 나를 기념해요', sub: '마음에 드는 디자인을 선택하세요' },
    save: { title: '졸업의 순간을 가져가요', sub: 'QR로 받거나 바로 인쇄할 수 있어요' },
    intro: intro('graduation'), script: 'Good Things Ahead', designs: ['졸업 앨범', '꽃 프레임'],
    card: { tag: 'GRAD!', desc: '가운 색·학사모·배경을 골라 졸업 앨범 같은 한 장을 만들어요.', color: '#1f5a3d', badges: ['AI 생성', '4×6 인화', 'QR 저장'] },
  },
  {
    id: 'history', kind: 'photo', name: '과거로의 여행', wordmark: 'TIME!',
    headline: '역사 속 한 장면,\n그 주인공이 되어봐요', lead: '궁궐이나 정원, 별빛 마당의 한 장면 속으로 — 역사에서 영감을 받은 상상화',
    steps: ['촬영', '과거 배경', '기념 인화'], startCta: '역사 속으로 떠나기',
    capture: { title: '시간 여행을 준비해요', hint: '얼굴을 가이드 안에 맞춰 주세요', people: 1, shots: 1 },
    options: {
      title: '어느 과거로 떠날까요?', sub: '배경과 역할을 골라 주세요 · 역사에서 영감을 받은 상상화', cta: '이 장면으로 만들기',
      groups: [
        { id: 'role', label: '역할', look: 'chips', options: [
          { id: 'painter', label: '화원', prompt: 'as a Joseon-era court painter holding a fine brush in front of a silk painting on an easel' },
          { id: 'astronomer', label: '천문관', prompt: 'as a Joseon-era royal astronomer beside a bronze armillary sphere' },
          { id: 'scribe', label: '기록관', prompt: 'as a Joseon-era royal scribe writing on hanji scrolls at a low desk' },
        ] },
        // 2026-10-26 주거복지대전 제안서: '궁궐이나 정원, 별빛 마당의 한 장면' — 과거 배경 셋
        { id: 'scene', label: '과거 배경', look: 'chips', options: [
          { id: 'palace', label: '궁궐', prompt: 'in front of a grand Joseon palace hall with stone steps, red pillars and colorful dancheong eaves' },
          { id: 'garden', label: '정원', prompt: 'in a palace garden with a traditional pavilion by a lotus pond and pink spring blossoms' },
          { id: 'night', label: '별빛 마당', prompt: 'in a hanok courtyard under a starry night sky with paper lanterns' },
        ] },
      ],
    },
    generating: { title: '시간을 건너는 중이에요', sub: '역사에서 영감을 받은 상상화', stages: ['사진 확인', '장면 구성', '그림 완성'] },
    result: { title: '나의 역사 속 한 장면', sub: '역사에서 영감을 받은 상상화' },
    save: { title: '시간 여행을 간직해요', sub: '특별한 순간을 오래도록 간직하세요' },
    creative: '역사 기록이 아니라, 역사에서 영감을 받은 상상화예요',
    intro: intro('history'), script: '꽃이 피는 역사 속에서도, 나는 있었다', designs: ['화첩', '족자'],
    card: { tag: 'TIME!', desc: '궁궐이나 정원, 별빛 마당의 한 장면 속으로 떠나는 과거로의 여행. 화원·천문관·기록관이 된 나를 상상화와 코멘트로 인화해요.', color: '#b23a2a', badges: ['AI 생성', '상상화', '4×6 인화'] },
  },
  {
    id: 'timecapsule', kind: 'photo', name: '타임캡슐 포토', wordmark: 'LATER!',
    headline: '오늘의 나, 미래의 나', lead: '미래를 상상하는 사진',
    steps: ['오늘 촬영', '미래 선택', '미래의 나'], startCta: '미래의 나 만나기',
    capture: { title: '오늘의 모습을 담아요', hint: '얼굴을 가이드 안에 맞춰 주세요', people: 1, shots: 1 },
    options: {
      title: '어떤 미래를 만나볼까요?', sub: '실제 미래 모습과는 다를 수 있어요', cta: '이 미래로 만들기',
      groups: [
        { id: 'years', label: '몇 년 후의 나를 볼까요?', look: 'tiles', options: [
          { id: '10', label: '10년 후', swatch: 'linear-gradient(160deg,#dcd6ff,#8f86e8)', prompt: 'about 10 years older than in the photo, with subtle natural signs of maturity' },
          { id: '20', label: '20년 후', swatch: 'linear-gradient(160deg,#c9c3f5,#5c55c8)', prompt: 'about 20 years older than in the photo, gracefully aged with natural fine lines and a mature look' },
        ] },
        { id: 'place', label: '어떤 배경에서 만나볼까요?', look: 'tiles', options: [
          { id: 'city', label: '도시', swatch: 'linear-gradient(160deg,#a7c5e8,#5d7da8)', prompt: 'in a bright modern city street at golden hour' },
          { id: 'nature', label: '자연', swatch: 'linear-gradient(160deg,#a8d8b9,#3f7f63)', prompt: 'by a calm lake with mountains and trees on a clear day' },
        ] },
      ],
    },
    generating: { title: '미래의 장면을 만들어요', sub: '지금의 내가, 조금 더 빛나는 내일과 만나고 있어요', stages: ['사진 확인', '미래 상상', '사진 완성'] },
    result: { title: '미래의 나에게 인사해요', sub: '미래를 상상하는 사진' },
    save: { title: '상상한 내일을 간직해요', sub: '지금의 소중한 순간을, 오래도록' },
    creative: '재미로 보는 상상 사진이에요. 실제 미래 모습과는 다를 수 있어요',
    intro: intro('timecapsule'), script: '언제나, 더 빛날 너에게', designs: ['오늘 · 미래 나란히', '미래 엽서'],
    card: { tag: 'LATER!', desc: '오늘의 나를 찍고 10년·20년 후의 나를 상상해 봐요. 재미로 보는 창작 이미지예요.', color: '#5b55d6', badges: ['AI 생성', '창작 이미지', '4×6 인화'] },
  },
  {
    id: 'brand-avatar', kind: 'photo', name: '브랜드 아바타 메이커', wordmark: 'AVATAR!',
    headline: '브랜드 무드로\n다시 만나는 나', lead: '사진 한 장과 취향으로 만드는 캐릭터',
    steps: ['촬영', '무드', '아바타'], startCta: '내 아바타 만들기',
    capture: { title: '나의 모습을 담아요', hint: '안경은 그대로 착용해도 좋아요', people: 1, shots: 1 },
    options: {
      title: '어떤 무드가 좋으세요?', sub: '찍은 사진으로 캐릭터를 만들어요', cta: '이 스타일로 만들기',
      groups: [
        // art — 버들가지와 제비(봄) · 연꽃(여름) · 감나무 가지(가을) · 눈 덮인 솔가지(겨울)
        { id: 'mood', label: '무드', look: 'tiles', options: [
          { id: 'minimal', label: '미니멀', swatch: 'linear-gradient(160deg,#e9f3ee,#b9d8c8)', prompt: 'a clean minimal 3D character style with soft matte materials and simple shapes' },
          { id: 'playful', label: '플레이풀', swatch: 'linear-gradient(160deg,#ece6ff,#b3a2f2)', prompt: 'a playful, cute 3D animated character style with big expressive eyes and glossy soft materials' },
          { id: 'natural', label: '내추럴', swatch: 'linear-gradient(160deg,#f6ecdf,#d8bf9e)', prompt: 'a warm natural 3D character style with soft knit textures and earthy tones' },
        ] },
        { id: 'color', label: '포인트 컬러', look: 'swatches', options: [
          { id: 'violet', label: '보라', swatch: '#6d5ce8', prompt: 'violet' },
          { id: 'pink', label: '핑크', swatch: '#f2a7c3', prompt: 'soft pink' },
          { id: 'mint', label: '민트', swatch: '#8fcfaa', prompt: 'mint green' },
          { id: 'yellow', label: '옐로', swatch: '#f4c45a', prompt: 'warm yellow' },
        ] },
        { id: 'format', label: '결과물 형식', look: 'chips', options: [
          { id: 'profile', label: '프로필', prompt: 'a chest-up profile portrait on a plain pastel background' },
          { id: 'sticker', label: '스티커', prompt: 'a cheerful sticker-style pose with a playful hand gesture on a plain pastel background' },
        ] },
      ],
    },
    generating: { title: '나만의 캐릭터를 만들어요', sub: '선택한 무드를 입히고 있어요', stages: ['사진 확인', '캐릭터 구성', '아바타 완성'] },
    result: { title: '나의 아바타가 완성됐어요', sub: '사진 속 나를 닮은 캐릭터예요' },
    save: { title: '나만의 캐릭터를 가져가요', sub: 'QR로 받거나 아바타 카드로 인쇄해요' },
    intro: intro('brand-avatar'), script: '오늘, 좋은 하루 되세요!', designs: ['아바타 카드', '사진 · 아바타'],
    card: { tag: 'AVATAR!', desc: '카메라에는 실제 내 모습, 결과는 나를 닮은 3D 캐릭터. 무드와 포인트 컬러를 골라요.', color: '#5b48e0', badges: ['AI 생성', '캐릭터', '4×6 인화'] },
  },
  {
    id: 'hanbok', kind: 'photo', name: '한복 포토부스', wordmark: 'HANBOK!',
    headline: '오늘의 나를\n한복으로 기억해요', lead: '전통이 오늘의 특별한 순간이 되도록',
    steps: ['촬영', '한복 선택', '저장'], startCta: '한복 사진 만들기',
    capture: { title: '정면을 바라봐 주세요', hint: '얼굴과 어깨가 보이도록 맞춰 주세요', people: 1, shots: 1 },
    options: {
      title: '어떤 한복을 입어볼까요?', sub: '한복과 배경을 골라 주세요', cta: '이 모습으로 만들기',
      groups: [
        { id: 'hanbok', label: '한복', look: 'tiles', options: [
          { id: 'jade', label: '옥빛', swatch: 'linear-gradient(160deg,#cfe3d6,#6f9f86)', prompt: 'an elegant jade-green and ivory hanbok' },
          { id: 'white', label: '백색', swatch: 'linear-gradient(160deg,#fbf8f1,#e4dccb)', prompt: 'a refined ivory-white hanbok with subtle silk patterns' },
          { id: 'pink', label: '연분홍', swatch: 'linear-gradient(160deg,#fbe0e4,#e9a7b4)', prompt: 'a soft pale-pink hanbok with delicate silk embroidery' },
        ] },
        { id: 'place', label: '배경', look: 'tiles', options: [
          { id: 'palace', label: '궁궐', swatch: 'linear-gradient(160deg,#cfd9df,#7d8f7a 60%,#b0473b)', prompt: 'in front of a traditional Korean palace with pine trees' },
          { id: 'hanji', label: '한지', swatch: 'linear-gradient(160deg,#f6f0e3,#e2d6bd)', prompt: 'in front of a plain textured hanji paper backdrop, studio light' },
          { id: 'garden', label: '정원', swatch: 'linear-gradient(160deg,#e7f0dc,#9cbf8c 60%,#f2c9d4)', prompt: 'in a traditional Korean garden with a lotus pond and blossoms' },
        ] },
      ],
    },
    generating: { title: '한복의 아름다움을 담고 있어요', sub: '잠시만 기다려 주세요', stages: ['사진 확인 완료', '한복과 배경 만드는 중', '마지막 손질'] },
    result: { title: '나만의 한복 사진이 완성됐어요', sub: '마음에 드는 디자인을 선택하세요' },
    save: { title: '오늘의 순간을 간직하세요', sub: '좋은 날, 오래 간직되기를' },
    intro: intro('hanbok'), script: '전통이 오늘의 특별한 순간이 되도록', designs: ['단아한 액자', '전신 포스터'],
    card: { tag: 'HANBOK!', desc: '옥빛·백색·연분홍 한복과 궁궐·한지·정원 배경으로 단아한 한 장을.', color: '#2f6b4f', badges: ['AI 생성', '4×6 인화', 'QR 저장'] },
  },
  {
    id: 'traditional', kind: 'photo', name: '전통 화가', wordmark: 'INK!',
    headline: '내 얼굴이\n한 폭의 그림으로', lead: '붓결로 남기는 특별한 초상',
    steps: ['촬영', '화풍', '작품'], startCta: '내 초상화 그리기',
    capture: { title: '나의 모습을 담아볼까요?', hint: '얼굴을 가이드 안에 맞춰 주세요', people: 1, shots: 1 },
    options: {
      title: '어떤 붓결이 좋으세요?', sub: '화풍을 골라 주세요', cta: '이 화풍으로 그리기',
      groups: [
        { id: 'style', label: '화풍', look: 'tiles', options: [
          { id: 'oriental', label: '동양화', sub: '은은한 색과 부드러운 붓결', swatch: 'linear-gradient(160deg,#eef1f4,#9fb3c6)', prompt: 'a soft East Asian watercolor portrait painting with gentle blue-grey mountains and plum blossoms, delicate brush lines on rice paper' },
          { id: 'minhwa', label: '민화', sub: '선명한 색과 모란', swatch: 'linear-gradient(160deg,#f6c7a8,#d0483a 60%,#2f6b4f)', prompt: 'a vivid Korean folk painting (minhwa) portrait with bold flat colors, peonies and decorative patterns' },
          { id: 'ink', label: '수묵화', sub: '먹의 농담', swatch: 'linear-gradient(160deg,#f2f0ea,#6e6a62)', prompt: 'a monochrome ink-wash (sumukhwa) portrait painting with expressive black ink brush strokes and bamboo' },
        ] },
      ],
    },
    generating: { title: '한 붓씩 나를 담고 있어요', sub: '잠시만 기다려 주세요', stages: ['사진 확인 완료', '붓결 입히는 중', '작품 마무리'] },
    result: { title: '한 폭의 그림이\n완성됐어요', sub: '마음에 드는 표구를 골라 주세요' },
    save: { title: '나만의 작품을 간직하세요', sub: 'QR 코드를 스캔해 휴대폰에 저장할 수 있어요' },
    intro: intro('traditional'), script: '오늘, 특별한 순간이 그림이 되도록', designs: ['족자 표구', '낙관 액자'],
    card: { tag: 'INK!', desc: '동양화·민화·수묵화 — 내 얼굴을 붓결 초상화로 그려 낙관까지 찍어요.', color: '#3b3128', badges: ['AI 생성', '초상화', '4×6 인화'] },
  },
  // 키오스크 캐리커처(DRAW!)의 부스판 — 같은 버터 옐로 · 코럴 스케치북, 같은 스타일 3 · 과장 정도 2, 같은 그림 규칙(caricature-prompt.ts).
  // 다른 점: 가로 화면 · 혼자도 여럿도 한 컷(얼굴 수로 세로 2:3 / 가로 3:2 를 고른다) · 영수증 대신 4×6 인화지
  {
    id: 'caricature', kind: 'photo', name: '캐리커처 스튜디오', wordmark: 'DRAW!',
    headline: '평범한 사진에,\n유쾌한 한 끗', lead: '한 컷을 찍으면 손그림 캐리커처로 그려 4×6 사진으로 뽑아 드려요',
    steps: ['촬영', '스타일', '인화'], startCta: '내 캐리커처 그리기',
    capture: { title: '편하게 웃어 주세요', hint: '혼자도, 친구·가족과 함께도 좋아요(최대 4명). 머리 모양까지 다 보이면 더 닮게 그려져요', people: 1, shots: 1, group: true },
    options: {
      title: '어떤 그림이 나다울까요?', sub: '그림 스타일과 과장 정도를 골라 주세요', cta: '이 스타일로 그리기',
      groups: [
        // id 는 caricature-prompt.ts 의 CARICATURE_STYLES · CARICATURE_LEVELS 와 같다(그림 문장은 거기서 찾는다). 첫 항목이 기본값 — 키오스크와 같은 코믹 · 재미있게
        { id: 'style', label: '그림 스타일', look: 'tiles', options: [
          { id: 'comic', label: '코믹', sub: '굵은 선 · 원색', image: `${DRAW_ART}/draw-style-comic.webp` },
          { id: 'water', label: '수채화', sub: '번지는 물감', image: `${DRAW_ART}/draw-style-water.webp` },
          { id: 'line', label: '라인아트', sub: '펜 선화 · 흑백', image: `${DRAW_ART}/draw-style-line.webp` },
        ] },
        { id: 'level', label: '과장 정도', look: 'chips', options: [
          { id: 'fun', label: '재미있게' },
          { id: 'soft', label: '은은하게' },
        ] },
      ],
    },
    generating: { title: '쓱쓱,\n그리는 중이에요', sub: '윤곽을 잡고, 표정을 살리고, 마무리 선을 긋고 있어요', stages: ['사진 확인', '그림 그리는 중', '인화 원판 만들기'] },
    result: { title: '이런 나도,\n꽤 멋진데요?', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '내 캐리커처를 가져가세요', sub: '4×6 사진으로 인화하고, QR로 휴대폰에도 저장해요' },
    intro: `${DRAW_ART}/draw-hero.webp`, script: 'Smile, you’re drawn!', designs: ['스케치북 포스터', '스케치북 한 장'],
    card: { tag: 'DRAW!', desc: '한 컷을 찍으면 코믹·수채화·라인아트 손그림 캐리커처로 그려 4×6 사진으로 뽑아 줘요. 혼자도, 여럿이 함께도.', color: '#d9472f', badges: ['AI 생성', '1~4인', '4×6 인화'] },
  },
  {
    id: 'wedding', kind: 'photo', name: '웨딩 포토부스', wordmark: 'VOW!',
    headline: '우리의 장면을 남겨요', lead: '평범한 오늘이 특별한 추억이 되도록',
    steps: ['촬영', '무드 선택', '저장'], startCta: '웨딩 사진 만들기',
    capture: { title: '두 분 모두 정면을 봐 주세요', hint: '두 얼굴을 가이드에 맞춰 주세요', people: 2, shots: 1 },
    options: {
      title: '어떤 순간을 남길까요?', sub: '두 사람의 이야기가 가장 빛나는 장면을 선택해 주세요', cta: '이 장면으로 만들기',
      groups: [
        { id: 'place', label: '장소', look: 'tiles', options: [
          { id: 'garden', label: '가든', swatch: 'linear-gradient(160deg,#f3e6e2,#b9cfa4 60%,#f4c7cf)', prompt: 'an outdoor garden wedding with a flower arch and soft sunlight' },
          { id: 'classic', label: '클래식', swatch: 'linear-gradient(160deg,#faf6ee,#e2d3bd)', prompt: 'a classic elegant wedding hall with ivory drapes and candles' },
          { id: 'city', label: '시티', swatch: 'linear-gradient(160deg,#f2c7b5,#7b8bb0)', prompt: 'a rooftop at sunset overlooking a city skyline' },
        ] },
        { id: 'tone', label: '톤', look: 'swatches', options: [
          { id: 'ivory', label: '아이보리', swatch: '#f4efe4', prompt: 'airy ivory color tone' },
          { id: 'champagne', label: '샴페인', swatch: '#c9a882', prompt: 'warm champagne color tone' },
          { id: 'blush', label: '블러시', swatch: '#f1b9be', prompt: 'soft blush-pink color tone' },
        ] },
      ],
    },
    generating: { title: '우리만의 장면을\n완성하고 있어요', sub: '조금만 기다려 주시면, 특별한 사진이 완성됩니다', stages: ['두 사람 확인 완료', '웨딩 장면 만드는 중', '사진 마무리 대기'] },
    result: { title: '우리의 특별한 한 장', sub: '가장 마음에 드는 디자인을 선택해 주세요' },
    save: { title: '이 순간을 함께 간직하세요', sub: 'QR 코드를 스캔해 사진을 휴대폰에 저장할 수 있습니다' },
    intro: intro('wedding'), script: 'Our Special Day', designs: ['웨딩 액자', '청첩 카드'],
    card: { tag: 'VOW!', desc: '두 사람이 함께 찍으면 가든·클래식·시티 웨딩 화보로. 2인 촬영.', color: '#7a5240', badges: ['AI 생성', '2인', '4×6 인화'] },
  },
  {
    id: 'future-family', kind: 'photo', name: '미래 가족 상상', wordmark: 'FAMILY!',
    headline: '우리의 하루를 상상해요', lead: '두 장의 사진으로 만드는 상상 앨범',
    steps: ['사진', '상상', '우리의 가족'], startCta: '가족 사진 상상하기',
    capture: { title: '두 사람을 한 명씩 찍어 주세요', hint: '성인 두 사람의 사진을 준비해 주세요', people: 2, shots: 2 },
    options: {
      title: '어떤 하루를 만들어볼까요?', sub: '상상 속 가족의 특별한 순간', cta: '이 장면으로 상상하기',
      groups: [
        { id: 'scene', label: '장면', look: 'tiles', options: [
          { id: 'picnic', label: '공원 피크닉', swatch: 'linear-gradient(160deg,#cfe6b8,#7fae6a 60%,#f2d2a8)', prompt: 'a sunny park picnic on a checkered blanket with a pinwheel and a teddy bear' },
          { id: 'home', label: '집에서 하루', swatch: 'linear-gradient(160deg,#f6ece0,#d9c3a5)', prompt: 'a cozy afternoon at home on a sofa in warm window light' },
          { id: 'trip', label: '가족 여행', swatch: 'linear-gradient(160deg,#bfe0f2,#5aa0c8 60%,#f3e1b5)', prompt: 'a family trip at a seaside village on a clear day' },
        ] },
        { id: 'style', label: '스타일', look: 'chips', options: [
          { id: 'photo', label: '사진', prompt: 'natural candid photograph style' },
          { id: 'watercolor', label: '수채화', prompt: 'soft warm watercolor illustration style' },
        ] },
      ],
    },
    generating: { title: '상상 속 하루를 그리고 있어요', sub: 'AI가 만든 상상 이미지예요', stages: ['두 장의 사진 확인 완료', '상상 장면 만드는 중', '앨범 마무리 대기'] },
    result: { title: '함께여서 더 특별한 하루', sub: 'AI가 만든 상상 이미지예요' },
    save: { title: '상상 속 추억을 간직하세요', sub: 'QR로 받거나 바로 인쇄할 수 있어요' },
    creative: '재미로 보는 가족 상상 — AI가 만든 창작 이미지예요. 실제 가족의 모습을 예측하지 않아요',
    intro: intro('future-family'), script: '함께라서, 더 특별한 하루', designs: ['상상 앨범', '폴라로이드'],
    card: { tag: 'FAMILY!', desc: '성인 두 사람을 한 명씩 찍어 상상 속 가족의 하루를 그려요. 재미로 보는 창작 이미지예요.', color: '#c4622d', badges: ['AI 생성', '2인', '창작 이미지'] },
  },
  {
    id: 'music-video', kind: 'mv', name: '뮤직비디오 메이커', wordmark: 'MV!',
    headline: '나만의 15초 뮤직비디오', lead: '촬영하고, 음악을 고르면 완성',
    steps: ['15초 촬영', '음악·스타일', '영상 저장'], startCta: '뮤직비디오 만들기',
    capture: { title: '15초 동안 자유롭게 움직여요', hint: '춤을 추거나, 노래하거나, 어떤 모습이든 좋아요!', people: 1, shots: 1 },
    options: {
      title: '어떤 무드로 만들까요?', sub: '음악과 영상 스타일을 골라 주세요', cta: '영상 만들기',
      groups: [
        { id: 'genre', label: '음악 장르', look: 'chips', options: [
          { id: 'synthpop', label: '신스팝' }, { id: 'lofi', label: '로파이' },
        ] },
        { id: 'style', label: '영상 스타일', look: 'tiles', options: [
          { id: 'neon', label: '네온', swatch: 'linear-gradient(160deg,#3b1d8f,#e040c8 70%,#28d0ff)' },
          { id: 'film', label: '필름', swatch: 'linear-gradient(160deg,#4a3b2b,#a88a5c)' },
          { id: 'dream', label: '드림', swatch: 'linear-gradient(160deg,#d9d0ff,#f6c9e6 60%,#bfe6ff)' },
        ] },
      ],
    },
    generating: { title: '당신의 무대를 만들고 있어요', sub: '촬영한 영상에 음악과 색감을 입히는 중이에요', stages: ['장면 정리', '스타일 적용', '영상 마무리'] },
    result: { title: '나의 뮤직비디오 완성', sub: '촬영한 영상에 음악·색감 효과를 입힌 편집 영상이에요' },
    save: { title: '휴대폰에 담아가세요', sub: '카메라로 QR을 스캔하세요' },
    creative: 'AI가 새로 만든 영상이 아니라, 촬영한 15초 영상에 음악과 효과를 입힌 편집 영상이에요',
    intro: intro('music-video'), script: 'Music Video Your Way', designs: ['영상', '영상'],
    card: { tag: 'MV!', desc: '15초 동안 춤추고 노래하면 음악·네온·필름 효과를 입힌 영상이 되고, QR로 받아요. (AI 영상이 아닌 편집 영상)', color: '#6a3fe0', badges: ['영상 15초', '음악 합성', 'QR 다운로드'] },
  },
  {
    id: 'memory-movie', kind: 'movie', name: '추억 무비 메이커', wordmark: 'REPLAY!',
    headline: '우리의 순간을 한 편으로', lead: '사진과 음악으로 만드는 추억 영상',
    steps: ['사진 5~20장', '음악·문구', '영상 저장'], startCta: '추억 영상 만들기',
    capture: { title: '함께 담을 사진을 골라요', hint: '작은 사진들이 모여, 특별한 이야기가 됩니다', people: 1, shots: 1 },
    options: {
      title: '추억에 음악을 더해요', sub: '사진 속 순간이, 더 특별한 이야기가 되는 마법', cta: '영상 완성하기',
      groups: [
        { id: 'music', label: '음악', look: 'chips', options: [
          { id: 'acoustic', label: '어쿠스틱', sub: '따뜻한 감성' }, { id: 'piano', label: '피아노', sub: '잔잔한 무드' }, { id: 'cinematic', label: '시네마틱', sub: '영화 같은 순간' },
        ] },
        { id: 'length', label: '영상 길이', look: 'chips', options: [
          { id: '15', label: '15초' }, { id: '30', label: '30초' },
        ] },
        { id: 'title', label: '영상 제목', look: 'chips', options: [
          { id: 'season', label: '우리의 계절' }, { id: 'again', label: '좋은 날, 또 기억하자' }, { id: 'moments', label: '함께한 모든 순간' },
        ] },
      ],
    },
    generating: { title: '추억을 한 편으로 엮고 있어요', sub: '소중한 순간을 하나의 영화가 되는 중이에요', stages: ['사진 정리', '음악 맞추기', '영상 마무리'] },
    result: { title: '우리의 추억이\n영화가 됐어요', sub: '평범했던 순간이, 특별한 영화가 되어 돌아왔어요' },
    save: { title: '이 순간을\n오래 간직하세요', sub: '언제든 다시 꺼내볼 수 있는 영화로 남겨요' },
    creative: '올린 사진을 순서대로 이어 붙인 편집 영상이에요(AI 영상 아님)',
    intro: intro('memory-movie'), script: 'Memories make a brighter you', designs: ['영상', '영상'],
    card: { tag: 'REPLAY!', desc: '휴대폰으로 사진 5~20장을 올리고 순서·음악·제목을 고르면 추억 영상이 되고, QR로 받아요.', color: '#6b4a2b', badges: ['휴대폰 업로드', '영상', 'QR 다운로드'] },
  },
  {
    id: 'housing-movein', kind: 'photo', quiet: true, consent: geminiConsent('사진 한 줄 축하 코멘트 만들기(사람은 기기 안에서 오려 우리 집 배경에 얹어요 — 2026-12-07)'), name: '입주 기념사진', wordmark: 'MOVE IN!',
    headline: '우리 집 첫날을\n한 장에 남겨요', lead: '혼자도, 가족·친구와 함께도 — 새 집 입주 기념사진을 찍어 드려요',
    steps: ['함께 촬영', '우리 집 고르기', '기념 인화'], startCta: '입주 사진 찍기',
    capture: { title: '모두 정면을 봐 주세요', hint: '혼자도, 가족·친구와 함께도 좋아요(최대 4명). 모든 얼굴이 화면에 들어오게 서 주세요', people: 1, shots: 1, group: true },
    options: {
      title: '어떤 집에 입주할까요?', sub: '입주할 우리 집을 골라 주세요', cta: '이 집으로 입주하기',
      groups: [
        { id: 'home', label: '우리 집', look: 'tiles', options: [
          { id: 'apartment', image: housingArt('movein', 'home', 'apartment'), label: '새 아파트 거실', sub: '큰 창 · 공원 뷰', swatch: 'linear-gradient(160deg,#e9f1f7,#a9c8de 55%,#7fb37a)', prompt: 'standing together in the bright, newly finished living room of a Korean apartment on move-in day: clean light wood floors, a big window with a green park view, a few taped cardboard moving boxes on the floor' },
          { id: 'house', image: housingArt('movein', 'home', 'house'), label: '마당 있는 집', sub: '잔디 마당 · 현관', swatch: 'linear-gradient(160deg,#f6efe2,#d9b98c 55%,#7aa86a)', prompt: 'standing together in front of the wooden front door of a small new two-story house with a lawn yard and a little flower bed on move-in day, a few moving boxes on the porch, clear blue sky' },
          { id: 'first', image: housingArt('movein', 'home', 'first'), label: '첫 독립 원룸', sub: '햇살 드는 내 방', swatch: 'linear-gradient(160deg,#fff4dc,#f2cf8f 60%,#c7a07a)', prompt: 'standing together in a sunny, newly furnished small studio apartment on move-in day: a loft bed, a desk by the window, potted plants, a few half-opened moving boxes' },
          // 2026-12-07 사용자: 「손에 들 것」을 빼고 주거 형태를 더 다양하게 — 한옥 · 전원주택 · 도심 빌라(그림 · 배경 Gemini 3 Pro Image · R&D 키)
          { id: 'hanok', image: housingArt('movein', 'home', 'hanok'), label: '한옥', sub: '대청마루 · 마당', swatch: 'linear-gradient(160deg,#f3e6d0,#c9a27a 55%,#6f8a9c)', prompt: 'standing together in the stone-paved courtyard of a newly renovated Korean hanok on move-in day: a wooden daecheong-maru porch, curved dark tiled roof, paper-lattice doors, a few moving boxes on the maru' },
          { id: 'country', image: housingArt('movein', 'home', 'country'), label: '전원주택', sub: '텃밭 · 산 풍경', swatch: 'linear-gradient(160deg,#eef5e6,#a9c98a 55%,#5f8a5a)', prompt: 'standing together in the front yard of a small new country house in a peaceful Korean village on move-in day: a vegetable garden and flower beds, a low wooden fence, green mountains behind' },
          { id: 'villa', image: housingArt('movein', 'home', 'villa'), label: '도심 빌라', sub: '아늑한 골목', swatch: 'linear-gradient(160deg,#f6e6dc,#c98f6f 55%,#8a6a5a)', prompt: 'standing together at the entrance of a cozy, newly renovated low-rise brick villa in a quiet Seoul alley on move-in day: potted plants and flowers along the steps, a few moving boxes, warm sunlight' },
        ] },
      ],
    },
    generating: { title: '새 집에\n입주하는 중이에요', sub: '모두의 얼굴 그대로, 우리 집 첫날을 만들고 있어요', stages: ['사진 확인', '새 집 꾸미는 중', '기념사진 마무리'] },
    result: { title: '입주를 축하해요!', sub: '마음에 드는 기념 디자인을 골라 주세요' },
    save: { title: '우리 집 첫날을 간직하세요', sub: 'QR로 받거나 바로 인쇄할 수 있어요' },
    intro: intro('housing-movein'), script: 'Welcome Home', designs: ['에디토리얼 홈', '우리 집 문패'], // 2026-12-08 2차 인화 다시 디자인(movein-print.ts)
    card: { tag: 'MOVE IN!', desc: '혼자도 가족·친구와 함께도 — 새 아파트 · 마당 있는 집 · 원룸 · 한옥 · 전원주택 · 빌라 중 우리 집을 골라, 얼굴 그대로 입주 기념사진을 4×6으로 뽑아 줘요.', color: '#2e6a96', badges: ['1~4인', '얼굴 그대로', '4×6 인화'] },
  },
  {
    id: 'housing-cover', kind: 'photo', name: '드림하우스 매거진', wordmark: 'COVER!',
    headline: '내가 꿈꾸는 집,\n잡지 표지가 되다', lead: '꿈꾸는 인테리어 속 주인공이 되어 매거진 표지를 찍어 보세요',
    steps: ['촬영', '인테리어', '표지 완성'], startCta: '표지 모델 되기',
    capture: { title: '표지 모델처럼\n정면을 봐 주세요', hint: '얼굴과 어깨가 가이드 안에 들어오게 서 주세요', people: 1, shots: 1 },
    options: {
      title: '어떤 집이 내 스타일일까요?', sub: '꿈꾸는 인테리어와 포즈를 골라 주세요', cta: '이 집으로 표지 찍기',
      groups: [
        { id: 'room', label: '인테리어', look: 'tiles', options: [
          { id: 'nordic', image: housingArt('cover', 'room', 'nordic'), label: '북유럽', sub: '화이트 우드 · 패브릭', swatch: 'linear-gradient(160deg,#fbf8f2,#e3d5c0 60%,#b9c7c9)', prompt: 'a Scandinavian-style home interior: white walls, light oak wood, soft linen fabrics, a woven rug, pendant lamp and plenty of daylight' },
          { id: 'modern', image: housingArt('cover', 'room', 'modern'), label: '모던 미니멀', sub: '콘크리트 · 블랙', swatch: 'linear-gradient(160deg,#e9e7e3,#9a9690 55%,#1f1f1f)', prompt: 'a modern minimalist home interior: polished concrete, matte black fixtures, a low sofa, sculptural lighting and clean empty surfaces' },
          { id: 'plant', image: housingArt('cover', 'room', 'plant'), label: '플랜테리어', sub: '초록 식물 가득', swatch: 'linear-gradient(160deg,#eef3e4,#8fb47a 55%,#3f6b45)', prompt: 'a lush plant-filled home interior (planterior): many large green houseplants, hanging plants, rattan furniture and warm sunlight' },
          { id: 'hanok', image: housingArt('cover', 'room', 'hanok'), label: '모던 한옥', sub: '서까래 · 창호', swatch: 'linear-gradient(160deg,#f6efe2,#c9a77c 55%,#6b4f35)', prompt: 'a modern hanok home interior: exposed wooden rafters, paper lattice windows (changho), warm wooden floors and simple modern furniture' },
        ] },
        { id: 'pose', label: '포즈', look: 'chips', options: [
          { id: 'sofa', image: housingArt('cover', 'pose', 'sofa'), label: '소파에 앉아', prompt: 'sitting relaxed on the sofa, looking at the camera with a confident, warm smile' },
          { id: 'window', image: housingArt('cover', 'pose', 'window'), label: '창가에 서서', prompt: 'standing by a large window in soft daylight, looking at the camera' },
          { id: 'kitchen', image: housingArt('cover', 'pose', 'kitchen'), label: '주방에서', prompt: 'leaning on a kitchen island with a coffee cup, looking at the camera' },
        ] },
      ],
    },
    generating: { title: '표지를\n촬영하는 중이에요', sub: '꿈꾸는 집 속의 나를 매거진 화보로 만들고 있어요', stages: ['사진 확인', '인테리어 화보 촬영 중', '표지 편집'] },
    result: { title: '이번 호 표지 모델은 나', sub: '마음에 드는 표지 디자인을 골라 주세요' },
    save: { title: '나의 표지를 가져가세요', sub: 'QR로 받거나 바로 인쇄할 수 있어요' },
    intro: intro('housing-cover'), script: 'My Dream Home', designs: ['매거진 표지', '인테리어 화보'],
    card: { tag: 'COVER!', desc: '북유럽·모던·플랜테리어·모던 한옥 — 꿈꾸는 집 속 주인공이 되어 인테리어 매거진 표지를 찍어요.', color: '#c2412d', badges: ['AI 생성', '매거진 표지', '4×6 인화'] },
  },
  {
    id: 'housing-2046', kind: 'photo', quiet: true, consent: geminiConsent('미래 도시 주민 사진 한 장과 한 줄 코멘트 만들기'), name: '2046 미래 도시 주민', wordmark: '2046!',
    headline: '20년 뒤,\n나는 어떤 도시에 살까', lead: '숲이 된 빌딩, 바다 위 마을 — 미래 도시의 주민이 되어 보세요',
    steps: ['촬영', '미래 도시', '주민 카드'], startCta: '미래 도시로 이사 가기',
    capture: { title: '미래 주민 사진을\n찍어 볼게요', hint: '얼굴과 어깨가 가이드 안에 들어오게 서 주세요', people: 1, shots: 1 },
    options: {
      title: '어느 미래 도시에 살아 볼까요?', sub: '도시와 시간을 골라 주세요', cta: '이 도시로 이사 가기',
      groups: [
        { id: 'city', label: '미래 도시', look: 'tiles', options: [
          { id: 'forest', image: housingArt('2046', 'city', 'forest'), label: '수직 숲 도시', sub: '나무로 덮인 타워', swatch: 'linear-gradient(160deg,#e3f2e6,#6fb68a 55%,#2d6a54)', prompt: 'a future green city of 2046 with tall residential towers covered in trees and hanging gardens, sky bridges between buildings, clean air' },
          { id: 'ocean', image: housingArt('2046', 'city', 'ocean'), label: '바다 위 마을', sub: '플로팅 하우스', swatch: 'linear-gradient(160deg,#e2f4fb,#6cc3e0 55%,#1f6f9a)', prompt: 'a future floating neighborhood of 2046 on calm blue sea: modular floating homes with solar roofs, wooden boardwalks and small gardens' },
          { id: 'smart', image: housingArt('2046', 'city', 'smart'), label: '스마트 마을', sub: '드론 · 자율 셔틀', swatch: 'linear-gradient(160deg,#ece9ff,#8b84f0 55%,#2b2a6e)', prompt: 'a friendly future smart neighborhood of 2046: low-rise homes with solar glass, small delivery drones in the sky, a rounded self-driving shuttle and a community park' },
        ] },
        { id: 'time', label: '시간', look: 'chips', options: [
          { id: 'day', image: housingArt('2046', 'time', 'day'), label: '맑은 낮', prompt: 'bright clear daylight' },
          { id: 'sunset', image: housingArt('2046', 'time', 'sunset'), label: '노을', prompt: 'warm golden sunset light' },
          { id: 'night', image: housingArt('2046', 'time', 'night'), label: '빛나는 밤', prompt: 'a calm night with soft glowing city lights' },
        ] },
      ],
    },
    generating: { title: '미래 도시로\n이사하는 중이에요', sub: '20년 뒤 도시의 주민이 된 나를 만들고 있어요', stages: ['사진 확인', '미래 도시 짓는 중', '주민 카드 발급'] },
    result: { title: '2046 미래 도시에\n오신 걸 환영해요', sub: '마음에 드는 디자인을 골라 주세요' },
    save: { title: '미래의 나를 가져가세요', sub: 'QR로 받거나 바로 인쇄할 수 있어요' },
    creative: '재미로 상상해 보는 미래 도시 — AI가 만든 창작 이미지예요. 실제 계획이나 미래를 예측하지 않아요',
    intro: intro('housing-2046'), script: 'See you in 2046', designs: ['미래 주민 카드', '미래 도시 포스터'],
    card: { tag: '2046!', desc: '수직 숲 도시·바다 위 마을·스마트 마을 — 20년 뒤 미래 도시의 주민이 된 나를 주민 카드로 뽑아요.', color: '#1d8a78', badges: ['AI 생성', '창작 이미지', '4×6 인화'] },
  },
  // ANSAN 타임캡슐 — 타임캡슐 LATER!(10·20년 후의 나)를 축제용으로: 혼자~4명 한 컷 → 지금·10·20·30년 후 사진 네 컷.
  // 직원 없이 쓰게 옵션 고르기를 없앴다(장면은 컷마다 정해 둠: 미래 과학관 → 초록 미래 도시 → 우주 정거장). 흐름은 StripFlow.tsx
  {
    id: 'ansan-2026', kind: 'strip', event: true, name: 'AI 포토존 · 미래로 가는 타임캡슐', wordmark: 'LATER!',
    headline: '10년, 20년, 30년 뒤\n우리는 어떤 모습일까?', lead: '함께 한 장 찍으면 AI가 미래의 우리를 네 컷 사진으로 만들어 드려요',
    steps: ['함께 촬영', 'AI 미래 여행', '사진 인화'], startCta: '타임캡슐 열기',
    capture: { title: '모두 화면 안에\n들어와 주세요', hint: '혼자도, 가족·친구와 함께도 좋아요(최대 4명). 아기는 안고 찍어도 돼요', people: 1, shots: 1, group: true },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '미래로\n여행하는 중이에요', sub: '10년 · 20년 · 30년 뒤의 우리를 한꺼번에 만들고 있어요', stages: ['얼굴 확인', '미래 세 장면', '사진 완성'] },
    result: { title: '미래의 우리를\n만났어요', sub: '이제 프레임을 고르고 인화해요' },
    save: { title: '타임캡슐을 가져가세요', sub: '아래 출구로 사진이 나와요 · 휴대폰에도 저장할 수 있어요' },
    creative: 'AI가 만든 재미로 보는 상상 사진이에요. 실제 미래 모습과는 달라요',
    intro: '/assets/booth-programs/asv/sample.webp', script: 'See you later!', designs: ['ASV 화이트', 'ASV 블랙'],
    card: { tag: 'LATER!', desc: '혼자~4명이 한 컷을 찍으면 지금·10년·20년·30년 뒤의 우리를 2×6 사진 네 컷으로 뽑아요.', color: '#5b55d6', badges: ['AI 생성', '1~4인', '2×6 사진'] },
  },
  // LATER! 나중 박사의 타임캡슐 — ANSAN 타임캡슐(위)을 행사 표기 없는 일반 프로그램으로. 늘 영상판(나중 박사의 창고 → 캡슐 안 일인칭 → 2036 · 2046 · 2056 → 돌아와 네 컷).
  // 생성 · 인화물은 ANSAN 과 같다(/api/photobooth/timecapsule, strip-print.ts — 글자만 LATER_SIGN). 화면 LaterFlow.tsx · later.css, 그림 · 영상 public/assets/booth-programs/later-video
  {
    id: 'later', kind: 'strip', name: '나중 박사의 타임캡슐', wordmark: 'LATER!',
    headline: '10년, 20년, 30년 뒤\n우리를 만나러 가요', lead: '나중 박사의 타임캡슐을 타고 미래의 우리를 만나 네 컷 사진으로 가져와요',
    steps: ['캡슐 탑승 · 촬영', '시간 여행', '네 컷 인화'], startCta: '타임캡슐 타기',
    capture: { title: '모두 화면 안에\n들어와 주세요', hint: '혼자도, 가족·친구와 함께도 좋아요(최대 4명). 아기는 안고 찍어도 돼요', people: 1, shots: 1, group: true },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '시간 여행 중', sub: '10년 · 20년 · 30년 뒤의 우리를 한꺼번에 만들고 있어요', stages: ['얼굴 확인', '미래 세 장면', '사진 완성'] },
    result: { title: '미래의 우리를\n찍어 왔어요', sub: '이제 프레임을 고르고 인화해요' },
    save: { title: '타임캡슐 사진을 가져가세요', sub: '아래 출구로 사진이 나와요 · 휴대폰에도 저장할 수 있어요' },
    creative: 'AI가 만든 재미로 보는 상상 사진이에요. 실제 미래 모습과는 달라요',
    intro: '/assets/booth-programs/later-video/garage.webp', script: 'See you later!', designs: ['화이트', '블랙'],
    card: { tag: 'LATER!', desc: '나중 박사의 타임캡슐을 타고 10 · 20 · 30년 뒤의 우리를 만나요 — 혼자~4명 한 컷이 2×6 사진 네 컷으로.', color: '#1f4fd8', badges: ['AI 생성', '영상판', '1~4인', '2×6 사진'] },
  },
  // CHEESE! 스튜디오 — 늘 영상판(포토그래퍼 온유: 입구 라운지 → 카메라 뒤 네 컷 촬영 → 모니터석 프레임 고르기 → 인화 데스크 → 배웅).
  // AI 없이 찍은 네 컷을 기기 안에서 4×6 세로 2×2 로(cheese-print.ts, 프레임 8종). 화면 CheeseFlow.tsx · cheese.css, 그림 · 영상 public/assets/booth-programs/cheese-video
  {
    id: 'cheese', kind: 'studio', name: '치즈 스튜디오', wordmark: 'CHEESE!',
    headline: '오늘의 우리를\n네 컷에 담아요', lead: '포토그래퍼 온유와 네 컷을 찍고, 프레임을 골라 4×6 사진으로 가져가요',
    steps: ['네 컷 촬영', '프레임 고르기', '인화'], startCta: '촬영 시작하기',
    capture: { title: '카메라를 보고\n웃어 주세요', hint: '혼자도, 친구 · 가족과 함께도 좋아요. 모두 화면 안에 들어와 주세요', people: 1, shots: 1, group: true },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '', sub: '', stages: ['', '', ''] },
    result: { title: '네 컷이\n완성됐어요', sub: '프레임을 고르고 인화해요' },
    save: { title: '사진을 가져가세요', sub: '아래 출구로 사진이 나와요 · 휴대폰에도 저장할 수 있어요' },
    intro: '/assets/booth-programs/cheese-video/lounge.webp', script: 'Say cheese!', designs: ['화이트', '블랙'],
    card: { tag: 'CHEESE!', desc: '포토그래퍼 온유의 스튜디오에서 네 컷을 찍고 프레임 8종 중 하나를 골라 4×6 세로 2×2 사진으로 뽑아요.', color: '#111111', badges: ['영상판', '네 컷', '프레임 8종', '4×6 인화'] },
  },
  // TONE! 퍼스널 컬러 — 늘 영상판(컬러 디렉터 유채: 네 계절 문이 있는 홀 → 색 비단 세트에서 한 장 → 비단 방 진단 → 손님의 계절에서 결과 · 인화).
  // 유형은 기기가 잰 색으로(garment-recolor.ts · color-rules.ts), AI 는 풀이 글만(/api/photobooth/tone). 화면 ToneFlow.tsx · tone.css, 인화 tone-print.ts, 영상 public/assets/booth-programs/tone-video
  {
    id: 'tone', kind: 'tone', name: '퍼스널 컬러 스튜디오', wordmark: 'TONE!',
    headline: '나를 가장 빛내는\n색을 찾아요', lead: '사진 한 장을 찍으면 어울리는 색을 찾아 드리고, 그 색을 배경으로 4×6 사진을 만들어요',
    steps: ['촬영', '컬러 진단', '인화'], startCta: '내 컬러 찾기',
    capture: { title: '정면을 보고\n편하게 서 주세요', hint: '안경과 모자는 벗고, 머리는 귀 뒤로 넘겨 주세요. 혼자 찍을 때 가장 정확해요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '', sub: '', stages: ['', '', ''] },
    result: { title: '나의 컬러를\n찾았어요', sub: '색을 눌러 배경을 바꿔 보세요' },
    save: { title: '사진을 가져가세요', sub: '아래 출구로 사진이 나와요 · 휴대폰에도 저장할 수 있어요' },
    intro: '/assets/booth-programs/tone-video/hall.webp', script: 'Find your tone!', designs: ['진단 카드', '컬러 포스터'],
    card: { tag: 'TONE!', desc: '컬러 디렉터 유채의 색 미술관에서 한 장을 찍으면 퍼스널 컬러 8유형을 진단하고, 나의 베스트 컬러를 배경으로 4×6 사진을 뽑아요.', color: '#d9582f', badges: ['영상판', '퍼스널 컬러 8유형', '4×6 인화'] },
  },
  // COLOR! — 「스무살까지 0.01, 가능성은 무한대 · 1999」 AI 퍼스널 컬러 진단(경기도, 2026-12). TONE! 을 바탕으로 한 행사 프로그램. 화면 · 영상 · 진단은 TONE! 그대로(ToneFlow.tsx 가 id 로 갈래),
  // 인화는 결과지(측정 눈금 · 어울리는 색 · 피할 색 · 스타일 가이드 · 코디 · 행사명 그림 · 경기도 로고 · QR) 세로 · 가로 둘 중 하나. 행사 정보는 tone-event.ts TONE_EVENT
  {
    id: 'color', kind: 'tone', name: 'AI 퍼스널 컬러 진단', wordmark: 'COLOR!',
    headline: '나를 가장 빛내는\n색을 찾아요', lead: '거울 앞에서 한 장을 찍으면 어울리는 색을 찾아 드리고, AI 화보가 든 퍼스널 컬러 결과지를 4×6으로 뽑아 드려요',
    steps: ['거울 앞 촬영', '컬러 진단', '결과지 인화'], startCta: '내 컬러 찾기',
    capture: { title: '정면을 보고\n편하게 서 주세요', hint: '안경과 모자는 벗고, 머리는 귀 뒤로 넘겨 주세요. 혼자 찍을 때 가장 정확해요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '', sub: '', stages: ['', '', ''] },
    result: { title: '나의 컬러를\n찾았어요', sub: '색을 눌러 배경을 바꿔 보세요' },
    save: { title: '결과지를 가져가세요', sub: '아래 출구로 결과지가 나와요 · 휴대폰에도 저장할 수 있어요' },
    intro: '/assets/booth-programs/tone-video/hall.webp', script: 'Find your tone!', designs: ['결과지 세로', '결과지 가로'],
    card: { tag: 'COLOR!', desc: '「스무살까지 0.01, 가능성은 무한대」 행사 AI 퍼스널 컬러 진단. 메이크업숍 거울 앞에서 한 장을 찍으면 유채가 천을 대 보며 퍼스널 컬러 8유형을 진단하고, AI 화보 · 측정 눈금 · 어울리는 색 · 스타일 가이드가 담긴 결과지를 4×6으로 뽑아요.', color: '#33a6d7', badges: ['영상판', '퍼스널 컬러 8유형', '행사 결과지', '4×6 인화'] },
  },
  // SKIN! AI 스킨케어 분석 — 늘 영상판(스킨케어 연구원 이슬: 연구소 입구 → 상담 탁자 질문 둘 → 둥근 조명 거울 한 장 → 분석 책상 → 루틴 카운터에서 결과 · 결과지).
  // AI 는 사진 · 답으로 점수 · 루틴(/api/photobooth/skin, 늦거나 실패하면 답으로 만든 결과 — skin.ts). 화면 SkinFlow.tsx · skin.css, 인화 skin-print.ts, 영상 public/assets/booth-programs/skin-video
  {
    id: 'skin', kind: 'skin', name: 'AI 스킨케어 분석', wordmark: 'SKIN!',
    headline: '사진 한 장으로\n내 피부를 읽어요', lead: '질문 두 개에 답하고 얼굴을 한 장 찍으면, 피부 컨디션 다섯 가지와 나에게 맞는 아침 · 저녁 루틴을 4×6 결과지로 뽑아 드려요',
    steps: ['질문 · 촬영', '피부 분석', '결과지 인화'], startCta: '내 피부 보기',
    capture: { title: '조명을 정면으로 보고\n서 주세요', hint: '앞머리는 살짝 넘기고, 혼자 찍을 때 가장 정확해요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '', sub: '', stages: ['', '', ''] },
    result: { title: '나의 피부를\n읽었어요', sub: '루틴을 결과지로 가져가세요' },
    save: { title: '결과지를 가져가세요', sub: '아래 출구로 결과지가 나와요 · 휴대폰에도 저장할 수 있어요' },
    intro: '/assets/booth-programs/skin-video/lab.webp', script: 'Read your skin!', designs: ['결과지', '결과지'],
    card: { tag: 'SKIN!', desc: '스킨케어 연구원 이슬의 식물 연구소에서 질문 두 개에 답하고 얼굴을 한 장 찍으면, AI 가 수분 · 유분 · 피부결 · 톤 · 진정 다섯 가지를 보고 아침 · 저녁 루틴이 든 4×6 결과지를 뽑아요.', color: '#4f7a62', badges: ['영상판', '피부 다섯 항목', '아침 · 저녁 루틴', '4×6 결과지'] },
  },
  // ───── 펀그라운드 별내(9~19세) 견적 A안 새 프로그램 — 얼굴은 그대로, 옷 · 배경만. 1~4명. 생성은 Seedream 5.0 Flash 먼저(image-models.ts) ─────
  {
    id: 'quest', kind: 'photo', site: 'funground', name: '판타지 모험', wordmark: 'QUEST!',
    headline: '오늘, 나는\n모험의 주인공', lead: '얼굴은 그대로, 모험가 옷과 배경만 바뀌어요',
    steps: ['촬영', '세계관 · 망토', '모험 포스터'], startCta: '모험 떠나기',
    capture: { title: '모험가의 얼굴을\n담아 주세요', hint: '혼자도, 친구와 함께도 좋아요(최대 4명). 모든 얼굴이 화면에 들어오게 서 주세요', people: 1, shots: 1, group: true },
    options: {
      title: '어느 세계로 떠날까요?', sub: '세계관과 망토 색을 골라 주세요', cta: '이 모험으로 떠나기',
      groups: [
        { id: 'world', label: '세계관', look: 'tiles', options: [
          { id: 'magic-school', label: '마법 학교', sub: '떠다니는 촛불 · 마법책', swatch: 'radial-gradient(circle at 30% 25%,#ffe9a8 0 6%,transparent 7%),radial-gradient(circle at 70% 35%,#ffe9a8 0 5%,transparent 6%),linear-gradient(170deg,#3b2a6e,#1a1236 70%)', prompt: 'the grand hall of an original fantasy magic academy: floating candles, tall arched stained-glass windows, shelves of spell books and a softly glowing crystal orb (no school crests or emblems). Everyone wears a plain apprentice wizard robe with a hooded cape — no crest, badge or emblem anywhere and no striped school tie; they may hold a carved wooden wand or a spell book' },
          { id: 'dragon', label: '용의 계곡', sub: '착한 용 · 노을', swatch: 'linear-gradient(170deg,#f7a35c,#b8452f 55%,#3d1f2c)', prompt: 'a rocky mountain valley at golden hour with a large, friendly, gentle dragon resting calmly behind them (curious and kind, never scary or attacking). Everyone wears light leather adventurer gear with a satchel; one may hold a rolled treasure map; no weapons' },
          { id: 'forest', label: '숲 속 모험', sub: '반딧불 · 빛나는 버섯', swatch: 'radial-gradient(circle at 25% 70%,#c8ff9a 0 4%,transparent 5%),radial-gradient(circle at 75% 60%,#c8ff9a 0 3%,transparent 4%),linear-gradient(170deg,#2f7a4a,#0f3322 70%)', prompt: 'an enchanted forest trail with sun rays through tall trees, glowing mushrooms and fireflies. Everyone wears a ranger-style tunic, boots and a satchel; one may hold a small glowing lantern; no weapons' },
        ] },
        { id: 'cape', label: '망토 색', look: 'swatches', options: [
          { id: 'crimson', label: '진홍', swatch: '#b3232f', prompt: 'a deep crimson red cape' },
          { id: 'midnight', label: '밤하늘', swatch: '#1d2a6b', prompt: 'a midnight blue cape with tiny silver star embroidery' },
          { id: 'emerald', label: '에메랄드', swatch: '#167a52', prompt: 'an emerald green cape' },
        ] },
      ],
    },
    generating: { title: '모험의 세계로\n들어가는 중이에요', sub: '얼굴은 그대로, 모험가 옷과 배경을 입히고 있어요', stages: ['사진 확인', '모험 장면 그리는 중', '포스터 완성'] },
    result: { title: '모험가 등장!', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '모험의 순간을 가져가세요', sub: '4×6 사진으로 인화해요' },
    creative: '상상 속 모험 장면이에요 — AI가 만든 창작 이미지예요',
    intro: intro('quest'), script: 'Your quest begins', designs: ['모험 포스터', '모험가 카드'],
    card: { tag: 'QUEST!', desc: '마법 학교 · 용의 계곡 · 숲 속 모험 — 얼굴은 그대로, 모험가 옷과 배경만 바꿔요.', color: '#5b3fc4', badges: ['AI 생성', '1~4인', '4×6 인화'] },
  },
  {
    id: 'mvp', kind: 'photo', site: 'funground', name: '스포츠 스타', wordmark: 'MVP!',
    headline: '오늘의 MVP는\n바로 나', lead: '축구 · 농구 · 야구 경기장의 우승 장면 속으로',
    steps: ['촬영', '종목 · 유니폼', '우승 포스터'], startCta: '경기장 입장하기',
    capture: { title: '우승한 표정을\n보여 주세요', hint: '혼자도, 친구와 함께도 좋아요(최대 4명). 모든 얼굴이 화면에 들어오게 서 주세요', people: 1, shots: 1, group: true },
    options: {
      title: '어느 경기장에 설까요?', sub: '종목과 유니폼 색을 골라 주세요', cta: '이 경기로 만들기',
      groups: [
        { id: 'sport', label: '종목', look: 'tiles', options: [
          { id: 'soccer', label: '축구', sub: '결승전 우승', swatch: 'repeating-linear-gradient(90deg,#2e8b3e 0 18%,#279036 18% 36%),#2e8b3e', prompt: 'on the grass pitch of a huge soccer stadium right after winning the final, golden confetti falling, cheering crowd blurred in the background, holding a plain golden trophy (no engraving), wearing a plain soccer kit with shorts and socks' },
          { id: 'basketball', label: '농구', sub: '챔피언전 우승', swatch: 'linear-gradient(170deg,#d98a3d,#9c5420 60%,#3a2010)', prompt: 'on the hardwood court of an indoor basketball arena under bright lights after a championship win, confetti falling, holding a basketball, wearing a plain sleeveless basketball jersey and shorts' },
          { id: 'baseball', label: '야구', sub: '우승의 밤', swatch: 'linear-gradient(170deg,#1b2a4a,#24406e 50%,#3a8a46 51%,#2e7a3c)', prompt: 'on a baseball field infield at night under bright stadium lights after a championship win, fireworks in the sky, holding a baseball glove and ball, wearing a plain baseball uniform and a plain cap' },
        ] },
        { id: 'kit', label: '유니폼 색', look: 'swatches', options: [
          { id: 'red', label: '레드', swatch: '#d2232a', prompt: 'everyone in a red uniform' },
          { id: 'navy', label: '네이비', swatch: '#1c2f6b', prompt: 'everyone in a navy blue uniform' },
          { id: 'white', label: '화이트', swatch: '#f4f4f2', prompt: 'everyone in a white uniform with thin dark trim' },
        ] },
      ],
    },
    generating: { title: '경기장에\n입장하는 중이에요', sub: '얼굴은 그대로, 우승 유니폼과 경기장을 만들고 있어요', stages: ['사진 확인', '우승 장면 만드는 중', '포스터 완성'] },
    result: { title: '오늘의 MVP!', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '우승의 순간을 가져가세요', sub: '4×6 사진으로 인화해요' },
    creative: '상상 속 우승 장면이에요 — AI가 만든 창작 이미지예요',
    intro: intro('mvp'), script: 'Champion of the day', designs: ['우승 포스터', '선수 카드'],
    card: { tag: 'MVP!', desc: '축구 · 농구 · 야구 경기장의 우승 장면. 유니폼에 글자 · 번호 · 로고는 넣지 않아요.', color: '#d9681f', badges: ['AI 생성', '1~4인', '4×6 인화'] },
  },
  {
    id: 'dream', kind: 'photo', site: 'funground', name: '꿈의 직업 포토', wordmark: 'DREAM!',
    headline: '내 꿈의 직업,\n오늘 미리 입어 봐요', lead: '얼굴은 그대로, 그 직업의 옷과 일터만 바뀌어요',
    steps: ['촬영', '꿈의 직업', '꿈 사진'], startCta: '꿈의 일터로 가기',
    capture: { title: '꿈꾸는 얼굴을\n보여 주세요', hint: '혼자도, 친구와 함께도 좋아요(최대 4명). 모든 얼굴이 화면에 들어오게 서 주세요', people: 1, shots: 1, group: true },
    options: {
      title: '어떤 직업을 입어 볼까요?', sub: '꿈의 직업과 장면을 골라 주세요', cta: '이 꿈으로 만들기',
      groups: [
        { id: 'job', label: '꿈의 직업', look: 'tiles', options: [
          { id: 'astronomer', label: '천문학자', sub: '별빛 천문대', swatch: 'radial-gradient(circle at 70% 30%,#fff3b0 0 4%,transparent 5%),radial-gradient(circle at 30% 60%,#fff3b0 0 3%,transparent 4%),linear-gradient(170deg,#2a2f7a,#0b0d2a 70%)', prompt: 'as astronomers at a big observatory at night beside a large telescope under the open dome, a sky full of stars and the Milky Way above, wearing plain warm navy jackets, one pointing up at the stars' },
          { id: 'chef', label: '셰프', sub: '레스토랑 주방', swatch: 'linear-gradient(170deg,#ffe9c9,#f2a65a 60%,#b4562a)', prompt: 'as chefs in a warm, busy restaurant kitchen, wearing white double-breasted chef jackets and tall white chef hats, proudly presenting a beautiful plate of food' },
          { id: 'vet', label: '수의사', sub: '동물 병원', swatch: 'linear-gradient(170deg,#d8f3e6,#6cc7a0 60%,#2f8a68)', prompt: 'as veterinarians in a bright, friendly animal clinic, wearing light blue scrubs with a stethoscope, gently holding a happy puppy or a kitten' },
          { id: 'scientist', label: '과학자', sub: '연구실', swatch: 'radial-gradient(circle at 30% 30%,#a6f0ff 0 7%,transparent 8%),linear-gradient(170deg,#e9f4ff,#7fb2e8 60%,#2b5ea8)', prompt: 'as scientists in a modern laboratory with glowing experiment equipment, wearing white lab coats and clear safety goggles pushed up on the head' },
          { id: 'firefighter', label: '소방관', sub: '소방서', swatch: 'linear-gradient(170deg,#ffd6c2,#e2512f 60%,#8a2412)', prompt: 'as firefighters standing proudly in front of a shiny red fire truck at a fire station, wearing plain tan firefighter turnout gear with reflective stripes and helmets (no text or emblems)' },
          { id: 'game-dev', label: '게임 개발자', sub: '게임 스튜디오', swatch: 'linear-gradient(170deg,#e4d8ff,#8a6af0 60%,#3a2580)', prompt: 'as game developers in a colorful game studio with big monitors showing a bright original fantasy game world (no recognizable games or logos), wearing casual hoodies with headsets around the neck' },
        ] },
        { id: 'moment', label: '어떤 순간을 찍을까요?', look: 'chips', options: [
          { id: 'work', label: '일하는 순간', prompt: 'captured in the middle of doing the job, focused and happy' },
          { id: 'proud', label: '자랑스러운 순간', prompt: 'smiling proudly at the camera like a magazine portrait of the year’s rising star' },
        ] },
      ],
    },
    generating: { title: '꿈의 일터로\n출근하는 중이에요', sub: '얼굴은 그대로, 그 직업의 옷과 일터를 만들고 있어요', stages: ['사진 확인', '꿈의 일터 만드는 중', '사진 완성'] },
    result: { title: '꿈의 직업,\n미리 해 봤어요', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '꿈의 순간을 가져가세요', sub: '4×6 사진으로 인화해요' },
    creative: '꿈을 미리 그려 보는 상상 사진이에요 — AI가 만든 창작 이미지예요',
    intro: intro('dream'), script: 'Dream it, wear it', designs: ['꿈의 직업 포스터', '꿈의 명함'],
    card: { tag: 'DREAM!', desc: '천문학자 · 셰프 · 수의사 · 과학자 · 소방관 · 게임 개발자 — 얼굴은 그대로, 꿈의 직업 옷과 일터로.', color: '#1f8fd0', badges: ['AI 생성', '1~4인', '4×6 인화'] },
  },
  // ───── 연말 시상식(2026-12-15) 「2027 정미년 새해 이야기」 — 부스마다 하나(event: 운영 모드는 modes.ts 행사 항목, 랜딩은 /booth-demo/nh) ─────
  // 키오스크 studio-face · studio-palm, 펀그라운드 FORTUNE! 을 부스 흐름으로. 글은 AI(10초 안에 못 받으면 미리 쓴 문장), 그림은 찍은 사진 그대로(src/lib/booth/programs/reading.ts)
  {
    id: 'nh-face', kind: 'reading', event: true, reading: { subject: 'face' }, name: '화원의 관상', wordmark: 'FACE!',
    // 2026-12-08 사용자 지시: 실제 관상처럼 미간 · 눈썹 · 눈 · 코 · 입 · 인중 · 턱을 재고 평가해 결과를 낸다(face-measure.ts · face-reading.ts). 시상식 밖 행사에도 쓴다
    headline: '옛 관상서의 법도로\n그대의 얼굴을 읽소', lead: '한 컷 찍으면 얼굴을 재어 오관 · 삼정 · 십이궁으로 관상을 풀고, 조선 초상과 함께 관상 감정서로 인화해 드려요',
    steps: ['촬영', '궁 · 나이 · 기색', '관상 풀이 · 감정서'], startCta: '관상 보기',
    capture: { title: '정면을 보고\n입을 편히 다물어 주세요', hint: '관상은 웃지 않은 정면 얼굴로 봐요 · 앞머리는 넘기고 안경은 잠시 벗어 주세요', people: 1, shots: 1 },
    options: {
      title: '어느 궁을\n먼저 볼까요?', sub: '고르시는 동안 얼굴을 재고 초상을 그리고 있어요', cta: '관상 풀기',
      groups: [
        { id: 'topic', label: '십이궁(十二宮)', look: 'tiles', options: [
          // art — 영상판 타일 그림: 대나무 순(관록) · 엽전 꾸러미와 호리병(재백) · 매화 가지의 까치 한 쌍(형제) · 폭포로 뛰어오르는 잉어(천이)
          { id: 'work', label: '관록궁 · 일', sub: '官祿宮 · 이마 가운데', swatch: 'linear-gradient(160deg,#f3e3c3,#c9a24a)', art: '/assets/booth-programs/nh-face-video/topic-work.webp' },
          { id: 'money', label: '재백궁 · 재물', sub: '財帛宮 · 코', swatch: 'linear-gradient(160deg,#f6e7c1,#b8862b)', art: '/assets/booth-programs/nh-face-video/topic-money.webp' },
          { id: 'people', label: '형제궁 · 사람', sub: '兄弟宮 · 두 눈썹', swatch: 'linear-gradient(160deg,#f8dcd2,#d9826b)', art: '/assets/booth-programs/nh-face-video/topic-people.webp' },
          { id: 'challenge', label: '천이궁 · 도전', sub: '遷移宮 · 이마 양옆', swatch: 'linear-gradient(160deg,#f6d3c6,#b3261e)', art: '/assets/booth-programs/nh-face-video/topic-challenge.webp' },
        ] },
        // 유년(流年) — 나이대에 따라 운이 머무는 얼굴 자리(『마의상법』 유년도). 「말하지 않기」면 유년은 빼고 푼다
        // 고르기는 한 쪽에 한 무리씩(2026-12-08 사용자 지시: 고르는 단계를 더) — ReadingFlow 가 groups 차례로 쪽을 넘긴다
        // art — 영상판 타일 그림: 바위 틈 어린 솔(20) · 난초(30) · 다 자란 소나무(40) · 국화(50) · 노송 아래 학(60) · 구름에 가린 달(말하지 않기)
        { id: 'age', label: '나이대를\n골라 주세요', look: 'tiles', options: [
          { id: '20', label: '20대', sub: '이마 · 天庭~印堂', swatch: 'linear-gradient(160deg,#f4ead6,#d8c08e)', art: '/assets/booth-programs/nh-face-video/age-20.webp' },
          { id: '30', label: '30대', sub: '눈썹과 눈 · 山林~太陰', swatch: 'linear-gradient(160deg,#f4ead6,#cfae74)', art: '/assets/booth-programs/nh-face-video/age-30.webp' },
          { id: '40', label: '40대', sub: '코 · 山根~準頭', swatch: 'linear-gradient(160deg,#f4ead6,#c39b5c)', art: '/assets/booth-programs/nh-face-video/age-40.webp' },
          { id: '50', label: '50대', sub: '인중과 입 · 人中~水星', swatch: 'linear-gradient(160deg,#f4ead6,#b4894a)', art: '/assets/booth-programs/nh-face-video/age-50.webp' },
          { id: '60', label: '60대 이상', sub: '턱 · 承漿~地閣', swatch: 'linear-gradient(160deg,#f4ead6,#a4783c)', art: '/assets/booth-programs/nh-face-video/age-60.webp' },
          { id: 'none', label: '말하지 않기', sub: '유년은 빼고 풀어요', swatch: 'linear-gradient(160deg,#f4ead6,#e6dcc6)', art: '/assets/booth-programs/nh-face-video/age-none.webp' },
        ] },
        // 기색(氣色) — 『빙감』 「一年之氣色 春青 · 夏紅 · 秋黃 · 冬白」을 손님이 고른 요즘 마음에(face-reading.ts MOODS)
        { id: 'mood', label: '요즘 마음은\n어떤 빛인가요?', look: 'tiles', options: [
          { id: 'spring', label: '설렘 · 새 출발', sub: '春靑 · 돋는 봄빛', swatch: 'linear-gradient(160deg,#eef2e6,#7fa784)', art: '/assets/booth-programs/nh-face-video/mood-spring.webp' },
          { id: 'summer', label: '열정 · 한창', sub: '夏紅 · 타오르는 여름빛', swatch: 'linear-gradient(160deg,#f6e6dd,#c9573f)', art: '/assets/booth-programs/nh-face-video/mood-summer.webp' },
          { id: 'autumn', label: '뿌듯 · 결실', sub: '秋黃 · 거두는 가을빛', swatch: 'linear-gradient(160deg,#f6ecd6,#c99a3c)', art: '/assets/booth-programs/nh-face-video/mood-autumn.webp' },
          { id: 'winter', label: '차분 · 쉼', sub: '冬白 · 갈무리하는 겨울빛', swatch: 'linear-gradient(160deg,#f3f2ee,#a7abb2)', art: '/assets/booth-programs/nh-face-video/mood-winter.webp' },
        ] },
      ],
    },
    generating: { title: '관상을\n풀고 있소', sub: '얼굴을 재어 오관 · 삼정 · 십이궁을 차례로 보고, 초상을 그리고 있어요', stages: ['얼굴 재기', '관상 풀이 · 초상', '관상 감정서'] },
    result: { title: '관상 감정서', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '관상 감정서를 가져가세요', sub: '4×6 사진으로 인화하고 휴대폰에도 받을 수 있어요' },
    creative: '옛 관상서(『신상전편』)의 법도로 재미로 풀어 본 전통 관상이에요. 건강 · 인연 · 앞날을 판정하지 않아요. 얼굴은 기기 안에서만 재고 저장하지 않아요',
    intro: '/assets/kiosk-expansion/face.webp', script: '觀相', designs: ['초상 감정서', '상도(相圖)'],
    card: { tag: 'FACE!', desc: '얼굴을 재어 오관 · 삼정 · 십이궁 · 유년으로 관상을 풀고, 조선 초상과 함께 관상 감정서로 4×6 인화.', color: '#b3261e', badges: ['얼굴 실측', 'AI 초상', '4×6 감정서'] },
  },
  {
    id: 'nh-saju', kind: 'reading', event: true, reading: { subject: 'face', birth: true }, name: '정미년 사주 이야기', wordmark: 'SAJU!',
    headline: '생년월일로 펼치는\n2027 정미년 이야기', lead: '생년월일을 넣고 한 컷 찍으면, 새해 소원 초상과 만세력으로 본 사주 풀이를 접는 카드로 인화해 드려요',
    steps: ['생년월일', '촬영', '새해 카드'], startCta: '사주 이야기 듣기',
    capture: { title: '새해 카드에 들어갈\n사진을 찍어요', hint: '얼굴과 어깨가 가이드 안에 들어오게 서 주세요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '정미년 이야기를\n펼치는 중이에요', sub: '만세력으로 사주를 세우고, 새해 소원 초상을 그리고 있어요', stages: ['사주 세우기', '초상 · 이야기 쓰는 중', '사주 카드 완성'] },
    result: { title: '2027 정미년 사주 카드', sub: '인화할 디자인을 골라 주세요 — 가운데를 반으로 접는 카드예요' },
    save: { title: '사주 카드를 가져가세요', sub: '4×6 사진으로 인화하고 휴대폰에도 받을 수 있어요' },
    creative: 'AI가 그린 창작 초상과 재미로 보는 사주 이야기예요. 생년월일은 이야기를 만드는 데만 쓰고 저장하지 않아요',
    intro: '/assets/booth-programs/nh/saju-intro.svg', script: '2027 丁未年', designs: ['밤하늘', '한지'],
    card: { tag: 'SAJU!', desc: '생년월일과 한 컷으로, 후광 · 구름의 새해 소원 초상과 오행 색 원국 · 정미년 풀이를 반 접는 4×6 카드로.', color: '#8a1c1c', badges: ['AI 초상', '만세력', '4×6 접는 카드'] },
  },
  {
    id: 'nh-palm', kind: 'reading', event: true, reading: { subject: 'palm' }, name: '새해 손금 이야기', wordmark: 'PALM!',
    headline: '손바닥을 펼치면\n새해 이야기가 열려요', lead: '얼굴 옆으로 손바닥을 펴고 한 컷 — 손을 펼친 모양에서 착안한 새해 덕담을 사진과 함께 인화해 드려요',
    steps: ['손 펴고 촬영', '손금 재기', '손금 감정서'], startCta: '손바닥 펼치기',
    capture: { title: '얼굴 옆으로\n손바닥을 활짝 펴 주세요', hint: '손바닥이 카메라를 보게, 손가락까지 화면 안에 들어오게 해 주세요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '손을 재고\n손금을 긋고 있어요', sub: '손 모양 · 손가락 · 세 큰 손금 · 운명선을 차례로 재고 있어요', stages: ['손 모양 확인', '손금 긋는 중', '손금 감정서 완성'] },
    result: { title: '2027 새해 손금 감정서', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '손금 감정서를 가져가세요', sub: '4×6 사진으로 인화하고 휴대폰에도 받을 수 있어요' },
    // 2026-12-08 — 손을 재어 옛 손금서 · 서양 수상학 법도로 푼다(palm-reading.ts). 인화물은 손만 오린 동양풍 감정서(palm-print.ts)
    creative: '옛 손금서와 서양 수상학의 법도로 재미로 풀어 본 손금이에요. 수명 · 건강 · 인연은 보지 않아요',
    intro: '/assets/kiosk-expansion/palm.webp', script: '2027 丁未年', designs: ['감정서', '掌圖 · 손금 그림'],
    card: { tag: 'PALM!', desc: '손바닥을 펴고 한 컷 — 손 모양 · 손가락 · 세 큰 손금을 재어, 내 손만 오린 손금 감정서를 4×6 으로.', color: '#3b4a7a', badges: ['손 실측', '손금 감정서', '4×6 인화'] },
  },
  // ───── 롯데시네마 월드타워 cine SALON 오픈 이벤트 03 「살롱 데스티니」 AI 신년운세존(2026-12-31 ~ 2027-01-10 · 포토부스 1대 무인) — 사주 + 손금 이어 하기 ─────
  // 생년월일 → 손 촬영 → 얼굴 한 컷(한 사람만) → (손금 · 사주 글을 함께, AI 초상 없음) → 4×6 한 장 = 가로 두 줄(사주 · 손금, 2026-12-29 밤)(saju-palm-print.ts) · 자세한 풀이는 QR. 행사 문구 자리는 src/lib/booth/lotte-cine/brand.ts
  {
    id: 'lotte-cine-saju-palm', kind: 'reading', event: true, reading: { subject: 'palm', birth: true, combo: true }, name: '살롱 데스티니 · AI 신년운세', wordmark: 'cine SALON',
    headline: '27년의 염원을 담은\nAI 신년운세', lead: '생년월일을 넣고 손바닥 · 얼굴을 한 컷씩 찍으면, 사주와 손금을 함께 풀어 내 얼굴이 담긴 신년운세 사진으로 인화해 드려요',
    // 2026-12-26 어사이드 1차 검토 — 화면 글은 「큰 제목 하나 + 지금 할 일 한 줄 + 단추」만(lead · creative 는 시작 · 결과 화면에 안 낸다, lotte-cine.css)
    steps: ['생년월일', '손바닥 · 얼굴', '사진 인화'], startCta: '신년운세 보기', // 「엽서」 → 「사진」(실제는 2×6 필름 두 줄, 2026-12-29 어사이드 3차 Q1 · 사용자 결정)
    // 얼굴 촬영 문구(손 촬영 문구는 SajuPalmFlow 의 PALM_CAPTURE)
    capture: { title: '이제 얼굴을 찍어요', hint: '한 번에 한 분씩 찍어요', people: 1, shots: 1 }, // 2026-12-29 밤 한 사람만(둘 이상이면 안 찍힘)
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '신년운세를 쓰고 있어요', sub: '', stages: ['손금 긋기', '사주 세우기', '사진 그리기'] }, // 한 줄 — 손금 그림을 크게(2026-12-26 어사이드 2차 C5)
    result: { title: '나의 2027 신년운세', sub: '' },
    save: { title: '사진이 나오고 있어요', sub: '' },
    creative: '재미로 보는 사주 · 손금 이야기예요. 생년월일은 이야기를 만드는 데만 쓰고 저장하지 않아요. 손은 이 기기 안에서만 재요',
    intro: '/assets/booth-programs/lotte-cine/kv-stage.jpg', script: '2027 丁未年', designs: ['신년운세 필름 사진', '신년운세 필름 사진'],
    card: { tag: 'cine SALON', desc: '생년월일 · 손바닥 · 얼굴 한 컷 — 사주 결과지(내 얼굴 사진)와 손금 결과지를 cine SALON 필름 두 줄(2×6 가로)로, 휴대폰에도 두 장.', color: '#992b2f', badges: ['한 사람씩', '만세력 · 손금 실측', '2×6 가로 두 장 · QR'] },
  },
  // ───── 주거복지대전(2026-12-16 · 양재 aT센터) 로봇 부스 — 사주 대신 주거 처방(event: 운영 모드는 modes.ts 행사 항목, 데모 랜딩에는 넣지 않음) ─────
  // 문항 · 정책 · 처방 규칙은 housing-policy.ts, 흐름 PolicyFlow.tsx, 인화 policy-print.ts. 화면 · 인화 크기는 로봇 부스에서 쓰려던 nh-saju 와 같다(1280×720 · 4×6)
  {
    id: 'housing-policy', kind: 'policy', event: true, quiet: true, name: '나의 주거 처방전', wordmark: 'HOME FIT!',
    headline: '나에게 맞는 집,\n나에게 맞는 주거복지', lead: '네 가지 질문에 답하고 한 컷 찍으면, 미래의 내 집 사진과 맞춤 주거복지 정책 처방전을 4×6 사진으로 뽑아 드려요',
    steps: ['질문 4개', '촬영', '주거 처방전'], startCta: '주거 처방 받기',
    capture: { title: '미래의 내 집에 들어갈\n사진을 찍어요', hint: '얼굴과 어깨가 가이드 안에 들어오게 서 주세요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '미래의 내 집을\n짓고 있어요', sub: '사진을 내 집 장면에 넣고, 답에 맞는 주거복지 정책을 고르고 있어요', stages: ['정책 고르기', '내 집 사진 만드는 중', '처방전 완성'] },
    result: { title: '나의 주거 처방전', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '주거 처방전을 가져가세요', sub: '4×6 사진으로 인화하고, QR로 정책 안내를 휴대폰에 받아요' },
    creative: 'AI가 만든 합성 사진이에요. 정책은 고른 답에 맞춘 참고 안내이고, 자세한 자격은 마이홈포털에서 확인하세요',
    intro: '/assets/booth-programs/housing-policy.webp', script: 'Find your home fit', designs: ['처방전', '우리 집'],
    card: { tag: 'HOME FIT!', desc: '질문 네 개와 한 컷으로, 미래의 내 집 사진과 맞춤 주거복지 정책 처방전을 4×6 으로. QR 로 정책 공식 안내까지.', color: '#1f6f5c', badges: ['AI 합성', '정책 처방', '4×6 인화', 'QR'] },
  },
  // ───── 주거복지대전 로봇 부스(2026-12-03 새 안) — 「주거복지 AI 토정비결」(12-07 미리내컴 요청 이름): 배산임수 같은 풍수 낱말로 사주 느낌. 12-07 사용자 결정으로 정책 · QR 안내는 뺐다 ─────
  // 문항 · 괘 · 글 검사는 housing-tojeong.ts, 장면 housing-tojeong-scene.ts, 흐름 TojeongFlow.tsx, 인화 tojeong-print.ts. 화면 · 인화 크기는 HOME FIT! 과 같다(1280×720 · 4×6)
  {
    id: 'housing-tojeong', kind: 'tojeong', event: true, quiet: true, name: '주거복지 AI 토정비결', wordmark: '土亭秘訣',
    // 받는 곳은 HOME FIT! 과 같은 모델(portrait.ts PORTRAIT_ATTEMPTS — Seedream 5.0 Flash → Gemini 2.5 Flash Image). 모델을 바꾸면 같이 바꾼다
    consent: [
      ['받는 곳', 'OpenRouter(미국)를 거쳐 ByteDance Seedream(중국), 안 되면 Google Gemini(미국)'],
      ['쓰는 곳', '명당 우리 집 합성 사진 한 장 만들기 — 고른 답은 저장하지 않아요'],
      ['보관', '휴대폰으로 받을 결과 사진만 7일, 그 뒤 지워져요'],
    ],
    headline: '2027 정미년,\n우리 집 운을 풀어 드려요', lead: '띠와 살고 싶은 명당을 고르고 한 컷 찍으면, 명당에 선 우리 집 사진과 올해 우리 집 괘 · 집 운을 4×6 토정비결로 뽑아 드려요',
    steps: ['질문 5개', '촬영', '토정비결'], startCta: '토정비결 보기',
    capture: { title: '명당 우리 집에 들어갈\n사진을 찍어요', hint: '얼굴과 어깨가 가이드 안에 들어오게 서 주세요', people: 1, shots: 1 },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '올해 우리 집 운을\n풀고 있어요', sub: '명당에 우리 집을 짓고, 올해 우리 집 괘를 풀고 있어요', stages: ['괘 짓기', '명당 우리 집 짓는 중', '토정비결 완성'] },
    result: { title: '2027 우리 집 토정비결', sub: '인화할 디자인을 골라 주세요' },
    save: { title: '토정비결을 가져가세요', sub: '4×6 사진으로 인화하고, QR로 휴대폰에도 저장해요' },
    intro: '/assets/booth-programs/housing-tojeong.webp', script: '2027 丁未年', designs: ['목판본', '산가지 괘'], // 부스는 목판본만(12-07) — 산가지 괘는 고르기 화면 없이 코드만
    card: { tag: '土亭秘訣', desc: '띠와 살고 싶은 명당을 고르고 한 컷 — 명당 우리 집 사진, 올해 우리 집 괘와 운, 띠 그림과 새해 덕담을 4×6 토정비결로.', color: '#a33a2c', badges: ['AI 합성', '토정비결', '4×6 인화', 'QR'] },
  },
  // ───── 주거복지대전 미래가족 상상(운영계획(안) 2026-11-27) — 가족이 함께 한 컷 → 10년 뒤 우리 집 거실 가족사진(나이 들기 엔진) → 4×6 · QR ─────
  // 흐름 FamilyFlow.tsx, 인화 family-print.ts, 생성 /api/photobooth/timecapsule(program 'housing-family' · years [10] · 장면 home). 기존 FAMILY!(future-family — 성인 두 명 → 상상 속 가족)와 다른 프로그램
  {
    id: 'housing-family', kind: 'family', event: true, quiet: true, name: '미래가족 상상', wordmark: 'FAMILY!',
    // 2026-12-08 생성 모델 GPT Image 2.6(안 되면 Gemini 3 Pro) — 사람 읽기는 Gemini 그대로(timecapsule-server.ts HOME_ATTEMPTS)
    consent: [['받는 곳', 'OpenRouter(미국)를 거쳐 OpenAI · Google Gemini(미국)'], ...geminiConsent('10년 뒤 가족사진 한 장 만들기(사람마다 얼굴 자리 · 나이 읽기 포함)').slice(1)],
    headline: '10년 뒤 우리 가족,\n우리 집에서 만나요', lead: '함께 한 컷 찍으면 AI가 10년 뒤 우리 가족을 우리 집 거실 사진으로 만들어 4×6으로 뽑아 드려요',
    steps: ['함께 촬영', '10년 뒤로', '가족사진 인화'], startCta: '10년 뒤로 가 보기',
    capture: { title: '모두 화면 안에\n들어와 주세요', hint: '혼자도, 가족 · 친구와 함께도 좋아요(최대 4명). 아기는 안고 찍어도 돼요', people: 1, shots: 1, group: true },
    options: { title: '', sub: '', cta: '', groups: [] },
    generating: { title: '10년 뒤로\n가는 중이에요', sub: '', stages: ['얼굴 확인', '10년 뒤 우리 집', '사진 완성'] },
    result: { title: '10년 뒤 우리 가족', sub: '' },
    save: { title: '가족사진을 가져가세요', sub: '' },
    creative: 'AI가 만든 재미로 보는 상상 사진이에요. 실제 미래 모습과는 달라요',
    intro: '/assets/booth-programs/housing-family.webp', script: 'See you in 2036', designs: ['미래에서 온 엽서', '컬러 스튜디오'], // 2026-12-08 2차 인화 다시 디자인 · 12-09 ① 흑백 가족사진관 → 미래에서 온 엽서(family-print.ts)
    card: { tag: 'FAMILY!', desc: '가족이 함께 한 컷 찍으면 10년 뒤 우리 가족을 우리 집 거실 사진으로 — 모두 같은 햇수만큼 나이 들어요.', color: '#b5562f', badges: ['AI 생성', '1~4인', '4×6 인화'] },
  },
]

export function findProgram(id: string | null | undefined): ProgramDef | null {
  return PROGRAMS.find((p) => p.id === id) ?? null
}

export function isProgramId(id: unknown): id is ProgramId {
  return typeof id === 'string' && (PROGRAM_IDS as readonly string[]).includes(id)
}

/** 옵션 기본값 — 그룹마다 첫 항목 */
export function defaultChoices(program: ProgramDef): Record<string, string> {
  return Object.fromEntries(program.options.groups.map((g) => [g.id, g.options[0].id]))
}

/** 서버·화면 공통 검사 — 모든 그룹에 있는 값을 골랐는지 */
export function validChoices(program: ProgramDef, choices: unknown): Record<string, string> | null {
  if (!choices || typeof choices !== 'object' || Array.isArray(choices)) return null
  const out: Record<string, string> = {}
  for (const group of program.options.groups) {
    const value = (choices as Record<string, unknown>)[group.id]
    if (typeof value !== 'string' || !group.options.some((o) => o.id === value)) return null
    out[group.id] = value
  }
  return out
}

export function optionOf(program: ProgramDef, groupId: string, optionId: string | undefined): ProgramOption | null {
  return program.options.groups.find((g) => g.id === groupId)?.options.find((o) => o.id === optionId) ?? null
}
