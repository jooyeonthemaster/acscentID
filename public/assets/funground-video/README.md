# 펀그라운드 별내 영상판 영상(2026-12-05)

`src/components/funground/FgVideo.tsx` 가 쓴다 — 화면 왼쪽 45% 그림 칸에 길잡이 인물 영상을 깐다. 짜임은 `.claude/skills/kiosk-video-flow`
(장면마다 조각 영상, 장면 사이 이동 영상, 모든 조각의 첫 · 끝 프레임 = 그 장면 그림). 1920×1080 · 30fps · H.264 crf 23 · 소리 없음.

한 세계: 펀그라운드 별내 건물 — 모든 프로그램이 같은 복도의 스튜디오 문 앞에서 시작하고(문 안에서 프로그램 강조색 빛), 창밖은 늘 해 진 직후의 파란 밤(기기 랩핑 A안 갤럭시).
화풍은 CHEESE! · 사주 영상판과 같은 3D 애니메이션. 글자 · 로고 · 국기 · 패치 없음. 인물 · 장소는 오리지널.

| 폴더 | 프로그램 | 길잡이 | 장면(차례) |
|---|---|---|---|
| `color/` | COLOR! AI 퍼스널 컬러 | 컬러리스트 서하 | door 복도의 색 아틀리에 문 → desk 상담 탁자 → window 북쪽 창가(촬영) → drape 드레이프 천(분석) → mirror 거울 앞(결과) |
| `next/` | NEXT! AI 미래 직업 탐색 | 진로 탐험가 나래 | gate 탐험 기지 문 → map 지도 테이블(질문) → badge 사진 벽(촬영) → scope 전망대 망원경(AI) → doors 직업 문 셋(결과) |
| `fortune/` | FORTUNE! AI 포춘 | 천문대 해설사 이루 | dome 옥상 천문대 문 → lens 망원경 렌즈(촬영) → dial 별 달력(생일 · 시) → sky 열린 돔 은하수(계산) → card 별자리 아래(결과) |
| `news/` | FUTURE NEWS! 2046 별내 신문 | 2046 기자 미르 | lobby 뉴스룸 문 → studio 사진 코너(촬영 · 확인) → desk 취재 책상(질문 셋) → press 조판기(기사) → front 1면 벽(결과) |
| `dream/` | DREAM! 꿈의 직업 포토 | 스타일리스트 하람 | closet 의상실 문 → camera 촬영 자리 → rack 직업 옷 레일(고르기) → fitting 피팅 커튼(생성) → wall 포스터 벽(결과) |

CHEESE! 는 부스 영상판 그대로(`../booth-programs/cheese-video`, 포토그래퍼 온유) — 펀그라운드에서는 그 폴더의 `hall`(복도 장면) · `move-hall-camera` · `move-print-hall` 을 더 쓴다.

- `<장면>.webp` 장면 그림(조각의 첫 · 끝 프레임) · `hi-<장면>.mp4` 도착 인사 4초 · `idle-<장면>-1|2.mp4` 대기 4초
- `move-<떠남>-<도착>.mp4` 이동 8초 — 앞으로 넷 · 처음으로(마지막 → 문) · 되돌아가기(다시 찍기 등)
- 원본 · 도구 · spec: 저장소 밖 `design-review/funground-video`(캐릭터 시트 `sheets/`, 장면 그림 `tools/fg-art.mjs`, spec `tools/make-specs.mjs`, 내보내기 `tools/publish.sh`). 비용 · 이음매 수치는 docs/funground-demo.md 「영상판」.
- `tiles/<프로그램>.webp` 시작 화면(`/booth-demo/funground/start`) 타일 그림 — 각 영상 첫 장면을 1100×754 로 떠 880px(2026-12-07).
