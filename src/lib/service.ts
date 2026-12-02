import type { AppState, MemberPlan, ServiceSwitch } from './types'

/* ────────────────────────────────────────────────────────────
 * 본사 서비스 제어 — 켜고 끈 결과를 회원사 화면이 그대로 따른다
 *  · 스위치는 본사 어드민 HQ-6 서비스 제어에서 바꾼다.
 *  · 요금제(plans)를 골라 두면 그 요금제 회원사에만 적용된다(빈 배열 = 전체).
 *  · 지금 화면의 회원사는 제1호 회원사(원격 지원 중이면 그 회원사)의 요금제를 쓴다.
 * ──────────────────────────────────────────────────────────── */

/** 지금 화면의 회원사 요금제 */
export function currentPlan(state: AppState): MemberPlan {
  const remoteId = state.hq?.remote?.memberId
  const member = remoteId ? state.hq?.members.find((m) => m.id === remoteId) : state.hq?.members.find((m) => m.primary)
  return member?.plan ?? '스탠다드'
}

/** 이 스위치가 지금 요금제에 적용되는가 — 적용 대상이면 on 값대로, 아니면 켜진 것으로 본다 */
export function switchAllows(sw: ServiceSwitch | undefined, plan: MemberPlan): boolean {
  if (!sw) return true
  if (sw.on) return true
  const applies = !sw.plans.length || sw.plans.includes(plan)
  return !applies
}

/** 좌측 메뉴 대분류('1'~'12')가 지금 회원사에 열려 있는가 */
export function groupOn(state: AppState, groupId: string): boolean {
  return switchAllows(state.hq?.service?.groups?.[groupId], currentPlan(state))
}

/** 메뉴 단위 기능('evalPrep'·'sign')이 열려 있는가 */
export function featureOn(state: AppState, key: string): boolean {
  return switchAllows(state.hq?.service?.features?.[key], currentPlan(state))
}

/** 화면이 속한 대분류 — 홈은 항상 열려 있다 */
export function groupOfScreen(state: AppState, screen: string, groupId?: string): string | undefined {
  if (screen === 'home') return undefined
  return groupId
}
