import type { AppState, MedMonthSheet, MedPlanSheet } from './types'
import { daysInMonth, isoOf } from './date'

/* ────────────────────────────────────────────────────────────
 * 3-2 투약기록 — 자동 카운팅
 *
 *  · 상세 투약정보(수급자별)에 시간대별 기본 개수·시간을 한 번 등록한다.
 *  · 재원일(입소일 ~ 오늘)의 투약기록은 특별한 사안이 없는 이상 그 기본값으로
 *    자동 채움·자동 합산된다(아침 3개, 점심 2개 …).
 *  · 특별한 사안(미복용·거부·외출·용량 변경)이 있는 날만 그 칸을 고치면
 *    그날만 예외값으로 다시 계산된다.
 *  · 자동 카운팅은 [중지] 버튼 또는 [이 날 이후 중지]로 멈출 수 있고,
 *    멈춘 구간은 손으로 적은 값만 집계한다.
 * ──────────────────────────────────────────────────────────── */

export type MedSlotKey = 'amPre' | 'amPost' | 'pmPre' | 'pmPost' | 'evPre' | 'evPost' | 'bed' | 'prn'

export const MED_GROUPS: { key: string; label: string; slots: { key: MedSlotKey; label: string }[] }[] = [
  { key: 'am', label: '아침 식사', slots: [{ key: 'amPre', label: '전' }, { key: 'amPost', label: '후' }] },
  { key: 'pm', label: '점심 식사', slots: [{ key: 'pmPre', label: '전' }, { key: 'pmPost', label: '후' }] },
  { key: 'ev', label: '저녁 식사', slots: [{ key: 'evPre', label: '전' }, { key: 'evPost', label: '후' }] },
  { key: 'bed', label: '취침 시', slots: [{ key: 'bed', label: '전' }] },
  { key: 'prn', label: '필요 시', slots: [{ key: 'prn', label: '' }] },
]

export const MED_SLOTS = MED_GROUPS.flatMap((g) => g.slots.map((s) => ({ ...s, group: g.label })))
export const MED_SLOT_KEYS = MED_SLOTS.map((s) => s.key)

/** 기본 투약시간 — 원본 기록지 순서대로(식전 30분·식후 30분·취침 21:00) */
export const MED_DEFAULT_TIME: Record<MedSlotKey, string> = {
  amPre: '07:30',
  amPost: '09:00',
  pmPre: '11:30',
  pmPost: '13:00',
  evPre: '17:30',
  evPost: '19:00',
  bed: '21:00',
  prn: '',
}

export const EMPTY_PLAN: MedPlanSheet = { slots: {}, memo: '' }

export function medPlanOf(state: AppState, rid: string): MedPlanSheet {
  return state.medPlans?.[rid] ?? EMPTY_PLAN
}

export function monthKeyOf(rid: string, ym: string) {
  return `${rid}|${ym}`
}

export function medMonthOf(state: AppState, rid: string, ym: string): MedMonthSheet {
  return state.medMonths?.[monthKeyOf(rid, ym)] ?? { days: {}, note: '' }
}

export const dayKey = (day: number) => String(day).padStart(2, '0')

/** 그 날 자동 카운팅이 켜져 있는가(재원일 + 중지 설정 반영) */
export function autoOn(plan: MedPlanSheet, date: string, today: string, admitDate?: string): boolean {
  if (date > today) return false
  if (admitDate && date < admitDate) return false
  if (plan.autoOff) return false
  if (plan.autoStopFrom && date >= plan.autoStopFrom) return false
  return true
}

export interface SlotCell {
  /** 화면에 보일 개수 — 빈 값이면 미기록 */
  count: string
  /** 개수 숫자(합계용) */
  n: number
  time: string
  by: string
  /** 손으로 고친 칸인가 */
  manual: boolean
  /** 자동으로 채운 칸인가 */
  auto: boolean
}

/** 하루 한 칸의 값 — 예외값 > 자동값 > 빈 값 */
export function slotCell(
  plan: MedPlanSheet,
  month: MedMonthSheet,
  date: string,
  today: string,
  admitDate: string | undefined,
  key: MedSlotKey,
): SlotCell {
  const day = month.days?.[date.slice(8)]?.[key]
  const base = plan.slots?.[key]
  const baseCount = (base?.count ?? '').trim()
  const baseTime = (base?.time ?? '').trim() || MED_DEFAULT_TIME[key]
  const auto = autoOn(plan, date, today, admitDate) && baseCount !== ''
  if (day && (day.c !== undefined || day.t !== undefined || day.by !== undefined)) {
    const c = day.c !== undefined ? day.c : auto ? baseCount : ''
    const n = Number(c || 0)
    return {
      count: c,
      n: Number.isFinite(n) ? n : 0,
      time: day.t !== undefined ? day.t : auto ? baseTime : '',
      by: day.by ?? '',
      manual: true,
      auto: false,
    }
  }
  if (!auto) return { count: '', n: 0, time: '', by: '', manual: false, auto: false }
  const n = Number(baseCount)
  return { count: baseCount, n: Number.isFinite(n) ? n : 0, time: baseTime, by: '', manual: false, auto: true }
}

export interface MedDayTotal {
  date: string
  slots: Record<string, SlotCell>
  /** 그날 총 개수 */
  n: number
  /** 그날 투약이 있는 시간대 수(건) */
  doses: number
  /** 손으로 고친 칸이 있는가 */
  exception: boolean
}

/** 한 달치 — 날짜별 값과 합계 */
export function monthRows(
  state: AppState,
  rid: string,
  ym: string,
  today: string,
  opts?: { untilDay?: number },
): {
  plan: MedPlanSheet
  month: MedMonthSheet
  rows: MedDayTotal[]
  total: { days: number; n: number; doses: number; exceptionDays: number; plannedDays: number }
  bySlot: Record<string, { n: number; days: number }>
} {
  const plan = medPlanOf(state, rid)
  const month = medMonthOf(state, rid, ym)
  const resident = state.residents.find((r) => r.id === rid)
  const y = Number(ym.slice(0, 4))
  const m = Number(ym.slice(5, 7))
  const last = daysInMonth(y, m)
  const rows: MedDayTotal[] = []
  const bySlot: Record<string, { n: number; days: number }> = {}
  let n = 0
  let doses = 0
  let exceptionDays = 0
  let plannedDays = 0
  for (let d = 1; d <= last; d++) {
    const date = isoOf(y, m, d)
    const slots: Record<string, SlotCell> = {}
    MED_SLOT_KEYS.forEach((k) => {
      const c = slotCell(plan, month, date, today, resident?.admitDate, k)
      slots[k] = c
      if (c.n > 0) {
        n += c.n
        doses += 1
        const b = bySlot[k] ?? { n: 0, days: 0 }
        b.n += c.n
        b.days += 1
        bySlot[k] = b
      }
    })
    const exception = MED_SLOT_KEYS.some((k) => slots[k].manual)
    if (exception) exceptionDays += 1
    if (MED_SLOT_KEYS.some((k) => slots[k].count !== '')) plannedDays += 1
    rows.push({ date, slots, n: MED_SLOT_KEYS.reduce((a, k) => a + slots[k].n, 0), doses: MED_SLOT_KEYS.filter((k) => slots[k].n > 0).length, exception })
  }
  return { plan, month, rows, total: { days: last, n, doses, exceptionDays, plannedDays }, bySlot }
}

/** 지금 자동 카운팅이 켜져 있는가(오늘 기준) */
export function autoOnToday(plan: MedPlanSheet, today: string): boolean {
  if (plan.autoOff) return false
  if (plan.autoStopFrom && today >= plan.autoStopFrom) return false
  return true
}
