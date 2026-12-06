import type { AppState, CommitteeMember } from './types'
import { todayISO } from './date'
import { DEMO_COMMITTEE_SIGNATURES } from '../data/signatures'

/* ────────────────────────────────────────────────────────────
 * 운영위원 명부(5-6) — 한 사람마다 서명을 한 번 등록해 두고
 * 회의록(공단서식 8) 참석 위원 서명란에 그대로 다시 찍는다.
 *  · 내부 직원은 5-1에서 등록한 전자서명(signatures['staff:id'])을 그대로 쓴다.
 *  · 보호자 대표·지역사회/외부 전문가는 5-6 서명 패드로 한 번 등록한다.
 *  · 5-6에서 고친 명부·서명은 3번 운영위원회 작성 창과 인쇄에 바로 반영된다
 *    (같은 state.committee 하나를 읽고 쓰기 때문).
 * ──────────────────────────────────────────────────────────── */

export const COMMITTEE_ROLES = ['시설장(위원장)', '종사자 대표', '보호자 대표', '지역사회 전문가', '외부위원', '기타'] as const

/** 운영위원회 구성 요건 — 5인 이상, 시설장·종사자·보호자·외부(지역사회) 각 1명 이상 */
export const COMMITTEE_QUORUM = 5
export const COMMITTEE_REQUIRED: { label: string; roles: string[] }[] = [
  { label: '시설장', roles: ['시설장(위원장)'] },
  { label: '종사자 대표', roles: ['종사자 대표'] },
  { label: '보호자 대표', roles: ['보호자 대표'] },
  { label: '지역사회·외부', roles: ['지역사회 전문가', '외부위원'] },
]

/** 처음 저장본에 깔리는 운영위원 명부 — 가상 인물(공개 시연본) */
export function seedCommittee(staff: { id: string; name: string; roles: string[] }[]): CommitteeMember[] {
  const at = todayISO()
  const byName = (name: string) => staff.find((s) => s.name.startsWith(name))
  const base: { id: string; name: string; role: string; staffId?: string; phone?: string; note?: string }[] = [
    {
      id: '위1',
      name: byName('김병조')?.name ?? '김병조',
      role: '시설장(위원장)',
      staffId: byName('김병조')?.id,
      phone: '010-0000-0001',
      note: '아름다운요양원 시설장',
    },
    {
      id: '위2',
      name: byName('김미숙')?.name ?? '김미숙',
      role: '종사자 대표',
      staffId: byName('김미숙')?.id,
      phone: '010-0000-0002',
      note: '요양보호사',
    },
    { id: '위3', name: '박정숙', role: '보호자 대표', phone: '010-0000-0003', note: '어1 보호자' },
    { id: '위4', name: '최영수', role: '외부위원', phone: '010-0000-0004', note: '지역 노인복지관 협력' },
    { id: '위5', name: byName('이상훈')?.name ?? '이상훈', role: '기타', staffId: byName('이상훈')?.id, phone: '010-0000-0005', note: '대표(원장)' },
    { id: '위6', name: '한지훈', role: '지역사회 전문가', phone: '010-0000-0006', note: '사회복지사 · 지역사회 연계' },
  ]
  /* 보호자 대표·지역사회/외부 전문가는 직원 전자서명이 없으므로 시연용 필기체 서명을 미리 넣어 둔다
   * — 명부·회의록 서명란을 바로 시험할 수 있게. 5-6에서 실제 서명으로 다시 등록하면 바뀐다. */
  return base.map((m) => {
    const demo = DEMO_COMMITTEE_SIGNATURES[m.id]
    const sig = !m.staffId && demo && demo.name === m.name ? { dataUrl: demo.dataUrl, at, device: '시연 기본 서명', demo: true } : undefined
    return { ...m, since: at, at, ...(sig ? { sig } : {}) }
  })
}

/** 운영위원 명부 — 저장본에 없으면 직원 명부에서 기본값을 만든다 */
export function committeeOf(state: AppState): CommitteeMember[] {
  return state.committee ?? seedCommittee(state.staff ?? [])
}

/**
 * 시연용 기본 서명 — 보호자 대표·지역사회/외부 전문가처럼 직원 전자서명이 없는 칸을
 * publishing용 가상 위원(같은 id·같은 이름)에 한해 필기체 사인으로 채운다.
 *  · 5-1 직원 전자서명이 있는 위원, 이미 서명한 위원은 건드리지 않는다.
 *  · 이름이 바뀐 칸(다른 사람으로 교체)도 건드리지 않는다.
 */
export function ensureCommitteeSignatures(s: AppState): AppState {
  const list = s.committee
  if (!list?.length) return s
  let touched = false
  const committee = list.map((m) => {
    if (m.sig?.dataUrl || m.staffId) return m
    const demo = DEMO_COMMITTEE_SIGNATURES[m.id]
    if (!demo || demo.name !== m.name) return m
    touched = true
    return { ...m, sig: { dataUrl: demo.dataUrl, at: m.since ?? m.at, device: '시연 기본 서명', demo: true } }
  })
  return touched ? { ...s, committee } : s
}

/** 그 위원의 지금 서명 — 패드로 등록한 서명 → 내부 직원 전자서명 순서 */
export function memberSigOf(
  state: AppState,
  m: CommitteeMember,
): { dataUrl: string; at: string; device?: string; demo?: boolean; from: '패드' | '직원 전자서명' } | undefined {
  if (m.sig?.dataUrl) return { ...m.sig, from: '패드' }
  if (m.staffId) {
    const ev = state.signatures?.[`staff:${m.staffId}`]
    if (ev?.dataUrl) return { dataUrl: ev.dataUrl, at: ev.signedAt, device: ev.device, from: '직원 전자서명' }
  }
  return undefined
}

/** 회의록 '출석위원'에 적는 한 사람 표기 — 김병조(위원장), 김미숙(종사자 대표) */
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

/** 명부 점검 — 인원·직책 구성·서명 등록률. 5-6 화면 위쪽 띠와 3번 패널이 함께 쓴다 */
export function committeeCheck(state: AppState) {
  const list = committeeOf(state)
  const signed = list.filter((m) => !!memberSigOf(state, m)).length
  const demo = list.filter((m) => memberSigOf(state, m)?.demo).length
  const seats = COMMITTEE_REQUIRED.map((r) => ({
    label: r.label,
    filled: list.some((m) => r.roles.includes(m.role)),
  }))
  return {
    count: list.length,
    signed,
    unsigned: list.length - signed,
    demo,
    quorum: list.length >= COMMITTEE_QUORUM,
    seats,
    ok: list.length >= COMMITTEE_QUORUM && seats.every((s) => s.filled) && signed === list.length,
  }
}

/** 그 위원의 서명이 '시연 기본 서명'인가 — 화면에 '시연' 표시를 붙인다 */
export function isDemoSig(state: AppState, m: CommitteeMember): boolean {
  return !!memberSigOf(state, m)?.demo
}

/** 운영위원 명부 한 줄 고치기·더하기·빼기 — 5-6과 3번 패널이 함께 쓴다 */
export function writeCommittee(
  state: AppState,
  update: (fn: (d: AppState) => void) => void,
  fn: (rows: CommitteeMember[]) => CommitteeMember[],
) {
  update((d) => {
    d.committee = fn(d.committee ?? committeeOf(state))
  })
}
