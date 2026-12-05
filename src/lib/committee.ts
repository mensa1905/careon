import type { AppState, CommitteeMember } from './types'
import { todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 운영위원 명부 — 한 사람마다 서명을 한 번 등록해 두고
 * 회의록(공단서식 8) 참석 위원 서명란에 그대로 다시 찍는다.
 *  · 내부 직원은 5-4·10-12에서 등록한 전자서명(signatures['staff:id'])을 그대로 쓴다.
 *  · 보호자 대표·외부위원은 운영위원 서명 패드(SignModal)로 한 번 등록한다.
 * ──────────────────────────────────────────────────────────── */

export const COMMITTEE_ROLES = ['시설장(위원장)', '종사자 대표', '보호자 대표', '외부위원', '기타'] as const

/** 처음 저장본에 깔리는 운영위원 명부 — 가상 인물(공개 시연본) */
export function seedCommittee(staff: { id: string; name: string; roles: string[] }[]): CommitteeMember[] {
  const at = todayISO()
  const byName = (name: string) => staff.find((s) => s.name.startsWith(name))
  const base: { id: string; name: string; role: string; staffId?: string }[] = [
    { id: '위1', name: byName('김병조')?.name ?? '김병조', role: '시설장(위원장)', staffId: byName('김병조')?.id },
    { id: '위2', name: byName('요양보호사1')?.name ?? '요양보호사1', role: '종사자 대표', staffId: byName('요양보호사1')?.id },
    { id: '위3', name: '박정숙', role: '보호자 대표' },
    { id: '위4', name: '최영수', role: '외부위원' },
    { id: '위5', name: byName('이상훈')?.name ?? '이상훈', role: '기타', staffId: byName('이상훈')?.id },
  ]
  return base.map((m) => ({ ...m, at }))
}

/** 운영위원 명부 — 저장본에 없으면 직원 명부에서 기본값을 만든다 */
export function committeeOf(state: AppState): CommitteeMember[] {
  return state.committee ?? seedCommittee(state.staff ?? [])
}

/** 그 위원의 지금 서명 — 패드로 등록한 서명 → 내부 직원 전자서명 순서 */
export function memberSigOf(
  state: AppState,
  m: CommitteeMember,
): { dataUrl: string; at: string; device?: string; from: '패드' | '직원 전자서명' } | undefined {
  if (m.sig?.dataUrl) return { ...m.sig, from: '패드' }
  if (m.staffId) {
    const ev = state.signatures?.[`staff:${m.staffId}`]
    if (ev?.dataUrl) return { dataUrl: ev.dataUrl, at: ev.signedAt, device: ev.device, from: '직원 전자서명' }
  }
  return undefined
}

/** 회의록 '출석위원'에 적는 한 사람 표기 — 김병조(위원장), 요양보호사1(종사자 대표) */
export function attendeeLabel(m: CommitteeMember): string {
  const role = m.role.includes('위원장') ? '위원장' : m.role === '기타' ? '위원' : m.role
  return `${m.name}(${role})`
}

/** 회의록 참석 위원 — 그 기간에 고른 위원(빈 배열이면 아무도 안 고른 것), 기록이 없으면 명부 전원 */
export function attendeesOf(state: AppState, period: string): CommitteeMember[] {
  const all = committeeOf(state)
  const picked = state.committeeAttend?.[period]
  if (!picked) return all
  const byId = new Map(all.map((m) => [m.id, m]))
  return picked.map((id) => byId.get(id)).filter((m): m is CommitteeMember => !!m)
}

/** 운영위원 명부에 한 사람 더 — id는 위N 형식으로 겹치지 않게 */
export function nextMemberId(list: CommitteeMember[]): string {
  const used = new Set(list.map((m) => m.id))
  let n = list.length + 1
  while (used.has(`위${n}`)) n++
  return `위${n}`
}
