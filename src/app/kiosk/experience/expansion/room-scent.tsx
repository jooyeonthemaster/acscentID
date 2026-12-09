'use client'

// ROOM! 우리 집 향 처방 — 기본 화면(HousingModes ScentMode)과 영상판(room-video/RoomVideo)이 함께 쓰는 문항 · AI 요청 · 결과 만들기 · 처방전.
// 2026-12-09 영상판을 만들며 HousingModes 에서 떼어 냈다(동작은 그대로).

import { applyAiAnalysis, type AiAnalysis } from '@/lib/kiosk/expansion/ai'
import { SCENT_QUESTIONS, scentRanked, scentResult, scentRuleRecipe, scentSummary, type Answers } from '@/lib/kiosk/expansion/housing'
import { FAMILY_KO, noteGrams, preferIds, recipeBase, toRecipe, type ScentRecipe } from '@/lib/kiosk/expansion/recipe'
import type { ExperienceResult, Question } from '@/lib/kiosk/expansion/types'

export const ROOM_QUESTIONS: Question[] = SCENT_QUESTIONS.map((q) => ({ key: q.key, title: q.title, note: q.note, type: q.multi ? 'multi' : 'single', max: q.multi, required: true, options: q.options.map(({ id, label, note }) => ({ id, label, note })) }))

export const roomRequest = (answers: Answers) => ({ answers: scentSummary(answers), candidates: [], context: '손님의 주거 환경에 맞춘 홈 프래그런스 블렌드를 짠다. 결과는 조향 레시피 영수증으로 인쇄된다.', recipe: { prefer: preferIds(scentRanked(answers)) } })

export function roomBuild(answers: Answers, analysis: AiAnalysis | null): ExperienceResult {
  const recipe = analysis?.recipe ? toRecipe(analysis.recipe, true, 'roomSpray') : scentRuleRecipe(answers)
  const result = scentResult(answers, recipe)
  return analysis ? applyAiAnalysis(result, analysis) : result
}

export const answered = (q: Question, value: Answers[string] | undefined) => q.type === 'multi' ? Array.isArray(value) && value.length > 0 : typeof value === 'string' && value !== ''

/** 여럿 고르기 — '없어요·다 괜찮아요(none)'는 혼자만. 넘치면 null(안내를 띄운다) */
export function pickNext(q: Question, value: Answers[string] | undefined, id: string): Answers[string] | null {
  if (q.type !== 'multi') return id
  const selected = Array.isArray(value) ? value : []
  if (id === 'none') return selected.includes('none') ? [] : ['none']
  if (selected.includes('none')) return [id]
  if (selected.includes(id)) return selected.filter((v) => v !== id)
  if (selected.length < (q.max ?? Infinity)) return [...selected, id]
  return null
}

/** ROOM! 블렌딩 대기 — 일부러 30초(2026-12-08 사용자: 「로딩이 의도적으로 30초쯤」). AI 가 늦으면 끝날 때까지 97%에서 기다린다 */
export const ROOM_WAIT_MS = 30_000
export const ROOM_WAIT_STEPS: [number, string][] = [[0, '고른 답을 읽는 중'], [7_000, '향료 30종을 맡아 보는 중'], [16_000, '어울리는 두 가지를 고르는 중'], [24_000, '비율을 맞추는 중']]

/** ROOM! 결과의 조향 처방전 — 「룸스프레이 10ml 레시피」 · 향료마다 번호 · 이름 · 계열 / 그램 / 비율 막대 · 베이스(2026-12-03 목업) */
export function RoomRecipe({ recipe }: { recipe: ScentRecipe }) {
  return <section className="ex-room-rx" aria-label={`${recipe.product} 레시피`}>
    <h3>{recipe.product} 레시피</h3>
    <ul>{recipe.notes.map((n) => <li key={n.id} aria-label={`${n.no}번 ${n.name} ${noteGrams(n)} ${n.ratio}%`}>
      <span className="ex-room-rx-name"><b><em>No.{n.no}</em> {n.name}</b><small>{FAMILY_KO[n.family]}</small></span>
      <strong className="ex-room-rx-g">{noteGrams(n)}</strong>
      {/* 비율 막대 — 숫자(%)는 막대 끝 안쪽에 */}
      <span className="ex-room-rx-bar" aria-hidden="true"><i style={{ width: `${n.ratio}%` }}><span>{n.ratio}%</span></i></span>
    </li>)}</ul>
    <p className="ex-room-rx-base">+ {recipeBase(recipe)} <em>{recipe.baseMl}ml</em></p>
  </section>
}
