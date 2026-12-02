import { PLAN_AREAS } from '../data/planCatalog'
import { ASSESS_SECTIONS, summarizeSection } from '../data/assessCatalog'
import type { Assessment, CareItemPlan, Resident } from './types'

/** 욕구사정·수급자 정보로 급여제공계획 제공내역 초안을 만든다 (공단 코드북 기반) */
export function suggestItems(a: Assessment | undefined, r: Resident): CareItemPlan[] {
  const out: CareItemPlan[] = []
  const add = (area: string, group: string, need: string, goal?: string) => {
    const g = PLAN_AREAS.find((x) => x.label === area)?.groups.find((x) => x.label === group)
    const def = g?.items.find((i) => i.need === need) ?? g?.items[0]
    if (!g || !def) return
    if (out.some((x) => x.area === area && x.group === group && x.need === def.need)) return
    out.push({
      key: `${group}-${out.length}`,
      area,
      group,
      need: def.need,
      detail: def.detail,
      goal: goal ?? g.goal,
      cycle: def.cycle || '필요시',
      count: def.count || '-',
      minutes: def.minutes || '10',
      author: r.staffId,
      content: def.detail,
      freq: def.cycle,
      owner: r.staffId,
    })
  }

  const f = a?.form
  const posture = f?.vals.bodyState || r.posture
  const bed = posture !== '자립'

  add('신체활동지원(1)', '세면하기', bed ? '전적인 도움받아 세수하기' : '세면도움')
  add('신체활동지원(1)', '양치하기', r.teeth.includes('틀니') ? '틀니관리' : bed ? '전적인 도움받아 양치질하기' : '양치질 도움')
  add('신체활동지원(1)', '몸씻기', bed ? '전적인 도움받아 몸씻기' : '몸씻기 도움')
  add('신체활동지원(1)', '식사하기', r.ltube ? '영양물 주입' : r.mealForm.includes('경관') ? '경관영양 준비' : '안전하게 식사하기 도움')
  if (bed) add('신체활동지원(2)', '체위변경', '규칙적인 체위변경 실시')
  add('신체활동지원(2)', '이동', bed ? '휠체어 이용한 이동 도움' : '이동 시 부축 도움')
  if (r.foley) add('신체활동지원(2)', '화장실 이용하기', '요루, 도뇨관 관리')
  else if (bed) add('신체활동지원(2)', '화장실 이용하기', '기저귀 교환 도움')
  if (r.disease.includes('치매') || f?.vals.dementiaDx) add('인지관리지원, 정서지원', '행동변화', '관찰을 통한 행동변화 예방 및 적절한 대처')
  add('인지관리지원, 정서지원', '의사소통·정서', '말벗 및 격려 위로 등 정서적 지원')
  add('건강관리', '기초건강관리', '건강상태 관찰 및 측정')
  add('건강관리', '투약관리', '투약관리 지도')
  if (r.foley) add('간호처치', '배설간호(배뇨)', '도뇨관관리')
  if (r.ltube) add('간호처치', '경관영양', '비위관 관리, 위루관 관리')
  if (r.disease.includes('욕창') || (f?.vals.pressureStage ?? '없음') !== '없음') add('간호처치', '욕창간호', '욕창간호(예방관리)')
  add('간호처치', '구강간호', '구강간호')
  add('기능회복훈련', '신체기능유지·향상 프로그램', '신체 인지기능 향상 프로그램')
  add('기능회복훈련', '일상생활동작훈련', '일상생활동작 훈련')
  add('기능회복훈련', '인지기능 프로그램', '인지기능프로그램')
  add('기능회복훈련', '여가·정서 프로그램', '여가·정서 프로그램')
  add('응급지원, 생활 및 환경관리', '침구정리', '침구린넨 교환 및 정리')
  add('응급지원, 생활 및 환경관리', '환경정리', '환경관리')
  add('응급지원, 생활 및 환경관리', '세탁물 관리', '세탁물관리')
  return out
}

/** 욕구사정 선택값을 근거로 계획서 종합의견 초안 */
export function buildOpinion(a: Assessment | undefined, r: Resident) {
  const f = a?.form
  const adl = ['adl_meal', 'adl_wash', 'adl_bath', 'adl_teeth', 'adl_clothes', 'adl_move', 'adl_toilet']
    .map((k) => f?.vals[k] ?? '')
    .filter(Boolean)
  const full = adl.filter((v) => v === '완전 도움').length
  const part = adl.filter((v) => v === '부분 도움').length
  const help = full >= 4 ? '대부분의 일상생활동작에 전적인 도움이 필요' : part >= 3 ? '일상생활동작 전반에 부분적인 도움이 필요' : '남은 기능을 활용한 자립적인 생활이 가능'
  const cog =
    f?.vals.dementiaDx && f.vals.dementiaDx !== '없음'
      ? `${f.vals.dementiaDx} 소견으로 지남력·판단력 저하가 있고, ${f.vals.beWander === '없음' ? '반복 질문과 야간 뒤척임이' : '배회가'} 관찰되어 안내와 관찰이 필요`
      : '인지기능은 일상 대화가 가능한 수준으로 유지되고 있으며, 반복 안내로 이해를 돕고 있음'
  const eat = r.ltube
    ? '경관영양(L-tube)으로 영양을 공급하며 주입 전 잔류량 확인과 흡인 예방 자세 유지가 필요'
    : `${r.mealForm} 식사와 ${r.dietKind}을 적용하고 있으며 ${f?.lists?.mealIssue?.includes('연하곤란') ? '연하곤란으로 사레걸림이 있어 상체 거상과 식사 관찰이 필요' : '식사량과 체중을 관찰하며 규칙적인 영양 관리를 이어갈 필요'}`
  const nurse = r.foley
    ? '유치도뇨관을 유지하며 삽입부위 소독과 소변백 관리가 필요'
    : r.disease.includes('욕창')
      ? '천골부 욕창에 대한 소독·체위변경 등 집중적인 피부간호가 필요'
      : '정기적인 활력징후 측정과 투약 관리로 현재 질환 상태를 유지'
  const family = `${r.guardian.name}(${r.guardian.relation}) 보호자는 ${
    f?.vals.burden === '심함' ? '수발 부담을 크게 느끼고 있어 가족 지지와 상담이 필요' : '정기적으로 면회하며 어르신의 생활 적응을 돕고 있음'
  }`

  return [
    `${r.name} 어르신은 ${r.disease}로 ${r.posture} 상태이며, ${help}합니다.`,
    `${cog}.`,
    `${eat}.`,
    `${nurse}.`,
    `${family}.`,
    `이상의 신체·인지·질환 상태와 수급자·보호자 욕구를 근거로 개인별 급여제공계획을 수립하여 제공하고, 반기별 결과평가로 계획을 점검합니다.`,
  ].join(' ')
}
