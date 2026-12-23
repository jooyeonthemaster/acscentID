'use client'

// 관리자 창 → 운영 모드 탭 → 운세 뽑기일 때만 보이는 설정(KioskAdminPanel 이 이 모드에서만 싣는다).
// 스킨 · 등급 비율 · 흉 · 궁금한 것 고르기 · AI 덕담 · 웹캠 손 흔들기 · 경품 모드(등급 · 수량 · 나간 수). 고르는 즉시 이 키오스크에만 저장된다.

import { FORTUNE_GRADE_IDS, FORTUNE_GRADES, type FortuneGrade } from '@/lib/kiosk/expansion/fortune-data'
import { FORTUNE_SKINS, FORTUNE_SKIN_LABEL, WEIGHT_PRESETS, gradeShares, prizeLeft, type FortuneSettings } from '@/lib/kiosk/expansion/fortune'
import { saveFortuneSettings, useFortuneSettings } from './fortune-settings'
import './fortune-admin.css'

const SWATCH = { retro: ['#fbf1da', '#c4232f', '#83d3bd', '#b8bec4'], sangtong: ['#8e1b1b', '#c9a052', '#1f6b55', '#24527f'] } as const

function Switch({ on, label, onChange }: { on: boolean; label: string; onChange: (on: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} aria-label={label} className="kadm-switch" onClick={() => onChange(!on)}><em>{on ? '켜짐' : '꺼짐'}</em><i aria-hidden="true" /></button>
}

export default function FortuneAdmin() {
  const s = useFortuneSettings()
  const save = (patch: Partial<FortuneSettings> | ((cur: FortuneSettings) => FortuneSettings)) => saveFortuneSettings(patch)
  const shares = gradeShares(s)
  const setWeight = (g: FortuneGrade, n: number) => save((cur) => ({ ...cur, weights: { ...cur.weights, [g]: Math.max(0, Math.min(100, n)) } }))
  const prize = s.prize
  const left = prizeLeft(prize)
  const setPrize = (patch: Partial<FortuneSettings['prize']>) => save((cur) => ({ ...cur, prize: { ...cur.prize, ...patch } }))

  return <section className="kadm-block ftadm">
    <h2 className="kadm-h1">운세 뽑기 설정</h2>
    <p className="kadm-sub">이 키오스크에만 저장되고, 다음 손님부터 적용돼요. 미리보기 주소: ?skin=retro · ?skin=sangtong</p>

    <h3 className="kadm-h2">화면 스킨</h3>
    <p className="kadm-sub">기기 앞면 꾸밈판과 같은 것을 골라 주세요. 영수증 운세지의 위아래 장식도 함께 바뀌어요.</p>
    <div className="kadm-pair" role="radiogroup" aria-label="화면 스킨">
      {FORTUNE_SKINS.map((id) => <button key={id} type="button" role="radio" aria-checked={s.skin === id} data-on={s.skin === id || undefined} onClick={() => save({ skin: id })}>
        <span className="kadm-pair-head"><span className="kadm-radio kadm-radio--dot" data-on={s.skin === id || undefined} aria-hidden="true" />{FORTUNE_SKIN_LABEL[id].name}</span>
        <span className="ftadm-swatch" aria-hidden="true">{SWATCH[id].map((c) => <i key={c} style={{ background: c }} />)}</span>
        <small className="ftadm-note">{FORTUNE_SKIN_LABEL[id].note}</small>
      </button>)}
    </div>

    <h3 className="kadm-h2">등급 비율</h3>
    <p className="kadm-sub">각 등급이 나오는 비율이에요. 번호마다 운세는 그대로이고, 어느 등급 막대가 잘 나오는지만 바뀌어요.</p>
    <div className="ftadm-presets">{WEIGHT_PRESETS.map((p) => <button key={p.id} type="button" className="kadm-btn kadm-btn--small" data-on={FORTUNE_GRADE_IDS.every((g) => p.weights[g] === s.weights[g]) || undefined} onClick={() => save({ weights: p.weights })}>{p.label}</button>)}</div>
    <ul className="ftadm-weights">
      {FORTUNE_GRADE_IDS.map((g) => {
        const off = g === 'hyung' && !s.hyung
        return <li key={g} data-off={off || undefined}>
          <b>{FORTUNE_GRADES[g].label}</b>
          <button type="button" className="kadm-btn kadm-btn--small" aria-label={`${FORTUNE_GRADES[g].label} 비율 줄이기`} disabled={off || s.weights[g] <= 0} onClick={() => setWeight(g, s.weights[g] - (s.weights[g] > 10 ? 5 : 1))}>−</button>
          <output>{s.weights[g]}</output>
          <button type="button" className="kadm-btn kadm-btn--small" aria-label={`${FORTUNE_GRADES[g].label} 비율 늘리기`} disabled={off || s.weights[g] >= 100} onClick={() => setWeight(g, s.weights[g] + (s.weights[g] >= 10 ? 5 : 1))}>+</button>
          <span className="ftadm-bar"><i style={{ width: `${Math.round(shares[g] * 100)}%` }} /></span>
          <em>{(shares[g] * 100).toFixed(shares[g] < 0.1 && shares[g] > 0 ? 1 : 0)}%</em>
        </li>
      })}
    </ul>
    <div className="ftadm-row"><div><b>흉도 나오게</b><span>끄면 흉 막대는 나오지 않아요. 브랜드 행사에서는 켜 두고 2% 안팎을 권해요.</span></div><Switch on={s.hyung} label="흉도 나오게" onChange={(on) => save({ hyung: on })} /></div>

    <h3 className="kadm-h2">체험</h3>
    <div className="ftadm-row"><div><b>올해 가장 궁금한 것 고르기</b><span>시작 화면에서 연애 · 일 · 돈 · 건강 · 관계 · 그냥 뽑기 중 하나를 골라요. 덕담이 고른 쪽으로 나와요.</span></div><Switch on={s.askTopic} label="궁금한 것 고르기" onChange={(on) => save({ askTopic: on })} /></div>
    <div className="ftadm-row"><div><b>AI 덕담 한 줄</b><span>운세 끝에 AI 가 덕담 한 줄을 써요. 3초 안에 응답이 없으면 미리 쓴 덕담을 보여 줘요.</span></div><Switch on={s.aiLine} label="AI 덕담 한 줄" onChange={(on) => save({ aiLine: on })} /></div>
    <div className="ftadm-row"><div><b>막대 잡기 게임</b><span>흔든 뒤 통에서 오르내리는 막대를 화면이나 레버로 잡아요. 금빛 막대면 별 도장과 행운 한 줄이 더해지고, 운세 등급과 경품은 그대로예요. 끄면 바로 막대가 나와요.</span></div><Switch on={s.game} label="막대 잡기 게임" onChange={(on) => save({ game: on })} /></div>
    <div className="ftadm-row"><div><b>흉 액막이</b><span>흉이 나오면 운세지에 먹구름이 끼고, 화면을 문지르거나 레버를 눌러 걷어 내면 「액땜 완료」 도장이 찍혀요. 등급은 그대로예요.</span></div><Switch on={s.charm} label="흉 액막이" onChange={(on) => save({ charm: on })} /></div>
    <div className="ftadm-row"><div><b>웹캠 손 흔들기</b><span>카메라 앞에서 손을 좌우로 흔들어도 통이 흔들려요. 시작 화면에서는 카메라가 계속 켜져 있고, 영상은 저장하지 않아요.</span></div><Switch on={s.wave} label="웹캠 손 흔들기" onChange={(on) => save({ wave: on })} /></div>

    <h3 className="kadm-h2">경품 모드</h3>
    <div className="ftadm-row"><div><b>경품 모드</b><span>당첨 등급이 나오면 운세지에 「경품 당첨 — 직원에게 보여 주세요」와 확인 코드를 찍어요.</span></div><Switch on={prize.on} label="경품 모드" onChange={(on) => setPrize({ on })} /></div>
    {prize.on && <>
      <p className="kadm-sub">당첨 등급(여러 개 고를 수 있어요)</p>
      <div className="ftadm-presets">{FORTUNE_GRADE_IDS.map((g) => {
        const on = prize.grades.includes(g)
        return <button key={g} type="button" className="kadm-btn kadm-btn--small" aria-pressed={on} data-on={on || undefined} onClick={() => setPrize({ grades: on ? (prize.grades.length > 1 ? prize.grades.filter((x) => x !== g) : prize.grades) : [...prize.grades, g] })}>{FORTUNE_GRADES[g].label}</button>
      })}</div>
      <div className="ftadm-row">
        <div><b>경품 수량</b><span>{prize.stock === null ? '수량 제한 없음' : `준비 ${prize.stock}개 · 나간 ${prize.given}개 · 남은 ${left}개${left === 0 ? ' · 더 이상 당첨 안 됨' : ''}`}</span></div>
        <div className="ftadm-stock">
          <button type="button" className="kadm-btn kadm-btn--small" disabled={prize.stock === null || prize.stock <= 0} onClick={() => setPrize({ stock: Math.max(0, (prize.stock ?? 0) - (prize.stock! > 10 ? 10 : 1)) })}>−</button>
          <output>{prize.stock ?? '∞'}</output>
          <button type="button" className="kadm-btn kadm-btn--small" onClick={() => setPrize({ stock: (prize.stock ?? 0) + ((prize.stock ?? 0) >= 10 ? 10 : 1) })}>+</button>
          <button type="button" className="kadm-btn kadm-btn--small" onClick={() => setPrize({ stock: prize.stock === null ? 10 : null })}>{prize.stock === null ? '수량 정하기' : '제한 없음'}</button>
        </div>
      </div>
      <div className="ftadm-row"><div><b>나간 수 초기화</b><span>새 행사나 새 날을 시작할 때 눌러 주세요. 지금 {prize.given}개 나갔어요.</span></div><button type="button" className="kadm-btn kadm-btn--small" onClick={() => setPrize({ given: 0 })}>초기화</button></div>
    </>}
  </section>
}
