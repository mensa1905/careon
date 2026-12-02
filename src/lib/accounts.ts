import type { AppState, Invite, JoinRequest, Staff } from './types'
import { todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 계정 — 초대 코드 · 가입 신청 · 로그인 판정 · 퇴사자 잠금
 *
 *  이 앱은 서버 없이 브라우저 저장본(localStorage)으로 도는 시제품이다.
 *  그래서 비밀번호는 서버 인증이 아니라 '같은 브라우저 안에서 평문을 남기지
 *  않기 위한' 간단 해시로만 보관한다. 실제 운영(서버·DB)으로 넘어갈 때는
 *  서버 인증·세션으로 바꿔야 한다는 전제 위에서 흐름만 재현한다.
 * ──────────────────────────────────────────────────────────── */

/** 시제품 기본 비밀번호 — 직원을 새로 만들면 이 값으로 시작한다 */
export const DEFAULT_PASSWORD = '0000'

/** 간단 해시(FNV-1a 32bit + 고정 salt) — 저장본에 평문을 남기지 않는다 */
export function hashPw(pw: string): string {
  const s = `areumdaun-care:${pw}`
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193) >>> 0
  }
  return h.toString(16).padStart(8, '0')
}

export const digitsOf = (v: string) => v.replace(/[^0-9]/g, '')

/** 초대 코드 — 헷갈리는 글자(0·O·1·I)를 뺀 6자리 */
export function newInviteCode(taken: string[] = []): string {
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  for (let attempt = 0; attempt < 40; attempt++) {
    let code = ''
    for (let i = 0; i < 6; i++) code += ALPHABET[Math.floor(Math.random() * ALPHABET.length)]
    if (!taken.includes(code)) return code
  }
  return `INV${Date.now().toString(36).slice(-5).toUpperCase()}`
}

export function addDaysISO(iso: string, days: number): string {
  const d = new Date(`${iso}T00:00:00`)
  d.setDate(d.getDate() + days)
  return d.toISOString().slice(0, 10)
}

/* ───────── 초대 코드 ───────── */

export type InviteState = '사용 가능' | '사용됨' | '만료' | '취소'

export function inviteState(inv: Invite, today = todayISO()): InviteState {
  if (inv.revoked) return '취소'
  if (inv.usedAt) return '사용됨'
  if (inv.expiresAt && inv.expiresAt < today) return '만료'
  return '사용 가능'
}

/** 코드로 초대 찾기 — 대소문자·공백·하이픈은 무시한다 */
export function findInvite(state: AppState, code: string): Invite | undefined {
  const key = code.replace(/[\s-]/g, '').toUpperCase()
  return (state.invites ?? []).find((i) => i.code.replace(/[\s-]/g, '').toUpperCase() === key)
}

/** 초대 링크 — 휴대폰으로 보내면 그 링크에서 바로 가입 신청을 쓴다 */
export function inviteLink(code: string): string {
  const base = `${window.location.origin}${window.location.pathname}`
  return `${base}#join/${encodeURIComponent(code)}`
}

/* ───────── 가입 신청 ───────── */

export const pendingJoinOfLogin = (state: AppState, loginId: string): JoinRequest | undefined => {
  const key = loginId.trim().toLowerCase()
  return (state.joinReqs ?? []).find((r) => r.status === '대기' && r.loginId.trim().toLowerCase() === key)
}

export const pendingJoinOfPhone = (state: AppState, phone: string): JoinRequest | undefined => {
  const d = digitsOf(phone)
  return (state.joinReqs ?? []).find((r) => r.status === '대기' && digitsOf(r.phone) === d)
}

/** 신청한 아이디가 이미 쓰이고 있는가(직원·다른 신청 모두) */
export function loginIdTaken(state: AppState, loginId: string, ignoreReqId?: string): boolean {
  const key = loginId.trim().toLowerCase()
  if (!key) return true
  if ((state.staff ?? []).some((s) => s.loginId.trim().toLowerCase() === key)) return true
  return (state.joinReqs ?? []).some(
    (r) => r.id !== ignoreReqId && r.status !== '반려' && r.loginId.trim().toLowerCase() === key,
  )
}

export function nextStaffId(state: AppState): string {
  let n = (state.staff?.length ?? 0) + 1
  const used = new Set(state.staff.map((s) => s.id))
  while (used.has(`직${n}`)) n += 1
  return `직${n}`
}

/* ───────── 로그인 판정 ───────── */

/**
 * 그 직원이 지금 로그인할 수 있는가 — 막히면 사유 문구, 통과하면 빈 문자열.
 *  · 퇴사·잠금 계정은 어떤 경로(아이디·휴대폰·목록)로도 들어올 수 없다.
 */
export function loginIssue(s?: Staff | null): string {
  if (!s) return '등록되지 않은 계정입니다. 8-1 직원 정보에 있는 아이디·번호인지 확인해 주세요.'
  if (s.locked) {
    return `${s.name} 계정은 퇴사 또는 잠금 처리된 계정입니다. 대표(원장)에게 잠금 해제를 요청하세요.`
  }
  return ''
}

/** 아이디 + 비밀번호로 직원 찾기 — 실패 사유를 함께 돌려준다 */
export function signIn(
  state: AppState,
  loginId: string,
  password: string,
):
  | { ok: true; staff: Staff }
  | { ok: false; reason: string; pending?: JoinRequest } {
  const id = loginId.trim()
  if (!id || !password) return { ok: false, reason: '아이디와 비밀번호를 모두 입력해 주세요.' }

  const staff = state.staff.find((s) => s.loginId.trim().toLowerCase() === id.toLowerCase())
  if (staff) {
    const issue = loginIssue(staff)
    if (issue) return { ok: false, reason: issue }
    /* 비밀번호 해시가 없는 예전 저장본은 기본 비밀번호로 한 번 열어 준다 */
    const expected = staff.pwHash ?? hashPw(DEFAULT_PASSWORD)
    if (hashPw(password) !== expected) {
      return { ok: false, reason: '비밀번호가 맞지 않습니다. 8-1 직원 정보의 아이디로 다시 시도해 주세요.' }
    }
    return { ok: true, staff }
  }

  const pending = pendingJoinOfLogin(state, id)
  if (pending) {
    return {
      ok: false,
      reason: '가입 신청이 아직 승인 대기 중입니다. 대표(원장)가 승인하면 같은 아이디로 로그인할 수 있습니다.',
      pending,
    }
  }
  const rejected = (state.joinReqs ?? []).find(
    (r) => r.status === '반려' && r.loginId.trim().toLowerCase() === id.toLowerCase(),
  )
  if (rejected) {
    return { ok: false, reason: `가입 신청이 반려되었습니다.${rejected.reason ? ` 사유: ${rejected.reason}` : ''}` }
  }
  return { ok: false, reason: '등록되지 않은 아이디입니다. 초대 코드로 가입 신청을 하거나 대표(원장)에게 문의하세요.' }
}

/** 휴대폰 번호로 직원 찾기 — 잠금·승인 대기 사유를 함께 돌려준다 */
export function signInPhone(
  state: AppState,
  phone: string,
): { ok: true; staff: Staff } | { ok: false; reason: string; pending?: JoinRequest } {
  const d = digitsOf(phone)
  if (d.length < 10) return { ok: false, reason: '휴대폰 번호를 정확히 입력해 주세요. (예: 010-0000-0001)' }
  const staff = state.staff.find((s) => digitsOf(s.phone) === d)
  if (staff) {
    const issue = loginIssue(staff)
    if (issue) return { ok: false, reason: issue }
    return { ok: true, staff }
  }
  const pending = pendingJoinOfPhone(state, d)
  if (pending) {
    return { ok: false, reason: '가입 신청이 아직 승인 대기 중입니다. 대표(원장) 승인 후 로그인할 수 있습니다.', pending }
  }
  return { ok: false, reason: '8-1 직원 정보에 등록된 휴대폰 번호가 아닙니다. 초대 코드로 가입 신청을 하거나 대표에게 문의하세요.' }
}

/** 계정 상태 문구 — 어드민 목록에 그대로 쓴다 */
export function accountState(s: Staff): '재직' | '잠금(퇴사)' {
  return s.locked ? '잠금(퇴사)' : '재직'
}
