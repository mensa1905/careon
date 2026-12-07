import type { AppState, DocSign, Staff } from './types'
import { access, hasRole } from './permissions'

/* ────────────────────────────────────────────────────────────
 * 서명 취소 — '모든 서명은 할 수도 있지만 취소도 할 수 있게'
 *
 *  · 본인이 넣은 서명은 그 사람이 언제든 취소한다.
 *  · 다른 사람의 서명은 대표(원장)·시설장(관리자)만 관리자 권한으로 취소한다.
 *  · 취소는 저장 키에서 그 서명만 지운다 — 인쇄물(PrintDocs)·상태 집계
 *    (2-8 하루 마감·10-12 전자서명·평가 달성률)·기록지의 서명란에 즉시 반영된다.
 *  · 보호자 전자서명은 그 서류를 다루는 직원(화면 서명 권한) 또는 관리자가
 *    취소하고, 요청은 '서명 대기'로 되돌려 같은 링크로 다시 받을 수 있게 한다.
 * ──────────────────────────────────────────────────────────── */

/** 관리자(대표·시설장)인가 — 서명 관리자 권한의 기준 */
export function isSignManager(me?: Staff | null): boolean {
  return hasRole(me, '대표') || hasRole(me, '시설장')
}

/** 결재란·기록지 서명 1건을 취소할 수 있는가 — 본인 또는 관리자 */
export function canCancelDocSign(me: Staff | undefined | null, sign?: DocSign | null): boolean {
  if (!me || !sign) return false
  return isSignManager(me) || (!!sign.staffId && sign.staffId === me.id)
}

/** 5-1에 등록한 직원 서명(signatures['staff:직N'])을 지울 수 있는가 — 본인 또는 관리자 */
export function canCancelStaffSign(me: Staff | undefined | null, staffId: string): boolean {
  if (!me) return false
  return isSignManager(me) || staffId === me.id
}

/** 보호자 전자서명을 취소할 수 있는가 — 관리자, 또는 그 화면에서 서명 권한이 있는 직원 */
export function canCancelGuardianSign(state: AppState, me: Staff | undefined | null, screen?: string): boolean {
  if (!me) return false
  if (isSignManager(me)) return true
  if (!screen) return false
  return access(state, screen).canSign
}

/** 결재란·기록지 서명 한 건을 저장 키에서 지운다(그 서명만) */
export function removeDocSign(d: AppState, sign: DocSign) {
  if (!d.docSigns) return
  delete d.docSigns[sign.key]
}

/** 5-1 등록 서명을 지운다 — 그 직원이 남긴 결재란 서명은 그대로 둔다 */
export function removeStaffSign(d: AppState, staffId: string) {
  delete d.signatures[`staff:${staffId}`]
  const it = d.staff.find((x) => x.id === staffId)
  if (it) it.signDone = false
}

/**
 * 보호자 전자서명을 취소한다.
 *  · signatures['guardian:수급자:슬롯'] 을 지운다 — 계약서·동의서·계획·결과의 서명란에서 즉시 빠진다.
 *  · 그 서명을 받은 요청은 '서명 대기(sent)'로 되돌려 같은 링크로 다시 받을 수 있게 한다.
 */
export function removeGuardianSign(d: AppState, rid: string, slot: string, by: string, device = '') {
  const key = `guardian:${rid}:${slot}`
  delete d.signatures[key]
  const req = [...(d.signRequests ?? [])]
    .filter((r) => r.rid === rid && (r.slot ?? r.docType) === slot && (r.status === 'signed' || !!r.signature))
    .sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0]
  if (!req) return
  const at = new Date().toISOString()
  req.status = 'sent'
  req.signature = undefined
  req.signedAt = undefined
  req.evidence = undefined
  req.log.push({ at, action: '서명 취소 — 다시 서명 받기', by, ...(device ? { device } : {}) })
}
