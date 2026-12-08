# 주거복지대전 5종 글꼴(2026-12-03)

화면은 `src/app/booth/programs/housing-fonts.css`, 인화(캔버스)는 `housing-fonts.ts` 가 같은 이름(hz-*)으로 쓴다.

| 파일 | 원본 | 사용 허가 |
|---|---|---|
| chiron-sung-hk-tojeong.woff2 | Chiron Sung HK(가변 굵기, google/fonts `ofl/chironsunghk`) — 토정비결에 쓰는 한자 · 문장부호 91자 + ASCII 만 남긴 부분집합(2026-12-08 2차: 현대 한지 인쇄물 머리줄 「住居福祉」의 住 · 祉 추가) | SIL OFL 1.1 |
| maruburi-{light,regular,semibold,bold}.woff2 | 마루 부리(네이버, 2023) — 한글 음절 11,172자 · 자모 · ASCII · 기호 | SIL OFL 1.1 |

한자를 새로 쓰면(괘사 · 띠 등) 부분집합을 다시 만든다:
`pyftsubset ChironSungHK[wght].ttf --text-file=<쓰는 한자> --unicodes=U+0020-007E --flavor=woff2 --layout-features='*' --output-file=chiron-sung-hk-tojeong.woff2`
