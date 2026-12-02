/* ────────────────────────────────────────────────────────────
 * 2026년 노인장기요양보험 시설급여 수가(가상·참고용)
 *  - 실제 고시 수가와 다르며, 시제품 계산 예시로만 쓴다.
 *  - 본인부담률 감경(0·6·12%)과 일반(20%), 초과(40·60%)를 함께 둔다.
 * ──────────────────────────────────────────────────────────── */

export interface GradeFee {
  grade: string
  /** 1일당 시설급여 수가(원) */
  daily: number
  /** 월 평균 급여일수 */
  days: number
}

export const GRADE_FEES: GradeFee[] = [
  { grade: '1등급', daily: 96480, days: 30 },
  { grade: '2등급', daily: 88860, days: 30 },
  { grade: '3등급', daily: 80520, days: 30 },
  { grade: '4등급', daily: 73800, days: 30 },
  { grade: '5등급', daily: 66960, days: 30 },
  { grade: '인지지원등급', daily: 61200, days: 30 },
]

export const COPAY_RATES = ['0', '6', '12', '20', '40', '60']

export const feeOfGrade = (grade: string): GradeFee => GRADE_FEES.find((g) => g.grade === grade) ?? GRADE_FEES[2]

export const won = (n: number) => `${Math.round(n).toLocaleString('ko-KR')}원`

export interface FeeLine {
  label: string
  amount: number
  /** 설명·산식 */
  hint?: string
}

/** 계약·계산기 공통 — 월 급여비용과 본인부담 분해 */
export function feeBreakdown(input: {
  daily: number | string
  days: number | string
  copayRate: number | string
  extra?: number | string
}): { lines: FeeLine[]; total: number; benefit: number; copay: number; extra: number } {
  const daily = Number(input.daily) || 0
  const days = Number(input.days) || 0
  const rate = Number(input.copayRate) || 0
  const extra = Number(input.extra) || 0
  const total = daily * days
  const copay = Math.round((total * rate) / 100)
  const benefit = total - copay
  return {
    total,
    benefit,
    copay,
    extra,
    lines: [
      { label: '월 급여비용', amount: total, hint: `${won(daily)} × ${days}일` },
      { label: `공단부담금(${100 - rate}%)`, amount: benefit, hint: '월 급여비용 − 본인부담금' },
      { label: `본인부담금(${rate}%)`, amount: copay, hint: '월 급여비용 × 본인부담률' },
      { label: '비급여(상급침실 등)', amount: extra, hint: '계약서 특약사항 기준' },
      { label: '월 납부액 합계', amount: copay + extra, hint: '본인부담금 + 비급여' },
    ],
  }
}
