import type { AppState } from './types'
import { shiftHours } from './ai'

/* ────────────────────────────────────────────────────────────
 * 월간 인력배치 판정 — 노인요양공동생활가정(정원 9인) 기준
 *  · 요양보호사: 입소자 3명당 1명 (9인 → 3명)
 *  · 간호조무사: 1명
 *  · 조리원: 1명 (9인 이상)
 *  · 시설장: 1명
 *  · 배치가 기준보다 많으면 '가산(초과배치)', 적으면 '감산 위험'으로 표시한다.
 *    (공단 청구에서는 인력배치 가산·감산 심사와 연결되므로, 화면은 판정 근거만 보여 준다.)
 * ──────────────────────────────────────────────────────────── */

export type StaffRoleKey = '요양보호사' | '간호조무사' | '조리원' | '시설장'

export interface StaffingRow {
  role: StaffRoleKey
  required: number
  assigned: number
  diff: number
  verdict: '충족' | '가산' | '감산'
  detail: string
}

export interface StaffingResult {
  headcount: number
  rows: StaffingRow[]
  /** 요양보호사가 기준보다 적게 배치된 날 */
  shortDays: { date: string; have: number; need: number }[]
  /** 한 명도 배치되지 않은 날 */
  emptyDays: string[]
  summary: string
  tone: 'brand' | 'warn' | 'danger'
}

const WORKING = ['○', '●', '◉', '◐', '△']

const ROLE_LABEL: Record<StaffRoleKey, string> = {
  요양보호사: '요양보호사',
  간호조무사: '간호조무사',
  조리원: '조리원',
  시설장: '시설장',
}

export function staffingOf(state: AppState, dates: string[]): StaffingResult {
  const headcount = state.residents.filter((r) => r.status !== '퇴소').length
  const needRP = Math.max(1, Math.ceil(headcount / 3))
  const need = (role: StaffRoleKey) => {
    if (role === '요양보호사') return needRP
    if (role === '간호조무사') return headcount > 0 ? 1 : 0
    if (role === '조리원') return headcount > 0 ? 1 : 0
    return headcount > 0 ? 1 : 0
  }

  const assignedOf = (role: StaffRoleKey) =>
    state.staff.filter((s) => {
      if (s.locked) return false
      if (!(s.roles ?? []).includes(role)) return false
      return dates.some((d) => WORKING.includes(state.shifts[s.id]?.[d] ?? ''))
    }).length

  /* 날짜별 요양보호사 배치 — 월 합계가 아니라 실제 근무일 기준으로 본다 */
  const shortDays: { date: string; have: number; need: number }[] = []
  const emptyDays: string[] = []
  const perDayNeed = Math.max(1, Math.ceil(headcount / 3))
  for (const d of dates) {
    const working = state.staff.filter(
      (s) => (s.roles ?? []).includes('요양보호사') && !s.locked && WORKING.includes(state.shifts[s.id]?.[d] ?? ''),
    )
    if (!working.length) emptyDays.push(d)
    else if (working.length < perDayNeed) shortDays.push({ date: d, have: working.length, need: perDayNeed })
  }
  const rpDayBad = emptyDays.length + shortDays.length

  const rows: StaffingRow[] = (['요양보호사', '간호조무사', '조리원', '시설장'] as StaffRoleKey[]).map((role) => {
    const required = need(role)
    const assigned = assignedOf(role)
    const diff = assigned - required
    let verdict: StaffingRow['verdict'] = required === 0 ? '충족' : diff > 0 ? '가산' : diff < 0 ? '감산' : '충족'
    let detail =
      role === '요양보호사'
        ? `입소 ${headcount}명 ÷ 3명당 1명 = 기준 ${required}명 · 실제 근무일 ${dates.length - rpDayBad}일 충족`
        : required === 0
          ? '입소자 없음'
          : `${ROLE_LABEL[role]} ${required}명 기준`
    /* 요양보호사는 월 인원이 기준 이상이어도, 실제 근무일에 기준 인원이 안 서면 감산으로 본다 */
    if (role === '요양보호사' && rpDayBad > 0 && verdict !== '감산') {
      verdict = '감산'
      detail = `기준 ${required}명 · 하루 기준 미달 ${rpDayBad}일(미배치 ${emptyDays.length}일)`
    } else if (role === '요양보호사' && verdict === '감산') {
      detail = `기준 ${required}명 · 배치 ${assigned}명 · 하루 기준 미달 ${rpDayBad}일`
    }
    return { role, required, assigned, diff, verdict, detail }
  })

  const bad = rows.filter((r) => r.verdict === '감산')
  const extra = rows.filter((r) => r.verdict === '가산')
  const tone: StaffingResult['tone'] = bad.length ? 'danger' : shortDays.length || emptyDays.length ? 'warn' : extra.length ? 'brand' : 'brand'
  const summary = emptyDays.length
    ? `요양보호사 미배치 ${emptyDays.length}일 — 감산 위험`
    : shortDays.length
      ? `요양보호사 하루 기준 미달 ${shortDays.length}일 — 감산 위험`
      : bad.length
        ? `${bad.map((b) => `${b.role} ${b.diff}명`).join(' · ')} 부족 — 감산 위험`
        : extra.length
          ? `${extra.map((e) => `${e.role} +${e.diff}명`).join(' · ')} 초과 — 가산(초과배치)`
          : '기준 충족'

  return { headcount, rows, shortDays, emptyDays, summary, tone }
}

/** 8-2·8-4가 같이 쓰는 한 줄 요약 */
export function staffingLine(r: StaffingResult): string {
  return r.rows.map((x) => `${x.role} ${x.assigned}/${x.required}${x.verdict === '감산' ? '(−)' : x.verdict === '가산' ? '(+)' : ''}`).join(' · ')
}

/** 월 공단인정시간 합계 — 8-2 월 기준(공휴일 제외) 확인용 */
export function monthHours(state: AppState, dates: string[]): number {
  let h = 0
  for (const d of dates) for (const s of state.staff) h += shiftHours(state.shifts[s.id]?.[d] ?? '―')
  return h
}
