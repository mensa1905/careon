export const pad = (n: number) => String(n).padStart(2, '0')

export function toISO(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

export function parseISO(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export const todayISO = () => toISO(new Date())

export function addDays(iso: string, n: number): string {
  const d = parseISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** 월요일 시작 주의 첫날 */
export function startOfWeek(iso: string): string {
  const d = parseISO(iso)
  const day = d.getDay() // 0=일
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  return toISO(d)
}

export function weekDates(iso: string): string[] {
  const start = startOfWeek(iso)
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export const DOW = ['월', '화', '수', '목', '금', '토', '일']
export const DOW_ALL = ['일', '월', '화', '수', '목', '금', '토']

/** 0=월 … 6=일 */
export function dowIdx(iso: string): number {
  const day = parseISO(iso).getDay()
  return day === 0 ? 6 : day - 1
}

export function isWeekend(iso: string): boolean {
  const day = parseISO(iso).getDay()
  return day === 0 || day === 6
}

export function fmtKo(iso: string): string {
  const d = parseISO(iso)
  return `${d.getMonth() + 1}.${d.getDate()}.(${DOW_ALL[d.getDay()]})`
}

export function fmtKoFull(iso: string): string {
  const d = parseISO(iso)
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}(${DOW_ALL[d.getDay()]})`
}

export function fmtNum(iso: string): string {
  const d = parseISO(iso)
  return `${pad(d.getMonth() + 1)}.${pad(d.getDate())}`
}

export function fmtRange(dates: string[]): string {
  if (!dates.length) return ''
  return `${dates[0].replace(/-/g, '.')}~${dates[dates.length - 1].replace(/-/g, '.')}`
}

export function daysInMonth(year: number, month: number): number {
  return new Date(year, month, 0).getDate()
}

export function isoOf(year: number, month: number, day: number): string {
  return `${year}-${pad(month)}-${pad(day)}`
}

export function nowTime(): string {
  const d = new Date()
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function nowStamp(): string {
  return `${todayISO()} ${nowTime()}`
}

export function ageOf(birth: string): number {
  const b = parseISO(birth)
  const t = new Date()
  let age = t.getFullYear() - b.getFullYear()
  const m = t.getMonth() - b.getMonth()
  if (m < 0 || (m === 0 && t.getDate() < b.getDate())) age--
  return age
}

/** 해당 월의 1일부터 말일까지 */
export function monthDates(year: number, month: number): string[] {
  const n = daysInMonth(year, month)
  return Array.from({ length: n }, (_, i) => isoOf(year, month, i + 1))
}

export function weekdayKo(iso: string): string {
  return DOW_ALL[parseISO(iso).getDay()]
}
