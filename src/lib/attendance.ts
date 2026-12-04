import type { AttState, AttendanceDay, ShiftSymbol, Staff } from './types'
import { planOfStaff } from './workhours'

/* ────────────────────────────────────────────────────────────
 * 5-4 출퇴근·근무관리 — 5-2 근무일정표 기호를 계획 근무로 바꾸고,
 * 실제 출·퇴근 시각으로 근무시간·야간·초과를 계산한다.
 *  · 기준(2026-12-01 확정): 주간 09:00~18:00 휴게 1h / 조리원 07:00~16:00 휴게 1h
 *    / 퐁당당 09:00~익일 09:00 휴게 7h → 인정 17h
 *  · 실근무(인정) = 출퇴근 시각 차이 − 그 근무의 휴게시간
 * ──────────────────────────────────────────────────────────── */

export interface Plan {
  in: string
  out: string
  hours: number
  night: boolean
  /** 퇴근이 다음 날인 근무(●·◉·◐) */
  overnight: boolean
  state: AttState
  breakHours: number
  breakText: string
  time: string
}

export const ATT_STATES: AttState[] = ['정상', '지각', '조퇴', '결근', '휴무']

/** 직원 구분 없이 기호만 볼 때의 계획(주간 ○ 09:00~18:00 · ◉ 인정 17h) */
export const PLAN_OF: Record<ShiftSymbol, Plan | null> = {
  '○': { in: '09:00', out: '18:00', hours: 8, night: false, overnight: false, state: '정상', breakHours: 1, breakText: '1h', time: '09:00~18:00' },
  '●': { in: '17:00', out: '09:00', hours: 16, night: true, overnight: true, state: '정상', breakHours: 0, breakText: '—', time: '17:00~09:00' },
  '◉': { in: '09:00', out: '09:00', hours: 17, night: true, overnight: true, state: '정상', breakHours: 7, breakText: '7h(주간 6h·야간 1h)', time: '09:00~익일 09:00' },
  '◐': { in: '21:00', out: '06:00', hours: 8, night: true, overnight: true, state: '정상', breakHours: 0, breakText: '—', time: '21:00~06:00' },
  '△': { in: '09:00', out: '13:00', hours: 4, night: false, overnight: false, state: '정상', breakHours: 0, breakText: '—', time: '09:00~13:00' },
  'Ⅹ': null,
  '―': null,
}

/** 직원(직책)까지 반영한 계획 — 조리원의 ○는 07:00~16:00으로 나온다 */
export function planOf(staff: Pick<Staff, 'roles'> | undefined | null, sym: ShiftSymbol): Plan | null {
  const p = planOfStaff(staff, sym)
  if (!p) return null
  return {
    in: p.in,
    out: p.out,
    hours: p.hours,
    night: p.night,
    overnight: p.overnight,
    state: '정상',
    breakHours: p.breakHours,
    breakText: p.breakText,
    time: p.time,
  }
}

export const toMin = (t: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t.trim())
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN
}

export const fromMin = (m: number) => `${String(Math.floor((m % 1440) / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

/** 실제 체류시간(시간 단위, 소수 1자리) — 퇴근이 출근보다 이르면 다음 날로 본다.
 *  overnight(24시간·야간처럼 퇴근이 익일인 근무)이면 출근이 퇴근보다 몇 분 이른 경우
 *  (예: 계획 09:00인데 08:58 출근, 09:00 퇴근)도 다음 날 퇴근으로 계산한다 —
 *  이 구분이 없으면 24시간 근무가 0시간으로 잡혀 급여에서 빠진다. */
export function workedHours(inT: string, outT: string, overnight = false): number {
  const a = toMin(inT)
  let b = toMin(outT)
  if (Number.isNaN(a) || Number.isNaN(b)) return 0
  if (b <= a) b += 1440
  else if (overnight && b - a < 12 * 60) b += 1440
  return Math.round(((b - a) / 60) * 10) / 10
}

/** 휴게를 뺀 실근무(인정) 시간 — 24시간 근무는 24h − 휴게 7h = 17h */
export function netHours(inT: string, outT: string, breakHours = 0, overnight = false): number {
  const h = workedHours(inT, outT, overnight)
  if (!h) return 0
  return Math.round(Math.max(0, h - breakHours) * 10) / 10
}

const overlap = (s: number, e: number, ws: number, we: number) => Math.max(0, Math.min(e, we) - Math.max(s, ws))

/** 야간근무시간(22:00~06:00) — 자정을 넘는 근무도 계산한다 */
export function nightHours(inT: string, outT: string, overnight = false): number {
  const a = toMin(inT)
  let b = toMin(outT)
  if (Number.isNaN(a) || Number.isNaN(b)) return 0
  if (b <= a) b += 1440
  else if (overnight && b - a < 12 * 60) b += 1440
  const mins =
    overlap(a, b, 0, 360) + // 당일 00~06시
    overlap(a, b, 1320, 1440) + // 당일 22~24시
    overlap(a, b, 1440, 1800) + // 다음 날 00~06시
    overlap(a, b, 2760, 2880) // 다음 날 22~24시(최대 16시간 근무 기준 여유)
  return Math.round((mins / 60) * 10) / 10
}

export const shiftOf = (shifts: Record<string, Record<string, ShiftSymbol>>, staffId: string, date: string): ShiftSymbol =>
  shifts[staffId]?.[date] ?? '―'

/** 월의 날짜 배열 */
export function monthDates(y: number, m: number): string[] {
  const last = new Date(y, m, 0).getDate()
  return Array.from({ length: last }, (_, i) => `${y}-${String(m).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`)
}

export interface MonthStat {
  planDays: number
  planHours: number
  workedDays: number
  workedHours: number
  nightHours: number
  overtime: number
  late: number
  early: number
  absent: number
  missing: number
}

/** 직원 1명의 월 집계 — 계획·실근무 모두 공단인정시간(휴게 제외), 초과근무는 주 40시간 초과분의 합 */
export function monthStat(
  staff: Pick<Staff, 'id' | 'roles'>,
  dates: string[],
  att: Record<string, AttendanceDay>,
  shifts: Record<string, Record<string, ShiftSymbol>>,
): MonthStat {
  let planDays = 0
  let planHours = 0
  let workedDays = 0
  let worked = 0
  let night = 0
  let late = 0
  let early = 0
  let absent = 0
  let missing = 0
  const weekHours: Record<string, number> = {}

  dates.forEach((d) => {
    const sym = shiftOf(shifts, staff.id, d)
    const plan = planOf(staff, sym)
    if (plan) {
      planDays += 1
      planHours += plan.hours
    }
    const row = att[`${staff.id}|${d}`]
    if (!row) {
      if (plan) missing += 1
      return
    }
    if (row.state === '결근') {
      absent += 1
      return
    }
    if (row.state === '휴무') return
    const h = netHours(row.in, row.out, plan?.breakHours ?? 0, plan?.overnight)
    if (h > 0) workedDays += 1
    worked += h
    night += Math.max(0, nightHours(row.in, row.out, plan?.overnight) - (sym === '◉' ? 1 : 0))
    if (row.state === '지각') late += 1
    if (row.state === '조퇴') early += 1
    // 주 단위(월~일) 누적 — 40시간 초과분
    const dt = new Date(`${d}T00:00:00`)
    const dow = (dt.getDay() + 6) % 7 // 월=0
    const monday = new Date(dt)
    monday.setDate(dt.getDate() - dow)
    const wk = monday.toISOString().slice(0, 10)
    weekHours[wk] = (weekHours[wk] ?? 0) + h
  })

  const overtime = Math.round(Object.values(weekHours).reduce((a, h) => a + Math.max(0, h - 40), 0) * 10) / 10
  return {
    planDays,
    planHours,
    workedDays,
    workedHours: Math.round(worked * 10) / 10,
    nightHours: Math.round(night * 10) / 10,
    overtime,
    late,
    early,
    absent,
    missing,
  }
}
