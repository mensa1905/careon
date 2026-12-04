/* ────────────────────────────────────────────────────────────
 * 대한민국 법정 공휴일 (2026·2027)
 *  · 5-2 근무일정표 달력·표와 인쇄물, 월 기준 근무시간(고시 제49조)에서 함께 쓴다.
 *  · 「관공서의 공휴일에 관한 규정」 기준 — 일요일, 국경일, 1월 1일, 설날 연휴,
 *    부처님오신날, 노동절(5.1)·제헌절(7.17)(2026. 4. 개정으로 공휴일), 어린이날,
 *    현충일, 추석 연휴, 기독탄신일, 임기만료 선거일, 임시공휴일.
 *  · 대체공휴일(규정 제3조)
 *      - 국경일·부처님오신날·노동절·어린이날·기독탄신일: 토요일 또는 일요일과 겹치면
 *        그 다음 첫 번째 비공휴일
 *      - 설날·추석 연휴: 일요일(또는 다른 공휴일)과 겹칠 때만 — 토요일 겹침은 대상 아님
 *      - 신정(1.1)·현충일(6.6)·선거일은 대체공휴일 대상이 아니다
 *  · 2026년은 우주항공청 월력요항과 2026. 4. 개정(노동절·제헌절)을 반영했다.
 *    2026년 추석(9.24~9.26)은 토요일과만 겹쳐 9.28 대체공휴일이 없고, 임시공휴일로도
 *    지정되지 않았다(2026-09-24 기준).
 *  · 2027년은 우주항공청 「2027년 월력요항」(2026. 6. 29 발표) 기준이다.
 * ──────────────────────────────────────────────────────────── */

export interface Holiday {
  date: string
  name: string
  /** 법정 공휴일이 아니라 기관이 쉬는 날(근로자의 날 등) — 근무시간 기준에서는 뺀다 */
  note?: string
}

export const HOLIDAYS: Holiday[] = [
  /* 2026 */
  { date: '2026-01-01', name: '신정' },
  { date: '2026-02-16', name: '설날 연휴' },
  { date: '2026-02-17', name: '설날' },
  { date: '2026-02-18', name: '설날 연휴' },
  { date: '2026-03-01', name: '삼일절' },
  { date: '2026-03-02', name: '대체공휴일(삼일절)' },
  { date: '2026-05-01', name: '노동절' },
  { date: '2026-05-05', name: '어린이날' },
  { date: '2026-05-24', name: '부처님오신날' },
  { date: '2026-05-25', name: '대체공휴일(부처님오신날)' },
  { date: '2026-06-03', name: '전국동시지방선거' },
  { date: '2026-06-06', name: '현충일' },
  { date: '2026-07-17', name: '제헌절' },
  { date: '2026-08-15', name: '광복절' },
  { date: '2026-08-17', name: '대체공휴일(광복절)' },
  { date: '2026-09-24', name: '추석 연휴' },
  { date: '2026-09-25', name: '추석' },
  { date: '2026-09-26', name: '추석 연휴' },
  { date: '2026-10-03', name: '개천절' },
  { date: '2026-10-05', name: '대체공휴일(개천절)' },
  { date: '2026-10-09', name: '한글날' },
  { date: '2026-12-25', name: '기독탄신일' },
  /* 2027 */
  { date: '2027-01-01', name: '신정' },
  { date: '2027-02-06', name: '설날 연휴' },
  { date: '2027-02-07', name: '설날' },
  { date: '2027-02-08', name: '설날 연휴' },
  { date: '2027-02-09', name: '대체공휴일(설날)' },
  { date: '2027-03-01', name: '삼일절' },
  { date: '2027-05-01', name: '노동절' },
  { date: '2027-05-03', name: '대체공휴일(노동절)' },
  { date: '2027-05-05', name: '어린이날' },
  { date: '2027-05-13', name: '부처님오신날' },
  { date: '2027-06-06', name: '현충일' },
  { date: '2027-07-17', name: '제헌절' },
  { date: '2027-07-19', name: '대체공휴일(제헌절)' },
  { date: '2027-08-15', name: '광복절' },
  { date: '2027-08-16', name: '대체공휴일(광복절)' },
  { date: '2027-09-14', name: '추석 연휴' },
  { date: '2027-09-15', name: '추석' },
  { date: '2027-09-16', name: '추석 연휴' },
  { date: '2027-10-03', name: '개천절' },
  { date: '2027-10-04', name: '대체공휴일(개천절)' },
  { date: '2027-10-09', name: '한글날' },
  { date: '2027-10-11', name: '대체공휴일(한글날)' },
  { date: '2027-12-25', name: '기독탄신일' },
  { date: '2027-12-27', name: '대체공휴일(기독탄신일)' },
]

const MAP = new Map(HOLIDAYS.map((h) => [h.date, h.name]))

export function holidayOf(date: string): string | undefined {
  return MAP.get(date)
}

export function isHoliday(date: string): boolean {
  return MAP.has(date)
}

/** 일요일 또는 법정 공휴일 — 휴일근로 가산 판정에 쓴다 */
export function isRestDay(date: string): boolean {
  return isHoliday(date) || new Date(`${date}T00:00:00`).getDay() === 0
}

/** 휴일 이름 — 공휴일 이름이 없으면 '일요일' */
export function restDayName(date: string): string | undefined {
  const h = holidayOf(date)
  if (h) return h
  return new Date(`${date}T00:00:00`).getDay() === 0 ? '일요일' : undefined
}

export function holidaysInMonth(year: number, month: number): Holiday[] {
  const key = `${year}-${String(month).padStart(2, '0')}`
  return HOLIDAYS.filter((h) => h.date.startsWith(key))
}

/** 월 기준 근무일수 — 토·일·법정 공휴일을 뺀 날 (고시 제49조) */
export function workdaysInMonth(year: number, month: number, dates: string[]): number {
  return dates.filter((d) => {
    const day = new Date(`${d}T00:00:00`).getDay()
    return day !== 0 && day !== 6 && !isHoliday(d)
  }).length
}
