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

/* ───────── 아이디 규칙 — 한글 실명 그대로 ─────────
 * 현장 직원 대부분이 50대 후반~70대다. 영문 아이디를 새로 외우게 하지 않고
 * 성함을 그대로 아이디로 쓰게 한다. 그래서 글자 수는 2자 이상(이산·김병조),
 * 한글·영문·숫자만 허용하고 빈칸·특수문자만 막는다.
 * ─────────────────────────────────────────────────── */

/** 아이디 최소 글자 수 — 두 글자 성함도 그대로 쓸 수 있게 2자 */
export const LOGIN_ID_MIN = 2

/** 화면에 그대로 쓰는 안내 문구 */
export const LOGIN_ID_HINT = '성함 그대로 2자 이상 (예: 김미숙, 이산) — 영문 아이디를 따로 만들 필요 없습니다'

/** 아이디에 쓸 수 있는 글자 — 한글·영문·숫자(빈칸·특수문자 없이) */
const ID_OK = /^[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]+$/

/** 저장·비교할 때 쓰는 아이디 — 앞뒤·가운데 빈칸을 지운다 */
export const cleanLoginId = (v: string) => v.replace(/\s+/g, '')

/** 성함·아이디 대조용 키 — 빈칸을 무시하고 영문은 소문자로 맞춘다 */
export const nameKey = (v: string) => v.replace(/\s+/g, '').toLowerCase()

/** 아이디로 쓸 수 없는 이유 — 쓸 수 있으면 빈 문자열 */
export function loginIdProblem(v: string): string {
  const id = cleanLoginId(v)
  if (!id) return '아이디(성함)를 적어 주세요.'
  if (id.length < LOGIN_ID_MIN) return `아이디는 2자 이상이면 됩니다. (예: 이산, 김미숙)`
  if (!ID_OK.test(id)) return '아이디에는 한글·영문·숫자만 쓸 수 있습니다. (빈칸·특수문자는 넣지 않습니다)'
  return ''
}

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
  const key = nameKey(loginId)
  return (state.joinReqs ?? []).find((r) => r.status === '대기' && nameKey(r.loginId) === key)
}

export const pendingJoinOfName = (state: AppState, name: string): JoinRequest | undefined => {
  const key = nameKey(name)
  if (!key) return undefined
  return (state.joinReqs ?? []).find((r) => r.status === '대기' && nameKey(r.name) === key)
}

export const pendingJoinOfPhone = (state: AppState, phone: string): JoinRequest | undefined => {
  const d = digitsOf(phone)
  return (state.joinReqs ?? []).find((r) => r.status === '대기' && digitsOf(r.phone) === d)
}

/** 신청한 아이디가 이미 쓰이고 있는가(직원·다른 신청 모두) */
export function loginIdTaken(state: AppState, loginId: string, ignoreReqId?: string, ignoreStaffId?: string): boolean {
  const key = nameKey(loginId)
  if (!key) return true
  if ((state.staff ?? []).some((s) => s.id !== ignoreStaffId && nameKey(s.loginId) === key)) return true
  return (state.joinReqs ?? []).some(
    (r) => r.id !== ignoreReqId && r.status !== '반려' && nameKey(r.loginId) === key,
  )
}

/** 그 성함으로 등록된 직원 — 성함 로그인·동명이인 판정에 쓴다(빈칸 무시) */
export function staffNamed(state: AppState, name: string): Staff[] {
  const key = nameKey(name)
  if (!key) return []
  return (state.staff ?? []).filter((s) => nameKey(s.name) === key)
}

/**
 * 아이디가 '다른 직원의 성함'과 겹치는가 — 겹치면 그 성함으로 들어올 때
 * 엉뚱한 계정이 열릴 수 있어(성함 로그인) 미리 막는다.
 */
export function loginIdNameClash(state: AppState, loginId: string, ignoreStaffId?: string): Staff | undefined {
  const key = nameKey(loginId)
  if (!key) return undefined
  return (state.staff ?? []).find((s) => s.id !== ignoreStaffId && nameKey(s.name) === key)
}

export function nextStaffId(state: AppState): string {
  let n = (state.staff?.length ?? 0) + 1
  const used = new Set(state.staff.map((s) => s.id))
  while (used.has(`직${n}`)) n += 1
  return `직${n}`
}

/* ───────── 로그인 판정 ───────── */

/**
 * 입력한 값(아이디 또는 성함)으로 직원 찾기
 *  · 아이디와 글자가 같으면 아이디를 먼저 본다.
 *  · 아이디에 없으면 성함으로 본다 — 성함은 '재직 중인 한 사람'일 때만 인정한다.
 *  · 같은 성함이 두 명 이상이면 어느 계정인지 알 수 없으므로 ambiguous로 돌려준다.
 */
export function resolveStaff(
  state: AppState,
  input: string,
):
  | { kind: 'staff'; staff: Staff; via: '아이디' | '성함' }
  | { kind: 'ambiguous'; staff: Staff[] }
  | { kind: 'none' } {
  const key = nameKey(input)
  if (!key) return { kind: 'none' }
  const byId = (state.staff ?? []).filter((s) => nameKey(s.loginId) === key)
  if (byId.length) return { kind: 'staff', staff: byId.find((s) => !s.locked) ?? byId[0], via: '아이디' }
  const named = staffNamed(state, key)
  if (!named.length) return { kind: 'none' }
  const active = named.filter((s) => !s.locked)
  if (active.length === 1) return { kind: 'staff', staff: active[0], via: '성함' }
  if (active.length > 1) return { kind: 'ambiguous', staff: active }
  /* 모두 퇴사·잠금 — 잠금 사유를 그대로 안내한다 */
  return { kind: 'staff', staff: named[0], via: '성함' }
}

/**
 * 예전 시제품 계정 별칭 — 시드 직원의 아이디가 staff01~07이던 시절에서
 * 성함 아이디(김병조…)로 바뀌었다. 오래 써서 staff01을 외운 직원도
 * 그대로 들어올 수 있게 성함으로 이어 준다.
 */
const LEGACY_DEMO_ID: Record<string, string> = {
  staff01: '김병조',
  staff02: '이상훈',
  staff03: '김미숙',
  staff04: '이영자',
  staff05: '박선미',
  staff06: '최은정',
  staff07: '한정희',
}

/** 저장본에 남은 예전 시제품 아이디(staff01~07)를 지금 성함으로 이어 준다 */
export function legacyStaffOf(state: AppState, input: string): Staff | undefined {
  const name = LEGACY_DEMO_ID[nameKey(input)]
  if (!name) return undefined
  const found = staffNamed(state, name)
  return found.find((s) => !s.locked) ?? found[0]
}

/**
 * 그 직원이 지금 로그인할 수 있는가 — 막히면 사유 문구, 통과하면 빈 문자열.
 *  · 퇴사·잠금 계정은 어떤 경로(아이디·휴대폰·목록)로도 들어올 수 없다.
 */
export function loginIssue(s?: Staff | null): string {
  if (!s) return '등록되지 않은 계정입니다. 5-1 직원 정보에 있는 아이디·번호인지 확인해 주세요.'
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
  const id = cleanLoginId(loginId)
  if (!id || !password) return { ok: false, reason: '성함(아이디)과 비밀번호를 모두 입력해 주세요.' }

  const hit = resolveStaff(state, id)
  const staff = hit.kind === 'staff' ? hit.staff : hit.kind === 'none' ? legacyStaffOf(state, id) : undefined
  if (hit.kind === 'ambiguous') {
    return {
      ok: false,
      reason: `같은 성함이 ${hit.staff.length}명 있어요. 아이디 또는 휴대폰 번호로 로그인해 주세요. (${hit.staff
        .map((s) => s.loginId)
        .join(' · ')})`,
    }
  }
  if (staff) {
    const issue = loginIssue(staff)
    if (issue) return { ok: false, reason: issue }
    /* 비밀번호 해시가 없는 예전 저장본은 기본 비밀번호로 한 번 열어 준다 */
    const expected = staff.pwHash ?? hashPw(DEFAULT_PASSWORD)
    if (hashPw(password) !== expected) {
      return {
        ok: false,
        reason: `${hit.kind === 'staff' && hit.via === '성함' ? `${staff.name} 님 성함은 맞습니다. ` : ''}비밀번호가 맞지 않습니다. 다시 한 번 확인해 주세요.`,
      }
    }
    return { ok: true, staff }
  }

  const pending = pendingJoinOfLogin(state, id) ?? pendingJoinOfName(state, id)
  if (pending) {
    return {
      ok: false,
      reason: '가입 신청이 아직 승인 대기 중입니다. 대표(원장)가 승인하면 같은 아이디로 로그인할 수 있습니다.',
      pending,
    }
  }
  const rejected = (state.joinReqs ?? []).find(
    (r) => r.status === '반려' && (nameKey(r.loginId) === nameKey(id) || nameKey(r.name) === nameKey(id)),
  )
  if (rejected) {
    return { ok: false, reason: `가입 신청이 반려되었습니다.${rejected.reason ? ` 사유: ${rejected.reason}` : ''}` }
  }
  return {
    ok: false,
    reason: '등록되지 않은 성함(아이디)입니다. 성함을 그대로 한 번 더 확인해 주세요. 그래도 안 되면 초대 코드로 가입 신청하거나 대표(원장)에게 문의하세요.',
  }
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
  return { ok: false, reason: '5-1 직원 정보에 등록된 휴대폰 번호가 아닙니다. 초대 코드로 가입 신청을 하거나 대표에게 문의하세요.' }
}

/** 계정 상태 문구 — 어드민 목록에 그대로 쓴다 */
export function accountState(s: Staff): '재직' | '잠금(퇴사)' {
  return s.locked ? '잠금(퇴사)' : '재직'
}
