import type { AppState, AttState, AttendanceDay, PayAdjust, PayContract, Payroll, ShiftSymbol, Staff } from './types'
import { monthDates, netHours, nightHours, planOf, shiftOf } from './attendance'
import { isRestDay } from '../data/holidays'

/* ────────────────────────────────────────────────────────────
 * 11 직원 급여관리 — 근무일정표(5-2)·출퇴근(5-4) 실적과 급여계약(11-3)을 합쳐
 * 한 달 급여를 계산한다.
 *
 *  · 근무시간 기준(2026-12-01 확정)
 *      주간 09:00~18:00 · 휴게 1h → 인정 8h
 *      조리원 07:00~16:00 · 휴게 1h → 인정 8h
 *      퐁당당 09:00~익일 09:00 · 휴게 7h(주간 6h·야간 1h) → 인정 17h (주간 10h + 야간 7h)
 *  · 인정시간 = 출·퇴근 차이 − 그 근무의 휴게시간
 *  · 야간인정 = 22:00~06:00 − 야간 휴게(◉ 1h)  → ◉ 하루 7h
 *  · 초과근무 = 주(월~일) 40시간을 넘는 시간의 합
 *  · 휴일근무 = 일요일·법정공휴일(5-2 공휴일 표)에 근무한 인정시간.
 *    월급에 휴일 유급분이 들어 있으므로 가산분(기본 1.5배 − 1 = 0.5)만 더한다.
 *  · 4대보험·소득세는 참고 계산이다. 실제 원천징수는 국세청 간이세액표와
 *    공제 신고(부양가족·연금보험료)에 따라 정해진다.
 * ──────────────────────────────────────────────────────────── */

export const DEFAULT_RATES: Record<string, number> = {
  night: 0.5, // 야간근로 가산배수(0.5 = 50% 가산)
  overtime: 1.5, // 연장근로 가산배수
  holiday: 1.5, // 휴일근로 가산배수
  pension: 4.5, // 국민연금 근로자 부담 %
  health: 3.545, // 건강보험 근로자 부담 %
  ltc: 0.459, // 장기요양보험(건강보험료의 12.95%) %
  employ: 0.9, // 고용보험 근로자 부담 %
  localTax: 10, // 지방소득세(소득세의 %)
  accident: 0.7, // 산재보험 사업주 부담 %(노인요양시설)
}

export interface RateDef {
  key: string
  label: string
  kind: '수당' | '공제'
  unit: '%' | '배' | '%(사업주)'
  note: string
}

export const RATE_DEFS: RateDef[] = [
  { key: 'night', label: '야간근로 가산', kind: '수당', unit: '배', note: '22:00~06:00 인정시간 × 시급 × 가산율(기본 0.5)' },
  { key: 'overtime', label: '연장근로 가산', kind: '수당', unit: '배', note: '주 40시간 초과 인정시간 × 시급 × 가산율(기본 1.5)' },
  { key: 'holiday', label: '휴일근로 가산', kind: '수당', unit: '배', note: '일요일·공휴일 인정시간 × 시급 × (가산배수 − 1) — 기본 1.5배이면 0.5 가산(휴일 유급분은 월급에 포함)' },
  { key: 'pension', label: '국민연금', kind: '공제', unit: '%', note: '과세소득 × 4.5% (근로자 부담)' },
  { key: 'health', label: '건강보험', kind: '공제', unit: '%', note: '과세소득 × 3.545% (근로자 부담)' },
  { key: 'ltc', label: '장기요양보험', kind: '공제', unit: '%', note: '과세소득 × 0.459% (건강보험료의 12.95%)' },
  { key: 'employ', label: '고용보험', kind: '공제', unit: '%', note: '과세소득 × 0.9% (근로자 부담)' },
  { key: 'localTax', label: '지방소득세', kind: '공제', unit: '%', note: '소득세의 10%' },
  { key: 'accident', label: '산재보험', kind: '공제', unit: '%(사업주)', note: '사업주 부담 — 실지급액에서 빼지 않고 인건비 총액에 더한다' },
]

export const ratesOf = (payroll?: Payroll | null): Record<string, number> => ({ ...DEFAULT_RATES, ...(payroll?.rates ?? {}) })

/** 직원의 급여계약 — 없으면 명부 기준 기본 계약(월급 240만·식대 20만)으로 본다 */
export function contractOf(payroll: Payroll | undefined, staff: Staff): PayContract {
  return (
    payroll?.contracts?.[staff.id] ?? {
      staffId: staff.id,
      kind: '월급',
      wage: 2400000,
      duty: 0,
      meal: 200000,
      other: 0,
      payDay: '25',
      start: staff.hireDate,
      memo: '',
      inclusive: false,
    }
  )
}

export const monthKeyOf = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`

/** 이번 달 급여 계산의 근무 집계 */
export interface WorkAgg {
  planDays: number
  planHours: number
  workedDays: number
  workedHours: number
  nightHours: number
  /** 일요일·법정공휴일 근무 인정시간 */
  holidayHours: number
  overtime: number
  absent: number
  late: number
  early: number
  missing: number
}

/** 야간 인정시간 — 22:00~06:00에서 야간 휴게(◉ 1h)를 뺀다 */
export function nightPayHours(rec: AttendanceDay, sym: ShiftSymbol): number {
  const overnight = sym === '●' || sym === '◉' || sym === '◐'
  const h = nightHours(rec.in, rec.out, overnight)
  return Math.max(0, Math.round((h - (sym === '◉' ? 1 : 0)) * 10) / 10)
}

/** 직원 1명의 한 달 근무 집계 — 5-2 계획과 5-4 실제 기록을 함께 본다 */
export function workAgg(
  staff: Pick<Staff, 'id' | 'roles'>,
  dates: string[],
  att: Record<string, AttendanceDay>,
  shifts: Record<string, Record<string, ShiftSymbol>>,
): WorkAgg {
  let planDays = 0
  let planHours = 0
  let workedDays = 0
  let worked = 0
  let night = 0
  let holiday = 0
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
    night += nightPayHours(row, sym)
    if (isRestDay(d)) holiday += h
    if (row.state === '지각') late += 1
    if (row.state === '조퇴') early += 1
    const dt = new Date(`${d}T00:00:00`)
    const dow = (dt.getDay() + 6) % 7 // 월=0
    const monday = new Date(dt)
    monday.setDate(dt.getDate() - dow)
    const wk = monday.toISOString().slice(0, 10)
    weekHours[wk] = (weekHours[wk] ?? 0) + h
  })

  return {
    planDays,
    planHours: Math.round(planHours * 10) / 10,
    workedDays,
    workedHours: Math.round(worked * 10) / 10,
    nightHours: Math.round(night * 10) / 10,
    holidayHours: Math.round(holiday * 10) / 10,
    overtime: Math.round(Object.values(weekHours).reduce((a, h) => a + Math.max(0, h - 40), 0) * 10) / 10,
    absent,
    late,
    early,
    missing,
  }
}

/** 간이 소득세 근사 — 월 과세소득을 연간으로 환산해 근로소득공제·기본공제·연금공제를 뺀 뒤 세율 적용 */
export function approxIncomeTax(monthlyTaxable: number, dependents = 1): number {
  if (monthlyTaxable <= 0) return 0
  const annual = monthlyTaxable * 12
  let deduction = 0
  if (annual <= 5_000_000) deduction = annual * 0.7
  else if (annual <= 15_000_000) deduction = 3_500_000 + (annual - 5_000_000) * 0.4
  else if (annual <= 45_000_000) deduction = 7_500_000 + (annual - 15_000_000) * 0.15
  else if (annual <= 100_000_000) deduction = 12_000_000 + (annual - 45_000_000) * 0.05
  else deduction = 14_750_000 + (annual - 100_000_000) * 0.02
  const pensionDeduction = Math.min(annual, annual * 0.09)
  const base = Math.max(0, annual - deduction - 1_500_000 * Math.max(1, dependents) - pensionDeduction - 130_000)
  const tax = base <= 14_000_000 ? base * 0.06 : base <= 50_000_000 ? base * 0.15 - 1_260_000 : base * 0.24 - 5_760_000
  const credit = Math.min(tax * 0.6, 740_000)
  return Math.max(0, Math.round((tax - credit) / 12 / 10) * 10)
}

export interface PayLine {
  key: string
  label: string
  amount: number
  hint?: string
  /** pay: 지급 · deduct: 공제 · included: 포괄임금에 포함되어 더하지 않음 */
  kind: 'pay' | 'deduct' | 'included'
}

export interface PayResult {
  staff: Staff
  month: string
  contract: PayContract
  adjust: PayAdjust
  work: WorkAgg
  hourly: number
  basePay: number
  nightPay: number
  overtimePay: number
  /** 휴일근로 가산분 (일요일·공휴일) */
  holidayPay: number
  duty: number
  meal: number
  other: number
  /** 기본급에 반영된 결근 공제액 */
  absenceCut: number
  gross: number
  taxable: number
  pension: number
  health: number
  ltc: number
  employ: number
  incomeTax: number
  localTax: number
  deductTotal: number
  net: number
  company: { pension: number; health: number; ltc: number; employ: number; accident: number; total: number }
  /** 지급총액 + 사업주 부담 */
  totalCost: number
  lines: PayLine[]
}

const r10 = (n: number) => Math.round(n / 10) * 10

export function payOf(
  staff: Staff,
  ym: string,
  dates: string[],
  att: Record<string, AttendanceDay>,
  shifts: Record<string, Record<string, ShiftSymbol>>,
  payroll: Payroll | undefined,
): PayResult {
  const rates = ratesOf(payroll)
  const contract = contractOf(payroll, staff)
  const adjust = payroll?.adjusts?.[`${staff.id}|${ym}`] ?? {}
  const work = workAgg(staff, dates, att, shifts)
  const wage = Number(contract.wage) || 0
  const inclusive = contract.inclusive === true

  const hourly = contract.kind === '월급' ? Math.round(wage / 209) : contract.kind === '일급' ? Math.round(wage / 8) : wage
  let basePay = 0
  let absenceCut = 0
  if (contract.kind === '월급') {
    const perDay = work.planDays ? wage / work.planDays : 0
    absenceCut = r10(perDay * work.absent)
    basePay = Math.max(0, r10(wage - absenceCut))
  } else if (contract.kind === '시급') {
    basePay = r10(wage * work.workedHours)
  } else {
    basePay = r10(wage * work.workedDays)
  }

  const nightPay = r10(work.nightHours * hourly * (rates.night ?? 0))
  const overtimePay = r10(work.overtime * hourly * (rates.overtime ?? 0))
  /* 휴일 가산 — 휴일 유급분은 월급에 들어 있으므로 (가산배수 − 1)만 더한다 */
  const holidayRate = Math.max(0, (rates.holiday ?? 1) - 1)
  const holidayPay = r10(work.holidayHours * hourly * holidayRate)
  const duty = Number(contract.duty) || 0
  const meal = Math.min(Number(contract.meal) || 0, 200000)
  const other = Number(contract.other) || 0

  const includedAllow = inclusive ? nightPay + overtimePay + holidayPay : 0
  const gross = Math.max(0, basePay + (inclusive ? 0 : nightPay + overtimePay + holidayPay) + duty + meal + other + (adjust.pay ?? 0))
  const taxable = Math.max(0, gross - meal)
  const pension = r10((taxable * (rates.pension ?? 0)) / 100)
  const health = r10((taxable * (rates.health ?? 0)) / 100)
  const ltc = r10((taxable * (rates.ltc ?? 0)) / 100)
  const employ = r10((taxable * (rates.employ ?? 0)) / 100)
  const incomeTax = r10(approxIncomeTax(taxable))
  const localTax = r10((incomeTax * (rates.localTax ?? 0)) / 100)
  const deductTotal = Math.max(0, pension + health + ltc + employ + incomeTax + localTax + (adjust.deduct ?? 0))
  const net = gross - deductTotal
  const company = {
    pension: pension,
    health: health,
    ltc: ltc,
    employ: r10((taxable * 1.15) / 100),
    accident: r10((taxable * (rates.accident ?? 0)) / 100),
    total: 0,
  }
  company.total = company.pension + company.health + company.ltc + company.employ + company.accident
  const totalCost = gross + company.total

  const lines: PayLine[] = [
    { key: 'base', label: contract.kind === '월급' ? '기본급' : contract.kind === '시급' ? `기본급(시급 ${hourly.toLocaleString('ko-KR')}원 × ${work.workedHours}h)` : `기본급(일급 × ${work.workedDays}일)`, amount: basePay, kind: 'pay', hint: contract.kind === '월급' ? `월급 ${wage.toLocaleString('ko-KR')}원${absenceCut ? ` − 결근 ${work.absent}일 ${absenceCut.toLocaleString('ko-KR')}원` : ''}` : undefined },
    { key: 'night', label: '야간근로수당', amount: nightPay, kind: inclusive ? 'included' : 'pay', hint: `야간 인정 ${work.nightHours}h × 시급 × ${rates.night}` },
    { key: 'overtime', label: '연장근로수당', amount: overtimePay, kind: inclusive ? 'included' : 'pay', hint: `초과 ${work.overtime}h × 시급 × ${rates.overtime}` },
    { key: 'holiday', label: '휴일근로수당', amount: holidayPay, kind: inclusive ? 'included' : 'pay', hint: `휴일(일요일·공휴일) 인정 ${work.holidayHours}h × 시급 × ${holidayRate}` },
    { key: 'duty', label: '직책수당', amount: duty, kind: 'pay' },
    { key: 'meal', label: '식대(비과세)', amount: meal, kind: 'pay', hint: '월 20만원까지 비과세' },
    { key: 'other', label: '기타수당', amount: other, kind: 'pay' },
  ]
  if (adjust.pay) lines.push({ key: 'adjust', label: '지급 조정', amount: adjust.pay, kind: 'pay', hint: adjust.memo })
  const deductLines: PayLine[] = [
    { key: 'pension', label: '국민연금', amount: pension, kind: 'deduct', hint: `과세 ${taxable.toLocaleString('ko-KR')}원 × ${rates.pension}%` },
    { key: 'health', label: '건강보험', amount: health, kind: 'deduct', hint: `${rates.health}%` },
    { key: 'ltc', label: '장기요양보험', amount: ltc, kind: 'deduct', hint: `${rates.ltc}%` },
    { key: 'employ', label: '고용보험', amount: employ, kind: 'deduct', hint: `${rates.employ}%` },
    { key: 'tax', label: '소득세', amount: incomeTax, kind: 'deduct', hint: '간이세액 근사' },
    { key: 'local', label: '지방소득세', amount: localTax, kind: 'deduct', hint: `소득세의 ${rates.localTax}%` },
  ]
  if (adjust.deduct) deductLines.push({ key: 'adjustD', label: '공제 조정', amount: adjust.deduct, kind: 'deduct', hint: adjust.memo })

  return {
    staff,
    month: ym,
    contract,
    adjust,
    work,
    hourly,
    basePay,
    nightPay,
    overtimePay,
    holidayPay,
    duty,
    meal,
    other,
    absenceCut,
    gross,
    taxable,
    pension,
    health,
    ltc,
    employ,
    incomeTax,
    localTax,
    deductTotal,
    net,
    company,
    totalCost,
    lines: [...lines, ...deductLines, ...(inclusive && includedAllow ? [{ key: 'incl', label: '포괄임금 포함분', amount: includedAllow, kind: 'included' as const, hint: '월급액에 야간·연장 가산이 포함되어 지급계에 더하지 않음' }] : [])],
  }
}

/** 한 달 전체 — 재직(잠금 아님) 직원만 */
export function payrollMonth(state: AppState, y: number, m: number): PayResult[] {
  const dates = monthDates(y, m)
  const ym = monthKeyOf(y, m)
  return state.staff
    .filter((s) => !s.locked)
    .map((s) => payOf(s, ym, dates, state.attendance ?? {}, state.shifts ?? {}, state.payroll))
}

export function payrollTotal(rows: PayResult[]) {
  return rows.reduce(
    (a, r) => ({
      gross: a.gross + r.gross,
      deduct: a.deduct + r.deductTotal,
      net: a.net + r.net,
      cost: a.cost + r.totalCost,
      night: a.night + r.work.nightHours,
      overtime: a.overtime + r.work.overtime,
      holiday: a.holiday + r.work.holidayHours,
      hours: a.hours + r.work.workedHours,
    }),
    { gross: 0, deduct: 0, net: 0, cost: 0, night: 0, overtime: 0, holiday: 0, hours: 0 },
  )
}

/** 출퇴근 기록이 있는 가장 최근 달 — 급여대장 기본 귀속월 */
export function latestWorkMonth(state: AppState): { y: number; m: number } {
  const keys = Object.keys(state.attendance ?? {})
  if (!keys.length) {
    const now = new Date()
    return { y: now.getFullYear(), m: now.getMonth() + 1 }
  }
  const dates = keys.map((k) => k.split('|')[1]).filter(Boolean).sort()
  const last = dates[dates.length - 1] ?? ''
  if (!last) {
    const now = new Date()
    return { y: now.getFullYear(), m: now.getMonth() + 1 }
  }
  return { y: Number(last.slice(0, 4)), m: Number(last.slice(5, 7)) }
}

/** 퇴직적립금 — 근속 개월 × (월 지급총액 ÷ 12) + 이전 누적 − 지급 */
export function retireOf(
  staff: Staff,
  pay: PayResult,
  payroll: Payroll | undefined,
  asOf: string,
): { months: number; eligible: boolean; monthly: number; accrued: number; paid: number; balance: number; opening: number } {
  const hire = new Date(`${staff.hireDate}T00:00:00`)
  const end = new Date(`${asOf}T00:00:00`)
  const months = Math.max(0, (end.getFullYear() - hire.getFullYear()) * 12 + (end.getMonth() - hire.getMonth()))
  const fund = payroll?.retire?.[staff.id] ?? { opening: 0, paid: 0, memo: '' }
  const monthly = r10(pay.gross / 12)
  const accrued = Math.max(0, (fund.opening || 0) + monthly * months)
  return {
    months,
    eligible: months >= 12,
    monthly,
    accrued,
    paid: fund.paid || 0,
    balance: accrued - (fund.paid || 0),
    opening: fund.opening || 0,
  }
}

/** 연간 현황 등에서 쓰는 이름 표기 — 직1 → 김병조 */
export const staffName = (state: AppState, id: string) => state.staff.find((s) => s.id === id)?.name ?? id

export const ATT_TEXT: Record<AttState, string> = { 정상: '정상', 지각: '지각', 조퇴: '조퇴', 결근: '결근', 휴무: '휴무' }
