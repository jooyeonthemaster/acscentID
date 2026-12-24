// 결과 사진 워터마크(서버) — 전용 시험 앱 「포토부스 테스트」(2026-12-24 사용자 지시: 워터마크 'TEST' 를 다 넣기).
// 앱(tools/booth-app/app/main.js)이 우리 API 로 가는 요청마다 머리 X-Booth-Watermark: TEST 를 붙이고,
// 손님이 휴대폰으로 받는 사진을 저장하는 곳(/api/photobooth/result · album)이 이것을 보고 사진에 비스듬히 바둑판으로 찍는다.
// 머리가 없으면(보통 부스 · 데모) 아무것도 안 한다.
//
// 글자는 글꼴 없이 네모 칸(5×7)으로 그린다 — 서버(Vercel)에 글꼴이 없어 SVG <text> 가 빈칸 · 네모로 나올 수 있다.

import sharp from 'sharp'

/** 5×7 칸 글자 — 받는 글자만. 없는 글자가 섞인 머리는 무시한다 */
const GLYPHS: Record<string, string[]> = {
  T: ['11111', '00100', '00100', '00100', '00100', '00100', '00100'],
  E: ['11111', '10000', '10000', '11110', '10000', '10000', '11111'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
  D: ['11110', '10001', '10001', '10001', '10001', '10001', '11110'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  O: ['01110', '10001', '10001', '10001', '10001', '10001', '01110'],
  A: ['01110', '10001', '10001', '11111', '10001', '10001', '10001'],
  P: ['11110', '10001', '10001', '11110', '10000', '10000', '10000'],
  L: ['10000', '10000', '10000', '10000', '10000', '10000', '11111'],
}

/** 요청 머리의 워터마크 글자 — 받을 수 있는 글자(1~12자)만, 아니면 null */
export function watermarkOf(request: Request): string | null {
  const text = (request.headers.get('x-booth-watermark') ?? '').trim().toUpperCase()
  if (!text || text.length > 12 || [...text].some((c) => !GLYPHS[c])) return null
  return text
}

/** 글자를 칸(rect)으로 — 왼쪽 위 (0,0), 칸 크기 cell. 너비를 함께 돌려준다 */
function glyphRects(text: string, cell: number, dx: number, dy: number): { svg: string; width: number } {
  let svg = ''
  let x = 0
  for (const c of text) {
    GLYPHS[c].forEach((row, r) => {
      for (let col = 0; col < row.length; col++) {
        if (row[col] === '1') svg += `<rect x="${(x + col * cell + dx).toFixed(1)}" y="${(r * cell + dy).toFixed(1)}" width="${cell.toFixed(1)}" height="${cell.toFixed(1)}"/>`
      }
    })
    x += 6 * cell // 글자 5칸 + 사이 1칸
  }
  return { svg, width: x - cell }
}

/** JPEG 위에 워터마크를 찍어 JPEG 로 — -28도 바둑판, 흰 칸 + 옅은 그림자(밝은 · 어두운 사진 모두 보이게) */
export async function stampWatermark(jpeg: Buffer, text: string): Promise<Buffer> {
  const meta = await sharp(jpeg).metadata()
  const width = meta.width ?? 1200
  const height = meta.height ?? 1800
  // 짧은 변의 1/9 높이 글자(7칸)
  const cell = Math.max(3, Math.min(width, height) / 9 / 7)
  const shadow = glyphRects(text, cell, cell * 0.25, cell * 0.25)
  const light = glyphRects(text, cell, 0, 0)
  const tileW = light.width + cell * 14
  const tileH = cell * 7 + cell * 10
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
<defs><pattern id="wm" width="${tileW.toFixed(1)}" height="${tileH.toFixed(1)}" patternUnits="userSpaceOnUse" patternTransform="rotate(-28)">
<g fill="#000" fill-opacity="0.22">${shadow.svg}</g><g fill="#fff" fill-opacity="0.42">${light.svg}</g>
</pattern></defs><rect width="100%" height="100%" fill="url(#wm)"/></svg>`
  return sharp(jpeg)
    .composite([{ input: Buffer.from(svg), top: 0, left: 0 }])
    .jpeg({ quality: 90 })
    .toBuffer()
}
