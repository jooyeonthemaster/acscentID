// 주거복지대전(2026-12-16 · 양재 aT센터) 포토부스 「HOME FIT! 나의 주거 처방전」 — 정책 목록 · 문항 · 처방 규칙 · AI 글 검사.
// 발주처 요청(2026-12-01): 주최가 중앙행정기관이라 사주(nh-saju) 대신 「주거 성향 진단 · 주거복지 정책 처방」. 로봇 부스는 그대로, 터치로만.
//   문항 4개(연령대 · 가구 형태 · 주거 고민 · 집에서 좋아하는 시간) → 촬영 → 미래의 내 집 합성 사진 + 처방전 4×6 → QR(정책별 공식 안내).
//
// 원칙(정부 행사 — docs/housing-policy-booth.md)
//   - 정책은 **규칙이** 고른다(prescribe). AI 는 정책을 고르거나 자격을 판정하지 않고, 정책 이름도 쓰지 않는다(이름 · 대상 · 주소는 이 표에서 그대로).
//   - 정책 사실은 공식 출처에서 직접 확인한 것만(2026-12-01 확인, 출처 · 근거는 항목마다). 확인 못 한 것은 caution 에 「확인 필요」.
//   - 카드에는 금리 · 한도 · 소득 기준 같은 숫자를 쓰지 않는다. 「받을 수 있어요」라고 단정하지 않는다 → POLICY_NOTICE.
//   - 특정 정당 · 정책 홍보, 정책 평가, 다른 기관 비교를 하지 않는다. 다른 회사 상표인 성격 검사 이름을 쓰지 않고 「주거 성향 유형」으로 쓴다.
//   - 생년월일 · 이름처럼 사람을 알아볼 수 있는 것은 받지 않는다. 답은 결과를 만드는 데만 쓰고 저장하지 않는다.
// 이 파일은 계산만(DOM · 네트워크 없음) — 화면 · 서버 · 폰 결과 페이지 · 시험이 같이 쓴다.

import { FORBIDDEN } from '@/lib/kiosk/expansion/ai'

/** 정책을 공식 출처에서 확인한 날 */
export const POLICY_CHECKED = '2026-12-01'

export interface HousingPolicy {
  id: string
  /** 정식 이름(공식 페이지 표기 그대로) — 카드 · 화면 · 폰에 그대로 */
  name: string
  /** 운영 기관 */
  operator: string
  /** 대상(짧게, 숫자 없이 — 공식 문구 기준) */
  target: string
  /** 무엇을 해 주는지 한 줄(숫자 없이, 쉬운 말) — 카드에 그대로 */
  oneLine: string
  /** 손님이 누를 공식 안내 페이지 */
  url: string
  /** 운영 중 근거를 본 페이지(공식 출처) */
  source: string
  /** 근거 요약(검수본용) */
  basis: string
  /** 확인한 날짜 */
  checked: string
  /** 검수 때 같이 볼 주의점 · 확인 필요 */
  caution?: string
  /** 휴대폰 안내 페이지 카드에만 덧붙이는 한 줄(인화물에는 넣지 않는다) */
  phoneNote?: string
}

const MYHOME = 'https://www.myhome.go.kr/hws/portal'
const NHUF = 'https://nhuf.molit.go.kr/FP'
const C = POLICY_CHECKED

/** 처방에 쓰는 정책 21종 — 2026-12-01 공식 출처 확인(12-02 검토 반영: 문구 · 대상 · 주소 수정, 주택청약종합저축 · 고령자 매입임대주택 추가)(마이홈포털 · 주택도시기금 · HUG · LH · 국토교통부 · 대한민국 정책브리핑) */
export const HOUSING_POLICIES: HousingPolicy[] = [
  // ───── 월세 · 전세 비용 ─────
  {
    id: 'youth-rent', name: '청년월세 지원사업', operator: '국토교통부 · 시·군·구',
    target: '부모와 따로 사는 무주택 청년', oneLine: '부모와 따로 사는 청년의 월세 일부를 지원해요',
    url: `${MYHOME}/cont/selectYouthPolicyYouthMonthlySupView.do`, source: 'https://www.korea.kr/briefing/pressReleaseView.do?newsId=156749557',
    basis: '국토교통부 보도자료(2026-03-18) 「30일부터 청년월세 지원사업 신청하세요!」 — 계속사업으로 전환, 매년 신규 모집',
    phoneNote: '2026년 신청은 마감됐어요 · 다음 모집은 마이홈포털 공지에서 확인하세요',
    checked: C, caution: '2026년 신규 신청은 3/30~5/29 로 마감(하반기 추가 모집은 공식 출처에서 확인 안 됨). 2026-09-21 주거안정플랜에서 나이 · 소득 기준 완화 예정 발표 → 카드에 나이 · 기간 · 신청 시기를 쓰지 않는다. 「집세가 부담돼요」를 고른 청년(혼자 · 그 밖)에게만 안내',
  },
  {
    id: 'youth-beotimmok', name: '청년전용 버팀목전세자금', operator: '주택도시기금',
    target: '무주택 청년 세대주(예비 세대주 포함)', oneLine: '전세금이 모자란 청년에게 전세자금을 빌려줘요',
    url: `${NHUF}/FP05/FP0502/FP05020301.jsp`, source: `${NHUF}/FP05/FP0502/FP05020301.jsp`,
    basis: '상품 페이지 「2026년도 기준」 순자산 · 「2026.12.31. 신규 접수분까지」 전자계약 문구', checked: C,
  },
  {
    id: 'beotimmok', name: '버팀목전세자금', operator: '주택도시기금',
    target: '소득 · 자산 기준을 충족하는 무주택 세대주', oneLine: '전세금이 모자란 무주택 가구에 전세자금을 빌려줘요',
    url: `${NHUF}/FP05/FP0502/FP05020101.jsp`, source: `${NHUF}/FP05/FP0502/FP05020101.jsp`,
    basis: '상품 페이지 「2026년도 기준」 순자산 · 「2026.12.31. 신규 접수분까지」 전자계약 문구', checked: C,
  },
  {
    id: 'newlywed-jeonse', name: '신혼부부전용 전세자금', operator: '주택도시기금',
    target: '신혼부부 · 결혼 예정인 무주택 세대주', oneLine: '신혼부부에게 전세자금을 빌려줘요',
    url: `${NHUF}/FP05/FP0502/FP05020401.jsp`, source: `${NHUF}/FP08/FP0804/FP080402.jsp?id=3&mode=S&currentPage=1&articleId=1316`,
    basis: '상품 페이지 「2026년도 기준」 · 기금 공지(2026-10-16) 표에 「버팀목대출 신혼부부 전용」', checked: C,
  },
  {
    id: 'newborn-beotimmok', name: '신생아 특례 버팀목대출', operator: '주택도시기금',
    target: '최근 아기를 낳은 무주택 세대주', oneLine: '아기를 낳은 가구에 전세자금을 특례로 빌려줘요',
    url: `${NHUF}/FP05/FP0502/FP05021401.jsp`, source: `${NHUF}/FP05/FP0502/FP05021401.jsp`,
    basis: '상품 페이지 「2026년도 기준」 · 「2026.12.31. 신규 접수분까지」 문구', checked: C,
    caution: '근거가 상품 페이지 본문 문구뿐(2026년 보도자료 · 공지 못 찾음). 「아기와 함께(최근에 아기를 낳았어요)」 답에만 처방(어르신 제외) — 실제 대상은 대출 접수일 기준 일정 기간 안에 출산한 가구',
  },
  {
    id: 'benefit-rent', name: '주거급여(임차급여)', operator: '국토교통부 · 시·군·구',
    target: '소득이 기준 이하인 세입자 가구', oneLine: '형편이 어려운 세입자 가구의 집세를 지원해요',
    url: `${MYHOME}/cont/selectRentalHouseholdSupView.do`, source: `${MYHOME}/cont/selectHousingBenefitView.do`,
    basis: '마이홈 「주거급여소개」 26년 달라진 점 · 2026년도 선정기준 / 국토교통부 「2026년 주거급여 사업안내」(2026-05-08)', checked: C,
  },
  // ───── 전세 안전 ─────
  {
    id: 'jeonse-guarantee', name: '전세보증금반환보증', operator: 'HUG 주택도시보증공사',
    target: '전세 계약을 한 세입자(가입 조건 있음)', oneLine: '보증금을 돌려받지 못할 때를 대비하는 보증이에요',
    url: 'https://www.khug.or.kr/hug/web/ig/dr/igdr000001.jsp', source: 'https://www.khug.or.kr/hug/web/ig/dr/igdr000001.jsp',
    basis: 'HUG 상품개요 「’26.7.1. 이후 신규 … 신청 건에 적용」 문구', checked: C,
    caution: 'HUG 메뉴 이름은 줄임말 「전세반환보증」. 거주 · 전입신고 · 확정일자 등 가입 조건이 있어 「누구나」로 쓰지 않는다',
  },
  {
    id: 'jeonse-victim', name: '전세사기피해자 지원', operator: '국토교통부 · HUG · 시·도',
    target: '전세사기 피해를 입은 세입자', oneLine: '전세피해 및 예방지원센터에서 상담과 지원을 안내해요',
    url: 'https://www.khug.or.kr/jeonse/web/s01/s010002.jsp', source: 'https://www.korea.kr/briefing/pressReleaseView.do?newsId=156788827',
    basis: '국토교통부 보도자료(2026-11-12) 「전세사기피해자등 480건 추가 결정」 — 안내 창구: 전세피해 및 예방지원센터 · 안심전세포털', checked: C,
    caution: '창구 이름: 보도자료는 「전세피해 및 예방지원센터」, 안심전세포털 페이지에는 예전 이름 「전세피해지원센터」가 남아 있음. 피해자 결정 신청은 시·도',
  },
  // ───── 집수리 ─────
  {
    id: 'benefit-repair', name: '주거급여(수선유지급여)', operator: '국토교통부 · 시·군·구 · LH',
    target: '소득이 기준 이하이고 자기 집에 사는 가구', oneLine: '형편이 어려운 자가 가구의 낡은 집을 고쳐 줘요',
    url: `${MYHOME}/cont/selectSupSelfHouseholdsView.do`, source: `${MYHOME}/cont/selectHousingBenefitView.do`,
    basis: '마이홈 「자가가구지원」 · 「2026년 주거급여 선정기준 및 최저보장수준」(2026-01-01 시행)에 수선유지급여 포함', checked: C,
    caution: '마이홈 메뉴 이름은 「자가가구지원」, 법령 용어는 「수선유지급여」',
  },
  // ───── 내 집 마련 ─────
  {
    id: 'didimdol', name: '내집마련디딤돌대출', operator: '주택도시기금',
    target: '소득 · 자산 기준을 충족하는 무주택 세대주', oneLine: '무주택 서민이 집을 살 때 구입자금을 빌려줘요',
    url: `${NHUF}/FP05/FP0503/FP05030101.jsp`, source: `${NHUF}/FP08/FP0804/FP080402.jsp?id=3&mode=S&currentPage=1&articleId=1316`,
    basis: '상품 페이지 「2026년도 기준」 · 기금 공지(2026-10-16) 표에 「디딤돌대출 일반」', checked: C,
    caution: '만 30세 미만 단독 · 미혼 세대주는 원칙적으로 대출 제외 — 청년(혼자 · 부모님과)의 내 집 마련에는 청년 주택드림 청약통장을 먼저 안내',
  },
  {
    id: 'newborn-didimdol', name: '신생아 특례 디딤돌대출', operator: '주택도시기금',
    target: '최근 아기를 낳은 무주택 세대주 등', oneLine: '아기를 낳은 가구가 집을 살 때 구입자금을 빌려줘요',
    url: `${NHUF}/FP05/FP0503/FP05030801.jsp`, source: `${NHUF}/FP05/FP0503/FP05030801.jsp`,
    basis: '상품 페이지 「2026년도 기준」 · 「2026년 12월 31일까지」 중도상환수수료 면제 문구', checked: C,
    caution: '근거가 상품 페이지 본문 문구뿐. 「아기와 함께」 답에만 처방. 1주택 세대주는 대환대출만 해당',
  },
  {
    id: 'youth-dream', name: '청년 주택드림 청약통장', operator: '주택도시기금',
    target: '무주택 청년', oneLine: '청년의 내 집 마련을 돕는 청약통장이에요',
    url: `${NHUF}/FP07/FP0701/FP07010301.jsp`, source: `${NHUF}/FP07/FP0701/FP07010301.jsp`,
    basis: '상품 페이지 「상품기준일 : 2026.11.30」', checked: C,
    caution: '통장 가입에 소득 요건이 따로 있음. 이 통장으로 당첨되면 「청년 주택드림 디딤돌 대출」로 이어짐(폰 안내 페이지에서 확인)',
  },
  {
    id: 'housing-subscription', name: '주택청약종합저축', operator: '주택도시기금',
    target: '청약을 준비하는 개인(외국인 거주자 포함)', oneLine: '국민주택 · 민영주택 청약을 위해 가입하는 저축이에요',
    url: `${NHUF}/FP07/FP0701/FP07010101.jsp`, source: `${NHUF}/FP07/FP0701/FP07010301.jsp`,
    basis: '상품 페이지 「민영주택 및 국민주택을 공급받기 위하여 가입하는 저축상품」(상품기준일 2023.08.30) · 청년 주택드림 청약통장 페이지(상품기준일 2026.11.30)의 주택청약상품 목록', checked: C,
    caution: '확인 필요 — 상품 페이지 기준일이 2023.08.30 이라 2026년 운영은 기금 청약상품 목록으로만 확인. 청년에게는 청년 주택드림 청약통장을 안내',
  },
  {
    id: 'newlywed-hope', name: '신혼희망타운', operator: 'LH 등 공공주택사업자',
    target: '신혼부부 · 예비신혼부부 · 한부모가족', oneLine: '육아시설을 갖춘 신혼부부 · 한부모가족 공공주택이에요',
    url: `${MYHOME}/cont/selectNewlywedHopeTownView.do`, source: `${MYHOME}/sch/selectRsdtRcritNtcView.do`,
    basis: '마이홈 안내 「2026년도 적용 기준」 · 모집공고(2026-11-25 의왕월암 신혼희망타운 행복주택)', checked: C,
    caution: '기본은 공공분양, 임대형은 행복주택으로 공급',
  },
  // ───── 공공임대 ─────
  {
    id: 'happy-house', name: '행복주택', operator: 'LH · 지방공사',
    target: '청년 · 신혼부부 등', oneLine: '학교 · 직장 · 교통이 가까운 곳의 공공임대주택이에요',
    url: `${MYHOME}/cont/selectHappyHouseView.do`, source: `${MYHOME}/sch/selectRsdtRcritNtcView.do`,
    basis: '마이홈 안내 「2026년도 적용기준」 · 모집공고(2026-11-30 서울가좌 · 휘경 행복주택 예비입주자)', checked: C,
  },
  {
    id: 'youth-buy-rental', name: '청년매입임대주택', operator: 'LH · 지방공사',
    target: '무주택 미혼 청년 · 대학생 · 취업준비생', oneLine: '공공이 사들인 도심 주택을 청년에게 빌려줘요',
    url: 'https://www.lh.or.kr/menu.es?mid=a10401020200', source: `${MYHOME}/sch/selectRsdtRcritNtcView.do`,
    basis: '모집공고(2026-10-16 경기북부 · 2026-11-06 경남개발공사) · 정책브리핑(2026-03-26) 2026년부터 수시 모집', checked: C,
    caution: 'LH 페이지는 아직 「분기별 공급」 문구 — 공급 시기는 쓰지 않는다',
  },
  {
    id: 'newlywed-buy-rental', name: '신혼·신생아 매입임대주택', operator: 'LH · 지방공사',
    target: '신혼부부 · 예비신혼부부 · 아기나 어린 자녀가 있는 가구 등', oneLine: '공공이 사들인 주택을 신혼 · 아기 있는 가구에 빌려줘요',
    url: 'https://www.lh.or.kr/menu.es?mid=a10401020600', source: `${MYHOME}/sch/selectRsdtRcritNtcView.do`,
    basis: '모집공고(2026-11-19 경기북부 2026년 3차 신혼·신생아 매입임대Ⅰ · Ⅱ) · 정책브리핑(2026-03-26)', checked: C,
  },
  {
    id: 'buy-rental', name: '기존주택 등 매입임대주택', operator: 'LH · 지방공사',
    target: '수급자 · 한부모 · 고령자 등 저소득 무주택 가구', oneLine: '사는 동네 가까이의 주택을 사들여 빌려줘요',
    url: `${MYHOME}/cont/selectBuyRentalHouseView.do`, source: `${MYHOME}/sch/selectRsdtRcritNtcView.do`,
    basis: '마이홈 안내 「2026년도 적용기준」 · 모집공고(2026-11-24 서울 일반 매입임대 예비입주자)', checked: C,
    caution: '이름이 기관마다 다름 — 마이홈 「다가구 등 매입임대주택」, LH 「일반 매입임대주택」, 공고 「기존주택 등 매입임대주택」',
  },
  {
    id: 'national-rental', name: '국민임대주택', operator: 'LH · 지방공사',
    target: '무주택 저소득 가구', oneLine: '무주택 가구가 오래 살 수 있는 공공임대주택이에요',
    url: `${MYHOME}/cont/selectNationalRentalHouseView.do`, source: `${MYHOME}/sch/selectRsdtRcritNtcView.do`,
    basis: '마이홈 안내 「2026년도 적용기준」 · 모집공고(2026-11-16 대전 유성구 · 2026-11-24 이천갈산3)', checked: C,
  },
  {
    id: 'senior-housing', name: '고령자복지주택', operator: '국토교통부 · LH · 지방공사',
    target: '무주택 고령자', oneLine: '안전 편의시설과 복지시설을 함께 갖춘 어르신 공공임대주택이에요',
    url: `${MYHOME}/sch/selectRsdtRcritNtcView.do`, source: 'https://www.korea.kr/news/policyNewsView.do?newsId=148961291',
    basis: '마이홈 모집공고(2026-11-26 영월주천 고령자복지주택 예비입주자) · 정책브리핑(국토교통부, 2026-03-23) 특화주택 공모', checked: C,
    caution: '확인 필요 — 마이홈 · LH 에 이 정책만 설명하는 안내 페이지가 없어 마이홈 「입주자 모집공고」 목록으로 연결(「고령자복지주택」 검색). 정책브리핑 기사는 지자체 · 공사 대상 공모 기사라 출처로만',
  },
  {
    id: 'senior-buy-rental', name: '고령자 매입임대주택', operator: 'LH',
    target: '무주택 저소득 고령자', oneLine: '사는 동네 가까이의 주택을 사들여 어르신께 빌려줘요',
    url: 'https://www.lh.or.kr/menu.es?mid=a10401030300', source: 'https://www.lh.or.kr/menu.es?mid=a10401030300',
    basis: 'LH 안내 「저소득 고령자층이 현 생활권에서 안정적으로 거주할 수 있도록 기존주택을 매입 후 저렴하게 공급하는 주택」 · 마이홈 모집공고(2026-11-24 서울 고령자 매입임대)', checked: C,
    caution: 'LH 메뉴 표기는 「고령자 매입 임대주택」(띄어 씀)',
  },
]

const BY_ID = new Map(HOUSING_POLICIES.map((p) => [p.id, p]))
export const findPolicy = (id: string): HousingPolicy | null => BY_ID.get(id) ?? null

/** 마이홈포털 — 카드 · 폰에 늘 */
export const MYHOME_PORTAL = {
  name: '마이홈포털', host: 'myhome.go.kr', url: 'https://www.myhome.go.kr',
  /** 「자가진단」 — 맞춤형 주거복지 지원 서비스(공식 화면 문구) */
  selfCheck: `${MYHOME}/dgn/selectSelfDiagnosisIntroView.do`,
  call: '1600-1004', callName: '마이홈콜센터', callHours: '평일 09:00~18:00(점심 12:00~13:00)',
} as const

/** 카드 · 화면 · 폰에 늘 붙는 안내(단정하지 않기) */
export const POLICY_NOTICE = '대상이 될 수 있는 정책이에요 · 자세한 자격은 마이홈포털에서 확인하세요'
/** 합성 사진 · 답 안내(시작 · 촬영 · 결과 화면) */
export const POLICY_PRIVACY = '고른 답은 결과를 만드는 데만 쓰고 저장하지 않아요. 사진은 합성을 위해 외부 AI 서비스로 보내고, 휴대폰으로 받을 수 있게 결과 사진만 7일 보관해요(그 뒤에는 열 수 없고 지워져요)'
/**
 * 촬영 전 동의(「동의하고 촬영」 버튼 위에 그대로) — 사진을 받는 곳(서비스 · 회사 나라) · 쓰는 목적 · 보관.
 * 받는 곳은 OpenRouter 모델 엔드포인트로 확인(2026-12-02): Seedream 5.0 Flash = 제공자 「Seed」(ByteDance), 예비 Gemini 2.5 Flash Image = Google(Vertex).
 * 나라는 회사 나라다(실제 처리 지역은 확인하지 못함 — 검수본에 적는다). 모델을 바꾸면 이 문구도 바꾼다(home-scene 라우트 · portrait.ts PORTRAIT_ATTEMPTS)
 */
export const POLICY_CONSENT: [label: string, text: string][] = [
  ['받는 곳', 'OpenRouter(미국)를 거쳐 ByteDance Seedream(중국), 안 되면 Google Gemini(미국)'],
  ['쓰는 곳', '미래의 내 집 합성 사진 한 장 만들기 — 고른 답은 저장하지 않아요'],
  ['보관', '휴대폰으로 받을 결과 사진만 7일, 그 뒤 지워져요'],
]

// ───────────────────────── 문항(4개 — 한 화면에 하나, 누르면 다음) ─────────────────────────

export type AgeBand = 'youth' | 'middle' | 'senior'
export type Household = 'single' | 'newlywed' | 'baby' | 'kids' | 'family' | 'other'
export type Concern = 'jeonse' | 'cost' | 'repair' | 'buy' | 'find'
/** 주거 성향 유형 — 키오스크 MATE!(src/lib/kiosk/expansion/housing.ts MATE_PROFILES)와 같은 6종 · 같은 이름 */
export type HomeStyle = 'lounge' | 'garden' | 'smart' | 'maker' | 'quiet' | 'family'

export interface PolicyAnswers { age: AgeBand; household: Household; concern: Concern; style: HomeStyle }
export type QuestionKey = keyof PolicyAnswers

export interface PolicyChoice { id: string; label: string; sub?: string; /** 타일 그림(글자 없는 그림) */ image?: string; /** 그림 대신 아이콘(화면이 이름으로 고른다) */ icon?: string }
export interface PolicyQuestion { key: QuestionKey; title: string; sub: string; choices: PolicyChoice[] }

const ART = '/assets/kiosk-expansion/housing'
const STYLE_ART = (id: string) => `/assets/booth-programs/housing/booth-housing-policy-style-${id}.webp`
export const POLICY_QUESTIONS: PolicyQuestion[] = [
  { key: 'age', title: '나이대를 골라 주세요', sub: '생년월일은 묻지 않아요', choices: [
    { id: 'youth', label: '청년', sub: '만 19~34세', icon: 'sprout' },
    { id: 'middle', label: '중장년', sub: '만 35~64세', icon: 'briefcase' },
    { id: 'senior', label: '어르신', sub: '만 65세 이상', icon: 'armchair' },
  ] },
  { key: 'household', title: '누구와 함께 사세요?', sub: '지금 또는 곧 함께 살 사람을 골라 주세요', choices: [
    { id: 'single', label: '혼자 살아요', sub: '1인 가구', image: `${ART}/housing-scent-with-alone.webp` },
    { id: 'newlywed', label: '신혼 · 예비부부', sub: '결혼 예정도 좋아요', image: `${ART}/housing-scent-with-two.webp` },
    // 신생아 특례 · 신혼·신생아 매입임대는 최근 출산 가구만 대상이라 「아기」와 「자녀」를 나눈다(12-02 검토)
    { id: 'baby', label: '아기와 함께', sub: '최근에 아기를 낳았어요', image: `${ART}/housing-scent-with-kids.webp` },
    { id: 'kids', label: '자녀와 함께', sub: '아이 · 청소년 자녀', image: `${ART}/housing-mate-space-kids.webp` },
    { id: 'family', label: '부모님 · 가족과', sub: '여러 세대', image: `${ART}/housing-scent-home-share.webp` },
    { id: 'other', label: '그 밖', sub: '친구 · 지인 등', image: `${ART}/housing-scent-home-apt.webp` },
  ] },
  { key: 'concern', title: '요즘 가장 큰\n주거 고민은요?', sub: '하나만 골라 주세요', choices: [
    { id: 'jeonse', label: '전세사기가 걱정돼요', sub: '보증금 지키기', icon: 'shield' },
    { id: 'cost', label: '집세가 부담돼요', sub: '월세 · 전세 비용', icon: 'wallet' },
    { id: 'repair', label: '집이 낡았어요', sub: '집수리', icon: 'hammer' },
    { id: 'buy', label: '내 집을 갖고 싶어요', sub: '내 집 마련', icon: 'key' },
    { id: 'find', label: '살 집을 찾고 있어요', sub: '공공임대', icon: 'building' },
  ] },
  // 그림은 다른 문항과 같은 화풍(아이소메트릭 3D 방 · 미색 바탕), 한국 아파트 · 동네, 사람 없음 — public/assets/booth-programs/housing/booth-housing-policy-style-<id>.webp(2026-12-02)
  { key: 'style', title: '집에서 가장\n좋아하는 시간은요?', sub: '고른 것으로 주거 성향 유형을 알려 드려요', choices: [
    { id: 'lounge', label: '이웃과 차 한잔', image: STYLE_ART('lounge') },
    { id: 'garden', label: '화분 · 텃밭 가꾸기', image: STYLE_ART('garden') },
    { id: 'smart', label: '편리한 기기로 척척', image: STYLE_ART('smart') },
    { id: 'maker', label: '뚝딱 고치고 만들기', image: STYLE_ART('maker') },
    { id: 'quiet', label: '창밖 보며 쉬기', image: STYLE_ART('quiet') },
    { id: 'family', label: '여럿이 북적북적', image: STYLE_ART('family') },
  ] },
]

export const questionOf = (key: QuestionKey) => POLICY_QUESTIONS.find((q) => q.key === key)!
export const choiceOf = (key: QuestionKey, id: string | undefined) => questionOf(key).choices.find((c) => c.id === id) ?? null

/** 답 검사(서버 · 화면) — 네 문항 모두 목록 안의 값이어야 */
export function readPolicyAnswers(value: unknown): PolicyAnswers | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const v = value as Record<string, unknown>
  for (const q of POLICY_QUESTIONS) if (typeof v[q.key] !== 'string' || !q.choices.some((c) => c.id === v[q.key])) return null
  return { age: v.age, household: v.household, concern: v.concern, style: v.style } as PolicyAnswers
}

/** 모든 답 조합(시험 · 검수 표) */
export function allAnswerCombos(): PolicyAnswers[] {
  const out: PolicyAnswers[] = []
  for (const age of questionOf('age').choices) for (const household of questionOf('household').choices)
    for (const concern of questionOf('concern').choices) for (const style of questionOf('style').choices)
      out.push({ age: age.id, household: household.id, concern: concern.id, style: style.id } as PolicyAnswers)
  return out
}

// ───────────────────────── 주거 성향 유형(6종) ─────────────────────────

/**
 * 주거 성향 6종 — 키오스크 MATE! 에서 시작했지만, 어느 가구가 골라도 어색하지 않게 가구 형태(혼자살이 · 육아)를 뺀 이름 · 한 줄로 바꿨다(2026-12-02 검토).
 * 그림은 4번 문항과 같은 그림(카드 · 결과 화면의 동그란 유형 그림)
 */
export const HOME_TYPES: Record<HomeStyle, { name: string; tagline: string; image: string }> = {
  lounge: { name: '공유 라운지 사교형', tagline: '함께 밥 먹을 때 집이 완성되는 사람', image: STYLE_ART('lounge') },
  garden: { name: '텃밭 돌봄형', tagline: '흙을 만지며 동네를 가꾸는 사람', image: STYLE_ART('garden') },
  smart: { name: '스마트 살림형', tagline: '작아도 똑똑한 내 공간을 아끼는 사람', image: STYLE_ART('smart') },
  maker: { name: '동네 메이커형', tagline: '고치고 만들며 이웃을 돕는 사람', image: STYLE_ART('maker') },
  quiet: { name: '조용한 숲세권형', tagline: '자연 가까이 쉼을 아는 사람', image: STYLE_ART('quiet') },
  family: { name: '북적북적 이웃형', tagline: '사람 냄새 나는 집을 좋아하는 사람', image: STYLE_ART('family') },
}

// ───────────────────────── 처방 규칙 — 규칙이 정책 3개를 고른다(AI 는 고르지 않는다) ─────────────────────────

/** 한 장에 넣는 정책 수 — 늘 3개(모자라면 공통 정책으로 채운다, 최소 2개는 시험이 본다) */
export const PRESCRIPTION_SIZE = 3

/**
 * 답 → 정책 id 3개(앞이 먼저). 순서: ① 주거 고민에 맞는 정책 둘 → ② 가구 형태 · 나이대에 맞는 정책 하나(전세 고민은 빼고) → ③ 고민의 나머지 → 공통 정책으로 채움.
 * 대상이 분명히 어긋나는 것은 고르지 않는다 — 부모와 사는 청년 · 집세 고민이 아닌 청년에 청년월세, 최근 출산이 아닌 가구 · 어르신에 신생아 특례,
 * 단독 청년에 디딤돌을 먼저(만 30세 미만 단독 · 미혼 세대주 제외 — 청년 주택드림 청약통장을 먼저). 자격 판정이 아니라 「대상이 될 수 있는」 안내다.
 */
export function prescribe(a: PolicyAnswers): string[] {
  const youth = a.age === 'youth', senior = a.age === 'senior'
  const alone = a.household === 'single' || a.household === 'other'
  const newly = a.household === 'newlywed'
  /** 최근 출산 가구(어르신은 신생아 특례 · 신생아 매입임대를 고르지 않는다) */
  const baby = a.household === 'baby' && !senior
  /** 가구에 맞는 전세자금 */
  const jeonseLoan = newly ? 'newlywed-jeonse' : baby ? 'newborn-beotimmok' : youth && alone ? 'youth-beotimmok' : 'beotimmok'
  /** 가구에 맞는 공공임대 */
  const rental = senior ? 'senior-housing' : newly || baby ? 'newlywed-buy-rental' : youth && alone ? 'youth-buy-rental' : youth ? 'happy-house' : 'national-rental'
  /** 가구에 맞는 내 집 마련 — 신혼 · 아기 가구가 아닌 청년은 청약통장부터 */
  const youthSaver = youth && !newly && !baby
  // 혼자 · 그 밖 청년은 디딤돌(만 30세 미만 단독 · 미혼 세대주 제외) 대신 행복주택(2026-12-02 검토)
  const buy = youthSaver
    ? (alone ? ['youth-dream', 'happy-house', rental] : ['youth-dream', 'didimdol', rental])
    : [baby ? 'newborn-didimdol' : 'didimdol', newly ? 'newlywed-hope' : 'housing-subscription', 'didimdol', rental]

  const byConcern: Record<Concern, (string | null)[]> = {
    jeonse: ['jeonse-guarantee', 'jeonse-victim', jeonseLoan],
    cost: [youth && alone ? 'youth-rent' : null, 'benefit-rent', jeonseLoan, rental],
    repair: ['benefit-repair', senior ? 'senior-housing' : null, senior ? 'senior-buy-rental' : 'buy-rental', rental],
    buy,
    find: [rental, youth || newly ? 'happy-house' : senior ? 'senior-buy-rental' : null, newly ? 'newlywed-hope' : null, 'buy-rental', 'national-rental'],
  }
  /** 가구 · 나이대에 한 가지 더(고민 정책 둘 뒤) — 전세 고민이면 넣지 않는다(전세 쪽 정책이 셋째로) */
  const byHousehold = a.concern === 'jeonse' ? null : senior ? 'senior-housing' : newly ? 'newlywed-jeonse' : baby ? 'newborn-beotimmok' : null
  const fallback = [rental, 'benefit-rent', 'jeonse-guarantee', 'national-rental']

  const pick: string[] = []
  const add = (id: string | null) => { if (id && !pick.includes(id) && pick.length < PRESCRIPTION_SIZE && BY_ID.has(id)) pick.push(id) }
  const concern = byConcern[a.concern].filter(Boolean) as string[]
  concern.slice(0, 2).forEach(add)
  add(byHousehold)
  concern.slice(2).forEach(add)
  fallback.forEach(add)
  return pick
}

export const prescribedPolicies = (a: PolicyAnswers): HousingPolicy[] => prescribe(a).map((id) => BY_ID.get(id)!)

/** 폰 결과 페이지 주소의 정책 칸(?hp=a,b,c) — 목록에 있는 id 만, 최대 3개 */
export function readPolicyIds(value: unknown): string[] {
  const raw = Array.isArray(value) ? value[0] : value
  if (typeof raw !== 'string') return []
  return [...new Set(raw.split(',').map((s) => s.trim()).filter((id) => BY_ID.has(id)))].slice(0, PRESCRIPTION_SIZE)
}

// ───────────────────────── 글 — AI 는 「주거 성향 한 줄」과 「처방 한마디」만 ─────────────────────────

export interface PolicyText {
  /** 주거 성향 유형 한 줄(이 사람에게 어울리는 집) */
  typeLine: string
  /** 고른 정책을 쉬운 말로 잇는 처방 한마디(정책 이름은 쓰지 않는다 — 카드에 바로 아래 찍힌다) */
  advice: string
}
/** 인화물에서 유형 한 줄은 한 줄 안팎, 처방 한마디는 두 줄 안(38px · 폭 988 — 2026-12-02 글씨를 키우며 58 → 52자) */
export const TEXT_MAX = { typeLine: 28, advice: 52 } as const

/** AI 가 늦거나 규칙에 어긋날 때의 처방 한마디(검수본에 그대로 싣는다) */
export const LOCAL_ADVICE: Record<Concern, string> = {
  jeonse: '계약 전에는 보증금을 지킬 방법을, 걱정되는 일이 생기면 상담 창구를 먼저 살펴보세요.',
  cost: '매달 나가는 집세 부담을 덜어 줄 지원이 있는지 하나씩 확인해 보세요.',
  repair: '낡은 집을 고치는 지원과 편하게 살 수 있는 집을 함께 알아보세요.',
  buy: '내 집 마련 자금과 청약 준비를 차근차근 확인해 보세요.',
  find: '조건에 맞는 임대주택 모집 공고를 마이홈포털에서 찾아보세요.',
}

export function localPolicyText(a: PolicyAnswers): PolicyText {
  return { typeLine: HOME_TYPES[a.style].tagline, advice: LOCAL_ADVICE[a.concern] }
}

/**
 * 처방 글 금지 표현(정부 행사) — 키오스크 FORBIDDEN(외모 · 성격 단정 등)에 더해 아래를 막는다.
 * 2026-12-02 검토 반영: 띄어 쓴 정책 이름 · 소문자 기관 · 한글 숫자 · 고유어 나이 · 「대상자 · 누리실」 같은 우회를 막고,
 * 「확정일자 · 반드시 · 비교 · 상담 받으세요 · 이 원룸 · 회사원 · 주거 성향」 같은 정상 문장은 막지 않는다.
 * compact: 띄어쓰기 · 가운뎃점 · 마침표를 지운 글로 본다(「공공 임대 주택」 · 「버 팀 목」). adviceOnly: 처방 한마디에만(유형 한 줄의 「든든한 보금자리」는 괜찮다)
 */
interface Rule { pattern: RegExp; why: string; compact?: boolean; adviceOnly?: boolean }
/** 다른 회사 상표(성격 유형 검사) — 그 낱말을 코드에도 그대로 두지 않는다(요구사항: 어디에도 쓰지 않는다) */
const TRADEMARK = new RegExp(`${String.fromCharCode(77, 66, 84, 73)}|엠비티아이|[EI][SN][TF][JP]`, 'i')
export const POLICY_RULES: Rule[] = [
  { why: '숫자 · 금리 · 한도 · 소득 기준', pattern: /[0-9０-９]|퍼센트|%|금리|이자|한도|소득 ?기준|중위소득|[일이삼사오육칠팔구십백천만]+억|[0-9일이삼사오육칠팔구십백천몇수]+ ?(만|억) ?원|스물|서른|마흔|예순|일흔|여든|아흔/ },
  { why: '자격 · 혜택 단정', pattern: /받을 수 있|받으실 수|받아 ?보실 수|받게 (돼|됩|될)|대상이에요|대상입니다|대상이세요|대상자|해당(돼|됩|되|하세요|해요)|자격이 (있|돼|됩)|선정(돼|됩|될)|승인|확정(?!일자)|보장|무조건|틀림없|누리(실|세요|시|게)|누릴 |줄어들|줄여 ?드|해결해 ?드|확 줄/ },
  { why: '정책 이름(이름은 카드에 따로 찍힌다)', compact: true, pattern: /버팀목|디딤돌|청년월세|월세지원|주거급여|임차급여|수선유지|행복주택|매입임대|국민임대|영구임대|공공임대|고령자복지주택|고령자매입|신혼희망타운|주택드림|청약통장|청약저축|청약종합|반환보증|보증보험|전세사기피해자|특례/ },
  { why: '기관 · 정치 언급', compact: true, pattern: /국토교통부|국토부|lh|hug|주택도시보증|주택도시기금|토지주택공사|한국토지|정부|나라에서|국가에서|대통령|장관|정당|여당|야당|국회|선거|공약|정권|민주당|국민의힘|혁신당|개혁신당|진보당|정의당/i },
  { why: '정책 평가 · 비교', adviceOnly: true, pattern: /최고|가장 좋은|제일 좋은|좋은 정책|훌륭한|혜택이 (크|큰|많)|유리(해|합|한)|이득|손해|(더|보다) ?(낫|나은|좋|싸|유리)|든든|알찬|알차/ },
  { why: '다른 회사 상표(성격 유형 검사 이름)', compact: true, pattern: TRADEMARK },
  { why: '운세 표현', pattern: /사주|운세|팔자|관상|궁합|길한|흉한|복이 (들어|찾아)|복을 (부르|불러)|풍수|대길|명당/ },
]
/** 검사용 압축 글 — 띄어쓰기 · 가운뎃점 · 마침표 · 쉼표를 뺀다 */
const compactOf = (text: string) => text.replace(/[\s·ㆍ.,\-_/]+/g, '')

/** AI 응답 검사 — 어긋나면 이유를 던진다(generateParsed 가 이유를 붙여 다시 받는다) */
export function parsePolicyText(value: unknown): PolicyText {
  if (!value || typeof value !== 'object') throw new Error('응답 최상위가 JSON 객체가 아닙니다.')
  const v = value as Record<string, unknown>
  const clean = (x: unknown) => typeof x === 'string' ? x.normalize('NFC').replace(/["“”'`#*]/g, '').replace(/\s+/g, ' ').trim() : ''
  const text: PolicyText = { typeLine: clean(v.typeLine), advice: clean(v.advice) }
  if (text.typeLine.length < 6 || text.typeLine.length > TEXT_MAX.typeLine) throw new Error(`typeLine 은 공백 포함 6~${TEXT_MAX.typeLine}자여야 합니다(지금 ${text.typeLine.length}자).`)
  if (text.advice.length < 15 || text.advice.length > TEXT_MAX.advice) throw new Error(`advice 는 공백 포함 15~${TEXT_MAX.advice}자여야 합니다(지금 ${text.advice.length}자). 더 짧게 쓰십시오.`)
  const problem = policyTextProblem(text)
  if (problem) throw new Error(problem)
  return text
}

/** 금지 표현이 있으면 이유, 없으면 null(미리 쓴 문장도 시험이 같은 검사로 본다) */
export function policyTextProblem(text: PolicyText): string | null {
  const all = `${text.typeLine} ${text.advice}`
  if (!/[가-힣]/.test(all)) return '한국어로 써야 합니다.'
  for (const rule of POLICY_RULES) {
    const target = rule.adviceOnly ? text.advice : all
    const hay = rule.compact ? compactOf(target) : target
    const m = hay.match(rule.pattern)
    if (m) return `규칙 위반(${rule.why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  // 키오스크 공통 금지어 — 이 프로그램은 「주거 성향」이 주제라 「성향」 낱말 자체는 막지 않는다(성격 단정은 그대로 막는다)
  const kiosk = all.replace(/성향/g, '취향')
  for (const [pattern, why] of FORBIDDEN) {
    const m = kiosk.match(pattern)
    if (m) return `규칙 위반(${why}): "${m[0]}" 같은 표현을 빼고 다시 쓰십시오.`
  }
  return null
}

/** AI 지시문 — 손님 답은 목록의 이름으로만(자유 입력 없음) */
export function buildPolicyPrompt(a: PolicyAnswers): string {
  const type = HOME_TYPES[a.style]
  const policies = prescribedPolicies(a)
  return [
    "당신은 주거복지 체험 부스 「HOME FIT! 나의 주거 처방전」의 안내 문구를 쓰는 사람입니다. 손님이 고른 답과, 규칙이 이미 고른 주거복지 정책을 보고 인화 카드에 들어갈 짧은 글 두 개를 씁니다.",
    '',
    '# 손님이 고른 답',
    `- 나이대: ${choiceOf('age', a.age)?.label}`,
    `- 함께 사는 사람: ${choiceOf('household', a.household)?.label}`,
    `- 주거 고민: ${choiceOf('concern', a.concern)?.label}`,
    `- 집에서 좋아하는 시간: ${choiceOf('style', a.style)?.label} → 주거 성향 유형 「${type.name}」(${type.tagline})`,
    '',
    '# 카드에 이미 찍히는 정책(규칙이 고름 — 바꾸거나 더하지 않는다)',
    ...policies.map((p, i) => `${i + 1}. ${p.oneLine}`),
    '',
    '# 쓸 것',
    `- typeLine: 주거 성향 유형 「${type.name}」인 손님에게 어울리는 집을 그리는 한 줄(공백 포함 ${TEXT_MAX.typeLine - 6}자 안팎, ${TEXT_MAX.typeLine}자 이하, 명사형 또는 ~요).`,
    `- advice: 위 정책들을 정책 이름 없이 쉬운 말로 이어 주는 처방 한마디. 한 문장, 공백 포함 30~${TEXT_MAX.advice - 8}자(${TEXT_MAX.advice}자를 넘으면 다시 받는다), 「~확인해 보세요 · ~알아보세요」로 끝.`,
    '',
    '# 규칙(정부 행사 — 꼭 지킨다)',
    '- 존댓말. 어르신도 바로 읽히게 쉬운 낱말로 짧게.',
    '- 정책 이름 · 기관 이름을 쓰지 않는다(카드에 따로 찍힌다). 새 정책을 지어내지 않는다.',
    '- 숫자를 쓰지 않는다(금리 · 한도 · 금액 · 소득 기준 · 나이 · 기간 모두).',
    '- 자격을 판정하거나 단정하지 않는다: 「받을 수 있어요」「대상이에요」「선정돼요」 금지. 알아보고 확인하도록 권한다.',
    '- 정책을 평가하거나 비교하지 않는다(좋은 · 유리한 · 혜택이 큰 · 든든한 · 알찬 · 더 나은 금지). 정당 · 정치 · 정부 홍보 문구를 쓰지 않는다.',
    '- 「공공 임대 주택」 「주거 급여」처럼 정책 이름을 띄어 쓰거나 줄여 쓰는 것도 정책 이름으로 본다. 「집세 지원 · 전세 자금 · 살 집」처럼 일반 낱말로 쓴다.',
    '- 사람의 성격 · 외모를 판정하지 않는다. 운세 표현을 쓰지 않는다. 성격 검사 이름을 쓰지 않는다.',
    '',
    '# 출력 — JSON 하나만',
    '{"typeLine": "…", "advice": "…"}',
  ].join('\n')
}
