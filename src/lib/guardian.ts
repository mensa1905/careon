import type { AppState, ConsentMethod, ConsentState, GuardianConsent, SignDocType } from './types'
import { todayISO } from './date'
import { DOC_SPECS } from '../data/consentDocs'

/* ────────────────────────────────────────────────────────────
 * 1-1 개인 편철 — 보호자 동의란
 *  · 보호자 동의가 필요한 서류는 입소 계약서(1-1-1) · 각종 서약서 및 동의서(1-1-3) ·
 *    장기요양급여 제공계획(1-1-5)이다. 서약·동의서는 개인정보·초상권·응급이송·CCTV 등
 *    서류마다 따로 동의를 남긴다(문서 키: 'pledges:privacy' 처럼).
 *  · 동의 상태는 「동의 완료 / 서명 대기 / 미동의」, 방법은 「직접 서명 / 모바일 전자서명 / 유선 확인」.
 *  · 저장된 동의가 없어도 이미 있는 서명·계약·계획·제공문서에서 유추해 보여 준다.
 * ──────────────────────────────────────────────────────────── */

export const CONSENT_DOC_LABEL: Record<string, string> = {
  contract: '입소 계약서',
  pledges: '각종 서약서 및 동의서',
  plan: '장기요양급여 제공계획 및 변경내역',
}

/** 화면에 보일 서류 이름 — 모르는 문서 키는 넘겨받은 이름을 쓴다 */
export function consentLabel(doc: string, fallback?: string): string {
  return CONSENT_DOC_LABEL[doc] ?? fallback ?? doc
}

/** 이 서류의 보호자 전자서명 저장 슬롯 — 서류마다 따로 보관한다 */
export function signSlotOf(doc: string): string {
  if (doc === 'contract' || doc === 'plan') return doc
  if (doc === 'pledges') return 'etc'
  return `etc:${doc}`
}

/** 전자서명 요청 종류(10-12 전자서명과 같은 구분) */
export function signTypeOf(doc: string): SignDocType {
  if (doc === 'contract') return 'contract'
  if (doc === 'plan') return 'plan'
  return 'etc'
}

export function consentKey(rid: string, doc: string): string {
  return `${rid}|${doc}`
}

/** 안내·동의 방법을 화면에 보일 때 — 직원 인권보호 안내서는 '안내방법'으로 읽는다 */
export function methodLabelOf(doc: string, method: string): string {
  if (doc === 'pledges:staffNotice') {
    if (method === '직접 서명') return '대면 설명·서면 서명'
    if (method === '모바일 전자서명') return '문자·모바일 안내(전자서명)'
    if (method === '유선 확인') return '유선(전화) 안내'
  }
  return method === '모바일 전자서명' ? '모바일 전자서명 링크' : method
}

export const CONSENT_STATES: ConsentState[] = ['동의 완료', '서명 대기', '미동의']
export const CONSENT_METHODS: ConsentMethod[] = ['직접 서명', '모바일 전자서명', '유선 확인']

export const CONSENT_STATE_TONE: Record<ConsentState, 'brand' | 'warn' | 'gray'> = {
  '동의 완료': 'brand',
  '서명 대기': 'warn',
  '미동의': 'gray',
}

function pendingRequest(state: AppState, rid: string, doc: string) {
  const t = signTypeOf(doc)
  const slot = signSlotOf(doc)
  return state.signRequests.find(
    (s) => s.rid === rid && s.docType === t && (s.slot ?? t) === slot && s.status === 'sent',
  )
}

/** 저장된 기록(있으면) — 화면·인쇄가 같은 값을 읽는다 */
export function consentOf(state: AppState, rid: string, doc: string, fallbackName?: string): GuardianConsent {
  const r = state.residents.find((x) => x.id === rid) ?? state.residents[0]
  const stored = state.guardianConsents?.[consentKey(rid, doc)]
  const ev = state.signatures?.[`guardian:${rid}:${signSlotOf(doc)}`]
  const contract = state.contracts?.[rid]
  const plan = state.plans?.[rid]
  const pending = pendingRequest(state, rid, doc)

  const base: GuardianConsent = {
    key: consentKey(rid, doc),
    rid,
    doc: doc as GuardianConsent['doc'],
    name: r?.guardian?.name ?? fallbackName ?? '',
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

  /* 1) 저장된 동의 기록이 우선. 전자서명이 회수돼 있으면 완료로 올린다 */
  if (stored) {
    if (ev && stored.state !== '동의 완료') {
      return { ...stored, state: '동의 완료', method: '모바일 전자서명', date: stored.date || ev.signedAt.slice(0, 10) }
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

  /* 3) 기존 자료에서 유추 */
  if (doc === 'contract') {
    if (contract?.guardianSigned) {
      return { ...base, state: '동의 완료', method: '직접 서명', date: contract.date, note: '입소 계약서 탭의 보호자 서명' }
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
        note: '급여제공계획의 보호자 동의',
      }
    }
    if (pending) return { ...base, state: '서명 대기', method: '모바일 전자서명', note: '보호자 서명 링크 발송됨' }
    return base
  }
  if (doc === 'pledges') {
    const sum = pledgeConsentSummary(state, rid)
    if (sum.total && sum.done === sum.total) {
      const last = sum.items.map((i) => i.c).sort((a, b) => (b.date || '').localeCompare(a.date || ''))[0]
      return { ...base, state: '동의 완료', method: last?.method ?? '직접 서명', date: last?.date ?? '', note: `${sum.total}종 모두 보호자 동의 완료` }
    }
    if (pending) return { ...base, state: '서명 대기', method: '모바일 전자서명', note: '보호자 서명 링크 발송됨' }
    return { ...base, note: sum.done ? `${sum.total}종 가운데 ${sum.done}종 동의 완료` : '' }
  }
  /* 서약서·동의서 한 건 — 그 문서가 '제공'으로 확인돼 있으면 수령 확인으로 본다 */
  const key = doc.startsWith('pledges:') ? doc.slice('pledges:'.length) : doc === 'pledges' ? 'privacy' : doc
  /* 서류를 '제공'한 것과 보호자 동의는 다르다 — 수령만 확인된 서류는 미동의로 두고,
   *  동의란에서 [동의 완료 처리]나 전자서명을 받아 완료로 올린다. */
  const docState = (r?.docs ?? []).find((d) => d.key === key)
  if (docState?.state === '제공') {
    return { ...base, note: `${docState.label} — 서류 수령 확인(보호자 동의 대기)` }
  }
  if (pending) return { ...base, state: '서명 대기', method: '모바일 전자서명', note: '보호자 서명 링크 발송됨' }
  return base
}

/** 서약서·동의서 서류별 동의 현황 — '각종 서약서 및 동의서' 한 묶음의 상태를 이걸로 센다 */
export function pledgeConsentSummary(state: AppState, rid: string) {
  const items = DOC_SPECS.filter((d) => d.consent && d.key !== 'contract').map((d) => ({ spec: d, c: consentOf(state, rid, `pledges:${d.key}`) }))
  const done = items.filter((i) => i.c.state === '동의 완료').length
  return { items, done, total: items.length }
}

/** 실제로 화면에 보여 줄 동의 상태 — 저장값 + 전자서명 */
export function consentStateOf(state: AppState, rid: string, doc: string): ConsentState {
  return consentOf(state, rid, doc).state
}

/** 보호자 동의 기록 1건을 새로 쓴다(한 번 누르는 '동의 처리') */
export function approveConsent(
  state: AppState,
  rid: string,
  doc: string,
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
