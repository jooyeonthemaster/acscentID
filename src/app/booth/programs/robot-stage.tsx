'use client'

// 사주 로봇 포토부스 로봇판(2026-12-09 초안) — 관상 · 사주 · 손금을 한복 로봇 머리의 가로 모니터 = 얼굴로.
// 길잡이 영상 대신 두 눈이 늘 같은 자리(대기화면 RobotStandby 와 같은 자리 · 크기)에 있고, 흐름 단계마다 눈 모양 · 눈길 · 말이 바뀐다.
// 입력판 · 거울 · 족자는 눈 둘레에 놓이고 필요하면 눈 앞을 가린다(robot.css). 눈은 절대 옮기지 않는다(2026-12-09 사용자 지시).
//   말: 단계에 들어서면 한 줄(목소리 mp3 + 자막). 말하는 동안 금빛 입 선이 출렁이고 배경음악이 작아진다(stage-bgm.ts).
//   교감: 화면을 누르면 눈동자가 그 자리를 본다. 사주는 생년월일을 넣으면 띠를 알아보고 눈이 반짝인다(ctx.cue).
// 목소리 원본 · 대사 표 · 만드는 도구는 design-review/robot-booth-mockup/voice/(lines.mjs 와 아래 LINES 는 같은 글이어야 한다).
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { ProgramId } from '@/lib/booth/programs/catalog'
import { useStageBgm } from './stage-bgm'
import { NARRATION_LINES } from './robot-narration'
import { robotVoice } from './robot-voice'
import { gazeAt, useCallOut, type Passerby } from './robot-passerby'
import './robot.css'

export type RobotKind = 'saju' | 'face' | 'palm'
export const ROBOT_KIND: Partial<Record<ProgramId, RobotKind>> = { 'nh-saju': 'saju', 'nh-face': 'face', 'nh-palm': 'palm' }

export const ROBOT_BASE = '/assets/booth-programs/robot'
const BASE = ROBOT_BASE
/** 배경음악은 영상판과 같은 곡(nh-*-video/bgm.m4a) */
const BGM: Record<RobotKind, string> = {
  saju: '/assets/booth-programs/nh-saju-video/bgm.m4a',
  face: '/assets/booth-programs/nh-face-video/bgm.m4a',
  palm: '/assets/booth-programs/nh-palm-video/bgm.m4a',
}
/** 띠 — 만세력 띠 이름 → 파일 키 · 대사 속 성품 · 지지 한자 */
const ZODIAC: Record<string, [string, string, string]> = {
  쥐: ['rat', '부지런한', '子'], 소: ['ox', '성실한', '丑'], 호랑이: ['tiger', '용감한', '寅'], 토끼: ['rabbit', '영리한', '卯'],
  용: ['dragon', '당당한', '辰'], 뱀: ['snake', '지혜로운', '巳'], 말: ['horse', '씩씩한', '午'], 양: ['goat', '다정한', '未'],
  원숭이: ['monkey', '재주 많은', '申'], 닭: ['rooster', '꼼꼼한', '酉'], 개: ['dog', '의리 있는', '戌'], 돼지: ['pig', '복 많은', '亥'],
}
export const LINES: Record<string, string> = {
  'saju-greet': '어서 오세요. 정미년 새해 사주, 제가 봐 드릴게요.',
  'saju-birth': '아래 숫자판을 위아래로 밀어서 태어난 날을 맞춰 주세요.',
  'saju-birth-check': '이 날짜가 맞나요? 맞으면 오른쪽 「네, 맞아요」를, 아니면 아래 숫자판을 밀어 주세요.',
  'saju-capture': '이제 제 이마 위 카메라를 봐 주세요! 얼굴선이 초록색이 되면 자동으로 찍어요.',
  'saju-generating': '별자리를 따라 사주를 세우고 있어요. 잠시만요.',
  'saju-result': '새해 이야기가 나왔어요! 오른쪽 장을 누르면 다음 장으로 넘어가요.',
  'saju-save': '카드가 나오고 있어요. 새해 복 많이 받으세요!',
  ...Object.fromEntries(Object.entries(ZODIAC).map(([name, [key, trait]]) => [`saju-zodiac-${key}`, `아, ${name}띠시군요! ${trait} 기운이 느껴져요.`])),
  'face-greet': '어서 오세요. 오늘 얼굴로 관상을 봐 드릴게요.',
  'face-capture': '고개를 똑바로 들고, 제 이마 위 카메라를 봐 주세요. 얼굴선이 초록색이 되면 자동으로 찍어요.',
  'face-topic': '어느 운이 궁금하세요? 아래 패 하나를 골라 주세요.',
  'face-age': '나이대를 골라 주세요. 그 나이에 운이 머무는 얼굴 자리를 봐 드려요.',
  'face-mood': '요즘 마음은 어떤 빛인가요? 가장 가까운 것을 골라 주세요.',
  'face-warn': '정면을 보고 다시 찍으면 더 정확해요.',
  'face-generating': '붓으로 관상을 그리고 있어요.',
  'face-result': '다 그렸어요! 오른쪽 장을 누르면 다음 장으로 넘어가요.',
  'face-save': '감정서가 나오고 있어요. 좋은 일만 가득하세요!',
  'palm-greet': '어서 오세요. 손금으로 새해 운을 봐 드릴게요.',
  'palm-capture': '손바닥을 활짝 펴서 제 이마 위 카메라 쪽으로 보여 주세요. 손금이 잘 보이면 자동으로 찍어요.',
  'palm-warn': '손바닥이 잘 안 보여요. 다시 찍어 볼까요?',
  'palm-generating': '한 올 한 올, 손금을 수놓고 있어요.',
  'palm-result': '손금 풀이가 다 나왔어요! 오른쪽 장을 누르면 다음 장으로 넘어가요.',
  'palm-save': '올 한 해도 술술 잘 풀리시길 바랄게요!',
  // 세 프로그램 공통(2026-12-09 검토 R1-10 · R1-13)
  'common-review': '잘 나왔나요? 마음에 들면 오른쪽 「이 사진으로」를 눌러 주세요.',
  // 자동 촬영(2026-12-09) — 얼굴 · 손이 1초 동안 좋으면 로봇이 알리고 3초 세어 찍는다
  'common-auto': '좋아요, 그대로 계세요. 바로 찍을게요!',
  'palm-auto': '좋아요, 손을 그대로 두세요. 바로 찍을게요!',
  'common-idle': '아직 계신가요? 계속하시려면 「계속 이용하기」를 눌러 주세요.',
  // 대기화면 말 걸기 — 카메라에 얼굴이 보이면(RobotStandby · robot-passerby.ts, 2026-12-09 사용자 지시). 영상판 대기화면도 같은 로봇 얼굴이라 같이 쓴다
  'saju-call-1': '거기 지나가시는 손님! 새해 사주, 한번 보고 가세요.',
  'saju-call-2': '저와 눈이 마주쳤네요! 태어난 날만 알려 주시면 새해 운을 봐 드려요.',
  'face-call-1': '거기 지나가시는 손님! 관상 한번 보고 가세요. 사진 한 장이면 돼요.',
  'face-call-2': '저와 눈이 마주쳤네요! 손님 얼굴에 어떤 복이 있는지 봐 드릴게요.',
  'palm-call-1': '거기 지나가시는 손님! 손금 한번 보고 가세요. 손바닥만 보여 주시면 돼요.',
  'palm-call-2': '저와 눈이 마주쳤네요! 새해 손금, 제가 봐 드릴게요.',
  'common-call-near': '화면을 한 번 눌러 주시면 바로 시작해요.',
}
/** 단계 → 그 단계에 들어설 때 할 말(없으면 말없이) */
const STEP_LINE: Record<string, string> = { start: 'greet', birth: 'birth', capture: 'capture', topic: 'topic', generating: 'generating', result: 'result', save: 'save' }
/** 감은 눈 자리에 도는 금박 고리(이미지 생성 요소) — 사주 천문 고리 · 관상 붓 원 · 손금 오색 매듭 */
const RING: Record<RobotKind, string> = { saju: 'ring-star.webp', face: 'ring-brush.webp', palm: 'ring-thread.webp' }

/** 눈 — viewBox 1600×900(대기화면과 같은 자리 · 크기). 무대 1280×720 에서는 0.8배 */
const EYES = [560, 1040] as const
const EYE_Y = 420
const RX = 150
const RY = 170
const REACH_X = 62
const REACH_Y = 34

export type Gaze = { x: number; y: number }
export type Look = 'open' | 'smile' | 'closed' | 'wide'
const rand = (min: number, max: number) => min + Math.random() * (max - min)
const clamp = (v: number) => Math.max(-1, Math.min(1, v))

export function Eye({ cx, look, gaze, blink, iris }: { cx: number; look: Look; gaze: Gaze; blink: number; iris: string }) {
  const ref = useRef<SVGGElement>(null)
  useEffect(() => {
    if (!blink || look !== 'open' || !ref.current?.animate) return
    ref.current.animate(
      [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.05)', offset: 0.45 }, { transform: 'scaleY(0.05)', offset: 0.55 }, { transform: 'scaleY(1)' }],
      { duration: 220, easing: 'ease-in-out' },
    )
  }, [blink, look])
  const id = `rb-eye-${cx}`
  if (look === 'smile') return <path className="rb-arc" d={`M ${cx - 138} ${EYE_Y + 42} Q ${cx} ${EYE_Y - 118} ${cx + 138} ${EYE_Y + 42}`} strokeWidth={30} />
  if (look === 'closed') return <path className="rb-arc" d={`M ${cx - 132} ${EYE_Y + 30} Q ${cx} ${EYE_Y + 118} ${cx + 132} ${EYE_Y + 30}`} strokeWidth={24} />
  const wide = look === 'wide'
  return (
    <g ref={ref} className="rb-eye" style={{ transformOrigin: `${cx}px ${EYE_Y}px` }}>
      <clipPath id={id}><ellipse cx={cx} cy={EYE_Y} rx={RX} ry={RY} /></clipPath>
      <ellipse cx={cx} cy={EYE_Y} rx={RX + 14} ry={RY + 14} className="rb-glow" />
      <ellipse cx={cx} cy={EYE_Y} rx={RX} ry={RY} className="rb-white" />
      <g clipPath={`url(#${id})`}>
        <g className="rb-iris" style={{ transform: `translate(${gaze.x * REACH_X}px, ${gaze.y * REACH_Y}px)` }}>
          <circle cx={cx} cy={EYE_Y + 10} r={wide ? 98 : 92} fill="#2a1d14" />
          <circle cx={cx} cy={EYE_Y + 10} r={wide ? 84 : 78} fill={iris} />
          <circle cx={cx} cy={EYE_Y + 10} r={46} fill="#0b0806" />
          <circle cx={cx - 30} cy={EYE_Y - 26} r={24} fill="#fff" />
          <circle cx={cx + 28} cy={EYE_Y + 36} r={9} fill="#fff" />
          {wide && <g className="rb-sparkle"><path d={`M ${cx + 44} ${EYE_Y - 66} l 9 25 l 25 9 l -25 9 l -9 25 l -9 -25 l -25 -9 l 25 -9 z`} fill="#fff" /><circle cx={cx - 52} cy={EYE_Y + 52} r={7} fill="#fff" /></g>}
        </g>
        <ellipse cx={cx} cy={EYE_Y - RY - 40} rx={RX * 1.3} ry={90} className="rb-lid-shade" />
      </g>
    </g>
  )
}

const IRIS: Record<RobotKind, string> = { saju: '#3a3f6e', face: '#4a3222', palm: '#6a2f3a' }

/** 말하는 입 — 금빛 선이 출렁인다(말이 없으면 옅은 미소 선) */
export function Mouth({ talking, cx }: { talking: boolean; cx: number }) {
  const [t, setT] = useState(0)
  useEffect(() => {
    if (!talking) return
    const id = window.setInterval(() => setT((n) => n + 1), 90)
    return () => window.clearInterval(id)
  }, [talking])
  const y = 612, w = talking ? 110 : 60
  let d = `M ${cx - w} ${y}`
  for (let i = 0; i <= 18; i++) {
    const x = cx - w + (i / 18) * w * 2, k = Math.sin((i / 18) * Math.PI)
    const amp = talking ? 15 * (0.55 + 0.45 * Math.sin(t * 1.7 + i * 0.3)) : 0
    d += ` L ${x.toFixed(1)} ${(y + (talking ? Math.sin(i * 1.6 + t * 0.9) * amp * k : -6 * k)).toFixed(1)}`
  }
  return <path className="rb-mouth" d={d} data-talking={talking || undefined} />
}

/** 목소리 — 한 번에 한 줄씩(줄을 이어 말할 수 있다). 말하는 동안 talking */
function useVoice(mute: boolean) {
  const [line, setLine] = useState<{ key: string; text: string; n: number } | null>(null)
  const [talking, setTalking] = useState(false)
  const voice = useMemo(() => {
    let audio: HTMLAudioElement | null = null
    let queue: string[] = []
    let seq = 0
    /** 말 묶음 번호 — 새로 말하거나 멈추면 지난 묶음의 남은 타이머는 아무것도 안 한다 */
    let turn = 0
    /** 지금 말하는 중인가 — 이어 붙이기(add)가 끊지 않고 뒤에 잇는다 */
    let busy = false
    const known = (k: string) => Boolean(LINES[k] ?? NARRATION_LINES[k])
    /** 책 문장 칠하기 — 결과 책 읽어 주기(r-…)는 말하는 문장을 책에서 금빛으로(robot-say.ts). 다른 말 · 멈춤이면 지운다 */
    let marked: string | null = null
    const mark = (key: string | null) => {
      marked = key
      document.querySelectorAll('.rb-saying').forEach((e) => e.classList.remove('rb-saying'))
      if (!key?.startsWith('r-')) return
      // 넘기는 중이면 새 펼침이 아직 안 그려졌을 수 있어 — 못 찾으면 조금 뒤 다시
      const paint = () => { if (marked !== key) return 0; const found = document.querySelectorAll(`.rb-book [data-say="${key}"]`); found.forEach((e) => e.classList.add('rb-saying')); return found.length }
      if (!paint()) [450, 1100].forEach((ms) => window.setTimeout(() => { if (!document.querySelector('.rb-saying')) paint() }, ms))
    }
    const next = (mine: number) => {
      if (mine !== turn) return
      const key = queue.shift()
      mark(key ?? null)
      if (!key) { busy = false; robotVoice.talking = false; setTalking(false); return }
      busy = true
      robotVoice.talking = true
      const text = LINES[key] ?? NARRATION_LINES[key]
      setLine({ key, text, n: ++seq })
      audio ??= new Audio()
      audio.src = `${BASE}/voice/${key}.mp3`
      // 책 문장 사이는 숨 한 번(녹음은 앞뒤 무음을 잘라 두었다)
      audio.onended = () => { if (key.startsWith('r-') && queue[0]?.startsWith('r-')) window.setTimeout(() => next(mine), 320); else next(mine) }
      // 소리를 못 받으면 · 자동재생이 막히면(첫 터치 전) 자막만 — 말하는 만큼 입을 움직인 뒤 다음 줄
      // onerror 와 play() 거절이 함께 올 수 있어 한 번만(두 번 넘기면 한 줄씩 건너뛰었다)
      let fell = false
      const silent = () => { if (fell) return; fell = true; window.setTimeout(() => next(mine), Math.max(1600, text.length * 110)) }
      audio.onerror = silent
      setTalking(true)
      audio.play().catch(silent)
    }
    const say = (keys: string[]) => { audio?.pause(); queue = keys.filter(known); next(++turn) }
    return {
      say,
      /** 하던 말 뒤에 잇는다(말이 없으면 바로) — 결과 책 첫 펼침 설명을 「…나왔어요!」 인사 뒤에 */
      add(keys: string[]) { if (!busy) say(keys); else queue.push(...keys.filter(known)) },
      stop() { audio?.pause(); queue = []; busy = false; robotVoice.talking = false; turn++; mark(null) },
    }
  }, [])
  useEffect(() => {
    if (!mute) return
    voice.stop()
    setTalking(false); setLine(null)
  }, [mute, voice])
  useEffect(() => () => voice.stop(), [voice])
  return { say: voice.say, add: voice.add, line, talking }
}

/** 둘러보기 — 첫 화면에서 손님을 찾는 눈길(대기화면과 같은 버릇, 조금 차분히) */
function useWander(on: boolean) {
  const [gaze, setGaze] = useState<Gaze>({ x: 0, y: 0 })
  useEffect(() => {
    if (!on) return
    let side = 1
    let timer = 0
    const look = () => {
      setGaze(Math.random() < 0.55 ? { x: (side = -side) * rand(0.5, 0.9), y: rand(-0.1, 0.25) } : { x: rand(-0.3, 0.3), y: rand(0, 0.3) })
      timer = window.setTimeout(look, rand(1400, 3000))
    }
    timer = window.setTimeout(look, 800)
    return () => window.clearTimeout(timer)
  }, [on])
  return gaze
}

export function RobotStage({ kind, step, mute, wakes, cue, seen = null }: {
  kind: RobotKind
  /** 'start'(첫 화면) 또는 흐름 단계(birth · capture · topic · generating · result · save) */
  step: string
  /** 대기화면 — 말 · 음악을 멈춘다 */
  mute: boolean
  /** 대기화면에서 깨어난 횟수 — 깨면 첫 인사를 다시 */
  wakes: number
  /** 흐름이 알린 일(사주 띠 'zodiac:말') — n 이 바뀔 때마다 */
  cue: { key: string; n: number } | null
  /** 카메라에 보이는 사람(ProgramApp 의 usePasserby) — 첫 화면에서 눈으로 따라가고 말을 건다 */
  seen?: Passerby | null
}) {
  const { say, add, line, talking } = useVoice(mute)
  // 첫 화면 말 걸기 — 깨어난 · 돌아온 때를 이미 부른 때로(방금 누른 손님에게 「거기 지나가시는 손님!」 하지 않게). 화면 앞 「눌러 주세요」는 대기화면만
  const talkingRef = useRef(talking)
  useEffect(() => { talkingRef.current = talking })
  useCallOut({ on: step === 'start' && !mute, kind, seen, speak: (key) => say([key]), busy: () => talkingRef.current, greeted: true })
  useStageBgm(mute ? null : BGM[kind], talking)
  const [blink, setBlink] = useState(0)
  const [touch, setTouch] = useState<Gaze | null>(null)
  const [wide, setWide] = useState(false)
  const [medal, setMedal] = useState<{ hanja: string; name: string } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  // 단계에 들어설 때 한 마디. 사주는 생년월일을 넣고 촬영으로 오면 띠 알아보기를 먼저
  const lastCue = useRef(0)
  useEffect(() => {
    if (mute) return
    const keys: string[] = []
    if (step === 'capture' && cue && cue.n !== lastCue.current && cue.key.startsWith('zodiac:')) {
      lastCue.current = cue.n
      const z = ZODIAC[cue.key.slice(7)]
      if (z) {
        keys.push(`saju-zodiac-${z[0]}`)
        setMedal({ hanja: z[2], name: `${cue.key.slice(7)}띠` }); setWide(true)
      }
    }
    const own = STEP_LINE[step]
    if (own) keys.push(`${kind}-${own}`)
    if (keys.length) say(keys)
    if (step !== 'capture') { setMedal(null); setWide(false) }
    // 말 목록은 단계 · 깨어남마다 한 번(say 는 매번 새 함수)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, wakes, mute, kind])
  // 그 밖에 흐름이 알린 일 — 찍은 뒤(review) · 다시 찍기 권함(warn) · 무입력 안내(idle) · 관상 고르기 묶음이 바뀜(face-pick:<0~2>)(2026-12-09 검토)
  const spoken = useRef(0)
  useEffect(() => {
    if (mute || !cue || cue.n === spoken.current || cue.key.startsWith('zodiac:')) return
    spoken.current = cue.n
    // 결과 책 읽어 주기 — narrate:<첫 펼침 1|0>:<키,키> (robot-narration.ts). 첫 펼침은 결과 인사 뒤에 잇고, 넘길 때는 하던 말을 끊고 새 펼침 말
    if (cue.key.startsWith('narrate:')) {
      const [, first, list] = cue.key.split(':')
      const keys = list ? list.split(',') : []
      if (first === '1') add(keys)
      else say(keys)
      return
    }
    const key = cue.key === 'birth-check' ? 'saju-birth-check' : cue.key === 'review' ? 'common-review' : cue.key === 'auto-shot' ? (kind === 'palm' ? 'palm-auto' : 'common-auto') : cue.key === 'idle' ? 'common-idle' : cue.key === 'warn' ? `${kind}-warn`
      : cue.key.startsWith('face-pick:') ? ['face-topic', 'face-age', 'face-mood'][Number(cue.key.slice(10))] : undefined
    if (key) say([key])
  }, [cue, mute, kind, say, add])
  // 띠 알아보기를 다 말하면 반짝임을 거둔다(메달은 촬영 내내 이마에)
  useEffect(() => { if (wide && line && !line.key.includes('zodiac')) setWide(false) }, [wide, line])

  // 깜빡임
  useEffect(() => {
    let timer = 0
    const wink = () => { setBlink((n) => n + 1); timer = window.setTimeout(wink, rand(2600, 5600)) }
    timer = window.setTimeout(wink, 1800)
    return () => window.clearTimeout(timer)
  }, [])
  // 누른 곳을 본다 — 1.6초 뒤 단계의 눈길로
  useEffect(() => {
    let timer = 0
    const onDown = (e: PointerEvent) => {
      const box = svgRef.current?.getBoundingClientRect()
      if (!box) return
      const x = ((e.clientX - box.left) / box.width) * 1600, y = ((e.clientY - box.top) / box.height) * 900
      setTouch({ x: clamp((x - 800) / 520), y: clamp((y - EYE_Y) / 260) })
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setTouch(null), 1600)
    }
    window.addEventListener('pointerdown', onDown)
    return () => { window.removeEventListener('pointerdown', onDown); window.clearTimeout(timer) }
  }, [])

  const wander = useWander(step === 'start' && !talking)
  // 단계마다 눈 모양 · 눈길
  const look: [Look, Look] = step === 'generating' ? ['closed', 'closed']
    : step === 'start' && talking ? ['smile', 'smile']
      // 결과 · 받기 — 오른눈은 족자 · 책 뒤(가장자리가 비치지 않게 웃는 눈으로)
      : step === 'result' || step === 'save' ? ['smile', 'smile']
          : wide ? ['wide', 'wide'] : ['open', 'open']
  const base: Gaze = step === 'start' ? (gazeAt(seen) ?? wander)
    : step === 'birth' || step === 'topic' ? { x: 0, y: 0.9 }
      : step === 'capture' ? (wide ? { x: 0, y: -0.2 } : { x: 0, y: -1 })
        : step === 'result' || step === 'save' ? { x: 0.35, y: 0.15 } : { x: 0, y: 0 }
  const gaze = touch && step !== 'generating' ? touch : base
  // 결과 · 받기는 오른쪽 족자 · 책이 오른눈을 가린다 — 입은 왼눈 아래로
  const mouthX = step === 'result' || step === 'save' ? EYES[0] : 800
  // 관상 · 손금은 만드는 중에도 오른쪽 책이 있어 말을 왼쪽에
  const hideRight = (step === 'generating' && kind !== 'saju') || step === 'save'
  const at = step === 'generating' && kind !== 'saju' ? 'left' : step === 'birth' || step === 'capture' || step === 'topic' || step === 'generating' ? 'top' : step === 'result' || step === 'save' ? 'left' : 'mid'

  return (
    <div className="rb-stage" data-kind={kind} data-step={step} style={{ '--rb-bg': `url(${BASE}/bg-${kind}.jpg)` } as CSSProperties} aria-hidden="true">
      <svg ref={svgRef} className="rb-face" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="rb-cheek"><stop offset="0%" stopColor="#ff7f9c" stopOpacity="0.5" /><stop offset="100%" stopColor="#ff7f9c" stopOpacity="0" /></radialGradient>
        </defs>
        <ellipse cx={EYES[0] - 40} cy={EYE_Y + 230} rx={120} ry={60} fill="url(#rb-cheek)" />
        <ellipse cx={EYES[1] + 40} cy={EYE_Y + 230} rx={120} ry={60} fill="url(#rb-cheek)" />
        {step === 'generating' && EYES.filter((cx) => kind === 'saju' || cx === EYES[0]).map((cx) => (
          <image key={`ring-${cx}`} className="rb-ring" href={`${BASE}/${RING[kind]}`} x={cx - 215} y={EYE_Y - 221} width={430} height={430} style={{ transformOrigin: `${cx}px ${EYE_Y - 6}px` }} />
        ))}
        {/* 오른쪽 패널이 뜨는 단계(관상 · 손금 만드는 중, 받기)는 오른눈을 그리지 않는다 — 패널 옆으로 눈 조각이 삐져나와 보였다(검토 R1-22) */}
        {EYES.map((cx, i) => (i === 1 && hideRight ? null : <Eye key={cx} cx={cx} look={look[i]} gaze={gaze} blink={blink} iris={IRIS[kind]} />))}
        <Mouth talking={talking} cx={mouthX} />
      </svg>
      {medal && <div className="rb-medal"><b>{medal.hanja}</b><span>{medal.name}</span></div>}
      {/* 결과 책 읽어 주기는 책에 적힌 문장을 칠하므로 자막을 따로 띄우지 않는다 */}
      {line && !line.key.startsWith('r-') && <p key={line.n} className="rb-say" data-at={at}>{line.text}</p>}
      {step === 'generating' && kind === 'saju' && <WaitClock />}
    </div>
  )
}

/** 사주는 만드는 중 오른쪽 진행 패널이 없어, 얼마나 기다렸는지 초를 센다(검토 R1-19). 단계에 들어설 때 새로 붙어 0초부터 */
function WaitClock() {
  const [sec, setSec] = useState(0)
  useEffect(() => {
    const id = window.setInterval(() => setSec((s) => s + 1), 1000)
    return () => window.clearInterval(id)
  }, [])
  return <p className="rb-wait">보통 10~20초 걸려요 · {sec}초</p>
}
