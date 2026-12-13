// SBS 로봇 쇼 녹음 원고 뽑기 — 화면 대사 표(src/lib/booth/robot-show/lines.ts) → design-review/robot-show-sbs/voice/lines.json { text, spoken }
//   npx esbuild scripts/robot-show-lines.ts --bundle --platform=node --outfile=.test-build/robot-show-lines.cjs --log-level=warning && node .test-build/robot-show-lines.cjs
import { writeFileSync } from 'node:fs'
import { spokenOf } from '../src/lib/booth/robot-show/lines'
import { allShowLines } from '../src/lib/booth/robot-show/ments'

const text = allShowLines()
const spoken = Object.fromEntries(Object.entries(text).filter(([, t]) => spokenOf(t) !== t).map(([k, t]) => [k, spokenOf(t)]))
writeFileSync('design-review/robot-show-sbs/voice/lines.json', JSON.stringify({ text, spoken }, null, 1))
console.log(Object.keys(text).length, '줄', Object.keys(spoken).length, '줄은 읽는 소리 따로')
