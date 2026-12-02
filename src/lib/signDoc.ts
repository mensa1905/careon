import type { AppState, SignDocType } from './types'

export const DOC_LABEL: Record<SignDocType, string> = {
  contract: '입소 계약서·표준약관 동의',
  plan: '급여제공계획 동의',
  result: '급여제공결과평가 보호자 확인',
  etc: '기타 서식',
}

/** 보호자에게 보여 줄 원본 서식 요약 — 서명 요청 시점의 스냅샷으로 보관한다. */
export function docSnapshot(state: AppState, rid: string, type: SignDocType): string {
  const r = state.residents.find((x) => x.id === rid)
  if (!r) return ''
  if (type === 'contract') {
    return [
      `문서: 입소 계약서 및 표준약관·개인정보 수집·이용 동의`,
      `수급자: ${r.name} (${r.gender}, ${r.birth}) · ${r.grade}`,
      `생활실: ${r.room} · 입소일: ${r.admitDate}`,
      `보호자: ${r.guardian.name} (${r.guardian.relation}) ${r.guardian.phone}`,
      `주요질환: ${r.disease}`,
      `- 표준약관, 개인정보 동의서, 급여제공 안내문, 응급연락 안내문을 설명받고 동의합니다.`,
    ].join('\n')
  }
  if (type === 'plan') {
    const p = state.plans[rid]
    if (!p) return `수급자 ${r.name} · 급여제공계획(미작성)`
    const items = (p.items ?? []).filter((a) => a.need || a.goal).slice(0, 4)
    return [
      `문서: 2026년 급여제공계획 동의`,
      `수급자: ${r.name} (${r.grade}) · 기간 ${p.from} ~ ${p.to}`,
      `총괄목표: ${p.goal || '—'}`,
      ...items.map((a) => `- ${a.area}: ${a.goal || a.need}`),
      `공단 통보일: ${p.noticeDate || '—'} · 동의자: ${p.agreeBy || r.guardian.name}(${p.agreeRel || r.guardian.relation})`,
      `위 급여제공계획을 설명받고 이에 동의합니다.`,
    ].join('\n')
  }
  if (type === 'result') {
    const x = state.results[rid]
    if (!x) return `수급자 ${r.name} · 급여제공결과평가(미작성)`
    return [
      `문서: 급여제공결과평가 보호자 확인`,
      `수급자: ${r.name} (${r.grade}) · 평가기간 ${x.from} ~ ${x.to}`,
      `달성 항목: ${(x.rows ?? []).filter((row) => row.verdict === '달성').length}건 / 전체 ${x.rows?.length ?? 0}건`,
      `종합의견: ${x.opinion || '—'}`,
      `위 결과평가 내용을 확인하였습니다.`,
    ].join('\n')
  }
  return `수급자 ${r.name}(${r.grade}) · ${DOC_LABEL[type]}`
}
