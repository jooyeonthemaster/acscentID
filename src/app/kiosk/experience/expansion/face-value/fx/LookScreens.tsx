'use client'

// 부적 · 탈 · 목판의 첫 화면과 마무리 — 나머지 화면은 형광과 같은 뼈대에 looks.css 로 옷만 갈아입는다

import type { CSSProperties } from 'react'
import type { FaceValue } from '@/lib/kiosk/expansion/face-value'
import { FACE_VOICE_IDS, FACE_VOICES, type FaceVoiceId } from '@/lib/kiosk/expansion/face-value-lines'
import type { FaceValueFlow } from '../fv-flow'
import { Offer, Resting, START_LINE } from '../fv-parts'
import type { LookId } from './looks'
import { HAE_TITLE, SEAL_TITLE, sealStamp } from './seal'

const ART = '/assets/kiosk-expansion/face-value/look'
const TAL: Record<FaceVoiceId, string> = { granny: 'tal-halmi', boss: 'tal-yangban', pal: 'tal-choraengi' }
const n = (v: number) => ({ '--n': v }) as CSSProperties

function Title({ look }: { look: LookId }) {
  if (look === 'bujeok') return <h1 className="bj-title" aria-label="얼굴값"><svg viewBox="-1 -1 45 20" aria-hidden="true">{SEAL_TITLE.map((d, i) => <path key={i} transform={`translate(${i * 15.5} 0)`} d={d} pathLength={1} style={n(i)} />)}</svg></h1>
  if (look === 'mokpan') return <h1 className="mk-title" aria-label="얼굴값"><svg viewBox="-1 -1.1 43.6 18" aria-hidden="true">{HAE_TITLE.map((g, i) => <g key={i} transform={`translate(${i * 14.6} 0)`} style={n(i)}>{g.ring && <circle cx={g.ring[0]} cy={g.ring[1]} r={g.ring[2]} />}<path d={g.d} /><circle className="dot" cx={g.dot[0]} cy={g.dot[1]} r={1} /></g>)}</svg></h1>
  return <h1 className="fv-mark tl-title">얼굴값</h1>
}

export function LookStart({ look, flow }: { look: LookId; flow: FaceValueFlow }) {
  const { fixed, camera, begin } = flow, off = camera === 'error'
  const who = fixed ? [fixed] : FACE_VOICE_IDS
  return (
    <section className="fv-start lk-start" data-fixed={fixed ? true : undefined}>
      <Title look={look} />
      <p className="fv-what">{START_LINE}</p>
      {look === 'mokpan' && <i className="mk-tiger" aria-hidden="true" />}
      <div className="fv-ask">
        {off ? <Resting /> : <Offer flow={flow} />}
        {fixed && !off && <><h2>{FACE_VOICES[fixed].name}</h2><p>앞에 서면 봐 드려요</p></>}
        {(off ? look === 'tal' : !fixed || look === 'tal') && (
          <ul data-one={fixed ? true : undefined}>{who.map((id) => (
            <li key={id} data-who={id}>
              <button type="button" disabled={Boolean(fixed) || off} onClick={() => begin(id)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {look === 'tal' && <img src={`${ART}/${TAL[id]}.webp`} alt="" draggable={false} />}
                {!fixed && !off && <span className="lk-who"><b>{FACE_VOICES[id].name}</b><span>{FACE_VOICES[id].pitch}</span></span>}
              </button>
            </li>
          ))}</ul>
        )}
      </div>
    </section>
  )
}

/** 마무리 — 부위 사진 아래에 이름을 도장(부적)이나 세로 큰 글씨(목판)로 찍는다 */
export function LookFinal({ look, item: x }: { look: 'bujeok' | 'mokpan'; item: FaceValue['items'][number] }) {
  return (
    <section className="lk-final" key={x.band}>
      {(() => {
        if (look === 'bujeok') {
          // 도장은 한눈에 읽히는 세 글자까지 — 긴 이름은 위의 가로글이 맡는다
          const a = sealStamp(x.type.replace(/ /g, '').length <= 3 ? x.type : x.name)
          return <><header><b>{x.type}</b></header><svg viewBox={`-3.6 -3.6 ${a.w + 7.2} ${a.h + 7.2}`} aria-hidden="true"><rect x={-2.5} y={-2.5} width={a.w + 5} height={a.h + 5} /><path d={a.d} /></svg></>
        }
        // 글자가 많을수록 작게 — 세로 두세 줄에 들어간다
        const words = (x.type.replace(/ /g, '').length <= 3 ? x.type : x.name).split(' '), lines = words.reduce<string[]>((l, w) => { const last = l[l.length - 1]; if (last && (last + w).length <= 3) l[l.length - 1] = `${last} ${w}`; else l.push(w); return l }, [])
        const size = Math.min(150, 390 / Math.max(...lines.map((l) => l.length)), 400 / (lines.length + (x.hanja ? 0.6 : 0)))
        return <><header><b>{x.type}</b></header><p style={{ fontSize: size }}>{lines.map((l) => <b key={l}>{l}</b>)}{x.hanja && <i>{x.hanja}</i>}</p></>
      })()}
    </section>
  )
}
