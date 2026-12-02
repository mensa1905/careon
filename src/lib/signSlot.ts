/* ────────────────────────────────────────────────────────────
 * 화면 위 결재란 ↔ 인쇄 서식 연결
 *  · 화면의 상단 결재란(DocApproval)이 지금 열려 있는 문서(화면·문서키·범위)를
 *    여기에 남긴다.
 *  · PrintPage는 인쇄할 때 같은 화면의 결재란을 서식 오른쪽 위에 그대로 찍는다.
 *    (다른 화면으로 옮기면 결재란도 지워져, 엉뚱한 서류에 서명이 찍히지 않는다)
 *  · PC의 QR(#doc/…)로 휴대폰에서 들어오면 그 문서·칸을 SignTarget으로 남겨,
 *    도착한 화면이 서명 창을 바로 열 수 있게 한다.
 * ──────────────────────────────────────────────────────────── */

export interface SignSlot {
  /** 결재란이 붙은 화면 키 */
  screen: string
  docKey: string
  docNo: string
  docTitle: string
  /** 문서 안의 범위(수급자·주간·회차 등) */
  scope: string
  /** 인쇄물 결재란 자리 — 행정·계획·회의 문서는 상단 우측, 기록지는 하단(자체 서명란) */
  position?: 'top' | 'bottom' | 'none'
}

let slot: SignSlot | null = null

export function setSignSlot(s: SignSlot) {
  slot = s
}

export function clearSignSlot(docKey: string, scope: string) {
  if (slot && slot.docKey === docKey && slot.scope === scope) slot = null
}

/** 지금 화면에 붙어 있는 결재란 (없으면 null) */
export function signSlotFor(screen: string): SignSlot | null {
  return slot && slot.screen === screen ? slot : null
}

/* ───────── PC QR(#doc/…)로 들어온 서명 대상 ───────── */

export interface SignTarget {
  screen: string
  docKey: string
  /** 담당자/원장 칸 */
  cell?: string
  scope: string
  /** 수급자 화면이면 어르신 id */
  rid?: string
}

let target: SignTarget | null | undefined
let cleared = false

/** 주소에 남아 있는 서명 대상 — 화면이 직접 읽는다(렌더 순서에 기대지 않는다) */
export function setSignTarget(t: SignTarget | null) {
  target = t
  cleared = false
}

export function getSignTarget(): SignTarget | null {
  if (cleared) return null
  if (target === undefined) target = parseSignTarget(typeof location !== 'undefined' ? location.hash : '')
  return target
}

export function clearSignTarget() {
  cleared = true
  target = null
}

/** 주소(#doc/화면/문서키/칸/범위) → 서명 대상 */
export function parseSignTarget(hash: string): SignTarget | null {
  const m = hash.match(/^#doc\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/)
  if (!m) return null
  const [, screen, docKey, cell, raw] = m
  let scope = raw
  try {
    scope = decodeURIComponent(raw)
  } catch {
    /* 잘못된 인코딩은 그대로 쓴다 */
  }
  const head = scope.split('|')[0]
  const rid = /^어\d+$/.test(head) ? head : undefined
  return { screen, docKey, cell, scope, rid }
}
