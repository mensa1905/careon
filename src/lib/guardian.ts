import type { AppState, ConsentDoc, ConsentMethod, ConsentState, GuardianConsent, SignDocType } from './types'
import { todayISO } from './date'

/* ────────────────────────────────────────────────────────────
 * 1-0 개인 편철 — 보호자 동의란
 *  · 6단계 가운데 보호자 동의가 필요한 서류는 1-0-1 계약서 · 1-0-3 서약·동의서 · 1-0-5 급여제공계획.
 *  · 동의 상태는 「동의 완료 / 서명 대기 / 미동의」 세 가지로 저장하고,
 *    방법은 「직접 서명 / 모바일 전자서명 / 유선 확인」으로 남긴다.
 *  · 저장된 동의 기록이 없어도 이미 있는 서명·계약·계획에서 유추해 보여 준다
 *    (예전 저장본·1-1·1-3에서 받아 둔 동의를 그대로 이어 받는다).
 * ──────────────────────────────────────────────────────────── */

export const CONSENT_DOC_LABEL: Record<ConsentDoc, string> = {
  contract: '입소 계약서',
  pledges: '각종 서약서 및 동의서',
  plan: '장기요양급여 제공계획 및 변경내역',
}

/** 이 서류의 보호자 전자서명 종류(10-12 전자서명과 같은 키를 쓴다) */
export function signTypeOf(doc: ConsentDoc): SignDocType {
  if (doc === 'contract') return 'contract'
  if (doc === 'plan') return 'plan'
  return 'etc'
}

export function consentKey(rid: string, doc: ConsentDoc): string {
  return `${rid}|${doc}`
}

export const CONSENT_STATES: ConsentState[] = ['동의 완료', '서명 대기', '미동의']
export const CONSENT_METHODS: ConsentMethod[] = ['직접 서명', '모바일 전자서명', '유선 확인']

export const CONSENT_STATE_TONE: Record<ConsentState, 'brand' | 'warn' | 'gray'> = {
  '동의 완료': 'brand',
  '서명 대기': 'warn',
  '미동의': 'gray',
}

function pendingRequest(state: AppState, rid: string, doc: ConsentDoc) {
  const t = signTypeOf(doc)
  return state.signRequests.find((s) => s.rid === rid && s.docType === t && s.status === 'sent')
}

/** 저장된 기록(있으면) — 화면·인쇄가 같은 값을 읽는다 */
export function consentOf(state: AppState, rid: string, doc: ConsentDoc): GuardianConsent {
  const r = state.residents.find((x) => x.id === rid) ?? state.residents[0]
  const stored = state.guardianConsents?.[consentKey(rid, doc)]
  const ev = state.signatures?.[`guardian:${rid}:${signTypeOf(doc)}`]
  const contract = state.contracts?.[rid]
  const plan = state.plans?.[rid]
  const pending = pendingRequest(state, rid, doc)

  const base: GuardianConsent = {
    key: consentKey(rid, doc),
    rid,
    doc,
    name: r?.guardian?.name ?? '',
    relation: r?.guardian?.relation ?? '',
    phone: r?.guardian?.phone ?? '',
    state: '미동의',
    method: '직접 서명',
    date: '',
    note: '',
    by: '',
    at: '',
    log: [],
  }

  /* 1) 저장된 동의 기록이 있으면 그 값이 우선. 다만 전자서명이 회수돼 있으면 완료로 올린다 */
  if (stored) {
    if (ev && stored.state !== '동의 완료') {
      return {
        ...stored,
        state: '동의 완료',
        method: '모바일 전자서명',
        date: stored.date || ev.signedAt.slice(0, 10),
      }
    }
    return stored
  }

  /* 2) 전자서명 증빙 */
  if (ev) {
    return {
      ...base,
      state: '동의 완료',
      method: '모바일 전자서명',
      name: ev.signerName || base.name,
      relation: ev.relation || base.relation,
      phone: ev.phone || base.phone,
      date: ev.signedAt.slice(0, 10),
      note: '모바일 전자서명으로 회수된 동의',
      at: ev.signedAt,
    }
  }

  /* 3) 기존 서식에서 받아 둔 동의 — 1-1 계약서 서명 · 1-3-1 계획 동의일 */
  if (doc === 'contract') {
    if (contract?.guardianSigned) {
      return {
        ...base,
        state: '동의 완료',
        method: '직접 서명',
        date: contract.date,
        note: '1-1 표준약관 탭의 보호자 서명',
      }
    }
    if (pending) return { ...base, state: '서명 대기', method: '모바일 전자서명', note: '보호자 서명 링크 발송됨' }
    return base
  }
  if (doc === 'plan') {
    if (plan?.agreeDate) {
      return {
        ...base,
        state: '동의 완료',
        method: '직접 서명',
        name: plan.agreeBy || base.name,
        relation: plan.agreeRel || base.relation,
        phone: plan.agreePhone || base.phone,
        date: plan.agreeDate,
        note: '1-3-1 급여제공계획의 보호자 동의',
      }
    }
    if (pending) return { ...base, state: '서명 대기', method: '모바일 전자서명', note: '보호자 서명 링크 발송됨' }
    return base
  }
  /* 각종 서약서·동의서 — 입소 시 제공문서로 확인된 개인정보 동의서를 기준으로 본다 */
  const privacy = (r?.docs ?? []).find((d) => d.key === 'privacy')
  if (privacy?.state === '제공') {
    return {
      ...base,
      state: '동의 완료',
      method: '직접 서명',
      date: r?.admitDate ?? '',
      note: '입소 시 제공문서(개인정보 동의서)로 확인',
    }
  }
  if (pending) return { ...base, state: '서명 대기', method: '모바일 전자서명', note: '보호자 서명 링크 발송됨' }
  return base
}

/** 실제로 화면에 보여 줄 동의 상태 — 저장값 + 전자서명 */
export function consentStateOf(state: AppState, rid: string, doc: ConsentDoc): ConsentState {
  return consentOf(state, rid, doc).state
}

/** 보호자 동의 기록 1건을 새로 쓴다(한 번 누르는 '동의 처리') */
export function approveConsent(
  state: AppState,
  rid: string,
  doc: ConsentDoc,
  by: string,
  method: ConsentMethod = '직접 서명',
  note?: string,
): GuardianConsent {
  const cur = consentOf(state, rid, doc)
  const now = new Date().toISOString()
  return {
    ...cur,
    state: '동의 완료',
    method,
    date: todayISO(),
    note: note ?? cur.note,
    by,
    at: now,
    log: [...(cur.log ?? []), { at: now, action: `보호자 동의 처리(${method})`, by }],
  }
}
