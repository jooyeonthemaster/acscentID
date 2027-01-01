'use client'

// 얼굴값(studio-face-value) — 화면 앞에 서면 얼굴을 재고, 맛보기 한 칸을 보여 준 뒤, 이마에서 턱까지 풀어 쓴 1m 결과지를 뽑는다.
// 흐름: 첫 화면(거울 + 누가 봐 줄지) → 자리 맞추기 · 자동 촬영 → 재기(얼굴이 종이처럼 늘어난다) → 맛보기(한 칸만 열림)
//       → 다 뽑기 → 옆얼굴 두 장 → 결과지가 올라온다 · 휴대폰 QR → 처음으로
// 주소: voice=granny|boss|pal 이면 그 사람으로 고정하고 앞에 서면 저절로 시작한다(여러 대를 세울 때). 값은 기기 설정(config.json pay)이 정하고, 결제는 옆의 단말기가 한다(tools/booth-app/app/pay.js). 데모(demo=1)는 시험 결제 단추로 넘어간다 — price=0 이면 무료로 본다.
// AI 를 부르지 않는다. 설명: docs/kiosk-face-value.md

import { useMemo, type CSSProperties } from 'react'
import { FACE_VOICE_IDS, FACE_VOICES } from '@/lib/kiosk/expansion/face-value-lines'
import { ditherForThermal } from '@/lib/kiosk/receipt-canvas'
import { InkCamera } from './InkCamera'
import { cropCanvas, sliceCrops, SLICES, type FaceShot } from './fv-face'
import { DOTS_PER_CM } from './fv-strip'
import { useFaceValueFlow } from './fv-flow'
import { Cta, DoneNote, Offer, PayArrow, PrintFail, PrintSlot, Resting, START_LINE, Taste } from './fv-parts'
import type { Fit } from './fv-fit'
import './face-value.css'

export default function FaceValueMode({ fit }: { fit: Fit }) {
  const flow = useFaceValueFlow()
  const { home, page, fixed, voice, camera, attach, element, face, live, aim, count, retry, shot, value, step, side, paySide, strip, printFail, sending, rollMs, canSkip, skip, begin } = flow
  const cm = strip ? Math.round(strip.h / DOTS_PER_CM) : 0
  const marks = useMemo(() => (face && (page === 'start' || page === 'aim') ? Object.entries(face.parts).map(([key, box]) => ({ key, box })) : []), [face, page])

  return (
    <div className="fv" style={fit.style} data-page={page}>
      {/* 카메라 원본 — 화면에는 잉크로 바꾼 것만 보인다. 단계가 바뀌어도 끊기지 않게 늘 붙여 둔다 */}
      <video className="fv-source" ref={attach} playsInline muted aria-hidden="true" />
      {page === 'start' && (
        <section className="fv-start">
          <h1 className="fv-mark">얼굴값</h1>
          <p className="fv-what">{START_LINE}</p>
          {face || camera === 'error' ? null : <div className="fv-sample" aria-hidden="true"><i /></div>}
          <div className="fv-mirror" data-on={face ? true : undefined}><InkCamera element={element} live={live} marks={marks} /></div>
          <div className="fv-ask">
            {camera !== 'error' && <Offer flow={flow} />}
            {camera === 'error' ? <Resting /> : fixed ? <><h2>{FACE_VOICES[fixed].name}</h2><p>앞에 서면 봐 드려요</p></> : null}
            {!fixed && camera !== 'error' && <ul>{FACE_VOICE_IDS.map((id) => (
              <li key={id}><button type="button" onClick={() => begin(id)}><b>{FACE_VOICES[id].name}</b><i aria-hidden="true" /><span>{FACE_VOICES[id].pitch}</span></button></li>
            ))}</ul>}
          </div>
        </section>
      )}

      {page === 'aim' && (
        <section className="fv-aim" data-aim={aim}>
          <p className="fv-who">{voice.name}</p>
          <h2 className="fv-say" key={aim}>{camera === 'error' ? '카메라가 멈췄어요. 직원을 불러 주세요' : retry && aim === 'none' ? '다시 한번 보자' : voice.aim[aim]}</h2>
          <InkCamera element={element} live={live} marks={marks}>
            {(aim === 'none' || aim === 'far') && <i className="fv-target" aria-hidden="true" />}
            {count !== null && <><i className="fv-up" aria-hidden="true" /><b className="fv-count" key={count}>{count}</b></>}
          </InkCamera>
          <p className="fv-tip">{face?.crowd ? '한 명씩 봐 드려요' : '안경 벗고 이마 보이게'}</p>
        </section>
      )}

      {page === 'scan' && <Unroll shot={shot} step={step} say={shot ? voice.scan[Math.min(voice.scan.length - 1, Math.floor((step / (SLICES.length + 1)) * voice.scan.length))] : voice.hello} who={voice.name} />}

      {(page === 'taste' || page === 'pay') && shot && value && (
        <section className="fv-taste">
          <Taste shot={shot} value={value} />
          {page === 'pay' && !flow.payFailed && <PayArrow side={paySide} />}
          <Cta flow={flow} offer />
        </section>
      )}

      {page === 'turn' && (
        <section className="fv-aim fv-turn" data-side={side}>
          <p className="fv-who">{voice.name}</p>
          <h2 className="fv-say" key={side}>{side === 'right' ? voice.turnRight : side === 'left' ? voice.turnLeft : voice.turnOk}</h2>
          <InkCamera element={element} live={live} />
          {canSkip && <button type="button" className="fv-skip" onClick={skip}>건너뛰기</button>}
          <TurnGauge turn={face?.turn ?? 0} side={side} />
        </section>
      )}

      {page === 'print' && (
        <section className="fv-print">
          {strip ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className="fv-roll" src={strip.url} alt="얼굴값 결과지" style={{ '--roll': `${rollMs}ms`, aspectRatio: `${strip.w} / ${strip.h}` } as CSSProperties} />
          ) : <p className="fv-wait">쓰는 중</p>}
          <PrintSlot flow={flow} />
        </section>
      )}

      {page === 'done' && printFail && <PrintFail flow={flow} />}
      {page === 'done' && !printFail && (
        <section className="fv-done">
          {/* 결과지가 천천히 올라가며 되풀이된다 — 두 장을 이어 이음매를 없앤다 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {strip && <figure><div><img src={strip.url} alt="결과지 전체" /><img src={strip.url} alt="" /></div></figure>}
          <div>
            {strip && <><p className="fv-length"><b>{cm}</b>cm</p><p className="fv-length-note">{value?.title}</p></>}
            {sending && <p className="fv-fail">종이가 나오고 있어요</p>}
            <DoneNote flow={flow} />
            <button type="button" onClick={home}>끝내기</button>
          </div>
        </section>
      )}
    </div>
  )
}

/** 얼굴이 여섯 조각으로 벌어지며 종이처럼 길어진다 */
function Unroll({ shot, step, say, who }: { shot: FaceShot | null; step: number; say: string; who: string }) {
  const pieces = useMemo(() => {
    if (!shot) return null
    const all = sliceCrops(shot), w = 300
    // 여섯 조각을 한 장으로 찍은 뒤 자른다 — 따로 찍으면 조각마다 밝기가 달라진다
    const whole = cropCanvas(shot.photo, { x: all[0].x, y: all[0].y, w: all[0].w, h: all.reduce((s, c) => s + c.h, 0) }, w)
    const ink = ditherForThermal(whole, whole.width, whole.height, 175)
    const k = w / all[0].w
    let y = 0
    return all.map((c) => { const h = c.h * k, piece = document.createElement('canvas'); piece.width = w; piece.height = Math.max(1, Math.round(h)); piece.getContext('2d')!.drawImage(ink, 0, -Math.round(y)); y += h; return { url: piece.toDataURL(), h } })
  }, [shot])
  return (
    <section className="fv-scan">
      <p className="fv-who">{who}</p>
      <h2 className="fv-say" key={say}>{say}</h2>
      <div className="fv-slices" data-step={step}>
        {pieces?.map((p, i) => (
          <div key={SLICES[i]} data-on={step > i || undefined} data-now={step === i + 1 || undefined}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={p.url} alt="" style={{ aspectRatio: `300 / ${p.h}` }} />
            <p><b>{SLICES[i]}</b></p>
          </div>
        ))}
      </div>
    </section>
  )
}

function TurnGauge({ turn, side }: { turn: number; side: 'right' | 'left' | 'ok' }) {
  return (
    <div className="fv-gauge" aria-hidden="true">
      <span data-goal={side === 'left' || undefined} /><span data-goal={side === 'right' || undefined} />
      <i style={{ left: `${50 + Math.max(-1, Math.min(1, turn / 0.5)) * 50}%` }} />
    </div>
  )
}
