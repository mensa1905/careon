import type { AppState, FacilityType, OrgSnapshot, OrgUnit } from './types'
import { ORG_KEYS } from './types'
import { buildSeed } from '../data/seed'
import { evalSetOf } from '../data/hq'

/* ────────────────────────────────────────────────────────────
 * 운영 사업체(기관기호) 전환
 *  · 한 회원사가 기관기호를 여러 개(예: 공동생활가정 + 주야간보호) 운영하면
 *    상단 [기관명 · 유형 · 기관기호 ▾] 버튼으로 사업체를 바꾼다.
 *  · 수급자·기록·평가증빙은 기관기호별로 따로 보관(state.orgData)하고,
 *    직원·계정·권한·기관정보는 회원사 공통으로 둔다(한 회사가 여러 사업체를 운영).
 *  · 10-11 평가지표 세트와 일일 현황판은 지금 기관기호의 유형을 그대로 따라간다.
 * ──────────────────────────────────────────────────────────── */

/** 지금 본문(state)에서 기관기호별 기록 묶음만 뽑아낸다 */
export function pickOrg(s: AppState): OrgSnapshot {
  const out: Record<string, unknown> = {}
  for (const k of ORG_KEYS) out[k] = s[k]
  return out as unknown as OrgSnapshot
}

/** 기록 묶음을 본문(state)에 되돌려 놓는다 */
export function assignOrg(d: AppState, snap: OrgSnapshot) {
  const target = d as unknown as Record<string, unknown>
  for (const k of ORG_KEYS) target[k] = snap[k]
}

/** 기관 유형 한글 짧은 이름 — '노인요양공동생활가정' → '공동생활가정' */
export function orgTypeShort(type: FacilityType | string): string {
  switch (type) {
    case '노인요양공동생활가정':
      return '공동생활가정'
    case '노인요양시설':
      return '요양시설'
    case '주야간보호':
      return '주야간보호'
    case '방문요양':
      return '방문요양'
    case '방문목욕':
      return '방문목욕'
    case '방문간호':
      return '방문간호'
    default:
      return String(type)
  }
}

/** 기관기호 표기 — 11자리 그대로, 비어 있으면 '미등록' */
export function orgCodeText(code?: string): string {
  const v = (code ?? '').replace(/\D/g, '')
  return v.length === 11 ? `${v.slice(0, 3)}-${v.slice(3, 8)}-${v.slice(8)}` : v || '미등록'
}

/** 지금 보고 있는 기관기호 */
export function activeOrgOf(s: AppState): OrgUnit | undefined {
  return s.orgs?.find((o) => o.id === s.activeOrg) ?? s.orgs?.[0]
}

/** 지금 기관기호의 평가 세트 이름 (예: '주야간보호 36지표') */
export function activeOrgEvalText(s: AppState): string {
  const org = activeOrgOf(s)
  return org ? evalSetOf([org.type]) : '평가 세트 미정'
}

/** 회원사 가입 정보에 사업체가 없을 때의 기본값 — 이 화면의 실제 기관 */
export function defaultOrgUnits(): OrgUnit[] {
  return [
    { id: 'org-areum-home', name: '아름다운요양원', type: '노인요양공동생활가정', code: '00000000001', main: true },
    { id: 'org-areum-day', name: '아름다운주간보호', type: '주야간보호', code: '00000000002', note: '시제품 예시' },
  ]
}

/** 사업체가 늘어났을 때 채워 넣는 첫 기록 — 지금 기록을 바탕으로 수급자만 조금 다르게 */
export function demoSibling(base: OrgSnapshot, org: OrgUnit): OrgSnapshot {
  const keep = org.type === '주야간보호' ? 5 : org.type.startsWith('방문') ? 4 : 6
  return { ...base, residents: base.residents.slice(0, Math.max(1, keep)) }
}

/**
 * 저장본에 기관기호 정보가 없으면 채운다(예전 저장본 호환).
 * · orgs가 비어 있으면 제1호 회원사의 사업체 목록으로 만든다.
 * · activeOrg가 없으면 대표 사업체를 연다.
 * · 지금 기록은 activeOrg의 몫으로 저장하고, 다른 사업체는 시연용 기록을 만들어 둔다.
 */
export function ensureOrgs(input: AppState): AppState {
  let s = input
  if (!s.orgs?.length) {
    const member = s.hq?.members?.find((m) => m.primary)
    s = { ...s, orgs: member?.orgs?.length ? member.orgs : defaultOrgUnits() }
  }
  const mainId = (s.orgs.find((o) => o.main) ?? s.orgs[0]).id
  if (!s.activeOrg || !s.orgs.some((o) => o.id === s.activeOrg)) s = { ...s, activeOrg: mainId }
  const orgData: Record<string, OrgSnapshot> = { ...(s.orgData ?? {}) }
  const base = orgData[s.activeOrg] ?? pickOrg(s)
  if (!orgData[s.activeOrg]) orgData[s.activeOrg] = base
  for (const o of s.orgs) {
    if (!orgData[o.id]) orgData[o.id] = demoSibling(base, o)
  }
  return { ...s, orgData }
}

/**
 * 기관기호를 바꾼다 — 지금 기록을 지금 사업체에 저장하고, 옮겨 갈 사업체의 기록을 연다.
 * update((d) => switchOrgData(d, id)) 처럼 draft 안에서 호출한다.
 */
export function switchOrgData(d: AppState, orgId: string): boolean {
  const target = d.orgs.find((o) => o.id === orgId)
  if (!target || orgId === d.activeOrg) return false
  if (d.orgData[d.activeOrg]) d.orgData[d.activeOrg] = pickOrg(d)
  const snap = d.orgData[orgId] ?? demoSibling(pickOrg(d), target)
  d.orgData[orgId] = snap
  assignOrg(d, snap)
  d.activeOrg = orgId
  /* 사업체가 바뀌면 그 유형의 평가지표 세트가 기본으로 열린다 */
  d.evalSet = undefined
  return true
}

/** 새 사업체(가입 신청·본사 등록)의 빈 기록 묶음 — 지금 기록 구조를 그대로 빌려 만든다 */
export function emptyOrgSnapshot(seedState?: AppState): OrgSnapshot {
  const seed = seedState ?? buildSeed()
  return { ...pickOrg(seed), residents: [], records: {} }
}
